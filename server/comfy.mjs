import {validateToolInput} from './tool-input.mjs';
import {CROP_CAPABILITY} from './plugins.mjs';
import {portraitSourceSize,validatePortraitCrop,portraitCropWorkflow,cropHost,PORTRAIT_CROP_PROCESSOR} from './portrait-crop.mjs';
import {musicMode,configureYue2,applyYue2Inputs,prepareYue2Music} from './yue2-music.mjs';
import {normalizeSampling,assertSampling,samplingContracts} from './sampling-profiles.mjs';
import {validateImageLayout,layoutSpatialPrompt,LAYOUT_PROMPT_LIMIT} from '../web/image-layout.mjs';
import {imageSize,expressionReference,expressionPixels,validateFaceRect,voiceFingerprint,fixedDialogueCaption,
  FULL_PORTRAIT_VARIANT, fullPortraitChange, faceOnlyPortrait, fullPortraitSources, fullPortraitReference, fullPortraitPrompt, checkedPortraitAlpha,fullVariantStageAsset} from './character-media.mjs';
import {RMBG_WORKFLOW_ID,BEN2_WORKFLOW_ID,withPortraitMatting,portraitMattingInfo,legacyAutomaticMatting} from './background-removal.mjs';
import {nativePortraitAlpha,portraitBackgroundPolicy,portraitBackgroundPrompt} from './portrait-background.mjs';
import {resolveEnhancer,enhancerIdentity} from './prompt-enhancer.mjs';
import {prepareUIGeneration,uiGenerationGuide} from './ui-generation.mjs';
import { mediaProfile, profileSnapshot, generateMedia } from './providers.mjs';
import {FIXED, renderFixed} from './fixed-media.mjs';
import { writeFile, readFile } from 'node:fs/promises';
import {persistPsd,PSD_LIMIT} from './live2d.mjs';
import {seeThroughWorkflow,SEETHROUGH_NODES} from './seethrough-workflow.mjs';
import {saveLive2DModel,attachBackgroundRemovedPortrait,attachCroppedPortrait} from './engine.mjs';
import { randomInt } from 'node:crypto';
import { join, extname, basename } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { id, hash, clone, assert, text, endpoint, fetchJson, jsonHeaders, MEDIA_KINDS, MIME, redact, connectionKey } from './util.mjs';
import { getSession, projectState, appendEvent, attachCharacterPortrait, attachUIAsset, attachDialogueVoice } from './engine.mjs';
import { ENHANCER_VERSION } from './prompt-enhancer.mjs';
import { QWEN_EDIT, QWEN_T2I } from './prompt-templates.mjs';
import { inspectPngAlpha } from './png-alpha.mjs';
import {UI_SLOTS} from '../web/ui-config.mjs';
import {uiAtlasGuide,UI_ATLAS_CONTRACT,sliceUiAtlas} from './ui-atlas.mjs';
import {titleArtGuide,titleArtPrompt} from './ui-title.mjs';
import {workflowReferences,applyReferences} from './reference-inputs.mjs';
import {defaultCGSize} from './cg-scene.mjs';
import {libraryLocation,registerLibraryAsset,assetKindNames} from './library.mjs';
import {validateLora, applyWorkflowLora, checkWorkflowLora} from './workflow-lora.mjs';
export const comfyConfigForKind = (config, kind) => ({...config, baseUrl: kind === 'voice' && config.voiceBaseUrl ? config.voiceBaseUrl : config.baseUrl});
export const workflowSupportsKind = (workflow, kind) => (workflow.supportedKinds || [workflow.kind]).includes(kind);
const expectedMediaPrefix=kind=>['bgm','sfx','voice'].includes(kind)?'audio/':kind==='video'?'video/':'image/';

export function validateWorkflow(input) {
  const graph = input.graph?.prompt || input.graph;
  assert(graph && typeof graph === 'object' && !Array.isArray(graph) && !graph.nodes, '请导入 ComfyUI 的 API 格式工作流，不是 UI 格式');
  const nodes = Object.entries(graph); assert(nodes.length > 0 && nodes.length <= 1000, '工作流节点数量无效');
  for (const [key, node] of nodes) assert(/^[a-zA-Z0-9_-]+$/.test(key) && node && typeof node.class_type === 'string' && node.inputs && typeof node.inputs === 'object' && !Array.isArray(node.inputs), '无效的 API 工作流节点 ' + key);
  assert(MEDIA_KINDS.includes(input.kind), '素材类型无效');
  assert(Array.isArray(input.bindings) && input.bindings.length <= 40, '需要输入映射列表');
  const targets = new Set();
  const bindings = input.bindings.map(b => {
    const node = String(b.node), field = String(b.input); assert(Object.hasOwn(graph, node) && Object.hasOwn(graph[node].inputs, field) && !['__proto__', 'prototype', 'constructor'].includes(field), '映射的节点/输入不存在');
    assert(['prompt', 'negative', 'seed', 'reference', 'lyrics', 'caption'].includes(b.source), '映射来源无效');
    assert(!targets.has(node + ':' + field), '同一个输入不能重复映射'); targets.add(node + ':' + field);
    return { node, input: field, source: b.source };
  });
  assert(bindings.some(b => b.source === 'prompt') || input.backgroundRemoval===true&&bindings.some(b=>b.source==='reference'), '至少映射一个正向提示词输入；抠图工作流需参考图输入');
  return { id: id(), name: text(input.name, '工作流名称', 120), kind: input.kind, graph: clone(graph), bindings, ...(input.lora ? {lora:validateLora({...input,graph})} : {}), createdAt: new Date().toISOString() };
}
// Qwen Image 2.1's text encoder takes references through its autogrow 'images.*'
// sockets with min 0: with none connected it emits a zero latent and behaves as a
// plain text-to-image sampler, and the studio_canvas LatentUpscale sizes it.
// So a Qwen graph bound to 'reference' can run text-to-image when no reference
// was picked instead of failing; custom workflows keep the strict contract.
function qwenT2iFallback(workflow, graph, params) {
  if (params.reference || params.references?.length) return false;
  if (!workflow.bindings.some(b => b.source === 'reference')) return false;
  return Object.values(graph).some(n => n.class_type === 'TextEncodeQwenImage21');
}
function dropReferenceWiring(workflow, graph) {
  const orphans = new Set();
  for (const binding of workflow.bindings) if (binding.source === 'reference' && graph[binding.node]) orphans.add(binding.node);
  for (const node of Object.values(graph)) if (node.class_type === 'TextEncodeQwenImage21') for (const key of Object.keys(node.inputs)) {
    const source = Array.isArray(node.inputs[key]) ? node.inputs[key][0] : undefined;
    if (key.startsWith('images.')) { delete node.inputs[key]; if (typeof source === 'string') orphans.add(source); }
  }
  const stillUsed = new Set(Object.values(graph).flatMap(n => Object.values(n.inputs).filter(v => Array.isArray(v)).map(v => v[0])));
  for (const node of orphans) if (!stillUsed.has(node)) delete graph[node];
}
export function materialize(workflow, params) {
  assertSampling(workflow);
  const graph = clone(workflow.graph);
  const optionalVoiceReference = workflow.irodori && !params.reference;
  const t2i = qwenT2iFallback(workflow, graph, params);
  for (const binding of workflow.bindings) {
    if ((t2i || optionalVoiceReference) && binding.source === 'reference') continue;
    const value = params[binding.source] ?? (binding.source === 'caption' ? '' : undefined);
    assert(value !== undefined && value !== null && (binding.source !== 'reference' || value), '缺少工作流参数: ' + binding.source);
    graph[binding.node].inputs[binding.input] = value;
  }
  if (optionalVoiceReference) { delete graph['4']; delete graph['5']; delete graph['2'].inputs.reference; }
  if (t2i) dropReferenceWiring(workflow, graph);
  if(params.references?.length)applyReferences(graph,workflow.referenceInputs,params.references);
  applyYue2Inputs(workflow,graph,params);
  return applyWorkflowLora(workflow, graph);
}
export function applyOutputSize(workflow,{width,height}={}) {
  if(width===undefined&&height===undefined)return;
  for(const [input,value] of Object.entries({width,height})){
    const control=workflow.controls?.find(c=>c.input===input&&c.type==='number');
    assert(control,'此工作流未提供输出尺寸控制，请在 ComfyUI 工作流中配置');
    assert(Number.isInteger(value)&&value>=control.min&&value<=control.max&&value%control.step===0,'输出'+(input==='width'?'宽度':'高度')+'须为 '+control.min+'–'+control.max+' 之间的 '+control.step+' 的倍数');
  }
  for(const [input,value] of Object.entries({width,height})){const control=workflow.controls.find(c=>c.input===input&&c.type==='number');workflow.graph[control.node].inputs[input]=value/(control.scale||1);}
}
export function applyAudioDuration(workflow, seconds) {
  if(seconds===undefined)return;
  const yue=Object.values(workflow.graph||{}).filter(n=>n.class_type==='YuE2GenerateMusic');
  if(yue.length){assert(Number.isInteger(seconds)&&seconds>=1&&seconds<=600,'YuE2 音频上限须为 1–600 秒');for(const n of yue)n.inputs.max_duration=seconds;return;}
  const spec=workflow.audioDuration;
  assert(spec,'此工作流未提供音效时长控制');
  assert(typeof seconds==='number'&&Number.isFinite(seconds)&&seconds>=spec.min&&seconds<=spec.max&&Math.abs(seconds/spec.step-Math.round(seconds/spec.step))<1e-6,'音效时长须为 '+spec.min+'–'+spec.max+' 秒，步长 '+spec.step);
  for(const target of spec.targets)workflow.graph[target.node].inputs[target.input]=seconds;
}
export function applyVideoDuration(workflow,seconds){
  if(seconds===undefined)return;
  const spec=workflow.videoDuration;assert(spec,'此工作流未提供视频时长控制');
  assert(Number.isFinite(seconds)&&seconds>=spec.min&&seconds<=spec.max,'视频时长须为 '+spec.min+'–'+spec.max+' 秒');
  const frames=Math.max(spec.frameOffset,Math.round((seconds*spec.fps-spec.frameOffset)/spec.frameStep)*spec.frameStep+spec.frameOffset);
  workflow.graph[spec.node].inputs[spec.input]=frames;
}
// Explicit ratio-to-size utility. The generation queue never applies model-proposed ratios.
export function canvasForRatio(workflow, ratio, budget = 1024 * 1024) {
  const match = /^([1-9]\d{0,3}):([1-9]\d{0,3})$/.exec(String(ratio || '').trim());
  if (!match) return null;
  const [w, h] = ['width', 'height'].map(input => workflow.controls?.find(c => c.input === input && c.type === 'number'));
  if (!w || !h) return null;
  const [rw, rh] = [Number(match[1]), Number(match[2])];
  // Qwen 2.1 covers roughly 21:9 to 9:21 and the edit template allows 9:2 panel
  // grids; past 5:1 in either direction the value is a model slip, not a canvas.
  if (rw / rh > 5 || rh / rw > 5) return null;
  const scale = Math.sqrt(budget / (rw * rh));
  const snap = (value, control) => Math.min(control.max, Math.max(control.min, Math.round(value / (control.step || 1)) * (control.step || 1)));
  return { width: snap(rw * scale, w), height: snap(rh * scale, h) };
}
export function applyRatioCanvas(workflow, ratio, { userSized = false } = {}) {
  if (userSized || !ratio) return null;
  const size = canvasForRatio(workflow, ratio);
  if (!size) return null;
  try { applyOutputSize(workflow, size); } catch { return null; }
  return size;
}
export const isQwenImage21Workflow = workflow => Object.values(workflow.graph || {}).some(n => n?.class_type === 'TextEncodeQwenImage21');
// Qwen Image 2.1 workflows use the vendor's own system prompts: the observer
// rewriter with no reference, the edit enhancer once one is attached.
export function qwenImage21Template(workflow, kind, referenceCount) {
  if (['bgm', 'sfx', 'voice'].includes(kind) || !isQwenImage21Workflow(workflow)) return '';
  return referenceCount ? QWEN_EDIT : QWEN_T2I;
}
export function referenceHints(references) {
  return (references || []).slice(0, 16).map((name, index) => {
    const size = /(\d{3,5})[x×](\d{3,5})/i.exec(String(name));
    return '图' + (index + 1) + '：' + String(name).slice(-80) + (size
      ? '；文件名推断宽高比 ' + size[1] + ':' + size[2] + '，仅供参考，不代表画面内容'
      : '；实际尺寸未知，需要跟随输入图时使用 ratio_follow');
  });
}
// Project rules the official templates cannot infer from a free-text brief.
export function enhancementConstraints({ kind, workflow, character }) {
  const rules = [];
  if (kind === 'background') rules.push('背景图默认画面中不出现人物；用户明确提到人物时才保留其数量与位置。');
  if (kind === 'portrait') rules.push('只描述这一个角色，画面中不出现第二个角色。');
  if (character?.appearance) rules.push('角色「' + character.name + '」的既定外观（不得改变身份特征）：' + String(character.appearance).slice(0, 400));
  if (nativePortraitAlpha(workflow)) rules.push('工作流要求原生透明背景：角色之外全部为透明像素，画面中没有背景、地面、边框或投影。');
  else if(kind==='portrait')rules.push('生成模型不支持原生透明：人物之外使用均匀平坦的纯白或明确指定的纯黑背景，背景色连续一致；透明通道由后续独立抠图产生。');
  return rules;
}

