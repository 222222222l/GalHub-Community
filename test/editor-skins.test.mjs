import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectPngAlpha } from '../server/png-alpha.mjs';
import { createApp, fetch as authFetch } from './helpers/auth.mjs';
import { BUILTIN_SKINS, DEFAULT_SKIN, COLOR_KEYS, normalizeSkin, exportSkin, skinVariables, readableAccent, readableInk, mixHex, readSkinState, writeSkinState, activate, toggleScheme, installSkin, removeSkin, findSkin, MAX_CUSTOM_SKINS } from '../web/skins.mjs';
import { matchCommands } from '../web/command-palette.mjs';
import {applySkin} from '../web/skins.mjs';

const memory = (seed = {}) => { const m = new Map(Object.entries(seed)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), map: m }; };
const sample = (more = {}) => ({ ...exportSkin(BUILTIN_SKINS[0]), id: 'shared-theme', name: '分享主题', ...more });
test('backdrop enabled state follows preview, saved themes and removal',()=>{
 const vars={},root={dataset:{},style:{setProperty:(k,v)=>vars[k]=v}},storage=memory();
 const skin=normalizeSkin(sample({backdrop:{image:'data:image/png;base64,AAAA',dim:.5}}));
 applySkin(root,skin,storage);assert.equal(root.dataset.backdrop,'true');assert.ok(vars['--backdrop'].includes('data:image/png'));assert.equal(vars['--backdrop-dim'],'0.5');
 const saved=installSkin(readSkinState(storage),skin);writeSkinState(storage,saved);const restored=findSkin(readSkinState(storage),skin.id);applySkin(root,restored);assert.equal(root.dataset.backdrop,'true');
 applySkin(root,BUILTIN_SKINS[0]);assert.equal(root.dataset.backdrop,'false');assert.equal(vars['--backdrop'],'none');
});

test('built-in skins are complete and pair defaults exist', () => {
  for (const s of BUILTIN_SKINS) { assert.deepEqual(Object.keys(s.colors).sort(), [...COLOR_KEYS].sort(), s.id); assert.ok(normalizeSkin(s, { allowBuiltinId: true })); }
  assert.equal(findSkin({ custom: [] }, DEFAULT_SKIN.dark).scheme, 'dark');
  assert.equal(findSkin({ custom: [] }, DEFAULT_SKIN.light).scheme, 'light');
});

test('theme files round-trip and reject unsafe or malformed content', () => {
  const skin = normalizeSkin(sample());
  assert.deepEqual(normalizeSkin(JSON.parse(JSON.stringify(exportSkin(skin)))), skin);
  assert.equal(exportSkin(skin).format, 'gal-studio-theme');
  assert.throws(() => normalizeSkin(sample({ id: BUILTIN_SKINS[0].id })), /内置主题重复/);
  assert.throws(() => normalizeSkin(sample({ id: 'Bad ID' })), /主题 ID/);
  assert.throws(() => normalizeSkin(sample({ format: 'other' })), /不是Agentic-Galhub/);
  assert.throws(() => normalizeSkin(sample({ colors: { ...BUILTIN_SKINS[0].colors, accent: 'red;background:url(x)' } })), /#RRGGBB/);
  assert.throws(() => normalizeSkin(sample({ fontUi: "x';}body{" })), /字体/);
  assert.throws(() => normalizeSkin(sample({ radius: 99 })), /圆角/);
  assert.throws(() => normalizeSkin(sample({ backdrop: { image: 'https://example.com/a.png' } })), /背景图片/);
  assert.throws(() => normalizeSkin(sample({ backdrop: { image: 'data:image/svg+xml;base64,PHN2Zz4=' } })), /背景图片/);
  assert.equal(normalizeSkin(sample({ name: '<b>粗体</b>' })).name, 'b粗体/b');
  assert.equal(normalizeSkin(sample({ backdrop: { image: 'data:image/png;base64,iVBORw0KGgo=', dim: 0.5 } })).backdrop.dim, 0.5);
});

test('variables only expose validated values', () => {
  const vars = skinVariables(normalizeSkin(sample()));
  for (const [key, value] of Object.entries(vars)) { assert.match(key, /^--[a-z0-9-]+$/); assert.equal(typeof value, 'string'); assert.doesNotMatch(value, /[<>{}]/); }
  assert.equal(vars['--backdrop'], 'none');
});

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = hex => rgb(hex).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + [0.2126, 0.7152, 0.0722][i] * c, 0);
const contrast = (a, b) => { const [high, low] = [luminance(a), luminance(b)].sort((p, q) => q - p); return Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100; };
const mix = mixHex; // 与样式表一样用 oklab 混色，避免测试自己算出另一种底色

