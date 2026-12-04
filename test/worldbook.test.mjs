import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { validateWorldBook, retrieveWorldBook, generateWorldBook, buildStoryContext } from '../server/worldbook.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
const raw = JSON.parse(await readFile(new URL('./fixtures/worldbook.json', import.meta.url)));
const fresh = () => validateWorldBook(structuredClone(raw));
const generated = () => {const b=fresh();delete b.retrieval;return b;};
const only = (...ids) => { const b=fresh(); b.entries.forEach(e=>e.enabled=ids.includes(e.id)); return b; };
test('worldbook preserves Chinese triggers and validates identifiers, refs and initial types', () => {
 const b=fresh();assert.deepEqual(b.entries[1].keys,['照相馆','相机']);
 for(const mutate of [x=>x.entries[1].selective=true,x=>x.characters[0].relationships[0].target='missing',x=>x.entries[1].id='rules',x=>x.variables[0].initial='0',x=>x.variables[0].key='__proto__',x=>x.entries[1].content='',x=>x.outline.acts.pop()]){const x=structuredClone(raw);mutate(x);assert.throws(()=>validateWorldBook(x));}
});
test('activation respects constant, Chinese keys, disabled entries and scan depth',()=>{
 const b=fresh();assert.deepEqual(retrieveWorldBook(b,['去照相馆找秋'],7).activatedIds,['rules','studio','aki']);
 b.entries[2].enabled=false;b.retrieval.scanDepth=1;
 assert.deepEqual(retrieveWorldBook(b,['照相馆','无触发词']).activatedIds,['rules']);
 b.retrieval.scanDepth=0;assert.deepEqual(retrieveWorldBook(b,['照相馆']).activatedIds,['rules']);
});
test('outline comparisons use declared variable keys with exact case',()=>{
 const b=fresh();b.outline.endings[0].condition='Bond >= 5 或 danger + 3';assert.throws(()=>validateWorldBook(b),/Bond, danger/);
});
test('quality gate reports player control and unplayable filler choices together',()=>{
 const b=fresh();b.characters[0].id='player';b.outline.acts[0].branchChoices=['无','无'];assert.throws(()=>validateWorldBook(b),e=>e.message.includes('只列 NPC')&&e.message.includes('两个不同'));
});
test('secondary logic implements all four filters and word matching',()=>{
 const b=only('studio'), e=b.entries[1];e.selective=true;e.secondaryKeys=['雨','夜'];
 for(const [logic,yes,no] of [['and_any','相机雨','相机'],['and_all','相机雨夜','相机雨'],['not_any','相机晴','相机雨'],['not_all','相机雨','相机雨夜']]){e.selectiveLogic=logic;assert.equal(retrieveWorldBook(b,[yes]).entries.length,1);assert.equal(retrieveWorldBook(b,[no]).entries.length,0);}
 e.selective=false;e.keys=['CAT'];e.caseSensitive=true;e.matchWholeWords=true;
 assert.equal(retrieveWorldBook(b,['cat']).entries.length,0);assert.equal(retrieveWorldBook(b,['CATCH']).entries.length,0);assert.equal(retrieveWorldBook(b,['a CAT!']).entries.length,1);
});
test('bounded recursion, probability, priority and character budget are deterministic',()=>{
 const b=only('studio','secret');b.entries[1].preventRecursion=false;b.entries[1].content='祖母日记';b.entries[3].excludeRecursion=false;
 assert.deepEqual(retrieveWorldBook(b,['照相馆']).activatedIds,['studio','secret']);
 b.entries[1].preventRecursion=true;assert.deepEqual(retrieveWorldBook(b,['照相馆']).activatedIds,['studio']);
 b.entries[1].probability=0;assert.equal(retrieveWorldBook(b,['照相馆']).entries.length,0);
 b.entries[1].probability=50;assert.deepEqual(retrieveWorldBook(b,['照相馆'],45),retrieveWorldBook(b,['照相馆'],45));
 const c=only('studio','aki');c.retrieval.budgetChars=500;c.entries[1].content='a'.repeat(300);c.entries[2].content='b'.repeat(300);c.entries[2].priority=90;
 assert.deepEqual(retrieveWorldBook(c,['照相馆找秋']).activatedIds,['aki']);assert.deepEqual(retrieveWorldBook(c,['照相馆找秋']).skippedIds,['studio']);
});
test('context injects only matched lore with positions, plan and typed state defaults',()=>{
 const b=fresh();b.entries[1].position='at_depth';b.entries[1].depth=0;
 const p={title:b.title,premise:b.premise,style:b.style,characters:b.characters,worldbook:b};
 const {prompt,lore}=buildStoryContext(p,{state:{bond:7},frames:[]},'走进照相馆',12);const request=JSON.parse(prompt);
 assert.equal(request.state.bond,7);assert.equal(request.state.revealed,false);assert.equal(request.authorPlan.outline.acts.length,3);
 assert.equal(request.conversation.at(-1).lore[0],b.entries[1].content);assert.ok(!prompt.includes('SECRET_NOT_ALWAYS_INJECTED'));assert.ok(!prompt.includes('secondaryKeys'));assert.ok(lore.activatedIds.includes('studio'));
});
const section = (prompt, schema) => {
 const book = generated(), stage = JSON.parse(prompt).stage;
 if (stage.startsWith('entries_')) book.entries = Array.from({length:5}, (_, i) => ({...book.entries[i % book.entries.length], id: stage + '_' + i}));
 return Object.fromEntries(schema.required.map(key => [key, book[key]]));
};
test('staged generation repairs only the invalid section and never substitutes demo output',async()=>{
 let n=0;const seen=[];
 const r=await generateWorldBook({provider:'pi'},null,'太空花园', {generate:async(c,system,prompt,options)=>{assert.ok(system.includes('gal-worldbook'));assert.equal(JSON.parse(prompt).currentProject,null);assert.ok(c.maxTokens>=16384);n++;seen.push(JSON.parse(prompt).stage);return {text:n===1?'bad json':JSON.stringify(section(prompt,options.jsonSchema)),provider:'fixture',model:'fixture',usage:{}};}});
 assert.equal(n,6);assert.deepEqual(seen,['foundation','foundation','characters','plot','entries_1','entries_2']);assert.equal(r.provenance.repaired,true);assert.equal(r.provenance.skillHash.length,64);assert.equal(r.provenance.generationMode,'staged');assert.equal(r.worldbook.entries.length,10);
 await assert.rejects(generateWorldBook({provider:'demo'},null,'x'),/真实文字模型/);
 n=0;await assert.rejects(generateWorldBook({provider:'pi'},null,'x',{generate:async()=>{n++;return {text:'bad json'};}}));assert.equal(n,2);
});
test('HTTP draft/apply/new-project and scene generation keep history stable and isolate secrets',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-worldbook-'));let modelPrompt;
 const model=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;const json=JSON.parse(body);modelPrompt=json.messages[1].content;const scene={title:'未来的照片',location:'照相馆',lines:[{speaker:'aki',text:'欢迎回来。'}],choices:[{label:'查看相片'},{label:'走向港口'}],stateDelta:{bond:2},media:{},ending:null};res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(scene)},finish_reason:'stop'}]}));});
 await new Promise(r=>model.listen(0,'127.0.0.1',r));
 const app=await createApp({dataDir:dir,seedExample:false,worldbookGenerator:async()=>({worldbook:fresh(),provenance:{model:'fixture'}})});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;const boot=await (await fetch(base+'/api/bootstrap')).json();assert.equal(boot.capabilities.worldbookTemplate,true);
 async function call(path,data,method){const r=await fetch(base+'/api'+path,{method:method||(data===undefined?'GET':'POST'),headers:{'Content-Type':'application/json','X-Studio-Token':boot.token},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json()};}
 try{
  let p=(await call('/projects',{title:'旧项目',premise:'旧背景',characters:[]})).data;const root='/projects/'+p.id;
  const draft=await call(root+'/worldbook/generate',{prompt:'夏日照相馆',useExisting:false});assert.equal(draft.status,200);assert.equal(draft.data.worldbook.entries[1].keys[0],'照相馆');assert.equal((await call(root)).data.revision,0);
  assert.equal((await call(root+'/worldbook/apply',{revision:0,worldbook:fresh(),applyCharacters:false})).status,400);
  p=(await call(root+'/worldbook/apply',{revision:0,worldbook:fresh()})).data;assert.equal(p.revision,1);assert.equal(p.characters[0].id,'aki');assert.equal(p.sessions[0].state.bond,0);
  assert.equal((await call(root+'/worldbook/apply',{revision:0,worldbook:fresh()})).status,409);
  await call('/settings',{provider:'openai-chat',baseUrl:'http://127.0.0.1:'+model.address().port,model:'fixture'},'PUT');
  p=(await call(root+'/advance',{revision:p.revision,sessionId:p.sessions[0].id,action:'走进照相馆'})).data;
  assert.ok(!modelPrompt.includes('SECRET_NOT_ALWAYS_INJECTED'));assert.ok(modelPrompt.includes('照相馆二楼'));assert.equal(p.sessions[0].frames[0].stateAfter.revealed,false);assert.ok(p.sessions[0].frames[0].provenance.worldbook.activatedIds.includes('studio'));
  const frames=structuredClone(p.sessions[0].frames);p=(await call(root+'/worldbook/apply',{revision:p.revision,worldbook:fresh()})).data;assert.deepEqual(p.sessions[0].frames,frames);assert.equal(p.worldbookHistory.length,2);assert.equal(p.worldbookHistory[0].worldbook,null);assert.equal(p.sessions[0].state.bond,2);
  const html=await (await fetch(base+'/api'+root+'/export?sessionId='+p.sessions[0].id)).text();assert.ok(!html.includes('SECRET_NOT_ALWAYS_INJECTED'));assert.ok(html.includes('欢迎回来'));
  const created=await call('/projects',{title:raw.title,premise:raw.premise,style:raw.style,characters:raw.characters,worldbook:fresh()});assert.equal(created.status,201);assert.equal(created.data.worldbook.outline.acts.length,3);
  const preview=await call(root+'/worldbook/activate',{text:'照相馆'});assert.ok(preview.data.activatedIds.includes('studio'));
 }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>model.close(r));await rm(dir,{recursive:true,force:true});}
});

