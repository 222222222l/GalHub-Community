import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createWebgalBuilds} from '../server/webgal-builds.mjs';
import {webgalCapabilities} from '../server/webgal-runtime.mjs';
import {createProject,saveWebgalScript} from '../server/engine.mjs';
import {permitted} from '../server/auth.mjs';
import {hash} from '../server/util.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
const source={version:1,entry:'game/scene/start.txt',speakers:['旁白'],files:[{path:'game/scene/start.txt',text:'旁白:固定修订;\nend;\n'}],resources:[]};
const delayedWorker=new URL('data:text/javascript,'+encodeURIComponent("import {parentPort,workerData} from 'node:worker_threads';import {writeFile} from 'node:fs/promises';await writeFile(workerData.output,'partial');parentPort.postMessage({phase:'archive'});setInterval(()=>{},1000);"));
async function fixture(t,options){const root=await mkdtemp(join(tmpdir(),'galhub-build-')),store=new Store(root);await store.init();const manager=createWebgalBuilds(store,options);t.after(async()=>{await manager.stop();await rm(root,{recursive:true,force:true});});return {root,store,manager,project:{id:'project-a',title:'发布测试',revision:1,webgal:source}};}
async function waitFor(read,predicate){for(let i=0;i<300;i++){const task=await read();if(predicate(task))return task;await new Promise(r=>setTimeout(r,20));}throw Error('Build state timeout');}

test('build queue deduplicates concurrent requests, isolates owners and cancels running and queued work',async t=>{
  const {manager,project,root}=await fixture(t,{workerUrl:delayedWorker});
  const [a,b]=await Promise.all([manager.start(project,'alice'),manager.start(project,'alice')]);assert.equal(a.task.id,b.task.id);assert.equal(b.reused,true);
  const second=await manager.start({...project,revision:2},'alice');assert.equal(second.task.status,'queued');
  const other=await manager.start(project,'bob');assert.notEqual(other.task.id,a.task.id);assert.equal(other.reused,false);
  await assert.rejects(manager.start({...project,revision:3},'alice'),e=>e.status===429);
  await assert.rejects(manager.get(a.task.id,'project-a','bob'),e=>e.status===404);
  await assert.rejects(manager.cancel(a.task.id,'project-b','alice'),e=>e.status===404);
  await assert.rejects(manager.download(a.task.id,'project-a','alice'),e=>e.status===409);
  await waitFor(()=>manager.get(a.task.id,'project-a','alice'),x=>x.phase==='archive');
  assert.equal((await manager.cancel(second.task.id,'project-a','alice')).status,'cancelled');
  assert.equal((await manager.cancel(a.task.id,'project-a','alice')).status,'cancelled');
  assert.equal((await manager.cancel(a.task.id,'project-a','alice')).status,'cancelled');
  await waitFor(()=>manager.get(other.task.id,'project-a','bob'),x=>x.phase==='archive');await manager.cancel(other.task.id,'project-a','bob');
  assert.deepEqual((await readdir(join(root,'webgal-builds'))).filter(n=>n.endsWith('.zip')||n.endsWith('.part')),[]);
  assert.equal((await manager.list('project-a','bob')).items.length,1);
  assert.equal((await manager.start(project,'alice')).reused,false);
});

test('restart marks interrupted builds failed and removes partial artifacts',async t=>{
  const {manager,store,project,root}=await fixture(t,{workerUrl:delayedWorker});
  const {task}=await manager.start(project,'alice');await manager.stop();
  const record=join(root,'webgal-builds',task.id+'.json'),saved=JSON.parse(await readFile(record,'utf8'));saved.status='running';await store.atomic(record,saved);await writeFile(join(root,'webgal-builds',task.id+'.zip.part'),'partial');
  const newest={...saved,id:'00000000000000000000000000000000',status:'cancelled',createdAt:new Date(Date.now()+1000).toISOString()};await store.atomic(join(root,'webgal-builds',newest.id+'.json'),newest);
  const restarted=createWebgalBuilds(store);t.after(()=>restarted.stop());
  const restored=await restarted.get(task.id,'project-a','alice');assert.equal(restored.status,'failed');assert.match(restored.error,/重启/);assert.equal((await readdir(join(root,'webgal-builds'))).some(n=>n.endsWith('.part')),false);
  assert.equal((await restarted.list('project-a','alice')).items[0].id,newest.id);
});

test('invalid sources fail with a durable diagnostic and cannot download or reuse success',async t=>{
  const {manager,project,root}=await fixture(t);project.webgal={...source,files:[{path:'game/scene/start.txt',text:'changeBg:missing.png;\n'}]};
  const {task}=await manager.start(project,'alice'),failed=await waitFor(()=>manager.get(task.id,'project-a','alice'),x=>x.status==='failed');assert.match(failed.error,/检查未通过/);
  assert.equal(JSON.parse(await readFile(join(root,'webgal-builds',task.id+'.json'),'utf8')).status,'failed');
  await assert.rejects(manager.download(task.id,'project-a','alice'),e=>e.status===409);assert.equal((await manager.start(project,'alice')).reused,false);
});

