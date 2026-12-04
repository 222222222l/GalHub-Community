import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,projectState} from '../server/engine.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';

test('cover API defaults to Krea 2 widescreen and durable UI assets, with isolated failure and restart recovery',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-cover-'));
  const png=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([20,80,50,255,60,90,70,255])});
  let fail=false;const submissions=[];
  const remote=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/prompt'){let body='';for await(const chunk of req)body+=chunk;submissions.push(JSON.parse(body));if(fail){res.writeHead(500);res.end('mock failure');}else res.end(JSON.stringify({prompt_id:'cover-'+submissions.length}));}
    else if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1);res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'9':{images:[{filename:'cover.png',type:'output'}]}}}}));}
    else if(req.url.startsWith('/view?')){res.setHeader('Content-Type','image/png');res.end(png);}
    else{res.writeHead(404);res.end('{}');}
  });
  await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.server.address().port+'/api',boot=await(await fetch(base+'/bootstrap')).json(),headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
  let restored;
  const wait=async job=>{for(let n=0;n<200;n++){if(['ready','failed','cancelled'].includes(job.status))return;await delay(10);}throw Error('cover queue timeout');};
  try{
    const settings=await fetch(base+'/settings',{method:'PUT',headers,body:JSON.stringify({promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,autoGenerate:false,pollMs:1}})});assert.equal(settings.status,200);
    const p=await createProject(app.store,{title:'cover without scenes',premise:'quiet school',characters:[]});
    const original=await app.store.get('projects',p.id);
    const preset=await app.store.get('workflows','builtin-krea2-t2i');
    const response=await fetch(base+'/projects/'+p.id+'/cover-media',{method:'POST',headers,body:JSON.stringify({prompt:'Quiet school title cover, no text',width:1536,height:864})});assert.equal(response.status,202);
    const job=app.queue.jobs.get((await response.json()).id);await wait(job);assert.equal(job.status,'ready',job.error);
    assert.equal(job.workflowId,'builtin-krea2-t2i');assert.equal(job.target,'title-cover');assert.equal(job.uiSlot,'titleBackground');
    assert.equal(submissions[0].prompt['6'].inputs.width,1536);assert.equal(submissions[0].prompt['6'].inputs.height,864);
    assert.deepEqual(await app.store.get('workflows',preset.id),preset,'shared preset remains unchanged');
    const saved=await app.store.get('projects',p.id);assert.equal(projectState(saved.sessions[0]).frames.length,0);assert.deepEqual(saved.gameUI,original.gameUI);
    assert.equal(saved.uiAssets[0].slot,'titleBackground');assert.equal(saved.uiEvents[0].type,'ui.asset.attached');
    // 落库是异步的：内存对象先 ready，磁盘记录可能还在写。
    const persistedJob=async id=>{for(let n=0;n<200;n++){const rec=await app.store.get('jobs',id);if(rec.status!=='running')return rec;await delay(10);}return app.store.get('jobs',id);};
    assert.equal((await persistedJob(job.id)).status,'ready');
    const matches=(await assetLibrary(app.store)).items.filter(a=>a.asset.filename===job.asset.filename);assert.equal(matches.length,1);assert.equal(matches[0].kind,'ui');
    fail=true;
    const bad=await app.queue.enqueue(p.id,null,null,'background',preset.id,{target:'title-cover',prompt:'failure case'});await wait(bad);assert.equal(bad.status,'failed');
    assert.deepEqual((await app.store.get('projects',p.id)).uiAssets,saved.uiAssets,'failed cover cannot overwrite layout or assets');
    fail=false;
    app.queue.stop();
    const pending=await app.queue.enqueue(p.id,null,null,'background',preset.id,{target:'title-cover',prompt:'restart case'});
    assert.equal(pending.status,'queued');
    restored=new MediaQueue(app.store,app.getSettings);await restored.init();
    const recovered=restored.jobs.get(pending.id);assert.equal(recovered.status,'interrupted');assert.equal(recovered.target,'title-cover');
    await restored.retry(pending.id);await wait(recovered);assert.equal(recovered.status,'ready',recovered.error);
    const end=await app.store.get('projects',p.id);assert.equal(projectState(end.sessions[0]).frames.length,0);assert.equal(end.uiAssets.length,1,'identical output is not duplicated');
    assert.deepEqual(end.gameUI,original.gameUI,'generated cover still requires explicit application');
  }finally{restored?.stop();app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});
