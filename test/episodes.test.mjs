import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,appendEvent,validateScene,projectState,saveEpisode,freezeEpisode,removeProjectAsset,addManualTurn} from '../server/engine.mjs';
import {checkEpisode,frozenEpisode,episodeHash} from '../server/episodes.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {assetLibrary} from '../server/assets.mjs';
import {hash} from '../server/util.mjs';
import {defaultGameUI} from '../web/ui-config.mjs';
import {importFont,updateFont,fontLibrary} from '../server/fonts.mjs';
import {createGameExports} from '../server/game-exports.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {permitted} from '../server/auth.mjs';
import {persistPsd,validateRig} from '../server/live2d.mjs';
import {resolveStage,dynamicModelForActor} from '../web/staging.mjs';
import {createImmersive} from '../server/immersive.mjs';
import {mkdir} from 'node:fs/promises';

const data=html=>JSON.parse(html.match(/id="story-data">([\s\S]*?)<\/script>/)[1]);
async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'gal-episode-')),store=new Store(root);await store.init();t.after(()=>rm(root,{recursive:true,force:true}));
  const bytes=Buffer.from('fixed image'),filename=hash(bytes)+'.png',asset={filename,mime:'image/png',url:'/assets/'+filename};await writeFile(join(root,'assets',filename),bytes);
  const created=await createProject(store,{title:'作品',premise:'作者秘密：真凶',characters:[{id:'hero',name:'女主',description:'隐藏身份'}]}),p=await store.get('projects',created.id),s=p.sessions[0];p.characters[0].portrait=asset;p.gameUI=defaultGameUI();
  for(let n=1;n<=3;n++)appendEvent(s,'turn.committed',{id:'turn-'+n,action:n===2?'留下':'继续',scene:validateScene({title:'镜头'+n,location:'海边',lines:[{speaker:'hero',text:'对白'+n}],choices:n===1?[{id:'stay',label:'留下'},{id:'leave',label:'离开'}]:[],stateDelta:{trust:n},media:{},continuation:n!==1},p.characters,{author:true})});
  appendEvent(s,'asset.attached',{turnId:'turn-1',kind:'background',asset});await store.put('projects',p);
  const saved=await saveEpisode(store,p.id,{revision:p.revision,title:'第一章',sessionId:s.id,startTurnId:'turn-2',endTurnId:'turn-2'});
  return {store,root,asset,project:saved.project,pid:p.id,sid:s.id,eid:saved.episodeId};
}
test('middle chapter freezes stage, strips private data, preserves source and can continue as a second chapter',async t=>{
  const f=await fixture(t),source=await f.store.get('projects',f.pid),before=hash(source.sessions),r=await freezeEpisode(f.store,f.pid,{revision:source.revision,episodeId:f.eid,status:'release'}),p=await f.store.get('projects',f.pid),v=p.episodes[0].versions[0];
  assert.equal(hash(p.sessions),before);assert.equal(v.exit.kind,'continued');assert.equal(v.exit.label,'本集待续');assert.deepEqual(v.startState,{trust:1});assert.deepEqual(v.endState,{trust:2});assert.equal(v.contentHash,episodeHash(v));
  const frozen=frozenEpisode(p,f.eid,r.versionId),html=await exportHtml(f.store,frozen.project,f.sid,{episode:frozen.episode,frozenFonts:frozen.fonts,verifyAssets:true}),game=data(html);
  assert.equal(game.frames.length,1);assert(game.frames[0].composition.background);assert(game.frames[0].composition.actors.length);assert.deepEqual(game.frames[0].scene.choices,[]);assert(!html.includes('作者秘密'));assert(!html.includes('隐藏身份'));assert.equal(game.episode.exit.kind,'continued');
  p.characters[0].name='改名';p.gameUI.theme.accent='#ffffff';appendEvent(p.sessions[0],'turn.edited',{turnId:'turn-2',patch:{lines:[{speaker:'hero',text:'改后的对白'}]}});
  const late=Buffer.from('late media result'),lateAsset={filename:hash(late)+'.png',mime:'image/png'};await writeFile(join(f.root,'assets',lateAsset.filename),late);appendEvent(p.sessions[0],'asset.attached',{turnId:'turn-2',kind:'cg',asset:lateAsset});await f.store.put('projects',p);
  const again=frozenEpisode(await f.store.get('projects',f.pid),f.eid,r.versionId);assert.equal(data(await exportHtml(f.store,again.project,f.sid,{episode:again.episode,frozenFonts:again.fonts})).frames[0].scene.lines[0].text,'对白2');
  assert.equal(projectState(again.project.sessions[0]).frames[0].composition.background.filename,f.asset.filename);
  const next=await addManualTurn(f.store,f.pid,{revision:p.revision,sessionId:f.sid,scene:{title:'续写',location:'海边',lines:[{speaker:'hero',text:'第二章继续'}],choices:[],continuation:true,stateDelta:{},media:{}}});
  const definition=await saveEpisode(f.store,f.pid,{revision:next.revision,title:'第二章',sessionId:f.sid,startTurnId:'turn-3',endTurnId:next.sessions[0].frames.at(-1).id});
  const second=await freezeEpisode(f.store,f.pid,{revision:definition.project.revision,episodeId:definition.episodeId,status:'release'});assert.equal(second.project.episodes.length,2);assert.equal(second.project.episodes[0].versions[0].contentHash,v.contentHash);assert.equal(second.project.sessions.length,1);
});
test('boundary report blocks crossing audio and missing data, draft records acknowledged pending assets',async t=>{
  const f=await fixture(t),p=await f.store.get('projects',f.pid),s=p.sessions[0];appendEvent(s,'audio.region.saved',{turnId:'turn-1',region:{id:'cross',kind:'bgm',name:'范围',asset:f.asset,volume:.5,loop:true,order:0,targets:[{turnId:'turn-1',lineIndex:0,lineText:'对白1',speaker:'hero'},{turnId:'turn-2',lineIndex:0,lineText:'对白2',speaker:'hero'}]}});await f.store.put('projects',p);
  const report=(await checkEpisode(f.store,p,p.episodes[0])).report;assert(report.issues.some(i=>i.regionId==='cross'));await assert.rejects(freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'draft',acceptCurrentAssets:true}),/跨越/);
  s.events.pop();await f.store.put('projects',p);const dep=()=>({pending:[{projectId:p.id,turnId:'turn-2',id:'waiting-cg',status:'waiting'}]});
  await assert.rejects(freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'release'},dep),/尚未完成/);
  const r=await freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'draft',acceptCurrentAssets:true},dep);assert(r.report.issues.some(i=>i.code==='media-pending'));assert.equal(r.project.episodes[0].versions[0].status,'draft');
  await assert.rejects(saveEpisode(f.store,f.pid,{revision:r.project.revision,title:'bad',sessionId:s.id,startTurnId:'turn-3',endTurnId:'turn-1'}),/边界无效/);
});
test('frozen dependency removal is atomic and package restores validated snapshots and fixed font licenses',async t=>{
  const f=await fixture(t),fontBytes=Buffer.alloc(28);fontBytes.writeUInt32BE(0x10000);fontBytes.writeUInt16BE(1,4);const font=await importFont(f.store,{name:'冻结字体',filename:'font.ttf',base64:fontBytes.toString('base64'),embed:true,licenseText:'原始授权'});
  let p=await f.store.get('projects',f.pid);p.gameUI.theme.fontId=font.id;await f.store.put('projects',p);const r=await freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'release'});p=await f.store.get('projects',f.pid);const v=p.episodes[0].versions[0];assert.equal(v.fonts[0].licenseText,'原始授权');
  await updateFont(f.store,font.id,{category:'新分类'});const categoryVersion=await freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'release'});p=await f.store.get('projects',f.pid);assert.notEqual(categoryVersion.project.episodes[0].versions[1].fonts[0].fontId,v.fonts[0].fontId);
  await updateFont(f.store,font.id,{name:'新名字',licenseText:'后来授权',embed:false});const frozen=frozenEpisode(p,f.eid,r.versionId),html=await exportHtml(f.store,frozen.project,f.sid,{episode:frozen.episode,frozenFonts:frozen.fonts});assert(html.includes('原始授权'));assert(!html.includes('后来授权'));
  const catalog=(await assetLibrary(f.store)).items;assert(catalog.some(a=>a.references.some(r=>r.type==='episode-version')));await assert.rejects(removeProjectAsset(f.store,f.pid,{revision:p.revision,assetId:catalog.find(a=>a.asset.filename===f.asset.filename).id},catalog),/冻结章节/);assert.equal((await f.store.get('projects',p.id)).revision,p.revision);
  // The mutable source also needs its font license to export an editable package.
  await updateFont(f.store,font.id,{embed:true});const bytes=await exportProjectPackage(f.store,p);
  const root=await mkdtemp(join(tmpdir(),'gal-episode-import-')),target=new Store(root);await target.init();t.after(()=>rm(root,{recursive:true,force:true}));
  const prepared=await inspectProjectPackage(target,bytes);await installPackageResources(target,prepared);assert.equal(prepared.project.episodes[0].versions[0].contentHash,v.contentHash);assert(!(await fontLibrary(target)).some(f=>f.id.startsWith('epfont-')));
  const restored=frozenEpisode(prepared.project,f.eid,r.versionId);assert(data(await exportHtml(target,restored.project,f.sid,{episode:restored.episode,frozenFonts:restored.fonts})).assets[f.asset.filename]);
  const tampered=structuredClone(p);tampered.episodes[0].versions[0].snapshot.title='tamper';await assert.rejects(inspectProjectPackage(target,Buffer.from(JSON.stringify(tampered))),/校验失败/);
  const invalidUI=structuredClone(p),invalidVersion=invalidUI.episodes[0].versions[0];invalidVersion.snapshot.gameUI.screens.title.elements.push({id:'bad',kind:'text',label:'bad',action:null,asset:null,x:999,y:10,width:10,height:10,z:1,opacity:1,visible:true});invalidVersion.contentHash=episodeHash(invalidVersion);await assert.rejects(inspectProjectPackage(target,Buffer.from(JSON.stringify(invalidUI))),/超出|无效|位置/);
});
test('chapter export uses the existing durable worker, reuses fixed content and enforces owner',async t=>{
  const f=await fixture(t),r=await freezeEpisode(f.store,f.pid,{revision:f.project.revision,episodeId:f.eid,status:'release'}),manager=createGameExports(f.store);t.after(()=>manager.stop());
  const p=await f.store.get('projects',f.pid),started=await manager.start(p,'author',{revision:p.revision,episodeId:f.eid,versionId:r.versionId});let task;
  for(let n=0;n<200;n++){task=await manager.get(started.task.id,p.id,'author');if(!['queued','running'].includes(task.status))break;await new Promise(r=>setTimeout(r,20));}
  assert.equal(task.status,'ready',task.error);const game=data(String((await manager.download(task.id,p.id,'author')).bytes));assert.equal(game.frames.length,1);assert.equal(game.episode.versionId,r.versionId);
  p.revision++;assert.equal((await manager.start(p,'author',{revision:p.revision,episodeId:f.eid,versionId:r.versionId})).reused,true);await assert.rejects(manager.get(task.id,p.id,'other'),/不属于/);
});
test('assistant shares chapter transactions, returns summaries and editor routes are exact',async t=>{
  const f=await fixture(t),run=createStudioTools({store:f.store,queue:{},getSettings:()=>({}),projectId:f.pid,scope:'project',role:'editor',owner:'editor'});
  const result=await run('game_episode',{operation:'freeze',revision:f.project.revision,episodeId:f.eid,status:'release'});assert(result.versionId);const list=await run('game_episode',{operation:'list'});assert.equal(list.episodes[0].versions[0].snapshot,undefined);assert(list.episodes[0].versions[0].contentHash);
  for(const action of ['save','check','freeze']){assert(permitted('editor','/api/projects/a/episode-'+action,'POST'));assert(!permitted('viewer','/api/projects/a/episode-'+action,'POST'));assert(!permitted('editor','/api/projects/a/episode-'+action+'/extra','POST'));}
  await assert.rejects(run('game_episode',{operation:'list',projectId:'other'}),/访问权限/);
});

