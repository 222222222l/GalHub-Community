import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {resolveGameplay} from '../server/gameplay-modules.mjs';
import {gameplayPlayerSources} from '../server/gameplay-players.mjs';
import {createGameplayRuntime} from '../web/gameplay-runtime.mjs';

test('explicit gameplay upgrade preserves a disabled install and plays two binding versions in one project', async t => {
  const root = await mkdtemp(join(tmpdir(),'galhub-gameplay-upgrade-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const store = new Store(root);
  await store.init();
  const pluginId = 'signal-calibration', capabilityId = 'gameplay.calibration';
  const old = JSON.parse(await readFile(new URL('../resources/plugins/signal-calibration/versions/1.0.0/manifest.json',import.meta.url)));
  const path = join(root,'plugins','installed.json');
  await createPlugins(store);
  await store.atomic(path,{[pluginId]:{manifest:old,declarative:true}});
  let registry = await createPlugins(store);
  const status = () => registry.describe([],true).plugins.find(p => p.id === pluginId);
  assert.equal(status().updateAvailable,true);
  assert.equal(status().installedVersion,'1.0.0');
  assert.equal(registry.gameplayPlayer(capabilityId,'1.1.0'),undefined);
  await registry.setEnabled(pluginId,false,'1.1.0');
  assert.equal(status().installedVersion,'1.0.0');
  await registry.change(pluginId,true,'1.1.0');
  registry = await createPlugins(store);
  assert.equal(status().status,'disabled');
  assert.equal(status().installedVersion,'1.1.0');
  assert.equal(status().updateAvailable,false);
  assert.equal(registry.gameplayCapabilities().length,0);
  await registry.setEnabled(pluginId,true);
  const definitions = registry.gameplayCapabilities().filter(c => c.pluginId === pluginId);
  const instances = definitions.map(c => ({
    id:'module-'+c.version,pluginId,capabilityId,version:c.version,sessionId:'session',turnId:'turn-'+c.version,
    params:Object.fromEntries(c.gameplay.parameters.map(p => [p.id,structuredClone(p.default)])),
    exits:c.gameplay.outcomes.map(o => ({outcome:o.id,ending:o.name}))
  }));
  const resolved = resolveGameplay(instances,definitions,registry);
  assert.deepEqual(Object.keys(resolved).sort(),[capabilityId+'@1.0.0',capabilityId+'@1.1.0']);
  const factories = {};
  for (const [id,src] of Object.entries(gameplayPlayerSources(resolved,registry))) {
    factories[id] = (await import('data:text/javascript;base64,' + Buffer.from('export default '+src).toString('base64'))).default;
  }
  const runtime = createGameplayRuntime(instances,resolved,factories);
  const original = instances.find(m => m.version === '1.0.0'), revised = instances.find(m => m.version === '1.1.0');
  assert.equal(runtime.view(original).actions[0].id,'pulse');
  assert.equal(typeof runtime.view(revised).draw,'function');
  assert.deepEqual(runtime.act(original,original.id,'pulse',1),{});
  const saved = runtime.save();
  runtime.restore(saved);
  assert.equal(runtime.view(original).fields[0].value,1);
  const record = await store.readJson(path);
  record[pluginId] = {manifest:{...old,name:'unexpected change'},declarative:true};
  await store.atomic(path,record);
  registry = await createPlugins(store);
  assert.equal(status().enabled,false);
  assert.ok(status().error);
});
