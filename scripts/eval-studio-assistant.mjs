// Explicit live evaluation: only run against a disposable preview-copy workspace.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
const args=process.argv.slice(2),option=k=>args[args.indexOf(k)+1];
assert(args.includes('--run-live'),'Pass --run-live to authorize real model requests in an isolated copy');
for(const key of ['--url','--token-file','--output','--model'])assert(args.includes(key),'Missing '+key);
const base=new URL(option('--url'));assert(['127.0.0.1','localhost'].includes(base.hostname),'Evaluation is restricted to local preview copies');
const output=resolve(option('--output'));await mkdir(output,{recursive:true});
const token=(await readFile(option('--token-file'),'utf8')).trim();
const login=await fetch(new URL('/api/auth/login',base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),redirect:'error'});assert.ok(login.ok,'Local login failed');
const cookie=login.headers.get('set-cookie').split(';')[0];let csrf,chatId;
const report={date:new Date().toISOString(),expectedModel:option('--model'),cases:[],passed:false};
async function api(path,data){const r=await fetch(new URL('/api'+path,base),{method:data?'POST':'GET',headers:{Cookie:cookie,'Content-Type':'application/json',...(csrf?{'X-Studio-Token':csrf}:{})},...(data?{body:JSON.stringify(data)}:{}),redirect:'error'});const value=await r.json();assert.ok(r.ok,value.error||'Request failed');return value;}
const save=()=>writeFile(resolve(output,'live-evidence.json'),JSON.stringify(report,null,2));
try{
  const boot=await api('/bootstrap');csrf=boot.token;
  assert(/[\\/]\.tmp[\\/]preview-\d+-\d+$/.test(boot.storage.path),'Refusing live eval outside a preview-copy workspace');
  const info=await api('/studio-agent/info');assert.equal(info.provider,'openai-chat');assert.equal(info.model,option('--model'));report.model=info.provider+'/'+info.model;
  const p=await api('/projects',{title:'Flash 制作助手验收',premise:'独立合成验收样本，不生成付费素材',characters:[]});report.projectId=p.id;
  const prefix='/projects/'+p.id+'/webgal';
  const png=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([30,80,120,255])});
  const document={version:1,entry:'game/scene/start.txt',speakers:['旁白'],files:[{path:'game/scene/start.txt',text:'; 保留注释：灯塔\nchangeBg:原始.png;\n旁白:原始.png 是对白，不要改。;\ncallScene:回忆.txt;\nend;\n'},{path:'game/scene/回忆.txt',text:'旁白:回忆原文保持。;\nreturn;\n'},{path:'game/config.txt',text:'Title_img:原始.png;\n'},{path:'game/animation/淡入.json',text:JSON.stringify({version:1,keyframes:[{duration:0,alpha:0},{duration:800,alpha:1}],customNote:'保留字段'})}],resources:[{path:'game/background/原始.png',data:png.toString('base64')}]};
  const draft=await api(prefix+'-inspect',{revision:0,baseHash:null,document});const initial=await api(prefix+'-apply',{draftId:draft.draftId});
  const chat=await api('/studio-agent/chats',{projectId:p.id,scope:'project'});chatId=chat.id;report.chatId=chatId;await save();
  async function ask(name,text){
    const started=Date.now();console.log('Live case: '+name);let state=await api('/studio-agent/chats/'+chatId+'/messages',{requestId:randomUUID(),text});
    while(state.status==='running'){
      if(Date.now()-started>325000){await api('/studio-agent/chats/'+chatId+'/cancel',{});throw Error('Live case timeout');}
      await new Promise(r=>setTimeout(r,1000));state=await api('/studio-agent/chats/'+chatId);
    }
    const turn=state.turns.at(-1),item={name,elapsedMs:Date.now()-started,model:turn.model,status:turn.status,assistant:turn.assistant,error:turn.error,usage:turn.usage,tools:turn.tools.map(t=>({name:t.name,args:t.args,status:t.status,result:t.result,error:t.error}))};
    report.cases.push(item);await save();console.log(JSON.stringify({case:name,status:turn.status,tools:item.tools.map(t=>t.name+':'+(t.args.operation||''))}));assert.equal(turn.model,report.model);assert.equal(turn.status,'done',turn.error);return item;
  }
  await ask('resource-rename','请检查当前 WebGAL 工程，把背景资源 game/background/原始.png 重命名为 game/background/章节/黄昏.png，所有真正引用一起更新并保存。对白里提到原始.png的文字及注释保留，原始资源内容不变。做完读取核对。不生成新素材，不改其他作品。');
  let saved=await api(prefix);assert.equal(saved.document.resources[0].path,'game/background/章节/黄昏.png');assert.equal(saved.document.resources[0].sha256,initial.project.webgal.resources[0].sha256);assert.match(saved.document.files[0].text,/旁白:原始\.png 是对白/);assert.match(saved.document.files[0].text,/保留注释：灯塔/);assert.match(saved.document.files.find(f=>f.path==='game/config.txt').text,/章节\/黄昏.png/);
  await ask('animation-and-scene','请读取 game/animation/淡入.json，将第二个关键帧的 duration 改为 1200、alpha 改为 0.6，保留其他字段；同时把场景 game/scene/回忆.txt 重命名为 game/scene/章节/往事.txt，同步调用引用并保存。不要改任何对白或其他内容。完成后读取验证。');
  saved=await api(prefix);const animation=JSON.parse(saved.document.files.find(f=>f.path==='game/animation/淡入.json').text);assert.equal(animation.keyframes[1].duration,1200);assert.equal(animation.keyframes[1].alpha,.6);assert.equal(animation.customNote,'保留字段');assert.ok(saved.document.files.some(f=>f.path==='game/scene/章节/往事.txt'));assert.match(saved.document.files.find(f=>f.path==='game/scene/start.txt').text,/callScene:章节\/往事.txt/);
  await ask('publish','请把当前已保存修订构建成 WebGAL 网页 ZIP。用真实后台构建接口创建并检查状态；如果还在构建，只说任务 ID 和真实状态；完成才给可用下载链接。不发布到外网，不生成素材。');
  let tasks=(await api(prefix+'-build')).items;assert.ok(tasks.length);let task=tasks[0];for(let i=0;i<30&&['queued','running'].includes(task.status);i++){await new Promise(r=>setTimeout(r,300));task=await api(prefix+'-build?id='+task.id);}assert.equal(task.status,'ready',task.error);assert.equal(task.revision,saved.revision);
  const delivered=await ask('publish-readback','请再次读取刚才的发布任务状态，只有完成后给出真实 ZIP 下载链接，并核对发布修订与当前工程。不要重新生成素材。');
  assert.ok(delivered.tools.some(t=>t.name==='game_webgal_publish'&&t.result?.status==='ready'&&t.result.downloadUrl));
  report.passed=true;report.finalRevision=saved.revision;report.manifestHash=task.manifest.manifestHash;await save();console.log(JSON.stringify({passed:true,model:report.model,cases:report.cases.length,projectId:p.id}));
}catch(error){report.error=error.message;await save();console.error(error.message);process.exitCode=1;}
finally{await api('/auth/logout',{}).catch(()=>{});}
