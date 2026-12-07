import {uiMarkup, uiText} from './ui-text.mjs';
import {defaultWorkflow,workflowOptions} from './workflow-selection.mjs';
import {audioAssetVolume,voicePlaybackVolume} from './staging.mjs';
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const $ = id => document.getElementById(id);
const base64 = file => new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});
export function createVoiceStudio({voiceVolumes,saves,context,api,onProject,redraw,openModal,closeModal,toast,loadJobs,refreshAssets}) {
  const guard = fn => async e => {const b=e.currentTarget,controls=[...b.closest('#modal-content').querySelectorAll('input,textarea,select,button')].map(el=>[el,el.disabled]);for(const [el] of controls)el.disabled=true;try{await fn(e);}catch(error){toast(error.message,true);}finally{for(const [el,disabled] of controls)if(el.isConnected)el.disabled=el.dataset.translating!==undefined?el.dataset.translating==='true':disabled;}};
  async function open(item=null) {
    const c=context(),projectId=c.project.id,f=c.frames[c.index],lineIndex=c.line,line=f?.scene.lines[lineIndex];
    if(!line)throw Error(uiText('请先选择需要配音的台词'));
    const defaultApi=!!c.boot.settings.media?.assignments?.voice;
    const enhanced=c.boot.capabilities?.dialogueTools&&!defaultApi;
    const {dialogueDraft}=enhanced?await import('./dialogue-data.mjs'):{dialogueDraft:()=>({variants:{}})};
    const {translationFields,bindTranslation}=enhanced?await import('./voice-translation.mjs'):{};
    const textSaveKey=['text',projectId,c.sessionId,f.id,lineIndex].join('/'),prior=f.voices?.[lineIndex],draft=saves.peek(textSaveKey)||dialogueDraft(line,f.texts?.[lineIndex],prior),workflows=c.boot.workflows;
    const request={sessionId:c.sessionId,turnId:f.id,lineIndex,sourceLine:line};
    const characterVoice=c.project.characters.find(x=>x.id===line.speaker)?.mediaProfile?.voice;
    if(characterVoice){draft.captionSource=characterVoice.caption;draft.captionLanguage='ja';draft.captionJa=characterVoice.caption;}
    if(item?.prompt)draft.variants.ja=item.prompt;
    openModal(uiText('对白配音 · 第 ')+(lineIndex+1)+uiText(' 句'),
      '<p class="form-note">'+esc((line.speaker==='player'?(c.project.sessions.find(s=>s.id===c.sessionId)?.immersive?.player?.name||'你'):c.project.characters.find(x=>x.id===line.speaker)?.name||'旁白'))+'：'+esc(line.text)+'</p>'+
      (characterVoice?uiMarkup('<p class="form-note">本句继承角色固定声线：')+esc(characterVoice.caption)+uiMarkup('。修改请使用角色卡的声线配置。</p>'):'')+
      (prior?'<audio controls src="'+esc(prior.asset.url)+'"></audio>':'')+
      (enhanced?translationFields('voice-text','配音稿',draft.variants[draft.sourceLanguage],draft.sourceLanguage,draft.variants.ja)+translationFields('voice-caption','音色与情绪',draft.captionSource,draft.captionLanguage,draft.captionJa)+uiMarkup('<label class="field">素材名称<input id="voice-name" maxlength="120" placeholder="留空以输入原文命名"></label>'):
      uiMarkup('<label class="field">配音稿（API 支持的语言可直接输入）<textarea id="voice-text" rows="3">')+esc(item?.prompt||prior?.text||line.text)+uiMarkup('</textarea></label><label class="field">音色与情绪<textarea id="voice-caption" rows="2">')+esc(prior?.caption||'自然な会話。')+'</textarea></label>')+
      (item?uiMarkup('<p class="form-note">选择的配音素材：')+esc(item.title)+'</p>':
      uiMarkup('<label class="field">配音工作流<select id="voice-workflow">')+workflowOptions(workflows,characterVoice?.workflowId||defaultWorkflow(c.boot.settings,'voice',workflows))+'</select></label>'+referenceFields(characterVoice?.reference?.filename||(defaultApi?'':c.boot.settings.comfy.references.voice||'')))+
      uiMarkup('<p class="form-note">ComfyUI 使用日语译文；第三方 API 直接使用输入原文，不强制翻译。生成结果保存到「对白配音」素材库，并绑定到这一句；对白改动后旧配音会自动解除绑定。参考声音可复用于同一角色。</p><div class="form-actions">')+
      (enhanced?uiMarkup('<button id="voice-save-text">保存文本</button>'):'')+(prior?uiMarkup('<button id="voice-remove">解除本句配音</button>'):'')+'<button id="voice-submit" class="primary">'+(item?uiText('将此素材绑定到本句'):uiText('生成并绑定本句'))+'</button></div>');
    if(prior){const player=$('modal-content').querySelector('audio'),panel=document.createElement('div');panel.className='voice-line-volume';player.replaceWith(panel);voiceVolumes.mount(panel,{...request,line,voice:prior});}
    const destination=()=>'/projects/'+projectId;
    const update=p=>{if(context().project.id===projectId){onProject(p);redraw();}};
    let script,caption;
    if(enhanced){
      script=bindTranslation({prefix:'voice-text',kind:'dialogue',api,projectId,speaker:(line.speaker==='player'?(c.project.sessions.find(s=>s.id===c.sessionId)?.immersive?.player?.name||'你'):c.project.characters.find(x=>x.id===line.speaker)?.name||'旁白'),onSource:(v,l)=>{draft.sourceLanguage=l;draft.variants[l]=v;},onTarget:v=>draft.variants.ja=v});
      caption=bindTranslation({prefix:'voice-caption',kind:'caption',api,projectId,onSource:(v,l)=>{draft.captionSource=v;draft.captionLanguage=l;},onTarget:v=>draft.captionJa=v});
    }
    const readText=()=>({...draft,sourceLanguage:script.language(),variants:{...draft.variants,[script.language()]:script.source(),ja:script.target()},captionSource:caption.source(),captionLanguage:caption.language(),captionJa:caption.target()});
    let savedText=enhanced?JSON.stringify(saves.peek(textSaveKey)?dialogueDraft(line,f.texts?.[lineIndex],prior):readText()):'';
    async function saveText(){
      if(!enhanced)return;const snapshot=readText();snapshot.selected=true;
      const p=await api(destination()+'/dialogue-texts',{revision:context().project.revision,items:[{...request,draft:snapshot}]});draft.selected=true;savedText=JSON.stringify(snapshot);update(p);
    }
    if(enhanced)saves.track({key:textSaveKey,projectId,label:'第 '+(lineIndex+1)+' 句配音文本',read:readText,dirty:()=>JSON.stringify(readText())!==savedText,save:saveText});
    $('voice-save-text')?.addEventListener('click',guard(async()=>{await saveText();toast(uiText('多语言文本已保存'));}));
    if(!item){wireReference('voice',api,toast);const sync=()=>{$('voice-upload-reference').hidden=$('voice-workflow').value.startsWith('api-');};$('voice-workflow').addEventListener('change',sync);sync();}
    $('voice-remove')?.addEventListener('click',guard(async()=>{update(await api(destination()+'/voice',{...request,revision:context().project.revision,assetId:null}));closeModal();toast(uiText('已解除绑定，音频仍在素材库'));}));
    $('voice-submit').onclick=guard(async()=>{
      const apiVoice=$('voice-workflow')?.value.startsWith('api-');
      if(enhanced&&!apiVoice){await Promise.all([script.ensure(),caption.ensure()]);await saveText();}
      const body={...request,text:apiVoice&&enhanced?script.source():$('voice-text').value,caption:apiVoice&&enhanced?caption.source():$('voice-caption').value};
      if(item){update(await api(destination()+'/voice',{...body,revision:context().project.revision,assetId:item.id}));await refreshAssets();}
      else{if(!$('voice-workflow').value)throw Error(uiText('请先选择配音工作流'));await api(destination()+'/media',{...body,kind:'voice',workflowId:$('voice-workflow').value,prompt:body.text,...(enhanced?{sourceText:script.source(),assetName:$('voice-name').value.trim()||script.source().trim().slice(0,120)}:{}),reference:apiVoice?'':$('reference-voice').value});await loadJobs();}
      closeModal();toast(item?uiText('已绑定到当前台词'):uiText('配音已排队，完成后自动入库并绑定'));
    });
  }
  return {open};
}
export function referenceFields(reference='') {
  return uiMarkup('<label class="field">参考声音（可选）<input id="reference-voice" value="')+esc(reference)+uiMarkup('" placeholder="ComfyUI 中的参考音频文件名；留空设计新音色"></label><button id="voice-upload-reference" type="button">上传角色参考声音</button>');
}
export function wireReference(kind,api,toast) {
  $('voice-upload-reference')?.addEventListener('click',()=>{const input=document.createElement('input');input.type='file';input.accept='audio/*';input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>18*1024*1024)throw Error(uiText('参考音频请控制在 18 MB 内'));const r=await api('/comfy/reference',{kind:'voice',filename:file.name,base64:await base64(file)});if($('reference-voice'))$('reference-voice').value=r.reference;toast(uiText('参考声音已上传，可复用此文件名'));}catch(error){toast(error.message,true);}};input.click();});
}

