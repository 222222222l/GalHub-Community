import {assert, clone, endpoint, fetchJson, connectionKey} from './util.mjs';

export const MAX_LORAS = 5;
const nodeId = index => index ? 'studio_lora_' + (index + 1) : 'studio_lora';

// Accept old single-slot files and receipts. Only materialization inserts nodes;
// disabled slots never require a node or model on the remote server.
export function validateLora(workflow, value = workflow.lora) {
  assert(value && typeof value === 'object' && !Array.isArray(value), 'LoRA 配置无效');
  const {source} = value, slots = value.slots ?? [{enabled:value.enabled,name:value.name,strength:value.strength}];
  assert(Array.isArray(slots) && slots.length <= MAX_LORAS, '最多添加 5 个 LoRA');
  const validated = slots.map(slot => {
  assert(slot && typeof slot === 'object' && !Array.isArray(slot) && Object.keys(slot).every(k=>['enabled','name','strength'].includes(k)), 'LoRA 参数无效');
  const {enabled,name,strength} = slot;
  assert(typeof enabled === 'boolean', 'LoRA 开关必须是布尔值');
  assert(typeof name === 'string' && name.length <= 500 && !/[\x00-\x1f]/.test(name), 'LoRA 名称无效');
  assert(!enabled || name.trim().length > 0, '启用 LoRA 时请选择模型');
  assert(typeof strength === 'number' && Number.isFinite(strength) && strength >= -2 && strength <= 2, 'LoRA 强度应在 -2 到 2 之间');
  return {enabled,name,strength};
  });
  assert(['background','cg','portrait','ui','video'].includes(workflow.kind), '此工作流不支持 LoRA');
  assert(Array.isArray(source) && source.length === 2 && typeof source[0] === 'string' && source[1] === 0 && ['UNETLoader','CheckpointLoaderSimple'].includes(workflow.graph[source[0]]?.class_type), 'LoRA 挂载点必须是扩散模型输出');
  assert(!Array.from({length:MAX_LORAS},(_,i)=>nodeId(i)).some(key=>Object.hasOwn(workflow.graph,key)), '工作流已有同名 LoRA 节点，不能自动挂载');
  assert(Object.values(workflow.graph).some(n => Object.values(n.inputs).some(v => Array.isArray(v) && v[0] === source[0] && v[1] === source[1])), 'LoRA 挂载点没有连接后续节点');
  return {enabled:validated.some(s=>s.enabled),name:validated[0]?.name||'',strength:validated[0]?.strength??1,source:clone(source),slots:validated};
}

export function updateWorkflowLora(workflow, value) {
  assert(workflow.lora, '此工作流尚未声明 LoRA 挂载点');
  assert(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => (Object.hasOwn(value,'slots')?['slots']:['enabled','name','strength']).includes(k)), 'LoRA 参数无效');
  return {...workflow, lora:validateLora(workflow, {...value, source:workflow.lora.source})};
}

export function applyWorkflowLora(workflow, graph) {
  if (!workflow.lora) return graph;
  const lora = validateLora(workflow);
  if (!lora.enabled) return graph;
  const enabled = lora.slots.filter(s=>s.enabled), last = nodeId(enabled.length-1);
  for (const node of Object.values(graph)) for (const [input, value] of Object.entries(node.inputs)) {
    if (Array.isArray(value) && value[0] === lora.source[0] && value[1] === lora.source[1]) node.inputs[input] = [last, 0];
  }
  for(const [i,slot] of enabled.entries())graph[nodeId(i)] = {class_type:'LoraLoaderModelOnly', inputs:{model:i?[nodeId(i-1),0]:clone(lora.source), lora_name:slot.name, strength_model:slot.strength}};
  return graph;
}

export function loraConfiguration(workflow, info) {
  if (!workflow.lora) return null;
  const value = validateLora(workflow), node = info.LoraLoaderModelOnly;
  const options = node?.input?.required?.lora_name?.[0] || [];
  const issues = value.enabled && !node ? ['ComfyUI 缺少 LoraLoaderModelOnly 节点'] : value.slots.flatMap((slot,i)=>slot.enabled&&!options.includes(slot.name)?['LoRA '+(i+1)+' 未找到：'+slot.name]:[]);
  return {...value, maxCount:MAX_LORAS, options, available:!!node, issues};
}

export async function checkWorkflowLora(workflow, config) {
  if (!workflow.lora || !validateLora(workflow).enabled) return;
  const key = connectionKey(config, 'GAL_STUDIO_COMFY_KEY');
  const info = await fetchJson(endpoint(config.baseUrl) + '/object_info/LoraLoaderModelOnly', {headers:key ? {Authorization:'Bearer '+key} : {}}, 15000);
  const check = loraConfiguration(workflow, info);
  assert(!check.issues.length, check.issues.join('；'));
}
