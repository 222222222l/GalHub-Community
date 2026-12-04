// Command palette: searchable list of visible studio actions.
export function matchCommands(commands, query) {
  const q = query.trim().toLowerCase();
  if (!q) return commands;
  const words = q.split(/\s+/);
  return commands
    .map(c => { const hay = (c.label + ' ' + (c.keywords || '')).toLowerCase(); return { c, ok: words.every(w => hay.includes(w)), score: hay.indexOf(words[0]) }; })
    .filter(r => r.ok).sort((a, b) => a.score - b.score).map(r => r.c);
}

export function createCommandPalette({ dialog, input, list, commands, toast }) {
  let items = [], active = 0;
  const draw = () => {
    items = matchCommands(commands().filter(c => c.available?.() !== false), input.value);
    active = Math.min(active, Math.max(0, items.length - 1));
    list.replaceChildren(...(items.length ? items.map((c, i) => {
      const li = document.createElement('li'); li.setAttribute('role', 'option'); li.id = 'command-' + i; li.setAttribute('aria-selected', String(i === active));
      const icon = document.createElement('i'); icon.textContent = c.icon || '›'; const label = document.createElement('span'); label.textContent = c.label;
      li.append(icon, label); if (c.hint) { const hint = document.createElement('small'); hint.textContent = c.hint; li.append(hint); }
      li.onclick = () => run(i); li.onmousemove = () => { if (active !== i) { active = i; mark(); } };
      return li;
    }) : [Object.assign(document.createElement('li'), { className: 'command-empty', textContent: '没有匹配的命令' })]));
    input.setAttribute('aria-activedescendant', items.length ? 'command-' + active : '');
  };
  const mark = () => { [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === active))); list.children[active]?.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', 'command-' + active); };
  async function run(i) { const c = items[i]; if (!c) return; dialog.close(); try { await c.run(); } catch (error) { toast(error.message, true); } }
  input.addEventListener('input', () => { active = 0; draw(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % Math.max(1, items.length); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % Math.max(1, items.length); mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(active); }
  });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  return { open() { if (dialog.open) return; input.value = ''; active = 0; draw(); dialog.showModal(); input.focus(); } };
}
