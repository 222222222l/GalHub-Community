import {createReadStream,createWriteStream} from 'node:fs';
import {mkdir,rename,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {resolve,join} from 'node:path';
import {spawn} from 'node:child_process';

// Official Comfy-Org repack; pin both the revision and Hugging Face LFS hashes.
const revision='75aad8836271cb5a5123fb58304fae5d3bb4b0f9';
const files=[
  ['checkpoints/stable_audio_3_small_sfx.safetensors',2270384940,'ed9cf1b6172f1a8c2921a9560c21109ff3239524563ced9dce6dcdef41e2f515'],
  ['text_encoders/t5gemma_b_b_ul2.safetensors',1187264003,'1e1eba25be8872edb0d3c6335c6658fd6388e7b14b60da6e454e404cfcd8150e'],
];
if(process.argv.includes('--medium'))files.push(['checkpoints/stable_audio_3_medium.safetensors',9222116660,'48d9c65e290e7bcd5194e0633bfc2424a59ee9683f5c2d58762d997b7d8ce0b5']);
if(!process.argv[2])throw Error('Usage: node scripts/install-sfx-models.mjs <ComfyUI-directory> [--medium] [--modelscope] [--aria2 | --verify-only]');
// Explicit direct downloads: do not inherit proxy variables or aria2 user config.
const directEnv={...process.env};for(const name of Object.keys(directEnv))if(/^(https?|all|no)_proxy$/i.test(name))delete directEnv[name];
directEnv.NO_PROXY='*';
const root=resolve(process.argv[2],'models');
console.log('Stable Audio 3 Small SFX — Powered by Stability AI');
console.log('License: https://stability.ai/license ; destination: '+root);
async function digest(path){const h=createHash('sha256');for await(const chunk of createReadStream(path))h.update(chunk);return h.digest('hex');}
for(const [file,size,sha] of files){
  const path=join(root,file),partial=path+'.part';
  const existing=await stat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(existing){if(existing.size!==size||await digest(path)!==sha)throw Error('Existing file differs; refusing to overwrite '+path);console.log('Verified existing: '+file);continue;}
  await mkdir(resolve(path,'..'),{recursive:true});
  const offset=(await stat(partial).catch(e=>{if(e.code!=='ENOENT')throw e;}))?.size||0;
  const control=await stat(partial+'.aria2').catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!control&&offset===size&&await digest(partial)===sha){await rename(partial,path);console.log('Installed verified download: '+file);continue;}
  if(process.argv.includes('--verify-only'))throw Error('Download is incomplete: '+file);
  const url=process.argv.includes('--modelscope')
    ? 'https://modelscope.cn/models/Comfy-Org/stable-audio-3/resolve/433aeb91732c448e30a8d28facf607cd6f2ec113/'+file
    : 'https://huggingface.co/Comfy-Org/stable-audio-3/resolve/'+revision+'/'+file;
  if(process.argv.includes('--aria2')){
    await new Promise((ok,fail)=>{
      const child=spawn('aria2c',['--no-conf=true','--all-proxy=','--continue=true','--auto-file-renaming=false','--allow-overwrite=false','--file-allocation=none','--max-connection-per-server=16','--split=16','--min-split-size=4M','--summary-interval=10','--console-log-level=warn','--dir='+resolve(path,'..'),'--out='+file.split('/').at(-1)+'.part',url],{stdio:'inherit',env:directEnv});
      child.once('error',fail);child.once('exit',code=>code===0?ok():fail(Error('aria2 download failed: '+code)));
    });
    if((await stat(partial)).size!==size||await digest(partial)!==sha)throw Error('Size/SHA256 mismatch: '+file);
    await rename(partial,path);console.log('Installed and SHA256 verified: '+file);continue;
  }
  if(control)throw Error('This partial download uses aria2; rerun with --aria2 to resume it safely.');
  const response=await fetch(url,{headers:offset?{Range:'bytes='+offset+'-'}:{},signal:AbortSignal.timeout(1800000)});
  if(!response.ok)throw Error('Download HTTP '+response.status+' for '+file);
  const resume=offset>0&&response.status===206;
  if(resume&&!response.headers.get('content-range')?.startsWith('bytes '+offset+'-'))throw Error('Invalid download range');
  let bytes=resume?offset:0,last=0;
  const progress=new Transform({transform(chunk,encoding,done){bytes+=chunk.length;if(bytes>size)return done(Error('Download exceeds expected size'));if(Date.now()-last>5000){console.log(file+': '+(bytes/size*100).toFixed(1)+'%');last=Date.now();}done(null,chunk);}});
  await pipeline(Readable.fromWeb(response.body),progress,createWriteStream(partial,{flags:resume?'a':'w'}));
  if(bytes!==size||await digest(partial)!==sha)throw Error('Size/SHA256 mismatch: '+file);
  await rename(partial,path);
  console.log('Installed and SHA256 verified: '+file);
}
console.log('Complete. Refresh ComfyUI model lists; no restart or Python dependency changes required.');
