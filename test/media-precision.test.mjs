import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,saveSceneEffects,configureAudioVolume,restoreProject} from '../server/engine.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {exportHtml} from '../server/export.mjs';
import {hash} from '../server/util.mjs';
import {audioAssetVolume} from '../web/staging.mjs';

test('unsaved placed actors and precise scale commit atomically with effects, independent of speakers',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-precision-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();
 let p=await createProject(store,{title:'精准编辑',premise:'测试',characters:[]}),sid=p.sessions[0].id;
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'旁白镜头',location:'sea',lines:[{speaker:'narrator',text:'无需角色台词'}],choices:['继续','离开'],stateDelta:{},media:{}}});
 const turnId=p.sessions[0].frames[0].id,bytes=Buffer.from('fixture-picture'),filename=hash(bytes)+'.png',asset={filename,mime:'image/png',url:'/assets/'+filename};await writeFile(join(dir,'assets',filename),bytes);
 const actor={id:'placed',label:'未发言角色',asset,x:50,y:0,scale:1.2345,opacity:1,rotation:0,flip:false,z:0},composition={background:null,bgm:null,sfx:null,bgmVolume:.4,sfxVolume:.7,actors:[actor]},catalog=[{kind:'portrait',asset}];
 const effect={id:'shake',name:'抖动',kind:'actor',type:'shake',enabled:true,duration:1,delay:0,repeat:1,amount:3,easing:'linear',direction:'left',actorId:'placed'};
 await assert.rejects(saveSceneEffects(store,p.id,{revision:p.revision,sessionId:sid,turnId,composition,effects:[{...effect,actorId:'unplaced'}]},catalog),/目标/);
 assert.equal((await store.get('projects',p.id)).sessions[0].events.at(-1).type,'turn.committed','failed effects do not leave a saved composition');
 p=await saveSceneEffects(store,p.id,{revision:p.revision,sessionId:sid,turnId,composition,effects:[effect]},catalog);
 assert.equal(p.sessions[0].frames[0].composition.actors[0].scale,1.2345);assert.equal(p.sessions[0].frames[0].effects[0].actorId,'placed');
 assert.deepEqual((await store.get('projects',p.id)).sessions[0].events.slice(-2).map(e=>e.type),['stage.composed','scene.effects.saved']);
});

test('all audio kinds have project-scoped durable gains surviving export and project restore',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-volume-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();let p=await createProject(store,{title:'音量',premise:'测试',characters:[]}),sid=p.sessions[0].id;
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'声音',location:'sea',lines:[{speaker:'narrator',text:'测试声音'}],choices:['继续','离开'],stateDelta:{},media:{}}});
 const catalog=[];for(const [i,kind] of ['bgm','sfx','voice'].entries()){const bytes=Buffer.from(kind),filename=hash(bytes)+'.wav',asset={filename,mime:'audio/wav',url:'/assets/'+filename};await writeFile(join(dir,'assets',filename),bytes);const item={id:kind+':'+filename,kind,asset,title:kind,references:[{projectId:p.id}]};catalog.push(item);p=await configureAudioVolume(store,p.id,{revision:p.revision,assetId:item.id,volume:i*.25},catalog);assert.equal(audioAssetVolume(p.audioVolumes,asset),i*.25);}
 for(const volume of [-.1,1.1,NaN,'0.5'])await assert.rejects(configureAudioVolume(store,p.id,{revision:p.revision,assetId:catalog[0].id,volume},catalog),/音量/);
 await assert.rejects(configureAudioVolume(store,p.id,{revision:p.revision-1,assetId:catalog[0].id,volume:1},catalog),/版本|修订|修改|已更新/);
 assert.equal(audioAssetVolume(undefined,catalog[0].asset),1);
 const raw=await store.get('projects',p.id);assert.equal(raw.projectEvents.at(-1).type,'audio.volume.configured');
 const packed=await exportProjectPackage(store,raw),other=new Store(join(dir,'other'));await other.init();const prepared=await inspectProjectPackage(other,packed);await installPackageResources(other,prepared);const restored=await restoreProject(other,prepared.project,{extras:prepared.extras});assert.deepEqual(restored.audioVolumes,p.audioVolumes);
 const html=await exportHtml(store,raw,sid);assert.ok(html.includes('function audioAssetVolume'));assert.ok(html.includes('"audioVolumes":'));assert.ok(html.includes('preferences.voiceVolume??1)*voicePlaybackVolume'));
});
