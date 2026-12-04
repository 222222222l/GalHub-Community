import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {adapters,validateMediaSettings,publicMediaSettings,generateMedia,buildMediaRequest,renderTemplate} from './helpers/media-extensions.mjs';
import {buildRequest,validateLlmOptions} from '../server/providers.mjs';
import {MediaQueue} from '../server/comfy.mjs';
import {Store} from '../server/store.mjs';
import {createProject} from '../server/engine.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {createApp,fetch as appFetch} from './helpers/auth.mjs';

const png=Buffer.from('89504e470d0a1a0a','hex');
async function mock(handler){const server=createServer(async(req,res)=>{try{await handler(req,res);}catch(e){res.statusCode=500;res.end(e.message);}});await new Promise(r=>server.listen(0,'127.0.0.1',r));return {base:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(r=>server.close(r))};}
async function body(req){let s='';for await(const c of req)s+=c;return JSON.parse(s);}
function profile(base,protocol='openai-image',extra={}){return validateMediaSettings({profiles:[{id:'sample',name:'Sample API',protocol,baseUrl:base,model:'test-model',pollMs:250,...extra}]}).profiles[0];}
function json(res,value){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));}
async function settle(job){for(let i=0;i<200;i++){if(['ready','failed','cancelled'].includes(job.status))return;await delay(10);}throw Error('queue did not settle');}

test('media settings preserve private credentials, validate mappings and never return secrets',()=>{
  const input={profiles:[{id:'sample',name:'Test',protocol:'custom-http',modality:'video',baseUrl:'http://localhost:99/v1',requestPath:'/generate',pollPath:'/jobs/{id}',taskIdPath:'data.id',statusPath:'state',responsePath:'output.url',apiKey:'synthetic-private-marker',headers:{'X-Test-Private':'synthetic-header-marker'}}],assignments:{video:'sample'}};
  const saved=validateMediaSettings(input),visible=publicMediaSettings(saved);
  assert.equal(visible.profiles[0].hasApiKey,true);assert.equal(visible.profiles[0].hasHeaders,true);
  assert.ok(!JSON.stringify(visible).includes('synthetic-'));
  const updated=validateMediaSettings(visible,saved);assert.equal(updated.profiles[0].apiKey,saved.profiles[0].apiKey);assert.deepEqual(updated.profiles[0].headers,saved.profiles[0].headers);
  visible.profiles[0].clearApiKey=true;visible.profiles[0].clearHeaders=true;
  const cleared=validateMediaSettings(visible,saved);assert.equal(cleared.profiles[0].apiKey,'');assert.deepEqual(cleared.profiles[0].headers,{});
  assert.equal(validateMediaSettings({...input,assignments:{voice:'sample'}}).assignments.voice,'sample','assignment roles do not restrict the workflow catalogue');
  assert.throws(()=>validateMediaSettings({profiles:[{...input.profiles[0],requestPath:'//outside.test/run'}]}),/路径/);
  assert.throws(()=>validateMediaSettings({profiles:[{...input.profiles[0],responsePath:'constructor.foo'}]}),/路径/);
  assert.throws(()=>validateMediaSettings({profiles:[{...input.profiles[0],params:{api_key:'no'}}]}),/密钥/);
  assert.throws(()=>validateMediaSettings({profiles:[{...input.profiles[0],headers:{Host:'outside'}}]}),/请求头/);
  assert.deepEqual(renderTemplate({n:'{{duration}}',prompt:'Make {{prompt}}'},{duration:4,prompt:'rain'}),{n:4,prompt:'Make rain'});
  assert.throws(()=>renderTemplate('{{unknown}}',{}),/未知/);
});

