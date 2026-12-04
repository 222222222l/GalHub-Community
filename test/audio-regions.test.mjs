import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,saveAudioRegion,editTurn,forkSession,restoreProject} from '../server/engine.mjs';
import {resolveStage} from '../web/staging.mjs';
import {createAudioLayers} from '../web/audio-layers.mjs';
import {hash} from '../server/util.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {exportHtml} from '../server/export.mjs';
import {assetLibrary} from '../server/assets.mjs';

test('bounded nested music and independent effects persist across snapshots and packages, and reject stale/discontinuous ranges',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'audio-regions-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();
 let p=await createProject(store,{title:'嵌套声音',premise:'测试范围',characters:[]});const sid=p.sessions[0].id;
 for(let scene=0;scene<2;scene++)p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'段落 '+scene,location:'站台',lines:[0,1,2].map(i=>({speaker:'narrator',text:'段落 '+scene+' 第 '+i+' 句'})),choices:['继续','离开'],stateDelta:{},media:{}}});
 const targets=p.sessions[0].frames.flatMap(f=>f.scene.lines.map((l,lineIndex)=>({turnId:f.id,lineIndex,lineText:l.text,speaker:l.speaker})));
 const catalog=[];for(const [kind,name] of [['bgm','外层'],['bgm','内层'],['sfx','脚步'],['sfx','开门']]){const bytes=Buffer.from('transport-fixture-'+name),digest=hash(bytes),asset={filename:digest+'.wav',hash:digest,mime:'audio/wav',url:'/assets/'+digest+'.wav',bytes:bytes.length};await writeFile(join(dir,'assets',asset.filename),bytes);catalog.push({id:kind+':'+asset.filename,kind,title:name,asset});}
 const save=async(item,range,extra={})=>{p=await saveAudioRegion(store,p.id,{revision:p.revision,sessionId:sid,kind:item.kind,assetId:item.id,targets:range,volume:.35,...extra},catalog);return p.sessions[0].frames.flatMap(f=>f.audioRegions||[]).at(-1);};
 const outer=await save(catalog[0],targets.slice(0,5)),inner=await save(catalog[1],targets.slice(1,3)),effectA=await save(catalog[2],targets.slice(1,3)),effectB=await save(catalog[3],targets.slice(1,2));
 let frames=p.sessions[0].frames;assert.equal(resolveStage(frames,0,0).bgm.filename,catalog[0].asset.filename);assert.equal(resolveStage(frames,0,1).bgm.filename,catalog[1].asset.filename);assert.equal(resolveStage(frames,1,0).bgm.filename,catalog[0].asset.filename);assert.equal(resolveStage(frames,1,2).bgm,null);assert.equal(resolveStage(frames,0,1).audioEffects.length,2);assert.equal(resolveStage(frames,0,2).audioEffects.length,1);assert.equal(resolveStage(frames,0,1).bgmVolume,.35);
 await assert.rejects(save(catalog[0],[targets[0],targets[2]]),/不连续/);await assert.rejects(save(catalog[0],[{...targets[0],lineText:'过期原文'}]),/已变更/);
 p=await saveAudioRegion(store,p.id,{revision:p.revision,sessionId:sid,id:effectB.id,remove:true},catalog);assert.equal(resolveStage(p.sessions[0].frames,0,1).audioEffects.length,1);assert.equal(resolveStage(p.sessions[0].frames,0,1).audioEffects[0].id,effectA.id);
 p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:0,name:'范围截断分支'});assert.equal(p.sessions[1].frames[0].audioRegions.find(r=>r.id===outer.id).targets.length,3);assert.equal(p.sessions[0].frames[0].audioRegions.find(r=>r.id===outer.id).targets.length,5);
 const raw=await store.get('projects',p.id),packed=await exportProjectPackage(store,raw),other=new Store(join(dir,'other'));await other.init();const prepared=await inspectProjectPackage(other,packed);await installPackageResources(other,prepared);const restored=await restoreProject(other,prepared.project,{extras:prepared.extras});assert.equal(resolveStage(restored.sessions[0].frames,0,1).bgm.filename,catalog[1].asset.filename);
 const html=await exportHtml(store,raw,sid);assert.ok(html.includes('createAudioLayers'));assert.ok(html.includes('data:audio/wav;base64,'));assert.ok((await assetLibrary(store)).items.some(a=>a.references.some(r=>r.regionId===outer.id)));
 const linePatch=frames[0].scene.lines.map((l,i)=>i===1?{...l,text:'已修改'}:l);p=await editTurn(store,p.id,{revision:p.revision,sessionId:sid,turnId:frames[0].id,patch:{lines:linePatch}});assert.equal(p.sessions[0].frames.flatMap(f=>f.audioRegions||[]).length,0,'interior edits invalidate full covering regions');assert.ok(p.sessions[1].frames[0].audioRegions.some(r=>r.id===inner.id),'other branches retain snapshots');
});

test('same-paragraph effects have separate channels, do not replay on redraw, and stop independently at scope boundaries',()=>{
 const audios=[];const player=createAudioLayers(()=>{const a={count:0,paused:true,play(){this.count++;this.paused=false;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){delete this.src;}};audios.push(a);return a;});
 const a={id:'steps',src:'same.wav',volume:.4,loop:false},b={id:'door',src:'same.wav',volume:.7,loop:false};
 player.sync([a,b],true,'branch1');assert.equal(audios.length,2);player.sync([a,b],true,'branch1');assert.deepEqual(audios.map(a=>a.count),[1,1]);player.sync([a],true,'branch1');assert.equal(audios[1].paused,true);assert.equal(audios[0].paused,false);player.sync([a],true,'branch2');assert.equal(audios[0].paused,true);assert.equal(audios.length,3);player.sync([],false);assert.equal(audios[2].paused,true);
});
