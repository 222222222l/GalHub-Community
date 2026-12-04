import test from 'node:test';import assert from 'node:assert/strict';
import {nativePortraitAlpha,portraitBackgroundPolicy,portraitBackgroundPrompt} from '../server/portrait-background.mjs';
import {withPortraitMatting} from '../server/background-removal.mjs';import {enhancementConstraints,MediaQueue} from '../server/comfy.mjs';
import {BUILTIN_WORKFLOWS,ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';
import {mkdtemp,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {Store} from '../server/store.mjs';import {createProject} from '../server/engine.mjs';
import {createServer} from 'node:http';import {encodeRgbaPng} from '../server/png-alpha.mjs';import {validateMediaSettings,adapters} from './helpers/media-extensions.mjs';
test('portrait generation alpha capability survives optional matting and never confuses Krea output alpha with native alpha',()=>{
  const krea=BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-krea2-t2i'),qwen=BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-qwen-image21-edit');
  assert(!nativePortraitAlpha(krea));const wrapped=withPortraitMatting(krea);assert(wrapped.requiresAlpha);assert(!nativePortraitAlpha(wrapped));assert(enhancementConstraints({kind:'portrait',workflow:wrapped}).some(s=>s.includes('均匀平坦的纯白')));
  assert(nativePortraitAlpha(qwen));assert(nativePortraitAlpha(withPortraitMatting(qwen)));
  assert.equal(portraitBackgroundPolicy(wrapped,'pure black background'),'solid-black');
});
test('non-native portrait normalization removes transparency background requests, preserves transparent materials and is idempotent',()=>{
  const prompt='elf wearing transparent glass jewelry and transparent veil, on a transparent background, alpha channel, checkerboard background, background: transparent. 背景透明。';
  const out=portraitBackgroundPrompt(prompt,'solid-white');assert(!/transparent background|alpha channel|checkerboard background|背景透明/i.test(out));assert(out.includes('transparent glass'));assert(out.includes('transparent veil'));assert(out.includes('#FFFFFF'));assert.equal(portraitBackgroundPrompt(out,'solid-white'),out);
  assert(portraitBackgroundPrompt('骑士，纯黑背景','solid-black').includes('#000000'));
  assert(portraitBackgroundPrompt('elf','native-alpha').includes('transparent background'));
});
test('shared portrait queue enforces flat backgrounds for Krea and preserves native-alpha modes',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-portrait-bg-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
  const p=await createProject(store,{title:'背景策略',premise:'test',characters:[{id:'elf',name:'精灵'}]}),queue=new MediaQueue(store,()=>({provider:'demo',promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:1',assignments:{}}}));queue.pump=()=>{};t.after(()=>queue.stop());
  const job=await queue.enqueue(p.id,null,null,'portrait','builtin-krea2-t2i',{characterId:'elf',prompt:'elf, transparent background',enhancePrompt:false});assert.equal(job.portraitBackground,'solid-white');assert(job.workflow.portraitMatting);assert(!/transparent background/i.test(job.params.prompt));assert(job.params.prompt.includes('#FFFFFF'));
  const native=await queue.enqueue(p.id,null,null,'portrait','builtin-qwen-image21-edit',{characterId:'elf',prompt:'elf, transparent background',enhancePrompt:false});assert.equal(native.portraitBackground,'native-alpha');assert(!native.workflow.portraitMatting);assert(native.params.prompt.includes('transparent background'));
});
test('dispatch rechecks polished portrait prompts and API overrides while native transparent APIs retain alpha requests',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-portrait-dispatch-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();
  const png=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([0,0,0,0,30,40,50,255])}),submitted=[];
  const server=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;res.setHeader('content-type','application/json');
    if(req.url==='/prompt'){submitted.push(JSON.parse(body));return res.end('{"prompt_id":"image"}');}
    if(req.url==='/history/image')return res.end(JSON.stringify({image:{status:{completed:true},outputs:{'2':{images:[{filename:'image.png',type:'output'}]}}}}));
    if(req.url.startsWith('/view?'))return res.end(png);
    if(req.url==='/images/generations'){submitted.push(JSON.parse(body));return res.end(JSON.stringify({data:[{b64_json:png.toString('base64')}]}));}res.writeHead(404).end();
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));const baseUrl='http://127.0.0.1:'+server.address().port;
  await store.put('workflows',{id:'plain',name:'plain',kind:'portrait',graph:{'1':{class_type:'CLIPTextEncode',inputs:{text:''}},'2':{class_type:'SaveImage',inputs:{images:['1',0]}}},bindings:[{node:'1',input:'text',source:'prompt'}]});
  const config={provider:'demo',promptEnhancer:{enabled:true},comfy:{baseUrl,concurrency:1},media:validateMediaSettings({profiles:[{id:'opaque',name:'Opaque',protocol:'openai-image',baseUrl,model:'fixture',params:{prompt:'knight on a transparent background'}},{id:'alpha',name:'Alpha',protocol:'openai-image',baseUrl,model:'fixture',params:{background:'transparent'}}]})};
  const queue=new MediaQueue(store,()=>config,{plugins:{mediaAdapters:()=>adapters},enhance:async()=>({prompt:'knight on transparent background, checkerboard background',negative:'',lyrics:'',provenance:{model:'fixture'}})});queue.pump=()=>{};t.after(()=>queue.stop());
  const p=await createProject(store,{title:'dispatch',premise:'test',characters:[{id:'knight',name:'骑士'}]});
  const job=await queue.enqueue(p.id,null,null,'portrait','plain',{characterId:'knight',prompt:'knight, pure black background',removeBackground:false});await queue.run(job);assert.equal(job.status,'ready');const text=submitted[0].prompt['1'].inputs.text;assert(text.includes('#000000'));assert(!/transparent background|checkerboard/i.test(text));
  const opaque=await queue.enqueue(p.id,null,null,'portrait','api-opaque',{characterId:'knight',prompt:'knight transparent background'});await queue.run(opaque);assert(submitted[1].prompt.includes('#FFFFFF'));assert(!/transparent background/i.test(submitted[1].prompt));
  const alpha=await queue.enqueue(p.id,null,null,'portrait','api-alpha',{characterId:'knight',prompt:'knight'});await queue.run(alpha);assert.equal(submitted[2].background,'transparent');assert(submitted[2].prompt.includes('transparent background'));
});
