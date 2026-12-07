import {uiMarkup, uiText} from './ui-text.mjs';
import {projectAssetKind} from './gallery.mjs';

// The library may deduplicate identical PNGs. The edit receipt identifies both its library entry and its source.
const candidatesByProject = new WeakMap();
export function imageCandidates(project) {
  if (candidatesByProject.has(project)) return candidatesByProject.get(project);
  const entries = new Map((project.libraryAssets || []).map(entry => [entry.id, entry]));
  const candidates = new Map();
  for (const event of project.projectEvents || []) {
    if (event.type !== 'asset.image.edited') continue;
    const data = event.data, entry = entries.get(data.libraryId);
    if (!entry || data.asset?.source !== 'image-edit' || data.asset.mime !== 'image/png' ||
        entry.asset.filename !== data.asset.filename || !data.asset.derivedFrom?.filename ||
        project.removedAssets?.some(item => item.filename === entry.asset.filename)) continue;
    const kind = projectAssetKind(project,entry.asset,entry.kind);
    if (['background','cg','portrait'].includes(kind)) {
      candidates.set(kind + ':' + entry.asset.filename, {name:entry.name,kind,asset:data.asset});
    }
  }
  candidatesByProject.set(project,candidates);
  return candidates;
}

export function imageCandidateTargets(project, kind) {
  const list = [];
  if (kind === 'portrait') {
    for (const character of project.characters) {
      const target = {kind:'character',characterId:character.id};
      list.push({target,label:character.name + ' · 主立绘', current:character.portrait});
      for (const variant of character.portraitVariants || []) {
        list.push({target:{...target,variantId:variant.id},label:character.name + ' · ' + variant.label,current:variant.asset});
      }
    }
  }
  for (const session of project.sessions) {
    for (const [index, frame] of (session.frames || []).entries()) {
      const portrait = kind === 'portrait';
      if (portrait && (frame.composition || frame.scene.cast != null || frame.assets?.cg)) continue;
      const current = portrait ? frame.assets?.portrait :
        frame.composition ? frame.composition.background : frame.assets?.background || frame.assets?.cg;
      list.push({target:{kind:'shot',sessionId:session.id, turnId:frame.id,slot:kind},
        label:session.name + ' / 镜头 ' + (index + 1) + ' · ' + frame.scene.title + (portrait ? ' · 立绘' : ' · 画面'),current});
    }
  }
  return list;
}

function lastAdoption(project, selected) {
  const t = selected.target;
  return (project.projectEvents || []).findLast(event => {
    if (!['asset.image.adopted','asset.image.adoption.restored'].includes(event.type)) return false;
    const bound = event.data?.target;
    if (bound?.kind !== t.kind) return false;
    if (t.kind === 'character') return bound.characterId === t.characterId && (bound.variantId || '') === (t.variantId || '');
    return bound.sessionId === t.sessionId && bound.turnId === t.turnId &&
      bound.slot === (t.slot === 'cg' ? 'background' : t.slot);
  });
}

