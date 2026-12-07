import {validateAssetEditNodes} from './asset-edit-nodes.mjs';
import {validateMechanics} from './mechanics.mjs';
import {immersivePlayer} from './immersive-contract.mjs';
import {validatePortraitCrop} from './portrait-crop.mjs';
import {validateVoiceProfile,validateExpressionPatch,validateFaceRect} from './character-media.mjs';
import {validateLive2DModels} from './live2d.mjs';
import {validateUITemplates} from './ui-generation.mjs';
import { gzip, gunzip } from 'node:zlib';
import { constants as bufferConstants } from 'node:buffer';
import {PACKAGE_LIMIT,INFLATED_LIMIT,encodePackageRecords,decodePackageEnvelope} from './package-records.mjs';
export {PACKAGE_LIMIT} from './package-records.mjs';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { assert, hash, text, safeId, MIME, MEDIA_KINDS, AppError } from './util.mjs';
import { projectState, validateAudioVolumes, validateScene, validateCharacters, validateDialogueDraft, validateAudioRegion, validateDialogueStyle, validateStoryRouting } from './engine.mjs';
import { fontLibrary, fontBytes, validateFont } from './fonts.mjs';
import { validateWorldBook } from './worldbook.mjs';
import { validateComposition } from './composition.mjs';
import { validateGameUI } from './game-ui.mjs';
import { UI_SLOTS } from '../web/ui-config.mjs';
import { assetLibrary } from './assets.mjs';
import {validateSceneEffects} from './scene-effects.mjs';
import {validateWebgalDocument} from './webgal-script.mjs';
import {validateEpisodes} from './episodes.mjs';
const compress = promisify(gzip), decompress = promisify(gunzip);
const RESOURCE_LIMIT = 512 * 1024 * 1024;
const format = 'ai-galgame-studio', version = 1;
const assetName = /^[a-f0-9]{64}\.(png|jpe?g|webp|gif|wav|mp3|ogg|flac|m4a|mp4|webm|psd)$/;
const rootFields = new Set('id schemaVersion revision title premise style characters worldbook createdAt updatedAt sessions gameUI uiAssets uiEvents characterEvents libraryAssets libraryEvents assetChapters worldbookHistory worldbookMeta outline projectEvents pinned archivedAt dialogueStyle uiPromptTemplates live2dModels live2dEvents removedAssets audioVolumes assetKinds'.split(' '));
rootFields.add('usedPlugins');rootFields.add('webgal');rootFields.add('mechanics');
rootFields.add('episodes');rootFields.add('assetEditNodes');
rootFields.add('storyLinks');rootFields.add('storyNodeStyles');
const object = (v, label) => assert(v && typeof v === 'object' && !Array.isArray(v), label + '必须是对象');
const list = (v, label, max = 100000) => assert(Array.isArray(v) && v.length <= max, label + '列表无效');

