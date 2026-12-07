import {fogRadio} from './fog-radio.mjs';
import {packagePlugins} from './package-plugins.mjs';
import {readFile,writeFile,readdir,mkdir,copyFile,stat,access} from 'node:fs/promises';
import {join,resolve,dirname,relative,extname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {transform} from 'esbuild';
import {readVerifiedRelease} from './release-manifest.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),args=process.argv.slice(2);
if(args.includes('--help')){console.log('node scripts/build-release.mjs --node-home <Node directory> --python-home <CPython with Pillow> --ffmpeg-home <FFmpeg root> [--runtime-from <verified prior release>] [--out outputs/releases] [--allow-dirty]\nWindows x64 only. Runtimes are copied from supplied trusted installations; no credentials or developer data are copied.');process.exit(0);}
const option=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const runtimeFrom=option('--runtime-from',''),runtimeManifest=runtimeFrom?await readVerifiedRelease(runtimeFrom):null;
const nodeHome=resolve(option('--node-home',dirname(process.execPath))),pythonHome=option('--python-home',runtimeFrom?join(resolve(runtimeFrom),'runtime/python'):process.env.GAL_RELEASE_PYTHON_HOME),ffmpegHome=option('--ffmpeg-home',process.env.GAL_RELEASE_FFMPEG_HOME);
if(!runtimeFrom&&(!pythonHome||!ffmpegHome))throw Error('Supply --python-home and --ffmpeg-home');
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8')),commit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),dirty=!!execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim();
if(dirty&&!args.includes('--allow-dirty'))throw Error('Commit release changes first, or use --allow-dirty for a non-distributable build');
const name='Agentic-Galhub-'+pkg.version+'-win-x64-'+commit.slice(0,8)+(dirty?'-dev':''),out=resolve(root,option('--out','outputs/releases')),destination=join(out,name);
await mkdir(out,{recursive:true});
await mkdir(destination);
const sha=data=>createHash('sha256').update(data).digest('hex');
async function put(path,data){const file=join(destination,path);await mkdir(dirname(file),{recursive:true});await writeFile(file,data);}
async function copyTree(source,target,{compile=false,exclude=()=>false}={}){
  for(const entry of await readdir(source,{withFileTypes:true})){
    if(entry.isSymbolicLink())throw Error('Linked release input refused: '+source+'/'+entry.name);
    if(exclude(entry.name,entry))continue;
    const from=join(source,entry.name),to=join(target,entry.name);
    if(entry.isDirectory())await copyTree(from,to,{compile,exclude});
    else{
      let data=await readFile(from);
      if(compile&&['.mjs','.js'].includes(extname(entry.name))&&!from.includes(join('web','vendor'))&&!from.includes(join('resources','plugins'))){
        data=(await transform(data.toString('utf8'),{loader:'js',...(entry.name.endsWith('.mjs')?{format:'esm'}:{}),define:{GALHUB_PERSONAL:'true'},target:'es2022',minifyWhitespace:true,minifySyntax:true,minifyIdentifiers:false,legalComments:'inline',charset:'utf8'})).code;
        if(data.includes('__name('))throw Error('Compiler name helper would break standalone exports');
      }
      if (from === join(root,'web','index.html')) {
        data = data.toString('utf8').replace(/<a id="access-button"[^>]*>[^<]*<\/a>/,'');
      }
      if(entry.name.endsWith('.ps1')){const text=Buffer.isBuffer(data)?data.toString('utf8'):data;data='\uFEFF'+text.replace(/^\uFEFF/,'');}
      await put(to,data);
    }
  }
}
for(const folder of ['server','web','resources','prompt'])await copyTree(join(root,folder),'app/'+folder,{compile:true,exclude:n=>n==='__pycache__'||n.endsWith('.map')||folder==='web'&&['access.html','access.mjs','viewer.html','viewer.mjs'].includes(n)});
for(const name of ['accounts.mjs','catalog.mjs','listing-translations.mjs','plugin-catalog.mjs','storage.mjs','server.mjs','email.mjs','player.js','frame-storage.js'])
  await put('app/cloud/gcp/'+name,await readFile(join(root,'cloud/gcp',name)));
for(const name of ['community-practice.mjs','package-plugins.mjs','fog-radio.mjs','generate-fog-dawn.mjs'])
  await put('app/scripts/'+name,await readFile(join(root,'scripts',name)));
await copyTree(join(root,'examples/fog-radio'),'app/examples/fog-radio');
if(await access(join(root,'examples/acg-showcase')).then(()=>true,()=>false))await copyTree(join(root,'examples/acg-showcase'),'app/examples/acg-showcase');
await put('docs/雾频来信.html',await fogRadio());
await copyTree(join(root,'docs/media/fog-radio'),'docs/media/fog-radio');
const catalog = await packagePlugins(join(destination,'app/resources/offline-plugins'));
await put('app/resources/plugin-index.json',JSON.stringify(catalog.map(item=>({...item,bundled:true})),null,2));
for(const skill of ['gal-script-json','gal-worldbook','galgame-ui-design','qwen-image21-edit'])await copyTree(join(root,'skills',skill),'app/skills/'+skill);
await copyTree(join(root,'scripts/yue2-instrumental'),'app/scripts/yue2-instrumental',{exclude:n=>n==='__pycache__'||n.endsWith('.pyc')});
const voicePackage='comfyui_nodes/ComfyUI-IrodoriTTS';
await put('app/'+voicePackage+'/models.lock.json',await readFile(join(root,voicePackage,'models.lock.json')));
await copyTree(join(root,'scripts/fixed-media'),'app/scripts/fixed-media',{exclude:n=>n==='__pycache__'||n.endsWith('.pyc')});
await copyTree(join(root,voicePackage,'vendor'),'app/'+voicePackage+'/vendor',{exclude:n=>n==='__pycache__'||n.endsWith('.pyc')});
await copyTree(join(root,'.runtime/webgal-4.6.6'),'app/.runtime/webgal-4.6.6',{exclude:n=>n.endsWith('.map')});
await put('app/package.json',JSON.stringify({name:pkg.name,version:pkg.version,type:'module',private:true},null,2));
let nodeVersion,pythonVersion,pillowVersion;
if(runtimeFrom){
  for(const file of runtimeManifest.files.filter(file=>file.path.startsWith('runtime/')||file.path.startsWith('licenses/'))){
    await put(file.path,await readFile(join(resolve(runtimeFrom),file.path)));
  }
  ({node:nodeVersion,python:pythonVersion,pillow:pillowVersion}=runtimeManifest.runtime);
}else{
const nodeBinary=join(nodeHome,'node.exe');
if(execFileSync(nodeBinary,['-p','process.arch'],{encoding:'utf8'}).trim()!=='x64')throw Error('Node runtime must be x64');
await put('runtime/node/node.exe',await readFile(nodeBinary));
for(const name of ['vcruntime140.dll','vcruntime140_1.dll'])try{await put('runtime/node/'+name,await readFile(join(pythonHome,name)));}catch{}
const pyVersion=execFileSync(join(pythonHome,'python.exe'),['-c','import sys,PIL;print(".".join(map(str,sys.version_info[:3]))+" "+PIL.__version__)'],{encoding:'utf8',windowsHide:true}).trim();
for(const entry of await readdir(pythonHome,{withFileTypes:true}))if(entry.isFile()&&/^(python(?:w|3|\d+)?\.exe|python\d*\.dll|vcruntime.*\.dll)$/i.test(entry.name))await put('runtime/python/'+entry.name,await readFile(join(pythonHome,entry.name)));
await copyTree(join(pythonHome,'DLLs'),'runtime/python/DLLs',{exclude:n=>n==='__pycache__'||/(_tkinter|tcl|tk\d)/i.test(n)});
await copyTree(join(pythonHome,'Lib'),'runtime/python/Lib',{exclude:n=>['site-packages','__pycache__','test','tests','idlelib','tkinter','ensurepip','lib2to3'].includes(n)||n.endsWith('.pyc')||['sitecustomize.py','usercustomize.py'].includes(n)});
const site=join(pythonHome,'Lib/site-packages');
for(const entry of await readdir(site,{withFileTypes:true}))if(entry.isDirectory()&&(entry.name==='PIL'||/^pillow(?:-.*\.dist-info|\.libs)$/i.test(entry.name)))await copyTree(join(site,entry.name),'runtime/python/Lib/site-packages/'+entry.name,{exclude:n=>n==='__pycache__'||n.endsWith('.pyc')});
const ffbin=join(ffmpegHome,'bin');
for(const entry of await readdir(ffbin,{withFileTypes:true}))if(entry.isFile()&&(/\.dll$/i.test(entry.name)||['ffmpeg.exe','ffprobe.exe'].includes(entry.name)))await put('runtime/ffmpeg/'+entry.name,await readFile(join(ffbin,entry.name)));
await put('licenses/FFmpeg-LGPL.txt',await readFile(join(ffmpegHome,'LICENSE.txt')));
await put('licenses/Pillow-LICENSE.txt',await readFile(join(site,'pillow-'+pyVersion.split(' ')[1]+'.dist-info/LICENSE')));
nodeVersion=execFileSync(nodeBinary,['-p','process.version'],{encoding:'utf8'}).trim();pythonVersion=pyVersion.split(' ')[0];pillowVersion=pyVersion.split(' ')[1];
async function license(url,target){const response=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('License download failed: '+url);const data=await response.text();if(data.length<500)throw Error('Truncated third-party license');await put(target,data);}
await license('https://raw.githubusercontent.com/nodejs/node/'+nodeVersion+'/LICENSE','licenses/Node-LICENSE.txt');
await license('https://raw.githubusercontent.com/python/cpython/v'+pythonVersion+'/LICENSE','licenses/Python-LICENSE.txt');
await license('https://raw.githubusercontent.com/FFmpeg/FFmpeg/master/COPYING.GPLv3','licenses/GPL-3.0.txt');
const ffversion=execFileSync(join(ffbin,'ffmpeg.exe'),['-version'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).split('\n').slice(0,4).join('\n');
await put('licenses/THIRD-PARTY.txt','Node '+nodeVersion+' — https://nodejs.org/\nCPython '+pythonVersion+' — https://www.python.org/\nPillow '+pyVersion.split(' ')[1]+' — https://pillow.readthedocs.io/\nFFmpeg source/build documentation: https://ffmpeg.org/download.html ; https://github.com/BtbN/FFmpeg-Builds\n'+ffversion+'\nWebGAL 4.6.6: see app/.runtime/webgal-4.6.6/installation.json and LICENSE.\nFont licenses are preserved alongside app/resources/fonts.\nThese components retain their own licenses. LGPL components remain separate replaceable executables/libraries; rebuilding instructions and corresponding source references are available from the listed upstream distributions.\n');
}
for(const name of ['LICENSE','NOTICE'])await put('licenses/'+name,await readFile(join(root,name)));
await copyTree(join(root,'release/windows'),'windows',{exclude:n=>n.endsWith('.cmd')});
for(const command of ['Install.cmd','Start.cmd','Stop.cmd','Community-Practice.cmd']){await put(command,await readFile(join(root,'release/windows',command)));}
for(const doc of ['INSTALL-WINDOWS.md','UPDATE-WINDOWS.md','BETA-TEST-CHECKLIST.md','COMMUNITY-PREVIEW.md'])await put('docs/'+doc,await readFile(join(root,'docs',doc)));
await put('README.txt','Agentic-Galhub '+pkg.version+' — Windows x64 个人创作内测版\r\n\r\n解压到普通本地目录，双击 Install.cmd 一键安装并启动。无需安装 Node/Python/FFmpeg。\r\n也可双击 Start.cmd 免安装运行。\r\n角色扮演试玩：docs/雾频来信.html。双击 Community-Practice.cmd 在本机练习投稿。教程：docs/COMMUNITY-PREVIEW.md。\r\n安装教程：docs/INSTALL-WINDOWS.md\r\n工坊插件：随包提供 18 项，打开「更多 → 工作区插件管理」即可离线安装。\r\n功能测试清单：docs/BETA-TEST-CHECKLIST.md\r\n首次登录：从启动窗口显示的 auth/initial-admin-token.txt 文件读取 Token。不要分享该文件。\r\n工程和设置保存在独立用户数据目录；应用包不含开发者工程、模型或账户凭据。\r\n外部 AI/ComfyUI 需由测试者配置自己的连接。\r\n');
const files=[];
async function walk(dir,prefix=''){for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){const path=prefix+entry.name;if(path==='release-manifest.json')continue;if(entry.isDirectory())await walk(join(dir,entry.name),path+'/');else{const bytes=await readFile(join(dir,entry.name));files.push({path,bytes:bytes.length,sha256:sha(bytes)});}}}
await walk(destination);
if(files.some(f=>/(^|\/)(\.data(?:-[^/]*)?|\.git|\.env(?:\..*)?|workspace\.local\.json|initial-admin-token\.txt|auth\.json|access\.json)$/.test(f.path)))throw Error('Private file entered release');
const manifest={schema:1,product:'Agentic-Galhub',version:pkg.version,edition:'consumer',platform:'win32-x64',sourceCommit:commit,developmentBuild:dirty,buildId:sha(JSON.stringify(files)),runtime:{node:nodeVersion,python:pythonVersion,pillow:pillowVersion},files};
await put('release-manifest.json',JSON.stringify(manifest,null,2));
const zip=destination+'.zip',zipScript='import zipfile,os,sys,shutil\nroot,out=sys.argv[1:]\nwith zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:\n for path,dirs,files in os.walk(root):\n  dirs.sort()\n  for name in sorted(files):\n   full=os.path.join(path,name);rel=os.path.basename(root)+"/"+"/".join(os.path.relpath(full,root).split(os.sep))\n   info=zipfile.ZipInfo(rel,(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16\n   with open(full,"rb") as src,z.open(info,"w",force_zip64=True) as dest:shutil.copyfileobj(src,dest,1048576)\n';
execFileSync(join(pythonHome,'python.exe'),['-c',zipScript,destination,zip],{windowsHide:true,timeout:300000});
const digest=sha(await readFile(zip));await writeFile(zip+'.sha256',digest+'  '+basename(zip)+'\n');
console.log(JSON.stringify({directory:destination,zip,sha256:digest,files:files.length,uncompressedBytes:files.reduce((n,f)=>n+f.bytes,0),zipBytes:(await stat(zip)).size,developmentBuild:dirty}));
