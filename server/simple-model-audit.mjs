import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {simpleTextModel} from '../web/model-routing.mjs';
import {fixedMediaHome,fixedRuntime,inspectionPythons,mediaEnvironment} from './fixed-media.mjs';
import {assert,endpoint,id} from './util.mjs';

const execute=promisify(execFile);
const audioScript=fileURLToPath(new URL('../scripts/fixed-media/audio_audit.py',import.meta.url));
const readManifest=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const [audioAssets,voiceLock]=await Promise.all([
  readManifest('../scripts/fixed-media/audio-assets.json'),
  readManifest('../comfyui_nodes/ComfyUI-IrodoriTTS/models.lock.json')
]);
const voiceFiles=voiceLock.files.filter(f=>!f.variant&&!/\/(README\.md|configuration\.json)$/.test(f.destination));
const audioDefinitions={
  voice:{label:'角色配音',model:'Irodori TTS v4.1 Anime',detail:'检查语音模型、日语编解码器、分词器、水印和固定配音环境。',
    files:[...voiceFiles.map(f=>'irodori_tts/'+f.destination),'SilentCipher 44.1 kHz 水印快照'],runtime:'Irodori 推理代码、Python 依赖与计算设备'},
  sfx:{label:'音效',model:'Stable Audio 3 Small SFX',detail:'检查音效模型、T5Gemma 文本编码器、分词器和固定音效环境。',
    files:audioAssets.sfx.map(f=>f.relative),runtime:'Stable Audio 3 推理代码、Python 依赖与 CUDA'},
  bgm:{label:'BGM 音频合成',model:'YuE2 3B INT8 ConvRot',detail:'使用同一份 YuE2 权重按转换后的乐谱生成音频，检查模型、固定运行环境和转谱工具。',
    files:audioAssets.bgm.map(f=>f.relative),runtime:'YuE2 推理代码、Python 依赖、CUDA 与 ABC 转谱工具'}
};
const check=(id,label,status,detail)=>({id,label,status,detail});
const statuses=['invalid','missing','unverified','ready'];
function summarize(checks){return statuses.find(status=>checks.some(item=>item.status===status))||'unverified';}

function textCapability(settings){
  const {model,provider}=simpleTextModel(settings);
  let address=settings.baseUrl?'ready':'missing';
  if(address==='ready')try{endpoint(settings.baseUrl);}catch{address='invalid';}
  const protocol=['openai-chat','openai-responses','anthropic','gemini'].includes(provider);
  const checks=[
    check('protocol','API 协议',protocol?'ready':'invalid',protocol?provider:'请配置简易沉浸支持的文字 API 协议。'),
    check('address','服务地址',address,address==='ready'?'已配置有效格式的 HTTP(S) 地址。':'请填写有效的文字 API 服务地址。'),
    check('model','模型 ID',model?'ready':'missing',model?'已配置简易沉浸使用的模型 ID。':'请填写文字 API 模型 ID。')
  ];
  return {id:'text',label:'剧情文字与配音翻译',model:'文字 API',status:summarize(checks),checks,
    detail:'简易沉浸通过 API 使用文字模型。此处只检查本地配置，未连接服务或验证密钥。',
    guidance:checks.every(c=>c.status==='ready')?'可在连接设置中测试服务。':'请在文字模型设置中补全或修正 API 配置。'};
}

function imageCapability(model,verifiedNow=false){
  const checks=model.files.map(file=>{
    const located=file.location==='external'?'外部模型目录':'工作台模型缓存';
    if(model.inspectionUnavailable)return check(file.name,file.name,'unverified','环境检查未完成。');
    if(file.verified)return check(file.name,file.name,'ready',located+'已有匹配的校验记录。');
    if(file.candidateMatchesSize){
      if(verifiedNow&&model.operation?.code==='offline_missing')return check(file.name,file.name,'invalid',located+'的文件尺寸匹配，但完整校验未通过。');
      return check(file.name,file.name,'unverified',located+'已找到相同尺寸的文件，待校验。');
    }
    return file.location==='missing'?check(file.name,file.name,'missing','未找到模型文件。'):check(file.name,file.name,'invalid','本机文件尺寸与清单不符。');
  });
  if(model.inspectionUnavailable){
    checks.push(check('inspection','检测环境',model.inspectionCode==='python_missing'?'missing':'invalid',model.runtime.reason));
  }
  const unknown=model.inspectionUnavailable;
  checks.push(check('python','图像生成 Python',unknown?'unverified':model.venvReady?'ready':model.venv.code==='venv_failed'?'invalid':'missing',
    unknown?'尚未检测。':model.venv.reason||'已找到可执行的图像 Python。'));
  const executor=model.runtime;
  const status=unknown?'unverified':model.runtimeReady?'ready':executor.code==='runtime_missing'?'missing':executor.code==='check_required'?'unverified':'invalid';
  checks.push(check('executor','sd-cli 与计算设备',status,unknown?'尚未检测。':executor.reason||'已有与当前执行器匹配的离线自检记录。'));
  return {id:'image',label:'图像生成与参考图编辑',model:'Qwen Image 2.1 Turbo INT8 ConvRot',status:summarize(checks),checks,
    detail:'背景、立绘、CG 和参考图编辑共用同一套权重。本次检测读取文件信息和已有自检记录。',
    guidance:'图像模型管理可准备缺件，并重新校验完整权重和计算设备。'};
}

