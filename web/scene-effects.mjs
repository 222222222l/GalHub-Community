export const EFFECT_TYPES = {
  dissolve:{label:'交叉溶解',kind:'transition'}, black:{label:'淡入黑场',kind:'transition'}, white:{label:'淡入白场',kind:'transition'}, wipe:{label:'方向擦除',kind:'transition'},
  shake:{label:'角色抖动',kind:'actor'}, bounce:{label:'角色跳动',kind:'actor'}, pulse:{label:'呼吸缩放',kind:'actor'}, fadeIn:{label:'角色淡入',kind:'actor'}, fadeOut:{label:'角色淡出',kind:'actor'}, slideIn:{label:'角色滑入',kind:'actor'}, slideOut:{label:'角色滑出',kind:'actor'}
};

// Seconds and normalized stage distances make both preview scrubbing and the
// offline player deterministic. Keep these functions self-contained for export.
export function sampleSceneEffects(effects, time) {
  const actors={},ease=(p,name)=>name==='ease-in'?p*p:name==='ease-out'?1-(1-p)*(1-p):name==='ease-in-out'?p*p*(3-2*p):p;
  let transition=null;
  for(const e of effects||[]){
    if(!e.enabled)continue;
    const elapsed=time-e.delay,total=e.duration*e.repeat,done=elapsed>=total;
    const progress=elapsed<0?0:done?1:(elapsed%e.duration)/e.duration,p=ease(progress,e.easing);
    if(e.kind==='transition'){transition={type:e.type,progress:elapsed<0?0:done?1:p,direction:e.direction};continue;}
    if(!Object.hasOwn(actors,e.actorId))Object.defineProperty(actors,e.actorId,{value:{x:0,y:0,scale:1,opacity:1},enumerable:true});
    const a=actors[e.actorId];
    const moving=elapsed>=0&&!done,amp=e.amount;
    if(e.type==='shake'&&moving){const wave=Math.sin(p*Math.PI*8)*Math.sin(p*Math.PI)*amp;if(e.direction==='up'||e.direction==='down')a.y+=wave;else a.x+=wave;}
    if(e.type==='bounce'&&moving)a.y-=Math.sin(p*Math.PI)*amp;
    if(e.type==='pulse'&&moving)a.scale*=1+Math.sin(p*Math.PI*2)*amp/100;
    if(e.type==='fadeIn')a.opacity*=p;
    if(e.type==='fadeOut')a.opacity*=1-p;
    if(e.type==='slideIn'||e.type==='slideOut'){
      const offset=(e.type==='slideIn'?1-p:p)*amp,sign=['left','up'].includes(e.direction)?-1:1;
      a[['up','down'].includes(e.direction)?'y':'x']+=offset*sign;
    }
  }
  return {actors,transition};
}

