import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';
import {materialize,MediaQueue} from '../server/comfy.mjs';
import {updateWorkflowLora,loraConfiguration} from '../server/workflow-lora.mjs';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn} from '../server/engine.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {filterLoraNames,loraSummary} from '../web/workflows.mjs';
const krea=()=>structuredClone(BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-krea2-t2i'));
const params={prompt:'sky knight',negative:'',seed:42,reference:'fixture.png'};
const settings={enabled:true,name:'granblue_krea2.safetensors',strength:0.8};
const nodeInfo={LoraLoaderModelOnly:{input:{required:{lora_name:[[settings.name,'replacement.safetensors']]}}}};

test('optional image LoRA patches all model consumers before cache without changing the saved graph',()=>{
  for(const preset of BUILTIN_WORKFLOWS.filter(w=>w.lora)){
    const before=materialize(preset,params),w=updateWorkflowLora(preset,settings),graph=materialize(w,params);
    assert.equal(before.studio_lora,undefined);
    assert.deepEqual(graph.studio_lora.inputs,{model:['1',0],lora_name:settings.name,strength_model:0.8});
    const consumers=Object.entries(preset.graph).flatMap(([id,n])=>Object.entries(n.inputs).filter(([,v])=>JSON.stringify(v)==='["1",0]').map(([input])=>[id,input]));
    assert(consumers.length);for(const [id,input] of consumers)assert.deepEqual(graph[id].inputs[input],['studio_lora',0]);
    for(const [id,n] of Object.entries(graph))for(const value of Object.values(n.inputs))if(Array.isArray(value)){assert.ok(graph[value[0]]);if(id!=='studio_lora')assert.notDeepEqual(value,['1',0]);}
    assert.deepEqual(materialize(updateWorkflowLora(w,{...settings,enabled:false}),params),before);
    assert.equal(preset.lora.enabled,false);assert.equal(preset.graph.studio_lora,undefined);
  }
  for(const value of [{...settings,enabled:'false'},{...settings,strength:Infinity},{...settings,strength:2.1},{...settings,name:''},{...settings,source:['2',0]}])assert.throws(()=>updateWorkflowLora(krea(),value),/LoRA/);
  assert.equal(loraConfiguration(krea(),{}).issues.length,0);
  assert.match(loraConfiguration(updateWorkflowLora(krea(),settings),{}).issues[0],/缺少/);
  assert.match(loraConfiguration(updateWorkflowLora(krea(),{...settings,name:'missing'}),nodeInfo).issues[0],/未找到/);
});

test('five independent LoRAs chain in order for image and video, preserving fixed acceleration and bypassing disabled slots',()=>{
  const slots=Array.from({length:5},(_,i)=>({enabled:true,name:'style-'+i+'.safetensors',strength:(i-2)*0.4}));
  assert.equal(BUILTIN_WORKFLOWS.filter(w=>w.kind==='video'&&w.lora).length,2);
  for(const preset of BUILTIN_WORKFLOWS.filter(w=>w.lora)){
    const before=structuredClone(preset.graph),w=updateWorkflowLora(preset,{slots}),graph=materialize(w,params);
    for(const [i,s] of slots.entries()){
      const node=i?'studio_lora_'+(i+1):'studio_lora';
      assert.deepEqual(graph[node].inputs,{model:i?[i===1?'studio_lora':'studio_lora_'+i,0]:['1',0],lora_name:s.name,strength_model:s.strength});
    }
    for(const [id,node] of Object.entries(before))for(const [input,v] of Object.entries(node.inputs))if(JSON.stringify(v)==='["1",0]')assert.deepEqual(graph[id].inputs[input],['studio_lora_5',0]);
    if(preset.id.endsWith('turbo4')){assert.equal(graph['16'].inputs.lora_name,before['16'].inputs.lora_name);assert.deepEqual(graph['16'].inputs.model,['studio_lora_5',0]);}
    assert.deepEqual(preset.graph,before);
    const skipped=materialize(updateWorkflowLora(w,{slots:slots.map((s,i)=>({...s,enabled:i===1||i===4}))}),params);
    assert.equal(skipped.studio_lora.inputs.lora_name,slots[1].name);assert.equal(skipped.studio_lora_2.inputs.lora_name,slots[4].name);assert.equal(skipped.studio_lora_3,undefined);
    assert.deepEqual(materialize(updateWorkflowLora(w,{slots:[]}),params),materialize(preset,params));
  }
  assert.throws(()=>updateWorkflowLora(krea(),{slots:[...slots,slots[0]]}),/5/);
  assert.throws(()=>updateWorkflowLora(krea(),{slots:[{...slots[0],source:['2',0]}]}),/参数/);
  assert.throws(()=>updateWorkflowLora(krea(),{slots:[null]}),/参数/);
  const conflict=krea();conflict.graph.studio_lora_5={class_type:'Existing',inputs:{}};assert.throws(()=>updateWorkflowLora(conflict,{slots}),/同名/);
  assert.equal(loraConfiguration(updateWorkflowLora(krea(),{slots:slots.map(s=>({...s,enabled:false}))}),{}).issues.length,0);
  assert.equal(loraConfiguration(updateWorkflowLora(krea(),{slots}),nodeInfo).issues.length,5);
  assert.equal(filterLoraNames(['SDXL\\猫咪.safetensors','flux\\GranBlue-0002.safetensors','granblue_krea2.safetensors'],'FLUX granblue')[0],'flux\\GranBlue-0002.safetensors');
  assert.deepEqual(filterLoraNames(['SDXL\\猫咪.safetensors'],'猫咪'),['SDXL\\猫咪.safetensors']);
  assert.equal(loraSummary({slots:[slots[0],{...slots[1],enabled:false}]}),'style-0.safetensors · -0.8');
});

test('preset upgrade preserves custom sizes and LoRA choices across restarts',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-lora-upgrade-')),store=new Store(root);await store.init();
  try{
    const old=krea();delete old.lora;old.graph['6'].inputs.width=768;await store.put('workflows',old);
    await ensureBuiltinWorkflows(store);let w=await store.get('workflows',old.id);
    assert.equal(w.lora.enabled,false);assert.equal(w.graph['6'].inputs.width,768);
    w=updateWorkflowLora(w,settings);await store.put('workflows',w);await ensureBuiltinWorkflows(store);
    assert.deepEqual((await store.get('workflows',w.id)).lora,w.lora);
    const video=structuredClone(BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-minimax-h3-i2v-turbo4'));delete video.lora;video.graph['16'].inputs.strength_model=0.7;await store.put('workflows',video);await ensureBuiltinWorkflows(store);
    const upgraded=await store.get('workflows',video.id);assert.equal(upgraded.lora.enabled,false);assert.equal(upgraded.graph['16'].inputs.strength_model,0.7);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('LoRA API saves valid settings, rejects missing enabled models, and can disable a removed model',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-lora-api-'));
  const info={...nodeInfo};for(const n of Object.values(krea().graph))info[n.class_type]={input:{required:{}}};
  for(const c of krea().controls.filter(c=>c.type==='model'))info[krea().graph[c.node].class_type].input.required[c.input]=[[krea().graph[c.node].inputs[c.input]]];
  const remote=createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(info));});await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.server.address().port+'/api',boot=await(await fetch(base+'/bootstrap')).json(),headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
  try{
    await fetch(base+'/settings',{method:'PUT',headers,body:JSON.stringify({comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port}})});
    const path=base+'/workflows/'+krea().id+'/config',put=lora=>fetch(path,{method:'PUT',headers,body:JSON.stringify({changes:[],lora})});
    assert.equal((await put(settings)).status,200);
    assert.equal((await put({...settings,name:'missing'})).status,400);
    assert.equal((await app.store.get('workflows',krea().id)).lora.name,settings.name);
    assert.equal((await put({...settings,name:'missing',enabled:false})).status,200);
    const current=await(await fetch(path)).json();assert.equal(current.ready,true);assert.ok(current.lora.options.includes(settings.name));
    const slots=Array.from({length:5},(_,i)=>({...settings,strength:i/4,enabled:i%2===0}));
    assert.equal((await put({slots})).status,200);assert.deepEqual((await app.store.get('workflows',krea().id)).lora.slots,slots);
    assert.equal((await put({slots:[...slots,settings]})).status,400);
  }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});

