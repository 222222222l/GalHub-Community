import { readFile } from 'node:fs/promises';
import { generate } from './providers.mjs';
import {WORLD_BOOK_TEMPLATE,WORLD_BOOK_SCHEMA,validateWorldBookTemplate} from './worldbook-schema.mjs';
import { assert, text, hash, AppError } from './util.mjs';

export const WORLD_BOOK_SKILL = { id: 'gal-worldbook', version: '1.0.0', name: '一句话生成世界观与剧情大纲' };
const positions = ['before_character', 'after_character', 'before_author', 'after_author', 'at_depth'];
const logics = ['and_any', 'and_all', 'not_any', 'not_all'];
const reserved = new Set(['__proto__', 'prototype', 'constructor', 'narrator']);
const plain = (v, label) => { assert(v && typeof v === 'object' && !Array.isArray(v), label + '必须是对象'); return v; };
const arr = (v, label, min, max) => { assert(Array.isArray(v) && v.length >= min && v.length <= max, label + '需要 ' + min + '–' + max + ' 项'); return v; };
const strings = (v, label, min = 0, max = 24, length = 1600) => arr(v ?? [], label, min, max).map(x => text(x, label, length));
const ident = (v, label) => { const key = text(v, label, 60); assert(/^[a-zA-Z0-9_-]+$/.test(key) && !reserved.has(key), label + '无效'); return key; };
const int = (v, fallback, min, max, label) => { const n = v ?? fallback; assert(Number.isInteger(n) && n >= min && n <= max, label + '超出范围'); return n; };
const bool = (v, fallback, label) => { assert(v === undefined || typeof v === 'boolean', label + '必须是布尔值'); return v ?? fallback; };
const unique = (items, key, label) => { assert(new Set(items.map(x => x[key])).size === items.length, label + '不能重复'); return items; };
function enumeration(v, fallback, values, label) { const item = v ?? fallback; assert(values.includes(item), label + '不支持'); return item; }

function validateCharacters(v) {
  const characters = unique(arr(v.characters, '角色', 1, 20).map(c => ({
    id: ident(c.id, '角色 ID'), name: text(c.name, '角色名', 80), role: text(c.role, '角色功能', 240),
    description: text(c.description, '角色设定', 4000), appearance: text(c.appearance, '角色外观', 1800),
    relationships: arr(c.relationships ?? [], '角色关系', 0, 20).map(r => ({ target: ident(r.target, '关系目标'), kind: text(r.kind, '关系类型', 120), detail: text(r.detail, '关系描述', 800) })),
    secrets: strings(c.secrets, '角色秘密', 0, 8)
  })), 'id', '角色 ID');
  const known = new Set(['player', ...characters.map(c => c.id)]);
  for (const c of characters) for (const r of c.relationships) assert(known.has(r.target), '未知关系角色: ' + r.target);
  return characters;
}
function validateFoundation(v) {
  const locations = unique(arr(v.locations, '地点', 1, 24).map(l => ({ id: ident(l.id, '地点 ID'), name: text(l.name, '地点名', 120), description: text(l.description, '地点设定', 2200), visualPrompt: text(l.visualPrompt, '地点视觉提示', 1800), mood: text(l.mood, '地点情绪', 180) })), 'id', '地点 ID');
  const factions = unique(arr(v.factions, '势力', 0, 16).map(f => ({ id: ident(f.id, '势力 ID'), name: text(f.name, '势力名', 120), description: text(f.description, '势力设定', 1800) })), 'id', '势力 ID');
  return { title: text(v.title, '作品标题', 120), logline: text(v.logline, '一句话梗概', 800), premise: text(v.premise, '完整背景', 16000), style: text(v.style, '风格', 5000),
    assumptions: strings(v.assumptions, '创作补全', 0, 12), themes: strings(v.themes, '主题', 1, 12), worldRules: strings(v.worldRules, '世界规则', 1, 24),
    factions, locations };
}

