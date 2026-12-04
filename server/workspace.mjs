import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export async function ffmpegCandidates() {
  let local;
  try { local = JSON.parse(await readFile(new URL('../workspace.local.json', import.meta.url), 'utf8')).ffmpegPath; } catch {}
  return [...new Set([process.env.GAL_STUDIO_FFMPEG, process.env.FFMPEG_PATH, local, 'ffmpeg']
    .filter(value => typeof value === 'string' && value.length > 0 && value.length < 4096))];
}

export async function workspaceOptions(appRoot, env = process.env) {
  let config = {};
  try { config = JSON.parse(await readFile(join(appRoot, 'workspace.local.json'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('workspace.local.json 无法读取，请检查工作区配置：' + error.message); }
  const dataDir = env.GAL_STUDIO_DATA_DIR || config.dataDir || '.data';
  const port = Number(env.PORT || config.port || 4310);
  const authDir=env.GAL_STUDIO_AUTH_DIR||config.authDir||'config/auth';
  if(typeof authDir!=='string'||!authDir.trim())throw new Error('认证目录配置无效');
  if (typeof dataDir !== 'string' || !dataDir.trim() || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('工作区目录或端口配置无效');
  return { dataDir: resolve(appRoot, dataDir), authDir:resolve(appRoot,authDir), port };
}
