import {assert,text,clone} from './util.mjs';
import {defaultGallery,GALLERY_SECTIONS} from '../web/gallery.mjs';

export function validateGallery(input,catalog,projectId){
  const out=defaultGallery();if(input===undefined)return out;
  assert(input&&typeof input==='object'&&!Array.isArray(input),'鉴赏配置无效');
  out.mode=input.mode??'automatic';assert(['automatic','selected'].includes(out.mode),'鉴赏选择模式无效');
  if(input.selection!==undefined){assert(Array.isArray(input.selection)&&input.selection.length<=2000&&input.selection.every(id=>typeof id==='string'&&/^(portrait|cg|backgrounds|bgm):[a-zA-Z0-9_.:-]{1,180}$/.test(id)),'鉴赏选择条目无效');out.selection=[...new Set(input.selection)];}
  if(input.items!==undefined){
    assert(Array.isArray(input.items)&&input.items.length<=2000,'自选鉴赏素材过多');const seen=new Set();
    out.items=input.items.map(item=>{
      assert(item&&/^(portrait|cg|backgrounds|bgm):pick:[a-f0-9]{64}$/.test(item.id)&&!seen.has(item.id),'自选鉴赏条目 ID 无效或重复');seen.add(item.id);
      assert(Object.hasOwn(GALLERY_SECTIONS,item.category)&&item.id.startsWith(({portraits:'portrait',cg:'cg',backgrounds:'backgrounds',bgm:'bgm'})[item.category]+':pick:'),'鉴赏素材类别无效');
      const filename=typeof item.asset==='string'?item.asset:item.asset?.filename,matches=catalog.filter(a=>a.asset.filename===filename&&(!projectId||a.references?.some(r=>r.projectId===projectId))),a=matches.find(a=>a.kind===item.kind)||matches[0];
      assert(a&&item.id.endsWith(':'+filename.slice(0,64)),'自选鉴赏素材必须属于当前作品');
      assert(item.category==='bgm'?a.asset.mime.startsWith('audio/'):a.asset.mime.startsWith('image/'),'鉴赏素材格式与栏目不匹配');
      return {id:item.id,category:item.category,title:text(item.title||a.name||a.title||'素材','鉴赏名称',120),kind:a.kind,asset:clone(a.asset)};
    });
  }
  if(input.sections!==undefined){
    assert(Array.isArray(input.sections)&&input.sections.length<=4,'鉴赏栏目无效');const seen=new Set();
    for(const section of input.sections){assert(section&&Object.hasOwn(GALLERY_SECTIONS,section.id)&&!seen.has(section.id),'鉴赏栏目无效或重复');seen.add(section.id);
      const target=out.sections.find(s=>s.id===section.id);
      if(section.title!==undefined)target.title=text(section.title,'栏目名称',60);
      if(section.visible!==undefined){assert(typeof section.visible==='boolean','栏目可见性无效');target.visible=section.visible;}
      if(section.order!==undefined){assert(Number.isInteger(section.order)&&section.order>=0&&section.order<=100,'栏目顺序无效');target.order=section.order;}
    }
  }
  if(input.entries!==undefined){
    assert(input.entries&&typeof input.entries==='object'&&!Array.isArray(input.entries)&&Object.keys(input.entries).length<=2000,'鉴赏条目无效');
    for(const [id,value] of Object.entries(input.entries)){
      assert(/^(portrait|cg|backgrounds|bgm):[a-zA-Z0-9_.:-]{1,180}$/.test(id)&&value&&typeof value==='object'&&!Array.isArray(value),'鉴赏条目 ID 无效');const entry={};
      if(value.title!==undefined)entry.title=text(value.title,'鉴赏名称',120,true);
      if(value.hidden!==undefined){assert(typeof value.hidden==='boolean','鉴赏隐藏状态无效');entry.hidden=value.hidden;}
      if(value.asset!=null){
        const filename=typeof value.asset==='string'?value.asset:value.asset.filename;
        const kind={portrait:'portrait',cg:'cg',backgrounds:'background',bgm:'bgm'}[id.split(':')[0]];
        const item=catalog.find(a=>a.asset.filename===filename&&a.kind===kind&&(!projectId||a.references?.some(r=>r.projectId===projectId)));
        assert(item,'鉴赏替换素材必须属于当前作品且类别匹配');entry.asset=clone(item.asset);
      }
      out.entries[id]=entry;
    }
  }
  return out;
}