test('queued tasks snapshot LoRA; toggle and replacement change cache and hashes, retries keep original model',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-lora-jobs-')),store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
  const submissions=[];let fail=true;
  const remote=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url.startsWith('/object_info'))return res.end(JSON.stringify(nodeInfo));
    if(req.url==='/prompt'){let body='';for await(const c of req)body+=c;submissions.push(JSON.parse(body).prompt);if(fail){fail=false;res.writeHead(500);return res.end('{}');}return res.end(JSON.stringify({prompt_id:'job-'+submissions.length}));}
    if(req.url.startsWith('/history/'))return res.end(JSON.stringify({[req.url.slice(9)]:{status:{completed:true},outputs:{'9':{images:[{filename:'test.png',type:'output'}]}}}}));
    if(req.url.startsWith('/view?')){res.setHeader('Content-Type','image/png');return res.end(Buffer.from('89504e470d0a1a0a','hex'));}
    res.writeHead(404);res.end('{}');
  });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const queue=new MediaQueue(store,()=>({promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,pollMs:1,concurrency:1}}));
  const wait=async j=>{for(let i=0;i<300;i++){if(['ready','failed'].includes(j.status))return;await delay(10);}throw Error('timeout');};
  try{
    let p=await createProject(store,{title:'LoRA',premise:'test',characters:[]});p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'sky',location:'sky',lines:[{speaker:'narrator',text:'sky'}],choices:[{label:'a'},{label:'b'}],stateDelta:{},media:{background:params.prompt}}});
    const enqueue=()=>queue.enqueue(p.id,p.sessions[0].id,p.sessions[0].frames[0].id,'background',krea().id);
    await store.put('workflows',updateWorkflowLora(krea(),settings));const on=await enqueue();await wait(on);assert.equal(on.status,'failed');
    await store.put('workflows',updateWorkflowLora(krea(),{...settings,name:'replacement.safetensors'}));
    await queue.retry(on.id);await wait(on);assert.equal(on.status,'ready');assert.equal(submissions.at(-1).studio_lora.inputs.lora_name,settings.name);
    const replacement=await enqueue();await wait(replacement);assert.equal(replacement.status,'ready');assert.notEqual(on.cacheKey,replacement.cacheKey);assert.notEqual(on.workflowHash,replacement.workflowHash);
    await store.put('workflows',updateWorkflowLora(krea(),{...settings,enabled:false}));const off=await enqueue();await wait(off);assert.equal(off.status,'ready');assert.equal(submissions.at(-1).studio_lora,undefined);assert.notEqual(off.cacheKey,on.cacheKey);assert.notEqual(off.workflowHash,on.workflowHash);
    const count=submissions.length,cached=await enqueue();assert.equal(cached.cached,true);assert.equal(submissions.length,count);assert.equal(queue.list(p.id).find(j=>j.id===on.id).lora.name,settings.name);
    const slots=Array.from({length:5},(_,i)=>({...settings,strength:i/4}));await store.put('workflows',updateWorkflowLora(krea(),{slots}));fail=true;
    const multi=await enqueue();await wait(multi);assert.equal(multi.status,'failed');
    const changed=slots.map((s,i)=>({...s,strength:i===4?0.7:s.strength}));await store.put('workflows',updateWorkflowLora(krea(),{slots:changed}));
    await queue.retry(multi.id);await wait(multi);assert.equal(multi.status,'ready');assert.equal(submissions.at(-1).studio_lora_5.inputs.strength_model,1);
    const fresh=await enqueue();await wait(fresh);assert.equal(fresh.status,'ready');assert.equal(submissions.at(-1).studio_lora_5.inputs.strength_model,0.7);assert.notEqual(fresh.cacheKey,multi.cacheKey);assert.notEqual(fresh.workflowHash,multi.workflowHash);
  }finally{queue.stop();await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});
