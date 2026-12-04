import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp,fetch as appFetch} from './helpers/auth.mjs';
import {createProject} from '../server/engine.mjs';

async function fixture(t,options={}){
  const root=await mkdtemp(join(tmpdir(),'gal-live-settings-')),app=await createApp({dataDir:root,...options});
  await app.queue.plugins.change('studio-assistant',true);await app.queue.plugins.change('openai-media',true);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{app.studioAgent.stop();await app.studioAgent.wait();app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.server.address().port,boot=await (await appFetch(base+'/api/bootstrap')).json();
  const request=async(path,body,method=body===undefined?'GET':'POST')=>{
    const response=await appFetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json','X-Studio-Token':boot.token},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const data=await response.json();assert.ok(response.ok,data.error);return data;
  };
  return {...app,root,request,save:body=>request('/settings',body,'PUT')};
}
async function remote(t,handler){
  const server=createServer(async(req,res)=>{try{let raw='';for await(const chunk of req)raw+=chunk;await handler(req,res,raw?JSON.parse(raw):undefined);}catch(e){res.statusCode=500;res.end(JSON.stringify({error:e.message}));}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
  return 'http://127.0.0.1:'+server.address().port;
}
function env(t,name,value){const before=process.env[name];process.env[name]=value;t.after(()=>{if(before===undefined)delete process.env[name];else process.env[name]=before;});}
async function settled(f,id){for(let i=0;i<200;i++){const job=await f.store.get('jobs',id);if(['failed','ready'].includes(job.status)&&f.queue.active===0)return job;await delay(10);}assert.fail('queue did not finish');}

test('one live process applies language URL, protocol, model, headers and keys immediately after saving',async t=>{
  env(t,'GAL_STUDIO_API_KEY','fixture-old-env');env(t,'GAL_STUDIO_COMFY_KEY','fixture-old-comfy-env');
  const calls=[];
  const handler=async(req,res,body)=>{calls.push({url:req.url,headers:req.headers,body});res.setHeader('Content-Type','application/json');res.end(JSON.stringify(req.url==='/system_stats'?{system:{comfyui_version:'fixture'},devices:[]}:req.url==='/gateway-a'?{choices:[{message:{content:'first'},finish_reason:'stop'}]}:{output_text:'second'}));};
  const first=await remote(t,handler),second=await remote(t,handler),f=await fixture(t);
  await f.save({provider:'openai-chat',baseUrl:first,model:'model-a',apiKey:'fixture-key-a',llmOptions:{path:'/gateway-a',headers:{'X-Gateway':'a'},params:{temperature:0.2}},comfy:{baseUrl:first,apiKey:'fixture-comfy-a'}});
  assert.equal((await f.request('/test/llm',{})).text,'first');await f.request('/test/comfy',{});
  assert.equal(calls[0].body.model,'model-a');assert.equal(calls[0].headers.authorization,'Bearer fixture-key-a');assert.equal(calls[0].body.temperature,0.2);assert.equal(calls[1].headers.authorization,'Bearer fixture-comfy-a');
  await f.save({provider:'openai-responses',baseUrl:second,model:'model-b',apiKey:'fixture-key-b',llmOptions:{path:'/gateway-b',headers:{'X-Gateway':'b'},params:{temperature:0.8}},comfy:{baseUrl:second,apiKey:'fixture-comfy-b'}});
  assert.equal((await f.request('/test/llm',{})).text,'second');await f.request('/test/comfy',{});
  assert.equal(calls[2].url,'/gateway-b');assert.equal(calls[2].body.model,'model-b');assert.equal(calls[2].body.temperature,0.8);assert.equal(calls[2].headers.authorization,'Bearer fixture-key-b');assert.equal(calls[2].headers['x-gateway'],'b');assert.equal(calls[3].headers.authorization,'Bearer fixture-comfy-b');
  const cleared=await f.save({clearApiKey:true,comfy:{clearApiKey:true}});assert.equal(cleared.hasApiKey,false);assert.equal(cleared.comfy.hasApiKey,false);
  await f.request('/test/llm',{});await f.request('/test/comfy',{});assert.equal(calls[4].headers.authorization,undefined);assert.equal(calls[5].headers.authorization,undefined);
  assert.ok(!JSON.stringify(await f.request('/bootstrap')).includes('fixture-key'));
});

test('the same assistant chat follows updated pi defaults and rereads the local model catalog',async t=>{
  const piRoot=await mkdtemp(join(tmpdir(),'gal-live-pi-'));t.after(()=>rm(piRoot,{recursive:true,force:true}));env(t,'PI_CODING_AGENT_DIR',piRoot);
  const catalog=async models=>writeFile(join(piRoot,'models.json'),JSON.stringify({providers:{fixture:{models:models.map(id=>({id}))}}}));await catalog(['model-a']);
  const configs=[],f=await fixture(t,{studioRunner:async({config,onEvent})=>{configs.push(config);onEvent({type:'done',text:'连接测试'});}});
  const p=await createProject(f.store,{title:'Test',premise:'test',characters:[]});await f.save({piCli:'fixture-cli-a',piProvider:'fixture',piModel:'model-a'});
  const chat=await f.request('/studio-agent/chats',{projectId:p.id});
  const message=async(n,model)=>{await f.request('/studio-agent/chats/'+chat.id+'/messages',{requestId:'settings-'+n,text:'test',...(model?{model}:{})});await f.studioAgent.wait();};
  await message('first');await catalog(['model-a','model-b']);await f.save({piCli:'fixture-cli-b',piProvider:'fixture',piModel:'model-b'});
  const boot=await f.request('/bootstrap');assert.ok(boot.pi.models.some(m=>m.model==='model-b'));await message('second');
  assert.equal(configs[0].piModel,'model-a');assert.equal(configs[1].piModel,'model-b');assert.equal(configs[1].piCli,'fixture-cli-b');
  await message('override',{provider:'fixture',model:'model-a'});assert.equal(configs[2].piModel,'model-a');await message('follow-again');assert.equal(configs[3].piModel,'model-b');
});

test('queued and retried media API jobs use edited profiles, while active requests finish on their original connection',async t=>{
  let release,arrive;const gate=new Promise(r=>release=r),arrived=new Promise(r=>arrive=r),requests=[];
  t.after(()=>release());
  const old=await remote(t,async(req,res,body)=>{requests.push({server:'old',body,headers:req.headers});arrive();await gate;res.end(JSON.stringify({data:[{b64_json:Buffer.from('old-image').toString('base64')}]}));});
  const current=await remote(t,async(req,res,body)=>{requests.push({server:'new',body,headers:req.headers});res.end(JSON.stringify({data:[{b64_json:Buffer.from('new-image').toString('base64')}]}));});
  const f=await fixture(t),p=await createProject(f.store,{title:'Test',premise:'test',characters:[]});
  const profile=(baseUrl,model,apiKey)=>({id:'image',name:'Image',protocol:'openai-image',baseUrl,model,apiKey});
  await f.save({media:{profiles:[profile(old,'old-model','fixture-old')]}});
  const active=await f.queue.enqueue(p.id,null,null,'background','api-image',{target:'library',prompt:'active'});await arrived;
  const waiting=await f.queue.enqueue(p.id,null,null,'background','api-image',{target:'library',prompt:'waiting'});
  assert.equal(waiting.status,'queued');await f.save({media:{profiles:[{...profile(current,'new-model','fixture-new'),params:{quality:'high'}}]}});release();
  assert.equal((await settled(f,active.id)).status,'ready');assert.equal((await settled(f,waiting.id)).status,'ready');
  assert.deepEqual(requests.map(r=>r.server),['old','new']);assert.equal(requests[1].body.model,'new-model');assert.equal(requests[1].body.quality,'high');assert.equal(requests[1].headers.authorization,'Bearer fixture-new');
  // A persisted failed download has an old-server receipt that must not be reused.
  const failed={...structuredClone(active),id:'retry-media',status:'failed',asset:undefined,remote:{id:'sync-result',url:old+'/stale.png'},promptId:'sync-result'};
  await f.store.put('jobs',failed);await f.queue.init();await f.queue.retry(failed.id);
  assert.equal((await settled(f,failed.id)).status,'ready');assert.equal(requests.at(-1).server,'new');assert.equal(requests.at(-1).body.model,'new-model');assert.equal(requests.length,3);
});
