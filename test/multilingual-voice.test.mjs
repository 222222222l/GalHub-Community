import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/store.mjs';
import { createProject, addManualTurn, attachDialogueVoice, saveDialogueTexts, projectState } from '../server/engine.mjs';
import { exportHtml } from '../server/export.mjs';
import { exportProjectPackage, inspectProjectPackage } from '../server/project-package.mjs';
import { createCatalog } from '../cloud/gcp/catalog.mjs';

function makeTinyWav(freq = 440) {
  const sr = 8000, n = 400, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * freq * i / sr) * 8000), 44 + i * 2);
  return buf;
}

test('multilingual dialogue texts and dual zh/ja voice variants survive .galgame package inspection and HTML export', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gal-ml-'));
  try {
    const store = new Store(dir); await store.init();
    let project = await createProject(store, {
      title: '双语测试作', premise: '测试中日双语字幕与音轨切换',
      characters: [{ id: 'freya', name: '芙蕾雅', role: '炼金师', appearance: '银发精灵', color: '#d8b67b' }]
    });
    const charId = project.characters[0].id;
    const sessionId = project.sessions[0].id;
    project = await addManualTurn(store, project.id, {
      revision: project.revision, sessionId,
      scene: {
        title: '第一幕', location: '魔药店 · 柜台',
        lines: [{ speaker: charId, text: '这瓶真话水绝对不是为你调的！' }],
        choices: [{ label: '接过药瓶喝下' }, { label: '笑着反问她' }],
        media: {}, stateDelta: {}
      }
    });
    const turnId = project.sessions[0].frames[0].id;
    const putWav = async buf => {
      const h = createHash('sha256').update(buf).digest('hex');
      const filename = `${h}.wav`;
      await writeFile(join(store.root, 'assets', filename), buf);
      return { filename, hash: h, mime: 'audio/wav', bytes: buf.length, url: '/assets/' + filename, source: 'test' };
    };
    const zhAsset = await putWav(makeTinyWav(440));
    const jaAsset = await putWav(makeTinyWav(660));
    const saved = await store.transaction(project.id, project.revision, p => {
      attachDialogueVoice(p, sessionId, turnId, 0, zhAsset, { language: 'zh', text: '这瓶真话水绝对不是为你调的！', caption: '傲娇年轻女声' });
      attachDialogueVoice(p, sessionId, turnId, 0, jaAsset, { language: 'ja', text: 'この真実の薬、あんたのために調合したわけじゃないんだから！', caption: 'ツンデレな若い女性' });
    });
    project = await saveDialogueTexts(store, project.id, {
      revision: saved.project.revision,
      items: [{
        sessionId, turnId, lineIndex: 0,
        sourceLine: { speaker: charId, text: '这瓶真话水绝对不是为你调的！' },
        draft: {
          lineText: '这瓶真话水绝对不是为你调的！', speaker: charId, selected: true,
          sourceLanguage: 'zh', captionLanguage: 'ja', captionSource: '傲娇', captionJa: 'ツンデレな若い女性',
          variants: { zh: '这瓶真话水绝对不是为你调的！', ja: 'この真実の薬、あんたのために調合したわけじゃないんだから！', en: '' },
          speakerVariants: { zh: '芙蕾雅', ja: 'フレイヤ' },
          locationVariants: { zh: '魔药店 · 柜台', ja: 'ポーション店・カウンター' },
          titleVariants: { zh: '双语测试作', ja: 'バイリンガル試作' },
          choiceVariants: { zh: ['接过药瓶喝下'], ja: ['小瓶を受け取って飲む'] }
        }
      }]
    });

    const raw = await store.get('projects', project.id);
    const frame = projectState(raw.sessions[0]).frames[0];
    assert.equal(frame.voices[0].asset.filename, zhAsset.filename);
    assert.equal(frame.voices[0].variants.zh.asset.filename, zhAsset.filename);
    assert.equal(frame.voices[0].variants.ja.asset.filename, jaAsset.filename);

    const pkg = await exportProjectPackage(store, raw);
    const inspected = await inspectProjectPackage(store, pkg);
    assert.equal(inspected.summary.assets, 2);

    const html = await exportHtml(store, raw, sessionId, { options: { voiceAudio: { format: 'original' } } });
    assert.ok(html.includes(zhAsset.filename), 'zh voice asset embedded');
    assert.ok(html.includes(jaAsset.filename), 'ja voice asset embedded');
    assert.ok(html.includes('フレイヤ'), 'localized ja speaker exported');
    assert.ok(html.includes('小瓶を受け取って飲む'), 'localized ja choice exported');
    assert.ok(html.includes('lang-toggle') && html.includes('中字日配'), 'language switcher embedded');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('catalog active-work quota excludes withdrawn works during rotation', async () => {
  let state = { games: {}, likes: {}, favorites: {} };
  const blobs = new Map();
  const storage = {
    async read() { return structuredClone(state); },
    async update(fn) { const next = structuredClone(state); const out = await fn(next.games, next); state = next; return out; },
    async metadata(k) { const b = blobs.get(k); return b ? { size: b.length, generation: '1' } : null; },
    async bytes(k) { return blobs.get(k) || null; },
    async remove(k) { blobs.delete(k); },
    async session(k) { return 'https://example.test/upload/' + encodeURIComponent(k); }
  };
  const catalog = createCatalog(storage, 'https://play.example.test');
  const body = Buffer.from('<!doctype html><title>ok</title>');
  const { createHash } = await import('node:crypto');
  const sha = createHash('sha256').update(body).digest('hex');

  for (let i = 0; i < 12; i++) {
    const r = await catalog.begin('owner-1', { projectId: 'p-' + i, revision: 1, title: 'W' + i, authorName: 'A', description: '', genre: 'visual-novel', language: 'zh-CN', rightsConfirmed: true, size: body.length, sha256: sha, releaseId: sha }, { wholeWork: true, origin: 'https://cat.example.test' });
    blobs.set(`releases/${r.id}/${r.version}.html`, body);
    await catalog.finish(r.id, r.version, 'owner-1');
    await catalog.change(r.id, r.version, 'approve');
    if (i < 3) await catalog.change(r.id, r.version, 'withdraw');
  }
  // 9 active works remaining (< 12), so staging 10th active work must succeed despite 12 total records
  const r12 = await catalog.begin('owner-1', { projectId: 'p-12', revision: 1, title: 'W12', authorName: 'A', description: '', genre: 'visual-novel', language: 'zh-CN', rightsConfirmed: true, size: body.length, sha256: sha, releaseId: sha }, { wholeWork: true, origin: 'https://cat.example.test' });
  assert.ok(r12.id);
});
