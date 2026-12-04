import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import createInvestigationPuzzle from '../resources/plugins/investigation-puzzle/versions/1.0.0/player.mjs';
import createCurrentPuzzle from '../resources/plugins/investigation-puzzle/player.mjs';
import validate from '../resources/plugins/investigation-puzzle/validate.mjs';
import {Store} from '../server/store.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {resolveGameplay} from '../server/gameplay-modules.mjs';
import {gameplayPlayerSources} from '../server/gameplay-players.mjs';
import {createGameplayRuntime} from '../web/gameplay-runtime.mjs';

const manifest = JSON.parse(await readFile(new URL('../resources/plugins/investigation-puzzle/versions/1.0.0/manifest.json', import.meta.url)));
const [capability] = manifest.capabilities;
const params = Object.fromEntries(capability.gameplay.parameters.map(parameter => [parameter.id, parameter.default]));
const investigate = index => ({type: 'investigate', hotspot: 'hotspot' + index});
const select = index => ({type: 'select', item: 'hotspot' + index});
const copy = data => JSON.parse(JSON.stringify(data));

test('investigation grants each item once; a wrong combination preserves clues and allows retry', () => {
  const puzzle = createInvestigationPuzzle(params);
  const initial = puzzle.initial();
  assert.equal(puzzle.act(initial, 'exit'), null);
  assert.equal(puzzle.act(initial, 'combine'), null);
  assert.equal(puzzle.act(initial, select(0)), null);
  assert.equal(puzzle.act(initial, investigate(3)), null);

  const first = puzzle.act(initial, investigate(0)).state;
  assert.deepEqual(initial, puzzle.initial());
  assert.deepEqual(puzzle.act(first, investigate(0)).state, first);
  assert.deepEqual(first.investigated, ['hotspot0']);
  let state = puzzle.act(first, investigate(2)).state;
  state = puzzle.act(state, investigate(1)).state;
  state = puzzle.act(state, select(0)).state;
  assert.equal(puzzle.act(state, 'combine'), null);
  assert.deepEqual(puzzle.act(state, select(0)).state.selected, []);
  state = puzzle.act(state, select(2)).state;
  assert.equal(puzzle.act(state, select(1)), null);
  const wrong = puzzle.act(state, 'combine').state;
  assert.equal(wrong.feedback, 'wrong');
  assert.deepEqual(wrong.investigated, ['hotspot0', 'hotspot2', 'hotspot1']);
  assert.deepEqual(wrong.selected, []);
  assert.equal(puzzle.act(wrong, 'exit'), null);
  assert.deepEqual(puzzle.restore(copy(wrong)), wrong);

  const secondFirst = puzzle.act(wrong, select(1)).state;
  const retry = puzzle.act(secondFirst, select(0)).state;
  const solved = puzzle.act(retry, 'combine');
  assert.equal(solved.outcome, undefined);
  assert.equal(solved.state.feedback, 'success');
  assert.equal(solved.state.unlocked, true);
  assert.deepEqual(puzzle.restore(copy(solved.state)), solved.state);
  assert.equal(puzzle.act(solved.state, 'combine'), null);
  assert.equal(puzzle.act(solved.state, select(0)), null);
  const revisit = puzzle.act(solved.state, investigate(0)).state;
  assert.deepEqual(revisit.investigated, solved.state.investigated);
  assert.equal(puzzle.act(revisit, 'exit').outcome, 'unlocked');
});

test('every configured recipe route is deterministic and malformed progress cannot unlock it', () => {
  for (const recipe of ['pair01', 'pair02', 'pair12']) {
    const puzzle = createInvestigationPuzzle({...params, recipe});
    const indices = [...recipe.slice(4)].map(Number);
    const commands = indices.map(investigate).concat(indices.toReversed().map(select), 'combine');
    let state = puzzle.initial();
    for (const command of commands) {
      const restored = puzzle.restore(copy(state));
      const result = puzzle.act(state, command);
      assert.deepEqual(puzzle.act(restored, command), result);
      state = result.state;
    }
    assert.equal(puzzle.act(state, 'exit').outcome, 'unlocked');
    assert.equal(puzzle.restore({...state, investigated: []}), null);
    assert.equal(puzzle.restore({...state, investigated: [...state.investigated, state.investigated[0]]}), null);
    assert.equal(puzzle.restore({...state, selected: [state.investigated[0]]}), null);
  }
  const puzzle = createInvestigationPuzzle(params);
  const initial = puzzle.initial();
  assert.equal(puzzle.restore({...initial, selected: ['hotspot0']}), null);
  assert.equal(puzzle.restore({...initial, feedback: 'clue', activeHotspot: 'hotspot9'}), null);
  assert.equal(puzzle.restore({...initial, feedback: 'success'}), null);
});

