import {uiText} from './ui-text.mjs';
const $=id=>document.getElementById(id);let me,projects=[];
async function get(path){const r=await fetch(path);if(r.status===401){location.replace('/login');throw Error(uiText('登录已失效'));}const d=await r.json();if(!r.ok)throw Error(d.error);return d;}
const option=(id,name)=>{const o=document.createElement('option');o.value=id;o.textContent=name;return o;};
function play(){$('message').textContent=uiText('正在加载作品…');$('player').src='/api/viewer/play/'+encodeURIComponent($('projects').value)+'?sessionId='+encodeURIComponent($('sessions').value);}
function select(){const p=projects.find(p=>p.id===$('projects').value);$('sessions').replaceChildren(...(p?.sessions||[]).map(s=>option(s.id,s.name)));if(p?.sessions.length)play();else{$('player').removeAttribute('src');$('message').textContent=uiText('暂无可播放分支');}}
try{me=await get('/api/auth/me');$('identity').textContent=me.name+uiText(' · 只读播放');projects=(await get('/api/viewer/projects')).projects;$('projects').replaceChildren(...projects.map(p=>option(p.id,p.title)));select();if(!projects.length)$('message').textContent=uiText('暂无可播放作品');}catch(e){$('message').textContent=e.message;}
$('projects').onchange=select;$('sessions').onchange=play;
$('player').onload=()=>{try{const doc=$('player').contentDocument;if(doc?.contentType==='application/json'){$('message').textContent=JSON.parse(doc.body.textContent).error||uiText('播放失败');return;}}catch{}$('message').textContent='';};
$('logout').onclick=async()=>{const r=await fetch('/api/auth/logout',{method:'POST',headers:{'X-Studio-Token':me.token}});if(r.ok||r.status===401)location.replace('/login');};
setInterval(()=>get('/api/auth/me').catch(()=>{}),30000);
