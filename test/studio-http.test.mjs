import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {runStudioHttp} from '../server/studio-http.mjs';
import {studioCompletion} from '../server/providers.mjs';
const tool={name:'inspect',description:'read',parameters:{type:'object',properties:{},additionalProperties:false}};
async function server(t,handler){const s=createServer(handler);await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));return {provider:'openai-chat',model:'fixture-flash',baseUrl:'http://127.0.0.1:'+s.address().port,apiKey:'fixture-secret',maxTokens:800,agent:{retryAttempts:0},llmOptions:{params:{enable_thinking:false}}};}
const reply=(res,message,finish_reason='stop')=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message,finish_reason}],usage:{total_tokens:10}}));};
const call=(id,args='{}')=>({id,type:'function',function:{name:'inspect',arguments:args}});

test('region rejection is actionable without leaking upstream body or retrying unchanged credentials',async t=>{
 let calls=0;const config=await server(t,(req,res)=>{calls++;res.writeHead(400);res.end(JSON.stringify([{error:{message:'User location is not supported for the API use.',private:'fixture-secret'}}]));});config.llmOptions.params.stream=true;config.agent.retryAttempts=3;
 await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,execute:async()=>assert.fail(),onEvent:()=>{}}),e=>/出口地区/.test(e.message)&&!e.message.includes('fixture-secret')&&e.reason==='region-unavailable'&&!e.retryable);assert.equal(calls,1);
});

test('Gemini opaque signatures survive tool round trips and history without public reasoning',async t=>{
  const requests=[];let n=0;const extra_content={google:{thought_signature:'opaque-signed-state'}};
  const config=await server(t,async(req,res)=>{let raw='';for await(const c of req)raw+=c;requests.push(JSON.parse(raw));reply(res,n++===0?{content:null,reasoning_content:'private',tool_calls:[{...call('signed'),extra_content}]}:{content:'done',extra_content});});
  const events=[];await runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,execute:async()=>({ok:true}),onEvent:e=>events.push(e)});
  assert.deepEqual(requests[1].messages[2].tool_calls[0].extra_content,extra_content);
  const done=events.at(-1);assert.deepEqual(done.messages.at(-1).extra_content,extra_content);
  assert(!JSON.stringify(events.filter(e=>!['done','checkpoint'].includes(e.type))).includes('opaque-signed-state'));assert(!JSON.stringify(events).includes('private'));
  await runStudioHttp({config,system:'s',prompt:'next',history:done.messages,tools:[tool],signal:new AbortController().signal,execute:async()=>({}),onEvent:()=>{}});
  assert.deepEqual(requests[2].messages[2].tool_calls[0].extra_content,extra_content);
});
test('HTTP runner sends configured model/options, serial tools and complete tool-result history',async t=>{
  const requests=[];let round=0;
  const config=await server(t,async(req,res)=>{let raw='';for await(const chunk of req)raw+=chunk;requests.push(JSON.parse(raw));assert.equal(req.headers.authorization,'Bearer fixture-secret');if(round++===0)reply(res,{content:null,tool_calls:[call('one'),call('two')]},'tool_calls');else reply(res,{content:'核对完成'});});
  const executed=[],events=[];await runStudioHttp({config,system:'system',prompt:'do task',tools:[tool],signal:new AbortController().signal,execute:async(name,args,id)=>{executed.push(id);if(id==='one')throw Object.assign(Error('stale revision'),{status:409});return {revision:2};},onEvent:e=>events.push(e)});
  assert.deepEqual(executed,['one','two']);assert.equal(requests[0].model,'fixture-flash');assert.equal(requests[0].enable_thinking,false);assert.equal(requests[0].parallel_tool_calls,false);assert.equal(requests[0].stream,false);
  assert.deepEqual(requests[1].messages.map(m=>m.role),['system','user','assistant','tool','tool']);assert.match(requests[1].messages[3].content,/stale revision/);assert.equal(events.at(-1).text,'核对完成');assert.equal(events.at(-1).usage.total_tokens,20);assert.equal(JSON.stringify(events).includes('fixture-secret'),false);
});
test('truncated or duplicate tool calls never partially execute a response',async t=>{
  let duplicate=false,count=0;const config=await server(t,(req,res)=>reply(res,{tool_calls:duplicate?[call('same'),call('same')]:[call('one')]},duplicate?'tool_calls':'length'));
  const run=()=>runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,execute:async()=>{count++;},onEvent:()=>{}});
  await assert.rejects(run(),/不完整/);duplicate=true;await assert.rejects(run(),/格式无效/);assert.equal(count,0);
});
test('HTTP cancellation stops additional tools and provider errors do not expose response bodies',async t=>{
  let failing=false;const config=await server(t,(req,res)=>{if(failing){res.writeHead(401);res.end('secret upstream fixture-secret');}else reply(res,{tool_calls:[call('one'),call('two')]},'tool_calls');});
  const controller=new AbortController();let count=0;await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:controller.signal,execute:async()=>{count++;controller.abort();return {};},onEvent:()=>{}}));assert.equal(count,1);
  failing=true;await assert.rejects(studioCompletion(config,[],[tool],new AbortController().signal),e=>/HTTP 401/.test(e.message)&&!e.message.includes('secret'));
});

