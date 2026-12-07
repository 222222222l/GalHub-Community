import {openAssetDependencies} from './asset-dependency-panel.mjs';
import {uiMarkup, uiText} from './ui-text.mjs';
import {imageCandidates, openCandidateAdoption} from './candidate-adoption.mjs';
import {defaultWorkflow,workflowOptions} from './workflow-selection.mjs';
import {uiTemplatesForWorkflow} from './ui-workflow-prompts.mjs';
import {buildGallery} from './gallery.mjs';
import {createAssetEditCanvas} from './asset-edit-canvas.mjs';
import {createAssetRefinery} from './asset-refinery.mjs';
import {workbenchGroups,workbenchKinds} from './workbench-catalog.mjs';
import {createGraphSplitter,moveWorkspaceElements} from './workspace-splitter.mjs';
import {openGalleryEditor} from './gallery-editor.mjs';
import {createImageLayoutEditor} from './image-layout-editor.mjs';
import {emptyImageLayout} from './image-layout.mjs';
import { uuid } from './uuid.mjs';
import { UI_ACTIONS, screenActions, normalizeGameUI, placeUIElement, transformUIElement, traditionalUITemplate,makeSpeakerElement,UI_SCREENS,MENU_SCREENS,menuUITemplate,GAMEPLAY_PANEL_PRESETS,GAMEPLAY_PANEL_LAYOUTS,GAMEPLAY_PANEL_ORNAMENTS,defaultGameplayStyle } from './ui-config.mjs';
import { GALGAME_UI_PRESETS, makeGalgameUIDesignPreset, makeGalgameUIDialogueStyle } from './ui-design-presets.mjs';
import { UI_STYLE_RECIPES } from './ui-prompts.mjs';
import { mountGameUI } from './game-ui-player.mjs';
import { mountImageCrop } from './image-crop.mjs';
import {menuComponent,menuComponentElements,replaceUIAssets,arrangeUIElements} from './ui-menu-components.mjs';
import {mountUICanvasSelection} from './ui-canvas-selection.mjs';
import {replacePanelHTML} from './panel-state.mjs';
import {openUISkinEditor} from './ui-skin-editor.mjs';
const $ = id => document.getElementById(id);
const copy = value => structuredClone(value);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const field = (label, id, value, type = 'text', extra = '') => '<label class="field">' + esc(uiText(label)) + '<input id="' + id + '" type="' + type + '" value="' + esc(value) + '" ' + extra + '></label>';