function validatePlot(v, characters = []) {
  const o = plain(v.outline, '剧情大纲');
  const acts = unique(arr(o.acts, '剧情阶段', 3, 5).map(a => ({ id: ident(a.id, '阶段 ID'), title: text(a.title, '剧情阶段', 160), goal: text(a.goal, '阶段目标', 1000), turningPoint: text(a.turningPoint, '阶段转折', 1200), beats: strings(a.beats, '事件节拍', 2, 12), branchChoices: strings(a.branchChoices, '分支选择', 2, 8), endingSignals: strings(a.endingSignals, '结局信号', 1, 8) })), 'id', '阶段 ID');
  const endings = unique(arr(o.endings, '结局方向', 2, 8).map(e => ({ id: ident(e.id, '结局 ID'), title: text(e.title, '结局名', 160), condition: text(e.condition, '结局条件', 1200), summary: text(e.summary, '结局概要', 1800) })), 'id', '结局 ID');
  const variables = unique(arr(v.variables, '状态变量', 1, 30).map(x => {
    assert(['string', 'number', 'boolean'].includes(x.type) && typeof x.initial === x.type && (x.type !== 'number' || Number.isFinite(x.initial)), '变量初值与类型不匹配: ' + x.key);
    assert(String(x.initial).length <= 1000, '变量初值过长');
    return { key: ident(x.key, '变量键'), type: x.type, initial: x.initial, description: text(x.description, '变量说明', 600) };
  }), 'key', '变量键');
  const variableKeys = new Set(variables.map(v => v.key));
  const planning = JSON.stringify({ acts, endings });
  const undeclared = [...new Set([...planning.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:>=|<=|==|!=|>|<|\+|-)/g)].map(m => m[1]).filter(k => !variableKeys.has(k)))];
  const problems = [];
  if (undeclared.length) problems.push('大纲引用了未声明或大小写错误的变量: ' + undeclared.join(', ') + '；全部比较和增减指标必须与 variables.key 完全一致');
  if (characters.some(c => c.id === 'player')) problems.push('characters 只列 NPC，不得包含 id=player 的玩家角色卡，玩家仅用作关系 target');
  for (const act of acts) if (new Set(act.branchChoices).size < 2 || act.branchChoices.some(c => ['无', '暂无', '无选择', '不适用', 'N/A', 'None'].includes(c.trim()))) problems.push(act.id + ' 必须有两个不同的可玩选择，尾声应放入 endings，不得用“无”填充');
  assert(!problems.length, problems.join('；'));
  return { outline: { acts, endings }, variables };
}
function validateEntries(v, minimum = 8) {
  const entries = unique(arr(v.entries, '世界书条目', minimum, 48).map(e => {
    const constant = bool(e.constant, false, '常驻'), selective = bool(e.selective, false, '辅助过滤');
    const keys = strings(e.keys, '主关键词', constant ? 0 : 1, 24, 120), secondaryKeys = strings(e.secondaryKeys, '辅助关键词', selective ? 1 : 0, 24, 120);
    return { id: ident(e.id, '条目 ID'), keys, secondaryKeys, content: text(e.content, '条目内容', 5000), comment: text(e.comment || '', '条目备注', 500, true),
      position: enumeration(e.position, 'before_character', positions, '插入位置'), depth: int(e.depth, 2, 0, 20, '插入深度'),
      order: int(e.order, 100, -10000, 10000, '插入顺序'), priority: int(e.priority, 10, 0, 100, '预算优先级'), probability: int(e.probability, 100, 0, 100, '激活概率'),
      constant, selective, selectiveLogic: enumeration(e.selectiveLogic, 'and_any', logics, '辅助逻辑'),
      caseSensitive: bool(e.caseSensitive, false, '区分大小写'), matchWholeWords: bool(e.matchWholeWords, false, '完整词匹配'),
      excludeRecursion: bool(e.excludeRecursion, true, '禁止递归激活'), preventRecursion: bool(e.preventRecursion, true, '阻止后续递归'), enabled: bool(e.enabled, true, '启用') };
  }), 'id', '条目 ID');
  return entries;
}
export function validateWorldBook(input) {
  const v = plain(input, '世界书');
  const characters = validateCharacters(v), foundation = validateFoundation(v), plot = validatePlot(v, characters);
  const entries = validateEntries(v);
  const r = v.retrieval ?? {};
  const retrieval = { scanDepth: int(r.scanDepth, 4, 0, 20, '扫描消息数'), budgetChars: int(r.budgetChars, 6000, 500, 20000, '检索字符预算'), maxRecursion: int(r.maxRecursion, 2, 0, 4, '递归层数') };
  return { ...foundation, characters, ...plot, entries, retrieval };
}

