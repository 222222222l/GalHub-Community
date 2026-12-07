import {uiText} from './ui-text.mjs';
import {passwordError,passwordHint} from './community-password.mjs';
import {mountUpload} from './community-upload.mjs';
import {mountPluginUpload} from './community-plugin-upload.mjs';
const endpoint='/v1/account/';
const fields={
  username:[uiText('用户名'),'text','username'],nickname:[uiText('昵称'),'text','nickname'],
  email:[uiText('邮箱'),'email','email'],emailCode:[uiText('邮件验证码'),'text','one-time-code'],
  password:[uiText('密码'),'password','new-password'],currentPassword:[uiText('当前密码'),'password','current-password'],
  code:[uiText('验证器六位码'),'text','one-time-code'],recovery:[uiText('账号恢复码'),'password','off']
};
const forms={
  login:[uiText('登录'),'username','password','code'],requestActivation:[uiText('注册账号'),'username','email'],
  register:[uiText('激活并创建账号'),'username','email','emailCode','nickname','password'],
  requestBinding:[uiText('验证并绑定邮箱'),'email','currentPassword'],bind:[uiText('确认绑定邮箱'),'email','emailCode'],
  requestReset:[uiText('通过邮箱重设密码'),'username','email'],emailPassword:[uiText('保存新密码'),'username','email','emailCode','password'],
  recover:[uiText('用恢复码重设密码'),'username','recovery','password'],profile:[uiText('保存昵称'),'nickname'],
  password:[uiText('更改密码'),'currentPassword','password'],setup:[uiText('设置两步验证'),'currentPassword'],
  enable:[uiText('确认绑定验证器'),'code'],credential:[uiText('生成新的发布凭证'),'currentPassword']
};
export async function connectAccount({onChange,onCounts,onCatalogChange,notify}){
  const entry=document.querySelector('#account-entry'),dialog=document.querySelector('#account-dialog');
  const panel=dialog.querySelector('section'),status=dialog.querySelector('[role=status]');
  let user=null, generation=0,uploadIntent=false,uploadController;
  const studio=location.pathname==='/studio'&&window.parent!==window;
  let studioFile=null;
  if(studio)document.querySelector('.brand').href=location.href;
  const fragment=new URLSearchParams(location.hash.slice(1));
  let incoming=['register','bind','emailPassword'].includes(fragment.get('mail'))?Object.fromEntries(fragment):null;
  if(incoming)history.replaceState(null,'',location.pathname+location.search);
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('galhub-account'):null;
  function btn(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;}
  async function request(action,data){
    const res=await fetch(endpoint+action,{method:data?'POST':'GET',headers:{'Content-Type':'application/json','X-GalHub-Request':'account',...(studio?{'X-GalHub-Client':'studio'}:{}),'X-GalHub-Account':user?.id||''},...(data?{body:JSON.stringify(data)}:{})});
    const result=await res.json();if(!res.ok)throw Error(result.error||uiText('请求失败'));return result;
  }
  function setUser(next){user=next;entry.textContent=user?.nickname||uiText('登录 / 注册');onChange(user);}
  function clear(){uploadController?.abort();uploadController=null;dialog.classList.remove('is-wide');panel.replaceChildren();status.textContent='';status.classList.remove('is-ok');document.querySelector('#account-title').textContent=uiText('社区账号');}
  function message(text){const p=document.createElement('p');p.textContent=text;panel.append(p);}
  function secret(label,value,fn){clear();message(label);const output=document.createElement('input');output.readOnly=true;output.value=value;output.setAttribute('aria-label',label);output.onclick=()=>output.select();panel.append(output,btn(uiText('已保存，继续'),fn));}
  function upload(work){
    clear();uploadIntent=true;if(!user){form('login');status.textContent=uiText('请先登录，登录后即可上传作品。');return;}
    uploadIntent=false;document.querySelector('#account-title').textContent=uiText('上传作品');
    const controller=new AbortController(),id=user.id;uploadController=controller;
    mountUpload(panel,status,{initial:studioFile,work:work?.version?work:null,signal:controller.signal,showSubmissions,request:(action,data)=>{
      controller.signal.throwIfAborted();if(user?.id!==id)throw Error(uiText('账号已切换，请重新上传。'));return request(action,data);
    }});
  }
  let pluginUploadIntent=false;
  function pluginUpload(work){
    clear();pluginUploadIntent=!user;if(!user){form('login');status.textContent=uiText('请先登录以发布插件。');return;}
    dialog.classList.add('is-wide');
    document.querySelector('#account-title').textContent=work?uiText('发布插件新版本'):uiText('发布插件');const controller=new AbortController(),id=user.id;uploadController=controller;
    mountPluginUpload(panel,status,{work,signal:controller.signal,showSubmissions,request:(action,data)=>{controller.signal.throwIfAborted();if(user?.id!==id)throw Error(uiText('账号已切换'));return request(action,data);}});
  }
  async function showSubmissions(){
    const id=user?.id;
    try{const [{items},plugins]=await Promise.all([request('submissions'),request('pluginSubmissions')]);if(user?.id!==id||!dialog.open)return;
      clear();dialog.classList.add('is-wide');document.querySelector('#account-title').textContent=uiText('我的投稿');
      const labels={pending:uiText('待审核'),published:uiText('已上架'),uploading:uiText('上传中'),withdrawn:uiText('已撤回')};
      const srcLabels={package:'.galhub-plugin',github:uiText('GitHub 仓库'),builtin:uiText('内置可选')};
      const head=(text,count)=>{const h=document.createElement('h3');h.className='submission-group-title';h.textContent=`${text} (${count})`;panel.append(h);};
      head(uiText('作品投稿'),items.length);
      if(!items.length)message(uiText('还没有作品投稿。'));
      for(const item of items){
        const row=document.createElement('article'),title=document.createElement('strong'),meta=document.createElement('small'),pill=document.createElement('span');
        row.className='submission-row';
        pill.className='status-pill';pill.dataset.status=item.status;pill.textContent=labels[item.status]||item.status;
        title.textContent=item.title;title.append(' ',pill);
        meta.textContent=uiText('版本 ')+item.version.slice(0,8)+' · '+new Date(item.updatedAt).toLocaleString();
        row.append(title,meta);
        if(item.playUrl){const play=document.createElement('a');play.href=item.playUrl;play.target='_blank';play.rel='noopener noreferrer';play.textContent=uiText('试玩此版');row.append(play);}
        if(item.status!=='withdrawn'){
          const withdraw=btn(uiText('撤回此版'),async()=>{
            if(!confirm(uiText('撤回《')+item.title+uiText('》的 ')+item.version.slice(0,8)+uiText(' 版？该版的在线试玩和下载将关闭。')))return;
            withdraw.disabled=true;
            try{
              await request('withdraw',{id:item.id,version:item.version});
              await showSubmissions();await onCatalogChange();
            }catch(error){status.textContent=error.message;withdraw.disabled=false;}
          });
          row.append(withdraw);
        }
        row.append(btn(uiText('投稿新版本'),()=>upload(item)));panel.append(row);
      }
      head(uiText('插件投稿'),plugins.items.length);
      if(!plugins.items.length)message(uiText('还没有插件投稿。'));
      for(const item of plugins.items){
        const row=document.createElement('article'),title=document.createElement('strong'),meta=document.createElement('small'),pill=document.createElement('span');
        row.className='submission-row';
        pill.className='status-pill';pill.dataset.status=item.status;pill.textContent=labels[item.status]||item.status;
        title.textContent=item.title;title.append(' ',pill);
        meta.textContent=`${item.pluginId}@${item.pluginVersion} · ${srcLabels[item.sourceKind]||item.sourceKind} · ${new Date(item.updatedAt).toLocaleString()}`;
        row.append(title,meta);
        if(item.repoUrl&&/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(item.repoUrl)){
          const repo=document.createElement('a');repo.href=item.repoUrl;repo.target='_blank';repo.rel='noopener noreferrer';repo.textContent='GitHub ↗';row.append(repo);
        }
        if(item.status!=='withdrawn'){
          const withdraw=btn(uiText('撤回此版'),async()=>{
            if(!confirm(uiText`撤回插件「${item.title}」的 ${item.pluginVersion} 版？`))return;
            withdraw.disabled=true;
            try{await request('withdrawPlugin',{id:item.id,version:item.version});await showSubmissions();await onCatalogChange();}
            catch(error){status.textContent=error.message;withdraw.disabled=false;}
          });
          row.append(withdraw);
        }
        row.append(btn(uiText('发布新版本'),()=>pluginUpload(item)));panel.append(row);
      }
      const actions=document.createElement('div');actions.className='account-footer-actions';
      actions.append(btn(uiText('上传作品'),upload),btn(uiText('发布插件'),()=>pluginUpload()),btn(uiText('返回账号'),home));
      panel.append(actions);
    }catch(e){status.textContent=e.message;}
  }
  async function home(){
    clear();if(!user)return form('login');if(pluginUploadIntent)return pluginUpload();if(uploadIntent)return upload();
    const idCard=document.createElement('div');idCard.className='account-identity';
    const name=document.createElement('strong');name.textContent=user.nickname;
    const handle=document.createElement('small');handle.textContent='@'+user.username+(user.email?' · '+user.email:'');
    idCard.append(name,handle);panel.append(idCard);
    const publishRow=document.createElement('div');publishRow.className='account-quick-grid';
    const upGame=btn(uiText('＋ 上传作品'),upload);upGame.className='is-accent';
    const upPlugin=btn(uiText('＋ 发布插件'),()=>pluginUpload());upPlugin.className='is-accent-soft';
    publishRow.append(upGame,upPlugin);panel.append(publishRow,btn(uiText('我的投稿（作品与插件）'),showSubmissions));
    if(user.email){panel.append(btn(uiText('通过邮箱重设密码'),()=>form('requestReset',{username:user.username,email:user.email})));}
    else panel.append(btn(uiText('验证并绑定邮箱'),()=>form('requestBinding')));
    for(const [text,action] of [['修改昵称','profile'],['更改密码','password'],['工作台发布凭证','credential']])panel.append(btn(text,()=>form(action)));
    if(!user.twoFactor)panel.append(btn(uiText('启用两步验证'),()=>form('setup')));else message(uiText('✓ 两步验证已启用'));
    panel.append(btn(uiText('退出登录'),async()=>{try{await request('logout',{});generation++;setUser(null);channel?.postMessage(true);dialog.close();notify(uiText('已退出登录'));}catch(e){status.textContent=e.message;}}));
  }
  function form(mode,values={}){
    clear();const [title,...names]=forms[mode];const f=document.createElement('form'),h=document.createElement('h3');h.textContent=title;f.append(h);
    if(mode==='credential')message(uiText('在工作台“发布到作品广场”中使用此凭证。生成后旧凭证立即失效。'));
    if(mode==='requestActivation')message(uiText('用户名使用 3–32 位字母、数字、下划线或短横线。验证邮箱后即可激活。'));
    for(const name of names){const [label,type,ac]=fields[name],l=document.createElement('label'),i=document.createElement('input');l.textContent=name==='code'&&mode==='login'?uiText('验证码（已启用两步验证时填写）'):label;
      i.name=name;i.type=type;i.autocomplete=name==='password'&&mode==='login'?'current-password':ac;i.required=!(name==='code'&&mode==='login');
      if(name==='nickname'&&user)i.value=user.nickname;
      if(['username','email','emailCode'].includes(name)&&typeof values[name]==='string')i.value=values[name];
      if(name==='code'){i.inputMode='numeric';i.pattern='[0-9]{6}';}
      l.append(i);
      if(name==='password'&&mode!=='login'){
        i.minLength=8;
        const hint=document.createElement('small');hint.id='new-password-hint';hint.textContent=uiText(passwordHint);l.append(hint);
        i.setAttribute('aria-describedby',hint.id);
        i.addEventListener('input',()=>i.setCustomValidity(i.value?uiText(passwordError(i.value)):''));
      }
      f.append(l);}
    const submit=document.createElement('button');submit.textContent=title;f.append(submit);
    f.onsubmit=async e=>{e.preventDefault();
      const password=f.elements.namedItem('password');
      if(password&&mode!=='login'){
        password.setCustomValidity(uiText(passwordError(password.value)));if(!password.reportValidity())return;
      }
      submit.disabled=true;status.textContent=uiText('正在验证…');const epoch=generation;
      try{const data=Object.fromEntries(new FormData(f));const result=await request(mode,data);if(epoch!==generation)return;
        const nextMode={requestActivation:'register',requestBinding:'bind',requestReset:'emailPassword'}[mode];
        if(nextMode){form(nextMode,data);status.textContent=result.message;return;}
        if(mode==='emailPassword'){form('login',{username:data.username});await refresh();status.textContent=result.message;notify(result.message);return;}
        generation++;setUser(result.user);channel?.postMessage(true);f.reset();status.textContent='';
        if(mode==='login'&&incoming?.mail==='bind'&&user.username===incoming.username){form('bind',incoming);incoming=null;return;}
        if(result.recovery)secret(uiText('请离线保存恢复码，忘记密码或遗失验证器时使用。'),result.recovery,home);
        else if(result.secret)secret(uiText('在验证器中添加 GalHub，选择基于时间的验证码并输入此密钥。'),result.secret,()=>form('enable'));
        else if(result.credential)secret(uiText('个人发布凭证（仅显示一次）'),result.credential,home);
        else{await home();notify(mode==='login'?uiText('已登录'):uiText('已保存'));}
      }catch(err){status.textContent=err.message;}finally{submit.disabled=false;}};
    panel.append(f);
    if(['register','bind','emailPassword'].includes(mode))panel.append(btn(uiText('重新申请邮件'),()=>form(({register:'requestActivation',bind:'requestBinding',emailPassword:'requestReset'})[mode],Object.fromEntries(new FormData(f)))));
    if(!user){for(const key of ['login','requestActivation','requestReset','recover'].filter(k=>k!==mode))panel.append(btn(forms[key][0],()=>form(key)));}
    else panel.append(btn(uiText('返回账号'),home));
  }
  async function refresh(){
    const epoch=++generation;try{const {user:next}=await request('me');if(epoch!==generation)return;
      if(dialog.open&&user?.id!==next?.id){dialog.close();clear();}setUser(next);
    }catch{if(epoch===generation){setUser(null);dialog.close();entry.textContent=uiText('打开社区账号');}}
  }
  entry.onclick=()=>{home();dialog.showModal();};
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  const uploadEntry=document.querySelector('#upload-entry');
  uploadEntry.onclick=()=>{upload();dialog.showModal();};
  const pluginEntry=document.querySelector('#plugin-upload-entry');pluginEntry.onclick=()=>{pluginUpload();dialog.showModal();};
  dialog.addEventListener('close',()=>{pluginUploadIntent=false;uploadIntent=false;studioFile=null;clear();});
  await refresh();
  if(studio){
    const parentOrigin=new URLSearchParams(location.search).get('parent');
    if(/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(parentOrigin)){
      window.addEventListener('message',event=>{
        if(event.source!==parent||event.origin!==parentOrigin||event.data?.type!=='galhub-export')return;
        const {file,title}=event.data;
        if(!(file instanceof File)||!file.size||file.size>50*1024*1024||!/[.]html?$/i.test(file.name))return;
        studioFile={file,title:typeof title==='string'?title.slice(0,120):''};
        upload();if(!dialog.open)dialog.showModal();
      });
      parent.postMessage({type:'galhub-community-ready'},parentOrigin);
    }
  }
  if(!studio&&entry.textContent==='打开社区账号'){
    const site='https://galhub-catalog-601687902275.us-central1.run.app/community';entry.onclick=()=>location.assign(site);uploadEntry.onclick=()=>location.assign(site+'#upload');return null;
  }
  if(location.hash==='#upload'){history.replaceState(null,'',location.pathname+location.search);uploadEntry.click();}
  if(incoming){
    if(incoming.mail==='bind'&&user?.username!==incoming.username){form('login',{username:incoming.username});status.textContent=uiText('请先登录要绑定邮箱的账号。');}
    else{form(incoming.mail,incoming);incoming=null;}
    dialog.showModal();
  }
  channel?.addEventListener('message',e=>{if(e.data?.counts)onCounts(e.data.id,e.data.counts);void refresh();});
  window.addEventListener('pageshow',e=>{if(e.persisted)void refresh();});
  window.addEventListener('focus',()=>{if(!dialog.open)void refresh();});
  return async (kind,id,saved)=>{
    const accountId=user?.id,result=await request(kind,{gameId:id,saved});
    onCounts(id,result.counts);channel?.postMessage({id,counts:result.counts});
    if(user?.id===accountId)await refresh();
  };
}
