import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assert, text, hash, MIME } from './util.mjs';
import { RIG_RANGES } from './live2d-schema.mjs';
export const PSD_LIMIT=128*1024*1024;
export function validatePsd(bytes){
  assert(bytes.length>=40&&bytes.length<=PSD_LIMIT,'PSD 大小须在 40 字节至 128 MiB 之间');
  assert(bytes.toString('ascii',0,4)==='8BPS'&&bytes.readUInt16BE(4)===1,'请选择 PSD 文件（不支持 PSB）');
  const height=bytes.readUInt32BE(14),width=bytes.readUInt32BE(18);
  assert(width>=2&&height>=2&&Math.max(width,height)<=16384&&width*height<=24000000,'PSD 画布超出限制');
  assert(bytes.readUInt16BE(22)===8&&bytes.readUInt16BE(24)===3,'PSD 必须为 RGB / 8bit');
  let pos=26;for(let i=0;i<3;i++){assert(pos+4<=bytes.length,'PSD 结构不完整');const n=bytes.readUInt32BE(pos);pos+=4+n;assert(pos<=bytes.length,'PSD 数据截断');}
  assert(pos+2<=bytes.length,'PSD 缺少合成图数据');
  let a=2166136261,c=5381;for(const b of bytes){a=Math.imul(a^b,16777619);c=Math.imul(c,33)^b;}
  return {width,height,fingerprint:bytes.length.toString(16)+'-'+(a>>>0).toString(16)+'-'+(c>>>0).toString(16)};
}
export async function persistPsd(store,bytes,source='upload'){
  const info=validatePsd(bytes),digest=hash(bytes),filename=digest+'.psd';
  await writeFile(join(store.root,'assets',filename),bytes);
  return {filename,hash:digest,mime:MIME['.psd'],bytes:bytes.length,url:'/assets/'+filename,source,...info};
}
export function validateRig(value,source){
  assert(value&&value.format==='anime25d-settings'&&[1,2].includes(value.version),'调整配置格式无效');
  assert(value.modelId===source.fingerprint,'调整配置不属于此 PSD');
  const params={},auto={},anchors={};
  assert(value.params&&typeof value.params==='object'&&!Array.isArray(value.params),'模型参数无效');
  for(const [k,v] of Object.entries(value.params)){const range=RIG_RANGES[k];assert(range&&Number.isFinite(v)&&v>=range[0]&&v<=range[1],'模型参数超出范围：'+k);params[k]=v;}
  for(const k of ['idle','blink','rand','talk','mouse','phys'])if(value.auto?.[k]!==undefined){assert(typeof value.auto[k]==='boolean','自动动作参数无效');auto[k]=value.auto[k];}
  assert(Array.isArray(value.layers)&&value.layers.length<=512,'图层列表无效');const ids=new Set();
  const layers=value.layers.map(l=>{const id=text(l.id,'图层标识',300);assert(!ids.has(id),'图层重复');ids.add(id);assert(typeof l.visible==='boolean'&&Number.isFinite(l.opacity)&&l.opacity>=0&&l.opacity<=1&&Number.isFinite(l.depth)&&l.depth>=0&&l.depth<=3,'图层参数无效');return {id,visible:l.visible,opacity:l.opacity,depth:l.depth};});
  const axes={face:['dx','dy'],eyeL:['dx','dy'],eyeR:['dx','dy'],eyeLClose:['dy'],eyeRClose:['dy'],mouth:['dx','dy'],neck:['dx','dy'],chest:['dx','dy']};
  for(const [k,v] of Object.entries(value.anchors||{})){assert(axes[k]&&v&&typeof v==='object','锚点无效');anchors[k]={};for(const [axis,n] of Object.entries(v)){assert(axes[k].includes(axis)&&Number.isFinite(n)&&Math.abs(n)<=Math.max(source.width,source.height),'锚点坐标无效');anchors[k][axis]=n;}}
  assert(['checker','green','dark'].includes(value.background),'预览背景无效');assert(value.preset===null||['neutral','smile','usume','surprise','jito','winkL','winkR'].includes(value.preset),'表情预设无效');
  return {format:'anime25d-settings',version:2,app:'Anime2.5DRig 2.0.0',modelId:source.fingerprint,modelName:text(value.modelName||'model.psd','模型文件名',240),params,auto,layers,anchors,background:value.background,preset:value.preset};
}
export function validateLive2DModels(project){
  const models=project.live2dModels||[];assert(Array.isArray(models)&&models.length<=100,'动态立绘数量超出限制');const ids=new Set();
  for(const m of models){assert(typeof m.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(m.id)&&!ids.has(m.id),'动态立绘 ID 无效');ids.add(m.id);text(m.name,'模型名',120);assert(m.runtime==='anime25d','模型运行时无效');const a=m.sourceAsset;assert(a&&/^[a-f0-9]{64}\.psd$/.test(a.filename)&&a.mime===MIME['.psd']&&typeof a.fingerprint==='string'&&/^[a-f0-9]+-[a-f0-9]+-[a-f0-9]+$/.test(a.fingerprint)&&Number.isInteger(a.width)&&Number.isInteger(a.height)&&a.width>=2&&a.height>=2&&a.width*a.height<=24000000,'模型资源无效');if(m.characterId)assert(project.characters.some(c=>c.id===m.characterId),'模型角色不存在');if(m.staticAsset)assert(/^[a-f0-9]{64}\.(png|jpe?g|webp)$/.test(m.staticAsset.filename)&&/^image\/(png|jpeg|webp)$/.test(m.staticAsset.mime),'关联静态立绘无效');if(m.rig)m.rig=validateRig(m.rig,a);}
}
