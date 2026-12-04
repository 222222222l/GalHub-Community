"""ComfyUI adapter around the unmodified, pinned official inference runtime."""
from __future__ import annotations
import gc,json,sys,tempfile,time,threading,hashlib
from pathlib import Path
import torch
import folder_paths
import comfy.model_management as mm
from comfy.utils import ProgressBar
from .spec import PARAMETERS,RUNTIME_FIELDS,BASIC_FIELDS,ADVANCED_FIELDS,widget,coerce,parse_options,reference_options

ROOT=Path(__file__).resolve().parent
MODEL_ROOT=Path(folder_paths.models_dir)/'irodori_tts'
CATEGORY='audio/Irodori TTS'
LOCK=threading.RLock()
_RUNTIME_KEY=None
_RUNTIME=None

def runtime_api():
 vendor=ROOT/'vendor'
 if str(vendor) not in sys.path:sys.path.insert(0,str(vendor))
 from irodori_tts.inference_runtime import InferenceRuntime,RuntimeKey,SamplingRequest,resolve_cfg_scales,download_hf_checkpoint
 import irodori_tts
 if not Path(irodori_tts.__file__).resolve().is_relative_to(vendor):raise RuntimeError('Another Irodori runtime was imported first; use an isolated ComfyUI environment')
 return InferenceRuntime,RuntimeKey,SamplingRequest,resolve_cfg_scales,download_hf_checkpoint

def resolve_file(value):
 p=Path(str(value)).expanduser()
 if p.is_file():return str(p.resolve())
 try:p=Path(folder_paths.get_annotated_filepath(str(value)))
 except Exception:pass
 if not p.is_file():raise FileNotFoundError('File not found: '+str(value))
 return str(p.resolve())

def clear_runtime():
 global _RUNTIME,_RUNTIME_KEY
 with LOCK:
  if _RUNTIME is not None:
   _RUNTIME.unload();_RUNTIME=None;_RUNTIME_KEY=None
  gc.collect()
  mm.soft_empty_cache()

def get_runtime(handle):
 global _RUNTIME,_RUNTIME_KEY
 InferenceRuntime,RuntimeKey,*_=runtime_api();key=RuntimeKey(**handle['key'])
 cache_key=(key,handle.get('fingerprint'))
 if _RUNTIME_KEY!=cache_key or _RUNTIME is None:
  clear_runtime();mm.unload_all_models()
  # ComfyUI wraps execution in inference_mode, unlike the official CLI loader.
  # TorchAO's CPU -> CUDA tensor-subclass transfer requires normal tensors.
  # Keep this local to construction; sampling retains official inference mode.
  with torch.inference_mode(False),torch.no_grad():
   _RUNTIME=InferenceRuntime.from_key(key)
  _RUNTIME_KEY=cache_key
 return _RUNTIME

def fingerprint(paths):
 parts=[]
 for path in paths:
  if not path:continue
  p=Path(path).expanduser()
  if p.is_file():s=p.stat();parts.append((str(p.resolve()),s.st_size,s.st_mtime_ns))
  elif p.is_dir():parts.extend((str(f),f.stat().st_size,f.stat().st_mtime_ns) for f in sorted(p.rglob('*')) if f.is_file())
 return hashlib.sha256(repr(parts).encode()).hexdigest()

