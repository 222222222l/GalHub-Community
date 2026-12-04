import {spawn} from 'node:child_process';
import {readFile,statfs} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {assert, id} from './util.mjs';
import {fixedMediaHome, fixedRuntime, inspectionPythons, mediaEnvironment, stopMediaProcess} from './fixed-media.mjs';

const script=fileURLToPath(new URL('../scripts/fixed-media/model_manager.py',import.meta.url));
const manifest=JSON.parse(await readFile(new URL('../scripts/fixed-media/qwen-image-2.1.json',import.meta.url),'utf8'));
const sources=['modelscope','huggingface'];
const messages={
  python_missing:'未找到可用的 Python 3。请安装 Python 3 或配置固定脚本解释器，再重试。',
  invalid_config:'请检查固定脚本环境的 local.json 配置。',
  disk_space:'可用空间不足。请释放模型缓存所在磁盘的空间，再继续准备。',
  download_failed:'下载或文件校验失败。请确认能连接所选来源，再继续准备。',
  invalid_cache:'模型缓存不可用。请检查缓存路径和写入权限。',
  offline_missing:'离线自检缺少已验证的模型文件。请准备模型。',
  venv_failed:'图像 Python 环境不可用。请检查 Python 3 及目录权限。',
  venv_missing:'尚未准备图像 Python 环境。',
  check_required:'尚未确认当前执行器能否识别计算设备。',
  runtime_missing:'未找到可用的 sd-cli。请准备运行时或配置 sdCli。',
  runtime_failed:'sd-cli 自检失败。请检查执行权限、运行库和驱动。',
  driver_missing:'未检测到可用的计算设备。请安装或更新显卡驱动后重新自检。',
  unsupported_platform:'此平台需自行安装支持 Qwen Image 2.1 的 sd-cli，并配置 sdCli。',
  busy:'另一个进程正在准备或自检模型，请待其完成后重试。',
  receipt_failed:'操作回执写入失败。请检查工作区磁盘空间和写入权限，然后重新自检。',
  internal_error:'模型管理脚本未能完成。请检查本地固定脚本配置后重试。'
};
function failure(code){return Object.assign(new Error(messages[code]||messages.internal_error),{code});}
function runProcess(command,args,{action,source,signal,onProgress,home}){
  return new Promise((done,fail)=>{
    signal.throwIfAborted();
    const env=mediaEnvironment(home);
    if(action!=='status')env.GAL_STUDIO_MANAGER_PARENT_PIPE='1';
    const child=spawn(command,[...args,script,action,'--source',source],{env,
      detached:process.platform!=='win32',windowsHide:true,stdio:[action==='status'?'ignore':'pipe','pipe','ignore']});
    child.stdin?.on('error',()=>{});
    const abort=()=>stopMediaProcess(child);
    signal.addEventListener('abort',abort,{once:true});
    let result,error;
    createInterface({input:child.stdout}).on('line',line=>{
      let event;
      try{event=JSON.parse(line);}catch{return;}
      if(event?.type==='result')result=event;
      if(event?.type==='error')error=failure(event.code);
      if(event?.type==='progress')onProgress?.(event);
    });
    child.once('error',fail);
    child.once('close',code=>{
      signal.removeEventListener('abort',abort);
      if(signal.aborted)return fail(signal.reason);
      if(!error&&!result&&[103,9009].includes(code))return fail(Object.assign(Error(),{code:'ENOENT'}));
      if(error||code!==0||!result)return fail(error||failure('internal_error'));
      done(result);
    });
  });
}

async function runManager(options){
  const configured=fixedRuntime('background',options.home);
  if(configured.error)throw failure('invalid_config');
  for(const [command,args] of inspectionPythons(options.home)){
    try{return await runProcess(command,args,options);}
    catch(error){if(error.code!=='ENOENT')throw error;}
  }
  throw failure('python_missing');
}

const bytes=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const publicFile=name=>manifest.files.some(f=>f.name===name)?name:basename(String(name||'').replaceAll('\\','/')).slice(0,160);
function snapshot(result={},error){
  const files=manifest.files.map(({name,size})=>{
    const item=result.files?.find(f=>f.name===name);
    return {name,size,verified:item?.verified===true,candidateMatchesSize:item?.verified===true||item?.candidateMatchesSize===true,partialBytes:bytes(item?.partialBytes)||0,
      location:['managed','external'].includes(item?.location)?item.location:'missing'};
  });
  const ready=result.ready===true&&result.venvReady===true&&result.runtimeReady===true&&files.every(f=>f.verified);
  return {modelId:manifest.modelId,state:ready?'available':'incomplete',inspectionUnavailable:!!error,inspectionCode:error?.code||'',ready,files,
    weightsReady:files.every(f=>f.verified),runtimeReady:result.runtimeReady===true,venvReady:result.venvReady===true,
    totalBytes:files.reduce((sum,f)=>sum+f.size,0),verifiedBytes:files.reduce((sum,f)=>sum+(f.verified?f.size:0),0),
    remainingBytes:bytes(result.remainingBytes),freeBytes:bytes(result.freeBytes),
    runtime:{ready:result.runtimeReady===true,code:result.runtime?.reason||'',reason:error?.message||messages[result.runtime?.reason]||'',
      location:['managed','external'].includes(result.runtime?.location)?result.runtime.location:null,
      devices:(result.runtime?.devices||[]).filter(name=>/^[a-z][a-z0-9:_-]{0,48}$/i.test(name)).slice(0,32)},
    venv:{ready:result.venvReady===true,code:result.venv?.reason||'',reason:messages[result.venv?.reason]||'',
      location:['managed','configured','shared'].includes(result.venv?.location)?result.venv.location:null}};
}

