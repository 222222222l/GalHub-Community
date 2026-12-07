import {reviewTranslations} from './review-translations.mjs';
import {readFile,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {collectOfficialPluginSpecs} from './package-plugins.mjs';
import {bundleLimit} from '../server/plugin-bundle.mjs';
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
  const pluginReview='/v1/plugin-review';
  async function stagePlugin(spec,bytes){
    const author=process.env.GALHUB_COMMUNITY_AUTHOR_KEY||config.author;
    if(!author)throw Error('缺少作者凭据');
    const data=bytes?{...spec,size:bytes.length,sha256:sha(bytes)}:spec;
    const submission=await(await call('/v1/plugin-editions',{method:'POST',invite:author,headers:{'X-GalHub-Reviewer':reviewer,'Content-Type':'application/json'},body:JSON.stringify(data)})).json();
    if(!bytes)return submission;
    const put=await fetch(submission.uploadUrl,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},redirect:'error',body:bytes,signal:AbortSignal.timeout(180000)});
    if(!put.ok)throw Error('插件上传失败（HTTP '+put.status+'）');
    return (await call(`/v1/plugin-submissions/${submission.id}/${submission.version}/finish`,{method:'POST',invite:author})).json();
  }
  async function translate(review,id,version,override) {
    const path=review+'/'+id+'/'+version+'/translations';
    const item=await (await call(path)).json();
    if(item.translations && !override)return;
    const translations=await reviewTranslations(item,override);
    await call(path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(translations)});
  }
  async function approve(review,id,version){
    try{await translate(review,id,version);}catch(error){console.warn('译文尚未生成，保留原文。可用 translate / plugin-translate 重试。',error.message);}
    return call(review+'/'+id+'/'+version+'/approve',{method:'POST'});
  }
  if(action==='translate'||action==='plugin-translate'){
    if(![id,version].every(v=>/^[a-f0-9]{32}$/.test(v)))throw Error('无效的投稿版本编号');
    await translate(action==='translate'?'/v1/review':pluginReview,id,version,file);return;
  }
  if(action==='plugin-list'){console.table((await(await call(pluginReview)).json()).items.map(({id,version,pluginId,pluginVersion,title})=>({id,version,pluginId,pluginVersion,title})));return;}
  if(action==='plugin-stage'){
    const spec=JSON.parse(await readFile(id,'utf8'));let bytes;
    if(spec.sourceKind==='package'){if(!version||(await stat(version)).size>bundleLimit)throw Error('请选择不超过 32 MiB 的插件包');bytes=await readFile(version);}
    const item=await stagePlugin(spec,bytes);console.log(item.id,item.version,item.status);return;
  }
  if(action==='plugin-seed-official'){
    const known=new Map();let cursor='';do{const page=await(await call('/v1/plugins?official=1&limit=48&cursor='+encodeURIComponent(cursor))).json();for(const item of page.plugins)known.set(item.pluginId,item);cursor=page.nextCursor;}while(cursor);
    for(const {bundle,...spec} of await collectOfficialPluginSpecs()){
      const existing=known.get(spec.pluginId);if(!process.argv.includes('--force')&&existing?.pluginVersion===spec.pluginVersion&&existing.sourceKind===spec.sourceKind&&(!bundle||existing.sha256===spec.sha256))continue;
      const item=await stagePlugin({...spec,pluginEntryId:existing?.id},bundle);
      if(process.argv.includes('--approve'))await approve(pluginReview,item.id,item.version);
      console.log(spec.pluginId,item.id,item.version);
    }return;
  }
  if(['plugin-approve','plugin-withdraw','plugin-download'].includes(action)){
    if(![id,version].every(value=>/^[a-f0-9]{32}$/.test(value)))throw Error('插件及版本编号无效');
    const download=action==='plugin-download';if(download&&!file)throw Error('缺少输出路径');
    const response=action==='plugin-approve'?await approve(pluginReview,id,version):await call(`${pluginReview}/${id}/${version}/${action.slice(7)}`,{method:download?'GET':'POST'});
    if(download)await writeFile(file,Buffer.from(await response.arrayBuffer()),{flag:'wx'});else console.log((await response.json()).status);return;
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
  const release=await (action==='approve'?await approve('/v1/review',id,version):await call(path,{method:'POST'})).json();console.log(release.title,release.status,release.shareUrl||'');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
