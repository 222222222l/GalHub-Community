import {inflateSync, deflateSync} from 'node:zlib';
import {assert} from './util.mjs';
// Validate actual pixels, not the filename or a painted checkerboard.
export function decodeRgbaPng(bytes,{allowRgb=false}={}){
  assert(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),'透明立绘必须为 PNG');
  let width,height,channels,ended=false;const chunks=[];
  for(let offset=8;offset+12<=bytes.length;){
    const size=bytes.readUInt32BE(offset),type=bytes.toString('ascii',offset+4,offset+8),data=bytes.subarray(offset+8,offset+8+size);
    assert(offset+size+12<=bytes.length,'PNG 数据截断');
    if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);assert(data[8]===8&&(data[9]===6||allowRgb&&data[9]===2)&&data[12]===0,'需要 8-bit RGBA 非交错 PNG');channels=data[9]===6?4:3;}
    if(type==='IDAT')chunks.push(data);if(type==='IEND'){ended=true;break;}offset+=size+12;
  }
  assert(channels&&width>0&&height>0&&width*height<=16777216,'PNG 尺寸无效');
  assert(ended&&chunks.length,'PNG 数据截断');
  const stride=width*channels,raw=inflateSync(Buffer.concat(chunks),{maxOutputLength:(stride+1)*height});
  assert(raw.length===(stride+1)*height,'PNG 像素数据不完整');
  let previous=Buffer.alloc(stride);const pixels=Buffer.alloc(stride*height);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  for(let y=0;y<height;y++){const filter=raw[y*(stride+1)],row=Buffer.alloc(stride);assert(filter<=4,'未知 PNG filter');
    for(let x=0;x<stride;x++){const a=x>=channels?row[x-channels]:0,b=previous[x],c=x>=channels?previous[x-channels]:0;row[x]=(raw[y*(stride+1)+1+x]+([0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter]))&255;}
    row.copy(pixels,y*stride);previous=row;
  }
  if(channels===3){const rgba=Buffer.alloc(width*height*4,255);for(let i=0;i<width*height;i++)pixels.copy(rgba,i*4,i*3,i*3+3);return{width,height,pixels:rgba};}
  return{width,height,pixels};
}
export function inspectPngAlpha(bytes){const {width,height,pixels}=decodeRgbaPng(bytes);let transparentPixels=0,foregroundPixels=0,softPixels=0;for(let x=3;x<pixels.length;x+=4){const a=pixels[x];if(a===0)transparentPixels++;else if(a===255)foregroundPixels++;else softPixels++;}return{width,height,transparentPixels,foregroundPixels,softPixels};}
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function chunk(type,data){const tag=Buffer.from(type),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);tag.copy(out,4);data.copy(out,8);let c=0xffffffff;for(const n of Buffer.concat([tag,data]))c=crcTable[(c^n)&255]^(c>>>8);out.writeUInt32BE((c^0xffffffff)>>>0,data.length+8);return out;}
export function encodeRgbaPng({width,height,pixels}){assert(Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&width*height<=16777216&&pixels.length===width*height*4,'PNG 像素尺寸无效');const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6;const raw=Buffer.alloc((width*4+1)*height);for(let y=0;y<height;y++)pixels.copy(raw,y*(width*4+1)+1,y*width*4,(y+1)*width*4);return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
export function cropRgba(image,rect){const {x,y,width,height}=rect;assert([x,y,width,height].every(Number.isInteger)&&x>=0&&y>=0&&width>0&&height>0&&x+width<=image.width&&y+height<=image.height,'裁切范围无效');const pixels=Buffer.alloc(width*height*4);for(let r=0;r<height;r++)image.pixels.copy(pixels,r*width*4,((y+r)*image.width+x)*4,((y+r)*image.width+x+width)*4);return{width,height,pixels};}