async function imageOverrides(capability,home,signal){
  const background=fixedRuntime('background',home);
  const probes=new Map();
  for(const [kind,label] of [['portrait','立绘与表情'],['cg','CG 与参考图编辑']]){
    const target=fixedRuntime(kind,home);
    if(target.python===background.python&&target.error===background.error)continue;
    let status='missing';
    if(target.error)status='invalid';
    else if(target.installed){
      if(!probes.has(target.python)){
        const probe=execute(target.python,['-I','-B','-c','import ssl, hashlib, urllib.request, subprocess, sys; sys.exit(sys.version_info < (3,9))'],
          {env:mediaEnvironment(home),timeout:15000,signal,windowsHide:true,maxBuffer:8192}).then(()=>'ready',()=>'invalid');
        probes.set(target.python,probe);
      }
      status=await probes.get(target.python);
    }
    capability.checks.push(check(kind+'-python',label+'专用 Python',status,
      status==='ready'?'已验证此素材单独配置的解释器。':status==='missing'?'未找到此素材单独配置的解释器。':'专用解释器配置或运行自检失败。'));
  }
  capability.status=summarize(capability.checks);
  return capability;
}

function unknownAudioChecks(kind){
  const def=audioDefinitions[kind];
  return [...def.files.map(file=>check(file,file,'unverified','检测环境不可用，尚未核实文件。')),
    check('runtime',def.runtime,'unverified','尚未检查运行组件。')];
}

