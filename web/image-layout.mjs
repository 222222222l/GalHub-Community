import {uiText} from './ui-text.mjs';
// Editor-only planning data. Coordinates are percentages, not renderer control tokens.
export const emptyImageLayout = () => ({version:1,width:1536,height:864,prompt:'',editing:false,regions:[]});
export const LAYOUT_PROMPT_LIMIT=48000;
export function visibleLayoutRegion(r){const x=Math.max(0,r.x),y=Math.max(0,r.y);return {...r,x,y,width:Math.max(0,Math.min(100,r.x+r.width)-x),height:Math.max(0,Math.min(100,r.y+r.height)-y)};}
export function transformLayoutRegion(r,mode,start,point){
  const bound=(n,a,b)=>Math.round(Math.max(a,Math.min(b,n))*100)/100,dx=point.x-start.x,dy=point.y-start.y;
  return mode==='resize'?{...r,width:bound(r.width+dx,Math.max(.1,.1-r.x),400),height:bound(r.height+dy,Math.max(.1,.1-r.y),400)}:{...r,x:bound(r.x+dx,.1-r.width,99.9),y:bound(r.y+dy,.1-r.height,99.9)};
}
export function scaleLayoutRegion(r,factor){const width=Math.min(400,Math.max(.1,r.width*factor)),height=Math.min(400,Math.max(.1,r.height*factor));return {...r,width,height,x:Math.max(.1-width,Math.min(99.9,r.x+(r.width-width)/2)),y:Math.max(.1-height,Math.min(99.9,r.y))};}
export function containRegion(r,width,height){
  const scale=Math.min(width/r.imageWidth,height/r.imageHeight),w=r.imageWidth*scale,h=r.imageHeight*scale;
  return {x:((width-w)/2+r.x/100*w)/width*100,y:((height-h)/2+r.y/100*h)/height*100,width:r.width*w/width,height:r.height*h/height};
}
export function validateImageLayout(value) {
  const fail = message => { throw Error(uiText('图片布局：')+message); };
  if (!value || typeof value!=='object' || Array.isArray(value)) fail('需要对象');
  const str=(v,max)=>{if(typeof v!=='string'||v.length>max)fail('文字无效或过长');return v.trim();};
  const num=(v,min,max)=>{if(!Number.isFinite(v)||v<min||v>max)fail('坐标或尺寸超出范围');return v;};
  const width=num(value.width,256,2048),height=num(value.height,256,2048);
  if(width%32||height%32)fail('宽高必须为 32 的倍数');
  if(typeof value.editing!=='boolean')fail('编辑模式无效');
  if(!Array.isArray(value.regions)||value.regions.length>20)fail('最多 20 个区域');
  const seen=new Set();
  const regions=value.regions.map(r=>{
    if(!r||!/^[-\w]{1,80}$/.test(r.id)||seen.has(r.id))fail('区域 ID 无效或重复');seen.add(r.id);
    const out={id:r.id,label:str(r.label,120),prompt:str(r.prompt,1200),characterId:str(r.characterId||'',100),x:num(r.x,-399.9,99.9),y:num(r.y,-399.9,99.9),width:num(r.width,.1,400),height:num(r.height,.1,400)};
    if(visibleLayoutRegion(out).width<.099||visibleLayoutRegion(out).height<.099)fail('区域必须有一部分留在画布内');
    if(r.referenceIndex!==undefined)out.referenceIndex=num(r.referenceIndex,1,100);
    if(out.referenceIndex&&!Number.isInteger(out.referenceIndex))fail('参考图编号必须为整数');
    if(r.source){const s=r.source;out.source={x:num(s.x,0,100),y:num(s.y,0,100),width:num(s.width,.1,100),height:num(s.height,.1,100),imageWidth:num(s.imageWidth,1,32768),imageHeight:num(s.imageHeight,1,32768),url:str(s.url,1000)};if(s.x+s.width>100.001||s.y+s.height>100.001)fail('源区域超出图片');if(!/^\/assets\/[\w.-]+$/.test(s.url))fail('源图片必须来自项目素材');}
    return out;
  });
  const prompt=str(value.prompt,3500);if(prompt.length+regions.reduce((sum,r)=>sum+r.label.length+r.prompt.length,0)>6500)fail('整体与区域描述合计最多 6500 字，请精简后再转换');
  return {version:1,width,height,prompt,editing:value.editing,regions};
}
export function drawRegion(a,b){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)};}
export function geminiBoxesToRegions(items){
  if(!Array.isArray(items)||items.length>20)throw Error(uiText('模型区域列表无效'));
  return items.map((r,i)=>{
    if(!Array.isArray(r.box_2d)||r.box_2d.length!==4||!r.box_2d.every(v=>Number.isFinite(v)&&v>=0&&v<=1000))throw Error(uiText('模型 bbox 无效'));
    const [top,left,bottom,right]=r.box_2d;
    if(bottom<=top||right<=left)throw Error(uiText('模型 bbox 方向无效'));
    return {id:'detected-'+i,label:String(r.label||'区域 '+(i+1)).slice(0,120),prompt:String(r.description||r.label||'').slice(0,1200),characterId:'',x:left/10,y:top/10,width:(right-left)/10,height:(bottom-top)/10};
  });
}
export function layoutSpatialPrompt(layout,referenceCount=0){
  const l=validateImageLayout(layout),pct=v=>Number(v.toFixed(2))+'%',chinese=referenceCount>0&&/[\u4e00-\u9fff]/.test(l.prompt);
  const scene=l.regions.map((original,i)=>{
    const r=visibleLayoutRegion(original),cropped=['x','y','width','height'].some(k=>Math.abs(r[k]-original[k])>.001),crop=cropped?(chinese?' 主体延伸到画布外，只显示导图内可见的裁切部分；保持放大与截断构图，不要缩小人物以露出完整身体或双脚。':' The subject extends beyond the canvas: show only the visible crop from the guide, preserving its enlarged framing. Do not shrink the subject to reveal its full body or feet.') : '';
    const horizontal=r.x+r.width/2<33?'left':r.x+r.width/2>67?'right':'center';
    if(chinese){const ref=r.referenceIndex?(referenceCount>1?`，身份参考 <image${r.referenceIndex}>`:'，身份参考输入图像'):'';return `区域 ${i+1}（${r.label}）${ref}：${r.prompt||r.label}。主体位于画面${horizontal==='left'?'左侧':horizontal==='right'?'右侧':'中部'}，从左上角计量，横向占据画面宽度的 ${pct(r.x)} 至 ${pct(r.x+r.width)}，纵向占据画面高度的 ${pct(r.y)} 至 ${pct(r.y+r.height)}。`+crop;}
    const reference=r.referenceIndex?(referenceCount>1?` from <image${r.referenceIndex}>`:' from the reference image'):'';
    return `Region ${i+1} (${r.label})${reference}: ${r.prompt||r.label}. Its subject occupies the ${horizontal} part, extending from ${pct(r.x)} to ${pct(r.x+r.width)} of the image width and from ${pct(r.y)} to ${pct(r.y+r.height)} of the image height, measured from the top-left corner.`+crop;
  }).join(' ');
  const moves=l.editing?l.regions.filter(r=>r.source).map(r=>{const s=r.source;return chinese?` 将原封面中横向 ${pct(s.x)} 至 ${pct(s.x+s.width)}、纵向 ${pct(s.y)} 至 ${pct(s.y+s.height)} 的「${r.label}」移动至上述目标区域，保持同一主体且不复制人物，补全腾空区域的背景。`:` Move the same subject (${r.label}) from the original cover region x ${pct(s.x)} to ${pct(s.x+s.width)}, y ${pct(s.y)} to ${pct(s.y+s.height)} to its target region above. Do not duplicate it; reconstruct the vacated background.`;}).join(''):'';
  return scene+moves+(chinese?' 区域名称与边框仅用于布局说明，不作为最终画面的文字或边框。保持各主体的身份、数量、相对大小与位置。':' The region names and bounding outlines are planning annotations, not visible lettering or frames in the finished image. Preserve each subject identity, count, relative size and placement.');
}
