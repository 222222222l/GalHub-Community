import {uiMarkup, uiText} from './ui-text.mjs';
// Each list belongs to one shot binding. The editor reads the controls at preview or save time.
export function createGameplayFields(parameters, values, esc) {
  const fieldId = index => 'module-param-' + index;
  function control(column, value, attrs) {
    if (column.type === 'select') return '<select ' + attrs + '>' + column.choices.map(choice =>
      '<option value="' + esc(choice.id) + '"' + (value === choice.id ? ' selected' : '') + '>' + esc(choice.name) + '</option>'
    ).join('') + '</select>';
    if (column.type === 'text') return '<input required maxlength="100" ' + attrs +
      (column.ref ? ' list="module-ref-' + esc(column.ref) + '"' : '') + ' value="' + esc(value) + '">';
    return '<input type="number" required step="1" min="' + column.min + '" max="' + column.max +
      '" ' + attrs + ' value="' + esc(value) + '">';
  }
  function row(param, value) {
    return '<div data-list-row class="mechanics-rule"><div class="form-grid">' + param.columns.map(col =>
      '<label class="field">' + esc(col.name) + control(col,value[col.id],'data-column="' + esc(col.id) + '"') + '</label>'
    ).join('') + uiMarkup('</div><div class="form-actions"><button type="button" data-list-up>上移</button>') +
      uiMarkup('<button type="button" data-list-down>下移</button><button type="button" data-list-remove>移除此行</button></div></div>');
  }
  function render(param, index) {
    const current = values?.[param.id] ?? param.default;
    const id = 'id="' + fieldId(index) + '"';
    if (param.type !== 'list') return '<label class="field">' + esc(param.name) + control(param,current,id) + '</label>';
    return '<fieldset ' + id + ' data-module-list="' + esc(param.id) + '"><legend>' + esc(param.name) +
      '</legend><div data-list-rows>' + current.map(item => row(param,item)).join('') + '</div>' +
      uiMarkup('<button type="button" data-list-add>添加一行</button><datalist id="module-ref-') + esc(param.id) + '"></datalist></fieldset>';
  }
  const groups = [...new Set(parameters.map(p => p.group))];
  const html = groups.map(group => {
    const fields = parameters.map((p,i) => p.group === group ? render(p,i) : '').join('');
    return group ? '<details><summary>' + esc(group) + '</summary><div>' + fields + '</div></details>' : fields;
  }).join('');
  function parse(input, column, validate) {
    if (validate && (!input.value.trim() || !input.checkValidity())) throw Error(uiText('请检查') + column.name);
    return column.type ? input.value.trim() : input.valueAsNumber;
  }
  function read(index, validate = true) {
    const param = parameters[index], el = document.getElementById(fieldId(index));
    if (param.type !== 'list') return parse(el,param,validate);
    return [...el.querySelectorAll('[data-list-row]')].map(item =>
      Object.fromEntries(param.columns.map(col => [col.id, parse(item.querySelector('[data-column="' + col.id + '"]'),col,validate)])));
  }
  function mount(onTableChange) {
    parameters.forEach((param,index) => {
      if (param.type !== 'list') return;
      const el = document.getElementById(fieldId(index));
      const rows = el.querySelector('[data-list-rows]'), add = el.querySelector('[data-list-add]');
      const refresh = () => {
        const count = rows.children.length;
        add.disabled = count >= param.maxItems;
        rows.querySelectorAll('[data-list-remove]').forEach(button => {button.disabled = count <= param.minItems;});
        for (const entry of rows.children) {
          entry.querySelector('[data-list-up]').disabled = !entry.previousElementSibling;
          entry.querySelector('[data-list-down]').disabled = !entry.nextElementSibling;
        }
        const options = read(index,false).filter(r => r.id).map(r => new Option(r.name || r.id,r.id));
        el.querySelector('datalist').replaceChildren(...options);
      };
      el.onclick = event => {
        if (event.target.closest('[data-list-add]') && rows.children.length < param.maxItems) {
          const next = Object.fromEntries(param.columns.map(col => [col.id,col.default]));
          if (next.id) {
            const used = new Set(read(index,false).map(r => r.id));
            for (let suffix = 2; used.has(next.id); suffix++) next.id = param.columns.find(c => c.id === 'id').default + suffix;
          }
          rows.insertAdjacentHTML('beforeend',row(param,next));
          rows.lastElementChild.querySelector('input,select')?.focus();
        } else if (event.target.closest('[data-list-remove]') && rows.children.length > param.minItems) {
          event.target.closest('[data-list-row]').remove();
        } else if (event.target.closest('[data-list-up]')) {
          const entry = event.target.closest('[data-list-row]');
          if (entry.previousElementSibling) rows.insertBefore(entry,entry.previousElementSibling);
        } else if (event.target.closest('[data-list-down]')) {
          const entry = event.target.closest('[data-list-row]');
          if (entry.nextElementSibling) rows.insertBefore(entry.nextElementSibling,entry);
        } else return;
        refresh(); onTableChange(param.id);
      };
      el.oninput = () => {refresh(); onTableChange(param.id);};
      refresh();
    });
  }
  return {html, mount, read, params: () => Object.fromEntries(parameters.map((p,i) => [p.id, read(i)]))};
}
