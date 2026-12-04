import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,access} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Store} from '../server/store.mjs';import {createProject,addManualTurn,manageStory,forkSession,projectState,removeProjectAsset,appendEvent,validateDialogueStyle,EXAMPLE} from '../server/engine.mjs';
import {assetLibrary} from '../server/assets.mjs';import {exportHtml} from '../server/export.mjs';import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';import {hash} from '../server/util.mjs';
import {previousActorMatch,snapActorPosition,transformDialoguePanel,dialogueStyle} from '../web/staging.mjs';
const scene=n=>({title:'镜头 '+n,location:'车站',lines:[{speaker:'mio',text:'对白 '+n}],choices:['留下','离开'],stateDelta:{chapter:n},media:{}});
async function setup(t){const dir=await mkdtemp(join(tmpdir(),'gal-editing-')),store=new Store(dir);await store.init();t.after(()=>rm(dir,{recursive:true,force:true}));let p=await createProject(store,EXAMPLE);const sid=p.sessions[0].id;for(let n=1;n<=3;n++)p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:scene(n)});return {store,p,sid,dir};}
test('rollback restores state, continues from selected point, restores old history and isolates branches',async t=>{
 let {store,p,sid}=await setup(t);const original=structuredClone(p.sessions[0].frames),first=original[0].id;
 p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:1,name:'另一支'});const child=p.sessions[1].id;
 p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'rollback',turnId:first});assert.equal(p.sessions[0].frames.length,1);assert.equal(p.sessions[0].state.chapter,1);assert.equal(p.sessions[1].frames.length,2);const checkpoint=p.sessions[0].checkpoints[0].id;
 await assert.rejects(manageStory(store,p.id,{revision:0,sessionId:sid,operation:'rollback',turnId:null}),/刷新/);
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:scene(9)});assert.equal(p.sessions[0].frames[1].scene.title,'镜头 9');
 p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'restore',checkpointId:checkpoint});assert.deepEqual(p.sessions[0].frames.map(f=>f.id),original.map(f=>f.id));assert.equal(p.sessions[0].state.chapter,3);
 p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'delete-turn',turnId:original[1].id});assert.equal(p.sessions[0].frames.length,2);assert.equal(p.sessions[0].state.chapter,3);
 p=await manageStory(store,p.id,{revision:p.revision,sessionId:child,operation:'archive'});assert.equal(p.sessions.length,1);assert.equal(p.archivedSessions.length,1);
 await assert.rejects(manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'archive'}),/至少保留/);
 p=await manageStory(store,p.id,{revision:p.revision,sessionId:child,operation:'restore-branch'});assert.equal(p.sessions.length,2);
 const raw=await store.get('projects',p.id);assert.ok(raw.projectEvents.some(e=>e.type==='story.rollback'));const pack=await exportProjectPackage(store,raw);assert.ok((await inspectProjectPackage(store,pack)).project.sessions[0].checkpoints.length);
});
test('asset removal hides current and historical references without deleting shared files, survives story restore and package import',async t=>{
 let {store,p,sid,dir}=await setup(t);const bytes=Buffer.from('image fixture'),filename=hash(bytes)+'.png',asset={filename,mime:'image/png',url:'/assets/'+filename,bytes:bytes.length};await writeFile(join(dir,'assets',filename),bytes);
 let raw=await store.get('projects',p.id);raw.characters[0].portrait=asset;raw.libraryAssets=[{id:'library-pic',kind:'portrait',name:'澪',scope:'common',chapterId:null,asset}];appendEvent(raw.sessions[0],'asset.attached',{turnId:p.sessions[0].frames[0].id,kind:'portrait',asset});await store.put('projects',raw);
 const other=await createProject(store,{...EXAMPLE,title:'另一个作品'});const second=await store.get('projects',other.id);second.characters[0].portrait=asset;await store.put('projects',second);
 p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'rollback',turnId:p.sessions[0].frames[0].id});
 p=await removeProjectAsset(store,p.id,{revision:p.revision,assetId:'portrait:'+filename},(await assetLibrary(store)).items.map(a=>({...a,title:'长标题'.repeat(90)})));assert.equal(p.removedAssets[0].title.length,120);assert.equal(p.characters[0].portrait,undefined);assert.equal(p.sessions[0].frames[0].assets.portrait,undefined);await access(join(dir,'assets',filename));
 const refs=(await assetLibrary(store)).items.find(a=>a.asset.filename===filename).references;assert.ok(refs.every(r=>r.projectId===other.id));
 p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'restore',checkpointId:p.sessions[0].checkpoints[0].id});assert.equal(p.sessions[0].frames[0].assets.portrait,undefined);
 raw=await store.get('projects',p.id);const html=await exportHtml(store,raw,sid),data=JSON.parse(html.match(/id="story-data">(.*?)<\/script>/s)[1]);assert.equal(data.assets[filename],undefined);
 const prepared=await inspectProjectPackage(store,await exportProjectPackage(store,raw));assert.equal(prepared.project.removedAssets[0].filename,filename);assert.equal(projectState(prepared.project.sessions[0]).frames[0].assets.portrait,undefined);
 p=await removeProjectAsset(store,p.id,{revision:p.revision,restore:true,filename},[]);assert.equal(p.removedAssets.length,0);assert.ok((await assetLibrary(store)).items.find(a=>a.asset.filename===filename).references.some(r=>r.projectId===p.id));
});
test('batch removal is one atomic revision, deduplicates files, protects foreign and WebGAL assets',async t=>{
 let {store,p,dir}=await setup(t);const other=await createProject(store,{...EXAMPLE,title:'共享作品'});
 const assets=['one','two'].map(name=>({filename:hash(name)+'.wav',mime:'audio/wav',url:'/assets/'+hash(name)+'.wav',bytes:3}));
 for(const a of assets)await writeFile(join(dir,'assets',a.filename),'wav');
 const raw=await store.get('projects',p.id);raw.libraryAssets=assets.map((asset,i)=>({id:'lib'+i,name:'音频'+i,kind:'voice',asset,scope:'common',chapterId:null}));await store.put('projects',raw);
 const second=await store.get('projects',other.id);second.libraryAssets=[structuredClone(raw.libraryAssets[0])];await store.put('projects',second);
 const catalog=(await assetLibrary(store)).items,ids=assets.map(a=>'voice:'+a.filename),before=await store.get('projects',p.id);
 await assert.rejects(removeProjectAsset(store,p.id,{revision:p.revision,assetIds:[ids[0],'foreign']},catalog),/不属于/);
 assert.deepEqual(await store.get('projects',p.id),before);
 const protectedProject=structuredClone(before);protectedProject.webgal={resources:[{asset:assets[1]}]};await store.put('projects',protectedProject);
 await assert.rejects(removeProjectAsset(store,p.id,{revision:p.revision,assetIds:ids},catalog),/WebGAL/);assert.deepEqual(await store.get('projects',p.id),protectedProject);
 await store.put('projects',before);
 p=await removeProjectAsset(store,p.id,{revision:p.revision,assetIds:[...ids,ids[0]]},catalog);
 assert.equal(p.revision,before.revision+1);assert.equal(p.removedAssets.length,2);assert.equal(p.libraryAssets.length,0);
 assert.deepEqual(await store.get('projects',other.id),second);for(const a of assets)await access(join(dir,'assets',a.filename));
 await assert.rejects(removeProjectAsset(store,p.id,{revision:before.revision,assetIds:ids},catalog),/修订|冲突|已更新/);
});

