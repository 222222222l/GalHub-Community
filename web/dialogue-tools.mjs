import {audioAssetVolume} from './staging.mjs';
import {dialogueRows,LANGUAGES} from './dialogue-data.mjs';
import {languageOptions} from './voice-translation.mjs';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const base64=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(file);});
export function createDialogueTools({saves,context,api,onProject,redraw,openModal,closeModal,toast,seek,voice}){
 let projectId='',session='',scene='',status='all',query='',checked=new Set();
 const key=r=>[r.sessionId,r.turnId,r.lineIndex].join('/');
 const locator=r=>({sessionId:r.sessionId,turnId:r.turnId,lineIndex:r.lineIndex,sourceLine:r.line});
 const guard=fn=>async e=>{const b=e.currentTarget;b.disabled=true;try{await fn(e);}catch(error){toast(error.message,true);}finally{b.disabled=false;}};
 function update(p){if(context().project.id===p.id){onProject(p);redraw();}}
 async function open(){
  const c=context();if(projectId!==c.project.id){projectId=c.project.id;session=c.sessionId;scene='';status='all';query='';checked=new Set();}
  openModal('多语言文本与段落声音','<p role="status">正在读取文本…</p>');
  const p=await api('/projects/'+projectId);if(context().project.id!==projectId||!$('modal').open)return;update(p);draw();
 }
 function rows(){return dialogueRows(context().project).filter(r=>(!session||r.sessionId===session)&&(!scene||r.turnId===scene)&&(!query||[r.line.text,...Object.values(r.draft.variants)].join(' ').toLowerCase().includes(query.toLowerCase()))&&(status==='all'||status==='selected'&&r.draft.selected||status==='missing'&&(!r.voice||r.draft.variants.ja&&r.voice.text!==r.draft.variants.ja)||status==='voiced'&&r.voice||status==='untranslated'&&!r.draft.variants.ja));}
 function draw(){
  const p=context().project;
  openModal('多语言文本与段落声音','<section class="dialogue-manager"><p class="form-note">按世界线、章节 / 镜头、句子原始顺序排列。勾选默认文本并提取为配音稿；修改多语言版本不会改动画面原文。</p><div class="form-grid"><label class="field">世界线<select id="texts-session"><option value="">全部世界线</option>'+p.sessions.map(s=>'<option value="'+s.id+'"'+(s.id===session?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label><label class="field">章节 / 镜头<select id="texts-scene"><option value="">全部章节 / 镜头</option>'+p.sessions.filter(s=>!session||s.id===session).flatMap(s=>s.frames.map((f,i)=>'<option value="'+f.id+'"'+(f.id===scene?' selected':'')+'>'+esc((f.stateAfter?.chapter!==undefined?'第 '+f.stateAfter.chapter+' 章 · ':'')+(i+1)+' · '+f.scene.title)+'</option>')).join('')+'</select></label><label class="field">状态<select id="texts-status">'+Object.entries({all:'全部文本',selected:'已提取待制作',missing:'需要配音 / 更新',untranslated:'缺少日语稿',voiced:'已绑定配音'}).map(([k,v])=>'<option value="'+k+'"'+(status===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label><label class="field">搜索所有语言<input id="texts-query" value="'+esc(query)+'" placeholder="原文 / 中文 / English / 日本語"></label></div><div class="form-actions"><button id="texts-check">勾选当前结果</button><button id="texts-extract" class="primary">提取勾选文本</button><button id="texts-unselect">取消配音标记</button><span id="texts-count" role="status"></span></div><div id="texts-rows"></div></section>');
  $('texts-session').onchange=e=>{session=e.target.value;scene='';draw();};$('texts-scene').onchange=e=>{scene=e.target.value;renderRows();};$('texts-status').onchange=e=>{status=e.target.value;renderRows();};$('texts-query').oninput=e=>{query=e.target.value;renderRows();};
  $('texts-check').onclick=()=>{const visible=rows(),all=visible.every(r=>checked.has(key(r)));for(const r of visible)all?checked.delete(key(r)):checked.add(key(r));renderRows();};
  const extract=async selected=>{const items=dialogueRows(context().project).filter(r=>checked.has(key(r))).map(r=>({...locator(r),selected}));if(!items.length)throw Error('请先勾选文本');if(items.length>500)throw Error('每次最多提取 500 句，请按章节筛选');update(await api('/projects/'+projectId+'/dialogue-texts',{revision:context().project.revision,items}));toast(selected?'已提取 '+items.length+' 句配音文本':'已取消配音标记，保留语言文本');draw();};
  $('texts-extract').onclick=guard(()=>extract(true));$('texts-unselect').onclick=guard(()=>extract(false));renderRows();
 }
 function renderRows(){
  const list=rows();$('texts-count').textContent=list.length+' 句 · 已勾选 '+checked.size+' 句';
  $('texts-rows').innerHTML=list.length?list.map((r,i)=>'<article class="text-row"><div class="text-row-heading"><label><input type="checkbox" data-check="'+i+'" aria-label="选择第 '+(r.lineIndex+1)+' 句"'+(checked.has(key(r))?' checked':'')+'> '+esc(r.sessionName)+' / '+(r.chapter!==''?'第 '+esc(r.chapter)+' 章 · ':'')+String(r.index+1).padStart(2,'0')+' '+esc(r.title)+' / '+(r.lineIndex+1)+'</label><span>'+[r.draft.selected?'已提取':'未提取',r.voice?(r.draft.variants.ja&&r.voice.text!==r.draft.variants.ja?'配音待更新':'已配音'):'未配音',r.cue&&(Object.hasOwn(r.cue,'bgm')||Object.hasOwn(r.cue,'sfx'))?'有段落声音':''].filter(Boolean).join(' · ')+'</span></div><button class="text-original" data-locate="'+i+'">'+esc(r.line.speaker==='player'?(context().project.sessions.find(s=>s.id===r.sessionId)?.immersive?.player?.name||'你'):context().project.characters.find(c=>c.id===r.line.speaker)?.name||'旁白')+'：'+esc(r.line.text)+'</button><div class="language-columns">'+Object.entries(LANGUAGES).map(([k,v])=>'<div><small>'+v+'</small><p>'+esc(r.draft.variants[k]||'尚无文本')+'</p></div>').join('')+'</div><div class="form-actions"><button data-edit-text="'+i+'">编辑语言版本</button><button data-voice-text="'+i+'" class="primary">定位并配音</button><button data-audio-text="'+i+'">添加段落声音</button></div></article>').join(''):'<p class="empty">没有符合条件的文本。先编写镜头，或调整筛选条件。</p>';
  for(const input of $('texts-rows').querySelectorAll('[data-check]'))input.onchange=()=>{const k=key(list[Number(input.dataset.check)]);input.checked?checked.add(k):checked.delete(k);$('texts-count').textContent=list.length+' 句 · 已勾选 '+checked.size+' 句';};
  const bind=(attr,fn)=>{for(const b of $('texts-rows').querySelectorAll('['+attr+']'))b.onclick=guard(()=>fn(list[Number(b.getAttribute(attr))]));};
  bind('data-locate',r=>{seek(r);closeModal();toast('已定位到 '+r.title+' · 第 '+(r.lineIndex+1)+' 句');});bind('data-edit-text',edit);
  bind('data-voice-text',r=>{seek(r);return voice();});bind('data-audio-text',r=>{seek(r);return audio();});
 }
 function edit(r){
  const p=context().project,saveKey='text/'+p.id+'/'+key(r),draft=saves.peek(saveKey)||structuredClone(r.draft);
  openModal('编辑多语言文本','<p class="form-note">原文：'+esc(r.line.text)+'</p><label class="field">配音默认输入语言<select id="text-default-language">'+languageOptions(draft.sourceLanguage)+'</select></label><div class="language-columns">'+Object.entries(LANGUAGES).map(([k,v])=>'<label class="field">'+v+'<textarea id="text-version-'+k+'" rows="6" maxlength="4000">'+esc(draft.variants[k])+'</textarea></label>').join('')+'</div><p id="text-edit-status" role="status"></p><div class="form-actions"><button id="text-to-japanese">将默认语言翻译为日语</button><button id="text-edit-save" class="primary">保存语言版本</button><button id="text-edit-back">返回列表</button></div>');
  $('text-to-japanese').onclick=guard(async()=>{const lang=$('text-default-language').value,source=$('text-version-'+lang),target=$('text-version-ja'),before=target.value,original=source.value;const result=await api('/projects/'+p.id+'/voice-translate',{text:original,sourceLanguage:lang,kind:'dialogue'});if(!target.isConnected||source.value!==original||target.value!==before)throw Error('文本已变更，未覆盖当前编辑');target.value=result.text;$('text-edit-status').textContent='翻译完成，请检查后保存';});
  const fields=Object.fromEntries([...$('text-edit-save').closest('#modal-content').querySelectorAll('textarea[id],select[id]')].map(el=>[el.id,el]));
  const read=()=>({...draft,sourceLanguage:fields['text-default-language'].value,variants:Object.fromEntries(Object.keys(LANGUAGES).map(k=>[k,fields['text-version-'+k].value]))});let saved=JSON.stringify(r.draft);
  async function saveText(){const snapshot=read();update(await api('/projects/'+p.id+'/dialogue-texts',{revision:context().project.revision,items:[{...locator(r),draft:snapshot}]}));saved=JSON.stringify(snapshot);}
  saves.track({key:saveKey,projectId:p.id,label:'第 '+(r.lineIndex+1)+' 句语言版本',read,dirty:()=>JSON.stringify(read())!==saved,save:saveText});
  $('text-edit-save').onclick=guard(async()=>{await saveText();toast('语言版本已保存');draw();});$('text-edit-back').onclick=draw;

 }
 async function audio(){
  const c=context(),f=c.frames[c.index],line=f?.scene.lines[c.line];if(!line)throw Error('请先选择一段文本');
  const pid=c.project.id,request={sessionId:c.sessionId,turnId:f.id,lineIndex:c.line,sourceLine:line},cue=f.audioCues?.[c.line]||{};
  openModal('段落声音','<p role="status">正在读取声音素材…</p>');
  const catalog=(await api('/assets')).items.filter(a=>['bgm','sfx'].includes(a.kind)&&a.references.some(r=>r.projectId===pid));
  if(context().project.id!==pid||!$('modal').open)return;
  openModal('段落声音 · 第 '+(c.line+1)+' 句','<p class="form-note">'+esc(line.text)+'</p><label class="field">声音类型<select id="line-audio-kind"><option value="bgm">背景音乐 / 循环环境音</option><option value="sfx">一次性音效</option></select></label><label class="field">当前作品素材<select id="line-audio-asset"></select></label><audio id="line-audio-preview" controls hidden></audio><p id="line-audio-current" class="form-note"></p><p class="form-note">背景音乐从本句开始循环，直到后续镜头或段落切换 / 停止；一次性音效只在进入本句时播放。也可以上传自己的 WAV、MP3、FLAC、OGG 或 M4A。</p><div class="form-actions"><button id="line-audio-upload">上传并绑定</button><button id="line-audio-bind" class="primary">绑定到本段</button><button id="line-audio-stop">在本段停止 / 静音</button><button id="line-audio-remove">移除本段设置</button></div>');
  const kind=()=>$('line-audio-kind').value;
  const preview=()=>{const a=catalog.find(a=>a.id===$('line-audio-asset').value);$('line-audio-preview').hidden=!a;if(a){$('line-audio-preview').src=a.asset.url;$('line-audio-preview').volume=audioAssetVolume(context().project.audioVolumes,a.asset);}else{$('line-audio-preview').pause();$('line-audio-preview').removeAttribute('src');}};
  const choices=()=>{$('line-audio-asset').innerHTML='<option value="">选择素材</option>'+catalog.filter(a=>a.kind===kind()).map(a=>'<option value="'+esc(a.id)+'"'+(a.asset.filename===cue[kind()]?.filename?' selected':'')+'>'+esc(a.organizations?.find(o=>o.projectId===pid)?.name||a.title)+'</option>').join('');$('line-audio-current').textContent=Object.hasOwn(cue,kind())?(cue[kind()]?'当前：已绑定音频':'当前：本段停止 / 静音'):'当前：跟随镜头声音';preview();};
  $('line-audio-kind').onchange=choices;$('line-audio-asset').onchange=preview;choices();
  const bind=async(operation,assetId,selectedKind=kind())=>{update(await api('/projects/'+pid+'/line-audio',{...request,revision:context().project.revision,kind:selectedKind,operation,assetId}));closeModal();toast('段落声音已保存');};
  $('line-audio-bind').onclick=guard(()=>bind('bind',$('line-audio-asset').value));$('line-audio-stop').onclick=guard(()=>bind('stop'));$('line-audio-remove').onclick=guard(()=>bind('remove'));
  $('line-audio-upload').onclick=()=>{const input=document.createElement('input'),selectedKind=kind();input.type='file';input.accept='.wav,.mp3,.flac,.ogg,.m4a';input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>18*1024*1024)throw Error('音频请控制在 18 MB 内');const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');const p=await api('/projects/'+pid+'/library-upload',{revision:context().project.revision,kind:selectedKind,filename:file.name,assetName:file.name.replace(/\.[^.]+$/,'').slice(0,120),base64:await base64(file)});update(p);const item=p.libraryAssets.find(a=>a.kind===selectedKind&&a.asset.filename===digest+'.'+file.name.split('.').at(-1).toLowerCase());if(!item)throw Error('已入库，请从素材列表绑定');await bind('bind',selectedKind+':'+item.asset.filename,selectedKind);}catch(error){toast(error.message,true);}};input.click();};
 }
 return {open,audio};
}