class IrodoriModelLoader:
 CATEGORY=CATEGORY;FUNCTION='load';RETURN_TYPES=('IRODORI_MODEL',);RETURN_NAMES=('model',)
 @classmethod
 def INPUT_TYPES(cls):
  models=sorted(str(p.relative_to(MODEL_ROOT)) for p in MODEL_ROOT.glob('**/*.safetensors') if not p.name.endswith('.speaker.safetensors')) if MODEL_ROOT.exists() else []
  default='Irodori-TTS-v4.1-Anime/model.safetensors'
  if default in models:models.remove(default);models.insert(0,default)
  return {'required':{'source':(['local','huggingface'],),'model_name':(models or [default],),**{k:widget(k) for k in RUNTIME_FIELDS},'keep_loaded':('BOOLEAN',{'default':True,'tooltip':'Keep one runtime resident; changing model evicts the previous one.'})},'optional':{'checkpoint':('STRING',{'default':'','tooltip':'Optional explicit local file; otherwise use model_name.'}),'hf_checkpoint':('STRING',{'default':'phasefield-audio/Irodori-TTS-v4.1-Anime','tooltip':'Used only with source=huggingface; supports repo/subfolder.'}),'codec_repo':('STRING',{'default':str(MODEL_ROOT/'Semantic-DACVAE-Japanese-32dim'/'weights.pth'),'tooltip':'Official --codec-repo accepts a local weights.pth or a Hub repo ID.'})}}
 @classmethod
 def IS_CHANGED(cls,source,model_name,checkpoint='',**kwargs):return fingerprint([checkpoint or MODEL_ROOT/model_name,kwargs.get('codec_repo','')])
 def load(self,source,model_name,keep_loaded=True,checkpoint='',hf_checkpoint='',codec_repo='',**kwargs):
  if source=='huggingface':
   *_,download=runtime_api();checkpoint=download(hf_checkpoint)
  else:checkpoint=resolve_file(checkpoint or MODEL_ROOT/model_name)
  key={k:coerce(k,kwargs.get(k,PARAMETERS[k].get('default'))) for k in RUNTIME_FIELDS}
  for name in ('model_device','codec_device'):
   if key[name] in ('auto','default_runtime_device()'):key[name]=str(mm.get_torch_device())
  key.update(checkpoint=checkpoint,codec_repo=codec_repo or str(MODEL_ROOT/'Semantic-DACVAE-Japanese-32dim'/'weights.pth'))
  return ({'key':key,'keep_loaded':keep_loaded,'fingerprint':fingerprint([checkpoint,key['codec_repo']])},)

class IrodoriAdvancedOptions:
 CATEGORY=CATEGORY;FUNCTION='configure';RETURN_TYPES=('IRODORI_OPTIONS',);RETURN_NAMES=('options',)
 @classmethod
 def INPUT_TYPES(cls):
  return {'required':{k:widget(k) for k in ADVANCED_FIELDS},'optional':{'min_seconds':('FLOAT',{'default':0.5,'min':0.01,'max':600,'tooltip':'Official runtime automatic duration lower bound.'}),'max_seconds':('FLOAT',{'default':30.0,'min':0.01,'max':600,'tooltip':'Official runtime automatic duration upper bound; beyond checkpoint training length is experimental.'})}}
 @classmethod
 def IS_CHANGED(cls,lora_adapter='',**kwargs):return fingerprint([lora_adapter])
 def configure(self,min_seconds=0.5,max_seconds=30.0,**kwargs):
  out=parse_options(kwargs)
  if not 0<min_seconds<=max_seconds:raise ValueError('Duration bounds require 0 < min_seconds <= max_seconds')
  out.update(min_seconds=min_seconds,max_seconds=max_seconds);return (out,)

class IrodoriAudioList:
 CATEGORY=CATEGORY;FUNCTION='append';RETURN_TYPES=('IRODORI_CLIPS',);RETURN_NAMES=('clips',)
 @classmethod
 def INPUT_TYPES(cls):return {'required':{'audio':('AUDIO',)},'optional':{'previous':('IRODORI_CLIPS',)}}
 def append(self,audio,previous=None):return ([*(previous or []),audio],)

class IrodoriReference:
 CATEGORY=CATEGORY;FUNCTION='prepare';RETURN_TYPES=('IRODORI_REFERENCE',);RETURN_NAMES=('reference',)
 @classmethod
 def INPUT_TYPES(cls):
  return {'required':{'mode':(['none','audio','ref_wav','ref_wavs','ref_latent','ref_latents','ref_embed'],)},'optional':{'audio':('AUDIO',),'clips':('IRODORI_CLIPS',),**{k:('STRING',{'default':'','multiline':k in ('ref_wavs','ref_latents'),'tooltip':PARAMETERS[k]['help']}) for k in ('ref_wav','ref_wavs','ref_latent','ref_latents','ref_embed')}}}
 @classmethod
 def IS_CHANGED(cls,mode,**kwargs):
  opts=reference_options(mode,kwargs)
  return fingerprint([p for k,v in opts.items() if k!='no_ref' for p in (v if isinstance(v,list) else [v])])
 def prepare(self,mode,audio=None,clips=None,**kwargs):
  opts=reference_options(mode,kwargs)
  if mode=='audio':
   values=[*(clips or []),*([audio] if audio is not None else [])]
   if not values:raise ValueError('Connect LoadAudio or an Irodori audio list for audio mode')
   return ({'request':opts,'clips':values},)
  for k,v in list(opts.items()):
   if k!='no_ref':opts[k]=[resolve_file(p) for p in v] if isinstance(v,list) else resolve_file(v)
  return ({'request':opts},)

