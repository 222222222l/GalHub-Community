// Loopback-only rehearsal. Catalog, account and player behavior use the shipping services.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {cloudService} from '../cloud/gcp/server.mjs';
import {createCatalog,digest,keyFor} from '../cloud/gcp/catalog.mjs';
import {Fault} from '../cloud/gcp/storage.mjs';
import {fogRadio} from './fog-radio.mjs';
import {createPluginCatalog,pluginKey} from '../cloud/gcp/plugin-catalog.mjs';
import {collectOfficialPluginSpecs} from './package-plugins.mjs';

const webRoot=new URL('../web/',import.meta.url);
const example=new URL('../examples/fog-radio/',import.meta.url);
const rows=new Map(), objects=new Map(), uploads=new Map();
let origin,uploadBusy=false,storedBytes=0;
const maxStored=128*1024*1024;
function save(key,data){
  if(storedBytes+data.length>maxStored)throw new Fault(413,'本次练习空间已满，请重新启动练习场。');
  const generation=digest(data);
  storedBytes+=data.length-(objects.get(key)?.data.length||0);
  objects.set(key,{generation,data});return generation;
}
const storage={
  async read(key='catalog'){return {games:structuredClone(rows.get(key)||{})};},
  async update(change,key='catalog'){
    const copy=structuredClone(rows.get(key)||{}),result=change(copy);
    rows.set(key,copy);return result;
  },
  async metadata(key){const obj=objects.get(key);return obj&&{size:obj.data.length,generation:obj.generation};},
  async bytes(key,gen){const obj=objects.get(key);return obj?.generation===gen?obj.data:null;},
  async remove(key,gen){const obj=objects.get(key);if(obj?.generation===gen){storedBytes-=obj.data.length;objects.delete(key);}},
  async putCover(key,data){return save(key,data);},
  async session(key,size,requestOrigin,contentType='text/html'){
    for(const [token,slot] of uploads)if(slot.key===key||slot.expires<Date.now())uploads.delete(token);
    const token=randomBytes(24).toString('hex');
    uploads.set(token,{key,size,contentType,expires:Date.now()+600000});
    return origin+'/practice/upload/'+token;
  }
};
async function listen(server){
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return 'http://127.0.0.1:'+server.address().port;
}
const player=cloudService({mode:'player',storage});
const playOrigin=await listen(player);
const catalog=createCatalog(storage,playOrigin);
const service=cloudService({mode:'catalog',storage,accountStore:storage,playOrigin,webRoot,
  deliverMail:async({code})=>console.log('练习邮箱验证码（仅本机有效） '+code)});
const serve=service.listeners('request')[0];
const practice=await readFile(new URL('community.html',webRoot),'utf8');
const app=createServer(async(req,res)=>{
  const path=req.url.split('?')[0];
  if(req.headers.host!==new URL(origin).host || (req.headers.origin&&req.headers.origin!==origin)){
    res.writeHead(403);return res.end();
  }
  if(req.method==='GET' && ['/','/community','/studio'].includes(path)){
    const ancestors=path==='/studio'?'http://127.0.0.1:* http://localhost:*':"'none'";
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':`default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors ${ancestors}; base-uri 'none'`});
    return res.end(practice.replace('<body>','<body><p class="practice-note">本机发布练习场 · 注册验证码显示在启动窗口，关闭窗口后本次练习记录清空</p>'));
  }
  if(req.method==='PUT'&&path.startsWith('/practice/upload/')){
    const token=path.slice('/practice/upload/'.length),slot=uploads.get(token);
    if(!slot||slot.expires<Date.now()){res.writeHead(404);return res.end();}
    if(uploadBusy){res.writeHead(409);return res.end();}
    if(req.headers['content-type']?.split(';')[0]!==slot.contentType){res.writeHead(415);return res.end();}
    if(Number(req.headers['content-length'])!==slot.size || storedBytes+slot.size>maxStored){res.writeHead(413);return res.end();}
    uploadBusy=true;uploads.delete(token);
    try{
      let received=0;const chunks=[];
      for await(const part of req){received+=part.length;if(received>slot.size)throw Error();chunks.push(part);}
      if(received!==slot.size)throw Error();
      if(!objects.has(slot.key))save(slot.key,Buffer.concat(chunks));
      res.writeHead(200);res.end();
    }catch{if(!res.headersSent)res.writeHead(400);res.end();}
    finally{uploadBusy=false;}
    return;
  }
  await serve(req,res);
});
origin=await listen(app);
const pluginCatalog=createPluginCatalog(storage);
if(!process.argv.some(arg=>['--no-seed-plugins','--seed-plugins=false'].includes(arg)))for(const {bundle,...spec} of await collectOfficialPluginSpecs()){
  const item=await pluginCatalog.begin('galhub-example',spec,{official:true});if(bundle){save(pluginKey(item.id,item.version),bundle);uploads.delete(item.uploadUrl.split('/').at(-1));await pluginCatalog.finish(item.id,item.version,'galhub-example');}await pluginCatalog.change(item.id,item.version,'approve');
}
const html=await fogRadio(example),sha256=digest(html);
const seedFog=await catalog.begin('galhub-example',{title:'雾频来信',authorName:'雾港电台',projectId:'fog-radio',revision:1,rightsConfirmed:true,
  description:'凌晨四点五十六分，海雾里有人敲响了电台。戴上耳机，替凛回答，或者陪她一起开口。约一分钟读完双结局。',genre:'mystery',tags:['海雾悬疑','经典示例','离线双线'],language:'zh-CN',sha256,releaseId:sha256,size:html.length},{wholeWork:true});
