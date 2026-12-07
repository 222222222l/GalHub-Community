import {uiText} from './ui-text.mjs';
export function splitRatio(value,available,minFirst=240,minSecond=280){
  const floor=Math.min(.45,minFirst/Math.max(1,available)),ceiling=1-Math.min(.45,minSecond/Math.max(1,available));
  return Math.max(Math.max(.2,floor),Math.min(Math.min(.8,ceiling),Number.isFinite(value)?value:.46));
}

// Temporary pane grouping must restore exact DOM slots, including adjacent nodes.
export function moveWorkspaceElements(target,elements){
  const homes=elements.map(element=>{const parent=element.parentNode,anchor=document.createComment('workspace-pane-home');parent.insertBefore(anchor,element);return {element,parent,anchor};});
  target.append(...elements);
  return ()=>{for(const {element,parent,anchor}of homes){if(anchor.parentNode)anchor.parentNode.replaceChild(element,anchor);else if(element.parentNode===target)parent.append(element);}};
}

export function createWorkspaceSplitter({workspace,first,second,read=()=>null,write=()=>{}}){
  const saved=read()||{},ratios={horizontal:Number.isFinite(saved.horizontal)?saved.horizontal:.46,vertical:Number.isFinite(saved.vertical)?saved.vertical:.5};
  const divider=document.createElement('div');divider.id='workspace-divider';divider.tabIndex=0;
  divider.setAttribute('role','separator');divider.setAttribute('aria-label',uiText('调整全文编排与游戏画面占比'));divider.setAttribute('aria-controls',first.id+' '+second.id);
  divider.title=uiText('拖动调整两栏占比；方向键微调；双击恢复默认');workspace.insertBefore(divider,second);
  let axis='horizontal',gesture=null,enabled=true;
  const vertical=()=>axis==='vertical';
  function size(){const rail=workspace.querySelector('.rail'),rect=workspace.getBoundingClientRect(),railRect=rail.getBoundingClientRect(),a=vertical()?first.getBoundingClientRect():null,b=vertical()?second.getBoundingClientRect():null;return {rect,start:vertical()?a.top:railRect.right,available:Math.max(1,vertical()?a.height+b.height:rect.width-railRect.width-10)};}
  function refresh(){
    axis=getComputedStyle(workspace).getPropertyValue('--split-axis').trim()==='vertical'?'vertical':'horizontal';
    const {available}=size(),ratio=splitRatio(ratios[axis],available,vertical()?180:240,vertical()?180:280);
    workspace.style.setProperty('--script-fr',ratio+'fr');workspace.style.setProperty('--visual-fr',(1-ratio)+'fr');
    divider.setAttribute('aria-orientation',vertical()?'horizontal':'vertical');divider.setAttribute('aria-valuenow',String(Math.round(ratio*100)));
    divider.setAttribute('aria-valuemin',String(Math.round(splitRatio(0,available,vertical()?180:240,vertical()?180:280)*100)));
    divider.setAttribute('aria-valuemax',String(Math.round(splitRatio(1,available,vertical()?180:240,vertical()?180:280)*100)));
    divider.setAttribute('aria-valuetext','全文编排 '+Math.round(ratio*100)+'%，游戏画面 '+Math.round((1-ratio)*100)+'%');
  }
  function commit(){write({...ratios});}
  function finish(e){if(!gesture||e.pointerId!==gesture.id)return;const g=gesture;gesture=null;if(e.type!=='pointerup')ratios[g.axis]=g.before;
    if(divider.hasPointerCapture(e.pointerId))divider.releasePointerCapture(e.pointerId);document.body.classList.remove('workspace-resizing');refresh();if(e.type==='pointerup')commit();
  }
  divider.addEventListener('pointerdown',e=>{if(!enabled||e.button!==0)return;e.preventDefault();refresh();gesture={id:e.pointerId,axis,before:ratios[axis]};divider.setPointerCapture(e.pointerId);document.body.classList.add('workspace-resizing');});
  divider.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;e.preventDefault();const {start,available}=size();ratios[axis]=splitRatio(((vertical()?e.clientY:e.clientX)-start-5)/available,available,vertical()?180:240,vertical()?180:280);refresh();});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])divider.addEventListener(name,finish);
  divider.addEventListener('dblclick',()=>{ratios[axis]=vertical()?.5:.46;refresh();commit();});
  divider.addEventListener('keydown',e=>{
    if(!enabled)return;const keys=vertical()?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
    if(![...keys,'Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();
    const current=Number(divider.getAttribute('aria-valuenow'))/100,delta=e.shiftKey?.1:.02;
    const next=e.key==='Home'?0:e.key==='End'?1:current+(e.key===keys[0]?-delta:delta),{available}=size();
    ratios[axis]=splitRatio(next,available,vertical()?180:240,vertical()?180:280);refresh();commit();
  });
  const observer=new ResizeObserver(()=>{if(enabled)refresh();});observer.observe(workspace);refresh();
  return {refresh,setEnabled(value){enabled=value;divider.hidden=!value;if(value)refresh();},dispose(){observer.disconnect();divider.remove();document.body.classList.remove('workspace-resizing');}};
}

// Split the flexible space between the graph and the script, leaving their tools visible.
export function createGraphSplitter({workspace,first,second,read=()=>null,write=()=>{},id='graph-text-divider',className='graph-split-enabled',firstVar='--graph-fr',secondVar='--document-fr',firstLabel='节点画布',secondLabel='正文',defaultRatio=.48,minFirst=160,minSecond=100}){
  let ratio=Number.isFinite(read()?.ratio)?read().ratio:defaultRatio,gesture=null;
  const divider=document.createElement('div');divider.id=id;divider.tabIndex=0;
  divider.setAttribute('role','separator');divider.setAttribute('aria-orientation','horizontal');divider.setAttribute('aria-label',uiText('调整')+firstLabel+uiText('与')+secondLabel+uiText('占比'));divider.setAttribute('aria-controls',first.id+' '+second.id);
  divider.title=uiText('拖动调整')+firstLabel+uiText('与')+secondLabel+uiText('高度；上下方向键微调；双击恢复默认');first.after(divider);
  function available(){return first.getBoundingClientRect().height+second.getBoundingClientRect().height;}
  function refresh(){
    divider.hidden=first.hidden;workspace.classList.toggle(className,!first.hidden);if(first.hidden||workspace.hidden)return;
    const actual=splitRatio(ratio,available(),minFirst,minSecond);
    workspace.style.setProperty(firstVar,actual+'fr');workspace.style.setProperty(secondVar,(1-actual)+'fr');
    divider.setAttribute('aria-valuenow',String(Math.round(actual*100)));divider.setAttribute('aria-valuemin',String(Math.round(splitRatio(0,available(),minFirst,minSecond)*100)));divider.setAttribute('aria-valuemax',String(Math.round(splitRatio(1,available(),minFirst,minSecond)*100)));
    divider.setAttribute('aria-valuetext',firstLabel+' '+Math.round(actual*100)+'%，'+secondLabel+' '+Math.round((1-actual)*100)+'%');
  }
  function commit(){write({ratio});}
  function finish(e){if(!gesture||gesture.id!==e.pointerId)return;const before=gesture.before;gesture=null;if(e.type!=='pointerup')ratio=before;if(divider.hasPointerCapture(e.pointerId))divider.releasePointerCapture(e.pointerId);document.body.classList.remove('workspace-resizing');refresh();if(e.type==='pointerup')commit();}
  divider.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();gesture={id:e.pointerId,before:ratio,y:e.clientY,height:first.getBoundingClientRect().height,total:available()};divider.setPointerCapture(e.pointerId);document.body.classList.add('workspace-resizing');});
  divider.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;e.preventDefault();ratio=splitRatio((gesture.height+e.clientY-gesture.y)/Math.max(1,gesture.total),gesture.total,minFirst,minSecond);refresh();});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])divider.addEventListener(name,finish);
  divider.addEventListener('dblclick',()=>{ratio=defaultRatio;refresh();commit();});
  divider.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();const current=Number(divider.getAttribute('aria-valuenow'))/100;ratio=splitRatio(e.key==='Home'?0:e.key==='End'?1:current+(e.key==='ArrowUp'?-1:1)*(e.shiftKey?.1:.02),available(),minFirst,minSecond);refresh();commit();});
  const observer=new ResizeObserver(refresh);for(const element of [workspace,first,second])observer.observe(element);refresh();
  return {refresh,dispose(){observer.disconnect();divider.remove();document.body.classList.remove('workspace-resizing');}};
}
