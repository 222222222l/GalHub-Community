import {uiMarkup, uiText} from './ui-text.mjs';
import {resolveStage} from './staging.mjs';

// Branch snapshots can retain an empty stage after their parent receives media.
// Report the saved branch faithfully; never substitute another branch's artwork.
export function previewBackgroundWarnings(project,sessionId){
  const session=project.sessions?.find(s=>s.id===sessionId),frames=session?.frames||[];
  return frames.flatMap((frame,index)=>{
    const starts=[...new Set([0,...Object.keys(frame.shotCues||{}).map(Number)])].filter(n=>n<frame.scene.lines.length);
    const missing=starts.filter(n=>!resolveStage(frames,index,n,project.dialogueStyle,project.characters).background);
    return missing.length?[{turnId:frame.id,title:frame.scene.title||'镜头 '+(index+1),lines:missing.map(n=>n+1)}]:[];
  });
}

export async function openPublishPreview({api,project,sessionId,gameUI,getSnapshot=()=>({project,sessionId,gameUI}),createSnapshot,releaseSnapshot,notice,hasStageDraft=false,hasDialogueDraft=false,onClose}){
  if(document.querySelector('.publish-preview'))return;
  const previousFocus=document.activeElement,dialog=document.createElement('dialog');dialog.className='publish-preview';
  dialog.innerHTML=uiMarkup('<header><div><strong>发布预览</strong><small>从开始界面进入游戏 · 独立测试存档</small></div><div><button data-preview-refresh>刷新预览</button><button data-preview-restart>返回开始</button><button data-preview-close>退出预览</button></div></header><p class="preview-notice"></p><div class="preview-body"><p class="preview-loading" role="status">正在组装游戏与 UI…</p><iframe title="游戏发布预览" allow="fullscreen; autoplay" allowfullscreen hidden></iframe></div>');
  const baseNotice=notice||'使用当前 UI 草稿及已保存剧情；预览不会更改工程或调用生成模型。'+(hasStageDraft?' 当前演出编排还有草稿，请应用到镜头后再预览。':'')+(hasDialogueDraft?' 全局对白样式还有草稿，请先保存全局样式。':'');
  const showNotice=current=>{const warnings=previewBackgroundWarnings(current.project,current.sessionId),session=current.project.sessions?.find(s=>s.id===current.sessionId);dialog.querySelector('.preview-notice').textContent=baseNotice+(session?uiText(' 当前世界线：')+session.name+'。':'')+(warnings.length?' '+warnings.length+uiText(' 个镜头未设置背景（')+warnings.slice(0,3).map(w=>w.title).join('、')+(warnings.length>3?uiText('等'):'')+uiText('），将显示默认底色；请检查当前分支的舞台编排。'):'');};
  showNotice(getSnapshot());
  const frame=dialog.querySelector('iframe'),status=dialog.querySelector('.preview-loading'),refresh=dialog.querySelector('[data-preview-refresh]'),restart=dialog.querySelector('[data-preview-restart]');
  if(createSnapshot)frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');
  let busy=false,disposed=false,snapshot;
  const release=async value=>{if(value&&releaseSnapshot)try{await releaseSnapshot(value);}catch{}};
  dialog.addEventListener('close',()=>{disposed=true;frame.remove();void release(snapshot);snapshot=null;dialog.remove();previousFocus?.focus();onClose?.();},{once:true});
  dialog.querySelector('[data-preview-close]').onclick=()=>dialog.close();
  restart.onclick=()=>{if(frame.src)frame.src=frame.src;};
  async function load(){
    if(busy)return;showNotice(getSnapshot());busy=true;refresh.disabled=restart.disabled=true;status.hidden=false;status.textContent=uiText('正在组装游戏与 UI…');frame.hidden=true;
    try{const current=getSnapshot(),next=createSnapshot?await createSnapshot(current):await api('/projects/'+current.project.id+'/preview',{revision:current.project.revision,sessionId:current.sessionId,gameUI:current.gameUI});if(disposed){await release(next);return;}frame.removeAttribute('src');await release(snapshot);if(disposed){await release(next);return;}snapshot=next;frame.onload=()=>{if(disposed)return;status.hidden=true;frame.hidden=false;frame.focus();};frame.src=snapshot.url;}
    catch(error){if(!disposed)status.textContent=uiText('预览未能创建：')+error.message;}
    finally{busy=false;if(!disposed){refresh.disabled=restart.disabled=false;}}
  }
  refresh.onclick=load;document.body.append(dialog);dialog.showModal();await load();
}
