import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {Store} from '../server/store.mjs';
import {MediaQueue,materialize,validateWorkflow} from '../server/comfy.mjs';
import {RMBG_WORKFLOW,RMBG_WORKFLOW_ID,LEGACY_RMBG_WORKFLOW_ID,withPortraitMatting,portraitMattingInfo,legacyAutomaticMatting} from '../server/background-removal.mjs';
import {ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';
import {createProject,attachCharacterPortrait,attachBackgroundRemovedPortrait} from '../server/engine.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {hash} from '../server/util.mjs';
import {permitted} from '../server/auth.mjs';
const asset=filename=>({filename,mime:'image/png',url:'/assets/'+filename});

const legacyWorkflow=()=>({id:LEGACY_RMBG_WORKFLOW_ID,builtin:true,name:'旧抠图',backgroundRemoval:true,requiresAlpha:true,createdAt:'2026-01-01',kind:'portrait',graph:{'1':{class_type:'LoadImage',inputs:{image:''}},'2':{class_type:'BRIA_RMBG_ModelLoader_Zho',inputs:{}},'3':{class_type:'BRIA_RMBG_Zho',inputs:{image:['1',0],model:['2',0]}},'4':{class_type:'SaveImage',inputs:{images:['3',0]}}},bindings:[{node:'1',input:'image',source:'reference'}],controls:[]});
test('known legacy builtin matting migrates to RMBG2 idempotently, preserving custom graphs and historical receipts',async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-matte-upgrade-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();
 const legacy=legacyWorkflow(),custom={...legacy,id:'custom-matte',builtin:false};await store.put('workflows',legacy);await store.put('workflows',custom);await store.put('jobs',{id:'historical',status:'ready',workflow:legacy});
 await ensureBuiltinWorkflows(store);const upgraded=await store.get('workflows',legacy.id);assert.equal(upgraded.legacyAliasOf,RMBG_WORKFLOW_ID);assert.deepEqual(portraitMattingInfo(upgraded),{model:'RMBG-2.0',refineForeground:false});assert.equal(legacyAutomaticMatting(upgraded),false);
 await ensureBuiltinWorkflows(store);assert.deepEqual(await store.get('workflows',legacy.id),upgraded);assert.deepEqual(await store.get('workflows',custom.id),custom);assert.deepEqual((await store.get('jobs','historical')).workflow,legacy);
});