save(keyFor(seedFog.id,seedFog.version),html);
await catalog.finish(seedFog.id,seedFog.version,'galhub-example');
await catalog.setCover(seedFog.id,seedFog.version,await readFile(new URL('rin.jpg',example)));
await catalog.change(seedFog.id,seedFog.version,'approve',null);
try{
  const showcaseRoot=new URL('../examples/acg-showcase/',import.meta.url);
  const {showcases=[]}=JSON.parse(await readFile(new URL('index.json',showcaseRoot),'utf8'));
  // Seed in reverse so the flagship showcase appears first under default "recent" sort.
  for(const item of [...showcases].reverse()){
    const dir=new URL(item.id+'/',showcaseRoot);
    const body=await readFile(new URL(item.htmlFile,dir)),hash=digest(body);
    const cover=await readFile(new URL(item.coverFile,dir));
    const entry=await catalog.begin('galhub-example',{
      title:item.title,authorName:item.authorName,projectId:'showcase-'+item.id,revision:1,rightsConfirmed:true,
      description:item.description,genre:item.genre,tags:item.tags,language:item.language||'zh-CN',
      sha256:hash,releaseId:hash,size:body.length
    },{wholeWork:true});
    save(keyFor(entry.id,entry.version),body);
    await catalog.finish(entry.id,entry.version,'galhub-example');
    await catalog.setCover(entry.id,entry.version,cover);
    await catalog.change(entry.id,entry.version,'approve',null);
    await new Promise(r=>setTimeout(r,12));
  }
}catch{}
console.log('GalHub 本机发布练习场 '+origin+'/community');
console.log('关闭窗口会清空本次练习。输入 list 显示待审作品；输入 approve 加完整版本号，在本机上架。');
if(process.argv.includes('--open')&&process.platform==='win32'){
  spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/community'],{windowsHide:true,stdio:'ignore'}).unref();
}
const consoleInput=createInterface({input:process.stdin,output:process.stdout});
consoleInput.on('line',async line=>{
  try{
    const [command,prefix]=line.trim().split(/\s+/);
    if(['plugins','approve-plugin','withdraw-plugin'].includes(command)){
      const {items}=await pluginCatalog.pending();if(command==='plugins'){console.table(items.map(({title,version})=>({title,version})));return;}
      const candidates=[...items];if(command==='withdraw-plugin'){let cursor;do{const page=await pluginCatalog.browse(new URLSearchParams({limit:'48',cursor:cursor||''}));candidates.push(...page.plugins);cursor=page.nextCursor;}while(cursor);}
      const matches=candidates.filter(item=>prefix&&item.version.startsWith(prefix));if(matches.length!==1)throw Error('请输入唯一版本号前缀');const [item]=matches;await pluginCatalog.change(item.id,item.version,command.split('-')[0]);console.log(item.title,command);return;
    }
    const {items}=await catalog.pending();
    if(line.trim()==='list'){for(const item of items)console.log(item.title,item.version);if(!items.length)console.log('没有待审作品');return;}
    if(command==='withdraw'&&/^[a-f0-9]{32}$/.test(prefix)){const candidates=[...items,...(await catalog.byOwner('galhub-example')).items];const item=candidates.find(row=>row.version===prefix);if(item)await catalog.change(item.id,item.version,'withdraw',null);return;}
    const match=/^approve ([a-f0-9]{32})$/.exec(line.trim());
    const item=match&&items.find(i=>i.version===match[1]);
    if(!item){console.log('输入 list 查看待审作品和版本号');return;}
    await catalog.change(item.id,item.version,'approve',null);console.log('已在本机上架',item.title);
  }catch(e){console.error(e.message);}
});
