import {assert,clone,endpoint,fetchJson,hash,connectionKey} from './util.mjs';

// Share only in-flight requests. Every later check reads the installed schema
// again, so changing the remote node/version never leaves a stale capacity.
const pendingSchemas=new Map();
function nodeInfo(url,key){
  const cacheKey=url+'|'+hash(key||'');
  if(!pendingSchemas.has(cacheKey)){
    const pending=fetchJson(url,{headers:key?{Authorization:'Bearer '+key}:{}},15000).finally(()=>pendingSchemas.delete(cacheKey));
    pendingSchemas.set(cacheKey,pending);
  }
  return pendingSchemas.get(cacheKey);
}

// ComfyUI V3 Autogrow serializes its supported socket names in object_info.
// Never infer capacity from the number of sockets connected in a saved graph.
export function referenceCapability(workflow,info) {
  const bindings=workflow.bindings.filter(b=>b.source==='reference');
  if(!bindings.length)return {maxCount:0,mode:'none',source:'workflow',slots:[]};
  for(const b of bindings)assert(info[workflow.graph[b.node].class_type],'ComfyUI 缺少参考图节点：'+workflow.graph[b.node].class_type);
  if(bindings.length===1){
    const binding=bindings[0];
    for(const [encoder,node] of Object.entries(workflow.graph)){
      if(node.class_type!=='TextEncodeQwenImage21')continue;
      assert(info[node.class_type],'ComfyUI 缺少节点：'+node.class_type);
      const fields={...info[node.class_type].input?.required,...info[node.class_type].input?.optional};
      for(const [group,def] of Object.entries(fields)){
        const template=def?.[1]?.template;
        if(!template)continue;
        const definitions={...template.input?.required,...template.input?.optional};
        if(!Object.values(definitions).some(d=>d?.[0]==='IMAGE'))continue;
        const names=template.names || (Number.isInteger(template.max)&&template.max>0&&template.max<=100&&typeof template.prefix==='string'?Array.from({length:template.max},(_,i)=>template.prefix+i):[]);
        assert(Array.isArray(names)&&names.length>0&&names.length<=100&&names.every(n=>typeof n==='string'&&/^[a-zA-Z0-9_-]+$/.test(n)),'参考图节点输入定义无效');
        const slots=names.map(n=>group+'.'+n);
        if(!slots.some(s=>node.inputs[s]?.[0]===binding.node))continue;
        assert(workflow.graph[binding.node].class_type==='LoadImage','动态参考图需要 LoadImage 输入');
        return {maxCount:slots.length,mode:'autogrow',source:'comfyui',nodeType:node.class_type,encoder,binding,slots};
      }
      throw Error('无法读取 Qwen 2.1 节点的参考图数量，请检查 ComfyUI 节点版本');
    }
  }
  // Custom workflows can receive one distinct image per explicit reference binding.
  return {maxCount:bindings.length,mode:'bindings',source:'workflow',bindings,slots:bindings.map(b=>b.node+':'+b.input)};
}

export async function workflowReferences(workflow,config) {
  if(!workflow.bindings.some(b=>b.source==='reference'))return referenceCapability(workflow,{});
  const key=connectionKey(config,'GAL_STUDIO_COMFY_KEY'),base=endpoint(config.baseUrl);
  const types=new Set(workflow.bindings.filter(b=>b.source==='reference').map(b=>workflow.graph[b.node].class_type));
  for(const node of Object.values(workflow.graph))if(node.class_type==='TextEncodeQwenImage21')types.add(node.class_type);
  const definitions=await Promise.all([...types].map(async type=>{
    try{return await nodeInfo(base+'/object_info/'+encodeURIComponent(type),key);}
    catch(error){
      // Compatibility for proxies exposing only the legacy full catalog route.
      if(!/HTTP (404|405)\b/.test(error.message))throw error;
      return nodeInfo(base+'/object_info',key);
    }
  }));
  const info=Object.assign({},...definitions);
  return referenceCapability(workflow,info);
}

export function applyReferences(graph,capability,references) {
  assert(Array.isArray(references)&&references.length>0&&references.length<=capability.maxCount,'参考图数量超过当前节点支持的 '+capability.maxCount+' 张');
  if(capability.mode==='bindings'){
    assert(references.length===capability.bindings.length,'此工作流需要 '+capability.bindings.length+' 张参考图');
    capability.bindings.forEach((b,i)=>{graph[b.node].inputs[b.input]=references[i];});
    return;
  }
  assert(capability.mode==='autogrow','此工作流不接受参考图');
  const {encoder,binding,slots}=capability,base=clone(graph[binding.node]);
  for(const slot of slots)delete graph[encoder].inputs[slot];
  references.forEach((reference,i)=>{
    let key=binding.node;
    if(i){key='gal_reference_'+i;while(Object.hasOwn(graph,key))key+='_';graph[key]=clone(base);}
    graph[key].inputs[binding.input]=reference;
    graph[encoder].inputs[slots[i]]=[key,0];
  });
}