test('legacy automatic 1.4 jobs may resume receipts but cannot resubmit old matting',async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-matte-retry-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();
 const q=new MediaQueue(store,()=>({comfy:{baseUrl:'http://127.0.0.1:1',timeoutMs:100}}));q.pump=()=>{};t.after(()=>q.stop());
 const legacy=legacyWorkflow(),job={id:'legacy',kind:'portrait',workflow:legacy,workflowId:legacy.id,params:{},status:'queued',attempts:0};
 await assert.rejects(q.run(job),/已退役.*RMBG-1.4/);assert.equal(job.promptId,null);
 const auto={graph:{galhub_rmbg_cutout:{class_type:'BRIA_RMBG_Zho',inputs:{}}}};assert.equal(legacyAutomaticMatting(auto),true);
 let prompts=0;const remote=createServer((req,res)=>{if(req.url==='/prompt')prompts++;res.setHeader('content-type','application/json');res.end(JSON.stringify({'remote-existing':{status:{completed:true},outputs:{'4':{images:[{filename:'fixture.png',type:'output'}]}}}}));});await new Promise(r=>remote.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>remote.close(r)));
 q.getSettings=()=>({comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port}});job.baseUrl='http://127.0.0.1:'+remote.address().port;job.promptId='remote-existing';job.phase='comfy';
 // Reaching the output fetch proves the old receipt was queried, without ever
 // submitting the retired graph. No real asset/character write is required.
 await assert.rejects(q.run(job),/PNG|图片|image|格式|签名/);assert.equal(prompts,0);
});
test('independent RMBG preset is reference-only and has no image synthesis or LLM path',()=>{
 assert.doesNotThrow(()=>validateWorkflow(RMBG_WORKFLOW));
 const graph=materialize(RMBG_WORKFLOW,{reference:'uploaded.png'});assert.equal(graph['1'].inputs.image,'uploaded.png');
 assert.equal(graph['4'].inputs.images[0],'3');assert.equal(RMBG_WORKFLOW.requiresAlpha,true);assert.equal(graph['3'].class_type,'easy imageRemBg');assert.equal(graph['3'].inputs.rem_mode,'RMBG-2.0');assert.equal(graph['3'].inputs.add_background,'none');assert.equal(graph['3'].inputs.refine_foreground,false);
 assert.equal(permitted('editor','/api/projects/p/character-rmbg','POST'),true);assert.equal(permitted('viewer','/api/projects/p/character-rmbg','POST'),false);
});
test('RMBG queue uploads local source, validates alpha and preserves original portrait',async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-rmbg-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
 const source=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([50,80,90,255,90,70,20,255])});const output=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([50,80,90,0,90,70,20,255])});const original=asset(hash(source)+'.png');await writeFile(join(root,'assets',original.filename),source);
 const p=await createProject(store,{title:'RMBG',premise:'test',characters:[{id:'lead',name:'主角'}]});await store.transaction(p.id,undefined,p=>attachCharacterPortrait(p,'lead',original));
 let uploads=0,submitted;const server=createServer(async(req,res)=>{for await(const chunk of req){if(req.url==='/prompt')submitted=JSON.parse(chunk.toString());}res.setHeader('Content-Type','application/json');
  if(req.url==='/object_info')return res.end(JSON.stringify(Object.fromEntries(Object.values(RMBG_WORKFLOW.graph).map(n=>[n.class_type,{}]))));
  if(req.url==='/upload/image'){uploads++;return res.end('{"name":"uploaded.png"}');}
  if(req.url==='/prompt')return res.end('{"prompt_id":"rmbg-test"}');
  if(req.url==='/history/rmbg-test')return res.end(JSON.stringify({'rmbg-test':{status:{completed:true},outputs:{'4':{images:[{filename:'cutout.png',type:'output'}]}}}}));
  if(req.url.startsWith('/view?')){res.setHeader('Content-Type','image/png');return res.end(output);}res.writeHead(404).end();
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const q=new MediaQueue(store,()=>({provider:'demo',comfy:{baseUrl:'http://127.0.0.1:'+server.address().port,concurrency:1}}),{enhance:()=>{throw Error('Must not enhance');}});q.pump=()=>{};t.after(()=>q.stop());
 await assert.rejects(q.enqueueBackgroundRemoval(p.id,{characterId:'lead',sourceFilename:'wrong.png'}),/已变化/);
 const job=await q.enqueueBackgroundRemoval(p.id,{characterId:'lead',sourceFilename:original.filename});assert.equal(job.workflowId,RMBG_WORKFLOW_ID);
 assert.equal((await q.enqueueBackgroundRemoval(p.id,{characterId:'lead'})).id,job.id);await q.run(job);
 assert.equal(uploads,1);assert.equal(submitted.prompt['1'].inputs.image,'uploaded.png');assert.equal(job.status,'ready');assert.equal(job.asset.alpha.transparentPixels,1);
 assert.deepEqual(q.list(p.id)[0].matting,{model:'RMBG-2.0',refineForeground:false});
 const backup=await q.enqueueBackgroundRemoval(p.id,{characterId:'lead',model:'BEN2'});assert.equal(backup.workflow.graph['3'].inputs.rem_mode,'BEN2');
 const preferred=await q.enqueueBackgroundRemoval(p.id,{characterId:'lead'});assert.equal(preferred.workflow.graph['3'].inputs.rem_mode,'RMBG-2.0');assert.notEqual(preferred.id,backup.id);
 const c=(await store.get('projects',p.id)).characters[0];assert.equal(c.portrait.filename,job.asset.filename);assert.ok(c.portraitVariants.some(v=>v.asset.filename===original.filename));
});
test('late RMBG result becomes a variant without overwriting a newly edited portrait',()=>{
 const old=asset('a'.repeat(64)+'.png'),current=asset('b'.repeat(64)+'.png'),cutout=asset('c'.repeat(64)+'.png');const p={characters:[{id:'lead',portrait:current}]};
 assert.equal(attachBackgroundRemovedPortrait(p,'lead',old,cutout),'stale');assert.equal(p.characters[0].portrait.filename,current.filename);assert.equal(p.characters[0].portraitVariants[0].asset.filename,cutout.filename);
});

