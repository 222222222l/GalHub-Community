import {assert,text} from './util.mjs';
import {DEFAULT_UI_TEMPLATES,UI_GENERATION_MODES,UI_SCREENS,UI_COMPONENTS,expandUIPrompt,uiPromptValues} from '../web/ui-prompts.mjs';
import {encodeRgbaPng} from './png-alpha.mjs';
import {uiTemplatesForWorkflow} from '../web/ui-workflow-prompts.mjs';
export function validateUITemplates(input){
 assert(input&&typeof input==='object'&&!Array.isArray(input),'UI 模板无效');
 assert(Object.keys(input).every(k=>Object.hasOwn(DEFAULT_UI_TEMPLATES,k)),'UI 模板类型无效');
 return Object.fromEntries(Object.keys(DEFAULT_UI_TEMPLATES).map(k=>[k,text(input[k]??DEFAULT_UI_TEMPLATES[k],'UI 提示词模板',6000)]));
}
export function prepareUIGeneration(project,input,workflow){
 assert(Object.hasOwn(UI_GENERATION_MODES,input.mode),'UI 生成范围无效');assert(Object.hasOwn(UI_SCREENS,input.screen),'UI 目标界面无效');
 if(input.mode==='component')assert(Object.hasOwn(UI_COMPONENTS,input.component),'UI 组件无效');
 const templates=validateUITemplates({...uiTemplatesForWorkflow(workflow===undefined?{requiresAlpha:true}:workflow),...project.uiPromptTemplates,...input.templates}),template=templates[input.mode];
 const brief=text(input.brief||'','UI 设计要求',1600,true),width=input.width??1024,height=input.height??1024;
 for(const value of [width,height])assert(Number.isInteger(value)&&value>=256&&value<=2048&&value%32===0,'UI 输出尺寸须为 256–2048 之间的 32 的倍数');
 const screens=input.mode==='unified'?['title','ingame']:[input.screen];
 return screens.map(screen=>({mode:input.mode,screen,component:input.mode==='component'?input.component:null,template,brief,width,height,prompt:text(expandUIPrompt(template,uiPromptValues(project,{screen,component:input.component,width,height,brief})),'展开后的 UI 提示词',12000)}));
}
// Neutral conditioning canvas, not generated art. No sprite positions are imposed.
export function uiGenerationGuide(width,height){const pixels=Buffer.alloc(width*height*4,240);for(let i=3;i<pixels.length;i+=4)pixels[i]=255;return encodeRgbaPng({width,height,pixels});}
