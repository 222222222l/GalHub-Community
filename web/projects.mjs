import {uiMarkup, uiText} from './ui-text.mjs';
import {projectContent} from './project-content.mjs';
import {openWebgalPublish} from './webgal-editor.mjs';
const $ = id => document.getElementById(id);
const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const kinds = {background:'场景背景',portrait:'角色立绘',bgm:'背景音乐',sfx:'声音效果',voice:'对白配音',ui:'游戏 UI'};
const size = n => (n/1024/1024).toFixed(1)+' MiB';
export function createProjectManager({context,api,openModal,closeModal,toast,refreshBoot,loadProject,onProject,redraw,refreshAssets,createProject,openNativeExport}) {
  let busy=false;
  function guard(fn){return async e=>{if(busy)return;busy=true;const b=e?.currentTarget;if(b?.tagName==='BUTTON')b.disabled=true;try{await fn(e);}catch(error){toast(error.message,true);}finally{busy=false;if(b?.isConnected)b.disabled=false;}};}
  function available(){if(context().busy)throw Error(uiText('请等待当前剧情保存完成后再切换或管理项目'));}
  async function changed(p){if(context().project?.id===p.id){onProject(p);redraw();}await refreshBoot();}
  async function switchTo(id){available();await loadProject(id);closeModal();}
  async function download(id,action,name,sessionId){
    const r=await fetch('/api/projects/'+id+'/'+action+(sessionId?'?sessionId='+encodeURIComponent(sessionId):''));
    if(!r.ok){const e=await r.json();throw Error(e.error||uiText('导出失败'));}
    const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast(uiText('已导出：')+name);
  }
  async function open(){
    available();await refreshBoot();let query='',archived=false;
    openModal(uiText('项目管理'),uiMarkup('<section class="project-manager"><div class="pm-toolbar"><button id="pm-new" class="primary">＋ 新建项目</button><button id="pm-import">导入工程包</button><button id="pm-transfer">跨项目素材</button></div><div class="pm-toolbar"><input id="pm-search" type="search" aria-label="搜索项目" placeholder="搜索作品名… Enter 打开首个结果"><label class="pm-checkbox"><input id="pm-archived" type="checkbox">归档项目</label></div><p class="form-note">Ctrl / ⌘ K 快速打开。切换时保留各项目的编辑位置和草稿。归档不会删除素材或取消生成任务。</p><div id="pm-list"></div></section>'));
    const draw=()=>{
      const projects=context().boot.projects.filter(p=>!!p.archivedAt===archived&&p.title.toLowerCase().includes(query.toLowerCase()));
      $('pm-list').innerHTML=projects.map(p=>'<article class="pm-card" data-project="'+p.id+'"><div class="pm-card-info"><h3>'+esc(p.pinned?'★ '+p.title:p.title)+(p.id===context().project?.id?uiMarkup('<span class="badge">当前项目</span>'):'')+'</h3><p>'+p.sessions+' 条世界线 · '+p.scenes+' 个镜头 · '+p.characters+' 个角色 · '+p.assets+uiMarkup(' 项入库素材</p><small>更新于 ')+esc(new Date(p.updatedAt).toLocaleString())+uiMarkup('</small></div><div class="pm-card-actions"><button data-pm="open" class="primary">打开</button><button data-pm="rename">改名</button><button data-pm="duplicate">复制</button><button data-pm="pin">')+(p.pinned?'取消置顶':'置顶')+uiMarkup('</button><button data-pm="export">导出</button><button data-pm="archive">')+(p.archivedAt?'恢复':'归档')+'</button></div></article>').join('')||uiMarkup('<p class="empty">没有匹配的项目。可以新建作品，或导入完整工程包。</p>');
    };
    $('pm-search').oninput=e=>{query=e.target.value;draw();};
    $('pm-search').onkeydown=e=>{if(e.key==='Enter'){$('pm-list').querySelector('[data-pm="open"]')?.click();}};
    $('pm-archived').onchange=e=>{archived=e.target.checked;draw();};
    $('pm-new').onclick=guard(()=>{available();createProject();});$('pm-import').onclick=guard(openImport);$('pm-transfer').onclick=guard(openTransfer);
    $('pm-list').onclick=guard(async e=>{
      const button=e.target.closest('[data-pm]');if(!button)return;available();
      const p=context().boot.projects.find(p=>p.id===button.closest('[data-project]').dataset.project),action=button.dataset.pm;
      if(action==='open')return switchTo(p.id);
      if(action==='export')return openExport(await api('/projects/'+p.id));
      if(action==='rename'||action==='duplicate'){
        openModal(action==='rename'?uiText('修改作品名'):uiText('复制完整项目'),uiMarkup('<label class="field">作品名<input id="pm-title" maxlength="120" value="')+esc(action==='rename'?p.title:p.title.slice(0,115)+' · 副本')+'"></label><p class="form-note">'+(action==='rename'?uiText('修改项目名称，保留故事和素材。'):uiText('复制全部世界线、设定、角色、UI 和素材目录；来源项目保持原样。'))+'</p><div class="form-actions"><button id="pm-save" class="primary">'+(action==='rename'?uiText('保存名称'):uiText('创建副本并打开'))+'</button></div>');
        $('pm-save').onclick=guard(async()=>{const result=await api('/projects/'+p.id+'/'+(action==='rename'?'manage':'duplicate'),{revision:p.revision,title:$('pm-title').value});await changed(result);if(action==='duplicate')await switchTo(result.id);else await open();toast(action==='rename'?uiText('项目已改名'):uiText('副本已创建'));});$('pm-title').focus();return;
      }
      const patch=action==='pin'?{pinned:!p.pinned}:{archived:!p.archivedAt};
      const result=await api('/projects/'+p.id+'/manage',{revision:p.revision,...patch});await changed(result);
      if(patch.archived&&context().project?.id===p.id){const next=context().boot.projects.find(q=>!q.archivedAt);if(next)await loadProject(next.id);}
      draw();toast(action==='pin'?uiText('置顶设置已保存'):patch.archived?uiText('项目已归档，可在归档列表恢复'):uiText('项目已恢复'));
    });draw();$('pm-search').focus();
  }
  async function openExport(project=context().project){
    available();if(!project)throw Error(uiText('请先打开一个项目'));
    const id=project.id,sessionId=project.id===context().project?.id?context().sessionId:project.sessions[0].id;
    openModal(uiText('导出 · ')+project.title,uiMarkup('<section class="project-manager"><div class="pm-export-option"><h3>完整工程包 <span class="badge">推荐备份与迁移</span></h3><p>全部世界线、事件、世界书、角色、UI、素材目录、历史素材和引用字体，可重新导入并继续编辑。</p><button id="pm-export-package" class="primary">下载完整工程 .galgame</button></div><div class="pm-export-option"><h3>可游玩游戏 HTML</h3><p>导出所选世界线的独立游戏，包含画面与声音。可直接打开游玩。</p><label class="field">世界线<select id="pm-export-session">')+project.sessions.map(s=>'<option value="'+s.id+'"'+(s.id===sessionId?' selected':'')+'>'+esc(s.name)+'</option>').join('')+uiMarkup('</select></label><button id="pm-export-html">下载游戏 HTML</button></div><details class="pm-export-option"><summary>其他格式</summary><p>兼容工程 ZIP：所选世界线的交换格式，不可作为本站完整备份。事件 JSON：不含素材，恢复依赖原工作区文件。</p><button id="pm-export-compat">兼容工程 ZIP</button> <button id="pm-export-json">事件备份 JSON</button></details><p class="form-note">先应用需要保留的剧本、舞台和 UI 草稿。工程包不包含连接设置、密钥、生成模型或排队任务；资源总量上限 512 MiB。</p></section>'));
    const content=projectContent(project),htmlButton=$('pm-export-html');
    if(content.kind==='source'){htmlButton.closest('.pm-export-option').innerHTML=uiMarkup('<h3>发布网页游戏</h3><p>当前场景剧情打包为网页 ZIP，包含运行时与资源；解压后启动或部署即可游玩。</p><button id="pm-publish-source">发布游戏</button>');}
    else if(content.kind==='mixed'){htmlButton.closest('.pm-export-option').insertAdjacentHTML('beforeend',uiMarkup('<p>此 HTML 使用镜头剧情。工程同时保留了独立的导入场景，两份内容分别发布。</p><button id="pm-publish-source">发布导入的场景剧情</button>'));}
    $('pm-publish-source')?.addEventListener('click',guard(async()=>{closeModal();await openWebgalPublish({api,project});}));
    for(const [suffix,action,extension] of [['package','export-package','.galgame'],['html','export','.html'],['compat','export-original','.zip'],['json','backup','.json']])if($('pm-export-'+suffix))$('pm-export-'+suffix).onclick=guard(async()=>{toast(uiText('正在整理导出文件…'));await download(id,action,project.title+extension,$('pm-export-session')?.value||sessionId);});
    if($('pm-export-html')&&openNativeExport)$('pm-export-html').onclick=()=>openNativeExport(project,$('pm-export-session').value);
  }
  async function upload(file,inspect,title){
    const response=await fetch('/api/project-import'+(inspect?'/inspect':'?title='+encodeURIComponent(title)),{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Studio-Token':context().boot.token},body:file});
    let data;try{data=await response.json();}catch{throw Error(uiText('工程包上传失败，请检查服务连接'));}if(!response.ok)throw Error(data.error||uiText('导入失败'));return data;
  }
  async function openImport(){
    available();openModal(uiText('导入项目'),uiMarkup('<section class="project-manager"><p>选择本站完整工程包（.galgame），或旧版事件备份 JSON。导入将创建独立的新项目。</p><label class="field">工程文件<input id="pm-file" type="file" accept=".galgame,.json,.gz"></label><div id="pm-import-summary" role="status">文件上限 512 MiB。请选择文件进行完整性预检。</div><label class="field">导入后的作品名<input id="pm-import-title" maxlength="120" disabled></label><div class="form-actions"><button id="pm-import-submit" class="primary" disabled>导入并打开</button></div></section>'));
    let file=null,sequence=0;const summaryNode=$('pm-import-summary');
    $('pm-file').onchange=async e=>{
      const current=++sequence;file=null;const chosen=e.target.files[0];$('pm-import-submit').disabled=true;$('pm-import-title').disabled=true;
      if(!chosen)return;$('pm-import-summary').textContent=uiText('正在检查工程和素材…');
      try{if(chosen.size>512*1024*1024)throw Error(uiText('工程包超过 512 MiB'));const result=await upload(chosen,true);if(current!==sequence||!summaryNode.isConnected)return;
        file=chosen;$('pm-import-title').value=result.title;$('pm-import-title').disabled=false;
        const plugins=result.gameplayPlugins||[];
        const required=plugins.map(p=>'<li>'+esc(p.name)+' v'+esc(p.version)+' · '+p.bindings+' 处绑定 · '+(p.ready?'已就绪':'缺少所需版本或能力')+'</li>').join('');
        const dependencies=required?uiMarkup('<p>工程绑定的玩法插件</p><ul>')+required+'</ul>'+
          (plugins.some(p=>!p.ready)?uiMarkup('<p>可以先导入工程。要预览或发布使用这些玩法的镜头，请在工坊安装对应版本。</p>'):''):'';
        $('pm-import-summary').innerHTML='<div class="pm-summary"><b>'+esc(result.title)+'</b><p>'+result.sessions+' 条世界线 · '+result.scenes+' 个镜头 · '+result.characters+uiMarkup(' 个角色<br>')+result.assets+' 个素材 · '+result.fonts+' 个字体 · '+size(result.bytes)+'</p>'+dependencies+uiMarkup('<p>完整性校验通过。')+result.warnings.map(esc).join(' ')+'</p></div>';$('pm-import-submit').disabled=false;
      }catch(error){if(current===sequence&&summaryNode.isConnected)$('pm-import-summary').textContent=error.message;}
    };
    $('pm-import-submit').onclick=guard(async()=>{if(!file)return;available();const title=$('pm-import-title').value;toast(uiText('正在写入工程和素材…'));const p=await upload(file,false,title);await refreshBoot();await switchTo(p.id);await refreshAssets();toast(uiText('已导入「')+p.title+uiText('」，原项目保持原样'));});
  }
  async function openTransfer(){
    available();const target=context().project;if(!target)throw Error(uiText('请先打开接收素材的项目'));
    const data=await api('/assets'),sources=data.projects.filter(p=>p.id!==target.id);
    openModal(uiText('跨项目素材 → ')+target.title,uiMarkup('<section class="project-manager"><p>将选中素材收进「')+esc(target.title)+uiMarkup('」的素材目录，之后可用于编排。来源素材和当前镜头保持原样。</p><div class="form-grid"><label class="field">来源项目<select id="pm-source">')+sources.map(p=>'<option value="'+p.id+'">'+esc(p.title)+'</option>').join('')+uiMarkup('</select></label><label class="field">放入目标目录<select id="pm-destination"><option value="common">common · 共用素材</option>')+(target.assetChapters||[]).map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('')+uiMarkup('</select></label></div><div class="pm-toolbar"><input id="pm-asset-search" type="search" aria-label="搜索来源素材" placeholder="搜索素材名称或提示词"><select id="pm-kind" aria-label="素材类型"><option value="all">全部类型</option>')+Object.entries(kinds).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+uiMarkup('</select></div><div class="pm-toolbar"><button id="pm-select-all">全选当前结果</button><button id="pm-clear">清空选择</button><span id="pm-selected"></span></div><div id="pm-assets" class="pm-assets"></div><div class="form-actions"><button id="pm-copy" class="primary" disabled>复制到当前项目</button></div><p class="form-note">重复素材自动跳过并保留已有名称与目录；同名的不同素材自动编号。每批最多 500 项。</p></section>'));
    let selected=new Set(),visible=[];
    const count=()=>{$('pm-selected').textContent=uiText('已选 ')+selected.size+uiText(' 项');$('pm-copy').disabled=!selected.size;};
    const draw=()=>{
      const source=$('pm-source').value,query=$('pm-asset-search').value.toLowerCase(),kind=$('pm-kind').value;
      visible=data.items.filter(a=>a.references.some(r=>r.projectId===source)).map(a=>({...a,title:a.organizations?.find(o=>o.projectId===source)?.name||a.title})).filter(a=>(kind==='all'||kind===a.kind)&&[a.title,a.prompt].join(' ').toLowerCase().includes(query));
      $('pm-assets').innerHTML=visible.map(a=>{const exists=target.libraryAssets?.some(b=>b.kind===a.kind&&b.asset.filename===a.asset.filename);return '<article class="pm-asset"><label class="pm-checkbox"><input type="checkbox" data-pm-asset="'+esc(a.id)+'"'+(selected.has(a.id)?' checked':'')+'><strong>'+esc(a.title)+'</strong></label>'+(a.asset.mime.startsWith('image/')?'<img loading="lazy" src="'+esc(a.asset.url)+'" alt="'+esc(a.title)+'">':'<audio controls preload="none" src="'+esc(a.asset.url)+'"></audio>')+'<small>'+esc(kinds[a.kind])+(exists?' · 目标已收录':'')+'</small></article>';}).join('')||uiMarkup('<p class="empty">没有可调配的素材。先在其他项目生成或导入素材。</p>');count();
    };
    $('pm-source').onchange=()=>{selected.clear();draw();};$('pm-kind').onchange=draw;$('pm-asset-search').oninput=draw;
    $('pm-assets').onchange=e=>{const id=e.target.dataset.pmAsset;if(!id)return;e.target.checked?selected.add(id):selected.delete(id);count();};
    $('pm-select-all').onclick=()=>{visible.slice(0,500).forEach(a=>selected.add(a.id));draw();};$('pm-clear').onclick=()=>{selected.clear();draw();};
    $('pm-copy').onclick=guard(async()=>{available();if(context().project.id!==target.id)throw Error(uiText('目标项目已切换，请重新打开素材调配'));const folder=$('pm-destination').value;const result=await api('/projects/'+target.id+'/assets-copy',{revision:target.revision,sourceProjectId:$('pm-source').value,assetIds:[...selected],scope:folder==='common'?'common':'chapter',chapterId:folder==='common'?null:folder});await changed(result.project);await refreshAssets();closeModal();toast(uiText('已复制 ')+result.copied.length+uiText(' 项素材，跳过 ')+result.skipped.length+uiText(' 项重复素材'));});draw();
  }
  return {open,openExport,openImport,openTransfer};
}
