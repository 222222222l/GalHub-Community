import {uiMarkup, uiText} from './ui-text.mjs';
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export function cropPoint(point,display,image){
  return {x:clamp(Math.round((point.x-display.left)/display.width*image.width),0,image.width),y:clamp(Math.round((point.y-display.top)/display.height*image.height),0,image.height)};
}
export function dragCrop(rect,mode,start,point,image){
  const dx=point.x-start.x,dy=point.y-start.y;
  if(mode==='draw'){
    const x=clamp(Math.min(start.x,point.x),0,image.width-1),y=clamp(Math.min(start.y,point.y),0,image.height-1);
    return {x,y,width:clamp(Math.abs(dx),1,image.width-x),height:clamp(Math.abs(dy),1,image.height-y)};
  }
  if(mode==='move')return {...rect,x:clamp(rect.x+dx,0,image.width-rect.width),y:clamp(rect.y+dy,0,image.height-rect.height)};
  let left=rect.x,top=rect.y,right=rect.x+rect.width,bottom=rect.y+rect.height;
  if(mode.includes('w'))left=clamp(left+dx,0,right-1);
  if(mode.includes('e'))right=clamp(right+dx,left+1,image.width);
  if(mode.includes('n'))top=clamp(top+dy,0,bottom-1);
  if(mode.includes('s'))bottom=clamp(bottom+dy,top+1,image.height);
  return {x:left,y:top,width:right-left,height:bottom-top};
}

export function mountImageCrop(root,{url,initialRect=null,onChange=()=>{}}){
  root.innerHTML=uiMarkup('<p class="form-note">在图片上拖出选框；拖动框内移动，拖动边角调整大小。方向键微调，Shift 加速。</p><div class="crop-tools"><button type="button" data-crop-draw>重新框选</button><button type="button" data-crop-all>选择整张图片</button><span data-crop-size role="status">正在加载图片…</span></div><div class="crop-stage"><div class="crop-surface" tabindex="0" role="group" aria-label="拖动选择裁切区域"><img alt="裁切原图" draggable="false"><div class="crop-selection" hidden></div></div></div><div class="crop-preview-row"><span>裁切预览</span><canvas class="crop-preview" hidden></canvas></div>');
  const q=s=>root.querySelector(s),stage=q('.crop-stage'),surface=q('.crop-surface'),img=q('img'),box=q('.crop-selection'),size=q('[data-crop-size]'),preview=q('canvas');
  let image=null,selection=null,gesture=null,disposed=false;
  for(const direction of ['nw','n','ne','e','se','s','sw','w']){const handle=document.createElement('span');handle.className='crop-handle '+direction;handle.dataset.cropHandle=direction;box.append(handle);}
  function render(){
    box.hidden=!selection;preview.hidden=!selection;
    if(selection){const r=selection;Object.assign(box.style,{left:r.x/image.width*100+'%',top:r.y/image.height*100+'%',width:r.width/image.width*100+'%',height:r.height/image.height*100+'%'});size.textContent=r.width+' × '+r.height+' px';surface.setAttribute('aria-label',uiText('裁切选框：')+size.textContent);
      const scale=Math.min(240/r.width,120/r.height,1);preview.width=Math.max(1,Math.round(r.width*scale));preview.height=Math.max(1,Math.round(r.height*scale));preview.getContext('2d').drawImage(img,r.x,r.y,r.width,r.height,0,0,preview.width,preview.height);
    }else if(image)size.textContent=uiText('原图 ')+image.width+' × '+image.height+uiText(' · 拖动开始框选');
    onChange(selection?{...selection}:null);
  }
  function layout(){if(!image||disposed)return;const scale=Math.min(stage.clientWidth/image.width,stage.clientHeight/image.height,1);surface.style.width=image.width*scale+'px';surface.style.height=image.height*scale+'px';}
  const observer=new ResizeObserver(layout);observer.observe(stage);
  img.onload=()=>{if(disposed)return;image={width:img.naturalWidth,height:img.naturalHeight};if(initialRect&&initialRect.x>=0&&initialRect.y>=0&&initialRect.width>0&&initialRect.height>0&&initialRect.x+initialRect.width<=image.width&&initialRect.y+initialRect.height<=image.height)selection={...initialRect};layout();render();};
  img.onerror=()=>{size.textContent=uiText('图片加载失败，请关闭后重试');onChange(null);};img.src=url;
  q('[data-crop-draw]').onclick=()=>{selection=null;render();surface.focus();};
  q('[data-crop-all]').onclick=()=>{if(!image)return;selection={x:0,y:0,...image};render();surface.focus();};
  const point=event=>cropPoint({x:event.clientX,y:event.clientY},surface.getBoundingClientRect(),image);
  surface.onpointerdown=event=>{
    if(!image||event.button!==0||gesture)return;event.preventDefault();surface.focus();
    const handle=event.target.closest('[data-crop-handle]'),mode=handle?handle.dataset.cropHandle:event.target.closest('.crop-selection')?'move':'draw';
    gesture={pointerId:event.pointerId,start:point(event),rect:selection?{...selection}:null,mode};surface.setPointerCapture(event.pointerId);
    if(mode==='draw'){selection=dragCrop(null,'draw',gesture.start,gesture.start,image);render();}
  };
  surface.onpointermove=event=>{if(!gesture||event.pointerId!==gesture.pointerId)return;selection=dragCrop(gesture.rect,gesture.mode,gesture.start,point(event),image);render();};
  surface.onpointerup=event=>{if(gesture&&event.pointerId===gesture.pointerId){gesture=null;surface.releasePointerCapture(event.pointerId);render();}};
  surface.onpointercancel=()=>{if(gesture){selection=gesture.rect;gesture=null;render();}};
  surface.onkeydown=event=>{if(!selection)return;const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(!delta)return;event.preventDefault();event.stopPropagation();const step=event.shiftKey?10:1;selection=dragCrop(selection,'move',{x:0,y:0},{x:delta[0]*step,y:delta[1]*step},image);render();};
  return {rect:()=>selection?{...selection}:null,toPNG:()=>{if(!selection)throw Error(uiText('请先拖动选择裁切区域'));const c=document.createElement('canvas');c.width=selection.width;c.height=selection.height;c.getContext('2d').drawImage(img,selection.x,selection.y,selection.width,selection.height,0,0,c.width,c.height);return c.toDataURL('image/png').split(',')[1];},dispose:()=>{disposed=true;observer.disconnect();surface.onpointerdown=surface.onpointermove=surface.onpointerup=surface.onpointercancel=surface.onkeydown=null;img.onload=img.onerror=null;}};
}