test('built-in skins keep every text role readable on its own surfaces', () => {
  for (const skin of BUILTIN_SKINS) {
    const c = skin.colors;
    const roles = { '正文/面板': [c.text, c.panel], '正文/卡片': [c.text, c.card], '次要文字/面板': [c.muted, c.panel], '强调色上的文字/强调色': [c.accentInk, c.accent], '错误色/面板': [c.danger, c.panel], '成功色/面板': [c.success, c.panel] };
    for (const [role, [fg, bg]] of Object.entries(roles)) {
      const ratio = contrast(fg, bg);
      assert.ok(ratio >= 4.5, skin.id + ' ' + role + ' 只有 ' + ratio + ':1（' + fg + ' 在 ' + bg + ' 上）');
    }
    // 强调色被当作文字颜色时用 --accent-safe：它要连强调色压出来的选中 / 悬停底色一起扛住。
    const safe = skinVariables(skin)['--accent-safe'];
    for (const [label, surface] of Object.entries({ 面板: c.panel, 卡片: c.card, 选中底色: mix(c.accent, c.card, 0.2), 悬停底色: mix(c.accent, c.card, 0.12) })) {
      const ratio = contrast(safe, surface);
      assert.ok(ratio >= 4.5, skin.id + ' 的 --accent-safe ' + safe + ' 在' + label + ' ' + surface + ' 上只有 ' + ratio + ':1');
    }
    // 主按钮是强调色渐变填充，里面的字必须压得住两种填充色。
    const ink = skinVariables(skin)['--accent-ink'];
    for (const surface of [c.accent, mix(c.accent, c.accent2, 0.7)]) {
      const ratio = contrast(ink, surface);
      assert.ok(ratio >= 4.5, skin.id + ' 的 --accent-ink ' + ink + ' 在 ' + surface + ' 上只有 ' + ratio + ':1');
    }
  }
});

