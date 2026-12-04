"""UI and request schema pinned to the official infer.py; no ML imports here."""
import json,math
from pathlib import Path
PARAMETERS=json.loads(Path(__file__).with_name('parameters.json').read_text())
RUNTIME_FIELDS=('model_device','model_precision','codec_device','codec_precision','codec_deterministic_encode','codec_deterministic_decode','compile_model','compile_dynamic')
BASIC_FIELDS=('num_steps','seconds','duration_scale','num_candidates','decode_mode')
REFERENCE_FIELDS=('ref_wav','ref_wavs','ref_latent','ref_latents','ref_embed','no_ref')
EXTERNAL_FIELDS=('checkpoint','hf_checkpoint','codec_repo','output_wav','show_timings')
ADVANCED_FIELDS=tuple(k for k in PARAMETERS if k not in RUNTIME_FIELDS+BASIC_FIELDS+REFERENCE_FIELDS+EXTERNAL_FIELDS+('text','caption','seed'))

def widget(name):
 s=PARAMETERS[name];default=s.get('default');help=s.get('help','');t=s.get('type');action=s.get('action','');options={'tooltip':help}
 if 'choices' in s:return (s['choices'],{**options,'default':default})
 if 'Boolean' in action or action=='store_true':return ('BOOLEAN',{**options,'default':bool(default)})
 # Optional numbers remain text widgets to preserve None vs 0 vs explicit numbers.
 if default is None or t=='_parse_optional_float':return ('STRING',{**options,'default':'none' if default is None else str(default),'multiline':s.get('nargs')=='+'})
 if name in ('model_device','codec_device'):return ('STRING',{**options,'default':'auto'})
 if t=='int':return ('INT',{**options,'default':default,'min':-2147483648,'max':2147483647})
 if t=='float':return ('FLOAT',{**options,'default':default,'min':-1000000.0,'max':1000000.0,'step':0.01})
 return ('STRING',{**options,'default':default or ''})

def coerce(name,value):
 s=PARAMETERS[name];t=s.get('type');action=s.get('action','')
 if 'Boolean' in action or action=='store_true':
  if not isinstance(value,bool):raise ValueError(name+' must be boolean')
  return value
 if value is None or isinstance(value,str) and value.strip().lower() in ('','none','null','off','disable','disabled'):
  if s.get('default') is None or t=='_parse_optional_float':return None
 if t in ('int','float','_parse_optional_float'):
  parsed=int(value) if t=='int' else float(value)
  if not math.isfinite(parsed):raise ValueError(name+' must be finite')
  return parsed
 if 'choices' in s and value not in s['choices']:raise ValueError(name+' has invalid choice')
 return value

def parse_options(values):
 unknown=set(values)-set(ADVANCED_FIELDS)
 if unknown:raise ValueError('Unknown advanced fields: '+', '.join(sorted(unknown)))
 return {k:coerce(k,v) for k,v in values.items()}

def path_list(raw):
 if not raw or raw.strip().lower() in ('none','null'):return None
 value=json.loads(raw) if raw.lstrip().startswith('[') else [s.strip() for s in raw.splitlines() if s.strip()]
 if not isinstance(value,list) or not value or any(not isinstance(s,str) or not s.strip() for s in value):raise ValueError('Use a JSON string array or one path per line')
 return value

def reference_options(mode,values):
 if mode=='none':return {'no_ref':True}
 if mode not in ('audio','ref_wav','ref_wavs','ref_latent','ref_latents','ref_embed'):raise ValueError('Invalid reference mode')
 if mode=='audio':return {'no_ref':False}
 value=values.get(mode)
 if mode in ('ref_wavs','ref_latents'):value=path_list(value)
 elif isinstance(value,str):value=value.strip()
 if not value:raise ValueError('Selected reference mode requires '+mode)
 return {'no_ref':False,mode:value}
