import {spawn} from 'node:child_process';
import {access,readFile,mkdir} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {assert} from './util.mjs';
import {piEnvironment,piNodeArguments} from './pi-environment.mjs';

export async function sdkPath(cli){
  let root=dirname(resolve(cli));
  for(let i=0;i<5;i++,root=dirname(root)){
    try{const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));if(['@earendil-works/pi-coding-agent','@mariozechner/pi-coding-agent'].includes(pkg.name)){const sdk=join(root,'dist/index.js');await access(sdk);return sdk;}}catch{}
  }
  throw Error('未找到本机 pi SDK，请安装兼容的 pi-coding-agent 或检查 pi CLI 路径');
}
export async function runStudioPi({config,cwd,system,prompt,history,tools,execute,onEvent,signal}){
  assert(config.piCli,'未找到本机 pi，请在连接设置配置 pi CLI');assert(config.piProvider&&config.piModel,'请在连接设置选择 pi 服务商和模型');
  const sdk=await sdkPath(config.piCli),env=await piEnvironment();await mkdir(cwd,{recursive:true});signal?.throwIfAborted();
  return new Promise((resolveRun,reject)=>{
    const child=spawn(process.execPath,[...piNodeArguments(),fileURLToPath(new URL('./pi-studio-runner.mjs',import.meta.url))],{cwd,env,windowsHide:true,shell:false,stdio:['ignore','ignore','ignore','ipc']});
    let settled=false,serial=Promise.resolve(),calls=0,outputBytes=0;
    const errors={PI_QUOTA:'所选 pi 模型额度不足或请求受限，请更换供应商或稍后重试',PI_AUTH:'所选 pi 供应商认证或权限不足，请检查本机 pi / Google Cloud 登录和项目权限',PI_MODEL:'所选模型在该供应商、项目或地区不可用，请刷新模型目录并检查连接',PI_NETWORK:'pi 模型网络连接失败，请检查代理出口和服务启动时的代理设置',PI_SDK_INCOMPATIBLE:'本机 pi SDK 版本不兼容，请升级 pi-coding-agent；此功能已验证 1.1.0',MODEL_NOT_CONFIGURED:'所选 pi 模型未在本机配置',TOOL_ISOLATION_FAILED:'pi 工具隔离检查未通过',MODEL_OUTPUT_LIMIT:'模型输出达到上限，已执行的操作保留',PI_REQUEST_FAILED:'pi 模型调用失败，请检查本机 pi 模型连接、额度和工具调用支持'};
    function finish(error){if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);child.kill();serial.then(()=>error?reject(error):resolveRun()).catch(reject);}
    const abort=()=>finish(Error('已停止；已提交的修改和排队中的素材任务保留'));
    const timer=config.agent?.unlimited?null:setTimeout(()=>finish(Error('制作 Agent 超过 5 分钟，已停止后续操作；已提交内容保留')),300000);
    signal?.addEventListener('abort',abort,{once:true});
    child.on('error',()=>finish(Error('无法启动本机 pi 子进程')));
    child.on('exit',()=>{if(!settled)finish(Error('pi 子进程意外退出；请查看已完成的工具记录'));});
    child.on('message',event=>{
      if(settled)return;
      if(event.type==='tool'){
        serial=serial.then(async()=>{
          if(settled)return;if(++calls>32&&!config.agent?.unlimited){finish(Error('本轮已达到 32 次工具调用上限，请检查结果后继续'));return;}
          let result,error,status;try{result=await execute(event.name,event.args,event.id);}catch(e){status=e.status;error=e.status?e.message:'操作未完成，请检查参数与工程状态';}
          if(!settled&&child.connected)child.send({type:'tool_result',id:event.id,result,error,status});
        });return;
      }
      if(event.type==='text'){outputBytes+=String(event.delta).length;if(outputBytes>80000){finish(Error('模型输出过长，已停止'));return;}}
      if(['ready','text','assistant_start','retry','done'].includes(event.type))onEvent(event);
      if(event.type==='done')finish();if(event.type==='failed')finish(Error(errors[event.error]||errors.PI_REQUEST_FAILED));
    });
    child.send({type:'start',sdk,agentDir:process.env.PI_CODING_AGENT_DIR||join(homedir(),'.pi/agent'),provider:config.piProvider,model:config.piModel,agentSettings:{unlimited:config.agent?.unlimited===true,retryAttempts:config.agent?.retryAttempts??3},system,prompt,history,tools});
  });
}
