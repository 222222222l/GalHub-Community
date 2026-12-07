import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  defaultGameUI,
  defaultGameplayStyle,
  normalizeGameUI,
  resolveGameplayPreset,
  GAMEPLAY_PANEL_PRESETS
} from '../web/ui-config.mjs';
import { validateGameUI } from '../server/game-ui.mjs';
import { Store } from '../server/store.mjs';
import { createPlugins } from '../server/plugins.mjs';
import { readGameplayPlayer } from '../server/gameplay-players.mjs';
import { createProject, configureGameUI, writeSceneSequence, configureMechanics } from '../server/engine.mjs';
import { exportHtml } from '../server/export.mjs';

test('gameplay UI style defaults, legacy normalization, and preset resolution work across all themes', () => {
  const def = defaultGameUI();
  assert.deepEqual(def.gameplay, defaultGameplayStyle());
  const legacy = { ...def };
  delete legacy.gameplay;
  assert.deepEqual(normalizeGameUI(legacy).gameplay, defaultGameplayStyle());

  assert.equal(resolveGameplayPreset('auto', 'velvet-gilt'), 'velvet-gilt');
  assert.equal(resolveGameplayPreset('auto', 'ink-noir'), 'noir-dossier');
  assert.equal(resolveGameplayPreset('auto', 'sugar-ribbon'), 'sugar-ribbon');
  assert.equal(resolveGameplayPreset('auto', 'soda-pop'), 'soda-pop');
  assert.equal(resolveGameplayPreset('auto', 'graphite-slate'), 'astral-tactical');
  assert.equal(resolveGameplayPreset('auto', 'ivory-editorial'), 'ivory-editorial');
  assert.equal(resolveGameplayPreset('auto', 'uncanny-abyss'), 'uncanny-abyss');
  assert.equal(resolveGameplayPreset('auto', null), 'velvet-gilt');
  assert.equal(resolveGameplayPreset('sugar-ribbon', 'ink-noir'), 'sugar-ribbon');
  assert.ok(GAMEPLAY_PANEL_PRESETS.some(p => p.polarity === 'light'));
  assert.ok(GAMEPLAY_PANEL_PRESETS.some(p => p.polarity === 'dark'));
});

test('validateGameUI validates custom gameplay panel fields and rejects out-of-range inputs', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gal-gp-style-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = new Store(dir);
  await store.init();

  const ok = await validateGameUI(store, {
    gameplay: {
      preset: 'noir-dossier',
      layout: 'left',
      ornament: 'double-frame',
      opacity: 0.92,
      radius: 8,
      blur: 16,
      accent: '#e6557b'
    }
  }, [], 'p1');
  assert.deepEqual(ok.gameplay, {
    preset: 'noir-dossier',
    layout: 'left',
    ornament: 'double-frame',
    opacity: 0.92,
    radius: 8,
    blur: 16,
    accent: '#e6557b'
  });

  const omitted = await validateGameUI(store, {}, [], 'p1');
  assert.deepEqual(omitted.gameplay, defaultGameplayStyle());

  await assert.rejects(validateGameUI(store, { gameplay: { preset: 'bad' } }, [], 'p1'), /玩法面板风格/);
  await assert.rejects(validateGameUI(store, { gameplay: { layout: 'top' } }, [], 'p1'), /玩法面板位置/);
  await assert.rejects(validateGameUI(store, { gameplay: { ornament: 'neon' } }, [], 'p1'), /玩法面板边框雕饰/);
  await assert.rejects(validateGameUI(store, { gameplay: { opacity: 0.2 } }, [], 'p1'), /不透明度/);
  await assert.rejects(validateGameUI(store, { gameplay: { radius: 40 } }, [], 'p1'), /圆角/);
  await assert.rejects(validateGameUI(store, { gameplay: { blur: 40 } }, [], 'p1'), /磨砂模糊/);
  await assert.rejects(validateGameUI(store, { gameplay: { accent: 'red' } }, [], 'p1'), /强调色/);
});

test('all four redesigned v1.1.0 gameplay plugin players pass script & size contract and embed Galgame themes on export', async t => {
  for (const id of ['signal-calibration', 'investigation-puzzle', 'light-slg', 'turn-holdout']) {
    const folder = fileURLToPath(new URL('../resources/plugins/' + id, import.meta.url));
    const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
    const loaded = await readGameplayPlayer(folder, manifest);
    assert.ok(loaded.gameplayPlayer?.includes('data-gp-card') || loaded.gameplayPlayer?.includes('gpCard'), id + ' should mark card shell');
    assert.ok(loaded.gameplayPlayer?.includes('--gp-'), id + ' should consume --gp-* tokens');
  }

  const dir = await mkdtemp(join(tmpdir(), 'gal-gp-export-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = new Store(dir);
  await store.init();
  store.plugins = await createPlugins(store);
  await store.plugins.change('signal-calibration', true);

  let p = await createProject(store, { title: '风格测试', premise: '测试玩法皮肤导出', characters: [] });
  const sid = p.sessions[0].id;
  p = await configureGameUI(store, p.id, {
    revision: p.revision,
    config: {
      designPresetId: 'velvet-gilt',
      gameplay: { preset: 'sugar-ribbon', layout: 'left', ornament: 'double-frame', opacity: 0.9, radius: 14, blur: 12, accent: '#d6336c' }
    }
  }, []);
  const seq = await writeSceneSequence(store, p.id, {
    revision: p.revision,
    sessionId: sid,
    operation: 'append',
    shots: [{ title: '测试镜头', location: '吧台', lines: [{ speaker: 'narrator', text: '准备校准。' }] }]
  }, []);
  const cap = store.plugins.gameplayCapabilities().find(c => c.id === 'gameplay.calibration');
  const defaults = Object.fromEntries(cap.gameplay.parameters.map(x => [x.id, structuredClone(x.default)]));
  await configureMechanics(store, p.id, {
    revision: seq.revision,
    config: {
      enabled: true,
      stats: [],
      modules: [{
        id: 'm1', sessionId: sid, turnId: seq.shots[0].turnId,
        pluginId: 'signal-calibration', capabilityId: cap.id, version: cap.version,
        params: defaults, exits: [{ outcome: 'ready', ending: '完成' }]
      }]
    }
  });
  const raw = await store.get('projects', p.id);
  const html = await exportHtml(store, raw, sid);
  assert.match(html, /\[data-gp-theme="sugar-ribbon"\]/);
  assert.match(html, /"preset":"sugar-ribbon"/);
  assert.match(html, /gp-style-toggle/);
});