export function openCandidateAdoption(candidateId, {context,api,openModal,onProject,redraw,refresh}, nodeSource) {
  let project = context().project;
  const candidate = imageCandidates(project).get(candidateId);
  if (!candidate) throw Error(uiText('当前工程找不到此精修候选，请刷新素材库'));
  openModal(uiText('对比与采用'), '<section id="candidate-adoption"><div class="candidate-comparison">' +
    uiMarkup('<figure><figcaption>精修来源</figcaption><img data-compare-source alt="精修来源图"></figure>') +
    uiMarkup('<figure><figcaption>已保存的候选</figcaption><img data-compare-candidate alt="候选图"></figure></div>') +
    uiMarkup('<label class="field">采用到<select id="candidate-target"></select></label>') +
    uiMarkup('<div class="candidate-current" hidden><img alt="当前目标图片"><span></span></div>') +
    '<p data-adopt-status role="status" aria-live="polite"></p><div class="form-actions">' +
    uiMarkup('<button type="button" id="candidate-reload" hidden>刷新工程并重新选择</button>') +
    uiMarkup('<button type="button" id="candidate-restore" hidden>撤回此次采用</button>') +
    uiMarkup('<button type="button" id="candidate-apply" class="primary">采用到所选目标</button></div></section>'));
  const root = document.getElementById('candidate-adoption'), q = selector => root.querySelector(selector);
  const select = q('#candidate-target'), apply = q('#candidate-apply'), restore = q('#candidate-restore'), reload = q('#candidate-reload');
  const status = q('[data-adopt-status]'), current = q('.candidate-current');
  const assetURL = asset => '/assets/' + encodeURIComponent(asset.filename);
  function showComparison(image, asset, caption) {
    const label = image.previousElementSibling;
    label.textContent = caption;
    image.onload = () => {label.textContent = caption + ' · ' + image.naturalWidth + ' × ' + image.naturalHeight;};
    image.onerror = () => {label.textContent = caption + uiText(' · 图片读取失败');};
    image.src = assetURL(asset);
  }
  showComparison(q('[data-compare-source]'),nodeSource?.asset || candidate.asset.derivedFrom,'精修来源');
  showComparison(q('[data-compare-candidate]'),candidate.asset,'候选 · ' + candidate.name);
  let choices = [], busy = false, stale = false;
  function selected() { return select.value === '' ? null : choices[Number(select.value)]; }
  function update() {
    const item = selected(), applied = item && item.current?.filename === candidate.asset.filename;
    const event = applied && lastAdoption(project,item);
    select.disabled = busy || stale;
    apply.disabled = busy || stale || !item || applied;
    restore.hidden = !(event?.type === 'asset.image.adopted' && event.data.candidateAssetId === candidateId);
    restore.disabled = busy || stale;
    reload.hidden = !stale;
    reload.disabled = busy;
    current.hidden = !item;
    if (item) {
      const image = current.querySelector('img');
      image.hidden = !item.current;
      if (item.current) image.src = assetURL(item.current);
      current.querySelector('span').textContent = applied ? uiText('此目标正在使用该候选。') :
        item.current ? uiText('目标当前绑定的图片') : item.target.kind === 'shot' ? uiText('此镜头没有单独绑定图片，播放时沿用舞台规则。') : uiText('此角色目标当前为空。');
    }
  }
  function populate(keep) {
    choices = imageCandidateTargets(project,candidate.kind);
    select.replaceChildren(new Option(choices.length ? (candidate.kind === 'portrait' ? '选择角色或镜头目标' : '选择镜头画面') : '当前工程没有适用目标',''));
    choices.forEach((item,i) => {
      const option = new Option(item.label,String(i));
      Object.assign(option.dataset,item.target);
      select.add(option);
      if (keep && Object.keys(keep).every(key => keep[key] === item.target[key])) select.value = String(i);
    });
    update();
  }
  function stillHere() { return root.isConnected && context().project?.id === project.id; }
  async function run(action) {
    if (busy || !stillHere()) return;
    const item = selected();
    if (action !== 'reload' && (!item || stale)) return;
    busy = true; update();
    status.textContent = action === 'reload' ? uiText('正在读取最新工程…') : uiText('正在保存绑定…');
    try {
      const path = '/projects/' + project.id;
      const result = action === 'reload' ? await api(path) : await api(path + '/adopt-image-candidate', {
        revision:project.revision,candidateAssetId:candidateId,expectedFilename:item.current?.filename || null,
        target:item.target,...(action === 'restore' ? {action:'restore'} : {})
      });
      if (context().project?.id !== project.id) return;
      project = context().project.revision > result.revision ? context().project : result;
      onProject(project); redraw(); void refresh();
      if (!root.isConnected) return;
      stale = false;
      populate(action === 'reload' ? null : item.target);
      const missing = !imageCandidates(project).has(candidateId);
      if (missing) {select.value = ''; stale = true;}
      status.textContent = missing ? uiText('候选已从工程中移除。') : action === 'reload' ? uiText('已读取最新绑定，请核对并重新选择目标。') :
        action === 'restore' ? uiText('已恢复采用前的绑定。') : uiText('已采用到 ') + item.label + '。';
    } catch (error) {
      if (error.status === 409) stale = true;
      status.textContent = error.message + (stale ? uiText('。请刷新工程并重新核对目标。') : '');
    } finally {busy = false; update();}
  }
  select.onchange = () => {status.textContent = ''; update();};
  apply.onclick = () => run('apply');
  restore.onclick = () => run('restore');
  reload.onclick = () => run('reload');
  populate();
}
