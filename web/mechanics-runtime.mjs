// Shared deterministic player rules. Kept self-contained for offline HTML exports.
export function createMechanicsRuntime(config = {}, saved, gameplay) {
  const stats=config.stats||[], changes=config.changes||[], triggers=config.triggers||[];
  let state;
  const clamp=(key,value)=>{const s=stats.find(s=>s.key===key);return s?Math.max(s.min,Math.min(s.max,value)):value;};
  function restore(snapshot){
    gameplay?.restore(snapshot?.modules);
    state={values:Object.fromEntries(stats.map(s=>[s.key,clamp(s.key,Number.isFinite(snapshot?.values?.[s.key])?snapshot.values[s.key]:s.initial)])),applied:[...new Set((snapshot?.applied||[]).filter(x=>typeof x==='string'))],fired:[...new Set((snapshot?.fired||[]).filter(x=>typeof x==='string'))],ending:typeof snapshot?.ending==='string'?snapshot.ending:null};
  }
  restore(saved);
  const save=()=>JSON.parse(JSON.stringify({...state,...(gameplay?{modules:gameplay.save()}:{})}));
  function step(event){
    if(config.enabled===false||!stats.length||state.ending)return null;
    const token=[event.sessionId,event.turnId,event.event,event.choiceId||''].join('/');
    if(state.applied.includes(token))return null;
    state.applied.push(token);
    for(const rule of changes){
      if(rule.enabled===false||rule.event!==event.event||rule.sessionId!==event.sessionId||rule.turnId!==event.turnId||(rule.event==='choice'&&rule.choiceId!==event.choiceId))continue;
      for(const update of rule.updates)state.values[update.key]=clamp(update.key,update.operation==='set'?update.value:state.values[update.key]+update.value);
    }
    for(const rule of triggers){
      if(rule.enabled===false||state.fired.includes(rule.id))continue;
      if(rule.sessionId&&rule.sessionId!==event.sessionId)continue;
      const tests=rule.conditions.map(c=>{const v=state.values[c.key];return c.operator==='gte'?v>=c.value:c.operator==='gt'?v>c.value:c.operator==='lte'?v<=c.value:c.operator==='lt'?v<c.value:c.operator==='eq'?v===c.value:v!==c.value;});
      if(!(rule.match==='any'?tests.some(Boolean):tests.every(Boolean)))continue;
      state.fired.push(rule.id);
      if(rule.ending)state.ending=rule.ending;
      return {ruleId:rule.id,...(rule.ending?{ending:rule.ending}:{target:rule.target})};
    }
    return null;
  }
  function act(location, instance, action, sequence){
    if(state.ending || config.enabled===false)return null;
    const result=gameplay?.act(location,instance,action,sequence);
    if(result?.ending)state.ending=result.ending;
    return result;
  }
  return {act,step,save,restore,reset:()=>restore(),values:()=>({...state.values}),ending:()=>state.ending};
}
