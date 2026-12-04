import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,projectState} from '../server/engine.mjs';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows,updateWorkflowControls} from '../server/builtin-workflows.mjs';
import {MediaQueue,applyAudioDuration} from '../server/comfy.mjs';
import {exportHtml} from '../server/export.mjs';

test('SFX duration stays synchronized; invalid values never change a preset',()=>{
  const preset=BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-stable-audio3-small-sfx');
  const copy=structuredClone(preset);applyAudioDuration(copy,3.5);
  assert.equal(copy.graph['5'].inputs.seconds_total,3.5);assert.equal(copy.graph['6'].inputs.seconds,3.5);
  assert.equal(preset.graph['6'].inputs.seconds,5);
  const saved=updateWorkflowControls(preset,[{node:'6',input:'seconds',value:7.2}]);
  assert.equal(saved.graph['5'].inputs.seconds_total,7.2);
  for(const value of [0,120.1,1.01,NaN,Infinity,'5',null])assert.throws(()=>applyAudioDuration(copy,value),/时长/);
  assert.equal(copy.graph['6'].inputs.seconds,3.5);
  assert.throws(()=>applyAudioDuration(BUILTIN_WORKFLOWS[0],5),/未提供/);
});

for(const variant of ['small-sfx','medium'])test(variant+' SFX queue persists audio, retries the same duration, and exports without a model call',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-sfx-')),store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
  const prompts=[];let failDownload=true;
  // Transport fixture only: real decoding and acoustic properties are tested by
  // scripts/trial-sfx.mjs against a running ComfyUI, never inferred from this test.
  const bytes=Buffer.from('fLaC-transport-fixture');
  const remote=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/prompt'){let body='';for await(const c of req)body+=c;prompts.push(JSON.parse(body).prompt);return res.end(JSON.stringify({prompt_id:'sfx-'+prompts.length}));}
    if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1);return res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'9':{audio:[{filename:'effect.flac',type:'output',subfolder:'GalStudio/SFX'}]}}}}));}
    if(req.url.startsWith('/view?')){if(failDownload){failDownload=false;res.writeHead(503);return res.end('temporary failure');}res.setHeader('Content-Type','audio/flac');return res.end(bytes);}
    res.writeHead(404);res.end('{}');
  });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const config={promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,pollMs:1}};
  const queue=new MediaQueue(store,()=>config,{enhance:async()=>{throw Error('unexpected model call');}});
  const wait=async job=>{for(let i=0;i<200&&!['failed','ready'].includes(job.status);i++)await delay(10);};
  // 落库是异步的：内存对象先 ready，磁盘记录可能还在 running，机器繁忙时会读到旧值。
  const persisted=async id=>{for(let i=0;i<200;i++){const job=await store.get('jobs',id);if(job.status!=='running')return job;await delay(10);}return store.get('jobs',id);};
  try{
    let p=await createProject(store,{title:'SFX test',premise:'Rain at a school gate',characters:[]});
    p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'rain',location:'gate',lines:[{speaker:'narrator',text:'Rain.'}],choices:[{label:'Continue'},{label:'Wait'}],stateDelta:{},media:{sfx:'Rain falling on leaves, no music.'}}});
    const wf='builtin-stable-audio3-'+variant,session=p.sessions[0].id,turn=p.sessions[0].frames[0].id;
    const enqueue=options=>queue.enqueue(p.id,session,turn,'sfx',wf,options);
    await assert.rejects(enqueue({durationSeconds:0}),/时长/);assert.equal(queue.jobs.size,0);
    const job=await enqueue({durationSeconds:3.5});await wait(job);assert.equal(job.status,'failed');
    await queue.retry(job.id);await wait(job);assert.equal(job.status,'ready');assert.equal(prompts.length,1,'retry retrieves the same remote result');
    if(variant==='small-sfx')assert.equal(prompts[0]['5'].inputs.seconds_total,3.5);
    else{assert.equal(prompts[0]['4'].class_type,'CLIPTextEncode');assert.equal(prompts[0]['4'].inputs.text,'');assert.deepEqual(prompts[0]['7'].inputs.positive,['3',0]);assert.equal(prompts[0]['9'].inputs.format,'flac');}
    assert.equal(prompts[0]['6'].inputs.seconds,3.5);
    assert.equal((await store.get('workflows',wf)).graph['6'].inputs.seconds,5,'per-job duration never edits preset');
    assert.deepEqual(await readFile(join(root,'assets',job.asset.filename)),bytes);
    assert.equal((await persisted(job.id)).status,'ready');
    const saved=await store.get('projects',p.id);assert.equal(projectState(saved.sessions[0]).frames[0].assets.sfx.filename,job.asset.filename);
    const html=await exportHtml(store,saved,session);assert.ok(html.includes('data:audio/flac;base64,'));assert.equal(prompts.length,1);
    const cached=await enqueue({durationSeconds:3.5});assert.equal(cached.cached,true);
    const other=await enqueue({durationSeconds:4,target:'library',scope:'common',assetName:'Rain'});await wait(other);assert.equal(other.status,'ready');assert.equal(prompts.length,2,'different duration must not reuse cache');
    const library=(await store.get('projects',p.id)).libraryAssets;assert.equal(library.length,1);assert.equal(library[0].kind,'sfx');
  }finally{queue.stop();await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});
