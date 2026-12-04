import {assert,text} from './util.mjs';
export {effectiveTextModel} from '../web/model-routing.mjs';
export function validateModelRouting(input,previous={}){
  assert(input&&typeof input==='object'&&!Array.isArray(input),'功能模型配置无效');
  assert(Object.keys(input).every(k=>['immersive','assistant'].includes(k)),'未知的模型功能');
  const result={...previous};
  for(const [key,route] of Object.entries(input)){
    if(route===null){delete result[key];continue;}
    assert(route&&typeof route==='object'&&!Array.isArray(route)&&['api','pi','pi-local'].includes(route.transport),'模型来源无效');
    assert(Object.keys(route).every(k=>['transport','provider','model'].includes(k)),'功能模型只接受来源和模型名称');
    if(route.transport==='pi-local'){assert(Object.keys(route).length===1,'继承本地 pi 时不接受手动服务商或模型');result[key]={transport:'pi-local'};continue;}
    result[key]={transport:route.transport,model:text(route.model,'模型 ID',300),...(route.transport==='pi'?{provider:text(route.provider,'pi 服务商',100)}:{})};
  }
  return result;
}