async function cacheFreeBytes(home){
  let config={};
  try{config=JSON.parse((await readFile(join(home,'local.json'),'utf8')).replace(/^\uFEFF/,''));}
  catch(error){if(error.code!=='ENOENT')return null;}
  if(config?.modelCache&&typeof config.modelCache!=='string')return null;
  let path=resolve(config?.modelCache||join(home,'models'));
  while(true){
    try{const volume=await statfs(path);return bytes(volume.bavail*volume.bsize);}
    catch(error){if(error.code!=='ENOENT'||dirname(path)===path)return null;path=dirname(path);}
  }
}

export async function createImageModelManager(store,getSettings,{run=runManager,home=fixedMediaHome()}={}){
  const receipt=join(store.root,'qwen-image-operation.json');
  let operation=await store.readJson(receipt,null),active=null,closed=false,probe=null,cached=null;
  if(['running','cancelling'].includes(operation?.status)){
    operation={...operation,status:'interrupted',error:'服务重启中断了操作，可继续准备或重新自检。'};
    await store.atomic(receipt,operation);
  }
  async function selectedSource(){
    const explicit=getSettings().modelDownloadSource||process.env.GAL_STUDIO_MODEL_SOURCE;
    if(sources.includes(explicit))return explicit;
    try{
      const config=JSON.parse((await readFile(join(home,'local.json'),'utf8')).replace(/^\uFEFF/,''));
      if(sources.includes(config.source))return config.source;
    }catch{}
    return 'modelscope';
  }
  async function inspect(source,refresh){
    if(!refresh&&cached&&cached.source===source&&Date.now()-cached.at<1000)return cached.value;
    if(probe?.source===source)return probe.promise;
    const marker={source};probe=marker;
    marker.promise=(async()=>{
      try{return snapshot(await run({action:'status',source,home,signal:AbortSignal.timeout(15000)}));}
      catch(error){return snapshot({freeBytes:await cacheFreeBytes(home)},failure(messages[error.code]?error.code:'internal_error'));}
    })().then(value=>{
      if(probe===marker){cached={value,source,at:Date.now()};probe=null;}
      return value;
    });
    return marker.promise;
  }
  async function describe(canManage,refresh=false){
    const source=active?operation.source:await selectedSource();
    const model=await inspect(source,refresh);
    return {...model,source,canManage,operation:operation?{...operation}:null};
  }
  async function execute(job){
    const entry=job.entry;
    let final={status:'completed'};
    try{
      const result=await run({action:entry.action,source:entry.source,home,signal:job.controller.signal,onProgress:event=>{
        entry.stage=String(event.stage||'').slice(0,60);entry.file=publicFile(event.file);
        entry.completedBytes=bytes(event.completedBytes);entry.totalBytes=bytes(event.totalBytes);
      }});
      job.controller.signal.throwIfAborted();
      const model=snapshot(result);
      cached={value:model,source:entry.source,at:Date.now()};probe=null;
      if(!model.weightsReady)throw failure('offline_missing');
      if(!model.venvReady)throw failure(result.venv?.reason==='venv_missing'?'venv_missing':'venv_failed');
      if(!model.ready)throw failure(result.runtime?.reason||'runtime_failed');
    }catch(error){
      if(job.controller.signal.aborted)final={status:closed?'interrupted':'cancelled'};
      else{const code=messages[error.code]?error.code:'internal_error';final={status:'failed',code,error:messages[code]};}
    }finally{
      await store.lock('image-model',async()=>{
        if(job.controller.signal.aborted)final={status:closed?'interrupted':'cancelled'};
        const completed={...entry,...final,finishedAt:new Date().toISOString()};
        try{await store.atomic(receipt,completed);}
        catch{Object.assign(completed,{status:'failed',code:'receipt_failed',error:messages.receipt_failed});}
        operation=completed;active=null;
      });
    }
  }
  async function change(action,body){
    assert(body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).every(k=>action==='install'&&k==='source'),'模型准备请求字段无效');
    if(Object.hasOwn(body,'source'))assert(sources.includes(body.source),'模型下载源无效');
    const source=body.source||await selectedSource();
    await store.lock('image-model',async()=>{
      assert(!closed,'模型管理器已关闭',503);
      if(action==='cancel'){
        assert(active&&['running','cancelling'].includes(operation.status),'当前没有可取消的操作',409);
        operation.status='cancelling';
        await store.atomic(receipt,operation);
        active.controller.abort();return;
      }
      assert(['install','check'].includes(action),'模型操作无效');
      assert(!active,'模型正在准备或自检',409);
      const entry={id:id(),action,source,status:'running',stage:'starting',file:'',completedBytes:null,totalBytes:null,
        startedAt:new Date().toISOString(),error:'',code:''};
      await store.atomic(receipt,entry);
      operation=entry;
      active={entry,controller:new AbortController()};
      cached=null;probe=null;
      active.promise=execute(active);
    });
    return describe(true);
  }
  async function stop(){closed=true;active?.controller.abort();await active?.promise;}
  async function fullCheck(){
    while(!closed){
      const running=active;
      if(running){
        await running.promise;
        if(running.entry.action==='check')break;
      }else{
        try{await change('check',{});}
        catch(error){if(error.status===409)continue;throw error;}
        await active?.promise;
        break;
      }
    }
    return describe(false);
  }
  return {describe,change,fullCheck,stop};
}
