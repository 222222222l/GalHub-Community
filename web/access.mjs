import {uiText} from './ui-text.mjs';
const $=id=>document.getElementById(id),roles={admin:'管理员',editor:'编辑者',viewer:'只读访客'};
let me,primaryAdminId,rotated=false;
async function api(path,body,method){
  const r=await fetch('/api/auth/'+path,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json',...(me?{'X-Studio-Token':me.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(r.status===401){location.replace('/login');throw Error(uiText('登录会话已结束，请用固定文件中的 Token 重新登录'));}
  const d=await r.json();if(!r.ok)throw Error(d.error||uiText('请求失败'));return d;
}
function showToken(d,message){
  $('issued-token').value=d.token;$('issued-token').type='password';$('reveal').textContent=uiText('显示');$('issued').hidden=false;
  $('message').textContent=message+(d.savedFile||d.adminTokenFile?uiText(' 保存位置：')+(d.savedFile||d.adminTokenFile):'');
}
async function refresh(){
  const data=await api('tokens');primaryAdminId=data.storage.primaryAdminId;$('admin-token-path').textContent=data.storage.adminTokenFile;$('tokens').replaceChildren();
  for(const t of data.tokens){
    const tr=document.createElement('tr'),expired=t.expiresAt&&Date.parse(t.expiresAt)<=Date.now(),primary=t.id===data.storage.primaryAdminId;
    for(const text of [t.name+(primary?'（固定文件）':'')+(t.id===me.tokenId?'（当前）':''),roles[t.role],t.expiresAt?new Date(t.expiresAt).toLocaleString():'永久 · 手动轮换 / 撤销',t.revokedAt?'已撤销':expired?'已过期':'有效']){const td=document.createElement('td');td.textContent=text;tr.append(td);}
    const td=document.createElement('td');
    if(primary)td.textContent=uiText('使用上方手动轮换');
    else if(!t.revokedAt){const b=document.createElement('button');b.textContent=uiText('撤销');b.onclick=async()=>{if(!confirm(uiText('撤销「')+t.name+uiText('」？相关会话会立即退出。')))return;b.disabled=true;try{await api('tokens/'+t.id,undefined,'DELETE');await refresh();$('message').textContent=uiText('已撤销');}catch(e){$('message').textContent=e.message;b.disabled=false;}};td.append(b);}
    tr.append(td);$('tokens').append(tr);
  }
}
try{me=await api('me');$('identity').textContent=me.name+' · '+roles[me.role];await refresh();}catch(e){$('message').textContent=e.message;}
$('token-role').onchange=()=>{$('token-days').value=$('token-role').value==='admin'?'0':'30';};
$('issue-form').onsubmit=async e=>{e.preventDefault();$('issue').disabled=true;try{const d=await api('tokens',{name:$('token-name').value,role:$('token-role').value,days:Number($('token-days').value)});showToken(d,d.savedFile?'管理员 Token 已持久保存。':'已创建，请保存 Token 后再离开此页面。');await refresh();}catch(e){$('message').textContent=e.message;}finally{$('issue').disabled=false;}};
$('rotate-admin').onclick=async()=>{
  if(!confirm(uiText('手动轮换本机管理员 Token？新 Token 将写入固定文件，旧 Token 及其登录会话立即失效；其他使用者不受影响。')))return;
  $('rotate-admin').disabled=true;
  try{const d=await api('admin/rotate',{expectedId:primaryAdminId});rotated=true;showToken(d,'已手动轮换，新的永久管理员 Token 已保存。请用新 Token 重新登录。');$('dismiss').textContent=uiText('前往重新登录');$('issue').disabled=true;document.querySelectorAll('#tokens button').forEach(b=>b.disabled=true);}
  catch(e){$('message').textContent=e.message;$('rotate-admin').disabled=false;}
};
$('reveal').onclick=()=>{const show=$('issued-token').type==='password';$('issued-token').type=show?'text':'password';$('reveal').textContent=show?uiText('隐藏'):uiText('显示');};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('issued-token').value);$('message').textContent=uiText('已复制');}catch{$('issued-token').type='text';$('issued-token').select();$('message').textContent=uiText('请手动复制选中的 Token');}};
$('dismiss').onclick=()=>{$('issued-token').value='';$('issued').hidden=true;$('message').textContent='';if(rotated)location.replace('/login');};
$('logout').onclick=async()=>{try{if(!rotated)await api('logout',{});$('issued-token').value='';location.replace('/login');}catch(e){$('message').textContent=e.message;}};
window.addEventListener('beforeunload',e=>{if($('issued-token').value){e.preventDefault();e.returnValue='';}});