test('image protocols support Base64, signed URLs, Gemini parts and multipart references',async()=>{
  let requests=[],downloadHeaders;
  const m=await mock(async(req,res)=>{
    if(req.url==='/file.png'){downloadHeaders=req.headers;res.setHeader('Content-Type','image/png');res.end(png);return;}
    if(req.url==='/images/edits'){let data='';for await(const c of req)data+=c;assert.match(req.headers['content-type'],/multipart/);assert.match(data,/reference.png/);json(res,{data:[{b64_json:png.toString('base64')}]});return;}
    const data=await body(req);requests.push({url:req.url,body:data});
    if(req.url.includes('generateContent'))json(res,{candidates:[{content:{parts:[{text:'description'},{inlineData:{mimeType:'image/png',data:png.toString('base64')}}]}}]});
    else json(res,{data:[data.prompt==='url'?{url:m.base+'/file.png'}:{b64_json:png.toString('base64')}]});
  });
  try{
    const p=profile(m.base,'openai-image',{apiKey:'synthetic-private-marker',headers:{'X-Test-Private':'private'}});
    assert.deepEqual((await generateMedia(p,{prompt:'image'})).bytes,png);
    let receipt;assert.deepEqual((await generateMedia(p,{prompt:'url'},{onRemote:r=>{receipt=r;}})).bytes,png);assert.equal(receipt.id,'sync-result');assert.equal(downloadHeaders.authorization,undefined);assert.equal(downloadHeaders['x-test-private'],undefined);
    assert.deepEqual((await generateMedia(p,{prompt:'edit',reference:'data:image/png;base64,'+png.toString('base64')})).bytes,png);
    assert.deepEqual((await generateMedia(profile(m.base,'gemini-image'),{prompt:'draw',reference:'data:image/png;base64,'+png.toString('base64')})).bytes,png);
    assert.equal(requests.at(-1).body.contents[0].parts[1].inlineData.mimeType,'image/png');
    assert.ok(!JSON.stringify(buildMediaRequest(p,{prompt:'test'}).body).includes('synthetic'));
  }finally{await m.close();}
});

test('speech, sound effects and music use native binary responses and preserve text/duration',async()=>{
  const requests=[];const m=await mock(async(req,res)=>{requests.push({url:req.url,headers:req.headers,body:await body(req)});res.setHeader('Content-Type','audio/mpeg');res.end('ID3-audio');});
  try{
    for(const protocol of ['openai-speech','elevenlabs-speech','elevenlabs-sfx','elevenlabs-music']){
      const output=await generateMedia(profile(m.base,protocol,{voice:'test-voice'}),{prompt:'中文原文',caption:'calm',durationSeconds:6});assert.equal(output.mime,'audio/mpeg');
    }
    assert.equal(requests[0].body.input,'中文原文');assert.equal(requests[0].body.instructions,'calm');
    assert.equal(requests[1].url,'/text-to-speech/test-voice');assert.equal(requests[1].body.text,'中文原文');
    assert.equal(requests[2].body.duration_seconds,6);assert.equal(requests[3].body.music_length_ms,6000);assert.equal(requests[3].body.force_instrumental,true);
  }finally{await m.close();}
});

test('fal, Replicate and custom async protocols map task IDs, status and result paths',async()=>{
  let submitCount=0;const bodies=[];
  const m=await mock(async(req,res)=>{
    if(req.url==='/video'){res.setHeader('Content-Type','video/mp4');res.end('video-bytes');return;}
    if(req.method==='POST'){submitCount++;bodies.push(await body(req));json(res,req.url==='/custom'?{task:{id:'remote'}}:req.url==='/fal/model'?{request_id:'remote',status_url:m.base+'/fal/status',response_url:m.base+'/fal/result'}:{id:'remote'});return;}
    if(req.url==='/fal/status')json(res,{status:'COMPLETED'});
    else if(req.url==='/fal/result')json(res,{video:{url:m.base+'/video'}});
    else if(req.url==='/jobs/remote')json(res,{state:'done',result:{url:m.base+'/video'}});
    else json(res,{status:'succeeded',output:[m.base+'/video']});
  });
  try{
    const configs=[profile(m.base,'fal',{modality:'video',model:'fal/model'}),profile(m.base,'replicate',{modality:'video',model:'owner/model'}),profile(m.base,'replicate',{modality:'video',model:'owner/model:version'}),profile(m.base,'custom-http',{modality:'video',requestPath:'/custom',pollPath:'/jobs/{id}',taskIdPath:'task.id',statusPath:'state',successStates:['done'],responsePath:'result.url',requestTemplate:{text:'{{prompt}}',seconds:'{{duration}}'}})];
    for(const p of configs){let receipt;const out=await generateMedia(p,{prompt:'rain',...(p.protocol==='custom-http'?{durationSeconds:4}:{})},{onRemote:r=>receipt=r});assert.equal(receipt.id,'remote');assert.equal(out.ext,'.mp4');}
    assert.equal(submitCount,4);assert.equal(bodies[2].version,'version');assert.equal(bodies[3].seconds,4);
    const cross=profile(m.base,'fal',{modality:'video'});await assert.rejects(generateMedia(cross,{prompt:'x'},{remote:{id:'id',statusUrl:'https://other.invalid/status'}}),/地址/);
  }finally{await m.close();}
});

