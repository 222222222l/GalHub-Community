import {uiText} from './ui-text.mjs';
import {readSkinState,writeSkinState,toggleScheme,findSkin,applySkin} from './skins.mjs';
const $=id=>document.getElementById(id);
let skins=readSkinState(localStorage);
function theme(){const skin=findSkin(skins,skins.activeId);applySkin(document.documentElement,skin,localStorage);$('theme').textContent=skin.scheme==='dark'?uiText('☀ 开灯'):uiText('☾ 关灯');}
theme();$('theme').onclick=()=>{skins=toggleScheme(skins);writeSkinState(localStorage,skins);theme();};
$('token-file').onchange=async()=>{
  const file=$('token-file').files?.[0];if(!file)return;$('login-token').value='';
  try{if(file.size>1024)throw Error(uiText('Token 文件过大，请选择管理员 Token 文本文件'));const token=(await file.text()).trim();if(!/^gal_[a-f0-9]{64}_[a-f0-9]{64}$/.test(token))throw Error(uiText('Token 文件格式不正确'));$('login-token').value=token;$('message').textContent=uiText('已读取 Token，请点击登录。');}
  catch(e){$('message').textContent=e.message;}finally{$('token-file').value='';}
};
$('login-form').onsubmit=async e=>{e.preventDefault();$('submit').disabled=true;$('message').textContent=uiText('正在验证…');try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:$('login-token').value})});const d=await r.json();if(!r.ok)throw Error(d.error||uiText('登录失败'));$('login-token').value='';location.replace(d.redirect);}catch(e){$('message').textContent=e.message;}finally{$('submit').disabled=false;}};
