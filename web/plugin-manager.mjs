import {uiMarkup, uiText} from './ui-text.mjs';
import {pluginDetails} from './plugin-presentation.mjs';

const cropPluginId = 'native-portrait-crop';
const cropCapabilityId = 'portrait.crop';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const categoryLabels = {all:uiText('全部'), gameplay:uiText('轻玩法'), asset:uiText('素材处理'), media:uiText('媒体接口'), authoring:uiText('创作增强'), thirdParty:uiText('第三方'), other:uiText('其他')};
const safeLink = value => typeof value === 'string' && /^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(value) ? value : '';

export function portraitCropState(catalog) {
  const plugin = catalog.plugins?.find(p => p.id === cropPluginId);
  if (plugin?.status === 'ready' && plugin.capabilities?.some(c => c.id === cropCapabilityId && c.ready === true)) return 'ready';
  if (plugin?.status === 'disabled') return catalog.canManage ? 'enable' : 'ask-enable';
  if (plugin?.status === 'not-installed') return catalog.canManage ? 'install' : 'ask-admin';
  return 'unavailable';
}

function checkDrafts(plugin) {
  if (!window.dispatchEvent(new CustomEvent('workshop-plugin-removing', {cancelable: true, detail: plugin.id}))) {
    throw Error(uiText('此插件有未保存的素材草稿，请先保存或撤销编辑'));
  }
}
function changed(catalog) {
  window.dispatchEvent(new CustomEvent('workshop-plugins-changed', {detail: catalog}));
  return catalog;
}
export async function changePluginEnabled(api, plugin, enabled) {
  if (!enabled) checkDrafts(plugin);
  return changed(await api('/plugins/' + encodeURIComponent(plugin.id) + '/enabled', {enabled, version: plugin.version}, 'PUT'));
}

export function promptEnhancerControl(setting, id) {
  return '<label class="checkbox-label"><input type="checkbox" id="' + id + '"' +
    (setting?.enabled !== false ? ' checked' : '') + uiMarkup('> 自动润色素材提示词</label>');
}

async function readPromptEnhancerSetting(api) {
  return (await api('/bootstrap?pi=skip')).settings.promptEnhancer ?? {};
}

export function bindPromptEnhancerControl(box, {api, onSetting, report, onBusy}) {
  if (!box) return;
  box.onchange = async () => {
    const enabled = box.checked;
    let confirmed = box.defaultChecked;
    box.disabled = true;
    onBusy?.(true);
    let setting;
    try {
      setting = (await api('/settings?pi=skip', {promptEnhancer: {enabled}}, 'PUT')).promptEnhancer;
      if (setting?.enabled !== enabled) throw Error(uiText('服务器返回的自动润色状态与保存值不一致'));
      report(enabled ? uiText('已开启自动润色') : uiText('已关闭自动润色，新任务将使用原文'));
    } catch (error) {
      setting = await readPromptEnhancerSetting(api).catch(() => undefined);
      report(uiText('保存自动润色设置失败：') + error.message, true);
    } finally {
      if (setting) {
        confirmed = setting.enabled !== false;
        onSetting?.(setting);
      }
      box.defaultChecked = box.checked = confirmed;
      box.disabled = false;
      onBusy?.(false);
    }
  };
}

