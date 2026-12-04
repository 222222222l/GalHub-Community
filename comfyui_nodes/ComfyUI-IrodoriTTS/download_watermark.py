"""Prepare the official automatic watermark, direct download and fixed revision."""
import argparse,os
from pathlib import Path
REVISION='a1c4d021905e0dc5b24be5f68db5fc4dba410ee1'
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--cache-dir',type=Path);a=p.parse_args()
 for key in list(os.environ):
  if key.lower() in ('http_proxy','https_proxy','all_proxy','no_proxy'):os.environ.pop(key)
 os.environ['NO_PROXY']='*';os.environ.pop('HF_HUB_OFFLINE',None)
 if a.cache_dir:os.environ['HF_HUB_CACHE']=str(a.cache_dir.resolve())
 from huggingface_hub import snapshot_download
 from huggingface_hub.constants import HF_HUB_CACHE
 folder=snapshot_download('sony/silentcipher',revision=REVISION)
 # The upstream watermark backend requests the default branch, including in offline mode.
 ref=Path(HF_HUB_CACHE)/'models--sony--silentcipher'/'refs'/'main';ref.parent.mkdir(parents=True,exist_ok=True)
 if ref.exists() and ref.read_text().strip()!=REVISION:raise RuntimeError('Existing SilentCipher main cache differs; use --cache-dir to prepare an isolated cache')
 ref.write_text(REVISION)
 print('Pinned offline SilentCipher snapshot ready: '+folder)
