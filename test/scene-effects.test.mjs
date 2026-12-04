import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,saveSceneEffects,forkSession,manageStory,restoreProject,composeStage} from '../server/engine.mjs';
import {validateSceneEffects} from '../server/scene-effects.mjs';
import {sampleSceneEffects,EFFECT_TYPES} from '../web/scene-effects.mjs';
import {exportProjectPackage,inspectProjectPackage,installPackageResources} from '../server/project-package.mjs';
import {exportHtml} from '../server/export.mjs';
import {hash} from '../server/util.mjs';

const effect=(type,extra={})=>({id:type,name:EFFECT_TYPES[type].label,type,kind:EFFECT_TYPES[type].kind,enabled:true,duration:1,delay:0,repeat:1,amount:5,easing:'linear',direction:'left',...(EFFECT_TYPES[type].kind==='actor'?{actorId:'lead'}:{}),...extra});
test('effect schema rejects ambiguous transitions and unsafe/unbounded timelines',()=>{
  assert.equal(validateSceneEffects(Object.keys(EFFECT_TYPES).filter(k=>EFFECT_TYPES[k].kind==='actor').map(k=>effect(k))).length,7);
  for(const extra of [{duration:0},{duration:Infinity},{delay:-1},{repeat:1.2},{amount:NaN},{type:'unknown'},{type:'__proto__',kind:undefined},{easing:'custom'},{enabled:'false'}])assert.throws(()=>validateSceneEffects([effect('shake',extra)]));
  assert.throws(()=>validateSceneEffects([effect('dissolve'),effect('black')]),/一个转场/);
  assert.throws(()=>validateSceneEffects([effect('fadeOut',{repeat:2})]),/不支持重复/);
  assert.throws(()=>validateSceneEffects(Array.from({length:17},(_,i)=>effect('shake',{id:'e'+i}))),/16/);
  assert.equal(validateSceneEffects([effect('dissolve'),effect('black',{enabled:false})]).length,2);
});

test('effect sampling scrubs reversibly and restores motion while holding entry/exit states',()=>{
  const shake=effect('shake',{delay:.5,repeat:2}),sample=t=>sampleSceneEffects([shake],t).actors.lead;
  assert.equal(sample(.2).x,0);assert.notEqual(sample(.6).x,0);assert.ok(Math.abs(sample(.6).x-sample(1.6).x)<1e-10);assert.equal(sample(2.5).x,0);
  assert.equal(sampleSceneEffects([effect('shake',{actorId:'__proto__'})],.2).actors.__proto__.opacity,1);assert.equal(Object.prototype.x,undefined);
  assert.equal(sampleSceneEffects([effect('fadeIn',{delay:1})],0).actors.lead.opacity,0);
  assert.equal(sampleSceneEffects([effect('fadeIn')],2).actors.lead.opacity,1);
  assert.equal(sampleSceneEffects([effect('fadeOut')],2).actors.lead.opacity,0);
  const two=[effect('slideIn'),effect('slideOut',{id:'exit',direction:'right'}),effect('fadeIn'),effect('fadeOut')];
  const at=sampleSceneEffects(two,.25).actors.lead;assert.equal(at.x,-2.5);assert.equal(at.opacity,.1875);
  assert.equal(sampleSceneEffects([effect('black',{delay:1})],.5).transition.progress,0);
  assert.equal(sampleSceneEffects([effect('black')],.5).transition.progress,.5);
  assert.equal(sampleSceneEffects([effect('black')],2).transition.progress,1);
  assert.deepEqual(sampleSceneEffects([effect('shake',{enabled:false})],.2),{actors:{},transition:null});
});

test('scene effects persist as revision-guarded events through branches, rollback and package/export',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-scene-effects-'));t.after(()=>rm(dir,{recursive:true,force:true}));const store=new Store(dir);await store.init();
  let p=await createProject(store,{title:'镜头效果',premise:'验收',characters:[]}),sid=p.sessions[0].id;
  for(let i=0;i<2;i++)p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{title:'镜头'+i,location:'sea',lines:[{speaker:'narrator',text:'one'},{speaker:'narrator',text:'two'}],choices:['继续','离开'],stateDelta:{},media:{}}});
  const turnId=p.sessions[0].frames[0].id,bytes=Buffer.from('fixture-picture'),filename=hash(bytes)+'.png',asset={filename,mime:'image/png',url:'/assets/'+filename};await writeFile(join(dir,'assets',filename),bytes);
  const actor={id:'lead',label:'主角',asset,x:50,y:0,scale:1,opacity:1,rotation:0,flip:false,z:0};
  p=await composeStage(store,p.id,{revision:p.revision,sessionId:sid,turnId,composition:{background:null,bgm:null,sfx:null,bgmVolume:.4,sfxVolume:.7,actors:[actor]}},[{kind:'portrait',asset}]);
  const save=async effects=>p=await saveSceneEffects(store,p.id,{revision:p.revision,sessionId:sid,turnId,effects});
  await save([effect('dissolve'),effect('shake')]);assert.equal(p.sessions[0].frames[1].effects,undefined,'effects do not inherit into the next scene');
  const raw=await store.get('projects',p.id);assert.equal(raw.sessions[0].events.at(-1).type,'scene.effects.saved');
  await assert.rejects(saveSceneEffects(store,p.id,{revision:p.revision-1,sessionId:sid,turnId,effects:[]}),/版本|修订|修改|已更新/);
  await assert.rejects(save([effect('shake',{actorId:'missing'})]),/目标/);
  p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:0,name:'效果分支'});assert.equal(p.sessions[1].frames[0].effects.length,2);
  await save([]);assert.equal(p.sessions[0].frames[0].effects.length,0);assert.equal(p.sessions[1].frames[0].effects.length,2);
  await save([effect('shake')]);p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'rollback',turnId:null});assert.equal(p.sessions[0].frames.length,0);
  p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'restore',checkpointId:p.sessions[0].checkpoints.at(-1).id});assert.equal(p.sessions[0].frames[0].effects[0].type,'shake');
  const packed=await exportProjectPackage(store,await store.get('projects',p.id)),other=new Store(join(dir,'other'));await other.init();const prepared=await inspectProjectPackage(other,packed);await installPackageResources(other,prepared);const restored=await restoreProject(other,prepared.project,{extras:prepared.extras});assert.equal(restored.sessions[0].frames[0].effects[0].type,'shake');
  const html=await exportHtml(store,await store.get('projects',p.id),sid);assert.ok(html.includes('function createStageEffects'));assert.ok(html.includes('function sampleSceneEffects'));assert.ok(html.includes('"effects":'));assert.ok(!html.includes('src="/scene-effects.mjs"'));
});
