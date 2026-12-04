export function imageViewScale(image,viewport,zoom=0){
  return zoom>0?Math.max(.05,Math.min(8,zoom)):Math.max(.01,Math.min((viewport.width-24)/image.width,(viewport.height-24)/image.height,1));
}
export function imageZoom(zoom,direction){return Math.max(.05,Math.min(8,zoom*Math.pow(1.25,direction)));}
export function zoomScroll({point,before,after,oldScale,newScale,scroll}){
  return {left:scroll.left+after.left+(point.x-before.left)/oldScale*newScale-point.x,top:scroll.top+after.top+(point.y-before.top)/oldScale*newScale-point.y};
}
