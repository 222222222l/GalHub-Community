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
    panel.setAttribute('aria-label', params.title);
    const css = element('style');
    css.textContent = `
      #published-choices:has([data-investigation]){top:7%;left:5%;right:5%;max-width:710px;max-height:60%;margin:auto;overscroll-behavior:contain}
      [data-investigation]{--puzzle-panel:#1a242e;--puzzle-map:#223648;--puzzle-ink:#fff9e9;--puzzle-muted:#d4dce1;--puzzle-ring:#ffe082;
        box-sizing:border-box;background:var(--puzzle-panel);color:var(--puzzle-ink);border:1px solid #8ca6bb;border-radius:12px;
        padding:clamp(10px,2vw,18px);display:grid;gap:10px;font:14px/1.4 system-ui,sans-serif;text-align:left;overflow-wrap:anywhere;color-scheme:dark}
      [data-investigation] h2,[data-investigation] h3,[data-investigation] p,[data-investigation] ol{margin:0;color:inherit}
      [data-investigation] h2{font-size:19px}
      [data-investigation] h3{font-size:14px}
      [data-investigation] p{font:inherit}
      [data-investigation] button{min-height:32px;padding:5px 10px;border:1px solid #8ca6bb;border-radius:6px;
        background:#344a5d;color:var(--puzzle-ink);font:inherit;text-align:left;cursor:pointer;white-space:normal}
      [data-investigation] button[aria-pressed="true"],[data-investigation] [data-puzzle-exit]:enabled{background:#ffe6ae;color:#28200f;border-color:#ffe6ae}
      [data-investigation] button:hover:enabled,[data-investigation] button:focus-visible:enabled{background:#55718a;color:#fff}
      [data-investigation] button[aria-pressed="true"]:is(:hover,:focus-visible),[data-investigation] [data-puzzle-exit]:enabled:is(:hover,:focus-visible){background:#fff4d8;color:#28200f}
      #published-choices [data-investigation] button:disabled,[data-investigation] button:disabled{opacity:1;background:#333d49;color:var(--puzzle-muted);border-color:#8ca6bb;cursor:default}
      [data-investigation] button:focus-visible{outline:3px solid var(--puzzle-ring);outline-offset:2px}
      [data-investigation] [data-puzzle-map]{position:relative;min-height:110px;border:1px solid #8ca6bb;border-radius:8px;
        background:repeating-linear-gradient(0deg,transparent 0 19px,#3b5062 19px 20px),
          repeating-linear-gradient(90deg,transparent 0 19px,#3b5062 19px 20px),var(--puzzle-map)}
      [data-investigation] .puzzle-coordinates{position:absolute;inset:25px}
      [data-investigation] button[data-hotspot]{position:absolute;transform:translate(-50%,-50%);width:36px;height:36px;
        padding:0;border-radius:50%;text-align:center;font-weight:700}
      [data-investigation] button[data-hotspot][data-visited="true"]{border-style:dashed;border-width:2px}
      [data-investigation] button[data-hotspot]:is(:hover,:focus-visible){z-index:1}
      [data-investigation] .puzzle-clues{padding:0;list-style:none;display:grid;gap:5px}
      [data-investigation] .puzzle-clues li{display:flex;align-items:center;gap:8px;min-width:0}
      [data-investigation] .puzzle-clues button{min-width:min(112px,40%);max-width:65%}
      [data-investigation] .puzzle-clues p,[data-investigation] .puzzle-note{color:var(--puzzle-muted)}
      [data-investigation] [data-inventory],[data-investigation] .puzzle-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      [data-investigation] [data-inventory]>*{max-width:100%;box-sizing:border-box}
      [data-investigation] [data-item="combined"]{border:1px solid #ffe6ae;border-radius:6px;padding:5px 10px;color:#ffe6ae}
      [data-investigation] [data-puzzle-feedback]{min-height:1.4em;color:var(--puzzle-ink)}
      @container (max-width:640px){
        #published-choices:has([data-investigation]){top:10%;max-height:47%}
        [data-investigation]{gap:6px}
        [data-investigation] h2{font-size:17px}
        [data-investigation] [data-puzzle-map]{min-height:94px}
      }
    `;

    function button(label, control, command) {
      const node = element('button', label);
      node.type = 'button';
      node.dataset.puzzleControl = control;
      node.onclick = () => {
        submit(command);
        if (node.isConnected) return;
        // The published player replaces the panel on every accepted action.
        const next = root.querySelector('[data-puzzle-control="' + control + '"]:enabled') ||
          root.querySelector('[data-puzzle-exit]:enabled,[data-item]:enabled');
        if (next) {
          next.setAttribute('aria-describedby', 'investigation-feedback');
          next.focus();
        }
      };
      return node;
    }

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
      const marker = button(String(index + 1), 'map-' + hotspot.id, command);
      marker.dataset.hotspot = hotspot.id;
      marker.dataset.visited = String(investigated);
      marker.style.left = hotspot.x + '%';
      marker.style.top = hotspot.y + '%';
      marker.setAttribute('aria-label', (investigated ? '重新调查' : '调查') + ' · ' + hotspot.name);
      marker.title = hotspot.name;
      coordinates.append(marker);
      const entry = element('li');
      const label = button((index + 1) + ' · ' + hotspot.name, 'list-' + hotspot.id, command);
      label.dataset.hotspotList = hotspot.id;
      entry.append(label, element('p', investigated ? hotspot.clue : '未调查'));
      clues.append(entry);
    }

    const inventory = element('div');
    inventory.dataset.inventory = '';
    inventory.setAttribute('role', 'group');
    inventory.setAttribute('aria-label', params.inventoryLabel);
    for (const id of inventoryIds(state.investigated)) {
      if (state.unlocked && recipe.includes(id)) continue;
      const name = evidenceById.get(id).name;
      const item = state.unlocked ? element('span', name) : button(name, 'item-' + id, {type: 'select', item: id});
      item.dataset.item = id;
      if (!state.unlocked) {
        const selected = state.selected.includes(id);
        item.setAttribute('aria-pressed', String(selected));
        item.disabled = !selected && state.selected.length === recipe.length;
      }
      inventory.append(item);
    }
    if (state.unlocked) {
      const combined = element('span', params.combinedItem);
      combined.dataset.item = 'combined';
      inventory.append(combined);
    }
    if (!inventory.childElementCount) inventory.append(element('p', '尚未取得证据。'));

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
    const lock = element('span', state.unlocked ? '出口已解锁' : '出口已锁');
    lock.className = 'puzzle-note';
    controls.append(combine, exit, lock);
    panel.append(css, element('h2', params.title), element('h3', params.roomLabel), map, clues,
      element('h3', params.inventoryLabel), inventory, feedback, controls);
    root.append(panel);
  }

  return {initial, restore, act, draw};
}
