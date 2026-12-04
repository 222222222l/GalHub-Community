import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows,updateWorkflowControls,workflowConfiguration} from '../server/builtin-workflows.mjs';
import {applyOutputSize,materialize,MediaQueue} from '../server/comfy.mjs';
import {Store} from '../server/store.mjs';
import {createProject} from '../server/engine.mjs';
const qwen=()=>structuredClone(BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-qwen-image21-edit'));

test('Qwen canvas sizes use the encoder 64-channel latent, independent of reference encoding',()=>{
  const workflow=qwen(),encoder=structuredClone(workflow.graph['5']);
  applyOutputSize(workflow,{width:1536,height:864});
  const graph=materialize(workflow,{prompt:'edit',negative:'',seed:1,reference:'portrait-640x1024.png'});
  assert.equal(graph.studio_canvas.class_type,'LatentUpscale');assert.equal(graph.studio_canvas.inputs.crop,'disabled');
  assert.deepEqual(graph.studio_canvas.inputs.samples,['5',2]);assert.deepEqual(graph['7'].inputs.latent_image,['studio_canvas',0]);
  // Core LatentUpscale uses /8; Qwen 2.1 decodes a /16 latent.
  assert.equal(graph.studio_canvas.inputs.width/8*16,1536);assert.equal(graph.studio_canvas.inputs.height/8*16,864);
  assert.deepEqual(workflow.graph['5'],encoder,'never resize/crop original reference inputs to force dimensions');
  const before=structuredClone(workflow);
  for(const value of [{width:1537,height:864},{width:1536},{width:0,height:864},{width:4096,height:864}])assert.throws(()=>applyOutputSize(workflow,value),/输出/);
  assert.deepEqual(workflow,before,'invalid dimensions cannot leave a partially updated graph');
  assert.throws(()=>applyOutputSize({graph:{},controls:[]},{width:512,height:512}),/未提供/);
});

test('workflow controls expose actual output pixels and preserve scale when saved',async()=>{
  const w=updateWorkflowControls(qwen(),[{node:'studio_canvas',input:'width',value:1536},{node:'studio_canvas',input:'height',value:864}]);
  assert.equal(w.graph.studio_canvas.inputs.width,768);assert.equal(w.graph.studio_canvas.inputs.height,432);
  const remote=createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(Object.fromEntries(Object.values(w.graph).map(n=>[n.class_type,{input:{}}]))));});
  await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  try{const config=await workflowConfiguration(w,{baseUrl:'http://127.0.0.1:'+remote.address().port});assert.equal(config.controls.find(c=>c.input==='width').value,1536);assert.equal(config.controls.find(c=>c.input==='height').value,864);}
  finally{await new Promise(r=>remote.close(r));}
});

test('old Qwen templates migrate idempotently and preserve models, sampling and custom graphs',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-canvas-migrate-')),store=new Store(root);await store.init();
  try{
    const old=qwen();delete old.graph.studio_canvas;old.controls=old.controls.filter(c=>c.node!=='studio_canvas');old.templateVersion=1;old.graph['7'].inputs.latent_image=['5',2];
    old.graph['1'].inputs.unet_name='custom-qwen-model.safetensors';old.graph['7'].inputs.steps=19;old.graph['5'].inputs.resolution=768;
    await store.put('workflows',old);await ensureBuiltinWorkflows(store);const next=await store.get('workflows',old.id);
    assert.equal(next.graph['1'].inputs.unet_name,'custom-qwen-model.safetensors');assert.equal(next.graph['7'].inputs.steps,19);assert.equal(next.graph['5'].inputs.resolution,768);
    assert.deepEqual(next.graph['7'].inputs.latent_image,['studio_canvas',0]);
    await ensureBuiltinWorkflows(store);assert.deepEqual(await store.get('workflows',old.id),next);
    old.graph.custom={class_type:'CustomLatent',inputs:{}};old.graph['7'].inputs.latent_image=['custom',0];await store.put('workflows',old);await ensureBuiltinWorkflows(store);
    assert.deepEqual(await store.get('workflows',old.id),old,'custom links are never silently replaced');
  }finally{await rm(root,{recursive:true,force:true});}
});

test('cover jobs respect saved Krea dimensions and isolate per-job overrides',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-cover-size-')),store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
  const settings={comfy:{baseUrl:'http://127.0.0.1:1'},promptEnhancer:{enabled:false}},queue=new MediaQueue(store,()=>settings);queue.stop();
  try{
    const p=await createProject(store,{title:'canvas',premise:'summer',characters:[]}),w=await store.get('workflows','builtin-krea2-t2i');w.graph['6'].inputs.width=768;w.graph['6'].inputs.height=512;await store.put('workflows',w);
    const first=await queue.enqueue(p.id,null,null,'background',w.id,{target:'title-cover',prompt:'cover'});
    assert.equal(first.workflow.graph['6'].inputs.width,768);assert.equal(first.workflow.graph['6'].inputs.height,512);
    const second=await queue.enqueue(p.id,null,null,'background',w.id,{target:'title-cover',prompt:'cover',width:1600,height:960});
    assert.equal(second.workflow.graph['6'].inputs.width,1600);assert.equal(second.workflow.graph['6'].inputs.height,960);
    assert.deepEqual(await store.get('workflows',w.id),w);assert.notEqual(first.cacheKey,second.cacheKey);
  }finally{await rm(root,{recursive:true,force:true});}
});
