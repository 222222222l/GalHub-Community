import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetLibrary } from '../server/assets.mjs';
import { attachCharacterPortrait, composeStage, configureCharacterMedia, createProjectFromScript, saveAudioRegion } from '../server/engine.mjs';
import { createApp } from '../server/index.mjs';
import { registerLibraryAsset } from '../server/library.mjs';
import { cropRgba, decodeRgbaPng, encodeRgbaPng } from '../server/png-alpha.mjs';
import { exportProjectPackage } from '../server/project-package.mjs';
import { Store } from '../server/store.mjs';
import { hash } from '../server/util.mjs';
import { resolveStage } from '../web/staging.mjs';

const sampleDir = fileURLToPath(new URL('../resources/acceptance/', import.meta.url));
const sampleNames = ['rain-after-simple', 'rain-after-advanced'];
const backgrounds = { '雨停了': '雨后广场', '最后一班车': '蓝色站台', '新的航线': '夜航码头' };
const portraitNames = { design: '澪 · 全身设定图', base: '澪 · 半身立绘', smile: '澪 · 微笑差分' };
const musicName = '雨后余音';

// Small original pixel-art assets, drawn as colored rectangles on RGBA canvases.
function artwork(width, height, rectangles) {
  const pixels = Buffer.alloc(width * height * 4);
  for (const [x, y, w, h, color] of rectangles) {
    const rgba = Buffer.from(color + 'ff', 'hex');
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) rgba.copy(pixels, (row * width + col) * 4);
    }
  }
  return { width, height, pixels };
}

function portrait(smile = false) {
  return artwork(72, 108, [
    [19, 12, 34, 38, '26324b'], [23, 19, 26, 27, 'f5c8ac'],
    [20, 14, 33, 10, '26324b'], [19, 22, 7, 28, '26324b'],
    [48, 21, 5, 26, '26324b'], [26, 30, 4, 3, '26324b'],
    [42, 30, 4, 3, '26324b'], [33, 39, 7, smile ? 3 : 1, 'aa5d70'],
    [30, 44, 12, 9, 'f5c8ac'], [15, 52, 42, 33, '476e85'],
    [12, 57, 7, 25, '5e8aa0'], [53, 57, 7, 25, '5e8aa0'],
    [13, 82, 7, 5, 'f5c8ac'], [52, 82, 7, 5, 'f5c8ac'],
    [28, 52, 18, 4, 'e4b36a'], [35, 55, 5, 14, 'e4b36a'],
    [23, 85, 11, 17, '26324b'], [38, 85, 11, 17, '26324b'],
    [19, 101, 15, 5, '343d4b'], [38, 101, 15, 5, '343d4b'],
  ]);
}