async function runAudio(command,args,kind,assetsOnly,home,signal,verify){
  const env={...mediaEnvironment(home),HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1'};
  const {stdout}=await execute(command,[...args,'-B',audioScript,kind,...(assetsOnly?['--assets-only']:[]),...(verify?['--verify']:[])],
    {env,signal,windowsHide:true,encoding:'utf8',maxBuffer:128*1024});
  const result=JSON.parse(stdout);
  if(result.kind!==kind||!Array.isArray(result.checks)||!result.checks.length)throw Error('invalid audit');
  return result.checks.map(({id,label,status,detail,score})=>{
    if(typeof id!=='string'||typeof label!=='string'||!statuses.includes(status)||typeof detail!=='string')throw Error('invalid audit check');
    return {...check(id,label,status,detail),...(score===false?{score:false}:{})};
  });
}

export async function inspectAudio(kind,home,parentSignal,verify=false,run=runAudio){
  const signal=AbortSignal.any([parentSignal,AbortSignal.timeout(verify?3600000:45000)]);
  let target;
  try{target=fixedRuntime(kind,home);}catch{target={error:true};}
  let interpreter;
  if(target.installed){
    try{
      const checks=await run(target.python,[],kind,false,home,signal,verify);
      return [check('python','生成 Python','ready','已在该素材配置的生成解释器中检测。'),...checks];
    }catch{
      interpreter=check('python','生成 Python','invalid','生成解释器的检测未完成，请检查解释器、依赖和运行时间。');
    }
  }else interpreter=target.error?check('python','生成 Python','invalid','固定脚本配置无效，请检查 local.json。'):
    check('python','生成 Python','missing','未找到该素材配置的生成解释器。');
  if(!target.error&&!signal.aborted){
    for(const [command,args] of inspectionPythons(home)){
      try{
        const checks=await run(command,args,kind,true,home,signal,verify);
        return [interpreter,...checks];
      }catch{if(signal.aborted)break;}
    }
  }
  return [interpreter,...unknownAudioChecks(kind)];
}

function audioCapability(kind,checks){
  const {label,model,detail}=audioDefinitions[kind];
  return {id:kind,label,model,detail,status:summarize(checks),checks,
    guidance:'请按缺项配置此素材的生成环境。生成时固定脚本会校验并补下载可管理的模型文件。'};
}

export async function createSimpleModelAudit({store,imageModel,getSettings,inspect=inspectAudio,home=fixedMediaHome()}){
  const controller=new AbortController();
  const receipt=join(store.root,'simple-model-audit.json');
  let pending,cache,fullRun,operation=await store.readJson(receipt,null);
  if(operation?.status==='running'){
    operation={...operation,status:'interrupted',finishedAt:new Date().toISOString(),error:'服务重启中断了上次完整自检，可重新运行。'};
    await store.atomic(receipt,operation);
  }
  async function audioInspection(kind,verify){
    let checks;
    try{checks=await inspect(kind,home,controller.signal,verify);}
    catch{checks=[check('inspection','检测环境','invalid','固定脚本检测未完成，请检查配置并重新检测。'),...unknownAudioChecks(kind)];}
    return audioCapability(kind,checks);
  }
  function result(image,audio){
    const bgm=audio.find(cap=>cap.id==='bgm');
    const scoreChecks=bgm.checks.filter(c=>c.score!==false);
    const score={...bgm,id:'bgm-score',label:'BGM 写谱与转谱',checks:scoreChecks,status:summarize(scoreChecks),
      detail:'本地 YuE2 先生成 ABC 乐谱，再由随附的 Python 工具转为器乐谱。与 BGM 音频合成共用模型和生成环境。'};
    return {checkedAt:new Date().toISOString(),capabilities:[image,...audio.filter(c=>c.id!=='bgm'),score,bgm]};
  }
  async function scan(refresh){
    const [image,...audio]=await Promise.all([imageModel.describe(false,refresh).then(imageCapability).then(cap=>imageOverrides(cap,home,controller.signal)),
      ...Object.keys(audioDefinitions).map(kind=>audioInspection(kind,false))]);
    return result(image,audio);
  }
  async function describe(refresh=false,canManage=false){
    if(!pending&&(refresh||!cache||Date.now()-Date.parse(cache.checkedAt)>=300000)){
      pending=scan(refresh).then(value=>cache=value).finally(()=>{pending=null;});
    }
    const current=await (pending||cache);
    return {...current,capabilities:[textCapability(getSettings()),...current.capabilities],canManage,operation:operation&&{...operation}};
  }
  async function verify(){
    try{
      const image=await imageOverrides(imageCapability(await imageModel.fullCheck(),true),home,controller.signal);
      const audio=[];
      for(const kind of Object.keys(audioDefinitions)){
        controller.signal.throwIfAborted();
        operation={...operation,stage:kind};
        await store.atomic(receipt,operation);
        audio.push(await audioInspection(kind,true));
      }
      controller.signal.throwIfAborted();
      // Never let an older automatic scan overwrite the completed verification.
      if(pending)await pending;
      cache=result(image,audio);
      operation={...operation,status:'completed',stage:'done',finishedAt:new Date().toISOString()};
    }catch{
      operation={...operation,status:controller.signal.aborted?'interrupted':'failed',finishedAt:new Date().toISOString(),
        error:controller.signal.aborted?'服务已停止，可重新运行完整自检。':'完整自检未完成，请检查运行环境后重试。'};
    }
    try{await store.atomic(receipt,operation);}
    catch{operation={...operation,status:'failed',error:'无法保存自检回执，请检查工作区磁盘空间和权限。'};}
  }
  async function start(body){
    assert(body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).length===0,'完整自检请求字段无效');
    return store.lock('simple-model-audit',async()=>{
      assert(!controller.signal.aborted,'模型检查已关闭',503);
      if(!fullRun){
        const entry={id:id(),status:'running',stage:'image',startedAt:new Date().toISOString()};
        await store.atomic(receipt,entry);
        operation=entry;
        fullRun=verify().finally(()=>{fullRun=null;});
      }
      return {operation:{...operation}};
    });
  }
  async function stop(){controller.abort();await Promise.allSettled([fullRun,pending]);}
  return {describe,start,warm:()=>{void describe().catch(()=>{});},stop};
}
