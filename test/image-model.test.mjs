import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createImageModelManager} from '../server/image-model.mjs';
import {createApp} from '../server/index.mjs';
import {fixedRuntime} from '../server/fixed-media.mjs';

const manifest=JSON.parse(await readFile(new URL('../scripts/fixed-media/qwen-image-2.1.json',import.meta.url)));
const total=manifest.files.reduce((sum,f)=>sum+f.size,0);
const state=ready=>({ready,venvReady:ready,runtimeReady:ready,files:manifest.files.map(({name,size})=>({
  name,size,location:ready?'external':'missing',verified:ready
})),remainingBytes:ready?0:total,freeBytes:total*2,runtime:{reason:ready?'':'runtime_missing'}});
async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'gal-image-model-'));
  const store=new Store(dir);await store.init();
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return store;
}
async function until(manager,status){
  for(let attempt=0;attempt<150;attempt++){
    const value=await manager.describe(true);
    if(value.operation?.status===status)return value;
    await delay(10);
  }
  assert.fail('Timed out waiting for '+status);
}

test('image-only environment becomes available to every image kind and preserves the audio environment',async t=>{
  const store=await fixture(t),home=store.root;
  const bin=process.platform==='win32'?'Scripts/python.exe':'bin/python';
  const python=join(home,'qwen-image-venv',bin),shared=join(home,'venv',bin);
  for(const file of [python,shared]){await mkdir(dirname(file),{recursive:true});await writeFile(file,'');}
  const previous=process.env.GAL_STUDIO_MEDIA_PYTHON;
  delete process.env.GAL_STUDIO_MEDIA_PYTHON;
  try{
    for(const kind of ['background','cg','portrait'])assert.equal(fixedRuntime(kind,home).python,python);
    for(const kind of ['voice','bgm','sfx'])assert.equal(fixedRuntime(kind,home).python,shared);
  }finally{if(previous!==undefined)process.env.GAL_STUDIO_MEDIA_PYTHON=previous;}
});

