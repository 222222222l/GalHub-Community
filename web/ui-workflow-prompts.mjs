import {DEFAULT_UI_TEMPLATES} from './ui-prompts.mjs';
export function uiTemplatesForWorkflow(workflow){
 if(workflow?.requiresAlpha)return DEFAULT_UI_TEMPLATES;
 const background='使用均匀纯白背景，背景没有棋盘格、彩色块、渐变、阴影或杂物；控件完整独立呈现，方便后续在素材精修台抠图和裁切。';
 return {
  unified:'为《{{title}}》制作{{screen}}的 2D 视觉小说 UI 资产板。'+background+'\n美术风格：{{style}}。材质与配色：{{brief}}。仅制作这些组件：{{contents}}。统一几何、描边、色票和光照，组件分开排列、互不遮挡，保留裁切间距；面板中央纯净留白，不画文字、数字、人物、场景或水印。参考设计尺寸 {{width}}×{{height}}。',
  module:'为《{{title}}》制作{{screen}}的独立 2D UI 模块资产。'+background+'\n风格：{{style}}。要求：{{brief}}。组件清单：{{contents}}。统一材质与边框，组件彼此独立，阅读区干净留白，表面没有文字、数字、人物或水印。参考设计尺寸 {{width}}×{{height}}。',
  component:'为《{{title}}》的{{screen}}制作一个独立「{{component}}」UI 组件。'+background+'\n风格：{{style}}。要求：{{brief}}。有参考图时保持主体轮廓和身份，仅按要求调整样式。组件完整居中，边缘不触碰画布，不画额外控件、文字、人物或水印。参考设计尺寸 {{width}}×{{height}}。'
 };
}
