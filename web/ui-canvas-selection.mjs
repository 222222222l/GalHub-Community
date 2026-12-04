import {transformUIElement} from './ui-config.mjs';

// The canvas owns pointer selection. A later synthetic click must not select again.
export function mountUICanvasSelection(root,{draft,elements,render,inspect,commit}) {
  let gesture=null;
  const ids=()=>draft().multi||[];
  function select(next) {
    const d=draft();d.multi=[...new Set(next)];
    if(!d.multi.includes(d.selected))d.selected=d.multi.at(-1)||'';
  }
  const nodes=()=>[...root.querySelectorAll('[data-ui-element]')];
  const paint=()=>nodes().forEach(n=>n.classList.toggle('selected',ids().includes(n.dataset.uiElement)));
  function finish(event,cancel=false) {
    if(!gesture||event&&event.pointerId!==gesture.pointerId)return;
    const g=gesture;gesture=null;g.box?.remove();
    if(cancel){draft().config=g.config;draft().selected=g.selected;draft().multi=g.selection;}
    else if(g.mode==='toggle'&&!g.moved){
      select(ids().includes(g.id)?ids().filter(id=>id!==g.id):[...ids(),g.id].filter(Boolean));
      if(ids().includes(g.id))draft().selected=g.id;
    }else if(g.moved&&g.mode!=='marquee')commit(g.config);
    if(root.hasPointerCapture(g.pointerId))root.releasePointerCapture(g.pointerId);
    render();inspect();
  }
  root.onpointerdown=event=>{
    if(event.button!==0||gesture)return;
    event.preventDefault();
    const d=draft(),node=event.target.closest('[data-ui-element]'),id=node?.dataset.uiElement,
      additive=event.ctrlKey||event.metaKey||event.shiftKey,
      resize=!!event.target.closest('[data-ui-resize]');
    gesture={pointerId:event.pointerId,id,mode:additive&&!resize?'toggle':!id?'marquee':resize?'resize':'move',
      start:{x:event.clientX,y:event.clientY},rect:root.getBoundingClientRect(),
      config:structuredClone(d.config),selection:[...ids()],selected:d.selected,additive,moved:false,
      visible:nodes().map(n=>n.dataset.uiElement)};
    if(id&&(!additive||resize)){if(!ids().includes(id))select([id]);d.selected=id;}
    else if(!id&&!additive)select([]);
    gesture.group=structuredClone(elements().filter(e=>ids().includes(e.id)));
    gesture.element=structuredClone(elements().find(e=>e.id===id));
    root.focus({preventScroll:true});root.setPointerCapture(event.pointerId);render();inspect();
  };
  root.onpointermove=event=>{
    const g=gesture;if(!g||g.pointerId!==event.pointerId)return;
    if(!g.moved&&Math.hypot(event.clientX-g.start.x,event.clientY-g.start.y)<4)return;
    g.moved=true;
    if(g.mode==='toggle')g.mode='marquee';
    if(g.mode==='marquee'){
      const clamp=v=>Math.max(0,Math.min(100,v)),r=g.rect,
        x1=clamp((g.start.x-r.left)/r.width*100),y1=clamp((g.start.y-r.top)/r.height*100),
        x2=clamp((event.clientX-r.left)/r.width*100),y2=clamp((event.clientY-r.top)/r.height*100),
        left=Math.min(x1,x2),top=Math.min(y1,y2),right=Math.max(x1,x2),bottom=Math.max(y1,y2);
      // Only enclosed, rendered controls participate, excluding large backing
      // panels and controls on other settings tabs from a small marquee.
      const hits=elements().filter(e=>g.visible.includes(e.id)&&e.x>=left&&e.y>=top&&e.x+e.width<=right&&e.y+e.height<=bottom).map(e=>e.id);
      select([...(g.additive?g.selection:[]),...hits]);
      if(!g.box){g.box=root.ownerDocument.createElement('div');g.box.className='ui-selection-marquee';root.append(g.box);}
      Object.assign(g.box.style,{left:left+'%',top:top+'%',width:(right-left)+'%',height:(bottom-top)+'%'});
      paint();return;
    }
    if(g.mode==='move'){
      const group=g.group,dx=Math.max(-Math.min(...group.map(e=>e.x)),Math.min(100-Math.max(...group.map(e=>e.x+e.width)),(event.clientX-g.start.x)/g.rect.width*100)),
        dy=Math.max(-Math.min(...group.map(e=>e.y)),Math.min(100-Math.max(...group.map(e=>e.y+e.height)),(event.clientY-g.start.y)/g.rect.height*100));
      for(const old of group)Object.assign(elements().find(e=>e.id===old.id),{x:old.x+dx,y:old.y+dy});
    }else if(g.element)Object.assign(elements().find(e=>e.id===g.id),transformUIElement(g.element,g.mode,g.start,{x:event.clientX,y:event.clientY},g.rect));
    for(const n of nodes()){const e=elements().find(e=>e.id===n.dataset.uiElement);if(e)Object.assign(n.style,{left:e.x+'%',top:e.y+'%',width:e.width+'%',height:e.height+'%'});}
  };
  root.onpointerup=event=>finish(event);
  root.onpointercancel=event=>finish(event,true);
  root.onlostpointercapture=event=>finish(event,true);
  return {cancel:()=>{if(!gesture)return false;finish(null,true);return true;},dispose(){finish(null,true);for(const key of ['onpointerdown','onpointermove','onpointerup','onpointercancel','onlostpointercapture'])root[key]=null;}};
}
