import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { Store } from '../server/store.mjs';
import { fontLibrary, fontBytes, importFont, updateFont, validateFont, validateTypography } from '../server/fonts.mjs';
import { typographyStyle, DEFAULT_TYPOGRAPHY } from '../web/typography.mjs';
import { resolveStage } from '../web/staging.mjs';
import { createProject, addManualTurn, composeStage, forkSession, EXAMPLE } from '../server/engine.mjs';
import { exportHtml } from '../server/export.mjs';
import {createApp,fetch} from './helpers/auth.mjs';

const scene = { title: '字体验收', location: '海边', lines: [{ speaker: 'narrator', text: '星光落在你的眼底。' }], choices: ['继续', '等待'], stateDelta: {}, media: {} };
const composition = typography => ({ actors: [], background: null, bgm: null, sfx: null, bgmVolume: 0.5, sfxVolume: 0.5, dialogueOpacity: 0.5, typography });

test('typography validates all fields, keeps legacy defaults and uses the same scalable renderer', () => {
  assert.deepEqual(validateTypography({}), DEFAULT_TYPOGRAPHY);
  for (const bad of [{ fontSize: 0 }, { speakerSize: 49 }, { weight: '700' }, { lineHeight: Infinity }, { letterSpacing: 9 }, { strokeWidth: -1 }, { color: 'red;display:none' }, { fontId: '../x' }, { align: 'justify' }, { italic: 1 }]) assert.throws(() => validateTypography(bad));
  const typography = validateTypography({ fontId: 'noto-serif-sc', fontSize: 32, speakerSize: 24, weight: 700, lineHeight: 2, letterSpacing: 1.5, italic: true, color: '#123456', speakerColor: '#654321', strokeWidth: 1, strokeColor: '#ffffff', align: 'center' });
  const style = typographyStyle(typography);
  assert.ok(style.includes('font-size:max(11px,2.5cqw)')); assert.ok(style.includes('font-family:"gal-noto-serif-sc"'));
  assert.ok(style.includes('font-weight:700')); assert.ok(style.includes('text-align:center')); assert.ok(style.includes('color:#123456'));
  assert.ok(typographyStyle(typography, true).includes('font-size:max(11px,1.875cqw)'));
  const inherited = resolveStage([{ composition: composition(typography) }, { assets: {} }], 1);
  assert.deepEqual(inherited.typography, typography);
  assert.equal(resolveStage([{ assets: {} }], 0).typography, undefined);
});

test('font parser rejects extension mismatches, truncated tables and invalid WOFF sizes', () => {
  assert.throws(() => validateFont(Buffer.from('<script>bad code</script>'), '.ttf'));
  const bad = Buffer.alloc(28); bad.writeUInt32BE(0x10000); bad.writeUInt16BE(1, 4); bad.writeUInt32BE(100, 20);
  assert.throws(() => validateFont(bad, '.ttf'), /不完整/);
  const woff = Buffer.alloc(44); woff.write('wOFF'); woff.writeUInt32BE(1000, 8);
  assert.throws(() => validateFont(woff, '.woff'), /不完整/);
});