export const worldInitialState = book => Object.fromEntries((book?.variables || []).map(v => [v.key, v.initial]));
function matches(key, source, entry) {
  if (!entry.caseSensitive) { key = key.toLocaleLowerCase(); source = source.toLocaleLowerCase(); }
  if (!entry.matchWholeWords) return source.includes(key);
  const word = /[\p{L}\p{N}_]/u;
  for (let at = source.indexOf(key); at >= 0; at = source.indexOf(key, at + 1)) {
    if ((!at || !word.test(source[at - 1])) && (at + key.length === source.length || !word.test(source[at + key.length]))) return true;
  }
  return false;
}
function activated(e, source) {
  if (e.constant) return true;
  if (!e.keys.some(k => matches(k, source, e))) return false;
  if (!e.selective) return true;
  const flags = e.secondaryKeys.map(k => matches(k, source, e));
  return ({ and_any: () => flags.some(Boolean), and_all: () => flags.every(Boolean), not_any: () => !flags.some(Boolean), not_all: () => !flags.every(Boolean) })[e.selectiveLogic]();
}
export function retrieveWorldBook(book, messages = [], seed = 0) {
  if (!book) return { entries: [], activatedIds: [], skippedIds: [], usedChars: 0, budgetChars: 0 };
  const { scanDepth, budgetChars, maxRecursion } = book.retrieval;
  const source = scanDepth ? messages.slice(-scanDepth).join('\n') : '';
  const selected = [], visited = new Set(), skippedIds = [];
  let usedChars = 0, recursion = '';
  for (let pass = 0; pass <= maxRecursion; pass++) {
    const candidates = book.entries.filter(e => e.enabled && !visited.has(e.id) && (!pass || !e.excludeRecursion) && activated(e, pass ? source + '\n' + recursion : source));
    candidates.sort((a, b) => Number(b.constant) - Number(a.constant) || b.priority - a.priority || b.order - a.order || a.id.localeCompare(b.id));
    if (!candidates.length) break;
    for (const e of candidates) {
      visited.add(e.id);
      const roll = parseInt(hash(String(seed) + ':' + e.id).slice(0, 8), 16) / 4294967296 * 100;
      if (roll >= e.probability) continue;
      const cost = e.content.length + 1;
      if (usedChars + cost > budgetChars) { skippedIds.push(e.id); continue; }
      selected.push(e); usedChars += cost;
      if (!e.preventRecursion) recursion += '\n' + e.content;
    }
  }
  selected.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return { entries: selected.map(e => ({ id: e.id, content: e.content, position: e.position, depth: e.depth })), activatedIds: selected.map(e => e.id), skippedIds, usedChars, budgetChars };
}