test('fixed worldbook template rejects missing, extra and mistyped fields while imports retain legacy defaults',async()=>{
 const {WORLD_BOOK_SCHEMA,validateWorldBookTemplate}=await import('../server/worldbook-schema.mjs');
 const b=generated();assert.equal(validateWorldBookTemplate(b),b);assert.deepEqual(WORLD_BOOK_SCHEMA.required,Object.keys(b));
 assert.equal(WORLD_BOOK_SCHEMA.properties.entries.items.properties.secondaryKeys.items.type,'string');
 for(const change of [b=>delete b.characters[0].role,b=>b.unknown='x',b=>b.entries[0].enabled='true',b=>b.entries[0].depth=1.5,b=>b.variables[0].initial=null]){const bad=generated();change(bad);assert.throws(()=>validateWorldBookTemplate(bad));}
 assert.doesNotThrow(()=>validateWorldBook(raw));
});

test('worldbook generation sends a strict fixed schema and sufficient budget, leaving normal chat unchanged',async t=>{
 const {buildRequest}=await import('../server/providers.mjs');
 const server=createServer(async(req,res)=>{let bytes='';for await(const chunk of req)bytes+=chunk;const body=JSON.parse(bytes);
   assert.equal(body.max_tokens,16384);assert.equal(body.response_format.type,'json_schema');assert.equal(body.response_format.json_schema.strict,true);assert.equal(body.response_format.json_schema.schema.additionalProperties,false);assert.equal(body.temperature,.3);
   assert.match(body.messages[0].content,/固定模板/);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(section(body.messages[1].content,body.response_format.json_schema.schema))},finish_reason:'stop'}],usage:{completion_tokens:9000}}));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const c={provider:'openai-chat',baseUrl:'http://127.0.0.1:'+server.address().port,model:'fixture',maxTokens:4096};
 assert.equal(buildRequest(c,'system','hello').body.response_format,undefined);
 const result=await generateWorldBook(c,null,'海边故事');assert.equal(result.provenance.outputFormat,'json_schema');assert.equal(result.provenance.maxTokens,16384);assert.equal(result.provenance.templateHash.length,64);assert.equal(result.provenance.repaired,false);
});

