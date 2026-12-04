import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows,updateWorkflowControls} from '../server/builtin-workflows.mjs';
import {Store} from '../server/store.mjs';
import {MediaQueue,materialize,validateWorkflow,workflowSupportsKind} from '../server/comfy.mjs';
import {createProject,addManualTurn,projectState,attachCharacterPortrait} from '../server/engine.mjs';
import {enhanceMediaPrompt} from './helpers/prompt-enhancer.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {hash} from '../server/util.mjs';

test('settings persist the enhancement toggle and editing a character preserves its portrait',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-character-api-'));
  const app=await createApp({dataDir:root,seedExample:false});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.server.address().port+'/api';
  const boot=await(await fetch(base+'/bootstrap')).json();
  assert.equal(boot.settings.comfy.assignments.sfx,'builtin-stable-audio3-medium');
  assert.equal(boot.capabilities.audioDuration,true);
  const headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
  try{
    const set=await fetch(base+'/settings',{method:'PUT',headers,body:JSON.stringify({promptEnhancer:{enabled:false}})});
    assert.equal(set.status,200);assert.equal((await set.json()).promptEnhancer.enabled,false);
    assert.equal((await app.store.readJson(join(root,'settings.json'))).promptEnhancer.enabled,false);
    const bad=await fetch(base+'/settings',{method:'PUT',headers,body:'{"promptEnhancer":{"enabled":"false"}}'});assert.equal(bad.status,400);
    const p=await createProject(app.store,{title:'cast',premise:'summer',characters:[{id:'lead',name:'主角'}]});
    await app.store.transaction(p.id,p.revision,current=>attachCharacterPortrait(current,'lead',{filename:'a'.repeat(64)+'.png',mime:'image/png',url:'/assets/'+ 'a'.repeat(64)+'.png'}));
    await app.store.transaction(p.id,1,current=>attachCharacterPortrait(current,'lead',{filename:'b'.repeat(64)+'.png',mime:'image/png',url:'/assets/'+ 'b'.repeat(64)+'.png'},{id:'smile',label:'微笑'}));
    const updated=await fetch(base+'/projects/'+p.id,{method:'PUT',headers,body:JSON.stringify({revision:2,characters:[{id:'lead',name:'新名字',portrait:{url:'https://untrusted/image.png'}}]})});
    assert.equal(updated.status,200);const result=await updated.json();
    assert.equal(result.characters[0].name,'新名字');assert.ok(result.characters[0].portrait.url.startsWith('/assets/'));
    assert.equal(result.characterEvents.length,2);assert.equal(result.characters[0].portraitVariants[0].id,'smile');
  }finally{await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});}
});

