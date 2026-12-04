const states = new Map();
export function capturePanelFolds(root){
  for(const node of root.querySelectorAll('details[data-fold]'))if(node.dataset.fold)states.set(node.dataset.fold,node.open);
}
export function foldSection(root, nodes, key, title, open = false) {
  if (!nodes.length) return;
  const details = document.createElement('details');
  details.className = 'panel-fold';
  details.dataset.fold = key;
  const summary = document.createElement('summary');
  summary.textContent = title;
  const body = document.createElement('div');
  body.className = 'panel-fold-body';
  nodes[0].before(details);
  body.append(...nodes);
  details.append(summary, body);
  details.open = states.get(key) ?? open;
  details.addEventListener('toggle', () => { if (details.isConnected) states.set(key, details.open); });
  return details;
}
export function foldRecent(root, selector, key, title) {
  const items = [...root.querySelectorAll(selector)];
  foldSection(root, items.slice(3), key, `${title}（${Math.max(0, items.length - 3)}）`);
}
export function foldAssetSettings(root) {
  const headings = [...root.children].filter(e => e.tagName === 'H3');
  for (const [index, heading] of headings.entries()) {
    const nodes = [];
    let next = heading.nextElementSibling;
    while (next && next.tagName !== 'H3' && !next.matches('.divider, #stage-save, #stage-revert')) {
      nodes.push(next); next = next.nextElementSibling;
    }
    const fold = foldSection(root, nodes, `assets-${index}`, heading.textContent);
    if (fold) heading.remove();
  }
  const snap = root.querySelector('.snap-controls');
  const first = root.querySelector('.panel-fold-body');
  if (snap && first) first.prepend(snap);
}
