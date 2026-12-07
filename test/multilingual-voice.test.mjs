import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/store.mjs';
import { createProject, addManualTurn, attachDialogueVoice, saveDialogueTexts, configureGameUI, projectState } from '../server/engine.mjs';
import { runInNewContext } from 'node:vm';
import { playerDOM } from '../scripts/test-support/player-dom.mjs';
import { runPublishedGame } from '../web/published-game.mjs';
import { createGameUIActions } from '../web/game-ui-actions.mjs';
import { mountGameUI } from '../web/game-ui-player.mjs';
import { makeGalgameUIDesignPreset } from '../web/ui-design-presets.mjs';
import { resolveStage, actorStyle, dialogueStyle, createPortraitStage, dynamicModelForActor, audioAssetVolume, voicePlaybackVolume } from '../web/staging.mjs';
import { typographyStyle } from '../web/typography.mjs';
import { createDialogueAudio } from '../web/voice-player.mjs';
import { createAudioLayers } from '../web/audio-layers.mjs';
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

test('trilingual zh/ja/en player switches title, subtitle, menu buttons, HUD, submenus, credits and voices', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gal-ml3-'));
  try {
    const store = new Store(dir); await store.init();
    let project = await createProject(store, {
      title: '三语测试作', premise: '测试中英日全套界面与声优切换',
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
    const enAsset = await putWav(makeTinyWav(880));
    const saved = await store.transaction(project.id, project.revision, p => {
      attachDialogueVoice(p, sessionId, turnId, 0, zhAsset, { language: 'zh', text: '这瓶真话水绝对不是为你调的！' });
      attachDialogueVoice(p, sessionId, turnId, 0, jaAsset, { language: 'ja', text: 'この真実の薬、あんたのためじゃないから！' });
      attachDialogueVoice(p, sessionId, turnId, 0, enAsset, { language: 'en', text: 'I did NOT brew this truth serum for you!' });
    });
    project = await saveDialogueTexts(store, project.id, {
      revision: saved.project.revision,
      items: [{
        sessionId, turnId, lineIndex: 0,
        sourceLine: { speaker: charId, text: '这瓶真话水绝对不是为你调的！' },
        draft: {
          lineText: '这瓶真话水绝对不是为你调的！', speaker: charId, selected: true, sourceLanguage: 'zh', captionLanguage: 'ja',
          variants: { zh: '这瓶真话水绝对不是为你调的！', ja: 'この真実の薬、あんたのためじゃないから！', en: 'I did NOT brew this truth serum for you!' },
          speakerVariants: { zh: '芙蕾雅', ja: 'フレイヤ', en: 'Freya' },
          locationVariants: { zh: '魔药店 · 柜台', ja: 'ポーション店', en: 'Potion Shop' },
          titleVariants: { zh: '三语测试作', ja: 'トリリンガル試作', en: 'Trilingual Demo' },
          choiceVariants: { zh: ['接过药瓶喝下', '笑着反问她'], ja: ['飲んでみる', '笑って聞き返す'], en: ['Take a sip', 'Tease her back'] }
        }
      }]
    });
    const uiPreset = makeGalgameUIDesignPreset('velvet-gilt', '三语测试作');
    uiPreset.screens.title.elements.push({ id: 'design-subtitle', kind: 'text', label: '中文副标题', action: null, asset: null, visible: true, x: 5, y: 24, width: 35, height: 6, z: 3, opacity: 1 });
    project = await configureGameUI(store, project.id, {
      revision: project.revision,
      config: {
        ...uiPreset,
        enabled: true,
        title: {
          enabled: true, text: '三语测试作', subtitle: '中文副标题',
          titleVariants: { zh: '三语测试作', ja: 'トリリンガル試作', en: 'Trilingual Demo' },
          subtitleVariants: { zh: '中文副标题', ja: '日本語サブタイトル', en: 'English Subtitle' }
        },
        menus: {
          width: 82, height: 86, slots: 4, autoSeconds: 3, credits: '中文制作名单',
          creditsVariants: { zh: '中文制作名单', ja: '日本語クレジット', en: 'English Credits' }
        }
      }
    }, []);

    const raw = await store.get('projects', project.id);
    const pkg = await exportProjectPackage(store, raw);
    const inspected = await inspectProjectPackage(store, pkg);
    assert.equal(inspected.summary.assets, 3);
    assert.equal(inspected.project.gameUI.title.titleVariants.en, 'Trilingual Demo');
    assert.equal(inspected.project.gameUI.menus.creditsVariants.en, 'English Credits');

    const html = await exportHtml(store, raw, sessionId, { options: { voiceAudio: { format: 'original' } } });
    const data = JSON.parse(html.match(/<script type="application\/json" id="story-data">([^<]+)<\/script>/)[1]);
    const dom = playerDOM();
    dom.append(dom.document.body, 'script', 'story-data').textContent = JSON.stringify(data);
    const fns = [resolveStage, actorStyle, dialogueStyle, typographyStyle, mountGameUI, createGameUIActions, createDialogueAudio, createAudioLayers, createPortraitStage, dynamicModelForActor];
    runInNewContext(`(${runPublishedGame.toString()})(${fns.map(f => f.toString()).join(',')},undefined,undefined,${audioAssetVolume.toString()},${voicePlaybackVolume.toString()})`, dom.globals);

    const $ = id => dom.document.getElementById(id);
    const uiBtn = action => dom.host.querySelectorAll('button').find(b => b.dataset?.action === action);
    // Floating #lang-toggle is visible on title screen in corner mode
    assert.equal($('lang-toggle').hidden, false);
    assert.equal(uiBtn('new').querySelector('span').textContent, '开始游戏');

    // Switch to English from title corner popover
    $('lang-toggle').click();
    assert.ok($('lang-popover').querySelectorAll('button').some(b => b.dataset?.pickLangPair === 'en-en'));
    $('lang-popover').querySelectorAll('button').find(b => b.dataset?.pickLangPair === 'en-en').click();
    assert.equal(uiBtn('new').querySelector('span').textContent, 'New Game');
    assert.equal(uiBtn('settings').querySelector('span').textContent, 'Settings');
    assert.equal(uiBtn('credits').querySelector('span').textContent, 'Credits');
    assert.ok(dom.host.textContent.includes('Trilingual Demo'));
    assert.ok(dom.host.textContent.includes('English Subtitle'));

    // Open Credits in English
    uiBtn('credits').click();
    assert.ok(dom.host.querySelector('.ui-runtime-panel').textContent.includes('English Credits'));
    dom.host.querySelector('.ui-runtime-panel').querySelectorAll('button').find(b => b.textContent === 'Close').click();

    // Enter game and verify English dialogue + HUD + EN voice src
    uiBtn('new').click();
    assert.equal($('speaker').textContent, 'Freya');
    assert.equal($('text').textContent, 'I did NOT brew this truth serum for you!');
    assert.equal(uiBtn('history').querySelector('span').textContent, 'Log');
    assert.equal(uiBtn('settings').querySelector('span').textContent, 'Config');
    const enVoiceSrc = $('voice').src;
    assert.ok(enVoiceSrc && enVoiceSrc.startsWith('data:audio/'));

    // Open Settings and flip language to Japanese -> instant live re-render
    uiBtn('settings').click();
    assert.ok(dom.host.querySelector('.ui-runtime-panel').textContent.includes('Reading'));
    const langSel = dom.host.querySelector('.ui-runtime-panel').querySelectorAll('select')[0];
    langSel.value = 'ja';
    langSel.onchange();
    assert.ok(dom.host.querySelector('.ui-runtime-panel').textContent.includes('テキスト'));
    assert.equal($('speaker').textContent, 'フレイヤ');
    assert.equal(uiBtn('history').querySelector('span').textContent, '履歴');
    dom.host.querySelector('.ui-runtime-panel').querySelectorAll('button').find(b => b.textContent === '閉じる').click();

    // Verify all 3 language voice tracks bind to distinct data URLs
    $('lang-toggle').click();
    $('lang-popover').querySelectorAll('button').find(b => b.dataset?.pickLangPair === 'ja-ja').click();
    const jaVoiceSrc = $('voice').src;
    $('lang-popover').querySelectorAll('button').find(b => b.dataset?.pickLangPair === 'zh-zh').click();
    const zhVoiceSrc = $('voice').src;
    assert.notEqual(enVoiceSrc, jaVoiceSrc);
    assert.notEqual(enVoiceSrc, zhVoiceSrc);
    assert.notEqual(jaVoiceSrc, zhVoiceSrc);
    assert.deepEqual(dom.errors, []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
