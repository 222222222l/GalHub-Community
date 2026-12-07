import {uiMarkup, uiText} from './ui-text.mjs';
// Secrets stay in password/temporary form fields, never in draft recovery or localStorage.
export function openMediaSettings({api,boot,openModal,esc,field,area,onSaved,toast,managePlugins,protocol}) {
  let media=structuredClone(boot.settings.media||{profiles:[],assignments:{}});
  const protocols=boot.mediaProtocols||{},labels={background:uiText('背景'),cg:uiText('特殊 CG'),portrait:uiText('立绘'),ui:uiText('UI 图片'),video:uiText('视频'),voice:uiText('对白配音'),sfx:uiText('音效'),bgm:uiText('背景音乐')};
  const supports=(p,k)=>p.modality==='image'?['background','cg','portrait','ui'].includes(k):p.modality===k;
  const $=id=>document.getElementById(id);
  const bind=(id,fn)=>$(id).onclick=async()=>{const button=$(id);button.disabled=true;try{await fn();}catch(e){toast(e.message,true);}finally{if(button.isConnected)button.disabled=false;}};
  const select=(label,id,options,value)=>'<label class="field">'+esc(label)+'<select id="'+id+'">'+Object.entries(options).map(([v,l])=>'<option value="'+esc(v)+'"'+(v===value?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
  async function persist(next){const settings=await api('/settings',{media:next},'PUT');media=settings.media;boot.settings=settings;await onSaved();toast(uiText('媒体 API 配置已即时生效，无需重启'));}
  function list(selectedProtocol){
    const visible=selectedProtocol?media.profiles.filter(p=>p.protocol===selectedProtocol):media.profiles;
    openModal(uiText('第三方图像 / 视频 / 音频 API'),uiMarkup('<p class="form-note">可保存多个服务，自定义网关、模型与认证。默认留空使用原 ComfyUI；每次生成也可单独选择 API。视频可在素材库预览、下载并随工程打包，暂不用于剧情过场。</p><div class="form-actions"><button id="media-add" class="primary">＋ 添加媒体 API</button></div>')+visible.map(p=>'<div class="result-note"><strong>'+esc(p.name)+'</strong> · '+esc(protocols[p.protocol]?.name||p.protocol)+' · '+esc(p.model||p.modality)+(protocols[p.protocol]?'':' · 需安装插件')+'<button data-edit-media="'+esc(p.id)+uiMarkup('">编辑</button></div>')).join('')+uiMarkup('<h3>默认生成服务</h3><div class="form-grid">')+Object.entries(labels).map(([k,l])=>select(l,'media-default-'+k,{'':'沿用 ComfyUI / 未配置',...Object.fromEntries(media.profiles.filter(p=>supports(p,k)).map(p=>[p.id,p.name]))},media.assignments[k]||'')).join('')+uiMarkup('</div><div class="form-actions"><button id="media-default-save" class="primary">保存默认服务</button></div><p class="form-note">配置保存不会发起付费生成。连接与模型可用性请通过素材生成任务确认。取消仅停止本地等待，远端可能继续计费。API 任务直接提交原提示词，不依赖本地 Qwen 润色。</p>'));
    const first=selectedProtocol || Object.keys(protocols)[0];
    $('media-add').disabled=!first;
    if (!first) {
      $('media-add').insertAdjacentHTML('afterend',uiMarkup('<p class="form-note">安装媒体插件后即可添加对应服务。</p><button type="button" id="media-plugins">打开插件管理</button>'));
      bind('media-plugins',()=>managePlugins());
    }
    bind('media-add',()=>edit({id:crypto.randomUUID(),name:'',protocol:first,...protocols[first]}));
    document.querySelectorAll('[data-edit-media]').forEach(b=>b.onclick=()=>{const p=media.profiles.find(p=>p.id===b.dataset.editMedia);if(protocols[p.protocol])edit(p);else toast(uiText("请先在插件管理中安装对应协议"),true);});
    for (const [id,preset] of Object.entries(protocols)) {
      const profiles=media.profiles.filter(p=>p.protocol===id);
      if (profiles.length && preset.usageModule) {
        import(preset.usageModule).then(m=>m.mountUsage({api,profiles})).catch(e=>toast(e.message,true));
      }
    }
    bind('media-default-save',async()=>{await persist({...media,assignments:Object.fromEntries(Object.keys(labels).map(k=>[k,$('media-default-'+k).value]))});list();});
  }
  function edit(profile){
    const p=structuredClone(profile),preset=protocols[p.protocol],advanced={};
    for(const key of ['accountBaseUrl','params','requestTemplate','requestPath','responsePath','outputEncoding','mime','pollPath','resultPath','taskIdPath','statusPath','successStates','failureStates','pollMs','timeoutMs'])if(p[key]!==undefined&&p[key]!=='')advanced[key]=p[key];
    advanced.params||={};
    openModal(uiText('配置媒体 API'),'<div class="form-grid">'+field('名称','media-name',p.name)+select('协议','media-protocol',Object.fromEntries(Object.entries(protocols).map(([k,v])=>[k,v.name])),p.protocol)+select('用途','media-modality',{image:'图像（背景 / 立绘 / UI）',video:'视频',voice:'配音',sfx:'音效',bgm:'音乐'},p.modality||'image')+field('Base URL · 保留版本前缀','media-base',p.baseUrl||'')+(preset?.models?select('模型','media-model',preset.models,p.model):field('模型 ID / fal 路径 / Replicate owner/model[:version]','media-model',p.model||''))+field('音色 ID（配音服务）','media-voice',p.voice||'')+field('API Key · 留空保留','media-key','','password','autocomplete="new-password" placeholder="'+(p.hasApiKey?'已保存':'可选')+'"')+field('密钥环境变量名 · 可选，优先于保存的密钥','media-env',p.apiKeyEnv||'')+field('认证请求头 · 留空禁用','media-auth-header',p.authHeader??(preset?.authHeader||'Authorization'))+field('认证前缀 · 无前缀留空','media-auth-scheme',p.authScheme??(preset?.authScheme??'Bearer'))+uiMarkup('</div><label class="checkbox-label"><input type="checkbox" id="media-clear-key">清除已保存 Key（环境变量需在服务端移除）</label><details><summary>高级请求、响应与异步任务映射</summary>')+area('高级配置 JSON','media-advanced',JSON.stringify(advanced,null,2),'class="code" rows="14"')+'<p class="form-note">params：额外参数。requestTemplate：完整 JSON 请求模板（fal / Replicate 为模型输入）。变量：{{prompt}}、{{model}}、{{voice}}、{{reference}}、{{width}}、{{height}}、{{duration}}、{{seed}}、{{lyrics}}、{{caption}}。完整变量保留数字类型。responsePath 如 data.0.url；outputEncoding 为 url / base64 / binary。异步配置 requestPath、pollPath（含 {id}）、taskIdPath、statusPath，按需 resultPath。路径追加到 Base URL。私密认证值只放下方请求头或 Key 字段。</p>'+area('私密请求头 JSON · 空白保留已有值','media-headers','','class="code" rows="3"')+'<p class="form-note">'+(p.hasHeaders?uiText('已有私密请求头，内容不回传。'):uiText('可配置网关额外请求头，例如组织或版本头。'))+uiMarkup('</p><label class="checkbox-label"><input type="checkbox" id="media-clear-headers">清除已保存私密请求头</label></details><p class="form-note">图像尺寸、质量、视频时长等厂商差异使用 params 配置；模型支持范围以服务商文档为准。</p><div class="form-actions"><button id="media-back">返回</button><button id="media-delete">删除此配置</button><button id="media-save" class="primary">保存 API</button></div>'));
    if(preset?.modelHint) $('media-model').closest('.field').insertAdjacentHTML('afterend','<p class="form-note">'+esc(preset.modelHint)+'</p>');
    if(preset?.modality)$('media-modality').disabled=true;
    $('media-protocol').onchange=()=>{const protocol=$('media-protocol').value;edit({id:p.id,name:$('media-name').value,protocol,...protocols[protocol],modality:protocols[protocol].modality||$('media-modality').value});};
    bind('media-back',list);
    bind('media-delete',async()=>{await persist({profiles:media.profiles.filter(v=>v.id!==p.id),assignments:Object.fromEntries(Object.entries(media.assignments).map(([k,v])=>[k,v===p.id?'':v]))});list();});
    bind('media-save',async()=>{
      let options,headers;try{options=JSON.parse($('media-advanced').value);if($('media-headers').value.trim())headers=JSON.parse($('media-headers').value);}catch{throw Error(uiText('高级配置或私密请求头不是有效 JSON'));}
      if(!options||Array.isArray(options)||typeof options!=='object')throw Error(uiText('高级配置必须是 JSON 对象'));
      const next={...options,id:p.id,name:$('media-name').value,protocol:$('media-protocol').value,modality:$('media-modality').value,baseUrl:$('media-base').value,model:$('media-model').value,voice:$('media-voice').value,apiKey:$('media-key').value,apiKeyEnv:$('media-env').value,authHeader:$('media-auth-header').value,authScheme:$('media-auth-scheme').value,clearApiKey:$('media-clear-key').checked,clearHeaders:$('media-clear-headers').checked,...(headers===undefined?{}:{headers})};
      const profiles=media.profiles.filter(v=>v.id!==p.id);profiles.push(next);
      const assignments=Object.fromEntries(Object.entries(media.assignments).map(([k,v])=>[k,v===p.id&&!supports(next,k)?'':v]));
      await persist({profiles,assignments});list();
    });
  }
  if(protocol && Object.hasOwn(protocols,protocol)) {
    const profiles=media.profiles.filter(p=>p.protocol===protocol);
    if(profiles.length===1) edit(profiles[0]);
    else if(!profiles.length) edit({id:crypto.randomUUID(),name:protocols[protocol].name,protocol,...protocols[protocol]});
    else list(protocol);
  } else list();
}