export function buildStoryContext(project, state, action, seed) {
  const recent = state.frames.slice(-10).map(f => ({ action: f.action, scene: f.scene }));
  const messages = state.frames.flatMap(f => [f.action, f.scene.location + '\n' + f.scene.lines.map(l => (project.characters.find(c => c.id === l.speaker)?.name || l.speaker) + ': ' + l.text).join('\n')]).concat(action);
  const lore = retrieveWorldBook(project.worldbook, messages, seed);
  const section = position => lore.entries.filter(e => e.position === position).map(e => e.content);
  const history = [...recent, { playerAction: action }];
  const conversation = [];
  for (let i = 0; i <= history.length; i++) {
    const inserted = lore.entries.filter(e => e.position === 'at_depth' && Math.max(0, history.length - e.depth) === i);
    if (inserted.length) conversation.push({ lore: inserted.map(e => e.content) });
    if (i < history.length) conversation.push(history[i]);
  }
  return { lore, prompt: JSON.stringify({
    beforeCharacter: section('before_character'), world: { title: project.title, premise: project.premise, style: project.style, characters: project.characters },
    afterCharacter: section('after_character'), beforeAuthor: section('before_author'),
    authorPlan: project.worldbook ? { outline: project.worldbook.outline, variables: project.worldbook.variables, instruction: '大纲是作者规划，不是已发生事实；按当前阶段渐进揭露秘密。选择条件为规划文本，不代表引擎已判定。玩家可合理偏离规划。' } : null,
    afterAuthor: section('after_author'), state: { ...worldInitialState(project.worldbook), ...state.state },
    establishedBeginning: state.frames.slice(0, 2).map(f => f.scene), conversation, variationSeed: seed
  }) };
}


// Generate only one bounded section at a time. Completed sections are immutable
// context for subsequent calls; a failed section never replaces the user's draft.
const WORLD_BOOK_STAGES = [
  { id: 'foundation', label: '背景与地点', keys: ['title', 'logline', 'premise', 'style', 'assumptions', 'themes', 'worldRules', 'factions', 'locations'], instruction: '仅填写背景与地点。背景约 300–500 字，规则 3–6 条、势力 1–3 个、地点 3–6 个，每个描述不超过 120 字。不要提前输出人物、大纲或条目。', validate: validateFoundation },
  { id: 'characters', label: '人物关系', keys: ['characters'], instruction: '仅填写人物，默认 2–4 位 NPC。沿用已确定的世界，不增加矛盾设定。关系目标必须在本次 characters 中或为 player；禁止生成 player 角色。参考当前作品时保留已有角色 ID 和身份。每个 description 不超过 200 字。', validate: value => { const characters = validateCharacters(value); assert(!characters.some(c => c.id === 'player'), 'characters 只列 NPC，不得包含 id=player'); } },
  { id: 'plot', label: '剧情与变量', keys: ['variables', 'outline'], instruction: '仅填写变量与剧情，先声明 2–6 个变量，再写 3 个可玩阶段和 2–4 个结局。所有条件只引用本次声明的变量。每阶段 3 个简短节拍、2 个不同选择；每段描述不超过 120 字。已确定人物与世界不得改写。', validate: validatePlot },
  { id: 'entries_1', label: '世界书条目（上）', keys: ['entries'], instruction: '仅填写前 5 条世界书：核心规则、公开世界事实、主要地点。每条 content 80–150 字。最多 2 条常驻，不新增设定。后续请求会填写另 5 条，本次恰好 5 条。', entries: true },
  { id: 'entries_2', label: '世界书条目（下）', keys: ['entries'], instruction: '仅填写后 5 条世界书：人物、冲突、秘密及揭露条件。每条 content 80–150 字。全部关键词激活，不重复已确定的条目及 ID，不新增设定。本次恰好 5 条。', entries: true }
];

