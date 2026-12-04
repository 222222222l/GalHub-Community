import {LANGUAGES} from './dialogue-data.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const languageOptions=language=>Object.entries(LANGUAGES).map(([k,v])=>'<option value="'+k+'"'+(k===language?' selected':'')+'>'+v+'</option>').join('');
export function translationFields(prefix,label,source,language,target){return '<section class="translation-field"><div class="form-grid"><label class="field">'+label+' · 输入语言<select id="'+prefix+'-language">'+languageOptions(language)+'</select></label><button type="button" id="'+prefix+'-translate">翻译成日语</button></div><label class="field">'+label+' · 原文<textarea id="'+prefix+'-source" rows="2" maxlength="'+(prefix.includes('caption')?3000:4000)+'">'+esc(source)+'</textarea></label><label class="field">日语'+label+'（可修改）<textarea id="'+prefix+'" rows="2">'+esc(target)+'</textarea></label><small id="'+prefix+'-status" role="status"></small></section>';}
export function bindTranslation({prefix,kind,api,projectId,speaker='',onSource=()=>{},onTarget=()=>{}}){
 const get=s=>document.getElementById(prefix+s),source=get('-source'),language=get('-language'),target=get(''),status=get('-status'),button=get('-translate');
 let sequence=0,timer,ready=target.value.trim()?signature():'',pending=null;
 function signature(){return JSON.stringify([language.value,source.value]);}
 function alive(){return source.isConnected;}
 async function translate(force=false){
  clearTimeout(timer);const sig=signature();if(!force&&ready===sig)return target.value;
  if(!force&&pending?.sig===sig)return pending.promise;
  const turn=++sequence,original=source.value;status.textContent='正在翻译…';button.disabled=true;button.dataset.translating='true';
  const promise=(async()=>{
   try{
    const result=language.value==='ja'?{text:original}:original.trim()?await api('/projects/'+projectId+'/voice-translate',{text:original,sourceLanguage:language.value,targetLanguage:'ja',kind,speaker}):{text:''};
    if(turn!==sequence||sig!==signature()||!alive())throw Error('原文已更新，请等待最新翻译');
    target.value=result.text;ready=sig;status.textContent=language.value==='ja'?'直接使用日语原文':'已翻译，可修改日语结果';onTarget(result.text);return result.text;
   }catch(error){if(turn===sequence&&alive())status.textContent=error.message;throw error;}
   finally{if(turn===sequence){pending=null;if(alive())button.disabled=false;button.dataset.translating='false';}}
  })();pending={sig,promise};return promise;
 }
 function changed(){sequence++;ready='';target.value='';onTarget('');pending=null;button.disabled=false;button.dataset.translating='false';onSource(source.value,language.value);status.textContent='等待翻译…';clearTimeout(timer);timer=setTimeout(()=>{if(alive())translate().catch(()=>{});},800);}
 source.addEventListener('input',changed);language.addEventListener('change',changed);
 target.addEventListener('input',()=>{sequence++;pending=null;ready=signature();clearTimeout(timer);button.disabled=false;button.dataset.translating='false';status.textContent='使用手动编辑的日语';onTarget(target.value);});
 button.onclick=()=>translate(true).catch(()=>{});
 if(!ready)changed();else status.textContent='已有日语稿，可编辑或重新翻译';
 return {ensure:()=>translate(),source:()=>source.value,language:()=>language.value,target:()=>target.value};
}
