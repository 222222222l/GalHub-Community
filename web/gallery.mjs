// Shared projection for editor replay, UI configuration and offline publication.
export const GALLERY_SECTIONS = {portraits:'立绘与差分',cg:'特殊 CG',backgrounds:'背景',bgm:'音乐'};
export function defaultGallery(){return {mode:'selected',selection:[],items:[],sections:Object.entries(GALLERY_SECTIONS).map(([id,title],order)=>({id,title,order,visible:true})),entries:{}};}
export function projectAssetKind(project,asset,fallback){
  return project.assetKinds?.[asset?.filename] || ((project.libraryAssets?.some(a=>a.kind==='cg'&&a.asset.filename===asset?.filename)||project.sessions?.some(s=>s.frames?.some(f=>f.assets?.cg?.filename===asset?.filename)||s.events?.some(e=>e.type==='asset.attached'&&e.data.kind==='cg'&&e.data.asset.filename===asset?.filename)))?'cg':fallback);
}
export function buildGallery(project,{config=project.gameUI?.gallery,includeHidden=false}={}){
  const removed=new Set((project.removedAssets||[]).map(a=>a.filename)),entries=new Map();
  const add=(category,asset,title,extra={})=>{
    if(!asset||removed.has(asset.filename)||removed.has(extra.patch?.base?.filename))return;
    const id=extra.id||category+':'+asset.filename;
    if(!entries.has(id))entries.set(id,{id,category,title,asset,...(category==='cg'?{sourceFilename:asset.filename}:{}),...extra});
  };
  for(const c of project.characters||[]){
    add('portraits',c.portrait,c.name+' · 基础立绘',{id:'portrait:'+c.id+':base',characterId:c.id});
    add('portraits',c.designPortrait,c.name+' · 设定图',{id:'portrait:'+c.id+':design',characterId:c.id,hidden:true});
    for(const v of c.portraitVariants||[])add('portraits',v.asset,c.name+' · '+v.label,{id:'portrait:'+c.id+':variant:'+v.id,characterId:c.id,hidden:/^(original|rmbg)-[a-f0-9]{16}$/.test(v.id),...(v.patch?{patch:v.patch}:{})});
  }
  const portraits=new Set([...entries.values()].flatMap(e=>[e.asset.filename,e.patch?.base?.filename]).filter(Boolean));
  const media=(asset,kind,title,patch)=>{kind=projectAssetKind(project,asset,kind);if(kind==='portrait'&&asset&&!portraits.has(asset.filename)){portraits.add(asset.filename);add('portraits',asset,title,{id:'portrait:asset:'+asset.filename,...(patch?{patch}:{})});}const category={background:'backgrounds',cg:'cg',bgm:'bgm'}[kind];if(category)add(category,asset,title);};
  for(const a of project.libraryAssets||[])media(a.asset,a.kind,a.name);
  for(const s of project.sessions||[]){if(s.archivedAt)continue;for(const f of s.frames||[]){
    for(const [kind,asset] of Object.entries(f.assets||{}))media(asset,kind,f.scene?.title||'场景素材');
    for(const stage of [f.composition,...Object.values(f.shotCues||{}).map(c=>c.stage)].filter(Boolean)){for(const kind of ['background','bgm'])media(stage[kind],kind,f.scene?.title||'场景素材');for(const actor of stage.actors||[])media(actor.expressionPatch?.asset||actor.asset,'portrait',actor.label||'镜头立绘',actor.expressionPatch);}
    for(const r of f.audioRegions||[])if(r.kind==='bgm')media(r.asset,'bgm',r.name||'背景音乐');
    for(const c of Object.values(f.audioCues||{}))media(c.bgm,'bgm',f.scene?.title||'背景音乐');
  }}
  for(const item of config?.items||[])add(item.category,item.asset,item.title,{id:item.id,kind:item.kind,...(item.category==='cg'?{sourceFilename:item.asset.filename}:{})});
  const selection=new Set(config?.selection||[]);
  return defaultGallery().sections.map(section=>({...section,...config?.sections?.find(s=>s.id===section.id),entries:[...entries.values()].filter(e=>e.category===section.id).map(e=>{
    const override=config?.entries?.[e.id]||{},replacement=override.asset&&!removed.has(override.asset.filename)?override.asset:null;
    return {...e,...(override.title?{title:override.title}:{}),hidden:override.hidden??e.hidden??false,...(replacement?{asset:replacement,patch:undefined}:{})};
  }).filter(e=>includeHidden||!e.hidden&&(config?.mode!=='selected'||selection.has(e.id)))})).filter(s=>includeHidden||s.visible).sort((a,b)=>a.order-b.order);
}
export function galleryAssets(sections){return sections.flatMap(s=>s.entries.flatMap(e=>[e.asset,e.patch?.base].filter(Boolean)));}
