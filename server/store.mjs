import { mkdir, readFile, writeFile, rename, readdir, access, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { id, safeId, assert, AppError } from './util.mjs';
export class Store {
  constructor(root) { this.root = resolve(root); this.locks = new Map(); }
  async init() { for (const dir of ['', 'projects', 'workflows', 'jobs', 'assets', 'pi-run']) await mkdir(join(this.root, dir), { recursive: true }); }
  file(group, key) { assert(['projects', 'workflows', 'jobs'].includes(group), '无效的数据分组'); return join(this.root, group, safeId(key) + '.json'); }
  async readJson(path, fallback) { try { return JSON.parse(await readFile(path, 'utf8')); } catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; if (error.code === 'ENOENT') throw new AppError('资源不存在', 404); throw error; } }
  async atomic(path, data) {
    const temp = path + '.' + id() + '.tmp', body = JSON.stringify(data, null, 2);
    // Windows 上杀软和索引器会短暂打开临时文件或目标文件，写入与改名都会闪断 EPERM；
    // 退避重试，别让一次偶发占用变成丢数据或永远停在 running 的任务记录。
    const retrying = async attempt => {
      if (attempt >= 50) return false;
      await new Promise(r => setTimeout(r, Math.min(50, 2 * attempt)));
      return true;
    };
    for (let attempt = 1; ; attempt++) {
      try { await writeFile(temp, body, { encoding: 'utf8', mode: 0o600 }); break; }
      catch (error) { if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || !(await retrying(attempt))) { await rm(temp, { force: true }).catch(() => {}); throw error; } }
    }
    for (let attempt = 1; ; attempt++) {
      try { await rename(temp, path); return; }
      catch (error) { if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || !(await retrying(attempt))) { await rm(temp, { force: true }).catch(() => {}); throw error; } }
    }
  }
  async get(group, key) { return this.readJson(this.file(group, key)); }
  async put(group, value) { await this.atomic(this.file(group, value.id), value); return value; }
  async list(group) { const names = (await readdir(join(this.root, group))).filter(n => n.endsWith('.json')); return Promise.all(names.map(n => this.readJson(join(this.root, group, n)))); }
  async lock(key, work) {
    const previous = this.locks.get(key) || Promise.resolve();
    const next = previous.catch(() => {}).then(work); this.locks.set(key, next);
    try { return await next; } finally { if (this.locks.get(key) === next) this.locks.delete(key); }
  }
  async transaction(projectId, expectedRevision, work) {
    return this.lock('project:' + safeId(projectId), async () => {
      const p = await this.get('projects', projectId);
      if (expectedRevision !== undefined) assert(p.revision === expectedRevision, '项目已更新，请刷新后重试', 409);
      const result = await work(p); p.revision++; p.updatedAt = new Date().toISOString(); await this.put('projects', p);
      return { project: p, result };
    });
  }
  async hasAsset(filename) { try { await access(join(this.root, 'assets', filename)); return true; } catch { return false; } }
}
