import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn} from '../server/engine.mjs';
import {ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {enhanceMediaPrompt} from './helpers/prompt-enhancer.mjs';

test('music polishing improves caption while preserving supplied lyrics byte for byte',async()=>{
  const input={kind:'bgm',prompt:'轻柔钢琴，80 BPM，可循环',lyrics:'[verse]\n夏日的风',negative:''};let instructions='';
  const result=await enhanceMediaPrompt({provider:'pi',piModel:'Qwen3.8-27B'},input,{generateFn:async(_,system)=>{instructions=system;return {text:JSON.stringify({prompt:'Global Metadata: gentle piano, 80 BPM, seamless loop. Vocal Details: use the provided lyrics. Arrangement: soft dynamics.',negative:'',lyrics:input.lyrics}),model:'Qwen3.8-27B',provider:'test'};}});
  assert.match(instructions,/Global Metadata/);assert.match(instructions,/逐字保留/);assert.equal(result.lyrics,input.lyrics);
});

test('music queue polishes by default, supports explicit choice, and never submits after polishing failure',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-music-')),store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
  const prompts=[];let calls=0,fail=false;
  const remote=createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');
    if(req.url==='/prompt'){let body='';for await(const c of req)body+=c;prompts.push(JSON.parse(body).prompt);return res.end(JSON.stringify({prompt_id:'music-'+prompts.length}));}
    if(req.url.startsWith('/history/')){const key=req.url.split('/').at(-1);return res.end(JSON.stringify({[key]:{status:{completed:true},outputs:{'35':{audio:[{filename:key+'.mp3',type:'output'}]}}}}));}
    if(req.url.startsWith('/view?')){res.setHeader('Content-Type','audio/mpeg');return res.end(Buffer.from('test-audio-'+prompts.length));}res.writeHead(404);res.end('{}');
  });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const config={promptEnhancer:{provider:'pi',piModel:'Qwen3.8-27B'},comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,concurrency:1}};
  const queue=new MediaQueue(store,()=>config,{enhance:async(_,input)=>{calls++;if(fail)throw Error('music polisher failed');return {prompt:'Polished: '+input.prompt,negative:'',lyrics:input.lyrics,provenance:{model:'Qwen3.8-27B'}};}});
  const wait=async job=>{for(let i=0;i<150&&!['failed','ready'].includes(job.status);i++)await delay(10);};
  try{
    let p=await createProject(store,{title:'Music',premise:'test',characters:[]});p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'chapter',location:'sea',lines:[{speaker:'narrator',text:'summer'}],choices:[{label:'继续'},{label:'返回'}],stateDelta:{},media:{bgm:'轻柔钢琴'}}});
    const enqueue=overrides=>queue.enqueue(p.id,p.sessions[0].id,p.sessions[0].frames[0].id,'bgm','builtin-minimax-music3',overrides);
    const polished=await enqueue({musicMode:'theme-song',lyrics:'原始歌词'});await wait(polished);assert.equal(polished.status,'ready');assert.equal(polished.enhancePrompt,true);assert.equal(prompts[0]['13'].inputs.caption,'Polished: 轻柔钢琴');assert.equal(prompts[0]['13'].inputs.lyrics,'原始歌词');
    const raw=await enqueue({prompt:'原文音乐',enhancePrompt:false});await wait(raw);assert.equal(raw.status,'ready');assert.equal(calls,1);assert.equal(prompts[1]['13'].inputs.caption,'原文音乐');
    config.promptEnhancer.enabled=false;fail=true;
    const blocked=await enqueue({prompt:'不同的音乐',enhancePrompt:true});await wait(blocked);assert.equal(blocked.status,'failed');assert.equal(prompts.length,2);assert.match(blocked.error,/polisher failed/);
    await assert.rejects(enqueue({enhancePrompt:'yes'}),/布尔值/);
    fail=false;const previous=(await store.get('projects',p.id)).sessions;
    for(let i=0;i<2;i++){const job=await enqueue({target:'library',assetName:'独立音乐',scope:'common',prompt:'素材库钢琴 '+i,enhancePrompt:true});await wait(job);assert.equal(job.status,'ready');assert.equal(job.assetName,i?'独立音乐 (2)':'独立音乐');assert.equal(job.promptEnhancement.model,'Qwen3.8-27B');}
    const after=await store.get('projects',p.id);assert.deepEqual(after.sessions,previous);assert.equal(after.libraryAssets.length,2);
  }finally{queue.stop();await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});