function headers(config) { const key = connectionKey(config, 'GAL_STUDIO_COMFY_KEY'); return { ...jsonHeaders, ...(key ? { Authorization: 'Bearer ' + key } : {}) }; }
export async function comfyHealth(config) {
  const data = await fetchJson(endpoint(config.baseUrl) + '/system_stats', { headers: headers(config) }, 8000);
  return { ok: true, version: data.system?.comfyui_version || 'unknown', devices: (data.devices || []).map(d => ({ name: d.name, type: d.type, vramTotal: d.vram_total, vramFree: d.vram_free })) };
}
export async function uploadReference(config, filename, bytes, kind = 'image') {
  assert((kind === 'voice' ? ['.wav','.mp3','.flac','.ogg','.m4a'] : ['.png', '.jpg', '.jpeg', '.webp']).includes(extname(filename).toLowerCase()), kind === 'voice' ? '参考音频支持 WAV/MP3/FLAC/OGG/M4A' : '参考图只支持 PNG/JPEG/WebP');
  const form = new FormData(); form.append('image', new Blob([bytes]), basename(filename)); form.append('overwrite', 'false');
  const h = headers(config); delete h['Content-Type'];
  const data = await fetchJson(endpoint(config.baseUrl) + '/upload/image', { method: 'POST', headers: h, body: form });
  assert(typeof data.name === 'string', 'ComfyUI 未返回参考图名称');
  return { reference: data.subfolder ? data.subfolder + '/' + data.name : data.name };
}
function characterAutomaticGuard(character,variant){
  return {type:'character',appearance:character.appearance,description:character.description,filename:character.portrait?.filename||null,...(variant?{variantId:variant.id,variantFilename:character.portraitVariants?.find(v=>v.id===variant.id)?.asset.filename||null}:{})};
}
function frameAutomaticGuard(frame,kind){
  const slot=kind==='cg'?'background':kind;
  return {type:'frame',prompt:frame.scene.media?.[kind]||'',filename:Object.hasOwn(frame.composition||{},slot)?frame.composition[slot]?.filename||null:frame.assets?.[kind]?.filename||null,
    ...(kind==='cg'?{composition:frame.composition?hash(frame.composition):null}:{})};
}
export class MediaQueue {
  constructor(store, getSettings, { enhance, plugins } = {}) { this.plugins = plugins; this.cropExecutors = new WeakMap(); this.apiAdapters = new WeakMap(); this.store = store; this.getSettings = getSettings; this.enhance = enhance; this.enhancers=new WeakMap(); this.jobs = new Map(); this.controllers = new Map(); this.runs = new Map(); this.listeners = new Set(); this.active = 0; this.stopped = false; }
  resolveAdapter(protocol) {
    const adapter = this.plugins?.mediaAdapters()[protocol];
    assert(adapter,'请先安装对应媒体协议插件：'+protocol,409);
    return adapter;
  }
  async enqueuePortraitCrop(projectId,input){
    assert(this.plugins, '请先安装原生立绘裁切插件', 409);
    return this.store.lock('crop-admission:'+projectId, () => this.plugins.use(projectId,CROP_CAPABILITY,plugin => this.#acceptPortraitCrop(projectId, input, plugin)));
  }
  async #acceptPortraitCrop(projectId,input,plugin){
    const capability = plugin.manifest.capabilities.find(c => c.id === CROP_CAPABILITY);
    validateToolInput(capability.parameters, input);
    assert(input.projectId === undefined || input.projectId === projectId, '裁切参数与目标项目不一致', 409);
    const project=await this.store.get('projects',projectId),character=project.characters.find(c=>c.id===input.characterId);
    assert(character,'角色不存在');assert(Number.isInteger(input.revision)&&project.revision===input.revision,'作品已变化，请刷新后再裁切',409);
    const source=character.designPortrait;assert(source&&source.filename===input.sourceFilename,'请指定当前角色的高清设定原图',409);
    assert(/^[a-f0-9]{64}\.(png|jpg|jpeg)$/.test(source.filename),'原图裁切支持 PNG/JPEG');
    const bytes=await readFile(join(this.store.root,'assets',source.filename));assert(hash(bytes)===source.filename.slice(0,64),'设定原图校验失败');
    const sourceSize=portraitSourceSize(bytes),rect=validatePortraitCrop(input.rect,sourceSize),removeBackground=input.removeBackground??false;
    assert(typeof removeBackground==='boolean','抠图开关无效');assert(input.replaceStageUses===undefined||typeof input.replaceStageUses==='boolean','同步镜头开关无效');assert(['waist','bust'].includes(input.framing||'waist'),'构图无效');
    const existing=[...this.jobs.values()].find(j=>j.backend==='local'&&j.target==='portrait-crop'&&j.projectId===projectId&&j.characterId===character.id&&j.sourceAsset.filename===source.filename&&JSON.stringify(j.crop.rect)===JSON.stringify(rect)&&j.crop.requestedBackgroundRemoval===removeBackground&&j.crop.framing===(input.framing||'waist')&&j.crop.replaceStageUses===(input.replaceStageUses??false)&&['queued','running'].includes(j.status));if(existing)return existing;
    assert([...this.jobs.values()].filter(j=>['queued','running'].includes(j.status)).length<128,'素材队列已满');
    const workflow=portraitCropWorkflow(rect),crop={source:clone(source),sourceSize,rect,removeBackground:false,requestedBackgroundRemoval:removeBackground,replaceStageUses:input.replaceStageUses??false,matting:null,framing:input.framing||'waist',previousStage:character.portrait?.filename||null};
    const job={id:id(),projectId,characterId:character.id,backend:'local',processor:PORTRAIT_CROP_PROCESSOR,target:'portrait-crop',kind:'portrait',sourceAsset:clone(source),crop,workflow,workflowId:workflow.id,workflowHash:hash(workflow),sampling:[],canvas:{width:rect.width,height:rect.height},canvasSource:'source-crop',assetName:character.name+' · 引擎原生裁切',params:{prompt:'引擎像素裁切，保留 RGBA，不重绘、不缩放、不填背景',reference:source.filename},enhancePrompt:false,status:'queued',phase:'queued',promptId:null,attempts:0,createdAt:new Date().toISOString()};
    job.plugin = {id: plugin.manifest.id, version: plugin.manifest.version, capabilityId: CROP_CAPABILITY};
    this.cropExecutors.set(job, plugin.run);
    job.originalParams=clone(job.params);
    await this.save(job);
    this.jobs.set(job.id,job);
    this.pump();
    return job;
  }
  async enqueueBackgroundRemoval(projectId,input){
    assert(input.model===undefined||['RMBG-2.0','BEN2'].includes(input.model),'抠图模型无效');
    const workflowId=input.model==='BEN2'?BEN2_WORKFLOW_ID:RMBG_WORKFLOW_ID;
    const project=await this.store.get('projects',projectId),character=project.characters.find(c=>c.id===input.characterId);
    assert(character,'角色不存在');const sourceVariantId=input.variantId||'',portraitPurpose=input.portraitPurpose||'stage';
    assert(['stage','design'].includes(portraitPurpose)&&!(portraitPurpose==='design'&&sourceVariantId),'抠图目标无效');
    const source=portraitPurpose==='design'?character.designPortrait:sourceVariantId?character.portraitVariants?.find(v=>v.id===sourceVariantId)?.asset:character.portrait;
    assert(source&&/^[a-f0-9]{64}\.(png|jpg|jpeg|webp)$/.test(source.filename),'请先生成或导入角色立绘');
    assert(!input.sourceFilename||input.sourceFilename===source.filename,'立绘已变化，请刷新后重新抠图',409);
    assert(portraitPurpose==='design'||(character.portraitVariants?.length||0)<=28,'请先整理角色差分，抠图需要保留原图和透明版本');
    const existing=[...this.jobs.values()].find(j=>j.target==='background-removal'&&(j.portraitPurpose||'stage')===portraitPurpose&&j.workflowId===workflowId&&j.projectId===projectId&&j.characterId===character.id&&j.sourceAsset.filename===source.filename&&j.sourceVariantId===sourceVariantId&&['queued','running'].includes(j.status));if(existing)return existing;
    assert([...this.jobs.values()].filter(j=>['queued','running'].includes(j.status)).length<128,'素材队列已满');
    const workflow=await this.store.get('workflows',workflowId);assert(workflow.backgroundRemoval&&workflow.requiresAlpha,'抠图工作流配置无效');
    const model=portraitMattingInfo(workflow)?.model;
    const job={id:id(),projectId,characterId:character.id,portraitPurpose,sourceVariantId,sourceAsset:clone(source),target:'background-removal',kind:'portrait',assetName:character.name+' · '+model+' 透明抠图',workflow,workflowId:workflow.id,workflowHash:hash(workflow.graph),params:{prompt:model+' 抠图 · '+character.name,reference:source.filename},enhancePrompt:false,baseUrl:endpoint(this.getSettings().comfy.baseUrl),status:'queued',phase:'queued',promptId:null,attempts:0,createdAt:new Date().toISOString()};
    job.originalParams=clone(job.params);this.jobs.set(job.id,job);await this.save(job);this.pump();return job;
  }
  async init() {
    for (const j of await this.store.list('jobs')) { if (['queued', 'running'].includes(j.status)) { j.status = 'interrupted'; j.error = j.target==='portrait-crop' ? '服务重启，安装原生立绘裁切插件后可使用原任务 ID 重试' : j.promptId ? '服务重启，点击重试将恢复查询原任务' : '服务重启，提交状态待确认；请检查 ComfyUI 队列后重试'; await this.store.put('jobs', j); } this.jobs.set(j.id, j); }
  }
  list(projectId) { return [...this.jobs.values()].filter(j => !projectId || j.projectId === projectId).map(({ workflow, apiProfile, remote, ...j }) => ({...j,...(portraitMattingInfo(workflow)?{matting:portraitMattingInfo(workflow)}:{})})).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
  onSettled(listener){this.listeners.add(listener);return ()=>this.listeners.delete(listener);}
  async save(job) { job.updatedAt = new Date().toISOString(); await this.store.put('jobs', job);if(['ready','failed','cancelled','interrupted'].includes(job.status))for(const listener of this.listeners)Promise.resolve().then(()=>listener(job)).catch(error=>console.error('媒体后续调度失败：'+redact(error.message))); }
  async seeThroughHealth(){
    const config=this.getSettings().comfy,info=await fetchJson(endpoint(config.baseUrl)+'/object_info',{headers:headers(config)});
    const missing=SEETHROUGH_NODES.filter(n=>!info[n]);
    return {ready:missing.length===0,missing,layerModels:info.SeeThrough_LoadLayerDiffModel?.input?.required?.model?.[0]||[],depthModels:info.SeeThrough_LoadDepthModel?.input?.required?.model?.[0]||[],note:'节点检查不代表模型权重已下载或生成质量已验收'};
  }
  async enqueueSeeThrough(projectId,input){
    const accept = () => this.#acceptSeeThrough(projectId,input);
    return this.plugins ? this.plugins.use(projectId,'live2d.author',accept) : accept();
  }
  async #acceptSeeThrough(projectId,input){
    const p=await this.store.get('projects',projectId);assert(p.revision===input.revision,'项目已更新，请刷新后重试',409);
    assert([...this.jobs.values()].filter(j=>['queued','running'].includes(j.status)).length<128,'素材队列已满');
    const name=text(input.name,'动态立绘名称',120),characterId=input.characterId||null;
    if(characterId)assert(p.characters.some(c=>c.id===characterId),'角色不存在');
    assert(typeof input.filename==='string'&&/^[a-f0-9]{64}\.(png|jpg|jpeg|webp)$/.test(input.filename),'拆层图片无效');
    const health=await this.seeThroughHealth();assert(health.ready,'请安装 See-through 和 Galgame 图层保存节点：'+health.missing.join(', '));
    const bytes=await readFile(join(this.store.root,'assets',input.filename));assert(bytes.length<=18*1024*1024,'拆层图片超过 18 MiB');
    const config=this.getSettings().comfy;
    const workflow=seeThroughWorkflow({...input,reference:'pending'});
    const uploaded=await uploadReference(config,input.filename,bytes);
    workflow.graph['1'].inputs.image=uploaded.reference;
    const job={id:id(),projectId,kind:'portrait',target:'live2d',assetName:name,characterId,workflow,workflowId:workflow.id,workflowHash:hash(workflow.graph),params:{prompt:name,seed:workflow.graph['4'].inputs.seed},enhancePrompt:false,baseUrl:endpoint(config.baseUrl),status:'queued',phase:'queued',promptId:null,createdAt:new Date().toISOString(),attempts:0,sourceAsset:{filename:input.filename,hash:hash(bytes),mime:MIME[extname(input.filename)],bytes:bytes.length,url:'/assets/'+input.filename}};
    this.jobs.set(job.id,job);await this.save(job);this.pump();return job;
  }
  async enqueue(projectId, sessionId, turnId, kind, workflowId, overrides = {}) {
    if(overrides.idempotencyKey)return this.store.lock('media-request:'+hash(projectId+':'+overrides.idempotencyKey),()=>this.enqueueMedia(projectId,sessionId,turnId,kind,workflowId,overrides));
    return this.enqueueMedia(projectId,sessionId,turnId,kind,workflowId,overrides);
  }
  async enqueueMedia(projectId, sessionId, turnId, kind, workflowId, overrides = {}) {
    assert(MEDIA_KINDS.includes(kind), '无效的素材类型');
    if(overrides.idempotencyKey){
      assert(/^[a-f0-9]{64}$/.test(overrides.idempotencyKey),'媒体请求 ID 无效');
      const existing=[...this.jobs.values()].find(j=>j.projectId===projectId&&j.idempotencyKey===overrides.idempotencyKey);
      if(existing)return existing;
    }
    const selectedMusicMode=kind==='bgm'?musicMode(overrides):undefined;
    if(selectedMusicMode==='instrumental')overrides={...overrides,lyrics:''};
    assert([...this.jobs.values()].filter(j => ['queued', 'running'].includes(j.status)).length < 128, '素材队列已满');
    const config = comfyConfigForKind(this.getSettings().comfy, kind), project = await this.store.get('projects', projectId);
    const characterId = overrides.characterId || null;
    if(overrides.removeBackground!==undefined)assert(typeof overrides.removeBackground==='boolean','自动抠图开关必须是布尔值');
    const character = characterId ? project.characters.find(c => c.id === characterId) : null;
    const variant = overrides.variant ? {id:text(overrides.variant.id,'差分 ID',60),label:text(overrides.variant.label,'差分名称',80)} : null;
    if (variant) assert(character && /^[a-zA-Z0-9_-]+$/.test(variant.id), '差分必须绑定有效角色和 ID');
    if (characterId) assert(character && kind === 'portrait', '角色不存在或素材类型错误');
    const cover = overrides.target === 'title-cover';
    const library=overrides.target==='library';
    if(kind==='video')assert(library,'视频目前支持生成到素材库');
    if (overrides.target !== undefined) assert((cover&&kind==='background'||library)&&!characterId&&!variant, '素材任务目标无效');
    const librarySpec=library?{...libraryLocation(project,overrides),name:text(overrides.assetName||(kind==='voice'?String(overrides.sourceText||overrides.prompt||'').trim().slice(0,120):'')||assetKindNames[kind]+' '+new Date().toISOString().slice(0,19).replace('T',' '),'素材名称',120)}:null;
    const uiGeneration=overrides.uiGeneration?prepareUIGeneration(project,{...overrides.uiGeneration,templates:{[overrides.uiGeneration.mode]:overrides.uiGeneration.template}}).find(g=>g.screen===overrides.uiGeneration.screen):null;
    const uiSlot=cover ? 'titleBackground' : kind==='ui' ? (overrides.uiSlot||'atlas') : null;
    if(uiSlot)assert(Object.hasOwn(UI_SLOTS,uiSlot),'UI 素材位置无效');
    const frame = characterId || uiSlot || library ? null : projectState(getSession(project, sessionId)).frames.find(f => f.id === turnId);
    assert(character || frame || uiSlot || library, '镜头不存在');
    const lineIndex = kind === 'voice' && !library ? overrides.lineIndex : null;
    if(kind === 'voice' && !library) assert(Number.isInteger(lineIndex) && !!frame?.scene.lines[lineIndex], '请指定有效的对白序号');
    const sourceLine = lineIndex === null ? null : clone(frame.scene.lines[lineIndex]);
    const automaticGuard=overrides.automatic&&kind!=='voice' ? (character ? characterAutomaticGuard(character,variant) : frame ? frameAutomaticGuard(frame,kind) : null) : null;
    const voiceCharacter=kind==='voice'?project.characters.find(c=>c.id===(sourceLine?.speaker||overrides.voiceCharacterId)):null;
    const voiceProfile=voiceCharacter?.mediaProfile?.voice;
    if(voiceProfile){
      if(!overrides.workflowExplicit)workflowId=voiceProfile.workflowId;
      overrides={...overrides,caption:voiceProfile.caption+(overrides.emotion?'\nScene emotion only: '+text(overrides.emotion,'单句情绪',400):''),reference:overrides.workflowExplicit&&workflowId!==voiceProfile.workflowId?(overrides.reference||''):voiceProfile.reference?.filename||'',references:overrides.workflowExplicit&&workflowId!==voiceProfile.workflowId?(overrides.references||[]):[]};
    }
    const variantIntent=[variant?.id,variant?.label,overrides.prompt].join(' ');
    const portraitPurpose=kind==='portrait'&&character?(
      variant&&fullPortraitChange(variantIntent)?FULL_PORTRAIT_VARIANT:
      overrides.portraitPurpose||(variant?(/qwen-image21/.test(workflowId)&&!faceOnlyPortrait(variantIntent)?FULL_PORTRAIT_VARIANT:'expression'):'stage')
    ):null;
    if(portraitPurpose)assert(['stage','design','expression',FULL_PORTRAIT_VARIANT].includes(portraitPurpose),'立绘用途无效');
    const fullVariant=portraitPurpose===FULL_PORTRAIT_VARIANT;
    if(portraitPurpose==='stage'&&character?.designPortrait)assert(overrides.redrawStage===true,'已有设定原图，请使用原图裁切；只有明确要求新姿势或重绘才启用 redrawStage');
    if(portraitPurpose==='expression')assert(variant,'表情任务需要差分ID');
    let expressionPatch,referenceSize,inheritedCanvas=false;
    if(fullVariant){
      assert(variant,'完整立绘差分需要差分 ID');
      const source=await fullPortraitReference(this.store,project,character,overrides.reference||overrides.references?.[0]);
      overrides={...overrides,reference:source.filename,references:undefined,width:source.width,height:source.height,
        prompt:fullPortraitPrompt(text(overrides.prompt,'立绘修改描述',3000)),halfBody:false,enhancePrompt:false,removeBackground:undefined};
    }
    if(portraitPurpose==='expression'&&character.mediaProfile?.faceRect){
      assert(character.mediaProfile.faceRect&&character.mediaProfile.faceBase===character.portrait?.filename,'请先为当前演出基底配置面部区域，再生成表情');
      const bytes=await readFile(join(this.store.root,'assets',character.portrait.filename));
      const canvas=imageSize(bytes),rect=validateFaceRect(character.mediaProfile.faceRect,canvas),crop=expressionReference(bytes,rect),filename=hash(crop)+'.png';
      await writeFile(join(this.store.root,'assets',filename),crop);
      expressionPatch={base:clone(character.portrait),canvas,rect};
      const ratio=rect.width/rect.height,width=Math.round(Math.sqrt(1024*1024*ratio)/32)*32,height=Math.round(Math.sqrt(1024*1024/ratio)/32)*32;
      overrides={...overrides,reference:filename,references:[],width,height,removeBackground:false,enhancePrompt:false};
    }else if(kind==='portrait'&&overrides.reference&&/\.png$/.test(overrides.reference)&&await this.store.hasAsset(overrides.reference)){
      referenceSize=imageSize(await readFile(join(this.store.root,'assets',overrides.reference)));
      if(overrides.width===undefined&&overrides.height===undefined){overrides={...overrides,...referenceSize};inheritedCanvas=true;}
      if(variant)assert((overrides.width??referenceSize.width)==referenceSize.width&&(overrides.height??referenceSize.height)==referenceSize.height,'完整差分必须保持参考尺寸；局部表情请先配置面部区域');
    }
    if(sourceLine&&overrides.sourceLine)assert(sourceLine.text===overrides.sourceLine.text&&sourceLine.speaker===overrides.sourceLine.speaker,'对白已修改，请重新打开配音面板');
    if(FIXED[kind] && workflowId===FIXED[kind] && kind!=='voice'){
      assert(character||frame,'本地素材需要绑定角色或镜头');
      const refs=overrides.references?.length?overrides.references:[overrides.reference].filter(Boolean);
      const params={prompt:text(overrides.prompt,'素材描述',12000),references:refs,
        width:overrides.width||(character?768:1280),height:overrides.height||(character?1024:736),seed:frame?.seed??parseInt(hash(character.id).slice(0,7),16)};
      if(fullVariant)params.fullPortraitVariant=true;
      if(kind==='portrait'&&!expressionPatch)params.prompt='This is an RGBA image with transparency. '+params.prompt+'. The image has alpha channel and the background is transparent.';
      if(['background','cg','portrait'].includes(kind)){
        assert(Array.isArray(refs)&&refs.length<=8&&refs.every(name=>/^[a-f0-9]{64}\.(png|jpg|jpeg|webp)$/.test(name)),'图像参考素材无效');
        for(const key of ['width','height']){
          const n=params[key];assert(Number.isInteger(n)&&n>=128&&n<=2048,'画布尺寸无效');params[key]=Math.round(n/32)*32;
        }
      }
      const job={id:id(),backend:'local',workflowId,workflowHash:hash({workflowId,version:1}),projectId,sessionId,turnId,kind,characterId,variant,params,
        automaticGuard,expressionPatch,portraitPurpose,...(fullVariant?{fullPortraitReference:overrides.reference,canvas:{width:params.width,height:params.height},canvasSource:'reference'}:{}),
        idempotencyKey:overrides.idempotencyKey,enhancePrompt:false,status:'queued',phase:'queued',attempts:0,createdAt:new Date().toISOString()};
      this.jobs.set(job.id,job);await this.save(job);this.pump();return job;
    }
    if(workflowId===FIXED.voice){
      assert(kind==='voice'&&sourceLine,'Irodori 本地配音需要指定对白');
      const voiceStyle=voiceCharacter?fixedDialogueCaption(voiceCharacter,project.id,project.characterEvents):overrides.caption||'';
      const emotion=overrides.emotion?text(overrides.emotion,'单句情绪',400):'';
      const caption=[voiceStyle,emotion&&'Scene emotion only: '+emotion].filter(Boolean).join('\n');
      const params={prompt:text(overrides.prompt,'日语配音稿',4000),caption:caption.slice(0,3000),
        reference:voiceProfile?.reference?.filename||'',seed:voiceProfile?.seed??parseInt(hash(sourceLine.speaker).slice(0,7),16)};
      const job={id:id(),backend:'local',workflowId,workflowHash:hash({workflowId,version:1}),projectId,sessionId,turnId,kind,lineIndex,sourceLine,params,
        voiceProfileHash:voiceFingerprint(voiceProfile),idempotencyKey:overrides.idempotencyKey,enhancePrompt:false,status:'queued',phase:'queued',attempts:0,createdAt:new Date().toISOString()};
      this.jobs.set(job.id,job);await this.save(job);this.pump();return job;
    }
    const profile = mediaProfile(this.getSettings().media, workflowId);
    if (String(workflowId).startsWith('api-')) {
      assert(!fullVariant,'完整透明立绘差分请选择支持透明 PNG 的本地图片编辑工作流');
      assert(overrides.removeBackground!==true,'API 立绘请生成后调用独立抠图；自动串联抠图适用于本地 ComfyUI 工作流');
      assert(!overrides.layout,'当前 API 适配器不支持区域布局的多图参考，请选择已映射参考输入的本地工作流');
      assert(profile, '媒体 API 配置已删除，请重新选择');
      const adapter = this.resolveAdapter(profile.protocol);
      assert(expectedMediaPrefix(profile.modality)===(expectedMediaPrefix(kind)), '所选 API 工作流的输出媒体类型不匹配当前用途');
      assert(kind !== 'video' || library, '视频目前支持生成到素材库');
      
      assert(!overrides.halfBody, '半身裁切请使用专用工作流');
      assert(!overrides.references?.length || overrides.references.length === 1, '当前 API 任务支持一张参考图');
      assert(!expressionPatch,'局部表情需要本地 Qwen 编辑工作流');
      const titleText=uiSlot==='titleArt'?text(overrides.titleText,'艺术字标题',120):null;const params = { prompt: text(titleText?titleArtPrompt(titleText,overrides.prompt||'',{transparent:profile.params?.background==='transparent'}):uiGeneration?.prompt||overrides.prompt || sourceLine?.text || character?.appearance || frame?.scene.media[kind], '素材提示词', 12000), negative: text(overrides.negative || '', '负向提示词', 3000, true), lyrics: text(overrides.lyrics || '', '歌词', 12000, true), caption: text(overrides.caption || '', '音色描述', 3000, true), reference: text(overrides.references?.[0] || overrides.reference || '', '参考图 URL 或素材文件名', 2000, true), seed: voiceProfile?.seed ?? frame?.seed ?? randomInt(0, 2147483647) };
      const portraitPolicy=kind==='portrait'?portraitBackgroundPolicy({generationAlpha:profile.params?.background==='transparent'},params.prompt):null;
      if(portraitPolicy)params.prompt=portraitBackgroundPrompt(params.prompt,portraitPolicy);
      if(selectedMusicMode)params.musicMode=selectedMusicMode;
      for (const key of ['width','height','durationSeconds']) if (overrides[key] !== undefined) { assert(Number.isFinite(overrides[key]) && overrides[key] > 0 && overrides[key] <= (key === 'durationSeconds' ? 600 : 8192), '媒体尺寸或时长无效'); params[key] = overrides[key]; }
      const job = { id:id(), backend:'api', profileId:profile.id, apiProfile:profileSnapshot(profile), workflowId, workflowHash:hash(profileSnapshot(profile)), projectId, sessionId, turnId, characterId, variant, kind, uiSlot, lineIndex, sourceLine, params, originalParams:clone(params), enhancePrompt:false, status:'queued', phase:'queued', promptId:null, attempts:0, createdAt:new Date().toISOString(), ...(library ? {target:'library', librarySpec, assetName:librarySpec.name} : cover ? {target:'title-cover'} : {}) };
      this.apiAdapters.set(job,adapter); job.plugin = adapter.plugin;
      if(voiceProfile){job.voiceCharacterId=voiceCharacter.id;job.voiceProfileHash=voiceFingerprint(voiceProfile);}
      if(titleText)job.titleText=titleText;if(uiGeneration)job.uiGeneration=uiGeneration;job.portraitPurpose=portraitPurpose;job.portraitBackground=portraitPolicy;job.automaticGuard=automaticGuard;job.idempotencyKey=overrides.idempotencyKey;
      const accept = async () => {
        await this.save(job);
        this.jobs.set(job.id,job);
        this.pump();
        return job;
      };
      return this.plugins?.use ? this.plugins.use(projectId,'media.'+profile.protocol,accept) : accept();
    }
    assert(typeof workflowId==='string'&&workflowId,'请先选择生成工作流');let workflow = await this.store.get('workflows', workflowId);
    const hasReference=workflow.bindings.some(b=>b.source==='reference'),titleArt=uiSlot==='titleArt',atlasLayout=kind==='ui'&&uiSlot==='atlas'&&workflow.uiAtlas&&!uiGeneration;workflow.requiresAlpha=!!workflow.requiresAlpha&&['portrait','ui'].includes(kind);
    workflow.generationAlpha=nativePortraitAlpha(workflow);
    if(characterId&&!workflow.backgroundRemoval&&overrides.removeBackground!==false&&(!workflow.generationAlpha||overrides.removeBackground===true))workflow=withPortraitMatting(workflow);
    if(fullVariant)workflow.requiresAlpha=true;
    await checkWorkflowLora(workflow, config);
    if(uiGeneration)assert(kind==='ui','UI 模板仅用于界面素材');if(overrides.reference)assert(hasReference,'所选工作流没有参考图输入映射');
    if(overrides.references!==undefined){
      assert(Array.isArray(overrides.references)&&overrides.references.length<=100,'参考图列表无效');
      if(overrides.references.length){
        workflow.referenceInputs=await workflowReferences(workflow,config);
        assert(overrides.references.length<=workflow.referenceInputs.maxCount,'参考图数量超过当前节点支持的 '+workflow.referenceInputs.maxCount+' 张');
        overrides={...overrides,references:overrides.references.map(r=>text(r,'参考图名称',500)),reference:overrides.references[0]};
      }
    }
    // This is a per-job copy from the store, never a change to the shared preset.
    normalizeSampling(workflow);
    if(overrides.samplingSteps!==undefined){
      const control=workflow.controls?.find(c=>c.input==='steps'&&c.type==='number');
      assert(kind==='video'&&control,'此工作流未提供视频采样步数控制');
      assert(Number.isInteger(overrides.samplingSteps)&&overrides.samplingSteps>=control.min&&overrides.samplingSteps<=control.max,'视频采样步数超出范围');
      workflow.graph[control.node].inputs[control.input]=overrides.samplingSteps;
    }
    if(variant&&referenceSize&&!expressionPatch)for(const n of Object.values(workflow.graph))if(n.class_type==='TextEncodeQwenImage21')n.inputs.resolution=0;
    if(portraitPurpose==='stage'&&!overrides.reference&&overrides.width===undefined&&overrides.height===undefined&&['width','height'].every(k=>workflow.controls?.some(c=>c.input===k)))overrides={...overrides,width:1024,height:1280};
    if(kind==='cg'&&!overrides.useWorkflowSize&&overrides.width===undefined&&overrides.height===undefined)overrides={...overrides,...defaultCGSize(workflow)};
    if(!overrides.useWorkflowSize)applyOutputSize(workflow,overrides);
    if(kind==='video')applyVideoDuration(workflow,overrides.durationSeconds);else applyAudioDuration(workflow,overrides.durationSeconds);
    const halfBody=portraitPurpose==='stage'||kind==='portrait'&&overrides.halfBody===true;
    const halfPrompt=expressionPatch?' Edit facial expression ONLY in this face crop. Preserve framing, head position, hairstyle and lighting. No body, no new background, no zoom.':portraitPurpose==='design'?' Full-body character design sheet, complete head and shoes.':halfBody?' Visual novel dialogue sprite, '+(character?.mediaProfile?.framing==='bust'?'chest-up bust':'waist-up half-body')+', large detailed face, head fully visible, shoulders visible, lower body outside the canvas, preserve identity and outfit.':'';
    const params = { prompt: text((uiGeneration?.prompt || overrides.prompt || sourceLine?.text || character?.appearance || frame?.scene.media[kind]) + halfPrompt, '素材提示词', overrides.layout?LAYOUT_PROMPT_LIMIT:uiGeneration?12000:4000), negative: text(overrides.negative || '', '负向提示词', 3000, true), lyrics: text(overrides.lyrics || '', '歌词', 12000, true), seed: frame?.seed ?? randomInt(0, 2147483647), reference: text((voiceProfile ? overrides.reference : overrides.reference || (halfBody&&workflow.bindings.some(b=>b.source==='reference') ? character?.portrait?.filename : (hasReference?config.references?.[kind]:''))) || '', '参考图名称', 500, true) };
    if(voiceProfile)params.seed=voiceProfile.seed;
    if(kind==='voice') params.caption=text(overrides.caption||'','音色与情绪',3000,true);
    const uploaded=new Map(),referenceFiles=overrides.references?.length?overrides.references:[params.reference];
    const resolvedReferences=[];
    for(const filename of referenceFiles){
      if(uploaded.has(filename)){resolvedReferences.push(uploaded.get(filename));continue;}
      let reference=filename;
      if(/^[a-f0-9]{64}\.(png|jpg|jpeg|webp|wav|mp3|flac|ogg|m4a)$/.test(filename)&&await this.store.hasAsset(filename)){
        const bytes=await readFile(join(this.store.root,'assets',filename));assert(bytes.length<=18*1024*1024,'参考素材超过 18 MiB');
        reference=(await uploadReference(config,filename,bytes,kind==='voice'?'voice':'image')).reference;
      }
      uploaded.set(filename,reference);resolvedReferences.push(reference);
    }
    params.reference=resolvedReferences[0]||'';
    if(overrides.references?.length)params.references=resolvedReferences;
    let generationGuide;
    if(uiGeneration&&hasReference&&!overrides.reference){generationGuide=uiGenerationGuide(uiGeneration.width,uiGeneration.height);params.reference=(await uploadReference(config,'gal-ui-canvas-'+hash(generationGuide).slice(0,12)+'.png',generationGuide)).reference;}
    else if(atlasLayout&&hasReference){assert(uiSlot==='atlas','整套 UI 工作流仅用于整套图集');params.prompt=params.prompt+'\n\n'+UI_ATLAS_CONTRACT;params.reference=(await uploadReference(config,'gal-original-ui-layout.png',uiAtlasGuide())).reference;}
    let titleText;
    if(titleArt){titleText=text(overrides.titleText,'艺术字标题',120);params.prompt=titleArtPrompt(titleText,overrides.prompt||'',{transparent:!!workflow.requiresAlpha});params.reference=text(overrides.reference||'','参考图名称',500,true);if(hasReference&&!params.reference)params.reference=(await uploadReference(config,'gal-original-title-canvas.png',titleArtGuide())).reference;}
    if(overrides.layout){params.layout=validateImageLayout(overrides.layout);assert(hasReference,'区域布局需要映射参考图输入的工作流');const count=overrides.references?.length||(params.reference?1:0);for(const r of params.layout.regions)assert(!r.referenceIndex||r.referenceIndex<=count,'区域参考图编号超出范围');const spatial=layoutSpatialPrompt(params.layout,count);if(!params.prompt.endsWith(spatial))params.prompt+=' '+spatial;assert(params.prompt.length<=LAYOUT_PROMPT_LIMIT,'布局提示词过长，请精简区域描述');}
    if(selectedMusicMode){params.musicMode=selectedMusicMode;configureYue2(workflow,params);}
    materialize(workflow, params);
    const portraitPolicy=kind==='portrait'&&!expressionPatch?portraitBackgroundPolicy(workflow,params.prompt):null;
    if(portraitPolicy)params.prompt=portraitBackgroundPrompt(params.prompt,portraitPolicy);
    const enhancer = {...enhancerIdentity(this.getSettings()),enabled:this.getSettings().promptEnhancer?.enabled};
    if(overrides.enhancePrompt!==undefined)assert(typeof overrides.enhancePrompt==='boolean','任务润色开关必须是布尔值');
    // Music captions are polished like image prompts; the enhancer independently
    // rejects any lyric changes. Explicit per-job choice is durable across retries.
    const enhance=this.enhance || this.plugins?.implementation?.('prompt-enhancer')?.enhanceMediaPrompt;
    const canEnhance=kind !== 'voice' && !uiGeneration && !atlasLayout && !titleArt;
    if (canEnhance && overrides.enhancePrompt === true) assert(enhance,'请先安装素材提示词润色插件',409);
    const enhancePrompt = !!enhance && canEnhance && (overrides.enhancePrompt ?? (enhancer?.enabled !== false));
    const referenceList = params.references?.length ? params.references : params.reference ? [params.reference] : [];
    const acceptsNegative = workflow.bindings.some(b => b.source === 'negative') && Object.values(workflow.graph).every(n => n.class_type !== 'KSampler' || n.inputs.cfg !== 1);
    const enhancementInput = { layout:params.layout, prompt:params.prompt,negative:params.negative,lyrics:params.lyrics,kind,workflow:workflow.name,style:project.style,acceptsNegative,
      template:qwenImage21Template(workflow,kind,referenceList.length),referenceCount:referenceList.length,referenceHints:referenceHints(referenceList),constraints:enhancementConstraints({kind,workflow,character}) };
    const baseUrl = endpoint(config.baseUrl), cacheKey = hash({kind,uiSlot,processing:'chosen-workflow-v1', workflow, params:atlasLayout?{...params,reference:generationGuide?hash(generationGuide):uiGeneration?params.reference:hash(uiAtlasGuide())}:params, baseUrl, enhancer, enhancePrompt, enhancerVersion:ENHANCER_VERSION, canvasPolicy:"explicit-v1", style:project.style });
    const cached = [...this.jobs.values()].find(j => j.cacheKey === cacheKey && j.status === 'ready'&&j.asset?.mime?.startsWith(expectedMediaPrefix(kind)));
    const existing = [...this.jobs.values()].find(j => j.cacheKey === cacheKey && j.projectId === projectId && j.sessionId === sessionId && j.turnId === turnId && (j.lineIndex ?? null) === lineIndex && (j.characterId || null) === characterId && (j.uiSlot || null) === uiSlot && JSON.stringify(j.librarySpec||null)===JSON.stringify(librarySpec) && ['queued', 'running'].includes(j.status));
    if (existing) return existing;
    const job = { id: id(), projectId, sessionId, turnId, characterId, kind, workflow, workflowId, workflowHash: hash(workflow.graph), params, originalParams:clone(params), enhancer:clone(enhancer), enhancePrompt, enhancementInput, baseUrl, cacheKey, status: 'queued', phase:'queued', promptId: null, createdAt: new Date().toISOString(), attempts: 0 };
    job.portraitBackground=portraitPolicy;job.automaticGuard=automaticGuard;job.idempotencyKey=overrides.idempotencyKey;
    job.sampling=samplingContracts(workflow);
    if(workflow.lora){job.lora=clone(workflow.lora);job.workflowHash=hash(applyWorkflowLora(workflow,clone(workflow.graph)));}
    if(kind==='voice')job.assetName=text(overrides.assetName||String(overrides.sourceText||overrides.prompt||sourceLine?.text||'').trim().slice(0,120),'配音名称',120);
    job.lineIndex=lineIndex; job.sourceLine=sourceLine;
    if(voiceProfile){job.voiceCharacterId=voiceCharacter.id;job.voiceProfileHash=voiceFingerprint(voiceProfile);}
    job.portraitPurpose=portraitPurpose;job.expressionPatch=expressionPatch;job.referenceSize=referenceSize;
    if(fullVariant)job.fullPortraitReference=overrides.reference;
    if(uiGeneration)job.uiGeneration=uiGeneration;
    job.variant = variant; job.uiSlot=uiSlot; job.halfBody=halfBody; job.explicitCanvas=overrides.width!==undefined||overrides.height!==undefined; if (cover) job.target = 'title-cover';
    const dimensions=['width','height'].map(input=>workflow.controls?.find(c=>c.input===input&&c.type==='number'));
    if(dimensions.every(Boolean)){job.canvas=Object.fromEntries(dimensions.map(c=>[c.input,workflow.graph[c.node].inputs[c.input]*(c.scale||1)]));job.canvasSource=expressionPatch?'face-region':inheritedCanvas?'reference':job.explicitCanvas||uiGeneration?'manual':'workflow';job.encodedReferenceSize=expressionPatch?job.canvas:referenceSize;}
    if(library){job.target='library';job.librarySpec=librarySpec;job.assetName=librarySpec.name;}
    if(titleText)job.titleText=titleText;
    const accept = async () => {
      if (enhancePrompt) this.enhancers.set(job,enhance);
      this.jobs.set(job.id, job);
      if (cached && await this.store.hasAsset(cached.asset.filename)) { job.asset = clone(cached.asset);if(cached.sourceAsset)job.sourceAsset=clone(cached.sourceAsset); job.uiParts=clone(cached.uiParts);job.params=clone(cached.params);job.promptEnhancement=clone(cached.promptEnhancement);job.status = 'ready'; job.phase='ready';job.cached = true; await this.attach(job); }
      await this.save(job); this.pump(); return job;
    };
    return enhancePrompt && this.plugins?.use ? this.plugins.use(projectId,'prompt.enhance',accept) : accept();
  }
  async attach(job) {
    await this.store.transaction(job.projectId, undefined, async p => {
      if(job.automaticGuard){
        const guard=job.automaticGuard,c=p.characters.find(c=>c.id===job.characterId),session=p.sessions.find(s=>s.id===job.sessionId&&!s.archivedAt),frame=session&&projectState(session).frames.find(f=>f.id===job.turnId);
        const current=guard.type==='character'&&c?characterAutomaticGuard(c,guard.variantId?{id:guard.variantId}:null):guard.type==='frame'&&frame?frameAutomaticGuard(frame,job.kind):null;
        if(hash(current)!==hash(guard)){
          registerLibraryAsset(p,job.kind,job.asset,{name:'沉浸素材 · '+(c?.name||frame?.scene.title||'历史镜头')});job.attachment='stale';return;
        }
      }
      if(job.target==='portrait-crop'){job.attachment=attachCroppedPortrait(p,job.characterId,job.crop,{...job.asset,jobId:job.id});return;}
      if(job.target==='background-removal'){job.attachment=attachBackgroundRemovedPortrait(p,job.characterId,job.sourceAsset,{...job.asset,jobId:job.id},job.sourceVariantId,job.portraitPurpose);return;}
      if(job.target==='live2d'){
        const model=saveLive2DModel(p,{name:job.assetName,characterId:p.characters.some(c=>c.id===job.characterId)?job.characterId:null,jobId:job.id,provenance:{sourceImage:job.sourceAsset,promptId:job.promptId,seed:job.params.seed,workflowHash:job.workflowHash}},job.asset);job.modelId=model.id;return;
      }
      if(job.kind==='voice'){
        const item=registerLibraryAsset(p,'voice',job.asset,job.librarySpec||{name:job.assetName||job.params.prompt.slice(0,120)});job.assetName=item.name;
        job.attachment='library';
        if(job.lineIndex!==null){
          const frame=projectState(getSession(p,job.sessionId)).frames.find(f=>f.id===job.turnId);
          const line=frame?.scene.lines[job.lineIndex];
          if(job.workflowId===FIXED.voice && frame?.voices?.[job.lineIndex] && frame.voices[job.lineIndex].asset?.jobId!==job.id){job.attachment='stale';return;}
          const currentProfile=p.characters.find(c=>c.id===line?.speaker)?.mediaProfile?.voice;
          if(line && line.text===job.sourceLine.text && line.speaker===job.sourceLine.speaker&&voiceFingerprint(currentProfile)===(job.voiceProfileHash||voiceFingerprint(null))){attachDialogueVoice(p,job.sessionId,job.turnId,job.lineIndex,{...job.asset,jobId:job.id,seed:job.params.seed,workflowHash:job.workflowHash,voiceProfileHash:job.voiceProfileHash},{text:job.params.prompt,caption:job.params.caption});job.attachment='line';}
          else job.attachment='stale';
        }
        return;
      }
      if(job.target==='library'){const item=registerLibraryAsset(p,job.kind,job.asset,job.librarySpec);job.assetName=item.name;return;}
      if(job.kind==='ui'||job.target==='title-cover'){attachUIAsset(p,job.uiSlot, {...job.asset,jobId:job.id,seed:job.params.seed,workflowHash:job.workflowHash},{review:'needs-review',...(job.target==='title-cover'?{title:'开始界面封面'}:job.titleText?{title:'艺术字 · '+job.titleText}:job.uiGeneration?{title:(job.uiGeneration.screen==='title'?'开始界面':'游戏内')+' · '+(UI_SLOTS[job.uiGeneration.component]||'透明 UI 素材'),generation:job.uiGeneration}:{})});for(const part of job.uiParts||[])attachUIAsset(p,part.slot,part.asset,{review:part.review});return;}
      if (job.characterId) {
        const asset={...job.asset,jobId:job.id,workflowHash:job.workflowHash,seed:job.params.seed};
        const character=p.characters.find(c=>c.id===job.characterId);
        if(job.portraitPurpose===FULL_PORTRAIT_VARIANT){
          assert(job.asset.alpha?.transparentPixels>0,'完整差分必须通过透明 PNG 检查');
          if(!character||!fullPortraitSources(character,job.fullPortraitReference).length||p.removedAssets?.some(a=>a.filename===job.fullPortraitReference)){
            registerLibraryAsset(p,'portrait',asset,{name:'完整立绘差分 · '+job.variant.label});job.attachment='stale';return;
          }
          asset.portraitPurpose=FULL_PORTRAIT_VARIANT;
          const stageAsset=await fullVariantStageAsset(this.store,p,character,asset);
          attachCharacterPortrait(p,job.characterId,asset,{...job.variant,stageAsset});
          return;
        }
        if(job.portraitPurpose==='design'){assert(character,'角色不存在');registerLibraryAsset(p,'portrait',asset,{name:character.name+' · 全身设定'});p.characterEvents||=[];appendEvent({events:p.characterEvents},'character.design.attached',{characterId:character.id,asset,previous:character.designPortrait||null});character.designPortrait=asset;return;}
        if(job.expressionPatch){registerLibraryAsset(p,'portrait',asset,{name:character?.name+' · '+job.variant.label});if(character?.portrait?.filename!==job.expressionPatch.base.filename){job.attachment='stale';return;}attachCharacterPortrait(p,job.characterId,asset,{...job.variant,patch:job.expressionPatch});job.attachment='expression';return;}
        if(job.workflow?.portraitMatting&&job.sourceAsset){attachCharacterPortrait(p,job.characterId,job.sourceAsset,job.variant);job.attachment=attachBackgroundRemovedPortrait(p,job.characterId,job.sourceAsset,asset,job.variant?.id||'');return;}
        return attachCharacterPortrait(p,job.characterId,asset,job.variant);
      }
      const session = getSession(p, job.sessionId); const frame = projectState(session).frames.find(f => f.id === job.turnId); assert(frame, '任务目标镜头不存在');
      if(job.kind==='cg')registerLibraryAsset(p,'cg',job.asset,{name:job.assetName||frame.scene.title+' · CG'});
      appendEvent(session, 'asset.attached', { turnId: job.turnId, kind: job.kind, asset: { ...job.asset, jobId: job.id, workflowHash: job.workflowHash, seed: job.params.seed } });
    });
  }
  async retry(jobId,overrides={}) {
    const job = this.jobs.get(jobId); assert(job && ['failed', 'cancelled', 'interrupted'].includes(job.status), '该任务当前不可重试');
    // Let a cancelled/failed worker finish cleanup before reusing its job object.
    await this.runs.get(jobId);
    assert(['failed', 'cancelled', 'interrupted'].includes(job.status), '该任务当前不可重试');
    if (job.target === 'portrait-crop') {
      assert(this.plugins, '请先安装原生立绘裁切插件', 409);
      return this.store.lock('crop-admission:'+job.projectId, () => this.plugins.use(job.projectId,CROP_CAPABILITY, async plugin => {
        assert(['failed', 'cancelled', 'interrupted'].includes(job.status), '该任务当前不可重试');
        assert(overrides.durationSeconds === undefined, '裁切任务不接受音频时长参数');
        const queued = {...job, status: 'queued', phase: 'queued', error: null,
          retryMode: 'resubmit', updatedAt: new Date().toISOString(),
          plugin: {id: plugin.manifest.id, version: plugin.manifest.version, capabilityId: CROP_CAPABILITY}};
        await this.store.put('jobs', queued);
        Object.assign(job, queued);
        this.cropExecutors.set(job, plugin.run);
        this.pump();
        return job;
      }));
    }
    if (job.enhancePrompt && !job.promptEnhancement) {
      const enhance=this.enhance || this.plugins?.implementation?.('prompt-enhancer')?.enhanceMediaPrompt;
      assert(enhance,'请先安装素材提示词润色插件',409);
      this.enhancers.set(job,enhance);
    }
    if (job.target === 'live2d' && this.plugins) assert(this.plugins.has('live2d.author'),'请先安装 Live2D 动态立绘制作插件',409);
    if(overrides.durationSeconds!==undefined){
      assert(job.workflow?.yue2Music?.mode==='instrumental'&&job.yue2Planning?.failed&&!job.promptId&&/超过音频生成上限/.test(job.error||''),'仅超长 YuE2 乐谱任务可显式调整音频上限后重试');
      applyAudioDuration(job.workflow,overrides.durationSeconds);job.workflowHash=hash(job.workflow.graph);job.params.durationSeconds=overrides.durationSeconds;job.cacheKey=hash({previous:job.cacheKey,durationSeconds:overrides.durationSeconds});
      job.yue2Planning.failed=false;job.durationOverride={seconds:overrides.durationSeconds,reason:'explicit retry of retained score',at:new Date().toISOString()};
    }
    job.retryMode = job.promptId && !job.remoteFailed ? 'resume' : 'resubmit';
    await this.refreshConnection(job, true);
    job.status = 'queued'; job.error = null;
    job.phase = 'queued';
    if (job.remoteFailed) { job.promptId = null; delete job.remote; job.remoteFailed = false; }
    await this.save(job); this.pump(); return job;
  }
  async refreshConnection(job, retry=false) {
    if(job.target==='portrait-crop'||job.backend==='local')return;
    let changed;
    if (job.backend === 'api') {
      const current = this.getSettings().media?.profiles?.find(p => p.id === job.profileId);
      assert(current, '媒体 API 配置已删除，请选择有效配置重新生成');
      assert(expectedMediaPrefix(current.modality)===expectedMediaPrefix(job.kind),'所选 API 工作流的输出媒体类型已改变，请重新选择');
      if (retry || !this.apiAdapters.has(job) || current.protocol !== job.apiProfile.protocol) {
        const select = plugin => {
          const adapter=plugin ? plugin.media[current.protocol] : this.resolveAdapter(current.protocol);
          this.apiAdapters.set(job,adapter);
          job.plugin=adapter.plugin;
        };
        if (this.plugins?.use) await this.plugins.use(job.projectId,'media.'+current.protocol,select);
        else select();
      }
      // A remote receipt is only portable within the same provider task namespace.
      changed = ['baseUrl','protocol','model','requestPath','pollPath','resultPath'].some(k => current[k] !== job.apiProfile[k]);
      job.apiProfile = profileSnapshot(current); job.workflowHash = hash(job.apiProfile);
    } else {
      const baseUrl = endpoint(comfyConfigForKind(this.getSettings().comfy, job.kind).baseUrl);
      changed = baseUrl !== job.baseUrl; job.baseUrl = baseUrl;
      if (changed) job.cacheKey = hash({ previous: job.cacheKey || job.id, baseUrl });
    }
    if (changed) {
      job.promptId = null; job.remoteFailed = false; job.retryMode = 'current-backend';
      for (const key of ['asset','uiParts','cached','remote']) delete job[key];
      if(job.workflow?.portraitMatting)delete job.sourceAsset;
      if(job.yue2Planning&&!job.yue2Prepared)delete job.yue2Planning;
    }
  }
  async cancel(jobId) {
    const job = this.jobs.get(jobId); assert(job && ['queued', 'running'].includes(job.status), '该任务当前不可取消');
    job.status = 'cancelled'; job.error = job.backend==='local'?'本地任务已取消':'本地等待已取消；远端任务可能仍在执行或计费，重试会优先查询原任务'; this.controllers.get(jobId)?.abort(); await this.save(job); return job;
  }
  pump() {
    if (this.stopped) return;
    const limit = Math.min(4, Math.max(1, this.getSettings().comfy?.concurrency || 1));
    while (true) {
      const busy=[...this.jobs.values()].filter(j=>j.status==='running');
      const local=busy.filter(j=>j.backend==='local').length<2&&[...this.jobs.values()].find(j=>j.status==='queued'&&j.target==='portrait-crop');
      const job = local||this.active<limit&&[...this.jobs.values()].find(j => j.status === 'queued'&&j.target!=='portrait-crop'&&!busy.some(b=>(j.backend==='local'&&b.backend==='local')||b.baseUrl===j.baseUrl&&(b.workflow?.yue2Music||j.workflow?.yue2Music))); if (!job) break;
      job.status = 'running'; this.active++;
      const run = this.run(job).catch(async error => { if (job.status !== 'cancelled') { job.status = 'failed'; job.error = redact(error.message); await this.save(job); } }).finally(() => { this.active--; this.cropExecutors.delete(job); this.controllers.delete(job.id); this.runs.delete(job.id); this.pump(); });
      this.runs.set(job.id,run);
    }
  }
  async run(job) {
    if(job.backend==='local'&&job.workflowId===FIXED[job.kind])return this.runFixed(job);
    if(job.target==='portrait-crop')return this.runPortraitCrop(job);
    // Resolve settings at dispatch, so jobs waiting for a queue slot also see edits.
    await this.refreshConnection(job);
    if (job.backend === 'api') return this.runApi(job);
    const config = comfyConfigForKind(clone(this.getSettings().comfy),job.kind);
    const controller = new AbortController(); this.controllers.set(job.id, controller);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(config.timeoutMs || 600000)]);
    job.attempts++; await this.save(job);
    if (!job.promptId) {
      assert(!legacyAutomaticMatting(job.workflow),'此历史任务使用已退役的 RMBG-1.4 自动抠图，请新建 RMBG-2.0 抠图任务；已有远端任务仍可恢复查询');
      if(job.target==='background-removal'||job.target==='portrait-crop'){
        const info=await fetchJson(job.baseUrl+'/object_info',{headers:headers(config),signal});
        const missing=[...new Set(Object.values(job.workflow.graph).map(n=>n.class_type))].filter(name=>!info[name]);assert(!missing.length,'抠图节点缺失：'+missing.join('、'));
        const bytes=await readFile(join(this.store.root,'assets',job.sourceAsset.filename));assert(hash(bytes)===job.sourceAsset.hash||hash(bytes)===job.sourceAsset.filename.slice(0,64),'原始立绘校验失败');
        job.params.reference=(await uploadReference(config,job.sourceAsset.filename,bytes)).reference;await this.save(job);
      }
      if (!job.promptEnhancement && job.enhancePrompt !== false) {
        job.enhancer = enhancerIdentity(this.getSettings());
        assert(job.enhancer && job.enhancementInput, '旧任务未经过 Qwen 润色，请从素材面板重新生成');
        job.phase='enhancing';await this.save(job);
        const enhance=this.enhancers.get(job) || this.enhance || this.plugins?.implementation?.('prompt-enhancer')?.enhanceMediaPrompt;
        assert(enhance,'请先安装素材提示词润色插件',409);
        const enhanced=await enhance(resolveEnhancer(this.getSettings()),job.enhancementInput,{cwd:join(this.store.root,'pi-run'),signal});
        if(signal.aborted||job.status==='cancelled')return;
        job.params={...job.params,prompt:enhanced.prompt,negative:enhanced.negative,lyrics:enhanced.lyrics};job.promptEnhancement=enhanced.provenance;
        // Canvas is set by explicit numeric inputs or saved workflow controls, never by prompt rewriting.
        await this.save(job);
      }
      if(signal.aborted||job.status==='cancelled')return;
      if(job.kind==='portrait'&&!job.expressionPatch&&!job.workflow.backgroundRemoval){job.portraitBackground||=portraitBackgroundPolicy(job.workflow,job.originalParams?.prompt||job.params.prompt);job.params.prompt=portraitBackgroundPrompt(job.params.prompt,job.portraitBackground);await this.save(job);}
      let graph=materialize(job.workflow,job.params);
      if(job.workflow.yue2Music?.mode==='instrumental')graph=await prepareYue2Music({job,graph,config,signal,save:j=>this.save(j),root:this.store.root});
      if(signal.aborted||job.status==='cancelled')return;
      job.phase='comfy';await this.save(job);
      const result = await fetchJson(job.baseUrl + '/prompt', { method: 'POST', headers: headers(config), body: JSON.stringify({ prompt: graph, client_id: job.id }), signal });
      assert(result.prompt_id && !Object.keys(result.node_errors || {}).length, 'ComfyUI 拒绝工作流: ' + JSON.stringify(result.node_errors || result.error || {}), 502);
      job.promptId = result.prompt_id; await this.save(job);
    }
    while (!signal.aborted) {
      const history = await fetchJson(job.baseUrl + '/history/' + encodeURIComponent(job.promptId), { headers: headers(config), signal });
      const entry = history[job.promptId];
      if (entry?.status?.status_str === 'error') { job.remoteFailed = true; throw new Error('ComfyUI 节点执行失败: ' + JSON.stringify(entry.status.messages || []).slice(-1200)); }
      if (entry?.status?.completed || (entry?.outputs && Object.keys(entry.outputs).length && !entry.status)) {
        const isPsd=job.target==='live2d';
        const files = isPsd?(entry.outputs?.['7']?.galgame_psd||[]):job.workflow.portraitMatting?(entry.outputs?.[job.workflow.portraitMatting.outputNode]?.images||[]):Object.values(entry.outputs || {}).flatMap(o => [...(o.images || []), ...(o.audio || []), ...(o.video || []), ...(o.videos || []), ...(o.gifs || [])]);
        const audio = ['bgm', 'sfx', 'voice'].includes(job.kind);
        const mediaPrefix=audio?'audio/':job.kind==='video'?'video/':'image/';
        const file = files.sort((a,b)=>Number(b.type==='output')-Number(a.type==='output')).find(f => f.filename && (isPsd?/^[a-zA-Z0-9_-]+\.psd$/.test(f.filename):extname(f.filename).toLowerCase()!=='.psd'&&(MIME[extname(f.filename).toLowerCase()] || '').startsWith(mediaPrefix)));
        assert(file, '工作流已结束但没有输出匹配的' + (isPsd ? '分层 PSD' : audio ? '音频' : job.kind==='video'?'视频':'图片') + '文件，请添加保存节点', 502);
        const query = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder || '', type: file.type || 'output' });
        const response = await fetch(job.baseUrl + '/view?' + query, { headers: headers(config), signal });
        assert(response.ok, '素材下载失败 HTTP ' + response.status, 502);
        const outputLimit=isPsd?PSD_LIMIT:50*1024*1024;
        assert(Number(response.headers.get('content-length') || 0) <= outputLimit, '素材超过大小限制');
        const chunks = []; let size = 0;
        for await (const chunk of response.body) { size += chunk.length; assert(size <= outputLimit, '素材超过大小限制'); chunks.push(chunk); }
        assert(size > 0, '素材为空', 502);
        let bytes = Buffer.concat(chunks);
        if(job.expressionPatch){assert(extname(file.filename).toLowerCase()==='.png','局部表情需要PNG输出');bytes=expressionPixels(bytes,await readFile(join(this.store.root,'assets',job.expressionPatch.base.filename)),job.expressionPatch.rect);size=bytes.length;}
        if(job.crop){const actual=imageSize(bytes);assert(actual.width===job.crop.rect.width&&actual.height===job.crop.rect.height,'裁切输出尺寸变化，未应用素材');}
        const digest = hash(bytes), ext = extname(file.filename).toLowerCase(), filename = digest + ext;
        if(isPsd){job.asset=await persistPsd(this.store,bytes,'seethrough');if(signal.aborted||job.status==='cancelled')return;await this.attach(job);job.status='ready';job.phase='ready';await this.save(job);return;}
        let alpha;
        if(job.workflow.requiresAlpha){alpha=inspectPngAlpha(bytes);assert(alpha.transparentPixels>0 && alpha.foregroundPixels+alpha.softPixels>0,'工作流没有产出有效透明 PNG，未应用素材');}
        if(job.workflow.portraitMatting){
          const original=entry.outputs?.[job.workflow.portraitMatting.sourceNode]?.images?.find(f=>f.type==='output');assert(original,'自动抠图缺少原始立绘输出');
          const response=await fetch(job.baseUrl+'/view?'+new URLSearchParams({filename:original.filename,subfolder:original.subfolder||'',type:original.type}),{headers:headers(config),signal});assert(response.ok,'原始立绘下载失败');
          assert(Number(response.headers.get('content-length')||0)<=50*1024*1024,'原始立绘过大');
          const chunks=[];let total=0;for await(const chunk of response.body){total+=chunk.length;assert(total<=50*1024*1024,'原始立绘过大');chunks.push(chunk);}
          const raw=Buffer.concat(chunks),digest=hash(raw),ext=extname(original.filename).toLowerCase();assert(raw.length&&MIME[ext]?.startsWith('image/'),'原始立绘格式无效');
          const filename=digest+ext;await writeFile(join(this.store.root,'assets',filename),raw);job.sourceAsset={filename,hash:digest,mime:MIME[ext],bytes:raw.length,url:'/assets/'+filename,source:'comfyui'};
        }
        await writeFile(join(this.store.root, 'assets', filename), bytes);
        if (signal.aborted || job.status === 'cancelled') return;
        job.asset = { filename, hash: digest, mime: MIME[ext], bytes: size, url: '/assets/' + filename, source: 'comfyui' };
        if(alpha)job.asset.alpha=alpha;
        if(job.kind==='ui'&&job.uiSlot==='atlas'&&job.workflow.uiAtlas&&!job.uiGeneration)job.uiParts=await sliceUiAtlas(this.store,bytes,job.asset);
        await this.attach(job); job.status = 'ready'; job.phase='ready'; await this.save(job); return;
      }
      await delay(config.pollMs || 1000, undefined, { signal });
    }
    throw new Error('素材生成超时或已取消');
  }
  async runPortraitCrop(job){
    const controller=new AbortController();this.controllers.set(job.id,controller);const signal=controller.signal;
    // Retrying an old crop replaces its processor, preserving its old remote
    // receipt as provenance. No old RGB-only ComfyUI crop is ever re-submitted.
    if(job.backend!=='local'){
      job.previousCropProcessor={workflowId:job.workflowId,workflowHash:job.workflowHash,promptId:job.promptId||null};
      job.workflow=portraitCropWorkflow(job.crop.rect);job.workflowId=job.workflow.id;job.workflowHash=hash(job.workflow);job.backend='local';job.processor=PORTRAIT_CROP_PROCESSOR;
      job.crop.requestedBackgroundRemoval=false;job.crop.removeBackground=false;job.crop.matting=null;job.promptId=null;delete job.baseUrl;delete job.remote;
    }
    job.attempts++;job.phase='cropping';await this.save(job);
    const input=await readFile(join(this.store.root,'assets',job.sourceAsset.filename));assert(hash(input)===job.sourceAsset.filename.slice(0,64),'原图校验失败');signal.throwIfAborted();
    const execute = this.cropExecutors.get(job);
    assert(execute, '原生立绘裁切任务尚未获得插件版本，请重新提交', 409);
    const cropped=await execute(input,job.crop.rect,{signal,removeBackground:job.crop.requestedBackgroundRemoval},cropHost);
    const filename=hash(cropped.bytes)+'.png';await writeFile(join(this.store.root,'assets',filename),cropped.bytes);signal.throwIfAborted();
    job.asset={filename,hash:hash(cropped.bytes),mime:'image/png',bytes:cropped.bytes.length,url:'/assets/'+filename,source:'native-crop',alpha:cropped.alpha};
    job.crop.pixelExact=true;job.crop.hasTransparency=cropped.alpha.transparentPixels+cropped.alpha.softPixels>0;
    await this.attach(job);job.status='ready';job.phase='ready';await this.save(job);
  }
  async runFixed(job) {
    const controller=new AbortController();this.controllers.set(job.id,controller);
    const {signal}=controller;
    job.phase='preparing';job.attempts++;await this.save(job);
    if(!job.asset||!await this.store.hasAsset(job.asset.filename)){
      const directory=join(this.store.root,'assets');
      const output=await renderFixed(job.kind,job.params,directory,signal,this.getSettings().modelDownloadSource,file=>{
        if(!signal.aborted){job.phase=file?'downloading':'synthesizing';job.downloadFile=file;}
      });
      const {ext,mime}=output;
      const bytes=job.expressionPatch?expressionPixels(output.bytes,await readFile(join(directory,job.expressionPatch.base.filename)),job.expressionPatch.rect):output.bytes;
      const alpha=job.portraitPurpose===FULL_PORTRAIT_VARIANT?checkedPortraitAlpha(bytes):undefined;
      if(alpha)assert(alpha.width===job.params.width&&alpha.height===job.params.height,'完整差分尺寸与任务画幅不符，未应用');
      signal.throwIfAborted();
      const digest=hash(bytes),filename=digest+ext;
      await writeFile(join(directory,filename),bytes);
      job.asset={filename,hash:digest,mime,bytes:bytes.length,url:'/assets/'+filename,source:job.workflowId};
      if(alpha)job.asset.alpha=alpha;
      await this.save(job);
    }
    signal.throwIfAborted();
    await this.attach(job);job.status='ready';job.phase='ready';await this.save(job);
  }
  async runApi(job) {
    const current = this.getSettings().media?.profiles?.find(p => p.id === job.profileId);
    assert(current, '媒体 API 配置已删除，请恢复同 ID 配置后重试');
    let config = {...job.apiProfile, apiKey:current.apiKey, headers:current.headers, apiKeyEnv:current.apiKeyEnv};
    const controller = new AbortController(); this.controllers.set(job.id,controller);
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(config.timeoutMs)]);
    job.attempts++; job.phase=job.remote?'polling':'submitting'; await this.save(job);
    if (job.asset && await this.store.hasAsset(job.asset.filename)) { await this.attach(job); job.status='ready'; job.phase='ready'; await this.save(job); return; }
    const params=clone(job.params);
    if(job.kind==='portrait'){job.portraitBackground||=portraitBackgroundPolicy({generationAlpha:config.params?.background==='transparent'},params.prompt);params.prompt=portraitBackgroundPrompt(params.prompt,job.portraitBackground);if(typeof config.params?.prompt==='string')config.params={...config.params,prompt:portraitBackgroundPrompt(config.params.prompt,job.portraitBackground)};job.params.prompt=params.prompt;await this.save(job);}
    if (params.reference && !/^https?:\/\//.test(params.reference)) {
      const name=params.reference.replace(/^\/assets\//,''); assert(/^[a-f0-9]{64}\.(png|jpg|jpeg|webp)$/.test(name), 'API 参考图需要上传的本地素材或 HTTP(S) URL；不能使用 ComfyUI 文件名');
      const bytes=await readFile(join(this.store.root,'assets',name)); assert(bytes.length<=18*1024*1024,'参考图超过 18 MiB'); params.reference='data:'+MIME[extname(name)]+';base64,'+bytes.toString('base64');
    }
    const output=await generateMedia(config,params,{adapter:this.apiAdapters.get(job),signal,remote:job.remote,onRemote:async remote=>{job.remote=remote;job.promptId=remote.id;job.phase='polling';await this.save(job);},onRemoteFailed:async()=>{job.remoteFailed=true;await this.save(job);}});
    signal.throwIfAborted(); if(job.status==='cancelled')return;assert(output.mime.startsWith(expectedMediaPrefix(job.kind)),'工作流返回的实际素材格式不匹配当前用途');
    const digest=hash(output.bytes),filename=digest+output.ext;
    await writeFile(join(this.store.root,'assets',filename),output.bytes);
    job.asset={filename,hash:digest,mime:output.mime,bytes:output.bytes.length,url:'/assets/'+filename,source:'third-party-api'};
    // Keep the completed asset before attempting a project transaction, so a retry cannot bill twice.
    await this.save(job); signal.throwIfAborted(); if(job.status==='cancelled')return;
    await this.attach(job); job.status='ready';job.phase='ready';await this.save(job);
  }
  stop() { this.stopped = true; for (const controller of this.controllers.values()) controller.abort(); }
}