test('prepare reserves one operation, cancellation retains its receipt and retry tracks the selected source',async t=>{
  const store=await fixture(t),sources=[];
  let installed=false;
  const run=async({action,source,signal,onProgress})=>{
    if(action==='status')return state(installed);
    sources.push(source);
    if(sources.length===1){
      onProgress({stage:'download',file:manifest.files[0].name,completedBytes:128,totalBytes:1024});
      await new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    }
    installed=true;return state(true);
  };
  const manager=await createImageModelManager(store,()=>({modelDownloadSource:'huggingface'}),{run,home:store.root});
  assert.equal((await manager.describe(false)).canManage,false);
  const results=await Promise.allSettled([manager.change('install',{}),manager.change('install',{})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  const {operation}=await manager.describe(true);
  assert.equal(operation.completedBytes,128);assert.equal(operation.file,manifest.files[0].name);
  await manager.change('cancel',{});
  await until(manager,'cancelled');
  const restarted=await createImageModelManager(store,()=>({}),{run,home:store.root});
  assert.equal((await restarted.describe(true)).operation.id,operation.id);
  await restarted.change('install',{source:'modelscope'});
  const finished=await until(restarted,'completed');
  assert.equal(finished.ready,true);assert.deepEqual(sources,['huggingface','modelscope']);
  assert.equal(finished.verifiedBytes,total);assert.equal(finished.files[0].location,'external');
});

test('restart surfaces an interrupted operation and failed offline checks give actionable errors',async t=>{
  const store=await fixture(t);
  await store.atomic(join(store.root,'qwen-image-operation.json'),{id:'previous',action:'install',status:'running',source:'modelscope'});
  const actions=[];
  const run=async({action})=>{actions.push(action);return state(false);};
  const manager=await createImageModelManager(store,()=>({}),{run,home:store.root});
  const first=await manager.describe(true);
  assert.equal(first.operation.status,'interrupted');assert.deepEqual(actions,['status']);
  await manager.change('check',{});
  const result=await until(manager,'failed');
  assert.equal(result.operation.code,'offline_missing');assert.equal(result.ready,false);
  assert(!actions.includes('install'));
  await assert.rejects(manager.change('install',{source:'unlisted'}),/下载源无效/);
  await assert.rejects(manager.change('install',{path:'private'}),/字段无效/);
});

test('missing Python leaves the manifest readable and redacts exception details',async t=>{
  const store=await fixture(t);
  const run=async()=>{throw Object.assign(Error('secret diagnostic path'),{code:'python_missing'});};
  const manager=await createImageModelManager(store,()=>({}),{run,home:store.root});
  const result=await manager.describe(false);
  assert.equal(result.ready,false);assert.equal(result.totalBytes,total);assert.equal(result.remainingBytes,null);
  assert(result.inspectionUnavailable);assert(Number.isSafeInteger(result.freeBytes));
  assert.match(result.runtime.reason,/Python 3/);assert(!JSON.stringify(result).includes('secret'));
  await manager.change('install',{});assert.equal((await until(manager,'failed')).operation.code,'python_missing');
});

test('offline check distinguishes a missing image environment from a broken one',async t=>{
  const store=await fixture(t);
  let reason='venv_missing';
  const actions=[];
  const run=async({action})=>{
    actions.push(action);
    return {...state(true),ready:false,venvReady:false,venv:{location:'managed',reason}};
  };
  const manager=await createImageModelManager(store,()=>({}),{run,home:store.root});
  for(const code of ['venv_missing','venv_failed']){
    reason=code;
    const started=await manager.change('check',{});
    const failed=await until(manager,'failed');
    assert.equal(failed.operation.id,started.operation.id);
    assert.equal(failed.operation.code,code);
    assert.equal(failed.operation.error,failed.venv.reason);
    assert.equal(failed.weightsReady,true);
    assert.equal(failed.runtimeReady,true);
    const persisted=JSON.parse(await readFile(join(store.root,'qwen-image-operation.json'),'utf8'));
    assert.equal(persisted.code,code);
  }
  assert.deepEqual(actions.filter(action=>action!=='status'),['check','check']);
});

test('HTTP model preparation requires administrator and CSRF, editors can inspect, viewers cannot read',async t=>{
  const store=await fixture(t);
  // Scope all real Python filesystem reads to the disposable environment and fail fast if one starts.
  const home=process.env.GAL_STUDIO_MEDIA_HOME;
  process.env.GAL_STUDIO_MEDIA_HOME=store.root;
  try{
    await writeFile(join(store.root,'local.json'),'invalid json');
    const app=await createApp({dataDir:store.root,seedExample:false});
    await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
    try{
      const url='http://127.0.0.1:'+app.server.address().port;
      const path='/api/models/qwen-image';
      const request=(path,headers={},body)=>fetch(url+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});
      async function login(token){
        const response=await request('/api/auth/login',{}, {token});assert.equal(response.status,200);
        const Cookie=response.headers.get('set-cookie').split(';')[0];
        const me=await(await request('/api/auth/me',{Cookie})).json();
        return {Cookie,'X-Studio-Token':me.token};
      }
      const admin=await login((await readFile(join(store.root,'initial-admin-token.txt'),'utf8')).trim());
      const audit='/api/models/simple-immersive';
      assert.equal((await request(audit)).status,401);
      const dashboard=await(await request(audit,admin)).json();
      assert.deepEqual(dashboard.capabilities.map(c=>c.id),['text','image','voice','sfx','bgm-score','bgm']);
      assert(dashboard.capabilities.every(c=>c.checks.length&&c.guidance));assert.equal(dashboard.canManage,true);
      assert.equal((await request(audit+'/check',{Cookie:admin.Cookie},{})).status,403);
      assert.equal((await request(audit+'/check',admin,{command:'install'})).status,400);
      const started=await request(audit+'/check',admin,{});
      assert.equal(started.status,202);
      const {operation}=await started.json();assert.equal(operation.status,'running');
      let finished;
      for(let i=0;i<100;i++){
        finished=await(await request(audit,admin)).json();
        if(finished.operation.status!=='running')break;
        await delay(10);
      }
      assert.equal(finished.operation.id,operation.id);assert.equal(finished.operation.status,'completed');
      assert.equal(finished.capabilities.find(c=>c.id==='voice').status,'invalid');
      assert.equal((await request('/simple-model-audit.mjs',admin)).status,200);
      assert.equal((await request(path)).status,401);
      assert.equal((await(await request(path,admin)).json()).canManage,true);
      assert.equal((await request(path+'/install',{Cookie:admin.Cookie},{})).status,403);
      for(const role of ['editor','viewer']){
        const issued=await(await request('/api/auth/tokens',admin,{name:role,role})).json();
        const user=await login(issued.token);
        const dashboard=await request(audit,user);
        assert.equal(dashboard.status,role==='editor'?200:403);
        if(role==='editor')assert.equal((await dashboard.json()).canManage,false);
        assert.equal((await request(audit+'/check',user,{})).status,403);
        const response=await request(path,user);
        assert.equal(response.status,role==='editor'?200:403);
        if(role==='editor')assert.equal((await response.json()).canManage,false);
        for(const action of ['install','cancel','check'])assert.equal((await request(path+'/'+action,user,{})).status,403);
      }
      assert.equal((await request(path+'/install',admin,{source:'unlisted'})).status,400);
      assert.equal((await request(path+'/check',admin,{environment:{}})).status,400);
      assert.equal((await request(path+'/check',admin,{})).status,202);
      assert.equal((await request('/model-preparation.mjs',admin)).status,200);
    }finally{await new Promise(r=>app.server.close(r));}
  }finally{if(home===undefined)delete process.env.GAL_STUDIO_MEDIA_HOME;else process.env.GAL_STUDIO_MEDIA_HOME=home;}
});
