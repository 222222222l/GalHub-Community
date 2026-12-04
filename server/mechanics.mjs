import {assert,text} from './util.mjs';
import {projectContent} from '../web/project-content.mjs';
const str={type:'string',maxLength:100},num={type:'number'},bool={type:'boolean'};
const obj=(properties,required)=>({type:'object',properties,required,additionalProperties:false});
const arr=(items,maxItems)=>({type:'array',items,maxItems});
const en=(...values)=>({type:'string',enum:values});
const target=obj({sessionId:str,turnId:str},['sessionId','turnId']);
export const mechanicsSchema=obj({
  enabled:bool,
  modules:arr(obj({id:str,pluginId:str,version:str,capabilityId:str,sessionId:str,turnId:str,
    params:{type:'object',additionalProperties:{anyOf:[num,str,arr({type:'object',maxProperties:24,additionalProperties:{anyOf:[num,str]}},32)]}},exits:arr(obj({outcome:str,target,ending:str},['outcome']),12)
  },['id','pluginId','version','capabilityId','sessionId','turnId','params','exits']),100),
  stats:arr(obj({key:str,name:str,min:num,max:num,initial:num,visible:bool},['key','name','min','max','initial']),30),
  changes:arr(obj({id:str,name:str,enabled:bool,event:en('enter','choice'),sessionId:str,turnId:str,choiceId:str,updates:arr(obj({key:str,operation:en('add','set'),value:num},['key','operation','value']),30)},['id','event','sessionId','turnId','updates']),300),
  triggers:arr(obj({id:str,name:str,enabled:bool,sessionId:str,match:en('all','any'),conditions:arr(obj({key:str,operator:en('gte','gt','lte','lt','eq','ne'),value:num},['key','operator','value']),30),target,ending:{type:'string',maxLength:300}},['id','match','conditions']),100)
},['stats','changes','triggers']);
const list=(v,n,max)=>{assert(Array.isArray(v)&&v.length<=max,n+'数量无效');return v;};
const number=(v,n)=>{assert(Number.isFinite(v)&&Math.abs(v)<=1e12,n+'必须是有限数值（绝对值不超过 1e12）');return v;};
const key=(v,n)=>{assert(typeof v==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,59}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v),n+'需以英文字母开头，仅含字母、数字、下划线或短横线');return v;};
export function validateMechanics(input,project){
  assert(input&&typeof input==='object'&&!Array.isArray(input),'玩法配置必须是对象');
  assert(input.enabled===undefined||typeof input.enabled==='boolean','玩法开关无效');
  const stats=list(input.stats||[],'数值系统',30).map(s=>{const result={key:key(s.key,'数值键'),name:text(s.name,'数值名称',80),min:number(s.min,'最小值'),max:number(s.max,'最大值'),initial:number(s.initial,'初始值'),visible:s.visible!==false};assert(result.min<=result.initial&&result.initial<=result.max,'初始值必须在最小值和最大值之间');return result;});
  const names=new Set(stats.map(s=>s.key));assert(names.size===stats.length,'数值键不能重复');
  const unique=(items,n)=>{const seen=new Set();for(const r of items){assert(!seen.has(r.id),n+' ID 重复');seen.add(r.id);}return items;};
  const location=r=>{
    const sessionId=text(r.sessionId,'世界线 ID',100),turnId=text(r.turnId,'镜头 ID',100);
    if(project){const session=project.sessions.find(s=>s.id===sessionId&&!s.archivedAt);assert(session,'玩法规则引用的世界线不存在');assert(session.frames?.some(f=>f.id===turnId),'玩法规则引用的镜头不存在');}
    return {sessionId,turnId};
  };
  const enabled=r=>{assert(r.enabled===undefined||typeof r.enabled==='boolean','规则开关无效');return r.enabled!==false;};
  const changes=unique(list(input.changes||[],'变化规则',300).map(r=>{
    assert(['enter','choice'].includes(r.event),'变化时机无效');
    const result={id:key(r.id,'规则 ID'),name:text(r.name||r.id,'规则名',100),enabled:enabled(r),event:r.event,...location(r)};
    if(r.event==='choice'){result.choiceId=text(r.choiceId,'选项 ID',20);if(project)assert(project.sessions.find(s=>s.id===result.sessionId)?.frames.find(f=>f.id===result.turnId)?.scene.choices.some(c=>c.id===result.choiceId),'变化规则引用的选项不存在');}
    result.updates=list(r.updates,'数值更新',30).map(u=>{assert(names.has(u.key),'变化规则引用的数值不存在');assert(['add','set'].includes(u.operation),'变化操作无效');return {key:u.key,operation:u.operation,value:number(u.value,'变化值')};});
    assert(result.updates.length,'变化规则至少更新一个数值');return result;
  }),'变化规则');
  const triggers=unique(list(input.triggers||[],'条件路线',100).map(r=>{
    assert(['all','any'].includes(r.match),'条件组合无效');
    const result={id:key(r.id,'条件路线 ID'),name:text(r.name||r.id,'条件路线名',100),enabled:enabled(r),match:r.match};
    if(r.sessionId){result.sessionId=text(r.sessionId,'生效世界线',100);if(project)assert(project.sessions.some(s=>s.id===r.sessionId&&!s.archivedAt),'生效世界线不存在');}
    result.conditions=list(r.conditions,'条件',30).map(c=>{assert(names.has(c.key),'条件引用的数值不存在');assert(['gte','gt','lte','lt','eq','ne'].includes(c.operator),'比较条件无效');return {key:c.key,operator:c.operator,value:number(c.value,'阈值')};});
    assert(result.conditions.length,'至少需要一个数值条件');assert(Boolean(r.ending)!==Boolean(r.target),'条件路线须指定一个目标世界线镜头或结局');
    if(r.ending)result.ending=text(r.ending,'结局名称',300);else result.target=location(r.target);
    return result;
  }),'条件路线');
  const modules=unique(list(input.modules ?? [],'镜头玩法实例',100).map(m=>{
    assert(m && /^[a-z0-9-]{1,80}$/.test(m.pluginId) && typeof m.pluginId==='string' &&
      typeof m.capabilityId==='string' && /^[a-z][a-z0-9.-]{1,79}$/.test(m.capabilityId) &&
      typeof m.version==='string' && /^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(m.version),'玩法插件 ID 或版本无效');
    assert(m.params && typeof m.params==='object' && !Array.isArray(m.params) && Object.keys(m.params).length<=24,'玩法实例参数无效');
    const scalar = v => typeof v === 'string' ? text(v,'参数值',100) : number(v,'参数值');
    const params = Object.fromEntries(Object.entries(m.params).map(([k,v]) => {
      if (!Array.isArray(v)) return [key(k,'参数'), scalar(v)];
      const rows = list(v,'参数行',32).map(row => {
        assert(row && typeof row === 'object' && !Array.isArray(row) && Object.keys(row).length <= 24, '参数行无效');
        return Object.fromEntries(Object.entries(row).map(([field,value]) => [key(field,'列'),scalar(value)]));
      });
      return [key(k,'参数'),rows];
    }));
    const exits=list(m.exits,'结果出口',12).map(e=>{
      assert(e && Boolean(e.ending)!==Boolean(e.target),'每个结果需要一个目标镜头或结局');
      return {outcome:key(e.outcome,'结果 ID'),...(e.ending?{ending:text(e.ending,'结局名称',100)}:{target:location(e.target)})};
    });
    assert(exits.length && new Set(exits.map(e=>e.outcome)).size===exits.length,'结果出口为空或重复');
    return {id:key(m.id,'实例 ID'),pluginId:m.pluginId,version:m.version,capabilityId:m.capabilityId,...location(m),params,exits};
  }),'实例');
  assert(new Set(modules.map(m=>JSON.stringify([m.sessionId,m.turnId]))).size===modules.length,'每个镜头只能绑定一个玩法实例');
  if(project)assert(projectContent(project).kind!=='source','数值玩法适用于原生镜头工程；源文件工程请使用其原生变量命令');
  return {enabled:input.enabled!==false,stats,changes,triggers,...(modules.length?{modules}:{})};
}
