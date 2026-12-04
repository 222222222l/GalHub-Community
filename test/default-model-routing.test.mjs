import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createServer} from 'node:http';
import {effectiveTextModel,validateModelRouting} from '../server/model-routing.mjs';import {textModelLabel,modelRoutingHtml,bindModelRouting} from '../web/model-routing.mjs';import {resolvePiConfig,generate} from '../server/providers.mjs';import {createApp,fetch} from './helpers/auth.mjs';
import {editorSettings} from '../server/auth.mjs';

test('API feature routes retain their independent protocol when the default connection uses inherited pi',()=>{
 const settings={provider:'pi',piMode:'inherit',piProvider:'stale',piModel:'stale-model',apiProvider:'anthropic',baseUrl:'https://example.invalid',model:'carbon',apiKey:'NO_SECRET',piLocalModel:{provider:'google-vertex',model:'local-model'},modelRouting:{immersive:{transport:'api',model:'api-model'}}},before=structuredClone(settings),api=effectiveTextModel(settings,'immersive');
 assert.equal(api.provider,'anthropic');assert.equal(api.model,'api-model');assert.equal(api.baseUrl,settings.baseUrl);assert.equal(api.apiKey,'NO_SECRET');assert.deepEqual(settings,before);assert.equal(textModelLabel(settings),'本地 pi · google-vertex / local-model');
 const explicit=effectiveTextModel({...settings,modelRouting:{assistant:{transport:'pi',provider:'google-vertex',model:'gemini-4-hydrogen'}}},'assistant');assert.equal(explicit.piMode,'model');assert.equal(explicit.piModel,'gemini-4-hydrogen');
 const inherited=effectiveTextModel({...settings,provider:'openai-chat',modelRouting:{assistant:{transport:'pi-local'}}},'assistant');assert.equal(inherited.provider,'pi');assert.equal(inherited.piMode,'inherit');assert.equal(inherited.piModel,'');
 assert.equal(effectiveTextModel({...settings,apiProvider:undefined},'immersive').provider,'openai-chat');
 const publicView=editorSettings({...settings,piLocalModel:{provider:'google-vertex',model:'local-model',apiKey:'NO_LEAK'}});assert.equal(publicView.piMode,'inherit');assert.equal(publicView.apiProvider,'anthropic');assert(!JSON.stringify(publicView).includes('NO_SECRET'));assert(!JSON.stringify(publicView).includes('NO_LEAK'));
});

test('pi inheritance re-reads local defaults and never uses a stale model or falls back to API',async()=>{
 const original={provider:'pi',piMode:'inherit',piCli:'configured-cli',piProvider:'stale',piModel:'wrong',model:'carbon',apiKey:'NO_SECRET'};let count=0;
 const discover=async cli=>{assert.equal(cli,'configured-cli');return {cli,localDefault:{provider:'google-vertex',model:++count===1?'hydrogen':'next-local'}};};
 assert.equal((await resolvePiConfig(original,{discover})).piModel,'hydrogen');assert.equal((await resolvePiConfig(original,{discover})).piModel,'next-local');assert.equal(original.piModel,'wrong');
 await assert.rejects(resolvePiConfig(original,{discover:async()=>({cli:'x',models:[]})}),/默认模型/);
 const untouched=await resolvePiConfig({...original,piMode:'model'},{discover:()=>assert.fail('explicit models must not inherit')});assert.equal(untouched.piModel,'wrong');
});

test('inherited routes canonicalize only the source and reject ambiguous or secret-bearing input',()=>{
 assert.deepEqual(validateModelRouting({assistant:{transport:'pi-local'}}),{assistant:{transport:'pi-local'}});
 assert.throws(()=>validateModelRouting({assistant:{transport:'pi-local',model:'ignored'}}),/不接受/);assert.throws(()=>validateModelRouting({assistant:{transport:'pi-local',apiKey:'NO_SECRET'}}),/只接受/);
});

test('regular generation sends explicit Vertex selection through pi CLI and reports its actual model',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-pi-cli-'));t.after(()=>rm(dir,{recursive:true,force:true}));const cli=join(dir,'cli.mjs');
 await writeFile(cli,`const arg=name=>process.argv[process.argv.indexOf(name)+1];if(!process.argv.includes('--no-tools')||!process.argv.includes('--no-context-files'))process.exit(2);console.log(JSON.stringify({type:'message_end',message:{role:'assistant',content:[{type:'text',text:'pi transport verified'}],provider:arg('--provider'),model:arg('--model')}}));`);
 const result=await generate({provider:'pi',piMode:'model',piCli:cli,piProvider:'google-vertex',piModel:'gemini-4-hydrogen',model:'wrong-http-model',baseUrl:'http://127.0.0.1:1',apiKey:'NO_SECRET'},'test','test',{cwd:dir});assert.equal(result.provider,'google-vertex');assert.equal(result.model,'gemini-4-hydrogen');assert.equal(result.text,'pi transport verified');
});

