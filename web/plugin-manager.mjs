import {pluginDetails} from './plugin-presentation.mjs';

const cropPluginId = 'native-portrait-crop';
const cropCapabilityId = 'portrait.crop';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

export function portraitCropState(catalog) {
  const plugin = catalog.plugins?.find(p => p.id === cropPluginId);
  if (plugin?.status === 'ready' && plugin.capabilities?.some(c => c.id === cropCapabilityId && c.ready === true)) return 'ready';
  if (plugin?.status === 'disabled') return catalog.canManage ? 'enable' : 'ask-enable';
  if (plugin?.status === 'not-installed') return catalog.canManage ? 'install' : 'ask-admin';
  return 'unavailable';
}

function checkDrafts(plugin) {
  if (!window.dispatchEvent(new CustomEvent('workshop-plugin-removing', {cancelable: true, detail: plugin.id}))) {
    throw Error('此插件有未保存的素材草稿，请先保存或撤销编辑');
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
    (setting?.enabled !== false ? ' checked' : '') + '> 自动润色素材提示词</label>';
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
      if (setting?.enabled !== enabled) throw Error('服务器返回的自动润色状态与保存值不一致');
      report(enabled ? '已开启自动润色' : '已关闭自动润色，新任务将使用原文');
    } catch (error) {
      setting = await readPromptEnhancerSetting(api).catch(() => undefined);
      report('保存自动润色设置失败：' + error.message, true);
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

const labels = {install:'安装', repair:'修复安装', update:'更新', remove:'卸载', disable:'禁用', enable:'启用'};
export function openPluginManager({api, openModal, onReturn, onWorkshop, onChanged, panelEntries, onPromptSetting}) {
  const back = onReturn ? '返回角色制作' : onWorkshop ? '返回工坊使用插件' : '';
  openModal('插件管理', '<section id="plugin-manager"><p class="form-note">插件首次安装后立即启用。启用、禁用和卸载对工作区所有工程生效。</p>' +
    '<dialog data-plugin-conflict aria-labelledby="plugin-conflict-title"><h3 id="plugin-conflict-title">插件占用</h3><p></p><ul></ul><form method="dialog"><button>知道了</button></form></dialog>' +
    '<p id="plugin-status" class="form-note" role="status"></p><div id="plugin-cards"></div><div class="form-actions"><button type="button" data-plugin-refresh>刷新状态</button>' +
    (back ? '<button type="button" data-plugin-back>' + back + '</button>' : '') + '</div></section>');
  const root = document.getElementById('plugin-manager');
  const cards = root.querySelector('#plugin-cards');
  const status = root.querySelector('#plugin-status');
  let catalog, busy = false, enhancerSetting, enhancerReadError;

  function report(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function setBusy(value) {
    busy = value;
    cards.setAttribute('aria-busy', String(value));
    for (const button of root.querySelectorAll('button')) button.disabled = value;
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

  function render(message, error = false) {
    report(message, error);
    cards.innerHTML = (catalog?.plugins || []).map((plugin, index) => {
      const installed = plugin.installed ?? (plugin.status === 'ready' || plugin.status === 'disabled');
      const repair = installed && plugin.error && plugin.status !== 'ready';
      const caption = repair ? '需要修复' : plugin.status === 'ready' ? '已启用' : plugin.status === 'disabled' ? '已禁用' : '未安装';
      const actions = installed ? (repair ? ['repair','remove'] : [plugin.status === 'ready' ? 'disable' : 'enable','remove']) : ['install'];
      if (installed && plugin.updateAvailable) actions.unshift('update');
      const version = plugin.updateAvailable ? plugin.installedVersion + ' → ' + plugin.version : plugin.installedVersion || plugin.version;
      const panels = panelEntries?.(plugin, catalog.canManage) || [];
      const actionButton = action => '<button type="button" data-plugin-index="' + index + '" data-action="' + action +
        '" aria-label="' + labels[action] + esc(plugin.name) + '">' + labels[action] + '</button>';
      return '<article class="workflow-item" data-managed-plugin="' + esc(plugin.id) + '"><strong>' + esc(plugin.name) + '</strong><small>' + esc(version) + ' · ' + caption +
        (plugin.origin ? ' · ' + esc(plugin.origin) : '') + '</small>' + pluginDetails(plugin) +
        (panels.length ? '<div class="form-actions">' + panels.map((panel, panelIndex) =>
          '<button type="button" data-plugin-index="' + index + '" data-plugin-panel="' + panelIndex + '">' + esc(panel.label) + '</button>').join('') + '</div>' : '') +
        (hasEnhancerSettings(plugin) ? (enhancerSetting ? promptEnhancerControl(enhancerSetting, 'plugin-prompt-enhancer') :
          enhancerReadError ? '<p class="form-note error">读取自动润色设置失败，请刷新状态：' + esc(enhancerReadError) + '</p>' : '') : '') +
        (plugin.activeJobs ? '<small>' + esc(plugin.activeJobs) + ' 项任务排队或执行中</small>' : '') +
        (plugin.error ? '<p class="form-note error">' + esc(plugin.error) + '</p>' : '') +
        (catalog.canManage && plugin.filename && (!installed || repair || plugin.updateAvailable) ? '<label class="field">选择 ' + esc(plugin.filename) +
          '<input type="file" accept=".galhub-plugin" data-plugin-file="' + index + '"></label>' : '') +
        (catalog.canManage ? '<div class="form-actions">' + actions.map(actionButton).join('') + '</div>' : '') + '</article>';
    }).join('');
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
      if (!file) {status.textContent = '请先选择 ' + plugin.filename; return;}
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
          row.textContent = project.title + (project.archived ? '（已归档）' : '') + ' · ' + project.id;
          return row;
        }));
        dialog.showModal();
      }
    }
  }
  root.onclick = event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    if (button.hasAttribute('data-plugin-back')) (onReturn || onWorkshop)();
    else if (button.hasAttribute('data-plugin-refresh')) void update(undefined, undefined, true);
    else if (button.hasAttribute('data-plugin-index')) {
      const plugin = catalog.plugins[Number(button.dataset.pluginIndex)];
      if (button.hasAttribute('data-plugin-panel')) {
        const panel = panelEntries?.(plugin, catalog.canManage)[Number(button.dataset.pluginPanel)];
        void Promise.resolve().then(() => panel?.open()).catch(error => report(error.message, true));
      } else void update(plugin, button.dataset.action);
    }
  };
  return update();
}
