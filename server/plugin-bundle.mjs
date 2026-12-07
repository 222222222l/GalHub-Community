import {Script} from 'node:vm';
import {spawnSync} from 'node:child_process';
import {assert} from './util.mjs';
import {checkGameplay} from './gameplay-modules.mjs';

export const bundleLimit = 32 * 1024 * 1024;
export const semver = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:(?:0|[1-9]\d*|\d*[a-zA-Z-][\da-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][\da-zA-Z-]*))*))?(?:\+[a-zA-Z\d-]+(?:\.[a-zA-Z\d-]+)*)?$/;
const reservedIds = new Set('project-mcp locale-ja locale-zh-tw locale-ko studio-assistant prompt-enhancer live2d-studio native-portrait-crop image-refinery media-trim signal-calibration investigation-puzzle light-slg turn-holdout openai-media gemini-media novelai elevenlabs fal replicate runway custom-media'.split(' '));
const reservedCaps = new Set('project.mcp studio.locale.ja studio.locale.zh-tw studio.locale.ko studio.assistant prompt.enhance live2d.author portrait.crop asset.image-edit asset.media-trim'.split(' '));
export function checkIdentity(id, version, capabilities, format, official) {
  assert(typeof id === 'string' && /^[a-z0-9][a-z0-9-]{1,47}$/.test(id) && !['constructor','prototype'].includes(id), '插件 ID 无效');
  assert(typeof version === 'string' && version.length <= 100 && semver.test(version), '插件版本号无效');
  assert(Array.isArray(capabilities) && capabilities.length && capabilities.length <= 12 && new Set(capabilities).size === capabilities.length && capabilities.every(cap => typeof cap === 'string' && /^[a-z][a-z0-9.-]{1,100}$/.test(cap)), '插件能力 ID 无效');
  assert(official === true || !(reservedIds.has(id) || capabilities.some(cap => reservedCaps.has(cap)) || format === 'asset-processor/v1'), '第三方插件不能使用官方保留的插件 ID、能力或格式');
}
export function pluginCategory(capabilities) {
  const ids = capabilities.map(cap => typeof cap === 'string' ? cap : cap.id);
  for (const [name, prefix] of [['gameplay',/^gameplay\./],['asset',/^(asset|portrait)\./],['media',/^media\./],['authoring',/^(studio|prompt|live2d|authoring|project)\./]]) if (ids.some(id => prefix.test(id))) return name;
  return 'other';
}
export function githubRepo(value) {
  const match = typeof value === 'string' && /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})\/?$/.exec(value);
  const repo = match && match[2].replace(/\.git$/, '');
  assert(repo && !['.','..'].includes(repo), '请填写有效的 GitHub 仓库地址');
  return `https://github.com/${match[1]}/${repo}`;
}
function safePath(path) {
  return typeof path === 'string' && path.length <= 240 && !['manifest.json','.galhub-meta.json'].includes(path) && path.split('/').every(part => /^[\w.-]+$/.test(part) && !part.endsWith('.') && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part));
}
export function validateBundle(raw, official = false) {
  assert(typeof raw === 'string' && raw && Buffer.byteLength(raw) <= bundleLimit, '插件包为空或超过 32 MiB');
  let pack;
  try { pack = JSON.parse(raw); } catch { assert(false, '插件包 JSON 无效'); }
  const {manifest, source, assets = {}} = pack || {};
  assert(manifest && typeof manifest.name === 'string' && manifest.name.trim() && manifest.name.length <= 120 && manifest.engineApiVersion === 1 && Array.isArray(manifest.capabilities), '插件清单或接口版本无效');
  checkIdentity(manifest.id, manifest.version, manifest.capabilities.map(cap => cap?.id), manifest.format, official);
  assert(official || !manifest.capabilities.some(cap => cap.assetNode), '素材处理入口仅限官方插件');
  assert(assets && typeof assets === 'object' && !Array.isArray(assets) && Object.keys(assets).length <= 2048, '插件资源清单无效');
  for (const [path, data] of Object.entries(assets)) assert(safePath(path) && typeof data === 'string' && Buffer.from(data,'base64').toString('base64') === data, '资源路径或 Base64 内容无效');
  assert(manifest.assets === undefined || Array.isArray(manifest.assets) && manifest.assets.every(path => safePath(path) && Object.hasOwn(assets,path)), '插件声明的资源不存在');
  assert(manifest.platforms === undefined || Array.isArray(manifest.platforms) && manifest.platforms.every(value => typeof value === 'string'), '插件平台声明无效');
  const gameplay = manifest.format === 'gameplay/v1';
  let gameplayPlayer;
  for (const cap of manifest.capabilities) if (gameplay || cap.gameplay || cap.runtime === 'package/v1') {
    assert(gameplay && cap.gameplay && (cap.runtime!=='package/v1'||cap.gameplay.runtime==='package/v1'), '玩法格式与能力不匹配');
    try { checkGameplay(cap); } catch { assert(false,'玩法能力声明无效'); }
  }
  if (manifest.capabilities.some(cap => cap.gameplay?.runtime === 'package/v1') || pack.playerSource !== undefined || Object.hasOwn(assets,'player.mjs')) {
    const player = pack.playerSource ?? Buffer.from(assets['player.mjs'] || '', 'base64').toString('utf8');
    assert(gameplay && typeof player === 'string' && Buffer.byteLength(player) <= 256*1024 && /^export default function [A-Za-z][\w]*\(/.test(player) && !/<\/script/i.test(player), '玩法播放器入口无效');
    if (assets['player.mjs'] !== undefined) assert(Buffer.from(assets['player.mjs'],'base64').equals(Buffer.from(player)), '播放器内容不一致');
    gameplayPlayer = player.slice('export default '.length).trim();
    try { new Script('('+gameplayPlayer+'\n)'); } catch { assert(false,'玩法播放器语法无效'); }
  }
  if (!gameplay || source !== undefined) {
    assert(typeof source === 'string' && source.trim(), '插件缺少模块源码');
    assert(spawnSync(process.execPath,['--input-type=module','--check'],{input:source,stdio:['pipe','ignore','ignore'],timeout:8000,windowsHide:true}).status === 0,'插件模块语法无效');
  }
  return {manifest, source, assets, gameplayPlayer};
}
