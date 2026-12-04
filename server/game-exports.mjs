import {gameplayPlayerSources} from './gameplay-players.mjs';
import {resolveGameplay} from './gameplay-modules.mjs';
import {playbackStory} from './playback.mjs';
import {Worker} from 'node:worker_threads';
import {mkdir,readdir,rename,rm,stat,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {assert,hash} from './util.mjs';
import {getSession} from './engine.mjs';
import {validateExportOptions,NATIVE_EXPORT_VERSION} from './game-export-options.mjs';
import {exportImageCapabilities} from './export-images.mjs';
import {exportAudioCapabilities} from './export-audio.mjs';
import {frozenEpisode} from './episodes.mjs';

// HTTP and assistant share immutable snapshots, progress and durable receipts.
export function createGameExports(store,{outputDir=join(store.root,'exports'),workerUrl=new URL('./game-export-worker.mjs',import.meta.url)}={}){
  outputDir=resolve(outputDir);
  const root=join(store.root,'game-exports'),tasks=new Map(),snapshots=new Map();let initialized,worker,workingId,stopped=false;
  const active=t=>['queued','running'].includes(t.status),record=t=>store.atomic(join(root,t.id+'.json'),t);
  const path=t=>join(outputDir,t.filename),part=t=>path(t)+'.part';
  const view=t=>{const {owner,key,...rest}=t;return structuredClone({...rest,...(t.status==='ready'?{outputPath:path(t),downloadUrl:'/api/projects/'+t.projectId+'/game-export-download?id='+t.id}:{})});};
  async function init(){
    await mkdir(root,{recursive:true});await mkdir(outputDir,{recursive:true});
    for(const name of await readdir(root))if(/^[a-f0-9]{32}\.json$/.test(name)){
      const t=await store.readJson(join(root,name));assert(name===t.id+'.json'&&/^game-[^<>:"/\\|?*\x00-\x1f]+\.html$/.test(t.filename),'导出记录无效');
      if(active(t)){t.status='failed';t.error='服务已重启，导出中断；请重新导出';await rm(part(t),{force:true});await record(t);}
      if(t.status==='ready'&&(await stat(path(t)).catch(()=>null))?.size!==t.bytes){t.status='failed';t.error='导出文件缺失或大小已改变，请重新导出';await record(t);}
      tasks.set(t.id,t);
    }
  }
  const locked=work=>store.lock('game-exports',async()=>{initialized??=init();await initialized;return work();});
  const owned=(id,projectId,owner)=>{const t=tasks.get(id);assert(t&&t.projectId===projectId&&t.owner===owner,'导出任务不存在或不属于当前项目/用户',404);return t;};
  async function finish(t,status,error){
    if(worker&&workingId===t.id){
      const old=worker;worker=null;workingId=null;
      if(status==='cancelled'||status==='failed'){old.postMessage({cancel:true});let timer;await Promise.race([new Promise(r=>old.once('exit',r)),new Promise(r=>{timer=setTimeout(r,1000);timer.unref();})]);clearTimeout(timer);}
      await old.terminate();
    }
    snapshots.delete(t.id);Object.assign(t,{status,error,updatedAt:new Date().toISOString()});
    if(status!=='ready')await rm(part(t),{force:true});await record(t);
  }
  async function pump(){
    if(stopped||worker)return;const t=[...tasks.values()].find(activeTask=>activeTask.status==='queued');if(!t)return;
    t.status='running';t.phase='prepare';await record(t);
    try{
      const {project:snapshot,gameplayDefinitions,gameplayPlayers}=snapshots.get(t.id),frozen=t.episodeId?frozenEpisode(snapshot,t.episodeId,t.versionId):null;
      const w=new Worker(workerUrl,{workerData:{gameplayPlayers,gameplayDefinitions,project:frozen?.project||snapshot,episode:frozen?.episode,frozenFonts:frozen?.fonts,sessionId:t.sessionId,options:t.options,dataDir:store.root,output:part(t)}});worker=w;workingId=t.id;snapshots.delete(t.id);
      const handle=fn=>void locked(async()=>{if(worker!==w||!active(t))return;try{await fn();}catch(e){await finish(t,'failed',e.message);}await pump();}).catch(()=>{void w.terminate();});
      w.on('message',m=>handle(async()=>{
        if(m.phase==='failed')return finish(t,'failed',m.error);
        if(m.phase==='complete'){
          await rename(part(t),path(t));Object.assign(t,{bytes:m.bytes,sha256:m.sha256,report:m.report,phase:'complete'});return finish(t,'ready');
        }
        Object.assign(t,m,{updatedAt:new Date().toISOString()});await record(t);
      }));
      w.on('error',e=>handle(()=>finish(t,'failed',e.message)));w.on('exit',()=>handle(()=>finish(t,'failed','导出进程提前退出，请重试')));
    }catch(e){await finish(t,'failed',e.message);await pump();}
  }
  async function intact(t){
    if(t.status==='ready'&&(await stat(path(t)).catch(()=>null))?.size!==t.bytes)await finish(t,'failed','导出文件缺失或大小已改变，请重新导出');return t;
  }
  return {
    capabilities:async()=>({outputDir,webp:(await exportImageCapabilities()).webp,mp3:(await exportAudioCapabilities()).mp3,resourceLimit:200*1024*1024,exportVersion:NATIVE_EXPORT_VERSION}),
    start:(project,owner,{revision,sessionId,options,episodeId,versionId}={})=>locked(async()=>{
      assert(!stopped,'导出服务已停止',503);assert(owner,'缺少导出用户身份',403);assert(Number.isInteger(revision)&&revision===project.revision,'项目已更新，请保存或刷新后重新导出',409);
      const frozen=episodeId?frozenEpisode(project,episodeId,versionId):null,source=frozen?.project||project;
      const session=getSession(source,frozen?source.sessions[0].id:sessionId||source.sessions.find(s=>!s.archivedAt)?.id);assert(!session.archivedAt,'不能导出已归档世界线');options=validateExportOptions(options);
      if(['background','portrait'].some(k=>options[k==='portrait'?'portraits':'backgrounds']&&options[k].format==='webp'))assert((await exportImageCapabilities()).webp,'当前环境没有可用的 WebP 编码器，请选择原画质，或配置本地 Python/Pillow');
      if(['voiceAudio','bgmAudio'].some(k=>options[k==='voiceAudio'?'voices':'bgm']&&options[k].format==='mp3'))assert((await exportAudioCapabilities()).mp3,'当前环境没有可用的 MP3 编码器，请保留原音频，或配置本地 FFmpeg/libmp3lame');
      let gameplayDefinitions;
      if(source.mechanics?.enabled!==false && source.mechanics?.modules?.length){
        const reachable=new Set(playbackStory(source,session.id).sessions.map(s=>s.id));
        gameplayDefinitions=resolveGameplay(source.mechanics.modules.filter(m=>reachable.has(m.sessionId)),(store.plugins?.gameplayCapabilities?.() ?? store.plugins?.readyCapabilities()), store.plugins);
      }
      const gameplayPlayers=gameplayPlayerSources(gameplayDefinitions,store.plugins);
      const key=hash([NATIVE_EXPORT_VERSION,project.id,frozen?.episode.contentHash||project.revision,versionId||null,session.id,options,...(gameplayDefinitions?[gameplayDefinitions,gameplayPlayers]:[])]);
      for(const t of tasks.values())if(t.owner===owner&&t.key===key&&(await intact(t),active(t)||t.status==='ready'))return {task:view(t),reused:true};
      const running=[...tasks.values()].filter(active);assert(running.length<4&&running.filter(t=>t.owner===owner).length<2,'导出任务过多，请等待或取消后重试',429);
      const now=new Date().toISOString(),id=randomBytes(16).toString('hex'),title=project.title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,40).replace(/[ .]+$/,'')||'novel';
      const t={id,projectId:project.id,owner,key,exportVersion:NATIVE_EXPORT_VERSION,revision:project.revision,...(frozen?{episodeId,versionId,contentHash:frozen.episode.contentHash}:{}),sessionId:session.id,sessionName:session.name,options,status:'queued',phase:'queued',createdAt:now,updatedAt:now,filename:'game-'+title+'-r'+project.revision+'-'+id.slice(0,12)+'.html'};
      await record(t);tasks.set(id,t);snapshots.set(id,{project:structuredClone(project),gameplayDefinitions,gameplayPlayers});const result={task:view(t),reused:false};await pump();return result;
    }),
    get:(id,projectId,owner)=>locked(async()=>view(await intact(owned(id,projectId,owner)))),
    list:(projectId,owner)=>locked(async()=>({items:await Promise.all([...tasks.values()].filter(t=>t.projectId===projectId&&t.owner===owner).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,20).map(async t=>view(await intact(t))))})),
    cancel:(id,projectId,owner)=>locked(async()=>{const t=owned(id,projectId,owner);if(active(t)){await finish(t,'cancelled','用户已取消导出');await pump();}return view(t);}),
    download:(id,projectId,owner)=>locked(async()=>{
      const t=await intact(owned(id,projectId,owner));assert(t.status==='ready',t.error||'导出尚未完成',409);
      const bytes=await readFile(path(t));if(hash(bytes)!==t.sha256){await finish(t,'failed','导出文件校验失败，请重新导出');assert(false,t.error,409);}return {task:view(t),bytes};
    }),
    stop:()=>{stopped=true;return initialized?locked(async()=>{for(const t of tasks.values())if(active(t))await finish(t,'failed','服务已停止，导出中断；请重新导出');}):Promise.resolve();}
  };
}
