import {createServer} from 'node:http';
import {pipeline} from 'node:stream/promises';
import {createGzip} from 'node:zlib';
import {accountService} from './accounts.mjs';
import {mailTransport} from './email.mjs';
import {readFile} from 'node:fs/promises';
import {createCatalog,digest} from './catalog.mjs';
import {createPluginCatalog} from './plugin-catalog.mjs';
import {googleStorage,Fault,requireValue} from './storage.mjs';

const assets=new Map(Object.entries({
  '/':['community.html','text/html'], '/community':['community.html','text/html'], '/studio':['community.html','text/html'],
  '/community.css':['community.css','text/css'], '/community.mjs':['community.mjs','text/javascript'],
  '/ui-text.mjs':['ui-text.mjs','text/javascript'], '/ui-locale.mjs':['ui-locale.mjs','text/javascript'],
  '/community-en.json':['community-en.json','application/json'], '/community-ja.json':['community-ja.json','application/json'],
  '/community-account.mjs':['community-account.mjs','text/javascript'],
  '/community-password.mjs':['community-password.mjs','text/javascript'],
  '/community-upload.mjs':['community-upload.mjs','text/javascript'],
  '/community-plugin-upload.mjs':['community-plugin-upload.mjs','text/javascript'],
  '/brand-icon.png':['brand-icon.png','image/png'], '/favicon.svg':['favicon.svg','image/svg+xml']
}));
const frameBridge=await readFile(new URL('./frame-storage.js',import.meta.url),'utf8');
const playerScript=await readFile(new URL('./player.js',import.meta.url),'utf8');
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function* withFrameBridge(source){
  let prefix=Buffer.alloc(0),inserted=false;
  function* opening(){
    const match=/^(?:\uFEFF)?\s*<!doctype html[^>]*>/i.exec(prefix.toString('utf8'));
    const end=match?Buffer.byteLength(match[0]):0;
    yield prefix.subarray(0,end);yield '<script>'+frameBridge+'</script>';yield prefix.subarray(end);
  }
  for await(const chunk of source){
    if(inserted){yield chunk;continue;}
    const part=Buffer.from(chunk.buffer,chunk.byteOffset,chunk.byteLength),n=Math.min(8192-prefix.length,part.length);
    prefix=Buffer.concat([prefix,part.subarray(0,n)]);
    if(prefix.length===8192){yield* opening();inserted=true;yield part.subarray(n);}
  }
  if(!inserted)yield* opening();
}
async function body(req,limit=16384) {
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;requireValue(size<=limit,413,'请求太大');chunks.push(chunk);}
  try {return JSON.parse(Buffer.concat(chunks));} catch {throw new Fault(400,'无效 JSON');}
}
export function cloudService({mode,bucket,storage=googleStorage(bucket),accountStore,deliverMail,playOrigin,creators='',reviewHash='',webRoot=new URL('./public/',import.meta.url)}) {
  const accounts=accountStore&&accountService(accountStore,deliverMail);
  const catalog=createCatalog(storage,playOrigin);
  const plugins=createPluginCatalog(storage);
  const owners=new Map(creators.split(',').filter(Boolean).map(entry=>{const [name,hash]=entry.split(':');return [hash,name];}));
  return createServer(async(req,res)=>{
    function send(status,type,data,extra={}) {
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra});
      res.end(data);
    }
    const json=(data,status=200)=>send(status,'application/json; charset=utf-8',JSON.stringify(data));
    async function sendEdition(key,generation,type,headers,frame=false){
      const source=storage.stream?await storage.stream(key,generation):[await storage.bytes(key,generation)].filter(Boolean);
      requireValue(source&&(!Array.isArray(source)||source.length),404,'作品文件不存在');
      const gzip=(req.headers['accept-encoding']||'').split(',').some(item=>{
        const [encoding,weight]=item.trim().toLowerCase().split(/\s*;\s*/);
        return encoding==='gzip'&&(weight===undefined||Number(weight.replace(/^q=/,''))>0);
      });
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',Vary:'Accept-Encoding',...(gzip?{'Content-Encoding':'gzip'}:{}),...headers});
      const html=frame?withFrameBridge(source):source;
      if(gzip)await pipeline(html,createGzip({level:1}),res);else await pipeline(html,res);
    }
    try {
      const url=new URL(req.url,'http://localhost'),p=url.pathname,method=req.method;
      const token=(req.headers['x-galhub-invite']||'').match(/^([A-Za-z0-9_-]{32,128})$/)?.[1];
      const tokenHash=token && digest(token);
      const owner=async()=>{const id=owners.get(tokenHash);if(id)return id;
        requireValue(accounts,403,'作者邀请码无效');return accounts.publishingOwner(token);};
      function reviewer(hash=tokenHash){requireValue(reviewHash && hash===reviewHash,403,'需要审核凭据');}
      if(method==='GET' && p==='/health')return json({mode});
      if(mode==='catalog'){
        res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' https://storage.googleapis.com/upload/storage/v1/; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
        if(method==='GET' && p==='/studio'){
          const policy=res.getHeader('Content-Security-Policy');
          res.setHeader('Content-Security-Policy',policy.replace("frame-ancestors 'none'","frame-ancestors http://127.0.0.1:* http://localhost:*"));
        }
        if(method==='GET' && assets.has(p)){
          const [file,type]=assets.get(p);
          return send(200,type+(type.startsWith('text/')?'; charset=utf-8':''),await readFile(new URL(file,webRoot)));
        }
        if(method==='GET' && ['/v1/games','/api/community/games'].includes(p))return json(await catalog.browse(url.searchParams));
        if(method==='GET'&&['/v1/plugins','/api/community/plugins'].includes(p))return json(await plugins.browse(url.searchParams));
        const metadataRoute=p.match(/^\/v1\/(plugin-review|review)\/([a-f0-9]{32})\/([a-f0-9]{32})\/translations$/);
        if(['GET','PUT'].includes(method) && metadataRoute){
          reviewer();
          const registry=metadataRoute[1]==='review'?catalog:plugins;
          if(method==='GET')return json(await registry.reviewMetadata(metadataRoute[2],metadataRoute[3]));
          return json(await registry.translate(metadataRoute[2],metadataRoute[3],await body(req,128*1024)));
        }
        if(method==='GET'&&p==='/v1/plugin-feed')return json({plugins:await plugins.feed()});
        const editionsRoute=p.match(/^\/v1\/plugins\/([a-f0-9]{32})\/versions$/);
        if(method==='GET' && editionsRoute)return json(await plugins.editions(editionsRoute[1]));
        const downloadRoute=p.match(/^\/(v1\/plugins|api\/community\/plugins|v1\/plugin-review)\/([a-f0-9]{32})(?:\/([a-f0-9]{32}))?\/download$/);
        if(method==='GET'&&downloadRoute){const [,scope,id,version]=downloadRoute,review=scope==='v1/plugin-review';if(review)reviewer();
          const item=await plugins.download(id,version,review);
          if(!review)await plugins.countDownload(id,item.version).catch(error=>console.warn('Download counter unavailable',error.name));
          return await sendEdition(item.key,item.generation,'application/octet-stream',{'Content-Disposition':`attachment; filename="${item.filename}"`,'Content-Security-Policy':"sandbox; default-src 'none'"});}
        if(method==='POST'&&p==='/v1/plugin-editions'){const author=await owner();reviewer(digest(String(req.headers['x-galhub-reviewer']||'')));const input=await body(req);return json(await plugins.begin(author,input,{official:input?.official===true}),201);}
        if(method==='GET'&&p==='/v1/plugin-review'){reviewer();return json(await plugins.pending());}
        const pluginAction=p.match(/^\/v1\/(plugin-submissions|plugin-review)\/([a-f0-9]{32})\/([a-f0-9]{32})\/(approve|withdraw|finish)$/);
        if(method==='POST'&&pluginAction){const [,scope,id,version,action]=pluginAction;if(scope==='plugin-review'&&action!=='finish'){reviewer();return json(await plugins.change(id,version,action));}if(scope==='plugin-submissions'&&action==='finish')return json(await plugins.finish(id,version,await owner()));}
        const pluginAccount=p.match(/^\/v1\/account\/(pluginSubmissions|uploadPlugin|finishPluginUpload|withdrawPlugin)$/);
        if(pluginAccount){requireValue(accounts,401,'请先登录');const {user}=await accounts.account(req,res,'me');requireValue(user,401,'请先登录');
          requireValue(req.headers['x-galhub-request']==='account',403,'请求来源无效');requireValue(req.headers['x-galhub-account']===user.id,409,'账号已切换');
          const author='member-'+user.id,action=pluginAccount[1];if(action==='pluginSubmissions'){requireValue(method==='GET',405,'无效请求方式');return json(await plugins.byOwner(author));}
          requireValue(method==='POST'&&/^application\/json\b/i.test(req.headers['content-type']||''),403,'请求来源无效');const origin=req.headers.origin;
          if(origin)requireValue(URL.canParse(origin)&&new URL(origin).origin===origin&&new URL(origin).host===req.headers.host,403,'请求来源无效');
          const input=await body(req);if(action==='uploadPlugin')return json(await plugins.begin(author,{...input,authorName:user.nickname},{origin}),201);
          requireValue([input?.id,input?.version].every(v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)),400,'投稿编号无效');
          return json(action==='finishPluginUpload'?await plugins.finish(input.id,input.version,author):await plugins.change(input.id,input.version,'withdraw',author));}
        const accountRoute=p.match(/^\/v1\/account\/(me|register|requestActivation|requestBinding|bind|requestReset|emailPassword|login|recover|logout|password|profile|setup|enable|like|favorite|credential|submissions|upload|finishUpload|withdraw)$/);
        if(accountRoute&&accounts){
          const action=accountRoute[1];
          async function includeReactions(result){
            if(result.user)Object.assign(result.user,await catalog.reactions(result.user));
            return result;
          }
          if(method==='GET'&&action==='me')return json(await includeReactions(await accounts.account(req,res,'me')));
          if(method==='GET'&&action==='submissions'){
            const {user}=await accounts.account(req,res,'me');requireValue(user,401,'请先登录');
            requireValue(req.headers['x-galhub-account']===user.id,409,'账号已切换');
            return json(await catalog.byOwner('member-'+user.id));
          }
          requireValue(method==='POST'&&!['me','submissions'].includes(action),405,'无效请求方式');
          requireValue(req.headers['x-galhub-request']==='account' && /^application\/json\b/i.test(req.headers['content-type']||''),403,'请求来源无效');
          const input=await body(req);
          if(['upload','finishUpload','withdraw'].includes(action)){
            const {user}=await accounts.account(req,res,'me');requireValue(user,401,'请先登录');
            requireValue(req.headers['x-galhub-account']===user.id,409,'账号已切换，请刷新页面');
            const author='member-'+user.id;
            if(action!=='upload'){
              requireValue([input?.id,input?.version].every(v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)),400,'投稿编号无效');
              if(action==='withdraw')return json(await catalog.change(input.id,input.version,'withdraw',author));
              return json(await catalog.finish(input.id,input.version,author));
            }
            requireValue(typeof input?.filename==='string'&&/\.html?$/i.test(input.filename),400,'请选择 .html 或 .htm 文件');
            requireValue(typeof input.title==='string'&&input.title.trim()&&input.title.trim().length<=120,400,'请填写作品名称，最多 120 字');
            const origin=req.headers.origin;
            if(origin)requireValue(URL.canParse(origin)&&new URL(origin).origin===origin&&new URL(origin).host===req.headers.host,403,'请求来源无效');
            const title=input.title.trim();
            const edition={title,description:input.description,genre:input.genre,language:input.language,rightsConfirmed:input.rightsConfirmed,
              authorName:user.nickname,projectId:'web-'+digest(title.normalize('NFC')),sha256:input.sha256,releaseId:input.sha256,size:input.size,revision:0};
            return json(await catalog.begin(author,edition,{memberHtml:true,origin,workId:input.workId}),201);
          }
          if(action==='like'||action==='favorite'){
            const {user}=await accounts.account(req,res,'me');requireValue(user,401,'请先登录');
            requireValue(req.headers['x-galhub-account']===user.id,409,'账号已切换，请刷新页面');
            const {counts,...mine}=await catalog.reactions(user,{gameId:input?.gameId,kind:action,active:input?.saved});
            return json({user:{...user,...mine},counts});
          }
          return json(await includeReactions(await accounts.account(req,res,action,input)));
        }
        if(method==='POST' && p==='/v1/editions'){
          const author=await owner();reviewer(digest(String(req.headers['x-galhub-reviewer']||'')));
          return json(await catalog.begin(author,await body(req),{wholeWork:true}),201);
        }
        const cover=p.match(/^\/api\/community\/covers\/([a-f0-9]{32})\/([a-f0-9]{32})$/);
        if(cover && method==='GET'){
          const bytes=await catalog.cover(cover[1],cover[2]);requireValue(bytes,404,'封面未公开');
          return send(200,'image/jpeg',bytes);
        }
        if(method==='POST' && p==='/v1/submissions')return json(await catalog.begin(await owner(),await body(req)),201);
        if(method==='GET' && p==='/v1/review'){reviewer();return json(await catalog.pending());}
        const route=p.match(/^\/v1\/(submissions|review)\/([a-f0-9]{32})\/([a-f0-9]{32})(?:\/(finish|withdraw|approve|download|cover))?$/);
        if(route){
          const [,scope,id,v,action]=route;
          if(scope==='review'){
            reviewer();
            if(method==='PUT' && action==='cover'){
              let size=0;const chunks=[];
              for await(const chunk of req){size+=chunk.length;requireValue(size<=512*1024,413,'封面上限为 512 KiB');chunks.push(chunk);}
              const cover=Buffer.concat(chunks);
              requireValue(cover.length>4 && cover.readUInt16BE(0)===0xffd8 && cover.readUInt16BE(cover.length-2)===0xffd9,400,'请上传 JPEG 封面');
              return json(await catalog.setCover(id,v,cover));
            }
            if(method==='POST' && ['approve','withdraw'].includes(action))return json(await catalog.change(id,v,action,null));
            if(method==='GET' && action==='download'){
              const item=await catalog.forReview(id,v);
              return await sendEdition(item.key,item.generation,'application/octet-stream',{'Content-Disposition':'attachment; filename=review.html'});
            }
          }else{
            const author=await owner();
            if(method==='GET' && !action)return json(await catalog.status(id,v,author));
            if(method==='POST' && action==='finish')return json(await catalog.finish(id,v,author));
            if(method==='POST' && action==='withdraw')return json(await catalog.change(id,v,action,author));
          }
        }
      }else if(mode==='player' && method==='GET'){
        if(p==='/player.js')return send(200,'text/javascript; charset=utf-8',playerScript);
        const route=p.match(/^\/(play|frame|download)\/([a-f0-9]{32})(?:\/([a-f0-9]{32}))?$/);
        if(route){
          const [,action,id,v]=route;
          const {summary,key,generation}=await catalog.publicRelease(id,v);
          if(action==='play'){
            const html='<!doctype html><html lang="zh"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>'+esc(summary.title)+' · GalHub</title><style>html,body,main,iframe{width:100%;height:100%;margin:0;border:0;background:#121218;display:block}</style><main data-frame="/frame/'+id+'/'+summary.version+'"></main><script src="/player.js" defer></script></html>';
            return send(200,'text/html; charset=utf-8',html,{'Content-Security-Policy':"default-src 'none'; frame-src 'self'; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});
          }
          if(action==='download')return await sendEdition(key,generation,'application/octet-stream',{'Content-Disposition':"attachment; filename=game.html; filename*=UTF-8''"+encodeURIComponent(summary.title+'.html'),'Content-Security-Policy':"sandbox; default-src 'none'"});
          return await sendEdition(key,generation,'text/html; charset=utf-8',{'Content-Security-Policy':"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; frame-src about:; connect-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"},true);
        }
      }
      throw new Fault(404,'资源不存在');
    }catch(error){if(res.headersSent){res.destroy();return;}json({error:error instanceof Fault?error.message:'服务暂时不可用'},error instanceof Fault?error.status:500);}
  });
}
if(process.env.K_SERVICE || process.env.GALHUB_RUN_CLOUD==='1'){
  const accountStore=process.env.MODE==='catalog' && process.env.ACCOUNT_BUCKET && googleStorage(process.env.ACCOUNT_BUCKET);
  const deliverMail=mailTransport({user:process.env.SMTP_USER,password:process.env.SMTP_PASSWORD,origin:process.env.COMMUNITY_ORIGIN});
  cloudService({mode:process.env.MODE,bucket:process.env.BUCKET,accountStore,deliverMail,playOrigin:process.env.PLAY_ORIGIN,creators:process.env.CREATORS,reviewHash:process.env.REVIEW_HASH}).listen(Number(process.env.PORT||8080),'0.0.0.0');
}
