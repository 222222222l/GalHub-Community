import {assert,clone} from './util.mjs';

// Match checkpoint identities, not workflow names or the word "turbo" alone.
// Unknown checkpoints retain their explicitly configured graph; no global defaults.
const profiles=[
  {id:'qwen-image21-turbo',label:'Qwen Image 2.1 Turbo',match:/^qwen_image_2\.1_turbo_(?:bf16|int8_convrot)\.safetensors$/i,defaults:{steps:8,cfg:1,sampler_name:'euler',scheduler:'simple'},fixed:{steps:8,cfg:1},source:'https://huggingface.co/Qwen/Qwen-Image-2.1-Turbo',note:'本项目 Turbo 生产档固定 8 步、CFG=1；Euler/simple 为本地 Comfy 工作流配置，不等同于验证 Diffusers 的固定 sigma 序列。'},
  {id:'qwen-image21',label:'Qwen Image 2.1',match:/^qwen_image_2\.1_(?:bf16|int8_convrot)\.safetensors$/i,defaults:{steps:25,cfg:1,sampler_name:'euler',scheduler:'simple'},fixed:{},source:'https://github.com/Comfy-Org/workflow_templates',note:'普通版沿用原工作流采样范围，切换至此模型时恢复其独立默认值。'},
  {id:'krea2-turbo',label:'Krea 2 Turbo',match:/^krea2_turbo_(?:bf16|int8_convrot)\.safetensors$/i,defaults:{steps:8,cfg:1,sampler_name:'euler',scheduler:'simple'},fixed:{},source:'https://github.com/Comfy-Org/workflow_templates',note:'Krea 独立默认值；不套用 Qwen 的固定步数约束。'}
];
function modelFor(graph,node){
  const seen=new Set();let current=node;
  while(current&&!seen.has(current)){seen.add(current);const n=graph[current];if(!n)return null;
    if(n.class_type==='UNETLoader'||n.class_type==='CheckpointLoaderSimple')return {node:current,filename:n.inputs.unet_name||n.inputs.ckpt_name};
    current=Array.isArray(n.inputs.model)?String(n.inputs.model[0]):null;
  }
  return null;
}
export function samplingContracts(workflow){
  return Object.entries(workflow.graph||{}).filter(([,n])=>n.class_type==='KSampler').map(([node,n])=>{
    const model=modelFor(workflow.graph,Array.isArray(n.inputs.model)?String(n.inputs.model[0]):null),filename=model?.filename||'',base=filename.replaceAll('\\','/').split('/').at(-1),p=profiles.find(p=>p.match.test(base));
    return {node,model:filename,profileId:p?.id||null,label:p?.label||'未登记模型',defaults:p?clone(p.defaults):null,fixed:p?clone(p.fixed):{},actual:Object.fromEntries(['steps','cfg','sampler_name','scheduler','denoise'].filter(k=>n.inputs[k]!==undefined).map(k=>[k,n.inputs[k]])),source:p?.source||null,note:p?.note||'使用该工作流显式采样值；未验证模型专用范围，不推断统一步数。'};
  });
}
export function normalizeSampling(workflow,previous=null){
  const old=previous?samplingContracts(previous):[];
  for(const c of samplingContracts(workflow)){
    const before=old.find(x=>x.node===c.node),switched=before&&before.profileId!==c.profileId;
    if(switched&&c.defaults)Object.assign(workflow.graph[c.node].inputs,c.defaults);
    Object.assign(workflow.graph[c.node].inputs,c.fixed);
  }
  return workflow;
}
export function samplingOptions(workflow,controls){
  return controls.filter(c=>c.type==='model'&&['unet_name','ckpt_name'].includes(c.input)).map(c=>({node:c.node,input:c.input,models:Object.fromEntries([...new Set([c.value,...(c.options||[])])].map(name=>{const w=clone(workflow);w.graph[c.node].inputs[c.input]=name;normalizeSampling(w,workflow);return [name,samplingContracts(w)];}))}));
}
export function assertSampling(workflow){
  for(const c of samplingContracts(workflow))for(const [key,value] of Object.entries(c.fixed))assert(c.actual[key]===value,c.label+' 的 '+key+' 必须为 '+value+'；请更新工作流后重新提交任务，不要重试旧采样快照');
}
export function samplingControls(workflow,controls){
  const contracts=samplingContracts(workflow);
  return controls.map(control=>{const c=contracts.find(x=>x.node===control.node);if(!c||!Object.hasOwn(c.fixed,control.input))return control;const value=c.fixed[control.input];return {...control,min:value,max:value,value,label:control.label+'（'+c.label+' 固定 '+value+'）'};});
}