test('chapter inherits deterministic choice stats, rejects unresolved numeric routes and ignores unused library video',async t=>{
  const f=await fixture(t),p=await f.store.get('projects',f.pid);p.mechanics={enabled:true,stats:[{key:'trust',name:'信任',min:0,max:100,initial:10,visible:true}],changes:[{id:'choice-trust',event:'choice',sessionId:f.sid,turnId:'turn-1',choiceId:'1',updates:[{key:'trust',operation:'add',value:5}]}],triggers:[]};p.libraryAssets=[{id:'unused-video',kind:'video',name:'未使用视频',scope:'common',asset:{filename:'a'.repeat(64)+'.mp4',mime:'video/mp4'}}];await f.store.put('projects',p);
  const r=await freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'release'}),v=r.project.episodes[0].versions[0];assert.equal(v.playback.states['turn-2'].values.trust,15);assert.deepEqual(v.snapshot.mechanics.changes,[]);assert(!JSON.stringify(v.snapshot).includes('unused-video'));
  p.revision=r.project.revision;p.episodes=r.project.episodes;p.mechanics.triggers=[{id:'jump',match:'all',conditions:[{key:'trust',operator:'gte',value:0}],target:{sessionId:f.sid,turnId:'turn-3'}}];await f.store.put('projects',p);
  await assert.rejects(freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'draft',acceptCurrentAssets:true}),/数值触发跳转/);
});

