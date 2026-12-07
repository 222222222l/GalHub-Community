import {uiMarkup, uiText} from './ui-text.mjs';
import {createSaveCoordinator} from './persistence.mjs';
import {workbenchKinds} from './workbench-catalog.mjs';

const idleHint = '从素材库选取素材，或将素材拖到此处';
const entryKey = capability => capability && [capability.pluginId, capability.id, capability.version, capability.assetNode.entry].join('/');
function candidateKey(item) {
  const trim = item?.asset.trim;
  return item && JSON.stringify([item.id, trim?.start, trim?.end, trim?.sourceDuration]);
}

export function createAssetRefinery({context, api, onProject, refresh, toast, useImage, onSaved}) {
  let root, opening, selection, draft, editor, receipt;
  let busy = false, projectId = '', draftListSignature = '';
  let capabilities = [];
  const documents = new Map();
  const modules = new Map();
  const draftSaves = createSaveCoordinator({projectId: () => context().project?.id});
  const q = selector => root.querySelector(selector);
  const dirty = value => !!value && value.processor.isDirty(value.data);
  const isBusy = () => busy || draftSaves.busy();
  const safe = fn => async (...args) => {
    try { await fn(...args); }
    catch (error) { toast(error.message, true); }
  };

  function processorFor(item, pluginId) {
    return capabilities.find(capability => (!pluginId || capability.pluginId === pluginId)
      && capability.assetNode.inputs.includes(item?.kind)) || null;
  }

  function setCapabilities(catalog) {
    const previous = new Set(capabilities.map(entryKey));
    capabilities = (catalog?.plugins || []).filter(plugin => plugin.status === 'ready')
      .flatMap(plugin => plugin.capabilities.filter(capability => capability.ready && capability.assetNode));
    const interrupted = [...documents.values()].some(value => dirty(value) && previous.has(entryKey(value.capability)) && !canEditDraft(value));
    if (interrupted) toast(uiText('素材处理插件当前不可用。草稿仍保存在此页，请启用插件后继续编辑和保存。'), true);
    reconcileSelection();
    if (root) showDraftStatus();
  }

  function canEditDraft(value) {
    return entryKey(processorFor(value.item, value.capability.pluginId)) === entryKey(value.capability);
  }

  function reconcileSelection() {
    const selected = opening || selection;
    if (!selected || selected.options.previewOnly || isBusy() || selected.projectId !== context().project?.id) return;
    if (entryKey(processorFor(selected.item, selected.options.pluginId)) !== selected.entry) {
      void safe(open)(selected.item, selected.options);
    }
  }

  function loadProcessor(capability) {
    const key = entryKey(capability);
    if (!modules.has(key)) {
      const path = '/api/plugins/' + encodeURIComponent(capability.pluginId) + '/web/'
        + encodeURIComponent(capability.assetNode.entry) + '?v=' + encodeURIComponent(capability.version);
      modules.set(key, import(path).catch(error => {
        modules.delete(key);
        throw Error(uiText('无法加载素材处理插件：') + error.message);
      }));
    }
    return modules.get(key);
  }

  function mount() {
    if (!root) {
      root = document.createElement('section');
      root.id = 'asset-refinery';
      root.setAttribute('aria-labelledby', 'asset-processor-heading');
      root.innerHTML = uiMarkup('<header><h2 id="asset-processor-heading">素材预览</h2><span id="refinery-info" role="status"></span></header>')
        + uiMarkup('<nav id="refinery-drafts" aria-label="待保存的精修草稿" hidden></nav>')
        + '<p id="refinery-receipt" role="status" hidden></p>'
        + '<div class="refinery-surface" id="refinery-preview"><p class="refinery-empty">' + uiText(idleHint) + '</p></div>'
        + '<div class="refinery-processor" hidden></div><div class="refinery-save" hidden>'
        + uiMarkup('<label id="refinery-name-field">素材名称<input id="refinery-name" maxlength="120" placeholder="精修素材名称"></label>')
        + uiMarkup('<label id="refinery-character-field">应用到角色（可选）<select id="refinery-character"></select></label>')
        + uiMarkup('<button id="refinery-save" class="primary">另存精修素材</button>')
        + uiMarkup('<button id="refinery-place">放入上方编排画布</button><button id="refinery-copy">复制到当前项目素材库</button></div>')
        + '<p class="form-note refinery-note" hidden></p>';
      document.querySelector('main').append(root);
      const drafts = q('#refinery-drafts');
      drafts.onclick = safe(async event => {
        const button = event.target.closest('button[data-draft]');
        const next = button && documents.get(button.dataset.draft);
        if (!next || next === draft) return;
        const hadFocus = document.activeElement === button;
        await open(next.item, next.options);
        if (hadFocus && next === draft) drafts.querySelector('[aria-current="true"]')?.focus({preventScroll: true});
      });
      root.ondragover = event => {
        if (!event.dataTransfer.types.includes('application/x-gal-asset')) return;
        const surface = event.target.closest('.refinery-surface');
        if (!surface) return;
        event.preventDefault();
        surface.classList.add('drag-over');
      };
      root.ondragleave = event => event.target.closest('.refinery-surface')?.classList.remove('drag-over');
      root.ondrop = safe(async event => {
        const surface = event.target.closest('.refinery-surface');
        if (!surface) return;
        const id = event.dataTransfer.getData('application/x-gal-asset');
        if (!id) return;
        event.preventDefault();
        surface.classList.remove('drag-over');
        const {items} = await api('/assets');
        const item = items.find(candidate => candidate.id === id);
        if (item) await open(item);
      });
      q('#refinery-name').oninput = event => {
        if (!draft) return;
        draft.name = event.target.value;
        showDraftStatus();
      };
      q('#refinery-character').onchange = event => { if (draft) draft.target = event.target.value; };
      q('#refinery-save').onclick = safe(save);
      q('#refinery-place').onclick = safe(async () => {
        if (!selection) return;
        if (dirty(draft)) throw Error(uiText('请先保存精修结果，再放入画布'));
        await useImage(draft?.savedItem || selection.item);
      });
      q('#refinery-copy').onclick = safe(copySource);
    }
    const {project, pane} = context();
    root.hidden = pane !== 'ui';
    if (projectId !== project?.id) {
      projectId = project?.id;
      opening = null;
      showSelection(null);
    }
    updateTargets();
    update();
  }

  function showSelection(next, nextDraft) {
    editor?.dispose?.();
    editor = null;
    selection = next;
    draft = nextDraft;
    const host = q('.refinery-processor'), preview = q('#refinery-preview');
    host.replaceChildren();
    preview.replaceChildren();
    host.hidden = !draft;
    preview.hidden = !!draft;
    if (draft) {
      q('#refinery-name').value = draft.name;
      editor = draft.processor.mount(host, draft, {api, onChange: update, isBusy, uiText});
      // Built-in editor controls are constructed on mount. Their labels belong to
      // the plugin; project names and editable values are rendered outside them.
      for(const element of host.querySelectorAll('button,label,option,small,[aria-label],[title]')){
        for(const node of element.childNodes)if(node.nodeType===3)node.textContent=uiText(node.textContent);
        for(const attr of ['aria-label','title'])if(element.hasAttribute(attr))element.setAttribute(attr,uiText(element.getAttribute(attr)));
      }
    } else {
      const item = selection?.item;
      const mime = item?.asset.mime || '';
      const tag = mime.startsWith('image/') ? 'img' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : '';
      if (tag) {
        const element = document.createElement(tag);
        element.className = 'refinery-preview';
        if (tag === 'img') element.alt = item.title;
        else {
          element.controls = true;
          element.playsInline = true;
          element.preload = 'metadata';
        }
        element.src = item.asset.url;
        preview.append(element);
      } else {
        const message = document.createElement('p');
        message.className = 'refinery-empty';
        message.textContent = item ? uiText('此素材没有可用的预览') : idleHint;
        preview.append(message);
      }
    }
    updateTargets();
    update();
  }

  function updateTargets() {
    const select = q('#refinery-character');
    const targets = draft?.processor.targets?.(draft, context().project) || [];
    q('#refinery-character-field').hidden = !targets.length;
    const options = [new Option('仅另存素材', ''), ...targets.map(target => new Option(target.label, target.value))];
    if (draft?.target && !targets.some(target => target.value === draft.target)) {
      options.push(new Option('原选立绘已不可用', draft.target));
    }
    select.replaceChildren(...options);
    select.value = draft?.target || '';
  }

  function showDraftStatus() {
    const list = q('#refinery-drafts');
    const rows = draftSaves.pending().map(({key}) => {
      const value = documents.get(key);
      return {key, name: value.name.trim() || value.item.title, active: value === draft, editable: canEditDraft(value)};
    });
    const signature = JSON.stringify([rows, isBusy()]);
    if (signature !== draftListSignature) {
      draftListSignature = signature;
      list.hidden = !rows.length;
      list.replaceChildren();
      if (rows.length) {
        const label = document.createElement('strong');
        label.textContent = uiText('待保存草稿 · ') + rows.length;
        list.append(label);
        for (const row of rows) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'refinery-draft-link';
          button.dataset.draft = row.key;
          button.textContent = row.name + (row.editable ? '' : uiText(' · 处理插件不可用'));
          button.disabled = isBusy() || !row.editable;
          if (row.active) button.setAttribute('aria-current', 'true');
          list.append(button);
        }
      }
    }
    const status = q('#refinery-receipt'), parts = [];
    if (receipt?.projectId === projectId) {
      if (receipt.names.length) parts.push(uiText('本次已保存')+' '+receipt.names.length+' · '+receipt.names.join('、'));
      if (receipt.failed) parts.push('保存失败：' + receipt.failed);
    }
    const message = parts.join('。');
    if (status.textContent !== message) status.textContent = message;
    status.hidden = !message;
  }

  function update() {
    if (!root) return;
    root.toggleAttribute('data-has-asset', !!(opening || selection));
    const item = selection?.item, processor = draft?.processor;
    q('#asset-processor-heading').textContent=uiText(draft?.capability?.name || '') || uiText('素材预览');
    const busy = isBusy();
    q('.refinery-save').hidden = !item;
    q('#refinery-name-field').hidden = !processor;
    const saveButton = q('#refinery-save');
    saveButton.hidden = !processor;
    saveButton.disabled = busy || !processor?.canSave(draft);
    if (processor) saveButton.textContent = draft?.nodeId ? uiText('保存新状态') : uiText(processor.saveLabel(item));
    const place = q('#refinery-place');
    place.hidden = !useImage || !item?.asset.mime.startsWith('image/');
    place.disabled = busy || dirty(draft);
    q('#refinery-copy').hidden=!!draft?.nodeId;
    q('#refinery-copy').disabled = busy;
    q('#refinery-name').disabled = q('#refinery-character').disabled = busy;
    const note = q('.refinery-note');
    note.hidden = !item || !processor?.note;
    if (processor?.note) note.textContent = uiText(processor.note);
    const info = q('#refinery-info');
    const details = item && (processor
      ? (processor.status?.(draft)||'').split(' · ').map((part,i)=>i<2?uiText(part):part).join(' · ') || uiText(workbenchKinds[item.kind]||'') || item.kind
      : uiText(workbenchKinds[item.kind] || item.kind) + ' · '+uiText('启用对应处理插件后可编辑'));
    const text = opening ? opening.item.title + ' · 正在载入处理器…' : item ? item.title + ' · ' + details : idleHint;
    if (info.textContent !== text) info.textContent = text;
    editor?.refresh?.();
    showDraftStatus();
    window.dispatchEvent(new Event('asset-refinery-changed'));
  }

  function makeRoom(processor, capability) {
    if (!processor.draftLimit) return;
    const existing = [...documents.values()].filter(value => value.projectId === projectId
      && value.capability.pluginId === capability.pluginId && value.capability.id === capability.id);
    if (existing.length < processor.draftLimit) return;
    const clean = existing.find(value => !dirty(value));
    if (!clean) throw Error(uiText('精修草稿已达上限，请先保存其中一项后再打开其他素材'));
    documents.delete(clean.key);
    draftSaves.forget(clean.key);
  }

  async function open(item, options = {}) {
    if (isBusy()) throw Error(uiText('素材正在保存，请稍候'));
    mount();
    const capability = processorFor(item, options.pluginId);
    const next = {item, options, projectId, entry: entryKey(capability)};
    opening = next;
    let nextDraft;
    try {
      if (capability) {
        update();
        const processor = await loadProcessor(capability);
        if (opening !== next) return;
        const key = JSON.stringify([projectId, item.id, options.nodeId || '', next.entry]);
        nextDraft = documents.get(key);
        const candidate = options.nodeId ? options.candidate : undefined;
        const reload = options.nodeId && !dirty(nextDraft) && candidateKey(candidate) !== candidateKey(nextDraft?.savedItem);
        if (!nextDraft || reload) {
          const data = await processor.createDraft(item, options.nodeId ? options : undefined);
          if (opening !== next) return;
          if (!dirty(nextDraft)) {
            if (!nextDraft) makeRoom(processor, capability);
            const value = {
              key, item, options, projectId, processor, capability, data, nodeId: options.nodeId, savedItem: candidate,
              name: (candidate?.title || item.title + processor.defaultSuffix).slice(0, 120), target: ''
            };
            documents.set(key, value);
            draftSaves.track({key, projectId, label: '素材精修 · ' + item.title,
              dirty: () => dirty(value), save: () => saveDocument(value)});
            nextDraft = value;
          }
        }
        if (options.nodeId && !dirty(nextDraft)) nextDraft.savedItem = candidate;
        if (options.nodeId || options.onSaved) nextDraft.options = options;
      }
    } catch (error) {
      if (opening !== next) return;
      opening = null;
      update();
      throw error;
    }
    opening = null;
    showSelection(next, nextDraft);
    root.scrollIntoView({block: 'nearest'});
  }

  async function copySource() {
    if (!selection || isBusy()) return;
    const p = context().project, item = selection.item, source = item.references[0]?.projectId;
    if (!source) throw Error(uiText('素材来源项目不存在'));
    const result = await api('/projects/' + p.id + '/assets-copy', {
      revision: p.revision, sourceProjectId: source, assetIds: [item.id]
    });
    if (context().project?.id === p.id) onProject(result.project);
    await refresh();
    toast(uiText('素材已复制到当前项目'));
  }

  function beginReceipt() {
    receipt = {projectId: context().project.id, names: [], failed: ''};
  }

  async function save() {
    if (!draft || isBusy() || !draft.processor.canSave(draft)) return;
    beginReceipt();
    await saveDocument(draft);
  }

  async function saveAll() {
    if (busy && !draftSaves.busy()) throw Error(uiText('素材正在保存，请稍候'));
    if (!draftSaves.busy() && draftSaves.pending().length) beginReceipt();
    try { return await draftSaves.run(); }
    finally {
      update();
      reconcileSelection();
    }
  }

  async function saveDocument(value) {
    const batch = receipt, p = context().project;
    if (busy) throw Error(uiText('素材正在保存，请稍候'));
    busy = true;
    update();
    try {
      if (!canEditDraft(value)) throw Error(uiText('请启用此草稿所使用的处理插件后重试'));
      if (!p || value.projectId !== p.id) throw Error(uiText('作品已切换，精修草稿仍保留'));
      const sourceProjectId = value.item.references.some(ref => ref.projectId === p.id)
        ? p.id : value.item.references[0]?.projectId;
      const {result, notice} = await value.processor.saveDraft(value, {
        api, project: p, payload: {
          revision: p.revision, name: value.name, sourceAssetId: value.item.id, sourceProjectId,
          ...(value.nodeId ? {nodeId: value.nodeId,editParameters:value.data.history?{width:value.data.history.value.width,height:value.data.history.value.height}:undefined} : {})
        }
      });
      const kind = result.kind || value.item.kind;
      value.savedItem = {id: kind + ':' + result.asset.filename, kind, asset: result.asset, title: result.name,
        references: [{projectId: p.id}]};
      if (value.nodeId) {
        value.options = {...value.options, candidate: value.savedItem};
        if (draft === value) selection.options = value.options;
      }
      batch.names.push(result.name);
      toast(value.nodeId?uiText('已生成素材状态'):uiText(notice));
      try {
        if (context().project?.id === p.id) onProject(result.project);
        await value.options.onSaved?.(value.savedItem, value.item);
        await onSaved?.(value.savedItem, value.item);
        await refresh();
      } catch (error) {
        toast(uiText('素材已另存，界面更新失败：') + error.message, true);
      }
    } catch (error) {
      batch.failed = value.name.trim() || value.item.title;
      throw error;
    } finally {
      busy = false;
      update();
      reconcileSelection();
    }
  }

  function suspend() {
    editor?.suspend?.();
    q('#refinery-preview :is(audio,video)')?.pause();
  }

  function nodeDrafts(nodeId) {
    const pid = context().project?.id;
    return [...documents.values()].filter(value => value.projectId === pid && value.nodeId === nodeId);
  }

  function closeNode(nodeId) {
    const pid = context().project?.id;
    if (!nodeId || !pid) return;
    if (opening?.projectId === pid && opening.options.nodeId === nodeId) opening = null;
    for (const value of nodeDrafts(nodeId)) {
      if (dirty(value)) continue;
      documents.delete(value.key);
      draftSaves.forget(value.key);
    }
    if (selection?.projectId === pid && selection.options.nodeId === nodeId) showSelection(null);
    else update();
  }

  return {
    mount, open, inspect(item){
      if(isBusy())throw Error(uiText('请等待节点保存完成'));
      mount();opening=null;showSelection({item,options:{previewOnly:true},projectId:context().project.id},null);
    }, setCapabilities, processorFor, processorsFor:item=>capabilities.filter(c=>c.assetNode.inputs.includes(item?.kind)), available: item => !!processorFor(item), save, saveAll,
    pendingDrafts: () => draftSaves.pending().map(({key, label}) => ({key, label})),
    closeNode, hasNodeDraft: nodeId => !!nodeId && nodeDrafts(nodeId).some(dirty),
    hasPluginDraft: pluginId => [...documents.values()].some(value => value.capability.pluginId === pluginId && dirty(value)),
    suspend: () => { if (root) suspend(); },
    isDirty: () => dirty(draft),
    hasDrafts: () => [...documents.values()].some(dirty)
  };
}
