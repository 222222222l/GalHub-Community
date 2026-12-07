import {uiMarkup, uiText} from './ui-text.mjs';
import {mountImageCrop} from './image-crop.mjs';
import {workflowOptions} from './workflow-selection.mjs';
import {openPluginManager, portraitCropState} from './plugin-manager.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function openCharacterMedia({character:c,project,workflows,api,openModal,closeModal,toast,onSaved,onReturn}){
  const profile=c.mediaProfile||{},voice=profile.voice,workflowId=workflows.find(w=>(w.supportedKinds||[w.kind]).includes('voice'))?.id||'';
  openModal(c.name+uiText(' · 演出与声线'),
    uiMarkup('<p class="form-note">演出使用半身或胸像；全身图仅供设定鉴赏。框选头脸后，表情生成只保存局部小图，与同一基底叠加。</p><label class="field">演出构图<select id="cm-framing"><option value="waist">半身</option><option value="bust">胸像</option></select></label>')+
    (c.designPortrait?'<div id="cm-crop-source"></div>':'')+
    (c.portrait?uiMarkup('<div id="cm-face"></div><p class="form-note">只圈住需要变化的脸部，避开身体和大范围头发。未重新框选则保留现有区域。</p>'):uiMarkup('<p>请先生成演出基底，再配置脸部区域。</p>'))+
    '<label class="checkbox-label"><input type="checkbox" id="cm-voice-enable"'+(voice?' checked':'')+uiMarkup('> 保存固定角色声线</label><label class="field">固定音色描述<textarea id="cm-caption" rows="3">')+esc(voice?.caption||'')+uiMarkup('</textarea></label><div class="form-grid"><label class="field">语言<select id="cm-language"><option value="ja">日语</option><option value="zh">中文</option><option value="en">英语</option></select></label><label class="field">声线种子<input type="number" id="cm-seed" min="0" max="2147483647" value="')+(voice?.seed??101)+uiMarkup('"></label></div><label class="field">工作流<select id="cm-workflow">')+workflowOptions(workflows,voice?.workflowId||workflowId)+uiMarkup('</select></label><label class="field">参考声音文件名 · 留空重新试音<input id="cm-reference" value="')+esc(voice?.reference?.filename||'')+uiMarkup('"></label><p class="form-note">固定声线由后端自动继承，单句只调整情绪。修改声线会解除该角色的旧配音绑定，保留音频素材。</p><button id="cm-save" class="primary">保存角色媒体契约</button>'));
  const $=id=>document.getElementById(id);$('cm-framing').value=profile.framing||'waist';$('cm-language').value=voice?.language||'ja';if(voice)$('cm-workflow').value=voice.workflowId;
  const crop=c.portrait?mountImageCrop($('cm-face'),{url:c.portrait.url||'/assets/'+c.portrait.filename,initialRect:profile.faceBase===c.portrait.filename?profile.faceRect:null}):null;
  const save=$('cm-save');
  // The dialog owns this observer; disconnect even when dismissed without saving.
  const observer=new MutationObserver(()=>{if(!save.isConnected){crop?.dispose();observer.disconnect();}});observer.observe(document.body,{childList:true,subtree:true});
  if($('cm-crop-source'))mountPortraitCropEntry($('cm-crop-source'),{character:c,project,api,openModal,closeModal,toast,onReturn});
  $('cm-save').onclick=async()=>{const button=$('cm-save');button.disabled=true;try{
    const input={revision:project.revision,characterId:c.id,framing:$('cm-framing').value};if(crop?.rect())input.faceRect=crop.rect();
    if($('cm-voice-enable').checked){const filename=$('cm-reference').value.trim();input.voiceProfile={language:$('cm-language').value,caption:$('cm-caption').value,seed:Number($('cm-seed').value),workflowId:$('cm-workflow').value,reference:filename?{filename,mime:'audio/wav'}:null};}
    onSaved(await api('/projects/'+project.id+'/character-media-profile',input));crop?.dispose();observer.disconnect();closeModal();toast(uiText('角色媒体契约已保存'));
  }catch(e){toast(e.message,true);}finally{button.disabled=false;}};
}

