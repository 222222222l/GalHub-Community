import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,configureDialogueStyle,validateDialogueStyle,configureUITemplates,addManualTurn,composeStage,forkSession,restoreProject} from '../server/engine.mjs';
import {DEFAULT_UI_TEMPLATES} from '../web/ui-prompts.mjs';
import {prepareUIGeneration} from '../server/ui-generation.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {placeUIElement,transformUIElement} from '../web/ui-config.mjs';
import {resolveStage} from '../web/staging.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';

test('UI scopes expand independent templates without combining the title and game screens',()=>{
 const p={title:'测试',style:'青金色'},templates={...DEFAULT_UI_TEMPLATES,unified:'系列 {{screen}} {{brief}}',module:'模块 {{screen}} {{contents}}',component:'单个 {{component}} {{width}}×{{height}}'};
 const inputs={mode:'unified',screen:'title',templates,brief:'清晰',width:512,height:256};const jobs=prepareUIGeneration(p,inputs);assert.deepEqual(jobs.map(j=>j.screen),['title','ingame']);assert.equal(jobs[0].prompt,'系列 开始界面 清晰');assert.equal(jobs[1].prompt,'系列 游戏内界面 清晰');
 assert.equal(prepareUIGeneration(p,{...inputs,mode:'component',component:'buttonSkin'})[0].prompt,'单个 按钮 512×256');
 assert.throws(()=>prepareUIGeneration(p,{...inputs,width:511}),/尺寸/);assert.throws(()=>prepareUIGeneration(p,{...inputs,mode:'component',component:'bad'}),/组件/);
});

test('image placement keeps native pixel size on the reference canvas and proportion through constrained resize',()=>{
 const asset={filename:'image.png'},e=placeUIElement({asset,width:400,height:100});assert.equal(e.width*12.8,400);assert.equal(e.height*7.2,100);assert.equal(e.lockAspect,true);
 const huge=placeUIElement({asset,width:2400,height:2400},90,90);assert.equal(huge.height,100);assert.equal(huge.width*12.8,720);assert.equal(huge.y,0);
 const resized=transformUIElement(e,'resize',{x:0,y:0},{x:10000,y:0},{width:1280,height:720});assert.ok(Math.abs(resized.width*12.8/(resized.height*7.2)-4)<1e-9);assert.ok(resized.x+resized.width<=100.01);
});

test('global dialogue style overrides old per-scene styles across branches, future turns, package restore and HTML export',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ui-global-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();let p=await createProject(store,{title:'全局样式',premise:'测试',characters:[]});const sid=p.sessions[0].id;
 const turn=()=>({revision:p.revision,sessionId:sid,scene:{title:'镜头',location:'海边',lines:[{speaker:'narrator',text:'第一句'},{speaker:'narrator',text:'第二句'}],choices:['继续','离开'],stateDelta:{},media:{}}});p=await addManualTurn(store,p.id,turn());
 p=await composeStage(store,p.id,{revision:p.revision,sessionId:sid,turnId:p.sessions[0].frames[0].id,composition:{background:null,bgm:null,sfx:null,bgmVolume:.4,sfxVolume:.7,actors:[],dialogueOpacity:.8,typography:{color:'#111111'}}},[]);p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:0,name:'分支'});const style={dialogueOpacity:.3,backgroundColor:'#aabbcc',uiScale:1.25,controls:{x:8,y:92,width:80,fontColor:'#112233'},typography:{color:'#abcdef',speakerColor:'#123456'}};
 p=await configureDialogueStyle(store,p.id,{revision:p.revision,style});const saved=p.dialogueStyle;await assert.rejects(configureDialogueStyle(store,p.id,{revision:p.revision-1,style}),/已更新/);await assert.rejects(configureDialogueStyle(store,p.id,{revision:p.revision,style:{...style,dialogueOpacity:2}}));
 p=await addManualTurn(store,p.id,turn());for(const s of p.sessions)for(let i=0;i<s.frames.length;i++){const active=resolveStage(s.frames,i,0,p.dialogueStyle);assert.equal(active.dialogueOpacity,.3);assert.equal(active.typography.color,'#abcdef');assert.equal(active.uiScale,1.25);assert.deepEqual(active.controls,style.controls);}
 p=await configureUITemplates(store,p.id,{revision:p.revision,templates:{component:'只画 {{component}}'}});const raw=await store.get('projects',p.id);assert.equal(raw.uiEvents.at(-2).type,'dialogue.style.configured');const bytes=await exportProjectPackage(store,raw),other=new Store(join(root,'other'));await other.init();const prepared=await inspectProjectPackage(other,bytes);await installPackageResources(other,prepared);const restored=await restoreProject(other,prepared.project,{extras:prepared.extras});assert.deepEqual(restored.dialogueStyle,saved);assert.equal(restored.uiPromptTemplates.component,'只画 {{component}}');const html=await exportHtml(store,raw,sid);const data=JSON.parse(html.match(/id="story-data">([\s\S]*?)<\/script>/)[1]);assert.deepEqual(data.dialogueStyle,saved);
});