test('local presets have traceable sources, complete links and safe editable parameters',async()=>{
  for(const w of BUILTIN_WORKFLOWS){
    const graph=materialize(w,{prompt:'polished',negative:'negative',lyrics:'',reference:'ref.png',seed:17});
    for(const n of Object.values(graph))for(const v of Object.values(n.inputs))if(Array.isArray(v))assert.ok(graph[v[0]],'dangling graph link');
    assert.ok(Object.values(graph).some(n=>n.class_type.startsWith('Save')||n.class_type==='IrodoriSaveWav'));
    if(w.source.kind==='provided-workflow')assert.equal(hash(await readFile(new URL('../'+w.source.file,import.meta.url))),w.source.templateSha256);
    else if(w.source.commit)assert.ok(w.source.url.includes(w.source.commit));
    else {assert.ok(w.source.package&&w.source.version&&w.source.url.includes(w.source.version));assert.match(w.source.templateSha256,/^[a-f0-9]{64}$/);}
    assert.ok(!Object.values(graph).some(n=>/Cloud|Api|TextGenerate/.test(n.class_type)));
  }
  const [q,k,m]=BUILTIN_WORKFLOWS;
  // Qwen Image 2.1 encoders accept zero references (autogrow min 0), so an empty
  // reference must fall back to text-to-image instead of failing on 'reference'.
  const t2iGraph=materialize(q,{prompt:'edit',negative:'',seed:1,reference:''});
  assert.ok(!t2iGraph['4'],'an empty reference drops the LoadImage node');
  assert.ok(!Object.keys(t2iGraph['5'].inputs).some(key=>key.startsWith('images.')),'the t2i graph leaves no reference sockets');
  assert.deepEqual(t2iGraph['7'].inputs.latent_image,['studio_canvas',0],'sampling still sizes the zero latent through studio_canvas');
  for(const n of Object.values(t2iGraph))for(const v of Object.values(n.inputs))if(Array.isArray(v))assert.ok(t2iGraph[v[0]],'dangling graph link after t2i fallback');
  assert.equal(materialize(q,{prompt:'edit',negative:'',seed:1,reference:'ref.png'})['4'].inputs.image,'ref.png','a reference still takes the edit path');
  // Custom non-Qwen workflows keep the strict reference contract.
  const custom=validateWorkflow({name:'严格参考图',kind:'portrait',graph:{a:{class_type:'LoadImage',inputs:{image:''}},e:{class_type:'CLIPTextEncode',inputs:{text:''}}},bindings:[{node:'e',input:'text',source:'prompt'},{node:'a',input:'image',source:'reference'}]});
  assert.throws(()=>materialize(custom,{prompt:'edit',negative:'',seed:1,reference:''}),/reference/);
  assert.equal(k.graph['7'].inputs.steps,8);assert.equal(k.graph['7'].inputs.cfg,1);
  assert.equal(m.graph['15'].inputs.seconds[0],'13');assert.equal(m.graph['35'].inputs['format.quality'],'V0');
  assert.ok(workflowSupportsKind(q,'background'));assert.ok(!workflowSupportsKind(m,'sfx'));
  assert.throws(()=>updateWorkflowControls(k,[{node:'6',input:'width',value:513}]),/范围/);
  assert.throws(()=>updateWorkflowControls(k,[{node:'2',input:'type',value:'wrong'}]),/未知/);
  assert.equal(updateWorkflowControls(k,[{node:'6',input:'width',value:1536}]).graph['6'].inputs.width,1536);
});
test('Qwen enhancement rejects changed lyrics and reference loss, preserves original input',async()=>{
  const cfg={provider:'pi',piProvider:'local',piModel:'Qwen3.8-27B'},input={prompt:'保留 <image1> 换成黄昏',negative:'文字',lyrics:'',kind:'background'};
  const generateFn=async()=>({text:JSON.stringify({prompt:'Keep <image1>, change lighting to sunset, no text.',negative:'text',lyrics:''}),model:'Qwen3.8-27B',provider:'local',usage:{}});
  const result=await enhanceMediaPrompt(cfg,input,{generateFn});assert.match(result.prompt,/<image1>/);assert.equal(input.prompt,'保留 <image1> 换成黄昏');
  await assert.rejects(enhanceMediaPrompt(cfg,input,{generateFn:async()=>({text:'{"prompt":"sunset","negative":"text","lyrics":""}'})}),/参考图/);
  await assert.rejects(enhanceMediaPrompt(cfg,input,{generateFn:async()=>({text:'{"prompt":"<image1>","negative":"text","lyrics":"invented"}'})}),/歌词/);
  assert.match((await enhanceMediaPrompt({provider:'gemini',model:'gemini-3.8-flash'},input,{generateFn})).prompt,/<image1>/);
});
test('queue polishes once before submission, retries fail closed, caches polished receipts and attaches assets',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-media-')),store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
  const wf=await store.get('workflows','builtin-krea2-t2i');wf.graph['6'].inputs.width=512;await store.put('workflows',wf);await ensureBuiltinWorkflows(store);
  assert.equal((await store.get('workflows',wf.id)).graph['6'].inputs.width,512,'restart preserves custom settings');
  let submissions=[],attempts=0,failPolish=true,failSubmit=true;
  const server=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/prompt'){let b='';for await(const c of req)b+=c;submissions.push(JSON.parse(b));if(failSubmit){failSubmit=false;res.writeHead(500);res.end('submit temporarily unavailable');}else res.end('{"prompt_id":"remote-1"}');}
    else if(req.url==='/history/remote-1')res.end(JSON.stringify({'remote-1':{status:{completed:true},outputs:{'9':{images:[{filename:'test.png',type:'output'}]}}}}));
    else if(req.url.startsWith('/view?')){res.setHeader('Content-Type','image/png');res.end(Buffer.from('89504e470d0a1a0a','hex'));}
    else{res.writeHead(404);res.end('{}');}
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const config={piCli:'',promptEnhancer:{provider:'pi',piModel:'Qwen3.8-27B',piProvider:'local'},comfy:{baseUrl:'http://127.0.0.1:'+server.address().port,concurrency:1,pollMs:1}};
  const queue=new MediaQueue(store,()=>config,{enhance:async(c,input)=>{attempts++;if(failPolish){failPolish=false;throw Error('polisher unavailable');}return{prompt:'polished image',negative:'no words',lyrics:'',provenance:{model:'Qwen3.8-27B'}};}});
  async function wait(job){for(let i=0;i<200;i++){if(['ready','failed','cancelled'].includes(job.status))return;await delay(10);}throw Error('test queue timeout');}
  try{
    let p=await createProject(store,{title:'queue test',premise:'test',style:'watercolor',characters:[]});
    p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'first',location:'sea',lines:[{speaker:'narrator',text:'hi'}],choices:[{label:'a'},{label:'b'}],stateDelta:{},media:{background:'原始中文'}}});
    const job=await queue.enqueue(p.id,p.sessions[0].id,p.sessions[0].frames[0].id,'background',wf.id);await wait(job);
    assert.equal(job.status,'failed');assert.equal(submissions.length,0,'never sends raw prompt on enhancer failure');
    await queue.retry(job.id);await wait(job);assert.equal(job.status,'failed');assert.equal(job.promptEnhancement.model,'Qwen3.8-27B');assert.equal(attempts,2);
    await queue.retry(job.id);await wait(job);assert.equal(job.status,'ready');assert.equal(attempts,2,'retry reuses exact polished prompt');
    assert.equal(submissions[1].prompt['4'].inputs.text,'polished image');assert.equal(job.originalParams.prompt,'原始中文');assert.equal(job.params.seed,job.originalParams.seed);
    const cached=await queue.enqueue(p.id,p.sessions[0].id,p.sessions[0].frames[0].id,'background',wf.id);assert.equal(cached.cached,true);assert.equal(cached.params.prompt,'polished image');assert.equal(submissions.length,2);
    const saved=await store.get('projects',p.id);assert.ok(projectState(saved.sessions[0]).frames[0].assets.background.filename.endsWith('.png'));
    config.promptEnhancer.enabled=false;
    queue.stopped=true;
    const raw=await queue.enqueue(p.id,p.sessions[0].id,p.sessions[0].frames[0].id,'background',wf.id);
    config.promptEnhancer.enabled=true; // An already queued task keeps its original setting.
    queue.stopped=false;queue.pump();await wait(raw);
    assert.equal(raw.status,'ready');assert.equal(raw.cached,undefined);assert.equal(raw.enhancePrompt,false);
    assert.equal(attempts,2,'disabled task must never call the enhancer');
    assert.equal(submissions.at(-1).prompt['4'].inputs.text,'原始中文');
    config.promptEnhancer.enabled=false;
    const cast=await createProject(store,{title:'cast without scenes',premise:'summer',characters:[{id:'lead',name:'主角',appearance:'adult student'}]});
    // This fixture exercises prompt/cache behavior with opaque fake image bytes;
    // automatic matting has a separate real-PNG queue contract test.
    const portrait=await queue.enqueue(cast.id,null,null,'portrait',wf.id,{characterId:'lead',prompt:'A full body adult student',removeBackground:false});await wait(portrait);
    assert.equal(portrait.status,'ready');assert.equal(attempts,2);
    const castSaved=await store.get('projects',cast.id);
    assert.equal(castSaved.characters[0].portrait.filename,portrait.asset.filename);
    assert.equal(castSaved.characterEvents[0].type,'character.portrait.attached');
    assert.equal(projectState(castSaved.sessions[0]).frames.length,0,'character portrait does not invent a scene');
    assert.throws(()=>attachCharacterPortrait(castSaved,'missing',portrait.asset),/已被删除/);
  }finally{queue.stop();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});}
});
