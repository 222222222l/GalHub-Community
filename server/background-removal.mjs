// Independent local segmentation: no diffusion sampler and no language model.
import {nativePortraitAlpha} from './portrait-background.mjs';
export const BEN2_WORKFLOW_ID='builtin-ben2-portrait';
export const RMBG2_WORKFLOW_ID='builtin-rmbg2-portrait';
export const RMBG_WORKFLOW_ID=RMBG2_WORKFLOW_ID;
export const LEGACY_RMBG_WORKFLOW_ID='builtin-rmbg-portrait';
export function portraitMattingInfo(workflow={}){
 const nodes=Object.values(workflow.graph||{}),easy=nodes.find(n=>n.class_type==='easy imageRemBg'),bria=nodes.some(n=>n.class_type.startsWith('BRIA_RMBG_'));
 const model=easy?.inputs.rem_mode||(bria?'RMBG-1.4':workflow.portraitMatting?.model);
 return model?{model,refineForeground:easy?.inputs.refine_foreground??workflow.portraitMatting?.refineForeground??false}:null;
}
export function legacyAutomaticMatting(workflow){
 return Object.entries(workflow.graph||{}).some(([key,node])=>(workflow.id===LEGACY_RMBG_WORKFLOW_ID||key.startsWith('galhub_rmbg_'))&&(node.class_type.startsWith('BRIA_RMBG_')||node.class_type==='easy imageRemBg'&&node.inputs.rem_mode==='RMBG-1.4'));
}
export function ben2MatteNode(source){return {class_type:'easy imageRemBg',inputs:{images:source,rem_mode:'BEN2',image_output:'Hide',save_prefix:'GalStudio/BEN2',torchscript_jit:false,add_background:'none',refine_foreground:true}};}
export function rmbg2MatteNode(source){return {class_type:'easy imageRemBg',inputs:{images:source,rem_mode:'RMBG-2.0',image_output:'Hide',save_prefix:'GalStudio/RMBG2',torchscript_jit:false,add_background:'none',refine_foreground:false}};}
export function withPortraitMatting(workflow){
 const w=structuredClone(workflow),saves=Object.entries(w.graph).filter(([,n])=>n.class_type==='SaveImage');
 if(saves.length!==1)throw Error('自动立绘抠图需要一个 SaveImage 输出；请整理工作流或显式关闭自动抠图后独立处理');
 const [output,node]=saves[0],prefix='galhub_rmbg_';
 if(Object.keys(w.graph).some(k=>k.startsWith(prefix)))throw Error('工作流包含保留的抠图节点 ID');
 const source=structuredClone(node.inputs.images);
 w.graph[prefix+'original']={class_type:'SaveImage',inputs:{images:source,filename_prefix:'GalStudio/PortraitOriginal'}};
 w.graph[prefix+'cutout']=rmbg2MatteNode(source);node.inputs.images=[prefix+'cutout',0];
 w.generationAlpha=nativePortraitAlpha(workflow);w.requiresAlpha=true;w.portraitMatting={outputNode:output,sourceNode:prefix+'original',model:'RMBG-2.0',refineForeground:false};return w;
}
export const BEN2_WORKFLOW={
 id:BEN2_WORKFLOW_ID,name:'BEN2 · 立绘独立抠图（备用）',kind:'portrait',supportedKinds:['portrait'],builtin:true,templateVersion:3,backgroundRemoval:true,requiresAlpha:true,
 source:{url:'https://github.com/yolain/ComfyUI-Easy-Use/blob/b0b47ca1372117fce575d9e744655344ebff6bef/py/nodes/image.py',commit:'b0b47ca1372117fce575d9e744655344ebff6bef'},
 note:'BEN2 备用抠图，仅在明确选择时使用；立绘默认首选 RMBG 2.0。透明背景、前景边缘优化、保留原尺寸，不重新绘制角色。',
 graph:{'1':{class_type:'LoadImage',inputs:{image:''}},'3':ben2MatteNode(['1',0]),'4':{class_type:'SaveImage',inputs:{images:['3',0],filename_prefix:'GalStudio/BEN2'}}},
 bindings:[{node:'1',input:'image',source:'reference'}],controls:[]
};
export const RMBG_WORKFLOW={...structuredClone(BEN2_WORKFLOW),id:RMBG2_WORKFLOW_ID,name:'RMBG 2.0 · 立绘独立抠图（首选）',templateVersion:1,
 note:'首选 Easy-Use RMBG-2.0，生成透明 Alpha、保留原尺寸和原图，不重绘。缺少模型时报告错误，不自动改用 BEN2 或旧版模型。裁切另由引擎原生 RGBA 工具完成。',
 graph:{'1':{class_type:'LoadImage',inputs:{image:''}},'3':rmbg2MatteNode(['1',0]),'4':{class_type:'SaveImage',inputs:{images:['3',0],filename_prefix:'GalStudio/RMBG2'}}}};