export function createStageEffects({host,actorHost,background,sample=sampleSceneEffects}) {
  let key=null,prepared=null,effects=[],actors=[],signature='',started=0,elapsed=0,raf=0,playing=false,overlay=null,oldPicture=null;
  const overlayStyle='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:3';
  function picture(){
    const layer=document.createElement('div');layer.style.cssText='position:absolute;inset:0;overflow:hidden;z-index:0';
    if(background&&!background.hidden){const bg=background.cloneNode(false);bg.removeAttribute('id');bg.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';layer.append(bg);}
    for(const node of actorHost.querySelectorAll('[data-stage-actor]')){
      const image=node.querySelector('img');if(!image)continue;
      const actor=document.createElement('div');actor.style.cssText=node.style.cssText;actor.style.position='absolute';actor.style.width='max-content';actor.style.transformOrigin='50% 100%';
      const img=image.cloneNode(false);img.style.cssText=image.style.cssText+';visibility:visible;height:100%;width:auto;max-width:none;display:block';actor.append(img);layer.append(actor);
    }
    return layer;
  }
  function prepare(nextKey){if(nextKey===key||prepared===nextKey)return;oldPicture=key!==null?picture():null;prepared=nextKey;}
  function clearOverlay(){overlay?.remove();overlay=null;}
  function makeOverlay(){
    clearOverlay();if(!effects.some(e=>e.enabled&&e.kind==='transition'))return;
    overlay=document.createElement('div');overlay.className='scene-transition';overlay.setAttribute('aria-hidden','true');overlay.style.cssText=overlayStyle;
    const old=oldPicture?.cloneNode(true)||document.createElement('div');old.className='scene-transition-previous';if(!oldPicture)old.style.cssText='position:absolute;inset:0;background:#000;z-index:0';
    const color=document.createElement('div');color.className='scene-transition-color';color.style.cssText='position:absolute;inset:0;z-index:1';overlay.append(old,color);host.append(overlay);
  }
  function restore(){for(const a of actors){const node=[...actorHost.querySelectorAll('[data-stage-actor]')].find(n=>n.dataset.stageActor===a.id);if(node){node.style.removeProperty('translate');node.style.removeProperty('scale');node.style.opacity=String(a.opacity??1);}}}
  function apply(time){
    const state=sample(effects,time),width=host.clientWidth,height=host.clientHeight;
    for(const actor of actors){const node=[...actorHost.querySelectorAll('[data-stage-actor]')].find(n=>n.dataset.stageActor===actor.id);if(!node)continue;const a=Object.hasOwn(state.actors,actor.id)?state.actors[actor.id]:{x:0,y:0,scale:1,opacity:1};node.style.translate=(a.x*width/100)+'px '+(a.y*height/100)+'px';node.style.scale=String(a.scale);node.style.opacity=String((actor.opacity??1)*a.opacity);}
    if(overlay&&state.transition){const {type,progress:p,direction}=state.transition,old=overlay.firstElementChild,color=overlay.lastElementChild;
      overlay.hidden=p>=1;overlay.dataset.progress=String(p);old.style.opacity='1';old.style.clipPath='none';color.style.opacity='0';
      if(type==='dissolve')old.style.opacity=String(1-p);
      if(type==='black'||type==='white'){old.style.opacity=p<.5?'1':'0';color.style.background=type==='black'?'#000':'#fff';color.style.opacity=String(1-Math.abs(2*p-1));}
      if(type==='wipe'){const v=p*100;old.style.clipPath=direction==='left'?`inset(0 ${v}% 0 0)`:direction==='up'?`inset(0 0 ${v}% 0)`:direction==='down'?`inset(${v}% 0 0 0)`:`inset(0 0 0 ${v}%)`;}
    }
    host.dataset.effectTime=time.toFixed(3);
  }
  const duration=()=>Math.max(0,...effects.filter(e=>e.enabled).map(e=>e.delay+e.duration*e.repeat));
  function tick(now){elapsed=Math.min(duration(),(now-started)/1000);apply(elapsed);if(playing&&elapsed<duration())raf=requestAnimationFrame(tick);else{raf=0;playing=false;}}
  function pause(){cancelAnimationFrame(raf);raf=0;playing=false;}
  function seek(time){pause();elapsed=Math.max(0,Math.min(duration(),time));apply(elapsed);}
  function play(){pause();if(elapsed>=duration())elapsed=0;playing=true;started=performance.now()-elapsed*1000;apply(elapsed);raf=requestAnimationFrame(tick);}
  function reset(){pause();restore();clearOverlay();key=null;prepared=null;oldPicture=null;signature='';effects=[];elapsed=0;delete host.dataset.effectTime;}
  function sync({key:nextKey,effects:next=[],actors:cast=[],enabled=true,autoplay=true}){
    if(!enabled){reset();return;}
    const nextSignature=JSON.stringify(next),changed=key!==nextKey||signature!==nextSignature;
    if(changed){pause();restore();effects=next;actors=cast;key=nextKey;prepared=null;signature=nextSignature;elapsed=0;makeOverlay();if(autoplay&&duration()>0)play();else apply(0);}
    else{actors=cast;apply(elapsed);}
  }
  const dispose=()=>reset();
  return {prepare,sync,seek,play,pause,dispose,duration,time:()=>elapsed,playing:()=>playing};
}
