(() => {
  let initial;
  try { initial=JSON.parse(window.name || '{}'); } catch { initial={}; }
  window.name='';
  const values=new Map(Object.entries(initial || {}));
  function persist() { parent.postMessage({type:'galhub.save', values:Object.fromEntries(values)}, '*'); }
  Object.defineProperty(window,'localStorage',{value:{
    get length(){return values.size;},
    key(i){return [...values.keys()][i] ?? null;},
    getItem(k){return values.get(String(k)) ?? null;},
    setItem(k,v){values.set(String(k),String(v));persist();},
    removeItem(k){values.delete(String(k));persist();},
    clear(){values.clear();persist();}
  }});
})();