export function createVoiceVolumes({context,api,onProject,redraw,saves}){
 const key=t=>['voice-volume',context().project.id,t.sessionId,t.turnId,t.lineIndex].join('/');
 function value(t,voice){return saves.peek(key(t))?.volume??voicePlaybackVolume(voice,context().project.audioVolumes);}
 function mount(host,t){
  if(!context().boot?.capabilities?.unifiedSave){host.innerHTML=uiMarkup('<small>逐句音量需要新版后台；请重启工作台服务后使用。</small>');return;}
  const pid=context().project.id,k=key(t);let saved=voicePlaybackVolume(t.voice,context().project.audioVolumes),volume=value(t,t.voice);
  host.innerHTML=uiMarkup('<label class="field">本句配音音量（%）<input data-voice-volume-number type="number" min="0" max="100" step="1" value="')+Math.round(volume*100)+uiMarkup('"></label><input data-voice-volume-range type="range" aria-label="本句配音音量滑杆" min="0" max="100" step="1" value="')+Math.round(volume*100)+'"><audio data-voice-volume-preview controls preload="none"></audio><small data-voice-volume-status></small>';
  const number=host.querySelector('input[type=number]'),range=host.querySelector('input[type=range]'),audio=host.querySelector('audio'),status=host.querySelector('small');audio.src=t.voice.asset.url;audio.volume=volume;
  const sync=()=>{status.textContent=volume===saved?uiText('已保存 · 仅作用于本句'):uiText('未保存 · 点击“一键保存所有改动”');};sync();
  const read=()=>({volume});
  const record=()=>saves.track({key:k,projectId:pid,label:'第 '+(t.lineIndex+1)+' 句配音音量',read,dirty:()=>volume!==saved,async save(){
   if(!Number.isFinite(volume)||volume<0||volume>1)throw Error(uiText('音量须为 0–100%'));const submitted=volume;
   const p=await api('/projects/'+pid+'/voice-volume',{revision:context().project.revision,sessionId:t.sessionId,turnId:t.turnId,lineIndex:t.lineIndex,filename:t.voice.asset.filename,sourceLine:t.line,volume:submitted});saved=submitted;if(context().project.id===pid){onProject(p);redraw();}sync();
  }});
  if(volume!==saved)record();else saves.forget(k);
  for(const input of [number,range])input.oninput=()=>{volume=input.value===''?NaN:Number(input.value)/100;record();if(Number.isFinite(volume)&&volume>=0&&volume<=1){number.value=range.value=input.value;audio.volume=volume;}sync();};
 }
 return {mount,value};
}