test('chapter materializes expression patch coordinates and legacy dynamic portrait PSD/rig dependencies',async t=>{
  const f=await fixture(t),p=await f.store.get('projects',f.pid),bytes=Buffer.from('expression-patch'),patchAsset={filename:hash(bytes)+'.png',mime:'image/png',url:'/assets/'+hash(bytes)+'.png'};await writeFile(join(f.root,'assets',patchAsset.filename),bytes);
  p.characters[0].portraitVariants=[{id:'smile',label:'微笑',asset:patchAsset,patch:{base:f.asset,canvas:{width:32,height:32},rect:{x:8,y:8,width:16,height:16}}}];
  appendEvent(p.sessions[0],'turn.edited',{turnId:'turn-2',patch:{cast:[{characterId:'hero',variantId:'smile'}]}});
  const psd=Buffer.alloc(56);psd.write('8BPS');psd.writeUInt16BE(1,4);psd.writeUInt16BE(4,12);psd.writeUInt32BE(2,14);psd.writeUInt32BE(2,18);psd.writeUInt16BE(8,22);psd.writeUInt16BE(3,24);psd.fill(255,40);
  const sourceAsset=await persistPsd(f.store,psd),rig=validateRig({format:'anime25d-settings',version:2,modelId:sourceAsset.fingerprint,modelName:'test.psd',params:{angleX:.4},auto:{idle:true,mouse:false},layers:[{id:'face',visible:true,opacity:.8,depth:.5}],anchors:{face:{dx:1,dy:0}},background:'checker',preset:null},sourceAsset);
  p.live2dModels=[{id:'dynamic',name:'动态角色',runtime:'anime25d',sourceAsset,rig,characterId:'hero',provenance:{sourceImage:f.asset,privatePrompt:'制作提示'}}];p.episodes[0].endTurnId='turn-3';await f.store.put('projects',p);
  const r=await freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'release'}),v=r.project.episodes[0].versions[0],frames=projectState(v.snapshot.sessions[0]).frames;
  assert.deepEqual(frames[0].composition.actors[0].expressionPatch.rect,{x:8,y:8,width:16,height:16});assert.equal(frames[0].composition.actors[0].expressionPatch.base.filename,f.asset.filename);
  assert.equal(dynamicModelForActor(v.snapshot.live2dModels,frames[1].composition.actors[0]).sourceAsset.filename,sourceAsset.filename);assert.equal(v.snapshot.live2dModels[0].rig.params.angleX,.4);assert(!JSON.stringify(v.snapshot).includes('privatePrompt'));
  const player=data(await exportHtml(f.store,p,f.sid)),publishedModel=player.live2dModels.find(m=>m.id==='dynamic');
  assert.equal(publishedModel.staticAsset.filename,f.asset.filename);assert.equal(publishedModel.provenance,undefined);
  const packaged=await exportProjectPackage(f.store,await f.store.get('projects',f.pid)),prepared=await inspectProjectPackage(f.store,packaged);assert(prepared.assets.has(sourceAsset.filename));assert(prepared.assets.has(patchAsset.filename));assert.equal(prepared.project.episodes[0].versions[0].contentHash,v.contentHash);
});

