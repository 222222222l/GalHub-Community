export default function createLightSlg(params) {
  const moves = [
    {id:'repair', name:'加固北堤', delta:-params.repairCost, resource:'levee', gain:params.repairGain, label:'堤防'},
    {id:'light', name:'点亮信号灯', delta:-params.lightCost, resource:'beacon', gain:params.lightGain, label:'信号'},
    {id:'gather', name:'取回仓库物资', delta:params.gatherGain},
  ];
  const change = value => value < 0 ? '−'+Math.abs(value) : '+'+value;
  const describe = move => '补给 '+change(move.delta)+(move.resource?' · '+move.label+' +'+move.gain:'');
  const findMove = id => moves.find(move => move.id === id);
  const canAfford = (state, move) => state.supplies + move.delta >= 0;
  const initial = () => ({settled:0, supplies:params.supplies, levee:params.levee, beacon:params.beacon, planned:null, last:null});

  function restore(state) {
    if (!state || !Number.isInteger(state.settled) || state.settled < 0 || state.settled > params.watches) return null;
    const {settled, supplies, levee, beacon, planned, last} = state;
    const bounded = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
    if (!bounded(supplies, Math.max(0, params.supplies-settled*Math.max(params.repairCost,params.lightCost)), params.supplies+settled*params.gatherGain) ||
        !bounded(levee, params.levee, params.levee+settled*params.repairGain) ||
        !bounded(beacon, params.beacon, params.beacon+settled*params.lightGain)) return null;
    if (settled === 0 ? last !== null : !findMove(last)) return null;
    if (planned !== null) {
      const move = findMove(planned);
      if (!move || settled === params.watches || !canAfford(state, move)) return null;
    }
    return {settled, supplies, levee, beacon, planned, last};
  }

  function act(current, command) {
    const state = restore(current);
    if (!state || state.settled === params.watches) return null;
    if (command !== 'settle') {
      const move = findMove(command);
      if (!move || state.planned === move.id || !canAfford(state, move)) return null;
      return {state:{...state, planned:move.id}};
    }
    const move = findMove(state.planned);
    if (!move) return null;
    state.supplies += move.delta;
    if (move.resource) state[move.resource] += move.gain;
    state.settled++;
    state.last = move.id;
    state.planned = null;
    if (state.settled < params.watches) return {state};
    const outcome = state.levee < params.leveeGoal ? 'retreat' : state.beacon < params.beaconGoal ? 'shelter' : 'open';
    return {state,outcome};
  }

  function draw(root, state, submit) {
    const el = (tag, text) => {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const panel = el('section');
    panel.dataset.lightSlg = '';
    panel.setAttribute('aria-label','潮汐前哨调度');
    const style = el('style');
    style.textContent = `
      #published-choices:has(> [data-light-slg]){top:8%;left:5%;right:5%;max-width:680px;margin:auto;max-height:60%}
      [data-light-slg]{color-scheme:dark;display:grid;gap:10px;min-width:0;padding:clamp(12px,2vw,20px);
        border:1px solid #678e95;border-radius:10px;background:#14272e;color:#eef6f5;font:14px/1.45 system-ui;text-align:left}
      [data-light-slg] h2,[data-light-slg] p,[data-light-slg] dl,[data-light-slg] dd{margin:0}
      [data-light-slg] h2{font-size:clamp(17px,3vw,23px);font-weight:700}
      [data-light-slg] dl,[data-light-slg] .slg-orders{display:grid;gap:8px;grid-template-columns:repeat(3,minmax(0,1fr))}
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
      @media(max-width:550px){[data-light-slg] .slg-orders{grid-template-columns:1fr}}
    `;
    const heading = el('h2','第 '+(state.settled+1)+' / '+params.watches+' 班');
    const resources = el('dl');
    for (const [id, label, goal] of [['supplies','补给'],['levee','堤防',params.leveeGoal],['beacon','信号',params.beaconGoal]]) {
      const cell = el('div');
      const value = el('dd',String(state[id])+(goal === undefined ? '' : ' / '+goal));
      value.dataset.resource = id;
      cell.append(el('dt',label),value);
      resources.append(cell);
    }
    const planned = findMove(state.planned), last = findMove(state.last);
    const feedback = el('p',(last?'上一班：'+last.name+'（'+describe(last)+'）。':'')+
      (planned?'已调度：'+planned.name+'。':'选择一项行动，再交班。'));
    feedback.setAttribute('role','status');
    feedback.className = 'slg-hint';
    const orders = el('div');
    orders.className = 'slg-orders';
    function send(command, nextFocus) {
      const hadFocus = panel.contains(document.activeElement);
      submit(command);
      if (hadFocus) queueMicrotask(() => root.querySelector('[data-slg-action="'+nextFocus+'"]')?.focus());
    }
    for (const move of moves) {
      const button = el('button');
      button.type = 'button';
      button.dataset.slgAction = move.id;
      button.setAttribute('aria-pressed', String(planned === move));
      button.disabled = !canAfford(state, move);
      button.append(el('strong',move.name),el('span',describe(move)+(button.disabled?' · 不足':'')));
      button.addEventListener('click',() => {
        if (planned !== move) send(move.id,move.id);
      });
      orders.append(button);
    }
    const settle = el('button','结算本班');
    settle.type = 'button';
    settle.className = 'slg-settle';
    settle.dataset.slgAction = 'settle';
    settle.disabled = !planned;
    settle.addEventListener('click',() => send('settle','gather'));
    panel.append(style,heading,resources,feedback,orders,settle);
    root.append(panel);
  }

  return {initial,restore,act,draw};
}
