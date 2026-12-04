import {randomBytes, scrypt, timingSafeEqual, createHmac} from 'node:crypto';
import {promisify} from 'node:util';
import {passwordError} from '../../web/community-password.mjs';
import {digest} from './catalog.mjs';
import {Fault, requireValue} from './storage.mjs';
import {mailbox,issueMail,consumeMail} from './email.mjs';

const derive=promisify(scrypt);
const random=()=>randomBytes(32).toString('base64url');

const lifetime=7*24*3600;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const namePattern=/^[a-z0-9][a-z0-9_-]{2,31}$/;
const path=id=>'accounts/'+id+'.json';
const view=a=>({id:a.id,username:a.username,nickname:a.nickname,favorites:a.favorites,twoFactor:Boolean(a.secret),email:a.email||null});
function validPassword(value){
  const error=passwordError(value);
  requireValue(!error,400,error);
}
const nickname=v=>{requireValue(typeof v==='string'&&v.trim().length>=1&&v.trim().length<=40,400,'昵称须为 1–40 个字符');return v.trim();};
async function hash(p,salt){return (await derive(p,salt,32,{N:32768,maxmem:64*1024*1024})).toString('hex');}
function equal(a,b){return typeof a==='string'&&typeof b==='string'&&timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)));}
export function totp(secret,step){
  let bits='';for(const c of secret)bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');
  const key=Buffer.from(bits.match(/.{8}/g).map(s=>parseInt(s,2))),counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));const mac=createHmac('sha1',key).update(counter).digest();
  return String((mac.readUInt32BE(mac[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
function verifiedStep(secret,code,previous=-1){
  const now=Math.floor(Date.now()/30000);
  return [now-1,now,now+1].find(n=>n>previous&&equal(totp(secret,n),code));
}
function authorize(a,session){requireValue(a.sessions?.some(s=>s.hash===session&&s.until>Date.now()),401,'请重新登录');}
export function accountService(storage,deliver){
  const rates=new Map();
  function limit(key,max){
    const now=Date.now();for(const [k,v] of rates)if(v.until<=now)rates.delete(k);
    const v=rates.get(key)||{count:0,until:now+600000};
    requireValue(v.count<max&&rates.size<10000,429,'尝试次数过多，请稍后再试');v.count++;rates.set(key,v);
  }
  async function account(req,res,action,input){
    const studio=req.headers['x-galhub-client']==='studio';
    const cookie=studio?'__Host-galhub-studio':'__Host-galhub';
    const raw=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1)||'';
    const session=/^([a-f0-9]{64})\.([A-Za-z0-9_-]{43})$/.exec(raw);
    const address=String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').at(-1).trim();
    const login=['register','login','recover'].includes(action);
    const identified=login||['requestActivation','requestReset','emailPassword'].includes(action);
    const username=identified&&typeof input?.username==='string'?input.username.trim().toLowerCase():'';
    if(identified){limit('ip:'+address,60);requireValue(namePattern.test(username),400,'用户名须为 3–32 位字母、数字、下划线或短横线');limit('name:'+username,20);}
    const id=identified?digest(username):session?.[1],sessionHash=session&&digest(session[2]);
    if(!id&&action==='me')return {user:null};
    requireValue(id,401,'请先登录');
    const record=path(id);
    const a=(await storage.read(record)).games;
    if(action==='me'){
      if(!a.sessions?.some(s=>s.hash===sessionHash&&s.until>Date.now()))return {user:null};
      return {user:view(a)};
    }
    if(!identified){authorize(a,sessionHash);requireValue(req.headers['x-galhub-account']===id,409,'账号已切换，请刷新页面');}
    const mailActions=['requestActivation','requestReset','requestBinding','register','bind','emailPassword'];
    const email=mailActions.includes(action)?mailbox(input.email):null;
    if(['requestActivation','requestReset','requestBinding'].includes(action)){
      if(action==='requestBinding'){
        limit('sensitive:'+id,25);const p=input.currentPassword;
        requireValue(typeof p==='string'&&p.length>0&&[...p].length<=128&&equal(await hash(p,a.salt),a.passwordHash),401,'当前密码错误');
      }
      const purpose={requestActivation:'register',requestReset:'emailPassword',requestBinding:'bind'}[action];
      const validate=row=>{if(action==='requestBinding'){authorize(row,sessionHash);requireValue(row.passwordHash===a.passwordHash,401,'请重新验证身份');}};
      try{return await issueMail({storage,deliver,key:record,username:username||a.username,email,purpose,validate});}
      catch(error){
        if(action==='requestReset'&&error.status===429)return {message:'如果用户名与已验证邮箱匹配，重设邮件将发往该邮箱。'};
        throw error;
      }
    }
    if(action==='bind'){
      limit('sensitive:'+id,25);
      return storage.update(row=>{authorize(row,sessionHash);consumeMail(row,'bind',email,input.emailCode);row.email=email;return {user:view(row)};},record);
    }
    if(action==='emailPassword'){
      validPassword(input.password);
      const salt=random(),passwordHash=await hash(input.password,salt);
      return storage.update(row=>{
        consumeMail(row,'emailPassword',email,input.emailCode);
        Object.assign(row,{salt,passwordHash,sessions:[],credentialHash:null});
        delete row.pendingSecret;
        return {message:'密码已更新，请使用新密码登录。'};
      },record);
    }
    if(['password','setup','credential','enable'].includes(action))limit('sensitive:'+id,25);
    let salt,passwordHash,newSecret,step;
    if(['register','recover','password'].includes(action)){
      validPassword(input.password);salt=random();passwordHash=await hash(input.password,salt);
    }
    if(['login','password','setup','credential'].includes(action)){
      const p=action==='login'?input.password:input.currentPassword;
      requireValue(typeof p==='string'&&p.length>0&&[...p].length<=128,400,'请输入当前密码');
      const candidate=await hash(p,a.salt||'galhub-unused-login-salt');
      requireValue(equal(candidate,a.passwordHash),401,'用户名或密码错误');
    }
    if(action==='setup'){
      requireValue(!a.secret,409,'已启用两步验证');
      newSecret=Array.from(randomBytes(32),b=>alphabet[b&31]).join('');
    }
    if(action==='login'&&a.secret||action==='enable'){
      const secret=action==='enable'?a.pendingSecret:a.secret;
      requireValue(secret,409,'请重新设置验证器');
      step=verifiedStep(secret,input.code,a.lastStep);requireValue(step!==undefined,401,'请输入新的六位验证码');
    }
    const token=random(),recovery=random(),credential=id+'_'+random();
    const result=await storage.update(row=>{
      if(action==='register'){
        requireValue(!row.id,409,'此用户名已注册');
        consumeMail(row,'register',email,input.emailCode);
        Object.assign(row,{id,username,email,nickname:nickname(input.nickname||username),favorites:[],sessions:[]});
      }else{
        requireValue(row.id&&row.passwordHash===a.passwordHash,401,'请重新验证身份');
        if(!login)authorize(row,sessionHash);
      }
      if(action==='recover')requireValue(equal(digest(String(input.recovery||'')),row.recoveryHash),401,'用户名或恢复码错误');
      if(action==='login'||action==='enable'){
        requireValue(row.secret===a.secret&&row.pendingSecret===a.pendingSecret&&
          (step===undefined||step>(row.lastStep??-1)),401,'请使用新的验证码');
        if(step!==undefined)row.lastStep=step;
      }
      if(passwordHash){
        Object.assign(row,{salt,passwordHash,sessions:[],credentialHash:null});
        if(action!=='password')row.recoveryHash=digest(recovery);
        if(action==='recover'){delete row.secret;delete row.lastStep;}
        delete row.pendingSecret;delete row.mailChallenge;
      }
      if(action==='setup')row.pendingSecret=newSecret;
      if(action==='enable'){row.secret=row.pendingSecret;delete row.pendingSecret;row.sessions=[];row.credentialHash=null;}
      if(action==='profile')row.nickname=nickname(input.nickname);

      if(action==='credential')row.credentialHash=digest(credential);
      if(action==='logout')row.sessions=row.sessions.filter(s=>s.hash!==sessionHash);
      if(login||action==='password'||action==='enable'){
        row.sessions=row.sessions.filter(s=>s.until>Date.now()).slice(-7);
        row.sessions.push({hash:digest(token),until:Date.now()+lifetime*1000});
      }
      return {user:action==='logout'?null:view(row)};
    },record);
    if(login||['password','enable','logout'].includes(action)){
      const logout=action==='logout';
      res.setHeader('Set-Cookie',cookie+'='+(logout?'':id+'.'+token)+'; Path=/; Secure; HttpOnly; SameSite='+(studio?'None; Partitioned':'Strict')+'; Max-Age='+(logout?0:lifetime));
    }
    if(action==='register'||action==='recover')result.recovery=recovery;
    if(action==='setup')result.secret=newSecret;
    if(action==='credential')result.credential=credential;
    return result;
  }
  async function publishingOwner(token){
    const match=/^([0-9a-f]{64})_[A-Za-z0-9_-]{43}$/.exec(token||'');
    if(!match)throw new Fault(403,'发布凭证无效');
    const row=(await storage.read(path(match[1]))).games;
    requireValue(equal(row.credentialHash,digest(token)),403,'发布凭证无效或已更新');
    return 'member-'+row.id;
  }
  return {account,publishingOwner};
}
