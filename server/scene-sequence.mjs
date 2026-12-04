import {assert, clone} from './util.mjs';

// Original implementation: compile compact author intent into the existing events.
// Presets are resolved at write time; changing a preset cannot alter an old export.
export const SEQUENCE_PRESETS = Object.freeze({
  dialogue: Object.freeze({label:'日常对话',transition:'dissolve',duration:.35}),
  closeup: Object.freeze({label:'单人近景',transition:'dissolve',duration:.45,scale:1.15}),
  cg: Object.freeze({label:'独占 CG',transition:'dissolve',duration:.6}),
  cut: Object.freeze({label:'直接切换',transition:null})
});
const string=(description,maxLength=240)=>({type:'string',description,maxLength});
const object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const array=(items,maxItems)=>({type:'array',items,maxItems});
const cast=array(object({characterId:string('已有角色 ID',60),variantId:string('已有差分 ID；空串恢复基底',80),position:{type:'string',enum:['auto','left','center','right']}},['characterId']),6);
const staging={chapter:string('章名：同章复用；完整收束后换章，通常每章少于10镜',100),location:string('地点'),cast,background:string('当前项目背景/CG filename；空串清空'),bgm:string('当前项目音乐 filename；空串停止'),bgmVolume:{type:'number',minimum:0,maximum:1},preset:{type:'string',enum:Object.keys(SEQUENCE_PRESETS)}};
export const sequenceFields={
  operation:{type:'string',enum:['preview','append']},
  sessionId:string('世界线 ID',100),
  defaults:object(staging),
  shots:{...array(object({...staging,chapterEnd:{type:'boolean',description:'局部叙事单元已完整收束，下一镜另起一章'},title:string('镜头标题',120),lines:array(object({speaker:string('角色 ID 或 narrator',60),text:string('对白',3000)},['speaker','text']),500),choices:array(string('选择文字'),6),ending:string('结局',300),entryChoice:string('上一镜头选项 ID 或原文'),sfx:string('本镜头音效 filename；不继承'),transition:{type:'string',enum:['auto','none','dissolve','black']}},['lines']),50),minItems:1}
};
function keys(value,allowed,name){assert(value&&typeof value==='object'&&!Array.isArray(value),name+'必须是对象');for(const key of Object.keys(value))assert(allowed.includes(key),name+'不支持字段：'+key);}
export function validateSequenceInput(input){
  keys(input,['projectId','revision',...Object.keys(sequenceFields)],'镜头序列');
  assert(Number.isInteger(input.revision),'镜头序列需要项目修订号');
  assert(['preview','append'].includes(input.operation),'镜头序列操作无效');
  assert(Array.isArray(input.shots)&&input.shots.length>0&&input.shots.length<=50,'每次需要 1–50 个镜头');
  const checkStage=value=>{if(value.cast!==undefined)assert(Array.isArray(value.cast)&&value.cast.length<=6,'出场名单最多包含 6 位角色');for(const key of ['location','background','bgm','sfx'])if(value[key]!==undefined)assert(typeof value[key]==='string'&&value[key].length<=240,key+'无效');if(value.preset!==undefined)assert(Object.hasOwn(SEQUENCE_PRESETS,value.preset),'演出预设不存在');if(value.bgmVolume!==undefined)assert(Number.isFinite(value.bgmVolume)&&value.bgmVolume>=0&&value.bgmVolume<=1,'音乐音量无效');};
  keys(input.defaults||{},Object.keys(staging),'公共配置');checkStage(input.defaults||{});
  let count=0;
  for(const shot of input.shots){keys(shot,Object.keys(sequenceFields.shots.items.properties),'镜头');checkStage(shot);assert(Array.isArray(shot.lines),'镜头缺少对白');count+=shot.lines.length;if(shot.transition!==undefined)assert(['auto','none','dissolve','black'].includes(shot.transition),'转场无效');}
  assert(count<=2000&&JSON.stringify(input).length<=100000,'单次序列最多 2000 句、100000 字符');
}
export function initialSequenceDefaults(input, previous){
  const defaults=clone(input.defaults||{});
  const location=defaults.location||previous?.scene.location||'未指定地点';
  const inherited=previous?.scene.location===location?clone(previous.scene.cast||[]):[];
  return {location,preset:'dialogue',...defaults,autoCast:defaults.cast===undefined,cast:defaults.cast??inherited};
}
export function sequenceSettings(current,shot){
  const next={...current,...Object.fromEntries(Object.keys(staging).filter(k=>shot[k]!==undefined).map(k=>[k,clone(shot[k])]))};
  if(shot.cast!==undefined)next.autoCast=false;
  if(next.autoCast){
    next.cast=next.location===current.location?clone(current.cast):[];
    for(const {speaker} of shot.lines)if(!['narrator','player'].includes(speaker)&&!next.cast.some(c=>c.characterId===speaker))next.cast.push({characterId:speaker});
  }
  return next;
}
export function sequenceEffects(settings,shot,changed,index){
  const preset=SEQUENCE_PRESETS[settings.preset],transition=shot.transition||'auto';
  const type=transition==='auto'?(changed?preset.transition:null):transition==='none'?null:transition;
  return type?[{id:'sequence-transition-'+index,name:type==='black'?'黑场转场':'场景淡入',kind:'transition',type,enabled:true,duration:type==='black'?.7:preset.duration||.35,delay:0,amount:10,repeat:1,easing:'ease-in-out',direction:'left'}]:[];
}
