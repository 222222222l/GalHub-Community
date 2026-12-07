import {imageCandidateTargets} from './candidate-adoption.mjs';

const fileOf = id => id?.slice(id.indexOf(':') + 1);
const kindOf = id => id?.split(':', 1)[0];
const slotKey = parts => 'binding:' + JSON.stringify(parts);
const characterSlot = (id, variant) => slotKey(['character', id, variant || '']);
const shotSlot = (session, turn, slot) => slotKey(['shot', session, turn, slot]);
const adoptionSlot = target => target.kind === 'character' ? characterSlot(target.characterId, target.variantId)
  : shotSlot(target.sessionId, target.turnId, target.slot === 'cg' ? 'background' : target.slot);
const statusNames = {ready:'已完成', failed:'失败', interrupted:'中断', cancelled:'已取消', queued:'排队中', running:'执行中'};

// Files identify immutable bytes. A task's requested destination is a separate relation
// from a binding read back from the project, even if both point to the same slot.
export function assetDependencies(project, jobs, plugins, visibleKind = () => true) {
  const nodes = new Map(), links = new Map();
  const removed = new Set((project.removedAssets || []).map(a => a.filename));
  const library = new Map(), entries = new Map(), currentBindings = new Map();
  function node(id, type, label) {
    if (!nodes.has(id)) nodes.set(id, {id, type, label, issues:[]});
    return nodes.get(id);
  }
  function link(from, to, relation) {
    const edge = {from:from.id, to:to.id, relation};
    links.set(JSON.stringify([edge.from, edge.to, relation]), edge);
  }
  function file(filename, label) {
    return node('file:' + filename, '素材', label || filename);
  }
  function issue(n, reason) {
    if (!n.issues.includes(reason)) n.issues.push(reason);
  }
  for (const entry of project.libraryAssets || []) {
    if (!visibleKind(entry.kind) || removed.has(entry.asset.filename)) continue;
    library.set(entry.kind + ':' + entry.asset.filename, entry);
    entries.set(entry.id, entry);
    file(entry.asset.filename, entry.name);
  }
  function binding(id, label, asset) {
    currentBindings.set(id, {label, filename:asset?.filename});
    if (asset?.filename) link(file(asset.filename), node(id, '绑定', label), '当前绑定');
  }
  for (const kind of ['portrait', 'background']) {
    if (!visibleKind(kind)) continue;
    for (const {target, label, current} of imageCandidateTargets(project, kind)) binding(adoptionSlot(target), label, current);
  }
  for (const character of project.characters) {
    function used(slot, kind, asset, label) {
      if (asset && visibleKind(kind)) binding(slotKey(['character-media',character.id,slot]), character.name + ' · ' + label, asset);
    }
    used('design','portrait',character.designPortrait,'全身设定');
    used('voice','voice',character.mediaProfile?.voice?.reference,'声音参考');
    for (const variant of character.portraitVariants || []) {
      used('stage:' + variant.id,'portrait',variant.stageAsset,variant.label + ' · 演出立绘');
      used('base:' + variant.id,'portrait',variant.patch?.base,variant.label + ' · 表情基底');
    }
  }
  for (const session of project.sessions) for (const frame of session.frames || []) {
    const label = session.name + ' / ' + frame.scene.title;
    function bound(slot, kind, asset, name) {
      if (asset && visibleKind(kind)) binding(shotSlot(session.id, frame.id, slot), label + ' · ' + name, asset);
    }
    for (const kind of ['bgm','sfx']) bound(kind, kind, frame.composition?.[kind] || frame.assets?.[kind], kind);
    for (const [i,voice] of Object.entries(frame.voices || {})) bound('voice:' + i, 'voice', voice.asset, '配音 ' + (Number(i) + 1));
    for (const region of frame.audioRegions || []) bound('region:' + region.id,region.kind,region.asset,region.name);
    for (const [i,cue] of Object.entries(frame.audioCues || {})) {
      for (const kind of ['bgm','sfx']) bound('audio:' + i + ':' + kind, kind, cue[kind], '行音轨 ' + (Number(i) + 1) + ' · ' + kind);
    }
    for (const [i,actor] of (frame.composition?.actors || []).entries()) bound('actor:' + i, 'portrait', actor.asset, actor.label || '舞台立绘');
    for (const [i,cue] of Object.entries(frame.shotCues || {})) {
      for (const kind of ['background','bgm','sfx']) bound('cue:' + i + ':' + kind, kind, cue.stage?.[kind], '行提示 ' + (Number(i) + 1) + ' · ' + kind);
      for (const [j,a] of (cue.stage?.actors || []).entries()) bound('cue:' + i + ':actor:' + j, 'portrait', a.asset, '行提示 ' + (Number(i) + 1) + ' · ' + (a.label || '立绘'));
    }
  }
  const edits = new Map((project.assetEditNodes || []).map(n => [n.id, n]));
  for (const edit of edits.values()) {
    const kind = kindOf(edit.sourceAssetId);
    if (!visibleKind(kind)) continue;
    const plugin = plugins.find(p => p.id === edit.pluginId);
    const cap = plugin?.capabilities.find(c => c.id === edit.capabilityId);
    const step = node('edit:' + edit.id, '修改节点', cap?.name || edit.capabilityId);
    const source = library.get(edit.sourceAssetId);
    link(file(fileOf(edit.sourceAssetId)), step, '固定输入');
    if (!source) issue(step, '缺失输入：工程素材库中没有此版本');
    if (plugin?.status !== 'ready' || !cap?.assetNode) issue(step, '无法执行：处理插件或能力未就绪');
    else if (!cap.assetNode.inputs.includes(kind)) issue(step, '类型错误：能力不接受 ' + kind);
    if (source) {
      const family = ['bgm','voice','sfx'].includes(kind) ? 'audio' : kind === 'video' ? 'video' : 'image';
      if (!source.asset.mime?.startsWith(family + '/')) issue(step, '类型错误：文件媒体类型与输入类别不符');
    }
    if (edit.parentNodeId) {
      const parent = edits.get(edit.parentNodeId);
      if (!parent) issue(step, '上游节点已失效');
      else if (parent.resultAssetId !== edit.sourceAssetId) issue(step, '上游候选已改变，下游仍读取固定输入');
    }
    if (edit.resultAssetId && visibleKind(kindOf(edit.resultAssetId))) {
      link(step, file(fileOf(edit.resultAssetId)), '当前候选');
      if (!library.has(edit.resultAssetId)) issue(step, '已保存的候选在工程素材库中缺失');
    }
  }
  const lastAdoptions = new Map();
  for (const {id, type, data} of project.projectEvents || []) {
    if (type === 'asset.image.adopted' || type === 'asset.image.adoption.restored') {
      lastAdoptions.set(adoptionSlot(data.target), {type, data});
      continue;
    }
    if (type !== 'asset.image.edited' && type !== 'asset.media.trimmed') continue;
    const entry = entries.get(data.libraryId);
    if (!entry || entry.asset.filename !== data.asset?.filename || !visibleKind(kindOf(data.sourceAssetId))) continue;
    const edit = edits.get(data.nodeId);
    const step = edit ? nodes.get('edit:' + edit.id) : node('receipt:' + id, '处理回执', entry.name + ' · 另存');
    if (!step) continue;
    if (!edit) {
      const input = data.sourceProjectId && data.sourceProjectId !== project.id
        ? node('external:' + id, '输入', '来自其他工程的固定输入') : file(fileOf(data.sourceAssetId));
      link(input, step, '固定输入');
    }
    if (edit?.resultAssetId !== entry.kind + ':' + entry.asset.filename) link(step, file(entry.asset.filename), edit ? '历史候选' : '另存候选');
  }
  for (const [id, {type, data}] of lastAdoptions) {
    if (type !== 'asset.image.adopted' || !visibleKind(kindOf(data.candidateAssetId))) continue;
    const current = currentBindings.get(id);
    if (current?.filename === fileOf(data.candidateAssetId)) continue;
    const target = node(id, '绑定', current?.label || '原采用目标');
    link(file(fileOf(data.candidateAssetId)), target, '历史采用');
    issue(target, current ? '采用后绑定已改变' : '采用目标已失效');
  }
  const receipts = jobs.filter(j => j.projectId === project.id && visibleKind(j.kind));
  for (const j of receipts) if (j.status === 'ready' && j.asset?.filename) file(j.asset.filename);
  for (const job of receipts) {
    const task = node('job:' + job.id, '生成任务', (job.assetName || job.workflowId || job.kind) + ' · ' + (statusNames[job.status] || job.status));
    const params = job.originalParams || job.params || {};
    const refs = new Set(params.references?.length ? params.references : [params.reference].filter(Boolean));
    if (['background-removal','portrait-crop','live2d'].includes(job.target) && job.sourceAsset?.filename) refs.add(job.sourceAsset.filename);
    for (const [i, ref] of [...refs].entries()) {
      if (nodes.has('file:' + ref) || removed.has(ref) || job.sourceAsset?.filename === ref) {
        link(file(ref), task, '生成输入');
        if (removed.has(ref)) issue(task, '原输入已从本工程移除');
      }
      else link(node('reference:' + job.id + ':' + i, '输入', '工作流参考 ' + (i + 1) + '（本工程未确认）'), task, '生成输入');
    }
    if (job.status === 'ready' && job.asset?.filename) link(task, file(job.asset.filename), '生成产物');
    if (['failed','interrupted','cancelled'].includes(job.status)) issue(task, statusNames[job.status] + (job.error ? '：' + job.error : '，无完成回执'));
    if (job.attachment === 'stale') issue(task, '目标已变化，结果未绑定');
    if (!['failed','interrupted','cancelled'].includes(job.status) && job.attachment !== 'stale') continue;
    let destination;
    if (job.kind === 'voice' && Number.isInteger(job.lineIndex)) destination = shotSlot(job.sessionId, job.turnId, 'voice:' + job.lineIndex);
    else if (job.target === 'library' || job.kind === 'voice') destination = 'library:' + job.id;
    else if (job.characterId && job.portraitPurpose === 'design') destination = slotKey(['character-media',job.characterId,'design']);
    else if (job.characterId && job.target !== 'live2d') destination = characterSlot(job.characterId, job.variant?.id || job.sourceVariantId);
    else if (job.turnId) destination = shotSlot(job.sessionId, job.turnId, job.kind === 'cg' ? 'background' : job.kind);
    if (destination) link(task, node(destination, '目标', currentBindings.get(destination)?.label || (destination.startsWith('library:') ? '素材库 · ' + (job.librarySpec?.name || job.kind) : '任务请求的目标')), '未完成绑定');
  }
  return {projectId:project.id, revision:project.revision, nodes:[...nodes.values()], edges:[...links.values()]};
}

// Historical adoption and unsuccessful requests are evidence, not active consumers.
export function downstreamBindings(graph, id) {
  const next = new Map(), bindings = new Set();
  for (const edge of graph.edges) {
    if (['历史采用','未完成绑定'].includes(edge.relation)) continue;
    if (!next.has(edge.from)) next.set(edge.from, []);
    next.get(edge.from).push(edge);
  }
  const seen = new Set([id]);
  for (const from of seen) for (const edge of next.get(from) || []) {
    if (edge.relation === '当前绑定') bindings.add(edge.to);
    seen.add(edge.to);
  }
  return bindings;
}
