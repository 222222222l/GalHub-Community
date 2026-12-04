import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,batchStory,updateAssetMetadata,viewProject,restoreProject,bindDialogueVoice,restructureShots} from '../server/engine.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {hash} from '../server/util.mjs';
import {resolveStage} from '../web/staging.mjs';
import {createAudioLayers} from '../web/audio-layers.mjs';
import {buildStoryGraph,nodesInMarquee} from '../web/story-graph.mjs';
import {voiceBindings,filterVoiceAssets} from '../web/voice-catalog.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';

async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'gal-batch-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);await store.init();let p=await createProject(store,{title:'批量验收',premise:'雨夜',characters:[{id:'a',name:'小雨',description:'',appearance:'',color:'#123456'}]});const sid=p.sessions[0].id;
 for(let i=0;i<3;i++)p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'镜头'+i,location:'车站',lines:[{speaker:'a',text:'台词'+i},{speaker:'narrator',text:'旁白'+i}],choices:[],continuation:true,stateDelta:{},media:{}}});
 const assets=[];for(const kind of ['bgm','sfx','voice','background']){const bytes=Buffer.from('fixture-'+kind),digest=hash(bytes),asset={filename:digest+(kind==='background'?'.png':'.wav'),mime:kind==='background'?'image/png':'audio/wav',hash:digest,bytes:bytes.length};await writeFile(join(root,'assets',asset.filename),bytes);assets.push({kind,asset});}
 const updated=await store.transaction(p.id,p.revision,q=>{for(const a of assets)registerLibraryAsset(q,a.kind,a.asset,{name:a.kind});});p=viewProject(updated.project);
 return {store,root,p,sid,targets:p.sessions[0].frames.map(f=>({sessionId:sid,turnId:f.id})),catalog:(await assetLibrary(store)).items};
}
test('batch audio shares continuous channels, leaves gaps untouched and atomically rejects invalid effects',async t=>{
 const f=await fixture(t),bgm=f.catalog.find(a=>a.kind==='bgm'),rain=f.catalog.find(a=>a.kind==='sfx');
 let p=await batchStory(f.store,f.p.id,{revision:f.p.revision,targets:f.targets,operation:'properties',properties:[{type:'audio',kind:'bgm',assetId:bgm.id},{type:'audio',kind:'sfx',assetId:rain.id,loop:true},{type:'effect',effect:{type:'dissolve',duration:.6}}]},f.catalog);
 const frames=p.sessions[0].frames;assert.equal(frames.flatMap(f=>f.audioRegions||[]).length,2);assert(frames.every(f=>f.effects[0].type==='dissolve'));const first=resolveStage(frames,0,0),next=resolveStage(frames,1,0);assert.equal(first.bgm.filename,bgm.asset.filename);assert.equal(next.audioEffects[0].id,first.audioEffects[0].id);assert.equal(next.audioEffects[0].loop,true);
 const audios=[],player=createAudioLayers(()=>{const a={calls:0,play(){this.calls++;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){}};audios.push(a);return a;});const layer=s=>s.audioEffects.map(a=>({...a,src:a.asset.url||a.asset.filename}));player.sync(layer(first),true,f.sid);player.sync(layer(next),true,f.sid);assert.equal(audios.length,1);assert.equal(audios[0].calls,1);player.sync(layer(next).map(a=>({...a,loop:false})),true,f.sid);assert.equal(audios[0].loop,false);assert.equal(audios[0].calls,1);player.sync([],true,f.sid);assert(audios[0].paused);
 p=await batchStory(f.store,p.id,{revision:p.revision,targets:f.targets,operation:'properties',properties:[{type:'audio',kind:'sfx',assetId:rain.id,loop:true,volume:.3}]},f.catalog);assert.equal(p.sessions[0].frames.flatMap(f=>f.audioRegions||[]).length,2);
 const before=await f.store.get('projects',p.id);await assert.rejects(batchStory(f.store,p.id,{revision:p.revision,targets:f.targets,operation:'properties',properties:[{type:'audio',kind:'sfx',assetId:rain.id},{type:'effect',effect:{type:'shake',actorId:'missing'}}]},f.catalog),/动画目标/);assert.deepEqual(await f.store.get('projects',p.id),before);
 p=await batchStory(f.store,p.id,{revision:p.revision,targets:[f.targets[0],f.targets[2]],operation:'properties',properties:[{type:'audio',kind:'sfx',assetId:rain.id,loop:true}]},f.catalog);assert.equal(p.sessions[0].frames.flatMap(f=>f.audioRegions||[]).length,4);assert.equal(resolveStage(p.sessions[0].frames,1,0).audioEffects.length,1);
});
test('shot groups compact graph without losing frames, export intact and unpack exactly',async t=>{
 const f=await fixture(t),original=structuredClone(f.p.sessions[0].frames);let p=await batchStory(f.store,f.p.id,{revision:f.p.revision,targets:f.targets.slice(0,2),operation:'group',name:'雨夜片段'});
 assert.deepEqual(p.sessions[0].frames,original);let graph=buildStoryGraph(p);assert.equal(graph.nodes.filter(n=>n.groupId).length,1);assert.equal(graph.nodes.filter(n=>!n.root).length,2);assert(graph.aliases[f.sid+'/'+original[1].id].includes('/group-'));
 const raw=await f.store.get('projects',p.id),packed=await exportProjectPackage(f.store,raw),prepared=await inspectProjectPackage(f.store,packed);assert.deepEqual(prepared.project.sessions[0].shotGroups,raw.sessions[0].shotGroups);
 p=await batchStory(f.store,p.id,{revision:p.revision,targets:f.targets.slice(0,2),operation:'ungroup'});assert.deepEqual(p.sessions[0].frames,original);assert.equal(buildStoryGraph(p).nodes.filter(n=>!n.root).length,3);
 await assert.rejects(batchStory(f.store,p.id,{revision:p.revision,targets:[f.targets[0],f.targets[2]],operation:'group'}),/连续/);
 p=await batchStory(f.store,p.id,{revision:p.revision,targets:f.targets.slice(0,2),operation:'group'});p=(await restructureShots(f.store,p.id,{revision:p.revision,sessionId:f.sid,turnId:original[0].id,operation:'split',lineIndex:0})).project;assert.equal(p.sessions[0].shotGroups[0].turnIds.length,3);
});
test('asset classification is project scoped, survives old references and batch failures are atomic',async t=>{
 const f=await fixture(t),rain=f.catalog.find(a=>a.kind==='sfx'),image=f.catalog.find(a=>a.kind==='background');let other=await createProject(f.store,{title:'另一部作品',premise:'test',characters:[]});await f.store.transaction(other.id,other.revision,p=>registerLibraryAsset(p,'sfx',rain.asset,{name:'另一场雨'}));
 let p=await updateAssetMetadata(f.store,f.p.id,{revision:f.p.revision,assetId:rain.id,kind:'bgm',name:'雨声',volume:.5},f.catalog);let catalog=(await assetLibrary(f.store)).items;assert(!catalog.some(a=>a.kind==='sfx'&&a.references.some(r=>r.projectId===p.id)));assert(catalog.some(a=>a.kind==='sfx'&&a.references.some(r=>r.projectId===other.id)));assert.equal(p.audioVolumes[rain.asset.filename],.5);
 const before=await f.store.get('projects',p.id);await assert.rejects(updateAssetMetadata(f.store,p.id,{revision:p.revision,assetIds:['bgm:'+rain.asset.filename,image.id],kind:'voice'},catalog),/同一媒体/);assert.deepEqual(await f.store.get('projects',p.id),before);
 await assert.rejects(updateAssetMetadata(f.store,p.id,{revision:p.revision,assetId:'sfx:'+rain.asset.filename,kind:'voice'},catalog),/不属于/);
 const prepared=await inspectProjectPackage(f.store,await exportProjectPackage(f.store,before));assert.deepEqual(prepared.project.assetKinds,p.assetKinds);
});
test('voice filters use current character and shot bindings and assistant shares batch transactions',async t=>{
 const f=await fixture(t),voice=f.catalog.find(a=>a.kind==='voice'),frame=f.p.sessions[0].frames[0];let p=await bindDialogueVoice(f.store,f.p.id,{revision:f.p.revision,sessionId:f.sid,turnId:frame.id,lineIndex:0,assetId:voice.id,sourceLine:frame.scene.lines[0]},f.catalog);
 p.sessions[0].frames[0].voices[0].lineText=frame.scene.lines[0].text;p.sessions[0].frames[0].voices[0].text="翻译后的日语";const bindings=voiceBindings(p);assert.equal(filterVoiceAssets(f.catalog,bindings,{speaker:'a',shot:f.sid+'/'+frame.id}).length,1);assert.equal(filterVoiceAssets(f.catalog,bindings,{speaker:'narrator'}).length,0);assert.equal(filterVoiceAssets(f.catalog,bindings,{speaker:'unbound'}).length,0);
 const run=createStudioTools({store:f.store,queue:{},getSettings:()=>({}),projectId:p.id,scope:'project',role:'admin'});let r=await run('game_asset_update',{revision:p.revision,assetIds:[voice.id],namePrefix:'小雨',volume:.7});assert.equal(r.ok,true);r=await run('game_story_batch',{revision:r.revision,operation:'properties',targets:f.targets,properties:[{type:'audio',kind:'sfx',assetId:f.catalog.find(a=>a.kind==='sfx').id,loop:true}]});assert.equal(r.ok,true);const inspected=await run('game_inspect',{section:'scene',sessionId:f.sid,turnId:f.targets[1].turnId});assert(inspected.audioRegions.some(r=>r.kind==='sfx'&&r.targets.length===6));await assert.rejects(run('game_stage',{revision:r.revision,sessionId:f.sid,turnId:frame.id}),/写入工具/);await assert.rejects(run('game_story_batch',{revision:r.revision,projectId:'other',operation:'ungroup',targets:f.targets}),/范围|授权|权限/);
});
test('marquee works in either direction with zoom and excludes worldline roots',()=>{
 const nodes=[{id:'root',x:0,y:0,root:true},{id:'one',x:200,y:100},{id:'two',x:600,y:100}];const camera={x:-20,y:10,scale:.5};assert.deepEqual(nodesInMarquee(nodes,{x:80,y:50},{x:185,y:115},camera),['one']);assert.deepEqual(nodesInMarquee(nodes,{x:185,y:115},{x:80,y:50},camera),['one']);
});