test('chapter dependency inspection uses actual completed CG job state instead of stale queued request metadata',async t=>{
  const f=await fixture(t),key='b'.repeat(64),dir=join(f.root,'immersive-requests');await mkdir(dir,{recursive:true});await f.store.atomic(join(dir,key+'.json'),{id:key,projectId:f.pid,sessionId:f.sid,resultSessionId:f.sid,turnId:'turn-2',status:'committed',media:{status:'queued',jobs:['cg-job'],warnings:[],cg:{status:'queued',jobId:'cg-job'}}});
  const job={id:'cg-job',status:'ready'},queue={jobs:new Map([['cg-job',job]])},immersive=await createImmersive({store:f.store,queue,getSettings:()=>({})});t.after(()=>immersive.stop());
  assert.deepEqual(immersive.pendingDependencies(f.pid),[]);job.status='running';assert.equal(immersive.pendingDependencies(f.pid).length,1);job.status='failed';assert.equal(immersive.pendingDependencies(f.pid).length,1);assert.deepEqual(immersive.pendingDependencies('other-project'),[]);
});

test('release check locates voices invalidated by dialogue edits even after projection removes their bindings',async t=>{
  const f=await fixture(t),p=await f.store.get('projects',f.pid),s=p.sessions[0];appendEvent(s,'voice.attached',{turnId:'turn-2',lineIndex:0,voice:{asset:{filename:'c'.repeat(64)+'.wav',mime:'audio/wav'},lineText:'对白2',speaker:'hero',text:'配音文本',caption:''}});appendEvent(s,'turn.edited',{turnId:'turn-2',patch:{lines:[{speaker:'hero',text:'修改后的新对白'}]}});await f.store.put('projects',p);
  assert.equal(projectState(s).frames[1].voices[0],undefined);const report=(await checkEpisode(f.store,p,p.episodes[0])).report;assert(report.issues.some(i=>i.code==='voice-stale'&&i.turnId==='turn-2'&&i.lineIndex===0));await assert.rejects(freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'release'}),/配音已失效/);
  const r=await freezeEpisode(f.store,f.pid,{revision:p.revision,episodeId:f.eid,status:'draft',acceptCurrentAssets:true});assert(r.report.issues.some(i=>i.code==='voice-stale'));
});
