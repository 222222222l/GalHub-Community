import {Worker} from 'node:worker_threads';
import {mkdir,readdir,rename,rm,stat,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {assert,hash} from './util.mjs';
import {WEBGAL_VERSION} from '../web/webgal-schema.mjs';

// Separate from generation jobs: builds never call a provider or mutate a story.
// All transitions are serialized and durable before they are exposed to callers.
export function createWebgalBuilds(store,{workerUrl=new URL('./webgal-build-worker.mjs',import.meta.url)}={}){
  const root=join(store.root,'webgal-builds'),tasks=new Map(),pending=new Map();
  let initialized,worker,workingId,stopped=false;
  const cleanup=setInterval(()=>{if(initialized&&!stopped)void locked(()=>prune()).catch(()=>{});},60000);cleanup.unref();
  const active=t=>['queued','running'].includes(t.status);
  const file=(id,ext)=>join(root,id+'.'+ext);
  const write=t=>store.atomic(file(t.id,'json'),t);
  const removeOutput=async id=>{await rm(file(id,'zip.part'),{force:true});await rm(file(id,'zip'),{force:true});};
  const view=t=>{const {owner,key,...publicTask}=t;return structuredClone(publicTask);};
  async function init(){
    await mkdir(root,{recursive:true});
    for(const name of await readdir(root))if(/^[a-f0-9]{32}\.json$/.test(name)){
      const t=await store.readJson(join(root,name));assert(name===t.id+'.json','发布记录 ID 无效');
      if(active(t)){t.status='failed';t.error='服务已重启，构建中断；请重新发布';t.updatedAt=new Date().toISOString();await write(t);}
      if(t.status==='ready'){
        const artifact=await stat(file(t.id,'zip')).catch(()=>null);
        if(!artifact||artifact.size!==t.bytes){t.status='failed';t.error='发布产物缺失或大小不符，请重新发布';await write(t);}
      }
      if(t.status!=='ready')await removeOutput(t.id);tasks.set(t.id,t);
    }
  }
  async function locked(work){return store.lock('webgal-builds',async()=>{initialized??=init();await initialized;await prune();return work();});}
  function owned(id,projectId,owner){const t=tasks.get(id);assert(t&&t.projectId===projectId&&t.owner===owner,'发布任务不存在或不属于当前项目/用户',404);return t;}
  async function prune(reserve=false){
    const terminal=[...tasks.values()].filter(t=>!active(t)).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
    for(const t of terminal)if(Date.now()-Date.parse(t.createdAt)>86400000||(reserve&&tasks.size>=12)){await removeOutput(t.id);await rm(file(t.id,'json'),{force:true});tasks.delete(t.id);}
  }
  async function finish(t,status,error){
    t.status=status;t.error=error;t.updatedAt=new Date().toISOString();
    if(worker&&workingId===t.id){const old=worker;worker=null;workingId=null;await old.terminate();}
    pending.delete(t.id);if(status!=='ready')await removeOutput(t.id);await write(t);
  }
  async function pump(){
    if(stopped||worker)return;
    const t=[...tasks.values()].find(t=>t.status==='queued');if(!t)return;
    t.status='running';t.phase='compile';t.updatedAt=new Date().toISOString();await write(t);
    try{
      const w=new Worker(workerUrl,{workerData:{project:pending.get(t.id),output:file(t.id,'zip.part')}});worker=w;workingId=t.id;pending.delete(t.id);
      const handle=fn=>void locked(async()=>{if(worker!==w||!active(t))return;try{await fn();}catch(e){await finish(t,'failed',e.message);}await pump();}).catch(()=>{void w.terminate();});
      w.on('message',message=>handle(async()=>{
        if(message.phase==='complete'){
          await rename(file(t.id,'zip.part'),file(t.id,'zip'));
          Object.assign(t,{manifest:message.manifest,bytes:message.bytes,sha256:message.sha256,phase:'complete'});
          // Commit ready only after the artifact exists. Download never rebuilds.
          await finish(t,'ready',undefined);
        }else if(message.phase==='failed')await finish(t,'failed',message.error);
        else{t.phase=message.phase;t.updatedAt=new Date().toISOString();await write(t);}
      }));
      w.on('error',error=>handle(()=>finish(t,'failed',error.message)));
      w.on('exit',()=>handle(()=>finish(t,'failed','构建进程提前退出，请重试')));
    }catch(e){await finish(t,'failed',e.message);await pump();}
  }
  return {
    start:(project,owner)=>locked(async()=>{
      assert(!stopped,'发布服务已停止',503);assert(project.webgal,'项目尚无 WebGAL 源文件',409);await prune(true);
      const sourceHash=hash(project.webgal),key=hash([project.id,project.revision,sourceHash,project.title,WEBGAL_VERSION]);
      const duplicate=[...tasks.values()].find(t=>t.owner===owner&&t.key===key&&(active(t)||t.status==='ready'));
      if(duplicate)return {task:view(duplicate),reused:true};
      const running=[...tasks.values()].filter(active);assert(running.length<4&&running.filter(t=>t.owner===owner).length<2,'发布任务过多，请等待完成或取消后重试',429);
      const now=new Date().toISOString(),t={id:randomBytes(16).toString('hex'),projectId:project.id,owner,key,revision:project.revision,sourceHash,target:'webgal',runtimeVersion:WEBGAL_VERSION,status:'queued',phase:'queued',createdAt:now,updatedAt:now};
      await write(t);tasks.set(t.id,t);pending.set(t.id,structuredClone({id:project.id,title:project.title,revision:project.revision,webgal:project.webgal}));
      const result={task:view(t),reused:false};await pump();return result;
    }),
    list:(projectId,owner)=>locked(()=>({items:[...tasks.values()].filter(t=>t.projectId===projectId&&t.owner===owner).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(view)})),
    get:(id,projectId,owner)=>locked(()=>view(owned(id,projectId,owner))),
    cancel:(id,projectId,owner)=>locked(async()=>{const t=owned(id,projectId,owner);if(active(t)){await finish(t,'cancelled','用户已取消');await pump();}return view(t);}),
    download:(id,projectId,owner)=>locked(async()=>{
      const t=owned(id,projectId,owner);assert(t.status==='ready','发布任务尚未完成或已取消',409);
      try{const bytes=await readFile(file(t.id,'zip'));assert(hash(bytes)===t.sha256,'校验失败');return {task:view(t),bytes};}
      catch{await finish(t,'failed','发布产物缺失或校验失败，请重新构建');assert(false,t.error,409);}
    }),
    stop:()=>{stopped=true;clearInterval(cleanup);return initialized?locked(async()=>{for(const t of tasks.values())if(active(t))await finish(t,'failed','服务已停止，构建中断；请重新发布');}):Promise.resolve();}
  };
}