test('API queue retries video downloads without resubmission, persists restart receipts and packages video',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-api-queue-'));const store=new Store(root);await store.init();let submissions=0,fail=true;
  const m=await mock(async(req,res)=>{
    if(req.method==='POST'){submissions++;await body(req);json(res,{id:'remote-1'});}
    else if(req.url==='/tasks/remote-1')json(res,{status:'SUCCEEDED',output:[m.base+'/clip']});
    else if(fail){res.statusCode=503;res.end('private raw error');}else{res.setHeader('Content-Type','video/mp4');res.end('local video fixture');}
  });
  const settings={media:{profiles:[profile(m.base,'runway-video',{apiKey:'synthetic-private-marker'})]},comfy:{concurrency:1}};
  let queue=new MediaQueue(store,()=>settings,{plugins:{mediaAdapters:()=>adapters}});
  try{
    const p=await createProject(store,{title:'Video',premise:'Test',characters:[]});
    const job=await queue.enqueue(p.id,null,null,'video','api-sample',{target:'library',prompt:'rain',assetName:'片段'});await settle(job);
    assert.equal(job.status,'failed');assert.equal(job.promptId,'remote-1');assert.equal(submissions,1);
    assert.ok(!JSON.stringify(await store.get('jobs',job.id)).includes('synthetic-private-marker'));
    assert.ok(!JSON.stringify(queue.list()).includes(m.base));
    queue.stop();queue=new MediaQueue(store,()=>settings,{plugins:{mediaAdapters:()=>adapters}});await queue.init();fail=false;
    const resumed=await queue.retry(job.id);await settle(resumed);assert.equal(resumed.status,'ready');assert.equal(submissions,1);
    const saved=await store.get('projects',p.id);assert.equal(saved.libraryAssets[0].kind,'video');assert.equal(saved.libraryAssets[0].asset.mime,'video/mp4');
    const pkg=await exportProjectPackage(store,saved);const restored=await inspectProjectPackage(store,pkg);assert.ok(restored);
    assert.ok(!JSON.stringify(saved).includes('synthetic-private-marker'));assert.ok(!JSON.stringify(saved).includes(m.base));
  }finally{queue.stop();await m.close();await rm(root,{recursive:true,force:true});}
});

test('custom API reports failures safely, supports binary output, timeout and cancellation',async()=>{
  const m=await mock(async(req,res)=>{await body(req);if(req.url==='/bad'){res.statusCode=401;res.end('synthetic-private-marker');}else if(req.url==='/failed')json(res,{id:'r'});else if(req.url==='/binary'){res.setHeader('Content-Type','audio/mpeg');res.end('audio');}else json(res,{text:'not an image'});});
  try{
    await assert.rejects(generateMedia(profile(m.base,'openai-image',{requestPath:'/bad'}),{prompt:'x'}),e=>e.message.includes('401')&&!e.message.includes('synthetic'));
    await assert.rejects(generateMedia(profile(m.base),{prompt:'x'}),/字段为空/);
    const p=profile(m.base,'custom-http',{modality:'voice',requestPath:'/binary',outputEncoding:'binary'});assert.equal((await generateMedia(p,{prompt:'x'})).mime,'audio/mpeg');
    const c=new AbortController();c.abort();await assert.rejects(generateMedia(p,{prompt:'x'},{signal:c.signal}),/取消|超时/);
  }finally{await m.close();}
});

