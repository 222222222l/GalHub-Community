import {connectAccount} from './community-account.mjs';
const $=id=>document.getElementById(id);
const genres={'visual-novel':'Galgame','interactive-film':'互动影游',mystery:'悬疑推理',romance:'恋爱与乙女',rpg:'叙事 RPG',other:'其他'};
const params=new URLSearchParams(location.search);
const state={games:[],featureIndex:0,genre:params.get('genre')||'',query:params.get('q')||'',sort:params.get('sort')||'recent',favorites:params.get('view')==='saved'};
const key='galhub.community.saved.v1';
let saved=new Set(),ready=false,noticeTimer;
try{const ids=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(ids))saved=new Set(ids.filter(id=>typeof id==='string'));}catch{}
function el(tag,cls,text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
}
function button(label,cls,action){
  const node=el('button',cls,label);node.type='button';node.addEventListener('click',action);return node;
}
function link(label,url,cls,blank=false){
  const node=el('a',cls,label);node.href=url;
  if(blank){node.target='_blank';node.rel='noopener noreferrer';}return node;
}
function art(game,container,priority=false){
  const fallback=()=>container.replaceChildren(el('span','art-fallback',game.title));
  if(!game.hasCover && !game.coverUrl){fallback();return;}
  const img=el('img');img.alt='';img.loading=priority?'eager':'lazy';img.decoding='async';
  img.src=game.coverUrl||'/api/community/covers/'+game.id+'/'+game.version;
  img.onerror=fallback;container.replaceChildren(img);
}
function notify(message){
  clearTimeout(noticeTimer);$('toast').textContent=message;
  noticeTimer=setTimeout(()=>$('toast').textContent='',2300);
}
let member=null,updateReaction,detailGame=null;
const pending=new Set();
const guestSaved=saved;
async function favorite(game){

  const active=saved.has(game.id);
  if(active)saved.delete(game.id);else saved.add(game.id);
  let persistent=true;
  try{localStorage.setItem(key,JSON.stringify([...saved]));}catch{persistent=false;}
  render();notify((active?'已移出本机收藏':'已加入本机收藏')+(persistent?'':'（仅本次浏览有效）'));
}
function size(bytes){return Number.isFinite(bytes)?(bytes<1048576?Math.round(bytes/1024)+' KB':(bytes/1048576).toFixed(1)+' MB'):'';}
function language(code){return {'zh-CN':'简体中文',en:'英语','ja-JP':'日本語','zh/en/ja':'中 / 英 / 日'}[code]||code||'';}
function reactionButtons(game){
  const group=el('div','reactions');
  for(const kind of ['like','favorite']){
    const like=kind==='like',label=like?'点赞':'收藏',active=like?Boolean(member?.likes?.includes(game.id)):saved.has(game.id);
    const count=(like?game.likeCount:game.favoriteCount)||0;
    const token=game.id+'/'+kind;
    const b=button((like?(active?'♥':'♡'):(active?'★':'☆'))+' '+label+' '+count,'reaction',async()=>{
      if(!member){
        if(!like){await favorite(game);return;}
        if($('details').open)$('details').close();$('account-entry').click();return;
      }
      if(pending.has(token))return;
      pending.add(token);b.disabled=true;
      try{await updateReaction(kind,game.id,!active);}catch(e){notify(e.message);}
      finally{pending.delete(token);render();}
    });
    b.dataset[like?'like':'save']=game.id;b.disabled=pending.has(token);
    b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',label+'《'+game.title+'》，共 '+count);
    b.title=member?(active?'取消':'')+label:(like?'登录后点赞':'收藏到本机，数量为账号收藏数');group.append(b);
  }
  return group;
}
function details(game){
  detailGame=game;
  const pic=el('div','dialog-picture');art(game,pic,true);
  const text=el('div','detail-body'),title=el('h2','',game.title);title.id='detail-title';
  text.append(el('span','category',genres[game.genre]||game.genre),title,el('div','detail-meta',[game.authorName,language(game.language),size(game.size)].filter(Boolean).join(' · ')),el('p','',game.description));
  const actions=el('div','detail-actions');actions.append(link('开始游玩 ↗',game.playUrl,'hero-play',true));
  if(game.downloadUrl)actions.append(link('下载 HTML',game.downloadUrl,'plain'));
  if(game.shareUrl){
    const copy=button('复制分享链接','plain',async()=>{
      try{await navigator.clipboard.writeText(game.shareUrl);copy.textContent='已复制';}
      catch{let field=text.querySelector('.share-field');if(!field){field=el('input','share-field');field.readOnly=true;field.setAttribute('aria-label','分享链接');field.value=game.shareUrl;text.append(field);}field.focus();field.select();}
    });actions.append(copy);
  }
  text.append(reactionButtons(game),actions);$('detail-content').replaceChildren(pic,text);$('details').showModal();$('close-detail').focus();
}
function card(game){
  const node=el('article','game-card'),picture=el('div','picture'),open=button('','image-button',()=>details(game));
  open.setAttribute('aria-label','查看《'+game.title+'》详情');art(game,open);
  picture.append(open);
  const body=el('div','card-text'),title=el('h3');title.append(button(game.title,'title-button',()=>details(game)));
  body.append(el('span','category',genres[game.genre]||game.genre),title,el('span','by',[game.authorName,language(game.language)].filter(Boolean).join(' · ')),el('p','',game.description));
  const foot=el('div','card-foot');foot.append(link('立即试玩 ↗',game.playUrl,'play',true));
  if(game.downloadUrl)foot.append(link(['下载 HTML',size(game.size)].filter(Boolean).join(' · '),game.downloadUrl,'plain'));
  body.append(reactionButtons(game),foot);node.append(picture,body);return node;
}
function setStatus(message,action,label){
  const box=$('community-status');box.hidden=!message;box.replaceChildren();
  if(message)box.append(document.createTextNode(message));if(action)box.append(button(label,'status-action',action));
}
function feature(){
  const total=state.games.length;$('feature').hidden=!total;if(!total)return;
  const g=state.games[state.featureIndex];art(g,$('feature-art'),true);
  $('feature-label').textContent='本期展映　/　'+(genres[g.genre]||g.genre);
  $('feature-title').textContent=g.title;$('feature-summary').textContent=g.description;
  $('feature-play').href=g.playUrl;$('feature-details').onclick=()=>details(g);
  $('position').textContent=(state.featureIndex+1)+' / '+total;$('pager').hidden=total<2;
  $('feature-reactions').replaceChildren(reactionButtons(g));
}
function storeView(){
  const url=new URL(location.href);
  for(const [k,v] of Object.entries({q:state.query,genre:state.genre,sort:state.sort==='recent'?'':state.sort,view:state.favorites?'saved':''})){
    if(v)url.searchParams.set(k,v);else url.searchParams.delete(k);
  }
  history.replaceState(null,'',url);
}
function render(){
  $('favorites').setAttribute('aria-pressed',String(state.favorites));
  $('favorite-count').textContent=ready&&saved.size?' · '+state.games.filter(g=>saved.has(g.id)).length:'';
  $('library-title').textContent=state.favorites?'我的收藏':'作品库';
  if(!ready)return;
  if(state.games.length)$('feature-reactions').replaceChildren(reactionButtons(state.games[state.featureIndex]));
  if(detailGame&&$('details').open)$('detail-content').querySelector('.reactions')?.replaceWith(reactionButtons(detailGame));
  for(const chip of $('filters').children)chip.setAttribute('aria-pressed',String(chip.dataset.genre===state.genre));
  const q=state.query.trim().toLocaleLowerCase();
  const rows=state.games.filter(g=>(!state.favorites||saved.has(g.id)) && (!state.genre||g.genre===state.genre) &&
    [g.title,g.authorName,g.description,genres[g.genre]].join(' ').toLocaleLowerCase().includes(q));
  if(state.sort==='oldest')rows.reverse();
  if(state.sort==='likes'||state.sort==='favorites'){
    const key=state.sort==='likes'?'likeCount':'favoriteCount';
    rows.sort((a,b)=>(b[key]||0)-(a[key]||0)||(b.updatedAt||'').localeCompare(a.updatedAt||'')||a.id.localeCompare(b.id));
  }
  if(state.sort==='title')rows.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
  $('community-grid').replaceChildren(...rows.map(card));$('community-count').textContent=rows.length+' 部作品';
  if(rows.length)setStatus('');
  else if(!state.games.length)setStatus('暂时还没有公开作品。');
  else if(q||state.genre)setStatus('没有找到符合条件的作品。',()=>{state.query=state.genre='';$('community-query').value='';storeView();render();},'清除筛选');
  else setStatus('还没有收藏。点击作品的收藏按钮即可加入。',()=>switchView(false),'浏览作品');
}
function switchView(favorites){
  state.favorites=favorites;storeView();render();$('library').scrollIntoView({block:'start'});
}
async function load(){
  ready=false;setStatus('正在读取作品…');
  try{
    let cursor='';const games=[],seen=new Set();
    do{
      const url=new URL('/api/community/games',location.origin);url.searchParams.set('limit','48');if(cursor)url.searchParams.set('cursor',cursor);
      const response=await fetch(url,{headers:{accept:'application/json'}});if(!response.ok)throw Error();
      const data=await response.json();if(!Array.isArray(data.games))throw Error();
      if(data.state==='unconfigured'){setStatus('这台工作台尚未连接作品广场。');return;}
      for(const game of data.games)if(!seen.has(game.id)){seen.add(game.id);games.push(game);}
      const next=data.nextCursor;if(next && (!/^\d+$/.test(next)||Number(next)<=Number(cursor)))throw Error();cursor=next;
    }while(cursor);
    state.games=games;state.featureIndex=0;
    const types=[...new Set(['visual-novel','interactive-film',...games.map(g=>g.genre)])];
    if(!types.includes(state.genre))state.genre='';
    $('filters').replaceChildren(...['',...types].map(type=>{const chip=button(genres[type]||type||'全部','chip',()=>{state.genre=type;storeView();render();});chip.dataset.genre=type;return chip;}));
    ready=true;feature();render();
  }catch{setStatus('作品暂时无法加载，请检查网络后重试。',load,'重新加载');}
}
$('previous').onclick=()=>{state.featureIndex=(state.featureIndex+state.games.length-1)%state.games.length;feature();};
$('next').onclick=()=>{state.featureIndex=(state.featureIndex+1)%state.games.length;feature();};
$('close-detail').onclick=()=>$('details').close();
$('details').addEventListener('click',e=>{if(e.target===$('details')){const r=$('details').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('details').close();}});
$('discover').onclick=e=>{e.preventDefault();switchView(false);};$('favorites').onclick=()=>switchView(!state.favorites);
$('community-query').value=state.query;$('community-query').oninput=e=>{state.query=e.target.value;storeView();render();};
if(!['recent','oldest','title','likes','favorites'].includes(state.sort))state.sort='recent';
$('sort').value=state.sort;$('sort').onchange=e=>{state.sort=e.target.value;storeView();render();};
document.addEventListener('keydown',e=>{if(e.key==='/' && !e.metaKey && !e.altKey && !e.ctrlKey && !e.target.closest('input,textarea,select,[contenteditable=true]') && !$('details').open){e.preventDefault();$('community-query').focus();}});
void load();
updateReaction=await connectAccount({notify,onCatalogChange:load,onChange(user){member=user;saved=user?new Set(user.favorites):guestSaved;render();},onCounts(id,counts){
  const game=state.games.find(item=>item.id===id);if(game){Object.assign(game,counts);render();}
}});
