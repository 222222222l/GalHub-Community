import {readFile,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {communityEndpoint} from '../server/community.mjs';
import {pilotApi,uploadGame} from '../server/community-publish.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function main(){
  const [action='list',id,version,file]=process.argv.slice(2);
  const base=communityEndpoint(process.env.GALHUB_COMMUNITY_API_URL??pilotApi);
  let config={};
  if(process.env.LOCALAPPDATA){
    const json=await readFile(join(process.env.LOCALAPPDATA,'GalHubCommunityPilot','credentials.json'),'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
    if(json)config=JSON.parse(json);
  }
  const reviewer=process.env.GALHUB_COMMUNITY_REVIEW_KEY||config.reviewer;
  if(!base||!reviewer)throw Error('请配置审核凭据和社区地址');
  async function call(path,{method='GET',invite=reviewer,headers={},body}={}){
    const response=await fetch(new URL(path,base),{method,body,headers:{...headers,'X-GalHub-Invite':invite},redirect:'error',signal:AbortSignal.timeout(105000)});
    if(!response.ok)throw Error((await response.json().catch(()=>({}))).error||'请求失败（HTTP '+response.status+'）');
    return response;
  }
  if(action==='list'){
    const {items}=await(await call('/v1/review')).json();
    console.table(items.map(({id,version,title,authorName,size,sha256})=>({id,version,title,authorName,size,sha256})));return;
  }
  if(action==='stage'){
    const author=process.env.GALHUB_COMMUNITY_AUTHOR_KEY||config.author;
    if(!author||!id||!version)throw Error('stage 需要作者凭据、发行资料 JSON 路径和 HTML 路径');
    if((await stat(version)).size>40*1024*1024)throw Error('HTML 超出 40 MiB');
    const data=JSON.parse(await readFile(id,'utf8')),bytes=await readFile(version),sha256=sha(bytes);
    const submission=await(await call('/v1/editions',{method:'POST',invite:author,headers:{'X-GalHub-Reviewer':reviewer,'Content-Type':'application/json'},
      body:JSON.stringify({...data,size:bytes.length,releaseId:sha256,sha256})})).json();
    if(submission.uploadUrl)await uploadGame(submission.uploadUrl,bytes);
    const receipt=await(await call('/v1/submissions/'+submission.id+'/'+submission.version+'/finish',{method:'POST',invite:author})).json();
    console.log(receipt.id,receipt.version,receipt.status,receipt.sha256);return;
  }
  if(!['cover','download','approve','withdraw'].includes(action)||![id,version].every(v=>/^[a-f0-9]{32}$/.test(v))||(['cover','download'].includes(action)&&!file))
    throw Error('用法：list；stage <资料.json> <游戏.html>；download 或 cover <作品ID> <版本ID> <文件路径>；approve 或 withdraw <作品ID> <版本ID>');
  const path='/v1/review/'+id+'/'+version+'/'+action;
  if(action==='cover'){
    if((await stat(file)).size>512*1024)throw Error('封面超出 512 KiB');
    await call(path,{method:'PUT',headers:{'Content-Type':'image/jpeg'},body:await readFile(file)});console.log('封面已保存',id,version);return;
  }
  if(action==='download'){
    const bytes=Buffer.from(await(await call(path)).arrayBuffer());await writeFile(file,bytes,{flag:'wx'});console.log('审核副本 SHA-256',sha(bytes));return;
  }
  const release=await(await call(path,{method:'POST'})).json();console.log(release.title,release.status,release.shareUrl||'');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
