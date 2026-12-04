import { readFileSync } from 'node:fs';
import { validateWorkflow } from './comfy.mjs';
import { clone, assert, endpoint, fetchJson, connectionKey } from './util.mjs';
import {normalizeSampling,assertSampling,samplingContracts,samplingControls,samplingOptions} from './sampling-profiles.mjs';
import {loraConfiguration} from './workflow-lora.mjs';
import {RMBG_WORKFLOW,BEN2_WORKFLOW,LEGACY_RMBG_WORKFLOW_ID} from './background-removal.mjs';
import {MINIMAX_VIDEO_WORKFLOWS} from './minimax-video.mjs';

const commit = 'a7acaf8cee9ccccdaf4b26ce04a9fced4c4d13de';
const node = (class_type, inputs) => ({ class_type, inputs });
const binding = (node, input, source) => ({ node, input, source });
const model = (node, input, label, alternatives) => ({ node, input, label, type: 'model', alternatives });
const number = (node, input, label, min, max, step=1) => ({ node, input, label, type: 'number', min, max, step });
function preset(id, name, kind, file, graph, bindings, controls, note) {
  return { id, name, kind, supportedKinds:kind==='bgm'?['bgm']:['background','cg','portrait'], graph, bindings, controls, builtin: true, templateVersion: 1, source: { url: 'https://github.com/Comfy-Org/workflow_templates/blob/' + commit + '/templates/' + file, commit, file }, note };
}
export const BUILTIN_WORKFLOWS = [
  preset('builtin-qwen-image21-edit', 'Qwen Image 2.1 · 图片编辑', 'portrait', 'image_qwen_image_2_1_image_edit.json', {
    '1': node('UNETLoader', { unet_name: 'qwen_image_2.1_bf16.safetensors', weight_dtype: 'default' }),
    '2': node('CLIPLoader', { clip_name: 'qwen3vl_8b_bf16.safetensors', type: 'qwen_image', device: 'default' }),
    '3': node('VAELoader', { vae_name: 'qwen_image_2.1_vae_bf16.safetensors' }),
    '4': node('LoadImage', { image: '' }),
    '5': node('TextEncodeQwenImage21', { clip: ['2',0], vae: ['3',0], prompt: '', negative_prompt: '', resolution: 1024, 'images.image_1': ['4',0] }),
    '6': node('QwenImage21Cache', { model: ['1',0], device: 'auto', dtype: 'default' }),
    '7': node('KSampler', { model: ['6',0], positive: ['5',0], negative: ['5',1], latent_image: ['5',2], seed: 0, steps: 25, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 }),
    '8': node('VAEDecode', { samples: ['7',0], vae: ['3',0] }),
    '9': node('SaveImage', { images: ['8',0], filename_prefix: 'GalStudio/QwenImage21' })
  }, [binding('5','prompt','prompt'),binding('5','negative_prompt','negative'),binding('4','image','reference'),binding('7','seed','seed')], [
    model('1','unet_name','扩散模型',['qwen_image_2.1_bf16.safetensors','qwen_image_2.1_int8_convrot.safetensors']),
    model('2','clip_name','文本编码器',['qwen3vl_8b_bf16.safetensors','qwen3vl_8b_int8_convrot.safetensors']),
    model('3','vae_name','VAE',['qwen_image_2.1_vae_bf16.safetensors']),
    number('5','resolution','参考图像素预算边长（0 保持原尺寸）',0,2048,32),number('7','steps','采样步数',1,100),number('7','cfg','CFG（官方默认 1，负向词在 1 时不生效）',1,10,0.1)
  ], '官方子图展开为单参考图编辑；画布跟随参考图。未上传参考图时自动以纯文生图运行；保留官方采样、缓存和编码路径，默认参考图预算 1024。'),
  preset('builtin-krea2-t2i','Krea 2 Turbo · 文生图','background','image_krea2_turbo_t2i_int8.json',{
    '1':node('UNETLoader',{unet_name:'krea2_turbo_int8_convrot.safetensors',weight_dtype:'default'}),
    '2':node('CLIPLoader',{clip_name:'qwen3vl_4b_bf16.safetensors',type:'krea2',device:'default'}),
    '3':node('VAELoader',{vae_name:'qwen_image_vae.safetensors'}),
    '4':node('CLIPTextEncode',{clip:['2',0],text:''}),
    '5':node('ConditioningZeroOut',{conditioning:['4',0]}),
    '6':node('EmptyLatentImage',{width:1024,height:1024,batch_size:1}),
    '7':node('KSampler',{model:['1',0],positive:['4',0],negative:['5',0],latent_image:['6',0],seed:0,steps:8,cfg:1,sampler_name:'euler',scheduler:'simple',denoise:1}),
    '8':node('VAEDecode',{samples:['7',0],vae:['3',0]}),
    '9':node('SaveImage',{images:['8',0],filename_prefix:'GalStudio/Krea2'})
  },[binding('4','text','prompt'),binding('7','seed','seed')],[
    model('1','unet_name','扩散模型',['krea2_turbo_int8_convrot.safetensors','krea2_turbo_bf16.safetensors']),
    model('2','clip_name','文本编码器',['qwen3vl_4b_bf16.safetensors','qwen3vl_4b_fp8_scaled.safetensors']),
    model('3','vae_name','VAE',['qwen_image_vae.safetensors']),number('6','width','输出宽度',256,2048,8),number('6','height','输出高度',256,2048,8),number('7','steps','采样步数',1,50)
  ],'官方 Turbo 8 步 / CFG 1 路径；支持可选 LoRA，默认关闭，原模板内置 TextGenerate 替换为服务器端 Qwen3.8-27B 润色。负向限制由润色保留在正向描述中，不使用独立负向条件。')
];
BUILTIN_WORKFLOWS.push(preset('builtin-minimax-music3','MiniMax Music 3 · 本地音乐','bgm','audio_minimax_music_3.json',{
  '3':node('CLIPLoader',{clip_name:'minimax_music3_text_encoder_pruned_bf16.safetensors',type:'minimax',device:'default'}),
  '6':node('UNETLoader',{unet_name:'minimax_music3_dit_fp32.safetensors',weight_dtype:'default'}),
  '7':node('VAELoader',{vae_name:'minimax_music3_dav.safetensors'}),
  '13':node('MiniMaxMusic3TextEncode',{clip:['3',0],caption:'',lyrics:'',seed:0,max_duration:60,cfg_scale:1.7,top_k:50}),
  '10':node('ConditioningZeroOut',{conditioning:['13',0]}),
  '15':node('EmptyMiniMaxMusic3LatentAudio',{seconds:['13',1],batch_size:1}),
  '9':node('KSampler',{model:['6',0],positive:['13',0],negative:['10',0],latent_image:['15',0],seed:0,steps:30,cfg:1.7,sampler_name:'euler',scheduler:'simple',denoise:1}),
  '42':node('VAEDecodeAudioTiled',{samples:['9',0],vae:['7',0],tile_size:1536,overlap:64}),
  '35':node('SaveAudioAdvanced',{audio:['42',0],filename_prefix:'GalStudio/MiniMaxMusic3',format:'mp3','format.quality':'V0'})
},[binding('13','caption','prompt'),binding('13','lyrics','lyrics'),binding('13','seed','seed'),binding('9','seed','seed')],[
  model('6','unet_name','扩散模型',['minimax_music3_dit_fp32.safetensors','minimax_music3_dit_fp16.safetensors']),
  model('3','clip_name','文本编码器',['minimax_music3_text_encoder_pruned_bf16.safetensors','minimax_music3_text_encoder_int8_convrot.safetensors']),
  model('7','vae_name','音频 VAE',['minimax_music3_dav.safetensors']),
  number('13','max_duration','音乐最长秒数（模型可提前结束）',4,360),number('9','steps','采样步数',1,100)
],'本地 Music 3 权重，无需云端积分。默认纯器乐、空歌词；使用官方采样与分块解码，保存 MP3。最长 60 秒，可在参数面板调整。'));

