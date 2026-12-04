import {randomBytes} from 'node:crypto';
import {hash,assert} from './util.mjs';
import {saveWebgalScript} from './engine.mjs';
import {inspectWebgal,renameWebgalScene,renameWebgalResource} from './webgal-script.mjs';
import {createWebgalPreviews,compileWebgal,webgalCapabilities} from './webgal-runtime.mjs';
import {webgalZip} from './webgal-export.mjs';
import {WEBGAL_COMMANDS} from '../web/webgal-schema.mjs';
import {createWebgalBuilds} from './webgal-builds.mjs';

export function createWebgalApi(store,builds=createWebgalBuilds(store)){
  const drafts=new Map(),previews=createWebgalPreviews();
  function prune(){for(const [id,d] of drafts)if(d.expires<Date.now())drafts.delete(id);}
  const timer=setInterval(prune,60000);timer.unref();
  function draftFor(id,projectId,owner){prune();const d=drafts.get(id);assert(d&&d.projectId===projectId&&d.owner===owner,'草稿不存在、已过期或不属于当前项目/会话',404);return d;}
  return {stop:()=>{clearInterval(timer);drafts.clear();previews.stop();void builds.stop().catch(()=>{});},async handle({path,method,url,req,res,user,body,send}){
    if(path==='/api/webgal/capabilities'&&method==='GET'){send(res,{...await webgalCapabilities(),commands:WEBGAL_COMMANDS});return true;}
    const match=path.match(/^\/api\/projects\/([a-zA-Z0-9_-]+)\/webgal(?:-(inspect|apply|preview|close|export|source|history|restore|build|build-cancel|build-download))?$/);if(!match)return false;
    const [,projectId,action='read']=match,owner=user.tokenId;
    const project=await store.get('projects',projectId),baseHash=project.webgal?hash(project.webgal):null;
    const checkRevision=revision=>assert(Number.isInteger(revision)&&revision===project.revision,'项目已更新；请重新检查，草稿不会覆盖工程',409);
    if(action==='build'&&method==='POST'){const input=await body(req,4096);checkRevision(input.revision);assert(input.baseHash===baseHash,'源文件已更新，请重新检查',409);send(res,await builds.start(project,owner));return true;}
    if(action==='build'&&method==='GET'){const id=url.searchParams.get('id');send(res,id?await builds.get(id,projectId,owner):await builds.list(projectId,owner));return true;}
    if(action==='build-cancel'&&method==='POST'){const input=await body(req,4096);send(res,await builds.cancel(input.id,projectId,owner));return true;}
    if(action==='build-download'&&method==='GET'){
      const {task,bytes}=await builds.download(url.searchParams.get('id'),projectId,owner);
      res.writeHead(200,{'Content-Type':'application/zip','Content-Length':bytes.length,'Cache-Control':'no-store','Content-Disposition':'attachment; filename="webgal-'+project.id+'-r'+task.revision+'.zip"','X-Studio-Revision':String(task.revision),'X-Studio-Manifest':task.manifest.manifestHash});res.end(bytes);return true;
    }
    if(action==='read'&&method==='GET'){send(res,{projectId,revision:project.revision,baseHash,...(project.webgal?inspectWebgal(project.webgal,project.webgal):{document:null,diagnostics:[],commands:[]})});return true;}
    if(action==='history'&&method==='GET'){send(res,{revision:project.revision,baseHash,items:(project.projectEvents||[]).filter(e=>e.type==='webgal.saved').map(e=>({id:e.id,at:e.at,hash:e.data.hash,files:e.data.document.files.length})).reverse()});return true;}
    if(action==='inspect'&&method==='POST'){
      const input=await body(req,60*1024*1024);checkRevision(input.revision);assert(input.baseHash===baseHash,'源文件已被其他编辑更新；请比较当前版本',409);
      assert(!(input.renameScene&&input.renameResource),'一次只能执行一种重命名');
      const renamed=input.renameScene?renameWebgalScene(input.document,input.renameScene.from,input.renameScene.to):input.renameResource?renameWebgalResource(input.document,input.renameResource.from,input.renameResource.to):null;
      const report=inspectWebgal(renamed?.document||input.document,project.webgal);if(renamed)report.renamedReferences=renamed.references;prune();
      // One outstanding proposal per owner/project bounds memory; source remains in the client recovery store.
      for(const [id,d] of drafts)if(d.owner===owner&&d.projectId===projectId)drafts.delete(id);
      assert(drafts.size<32,'待应用草稿过多，请稍后重试',429);
      const draftId=randomBytes(24).toString('hex');drafts.set(draftId,{projectId,owner,revision:input.revision,baseHash,report,expires:Date.now()+30*60*1000});
      send(res,{...report,draftId,revision:project.revision,baseHash,changes:{before:baseHash,after:report.hash,added:report.document.files.filter(f=>!project.webgal?.files.some(o=>o.path===f.path)).map(f=>f.path),changed:report.document.files.filter(f=>project.webgal?.files.some(o=>o.path===f.path&&o.text!==f.text)).map(f=>f.path),removed:(project.webgal?.files||[]).filter(f=>!report.document.files.some(o=>o.path===f.path)).map(f=>f.path)}});return true;
    }
    if(action==='apply'&&method==='POST'){
      const input=await body(req,4096),draft=draftFor(input.draftId,projectId,owner);checkRevision(draft.revision);
      const result=await saveWebgalScript(store,projectId,{revision:draft.revision,baseHash:draft.baseHash,document:draft.report.document});drafts.delete(input.draftId);send(res,result);return true;
    }
    if(action==='restore'&&method==='POST'){const input=await body(req,4096);send(res,await saveWebgalScript(store,projectId,input));return true;}
    if(action==='preview'&&method==='POST'){
      const input=await body(req,4096);checkRevision(input.revision);const draft=input.draftId?draftFor(input.draftId,projectId,owner):null;
      if(draft)checkRevision(draft.revision);
      send(res,await previews.create(project,{document:draft?.report.document||project.webgal,entry:input.entry,fromLine:input.fromLine},owner,'http://'+req.headers.host));return true;
    }
    if(action==='close'&&method==='POST'){const input=await body(req,4096);previews.close(input.id,owner);send(res,{ok:true});return true;}
    if(action==='source'&&method==='GET'){assert(project.webgal,'项目尚无 WebGAL 源文件',404);send(res,{format:'studio-webgal-source',version:1,document:project.webgal});return true;}
    if(action==='export'&&method==='GET'){
      checkRevision(Number(url.searchParams.get('revision')));const build=await compileWebgal(project);if(url.searchParams.get('metadata')==='1'){send(res,build.manifest);return true;}const bytes=webgalZip(build.files);
      res.writeHead(200,{'Content-Type':'application/zip','Content-Length':bytes.length,'Cache-Control':'no-store','Content-Disposition':'attachment; filename="webgal-'+project.id+'.zip"','X-Studio-Revision':String(project.revision),'X-Studio-Manifest':build.manifest.manifestHash});res.end(bytes);return true;
    }
    assert(false,'不支持的 WebGAL 操作',405);
  }};
}
