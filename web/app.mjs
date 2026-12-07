import {uiMarkup, uiText} from './ui-text.mjs';
import {replacePanelHTML} from './panel-state.mjs';
import {WORKFLOW_ROLES,defaultWorkflow,workflowOptions,workflowAssignmentPayload,bindWorkflowAssignments} from './workflow-selection.mjs';
import {createImmersiveUI} from './immersive.mjs';
import {simpleTextModel,textModelLabel,modelRoutingHtml,bindModelRouting} from './model-routing.mjs';
import {createMechanicsEditor} from './mechanics-editor.mjs';
import {createTextReveal} from './text-reveal.mjs';
import {buildGallery} from './gallery.mjs';
import {projectContent} from './project-content.mjs';
import {foldRecent} from './panel-folds.mjs';
import {openScriptIO} from './script-io.mjs';
import {openWorkflowImport} from './workflow-import.mjs';
import {openMediaSettings} from './media-settings.mjs';
import {mountPlaybackControlsLayout} from './playback-controls.mjs';
import {createSaveCoordinator} from "./persistence.mjs";
import {createThemeStudio} from './theme-studio.mjs';
import {createCommandPalette} from './command-palette.mjs';
import {createVoiceVolumes} from "./voice.mjs";
import {audioAssetVolume,voicePlaybackVolume,dynamicModelForActor} from './staging.mjs';
import {openPublishPreview} from './publish-preview.mjs';
import {openStudioCommunity} from './studio-community.mjs';
import {openGameExport} from './game-export.mjs';
import {openSystemPrompts} from './system-prompts.mjs';
import {openEpisodes} from './episodes.mjs';
import {bindPromptEnhancerControl,changePluginEnabled,openPluginManager,promptEnhancerControl} from './plugin-manager.mjs';
import {pluginDetails} from './plugin-presentation.mjs';
import {openModelPreparation} from './model-preparation.mjs';
import {createSimpleModelAudit} from './simple-model-audit.mjs';
import {mountPortraitCropEntry,openCharacterMedia,openPortraitCrop} from './character-media-ui.mjs';
const [{ createAssetStudio }, { openWorldbookStudio }, { openWorkflowSettings, openPromptReceipt, loraSummary }, { createRecovery, restorePosition }, { createUIEditor }, { mountGameUI }, { normalizeGameUI, gameUIAssets }, { createGameUIActions }] = await Promise.all([
  import('./assets.mjs'), import('./worldbook.mjs'), import('./workflows.mjs'), import('./persistence.mjs'), import('./ui-editor.mjs'), import('./game-ui-player.mjs'), import('./ui-config.mjs'), import('./game-ui-actions.mjs')
]).catch(error => {
  document.getElementById('save-status').textContent = uiText('界面加载失败 · 请重启工作台服务后刷新');
  const notice = document.getElementById('toast'); notice.textContent = uiText('界面模块加载失败，可能是服务未重启或网络中断。请重启工作台服务后刷新；已有工程仍保存在本机。'); notice.className = 'error'; notice.hidden = false;
  throw error;
});
const $ = id => document.getElementById(id);
document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/ui.css"><link rel="stylesheet" href="/ui-components.css"><link rel="stylesheet" href="/game-ui.css">');

document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/webgal.css">');
document.querySelector('.canvas-toolbar').insertAdjacentHTML('beforebegin', uiMarkup('<div class="editor-modebar"><strong>素材编排与精修</strong><div id="ui-screen-tabs" class="tabs" hidden aria-label="UI 编辑画面"><button data-ui-screen="title">开始界面</button><button data-ui-screen="ingame">游戏内</button><label class="ui-submenu-picker">子界面<select id="ui-menu-screen"><option value="">选择子界面…</option><option value="save">存档 / 读档</option><option value="settings">设置</option><option value="gallery">鉴赏</option><option value="credits">制作名单</option></select></label></div><button id="ui-preview-saved">发布预览</button></div>'));
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const labels = { video:uiText('视频'), background: uiText('场景背景'), cg: uiText('特殊 CG'), portrait: uiText('角色立绘'), bgm: uiText('背景音乐'), sfx: uiText('环境音效'), voice: uiText('对白配音'), ui: uiText('游戏 UI') };
const paneNames={story:uiText('故事与角色'),script:uiText('剧本与命令块'),assets:uiText('素材画廊'),stage:uiText('舞台编排'),data:uiText('玩法与数值机制'),workflows:uiText('生成工作流'),ui:uiText('素材编排与精修'),live2d:uiText('Live2D 动态立绘')};
const statusLabels = { queued: '排队中', running: '生成中', ready: '已就绪', failed: '失败', cancelled: '已取消', interrupted: '待恢复' };
const S = { boot: null, project: null, sessionId: '', index: 0, line: 0, mode: 'create', pane: 'story', busy: false, audio: false, jobs: [], lastSfx: '', auto: null };
try{S.dynamicPortraits=localStorage.getItem('gal-dynamic-portraits')!=='false';}catch{S.dynamicPortraits=true;}
let toastTimer;
let immersiveUI,textWorkspace,audioLayers,libraryVoiceTranslation, dialogueTools, projectManager, voiceStudio, voicePlayer, voiceHelpers;
let recovery, storageWarning = false, loadSequence = 0;
const draftKey = () => 'script:' + [S.project.id, S.sessionId, frame()?.id].join('/');
function rememberPosition() {
  if (!S.project || !recovery) return;
  recovery.write('active-project', S.project.id);
  recovery.write('position:' + S.project.id, { sessionId: S.sessionId, turnId: frame()?.id, line: S.line, mode: S.mode, pane: S.pane, immersiveExecutionMode:S.immersiveExecutionMode });
}
function renderSaveStatus() {
  if (!S.project) return;
  const pending=[],stages=assetStudio.pendingDrafts().length,scripts=S.project.sessions.flatMap(s=>s.frames.map(f=>[s.id,f.id])).filter(([sid,tid])=>recovery?.read('script:'+S.project.id+'/'+sid+'/'+tid)).length;
  let count=0;
  function add(label,items=1){if(items){pending.push(label);count+=items;}}
  add('舞台编排 '+stages+' 个镜头',stages);add('剧本文字 '+scripts+' 个镜头',scripts);
  const images=uiEditor.pendingImageDrafts().length;
  add('素材精修 '+images+' 项',images);
  if(uiEditor.isDirty())add('游戏 UI');if(dialogueStyleStudio?.isDirty())add('对白样式');if(live2dStudio.isDirty())add('动态立绘');
  for(const task of saves.pending())add(task.label);
  for(const b of document.querySelectorAll('[data-save-all]')){b.disabled=savingAll||!S.project;b.textContent=savingAll?uiText('正在保存所有改动…'):uiText('一键保存所有改动')+(count?' · '+count:'');}
  const dirty=pending.length>0,button=$('quicksave-button');
  button.textContent=uiText('存档');button.dataset.unsaved=String(dirty);
  button.title=uiText('仅保存本浏览器的播放位置；工程修改请使用顶部“一键保存所有改动”。');
  const status=$('project-save-indicator');
  const detail=dirty?'未保存：'+pending.join('、'):uiText('工程修改已保存');if(status.textContent!==detail)status.textContent=detail;status.classList.toggle('has-unsaved',dirty);
  $('save-status').textContent=(dirty?uiText('有未保存更改 · ')+pending.join('、'):uiText('工程已保存 · 修订 ')+S.project.revision)+(storageWarning?uiText(' · 浏览器草稿保存失败'):'');
}

