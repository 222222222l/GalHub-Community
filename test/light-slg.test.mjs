import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import createLegacyLightSlg from '../resources/plugins/light-slg/versions/1.0.0/player.mjs';
import createLightSlg from '../resources/plugins/light-slg/player.mjs';
import validate from '../resources/plugins/light-slg/validate.mjs';
import {resolveGameplay} from '../server/gameplay-modules.mjs';
import {createGameplayRuntime} from '../web/gameplay-runtime.mjs';

const json = async path => JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const manifest = await json('../resources/plugins/light-slg/versions/1.0.0/manifest.json');
const sample = await json('../examples/light-slg/project.json');
const capability = {...manifest.capabilities[0],pluginId:manifest.id,version:manifest.version,ready:true};
const instance = {
  id:'tidewatch',pluginId:sample.pluginId,capabilityId:sample.capabilityId,version:manifest.version,
  sessionId:'main',turnId:'shift',params:sample.params,
  exits:Object.keys(sample.outcomes).map(outcome => ({outcome,target:{sessionId:outcome,turnId:'ending'}})),
};

function game(binding = instance) {
  return createGameplayRuntime([binding],resolveGameplay([binding],[capability]),{[capability.id]:createLegacyLightSlg});
}

test('light SLG allocation remains pending until settlement and resumes through the shared host', () => {
  const host = game();
  const action = (sequence,command) => host.act(instance,instance.id,command,sequence);
  const state = () => host.save().tidewatch.data;
  assert.equal(action(1,'settle'),null);
  assert.equal(action(1,'unknown'),null);
  assert.deepEqual(action(1,'gather'),{});
  assert.deepEqual(action(2,'repair'),{});
  assert.deepEqual(state(),{settled:0,supplies:4,levee:1,beacon:0,planned:'repair',last:null});
  assert.equal(action(3,'repair'),null);
  assert.deepEqual(action(3,'settle'),{});
  assert.deepEqual(state(),{settled:1,supplies:1,levee:3,beacon:0,planned:null,last:'repair'});
  assert.equal(action(3,'settle'),null);
  assert.equal(action(4,'settle'),null);
  assert.equal(action(4,'repair'),null);
  assert.equal(action(4,'light'),null);
  assert.deepEqual(action(4,'gather'),{});
  const snapshot = JSON.parse(JSON.stringify(host.save()));
  assert.deepEqual(action(5,'settle'),{});

  const resumed = game();
  resumed.restore(snapshot);
  assert.equal(resumed.view(instance).sequence,5);
  assert.deepEqual(resumed.save(),snapshot);
  const resume = (sequence,command) => resumed.act(instance,instance.id,command,sequence);
  assert.equal(resume(4,'gather'),null);
  assert.deepEqual(resume(5,'settle'),{});
  assert.deepEqual(resumed.save(),host.save());
  assert.deepEqual(resume(6,'light'),{});
  assert.deepEqual(resume(7,'settle'),instance.exits[0]);
  assert.deepEqual(resumed.save().tidewatch.data,{settled:3,supplies:1,levee:3,beacon:2,planned:null,last:'light'});
  assert.equal(resume(8,'settle'),null);
  resumed.restore(resumed.save());
  assert.equal(resumed.view(instance),null);
});

test('light SLG preserves the original three outcomes and honors author targets', () => {
  for (const [moves,outcome,totals] of [
    [['gather','repair','light'],'open',[1,3,2]],
    [['repair','gather','gather'],'shelter',[5,3,0]],
    [['light','gather','light'],'retreat',[2,1,4]],
  ]) {
    const host = game();
    let sequence = 0, exit;
    for (const move of moves) {
      assert.deepEqual(host.act(instance,instance.id,move,++sequence),{});
      exit = host.act(instance,instance.id,'settle',++sequence);
    }
    assert.deepEqual(exit,instance.exits.find(route => route.outcome === outcome));
    const {supplies,levee,beacon} = host.save().tidewatch.data;
    assert.deepEqual([supplies,levee,beacon],totals);
  }
  const custom = {...instance,params:{...instance.params,watches:1,supplies:3,repairCost:4,leveeGoal:1,beaconGoal:0}};
  const host = game(custom);
  assert.equal(host.act(custom,custom.id,'repair',1),null);
  assert.deepEqual(host.act(custom,custom.id,'gather',1),{});
  assert.equal(host.act(custom,custom.id,'settle',2).outcome,'open');
});

