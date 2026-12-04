import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,addManualTurn} from '../server/engine.mjs';
import {validateWorkflow} from '../server/comfy.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';
import {defaultWorkflow,workflowOptions,workflowAssignmentPayload,WORKFLOW_ROLES} from '../web/workflow-selection.mjs';
import {titleArtPrompt} from '../server/ui-title.mjs';
import {prepareUIGeneration} from '../server/ui-generation.mjs';

test('all workflow roles share the complete catalogue and retain existing Comfy/API defaults',()=>{
 const workflows=[{id:'image',name:'Image',kind:'background'},{id:'sound',name:'Sound',kind:'bgm'},{id:'api-custom',name:'Remote',kind:'voice'}];
 const settings={comfy:{assignments:{portrait:'image',voice:'sound',cg:''}},media:{assignments:{bgm:'custom'}}};
 for(const role of Object.keys(WORKFLOW_ROLES)){
  const html=workflowOptions(workflows,defaultWorkflow(settings,role,workflows));
  for(const w of workflows)assert.ok(html.includes('value="'+w.id+'"'),role+' must include '+w.id);
 }
 assert.equal(defaultWorkflow(settings,'cover'),'builtin-krea2-t2i');assert.equal(defaultWorkflow(settings,'titleArt'),'builtin-qwen-image21-title-art');
 assert.equal(defaultWorkflow(settings,'portrait'),'image');assert.equal(defaultWorkflow(settings,'bgm'),'api-custom');assert.equal(defaultWorkflow(settings,'cg'),'');
 const snapshot=structuredClone(settings),payload=workflowAssignmentPayload(settings,{voice:'image',portrait:'api-custom',cover:'sound'});
 assert.deepEqual(settings,snapshot);assert.equal(payload.comfy.assignments.portrait,'image');assert.equal(payload.media.assignments.portrait,'custom');assert.equal(payload.comfy.assignments.voice,'image');assert.equal(payload.media.assignments.voice,'');assert.equal(payload.comfy.assignments.cover,'sound');
 assert.match(workflowOptions(workflows,'deleted'),/value="deleted" selected/);
 const p={title:'Literal',style:'ink'};
 assert.match(prepareUIGeneration(p,{mode:'component',screen:'title',component:'buttonSkin'},{} )[0].prompt,/纯白/);
 assert.doesNotMatch(titleArtPrompt('Literal','ink',{transparent:false}),/原生 RGBA|alpha=0/);
});

