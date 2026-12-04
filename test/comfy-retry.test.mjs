import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp,fetch as appFetch} from './helpers/auth.mjs';
import {createProject} from '../server/engine.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';

async function backend(t){
  const calls=[];
  const server=createServer(async(req,res)=>{
    calls.push(req.method+' '+req.url);
    res.setHeader('Content-Type','application/json');
    if(req.url==='/prompt'){for await(const chunk of req){} res.end(JSON.stringify({prompt_id:'new-prompt'}));}
    else if(req.url.startsWith('/history/')){
      const id=req.url.slice('/history/'.length);
      res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'1':{images:[{filename:'result.png',type:'output'}],audio:[{filename:'result.wav',type:'output'}]}}}}));
    }else if(req.url.startsWith('/view?')){res.end('fixture-media');}
    else {res.statusCode=404;res.end('{}');}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
  return {baseUrl:'http://127.0.0.1:'+server.address().port,calls};
}
async function fixture(t,oldBase,extra={}){
  const root=await mkdtemp(join(tmpdir(),'gal-comfy-retry-'));
  const app=await createApp({dataDir:root});app.queue.stopped=true;
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});});
  const project=await createProject(app.store,{title:'Retry fixture',premise:'test',characters:[]});
  const job={id:'retry-job',projectId:project.id,kind:'background',target:'library',librarySpec:{name:'Test image'},baseUrl:oldBase,status:'failed',error:'old failure',phase:'comfy',promptId:null,attempts:1,createdAt:new Date().toISOString(),enhancePrompt:false,params:{prompt:'draw rain',seed:123},cacheKey:'old-cache',workflow:{graph:{'1':{class_type:'SaveImage',inputs:{}}},bindings:[]},...extra};
  await app.store.put('jobs',job);await app.queue.init();
  const settings=app.getSettings();settings.comfy={...settings.comfy,baseUrl:oldBase,voiceBaseUrl:'',pollMs:1};
  const run=createStudioTools({store:app.store,queue:app.queue,getSettings:app.getSettings,projectId:project.id,scope:'project',role:'admin'});
  return {...app,settings,job,run,base:'http://127.0.0.1:'+app.server.address().port};
}
async function complete(f){
  f.queue.stopped=false;f.queue.pump();
  for(let i=0;i<200;i++){
    const job=await f.store.get('jobs','retry-job');
    if(['ready','failed'].includes(job.status)&&f.queue.active===0){assert.equal(job.status,'ready',job.error);return job;}
    await delay(10);
  }
  assert.fail('queue did not finish');
}

test('queue HTTP retry uses the saved current ComfyUI address, including jobs never submitted',async t=>{
  const old=await backend(t),current=await backend(t),f=await fixture(t,old.baseUrl);
  f.settings.comfy.baseUrl=current.baseUrl;
  const boot=await (await appFetch(f.base+'/api/bootstrap')).json();
  const response=await appFetch(f.base+'/api/jobs/retry-job/retry',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Token':boot.token},body:'{}'});
  assert.equal(response.status,200,await response.text());
  const queued=await f.store.get('jobs','retry-job');assert.equal(queued.baseUrl,current.baseUrl);assert.notEqual(queued.cacheKey,'old-cache');
  const job=await complete(f);assert.equal(job.promptId,'new-prompt');assert.deepEqual(old.calls,[]);assert.equal(current.calls.filter(c=>c==='POST /prompt').length,1);
  assert.equal((await f.store.get('projects',job.projectId)).libraryAssets.length,1);
});

test('assistant retry drops old-server prompt IDs and stale outputs before resubmission',async t=>{
  const old=await backend(t),current=await backend(t),f=await fixture(t,old.baseUrl,{promptId:'old-server-prompt',asset:{filename:'stale.png'},uiParts:[{slot:'stale'}],cached:true,remoteFailed:true});
  f.settings.comfy.baseUrl=current.baseUrl;
  const receipt=await f.run('game_job',{jobId:'retry-job',operation:'retry'});assert.equal(receipt.status,'queued');
  const queued=await f.store.get('jobs','retry-job');assert.equal(queued.promptId,null);assert.equal(queued.asset,undefined);assert.equal(queued.uiParts,undefined);assert.equal(queued.cached,undefined);
  await complete(f);assert.deepEqual(old.calls,[]);assert.ok(!current.calls.some(c=>c.includes('old-server-prompt')));assert.ok(current.calls.includes('POST /prompt'));
});

test('unchanged ComfyUI address resumes the original prompt without submitting again',async t=>{
  const current=await backend(t),f=await fixture(t,current.baseUrl,{status:'interrupted',promptId:'original-prompt'});
  f.settings.comfy.baseUrl=current.baseUrl+'/';
  await f.queue.retry('retry-job');const job=await complete(f);
  assert.equal(job.promptId,'original-prompt');assert.equal(job.cacheKey,'old-cache');assert.ok(current.calls.includes('GET /history/original-prompt'));assert.ok(!current.calls.includes('POST /prompt'));
});

test('voice retry follows its current dedicated backend rather than the image backend',async t=>{
  const image=await backend(t),voice=await backend(t),f=await fixture(t,image.baseUrl,{kind:'voice',lineIndex:null,promptId:'old-voice'});
  f.settings.comfy.voiceBaseUrl=voice.baseUrl;
  await f.queue.retry('retry-job');const job=await complete(f);
  assert.equal(job.baseUrl,voice.baseUrl);assert.equal(job.asset.mime,'audio/wav');assert.deepEqual(image.calls,[]);assert.ok(voice.calls.includes('POST /prompt'));
});

test('invalid current endpoint does not destroy the failed task or its original receipt',async t=>{
  const f=await fixture(t,'http://127.0.0.1:8189',{promptId:'original-prompt'});
  f.settings.comfy.baseUrl='file:///bad';
  await assert.rejects(f.queue.retry('retry-job'),/服务地址/);
  const job=await f.store.get('jobs','retry-job');assert.equal(job.status,'failed');assert.equal(job.promptId,'original-prompt');assert.equal(f.queue.list()[0].status,'failed');
});

test('waiting ComfyUI jobs resolve connection changes when dispatched without an explicit retry',async t=>{
  const old=await backend(t),current=await backend(t),f=await fixture(t,old.baseUrl,{status:'queued'});
  const waiting=f.queue.jobs.get('retry-job');waiting.status='queued';await f.queue.save(waiting);
  f.settings.comfy.baseUrl=current.baseUrl;
  const job=await complete(f);assert.equal(job.baseUrl,current.baseUrl);assert.deepEqual(old.calls,[]);assert.ok(current.calls.includes('POST /prompt'));
});