test('built-in font hashes, import deduplication, editable metadata, archive and restart persist', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gal-fonts-')), store = new Store(root); await store.init();
  try {
    const initial = await fontLibrary(store); assert.equal(initial.length, 3);
    for (const font of initial.filter(f => f.builtin)) { const bytes = await fontBytes(store, font); assert.equal(bytes.length, font.bytes); validateFont(bytes, '.ttf'); assert.ok(font.licenseText.includes('SIL OPEN FONT LICENSE')); }
    const builtin = initial.find(f => f.id === 'noto-sans-sc'), bytes = await fontBytes(store, builtin);
    const payload = { filename: '../../font.ttf', name: '我的字体', category: '剧情', base64: bytes.toString('base64'), licenseText: builtin.licenseText, embed: true };
    const imported = await importFont(store, payload);
    assert.ok(imported.url.startsWith('/fonts/font-')); assert.ok(!imported.filename.includes('/'));
    await assert.rejects(importFont(store, payload), /已经/);
    const edited = await updateFont(store, imported.id, { name: '对白字体', category: '正文', archived: true });
    assert.equal(edited.id, imported.id); assert.equal(edited.name, '对白字体'); assert.equal(edited.archived, true);
    assert.equal((await fontBytes(store, edited)).length, bytes.length);
    await updateFont(store, 'noto-sans-sc', { name: '内置黑体', embed: false, licenseText: 'tampered', category: '常用' });
    const restored = await fontLibrary(new Store(root));
    assert.equal(restored.find(f => f.id === imported.id).archived, true);
    assert.equal(restored.find(f => f.id === 'noto-sans-sc').embed, true);
    assert.equal(restored.find(f => f.id === 'noto-sans-sc').licenseText, builtin.licenseText);
    await updateFont(store, imported.id, { archived: false, embed: false, licenseText: '' });
    await assert.rejects(updateFont(store, imported.id, { embed: true }), /授权/);
    await assert.rejects(importFont(store, null), /资料/);
    await assert.rejects(updateFont(store, imported.id, { archived: 'true' }), /设置/);
    await writeFile(join(root, 'fonts', imported.filename), 'corrupted');
    await assert.rejects(fontBytes(store, imported), /校验/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('saved typography survives reload and forks; export embeds only used fonts with licenses', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gal-font-export-')), store = new Store(root); await store.init();
  try {
    let p = await createProject(store, EXAMPLE); const sessionId = p.sessions[0].id;
    p = await addManualTurn(store, p.id, { revision: p.revision, sessionId, scene }); const turnId = p.sessions[0].frames[0].id;
    const style = validateTypography({ fontId: 'noto-serif-sc', fontSize: 34, lineHeight: 2, color: '#654321' });
    p = await composeStage(store, p.id, { revision: p.revision, sessionId, turnId, composition: composition(style) }, []);
    p = await forkSession(store, p.id, { revision: p.revision, sessionId, index: 0, name: '字体分支' });
    p = await composeStage(store, p.id, { revision: p.revision, sessionId, turnId, composition: composition({ fontId: 'system' }) }, []);
    const raw = await new Store(root).get('projects', p.id);
    await updateFont(store, 'noto-serif-sc', { archived: true });
    const html = await exportHtml(store, raw, p.sessions[1].id);
    assert.ok(html.includes('font-family:"gal-noto-serif-sc";src:url(data:font/ttf;base64,'));
    assert.ok(!html.includes('font-family:"gal-noto-sans-sc";src:'));
    assert.ok(html.includes('SIL OPEN FONT LICENSE')); assert.ok(html.includes(typographyStyle.toString()));
    const dataStart = html.indexOf('<script type="application/json" id="story-data">') + '<script type="application/json" id="story-data">'.length;
    const data = JSON.parse(html.slice(dataStart, html.indexOf('</script>', dataStart)));
    assert.deepEqual(data.frames[0].composition.typography, style);
    const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
    new Script(script);
    assert.ok(!(await exportHtml(store, raw, sessionId)).includes('@font-face'));
    await assert.rejects(composeStage(store, p.id, { revision: p.revision, sessionId, turnId, composition: composition({ fontId: 'unknown' }) }, []), /字体库/);
    const builtin = (await fontLibrary(store)).find(f => f.id === 'noto-sans-sc');
    const imported = await importFont(store, { filename: 'local.ttf', name: '仅预览', base64: (await fontBytes(store, builtin)).toString('base64') });
    p = await composeStage(store, p.id, { revision: p.revision, sessionId, turnId, composition: composition({ fontId: imported.id }) }, []);
    await assert.rejects(exportHtml(store, await store.get('projects', p.id), sessionId), /仅限本机预览/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('HTTP font library protects mutations, serves local fonts and reopens saved configuration', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gal-font-http-')); let app;
  const start = async () => { app = await createApp({ dataDir: root, seedExample: false }); await new Promise(r => app.server.listen(0, '127.0.0.1', r)); return 'http://127.0.0.1:' + app.server.address().port; };
  const stop = async () => { await new Promise(r => app.server.close(r)); app = null; };
  try {
    let base = await start(); const boot = await (await fetch(base + '/api/bootstrap')).json();
    assert.equal(boot.capabilities.typography, true); assert.equal(boot.fonts.length, 3);
    assert.equal((await fetch(base + '/api/fonts/noto-sans-sc', { method: 'PUT', body: '{}' })).status, 403);
    const headers = { 'X-Studio-Token': boot.token, 'Content-Type': 'application/json' };
    const changed = await fetch(base + '/api/fonts/noto-sans-sc', { method: 'PUT', headers, body: JSON.stringify({ name: '常用黑体', archived: true }) });
    assert.equal(changed.status, 200);
    const bad = await fetch(base + '/api/fonts', { method: 'POST', headers, body: JSON.stringify({ filename: 'evil.exe', base64: 'YWJjZA==', name: 'bad' }) }); assert.equal(bad.status, 400);
    const response = await fetch(base + '/fonts/noto-sans-sc'); assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'font/ttf'); assert.ok((await response.arrayBuffer()).byteLength > 1000);
    for (const path of ['/fonts.mjs', '/typography.mjs']) assert.equal((await fetch(base + path)).status, 200);
    assert.ok((await fetch(base)).headers.get('content-security-policy').includes("font-src 'self' data:"));
    await stop(); base = await start(); const reloaded = await (await fetch(base + '/api/fonts')).json();
    assert.equal(reloaded.fonts.find(f => f.id === 'noto-sans-sc').name, '常用黑体');
    assert.equal(reloaded.fonts.find(f => f.id === 'noto-sans-sc').archived, true);
  } finally { if (app) await stop(); await rm(root, { recursive: true, force: true }); }
});
