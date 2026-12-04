import {createHash} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {communityEndpoint} from './community.mjs';
import {assert,AppError} from './util.mjs';

export const pilotApi='https://galhub-catalog-601687902275.us-central1.run.app';
const sha=value=>createHash('sha256').update(value).digest('hex');
const maxBytes=40*1024*1024;
const chunkSize=4*1024*1024;

export async function uploadGame(session,bytes,fetcher=fetch) {
  const url=new URL(session);
  assert(url.origin==='https://storage.googleapis.com' && url.pathname.startsWith('/upload/storage/v1/') && !url.username && !url.password,'云端返回无效上传地址',502);
  let offset=0,query=true,failures=0;
  while(failures<4) {
    const end=Math.min(offset+chunkSize,bytes.length);
    const part=query?Buffer.alloc(0):bytes.subarray(offset,end);
    const range=query?'bytes */'+bytes.length:'bytes '+offset+'-'+(end-1)+'/'+bytes.length;
    let res;
    try {
      res=await fetcher(url,{method:'PUT',redirect:'manual',signal:AbortSignal.timeout(90000),headers:{'Content-Type':'text/html','Content-Range':range,'Content-Length':String(part.length)},body:part});
    }catch {query=true;failures++;continue;}
    if(res.ok)return;
    if(res.status===404 || res.status===410)throw new AppError('上传会话已过期',410);
    if(res.status===308) {
      const rangeHeader=res.headers.get('range');
      const next=rangeHeader?Number(/^bytes=0-(\d+)$/.exec(rangeHeader)?.[1])+1:0;
      assert(Number.isSafeInteger(next)&&next>=0&&next<bytes.length,'云端返回无效上传进度',502);
      if(!query && next<=offset)failures++;else if(next>offset)failures=0;
      offset=next;query=false;continue;
    }
    if(res.status>=500||res.status===429){query=true;failures++;continue;}
    throw new AppError('上传未完成（HTTP '+res.status+'）',502);
  }
  throw new AppError('上传中断，可使用相同邀请码重试并续传',503);
}

export function createCommunityPublisher({store,authDir,gameExports,apiUrl,fetcher=fetch}) {
  const base=communityEndpoint(apiUrl);
  async function remote(path,invite,options) {
    let response;
    try {
      response=await fetcher(new URL(path,base),{redirect:'error',signal:AbortSignal.timeout(105000),method:options?'POST':'GET',
        headers:{'X-GalHub-Invite':invite,...(options?{'Content-Type':'application/json'}:{})},...(options?{body:JSON.stringify(options)}:{})});
    }catch{throw new AppError('无法连接社区，可重试查询或继续上传',503);}
    const result=await response.json().catch(()=>({}));
    assert(response.ok,result.error||'社区请求失败',response.status);
    return result;
  }
  return async function publish(action,project,owner,input) {
    assert(base,'作品社区尚未配置',503);
    assert(typeof input?.invite==='string' && /^[A-Za-z0-9_-]{32,128}$/.test(input.invite),'请输入作者邀请码',400);
    const invite=input.invite;
    const task=await gameExports.get(input.taskId,project.id,owner);
    const frozen=project.episodes?.find(e=>e.id===task.episodeId)?.versions.find(v=>v.id===task.versionId);
    assert(task.status==='ready' && frozen?.status==='release' && frozen.contentHash===task.contentHash,'只可发布已完成导出的正式冻结章节',409);
    const key=sha(JSON.stringify([base.origin,owner,task.id,sha(invite)])),dir=join(authDir,'community-receipts');
    const path=join(dir,key+'.json');
    return store.lock('community-'+key,async()=>{
      await mkdir(dir,{recursive:true,mode:0o700});
      let receipt=await store.readJson(path,null);
      const route=()=>'/v1/submissions/'+receipt.id+'/'+receipt.version;
      if(action==='status'||action==='withdraw'){
        assert(receipt,'此邀请码尚无该导出的送审记录',404);
        return remote(route()+(action==='withdraw'?'/withdraw':''),invite,action==='withdraw'?{}:null);
      }
      assert(action==='submit' && input.rightsConfirmed===true,'请先确认授权和公开发行',400);
      assert(task.bytes<=maxBytes,'作品超过 40 MiB，可调整导出压缩选项',413);
      const {bytes}=await gameExports.download(task.id,project.id,owner);
      const metadata={projectId:project.id+'_'+task.episodeId,revision:frozen.sourceRevision,releaseId:task.contentHash,sha256:task.sha256,size:bytes.length,
        title:input.title,authorName:input.authorName,description:input.description,language:input.language,genre:input.genre,rightsConfirmed:true};
      const fingerprint=sha(JSON.stringify(metadata));
      if(receipt && receipt.fingerprint!==fingerprint)throw new AppError('此导出已有送审记录，请沿用原资料或导出新版本',409);
      for(let attempt=0;attempt<2;attempt++){
        if(!receipt?.session){
          const result=await remote('/v1/submissions',invite,metadata);
          receipt={id:result.id,version:result.version,fingerprint,...(result.uploadUrl?{session:result.uploadUrl}:{})};
          await store.atomic(path,receipt);
        }
        if(receipt.session){
          try {await uploadGame(receipt.session,bytes,fetcher);}
          catch(error){
            if(error.status!==410)throw error;
            delete receipt.session;await store.atomic(path,receipt);continue;
          }
        }
        let result;
        try {result=await remote(route()+'/finish',invite,{});}
        catch(error){
          if(error.status===422){delete receipt.session;await store.atomic(path,receipt);}
          throw error;
        }
        delete receipt.session;await store.atomic(path,receipt);
        return result;
      }
      throw new AppError('上传会话过期，请重试',503);
    });
  };
}
