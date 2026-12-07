import {uiMarkup, uiText} from './ui-text.mjs';
import {ANIMATION_TRACKS,ANIMATION_EASES,readAnimation,writeAnimation,trackValue,setTrack,DEFAULT_ANIMATION,absoluteAlpha,moveAnimationFrame,timelineTime} from './webgal-animation.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
// This panel edits the canonical animation JSON. Playback remains in the isolated official runtime.
export function mountAnimationEditor(host,{raw,onChange,onPreview,overrides={},label='动画关键帧'}){
 let model,selected=0,zoom=1,snap=10;try{model=readAnimation(raw,overrides);}catch(e){host.innerHTML='<p role="status" class="error">'+esc(e.message)+uiMarkup('。请在源码中修复动画结构。</p>');return;}
 const q=s=>host.querySelector(s);
 function commit(next,index=selected){
  try{const value=writeAnimation(next);onChange(value);model=readAnimation(value,overrides);selected=Math.max(0,Math.min(index,model.frames.length-1));paint();}
  catch(e){q('[data-animation-status]').textContent=e.message;}
 }
 function paint(){
  const scroll=q('.wg-timeline-scroll')?.scrollLeft||0;
  const frames=model.frames,f=frames[selected],duration=Math.max(...frames.map(f=>f.time)),scale=Math.min(86400000,Math.max(Math.ceil(duration*1.25),1000));
  host.innerHTML='<h4>'+esc(label)+'</h4><p class="wg-animation-hint">'+(model.v1?'旧格式 · 时间显示为累计毫秒，源码保留 duration。':'v2 · 绝对时间；相对计算与继承设置保留。')+uiMarkup(' 留空的属性不写入关键帧。</p>')+
   uiMarkup('<div class="wg-toolbar wg-timeline-tools"><label>时间线缩放<select data-zoom>')+[1,2,4,8].map(z=>'<option value="'+z+'"'+(z===zoom?' selected':'')+'>'+z+'×</option>').join('')+uiMarkup('</select></label><label>吸附间隔<select data-snap>')+[1,10,100].map(n=>'<option value="'+n+'"'+(n===snap?' selected':'')+'>'+n+' ms</option>').join('')+uiMarkup('</select></label><button type="button" data-fit>适应全部</button></div><p class="wg-animation-hint">拖动菱形调整时间；方向键微调，Shift 加速，Esc 取消拖动。</p>')+
   uiMarkup('<div class="wg-timeline-scroll" tabindex="0" aria-label="可横向滚动的动画时间线"><div class="wg-timeline-canvas" style="width:')+zoom*100+'%"><div class="wg-animation-ruler">'+Array.from({length:9},(_,i)=>'<span>'+Math.round(scale*i/8)+' ms</span>').join('')+uiMarkup('</div><div class="wg-animation-points" role="group" aria-label="动画时间标尺">')+frames.map((k,i)=>'<button type="button" class="'+(i===selected?'selected':'')+'" data-frame="'+i+'" style="left:'+100*k.time/scale+'%;top:'+(i%3)*22+'px" aria-label="关键帧 '+(i+1)+'，'+k.time+' 毫秒" aria-pressed="'+(i===selected)+'">◆</button>').join('')+'</div></div></div>'+
   '<div class="wg-animation-tracks">'+ANIMATION_TRACKS.filter(([path])=>frames.some(k=>trackValue(k,path)!==undefined)).map(([path,title])=>'<div><strong>'+title+'</strong><span>'+frames.filter(k=>trackValue(k,path)!==undefined).map(k=>k.time+' ms: '+trackValue(k,path)).join(' → ')+'</span></div>').join('')+'</div>'+
   uiMarkup('<div class="wg-toolbar"><button type="button" data-animation="add">添加关键帧</button><button type="button" data-animation="copy">复制关键帧</button><button type="button" data-animation="delete"')+(frames.length<2?' disabled':'')+uiMarkup('>删除关键帧</button></div>')+
   uiMarkup('<form class="wg-animation-fields"><label>关键帧<select data-selected>')+frames.map((k,i)=>'<option value="'+i+'"'+(i===selected?' selected':'')+'>第 '+(i+1)+' 帧 · '+k.time+' ms</option>').join('')+uiMarkup('</select></label><label>时间（毫秒）<input data-time type="number" min="0" max="86400000" step="1" required value="')+f.time+uiMarkup('"></label><label class="wg-animation-wide">拖动调整时间<input type="range" data-scrub min="0" max="')+Math.max(1000,Math.ceil(duration*1.5))+'" step="10" value="'+f.time+uiMarkup('"></label><label>到达此帧的缓动<select data-ease>')+[...new Set([...ANIMATION_EASES,f.ease||'easeInOut'])].map(e=>'<option'+((f.ease||'easeInOut')===e?' selected':'')+'>'+esc(e)+'</option>').join('')+'</select></label>'+ANIMATION_TRACKS.map(([path,title])=>'<label>'+title+'<input type="number" step="any" data-track="'+path+'" value="'+esc(trackValue(f,path))+'" placeholder="未指定"'+(path==='alpha'&&absoluteAlpha(model.original,overrides)?' min="0" max="1"':'')+'></label>').join('')+uiMarkup('<button class="primary" type="submit">应用关键帧</button></form>')+
   uiMarkup('<div class="wg-toolbar"><button type="button" data-animation="preview">预览完整剧情</button><select aria-label="演出预设" data-preset><option value="fade">淡入</option><option value="move">横向移动</option><option value="pulse">缩放呼吸</option></select><button type="button" data-animation="preset">用预设替换动画</button></div><p role="status" data-animation-status>共 ')+frames.length+' 帧 · '+duration+uiMarkup(' ms · 修改后可用编辑器“撤销”恢复。</p>');
  q('[data-selected]').onchange=e=>{selected=Number(e.target.value);paint();};
  q('.wg-timeline-scroll').scrollLeft=scroll;
  q('[data-zoom]').onchange=e=>{zoom=Number(e.target.value);paint();};q('[data-snap]').onchange=e=>{snap=Number(e.target.value);};
  q('[data-fit]').onclick=()=>{zoom=1;paint();q('.wg-timeline-scroll').scrollLeft=0;};
  const focusMarker=()=>q('[data-frame="'+selected+'"]').focus({preventScroll:true});
  const move=(index,time)=>{const next=moveAnimationFrame(model,index,time);commit(next.model,next.index);focusMarker();};
  host.querySelectorAll('[data-frame]').forEach(b=>{
   const index=Number(b.dataset.frame);let drag=null;
   b.onkeydown=e=>{
    if(e.key==='Escape'&&drag){e.preventDefault();drag=null;paint();focusMarker();return;}
    if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();if(drag)return;const time=e.key==='Home'?0:e.key==='End'?scale:frames[index].time+(e.key==='ArrowRight'?1:-1)*snap*(e.shiftKey?10:1);move(index,time);}
   };
   b.onclick=e=>{if(e.detail===0){selected=index;paint();focusMarker();}};
   b.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();b.focus({preventScroll:true});b.setPointerCapture(e.pointerId);drag={id:e.pointerId,startX:e.clientX,time:frames[index].time,moved:false};};
   b.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;if(Math.abs(e.clientX-drag.startX)<3&&!drag.moved)return;drag.moved=true;
    const bounds=q('.wg-animation-points').getBoundingClientRect();drag.time=timelineTime(e.clientX,bounds.left,bounds.width,scale,snap);b.style.left=100*drag.time/scale+'%';b.setAttribute('aria-label',uiText('关键帧 ')+(index+1)+'，'+drag.time+uiText(' 毫秒'));q('[data-animation-status]').textContent=uiText('调整至 ')+drag.time+uiText(' ms · 松开应用，Esc 取消');
   };
   b.onpointerup=e=>{if(!drag||drag.id!==e.pointerId)return;const done=drag;drag=null;b.releasePointerCapture(e.pointerId);if(done.moved&&done.time!==frames[index].time)move(index,done.time);else{selected=index;paint();focusMarker();}};
   b.onpointercancel=b.onlostpointercapture=()=>{if(drag){drag=null;paint();focusMarker();}};
  });
  q('[data-scrub]').oninput=e=>{q('[data-time]').value=e.target.value;};
  q('form').onsubmit=e=>{e.preventDefault();const next=structuredClone(model),frame=next.frames[selected];frame.time=Number(q('[data-time]').value);frame.ease=q('[data-ease]').value;host.querySelectorAll('[data-track]').forEach(input=>setTrack(frame,input.dataset.track,input.value===''?undefined:Number(input.value)));const index=[...next.frames].sort((a,b)=>a.time-b.time).indexOf(frame);commit(next,index);};
  host.querySelectorAll('[data-animation]').forEach(b=>b.onclick=()=>{
   const next=structuredClone(model),key=b.dataset.animation;
   if(key==='preview'){onPreview();return;}
   if(key==='delete'){next.frames.splice(selected,1);commit(next);return;}
   if(key==='add'||key==='copy'){if(next.frames.length>=2000){q('[data-animation-status]').textContent=uiText('最多 2000 帧');return;}const frame=key==='copy'?structuredClone(next.frames[selected]):{ease:'easeInOut'};frame.time=duration+500;next.frames.push(frame);commit(next,next.frames.length-1);return;}
   if(key==='preset'){
    const preset=q('[data-preset]').value;
    const frames=preset==='move'?[{duration:0,position:{x:-300}},{duration:1000,position:{x:0},ease:'easeOut'}]:preset==='pulse'?[{duration:0,scale:{x:1,y:1}},{duration:600,scale:{x:1.08,y:1.08}},{duration:600,scale:{x:1,y:1}}]:DEFAULT_ANIMATION;
    // Presets explicitly replace only the frames; preserve envelope semantics and custom root fields.
    next.frames=readAnimation(frames).frames;commit(next,0);
   }
  });
 }
 paint();
}
