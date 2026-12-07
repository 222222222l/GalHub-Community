import {uiMarkup, uiText} from './ui-text.mjs';
import {workflowAssignmentHtml} from './workflow-selection.mjs';
export function simpleTextModel(settings){
  const route=settings.modelRouting?.immersive;
  const provider=settings.apiProvider||(!['pi','demo'].includes(settings.provider)&&settings.provider)||'openai-chat';
  return {provider,model:route?.transport==='api'?route.model:settings.model};
}
export function effectiveTextModel(settings,feature){
  const route=settings.modelRouting?.[feature];
  if(!route)return {...settings};
  if(route.transport==='pi-local')return {...settings,provider:'pi',piMode:'inherit',piProvider:'',piModel:''};
  return route.transport==='pi'?{...settings,provider:'pi',piMode:'model',piProvider:route.provider,piModel:route.model}:{...settings,provider:settings.apiProvider||(!['pi','demo'].includes(settings.provider)?settings.provider:'openai-chat'),model:route.model};
}
export function textModelLabel(settings,feature){
  const c=effectiveTextModel(settings,feature);
  if(c.provider==='pi'&&c.piMode==='inherit')return uiText('本地 pi · ')+(c.piLocalModel?c.piLocalModel.provider+' / '+c.piLocalModel.model:uiText('未发现可用默认模型'));
  return c.provider==='pi'?'pi · '+(c.piProvider||uiText('默认'))+' / '+(c.piModel||uiText('未选择')):c.provider==='demo'?uiText('离线演示'):(c.provider||'API')+' · '+(c.model||uiText('未配置'));
}
export function modelRoutingHtml(settings,models,workflows,esc){
  const rows=[['immersive',uiText('沉浸剧情导演'),uiText('处理主角互动、/meta 与即时素材规划')],['assistant',uiText('制作助手'),uiText('处理助手对话与工具调用；助手面板可临时覆盖本轮')]];
  const options=(choices,value)=>choices.map(c=>'<option value="'+esc(c.value)+'"'+(c.value===value?' selected':'')+'>'+esc(c.label)+'</option>').join(''),piChoices=models.map(m=>({value:JSON.stringify({provider:m.provider,model:m.model}),label:'pi · '+m.provider+' · '+(m.name||m.model)}));
  const source=settings.provider==='pi'?(settings.piMode==='inherit'?'pi-local':'pi-model'):settings.provider==='demo'?'demo':'api',piValue=settings.piProvider&&settings.piModel?JSON.stringify({provider:settings.piProvider,model:settings.piModel}):'',apiProvider=settings.apiProvider||(!['pi','demo'].includes(settings.provider)?settings.provider:'openai-chat');
  if(piValue&&!piChoices.some(c=>c.value===piValue))piChoices.push({value:piValue,label:settings.piProvider+' / '+settings.piModel+uiText('（当前配置）')});
  const field=(label,id,value,type='text')=>'<label class="field">'+label+'<input id="'+id+'" type="'+type+'" value="'+esc(value??'')+'"'+(type==='password'?' autocomplete="new-password"':'')+'></label>';
  return uiMarkup('<section class="model-routing-panel"><h3>按功能分配模型</h3><p class="form-note">各功能独立选择。保存后作用于下一次请求，进行中的任务保持原模型。</p><div class="info-card"><span>常规文字生成 · 默认连接</span><strong>')+esc(textModelLabel(settings))+uiMarkup('</strong><small>AI 续写、文本处理与素材提示词润色</small><label class="field">默认文字模型来源<select id="route-default-source">')+options([{value:'pi-local',label:uiText('继承本地 pi 设置与认证')},{value:'pi-model',label:uiText('本地 pi · 指定服务商和模型')},{value:'api',label:uiText('单独配置 API 连接')},...(source==='demo'?[{value:'demo',label:uiText('离线演示（当前配置）')}]:[])],source)+'</select></label><div id="route-default-local"'+(source==='pi-local'?'':' hidden')+uiMarkup('><p class="form-note">复用本机 pi 模型目录、认证与 Vertex / gcloud ADC。无需把 Vertex 填成 OpenAI API 地址；不读取其他终端会话中的临时模型选择。</p><strong>')+esc(settings.piLocalModel?settings.piLocalModel.provider+' / '+settings.piLocalModel.model:uiText('未发现可用的本地默认模型'))+'</strong><small>'+esc(settings.piLocalModel?.source==='automatic'?uiText('本地 pi 未固定默认模型，此处显示 pi 自身自动选择的模型；需要固定 Hydrogen 时可改选「本地 pi · 指定服务商和模型」。'):uiText('从本地 pi 默认设置读取，每次新请求重新解析。'))+'</small></div><div id="route-default-pi"'+(source==='pi-model'?'':' hidden')+uiMarkup('><label class="field">本地 pi 模型<select id="route-default-pi-model"><option value="">选择本地 pi 模型…</option>')+options(piChoices,piValue)+uiMarkup('</select></label><small>复用 pi 的服务商配置与认证；支持本地目录中的 google-vertex 等服务商。</small></div><div id="route-default-api"')+(source==='api'?'':' hidden')+uiMarkup('><label class="field">独立 API 协议<select id="route-api-provider">')+options([{value:'openai-chat',label:uiText('OpenAI 兼容 · Chat Completions')},{value:'openai-responses',label:'OpenAI · Responses'},{value:'anthropic',label:'Anthropic · Messages'},{value:'gemini',label:'Google Gemini · generateContent'}],apiProvider)+'</select></label>'+field('API Base URL','route-api-url',settings.baseUrl)+field(uiText('API 模型 ID'),'route-api-model',settings.model)+field(settings.hasApiKey?uiText('API Key · 留空保留已保存值'):uiText('API Key · 可选'),'route-api-key','','password')+uiMarkup('<label class="checkbox-label"><input type="checkbox" id="route-api-clear-key">清除已保存的 API Key</label>')+field(uiText('API 输出 token 上限'),'route-api-tokens',settings.maxTokens||4096,'number')+uiMarkup('<p class="form-note">API 参数单独保留。常规文字切换到 pi 后，功能项仍可选择这套 API 连接。</p></div><button id="workshop-connections">高级连接参数 / pi CLI 路径</button><button id="workshop-test-default">保存并测试常规文字模型</button><p id="workshop-model-status" class="form-note" role="status"></p></div>')+rows.map(([key,title,hint])=>{
    const route=settings.modelRouting?.[key],value=route?.transport==='pi'?JSON.stringify({provider:route.provider,model:route.model}):route?.transport==='pi-local'?'pi-local':route?'api':'';
    const choices=[{value:'',label:uiText('跟随常规文字默认连接')},{value:'pi-local',label:uiText('继承本地 pi 设置与认证')},{value:'api',label:uiText('使用独立 API 连接 · 指定模型 ID')},...piChoices];
    if(value&&!choices.some(c=>c.value===value))choices.push({value,label:route.provider+' / '+route.model+uiText('（当前配置）')});
    return '<div class="info-card"><span>'+esc(title)+'</span><strong>'+esc(textModelLabel(settings,key))+'</strong><small>'+esc(hint)+uiMarkup('</small><label class="field">模型来源<select id="route-')+key+'">'+choices.map(c=>'<option value="'+esc(c.value)+'"'+(c.value===value?' selected':'')+'>'+esc(c.label)+'</option>').join('')+'</select></label><label class="field" id="route-'+key+'-api"'+(value==='api'?'':' hidden')+uiMarkup('>API 模型 ID<input id="route-')+key+'-model" value="'+esc(route?.transport==='api'?route.model:settings.model||'')+uiMarkup('" placeholder="例如 gemini-4-hydrogen"></label><small id="route-')+key+'-hint">'+(['pi','pi-local'].includes(route?.transport)&&key==='immersive'?uiText('当前 pi 文字入口不支持图像参考；需要图像参考时请选择支持视觉的 API。'):'')+'</small></div>';
  }).join('')+uiMarkup('<button id="workshop-system-prompts">全局与功能系统提示词</button><button id="workshop-save-models" class="primary full">保存功能模型分配</button><h3>媒体生成</h3>')+workflowAssignmentHtml(settings,workflows)+uiMarkup('<p class="form-note">媒体沿用下方工作流与外部 API 配置，不随文字模型切换。</p></section>');
}
let modelRoutingPending=false;
export function bindModelRouting({root,api,onSaved,toast}){
  const $=id=>root.querySelector('#'+id);
  const busy=value=>{modelRoutingPending=value;root.querySelectorAll('.model-routing-panel input,.model-routing-panel select,.model-routing-panel button').forEach(e=>e.disabled=value);};
  $('route-default-source').onchange=()=>{const source=$('route-default-source').value;for(const [id,value]of [['local','pi-local'],['pi','pi-model'],['api','api']])$('route-default-'+id).hidden=source!==value;};
  for(const key of ['immersive','assistant'])$('route-'+key).onchange=()=>{$('route-'+key+'-api').hidden=$('route-'+key).value!=='api';$('route-'+key+'-hint').textContent=key==='immersive'&&($('route-'+key).value.startsWith('{')||$('route-'+key).value==='pi-local')?uiText('当前 pi 文字入口不支持图像参考；需要图像参考时请选择支持视觉的 API。'):'';};
  function values(){
    const modelRouting=Object.fromEntries(['immersive','assistant'].map(key=>{const value=$('route-'+key).value;return [key,!value?null:value==='api'?{transport:'api',model:$('route-'+key+'-model').value.trim()}:value==='pi-local'?{transport:'pi-local'}:{transport:'pi',...JSON.parse(value)}];})),source=$('route-default-source').value,settings={modelRouting,apiProvider:$('route-api-provider').value};
    if(source==='pi-local')Object.assign(settings,{provider:'pi',piMode:'inherit'});
    else if(source==='pi-model'){if(!$('route-default-pi-model').value)throw Error(uiText('请先选择一个本地 pi 模型'));const selected=JSON.parse($('route-default-pi-model').value);Object.assign(settings,{provider:'pi',piMode:'model',piProvider:selected.provider,piModel:selected.model});}
    else if(source==='api'){if(!$('route-api-url').value.trim()||!$('route-api-model').value.trim())throw Error(uiText('请填写 API 地址和模型 ID'));Object.assign(settings,{provider:settings.apiProvider,baseUrl:$('route-api-url').value.trim(),model:$('route-api-model').value.trim(),apiKey:$('route-api-key').value.trim(),clearApiKey:$('route-api-clear-key').checked,maxTokens:Number($('route-api-tokens').value)});}
    else settings.provider='demo';return settings;
  }
  $('workshop-save-models').onclick=async()=>{try{
    const input=values();busy(true);await api('/settings',input,'PUT');await onSaved();toast(uiText('已保存；下一次请求使用对应功能的模型'));
  }catch(error){toast(error.message,true);}finally{busy(false);}};
  $('workshop-test-default').onclick=async()=>{try{
    const input=values();busy(true);await api('/settings',input,'PUT');await onSaved();busy(true);if($('workshop-model-status'))$('workshop-model-status').textContent=uiText('正在通过所选连接测试…');const result=await api('/test/llm',{});if($('workshop-model-status'))$('workshop-model-status').textContent=uiText('连接成功 · ')+result.provider+' / '+result.model+' · '+result.text;else toast(uiText('文字模型连接成功 · ')+result.provider+' / '+result.model);
  }catch(error){if($('workshop-model-status'))$('workshop-model-status').textContent=error.message;toast(error.message,true);}finally{busy(false);}};
  busy(modelRoutingPending);
}
