import {readFile,readdir,access} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {assert,hash,MIME} from './util.mjs';
import {inspectWebgal} from './webgal-script.mjs';
import {WEBGAL_VERSION} from '../web/webgal-schema.mjs';
import {encodeRgbaPng} from './png-alpha.mjs';

export const RUNTIME_ROOT=fileURLToPath(new URL('../.runtime/webgal-4.6.6/',import.meta.url));
const runtimeRoot=()=>process.env.GAL_WEBGAL_RUNTIME_DIR||RUNTIME_ROOT;
export async function webgalCapabilities(){
  let runtime={status:'missing',version:WEBGAL_VERSION,message:'运行 npm run webgal:install 安装固定版本官方运行时'};
  try{const meta=JSON.parse(await readFile(join(runtimeRoot(),'dist','webgal-engine.json'),'utf8'));await readFile(join(runtimeRoot(),'dist','index.html'));assert(meta.version===WEBGAL_VERSION,'WebGAL 版本不匹配');runtime={status:'installed',version:meta.version,verification:'version-metadata',message:'运行时存在；安装脚本校验 npm 包完整性，运行行为另行验收'};}catch(e){if(e.code!=='ENOENT')runtime.message=e.message;}
  const sdk=[];for(const name of ['live2d.min.js','live2dcubismcore.min.js'])try{await access(join(runtimeRoot(),'dist','lib',name));sdk.push(name);}catch{}
  return {runtime,live2d:{status:sdk.length?'configured-unverified':'missing',files:sdk,message:'需用户提供许可 SDK；专用模型执行与兼容性尚未验证'},spine:{status:'unsupported',message:'固定版默认未启用 Spine runtime'},steam:{status:'host-required',message:'网页不提供 Steamworks 宿主'},desktop:{status:'not-integrated',message:'尚未接入桌面模板、签名与启动验收'},android:{status:'not-integrated',message:'尚未接入 Android 构建与设备验收；不代表系统没有 SDK'},customJavaScript:{status:'disabled',message:'源文件保留，执行扩展未启用'}};
}
async function runtimeFiles(){
  const capability=await webgalCapabilities();assert(capability.runtime.status==='installed',capability.runtime.message,409);
  const result=new Map();
  async function walk(dir,prefix=''){for(const item of await readdir(dir,{withFileTypes:true})){assert(!item.isSymbolicLink(),'运行时不能包含符号链接');const path=prefix+item.name;if(item.isDirectory())await walk(join(dir,item.name),path+'/');else result.set(path,await readFile(join(dir,item.name)));}}
  await walk(join(runtimeRoot(),'dist'));
  // No upstream sample game, credentials, or mutable editor data enters a build.
  for(const name of result.keys())if(name.startsWith('game/'))result.delete(name);
  result.set('LICENSE-WebGAL.txt',await readFile(join(runtimeRoot(),'LICENSE')));
  try{result.set('LICENSE-ResourceHanRounded.txt',await readFile(join(runtimeRoot(),'LICENSE-ResourceHanRounded')));}catch{}
  return result;
}
export async function compileWebgal(project,{previewId='',document=project.webgal,entry,fromLine}={}){
  assert(document,'当前作品没有 WebGAL 源文件');const report=inspectWebgal(document,document);
  assert(report.valid,'WebGAL 发布检查未通过：'+report.diagnostics.filter(d=>d.severity==='error').slice(0,5).map(d=>d.path+':'+d.line+' '+d.message).join('；'),422);
  const files=await runtimeFiles(),source=report.document;
  for(const f of source.files)files.set(f.path,Buffer.from(f.text));
  for(const r of source.resources)files.set(r.path,Buffer.from(r.data,'base64'));
  const defaultFile=(name,value)=>{if(!files.has(name))files.set(name,Buffer.from(value));};
  defaultFile('game/animation/animationTable.json','[]');defaultFile('game/flowchart.json',JSON.stringify({flowcharts:[{id:'main',name:project.title,type:'main',nodes:source.files.filter(f=>/^game\/scene\/.+\.txt$/.test(f.path)).map((f,i)=>({id:f.path,type:f.path===source.entry?'root':'chapter',position:{x:240*(i%3),y:140*Math.floor(i/3)},data:{label:f.path.slice(11),sceneName:f.path.slice(11),isRoot:f.path===source.entry}})),edges:report.edges.filter(e=>e.from!==e.to).map((e,i)=>({id:'edge-'+i,source:e.from,target:e.to}))}]}));defaultFile('game/template/template.json',JSON.stringify({name:'Studio WebGAL','webgal-version':WEBGAL_VERSION}));defaultFile('game/userStyleSheet.css','');
  for(const path of ['UI/Title/title.scss','Stage/TextBox/textbox.scss','Stage/Choose/choose.scss'])defaultFile('game/template/'+path,'');
  let config=(files.get('game/config.txt')||Buffer.from('Enable_Appreciation:true;\nEnable_Continue:true;\nEnable_flowchart:true;\n')).toString('utf8');
  config=config.split(/\r?\n/).filter(line=>!/^\s*(Game_key|Game_name):/.test(line)).join('\n');
  const key='studio-'+hash([project.id,project.revision,report.hash,previewId||'release']).slice(0,32);
  config+='\nGame_name:'+project.title.replace(/[:;\r\n]/g,' ')+';\nGame_key:'+key+';\n';files.set('game/config.txt',Buffer.from(config));
  const start=entry||source.entry;assert(source.files.some(f=>f.path===start),'预览场景不存在');
  if(fromLine!==undefined){assert(previewId&&Number.isInteger(fromLine)&&fromLine>0,'定位预览参数无效');const f=source.files.find(f=>f.path===start);files.set('game/scene/start.txt',Buffer.from(f.text.split(/\r?\n/).slice(fromLine-1).join('\n')));}
  else if(start!=='game/scene/start.txt'){
    assert(!source.files.some(f=>f.path==='game/scene/start.txt'),'官方运行时固定从 start.txt 启动；当前工程已有 start.txt，请在其中编写 changeScene 入口跳转，避免覆盖该文件',422);
    files.set('game/scene/start.txt',Buffer.from('changeScene:'+start.slice('game/scene/'.length)+';\n'));
  }
  const iconPixels=Buffer.alloc(512*512*4);for(let y=0;y<512;y++)for(let x=0;x<512;x++){const i=(y*512+x)*4,mark=Math.abs(x-256)+Math.abs(y-256)<156;iconPixels[i]=mark?225:33;iconPixels[i+1]=mark?242:87;iconPixels[i+2]=mark?234:72;iconPixels[i+3]=255;}
  const icon=encodeRgbaPng({width:512,height:512,pixels:iconPixels});defaultFile('icons/icon-512.png',icon);defaultFile('icons/apple-touch-icon.png',icon);
  files.set('index.html',Buffer.from(files.get('index.html').toString('utf8').replace('type="image/x-icon" href="./icons/favicon.ico"','type="image/png" href="./icons/icon-512.png"')));
  defaultFile('manifest.json',JSON.stringify({name:project.title,short_name:project.title.slice(0,12),start_url:'./',scope:'./',display:'standalone',background_color:'#101010',theme_color:'#215748',icons:[{src:'icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'}]}));
  if(!previewId){const prefix='studio-webgal-'+hash(project.id).slice(0,16)+'-',cache=prefix+hash([project.revision,report.hash]).slice(0,20),precache=[...files.keys()].filter(p=>!p.endsWith('webgal-serviceworker.js'));
    // Cache scope and deletion belong only to this work, including deployments below a URL prefix.
    files.set('webgal-serviceworker.js',Buffer.from(`const PREFIX=${JSON.stringify(prefix)},CACHE=${JSON.stringify(cache)},FILES=${JSON.stringify(precache)};\nself.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(p=>new URL(p,self.registration.scope).href))).then(()=>self.skipWaiting())));\nself.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));\nself.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)));});\n`));
  }
  files.set('README.txt',Buffer.from('WebGAL '+WEBGAL_VERSION+' / Studio\n以 HTTP 服务启动，支持网站子目录。安装 Node.js 后运行 node serve.mjs，打开显示的本地地址。\n这是独立玩家版本，不需要制作端、AI 服务或管理员 Token。\nWebGAL MPL-2.0 来源：https://github.com/OpenWebGAL/WebGAL\n运行时：npm webgal-engine@4.6.6。原 bundle 未修改；index.html 图标引用、Service Worker、图标、manifest 和游戏配置由 Studio 生成。\nPWA 缓存按作品隔离；本机地址由官方入口禁用 Service Worker。真实离线与更新流程仍需目标浏览器验证。\n'));
  files.set('serve.mjs',Buffer.from(STANDALONE_SERVER));
  const manifest={version:1,target:'webgal',runtimeVersion:WEBGAL_VERSION,projectId:project.id,revision:project.revision,sourceHash:report.hash,playerNamespace:key,preview:!!previewId,files:[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,data])=>({path,bytes:data.length,sha256:hash(data)}))};
  const manifestHash=hash(manifest);files.set('studio-build.json',Buffer.from(JSON.stringify({...manifest,manifestHash},null,2)));
  return {files,manifest:{...manifest,manifestHash},diagnostics:report.diagnostics};
}
const STANDALONE_SERVER=`import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url)),port=Number(process.env.PORT||8080);
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.txt':'text/plain','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.ttf':'font/ttf'};
createServer(async(req,res)=>{try{if(!['GET','HEAD'].includes(req.method))throw Error();const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),path=resolve(root,'.'+(name.endsWith('/')?name+'index.html':name));if(!path.startsWith(root.endsWith(sep)?root:root+sep))throw Error();const data=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);}catch{res.writeHead(404);res.end('Not found');}}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
`;
export function createWebgalPreviews(){
  const sessions=new Map();let server,opening;
  const expiryTimer=setInterval(()=>{for(const [id,s] of sessions)if(s.expires<=Date.now())sessions.delete(id);},60000);expiryTimer.unref();
  const close=id=>sessions.delete(id);
  async function listen(){if(server?.listening)return;if(opening)return opening;server=createServer((req,res)=>{
    try{assert(['GET','HEAD'].includes(req.method),'只读预览',405);assert(/^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host||''),'无效主机',403);
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),match=path.match(/^\/([a-f0-9]{48})\/(.*)$/);assert(match,'预览不存在',404);
      const session=sessions.get(match[1]);assert(session&&session.expires>Date.now(),'预览已关闭或过期',410);
      const file=match[2]||'index.html';assert(!file.split('/').some(p=>p==='..'||p==='.')&&!file.includes('\\'),'路径无效');const bytes=session.files.get(file);assert(bytes,'文件不存在',404);
      const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.txt':'text/plain','.ttf':'font/ttf','.woff2':'font/woff2',...MIME}[extname(file)]||'application/octet-stream';
      res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors "+session.origin});res.end(req.method==='HEAD'?undefined:bytes);
    }catch(e){res.writeHead(e.status||400);res.end(e.message);}
  });opening=new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});try{await opening;server.unref();}finally{opening=null;}}
  return {async create(project,options,owner,origin){for(const [id,s] of sessions)if(s.expires<Date.now())sessions.delete(id);assert(sessions.size<8,'预览窗口过多，请先关闭旧预览',429);const id=randomBytes(24).toString('hex');const build=await compileWebgal(project,{...options,previewId:id});await listen();sessions.set(id,{...build,owner,origin,expires:Date.now()+30*60*1000});const host=new URL(origin).hostname==='localhost'?'127.0.0.1':'localhost';return {id,url:'http://'+host+':'+server.address().port+'/'+id+'/',revision:project.revision,sourceHash:build.manifest.sourceHash,manifestHash:build.manifest.manifestHash,expiresIn:1800};},close(id,owner){assert(!sessions.has(id)||sessions.get(id).owner===owner,'预览不属于当前会话',403);close(id);},stop(){clearInterval(expiryTimer);sessions.clear();server?.close();}};
}