test('light SLG rejects corrupt snapshots and checks v1 manifest defaults', () => {
  assert.deepEqual(sample.params,Object.fromEntries(capability.gameplay.parameters.map(p => [p.id,p.default])));
  const player = createLegacyLightSlg(instance.params), initial = player.initial();
  for (const data of [
    {...initial,settled:4}, {...initial,levee:0}, {...initial,supplies:-1},
    {...initial,beacon:1}, {...initial,planned:'unknown'}, {...initial,last:'light'},
    {...initial,settled:1,supplies:1,levee:3,last:'repair',planned:'light'},
  ]) assert.equal(player.restore(data),null);
});

const current = await json('../resources/plugins/light-slg/manifest.json');
const station = await json('../examples/acceptance/resource-allocation.json');

test('light SLG supports four resources, four actions and four configured results', () => {
  const currentCapability = {...current.capabilities[0],pluginId:current.id,version:current.version,ready:true};
  const binding = {...instance, version:station.version, params:station.params,
    exits:Object.keys(station.outcomes).map(outcome => ({outcome,ending:station.outcomes[outcome].title}))};
  const definitions = resolveGameplay([binding],[currentCapability]);
  const factories = {[binding.capabilityId]:createLightSlg};
  for (const [moves,outcome,values] of [
    [['scan','seal','collect'],'complete',{energy:0,signal:2,integrity:3,samples:1}],
    [['scan','scan','charge'],'sent',{energy:4,signal:4,integrity:1,samples:0}],
    [['seal','charge','charge'],'stable',{energy:5,signal:0,integrity:3,samples:0}],
    [['charge','charge','charge'],'close',{energy:5,signal:0,integrity:1,samples:0}],
  ]) {
    let host = createGameplayRuntime([binding],definitions,factories);
    let sequence = 1, exit;
    assert.equal(host.act(binding,binding.id,'collect',sequence),null);
    for (const move of moves) {
      assert.deepEqual(host.act(binding,binding.id,move,sequence++),{});
      const saved = host.save();
      assert.equal(saved.tidewatch.data.planned,move);
      const reloaded = createGameplayRuntime([binding],definitions,factories);
      reloaded.restore(saved);
      assert.deepEqual(reloaded.save(),saved);
      host = reloaded;
      exit = host.act(binding,binding.id,'settle',sequence++);
    }
    assert.deepEqual(exit,binding.exits.find(route => route.outcome === outcome));
    assert.deepEqual(host.save().tidewatch.data.values,values);
    assert.equal(host.view(binding),null);
  }
});

test('light SLG validates table references and allows a round to pass when all actions are unavailable', () => {
  const params = station.params;
  validate(params);
  for (const [overrides,error] of [
    [{resources:[...params.resources,{...params.resources[0]}]},/互不重复/],
    [{resources:[{...params.resources[0],limit:1},...params.resources.slice(1)]},/初始值/],
    [{actions:params.actions.slice(1)},/不存在的行动/],
    [{changes:[...params.changes,params.changes[0]]},/只能设置一条/],
    [{actionConditions:[{...params.actionConditions[0],resource:'missing'}]},/不存在/],
    [{resultConditions:[]},/无条件结果/],
  ]) assert.throws(() => validate({...params,...overrides}),error);
  const player = createLightSlg({...params,rounds:1,actions:params.actions.filter(a => a.id === 'collect'),
    changes:params.changes.filter(c => c.action === 'collect'),actionConditions:[params.actionConditions[0]]});
  const initial = player.initial();
  assert.equal(player.act(initial,'collect'),null);
  const passed = player.act(initial,'settle');
  assert.deepEqual(passed,{state:{...initial,settled:1},outcome:'close'});
  assert.deepEqual(player.restore(passed.state),passed.state);
  assert.equal(player.restore({...initial,values:{...initial.values,energy:1000}}),null);
});
