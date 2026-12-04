// Self-contained; exported HTML embeds this same controller.
export function createTextReveal({onComplete=()=>{},clock=()=>Date.now(),schedule=(fn)=>setInterval(fn,16),cancel=id=>clearInterval(id)}={}){
  let key='',text='',oldText='',nodes=[],parts=[],timer=null,start=0,busy=false,mode='instant',speed=36;
  const clear=()=>{if(timer!==null)cancel(timer);timer=null;};
  function paint(value,opacity=1){for(const node of nodes){if(!node)continue;if(node.textContent!==value)node.textContent=value;node.style.opacity=String(opacity);node.setAttribute('aria-label',text);}}
  function finish(){const pending=busy;clear();busy=false;paint(text);if(pending)onComplete(key);return pending;}
  function tick(){
    const elapsed=clock()-start;
    if(mode==='typewriter'){const count=Math.min(parts.length,Math.floor(elapsed*speed/1000));paint(parts.slice(0,count).join(''));if(count>=parts.length)finish();}
    else if(mode==='crossfade'&&elapsed<120&&oldText)paint(oldText,1-elapsed/120);
    else{const duration=mode==='crossfade'?320:260,offset=mode==='crossfade'&&oldText?120:0;paint(text,Math.min(1,(elapsed-offset)/duration));if(elapsed>=duration+offset)finish();}
  }
  return {
    show({id,value,targets,effect='typewriter',charactersPerSecond=36,instant=false}){
      nodes=targets.filter(Boolean);const nextMode=instant||charactersPerSecond===0?'instant':effect;
      if(id===key&&value===text){if(nextMode!==mode||charactersPerSecond!==speed){mode=nextMode;speed=charactersPerSecond;finish();}else if(busy)tick();else paint(text);return;}
      clear();oldText=text;key=id;text=String(value||'');mode=nextMode;speed=charactersPerSecond;
      parts=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].map(p=>p.segment):Array.from(text);
      start=clock();busy=mode!=='instant'&&parts.length>0;
      if(busy){tick();timer=schedule(tick);}else{paint(text);onComplete(key);}
    },finish,busy:()=>busy,dispose(){clear();busy=false;key='';nodes=[];}
  };
}