const labels = {install:uiText('安装'), repair:uiText('修复安装'), update:uiText('更新'), remove:uiText('卸载'), disable:uiText('禁用'), enable:uiText('启用')};
export function openPluginManager({api, openModal, onReturn, onWorkshop, onChanged, panelEntries, onPromptSetting, onOpenMarket, pendingImport}) {
  const back = onReturn ? uiText('返回角色制作') : onWorkshop ? uiText('返回工坊使用插件') : '';
  openModal(uiText('插件管理'), '<section id="plugin-manager" class="pmgr">' +
    '<div class="pmgr-top">' +
      '<div class="pmgr-intro">' +
        uiMarkup('<p class="form-note">插件首次安装后立即启用。启用、禁用与卸载对当前工作区全部工程生效。</p>') +
        '<p class="pmgr-count" data-plugin-count></p>' +
      '</div>' +
      (onOpenMarket ? uiMarkup('<button type="button" class="primary pmgr-market-btn" data-plugin-market>浏览社区插件市场 ↗</button>') : '') +
    '</div>' +
    '<div class="pmgr-toolbar">' +
      uiMarkup('<div class="pmgr-chips" role="group" aria-label="分类">') +
        Object.entries(categoryLabels).filter(([key])=>key!=='other')
          .map(([key,label])=>`<button type="button" class="pmgr-chip" data-category="${key}" aria-pressed="${key==='all'}">${label}<span data-cat-count="${key}"></span></button>`).join('') +
      '</div>' +
      '<div class="pmgr-controls">' +
        uiMarkup('<div class="pmgr-seg" role="group" aria-label="安装状态">') +
          uiMarkup('<button type="button" data-state="all" aria-pressed="true">全部</button>') +
          uiMarkup('<button type="button" data-state="installed" aria-pressed="false">已安装</button>') +
          uiMarkup('<button type="button" data-state="available" aria-pressed="false">未安装</button>') +
        '</div>' +
        uiMarkup('<label class="pmgr-search"><span class="sr-only">搜索插件</span><input type="search" id="plugin-search" placeholder="搜索名称、ID 或能力…" autocomplete="off"></label>') +
      '</div>' +
    '</div>' +
    '<details hidden id="plugin-import-panel" class="pmgr-import">' +
      uiMarkup('<summary><span>＋ 导入本地 / 社区 <code>.galhub-plugin</code> 插件包</span><small>支持自定义扩展与 gameplay/v1 · 需管理员确认</small></summary>') +
      '<div class="pmgr-import-body">' +
        '<div class="pmgr-import-pick">' +
          uiMarkup('<label class="field">选择插件包（最大 32 MiB）<input type="file" id="plugin-import-file" accept=".galhub-plugin,.json"></label>') +
        '</div>' +
        '<pre class="pmgr-preview" data-import-preview hidden></pre>' +
        uiMarkup('<label class="pmgr-trust"><input type="checkbox" id="plugin-import-trust"><span>我已确认此插件来源可信，了解自定义代码将在工作台上下文中运行</span></label>') +
        '<div class="form-actions">' +
          uiMarkup('<button type="button" class="primary" disabled id="plugin-import-submit">确认安装插件</button>') +
          uiMarkup('<button type="button" data-import-clear hidden>清除待装包</button>') +
        '</div>' +
      '</div>' +
    '</details>' +
    uiMarkup('<dialog data-plugin-conflict aria-labelledby="plugin-conflict-title"><h3 id="plugin-conflict-title">插件占用</h3><p></p><ul></ul><form method="dialog"><button>知道了</button></form></dialog>') +
    '<p id="plugin-status" class="form-note pmgr-status" role="status"></p>' +
    '<div id="plugin-cards" class="pmgr-grid"></div>' +
    uiMarkup('<div class="form-actions pmgr-foot"><button type="button" data-plugin-refresh>刷新状态</button>') +
    (back ? '<button type="button" data-plugin-back>' + back + '</button>' : '') + '</div></section>');

  const root = document.getElementById('plugin-manager');
  const cards = root.querySelector('#plugin-cards');
  const status = root.querySelector('#plugin-status');
  let catalog, busy = false, enhancerSetting, enhancerReadError;
  const panel = root.querySelector('#plugin-import-panel');
  const trust = root.querySelector('#plugin-import-trust');
  const submit = root.querySelector('#plugin-import-submit');
  const clearBtn = root.querySelector('[data-import-clear]');
  const preview = root.querySelector('[data-import-preview]');
  let selection, revision = 0, category = 'all', state = 'all', query = '';

  let releases=[];
  function clearImport() {
    selection = null;
    trust.checked = false;
    preview.textContent = '';
    preview.hidden = true;
    clearBtn.hidden = true;
    panel.classList.remove('is-incoming');
    root.querySelector('#plugin-import-file').value = '';
    setBusy(busy);
  }

  async function selectBundle(getText, sourceUrl = '', expected = '', fromMarket = false) {
    const ticket = ++revision;
    selection = null;
    trust.checked = false;
    submit.disabled = true;
    panel.open = true;
    panel.classList.toggle('is-incoming', fromMarket);
    preview.hidden = false;
    clearBtn.hidden = false;
    preview.textContent = uiText('正在解析插件清单并校验 SHA-256…');
    try {
      const bundle = await getText();
      const bytes = new TextEncoder().encode(bundle);
      if (bytes.length > 32 * 1024 * 1024) throw Error(uiText('插件包超过 32 MiB'));
      const {manifest} = JSON.parse(bundle);
      if (!manifest?.id || !Array.isArray(manifest.capabilities)) throw Error(uiText('插件清单格式无效'));
      const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
      if (expected && expected !== sha256) throw Error(uiText('SHA-256 摘要不匹配'));
      if (ticket !== revision) return;
      const official = catalog.plugins.find(plugin => !plugin.thirdParty && plugin.sha256 && plugin.id === manifest.id);
      let market=fromMarket && pendingImport?.listing ? pendingImport : null;
      if (!market && official && (official.sha256 !== sha256 || official.version !== manifest.version)) {
        const known=releases.find(row=>row.pluginId===manifest.id && row.official);
        const edition=known?.editions.find(e=>e.sha256===sha256 && e.pluginVersion===manifest.version);
        if(edition)market={pluginId:manifest.id,listing:known.listing,edition:edition.version};
        else {
          const result=await api('/community/plugins?official=1&q='+encodeURIComponent(manifest.id));
          const match=result.plugins.find(p=>p.official && p.pluginId===manifest.id && p.sha256===sha256 && p.pluginVersion===manifest.version);
          if(!match)throw Error(uiText('SHA-256 摘要不匹配'));
          market={pluginId:manifest.id,listing:match.id,edition:match.version};
        }
      }
      if(ticket!==revision)return;
      selection = {bundle, sourceUrl, official, sha256, market};
      const originLine = official ? uiText('校验路径：官方目录（安装时强制验证发行摘要）') : (fromMarket ? uiText('来源：社区插件市场 · 第三方自定义插件') : uiText('来源：本地文件 · 第三方自定义插件'));
      preview.textContent = [
        originLine,
        '名称：' + (manifest.name || manifest.id) + ' (' + manifest.id + '@' + manifest.version + ')',
        '能力：' + manifest.capabilities.map(cap => cap.id).join('、'),
        '位置：' + (sourceUrl || '本地选择文件'),
        'SHA-256：' + sha256
      ].join('\n');
      trust.checked = false;
      setBusy(busy);
      if (fromMarket) {
        report(uiText('已接收来自社区插件市场的安装包，请核对 SHA-256 并勾选信任确认后再安装。'));
        trust.focus();
      }
    } catch (error) {
      if (ticket === revision) {
        preview.textContent = uiText('读取失败：') + error.message;
        setBusy(busy);
      }
    }
  }

  function report(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function setBusy(value) {
    busy = value;
    cards.setAttribute('aria-busy', String(value));
    for (const button of root.querySelectorAll('button')) button.disabled = value;
    submit.disabled = value || !selection || !trust.checked || !catalog?.canManage;
  }

  function hasEnhancerSettings(plugin) {
    return catalog?.canManage && plugin.status === 'ready' &&
      plugin.capabilities?.some(capability => capability.id === 'prompt.enhance' && capability.ready);
  }

  function rememberEnhancerSetting(setting) {
    enhancerSetting = setting;
    onPromptSetting?.(setting);
  }

  async function loadEnhancerSetting() {
    enhancerSetting = undefined;
    enhancerReadError = '';
    if (!catalog?.plugins.some(hasEnhancerSettings)) return;
    try { rememberEnhancerSetting(await readPromptEnhancerSetting(api)); }
    catch (error) { enhancerReadError = error.message; }
  }

  function matchCategory(plugin, key) {
    if (key === 'all') return true;
    if (key === 'thirdParty') return !!plugin.thirdParty;
    return plugin.category === key;
  }

  function render(message, error = false) {
    report(message, error);
    panel.hidden = !catalog?.canManage;
    const entries = catalog?.plugins || [];
    const installedTotal = entries.filter(plugin => plugin.installed ?? (plugin.status === 'ready' || plugin.status === 'disabled')).length;
    const thirdPartyTotal = entries.filter(plugin => plugin.thirdParty).length;
    root.querySelector('[data-plugin-count]').textContent =
      uiText`共 ${entries.length} 个插件 · 已安装 ${installedTotal}` + (thirdPartyTotal ? uiText` · 社区导入 ${thirdPartyTotal}` : '');
    for (const key of ['all','gameplay','asset','media','authoring','thirdParty']) {
      const badge = root.querySelector(`[data-cat-count="${key}"]`);
      if (badge) badge.textContent = ' ' + entries.filter(p => matchCategory(p, key)).length;
    }
    for (const button of root.querySelectorAll('[data-category],[data-state]')) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category || button.dataset.state === state));
    }
    const items = entries.map((plugin, index) => {
      const displayName = plugin.thirdParty ? plugin.name : uiText(plugin.name);
      const installed = plugin.installed ?? (plugin.status === 'ready' || plugin.status === 'disabled');
      const searchable = [displayName, plugin.name, plugin.id, plugin.description, plugin.origin, ...(plugin.capabilities || []).map(cap => cap.id)].join(' ').toLowerCase();
      if (!matchCategory(plugin, category) || (state !== 'all' && installed !== (state === 'installed')) || (query && !searchable.includes(query))) return '';
      const repair = installed && plugin.error && plugin.status !== 'ready';
      const tone = repair ? 'repair' : plugin.status === 'ready' ? 'ready' : plugin.status === 'disabled' ? 'disabled' : 'available';
      const caption = repair ? uiText('需要修复') : plugin.status === 'ready' ? uiText('已启用') : plugin.status === 'disabled' ? uiText('已禁用') : uiText('未安装');
      const actions = installed ? (repair ? ['repair','remove'] : [plugin.status === 'ready' ? 'disable' : 'enable','remove']) : ['install'];
      if (installed && plugin.updateAvailable) actions.unshift('update');
      const version = plugin.updateAvailable ? plugin.installedVersion + ' → ' + plugin.version : plugin.installedVersion || plugin.version;
      const panels = panelEntries?.(plugin, catalog.canManage) || [];
      const catText = categoryLabels[plugin.category] || '其他';
      const repoHref = safeLink(plugin.sourceUrl);
      const market = releases.find(row=>row.pluginId===plugin.id);
      const versions = [
        ...(plugin.history||[]).filter(h=>h.version!==plugin.installedVersion).map(h=>({key:'local:'+h.key,label:uiText('回退到')+' '+h.version})),
        ...(market?.editions||[]).filter(e=>e.pluginVersion!==plugin.installedVersion && !plugin.history?.some(h=>h.version===e.pluginVersion)).map(e=>({key:e.version,label:e.pluginVersion})),
        ...(plugin.localVersions||[]).filter(v=>v!==plugin.installedVersion).map(v=>({key:'builtin:'+v,label:v}))
      ];
      const versionControls = installed && catalog.canManage && versions.length ?
        '<label>'+esc(uiText('选择版本'))+' <select data-editions>'+versions.map(v=>'<option value="'+esc(v.key)+'">'+esc(v.label)+'</option>').join('')+
        '</select></label><button type="button" data-switch-edition="'+index+'">'+esc(uiText('切换版本'))+'</button>' : '';
      const actionButton = action => '<button type="button"' +
        (action === 'install' || action === 'update' || action === 'enable' ? ' class="primary"' : action === 'remove' ? ' class="pmgr-danger"' : '') +
        ' data-plugin-index="' + index + '" data-action="' + action +
        '" aria-label="' + labels[action] + esc(displayName) + '">' + labels[action] + '</button>';
      return '<article class="workflow-item pmgr-card" data-managed-plugin="' + esc(plugin.id) + '" data-tone="' + tone + '">' +
        '<div class="pmgr-card-head">' +
          '<div class="pmgr-card-title"><strong>' + esc(displayName) + '</strong>' +
            '<span class="pmgr-pill is-' + tone + '">' + caption + '</span>' +
            (plugin.updateAvailable || market?.newer ? uiMarkup('<span class="pmgr-pill is-update">可更新</span>') : '') +
          '</div>' +
          '<small class="pmgr-meta"><code>' + esc(plugin.id) + '@' + esc(version) + '</code> · ' + esc(catText) +
            (plugin.origin ? ' · <span class="pmgr-origin' + (plugin.thirdParty ? ' is-third' : '') + '">' + esc(uiText(plugin.origin)) + '</span>' : '') +
          '</small>' +
        '</div>' +
        '<div class="pmgr-card-body">' +
          pluginDetails(plugin) +
          (repoHref ? '<p class="pmgr-source-link"><a href="' + esc(repoHref) + uiMarkup('" target="_blank" rel="noopener noreferrer">查看开源仓库 ↗</a></p>') : '') +
          (plugin.sha256 ? '<p class="pmgr-sha"><code>SHA-256 ' + esc(plugin.sha256.slice(0, 16)) + '…</code></p>' : '') +
          (panels.length ? '<div class="form-actions">' + panels.map((p, panelIndex) =>
            '<button type="button" data-plugin-index="' + index + '" data-plugin-panel="' + panelIndex + '">' + esc(uiText(p.label)) + '</button>').join('') + '</div>' : '') +
          (hasEnhancerSettings(plugin) ? (enhancerSetting ? promptEnhancerControl(enhancerSetting, 'plugin-prompt-enhancer') :
            enhancerReadError ? uiMarkup('<p class="form-note error">读取自动润色设置失败，请刷新状态：') + esc(enhancerReadError) + '</p>' : '') : '') +
          (plugin.activeJobs ? '<small class="pmgr-jobs">' + esc(plugin.activeJobs) + uiMarkup(' 项任务排队或执行中</small>') : '') +
          (plugin.error ? '<p class="form-note error">' + esc(plugin.error) + '</p>' : '') +
          (catalog.canManage && plugin.filename && (!installed || repair || plugin.updateAvailable) ? uiMarkup('<label class="field pmgr-file">选择 ') + esc(plugin.filename) +
            '<input type="file" accept=".galhub-plugin" data-plugin-file="' + index + '"></label>' : '') +
        '</div>' +
        (catalog.canManage ? '<div class="form-actions pmgr-card-actions">' + actions.map(actionButton).join('') + versionControls + '</div>' : '') +
      '</article>';
    }).filter(Boolean);
    cards.innerHTML = items.length ? items.join('') :
      (catalog ? uiMarkup('<div class="pmgr-empty"><p>没有符合当前筛选条件的插件。</p><button type="button" data-filter-reset>清除筛选</button></div>') : '');
    const enhancer = root.querySelector('#plugin-prompt-enhancer');
    if (enhancer) enhancer.disabled = busy;
    bindPromptEnhancerControl(enhancer, {api, onSetting: rememberEnhancerSetting, report, onBusy: setBusy});
    setBusy(busy);
  }

  async function update(plugin, action, refreshWorkspace = false) {
    if (busy) return;
    const label = labels[action] || '读取插件状态';
    let file;
    if (plugin?.filename && ['install', 'repair', 'update'].includes(action)) {
      file = root.querySelector('[data-plugin-file="' + catalog.plugins.indexOf(plugin) + '"]')?.files[0];
      if (!file) {status.textContent = uiText('请先选择 ') + plugin.filename; return;}
    }
    busy = true;
    render('正在' + label + '…');
    try {
      if (!plugin) catalog = await api('/plugins');
      else if (action === 'disable' || action === 'enable') catalog = await changePluginEnabled(api, plugin, action === 'enable');
      else {
        if (action === 'remove') checkDrafts(plugin);
        const body = {version: plugin.version};
        if (file) body.bundle = await file.text();
        catalog = changed(await api('/plugins/' + encodeURIComponent(plugin.id), body, action === 'remove' ? 'DELETE' : 'PUT'));
      }
      await loadEnhancerSetting();
      let refreshError;
      if (plugin || refreshWorkspace) {
        try { await onChanged?.(!!plugin); } catch (error) { refreshError = error; }
      }
      busy = false;
      const result = plugin ? plugin.name + '已' + label : catalog.canManage ? '' : '插件管理操作需要管理员权限。';
      render(result + (refreshError ? ' 工坊同步失败，请刷新状态：' + refreshError.message : ''), !!refreshError);
      if (plugin && onReturn && (action === 'install' || action === 'enable')) root.querySelector('[data-plugin-back]')?.focus();
    } catch (error) {
      if (plugin) catalog = await api('/plugins').catch(() => catalog);
      await loadEnhancerSetting();
      busy = false;
      render(label + '失败：' + error.message, true);
      if (error.pluginConflict?.projects?.length) {
        const dialog = root.querySelector('[data-plugin-conflict]');
        dialog.querySelector('p').textContent = error.message;
        dialog.querySelector('ul').replaceChildren(...error.pluginConflict.projects.map(project => {
          const row = document.createElement('li');
          row.textContent = project.title + (project.archived ? uiText('（已归档）') : '') + ' · ' + project.id;
          return row;
        }));
        dialog.showModal();
      }
    }
  }
  async function refreshReleases(){
    try{releases=(await api('/plugins/market-updates')).updates;}catch{releases=[];}
  }
  root.onclick = event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    if (button.hasAttribute('data-switch-edition')) {
      const plugin=catalog.plugins[Number(button.dataset.switchEdition)];
      const value=button.closest('article').querySelector('[data-editions]').value;
      const market=releases.find(row=>row.pluginId===plugin.id);
      const edition=market?.editions.find(e=>e.version===value);
      const selection=value.startsWith('local:')?{restore:value.slice(6)}:value.startsWith('builtin:')?
        {builtin:value.slice(8)}:edition?{listing:market.listing,edition:value,sha256:edition.sha256}:null;
      if(!selection || !window.confirm(uiText('确认安装所选版本？')+' '+(plugin.thirdParty?plugin.name:uiText(plugin.name))+' · '+button.closest('article').querySelector('[data-editions]').selectedOptions[0].textContent))return;
      setBusy(true);
      void (async()=>{
        try{
          checkDrafts(plugin);
          catalog=changed(await api('/plugins/market-version',{...selection,pluginId:plugin.id,expected:plugin.installedVersion,confirmed:true},'POST'));
          await onChanged?.(true);
          await loadEnhancerSetting();
          await refreshReleases();
          render(uiText('版本已切换'));
        } catch(error){report(error.message,true);}
        finally{setBusy(false);}
      })();
    }
    else if (button.hasAttribute('data-plugin-market')) onOpenMarket?.();
    else if (button.hasAttribute('data-import-clear')) clearImport();
    else if (button.hasAttribute('data-filter-reset')) {
      category = 'all'; state = 'all'; query = '';
      root.querySelector('#plugin-search').value = '';
      render('');
    }
    else if (button.dataset.category || button.dataset.state) {
      category = button.dataset.category || category;
      state = button.dataset.state || state;
      render('');
    }
    else if (button === submit && catalog?.canManage && selection && trust.checked) {
      const {bundle, sourceUrl, official, market, sha256} = selection;
      setBusy(true);
      trust.checked = false;
      void (async () => {
        try {
          catalog = changed(await (market
            ? api('/plugins/market-version',{pluginId:market.pluginId,listing:market.listing,edition:market.edition,
              expected:catalog.plugins.find(p=>p.id===market.pluginId)?.installedVersion||null,confirmed:true,bundle,sha256},'POST')
            : official
            ? api('/plugins/' + encodeURIComponent(official.id), {version: official.version, bundle}, 'PUT')
            : api('/plugins/import', {bundle, sourceUrl, trustConfirmed: true}, 'POST')));
          clearImport();
          panel.open = false;
          await loadEnhancerSetting();
          await refreshReleases();
          render(uiText('插件已安装并立即生效'));
          await onChanged?.(true);
        } catch (error) {
          report(error.message, true);
        } finally {
          setBusy(false);
        }
      })();
    }
    else if (button.hasAttribute('data-plugin-back')) (onReturn || onWorkshop)();
    else if (button.hasAttribute('data-plugin-refresh')) void update(undefined, undefined, true);
    else if (button.hasAttribute('data-plugin-index')) {
      const plugin = catalog.plugins[Number(button.dataset.pluginIndex)];
      if (button.hasAttribute('data-plugin-panel')) {
        const panelItem = panelEntries?.(plugin, catalog.canManage)[Number(button.dataset.pluginPanel)];
        void Promise.resolve().then(() => panelItem?.open()).catch(error => report(error.message, true));
      } else void update(plugin, button.dataset.action);
    }
  };
  trust.onchange = () => setBusy(busy);
  root.querySelector('#plugin-search').oninput = event => { query = event.target.value.trim().toLowerCase(); render(''); };
  root.querySelector('#plugin-import-file').onchange = event => {
    const file = event.target.files[0];
    if (!file) { clearImport(); return; }
    void selectBundle(() => {
      if (file.size > 32 * 1024 * 1024) throw Error(uiText('请选择不超过 32 MiB 的插件包'));
      return file.text();
    });
  };
  return update().then(() => {
    void refreshReleases().then(()=>{if(root.isConnected && !busy)render(status.textContent);});
    if (pendingImport && catalog?.canManage) {
      return selectBundle(() => pendingImport.bundle, pendingImport.sourceUrl, pendingImport.sha256, true);
    }
  });
}
