export default function createInvestigationPuzzle(params) {
  const check = (valid,message) => {
    if (!valid) throw new Error(message);
  };
  const label = value => typeof value === 'string' && value.trim() && value.length <= 100;
  const isId = value => typeof value === 'string' && /^[a-z][a-zA-Z0-9_-]{0,63}$/.test(value) &&
    !['constructor','prototype'].includes(value);
  const keys = ['title','roomLabel','initialFeedback','inventoryLabel','combineLabel','combinedItem','wrongFeedback','successFeedback','exitLabel'];
  check(keys.every(key => label(params?.[key])),'请填写调查标题、操作提示、证据栏和出口文案。');
  const {hotspots,evidence} = params;
  function index(table,max,name) {
    check(Array.isArray(table) && table.length > 0 && table.length <= max &&
      table.every(row => isId(row?.id) && label(row.name)) &&
      new Set(table.map(row => row.id)).size === table.length,name+'的行数、ID 或名称无效。');
    return new Map(table.map(row => [row.id,row]));
  }
  const spotById = index(hotspots,12,'调查热点');
  const evidenceById = index(evidence,16,'证据');
  const coordinate = value => Number.isInteger(value) && value >= 0 && value <= 100;
  check(hotspots.every(row => coordinate(row.x) && coordinate(row.y) && label(row.clue)),
    '热点需要 0 至 100 的坐标与调查发现。');
  check(evidence.every(row => spotById.has(row.hotspot) && ['required','optional'].includes(row.role)),
    '每项证据需要指定现有热点及其组合用途。');
  check(!evidenceById.has('combined'),'证据 ID combined 保留给组合产物。');
  const recipe = evidence.filter(row => row.role === 'required').map(row => row.id);
  check(recipe.length > 0,'请至少指定一项正确组合需要的证据。');
  const inventoryIds = investigated => investigated.flatMap(id =>
    evidence.filter(row => row.hotspot === id).map(row => row.id));
  const feedbackKinds = ['initial', 'clue', 'select', 'wrong', 'success'];
  const initial = () => ({investigated: [], selected: [], unlocked: false, feedback: 'initial', activeHotspot: null});

  function restore(state) {
    const unique = ids => Array.isArray(ids) && new Set(ids).size === ids.length;
    if (!unique(state?.investigated) || !state.investigated.every(id => spotById.has(id)) ||
        !unique(state.selected) || state.selected.length > recipe.length ||
        typeof state.unlocked !== 'boolean' || !feedbackKinds.includes(state.feedback)) return null;
    const found = inventoryIds(state.investigated);
    if (!state.selected.every(id => found.includes(id))) return null;
    if (state.unlocked && (state.selected.length || !recipe.every(id => found.includes(id)))) return null;
    if (state.feedback === 'clue' ? !state.investigated.includes(state.activeHotspot) : state.activeHotspot !== null) return null;
    if (state.feedback === 'success' && !state.unlocked) return null;
    if (state.feedback === 'wrong' && (state.unlocked || state.selected.length)) return null;
    return {
      investigated: [...state.investigated], selected: [...state.selected], unlocked: state.unlocked,
      feedback: state.feedback, activeHotspot: state.activeHotspot
    };
  }

  function act(current, command) {
    const state = restore(current);
    if (!state) return null;
    if (command === 'exit') return state.unlocked ? {state, outcome: 'unlocked'} : null;
    if (command?.type === 'investigate' && spotById.has(command.hotspot)) {
      if (!state.investigated.includes(command.hotspot)) state.investigated.push(command.hotspot);
      state.activeHotspot = command.hotspot;
      state.feedback = 'clue';
      return {state};
    }
    if (state.unlocked) return null;
    state.activeHotspot = null;
    if (command?.type === 'select' && inventoryIds(state.investigated).includes(command.item)) {
      if (state.selected.includes(command.item)) state.selected = state.selected.filter(id => id !== command.item);
      else if (state.selected.length < recipe.length) state.selected.push(command.item);
      else return null;
      state.feedback = 'select';
      return {state};
    }
    if (command === 'combine' && state.selected.length === recipe.length) {
      state.unlocked = recipe.every(id => state.selected.includes(id));
      state.selected = [];
      state.feedback = state.unlocked ? 'success' : 'wrong';
      return {state};
    }
    return null;
  }

  function feedbackText(state) {
    switch (state.feedback) {
      case 'clue': return spotById.get(state.activeHotspot).clue;
      case 'select': return '已选 ' + state.selected.length + ' / ' + recipe.length + '。';
      case 'wrong': return params.wrongFeedback;
      case 'success': return params.successFeedback;
      default: return params.initialFeedback;
    }
  }

  function draw(root, state, submit) {
    const element = (tag, label) => {
      const node = document.createElement(tag);
      if (label !== undefined) node.textContent = label;
      return node;
    };
    const panel = element('section');
    panel.dataset.investigation = '';
    panel.dataset.gpCard = '';
    panel.setAttribute('aria-label', params.title);
    const css = element('style');
    css.textContent = `
      #published-choices:not(.has-gp-module):has([data-investigation]){top:7%;left:4%;right:4%;max-width:680px;max-height:57%;margin:auto;overscroll-behavior:contain}
      [data-investigation]{box-sizing:border-box;
        background:rgba(var(--gp-bg-rgb,17,11,18),var(--gp-opacity,.94));color:var(--gp-ink,#faf0f3);
        border:1.5px solid var(--gp-border,rgba(224,96,130,.52));border-radius:var(--gp-custom-radius,var(--gp-radius,4px));
        padding:clamp(9px,1.2vw,13px) clamp(12px,1.6vw,16px);display:grid;gap:6px;
        font:12.5px/1.36 var(--gp-font-body,system-ui,sans-serif);text-align:left;overflow-wrap:anywhere;color-scheme:var(--gp-scheme,dark)}
      [data-investigation] h2,[data-investigation] h3,[data-investigation] p,[data-investigation] ol{margin:0;color:inherit}
      [data-investigation] .puzzle-head{display:grid;gap:1px;padding-right:76px;border-bottom:1px solid var(--gp-border-soft,rgba(224,152,172,.22));padding-bottom:5px}
      [data-investigation] .puzzle-kicker{font-size:9.5px;font-weight:700;letter-spacing:.18em;color:var(--gp-custom-accent,var(--gp-accent,#e6557b))}
      [data-investigation] h2{font-family:var(--gp-font-display,Georgia,serif);font-size:clamp(15px,1.8vw,17.5px);font-weight:700;letter-spacing:.04em}
      [data-investigation] .puzzle-sub{display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--gp-muted,#d9c2ca)}
      [data-investigation] .puzzle-sub span{font-variant-numeric:tabular-nums;color:var(--gp-custom-accent,var(--gp-accent,#e6557b))}
      [data-investigation] .puzzle-grid{display:grid;grid-template-columns:1.05fr 1fr;gap:8px;align-items:stretch}
      [data-investigation] button,:is(#published-choices,#module-trial) [data-investigation] button{
        min-height:31px;padding:5px 10px;border:1px solid var(--gp-btn-border,rgba(224,132,158,.4));
        border-radius:var(--gp-btn-radius,4px);background:var(--gp-btn-bg,#291a2c);color:var(--gp-btn-ink,#faf0f3);
        font:600 12.5px/1.3 var(--gp-font-body,system-ui,sans-serif);text-align:left;cursor:pointer;white-space:normal;
        box-shadow:none;filter:none;transition:background .15s,border-color .15s,transform .12s}
      :is(#published-choices,#module-trial) [data-investigation] button:hover:enabled,[data-investigation] button:hover:enabled{
        background:var(--gp-btn-hover-bg,#3a243d);color:var(--gp-btn-hover-ink,#fff);border-color:var(--gp-custom-accent,var(--gp-accent,#e6557b))}
      :is(#published-choices,#module-trial) [data-investigation] button[aria-pressed="true"],
      :is(#published-choices,#module-trial) [data-investigation] [data-puzzle-exit]:enabled,
      :is(#published-choices,#module-trial) [data-investigation] [data-puzzle-combine]:enabled,
      [data-investigation] button[aria-pressed="true"],[data-investigation] [data-puzzle-exit]:enabled,[data-investigation] [data-puzzle-combine]:enabled{
        background:var(--gp-active-bg,#c42450);color:var(--gp-active-ink,#fff);border-color:var(--gp-active-bg,#c42450)}
      :is(#published-choices,#module-trial) [data-investigation] button[aria-pressed="true"]:hover,
      :is(#published-choices,#module-trial) [data-investigation] [data-puzzle-exit]:enabled:hover,
      :is(#published-choices,#module-trial) [data-investigation] [data-puzzle-combine]:enabled:hover{
        background:var(--gp-active-hover-bg,#dc3060);color:var(--gp-active-ink,#fff)}
      #published-choices [data-investigation] button:disabled,#module-trial [data-investigation] button:disabled,[data-investigation] button:disabled{
        opacity:1;background:var(--gp-disabled-bg,#1f1421);color:var(--gp-disabled-ink,#b79fa8);
        border-color:var(--gp-disabled-border,rgba(224,132,158,.22));cursor:default}
      [data-investigation] button:focus-visible{outline:3px solid var(--gp-ring,#ffd1dc);outline-offset:2px}
      [data-investigation] [data-puzzle-map]{position:relative;min-height:112px;border:1px solid var(--gp-border,rgba(224,96,130,.45));
        border-radius:calc(var(--gp-btn-radius,4px) + 2px);overflow:hidden;
        background:repeating-linear-gradient(0deg,transparent 0 21px,var(--gp-map-grid,rgba(230,118,148,.11)) 21px 22px),
          repeating-linear-gradient(90deg,transparent 0 21px,var(--gp-map-grid,rgba(230,118,148,.11)) 21px 22px),
          var(--gp-map-bg,radial-gradient(circle at 52% 40%,rgba(49,26,41,.94),rgba(17,10,18,.98)))}
      [data-investigation] [data-puzzle-map]::after{content:"N ↑";position:absolute;right:8px;top:5px;font-size:10px;letter-spacing:.08em;color:var(--gp-muted,#d9c2ca);opacity:.72;pointer-events:none}
      [data-investigation] .puzzle-coordinates{position:absolute;inset:20px}
      :is(#published-choices,#module-trial) [data-investigation] button[data-hotspot],[data-investigation] button[data-hotspot]{
        position:absolute;transform:translate(-50%,-50%);width:30px;height:30px;min-height:30px;
        padding:0;border-radius:50%;text-align:center;font-weight:800;font-size:12px;
        background:var(--gp-active-bg,#c42450);color:var(--gp-active-ink,#fff);
        border:2px solid var(--gp-ink,#faf0f3);box-shadow:0 4px 12px rgba(0,0,0,.4)}
      :is(#published-choices,#module-trial) [data-investigation] button[data-hotspot]:hover:enabled{
        background:var(--gp-active-hover-bg,#dc3060);color:var(--gp-active-ink,#fff);transform:translate(-50%,-50%) scale(1.12)}
      :is(#published-choices,#module-trial) [data-investigation] button[data-hotspot][data-visited="true"],[data-investigation] button[data-hotspot][data-visited="true"]{
        background:var(--gp-btn-bg,#291a2c);color:var(--gp-btn-ink,#faf0f3);
        border-style:dashed;border-color:var(--gp-custom-accent,var(--gp-accent,#e6557b))}
      [data-investigation] button[data-hotspot]:is(:hover,:focus-visible){z-index:2}
      [data-investigation] .puzzle-clues{padding:0;list-style:none;display:grid;gap:4px;align-content:start}
      [data-investigation] .puzzle-clues li{display:grid;gap:1px;padding:3px 6px;background:var(--gp-surface,rgba(32,21,34,.9));
        border:1px solid var(--gp-border-soft,rgba(224,152,172,.2));border-radius:var(--gp-btn-radius,4px);min-width:0}
      [data-investigation] .puzzle-clues li[data-visited="true"]{border-left:2.5px solid var(--gp-custom-accent,var(--gp-accent,#e6557b))}
      [data-investigation] .puzzle-clues button,:is(#published-choices,#module-trial) [data-investigation] .puzzle-clues button{padding:2px 7px;min-height:24px;font-size:11.5px;width:100%}
      [data-investigation] .puzzle-clues p{font-size:10.5px;color:var(--gp-muted,#d9c2ca);line-height:1.28;padding:0 2px}
      [data-investigation] .puzzle-tray{display:grid;gap:4px;padding:5px 8px;background:var(--gp-surface-alt,rgba(22,14,24,.94));
        border:1px solid var(--gp-border-soft,rgba(224,152,172,.22));border-radius:var(--gp-btn-radius,4px)}
      [data-investigation] [data-inventory],[data-investigation] .puzzle-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
      [data-investigation] [data-inventory]>*{max-width:100%;box-sizing:border-box}
      [data-investigation] [data-inventory] p{font-size:12px;color:var(--gp-muted,#d9c2ca)}
      [data-investigation] [data-item="combined"]{border:1.5px solid var(--gp-custom-accent,var(--gp-accent,#e6557b));border-radius:var(--gp-btn-radius,4px);
        padding:4px 10px;background:var(--gp-accent-soft,rgba(230,85,123,.18));color:var(--gp-ink,#faf0f3);font-weight:700;font-size:12.5px}
      [data-investigation] .puzzle-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
        border-top:1px solid var(--gp-border-soft,rgba(224,152,172,.2));padding-top:7px}
      [data-investigation] [data-puzzle-feedback]{flex:1 1 180px;font-size:12px;color:var(--gp-ink,#faf0f3);
        padding-left:8px;border-left:2px solid var(--gp-custom-accent,var(--gp-accent,#e6557b))}
      [data-investigation] .puzzle-note{font-size:11.5px;font-weight:600;color:var(--gp-muted,#d9c2ca)}
      @container (max-width:560px){
        [data-investigation] .puzzle-grid{grid-template-columns:1fr}
        [data-investigation] [data-puzzle-map]{min-height:92px}
      }
      @media (max-width:640px){
        [data-investigation] .puzzle-grid{grid-template-columns:1fr}
      }
    `;

    function button(label, control, command) {
      const node = element('button', label);
      node.type = 'button';
      node.dataset.puzzleControl = control;
      node.onclick = () => {
        submit(command);
        if (node.isConnected) return;
        const next = root.querySelector('[data-puzzle-control="' + control + '"]:enabled') ||
          root.querySelector('[data-puzzle-exit]:enabled,[data-item]:enabled');
        if (next) {
          next.setAttribute('aria-describedby', 'investigation-feedback');
          next.focus();
        }
      };
      return node;
    }

    const head = element('div');
    head.className = 'puzzle-head';
    const kicker = element('span', '✦ CASE FILE · 现场搜证');
    kicker.className = 'puzzle-kicker';
    head.append(kicker, element('h2', params.title));

    const mapSub = element('div');
    mapSub.className = 'puzzle-sub';
    mapSub.append(element('h3', params.roomLabel), element('span', '已勘查 ' + state.investigated.length + ' / ' + hotspots.length));

    const map = element('div');
    map.dataset.puzzleMap = '';
    map.setAttribute('role', 'group');
    map.setAttribute('aria-label', params.roomLabel);
    const coordinates = element('div');
    coordinates.className = 'puzzle-coordinates';
    map.append(coordinates);
    const clues = element('ol');
    clues.className = 'puzzle-clues';
    clues.setAttribute('aria-label', '调查地点与线索');
    for (const [index, hotspot] of hotspots.entries()) {
      const investigated = state.investigated.includes(hotspot.id);
      const command = {type: 'investigate', hotspot: hotspot.id};
      const marker = button(investigated ? '✓' : String(index + 1), 'map-' + hotspot.id, command);
      marker.dataset.hotspot = hotspot.id;
      marker.dataset.visited = String(investigated);
      marker.style.left = hotspot.x + '%';
      marker.style.top = hotspot.y + '%';
      marker.setAttribute('aria-label', (investigated ? '重新调查' : '调查') + ' · ' + hotspot.name);
      marker.title = hotspot.name;
      coordinates.append(marker);
      const entry = element('li');
      entry.dataset.visited = String(investigated);
      const label = button((index + 1) + ' · ' + hotspot.name + (investigated ? ' ✓' : ''), 'list-' + hotspot.id, command);
      label.dataset.hotspotList = hotspot.id;
      entry.append(label, element('p', investigated ? hotspot.clue : '未调查 · 点击勘查'));
      clues.append(entry);
    }
    const grid = element('div');
    grid.className = 'puzzle-grid';
    grid.append(map, clues);

    const tray = element('div');
    tray.className = 'puzzle-tray';
    const invSub = element('div');
    invSub.className = 'puzzle-sub';
    invSub.append(element('h3', params.inventoryLabel), element('span', state.unlocked ? '已验证 ✓' : '需选 ' + recipe.length + ' 项组合'));
    const inventory = element('div');
    inventory.dataset.inventory = '';
    inventory.setAttribute('role', 'group');
    inventory.setAttribute('aria-label', params.inventoryLabel);
    for (const id of inventoryIds(state.investigated)) {
      if (state.unlocked && recipe.includes(id)) continue;
      const name = evidenceById.get(id).name;
      const selected = !state.unlocked && state.selected.includes(id);
      const item = state.unlocked ? element('span', name) : button((selected ? '✦ ' : '') + name, 'item-' + id, {type: 'select', item: id});
      item.dataset.item = id;
      if (!state.unlocked) {
        item.setAttribute('aria-pressed', String(selected));
        item.disabled = !selected && state.selected.length === recipe.length;
      }
      inventory.append(item);
    }
    if (state.unlocked) {
      const combined = element('span', '✦ ' + params.combinedItem);
      combined.dataset.item = 'combined';
      inventory.append(combined);
    }
    if (!inventory.childElementCount) inventory.append(element('p', '尚未取得证据 · 先点击平面图热点搜集线索。'));
    tray.append(invSub, inventory);

    const feedback = element('p', feedbackText(state));
    feedback.id = 'investigation-feedback';
    feedback.dataset.puzzleFeedback = state.feedback;
    feedback.setAttribute('role', 'status');
    const controls = element('div');
    controls.className = 'puzzle-actions';
    const combine = button(params.combineLabel, 'combine', 'combine');
    combine.dataset.puzzleCombine = '';
    combine.disabled = state.selected.length !== recipe.length;
    const exit = button(params.exitLabel, 'exit', 'exit');
    exit.dataset.puzzleExit = '';
    exit.disabled = !state.unlocked;
    const lock = element('span', state.unlocked ? '已解锁' : '待验证');
    lock.className = 'puzzle-note';
    controls.append(combine, exit, lock);
    const foot = element('div');
    foot.className = 'puzzle-foot';
    foot.append(feedback, controls);
    panel.append(css, head, mapSub, grid, tray, foot);
    root.append(panel);
  }

  return {initial, restore, act, draw};
}