def prepare_reference(reference,temp):
 import soundfile as sf
 ref=reference or {'request':{'no_ref':True}};opts=dict(ref['request']);paths=[]
 for clip in ref.get('clips',[]):
  waveform=clip['waveform'].detach().cpu().float();sr=int(clip['sample_rate'])
  if waveform.ndim!=3 or sr<=0 or not waveform.numel() or not torch.isfinite(waveform).all():raise ValueError('Reference AUDIO requires finite [batch,channels,samples] waveform')
  for audio in waveform:
   path=Path(temp)/(str(len(paths))+'.wav');sf.write(path,audio.T.numpy(),sr,subtype='FLOAT');paths.append(str(path))
 if paths:opts.update(ref_wavs=paths,no_ref=False)
 return opts

def synthesize(handle,text,caption,seed,num_steps,seconds,duration_scale,num_candidates,decode_mode,reference=None,options=None,show_timings=True):
 _,_,SamplingRequest,resolve_cfg_scales,_=runtime_api()
 if not text.strip():raise ValueError('Text is empty')
 # Preserve CLI defaults even when advanced options are supplied by a batch row
 # without an AdvancedOptions node (notably speaker_kv_min_t=0.9).
 cfg={k:coerce(k,PARAMETERS[k].get('default')) for k in ADVANCED_FIELDS}
 cfg.update({k:coerce(k,v) for k,v in {'num_steps':num_steps,'seconds':seconds,'duration_scale':duration_scale,'num_candidates':num_candidates,'decode_mode':decode_mode}.items()})
 cfg.update(options or {});cfg.update(text=text,caption=caption.strip() or None,seed=None if seed<0 else seed)
 allowed=set(SamplingRequest.__dataclass_fields__)
 if set(cfg)-allowed:raise ValueError('Unsupported sampling fields: '+str(set(cfg)-allowed))
 # Match CLI: speaker_kv_min_t is ignored unless speaker_kv_scale is enabled.
 if cfg.get('speaker_kv_scale') is None:cfg['speaker_kv_min_t']=None
 with LOCK,tempfile.TemporaryDirectory(prefix='irodori-',dir=folder_paths.get_temp_directory()) as temp:
  runtime=None;start=time.perf_counter();progress=ProgressBar(12);stages=0
  def log(message):
   nonlocal stages
   mm.throw_exception_if_processing_interrupted();stages+=1;progress.update_absolute(min(stages,11))
   if show_timings:print('[Irodori] '+message,flush=True)
  try:
   runtime=get_runtime(handle);cfg.update(prepare_reference(reference,temp))
   scales=resolve_cfg_scales(cfg_guidance_mode=cfg.get('cfg_guidance_mode','independent'),cfg_scale_text=cfg.get('cfg_scale_text',3.0),cfg_scale_caption=cfg.get('cfg_scale_caption',3.0),cfg_scale_speaker=cfg.get('cfg_scale_speaker',5.0),cfg_scale=cfg.get('cfg_scale'),use_caption_condition=bool(runtime.model_cfg.use_caption_condition and cfg['caption']),use_speaker_condition=bool(runtime.model_cfg.use_speaker_condition_resolved and not cfg['no_ref']))
   cfg.update(zip(('cfg_scale_text','cfg_scale_caption','cfg_scale_speaker'),scales[:3]));cfg['cfg_scale']=None
   result=runtime.synthesize(SamplingRequest(**cfg),log_fn=log);mm.throw_exception_if_processing_interrupted()
   audios=[{'waveform':a.detach().float().cpu().reshape(1,1,-1),'sample_rate':int(result.sample_rate)} for a in result.audios]
   receipt={'upstream_revision':'89f9d8fbd4d51ea019867ee1197725ede1df13c5','text':text,'caption':caption,'seed':result.used_seed,'sample_rate':result.sample_rate,'durations':[a['waveform'].shape[-1]/result.sample_rate for a in audios],'elapsed_seconds':time.perf_counter()-start,'stage_timings':result.stage_timings,'watermarked':runtime.watermarker.ready,'messages':[*scales[3],*result.messages],'runtime':handle['key'],'sampling':{k:v for k,v in cfg.items() if k not in ('ref_wav','ref_wavs')},'reference_mode':'audio' if reference and reference.get('clips') else next((k for k in ('ref_wav','ref_wavs','ref_latent','ref_latents','ref_embed') if cfg.get(k)),'none')}
   progress.update_absolute(12)
   return audios,receipt
  except BaseException:
   clear_runtime();raise
  finally:
   if not handle['keep_loaded']:clear_runtime()

