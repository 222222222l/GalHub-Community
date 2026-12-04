import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyImageLayout,validateImageLayout,drawRegion,geminiBoxesToRegions,layoutSpatialPrompt,containRegion,LAYOUT_PROMPT_LIMIT,transformLayoutRegion,scaleLayoutRegion,visibleLayoutRegion} from '../web/image-layout.mjs';
import {enhanceMediaPrompt} from './helpers/prompt-enhancer.mjs';
import {compileImageLayout as compile,detectImageLayout} from '../server/image-layout.mjs';
import {resolveEnhancer,enhancerIdentity} from '../server/prompt-enhancer.mjs';
import {buildRequest} from '../server/providers.mjs';
import {Store} from '../server/store.mjs';
import {createProject,configureGameUI} from '../server/engine.mjs';
import {defaultGameUI,normalizeGameUI} from '../web/ui-config.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {ensureBuiltinWorkflows} from '../server/builtin-workflows.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
const layout=()=>({...emptyImageLayout(),prompt:'A school cover',regions:[{id:'left',label:'A',prompt:'red hair girl',characterId:'',x:10,y:20,width:25,height:70,referenceIndex:2},{id:'right',label:'B',prompt:'blue hair girl',characterId:'',x:65,y:15,width:25,height:75,referenceIndex:3}]});
const settings={provider:'gemini',model:'gemini-3.8-flash',baseUrl:'https://generativelanguage.googleapis.com/v1beta',apiKey:'TEST_ONLY_PRIVATE',promptEnhancer:{enabled:true,provider:'pi',piModel:'retired'}};
test('layout coordinates validate boundaries and Gemini yxyx converts to xywh',()=>{
 assert.deepEqual(drawRegion({x:90,y:80},{x:10,y:20}),{x:10,y:20,width:80,height:60});
 const r=geminiBoxesToRegions([{label:'A',box_2d:[200,100,900,350]}])[0];assert.deepEqual([r.x,r.y,r.width,r.height],[10,20,25,70]);
 for(const update of [{x:NaN},{width:-1},{height:401},{x:100},{x:-30},{referenceIndex:1.5}]){const l=layout();Object.assign(l.regions[0],update);assert.throws(()=>validateImageLayout(l));}
 const l=layout();l.regions.push(l.regions[0]);assert.throws(()=>validateImageLayout(l),/重复/);
 assert.throws(()=>geminiBoxesToRegions([{box_2d:[900,0,100,100]}]),/方向/);
 assert.match(layoutSpatialPrompt(layout(),3),/from <image2>.*10% to 35%.*from <image3>.*65% to 90%/);
});
test('half-body layout can extend beyond canvas while visible crop and prompt stay aligned',()=>{
 const l=layout(),r=scaleLayoutRegion(l.regions[0],2);l.regions[0]=r;
 assert.equal(r.height,140);assert.equal(r.x,-2.5);assert.deepEqual(validateImageLayout(l),l);
 assert.equal(visibleLayoutRegion(r).height,80);assert.match(layoutSpatialPrompt(l,3),/Do not shrink the subject/);
 const moved=transformLayoutRegion(r,'move',{x:0,y:0},{x:-400,y:400});
 assert.ok(visibleLayoutRegion(moved).width>.09);assert.ok(visibleLayoutRegion(moved).height>.09);
 l.regions[0]=moved;assert.doesNotThrow(()=>validateImageLayout(l));
 const resized=transformLayoutRegion(r,'resize',{x:0,y:0},{x:50,y:100});assert.ok(resized.height>100);
});
test('Gemini compilation follows active connection, retains all spatial constraints and uses official template',async()=>{
 const result=await compileImageLayout(settings,{layout:layout(),referenceCount:3},{generateFn:async(config,system,prompt)=>{
  assert.equal(config.model,'gemini-3.8-flash');assert.match(system,/Edit Prompt/);assert.match(prompt,/区域布局/);
  return {text:JSON.stringify({rewritten_prompt:'A cover with <image2> and <image3>.',wh_ratio:'16:9',negative:''}),provider:'gemini',model:config.model};
 }});
 assert.match(result.prompt,/10% to 35%/);assert.match(result.prompt,/65% to 90%/);assert.equal(result.wh_ratio,'16:9');
 assert.equal(resolveEnhancer(settings),settings);assert.ok(!JSON.stringify(enhancerIdentity(settings)).includes(settings.apiKey));
 await assert.rejects(compileImageLayout(settings,{layout:layout(),referenceCount:1}),/编号/);
});
test('bbox recognition uses actual image input and rejects invented invalid coordinates',async()=>{
 const input={layout:layout(),mime:'image/png',base64:'aGVsbG8='};
 const out=await detectImageLayout(settings,input,{generateFn:async(c,s,p,o)=>{const r=buildRequest(c,s,p,o);assert.deepEqual(r.body.contents[0].parts[1],{inlineData:{mimeType:'image/png',data:input.base64}});return {text:'{"regions":[{"label":"girl","box_2d":[100,200,900,500]}]}',model:c.model};}});
 assert.equal(out.regions[0].x,20);assert.equal(out.regions[0].height,80);
 await assert.rejects(detectImageLayout(settings,input,{generateFn:async()=>({text:'{"regions":[{"box_2d":[0,0,2000,500]}]}'})}),/bbox/);
});
test('OpenAI-compatible vision sends image data and does not silently downgrade to text',async()=>{
 const config={...settings,provider:'openai-chat',model:'qwen3.8-flash',baseUrl:'https://example.test/v1'};
 const input={layout:layout(),mime:'image/png',base64:'aGVsbG8='};
 const result=await detectImageLayout(config,input,{generateFn:async(c,s,p,o)=>{const request=buildRequest(c,s,p,o);assert.equal(request.body.messages[1].content[1].image_url.url,'data:image/png;base64,aGVsbG8=');return {text:'{"regions":[{"label":"A","box_2d":[100,200,800,500]}]}',model:c.model};}});
 assert.equal(result.regions[0].x,20);
});
test('source boxes survive persistence, account for contain padding and preserve movement semantics',()=>{
 const source={x:0,y:0,width:100,height:100,imageWidth:800,imageHeight:1600,url:'/assets/cover.png'};
 assert.deepEqual(containRegion(source,1600,800),{x:37.5,y:0,width:25,height:100});
 const l=layout();l.editing=true;l.regions[0].source=source;
 assert.deepEqual(validateImageLayout(l).regions[0].source,source);
 assert.match(layoutSpatialPrompt(l,3),/Do not duplicate it; reconstruct the vacated background/);
 assert.throws(()=>validateImageLayout({...l,regions:[{...l.regions[0],source:{...source,url:'https://example.test/image.png'}}]}),/项目素材/);
});
test('large layouts fail before paying for compilation; valid long layouts fit the queue limit',async()=>{
 const l=layout();l.regions=Array.from({length:20},(_,i)=>({...l.regions[0],id:'r'+i,prompt:'字'.repeat(1200)}));
 let calls=0;await assert.rejects(compileImageLayout(settings,{layout:l,referenceCount:3},{generateFn:async()=>{calls++;}}),/6500/);assert.equal(calls,0);
 l.regions.forEach(r=>{r.prompt='字'.repeat(250);});
 const result=await compileImageLayout(settings,{layout:l,referenceCount:3},{generateFn:async()=>({text:JSON.stringify({rewritten_prompt:'A'.repeat(9000)}),provider:'openai-chat',model:'fixture'})});
 assert.ok(result.prompt.length>16000);assert.ok(result.prompt.length<=LAYOUT_PROMPT_LIMIT);
});
test('layout survives UI transactions and queue snapshots without credentials; disabled enhancer still retains placement',async t=>{
 const root=await mkdtemp(join(tmpdir(),'gal-layout-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();await ensureBuiltinWorkflows(store);
 const p=await createProject(store,{title:'layout test',premise:'test',characters:[]});const config={...defaultGameUI(),imageLayout:layout()};
 const saved=await configureGameUI(store,p.id,{revision:p.revision,config},[]);assert.deepEqual(normalizeGameUI(saved.gameUI).imageLayout,layout());
 const packageData=await exportProjectPackage(store,await store.get('projects',p.id));
 const prepared=await inspectProjectPackage(store,packageData);
 assert.deepEqual(prepared.project.gameUI.imageLayout,layout());
 const wf=(await store.list('workflows')).find(w=>Object.values(w.graph).some(n=>n.class_type==='TextEncodeQwenImage21')&&!w.uiAtlas&&!w.uiTitleArt);
 const q=new MediaQueue(store,()=>({...settings,comfy:{baseUrl:'http://127.0.0.1:1',concurrency:1,assignments:{}}}));q.pump=()=>{};
 const l=layout();l.regions.forEach(r=>delete r.referenceIndex);
 const job=await q.enqueue(p.id,null,null,'background',wf.id,{target:'title-cover',prompt:'two girls',layout:l,enhancePrompt:false});
 assert.match(job.params.prompt,/10% to 35%/);assert.deepEqual(job.originalParams.layout,l);assert.ok(!JSON.stringify(job).includes(settings.apiKey));assert.ok(!JSON.stringify(q.list(p.id)).includes(settings.apiKey));
 const changed=structuredClone(l);changed.regions[0].x=12;const second=await q.enqueue(p.id,null,null,'background',wf.id,{target:'title-cover',prompt:'two girls',layout:changed,enhancePrompt:false});assert.notEqual(job.cacheKey,second.cacheKey);q.stop();
});

function compileImageLayout(settings,input,options) {return compile(settings,input,{enhanceMediaPrompt,...options});}
