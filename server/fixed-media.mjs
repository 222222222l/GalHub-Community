import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

export const FIXED = Object.freeze({voice:'local-irodori-anime-voice',background:'local-qwen-image21',cg:'local-qwen-image21',
  portrait:'local-qwen-image21',sfx:'local-stable-audio3-sfx',bgm:'local-yue2-instrumental'});
export const installHint='请按 docs/IMMERSIVE-MODE.md 配置本地生成虚拟环境，然后重试素材';
const root=fileURLToPath(new URL('../',import.meta.url));
const runner=resolve(root,'scripts/fixed-media/worker.py');

export function fixedMediaHome(){
  return resolve(process.env.GAL_STUDIO_MEDIA_HOME||join(root,'.runtime/fixed-media'));
}

export function fixedRuntime(kind,home=fixedMediaHome()){
  const file=join(home,'local.json');
  const invalid={installed:false,error:'请检查固定脚本环境的 local.json 配置'};
  let config;
  try{config=existsSync(file)?JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,'')):{};}
  catch{return invalid;}
  if(!config||typeof config!=='object'||Array.isArray(config)||
    (config.interpreters!==undefined&&(!config.interpreters||typeof config.interpreters!=='object'||Array.isArray(config.interpreters))))return invalid;
  const bin=process.platform==='win32'?'Scripts/python.exe':'bin/python';
  const candidates=[resolve(home,'venv',bin),resolve(root,'.venv',bin)];
  if(['background','portrait','cg'].includes(kind))candidates.unshift(resolve(home,'qwen-image-venv',bin));
  if(process.env.VIRTUAL_ENV)candidates.push(resolve(process.env.VIRTUAL_ENV,bin));
  const selected=config.interpreters?.[kind]||(['cg','portrait'].includes(kind)&&config.interpreters?.background)||process.env.GAL_STUDIO_MEDIA_PYTHON||config.python||
    candidates.find(existsSync)||candidates[0];
  if(typeof selected!=='string')return invalid;
  const python=resolve(home,selected);
  return {python,installed:existsSync(python)};
}

// A scanner can read a manifest even when the selected generation interpreter is absent.
export function inspectionPythons(home=fixedMediaHome()){
  const image=fixedRuntime('background',home);
  const commands=[];
  if(process.env.GAL_STUDIO_PYTHON)commands.push([process.env.GAL_STUDIO_PYTHON,[]]);
  if(image.installed)commands.push([image.python,[]]);
  return commands.concat(process.platform==='win32'?[['py',['-3']],['python',[]]]:[['python3',[]],['python',[]]]);
}

export function stopMediaProcess(child){
  if(!child.pid)return;
  if(process.platform==='win32')spawn('taskkill.exe',['/pid',String(child.pid),'/t','/f'],{windowsHide:true,stdio:'ignore'}).on('error',()=>child.kill());
  else try{process.kill(-child.pid,'SIGKILL');}catch{}
}

export function mediaEnvironment(home=fixedMediaHome()){
  const env={...process.env,GAL_STUDIO_MEDIA_HOME:home,PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'};
  // The release launcher's PYTHONHOME overrides pyvenv.cfg and external interpreters.
  delete env.PYTHONHOME;
  return env;
}

export async function renderFixed(kind,params,assets,signal,downloadSource,onDownload){
  const {python,installed}=fixedRuntime(kind);
  if(!installed)throw Error(installHint);
  const assetPath=name=>{
    if(!/^[a-f0-9]{64}\.(png|jpe?g|webp|wav|mp3|flac|m4a|ogg)$/i.test(name))throw Error('参考素材文件名无效');
    return join(assets,name);
  };
  const spec={...params,references:(params.references||[]).map(assetPath),reference:params.reference?assetPath(params.reference):null};
  const image=['background','cg','portrait'].includes(kind),ext=image?'.png':'.wav';
  const tmp=await mkdtemp(join(tmpdir(),'gal-media-')),output=join(tmp,'output'+ext);
  try{
    await new Promise((done,fail)=>{
      signal.throwIfAborted();
      const child=spawn(python,[runner,kind,output],{windowsHide:true,detached:process.platform!=='win32',stdio:['pipe','pipe','pipe'],
        env:{...mediaEnvironment(),...(downloadSource?{GAL_STUDIO_MODEL_SOURCE:downloadSource}:{})}});
      let tail='';
      createInterface({input:child.stdout}).on('line',line=>{
        if(line.startsWith('GAL_DOWNLOAD '))onDownload?.(line.slice(13,173));
        else if(line==='GAL_INFERENCE')onDownload?.('');
      });
      child.stderr.setEncoding('utf8');child.stderr.on('data',s=>{tail=(tail+s).slice(-3000);});
      const stop=()=>stopMediaProcess(child);
      signal.addEventListener('abort',stop,{once:true});
      child.once('error',fail);
      child.once('close',code=>{
        signal.removeEventListener('abort',stop);
        if(signal.aborted)return fail(signal.reason);
        if(code!==0)return fail(Error('本地生成失败：'+(tail.trim().split(/\r?\n/).at(-1)||'进程退出 '+code).slice(-550)));
        done();
      });
      child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(spec));
    });
    const bytes=await readFile(output);
    if(image?!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):bytes.length<=44||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE')throw Error('固定脚本返回的媒体无效');
    return {bytes,ext,mime:image?'image/png':'audio/wav'};
  }finally{await rm(tmp,{recursive:true,force:true});}
}
