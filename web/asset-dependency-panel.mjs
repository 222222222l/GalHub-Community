import {uiText,uiMarkup} from './ui-text.mjs';
import {assetDependencies, downstreamBindings} from './asset-dependencies.mjs';

export function openAssetDependencies({context, api, openModal, visibleKind}) {
  const projectId = context().project.id;
  openModal(uiText('素材依赖与故障影响'), uiMarkup('<section id="asset-dependencies"><p role="status"></p><button type="button" data-refresh>刷新记录</button><div data-report></div></section>'));
  const root = document.getElementById('asset-dependencies'), status = root.querySelector('[role=status]');
  const report = root.querySelector('[data-report]'), refresh = root.querySelector('[data-refresh]');
  function element(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function show(graph, previous) {
    const nodes = new Map(graph.nodes.map(n => [n.id,n]));
    report.replaceChildren();
    if (!nodes.size) { report.append(element('p',uiText('此工程尚无素材依赖记录。'))); return; }
    const label = element('label',uiText('查看素材、节点或目标')), select = document.createElement('select');
    const detail = document.createElement('section'), problems = document.createElement('details');
    label.append(select);
    report.append(label, problems, detail);
    const name = n => uiText(n.type) + ' · ' + n.label;
    const groups = new Map();
    for (const n of nodes.values()) {
      if (!groups.has(n.type)) {
        const group = document.createElement('optgroup');
        group.label = uiText(n.type); select.append(group); groups.set(n.type,group);
      }
      groups.get(n.type).append(new Option(n.label + ' · ' + n.id.slice(-8), n.id));
    }
    function jump(n) {
      const b = element('button', name(n));
      b.type = 'button'; b.onclick = () => { select.value = n.id; inspect(); };
      return b;
    }
    const issues = graph.nodes.filter(n => n.issues.length);
    problems.append(element('summary', uiText('需要核对的记录（') + issues.length + '）'));
    for (const n of issues) {
      const row = element('p',''); row.append(jump(n), ' ' + n.issues.map(s=>uiText(s)).join(' · ')); problems.append(row);
    }
    problems.open = issues.length > 0;
    function inspect() {
      const n = nodes.get(select.value);
      detail.replaceChildren(element('h3',name(n)),element('code',n.id),...n.issues.map(i => element('p',i)));
      for (const [key, other, title] of [['to','from','上游来源'],['from','to','直接下游']]) {
        const list = document.createElement('ul');
        for (const edge of graph.edges.filter(e => e[key] === n.id)) {
          const row = element('li', uiText(edge.relation) + ' · ');
          row.append(jump(nodes.get(edge[other]))); list.append(row);
        }
        if (list.childElementCount) detail.append(element('h4',uiText(title)),list);
      }
      const targets = downstreamBindings(graph,n.id);
      if (targets.size) {
        const list = document.createElement('ul');
        for (const id of targets) { const row = element('li',''); row.append(jump(nodes.get(id))); list.append(row); }
        detail.append(element('h4',uiText('沿素材来源可追溯的当前绑定')),list);
      }
    }
    select.onchange = inspect;
    select.value = nodes.has(previous) ? previous : (issues[0] || graph.nodes[0]).id;
    inspect();
  }
  async function load() {
    const previous = report.querySelector('select')?.value;
    refresh.disabled = true; report.replaceChildren(); status.textContent = uiText('正在读取依赖记录…');
    try {
      const [project, jobs, catalog] = await Promise.all([
        api('/projects/' + projectId), api('/jobs?projectId=' + projectId), api('/plugins')
      ]);
      if (!root.isConnected || context().project?.id !== projectId) return;
      const graph = assetDependencies(project, jobs, catalog.plugins, visibleKind);
      show(graph, previous);
      status.textContent = project.title + uiText(' · 修订 ') + graph.revision + ' · ' + graph.edges.length + uiText(' 条关系');
    } catch (error) { status.textContent = uiText('读取失败：') + error.message; }
    finally { refresh.disabled = false; }
  }
  refresh.onclick = load;
  return load();
}
