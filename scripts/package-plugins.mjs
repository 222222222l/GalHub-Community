import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hash} from '../server/util.mjs';
import {readPluginPresentation} from '../server/plugin-presentation.mjs';

const root=fileURLToPath(new URL('../extensions/',import.meta.url));
export async function packagePlugins(output) {
  await mkdir(output,{recursive:true});
  const catalog=[];
  for (const item of (await readdir(root,{withFileTypes:true})).filter(d=>d.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name))) {
    const dir=join(root,item.name);
    const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
    const meta=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));
    if (manifest.id!==item.name || meta.version!==manifest.version || meta.galhub!=='manifest.json') throw Error('插件包信息不一致：'+item.name);
    const source=(await readFile(join(dir,manifest.entry),'utf8')).replace(/\r\n/g,'\n');
    const assets={};
    for (const name of manifest.assets || []) assets[name]=(await readFile(join(dir,name))).toString('base64');
    const bundle=JSON.stringify({manifest,source,assets});
    const filename=manifest.id+'-'+manifest.version+'.galhub-plugin';
    await writeFile(join(output,filename),bundle);
    const presentation = await readPluginPresentation(dir);
    catalog.push({manifest,filename,checksum:hash(bundle),...(Object.keys(presentation).length ? {presentation} : {})});
  }
  return catalog;
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const output=resolve(process.argv[2] || 'outputs/extensions');
  const catalog=await packagePlugins(output);
  await writeFile(join(output,'plugin-index.json'),JSON.stringify(catalog,null,2));
  console.log(output+' · '+catalog.length+' plugins');
}