// Walk historical snapshots too: replaced or currently unused assets still belong to the project.
export function projectDependencies(project) {
  const assets = new Map(), fonts = new Set(), frozenFonts=new Map(); let nodes = 0;
  const rootProject=project.project||project,uiScreenBlocks=new Set([rootProject.gameUI?.screens,...(rootProject.uiEvents||[]).flatMap(e=>[e.data?.config?.screens,e.data?.previous?.screens])].filter(Boolean));
  for(const e of rootProject.episodes||[])for(const v of e.versions||[]){if(v.snapshot?.gameUI?.screens)uiScreenBlocks.add(v.snapshot.gameUI.screens);for(const f of v.fonts||[]){const previous=frozenFonts.get(f.fontId);assert(!previous||hash(previous)===hash(f),'章节字体元数据冲突');frozenFonts.set(f.fontId,f);}}
  function visit(value, depth = 0) {
    assert(depth <= 60 && ++nodes <= 1000000, '工程结构过深或过大');
    if (!value || typeof value !== 'object') return;
    if (!Array.isArray(value)) {
      for (const key of Object.keys(value)) {
        const settingsLayout=key==='settings'&&uiScreenBlocks.has(value)&&value.settings&&Object.keys(value.settings).length===1&&Array.isArray(value.settings.elements);
        assert(settingsLayout||!['__proto__','constructor','prototype','apiKey','api_key','authorization','settings'].includes(key), '工程包含不允许的字段：' + key);
      }
      if ('filename' in value && 'mime' in value) {
        assert(assetName.test(value.filename) && value.mime === MIME[extname(value.filename)], '素材文件名或类型无效');
        if (value.hash) assert(value.hash === value.filename.slice(0,64), '素材哈希与文件名不符');
        value.url = '/assets/' + value.filename;
        assets.set(value.filename, value);
      }
      if (value.fontId && value.fontId !== 'system') { assert(/^[a-z0-9_-]{1,80}$/.test(value.fontId), '字体 ID 无效'); fonts.add(value.fontId); }
    }
    for (const child of Object.values(value)) visit(child, depth + 1);
  }
  visit(project); return { assets, fonts, frozenFonts };
}
function assetReference(a) { object(a,'素材引用'); assert(assetName.test(a.filename) && MIME[extname(a.filename)]===a.mime,'素材引用缺少有效文件名或类型'); }
function imageReference(asset){assetReference(asset);assert(asset.mime.startsWith('image/'),'镜头或角色图片格式无效');}
function validateShotImageBinding(binding,slot){
  object(binding,'镜头图片绑定');
  assert(['portrait','background','composition'].includes(binding.kind)&&Object.hasOwn(binding,'asset'),'镜头图片槽无效');
  assert(slot===undefined||(slot==='portrait')===(binding.kind==='portrait'),'镜头图片槽与目标不一致');
  if(binding.asset!==null)imageReference(binding.asset);
  if(binding.kind==='background'&&binding.cg!==null)imageReference(binding.cg);
}
function validateImageAdoption(event){
  const {target,candidateAssetId,asset,previous,previousBinding,binding,previousVariant,adoptionEventId}=event.data;
  object(target,'候选采用目标');
  imageReference(asset);
  const candidate=/^(portrait|background|cg):([a-f0-9]{64}\.png)$/.exec(candidateAssetId);
  assert(candidate&&candidate[2]===asset.filename,'采用候选 ID 与素材不一致');
  if(previous!==null)imageReference(previous);
  if(event.type==='asset.image.adoption.restored')safeId(adoptionEventId);
  if(target.kind==='character'){
    assert(candidate[1]==='portrait','角色采用候选类别无效');
    safeId(target.characterId);if(target.variantId!=='')safeId(target.variantId);
    if(previousVariant){
      assert(target.variantId&&previousVariant.id===target.variantId&&previousVariant.asset?.filename===previous?.filename,'旧差分与目标不一致');
      imageReference(previousVariant.asset);
      if(previousVariant.stageAsset)imageReference(previousVariant.stageAsset);
      if(previousVariant.patch)validateExpressionPatch(previousVariant.patch);
    }
  }else{
    assert(target.kind==='shot'&&target.slot===(candidate[1]==='portrait'?'portrait':'background'),'镜头采用目标无效');
    safeId(target.sessionId);safeId(target.turnId);
    validateShotImageBinding(previousBinding,target.slot);validateShotImageBinding(binding,target.slot);
    assert((previousBinding.asset||previousBinding.cg||null)?.filename===previous?.filename,'采用前镜头图片与绑定不一致');
    if(event.type==='asset.image.adopted')assert((binding.asset||binding.cg)?.filename===asset.filename,'采用后的镜头图片与绑定不一致');
  }
}
function validateVoice(v){object(v,'配音绑定');if(v.volume!==undefined)assert(Number.isFinite(v.volume)&&v.volume>=0&&v.volume<=1,'配音音量无效');if(v.language!==undefined)assert(['zh','en','ja'].includes(v.language),'配音语言无效');assetReference(v.asset);assert(v.asset.mime.startsWith('audio/'),'配音格式无效');text(v.text,'配音文本',4000);text(v.caption,'配音情绪',3000,true);text(v.lineText,'对白原文',3000);text(v.speaker,'说话人',60);if(v.variants!==undefined){object(v.variants,'多语言配音');for(const [lang,entry] of Object.entries(v.variants)){assert(['zh','en','ja'].includes(lang),'多语言配音键无效');object(entry,'多语言配音项');assetReference(entry.asset);assert(entry.asset.mime.startsWith('audio/'),'多语言配音格式无效');text(entry.text,'多语言配音文本',4000);text(entry.caption||'','多语言配音情绪',3000,true);if(entry.volume!==undefined)assert(Number.isFinite(entry.volume)&&entry.volume>=0&&entry.volume<=1,'多语言配音音量无效');}}}
function validateCue(c){object(c,'段落声音');text(c.lineText,'对白原文',3000);text(c.speaker,'说话人',60);assert(Object.keys(c).every(k=>['lineText','speaker','bgm','sfx'].includes(k)),'段落声音字段无效');for(const kind of ['bgm','sfx'])if(c[kind]!==undefined&&c[kind]!==null){assetReference(c[kind]);assert(c[kind].mime.startsWith('audio/'),'段落声音必须为音频');}}
function validateShotStructure(f,p){
  const validIndex=n=>/^(0|[1-9]\d*)$/.test(n)&&Number(n)<f.scene.lines.length;
  if(f.origins){list(f.origins,'段落来源',500);assert(f.origins.length===f.scene.lines.length,'段落来源数量不匹配');for(const o of f.origins){safeId(o.turnId);assert(Number.isInteger(o.lineIndex)&&o.lineIndex>=0&&o.lineIndex<500,'段落来源位置无效');}}
  for(const [n,cue] of Object.entries(f.shotCues||{})){
    assert(validIndex(n)&&Number(n)>0,'画面属性位置无效');object(cue.stage,'段落画面');
    const catalog=[];for(const kind of ['background','bgm','sfx'])if(cue.stage[kind]){assetReference(cue.stage[kind]);catalog.push({kind,asset:cue.stage[kind]});}
    list(cue.stage.actors,'段落角色',6);for(const actor of cue.stage.actors){assetReference(actor.asset);catalog.push({kind:'portrait',asset:actor.asset});const character=p.characters.find(c=>c.id===actor.characterId),variant=(character?.portraitVariants?.find(v=>v.id===actor.variantId)||character?.portraitVariants?.find(v=>v.asset.filename===actor.asset.filename)),patch=actor.expressionPatch||(variant?.patch?{...variant.patch,asset:variant.asset}:null);if(patch)for(const asset of [patch.base,patch.asset]){assetReference(asset);catalog.push({kind:'portrait',asset});}}
    const scene=validateScene({...f.scene,cast:cue.cast,media:cue.media||{}},p.characters,{author:true});cue.cast=scene.cast??null;cue.media=scene.media;
    cue.stage=validateComposition(cue.stage,{...p,removedAssets:[]},catalog);cue.effects=validateSceneEffects(cue.effects||[]);text(cue.location,'段落地点',240);text(cue.action||'','段落行动',3000,true);
  }
  for(const [n,beat] of Object.entries(f.storyCues||{})){assert(validIndex(n)&&Number(n)<f.scene.lines.length-1,'剧情属性位置无效');const checked=validateScene({...f.scene,lines:[f.scene.lines[n]],choices:beat.choices,ending:beat.ending,stateDelta:beat.stateDelta,continuation:true},p.characters,{author:true});Object.assign(beat,{choices:checked.choices,ending:checked.ending,stateDelta:checked.stateDelta});}
  if(f.terminalStateDelta)validateScene({...f.scene,stateDelta:f.terminalStateDelta},p.characters,{author:true});
}
function validateFrameVoices(f){if(f.effects)f.effects=validateSceneEffects(f.effects);if(f.audioRegions){list(f.audioRegions,'声音范围',500);for(const r of f.audioRegions){validateAudioRegion(r);assetReference(r.asset);assert(r.targets[0].turnId===f.id,'声音范围起点无效');}}for(const [index,d] of Object.entries(f.texts||{})){validateDialogueDraft(d);assert(/^(0|[1-9]\d*)$/.test(index)&&f.scene.lines[index]?.text===d.lineText&&f.scene.lines[index]?.speaker===d.speaker,'多语言文本与对白不一致');}for(const [index,c] of Object.entries(f.audioCues||{})){validateCue(c);assert(/^(0|[1-9]\d*)$/.test(index)&&f.scene.lines[index]?.text===c.lineText&&f.scene.lines[index]?.speaker===c.speaker,'段落声音与对白不一致');}for(const [index,v] of Object.entries(f.voices||{})){assert(/^(0|[1-9]\d*)$/.test(index)&&!!f.scene.lines[Number(index)],'配音对白序号无效');validateVoice(v);assert(v.lineText===f.scene.lines[index].text&&v.speaker===f.scene.lines[index].speaker,'配音与对白不一致');}}
function validateRegionTargets(frames){
  const lines=frames.flatMap(f=>f.scene.lines.map((l,lineIndex)=>({turnId:f.id,lineIndex,lineText:l.text,speaker:l.speaker}))),ids=new Set();
  for(const f of frames)for(const r of f.audioRegions||[]){assert(!ids.has(r.id),'声音属性 ID 重复');ids.add(r.id);const start=lines.findIndex(l=>l.turnId===r.targets[0].turnId&&l.lineIndex===r.targets[0].lineIndex);assert(start>=0&&r.targets.every((t,i)=>{const l=lines[start+i];return l&&t.turnId===l.turnId&&t.lineIndex===l.lineIndex&&t.lineText===l.lineText&&t.speaker===l.speaker;}),'声音范围与对白不一致');}
}
function events(items, label) {
  list(items, label);
  items.forEach((e,i) => { object(e,label); safeId(e.id); assert(e.seq === i + 1, label + '序号不连续'); text(e.type,'事件类型',100); object(e.data,'事件数据'); });
}
function validateProject(p) {
  if (p.usedPlugins !== undefined) assert(Array.isArray(p.usedPlugins) && p.usedPlugins.every(id=>typeof id==='string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)), '项目插件引用无效');
  object(p,'工程'); assert(p.schemaVersion === 1, '不支持的工程版本');
  validateAssetEditNodes(p);
  if(p.webgal)p.webgal=validateWebgalDocument(p.webgal);
  for(const e of p.projectEvents||[])if(e.type==='webgal.saved')e.data.document=validateWebgalDocument(e.data.document);
  for (const key of Object.keys(p)) assert(rootFields.has(key),'不支持的工程字段：' + key);
  safeId(p.id); text(p.title,'作品名',120); text(p.premise,'故事设定',16000); text(p.style,'风格',5000,true);
  assert(Number.isInteger(p.revision) && p.revision >= 0,'工程修订号无效');
  if(p.audioVolumes!==undefined)validateAudioVolumes(p.audioVolumes);
  if(p.dialogueStyle)p.dialogueStyle=validateDialogueStyle(p.dialogueStyle);
  if(p.uiPromptTemplates)p.uiPromptTemplates=validateUITemplates(p.uiPromptTemplates);
  if(p.live2dEvents)events(p.live2dEvents,'动态立绘事件');
  const normalizedCharacters=validateCharacters(p.characters);
  p.characters=p.characters.map((c,i)=>({...c,...normalizedCharacters[i]}));
  validateLive2DModels(p);
  for (const c of p.characters) { if(c.portrait) { assetReference(c.portrait); assert(c.portrait.mime?.startsWith('image/'),'角色立绘格式无效'); } }
  for (const c of p.characters) if (c.portraitVariants) { list(c.portraitVariants,'角色差分',30); for (const v of c.portraitVariants) {
    safeId(v.id); text(v.label,'差分名称',80); assetReference(v.asset); assert(v.asset.mime.startsWith('image/'),'角色差分格式无效');
    if(v.stageAsset){assetReference(v.stageAsset);assert(v.asset.portraitPurpose==='full-variant'&&!v.patch&&v.stageAsset.mime==='image/png','完整立绘的半身演出素材无效');}
  } }
  for(const c of p.characters){if(c.designPortrait){assetReference(c.designPortrait);assert(c.designPortrait.mime.startsWith('image/'),'设定图格式无效');}if(c.mediaProfile){if(c.mediaProfile.stageCrop){const crop=c.mediaProfile.stageCrop;assetReference(crop.source);validatePortraitCrop(crop.rect,crop.sourceSize);assert(crop.outputFilename===c.portrait?.filename&&typeof crop.removeBackground==='boolean','裁切基底记录无效');}assert(['waist','bust'].includes(c.mediaProfile.framing||'waist'),'演出构图无效');if(c.mediaProfile.voice)c.mediaProfile.voice=validateVoiceProfile(c.mediaProfile.voice);if(c.mediaProfile.faceRect)validateFaceRect(c.mediaProfile.faceRect,{width:8192,height:8192});}for(const v of c.portraitVariants||[])if(v.patch)v.patch=validateExpressionPatch(v.patch);}
  list(p.sessions,'世界线',1000); assert(p.sessions.length,'工程至少需要一条世界线');
  if(p.removedAssets){list(p.removedAssets,'已移除素材');for(const a of p.removedAssets){assetReference(a.asset);assert(a.filename===a.asset.filename&&MEDIA_KINDS.includes(a.kind),'移除素材记录无效');text(a.title,'移除素材名称',120);}}
  assert(p.sessions.some(s=>!s.archivedAt),'至少保留一条可用世界线');
  const ids = new Set();
  for (const s of p.sessions) {
    if(s.immersive){object(s.immersive,'沉浸配置');assert(Object.keys(s.immersive).every(k=>k==='player'),'不支持的沉浸配置');s.immersive.player=immersivePlayer(s.immersive.player);}
    safeId(s.id); assert(!ids.has(s.id),'世界线 ID 重复'); ids.add(s.id); text(s.name,'世界线名称',100); events(s.events,'剧情事件');
    if(s.removedAssets){list(s.removedAssets,'镜头移除素材');assert(s.removedAssets.every(n=>typeof n==='string'&&assetName.test(n)),'镜头移除素材名称无效');}
    if(s.shotGroups){list(s.shotGroups,'镜头组',500);const grouped=new Set(),groupIds=new Set();for(const g of s.shotGroups){safeId(g.id);assert(!groupIds.has(g.id),'镜头组 ID 重复');groupIds.add(g.id);text(g.name,'镜头组名称',100);list(g.turnIds,'组内镜头',500);assert(g.turnIds.length>=2,'镜头组至少包含两个镜头');for(const id of g.turnIds){safeId(id);assert(!grouped.has(id),'镜头组重叠');grouped.add(id);}}}
    if(s.checkpoints){list(s.checkpoints,'恢复点');for(const c of s.checkpoints){safeId(c.id);assert(Number.isInteger(c.seq)&&c.seq>=0&&c.seq<=s.events.length,'恢复点位置无效');text(c.label,'恢复点名称',200);}}
    for (const e of s.events) {
      assert(['immersive.directed','branch.snapshot','worldbook.applied','turn.committed','turn.edited','stage.composed','stage.cue.composed','asset.attached','shot.image.bound','voice.attached','voice.volume.saved','dialogue.text.saved','audio.cued','audio.region.saved','audio.region.removed','scene.effects.saved'].includes(e.type),'不支持的剧情事件：' + e.type);
      if(e.type==='immersive.directed'){text(e.data.text,'创作指导',12000);if(e.data.images){list(e.data.images,'参考图片',4);e.data.images.forEach(assetReference);}if(e.data.documents){list(e.data.documents,'参考文档',4);for(const d of e.data.documents){text(d.name,'文档名',180);text(d.text,'参考文本',12000);}}}
      if (e.type === 'branch.snapshot') { list(e.data.frames,'分叉镜头'); object(e.data.state,'分叉状态'); for(const f of e.data.frames){object(f,'分叉镜头');object(f.assets,'分叉素材');f.scene=validateScene(f.scene,p.characters,{author:true});validateFrameVoices(f);validateShotStructure(f,p);}validateRegionTargets(e.data.frames); }
      if(e.type==='scene.effects.saved'){safeId(e.data.turnId);e.data.effects=validateSceneEffects(e.data.effects);}
      if(e.type==='audio.region.saved'){safeId(e.data.turnId);validateAudioRegion(e.data.region);assetReference(e.data.region.asset);assert(e.data.region.targets[0].turnId===e.data.turnId,'声音范围起点无效');}
      if(e.type==='audio.region.removed')safeId(e.data.id);
      if (e.type === 'turn.committed') e.data.scene=validateScene(e.data.scene,p.characters,{author:true});
      if (e.type === 'turn.edited') object(e.data.patch,'镜头修改');
      if(e.type==='stage.cue.composed'){
        safeId(e.data.turnId);
        assert(Number.isInteger(e.data.lineIndex)&&e.data.lineIndex>0&&e.data.lineIndex<500,'画面属性位置无效');
        object(e.data.patch,'段落画面修改');
        assert(Object.keys(e.data.patch).every(k=>['stage','cast'].includes(k)),'段落画面修改字段无效');
        object(e.data.patch.stage,'段落画面');
      }
      if(['dialogue.text.saved','audio.cued'].includes(e.type)){safeId(e.data.turnId);assert(Number.isInteger(e.data.lineIndex)&&e.data.lineIndex>=0&&e.data.lineIndex<500,'文本段落序号无效');if(e.type==='audio.cued')validateCue(e.data.cue);else validateDialogueDraft(e.data.draft);}
      if(e.type==='voice.volume.saved'){safeId(e.data.turnId);assert(Number.isInteger(e.data.lineIndex)&&e.data.lineIndex>=0&&e.data.lineIndex<500&&/^[a-f0-9]{64}\.(wav|mp3|flac|ogg|m4a)$/.test(e.data.filename)&&Number.isFinite(e.data.volume)&&e.data.volume>=0&&e.data.volume<=1,'配音音量事件无效');}
      if(e.type==='voice.attached'){safeId(e.data.turnId);assert(Number.isInteger(e.data.lineIndex)&&e.data.lineIndex>=0&&e.data.lineIndex<500,'配音对白序号无效');if(e.data.voice!==null)validateVoice(e.data.voice);}
      if (e.type === 'asset.attached') { assert(MEDIA_KINDS.includes(e.data.kind),'事件素材类型无效'); assetReference(e.data.asset); }
      if(e.type==='shot.image.bound'){safeId(e.data.turnId);validateShotImageBinding(e.data.binding);}
    }
  }
  for (const s of p.sessions) assert(!s.parentId || ids.has(s.parentId),'世界线父分支丢失');
  validateStoryRouting(p);
  for (const key of ['uiEvents','characterEvents','libraryEvents','projectEvents']) if (p[key]) events(p[key],key);
  for(const e of p.projectEvents||[])if(['asset.image.adopted','asset.image.adoption.restored'].includes(e.type))validateImageAdoption(e);
  for (const key of ['uiAssets','libraryAssets','assetChapters','worldbookHistory']) if (p[key]) list(p[key],key);
  for (const a of p.uiAssets || []) { safeId(a.id); assert(Object.hasOwn(UI_SLOTS,a.slot),'UI 素材位置无效'); assetReference(a.asset); assert(a.asset.mime?.startsWith('image/'),'UI 素材格式无效'); }
  const chapters = new Set();
  for (const c of p.assetChapters || []) { safeId(c.id); text(c.name,'章节名',100); assert(!chapters.has(c.id),'章节 ID 重复'); chapters.add(c.id); }
  for (const a of p.libraryAssets || []) {
    safeId(a.id); text(a.name,'素材名称',120); assert(MEDIA_KINDS.includes(a.kind),'素材类别无效'); assetReference(a.asset);
    assert(a.asset.mime?.startsWith(a.kind==='video'?'video/':['sfx','bgm','voice'].includes(a.kind)?'audio/':'image/'),'素材类别与格式不符');
    assert(a.scope === 'common' || (a.scope === 'chapter' && chapters.has(a.chapterId)),'素材目录无效');
  }
  if(p.assetKinds){object(p.assetKinds,'素材分类');for(const [filename,kind] of Object.entries(p.assetKinds)){assert(assetName.test(filename)&&MEDIA_KINDS.includes(kind),'素材分类无效');const image=/\.(png|jpg|jpeg|webp|gif)$/.test(filename),audio=/\.(wav|mp3|flac|ogg|m4a)$/.test(filename);assert((image?['background','cg','portrait','ui']:audio?['bgm','sfx','voice']:['video']).includes(kind),'素材类别与格式不符');}}
  if (p.worldbook) validateWorldBook(p.worldbook);
  if(p.mechanics)p.mechanics=validateMechanics(p.mechanics,{...p,sessions:p.sessions.map(s=>({...s,...projectState(s)}))});
  if (p.pinned !== undefined) assert(typeof p.pinned === 'boolean','置顶状态无效');
  if (p.archivedAt) text(p.archivedAt,'归档时间',60);
  for (const key of ['createdAt','updatedAt']) assert(typeof p[key] === 'string' && Number.isFinite(Date.parse(p[key])), '工程时间无效');
  validateEpisodes(p,snapshot=>{const checked=structuredClone(snapshot);validateProject(checked);const catalog=[...projectDependencies(snapshot).assets.values()].flatMap(asset=>['background','cg','portrait','bgm','sfx','voice','ui'].map(kind=>({kind,asset})));for(const f of projectState(checked.sessions[0]).frames)validateComposition(f.composition,checked,catalog);});
}
function gameplayRequirements(project, registry) {
  const bindings = project.mechanics?.modules || [];
  if (!bindings.length) return [];
  const catalog = registry?.describe([], false).plugins || [];
  const requirements = new Map();
  for (const {pluginId, version, capabilityId} of bindings) {
    const key = pluginId+'@'+version;
    const pkg = catalog.find(p=>p.id===pluginId);
    const available = [...(pkg?.capabilities || []), ...(pkg?.compatibilityCapabilities || [])].find(c => c.id === capabilityId && c.ready && c.version === version && c.gameplay);
    const entry = requirements.get(key) || {pluginId, name:registry?.gameplayName?.(pluginId,version) || pkg?.name || pluginId, version, bindings:0, ready:true};
    entry.bindings++;
    entry.ready &&= !!available;
    requirements.set(key, entry);
  }
  return [...requirements.values()];
}

function summary(p, dependencies, bytes, legacy) {
  return { title:p.title, sessions:p.sessions.length, scenes:p.sessions.reduce((n,s)=>n+projectState(s).frames.length,0), characters:p.characters.length, assets:dependencies.assets.size, fonts:dependencies.fonts.size, bytes, legacy, warnings:legacy?['旧 JSON 未携带文件：本次依赖当前工作区已有素材和字体。']:[] };
}
function decodeResource(r, extensionCheck) {
  object(r,'资源'); assert(extensionCheck(r.filename),'资源路径无效');
  assert(typeof r.data === 'string' && r.data.length <= PACKAGE_LIMIT && /^[A-Za-z0-9+/]*={0,2}$/.test(r.data),'资源编码无效');
  const bytes = Buffer.from(r.data,'base64');
  assert(bytes.length && bytes.length === r.bytes && hash(bytes) === r.sha256 && r.filename.startsWith(r.sha256+'.'),'资源文件校验失败：'+r.filename);
  return bytes;
}
export async function exportProjectPackage(store, source, {chunked=false}={}) {
  const project = structuredClone(source);
  // Include successful job outputs that older versions did not register in the library.
  const catalog = (await assetLibrary(store)).items.filter(a=>a.references.some(r=>r.projectId===project.id));
  const extras = catalog.filter(a=>!project.libraryAssets?.some(b=>b.kind===a.kind&&b.asset.filename===a.asset.filename)).map(a=>({kind:a.kind,name:(a.organizations?.find(o=>o.projectId===project.id)?.name||a.title||a.kind).slice(0,120),asset:a.asset}));
  const dependencies = projectDependencies({project,extras}), resources = [], fonts = []; let total = 0;
  for (const [filename] of dependencies.assets) {
    let bytes; try { bytes = await readFile(join(store.root,'assets',filename)); } catch { throw new AppError('素材文件缺失，无法完整导出：'+filename); }
    const sha256 = hash(bytes); assert(filename.startsWith(sha256+'.'),'素材文件校验失败：'+filename);
    total += bytes.length; assert(total <= RESOURCE_LIMIT,'工程资源超过 512 MiB，暂不支持打包');
    resources.push({filename,sha256,bytes:bytes.length,data:bytes.toString('base64')});
  }
  const available = await fontLibrary(store);
  for (const id of dependencies.fonts) {
    const frozen=dependencies.frozenFonts.get(id),f = frozen?{...frozen,id,filename:frozen.file,builtin:false}:available.find(f=>f.id===id); assert(f,'引用字体已丢失：'+id);
    assert(f.embed && f.licenseText,'字体未获准嵌入或缺少授权文本，请先在字体管理中处理：'+f.name);
    const bytes = await fontBytes(store,f); total += bytes.length; assert(total <= RESOURCE_LIMIT,'工程资源超过 512 MiB，暂不支持打包');
    const filename = f.sha256 + extname(f.filename);
    fonts.push({id:f.id,name:f.name,category:f.category,weight:f.weight,filename,sha256:f.sha256,bytes:bytes.length,embed:true,license:f.license||'',licenseText:f.licenseText,...(frozen?{frozen:true}:{}),data:bytes.toString('base64')});
  }
  const payload = {project,extras};
  const envelope = {format,version,createdAt:new Date().toISOString(),checksum:hash(payload),...payload,resources,fonts};
  const metadata = JSON.stringify({...envelope,resources:resources.map(r=>({...r,data:''})),fonts:fonts.map(f=>({...f,data:''}))});
  const base64Characters = [...resources,...fonts].reduce((total,r)=>total+r.data.length,0);
  if(chunked||metadata.length+base64Characters>bufferConstants.MAX_STRING_LENGTH||Buffer.byteLength(metadata)+base64Characters>PACKAGE_LIMIT)return encodePackageRecords(envelope);
  const raw = Buffer.from(JSON.stringify(envelope));
  assert(raw.length <= PACKAGE_LIMIT,'工程包超过 512 MiB');
  return compress(raw,{level:6});
}
export async function inspectProjectPackage(store, input) {
  assert(input.length && input.length <= PACKAGE_LIMIT,'工程包为空或超过 512 MiB',413);
  let envelope;
  try { const raw = input[0]===0x1f && input[1]===0x8b ? await decompress(input,{maxOutputLength:INFLATED_LIMIT}) : input; envelope = decodePackageEnvelope(raw); }
  catch { throw new AppError('工程包损坏、解压后过大或不是有效 JSON；请选择 .galgame 或旧事件备份 JSON'); }
  object(envelope,'工程包');
  const legacy = envelope.format === undefined;
  if (!legacy) { assert(envelope.format===format && [version,2].includes(envelope.version),'不支持的工程包格式或版本'); assert(envelope.checksum === hash({project:envelope.project,extras:envelope.extras}),'工程内容校验失败'); }
  const project = structuredClone(legacy?envelope:envelope.project), extras = legacy?[]:envelope.extras;
  list(extras,'附加素材');
  let dependencies;
  try { dependencies=projectDependencies({project,extras}); validateProject(project); } catch(e) { throw new AppError('工程结构无效：'+e.message); }
  for (const a of extras) { assert(MEDIA_KINDS.includes(a.kind),'附加素材类型无效'); text(a.name,'素材名称',120); assetReference(a.asset); assert(a.asset.mime?.startsWith(a.kind==='video'?'video/':['sfx','bgm','voice'].includes(a.kind)?'audio/':'image/'),'附加素材类别与格式不符'); }
  const assets = new Map(), fonts = new Map(); let total = 0;
  const addSize = bytes => { total += bytes.length; assert(total <= RESOURCE_LIMIT,'工程资源超过 512 MiB'); };
  if (!legacy) {
    list(envelope.resources,'资源',20000); list(envelope.fonts,'字体',1000);
    for (const r of envelope.resources) {
      const bytes = decodeResource(r,n=>assetName.test(n)); assert(!assets.has(r.filename) && dependencies.assets.has(r.filename),'资源重复或不属于工程');
      addSize(bytes); assets.set(r.filename,bytes);
    }
    for (const f of envelope.fonts) {
      assert(typeof f.id==='string' && /^[a-z0-9_-]{1,80}$/.test(f.id) && dependencies.fonts.has(f.id) && !fonts.has(f.id),'字体 ID 重复或无效');
      const bytes = decodeResource(f,n=>/^[a-f0-9]{64}\.(ttf|otf|woff2?)$/.test(n)); validateFont(bytes,extname(f.filename));
      assert(f.embed === true && text(f.licenseText,'字体授权',50000),'字体不允许嵌入'); text(f.name,'字体名称',100); text(f.category,'字体分类',40); text(f.license,'字体授权备注',500,true);
      const frozen=dependencies.frozenFonts.get(f.id);assert(!frozen||frozen.file===f.filename&&frozen.sha256===f.sha256&&frozen.licenseText===f.licenseText&&frozen.name===f.name,'章节字体资源与冻结资料不符');
      addSize(bytes); fonts.set(f.id,{frozen:!!frozen,font:{id:f.id,name:f.name,category:f.category,weight:'100 900',filename:f.filename,sha256:f.sha256,bytes:bytes.length,embed:true,license:f.license,licenseText:f.licenseText,builtin:false,createdAt:new Date().toISOString()},bytes});
    }
  }
  for (const [filename] of dependencies.assets) {
    if (legacy) { let bytes; try { bytes=await readFile(join(store.root,'assets',filename)); } catch { throw new AppError('旧备份缺少素材，请使用原工作区导出的完整工程包：'+filename); } assert(hash(bytes)===filename.slice(0,64),'本地素材校验失败'); addSize(bytes); assets.set(filename,bytes); }
    assert(assets.has(filename),'工程包缺少素材：'+filename);
  }
  const localFonts = await fontLibrary(store);
  for (const id of dependencies.fonts) {
    const frozen=dependencies.frozenFonts.get(id),local = frozen?{...frozen,id,filename:frozen.file,builtin:false}:localFonts.find(f=>f.id===id), packaged = fonts.get(id);
    if (legacy) { assert(local,'旧备份缺少字体：'+id); addSize(await fontBytes(store,local)); }
    else { assert(packaged,'工程包缺少字体：'+id); assert(!local || local.sha256===packaged.font.sha256,'本地字体 ID 与工程包冲突：'+id); if(local&&!frozen)await fontBytes(store,local); }
  }
  const catalog = [...dependencies.assets.values()].flatMap(asset => (asset.mime.startsWith('video/')?['video']:asset.mime.startsWith('audio/')?['bgm','sfx','voice']:['background','cg','portrait','ui']).map(kind=>({kind,asset})));
  try {
    for (const s of project.sessions) {
      const frames = projectState(s).frames, ids = new Set();validateRegionTargets(frames);
      for (const f of frames) { object(f.assets,'镜头素材'); for(const [kind,a] of Object.entries(f.assets)){assert(MEDIA_KINDS.includes(kind),'镜头素材类别无效');assetReference(a);} safeId(f.id); assert(!ids.has(f.id),'镜头 ID 重复'); ids.add(f.id); validateScene(f.scene,project.characters,{author:true});validateFrameVoices(f);validateShotStructure(f,project); if(f.composition) validateComposition(f.composition,project,catalog); }
    }
    // UI validates against package assets; font files were already checked above.
    if (project.gameUI) { const config=structuredClone(project.gameUI); if(config.theme)config.theme.fontId='system'; const normalized=await validateGameUI({hasAsset:async name=>assets.has(name)},config,catalog);normalized.theme.fontId=project.gameUI.theme?.fontId||'system';project.gameUI=normalized; }
    for(const e of project.episodes||[])for(const v of e.versions){const config=structuredClone(v.snapshot.gameUI);if(config.theme)config.theme.fontId='system';await validateGameUI({hasAsset:async name=>assets.has(name)},config,catalog);}
    // A malformed historical UI record must not poison the workspace-wide asset index.
    await assetLibrary({list:async group=>group==='projects'?[project]:[]});
  } catch (e) { throw new AppError('工程结构无效：'+e.message); }
  const receipt=summary(project,dependencies,total,legacy);
  if(project.assetEditNodes?.length){
    const ready=store.plugins?.readyCapabilities()||[];
    const missing=project.assetEditNodes.filter(n=>!ready.some(c=>c.pluginId===n.pluginId && c.id===n.capabilityId && c.assetNode?.inputs.includes(n.sourceAssetId.split(':')[0])));
    if(missing.length)receipt.warnings.push('继续编辑素材节点需在工坊安装：'+[...new Set(missing.map(n=>n.pluginId))].join('、')+'。已保存的素材可直接使用。');
  }
  return {project,extras,assets,fonts,summary:{...receipt,gameplayPlugins:gameplayRequirements(project,store.plugins)}};
}
export async function installPackageResources(store, prepared) {
  // No project becomes visible until all content-addressed files are present.
  for (const [filename,bytes] of prepared.assets) await writeFile(join(store.root,'assets',filename),bytes);
  await store.lock('fonts',async()=>{
    const local = await fontLibrary(store), state = await store.readJson(join(store.root,'fonts.json'),{imported:[],overrides:{}});
    for (const {font,bytes,frozen} of prepared.fonts.values()) {
      if(frozen){await mkdir(join(store.root,'fonts'),{recursive:true});await writeFile(join(store.root,'fonts',font.filename),bytes);continue;}
      const existing = local.find(f=>f.id===font.id);
      if (existing) { assert(existing.sha256===font.sha256,'字体 ID 冲突'); continue; }
      await mkdir(join(store.root,'fonts'),{recursive:true}); await writeFile(join(store.root,'fonts',font.filename),bytes); state.imported.push(font);
    }
    if (prepared.fonts.size) await store.atomic(join(store.root,'fonts.json'),state);
  });
}
