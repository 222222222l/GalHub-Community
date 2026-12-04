import {assert, AppError} from './util.mjs';

const id = value => typeof value === 'string' && /^[a-z][a-zA-Z0-9_-]{0,63}$/.test(value) && !['constructor','prototype'].includes(value);
const label = value => typeof value === 'string' && value.trim() && value.length <= 100;

// The v1 browser interpreter accepts data only. A package cannot inject player code.
export function checkGameplay(capability) {
  const g = capability.gameplay;
  assert(/^gameplay\.[a-z0-9.-]+$/.test(capability.id),'玩法能力 ID 必须使用 gameplay 命名空间',409);
  const packaged=g?.runtime==='package/v1';
  assert((g?.runtime === 'actions/v1' || packaged) && label(capability.name), '玩法模块运行接口无效', 409);
  const rows=(items,empty=false,maximum=12)=>Array.isArray(items) && (empty || items.length>0) && items.length<=maximum &&
    items.every(r=>id(r?.id) && label(r.name)) && new Set(items.map(r=>r.id)).size===items.length;
  const integer=n=>Number.isSafeInteger(n) && Math.abs(n)<=1000000;
  function scalarDeclaration(p) {
    if (p.type === 'text') return packaged && label(p.default);
    if (p.type === 'select') return packaged && rows(p.choices) && p.choices.some(o => o.id === p.default);
    return !p.type && [p.min,p.default,p.max].every(integer) && p.min <= p.default && p.default <= p.max;
  }
  assert(rows(g.parameters,true,24) && g.parameters.every(p => {
    if (p.type !== 'list') return scalarDeclaration(p);
    return packaged && rows(p.columns,false,24) && p.columns.every(scalarDeclaration) &&
      integer(p.minItems) && integer(p.maxItems) && p.minItems >= 0 && p.maxItems >= p.minItems &&
      p.maxItems <= 32 && validParameter(p, p.default);
  }), '玩法参数声明无效',409);
  if(packaged){
    assert(rows(g.outcomes),'玩法结果声明无效',409);
    if (g.outcomesParam !== undefined) {
      const table = g.parameters.find(p => p.id === g.outcomesParam && p.type === 'list');
      assert(table && table.minItems >= 1 && table.maxItems <= 12 && ['id','name'].every(key =>
        table.columns.some(col => col.id === key && col.type === 'text')) && rows(table.default), '玩法结果表声明无效',409);
    }
    return;
  }
  const param=k=>g.parameters.find(p=>p.id===k);
  assert(rows(g.state) && g.state.every(s=>integer(s.initial) && s.initial>=0 && param(s.maxParam)?.min>=s.initial),'玩法状态声明无效',409);
  const field=k=>g.state.some(s=>s.id===k);
  const condition=c=>c && field(c.field) && !!param(c.gteParam);
  assert(rows(g.outcomes) && g.outcomes.every(o=>condition(o.when)), '玩法结果声明无效',409);
  assert(rows(g.actions) && g.actions.every(a=>(!a.when || condition(a.when)) &&
    Array.isArray(a.updates) && a.updates.length && a.updates.length<=12 &&
    a.updates.every(u=>field(u?.field) && integer(u.add))), '玩法动作声明无效',409);
}

function validParameter(p, value) {
  if (p.type === 'text') return !!label(value);
  if (p.type === 'select') return p.choices.some(option => option.id === value);
  if (p.type === 'list') return Array.isArray(value) && value.length >= p.minItems && value.length <= p.maxItems &&
    value.every(row => row && typeof row === 'object' && !Array.isArray(row) &&
      Object.keys(row).length === p.columns.length && p.columns.every(col => Object.hasOwn(row, col.id) && validParameter(col, row[col.id])));
  return Number.isSafeInteger(value) && value >= p.min && value <= p.max;
}

export function resolveGameplay(instances = [], capabilities = [], registry) {
  const definitions = {};
  const versions = new Map();
  for (const m of instances) {
    if (!versions.has(m.capabilityId)) versions.set(m.capabilityId, new Set());
    versions.get(m.capabilityId).add(m.version);
  }
  for (const m of instances) {
    const c = capabilities.find(c => c.ready && c.pluginId === m.pluginId && c.id === m.capabilityId && c.version === m.version && c.gameplay);
    assert(c, '镜头 ' + m.turnId + ' 的玩法实例 ' + m.id + ' 需要安装 ' + m.pluginId + ' v' + m.version, 409);
    checkGameplay(c);
    const {parameters,outcomes,outcomesParam} = c.gameplay;
    assert(Object.keys(m.params).length === parameters.length,c.name+' 的参数与插件定义不一致');
    for (const p of parameters) assert(validParameter(p, m.params[p.id]), c.name + ' · 请检查' + p.name);
    registry?.validateGameplayParams?.(m.pluginId, m.version, m.params);
    const exits = outcomesParam ? m.params[outcomesParam] : outcomes;
    assert(exits.every(o => id(o.id) && label(o.name)) && new Set(exits.map(o => o.id)).size === exits.length &&
      m.exits.length === exits.length && exits.every(o => m.exits.some(e => e.outcome === o.id)), c.name+' 的结果出口与插件定义不一致');
    const key = versions.get(c.id).size > 1 ? c.id + '@' + m.version : c.id;
    definitions[key] = {name:c.name, version:m.version, ...structuredClone(c.gameplay)};
  }
  return definitions;
}

export async function checkGameplayRemoval(store, pluginId) {
  const projects = (await store.list('projects')).filter(p => p.mechanics?.modules?.some(m => m.pluginId === pluginId))
    .map(p => ({id:p.id, title:p.title, archived:!!p.archivedAt}));
  if (!projects.length) return;
  const error = new AppError('插件被项目占用：' + projects.map(p => p.title + (p.archived ? '（已归档）' : '')).join('、') + '。请先移除对应的镜头绑定。', 409);
  error.pluginConflict = {pluginId, projects};
  throw error;
}