function music() {
  const sampleRate = 8000, noteSamples = sampleRate / 3 | 0;
  const notes = [220, 261.63, 329.63, 293.66, 261.63, 220];
  const dataBytes = noteSamples * notes.length * 2;
  const bytes = Buffer.alloc(44 + dataBytes);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(36 + dataBytes, 4);
  bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(sampleRate, 24); bytes.writeUInt32LE(sampleRate * 2, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(dataBytes, 40);
  for (const [i, note] of notes.entries()) {
    for (let n = 0; n < noteSamples; n++) {
      const envelope = Math.sin(Math.PI * n / noteSamples) ** 2;
      bytes.writeInt16LE(Math.round(5200 * envelope * Math.sin(2 * Math.PI * note * n / sampleRate)), 44 + (i * noteSamples + n) * 2);
    }
  }
  return bytes;
}

async function prepare(root) {
  const store = new Store(join(root, 'source'));
  await store.init();
  await mkdir(sampleDir, { recursive: true });
  const script = JSON.parse(await readFile(new URL('../resources/scripts/example.json', import.meta.url), 'utf8'));
  const picture = image => encodeRgbaPng(image);
  const stageRect = { x: 10, y: 8, width: 52, height: 80 };
  const register = async (project, kind, name, bytes, ext, mime) => {
    const sha256 = hash(bytes), filename = sha256 + '.' + ext;
    await writeFile(join(store.root, 'assets', filename), bytes);
    return registerLibraryAsset(project, kind, { filename, hash: sha256, mime, bytes: bytes.length, url: '/assets/' + filename, source: 'upload' }, { name }).asset;
  };
  const png = (project, kind, name, image) => register(project, kind, name, picture(image), 'png', 'image/png');
  for (const [i, sample] of sampleNames.entries()) {
    const advanced = i === 1;
    let { project } = await createProjectFromScript(store, { script, title: script.title + (advanced ? ' · 高级工作流验收' : ' · 无插件验收') });
    const { project: seeded, result: assets } = await store.transaction(project.id, project.revision, async p => {
      const design = await png(p, 'portrait', portraitNames.design, portrait());
      const base = await png(p, 'portrait', portraitNames.base, cropRgba(portrait(), stageRect));
      const score = await register(p, 'bgm', musicName, music(), 'wav', 'audio/wav');
      const plaza = await png(p, 'background', backgrounds['雨停了'], artwork(160, 90, [
        [0, 0, 160, 90, '617888'], [0, 49, 160, 41, '384d61'], [0, 61, 160, 3, '8ca9b6'],
        [19, 28, 32, 21, '495a70'], [23, 33, 24, 8, 'e3b988'], [113, 65, 40, 4, '708ba1'],
      ]));
      const station = await png(p, 'background', backgrounds['最后一班车'], artwork(160, 90, [
        [0, 0, 160, 90, '1b334b'], [0, 49, 160, 41, '33475e'], [0, 57, 160, 3, 'd6aa66'],
        [8, 14, 62, 27, '536f85'], [15, 20, 22, 10, '97bfd1'], [40, 20, 22, 10, '97bfd1'],
      ]));
      const harbor = await png(p, 'background', backgrounds['新的航线'], artwork(160, 90, [
        [0, 0, 160, 90, '292743'], [0, 51, 160, 39, '293f56'], [108, 23, 13, 33, '8c8292'],
        [106, 21, 17, 8, 'f2cb84'], [34, 65, 27, 2, '5b7c97'], [115, 68, 44, 3, '5b7c97'],
      ]));
      let smile;
      if (advanced) {
        smile = await png(p, 'portrait', portraitNames.smile, cropRgba(portrait(true), stageRect));
        attachCharacterPortrait(p, 'mio', smile, { id: 'smile', label: '微笑' });
      }
      return { design, base, smile, score, backgrounds: { '雨停了': plaza, '最后一班车': station, '新的航线': harbor } };
    });
    const catalog = (await assetLibrary(store)).items;
    project = await configureCharacterMedia(store, project.id, {
      revision: seeded.revision, characterId: 'mio', designAsset: assets.design.filename, stageAsset: assets.base.filename, framing: 'waist',
    }, catalog);
    for (const session of project.sessions) {
      for (const frame of session.frames) {
        const station = frame.scene.title === '最后一班车';
        const variantId = advanced && station ? 'smile' : '';
        const actors = frame.scene.lines.some(l => l.speaker === 'mio') ? [{
          id: 'mio', characterId: 'mio', label: '澪', variantId, asset: variantId ? assets.smile : assets.base,
          x: 72, y: 4, scale: 0.8, z: 1, opacity: 1, flip: false,
        }] : [];
        project = await composeStage(store, project.id, {
          revision: project.revision, sessionId: session.id, turnId: frame.id,
          composition: { background: assets.backgrounds[frame.scene.title], bgm: null, sfx: null, bgmVolume: 0.4, sfxVolume: 0.7, actors },
        }, catalog);
      }
      project = await saveAudioRegion(store, project.id, {
        revision: project.revision, sessionId: session.id, kind: 'bgm', assetId: 'bgm:' + assets.score.filename,
        name: musicName, volume: 0.4,
        targets: session.frames.flatMap(frame => frame.scene.lines.map((line, lineIndex) => ({
          turnId: frame.id, lineIndex, lineText: line.text, speaker: line.speaker,
        }))),
      }, catalog);
    }
    const bytes = await exportProjectPackage(store, await store.get('projects', project.id));
    await writeFile(join(sampleDir, sample + '.galgame'), bytes);
  }
}

async function withWorkspace(dataDir, run) {
  const app = await createApp({ dataDir, seedExample: false });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const base = 'http://127.0.0.1:' + app.server.address().port;
  try {
    const token = (await readFile(join(dataDir, 'initial-admin-token.txt'), 'utf8')).trim();
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const boot = await fetch(base + '/api/bootstrap?pi=skip', { headers: { Cookie: cookie } });
    assert.equal(boot.status, 200);
    const { token: csrf } = await boot.json();
    async function request(path, status = 200, body) {
      const response = await fetch(base + path, {
        method: body ? 'POST' : 'GET', headers: { Cookie: cookie, 'X-Studio-Token': csrf }, body,
      });
      assert.equal(response.status, status, response.ok ? path : path + ' ' + await response.text());
      return response;
    }
    return await run(request);
  } finally {
    app.queue.stop();
    await new Promise((resolve, reject) => app.server.close(error => error ? reject(error) : resolve()));
  }
}

async function checkProject(request, project, advanced) {
  const items = new Map(project.libraryAssets.map(item => [item.name, item.asset]));
  assert.equal(items.size, advanced ? 7 : 6);
  const [{ id, name, designPortrait, portrait: base, portraitVariants }] = project.characters;
  assert.equal(project.characters.length, 1);
  assert.equal(id, 'mio');
  assert.equal(name, '澪');
  assert.equal(designPortrait.filename, items.get(portraitNames.design).filename);
  assert.equal(base.filename, items.get(portraitNames.base).filename);
  assert.deepEqual((portraitVariants || []).map(v => [v.id, v.asset.filename]), advanced ? [['smile', items.get(portraitNames.smile).filename]] : []);
  assert.equal(project.sessions.length, 2);
  assert.deepEqual(project.sessions.map(s => s.frames.map(f => f.scene.title)), [['雨停了', '最后一班车'], ['雨停了', '新的航线']]);
  for (const { frames } of project.sessions) {
    const stages = frames.map((frame, index) => {
      const stage = resolveStage(frames, index, 0, project.dialogueStyle, project.characters);
      assert.equal(stage.background.filename, items.get(backgrounds[frame.scene.title]).filename);
      assert.equal(stage.bgm.filename, items.get(musicName).filename);
      assert.ok(stage.bgmRegionId, '配乐应绑定到对白范围');
      const variant = advanced && frame.scene.title === '最后一班车' ? 'smile' : '';
      const hasActor = frame.scene.lines.some(l => l.speaker === id);
      assert.deepEqual(stage.actors.map(a => [a.characterId, a.variantId, a.asset.filename]),
        hasActor ? [[id, variant, items.get(variant ? portraitNames.smile : portraitNames.base).filename]] : []);
      return stage;
    });
    assert.equal(stages[0].bgmRegionId, stages[1].bgmRegionId);
  }
  for (const asset of items.values()) {
    const response = await request(asset.url), bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(hash(bytes), asset.hash);
    if (asset.mime === 'image/png') assert.ok(decodeRgbaPng(bytes).width > 1);
    else assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  }
  assert.deepEqual(await (await request('/api/jobs?projectId=' + project.id)).json(), []);
}

const [mode, ...extra] = process.argv.slice(2);
assert.ok(!extra.length && [undefined, '--prepare'].includes(mode), '用法：node scripts/verify-generation-entrypoints.mjs [--prepare]');
const root = await mkdtemp(join(tmpdir(), 'gal-media-acceptance-'));
try {
  if (mode === '--prepare') await prepare(root);
  const dataDir = join(root, 'target');
  await mkdir(dataDir);
  // Keep this isolated service on the demo text provider, with no attached media backend.
  await writeFile(join(dataDir, 'settings.json'), JSON.stringify({
    provider: 'demo', agent: { enabled: false }, comfy: { baseUrl: 'http://127.0.0.1:1', autoGenerate: false },
  }));
  const projects = await withWorkspace(dataDir, async request => {
    const results = [];
    for (const [i, sample] of sampleNames.entries()) {
      const bytes = await readFile(join(sampleDir, sample + '.galgame'));
      const summary = await (await request('/api/project-import/inspect', 200, bytes)).json();
      assert.deepEqual([summary.sessions, summary.scenes, summary.characters, summary.assets, summary.legacy], [2, 4, 1, i ? 7 : 6, false]);
      results.push(await (await request('/api/project-import', 201, bytes)).json());
    }
    assert.notEqual(results[0].id, results[1].id);
    return results;
  });
  await withWorkspace(dataDir, async request => {
    for (const [i, project] of projects.entries()) {
      const reopened = await (await request('/api/projects/' + project.id)).json();
      assert.deepEqual(reopened, project);
      await checkProject(request, reopened, i === 1);
      console.log(sampleNames[i] + '.galgame：预检、导入、隔离服务重开、角色/镜头/素材及文件校验通过');
    }
  });
} finally {
  await rm(root, { recursive: true, force: true });
}
