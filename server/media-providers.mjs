import { setTimeout as delay } from 'node:timers/promises';
import { assert, endpoint, text, safeId, AppError, MIME, MEDIA_KINDS } from './util.mjs';

const kinds = { image: ['background', 'cg', 'portrait', 'ui'], video: ['video'], voice: ['voice'], sfx: ['sfx'], bgm: ['bgm'] };
const object = (v, name) => { assert(v && typeof v === 'object' && !Array.isArray(v), name + '必须是 JSON 对象'); return v; };
const pathPattern = /^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)*$/;
export function valueAt(value, path) {
  if (!path) return value;
  assert(pathPattern.test(path) && !path.split('.').some(k => ['__proto__', 'constructor', 'prototype'].includes(k)), '响应字段路径无效');
  return path.split('.').reduce((v, k) => v != null && Object.hasOwn(Object(v), k) ? v[k] : undefined, value);
}
export function jsonObject(value, name) {
  object(value, name); assert(JSON.stringify(value).length <= 32000, name + '过大');
  function visit(v, depth = 0) {
    assert(depth < 20, name + '嵌套过深');
    if (v && typeof v === 'object') for (const [k, child] of Object.entries(v)) {
      assert(!['__proto__', 'constructor', 'prototype'].includes(k) && !/^(api[_-]?key|authorization|token|secret|password)$/i.test(k), name + '中不能放密钥；请使用认证字段或私密请求头'); visit(child, depth + 1);
    }
  }
  visit(value); return structuredClone(value);
}
export function validatePrivateHeaders(input) {
  object(input, '私密请求头'); assert(Object.keys(input).length <= 30, '请求头过多');
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    assert(/^[a-zA-Z0-9-]+$/.test(key) && !/^(host|cookie|content-length|connection|transfer-encoding)$/i.test(key), '不允许的请求头');
    assert(typeof value === 'string' && value.length <= 5000 && !/[\r\n]/.test(value), '请求头值无效'); result[key] = value;
  }
  return result;
}
export function validateMediaSettings(input, previous = {}, adapters = {}) {
  object(input, '媒体配置'); const profiles = input.profiles ?? previous.profiles ?? [];
  assert(Array.isArray(profiles) && profiles.length <= 40, '最多保存 40 个媒体 API'); const seen = new Set();
  const normalized = profiles.map(raw => {
    object(raw, '媒体 API'); const id = safeId(raw.id); assert(!seen.has(id), 'API ID 重复'); seen.add(id);
    const old = previous.profiles?.find(p => p.id === id) || {};
    const preset = Object.hasOwn(adapters,raw.protocol) && adapters[raw.protocol].preset;
    if (!preset && old.protocol === raw.protocol && old.id) return structuredClone(old);
    assert(preset && typeof raw.protocol === 'string', '请先安装对应媒体协议插件', 409);
    const modality = raw.modality || preset.modality; assert(kinds[modality] && (!preset.modality || preset.modality === modality), '媒体类型和协议不一致');
    const p = { id, name: text(raw.name, 'API 名称', 120), protocol: raw.protocol, modality, baseUrl: endpoint(raw.baseUrl), model: text(raw.model || '', '模型 ID', 300, true), voice: text(raw.voice || '', '音色 ID', 200, true) };
    for (const [key, fallback, min, max] of [['timeoutMs', 600000, 1000, 3600000], ['pollMs', 3000, 250, 60000]]) {
      p[key] = raw[key] ?? fallback; assert(Number.isInteger(p[key]) && p[key] >= min && p[key] <= max, key + '超出范围');
    }
    p.apiKey = raw.clearApiKey ? '' : text(raw.apiKey || old.apiKey || '', 'API Key', 5000, true);
    p.apiKeyEnv = text(raw.apiKeyEnv || '', '环境变量名称', 120, true); assert(!p.apiKeyEnv || /^[A-Za-z_][A-Za-z0-9_]*$/.test(p.apiKeyEnv), '环境变量名称无效');
    p.headers = raw.clearHeaders ? {} : raw.headers === undefined ? (old.headers || {}) : validatePrivateHeaders(raw.headers);
    p.authHeader = text(raw.authHeader ?? (preset.authHeader || 'Authorization'), '认证请求头', 100, true);
    if (p.authHeader) validatePrivateHeaders({ [p.authHeader]: '' });
    p.authScheme = text(raw.authScheme ?? (p.authHeader.toLowerCase() === 'authorization' ? preset.authScheme ?? 'Bearer' : ''), '认证前缀', 40, true);
    assert(!/[\r\n]/.test(p.authScheme), '认证前缀无效');
    p.params = jsonObject(raw.params || {}, '额外参数');
    if (raw.requestTemplate) p.requestTemplate = jsonObject(raw.requestTemplate, '请求模板');
    for (const key of ['requestPath', 'pollPath', 'resultPath']) {
      p[key] = text(raw[key] || '', key, 1000, true);
      if (p[key]) { assert(p[key].startsWith('/') && !p[key].startsWith('//') && !/[?#\\]/.test(p[key]), key + '应为相对路径，不含查询或凭据'); apiUrl(p, p[key]); }
    }
    for (const key of ['responsePath', 'taskIdPath', 'statusPath']) { p[key] = text(raw[key] || '', key, 300, true); if (p[key]) valueAt({}, p[key]); }
    p.outputEncoding = raw.outputEncoding || 'url'; assert(['url', 'base64', 'binary'].includes(p.outputEncoding), '输出编码无效');
    p.mime = raw.mime || ({ image: 'image/png', video: 'video/mp4' }[modality] || 'audio/mpeg');
    assert(Object.values(MIME).includes(p.mime) && p.mime.startsWith(modality === 'image' ? 'image/' : modality === 'video' ? 'video/' : 'audio/') && p.mime !== 'image/svg+xml', '输出 MIME 无效');
    for (const [key, fallback] of [['successStates', ['succeeded', 'completed', 'SUCCEEDED', 'COMPLETED']], ['failureStates', ['failed', 'error', 'cancelled', 'canceled', 'FAILED', 'CANCELED']]]) {
      p[key] = raw[key] ?? fallback; assert(Array.isArray(p[key]) && p[key].length <= 20 && p[key].every(s => typeof s === 'string' && s.length <= 80), '任务状态列表无效');
    }
    adapters[p.protocol]?.validate?.(p, raw);
    return p;
  });
  const assignments = {};
  for (const kind of MEDIA_KINDS) { const selected = input.assignments?.[kind] ?? previous.assignments?.[kind] ?? ''; assert(typeof selected === 'string', '默认 API 无效'); if (selected) assert(normalized.some(p => p.id === selected), '默认 API 不存在：' + kind); assignments[kind] = selected; }
  return { profiles: normalized, assignments };
}
export function publicMediaSettings(media = {}) {
  return { profiles: (media.profiles || []).map(({ apiKey, headers, ...p }) => ({ ...p, hasApiKey: !!(apiKey || (p.apiKeyEnv && process.env[p.apiKeyEnv])), hasHeaders: !!Object.keys(headers || {}).length })), assignments: media.assignments || {} };
}
export function mediaWorkflows(media = {}, adapters = {}) {
  return (media.profiles || []).filter(p=>Object.hasOwn(adapters,p.protocol)).map(p => ({ id: 'api-' + p.id, name: p.name + ' · API', kind: kinds[p.modality][0], supportedKinds: kinds[p.modality], backend: 'api', bindings: [], controls: adapters[p.protocol]?.imageSizeControls ? ['width','height'].map(input => ({input,type:'number',min:64,max:4096,step:64,value:p.params[input] || 1024})) : [], graph: {} }));
}
export function mediaProfile(media, workflowId) { return media?.profiles?.find(p => 'api-' + p.id === workflowId); }
export function profileSnapshot({ apiKey, headers, hasApiKey, hasHeaders, ...profile }) { return structuredClone(profile); }
export function apiUrl(profile, path) {
  const base = endpoint(profile.baseUrl), url = new URL(base + path);
  assert(url.origin === new URL(base).origin && !url.username && !url.password && !url.hash, 'API 路径不能离开配置的服务'); return url.href;
}
function authHeaders(p) {
  const headers = new Headers(p.headers || {}), key = (p.apiKeyEnv && process.env[p.apiKeyEnv]) || p.apiKey;
  if (key && p.authHeader) headers.set(p.authHeader, (p.authScheme ? p.authScheme + ' ' : '') + key);
  return headers;
}
export function renderTemplate(value, vars) {
  if (typeof value === 'string') {
    const exact = /^\{\{([A-Za-z][A-Za-z0-9_]*)\}\}$/.exec(value);
    const get = key => { assert(Object.hasOwn(vars, key), '未知模板变量：' + key); return vars[key]; };
    return exact ? get(exact[1]) : value.replace(/\{\{([A-Za-z][A-Za-z0-9_]*)\}\}/g, (_, key) => String(get(key)));
  }
  if (Array.isArray(value)) return value.map(v => renderTemplate(v, vars));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renderTemplate(v, vars)])); return value;
}
const MAX_BYTES = 100 * 1024 * 1024;
async function readBounded(response, max = MAX_BYTES) {
  assert(Number(response.headers.get('content-length') || 0) <= max, '媒体响应超过大小限制', 502);
  let size = 0; const chunks = [];
  for await (const chunk of response.body) { size += chunk.length; assert(size <= max, '媒体响应超过大小限制', 502); chunks.push(chunk); }
  assert(size, '媒体服务返回空文件', 502); return Buffer.concat(chunks);
}
async function request(p, url, { body, signal, method = 'GET', adapter } = {}) {
  // Never forward credentials to a URL supplied by a different origin or a redirect.
  assert(new URL(url).origin === new URL(p.baseUrl).origin, '远端任务地址与 API 服务不一致');
  const headers = authHeaders(p), form = body instanceof FormData;
  for (const [key,value] of Object.entries(adapter?.headers || {})) headers.set(key,value);
  if (body && !form) headers.set('Content-Type', 'application/json');
  if (form) headers.delete('Content-Type');
  let response;
  try { response = await fetch(url, { method, headers, body: body ? form ? body : JSON.stringify(body) : undefined, signal, redirect: 'error' }); }
  catch { throw new AppError(signal?.aborted ? '媒体请求已取消或超时；提交结果未知时请先检查服务商控制台' : '连接媒体服务失败，请检查地址、网络和认证', 502); }
  if (!response.ok) { await response.body?.cancel(); throw new AppError('媒体服务返回 HTTP ' + response.status + '；请检查服务商的模型、额度和参数', 502); }
  if (!(response.headers.get('content-type') || '').includes('json')) return { bytes: await readBounded(response), mime: response.headers.get('content-type')?.split(';')[0] };
  try { return JSON.parse((await readBounded(response, 140 * 1024 * 1024)).toString('utf8')); } catch (error) { if (error instanceof AppError) throw error; throw new AppError('媒体服务返回无效 JSON', 502); }
}
export function buildMediaRequest(p, v, adapter) {
  assert(adapter, '请先安装对应媒体协议插件',409);
  const prompt = v.prompt + (v.negative ? '\nAvoid: ' + v.negative : ''), vars = { ...v, prompt, model: p.model, voice: p.voice, reference: v.reference || '', width: v.width || 1024, height: v.height || 1024, duration: v.durationSeconds || 5, lyrics: v.lyrics || '', caption: v.caption || '', seed: v.seed ?? 0 };
  if (adapter.templateInputs) {
    for (const [field, variable] of [['reference','reference'],['lyrics','lyrics'],['durationSeconds','duration']]) if (v[field]) assert(p.requestTemplate && JSON.stringify(p.requestTemplate).includes('{{'+variable+'}}'), '请在请求模板中映射 '+variable+'，避免丢失本次输入');
  }
  if(v.reference)assert(adapter.references,'此接口不支持参考素材');
  if(v.lyrics)assert(adapter.lyrics,'此接口不支持歌词输入');
  return adapter.build(p,v,{prompt,vars});
}
function outputFrom(p, data, adapter) {
  if (adapter?.rawOutput) return adapter.output(p,data);
  if (data.bytes) return data;
  if (p.responsePath) return { value: valueAt(data, p.responsePath), encoding: p.outputEncoding, mime: p.mime };
  if (adapter?.output) return adapter.output(p,data);
  throw new AppError('媒体服务没有返回预期的二进制文件或已配置的响应字段', 502);
}
async function download(p, output, signal) {
  let { bytes, mime, value, encoding } = output;
  if (!bytes) {
    assert(typeof value === 'string' && value.length, '媒体结果字段为空，请检查响应字段映射或内容过滤', 502);
    const data = /^data:([^;,]+);base64,(.+)$/s.exec(value);
    if (data) { mime = data[1]; value = data[2]; encoding = 'base64'; }
    if (encoding === 'base64') { assert(value.length <= MAX_BYTES * 4 / 3 + 4 && /^[A-Za-z0-9+/\s]*={0,2}$/.test(value), '媒体 Base64 无效或过大', 502); bytes = Buffer.from(value, 'base64'); }
    else {
      let url; try { url = new URL(value); } catch { throw new AppError('媒体下载地址无效', 502); }
      assert(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password, '媒体下载地址无效', 502);
      // Signed CDN URLs need no provider credentials. Do not leak custom auth headers.
      let response; try { response = await fetch(url, { signal, redirect: 'follow' }); } catch { throw new AppError('媒体下载失败，可重试查询原任务', 502); }
      if (!response.ok) { await response.body?.cancel(); throw new AppError('媒体下载失败 HTTP ' + response.status, 502); }
      mime = response.headers.get('content-type')?.split(';')[0] || mime; bytes = await readBounded(response);
    }
  }
  if (!mime || mime === 'application/octet-stream') mime = p.mime;
  const ext = Object.keys(MIME).find(e => MIME[e] === mime && !['.svg', '.psd'].includes(e));
  const prefix = p.modality === 'image' ? 'image/' : p.modality === 'video' ? 'video/' : 'audio/';
  assert(ext && mime.startsWith(prefix) && bytes.length && bytes.length <= MAX_BYTES, '返回素材格式与所选类型不匹配', 502);
  return { bytes, mime, ext };
}
export async function generateMedia(p, params, { signal, remote, onRemote, onRemoteFailed, adapter } = {}) {
  assert(adapter,'请先安装对应媒体协议插件',409);
  if (remote?.output) return download(p, remote.output, signal);
  let data;
  if (!remote) {
    const r = buildMediaRequest(p, params, adapter); data = await request(p, r.url, { method: 'POST', body: r.body, signal, adapter });
    const taskId = valueAt(data, p.taskIdPath || adapter.taskIdPath || 'id');
    if (adapter.poll || p.pollPath) {
      assert(typeof taskId === 'string' && taskId.length <= 500, '服务未返回任务 ID；请先检查控制台，避免重复提交', 502);
      remote = { id: taskId, ...adapter.receipt?.(data) };
      await onRemote?.(remote);
    }
  }
  if (remote) {
    const suffix = path => path.replaceAll('{id}', encodeURIComponent(remote.id));
    const statusUrl = p.pollPath ? apiUrl(p, suffix(p.pollPath)) : adapter.poll(p,remote);
    while (true) {
      signal?.throwIfAborted(); data = await request(p, statusUrl, { signal,adapter });
      const status = valueAt(data, p.statusPath || 'status');
      if (p.failureStates.includes(status)) { await onRemoteFailed?.(); throw new AppError('远端生成任务失败或被取消；重试将创建新任务', 502); }
      if (p.successStates.includes(status)) break;
      assert(typeof status === 'string', '服务未返回任务状态，请检查状态字段映射', 502);
      await delay(p.pollMs, undefined, { signal });
    }
    if (adapter.result || p.resultPath) data = await request(p, p.resultPath ? apiUrl(p, suffix(p.resultPath)) : adapter.result(remote), { signal,adapter });
  }
  const output = outputFrom(p, data, adapter);
  // Synchronous URL/base64 responses can also fail at the download stage. Keep the
  // private receipt before downloading; never put signed URLs into project assets.
  if (!remote && !output.bytes) await onRemote?.({ id: 'sync-result', output });
  return download(p, output, signal);
}

export const mediaHost = {assert, endpoint, apiUrl, request, renderTemplate, MIME};

export function mediaUsage(profile, {signal, adapter} = {}) {
  assert(adapter?.usage, '请安装支持额度查询的媒体插件', 409);
  return adapter.usage(profile,signal || AbortSignal.timeout(20000));
}