test('UI generation API records exact custom prompts, creates separate tasks and never slices single components as the old atlas',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ui-generate-')),submitted=[];let opaque=false;
 const remote=createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');if(req.url==='/upload/image'){for await(const c of req){}res.end('{"name":"guide.png"}');}else if(req.url==='/prompt'){let raw='';for await(const c of req)raw+=c;submitted.push(JSON.parse(raw));res.end(JSON.stringify({prompt_id:'g'+submitted.length}));}else if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1);res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'9':{images:[{filename:'ui.png',type:'output'}]}}}}));}else if(req.url.startsWith('/view?')){res.setHeader('Content-Type','image/png');res.end(encodeRgbaPng({width:2,height:1,pixels:Buffer.from([0,0,0,opaque?255:0,80,100,80,255])}));}else{res.writeHead(404);res.end('{}');}});await new Promise(r=>remote.listen(0,'127.0.0.1',r));const app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(async()=>{app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+app.server.address().port+'/api',boot=await(await fetch(base+'/bootstrap')).json(),headers={'Content-Type':'application/json','X-Studio-Token':boot.token};assert.equal(boot.capabilities.uiAuthoring,true);
 await fetch(base+'/settings',{method:'PUT',headers,body:JSON.stringify({comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,autoGenerate:false}})});const p=await createProject(app.store,{title:'模板测试',premise:'测试',characters:[]});
 const submit=async input=>{const response=await fetch(base+'/projects/'+p.id+'/ui-media',{method:'POST',headers,body:JSON.stringify(input)}),result=await response.json();assert.equal(response.status,202,JSON.stringify(result));const jobs=result.jobs.map(j=>app.queue.jobs.get(j.id));for(let i=0;i<400&&jobs.some(j=>!['ready','failed'].includes(j.status));i++)await delay(10);return jobs;};
 const jobs=await submit({mode:'unified',screen:'title',templates:{unified:'CUSTOM {{screen}} {{brief}}'},brief:'gold',width:512,height:256});assert.equal(jobs.length,2);for(const j of jobs){assert.equal(j.status,'ready',j.error);assert.equal(j.enhancePrompt,false);assert.equal(j.uiParts,undefined);assert.ok(j.uiGeneration.template.includes('CUSTOM'));assert.ok(!j.params.prompt.includes('1024x1024'));}assert.deepEqual(submitted.map(s=>s.prompt['5'].inputs.prompt),['CUSTOM 开始界面 gold','CUSTOM 游戏内界面 gold']);
 const [component]=await submit({mode:'component',screen:'ingame',component:'buttonSkin',templates:{component:'ONLY {{component}}'},width:512,height:256});assert.equal(component.status,'ready',component.error);assert.equal(component.uiSlot,'buttonSkin');assert.equal(component.params.prompt,'ONLY 按钮');assert.equal(component.uiParts,undefined);
 const execute=createStudioTools({store:app.store,queue:app.queue,getSettings:()=>({}),projectId:p.id,scope:'project',role:'admin'});
 const result=await execute('game_media',{revision:(await app.store.get('projects',p.id)).revision,kind:'ui',target:'library',uiComponent:'hoverSkin',uiScreen:'title',workflowId:'builtin-qwen-image21-ui',prompt:'One illuminated gold button, transparent surroundings',reference:component.asset.filename,width:512,height:256,enhancePrompt:false});
 const assistantJob=app.queue.jobs.get(result.id);for(let i=0;i<400&&!['ready','failed'].includes(assistantJob.status);i++)await delay(10);
 assert.equal(assistantJob.status,'ready',assistantJob.error);assert.equal(assistantJob.uiSlot,'hoverSkin');assert.equal(assistantJob.uiParts,undefined);assert.equal(assistantJob.params.prompt,'One illuminated gold button, transparent surroundings');assert.equal(assistantJob.target,'library');
 assert(!assistantJob.params.prompt.includes('1024x1024'));assert.equal(assistantJob.uiGeneration.component,'hoverSkin');
 await assert.rejects(execute('game_media',{revision:(await app.store.get('projects',p.id)).revision,kind:'background',target:'library',uiComponent:'buttonSkin',workflowId:'builtin-qwen-image21-ui',prompt:'bad'}),/UI 组件/);
 opaque=true;const [failed]=await submit({mode:'module',screen:'title',templates:{module:'opaque test'},width:512,height:256});assert.equal(failed.status,'failed');assert.match(failed.error,/透明 PNG/);
});

test('global control styles reject invalid settings and legacy styles remain valid',()=>{
 const base={dialogueOpacity:.5,typography:{}};assert.equal(validateDialogueStyle(base).uiScale,undefined);
 for(const bad of [{uiScale:0},{uiScale:Infinity},{uiScale:2.1},{controls:[]},{controls:{x:-1}},{controls:{y:101}},{controls:{width:0}},{controls:{fontColor:'url(secret)'}}])assert.throws(()=>validateDialogueStyle({...base,...bad}));
 assert.deepEqual(validateDialogueStyle({...base,controls:{x:0,y:0,width:100,fontColor:'#ABCDEF',unused:'ignore'}}).controls,{x:0,y:0,width:100,fontColor:'#ABCDEF'});
});