test('selected workflow controls execution across roles, title/UI prompts, cache and fixed voice profiles',async()=>{
 const root=await mkdtemp(join(tmpdir(),'gal-workflow-choice-')),submissions=[];
 const png=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([255,255,255,255,0,0,0,255])});
 const remote=createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json');
  if(req.url==='/prompt'){let body='';for await(const c of req)body+=c;submissions.push(JSON.parse(body));res.end(JSON.stringify({prompt_id:String(submissions.length)}));}
  else if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1),type=submissions[Number(id)-1].prompt['1'].inputs.mediaType,output=type==='audio'?{audio:[{filename:'sound.wav',type:'output'}]}:{images:[{filename:'image.png',type:'output'}]};res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'9':output}}}));}
  else if(req.url.startsWith('/view?')){res.setHeader('Content-Type',req.url.includes('.wav')?'audio/wav':'image/png');res.end(req.url.includes('.wav')?Buffer.from('RIFF0000WAVEfixture'):png);}
  else if(req.url==='/audio-api'){for await(const c of req){}res.setHeader('Content-Type','audio/wav');res.end('RIFF0000WAVEapi');}
  else if(req.url==='/wrong-api'){for await(const c of req){}res.setHeader('Content-Type','image/png');res.end(png);}
  else {res.statusCode=404;res.end('{}');}
 });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
 const app=await createApp({dataDir:root,seedExample:false});await app.queue.plugins.change('custom-media',true);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port+'/api',boot=await(await fetch(base+'/bootstrap')).json(),headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
 const call=async(path,input,method='POST')=>{const response=await fetch(base+path,{method,headers,body:JSON.stringify(input)}),data=await response.json();assert.ok(response.ok,JSON.stringify(data));return data;};
 const settle=async id=>{const job=app.queue.jobs.get(id);for(let i=0;i<200;i++){if(['ready','failed'].includes(job.status))return job;await delay(10);}throw Error('workflow timeout');};
 const addWorkflow=async(name,kind,mediaType,flags={})=>{const wf={...validateWorkflow({name,kind,graph:{'1':{class_type:'FixtureGenerator',inputs:{text:'original',mediaType,width:768,height:512}}},bindings:[{node:'1',input:'text',source:'prompt'}]}),...flags};await app.store.put('workflows',wf);return wf;};
 try{
  const image=await addWorkflow('Custom image','background','image'),audio=await addWorkflow('Custom audio','bgm','audio'),fixed=await addWorkflow('Fixed voice','voice','audio'),titlePreset=await addWorkflow('Title catalogue entry','ui','image',{uiTitleArt:true,uiAtlas:true,requiresAlpha:true});
  const before=(await(await fetch(base+'/bootstrap')).json()).settings;
  await call('/settings',{promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,references:{ui:'stale-reference.png'},assignments:{...before.comfy.assignments,portrait:audio.id,cover:audio.id,titleArt:image.id}}},'PUT');
  const partial=await call('/settings',{comfy:{assignments:{titleArt:image.id}}},'PUT');assert.equal(partial.comfy.assignments.background,before.comfy.assignments.background,'saving one role preserves other defaults');assert.equal(partial.comfy.assignments.portrait,audio.id);
  let p=await createProject(app.store,{title:'Literal title',premise:'test',characters:[{id:'speaker',name:'Speaker',description:'test',appearance:'test'}]});
  const route='/projects/'+p.id,media=async(kind,workflowId,extra={})=>settle((await call(route+'/media',{kind,workflowId,target:'library',prompt:'same prompt',...extra})).id);
  const ui=await media('ui',image.id);assert.equal(ui.status,'ready',ui.error);assert.equal(ui.workflowId,image.id);
  const portrait=await media('portrait',image.id);assert.equal(portrait.status,'ready',portrait.error);assert.notEqual(portrait.id,ui.id);assert.equal(portrait.cached,undefined,'different purposes cannot share the wrong binding receipt');
  p=await addManualTurn(app.store,p.id,{revision:(await app.store.get('projects',p.id)).revision,sessionId:p.sessions[0].id,scene:{title:'Frame',location:'test',lines:[{speaker:'narrator',text:'test'}],choices:[{label:'A'},{label:'B'}],stateDelta:{},media:{background:'same',cg:'same'}}});
  const frameMedia=async kind=>settle((await call(route+'/media',{kind,workflowId:image.id,sessionId:p.sessions[0].id,turnId:p.sessions[0].frames[0].id,prompt:'cache fixture'})).id);
  const bgCache=await frameMedia('background'),cgCache=await frameMedia('cg');assert.equal(bgCache.status,'ready',bgCache.error);assert.equal(cgCache.status,'ready',cgCache.error);assert.equal(cgCache.cached,undefined,'identical frame seed and prompt cannot cross purpose cache');assert.equal((await frameMedia('background')).cached,true);
  const title=await settle((await call(route+'/title-art-media',{titleText:p.title,workflowId:image.id})).id);assert.equal(title.status,'ready',title.error);assert.match(title.params.prompt,/纯白/);assert.equal(title.asset.mime,'image/png');
  const generated=await call(route+'/ui-media',{workflowId:image.id,mode:'component',screen:'title',component:'buttonSkin',useWorkflowSize:true});const component=await settle(generated.jobs[0].id);assert.equal(component.status,'ready',component.error);assert.match(component.params.prompt,/纯白/);assert.equal(component.workflow.graph['1'].inputs.width,768);assert.equal(component.workflow.graph['1'].inputs.height,512);
  const background=await media('background',titlePreset.id);assert.equal(background.status,'ready',background.error);assert.equal(background.titleText,undefined);assert.equal(background.params.prompt,'same prompt','preset flags do not impose a different generation purpose');
  const wrong=await media('voice',image.id);assert.equal(wrong.status,'failed');assert.match(wrong.error,/音频/);
  p=await app.store.get('projects',p.id);p.characters[0].mediaProfile={voice:{language:'ja',caption:'fixed caption',seed:9,workflowId:fixed.id,reference:null}};await app.store.put('projects',p);
  const explicit=await media('voice',audio.id,{voiceCharacterId:p.characters[0].id});assert.equal(explicit.status,'ready',explicit.error);assert.equal(explicit.workflowId,audio.id,'explicit selection wins over fixed character workflow');assert.equal(explicit.params.caption,'fixed caption');
  const inherited=await media('voice',undefined,{voiceCharacterId:p.characters[0].id});assert.equal(inherited.status,'ready',inherited.error);assert.equal(inherited.workflowId,fixed.id,'automatic requests retain fixed voice default');
  await call('/settings',{media:{profiles:[{id:'music-api',name:'Audio API',modality:'bgm',protocol:'custom-http',baseUrl:'http://127.0.0.1:'+remote.address().port,requestPath:'/audio-api',outputEncoding:'binary'},{id:'bad-api',name:'Bad API',modality:'voice',protocol:'custom-http',baseUrl:'http://127.0.0.1:'+remote.address().port,requestPath:'/wrong-api',outputEncoding:'binary'}],assignments:{voice:'music-api'}}},'PUT');
  const apiVoice=await media('voice','api-music-api');assert.equal(apiVoice.status,'ready',apiVoice.error);assert.equal(apiVoice.asset.mime,'audio/wav');
  const badApi=await media('voice','api-bad-api');assert.equal(badApi.status,'failed');assert.match(badApi.error,/素材格式/);
 }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});
