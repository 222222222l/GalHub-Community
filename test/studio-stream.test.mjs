import test from 'node:test';
import assert from 'node:assert/strict';
import {readStudioStream} from '../server/studio-stream.mjs';
const data=v=>'data: '+JSON.stringify(v)+'\r\n\r\n';
function response(text){const bytes=Buffer.from(text);return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.subarray(i,i+7));c.close();}}));}
test('SSE joins UTF-8 and fragmented tool arguments and preserves opaque signatures',async()=>{
 const extra_content={google:{thought_signature:'opaque'}},chunks=[
 {choices:[{delta:{content:'公开文字',reasoning_content:'private'}}]},
 {choices:[{delta:{tool_calls:[{index:0,id:'call1',type:'function',function:{name:'inspect',arguments:'{"section":'}}]}}]},
 {choices:[{delta:{tool_calls:[{index:0,function:{arguments:'"summary"}'},extra_content}]}}]},
 {choices:[{delta:{role:'assistant'},finish_reason:'stop'}],usage:{total_tokens:42}}];
 const text=[];const r=await readStudioStream(response(chunks.map(data).join('')+'data: [DONE]\r\n\r\n'),s=>text.push(s));
 assert.deepEqual(text,['公开文字']);assert.equal(r.usage.total_tokens,42);assert.equal(r.choices[0].message.tool_calls[0].function.arguments,'{"section":"summary"}');assert.deepEqual(r.choices[0].message.tool_calls[0].extra_content,extra_content);assert(!JSON.stringify(r).includes('private'));
});
test('SSE rejects disconnected or errored tool streams before any tool execution',async()=>{
 await assert.rejects(readStudioStream(response(data({choices:[{delta:{tool_calls:[{index:0,id:'x',function:{name:'write',arguments:'{}'}}]}}]})+'data: [DONE]\n\n')),/未完整结束/);
 await assert.rejects(readStudioStream(response(data({error:{message:'upstream private'}}))),e=>/中断/.test(e.message)&&!e.message.includes('private'));
});

test('Google complete streamed calls omit index and remain independently addressable',async()=>{
 const r=await readStudioStream(response(data({choices:[{delta:{tool_calls:[{id:'google-a',type:'function',function:{name:'inspect',arguments:'{}'}},{id:'google-b',type:'function',function:{name:'inspect',arguments:'{}'}}]}}]})+data({choices:[{delta:{role:'assistant'},finish_reason:'stop'}]})));
 assert.deepEqual(r.choices[0].message.tool_calls.map(c=>c.id),['google-a','google-b']);
});