class IrodoriSynthesize:
 CATEGORY=CATEGORY;FUNCTION='generate';RETURN_TYPES=('AUDIO','STRING');RETURN_NAMES=('audio_candidates','receipt_json');OUTPUT_IS_LIST=(True,False)
 @classmethod
 def INPUT_TYPES(cls):
  return {'required':{'model':('IRODORI_MODEL',),'text':('STRING',{'default':'おかえり。ずっと、あなたを待っていたんだよ。','multiline':True}),'caption':('STRING',{'default':'穏やかで優しい若い女性。親しい相手に語りかける。','multiline':True}),'seed':('INT',{'default':42,'min':-1,'max':0xffffffffffffffff,'control_after_generate':True}),**{k:widget(k) for k in BASIC_FIELDS},'show_timings':widget('show_timings')},'optional':{'reference':('IRODORI_REFERENCE',),'options':('IRODORI_OPTIONS',)}}
 @classmethod
 def IS_CHANGED(cls,seed,**kwargs):return float('nan') if seed<0 else seed
 def generate(self,model,**kwargs):
  audios,receipt=synthesize(model,**kwargs);return (audios,json.dumps(receipt,ensure_ascii=False,indent=2))

class IrodoriDialogueBatch:
 CATEGORY=CATEGORY;FUNCTION='generate';RETURN_TYPES=('AUDIO','STRING');RETURN_NAMES=('audio_lines','manifest_json');OUTPUT_IS_LIST=(True,False)
 @classmethod
 def INPUT_TYPES(cls):
  return {'required':{'model':('IRODORI_MODEL',),'dialogue_json':('STRING',{'default':'[{"id":"mio_001","text":"また、会えたね。","caption":"穏やかな若い女性"}]','multiline':True}),'seed':('INT',{'default':42,'min':-1,'max':0xffffffffffffffff,'control_after_generate':True}),**{k:widget(k) for k in BASIC_FIELDS}},'optional':{'reference':('IRODORI_REFERENCE',),'options':('IRODORI_OPTIONS',)}}
 @classmethod
 def IS_CHANGED(cls,seed,**kwargs):return float('nan') if seed<0 else seed
 def generate(self,model,dialogue_json,seed,reference=None,options=None,**kwargs):
  lines=json.loads(dialogue_json)
  if not isinstance(lines,list) or not 1<=len(lines)<=200:raise ValueError('Dialogue JSON needs 1–200 objects')
  allowed={'id','character','text','caption','seed'}|set(BASIC_FIELDS)|set(ADVANCED_FIELDS)
  # Validate the complete batch before loading the model or generating the first line.
  for row in lines:
   if not isinstance(row,dict) or not isinstance(row.get('text'),str) or not row['text'].strip() or set(row)-allowed:raise ValueError('Invalid dialogue row or unsupported field')
  audios=[];manifest=[]
  for i,row in enumerate(lines):
   mm.throw_exception_if_processing_interrupted();basic={k:row.get(k,v) for k,v in kwargs.items()};advanced={**(options or {}),**parse_options({k:v for k,v in row.items() if k in ADVANCED_FIELDS})}
   audio,receipt=synthesize(model,text=row['text'],caption=row.get('caption',''),seed=int(row.get('seed',-1 if seed<0 else seed+i)),reference=reference,options=advanced,**basic)
   receipt.update(id=row.get('id',str(i+1)),character=row.get('character',''),audio_start_index=len(audios));audios.extend(audio);manifest.append(receipt)
  return audios,json.dumps(manifest,ensure_ascii=False,indent=2)