test('HTTP background build pins a revision, downloads identical cached bytes and survives reopening',async t=>{
  if((await webgalCapabilities()).runtime.status!=='installed')return t.skip('官方运行时未安装，其他队列/取消/权限测试仍执行');
  const root=await mkdtemp(join(tmpdir(),'galhub-build-http-')),app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.server.address().port,p=await createProject(app.store,{title:'构建固定快照',premise:'测试',characters:[]}),first=await saveWebgalScript(app.store,p.id,{revision:0,baseHash:null,document:source}),{token}=await(await fetch(base+'/api/bootstrap')).json();
  const url=base+'/api/projects/'+p.id+'/webgal-build',post=(suffix,input)=>fetch(url+suffix,{method:'POST',headers:{'X-Studio-Token':token},body:JSON.stringify(input)});
  assert.equal((await post('',{revision:0,baseHash:first.hash})).status,409);assert.equal((await post('',{revision:1,baseHash:'wrong'})).status,409);
  assert.equal((await fetch(url,{method:'POST',body:JSON.stringify({revision:1,baseHash:first.hash})})).status,403);
  const response=await post('',{revision:1,baseHash:first.hash});assert.equal(response.status,200);const {task}=await response.json();assert.equal(task.status,'queued');
  const duplicate=await(await post('',{revision:1,baseHash:first.hash})).json();assert.equal(duplicate.task.id,task.id);assert.equal(duplicate.reused,true);
  const changed=structuredClone(source);changed.files[0].text='旁白:后续修订;\nend;\n';await saveWebgalScript(app.store,p.id,{revision:1,baseHash:first.hash,document:changed});
  const ready=await waitFor(async()=>await(await fetch(url+'?id='+task.id)).json(),x=>['ready','failed'].includes(x.status));assert.equal(ready.status,'ready',ready.error);assert.equal(ready.manifest.revision,1);assert.equal(ready.manifest.sourceHash,first.hash);
  const download=await fetch(url+'-download?id='+task.id),bytes=Buffer.from(await download.arrayBuffer());assert.equal(download.headers.get('x-studio-revision'),'1');assert.equal(hash(bytes),ready.sha256);
  assert.equal(hash(Buffer.from(await(await fetch(url+'-download?id='+task.id)).arrayBuffer())),ready.sha256);
  assert.equal((await(await fetch(url)).json()).items[0].status,'ready');assert.equal('owner' in ready,false);assert.equal('key' in ready,false);
  const record=JSON.parse(await readFile(join(root,'webgal-builds',task.id+'.json'),'utf8')),persisted=createWebgalBuilds(app.store);
  assert.equal((await persisted.get(task.id,p.id,record.owner)).status,'ready');assert.equal(hash((await persisted.download(task.id,p.id,record.owner)).bytes),ready.sha256);
  await writeFile(join(root,'webgal-builds',task.id+'.zip'),Buffer.alloc(bytes.length));
  await assert.rejects(persisted.download(task.id,p.id,record.owner),e=>e.status===409);assert.equal((await persisted.get(task.id,p.id,record.owner)).status,'failed');await persisted.stop();
  assert.equal((await app.store.get('projects',p.id)).revision,2);
});

test('expired completed artifacts are pruned and no longer returned as reusable tasks',async t=>{
  const {manager,store,project,root}=await fixture(t,{workerUrl:delayedWorker});const {task}=await manager.start(project,'alice');await manager.stop();
  const record=join(root,'webgal-builds',task.id+'.json'),saved=JSON.parse(await readFile(record,'utf8'));saved.status='ready';saved.bytes=3;saved.createdAt=new Date(Date.now()-25*3600000).toISOString();await store.atomic(record,saved);await writeFile(join(root,'webgal-builds',task.id+'.zip'),'old');
  const restarted=createWebgalBuilds(store,{workerUrl:delayedWorker});t.after(()=>restarted.stop());assert.deepEqual((await restarted.list(project.id,'alice')).items,[]);assert.deepEqual(await readdir(join(root,'webgal-builds')),[]);
});

test('editor can manage builds while viewer cannot initiate or read them',()=>{
  for(const [action,method] of [['build','GET'],['build','POST'],['build-cancel','POST'],['build-download','GET']]){const path='/api/projects/example/webgal-'+action;assert.equal(permitted('editor',path,method),true);assert.equal(permitted('viewer',path,method),false);}
});
