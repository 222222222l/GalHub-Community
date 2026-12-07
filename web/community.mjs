import {uiMarkup, uiText} from './ui-text.mjs';
import {connectAccount} from './community-account.mjs';

const $=id=>document.getElementById(id);
const genres={
  'visual-novel':'Galgame',
  romance:uiText('恋爱与乙女'),
  mystery:uiText('悬疑推理'),
  rpg:uiText('叙事 RPG'),
  'interactive-film':uiText('互动影游'),
  other:uiText('其他')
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
  if(label)label.textContent=theme==='light'?uiText('夜'):uiText('昼');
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
  render();notify((active?uiText('已移出本机收藏'):uiText('已加入本机收藏'))+(persistent?'':uiText('（仅本次浏览有效）')));
}
function size(bytes){
  return Number.isFinite(bytes)?(bytes<1024?bytes+' B':bytes<1048576?Math.round(bytes/1024)+' KB':(bytes/1048576).toFixed(1)+' MB'):'';
}
function language(code){
  return uiText({'zh-CN':'简体中文',en:'英语','ja-JP':'日本語','zh/ja':'中 / 日双语','zh/en/ja':'中 / 英 / 日'}[code]||code||'');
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
    const like=kind==='like',label=like?uiText('点赞'):uiText('收藏'),active=like?Boolean(member?.likes?.includes(game.id)):saved.has(game.id);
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
    b.setAttribute('aria-label',label+'《'+game.title+uiText('》，共 ')+count);
    b.title=member?(active?uiText('取消'):'')+label:(like?uiText('登录后点赞'):uiText('收藏到本机，数量为账号收藏数'));
    group.append(b);
  }
  return group;
}
function details(game){
  detailGame=game;
  const pic=el('div','dialog-picture');art(game,pic,true);
  const text=el('div','detail-body'),title=el('h2','',game.title);title.id='detail-title';
  const meta=el('div','detail-meta');
  for(const item of [game.authorName?uiText('作者')+' · '+game.authorName:'',language(game.language),size(game.size)?uiText('单文件')+' '+size(game.size):'',uiText('离线可玩')].filter(Boolean)){
    meta.append(el('span','detail-meta-chip',item));
  }
  text.append(el('span','category',genres[game.genre]||game.genre),title,meta);
  const tags=tagNodes(game);if(tags)text.append(tags);
  text.append(el('p','',game.description||uiText('暂无简介。')));
  const actions=el('div','detail-actions');
  actions.append(link(uiText('立即开演 ↗'),game.playUrl,'hero-play',true));
  if(game.downloadUrl)actions.append(link(uiText('下载离线 HTML'),game.downloadUrl,'plain'));
  if(game.shareUrl){
    const copy=button(uiText('复制分享链接'),'plain',async()=>{
      try{await navigator.clipboard.writeText(game.shareUrl);copy.textContent=uiText('已复制链接');notify(uiText('分享链接已复制'));}
      catch{
        let field=text.querySelector('.share-field');
        if(!field){field=el('input','share-field');field.readOnly=true;field.setAttribute('aria-label',uiText('分享链接'));field.value=game.shareUrl;text.append(field);}
        field.focus();field.select();
      }
    });
    actions.append(copy);
  }
  text.append(reactionButtons(game),actions);
  $('detail-content').replaceChildren(pic,text);
  $('details').showModal();$('close-detail').focus();
}
function localizedListing(item) {
  const copy = item.translations?.[document.documentElement.lang];
  return copy ? {...item,originalTitle:item.title,title:copy.title,description:copy.description,
    summary:copy.description,tags:copy.tags} : item;
}
function card(game,idx){
  const node=el('article','game-card'),picture=el('div','picture'),open=button('','image-button',()=>details(game));
  open.setAttribute('aria-label',uiText('查看《')+game.title+uiText('》详情'));
  art(game,open);
  const badges=el('div','card-badges');
  badges.append(el('span','badge-genre',genres[game.genre]||game.genre));
  const sz=size(game.size);if(sz)badges.append(el('span','badge-size',sz));
  picture.append(open,badges,el('span','card-index',String(idx+1).padStart(2,'0')),el('span','card-hover-cta',uiText('查看情报')));

  const body=el('div','card-text'),title=el('h3');
  title.append(button(game.title,'title-button',()=>details(game)));
  body.append(title,el('span','by',[game.authorName,language(game.language)].filter(Boolean).join(' · ')));
  const tags=tagNodes(game);if(tags)body.append(tags);
  body.append(el('p','',game.description||''));
  const foot=el('div','card-foot');
  foot.append(link(uiText('立即试玩 ↗'),game.playUrl,'play',true));
  if(game.downloadUrl)foot.append(link(uiText('离线 HTML'),game.downloadUrl,'plain'));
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
    t.setAttribute('aria-label',uiText('切换到《')+g.title+'》');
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
  $('feature-label').textContent=uiText('本期主打 · ')+(genres[g.genre]||g.genre);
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
    chip.append(document.createTextNode(genres[type]||type||uiText('全部')),el('span','chip-count',String(n)));
    chip.addEventListener('click',()=>{state.genre=type;storeView();render();});
    return chip;
  }));
}
function render(){
  $('favorites').setAttribute('aria-pressed',String(state.favorites));
  const favCount=state.games.filter(g=>saved.has(g.id)).length;
  $('favorite-count').textContent=ready&&favCount?' '+favCount:'';
  $('library-title').textContent=state.favorites?uiText('我的收藏'):uiText('全部作品');
  if(!ready)return;
  if(state.games.length)$('feature-reactions').replaceChildren(reactionButtons(state.games[state.featureIndex]));
  if(detailGame&&$('details').open)$('detail-content').querySelector('.reactions')?.replaceWith(reactionButtons(detailGame));
  renderFilters();
  const q=state.query.trim().toLocaleLowerCase();
  const rows=state.games.filter(g=>
    (!state.favorites||saved.has(g.id)) &&
    (!state.genre||g.genre===state.genre) &&
    [g.title,g.originalTitle,g.authorName,g.description,genres[g.genre],...(Array.isArray(g.tags)?g.tags:[])].join(' ').toLocaleLowerCase().includes(q)
  );
  if(state.sort==='oldest')rows.reverse();
  if(state.sort==='likes'||state.sort==='favorites'){
    const field=state.sort==='likes'?'likeCount':'favoriteCount';
    rows.sort((a,b)=>(b[field]||0)-(a[field]||0)||(b.updatedAt||'').localeCompare(a.updatedAt||'')||a.id.localeCompare(b.id));
  }
  if(state.sort==='title')rows.sort((a,b)=>a.title.localeCompare(b.title,document.documentElement.lang));
  $('community-grid').replaceChildren(...rows.map(card));
  $('community-count').textContent=rows.length+uiText(' 部');
  if(rows.length)setStatus('');
  else if(!state.games.length)setStatus(uiText('暂时还没有公开作品，点击右上角「投稿作品」发布第一部吧。'));
  else if(q||state.genre)setStatus(uiText('没有找到符合条件的作品。'),()=>{state.query=state.genre='';$('community-query').value='';storeView();render();},uiText('清除筛选'));
  else setStatus(uiText('还没有收藏。点击作品卡片上的收藏按钮即可加入。'),()=>switchView(false),uiText('浏览全部作品'));
}
function switchView(favorites){
  state.favorites=favorites;storeView();render();$('library').scrollIntoView({block:'start'});
}
async function load(){
  ready=false;setStatus(uiText('正在读取作品…'));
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
      if(data.state==='unconfigured'){setStatus(uiText('这台工作台尚未连接作品广场。'));return;}
      for(const game of data.games)if(!seen.has(game.id)){seen.add(game.id);games.push(game);}
      const next=data.nextCursor;
      if(next && (!/^\d+$/.test(next)||Number(next)<=Number(cursor)))throw Error();
      cursor=next;
    }while(cursor);
    state.games=games.map(localizedListing);state.featureIndex=0;
    ready=true;feature();render();scheduleAuto();
  }catch{
    setStatus(uiText('作品暂时无法加载，请检查网络后重试。'),load,uiText('重新加载'));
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
$('discover').onclick=e=>{e.preventDefault();if(!$('plugin-market').hidden)navigateHub('games');switchView(false);};
$('favorites').onclick=()=>{if(!$('plugin-market').hidden)navigateHub('games');switchView(!state.favorites);};
$('community-query').value=state.query;
$('community-query').oninput=e=>{state.query=e.target.value;storeView();render();};
if(!['recent','oldest','title','likes','favorites'].includes(state.sort))state.sort='recent';
$('sort').value=state.sort;
$('sort').onchange=e=>{state.sort=e.target.value;storeView();render();};
document.addEventListener('keydown',e=>{
  if(e.key==='/' && !e.metaKey && !e.altKey && !e.ctrlKey && !e.target.closest('input,textarea,select,[contenteditable=true]') && !$('details').open && !$('account-dialog').open){
    e.preventDefault();
    ($('plugin-market').hidden?$('community-query'):$('plugin-query')).focus();
  }
});
const pluginCategories={gameplay:uiText('轻玩法'),media:uiText('媒体接口'),asset:uiText('素材处理'),authoring:uiText('创作增强'),other:uiText('其他')};
const pluginGlyphs={gameplay:'◇',media:'◈',asset:'✂',authoring:'✦',other:'❖'};
const pluginSources={package:'.galhub-plugin',github:uiText('GitHub 开源'),builtin:uiText('内置可选')};
const pluginFilterDefs=[
  ['',uiText('全部'),()=>true],
  ['official',uiText('官方可选'),item=>item.official],
  ['gameplay',uiText('轻玩法'),item=>item.category==='gameplay'],
  ['media',uiText('媒体接口'),item=>item.category==='media'],
  ['asset',uiText('素材处理'),item=>item.category==='asset'],
  ['authoring',uiText('创作增强'),item=>item.category==='authoring'],
  ['package',uiText('可下载包'),item=>item.sourceKind==='package'],
  ['github',uiText('GitHub 开源'),item=>item.sourceKind==='github'],
  ['community',uiText('社区投稿'),item=>!item.official]
];
let marketItems=[],marketFilter='',marketEpoch=0,marketLoaded=false;
const parentOrigin=new URLSearchParams(location.search).get('parent');
const studioBridge=location.pathname==='/studio'&&window.parent!==window&&/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(parentOrigin);
function pluginDownload(item){return `/api/community/plugins/${encodeURIComponent(item.id)}/${encodeURIComponent(item.version)}/download`;}
function copyText(value,trigger,label='复制 SHA-256'){
  if(!value)return;
  navigator.clipboard?.writeText(value).then(()=>{
    if(trigger){const prev=trigger.textContent;trigger.textContent=uiText('已复制 ✓');setTimeout(()=>{if(trigger.isConnected)trigger.textContent=prev||label;},1800);}
    notify(uiText('SHA-256 摘要已复制'));
  },()=>notify(uiText('浏览器未授权剪贴板，请打开详情手动复制')));
}
async function sendPlugin(item,trigger){
  if(trigger)trigger.disabled=true;
  const prev=trigger?.textContent;
  if(trigger)trigger.textContent=uiText('正在校验…');
  try{
    const response=await fetch(pluginDownload(item),{redirect:'error'});
    if(!response.ok)throw Error(uiText('插件包下载失败'));
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==item.size||bytes.byteLength>32*1024*1024)throw Error(uiText('文件大小与目录记录不符'));
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte=>byte.toString(16).padStart(2,'0')).join('');
    if(sha256!==item.sha256)throw Error(uiText('SHA-256 校验失败，已中止发送'));
    const {pluginId,pluginVersion,title,filename,official}=item;
    window.parent.postMessage({
      type:'galhub-plugin-import',listing:item.id,edition:item.version,pluginId,pluginVersion,title,filename,official,
      sourceUrl:item.repoUrl||new URL(pluginDownload(item),location.origin).href,
      sha256,bundle:new TextDecoder('utf-8',{fatal:true}).decode(bytes)
    },parentOrigin);
    notify(uiText('已发送至工作台，请在确认弹窗中核对后安装'));
  }catch(error){notify(error.message);}
  finally{if(trigger){trigger.disabled=false;trigger.textContent=prev||uiText('发送到工作台安装');}}
}
function openPluginDetail(item){
  detailGame=null;
  const wrap=el('div','plugin-detail');
  wrap.dataset.category=item.category||'other';
  const hero=el('div','plugin-detail-head');
  const emblem=el('div','plugin-emblem',pluginGlyphs[item.category]||'❖');
  emblem.setAttribute('aria-hidden','true');
  const headText=el('div','plugin-detail-heading');
  const pills=el('div','plugin-pills');
  pills.append(
    el('span','plugin-pill '+(item.official?'is-official':'is-community'),item.official?uiText('官方可选'):uiText('社区投稿')),
    el('span','plugin-pill is-source-'+item.sourceKind,pluginSources[item.sourceKind]||item.sourceKind),
    el('span','plugin-pill is-cat-'+(item.category||'other'),pluginCategories[item.category]||uiText('其他'))
  );
  const title=el('h2','',item.title);title.id='detail-title';
  const sub=el('div','plugin-detail-id');
  sub.append(el('code','',`${item.pluginId}@${item.pluginVersion}`));
  if(item.releaseTag)sub.append(el('span','detail-meta-chip','Tag · '+item.releaseTag));
  headText.append(pills,title,sub);
  hero.append(emblem,headText);

  const body=el('div','plugin-detail-body');
  const meta=el('div','detail-meta');
  for(const text of [
    item.authorName?uiText('作者')+' · @'+item.authorName:'',
    uiText('许可')+' · '+(item.license||uiText('未声明')),
    'Engine API v'+(item.engineApiVersion||1),
    item.format?uiText('格式')+' · '+item.format:'',
    item.sourceKind==='package'&&item.size?uiText('大小')+' · '+size(item.size):'',
    item.sourceKind==='package'?uiText('下载次数')+' · '+(item.downloads||0):'',
    item.updatedAt?uiText('更新')+' · '+new Date(item.updatedAt).toLocaleDateString(document.documentElement.lang):''
  ].filter(Boolean))meta.append(el('span','detail-meta-chip',text));
  body.append(meta,el('p','plugin-detail-desc',item.description||item.summary||uiText('暂无插件说明。')));

  const capBlock=el('div','plugin-detail-section');
  capBlock.append(el('h3','',uiText('声明能力（Capabilities）')));
  const caps=el('ul','plugin-capabilities');
  for(const cap of item.capabilities||[])caps.append(el('li','',cap));
  capBlock.append(caps);
  body.append(capBlock);

  if(item.sourceKind==='package'&&item.sha256){
    const shaBlock=el('div','plugin-detail-section');
    const rowHead=el('div','plugin-detail-rowhead');
    rowHead.append(el('h3','',uiText('SHA-256 校验摘要')));
    const copyBtn=button(uiText('复制完整摘要'),'plain is-compact',()=>copyText(item.sha256,copyBtn,uiText('复制完整摘要')));
    rowHead.append(copyBtn);
    const shaInput=el('input','share-field');shaInput.readOnly=true;shaInput.value=item.sha256;shaInput.setAttribute('aria-label',uiText('SHA-256 校验摘要'));
    shaInput.onclick=()=>shaInput.select();
    shaBlock.append(rowHead,shaInput);
    body.append(shaBlock);
  }

  const installBlock=el('div','plugin-detail-section');
  installBlock.append(el('h3','',uiText('安装方式')));
  if(item.sourceKind==='package'){
    installBlock.append(el('p','plugin-install-note',studioBridge
      ?uiText('点击下方「发送到工作台安装」会自动校验 SHA-256 并弹出工作台管理员确认窗口；也可下载 .galhub-plugin 后在「插件管理 → 导入自定义插件」手动选择。')
      :uiText('点击下载 .galhub-plugin 文件后，打开 GalHub 工作台右上角「更多 → 工作区插件管理」，在导入面板中选择该文件并核对 SHA-256 即可安装。')));
  }else if(item.sourceKind==='github'){
    installBlock.append(el('p','plugin-install-note',uiText('前往作者的 GitHub 仓库查看源码、说明文档与 Release 附件，确认安全后使用 scripts/package-plugins.mjs 打包或下载 .galhub-plugin 导入工作台。')));
  }else{
    installBlock.append(el('p','plugin-install-note',(item.installHint?uiText(item.installHint):'')||uiText('已随 GalHub 桌面版内置，直接在工作台「插件管理」中一键安装或启用，无需额外下载。')));
  }
  body.append(installBlock);

  if(!item.official||item.sourceKind==='github'){
    const warn=el('div','trust-callout');
    warn.append(el('strong','',uiText('安全提示 · 第三方自定义代码')),el('p','',item.sourceKind==='github'
      ?uiText('GitHub 仓库由社区作者独立维护，平台不自动拉取或执行远程代码。安装前请自行审阅源码与依赖许可。')
      :uiText('第三方插件将在本地工作台上下文中运行。请仅安装你信任且已核对 SHA-256 摘要的版本；官方保留能力与素材处理器入口默认隔离。')));
    body.append(warn);
  }

  const actions=el('div','detail-actions');
  if(item.sourceKind==='package'){
    if(studioBridge){
      const sendBtn=button(uiText('发送到工作台安装'),'hero-play',()=>sendPlugin(item,sendBtn));
      actions.append(sendBtn);
    }
    const dl=link(uiText('下载 ')+item.filename,pluginDownload(item),studioBridge?'plain':'hero-play');
    dl.download=item.filename;
    actions.append(dl);
    if(item.repoUrl&&/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(item.repoUrl)){
      actions.append(link(uiText('源码仓库 ↗'),item.repoUrl,'plain',true));
    }
  }else if(item.sourceKind==='github'&&item.repoUrl&&/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(item.repoUrl)){
    actions.append(link(uiText('打开 GitHub 仓库 ↗'),item.repoUrl,'hero-play',true));
  }else{
    actions.append(el('span','plugin-builtin-tag',uiText('✓ 已随桌面发行版内置')));
  }
  body.append(actions);
  wrap.append(hero,body);
  $('detail-content').replaceChildren(wrap);
  $('details').showModal();
  $('close-detail').focus();
}
function openPluginSpecDialog(){
  detailGame=null;
  const wrap=el('div','plugin-detail');
  wrap.dataset.category='authoring';
  const hero=el('div','plugin-detail-head');
  hero.append(el('div','plugin-emblem','✦'));
  const heading=el('div','plugin-detail-heading');
  const title=el('h2','',uiText('自定义插件制作与发布规范'));title.id='detail-title';
  heading.append(el('div','plugin-pills'),title,el('p','plugin-spec-sub',uiText('Engine API v1 · 零外部 CDN · 管理员显式确认安装')));
  hero.append(heading);
  const body=el('div','plugin-detail-body');
  const bullets=[
    [uiText('1. 两种插件形态'),uiText('支持标准扩展（JSON 包内含 manifest + 导出 activate(host) 的 ES 模块源码 + 可选 base64 assets），或声明式轻玩法包（format: "gameplay/v1"，含 <= 256 KiB 的 export default function player.mjs，自动通过离线语法校验）。')],
    [uiText('2. 清单与打包格式'),uiMarkup('文件命名为 <id>-<version>.galhub-plugin，上限 32 MiB；需声明唯一小写 pluginId、合法 semver 版本、engineApiVersion: 1 与 capabilities 列表。官方示例与打包脚本见仓库 scripts/package-plugins.mjs 与 docs/PLUGIN-AUTHORING.md。')],
    [uiText('3. 两种社区发布方式'),uiMarkup('登录后点击「发布插件」：① 直接上传 .galhub-plugin（服务端自动核对 SHA-256 与清单一致性）；② 提交 https://github.com/<owner>/<repo> 开源仓库链接与发行 Tag。提交后经审核上架，支持同 ID 迭代新版本与随时撤回。')],
    [uiText('4. 保留能力与安全边界'),uiText('第三方插件禁止冒用官方保留 ID、asset-processor/v1 或 studio.assistant / prompt.enhance / live2d.author / portrait.crop / asset.* 保留能力；从工作台导入时必须由管理员勾选显式信任确认，绝不静默执行。')]
  ];
  for(const [head,copy] of bullets){
    const sec=el('div','plugin-detail-section');
    sec.append(el('h3','',head),el('p','plugin-install-note',copy));
    body.append(sec);
  }
  const actions=el('div','detail-actions');
  actions.append(button(uiText('立即发布插件'),'hero-play',()=>{$('details').close();$('plugin-upload-entry').click();}));
  body.append(actions);
  wrap.append(hero,body);
  $('detail-content').replaceChildren(wrap);
  $('details').showModal();
  $('close-detail').focus();
}
function pluginCard(item,idx){
  const node=el('article','plugin-card');
  node.dataset.category=item.category||'other';
  node.dataset.source=item.sourceKind;
  node.dataset.official=String(item.official===true);

  const top=el('div','plugin-card-top');
  const pills=el('div','plugin-pills');
  pills.append(
    el('span','plugin-pill '+(item.official?'is-official':'is-community'),item.official?uiText('官方可选'):uiText('社区投稿')),
    el('span','plugin-pill is-source-'+item.sourceKind,pluginSources[item.sourceKind]||item.sourceKind)
  );
  const catTag=el('span','plugin-cat-label',(pluginGlyphs[item.category]||'❖')+' '+(pluginCategories[item.category]||uiText('其他')));
  top.append(pills,catTag);

  const head=el('div','plugin-card-head');
  const h3=el('h3');
  h3.append(button(item.title,'title-button',()=>openPluginDetail(item)));
  const idRow=el('div','plugin-id-row');
  idRow.append(el('code','plugin-id-code',`${item.pluginId}@${item.pluginVersion}`));
  if(item.authorName)idRow.append(el('span','plugin-author','@'+item.authorName));
  idRow.append(el('span','plugin-seq',String(idx+1).padStart(2,'0')));
  head.append(h3,idRow);

  const desc=el('p','plugin-desc',item.summary||item.description||'');

  const caps=el('ul','plugin-capabilities');
  const list=item.capabilities||[];
  for(const cap of list.slice(0,3))caps.append(el('li','',cap));
  if(list.length>3)caps.append(el('li','is-more',`+${list.length-3}`));

  node.append(top,head,desc,caps);

  if(item.sourceKind==='github'){
    const note=el('div','plugin-source-note is-github');
    note.append(el('span','',uiText('开源仓库外链 · 第三方代码请自行审查')));
    if(item.releaseTag)note.append(el('code','',item.releaseTag));
    node.append(note);
  }else if(item.sourceKind==='builtin'){
    const note=el('div','plugin-source-note is-builtin');
    note.textContent=uiText('随桌面版内置 · 工作台一键启用');
    node.append(note);
  }

  const foot=el('div','plugin-card-foot');
  if(item.sourceKind==='package'){
    if(studioBridge){
      const sendBtn=button(uiText('发送到工作台'),'play is-primary',()=>sendPlugin(item,sendBtn));
      foot.append(sendBtn);
      const dl=link(uiText('下载'),''+pluginDownload(item),'plain');
      dl.download=item.filename;
      foot.append(dl);
    }else{
      const dl=link(uiText('下载插件包'),pluginDownload(item),'play');
      dl.download=item.filename;
      foot.append(dl);
    }
  }else if(item.sourceKind==='github'&&item.repoUrl&&/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(item.repoUrl)){
    foot.append(link(uiText('GitHub 仓库 ↗'),item.repoUrl,'play is-cool',true));
  }else{
    foot.append(button(uiText('查看启用说明'),'plain is-grow',()=>openPluginDetail(item)));
  }
  if(item.sourceKind!=='builtin'){
    foot.append(button(uiText('详情'),'plain',()=>openPluginDetail(item)));
  }
  node.append(foot);
  return node;
}
function setPluginStatus(message,action,label){
  const box=$('plugin-status');box.hidden=!message;box.replaceChildren();
  if(message)box.append(document.createTextNode(message));
  if(action)box.append(button(label,'status-action',action));
}
function renderPluginFilters(){
  const container=$('plugin-filters');
  container.replaceChildren(...pluginFilterDefs.map(([key,label,pred])=>{
    const count=marketItems.filter(pred).length;
    const chip=el('button','chip');chip.type='button';chip.dataset.pluginFilter=key;
    chip.setAttribute('aria-pressed',String(key===marketFilter));
    chip.append(document.createTextNode(label),el('span','chip-count',String(count)));
    chip.addEventListener('click',()=>{marketFilter=key;renderMarket();});
    return chip;
  }));
}
function renderMarket(){
  const official=marketItems.filter(item=>item.official).length;
  const pkgs=marketItems.filter(item=>item.sourceKind==='package').length;
  const community=marketItems.length-official;
  $('plugin-counts').textContent=uiText`官方可选 ${official} · 可下载包 ${pkgs} · 社区插件 ${community} · 总计 ${marketItems.length}`;
  if($('stat-plugin-official'))$('stat-plugin-official').textContent=String(official);
  if($('stat-plugin-packages'))$('stat-plugin-packages').textContent=String(pkgs);
  if($('stat-plugin-community'))$('stat-plugin-community').textContent=String(community);
  if($('stat-plugin-total'))$('stat-plugin-total').textContent=String(marketItems.length);
  renderPluginFilters();
  const q=$('plugin-query').value.trim().toLowerCase(),sort=$('plugin-sort').value;
  const activeDef=pluginFilterDefs.find(([key])=>key===marketFilter)||pluginFilterDefs[0];
  const rows=marketItems.filter(item=>activeDef[2](item)&&[item.title,item.originalTitle,item.pluginId,item.description,item.authorName,pluginCategories[item.category],...(item.tags||[]),...(item.capabilities||[])].join(' ').toLowerCase().includes(q));
  rows.sort((left,right)=>(sort==='downloads'?(right.downloads||0)-(left.downloads||0):0)||(sort==='official'?Number(right.official)-Number(left.official)||Number(right.sourceKind==='package')-Number(left.sourceKind==='package'):0)||(sort==='name'?left.title.localeCompare(right.title,document.documentElement.lang):(right.updatedAt||'').localeCompare(left.updatedAt||''))||left.title.localeCompare(right.title,document.documentElement.lang));
  $('plugin-grid').replaceChildren(...rows.map(pluginCard));
  if($('plugin-count-badge'))$('plugin-count-badge').textContent=rows.length+uiText(' 个');
  if($('plugin-list-title'))$('plugin-list-title').textContent=marketFilter?activeDef[1]:uiText('全部插件');
  if(!marketLoaded)return;
  if(rows.length)setPluginStatus('');
  else if(!marketItems.length)setPluginStatus(uiText('插件市场暂无公开条目，点击上方「发布插件」提交首个社区插件。'));
  else setPluginStatus(uiText('没有找到符合筛选条件的插件。'),()=>{marketFilter='';$('plugin-query').value='';renderMarket();},uiText('清除筛选'));
}
async function loadMarket(){
  const epoch=++marketEpoch;marketLoaded=false;setPluginStatus(uiText('正在读取插件目录…'));
  try{
    const items=[],seen=new Set();let cursor='';
    do{
      const url=new URL('/api/community/plugins',location.origin);
      url.searchParams.set('limit','48');
      if(cursor)url.searchParams.set('cursor',cursor);
      const res=await fetch(url,{headers:{accept:'application/json'}});
      if(!res.ok)throw Error(uiText('插件目录暂时不可用'));
      const page=await res.json();
      if(!Array.isArray(page.plugins))throw Error(uiText('插件目录数据格式异常'));
      items.push(...page.plugins);
      cursor=page.nextCursor;
      if(cursor&&seen.has(cursor))throw Error(uiText('目录分页异常'));
      if(cursor)seen.add(cursor);
    }while(cursor&&items.length<256);
    if(epoch===marketEpoch){marketItems=items.map(item=>item.translations?.[document.documentElement.lang] ? localizedListing(item) : item.official ? {...item,title:uiText(item.title),summary:uiText(item.summary || ''),description:uiText(item.description || ''),originalTitle:item.title} : item);marketLoaded=true;renderMarket();}
  }catch(error){
    if(epoch===marketEpoch){marketLoaded=true;setPluginStatus(error.message||uiText('插件目录暂时不可用，请重试。'),loadMarket,uiText('重新加载'));}
  }
}
function hub(tab){
  const plugins=tab==='plugins';
  $('games-hub').hidden=plugins;
  $('plugin-market').hidden=!plugins;
  document.body.dataset.hub=plugins?'plugins':'games';
  document.title=(plugins?uiText('插件市场'):uiText('作品广场'))+' · GalHub';
  if($('brand-badge'))$('brand-badge').textContent=plugins?uiText('插件市场'):uiText('作品广场');
  for(const node of document.querySelectorAll('[data-hub-tab]')){
    const active=node.dataset.hubTab===(plugins?'plugins':'games');
    node.setAttribute('aria-selected',String(active));
    node.tabIndex=active?0:-1;
  }
  if(plugins)void loadMarket();
}
function navigateHub(tab){
  const url=new URL(location.href);
  if(tab==='plugins')url.searchParams.set('tab','plugins');else url.searchParams.delete('tab');
  history.pushState(null,'',url);
  hub(tab);
}
const hubTabs=[...document.querySelectorAll('[data-hub-tab]')];
for(const [i,node] of hubTabs.entries()){
  node.onclick=()=>navigateHub(node.dataset.hubTab);
  node.onkeydown=e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    e.preventDefault();
    const target=hubTabs[(i+(e.key==='ArrowRight'?1:-1)+hubTabs.length)%hubTabs.length];
    target.focus();navigateHub(target.dataset.hubTab);
  };
}
$('plugin-spec-button')?.addEventListener('click',openPluginSpecDialog);
$('plugin-query').oninput=renderMarket;
$('plugin-sort').onchange=renderMarket;
window.addEventListener('popstate',()=>hub(new URLSearchParams(location.search).get('tab')));
hub(params.get('tab'));
void load();
updateReaction=await connectAccount({
  notify,
  onCatalogChange:()=>Promise.all([load(),loadMarket()]),
  onChange(user){member=user;saved=user?new Set(user.favorites):guestSaved;render();},
  onCounts(id,counts){
    const game=state.games.find(item=>item.id===id);
    if(game){Object.assign(game,counts);render();}
  }
});
