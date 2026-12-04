// Interface pinned to jtydhr88/ComfyUI-See-through 98d754bf04f668647919ab750eccb0e0640faa81.
import {assert} from './util.mjs';
export const SEETHROUGH_NODES=['LoadImage','SeeThrough_LoadLayerDiffModel','SeeThrough_LoadDepthModel','SeeThrough_GenerateLayers','SeeThrough_GenerateDepth','SeeThrough_PostProcess','GalgameSaveLayeredPSD'];
export function seeThroughWorkflow({reference,seed=42,resolution=1024,steps=30,layerModel='layerdifforg/seethroughv0.0.2_layerdiff3d',depthModel='layerdifforg/seethroughv0.0.1_marigold',groupOffload=false,autoDownload=false}){
  assert(Number.isInteger(seed)&&seed>=0&&seed<=4294967295,'随机种子须为 0–4294967295');
  assert(Number.isInteger(resolution)&&resolution>=512&&resolution<=2048&&resolution%64===0,'分辨率须为 512–2048 的 64 倍数');
  assert(Number.isInteger(steps)&&steps>=1&&steps<=100,'推理步数须为 1–100');
  for(const name of [layerModel,depthModel])assert(typeof name==='string'&&name.length>0&&name.length<=250,'模型名称无效');
  assert(typeof groupOffload==='boolean'&&typeof autoDownload==='boolean','模型加载选项无效');
  const node=(class_type,inputs)=>({class_type,inputs});
  return {id:'seethrough-v1',name:'See-through 动态立绘拆层',kind:'portrait',bindings:[],graph:{
    '1':node('LoadImage',{image:reference}),
    '2':node('SeeThrough_LoadLayerDiffModel',{model:layerModel,quant_mode:layerModel.endsWith('_nf4')?'nf4':'none',cache_tag_embeds:true,group_offload:groupOffload,auto_download:autoDownload}),
    '3':node('SeeThrough_LoadDepthModel',{model:depthModel,quant_mode:depthModel.endsWith('_nf4')?'nf4':'none',cache_tag_embeds:true,group_offload:groupOffload,auto_download:autoDownload}),
    '4':node('SeeThrough_GenerateLayers',{image:['1',0],layerdiff_model:['2',0],seed,resolution,num_inference_steps:steps}),
    '5':node('SeeThrough_GenerateDepth',{layers:['4',0],depth_model:['3',0],seed,resolution_depth:resolution}),
    '6':node('SeeThrough_PostProcess',{layers_depth:['5',0],tblr_split:true,use_lama:true}),
    '7':node('GalgameSaveLayeredPSD',{parts:['6',0],filename_prefix:'galgame'})
  }};
}
