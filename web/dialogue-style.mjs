import {uiMarkup, uiText} from './ui-text.mjs';
import {movePlaybackControls} from './playback-controls.mjs';
import {DEFAULT_TYPOGRAPHY,typographyStyle} from './typography.mjs';
import {resolveStage,dialogueStyle,transformDialoguePanel} from './staging.mjs';
const $=id=>document.getElementById(id),copy=v=>structuredClone(v);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function createDialogueStyleStudio({context,api,onProject,redraw,openModal,closeModal,toast,recovery,stopPlayback=()=>{}}){
 const drafts=new Map();let editing=false,editingControls=false,gesture=null,controlGesture=null;const defaultPanel={x:4,y:65,width:92,height:30};
 function draft(){const c=context(),pid=c.project.id;let d=drafts.get(pid);if(!d){const saved=recovery()?.read('dialogue-style:'+pid);if(saved?.style){d={style:saved.style,dirty:true};drafts.set(pid,d);}}return d;}
 function value(){const d=draft();return d?.dirty?d.style:context().project.dialogueStyle;}
 function clear(pid){drafts.delete(pid);recovery()?.remove('dialogue-style:'+pid);}
 function initialStyle(){const c=context(),s=resolveStage(c.frames,c.index,c.line);return {dialogueOpacity:s.dialogueOpacity,typography:{...DEFAULT_TYPOGRAPHY,...s.typography},backgroundColor:s.backgroundColor||'#ffffff',...(s.panel?{panel:copy(s.panel)}:{})};}
 function editableDraft(){const c=context(),pid=c.project.id;let d=draft();if(!d){d={style:copy(c.project.dialogueStyle||initialStyle()),dirty:false};drafts.set(pid,d);}return d;}
 function persist(d){d.dirty=true;recovery()?.write('dialogue-style:'+context().project.id,{style:d.style});}
 async function save(){const c=context(),pid=c.project.id,d=draft();if(!d?.dirty)return;const snapshot=copy(d.style);if((snapshot.controls||snapshot.uiScale)&&!c.boot.capabilities?.playbackControlsStyle)throw Error(uiText('请重启服务以保存功能按钮设置，草稿已保留'));if((snapshot.panel||snapshot.backgroundColor)&&!c.boot.capabilities?.studioEditing)throw Error(uiText('当前后台尚未加载新版对白框编辑，请更新服务后保存；草稿已保留'));const p=await api('/projects/'+pid+'/dialogue-style',{revision:c.project.revision,style:snapshot});if(JSON.stringify(snapshot)===JSON.stringify(d.style))clear(pid);if(context().project.id===pid)onProject(p);editing=false;editingControls=false;redraw();}
 function mount(){
   const c=context(),bar=$('game-controls'),enabled=editingControls&&!['ui','live2d'].includes(c.pane)&&!!c.frames[c.index];
   bar.classList.toggle('controls-editing',enabled);bar.tabIndex=enabled?0:-1;
   $('controls-position-toggle').textContent=enabled?uiText('完成按钮位置调整'):uiText('拖动功能按钮栏');
   $('controls-position-toggle').setAttribute('aria-pressed',String(enabled));
   $('controls-position-toggle').disabled=!c.frames[c.index];

   const node=$('dialogue'),active=editing&&context().mode!=='replay'&&context().pane!=='ui';node.classList.toggle('dialogue-resizing',active);
   for(const e of node.querySelectorAll('[data-dialogue-drag]'))e.remove();
   if(!active)return;
   node.hidden=false;for(const [mode,label] of [['move','拖动对白框'],['resize','调整对白框大小']]){const b=document.createElement('button');b.dataset.dialogueDrag=mode;b.textContent=mode==='move'?uiText('⠿ 拖动'):'↘';b.setAttribute('aria-label',label);b.type='button';node.append(b);}
 }
 $('dialogue').addEventListener('pointerdown',e=>{
   const handle=e.target.closest('[data-dialogue-drag]');if(!handle||e.button!==0)return;e.preventDefault();e.stopPropagation();
   const d=editableDraft();d.style.panel||=copy(defaultPanel);gesture={from:{x:e.clientX,y:e.clientY},start:copy(d.style.panel),rect:$('stage').getBoundingClientRect(),mode:handle.dataset.dialogueDrag,pointerId:e.pointerId,handle,d};handle.setPointerCapture(e.pointerId);
 });
 $('dialogue').addEventListener('pointermove',e=>{if(!gesture||gesture.pointerId!==e.pointerId)return;e.preventDefault();const g=gesture;g.d.style.panel=transformDialoguePanel(g.start,g.mode,g.from,{x:e.clientX,y:e.clientY},g.rect);persist(g.d);$('dialogue').style.cssText=dialogueStyle(g.d.style.dialogueOpacity,g.d.style.backgroundColor,g.d.style.panel,g.d.style.uiScale);});
 const finish=e=>{if(!gesture||gesture.pointerId!==e.pointerId)return;const g=gesture;gesture=null;if(e.type==='pointercancel')g.d.style.panel=g.start;if(g.handle.hasPointerCapture(e.pointerId))g.handle.releasePointerCapture(e.pointerId);persist(g.d);redraw();};
 $('dialogue').addEventListener('pointerup',finish);$('dialogue').addEventListener('pointercancel',finish);
 $('dialogue').addEventListener('click',e=>{if(e.target.closest('[data-dialogue-drag]')){e.preventDefault();e.stopPropagation();}});
 const tools=document.createElement('div');tools.className='dialogue-layout-tools';tools.innerHTML=uiMarkup('<button id="dialogue-resize-toggle">调整对白框大小 / 位置</button><button id="controls-position-toggle" aria-pressed="false">拖动功能按钮栏</button><button id="dialogue-style-open">对白框 / 按钮样式</button><button id="dialogue-layout-save">保存对白与按钮</button><button id="dialogue-layout-discard">撤销未保存对白与按钮</button>');document.querySelector('.playback-toolbar').after(tools);
 $('dialogue-resize-toggle').onclick=()=>{stopPlayback();editingControls=false;editing=!editing;if(editing){const d=editableDraft();d.style.panel||=copy(defaultPanel);persist(d);}redraw();};
 $('controls-position-toggle').onclick=()=>{stopPlayback();editingControls=!editingControls;editing=false;redraw();if(editingControls){$('game-controls').focus();toast(uiText('拖动按钮栏到任意位置；方向键微调。完成后点击“保存对白与按钮”或“一键保存所有改动”。'));}};
 $('dialogue-style-open').onclick=()=>open();$('dialogue-layout-save').onclick=async()=>{try{await save();toast(uiText('对白框与按钮设置已保存'));}catch(e){toast(e.message,true);}};$('dialogue-layout-discard').onclick=()=>{clear(context().project.id);editing=false;editingControls=false;redraw();};
 const bar=$('game-controls');
 function controlPosition(){const rect=$('stage').getBoundingClientRect(),size=bar.getBoundingClientRect();return {rect,size,position:{x:(size.left-rect.left)/rect.width*100,y:(size.top-rect.top)/rect.height*100}};}
 bar.addEventListener('pointerdown',e=>{
   if(!editingControls||e.button!==0)return;e.preventDefault();e.stopPropagation();
   const d=editableDraft(),{rect,size,position}=controlPosition();
   controlGesture={pid:context().project.id,d,previous:copy(d.style.controls),start:{...d.style.controls,...position},from:{x:e.clientX,y:e.clientY},rect,size,id:e.pointerId};bar.setPointerCapture(e.pointerId);
 });
 bar.addEventListener('pointermove',e=>{
   const g=controlGesture;if(!g||g.id!==e.pointerId||g.pid!==context().project.id)return;e.preventDefault();e.stopPropagation();
   g.d.style.controls=movePlaybackControls(g.start,g.from,{x:e.clientX,y:e.clientY},g.rect,g.size);persist(g.d);redraw();
 });
 function finishControls(e){const g=controlGesture;if(!g||g.id!==e.pointerId)return;controlGesture=null;
   if(e.type==='pointercancel'||e.type==='lostpointercapture'){if(g.previous===undefined)delete g.d.style.controls;else g.d.style.controls=g.previous;}
   if(bar.hasPointerCapture(e.pointerId))bar.releasePointerCapture(e.pointerId);
   if(g.pid===context().project.id){persist(g.d);redraw();}
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])bar.addEventListener(event,finishControls);
 bar.addEventListener('click',e=>{if(editingControls){e.preventDefault();e.stopImmediatePropagation();}},true);
 bar.addEventListener('keydown',e=>{
   if(!editingControls)return;
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();editingControls=false;redraw();return;}
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!delta)return;
   e.preventDefault();e.stopPropagation();const d=editableDraft(),{rect,size,position}=controlPosition(),step=e.shiftKey?10:1;
   d.style.controls=movePlaybackControls({...d.style.controls,...position},{x:0,y:0},{x:delta[0]*step,y:delta[1]*step},rect,size);persist(d);redraw();
 });
 function open(){
  const c=context(),pid=c.project.id,initial=value()||initialStyle(),d=draft()||{style:copy(initial),dirty:false};drafts.set(pid,d);
  const t={...DEFAULT_TYPOGRAPHY,...d.style.typography},fonts=(c.boot.fonts||[{id:'system',name:'系统默认'}]).filter(f=>!f.archived||f.id===t.fontId);
  const numeric=[['fontSize','正文字号',12,64,1],['speakerSize','角色名字号',12,48,1],['weight','字重',100,900,100],['lineHeight','行距',1,2.6,.1],['letterSpacing','字间距',-1,8,.5],['strokeWidth','描边宽度',0,3,.1]];
  openModal(uiText('全局对白框与功能按钮'),uiMarkup('<p class="form-note">保存后应用于整个作品的所有章节、世界线及后续新增台词，覆盖旧镜头的对白样式。图片与角色编排保持独立；预览和导出使用相同设置。</p><label class="field">对白框与按钮栏背景颜色<input id="global-dialogue-background" type="color" value="')+(d.style.backgroundColor||'#ffffff')+'"></label><div class="form-grid">'+[['x','左侧位置'],['y','顶部位置'],['width','宽度'],['height','高度']].map(([k,n])=>'<label class="field">'+n+' %<input data-panel-field="'+k+'" type="number" min="0" max="100" step="0.1" value="'+(d.style.panel||defaultPanel)[k]+'"></label>').join('')+uiMarkup('</div><label class="field">底板透明度 %（0 不透明，100 完全透明）<input id="global-dialogue-transparency" type="range" min="0" max="100" value="')+Math.round((1-d.style.dialogueOpacity)*100)+'"><input id="global-dialogue-transparency-number" type="number" min="0" max="100" value="'+Math.round((1-d.style.dialogueOpacity)*100)+uiMarkup('"></label><div class="form-grid"><label class="field">对白与按钮字号 / 内边距缩放 %<input id="global-ui-scale" type="number" min="50" max="200" step="5" value="')+Math.round((d.style.uiScale||1)*100)+uiMarkup('"></label><label class="field">功能按钮字体颜色<input id="global-controls-color" type="color" value="')+(d.style.controls?.fontColor||t.color)+uiMarkup('"></label></div><h3 class="form-heading">功能按钮栏位置</h3><p class="form-note">按钮栏按游戏画面同比缩放，不换成多行或自动跳到对白上方。可关闭弹窗后点击“拖动功能按钮栏”，也可输入舞台百分比坐标。</p><div class="form-grid">')+[['x','左侧位置',0],['y','顶部位置',0],['width','最大宽度',20]].map(([k,n,min])=>'<label class="field">'+n+' %<input data-controls-field="'+k+'" type="number" min="'+min+'" max="100" step="0.1" value="'+(d.style.controls?.[k]??(k==='width'?92:!bar.hidden?Math.round(controlPosition().position[k]*10)/10:k==='x'?4:94))+'"></label>').join('')+uiMarkup('</div><button id="global-controls-reset">按钮栏恢复底部停靠</button><label class="field">字体<select id="global-dialogue-font">')+fonts.map(f=>'<option value="'+esc(f.id)+'"'+(f.id===t.fontId?' selected':'')+'>'+esc(f.name)+'</option>').join('')+'</select></label><div class="form-grid">'+numeric.map(([key,label,min,max,step])=>'<label class="field">'+label+'<input data-dialogue-style="'+key+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+t[key]+'"></label>').join('')+[['color','正文颜色'],['speakerColor','角色名颜色'],['strokeColor','描边颜色']].map(([key,label])=>'<label class="field">'+label+'<input id="global-dialogue-'+key+'" data-dialogue-style="'+key+'" type="color" value="'+t[key]+'"></label>').join('')+'</div><label class="checkbox-label"><input id="global-dialogue-italic" type="checkbox"'+(t.italic?' checked':'')+uiMarkup('> 斜体</label><label class="field">对齐<select id="global-dialogue-align">')+['left','center','right'].map((key,i)=>'<option value="'+key+'"'+(key===t.align?' selected':'')+'>'+['左对齐','居中','右对齐'][i]+'</option>').join('')+uiMarkup('</select></label><div id="global-dialogue-preview" style="padding:18px;background:linear-gradient(120deg,#273d43,#a4b9a2);border-radius:8px"><div id="global-dialogue-panel" style="padding:16px;border-radius:8px"><strong id="global-dialogue-speaker">角色名</strong><p id="global-dialogue-text">')+esc(c.frames[c.index]?.scene.lines[c.line]?.text||'所有章节的对白都会采用同一套样式。')+uiMarkup('</p></div></div><p id="global-dialogue-status" role="status"></p><div class="form-actions"><button id="global-dialogue-reset">恢复默认样式</button><button id="global-dialogue-discard">撤销未保存修改</button><button id="global-dialogue-save" class="primary">保存并应用到整个作品</button></div>'));
  function preview(){const s=d.style,ty={...DEFAULT_TYPOGRAPHY,...s.typography};$('global-dialogue-panel').style.cssText=dialogueStyle(s.dialogueOpacity,s.backgroundColor,null,s.uiScale)+';padding:16px;border-radius:8px';$('global-dialogue-speaker').style.cssText=typographyStyle(ty,true,s.uiScale).replace(/([\d.]+)cqw/g,(_,n)=>Number(n)*8+'px');$('global-dialogue-text').style.cssText=typographyStyle(ty,false,s.uiScale).replace(/([\d.]+)cqw/g,(_,n)=>Number(n)*8+'px');$('global-dialogue-status').textContent=d.dirty?uiText('全局草稿已保留，保存后生效于发布与导出'):uiText('作用范围：整个作品');}
  function change(fn){fn();d.dirty=true;recovery()?.write('dialogue-style:'+pid,{style:d.style});preview();redraw();}
  for(const id of ['global-dialogue-transparency','global-dialogue-transparency-number'])$(id).oninput=e=>{if(e.target.value===''||!e.target.checkValidity())return;const n=Number(e.target.value);$('global-dialogue-transparency').value=n;$('global-dialogue-transparency-number').value=n;change(()=>{d.style.dialogueOpacity=(100-n)/100;});};
  $('global-dialogue-background').oninput=e=>change(()=>{d.style.backgroundColor=e.target.value;});
  document.querySelectorAll('[data-panel-field]').forEach(el=>el.oninput=()=>{if(el.value===''||!el.checkValidity())return;change(()=>{d.style.panel={...defaultPanel,...d.style.panel,[el.dataset.panelField]:Number(el.value)};});});
  $('global-ui-scale').oninput=e=>{if(e.target.value!==''&&e.target.checkValidity())change(()=>{d.style.uiScale=Number(e.target.value)/100;});};
  $('global-controls-color').oninput=e=>change(()=>{d.style.controls={...d.style.controls,fontColor:e.target.value};});
  document.querySelectorAll('[data-controls-field]').forEach(el=>el.oninput=()=>{if(el.value!==''&&el.checkValidity())change(()=>{d.style.controls={...d.style.controls,[el.dataset.controlsField]:Number(el.value)};});});
  $('global-controls-reset').onclick=()=>{change(()=>{d.style.controls={...(d.style.controls?.fontColor?{fontColor:d.style.controls.fontColor}:{})};});open();};
  const patch=p=>change(()=>{d.style.typography={...DEFAULT_TYPOGRAPHY,...d.style.typography,...p};});
  $('global-dialogue-font').onchange=e=>patch({fontId:e.target.value});$('global-dialogue-align').onchange=e=>patch({align:e.target.value});$('global-dialogue-italic').onchange=e=>patch({italic:e.target.checked});
  document.querySelectorAll('[data-dialogue-style]').forEach(e=>e.oninput=()=>{if(e.value===''||!e.checkValidity())return;patch({[e.dataset.dialogueStyle]:e.type==='number'?Number(e.value):e.value});});
  $('global-dialogue-reset').onclick=()=>{d.style={dialogueOpacity:.94,typography:copy(DEFAULT_TYPOGRAPHY),backgroundColor:'#ffffff',panel:copy(defaultPanel),uiScale:1,controls:{}};change(()=>{});open();};
  $('global-dialogue-discard').onclick=()=>{clear(pid);closeModal();redraw();};
  $('global-dialogue-save').onclick=async e=>{const button=e.currentTarget,snapshot=copy(d.style);button.disabled=true;try{if((snapshot.controls||snapshot.uiScale)&&!context().boot.capabilities?.playbackControlsStyle)throw Error(uiText('请重启服务以保存功能按钮设置，草稿已保留'));if((snapshot.panel||snapshot.backgroundColor)&&!context().boot.capabilities?.studioEditing)throw Error(uiText('当前后台尚未加载新版对白框编辑，草稿已保留'));const p=await api('/projects/'+pid+'/dialogue-style',{revision:context().project.revision,style:snapshot});if(JSON.stringify(snapshot)===JSON.stringify(d.style))clear(pid);if(context().project.id===pid)onProject(p);editing=false;editingControls=false;closeModal();redraw();toast(uiText('对白框和文字样式已应用到整个作品'));}catch(error){$('global-dialogue-status').textContent=error.message;toast(error.message,true);}finally{if(button.isConnected)button.disabled=false;}};
  preview();
 }
 return {open,value,save,mount,isDirty:()=>!!draft()?.dirty,typographyStyle};
}
