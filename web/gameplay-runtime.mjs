// Inlined only for games with a gameplay instance. Action receipts are per instance.
export function createGameplayRuntime(instances, definitions, factories={}) {
  const states = new Map();
  const key = m => Object.hasOwn(definitions, m.capabilityId) ? m.capabilityId : m.capabilityId + '@' + m.version;
  const players=new Map(instances.filter(m=>definitions[key(m)].runtime==='package/v1').map(m=>[m.id,factories[key(m)](m.params)]));
  function restore(saved) {
    states.clear();
    for (const m of instances) {
      const previous = saved?.[m.id], spec = definitions[key(m)];
      const valid = previous?.pluginId === m.pluginId && previous.version === m.version && previous.capabilityId === m.capabilityId &&
        Number.isSafeInteger(previous.sequence) && previous.sequence >= 0;
      const player=players.get(m.id);
      if(player){
        const resumed=valid && player.restore(previous.data);
        states.set(m.id,{pluginId:m.pluginId,capabilityId:m.capabilityId,version:m.version,sequence:resumed?previous.sequence:0,
          data:resumed||player.initial(),done:!!resumed && previous.done===true});
        continue;
      }
      const complete=valid && spec.state.every(s=>Number.isSafeInteger(previous.values?.[s.id]));
      const values=Object.fromEntries(spec.state.map(s=>[s.id,complete ? Math.max(0,Math.min(m.params[s.maxParam],previous.values[s.id])) : s.initial]));
      states.set(m.id, {pluginId:m.pluginId, capabilityId:m.capabilityId, version:m.version, sequence:complete ? previous.sequence : 0,
        values, done:complete && previous.done === true});
    }
  }
  restore();
  function at({sessionId, turnId}) {
    return instances.find(m => m.sessionId === sessionId && m.turnId === turnId && !states.get(m.id).done);
  }
  function view(location) {
    const m = at(location);
    if (!m) return null;
    const spec = definitions[key(m)], state = states.get(m.id);
    const player=players.get(m.id);
    if(player)return {id:m.id,name:spec.name,sequence:state.sequence+1,draw:(root,submit)=>player.draw(root,state.data,submit)};
    return {id:m.id,name:spec.name,sequence:state.sequence+1,
      fields:spec.state.map(s=>({name:s.name,value:state.values[s.id],max:m.params[s.maxParam]})),
      actions:spec.actions.filter(a=>!a.when || matches(a.when,m,state))};
  }
  function matches(condition,m,state){
    return state.values[condition.field]>=m.params[condition.gteParam];
  }
  function act(location, instanceId, actionId, sequence) {
    const m = at(location);
    if (!m || m.id !== instanceId) return null;
    const spec=definitions[key(m)], state=states.get(m.id);
    if(!Number.isSafeInteger(sequence) || sequence!==state.sequence+1)return null;
    const player=players.get(m.id);
    if(player){
      const result=player.act(state.data,actionId);
      if(!result)return null;
      const exit=result.outcome && m.exits.find(e=>e.outcome===result.outcome);
      if(result.outcome && !exit)return null;
      state.sequence=sequence;state.data=result.state;state.done=!!exit;
      return exit||{};
    }
    const action=spec.actions.find(a=>a.id===actionId);
    if(!action)return null;
    if(action.when && !matches(action.when,m,state))return null;
    state.sequence = sequence;
    for(const update of action.updates){
      const field=spec.state.find(s=>s.id===update.field);
      state.values[field.id]=Math.max(0,Math.min(m.params[field.maxParam],state.values[field.id]+update.add));
    }
    const outcome=spec.outcomes.find(o=>matches(o.when,m,state));
    state.done=!!outcome;
    return outcome ? m.exits.find(e=>e.outcome===outcome.id) : {};
  }
  return {view, act, restore, save:() => JSON.parse(JSON.stringify(Object.fromEntries(states)))};
}