export function createUIEditor({ context, recovery = () => null, api, toast, onProject, redraw, openModal, closeModal, dialogueStyles=()=>null,removeAssets=async()=>{throw Error(uiText('素材移除服务未接入'));} }) {
  const drafts = new Map();
  let layoutMode=false,workbenchSplitter=null,restoreWorkbench=null,compositionObserver=null,settingsTab='reading',arrangeColumns=3,arrangeGap=2;
  const layoutEditor=createImageLayoutEditor({context,cover:()=>ensure().config.title?.background,value:()=>ensure().config.imageLayout,change:(fn,render=true)=>change(d=>{d.config.imageLayout||=emptyImageLayout();fn(d.config.imageLayout);},render),save,redraw,api,toast,openModal});
  if(!document.querySelector('link[href="/image-layout.css"]'))document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/image-layout.css">');
  let assets = [], assetProjects=[], assetScope='current', assetKind='all', assetQuery='', loaded = false, loading = null, canvasGestures = null;
  let processorFilter;
  const activeProcessorFilter = () => processorFilter?.projectId === context().project?.id ? processorFilter : undefined;
  const assetOpen=new Map(),assetLimits=new Map(),assetSelection=new Set();let assetSelectionProject='';
  function syncAssetSelection(){const id=context().project?.id;if(assetSelectionProject!==id){assetSelection.clear();assetSelectionProject=id;}for(const id of assetSelection)if(!assets.some(a=>a.id===id&&a.references.some(r=>r.projectId===assetSelectionProject)))assetSelection.delete(id);}
  const refinery=createAssetRefinery({context,api,onProject,refresh,toast,useImage:item=>add(item)});
  const canAdopt = id => imageCandidates(context().project).has(id);
  const adopt = (id, source) => openCandidateAdoption(id,{context,api,openModal,onProject,redraw,refresh},source);
  const editCanvas=createAssetEditCanvas({context,api,onProject,refinery,items:()=>assets,toast,canAdopt,adopt,refresh,showDependencies:()=>openAssetDependencies({context,api,openModal})});
  let catalogRequest=0;
  function syncProcessors(catalog){
    refinery.setCapabilities(catalog);
    const list=$('ui-assets-groups');if(list){replacePanelHTML(list,assetGroupsHtml(),'ui-assets');mountAssets();}
    editCanvas.render();
    const composite=$('ui-save-composite');
    if(composite){composite.disabled=!refinery.available({kind:'ui'});composite.title=composite.disabled?uiText('从工坊安装图像精修插件以导出图片编排'):'';}
  }
  async function loadProcessors(){
    const request=++catalogRequest;
    try{const catalog=await api('/plugins');if(request===catalogRequest)syncProcessors(catalog);}
    catch(error){if(request===catalogRequest){syncProcessors({plugins:[]});toast(uiText('无法读取素材插件：')+error.message,true);}}
  }
  function syncPluginCatalog(catalog) {
    ++catalogRequest;
    syncProcessors(catalog);
  }
  for (const name of ['workshop-plugins-changed','workshop-plugins-catalog-read']) {
    window.addEventListener(name,event=>syncPluginCatalog(event.detail));
  }
  window.addEventListener('workshop-plugin-removing',event=>{if(refinery.hasPluginDraft(event.detail))event.preventDefault();});
  if(!document.querySelector('link[href="/asset-edit-canvas.css"]'))document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/asset-edit-canvas.css">');
  if(!document.querySelector('link[href="/asset-workbench.css"]'))document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/asset-workbench.css">');
  function ensure() {
    const p = context().project;
    if (!drafts.has(p.id)) {
      const saved = recovery()?.read('ui-draft:' + p.id);
      drafts.set(p.id, { config: normalizeGameUI(saved?.config?.screens ? saved.config : p.gameUI, { migrateLegacy: false }), base: saved?.base || JSON.stringify(p.gameUI), dialogueStyle:saved?.dialogueStyle||null, baseStyle:saved?.baseStyle||JSON.stringify(p.dialogueStyle), revision: saved?.revision ?? p.revision, dirty: !!saved?.config?.screens, screen: Object.hasOwn(UI_SCREENS,saved?.screen)?saved.screen:'title', selected: '', undo: [], redo: [] });
    }
    const d = drafts.get(p.id), current = JSON.stringify(p.gameUI);
    if (current === d.base) d.revision = p.revision;
    else if (!d.dirty) { d.config = normalizeGameUI(p.gameUI, { migrateLegacy: false }); d.base = current; d.revision = p.revision; }
    return d;
  }
  const elements = () => { const d = ensure(); return d.config.screens[d.screen].elements; };
  const selected = () => elements().find(e => e.id === ensure().selected);
  const safe = fn => async event => { try { await fn(event); } catch (error) { toast(error.message, true); } };
  function persist() { const d = ensure(); if (d.dirty) recovery()?.write('ui-draft:' + context().project.id, { config: d.config, base: d.base, revision: d.revision, screen: d.screen,dialogueStyle:d.dialogueStyle,baseStyle:d.baseStyle }); }
  function change(fn,render=true) { const d = ensure(); d.undo.push({config:copy(d.config),dialogueStyle:copy(d.dialogueStyle)}); if (d.undo.length > 60) d.undo.shift(); d.redo = []; fn(d); d.dirty = true; persist(); if(render)redraw(); }
  function history(direction) { const d = ensure(), from = d[direction], to = d[direction === 'undo' ? 'redo' : 'undo']; if (!from.length) return; to.push({config:copy(d.config),dialogueStyle:copy(d.dialogueStyle)});const restored=from.pop();d.config=restored.config;d.dialogueStyle=restored.dialogueStyle; d.dirty = true; persist(); redraw(); }
  async function save() {
    const d = ensure(), projectId = context().project.id;
    const config = copy(d.config), snapshot = JSON.stringify(config);
    if(d.base!==JSON.stringify(context().project.gameUI))throw Error(uiText('游戏 UI 已被其他操作修改，请先检查当前 UI 草稿'));
    if(d.dialogueStyle&&d.baseStyle!==JSON.stringify(context().project.dialogueStyle))throw Error(uiText('全局对白样式已改变，请重新套用预设或撤销预设改动'));
    const savedStyle=JSON.stringify(d.dialogueStyle);
    const p = await api('/projects/' + projectId + '/ui', { revision: context().project.revision, config,...(d.dialogueStyle?{dialogueStyle:d.dialogueStyle}:{}) });
    d.baseStyle=JSON.stringify(p.dialogueStyle);
    d.base = JSON.stringify(p.gameUI); d.revision = p.revision;
    if (snapshot === JSON.stringify(d.config)&&savedStyle===JSON.stringify(d.dialogueStyle)) { d.config = normalizeGameUI(p.gameUI); d.dirty = false;d.dialogueStyle=null; recovery()?.remove('ui-draft:' + projectId); }
    if (context().project.id === projectId) { onProject(p); persist(); redraw(); }
    toast(uiText('所有 UI 与子界面已保存'));
  }
  function selectionIds(){const d=ensure(),visible=elements().filter(e=>e.visible&&(!menuComponent(e.action)?.tab||menuComponent(e.action).tab===settingsTab));const ids=new Set(d.multi||[d.selected]);d.multi=visible.filter(e=>ids.has(e.id)).map(e=>e.id);if(!d.multi.includes(d.selected))d.selected=d.multi.at(-1)||'';return d.multi;}
  function select(id,event) { const d=ensure();if(event&&(event.ctrlKey||event.metaKey||event.shiftKey)){d.multi=selectionIds().includes(id)?d.multi.filter(key=>key!==id):[...d.multi,id];d.selected=d.multi.at(-1)||'';}else{d.selected=id;d.multi=id?[id]:[];}drawCanvas();inspect(); }
  function setScreen(screen){if(!Object.hasOwn(UI_SCREENS,screen))return;layoutMode=false;layoutEditor.reset();const d=ensure();d.screen=screen;d.selected='';d.multi=[];if(MENU_SCREENS.includes(screen)&&!elements().length){change(d=>{d.config.screens[screen].elements=menuUITemplate(screen,{slots:d.config.menus.slots});d.selected=d.config.screens[screen].elements[3]?.id||'menu-heading';d.multi=[d.selected];});return;}if(MENU_SCREENS.includes(screen)&&elements().some(e=>e.visible&&e.action==='menu-content')&&!elements().some(e=>menuComponent(e.action))){addComponents();toast(uiText('旧子界面已转为独立组件草稿，可自由编排或撤销'));return;}persist();redraw();}
  const menuDestination=action=>action==='load'||action==='save'?'save':action?.startsWith('gallery')?'gallery':['settings','credits'].includes(action)?action:null;
  function componentInspector(d,e){
    const count=selectionIds().length;let html=uiMarkup('<section class="ui-selection-tools"><p class="form-note">Ctrl + 点击多选；Ctrl + 拖动框选，空白处可直接框选。Esc 取消。</p>');
    if(d.screen==='settings')html+=uiMarkup('<label class="field">设置分栏<select id="ui-settings-tab">')+[['reading','阅读'],['sound','声音'],['display','显示']].map(([id,label])=>'<option value="'+id+'"'+(settingsTab===id?' selected':'')+'>'+label+'</option>').join('')+'</select></label>';
    const missing=menuComponentElements(d.screen,{slots:d.config.menus.slots}).filter(c=>!elements().some(el=>el.action===c.action));
    if(MENU_SCREENS.includes(d.screen)&&missing.length)html+=uiMarkup('<button id="ui-components-restore" class="full">恢复缺失控件（')+missing.length+uiMarkup(' 项）</button>');
    if(d.screen==='ingame')html+=uiMarkup('<button id="ui-speaker-edit" class="full">选择角色名字框</button>');
    if(count){html+=uiMarkup('<h4>已选 ')+count+uiMarkup(' 项</h4><button id="ui-selection-skin" class="full primary">替换选中项底板 / 状态图</button><button id="ui-selection-upload" class="full">导入图片替换选中项底板</button>');}
    if(count>1)html+=uiMarkup('<section class="ui-align-tools"><h4>对齐与排列</h4><div class="ui-add-tools">')+[['left','左对齐'],['right','右对齐'],['top','顶对齐'],['bottom','底对齐'],['center-x','水平居中'],['center-y','垂直居中'],['distribute-x','水平均分'],['distribute-y','垂直均分']].map(([id,label])=>'<button data-ui-arrange="'+id+'"'+(id.startsWith('distribute')&&count<3?' disabled':'')+'>'+label+'</button>').join('')+uiMarkup('</div><details><summary>排成网格</summary><div class="form-grid">')+field('列数','ui-arrange-columns',arrangeColumns,'number','min="1" max="6"')+field('间距 %','ui-arrange-gap',arrangeGap,'number','min="0" max="10" step="0.5"')+uiMarkup('</div><button data-ui-arrange="grid">应用网格排列</button></details></section><button id="ui-selection-delete" class="full">删除选中 ')+count+uiMarkup(' 项</button>');
    if(e&&count===1){if(['title','ingame'].includes(d.screen)&&menuDestination(e.action))html+=uiMarkup('<button id="ui-edit-submenu" class="primary full">编排此按钮打开的子界面</button>');
      if(menuComponent(e.action)){const style=e.componentStyle||{};html+=uiMarkup('<details open><summary>组件外观与内部间距</summary><div class="form-grid">')+field('组件底色','ui-comp-background',style.background||d.config.theme.button,'color')+field('边框颜色','ui-comp-borderColor',style.borderColor||d.config.theme.accent,'color')+[['padding','内边距',0,40,8],['radius','圆角',0,60,7],['borderWidth','边框宽',0,10,1],...(menuComponent(e.action)?.type==='range'?[['trackHeight','轨道高度',2,40,8],['thumbSize','滑块尺寸',8,80,20]]:[]),...(e.action==='gallery-card'?[['columns','列表列数',1,6,3],['gap','卡片间距',0,60,12],['imageHeight','缩略图高度',60,600,220]]:[])].map(([key,label,min,max,value])=>field(label,'ui-comp-'+key,style[key]??value,'number','min="'+min+'" max="'+max+'"')).join('')+'</div></details>';}
    }return html+'</section>';
  }
  function skinEditor(){const d=ensure(),ids=selectionIds();if(!ids.length)return;openUISkinEditor({config:d.config,project:context().project,assets,selected:{screen:d.screen,ids},openModal,closeModal,change,onClose:redraw});}
  function addComponents(){change(d=>{const legacy=elements().find(e=>e.visible&&e.action==='menu-content'),missing=menuComponentElements(d.screen,{slots:d.config.menus.slots}).filter(c=>!elements().some(e=>e.action===c.action));if(legacy)for(const e of missing){Object.assign(e,{x:Math.max(0,legacy.x+(e.x-10)/80*legacy.width),y:Math.max(0,legacy.y+(e.y-23)/66*legacy.height),width:e.width/80*legacy.width,height:e.height/66*legacy.height});e.width=Math.min(e.width,100-e.x);e.height=Math.min(e.height,100-e.y);}if(legacy?.asset)elements().push({...copy(legacy),id:'ui-'+uuid(),action:null,label:''});elements().push(...missing);for(const e of elements())if(e.action==='menu-content')e.visible=false;d.selected=missing.find(c=>!menuComponent(c.action)?.tab||menuComponent(c.action)?.tab===settingsTab)?.id||d.selected;d.multi=d.selected?[d.selected]:[];});}
  function deleteSelection(){const ids=new Set(selectionIds());if(!ids.size)return;change(d=>{d.config.screens[d.screen].elements=elements().filter(e=>{if(ids.has(e.id)&&e.action==='speaker'){e.visible=false;return true;}return !ids.has(e.id);});d.selected='';d.multi=[];});}
  function mountComponentInspector(){
    const d=ensure();$('ui-speaker-edit')?.addEventListener('click',()=>{let e=elements().find(e=>e.action==='speaker');if(!e){e=makeSpeakerElement(d.config);if(!e){toast(uiText('请先添加对白显示区域'),true);return;}change(()=>{elements().push(e);d.selected=e.id;d.multi=[e.id];});}else if(!e.visible)change(()=>{e.visible=true;d.selected=e.id;d.multi=[e.id];});else select(e.id);});$('ui-selection-skin')?.addEventListener('click',skinEditor);$('ui-selection-upload')?.addEventListener('click',()=>upload(true));$('ui-selection-delete')?.addEventListener('click',deleteSelection);
    $('ui-edit-submenu')?.addEventListener('click',()=>setScreen(menuDestination(selected()?.action)));
    $('ui-settings-tab')?.addEventListener('change',event=>{settingsTab=event.target.value;d.selected='';d.multi=[];redraw();});
    $('ui-components-restore')?.addEventListener('click',()=>{addComponents();toast(uiText('已恢复缺失控件，可直接在画布中调整'));});
    $('ui-arrange-columns')?.addEventListener('change',event=>{if(event.target.checkValidity())arrangeColumns=Number(event.target.value);});$('ui-arrange-gap')?.addEventListener('change',event=>{if(event.target.checkValidity())arrangeGap=Number(event.target.value);});
    for(const b of document.querySelectorAll('[data-ui-arrange]'))b.onclick=safe(()=>{const items=elements().filter(e=>selectionIds().includes(e.id));if(items.length<2)return;const columns=Number($('ui-arrange-columns')?.value||3),gap=Number($('ui-arrange-gap')?.value||2);if(b.dataset.uiArrange==='grid'&&(!Number.isInteger(columns)||columns<1||columns>6||!Number.isFinite(gap)||gap<0||gap>10))throw Error(uiText('排列参数无效'));const arranged=copy(items);arrangeUIElements(arranged,b.dataset.uiArrange,{columns,gap});change(()=>{for(const e of arranged)Object.assign(elements().find(old=>old.id===e.id),e);});});
    for(const input of document.querySelectorAll('[id^="ui-comp-"]'))input.onchange=e=>{if(!input.checkValidity())return;change(()=>{selected().componentStyle||={};const key=input.id.slice(8);selected().componentStyle[key]=['background','borderColor'].includes(key)?input.value:Number(input.value);});};
  }
  async function add(item, x, y) {
    const projectId=context().project.id,screen=ensure().screen;
    if(item.asset&&!item.asset.mime.startsWith('image/')){await refinery.open(item);return;}
    if(item.asset){const image=new Image();image.src=item.asset.url;await image.decode();item={...item,width:image.naturalWidth,height:image.naturalHeight};}
    if(context().project.id!==projectId||ensure().screen!==screen)throw Error(uiText('界面已切换，请重新放入图片'));
    change(d=>{const e=placeUIElement(item,x,y);e.z=Math.min(1000,Math.max(0,...elements().map(e=>e.z))+1);elements().push(e);d.selected=e.id;d.multi=[e.id];});
  }
  async function refresh() {
    if (loading) return loading;
    loading = api('/assets').then(data => { assets = data.items; assetProjects=data.projects; loaded = true;editCanvas.render(); if ($('ui-assets')) { $('ui-assets').innerHTML = assetCards(); mountAssets(); } }).catch(e => toast(uiText('素材加载失败：') + e.message, true)).finally(() => { loading = null; });
    return loading;
  }
  function assetCards() {
    syncAssetSelection();if (!loaded) return uiMarkup('<p class="form-note">正在加载素材…</p>');
    const processor = activeProcessorFilter();
    const kinds = Object.entries(workbenchKinds).filter(([kind]) => !processor || processor.inputs.includes(kind));
    return uiMarkup('<div class="workbench-filters"><label>项目<select id="ui-asset-project"><option value="current"')+(assetScope==='current'?' selected':'')+uiMarkup('>当前项目</option><option value="all"')+(assetScope==='all'?' selected':'')+uiMarkup('>全部项目</option>')+assetProjects.map(p=>'<option value="'+esc(p.id)+'"'+(assetScope===p.id?' selected':'')+'>'+esc(p.title)+'</option>').join('')+uiMarkup('</select></label><label>类型<select id="ui-asset-kind"><option value="all">全部类型</option>')+kinds.map(([k,n])=>'<option value="'+k+'"'+(assetKind===k?' selected':'')+'>'+n+'</option>').join('')+uiMarkup('</select></label><input id="ui-asset-query" type="search" aria-label="搜索拖拽素材" placeholder="搜索素材 / 角色" value="')+esc(assetQuery)+uiMarkup('"></div><div class="workbench-delete-tools"><button id="ui-assets-select-filter">全选筛选结果</button><button id="ui-assets-clear-selection">清空选择</button><button id="ui-assets-delete-selected" class="danger" disabled>删除所选</button><span id="ui-assets-selection-count"></span></div><div id="ui-assets-groups">')+assetGroupsHtml()+'</div>';
  }
  function assetGroupsHtml(){
    if(!context().project)return uiMarkup('<p class="form-note">正在加载工程…</p>');
    const processor = activeProcessorFilter();
    const candidates = processor ? assets.filter(item => processor.inputs.includes(item.kind)) : assets;
    const groups=workbenchGroups(candidates,assetProjects,{projectId:context().project.id,scope:assetScope,query:assetQuery,kind:assetKind});
    const details=(key,title,content,open=true)=>'<details class="workbench-asset-group" data-asset-group="'+esc(key)+'"'+((assetOpen.get(key)??open)?' open':'')+'><summary>'+esc(title)+'</summary>'+content+'</details>';
    return groups.map(p=>details(p.id,p.title,p.folders.map(folder=>details(p.id+'/'+folder.id,folder.title,folder.kinds.map(type=>{
      const key=p.id+'/'+folder.id+'/'+type.kind,limit=assetLimits.get(key)||24;
      return details(key,uiText(type.title)+' · '+type.items.length,'<div class="ui-asset-list">'+type.items.slice(0,limit).map(a=>{
        const image=a.asset.mime.startsWith('image/'),owned=a.references.some(r=>r.projectId===context().project.id);
        return '<article class="ui-asset-card" draggable="true" data-ui-asset="'+esc(a.id)+'"><div class="workbench-thumbnail">'+(image?'<img loading="lazy" draggable="false" src="'+esc(a.asset.url)+'" alt="'+esc(a.title)+'">':'<span aria-hidden="true">'+(a.kind==='video'?'▶':'♫')+'</span>')+'</div><div><strong title="'+esc(a.title)+'">'+esc(a.title)+'</strong><small>'+esc(uiText(type.title))+(image?uiText(' · 可编排'):uiText(' · 可预览'))+'</small><div class="ui-asset-actions">'+(owned?'<label class="workbench-delete-check"><input type="checkbox" data-ui-asset-select="'+esc(a.id)+'"'+(assetSelection.has(a.id)?' checked':'')+uiMarkup('>选择</label><button class="danger" data-ui-remove="')+esc(a.id)+uiMarkup('">删除</button>'):'')+(image?'<button data-ui-add="'+esc(a.id)+uiMarkup('">放入画布</button>'):'')+'<button data-ui-refine="'+esc(a.id)+'">'+(refinery.available(a)?(image?uiText('精修'):uiText('裁切 / 预览')):uiText('预览'))+'</button>'+(owned&&canAdopt(a.id)?'<button data-adopt-candidate="'+esc(a.id)+uiMarkup('">对比与采用</button>'):'')+(owned&&(refinery.available(a)||context().project.assetEditNodes?.some(n=>n.resultAssetId===a.id||n.sourceAssetId===a.id))?'<button data-edit-node-add="'+esc(a.id)+uiMarkup('">素材制作过程</button>'):'')+(image?'<button data-ui-replace="'+esc(a.id)+uiMarkup('">替换元素</button>')+(ensure().screen==='title'?'<button data-ui-cover="'+esc(a.id)+uiMarkup('">设为封面</button>'):''):'')+'</div></div></article>';
      }).join('')+'</div>'+(type.items.length>limit?'<button data-asset-more="'+esc(key)+'" class="full">再显示 24 项（余 '+(type.items.length-limit)+'）</button>':''));
    }).join(''))).join(''))).join('')||'<p class="form-note">'+(processor?uiText('当前筛选没有符合条件的素材。可清除筛选或导入相应类型的文件。'):uiText('没有符合条件的素材。可切换项目或导入文件。'))+'</p>';
  }
  function sidebar() {
    if (!loaded && !loading) refresh();
    const d = ensure();
    const toggle='<button id="ui-layout-mode" class="layout-mode-toggle">'+(layoutMode?uiText('返回游戏 UI 设计'):uiText('区域布局 · 海报 / 封面生图'))+'</button>';
    if(layoutMode)return toggle+layoutEditor.sidebar();
    const processor = activeProcessorFilter();
    const entry = processor ? '<p class="form-note">'+esc(processor.name)+uiMarkup(' · 从项目素材中选择兼容文件，可直接处理或添加修改节点。</p><div class="ui-add-tools"><button type="button" id="ui-import-processor-asset" data-kind="')+esc(processor.importKind)+uiMarkup('">导入素材</button><button type="button" id="ui-clear-processor-filter">显示全部类型</button></div>') : '';
    return toggle+uiMarkup('<div class="info-card"><span>UI 编辑 / ') + (uiText(UI_SCREENS[d.screen])) + uiMarkup('</span><strong>编排画布 + 图片精修 + 媒体预览</strong><p class="form-note">先设计画面，选中元素后再设置它的作用。') + (d.screen === 'ingame' ? uiText('角色与场景仅作预览，在游戏演出编辑中调整。') : MENU_SCREENS.includes(d.screen)?uiText('子界面保留游戏原有的存档、设置与解锁功能。'):uiText('封面独立于剧情镜头。')) + uiMarkup('</p></div><div class="ui-add-tools"><button id="ui-import">导入图片</button><button id="ui-add-button">＋ 空白按钮</button><button id="ui-add-text">＋ 文字</button></div>') + (d.screen === 'title' ? uiMarkup('<button id="ui-generate-cover" class="primary full">✦ 生成开始界面封面</button><button id="ui-clear-cover" class="full">移除当前封面</button>') : '') + uiMarkup('<button id="ui-generate-title" class="full">✦ 生成标题图片</button><button id="ui-generate-atlas" class="full">生成 UI 素材</button><button id="ui-refresh-assets" class="full">刷新素材</button><div class="divider"></div><h3>项目素材库</h3>') + entry + '<div id="ui-assets">' + assetCards() + '</div>';
  }
  function inspector() {
    if(layoutMode)return layoutEditor.inspector();
    const d = ensure(), count=selectionIds().length, e = count===1?selected():null;
    const presetGroups = ['偏可爱','偏高级','偏中性','偏诡异','题材经典'].map(group => '<optgroup label="'+esc(uiText(group))+'">'+GALGAME_UI_PRESETS.filter(p=>p.categoryLabel===group).map(p=>'<option value="'+p.id+'"'+(d.config.designPresetId===p.id?' selected':'')+'>'+esc(uiText(p.name)+' · '+uiText(p.polarity==='light'?'亮调':'暗调')+'（'+p.use.split('、').slice(0,2).join('/')+'）')+'</option>').join('')+'</optgroup>').join('');
    const fonts = (context().boot?.fonts || [{ id: 'system', name: '系统默认字体栈' }]).filter(f => !f.archived || f.id === d.config.theme.fontId);
    let html = '<h3>' + (uiText(UI_SCREENS[d.screen])) + uiMarkup(' · UI 布局</h3><p id="ui-draft-status" class="form-note">') + (d.dirty ? uiText('草稿已在浏览器保留 · 保存后进入回放与导出') : uiText('独立 UI 画布 · 拖入素材开始设计')) + uiMarkup('</p><button id="ui-save" class="primary full">保存全部 UI 与子界面</button><div class="ui-add-tools"><button id="ui-undo"') + (!d.undo.length ? ' disabled' : '') + uiMarkup('>撤销</button><button id="ui-redo"') + (!d.redo.length ? ' disabled' : '') + uiMarkup('>重做</button></div>');
    if(d.screen==='save')html+=field('存档槽位数量','ui-menu-slots',d.config.menus.slots,'number','min="1" max="12"');
    if(d.screen==='credits')html+=uiMarkup('<label class="field">制作名单内容<textarea id="ui-menu-credits" rows="6" maxlength="6000">')+esc(d.config.menus.credits)+'</textarea></label>';
    if(MENU_SCREENS.includes(d.screen))html+=uiMarkup('<p class="form-note">拖动内容区域调整位置与大小；存档、设置和鉴赏中的实际控件在游戏预览时显示。</p>');
    html+=uiMarkup('<details><summary>主题预设与模板</summary><label class="field">审美质感预设<select id="ui-design-preset"><option value="">自定义 / 无预设材质</option>')+presetGroups+uiMarkup('</select></label><button id="ui-apply-preset" class="full">✦ 一键套用所选质感预设（配色+双界面）</button><button id="ui-classic-template" class="full">应用通用 Galgame 模板（当前画面）</button><p class="form-note">预设同时应用高对比色票、字形层次与原创边框材质，保留已有封面与鉴赏，可撤销。</p></details><button id="ui-gallery-settings" class="full">鉴赏栏目与素材替换</button><button id="ui-gallery-buttons" class="full">添加鉴赏入口到当前画面</button>');
    if (!context().project.gameUI?.screens) html += uiMarkup('<details><summary>已有旧版 UI</summary><p class="form-note">当前使用空白布局。可导入旧按钮后逐个调整；保存前原配置仍保留。</p><button id="ui-import-legacy">导入旧版布局</button></details>');
    html+=componentInspector(d,e);
    if (!count) html += uiMarkup('<div class="ui-selection-empty">点击画布中的元素开始编辑</div>');
    else if(count>1) html+=uiMarkup('<p class="form-note">拖动选中项可整体移动，方向键可整体微调。</p>');
    else {
      html += uiMarkup('<div class="divider"></div><h4>选中元素</h4>') + field('显示文字（图片可留空）', 'ui-element-label', e.label) + '<div class="form-grid">' + [['x','左侧 %',0,100-e.width],['y','顶部 %',0,100-e.height],['width','宽度 %',0.01,100-e.x],['height','高度 %',0.01,100-e.y],['z','图层',0,1000],['opacity','不透明度',0,1]].map(([key,label,min,max]) => field(label,'ui-element-'+key,e[key],'number','min="'+min+'" max="'+max+'" step="'+(key==='z'?1:0.01)+'"')).join('') + '</div><label class="checkbox-label"><input id="ui-element-visible" type="checkbox"' + (e.visible ? ' checked' : '') + uiMarkup('> 显示元素</label><label class="field">手动关联功能<select id="ui-element-action"><option value="">未关联 · 仅作装饰</option>') + screenActions(d.screen).map(action => '<option value="' + action + '"' + (e.action === action ? ' selected' : '') + '>' + esc(uiText(UI_ACTIONS[action])) + '</option>').join('') + uiMarkup('</select></label><p class="form-note">编辑中点击只选中元素；已关联功能在回放中执行。</p><div class="ui-add-tools"><button id="ui-duplicate">复制元素</button><button id="ui-delete">删除元素</button></div>');
    }
    if(e&&e.action!=='dialogue'){
      const t=e.typography||{};
      html+=uiMarkup('<details><summary>元素文字样式</summary><div class="form-grid">')+field('字号','ui-type-fontSize',t.fontSize||d.config.theme.fontSize,'number','min="12" max="96"')+field('字重','ui-type-fontWeight',t.fontWeight||400,'number','min="100" max="900" step="100"')+field('文字颜色','ui-type-color',t.color||d.config.theme.text,'color')+'</div>';
      for(const [key,label,values]of [['align','对齐',[['left','左对齐'],['center','居中'],['right','右对齐']]],['fontFamily','字体类别',[['sans-serif','现代黑体（无衬线）'],['serif','人文衬线（宋体/明朝）'],['rounded','甜系圆体（幼圆/丸黑）'],['kai','古典手书（楷体）'],['monospace','终端档案（等宽）']]]])html+='<label class="field">'+label+'<select id="ui-type-'+key+'">'+values.map(([value,name])=>'<option value="'+value+'"'+((t[key]||(key==='align'?'center':'sans-serif'))===value?' selected':'')+'>'+name+'</option>').join('')+'</select></label>';
      html+=uiMarkup('<button id="ui-type-reset">恢复主题文字样式</button></details>');
    }
    if(e?.asset)html+='<label class="checkbox-label"><input id="ui-lock-aspect" type="checkbox"'+(e.lockAspect?' checked':'')+uiMarkup('> 缩放时锁定比例</label><button id="ui-original-size">恢复原图尺寸</button><p class="form-note">')+(e.sourceWidth?e.sourceWidth+' × '+e.sourceHeight+' px · ':'')+uiMarkup('按 1280 × 720 基准画布放置，超出画布才等比缩小。</p>');
    if(dialogueStyles())html+=uiMarkup('<button id="ui-dialogue-style" class="full">全局对白框与文字样式</button>');
    html += uiMarkup('<details><summary>画布主题与配色</summary><label class="checkbox-label"><input id="ui-enabled" type="checkbox"') + (d.config.enabled ? ' checked' : '') + uiMarkup('> 回放启用自定义 UI</label><label class="field">作品嵌入字体<select id="ui-theme-fontId">') + fonts.map(f => '<option value="' + esc(f.id) + '"' + (f.id === (d.config.theme.fontId || 'system') ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select></label><div class="form-grid">' + field('文字墨色','ui-theme-text',d.config.theme.text,'color') + field('按钮底色','ui-theme-button',d.config.theme.button,'color') + field('面板/对白底','ui-theme-panel',d.config.theme.panel||'#142e3a','color') + field('强调/边框色','ui-theme-accent',d.config.theme.accent||'#83b9ab','color') + field('字号','ui-theme-fontSize',d.config.theme.fontSize,'number','min="12" max="32"') + field('圆角','ui-theme-radius',d.config.theme.radius,'number','min="0" max="40"') + field('面板不透明度','ui-theme-panelOpacity',d.config.theme.panelOpacity??0.92,'number','min="0.1" max="1" step="0.02"') + '</div></details>';
    const gp = { ...defaultGameplayStyle(), ...(d.config.gameplay || {}) };
    html += uiMarkup('<details><summary>玩法面板风格（轻玩法插件）</summary><p class="form-note">统一美化搜证解谜、轻策略、回合对抗与进度校准面板，导出后玩家也可在右上角「✦ 风格」或设置中微调。</p><label class="field">Galgame 皮肤预设<select id="ui-gp-preset">') + GAMEPLAY_PANEL_PRESETS.map(p => '<option value="' + p.id + '"' + (gp.preset === p.id ? ' selected' : '') + '>' + esc(p.name + (p.polarity === 'auto' ? '' : ' · ' + (p.polarity === 'light' ? '亮调' : '暗调'))) + '</option>').join('') + uiMarkup('</select></label><div class="form-grid"><label class="field">面板位置<select id="ui-gp-layout">') + GAMEPLAY_PANEL_LAYOUTS.map(l => '<option value="' + l.id + '"' + (gp.layout === l.id ? ' selected' : '') + '>' + esc(uiText(l.name)) + '</option>').join('') + uiMarkup('</select></label><label class="field">边框雕饰<select id="ui-gp-ornament">') + GAMEPLAY_PANEL_ORNAMENTS.map(o => '<option value="' + o.id + '"' + (gp.ornament === o.id ? ' selected' : '') + '>' + esc(uiText(o.name)) + '</option>').join('') + '</select></label>' + field('不透明度','ui-gp-opacity',gp.opacity,'number','min="0.65" max="1" step="0.02"') + field('磨砂模糊 px','ui-gp-blur',gp.blur,'number','min="0" max="24" step="1"') + field('圆角 px（留空跟随皮肤）','ui-gp-radius',gp.radius===null?'':gp.radius,'number','min="0" max="28" step="1" placeholder="跟随"') + field('点缀强调色','ui-gp-accent',gp.accent||d.config.theme.accent||'#d8b67b','color') + '</div><div class="ui-add-tools"><button type="button" id="ui-gp-clear-accent"' + (!gp.accent ? ' disabled' : '') + uiMarkup('>恢复皮肤默认强调色</button><button type="button" id="ui-gp-reset">重置玩法面板</button></div></details>');
    return html;
  }
  function inspect() { if (context().pane !== 'ui') return; replacePanelHTML($('inspector-content'),inspector(),'ui'); mountInspector(); }
  function mountInspector() {
    if(layoutMode)return layoutEditor.mountInspector();
    $('ui-save').onclick = safe(save); $('ui-undo').onclick = () => history('undo'); $('ui-redo').onclick = () => history('redo');
    mountComponentInspector();
    $('ui-menu-slots')?.addEventListener('change',event=>{if(event.target.checkValidity())change(d=>{d.config.menus.slots=Number(event.target.value);if(elements().some(e=>e.action?.startsWith('slot-')))for(const part of menuComponentElements('save',{slots:d.config.menus.slots}))if(!elements().some(e=>e.action===part.action))elements().push(part);});});
    $('ui-menu-credits')?.addEventListener('change',event=>change(d=>{d.config.menus.credits=event.target.value;}));
    $('ui-design-preset').onchange = event => change(d => { d.config.designPresetId = event.target.value || null; });
    $('ui-apply-preset').onclick = () => {
      const presetId = $('ui-design-preset').value;
      if (!presetId) { toast(uiText('请先在下拉框选择一套审美质感预设'), true); return; }
      const preset = makeGalgameUIDesignPreset(presetId, context().project.title);
      change(d => {
        const background = d.config.title?.background || null;
        const skins = Object.fromEntries(['buttonSkin','hoverSkin','panelSkin','dialogueSkin'].map(k=>[k,d.config.theme?.[k]||null]));
        d.config.designPresetId = preset.designPresetId;
        d.config.enabled = true;
        d.config.title = { ...d.config.title, ...preset.title, background };
        d.config.theme = { ...d.config.theme, ...preset.theme, ...skins };
        Object.assign(d.config.screens,preset.screens);d.dialogueStyle=makeGalgameUIDialogueStyle(presetId);d.baseStyle=JSON.stringify(context().project.dialogueStyle);
        d.selected = '';d.multi=[];d.speakerPrepared=false;
      });
      const info = GALGAME_UI_PRESETS.find(p => p.id === presetId);
      toast(uiText('已套用「') + (info?.name || presetId) + uiText('」双界面布局与配色，可继续微调或保存'));
    };
    $('ui-classic-template').onclick=()=>change(d=>{d.config.screens[d.screen].elements=traditionalUITemplate(d.screen);d.config.enabled=true;d.selected='';d.multi=[];d.speakerPrepared=false;});
    if ($('ui-import-legacy')) $('ui-import-legacy').onclick = () => change(d => { d.config = normalizeGameUI(context().project.gameUI); d.selected = '';d.multi=[];d.speakerPrepared=false; });
    $('ui-enabled').onchange = event => change(d => { d.config.enabled = event.target.checked; });
    $('ui-theme-fontId').onchange = event => change(d => { d.config.theme.fontId = event.target.value; });
    for (const key of ['text', 'button', 'panel', 'accent', 'fontSize', 'radius', 'panelOpacity']) $('ui-theme-' + key).onchange = event => { if (!event.target.checkValidity()) return; change(d => { d.config.theme[key] = ['fontSize','radius','panelOpacity'].includes(key) ? Number(event.target.value) : event.target.value; }); };
    for (const key of ['preset', 'layout', 'ornament', 'opacity', 'blur', 'radius', 'accent']) $('ui-gp-' + key)?.addEventListener('change', event => { if (!event.target.checkValidity()) return; change(d => { d.config.gameplay = { ...defaultGameplayStyle(), ...(d.config.gameplay || {}) }; d.config.gameplay[key] = key === 'radius' ? (event.target.value === '' ? null : Math.round(Number(event.target.value))) : ['opacity','blur'].includes(key) ? Number(event.target.value) : event.target.value; }); });
    $('ui-gp-clear-accent')?.addEventListener('click', () => change(d => { d.config.gameplay = { ...defaultGameplayStyle(), ...(d.config.gameplay || {}), accent: '' }; }));
    $('ui-gp-reset')?.addEventListener('click', () => change(d => { d.config.gameplay = defaultGameplayStyle(); }));
    $('ui-dialogue-style')?.addEventListener('click',()=>dialogueStyles().open());
    $('ui-gallery-settings').onclick=safe(async()=>{const data=await api('/assets');openGalleryEditor({project:context().project,config:ensure().config,assets:data.items,change,openModal,closeModal,getConfig:()=>ensure().config,onClose:redraw});});
    $('ui-gallery-buttons').disabled=MENU_SCREENS.includes(ensure().screen);$('ui-gallery-buttons').onclick=()=>change(d=>{const actions=['gallery','gallery-portraits','gallery-cg','gallery-backgrounds','gallery-bgm'];actions.forEach((action,i)=>{if(elements().some(e=>e.action===action))return;const e=placeUIElement({label:UI_ACTIONS[action]},5+i*19,80);Object.assign(e,{action,width:18,height:7});elements().push(e);});});
    if (selectionIds().length!==1) return;
    for(const key of ['fontSize','fontWeight','color','align','fontFamily'])$('ui-type-'+key)?.addEventListener('change',event=>{if(!event.target.checkValidity()){event.target.reportValidity();return;}change(()=>{selected().typography||={};selected().typography[key]=['fontSize','fontWeight'].includes(key)?Number(event.target.value):event.target.value;});});
    $('ui-type-reset')?.addEventListener('click',()=>change(()=>{delete selected().typography;}));
    if(selected().asset){$('ui-lock-aspect').onchange=e=>change(()=>{selected().lockAspect=e.target.checked;});$('ui-original-size').onclick=safe(async()=>{const old=selected(),pid=context().project.id,screen=ensure().screen,img=new Image();img.src=old.asset.url;await img.decode();if(context().project.id!==pid||ensure().screen!==screen||selected()?.id!==old.id)throw Error(uiText('元素已切换'));change(()=>Object.assign(old,placeUIElement({asset:old.asset,width:img.naturalWidth,height:img.naturalHeight},old.x,old.y),{id:old.id,action:old.action,label:old.label,z:old.z,opacity:old.opacity,visible:old.visible}));});}
    for (const key of ['label','x','y','width','height','z','opacity','visible','action']) $('ui-element-' + key).onchange = safe(event => {
      const input = event.target; if (!input.checkValidity()) { input.reportValidity(); return; }
      if(key==='action'&&(input.value.startsWith('menu-')||menuComponent(input.value))&&elements().some(e=>e.id!==selected().id&&e.action===input.value))throw Error(uiText('请先解除已有的')+UI_ACTIONS[input.value]);
      if (key === 'action' && ['dialogue','speaker'].includes(input.value) && elements().some(e => e.id !== selected().id && e.action === input.value)) throw Error(uiText('请先解除现有')+UI_ACTIONS[input.value]+uiText('的关联'));
      if(['width','height'].includes(key)&&selected().lockAspect){change(()=>Object.assign(selected(),transformUIElement(selected(),'resize',{x:0,y:0},{x:key==='width'?Number(input.value)-selected().width:0,y:key==='height'?Number(input.value)-selected().height:0},{width:100,height:100})));return;}
      change(() => { selected()[key] = key === 'visible' ? input.checked : key === 'action' ? input.value || null : key === 'label' ? input.value : Number(input.value); });
    });
    $('ui-delete').onclick = deleteSelection;
    $('ui-duplicate').onclick = () => change(d => { const e = copy(selected()); e.id = 'ui-' + uuid(); e.x = Math.min(100-e.width,e.x+2); e.y = Math.min(100-e.height,e.y+2); if (['dialogue','speaker'].includes(e.action)||e.action?.startsWith('menu-')||menuComponent(e.action)) e.action = null; elements().push(e); d.selected=e.id;d.multi=[e.id]; });
  }
  function drawCanvas() {
    const root = $('game-ui-layer'); if (!root || context().pane !== 'ui') return;
    const d = ensure();
    root.classList.remove('layout-canvas','drawing');$('stage').style.aspectRatio='';$('stage').style.width='';$('stage').style.marginInline='';
    if(layoutMode){layoutEditor.draw(root);return;}
    const mount=()=>{mountGameUI(root, d.config, { screen: d.screen, editing: true, selectedId: d.selected, onSelect:(id,event)=>{if(!event||event.type==='keydown'||event.detail===0)select(id,event);}, dialogue: { speaker: $('speaker-name')?.textContent, text: $('dialogue-text')?.textContent },dialogueStyle:d.dialogueStyle||dialogueStyles()?.value(),typographyStyle:dialogueStyles()?.typographyStyle,menu:{tab:settingsTab,gallery:buildGallery(context().project,{config:d.config.gallery})} });};mount();
    if(d.screen==='ingame'&&!d.speakerPrepared){d.speakerPrepared=true;
      if(!elements().some(e=>e.action==='speaker')){const name=root.querySelector('.dialogue-nameplate'),r=root.getBoundingClientRect(),box=name?.getBoundingClientRect(),geometry=box?.width&&r.width?{x:(box.left-r.left)/r.width*100,y:(box.top-r.top)/r.height*100,width:box.width/r.width*100,height:box.height/r.height*100}:null,e=makeSpeakerElement(d.config,geometry);
        if(e){change(()=>elements().push(e),false);mount();}
      }
    }

    for(const node of root.querySelectorAll('[data-ui-element]'))if(d.multi?.includes(node.dataset.uiElement))node.classList.add('selected');
    if (!elements().some(e => e.visible)) { const hint = document.createElement('div'); hint.className = 'ui-canvas-hint'; hint.textContent = uiText('从项目素材库拖入任意图片；下方可裁剪、魔棒与套索精修'); root.append(hint); }
  }
  function mountStage() {
    // The editor can be opened while the text workspace is still constructing the preview pane.
    const preview=$('visual-preview-pane'), modebar=document.querySelector('.editor-modebar');
    if(!preview || !modebar)return;
    refinery.mount();const main=document.querySelector('main');
    if(!workbenchSplitter){void loadProcessors();const top=document.createElement('section');top.id='asset-composition-pane';top.setAttribute('aria-label',uiText('素材图片编排'));main.prepend(top);restoreWorkbench=moveWorkspaceElements(top,[modebar,preview]);
      workbenchSplitter=createGraphSplitter({workspace:main,first:top,second:$('asset-refinery'),read:()=>recovery()?.read('asset-workbench-split'),write:value=>recovery()?.write('asset-workbench-split',value),id:'asset-workbench-divider',className:'asset-workbench-split',firstVar:'--composition-fr',secondVar:'--refinery-fr',firstLabel:'图片编排',secondLabel:'素材精修',defaultRatio:.4,minFirst:180,minSecond:320});}
    if(!compositionObserver){compositionObserver=new ResizeObserver(()=>{$('stage').style.setProperty('--composition-scale',String($('stage').clientWidth/1280));});compositionObserver.observe($('stage'));}
    $('stage').style.setProperty('--composition-scale',String($('stage').clientWidth/1280));
    editCanvas.mount($('asset-composition-pane'),modebar);workbenchSplitter.refresh();drawCanvas(); const root = $('game-ui-layer'); root.tabIndex = 0;
    let composite=$('ui-save-composite');if(!composite){composite=document.createElement('button');composite.id='ui-save-composite';composite.textContent=uiText('导出图片编排 PNG');document.querySelector('.editor-modebar').append(composite);}composite.hidden=MENU_SCREENS.includes(ensure().screen);composite.disabled=!refinery.available({kind:'ui'});composite.title=composite.disabled?uiText('从工坊安装图像精修插件以导出图片编排'):'';composite.onclick=safe(compositeModal);
    canvasGestures?.dispose();canvasGestures=null;
    if(layoutMode)return layoutEditor.mountStage(root);
    root.ondragover = event => { if (event.dataTransfer.types.includes('application/x-gal-asset') || event.dataTransfer.types.includes('application/x-gal-ui')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } };
    root.ondrop = safe(async event => { event.preventDefault(); const key=event.dataTransfer.getData('application/x-gal-asset')||event.dataTransfer.getData('application/x-gal-ui');const item = assets.find(a => a.id === key); if (!item) return;const target=event.target.closest('[data-ui-element]'),element=target&&elements().find(e=>e.id===target.dataset.uiElement);if(element&&item.asset.mime.startsWith('image/')&&(selectionIds().includes(element.id)||element.action&&MENU_SCREENS.includes(ensure().screen))){const d=ensure(),ids=selectionIds().includes(element.id)?[...selectionIds()]:[element.id];change(()=>replaceUIAssets(d.config,ids.map(id=>({screen:d.screen,id})),item.asset));toast(uiText('已替换 ')+ids.length+uiText(' 项底板，位置与功能保留'));return;} const r = root.getBoundingClientRect(); await add(item,(event.clientX-r.left)/r.width*100-10,(event.clientY-r.top)/r.height*100-5); });
    canvasGestures=mountUICanvasSelection(root,{draft:ensure,elements,render:drawCanvas,inspect,commit:config=>{const d=ensure();d.undo.push({config,dialogueStyle:copy(d.dialogueStyle)});if(d.undo.length>60)d.undo.shift();d.redo=[];d.dirty=true;persist();}});
    root.onkeydown = event => {
      if (event.target.matches('input,textarea,select')) return;
      if ((event.ctrlKey||event.metaKey) && event.key.toLowerCase()==='z') { event.preventDefault(); history(event.shiftKey?'redo':'undo'); return; }
      if(event.key==='Escape'){event.preventDefault();if(!canvasGestures.cancel())select('');return;}
      if (!selectionIds().length) return;
      if(event.key==='Delete'){event.preventDefault();deleteSelection();return;}
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
      if(delta){event.preventDefault();const items=elements().filter(e=>selectionIds().includes(e.id)),step=event.shiftKey?1:.1,dx=Math.max(-Math.min(...items.map(e=>e.x)),Math.min(100-Math.max(...items.map(e=>e.x+e.width)),delta[0]*step)),dy=Math.max(-Math.min(...items.map(e=>e.y)),Math.min(100-Math.max(...items.map(e=>e.y+e.height)),delta[1]*step));change(()=>items.forEach(e=>{e.x+=dx;e.y+=dy;}));root.focus();}
    };
  }
  function unmountStage() { refinery.suspend();document.getElementById('asset-refinery')?.setAttribute('hidden','');compositionObserver?.disconnect();compositionObserver=null;if(workbenchSplitter){const main=document.querySelector('main');editCanvas.unmount();workbenchSplitter.dispose();workbenchSplitter=null;restoreWorkbench?.();restoreWorkbench=null;$('asset-composition-pane').remove();main.classList.remove('asset-workbench-split');}const root=$('game-ui-layer'); if (!root) return; canvasGestures?.dispose();canvasGestures=null; for(const key of ['ondragover','ondrop','onpointerdown','onpointermove','onpointerup','onpointercancel','onkeydown'])root[key]=null; root.removeAttribute('tabindex');root.onlostpointercapture=null;root.classList.remove('layout-canvas','drawing');$('stage').style.aspectRatio='';$('stage').style.width='';$('stage').style.marginInline=''; }
  function mountAssets() {
    const host=$('ui-assets');if(!host)return;
    if(!$('ui-asset-project'))return;
    syncAssetSelection();const rerender=()=>{replacePanelHTML($('ui-assets-groups'),assetGroupsHtml(),'ui-assets');mountAssets();};
    const selectionStatus=()=>{$('ui-assets-selection-count').textContent=uiText('已选 ')+assetSelection.size+uiText(' 项');$('ui-assets-delete-selected').disabled=!assetSelection.size;};selectionStatus();
    $('ui-assets-clear-selection').onclick=()=>{assetSelection.clear();rerender();};
    $('ui-assets-select-filter').onclick=()=>{const groups=workbenchGroups(assets,assetProjects,{projectId:context().project.id,scope:assetScope,query:assetQuery,kind:assetKind});for(const p of groups)if(p.id===context().project.id)for(const f of p.folders)for(const k of f.kinds)for(const a of k.items)assetSelection.add(a.id);rerender();};
    $('ui-assets-delete-selected').onclick=safe(()=>removeAssets([...assetSelection]));
    host.querySelectorAll('[data-ui-asset-select]').forEach(input=>input.onchange=()=>{if(input.checked)assetSelection.add(input.dataset.uiAssetSelect);else assetSelection.delete(input.dataset.uiAssetSelect);selectionStatus();});
    host.querySelectorAll('[data-edit-node-add]').forEach(button=>button.onclick=safe(()=>editCanvas.add(assets.find(a=>a.id===button.dataset.editNodeAdd))));
    host.querySelectorAll('[data-ui-remove]').forEach(button=>button.onclick=safe(()=>removeAssets([button.dataset.uiRemove])));
    $('ui-asset-project').onchange=e=>{assetScope=e.target.value;rerender();};$('ui-asset-kind').onchange=e=>{assetKind=e.target.value;rerender();};$('ui-asset-query').oninput=e=>{assetQuery=e.target.value;rerender();};
    host.querySelectorAll('[data-asset-group]').forEach(d=>d.ontoggle=()=>{if(d.isConnected)assetOpen.set(d.dataset.assetGroup,d.open);});
    host.querySelectorAll('[data-asset-more]').forEach(b=>b.onclick=()=>{assetLimits.set(b.dataset.assetMore,(assetLimits.get(b.dataset.assetMore)||24)+24);rerender();});
    host.querySelectorAll('[data-adopt-candidate]').forEach(b=>b.onclick=safe(()=>adopt(b.dataset.adoptCandidate)));
    host.querySelectorAll('[data-ui-asset]').forEach(card=>card.ondragstart=e=>{e.dataTransfer.setData('application/x-gal-asset',card.dataset.uiAsset);e.dataTransfer.setData('application/x-gal-ui',card.dataset.uiAsset);e.dataTransfer.effectAllowed='copy';});
    for(const [key,fn] of [['cover',item=>change(d=>{d.config.title.background=copy(item.asset);})],['add',item=>add(item)],['refine',item=>refinery.available(item)&&item.references.some(r=>r.projectId===context().project.id)?editCanvas.add(item):refinery.open(item)],['replace',async item=>{const ids=[...selectionIds()],screen=ensure().screen;if(!ids.length)throw Error(uiText('请先在画布中选中需要替换的元素'));change(d=>replaceUIAssets(d.config,ids.map(id=>({screen,id})),item.asset));toast(uiText('已替换 ')+ids.length+uiText(' 项底板'));}]])host.querySelectorAll('[data-ui-'+key+']').forEach(b=>b.onclick=safe(()=>fn(assets.find(a=>a.id===b.dataset['ui'+key[0].toUpperCase()+key.slice(1)]))));
  }
  function compositeModal(){
    openModal(uiText('保存图片编排'),uiMarkup('<p class="form-note">将当前可见图片图层合并为 1280 × 720 的新 PNG，可继续用于角色、场景、CG 或界面。</p>')+field('素材名称','composite-name',context().project.title+' · 图片编排')+uiMarkup('<label class="field">保存类别<select id="composite-kind">')+['ui','portrait','background','cg'].map(k=>'<option value="'+k+'">'+workbenchKinds[k]+'</option>').join('')+uiMarkup('</select></label><label class="checkbox-label"><input id="composite-cover" type="checkbox">包含当前开始界面的背景</label><button id="composite-save" class="primary">保存合成图片</button>'));
    $('composite-save').onclick=safe(async e=>{const button=e.currentTarget;button.disabled=true;const p=context().project,d=ensure(),layers=copy(elements().filter(el=>el.visible&&el.asset).sort((a,b)=>a.z-b.z)),cover=$('composite-cover').checked&&d.screen==='title'?copy(d.config.title.background):null;
      try{const first=layers[0]?.asset||cover,source=assets.find(a=>a.asset.filename===first?.filename);if(!source)throw Error(uiText('请先将图片放入画布，或选中包含背景'));const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d');
        const load=async asset=>{const image=new Image();image.src=asset.url;await image.decode();return image;};
        if(cover){const image=await load(cover),scale=Math.max(1280/image.naturalWidth,720/image.naturalHeight);ctx.drawImage(image,(1280-image.naturalWidth*scale)/2,(720-image.naturalHeight*scale)/2,image.naturalWidth*scale,image.naturalHeight*scale);}
        for(const layer of layers){const image=await load(layer.asset);ctx.globalAlpha=layer.opacity??1;ctx.drawImage(image,layer.x*12.8,layer.y*7.2,layer.width*12.8,layer.height*7.2);}ctx.globalAlpha=1;
        if(context().project.id!==p.id)throw Error(uiText('工程已切换，请重新导出'));
        const result=await api('/projects/'+p.id+'/image-edit',{revision:context().project.revision,sourceAssetId:source.id,sourceProjectId:source.references.some(r=>r.projectId===p.id)?p.id:source.references[0]?.projectId,outputKind:$('composite-kind').value,name:$('composite-name').value,base64:canvas.toDataURL('image/png').split(',')[1]});onProject(result.project);await refresh();closeModal();toast(uiText('合成图片已保存到当前项目素材库'));
      }finally{button.disabled=false;}
    });
  }
  const fileBase64 = file => new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error(uiText('读取图片失败')));r.onload=()=>resolve(String(r.result).split(',')[1]);r.readAsDataURL(file);});
  function upload(replace=false) {
    const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';
    const projectId=context().project.id,screen=ensure().screen,ids=replace?[...selectionIds()]:[];
    input.onchange=safe(async()=>{const file=input.files?.[0];if(!file)return;if(context().project.id!==projectId)throw Error(uiText('作品已切换，请重新导入'));
      const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(b=>b.toString(16).padStart(2,'0')).join(''),filename=digest+'.'+file.name.split('.').at(-1).toLowerCase();
      const p=await api('/projects/'+projectId+'/library-upload',{revision:context().project.revision,kind:'ui',filename:file.name,assetName:file.name,base64:await fileBase64(file)});if(context().project.id===projectId)onProject(p);await refresh();
      if(ids.length){if(context().project.id!==projectId||ensure().screen!==screen||JSON.stringify(selectionIds())!==JSON.stringify(ids))throw Error(uiText('选区已切换，图片已导入素材库'));const asset=assets.find(a=>a.asset.filename===filename)?.asset;if(!asset)throw Error(uiText('图片已导入，请从素材库选择'));change(d=>replaceUIAssets(d.config,ids.map(id=>({screen,id})),asset));toast(uiText('已替换 ')+ids.length+uiText(' 项底板，布局和功能保留'));}
      else toast(uiText('图片已导入素材库，拖到画布或选择替换组件'));
    });input.click();
  }
  function crop(item) {
    openModal(uiText('拖动裁切素材'),'<div id="ui-crop-editor"></div>'+field('素材名','ui-crop-name',item.title)+uiMarkup('<button id="ui-crop-save" class="primary" disabled>裁切到素材库</button>'));
    let saving=false;
    const button=$('ui-crop-save'),projectId=context().project.id,editor=mountImageCrop($('ui-crop-editor'),{url:item.asset.url,onChange:rect=>{button.disabled=saving||!rect;}});
    $('modal').addEventListener('close',editor.dispose,{once:true});
    button.onclick=safe(async()=>{if(saving)return;const rect=editor.rect();if(!rect)throw Error(uiText('请先在图片上拖动框选'));saving=true;button.disabled=true;try{const input={revision:context().project.revision,uiSlot:'atlas',title:$('ui-crop-name').value};const nativeCrop=item.asset.mime==='image/png'&&item.asset.alpha;const p=await api('/projects/'+projectId+(nativeCrop?'/ui-crop':'/ui-upload'),{...input,...(nativeCrop?{sourceFilename:item.asset.filename,rect}:{filename:'crop.png',base64:editor.toPNG()})});if(context().project.id===projectId)onProject(p);await refresh();closeModal();toast(uiText('裁切已保存到素材库，原图保留'));}finally{saving=false;button.disabled=!editor.rect();}});
  }
  function recipeSelectHtml(id,selectedId){
    return uiMarkup('<label class="field">风格质感配方（一键填入提示词，可自由修改）<select id="')+id+uiMarkup('"><option value="">自由编写 / 保持当前描述</option>')+['偏可爱','偏高级','偏中性','偏诡异','题材经典'].map(cat=>'<optgroup label="'+cat+'">'+UI_STYLE_RECIPES.filter(r=>r.category===cat).map(r=>'<option value="'+r.id+'"'+(r.id===selectedId?' selected':'')+'>'+esc(r.name)+'</option>').join('')+'</optgroup>').join('')+'</select></label>';
  }
  function coverModal() {
    const workflows=context().boot.workflows;
    const activeRecipe=UI_STYLE_RECIPES.find(r=>r.id===ensure().config.designPresetId);
    const defaultCover=activeRecipe?'《'+context().project.title+'》，'+activeRecipe.coverBrief:context().project.title+'，'+(context().project.style||'日式视觉小说风格')+'，适合作为游戏开始界面的封面插画，16:9 横向构图，为标题与按钮留出干净负空间，画面内无任何文字与水印';
    openModal(uiText('生成开始界面封面'),uiMarkup('<p class="form-note">使用所选工作流生成独立封面，完成后在素材库选择「设为封面」。</p>')+recipeSelectHtml('ui-cover-recipe',activeRecipe?.id||'')+uiMarkup('<label class="field">封面描述<textarea id="ui-cover-prompt" rows="5" maxlength="3500">')+esc(defaultCover)+uiMarkup('</textarea></label><label class="field">工作流<select id="ui-cover-workflow">')+workflowOptions(workflows,defaultWorkflow(context().boot.settings,'cover',workflows))+uiMarkup('</select></label><div id="ui-cover-reference-picker"></div><p id="ui-cover-status" role="status"></p><button id="ui-cover-generate" class="primary">生成封面</button>'));
    $('ui-cover-recipe').onchange=e=>{const r=UI_STYLE_RECIPES.find(x=>x.id===e.target.value);if(r)$('ui-cover-prompt').value='《'+context().project.title+'》，'+r.coverBrief;};
    const projectId=context().project.id,refs=referencePicker('ui-cover-reference-picker',{projectId}),sizes=outputSizePicker('ui-cover-reference-picker',{width:1536,height:864});
    const selectedWorkflow=()=>workflows.find(w=>w.id===$('ui-cover-workflow').value);
    const sync=()=>{sizes.setWorkflow(selectedWorkflow());return refs.setWorkflow(selectedWorkflow());};
    $('ui-cover-workflow').onchange=sync;sync();
    $('ui-cover-generate').onclick=safe(async event=>{const button=event.currentTarget,workflow=selectedWorkflow(),select=$('ui-cover-workflow');if(!workflow)throw Error(uiText('请选择工作流'));button.disabled=true;select.disabled=true;try{const size=sizes.value(),usesReference=workflow.bindings.some(b=>b.source==='reference');$('ui-cover-status').textContent=usesReference?uiText('正在逐张上传参考图…'):uiText('正在提交封面任务…');const qwenT2iCapable=workflow.qwenImage21||Object.values(workflow.graph||{}).some(n=>n.class_type==='TextEncodeQwenImage21');const references=usesReference?await refs.prepare({required:!qwenT2iCapable}):[];await api('/projects/'+projectId+'/cover-media',{workflowId:workflow.id,prompt:$('ui-cover-prompt').value,references,...size});closeModal();toast(uiText('封面已进入生成队列，完成后从素材库应用'));}catch(error){$('ui-cover-status').textContent=error.message;throw error;}finally{button.disabled=false;select.disabled=false;}});
  }
  function focusProcessor(name, inputs, importKind) {
    processorFilter = {projectId:context().project.id, name, inputs, importKind};
    layoutMode = false;
    assetKind = 'all';
    assetScope = 'current';
    assetQuery = '';
    assetOpen.clear();
    assetSelection.clear();
  }
  function mountSidebar() {
    const clearFilter = $('ui-clear-processor-filter');
    if (clearFilter) clearFilter.onclick = () => { processorFilter = undefined; assetKind = 'all'; redraw(); };
    $('ui-layout-mode').onclick=()=>{layoutMode=!layoutMode;layoutEditor.reset();redraw();};
    if(layoutMode)return layoutEditor.mountSidebar();
    $('ui-import').onclick=upload;$('ui-add-button').onclick=()=>add({kind:'button'});$('ui-add-text').onclick=()=>add({kind:'text',label:'标题文字'});
    if($('ui-generate-cover'))$('ui-generate-cover').onclick=coverModal;
    $('ui-generate-title').onclick=titleArtModal;
    if($('ui-clear-cover'))$('ui-clear-cover').onclick=()=>change(d=>{d.config.title.background=null;});
    $('ui-refresh-assets').onclick=safe(refresh);
    $('ui-generate-atlas').onclick=context().boot.capabilities?.uiAuthoring?safe(generationModal):safe(async()=>{const workflowId=context().boot.settings.comfy.assignments.ui;if(!workflowId)throw Error(uiText('请先在工坊配置透明 UI 套件工作流'));await api('/projects/'+context().project.id+'/media',{kind:'ui',workflowId,uiSlot:'atlas',prompt:'transparent visual novel UI atlas, follow the built-in reference layout exactly'});toast(uiText('透明 UI 套件已进入生成队列'));});
    mountAssets();
  }
  async function generationModal(){
    const {DEFAULT_UI_TEMPLATES,UI_GENERATION_MODES,UI_SCREENS,UI_COMPONENTS,UI_COMPONENT_SIZES,UI_MODULE_SIZES,expandUIPrompt,uiPromptValues}=await import('./ui-prompts.mjs');
    const workflows=context().boot.workflows,selectedWorkflow=()=>workflows.find(w=>w.id===$('ui-gen-workflow')?.value),initialWorkflow=workflows.find(w=>w.id===defaultWorkflow(context().boot.settings,'ui',workflows)),projectId=context().project.id,templates={...uiTemplatesForWorkflow(initialWorkflow),...context().project.uiPromptTemplates};let mode='module';
    const activeRecipe=UI_STYLE_RECIPES.find(r=>r.id===ensure().config.designPresetId);
    const options=map=>Object.entries(map).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('');
    openModal(uiText('生成 UI 素材'),uiMarkup('<label class="field">工作流<select id="ui-gen-workflow">')+workflowOptions(workflows,defaultWorkflow(context().boot.settings,'ui',workflows))+uiMarkup('</select></label><div class="form-grid"><label class="field">生成范围<select id="ui-gen-mode">')+options(UI_GENERATION_MODES)+uiMarkup('</select></label><label class="field">目标界面<select id="ui-gen-screen">')+options(UI_SCREENS)+uiMarkup('</select></label><label class="field" id="ui-gen-component-field">目标组件<select id="ui-gen-component">')+options(UI_COMPONENTS)+'</select></label></div>'+recipeSelectHtml('ui-gen-recipe',activeRecipe?.id||'')+uiMarkup('<label class="field">本次材质与配色细则<textarea id="ui-gen-brief" rows="3" maxlength="1600" placeholder="例如：草莓奶霜白与樱桃粉胶囊圆角、双层缝线描边；或黑曜石天鹅绒配 1px 香槟金嵌线">')+esc(activeRecipe?.uiBrief||'')+uiMarkup('</textarea></label><label class="field">可编辑提示词模板<textarea id="ui-gen-template" rows="8" maxlength="6000"></textarea></label><p class="form-note">变量：{{title}} 作品名、{{style}} 作品风格、{{screen}} 界面、{{component}} 组件、{{contents}} 组件清单、{{brief}} 本次要求、{{width}} / {{height}} 尺寸。三个范围各自保存模板。</p><div class="ui-add-tools"><button id="ui-gen-reset">恢复当前默认模板</button><button id="ui-gen-save-template">保存模板到作品</button></div><div class="form-grid">')+field('输出宽度 px','ui-gen-width',1280,'number','min="256" max="2048" step="32"')+field('输出高度 px','ui-gen-height',960,'number','min="256" max="2048" step="32"')+uiMarkup('</div><p id="ui-gen-size-note" class="form-note"></p><details open><summary>实际提交提示词</summary><pre id="ui-gen-preview" style="white-space:pre-wrap;font-size:12px;line-height:1.7"></pre></details><p class="form-note">整套生成提交两项独立任务，不把开始界面与游戏内 UI 混在一张图。模板与参考输入交给所选工作流。原生透明输出取决于工作流；普通图像工作流使用纯色背景，生成后可继续精修。生成结果保留完整原图，可按需裁切后放入画布。</p><div id="ui-gen-reference-picker"></div><p id="ui-gen-status" role="status"></p><button id="ui-gen-submit" class="primary">生成素材</button>'));
    const refs=referencePicker('ui-gen-reference-picker',{projectId});
    const syncWorkflow=()=>{const w=selectedWorkflow();refs.setWorkflow(w);const stock=[DEFAULT_UI_TEMPLATES,uiTemplatesForWorkflow(null)];templates[mode]=$('ui-gen-template').value;for(const key of Object.keys(templates))if(stock.some(s=>s[key]===templates[key]))templates[key]=uiTemplatesForWorkflow(w)[key];$('ui-gen-template').value=templates[mode];const mapped=['width','height'].every(input=>w?.controls?.some(c=>c.input===input&&c.type==='number'));for(const id of ['ui-gen-width','ui-gen-height'])$(id).closest('label').hidden=!mapped;if(!mapped)$('ui-gen-size-note').textContent=uiText('所选工作流没有独立尺寸映射，本次沿用其保存的生成尺寸；模板中的尺寸仅作设计参考。');};$('ui-gen-workflow').onchange=()=>{syncWorkflow();preview();};
    $('ui-gen-mode').value=mode;$('ui-gen-screen').value=ensure().screen;$('ui-gen-template').value=templates[mode];
    const applySuggestedSize=()=>{
      const spec=mode==='component'?UI_COMPONENT_SIZES[$('ui-gen-component').value]:UI_MODULE_SIZES[$('ui-gen-screen').value]||{width:1280,height:960,note:'4:3 分件平铺资产板'};
      if(spec){$('ui-gen-width').value=spec.width;$('ui-gen-height').value=spec.height;$('ui-gen-size-note').textContent=uiText('已按所选范围自动匹配推荐画幅：')+spec.width+'×'+spec.height+'（'+spec.note+uiText('），可自由修改为 32 的倍数。');if(!['width','height'].every(input=>selectedWorkflow()?.controls?.some(c=>c.input===input&&c.type==='number')))$('ui-gen-size-note').textContent=uiText('所选工作流没有独立尺寸映射，本次沿用其保存的生成尺寸；模板中的尺寸仅作设计参考。');}
    };
    const preview=()=>{const screen=$('ui-gen-screen').value;$('ui-gen-screen').disabled=mode==='unified';$('ui-gen-component-field').hidden=mode!=='component';$('ui-gen-submit').textContent=mode==='unified'?uiText('分别生成两张界面素材'):uiText('生成素材');$('ui-gen-preview').textContent=(mode==='unified'?['title','ingame']:[screen]).map(screen=>UI_SCREENS[screen]+'\n'+expandUIPrompt($('ui-gen-template').value,uiPromptValues(context().project,{screen,component:$('ui-gen-component').value,brief:$('ui-gen-brief').value,width:$('ui-gen-width').value,height:$('ui-gen-height').value}))).join('\n\n');};
    $('ui-gen-recipe').onchange=e=>{const r=UI_STYLE_RECIPES.find(x=>x.id===e.target.value);if(r){$('ui-gen-brief').value=r.uiBrief;preview();}};
    $('ui-gen-mode').onchange=e=>{templates[mode]=$('ui-gen-template').value;mode=e.target.value;$('ui-gen-template').value=templates[mode];applySuggestedSize();preview();};
    $('ui-gen-component').onchange=()=>{applySuggestedSize();preview();};
    $('ui-gen-screen').onchange=()=>{applySuggestedSize();preview();};
    for(const id of ['ui-gen-brief','ui-gen-template','ui-gen-width','ui-gen-height'])$(id).oninput=preview;
    $('ui-gen-reset').onclick=()=>{$('ui-gen-template').value=uiTemplatesForWorkflow(selectedWorkflow())[mode];preview();};
    $('ui-gen-save-template').onclick=safe(async e=>{templates[mode]=$('ui-gen-template').value;const button=e.currentTarget;button.disabled=true;try{const p=await api('/projects/'+projectId+'/ui-templates',{revision:context().project.revision,templates});if(context().project.id===projectId)onProject(p);$('ui-gen-status').textContent=uiText('三种范围的模板已保存到当前作品');}finally{if(button.isConnected)button.disabled=false;}});
    $('ui-gen-submit').onclick=safe(async()=>{if(!selectedWorkflow())throw Error(uiText('请选择工作流'));for(const id of ['ui-gen-width','ui-gen-height'])if(!$(id).checkValidity())throw Error(uiText('输出尺寸须为 256–2048 之间的 32 的倍数'));templates[mode]=$('ui-gen-template').value;const input={workflowId:$('ui-gen-workflow').value,useWorkflowSize:!['width','height'].every(input=>selectedWorkflow()?.controls?.some(c=>c.input===input&&c.type==='number')),mode,screen:$('ui-gen-screen').value,component:$('ui-gen-component').value,brief:$('ui-gen-brief').value,templates,width:Number($('ui-gen-width').value),height:Number($('ui-gen-height').value)};const controls=[...$('modal-content').querySelectorAll('button,input,textarea,select')];controls.forEach(e=>e.disabled=true);try{$('ui-gen-status').textContent=uiText('正在准备独立生成任务…');input.references=selectedWorkflow().bindings?.some(b=>b.source==='reference')?await refs.prepare({required:false}):[];const result=await api('/projects/'+projectId+'/ui-media',input);if(result.errors?.length){$('ui-gen-status').textContent=uiText('已提交 ')+result.jobs.length+uiText(' 项；未提交：')+result.errors.map(e=>UI_SCREENS[e.screen]+'：'+e.message).join('；');toast($('ui-gen-status').textContent,true);return;}closeModal();toast(uiText('已提交 ')+result.jobs.length+uiText(' 项 UI 生成任务，完成后进入素材库'));}finally{controls.filter(e=>e.isConnected).forEach(e=>e.disabled=false);if($('ui-gen-screen'))preview();}});
    applySuggestedSize();syncWorkflow();preview();
  }
  function titleArtModal() {
    const workflows=context().boot.workflows,selectedWorkflow=()=>workflows.find(w=>w.id===$('ui-title-workflow').value);
    const activeRecipe=UI_STYLE_RECIPES.find(r=>r.id===ensure().config.designPresetId);
    const defaultTitleStyle=activeRecipe?activeRecipe.titleBrief:(context().project.style||'日式视觉小说风格')+'，主次笔画清晰易读，带干净高对比双层外描边，少量贴合世界观的微装饰';
    openModal(uiText('生成标题图片'),uiMarkup('<p class="form-note">使用所选工作流生成独立标题图片，完成后拖入 UI 画布。保留标题原文，不经过文字润色；生成后请检查错字与透明边缘。</p>')+field('标题原文','ui-title-text',context().project.title,'text','maxlength="120"')+recipeSelectHtml('ui-title-recipe',activeRecipe?.id||'')+uiMarkup('<label class="field">艺术字风格<textarea id="ui-title-style" rows="4" maxlength="1400">')+esc(defaultTitleStyle)+uiMarkup('</textarea></label><label class="field">工作流<select id="ui-title-workflow">')+workflowOptions(workflows,defaultWorkflow(context().boot.settings,'titleArt',workflows))+uiMarkup('</select></label><p class="form-note">支持参考输入的工作流可选风格参考；输出尺寸沿用工作流或本次可用的尺寸映射。</p><div id="ui-title-reference-picker"></div><p id="ui-title-status" role="status"></p><button id="ui-title-generate" class="primary">生成艺术字标题</button>'));
    $('ui-title-recipe').onchange=e=>{const r=UI_STYLE_RECIPES.find(x=>x.id===e.target.value);if(r)$('ui-title-style').value=r.titleBrief;};
    const projectId=context().project.id,refs=referencePicker('ui-title-reference-picker',{projectId}),sizes=outputSizePicker('ui-title-reference-picker',{width:1536,height:512});const sync=()=>{const w=selectedWorkflow();refs.setWorkflow(w);sizes.setWorkflow(w);};$('ui-title-workflow').onchange=sync;sync();
    $('ui-title-generate').onclick=safe(async event=>{const button=event.currentTarget;button.disabled=true;try{const size=sizes.value();$('ui-title-status').textContent=uiText('正在准备标题任务…');const w=selectedWorkflow();if(!w)throw Error(uiText('请选择工作流'));const references=w.bindings?.some(b=>b.source==='reference')?await refs.prepare({required:false}):[];await api('/projects/'+projectId+'/title-art-media',{workflowId:w.id,titleText:$('ui-title-text').value,prompt:$('ui-title-style').value,references,...size});closeModal();toast(uiText('艺术字标题已进入队列，完成后拖入画布'));}catch(error){$('ui-title-status').textContent=error.message;throw error;}finally{button.disabled=false;}});
  }
  function outputSizePicker(beforeId,defaults){
    const root=document.createElement('section');$(beforeId).before(root);let controls=[];
    root.innerHTML=uiMarkup('<label class="checkbox-label"><input type="checkbox" data-custom-size checked> 自定义本次输出尺寸</label><div class="form-grid" data-size-fields><label class="field">输出宽度（px）<input type="number" data-size-width></label><label class="field">输出高度（px）<input type="number" data-size-height></label></div><p class="form-note" data-size-note></p>');
    const q=s=>root.querySelector(s),custom=q('[data-custom-size]');
    const sync=()=>{q('[data-size-fields]').hidden=!custom.checked;q('[data-size-note]').textContent=custom.checked?uiText('直接控制生成画布，不会拉伸参考图。改变画幅后请检查构图与人物位置。'):uiText('本次沿用工坊中保存的输出宽高。');};custom.onchange=sync;
    return {setWorkflow(workflow){controls=['width','height'].map(input=>workflow?.controls?.find(c=>c.input===input&&c.type==='number'));root.hidden=controls.some(c=>!c);if(root.hidden)return;for(const c of controls){const input=q('[data-size-'+c.input+']');input.min=c.min;input.max=c.max;input.step=c.step;input.value=defaults[c.input];}sync();},value(){if(root.hidden||!custom.checked)return {};const values={};for(const c of controls){const input=q('[data-size-'+c.input+']');if(!input.value||!input.checkValidity())throw Error(uiText('输出')+(c.input==='width'?uiText('宽度'):uiText('高度'))+uiText('须为 ')+c.min+'–'+c.max+uiText(' 之间的 ')+c.step+uiText(' 的倍数'));values[c.input]=Number(input.value);}return values;}};
  }
  function referencePicker(rootId,{projectId}) {
    const root=$(rootId),chosen=new Map();let catalog=[],loaded=false,loadError='',capability=null,capacityError='',capacityDetail='',pending=Promise.resolve(),version=0,currentWorkflow;
    root.innerHTML=uiMarkup('<section class="ui-reference-controls"><h3>参考图片 <small data-reference-capacity>读取节点容量…</small></h3><p class="form-note">从素材库选择或导入本地图片，按编号逐张上传并接入节点。可在描述中使用「第 1 张参考图」。参考图按原比例用于编辑条件；生成画布由输出宽高控制。</p><div class="ui-add-tools"><button type="button" data-reference-library>从素材库选择</button><button type="button" data-reference-import>导入参考图片</button><button type="button" data-reference-clear>清空参考</button><button type="button" data-reference-retry hidden>重试读取节点</button></div><div class="ui-reference-selected"></div><div class="ui-reference-library" hidden><div class="form-grid"><label class="field">素材范围<select data-reference-scope><option value="project">当前作品</option><option value="all">整个工作区</option></select></label><label class="field">素材类型<select data-reference-kind><option value="all">所有图片</option><option value="portrait">角色立绘 / 差分</option><option value="background">背景</option><option value="ui">UI 素材</option></select></label></div><label class="field">搜索素材<input data-reference-search placeholder="角色名、素材名"></label><div class="ui-reference-grid"></div></div><p class="ui-reference-feedback" role="status"></p></section><p class="ui-reference-disabled form-note" hidden></p>');
    const query=s=>root.querySelector(s),feedback=message=>{query('.ui-reference-feedback').textContent=message;};
    const problem=document.createElement('p');problem.className='ui-reference-error';problem.setAttribute('role','alert');problem.hidden=true;query('h3').after(problem);
    function render() {
      const max=capability?.maxCount||0;
      query('[data-reference-capacity]').textContent=max?uiText('已选 ')+chosen.size+' / '+max+uiText(' 张（')+(capability.source==='comfyui'?uiText('节点实时容量'):uiText('工作流映射容量'))+'）':capacityError||uiText('读取节点容量…');
      for(const s of ['[data-reference-library]','[data-reference-import]'])query(s).disabled=!max;
      query('[data-reference-retry]').hidden=!capacityError;
      problem.hidden=!capacityDetail;problem.textContent=capacityDetail;
      query('.ui-reference-selected').innerHTML=[...chosen].map(([key,item],i)=>'<div class="ui-reference-chip"><img src="'+esc(item.url)+'" alt="'+esc(item.name)+'"><span>'+(i+1)+'. '+esc(item.name)+'</span><button type="button" data-reference-remove="'+esc(key)+'" aria-label="移除参考 '+esc(item.name)+uiMarkup('">移除</button></div>')).join('')||uiMarkup('<p class="form-note">尚未选择参考图片</p>');
      query('.ui-reference-selected').querySelectorAll('[data-reference-remove]').forEach(b=>b.onclick=()=>{chosen.delete(b.dataset.referenceRemove);render();});
      const scope=query('[data-reference-scope]').value,kind=query('[data-reference-kind]').value,search=query('[data-reference-search]').value.trim().toLowerCase();
      const items=catalog.filter(a=>(scope==='all'||a.references.some(r=>r.projectId===projectId))&&(kind==='all'||a.kind===kind)&&(!search||a.title.toLowerCase().includes(search)));
      query('.ui-reference-grid').innerHTML=!loaded?'<p class="form-note">'+esc(loadError||uiText('正在加载素材…'))+'</p>':items.map(a=>'<label class="ui-reference-option"><input type="checkbox" value="'+esc(a.asset.filename)+'"'+(chosen.has(a.asset.filename)?' checked':'')+'><img loading="lazy" src="'+esc(a.asset.url)+'" alt="'+esc(a.title)+'"><span>'+esc(a.title)+'</span></label>').join('')||uiMarkup('<p class="form-note">没有匹配图片，可改为整个工作区或导入。</p>');
      query('.ui-reference-grid').querySelectorAll('input').forEach(input=>input.onchange=()=>{const a=items.find(a=>a.asset.filename===input.value);if(!input.checked)chosen.delete(input.value);else if(chosen.size>=max){input.checked=false;feedback('当前节点最多支持 '+max+' 张参考图，请先移除一张。');return;}else chosen.set(input.value,{name:a.title,url:a.asset.url});feedback('已选择 '+chosen.size+' / '+max+' 张');render();});
    }
    query('[data-reference-library]').onclick=safe(async()=>{query('.ui-reference-library').hidden=!query('.ui-reference-library').hidden;if(!loaded&&!query('.ui-reference-library').hidden){try{const data=await api('/assets');const unique=new Map();for(const a of data.items)if(a.asset.mime.startsWith('image/')&&!unique.has(a.asset.filename))unique.set(a.asset.filename,a);catalog=[...unique.values()];loaded=true;}catch(error){loadError='素材加载失败：'+error.message;}render();}});
    for(const selector of ['[data-reference-scope]','[data-reference-kind]'])query(selector).onchange=render;
    query('[data-reference-search]').oninput=render;
    query('[data-reference-clear]').onclick=()=>{chosen.clear();feedback('参考图已清空');render();};
    query('[data-reference-import]').onclick=()=>{const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.multiple=true;input.onchange=safe(async()=>{try{const files=[...(input.files||[])];if(files.length+chosen.size>(capability?.maxCount||0))throw Error(uiText('当前节点最多支持 ')+capability.maxCount+uiText(' 张参考图'));for(const file of files){if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error(uiText('参考图仅支持 PNG/JPEG/WebP'));if(file.size>18*1024*1024)throw Error(uiText('单张参考图不得超过 18MB'));}for(const file of files){const base64=await fileBase64(file),url='data:'+file.type+';base64,'+base64;chosen.set('import-'+uuid(),{name:file.name,url,base64,mime:file.type});}feedback('已导入 '+files.length+' 张，仅用于本次参考；生成时上传。');render();}catch(error){feedback(error.message);throw error;}});input.click();};
    function setWorkflow(workflow){
      currentWorkflow=workflow;const ticket=++version,enabled=workflow?.bindings.some(b=>b.source==='reference');
      query('.ui-reference-controls').hidden=!enabled;query('.ui-reference-disabled').hidden=!!enabled;query('.ui-reference-disabled').textContent=uiText('此文生图工作流不接收参考图；如需图片参考，请选择已映射参考输入的工作流。');
      capability=null;capacityError='';capacityDetail='';render();
      pending=enabled?(async()=>{try{const value=await loadReferenceCapacity(api,workflow.id,{isCurrent:()=>ticket===version,onRetry:error=>{capacityError='正在自动重试…';capacityDetail=error.message;render();}});if(ticket!==version)return;capability=value;capacityError='';capacityDetail='';feedback(chosen.size>value.maxCount?'所选图片超过当前节点容量，请移除多余图片。':'每张图片独立输入，选择顺序即参考图编号。');}catch(error){if(ticket!==version)return;capacityError='无法读取节点容量';capacityDetail=error.message+'。已自动重试一次；可点击「重试读取节点」，或检查连接设置。';feedback('所选参考图片已保留，读取恢复后可继续。');}if(ticket===version)render();})():Promise.resolve();
      return pending;
    }
    query('[data-reference-retry]').onclick=()=>setWorkflow(currentWorkflow);
    render();
    return {
      setWorkflow,
      async prepare({required}){
        await pending;if(!capability)throw Error(uiText('尚未确认节点容量，请检查连接并重试读取节点。'));
        if(!chosen.size){if(required)throw Error(uiText('所选图片编辑工作流需要参考图片，请从素材库选择或导入。'));return [];}
        if(chosen.size>capability.maxCount)throw Error(uiText('当前节点最多支持 ')+capability.maxCount+uiText(' 张参考图'));
        if(capability.mode==='bindings'&&chosen.size!==capability.maxCount)throw Error(uiText('此工作流需要 ')+capability.maxCount+uiText(' 张参考图'));
        const references=[];
        for(const item of chosen.values()){
          try{
            if(!item.uploaded){
              let base64=item.base64,mime=item.mime;
              if(!base64){const response=await fetch(item.url);if(!response.ok)throw Error(uiText('素材读取失败 HTTP ')+response.status);const blob=await response.blob();if(blob.size>18*1024*1024)throw Error(uiText('单张参考图不得超过 18MB'));mime=blob.type;base64=await fileBase64(blob);}
              const ext={'image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp'}[mime];if(!ext)throw Error(uiText('参考图仅支持 PNG/JPEG/WebP'));
              feedback('正在上传第 '+(references.length+1)+' / '+chosen.size+' 张：'+item.name);
              item.uploaded=(await api('/comfy/reference',{filename:'gal-reference-'+uuid()+ext,base64})).reference;
            }
            references.push(item.uploaded);
          }catch(error){throw Error(uiText('参考图「')+item.name+uiText('」上传失败：')+error.message);}
        }
        return references;
      }
    };
  }
  return { focusProcessor, resetAfterRemoval:pid=>{const screen=drafts.get(pid)?.screen;drafts.delete(pid);recovery()?.remove('ui-draft:'+pid);if(context().project.id===pid&&screen)ensure().screen=screen;assetSelection.clear();void refresh();},imageDirty:refinery.isDirty,hasImageDrafts:refinery.hasDrafts,pendingImageDrafts:refinery.pendingDrafts,saveImage:refinery.save,saveImages:refinery.saveAll,save, sidebar, inspector, mountSidebar, mountInspector, mountStage, unmountStage, refresh, isDirty:()=>context().project?ensure().dirty:false, screen:()=>ensure().screen, config:()=>ensure().config, setScreen, useAsset:item=>safe(()=>add(item))() };
}

export async function loadReferenceCapacity(api,workflowId,{isCurrent=()=>true,onRetry=()=>{},wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  for(let attempt=0;attempt<2;attempt++){
    if(!isCurrent())return null;
    try{
      const value=await api('/workflows/'+workflowId+'/references');
      if(!isCurrent())return null;
      if(!Number.isInteger(value?.maxCount)||value.maxCount<1||value.maxCount>100)throw Error(uiText('节点容量响应无效，请检查工作流参考图映射'));
      return value;
    }catch(error){
      if(!isCurrent())return null;
      if(attempt)throw error;
      onRetry(error);await wait(700);
    }
  }
}