test('UI preset and dialogue style save atomically with revision protection',async t=>{
 const {configureGameUI}=await import('../server/engine.mjs'),{makeGalgameUIDesignPreset,makeGalgameUIDialogueStyle}=await import('../web/ui-design-presets.mjs');
 let {store,p}=await setup(t);const config={...p.gameUI,...makeGalgameUIDesignPreset('sugar-ribbon','甜系测试')},dialogueStyle=makeGalgameUIDialogueStyle('sugar-ribbon'),before=await store.get('projects',p.id);
 await assert.rejects(configureGameUI(store,p.id,{revision:p.revision,config,dialogueStyle:{...dialogueStyle,backgroundColor:'invalid'}},[]));assert.deepEqual(await store.get('projects',p.id),before);
 p=await configureGameUI(store,p.id,{revision:p.revision,config,dialogueStyle},[]);assert.equal(p.revision,before.revision+1);assert.equal(p.dialogueStyle.backgroundColor,dialogueStyle.backgroundColor);assert.equal(p.gameUI.designPresetId,'sugar-ribbon');
 const after=await store.get('projects',p.id);assert.deepEqual(after.uiEvents.slice(-2).map(e=>e.type),['ui.configured','dialogue.style.configured']);
 await assert.rejects(configureGameUI(store,p.id,{revision:before.revision,config,dialogueStyle},[]),/已更新/);assert.deepEqual(await store.get('projects',p.id),after);
});

