import {uiText} from './ui-text.mjs';
// Original editor model. Runtime contracts referenced from WebGAL 4.6.6 animations.ts.
export const ANIMATION_TRACKS=[['position.x','横向位置'],['position.y','纵向位置'],['scale.x','横向缩放'],['scale.y','纵向缩放'],['alpha','透明度'],['rotation','旋转（弧度）'],['blur','模糊'],['brightness','亮度']];
export const ANIMATION_EASES=['linear','easeIn','easeOut','easeInOut','circIn','circOut','circInOut','backIn','backOut','backInOut','bounceIn','bounceOut','bounceInOut','anticipate'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export const trackValue=(frame,path)=>path.split('.').reduce((v,k)=>v?.[k],frame);
export function setTrack(frame,path,value){
 const [key,axis]=path.split('.');if(axis){frame[key]={...frame[key]};if(value===undefined)delete frame[key][axis];else frame[key][axis]=value;if(!Object.keys(frame[key]).length)delete frame[key];}else if(value===undefined)delete frame[key];else frame[key]=value;
}
export function animationOverrides(args=[]){return Object.fromEntries(args.filter(a=>['relative','inherit'].includes(a.key)).map(a=>[a.key,a.value===true||a.value==='true']));}
export function absoluteAlpha(raw,overrides={}){
 if(!Array.isArray(raw)&&raw?.version===1)return true;
 const v2=!Array.isArray(raw)||typeof overrides.relative==='boolean'||typeof overrides.inherit==='boolean';
 return !v2||!(overrides.relative??raw.relative??true)||raw.relativeCalc?.alpha==='absolute';
}
export function animationIssues(raw,overrides={}){
 const issues=[],add=(severity,message)=>issues.push({severity,message});
 const array=Array.isArray(raw),v1=array||raw?.version===1,frames=array?raw:raw?.keyframes;
 if(!array&&!object(raw)){add('error','动画需要关键帧数组或 version/keyframes 对象');return issues;}
 if(!array&&raw.version!==undefined&&![1,2].includes(raw.version))add('error','动画 version 仅支持 1 或 2');
 if(!Array.isArray(frames)||!frames.length||frames.length>2000){add('error','动画关键帧数量须为 1–2000');return issues;}
 if(!array){for(const key of ['relative','inherit'])if(raw[key]!==undefined&&typeof raw[key]!=='boolean')add('error',key+' 必须为布尔值');
  if(raw.relativeCalc!==undefined&&(!object(raw.relativeCalc)||Object.values(raw.relativeCalc).some(v=>!['add','multiply','multiplyWithZeroFallback','absolute'].includes(v))))add('error','relativeCalc 含无效计算方式');}
 let total=0;
 for(const [i,f] of frames.entries()){
  const at='第 '+(i+1)+' 帧：';if(!object(f)){add('error',at+'需要对象');continue;}
  const t=f[v1?'duration':'time'];if(typeof t!=='number'||!Number.isFinite(t)||t<0||t>86400000)add('error',at+'时间须为 0–86400000 毫秒');else total=v1?total+t:Math.max(total,t);
  for(const key of ['position','scale'])if(f[key]!==undefined&&!object(f[key]))add('error',at+key+' 需要 x/y 对象');
  for(const [path] of ANIMATION_TRACKS){const value=trackValue(f,path);if(value!==undefined&&(typeof value!=='number'||!Number.isFinite(value)))add('error',at+path+' 须为有限数值');}
  if(absoluteAlpha(raw,overrides)&&typeof f.alpha==='number'&&(f.alpha<0||f.alpha>1))add('error',at+'绝对透明度须在 0–1 之间');
  if(f.ease!==undefined&&(typeof f.ease!=='string'||!ANIMATION_EASES.includes(f.ease)))add('warning',at+'未知缓动原样保留：'+String(f.ease));
 }
 if(total>86400000)add('error','动画总时长不能超过 24 小时');return issues;
}
export function readAnimation(raw,overrides={}){
 const errors=animationIssues(raw,overrides).filter(d=>d.severity==='error');if(errors.length)throw Error(errors.map(d=>d.message).join('；'));
 const original=structuredClone(raw),v1=Array.isArray(raw)||raw.version===1;let time=0;
 const frames=(Array.isArray(original)?original:original.keyframes).map(f=>{const frame={...f};time=v1?time+f.duration:f.time;delete frame.duration;return {...frame,time};}).sort((a,b)=>a.time-b.time);
 return {original,v1,frames,overrides};
}
export function writeAnimation(model){
 const sorted=model.frames.map(f=>structuredClone(f)).sort((a,b)=>a.time-b.time);let previous=0;
 const frames=sorted.map(f=>{if(!model.v1)return f;const time=f.time;delete f.time;f.duration=time-previous;previous=time;return f;});
 const raw=Array.isArray(model.original)?frames:{...structuredClone(model.original),keyframes:frames};
 const errors=animationIssues(raw,model.overrides).filter(d=>d.severity==='error');if(errors.length)throw Error(errors.map(d=>d.message).join('；'));return raw;
}
export function patchAnimationCommand(command,raw){
 if(command.command!=='setTempAnimation'||command.multiline)throw Error(uiText('请选择单行 setTempAnimation 命令'));
 const colon=command.raw.indexOf(':'),tail=command.raw.slice(colon+1),semi=tail.search(/(?<!\\);/),arg=tail.indexOf(' -');
 const end=Math.min(...[semi,arg,tail.length].filter(n=>n>=0)),segment=tail.slice(0,end),leading=segment.match(/^\s*/)[0],trailing=segment.match(/\s*$/)[0];
 return command.raw.slice(0,colon+1)+leading+JSON.stringify(raw).replaceAll(';','\\;')+trailing+tail.slice(end);
}
export const DEFAULT_ANIMATION=[{duration:0,alpha:0},{duration:1000,alpha:1,ease:'easeInOut'}];

// Moving a marker is one source-document edit, even when it crosses other frames.
export function moveAnimationFrame(model,index,time){
 if(!model.frames[index]||!Number.isFinite(time))throw Error(uiText('关键帧或时间无效'));
 const next=structuredClone(model),frame=next.frames[index];
 frame.time=Math.max(0,Math.min(86400000,Math.round(time)));next.frames.sort((a,b)=>a.time-b.time);
 return {model:next,index:next.frames.indexOf(frame)};
}
export function timelineTime(x,left,width,duration,snap=10){
 if(![x,left,width,duration,snap].every(Number.isFinite)||width<=0||duration<0||snap<=0)throw Error(uiText('时间标尺参数无效'));
 return Math.max(0,Math.min(duration,Math.round((x-left)/width*duration/snap)*snap));
}