const transparentEdit = clone(BUILTIN_WORKFLOWS[0]);
transparentEdit.id = 'builtin-qwen-image21-transparent';
transparentEdit.name = 'Qwen Image 2.1 · 透明立绘差分';
transparentEdit.supportedKinds = ['portrait'];
transparentEdit.requiresAlpha = true;
transparentEdit.templateVersion = 2;
transparentEdit.graph['9'].inputs = {images:['8',0], filename_prefix:'GalStudio/NativeTransparentVariants'};
transparentEdit.note = 'Qwen Image 2.1 原生 RGBA 编辑：提示词明确要求透明背景，VAE 解码后直接保存 PNG，不接抠图节点。实际 Alpha 像素验证通过后才绑定差分。保持人物身份、服饰和画幅，需参考图。';
BUILTIN_WORKFLOWS.push(transparentEdit);
const uiAtlas=clone(transparentEdit);
Object.assign(uiAtlas,{id:'builtin-qwen-image21-ui',name:'Qwen Image 2.1 · 透明 UI 套件',kind:'ui',supportedKinds:['ui'],uiAtlas:true,templateVersion:1});
uiAtlas.graph['9'].inputs.filename_prefix='GalStudio/UIAtlas';
uiAtlas.note='使用本地原创 1024 布局导图，直接输出原生 RGBA。真实 Alpha 检验通过后保留原图并切成对白框、面板、按钮与九个图标。切片需人工检查，生成不会自动替换游戏界面。固定布局任务不做自由润色。';
BUILTIN_WORKFLOWS.push(uiAtlas);
const titleArt=clone(transparentEdit);
Object.assign(titleArt,{id:'builtin-qwen-image21-title-art',name:'Qwen Image 2.1 · 透明艺术字标题',kind:'ui',supportedKinds:['ui'],uiTitleArt:true,templateVersion:1});
titleArt.graph['9'].inputs.filename_prefix='GalStudio/TitleArt';
titleArt.note='独立艺术字标题，默认使用原创 3:1 空白参考画布，也可指定风格参考图。标题逐字保留，不调用文字润色；原生 RGBA 检验通过后进入 UI 素材库，不切片、不自动放入画布。生成文字仍需人工校对。';
BUILTIN_WORKFLOWS.push(titleArt);