class IrodoriUnload:
 CATEGORY=CATEGORY;FUNCTION='unload';RETURN_TYPES=('STRING',);RETURN_NAMES=('receipt',);OUTPUT_NODE=True
 @classmethod
 def INPUT_TYPES(cls):return {'required':{'after_generation':('STRING',{'forceInput':True})}}
 def unload(self,after_generation):clear_runtime();return (after_generation,)

class IrodoriSaveWav:
 CATEGORY=CATEGORY;FUNCTION='save';RETURN_TYPES=('STRING',);RETURN_NAMES=('saved_manifest_json',);OUTPUT_NODE=True;INPUT_IS_LIST=True
 @classmethod
 def INPUT_TYPES(cls):
  return {'required':{'audio':('AUDIO',),'filename_prefix':('STRING',{'default':'irodori/dialogue','tooltip':'Official --output-wav, adapted to safe ComfyUI output paths with automatic numbering.'}),'wav_subtype':(['PCM_16','PCM_24','FLOAT'],)},'optional':{'receipt_json':('STRING',{'forceInput':True})}}
 def save(self,audio,filename_prefix,wav_subtype,receipt_json=None):
  import soundfile as sf
  output=folder_paths.get_output_directory();prefix=filename_prefix[0]
  full,stem,counter,subfolder,_=folder_paths.get_save_image_path(prefix,output)
  if not Path(full).resolve().is_relative_to(Path(output).resolve()):raise ValueError('Output must remain inside ComfyUI/output')
  Path(full).mkdir(parents=True,exist_ok=True);saved=[]
  for clip in audio:
   wave=clip['waveform'].detach().cpu().float();sr=int(clip['sample_rate'])
   if wave.ndim!=3 or not torch.isfinite(wave).all():raise ValueError('Invalid generated AUDIO')
   for item in wave:
    filename=f'{stem}_{counter:05d}_.wav';path=Path(full)/filename
    while path.exists():
     counter+=1;filename=f'{stem}_{counter:05d}_.wav';path=Path(full)/filename
    sf.write(path,item.T.numpy(),sr,subtype=wav_subtype[0]);counter+=1
    saved.append({'filename':filename,'subfolder':subfolder,'type':'output','seconds':item.shape[-1]/sr,'sample_rate':sr,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
  manifest={'files':saved,'generation':[json.loads(x) for x in receipt_json or []]}
  if saved:(Path(full)/(saved[0]['filename']+'.json')).write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
  return {'ui':{'audio':[{k:v for k,v in f.items() if k in ('filename','subfolder','type')} for f in saved]},'result':(json.dumps(manifest,ensure_ascii=False,indent=2),)}

NODE_CLASS_MAPPINGS={c.__name__:c for c in (IrodoriModelLoader,IrodoriAdvancedOptions,IrodoriAudioList,IrodoriReference,IrodoriSynthesize,IrodoriDialogueBatch,IrodoriUnload,IrodoriSaveWav)}
NODE_DISPLAY_NAME_MAPPINGS={'IrodoriModelLoader':'Irodori · Model & Codec','IrodoriAdvancedOptions':'Irodori · All Advanced Parameters','IrodoriAudioList':'Irodori · Append Reference Clip','IrodoriReference':'Irodori · Reference Voice / Latents / Speaker','IrodoriSynthesize':'Irodori · Japanese Speech','IrodoriDialogueBatch':'Irodori · Galgame Dialogue Batch','IrodoriUnload':'Irodori · Release Models','IrodoriSaveWav':'Irodori · Save WAV + Generation Receipt'}
