import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,join,basename,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {Script,runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {playerDOM} from './test-support/player-dom.mjs';

if(!process.argv[2])throw Error('Usage: node scripts/verify-release.mjs <unpacked release directory>');
const release=resolve(process.argv[2]),manifest=JSON.parse(await readFile(join(release,'release-manifest.json'),'utf8')),hash=b=>createHash('sha256').update(b).digest('hex');
for(const file of manifest.files){assert(!file.path.includes('..'));assert.equal(hash(await readFile(join(release,file.path))),file.sha256,file.path);}
const scratch=resolve('.tmp','release-smoke-'+Date.now()),install=join(scratch,'安装 目录'),dataRoot=join(scratch,'测试 数据'),port=18790;
await mkdir(scratch,{recursive:true});
const env={...process.env,APPDATA:join(scratch,'empty-appdata'),PI_CODING_AGENT_DIR:join(scratch,'empty-pi'),GAL_STUDIO_MEDIA_HOME:join(dataRoot,'fixed-media'),NO_PROXY:'127.0.0.1,localhost'},ps='C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
function shell(script,args=[]){return execFileSync(ps,['-NoProfile','-ExecutionPolicy','Bypass','-File',script,...args],{env,stdio:'ignore',windowsHide:true,timeout:180000});}
const installArgs=['-InstallRoot',install,'-DataRoot',dataRoot,'-NoLaunch','-NoShortcut'];
const quote=value=>"'"+value.replaceAll("'","''")+"'",cmdCheck=join(scratch,'cmd-entry.ps1');
const cmdLine='call "'+join(release,'Install.cmd')+'" -NoLaunch -NoShortcut -InstallRoot "'+install+'" -DataRoot "'+dataRoot+'"';
await writeFile(cmdCheck,'\uFEFF$ErrorActionPreference=\'Stop\'\n& $env:ComSpec /d /c '+quote(cmdLine)+'\nexit $LASTEXITCODE\n');
shell(cmdCheck);
console.log('release-check: installed');
const pointer=JSON.parse((await readFile(join(install,'current.json'),'utf8')).replace(/^\uFEFF/,'')),installed=join(install,pointer.versionPath),python=join(installed,'runtime/python/python.exe'),ffmpeg=join(installed,'runtime/ffmpeg/ffmpeg.exe');
const runtimeEnv={...env,PYTHONHOME:join(installed,'runtime/python'),PYTHONNOUSERSITE:'1'};
const probe=JSON.parse(execFileSync(python,[join(installed,'app/server/export-image.py'),'--probe'],{env:runtimeEnv,encoding:'utf8',windowsHide:true}));assert(probe.webp);
execFileSync(python,['-c','import json,ssl,sqlite3,ctypes,zipfile,PIL; print(PIL.__version__)'],{env:runtimeEnv,windowsHide:true});
const abc='X:1\nT:\nM:4/4\nL:1/32\nQ:1/4=90\nV: Vocal clef=treble name="Vocal Melody" snm="Vocal"\nV: Ins clef=treble name="Ins Melody" snm="Inst."\nK:C\n% verse\nV: Vocal\n"C"C8D8E8G8|Z|\nV: Ins\nC16E16|G8E8D8C8|\n';
const score=JSON.parse(execFileSync(python,['-X','utf8',join(installed,'app/scripts/yue2-instrumental/convert.py')],{input:JSON.stringify({abc,style:'warm piano',seed:7}),env:runtimeEnv,encoding:'utf8',windowsHide:true}));assert.equal(score.transfer.vocal_notes_after,0);
execFileSync(python,['-c','import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;assert all("\\\\" not in n and ".." not in n.split("/") for n in z.namelist());print(len(z.namelist()))',release+'.zip'],{env:runtimeEnv,windowsHide:true});
const {mountGameUI}=await import(pathToFileURL(join(installed,'app/web/game-ui-player.mjs'))),{defaultGameUI,makeSpeakerElement}=await import(pathToFileURL(join(installed,'app/web/ui-config.mjs')));
const dom=playerDOM(),create=dom.document.createElement;dom.document.createElement=tag=>{const node=create(tag);node.classList.add=(...names)=>names.forEach(name=>node.classList.toggle(name,true));return node;};
const config=defaultGameUI();config.screens.ingame.elements=[{id:'dialogue',kind:'text',action:'dialogue',label:'对白',visible:true,x:4,y:70,width:92,height:20,z:1,opacity:1,asset:null}];config.screens.ingame.elements.push(makeSpeakerElement(config));
runInNewContext('('+mountGameUI.toString()+')',dom.globals)(dom.host,config,{screen:'ingame',dialogue:{speaker:'编译后角色',text:'序列化渲染验证'}});assert.equal(dom.host.querySelector('.ui-speaker-region').textContent,'编译后角色');
console.log('release-check: bundled runtimes and serialized renderer');
let running=false,report;
try{
  shell(join(install,'windows/Start.ps1'),['-Port',String(port),'-NoBrowser']);running=true;
  console.log('release-check: started');
  const base='http://127.0.0.1:'+port,token=(await readFile(join(dataRoot,'auth/initial-admin-token.txt'),'utf8')).trim();
  const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:AbortSignal.timeout(30000)});assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];let csrf='';
  async function raw(path,body,method=body?'POST':'GET'){return fetch(base+'/api'+path,{method,headers:{Cookie:cookie,'Content-Type':'application/json',...(csrf?{'X-Studio-Token':csrf}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});}
  async function api(path,body,method){const r=await raw(path,body,method),value=await r.json();assert(r.ok,JSON.stringify(value));return value;}
  const boot=await api('/bootstrap');csrf=boot.token;assert.equal(resolve(boot.storage.path),join(dataRoot,'data'));assert(boot.fonts.length>=2);assert(!boot.pi.found,'Release smoke must not depend on host pi');
  const workshop=await api('/plugins');
  assert.equal((await raw('/media-edit/capabilities')).status,409);
  for(const [id,entry] of [['image-refinery','asset-refinery.mjs'],['media-trim','media-trim-processor.mjs']]){
    const pack=workshop.plugins.find(p=>p.id===id),path='/plugins/'+id,web=path+'/web/'+entry;
    assert.equal(pack.status,'not-installed');
    assert.equal((await raw(web)).status,404);
    const installed=await api(path,{version:pack.version},'PUT');
    assert.equal(installed.plugins.find(p=>p.id===id).status,'ready');
    assert.equal((await raw(web)).status,200);
  }
  assert.equal(boot.capabilities.accessControl,false);
  const expectedPlugins=await Promise.all(['extensions','resources/plugins'].map(async path=>
    (await readdir(fileURLToPath(new URL('../'+path+'/',import.meta.url)),{withFileTypes:true}))
      .filter(entry=>entry.isDirectory()).map(entry=>entry.name)));
  assert.deepEqual(workshop.plugins.map(plugin=>plugin.id).sort(),expectedPlugins.flat().sort());
  for (const plugin of workshop.plugins) {
    assert(!plugin.error,plugin.id);
    const catalog=await api('/plugins/'+plugin.id,{version:plugin.version},'PUT');
    assert.equal(catalog.plugins.find(p=>p.id===plugin.id).status,'ready',plugin.id);
  }
  for (const path of ['/access','/access.mjs','/viewer','/viewer.mjs','/api/viewer/projects','/api/auth/tokens']) {
    assert.equal((await fetch(base+path,{headers:{Cookie:cookie},redirect:'manual'})).status,404,path);
    assert.equal((await fetch(base+path,{redirect:'manual'})).status,404,path);
  }
  assert(!(await (await fetch(base+'/',{headers:{Cookie:cookie}})).text()).includes('id="access-button"'));
  const active=await api('/bootstrap?pi=skip');
  assert(active.capabilities.studioAgent && active.capabilities.live2d && active.capabilities.promptEnhancer);
  assert.equal(Object.keys(active.mediaProtocols).length,11);
  assert((await api('/studio-agent/info')).tools.length>0);
  for (const path of ['/studio-agent.mjs','/live2d.mjs','/plugin-assets/novelai/quota.mjs'])
    assert.equal((await fetch(base+path,{headers:{Cookie:cookie}})).status,200,path);
  const caps=await api('/media-edit/capabilities');assert(caps.audio&&caps.video);assert.equal((await api('/webgal/capabilities')).runtime.status,'installed');
  const imageModel=await api('/models/qwen-image');
  const audit=await api('/models/simple-immersive');
  assert.deepEqual(audit.capabilities.map(c=>c.id),['text','image','voice','sfx','bgm-score','bgm']);
  assert(audit.capabilities.every(c=>c.checks.length));
  assert.equal(audit.operation,null);
  assert.equal(imageModel.modelId,'local-qwen-image21');assert.equal(imageModel.totalBytes,17283095877);
  assert.equal(imageModel.operation,null);assert(Number.isSafeInteger(imageModel.freeBytes));
  assert(!(manifest.files.some(f=>/\.safetensors$|\/qwen-image-venv\//i.test(f.path))));
  console.log('release-check: authenticated and capabilities');
  let p=await api('/projects',{title:'发行包中文验收',premise:'完全隔离的安装测试',characters:[]});
  p=await api('/projects/'+p.id+'/manual',{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'安装验收',location:'测试场景',lines:[{speaker:'narrator',text:'编译后的内测版本保存与导出验证。'}],choices:[],ending:'完成',stateDelta:{},media:{}}});
  const source=join(scratch,'source.wav');execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','sine=frequency=440:duration=3','-c:a','pcm_s16le',source],{windowsHide:true});
  const bytes=await readFile(source);p=await api('/projects/'+p.id+'/library-upload',{revision:p.revision,filename:'audio.wav',kind:'sfx',assetName:'安装验收音频',base64:bytes.toString('base64')});
  const trimmed=await api('/projects/'+p.id+'/media-trim',{revision:p.revision,sourceAssetId:'sfx:'+hash(bytes)+'.wav',name:'安装包内裁切',start:.5,end:1.75});assert.equal(trimmed.trim.duration,1.25);p=trimmed.project;
  const video=join(scratch,'source.mp4'),encoders=execFileSync(ffmpeg,['-hide_banner','-encoders'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}),encoder=encoders.includes('libx264')?'libx264':'libopenh264';
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=blue:s=160x90:r=25:d=2','-f','lavfi','-i','sine=frequency=700:duration=2','-c:v',encoder,'-b:v','500k','-c:a','aac','-shortest',video],{windowsHide:true});
  const videoBytes=await readFile(video);p=await api('/projects/'+p.id+'/library-upload',{revision:p.revision,filename:'video.mp4',kind:'video',assetName:'安装验收视频',base64:videoBytes.toString('base64')});
  const videoCut=await api('/projects/'+p.id+'/media-trim',{revision:p.revision,sourceAssetId:'video:'+hash(videoBytes)+'.mp4',name:'安装包视频片段',start:.24,end:1.4});assert(Math.abs(videoCut.trim.duration-1.16)<.08);p=videoCut.project;
  console.log('release-check: audio and video trims');
  async function wait(path){for(let i=0;i<300;i++){const t=await api(path);if(['ready','failed','cancelled'].includes(t.status)){assert.equal(t.status,'ready',t.error);return t;}await new Promise(r=>setTimeout(r,100));}throw Error('Release worker timeout');}
  const exported=await api('/projects/'+p.id+'/game-export',{revision:p.revision,sessionId:p.sessions[0].id,options:{preset:'light',voices:false,gallery:false}}),ready=await wait('/projects/'+p.id+'/game-export?id='+exported.task.id),html=await(await raw('/projects/'+p.id+'/game-export-download?id='+ready.id)).text();
  assert(html.includes('编译后的内测版本'));assert(!html.includes('__name('));for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(!match[0].includes('application/json'))new Script(match[1]);
  const sourceDoc={version:1,entry:'game/scene/start.txt',speakers:['旁白'],files:[{path:'game/scene/start.txt',text:'旁白:发布包 WebGAL 验收;\nend;\n'}],resources:[]};
  const proposal=await api('/projects/'+p.id+'/webgal-inspect',{revision:p.revision,baseHash:null,document:sourceDoc});assert(proposal.valid);const applied=await api('/projects/'+p.id+'/webgal-apply',{draftId:proposal.draftId});
  const fresh=await api('/projects/'+p.id),sourceState=await api('/projects/'+p.id+'/webgal');const build=await api('/projects/'+p.id+'/webgal-build',{revision:fresh.revision,baseHash:sourceState.baseHash}),webgal=await wait('/projects/'+p.id+'/webgal-build?id='+build.task.id);
  const archive=Buffer.from(await(await raw('/projects/'+p.id+'/webgal-build-download?id='+webgal.id)).arrayBuffer());assert.equal(archive.readUInt32LE(0),0x04034b50);
  console.log('release-check: HTML and WebGAL workers');
  const liveReceipt=JSON.parse((await readFile(join(dataRoot,'service.json'),'utf8')).replace(/^\uFEFF/,''));
  shell(join(release,'windows/Install.ps1'),installArgs);
  assert.equal(JSON.parse((await readFile(join(dataRoot,'service.json'),'utf8')).replace(/^\uFEFF/,'')).pid,liveReceipt.pid);
  assert.throws(()=>shell(join(install,'windows/Start.ps1'),['-Port',String(port),'-DataRoot',join(scratch,'端口冲突检查'),'-NoBrowser']));
  assert.equal((await api('/projects/'+p.id)).id,p.id);
  shell(join(install,'windows/Stop.ps1'));running=false;
  const protectedFiles=['data/projects/'+p.id+'.json','data/settings.json','auth/access.json','auth/initial-admin-token.txt'],before={};for(const f of protectedFiles)before[f]=hash(await readFile(join(dataRoot,f)));
  shell(join(release,'windows/Install.ps1'),installArgs);for(const f of protectedFiles)assert.equal(hash(await readFile(join(dataRoot,f))),before[f]);
  shell(join(install,'windows/Start.ps1'),['-Port',String(port),'-NoBrowser']);running=true;
  for(const f of protectedFiles)assert.equal(hash(await readFile(join(dataRoot,f))),before[f]);
  report={release,version:manifest.version,sourceCommit:manifest.sourceCommit,manifestFiles:manifest.files.length,offlinePlugins:workshop.plugins.length,mediaProtocols:Object.keys(active.mediaProtocols).length,accountManagementExcluded:true,zipValid:true,installer:true,cmdEntryPoint:true,chineseAndSpacedPaths:true,isolatedData:true,withoutHostPi:true,pythonPillow:true,audioTrimSeconds:trimmed.trim.duration,videoTrimSeconds:videoCut.trim.duration,serializedRenderer:true,htmlExportBytes:Buffer.byteLength(html),webgalZipBytes:archive.length,reinstallWhileRunning:true,portConflictDoesNotKillService:true,reinstallDataAndAuthenticationPreserved:true,restart:true,externalModelQuality:'not evaluated',scratch};
}finally{if(running)shell(join(install,'windows/Stop.ps1'),['-Force']);}
await writeFile(release+'.verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
