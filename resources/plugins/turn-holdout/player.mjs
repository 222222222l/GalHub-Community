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
    panel.setAttribute('aria-label',params.title);
    const css = el('style');
    css.textContent = [
      '#published-choices:has([data-encounter="battle"]){top:8%;left:5%;right:5%;max-width:740px;margin:auto;max-height:60%}',
      '[data-encounter="battle"]{background:#182b30;color:#f5f4eb;border:1px solid #64817a;border-radius:12px;padding:clamp(10px,2vw,18px);display:grid;gap:10px;font:14px/1.45 system-ui;text-align:left;color-scheme:dark;overflow-wrap:anywhere}',
      '[data-encounter="battle"] .summary{display:grid;gap:2px}',
      '[data-encounter="battle"] .summary strong{font-size:18px}',
      '[data-encounter="battle"] .teams{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
      '[data-encounter="battle"] [data-roster]{background:#233b40;border-radius:8px;padding:8px 10px;min-width:0;max-height:180px;overflow:auto}',
      '[data-encounter="battle"] [data-roster] b{font-size:12px;color:#a7d9cb}',
      '[data-encounter="battle"] [data-roster="foe"] b{color:#efbea3}',
      '[data-encounter="battle"] .unit{margin-top:4px}',
      '[data-encounter="battle"] .track{background:#13272b;height:4px;margin:2px 0 5px}',
      '[data-encounter="battle"] .track i{display:block;height:100%;background:#7ec6ad}',
      '[data-encounter="battle"] [data-roster="foe"] .track i{background:#dba281}',
      '[data-encounter="battle"] [role="status"]{font-size:13px;color:#d2dfdc;max-height:96px;overflow:auto}',
      '[data-encounter="battle"] .commands{display:flex;gap:6px;flex-wrap:wrap;align-items:end}',
      '[data-encounter="battle"] label{display:grid;gap:2px;font-size:12px;color:#c5d5d1;flex:1;min-width:85px}',
      '[data-encounter="battle"] select{min-height:32px;width:100%;background:#223b40;color:#fff;border:1px solid #718b86;border-radius:5px}',
      '[data-encounter="battle"] .commands button{min-height:32px;background:#a5d5bf;border:0;border-radius:5px;color:#172723;padding:5px 10px;cursor:pointer}',
      '[data-encounter="battle"] .commands button:last-child{color:#f5f4eb;background:#354c50}',
      '[data-encounter="battle"] .commands button:disabled{opacity:.55}'
    ].join('\n');
    const heading = el('div');
    heading.className = 'summary';
    const stockLine = params.stock > 0 || moves.some(move => move.stock > 0) ? ' · '+params.stockLabel+' × '+state.stock : '';
    heading.append(el('strong',params.title),el('span','第 '+state.round+' / '+params.rounds+' 回合'+stockLine));
    const teams = el('div');
    teams.className = 'teams';
    panel.append(css,heading,teams);
    for (const [team,title,side] of [[allies,params.allyLabel,'ally'],[foes,params.foeLabel,'foe']]) {
      const roster = el('div');
      roster.dataset.roster = side;
      roster.append(el('b',title));
      for (const u of team) {
        const ap = side === 'ally' ? ' · '+state.ap[u.id]+' AP' : '';
        const status = state.hp[u.id] === 0 ? ' · 退场' : state.guard[u.id] ? ' · 减伤 '+state.guard[u.id] : '';
        const row = el('div',u.name+' '+state.hp[u.id]+'/'+u.hp+ap+status);
        row.className = 'unit';
        const track = el('div'), fill = el('i');
        track.className = 'track';
        track.setAttribute('aria-hidden','true');
        fill.style.width = (state.hp[u.id]*100/u.hp)+'%';
        track.append(fill);
        roster.append(row,track);
      }
      teams.append(roster);
    }
    const feedback = el('div',state.log);
    feedback.setAttribute('role','status');
    panel.append(feedback);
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
    const confirm = el('button','执行行动'), end = el('button','结束回合');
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
    function selectTarget() {
      const unit = allies.find(u => u.id === actor.value);
      const action = moves.find(m => m.id === move.value);
      const candidates = action ? targets(state,unit,action) : [];
      options(target,candidates.map(u => [u.id,u.name]));
      confirm.disabled = !candidates.length;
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
