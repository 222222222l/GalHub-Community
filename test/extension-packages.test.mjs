import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {packagePlugins} from '../scripts/package-plugins.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {Store} from '../server/store.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {generateMedia,validateMediaSettings} from '../server/media-providers.mjs';

async function temporary(t) {
  const dir=await mkdtemp(join(tmpdir(),'galhub-extension-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}

test('release catalog can install verified sidecars offline, restart, reject tampering and remove bytes',async t=>{
  const dir=await temporary(t),out=join(dir,'downloads'),indexFile=join(dir,'plugin-index.json');
  const store=new Store(join(dir,'data'));await store.init();
  const catalog=await packagePlugins(out);await writeFile(indexFile,JSON.stringify(catalog));
  const open=()=>createPlugins(store,{indexFile,extensions:join(dir,'absent'),directory:join(dir,'absent')});
  const registryFile=join(store.root,'plugins/installed.json');
  let plugins=await open();
  assert.deepEqual(plugins.readyCapabilities(),[]);
  for (const item of catalog) {
    const bundle=await readFile(join(out,item.filename),'utf8');
    await assert.rejects(plugins.change(item.manifest.id,true,item.manifest.version,bundle+' '),/SHA-256/);
    await plugins.change(item.manifest.id,true,item.manifest.version,bundle);
  }
  plugins=await open();
  for (const {manifest} of catalog) assert.ok(plugins.has(manifest.capabilities[0].id),manifest.id);
  assert.ok(plugins.asset('live2d-studio','face_mesh/face_mesh_solution_simd_wasm_bin.wasm').length>1000000);
  const {manifest: live2d, presentation: live2dPresentation} = catalog.find(entry => entry.manifest.id === 'live2d-studio');
  assert.ok(live2dPresentation.parameterGroups.length);
  assert.deepEqual(plugins.describe([],true).plugins.find(p=>p.id===live2d.id).presentation,{
    ...live2dPresentation, description: live2dPresentation.description || live2d.description
  });
  const before=JSON.parse(await readFile(registryFile,'utf8'))[live2d.id];
  await plugins.setEnabled(live2d.id,false);
  assert.deepEqual(JSON.parse(await readFile(registryFile,'utf8'))[live2d.id],{...before,enabled:false});
  plugins=await open();
  assert.equal(plugins.asset(live2d.id,'live2d.mjs'),undefined);
  assert.equal(plugins.describe([],true).plugins.find(p=>p.id===live2d.id).status,'disabled');
  await plugins.setEnabled(live2d.id,true);
  assert.ok(plugins.asset(live2d.id,'live2d.mjs'));
  assert.deepEqual(JSON.parse(await readFile(registryFile,'utf8'))[live2d.id],before);
  await plugins.change('live2d-studio',false);
  const record=JSON.parse(await readFile(registryFile,'utf8'));
  assert.equal(record['live2d-studio'],undefined);
  assert.equal((await open()).asset('live2d-studio','live2d.mjs'),undefined);
});

test('a third-party npm dependency contributes a new protocol without editing the host',async t=>{
  const dir=await temporary(t),store=new Store(dir);await store.init();
  const local=join(dir,'plugins'),pkg=join(local,'node_modules','@test','paint');
  await mkdir(pkg,{recursive:true});
  const manifest={id:'test-paint',name:'第三方测试适配器',version:'1.2.3',platforms:['*'],engineApiVersion:1,entry:'index.mjs',capabilities:[{id:'media.paint'}]};
  await writeFile(join(local,'package.json'),JSON.stringify({dependencies:{'@test/paint':'1.2.3'}}));
  await writeFile(join(pkg,'package.json'),JSON.stringify({version:'1.2.3',galhub:'manifest.json'}));
  await writeFile(join(pkg,'manifest.json'),JSON.stringify(manifest));
  const activations=Symbol.for('galhub.extension-test.paint.activations');
  t.after(()=>{delete globalThis[activations];});
  await writeFile(join(pkg,'index.mjs'),"export function activate(){const key=Symbol.for('galhub.extension-test.paint.activations');globalThis[key]=(globalThis[key]||0)+1;return {media:{paint:{preset:{name:'Paint',modality:'image'},build(p){return {url:p.baseUrl,body:{}};}}}}}");
  let plugins=await createPlugins(store);await plugins.change('test-paint',true);
  const media={profiles:[{id:'test',name:'Paint',protocol:'paint',baseUrl:'https://example.invalid'}]};
  assert.equal(validateMediaSettings(media,{},plugins.mediaAdapters()).profiles[0].modality,'image');
  assert.deepEqual(plugins.mediaAdapters().paint.build({baseUrl:'abc'}),{url:'abc',body:{}});
  await plugins.setEnabled('test-paint',false);
  const presentation={description:'第三方说明',parameterGroups:[{name:'绘画参数',fields:[{name:'模型',detail:'图像模型'}]}]};
  await writeFile(join(pkg,'presentation.json'),JSON.stringify(presentation));
  plugins=await createPlugins(store);
  assert.equal(globalThis[activations],1);
  assert.equal(plugins.mediaAdapters().paint,undefined);
  assert.deepEqual(plugins.describe([],true).plugins.find(p=>p.id==='test-paint').presentation,presentation);
  await plugins.setEnabled('test-paint',true);
  assert.equal(globalThis[activations],2);
  await plugins.setEnabled('test-paint',false);
  await writeFile(join(pkg,'index.mjs'),'throw Error("should never execute changed bytes")');
  const after=await createPlugins(store);
  assert.equal(after.has('media.paint'),false);
  assert.match(after.describe([],true).plugins.find(p=>p.id==='test-paint').error,/已变更/);
  await assert.rejects(after.setEnabled('test-paint',true),/已变更/);
  await assert.rejects(generateMedia({protocol:'paint'},{prompt:'sample'}),/安装/);
});

test('HTTP catalog gates authoring, media configuration, quota, assistant and saved profiles independently',async t=>{
  const dir=await temporary(t),app=await createApp({dataDir:dir,seedExample:false});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));});
  const base='http://127.0.0.1:'+app.server.address().port;
  const boot=async()=> (await fetch(base+'/api/bootstrap?pi=skip')).json();
  const first=await boot(),headers={'X-Studio-Token':first.token,'Content-Type':'application/json'};
  const change=(id,method='PUT')=>fetch(base+'/api/plugins/'+id,{method,headers,body:'{}'});
  const toggle=(id,enabled)=>fetch(base+'/api/plugins/'+id+'/enabled',{method:'PUT',headers,body:JSON.stringify({enabled})});
  assert.equal(first.capabilities.live2d,false);assert.equal(first.capabilities.studioAgent,false);
  assert.deepEqual(first.mediaProtocols,{});
  for(const path of ['/api/live2d/health','/api/studio-agent/info','/vendor/anime25/index.html?studio=1']) assert.equal((await fetch(base+path)).status,409);
  assert.equal((await fetch(base+'/vendor/anime25/index.html?player=1')).status,200);
  assert.equal((await fetch(base+'/live2d.mjs')).status,404);
  const profile={id:'image',name:'Existing',protocol:'novelai-image',baseUrl:'https://example.invalid',model:'nai-diffusion-5-full',apiKey:'test-fixture'};
  const save=media=>fetch(base+'/api/settings?pi=skip',{method:'PUT',headers,body:JSON.stringify({media})});
  assert.equal((await save({profiles:[profile]})).status,409);
  assert.equal((await change('novelai')).status,200);
  assert.equal((await save({profiles:[profile],assignments:{portrait:'image'}})).status,200);
  assert.ok((await boot()).workflows.some(w=>w.id==='api-image'));
  assert.equal((await toggle('novelai',false)).status,200);
  const disabled=await boot();assert.equal(disabled.workflows.some(w=>w.id==='api-image'),false);
  assert.equal(disabled.installedPlugins.some(p=>p.id==='novelai'),false);
  assert.equal((await fetch(base+'/api/media-profiles/image/usage')).status,409);
  assert.equal((await save(disabled.settings.media)).status,200);
  assert.equal(app.getSettings().media.profiles[0].apiKey,'test-fixture');
  assert.equal((await change('novelai')).status,200);
  assert.equal((await boot()).workflows.some(w=>w.id==='api-image'),false);
  assert.equal((await toggle('novelai',true)).status,200);
  assert.ok((await boot()).workflows.some(w=>w.id==='api-image'));
  assert.equal((await change('live2d-studio')).status,200);
  assert.equal((await fetch(base+'/live2d.mjs')).status,200);
  assert.equal((await toggle('live2d-studio',false)).status,200);
  assert.equal((await fetch(base+'/live2d.mjs')).status,404);
  assert.equal((await fetch(base+'/api/live2d/health')).status,409);
  assert.equal((await fetch(base+'/vendor/anime25/index.html?player=1')).status,200);
  assert.equal((await change('live2d-studio','DELETE')).status,200);
  assert.equal((await change('studio-assistant')).status,200);
  assert.equal((await fetch(base+'/api/studio-agent/info')).status,200);
  assert.equal((await toggle('studio-assistant',false)).status,200);
  assert.equal((await fetch(base+'/api/studio-agent/info')).status,409);
  assert.equal((await fetch(base+'/studio-agent.mjs')).status,404);
  assert.equal((await toggle('studio-assistant',true)).status,200);
  assert.equal((await fetch(base+'/api/studio-agent/info')).status,200);
});