function toast(message, error = false) { clearTimeout(toastTimer); $('toast').textContent = message; $('toast').className = error ? 'error' : ''; $('toast').hidden = false; toastTimer = setTimeout(() => $('toast').hidden = true, error ? 14000 : 5500); }
async function api(path, body, method) {
  const response = await fetch('/api' + path, { method: method || (body === undefined ? 'GET' : 'POST'), headers: { 'Content-Type': 'application/json', ...(S.boot?.token ? { 'X-Studio-Token': S.boot.token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if(response.status===401){location.assign('/login');throw new Error(uiText('登录已失效，请重新登录；本地草稿会保留'));}
  const raw = await response.text();
  let data;
  // Empty or non-JSON bodies happen when the upstream restarts or a proxy
  // (e.g. Tailscale Serve) answers without a backend; surface that readably
  // instead of leaking a raw JSON.parse DOMException to the toast.
  try { data = raw ? JSON.parse(raw) : {}; }
  catch { throw new Error(uiText('服务响应异常（可能正在重启），请重试 · HTTP ') + response.status); }
  if (!response.ok) throw Object.assign(new Error(data.error || uiText('请求失败 HTTP ') + response.status),{status:response.status,pluginConflict:data.pluginConflict});
  if(path.split('?')[0]==='/settings'&&method==='PUT')window.dispatchEvent(new Event('studio-settings-changed'));
  return data;
}
// Language packs follow the same administrator-only installation path as the plugin manager.
export async function installLanguagePack(id) {
  const catalog = await api('/plugins');
  const pack = catalog.plugins.find(plugin => plugin.id === id);
  if (!pack || !catalog.canManage) throw Error(uiText('请联系管理员安装语言包'));
  if (pack.status === 'ready') return;
  if (pack.status === 'disabled') await changePluginEnabled(api,pack,true);
  else await api('/plugins/' + encodeURIComponent(id),{version:pack.version},'PUT');
}
const currentSession = () => S.project?.sessions.find(s => s.id === S.sessionId);
const frames = () => currentSession()?.frames || [];
const frame = () => frames()[S.index];
const route = suffix => '/projects/' + S.project.id + (suffix ? '/' + suffix : '');
const mutation = more => ({ revision: S.project.revision, sessionId: S.sessionId, ...more });
const saves=createSaveCoordinator({projectId:()=>S.project?.id});
const voiceVolumes=createVoiceVolumes({context:()=>S,api,onProject:setProject,redraw:render,saves});
let savingAll=false;
let dialogueStyleStudio=null;
const assetStudio = createAssetStudio({ onCatalog:data=>uiEditor.setCatalog(data), beforeRemove:async()=>{if(S.busy||savingAll)throw Error(uiText('请等待当前保存或制作完成'));await saveEverything({throwOnError:true});renderSaveStatus();if($('quicksave-button').dataset.unsaved==='true')throw Error(uiText('仍有未保存草稿，请先处理后移除素材'));},onRemoved:pid=>uiEditor.resetAfterRemoval(pid),isSource:()=>editingContent().target==='source', onSceneAsset:item=>textWorkspace.webgal.bindAsset(item), dialogueStyles:()=>dialogueStyleStudio, context: () => ({ ...S, frames: frames() }), recovery: () => recovery, api, toast, onProject: setProject, redraw: renderStage, openModal, onVoiceAsset: item => voiceStudio?.open(item), onScene: index => { S.index = index; S.line = 0; render(); }, onUIAsset: item => { S.pane = 'ui'; S.mode = 'create'; return uiEditor.useAsset(item); } });
const mechanicsEditor=createMechanicsEditor({context:()=>S,api,onProject:setProject,redraw:render,openModal,closeModal,toast});
const uiEditor = createUIEditor({ refresh:assetStudio.refresh, ensureCatalog:assetStudio.ensureCatalog, removeAssets:ids=>assetStudio.removeAssets(ids),dialogueStyles:()=>dialogueStyleStudio, context: () => S, recovery: () => recovery, api, toast, onProject: setProject, redraw: render, openModal, closeModal });
let sceneEffects=null,effectsEditor=null;
let studioAssistant, bootRequest=0;
let live2dStudio={render(){},refresh(){},canSwitchProject:()=>true,isDirty:()=>false};
const replayReveal=createTextReveal({onComplete:()=>{if(S.mode==='replay'&&S.pane!=='ui'&&previewScreen==='ingame'){gameActions?.observeLine(true);gameActions?.completeEnding();}}});
let gameActions, gameActionsKey = '', previewScreen = 'ingame', previewHide = false;
function runtimeActions(config) {
  const key = S.project.id + '/' + S.sessionId + '/' + S.project.revision;
  if (gameActionsKey !== key) {
    gameActions?.dispose(); replayReveal.dispose(); gameActionsKey = key;
    const gallery = buildGallery(S.project,{config:config.gallery});
    gameActions = createGameUIActions({ host: $('stage'), config, key: 'gal-ui-save-' + S.project.id + '-' + S.sessionId, progressKey:'gal-ui-progress-'+S.project.id, frames: frames(), canAdvance:()=>!voicePlayer?.busy()&&!replayReveal.busy(), characters: S.project.characters, gallery, renderMenu:(root,menu)=>mountGameUI(root,config,{screen:menu.screen,menu,onAction:()=>menu.close(),assetUrl:a=>a.url,typographyStyle:dialogueStyleStudio?.typographyStyle}), getPosition: () => ({ index: S.index, line: S.line }), seek: p => { if (!frames()[p.index]?.scene.lines[p.line]) return; replayReveal.dispose();S.index=p.index;S.line=p.line;render(); }, next: nextLine, onScreen: screen => { previewScreen=screen;previewHide=false;renderStage(); }, onHide:()=>{previewHide=!previewHide;renderStage();}, onPreferences:()=>renderStage(), onPlayback:()=>syncPlaybackControls(), onError:message=>toast(message,true) });
  }
  return gameActions;
}
function on(id, fn) { $(id)?.addEventListener('click', async e => { const button = e.currentTarget; if (button.disabled) return; button.disabled = true; try { await fn(e); } catch (error) { toast(error.message, true); } finally { if (button.isConnected) button.disabled = false; if(S.project)syncPlaybackControls(); } }); }
function openModal(title, html) { stopAutoplay(); $('modal-title').textContent = title; $('modal-content').innerHTML = html; if (!$('modal').open) $('modal').showModal(); }
function closeModal() { $('modal').querySelectorAll('audio').forEach(a=>a.pause());$('modal').close(); }
const openImagePreparation=()=>openModelPreparation({api,openModal});
const simpleModelAudit=createSimpleModelAudit({api,openModal,openImage:openImagePreparation,
  openText:()=>simpleConnectionModal()});
$('modal').addEventListener('close',()=>{$('modal').querySelectorAll('audio').forEach(a=>a.pause());});
function field(label, name, value = '', type = 'text', extra = '') { return '<label class="field">' + esc(uiText(label)) + '<input id="' + name + '" type="' + type + '" value="' + esc(value) + '" ' + extra + '></label>'; }
function area(label, name, value = '', extra = '') { return '<label class="field">' + esc(uiText(label)) + '<textarea id="' + name + '" rows="4" ' + extra + '>' + esc(value) + '</textarea></label>'; }
function speakerName(id) { return id==='player' ? (S.project.sessions.find(s=>s.id===S.sessionId)?.immersive?.player?.name||'你') : S.project.characters.find(c => c.id === id)?.name || '旁白'; }
function setProject(p) { S.project = p; if (!p.sessions.some(s => s.id === S.sessionId)) S.sessionId = p.sessions[0].id; S.index = Math.min(S.index, Math.max(0, frames().length - 1)); S.line = Math.min(S.line, (frame()?.scene.lines.length || 1) - 1); }
function projectOptions() { $('project-select').innerHTML = S.boot.projects.filter(p=>!p.archivedAt||p.id===S.project?.id).map(p => '<option value="' + p.id + '">' + esc((p.pinned?'★ ':'')+p.title+(p.archivedAt?'（已归档）':'')) + '</option>').join(''); if(S.project)$('project-select').value=S.project.id; }
function pluginStyle(filename) {
  if(document.querySelector('link[href="/'+filename+'"]')) return;
  const link=document.createElement('link');link.rel='stylesheet';link.href='/'+filename;document.head.append(link);
}
async function syncPluginPanels() {
  const enabled=S.boot.capabilities || {};
  if(enabled.live2d) {
    const {createLive2DStudio}=await import('./live2d.mjs');
    if(S.boot.capabilities.live2d) {
      if(!document.getElementById('live2d-studio')) {
        pluginStyle('live2d.css');
        live2dStudio=createLive2DStudio({context:()=>S,api,onProject:setProject,toast,redraw:render,uiText,uiMarkup});
      }
      if(!document.querySelector('.rail [data-pane="live2d"]')) {
        const anchor=$('rail-advanced-anchor');
        (anchor||document.querySelector('.rail-spacer')).insertAdjacentHTML(anchor?'afterend':'beforebegin',uiMarkup('<button data-pane="live2d" class="rail-button" title="动态立绘编辑">◇<span>Live2D</span></button>'));
      }
    }
  } else {
    document.querySelector('.rail [data-pane="live2d"]')?.remove();
    if(S.pane==='live2d') S.pane='story';
  }
  if(S.boot.capabilities?.studioAgent && !studioAssistant) {
    const {createStudioAgentPanel}=await import('./studio-agent.mjs');
    if(S.boot.capabilities.studioAgent && !studioAssistant) {
      pluginStyle('studio-agent.css');
      studioAssistant=mountStudioAssistant(createStudioAgentPanel);
    }
  } else if(!S.boot.capabilities?.studioAgent && studioAssistant) {
    studioAssistant.dispose();
    studioAssistant=undefined;
  }
}
async function refreshBoot(withPi=S.pane==='workflows') {
  const request=++bootRequest;
  const next=await api(withPi?'/bootstrap':'/bootstrap?pi=skip');
  if(request!==bootRequest)return;
  S.boot=next;
  await syncPluginPanels();
  applyAccess();projectOptions();renderConnection();
}
const pluginUpdates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('galhub-workspace-plugins') : null;
let pluginBootstrapRefresh;
let updateCheck, lastUpdateNotice='';
async function checkMarketUpdates(){
  if(updateCheck || !S.boot || document.hidden)return;
  updateCheck=true;
  try{
    const {updates}=await api('/plugins/market-updates');
    const newer=updates.filter(row=>row.newer);
    const signature=newer.map(r=>r.listing+'@'+r.editions[0].version).sort().join(',');
    const more=$('top-menu').querySelector('summary');
    if(newer.length){
      more.dataset.pluginUpdates=String(newer.length);
      const message=uiText('插件有可用更新')+' · '+newer.map(r=>r.pluginId+' '+r.editions[0].pluginVersion).join(', ');
      more.title=message;
      if(signature!==lastUpdateNotice)toast(message);
    }else{delete more.dataset.pluginUpdates;more.title=uiText('更多');}
    lastUpdateNotice=signature;
  } catch {} finally{updateCheck=false;}
}
window.addEventListener('focus',checkMarketUpdates);
window.addEventListener('workshop-plugins-changed',()=>void checkMarketUpdates());
document.addEventListener('visibilitychange',()=>void checkMarketUpdates());
setInterval(checkMarketUpdates,90000);

async function refreshPluginBootstrap() {
  await refreshBoot();
  if (S.project) render();
}
pluginUpdates?.addEventListener('message', async event => {
  if (!S.boot?.storage?.id || event.data !== S.boot.storage.id) return;
  try {
    await Promise.all([refreshWorkshopCatalog(), refreshPluginBootstrap()]);
  } catch (error) { toast(error.message,true); }
});
window.addEventListener('workshop-plugins-changed', event => {
  ++workshopCatalogRequest;
  workshopCatalogLoading = false;
  workshopCatalogError = '';
  workshopCatalog = event.detail;
  if (S.pane === 'workflows') renderSidebar();
  if (!S.boot?.storage?.id) return;
  pluginUpdates?.postMessage(S.boot.storage.id);
  pluginBootstrapRefresh = refreshPluginBootstrap();
  void pluginBootstrapRefresh.catch(error => toast(uiText('工坊入口更新失败：')+error.message,true));
});
function managePlugins(options = {}) {
  return openPluginManager({api,openModal,...options,onOpenMarket:()=>openStudioCommunity({tab:'plugins',onPluginImport:pendingImport=>managePlugins({...options,pendingImport})}),panelEntries:pluginPanelEntries,onPromptSetting:rememberPromptEnhancerSetting,onWorkshop:S.project && S.boot?.access?.role === 'admin' ? () => {
    closeModal();
    if (S.mode === 'live') document.querySelector('[data-mode="create"]')?.click();
    if (S.pane !== 'workflows') document.querySelector('.rail [data-pane="workflows"]')?.click();
  } : undefined,onChanged:async changed => {
    if (changed) return pluginBootstrapRefresh;
    await Promise.all([refreshWorkshopCatalog(), refreshPluginBootstrap()]);
  }});
}
function rememberPromptEnhancerSetting(setting) {
  S.boot.settings.promptEnhancer = setting;
  const box = $('workshop-enhance');
  if (box) box.defaultChecked = box.checked = setting.enabled !== false;
}
function pluginPanelEntries(plugin, canManage) {
  if (plugin.status !== 'ready') return [];
  const nativeProject = S.project && editingContent().target !== 'source';
  const go = (label, open) => ({label, open:() => {closeModal(); return open();}});
  return (plugin.capabilities || []).flatMap(capability => {
    if (!capability.ready) return [];
    const id = capability.id;
    if (capability.assetNode && S.project) {
      return [go(nativeProject?'打开素材工作台':'打开素材画廊', () => openProcessorWorkspace(plugin).catch(error => toast(error.message,true)))];
    }
    if (id === 'studio.assistant' && studioAssistant) return [go('打开制作助手', () => studioAssistant.open())];
    if (id === 'live2d.author' && nativeProject) return [go('Live2D 动态立绘编辑', () => showWorkshopPane('live2d'))];
    if (id === 'portrait.crop' && nativeProject) return [go('打开角色制作', () => {
      showWorkshopPane('story');
      ($('sidebar-content').querySelector('[data-character]') || $('add-character'))?.focus();
    })];
    if (capability.gameplay && nativeProject) return [go(uiText('打开玩法模块'), openWorkshopGameplay)];
    if (id.startsWith('media.') && canManage) {
      const protocol = id.slice(6);
      const preset = S.boot.mediaProtocols?.[protocol];
      if (preset) return [{label:'配置 '+preset.name, open:() => mediaSettings(protocol)}];
    }
    return [];
  });
}
function mediaSettings(protocol) {
  return openMediaSettings({api,boot:S.boot,openModal,esc,field,area,managePlugins,protocol,
    onSaved:async()=>{await refreshBoot();render();},toast});
}
function applyAccess(){void checkMarketUpdates();$('workspace-plugins').disabled=false;const admin=S.boot.access?.role==='admin';document.documentElement.dataset.role=S.boot.access?.role||'';$('workspace-mcp').hidden=!admin;$('settings-button').hidden=!admin;if($('access-button'))$('access-button').hidden=!admin;for(const b of document.querySelectorAll('[data-pane=workflows]'))b.hidden=!admin;if(!admin&&S.pane==='workflows')S.pane='story';$('access-identity').textContent=S.boot.capabilities.accessControl ? S.boot.access.name+' · '+(admin?uiText('管理员'):uiText('编辑者')) : uiText('个人工作区');}
async function loadProject(projectId) {
  if(savingAll&&projectId!==S.project?.id){projectOptions();toast(uiText('正在保存所有改动，请稍候再切换作品'));return;}
  if(S.busy)throw new Error(uiText('请等待当前剧情保存完成后再切换项目'));
  if(projectId!==S.project?.id&&!live2dStudio.canSwitchProject()){projectOptions();return;}
  const keepWorkshop = !!S.project && S.pane==='workflows' && S.mode==='create';
  rememberPosition();
  const sequence = ++loadSequence;
  try {
    const p = await api('/projects/' + projectId); if (sequence !== loadSequence) return;
    stopAutoplay();
    voicePlayer?.stop();audioLayers?.stop();$('bgm').pause();$('bgm').removeAttribute('src');$('sfx').pause();S.lastSfx='';gameActions?.dispose();previewScreen='ingame';S.jobs=[];
    setProject(p);
    const position=recovery?.read('position:' + p.id);
    Object.assign(S,restorePosition(p,position));
    if(keepWorkshop) Object.assign(S,{mode:'create',pane:'workflows'});
    S.immersiveExecutionMode=position?.immersiveExecutionMode==='advanced'||(position?.mode==='live'&&!position.immersiveExecutionMode)?'advanced':'simple';
    if(S.pane==='workflows'&&S.boot.access?.role==='admin')await refreshBoot(true);
    if(sequence!==loadSequence)return;
    if(S.pane==='live2d'&&!S.boot.capabilities?.live2d)S.pane='story';
    projectOptions(); $('player-action').value = recovery?.read('action:' + p.id)?.text || '';
    render(); await Promise.all([loadJobs(),assetStudio.refresh()]);
  } catch (error) { if (sequence === loadSequence && S.project) $('project-select').value = S.project.id; throw error; }
}
function renderConnection() { const c = S.boot.settings; const model = c.provider === 'pi' ? (c.piMode==='inherit'?c.piLocalModel?.model||'本地 pi 默认模型':c.piModel||'pi 默认模型') : c.provider === 'demo' ? '离线规则演示' : c.model || '尚未配置模型'; $('connection-label').textContent = uiText('按功能分配模型');$('connection-label').title=uiText('常规：')+textModelLabel(c)+uiText('\n沉浸：')+textModelLabel(c,'immersive')+uiText('\n助手：')+textModelLabel(c,'assistant'); $('generation-mode').textContent = c.provider === 'demo' ? uiText('DEMO · 非真实 AI') : model; $('bottom-status').textContent = c.provider === 'demo' ? uiText('当前为明确标注的离线演示') : uiText('使用本地服务 · 密钥不进入回放'); }
function editingContent(){return textWorkspace?.webgal.content()||projectContent(S.project);}
function render() {
  if(S.mode==='live')S.pane='story';
  document.body.classList.toggle('immersive-mode',S.mode==='live');
  const sourceContent=editingContent().target==='source';
  for(const pane of ['ui','live2d','data']){const button=document.querySelector('.rail [data-pane="'+pane+'"]');if(button)button.hidden=sourceContent;}
  if(sourceContent&&['ui','live2d','data'].includes(S.pane))S.pane='story';
  if(S.boot?.access?.role!=='admin'&&S.pane==='workflows')S.pane='story';
  if(S.mode==='replay')S.mode='create';
  live2dStudio.render();
  $('project-select').disabled = S.busy;
  document.querySelector('[data-mode="live"]').disabled=sourceContent||!immersiveUI||!S.project;
  $('advanced-immersive').disabled=sourceContent||!immersiveUI||!S.project;
  $('simple-immersive-toggle').checked=S.immersiveExecutionMode!=='advanced';
  $('simple-immersive-toggle').disabled=sourceContent||!immersiveUI||!S.project;
  if (S.mode === 'replay' && S.pane === 'stage') S.pane = 'story';
  document.body.dataset.workspacePane=S.pane;document.body.classList.toggle('dedicated-workspace',['assets','workflows','data'].includes(S.pane));
  const uiMode = S.pane === 'ui';
  document.body.classList.toggle('ui-editing', uiMode);
  $('ui-screen-tabs').hidden = !uiMode;$('ui-menu-screen').value=['save','settings','gallery','credits'].includes(uiEditor.screen())?uiEditor.screen():'';
  document.querySelectorAll('[data-ui-screen]').forEach(b=>b.classList.toggle('active', b.dataset.uiScreen === uiEditor.screen()));
  if (uiMode || S.mode !== 'replay') gameActions?.dispose();
  if(uiMode||['live2d','assets','workflows'].includes(S.pane))stopAutoplay();
  renderConnection(); assetStudio.mount(); renderSidebar(); renderStage(); renderTimeline(); renderInspector(); renderJobs();
  document.querySelectorAll('[data-mode]').forEach(b => {b.classList.toggle('active',b.dataset.mode===S.mode);b.setAttribute('aria-pressed',String(b.dataset.mode===S.mode));});
  document.querySelectorAll('[data-pane]').forEach(b => {b.classList.toggle('active',b.dataset.pane===S.pane);b.setAttribute('aria-pressed',String(b.dataset.pane===S.pane));});
  [...document.querySelectorAll('.rail [data-pane]')].filter(b=>!b.hidden&&getComputedStyle(b).display!=='none').forEach((b,i)=>{b.title=(paneNames[b.dataset.pane]||b.textContent.trim())+(i<5?' · Alt+'+(i+1):'');});
  $('mode-label').textContent = uiMode ? 'UI DESIGN' : { create: uiText('游戏演出编辑'), live: 'LIVE CREATION', replay: 'REPLAY' }[S.mode];
  $('composer-title').textContent = { create: uiText('与 AI 一起编写下一幕'), live: uiText('成为故事中的一员'), replay: uiText('回放已记录的世界线') }[S.mode];
  $('composer-hint').textContent = S.mode === 'replay' ? uiText('回放不调用模型。切换制作模式继续创作。') : uiText('文字先生成，素材异步就绪。每一步都留下记录。');
  $('player-action').disabled = S.busy || S.mode === 'replay';
  $('advance-button').disabled = sourceContent || S.busy || S.mode === 'replay' || !!frames().at(-1)?.scene.ending;
  $('start-button').disabled = sourceContent || S.busy || S.mode === 'replay'; $('export-button').disabled = !frames().length&&!S.project?.webgal; $('export-button').textContent=uiText('↗ 发布游戏');
  $('fork-button').disabled = sourceContent || S.busy || !frames().length; $('manual-button').disabled = sourceContent || S.busy;
  immersiveUI?.render();
}
let workshopCatalog, workshopCatalogRequest = 0, workshopCatalogLoading = false;
let workshopCatalogError = '', workshopPluginBusy = false;

async function refreshWorkshopCatalog() {
  const request = ++workshopCatalogRequest;
  workshopCatalogLoading = true;
  try {
    const catalog = await api('/plugins');
    if (request !== workshopCatalogRequest) return;
    workshopCatalog = catalog;
    workshopCatalogError = '';
    window.dispatchEvent(new CustomEvent('workshop-plugins-catalog-read',{detail:catalog}));
  } catch (error) {
    if (request === workshopCatalogRequest) workshopCatalogError = error.message;
  } finally {
    if (request === workshopCatalogRequest) {
      workshopCatalogLoading = false;
      if (S.pane === 'workflows') renderSidebar();
    }
  }
}

function workshopPluginEntries(project, sourceContent) {
  const plugins = workshopCatalog?.plugins.filter(plugin => plugin.installed) || [];
  const cards = plugins.map(plugin => {
    const enabled = plugin.enabled && plugin.status === 'ready';
    const actions = [];
    for (const capability of plugin.capabilities || []) {
      if (!enabled || !capability.ready) continue;
      const id = capability.id;
      if (capability.assetNode) {
        actions.push('<button type="button" data-plugin-workspace="'+esc(plugin.id)+'">'+uiText(sourceContent?'打开素材画廊':'打开素材工作台')+'</button>');
        if (sourceContent) actions.push('<small>'+(editingContent().kind==='mixed'?'切换到「镜头剧情」可使用素材精修画布。':'在素材画廊管理本项目文件。精修画布可在原生镜头工程中使用。')+'</small>');
      } else if (id === 'live2d.author') {
        actions.push(sourceContent?uiMarkup('<small>动态立绘编辑适用于原生镜头工程。</small>'):uiMarkup('<button type="button" id="workshop-live2d">Live2D 动态立绘编辑</button>'));
      } else if (id === 'studio.assistant') {
        actions.push(uiMarkup('<button type="button" id="workshop-assistant">打开制作助手</button>'));
      } else if (id === 'portrait.crop') {
        const targets = project.characters.filter(c => c.designPortrait);
        if (targets.length) {
          actions.push(uiMarkup('<label>裁切原画 <select id="workshop-crop-source">')+targets.map(c => '<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+uiMarkup('</select></label><button type="button" id="workshop-crop">原生立绘裁切</button>'));
        } else if (!sourceContent) {
          actions.push(uiMarkup('<small>为角色添加设定图后即可裁切。</small><button type="button" id="workshop-crop-characters">打开角色制作</button>'));
        } else {
          actions.push(uiMarkup('<small>为项目角色添加设定图后即可裁切。</small>'));
        }
      } else if (id === 'prompt.enhance' && workshopCatalog.canManage) {
        actions.push(promptEnhancerControl(S.boot.settings.promptEnhancer, 'workshop-enhance'));
      } else if (id.startsWith('media.')) {
        const protocol = id.slice(6);
        const preset = S.boot.mediaProtocols?.[protocol];
        if (preset) actions.push('<button type="button" data-media-protocol="'+esc(protocol)+'">配置 '+esc(preset.name)+'</button>');
      } else if (capability.gameplay) {
        actions.push(sourceContent?uiMarkup('<small>玩法绑定适用于原生镜头工程。</small>'):uiMarkup('<button type="button" data-workshop-gameplay>打开玩法模块</button>'));
      }
    }
    const status = uiText(plugin.status === 'disabled' ? '已禁用' : enabled ? '已启用' : '不可用');
    const displayName = plugin.thirdParty ? plugin.name : uiText(plugin.name);
    const canToggle = workshopCatalog.canManage && (enabled || plugin.status === 'disabled') && !plugin.error;
    const toggle = uiText(enabled ? '禁用' : '启用');
    const version = plugin.installedVersion || plugin.version;
    return '<article class="workflow-item" data-installed-plugin="'+esc(plugin.id)+'"><strong>'+esc(displayName)+uiMarkup('</strong><small>已安装 · ')+status+(version?' · '+esc(version):'')+'</small>'+
      pluginDetails(plugin)+
      (plugin.updateAvailable?uiMarkup('<small>可更新至 ')+esc(plugin.version)+'</small>':'')+
      (plugin.error?'<p class="form-note error">'+esc(plugin.error)+'</p>':'')+
      (plugin.activeJobs>0?'<p class="form-note">'+esc(plugin.activeJobs)+uiMarkup(' 项任务排队或执行中。</p>'):'')+
      '<div class="workshop-settings">'+actions.join('')+
      (canToggle?'<button type="button" data-installed-plugin-toggle="'+esc(plugin.id)+'" aria-label="'+toggle+esc(displayName)+'">'+toggle+'</button>':'')+
      (workshopCatalog.canManage&&(!canToggle||plugin.updateAvailable)?uiMarkup('<button type="button" data-installed-plugin-manage>前往插件管理</button>'):'')+'</div></article>';
  }).join('');
  const feedback = workshopCatalogError ? '<p class="form-note error">'+esc(workshopCatalogError)+uiMarkup('</p><button type="button" id="workshop-plugin-retry">重新读取插件</button>') :
    !workshopCatalog ? uiMarkup('<p class="form-note" role="status">正在读取工作区插件…</p>') :
    !plugins.length ? uiMarkup('<p class="form-note">暂无已安装插件。可在插件管理中查看可用插件。</p>') : '';
  return uiMarkup('<section id="workshop-installed"><h3>已安装插件</h3><p class="form-note">此工作区的所有项目共用以下插件。')+(workshopCatalog?uiText('管理员可更改启用状态。'):'')+'</p>'+feedback+cards+'</section>';
}

function showWorkshopPane(pane) {
  stopAutoplay();
  S.mode = 'create';
  S.pane = pane;
  render();
  if ($('visual-tools')) $('visual-tools').open = true;
}

function openWorkshopGameplay() {
  showWorkshopPane('data');
  document.querySelector('[data-gameplay-modules]')?.scrollIntoView({block:'nearest'});
}

async function openProcessorWorkspace(plugin) {
  const inputs = [...new Set((plugin?.capabilities || []).filter(c => c.ready && c.assetNode).flatMap(c => c.assetNode.inputs))];
  if (!S.project || !inputs.length) return;
  const importKind = ['background','bgm',...inputs].find(kind => inputs.includes(kind));
  if (editingContent().target === 'source') {
    assetStudio.focusLibrary();
    showWorkshopPane('assets');
    const mixed = editingContent().kind === 'mixed';
    toast(mixed?uiText('已打开当前项目的素材画廊。可导入素材，或切换到「镜头剧情」使用精修画布。'):uiText('已打开当前项目的素材画廊，可在此导入文件。精修画布可在原生镜头工程中使用。'));
    $('asset-studio')?.scrollIntoView({block:'nearest'});
    return;
  }
  uiEditor.focusProcessor(plugin.name, inputs, importKind);
  showWorkshopPane('ui');
  await uiEditor.refresh();
  const assets = $('ui-assets');
  if (S.pane === 'ui') assets?.scrollIntoView({block:'nearest'});
}

function bindWorkshopPlugins() {
  if (!workshopCatalog && !workshopCatalogLoading && !workshopCatalogError) void refreshWorkshopCatalog();
  on('workshop-plugin-retry', refreshWorkshopCatalog);
  on('workshop-live2d', () => showWorkshopPane('live2d'));
  on('workshop-assistant', () => studioAssistant?.open());
  on('workshop-crop', () => {
    const character = S.project.characters.find(c => c.id === $('workshop-crop-source').value && c.designPortrait);
    if (character) openPortraitCrop({character,project:S.project,api,openModal,closeModal,toast,onReturn:closeModal});
  });
  on('workshop-crop-characters', () => showWorkshopPane('story'));
  for (const button of $('workshop-installed').querySelectorAll('[data-plugin-workspace]')) {
    button.onclick = () => openProcessorWorkspace(workshopCatalog.plugins.find(p => p.id === button.dataset.pluginWorkspace)).catch(error => toast(error.message,true));
  }
  for (const button of $('workshop-installed').querySelectorAll('[data-installed-plugin-toggle]')) {
    button.onclick = async () => {
      if (workshopPluginBusy) return;
      const plugin = workshopCatalog.plugins.find(p => p.id === button.dataset.installedPluginToggle);
      if (!workshopCatalog.canManage || !plugin) return;
      const enabled = !plugin.enabled;
      workshopPluginBusy = true;
      button.disabled = true;
      try {
        await changePluginEnabled(api, plugin, enabled);
        toast(plugin.name+(enabled?uiText('已启用'):uiText('已禁用')));
      } catch (error) {
        const titles = error.pluginConflict?.projects?.map(p => p.title+(p.archived?'（已归档）':''));
        toast(error.message+(titles?.length?'（'+titles.join('、')+'）':''),true);
      } finally {
        workshopPluginBusy = false;
        if (button.isConnected) button.disabled = false;
      }
    };
  }
  for (const button of $('workshop-installed').querySelectorAll('[data-installed-plugin-manage]')) button.onclick = () => managePlugins();
  for (const button of $('workshop-installed').querySelectorAll('[data-media-protocol]')) button.onclick = () => mediaSettings(button.dataset.mediaProtocol);
  for (const button of $('workshop-installed').querySelectorAll('[data-workshop-gameplay]')) button.onclick = openWorkshopGameplay;
}
function renderSidebar() {
  if (!S.project) return;
  const p = S.project;
  let html = S.boot.capabilities?.textWorkspace ? '' : '<h2 class="side-title">' + esc(p.title) + uiMarkup('</h2><div class="side-subtitle">一个由你与 AI 共同创作的世界</div><div class="divider"></div>');
  const sourceContent=editingContent().target==='source';
  if(sourceContent&&!['workflows','assets','stage'].includes(S.pane)){
    html+=uiMarkup('<h3>场景素材</h3><p class="form-note">从项目素材库选择背景、角色、音乐或音效，插入当前场景。</p><button id="source-assets-open" class="full">选择素材并插入场景</button><button id="source-media-generate" class="full">生成 / 导入素材</button><button id="world-button" class="full">世界观与创作风格</button><p class="form-note">对白、分支和演出在左侧场景中编辑，使用上方发布预览检查效果。</p>');
  } else if (S.pane === 'story') {
    html += uiMarkup('<div class="small-label"><span>世界线</span><span>') + p.sessions.length + uiMarkup('</span></div><div class="branch-item"><span>⑂</span><select id="session-select" aria-label="切换世界线">') + p.sessions.map(s => '<option value="' + s.id + '"' + (s.id === S.sessionId ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + uiMarkup('</select></div><div class="small-label"><span>登场角色</span><button id="add-character" class="icon-button">＋</button></div>');
    html += p.characters.map(c => '<div class="character" role="button" tabindex="0" data-character="' + c.id + '"><span class="avatar">' + (c.portrait ? '<img src="'+esc(c.portrait.url)+'" alt="'+esc(c.name)+'立绘">' : esc(c.name[0])) + '</span><div>' + esc(c.name) + '<small>' + esc(c.description.slice(0, 18)) + '</small></div></div>').join('');
    html += uiMarkup('<button id="world-button" class="full" style="margin-top:12px">编辑世界观与风格</button><button id="worldbook-button" class="full" style="margin-top:8px">✦ 一句话生成世界书与大纲</button>');
    html += p.worldbook ? uiMarkup('<div class="info-card" style="margin-top:12px"><span>世界书已启用</span><strong>') + p.worldbook.entries.length + ' 条检索条目 · ' + p.worldbook.outline.acts.length + uiMarkup(' 个剧情阶段</strong></div>') : uiMarkup('<div class="side-note" style="margin-top:12px">一个故事，多种可能。<br>从任一镜头前分叉，探索另一种选择。已有世界线会完整保留。</div>');
    html += uiMarkup('<div class="side-note">生成后的世界书会在每次 AI 编剧请求中作为可检索背景注入。</div>');
  } else if (S.pane === 'script') {
    html += uiMarkup('<div class="small-label"><span>章节 / 镜头</span><span>') + frames().length + uiMarkup(' 个镜头</span></div>');
    html += frames().map((f, i) => '<button class="script-item' + (i === S.index ? ' selected' : '') + '" data-turn="' + i + '"><span class="script-number">' + String(i + 1).padStart(2, '0') + '</span><span><b>' + esc(f.scene.title) + '</b><small>' + esc(f.scene.location) + ' · ' + f.scene.lines.length + uiMarkup(' 个命令块</small></span><em>') + (f.scene.ending ? '结局' : '镜头') + '</em></button>').join('') || uiMarkup('<div class="empty">还没有章节。生成开场或手写第一个镜头，剧本会自动形成命令块。</div>');
    html += uiMarkup('<div class="divider"></div><div class="side-note">剧本不是一次性长文，而是由对白、旁白、选择、状态和素材命令组成的可回放事件。</div>');
  } else if (['assets','stage'].includes(S.pane)) {
    html += assetStudio.sidebar();

  } else if (S.pane === 'ui') {
    html += uiEditor.sidebar();
  } else if (S.pane === 'data') {
    html += mechanicsEditor.html();
  } else {
    html += uiMarkup('<h2>制作工坊</h2><button id="workshop-plugins" class="full">插件管理</button>')+workshopPluginEntries(p,sourceContent)+uiMarkup('<div class="workshop-settings"><button id="workshop-model-audit" data-simple-model-audit class="full">简易沉浸 · 模型自检</button><button id="workshop-model-preparation" class="full">本地图像模型准备</button></div>')+modelRoutingHtml(S.boot.settings,S.boot.pi?.models||[],S.boot.workflows,esc)+uiMarkup('<div class="workshop-settings"><button id="workshop-media-api">外部图片 / 音视频 API</button></div><button id="import-workflow" class="primary full">＋ 导入 API 工作流</button><p class="form-note">背景、立绘、音乐、音效使用独立工作流。明确映射输入节点后即可复用。</p>');
    html += [...S.boot.workflows].sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)).map(w => '<div class="workflow-item"><strong>' + esc(w.name) + '</strong><small>' + labels[w.kind] + ' · ' + Object.keys(w.graph).length + ' 节点 · ' + w.bindings.length + uiMarkup(' 输入映射</small>')+(w.builtin?'<p class="form-note">'+esc(w.note)+'</p>'+(w.lora?'<p class="form-note">LoRA：'+esc(loraSummary(w.lora))+'</p>':'')+'<button data-workflow-config="'+w.id+'">'+(w.lora?'模型 / LoRA / 参数 / 检查':'模型路径 / 参数 / 检查')+'</button>':'')+'</div>').join('') || uiMarkup('<div class="empty">暂无工作流。支持外部 ComfyUI API 格式 JSON。</div>');
    html += uiMarkup('<div class="divider"></div><button id="comfy-health" class="full">检查 ComfyUI 连接</button><p class="form-note">') + esc(S.boot.settings.comfy.baseUrl) + '</p>';
  }
  replacePanelHTML($('sidebar-content'),html,S.pane);
  if(S.pane==='workflows'){foldRecent($('sidebar-content'),'.workflow-item:not([data-installed-plugin])','workflows','展开更多工作流');bindModelRouting({root:$('sidebar-content'),api,toast,onSaved:async()=>{await refreshBoot();render();}});bindWorkflowAssignments({root:$('sidebar-content'),settings:S.boot.settings,api,toast,onSaved:async()=>{await refreshBoot();render();}});bindWorkshopPlugins();}
  if (['assets','stage'].includes(S.pane)) assetStudio.mountSidebar();
  if (S.pane === 'ui') uiEditor.mountSidebar();
  on('ui-import-processor-asset', e => libraryMediaModal(e.currentTarget.dataset.kind));
  if(S.pane==='data')mechanicsEditor.mount($('sidebar-content'));
  $('session-select')?.addEventListener('change', e => { S.sessionId = e.target.value; S.index = Math.max(0, frames().length - 1); S.line = 0; render(); });
  bindPromptEnhancerControl($('workshop-enhance'), {api,onSetting:rememberPromptEnhancerSetting,report:toast});
  on('workshop-system-prompts',systemPromptsModal);on('workshop-connections',settingsModal);on('workshop-media-api',()=>mediaSettings());
  on('workshop-plugins',()=>managePlugins());
  on('workshop-model-audit',simpleModelAudit.open);
  on('workshop-model-preparation',openImagePreparation);
  on('source-assets-open',()=>textWorkspace.webgal.bindAsset());on('source-media-generate',()=>libraryMediaModal());
  on('add-character', () => characterModal()); on('world-button', () => worldModal()); on('worldbook-button', worldbookModal); on('import-workflow', workflowModal);
  on('data-save', () => $('quicksave-button').click());
  on('data-load', () => $('quickload-button').click());
  on('comfy-health', async () => { const r = await api('/test/comfy', {}); toast(uiText('ComfyUI 已连接 · ') + r.devices.map(d => d.name).join(' / ')); });
}
for(const [action,label] of [['quicksave','快存'],['quickload','快读'],['save','存档'],['load','读档'],['skip','快进'],['history','回想'],['settings','设置'],['hide','隐藏'],['title','标题']]){const b=document.createElement('button');b.dataset.replayAction=action;b.textContent=label;b.hidden=true;b.onclick=()=>runtimeActions(normalizeGameUI(S.project.gameUI)).action(action);document.querySelector('#game-controls .game-options').append(b);}
const playbackLayout=mountPlaybackControlsLayout($('stage'),$('game-controls'));
function canNextLine(){return !!frame()&&(S.line<frame().scene.lines.length-1||S.index<frames().length-1);}
function stopAutoplay(){if(S.auto)clearInterval(S.auto);S.auto=null;gameActions?.stop();$('autoplay-button').textContent=uiText('自动：关');$('autoplay-button').setAttribute('aria-pressed','false');}
function syncPlaybackControls(){
  const f=frame(),unavailable=!f||S.busy||['ui','live2d'].includes(S.pane);
  if((!canNextLine()||unavailable)&&(S.auto||gameActions?.playback()))stopAutoplay();
  $('game-controls').hidden=!f||['ui','live2d'].includes(S.pane)||$('stage').classList.contains('ui-title-screen');
  $('previous-line').disabled=unavailable||!(S.index||S.line);
  $('next-line').disabled=unavailable||!canNextLine();
  $('autoplay-button').disabled=unavailable||!canNextLine();
  for(const [id,on,label] of [['autoplay-button',S.mode==='replay'?gameActions?.playback()==='auto':!!S.auto,'自动'],['sound-button',S.mode==='replay'?gameActions?.preferences().sound:S.audio,'声音'],['dynamic-portraits-button',S.dynamicPortraits,'动态']]){
    $(id).textContent=label+'：'+(on?uiText('开'):uiText('关'));$(id).setAttribute('aria-pressed',String(on));
  }
  $('dynamic-portraits-button').hidden=!S.project||!assetStudio.stage().actors.some(a=>dynamicModelForActor(S.project.live2dModels,a));
  $('quicksave-button').disabled=unavailable;
  if($('data-save'))$('data-save').disabled=unavailable;
  let saved;try{saved=JSON.parse(localStorage.getItem('gal-save-'+S.project?.id)||'null');}catch{}
  $('quickload-button').disabled=unavailable||!S.project?.sessions.find(s=>s.id===saved?.sessionId)?.frames[saved?.index]?.scene.lines[saved?.line];
  if($('data-load'))$('data-load').disabled=$('quickload-button').disabled;
  const customActions=new Set(S.mode==='replay'&&S.project?.gameUI?.enabled!==false?(S.project?.gameUI?.screens?.ingame?.elements||[]).filter(e=>e.visible&&e.action).map(e=>e.action):[]);
  for(const b of document.querySelectorAll('[data-replay-action]')){b.hidden=S.mode!=='replay'||customActions.has(b.dataset.replayAction);b.setAttribute('aria-pressed',String(gameActions?.playback()===b.dataset.replayAction));}
  for(const [id,action] of [['autoplay-button','auto'],['fullscreen-button','fullscreen']])$(id).hidden=customActions.has(action);
  if(['quicksave','quickload','save','load','auto','skip','history','settings','hide','title','fullscreen'].every(a=>customActions.has(a)))$('game-controls').hidden=true;
  for(const b of $('game-ui-layer')?.querySelectorAll('button')||[])if(['auto','skip'].includes(b.dataset.action))b.setAttribute('aria-pressed',String(gameActions?.playback()===b.dataset.action));
  $('quicksave-button').hidden=$('quickload-button').hidden=S.mode==='replay';
  const full=document.fullscreenElement===$('stage');$('fullscreen-button').textContent=full?uiText('退出全屏'):uiText('全屏');$('fullscreen-button').setAttribute('aria-pressed',String(full));
}
document.addEventListener('fullscreenchange',syncPlaybackControls);
function renderStage() {
  rememberPosition(); renderSaveStatus();
  if(editingContent().target==='source'){uiEditor.unmountStage();stopAutoplay();$('bgm').pause();$('sfx').pause();voicePlayer?.stop();audioLayers?.stop();gameActions?.dispose();textWorkspace?.render();return;}
  const f = frame(); $('stage-empty').hidden = !!f; $('dialogue').hidden = !f; $('generating').hidden = !S.busy;
  const active = assetStudio.stage(), prefs=S.mode==='replay'?runtimeActions(normalizeGameUI(S.project.gameUI)).preferences():{};
  active.dialogueOpacity*=prefs.dialogueOpacity??1;
  const master=prefs.masterVolume??1,audible=!['assets','workflows','data'].includes(S.pane)&&(S.mode==='replay'?prefs.sound:S.audio);
  const effectSceneKey=S.project.id+'/'+S.sessionId+'/'+(f?.id||'empty')+'/'+(active.shotKey||'0');sceneEffects?.prepare(effectSceneKey);
  let gameUi = $('game-ui-layer');
  if (!gameUi) { gameUi = document.createElement('div'); gameUi.id = 'game-ui-layer'; $('stage').append(gameUi); }
  if (S.pane !== 'ui') uiEditor.unmountStage();
  gameUi.hidden = S.pane !== 'ui' && S.mode !== 'replay';
  if (gameUi.hidden) gameUi.replaceChildren();
  const bg = active.background?.url || '/scene.svg'; if ($('stage-background').getAttribute('src') !== bg) $('stage-background').src = bg;
  $('stage-background').alt = active.background ? (f?.scene.location || '当前场景背景') : '原创场景占位图';
  assetStudio.drawActors(active, f?.scene.lines[S.line]?.speaker);
  if (!f && active.actors.length) $('stage-empty').hidden = true;
  $('asset-status').textContent = assetStudio.isDirty() ? uiText('编排草稿 · 待应用到镜头') : active.background ? uiText('已保存编排 · 可离线回放') : uiText('背景为构图占位 · 请选用场景素材');
  $('scene-location').textContent = active.sceneLocation || f?.scene.location || uiText('潮汐车站 · 等待故事开始');
  $('scene-counter').textContent = f ? uiText('镜头 ') + (S.index + 1) + ' / ' + frames().length : uiText('还没有镜头');
  if (f) { const line = f.scene.lines[S.line] || f.scene.lines[0]; $('speaker-name').textContent = speakerName(line.speaker); $('dialogue-text').textContent = line.text; $('line-counter').textContent = String(S.line + 1).padStart(2, '0') + ' / ' + String(f.scene.lines.length).padStart(2, '0'); }
  const editingUI = S.pane === 'ui', config = editingUI ? uiEditor.config() : normalizeGameUI(S.project.gameUI);
  for(const name of ['accent','text','button','panel'])$('stage').style.setProperty('--ui-'+name,config.theme?.[name]||'');
  const screen = editingUI ? uiEditor.screen() : previewScreen;
  const titleScreen = (editingUI || S.mode === 'replay') && screen === 'title';
  $('stage').classList.toggle('ui-title-screen', titleScreen);
  $('stage').classList.toggle('ui-design-stage', editingUI);
  $('stage').classList.toggle('ui-dialogue-hidden', !editingUI && S.mode === 'replay' && previewHide);
  if (editingUI) { $('stage-empty').hidden=true; uiEditor.mountStage(); }
  else if (S.mode === 'replay') mountGameUI(gameUi, config, {screen, onAction:action=>runtimeActions(config).action(action), dialogue:{speaker:$('speaker-name').textContent,text:$('dialogue-text').textContent},dialogueStyle:active,typographyStyle:dialogueStyleStudio?.typographyStyle});
  if (titleScreen || (!editingUI && previewHide) || ((editingUI || S.mode==='replay') && config.enabled && config.screens.ingame.elements.some(e=>e.visible&&e.action==='dialogue'))) $('dialogue').hidden=true;
  sceneEffects?.sync({key:effectSceneKey,effects:(active.shotEffects||f?.effects||[]).filter(e=>!prefs.quickTransitions||e.kind!=='transition'),actors:active.actors,enabled:!!f&&!editingUI&&!titleScreen&&S.pane!=='live2d'&&!document.querySelector('.publish-preview')});
  if(S.mode==='replay'&&!editingUI&&screen==='ingame'&&f){gameActions.observeStage(active.background);gameActions.observeLine();replayReveal.show({id:[S.project.id,S.sessionId,f.id,S.line].join('/'),value:f.scene.lines[S.line].text,targets:[$('dialogue-text'),...gameUi.querySelectorAll('.ui-dialogue-region p')],effect:prefs.textEffect,charactersPerSecond:prefs.textSpeed,instant:gameActions.playback()==='skip'});}else replayReveal.dispose();
  syncPlaybackControls();
  playbackLayout.update(active);
  const atEnd = f && S.line === f.scene.lines.length - 1;
  if (f?.scene.ending && atEnd) $('choices').innerHTML = '<div class="ending">END · ' + esc(f.scene.ending) + '</div>';
  else if (atEnd && (S.mode==='live'||S.index === frames().length - 1) && S.mode !== 'replay') $('choices').innerHTML = f.scene.choices.map(c => '<button data-choice-id="'+esc(c.id)+'" data-choice="' + esc(c.label) + '"' + (S.busy ? ' disabled' : '') + '><span class="muted">' + c.id + ' / </span>' + esc(c.label) + '</button>').join('');
  else $('choices').innerHTML = '';
  $('bgm').volume = master*(prefs.bgmVolume??1)*active.bgmVolume*audioAssetVolume(S.project.audioVolumes,active.bgm); $('sfx').volume = master*(prefs.sfxVolume??1)*active.sfxVolume*audioAssetVolume(S.project.audioVolumes,active.sfx);
  if (!audible || !active.bgm || editingUI || titleScreen || document.querySelector('.publish-preview')) { $('bgm').pause(); if (!active.bgm) $('bgm').removeAttribute('src'); }
  else if ($('bgm').getAttribute('src') !== active.bgm.url || $('bgm').paused) { if ($('bgm').getAttribute('src') !== active.bgm.url) $('bgm').src = active.bgm.url; $('bgm').play().catch(() => toast(uiText('点击声音按钮启用音频'))); }
  const v=f?.voices?.[S.line];voicePlayer?.sync({id:[S.sessionId,f?.id,S.line,v?.asset.filename].join('/'),src:v?.asset.url,volume:master*(prefs.voiceVolume??1)*voicePlaybackVolume(v,S.project.audioVolumes),keepOnAdvance:prefs.keepVoiceOnAdvance,enabled:prefs.characterVoices?.[f?.scene.lines[S.line]?.speaker]!==false&&audible&&!editingUI&&!titleScreen&&!document.querySelector('.publish-preview')});
  if($('dialogue-voice-button'))$('dialogue-voice-button').disabled=!f||S.mode==='replay';
  audioLayers?.sync((active.audioEffects||[]).map(e=>({...e,src:e.asset.url,volume:master*(prefs.sfxVolume??1)*e.volume*audioAssetVolume(S.project.audioVolumes,e.asset)})),audible&&!editingUI&&!titleScreen&&!document.querySelector('.publish-preview'),S.sessionId);
  textWorkspace?.render();immersiveUI?.render();
  const effectKey = S.sessionId + f?.id + (active.sfxCueKey || '') + (active.sfx?.filename || '');
  if (!audible || !active.sfx || editingUI || titleScreen || document.querySelector('.publish-preview')) { $('sfx').pause(); S.lastSfx = ''; }
  else if (S.lastSfx !== effectKey) { S.lastSfx = effectKey; $('sfx').src = active.sfx.url; $('sfx').play().catch(() => {}); }
}
function renderTimeline() { $('turn-count').textContent = frames().length; $('timeline-items').innerHTML = frames().length ? frames().map((f, i) => '<button class="turn' + (i === S.index ? ' selected' : '') + '" data-turn="' + i + '"><small>SCENE ' + String(i + 1).padStart(2, '0') + (f.scene.ending ? ' · END' : '') + '</small><strong>' + esc(f.scene.title) + '</strong><span>' + esc(f.provenance?.demo ? '离线演示' : f.provenance?.provider === 'author' ? '作者编写' : 'AI · ' + (f.provenance?.model || '已记录')) + '</span></button>').join('') : uiMarkup('<div class="empty">你的故事轨迹会出现在这里。每个镜头都可以回看、编辑或分叉。</div>'); }
function scriptText(f) { return f.scene.lines.map(l => l.speaker + ' | ' + l.text).join('\n'); }
function resolveSpeakerId(raw) {
  const token = String(raw || '').trim();
  if (!token || token === 'narrator' || token === '旁白') return 'narrator';
  if (token==='player'||token===speakerName('player')) return 'player';
  const exact = S.project?.characters.find(c => c.id === token || c.name === token);
  return exact ? exact.id : token;
}
function parseLines(value) {
  return value.split('\n').filter(l => l.trim()).map(l => {
    const pipe = l.indexOf('|');
    if (pipe >= 0) return { speaker: resolveSpeakerId(l.slice(0, pipe)), text: l.slice(pipe + 1).trim() };
    const colon = l.match(/^([^：:\s]{1,32})[：:]\s*(.+)$/);
    if (colon && (colon[1] === '旁白' || colon[1] === 'narrator' || colon[1] === 'player' || colon[1] === speakerName('player') || S.project?.characters.some(c => c.name === colon[1] || c.id === colon[1]))) {
      return { speaker: resolveSpeakerId(colon[1]), text: colon[2].trim() };
    }
    return { speaker: 'narrator', text: l.trim() };
  });
}
function renderInspector() {
  const workshop=S.pane==='workflows';
  document.querySelector('.queue-section').hidden=!workshop;
  const hideScript=workshop||S.pane==='data'||S.pane==='assets'||editingContent().target==='source'||(S.pane==='story'&&S.boot.capabilities?.textWorkspace);
  $('inspector-content').hidden=hideScript;
  document.querySelector('.inspector').classList.toggle('empty-inspector',hideScript&&!workshop);
  if(hideScript){$('inspector-content').innerHTML='';return;}
  if (S.pane === 'stage') return assetStudio.renderInspector();
  if (S.pane === 'ui') { replacePanelHTML($('inspector-content'),uiEditor.inspector(),'ui'); uiEditor.mountInspector(); return; }
  const f = frame(), savedDraft = f && recovery?.read(draftKey()); let html = uiMarkup('<h3>镜头与剧本</h3><button id="script-io-open" class="full">导入文本 / JSON · 导出剧本</button>');
  if (!f) html += uiMarkup('<div class="info-card"><span>制作引擎</span><strong>事件驱动 · 生成即记录</strong></div><div class="info-card"><span>文字生成</span><strong>') + esc(textModelLabel(S.boot.settings)) + uiMarkup('</strong></div><div class="info-card"><span>图像 / 音乐 / 音效</span><strong>外部 ComfyUI 工作流</strong></div><p class="form-note">点击「生成开场」开始，或手写首个镜头。角色和世界观可随时编辑。</p>');
  else {
    html += field('镜头标题', 'edit-title', savedDraft?.title ?? f.scene.title) + field('地点', 'edit-location', savedDraft?.location ?? f.scene.location) + area('剧本 · 角色ID | 台词，每行一句', 'edit-script', savedDraft?.script ?? scriptText(f), 'rows="7"');
    html += '<p id="script-draft-status" class="form-note">' + (savedDraft ? '已恢复浏览器草稿 · 点击保存剧本应用' : '编辑时自动保留浏览器草稿；保存剧本后进入回放') + '</p><button id="discard-script" class="text-button"' + (savedDraft ? '' : ' hidden') + uiMarkup('>还原已保存剧本</button>');
    html += uiMarkup('<div class="form-note">可用角色：narrator') + S.project.characters.map(c => '、' + esc(c.id)).join('') + '</div>';
    html += uiMarkup('<div style="display:flex;gap:7px;margin:12px 0"><button id="polish-button" class="full">✦ AI 润色</button><button id="save-script" class="primary full">保存剧本</button></div><div class="divider"></div><h3>此刻的故事状态</h3><div class="state-list">') + (Object.entries(f.stateAfter).map(([k, v]) => '<span>' + esc(k) + ' · ' + esc(v) + '</span>').join('') || uiMarkup('<span>暂无状态变更</span>')) + uiMarkup('</div><p class="form-note">生成种子 ') + f.seed + uiMarkup('<br>当前分支独立保存；修改不会影响其他分支。</p>');
  }
  replacePanelHTML($('inspector-content'),html,S.pane);
  if(S.pane==='data'){
    const state=$('inspector-content').querySelector('.state-list');
    if(state){const heading=state.previousElementSibling,divider=heading?.previousElementSibling;state.nextElementSibling?.remove();state.remove();heading?.remove();if(divider?.classList.contains('divider'))divider.remove();}
  }
  on('script-io-open',()=>scriptImportModal());
  for (const id of ['edit-title', 'edit-location', 'edit-script']) $(id)?.addEventListener('input', () => {
    const saved = recovery.write(draftKey(), { title: $('edit-title').value, location: $('edit-location').value, script: $('edit-script').value, base:savedDraft?.base||{title:f.scene.title,location:f.scene.location,lines:f.scene.lines}, revision: savedDraft?.revision ?? S.project.revision });
    $('script-draft-status').textContent = saved ? uiText('草稿已自动保留 · 刷新可恢复 · 待保存剧本') : uiText('草稿保存失败，请勿关闭页面'); $('discard-script').hidden = false; renderSaveStatus();
  });
  on('discard-script', () => { recovery.remove(draftKey()); renderInspector(); renderSaveStatus(); });
  on('save-script', async () => {
    const projectId = S.project.id, key = draftKey(), turnId = frame().id;
    const submittedDraft = JSON.stringify(recovery.read(key));
    const patch = { title: $('edit-title').value, location: $('edit-location').value, lines: parseLines($('edit-script').value) };
    const p = await api(route('edit'), mutation({ turnId, patch }));
    if (JSON.stringify(recovery.read(key)) === submittedDraft) recovery.remove(key);
    if (S.project.id === projectId) { setProject(p); render(); } toast(uiText('剧本修改已记录'));
  });
  on('polish-button', polishModal);
}
let lastJobsRender = '';
function renderJobs() { const signature = JSON.stringify(S.jobs); if (signature === lastJobsRender) return; lastJobsRender = signature; const active = S.jobs.filter(j => ['queued', 'running'].includes(j.status)); $('job-count').textContent = active.length; $('jobs').innerHTML = S.jobs.map(j => '<div class="job ' + j.status + '"><div class="job-top"><strong>' + esc(j.assetName||(j.target==='title-cover'?'开始界面封面':j.uiSlot==='titleArt'?'艺术字标题':labels[j.kind])) + '</strong><span>' + (j.status==='running'?({enhancing:'提示词润色中',cropping:'原生裁切中','music-planning':'音乐写谱中','music-converting':'纯音乐转谱中'}[j.phase]||statusLabels[j.status]):statusLabels[j.status]) + (j.cached ? ' · 缓存' : '') + '</span></div><p>' + esc(j.error || (j.attachment==='stale'?(j.target==='portrait-crop'?'原图或基底已变化，裁片已保留在素材库。':j.target==='background-removal'?'立绘已变化，抠图结果已保留，未覆盖当前立绘。':'对白已修改，配音已保留在素材库，请重新绑定。'):j.params.prompt.slice(0, 80))) + '</p><button data-prompt-receipt="'+j.id+'">'+(j.processor==='native-rgba-crop-v1'?'裁切记录':'原文 / 润色结果')+'</button>' + (['failed', 'cancelled', 'interrupted'].includes(j.status) ? '<button data-job-retry="' + j.id + uiMarkup('">重试 / 恢复</button>') : ['running', 'queued'].includes(j.status) ? '<button data-job-cancel="' + j.id + uiMarkup('">取消本地等待</button>') : '') + '</div>').join('') || uiMarkup('<div class="queue-empty">素材会在后台生成。<br>在「素材」中手动生成，或在连接设置中启用自动生成。</div>');foldRecent($('jobs'),'.job','job-history','展开更多任务'); }
async function loadJobs() {
  if (!S.project) return;
  const projectId = S.project.id, sequence = loadSequence, old = S.jobs.map(j => j.id + j.status).join();
  const jobs = await api('/jobs?projectId=' + projectId);
  if (S.project.id !== projectId || sequence !== loadSequence) return;
  const completed = jobs.some(job => job.status === 'ready' && S.jobs.find(old => old.id === job.id)?.status !== 'ready');
  S.jobs = jobs; renderJobs();
  if (completed) window.dispatchEvent(new Event('studio-media-completed'));
  if (old !== jobs.map(j => j.id + j.status).join() && jobs.some(j => j.status === 'ready')) {
    const p = await api('/projects/' + projectId);
    if (S.project.id !== projectId || sequence !== loadSequence) return;
    setProject(p); live2dStudio.refresh(); assetStudio.refresh(); renderStage();
    if (['assets','story'].includes(S.pane) && !['TEXTAREA', 'INPUT'].includes(document.activeElement.tagName)) renderSidebar();
    const preview = $('character-portrait-preview'); if (preview) { const c = S.project.characters.find(c => c.id === preview.dataset.characterId); preview.innerHTML = portraitPreview(c, preview.dataset.selectedVariant || ''); }
  }
}
async function advanceStory(action) {
  if(S.mode==='live')return immersiveUI.send(action);
  if (S.busy || S.mode === 'replay') return;
  if (S.index < frames().length - 1) throw new Error(uiText('当前在历史镜头。请先分叉，或选择时间线最后一个镜头继续。'));
  S.busy = true; render();
  try { const p = await api(route('advance'), mutation({ action: action || $('player-action').value || '开始故事' })); setProject(p); S.index = frames().length - 1; S.line = 0; $('player-action').value = ''; recovery?.remove('action:' + p.id); if (p.warnings?.length) toast(uiText('文字已保存，素材任务提示：') + p.warnings.join('；'), true); await loadJobs(); }
  finally { S.busy = false; render(); }
}
function nextLine() {
  if (!frame() || S.busy || (S.mode==='replay'&&(previewScreen!=='ingame'||$('stage').querySelector('.ui-runtime-overlay')))) return;
  if(S.mode==='replay'){
    if(previewHide){previewHide=false;renderStage();return;}
    if(replayReveal.finish()&&gameActions?.playback()!=='skip')return;
  }
  if(S.line<frame().scene.lines.length-1)S.line++;
  else if(S.mode==='live'&&immersiveUI?.followContinuation())return;
  else if(S.mode==='live'&&frame().scene.ending)return;
  else if(S.mode==='replay'&&frame().scene.ending){stopAutoplay();gameActions?.completeEnding();return;}
  else if(S.index<frames().length-1){S.index++;S.line=0;renderInspector();renderTimeline();}
  else stopAutoplay();
  renderStage();
}
function previousLine(){
  if(S.busy)return;
  if(S.line>0)S.line--;
  else if(S.mode==='live'&&immersiveUI?.rewindLink())return;
  else if(S.index>0){S.index--;S.line=frame().scene.lines.length-1;renderInspector();renderTimeline();}
  renderStage();
}
async function scriptImportModal(createNew=false){
 if(S.boot.access?.role==='admin')await refreshBoot(true);
 if(!createNew&&!S.project)throw Error(uiText('请先打开项目或新建项目'));
 openScriptIO({$,openModal,closeModal,chooseFile,api,esc,createNew,context:()=>({project:S.project,models:S.boot.pi?.models||[]}),onImported:async r=>{if(createNew){rememberPosition();await refreshBoot();await loadProject(r.project.id);}else if(r.project.id===S.project.id)setProject(r.project);S.sessionId=r.sessionId;S.index=0;S.line=0;render();toast(createNew?uiText('已从剧本创建新项目'):uiText('剧本已追加导入'));}});
 if(!createNew)compatibilityImportOptions();
}
function compatibilityImportOptions(){
  if(!S.project)return;
  $('modal-content').insertAdjacentHTML('beforeend',uiMarkup('<details><summary>导入已有场景工程</summary><p>保留源文件的命令和资源。已有镜头剧情不会被转换或覆盖；两份内容分别编辑与发布。</p><button id="import-source-folder">选择 game 文件夹</button><button id="import-source-json">选择场景源文件 JSON</button></details>'));
  on('import-source-folder',()=>{closeModal();textWorkspace.webgal.importSource('folder');});on('import-source-json',()=>{closeModal();textWorkspace.webgal.importSource('source-import');});
}
function worldModal(isNew = false) {
  const p = S.project; openModal(isNew ? uiText('开始一部新作品') : uiText('世界观与创作风格'), field('作品名', 'world-title', isNew ? '未命名的故事' : p.title) + area('世界设定 / 故事目标', 'world-premise', isNew ? '' : p.premise) + area('叙事与视觉风格', 'world-style', isNew ? '中文视觉小说，细腻对话，有意义的选择。' : p.style) + '<div class="form-actions"><button id="save-world" class="primary">' + (isNew ? uiText('创建作品') : uiText('保存设定')) + '</button></div>');
  const saveExisting=!isNew&&trackProjectForm({key:'world/'+p.id,label:uiText('世界观与创作风格'),fields:{title:'world-title',premise:'world-premise',style:'world-style'},baseline:{title:p.title,premise:p.premise,style:p.style},current:()=>({title:S.project.title,premise:S.project.premise,style:S.project.style}),commit:body=>api('/projects/'+p.id,{...body,revision:S.project.revision},'PUT')});
  if(isNew){$('modal-content').insertAdjacentHTML('afterbegin',uiMarkup('<button id="new-from-script" class="primary">从已有剧本导入（TXT / JSON）</button><p class="form-note">先预览校验，再创建含角色、镜头与世界线的新项目。</p>'));on('new-from-script',()=>scriptImportModal(true));}
  on('save-world',async()=>{if(isNew){rememberPosition();const created=await api('/projects',{title:$('world-title').value,premise:$('world-premise').value,style:$('world-style').value,characters:[]});await refreshBoot();await loadProject(created.id);}else await saveExisting();closeModal();render();});
}
async function libraryMediaModal(kind=assetStudio.libraryTarget().kind){
  libraryVoiceTranslation=null;
  if(!labels[kind])kind='background';
  const target=assetStudio.libraryTarget(),directories=[{id:'common',name:'common · 共用素材'},...(S.project.assetChapters||[]).map(c=>({id:'chapter:'+c.id,name:c.name}))];
  openModal(uiText('生成 / 导入素材'),uiMarkup('<div class="form-grid"><label class="field">素材类型<select id="library-media-kind">')+Object.entries(labels).map(([k,v])=>'<option value="'+k+'"'+(k===kind?' selected':'')+'>'+v+'</option>').join('')+uiMarkup('</select></label><label class="field">归属目录<select id="library-media-folder">')+directories.map(d=>'<option value="'+d.id+'"'+(d.id===target.folder?' selected':'')+'>'+esc(d.name)+'</option>').join('')+'</select></label></div>'+field('素材名称','library-media-name','','text','maxlength="120" placeholder="例如 夜色钢琴 · 主菜单；可留空自动命名"')+'<label class="field">'+(kind==='voice'?uiText('配音稿（日语原文）'):labels[kind]+uiText('描述'))+'<textarea id="prompt-'+kind+'" rows="4" maxlength="4000">'+esc(frame()?.scene.media?.[kind]||'')+'</textarea></label>'+mediaInputs(kind)+(kind==='bgm'?uiMarkup('<label class="checkbox-label"><input id="library-music-enhance" type="checkbox" checked> 本次音乐先用当前文字模型润色描述（歌词保持原文）</label>'):'')+uiMarkup('<p class="form-note">素材名称独立于提示词；重名自动编号。生成和导入只进入素材库，不替换当前镜头。</p><div class="form-actions"><button data-upload-media="')+kind+uiMarkup('">导入本地素材</button><button data-generate-media="')+kind+uiMarkup('" class="primary">生成到素材库</button></div>'));
  if(kind==='voice'&&!selectedMediaWorkflow('voice')?.startsWith('api-')){voiceHelpers?.wireReference(kind,api,toast);if(S.boot.capabilities?.dialogueTools){const {translationFields,bindTranslation}=await import('./voice-translation.mjs');$('prompt-voice').closest('label').outerHTML=translationFields('prompt-voice','配音稿','','zh','');$('caption-voice').closest('label').outerHTML=translationFields('caption-voice','音色与情绪','穏やかで優しい若い女性。自然な会話。','ja','穏やかで優しい若い女性。自然な会話。');libraryVoiceTranslation={script:bindTranslation({prefix:'prompt-voice',kind:'dialogue',api,projectId:S.project.id}),caption:bindTranslation({prefix:'caption-voice',kind:'caption',api,projectId:S.project.id})};}}
  const selector=$('media-wf-'+kind);const apiNote=document.createElement('p');apiNote.className='form-note';selector.closest('label').after(apiNote);const updateApiNote=()=>{const isApi=selector.value.startsWith('api-');document.getElementById('modal-content').querySelectorAll('small').forEach(note=>note.hidden=isApi);apiNote.textContent=isApi?uiText('第三方 API 直接使用原文，跳过提示词润色。参考素材与参数以该 API 配置为准。'):'';const profile=S.boot.settings.media?.profiles?.find(p=>'api-'+p.id===selector.value);const medium=profile?.protocol==='novelai-image'&&profile.model.endsWith('-medium');const negative=$('negative-'+kind);if(negative){negative.disabled=medium;negative.title=medium?uiText('NAI5 Medium 使用固定负面提示词'):'';}if(profile?.protocol==='novelai-image')apiNote.textContent=uiText('NovelAI V5 文生图 · 宽高为 64 的倍数。')+(medium?uiText('Medium 固定 14 步、Euler Ancestral 和负面提示词。'):uiText('High 默认 23 步。'));if(isApi&&$('reference-'+kind))$('reference-'+kind).value='';if(isApi&&kind==='voice'&&libraryVoiceTranslation){$('prompt-voice').closest('.translation-field').outerHTML=area('配音稿 · 直接使用原文','prompt-voice',libraryVoiceTranslation.script.source());$('caption-voice').closest('.translation-field').outerHTML=area('音色与情绪','caption-voice',libraryVoiceTranslation.caption.source());libraryVoiceTranslation=null;}if($('voice-upload-reference'))$('voice-upload-reference').hidden=isApi;};selector.addEventListener('change',updateApiNote);updateApiNote();
  mountMediaSize(kind);
  $('library-media-kind').onchange=event=>libraryMediaModal(event.target.value);
}
function libraryMediaTarget(){const value=$('library-media-folder').value;return {target:'library',assetName:$('library-media-name').value.trim(),scope:value==='common'?'common':'chapter',chapterId:value==='common'?null:value.slice(8)};}
function worldbookModal() {
  openWorldbookStudio({saves,context:()=>S,onSaved:p=>{setProject(p);render();}, project: S.project, api, openModal, esc, toast, onApplied: async p => { setProject(p); await refreshBoot(); closeModal(); S.pane = 'story'; render(); await loadJobs(); } });
}
function portraitPreview(c, variantId = '') { const variant=c?.portraitVariants?.find(v=>v.id===variantId),asset=variant?.patch?.base||variant?.asset||c?.portrait,patch=variant?.patch; return (asset ? '<span style="position:relative;display:inline-block"><img src="'+esc(asset.url||'/assets/'+asset.filename)+'" alt="'+esc(c.name)+' · '+esc(variant?.label||uiText('演出基底'))+'">'+(patch?'<img src="'+esc(variant.asset.url||'/assets/'+variant.asset.filename)+uiText('" alt="表情局部" style="position:absolute;max-height:none;max-width:none;left:')+patch.rect.x/patch.canvas.width*100+'%;top:'+patch.rect.y/patch.canvas.height*100+'%;width:'+patch.rect.width/patch.canvas.width*100+'%;height:'+patch.rect.height/patch.canvas.height*100+'%">':'')+'</span>' : uiMarkup('<span>角色立绘插槽<br>生成后显示在这里</span>')) + (c?.portraitVariants?.length ? '<div class="portrait-variants">'+[{id:'',label:uiText('原始立绘')},...c.portraitVariants].map(v=>'<button type="button" data-portrait-variant="'+esc(v.id)+'" data-variant-character="'+esc(c.id)+'" class="'+(v.id===variantId?'active':'')+'">'+esc(v.label)+(v.asset?.alpha?' · 透明':'')+'</button>').join('')+'</div>' : ''); }
function characterModal(characterId) {
  const c = S.project.characters.find(c => c.id === characterId) || { id: 'character_' + (S.project.characters.length + 1), name: '', description: '', appearance: '', color: '#e2c18a' };
  const projectId = S.project.id;
  const portraitContext = {character:c,project:S.project,api,openModal,closeModal,toast,managePlugins,onReturn:()=>{
    if (S.project.id === projectId && S.project.characters.some(character=>character.id===c.id)) characterModal(c.id);
    else closeModal();
  }};
  openModal(characterId ? uiText('编辑角色卡 · ') + c.name : uiText('新增登场角色'),
    '<div id="character-portrait-preview" class="character-portrait-preview" data-character-id="'+esc(c.id)+'">'+portraitPreview(c)+'</div>' +
    '<div class="char-local-upload">' +
      uiMarkup('<button id="upload-character-portrait" type="button" class="primary">⇧ 上传本地立绘 (PNG/WebP)</button>') +
      uiMarkup('<input id="char-upload-variant" type="text" maxlength="60" placeholder="可选：填表情名（如 微笑）则存为差分">') +
    '</div>' +
    (c.designPortrait?'<div id="character-crop-entry"></div>':'') +
    '<div class="form-grid">' + field('角色 ID · 英文/数字', 'char-id', c.id, 'text', characterId ? 'readonly' : '') + field('角色名', 'char-name', c.name) + '<div class="span-2">' + area('身份 / 性格 / 关系备注', 'char-description', c.description, 'rows="3"') + area('立绘外观描述 · 可选（用于 AI 生图）', 'char-appearance', c.appearance, 'rows="2"') + '</div></div>' +
    '<div class="form-actions"><button id="preview-character" type="button"' + (!characterId ? ' disabled' : '') + uiMarkup('>放入舞台预览</button><button id="save-character" class="primary">保存角色设定</button></div>') +
    (characterId ? uiMarkup('<details class="character-generate"><summary>✦ AI 生成 / 抠图与立绘差分（可选）</summary>') + (c.portrait?uiMarkup('<div class="char-ai-tools"><button id="character-media-contract" type="button">构图、表情区域与固定声线</button><button id="rmbg-character" type="button">抠图当前立绘 · 保留原图</button></div>'):'')+area('立绘生成提示词','char-prompt',(c.appearance||c.description)+', adult character, Japanese visual novel character illustration, waist-up half-body, head and shoulders fully visible, large detailed face, centered single character, plain ivory background, soft pastel colors, clean line art, no text, no watermark')+mediaInputs('portrait')+field('差分 ID · 留空替换原始立绘','char-variant-id','','text','placeholder="例如 smile"')+field('差分名称','char-variant-label','','text','placeholder="例如 微笑"')+uiMarkup('<button id="generate-character-portrait" class="primary">生成并放入角色插槽</button><p class="form-note">普通本地立绘默认串联 RMBG 抠图并保留原图；原生透明工作流残色可用独立抠图。</p></details>') : uiMarkup('<p class="form-note">直接点击上方「⇧ 上传本地立绘」即可一步创建角色并绑定图片；保存角色后亦可使用 AI 生成。</p>'))
  );
  if ($('character-crop-entry')) void mountPortraitCropEntry($('character-crop-entry'),portraitContext);
  if(characterId){
    const workflow=$('media-wf-portrait'),variantId=$('char-variant-id'),purpose=$('character-purpose');
    const prompt=$('char-prompt'),reference=$('reference-portrait');
    const baseWorkflow=S.boot.settings.media?.assignments.portrait?'api-'+S.boot.settings.media.assignments.portrait:'builtin-krea2-t2i';
    const basePrompt=prompt.value,baseReference=reference.value,baseOptions=[...purpose.options];
    workflow.value=baseWorkflow;mountMediaSize('portrait');
    let variantMode=false;
    variantId.addEventListener('input',()=>{
      const next=!!variantId.value.trim();
      if(next===variantMode)return;
      variantMode=next;
      if(next){
        purpose.replaceChildren(new Option('完整透明立绘差分','full-variant'),new Option('仅脸部表情差分','expression'));
        workflow.value='builtin-qwen-image21-transparent';
        if(prompt.value===basePrompt)prompt.value='';
        if(reference.value===baseReference)reference.value='';
        prompt.placeholder=uiText('描述衣装、装备、姿态或状态的变化。参考图留空时使用此角色的全身透明原图。');
      }else{
        purpose.replaceChildren(...baseOptions);workflow.value=baseWorkflow;
        if(!prompt.value)prompt.value=basePrompt;
        prompt.placeholder='';
      }
      workflow.dispatchEvent(new Event('change'));
    });
    on('generate-character-portrait',async()=>{
      const id=variantId.value.trim();
      await api(route('character-media'),{characterId,portraitPurpose:purpose.value,...mediaSizeValue('portrait'),
        ...(id?{variant:{id,label:$('char-variant-label').value}}:{}),workflowId:workflow.value,prompt:prompt.value,
        negative:$('negative-portrait').value,reference:reference.value});
      toast(uiText('角色立绘已排队，完成后自动放入插槽'));await loadJobs();
    });
  }
  on('upload-character-portrait', async () => {
    const idVal = $('char-id').value.trim(), nameVal = $('char-name').value.trim();
    if (!nameVal) throw new Error(uiText('请先填写角色名再上传立绘'));
    chooseFile('image/png,image/jpeg,image/webp', async file => {
      let targetId = characterId || idVal;
      if (!S.project.characters.some(x => x.id === targetId)) {
        const nextChar = { ...c, id: targetId, name: nameVal, description: $('char-description').value, appearance: $('char-appearance').value };
        setProject(await api(route(''), mutation({ characters: [...S.project.characters, nextChar] }), 'PUT'));
      }
      const rawVar = $('char-upload-variant').value.trim();
      const variant = rawVar ? { id: 'var_' + (rawVar.replace(/[^a-zA-Z0-9_-]/g, '') || (Date.now().toString(36).slice(-5))), label: rawVar } : null;
      const updated = await api('/projects/' + S.project.id + '/library-upload', {
        revision: S.project.revision, scope: 'common', chapterId: null, kind: 'portrait',
        characterId: targetId, ...(variant ? { variant } : {}),
        assetName: nameVal + (variant ? ' · ' + variant.label : ' · 立绘'),
        filename: file.name, base64: await base64(file)
      });
      setProject(updated); await assetStudio.refresh(); render();
      characterModal(targetId);
      toast(variant ? uiText('已上传表情差分「') + variant.label + '」' : uiText('已绑定角色立绘「') + nameVal + '」');
    });
  });
  on('character-media-contract',()=>openCharacterMedia({...portraitContext,project:S.project,workflows:S.boot.workflows,onSaved:p=>{setProject(p);render();}}));
  on('rmbg-character',async()=>{const variantId=$('character-portrait-preview').dataset.selectedVariant||'',asset=variantId?c.portraitVariants?.find(v=>v.id===variantId)?.asset:c.portrait;await api(route('character-rmbg'),{characterId:c.id,variantId,sourceFilename:asset?.filename});toast(uiText('独立抠图已排队，原图会保留为差分'));await loadJobs();});
  on('preview-character', async () => { const variantId = $('character-portrait-preview').dataset.selectedVariant || ''; closeModal(); S.mode = 'create'; S.pane = 'stage'; render(); await assetStudio.previewCharacter(c, variantId); });
  const pick=c=>({id:c.id,name:c.name,description:c.description,appearance:c.appearance});
  const saveExisting=characterId&&trackProjectForm({key:'character/'+S.project.id+'/'+characterId,label:'角色设定 · '+c.name,fields:{id:'char-id',name:'char-name',description:'char-description',appearance:'char-appearance'},baseline:pick(c),current:()=>pick(S.project.characters.find(c=>c.id===characterId)),commit:next=>api(route(''),mutation({characters:S.project.characters.map(c=>c.id===characterId?{...c,...next}:c)}),'PUT')});
  on('save-character',async()=>{if(saveExisting)await saveExisting();else{const next={...c,id:$('char-id').value,name:$('char-name').value,description:$('char-description').value,appearance:$('char-appearance').value};setProject(await api(route(''),mutation({characters:[...S.project.characters,next]}),'PUT'));}closeModal();render();});
}
const _mediaInputs = mediaInputs;
mediaInputs = kind => _mediaInputs(kind) + (kind === 'portrait' ? uiMarkup('<label class="field">立绘用途<select id="character-purpose"><option value="stage">演出 · 半身 / 胸像</option><option value="design">鉴赏 · 全身设定</option></select></label>') : '');
function openVisualShotModal(editIndex = null, focusLine = 0) {
  const isEdit = Number.isInteger(editIndex) && !!frames()[editIndex];
  const targetFrame = isEdit ? frames()[editIndex] : null;
  const initialLines = isEdit && targetFrame.scene.lines?.length
    ? targetFrame.scene.lines.map(l => ({ speaker: l.speaker, text: l.text }))
    : [{ speaker: S.project.characters[0]?.id || 'narrator', text: '' }];
  const initialChoices = isEdit ? (targetFrame.scene.choices || []).map(c => typeof c === 'string' ? c : c.label) : [];
  let rows = initialLines, choices = [...initialChoices], rawMode = false;
  const locations = [...new Set(S.project.sessions.flatMap(s => s.frames.map(f => f.scene.location)).filter(Boolean))];
  const speakerOptions = sel => '<option value="player"'+(sel==='player'?' selected':'')+'>'+esc(speakerName('player'))+uiMarkup('（主角）</option>') + '<option value="narrator"' + (sel === 'narrator' ? ' selected' : '') + uiMarkup('>旁白</option>') + S.project.characters.map(c => '<option value="' + esc(c.id) + '"' + (sel === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');

  openModal(isEdit ? uiText('编辑分镜台词 · ') + targetFrame.scene.title : uiText('手写分镜与对白'),
    '<div class="form-grid">' +
      field('镜头标题', 'manual-title', isEdit ? targetFrame.scene.title : '第 ' + (frames().length + 1) + uiText(' 幕')) +
      field('所属章节（同章复用，建议每章少于10镜）','manual-chapter',isEdit?targetFrame.scene.chapter||'':frames().at(-1)?.scene.chapterEnd?'':frames().at(-1)?.scene.chapter||'') +
      '<label class="checkbox-label"><input id="manual-chapter-end" type="checkbox"'+(isEdit&&targetFrame.scene.chapterEnd?' checked':'')+uiMarkup('>本镜头完成本章叙事，下一镜开启新章</label>') +
      uiMarkup('<label class="field">场景地点<input id="manual-location" list="shot-locations" value="') + esc(isEdit ? targetFrame.scene.location : (frame()?.scene.location || uiText('未命名场景'))) + '"></label>' +
    '</div>' +
    '<datalist id="shot-locations">' + locations.map(loc => '<option value="' + esc(loc) + '">').join('') + '</datalist>' +
    '<div class="shot-editor-head">' +
      uiMarkup('<div class="tabs"><button type="button" id="shot-tab-visual" class="active">可视化逐句编写</button><button type="button" id="shot-tab-raw">批量文本速写</button></div>') +
      uiMarkup('<button type="button" id="shot-quick-char">＋ 快速新增角色</button>') +
    '</div>' +
    '<div id="shot-quick-char-bar" class="shot-quick-char-bar" hidden>' +
      uiMarkup('<input id="shot-new-char-name" placeholder="输入新角色名（如：夏织）" maxlength="80">') +
      uiMarkup('<button type="button" id="shot-new-char-save" class="primary">添加角色</button>') +
    '</div>' +
    '<div id="shot-visual-pane">' +
      '<div id="shot-lines-list" class="shot-lines-list"></div>' +
      uiMarkup('<div class="shot-lines-foot"><button type="button" id="shot-add-line">＋ 添加一句台词（在行内按 Enter 亦可快速换行）</button></div>') +
    '</div>' +
    '<div id="shot-raw-pane" hidden>' +
      '<div id="shot-speaker-chips" class="shot-speaker-chips"></div>' +
      area('批量剧本 · 支持「角色名：台词」或「角色ID | 台词」，每行一句', 'manual-script', rows.map(r => r.speaker + ' | ' + r.text).join('\n'), 'rows="7"') +
    '</div>' +
    '<details class="shot-branch-fold"' + (choices.length || targetFrame?.scene.ending ? ' open' : '') + '>' +
      uiMarkup('<summary>分支选项与结局设置 <small id="shot-branch-summary"></small></summary>') +
      '<div class="shot-branch-body">' +
        area('后续分支选项 · 每行一个（留空则为顺序推进到下一镜头）', 'manual-choices', choices.join('\n'), 'rows="3" placeholder="例如：\n追上去询问真相\n留在原地观察"') +
        field('结局名称 · 非结局留空（填写后本镜头作为路线终点）', 'manual-ending', isEdit ? (targetFrame.scene.ending || '') : '', 'text', 'placeholder="例如：True End · 海风回信"') +
      '</div>' +
    '</details>' +
    '<div class="form-actions"><button id="save-manual" class="primary">' + (isEdit ? uiText('保存本镜修改') : uiText('添加到当前世界线')) + '</button></div>'
  );

  function syncFromVisual() {
    rows = [...document.querySelectorAll('.shot-line-row')].map(el => ({
      speaker: el.querySelector('[data-line-speaker]').value,
      text: el.querySelector('[data-line-text]').value
    }));
    $('manual-script').value = rows.filter(r => r.text.trim() || rows.length === 1).map(r => r.speaker + ' | ' + r.text).join('\n');
  }
  function renderVisual(focusIdx = -1) {
    $('shot-lines-list').innerHTML = rows.map((r, idx) =>
      '<div class="shot-line-row" data-line-idx="' + idx + '">' +
        '<span class="shot-line-num">' + String(idx + 1).padStart(2, '0') + '</span>' +
        '<select data-line-speaker aria-label="第 ' + (idx + 1) + ' 句说话人">' + speakerOptions(r.speaker) + '</select>' +
        '<input data-line-text type="text" value="' + esc(r.text) + '" placeholder="输入台词或旁白描述…（Enter 新增下一句）" aria-label="第 ' + (idx + 1) + ' 句台词">' +
        '<div class="shot-line-ops">' +
          '<button type="button" data-line-up="' + idx + '" title="上移"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" data-line-down="' + idx + '" title="下移"' + (idx === rows.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" data-line-insert="' + idx + uiMarkup('" title="在下方插入一句">＋</button>') +
          '<button type="button" data-line-del="' + idx + '" title="删除本句"' + (rows.length <= 1 ? ' disabled' : '') + '>×</button>' +
        '</div>' +
      '</div>'
    ).join('');
    $('shot-speaker-chips').innerHTML = uiMarkup('<span class="muted">点击插入说话人：</span>') +
      [{ id: 'narrator', name: '旁白' }, {id:'player',name:speakerName('player')}, ...S.project.characters].map(c => '<button type="button" data-insert-speaker="' + esc(c.name) + '">' + esc(c.name) + '</button>').join('');
    $('shot-lines-list').querySelectorAll('[data-line-speaker],[data-line-text]').forEach(el => el.oninput = syncFromVisual);
    $('shot-lines-list').querySelectorAll('[data-line-text]').forEach((input, idx) => {
      input.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault(); syncFromVisual();
          rows.splice(idx + 1, 0, { speaker: rows[idx]?.speaker || 'narrator', text: '' });
          renderVisual(idx + 1);
        }
      };
    });
    $('shot-lines-list').querySelectorAll('[data-line-up]').forEach(b => b.onclick = () => { syncFromVisual(); const i = Number(b.dataset.lineUp); [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; renderVisual(i - 1); });
    $('shot-lines-list').querySelectorAll('[data-line-down]').forEach(b => b.onclick = () => { syncFromVisual(); const i = Number(b.dataset.lineDown); [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; renderVisual(i + 1); });
    $('shot-lines-list').querySelectorAll('[data-line-insert]').forEach(b => b.onclick = () => { syncFromVisual(); const i = Number(b.dataset.lineInsert); rows.splice(i + 1, 0, { speaker: rows[i]?.speaker || 'narrator', text: '' }); renderVisual(i + 1); });
    $('shot-lines-list').querySelectorAll('[data-line-del]').forEach(b => b.onclick = () => { syncFromVisual(); const i = Number(b.dataset.lineDel); if (rows.length > 1) { rows.splice(i, 1); renderVisual(Math.max(0, i - 1)); } });
    $('shot-speaker-chips').querySelectorAll('[data-insert-speaker]').forEach(b => b.onclick = () => {
      const ta = $('manual-script');
      const prefix = (ta.value && !ta.value.endsWith('\n') ? '\n' : '') + b.dataset.insertSpeaker + '：';
      ta.value += prefix; ta.focus();
    });
    syncFromVisual();
    if (focusIdx >= 0) $('shot-lines-list').querySelectorAll('[data-line-text]')[focusIdx]?.focus();
  }
  const updateBranchSummary = () => {
    const endVal = $('manual-ending').value.trim();
    const chCount = $('manual-choices').value.split('\n').filter(s => s.trim()).length;
    $('shot-branch-summary').textContent = endVal ? uiText('结局：') + endVal : chCount ? chCount + uiText(' 个分支选项') : uiText('顺序推进');
  };
  $('manual-choices').oninput = updateBranchSummary; $('manual-ending').oninput = updateBranchSummary; updateBranchSummary();

  $('shot-tab-visual').onclick = () => {
    if (!rawMode) return;
    const parsed = parseLines($('manual-script').value);
    rows = parsed.length ? parsed : [{ speaker: 'narrator', text: '' }];
    rawMode = false; $('shot-visual-pane').hidden = false; $('shot-raw-pane').hidden = true;
    $('shot-tab-visual').classList.add('active'); $('shot-tab-raw').classList.remove('active');
    renderVisual();
  };
  $('shot-tab-raw').onclick = () => {
    if (rawMode) return;
    syncFromVisual(); rawMode = true;
    $('shot-visual-pane').hidden = true; $('shot-raw-pane').hidden = false;
    $('shot-tab-raw').classList.add('active'); $('shot-tab-visual').classList.remove('active');
    $('manual-script').focus();
  };
  $('shot-add-line').onclick = () => { syncFromVisual(); rows.push({ speaker: rows.at(-1)?.speaker || 'narrator', text: '' }); renderVisual(rows.length - 1); };
  $('shot-quick-char').onclick = () => { $('shot-quick-char-bar').hidden = !$('shot-quick-char-bar').hidden; if (!$('shot-quick-char-bar').hidden) $('shot-new-char-name').focus(); };
  on('shot-new-char-save', async () => {
    const name = $('shot-new-char-name').value.trim();
    if (!name) throw new Error(uiText('请输入角色名称'));
    if (!rawMode) syncFromVisual();
    let idx = S.project.characters.length + 1, id = 'char_' + idx;
    while (S.project.characters.some(c => c.id === id)) id = 'char_' + (++idx);
    const created = { id, name, description: '', appearance: '', color: '#e2c18a' };
    setProject(await api(route(''), mutation({ characters: [...S.project.characters, created] }), 'PUT'));
    $('shot-new-char-name').value = ''; $('shot-quick-char-bar').hidden = true;
    if (rows.length === 1 && !rows[0].text.trim()) rows[0].speaker = id;
    renderVisual(); toast(uiText('已创建角色「') + name + uiText('」，可直接选用'));
  });

  renderVisual(Math.min(focusLine, rows.length - 1));
  on('save-manual', async () => {
    if (!rawMode) syncFromVisual();
    const lines = parseLines($('manual-script').value);
    if (!lines.length) throw new Error(uiText('请至少填写一句台词或旁白'));
    const ending = $('manual-ending').value.trim();
    const choiceList = ending ? [] : $('manual-choices').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (isEdit) {
      const patch = { chapter:$('manual-chapter').value.trim(),chapterEnd:$('manual-chapter-end').checked,title: $('manual-title').value, location: $('manual-location').value, lines, choices: choiceList, ending: ending || '' };
      setProject(await api(route('edit'), mutation({ turnId: targetFrame.id, patch })));
      recovery?.remove('script:' + [S.project.id, S.sessionId, targetFrame.id].join('/'));
      S.index = editIndex; S.line = Math.min(S.line, lines.length - 1);
      closeModal(); render(); toast(uiText('分镜台词与选项已保存'));
    } else {
      const scene = { chapter:$('manual-chapter').value.trim(),chapterEnd:$('manual-chapter-end').checked,title: $('manual-title').value, location: $('manual-location').value, lines, choices: choiceList, ending: ending || null, stateDelta: {}, media: {} };
      setProject(await api(route('manual'), mutation({ scene })));
      S.index = frames().length - 1; S.line = 0; closeModal(); render(); toast(uiText('已添加新分镜到当前世界线'));
    }
  });
}
function manualModal() { openVisualShotModal(null, 0); }
function forkModal() { openModal(uiText('开启另一条世界线'), field('新分支名称', 'fork-name', '世界线 ' + (S.project.sessions.length + 1)) + uiMarkup('<p class="form-note">保留当前镜头之前的内容。当前镜头及其后续由新的选择重新生成；父分支不变。</p><div class="form-actions"><button id="confirm-fork" class="primary">创建分支</button></div>')); on('confirm-fork', async () => { setProject(await api(route('fork'), mutation({ index: S.index - 1, name: $('fork-name').value }))); S.sessionId = S.project.sessions.at(-1).id; S.index = Math.max(0, frames().length - 1); S.line = Math.max(0, (frame()?.scene.lines.length || 1) - 1); S.mode = 'live'; closeModal(); render(); }); }
function polishModal() {
  const source = $('edit-script').value, turnId = frame().id, sessionId = S.sessionId;
  openModal(uiText('AI 编写与润色'), area('编辑要求', 'polish-instruction', '保留人物身份、事实与角色ID前缀，让文字更自然、有画面感。') + area('原文', 'polish-source', source) + uiMarkup('<div class="form-actions"><button id="run-polish" class="primary">✦ 生成修改建议</button></div><div id="polish-result"></div>'));
  on('run-polish', async () => { $('polish-result').innerHTML = uiMarkup('<p class="form-note">正在等待模型……</p>'); const r = await api(route('polish'), { text: $('polish-source').value, instruction: $('polish-instruction').value }); $('polish-result').innerHTML = area('建议稿 · 可继续手改', 'polished-text', r.text) + uiMarkup('<button id="apply-polish" class="primary">应用到当前镜头</button>'); on('apply-polish', async () => { setProject(await api(route('edit'), { revision: S.project.revision, sessionId, turnId, patch: { lines: parseLines($('polished-text').value) } })); closeModal(); render(); toast(uiText('润色已应用，原始事件仍保留')); }); });
}
function systemPromptsModal(){openSystemPrompts({settings:S.boot.settings,api,openModal,onSaved:async settings=>{S.boot.settings=settings;render();}});}
function simpleConnectionModal(afterSave){
  const c=S.boot.settings,route=simpleTextModel(c);
  const protocols={'openai-chat':'OpenAI 兼容 · Chat Completions','openai-responses':'OpenAI · Responses',anthropic:'Anthropic · Messages',gemini:'Google Gemini · generateContent'};
  const options=Object.entries(protocols).map(([value,name])=>'<option value="'+value+'"'+(value===route.provider?' selected':'')+'>'+esc(uiText(name))+'</option>').join('');
  openModal(uiText('简易沉浸 · 文字 API'),uiMarkup('<p class="form-note">连接文字模型即可开始。此处与工坊共用独立 API 连接。更换服务地址的来源时，请重新填写所需密钥与高级参数。</p><label class="field">API 协议<select id="simple-protocol">')+options+'</select></label>'+
    field('API 地址','simple-url',c.baseUrl)+field('模型 ID','simple-model',route.model)+
    field(c.hasApiKey?'API Key（留空沿用）':'API Key（本地服务可留空）','simple-key','','password')+
    uiMarkup('<label class="field">缺少模型时优先下载源<select id="simple-model-source"><option value="modelscope">魔搭 ModelScope</option><option value="huggingface">Hugging Face</option></select></label><button id="simple-save" class="primary">保存并继续</button>'));
  $('simple-model-source').value=c.modelDownloadSource||'modelscope';
  on('simple-save',async()=>{
    const baseUrl=$('simple-url').value.trim(),model=$('simple-model').value.trim(),apiProvider=$('simple-protocol').value;
    if(!baseUrl||!model)throw Error(uiText('请填写 API 地址和模型 ID'));
    const apiKey=$('simple-key').value.trim();
    const changedHost=c.baseUrl&&new URL(baseUrl).origin!==new URL(c.baseUrl).origin;
    const settings={baseUrl,apiProvider,apiKey,modelDownloadSource:$('simple-model-source').value,clearApiKey:!!(changedHost&&!apiKey)};
    if(changedHost)settings.llmOptions={clearHeaders:true};
    if(!['pi','demo'].includes(c.provider))settings.provider=apiProvider;
    if(c.modelRouting?.immersive?.transport==='api')settings.modelRouting={immersive:{transport:'api',model}};
    else settings.model=model;
    await api('/settings?pi=skip',settings,'PUT');await refreshBoot();closeModal();render();
    void simpleModelAudit.check(true);
    if(afterSave)await afterSave();
  });
}
async function settingsModal() {
  await refreshBoot(true);
  const c = S.boot.settings;
  const providers = { pi: 'pi · 使用现有本地配置', 'openai-chat': 'OpenAI 兼容 · Chat Completions', 'openai-responses': 'OpenAI · Responses', anthropic: 'Anthropic · Messages', gemini: 'Google Gemini · generateContent', demo: '离线演示 · 规则剧本，非 AI' };
  const select = uiMarkup('<label class="field span-2">文本生成入口<select id="cfg-provider">') + Object.entries(providers).map(([v, label]) => '<option value="' + v + '"' + (v === c.provider ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>';
  openModal(uiText('常规文字默认连接与媒体工作流'), uiMarkup('<p class="form-note">复用 pi 的模型与认证，或直接配置主流 API 协议。密钥仅保存在本地服务端，不进入工程备份与 HTML。</p><div class="form-grid">') + select + field('pi Provider', 'cfg-pi-provider', c.piProvider) + field('pi Model', 'cfg-pi-model', c.piModel) + '<div class="span-2">' + field('pi CLI JavaScript 文件路径（自动发现）', 'cfg-pi-cli', c.piCli) + '</div>' + field('API Base URL · 包含 /v1 或 /v1beta', 'cfg-url', c.baseUrl) + field('直接 API 模型 ID', 'cfg-model', c.model) + field('API Key · 留空保留已有值', 'cfg-key', '', 'password', 'autocomplete="new-password" placeholder="' + (c.hasApiKey ? '已保存密钥' : '可选：本地服务可留空') + '"') + field('直接 API 输出 token 上限', 'cfg-tokens', c.maxTokens, 'number') + field('后台响应重试次数 · 0–8（0 关闭）','cfg-retries',c.agent?.retryAttempts??3,'number','min="0" max="8"') + uiMarkup('</div><div class="form-actions"><button id="test-llm">保存并测试文字模型</button></div><h3 class="form-heading">ComfyUI · 外部素材工厂</h3><div class="form-grid">') + field('后端地址（支持 SSH 本地转发）', 'cfg-comfy-url', c.comfy.baseUrl) + field('后端 Bearer Token · 如需要', 'cfg-comfy-key', '', 'password', 'autocomplete="new-password"') + field('生成并发数 · 1–4', 'cfg-concurrency', c.comfy.concurrency, 'number') + '</div><label class="checkbox-label"><input id="cfg-agent" type="checkbox"'+(c.agent?.enabled!==false?' checked':'')+uiMarkup('> 允许模型使用当前工程的本地工具沙箱（仅项目工作区）</label><label class="checkbox-label"><input id="cfg-unlimited" type="checkbox"')+(c.agent?.unlimited===true?' checked':'')+uiMarkup('> 上限测试：不限制作助手单轮时长与工具次数（可手动停止）</label><label class="checkbox-label"><input id="cfg-research" type="checkbox"')+(c.agent?.researchEnabled===true?' checked':'')+uiMarkup('> 允许制作助手联网检索公开资料（仅查询与来源摘要）</label><label class="checkbox-label"><input id="cfg-enhance" type="checkbox"')+(!S.boot.capabilities?.promptEnhancer?uiText(' disabled title="请先安装素材提示词润色插件"'):c.promptEnhancer?.enabled!==false?' checked':'')+uiMarkup('> 自动润色素材提示词 · 当前文字模型（关闭后直接提交原文）</label><label class="checkbox-label"><input id="cfg-auto" type="checkbox"') + (c.comfy.autoGenerate ? ' checked' : '') + uiMarkup('> 每次生成剧本后自动排队素材（会调用模型）</label><div class="form-grid">') + Object.entries(WORKFLOW_ROLES).map(([kind,label])=>'<label class="field">'+label+uiMarkup('工作流<select id="cfg-wf-')+kind+'">'+workflowOptions(S.boot.workflows,defaultWorkflow(c,kind,S.boot.workflows),{emptyLabel:'不自动生成 / 手动选择'})+'</select></label>').join('') + uiMarkup('</div><details><summary>兼容旧项目的默认参考文件</summary><p class="form-note">新任务可在生成窗口按工作流选择参考素材。</p><div class="form-grid">') + Object.entries(labels).map(([k, label]) => field(label + '参考文件名 · 可选', 'cfg-ref-' + k, c.comfy.references[k] || '')).join('') + uiMarkup('</div></details><p class="form-note">参考文件指 ComfyUI input 目录中的名称，可用下方按钮上传。取消任务只停止本地等待，不中断共享服务器上其他人的任务。</p><div class="form-actions"><button id="upload-reference">上传参考图</button><button id="test-comfy">保存并测试 ComfyUI</button><button id="save-settings" class="primary">保存设置</button></div><div id="settings-result" class="modal-status"></div>'));
  $('cfg-tokens').closest('.form-grid').insertAdjacentHTML('afterend',uiMarkup('<details><summary>语言模型第三方网关高级配置</summary>')+field('自定义请求路径 · 留空使用协议默认路径','cfg-llm-path',c.llmOptions?.path||'')+area('额外请求参数 JSON','cfg-llm-params',JSON.stringify(c.llmOptions?.params||{},null,2))+area('私密请求头 JSON · 留空保留','cfg-llm-headers','')+uiMarkup('<label class="checkbox-label"><input type="checkbox" id="cfg-llm-clear">清除私密请求头</label><label class="checkbox-label"><input type="checkbox" id="cfg-key-clear">清除已保存 API Key</label></details>'));
  $('cfg-pi-provider').closest('label').insertAdjacentHTML('beforebegin',uiMarkup('<label class="field" id="cfg-pi-mode-field">pi 模型来源<select id="cfg-pi-mode"><option value="inherit"')+(c.piMode==='inherit'?' selected':'')+uiMarkup('>继承本地 pi 默认设置</option><option value="model"')+(c.piMode!=='inherit'?' selected':'')+uiMarkup('>指定 pi 服务商和模型</option></select></label>'));
  const syncConnectionFields=()=>{const pi=$('cfg-provider').value==='pi',api=!pi&&$('cfg-provider').value!=='demo';$('cfg-pi-mode-field').hidden=!pi;for(const id of ['cfg-pi-provider','cfg-pi-model'])$(id).closest('label').hidden=!pi||$('cfg-pi-mode').value==='inherit';$('cfg-pi-cli').closest('label').hidden=!pi;for(const id of ['cfg-url','cfg-model','cfg-key','cfg-tokens'])$(id).closest('label').hidden=!api;};
  $('cfg-provider').onchange=syncConnectionFields;$('cfg-pi-mode').onchange=syncConnectionFields;syncConnectionFields();
  $('save-settings').insertAdjacentHTML('beforebegin',uiMarkup('<button id="llm-system-prompts" type="button">LLM 系统提示词</button><button id="media-api-settings" type="button">第三方图像 / 视频 / 音频 API</button>'));
  $('save-settings').insertAdjacentHTML('beforebegin',uiMarkup('<p class="form-note">保存后立即用于后续请求、待执行与重试任务，无需重启。正在执行的请求继续使用原连接；切换服务器后重试会重新提交。</p>'));
  on('llm-system-prompts',systemPromptsModal);
  on('media-api-settings',async()=>{mediaSettings();});
  if(S.boot.capabilities?.dialogueVoice)$('cfg-comfy-url').closest('label').insertAdjacentHTML('afterend',field('配音 ComfyUI 地址（留空共用）','cfg-voice-url',c.comfy.voiceBaseUrl||'','url','placeholder="http://127.0.0.1:8189"'));
  async function save() { const selections=Object.fromEntries(Object.keys(WORKFLOW_ROLES).map(kind=>[kind,$('cfg-wf-'+kind).value])),workflowPayload=workflowAssignmentPayload(c,selections),assignments=workflowPayload.comfy.assignments,references={};for(const kind of Object.keys(labels))references[kind]=$('cfg-ref-'+kind).value; S.boot.settings = await api('/settings', { media:workflowPayload.media,llmOptions:{path:$('cfg-llm-path').value,params:JSON.parse($('cfg-llm-params').value||'{}'),...($('cfg-llm-headers').value.trim()?{headers:JSON.parse($('cfg-llm-headers').value)}:{}),clearHeaders:$('cfg-llm-clear').checked},clearApiKey:$('cfg-key-clear').checked,provider: $('cfg-provider').value, piMode:$('cfg-pi-mode').value, piProvider: $('cfg-pi-provider').value, piModel: $('cfg-pi-model').value, piCli: $('cfg-pi-cli').value, baseUrl: $('cfg-url').value, model: $('cfg-model').value, apiKey: $('cfg-key').value, maxTokens: Number($('cfg-tokens').value), agent: {enabled:$('cfg-agent').checked,researchEnabled:$('cfg-research').checked,unlimited:$('cfg-unlimited').checked,retryAttempts:Number($('cfg-retries').value)}, ...(S.boot.capabilities?.promptEnhancer?{promptEnhancer:{enabled:$('cfg-enhance').checked}}:{}), comfy: { baseUrl: $('cfg-comfy-url').value,...(S.boot.capabilities?.dialogueVoice?{voiceBaseUrl:$('cfg-voice-url').value}:{}), apiKey: $('cfg-comfy-key').value, concurrency: Number($('cfg-concurrency').value), autoGenerate: $('cfg-auto').checked, assignments, references } }, 'PUT'); $('cfg-llm-headers').value='';$('cfg-llm-clear').checked=false;$('cfg-key-clear').checked=false;$('cfg-key').value = ''; $('cfg-comfy-key').value = ''; renderConnection(); }
  on('save-settings', async () => { await save(); closeModal(); render(); toast(uiText('连接设置已即时生效，无需重启')); });
  for (const [button, target] of [['test-llm', 'llm'], ['test-comfy', 'comfy']]) on(button, async () => { await save(); $('settings-result').innerHTML = uiMarkup('<div class="result-note">正在连接，请稍候……</div>'); try { const result = await api('/test/' + target, {}); $('settings-result').innerHTML = '<div class="result-note">' + esc(target === 'llm' ? result.text : uiText('连接成功 · ') + result.devices.map(d => d.name).join(', ')) + '</div>'; } catch (error) { $('settings-result').innerHTML = '<div class="result-note error">' + esc(error.message) + '</div>'; } });
  on('upload-reference', async () => { await save(); chooseFile('image/png,image/jpeg,image/webp', async file => { const result = await api('/comfy/reference', { filename: file.name, base64: await base64(file) }); $('cfg-ref-portrait').value = result.reference; toast(uiText('已上传参考图。保存设置以绑定到立绘。')); }); });
}
function chooseFile(accept, callback) { const input = document.createElement('input'); input.type = 'file'; input.accept = accept; input.addEventListener('change', async () => { try { if (input.files[0]) await callback(input.files[0]); } catch (error) { toast(error.message, true); } }); input.click(); }
async function base64(file) { if (file.size > 18 * 1024 * 1024) throw new Error(uiText('文件不得超过18MB')); return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file); }); }
function workflowModal() {
  openWorkflowImport({$,openModal,field,area,labels,esc,chooseFile,api,complete:async workflow=>{
    const assignments={...S.boot.settings.comfy.assignments,[workflow.kind]:workflow.id};
    await api('/settings',{comfy:{assignments}},'PUT');
    await refreshBoot(true);S.pane='workflows';closeModal();render();toast(uiText('工作流已保存并设为默认'));
  }});
}

on('logout-button',async()=>{if(!confirm(uiText('退出登录？请先保存未保存的改动。')))return;await api('/auth/logout',{});location.assign('/login');});
on('script-io-menu',()=>{ $('top-menu').open=false;return scriptImportModal(!S.project); });
on('simple-model-audit-menu',()=>{ $('top-menu').open=false;simpleModelAudit.open(); });
on('model-preparation-menu',()=>{ $('top-menu').open=false;return openImagePreparation(); });
$('simple-immersive-toggle').onchange=()=>{S.immersiveExecutionMode=$('simple-immersive-toggle').checked?'simple':'advanced';rememberPosition();render();};
on('advanced-immersive',()=>{$('top-menu').open=false;if(editingContent().target==='source')throw Error(uiText('沉浸模式用于原生剧情工程'));return immersiveUI.enter('advanced');});
on('settings-button', settingsModal); on('modal-close', closeModal); on('new-project-button', () => worldModal(true));
async function publishPreview(){if(!S.project)return;if(editingContent().target==='source')return textWorkspace.webgal.preview();stopAutoplay();$('bgm').pause();$('sfx').pause();voicePlayer?.stop();audioLayers?.stop();gameActions?.dispose();const opening=openPublishPreview({api,project:S.project,sessionId:S.sessionId,gameUI:uiEditor.config(),getSnapshot:()=>({project:S.project,sessionId:S.sessionId,gameUI:uiEditor.config()}),hasStageDraft:assetStudio.isDirty(),hasDialogueDraft:!!dialogueStyleStudio?.isDirty(),onClose:renderStage});renderStage();await opening;}
on('ui-preview-saved',publishPreview);on('publish-preview-button',publishPreview);
const episodeButton=document.createElement('button');episodeButton.id='episodes-button';episodeButton.dataset.labelWide='';episodeButton.dataset.icon='▤';episodeButton.textContent=uiText('章节发布');episodeButton.title=episodeButton.textContent;$('export-button').after(episodeButton);
episodeButton.onclick=()=>openEpisodePanel();
function openEpisodePanel(episodeId){
  if(!S.project)return;if(editingContent().target==='source'){toast(uiText('章节发布用于原生镜头工程'),true);return;}
  const projectId=S.project.id;
  const saved=async()=>{if(S.project?.id!==projectId)throw Error(uiText('作品已切换，请重新打开章节发布'));await saveEverything({throwOnError:true});renderSaveStatus();if($('quicksave-button').dataset.unsaved==='true')throw Error(uiText('仍有未保存草稿，请处理后重试'));return S.project;};
  openEpisodes({episodeId,project:S.project,sessionId:S.sessionId,api,openModal,beforeSave:saved,onProject:p=>{S.project=p;render();},onContinue:e=>{S.sessionId=e.sessionId;S.index=currentSession().frames.length-1;S.line=0;closeModal();void immersiveUI.enter().catch(error=>toast(error.message,true));},onPreview:async(project,episodeId,versionId)=>{
    stopAutoplay();$('bgm').pause();$('sfx').pause();voicePlayer?.stop();audioLayers?.stop();gameActions?.dispose();
    await openPublishPreview({project,sessionId:project.episodes.find(e=>e.id===episodeId).sessionId,api,notice:'预览已冻结的章节版本，继续创作不会改变此版本。',createSnapshot:()=>api('/projects/'+projectId+'/preview',{revision:project.revision,episodeId,versionId}),onClose:renderStage});
  },onExport:(project,episodeId,versionId)=>openGameExport({project,episodeId,versionId,api,openModal,beforeExport:saved})});
};
document.querySelectorAll('[data-ui-screen]').forEach(button=>button.onclick=()=>uiEditor.setScreen(button.dataset.uiScreen));$('ui-menu-screen').onchange=e=>{if(e.target.value)uiEditor.setScreen(e.target.value);};
on('start-button', () => advanceStory()); on('advance-button', () => advanceStory()); on('next-line', () => {stopAutoplay();nextLine();}); on('previous-line', () => {stopAutoplay();previousLine();});
on('manual-button', manualModal); on('fork-button', forkModal);
on('empty-manual-button', manualModal); on('empty-character-button', () => characterModal()); on('empty-import-button', () => scriptImportModal(false));
on('autoplay-button', () => { if(S.mode==='replay'){runtimeActions(normalizeGameUI(S.project.gameUI)).action('auto');return;}if(S.auto)stopAutoplay();else if(canNextLine())S.auto=setInterval(()=>{if(!voicePlayer?.busy())nextLine();},4500);syncPlaybackControls(); });
on('dynamic-portraits-button',()=>{S.dynamicPortraits=!S.dynamicPortraits;try{localStorage.setItem('gal-dynamic-portraits',String(S.dynamicPortraits));}catch{}renderStage();});
on('sound-button', () => { if(S.mode==='replay'){runtimeActions(normalizeGameUI(S.project.gameUI)).toggleSound();return;}S.audio = !S.audio; if (!S.audio) { $('bgm').pause(); $('sfx').pause(); } else { S.lastSfx = ''; $('bgm').removeAttribute('src'); } renderStage(); });
on('fullscreen-button', () => document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen());
on('quicksave-button', () => { localStorage.setItem('gal-save-' + S.project.id, JSON.stringify({ sessionId: S.sessionId, index: S.index, line: S.line })); renderSaveStatus();toast($('quicksave-button').dataset.unsaved==='true'?uiText('播放位置已保存；工程仍有未保存更改，请点击“一键保存所有改动”。'):uiText('播放位置已保存')); });
on('quickload-button', () => { stopAutoplay(); const value = JSON.parse(localStorage.getItem('gal-save-' + S.project.id) || 'null'); if (!value || !S.project.sessions.find(s => s.id === value.sessionId)?.frames[value.index]?.scene.lines[value.line]) throw new Error(uiText('没有有效的保存位置')); S.sessionId = value.sessionId; S.index = value.index; S.line = value.line; S.mode = 'replay'; render(); });
on('studio-community-button',()=>openStudioCommunity({onPluginImport:pendingImport=>managePlugins({pendingImport})}));
on('export-button', async () => {
  if(!S.project)throw Error(uiText('工程正在加载，请稍后再导出'));
  if(editingContent().target==='source')return textWorkspace.webgal.publish();
  openNativeGameExport(S.project,S.sessionId);
});
function openNativeGameExport(project,sessionId){
  openGameExport({project,sessionId,api,openModal,beforeExport:async()=>{
    if(S.project?.id===project.id){await saveEverything({throwOnError:true});renderSaveStatus();if($('quicksave-button').dataset.unsaved==='true')throw Error(uiText('仍有未保存或冲突的草稿，请处理后再次导出'));return S.project;}
    return api('/projects/'+project.id);
  }});
}
on('workspace-mcp',async()=>{
  $('top-menu').open=false;
  const project=S.project;
  if(!project)return toast(uiText('请先选择工程'),true);
  const catalog=await api('/plugins');
  if(!catalog.plugins.some(p=>p.id==='project-mcp'&&p.status==='ready')){
    await managePlugins();return toast(uiText('请安装并启用「项目 MCP 接入」，然后重新打开外部 Agent 设置。'));
  }
  const {showMcpSettings}=await import('/plugin-assets/project-mcp/settings.mjs');
  await showMcpSettings({api,project,openModal,uiText,uiMarkup});
});
on('export-original-button', () => { if(projectManager)return projectManager.openExport(); const a = document.createElement('a'); a.href = '/api' + route('export-original') + '?sessionId=' + S.sessionId; a.download = ''; a.click(); toast(uiText('正在导出原始工程目录结构 ZIP')); });
on('workspace-plugins',()=>{ $('top-menu').open=false;return managePlugins(); });
$('project-select').addEventListener('change', e => loadProject(e.target.value).catch(e => toast(e.message, true)));
document.addEventListener('click', async event => {
  const target = event.target.closest('[data-pane],[data-mode],[data-turn],[data-character],[data-choice],[data-generate-media],[data-upload-media],[data-job-retry],[data-job-cancel],[data-workflow-config],[data-prompt-receipt],[data-media-reference],[data-portrait-variant],[data-open-library-generator]'); if (!target || target.disabled) return;
  try {
    if(target.hasAttribute('data-open-library-generator'))libraryMediaModal();
    if (target.dataset.pane) { if(target.dataset.pane==='workflows')await refreshBoot(true);stopAutoplay(); S.pane = target.dataset.pane; if (['assets','stage','ui'].includes(S.pane) && S.mode === 'replay') S.mode = 'create'; render(); if(['story','data','workflows'].includes(S.pane)&&$('visual-tools')){$('visual-tools').open=true;$('sidebar-content').scrollIntoView({block:'nearest'});} }
    if (target.dataset.mode==='live') {if(editingContent().target==='source')throw Error(uiText('沉浸模式用于原生剧情工程'));await immersiveUI.enter(S.immersiveExecutionMode);return;}
    if (target.dataset.mode) { S.mode = target.dataset.mode; previewScreen='ingame'; if (S.mode === 'replay' && ['assets','stage','ui'].includes(S.pane)) S.pane = 'story'; render(); }
    if (target.dataset.turn !== undefined) { stopAutoplay(); S.index = Number(target.dataset.turn); S.line = 0; render(); }
    if (target.dataset.character) characterModal(target.dataset.character);
    if(target.dataset.portraitVariant!==undefined){const c=S.project.characters.find(c=>c.id===target.dataset.variantCharacter),preview=$('character-portrait-preview');preview.dataset.selectedVariant=target.dataset.portraitVariant;preview.innerHTML=portraitPreview(c,target.dataset.portraitVariant);}
    if (target.dataset.choice) {if(S.mode==='live')await immersiveUI.choose(target.dataset.choice,target.dataset.choiceId);else await advanceStory(target.dataset.choice);}
    if (target.dataset.workflowConfig) await openWorkflowSettings({id:target.dataset.workflowConfig,api,openModal,esc,onSaved:async()=>{await refreshBoot();closeModal();render();toast(uiText('工作流参数已保存'));}});
    if (target.dataset.promptReceipt) openPromptReceipt({job:S.jobs.find(j=>j.id===target.dataset.promptReceipt),openModal,esc});
    if (target.dataset.mediaReference) { const kind=target.dataset.mediaReference;chooseFile('image/png,image/jpeg,image/webp',async file=>{const r=await api($('media-wf-'+kind)?.value.startsWith('api-')?'/media/reference':'/comfy/reference',{filename:file.name,base64:await base64(file)});if($('reference-'+kind))$('reference-'+kind).value=r.reference;toast(uiText('参考图已上传'));}); }
    if (target.dataset.generateMedia) { const kind = target.dataset.generateMedia; target.disabled = true;if(kind==='voice'&&libraryVoiceTranslation&&!$('media-wf-voice').value.startsWith('api-')){await Promise.all([libraryVoiceTranslation.script.ensure(),libraryVoiceTranslation.caption.ensure()]);if(!$('library-media-name').value.trim())$('library-media-name').value=libraryVoiceTranslation.script.source().trim().slice(0,120);} if (!$('media-wf-'+kind).value) throw new Error(uiText('请先导入并选择') + labels[kind] + uiText('工作流')); await api(route('media'), {...libraryMediaTarget(),...mediaSizeValue(kind),kind,workflowId:$('media-wf-'+kind).value,prompt:kind==='voice'&&$('media-wf-voice').value.startsWith('api-')&&libraryVoiceTranslation?libraryVoiceTranslation.script.source():$('prompt-'+kind).value,negative:$('negative-'+kind).value,reference:$('reference-'+kind)?.value||'',lyrics:$('lyrics-'+kind)?.value||'',...(kind==='bgm'?{musicMode:$('music-mode-bgm').value}:{}),...(kind==='voice'?{caption:$('media-wf-voice').value.startsWith('api-')&&libraryVoiceTranslation?libraryVoiceTranslation.caption.source():$('caption-voice').value}:{}),...(kind==='bgm'?{enhancePrompt:$('library-music-enhance').checked}:{}),...(kind==='sfx'&&$('duration-sfx')&&$('duration-sfx').value!==''?{durationSeconds:Number($('duration-sfx').value)}:{})});closeModal(); toast(uiText('素材已排队，完成后从库中手动应用')); await loadJobs(); }
    if (target.dataset.uploadMedia) { const kind = target.dataset.uploadMedia,projectId=S.project.id,revision=S.project.revision,destination=libraryMediaTarget(); chooseFile(kind==='video'?'video/mp4,video/webm':['bgm', 'sfx', 'voice'].includes(kind) ? 'audio/*' : 'image/png,image/jpeg,image/webp,image/gif', async file => {const p=await api('/projects/'+projectId+'/library-upload', {revision,...destination,kind,filename:file.name,base64:await base64(file)});if(S.project.id===projectId)setProject(p);await assetStudio.refresh();closeModal();render();toast(uiText('已导入素材库'));}); }
    if (target.dataset.jobRetry) { await api('/jobs/' + target.dataset.jobRetry + '/retry', {}); await loadJobs(); }
    if (target.dataset.jobCancel) { await api('/jobs/' + target.dataset.jobCancel + '/cancel', {}); await loadJobs(); }
  } catch (error) { toast(error.message, true); } finally { if (target.isConnected) target.disabled = false; }
});
document.addEventListener('keydown', e => { if (document.querySelector('.publish-preview') || e.defaultPrevented || ['ui','live2d','assets','workflows'].includes(S.pane) || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(e.target.tagName) || e.target.closest('.ui-runtime-overlay') || $('modal').open || $('command-palette').open || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('[contenteditable=true]')) return; if (e.code === 'Space' || e.code === 'ArrowRight') { e.preventDefault(); stopAutoplay(); nextLine(); } else if (e.code === 'ArrowLeft') {e.preventDefault();stopAutoplay();previousLine();} });
try {
  await refreshBoot();
  // Lazy wrapper also handles browsers where obtaining localStorage itself throws.
  recovery = createRecovery({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value), removeItem: key => localStorage.removeItem(key) }, S.boot.storage?.id || location.origin, () => {
    storageWarning = true; toast(uiText('浏览器草稿保存失败，请保存剧本或编排后再关闭页面。已有工程仍保存在磁盘。'), true);
  });
  if(S.boot.capabilities?.dialogueVoice){
    voiceHelpers=await import('./voice.mjs');const {createDialogueAudio}=await import('./voice-player.mjs');voicePlayer=createDialogueAudio($('voice'));
    voiceStudio=voiceHelpers.createVoiceStudio({voiceVolumes,saves,context:()=>({...S,frames:frames()}),api,onProject:setProject,redraw:render,openModal,closeModal,toast,loadJobs,refreshAssets:()=>assetStudio.refresh()});
    document.querySelector('.canvas-toolbar').insertAdjacentHTML('beforeend',uiMarkup('<button id="dialogue-voice-button">本句配音</button><button id="replay-voice-button">重播配音</button>'));
    on('dialogue-voice-button',()=>voiceStudio.open());on('replay-voice-button',()=>{S.audio=true;voicePlayer.stop();renderStage();});
  }else delete labels.voice;
  if(S.boot.capabilities?.dialogueTools){
    const {createDialogueTools}=await import('./dialogue-tools.mjs');
    document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/dialogue-tools.css">');
    dialogueTools=createDialogueTools({saves,context:()=>({...S,frames:frames()}),api,onProject:setProject,redraw:render,openModal,closeModal,toast,voice:()=>voiceStudio.open(),seek:r=>{stopAutoplay();S.sessionId=r.sessionId;S.index=Math.max(0,frames().findIndex(f=>f.id===r.turnId));S.line=r.lineIndex;S.pane='story';S.mode='create';render();}});
    document.querySelector('.canvas-toolbar').insertAdjacentHTML('beforeend',uiMarkup('<button id="dialogue-texts-button">多语言文本</button><button id="line-audio-button">本段声音</button>'));
    on('dialogue-texts-button',()=>dialogueTools.open());on('line-audio-button',()=>dialogueTools.audio());
  }

  if(S.boot.capabilities?.uiAuthoring){const {createDialogueStyleStudio}=await import('./dialogue-style.mjs');dialogueStyleStudio=createDialogueStyleStudio({stopPlayback:stopAutoplay,context:()=>({...S,frames:frames()}),api,onProject:setProject,redraw:renderStage,openModal,closeModal,toast,recovery:()=>recovery});}
  if(S.boot.capabilities?.sceneEffects){
    const [{createStageEffects},{createEffectsEditor}]=await Promise.all([import('./scene-effects.mjs'),import('./effects-editor.mjs')]);
    document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/effects.css">');
    sceneEffects=createStageEffects({host:$('stage'),actorHost:$('stage-actors'),background:$('stage-background')});
    effectsEditor=createEffectsEditor({saves,stageFrames:assetStudio.effectFrames,acceptStage:assetStudio.acceptEffectStage,context:()=>({...S,frames:frames()}),api,onProject:setProject,redraw:render,openModal,closeModal,toast});
    $('stage').addEventListener('pointerdown',e=>{if(S.mode!=='replay'&&e.target.closest('[data-stage-actor],.actor-gizmo'))sceneEffects.seek(sceneEffects.duration());});
    window.addEventListener('pagehide',()=>sceneEffects.dispose());
  }
  if(S.boot.capabilities?.textWorkspace){
    const [{createTextWorkspace},{createAudioLayers}]=await Promise.all([import('./text-workspace.mjs'),import('./audio-layers.mjs')]);
    audioLayers=createAudioLayers();document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/text-workspace.css">');
    textWorkspace=createTextWorkspace({onEpisode:openEpisodePanel,beforeRestructure:async()=>{if(savingAll)throw Error(uiText('正在保存，请稍后重组镜头'));await saveEverything();if($('quicksave-button').dataset.unsaved==='true')throw Error(uiText('请先完成未保存的改动，再重组镜头'));},voiceVolumes,saves,effects:target=>effectsEditor?.open(target),editShot:(turnIndex,lineIndex)=>openVisualShotModal(turnIndex,lineIndex),addCharacter:()=>characterModal(),openPane:pane=>{S.pane=pane;if(S.mode==='replay')S.mode='create';render();},context:()=>({...S,frames:frames()}),api,onProject:setProject,redraw:render,openModal,closeModal,toast,recovery:()=>recovery,voice:item=>voiceStudio.open(item),languages:()=>dialogueTools.open(),legacyAudio:()=>dialogueTools.audio(),generateAsset:kind=>libraryMediaModal(kind),seek:r=>{stopAutoplay();S.sessionId=r.sessionId;S.index=Math.max(0,frames().findIndex(f=>f.id===r.turnId));S.line=r.lineIndex;S.mode='create';render();},art:kind=>{S.pane=kind==='ui'?'ui':kind==='stage'?'stage':'assets';if(!['ui','stage'].includes(kind))assetStudio.selectKind(kind);render();}});
  }
  if(S.boot.capabilities?.projectManagement){
    const {createProjectManager}=await import('./projects.mjs');
    document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/projects.css">');
    projectManager=createProjectManager({context:()=>S,api,openModal,closeModal,toast,refreshBoot,loadProject,onProject:setProject,redraw:render,refreshAssets:()=>assetStudio.refresh(),createProject:()=>worldModal(true),openNativeExport:openNativeGameExport});
    document.querySelector('.menu-identity').insertAdjacentHTML('afterend',uiMarkup('<button id="project-manager-button" role="menuitem" title="项目管理 · Ctrl / ⌘ K">项目管理 <kbd>Ctrl K</kbd></button>'));
    on('project-manager-button',()=>projectManager.open());
    $('export-original-button').textContent=uiText('⇩ 导出工程 / 备份');
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!$('modal').open)projectManager.open().catch(error=>toast(error.message,true));}});
    document.addEventListener('click',e=>{if(e.target.closest('[data-project-transfer]'))projectManager.openTransfer().catch(error=>toast(error.message,true));});
  }
  immersiveUI=createImmersiveUI({state:S,api,modelAudit:simpleModelAudit,onConfigure:simpleConnectionModal,onProject:setProject,redraw:render,renderStage,toast,next:nextLine,previous:previousLine,recovery:()=>recovery});
  const previous = recovery.read('active-project');
  if (S.boot.projects.length) await loadProject(S.boot.projects.find(p => p.id === previous&&!p.archivedAt)?.id || S.boot.projects.find(p=>!p.archivedAt)?.id || S.boot.projects[0].id);
  if(!S.project&&projectManager)await projectManager.open();
  $('save-status').title = uiText('工程目录：') + (S.boot.storage?.path || uiText('当前本地工作区'));
} catch (error) { $('save-status').textContent = uiText('工作区加载失败 · 请检查本地服务'); toast(error.message, true); }
$('player-action').addEventListener('input', () => { if (S.project) recovery?.write('action:' + S.project.id, { text: $('player-action').value }); });
window.addEventListener('pagehide', rememberPosition);
setInterval(() => { if (!S.busy) loadJobs().catch(() => {}); }, 2200);

function selectedMediaWorkflow(kind){const id=S.boot.settings.media?.assignments?.[kind];return id?'api-'+id:S.boot.settings.comfy.assignments[kind];}
function mediaInputs(kind) {
 if(kind==='voice')return uiMarkup('<label class="field">配音工作流<select id="media-wf-voice">')+workflowOptions(S.boot.workflows,selectedMediaWorkflow('voice'))+uiMarkup('</select></label><input id="negative-voice" type="hidden" value=""><label class="field">音色与情绪<textarea id="caption-voice" rows="2">穏やかで優しい若い女性。自然な会話。</textarea></label>')+voiceHelpers.referenceFields(selectedMediaWorkflow('voice')?.startsWith('api-')?'':S.boot.settings.comfy.references.voice||'')+uiMarkup('<small>配音使用日语稿，可在多语言文本中管理原文与译文。默认自动预测时长；生成后可从素材库绑定到具体台词。</small>');
 const workflows=S.boot.workflows, selected=selectedMediaWorkflow(kind);
 return uiMarkup('<label class="field">生成工作流<select id="media-wf-')+kind+uiMarkup('"><option value="">请选择工作流</option>')+workflows.map(w=>'<option value="'+w.id+'"'+(w.id===selected?' selected':'')+'>'+esc(w.name)+'</option>').join('')+uiMarkup('</select></label><label class="field">不要出现的内容<input id="negative-')+kind+uiMarkup('" placeholder="可选；按自动润色开关处理"></label>')+(['portrait','background','video'].includes(kind)?uiMarkup('<label class="field">编辑参考图<input id="reference-')+kind+'" value="'+esc(selectedMediaWorkflow(kind)?.startsWith('api-')?'':S.boot.settings.comfy.references[kind]||'')+uiMarkup('" placeholder="ComfyUI 文件名；API 可用上传素材或图片 URL"></label><button data-media-reference="')+kind+uiMarkup('">上传编辑参考图</button>'):'')+(kind==='sfx'&&S.boot.capabilities?.audioDuration?uiMarkup('<label class="field">本次音效时长（秒）<input id="duration-sfx" type="number" min="1" max="120" step="0.1" placeholder="留空沿用工作流默认值"></label>'):'')+(kind==='bgm'?uiMarkup('<label class="field">音乐用途<select id="music-mode-bgm"><option value="instrumental">纯音乐 BGM（默认）</option><option value="theme-song">主题曲（可带人声）</option></select></label><label class="field">主题曲歌词（纯音乐请留空）<textarea id="lyrics-bgm" rows="2"></textarea></label>'):'')+'<small>'+(kind==='sfx'&&!S.boot.capabilities?.audioDuration?uiText('音效使用工作流默认时长，可在工坊的工作流参数中调整。建议使用英文声音描述，或开启自动润色。'):kind==='sfx'?uiText('可选时长由工作流提供；时长留空沿用工作流设置。用声音描述声源、动作和环境；英文可直接生成，中文建议开启自动润色。负向描述是否生效取决于工作流的输入映射。'):kind==='bgm'?uiText('默认纯音乐；所选工作流决定具体音乐生成方式。带歌词仅用于明确选择的主题曲。音乐描述默认先润色，可取消。'):S.boot.settings.promptEnhancer?.enabled===false?uiText('自动润色已关闭，将直接提交原文。负向要求是否生效取决于所选工作流的输入映射。'):uiText('素材提示词按自动润色设置处理；生成模型、参考输入、尺寸和采样均以所选工作流及其映射为准。'))+'</small>';
}

function mountMediaSize(kind){
 if(!['background','cg','portrait','ui'].includes(kind))return;
 const select=$('media-wf-'+kind);if(!select)return;
 const root=document.createElement('section');root.id='media-size-'+kind;select.closest('label').after(root);
 const presets={'1:1':[1024,1024],'16:9':[1536,864],'9:16':[864,1536],'4:3':[1024,768],'3:4':[768,1024],'3:2':[1152,768],'2:3':[768,1152]};
 function render(){
  const w=S.boot.workflows.find(w=>w.id===select.value),controls=['width','height'].map(key=>w?.controls?.find(c=>c.input===key&&c.type==='number'));
  root.innerHTML='';if(controls.some(c=>!c)){root.textContent=w?.backend==='api'?uiText('第三方 API 直接使用原提示词；尺寸等参数在 API 高级配置中设置。'):select.value?uiText('此工作流未暴露宽高控制；使用其已保存尺寸。'):uiText('选择工作流后设置输出尺寸。');return;}
  root.innerHTML=uiMarkup('<h3>本次输出画布</h3><label class="field">图像比例<select data-canvas-ratio><option value="custom">自定义宽高</option>')+Object.keys(presets).map(r=>'<option>'+r+'</option>').join('')+'</select></label><div class="form-grid">'+controls.map(c=>'<label class="field">'+(c.input==='width'?'宽度':'高度')+'（px）<input data-canvas="'+c.input+'" type="number" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" value="'+(c.value??w.graph?.[c.node]?.inputs[c.input]*(c.scale||1))+'"></label>').join('')+'</div><p class="form-note" data-canvas-note></p>';
  const ratio=root.querySelector('[data-canvas-ratio]'),inputs=controls.map(c=>root.querySelector('[data-canvas="'+c.input+'"]'));
  const sync=()=>{const [width,height]=inputs.map(i=>Number(i.value));ratio.value=Object.keys(presets).find(r=>Math.abs(width/height-presets[r][0]/presets[r][1])<.00001)||'custom';root.querySelector('[data-canvas-note]').textContent=width+' × '+height+uiText(' px · 比例 ')+(height?(width/height).toFixed(3):'—')+uiText(':1。直接控制输出像素；提示词和润色模型不会修改数值。');};
  inputs.forEach(i=>i.oninput=sync);ratio.onchange=()=>{const preset=presets[ratio.value];if(!preset)return;inputs.forEach((i,n)=>{const c=controls[n];i.value=Math.min(c.max,Math.max(c.min,Math.round(preset[n]/c.step)*c.step));});sync();};sync();
 }
 select.addEventListener('change',render);render();
}
function mediaSizeValue(kind){
 const fields=$('media-size-'+kind)?.querySelectorAll('[data-canvas]')||[],value={};
 for(const input of fields){if(!input.value||!input.checkValidity())throw Error(uiText('输出宽高须在 ')+input.min+'–'+input.max+uiText(' 内，且为 ')+input.step+uiText(' 的倍数'));value[input.dataset.canvas]=Number(input.value);}return value;
}

// Refresh during pointer gestures and async saves, including drafts from other scenes.
setInterval(()=>{if(S.project)renderSaveStatus();},500);

function scriptDrafts(){return S.project.sessions.flatMap(s=>s.frames.map(f=>{const key='script:'+S.project.id+'/'+s.id+'/'+f.id,draft=recovery?.read(key);return draft?{key,draft,sessionId:s.id,turnId:f.id}:null;}).filter(Boolean));}
async function saveScriptDraft(d){
 const pid=S.project.id,live=S.project.sessions.find(s=>s.id===d.sessionId)?.frames.find(f=>f.id===d.turnId);
 if(!live)throw Error(uiText('剧本镜头已不存在，草稿保留'));
 const current={title:live.scene.title,location:live.scene.location,lines:live.scene.lines};
 if(d.draft.base&&JSON.stringify(d.draft.base)!==JSON.stringify(current))throw Error(uiText('剧本已被其他操作修改，请检查该镜头草稿'));
 const submitted=JSON.stringify(d.draft),p=await api('/projects/'+pid+'/edit',{revision:S.project.revision,sessionId:d.sessionId,turnId:d.turnId,patch:{title:d.draft.title,location:d.draft.location,lines:parseLines(d.draft.script)}});
 if(JSON.stringify(recovery.read(d.key))===submitted)recovery.remove(d.key);setProject(p);
}
async function saveEverything({throwOnError=false}={}){
 if(!S.project||savingAll){if(throwOnError)throw Error(uiText('请等待当前保存完成后再导出'));return;}
 savingAll=true;renderSaveStatus();
 try{
  const steps=[...scriptDrafts().map(d=>({label:'剧本 · '+d.draft.title,save:()=>saveScriptDraft(d)})),
   {label:uiText('舞台编排'),dirty:()=>assetStudio.pendingDrafts().length>0,save:()=>assetStudio.saveAll()},
   {label:uiText('游戏 UI'),dirty:()=>uiEditor.isDirty(),save:()=>uiEditor.save()},
   {label:uiText('素材精修'),dirty:()=>uiEditor.pendingImageDrafts().length>0,save:()=>uiEditor.saveImages()},
   {label:uiText('对白样式'),dirty:()=>dialogueStyleStudio?.isDirty(),save:()=>dialogueStyleStudio.save()},
   {label:uiText('动态立绘'),dirty:()=>live2dStudio.isDirty(),save:()=>live2dStudio.save()}];
  const completed=await saves.run(steps);render();renderSaveStatus();
  toast($('quicksave-button').dataset.unsaved==='true'?uiText('已保存提交的改动；保存期间的新修改仍待保存。'):completed?uiText('所有改动已保存到工程'):uiText('没有需要保存的改动'));
 }catch(error){renderSaveStatus();if(throwOnError)throw error;toast(error.message,true);}finally{savingAll=false;renderSaveStatus();}
}

function mountStudioAssistant(createStudioAgentPanel) {
return createStudioAgentPanel({api,toast,uiText,uiMarkup,
 context:()=>({projectId:S.project?.id,title:S.project?.title,sessionId:S.sessionId,turnId:frame()?.id,lineIndex:S.line,role:S.boot?.access?.role}),
 beforeSend:async()=>{
  if(!S.project||S.busy||savingAll)throw Error(uiText('请先等待当前编辑或保存操作完成'));
  const pid=S.project.id;renderSaveStatus();if($('quicksave-button').dataset.unsaved==='true')await saveEverything();
  renderSaveStatus();if(pid!==S.project.id||savingAll||$('quicksave-button').dataset.unsaved==='true')throw Error(uiText('仍有未保存或冲突的草稿，请处理后再发送制作指令'));
  return {projectId:S.project.id,title:S.project.title,sessionId:S.sessionId,turnId:frame()?.id,lineIndex:S.line};
 },
 onChange:async ids=>{
  const pid=S.project?.id;await refreshBoot();if(!ids.includes(pid))return true;
  renderSaveStatus();if(S.busy||savingAll||$('quicksave-button').dataset.unsaved==='true'){toast(uiText('助手已更新工程；你的新草稿已保留，请处理草稿后点击助手中的同步按钮'));return false;}
  const p=await api('/projects/'+pid);renderSaveStatus();if(pid!==S.project?.id||S.busy||savingAll||$('quicksave-button').dataset.unsaved==='true')return false;
  setProject(p);render();await Promise.all([loadJobs(),assetStudio.refresh()]);return true;
 }
});
}
document.addEventListener('click',e=>{if(e.target.closest('[data-save-all]'))void saveEverything();});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();void saveEverything();}});

function renderThemeToggle(skin){
 const dark=skin.scheme==='dark',button=$('theme-toggle');button.textContent=dark?'☾':'☀';button.title=(dark?uiText('开灯'):uiText('关灯'))+uiText(' · 当前主题「')+skin.name+'」 · Ctrl / ⌘ Shift L';
 button.setAttribute('aria-pressed',String(dark));button.setAttribute('aria-label',dark?uiText('开灯，切换亮色主题'):uiText('关灯，切换暗色主题'));
}
const themeStudio=createThemeStudio({openModal,closeModal,toast,esc,onChange:renderThemeToggle});
$('modal').addEventListener('close',()=>themeStudio.revertPreview());
$('theme-toggle').onclick=()=>{const skin=themeStudio.toggle();toast(uiText('已切换为「')+skin.name+'」');};
on('theme-studio-button',()=>themeStudio.open());

// Top-bar overflow menu: close after an action or outside click.
const topMenu=$('top-menu');
document.addEventListener('click',e=>{if(topMenu.open&&(!topMenu.contains(e.target)||e.target.closest('.menu-panel button,.menu-panel a')))topMenu.open=false;});
topMenu.addEventListener('keydown',e=>{if(e.key==='Escape'){topMenu.open=false;topMenu.querySelector('summary').focus();}});


const paneAvailable=pane=>{const b=document.querySelector('.rail [data-pane="'+pane+'"]');return !!b&&!b.hidden&&getComputedStyle(b).display!=='none';};
const goPane=pane=>document.querySelector('.rail [data-pane="'+pane+'"]')?.click();
const clickable=id=>()=>{const b=$(id);return !!b&&!b.hidden&&!b.disabled;};
const palette=createCommandPalette({dialog:$('command-palette'),input:$('command-input'),list:$('command-list'),toast,commands:()=>[
 ...Object.entries(paneNames).map(([pane,label])=>({icon:'⇢',label:'前往 · '+label,keywords:pane+' 切换 面板',available:()=>paneAvailable(pane),run:()=>goPane(pane)})),
 {icon:'💾',label:uiText('一键保存所有改动'),hint:'Ctrl S',keywords:'save 保存',run:()=>saveEverything()},
 {icon:'✦',label:uiText('生成下一幕'),hint:'Ctrl Enter',keywords:'advance ai 剧情',available:clickable('advance-button'),run:()=>$('advance-button').click()},
 {icon:'＋',label:uiText('手写镜头'),keywords:'manual 新镜头',available:clickable('manual-button'),run:()=>$('manual-button').click()},
 {icon:'⑂',label:uiText('从当前镜头前分叉'),keywords:'fork 分支 世界线',available:clickable('fork-button'),run:()=>$('fork-button').click()},
 {icon:'▷',label:uiText('发布预览'),keywords:'preview 试玩',run:()=>$('publish-preview-button').click()},
 {icon:'↗',label:uiText('发布游戏'),keywords:'export 发布 html zip',available:clickable('export-button'),run:()=>$('export-button').click()},
 {icon:'⇩',label:uiText('导出工程 / 备份'),keywords:'backup export package',run:()=>$('export-original-button').click()},
 {icon:'▤',label:uiText('项目管理'),hint:'Ctrl K',keywords:'project manager 作品',available:clickable('project-manager-button'),run:()=>$('project-manager-button').click()},
 {icon:'＋',label:uiText('新建作品'),keywords:'new project',run:()=>$('new-project-button').click()},
 {icon:'🎨',label:uiText('主题工坊'),keywords:'theme skin 外观 皮肤 配色',run:()=>themeStudio.open()},
 {icon:'◐',label:uiText('切换开灯 / 关灯'),hint:'Ctrl Shift L',keywords:'dark light 暗色 亮色',run:()=>$('theme-toggle').click()},
 {icon:'⛶',label:uiText('全屏预览舞台'),hint:'F',keywords:'fullscreen',available:()=>!['ui','live2d'].includes(S.pane),run:()=>$('fullscreen-button').click()},
 {icon:'♫',label:uiText('切换声音'),keywords:'sound audio 音频',available:()=>!!frame()&&!['ui','live2d'].includes(S.pane),run:()=>$('sound-button').click()},
 {icon:'⚙',label:uiText('连接设置'),keywords:'settings model comfy',available:clickable('settings-button'),run:()=>$('settings-button').click()},
 ...(typeof GALHUB_PERSONAL === 'undefined' ? [{icon:'⚿',label:uiText('访问权限'),keywords:'access token',available:()=>!$('access-button').hidden,run:()=>location.assign('/access')}] : []),
 {icon:'⌨',label:uiText('快捷键一览'),hint:'?',keywords:'shortcuts keyboard help',run:showShortcuts}
]});
function showShortcuts(){
 const rows=[['命令面板','Ctrl','P'],['一键保存所有改动','Ctrl','S'],['项目管理','Ctrl','K'],['生成下一幕（输入框内）','Ctrl','Enter'],['切换开灯 / 关灯','Ctrl','Shift','L'],['切换左侧前五个可见工作区','Alt','1–5'],['下一句','Space'],['上一句','←'],['全屏预览','F'],['显示快捷键','?']];
 openModal(uiText('快捷键'),uiMarkup`<div class="shortcut-list">${rows.map(([label,...keys])=>'<span>'+label+'</span><span>'+keys.map(k=>'<kbd>'+k+'</kbd>').join('')+'</span>').join('')}</div><p class="form-note">macOS 上 Ctrl 对应 ⌘。输入框和 UI / Live2D 编辑器中，单键快捷键不会触发。</p>`);
}
on('command-button',()=>{stopAutoplay();palette.open();});on('shortcuts-button',showShortcuts);
document.addEventListener('keydown',e=>{
 const mod=e.ctrlKey||e.metaKey,typing=e.target.closest?.('input,textarea,select,[contenteditable=true]');
 if(mod&&!e.altKey&&e.key.toLowerCase()==='p'){e.preventDefault();if(!$('modal').open){stopAutoplay();palette.open();}return;}
 if(mod&&e.shiftKey&&e.key.toLowerCase()==='l'){e.preventDefault();$('theme-toggle').click();return;}
 if(mod&&e.key==='Enter'&&e.target.id==='player-action'){e.preventDefault();$('advance-button').click();return;}
 if(e.altKey&&!mod&&/^Digit[1-5]$/.test(e.code)){const pane=[...document.querySelectorAll('.rail [data-pane]')].filter(b=>paneAvailable(b.dataset.pane))[Number(e.code.slice(5))-1]?.dataset.pane;if(paneAvailable(pane)&&!$('modal').open){e.preventDefault();goPane(pane);}return;}
 if(mod||e.altKey||typing||$('modal').open||$('command-palette').open||document.querySelector('.publish-preview')||['ui','live2d'].includes(S.pane))return;
 if(e.key==='?'){e.preventDefault();showShortcuts();}
 else if(e.key==='f'||e.key==='F'){if(!e.target.closest?.('button')){e.preventDefault();$('fullscreen-button').click();}}
});

function trackProjectForm({key,label,fields,baseline,current,commit}){
 const pid=S.project.id,nodes=Object.fromEntries(Object.entries(fields).map(([k,id])=>[k,$(id)])),restored=saves.peek(key);let saved=JSON.stringify(baseline);
 if(restored)for(const [k,node] of Object.entries(nodes))node.value=restored[k];
 const read=()=>Object.fromEntries(Object.entries(nodes).map(([k,node])=>[k,node.value]));
 const save=async()=>{if(S.project.id!==pid)throw Error(uiText('作品已切换'));if(JSON.stringify(current())!==saved)throw Error(label+uiText('已被其他操作修改，请检查草稿'));const snapshot=read(),p=await commit(snapshot);saved=JSON.stringify(snapshot);setProject(p);render();};
 saves.track({key,projectId:pid,label,read,dirty:()=>JSON.stringify(read())!==saved,save});return save;
}
window.addEventListener('asset-refinery-changed',renderSaveStatus);
window.addEventListener('beforeunload',e=>{if(saves.pending().length||live2dStudio.isDirty()||uiEditor.hasImageDrafts()){e.preventDefault();e.returnValue='';}});