test('installation supplies the self-contained player to the action host and reload retains progress', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gal-investigation-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const store = new Store(dir);
  await store.init();
  const plugins = await createPlugins(store);
  const instance = {
    id: 'puzzle', sessionId: 's1', turnId: 't1', pluginId: manifest.id, capabilityId: capability.id,
    version: manifest.version, params, exits: [{outcome: 'unlocked', target: {sessionId: 's1', turnId: 't2'}}]
  };

  assert.equal(plugins.describe([], true).plugins.find(plugin => plugin.id === manifest.id).status, 'not-installed');
  assert.throws(() => resolveGameplay([instance], plugins.gameplayCapabilities()), /需要安装/);
  await plugins.change(manifest.id, true);
  const definitions = resolveGameplay([instance], plugins.gameplayCapabilities());
  const source = gameplayPlayerSources(definitions, plugins)[capability.id];
  const factory = runInNewContext('(' + source + ')');
  const host = createGameplayRuntime([instance], definitions, {[capability.id]: factory});
  const act = (sequence, command) => host.act(instance, instance.id, command, sequence);

  assert.deepEqual(act(1, investigate(0)), {});
  assert.equal(act(1, investigate(0)), null);
  assert.deepEqual(act(2, investigate(1)), {});
  assert.deepEqual(act(3, select(0)), {});
  const save = host.save();
  assert.deepEqual(save.puzzle.data.selected, ['hotspot0']);
  assert.deepEqual(act(4, select(0)), {});
  host.restore(save);
  assert.deepEqual(host.save(), save);
  assert.equal(act(4, 'exit'), null);
  assert.deepEqual(act(4, select(1)), {});
  assert.deepEqual(act(5, 'combine'), {});
  host.restore(host.save());
  assert.deepEqual(act(6, 'exit'), instance.exits[0]);
  assert.equal(host.view(instance), null);
});

const station = JSON.parse(await readFile(new URL('../examples/acceptance/field-investigation.json', import.meta.url)));

test('new investigation combines three evidence items across five hotspots and preserves observations', () => {
  const puzzle = createCurrentPuzzle(station.params);
  const look = hotspot => ({type:'investigate',hotspot});
  const pick = item => ({type:'select',item});
  let state = puzzle.initial();
  function act(command) {
    const result = puzzle.act(state,command);
    assert.ok(result,JSON.stringify(command));
    state = result.state;
    assert.deepEqual(puzzle.restore(copy(state)),state);
    return result;
  }
  assert.equal(puzzle.act(state,pick('station')),null);
  act(look('wall'));
  assert.equal(puzzle.act(state,pick('wall')),null);
  for (const spot of ['bench','cabinet','clock','shelf','bench']) act(look(spot));
  assert.deepEqual(state.investigated,['wall','bench','cabinet','clock','shelf']);
  for (const evidence of ['sticker','station','signature']) act(pick(evidence));
  assert.equal(puzzle.act(state,pick('timestamp')),null);
  act('combine');
  assert.equal(state.feedback,'wrong');
  assert.equal(puzzle.act(state,'exit'),null);
  for (const evidence of ['timestamp','signature','station']) act(pick(evidence));
  act('combine');
  assert.equal(state.feedback,'success');
  assert.equal(act('exit').outcome,'unlocked');
  assert.equal(puzzle.restore({...state,investigated:state.investigated.filter(spot => spot !== 'clock')}),null);
});

test('investigation validates evidence references and allows a single evidence solution', () => {
  const {params} = station;
  validate(params);
  assert.throws(() => validate({...params,evidence:params.evidence.map(row => ({...row,role:'optional'}))}),/至少指定/);
  assert.throws(() => validate({...params,hotspots:params.hotspots.slice(1)}),/现有热点/);
  assert.throws(() => validate({...params,evidence:[...params.evidence,params.evidence[0]]}),/ID/);
  const single = createCurrentPuzzle({...params,evidence:[params.evidence[0]]});
  let state = single.act(single.initial(),{type:'investigate',hotspot:'bench'}).state;
  state = single.act(state,{type:'select',item:'station'}).state;
  state = single.act(state,'combine').state;
  assert.equal(single.act(state,'exit').outcome,'unlocked');
});
