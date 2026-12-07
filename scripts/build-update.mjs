import {readFile,writeFile,mkdir,copyFile,stat} from 'node:fs/promises';
import {resolve,join,dirname,basename} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readVerifiedRelease,releaseHash} from './release-manifest.mjs';

const args=process.argv.slice(2);
const option = name => {const index=args.indexOf(name);return index < 0 ? '' : args[index+1];};
if (!option('--base') || !option('--target')) throw Error('Usage: node scripts/build-update.mjs --base <old release> --target <new release> [--out <directory>]');
const base=resolve(option('--base')),target=resolve(option('--target'));
const before=await readVerifiedRelease(base),after=await readVerifiedRelease(target);
if(before.buildId===after.buildId)throw Error('Releases are identical');
const oldFiles=new Map(before.files.map(file=>[file.path,file]));
const newFiles=new Map(after.files.map(file=>[file.path,file]));
const changed=after.files.filter(file=>oldFiles.get(file.path)?.sha256!==file.sha256);
const removed=before.files.filter(file=>!newFiles.has(file.path)).map(file=>file.path);
const output=resolve(option('--out') || dirname(target));
const destination=join(output,'Agentic-Galhub-update-'+before.version+'-to-'+after.version+'-'+after.buildId.slice(0,12));
await mkdir(output,{recursive:true});
await mkdir(destination);
async function copy(source,path){const to=join(destination,path);await mkdir(dirname(to),{recursive:true});await copyFile(source,to);}
for(const file of changed)await copy(join(target,file.path),'payload/'+file.path);
await copy(join(target,'release-manifest.json'),'target-manifest.json');
for(const name of ['Update.ps1','Common.ps1'])await copy(join(target,'windows',name),'windows/'+name);
await copy(join(target,'docs/UPDATE-WINDOWS.md'),'docs/UPDATE-WINDOWS.md');
await copy(new URL('../release/windows/Update.cmd',import.meta.url),'Update.cmd');
const manifest={schema:1,product:'Agentic-Galhub-update',baseVersion:before.version,targetVersion:after.version,targetEdition:after.edition,
  baseBuildId:before.buildId,targetBuildId:after.buildId,targetManifestSha256:releaseHash(await readFile(join(target,'release-manifest.json'))),
  changed,removed};
await writeFile(join(destination,'update-manifest.json'),JSON.stringify(manifest,null,2));
await writeFile(join(destination,'README.txt'),'Agentic-Galhub '+before.version+' → '+after.version+' 增量更新\r\n\r\n解压后双击 Update.cmd，默认更新安装到本机用户目录的版本。\r\n自定义目录请运行 Update.cmd -InstallRoot "程序安装目录"。\r\n适用基础版本及使用方法见 docs/UPDATE-WINDOWS.md。\r\n');
const zip=destination+'.zip';
const zipScript='import os,sys,zipfile\nroot,out=sys.argv[1:]\nwith zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED,compresslevel=6) as z:\n for path,dirs,files in os.walk(root):\n  dirs.sort()\n  for name in sorted(files):\n   full=os.path.join(path,name)\n   z.write(full,os.path.basename(root)+"/"+os.path.relpath(full,root).replace(os.sep,"/"))\n';
execFileSync(join(target,'runtime/python/python.exe'),['-c',zipScript,destination,zip],{windowsHide:true,timeout:300000});
const sha256=releaseHash(await readFile(zip));
await writeFile(zip+'.sha256',sha256+'  '+basename(zip)+'\n');
console.log(JSON.stringify({directory:destination,zip,sha256,changed:changed.length,removed:removed.length,payloadBytes:changed.reduce((sum,file)=>sum+file.bytes,0),zipBytes:(await stat(zip)).size,baseBuildId:before.buildId,targetBuildId:after.buildId}));