test('HTTP assistant has an overall deadline even when a provider request stalls',async t=>{
  const config=await server(t,()=>{});let count=0;
  await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,timeoutMs:30,execute:async()=>{count++;},onEvent:()=>{}}),e=>e.name==='TimeoutError');assert.equal(count,0);
});

test('explicit unlimited experiment exceeds normal request/tool limits but still cancels',async t=>{
  let n=0;const config=await server(t,(req,res)=>reply(res,{tool_calls:[call('long-'+(++n))]},'tool_calls'));config.agent={unlimited:true};
  const controller=new AbortController();let count=0;const events=[];
  await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:controller.signal,timeoutMs:1,execute:async()=>{if(++count===35)controller.abort();return{};},onEvent:e=>events.push(e)}));
  assert.equal(count,35);assert.equal(events.filter(e=>e.type==='request').at(-1).maxRequests,null);assert.equal(events[0].maxTools,null);
});

test('upstream failure retains a complete resumable tool checkpoint',async t=>{
 let n=0;const config=await server(t,(req,res)=>{if(n++===0)reply(res,{tool_calls:[call('saved')]},'tool_calls');else{res.writeHead(502);res.end('failed');}});const events=[];
 await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,execute:async()=>({revision:1}),onEvent:e=>events.push(e)}),/HTTP 502/);
 const checkpoint=events.find(e=>e.type==='checkpoint');assert.deepEqual(checkpoint.messages.map(m=>m.role),['user','assistant','tool']);assert.equal(checkpoint.messages[2].tool_call_id,'saved');
});

test('backend retry preserves completed tool results and counts physical requests',async t=>{
 let n=0;const requests=[];const config=await server(t,async(req,res)=>{let raw='';for await(const c of req)raw+=c;requests.push(JSON.parse(raw));if(++n===1)reply(res,{tool_calls:[call('write-once')]},'tool_calls');else if(n===2){res.writeHead(503,{'Retry-After':'0'});res.end('secret upstream');}else reply(res,{content:'done'});});config.agent={retryAttempts:2};
 const events=[];let writes=0;await runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,execute:async()=>{writes++;return{revision:1};},onEvent:e=>events.push(e)});
 assert.equal(writes,1);assert.equal(n,3);assert.deepEqual(requests[1].messages,requests[2].messages);assert.equal(events.find(e=>e.type==='retry').status,503);assert.equal(events.filter(e=>e.type==='request').at(-1).index,3);assert(!JSON.stringify(events).includes('secret upstream'));
});
test('retry backoff cancels immediately and nonretryable auth failures remain single requests',async t=>{
 let status=429,n=0;const config=await server(t,(req,res)=>{n++;res.writeHead(status,{'Retry-After':'60'});res.end('secret');});config.agent={retryAttempts:3};
 const controller=new AbortController();await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:controller.signal,execute:async()=>assert.fail(),onEvent:e=>{if(e.type==='retry')controller.abort();}}));assert.equal(n,1);
 status=401;await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,execute:async()=>assert.fail(),onEvent:()=>{}}),/HTTP 401/);assert.equal(n,2);
});

test('interrupted stream retries without executing partial tool arguments',async t=>{
 let n=0;const config=await server(t,(req,res)=>{
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const delta={tool_calls:[{index:0,id:'write-once',type:'function',function:{name:'fixture',arguments:n++===0?'{':'{}'}}]};
  res.write('data: '+JSON.stringify({choices:[{delta}]})+'\n\n');
  if(n>1)res.write('data: '+JSON.stringify({choices:[{delta:{},finish_reason:'tool_calls'}]})+'\n\n');
  res.end();
 });config.agent={retryAttempts:1};config.llmOptions={params:{stream:true}};
 const events=[],controller=new AbortController();let writes=0;
 await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:controller.signal,execute:async()=>{writes++;controller.abort();return{};},onEvent:e=>events.push(e)}));
 assert.equal(n,2);assert.equal(writes,1);assert.equal(events.find(e=>e.type==='retry').reason,'incomplete-stream');
});
test('HTTP public intermediate text precedes tools and survives request exhaustion without reasoning fields',async t=>{
 let n=0;const config=await server(t,(req,res)=>reply(res,{content:'公开进度 '+(++n),reasoning_content:'PRIVATE_REASONING',tool_calls:[call('call-'+n)]},'tool_calls'));const events=[];
 await assert.rejects(runStudioHttp({config,system:'s',prompt:'p',tools:[tool],signal:new AbortController().signal,execute:async()=>{assert.equal(events.at(-1).type,'text');return {};},onEvent:e=>events.push(e)}),/请求次数/);
 assert.equal(events.filter(e=>e.type==='text').length,20);assert.equal(events.filter(e=>e.type==='request').at(-1).index,20);assert(!JSON.stringify(events).includes('PRIVATE_REASONING'));assert(!JSON.stringify(events).includes('fixture-secret'));
});
