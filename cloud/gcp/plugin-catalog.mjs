import {listingTranslations} from './listing-translations.mjs';
import {randomUUID} from 'node:crypto';
import {digest} from './catalog.mjs';
import {Fault,requireValue} from './storage.mjs';
import {bundleLimit,checkIdentity,githubRepo,validateBundle} from '../../server/plugin-bundle.mjs';

const registry='registry/plugins.json', categories=['gameplay','media','asset','authoring','other'];
const uuid=()=>randomUUID().replaceAll('-','');
const valid=(ok,message)=>requireValue(ok,400,message);
const string=(value,max)=>typeof value==='string' && value.length<=max;
export const pluginKey=(id,version)=>`plugins/${id}/${version}.galhub-plugin`;
function itemOf(entries,id,version,owner){
  const entry=Object.hasOwn(entries,id)&&entries[id], item=entry&&Object.hasOwn(entry.versions,version)&&entry.versions[version];
  requireValue(item,404,'插件版本不存在');requireValue(!owner||entry.owner===owner,403,'无权操作此投稿');return item;
}
function view(item){
  const {generation,...data}=item;
  return {...data,downloadUrl:item.status==='published'&&item.sourceKind==='package'?`/api/community/plugins/${item.id}/${item.version}/download`:null};
}
export function createPluginCatalog(storage){
  const read=async()=>(await storage.read(registry)).games, update=change=>storage.update(change,registry);
  const all=async()=>Object.values(await read()).flatMap(entry=>Object.values(entry.versions));
  return {
    async begin(owner,input,{official=false,origin}={}){
      valid(owner&&input?.rightsConfirmed===true,'请确认拥有发布权');
      const {sourceKind,pluginId,pluginVersion,capabilities,format='',license='',releaseTag='',description='',tags=[]}=input;
      valid(['github','package','builtin'].includes(sourceKind)&&(official||sourceKind!=='builtin'),'插件来源无效');
      try{checkIdentity(pluginId,pluginVersion,capabilities,format,official);}catch(error){throw new Fault(400,error.message);}
      valid(categories.includes(input.category)&&string(input.title,120)&&input.title.trim()&&string(description,4000)&&string(license,40)&&string(format,60),'插件分类或描述无效');
      valid(Array.isArray(tags)&&tags.length<=12&&tags.every(tag=>string(tag,48)),'插件标签无效');
      valid(releaseTag===''||typeof releaseTag==='string'&&/^[A-Za-z0-9._/-]{1,64}$/.test(releaseTag)&&!releaseTag.includes('..'),'发行标签无效');
      let repoUrl='';if(sourceKind==='github'||input.repoUrl){try{repoUrl=githubRepo(input.repoUrl);}catch(error){throw new Fault(400,error.message);}}
      const pkg=sourceKind==='package';
      valid(!pkg||Number.isSafeInteger(input.size)&&input.size>0&&input.size<=bundleLimit&&/^[a-f0-9]{64}$/.test(input.sha256),'插件包大小或摘要无效');
      const id=input.pluginEntryId??uuid(),version=uuid();valid(typeof id==='string'&&/^[a-f0-9]{32}$/.test(id),'投稿编号无效');
      const item={id,version,pluginId,pluginVersion,capabilities,format,title:input.title.trim(),summary:description.slice(0,180),description,authorName:String(input.authorName||'').slice(0,80),sourceKind,official,category:input.category,tags,license,repoUrl,releaseTag,installHint:String(input.installHint||'').slice(0,400),engineApiVersion:1,size:pkg?input.size:0,sha256:pkg?input.sha256:'',filename:pkg?`${pluginId}-${pluginVersion}.galhub-plugin`:'',updatedAt:new Date().toISOString(),status:pkg?'uploading':'pending'};
      await update(entries=>{
        if(input.pluginEntryId!==undefined){const entry=Object.hasOwn(entries,id)&&entries[id];requireValue(entry,404,'投稿不存在');requireValue(entry.owner===owner&&entry.official===official,403,'无权更新此插件');valid(entry.pluginId===pluginId,'不能更改插件 ID');requireValue(Object.keys(entry.versions).length<128,429,'版本数量已达上限');}
        else{const listings=Object.values(entries);requireValue(listings.length<256,429,'插件目录已满');entries[id]={owner,official,pluginId,versions:{}};}
        entries[id].versions[version]=item;
        requireValue(official||Object.values(entries).filter(entry=>entry.owner===owner&&Object.values(entry.versions).some(edition=>edition.status!=='withdrawn')).length<=16,429,'每位作者最多发布 16 个插件');
      });
      if(!pkg)return view(item);
      return {...view(item),contentType:'application/octet-stream',uploadUrl:await storage.session(pluginKey(id,version),item.size,origin,'application/octet-stream')};
    },
    async finish(id,version,owner){
      const item=itemOf(await read(),id,version,owner);if(item.status==='pending')return view(item);
      requireValue(item.status==='uploading',409,'该版本不可完成上传');const key=pluginKey(id,version),meta=await storage.metadata(key);valid(meta,'未收到插件包');
      let manifest;
      const bytes=Number(meta.size)===item.size?await storage.bytes(key,meta.generation):null;
      try{valid(bytes&&bytes.length===item.size&&digest(bytes)===item.sha256,'插件大小或 SHA-256 校验失败');
        ({manifest}=validateBundle(new TextDecoder('utf-8',{fatal:true}).decode(bytes),item.official));
        valid(manifest.id===item.pluginId&&manifest.version===item.pluginVersion&&(!item.format||item.format===(manifest.format||''))&&JSON.stringify(manifest.capabilities.map(cap=>cap.id).sort())===JSON.stringify([...item.capabilities].sort()),'插件清单与投稿信息不一致');
      }catch(error){await storage.remove(key,meta.generation);throw new Fault(400,error.message);}
      return update(entries=>{const current=itemOf(entries,id,version,owner);requireValue(current.status==='uploading'||current.status==='pending',409,'投稿状态已改变');Object.assign(current,{generation:meta.generation,status:'pending',format:manifest.format||'',updatedAt:new Date().toISOString()});return view(current);});
    },
    async change(id,version,action,owner){return update(entries=>{const item=itemOf(entries,id,version,owner);requireValue(action==='withdraw'||!owner&&action==='approve'&&item.status==='pending',409,'投稿状态无效');if(action==='approve' && item.sourceKind==='package')requireValue(!Object.values(entries[id].versions).some(other=>other.status==='published'&&other.pluginVersion===item.pluginVersion&&other.sha256!==item.sha256),409,'相同版本号已经发布，请更新插件版本号');item.status=action==='approve'?'published':'withdrawn';item.updatedAt=new Date().toISOString();const entry=entries[id];entry.published=action==='approve'?version:Object.values(entry.versions).filter(row=>row.status==='published').sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0]?.version;return view(item);});},
    async reviewMetadata(id,version){return view(itemOf(await read(),id,version));},
    async translate(id,version,input) {
      const translations=listingTranslations(input);
      return update(entries=>{
        const item=itemOf(entries,id,version);
        requireValue(['pending','published'].includes(item.status),409,'此版本未送审');
        item.translations=translations;
        return view(item);
      });
    },
    async feed() {
      return Object.values(await read()).filter(entry=>entry.published).map(entry=>{
        const item=entry.versions[entry.published];
        const editions=Object.values(entry.versions).filter(e=>e.status==='published'&&e.sourceKind==='package')
          .map(({version,pluginVersion,sha256})=>({version,pluginVersion,sha256}));
        return {id:item.id,pluginId:item.pluginId,official:item.official,sourceKind:item.sourceKind,editions};
      });
    },
    async editions(id) {
      const entry=(await read())[id];
      requireValue(entry,404,'插件不存在');
      const editions=Object.values(entry.versions).filter(item=>item.status==='published');
      requireValue(editions.length,404,'插件未公开');
      return {editions:editions.map(view)};
    },
    async countDownload(id,version) {
      return update(entries=>{
        const entry=entries[id];
        if(entry?.versions[version]?.status!=='published')return;
        entry.downloads=(entry.downloads||0)+1;
      });
    },
    async byOwner(owner){return {items:Object.values(await read()).filter(entry=>entry.owner===owner).flatMap(entry=>Object.values(entry.versions).map(view)).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||'')||a.id.localeCompare(b.id))};},
    async pending(){return {items:(await all()).filter(item=>item.status==='pending').map(view)};},
    async download(id,version,review=false){const entries=await read(),item=itemOf(entries,id,version||entries[id]?.published);requireValue(item.sourceKind==='package'&&(item.status==='published'||review&&item.status==='pending'),404,'插件文件未公开');return {...item,key:pluginKey(id,item.version)};},
    async browse(params=new URLSearchParams()){
      const q=(params.get('q')||'').trim().toLowerCase(),sort=params.get('sort'),flag=params.get('official');
      const items=Object.values(await read()).map(entry=>entry.published && {...entry.versions[entry.published],downloads:entry.downloads||0}).filter(item=>item&&item.status==='published'&&(!params.get('category')||params.get('category')===item.category)&&(!params.get('source')||params.get('source')===item.sourceKind)&&(!flag||item.official===['1','true'].includes(flag))&&[item.title,item.pluginId,item.description,item.authorName,...item.tags,...item.capabilities].join(' ').toLowerCase().includes(q));
      items.sort((a,b)=>(sort==='downloads'?b.downloads-a.downloads:0)||(sort==='official'?Number(b.official)-Number(a.official):0)||(sort==='name'?a.title.localeCompare(b.title,'zh-CN'):sort==='oldest'?a.updatedAt.localeCompare(b.updatedAt):b.updatedAt.localeCompare(a.updatedAt))||a.id.localeCompare(b.id));
      const cursor=params.get('cursor'),start=cursor?items.findIndex(row=>row.id===cursor)+1:0,limit=Math.min(48,Math.max(1,Math.floor(Number(params.get('limit')||24))||24)),page=items.slice(start,start+limit);
      return {plugins:page.map(view),nextCursor:start+limit<items.length?page.at(-1).id:null};
    }
  };
}
