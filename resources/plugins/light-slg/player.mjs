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
    panel.setAttribute('aria-label',title);
    const style = el('style');
    style.textContent = `
      #published-choices:has(> [data-light-slg]){top:8%;left:5%;right:5%;max-width:680px;margin:auto;max-height:60%}
      [data-light-slg]{color-scheme:dark;display:grid;gap:10px;min-width:0;padding:clamp(12px,2vw,20px);
        border:1px solid #678e95;border-radius:10px;background:#14272e;color:#eef6f5;font:14px/1.45 system-ui;text-align:left}
      [data-light-slg] h2,[data-light-slg] p,[data-light-slg] dl,[data-light-slg] dd{margin:0}
      [data-light-slg] h2{font-size:clamp(17px,3vw,23px);font-weight:700}
      [data-light-slg] dl,[data-light-slg] .slg-orders{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr))}
      [data-light-slg] dl>div{padding:6px 10px;border-radius:6px;background:#223b43}
      [data-light-slg] dt,[data-light-slg] .slg-hint{color:#c4dbdc}
      [data-light-slg] dd{font-size:18px;font-weight:700;line-height:1.25}
      :is(#published-choices,#module-trial) [data-light-slg] button{min-height:44px;display:grid;align-content:center;gap:2px;padding:6px 9px;
        border:1px solid #7da1a6;border-radius:6px;background:#29434a;color:#eef6f5;text-align:left;white-space:normal;
        font:inherit;letter-spacing:normal;filter:none;box-shadow:none;transition:none}
      :is(#published-choices,#module-trial) [data-light-slg] button:not(:disabled):hover{background:#34545c}
      :is(#published-choices,#module-trial) [data-light-slg] :is(button[aria-pressed="true"],.slg-settle:not(:disabled)){
        background:#b5e6db;color:#12312d;border-color:#b5e6db}
      :is(#published-choices,#module-trial) [data-light-slg] :is(button[aria-pressed="true"],.slg-settle:not(:disabled)):hover{
        background:#d0f1e9;color:#12312d}
      :is(#published-choices,#module-trial) [data-light-slg] button:disabled{opacity:1;background:#25343a;color:#c2cdd0;border-color:#65767a;cursor:not-allowed}
      :is(#published-choices,#module-trial) [data-light-slg] button:focus-visible{outline:3px solid #ffda81;outline-offset:2px}
      :is(#published-choices,#module-trial) [data-light-slg] .slg-settle{justify-self:end;text-align:center;font-weight:700}
      [data-light-slg] button span{font-size:12px}
      [data-light-slg] .slg-results ul{padding-left:1.5em;margin:6px 0 0}
      @media(max-width:550px){[data-light-slg] .slg-orders{grid-template-columns:1fr}}
    `;
    const heading = el('h2',title);
    const progress = el('p','第 '+(state.settled+1)+' / '+rounds+' 回合');
    const totals = el('dl');
    for (const {id,name,limit} of resources.values()) {
      const cell = el('div');
      const value = el('dd',state.values[id]+' / '+limit);
      value.dataset.resource = id;
      cell.append(el('dt',name),value);
      totals.append(cell);
    }
    const planned = moveById.get(state.planned), last = moveById.get(state.last);
    const hasAvailable = moves.some(move => available(state.values,move));
    const instructions = planned ? '已选择「'+planned.name+'」。' :
      hasAvailable ? '选择一项行动，再结算本轮。' : '本轮没有可用行动，可以跳过。';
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
      button.append(el('strong',move.name));
      const effects = describe(move);
      if (effects) button.append(el('span',effects));
      if (move.conditions.length) button.append(el('span','条件 '+describeConditions(move.conditions)));
      button.addEventListener('click',() => {
        if (planned !== move) send(move.id,move.id);
      });
      orders.append(button);
    }
    const settle = el('button',hasAvailable?'结算本轮':'跳过本轮');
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
    outcomeList.append(el('summary','查看结果条件'),list);
    panel.append(style,heading,progress,totals,feedback,orders,settle,outcomeList);
    root.append(panel);
  }

  return {initial,restore,act,draw};
}
