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
  async session(key,size){
    for(const [token,slot] of uploads)if(slot.key===key||slot.expires<Date.now())uploads.delete(token);
    const token=randomBytes(24).toString('hex');
    uploads.set(token,{key,size,expires:Date.now()+600000});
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
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"});
    return res.end(practice.replace('<body>','<body><p class="practice-note">本机练习场 · 注册验证码显示在启动窗口，关闭窗口后练习记录清空</p>'));
  }
  if(req.method==='PUT'&&path.startsWith('/practice/upload/')){
    const token=path.slice('/practice/upload/'.length),slot=uploads.get(token);
    if(!slot||slot.expires<Date.now()){res.writeHead(404);return res.end();}
    if(uploadBusy){res.writeHead(409);return res.end();}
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
const html=await fogRadio(example),sha256=digest(html);
const seed=await catalog.begin('galhub-example',{title:'雾频来信',authorName:'雾港电台',projectId:'fog-radio',revision:1,rightsConfirmed:true,
  description:'凌晨四点五十六分，海雾里有人敲响了电台。戴上耳机，替凛回答，或者陪她一起开口。',genre:'visual-novel',language:'zh-CN',sha256,releaseId:sha256,size:html.length},{wholeWork:true});
save(keyFor(seed.id,seed.version),html);
await catalog.finish(seed.id,seed.version,'galhub-example');
await catalog.setCover(seed.id,seed.version,await readFile(new URL('rin.jpg',example)));
await catalog.change(seed.id,seed.version,'approve',null);
console.log('GalHub 本机发布练习场 '+origin+'/community');
console.log('关闭窗口会清空本次练习。输入 list 显示待审作品；输入 approve 加完整版本号，在本机上架。');
if(process.argv.includes('--open')&&process.platform==='win32'){
  spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/community'],{windowsHide:true,stdio:'ignore'}).unref();
}
const consoleInput=createInterface({input:process.stdin,output:process.stdout});
consoleInput.on('line',async line=>{
  try{
    const {items}=await catalog.pending();
    if(line.trim()==='list'){for(const item of items)console.log(item.title,item.version);if(!items.length)console.log('没有待审作品');return;}
    const match=/^approve ([a-f0-9]{32})$/.exec(line.trim());
    const item=match&&items.find(i=>i.version===match[1]);
    if(!item){console.log('输入 list 查看待审作品和版本号');return;}
    await catalog.change(item.id,item.version,'approve',null);console.log('已在本机上架',item.title);
  }catch(e){console.error(e.message);}
});
