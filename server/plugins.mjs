import {recordPluginUse, assertPluginUnused} from './plugin-usage.mjs';
import {createGameplayVersions} from './gameplay-versions.mjs';
import {bundleLimit, validateBundle, pluginCategory, semver} from './plugin-bundle.mjs';
import {publicCommunityLink} from './community.mjs';
import {normalizePluginPresentation, readPluginPresentation} from './plugin-presentation.mjs';
import {checkGameplay, checkGameplayRemoval} from './gameplay-modules.mjs';
import {mkdir, readFile, readdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mediaHost} from './media-providers.mjs';
import {AppError, assert, hash, MEDIA_KINDS} from './util.mjs';
import {decodeRgbaPng, encodeRgbaPng, inspectPngAlpha} from './png-alpha.mjs';
import {ffmpegCandidates} from './workspace.mjs';

export const CROP_CAPABILITY = 'portrait.crop';
export const IMAGE_EDIT_CAPABILITY = 'asset.image-edit';
export const MEDIA_TRIM_CAPABILITY = 'asset.media-trim';
const engineApiVersion = 1;
const bundledDirectory = fileURLToPath(new URL('../resources/plugins/', import.meta.url));
const assetProcessor = 'asset-processor/v1';
const processorIds = new Map([
  ['image-refinery', IMAGE_EDIT_CAPABILITY],
  ['media-trim', MEDIA_TRIM_CAPABILITY]
]);
const processorCapabilities = new Set(processorIds.values());

function declaresAssetProcessor(manifest) {
  return manifest?.format === assetProcessor || processorIds.has(manifest?.id) ||
    manifest?.capabilities?.some(capability => capability?.assetNode || processorCapabilities.has(capability?.id));
}
const moduleFilename = /^[a-zA-Z0-9_-]+\.mjs$/;
const png = Object.freeze({decodeRgbaPng, encodeRgbaPng, inspectPngAlpha});
const capabilityLabels = {
  [CROP_CAPABILITY]: '原生立绘裁切',
  [IMAGE_EDIT_CAPABILITY]: '图片精修',
  [MEDIA_TRIM_CAPABILITY]: '音视频裁切'
};

async function readWebModules(folder, manifest) {
  if (manifest.format !== assetProcessor) return {};
  assert(Array.isArray(manifest.web) && manifest.web.length && manifest.web.length <= 20 &&
    manifest.web.every(file => typeof file === 'string' && moduleFilename.test(file)) &&
    new Set(manifest.web).size === manifest.web.length, '插件浏览器模块清单无效');
  const entries = await Promise.all(manifest.web.map(async file => [file,
    (await readFile(join(folder, 'web', file), 'utf8')).replace(/\r\n/g, '\n')]));
  return {web: Object.fromEntries(entries)};
}

async function checkAssetProcessorProjects(store, pluginId, manifest) {
  const projects = [];
  for (const project of await store.list('projects')) {
    const nodeIds = (project.assetEditNodes || []).filter(node => node.pluginId === pluginId && (!manifest ||
      !manifest.capabilities.some(capability => capability.id === node.capabilityId &&
        capability.assetNode?.inputs.includes(node.sourceAssetId.split(':', 1)[0])))).map(node => node.id);
    if (nodeIds.length) projects.push({id: project.id, title: project.title, archived: !!project.archivedAt, nodeIds});
  }
  if (!projects.length) return;
  const names = projects.map(project => project.title + (project.archived ? '（已归档）' : '')).join('、');
  const reason = manifest ? '此版本与项目的素材编辑节点不兼容：' : '插件被项目占用：';
  const error = new AppError(reason + names + '。请先移除对应的素材编辑节点。', 409);
  error.pluginConflict = {pluginId, projects};
  throw error;
}