test('mixHex mixes in the same oklab space the stylesheets use', () => {
  assert.equal(mixHex('#f39bc2', '#1a1724', 1), '#f39bc2', '100% 必须原样返回上层色');
  assert.equal(mixHex('#f39bc2', '#1a1724', 0), '#1a1724', '0% 必须原样返回底层色');
  const grey = mixHex('#ffffff', '#000000', 0.5);
  assert.match(grey, /^#([0-9a-f]{2})\1\1$/, '灰阶三通道必须一致且不越界：' + grey);
  const channel = parseInt(grey.slice(1, 3), 16);
  // 之前把正向矩阵抄错一行时，这里会算出 #f86400 这种偏橙色。
  assert.ok(channel > 0x50 && channel < 0x78, 'oklab 中灰应暗于 sRGB 的 #808080：' + grey);
});

test('readableAccent hits the 5:1 margin and leaves already-safe accents alone', () => {
  // 荧光绿写在纸上：必须压暗到内部余量 5:1，而不是原样输出。
  const neon = readableAccent('#22ff88', '#33443c', ['#fffefa', '#f8fbf5']);
  assert.ok(contrast(neon, '#fffefa') >= 5, '荧光绿被压暗后仍不够可读：' + neon);
  assert.notEqual(neon, '#22ff88');
  // 4.78:1 够 WCAG 但不到留的余量，会被压暗一档；本来就够深的强调色保持原样。
  assert.notEqual(readableAccent('#457a5e', '#33443c', ['#fffefa', '#f8fbf5']), '#457a5e');
  assert.equal(readableAccent('#3d6f53', '#33443c', ['#fffefa', '#f8fbf5']), '#3d6f53');
  assert.equal(readableAccent('#f39bc2', '#efe8f4', ['#1a1724', '#231f31']), '#f39bc2');
});

test('readableInk keeps buttons legible and respects author choices', () => {
  // 强调色填充上的墨色够用就不动它。
  assert.equal(readableInk('#2b0f1f', '#f39bc2', '#c9b6f0'), '#2b0f1f');
  // 荧光绿填充配白字（1.2:1）必须换成近黑。
  const ink = readableInk('#f6fbf7', '#22ff88', '#22ff88');
  assert.ok(contrast(ink, '#22ff88') >= 4.5, '兜底墨色仍然不够：' + ink);
});

test('preferences persist, toggle by scheme and survive corrupt storage', () => {
  const storage = memory({ 'gal-studio-theme': 'light' });
  let state = readSkinState(storage);
  assert.equal(state.activeId, DEFAULT_SKIN.light, 'legacy light preference is honoured');
  state = toggleScheme(state); assert.equal(findSkin(state, state.activeId).scheme, 'dark');
  const custom = normalizeSkin(sample({ scheme: 'light', id: 'my-light' }));
  state = activate(installSkin(state, custom), 'my-light');
  state = toggleScheme(toggleScheme(state)); assert.equal(state.activeId, 'my-light', 'toggle returns to the preferred light skin');
  assert.ok(writeSkinState(storage, state));
  assert.equal(storage.map.get('gal-studio-theme'), 'light');
  assert.equal(readSkinState(storage).activeId, 'my-light');
  state = removeSkin(state, 'my-light'); assert.equal(state.activeId, DEFAULT_SKIN.light);
  const broken = readSkinState(memory({ 'gal-studio-skins': '{oops', 'gal-studio-skin-pair': '[' }));
  assert.deepEqual(broken.custom, []); assert.deepEqual(broken.pair, DEFAULT_SKIN);
  const tampered = readSkinState(memory({ 'gal-studio-skins': JSON.stringify([{ id: 'x' }, sample()]) }));
  assert.deepEqual(tampered.custom.map(s => s.id), ['shared-theme'], 'invalid stored entries are skipped');
  assert.equal(findSkin(tampered, 'missing').id, BUILTIN_SKINS[0].id);
  let full = { custom: [], pair: { ...DEFAULT_SKIN }, activeId: DEFAULT_SKIN.dark };
  for (let i = 0; i < MAX_CUSTOM_SKINS; i++) full = installSkin(full, normalizeSkin(sample({ id: 'skin-' + i })));
  assert.throws(() => installSkin(full, normalizeSkin(sample({ id: 'one-more' }))), /最多/);
  assert.equal(installSkin(full, normalizeSkin(sample({ id: 'skin-3', name: '覆盖' }))).custom.length, MAX_CUSTOM_SKINS, 'reinstalling replaces in place');
});

test('command palette matches labels and keywords', () => {
  const commands = [{ label: '导出游戏 HTML', keywords: 'export' }, { label: '主题工坊', keywords: 'theme skin' }, { label: '前往 · 素材库', keywords: 'assets' }];
  assert.equal(matchCommands(commands, '').length, 3);
  assert.deepEqual(matchCommands(commands, 'SKIN').map(c => c.label), ['主题工坊']);
  assert.deepEqual(matchCommands(commands, '素材').map(c => c.label), ['前往 · 素材库']);
  assert.deepEqual(matchCommands(commands, 'export html').map(c => c.label), ['导出游戏 HTML']);
  assert.equal(matchCommands(commands, 'nothing').length, 0);
});

test('editor shell keeps every control id the app binds to', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');
  for (const id of ['project-select', 'theme-toggle', 'save-all-button', 'connection-label', 'access-identity', 'access-button', 'logout-button', 'settings-button', 'export-original-button', 'export-button', 'new-project-button', 'start-button', 'advance-button', 'player-action', 'manual-button', 'fork-button', 'empty-manual-button', 'empty-character-button', 'empty-import-button', 'rail-advanced-anchor', 'game-controls', 'previous-line', 'next-line', 'autoplay-button', 'sound-button', 'dynamic-portraits-button', 'project-save-indicator', 'quicksave-button', 'quickload-button', 'fullscreen-button', 'publish-preview-button', 'modal', 'modal-close', 'toast', 'command-palette', 'command-input', 'command-list', 'theme-studio-button', 'command-button', 'shortcuts-button'])
    assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /<script src="\/skin-boot\.js"><\/script>/);
  const panes = [...html.matchAll(/data-pane="([a-z0-9-]+)"/g)].map(m => m[1]);
  assert.deepEqual(panes, ['story', 'script', 'stage', 'ui', 'assets', 'data', 'workflows']);
});

