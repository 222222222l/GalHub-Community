import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {basename,join,resolve} from 'node:path';
import {pluginCategory} from '../server/plugin-bundle.mjs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hash} from '../server/util.mjs';
import {readPluginPresentation} from '../server/plugin-presentation.mjs';

const root=fileURLToPath(new URL('../extensions/',import.meta.url));
export async function buildExtensionBundle(dir) {
    const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
    const meta=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));
    if (manifest.id!==basename(dir) || meta.version!==manifest.version || meta.galhub!=='manifest.json') throw Error('插件包信息不一致：'+basename(dir));
    const source=(await readFile(join(dir,manifest.entry),'utf8')).replace(/\r\n/g,'\n');
    const assets={};
    for (const name of manifest.assets || []) assets[name]=(await readFile(join(dir,name))).toString('base64');
    const bundle=JSON.stringify({manifest,source,assets});
    const filename=manifest.id+'-'+manifest.version+'.galhub-plugin';
    const presentation = await readPluginPresentation(dir);
    return {manifest,filename,checksum:hash(bundle),bundle:Buffer.from(bundle),...(Object.keys(presentation).length ? {presentation} : {})};
}
async function directories(parent){return (await readdir(parent,{withFileTypes:true})).filter(item=>item.isDirectory()).map(item=>join(parent,item.name)).sort();}
const builtinDescriptions={
  'native-portrait-crop':'在角色制作面板中直接框选裁切立绘与头像区域，保持构图比例与透明通道。'
};
export async function collectOfficialPluginSpecs(repoRoot=resolve(root,'..')){
  let packages;
  try {
    const dirs = await directories(join(repoRoot,'extensions'));
    packages = await Promise.all(dirs.map(buildExtensionBundle));
  } catch (error) {
    if (error.code !== 'ENOENT' || error.path !== join(repoRoot,'extensions')) throw error;
    const resources = join(repoRoot,'resources');
    const index = JSON.parse(await readFile(join(resources,'plugin-index.json'),'utf8'));
    packages = await Promise.all(index.filter(item => item.bundled).map(async item => {
      const bundle = await readFile(join(resources,'offline-plugins',item.filename));
      if (hash(bundle) !== item.checksum) throw Error('Offline plugin checksum mismatch: ' + item.manifest.id);
      return {...item,bundle};
    }));
  }
  const builtins = await Promise.all((await directories(join(repoRoot,'resources/plugins'))).map(async dir => ({
    manifest:JSON.parse(await readFile(join(dir,'manifest.json'),'utf8')), presentation:await readPluginPresentation(dir)
  })));
  const specs=[];
  for (const item of [...packages,...builtins]) {
    const {manifest,presentation} = item;
    const pack = item.bundle ? item : null;
    const sourceKind = pack ? 'package' : 'builtin';
    const description=manifest.description||presentation?.description||builtinDescriptions[manifest.id]||manifest.name;
    specs.push({pluginId:manifest.id,pluginVersion:manifest.version,capabilities:manifest.capabilities.map(cap=>cap.id),title:manifest.name,description,category:pluginCategory(manifest.capabilities),format:manifest.format||'',license:'Apache-2.0',sourceKind,official:true,authorName:'GalHub',rightsConfirmed:true,...(pack?{bundle:pack.bundle,sha256:pack.checksum,filename:pack.filename,size:pack.bundle.length}:{installHint:'已随 GalHub 桌面版内置，直接在工作台「插件管理」中一键安装或启用。'})});
  }return specs;
}
export async function packagePlugins(output) {
  await mkdir(output,{recursive:true});const catalog=[];
  for(const dir of await directories(root)){
    const {bundle,...entry}=await buildExtensionBundle(dir);await writeFile(join(output,entry.filename),bundle);catalog.push(entry);
  }
  return catalog;
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const output=resolve(process.argv[2] || 'outputs/extensions');
  const catalog=await packagePlugins(output);
  await writeFile(join(output,'plugin-index.json'),JSON.stringify(catalog,null,2));
  console.log(output+' · '+catalog.length+' plugins');
}
