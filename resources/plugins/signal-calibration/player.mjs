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
    panel.dataset.gpCard = '';
    panel.setAttribute('aria-label',params.title);
    const pct = params.target > 0 ? Math.min(100, Math.round(state.value * 100 / params.target)) : 0;
    const css = el('style');
    css.textContent = [
      '#published-choices:not(.has-gp-module):has([data-progress-actions]){left:6%;right:6%;max-width:520px;margin:auto}',
      '[data-progress-actions]{display:grid;gap:12px;text-align:left;overflow-wrap:anywhere;font-size:14px;line-height:1.45;' +
        'background:rgba(var(--gp-bg-rgb,18,14,23),var(--gp-opacity,.94));color:var(--gp-ink,#f7f0e4);' +
        'border:1.5px solid var(--gp-border,rgba(216,182,123,.56));border-radius:var(--gp-custom-radius,var(--gp-radius,3px));' +
        'padding:clamp(15px,2vw,22px)}',
      '[data-progress-actions] .sync-head{display:grid;gap:4px;padding-right:76px;border-bottom:1px solid var(--gp-border-soft,rgba(216,182,123,.24));padding-bottom:9px}',
      '[data-progress-actions] .sync-kicker{font-size:10.5px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--gp-custom-accent,var(--gp-accent,#d8b67b))}',
      '[data-progress-actions] strong.sync-title{font-family:var(--gp-font-display,Georgia,serif);font-size:clamp(17px,2.2vw,21px);font-weight:700;letter-spacing:.05em;color:var(--gp-ink,#f7f0e4)}',
      '[data-progress-actions] .sync-meter-row{display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-size:13px;color:var(--gp-muted,#d2c5b2)}',
      '[data-progress-actions] .sync-meter-row b{font-variant-numeric:tabular-nums;font-size:16px;font-weight:700;color:var(--gp-ink,#f7f0e4)}',
      '[data-progress-actions] .sync-gauge{position:relative;height:10px;background:var(--gp-track,#120d18);border:1px solid var(--gp-border-soft,rgba(216,182,123,.28));border-radius:999px;overflow:hidden}',
      '[data-progress-actions] .sync-fill{height:100%;background:var(--gp-custom-accent,var(--gp-accent,#d8b67b));border-radius:999px;transition:width .28s cubic-bezier(.22,1,.36,1);box-shadow:0 0 12px var(--gp-accent-soft,rgba(216,182,123,.45))}',
      '[data-progress-actions] .sync-ticks{position:absolute;inset:0;display:flex;justify-content:space-between;pointer-events:none;padding:0 1px}',
      '[data-progress-actions] .sync-ticks i{width:1px;height:100%;background:rgba(var(--gp-bg-rgb,18,14,23),.55)}',
      '[data-progress-actions] progress.sync-sr{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}',
      '[data-progress-actions] .progress-buttons{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:8px;margin-top:2px}',
      ':is(#published-choices,#module-trial) [data-progress-actions] button,[data-progress-actions] button{' +
        'display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:42px;padding:8px 12px;' +
        'background:var(--gp-btn-bg,#251d30);color:var(--gp-btn-ink,#f7f0e4);' +
        'border:1px solid var(--gp-btn-border,rgba(216,182,123,.4));border-radius:var(--gp-btn-radius,3px);' +
        'font:600 13.5px/1.35 var(--gp-font-body,system-ui,sans-serif);text-align:left;cursor:pointer;white-space:normal;' +
        'box-shadow:none;filter:none;transition:background .16s,border-color .16s,transform .14s}',
      ':is(#published-choices,#module-trial) [data-progress-actions] button:hover:not(:disabled),[data-progress-actions] button:hover:not(:disabled){' +
        'background:var(--gp-btn-hover-bg,#342944);color:var(--gp-btn-hover-ink,#fffaf0);border-color:var(--gp-custom-accent,var(--gp-accent,#d8b67b));transform:translateY(-1px)}',
      ':is(#published-choices,#module-trial) [data-progress-actions] button:focus-visible,[data-progress-actions] button:focus-visible{outline:3px solid var(--gp-ring,#ffe49e);outline-offset:2px}',
      '[data-progress-actions] button .sync-delta{flex:none;padding:2px 7px;border-radius:999px;font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;' +
        'background:var(--gp-active-bg,#d8b67b);color:var(--gp-active-ink,#1c140a)}'
    ].join('\n');
    const head = el('div');
    head.className = 'sync-head';
    const kicker = el('span', '✦ RESONANCE · 互动校准');
    kicker.className = 'sync-kicker';
    const titleEl = el('strong', params.title);
    titleEl.className = 'sync-title';
    head.append(kicker, titleEl);
    const status = el('div');
    status.className = 'sync-meter-row';
    status.setAttribute('role','status');
    const meterName = el('span', params.meter);
    const meterNum = el('b', state.value + ' / ' + params.target);
    status.append(meterName, meterNum);
    const gauge = el('div');
    gauge.className = 'sync-gauge';
    const fill = el('div');
    fill.className = 'sync-fill';
    fill.style.width = pct + '%';
    gauge.append(fill);
    if (params.target > 1 && params.target <= 12) {
      const ticks = el('div');
      ticks.className = 'sync-ticks';
      for (let t = 0; t <= params.target; t++) ticks.append(el('i'));
      gauge.append(ticks);
    }
    const meter = el('progress');
    meter.className = 'sync-sr';
    meter.setAttribute('aria-label',params.meter);
    meter.max = params.target;
    meter.value = state.value;
    const controls = el('div');
    controls.className = 'progress-buttons';
    for (const [id,action] of actions) {
      const button = el('button');
      const cleanName = action.name.replace(/\s*[（(]\s*\+\d+\s*[）)]\s*$/, '');
      button.append(el('span', cleanName || action.name));
      const badge = el('span', '+' + action.amount);
      badge.className = 'sync-delta';
      button.append(badge);
      button.title = params.meter + ' +' + action.amount;
      button.type = 'button';
      button.onclick = () => submit(id);
      controls.append(button);
    }
    panel.append(css, head, status, gauge, meter, controls);
    root.append(panel);
  }
  return {initial,restore,act,draw};
}
