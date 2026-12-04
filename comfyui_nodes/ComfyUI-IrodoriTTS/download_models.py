"""Pinned ModelScope downloads, direct (no proxy), resumable and SHA256 checked."""
import argparse,hashlib,json,os,subprocess,urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

def digest(path):
 h=hashlib.sha256()
 with path.open('rb') as f:
  for b in iter(lambda:f.read(8*1024*1024),b''):h.update(b)
 return h.hexdigest()

def download(root,entry):
 dest=root/entry['destination'];dest.parent.mkdir(parents=True,exist_ok=True)
 if dest.exists():
  if dest.stat().st_size!=entry['bytes'] or digest(dest)!=entry['sha256']:raise ValueError('Existing file differs: '+str(dest))
  print('Verified existing: '+entry['destination'],flush=True);return
 part=dest.with_name(dest.name+'.part');url='https://modelscope.cn/models/'+entry['repo']+'/resolve/'+entry['revision']+'/'+entry['path']
 env={k:v for k,v in os.environ.items() if k.lower() not in ('http_proxy','https_proxy','all_proxy','no_proxy')};env['NO_PROXY']='*'
 import shutil
 if shutil.which('aria2c') and entry['bytes']>8*1024*1024:
  subprocess.run(['aria2c','--no-conf=true','--all-proxy=','--continue=true','--auto-file-renaming=false','--file-allocation=none','--max-connection-per-server=8','--split=8','--summary-interval=15','--console-log-level=warn','--dir='+str(dest.parent),'--out='+part.name,url],env=env,check=True)
 else:
  op=urllib.request.build_opener(urllib.request.ProxyHandler({}));offset=part.stat().st_size if part.exists() else 0
  request=urllib.request.Request(url,headers={'Range':f'bytes={offset}-'} if offset else {})
  with op.open(request,timeout=120) as r:
   append=offset>0 and r.status==206
   if append and not r.headers.get('Content-Range','').startswith(f'bytes {offset}-'):raise ValueError('Invalid Range response')
   with part.open('ab' if append else 'wb') as f:
    while b:=r.read(1024*1024):f.write(b)
 if part.stat().st_size!=entry['bytes'] or digest(part)!=entry['sha256']:raise ValueError('Size/SHA256 mismatch: '+entry['destination'])
 part.replace(dest);print('Installed and verified: '+entry['destination'],flush=True)

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--models-dir',type=Path,required=True,help='Usually ComfyUI/models/irodori_tts');p.add_argument('--workers',type=int,default=3);p.add_argument('--variant',choices=['full','int4-weight-only','int8-weight-only','int8-dynamic','float8-weight-only','float8-dynamic'],default='full');args=p.parse_args()
 manifest=json.loads(Path(__file__).with_name('models.lock.json').read_text());root=args.models_dir.resolve()
 files=[e for e in manifest['files'] if (not e.get('variant') and (e['path']!='model.safetensors' or args.variant=='full')) or e.get('variant')==args.variant]
 with ThreadPoolExecutor(max_workers=max(1,min(args.workers,8))) as pool:list(pool.map(lambda e:download(root,e),files))
 print('ModelScope download complete: '+str(root),flush=True)
