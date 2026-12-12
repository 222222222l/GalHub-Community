import {gameplayPlayerSources} from './gameplay-players.mjs';
import {createGameplayRuntime} from '../web/gameplay-runtime.mjs';
import {resolveGameplay} from './gameplay-modules.mjs';
import {createMechanicsRuntime} from '../web/mechanics-runtime.mjs';
import {validateMechanics} from './mechanics.mjs';
import {createTextReveal} from '../web/text-reveal.mjs';
import {buildGallery,galleryAssets} from '../web/gallery.mjs';
import {viewProject} from './engine.mjs';
import {mountPlaybackControlsLayout} from '../web/playback-controls.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getSession, projectState } from './engine.mjs';
import { assert } from './util.mjs';
import { voicePlaybackVolume, audioAssetVolume, resolveStage, actorStyle, stageAssets, dialogueStyle, dynamicModelForActor, createPortraitStage } from '../web/staging.mjs';
import { typographyStyle } from '../web/typography.mjs';
import { fontLibrary, fontBytes } from './fonts.mjs';
import { normalizeGameUI, gameUIAssets } from '../web/ui-config.mjs';
import { mountGameUI } from '../web/game-ui-player.mjs';
import { createGameUIActions } from '../web/game-ui-actions.mjs';
import {createAudioLayers} from '../web/audio-layers.mjs';
import { createDialogueAudio } from '../web/voice-player.mjs';
import { playbackStory } from './playback.mjs';
import { runPublishedGame } from '../web/published-game.mjs';
import {createStageEffects,sampleSceneEffects} from '../web/scene-effects.mjs';
import {live2DPlayerDocument} from './live2d-player.mjs';
import {validateExportOptions,filterExportMedia} from './game-export-options.mjs';
import {compressExportImage} from './export-images.mjs';
import {compressExportAudio} from './export-audio.mjs';
import {hash} from './util.mjs';
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const HTML_RESOURCE_LIMIT = 200 * 1024 * 1024;
// Resolve authored routes first. Only the rendered scene and playback cues belong in a distributed player.
const pick = (value, keys) => Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key,value[key]]));
function playerStory(story) {
  const sessions = story.sessions.map(({id,name,player,frames}) => ({
    id,name,...(player ? {player:{name:player.name}} : {}),
    frames:frames.map(frame => ({
      ...pick(frame,['id','assets','composition','effects','audioCues','audioRegions','texts','voices','origins','authorShot','placeholder']),
      scene:pick(frame.scene,['chapter','chapterEnd','continuation','title','location','cast','lines','choices','ending']),
    })),
  }));
  return {...story,sessions,frames:sessions.find(session => session.id === story.sessionId).frames};
}
export async function exportHtml(store, project, sessionId, {preview=false,options={},onProgress=()=>{},onReport=()=>{},signal,verifyAssets=false,episode,frozenFonts,gameplayDefinitions,gameplayPlayers}={}) {
  options=validateExportOptions(options);
  const session = getSession(project, sessionId||project.sessions.find(s=>!s.archivedAt)?.id), story=playbackStory(project,session.id,{preview}), {frames}=story; assert(frames.length, '请先制作至少一个镜头');
  const characters=project.characters.map(c=>({id:c.id,name:c.name,color:c.color,...(c.portrait?{portrait:structuredClone(c.portrait)}:{}),portraitVariants:structuredClone(c.portraitVariants||[])}));
  const gallery=filterExportMedia(story,characters,structuredClone(buildGallery(viewProject(project))),options);
  const mechanics=project.mechanics?validateMechanics(project.mechanics,viewProject(project)):undefined;
  if(mechanics?.modules){
    const reachable=new Set(story.sessions.map(s=>s.id));
    mechanics.modules=mechanics.enabled ? mechanics.modules.filter(m=>reachable.has(m.sessionId)) : [];
    gameplayDefinitions ??= resolveGameplay(mechanics.modules,(store.plugins?.gameplayCapabilities?.() ?? store.plugins?.readyCapabilities()), store.plugins);
  }
  gameplayPlayers ??= gameplayPlayerSources(gameplayDefinitions,store.plugins);
  const playerFactories='{'+Object.entries(gameplayPlayers).map(([id,src])=>JSON.stringify(id)+':'+src).join(',')+'}';
  const allFrames=story.sessions.flatMap(s=>s.frames);
  const assets = {}, gameUI = normalizeGameUI(project.gameUI); let total = 0;
  const voiceAssetsOf=v=>v?[v.asset,...Object.values(v.variants||{}).map(x=>x?.asset)].filter(Boolean):[];
  const usedAssets = [...galleryAssets(gallery),...allFrames.flatMap(frame => [...(frame.audioRegions||[]).map(r=>r.asset), ...Object.values(frame.audioCues||{}).flatMap(c=>[c.bgm,c.sfx]).filter(Boolean), ...Object.values(frame.voices||{}).flatMap(voiceAssetsOf), ...Object.values(frame.assets), ...stageAssets(frame.composition || {}),...Object.values(frame.shotCues||{}).flatMap(c=>stageAssets(c.stage))]), ...gameUIAssets({...gameUI,gallery:null})];
  const actorAssets=story.sessions.flatMap(s=>s.frames.flatMap((f,index)=>[0,...Object.keys(f.shotCues||{}).map(Number)].flatMap(lineIndex=>resolveStage(s.frames,index,lineIndex,project.dialogueStyle,characters).actors)));
  usedAssets.push(...actorAssets.flatMap(a=>[a.asset,a.expressionPatch?.asset,a.expressionPatch?.base].filter(Boolean)));
  // The standalone resolver still starts from the authored cue. Preserve the
  // variant records and assets it uses to reach the projected stage picture,
  // even when the gallery is disabled.
  for(const cue of [...actorAssets,...allFrames.flatMap(f=>[...(f.scene.cast||[]),...(f.composition?.actors||[])])]){
    if(!cue.variantId)continue;
    const variant=characters.find(c=>c.id===cue.characterId)?.portraitVariants.find(v=>v.id===cue.variantId);
    if(variant)usedAssets.push(variant.asset,...(variant.patch?[variant.patch.base]:[]),...(variant.stageAsset?[variant.stageAsset]:[]));
  }
  const live2dModels=[...new Map(actorAssets.map(a=>dynamicModelForActor(project.live2dModels,a)).filter(Boolean).map(m=>[m.id,m])).values()]
    .map(m=>({...pick(m,['id','name','runtime','sourceAsset','rig','characterId','enabled']),
      staticAsset:Object.hasOwn(m,'staticAsset')?m.staticAsset:m.provenance?.sourceImage??null}));
  usedAssets.push(...live2dModels.map(m=>m.sourceAsset));
  const live2dPlayer=live2dModels.length?await live2DPlayerDocument():null;
  if(live2dPlayer)total+=Buffer.byteLength(live2dPlayer);
  const portraitNames=new Set([...actorAssets.flatMap(a=>[a.asset,a.expressionPatch?.asset,a.expressionPatch?.base]),...gallery.filter(s=>s.id==='portraits').flatMap(s=>s.entries.flatMap(e=>[e.asset,e.patch?.base]))].filter(Boolean).map(a=>a.filename));
  const backgroundNames=new Set([...allFrames.flatMap(f=>[f.assets?.background,f.assets?.cg,f.composition?.background]),...gallery.filter(s=>['backgrounds','cg'].includes(s.id)).flatMap(s=>s.entries.map(e=>e.asset))].filter(Boolean).map(a=>a.filename));
  const patches=[...actorAssets.map(a=>a.expressionPatch),...characters.flatMap(c=>c.portraitVariants.map(v=>v.patch?{...v.patch,asset:v.asset}:null)),...gallery.flatMap(s=>s.entries.map(e=>e.patch?{...e.patch,asset:e.asset}:null))].filter(Boolean);
  const keepDimensions=new Set(patches.flatMap(p=>[p.base?.filename,p.asset?.filename]).filter(Boolean));
  const voiceNames=new Set([...allFrames.flatMap(f=>[...Object.values(f.voices||{}).flatMap(voiceAssetsOf),f.assets?.voice]),...gallery.flatMap(s=>s.entries.filter(e=>e.kind==='voice').map(e=>e.asset))].filter(Boolean).map(a=>a.filename));
  const bgmNames=new Set([...allFrames.flatMap(f=>[f.assets?.bgm,f.composition?.bgm,...Object.values(f.audioCues||{}).map(c=>c.bgm),...(f.audioRegions||[]).filter(r=>r.kind==='bgm').map(r=>r.asset)]),...gallery.filter(s=>s.id==='bgm').flatMap(s=>s.entries.filter(e=>!['voice','sfx'].includes(e.kind)).map(e=>e.asset))].filter(Boolean).map(a=>a.filename));
  const audioStats=()=>({count:0,compressed:0,retained:0,sourceBytes:0,embeddedBytes:0});
  const unique=[...new Map(usedAssets.map(a=>[a.filename,a])).values()],report={options,sourceBytes:0,embeddedBytes:0,assetCount:unique.length,imagesCompressed:0,dimensionProtected:0,audio:{voice:audioStats(),bgm:audioStats()}};let completed=0;
  for(const a of unique){
    signal?.throwIfAborted();assert(/^[a-f0-9]{64}\.[a-z0-9]+$/.test(a.filename),'无效素材引用');
    let bytes=await readFile(join(store.root,'assets',a.filename)),mime=a.mime;
    if(verifyAssets)assert(hash(bytes)===a.filename.slice(0,64),'素材校验失败：'+a.filename);report.sourceBytes+=bytes.length;
    const audioRoles=[...(voiceNames.has(a.filename)?['voice']:[]),...(bgmNames.has(a.filename)?['bgm']:[])];
    await onProgress({phase:'assets',completed,total:unique.length,embeddedBytes:report.embeddedBytes,processing:audioRoles.includes('voice')?'voice':audioRoles.includes('bgm')?'bgm':'image'});
    if(audioRoles.length&&mime?.startsWith('audio/')){
      const sourceBytes=bytes.length,configs=audioRoles.map(k=>options[k==='voice'?'voiceAudio':'bgmAudio']);let compressed=false;
      if(configs.every(c=>c.format==='mp3')){const encoded=await compressExportAudio(bytes,mime,{format:'mp3',bitrate:Math.max(...configs.map(c=>c.bitrate)),mono:configs.every(c=>c.mono)},{signal});bytes=encoded.bytes;mime=encoded.mime;compressed=encoded.compressed;}
      for(const role of audioRoles){const s=report.audio[role];s.count++;s.sourceBytes+=sourceBytes;s.embeddedBytes+=bytes.length;if(compressed)s.compressed++;else s.retained++;}
    }
    const config=portraitNames.has(a.filename)?options.portrait:backgroundNames.has(a.filename)?options.background:null;
    if(config?.format==='webp'&&/^image\/(png|jpeg|webp)$/.test(mime)){
      const protectedSize=keepDimensions.has(a.filename),encoded=await compressExportImage(bytes,config,{signal,keepDimensions:protectedSize});
      bytes=encoded.bytes;mime=encoded.mime||mime;if(encoded.compressed)report.imagesCompressed++;if(protectedSize&&config.maxEdge)report.dimensionProtected++;
    }
    total+=bytes.length;report.embeddedBytes+=bytes.length;
    assert(total<=HTML_RESOURCE_LIMIT,'单个 HTML 导出素材超过 200 MiB，请取消配音/鉴赏素材，或选择轻量图像压缩后重试');
    assets[a.filename]='data:'+mime+';base64,'+bytes.toString('base64');
    await onProgress({phase:'assets',completed:++completed,total:unique.length,embeddedBytes:report.embeddedBytes});
  }
  for(const c of characters){if(c.portrait&&!assets[c.portrait.filename])delete c.portrait;c.portraitVariants=c.portraitVariants.filter(v=>assets[v.asset.filename]&&(!v.patch||assets[v.patch.base.filename]));}
  const data = JSON.stringify({ projectId:project.id, mechanics, gameplayDefinitions, preview, episode, title: project.title, session: session.name, characters, gallery, ...playerStory(story), assets, gameUI, live2dModels, live2dPlayer, audioVolumes:project.audioVolumes,dialogueStyle:project.dialogueStyle,exportOptions:options }).replace(/</g, '\\u003c');
  const fontIds = [...new Set([...story.sessions.flatMap(s=>s.frames.map((_,i)=>resolveStage(s.frames,i,undefined,project.dialogueStyle).typography?.fontId)), gameUI.enabled ? gameUI.theme.fontId : null].filter(id => id && id !== 'system'))];
  const controlsCss = await readFile(new URL('../web/playback-controls.css', import.meta.url), 'utf8');
  const uiCss = await readFile(new URL('../web/ui.css', import.meta.url), 'utf8')+await readFile(new URL('../web/ui-components.css', import.meta.url), 'utf8');
  const fonts = frozenFonts?frozenFonts.map(f=>({...f,id:f.fontId,filename:f.file,builtin:false})):fontIds.length ? await fontLibrary(store) : [];
  let fontCss = '', fontNotices = '';
  for (const id of fontIds) {
    const font = fonts.find(f => f.id === id); assert(font, '导出所需字体不存在：' + id);
    assert(preview||font.embed, '字体「' + font.name + '」仅限本机预览，请在字体库补充授权后开启导出嵌入，或改用内置字体');
    const bytes = await fontBytes(store, font); total += bytes.length;
    assert(total <= HTML_RESOURCE_LIMIT, '字体与素材总量超过 200 MiB，请减少使用的字体或素材');
    fontCss += '@font-face{font-family:"gal-' + id + '";src:url(data:' + font.mime + ';base64,' + bytes.toString('base64') + ');font-weight:100 900;font-display:swap}';
    fontNotices += '<details><summary>' + escapeHtml(font.name) + '</summary><pre>' + escapeHtml(font.licenseText || font.license) + '</pre></details>';
  }
  await onReport(report);
  return [
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHtml(project.title) + '</title>',
    '<style>*{box-sizing:border-box}body{margin:0;background:#e9eee6;color:#43584b;font:16px system-ui;display:grid;place-items:center;min-height:100vh}main{width:min(100vw,177.777778vh);aspect-ratio:16/9;position:relative;overflow:hidden;background:linear-gradient(145deg,#cbded4,#f9efda)}#bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}#actors{position:absolute;inset:0;z-index:1;pointer-events:none}.actor{position:absolute;width:max-content;transform-origin:50% 100%}.actor img{height:100%;width:auto;max-width:none;display:block}.actor.speaking img{filter:drop-shadow(0 0 9px #fff7d544)}header,footer{position:absolute;left:4%;right:4%;z-index:2}header{top:4%;display:flex;gap:14px;justify-content:space-between;color:white;text-shadow:0 2px 5px #34533a}footer{bottom:3%}article{background:#fffdf3ed;border:1px solid #ffffffaa;border-radius:14px;padding:2% 3%;min-height:120px;backdrop-filter:blur(8px);box-shadow:0 4px 20px #32463812}h3{color:#5a8867;margin:0 0 10px;font-size:clamp(13px,1.3vw,20px)}p{font-size:clamp(14px,1.5vw,22px);line-height:1.8;margin:0;white-space:pre-wrap}nav{display:flex;justify-content:space-between;gap:6px;margin-top:10px;flex-wrap:wrap}button{background:#f5f7ed;color:#52715a;border:1px solid #a9c0a9;border-radius:7px;padding:7px 12px;cursor:pointer}#route{color:#82977f;font-size:12px;margin-top:8px}small{color:#f3f9ec;text-shadow:0 1px 4px #284530}button:disabled{opacity:.4}@media(max-width:700px){header{font-size:10px}footer{bottom:2%}article{min-height:80px;padding:10px}button{font-size:10px;padding:4px 6px}small,#route{font-size:9px}p{font-size:13px;line-height:1.5}}</style>',
    '<main><img id="bg" hidden><div id="actors"></div><header><strong id="title"></strong><span id="location"></span></header><footer><article><h3 id="speaker"></h3><p id="text"></p><div id="route"></div></article><nav class="game-controls" aria-label="游戏播放控制"><div class="game-navigation"><button id="prev">← 上一句</button><span id="progress" aria-label="对白进度"></span><button id="next">下一句 →</button></div><div class="game-options"><button id="auto" aria-pressed="false">自动：关</button><button id="sound" aria-pressed="true">声音：开</button><button id="save" title="保存本浏览器的游戏位置">存档</button><button id="load">读档</button><button id="fullscreen" aria-pressed="false">全屏</button></div></nav></footer><audio id="music" loop></audio><audio id="effect"></audio><audio id="voice"></audio></main>',
    '<style>'+controlsCss+' main{container-type:inline-size}footer{inset:0;pointer-events:none;z-index:46}footer>article{padding:calc(2% * var(--dialogue-ui-scale,1)) calc(3% * var(--dialogue-ui-scale,1));position:absolute;left:4%;right:4%;bottom:calc(2% + var(--game-controls-height,38px) + 6px);min-height:0;max-height:calc(100% - var(--game-controls-height,38px) - 44px);overflow:auto;pointer-events:auto}footer>nav{margin:0}footer>article p{overflow-wrap:anywhere}.ui-runtime-overlay button[aria-pressed=true],.game-ui-layer button[aria-pressed=true]{outline:2px solid currentColor;outline-offset:-2px}main.ui-title-screen .game-controls{visibility:hidden}button:focus-visible{outline:2px solid #ffe4a1;outline-offset:2px}article{max-height:65cqh;overflow:auto}#font-licenses{position:fixed;right:12px;top:12px;max-width:min(540px,90vw);max-height:80vh;overflow:auto;background:#fffdf4;color:#405048;padding:8px;z-index:10;font:12px system-ui}#font-licenses pre{white-space:pre-wrap}' + fontCss + '</style>',
    fontNotices ? '<details id="font-licenses"><summary>字体许可</summary>' + fontNotices + '</details>' : '',
    '<script type="application/json" id="story-data">' + data + '</script>',
    '<style>' + uiCss + (gameUI.enabled && /^#[a-f0-9]{6}$/i.test(gameUI.theme.panel) ? 'body{background:'+gameUI.theme.panel+'}' : '') + ' main.ui-title-screen>#bg,main.ui-title-screen>#actors,main.ui-title-screen>header,main.ui-title-screen>footer{visibility:hidden}#ui-fallback{position:absolute;bottom:5%;left:40%;width:20%;z-index:30}main{cursor:default}#published-choices{position:absolute;left:25%;right:25%;top:20%;z-index:45;display:grid;gap:10px;max-height:45%;overflow:auto}#published-choices[hidden]{display:none}#published-choices > .ui-themed-button{background:#fffdf3f5;padding:12px}#published-choices button:disabled{opacity:.75}</style>',
    '<script>(' + runPublishedGame.toString() + ')(' + resolveStage.toString() + ',' + actorStyle.toString() + ',' + dialogueStyle.toString() + ',' + typographyStyle.toString() + ',' + mountGameUI.toString() + ',' + createGameUIActions.toString() + ',' + createDialogueAudio.toString() + ',' + createAudioLayers.toString() + ',' + createPortraitStage.toString() + ',' + dynamicModelForActor.toString() + ',' + createStageEffects.toString() + ',' + sampleSceneEffects.toString() + ',' + audioAssetVolume.toString() + ',' + voicePlaybackVolume.toString() + ',' + mountPlaybackControlsLayout.toString() + ',' + createTextReveal.toString() + ',' + createMechanicsRuntime.toString() + (mechanics?.modules?.length ? ',' + createGameplayRuntime.toString() + ',' + playerFactories : '') + ');</script></html>'
  ].join('\n');
}
