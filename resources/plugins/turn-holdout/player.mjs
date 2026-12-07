export default function createBattle(params) {
  const allies = params.allies.map((unit, index) => ({...unit, id:'ally'+index}));
  const foes = params.foes.map((unit, index) => ({...unit, id:'foe'+index}));
  const moves = params.moves.map((move, index) => ({...move, id:'move'+index}));
  const units = [...allies, ...foes];
  const initial = () => ({
    round:1, stock:params.stock, guard:{},
    hp:Object.fromEntries(units.map(u => [u.id, u.hp])),
    ap:Object.fromEntries(allies.map(u => [u.id, u.ap])),
    log:'选择单位、行动和目标。'
  });
  const bounded = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  function restore(s) {
    if (!bounded(s?.round,1,params.rounds) || !bounded(s.stock,0,params.stock) ||
      !units.every(u => bounded(s.hp?.[u.id],0,u.hp)) ||
      !allies.every(u => bounded(s.ap?.[u.id],0,u.ap) && (s.hp[u.id] || !s.ap[u.id])) ||
      !s.guard || typeof s.guard !== 'object' || Array.isArray(s.guard) ||
      !Object.entries(s.guard).every(([id, value]) => units.some(u => u.id === id) && bounded(value,1,999))) return null;
    return {
      round:s.round, stock:s.stock, guard:{...s.guard},
      hp:Object.fromEntries(units.map(u => [u.id, s.hp[u.id]])),
      ap:Object.fromEntries(allies.map(u => [u.id, s.ap[u.id]])),
      log:String(s.log ?? '').slice(0,4000)
    };
  }

  const living = (team, state) => team.filter(u => state.hp[u.id] > 0);
  function targets(state, actor, move) {
    if (!actor || state.hp[actor.id] <= 0 || state.ap[actor.id] < move.cost || state.stock < move.stock) return [];
    const team = move.target === 'foe' ? foes : move.target === 'self' ? [actor] : allies;
    const candidates = living(team, state);
    if (move.effect === 'guard') return candidates.filter(u => (state.guard[u.id] ?? 0) < move.amount);
    if (move.effect === 'restore') return candidates.filter(u => state.hp[u.id] < u.hp);
    return candidates;
  }
  function damage(state, target, amount) {
    const applied = Math.max(0, amount - (state.guard[target.id] ?? 0));
    state.hp[target.id] = Math.max(0, state.hp[target.id] - applied);
    if (!state.hp[target.id] && Object.hasOwn(state.ap, target.id)) state.ap[target.id] = 0;
  }
  function outcome(state) {
    if (!living(allies,state).length) return 'defeat';
    if (!living(foes,state).length) return 'victory';
  }
  function advance(state) {
    const messages = [];
    for (const [index, foe] of living(foes,state).entries()) {
      const team = living(allies,state);
      if (!team.length) break;
      if (foe.damage === 0) continue;
      let target = team[0];
      if (params.policy === 'weak') target = team.reduce((a,b) => state.hp[a.id] <= state.hp[b.id] ? a : b);
      if (params.policy === 'rotate') target = team[(state.round - 1 + index) % team.length];
      const before = state.hp[target.id];
      damage(state, target, foe.damage);
      messages.push(foe.name+' · '+params.foeMove+' → '+target.name+' −'+(before-state.hp[target.id]));
    }
    state.log = messages.length ? messages.join('，')+'。' : '本回合没有对方行动。';
    const resolved = outcome(state);
    if (resolved) return resolved;
    if (state.round === params.rounds) return 'held';
    state.round++;
    state.guard = {};
    for (const ally of allies) state.ap[ally.id] = state.hp[ally.id] ? ally.ap : 0;
  }
  function act(previous, command) {
    const state = restore(previous);
    if (!state || outcome(state)) return null;
    if (command === 'end') return {state, outcome:advance(state)};
    if (!command || typeof command !== 'object') return null;
    const actor = allies.find(u => u.id === command.actor);
    const move = moves.find(m => m.id === command.move);
    const target = move && targets(state,actor,move).find(u => u.id === command.target);
    if (!target) return null;
    state.ap[actor.id] -= move.cost;
    state.stock -= move.stock;
    if (move.effect === 'damage') damage(state, target, move.amount);
    if (move.effect === 'guard') state.guard[target.id] = move.amount;
    if (move.effect === 'restore') state.hp[target.id] = Math.min(target.hp, state.hp[target.id] + move.amount);
    const effect = move.effect === 'guard' ? '本回合减伤 '+move.amount : '生命 '+previous.hp[target.id]+' → '+state.hp[target.id];
    state.log = actor.name+' · '+move.name+' → '+target.name+'（'+effect+'）。';
    return {state, outcome:outcome(state)};
  }

  function draw(root, state, submit) {
    const el = (tag, text) => {
      const element = document.createElement(tag);
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const panel = el('section');
    panel.dataset.encounter = 'battle';
    panel.dataset.gpCard = '';
    panel.setAttribute('aria-label',params.title);
    const css = el('style');
    css.textContent = [
      '#published-choices:not(.has-gp-module):has([data-encounter="battle"]){top:8%;left:4%;right:4%;max-width:700px;margin:auto;max-height:57%}',
      '[data-encounter="battle"]{background:rgba(var(--gp-bg-rgb,11,18,33),var(--gp-opacity,.94));color:var(--gp-ink,#edf5ff);' +
        'border:1.5px solid var(--gp-border,rgba(104,200,255,.48));border-radius:var(--gp-custom-radius,var(--gp-radius,5px));' +
        'padding:clamp(12px,1.8vw,18px) clamp(14px,2vw,20px);display:grid;gap:10px;' +
        'font:13px/1.4 var(--gp-font-body,system-ui,sans-serif);text-align:left;color-scheme:var(--gp-scheme,dark);overflow-wrap:anywhere}',
      '[data-encounter="battle"] .summary{display:grid;gap:3px;padding-right:76px;border-bottom:1px solid var(--gp-border-soft,rgba(104,200,255,.22));padding-bottom:8px}',
      '[data-encounter="battle"] .summary-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--gp-muted,#b7cbe4)}',
      '[data-encounter="battle"] .summary-kicker{font-size:10px;font-weight:800;letter-spacing:.18em;color:var(--gp-custom-accent,var(--gp-accent,#68c8ff))}',
      '[data-encounter="battle"] .stock-pill{padding:1px 8px;border-radius:999px;background:var(--gp-accent-soft,rgba(104,200,255,.15));border:1px solid var(--gp-border-soft,rgba(104,200,255,.3));color:var(--gp-ink,#edf5ff);font-weight:700;font-variant-numeric:tabular-nums}',
      '[data-encounter="battle"] .summary strong{font-family:var(--gp-font-display,system-ui,sans-serif);font-size:clamp(16px,2.1vw,20px);font-weight:800;letter-spacing:.04em}',
      '[data-encounter="battle"] .teams{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
      '[data-encounter="battle"] [data-roster]{background:var(--gp-surface,rgba(19,31,56,.92));border:1px solid var(--gp-border-soft,rgba(104,200,255,.22));border-top:2.5px solid var(--gp-ally,#56d6b3);border-radius:var(--gp-btn-radius,4px);padding:8px 10px;min-width:0;max-height:165px;overflow:auto;display:grid;gap:6px;align-content:start}',
      '[data-encounter="battle"] [data-roster="foe"]{border-top-color:var(--gp-foe,#ff7f8f)}',
      '[data-encounter="battle"] [data-roster] b.side-label{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--gp-ally-ink,#89ecd0)}',
      '[data-encounter="battle"] [data-roster="foe"] b.side-label{color:var(--gp-foe-ink,#ffb5bf)}',
      '[data-encounter="battle"] .unit-card{display:grid;gap:3px}',
      '[data-encounter="battle"] .unit-card.down{opacity:.58}',
      '[data-encounter="battle"] .unit{display:flex;align-items:baseline;justify-content:space-between;gap:6px;font-size:12.5px;font-weight:600}',
      '[data-encounter="battle"] .unit-nums{font-size:11.5px;font-variant-numeric:tabular-nums;color:var(--gp-muted,#b7cbe4);white-space:nowrap}',
      '[data-encounter="battle"] .ap-pips{color:var(--gp-custom-accent,var(--gp-accent,#68c8ff));margin-left:5px;letter-spacing:1px}',
      '[data-encounter="battle"] .track{background:var(--gp-track,#08101f);height:7px;border-radius:999px;overflow:hidden;border:1px solid var(--gp-border-soft,rgba(255,255,255,.08))}',
      '[data-encounter="battle"] .track i{display:block;height:100%;border-radius:999px;background:var(--gp-ally,#56d6b3);transition:width .24s ease}',
      '[data-encounter="battle"] [data-roster="foe"] .track i{background:var(--gp-foe,#ff7f8f)}',
      '[data-encounter="battle"] [role="status"]{font-size:12px;color:var(--gp-ink,#edf5ff);padding:5px 9px;background:var(--gp-surface-alt,rgba(13,22,40,.96));border-left:2.5px solid var(--gp-custom-accent,var(--gp-accent,#68c8ff));border-radius:0 var(--gp-btn-radius,4px) var(--gp-btn-radius,4px) 0;max-height:66px;overflow:auto}',
      '[data-encounter="battle"] .quick-moves{display:flex;gap:6px;flex-wrap:wrap}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .quick-moves button,[data-encounter="battle"] .quick-moves button{' +
        'min-height:30px;padding:4px 10px;font-size:12px;font-weight:700;border-radius:var(--gp-btn-radius,4px);' +
        'background:var(--gp-btn-bg,#162542);color:var(--gp-btn-ink,#edf5ff);border:1px solid var(--gp-btn-border,rgba(104,200,255,.36));' +
        'cursor:pointer;box-shadow:none;filter:none}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .quick-moves button[aria-pressed="true"],[data-encounter="battle"] .quick-moves button[aria-pressed="true"]{' +
        'background:var(--gp-active-bg,#7ad0ff);color:var(--gp-active-ink,#071526);border-color:var(--gp-active-bg,#7ad0ff)}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .quick-moves button:disabled,[data-encounter="battle"] .quick-moves button:disabled{' +
        'opacity:1;background:var(--gp-disabled-bg,#121c30);color:var(--gp-disabled-ink,#9eb3cd);border-color:var(--gp-disabled-border,rgba(104,200,255,.18));cursor:not-allowed}',
      '[data-encounter="battle"] .commands{display:flex;gap:7px;flex-wrap:wrap;align-items:end;border-top:1px solid var(--gp-border-soft,rgba(104,200,255,.2));padding-top:8px}',
      '[data-encounter="battle"] label{display:grid;gap:3px;font-size:11px;font-weight:600;color:var(--gp-muted,#b7cbe4);flex:1;min-width:92px}',
      '[data-encounter="battle"] select{min-height:34px;width:100%;padding:4px 8px;background:var(--gp-btn-bg,#162542);color:var(--gp-btn-ink,#edf5ff);border:1px solid var(--gp-btn-border,rgba(104,200,255,.36));border-radius:var(--gp-btn-radius,4px);font:600 12px/1.2 var(--gp-font-body,system-ui,sans-serif)}',
      '[data-encounter="battle"] select:focus-visible,[data-encounter="battle"] button:focus-visible{outline:3px solid var(--gp-ring,#ffe28a);outline-offset:2px}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .commands button,[data-encounter="battle"] .commands button{' +
        'min-height:34px;padding:6px 14px;border-radius:var(--gp-btn-radius,4px);font:700 12.5px/1.2 var(--gp-font-body,system-ui,sans-serif);cursor:pointer;box-shadow:none;filter:none;' +
        'background:var(--gp-active-bg,#7ad0ff);color:var(--gp-active-ink,#071526);border:1px solid var(--gp-active-bg,#7ad0ff)}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .commands button:hover:not(:disabled){background:var(--gp-active-hover-bg,#a3e0ff)}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .commands button:last-child,[data-encounter="battle"] .commands button:last-child{' +
        'background:var(--gp-btn-bg,#162542);color:var(--gp-btn-ink,#edf5ff);border:1px solid var(--gp-btn-border,rgba(104,200,255,.38))}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .commands button:last-child:hover:not(:disabled){background:var(--gp-btn-hover-bg,#1f345b);color:var(--gp-btn-hover-ink,#fff)}',
      ':is(#published-choices,#module-trial) [data-encounter="battle"] .commands button:disabled,[data-encounter="battle"] .commands button:disabled{' +
        'opacity:1;background:var(--gp-disabled-bg,#121c30);color:var(--gp-disabled-ink,#9eb3cd);border-color:var(--gp-disabled-border,rgba(104,200,255,.18));cursor:not-allowed}',
      '@media(max-width:560px){[data-encounter="battle"] .teams{grid-template-columns:1fr}}'
    ].join('\n');
    const heading = el('div');
    heading.className = 'summary';
    const meta = el('div');
    meta.className = 'summary-meta';
    const kicker = el('span', '✦ TACTICAL · 回合守点');
    kicker.className = 'summary-kicker';
    meta.append(kicker, el('span', '第 ' + state.round + ' / ' + params.rounds + ' 回合'));
    if (params.stock > 0 || moves.some(move => move.stock > 0)) {
      const sp = el('span', params.stockLabel + ' × ' + state.stock);
      sp.className = 'stock-pill';
      meta.append(sp);
    }
    heading.append(meta, el('strong',params.title));
    const teams = el('div');
    teams.className = 'teams';
    panel.append(css,heading,teams);
    for (const [team,title,side] of [[allies,params.allyLabel,'ally'],[foes,params.foeLabel,'foe']]) {
      const roster = el('div');
      roster.dataset.roster = side;
      const sideLabel = el('b', (side === 'ally' ? '◈ ' : '▲ ') + title);
      sideLabel.className = 'side-label';
      roster.append(sideLabel);
      for (const u of team) {
        const card = el('div');
        card.className = 'unit-card' + (state.hp[u.id] === 0 ? ' down' : '');
        const status = state.hp[u.id] === 0 ? ' · 退场' : state.guard[u.id] ? ' · 减伤 ' + state.guard[u.id] : '';
        const row = el('div');
        row.className = 'unit';
        row.append(el('span', u.name + status));
        const nums = el('span');
        nums.className = 'unit-nums';
        nums.append(document.createTextNode(state.hp[u.id] + '/' + u.hp));
        if (side === 'ally') {
          const apText = u.ap <= 5 ? ('◆'.repeat(state.ap[u.id]) + '◇'.repeat(Math.max(0, u.ap - state.ap[u.id]))) : (state.ap[u.id] + ' AP');
          const pips = el('span', apText);
          pips.className = 'ap-pips';
          pips.title = state.ap[u.id] + ' AP';
          nums.append(pips);
        }
        row.append(nums);
        const track = el('div'), fill = el('i');
        track.className = 'track';
        track.setAttribute('aria-hidden','true');
        fill.style.width = (state.hp[u.id]*100/Math.max(1,u.hp))+'%';
        track.append(fill);
        card.append(row,track);
        roster.append(card);
      }
      teams.append(roster);
    }
    const feedback = el('div',state.log);
    feedback.setAttribute('role','status');
    panel.append(feedback);
    const quickMoves = el('div');
    quickMoves.className = 'quick-moves';
    quickMoves.setAttribute('role', 'group');
    quickMoves.setAttribute('aria-label', '快捷技能选择');
    panel.append(quickMoves);
    const controls = el('div');
    controls.className = 'commands';
    panel.append(controls);
    function select(label) {
      const field = el('label',label), input = el('select');
      input.setAttribute('aria-label',label);
      field.append(input);
      controls.append(field);
      return input;
    }
    const actor = select('行动单位'), move = select('行动'), target = select('目标');
    const confirm = el('button','执行行动 ▸'), end = el('button','结束回合');
    confirm.type = end.type = 'button';
    function options(input,rows) {
      input.replaceChildren(...rows.map(([id,name,disabled]) => {
        const option = el('option',name);
        option.value = id;
        option.disabled = !!disabled;
        return option;
      }));
    }
    options(actor,living(allies,state).map(u => [u.id,u.name+' · '+state.ap[u.id]+' AP']));
    const available = living(allies,state).find(u => moves.some(m => targets(state,u,m).length));
    if (available) actor.value = available.id;
    function syncQuickButtons() {
      const unit = allies.find(u => u.id === actor.value);
      quickMoves.replaceChildren(...moves.map(m => {
        const usable = targets(state, unit, m).length > 0;
        const b = el('button', m.name + ' · ' + m.cost + 'AP' + (m.stock ? ' · ' + m.stock : ''));
        b.type = 'button';
        b.disabled = !usable;
        b.setAttribute('aria-pressed', String(usable && move.value === m.id));
        b.onclick = () => { move.value = m.id; selectTarget(); };
        return b;
      }));
    }
    function selectTarget() {
      const unit = allies.find(u => u.id === actor.value);
      const action = moves.find(m => m.id === move.value);
      const candidates = action ? targets(state,unit,action) : [];
      options(target,candidates.map(u => [u.id,u.name]));
      confirm.disabled = !candidates.length;
      syncQuickButtons();
    }
    function selectMove() {
      const unit = allies.find(u => u.id === actor.value);
      options(move,moves.map(m => [
        m.id, m.name+' · '+m.cost+' AP'+(m.stock ? ' · '+params.stockLabel+' × '+m.stock : ''), !targets(state,unit,m).length
      ]));
      move.value = moves.find(m => targets(state,unit,m).length)?.id || '';
      selectTarget();
    }
    actor.onchange = selectMove;
    move.onchange = selectTarget;
    selectMove();
    confirm.onclick = () => submit({actor:actor.value,move:move.value,target:target.value});
    end.onclick = () => submit('end');
    controls.append(confirm,end);
    root.append(panel);
  }
  return {initial,restore,act,draw};
}
