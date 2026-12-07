import {uiMarkup, uiText} from './ui-text.mjs';
const maxBytes=50*1024*1024;
const sizeLabel=bytes=>(bytes/1048576).toFixed(1)+' MB';

export function sendFile(endpoint,file,signal,progress,contentType='text/html'){
  const url=new URL(endpoint);
  const practice=url.origin===location.origin && url.hostname==='127.0.0.1' && /^\/practice\/upload\/[a-f0-9]{48}$/.test(url.pathname);
  if(!practice && (url.origin!=='https://storage.googleapis.com'||!url.pathname.startsWith('/upload/storage/v1/')))throw Error(uiText('上传地址无效，请重试。'));
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest(),abort=()=>xhr.abort();
    signal.throwIfAborted();
    signal.addEventListener('abort',abort,{once:true});
    xhr.open('PUT',url);xhr.timeout=10*60*1000;xhr.setRequestHeader('Content-Type',contentType);
    xhr.upload.onprogress=e=>progress(e.loaded);
    xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Error(uiText('上传未完成，请重试。')));
    xhr.onerror=xhr.ontimeout=()=>reject(Error(uiText('文件传输中断，请检查网络后重试。')));
    xhr.onabort=()=>reject(Error(uiText('上传已取消。')));
    xhr.onloadend=()=>signal.removeEventListener('abort',abort);
    xhr.send(file);
  });
}

export function mountUpload(panel,status,{request,showSubmissions,signal,initial,work}){
  const form=document.createElement('form');form.className='community-upload';
  form.innerHTML=uiMarkup('<label>作品文件<input name="file" type="file" accept=".html,.htm,text/html" required></label><small>单个 HTML 文件，最大 50 MB。请将作品需要的图片、音频和脚本嵌入文件。</small><label>作品名称<input name="title" maxlength="120" required></label><label>类型<select name="genre"><option value="visual-novel">Galgame</option><option value="interactive-film">互动影游</option><option value="mystery">悬疑推理</option><option value="romance">恋爱与乙女</option><option value="rpg">叙事 RPG</option><option value="other">其他</option></select></label><label>作品简介<textarea name="description" rows="2" maxlength="600"></textarea></label><label class="upload-rights"><input name="rights" type="checkbox" required>我拥有作品及素材的分发授权，并同意审核通过后公开试玩和下载。</label><progress hidden aria-label="文件上传进度"></progress><button type="submit">上传并送审</button>');
  const {file:picker,title,genre,description,rights}=form.elements,bar=form.querySelector('progress'),submit=form.querySelector('button');
  let defaultTitle='';
  function fileProblem(file){
    if(!file||!/[.]html?$/i.test(file.name))return '请选择 .html 或 .htm 文件。';
    if(!file.size||file.size>maxBytes)return '请选择非空文件，大小不能超过 50 MB。';
    return '';
  }
  picker.onchange=()=>{
    const file=picker.files[0],problem=fileProblem(file);
    picker.setCustomValidity(problem);status.textContent=problem||(uiText('已选择 ')+sizeLabel(file.size)+uiText(' 的文件'));
    if(file){const name=file.name.replace(/[.]html?$/i,'').slice(0,120);if(!title.value||title.value===defaultTitle)title.value=name;defaultTitle=name;}
  };
  form.onsubmit=async event=>{
    event.preventDefault();const file=picker.files[0],problem=fileProblem(file);
    if(problem){status.textContent=problem;return;}
    const metadata={filename:file.name,size:file.size,title:title.value.trim(),...(work?{workId:work.id}:{}),genre:genre.value,description:description.value.trim(),rightsConfirmed:rights.checked};
    const controls=[...form.elements];for(const control of controls)control.disabled=true;
    let complete=false;
    try{
      status.textContent=uiText('正在校验文件…');bar.hidden=false;bar.removeAttribute('value');
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      metadata.sha256=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      signal.throwIfAborted();const edition=await request('upload',metadata);signal.throwIfAborted();
      let result=edition;
      if(edition.status==='uploading'){
        if(edition.uploadUrl){
          bar.max=file.size;bar.value=0;status.textContent=uiText('正在上传…');
          await sendFile(edition.uploadUrl,file,signal,bytes=>{bar.value=bytes;status.textContent=uiText('已上传 ')+sizeLabel(bytes)+' / '+sizeLabel(file.size);});
        }
        signal.throwIfAborted();bar.removeAttribute('value');status.textContent=uiText('正在核对云端文件并送审…');
        result=await request('finishUpload',{id:edition.id,version:edition.version});
      }
      signal.throwIfAborted();
      if(!['pending','published'].includes(result.status))throw Error(uiText('该版本已撤回，请调整作品后重新投稿。'));
      complete=true;form.replaceChildren();const mine=document.createElement('button');mine.type='button';mine.textContent=uiText('查看我的投稿');mine.onclick=showSubmissions;form.append(mine);
      status.textContent=result.status==='published'?uiText('该版本已上架。'):uiText('作品已送审，可在「我的投稿」查看审核状态。');
    }catch(error){if(!signal.aborted)status.textContent=error.message;}
    finally{if(!complete){bar.hidden=true;for(const control of controls)control.disabled=false;submit.textContent=uiText('重新上传并送审');}}
  };
  if(work){title.value=work.title;genre.value=work.genre;description.value=work.description;status.textContent=uiText('为《')+work.title+uiText('》投稿新版本，沿用原作品链接。');}
  panel.append(form);
  if(initial){
    const transfer=new DataTransfer();transfer.items.add(initial.file);picker.files=transfer.files;
    picker.onchange();title.value=initial.title||defaultTitle;title.focus();
  }else picker.focus();
}
