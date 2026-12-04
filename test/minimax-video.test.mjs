import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp} from '../server/index.mjs';
import {createProject} from '../server/engine.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {hash} from '../server/util.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {MINIMAX_VIDEO_WORKFLOWS} from '../server/minimax-video.mjs';
import {applyVideoDuration} from '../server/comfy.mjs';
import {ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';

test('MiniMax video presets keep ordinary and four-step samplers distinct and map seconds onto the model frame grid',()=>{
  const [base,turbo]=structuredClone(MINIMAX_VIDEO_WORKFLOWS);
  assert.equal(base.graph['9'].inputs.steps,20);assert.equal(base.graph['16'],undefined);
  assert.equal(turbo.graph['9'].inputs.steps,4);assert.match(turbo.graph['16'].inputs.lora_name,/turbo_4step/);
  applyVideoDuration(base,5);assert.equal(base.graph['5'].inputs.length,124);
  applyVideoDuration(base,8);assert.equal((base.graph['5'].inputs.length-5)%17,0);
  assert.throws(()=>applyVideoDuration(base,11),/视频时长/);assert.throws(()=>applyVideoDuration(base,NaN),/视频时长/);
  assert.throws(()=>applyVideoDuration({graph:{}},5),/视频时长控制/);
});

test('assistant video generation uses the shared Comfy queue, accepts SaveVideo output and rejects still-image substitutes',async t=>{
  let onlyImage=false;const prompts=[];
  const remote=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/upload/image'){for await(const c of req){}res.end('{"name":"reference-upload.png"}');}
    else if(req.url==='/prompt'){let body='';for await(const c of req)body+=c;prompts.push(JSON.parse(body).prompt);res.end(JSON.stringify({prompt_id:'video-'+prompts.length}));}
    else if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1);res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'15':{images:[{filename:'preview.png',type:'output'}],...(onlyImage?{}:{video:[{filename:'trailer.mp4',type:'output'}]})}}}}));}
    else if(req.url.startsWith('/view?'))res.end('fixture-mp4-bytes');
    else{res.statusCode=404;res.end('{}');}
  });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const root=await mkdtemp(join(tmpdir(),'gal-video-')),app=await createApp({dataDir:root,seedExample:false});
  t.after(async()=>{app.queue.stop();remote.closeAllConnections();await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});});
  const settings=app.getSettings();settings.comfy={...settings.comfy,baseUrl:'http://127.0.0.1:'+remote.address().port,pollMs:1,autoGenerate:false};
  const old=await app.store.get('workflows','builtin-minimax-h3-i2v-turbo4');old.templateVersion=1;old.controls=old.controls.filter(c=>c.input!=='steps');old.graph['9'].inputs.steps=6;await app.store.put('workflows',old);await ensureBuiltinWorkflows(app.store);
  const upgraded=await app.store.get('workflows',old.id);assert(upgraded.controls.some(c=>c.input==='steps'));assert.equal(upgraded.graph['9'].inputs.steps,6,'adding controls must preserve saved settings');
  upgraded.graph['9'].inputs.steps=4;await app.store.put('workflows',upgraded);
  let p=await createProject(app.store,{title:'宣传片',premise:'test',characters:[]});
  const bytes=encodeRgbaPng({width:1,height:1,pixels:Buffer.from([20,30,40,255])}),filename=hash(bytes)+'.png';
  await writeFile(join(root,'assets',filename),bytes);
  p=(await app.store.transaction(p.id,p.revision,q=>registerLibraryAsset(q,'background',{filename,mime:'image/png',url:'/assets/'+filename,hash:hash(bytes),bytes:bytes.length},{name:'参考封面'}))).project;
  const run=createStudioTools({store:app.store,queue:app.queue,getSettings:app.getSettings,projectId:p.id,scope:'project',role:'admin'});
  async function generate(){
    const result=await run('game_media',{revision:(await app.store.get('projects',p.id)).revision,kind:'video',target:'library',workflowId:'builtin-minimax-h3-i2v-turbo4',reference:filename,prompt:'Subtle rainy-night motion',durationSeconds:5,samplingSteps:8,width:1280,height:736,enhancePrompt:false});
    const job=app.queue.jobs.get(result.id);for(let i=0;i<300&&!['ready','failed'].includes(job.status);i++)await delay(10);return job;
  }
  const first=await generate();assert.equal(first.status,'ready',first.error);assert.equal(first.asset.mime,'video/mp4');assert.match(first.asset.filename,/\.mp4$/);
  assert.equal(prompts[0]['4'].inputs.image,'reference-upload.png');assert.equal(prompts[0]['5'].inputs.length,124);assert.equal(prompts[0]['5'].inputs.prompt,'Subtle rainy-night motion');
  assert.equal(prompts[0]['9'].inputs.steps,8);assert.equal(prompts[0]['5'].inputs.width,1280);assert.equal(prompts[0]['5'].inputs.height,736);assert.match(prompts[0]['16'].inputs.lora_name,/turbo_4step/);
  assert.equal((await app.store.get('workflows','builtin-minimax-h3-i2v-turbo4')).graph['9'].inputs.steps,4,'per-job override must not change the shared preset');
  const saved=await app.store.get('projects',p.id);assert.equal(saved.libraryAssets.filter(a=>a.kind==='video').length,1);assert.equal(saved.sessions[0].events.length,p.sessions[0].events.length);
  onlyImage=true;const failed=await generate();assert.equal(failed.status,'failed');assert.match(failed.error,/没有输出匹配的视频/);assert.equal((await app.store.get('projects',p.id)).libraryAssets.filter(a=>a.kind==='video').length,1);
  await assert.rejects(app.queue.enqueue(p.id,p.sessions[0].id,null,'video','builtin-minimax-h3-i2v',{prompt:'bad target'}),/素材库/);
});
