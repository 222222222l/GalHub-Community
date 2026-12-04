import {assert} from './util.mjs';
import {decodeRgbaPng,cropRgba,encodeRgbaPng,inspectPngAlpha} from './png-alpha.mjs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export const PORTRAIT_CROP_PROCESSOR='native-rgba-crop-v1';

export function portraitSourceSize(b){
  if(b.length>=24&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return {width:b.readUInt32BE(16),height:b.readUInt32BE(20)};
  if(b[0]===255&&b[1]===216){
    for(let p=2;p+4<=b.length;){
      assert(b[p]===255,'JPEG 标记无效');while(b[p]===255)p++;const tag=b[p++];
      if(tag===217||tag===218)break;if(tag===1||tag>=208&&tag<=215)continue;
      const length=b.readUInt16BE(p);assert(length>=2&&p+length<=b.length,'JPEG 数据截断');
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(tag)){assert(length>=8,'JPEG 尺寸缺失');return {width:b.readUInt16BE(p+5),height:b.readUInt16BE(p+3)};}p+=length;
    }
  }
  throw new Error('原图裁切目前支持 PNG/JPEG，请先导入该格式的高清设定图');
}
export function validatePortraitCrop(rect,size){
  assert(size&&[size.width,size.height].every(v=>Number.isInteger(v)&&v>0&&v<=16384),'原图尺寸无效');
  assert(rect&&['x','y','width','height'].every(k=>Number.isInteger(rect[k])),'裁切区域需要整数像素');
  const {x,y,width,height}=rect;
  assert(x>=0&&y>=0&&width>=16&&height>=16&&x+width<=size.width&&y+height<=size.height,'裁切范围超出原图');
  assert(width*height<=16777216,'裁片超过 1600 万像素，请缩小裁切范围');
  return {x,y,width,height};
}
// A durable local-operation receipt, never a ComfyUI API graph.
export function portraitCropWorkflow(rect){
  return {id:'native-portrait-crop',name:'引擎原生 RGBA 像素裁切',kind:'portrait',processor:PORTRAIT_CROP_PROCESSOR,rect:{...rect},graph:{},bindings:[]};
}
async function decodeJpeg(bytes,signal){
  assert(process.platform==='win32','此平台请先将 JPEG 转为 PNG；原生 PNG 裁切无需外部依赖');
  return new Promise((resolve,reject)=>{
    const child=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-File',fileURLToPath(new URL('./jpeg-to-png.ps1',import.meta.url))],{windowsHide:true,stdio:['pipe','pipe','pipe'],signal}),chunks=[];let size=0,error='';
    child.stdout.on('data',chunk=>{size+=chunk.length;if(size>80*1024*1024){child.kill();return reject(Error('JPEG 解码结果过大'));}chunks.push(chunk);});
    child.stderr.on('data',chunk=>error=(error+chunk.toString()).slice(-1000));child.on('error',reject);child.on('close',code=>code===0?resolve(Buffer.concat(chunks)):reject(Error('本地 JPEG 解码失败：'+error)));
    child.stdin.on('error',()=>{});child.stdin.end(bytes);
  });
}
export const cropHost = Object.freeze({assert, decodeJpeg, portraitSourceSize, validatePortraitCrop, decodeRgbaPng, cropRgba, encodeRgbaPng, inspectPngAlpha});
