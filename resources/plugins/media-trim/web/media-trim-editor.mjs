export function mediaTrimRange(start,end,duration){
  if(!Number.isFinite(duration)||duration<=0)throw Error('等待媒体时长载入');
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration+.005||Math.min(end,duration)-start<.02)throw Error('起点须早于终点，片段至少 0.02 秒，且不能超出总时长');
  return {start,end:Math.min(end,duration),duration:Math.min(end,duration)-start};
}
export function mediaTime(seconds){
  if(!Number.isFinite(seconds))return '—';
  const ms=Math.round(Math.max(0,seconds)*1000),s=Math.floor(ms/1000);
  return Math.floor(s/60).toString().padStart(2,'0')+':'+(s%60).toString().padStart(2,'0')+'.'+(ms%1000).toString().padStart(3,'0');
}
const signature = state => state.start + ':' + state.end;
export const isMediaTrimDirty = state => Number.isFinite(state.duration) && signature(state) !== state.saved;
export function markMediaTrimSaved(state) { state.saved = signature(state); }

export function mountMediaTrim(host,media,{video=false,state={},onChange=()=>{}}={}){
  let timer=null,previewing=false,busy=false,disposed=false,notice='';
  const $=id=>host.querySelector('#refinery-trim-'+id);
  host.innerHTML='<div class="refinery-trim-heading"><strong>'+(video?'视频片段':'音频片段')+'</strong><span id="refinery-trim-clock">载入时长…</span></div><div class="refinery-trim-fields"><label>起点（秒）<input id="refinery-trim-start" type="number" min="0" step="0.001" aria-label="裁切起点（秒）"></label><button id="refinery-trim-mark-start">当前位置设为起点</button><label>终点（秒）<input id="refinery-trim-end" type="number" min="0" step="0.001" aria-label="裁切终点（秒）"></label><button id="refinery-trim-mark-end">当前位置设为终点</button></div><div class="refinery-trim-ranges"><label>拖动起点<input id="refinery-trim-start-range" type="range" min="0" step="0.001" aria-label="拖动裁切起点"></label><label>拖动终点<input id="refinery-trim-end-range" type="range" min="0" step="0.001" aria-label="拖动裁切终点"></label></div><div class="refinery-trim-actions"><button id="refinery-trim-play">'+(video?'预览':'试听')+'所选区间</button><button id="refinery-trim-reset">恢复完整区间</button><span id="refinery-trim-length"></span></div><p id="refinery-trim-status" class="form-note" role="status"></p>';
  function range(){return mediaTrimRange(state.start,state.end,state.duration);}
  function dirty(){return isMediaTrimDirty(state);}
  function update(){
    if(disposed)return;
    const loaded=Number.isFinite(state.duration)&&state.duration>0;let problem='';try{range();}catch(error){problem=error.message;}
    for(const key of ['start','end']){
      for(const suffix of ['','-range']){const input=$(key+suffix);input.max=loaded?String(state.duration):'0';input.disabled=!loaded||busy;if(input!==host.ownerDocument.activeElement)input.value=Number.isFinite(state[key])?String(state[key]):'';}
    }
    $('clock').textContent=mediaTime(media.currentTime)+' / '+mediaTime(state.duration);
    $('length').textContent=!problem?'保留 '+mediaTime(state.end-state.start):'';
    $('status').textContent=busy?'正在裁切并另存片段…':notice||problem||'保留 '+mediaTime(state.start)+' → '+mediaTime(state.end)+'。在下方另存片段，原文件保留。';
    $('play').disabled=!!problem||busy;$('play').textContent=previewing?'停止区间预览':(video?'预览':'试听')+'所选区间';
    for(const id of ['mark-start','mark-end','reset'])$(id).disabled=!loaded||busy;
    onChange();
  }
  function stop(){previewing=false;if(timer)clearInterval(timer);timer=null;media.pause();update();}
  function enforce(){if(previewing&&media.currentTime>=state.end){stop();media.currentTime=state.end;}else if(previewing&&media.currentTime<state.start-.05)media.currentTime=state.start;update();}
  function loaded(){
    if(!Number.isFinite(media.duration)||media.duration<=0){$('status').textContent='无法读取媒体时长，当前文件暂不能裁切';return;}
    const duration=Math.floor(media.duration*1000)/1000;
    if(!state.duration){
      state.duration=duration;
      if(state.saved===undefined){Object.assign(state,{start:0,end:duration});markMediaTrimSaved(state);}
    }
    update();
  }
  function set(key,value){stop();state[key]=value;update();try{range();media.currentTime=key==='start'?state.start:Math.max(state.start,state.end-.25);}catch{}}
  for(const key of ['start','end']){
    $(key).oninput=event=>set(key,event.target.value===''?NaN:Number(event.target.value));
    $(key+'-range').oninput=event=>set(key,Number(event.target.value));
    $('mark-'+key).onclick=()=>set(key,Math.round(media.currentTime*1000)/1000);
  }
  $('play').onclick=async()=>{if(previewing){stop();return;}try{range();media.currentTime=state.start;previewing=true;update();await media.play();if(disposed||!previewing){media.pause();return;}timer=setInterval(enforce,25);}catch(error){stop();$('status').textContent='区间预览失败：'+error.message;}};
  $('reset').onclick=()=>{stop();state.start=0;state.end=state.duration;media.currentTime=0;update();};
  const paused=()=>{previewing=false;if(timer)clearInterval(timer);timer=null;update();},failed=()=>{$('status').textContent='浏览器无法播放此媒体，无法设置裁切区间；请检查源文件或转换格式';};
  media.addEventListener('loadedmetadata',loaded);media.addEventListener('timeupdate',enforce);media.addEventListener('pause',paused);media.addEventListener('error',failed);
  if(media.readyState>=1)loaded();else update();
  return {state,range,isDirty:dirty,valid:()=>{try{range();return true;}catch{return false;}},markSaved(){markMediaTrimSaved(state);update();},setNotice(message){notice=message;update();},setBusy(value){busy=value;if(value)stop();update();},suspend:stop,dispose(){disposed=true;stop();media.removeEventListener('loadedmetadata',loaded);media.removeEventListener('timeupdate',enforce);media.removeEventListener('pause',paused);media.removeEventListener('error',failed);}};
}
