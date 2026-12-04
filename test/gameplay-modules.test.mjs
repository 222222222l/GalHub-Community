import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {resolveGameplay} from '../server/gameplay-modules.mjs';
import {createGameplayRuntime} from '../web/gameplay-runtime.mjs';
import {configureMechanics,restoreProject,manageProject} from '../server/engine.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {exportHtml} from '../server/export.mjs';
import {createGameExports} from '../server/game-exports.mjs';
import {checkEpisode} from '../server/episodes.mjs';

const pluginId='signal-calibration', capabilityId='gameplay.calibration', version='1.0.0', catalogVersion='1.1.0';
const binding={id:'relay',pluginId,capabilityId,version,sessionId:'main',turnId:'first',params:{target:3},exits:[{outcome:'ready',ending:'信号锁定'}]};

test('meter action receipts reject replay, gaps, wrong scene and unknown actions across save/load',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../resources/plugins/signal-calibration/versions/1.0.0/manifest.json',import.meta.url)));
  const definitions=resolveGameplay([binding],[{...manifest.capabilities[0],ready:true,pluginId,version}]);
  const r=createGameplayRuntime([binding],definitions);
  for(const [location,instance,action,seq] of [[{...binding,turnId:'else'},'relay','pulse',1],[binding,'other','pulse',1],[binding,'relay','absent',1],[binding,'relay','pulse',2]])assert.equal(r.act(location,instance,action,seq),null);
  const act=n=>r.act(binding,'relay','pulse',n);
  assert.deepEqual(act(1),{});assert.equal(act(1),null);
  const snapshot=r.save();
  assert.deepEqual(act(2),{});assert.equal(r.view(binding).fields[0].value,2);
  r.restore(snapshot);assert.equal(r.view(binding).sequence,2);assert.equal(act(1),null);
  act(2);assert.equal(act(3).ending,'信号锁定');assert.equal(act(3),null);assert.equal(r.view(binding),null);
  r.restore({});assert.equal(r.view(binding).fields[0].value,0);
});

test('a second manifest defines gated actions, two resources and distinct exits through the same host',()=>{
  const spec={runtime:'actions/v1',parameters:[{id:'limit',name:'容量',min:2,max:6,default:2},{id:'cost',name:'开销',min:1,max:1,default:1}],
    state:[{id:'energy',name:'能源',initial:0,maxParam:'limit'},{id:'signal',name:'信号',initial:0,maxParam:'limit'}],
    actions:[{id:'charge',name:'充能',updates:[{field:'energy',add:1}]},
      {id:'send',name:'发送',when:{field:'energy',gteParam:'cost'},updates:[{field:'energy',add:-1},{field:'signal',add:1}]}],
    outcomes:[{id:'stored',name:'储备',when:{field:'energy',gteParam:'limit'}},{id:'sent',name:'发报',when:{field:'signal',gteParam:'limit'}}]};
  const m={...binding,pluginId:'relay-test',capabilityId:'gameplay.relay',params:{limit:2,cost:1},
    exits:[{outcome:'stored',ending:'储备'},{outcome:'sent',ending:'发报'}]};
  const c={id:m.capabilityId,pluginId:m.pluginId,version,ready:true,name:'备用中继',gameplay:spec};
  const runtime=createGameplayRuntime([m],resolveGameplay([m],[c]));
  const act=(action,seq)=>runtime.act(m,m.id,action,seq);
  assert.deepEqual(runtime.view(m).actions.map(a=>a.id),['charge']);assert.equal(act('send',1),null);
  act('charge',1);const before=runtime.save();assert.equal(act('charge',2).ending,'储备');
  runtime.restore(before);act('send',2);assert.equal(act('send',3),null);act('charge',3);assert.equal(act('send',4).ending,'发报');
});

test('workspace binding protects archived owners, round-trips a missing dependency and freezes referenced runtime for worker publication',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-gameplay-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=new Store(dir);await store.init();const plugins=store.plugins=await createPlugins(store);
  const bytes=await readFile(new URL('../resources/acceptance/g0-relay-project.json',import.meta.url));
  const p=await restoreProject(store,(await inspectProjectPackage(store,bytes)).project,{});
  const here=p.sessions[0], there=p.sessions[1];
  const m={...binding,sessionId:here.id,turnId:here.frames[0].id,exits:[{outcome:'ready',target:{sessionId:there.id,turnId:there.frames[0].id}}]};
  const config={enabled:true,stats:[],changes:[],triggers:[],modules:[m]};
  const write=(revision,c=config)=>configureMechanics(store,p.id,{revision,config:c});
  await assert.rejects(write(p.revision),/需要安装/);
  await plugins.change(pluginId,true,catalogVersion);
  await assert.rejects(write(p.revision,{...config,modules:[{...m,params:{target:0}}]}),/目标次数/);
  await assert.rejects(write(p.revision,{...config,modules:[m,{...m,id:'second'}]}),/每个镜头/);
  const [owner,removal]=await Promise.allSettled([write(p.revision),plugins.change(pluginId,false,catalogVersion)]);
  assert.equal(owner.status,'fulfilled');assert.equal(removal.reason.status,409);
  assert.equal(removal.reason.pluginConflict.projects[0].id,p.id);
  const raw=await store.get('projects',p.id),pkg=await exportProjectPackage(store,raw);
  assert.equal((await inspectProjectPackage(store,pkg)).project.mechanics.modules[0].pluginId,pluginId);
  const html=await exportHtml(store,raw,here.id);
  const data=JSON.parse(html.match(/<script[^>]*id="story-data"[^>]*>([\s\S]*?)<\/script>/)[1]);
  assert.ok(data.sessions.some(s=>s.id===there.id));assert.deepEqual(Object.keys(data.gameplayDefinitions),[capabilityId]);
  assert.match(html,/function createGameplayRuntime/);
  const episode=await checkEpisode(store,raw,{id:'relay',title:'样例',sessionId:here.id,startTurnId:m.turnId,endTurnId:m.turnId});
  assert.ok(episode.report.issues.some(i=>i.code==='gameplay-module'));
  const manager=createGameExports(store);t.after(()=>manager.stop());
  const {task}=await manager.start(raw,'owner',{revision:raw.revision,sessionId:here.id});
  await manageProject(store,p.id,{revision:raw.revision,archived:true});
  await assert.rejects(plugins.change(pluginId,false,catalogVersion),e=>e.pluginConflict?.projects[0].archived);
  const archived=await store.get('projects',p.id);
  await write(archived.revision,{...config,modules:[]});
  await plugins.change(pluginId,false,catalogVersion);
  let receipt;
  for(let i=0;i<200;i++){
    receipt=await manager.get(task.id,p.id,'owner');
    if(['ready','failed'].includes(receipt.status))break;
    await new Promise(r=>setTimeout(r,25));
  }
  assert.equal(receipt.status,'ready',receipt.error);
  assert.match(await readFile(receipt.outputPath,'utf8'),/信标校准/);
  const imported=await restoreProject(store,(await inspectProjectPackage(store,pkg)).project,{});
  await assert.rejects(exportHtml(store,await store.get('projects',imported.id),here.id),/需要安装/);
  assert.doesNotMatch(await exportHtml(store,await store.get('projects',p.id),here.id),/function createGameplayRuntime/);
});
