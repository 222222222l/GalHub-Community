import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {readFile,writeFile,chmod,mkdir,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {assert} from './util.mjs';

export const ROLES={admin:'管理员',editor:'编辑者',viewer:'只读访客'};
const digest=value=>createHash('sha256').update(value).digest('hex');
const random=()=>randomBytes(32).toString('hex');
const COOKIE='gal_studio_session',SESSION_MS=12*60*60*1000;
const active=t=>!t.revokedAt&&(!t.expiresAt||Date.parse(t.expiresAt)>Date.now());
const publicToken=({hash,...t})=>t;
export async function createAuth(store,{legacyRoot=store.root}={}){
  await mkdir(store.root,{recursive:true});
  const file=join(store.root,'access.json'),initialFile=join(store.root,'initial-admin-token.txt'),pendingFile=join(store.root,'admin-rotation.pending.json');
  let data=await store.readJson(file,null);
  // Production authentication is independent of project/preview data. Migrate once;
  // an existing destination is authoritative and is never replaced on startup.
  if(!data&&resolve(legacyRoot)!==store.root){
    const legacy=await store.readJson(join(legacyRoot,'access.json'),null);
    if(legacy){
      try{const secret=await readFile(join(legacyRoot,'initial-admin-token.txt'),'utf8');await writeFile(initialFile,secret,{mode:0o600,flag:'wx'});}catch(e){if(!['ENOENT','EEXIST'].includes(e.code))throw e;}
      await store.atomic(file,legacy);data=legacy;
    }
  }
  if(!data){
    // Write the recovery secret first: interruption cannot leave an inaccessible admin.
    try{await writeFile(initialFile,'gal_'+random()+'_'+random()+'\n',{mode:0o600,flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
    const secret=(await readFile(initialFile,'utf8')).trim(),parts=secret.split('_');
    assert(/^gal_[a-f0-9]{64}_[a-f0-9]{64}$/.test(secret),'首次管理员 Token 文件无效，拒绝启动');
    data={version:1,primaryAdminId:parts[1],tokens:[{id:parts[1],name:'本机管理员',role:'admin',hash:digest(secret),createdAt:new Date().toISOString(),expiresAt:null,revokedAt:null}]};
    await store.atomic(file,data);await chmod(initialFile,0o600);
  }
  assert(data.version===1&&Array.isArray(data.tokens)&&data.tokens.length>0&&data.tokens.every(t=>Object.hasOwn(ROLES,t.role)&&/^[a-f0-9]{64}$/.test(t.id)&&/^[a-f0-9]{64}$/.test(t.hash)),'访问配置损坏，拒绝启动');
  if(!data.primaryAdminId){
    try{const secret=(await readFile(initialFile,'utf8')).trim(),t=data.tokens.find(t=>t.id===secret.split('_')[1]&&t.role==='admin'&&t.hash===digest(secret));if(t){data={...data,primaryAdminId:t.id};await store.atomic(file,data);}}
    catch(e){if(e.code!=='ENOENT')throw e;}
  }
  // A durable journal makes a crash between the hashed state and readable token
  // file recoverable, without ever silently generating another token on restart.
  async function finishRotation(pending){
    assert(/^gal_[a-f0-9]{64}_[a-f0-9]{64}$/.test(pending.token)&&pending.id===pending.token.split('_')[1]&&[pending.previousId,pending.id].includes(data.primaryAdminId),'管理员轮换记录无效，请由服务器所有者检查');
    if(data.primaryAdminId!==pending.id){
      const now=pending.createdAt;
      const next={...data,primaryAdminId:pending.id,tokens:[...data.tokens.map(t=>t.id===pending.previousId?{...t,revokedAt:now}:t),{id:pending.id,name:'本机管理员',role:'admin',hash:digest(pending.token),createdAt:now,expiresAt:null,revokedAt:null}]};
      await store.atomic(file,next);data=next;
    }
    await writeFile(initialFile,pending.token+'\n',{mode:0o600});await chmod(initialFile,0o600);
    await rm(pendingFile,{force:true});
  }
  const pending=await store.readJson(pendingFile,null);if(pending)await finishRotation(pending);
  if (typeof GALHUB_PERSONAL !== 'undefined') {
    const primary = data.tokens.find(t => t.id === data.primaryAdminId && t.role === 'admin' && active(t));
    assert(primary, '本机登录凭据无效，请从原版恢复本机凭据后重试');
    // Restrict this process without rewriting the previous version's credential store.
    data = {...data, tokens: [primary]};
  }
  await chmod(file,0o600);
  const sessions=new Map(),failures=new Map();
  const cookie=(req,value,age)=>COOKIE+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+((req.socket.encrypted||req.headers['x-forwarded-proto']==='https'||req.headers.origin?.startsWith('https://'))?'; Secure':'');
  const current=req=>{
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
    if(!raw)return null;
    const key=digest(raw),session=sessions.get(key),token=session&&data.tokens.find(t=>t.id===session.tokenId);
    if(!session||session.expires<=Date.now()||!token||!active(token)){sessions.delete(key);return null;}
    return {role:token.role,name:token.name,tokenId:token.id,sessionKey:key,csrf:session.csrf};
  };
  return {
    current,
    activeAdmin:id=>data.tokens.some(t=>t.id===id&&t.role==='admin'&&active(t)),
    storage:()=>({directory:store.root,adminTokenFile:initialFile,primaryAdminId:data.primaryAdminId||null,manualRotation:true}),
    async login(req,res,input){
      const address=req.socket.remoteAddress||'unknown',now=Date.now();
      for(const [k,v] of failures)if(v.until<=now)failures.delete(k);
      const attempt=failures.get(address)||{count:0,until:now+15*60*1000};
      assert(attempt.count<15,'登录尝试过多，请 15 分钟后重试',429);
      const secret=typeof input?.token==='string'?input.token.trim():'',id=secret.split('_')[1];
      const t=data.tokens.find(t=>t.id===id),valid=secret.length===133&&t&&active(t)&&timingSafeEqual(Buffer.from(t.hash,'hex'),Buffer.from(digest(secret),'hex'));
      if(!valid){attempt.count++;if(failures.size>=256&&!failures.has(address))failures.delete(failures.keys().next().value);failures.set(address,attempt);assert(false,'Token 无效、已过期或已撤销',401);}
      failures.delete(address);
      const previous=current(req);if(previous)sessions.delete(previous.sessionKey);
      for(const [k,s] of sessions)if(s.expires<=now)sessions.delete(k);
      const own=[...sessions].filter(([,s])=>s.tokenId===t.id);for(const [k] of own.slice(0,Math.max(0,own.length-31)))sessions.delete(k);
      if(sessions.size>=2048)sessions.delete(sessions.keys().next().value);
      const value=random();sessions.set(digest(value),{tokenId:t.id,expires:now+SESSION_MS,csrf:random()});
      res.setHeader('Set-Cookie',cookie(req,value,SESSION_MS/1000));
      return {role:t.role,name:t.name,redirect:t.role==='viewer'?'/viewer':'/'};
    },
    logout(req,res,user){sessions.delete(user.sessionKey);res.setHeader('Set-Cookie',cookie(req,'',0));},
    ...(typeof GALHUB_PERSONAL === 'undefined' ? {
    list:()=>data.tokens.map(publicToken),
    async issue(input){return store.lock('access',async()=>{
      assert(input&&typeof input==='object'&&!Array.isArray(input),'Token 配置无效');
      assert(typeof input.name==='string'&&input.name.trim().length>0&&input.name.trim().length<=80,'请填写 1–80 字的 Token 名称');
      assert(Object.hasOwn(ROLES,input.role),'角色无效');
      const days=Number(input.days??(input.role==='admin'?0:30));assert(Number.isInteger(days)&&days>=0&&days<=365,'有效期应为 0–365 天，0 表示永久');
      assert(data.tokens.filter(active).length<128,'有效 Token 最多 128 个，请先撤销旧 Token');
      const id=random(),secret='gal_'+id+'_'+random(),t={id,name:input.name.trim(),role:input.role,hash:digest(secret),createdAt:new Date().toISOString(),expiresAt:days?new Date(Date.now()+days*86400000).toISOString():null,revokedAt:null};
      let savedFile;
      if(input.role==='admin'){const directory=join(store.root,'admin-tokens');await mkdir(directory,{recursive:true,mode:0o700});savedFile=join(directory,id+'.txt');await writeFile(savedFile,secret+'\n',{mode:0o600,flag:'wx'});}
      const next={...data,tokens:[...data.tokens,t]};await store.atomic(file,next);data=next;
      return {token:secret,credential:publicToken(t),...(savedFile?{savedFile}:{})};
    });},
    async revoke(id){return store.lock('access',async()=>{
      const t=data.tokens.find(t=>t.id===id);assert(t,'Token 不存在',404);
      assert(id!==data.primaryAdminId||!active(t),'本机管理员 Token 请使用“手动轮换”，新 Token 会同步保存到固定文件',409);
      assert(t.role!=='admin'||!active(t)||data.tokens.some(x=>x.id!==id&&x.role==='admin'&&active(x)),'不能撤销最后一个有效管理员 Token',409);
      assert(t.role!=='admin'||t.expiresAt||t.revokedAt||data.tokens.some(x=>x.id!==id&&x.role==='admin'&&!x.expiresAt&&active(x)),'至少保留一个永久管理员 Token；请先创建新的永久管理员 Token',409);
      const next={...data,tokens:data.tokens.map(x=>x.id===id?{...x,revokedAt:new Date().toISOString()}:x)};
      await store.atomic(file,next);data=next;
      for(const [k,s] of sessions)if(s.tokenId===id)sessions.delete(k);
      return {ok:true};
    });},
    async rotateAdmin(expectedId){return store.lock('access',async()=>{
      assert(data.primaryAdminId,'本机管理员记录缺失，请由服务器所有者检查认证目录',409);
      if(expectedId!==undefined)assert(expectedId===data.primaryAdminId,'管理员 Token 已被其他操作轮换，请刷新页面后重试',409);
      const existing=await store.readJson(pendingFile,null);
      const next=existing||{previousId:data.primaryAdminId,id:random(),createdAt:new Date().toISOString()};
      if(!existing){next.token='gal_'+next.id+'_'+random();await store.atomic(pendingFile,next);}
      await finishRotation(next);
      for(const [key,s] of sessions)if(s.tokenId===next.previousId)sessions.delete(key);
      return {token:next.token,credential:publicToken(data.tokens.find(t=>t.id===next.id)),adminTokenFile:initialFile};
    });}
    } : {})
  };
}

const projectActions=new Set('asset-edit-nodes media-trim image-edit adopt-image-candidate scene-sequence character-crop character-media-profile character-rmbg image-layout-compile image-layout-detect script-inspect script-analyze script-import live2d-save live2d-generate manage duplicate assets-copy preview asset-chapters asset-metadata cover-media ui-media title-art-media character-media advance live2d-manage story-manage story-graph asset-remove fork edit manual dialogue-style ui-templates ui ui-crop ui-upload voice-translate dialogue-texts voice-volume audio-volume scene-effects audio-regions line-audio voice compose worldbook/generate worldbook/activate worldbook/apply polish media upload library-upload live2d-upload'.split(' '));
export function permitted(role,path,method){
  if(typeof GALHUB_PERSONAL !== 'undefined')return role==='admin';
  if(role==='admin')return true;
  if(path==='/api/auth/me'&&method==='GET'||path==='/api/auth/logout'&&method==='POST')return true;
  if(method==='GET'&&(path==='/viewer'||path==='/viewer.mjs'||path==='/auth.css'||path==='/favicon.svg'||path==='/brand-icon.png'||path==='/brand-emblem.png'||path==='/brand-logo.png'||path==='/api/viewer/projects'||/^\/api\/viewer\/play\/[a-zA-Z0-9_-]+$/.test(path)))return true;
  if(role==='viewer')return path==='/'&&method==='GET';
  if(role!=='editor')return false;
  if(/^\/api\/projects\/[a-zA-Z0-9_-]+\/episode-(?:save|freeze|check)$/.test(path))return method==='POST';
  if(/^\/api\/projects\/[a-zA-Z0-9_-]+\/game-export(?:-(?:options|download))?$/.test(path))return method==='GET'||method==='POST'&&path.endsWith('/game-export');
  if(/^\/api\/projects\/[a-zA-Z0-9_-]+\/game-export-cancel$/.test(path))return method==='POST';
  if(/^\/api\/projects\/[a-zA-Z0-9_-]+\/immersive(?:\/[a-f0-9]{64}(?:\/(?:cancel|media))?)?$/.test(path))return method==='GET'||method==='POST';
  if(method==='GET'&&(path==='/api/webgal/capabilities'||/^\/api\/projects\/[a-zA-Z0-9_-]+\/webgal(?:-(?:history|source|export|build|build-download))?$/.test(path)))return true;
  if(method==='POST'&&/^\/api\/projects\/[a-zA-Z0-9_-]+\/webgal-(?:inspect|apply|preview|close|restore|build|build-cancel)$/.test(path))return true;
  if(/^\/api\/studio-agent\/(?:info|chats(?:\/[a-zA-Z0-9_-]+(?:\/(?:messages|cancel|tool))?)?)$/.test(path))return method==='GET'||method==='POST';
  if(method==='GET'){
    if(['/api/plugins/market-updates','/api/community/studio','/api/models/qwen-image','/api/models/simple-immersive','/api/plugins','/api/gameplay-player.mjs','/api/script-skill','/api/bootstrap','/api/assets','/api/media-edit/capabilities','/api/jobs','/api/fonts','/api/live2d/health'].includes(path))return true;
    if(/^\/api\/plugins\/[a-z0-9-]+\/web\/[a-zA-Z0-9_-]+\.mjs$/.test(path))return true;
    if(/^\/api\/projects\/[a-zA-Z0-9_-]+(?:\/(?:backup|export|export-package|export-original|script-export))?$/.test(path))return true;
    if(/^\/api\/workflows\/[a-zA-Z0-9_-]+\/references$/.test(path))return true;
    return !path.startsWith('/api/')&&!['/access','/access.mjs'].includes(path);
  }
  if(method==='PUT'&&(/^\/api\/fonts\/[a-z0-9_-]{1,80}$/.test(path)||/^\/api\/projects\/[a-zA-Z0-9_-]+$/.test(path)))return true;
  if(method!=='POST')return false;
  if(['/api/scripts/analyze','/api/scripts/inspect','/api/scripts/import','/api/projects','/api/media/reference','/api/comfy/reference','/api/project-import','/api/project-import/inspect','/api/fonts'].includes(path))return true;
  if(/^\/api\/jobs\/[a-zA-Z0-9_-]+\/(?:retry|cancel)$/.test(path))return true;
  const action=path.match(/^\/api\/projects\/[a-zA-Z0-9_-]+\/(.+)$/)?.[1];
  return projectActions.has(action);
}

// Explicit fields: no model addresses, CLI paths, API keys, or node graph in editor bootstrap.
export function editorSettings(s){return {modelRouting:s.modelRouting||{},media:{assignments:s.media?.assignments||{}},provider:s.provider,model:s.model,apiProvider:s.apiProvider,piMode:s.piMode,piLocalModel:s.piLocalModel?{provider:s.piLocalModel.provider,model:s.piLocalModel.model,source:s.piLocalModel.source}:undefined,piProvider:s.piProvider,piModel:s.piModel,promptEnhancer:{enabled:s.promptEnhancer?.enabled},comfy:{assignments:s.comfy?.assignments||{},references:s.comfy?.references||{},autoGenerate:s.comfy?.autoGenerate}};}
export function editorWorkflow(w){return {backend:w.backend,id:w.id,name:w.name,kind:w.kind,supportedKinds:w.supportedKinds,uiAtlas:w.uiAtlas,uiTitleArt:w.uiTitleArt,requiresAlpha:w.requiresAlpha,backgroundRemoval:w.backgroundRemoval,bindings:(w.bindings||[]).map(b=>({source:b.source})),qwenImage21:Object.values(w.graph||{}).some(n=>n.class_type==='TextEncodeQwenImage21'),controls:(w.controls||[]).filter(c=>['width','height'].includes(c.input)&&c.type==='number').map(c=>({input:c.input,type:c.type,min:c.min,max:c.max,step:c.step,value:c.value??w.graph?.[c.node]?.inputs[c.input]*(c.scale||1)}))};}