export async function generateWorldBook(config, context, prompt, options = {}) {
  assert(config.provider !== 'demo', '世界书生成需要真实文字模型，请在连接设置中选择 pi 或 API');
  const skill = await readFile(new URL('../skills/gal-worldbook/SKILL.md', import.meta.url), 'utf8');
  const request = { creativePrompt: text(prompt, '创意提示', 5000), currentProject: context ? { title: context.title, premise: context.premise, style: context.style, characters: context.characters, existingOutline: context.worldbook?.outline } : null };
  const invoke = options.generate || generate;
  const modelConfig = { ...config, maxTokens: Math.max(config.maxTokens || 4096, 16384) };
  const book = {}, stages = [];
  let lastResult;
  for (const stage of WORLD_BOOK_STAGES) {
    const template = Object.fromEntries(stage.keys.map(key => [key, WORLD_BOOK_TEMPLATE[key]]));
    const schema = { type: 'object', properties: Object.fromEntries(stage.keys.map(key => [key, structuredClone(WORLD_BOOK_SCHEMA.properties[key])])), required: stage.keys, additionalProperties: false };
    if (stage.entries) Object.assign(schema.properties.entries, { minItems: 5, maxItems: 5 });
    const system = skill + '\n当前采用分段填写，完整世界书由程序组装；当前段指令和字段契约优先于全文数量要求。' +
      '\n严格按当前固定模板填写，不增删字段，只输出当前段的完整 JSON 对象。不要重述已确定内容。正文引用使用「」，JSON 边界使用标准双引号。输出紧凑 JSON，不用缩进和空白填充。\n当前段：' + stage.instruction + '\n当前固定模板：' + JSON.stringify(template);
    let repair = null;
    const attempts = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      options.signal?.throwIfAborted();
      let result;
      // Transport/auth failures must propagate; only model truncation or invalid
      // output is retried. Never send a truncated document back as a huge prompt.
      try {
        result = await invoke(modelConfig, system, JSON.stringify({ ...request, stage: stage.id, established: book, ...(repair || {}) }), { ...options, feature:'worldbook', jsonSchema: schema });
      } catch (error) {
        if (error.code !== 'MODEL_OUTPUT_TRUNCATED') throw error;
        attempts.push({ outcome: 'truncated', usage: error.usage || {}, finishReason: error.finishReason });
        if (attempt) throw new AppError('世界书“' + stage.label + '”分段生成仍被截断（每次上限 ' + modelConfig.maxTokens + ' tokens，已重试一次）。请检查模型实际输出限制或推理预算；已有草稿未改动。', 502);
        repair = { repairError: '上一请求达到输出上限。只生成当前段，正文篇幅减半，简洁填写全部必填字段，不输出推理、解释、重复内容或空白填充。' };
        continue;
      }
      let value;
      try {
        value = JSON.parse(result.text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/, ''));
        validateWorldBookTemplate(value, schema, stage.id);
        if (stage.entries) validateEntries({ entries: [...(book.entries || []), ...value.entries] }, 0);
        else stage.validate(value);
        if (stage.id === 'characters' && context) for (const c of context.characters || []) assert(value.characters.some(v => v.id === c.id && v.name === c.name), '参考作品中的角色 ID/姓名不得丢失或更改: ' + c.id);
      } catch (error) {
        attempts.push({ outcome: 'invalid', usage: result.usage || {}, error: error.message });
        if (attempt) throw new AppError('世界书“' + stage.label + '”校验失败（已修复一次）：' + error.message, 502);
        repair = { repairError: error.message, invalidOutput: result.text.slice(0, 24000) };
        continue;
      }
      if (stage.entries) book.entries = [...(book.entries || []), ...value.entries];
      else Object.assign(book, value);
      attempts.push({ outcome: 'complete', usage: result.usage || {} });
      lastResult = result;
      stages.push({ id: stage.id, label: stage.label, attempts });
      break;
    }
  }
  const worldbook = validateWorldBook(validateWorldBookTemplate(book));
  const repaired = stages.some(stage => stage.attempts.length > 1);
  return { worldbook, provenance: { ...WORLD_BOOK_SKILL, skillHash: hash(skill), templateHash: hash(WORLD_BOOK_TEMPLATE), outputFormat: config.provider === 'openai-chat' ? 'json_schema' : 'fixed_template', generationMode: 'staged', maxTokens: modelConfig.maxTokens, provider: lastResult.provider, model: lastResult.model, usage: { stages }, repaired, repairReason: repaired ? stages.filter(s => s.attempts.length > 1).map(s => s.label + ': ' + (s.attempts[0].error || '输出截断')).join('；') : null, createdAt: new Date().toISOString() } };
}
