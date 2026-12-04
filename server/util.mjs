import { createHash, randomUUID } from 'node:crypto';
export class AppError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
export const id = () => randomUUID();
export const hash = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
export const clone = value => structuredClone(value);
// Explicit UI credentials (including a deliberate clear) take effect immediately.
export const connectionKey = (config, envName) => config.apiKeyConfigured || config.apiKey ? config.apiKey || '' : process.env[envName] || '';
export function assert(ok, message, status = 400) { if (!ok) throw new AppError(message, status); }
export function text(value, name, max = 12000, optional = false) {
  if (optional && (value === undefined || value === null)) return '';
  assert(typeof value === 'string' && value.length <= max && (optional || value.trim().length > 0), name + ' 不能为空或超过 ' + max + ' 字符');
  return value.trim();
}
export function safeId(value) { assert(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value), '无效的资源 ID'); return value; }
export function endpoint(value) { let u; try { u = new URL(value); } catch { throw new AppError('服务地址必须是完整的 http(s) URL'); } assert(['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && !u.search && !u.hash, '不允许此服务地址'); return u.href.replace(/\/$/, ''); }
export function redact(message) { return String(message).replace(/(Bearer\s+)[^\s"']+/gi, '$1[redacted]').replace(/(api[_-]?key[=:]\s*)[^\s&,"']+/gi, '$1[redacted]').slice(0, 900); }
export async function fetchJson(url, options = {}, timeout = 30000) {
  let response;
  try { response = await fetch(url, { ...options, signal: timeout===0?options.signal:options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout) }); }
  catch (error) { if (error.name === 'AbortError' || error.name === 'TimeoutError') throw new AppError('连接外部服务超时：' + new URL(url).host, 504); throw new AppError('连接外部服务失败：' + new URL(url).host + '（' + redact(error.message) + '）', 502); }
  const raw = await response.text();
  if (!response.ok) { const error=new AppError('服务返回 HTTP ' + response.status + ': ' + redact(raw), 502);error.upstreamStatus=response.status;error.retryAfter=response.headers.get('retry-after');throw error; }
  try { return JSON.parse(raw); } catch { throw new AppError('服务返回的内容不是 JSON', 502); }
}
export const jsonHeaders = { 'Content-Type': 'application/json' };
export const MEDIA_KINDS = ['background', 'cg', 'portrait', 'bgm', 'sfx', 'voice', 'ui', 'video'];
export const MIME = { '.mp4':'video/mp4', '.webm':'video/webm', '.psd':'image/vnd.adobe.photoshop', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.m4a': 'audio/mp4' };