test('design matting updates the full-body source only and guards late results',()=>{
 const source=asset('a'.repeat(64)+'.png'),stage=asset('b'.repeat(64)+'.png'),out=asset('c'.repeat(64)+'.png'),manual=asset('d'.repeat(64)+'.png');
 const p={characters:[{id:'lead',name:'Lead',portrait:stage,designPortrait:source,mediaProfile:{voice:{seed:42},faceRect:{x:1,y:2,width:20,height:20}}}]};
 assert.equal(attachBackgroundRemovedPortrait(p,'lead',source,out,'','design'),'applied');assert.equal(p.characters[0].designPortrait.filename,out.filename);assert.equal(p.characters[0].portrait.filename,stage.filename);assert.equal(p.characters[0].mediaProfile.voice.seed,42);assert.equal(p.characters[0].portraitVariants,undefined);
 p.characters[0].designPortrait=manual;assert.equal(attachBackgroundRemovedPortrait(p,'lead',source,out,'','design'),'stale');assert.equal(p.characters[0].designPortrait.filename,manual.filename);assert(p.libraryAssets.some(a=>a.asset.filename===out.filename));
});

test('automatic portrait matting preserves the source graph and uses one synthesis path',()=>{
 const original={graph:{'1':{class_type:'SaveImage',inputs:{images:['2',0],filename_prefix:'portrait'}},'2':{class_type:'VAEDecode',inputs:{}}}},snapshot=structuredClone(original),w=withPortraitMatting(original);
 assert.deepEqual(original,snapshot);assert.deepEqual(w.graph.galhub_rmbg_original.inputs.images,['2',0]);assert.deepEqual(w.graph.galhub_rmbg_cutout.inputs.images,['2',0]);assert.deepEqual(w.graph['1'].inputs.images,['galhub_rmbg_cutout',0]);assert.equal(w.requiresAlpha,true);
 assert.throws(()=>withPortraitMatting({graph:{}}),/SaveImage/);
});

test('ordinary character generation waits for transparent output and retains the opaque original',async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-auto-matte-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();
 const workflow={id:'draw',name:'RGB fixture',kind:'portrait',graph:{'1':{class_type:'SaveImage',inputs:{images:['2',0]}},'2':{class_type:'FixtureImage',inputs:{}}},bindings:[],controls:[]};await store.put('workflows',workflow);
 const raw=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([50,80,90,255,90,70,20,255])}),cut=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([50,80,90,0,90,70,20,255])});let submitted;
 const server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);res.setHeader('Content-Type','application/json');
  if(req.url==='/prompt'){submitted=JSON.parse(Buffer.concat(chunks));return res.end('{"prompt_id":"auto"}');}
  if(req.url==='/history/auto')return res.end(JSON.stringify({auto:{status:{completed:true},outputs:{galhub_rmbg_original:{images:[{filename:'original.png',type:'output'}]},'1':{images:[{filename:'cutout.png',type:'output'}]}}}}));
  if(req.url.startsWith('/view?'))return res.end(req.url.includes('original.png')?raw:cut);res.writeHead(404).end();
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const q=new MediaQueue(store,()=>({provider:'demo',promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:'+server.address().port,concurrency:1}}));q.pump=()=>{};t.after(()=>q.stop());
 const p=await createProject(store,{title:'Matte',premise:'test',characters:[{id:'lead',name:'主角'}]});
 const job=await q.enqueue(p.id,null,null,'portrait','draw',{characterId:'lead',prompt:'full body',enhancePrompt:false});assert.equal(job.status,'queued');assert(job.workflow.portraitMatting);await q.run(job);
 assert.equal(job.status,'ready');assert.equal(job.asset.alpha.transparentPixels,1);assert(submitted.prompt.galhub_rmbg_cutout);
 const c=(await store.get('projects',p.id)).characters[0];assert.equal(c.portrait.filename,hash(cut)+'.png');assert(c.portraitVariants.some(v=>v.asset.filename===hash(raw)+'.png'));
 assert.deepEqual((await store.get('workflows','draw')).graph,workflow.graph);
 const disabled=await q.enqueue(p.id,null,null,'portrait','draw',{characterId:'lead',prompt:'opaque requested',removeBackground:false,enhancePrompt:false});assert(!disabled.workflow.portraitMatting);
 await store.put('workflows',{...workflow,id:'native-alpha',requiresAlpha:true});const native=await q.enqueue(p.id,null,null,'portrait','native-alpha',{characterId:'lead',prompt:'alpha',enhancePrompt:false});assert(!native.workflow.portraitMatting);
 const forced=await q.enqueue(p.id,null,null,'portrait','native-alpha',{characterId:'lead',prompt:'clean alpha',removeBackground:true,enhancePrompt:false});assert(forced.workflow.portraitMatting);
});
