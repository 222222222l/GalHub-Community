import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assert} from './util.mjs';
const script=fileURLToPath(new URL('./export-image.py',import.meta.url));
function run(command,args,input,signal){return new Promise((resolve,reject)=>{
  const child=spawn(command,[script,...args],{windowsHide:true,stdio:['pipe','pipe','pipe'],signal}),chunks=[];let size=0,error='';
  const timer=setTimeout(()=>child.kill(),60000);timer.unref();
  child.stdout.on('data',b=>{size+=b.length;if(size>160*1024*1024)child.kill();else chunks.push(b);});child.stderr.on('data',b=>{error=(error+b.toString()).slice(-3000);});
  child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('close',code=>{clearTimeout(timer);code===0?resolve(Buffer.concat(chunks)):reject(Error(error.includes('Animated image')?'动态图像不能按静态图压缩':'本地图像编码器执行失败，请检查 Python/Pillow 或改选原画质'));});
  child.stdin.on('error',()=>{});child.stdin.end(input);
});}
let capability;
export async function exportImageCapabilities(){
  capability??=(async()=>{for(const command of [...new Set([process.env.GAL_STUDIO_IMAGE_PYTHON,process.env.COMFY_PYTHON,'python','python3'].filter(Boolean))])try{if(JSON.parse((await run(command,['--probe'])).toString()).webp)return {webp:true,command};}catch{}return {webp:false};})();return capability;
}
export async function compressExportImage(bytes,options,{signal,keepDimensions=false}={}){
  const capability=await exportImageCapabilities();assert(capability.webp,'WebP 压缩需要本地 Python/Pillow（可设置 GAL_STUDIO_IMAGE_PYTHON）；也可选择原画质导出');
  const result=await run(capability.command,[String(keepDimensions?0:options.maxEdge),String(options.quality)],bytes,signal),line=result.indexOf(10);
  assert(line>0,'图像编码器回执无效');const metadata=JSON.parse(result.subarray(0,line).toString()),output=result.subarray(line+1);
  assert(output.toString('ascii',0,4)==='RIFF'&&output.toString('ascii',8,12)==='WEBP','图像编码结果无效');
  if(output.length>=bytes.length&&metadata.width===metadata.originalWidth&&metadata.height===metadata.originalHeight)return {bytes,mime:null,...metadata,compressed:false};
  return {bytes:output,mime:'image/webp',...metadata,compressed:true};
}
