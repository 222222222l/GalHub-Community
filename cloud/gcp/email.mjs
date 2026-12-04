import {randomBytes,timingSafeEqual} from 'node:crypto';
import {digest} from './catalog.mjs';
import {requireValue,Fault} from './storage.mjs';

const lifetime=15*60*1000;
const modes={register:'注册并激活账号',bind:'绑定邮箱',emailPassword:'重设密码'};
export function mailbox(value){
  const email=typeof value==='string'?value.trim().toLowerCase():'';
  requireValue(email.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email),400,'请输入有效邮箱');
  return email;
}
export function mailTransport({user,password,origin}){
  let transport;
  return async({to,username,purpose,code})=>{
    requireValue(user&&password&&origin,503,'邮件服务暂不可用');
    if(!transport){
      const {default:mailer}=await import('nodemailer');
      transport=mailer.createTransport({host:'smtp.qq.com',port:465,secure:true,auth:{user,pass:password},
        connectionTimeout:12000,greetingTimeout:12000,socketTimeout:20000,disableFileAccess:true,disableUrlAccess:true});
    }
    const link=new URL('/community',origin);link.hash=new URLSearchParams({mail:purpose,username,email:to,emailCode:code}).toString();
    try{
      const result=await transport.sendMail({from:{name:'GalHub 社区',address:user},to:{address:to,name:''},headers:{'X-GalHub-Verification':username+'-'+purpose},
        subject:'GalHub · '+modes[purpose]+' · '+username,text:'你正在为 GalHub 用户 '+username+' '+modes[purpose]+'。\n\n打开以下链接并在页面确认：\n'+link.href+'\n\n也可在社区账号窗口输入验证码：'+code+'\n\n验证码 15 分钟内有效，仅可使用一次。如果不是你本人操作，请忽略这封邮件。'});
      requireValue(result.accepted.length===1,503,'邮件未成功提交，请稍后重试');
    }catch{throw new Fault(503,'邮件未成功提交，请稍后重试');}
  };
}
function eligible(row,purpose,email){
  if(purpose==='register'){requireValue(!row.id,409,'此用户名已注册');return true;}
  if(purpose==='bind'){requireValue(row.id&&!row.email,409,'账号已绑定邮箱');return true;}
  return Boolean(row.id&&row.email===email);
}
export async function issueMail({storage,deliver,key,username,email,purpose,validate}){
  const record=(await storage.read(key)).games;
  validate(record);
  const message=purpose==='emailPassword'?'如果用户名与已验证邮箱匹配，重设邮件将发往该邮箱。':'请查收验证邮件，15 分钟内有效。';
  if(!eligible(record,purpose,email))return {message};
  const now=Date.now(),code=randomBytes(12).toString('hex'),hash=digest(code);
  await storage.update(row=>{
    const recent=(row.sent||[]).filter(t=>t>now-3600000);
    requireValue(recent.length<6&&(!recent.length||recent.at(-1)<=now-60000),429,'邮件请求过于频繁，请稍后再试');
    row.sent=[...recent,now];
  },'mail-limits/'+digest(email)+'.json');
  const issued=await storage.update(row=>{
    validate(row);if(!eligible(row,purpose,email))return false;
    const last=row.mailChallenge?.issued||0;
    requireValue(now-last>=60000,429,'请稍后再重新发送验证码');
    row.mailChallenge={email,purpose,hash,issued:now,expires:now+lifetime};return true;
  },key);
  if(issued){
    try{await deliver({to:email,username,purpose,code});}catch(err){
      await storage.update(row=>{if(row.mailChallenge?.hash===hash)delete row.mailChallenge;},key);throw err;
    }
  }
  return {message};
}
export function consumeMail(row,purpose,email,code){
  const proof=row.mailChallenge;
  requireValue(proof&&proof.purpose===purpose&&proof.email===email&&proof.expires>Date.now()&&
    typeof code==='string'&&/^[a-f0-9]{24}$/i.test(code)&&timingSafeEqual(Buffer.from(proof.hash),Buffer.from(digest(code.toLowerCase()))),400,'验证码无效或已过期，请重新申请');
  requireValue(eligible(row,purpose,email),400,'邮箱与账号不匹配');
  delete row.mailChallenge;
}
