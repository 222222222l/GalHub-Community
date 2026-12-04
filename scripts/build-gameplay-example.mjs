import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {configureGameUI, configureMechanics, createProject, forkSession, writeSceneSequence} from '../server/engine.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {exportProjectPackage, inspectProjectPackage} from '../server/project-package.mjs';
import {Store} from '../server/store.mjs';
import {publishHtml, releaseSnapshot, writeRelease} from './gameplay-release.mjs';

const [source, destination] = process.argv.slice(2);
assert.ok(source && destination, 'Usage: node scripts/build-gameplay-example.mjs <example.json> <new-output-directory>');
const example = JSON.parse(await readFile(source, 'utf8'));
assert.match(example.id, /^[a-z][a-z0-9-]{0,63}$/);
const temp = await mkdtemp(join(tmpdir(), 'galhub-gameplay-example-'));
try {
  const store = new Store(temp);
  await store.init();
  store.plugins = await createPlugins(store);
  await store.plugins.change(example.pluginId, true);
  const capabilities = example.version ? store.plugins.gameplayCapabilities() : store.plugins.readyCapabilities();
  const capability = capabilities.find(c => c.pluginId === example.pluginId && c.id === example.capabilityId &&
    (!example.version || c.version === example.version));
  assert.ok(capability, 'Missing example gameplay capability');
  const params = Object.fromEntries(capability.gameplay.parameters.map(p => [p.id,p.default]));
  for (const key of Object.keys(example.params)) assert.ok(Object.hasOwn(params,key), 'Unknown example parameter '+key);
  Object.assign(params, example.params);
  const {outcomesParam} = capability.gameplay;
  const outcomes = outcomesParam ? params[outcomesParam] : capability.gameplay.outcomes;
  assert.deepEqual(Object.keys(example.outcomes).sort(), outcomes.map(o => o.id).sort());
  const project = await createProject(store, {title:example.title, premise:example.premise});
  const sessionId = project.sessions[0].id;
  const ui = await configureGameUI(store, project.id, {revision:project.revision, config:{
    designPresetId:'analog-mystery', title:{text:example.title, subtitle:example.premise},
    theme:{text:'#fff4de', panel:'#13242b', button:'#233b43', accent:'#f4d391'},
  }}, []);
  const intro = await writeSceneSequence(store, project.id, {
    revision:ui.revision, sessionId, operation:'append', shots:[example.intro],
  });
  const exits = [];
  let revision = intro.revision;
  for (const [outcome, shot] of Object.entries(example.outcomes)) {
    const fork = await forkSession(store, project.id, {revision, sessionId, index:-1, name:shot.title});
    const targetSession = fork.sessions.at(-1).id;
    const end = await writeSceneSequence(store, project.id, {
      revision:fork.revision, sessionId:targetSession, operation:'append', shots:[{...shot, ending:shot.title, chapterEnd:true}],
    });
    exits.push({outcome, target:{sessionId:targetSession, turnId:end.shots[0].turnId}});
    revision = end.revision;
  }
  await configureMechanics(store, project.id, {revision, config:{enabled:true, modules:[{
    id:example.id, name:example.instanceName, sessionId, turnId:intro.shots[0].turnId,
    pluginId:example.pluginId, capabilityId:example.capabilityId, version:capability.version,
    params, exits,
  }]}});
  const snapshot = releaseSnapshot(await store.get('projects', project.id), 'galhub-example-'+example.id);
  await store.put('projects', snapshot);
  const packet = await exportProjectPackage(store, snapshot);
  await inspectProjectPackage(store, packet);
  await writeRelease(resolve(destination), example.id, packet, await publishHtml(store, snapshot));
} finally {
  await rm(temp, {recursive:true, force:true});
}