test('HTTP settings switch pi and API independently, preserving keys and feature protocols',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-pi-settings-')),requests=[];const remote=createServer(async(req,res)=>{let text='';for await(const c of req)text+=c;requests.push({path:req.url,body:JSON.parse(text)});res.setHeader('content-type','application/json');res.end(JSON.stringify({choices:[{message:{content:'API transport verified'},finish_reason:'stop'}]}));});await new Promise(r=>remote.listen(0,'127.0.0.1',r));
 let actual;const app=await createApp({dataDir:dir,seedExample:false,studioRunner:async({config,onEvent})=>{actual=config;onEvent({type:'done',text:'API assistant verified',usage:{}});}});await app.queue.plugins.change('studio-assistant',true);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>remote.close(r));await rm(dir,{recursive:true,force:true});});const base='http://127.0.0.1:'+app.server.address().port;
 const boot=await(await fetch(base+'/api/bootstrap')).json(),headers={'content-type':'application/json','x-studio-token':boot.token};
 const put=async body=>{const r=await fetch(base+'/api/settings',{method:'PUT',headers,body:JSON.stringify(body)});assert.equal(r.status,200,await r.clone().text());return r.json();};
 await put({provider:'openai-chat',baseUrl:'http://127.0.0.1:'+remote.address().port+'/v1',model:'carbon',apiKey:'NO_SECRET'});
 const saved=await put({provider:'pi',piMode:'inherit',modelRouting:{assistant:{transport:'api',model:'api-assistant'},immersive:{transport:'pi-local'}}});assert.equal(saved.apiProvider,'openai-chat');assert.equal(saved.hasApiKey,true);assert.equal(saved.apiKey,undefined);assert.equal(saved.model,'carbon');
 const p=await(await fetch(base+'/api/projects',{method:'POST',headers,body:JSON.stringify({title:'配置验收',premise:'fixture',characters:[]})})).json(),chat=await(await fetch(base+'/api/studio-agent/chats',{method:'POST',headers,body:JSON.stringify({projectId:p.id})})).json();await fetch(base+'/api/studio-agent/chats/'+chat.id+'/messages',{method:'POST',headers,body:JSON.stringify({requestId:'routing-fixture',text:'test'})});for(let i=0;i<20&&!actual;i++)await new Promise(r=>setTimeout(r,5));assert.equal(actual.provider,'openai-chat');assert.equal(actual.model,'api-assistant');
 await put({provider:'openai-chat',apiKey:'',modelRouting:{assistant:null,immersive:null}});const result=await(await fetch(base+'/api/test/llm',{method:'POST',headers,body:'{}'})).json();assert.equal(result.text,'API transport verified');assert.equal(result.model,'carbon');assert.equal(requests[0].path,'/v1/chat/completions');assert.equal(requests[0].body.model,'carbon');
 const invalid=await fetch(base+'/api/settings',{method:'PUT',headers,body:JSON.stringify({piMode:'unknown'})});assert.equal(invalid.status,400);
});

test('workshop offers local inheritance, explicit pi and API configuration without rendering saved secrets',()=>{
 const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),html=modelRoutingHtml({provider:'pi',piMode:'inherit',apiKey:'NO_SECRET',piLocalModel:{provider:'google-vertex',model:'gemini-4-hydrogen'},comfy:{}},[{provider:'google-vertex',model:'gemini-4-hydrogen'}],[],esc);assert(!html.includes('NO_SECRET'));assert(html.includes('继承本地 pi 设置与认证'));assert(html.includes('单独配置 API 连接'));assert(html.includes('route-api-provider'));assert(html.includes('google-vertex'));
});

test('connection tests keep routing controls locked across rerenders and can finish after leaving the panel',async()=>{
 const nodes=new Map(),controls=[];for(const [id,value]of Object.entries({'route-default-source':'pi-local','route-api-provider':'openai-chat','route-immersive':'','route-assistant':'','workshop-save-models':'','workshop-test-default':'','workshop-model-status':''})){const node={value,disabled:false,textContent:''};nodes.set('#'+id,node);controls.push(node);}const root={querySelector:id=>nodes.get(id),querySelectorAll:()=>controls};let finish,called,refreshed=false;const started=new Promise(r=>called=r),pending=new Promise(r=>finish=r),messages=[];
 const args={root,toast:m=>messages.push(m),api:async(path,input)=>{if(path==='/settings'){assert.equal(input.provider,'pi');assert.equal(input.piMode,'inherit');return {};}called();return pending;},onSaved:async()=>{refreshed=true;bindModelRouting(args);assert(controls.every(c=>c.disabled));}};bindModelRouting(args);const turn=nodes.get('#workshop-test-default').onclick();await started;assert(refreshed);assert(controls.every(c=>c.disabled));nodes.delete('#workshop-model-status');finish({provider:'google-vertex',model:'gemini-4-hydrogen',text:'ok'});await turn;assert(controls.every(c=>!c.disabled));assert(messages.some(m=>m.includes('连接成功')));
});
