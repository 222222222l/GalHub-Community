import {uiMarkup, uiText} from './ui-text.mjs';
import {EFFECT_TYPES,createStageEffects} from './scene-effects.mjs';
import {resolveStage,actorStyle} from './staging.mjs';
import {uuid} from './uuid.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const $=id=>document.getElementById(id);
export function createEffectsEditor({saves,context,api,onProject,redraw,openModal,closeModal,toast,stageFrames,acceptStage}){
  function open(target){
    const c=context(),pid=c.project.id,sid=target?.sessionId||c.sessionId,session=c.project.sessions.find(s=>s.id===sid),index=target?.turnId?session?.frames.findIndex(f=>f.id===target.turnId):c.index,frame=session?.frames[index];
    if(!frame)throw Error(uiText('请先选择一个镜头'));
    const effective=stageFrames?.(sid)||session.frames,revision=c.project.revision,active=resolveStage(effective,index,undefined,undefined,c.project.characters),previous=index>0?resolveStage(effective,index-1,undefined,undefined,c.project.characters):null;
    const composition=JSON.stringify(active)!==JSON.stringify(resolveStage(session.frames,index,undefined,undefined,c.project.characters))?structuredClone(active):undefined;
    const saveKey=['effects',pid,sid,frame.id].join('/');let saved=JSON.stringify(frame.effects||[]);
    let draft=saves.peek(saveKey)||structuredClone(frame.effects||[]),selected=draft[0]?.id,ticker=0;
    const types=kind=>Object.entries(EFFECT_TYPES).filter(([,s])=>s.kind===kind).map(([type,s])=>'<option value="'+type+'">'+s.label+'</option>').join('');
    openModal(uiText('效果控件 · ')+frame.scene.title,uiMarkup('<p class="form-note">效果绑定整个镜头，从进入镜头开始计时；切换对白不会重播。角色列表来自当前舞台实际放置的立绘（含未保存草稿）；保存效果时一并保存此镜头编排。草稿会保留在本次编辑中，关闭窗口后也可用“一键保存所有改动”提交。</p><div class="effects-editor"><aside class="effects-stack"><label class="field">添加效果<select id="effect-new-type"><optgroup label="场景转场">')+types('transition')+'</optgroup><optgroup label="角色动画">'+types('actor')+uiMarkup('</optgroup></select></label><button id="effect-add" class="primary">＋ 添加到镜头</button><div id="effect-list"></div></aside><section class="effects-detail"><div id="effect-preview"><img id="effect-preview-bg"><div id="effect-preview-actors"></div></div><div class="effect-transport"><button id="effect-play">▶ 播放</button><button id="effect-pause">暂停</button><button id="effect-restart">回到开始</button><output id="effect-clock">0.00s</output></div><input id="effect-time" type="range" min="0" max="1" step="0.01" value="0" aria-label="效果预览时间"><div id="effect-timeline"></div><div id="effect-parameters"></div></section></div><p id="effect-status" role="status"></p><div class="form-actions"><button id="effect-save" class="primary">保存镜头效果</button></div>'));
    const host=$('effect-preview'),actorHost=$('effect-preview-actors'),bg=$('effect-preview-bg'),runtime=createStageEffects({host,actorHost,background:bg});
    const alive=()=>host.isConnected&&$('modal').open;
    const dispose=()=>{cancelAnimationFrame(ticker);runtime.dispose();};$('modal').addEventListener('close',dispose,{once:true});
    const safe=fn=>async()=>{try{await fn();}catch(e){if(alive())$('effect-status').textContent=e.message;else toast(e.message,true);}};
    function draw(stage){bg.hidden=!stage?.background;bg.src=stage?.background?.url||'';actorHost.innerHTML=(stage?.actors||[]).map(a=>'<div class="effect-preview-actor" data-stage-actor="'+esc(a.id)+'" style="'+esc(actorStyle(a))+'"><img src="'+esc(a.asset.url)+'" alt="'+esc(a.label)+'" style="transform:scaleX('+(a.flip?-1:1)+')"></div>').join('');}
    function clock(){if(!alive()){dispose();return;}$('effect-time').value=runtime.time();$('effect-clock').textContent=runtime.time().toFixed(2)+'s / '+runtime.duration().toFixed(2)+'s';if(runtime.playing())ticker=requestAnimationFrame(clock);}
    function preview(){
      const at=Number($('effect-time').value);runtime.dispose();
      if(previous){draw(previous);runtime.sync({key:'previous',actors:previous.actors,effects:[],autoplay:false});runtime.prepare('current');}
      draw(active);runtime.sync({key:'current',actors:active.actors,effects:draft,autoplay:false});$('effect-time').max=Math.max(.1,runtime.duration());runtime.seek(at);clock();
      const total=Math.max(.1,runtime.duration());$('effect-timeline').innerHTML=draft.map(e=>'<div class="effect-track" title="'+esc(e.name)+'"><span>'+esc(e.name)+'</span><div><i style="left:'+e.delay/total*100+'%;width:'+Math.min(100,e.duration*e.repeat/total*100)+'%;opacity:'+(e.enabled?1:.25)+'"></i></div></div>').join('');
    }
    function list(){
      host.dataset.effectDirty=String(JSON.stringify(draft)!==saved);
      $('effect-list').innerHTML=draft.map(e=>'<div class="effect-stack-item'+(selected===e.id?' selected':'')+'"><input type="checkbox" data-effect-toggle="'+e.id+'" aria-label="启用 '+esc(e.name)+'"'+(e.enabled?' checked':'')+'><button data-effect-select="'+e.id+'"><b>'+esc(e.name)+'</b><small>'+esc(EFFECT_TYPES[e.type].label)+' · '+e.duration+'s'+(e.delay?' / 延迟 '+e.delay+'s':'')+'</small></button></div>').join('')||uiMarkup('<p class="form-note">此镜头尚无效果。从上方选择预设添加。</p>');
      for(const b of $('effect-list').querySelectorAll('[data-effect-select]'))b.onclick=()=>{selected=b.dataset.effectSelect;list();parameters();};
      for(const b of $('effect-list').querySelectorAll('[data-effect-toggle]'))b.onchange=()=>{const e=draft.find(e=>e.id===b.dataset.effectToggle);if(b.checked&&e.kind==='transition')draft.filter(x=>x.kind==='transition').forEach(x=>x.enabled=false);e.enabled=b.checked;list();preview();};
    }
    function parameters(){
      const e=draft.find(e=>e.id===selected);if(!e){$('effect-parameters').innerHTML=uiMarkup('<p class="form-note">选中左侧效果以调整参数。可拖动时间条检查任意时刻。</p>');return;}
      const repeating=['shake','bounce','pulse'].includes(e.type),amountLabel=e.type==='pulse'?'缩放幅度（%）':['slideIn','slideOut'].includes(e.type)?'移动距离（画面 %）':'位移幅度（画面 %）';
      const num=(key,label,min,max,step)=>'<label class="field">'+label+'<input data-effect-field="'+key+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+e[key]+'"></label>';
      $('effect-parameters').innerHTML='<h3>'+esc(EFFECT_TYPES[e.type].label)+uiMarkup('</h3><label class="field">属性名称<input data-effect-field="name" maxlength="80" value="')+esc(e.name)+'"></label>'+(e.kind==='actor'?uiMarkup('<label class="field">作用角色（当前舞台 ')+active.actors.length+uiMarkup(' 人）<select data-effect-field="actorId">')+(!active.actors.some(a=>a.id===e.actorId)?'<option value="'+esc(e.actorId)+uiMarkup('" disabled>目标角色已不在舞台 · 播放时跳过</option>'):'')+active.actors.map(a=>'<option value="'+esc(a.id)+'"'+(a.id===e.actorId?' selected':'')+'>'+esc(a.label||a.id)+'</option>').join('')+'</select></label>':'')+'<div class="form-grid">'+num('delay','开始延迟（秒）',0,30,.05)+num('duration','持续时间（秒）',.1,10,.05)+(repeating?num('repeat','重复次数',1,10,1):'')+(e.kind==='actor'&&!e.type.startsWith('fade')?num('amount',amountLabel,0,100,.1):'')+uiMarkup('<label class="field">缓动<select data-effect-field="easing">')+Object.entries({linear:'线性','ease-in':'缓入','ease-out':'缓出','ease-in-out':'缓入缓出'}).map(([k,v])=>'<option value="'+k+'"'+(e.easing===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label>'+(['wipe','slideIn','slideOut','shake'].includes(e.type)?uiMarkup('<label class="field">方向<select data-effect-field="direction">')+Object.entries({left:'左',right:'右',up:'上',down:'下'}).map(([k,v])=>'<option value="'+k+'"'+(e.direction===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label>':'')+'</div><p class="form-note">'+(e.kind==='transition'?'每个镜头只能启用一个转场。转场预览取上一镜头已保存的背景与立绘快照。':e.type.endsWith('Out')?'退场效果结束后保持退场状态，直到离开此镜头。':'多效果位移相加，缩放与透明度相乘；抖动、跳动和呼吸结束后回到原位。')+uiMarkup('</p><div class="form-actions"><button id="effect-duplicate">复制效果</button><button id="effect-remove">删除效果</button></div>');
      for(const input of $('effect-parameters').querySelectorAll('[data-effect-field]'))input.oninput=()=>{e[input.dataset.effectField]=input.type==='number'?Number(input.value):input.value;list();if($('effect-parameters').querySelectorAll(':invalid').length===0)preview();};
      $('effect-remove').onclick=()=>{draft=draft.filter(x=>x.id!==selected);selected=draft[0]?.id;list();parameters();preview();};
      $('effect-duplicate').onclick=safe(()=>{if(draft.length>=16)throw Error(uiText('每个镜头最多 16 个效果'));const copy={...e,id:uuid(),name:(e.name+' 副本').slice(0,80),enabled:e.kind==='transition'?false:e.enabled};draft.push(copy);selected=copy.id;list();parameters();preview();});
    }
    $('effect-add').onclick=safe(()=>{
      if(draft.length>=16)throw Error(uiText('每个镜头最多 16 个效果'));const type=$('effect-new-type').value,spec=EFFECT_TYPES[type];if(spec.kind==='actor'&&!active.actors.length)throw Error(uiText('此镜头尚无角色，请先在舞台放置立绘'));
      if(spec.kind==='transition')draft.filter(e=>e.kind==='transition').forEach(e=>e.enabled=false);
      const e={id:uuid(),name:spec.label,kind:spec.kind,type,enabled:true,duration:type==='pulse'?2:.8,delay:0,repeat:1,easing:'ease-in-out',amount:type==='shake'?1.5:type==='pulse'?4:type==='bounce'?3:25,direction:'left',...(spec.kind==='actor'?{actorId:active.actors[0].id}:{})};draft.push(e);selected=e.id;list();parameters();preview();
    });
    $('effect-time').oninput=()=>{runtime.seek(Number($('effect-time').value));clock();};$('effect-play').onclick=()=>{runtime.play();cancelAnimationFrame(ticker);clock();};$('effect-pause').onclick=()=>{runtime.pause();clock();};$('effect-restart').onclick=()=>{runtime.seek(0);clock();};
    async function saveEffects(){
      const now=context(),currentSession=now.project.sessions.find(s=>s.id===sid),at=currentSession?.frames.findIndex(f=>f.id===frame.id);
      if(now.project.id!==pid||!(at>=0))throw Error(uiText('效果所在镜头已变更'));
      if(JSON.stringify(currentSession.frames[at].effects||[])!==saved)throw Error(uiText('镜头效果已被其他操作修改，请检查草稿'));
      const visible=stageFrames?.(sid)||currentSession.frames,stage=resolveStage(visible,at,undefined,undefined,now.project.characters),original=resolveStage(currentSession.frames,at,undefined,undefined,now.project.characters),needsStage=JSON.stringify(stage)!==JSON.stringify(original),snapshot=structuredClone(draft);
      const p=await api('/projects/'+pid+'/scene-effects',{revision:now.project.revision,sessionId:sid,turnId:frame.id,effects:snapshot,...(needsStage?{composition:stage}:{})});
      saved=JSON.stringify(snapshot);if(context().project.id===pid){if(needsStage)acceptStage?.(sid,frame.id,visible[at].composition);onProject(p);redraw();}
    }
    saves.track({key:saveKey,projectId:pid,label:'镜头效果 · '+frame.scene.title,read:()=>draft,dirty:()=>JSON.stringify(draft)!==saved,save:saveEffects});
    $('effect-save').onclick=safe(async()=>{await saveEffects();dispose();closeModal();toast(uiText('镜头效果已保存'));});
    list();parameters();preview();
  }
  return {open};
}