test('brand RGBA icons, login branding and manual character portrait upload work without external models', async t => {
  for (const name of ['brand-icon.png', 'brand-emblem.png', 'brand-logo.png']) {
    const bytes = await readFile(new URL('../web/' + name, import.meta.url));
    const alpha = inspectPngAlpha(bytes);
    assert.ok(alpha && alpha.transparentPixels > 0, name + ' must retain transparent RGBA background');
  }
  const dir = await mkdtemp(join(tmpdir(), 'studio-ux-'));
  const app = await createApp({ dataDir: dir });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  t.after(async () => { app.queue.stop(); await new Promise(r => app.server.close(r)); await rm(dir, { recursive: true, force: true }); });
  const base = 'http://127.0.0.1:' + app.server.address().port;

  // Unauthenticated login screen can load brand logo & favicons cleanly
  for (const assetPath of ['/favicon.svg', '/brand-icon.png', '/brand-emblem.png', '/brand-logo.png']) {
    const res = await globalThis.fetch(base + assetPath);
    assert.equal(res.status, 200, assetPath);
  }

  // Authenticated manual author can create a character and bind local PNG portrait + expression variant directly
  const boot = await (await authFetch(base + '/api/bootstrap')).json();
  const csrfHeaders = { 'Content-Type': 'application/json', 'X-Studio-Token': boot.token };
  const projectId = boot.projects[0].id;
  let project = await (await authFetch(base + '/api/projects/' + projectId)).json();
  const charId = project.characters[0].id;
  const iconBase64 = (await readFile(new URL('../web/brand-icon.png', import.meta.url))).toString('base64');

  const resBase = await authFetch(base + '/api/projects/' + projectId + '/library-upload', {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ revision: project.revision, scope: 'common', chapterId: null, kind: 'portrait', characterId: charId, assetName: '主立绘', filename: 'heroine.png', base64: iconBase64 })
  });
  assert.equal(resBase.status, 200);
  project = await resBase.json();
  assert.ok(project.characters[0].portrait?.filename, 'base portrait bound directly on character');
  assert.ok(project.characters[0].portrait?.alpha?.transparentPixels > 0, 'PNG alpha metadata inspected on upload');

  const resVar = await authFetch(base + '/api/projects/' + projectId + '/library-upload', {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ revision: project.revision, scope: 'common', chapterId: null, kind: 'portrait', characterId: charId, variant: { id: 'var_smile', label: '微笑' }, assetName: '微笑差分', filename: 'smile.png', base64: iconBase64 })
  });
  assert.equal(resVar.status, 200);
  project = await resVar.json();
  assert.equal(project.characters[0].portraitVariants?.length, 1);
  assert.equal(project.characters[0].portraitVariants[0].label, '微笑');
});
