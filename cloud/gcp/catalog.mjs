import {listingTranslations} from './listing-translations.mjs';
import {createHash} from 'node:crypto';
import {requireValue} from './storage.mjs';

export const digest = data=>createHash('sha256').update(data).digest('hex');
export const maxBytes=40*1024*1024;
export const memberHtmlLimit=50*1024*1024;
function looksLikeHtml(bytes){
  let pos=bytes.subarray(0,3).equals(Buffer.from([239,187,191]))?3:0;
  for(;;){
    while(bytes[pos]===32||(bytes[pos]>=9&&bytes[pos]<=13))pos++;
    if(bytes.toString('latin1',pos,pos+4)!=='<!--')break;
    const end=bytes.indexOf('-->',pos+4);if(end<0)return false;pos=end+3;
  }
  return /^(?:<!doctype\s+html\b|<[a-z][a-z0-9-]*(?=[\s/>]))/i.test(bytes.toString('latin1',pos,pos+128));
}
const validId=/^[a-zA-Z0-9_-]{1,100}$/;
const HEX=/^[a-f0-9]{64}$/;
const field=(s,max,required=false)=>{
  requireValue(typeof s==='string' && s.trim().length<=max && (!required || s.trim()),400,'作品资料不完整或过长');
  return s.trim();
};
function matchesFrozenExport(bytes,releaseId){
  const html=bytes.toString('utf8');
  if(!/^\s*<!doctype html>/i.test(html))return false;
  const record=/<script type="application\/json" id="story-data">([\s\S]*?)<\/script>/.exec(html);
  if(!record)return false;
  try{
    const story=JSON.parse(record[1]);
    return story.preview!==true && story.episode?.status==='release' && story.episode.contentHash===releaseId &&
      typeof story.episode.versionId==='string' && Array.isArray(story.frames) && story.frames.length>0;
  }catch{return false;}
}
export const keyFor=(id,version)=>'releases/'+id+'/'+version+'.html';
const versionOf=(games,id,v)=>{
  const game=games[id], release=game?.versions[v];
  requireValue(release,404,'没有这个发行版本');return {game,release};
};
export function createCatalog(storage,playOrigin) {
  function view(id,release) {
    const {version,revision,sha256,size,title,authorName,description,language,genre,tags,status,updatedAt}=release;
    const urls=status==='published'?{playUrl:playOrigin+'/play/'+id+'/'+version,downloadUrl:playOrigin+'/download/'+id+'/'+version,shareUrl:playOrigin+'/play/'+id}:{};
    return {...(release.translations?{translations:release.translations}:{}),id,version,revision,sha256,size,title,authorName,description,language,genre,...(Array.isArray(tags)&&tags.length?{tags}:{}),status,updatedAt,hasCover:Boolean(release.cover),...urls};
  }
  function totals(game){
    let likeCount=0,favoriteCount=0;
    for(const mask of Object.values(game.reactions||{})){
      if(mask&1)likeCount++;
      if(mask&2)favoriteCount++;
    }
    return {likeCount,favoriteCount};
  }
  async function owned(id,v,owner) {
    const pair=versionOf((await storage.read()).games,id,v);
    requireValue(pair.game.owner===owner,404,'没有这个发行版本');return pair.release;
  }
  return {
    async reactions(user,change){
      const member=digest('community-member/'+user.id);
      const legacy=new Set(user.favorites||[]);
      function state(games){
        const likes=[],favorites=[];
        for(const [id,game] of Object.entries(games)){
          const mask=game.reactions?.[member]??(legacy.has(id)?2:0);
          if(mask&1)likes.push(id);
          if(mask&2)favorites.push(id);
        }
        return {likes,favorites};
      }
      const {games}=await storage.read();
      if(!change&&![...legacy].some(id=>games[id]&&games[id].reactions?.[member]===undefined))return state(games);
      return storage.update(rows=>{
        for(const id of legacy){
          const game=rows[id];if(game){game.reactions??={};game.reactions[member]??=2;}
        }
        if(change){
          const {gameId,kind,active}=change;
          requireValue(typeof gameId==='string'&&/^[a-f0-9]{32}$/.test(gameId)&&typeof active==='boolean',400,'无效的作品操作');
          const game=rows[gameId];requireValue(game?.versions[game.current]?.status==='published',404,'作品尚未公开');
          const bit=kind==='like'?1:2;
          const reactions=game.reactions??={},mask=reactions[member]||0;
          reactions[member]=active?mask|bit:mask&~bit;
          if(!reactions[member]&&!legacy.has(gameId))delete reactions[member];
          return {...state(rows),counts:totals(game)};
        }
        return state(rows);
      });
    },
    async byOwner(owner){
      const {games}=await storage.read();
      return {items:Object.entries(games).filter(([,game])=>game.owner===owner).flatMap(([id,game])=>Object.values(game.versions).map(release=>view(id,release))).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))};
    },
    async begin(owner,input,{wholeWork=false,memberHtml=false,origin,workId}={}) {
      requireValue(input?.rightsConfirmed===true && typeof input.projectId==='string' && validId.test(input.projectId) && typeof input.releaseId==='string' && HEX.test(input.releaseId) &&
        HEX.test(input.sha256||'') && Number.isSafeInteger(input.revision)&&input.revision>=0,400,'请确认发行授权、作品和修订');
      const limit=memberHtml?memberHtmlLimit:maxBytes;
      requireValue(Number.isSafeInteger(input.size)&&input.size>0&&input.size<=limit,413,memberHtml?'请选择不超过 50 MB 的非空 HTML 文件':'请导出 40 MiB 以内的独立 HTML');
      if(wholeWork||memberHtml)requireValue(input.releaseId===input.sha256,400,'整作发行须绑定已核对的 HTML 摘要');
      const rawTags=Array.isArray(input.tags)?input.tags.filter(t=>typeof t==='string'&&t.trim()).map(t=>t.trim().slice(0,24)).slice(0,6):[];
      const fields={title:field(input.title,120,true),authorName:field(input.authorName,80,true),description:field(input.description??'',600),language:field(input.language??'zh-CN',24,true),genre:field(input.genre??'visual-novel',48,true),...(rawTags.length?{tags:rawTags}:{})};
      if(workId!==undefined)requireValue(memberHtml&&typeof workId==='string'&&/^[a-f0-9]{32}$/.test(workId),400,'作品编号无效');
      const id=workId??digest(owner+'\n'+input.projectId).slice(0,32);
      const identity=[input.releaseId,input.revision,input.sha256,fields];
      if(wholeWork)identity.push('whole-work');
      if(memberHtml)identity.push('member-html');
      const version=digest(JSON.stringify(identity)).slice(0,32);
      const release=await storage.update(games=>{
        if(workId)requireValue(games[id]?.owner===owner,404,'没有这个作品');
        if(!games[id]){
          const isActive=g=>Boolean(g.current)||Object.values(g.versions||{}).some(v=>v.status==='pending'||v.status==='uploading');
          requireValue(Object.values(games).filter(isActive).length<64&&Object.values(games).filter(g=>g.owner===owner&&isActive(g)).length<12,429,'试点作品配额已满');
          games[id]={owner,current:null,versions:{}};
        }
        const versions=games[id].versions;
        if(!versions[version]){
          requireValue(Object.keys(versions).length<12,429,'作品版本配额已满');
          versions[version]={...fields,version,...(wholeWork||memberHtml?{format:memberHtml?'member-html':'whole-work'}:{}),rightsConfirmedAt:new Date().toISOString(),rightsStatementVersion:1,releaseId:input.releaseId,revision:input.revision,sha256:input.sha256,size:input.size,status:'uploading',updatedAt:new Date().toISOString()};
        }
        return versions[version];
      });
      const result=view(id,release);
      if(release.status==='uploading'&&!await storage.metadata(keyFor(id,version)))
        result.uploadUrl=await storage.session(keyFor(id,version),release.size,origin);
      return result;
    },
    async finish(id,v,owner) {
      const release=await owned(id,v,owner);
      if(release.status!=='uploading')return view(id,release);
      const key=keyFor(id,v),meta=await storage.metadata(key);
      requireValue(meta,409,'上传尚未完成');
      if(Number(meta.size)!==release.size){await storage.remove(key,meta.generation);requireValue(false,422,'文件大小不匹配，请重新上传');}
      const body=await storage.bytes(key,meta.generation);
      const validFormat=body && (release.format==='member-html'?looksLikeHtml(body):release.format==='whole-work'?/^\s*<!doctype html>/i.test(body.toString('utf8',0,100)):matchesFrozenExport(body,release.releaseId));
      if(!validFormat || digest(body)!==release.sha256){
        if(body)await storage.remove(key,meta.generation);
        requireValue(false,422,release.format==='member-html'?'文件内容或校验值不匹配，请选择独立 HTML 文件重试':'发行文件校验失败，请重新导出对应正式冻结章节并上传');
      }
      return storage.update(games=>{
        const {release:r}=versionOf(games,id,v);
        if(r.status==='uploading')Object.assign(r,{generation:meta.generation,status:'pending',updatedAt:new Date().toISOString()});
        return view(id,r);
      });
    },
    async change(id,v,action,owner) {
      return storage.update(games=>{
        const {game,release}=versionOf(games,id,v);
        if(owner)requireValue(game.owner===owner,404,'没有这个发行版本');
        if(action==='approve'){
          requireValue(release.status==='pending'||release.status==='published',409,'仅完整送审版本可上架');
          release.status='published';game.current=v;
        }else{
          release.status='withdrawn';
          if(game.current===v)game.current=null;
        }
        release.updatedAt=new Date().toISOString();return view(id,release);
      });
    },
    async reviewMetadata(id,version){return view(id,versionOf((await storage.read()).games,id,version).release);},
    async translate(id,version,input) {
      const translations=listingTranslations(input);
      return storage.update(games=>{
        const {release}=versionOf(games,id,version);
        requireValue(['pending','published'].includes(release.status),409,'此版本未送审');
        release.translations=translations;
        return view(id,release);
      });
    },
    async setCover(id,v,bytes){
      const key='covers/'+id+'/'+v+'/'+digest(bytes)+'.jpg';
      function eligible(games){
        const {release}=versionOf(games,id,v);
        requireValue(['published','pending'].includes(release.status),409,'只可为送审或已上架的作品设置封面');
        return release;
      }
      eligible((await storage.read()).games);
      const generation=await storage.putCover(key,bytes);
      await storage.update(games=>{eligible(games).cover={key,generation};});
      return {id,version:v,hasCover:true};
    },
    async cover(id,v){
      const {release}=versionOf((await storage.read()).games,id,v);
      requireValue(release.status==='published' && release.cover,404,'封面未公开');
      return storage.bytes(release.cover.key,release.cover.generation);
    },
    async status(id,v,owner){return view(id,await owned(id,v,owner));},
    async pending(){
      const {games}=await storage.read();
      return {items:Object.entries(games).flatMap(([id,g])=>Object.values(g.versions).filter(v=>v.status==='pending').map(v=>view(id,v)))};
    },
    async forReview(id,v){
      const {release}=versionOf((await storage.read()).games,id,v);
      requireValue(release.status==='pending',404,'没有待审核作品');
      return {key:keyFor(id,v),generation:release.generation};
    },
    async browse(params){
      const {games}=await storage.read(),q=(params.get('q')||'').slice(0,80).toLowerCase(),genre=params.get('genre');
      const rows=Object.entries(games).filter(([,g])=>g.current).map(([id,g])=>({...view(id,g.versions[g.current]),...totals(g)}))
        .filter(r=>r.status==='published'&&(!genre||r.genre===genre)&&(r.title+' '+r.authorName+' '+r.description+' '+(r.tags||[]).join(' ')).toLowerCase().includes(q))
        .sort((a,b)=>params.get('sort')==='oldest'?a.updatedAt.localeCompare(b.updatedAt):b.updatedAt.localeCompare(a.updatedAt));
      const sort=params.get('sort');
      if(sort==='likes'||sort==='favorites'){
        const field=sort==='likes'?'likeCount':'favoriteCount';
        rows.sort((a,b)=>b[field]-a[field]||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
      }
      const start=Math.max(0,Math.min(64,Math.trunc(Number(params.get('cursor')))||0));
      const end=start+Math.max(1,Math.min(48,Math.trunc(Number(params.get('limit')))||24));
      return {state:'ready',games:rows.slice(start,end),nextCursor:end<rows.length?String(end):null};
    },
    async publicRelease(id,v){
      const {games}=await storage.read(),game=games[id],release=game?.versions[v||game.current];
      requireValue(release?.status==='published',404,'作品尚未公开或已撤回');
      return {summary:view(id,release),key:keyFor(id,release.version),generation:release.generation};
    }
  };
}
