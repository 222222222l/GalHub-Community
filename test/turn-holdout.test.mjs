import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import createHoldout from '../resources/plugins/turn-holdout/versions/1.0.0/player.mjs';
import {Store} from '../server/store.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {configureMechanics,restoreProject} from '../server/engine.mjs';
import {resolveGameplay} from '../server/gameplay-modules.mjs';
import {createGameplayRuntime} from '../web/gameplay-runtime.mjs';
import {inspectProjectPackage} from '../server/project-package.mjs';
import {permitted} from '../server/auth.mjs';
import {createGameExports} from '../server/game-exports.mjs';
import {exportHtml} from '../server/export.mjs';

const fixture=await readFile(new URL('../resources/acceptance/g2-holdout-project.json',import.meta.url));
const sample=JSON.parse(fixture),binding=sample.mechanics.modules[0];
const command=(actor,move,target)=>({actor,move,target});
const hit=command('ally0','attack','foe0');

test('battle skill costs, targeting, inventory, guard and deterministic enemy policy',()=>{
  const p={...binding.params,enemyDamage:2,attackCost:2,guardTarget:'self',policy:'rotate'};
  const rules=createHoldout(p),start=rules.initial();
  const attack=rules.act(start,hit);assert.equal(attack.state.hp.foe0,2);
  assert.equal(start.hp.foe0,4);assert.equal(rules.act(attack.state,hit),null);
  assert.equal(rules.act(start,command('ally0','guard','ally1')),null);
  assert.equal(rules.act(start,command('ally0','attack','ally1')),null);
  assert.equal(rules.act(start,command('ally0','item','ally0')),null);
  const guard=rules.act(start,command('ally0','guard','ally0'));
  const enemy=rules.act(guard.state,'end');assert.equal(enemy.state.round,2);
  assert.deepEqual([enemy.state.hp.ally0,enemy.state.hp.ally1],[5,3]);assert.deepEqual(enemy.state.guard,[]);
  const item=rules.act(enemy.state,command('ally0','item','ally1'));assert.equal(item.state.hp.ally1,5);
  assert.equal(item.state.stock,start.stock-1);assert.equal(item.state.ap.ally0,1);
  const solo=createHoldout({...p,allyCount:1,foeCount:1,stock:0});
  assert.deepEqual(Object.keys(solo.initial().hp),['ally0','foe0']);
  assert.equal(solo.act(solo.initial(),command('ally1','attack','foe0')),null);
  assert.equal(rules.restore({...start,hp:{}}),null);
});

test('action host restores battle sequence, rejects duplicates and preserves three result edges',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../resources/plugins/turn-holdout/versions/1.0.0/manifest.json',import.meta.url)));
  const cap={...manifest.capabilities[0],ready:true,pluginId:manifest.id,version:manifest.version};
  const definitions=resolveGameplay([binding],[cap]);
  const host=createGameplayRuntime([binding],definitions,{[cap.id]:createHoldout});
  const act=(n,cmd)=>host.act(binding,binding.id,cmd,n), state=()=>host.save().checkpoint;
  assert.deepEqual(act(1,hit),{});const saved=host.save();
  assert.equal(act(1,hit),null);assert.equal(act(3,hit),null);assert.equal(act(2,command('ally0','attack','ally0')),null);
  assert.deepEqual(host.save(),saved);act(2,hit);host.restore(saved);assert.deepEqual(state(),saved.checkpoint);
  act(2,hit);assert.equal(state().data.hp.foe0,0);assert.equal(act(3,command('ally1','attack','foe0')),null);
  act(3,command('ally1','attack','foe1'));assert.equal(act(4,command('ally1','attack','foe1')).outcome,'victory');
  host.restore();act(1,'end');assert.equal(state().data.hp.ally0,0);assert.equal(act(2,hit),null);assert.equal(act(2,'end').outcome,'defeat');
  host.restore();let n=0;
  for(let round=1;round<=3;round++){
    act(++n,command('ally0','guard','ally0'));act(++n,command('ally1','guard','ally1'));
    const result=act(++n,'end');if(round===3)assert.equal(result.outcome,'held');
  }
  assert.equal(host.view(binding),null);assert.equal(act(n+1,'end'),null);
});

test('installation, editor access, native package, optional code and queued offline export',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'gal-holdout-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=new Store(dir);await store.init();store.plugins=await createPlugins(store);
  const inspected=await inspectProjectPackage(store,fixture);
  const requirement={pluginId:'turn-holdout',name:'回合制守点战',version:'1.0.0',bindings:1,ready:false};
  assert.deepEqual(inspected.summary.gameplayPlugins,[requirement]);
  const p=await restoreProject(store,inspected.project,{});
  const raw=await store.get('projects',p.id),sid=p.sessions[0].id;
  assert.ok(permitted('editor','/api/gameplay-player.mjs','GET'));assert.equal(permitted('viewer','/api/gameplay-player.mjs','GET'),false);
  await assert.rejects(exportHtml(store,raw,sid),/需要安装/);
  await store.plugins.change('turn-holdout',true);
  assert.deepEqual((await inspectProjectPackage(store,fixture)).summary.gameplayPlugins,[{...requirement,ready:true}]);
  const html=await exportHtml(store,raw,sid);assert.match(html,/function createHoldout\(/);
  const bad=structuredClone(p.mechanics);bad.modules[0].params.policy='unknown';
  await assert.rejects(configureMechanics(store,p.id,{revision:p.revision,config:bad}),/敌方选择目标/);
  await assert.rejects(store.plugins.change('turn-holdout',false),/占用/);
  assert.doesNotMatch(await exportHtml(store,{...raw,mechanics:undefined},sid),/function createHoldout\(/);
  const builds=createGameExports(store);
  try{
    const {task}=await builds.start(raw,'author',{revision:raw.revision,sessionId:sid});
    let receipt;for(let i=0;i<200;i++){
      receipt=await builds.get(task.id,raw.id,'author');if(['failed','ready'].includes(receipt.status))break;
      await new Promise(resolve=>setTimeout(resolve,25));
    }
    assert.equal(receipt.status,'ready',receipt.error);assert.match(await readFile(receipt.outputPath,'utf8'),/function createHoldout\(/);
  }finally{await builds.stop();}
});
