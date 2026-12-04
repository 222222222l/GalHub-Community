import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../server/store.mjs';
import {createProject} from '../server/engine.mjs';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows,updateWorkflowControls} from '../server/builtin-workflows.mjs';
import {MediaQueue,materialize} from '../server/comfy.mjs';
import {normalizeSampling,samplingContracts,samplingControls,samplingOptions} from '../server/sampling-profiles.mjs';
const qwen=()=>structuredClone(BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-qwen-image21-edit'));
const turbo='qwen_image_2.1_turbo_int8_convrot.safetensors';

test('checkpoint changes replace stale full-form defaults, fixed values reject later edits',()=>{
  const standard=qwen(),changes=standard.controls.map(c=>({node:c.node,input:c.input,value:c.input==='unet_name'?turbo:standard.graph[c.node].inputs[c.input]*(c.type==='number'?(c.scale||1):1)})).filter(c=>typeof c.value==='number'&&!Number.isNaN(c.value)||c.input==='unet_name');
  const fast=updateWorkflowControls(standard,changes);
  assert.equal(fast.graph['7'].inputs.steps,8);assert.equal(standard.graph['7'].inputs.steps,25);
  assert.throws(()=>updateWorkflowControls(fast,[{node:'7',input:'steps',value:25}]),/必须为 8/);
  assert.throws(()=>updateWorkflowControls(fast,[{node:'7',input:'cfg',value:2}]),/必须为 1/);
  const restored=updateWorkflowControls(fast,[{node:'1',input:'unet_name',value:'qwen_image_2.1_bf16.safetensors'}]);
  assert.equal(restored.graph['7'].inputs.steps,25);
  const opts=samplingOptions(standard,[{node:'1',input:'unet_name',type:'model',value:standard.graph['1'].inputs.unet_name,options:[turbo]}]);
  assert.equal(opts[0].models[turbo][0].actual.steps,8);
  const c=samplingControls(fast,fast.controls).find(c=>c.input==='steps');assert.equal(c.min,8);assert.equal(c.max,8);
});

test('model routing follows sampler links, never workflow title or generic turbo name',()=>{
  const w=qwen();w.name='Turbo';w.graph['1'].inputs.unet_name='my-turbo.safetensors';w.graph['7'].inputs.steps=19;
  w.graph.unused={class_type:'UNETLoader',inputs:{unet_name:turbo}};
  normalizeSampling(w);assert.equal(w.graph['7'].inputs.steps,19);assert.equal(samplingContracts(w)[0].profileId,null);
  w.graph['1'].inputs.unet_name='folder\\'+turbo;normalizeSampling(w);assert.equal(w.graph['7'].inputs.steps,8);
  const k=structuredClone(BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-krea2-t2i'));k.graph['7'].inputs.steps=12;normalizeSampling(k);assert.equal(k.graph['7'].inputs.steps,12);
});

test('migration repairs known Turbo including inherited UI models, preserves unknown models and is idempotent',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-sampling-migration-')),store=new Store(dir);await store.init();
  try{
    const w=qwen();w.graph['1'].inputs.unet_name=turbo;await store.put('workflows',w);
    const custom=qwen();custom.id='custom';custom.graph['1'].inputs.unet_name='my-model.safetensors';custom.graph['7'].inputs.steps=19;await store.put('workflows',custom);
    await ensureBuiltinWorkflows(store);assert.equal((await store.get('workflows',w.id)).graph['7'].inputs.steps,8);assert.equal((await store.get('workflows','custom')).graph['7'].inputs.steps,19);
    const all=await store.list('workflows');await ensureBuiltinWorkflows(store);assert.deepEqual(await store.list('workflows'),all);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('queue snapshots and cache identity use corrected sampling; old bad snapshots cannot materialize',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-sampling-queue-')),store=new Store(dir);await store.init();
  const queue=new MediaQueue(store,()=>({provider:'demo',promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:8188'}}));queue.stopped=true;
  try{
    const p=await createProject(store,{title:'sampling',premise:'test',characters:[]}),w=qwen();w.graph['1'].inputs.unet_name=turbo;await store.put('workflows',w);
    assert.throws(()=>materialize(w,{prompt:'x',negative:'',seed:1}),/必须为 8/);
    const job=await queue.enqueue(p.id,null,null,'background',w.id,{target:'library',prompt:'new image',enhancePrompt:false});
    assert.equal(job.workflow.graph['7'].inputs.steps,8);assert.equal(job.sampling[0].actual.steps,8);
    const graph=materialize(job.workflow,job.params);assert.equal(graph['7'].inputs.steps,8);
    assert.equal((await store.get('jobs',job.id)).sampling[0].profileId,'qwen-image21-turbo');
    assert.equal((await store.get('workflows',w.id)).graph['7'].inputs.steps,25,'per-job correction does not mutate shared data');
  }finally{queue.stop();await rm(dir,{recursive:true,force:true});}
});
