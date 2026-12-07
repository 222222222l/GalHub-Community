import {connectAccount} from './community-account.mjs';

const $=id=>document.getElementById(id);
const genres={
  'visual-novel':'Galgame',
  romance:'恋爱与乙女',
  mystery:'悬疑推理',
  rpg:'叙事 RPG',
  'interactive-film':'互动影游',
  other:'其他'
};
const params=new URLSearchParams(location.search);
const state={
  games:[],
  featureIndex:0,
  genre:params.get('genre')||'',
  query:params.get('q')||'',
  sort:params.get('sort')||'recent',
  favorites:params.get('view')==='saved'
};
const key='galhub.community.saved.v1';
const themeKey='galhub.community.theme.v1';
let saved=new Set(),ready=false,noticeTimer,autoTimer,heroPaused=false;
try{
  const ids=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(ids))saved=new Set(ids.filter(id=>typeof id==='string'));
}catch{}

function applyTheme(next){
  const theme=next==='light'?'light':'dark';
  document.documentElement.dataset.theme=theme;
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=theme==='light'?'#f3f5fa':'#090b12';
  const label=$('theme-label');
  if(label)label.textContent=theme==='light'?'夜':'昼';
  const toggle=$('theme-toggle');
  if(toggle)toggle.setAttribute('aria-pressed',String(theme==='light'));
}
try{applyTheme(localStorage.getItem(themeKey)||'dark');}catch{applyTheme('dark');}
$('theme-toggle')?.addEventListener('click',()=>{
  const next=document.documentElement.dataset.theme==='light'?'dark':'light';
  applyTheme(next);
  try{localStorage.setItem(themeKey,next);}catch{}
});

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
function coverSrc(game){
  return game.coverUrl||'/api/community/covers/'+game.id+'/'+game.version;
}
function art(game,container,priority=false){
  const fallback=()=>container.replaceChildren(el('span','art-fallback',game.title));
  if(!game.hasCover && !game.coverUrl){fallback();return;}
  const img=el('img');img.alt='';img.loading=priority?'eager':'lazy';img.decoding='async';
  img.src=coverSrc(game);
  img.onerror=fallback;container.replaceChildren(img);
}
function notify(message){
  clearTimeout(noticeTimer);$('toast').textContent=message;
  noticeTimer=setTimeout(()=>$('toast').textContent='',2400);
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
function size(bytes){
  return Number.isFinite(bytes)?(bytes<1048576?Math.round(bytes/1024)+' KB':(bytes/1048576).toFixed(1)+' MB'):'';
}
function language(code){
  return {'zh-CN':'简体中文',en:'英语','ja-JP':'日本語','zh/ja':'中 / 日双语','zh/en/ja':'中 / 英 / 日'}[code]||code||'';
}
function tagNodes(game){
  const tags=Array.isArray(game.tags)?game.tags.filter(t=>typeof t==='string'&&t.trim()).slice(0,3):[];
  if(!tags.length)return null;
  const wrap=el('div','card-tags');
  for(const t of tags)wrap.append(el('span','card-tag','#'+t.trim()));
  return wrap;
}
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
    b.setAttribute('aria-pressed',String(active));
    b.setAttribute('aria-label',label+'《'+game.title+'》，共 '+count);
    b.title=member?(active?'取消':'')+label:(like?'登录后点赞':'收藏到本机，数量为账号收藏数');
    group.append(b);
  }
  return group;
}
function details(game){
  detailGame=game;
  const pic=el('div','dialog-picture');art(game,pic,true);
  const text=el('div','detail-body'),title=el('h2','',game.title);title.id='detail-title';
  const meta=el('div','detail-meta');
  for(const item of [game.authorName?'作者 · '+game.authorName:'',language(game.language),size(game.size)?'单文件 '+size(game.size):'','离线可玩'].filter(Boolean)){
    meta.append(el('span','detail-meta-chip',item));
  }
  text.append(el('span','category',genres[game.genre]||game.genre),title,meta);
  const tags=tagNodes(game);if(tags)text.append(tags);
  text.append(el('p','',game.description||'暂无简介。'));
  const actions=el('div','detail-actions');
  actions.append(link('立即开演 ↗',game.playUrl,'hero-play',true));
  if(game.downloadUrl)actions.append(link('下载离线 HTML',game.downloadUrl,'plain'));
  if(game.shareUrl){
    const copy=button('复制分享链接','plain',async()=>{
      try{await navigator.clipboard.writeText(game.shareUrl);copy.textContent='已复制链接';notify('分享链接已复制');}
      catch{
        let field=text.querySelector('.share-field');
        if(!field){field=el('input','share-field');field.readOnly=true;field.setAttribute('aria-label','分享链接');field.value=game.shareUrl;text.append(field);}
        field.focus();field.select();
      }
    });
    actions.append(copy);
  }
  text.append(reactionButtons(game),actions);
  $('detail-content').replaceChildren(pic,text);
  $('details').showModal();$('close-detail').focus();
}
function card(game,idx){
  const node=el('article','game-card'),picture=el('div','picture'),open=button('','image-button',()=>details(game));
  open.setAttribute('aria-label','查看《'+game.title+'》详情');
  art(game,open);
  const badges=el('div','card-badges');
  badges.append(el('span','badge-genre',genres[game.genre]||game.genre));
  const sz=size(game.size);if(sz)badges.append(el('span','badge-size',sz));
  picture.append(open,badges,el('span','card-index',String(idx+1).padStart(2,'0')),el('span','card-hover-cta','查看情报'));

  const body=el('div','card-text'),title=el('h3');
  title.append(button(game.title,'title-button',()=>details(game)));
  body.append(title,el('span','by',[game.authorName,language(game.language)].filter(Boolean).join(' · ')));
  const tags=tagNodes(game);if(tags)body.append(tags);
  body.append(el('p','',game.description||''));
  const foot=el('div','card-foot');
  foot.append(link('立即试玩 ↗',game.playUrl,'play',true));
  if(game.downloadUrl)foot.append(link('离线 HTML',game.downloadUrl,'plain'));
  body.append(reactionButtons(game),foot);
  node.append(picture,body);
  return node;
}
function setStatus(message,action,label){
  const box=$('community-status');box.hidden=!message;box.replaceChildren();
  if(message)box.append(document.createTextNode(message));
  if(action)box.append(button(label,'status-action',action));
}
function scheduleAuto(){
  clearInterval(autoTimer);
  if(state.games.length<2||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  autoTimer=setInterval(()=>{
    if(heroPaused||document.hidden||$('details').open||$('account-dialog').open)return;
    state.featureIndex=(state.featureIndex+1)%state.games.length;
    feature();
  },8000);
}
function renderThumbs(){
  const rail=$('feature-thumbs');if(!rail)return;
  const total=state.games.length;rail.hidden=total<2;if(total<2){rail.replaceChildren();return;}
  rail.replaceChildren(...state.games.slice(0,8).map((g,i)=>{
    const t=button('','feature-thumb',()=>{state.featureIndex=i;feature();scheduleAuto();});
    t.setAttribute('role','tab');
    t.setAttribute('aria-selected',String(i===state.featureIndex));
    t.setAttribute('aria-label','切换到《'+g.title+'》');
    t.title=g.title;
    if(g.hasCover||g.coverUrl){
      const img=el('img');img.alt='';img.src=coverSrc(g);img.loading='lazy';
      img.onerror=()=>t.replaceChildren(el('span','feature-thumb-fallback',g.title.slice(0,4)));
      t.append(img);
    }else{
      t.append(el('span','feature-thumb-fallback',g.title.slice(0,4)));
    }
    return t;
  }));
}
function feature(){
  const total=state.games.length;$('feature').hidden=!total;if(!total)return;
  const g=state.games[state.featureIndex];
  art(g,$('feature-art'),true);
  $('feature-label').textContent='本期主打 · '+(genres[g.genre]||g.genre);
  $('feature-title').textContent=g.title;
  $('feature-summary').textContent=g.description||'';
  const meta=$('feature-meta');
  if(meta){
    meta.replaceChildren(...[g.authorName?'@'+g.authorName:'',language(g.language),size(g.size)].filter(Boolean).map(v=>el('span','meta-pill',v)));
  }
  $('feature-play').href=g.playUrl;
  $('feature-details').onclick=()=>details(g);
  $('position').textContent=String(state.featureIndex+1).padStart(2,'0')+' / '+String(total).padStart(2,'0');
  $('pager').hidden=total<2;
  $('feature-reactions').replaceChildren(reactionButtons(g));
  renderThumbs();
}
function storeView(){
  const url=new URL(location.href);
  for(const [k,v] of Object.entries({q:state.query,genre:state.genre,sort:state.sort==='recent'?'':state.sort,view:state.favorites?'saved':''})){
    if(v)url.searchParams.set(k,v);else url.searchParams.delete(k);
  }
  history.replaceState(null,'',url);
}
function renderFilters(){
  const pool=state.favorites?state.games.filter(g=>saved.has(g.id)):state.games;
  const counts=new Map();
  for(const g of pool)counts.set(g.genre,(counts.get(g.genre)||0)+1);
  const ordered=['visual-novel','romance','mystery','rpg','interactive-film'];
  const types=[...new Set([...ordered.filter(t=>state.games.some(g=>g.genre===t)||t==='visual-novel'||t==='romance'),...state.games.map(g=>g.genre)])];
  if(!types.includes(state.genre))state.genre='';
  $('filters').replaceChildren(...['',...types].map(type=>{
    const chip=el('button','chip');chip.type='button';chip.dataset.genre=type;
    chip.setAttribute('aria-pressed',String(type===state.genre));
    const n=type?(counts.get(type)||0):pool.length;
    chip.append(document.createTextNode(genres[type]||type||'全部'),el('span','chip-count',String(n)));
    chip.addEventListener('click',()=>{state.genre=type;storeView();render();});
    return chip;
  }));
}
function render(){
  $('favorites').setAttribute('aria-pressed',String(state.favorites));
  const favCount=state.games.filter(g=>saved.has(g.id)).length;
  $('favorite-count').textContent=ready&&favCount?' '+favCount:'';
  $('library-title').textContent=state.favorites?'我的收藏':'全部作品';
  if(!ready)return;
  if(state.games.length)$('feature-reactions').replaceChildren(reactionButtons(state.games[state.featureIndex]));
  if(detailGame&&$('details').open)$('detail-content').querySelector('.reactions')?.replaceWith(reactionButtons(detailGame));
  renderFilters();
  const q=state.query.trim().toLocaleLowerCase();
  const rows=state.games.filter(g=>
    (!state.favorites||saved.has(g.id)) &&
    (!state.genre||g.genre===state.genre) &&
    [g.title,g.authorName,g.description,genres[g.genre],...(Array.isArray(g.tags)?g.tags:[])].join(' ').toLocaleLowerCase().includes(q)
  );
  if(state.sort==='oldest')rows.reverse();
  if(state.sort==='likes'||state.sort==='favorites'){
    const field=state.sort==='likes'?'likeCount':'favoriteCount';
    rows.sort((a,b)=>(b[field]||0)-(a[field]||0)||(b.updatedAt||'').localeCompare(a.updatedAt||'')||a.id.localeCompare(b.id));
  }
  if(state.sort==='title')rows.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
  $('community-grid').replaceChildren(...rows.map(card));
  $('community-count').textContent=rows.length+' 部';
  if(rows.length)setStatus('');
  else if(!state.games.length)setStatus('暂时还没有公开作品，点击右上角「投稿作品」发布第一部吧。');
  else if(q||state.genre)setStatus('没有找到符合条件的作品。',()=>{state.query=state.genre='';$('community-query').value='';storeView();render();},'清除筛选');
  else setStatus('还没有收藏。点击作品卡片上的收藏按钮即可加入。',()=>switchView(false),'浏览全部作品');
}
function switchView(favorites){
  state.favorites=favorites;storeView();render();$('library').scrollIntoView({block:'start'});
}
async function load(){
  ready=false;setStatus('正在读取作品…');
  try{
    let cursor='';const games=[],seen=new Set();
    do{
      const url=new URL('/api/community/games',location.origin);
      url.searchParams.set('limit','48');
      if(cursor)url.searchParams.set('cursor',cursor);
      const response=await fetch(url,{headers:{accept:'application/json'}});
      if(!response.ok)throw Error();
      const data=await response.json();
      if(!Array.isArray(data.games))throw Error();
      if(data.state==='unconfigured'){setStatus('这台工作台尚未连接作品广场。');return;}
      for(const game of data.games)if(!seen.has(game.id)){seen.add(game.id);games.push(game);}
      const next=data.nextCursor;
      if(next && (!/^\d+$/.test(next)||Number(next)<=Number(cursor)))throw Error();
      cursor=next;
    }while(cursor);
    state.games=games;state.featureIndex=0;
    ready=true;feature();render();scheduleAuto();
  }catch{
    setStatus('作品暂时无法加载，请检查网络后重试。',load,'重新加载');
  }
}

$('feature').addEventListener('pointerenter',()=>{heroPaused=true;});
$('feature').addEventListener('pointerleave',()=>{heroPaused=false;});
$('feature').addEventListener('focusin',()=>{heroPaused=true;});
$('feature').addEventListener('focusout',()=>{heroPaused=false;});
$('previous').onclick=()=>{state.featureIndex=(state.featureIndex+state.games.length-1)%state.games.length;feature();scheduleAuto();};
$('next').onclick=()=>{state.featureIndex=(state.featureIndex+1)%state.games.length;feature();scheduleAuto();};
$('close-detail').onclick=()=>$('details').close();
$('details').addEventListener('click',e=>{
  if(e.target===$('details')){
    const r=$('details').getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('details').close();
  }
});
$('discover').onclick=e=>{e.preventDefault();switchView(false);};
$('favorites').onclick=()=>switchView(!state.favorites);
$('community-query').value=state.query;
$('community-query').oninput=e=>{state.query=e.target.value;storeView();render();};
if(!['recent','oldest','title','likes','favorites'].includes(state.sort))state.sort='recent';
$('sort').value=state.sort;
$('sort').onchange=e=>{state.sort=e.target.value;storeView();render();};
document.addEventListener('keydown',e=>{
  if(e.key==='/' && !e.metaKey && !e.altKey && !e.ctrlKey && !e.target.closest('input,textarea,select,[contenteditable=true]') && !$('details').open && !$('account-dialog').open){
    e.preventDefault();$('community-query').focus();
  }
});
void load();
updateReaction=await connectAccount({
  notify,
  onCatalogChange:load,
  onChange(user){member=user;saved=user?new Set(user.favorites):guestSaved;render();},
  onCounts(id,counts){
    const game=state.games.find(item=>item.id===id);
    if(game){Object.assign(game,counts);render();}
  }
});
