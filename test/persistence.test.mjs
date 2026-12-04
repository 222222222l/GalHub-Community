import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRecovery, restorePosition } from '../web/persistence.mjs';
import { workspaceOptions } from '../server/workspace.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import { EXAMPLE } from '../server/engine.mjs';

const storage = () => { const values = new Map(); return { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }; };
const frame = id => ({ id, scene: { lines: [{ text: '第一句' }, { text: '第二句' }] } });
const project = { sessions: [{ id: 'main', frames: [frame('one'), frame('two')] }, { id: 'branch', frames: [frame('three')] }] };

test('refresh recovers project, branch, exact turn, line, pane and mode', () => {
  const disk = storage(), first = createRecovery(disk, 'workspace');
  first.write('active-project', 'novel');
  first.write('position:novel', { sessionId: 'branch', turnId: 'three', line: 1, mode: 'live', pane: 'script' });
  const afterRefresh = createRecovery(disk, 'workspace');
  assert.equal(afterRefresh.read('active-project'), 'novel');
  assert.deepEqual(restorePosition(project, afterRefresh.read('position:novel')), { sessionId: 'branch', index: 0, line: 1, mode: 'live', pane: 'script' });
  assert.equal(restorePosition(project, { sessionId: 'main', turnId: 'one' }).index, 0);
});

test('deleted turns, missing branches, invalid positions and corrupt browser data recover safely', () => {
  assert.deepEqual(restorePosition(project, { sessionId: 'deleted', turnId: 'missing', line: 999, mode: 'bad', pane: 'bad' }), { sessionId: 'main', index: 1, line: 0, mode: 'create', pane: 'story' });
  assert.equal(restorePosition(project, { sessionId: 'main', turnId: 'one', line: 999 }).line, 1);
  assert.equal(restorePosition(project, { sessionId: 'main', turnId: 'one', line: -5 }).line, 0);
  const disk = storage(); disk.setItem('gal-studio:x:broken', '{');
  assert.equal(createRecovery(disk, 'x').read('broken'), null);
  assert.equal(restorePosition({ sessions: [{ id: 'empty', frames: [] }] }, null).index, 0);
});

test('drafts survive refresh, isolate workspaces and disappear only when explicitly removed', () => {
  const disk = storage(), first = createRecovery(disk, 'A');
  const script = { title: '未完成修改', script: 'narrator | 保留我' };
  const stage = { stage: { actors: [{ id: 'mio', x: 31, rotation: 10 }] }, revision: 4 };
  first.write('script:p/s/t', script); first.write('stage:p/s/t', stage);
  assert.deepEqual(createRecovery(disk, 'A').read('script:p/s/t'), script);
  assert.deepEqual(createRecovery(disk, 'A').read('stage:p/s/t'), stage);
  assert.equal(createRecovery(disk, 'B').read('script:p/s/t'), null);
  first.remove('script:p/s/t'); assert.equal(first.read('script:p/s/t'), null);
  assert.deepEqual(first.read('stage:p/s/t'), stage);
});

test('browser quota and access failures never report successful draft saves', () => {
  let warnings = 0;
  const recovery = createRecovery({ getItem() { throw Error('blocked'); }, setItem() { throw Error('quota'); }, removeItem() { throw Error('blocked'); } }, 'x', () => warnings++);
  assert.equal(recovery.read('x'), null); assert.equal(recovery.write('x', {}), false); assert.equal(recovery.remove('x'), false); assert.equal(warnings, 1);
});

test('startup uses a stable local workspace and respects explicit environment overrides', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gal-workspace-'));
  try {
    assert.deepEqual(await workspaceOptions(root, {}), { dataDir: join(root, '.data'), authDir:join(root,'config/auth'), port: 4310 });
    await writeFile(join(root, 'workspace.local.json'), JSON.stringify({ dataDir: 'my-work', port: 14310 }));
    assert.deepEqual(await workspaceOptions(root, {}), { dataDir: join(root, 'my-work'), authDir:join(root,'config/auth'), port: 14310 });
    assert.deepEqual(await workspaceOptions(root, { GAL_STUDIO_DATA_DIR: 'override', PORT: '15310' }), { dataDir: join(root, 'override'), authDir:join(root,'config/auth'), port: 15310 });
    assert.equal((await workspaceOptions(root,{GAL_STUDIO_AUTH_DIR:'private-auth'})).authDir,join(root,'private-auth'));
    await assert.rejects(workspaceOptions(root, { PORT: 'broken' }), /配置无效/);
    await writeFile(join(root, 'workspace.local.json'), '{');
    await assert.rejects(workspaceOptions(root, {}), /无法读取/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('saved script and media remain available after a full server restart; frontend modules are served', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gal-restart-')); let app;
  const start = async () => { app = await createApp({ dataDir: root, seedExample: false }); await new Promise(r => app.server.listen(0, '127.0.0.1', r)); return 'http://127.0.0.1:' + app.server.address().port; };
  const stop = async () => { await new Promise(r => app.server.close(r)); app = null; };
  try {
    let base = await start();
    let boot = await (await fetch(base + '/api/bootstrap')).json();
    const mutate = async (path, body) => { const r = await fetch(base + '/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Studio-Token': boot.token }, body: JSON.stringify(body) }); const data = await r.json(); assert.ok(r.ok, JSON.stringify(data)); return data; };
    let p = await mutate('/projects', EXAMPLE); const id = p.id, sessionId = p.sessions[0].id;
    p = await mutate('/projects/' + id + '/manual', { revision: p.revision, sessionId, scene: { title: '持久化镜头', location: '海边', lines: [{ speaker: 'narrator', text: '刷新以后，这段剧本应该还在。' }], choices: ['继续', '停留'], stateDelta: {}, media: {} } });
    const turnId = p.sessions[0].frames[0].id;
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';
    p = await mutate('/projects/' + id + '/upload', { revision: p.revision, sessionId, turnId, kind: 'background', filename: 'test.png', base64: png });
    const before = await readFile(app.store.file('projects', id), 'utf8');
    await stop(); base = await start(); boot = await (await fetch(base + '/api/bootstrap')).json();
    assert.equal(boot.storage.path, root); assert.equal(boot.projects[0].id, id);
    const restored = await (await fetch(base + '/api/projects/' + id)).json();
    assert.equal(restored.sessions[0].frames[0].scene.lines[0].text, '刷新以后，这段剧本应该还在。');
    const assets = await (await fetch(base + '/api/assets')).json(); assert.equal(assets.items.length, 1);
    assert.ok((await fetch(base + assets.items[0].asset.url)).ok);
    for (const file of ['/app.mjs', '/assets.mjs', '/staging.mjs', '/persistence.mjs']) { const r = await fetch(base + file); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /javascript/); }
    assert.equal(await readFile(app.store.file('projects', id), 'utf8'), before);
  } finally { if (app) await stop(); await rm(root, { recursive: true, force: true }); }
});
