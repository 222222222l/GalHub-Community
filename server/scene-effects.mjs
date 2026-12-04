import {assert,text,safeId} from './util.mjs';
import {EFFECT_TYPES} from '../web/scene-effects.mjs';
export function validateSceneEffects(value){
  assert(Array.isArray(value)&&value.length<=16,'每个镜头最多 16 个效果');const ids=new Set();
  const result=value.map(e=>{
    assert(e&&typeof e==='object'&&!Array.isArray(e),'效果参数无效');safeId(e.id);assert(!ids.has(e.id),'效果 ID 重复');ids.add(e.id);
    const spec=Object.hasOwn(EFFECT_TYPES,e.type)?EFFECT_TYPES[e.type]:null;assert(spec&&e.kind===spec.kind,'效果类型无效');
    assert(typeof e.enabled==='boolean','效果开关必须为布尔值');
    for(const [key,min,max] of [['duration',.1,10],['delay',0,30],['amount',0,100],['repeat',1,10]])assert(Number.isFinite(e[key])&&e[key]>=min&&e[key]<=max,'效果参数超出范围：'+key);
    assert(Number.isInteger(e.repeat),'重复次数必须是整数');
    assert(['linear','ease-in','ease-out','ease-in-out'].includes(e.easing),'缓动类型无效');assert(['left','right','up','down'].includes(e.direction),'方向无效');
    assert(e.repeat===1||['shake','bounce','pulse'].includes(e.type),'该效果不支持重复');
    if(e.kind==='actor')safeId(e.actorId);
    return {id:e.id,name:text(e.name,'效果名称',80),kind:e.kind,type:e.type,enabled:e.enabled,duration:e.duration,delay:e.delay,amount:e.amount,repeat:e.repeat,easing:e.easing,direction:e.direction,...(e.kind==='actor'?{actorId:e.actorId}:{})};
  });
  assert(result.filter(e=>e.kind==='transition'&&e.enabled).length<=1,'一个镜头只能启用一个转场');return result;
}
