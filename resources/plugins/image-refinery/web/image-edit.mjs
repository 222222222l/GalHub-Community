const clone=image=>({width:image.width,height:image.height,pixels:new Uint8ClampedArray(image.pixels)});
export function cropImage(image,rect){
  const {x,y,width,height}=rect;
  if(![x,y,width,height].every(Number.isInteger)||x<0||y<0||width<1||height<1||x+width>image.width||y+height>image.height)throw Error('请选择图片内的裁剪区域');
  const pixels=new Uint8ClampedArray(width*height*4);
  for(let row=0;row<height;row++)pixels.set(image.pixels.subarray(((y+row)*image.width+x)*4,((y+row)*image.width+x+width)*4),row*width*4);
  return {width,height,pixels};
}
export function wandSelection(image,x,y,tolerance=24,contiguous=true){
  x=Math.floor(x);y=Math.floor(y);const {width,height,pixels}=image,mask=new Uint8Array(width*height);
  if(x<0||y<0||x>=width||y>=height)return mask;
  const seed=y*width+x,offset=seed*4,limit=Math.max(0,Math.min(255,tolerance));
  const matches=i=>{const at=i*4;return Math.abs(pixels[at]-pixels[offset])<=limit&&Math.abs(pixels[at+1]-pixels[offset+1])<=limit&&Math.abs(pixels[at+2]-pixels[offset+2])<=limit&&Math.abs(pixels[at+3]-pixels[offset+3])<=limit;};
  if(!contiguous){for(let i=0;i<mask.length;i++)if(matches(i))mask[i]=1;return mask;}
  const queue=new Uint32Array(mask.length);let read=0,write=1;queue[0]=seed;mask[seed]=1;
  while(read<write){const i=queue[read++],px=i%width;for(const n of [px?i-1:-1,px+1<width?i+1:-1,i>=width?i-width:-1,i+width<mask.length?i+width:-1])if(n>=0&&!mask[n]&&matches(n)){mask[n]=1;queue[write++]=n;}}
  return mask;
}
export function lassoSelection(width,height,points){
  const mask=new Uint8Array(width*height);if(points.length<3)return mask;
  const minY=Math.max(0,Math.floor(Math.min(...points.map(p=>p.y)))),maxY=Math.min(height-1,Math.ceil(Math.max(...points.map(p=>p.y))));
  // Scanline intersections avoid a per-pixel polygon walk on large portraits.
  for(let y=minY;y<=maxY;y++){
    const scan=y+.5,xs=[];
    for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[j],b=points[i];if((a.y>scan)!==(b.y>scan))xs.push(a.x+(scan-a.y)*(b.x-a.x)/(b.y-a.y));}
    xs.sort((a,b)=>a-b);
    for(let i=0;i+1<xs.length;i+=2)for(let x=Math.max(0,Math.ceil(xs[i]-.5));x<Math.min(width,Math.ceil(xs[i+1]-.5));x++)mask[y*width+x]=1;
  }
  return mask;
}
export function eraseSelection(image,mask,keep=false){
  if(mask.length!==image.width*image.height)throw Error('选区尺寸已变化');
  const result=clone(image);for(let i=0;i<mask.length;i++)if(keep?!mask[i]:mask[i])result.pixels[i*4+3]=0;return result;
}
export function imageHistory(image,{maxBytes=96*1024*1024,maxSteps=24}={}){
  let current=clone(image),undo=[],redo=[];
  const trim=()=>{while(undo.length>maxSteps||undo.length>1&&undo.reduce((n,i)=>n+i.pixels.byteLength,0)>maxBytes)undo.shift();};
  return {get value(){return current;},get canUndo(){return !!undo.length;},get canRedo(){return !!redo.length;},
    commit(next){if(next.width===current.width&&next.height===current.height&&next.pixels.every((v,i)=>v===current.pixels[i]))return false;undo.push(current);current=clone(next);redo=[];trim();return true;},
    undo(){if(!undo.length)return;redo.push(current);current=undo.pop();},redo(){if(!redo.length)return;undo.push(current);current=redo.pop();trim();}};
}
