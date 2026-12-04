import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,projectState} from '../server/engine.mjs';
import {decodeRgbaPng,encodeRgbaPng} from '../server/png-alpha.mjs';
import {titleArtGuide,titleArtPrompt} from '../server/ui-title.mjs';

test('title art retains literal title and uses an original wide guide',()=>{
  const guide=decodeRgbaPng(titleArtGuide());assert.equal(guide.width/guide.height,3);
  assert.ok(titleArtPrompt('星屑与蝉鸣：「夏」','金色笔触').includes(JSON.stringify('星屑与蝉鸣：「夏」')));
  assert.throws(()=>titleArtPrompt('',''),/艺术字标题/);
});

test('Qwen title-art API skips rewriting, checks native alpha and leaves placement manual',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-title-art-'));let uploads=0,opaque=false;const submitted=[];
  const remote=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/upload/image'){for await(const chunk of req){}uploads++;res.end(JSON.stringify({name:'title-guide-'+uploads+'.png'}));}
    else if(req.url==='/prompt'){let body='';for await(const chunk of req)body+=chunk;submitted.push(JSON.parse(body));res.end(JSON.stringify({prompt_id:'title-'+submitted.length}));}
    else if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1);res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'9':{images:[{filename:'title.png',type:'output'}]}}}}));}
    else if(req.url.startsWith('/view?')){res.setHeader('Content-Type','image/png');res.end(encodeRgbaPng({width:2,height:1,pixels:Buffer.from([0,0,0,opaque?255:0,220,180,80,255])}));}
    else{res.writeHead(404);res.end('{}');}
  });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.server.address().port+'/api',boot=await(await fetch(base+'/bootstrap')).json(),headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
  const wait=async job=>{for(let n=0;n<200;n++){if(['ready','failed'].includes(job.status))return;await delay(10);}throw Error('title-art timeout');};
  try{
    await app.queue.plugins.change('prompt-enhancer',true);
    await fetch(base+'/settings',{method:'PUT',headers,body:JSON.stringify({promptEnhancer:{enabled:true},comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,autoGenerate:false,references:{ui:'existing-atlas.png'}}})});
    const p=await createProject(app.store,{title:'星屑与蝉鸣',premise:'summer',characters:[]}),before=await app.store.get('projects',p.id);
    const create=async input=>fetch(base+'/projects/'+p.id+'/title-art-media',{method:'POST',headers,body:JSON.stringify(input)});
    assert.equal((await create({titleText:''})).status,400);assert.equal(uploads,0);
    assert.equal((await create({titleText:p.title,workflowId:'missing-workflow'})).status,404);
    const response=await create({titleText:p.title,prompt:'金色星光艺术字'});assert.equal(response.status,202);
    const job=app.queue.jobs.get((await response.json()).id);await wait(job);assert.equal(job.status,'ready',job.error);
    assert.equal(job.workflowId,'builtin-qwen-image21-title-art');assert.equal(job.titleText,p.title);assert.equal(job.enhancePrompt,false);
    assert.equal(submitted[0].prompt['4'].inputs.image,'title-guide-1.png');assert.ok(submitted[0].prompt['5'].inputs.prompt.includes(JSON.stringify(p.title)));
    assert.equal(job.workflow.uiAtlas,undefined,'title art is never cut into UI slots');assert.ok(job.asset.alpha.transparentPixels>0);
    const saved=await app.store.get('projects',p.id);assert.equal(saved.uiAssets.length,1);assert.equal(saved.uiAssets[0].slot,'titleArt');assert.equal(saved.uiAssets[0].title,'艺术字 · '+p.title);
    assert.deepEqual(saved.gameUI,before.gameUI);assert.equal(projectState(saved.sessions[0]).frames.length,0);
    opaque=true;const badResponse=await create({titleText:'第二标题',reference:'my-style.png'});assert.equal(badResponse.status,202);
    const bad=app.queue.jobs.get((await badResponse.json()).id);await wait(bad);assert.equal(bad.status,'failed');assert.match(bad.error,/透明 PNG/);assert.equal(uploads,1,'explicit reference skips guide upload');
    assert.equal((await app.store.get('projects',p.id)).uiAssets.length,1,'opaque output cannot become a title asset');
  }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});
