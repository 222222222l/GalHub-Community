export default function createProgress(params) {
  const actions = new Map(params.actions.map((action,index) => ['action'+index,action]));
  const initial = () => ({value:0});
  function restore(snapshot) {
    const value = snapshot?.value;
    return Number.isSafeInteger(value) && value >= 0 && value <= params.target ? {value} : null;
  }
  function act(snapshot, id) {
    const current = restore(snapshot);
    const action = actions.get(id);
    if (!current || current.value === params.target || !action) return null;
    const value = Math.min(params.target, current.value + action.amount);
    return {state:{value}, outcome:value === params.target ? 'ready' : undefined};
  }
  function draw(root, state, submit) {
    const el = (tag, text) => {
      const element = document.createElement(tag);
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const panel = el('section');
    panel.dataset.progressActions = '';
    panel.setAttribute('aria-label',params.title);
    const css = el('style');
    css.textContent = [
      '#published-choices:has([data-progress-actions]){left:8%;right:8%;max-width:540px;margin:auto}',
      '[data-progress-actions]{display:grid;gap:10px;padding:15px;background:#202c3e;color:#fff;border:1px solid #72839b;border-radius:10px;text-align:left;font:14px/1.45 system-ui;overflow-wrap:anywhere}',
      '[data-progress-actions] strong{font-size:18px}',
      '[data-progress-actions] progress{width:100%;accent-color:#a7c6ff}',
      '[data-progress-actions] .progress-buttons{display:flex;gap:6px;flex-wrap:wrap}',
      '[data-progress-actions] button{min-height:34px;padding:4px 10px;background:#d1e2ff;color:#162335;border:0;border-radius:5px;cursor:pointer}'
    ].join('\n');
    const status = el('div',params.meter+' · '+state.value+' / '+params.target);
    status.setAttribute('role','status');
    const meter = el('progress');
    meter.setAttribute('aria-label',params.meter);
    meter.max = params.target;
    meter.value = state.value;
    const controls = el('div');
    controls.className = 'progress-buttons';
    for (const [id,action] of actions) {
      const button = el('button',action.name);
      button.title = params.meter+' +'+action.amount;
      button.type = 'button';
      button.onclick = () => submit(id);
      controls.append(button);
    }
    panel.append(css,el('strong',params.title),status,meter,controls);
    root.append(panel);
  }
  return {initial,restore,act,draw};
}
