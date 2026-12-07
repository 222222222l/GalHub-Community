import {uiMarkup, uiText} from './ui-text.mjs';
import {assetFacets,filterCatalog,groupCatalog} from './asset-catalog.mjs';
import {foldAssetSettings} from './panel-folds.mjs';
import {replacePanelHTML} from './panel-state.mjs';
import { uuid } from './uuid.mjs';
import { audioAssetVolume, resolveStage, actorStyle, transformActor, previousActorMatch, snapActorPosition, dialogueStyle, dynamicModelForActor, createPortraitStage } from './staging.mjs';
import { typographyStyle, DEFAULT_TYPOGRAPHY } from './typography.mjs';
import { createFontLibrary, registerFonts } from './fonts.mjs';

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const labels = { video:uiText('视频'), all: uiText('全部素材'), portrait: uiText('角色与差分'), background: uiText('场景背景'), cg: uiText('特殊 CG'), bgm: uiText('背景音乐'), sfx: uiText('声音效果'), voice: uiText('对白配音'), ui: uiText('游戏 UI') };
const copy = v => structuredClone(v);
export function filterAssetItems(list,{folder='all',kind='all',query=''}={}){
  return list.filter(a=>(folder==='all'||a.folder===folder)&&(kind==='all'||a.kind===kind)&&(!query||[a.title,a.characterName,a.variantLabel,a.prompt,...a.references.map(r=>r.projectTitle)].join(' ').toLowerCase().includes(query.toLowerCase())));
}
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function createAssetStudio({ context, recovery, api, toast, onProject, redraw, openModal, onScene, onUIAsset, onVoiceAsset, onSceneAsset, isSource=()=>false, dialogueStyles=()=>null,beforeRemove=async()=>{},onRemoved=()=>{}, onCatalog }) {
  let catalog = [], loading = null, loaded = false, failure = '', scope = 'project', folder = 'all', kind = 'all', query = '', selected = '', showDialogue = true;
  let activeKey = '', entry, gesture = null;let snapEnabled=recovery()?.read('stage-snap')?.enabled!==false;
  const portraitStage=createPortraitStage({host:$('stage-actors'),actorStyle,resolveModel:dynamicModelForActor,assetUrl:a=>a.url,onError:e=>toast(e.message,true)});
  const batchAssets=new Set(),expandedGroups=new Map(),groupLimits=new Map();let character='all',chapter='all',shot='all',usage='all',groupBy='kind',assetProjectId='';
  const drafts = new Map();
  const expandedFolders = new Map([['common',true]]);
  const fontFaces = () => registerFonts(context().boot?.fonts);
  const fontManager = createFontLibrary({ context, api, toast, openModal, onChange: () => { redraw(); renderInspector(); } });
  function fontList() { const current = ensure().stage.typography?.fontId; return (context().boot?.fonts || [{ id: 'system', name: '系统默认' }]).filter(f => !f.archived || f.id === current); }
  function typographySummary(t) { const font = fontList().find(f => f.id === (t.fontId || 'system')); return (font?.name || '系统默认') + ' · ' + t.fontSize + 'px · ' + t.weight + ' · 行距 ' + t.lineHeight; }
  const key = () => { const c = context(); return [c.project?.id, c.sessionId, c.frames[c.index]?.id || 'empty'].join('/'); };
  function draftFrames(c){return c.frames.map(f=>{const key=[c.project.id,c.sessionId,f.id].join('/'),d=drafts.get(key),saved=recovery()?.read('stage:'+key);return d?.dirty?{...f,composition:d.stage}:saved?.stage?{...f,composition:saved.stage}:f;});}
  function previousActors(){const c=context();return c.index>0?resolveStage(draftFrames(c),c.index-1,undefined,undefined,c.project.characters).actors:[];}
  function snapGuides(actor,axes=[]){
    document.querySelector('.stage-snap-guides')?.remove();if(!snapEnabled||context().pane!=='stage'||!actor)return;
    const ref=previousActorMatch(actor,previousActors());if(!ref)return;
    const guides=document.createElement('div');guides.className='stage-snap-guides';guides.innerHTML='<i class="snap-x '+(axes.includes('x')?'snapped':'')+'" style="left:'+ref.x+'%"></i><i class="snap-y '+(axes.includes('y')?'snapped':'')+'" style="bottom:'+ref.y+uiMarkup('%"></i><span>上镜头 · ')+esc(ref.label)+uiMarkup('（Alt 暂停吸附）</span>');$('stage').append(guides);
  }
  function ensure() {
    const c = context(), next = key();
    if (activeKey !== next) {
      activeKey = next; entry = drafts.get(next); selected = '';
      if (!entry) {
        const saved = recovery()?.read('stage:' + next);
        if (saved?.stage && Array.isArray(saved.stage.actors)) entry = { stage: copy(saved.stage), revision: saved.revision, dirty: true, undo: [], redo: [], persisted: true };
      }
    }
    if (!entry || (!entry.dirty && entry.revision !== c.project.revision)) entry = { stage: copy(resolveStage(draftFrames(c), c.index, undefined, undefined, c.project.characters)), revision: c.project.revision, dirty: false, undo: [], redo: [] };
    drafts.set(next, entry);
    if (selected !== 'background' && !entry.stage.actors.some(a => a.id === selected)) selected = entry.stage.actors[0]?.id || '';
    return entry;
  }
  function checkpoint() { const e = ensure(); e.undo.push(copy(e.stage)); if (e.undo.length > 30) e.undo.shift(); e.redo = []; e.dirty = true; }
  function persistDraft() { if (entry?.dirty) entry.persisted = recovery()?.write('stage:' + activeKey, { stage: entry.stage, revision: entry.revision }) === true; }
  function changed(inspector = true) { entry.dirty = true; persistDraft(); redraw(); if (inspector) renderInspector(); renderGrid(); updateBar(); }
  function organized(a){const meta=a.organizations?.find(o=>o.projectId===context().project.id);return {...a,title:meta?.name||a.title,folder:meta?.scope==='chapter'?'chapter:'+meta.chapterId:'common'};}
  function currentItems() { return catalog.filter(a => scope === 'all' || a.references.some(r => r.projectId === context().project.id)).map(organized); }
  function items() { const all=currentItems(),facets=assetFacets(context().project,all),searchable=all.map(a=>({...a,characterName:[a.characterName,...facets.get(a.id).characters.map(c=>c.name),...facets.get(a.id).chapters.map(c=>c.name)].filter(Boolean).join(' ')}));return filterCatalog(filterAssetItems(searchable,{folder,kind,query}),facets,{character,chapter,shot,usage}); }
  function directories(){return [{id:'common',name:'common · 共用素材'},...(context().project.assetChapters||[]).map(c=>({id:'chapter:'+c.id,name:c.name}))];}
  function directoryOptions(value){return directories().map(c=>'<option value="'+c.id+'"'+(c.id===value?' selected':'')+'>'+esc(c.name)+'</option>').join('');}
  function safeAction(fn) { return async event => { try { await fn(event); } catch (error) { toast(error.message, true); } }; }
  function actorVariants(actor) {
    return catalog.filter(a => a.kind === 'portrait' && actor.characterId && a.references.some(r => r.type === 'character' && r.projectId === context().project.id && r.characterId === actor.characterId));
  }
  const backgrounds = () => currentItems().filter(a => ['background','cg'].includes(a.kind));
  function selectBackground() { ensure(); selected = 'background'; redraw(); renderInspector(); }
  function switchVariant(actor, item) {
    if (!item || actor.asset.filename === item.asset.filename) return;
    checkpoint();
    delete actor.expressionPatch; Object.assign(actor, { asset: copy(item.asset), label: item.title, variantId: item.variantId || '' });
    changed();
  }
  let refreshAgain = false;
  function ensureCatalog() { return loading || (loaded ? undefined : refresh()); }
  async function refresh() {
    if (loading) {
      // A write may have finished after the pending read took its snapshot.
      refreshAgain = true;
      return loading;
    }
    loading = (async () => {
      try {
        let data;
        do {
          refreshAgain = false;
          data = await api('/assets');
        } while (refreshAgain);
        catalog = data.items;
        loaded = true;
        failure = '';
        fontFaces();
        onCatalog(data);
      }
      catch (error) { failure = error.message; toast(uiText('素材库加载失败：') + failure, true); }
      finally { loading = null; if (['assets','stage'].includes(context().pane)) { renderGrid(); renderInspector(); updateCounts(); renderGizmo(ensure().stage); } }
    })();
    return loading;
  }
  function sidebar() {
    return uiMarkup('<div class="asset-side-heading"><span class="eyebrow">ASSET LIBRARY</span><h3>素材目录</h3><p>先收集，再编排到游戏画面。</p></div><label class="field">素材范围<select id="asset-scope"><option value="project"')+(scope==='project'?' selected':'')+uiMarkup('>当前作品</option><option value="all"')+(scope==='all'?' selected':'')+uiMarkup('>整个工作区</option></select></label><button id="asset-add-chapter">＋ 新建章节目录</button>')+ (context().boot?.capabilities?.projectManagement?uiMarkup('<button data-project-transfer style="margin-top:8px">⇄ 跨项目素材</button>'):'') +uiMarkup('<nav id="asset-tree" aria-label="素材目录树"></nav><p class="form-note">common 可用于任意章节。章节目录只管理素材，不按镜头拆分，也不改变世界线。</p>');
  }
  function mountSidebar() {
    const select = document.createElement('select'); select.id = 'asset-scene'; select.setAttribute('aria-label', uiText('编排目标镜头'));
    select.innerHTML = context().frames.map((f, i) => '<option value="' + i + '"' + (i === context().index ? ' selected' : '') + '>' + String(i + 1).padStart(2, '0') + ' · ' + esc(f.scene.title) + '</option>').join('') || uiMarkup('<option>尚未创建镜头</option>');
    select.onchange = e => onScene(Number(e.target.value));
    const label = document.createElement('label'); label.className = 'field'; label.textContent = uiText('编排目标镜头'); label.append(select); if(context().pane==='stage')$('asset-scope').closest('label').before(label);
    $('asset-scope').onchange = e => { scope = e.target.value; renderGrid(); updateCounts(); redraw(); renderInspector(); };
    $('asset-add-chapter').onclick=()=>editChapter();
    if (!loaded) ensureCatalog(); else updateCounts();
  }
  function updateCounts() {
    const root=$('asset-tree');if(!root)return;const list=currentItems();
    root.innerHTML='<button class="asset-tree-all'+(folder==='all'?' active':'')+uiMarkup('" data-folder="all" data-kind="all">全部目录 <small>')+list.length+'</small></button>'+directories().map(d=>'<details class="asset-tree-folder" data-tree-folder="'+d.id+'"'+((expandedFolders.get(d.id)??folder===d.id)?' open':'')+'><summary>'+esc(d.name)+' <small>'+list.filter(a=>a.folder===d.id).length+'</small></summary><div class="asset-tree-children"><button data-folder="'+d.id+'" data-kind="all" class="'+(folder===d.id&&kind==='all'?'active':'')+uiMarkup('">全部类型</button>')+Object.entries(labels).filter(([k])=>k!=='all').map(([k,label])=>'<button data-folder="'+d.id+'" data-kind="'+k+'" class="'+(folder===d.id&&kind===k?'active':'')+'"><span>'+label+'</span><small>'+list.filter(a=>a.folder===d.id&&a.kind===k).length+'</small></button>').join('')+(d.id!=='common'?'<button class="asset-tree-rename" data-rename-chapter="'+d.id.slice(8)+uiMarkup('">重命名章节目录</button>'):'')+'</div></details>').join('');
    root.querySelectorAll('[data-tree-folder]').forEach(d=>d.ontoggle=()=>expandedFolders.set(d.dataset.treeFolder,d.open));
    root.querySelectorAll('[data-folder]').forEach(b=>b.onclick=()=>{folder=b.dataset.folder;kind=b.dataset.kind;updateCounts();renderGrid();});
    root.querySelectorAll('[data-rename-chapter]').forEach(b=>b.onclick=()=>editChapter(b.dataset.renameChapter));
  }
  function editChapter(id){const p=context().project,c=p.assetChapters?.find(c=>c.id===id);openModal(c?uiText('重命名章节目录'):uiText('新建章节目录'),uiMarkup('<label class="field">章节名称<input id="library-chapter-name" maxlength="100" value="')+esc(c?.name||'')+uiMarkup('" placeholder="例如 第一章 · 夏日来信"></label><button id="library-chapter-save" class="primary">保存章节目录</button>'));$('library-chapter-save').onclick=safeAction(async()=>{const project=await api('/projects/'+p.id+'/asset-chapters',{revision:context().project.revision,id,name:$('library-chapter-name').value});onProject(project);updateCounts();const dialog=$('modal');dialog.close();toast(uiText('章节目录已保存'));});}
  const fileToBase64 = file => new Promise((resolve, reject) => {
    if (file.size > 18 * 1024 * 1024) { reject(new Error(uiText('文件「') + file.name + uiText('」超过 18MB 上限'))); return; }
    const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.onerror = () => reject(new Error(uiText('读取文件失败'))); r.readAsDataURL(file);
  });
  function inferUploadKind(file) {
    if (kind !== 'all') return kind;
    const t = (file.type || '').toLowerCase(), n = file.name.toLowerCase();
    if (t.startsWith('video/') || /\.(mp4|webm)$/.test(n)) return 'video';
    if (t.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a)$/.test(n)) return 'bgm';
    return 'portrait';
  }
  async function batchUploadLocalFiles(fileList) {
    const files = [...(fileList || [])].filter(Boolean);
    if (!files.length) return;
    const pid = context().project.id, target = folder === 'all' ? 'common' : folder;
    const dest = { scope: target === 'common' ? 'common' : 'chapter', chapterId: target === 'common' ? null : target.slice(8) };
    let uploaded = 0;
    toast(uiText('正在导入 ') + files.length + uiText(' 个本地素材…'));
    try {
      for (const file of files) {
        if (context().project.id !== pid) throw new Error(uiText('作品已切换，导入已中止'));
        const uploadKind = inferUploadKind(file);
        const base64 = await fileToBase64(file);
        const p = await api('/projects/' + pid + '/library-upload', { revision: context().project.revision, ...dest, kind: uploadKind, filename: file.name, base64 });
        if (context().project.id === pid) onProject(p);
        uploaded++;
      }
    } finally {
      if (uploaded) { await refresh(); renderGrid(); updateCounts(); redraw(); }
    }
    toast(uiText('已成功导入 ') + uploaded + uiText(' 个本地素材到当前作品'));
  }
  function triggerQuickUpload() {
    const input = document.createElement('input'); input.type = 'file'; input.multiple = true;
    input.accept = kind === 'video' ? 'video/mp4,video/webm' : ['bgm','sfx','voice'].includes(kind) ? 'audio/*' : ['portrait','background','cg','ui'].includes(kind) ? 'image/png,image/jpeg,image/webp,image/gif' : 'image/png,image/jpeg,image/webp,image/gif,audio/*,video/mp4,video/webm';
    input.onchange = safeAction(() => batchUploadLocalFiles(input.files));
    input.click();
  }
  function mount() {
    if(folder!=='all'&&!directories().some(d=>d.id===folder)){folder='all';kind='all';}
    if(assetProjectId!==context().project.id){assetProjectId=context().project.id;batchAssets.clear();character=chapter=shot=usage=folder=kind='all';query='';expandedGroups.clear();groupLimits.clear();if($('asset-search'))$('asset-search').value='';}
    const visible = ['assets','stage'].includes(context().pane);
    $('asset-studio').hidden = !visible; $('stage-tools').hidden = context().pane!=='stage';
    document.body.classList.toggle('asset-editing', context().pane==='stage');
    if (!visible) return;
    ensure();
    if (!$('asset-search')) {
      $('asset-studio').innerHTML =
        '<div class="section-heading asset-hub-head">' +
          uiMarkup('<div><span class="eyebrow">ASSET HUB</span><h2>素材中心 <span id="asset-total"></span></h2></div>') +
          '<div class="asset-hub-cta">' +
            uiMarkup('<button id="asset-quick-upload" class="primary" title="无需连接模型，直接批量导入本地立绘、背景、音乐、音效（亦可拖拽文件到此区域）">⇧ 导入本地文件</button>') +
            uiMarkup('<button data-open-library-generator title="调用本地 ComfyUI 或外部 API 生成素材">✦ AI 生成</button>') +
            uiMarkup('<details class="compact-fold asset-manage-menu"><summary>⋯</summary><div class="compact-actions"><button id="asset-manage">已移除素材 / 恢复</button><button id="asset-refresh">刷新列表</button></div></details>') +
          '</div>' +
        '</div>' +
        uiMarkup('<nav id="asset-kind-pills" class="asset-kind-pills" aria-label="素材一级分类"></nav>') +
        '<div class="asset-toolbar-row">' +
          uiMarkup('<div class="asset-searchbar"><input id="asset-search" type="search" aria-label="搜索素材" placeholder="搜索名称、角色、章节或提示词…"><span id="asset-scope-label"></span></div>') +
          uiMarkup('<div id="asset-folder-pills" class="asset-folder-pills" aria-label="目录快捷切换"></div>') +
        '</div>' +
        '<div id="asset-grid"></div>';
      $('asset-search').value = query;
      $('asset-search').oninput = e => { query = e.target.value; groupLimits.clear(); renderGrid(); };
      $('asset-quick-upload').onclick = triggerQuickUpload;
      $('asset-refresh').onclick = refresh; $('asset-manage').onclick = manageAssets;
      const studioEl = $('asset-studio');
      studioEl.ondragover = e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); studioEl.classList.add('is-drop-target'); } };
      studioEl.ondragleave = e => { if (!studioEl.contains(e.relatedTarget)) studioEl.classList.remove('is-drop-target'); };
      studioEl.ondrop = safeAction(async e => {
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault(); studioEl.classList.remove('is-drop-target');
        await batchUploadLocalFiles(e.dataTransfer.files);
      });
      $('asset-grid').onchange=e=>{const id=e.target.dataset.batchAssetId;if(!id)return;if(e.target.checked)batchAssets.add(id);else batchAssets.delete(id);renderGrid();};
      $('asset-grid').onclick = safeAction(async event => {
        const button = event.target.closest('[data-use-asset],[data-inspect-asset],[data-cg-scene]'); if (!button) return;
        const original = catalog.find(a => a.id === (button.dataset.useAsset || button.dataset.inspectAsset || button.dataset.cgScene)); if (!original) return;const a=organized(original);
        if(!isSource()&&context().pane==='assets'&&(button.dataset.cgScene||button.dataset.useAsset)&&!['voice','ui'].includes(a.kind))document.querySelector('[data-pane=stage]').click();
        if(button.dataset.cgScene){await useAsset(a);ensure().stage.actors=[];selected='background';changed();toast(uiText('CG 已铺满舞台并隐藏角色；保存到当前镜头后生效'));}else if (button.dataset.useAsset) await useAsset(a); else inspect(a);
      });
    }
    if(!context().boot.capabilities?.textWorkspace&&!$('stage-scale-quick')){
      $('stage-tools').insertAdjacentHTML('beforeend',uiMarkup('<div id="stage-scale-quick" class="stage-scale-quick"><label>角色 <select id="stage-scale-actor" aria-label="精确缩放角色"></select></label><label>缩放比例 % <input id="stage-scale-value" aria-label="立绘精确缩放百分比" type="number" min="25" max="200" step="0.01"></label><button id="stage-scale-match">匹配上镜头大小</button><small id="stage-scale-previous"></small><button id="stage-quick-save">保存到当前镜头</button></div>'));
      $('stage-scale-actor').onchange=e=>{selected=e.target.value;redraw();renderInspector();};
      $('stage-scale-value').oninput=e=>{if(e.target.value===''||!e.target.checkValidity())return;const a=ensure().stage.actors.find(a=>a.id===selected);if(!a)return;checkpoint();a.scale=Number(e.target.value)/100;changed();};
      $('stage-scale-match').onclick=()=>{const a=ensure().stage.actors.find(a=>a.id===selected),ref=a&&previousActorMatch(a,previousActors());if(!ref)return;checkpoint();a.scale=ref.scale;changed();};
      $('stage-quick-save').onclick=safeAction(save);
    }
    mountLibraryBatch();renderGrid(); updateBar();
  }
  function mountLibraryBatch(){
    if($('asset-batch-controls'))return;
    const section=document.createElement('div');section.id='asset-batch-controls';
    section.innerHTML=
      '<details id="asset-advanced-drawer" class="asset-advanced-drawer">' +
        uiMarkup('<summary><span>高级筛选与分组视图</span><small id="asset-filter-summary">按类型分组</small></summary>') +
        '<div class="asset-filters">' +
          uiMarkup('<label>类型<select id="asset-kind" aria-label="素材类型"></select></label>') +
          uiMarkup('<label>章节<select id="asset-chapter" aria-label="素材章节"></select></label>') +
          uiMarkup('<label>角色<select id="asset-character" aria-label="素材角色"></select></label>') +
          uiMarkup('<label>镜头<select id="asset-shot" aria-label="素材镜头"></select></label>') +
          uiMarkup('<label>状态<select id="asset-usage" aria-label="素材使用状态"><option value="all">全部状态</option><option value="used">当前作品使用中</option><option value="unused">当前作品未使用</option><option value="voice-unbound">未绑定对白的配音</option></select></label>') +
          uiMarkup('<label>分组<select id="asset-group" aria-label="素材分组方式"><option value="kind">按素材类型</option><option value="chapter">按章节</option><option value="character">按角色</option><option value="shot">按镜头</option><option value="usage">按使用状态</option></select></label>') +
        '</div>' +
        '<div class="asset-drawer-foot">' +
          uiMarkup('<button id="asset-reset-filters">重置全部筛选</button>') +
          uiMarkup('<button id="asset-expand-all">展开全部分组</button>') +
          uiMarkup('<button id="asset-collapse-all">折叠全部分组</button>') +
          uiMarkup('<button id="asset-select-filtered">全选筛选结果</button>') +
        '</div>' +
      '</details>' +
      '<div id="asset-batch-bar" class="asset-batch-actions">' +
        '<span id="asset-batch-count" role="status"></span>' +
        uiMarkup('<button id="asset-batch-edit">批量修改属性</button>') +
        uiMarkup('<button id="asset-batch-delete" class="danger">批量移除</button>') +
        uiMarkup('<button id="asset-clear-selection">取消选择</button>') +
      '</div>';
    $('asset-grid').before(section);
    for(const [id,set] of [['asset-kind',v=>kind=v],['asset-character',v=>character=v],['asset-chapter',v=>chapter=v],['asset-shot',v=>shot=v],['asset-usage',v=>usage=v],['asset-group',v=>groupBy=v]])$(id).onchange=e=>{set(e.target.value);groupLimits.clear();renderGrid();updateCounts();};
    $('asset-reset-filters').onclick=()=>{folder=kind=character=chapter=shot=usage='all';query='';$('asset-search').value='';groupLimits.clear();renderGrid();updateCounts();};
    $('asset-select-filtered').onclick=()=>{for(const a of items())if(a.references.some(r=>r.projectId===context().project.id))batchAssets.add(a.id);renderGrid();};
    $('asset-clear-selection').onclick=()=>{batchAssets.clear();renderGrid();};
    for(const [id,open] of [['asset-expand-all',true],['asset-collapse-all',false]])$(id).onclick=()=>{for(const g of galleryGroups())expandedGroups.set(g.key,open);renderGrid();};
    $('asset-batch-edit').onclick=safeAction(editBatchAssets);
    $('asset-batch-delete').onclick=safeAction(()=>removeAssets([...batchAssets]));
  }
  function galleryGroups(filtered=items(),facets=assetFacets(context().project,currentItems())){return groupCatalog(filtered,facets,groupBy,labels);}
  function updateLibraryBatch(filtered,facets){
    if(!$('asset-kind'))return;
    const all=currentItems(),allFacets=[...facets.values()],options=(id,values,value,first)=>{const counts=new Map();for(const v of values){const entry=counts.get(v.id)||{...v,count:0};entry.count++;counts.set(v.id,entry);}$(id).innerHTML='<option value="all">'+first+'</option>'+[...counts.values()].map(v=>'<option value="'+esc(v.id)+'">'+esc(v.name)+' ('+v.count+')</option>').join('');if(value!=='all'&&!counts.has(value))$(id).insertAdjacentHTML('beforeend','<option value="'+esc(value)+uiMarkup('">原筛选项（0）</option>'));$(id).value=value;};
    options('asset-kind',all.map(a=>({id:a.kind,name:labels[a.kind]})),kind,'全部类型');
    options('asset-character',allFacets.flatMap(f=>f.characters.length?f.characters:[{id:'unassigned',name:'未关联角色'}]),character,'全部角色');
    options('asset-chapter',allFacets.flatMap(f=>f.chapters),chapter,'全部章节');
    options('asset-shot',allFacets.flatMap(f=>f.shots),shot,'全部镜头');
    $('asset-group').value=groupBy;$('asset-usage').value=usage;
    // Sync primary 1-click category pills & folder pills
    if ($('asset-kind-pills')) {
      const kindOrder = ['all', 'portrait', 'background', 'cg', 'bgm', 'sfx', 'voice', 'ui', 'video'].filter(k => k === 'all' || labels[k]);
      $('asset-kind-pills').innerHTML = kindOrder.map(k => {
        const cnt = k === 'all' ? all.length : all.filter(a => a.kind === k).length;
        return '<button type="button" data-pill-kind="' + k + '" class="' + (kind === k ? 'active' : '') + '">' + esc(labels[k]) + '<small>' + cnt + '</small></button>';
      }).join('');
      $('asset-kind-pills').querySelectorAll('[data-pill-kind]').forEach(b => b.onclick = () => { kind = b.dataset.pillKind; groupLimits.clear(); renderGrid(); updateCounts(); });
    }
    if ($('asset-folder-pills')) {
      const dirs = directories();
      $('asset-folder-pills').innerHTML = '<button type="button" data-pill-folder="all" class="' + (folder === 'all' ? 'active' : '') + uiMarkup('">全部目录</button>') +
        dirs.map(d => '<button type="button" data-pill-folder="' + esc(d.id) + '" class="' + (folder === d.id ? 'active' : '') + '">' + esc(d.id === 'common' ? uiText('共用') : d.name) + '</button>').join('') +
        uiMarkup('<button type="button" id="asset-pill-new-chapter" title="新建章节素材目录">＋目录</button>');
      $('asset-folder-pills').querySelectorAll('[data-pill-folder]').forEach(b => b.onclick = () => { folder = b.dataset.pillFolder; groupLimits.clear(); renderGrid(); updateCounts(); });
      $('asset-pill-new-chapter').onclick = () => editChapter();
    }
    const activeFilters = [character !== 'all', chapter !== 'all', shot !== 'all', usage !== 'all'].filter(Boolean).length;
    const groupNames = { kind: uiText('按类型分组'), chapter: uiText('按章节分组'), character: uiText('按角色分组'), shot: uiText('按镜头分组'), usage: uiText('按使用状态分组') };
    if ($('asset-filter-summary')) $('asset-filter-summary').textContent = (activeFilters ? uiText('已筛 ') + activeFilters + uiText(' 项 · ') : '') + (groupNames[groupBy] || uiText('按类型分组'));
    const allowed=new Set(catalog.filter(a=>a.references.some(r=>r.projectId===context().project.id)).map(a=>a.id));for(const id of batchAssets)if(!allowed.has(id))batchAssets.delete(id);
    const visible=filtered.filter(a=>batchAssets.has(a.id)).length;
    $('asset-batch-count').textContent=uiText('已选 ')+batchAssets.size+uiText(' 件 · 筛选内 ')+visible+uiText(' 件');
    $('asset-batch-bar')?.classList.toggle('has-selection', batchAssets.size > 0);
    $('asset-batch-edit').disabled=$('asset-batch-delete').disabled=!batchAssets.size;
    $('asset-select-filtered').disabled=!filtered.some(a=>allowed.has(a.id));
  }
  function editBatchAssets(){
    const ids=[...batchAssets],chosen=ids.map(id=>catalog.find(a=>a.id===id));if(!ids.length)throw Error(uiText('请先选择素材'));const p=context().project,allAudio=chosen.every(a=>a.asset.mime.startsWith('audio/')),allImage=chosen.every(a=>a.asset.mime.startsWith('image/')),types=allAudio?['bgm','sfx','voice']:allImage?['background','cg','portrait','ui']:[];
    openModal(uiText('批量素材属性 · ')+ids.length+uiText(' 件'),uiMarkup('<p>仅修改下方指定字段。目录与类别不改变既有对白绑定；音量会作用于当前作品中该素材的全部引用。</p><label class="field">素材类别<select id="batch-asset-kind"><option value="">保持原类别</option>')+types.map(k=>'<option value="'+k+'">'+labels[k]+'</option>').join('')+uiMarkup('</select></label><label class="field">目录<select id="batch-asset-folder"><option value="">保持原目录</option>')+directoryOptions('')+uiMarkup('</select></label><label class="field">批量名称前缀（留空保持原名）<input id="batch-asset-prefix" maxlength="100" placeholder="例如 苏晚宁 · 第一章"></label>')+(allAudio?uiMarkup('<label><input id="batch-asset-volume-enable" type="checkbox"> 修改音量</label><label class="field">音量 %<input id="batch-asset-volume" type="number" min="0" max="100" value="100"></label>'):'')+uiMarkup('<button id="batch-asset-save" class="primary">保存选中素材属性</button>'));
    $('batch-asset-save').onclick=safeAction(async()=>{if(context().project.id!==p.id)throw Error(uiText('作品已切换'));const patch={},kind=$('batch-asset-kind').value,folder=$('batch-asset-folder').value,prefix=$('batch-asset-prefix').value.trim();if(kind)patch.kind=kind;if(folder)Object.assign(patch,{scope:folder==='common'?'common':'chapter',chapterId:folder==='common'?null:folder.slice(8)});if(prefix)patch.namePrefix=prefix;if($('batch-asset-volume-enable')?.checked)patch.volume=Number($('batch-asset-volume').value)/100;if(!Object.keys(patch).length)throw Error(uiText('请指定至少一个要修改的字段'));onProject(await api('/projects/'+p.id+'/asset-metadata',{revision:p.revision,assetIds:ids,...patch}));batchAssets.clear();$('modal').close();await refresh();renderGrid();toast(uiText('已批量保存 ')+ids.length+uiText(' 件素材属性'));});
  }
  function renderGrid() {
    if (!$('asset-grid') || !['assets','stage'].includes(context().pane)) return;
    const filtered=items(),facets=assetFacets(context().project,currentItems()),groups=galleryGroups(filtered,facets),stage=ensure().stage;
    updateLibraryBatch(filtered,facets);
    const used=new Set([stage.background,stage.bgm,stage.sfx,...stage.actors.map(a=>a.asset)].filter(Boolean).map(a=>a.filename));
    $('asset-total').textContent=filtered.length+' / '+currentItems().length+uiText(' 件');$('asset-scope-label').textContent=scope==='all'?uiText('整个工作区'):uiText('当前作品');
    $('asset-grid').innerHTML=groups.map((g,index)=>{
      const open=expandedGroups.get(g.key)??index===0,limit=groupLimits.get(g.key)||24;
      return '<details class="asset-group" data-asset-group="'+esc(g.key)+'"'+(open?' open':'')+'><summary><strong>'+esc(g.label)+'</strong><small>'+g.items.length+uiMarkup(' 件</small><button type="button" class="asset-group-pick" data-select-group="')+esc(g.key)+uiMarkup('">全选本组</button></summary>')+(open?'<div class="asset-tiles">'+g.items.slice(0,limit).map(a=>{
        const onStage=context().pane==='stage'&&!isSource()&&used.has(a.asset.filename),origin=a.references.find(r=>r.projectId===context().project.id)||a.references[0];
        const checked=batchAssets.has(a.id),fInfo=facets.get(a.id);
      return '<article class="asset-tile' + (onStage ? ' on-stage' : '') + (checked ? ' is-checked' : '') + '" data-tile-kind="' + esc(a.kind) + '"><div class="asset-thumb ' + (['portrait','ui'].includes(a.kind) ? 'checker' : '') + '">' + (a.asset.mime.startsWith('image/') ? '<button data-inspect-asset="' + esc(a.id) + uiText('" aria-label="查看 ') + esc(a.title) + '"><img loading="lazy" src="' + esc(a.asset.url) + '" alt="' + esc(a.title) + '"></button>' : a.kind==='video'?'<video controls preload="metadata" style="width:100%" src="'+esc(a.asset.url)+'"></video>':'<span class="audio-glyph">'+(a.kind==='bgm'?'♫':a.kind==='voice'?'◉':'◖')+'</span><audio controls preload="none" src="' + esc(a.asset.url) + uiText('" aria-label="试听 ') + esc(a.title) + '"></audio>') + '<span class="asset-chip">' + (onStage ? uiText('舞台中') : fInfo?.used ? uiText('使用中') : a.asset.alpha ? uiText('透明 PNG') : labels[a.kind]) + uiMarkup('</span><label class="asset-check-pill" title="勾选以批量修改或移除"><input type="checkbox" data-batch-asset-id="')+esc(a.id)+'"'+(checked?' checked':'')+(!a.references.some(r=>r.projectId===context().project.id)?' disabled':'')+uiText(' aria-label="选择 ')+esc(a.title)+'"></label></div><div class="asset-tile-body"><strong title="' + esc(a.title) + '">' + esc(a.title) + '</strong><small>' + esc((fInfo?.characters||[]).map(c=>c.name).join('、')||(a.folder&&a.folder!=='common'?(directories().find(d=>d.id===a.folder)?.name||''):'')||origin?.projectTitle||uiText('共用素材')) + '</small><div class="asset-tile-actions"><button '+(a.kind==='video'&&!isSource()?uiText('disabled title="视频可预览、下载及打包；暂不支持舞台播放" '):'')+'data-use-asset="' + esc(a.id) + '" class="' + (onStage ? '' : 'primary') + '">' + (isSource()?uiText('插入场景'):a.kind==='voice'?uiText('绑定台词'):a.kind === 'portrait' ? uiText('＋ 上舞台') : a.kind==='ui'?uiText('去 UI 绑定'):uiText('设为')+' '+labels[a.kind]) + '</button><button data-inspect-asset="' + esc(a.id) + uiMarkup('" title="预览、重命名、分类与下载">') + (a.asset.mime.startsWith('audio/') ? uiText('试听 / 详情') : uiText('详情')) + '</button>'+ (a.kind==='cg'&&!isSource()?'<button data-cg-scene="'+esc(a.id)+uiMarkup('" title="铺满画面并隐藏立绘">独占CG</button>'):'') +'</div></div></article>';
      }).join('')+'</div>'+(g.items.length>limit?'<button class="asset-group-more" data-more-group="'+esc(g.key)+'">'+uiText('继续加载')+' '+Math.min(24,g.items.length-limit)+uiText(' 件（剩余 ')+(g.items.length-limit)+uiMarkup(' 件）</button>'):''):'')+'</details>';
    }).join('')||'<div class="asset-empty"><h3>'+(failure?uiText('素材库暂不可用'):loaded?uiText('当前分类下暂无素材'):uiText('正在整理素材…'))+'</h3><p>'+esc(failure||uiText('直接将电脑里的图片/音频拖入此处，或点击上方「⇧ 导入本地文件」快速添加。'))+'</p></div>';
    $('asset-grid').querySelectorAll('[data-asset-group]').forEach(d=>d.querySelector('summary').onclick=e=>{if(e.target.closest('button'))return;e.preventDefault();expandedGroups.set(d.dataset.assetGroup,!d.open);renderGrid();});
    $('asset-grid').querySelectorAll('[data-more-group]').forEach(b=>b.onclick=()=>{groupLimits.set(b.dataset.moreGroup,(groupLimits.get(b.dataset.moreGroup)||24)+24);renderGrid();});
    $('asset-grid').querySelectorAll('[data-select-group]').forEach(b=>b.onclick=e=>{e.stopPropagation();for(const a of groups.find(g=>g.key===b.dataset.selectGroup).items)if(a.references.some(r=>r.projectId===context().project.id))batchAssets.add(a.id);renderGrid();});
  }
  function inspect(a) {
    const origin = a.references.filter(r => r.type === 'character' || r.type === 'scene');
    openModal(a.title, '<div class="asset-detail-media checker">' + (a.asset.mime.startsWith('image/') ? '<img src="' + esc(a.asset.url) + '" alt="' + esc(a.title) + '">' : a.kind==='video'?'<video controls style="max-width:100%" src="'+esc(a.asset.url)+'"></video>':'<audio controls src="' + esc(a.asset.url) + '"></audio>') + '</div><p class="form-note">' + esc(labels[a.kind]) + ' · ' + (a.asset.bytes / 1024 / 1024).toFixed(2) + ' MB · ' + esc(a.asset.mime) + (a.asset.alpha ? uiText(' · 原生透明通道 · ') + a.asset.alpha.width + ' × ' + a.asset.alpha.height : '') + uiMarkup('</p><h3>素材来源与使用位置</h3><p class="form-note">') + esc(origin.map(r => r.projectTitle + ' / ' + (r.turnTitle || r.characterName || '')).join('；') || uiText('尚未绑定到角色或镜头')) + '</p>' + (a.prompt ? uiMarkup('<label class="field">生成提示词<textarea readonly rows="4">') + esc(a.prompt) + '</textarea></label>' : '') + '<a class="asset-download" href="' + esc(a.asset.url) + '" download="' + esc(a.kind==='voice'?(a.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,' ').trim().slice(0,110)||uiText('配音'))+'.'+a.asset.filename.split('.').at(-1):a.asset.filename) + uiMarkup('">下载原始素材</a>'));
    const audio=$('modal-content').querySelector('audio');if(audio){audio.volume=audioAssetVolume(context().project.audioVolumes,a.asset);}
    const metadata=document.createElement('section');metadata.className='asset-metadata';metadata.innerHTML=uiMarkup('<h3>素材属性</h3><label class="field">素材类别<select id="library-asset-kind">')+(a.asset.mime.startsWith('image/')?['background','cg','portrait','ui']:a.asset.mime.startsWith('audio/')?['bgm','sfx','voice']:['video']).map(k=>'<option value="'+k+'"'+(k===a.kind?' selected':'')+'>'+labels[k]+'</option>').join('')+uiMarkup('</select></label><p class="form-note">类别只影响当前作品素材库及后续使用，已绑定的演出保持不变。雨声与音乐叠加请添加循环音效属性。</p><label class="field">素材名称<input id="library-asset-name" maxlength="120" value="')+esc(a.title)+uiMarkup('"></label><label class="field">归属目录<select id="library-asset-folder">')+directoryOptions(a.folder||'common')+uiMarkup('</select></label><p class="form-note">同目录同类型的重名自动编号。修改名称不改变已有镜头引用。</p><button id="library-asset-save" class="primary">保存素材属性</button>');$('modal-content').prepend(metadata);if(a.references.some(r=>r.projectId===context().project.id)){const button=document.createElement('button');button.id='library-asset-remove';button.textContent=uiText('从当前项目移除');button.onclick=()=>removeAsset(a);metadata.append(button);}
    $('library-asset-save').onclick=safeAction(async()=>{const f=$('library-asset-folder').value;onProject(await api('/projects/'+context().project.id+'/asset-metadata',{revision:context().project.revision,assetId:a.id,kind:$('library-asset-kind').value,name:$('library-asset-name').value,scope:f==='common'?'common':'chapter',chapterId:f==='common'?null:f.slice(8)}));await refresh();$('modal').close();toast(uiText('素材属性已保存'));});
  }
  function manageAssets(){
    const p=context().project,all=catalog.filter(a=>a.references.some(r=>r.projectId===p.id));
    openModal(uiText('项目素材管理'),uiMarkup('<p class="form-note">图片、音乐、音效、配音和 UI 均可移除。文件和历史记录保留，不影响其他项目；恢复后可重新选用。</p><label class="field">当前项目素材<select id="asset-manage-list">')+all.map(a=>'<option value="'+esc(a.id)+'">'+esc(labels[a.kind]+' · '+a.title)+'</option>').join('')+uiMarkup('</select></label><button id="asset-manage-remove">移除选中素材</button><h3>已移除素材</h3><div class="story-checkpoints">')+(p.removedAssets||[]).map(a=>'<button data-restore-asset="'+esc(a.filename)+'">恢复 '+esc(a.title)+'</button>').join('')+'</div>');
    $('asset-manage-remove').onclick=()=>{const a=all.find(a=>a.id===$('asset-manage-list').value);if(a)removeAsset(a);};
    document.querySelectorAll('[data-restore-asset]').forEach(b=>b.onclick=safeAction(async()=>{onProject(await api('/projects/'+p.id+'/asset-remove',{revision:context().project.revision,restore:true,filename:b.dataset.restoreAsset}));entry=null;await refresh();redraw();manageAssets();}));
  }
  function removeAsset(a){return removeAssets([a.id]);}
  function removeAssets(ids){
    if(!ids.length)throw Error(uiText('请先选择素材'));
    const p=context().project,chosen=ids.map(id=>catalog.find(a=>a.id===id)).filter(Boolean),facets=assetFacets(p,chosen.map(organized)),used=chosen.filter(a=>facets.get(a.id)?.used).length,dirty=pendingDrafts().length;
    if(ids.length>1000||chosen.length!==ids.length||chosen.some(a=>!a.references.some(r=>r.projectId===p.id)))throw Error(uiText('请选择当前项目的 1–1000 项素材'));
    openModal((chosen.length===1?uiText('删除素材'):uiText('批量删除 · ')+chosen.length+uiText(' 件素材')),uiMarkup('<p>从当前作品移除以下素材，并解除该作品的角色、界面、舞台和声音绑定。其中 ')+used+uiMarkup(' 件仍在使用，请核对后确认。磁盘文件、历史记录和其他作品保留，不会释放磁盘空间。</p><p class="form-note">可在素材管理中恢复为共用素材；原目录及所有绑定不保证自动恢复。WebGAL 仍引用的资源会阻止整批操作。</p><details open><summary>本次删除清单</summary><ul class="asset-delete-list">')+chosen.map(a=>'<li>'+esc(organized(a).title)+' · '+esc(labels[a.kind])+(facets.get(a.id)?.used?' · 使用中':'')+'</li>').join('')+'</ul></details>'+(dirty?uiMarkup('<p>先保存 ')+dirty+uiMarkup(' 个舞台草稿，避免草稿重新带回已移除素材。</p>'):'')+uiMarkup('<button id="asset-remove-confirm" class="danger">确认从当前作品移除 ')+chosen.length+uiMarkup(' 件</button>'));
    $('asset-remove-confirm').onclick=safeAction(async e=>{
      if(context().project.id!==p.id)throw Error(uiText('作品已切换，请重新选择'));
      e.currentTarget.disabled=true;
      let status=$('asset-remove-status');if(!status){status=document.createElement('p');status.id='asset-remove-status';status.setAttribute('role','status');e.currentTarget.before(status);}status.textContent=uiText('正在保存草稿并检查素材引用…');
      try{await beforeRemove();await saveAll();if(context().project.id!==p.id)throw Error(uiText('作品已切换'));onProject(await api('/projects/'+p.id+'/asset-remove',{revision:context().project.revision,assetIds:ids}));onRemoved(p.id);batchAssets.clear();entry=null;await refresh();$('modal').close();redraw();toast(uiText('已从当前作品移除 ')+chosen.length+uiText(' 件素材'));}
      catch(error){status.textContent=uiText('移除未完成：')+error.message;throw error;}
      finally{if($('asset-remove-confirm'))$('asset-remove-confirm').disabled=false;}
    });
  }
  function useAsset(item) {
    if(isSource())return onSceneAsset(item);
    const e = ensure(), c = context();
    if(item.kind==='voice'){if(!onVoiceAsset)throw Error(uiText('请升级服务以绑定对白配音'));return onVoiceAsset(item);}
    if (item.kind === 'ui') {
      if (onUIAsset) return onUIAsset(item);
      throw new Error(uiText('请在「游戏 UI」面板中绑定 UI 素材'));
    }
    if (item.kind === 'portrait') {
      const local = item.references.some(r => r.projectId === c.project.id && r.type === 'character');
      const charId = local ? item.characterId : null;
      const existing = charId && e.stage.actors.find(a => a.characterId === charId);
      if (!existing && e.stage.actors.length >= 6) throw new Error(uiText('舞台最多放置 6 个角色，请先移除一个'));
      checkpoint();
      if (existing) { delete existing.expressionPatch; Object.assign(existing, { asset: copy(item.asset), label: item.title, variantId: item.variantId || '' }); selected = existing.id; }
      else { const actor = { id: uuid(), characterId: charId || null, label: item.title, variantId: item.variantId || '', asset: copy(item.asset), x: e.stage.actors.length === 0 ? 50 : e.stage.actors.length % 2 ? 72 : 28, y: 0, scale: 1, rotation: 0, opacity: 1, flip: false, z: e.stage.actors.length }; e.stage.actors.push(actor); selected = actor.id; }
    } else { checkpoint(); e.stage[item.kind==='cg'?'background':item.kind] = copy(item.asset); if (['background','cg'].includes(item.kind)) selected = 'background'; }
    changed(); toast(uiText('已加入舞台预览；满意后点击「保存到当前镜头」'));
  }
  function renderInspector() {
    if (context().pane !== 'stage') return;
    const e = ensure(), stage = e.stage;
    if (selected !== 'background' && !stage.actors.some(a => a.id === selected)) selected = stage.actors[0]?.id || '';
    const actor = stage.actors.find(a => a.id === selected);
    let html = uiMarkup('<span class="eyebrow">STAGE DIRECTOR</span><h3>舞台编排</h3><p class="form-note">选中角色后直接拖动。圆形手柄旋转，方形手柄缩放。方向键微调，Shift 加速。</p><div class="actor-layers">') + stage.actors.map(a => '<button data-select-actor="' + a.id + '" class="' + (a.id === selected ? 'active' : '') + '"><img src="' + esc(a.asset.url) + '" alt=""><span>' + esc(a.label) + uiMarkup('</span><small>层 ') + a.z + '</small></button>').join('') + '</div>';
    html += '<button id="stage-auto-cast" class="full"'+(!context().frames[context().index]?' disabled':'')+uiMarkup('>按镜头出场名单自动放置</button><button id="stage-edit-cast" class="full" style="margin-top:6px">设置镜头出场人物</button><p class="stage-cast-note">优先使用镜头出场名单，未指定时使用对白角色。手工调整仅固定当前镜头。</p>')+(stage.missingCharacters?.length?uiMarkup('<p class="warning">缺少立绘：')+stage.missingCharacters.map(c=>esc(c.name)).join('、')+uiMarkup('。请先在角色卡生成或绑定立绘。</p>'):'');
    html += '<div class="actor-layers"><button id="select-background" class="' + (selected === 'background' ? 'active' : '') + '">' + (stage.background ? '<img src="' + esc(stage.background.url) + '" alt="">' : '') + uiMarkup('<span>背景图层</span><small>底层</small></button></div>');
    if (selected === 'background') {
      const options = backgrounds(), current = options.find(a => a.asset.filename === stage.background?.filename);
      html += uiMarkup('<p class="form-note">已选中背景 · ') + esc(current?.title || (stage.background ? '已绑定背景' : '尚未放置背景')) + '</p><div class="placement-presets"><button data-background-step="-1"' + (options.length < 2 ? ' disabled' : '') + uiMarkup('>‹ 上一张背景</button><button data-background-step="1"') + (options.length < 2 ? ' disabled' : '') + uiMarkup('>下一张背景 ›</button></div><p class="form-note">') + (scope === 'all' ? '整个工作区' : '当前作品') + ' · ' + options.length + ' 张背景。' + (options.length < 2 ? '可切换到整个工作区，或添加更多背景。' : '左右循环切换，保留角色编排。') + '</p>';
    } else if (actor) {
      const variants = actorVariants(actor);
      if (variants.length) html += uiMarkup('<label class="field">表情 / 差分<select id="stage-variant">') + variants.map(v => '<option value="' + esc(v.id) + '"' + (v.asset.filename === actor.asset.filename ? ' selected' : '') + '>' + esc(v.variantLabel || v.title) + '</option>').join('') + '</select></label>';
      html += uiMarkup('<div class="placement-presets"><button data-position="25">居左</button><button data-position="50">居中</button><button data-position="75">居右</button></div><div class="transform-controls">');
      for (const [prop, label, min, max, step, factor] of [['x', '横向位置 %', 0, 100, 0.1, 1], ['y', '离底偏移 %', -30, 80, 0.1, 1], ['scale', '缩放比例 %', 25, 200, 0.01, 100], ['rotation', '旋转 °', -180, 180, 1, 1], ['opacity', '不透明度 %', 0, 100, 1, 100]]) {
        const value = Math.round((actor[prop] ?? 0) * factor * 100) / 100;
        html += '<label><span>' + label + '</span><input aria-label="' + label + '" type="number" data-transform="' + prop + '" data-factor="' + factor + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '"><input aria-label="' + label + '滑杆" type="range" data-transform="' + prop + '" data-factor="' + factor + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '"></label>';
      }
      html += '</div><div class="actor-buttons"><button id="actor-flip">' + (actor.flip ? '取消镜像' : '水平镜像') + uiMarkup('</button><button id="actor-front">置于前层</button><button id="actor-reset">重置变换</button><button id="actor-remove">移出舞台</button></div>');
    } else html += uiMarkup('<div class="empty">从素材画廊加入立绘，或在角色卡点击「在游戏中演示」。</div>');
    html += uiMarkup('<div class="divider"></div><h3>场景与声音</h3>');
    for (const k of (context().boot.capabilities?.textWorkspace?['background']:['background', 'bgm', 'sfx'])) {
      const a = stage[k], item = catalog.find(i => i.kind === k && i.asset.filename === a?.filename);
      html += '<div class="stage-media-slot"><span>' + labels[k] + '</span><strong>' + esc(item?.title || (a ? '已绑定素材' : '未放置')) + '</strong>' + (a ? '<button data-clear-slot="' + k + uiMarkup('">移除</button>') : '') + '</div>';
      if (k !== 'background') html += uiMarkup('<label class="volume-control">音量<input type="range" aria-label="') + labels[k] + '音量" data-volume="' + k + 'Volume" min="0" max="100" value="' + stage[k + 'Volume'] * 100 + '"></label>';
    }
    if(dialogueStyles())html+=uiMarkup('<div class="divider"></div><h3>对白框与文字 · 全局</h3><p class="form-note">一套设置覆盖整个作品，不需要逐句调整。</p><button id="global-dialogue-open" class="full">编辑全局对白样式</button><button id="font-library-button" class="full">维护字体库</button>');
    else {
    const transparency = Math.round((1 - (stage.dialogueOpacity ?? 0.94)) * 100), t = stage.typography || {};
    html += uiMarkup('<div class="divider"></div><h3>对白框与文字</h3><div class="transform-controls"><label><span>底板透明度 %</span><input id="dialogue-transparency-number" aria-label="对白框透明度数值" type="number" min="0" max="100" step="1" value="') + transparency + uiMarkup('"><input id="dialogue-transparency" aria-label="对白框透明度" type="range" min="0" max="100" step="1" value="') + transparency + '"></label></div>';
    html += uiMarkup('<div class="typography-controls"><label class="field">字体<select id="stage-font">') + fontList().map(f => '<option value="' + esc(f.id) + '"' + ((t.fontId || 'system') === f.id ? ' selected' : '') + '>' + esc(f.name) + (f.builtin ? ' · 内置' : '') + (f.archived ? ' · 已停用（当前镜头）' : '') + '</option>').join('') + uiMarkup('</select></label><button id="font-library-button" class="full">维护字体库</button>');
    for (const [id, label, min, max, step, value] of [['stage-font-size','字号',12,64,1,t.fontSize || 22],['stage-speaker-size','角色名字号',12,48,1,t.speakerSize || 20],['stage-font-weight','字重',100,900,100,t.weight || 400],['stage-line-height','行距',1,2.6,0.1,t.lineHeight || 1.8],['stage-letter-spacing','字间距',-1,8,0.5,t.letterSpacing || 0],['stage-stroke-width','描边宽度',0,3,0.1,t.strokeWidth || 0]]) html += '<label><span>' + label + '</span><input id="' + id + '" type="number" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '"></label>';
    html += uiMarkup('<div class="typography-color-grid"><label>正文颜色<input id="stage-text-color" type="color" value="') + (t.color || '#405048') + uiMarkup('"></label><label>角色名颜色<input id="stage-speaker-color" type="color" value="') + (t.speakerColor || '#5a8965') + uiMarkup('"></label><label>描边颜色<input id="stage-stroke-color" type="color" value="') + (t.strokeColor || '#ffffff') + '"></label></div><label class="checkbox-label"><input id="stage-italic" type="checkbox"' + (t.italic ? ' checked' : '') + uiMarkup('> 斜体</label><label class="field">对齐<select id="stage-text-align"><option value="left"') + ((t.align || 'left') === 'left' ? ' selected' : '') + uiMarkup('>左对齐</option><option value="center"') + (t.align === 'center' ? ' selected' : '') + uiMarkup('>居中</option><option value="right"') + (t.align === 'right' ? ' selected' : '') + uiMarkup('>右对齐</option></select></label><p class="form-note"><span id="typography-summary">') + esc(typographySummary({ ...t, fontId: t.fontId || 'system', fontSize: t.fontSize || 22, weight: t.weight || 400, lineHeight: t.lineHeight || 1.8 })) + uiMarkup('</span></p><p class="form-note">字号与字间距以 1280px 画布为基准，预览和导出按画面宽度缩放。</p><button id="typography-reset">重置文字样式</button></div><p class="form-note">0% 不透明，100% 完全透明。文字颜色、字体和排版会随镜头保存，回放与导出同步生效。</p>');
    }
    html += '<p class="form-note">'+(context().boot.capabilities?.textWorkspace?'在画面中调整背景、角色与排版，保存到当前镜头。声音请在「全文编排」中添加属性。':'音频可在素材卡试听；游戏中的音乐需点击「声音开启」。保存后，背景、角色与音乐沿用到后续镜头，音效仅在本镜头播放。')+'</p><button id="stage-save" class="primary full"' + (!context().frames[context().index] || !e.dirty ? ' disabled' : '') + uiMarkup('>保存到当前镜头</button><button id="stage-revert" class="full" style="margin-top:8px">还原已保存编排</button>');
    replacePanelHTML($('inspector-content'),html,'stage');
    document.querySelectorAll('[data-select-actor]').forEach(b => b.onclick = () => { selected = b.dataset.selectActor; redraw(); renderInspector(); });
    const snapControls=document.createElement('div');snapControls.className='snap-controls';const ref=actor&&previousActorMatch(actor,previousActors());snapControls.innerHTML='<label class="checkbox-label"><input id="actor-snap-enabled" type="checkbox"'+(snapEnabled?' checked':'')+uiMarkup('> 吸附到上一镜头（12px）</label><button id="actor-match-previous"')+(!ref?' disabled':'')+uiMarkup('>匹配上一镜头位置与大小</button><small>')+(!ref?uiText('上一镜头没有可匹配角色'):uiText('按角色身份匹配，保留当前素材；Alt 暂停吸附'))+'</small>';document.getElementById('inspector-content').prepend(snapControls);
    foldAssetSettings($('inspector-content'));
    $('actor-snap-enabled').onchange=e=>{snapEnabled=e.target.checked;recovery()?.write('stage-snap',{enabled:snapEnabled});snapGuides(actor);};
    $('actor-match-previous').onclick=()=>{if(!ref)return;checkpoint();for(const k of ['x','y','scale','rotation','flip'])actor[k]=ref[k]??(k==='rotation'?0:false);changed();toast(uiText('已匹配上一镜头位置与大小，可撤销'));};
    $('global-dialogue-open')?.addEventListener('click',()=>dialogueStyles().open());
    $('select-background').onclick = selectBackground;
    $('stage-font')?.addEventListener('change', event => updateTypography({ fontId: event.target.value }));
    const typemap = { 'stage-font-size':['fontSize','number'], 'stage-speaker-size':['speakerSize','number'], 'stage-font-weight':['weight','number'], 'stage-line-height':['lineHeight','number'], 'stage-letter-spacing':['letterSpacing','number'], 'stage-stroke-width':['strokeWidth','number'], 'stage-text-color':['color','string'], 'stage-speaker-color':['speakerColor','string'], 'stage-stroke-color':['strokeColor','string'], 'stage-italic':['italic','boolean'], 'stage-text-align':['align','string'] };
    for (const [id, [key, kindValue]] of Object.entries(typemap)) $(id)?.addEventListener('input', event => { if (kindValue === 'number' && (event.target.value === '' || !event.target.validity.valid)) return; updateTypography({ [key]: kindValue === 'number' ? Number(event.target.value) : kindValue === 'boolean' ? event.target.checked : event.target.value }); });
    $('typography-reset')?.addEventListener('click', () => { updateTypography(DEFAULT_TYPOGRAPHY); renderInspector(); });
    $('font-library-button')?.addEventListener('click', fontManager.open);
    for (const id of ['dialogue-transparency', 'dialogue-transparency-number']) if($(id))$(id).oninput = event => {
      const input = event.currentTarget; if (input.value === '' || !input.validity.valid) return;
      checkpoint(); entry.stage.dialogueOpacity = Math.round(100 - Number(input.value)) / 100;
      $('dialogue-transparency').value = input.value; $('dialogue-transparency-number').value = input.value;
      showDialogue = true; $('stage-dialogue-toggle').textContent = uiText('隐藏对白框'); changed(false);
    };
    $('stage-variant')?.addEventListener('change', safeAction(event => switchVariant(actor, actorVariants(actor).find(a => a.id === event.target.value))));
    document.querySelectorAll('[data-position]').forEach(b => b.onclick = () => { checkpoint(); actor.x = Number(b.dataset.position); changed(); });
    document.querySelectorAll('[data-transform]').forEach(el => el.oninput = () => {
      if (el.value === '' || !el.validity.valid) return;
      checkpoint(); actor[el.dataset.transform] = Number(el.value) / Number(el.dataset.factor);
      document.querySelectorAll('[data-transform="' + el.dataset.transform + '"]').forEach(other => { if (other !== el) other.value = el.value; }); changed(false);
    });
    for (const [id, fn] of [['actor-flip', () => actor.flip = !actor.flip], ['actor-front', () => { stage.actors.sort((a, b) => a.z - b.z); stage.actors.filter(a => a !== actor).forEach((a, i) => a.z = i); actor.z = stage.actors.length - 1; }], ['actor-reset', () => Object.assign(actor, { x: 50, y: 0, scale: 1, rotation: 0, opacity: 1, flip: false })], ['actor-remove', () => stage.actors = stage.actors.filter(a => a.id !== selected)]]) $(id)?.addEventListener('click', () => { checkpoint(); fn(); changed(); });
    document.querySelectorAll('[data-clear-slot]').forEach(b => b.onclick = () => { checkpoint(); stage[b.dataset.clearSlot] = null; changed(); });
    document.querySelectorAll('[data-volume]').forEach(el => el.oninput = () => { checkpoint(); stage[el.dataset.volume] = Number(el.value) / 100; changed(false); });
    $('stage-edit-cast').disabled=!context().frames[context().index];
    $('stage-edit-cast').onclick=()=>{
      const c=context(),f=c.frames[c.index];if(!f)return;
      const cast=f.scene.cast??[...new Set(f.scene.lines.map(l=>l.speaker))].map(characterId=>({characterId}));
      openModal(uiText('镜头出场人物 · ')+f.scene.title,uiMarkup('<p class="form-note">包含在场但不说话的人；取消画外音角色。全部取消可制作空镜。已有手工编排请在保存名单后点击「按镜头出场名单自动放置」。</p><label><input id="cast-infer" type="checkbox"')+(f.scene.cast==null?' checked':'')+uiMarkup('> 随对白自动推导</label><div id="cast-people">')+c.project.characters.map(person=>{const cue=cast.find(v=>v.characterId===person.id);return '<div class="field"><label><input type="checkbox" data-cast-person="'+person.id+'"'+(cue?' checked':'')+'> '+esc(person.name)+'</label><select data-cast-position="'+person.id+'" aria-label="'+esc(person.name)+'站位">'+[['auto','自动站位'],['left','左侧'],['center','中央'],['right','右侧']].map(([v,label])=>'<option value="'+v+'"'+((cue?.position||'auto')===v?' selected':'')+'>'+label+'</option>').join('')+'</select><select data-cast-variant="'+person.id+'" aria-label="'+esc(person.name)+'差分">'+[{id:'',label:uiText('原始立绘')},...(person.portraitVariants||[])].map(v=>'<option value="'+esc(v.id)+'"'+((cue?.variantId||'')===v.id?' selected':'')+'>'+esc(v.label)+'</option>').join('')+'</select></div>';}).join('')+uiMarkup('</div><button id="cast-save" class="primary">保存出场名单</button>'));
      const sync=()=>{for(const input of $('cast-people').querySelectorAll('input,select'))input.disabled=$('cast-infer').checked;};$('cast-infer').onchange=sync;sync();
      $('cast-save').onclick=safeAction(async()=>{
        const cast=$('cast-infer').checked?null:[...$('cast-people').querySelectorAll('[data-cast-person]:checked')].map(el=>({characterId:el.dataset.castPerson,position:document.querySelector('[data-cast-position="'+el.dataset.castPerson+'"]').value,variantId:document.querySelector('[data-cast-variant="'+el.dataset.castPerson+'"]').value}));
        const project=await api('/projects/'+c.project.id+'/edit',{revision:c.project.revision,sessionId:c.sessionId,turnId:f.id,patch:{cast}});onProject(project);$('modal').close();redraw();toast(uiText('镜头出场名单已保存'));
      });
    };
    $('stage-auto-cast').onclick = () => {
      const c=context(),f=c.frames[c.index];if(!f)return;
      const automatic=resolveStage(c.frames.map((item,i)=>i===c.index?{...item,composition:null,assets:{...item.assets,portrait:null}}:item),c.index,undefined,undefined,c.project.characters);
      checkpoint();e.stage.actors=automatic.actors;e.stage.missingCharacters=automatic.missingCharacters;selected='';changed();toast(uiText('已按镜头重新放置角色，保存后生效'));
    };
    $('stage-save').onclick = safeAction(save);
    $('stage-revert').onclick = () => { recovery()?.remove('stage:' + activeKey); drafts.delete(activeKey); entry = null; ensure(); changedWithoutDirty(); toast(uiText('已还原镜头的保存状态')); };
  }
  function changedWithoutDirty() { redraw(); renderInspector(); renderGrid(); updateBar(); }
  function updateTypography(patch) { const e = ensure(); checkpoint(); e.stage.typography = { ...DEFAULT_TYPOGRAPHY, ...(e.stage.typography || {}), ...patch }; showDialogue = true; $('stage-dialogue-toggle').textContent = uiText('隐藏对白框'); fontFaces(); changed(false); if ($('typography-summary')) $('typography-summary').textContent = typographySummary(e.stage.typography); }
  function pendingDrafts() {
    const c=context(),result=[];
    for(const session of c.project.sessions)for(const frame of session.frames){
      const key=[c.project.id,session.id,frame.id].join('/'),memory=drafts.get(key),saved=recovery()?.read('stage:'+key);
      const d=memory?.dirty?memory:saved?.stage?{stage:saved.stage,dirty:true}:null;
      if(d)result.push({key,sessionId:session.id,turnId:frame.id,title:frame.scene.title,stage:copy(d.stage)});
    }
    return result;
  }
  async function saveDraft(d) {
    const c=context(),p=await api('/projects/'+c.project.id+'/compose',{revision:c.project.revision,sessionId:d.sessionId,turnId:d.turnId,composition:d.stage});
    const current=drafts.get(d.key);
    if(!current||JSON.stringify(current.stage)===JSON.stringify(d.stage)){recovery()?.remove('stage:'+d.key);drafts.delete(d.key);if(activeKey===d.key)entry=null;}
    if(context().project.id===p.id)onProject(p);
  }
  async function save() {
    const c=context(),turn=c.frames[c.index];if(!turn)throw Error(uiText('先手写或生成一个镜头，再保存舞台'));
    const snapshot=copy(ensure().stage);await saveDraft({key:activeKey,sessionId:c.sessionId,turnId:turn.id,stage:snapshot});
    changedWithoutDirty();toast(uiText('舞台已保存到「')+turn.scene.title+uiText('」，回放与导出会使用相同编排'));await refresh();
  }
  async function saveAll(){for(const d of pendingDrafts())await saveDraft(d);changedWithoutDirty();await refresh();}
  function updateBar() {
    if (!$('stage-draft-status')) return;
    $('stage-draft-status').textContent = ensure().dirty ? (entry.persisted ? uiText('草稿已自动保留 · 刷新可恢复 · 待应用到镜头') : uiText('草稿未能保留，请勿关闭页面')) : uiText('当前镜头 · 已保存编排');
    if($('stage-scale-quick')){const a=entry.stage.actors.find(a=>a.id===selected),ref=a&&previousActorMatch(a,previousActors()),select=$('stage-scale-actor');select.innerHTML=uiMarkup('<option value="">选择舞台角色</option>')+entry.stage.actors.map(a=>'<option value="'+a.id+'">'+esc(a.label)+' · '+(a.scale*100).toFixed(2)+'%</option>').join('');select.value=a?.id||'';const input=$('stage-scale-value');input.disabled=!a;if(document.activeElement!==input)input.value=a?(a.scale*100).toFixed(2):'';$('stage-scale-match').disabled=!ref;$('stage-scale-previous').textContent=ref?uiText('上一镜头 ')+(ref.scale*100).toFixed(2)+'%':uiText('上一镜头无匹配角色');$('stage-quick-save').disabled=!entry.dirty||!context().frames[context().index];}
    $('stage-undo').disabled = !entry.undo.length; $('stage-redo').disabled = !entry.redo.length;
    if ($('stage-save')) $('stage-save').disabled = !entry.dirty || !context().frames[context().index];
  }
  function history(direction) {
    const e = ensure(), src = direction === 'undo' ? e.undo : e.redo, dst = direction === 'undo' ? e.redo : e.undo;
    if (!src.length) return; dst.push(copy(e.stage)); e.stage = src.pop(); e.dirty = true; changed();
  }
  function drawActors(stage, speaker) {
    fontFaces();
    const editable = context().pane==='stage' && context().mode !== 'replay';
    $('dialogue').style.cssText = dialogueStyle(stage.dialogueOpacity,stage.backgroundColor,stage.panel,stage.uiScale);
    $('dialogue-text').style.cssText = stage.typography ? typographyStyle(stage.typography,false,stage.uiScale) : '';
    $('speaker-name').style.cssText = stage.typography ? typographyStyle(stage.typography, true,stage.uiScale) : '';
    dialogueStyles()?.mount?.();
    portraitStage.render(stage.actors,{models:context().project?.live2dModels,enabled:context().dynamicPortraits!==false&&!['ui','live2d'].includes(context().pane)&&!document.querySelector('.publish-preview'),speaker,selected,editable,className:'stage-actor'});
    $('stage').classList.toggle('stage-editable', editable);snapGuides(editable?stage.actors.find(a=>a.id===selected):null);
    // Put controls above every sprite without changing the sprites' saved order.
    document.querySelectorAll('.stage-actor .actor-handle,.stage-actor .actor-name').forEach(el => el.remove());
    if (editable) renderGizmo(stage);
    else { document.querySelector('.stage-gizmo')?.remove(); document.querySelector('.background-gizmo')?.remove(); }
    $('stage').classList.toggle('dialogue-hidden', editable && !showDialogue);
    updateBar();
  }
  function renderGizmo(stage) {
    document.querySelector('.stage-gizmo')?.remove();
    document.querySelector('.background-gizmo')?.remove();
    if (selected === 'background') {
      const options = backgrounds(), index = options.findIndex(a => a.asset.filename === stage.background?.filename);
      const overlay = document.createElement('div'); overlay.className = 'background-gizmo';
      const disabled = options.length < 2 ? ' disabled' : '';
      overlay.innerHTML = uiMarkup('<button type="button" class="background-arrow previous" data-background-step="-1" aria-label="上一张背景" title="上一张背景"') + disabled + uiMarkup('>‹</button><span class="background-caption">背景 · ') + esc(index >= 0 ? options[index].title : uiText('未在当前素材范围')) + ' · ' + (index + 1) + '/' + options.length + uiMarkup('</span><button type="button" class="background-arrow next" data-background-step="1" aria-label="下一张背景" title="下一张背景"') + disabled + '>›</button>';
      $('stage').append(overlay); return;
    }
    const a = stage.actors.find(a => a.id === selected);
    if (a) {
      const gizmo = document.createElement('div'); gizmo.className = 'stage-gizmo'; gizmo.dataset.stageGizmo = a.id;
      gizmo.innerHTML = '<span class="actor-name">' + esc(a.label) + uiMarkup('</span><button class="actor-handle rotate" data-handle="rotate" aria-label="旋转 ') + esc(a.label) + uiMarkup('" title="拖动旋转">↻</button><button class="actor-handle scale" data-handle="scale" aria-label="缩放 ') + esc(a.label) + uiMarkup('" title="拖动缩放">↗</button>');
      if (actorVariants(a).length > 1) gizmo.innerHTML += uiMarkup('<button type="button" class="actor-variant-arrow previous" data-variant-step="-1" aria-label="上一张差分" title="上一张差分（循环切换）">‹</button><button type="button" class="actor-variant-arrow next" data-variant-step="1" aria-label="下一张差分" title="下一张差分（循环切换）">›</button>');
      $('stage-actors').append(gizmo); updateGizmo();
      const img = document.querySelector('[data-stage-actor="' + a.id + '"] img'); if (!img.complete) img.onload = updateGizmo;
    }
  }
  function updateGizmo() {
    const gizmo = document.querySelector('.stage-gizmo'); if (!gizmo || !entry) return;
    const a = entry.stage.actors.find(a => a.id === gizmo.dataset.stageGizmo); if (!a) return;
    const img = document.querySelector('[data-stage-actor="' + a.id + '"] img'), ratio = img?.naturalWidth && img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
    gizmo.style.cssText = actorStyle(a) + ';opacity:1;z-index:30;width:' + ($('stage-actors').clientHeight * a.scale * 0.92 * ratio) + 'px';
  }
  new ResizeObserver(updateGizmo).observe($('stage'));
  const alphaMasks = new Map();
  function pickActor(event) {
    const rect = $('stage-actors').getBoundingClientRect();
    // Transparent margins must not steal clicks from another character behind.
    return [...ensure().stage.actors].reverse().sort((a, b) => b.z - a.z).find(a => {
      const img = document.querySelector('[data-stage-actor="' + a.id + '"] img'); if (!img?.naturalWidth) return false;
      const height = rect.height * a.scale * .92, width = height * img.naturalWidth / img.naturalHeight;
      const dx = event.clientX - rect.left - rect.width * a.x / 100, dy = event.clientY - rect.top - rect.height * (1 - a.y / 100);
      const angle = (a.rotation || 0) * Math.PI / 180;
      let u = (Math.cos(angle) * dx + Math.sin(angle) * dy) / width + .5;
      const v = (-Math.sin(angle) * dx + Math.cos(angle) * dy) / height + 1;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
      if (a.flip) u = 1 - u;
      if (!alphaMasks.has(a.asset.filename)) {
        const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = Math.max(1, Math.round(256 * img.naturalHeight / img.naturalWidth));
        const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        alphaMasks.set(a.asset.filename, { width: canvas.width, height: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data });
      }
      const mask = alphaMasks.get(a.asset.filename), x = Math.min(mask.width - 1, Math.floor(u * mask.width)), y = Math.min(mask.height - 1, Math.floor(v * mask.height));
      return mask.data[(y * mask.width + x) * 4 + 3] > 12;
    });
  }
  $('stage-actors').addEventListener('pointerdown', event => {
    if (context().pane !== 'stage' || event.button !== 0) return;
    if (event.target.closest('[data-variant-step]')) return;
    const handle = event.target.closest('[data-handle]');
    const actorId = handle ? handle.closest('[data-stage-gizmo]')?.dataset.stageGizmo : pickActor(event)?.id;
    const node = actorId && document.querySelector('[data-stage-actor="' + actorId + '"]'); if (!node) return;
    event.preventDefault(); selected = node.dataset.stageActor;
    ensure(); const actor = entry.stage.actors.find(a => a.id === selected); if (!actor) return;
    document.querySelectorAll('[data-stage-actor]').forEach(n => n.classList.toggle('selected', n === node));
    const mode = event.target.closest('[data-handle]')?.dataset.handle || 'move';
    renderInspector(); renderGizmo(entry.stage); node.focus({ preventScroll: true });
    gesture = { actor, start: copy(actor), from: { x: event.clientX, y: event.clientY }, rect: $('stage').getBoundingClientRect(), node, mode, moved: false, pointerId: event.pointerId };
    node.setPointerCapture(event.pointerId);
  });
  $('stage').addEventListener('pointerdown', event => {
    if (context().pane !== 'stage' || context().mode === 'replay' || event.button !== 0 || event.defaultPrevented || event.target.closest('button,#dialogue,#stage-empty')) return;
    selectBackground();
  });
  document.addEventListener('click', safeAction(event => {
    const button = event.target.closest('[data-background-step]');
    if (!button || button.disabled || context().pane !== 'stage' || context().mode === 'replay') return;
    event.preventDefault(); event.stopPropagation();
    const e = ensure(), options = backgrounds(); if (options.length < 2) return;
    const index = options.findIndex(a => a.asset.filename === e.stage.background?.filename), step = Number(button.dataset.backgroundStep);
    const next = index < 0 ? (step > 0 ? 0 : options.length - 1) : (index + step + options.length) % options.length;
    const onStage = !!button.closest('.background-gizmo');
    checkpoint(); e.stage.background = copy(options[next].asset); selected = 'background'; changed();
    document.querySelector((onStage ? '.background-gizmo' : '#inspector-content') + ' [data-background-step="' + step + '"]')?.focus({ preventScroll: true });
  }));
  $('stage-actors').addEventListener('click', safeAction(event => {
    const button = event.target.closest('[data-variant-step]');
    if (!button || context().pane !== 'stage' || context().mode === 'replay') return;
    event.preventDefault(); event.stopPropagation();
    const actor = ensure().stage.actors.find(a => a.id === button.closest('[data-stage-gizmo]')?.dataset.stageGizmo);
    if (!actor) return;
    const variants = actorVariants(actor); if (variants.length < 2) return;
    const step = Number(button.dataset.variantStep), index = variants.findIndex(v => v.asset.filename === actor.asset.filename);
    const next = index < 0 ? (step > 0 ? 0 : variants.length - 1) : (index + step + variants.length) % variants.length;
    switchVariant(actor, variants[next]);
    document.querySelector('[data-variant-step="' + step + '"]')?.focus({ preventScroll: true });
  }));
  $('stage-actors').addEventListener('pointermove', event => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (!gesture.moved) { if (Math.hypot(event.clientX - gesture.from.x, event.clientY - gesture.from.y) < 2) return; checkpoint(); gesture.moved = true; }
    Object.assign(gesture.actor, transformActor(gesture.start, gesture.mode, gesture.from, { x: event.clientX, y: event.clientY }, gesture.rect));
    const snapped=gesture.mode==='move'&&snapEnabled&&!event.altKey?snapActorPosition(gesture.actor,previousActorMatch(gesture.actor,previousActors()),gesture.rect):{actor:gesture.actor,axes:[]};Object.assign(gesture.actor,snapped.actor);snapGuides(gesture.actor,snapped.axes);
    gesture.node.style.cssText = actorStyle(gesture.actor); persistDraft(); updateGizmo(); updateBar();
    $('stage-transform-readout').textContent = 'X ' + gesture.actor.x.toFixed(1) + '% · Y ' + gesture.actor.y.toFixed(1) + '% · ' + (gesture.actor.scale * 100).toFixed(2) + '% · ' + (gesture.actor.rotation || 0).toFixed(1) + '°';
  });
  function finish(event) { if (!gesture || event.pointerId !== gesture.pointerId) return; const g = gesture; gesture = null; if (g.node.hasPointerCapture(event.pointerId)) g.node.releasePointerCapture(event.pointerId); if (g.moved) changed(); else changedWithoutDirty(); }
  $('stage-actors').addEventListener('pointerup', finish); $('stage-actors').addEventListener('pointercancel', finish);
  $('stage-actors').addEventListener('keydown', event => {
    if (context().pane !== 'stage' || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete'].includes(event.key)) return;
    const actor = ensure().stage.actors.find(a => a.id === event.target.closest('[data-stage-actor]')?.dataset.stageActor); if (!actor) return;
    event.preventDefault(); event.stopPropagation(); checkpoint(); const step = event.shiftKey ? 5 : 1;
    if (event.key === 'Delete') entry.stage.actors = entry.stage.actors.filter(a => a !== actor);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') actor.x = clamp(actor.x + (event.key === 'ArrowLeft' ? -step : step), 0, 100);
    else actor.y = clamp(actor.y + (event.key === 'ArrowDown' ? -step : step), -30, 80);
    changed(); document.querySelector('[data-stage-actor="' + actor.id + '"]')?.focus({ preventScroll: true });
  });
  $('stage-undo').onclick = () => history('undo'); $('stage-redo').onclick = () => history('redo');
  $('stage-dialogue-toggle').onclick = () => { showDialogue = !showDialogue; $('stage-dialogue-toggle').textContent = showDialogue ? uiText('隐藏对白框') : uiText('显示对白框'); redraw(); };
  function effectFrames(sessionId){const c=context(),session=c.project.sessions.find(s=>s.id===sessionId);return draftFrames({...c,sessionId,frames:session.frames});}
  function acceptEffectStage(sessionId,turnId,stage){const k=[context().project.id,sessionId,turnId].join('/'),d=drafts.get(k),saved=recovery()?.read('stage:'+k);if(JSON.stringify(d?.stage||saved?.stage)===JSON.stringify(stage)){drafts.delete(k);recovery()?.remove('stage:'+k);if(activeKey===k)entry=null;}}
  function focusLibrary() {
    scope = 'project';
    folder = kind = character = chapter = shot = usage = 'all';
    query = '';
    if ($('asset-search')) $('asset-search').value = '';
    groupLimits.clear();
    batchAssets.clear();
  }
  return { focusLibrary, ensureCatalog, removeAssets:async ids=>{await refresh();return removeAssets(ids);},effectFrames,acceptEffectStage, pendingDrafts, saveAll, save, selectKind:value=>{kind=value;folder='all';}, sidebar, mountSidebar, mount, renderInspector, refresh, drawActors, libraryTarget:()=>({folder:folder==='all'?'common':folder,kind:kind==='all'?'background':kind}), stage: () => {const c=context(),base=ensure(),list=['replay','live'].includes(c.mode)?c.frames:draftFrames(c),style=['replay','live'].includes(c.mode)?c.project.dialogueStyle:dialogueStyles()?.value()||c.project.dialogueStyle,audio=resolveStage(list,c.index,c.line,style,c.project.characters);return ['replay','live'].includes(c.mode)||!base.dirty?audio:{...base.stage,...(style?{dialogueOpacity:style.dialogueOpacity,typography:style.typography,backgroundColor:style.backgroundColor,panel:style.panel,uiScale:style.uiScale,controls:style.controls}:{}),bgm:audio.bgm,bgmVolume:audio.bgmVolume,sfx:audio.sfx,sfxCueKey:audio.sfxCueKey,audioEffects:audio.audioEffects};}, isDirty: () => !['replay','live'].includes(context().mode) && ensure().dirty,
    async previewCharacter(character, variantId) { await refresh(); const item = catalog.find(a => a.kind === 'portrait' && a.characterId === character.id && (a.variantId || '') === variantId && a.references.some(r => r.type === 'character' && r.projectId === context().project.id)); if (!item) throw new Error(uiText('此角色还没有可用立绘')); useAsset(item); }
  };
}
