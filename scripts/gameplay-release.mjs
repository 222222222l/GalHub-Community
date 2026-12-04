import {mkdir, mkdtemp, rename, rm, rmdir, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createGameExports} from '../server/game-exports.mjs';

export function releaseSnapshot(project, stableId) {
  // Keep offline saves compatible across rebuilds while retaining the authored event history.
  const [instance] = project.mechanics.modules;
  const routes = new Map([[instance.sessionId, 'main'], ...instance.exits.map(exit => [exit.target.sessionId, exit.outcome])]);
  const ids = new Map([[project.id, stableId], ...routes]);
  for (const session of project.sessions) {
    const route = routes.get(session.id);
    const shots = session.events.filter(event => event.type==='turn.committed');
    for (const [index, {data}] of shots.entries()) ids.set(data.id, route+'-shot-'+(index+1));
  }
  const identityFields = new Set(['id', 'sessionId', 'parentId', 'turnId', 'forkTurnId']);
  return JSON.parse(JSON.stringify(project, (key, value) => identityFields.has(key) ? ids.get(value) ?? value : value));
}

export async function publishHtml(store, project) {
  const builds = createGameExports(store);
  const owner = 'gameplay-example-builder';
  try {
    const {task} = await builds.start(project, owner, {revision:project.revision, sessionId:project.sessions[0].id});
    const deadline = Date.now()+30_000;
    while (Date.now()<deadline) {
      const status = await builds.get(task.id, project.id, owner);
      if (status.status==='ready') return (await builds.download(task.id, project.id, owner)).bytes;
      if (status.status==='failed' || status.status==='cancelled') throw new Error(status.error || status.status);
      await delay(50);
    }
    throw new Error('Timed out while publishing '+project.title);
  } finally {
    await builds.stop();
  }
}

export async function writeRelease(outputDir, name, packet, html) {
  const parent = dirname(outputDir);
  await mkdir(parent, {recursive:true});
  const staged = await mkdtemp(join(parent, '.gameplay-release-'));
  const packageName = name+'.galgame';
  const htmlName = name+'.html';
  try {
    await writeFile(join(staged, packageName), packet);
    await writeFile(join(staged, htmlName), html);
    try {
      // A non-recursive removal accepts an existing empty directory and protects all existing files.
      await rmdir(outputDir);
    } catch (error) {
      if (error.code==='ENOTEMPTY' || error.code==='EEXIST') {
        throw new Error('Output directory already contains files. Choose a new or empty directory: '+outputDir);
      }
      if (error.code!=='ENOENT') throw error;
    }
    await rename(staged, outputDir);
    console.log(join(outputDir, packageName));
    console.log(join(outputDir, htmlName));
  } finally {
    await rm(staged, {recursive:true, force:true});
  }
}