const extensionDirectory = fileURLToPath(new URL('../extensions/', import.meta.url));
const packageId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function folders(path) {
  try { return (await readdir(path,{withFileTypes:true})).filter(d => d.isDirectory()).map(d => d.name); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}

// Package sources are staged locally by the operator. Browser requests select catalog IDs only.
export async function createPlugins(store, {legacySettings, directory = bundledDirectory, extensions = extensionDirectory, indexFile = fileURLToPath(new URL('../resources/plugin-index.json',import.meta.url))} = {}) {
  const catalog = new Map();
  const versions = createGameplayVersions();
  const presentations = new Map();
  const registered = new Map();
  const pendingUses = new Map();
  const problems = new Map();
  const processorRuns = new Map();
  const path = join(store.root, 'plugins', 'installed.json');
  const sources = (await folders(directory)).map(name => ({name,folder:join(directory,name)}));
  const local = join(store.root,'plugins');
  for (const base of [extensions,join(local,'catalog')]) {
    for (const name of await folders(base)) sources.push({name,folder:join(base,name),extension:true,origin:base===extensions?'开发目录':'本机目录'});
  }
  let npmPackages;
  try { npmPackages=await store.readJson(join(local,'package.json'),{}); }
  catch(error) { if (!(error instanceof SyntaxError)) throw error; }

  for (const name of Object.keys(npmPackages?.dependencies || {})) {
    if (!/^(?:@[a-z0-9-]+\/)?[a-z0-9][a-z0-9._-]*$/.test(name)) continue;
    const folder = join(local,'node_modules',name);
    try {
      const meta = JSON.parse(await readFile(join(folder,'package.json'),'utf8'));
      if (meta.galhub === 'manifest.json') {
        const manifest = JSON.parse(await readFile(join(folder,meta.galhub),'utf8'));
        assert(meta.version === manifest.version,'npm 版本与插件清单不一致');
        sources.push({name:manifest.id,folder,extension:true,origin:name+'@'+meta.version});
      }
    } catch (error) { problems.set(name,'npm 插件缺失或清单损坏'); }
  }
  for (const item of sources) {
    if (!packageId.test(item.name) || item.extension && processorIds.has(item.name)) continue;
    if (catalog.has(item.name)) {
      problems.set(item.name,'多个来源声明相同插件 ID，请只保留一个来源');
      catalog.set(item.name,{manifest:catalog.get(item.name).manifest});
      presentations.delete(item.name);
      continue;
    }
    try {
      const folder = item.folder;
      const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
      assert(manifest.id === item.name, '插件目录和 ID 不匹配');
      assert(typeof manifest.name === 'string' && Array.isArray(manifest.platforms) && Array.isArray(manifest.capabilities), '插件清单缺少必要字段');
      if (declaresAssetProcessor(manifest)) {
        assert(!item.extension && manifest.format === assetProcessor &&
          manifest.capabilities.length === 1 && manifest.capabilities[0]?.id === processorIds.get(manifest.id),
          '素材处理插件只能随可信发行包提供');
      }
      presentations.set(manifest.id, await readPluginPresentation(folder).catch(() => ({})));
      if (manifest.format === 'gameplay/v1') {
        catalog.set(manifest.id, await versions.index(folder, manifest, directory === bundledDirectory && !item.extension));
        continue;
      }
      assert(typeof manifest.entry === 'string' && moduleFilename.test(manifest.entry), '插件执行入口无效');
      const source = (await readFile(join(folder, manifest.entry), 'utf8')).replace(/\r\n/g, '\n');
      if (item.extension) {
        const assets = manifest.assets || [];
        assert(Array.isArray(assets) && assets.every(path => typeof path === 'string' && path.split('/').every(s => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s))), '插件资源路径无效');
        catalog.set(manifest.id,{manifest,source,folder,origin:item.origin});
      } else {
        const processorWeb = manifest.format === assetProcessor ? await readWebModules(folder, manifest) : {};
        catalog.set(manifest.id, {manifest, source, ...processorWeb});
      }
    } catch (error) {
      const reason = error.code === 'ENOENT' ? '清单或执行入口缺失' : '清单无法读取或格式无效';
      problems.set(item.name, '发行插件 ' + item.name + ' 的' + reason + '，请修复发行包');
      catalog.set(item.name, {manifest: {id: item.name, name: item.name, version: '', capabilities: []}});
    }
  }

  for (const {presentation, ...entry} of await store.readJson(indexFile,[])) {
    const id = entry.manifest.id;
    if (catalog.has(id) || declaresAssetProcessor(entry.manifest)) continue;
    if (entry.bundled) {
      assert(packageId.test(id) && /^\d+\.\d+\.\d+$/.test(entry.manifest.version) &&
        entry.filename === id+'-'+entry.manifest.version+'.galhub-plugin', '离线插件清单无效');
    }
    catalog.set(id, entry);
    if (presentation !== undefined) presentations.set(id, normalizePluginPresentation(presentation));
  }
  // A damaged local registry must not prevent opening or playing saved projects.
  const missing = Symbol('missing registry');
  let installed;
  try {
    installed = await store.readJson(path, missing);
    assert(installed === missing || installed && typeof installed === 'object' && !Array.isArray(installed), '插件安装记录无效');
  } catch (error) {
    if (!(error instanceof SyntaxError) && error.message !== '插件安装记录无效') throw error;
    installed = {};
    for (const id of catalog.keys()) if (!problems.has(id)) problems.set(id, '插件安装记录损坏，请重新安装');
  }
  function check(manifest, thirdParty = false) {
    const reserved={'live2d.author':'live2d-studio','studio.assistant':'studio-assistant','prompt.enhance':'prompt-enhancer'};
    assert(manifest.capabilities.every(c=>!Object.hasOwn(reserved,c?.id) || reserved[c.id]===manifest.id),'插件不能替换内建制作入口',409);
    assert(manifest.engineApiVersion === engineApiVersion, '插件与当前引擎接口版本不兼容', 409);
    const platforms = manifest.platforms ?? (thirdParty ? ['*'] : []);
    assert(platforms.includes('*') || platforms.includes(process.platform), '插件不支持当前平台', 409);
    assert(semver.test(manifest.version) && typeof manifest.name === 'string' && manifest.name.trim(), '插件版本或名称无效', 409);
    assert(manifest.capabilities.every(c => typeof c?.id === 'string' && /^[a-z][a-z0-9.-]+$/.test(c.id)), '插件能力 ID 无效', 409);
    const ids = manifest.capabilities.map(c => c.id);
    assert(ids.length && new Set(ids).size === ids.length && manifest.capabilities.every(c =>
      (thirdParty || manifest.format === 'gameplay/v1' || (catalog.get(manifest.id)?.folder || catalog.get(manifest.id)?.checksum) && c.id !== CROP_CAPABILITY || c.inputs?.length && c.outputs?.length && c.parameters?.type === 'object')), '插件能力描述无效', 409);
    for (const c of manifest.capabilities) {
      if (manifest.format === 'gameplay/v1' || c.gameplay) checkGameplay(c);
      if (manifest.format === assetProcessor) {
        const node = c.assetNode;
        assert(c.id.startsWith('asset.') && Array.isArray(node?.inputs) && node.inputs.length &&
          node.inputs.every(kind => MEDIA_KINDS.includes(kind)) && manifest.web.includes(node.entry), '素材编辑能力描述无效', 409);
      }
    }
    for (const {manifest: other} of registered.values()) {
      if (manifest.id === other.id) continue;
      assert(other.name !== manifest.name && !other.capabilities.some(c => ids.includes(c.id)), '已安装插件名称或能力 ID 冲突', 409);
    }
  }
  async function load(id, snapshot, {bundle = snapshot?.bundle, activate = true, entry = catalog.get(id)} = {}) {
    const trusted = versions.trusted(entry, snapshot);
    if (declaresAssetProcessor(trusted?.manifest)) {
      assert(!trusted.folder && !trusted.checksum && trusted.source && trusted.web &&
        trusted.manifest.format === assetProcessor && processorIds.get(id) === trusted.manifest.capabilities[0]?.id,
        '素材处理插件不在可信发行包中', 409);
      assert(hash(snapshot) === hash(trusted), '已安装插件与发行包不一致，请重新安装', 409);
      check(trusted.manifest);
      if (!activate) return {manifest: trusted.manifest};
      const module = await import('data:text/javascript;base64,' + Buffer.from(trusted.source).toString('base64'));
      const processor = module.activate?.({assert, png, ffmpegCandidates});
      assert(typeof processor?.run === 'function', '素材插件执行入口无效', 409);
      return {manifest: trusted.manifest, processor, web: trusted.web};
    }
    let packed;
    if (trusted?.checksum) {
      if (trusted.bundled && bundle === undefined)
        bundle = await readFile(join(dirname(indexFile),'offline-plugins',trusted.filename),'utf8');
      assert(typeof bundle === 'string' && hash(bundle) === trusted.checksum,'请选择与当前发行目录 SHA-256 匹配的插件包',409);
      packed=JSON.parse(bundle);
    }
    assert(packed || trusted?.source || trusted?.declarative, problems.get(id) || '本地发行目录中缺少插件', 409);
    if (packed || trusted.folder) {
      check(trusted.manifest, trusted.thirdParty);
      if (trusted.thirdParty && trusted.manifest.format === 'gameplay/v1') return {manifest:trusted.manifest, gameplayPlayer:trusted.gameplayPlayer, digest:trusted.checksum};
      const assets = new Map();
      for (const file of trusted.manifest.assets || []) assets.set(file,packed ? Buffer.from(packed.assets[file],'base64') : await readFile(join(trusted.folder,file)));
      const source=packed?.source ?? trusted.source;
      const digest = hash([trusted.manifest,source,[...assets].map(([k,v]) => [k,hash(v)])]);
      assert(!snapshot || snapshot.digest === digest,'插件文件已变更，请重新安装',409);
      if (!activate) return {manifest: trusted.manifest, digest};
      const module = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
      assert(typeof module.activate === 'function','插件缺少 activate 入口');
      const api = await module.activate({...mediaHost,promptServices:()=>import('./prompt-services.mjs')});
      if (id==='studio-assistant') assert(typeof api?.createStudioAgent==='function','制作助手入口缺失',409);
      if (id==='prompt-enhancer') assert(typeof api?.enhanceMediaPrompt==='function','提示词润色入口缺失',409);
      const media = api?.media || {};
      const mediaIds = trusted.manifest.capabilities.filter(c => c.id.startsWith('media.')).map(c => c.id.slice(6));
      assert(mediaIds.length === Object.keys(media).length && mediaIds.every(protocol => media[protocol]?.preset?.name && typeof media[protocol].build === 'function'), '媒体插件协议与清单不匹配',409);
      for (const [protocol,adapter] of Object.entries(media)) adapter.plugin = {id,version:trusted.manifest.version,capabilityId:'media.'+protocol};
      return {manifest:trusted.manifest,assets,media,digest,api,run:api?.run};
    }
    assert(hash(snapshot) === hash(trusted), '已安装插件与发行包不一致，请重新安装', 409);
    check(trusted.manifest);
    if (!activate) return {manifest: trusted.manifest};
    if (trusted.declarative)return {manifest:trusted.manifest,gameplayPlayer:trusted.gameplayPlayer};
    // Import the verified bytes rather than executing a mutable file in the data directory.
    const module = await import('data:text/javascript;base64,' + Buffer.from(trusted.source).toString('base64'));
    assert(typeof module.run === 'function', '插件执行入口无效', 409);
    return {manifest: trusted.manifest, run: module.run};
  }
  if (installed === missing) {
    await mkdir(join(store.root, 'plugins'), {recursive: true});
    installed = {};
    const hasRecords = async group => (await readdir(join(store.root, group))).some(name => name.endsWith('.json'));
    const legacy = await hasRecords('projects') || await hasRecords('jobs') ||
      (legacySettings?.builtinWorkflowsInitialized === true && await hasRecords('workflows'));
    if (legacy && catalog.get('native-portrait-crop')?.source) {
      installed['native-portrait-crop'] = catalog.get('native-portrait-crop');
    }
    // beta.2 shipped these authoring tools as core features. Restore their availability on its first upgrade.
    if (legacy && [...catalog.values()].some(pkg => pkg.bundled)) {
      for (const [id, pkg] of catalog) {
        if (pkg.bundled) {
          const {digest} = await load(id, null, {activate: false});
          installed[id] = {version:pkg.manifest.version, digest};
        } else if (pkg.manifest.format === assetProcessor) {
          installed[id] = pkg;
        }
      }
    }
    await store.atomic(path, installed);
  }
  function loadRecorded(id) {
    const record = installed[id];
    assert(record && typeof record === 'object' && !Array.isArray(record), '安装记录损坏，请重新安装', 409);
    // The workspace flag is persisted beside the snapshot, outside package verification.
    const {enabled, ...snapshot} = record;
    assert(enabled === undefined || typeof enabled === 'boolean', '安装记录损坏，请重新安装', 409);
    return load(id, snapshot, {activate: enabled !== false});
  }
  for (const [id, record] of Object.entries(installed)) {
    if (record?.thirdParty) {
      try {
        assert(!catalog.has(id) && hash(record.bundle) === record.sha256,'社区插件记录与目录冲突或校验失败');
        const {manifest,gameplayPlayer} = validateBundle(record.bundle);
        assert(manifest.id === id && manifest.version === record.version,'社区插件记录不一致');
        catalog.set(id,{manifest,gameplayPlayer,thirdParty:true,origin:'社区导入',checksum:record.sha256,sourceUrl:record.sourceUrl});
      } catch(error) {problems.set(id,error.message);continue;}
    }
    if (!catalog.has(id) && packageId.test(id)) catalog.set(id,{manifest:{id,name:id,version:record?.manifest?.version || record?.version || '',capabilities:[]}});
    try { registered.set(id, await loadRecorded(id)); }
    catch (error) { problems.set(id, error.message); }
  }
  const isEnabled = id => installed[id]?.enabled !== false;
  async function ensureIdle(id){
    assert(![...pendingUses.values()].some(use=>use.id===id) && !(await store.list('jobs')).some(job=>job.plugin?.id===id && ['queued','running'].includes(job.status)), '插件有处理中任务',409);
  }
  const activePlugin = id => isEnabled(id) ? registered.get(id) : undefined;
  const activePlugins = () => [...registered.values()].filter(({manifest}) => isEnabled(manifest.id));
  function capabilities(manifest, ready = true) {
    return manifest.capabilities.map(c => ({...structuredClone(c), pluginId: manifest.id, version: manifest.version, ready}));
  }
  function readyCapabilities() {
    return activePlugins().flatMap(pkg => capabilities(pkg.manifest));
  }
  function compatible(pkg) {
    return versions.compatible(pkg, catalog.get(pkg?.manifest.id));
  }
  function gameplayCapabilities() {
    return activePlugins().flatMap(pkg => [pkg, ...compatible(pkg)].flatMap(entry =>
      capabilities(entry.manifest).filter(c => c.gameplay)));
  }
  function requireCapability(capabilityId) {
    const provides = p => p.manifest.capabilities.some(c => c.id === capabilityId);
    const plugin = activePlugins().find(provides);
    if (!plugin) {
      const label = (capabilityLabels[capabilityId] || '所需') + '插件';
      assert(![...registered.values()].some(provides), label + '已禁用，请在插件管理中启用后重试', 409);
      throw new AppError(label + '尚未安装，请在插件管理中安装后重试', 409);
    }
    return plugin;
  }
  return {
    readyCapabilities,
    importCommunityBundle({bundle,trustConfirmed,sourceUrl} = {}) {
      return store.lock('plugin-registry',async()=>{
        assert(trustConfirmed === true,'安装第三方自定义插件前必须确认信任来源与代码风险');
        assert(typeof bundle==='string' && bundle && Buffer.byteLength(bundle)<=bundleLimit,'插件包为空或超过 32 MiB');
        assert(!sourceUrl || publicCommunityLink(sourceUrl),'来源地址无效');
        let id; try {id=JSON.parse(bundle)?.manifest?.id;} catch {assert(false,'插件包 JSON 无效');}
        const prior=catalog.get(id);
        assert(!prior || prior.thirdParty,'请使用官方安装或更新按钮安装此插件',409);
        const {manifest,gameplayPlayer}=validateBundle(bundle);
        if(prior){
          await ensureIdle(id);
          if(prior.manifest.format==='gameplay/v1')await checkGameplayRemoval(store,id);
        }
        const sha256=hash(bundle),entry={manifest,gameplayPlayer,checksum:sha256,thirdParty:true,origin:'社区导入',sourceUrl:sourceUrl||''};
        const candidate=await load(id,null,{bundle,entry,activate:isEnabled(id)});
        const next={...installed,[id]:{thirdParty:true,version:manifest.version,bundle,sha256,sourceUrl:entry.sourceUrl,importedAt:new Date().toISOString(),digest:candidate.digest,enabled:isEnabled(id)}};
        await store.atomic(path,next);installed=next;catalog.set(id,entry);registered.set(id,candidate);problems.delete(id);
      });
    },
    installedPlugins() {
      return activePlugins().map(({manifest})=>({id:manifest.id,name:manifest.name,capabilities:manifest.capabilities.map(c=>c.id)})).sort((a,b)=>a.id.localeCompare(b.id));
    },
    implementation(id) { return activePlugin(id)?.api; },
    has(capability) { return activePlugins().some(p => p.manifest.capabilities.some(c => c.id === capability)); },
    mediaAdapters() { return Object.assign(Object.create(null), ...activePlugins().map(p=>p.media)); },
    asset(id, name) { return activePlugin(id)?.assets?.get(name); },
    gameplayCapabilities,
    gameplayName(id, version) { return versions.name(catalog.get(id), version); },
    validateGameplayParams: versions.validate,
    gameplayPlayer(capabilityId, version) {
      for (const plugin of activePlugins()) {
        const entry = [plugin, ...compatible(plugin)].find(pkg =>
          (!version || pkg.manifest.version === version) &&
          pkg.manifest.capabilities.some(c => c.id === capabilityId && c.gameplay?.runtime === 'package/v1'));
        if (entry) return entry.gameplayPlayer;
      }
    },
    webModule(id, filename) {
      const web = activePlugin(id)?.web;
      return web && Object.hasOwn(web, filename) ? web[filename] : undefined;
    },
    list(jobs=[],canManage=false){return this.describe(jobs,canManage);},
    describe(jobs, canManage) {
      const running = [...jobs].filter(job => ['queued', 'running'].includes(job.status));
      return {scope:'workspace', engineApiVersion, canManage, plugins: [...catalog.values()].map(({manifest,checksum,filename,origin,bundled,thirdParty=false,sourceUrl}) => {
        const pkg = registered.get(manifest.id);
        const installedVersion = pkg?.manifest.version;
        const healthy = !!pkg;
        const enabled = healthy && isEnabled(manifest.id);
        const recorded = Object.hasOwn(installed, manifest.id);
        const presentation = presentations.get(manifest.id);
        return {...structuredClone(manifest), presentation: structuredClone({...presentation, description: presentation?.description || manifest.description}),
          origin:origin || '随发行版提供', thirdParty,sourceUrl,sha256:checksum,category:pluginCategory(manifest.capabilities), ...(checksum && !bundled && !thirdParty?{filename,checksum}:{}), installed: recorded, enabled,
          installedVersion, updateAvailable: healthy && installedVersion !== manifest.version,
          compatibilityCapabilities: (enabled ? compatible(pkg) : []).flatMap(entry =>
            capabilities(entry.manifest).map(c => ({...c, packageName: entry.manifest.name}))),
          status: healthy ? enabled ? 'ready' : 'disabled' : 'not-installed', recorded,
          ...(problems.has(manifest.id) ? {error: problems.get(manifest.id)} : {}),
          activeJobs: running.filter(job => job.plugin?.id === manifest.id).length + (processorRuns.get(manifest.id) || 0),
          capabilities: capabilities(pkg?.manifest || manifest, enabled)};
      })};
    },
    change(id, install, version, bundle, beforeRemove) {
      return store.lock('plugin-registry', async () => {
        if(install==='remove')install=false;
        assert(typeof install==='boolean','安装操作无效');
        const pkg = catalog.get(id);
        assert(pkg, '插件不在本机发行目录', 404);
        assert(version === undefined || version === pkg.manifest.version, '插件版本不匹配，请刷新目录', 409);
        if (install ? registered.get(id)?.manifest.version === pkg.manifest.version : !Object.hasOwn(installed, id)) return;
        assert(!install||!pkg.thirdParty,'请重新导入社区插件包',409);
        const enabled = isEnabled(id);
        const candidate = install ? await load(id, pkg.folder || pkg.checksum ? null : pkg, {bundle, activate: enabled}) : null;
        if (!install) {
          if(pkg.thirdParty)await ensureIdle(id);
          if ([pkg.manifest, installed[id]?.manifest].some(m => Array.isArray(m?.capabilities) && m.capabilities.some(c => c?.gameplay))) {
            await checkGameplayRemoval(store, id);
          }
          if (processorIds.has(id)) {
            await checkAssetProcessorProjects(store, id);
            assert(!processorRuns.get(id), '素材插件有处理中任务，请等待完成后卸载', 409);
          } else {
            await assertPluginUnused(store,pkg.manifest,[...pendingUses.values()].filter(use=>use.id===id).map(use=>use.projectId));
          }
          await beforeRemove?.();
        }
        if (candidate?.manifest.format === assetProcessor) await checkAssetProcessorProjects(store, id, candidate.manifest);
        const next = {...installed};
        if (install) {
          const snapshot = candidate.digest ? {version:pkg.manifest.version,digest:candidate.digest,...(pkg.checksum && !pkg.bundled?{bundle}:{})} : pkg;
          next[id] = enabled ? snapshot : {...snapshot, enabled: false};
        } else delete next[id];
        await store.atomic(path, next);
        installed = next;
        if (install) registered.set(id, candidate);
        else registered.delete(id);
        if(!install && pkg.thirdParty)catalog.delete(id);
        if (pkg.source || pkg.checksum || pkg.declarative) problems.delete(id);
      });
    },
    setEnabled(id, enabled, version, beforeDisable) {
      return store.lock('plugin-registry', async () => {
        const pkg = catalog.get(id);
        assert(pkg, '插件不在本机发行目录', 404);
        assert(typeof enabled === 'boolean', '插件启用状态必须是布尔值');
        assert(Object.hasOwn(installed, id), '请先安装插件', 409);
        assert(version === undefined || version === pkg.manifest.version, '插件版本不匹配，请刷新目录', 409);
        assert(registered.has(id), problems.get(id) || '插件安装记录无效，请重新安装', 409);
        if (enabled === isEnabled(id)) return;
        if (!enabled && beforeDisable) {
          assert(![...pendingUses.values()].some(use => use.id === id), '插件有处理中任务，请等待完成后禁用', 409);
          await beforeDisable();
        }
        const {enabled: previous, ...snapshot} = installed[id];
        const candidate = enabled ? await load(id, snapshot) : {manifest: registered.get(id).manifest};
        const next = {...installed, [id]: enabled ? snapshot : {...snapshot, enabled: false}};
        await store.atomic(path, next);
        installed = next;
        registered.set(id, candidate);
      });
    },
    async use(projectId, capabilityId, accept) {
      const pin = Symbol();
      const plugin = await store.lock('plugin-registry', () => {
        const found = requireCapability(capabilityId);
        assert(!found.processor, '素材处理插件使用独立的执行入口', 409);
        pendingUses.set(pin,{id:found.manifest.id,projectId});
        return found;
      });
      try {
        const result = await accept(plugin);
        await recordPluginUse(store,projectId,plugin.manifest.id);
        return result;
      } finally { pendingUses.delete(pin); }
    },
    admit(capabilityId, accept) {
      return store.lock('plugin-registry', () => accept(requireCapability(capabilityId)));
    },
    async runProcessor(capabilityId, run) {
      const {manifest, processor} = await store.lock('plugin-registry', () => {
        const plugin = requireCapability(capabilityId);
        assert(plugin.processor, '素材插件执行入口无效', 409);
        const id = plugin.manifest.id;
        processorRuns.set(id, (processorRuns.get(id) || 0) + 1);
        return plugin;
      });
      try {
        return await run(processor, manifest);
      } finally {
        const remaining = processorRuns.get(manifest.id) - 1;
        if (remaining) processorRuns.set(manifest.id, remaining);
        else processorRuns.delete(manifest.id);
      }
    }
  };
}
