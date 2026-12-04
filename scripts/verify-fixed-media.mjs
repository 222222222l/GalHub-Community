// Real-model smoke test. Writes into a separate temporary project and reuses the configured model cache.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,projectState} from '../server/engine.mjs';
import {FIXED} from '../server/fixed-media.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {hash} from '../server/util.mjs';

await mkdir('.tmp',{recursive:true});
const root=await mkdtemp(resolve('.tmp','fixed-media-'));
const store=new Store(root);await store.init();
const character={id:'guide',name:'站务员',appearance:'adult woman in a blue uniform',description:'站台向导',color:'#446688'};
let p=await createProject(store,{title:'雨夜车站',premise:'站台试音',characters:[character]});
const sid=p.sessions[0].id;
p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'站台',location:'车站',lines:[{speaker:'guide',text:'列车要来了。'}],stateDelta:{},media:{},choices:[{label:'上车'},{label:'等候'}]}});
const frame=projectState((await store.get('projects',p.id)).sessions[0]).frames[0];
const queue=new MediaQueue(store,()=>({comfy:{baseUrl:'http://127.0.0.1:1',concurrency:1},media:{}}));
async function run(kind,options){
  const j=await queue.enqueue(p.id,sid,kind==='portrait'?null:frame.id,kind,FIXED[kind],{...options,width:256,height:256,workflowExplicit:true,automatic:true});
  const deadline=Date.now()+900000;
  while(['queued','running'].includes(j.status)&&Date.now()<deadline)await delay(300);
  assert.equal(j.status,'ready',j.error||kind);assert.equal(j.backend,'local');
  const bytes=await readFile(join(root,'assets',j.asset.filename));assert.equal(hash(bytes),j.asset.hash);
  console.log(kind,j.asset.filename,j.asset.bytes,j.attachment||'bound');return j.asset;
}
try{
  await run('voice',{prompt:'まもなく列車が到着します。',lineIndex:0});
  const base=await run('portrait',{characterId:character.id,prompt:'full body anime station attendant in blue uniform'});
  const mood=await run('portrait',{characterId:character.id,variant:{id:'smile',label:'微笑'},prompt:'Preserve this character, change her expression to a smile',reference:base.filename});
  const bg=await run('background',{prompt:'Empty train station at dusk, digital painting'});
  const edit=await run('background',{prompt:'Change the sky to a pink sunset and keep the station unchanged',reference:bg.filename});
  const sound=await run('sfx',{prompt:'A wooden door creaks open slowly'});
  const music=await run('bgm',{prompt:'Quiet atmospheric piano and warm strings, slow tempo'});
  const saved=await store.get('projects',p.id),shot=projectState(saved.sessions[0]).frames[0];
  assert.equal(shot.voices[0].asset.source,FIXED.voice);
  assert.equal(saved.characters[0].portrait.filename,base.filename);
  assert.equal(saved.characters[0].portraitVariants.find(v=>v.id==='smile').asset.filename,mood.filename);
  assert.notEqual(bg.filename,edit.filename);
  for(const [key,asset] of Object.entries({background:edit,sfx:sound,bgm:music}))assert.equal(shot.assets[key].filename,asset.filename);
  console.log('Verified local assets and bindings in',root);
}finally{queue.stop();}
