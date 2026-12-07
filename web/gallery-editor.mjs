import {uiMarkup, uiText} from './ui-text.mjs';
import {buildGallery,defaultGallery} from './gallery.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function openGalleryEditor({project,config,assets,change,openModal,closeModal,getConfig=()=>config,onClose=()=>{}}){
  const current=()=>getConfig().gallery||defaultGallery();
  const sections=()=>buildGallery(project,{config:current(),includeHidden:true});
  const candidates=()=>{
    const all=sections().flatMap(s=>s.entries.map(e=>({...e,category:s.id}))),known=new Set(all.map(e=>e.asset.filename));
    for(const a of assets)if(!known.has(a.asset.filename)&&a.references?.some(r=>r.projectId===project.id)&&/^(image|audio)\//.test(a.asset.mime)){
      const category=a.asset.mime.startsWith('audio/')?'bgm':{portrait:'portraits',cg:'cg'}[a.kind]||'backgrounds',prefix={portraits:'portrait',cg:'cg',backgrounds:'backgrounds',bgm:'bgm'}[category];
      all.push({id:prefix+':pick:'+a.asset.filename.slice(0,64),category,asset:a.asset,title:a.organizations?.find(o=>o.projectId===project.id)?.name||a.title||a.kind,kind:a.kind,custom:true});known.add(a.asset.filename);
    }
    return all;
  };
  let query='',category='all';
  openModal(uiText('鉴赏展示内容'),uiMarkup('<p class="form-note">仅展示所选素材：不会自动加入后续生成的新素材。可选择本项目的图片、BGM、配音及音效。选择 CG 仍遵循剧情解锁；设置只影响鉴赏。</p><label class="field">收录方式<select id="gallery-mode"><option value="selected">仅展示所选素材</option><option value="automatic">自动收录当前作品素材（兼容旧工程）</option></select></label><div class="form-actions"><button id="gallery-visible-pick">将当前展示转为所选</button><button id="gallery-pick-filter">选中筛选结果</button><button id="gallery-clear">清空选择</button></div><div class="form-grid"><label class="field">搜索素材<input id="gallery-search" type="search" placeholder="搜索名称或角色"></label><label class="field">素材栏目<select id="gallery-category"><option value="all">全部</option><option value="portraits">立绘与差分</option><option value="cg">CG</option><option value="backgrounds">背景与图片</option><option value="bgm">音乐与音频</option></select></label></div><p id="gallery-selection-count" role="status"></p><div id="gallery-picks" class="gallery-picker"></div><details><summary>栏目名称与排序</summary><div id="gallery-settings">')+sections().map(s=>'<section><h3>'+esc(s.title)+uiMarkup('</h3><div class="form-grid"><label class="field">栏目名称<input data-gallery-title="')+s.id+'" maxlength="60" value="'+esc(s.title)+uiMarkup('"></label><label class="field">顺序<input data-gallery-order="')+s.id+'" type="number" min="0" max="100" value="'+s.order+'"></label></div><label><input type="checkbox" data-gallery-visible="'+s.id+'"'+(s.visible?' checked':'')+uiMarkup('> 显示此栏目</label></section>')).join('')+uiMarkup('</div></details><details><summary>单项名称、隐藏与替换</summary><label class="field">鉴赏条目<select id="gallery-entry"><option value="">选择条目</option>')+candidates().map(e=>'<option value="'+esc(e.id)+'">'+esc(e.title)+'</option>').join('')+uiMarkup('</select></label><div id="gallery-entry-fields"></div></details><div class="form-actions"><button id="gallery-done" class="primary">完成选择，返回编排</button></div><p class="form-note">改动已进入 UI 草稿；保存全部 UI 后用于游戏与导出。</p>'));
  const $=id=>document.getElementById(id),update=fn=>change(d=>{d.config.gallery||=defaultGallery();fn(d.config.gallery);},false);
  function visibleIds(){return buildGallery(project,{config:current()}).flatMap(s=>s.entries.map(e=>e.id));}
  function filtered(){return candidates().filter(e=>(category==='all'||e.category===category)&&(!query||e.title.toLowerCase().includes(query)));}
  function pick(entries,checked){
    const base=current().mode==='selected'?(current().selection||[]):visibleIds();
    update(g=>{g.mode='selected';const chosen=new Set(base);g.items||=[];g.entries||={};
      for(const e of entries){if(checked){chosen.add(e.id);g.entries[e.id]={...g.entries[e.id],hidden:false};if(e.custom&&!g.items.some(i=>i.id===e.id))g.items.push({id:e.id,category:e.category,title:e.title,asset:structuredClone(e.asset),kind:e.kind});}else chosen.delete(e.id);}
      g.selection=[...chosen];
    });draw();
  }
  function draw(){
    const g=current(),chosen=new Set(g.mode==='selected'?(g.selection||[]):visibleIds()),all=filtered();$('gallery-mode').value=g.mode||'automatic';
    $('gallery-selection-count').textContent=uiText('已选择 ')+chosen.size+uiText(' 项 · 当前实际展示 ')+visibleIds().length+uiText(' 项');
    $('gallery-picks').innerHTML=all.map(e=>'<label class="gallery-pick"><input type="checkbox" data-gallery-pick="'+esc(e.id)+'"'+(chosen.has(e.id)?' checked':'')+'>'+(e.asset.mime.startsWith('image/')?'<img loading="lazy" src="'+esc(e.asset.url||'/assets/'+e.asset.filename)+'" alt="">':'<span class="gallery-audio-icon">♫</span>')+'<span>'+esc(e.title)+'</span></label>').join('')||uiMarkup('<p>没有匹配素材。</p>');
    document.querySelectorAll('[data-gallery-pick]').forEach(input=>input.onchange=()=>pick([all.find(e=>e.id===input.dataset.galleryPick)],input.checked));
  }
  $('gallery-mode').onchange=e=>{update(g=>{g.mode=e.target.value;g.selection||=[];});draw();};
  $('gallery-visible-pick').onclick=()=>{const ids=visibleIds();update(g=>{g.mode='selected';g.selection=ids;});draw();};
  $('gallery-pick-filter').onclick=()=>pick(filtered(),true);$('gallery-clear').onclick=()=>{update(g=>{g.mode='selected';g.selection=[];});draw();};
  $('gallery-search').oninput=e=>{query=e.target.value.toLowerCase();draw();};$('gallery-category').onchange=e=>{category=e.target.value;draw();};
  for(const key of ['title','order','visible'])document.querySelectorAll('[data-gallery-'+key+']').forEach(input=>input.onchange=()=>{if(!input.checkValidity())return;update(g=>{let s=g.sections.find(s=>s.id===input.dataset['gallery'+key[0].toUpperCase()+key.slice(1)]);if(!s){s={...sections().find(s=>s.id===input.dataset['gallery'+key[0].toUpperCase()+key.slice(1)])};delete s.entries;g.sections.push(s);}s[key]=key==='visible'?input.checked:key==='order'?Number(input.value):input.value;});draw();});
  function details(){
    const e=candidates().find(e=>e.id===$('gallery-entry').value),fields=$('gallery-entry-fields');if(!e){fields.replaceChildren();return;}
    const override=current().entries?.[e.id]||{},kind={portraits:'portrait',cg:'cg',backgrounds:'background',bgm:'bgm'}[e.category],list=assets.filter(a=>a.kind===kind&&a.references?.some(r=>r.projectId===project.id));
    fields.innerHTML=uiMarkup('<label class="field">显示名称<input id="gallery-entry-title" maxlength="120" value="')+esc(override.title||'')+'" placeholder="'+esc(e.title)+'"></label><label><input id="gallery-entry-hidden" type="checkbox"'+((override.hidden??e.hidden)?' checked':'')+uiMarkup('> 在鉴赏中隐藏</label><label class="field">替换素材<select id="gallery-entry-asset"><option value="">原素材</option>')+list.map(a=>'<option value="'+esc(a.asset.filename)+'"'+(override.asset?.filename===a.asset.filename?' selected':'')+'>'+esc(a.title)+'</option>').join('')+'</select></label>';
    const patch=fn=>{update(g=>{g.entries||={};g.entries[e.id]||={};fn(g.entries[e.id]);});draw();};
    $('gallery-entry-title').onchange=input=>patch(o=>o.title=input.target.value);$('gallery-entry-hidden').onchange=input=>patch(o=>o.hidden=input.target.checked);$('gallery-entry-asset').onchange=input=>patch(o=>{const a=list.find(a=>a.asset.filename===input.target.value);if(a)o.asset=structuredClone(a.asset);else delete o.asset;});
  }
  $('gallery-entry').onchange=details;$('gallery-done').onclick=()=>closeModal?.();document.querySelector('#modal')?.addEventListener('close',onClose,{once:true});draw();
}
