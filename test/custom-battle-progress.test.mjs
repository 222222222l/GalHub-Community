import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {checkGameplay, resolveGameplay} from '../server/gameplay-modules.mjs';
import createBattle from '../resources/plugins/turn-holdout/player.mjs';
import createProgress from '../resources/plugins/signal-calibration/player.mjs';

async function capability(pluginId) {
  const pkg = JSON.parse(await readFile(new URL('../resources/plugins/'+pluginId+'/manifest.json',import.meta.url),'utf8'));
  return {...pkg.capabilities[0],pluginId,version:pkg.version,ready:true};
}
const defaults = c => Object.fromEntries(c.gameplay.parameters.map(p => [p.id,structuredClone(p.default)]));
const binding = (c,params,exits) => ({
  id:'custom',pluginId:c.pluginId,capabilityId:c.id,version:c.version,sessionId:'main',turnId:'opening',params,exits
});

test('battle parameters support larger rosters, author-defined moves, targets and individual stats',async () => {
  const c = await capability('turn-holdout');
  checkGameplay(c);
  const params = {
    ...defaults(c), title:'训练演习',allyLabel:'蓝队',foeLabel:'红队',foeMove:'投掷',stockLabel:'能量',stock:2,rounds:2,policy:'front',
    allies:[{name:'领队',hp:9,ap:2},{name:'接应',hp:10,ap:3},{name:'观察员',hp:8,ap:1}],
    foes:[{name:'一号',hp:11,damage:5},{name:'二号',hp:6,damage:0},{name:'三号',hp:1,damage:0}],
    moves:[
      {name:'重点命中',effect:'damage',target:'foe',amount:11,cost:1,stock:0},
      {name:'小队掩护',effect:'guard',target:'ally',amount:3,cost:1,stock:1},
      {name:'快速复原',effect:'restore',target:'ally',amount:5,cost:2,stock:1},
      {name:'自检演练',effect:'damage',target:'self',amount:8,cost:1,stock:0}
    ]
  };
  const exits = [{outcome:'victory',ending:'任务达成'},{outcome:'held',target:{sessionId:'main',turnId:'debrief'}},{outcome:'defeat',ending:'训练结束'}];
  const m = binding(c,params,exits);
  assert.doesNotThrow(() => resolveGameplay([m],[c]));
  assert.throws(() => resolveGameplay([{...m,params:{...params,moves:[{...params.moves[0],target:'any'}]}}],[c]));
  assert.throws(() => resolveGameplay([{...m,params:{...params,allies:[]}}],[c]));
  const game = createBattle(params), start = game.initial();
  const act = (s,actor,move,target) => game.act(s,{actor,move,target});
  assert.deepEqual(start.ap,{ally0:2,ally1:3,ally2:1});
  assert.equal(act(start,'ally2','move3','ally1'),null);
  assert.equal(act(start,'ally2','move2','ally0'),null);
  const protective = act(start,'ally2','move1','ally0').state;
  assert.equal(protective.stock,1);
  assert.equal(protective.guard.ally0,3);
  assert.match(protective.log,/观察员 · 小队掩护 → 领队/);
  const afterFoes = game.act(game.restore(protective),'end').state;
  assert.equal(afterFoes.round,2);
  assert.deepEqual(afterFoes.ap,start.ap);
  assert.equal(afterFoes.hp.ally0,7);
  assert.deepEqual(afterFoes.guard,{});
  assert.match(afterFoes.log,/一号 · 投掷 → 领队 −2/);
  const healed = act(afterFoes,'ally1','move2','ally0').state;
  assert.equal(healed.hp.ally0,9);
  assert.equal(healed.ap.ally1,1);
  assert.equal(healed.stock,0);
  assert.equal(act(healed,'ally1','move1','ally1'),null);
  const withdrew = act(healed,'ally2','move3','ally2').state;
  assert.equal(withdrew.hp.ally2,0);
  assert.equal(act(withdrew,'ally2','move0','foe0'),null);
  assert.equal(game.act(withdrew,'end').outcome,'held');
  let state = start;
  for (const [actor,target] of [['ally0','foe0'],['ally0','foe1']]) state = act(state,actor,'move0',target).state;
  assert.equal(act(state,'ally2','move0','foe2').outcome,'victory');
  const solo = createBattle({...params,allies:[{name:'测试员',hp:2,ap:1}]});
  assert.equal(solo.act(solo.initial(),'end').outcome,'defeat');
});

test('progress actions advance by the authored amount, resume and reach the configured story exit',async () => {
  const c = await capability('signal-calibration');
  checkGameplay(c);
  const params = {...defaults(c),title:'档案整理',meter:'已归档页数',target:7,actions:[{name:'录入单页',amount:1},{name:'批量归档',amount:4}]};
  const m = binding(c,params,[{outcome:'ready',ending:'档案已整理'}]);
  assert.doesNotThrow(() => resolveGameplay([m],[c]));
  assert.throws(() => resolveGameplay([{...m,params:{...params,actions:[{name:'归档',amount:0}]}}],[c]));
  const game = createProgress(params), start = game.initial();
  assert.deepEqual(game.act(start,'action0'),{state:{value:1},outcome:undefined});
  const batch = game.act(start,'action1');
  assert.deepEqual(batch.state,{value:4});
  assert.equal(game.act(start,'pulse'),null);
  assert.equal(game.restore({value:8}),null);
  const done = game.act(game.restore(batch.state),'action1');
  assert.deepEqual(done.state,{value:7});
  assert.equal(m.exits.find(exit=>exit.outcome===done.outcome)?.ending,'档案已整理');
  assert.equal(game.act(done.state,'action0'),null);
});
