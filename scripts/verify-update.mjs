import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readVerifiedRelease,releaseHash} from './release-manifest.mjs';

const args=process.argv.slice(2);
const option=name=>{const index=args.indexOf(name);return index < 0 ? '' : args[index+1];};
if(!option('--base')||!option('--target')||!option('--update'))throw Error('Usage: node scripts/verify-update.mjs --base <old release> --target <new release> --update <delta directory>');
const base=resolve(option('--base')),target=resolve(option('--target')),update=resolve(option('--update'));
const before=await readVerifiedRelease(base),after=await readVerifiedRelease(target);
const scratch=resolve('.tmp','update-smoke-'+Date.now()),install=join(scratch,'增量 安装'),dataRoot=join(scratch,'工程 数据');
await mkdir(scratch,{recursive:true});
const ps='C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const env={...process.env,APPDATA:join(scratch,'empty-appdata'),PI_CODING_AGENT_DIR:join(scratch,'empty-pi'),NO_PROXY:'127.0.0.1,localhost'};
function shell(script,params=[]){return execFileSync(ps,['-NoProfile','-ExecutionPolicy','Bypass','-File',script,...params],{env,windowsHide:true,stdio:'ignore',timeout:240000});}
const parse=async file=>JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
const pointerPath=join(install,'current.json'),updateArgs=['-InstallRoot',install,'-NoLaunch'];
shell(join(base,'windows/Install.ps1'),['-InstallRoot',install,'-DataRoot',dataRoot,'-NoLaunch','-NoShortcut']);
console.log('update-check: baseline installed');
const initialPointer=await readFile(pointerPath);
const deltaPath=join(update,'update-manifest.json'),deltaBytes=await readFile(deltaPath),delta=JSON.parse(deltaBytes);
const payloadPath=join(update,'payload',delta.changed[0].path),payloadBytes=await readFile(payloadPath);
let running=false;
try {
  // Both failures precede reconstruction and leave the selected version untouched.
  await writeFile(payloadPath,Buffer.concat([payloadBytes,Buffer.from('corrupt')]));
  assert.throws(()=>shell(join(update,'windows/Update.ps1'),updateArgs));
  assert.deepEqual(await readFile(pointerPath),initialPointer);
  await writeFile(payloadPath,payloadBytes);
  await writeFile(deltaPath,JSON.stringify({...delta,baseBuildId:'0'.repeat(64)}));
  assert.throws(()=>shell(join(update,'windows/Update.ps1'),updateArgs));
  assert.deepEqual(await readFile(pointerPath),initialPointer);
  await writeFile(deltaPath,deltaBytes);
  console.log('update-check: corrupt payload and wrong base rejected');
  shell(join(install,'windows/Start.ps1'),['-Port','18791','-NoBrowser']);running=true;
  const url='http://127.0.0.1:18791',token=(await readFile(join(dataRoot,'auth/initial-admin-token.txt'),'utf8')).trim();
  const login=await fetch(url+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
  assert(login.ok);const cookie=login.headers.get('set-cookie').split(';')[0];
  const boot=await(await fetch(url+'/api/bootstrap',{headers:{Cookie:cookie}})).json();
  const made=await fetch(url+'/api/projects',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','X-Studio-Token':boot.token},body:JSON.stringify({title:'旧版升级保留工程',premise:'增量更新验收',characters:[]})});
  assert(made.ok);const project=await made.json();
  const secondary=[];
  const personalBase=before.edition==='consumer';
  for (const role of (personalBase?[]:['admin','editor','viewer'])) {
    const result=await fetch(url+'/api/auth/tokens',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','X-Studio-Token':boot.token},body:JSON.stringify({role,name:'旧版账号 '+role})});
    assert(result.ok);secondary.push((await result.json()).token);
  }
  const files=['data/projects/'+project.id+'.json','data/settings.json','auth/access.json','auth/initial-admin-token.txt'];
  const hashes=Object.fromEntries(await Promise.all(files.map(async file=>[file,releaseHash(await readFile(join(dataRoot,file)))])));
  const service=await parse(join(dataRoot,'service.json'));
  shell(join(update,'windows/Update.ps1'),updateArgs);
  console.log('update-check: new version reconstructed');
  assert.equal((await parse(join(dataRoot,'service.json'))).pid,service.pid);
  assert((await fetch(url+'/login')).ok);
  const current=await parse(pointerPath),installed=join(install,current.versionPath);
  assert.equal(resolve(current.dataRoot),dataRoot);
  assert.equal((await readVerifiedRelease(installed)).buildId,after.buildId);
  assert.equal((await readVerifiedRelease(join(install,JSON.parse(initialPointer.toString('utf8').replace(/^\uFEFF/,'')).versionPath))).buildId,before.buildId);
  for(const name of delta.removed)await assert.rejects(access(join(installed,name)));
  for(const file of files)assert.equal(releaseHash(await readFile(join(dataRoot,file))),hashes[file]);
  const selected=await readFile(pointerPath);
  shell(join(update,'windows/Update.ps1'),updateArgs);
  assert.deepEqual(await readFile(pointerPath),selected);
  shell(join(install,'windows/Stop.ps1'));running=false;
  shell(join(install,'windows/Start.ps1'),['-Port','18791','-NoBrowser']);running=true;
  assert((await parse(join(dataRoot,'service.json'))).entry.startsWith(installed));
  const nextLogin=await fetch(url+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:AbortSignal.timeout(30000)});
  assert(nextLogin.ok);
  const nextCookie=nextLogin.headers.get('set-cookie').split(';')[0];
  const nextBoot=await (await fetch(url+'/api/bootstrap?pi=skip',{headers:{Cookie:nextCookie}})).json();
  assert.equal(nextBoot.access.id,token.split('_')[1]);
  assert.equal(nextBoot.capabilities.accessControl,false);
  if(personalBase){
    for(const feature of ['studioAgent','live2d','promptEnhancer'])assert.equal(nextBoot.capabilities[feature],boot.capabilities[feature]);
    for(const kind of Object.keys(boot.mediaProtocols))assert(kind in nextBoot.mediaProtocols);
  }else{
    assert(nextBoot.capabilities.studioAgent && nextBoot.capabilities.live2d && nextBoot.capabilities.promptEnhancer);
    assert.equal(Object.keys(nextBoot.mediaProtocols).length,11);
  }
  if(after.files.some(file=>file.path==='Community-Practice.cmd'))await access(join(install,'Community-Practice.cmd'));
  assert.equal((await (await fetch(url+'/api/projects/'+project.id,{headers:{Cookie:nextCookie}})).json()).title,project.title);
  for(const other of secondary) assert.equal((await fetch(url+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:other})})).status,401);
  if(!personalBase || nextBoot.capabilities.promptEnhancer)assert((await(await fetch(url+'/system-prompts.mjs',{headers:{Cookie:nextCookie},signal:AbortSignal.timeout(30000)})).text()).includes('openSystemPrompts'));
  for(const file of files)assert.equal(releaseHash(await readFile(join(dataRoot,file))),hashes[file]);
  const report={baseVersion:before.version,targetVersion:after.version,baseBuildId:before.buildId,targetBuildId:after.buildId,
    exactTargetManifest:true,personalOwnerPreserved:true,legacySecondaryCredentialsRejected:secondary.length,legacyAuthoringPluginsRestored:!personalBase,personalPluginSelectionPreserved:personalBase,oldVersionPreserved:true,dataAndAuthenticationPreserved:true,customDataRootPreserved:true,
    tamperedPayloadRejected:true,wrongBaseRejected:true,idempotent:true,runningServicePreserved:true,restartedNewVersion:true,
    removedFiles:delta.removed.length,scratch};
  await writeFile(update+'.verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{
  await writeFile(payloadPath,payloadBytes);await writeFile(deltaPath,deltaBytes);
  if(running)shell(join(install,'windows/Stop.ps1'),['-Force']);
}