test('dialogue geometry/color validation, resize bounds and actor snapping preserve unrelated transforms',()=>{
 const panel={x:4,y:65,width:92,height:30},style=validateDialogueStyle({dialogueOpacity:.6,backgroundColor:'#123456',panel});assert.deepEqual(style.panel,panel);assert.match(dialogueStyle(.6,style.backgroundColor,panel),/rgba\(18,52,86,0.6\)/);assert.match(dialogueStyle(.6,style.backgroundColor,panel),/width:92%/);
 for(const value of [{...style,backgroundColor:'red'},{...style,panel:{...panel,width:100}},{...style,panel:{...panel,height:NaN}}])assert.throws(()=>validateDialogueStyle(value));
 const rect={width:1000,height:500};assert.deepEqual(transformDialoguePanel(panel,'move',{x:0,y:0},{x:-999,y:999},rect),{x:0,y:70,width:92,height:30});assert.deepEqual(transformDialoguePanel(panel,'resize',{x:0,y:0},{x:-999,y:-999},rect),{x:4,y:65,width:20,height:10});
 const old={characterId:'mio',asset:{filename:'old.png'},x:25,y:2,scale:1.2},current={characterId:'mio',asset:{filename:'new.png'},x:25.8,y:6,scale:.7};assert.equal(previousActorMatch(current,[old]),old);const snapped=snapActorPosition(current,old,rect);assert.deepEqual(snapped.axes,['x']);assert.equal(snapped.actor.x,25);assert.equal(snapped.actor.y,6);assert.equal(snapped.actor.scale,.7);assert.equal(current.x,25.8);
 assert.equal(previousActorMatch({asset:{filename:'absent'}},[old]),null);assert.equal(previousActorMatch(current,[old,{...old}]),null);
});
test('removing UI skins clears legacy and screen references; archived Live2D restores without touching PSD',async t=>{
 const {archiveLive2DModel}=await import('../server/engine.mjs'),{dynamicModelForActor}=await import('../web/staging.mjs');let {store,p,sid,dir}=await setup(t);
 const bytes=Buffer.from('skin fixture'),filename=hash(bytes)+'.png',asset={filename,mime:'image/png',url:'/assets/'+filename,bytes:bytes.length};await writeFile(join(dir,'assets',filename),bytes);
 const raw=await store.get('projects',p.id);raw.gameUI=p.gameUI;for(const key of ['buttonSkin','hoverSkin','panelSkin','dialogueSkin'])raw.gameUI.theme[key]=asset;raw.gameUI.startButtons=[{id:'new',label:'开始',visible:true,asset}];
 raw.live2dModels=[{id:'model',runtime:'anime25d',staticAsset:asset,sourceAsset:{filename:'f'.repeat(64)+'.psd'}}];await store.put('projects',raw);
 p=await archiveLive2DModel(store,p.id,{revision:p.revision,id:'model'});assert.equal(dynamicModelForActor(p.live2dModels,{asset}),null);p=await archiveLive2DModel(store,p.id,{revision:p.revision,id:'model',restore:true});assert.equal(dynamicModelForActor(p.live2dModels,{asset}).id,'model');
 p=await removeProjectAsset(store,p.id,{revision:p.revision,assetId:'ui:'+filename},(await assetLibrary(store)).items);
 for(const key of ['buttonSkin','hoverSkin','panelSkin','dialogueSkin'])assert.equal(p.gameUI.theme[key],null);assert.equal(p.gameUI.startButtons[0].asset,null);assert.equal(p.live2dModels[0].staticAsset,null);await access(join(dir,'assets',filename));
});
