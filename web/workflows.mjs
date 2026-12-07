import {uiMarkup, uiText} from './ui-text.mjs';
export const loraSlots = value => value?.slots ?? (value?[{enabled:value.enabled,name:value.name,strength:value.strength}]:[]);
export const loraSummary = value => loraSlots(value).filter(s=>s.enabled).map(s=>s.name+' · '+s.strength).join('；') || '关闭';
export function filterLoraNames(options, query) {
  const words=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return options.filter(name=>words.every(word=>name.toLocaleLowerCase().includes(word)));
}

export async function openWorkflowSettings({id,api,openModal,esc,onSaved}) {
  openModal(uiText('工作流参数'),uiMarkup('<p role="status">正在检查后端节点和模型文件……</p>'));
  let data;
  try {data=await api('/workflows/'+id+'/config');}
  catch(e){openModal(uiText('工作流参数'),'<p class="result-note error">'+esc(e.message)+'</p>');return;}
  const w=data.workflow;
  const lora=data.lora;
  const slots=structuredClone(loraSlots(lora));
  const searches=new WeakMap();
  const loraPanel=lora?uiMarkup('<fieldset id="wf-lora"><legend>LoRA 叠加 · 最多 5 个</legend><div id="wf-lora-rows"></div><div class="form-actions"><button id="wf-lora-add" type="button">＋ 添加 LoRA</button><span id="wf-lora-count" class="form-note"></span></div><p class="form-note">按列表顺序叠加，每项可单独启用、设置权重或移除。关闭后保留选择并绕过该项。搜索支持文件名、目录和多个关键词。保存只影响之后的新任务，已有任务重试沿用原配置。请选与底模匹配的 LoRA；本地列表不代表兼容，需要触发词时写入提示词。视频四步加速 LoRA 保留在原工作流中，此处可额外添加风格或角色 LoRA。</p></fieldset>'):'';
  openModal(w.name,'<p class="form-note">'+esc(w.note)+'</p><p class="result-note'+(data.ready?'':' error')+'">'+esc(data.ready?'后端节点与模型文件已就绪（实际执行仍需生成验证）':[...data.missingNodes,...data.issues].join('；'))+'</p><p id="wf-sampling" class="form-note"></p><div class="form-grid">'+data.controls.map((c,i)=>'<label class="field">'+esc(c.label)+(c.type==='model'?'<select id="wf-control-'+i+'">'+[...new Set([c.value,...c.options])].map(v=>'<option value="'+esc(v)+'"'+(v===c.value?' selected':'')+'>'+esc(v)+(c.options.includes(v)?'':' · 未安装')+'</option>').join('')+'</select>':'<input id="wf-control-'+i+'" type="number" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" value="'+c.value+'">')+'</label>').join('')+'</div>'+loraPanel+uiMarkup('<p class="form-note">模型列表来自当前 ComfyUI 后端，路径相对于其模型目录。保存前会重新校验。自动润色可在工坊或连接设置中关闭；开启时失败不会绕过润色提交。Qwen Image 2.1 工作流的润色系统提示词就是工作区 prompt 目录里的官方文生图 / 编辑模板加运行时增补，改完下一个任务生效。</p><a href="')+esc(w.source.url)+uiMarkup('" target="_blank" rel="noreferrer">查看官方源模板</a><div class="form-actions"><button id="wf-config-save" class="primary">保存参数</button></div><p id="wf-config-status" role="status"></p>'));
  const showSampling=contracts=>{document.getElementById('wf-sampling').textContent=(contracts||[]).map(c=>c.label+' · '+c.model+' · '+c.actual.steps+' 步 · CFG '+c.actual.cfg+' · '+c.actual.sampler_name+'/'+c.actual.scheduler+'。'+c.note).join('\n');};
  showSampling(data.sampling);
  for(const option of data.samplingOptions||[]){const index=data.controls.findIndex(c=>c.node===option.node&&c.input===option.input);if(index<0)continue;document.getElementById('wf-control-'+index).addEventListener('change',e=>{
    const contracts=option.models[e.target.value]||[];
    for(const c of contracts)for(const [i,control] of data.controls.entries()){if(control.node!==c.node)continue;const input=document.getElementById('wf-control-'+i),raw=w.controls.find(x=>x.node===control.node&&x.input===control.input);if(!raw||control.type!=='number')continue;const fixed=c.fixed?.[control.input];input.min=fixed??raw.min;input.max=fixed??raw.max;input.parentElement.firstChild.textContent=raw.label+(fixed===undefined?'':'（'+c.label+uiText(' 固定 ')+fixed+'）');if(Object.hasOwn(c.actual,control.input))input.value=c.actual[control.input];}
    showSampling(contracts);
  });}
  if(lora){
    const renderRows=()=>{
      document.getElementById('wf-lora-rows').innerHTML=slots.map((slot,i)=>'<div class="wf-lora-row" data-slot="'+i+'"><div class="wf-lora-heading"><label class="checkbox-label"><input class="wf-lora-enabled" type="checkbox"'+(slot.enabled?' checked':'')+'> LoRA '+(i+1)+'</label><button type="button" class="wf-lora-remove" aria-label="移除 LoRA '+(i+1)+uiMarkup('">移除</button></div><div class="form-grid"><label class="field">搜索本地 LoRA<input class="wf-lora-search" type="search" placeholder="文件名 / 目录 / 关键词" autocomplete="off" value="')+esc(searches.get(slot)||'')+uiMarkup('"></label><label class="field">独立权重<input class="wf-lora-strength" type="number" min="-2" max="2" step="0.05" value="')+slot.strength+uiMarkup('"></label><label class="field wf-lora-model">LoRA 模型<select class="wf-lora-name" aria-label="LoRA ')+(i+1)+' 模型"></select><small class="wf-lora-matches"></small></label></div></div>').join('');
      for(const row of document.querySelectorAll('#wf-lora-rows .wf-lora-row')){
        const i=Number(row.dataset.slot),slot=slots[i],select=row.querySelector('.wf-lora-name');
        const filter=()=>{
          const matches=filterLoraNames(lora.options,row.querySelector('.wf-lora-search').value);searches.set(slot,row.querySelector('.wf-lora-search').value);
          select.innerHTML=uiMarkup('<option value="">请选择模型</option>')+[...new Set([slot.name,...matches])].filter(Boolean).map(name=>'<option value="'+esc(name)+'"'+(name===slot.name?' selected':'')+'>'+esc(name)+(lora.options.includes(name)?'':' · 未安装')+'</option>').join('');
          select.title=slot.name;row.querySelector('.wf-lora-matches').textContent=uiText('匹配 ')+matches.length+' / '+lora.options.length+uiText(' 个本地模型')+(slot.name&&!matches.includes(slot.name)?uiText(' · 保留当前选择'):'');
        };
        row.querySelector('.wf-lora-search').addEventListener('input',filter);
        select.addEventListener('change',()=>{slot.name=select.value;select.title=slot.name;});
        row.querySelector('.wf-lora-enabled').addEventListener('change',e=>slot.enabled=e.target.checked);
        row.querySelector('.wf-lora-strength').addEventListener('input',e=>slot.strength=Number(e.target.value));
        row.querySelector('.wf-lora-remove').addEventListener('click',()=>{slots.splice(i,1);renderRows();});filter();
      }
      document.getElementById('wf-lora-add').disabled=slots.length>=5;
      document.getElementById('wf-lora-count').textContent=slots.length+' / 5';
    };
    document.getElementById('wf-lora-add').addEventListener('click',()=>{if(slots.length<5){slots.push({enabled:false,name:'',strength:1});renderRows();}});renderRows();
  }
  document.getElementById('wf-config-save').addEventListener('click',async e=>{
    const button=e.currentTarget;button.disabled=true;
    try {
      const changes=data.controls.map((c,i)=>({node:c.node,input:c.input,value:c.type==='number'?Number(document.getElementById('wf-control-'+i).value):document.getElementById('wf-control-'+i).value}));
      const selectedLora=lora?{slots}:undefined;
      await api('/workflows/'+id+'/config',{changes,...(selectedLora?{lora:selectedLora}:{})},'PUT');await onSaved();
    }catch(error){document.getElementById('wf-config-status').textContent=error.message;}
    finally{button.disabled=false;}
  });
}
export function openPromptReceipt({job,openModal,esc}) {
  if(job.processor==='native-rgba-crop-v1'){
    const crop=job.crop,r=crop.rect,alpha=job.asset?.alpha;
    openModal(uiText('原生裁切记录'),uiMarkup('<p class="result-note">引擎内 RGBA 像素裁切 · 无 ComfyUI 请求</p><p>来源：')+esc(crop.sourceSize.width+' × '+crop.sourceSize.height)+uiText('；选区：')+esc('x='+r.x+'，y='+r.y+'，'+r.width+' × '+r.height)+uiMarkup('</p><p>状态：')+esc(job.status)+(job.attachment==='stale'?uiText(' · 原图或基底已变化，裁片保留在素材库'):'')+'</p>'+(alpha?uiMarkup('<p>透明像素 ')+alpha.transparentPixels+uiText(' · 半透明像素 ')+alpha.softPixels+uiMarkup(' · RGBA 逐像素保留</p>'):'')+(job.asset?uiMarkup('<img alt="原生透明裁切结果" src="')+esc(job.asset.url)+'" style="max-height:300px;max-width:100%;background:repeating-conic-gradient(#c6cbd1 0% 25%,#f4f5f7 0% 50%) 50% / 16px 16px">':'')+uiMarkup('<p class="form-note">原图与旧基底保留。本操作只复制选区像素，不重绘、不缩放、不填背景；抠图通过独立任务完成。</p>'));return;
  }
  const old=job.originalParams||job.params,newPrompt=job.params,note=job.promptEnhancement||{};
  const templates={'qwen-image21-t2i':'Qwen Image 2.1 官方文生图模板','qwen-image21-edit':'Qwen Image 2.1 官方编辑模板'};
  const ratio=job.canvas?'输出画布 '+job.canvas.width+' × '+job.canvas.height+'（'+(job.canvasSource==='manual'?'手动输入':'工作流参数')+'）':note.whRatio?'官方判定画幅 '+note.whRatio+' → '+(job.canvas?job.canvas.width+' × '+job.canvas.height:job.explicitCanvas?'已沿用本次手填尺寸':'沿用工作流画布'):note.ratioFollow?'官方判定画幅跟随 '+note.ratioFollow:'';
  const status=job.processor==='native-rgba-crop-v1'?'引擎内 RGBA 像素裁切 · 保留透明 · 无 ComfyUI 请求':job.enhancePrompt===false?'自动润色已关闭 · 使用原文':job.promptEnhancement?[(note.model||'Qwen')+' · 已润色',templates[note.template]||'通用素材润色模板',ratio].filter(Boolean).join(' · '):job.phase==='enhancing'?'Qwen 正在润色':'尚未完成润色';
  const sampling=(job.sampling||[]).map(c=>c.label+' · '+c.model+' · '+c.actual.steps+' 步 · CFG '+c.actual.cfg+' · '+c.actual.sampler_name+'/'+c.actual.scheduler).join('；');
  openModal(uiText('提示词处理记录'),'<p class="form-note">'+esc(sampling)+'</p><p class="form-note">'+esc(status)+'</p>'+(job.matting?uiMarkup('<p class="form-note">抠图模型：')+esc(job.matting.model)+(job.matting.refineForeground?uiText(' · 前景边缘优化'):'')+'</p>':'')+(job.lora?'<p class="form-note">LoRA：'+esc(loraSummary(job.lora))+'</p>':'')+uiMarkup('<h4>原始提示词</h4><pre class="prompt-receipt">')+esc(old.prompt)+uiMarkup('</pre><h4>提交 ComfyUI 的提示词</h4><pre class="prompt-receipt">')+esc(job.promptEnhancement||job.enhancePrompt===false?newPrompt.prompt:'尚未提交')+'</pre>'+(old.negative?uiMarkup('<h4>负向要求</h4><p>')+esc(old.negative)+'</p><p>'+esc(newPrompt.negative)+'</p>':'')+uiMarkup('<p class="form-note">工作流、种子、原文和润色结果均保存在任务中；重试已润色任务不会重复改写。</p>'));
}
