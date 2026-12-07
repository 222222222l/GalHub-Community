export default function createLightSlg(params) {
  const check = (valid, message) => {
    if (!valid) throw new Error(message);
  };
  const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  const label = value => typeof value === 'string' && value.trim() && value.length <= 100;
  const isId = value => typeof value === 'string' && /^[a-z][a-zA-Z0-9_-]{0,63}$/.test(value) &&
    !['constructor','prototype'].includes(value);
  function rows(value, min, max, name) {
    check(Array.isArray(value) && integer(value.length,min,max) &&
      value.every(row => row && typeof row === 'object' && !Array.isArray(row)), name+'的行数或格式无效。');
    return value;
  }
  function index(value, min, max, name) {
    const table = rows(value,min,max,name);
    check(table.every(row => isId(row.id) && label(row.name)) &&
      new Set(table.map(row => row.id)).size === table.length,name+'需要有效且互不重复的 ID 和名称。');
    return new Map(table.map(row => [row.id, row]));
  }

  check(label(params?.title) && integer(params.rounds,1,24),'请填写玩法标题，并将回合数设为 1 至 24。');
  const {title,rounds} = params;
  const resources = index(params.resources,1,8,'资源');
  for (const r of resources.values()) {
    check(integer(r.limit,1,9999) && integer(r.initial,0,r.limit),'资源 '+r.id+' 的初始值必须在零与上限之间。');
  }
  const actions = index(params.actions,1,12,'行动');
  check(!actions.has('settle'),'行动 ID settle 保留给回合结算。');
  const results = index(params.results,1,12,'结果');
  const moves = [...actions.values()].map(row => ({...row,changes:new Map(),conditions:[]}));
  const moveById = new Map(moves.map(move => [move.id,move]));
  const routes = [...results.values()].map(row => ({...row,conditions:[]}));
  const routeById = new Map(routes.map(route => [route.id,route]));
  for (const row of rows(params.changes,0,32,'资源变动')) {
    const move = moveById.get(row.action), resource = resources.get(row.resource);
    check(move && resource,'资源变动引用了不存在的行动或资源。');
    check(!move.changes.has(resource.id) && integer(row.delta,-resource.limit,9999),
      '行动 '+move.id+' 对同一资源只能设置一条有效变动，消耗不得超过资源上限。');
    move.changes.set(resource.id,row.delta);
  }
  function conditions(value, kind, table, name) {
    for (const row of rows(value,0,32,name)) {
      const target = table.get(row[kind]), resource = resources.get(row.resource);
      check(target && resource,name+'引用了不存在的 ID。');
      check(['gte','lte','eq'].includes(row.operator) && integer(row.value,0,resource.limit),
        name+'的比较数值必须在零与资源上限之间。');
      target.conditions.push(row);
    }
  }
  conditions(params.actionConditions,'action',moveById,'行动条件');
  conditions(params.resultConditions,'result',routeById,'结果条件');
  check(routes.at(-1).conditions.length === 0 && routes.slice(0,-1).every(route => route.conditions.length > 0),
    '请为每个前置结果设置条件，并将最后一项留作无条件结果。');

  const change = value => value < 0 ? '−'+Math.abs(value) : '+'+value;
  const signs = {gte:'≥',lte:'≤',eq:'='};
  const describeConditions = conditions => conditions.map(c => resources.get(c.resource).name+' '+signs[c.operator]+' '+c.value).join('、');
  const describe = move => [...move.changes].map(([id,delta]) => resources.get(id).name+' '+change(delta)).join(' · ');
  function matches(values, conditions) {
    return conditions.every(({resource,operator,value}) => {
      const current = values[resource];
      if (operator === 'gte') return current >= value;
      if (operator === 'lte') return current <= value;
      return current === value;
    });
  }
  const available = (values, move) => matches(values,move.conditions) &&
    [...move.changes].every(([id,delta]) => values[id]+delta >= 0);
  const initialValues = Object.fromEntries([...resources.values()].map(r => [r.id,r.initial]));
  const initial = () => ({settled:0,values:{...initialValues},planned:null,last:null});

  function restore(state) {
    if (!state || !integer(state.settled,0,rounds)) return null;
    const {settled,values,planned,last} = state;
    if (!values || typeof values !== 'object' || Array.isArray(values) || Object.keys(values).length !== resources.size) return null;
    for (const resource of resources.values()) {
      const value = values[resource.id];
      if (!Object.hasOwn(values,resource.id) || !integer(value,0,resource.limit) ||
          (settled === 0 && value !== resource.initial)) return null;
    }
    if (settled === 0 ? last !== null : last === null ? moves.some(move => available(values,move)) : !moveById.has(last)) return null;
    if (planned !== null) {
      const move = moveById.get(planned);
      if (!move || settled === rounds || !available(values,move)) return null;
    }
    return {settled,values:{...values},planned,last};
  }

  function act(current, command) {
    const state = restore(current);
    if (!state || state.settled === rounds) return null;
    if (command !== 'settle') {
      const move = moveById.get(command);
      if (!move || state.planned === move.id || !available(state.values,move)) return null;
      return {state:{...state, planned:move.id}};
    }
    const move = moveById.get(state.planned);
    if (!move && moves.some(candidate => available(state.values,candidate))) return null;
    for (const [id,delta] of move?.changes || []) {
      state.values[id] = Math.min(resources.get(id).limit,state.values[id]+delta);
    }
    state.settled++;
    state.last = move?.id ?? null;
    state.planned = null;
    if (state.settled < rounds) return {state};
    return {state,outcome:routes.find(route => matches(state.values,route.conditions)).id};
  }

  function draw(root, state, submit) {
    const el = (tag, text) => {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const panel = el('section');
    panel.dataset.lightSlg = '';
    panel.dataset.gpCard = '';
    panel.setAttribute('aria-label',title);
    const style = el('style');
    style.textContent = `
      #published-choices:not(.has-gp-module):has(> [data-light-slg]){top:8%;left:5%;right:5%;max-width:650px;margin:auto;max-height:57%}
      [data-light-slg]{color-scheme:var(--gp-scheme,dark);display:grid;gap:10px;min-width:0;
        padding:clamp(13px,1.9vw,19px) clamp(15px,2.2vw,21px);
        border:1.5px solid var(--gp-border,rgba(216,182,123,.56));border-radius:var(--gp-custom-radius,var(--gp-radius,10px));
        background:rgba(var(--gp-bg-rgb,18,14,23),var(--gp-opacity,.94));color:var(--gp-ink,#f7f0e4);
        font:13.5px/1.42 var(--gp-font-body,system-ui,sans-serif);text-align:left}
      [data-light-slg] h2,[data-light-slg] p,[data-light-slg] dl,[data-light-slg] dd{margin:0}
      [data-light-slg] .slg-head{display:grid;gap:4px;padding-right:76px;border-bottom:1px solid var(--gp-border-soft,rgba(216,182,123,.24));padding-bottom:8px}
      [data-light-slg] .slg-top-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      [data-light-slg] .slg-kicker{font-size:10px;font-weight:800;letter-spacing:.16em;color:var(--gp-custom-accent,var(--gp-accent,#d8b67b))}
      [data-light-slg] .slg-round{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:var(--gp-muted,#d2c5b2)}
      [data-light-slg] .slg-pips{display:inline-flex;gap:3px}
      [data-light-slg] .slg-pips i{width:7px;height:7px;border-radius:50%;background:var(--gp-track,#120d18);border:1px solid var(--gp-border,rgba(216,182,123,.5))}
      [data-light-slg] .slg-pips i.done{background:var(--gp-custom-accent,var(--gp-accent,#d8b67b));border-color:var(--gp-custom-accent,var(--gp-accent,#d8b67b))}
      [data-light-slg] .slg-pips i.now{background:var(--gp-active-bg,#d8b67b);transform:scale(1.2)}
      [data-light-slg] h2{font-family:var(--gp-font-display,Georgia,serif);font-size:clamp(17px,2.2vw,21px);font-weight:800;letter-spacing:.03em}
      [data-light-slg] dl{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,112px),1fr))}
      [data-light-slg] dl>div{display:grid;gap:4px;padding:7px 10px;border-radius:var(--gp-btn-radius,6px);
        background:var(--gp-surface,rgba(31,24,41,.92));border:1px solid var(--gp-border-soft,rgba(216,182,123,.24))}
      [data-light-slg] .slg-stat-top{display:flex;align-items:baseline;justify-content:space-between;gap:6px}
      [data-light-slg] dt{font-size:12px;font-weight:600;color:var(--gp-muted,#d2c5b2)}
      [data-light-slg] dd{font-size:15.5px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.2;color:var(--gp-ink,#f7f0e4)}
      [data-light-slg] .slg-bar{height:5px;border-radius:999px;background:var(--gp-track,#120d18);overflow:hidden}
      [data-light-slg] .slg-bar i{display:block;height:100%;border-radius:999px;background:var(--gp-custom-accent,var(--gp-accent,#d8b67b));transition:width .25s ease}
      [data-light-slg] .slg-hint{font-size:12.5px;color:var(--gp-muted,#d2c5b2);padding-left:8px;border-left:2.5px solid var(--gp-custom-accent,var(--gp-accent,#d8b67b))}
      [data-light-slg] .slg-orders{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,142px),1fr))}
      :is(#published-choices,#module-trial) [data-light-slg] button,[data-light-slg] button{
        min-height:54px;display:grid;align-content:start;gap:5px;padding:9px 11px;
        border:1.5px solid var(--gp-btn-border,rgba(216,182,123,.4));border-radius:var(--gp-btn-radius,6px);
        background:var(--gp-btn-bg,#251d30);color:var(--gp-btn-ink,#f7f0e4);text-align:left;white-space:normal;
        font:inherit;letter-spacing:normal;filter:none;box-shadow:none;cursor:pointer;
        transition:background .15s,border-color .15s,transform .12s}
      :is(#published-choices,#module-trial) [data-light-slg] button:not(:disabled):hover,[data-light-slg] button:not(:disabled):hover{
        background:var(--gp-btn-hover-bg,#342944);color:var(--gp-btn-hover-ink,#fff);
        border-color:var(--gp-custom-accent,var(--gp-accent,#d8b67b));transform:translateY(-1px)}
      :is(#published-choices,#module-trial) [data-light-slg] :is(button[aria-pressed="true"],.slg-settle:not(:disabled)),
      [data-light-slg] :is(button[aria-pressed="true"],.slg-settle:not(:disabled)){
        background:var(--gp-active-bg,#d8b67b);color:var(--gp-active-ink,#1c140a);border-color:var(--gp-active-bg,#d8b67b)}
      :is(#published-choices,#module-trial) [data-light-slg] :is(button[aria-pressed="true"],.slg-settle:not(:disabled)):hover{
        background:var(--gp-active-hover-bg,#e8cc98);color:var(--gp-active-ink,#1c140a)}
      :is(#published-choices,#module-trial) [data-light-slg] button:disabled,[data-light-slg] button:disabled{
        opacity:1;background:var(--gp-disabled-bg,#1b1523);color:var(--gp-disabled-ink,#b0a392);
        border-color:var(--gp-disabled-border,rgba(216,182,123,.2));cursor:not-allowed}
      :is(#published-choices,#module-trial) [data-light-slg] button:focus-visible{outline:3px solid var(--gp-ring,#ffe49e);outline-offset:2px}
      [data-light-slg] button strong{font-size:13.5px;line-height:1.3}
      [data-light-slg] .slg-chips{display:flex;flex-wrap:wrap;gap:4px}
      [data-light-slg] .slg-chips span{font-size:11px;font-weight:700;padding:1.5px 6px;border-radius:999px;
        border:1px solid currentColor;opacity:.9;font-variant-numeric:tabular-nums}
      [data-light-slg] .slg-cond{font-size:11px;opacity:.85}
      [data-light-slg] .slg-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
        border-top:1px solid var(--gp-border-soft,rgba(216,182,123,.2));padding-top:8px}
      :is(#published-choices,#module-trial) [data-light-slg] .slg-settle{
        min-height:38px;padding:7px 18px;align-content:center;text-align:center;font-weight:800;letter-spacing:.04em}
      [data-light-slg] .slg-results{font-size:12px;color:var(--gp-muted,#d2c5b2)}
      [data-light-slg] .slg-results summary{cursor:pointer;font-weight:600;user-select:none}
      [data-light-slg] .slg-results ul{padding-left:1.3em;margin:5px 0 0;display:grid;gap:2px}
      @media(max-width:550px){[data-light-slg] .slg-orders{grid-template-columns:1fr}}
    `;
    const head = el('div');
    head.className = 'slg-head';
    const meta = el('div');
    meta.className = 'slg-top-meta';
    const kicker = el('span', '✦ SCHEDULE · 排班调度');
    kicker.className = 'slg-kicker';
    const progress = el('p');
    progress.className = 'slg-round';
    if (rounds <= 10) {
      const pips = el('span');
      pips.className = 'slg-pips';
      pips.setAttribute('aria-hidden', 'true');
      for (let r = 0; r < rounds; r++) {
        const dot = el('i');
        if (r < state.settled) dot.className = 'done';
        else if (r === state.settled) dot.className = 'now';
        pips.append(dot);
      }
      progress.append(pips);
    }
    progress.append(document.createTextNode('第 ' + (state.settled + 1) + ' / ' + rounds + ' 回合'));
    meta.append(kicker, progress);
    head.append(meta, el('h2', title));

    const totals = el('dl');
    for (const {id,name,limit} of resources.values()) {
      const cell = el('div');
      const top = el('div');
      top.className = 'slg-stat-top';
      const value = el('dd', state.values[id] + ' / ' + limit);
      value.dataset.resource = id;
      top.append(el('dt', name), value);
      const bar = el('div'), fill = el('i');
      bar.className = 'slg-bar';
      bar.setAttribute('aria-hidden', 'true');
      fill.style.width = Math.min(100, Math.round(state.values[id] * 100 / Math.max(1, limit))) + '%';
      bar.append(fill);
      cell.append(top, bar);
      totals.append(cell);
    }
    const planned = moveById.get(state.planned), last = moveById.get(state.last);
    const hasAvailable = moves.some(move => available(state.values,move));
    const instructions = planned ? '已安排「'+planned.name+'」，点击右侧结算本轮。' :
      hasAvailable ? '选择一项行动卡，再结算本轮。' : '本轮没有可用行动，可以跳过。';
    const feedback = el('p',(last?'上一轮执行了「'+last.name+'」。':state.settled?'上一轮已跳过。':'')+instructions);
    feedback.setAttribute('role','status');
    feedback.className = 'slg-hint';
    const orders = el('div');
    orders.className = 'slg-orders';
    function send(command, nextFocus) {
      const hadFocus = panel.contains(document.activeElement);
      submit(command);
      if (hadFocus) queueMicrotask(() => {
        const selector = nextFocus ? '[data-slg-action="'+nextFocus+'"]:enabled' : '[data-slg-action]:enabled';
        root.querySelector(selector)?.focus();
      });
    }
    for (const move of moves) {
      const button = el('button');
      button.type = 'button';
      button.dataset.slgAction = move.id;
      button.setAttribute('aria-pressed', String(planned === move));
      button.disabled = !available(state.values,move);
      button.append(el('strong', (planned === move ? '✦ ' : '') + move.name));
      if (move.changes.size) {
        const chips = el('div');
        chips.className = 'slg-chips';
        for (const [id, delta] of move.changes) {
          chips.append(el('span', resources.get(id).name + ' ' + change(delta)));
        }
        button.append(chips);
      }
      if (move.conditions.length) {
        const cond = el('span', '条件：' + describeConditions(move.conditions));
        cond.className = 'slg-cond';
        button.append(cond);
      }
      button.addEventListener('click',() => {
        if (planned !== move) send(move.id,move.id);
      });
      orders.append(button);
    }
    const settle = el('button',hasAvailable?'结算本轮 ▸':'跳过本轮 ▸');
    settle.type = 'button';
    settle.className = 'slg-settle';
    settle.dataset.slgAction = 'settle';
    settle.disabled = hasAvailable && !planned;
    settle.addEventListener('click',() => send('settle'));
    const outcomeList = el('details');
    outcomeList.className = 'slg-results';
    const list = el('ul');
    for (const route of routes) {
      const condition = describeConditions(route.conditions);
      list.append(el('li',route.name+' · '+(condition || '其他条件均未满足')));
    }
    outcomeList.append(el('summary','查看结局条件'),list);
    const foot = el('div');
    foot.className = 'slg-foot';
    foot.append(outcomeList, settle);
    panel.append(style, head, totals, feedback, orders, foot);
    root.append(panel);
  }

  return {initial,restore,act,draw};
}
