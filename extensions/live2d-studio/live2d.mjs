const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

// Current project's portrait assets only.
export function live2DSources(project){
  const images=new Map(),add=(asset,label)=>{
    if(asset?.filename&&/^image\//.test(asset.mime||'')&&/\.(png|jpe?g|webp)$/i.test(asset.filename))images.set(asset.filename,{asset,label});
  };
  for(const c of project.characters||[]){add(c.portrait,c.name+' · 原始立绘');for(const v of c.portraitVariants||[])add(v.asset,c.name+' · '+v.label);}
  for(const item of project.libraryAssets||[])if(item.kind==='portrait')add(item.asset,item.name);
  return [...images.values()];
}
export function createLive2DStudio({context,api,onProject,toast,redraw,uiText=s=>s,uiMarkup=(s,...v)=>typeof s==='string'?s:s.reduce((a,b,i)=>a+v[i-1]+b)}){
  const host=document.createElement('section');host.id='live2d-studio';host.hidden=true;host.setAttribute('aria-label','Live2D 动态立绘编辑');document.querySelector('.workspace').append(host);
  host.innerHTML=uiMarkup`<header class="l2d-heading"><div><span class="eyebrow">CHARACTER MOTION STUDIO</span><h2>Live2D <small>动态立绘编辑</small></h2></div><span class="l2d-credit">Powered by <a href="https://github.com/852wa/Anime2.5DRig" target="_blank" rel="noreferrer">Anime2.5DRig</a></span></header>
  <div class="l2d-projectbar"><label>作品模型 <select id="l2d-model"><option value="">新模型</option></select></label><label>名称 <input id="l2d-name" maxlength="120" placeholder="角色 · 默认形象"></label><label>角色 <select id="l2d-character"><option value="">暂不关联</option></select></label><label>关联静态立绘 <select id="l2d-static"><option value="">暂不关联</option></select></label><button id="l2d-save" class="primary">保存到作品</button><button id="l2d-remove">删除当前模型</button><select id="l2d-removed" aria-label="已删除动态模型"><option value="">已删除模型</option></select><button id="l2d-restore">恢复模型</button><span id="l2d-save-status" role="status">导入 PSD 或从立绘拆层开始</span></div>
  <details id="l2d-generation"><summary>✧ See-through · 从单张立绘自动拆层 <span id="l2d-health-label">检查生成环境</span></summary><div class="l2d-generation-grid"><div><label>源立绘 <select id="l2d-source"><option value="">选择已保存的角色立绘</option></select></label><label class="l2d-file">或导入图片 <input type="file" id="l2d-image" accept="image/png,image/jpeg,image/webp"></label><button id="l2d-refresh-sources">刷新立绘列表</button><div id="l2d-source-preview" hidden><img alt="待拆层的源立绘"></div><p id="l2d-source-name">生成完成后，点击队列中的「打开编辑」。</p></div><div class="l2d-numbers"><label>分辨率 <input id="l2d-resolution" type="number" min="512" max="2048" step="64" value="1024"></label><label>步数 <input id="l2d-steps" type="number" min="1" max="100" value="30"></label><label>种子 <input id="l2d-seed" type="number" min="0" max="4294967295" value="42"></label></div><div><label>拆层模型 <input id="l2d-layer-model" list="l2d-layer-models" value="layerdifforg/seethroughv0.0.2_layerdiff3d"></label><datalist id="l2d-layer-models"></datalist><label>深度模型 <input id="l2d-depth-model" list="l2d-depth-models" value="layerdifforg/seethroughv0.0.1_marigold"></label><datalist id="l2d-depth-models"></datalist><label class="l2d-check"><input id="l2d-offload" type="checkbox"> 分组卸载，降低显存占用</label><label class="l2d-check"><input id="l2d-download" type="checkbox"> 允许首次下载模型权重</label></div><div><button id="l2d-check">检查节点</button><button id="l2d-generate" class="primary">开始拆层</button><p id="l2d-health" role="status">使用「连接设置」中的 ComfyUI。已有 PSD 可直接编辑。</p></div></div><div id="l2d-jobs"></div></details>
  <div id="l2d-editor-host"><p>正在准备编辑器…</p></div>`;
  const $=id=>host.querySelector('#'+id);let projectId='',modelId='',frame=null,loading=false,saving=false,sourceFile=null,metaDirty=false,stamp='',jobStamp='';let sourceRequest=0,sourceUrl='';
  const bridge=()=>frame?.contentWindow?.Anime25DStudio;
  const status=(text,error=false)=>{$('l2d-save-status').textContent=text;$('l2d-save-status').classList.toggle('error',error);};
  const dirty=()=>metaDirty||!!bridge()?.dirty();
  function checkDiscard(){return !dirty()||confirm('这个动态立绘有未保存的调整。确定放弃这些调整吗？');}
  function updateDirty(){if(!loading&&!saving)status(dirty()?uiText('有未保存调整'):uiText('已保存到作品'));}
  const safe=fn=>async e=>{try{await fn(e);}catch(error){status(error.message,true);toast(error.message,true);}};
  function mountFrame(){
    frame=document.createElement('iframe');frame.id='l2d-editor';frame.title=uiText('Anime2.5DRig 动态立绘编辑器');frame.src='/vendor/anime25/index.html?studio=1';frame.allow='camera; microphone';
    $('l2d-editor-host').replaceChildren(frame);
    frame.addEventListener('load',()=>{
      if(!bridge()){status(uiText('编辑器未能启动，请检查浏览器 WebGL 支持'),true);return;}
      frame.contentWindow.addEventListener('studio-before-open',e=>{if(saving||loading||!checkDiscard())e.preventDefault();});
      frame.contentWindow.addEventListener('studio-save',safe(save));
      frame.contentWindow.addEventListener('studio-dirty',updateDirty);
      frame.contentWindow.addEventListener('studio-model-loaded',()=>{
        if(loading)return;modelId='';metaDirty=true;$('l2d-model').value='';$('l2d-name').value=frame.contentWindow.Anime25D.state().modelName.replace(/\.psd$/i,'').slice(0,120);status(uiText('已导入，点击「保存到作品」保留模型和调整'));
      });
      bridge().active(context().pane==='live2d');
      const first=context().project.live2dModels?.filter(m=>!m.archivedAt).at(-1);if(first)open(first.id).catch(e=>status(e.message,true));
    });
  }
  async function upload(bytes,name,source=false){
    const pid=projectId,response=await fetch('/api/projects/'+pid+'/live2d-upload'+(source?'?source=1&name='+encodeURIComponent(name):''),{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Studio-Token':context().boot.token},body:bytes});
    const data=await response.json();if(!response.ok)throw Error(data.error);return data;
  }
  async function open(id){
    const model=context().project.live2dModels?.find(m=>m.id===id);if(model?.archivedAt)throw Error('模型已删除，请先恢复');if(!model||!bridge())return;
    if(loading||saving)throw Error('请等待当前模型操作完成');
    loading=true;status(uiText('正在打开 ')+model.name+'…');const pid=projectId;
    try{await bridge().load(model.sourceAsset.url,model.name+'.psd',model.rig);if(pid!==projectId)return;modelId=id;metaDirty=false;$('l2d-model').value=id;$('l2d-name').value=model.name;$('l2d-character').value=model.characterId||'';$('l2d-static').value=(Object.hasOwn(model,'staticAsset')?model.staticAsset:model.provenance?.sourceImage)?.filename||'';status(model.rig?uiText('模型与调整已恢复'):uiText('已自动绑定，可开始调整'));}
    finally{if(pid===projectId){loading=false;refresh(true);}}
  }
  async function save(){
    if(saving||loading||bridge()?.loading())throw Error('请等待当前模型操作完成');
    const b=bridge();if(!b)throw Error('编辑器尚未就绪');
    const rig=b.snapshot(),pid=projectId,id=modelId,name=$('l2d-name').value.trim(),characterId=$('l2d-character').value,staticFilename=$('l2d-static').value;
    if(!name)throw Error('请填写模型名称');
    const previous=context().project.live2dModels?.find(m=>m.id===id),bound=(Object.hasOwn(previous||{},'staticAsset')?previous.staticAsset:previous?.provenance?.sourceImage)?.filename||'';
    if(!context().boot.capabilities?.live2dPlayback&&staticFilename!==bound)throw Error('关联设置需要新版后台；请在新版预览服务中保存，或更新工作台服务后重试');
    saving=true;$('l2d-save').disabled=true;status(uiText('正在保存模型与调整…'));
    const revision=context().project.revision;
    try{
      const asset=id?null:await upload(b.source(),name+'.psd');
      if(pid!==projectId)throw Error('作品已切换，请重新保存');
      const result=await api('/projects/'+pid+'/live2d-save',{id:id||undefined,filename:asset?.filename,name,characterId,staticFilename,rig,revision});
      if(pid!==projectId)return;
      onProject(result.project);modelId=result.modelId;b.markSaved(rig);metaDirty=$('l2d-name').value.trim()!==name||$('l2d-character').value!==characterId||$('l2d-static').value!==staticFilename;refresh(true);$('l2d-model').value=modelId;status(dirty()?uiText('已保存提交的版本 · 还有新调整'):uiText('已保存到作品'));toast(uiText('动态立绘与调整已保存'));
    }finally{saving=false;$('l2d-save').disabled=false;}
  }
  function renderSources(){
    const p=context().project;if(!p||p.id!==projectId)return;
    const selected=$('l2d-source').value,items=live2DSources(p);
    const binding=$('l2d-static').value,model=p.live2dModels?.find(m=>m.id===modelId),oldAsset=Object.hasOwn(model||{},'staticAsset')?model.staticAsset:model?.provenance?.sourceImage;
    const bindings=[...items];if(oldAsset&&!bindings.some(i=>i.asset.filename===oldAsset.filename))bindings.push({asset:oldAsset,label:'模型原始立绘'});
    $('l2d-static').innerHTML=uiMarkup('<option value="">暂不关联</option>')+bindings.map(i=>'<option value="'+esc(i.asset.filename)+'">'+esc(i.label)+'</option>').join('');$('l2d-static').value=binding;
    $('l2d-source').innerHTML=uiMarkup('<option value="">选择已保存的角色立绘</option>')+items.map(i=>'<option value="'+esc(i.asset.filename)+'">'+esc(i.label)+'</option>').join('');$('l2d-source').value=selected;
  }
  async function refreshSources(){
    const pid=projectId,request=++sourceRequest,p=await api('/projects/'+pid);if(pid!==projectId||request!==sourceRequest)return;
    if(p.revision>=context().project.revision)onProject(p);refresh(true);renderSources();
  }
  function previewSource(){
    if(sourceUrl){URL.revokeObjectURL(sourceUrl);sourceUrl='';}
    const filename=$('l2d-source').value,box=$('l2d-source-preview'),img=box.querySelector('img');
    const url=sourceFile?(sourceUrl=URL.createObjectURL(sourceFile)):filename?'/assets/'+filename:'';
    box.hidden=!url;if(url)img.src=url;else img.removeAttribute('src');
    $('l2d-source-name').textContent=sourceFile?.name||(filename?$('l2d-source').selectedOptions[0].textContent:uiText('请选择源立绘；生成完成后点击「打开编辑」。'));
  }
  async function check(){
    $('l2d-health-label').textContent=uiText('正在检查…');
    try{const h=await api('/live2d/health');$('l2d-health-label').textContent=h.ready?uiText('节点已就绪'):uiText('缺少节点');$('l2d-health').textContent=h.ready?uiText('节点已就绪。模型权重和生成效果以实际任务为准。'):uiText('缺少：')+h.missing.join('、')+uiText('。安装方法见 docs/LIVE2D.md。');for(const [key,values] of [['layer',h.layerModels],['depth',h.depthModels]])$('l2d-'+key+'-models').innerHTML=values.map(v=>'<option value="'+esc(v)+'">').join('');return h;}
    catch(e){$('l2d-health-label').textContent=uiText('连接失败');$('l2d-health').textContent=e.message;throw e;}
  }
  async function generate(){
    const pid=projectId,name=$('l2d-name').value.trim()||sourceFile?.name.replace(/\.[^.]+$/,'')||'动态立绘';
    $('l2d-generate').disabled=true;
    try{let filename=$('l2d-source').value;if(sourceFile)filename=(await upload(sourceFile,sourceFile.name,true)).filename;if(!filename)throw Error('请先选择或上传源立绘');if(pid!==projectId)throw Error('作品已切换');
      const job=await api('/projects/'+pid+'/live2d-generate',{revision:context().project.revision,name:name.slice(0,120),characterId:$('l2d-character').value,filename,resolution:Number($('l2d-resolution').value),steps:Number($('l2d-steps').value),seed:Number($('l2d-seed').value),layerModel:$('l2d-layer-model').value,depthModel:$('l2d-depth-model').value,groupOffload:$('l2d-offload').checked,autoDownload:$('l2d-download').checked});
      status(uiText('拆层任务已提交'));toast(uiText('See-through 拆层已加入队列'));await poll();return job;
    }finally{$('l2d-generate').disabled=false;}
  }
  async function poll(){
    if(!projectId||context().pane!=='live2d')return;const pid=projectId,jobs=await api('/jobs?projectId='+pid);if(pid!==projectId)return;
    const own=jobs.filter(j=>j.target==='live2d'),signature=JSON.stringify(own.map(j=>[j.id,j.status,j.error,j.modelId]));if(signature===jobStamp)return;jobStamp=signature;
    $('l2d-jobs').innerHTML=own.slice(0,10).map(j=>`<div class="l2d-job"><b>${esc(j.assetName)}</b><span>${({queued:'排队中',running:'拆层中',ready:'已完成',failed:'失败',cancelled:'已取消',interrupted:'待恢复'})[j.status]}</span>${j.status==='ready'?`<button data-open="${j.modelId}">打开编辑</button>`:['failed','cancelled','interrupted'].includes(j.status)?`<button data-retry="${j.id}">重试 / 恢复</button>`:`<button data-cancel="${j.id}">取消等待</button>`}${j.error?`<p>${esc(j.error)}</p>`:''}</div>`).join('');
    if(own.some(j=>j.status==='ready')){const p=await api('/projects/'+pid);if(pid===projectId&&p.revision>=context().project.revision){onProject(p);refresh(true);}}
  }
  function refresh(force=false){
    const p=context().project;if(!p||p.id!==projectId)return;
    const next=p.revision;if(stamp===next&&!force)return;stamp=next;
    $('l2d-model').innerHTML=uiMarkup('<option value="">新模型 / 尚未保存</option>')+(p.live2dModels||[]).filter(m=>!m.archivedAt).map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join('');$('l2d-model').value=modelId;
    const character=$('l2d-character').value;$('l2d-character').innerHTML=uiMarkup('<option value="">暂不关联</option>')+p.characters.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');$('l2d-character').value=character;
    $('l2d-remove').disabled=!modelId||loading||saving;$('l2d-removed').innerHTML=uiMarkup('<option value="">已删除模型</option>')+(p.live2dModels||[]).filter(m=>m.archivedAt).map(m=>'<option value="'+m.id+'">'+esc(m.name)+'</option>').join('');
    renderSources();
  }
  function render(){
    const c=context(),visible=c.pane==='live2d';host.hidden=!visible;document.body.classList.toggle('live2d-editing',visible);
    if(!visible){bridge()?.active(false);return;}
    if(projectId!==c.project.id){projectId=c.project.id;modelId='';sourceFile=null;metaDirty=false;stamp='';jobStamp='';$('l2d-name').value='';$('l2d-character').value='';$('l2d-static').value='';$('l2d-image').value='';$('l2d-source-name').textContent=uiText('生成完成后，点击队列中的「打开编辑」。');$('l2d-jobs').replaceChildren();renderSources();previewSource();mountFrame();}
    bridge()?.active(true);refresh();poll().catch(e=>status(e.message,true));
  }
  $('l2d-remove').onclick=safe(async()=>{if(!modelId||loading||saving)return;if(!confirm('将此动态模型从作品移除？PSD 与调整会保留，可以恢复。'))return;const p=await api('/projects/'+projectId+'/live2d-manage',{revision:context().project.revision,id:modelId});onProject(p);modelId='';metaDirty=false;mountFrame();refresh(true);toast(uiText('动态模型已移除，静态立绘保留'));});
  $('l2d-restore').onclick=safe(async()=>{if(loading||saving)throw Error('请等待当前模型操作完成');const id=$('l2d-removed').value;if(!id)return;onProject(await api('/projects/'+projectId+'/live2d-manage',{revision:context().project.revision,id,restore:true}));refresh(true);await open(id);toast(uiText('动态模型已恢复'));});
  $('l2d-refresh-sources').onclick=safe(refreshSources);
  $('l2d-save').onclick=safe(save);$('l2d-check').onclick=safe(check);$('l2d-generate').onclick=safe(generate);
  $('l2d-name').oninput=$('l2d-static').onchange=()=>{metaDirty=true;updateDirty();};
  $('l2d-character').onchange=()=>{const c=context().project.characters.find(c=>c.id===$('l2d-character').value);if(c?.portrait)$('l2d-static').value=c.portrait.filename;metaDirty=true;updateDirty();};
  $('l2d-model').onchange=safe(async()=>{const id=$('l2d-model').value;if(!id){$('l2d-model').value=modelId;bridge()?.open();return;}if(!checkDiscard()){$('l2d-model').value=modelId;return;}await open(id);});
  $('l2d-source').onchange=()=>{sourceFile=null;$('l2d-image').value='';previewSource();};
  $('l2d-image').onchange=()=>{sourceFile=$('l2d-image').files[0]||null;$('l2d-source').value='';previewSource();};
  $('l2d-jobs').onclick=safe(async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.open){if(checkDiscard())await open(b.dataset.open);}else{await api('/jobs/'+(b.dataset.retry||b.dataset.cancel)+'/'+(b.dataset.retry?'retry':'cancel'),{});await poll();}});
  setInterval(()=>poll().catch(()=>{}),2200);
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});
  return {save,render,refresh,canSwitchProject:()=>!saving&&!loading&&!bridge()?.loading()&&checkDiscard(),isDirty:dirty};
}