// Stable Audio 3's official ComfyUI template uses LCM / simple / CFG 1.
// The Small SFX checkpoint shares that native path with Medium. Keep duration
// conditioning and latent length tied together for short, reusable game sounds.
const audioCommit='e7cd011d4ded3411c2f481200544f0be6fdc962e';
for(const [variant,label] of [['medium','Medium · 高质量音效'],['small_sfx','Small SFX · 轻量音效']]){
  const checkpoint='stable_audio_3_'+variant+'.safetensors';
  BUILTIN_WORKFLOWS.push({
    id:'builtin-stable-audio3-'+variant.replaceAll('_','-'),name:'Stable Audio 3 '+label,kind:'sfx',supportedKinds:['sfx'],builtin:true,templateVersion:1,
    source:{url:'https://github.com/Comfy-Org/workflow_templates/blob/'+audioCommit+'/templates/audio_stable_audio_3_medium.json',commit:audioCommit,file:'audio_stable_audio_3_medium.json'},
    note:'Powered by Stability AI · 开放权重，采用 Stability AI Community License（https://stability.ai/license）。8 步 / CFG 1，44.1kHz 立体声 FLAC。建议用英文描述声源、动作、空间与持续时间；中文可开启 Qwen 润色。无独立负向通道，请把排除要求写入正向描述。',
    audioDuration:{min:1,max:120,step:0.1,targets:[{node:'5',input:'seconds_total'},{node:'6',input:'seconds'}]},
    graph:{
      '1':node('CheckpointLoaderSimple',{ckpt_name:checkpoint}),
      '2':node('CLIPLoader',{clip_name:'t5gemma_b_b_ul2.safetensors',type:'stable_audio',device:'default'}),
      '3':node('CLIPTextEncode',{clip:['2',0],text:''}),
      '4':node('ConditioningZeroOut',{conditioning:['3',0]}),
      '5':node('ConditioningStableAudio',{positive:['3',0],negative:['4',0],seconds_start:0,seconds_total:5}),
      '6':node('EmptyLatentAudio',{seconds:5,batch_size:1}),
      '7':node('KSampler',{model:['1',0],positive:['5',0],negative:['5',1],latent_image:['6',0],seed:0,steps:8,cfg:1,sampler_name:'lcm',scheduler:'simple',denoise:1}),
      '8':node('VAEDecodeAudio',{samples:['7',0],vae:['1',2]}),
      '9':node('SaveAudio',{audio:['8',0],filename_prefix:'GalStudio/SFX/'+variant}),
    },
    bindings:[binding('3','text','prompt'),binding('7','seed','seed')],
    controls:[model('1','ckpt_name','音效模型',[checkpoint]),model('2','clip_name','文本编码器',['t5gemma_b_b_ul2.safetensors']),number('6','seconds','默认音效时长（秒）',1,120,0.1)],
  });
  if(variant==='medium'){
    const w=BUILTIN_WORKFLOWS.at(-1);
    w.templateVersion=2;
    // Exact official sampling subgraph, with optional reprompt handled by the
    // studio enhancer. SA3 derives duration conditioning from the latent length.
    w.graph['4']=node('CLIPTextEncode',{clip:['2',0],text:''});
    delete w.graph['5'];
    w.graph['7'].inputs.positive=['3',0];w.graph['7'].inputs.negative=['4',0];
    w.graph['9']=node('SaveAudioAdvanced',{audio:['8',0],filename_prefix:'GalStudio/SFX/medium',format:'flac'});
    w.audioDuration.targets=[{node:'6',input:'seconds'}];
    w.note+=' 按官方 Medium 模板展开采样子图，空文本负向编码，时长由 latent 推导；保存格式选用无损 FLAC。';
  }
}
// The engine supplies literal dialogue separately from voice/emotion captions.
BUILTIN_WORKFLOWS.push({
  id:'builtin-irodori-anime-voice',name:'Irodori Anime · 日语对白配音',kind:'voice',supportedKinds:['voice'],builtin:true,templateVersion:1,irodori:true,
  source:{url:'https://github.com/Aratako/Irodori-TTS/tree/89f9d8fbd4d51ea019867ee1197725ede1df13c5',commit:'89f9d8fbd4d51ea019867ee1197725ede1df13c5',file:'infer.py'},
  note:'日语台词原文直送，不润色、不翻译。音色与情绪单独填写；参考 WAV 可选。自动预测时长，单候选，48 kHz WAV；保留官方水印。需安装仓库中的 ComfyUI-IrodoriTTS 节点与模型。',
  graph:JSON.parse(readFileSync(new URL('../resources/workflows/irodori-anime-voice.api.json',import.meta.url),'utf8')),
  bindings:[binding('2','text','prompt'),binding('2','caption','caption'),binding('2','seed','seed'),binding('4','audio','reference')],
  controls:[model('1','model_name','配音模型',['Irodori-TTS-v4.1-Anime/model.safetensors','Irodori-TTS-v4.1-Anime/int8-weight-only/model.safetensors']),model('1','model_precision','模型精度',['fp32','bf16']),{...number('2','num_steps','采样步数',1,100),stringValue:true},number('2','duration_scale','自动预测时长倍率',0.5,2,0.05)]
});
// Qwen 2.1 emits 64-channel zero latents with a spatial downsample of 16.
// Core LatentUpscale retains those channels but interprets its dimensions / 8.
// Half-sized node inputs therefore give the exact requested image dimensions,
// without depending on newer EmptyLatentImage downscale metadata conversion.
for(const workflow of BUILTIN_WORKFLOWS.filter(w=>w.graph['5']?.class_type==='TextEncodeQwenImage21')){
  const width=workflow.uiTitleArt?1536:1024,height=workflow.uiTitleArt?512:1024;
  workflow.graph.studio_canvas=node('LatentUpscale',{samples:['5',2],upscale_method:'nearest-exact',width:width/2,height:height/2,crop:'disabled'});
  workflow.graph['7'].inputs.latent_image=['studio_canvas',0];
  workflow.controls.push(...['width','height'].map(input=>({...number('studio_canvas',input,'输出'+(input==='width'?'宽度':'高度'),256,2048,32),scale:2})));
  workflow.templateVersion++;
  workflow.note=workflow.note.replace('画布跟随参考图。','输出画布独立设置宽高。')+' 输出宽高与参考图像素预算独立；改变参考图画幅时请检查人物位置和编辑一致性。';
}
BUILTIN_WORKFLOWS.push(...MINIMAX_VIDEO_WORKFLOWS);
for(const workflow of BUILTIN_WORKFLOWS.filter(w=>['background','portrait','ui','video'].includes(w.kind))){
  workflow.lora={enabled:false,name:'',strength:1,source:['1',0]};
}
export async function ensureBuiltinWorkflows(store) {
  const existing = new Map((await store.list('workflows')).map(w=>[w.id,w]));
  for(const preset of MINIMAX_VIDEO_WORKFLOWS){
    const old=existing.get(preset.id);
    if(!old?.builtin||old.graph['9']?.class_type!=='BasicScheduler')continue;
    const addSteps=!old.controls?.some(c=>c.input==='steps');
    if(!addSteps&&old.source?.templateSha256===preset.source.templateSha256)continue;
    const next={...old,controls:[...(old.controls||[]),...(addSteps?[clone(preset.controls.find(c=>c.input==='steps'))]:[])],templateVersion:preset.templateVersion,source:clone(preset.source)};
    await store.put('workflows',next);existing.set(next.id,next);
  }
  for(const preset of BUILTIN_WORKFLOWS.filter(w=>w.supportedKinds?.includes('cg'))){const old=existing.get(preset.id);if(old?.builtin&&old.supportedKinds?.includes('background')&&!old.supportedKinds.includes('cg')){const next={...old,supportedKinds:[...old.supportedKinds,'cg']};await store.put('workflows',next);existing.set(next.id,next);}}
  const oldMatte=existing.get(BEN2_WORKFLOW.id);
  const legacyMatte=existing.get(LEGACY_RMBG_WORKFLOW_ID);
  if(legacyMatte?.builtin&&(legacyMatte.legacyAliasOf===BEN2_WORKFLOW.id||Object.values(legacyMatte.graph).some(n=>n.class_type.startsWith('BRIA_RMBG_')))){
    const next={...clone(RMBG_WORKFLOW),id:legacyMatte.id,name:'RMBG 2.0 · 立绘抠图（旧 ID 兼容）',createdAt:legacyMatte.createdAt,legacyAliasOf:RMBG_WORKFLOW.id};
    await store.put('workflows',next);existing.set(next.id,next);
  }
  if(oldMatte?.builtin&&oldMatte.templateVersion<3&&oldMatte.graph['3']?.class_type==='easy imageRemBg'&&oldMatte.graph['3'].inputs.rem_mode==='BEN2'){const next=clone(oldMatte);next.graph['3'].inputs.refine_foreground=true;next.templateVersion=3;next.name=BEN2_WORKFLOW.name;next.note=BEN2_WORKFLOW.note;await store.put('workflows',next);existing.set(next.id,next);}
  const oldTransparent=existing.get(transparentEdit.id);
  if(oldTransparent?.templateVersion===1 && oldTransparent.graph['10']?.class_type==='RMBG'){
    const next={...oldTransparent,templateVersion:2,note:transparentEdit.note};
    delete next.graph['10'];next.graph['9'].inputs=clone(transparentEdit.graph['9'].inputs);
    await store.put('workflows',next);
    existing.set(next.id,next);
  }
  for(const preset of BUILTIN_WORKFLOWS.filter(w=>w.graph.studio_canvas)){
    const old=existing.get(preset.id);
    // Upgrade only the known built-in connection; preserve edited/imported graphs.
    if(!old?.builtin||old.graph['5']?.class_type!=='TextEncodeQwenImage21'||old.graph.studio_canvas||JSON.stringify(old.graph['7']?.inputs.latent_image)!==JSON.stringify(['5',2]))continue;
    const next=clone(old);next.graph.studio_canvas=clone(preset.graph.studio_canvas);next.graph['7'].inputs.latent_image=['studio_canvas',0];
    next.controls=[...(next.controls||[]),...clone(preset.controls.filter(c=>c.node==='studio_canvas'))];next.templateVersion=preset.templateVersion;next.note=preset.note;
    await store.put('workflows',next);existing.set(next.id,next);
  }
  for(const preset of BUILTIN_WORKFLOWS.filter(w=>w.lora)){
    const old=existing.get(preset.id);
    if(!old?.builtin||old.lora||old.graph['1']?.class_type!=='UNETLoader'||old.graph.studio_lora)continue;
    const next={...old,lora:clone(preset.lora),note:old.note.replace('关闭可选 LoRA','支持可选 LoRA，默认关闭')};
    await store.put('workflows',next);existing.set(next.id,next);
  }
  for (const preset of BUILTIN_WORKFLOWS) if (!existing.has(preset.id)) {
    const w = validateWorkflow(preset);
    const next={ ...w, ...clone(preset), createdAt:w.createdAt };
    if(preset.uiAtlas||preset.uiTitleArt){const source=existing.get(transparentEdit.id)||existing.get('builtin-qwen-image21-edit');if(source)for(const c of preset.controls.filter(c=>c.type==='model'))next.graph[c.node].inputs[c.input]=source.graph[c.node].inputs[c.input];}
    await store.put('workflows', normalizeSampling(next));
  }
  for(const w of await store.list('workflows')){const next=normalizeSampling(clone(w));if(JSON.stringify(next)!==JSON.stringify(w))await store.put('workflows',next);}
}
// Add after diffusion-only LoRA/canvas initialization above.
BUILTIN_WORKFLOWS.push(BEN2_WORKFLOW,RMBG_WORKFLOW);
export async function workflowConfiguration(workflow, config) {
  if(workflow.kind==='voice'&&config.voiceBaseUrl)config={...config,baseUrl:config.voiceBaseUrl};
  const key=connectionKey(config,'GAL_STUDIO_COMFY_KEY');
  const info=await fetchJson(endpoint(config.baseUrl)+'/object_info',{headers:key?{Authorization:'Bearer '+key}:{}},15000);
  const missingNodes=[...new Set(Object.values(workflow.graph).map(n=>n.class_type))].filter(n=>!info[n]);
  const controls=(workflow.controls||[]).map(c=>{
    const n=workflow.graph[c.node], spec=info[n.class_type]?.input;
    const def=spec?.required?.[c.input]||spec?.optional?.[c.input];
    const options=Array.isArray(def?.[0])?def[0]:def?.[1]?.options||[];
    return {...c,value:c.type==='number'?n.inputs[c.input]*(c.scale||1):n.inputs[c.input],...(c.type==='model'?{options}: {})};
  });
  const issues=controls.filter(c=>c.type==='model'&&!c.options.includes(c.value)).map(c=>c.label+' 未找到：'+c.value);
  const lora=loraConfiguration(workflow,info);if(lora)issues.push(...lora.issues);
  try{assertSampling(workflow);}catch(error){issues.push(error.message);}
  return { workflow, controls:samplingControls(workflow,controls), sampling:samplingContracts(workflow), samplingOptions:samplingOptions(workflow,controls), lora, missingNodes, issues, ready:!missingNodes.length&&!issues.length };
}
export function updateWorkflowControls(workflow, changes) {
  assert(workflow.builtin,'仅内置模板支持参数面板');assert(Array.isArray(changes)&&changes.length<=30,'参数列表无效');
  const next=clone(workflow);
  for(const value of changes){
    const c=workflow.controls.find(c=>c.node===value.node&&c.input===value.input);assert(c,'未知工作流参数');
    if(c.type==='number') assert(typeof value.value==='number'&&Number.isFinite(value.value)&&value.value>=c.min&&value.value<=c.max&&Math.abs(value.value/c.step-Math.round(value.value/c.step))<1e-6,'参数超出范围：'+c.label);
    else assert(typeof value.value==='string'&&value.value.length>0&&value.value.length<500,'模型路径无效');
    next.graph[c.node].inputs[c.input]=c.stringValue?String(value.value):c.type==='number'?value.value/(c.scale||1):value.value;
    if(next.audioDuration?.targets.some(t=>t.node===c.node&&t.input===c.input))for(const t of next.audioDuration.targets)next.graph[t.node].inputs[t.input]=value.value;
  }
  const before=samplingContracts(workflow),after=samplingContracts(next);
  for(const c of after){const old=before.find(x=>x.node===c.node);if(old?.profileId!==c.profileId&&c.defaults)Object.assign(next.graph[c.node].inputs,c.defaults);}
  assertSampling(next);
  return next;
}