export function mountPortraitCropEntry(root, context) {
  const {api, openModal, onReturn, managePlugins = options => openPluginManager({api,openModal,...options})} = context;
  root.innerHTML = uiMarkup('<button type="button" data-portrait-crop-action disabled>从原画直接裁切演出立绘</button><p class="form-note" role="status">正在读取裁切插件状态…</p>');
  const button = root.querySelector('button');
  const status = root.querySelector('[role="status"]');

  let requestId = 0;
  const dialog = root.closest('dialog');
  const subscription = new AbortController();
  const observer = new MutationObserver(() => { if (!root.isConnected) cleanup(); });
  function cleanup() {
    subscription.abort();
    observer.disconnect();
  }
  if (dialog) {
    dialog.addEventListener('close', cleanup, {once:true,signal:subscription.signal});
    observer.observe(dialog,{childList:true,subtree:true});
  }
  function applyCatalog(catalog, openWhenReady = false) {
    if (!root.isConnected || !dialog?.open) return;
    const state = portraitCropState(catalog);
    const manage = state === 'install' || state === 'enable';
    button.textContent = manage ? (state === 'enable' ? uiText('去启用原生立绘裁切插件') : uiText('去安装原生立绘裁切插件')) : uiText('从原画直接裁切演出立绘');
    button.disabled = !manage && state !== 'ready';
    status.classList.remove('error');
    status.textContent = {ready:'保留原画透明像素，可裁为半身或胸像。',install:'安装裁切插件后即可从原画制作演出立绘。',enable:'启用裁切插件后即可从原画制作演出立绘。','ask-enable':'原生立绘裁切插件已禁用，请联系管理员启用。','ask-admin':'原生立绘裁切插件尚未安装，请联系管理员。',unavailable:'原生立绘裁切能力当前不可用。'}[state];
    button.onclick = manage ? () => managePlugins({onReturn}) : () => refresh(true);
    if (state === 'ready' && openWhenReady) openPortraitCrop(context);
  }
  for (const name of ['workshop-plugins-changed','workshop-plugins-catalog-read']) {
    window.addEventListener(name, event => {
      ++requestId;
      applyCatalog(event.detail);
    }, {signal:subscription.signal});
  }
  async function refresh(openWhenReady = false) {
    const request = ++requestId;
    button.disabled = true;
    status.classList.remove('error');
    status.textContent = uiText('正在读取裁切插件状态…');
    try {
      const catalog = await api('/plugins');
      if (request === requestId) applyCatalog(catalog, openWhenReady);
    } catch (error) {
      if (request !== requestId || !root.isConnected) return;
      status.classList.add('error');
      status.textContent = uiText('读取裁切插件状态失败：')+error.message;
      button.disabled = false;
      button.textContent = uiText('重试读取裁切状态');
      button.onclick = () => refresh();
    }
  }
  return refresh();
}

export function openPortraitCrop({character:c,project,api,openModal,closeModal,toast,onReturn}){
  openModal(c.name+uiText(' · 从原画裁切'),uiMarkup('<p>框选需要保留的原画范围。请完整保留头部、双手和关键饰物；无需固定宽高比。</p><div id="pc-source"></div><p class="form-note">使用透明 PNG 可保留选区内的透明与半透明像素。</p><p id="pc-status" class="form-note" role="status"></p><div class="form-actions"><button type="button" id="pc-back">返回角色制作</button><button type="button" id="pc-submit" class="primary">裁切为演出基底</button></div>'));
  const crop=mountImageCrop(document.getElementById('pc-source'),{url:c.designPortrait.url||'/assets/'+c.designPortrait.filename,initialRect:c.mediaProfile?.stageCrop?.source.filename===c.designPortrait.filename?c.mediaProfile.stageCrop.rect:null});
  const button=document.getElementById('pc-submit'),back=document.getElementById('pc-back'),status=document.getElementById('pc-status');
  const observer=new MutationObserver(()=>{if(!button.isConnected){crop.dispose();observer.disconnect();}});observer.observe(document.body,{childList:true,subtree:true});
  back.onclick=onReturn;
  button.onclick=async()=>{
    if (button.disabled) return;
    button.disabled=back.disabled=true;
    status.classList.remove('error');status.textContent=uiText('正在提交裁切…');
    try{
      const rect=crop.rect();if(!rect)throw Error(uiText('请先框选裁切范围'));
      const job=await api('/projects/'+project.id+'/character-crop',{revision:project.revision,characterId:c.id,sourceFilename:c.designPortrait.filename,rect,framing:c.mediaProfile?.framing||'waist'});
      crop.dispose();observer.disconnect();if(button.isConnected&&button.closest('dialog')?.open)closeModal();toast(uiText('原图裁切已排队：')+job.id);
    }catch(error){status.classList.add('error');status.textContent=error.message;}finally{button.disabled=back.disabled=false;}
  };
}
