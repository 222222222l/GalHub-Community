import {uiText} from '../web/ui-text.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaveCoordinator} from '../web/persistence.mjs';
import {voicePlaybackVolume} from '../web/staging.mjs';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,bindDialogueVoice,saveVoiceVolume,editTurn,forkSession,restoreProject} from '../server/engine.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {exportHtml} from '../server/export.mjs';import {hash} from '../server/util.mjs';

test('one-click save sequences revisions, isolates projects and retains failed or newer drafts',async()=>{
 let pid='a',revision=1,release;const order=[],manager=createSaveCoordinator({projectId:()=>pid});
 for(const key of ['first','second','other']){let dirty=true;manager.track({key,projectId:key==='other'?'b':'a',read:()=>key,dirty:()=>dirty,async save(){order.push([key,revision]);if(key==='second'&&revision===2)throw Error('冲突');revision++;dirty=false;}});}
 await assert.rejects(manager.run(),/second|冲突/);assert.deepEqual(order,[['first',1],['second',2]]);assert.equal(manager.pending().length,1);assert.equal(manager.peek('second'),'second');revision=3;await manager.run();assert.equal(manager.pending().length,0);pid='b';assert.equal(manager.pending().length,1);pid='a';
 let draft='old',saved='base',writes=0;manager.track({key:'new',projectId:'a',label:'文字',read:()=>draft,dirty:()=>saved!==draft,async save(){const snapshot=draft;writes++;await new Promise(r=>release=r);saved=snapshot;}});
 const first=manager.run(),second=manager.run();draft='new';release();await Promise.all([first,second]);assert.equal(writes,1);assert.equal(manager.peek('new'),'new');assert.equal(manager.busy(),false);
});

test('save-all awaits project drafts without triggering or being intercepted by an import dialog',async()=>{
 const source=await readFile(new URL('../web/app.mjs',import.meta.url),'utf8'),body=source.replace(/\r\n/g,'\n').match(/async function saveEverything\([\s\S]*?\n}\n(?=\nfunction mountStudioAssistant)/)?.[0];assert(body);
 for(const id of ['script-apply','wf-save']){
  let release,started=false,dirty=true,clicked=0;const waiting=new Promise(r=>release=r),saved=[];
  const state={project:{id:'project-a'}},saves=createSaveCoordinator({projectId:()=>state.project.id});
  const globals={uiText,S:state,saves,savingAll:false,$:key=>key==='modal'?{open:true}:key===id?{click(){clicked++;}}:key==='quicksave-button'?{dataset:{unsaved:dirty?'true':'false'}}:null,
   scriptDrafts:()=>[],assetStudio:{pendingDrafts:()=>[],saveAll:async()=>{}},uiEditor:{isDirty:()=>false,pendingImageDrafts:()=>dirty?[{key:'inactive-image'}]:[],async saveImages(){started=true;await waiting;saved.push('inactive-image');dirty=false;}},dialogueStyleStudio:null,live2dStudio:{isDirty:()=>false},renderSaveStatus(){},render(){},toast(){}};
  const saveAll=runInNewContext('('+body+')',globals),request=saveAll({throwOnError:true});
  let finished=false;request.then(()=>finished=true);await Promise.resolve();assert.equal(clicked,0,id+' must remain an explicit import');assert.equal(started,true);assert.equal(finished,false);
  release();await request;assert.deepEqual(saved,['inactive-image']);assert.equal(dirty,false);assert.equal(globals.savingAll,false);
 }
});

test('voice volume belongs to a line, survives branch/package/export and rejects stale bindings',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-line-volume-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();let p=await createProject(store,{title:'逐句音量',premise:'验证',characters:[]}),sid=p.sessions[0].id;
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'相同音频',location:'sea',lines:[{speaker:'narrator',text:'第一句'},{speaker:'narrator',text:'第二句'}],choices:['继续','离开'],stateDelta:{},media:{}}});
 const turnId=p.sessions[0].frames[0].id,bytes=Buffer.from('wav fixture'),filename=hash(bytes)+'.wav',asset={filename,mime:'audio/wav',url:'/assets/'+filename};await writeFile(join(dir,'assets',filename),bytes);const catalog=[{id:'voice',kind:'voice',asset}],lines=p.sessions[0].frames[0].scene.lines;
 for(let lineIndex=0;lineIndex<2;lineIndex++)p=await bindDialogueVoice(store,p.id,{revision:p.revision,sessionId:sid,turnId,lineIndex,assetId:'voice'},catalog);
 const request={sessionId:sid,turnId,lineIndex:0,filename,sourceLine:lines[0]};p=await saveVoiceVolume(store,p.id,{revision:p.revision,...request,volume:.23});
 assert.equal(p.sessions[0].frames[0].voices[0].volume,.23);assert.equal(p.sessions[0].frames[0].voices[1].volume,undefined);assert.equal(voicePlaybackVolume(p.sessions[0].frames[0].voices[0],{[filename]:.8}),.23);assert.equal(voicePlaybackVolume(p.sessions[0].frames[0].voices[1],{[filename]:.8}),.8);
 p=await saveVoiceVolume(store,p.id,{revision:p.revision,...request,lineIndex:1,sourceLine:lines[1],volume:0});assert.equal(voicePlaybackVolume(p.sessions[0].frames[0].voices[1]),0);
 await assert.rejects(saveVoiceVolume(store,p.id,{revision:p.revision,...request,filename:'a'.repeat(64)+'.wav',volume:.2}),/配音已变更/);for(const volume of [-1,2,NaN,'0.2'])await assert.rejects(saveVoiceVolume(store,p.id,{revision:p.revision,...request,volume}),/音量/);
 p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:0,name:'分支'});assert.equal(p.sessions[1].frames[0].voices[0].volume,.23);
 const raw=await store.get('projects',p.id),packed=await exportProjectPackage(store,raw),other=new Store(join(dir,'other'));await other.init();const prepared=await inspectProjectPackage(other,packed);await installPackageResources(other,prepared);const restored=await restoreProject(other,prepared.project,{extras:prepared.extras});assert.equal(restored.sessions[0].frames[0].voices[0].volume,.23);
 const html=await exportHtml(store,raw,sid);assert.ok(html.includes('function voicePlaybackVolume'));assert.ok(html.includes('"volume":0.23'));
 p=await editTurn(store,p.id,{revision:p.revision,sessionId:sid,turnId,patch:{lines:[{speaker:'narrator',text:'已修改'},lines[1]]}});await assert.rejects(saveVoiceVolume(store,p.id,{revision:p.revision,...request,volume:.5}),/对白已修改/);
});