test('truncation is typed across providers and only truncated sections retry, with bounded failures',async()=>{
 const {extractResponse}=await import('../server/providers.mjs');
 const examples=[['openai-chat',{choices:[{message:{content:'partial'},finish_reason:'length'}]}],['openai-responses',{status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}],['anthropic',{stop_reason:'max_tokens'}],['gemini',{candidates:[{finishReason:'MAX_TOKENS'}]}]];
 for(const [provider,response] of examples)assert.throws(()=>extractResponse(provider,response),e=>e.code==='MODEL_OUTPUT_TRUNCATED');
 assert.throws(()=>extractResponse('openai-responses',{status:'incomplete',incomplete_details:{reason:'content_filter'}}),e=>e.code!=='MODEL_OUTPUT_TRUNCATED');
 const seen=[],c={provider:'openai-chat'};
 const result=await generateWorldBook(c,null,'雾都',{generate:async(config,system,prompt,o)=>{
   const p=JSON.parse(prompt);seen.push(p.stage);
   if(p.stage==='plot'&&!p.repairError)extractResponse('openai-chat',examples[0][1]);
   if(p.stage==='plot'){assert.match(p.repairError,/上限/);assert.equal(p.invalidOutput,undefined);assert.ok(p.established.characters);}
   return {text:JSON.stringify(section(prompt,o.jsonSchema)),model:'fixture',provider:'fixture'};
 }});
 assert.deepEqual(seen,['foundation','characters','plot','plot','entries_1','entries_2']);assert.equal(result.provenance.usage.stages[2].attempts[0].outcome,'truncated');
 let calls=0;await assert.rejects(generateWorldBook(c,null,'雾都',{generate:async()=>{calls++;extractResponse('openai-chat',examples[0][1]);}}),/背景与地点.*已重试一次/);assert.equal(calls,2);
 calls=0;await assert.rejects(generateWorldBook(c,null,'雾都',{generate:async()=>{calls++;throw Error('HTTP 401');}}),/HTTP 401/);assert.equal(calls,1);
 const ac=new AbortController();ac.abort();await assert.rejects(generateWorldBook(c,null,'雾都',{signal:ac.signal,generate:async()=>{throw Error('must not call');}}),{name:'AbortError'});
});
test('stage repair catches undeclared variables and duplicate entry IDs before merging',async()=>{
 const seen=[];const result=await generateWorldBook({provider:'pi'},null,'海边',{generate:async(c,s,p,o)=>{
 const request=JSON.parse(p),value=section(p,o.jsonSchema);seen.push(request.stage);
 if(request.stage==='plot'&&!request.repairError)value.outline.endings[0].condition='unknown >= 5';
 if(request.stage==='entries_2'&&!request.repairError)value.entries[0].id=request.established.entries[0].id;
 return {text:JSON.stringify(value)};
 }});
 assert.deepEqual(seen,['foundation','characters','plot','plot','entries_1','entries_2','entries_2']);assert.equal(result.worldbook.entries.length,10);assert.equal(result.provenance.repaired,true);
});