test('settings HTTP and bootstrap keep credentials private and serve the settings module',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-api-settings-')),app=await createApp({dataDir:root,seedExample:false});await app.queue.plugins.change('openai-media',true);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
  try{
    const boot=await(await appFetch(base+'/api/bootstrap')).json();const headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
    const media={profiles:[profile('https://example.test/v1','openai-image',{apiKey:'synthetic-private-marker',headers:{'X-Private':'synthetic-header-marker'}})],assignments:{portrait:'sample'}};
    const response=await appFetch(base+'/api/settings',{method:'PUT',headers,body:JSON.stringify({media,llmOptions:{path:'/custom/chat',params:{top_p:0.8},headers:{'X-Private':'synthetic-language-marker'}}})});assert.equal(response.status,200);
    const publicText=await response.text();assert.ok(!publicText.includes('synthetic-'));
    const next=await(await appFetch(base+'/api/bootstrap')).json();assert.equal(next.workflows.find(w=>w.id==='api-sample').backend,'api');assert.ok(!JSON.stringify(next).includes('synthetic-'));
    const disk=JSON.parse(await readFile(join(root,'settings.json'),'utf8'));assert.equal(disk.media.profiles[0].apiKey,'synthetic-private-marker');
    assert.equal((await appFetch(base+'/media-settings.mjs')).status,200);
    const editor=await appFetch(base+'/api/auth/tokens',{method:'POST',headers,body:JSON.stringify({name:'Editor',role:'editor'})});assert.equal(editor.status,201);
    const token=(await editor.json()).token;
    const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});assert.equal(login.status,200);
    const read=await fetch(base+'/api/bootstrap',{headers:{Cookie:login.headers.get('set-cookie').split(';')[0]}});const ed=await read.json();assert.ok(!JSON.stringify(ed).includes('example.test'));assert.ok(!JSON.stringify(ed).includes('synthetic-'));assert.equal(ed.settings.media.assignments.portrait,'sample');
  }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});}
});

test('language adapters support custom paths, private headers and extra parameters without changing prompts',()=>{
  const options=validateLlmOptions({path:'/gateway/chat',params:{temperature:0.5,messages:['bad']},headers:{'X-API-Key':'synthetic-header-marker'}});
  const req=buildRequest({provider:'openai-chat',baseUrl:'https://example.test/v1',model:'custom',llmOptions:options},'system','user');
  assert.equal(req.url,'https://example.test/v1/gateway/chat');assert.equal(req.headers['x-api-key'],'synthetic-header-marker');assert.equal(req.body.temperature,0.5);assert.equal(req.body.messages[1].content,'user');
  assert.throws(()=>validateLlmOptions({path:'//evil'}),/路径/);
});

test('polling has a bounded deadline, preserves submitted IDs on cancellation and marks terminal failures',async()=>{
  let state='RUNNING',submissions=0,remote,failed=false;
  const m=await mock(async(req,res)=>{if(req.method==='POST'){await body(req);submissions++;json(res,{id:'submitted'});}else json(res,{status:state});});
  try{
    const p=profile(m.base,'runway-video');
    await assert.rejects(generateMedia(p,{prompt:'test'},{signal:AbortSignal.timeout(80),onRemote:r=>remote=r}));
    assert.equal(remote.id,'submitted');assert.equal(submissions,1);
    state='FAILED';await assert.rejects(generateMedia(p,{prompt:'test'},{remote,onRemoteFailed:()=>{failed=true;}}),/远端生成任务失败/);assert.equal(failed,true);assert.equal(submissions,1);
  }finally{await m.close();}
});

test('synchronous download retry reuses its private receipt instead of billing again',async()=>{
  let submissions=0,fail=true,remote;
  const m=await mock(async(req,res)=>{if(req.method==='POST'){submissions++;await body(req);json(res,{data:[{url:m.base+'/output'}]});}else if(fail){res.statusCode=503;res.end();}else{res.setHeader('Content-Type','image/png');res.end(png);}});
  try{
    const p=profile(m.base);await assert.rejects(generateMedia(p,{prompt:'x'},{onRemote:r=>remote=r}),/下载失败/);
    assert.equal(remote.id,'sync-result');fail=false;await generateMedia(p,{prompt:'x'},{remote});assert.equal(submissions,1);
    assert.throws(()=>buildMediaRequest(profile(m.base,'fal',{modality:'image'}),{prompt:'x',reference:'https://example.test/a.png'}),/映射 reference/);
  }finally{await m.close();}
});
