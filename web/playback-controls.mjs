// Self-contained: the editor and exported player use the same reference-canvas layout.
export function mountPlaybackControlsLayout(host, controls) {
  let style={};
  function layout(){
    const width=host.clientWidth,height=host.clientHeight;
    if(!width||!height)return;
    const config=style.controls||{},scale=Math.max(.5,Math.min(2,style.uiScale||1));
    const color=style.backgroundColor||'#ffffff',rgb=/^#[0-9a-f]{6}$/i.test(color)?[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).join(','):'255,255,255';
    const opacity=Math.max(0,Math.min(1,style.dialogueOpacity??.94));
    controls.style.backgroundColor='rgba('+rgb+','+opacity+')';
    controls.style.borderColor='rgba(211,226,211,'+opacity+')';
    controls.style.backdropFilter='blur('+(14*opacity)+'px)';
    controls.style.boxShadow='0 7px 24px rgba(64,91,68,'+(.125*opacity)+')';
    controls.style.color=config.fontColor||style.typography?.color||'#405048';
    const font=style.typography?.fontId;
    controls.style.fontFamily=font&&/^[a-z0-9_-]{1,80}$/.test(font)&&font!=='system'?'"gal-'+font+'",sans-serif':'system-ui,sans-serif';
    controls.style.fontSize=((style.typography?.fontSize||22)*.75)+'px';
    // Never wrap into multiple fixed-pixel rows. Scale the whole row with the scene.
    controls.style.width='max-content';controls.style.maxWidth='none';
    const naturalWidth=controls.offsetWidth||1000,naturalHeight=controls.offsetHeight||38;
    const limit=width*(config.width??92)/100;
    const factor=Math.min(width/1280*scale,limit/naturalWidth);
    const barWidth=naturalWidth*factor,barHeight=controls.hidden?0:naturalHeight*factor;
    const x=Math.max(0,Math.min(100-barWidth/width*100,config.x??4));
    // Default dock stays at the bottom; authored coordinates never flip above the dialogue.
    const y=Math.max(0,Math.min(100-barHeight/height*100,config.y??(98-barHeight/height*100)));
    controls.style.left=x+'%';controls.style.top=y+'%';controls.style.right='auto';controls.style.bottom='auto';
    controls.style.transform='scale('+factor+')';controls.style.transformOrigin='top left';
    host.style.setProperty('--game-controls-height',(config.y===undefined?barHeight:0)+'px');
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(layout):null;
  observer?.observe(host);observer?.observe(controls);
  return {update(value){style=value||{};layout();},dispose(){observer?.disconnect();}};
}

export function movePlaybackControls(start,from,to,rect,size){
  const clamp=(v,max)=>Math.max(0,Math.min(max,v));
  return {...start,x:clamp(start.x+(to.x-from.x)/rect.width*100,100-size.width/rect.width*100),y:clamp(start.y+(to.y-from.y)/rect.height*100,100-size.height/rect.height*100)};
}
