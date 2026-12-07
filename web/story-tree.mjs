import {uiMarkup, uiText} from './ui-text.mjs';
import {createGraphBranchAuthoring} from './graph-branch.mjs';
import {createStoryRouting,storyNodeStyle} from './story-routing.mjs';
import {storyGraphHTML,mountGraphDrag,shotGroup,unpackTargets} from './story-graph.mjs';
import {resolveStage} from './staging.mjs';
import {EFFECT_TYPES} from './scene-effects.mjs';
import {episodeSelectionRanges} from './episode-selection.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function createStoryTree({host,context,api,onProject,seek,redraw,openModal,closeModal,toast,recovery,edit,beforeRestructure,onEpisode}){
 const expanded=new Set(),selected=new Set();let pid='',view='graph',positions={},camera={},graph,selectionMode=false,groupScope=null,parentCamera=null,savingRoute=false;
 if(!document.querySelector('link[href="/story-graph.css"]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/story-graph.css';document.head.append(link);}
 document.addEventListener('fullscreenchange',()=>{const button=host.querySelector('[data-graph-fullscreen]');if(button)button.textContent=document.fullscreenElement===host?uiText('退出全屏'):uiText('全屏画布');});
 const safe=fn=>async e=>{e?.preventDefault();const b=e?.currentTarget;if(b)b.disabled=true;try{await fn();}catch(error){toast(error.message,true);}finally{if(b?.isConnected)b.disabled=false;}};
 async function command(session,operation,extra={}){
   const c=context(),p=await api('/projects/'+c.project.id+'/story-manage',{revision:c.project.revision,sessionId:session.id,operation,...extra});
   onProject(p);const s=p.sessions.find(s=>s.id===session.id)||p.sessions[0],index=Math.max(0,s.frames.length-1);seek({sessionId:s.id,index,turnId:s.frames[index]?.id,lineIndex:0});redraw();render();closeModal();toast(uiText('故事树已更新，旧事件与恢复点保留'));
 }
 function batchTargets(){const targets=new Map();for(const node of host.querySelectorAll('[data-graph-node]'))if(selected.has(node.dataset.graphNode))for(const t of JSON.parse(node.dataset.graphTargets||'[]'))targets.set(t.sessionId+'/'+t.turnId,{sessionId:t.sessionId,turnId:t.turnId});return [...targets.values()];}
 function unpackSelection(){const c=context();return unpackTargets(c.project,batchTargets(),c,groupScope);}
 function createEpisode() {
   const project = context().project;
   const nodes = [...host.querySelectorAll('[data-graph-node]')]
     .filter(node => selected.has(node.dataset.graphNode))
     .map(node => JSON.parse(node.dataset.graphTargets || '[]'));
   const ranges = episodeSelectionRanges(project, nodes);
   if (!ranges.length) throw Error(uiText('请选择同一世界线上连续的镜头；可用 Ctrl 点选补齐中间镜头'));
   const preferred = ranges.find(range => range.sessionId === context().sessionId) || ranges[0];
   openModal(uiText('将选中镜头设为章节'), uiMarkup('<label class="field">章节名称<input id="graph-episode-title" maxlength="120" value="第 ')+((project.episodes?.length || 0) + 1)+' 章"></label>' +
     uiMarkup('<label class="field">世界线与范围<select id="graph-episode-range">') + ranges.map(range =>
       '<option value="'+esc(range.sessionId)+'"'+(range === preferred ? ' selected' : '')+'>'+esc(range.name)+' · 第 '+range.first+'–'+range.last+' 镜头（'+range.count+uiMarkup(' 个）</option>')).join('') +
     uiMarkup('</select></label><p class="form-note">保存后进入章节发布，可检查素材、冻结版本并导出。</p><button id="graph-episode-save" class="primary">保存章节并打开发布</button>'));
   document.getElementById('graph-episode-save').onclick = safe(async () => {
     const title = document.getElementById('graph-episode-title').value.trim();
     const sessionId = document.getElementById('graph-episode-range').value;
     if (!title) throw Error(uiText('请填写章节名称'));
     await beforeRestructure?.();
     const current = context().project;
     if (current.id !== project.id) throw Error(uiText('作品已切换，请重新框选'));
     const range = episodeSelectionRanges(current, nodes).find(item => item.sessionId === sessionId);
     if (!range) throw Error(uiText('镜头范围已改变，请重新框选'));
     const result = await api('/projects/'+current.id+'/episode-save', {
       revision: current.revision, title, sessionId, startTurnId: range.startTurnId, endTurnId: range.endTurnId
     });
     onProject(result.project);
     selected.clear();
     closeModal();
     redraw();
     render();
     onEpisode?.(result.episodeId);
     toast(uiText('章节已保存'));
   });
 }
 function selectionChanged(){const targets=batchTargets(),c=context();host.querySelector('[data-batch-count]').textContent=uiText('已选 ')+targets.length+uiText(' 个镜头');for(const key of ['properties','group','ungroup','episode']){const items=key==='ungroup'?unpackSelection():targets;host.querySelector('[data-batch-'+key+']').disabled=c.busy||items.length<(key==='group'?2:1)||(key==='ungroup'&&!items.some(t=>c.project.sessions.find(s=>s.id===t.sessionId)?.shotGroups?.some(g=>g.turnIds.includes(t.turnId))));}}
 function enterGroup(scope){const c=context(),opened=shotGroup(c.project,scope);if(!opened)return;parentCamera={...camera};groupScope=scope;camera={};selected.clear();selectionMode=false;closeModal();if(c.sessionId!==scope.sessionId||!opened.group.turnIds.includes(opened.session.frames[c.index]?.id)){const turnId=opened.targets[0]?.turnId;seek({sessionId:scope.sessionId,turnId,index:opened.session.frames.findIndex(f=>f.id===turnId),lineIndex:0});}render();graph?.fit();}
 function leaveGroup(){groupScope=null;camera=parentCamera||{};parentCamera=null;selected.clear();render();}
 function manageGroup(scope){const opened=shotGroup(context().project,scope);if(!opened)return;openModal(uiText('管理镜头组 · ')+opened.group.name,'<p>'+opened.targets.length+uiMarkup(' 个镜头，保留原对白、演出和分支。进入子图可逐个预览与编辑，拆包仅取消分组。</p><div class="form-actions"><button id="tree-enter-group">进入子图</button><button id="tree-unpack-group">拆包还原镜头</button></div>'));document.getElementById('tree-enter-group').onclick=()=>enterGroup(scope);document.getElementById('tree-unpack-group').onclick=safe(()=>applyBatch('ungroup',opened.targets));}
 async function applyBatch(operation,targets,extra={}){const id=context().project.id;await beforeRestructure?.();if(context().project.id!==id)throw Error(uiText('作品已切换'));const p=await api('/projects/'+id+'/story-batch',{revision:context().project.revision,targets,operation,...extra});onProject(p);selected.clear();closeModal();redraw();render();toast(uiText('已更新 ')+targets.length+uiText(' 个镜头；原剧情与内部演出保留'));}
 async function batchProperties(){
   const targets=batchTargets();if(!targets.length)return;const pid=context().project.id,library=await api('/assets');if(context().project.id!==pid)return;const items=library.items.filter(a=>a.references.some(r=>r.projectId===pid));
   const p=context().project,stages=targets.map(t=>{const s=p.sessions.find(s=>s.id===t.sessionId);return resolveStage(s.frames,s.frames.findIndex(f=>f.id===t.turnId),0,p.dialogueStyle,p.characters);}),actors=(stages[0]?.actors||[]).filter(a=>stages.every(s=>s.actors.some(x=>x.id===a.id)));
   const options=kind=>items.filter(a=>a.kind===kind).map(a=>'<option value="'+esc(a.id)+'">'+esc(a.organizations?.find(o=>o.projectId===pid)?.name||a.title)+'</option>').join('');
   const audio=(kind,label)=>'<section><label><input type="checkbox" data-batch-enable="'+kind+'"> '+label+uiMarkup('</label><label class="field">素材<select data-batch-asset="')+kind+'">'+options(kind)+uiMarkup('</select></label><label class="field">音量 %<input data-batch-volume="')+kind+'" type="number" min="0" max="100" value="'+(kind==='bgm'?40:55)+'"></label>'+(kind==='sfx'?uiMarkup('<label><input data-batch-loop type="checkbox" checked> 范围内循环，与背景音乐同时播放</label>'):'')+'</section>';
   openModal(uiText('批量镜头属性 · ')+targets.length+uiText(' 个镜头'),uiMarkup('<p>仅修改勾选的属性。连续镜头共享音频范围，跨镜头不重新开始；不连续选区分别播放。既有其他音效保留，新增背景音乐在选区内优先。</p>')+audio('bgm','背景音乐')+audio('sfx','环境音 / 音效')+uiMarkup('<section><label><input type="checkbox" data-batch-enable="effect"> 动画 / 转场</label><label class="field">效果<select id="batch-effect">')+Object.entries(EFFECT_TYPES).map(([key,v])=>'<option value="'+key+'">'+v.label+'</option>').join('')+uiMarkup('</select></label><label class="field">时长（秒）<input id="batch-duration" type="number" min="0.1" max="10" step="0.1" value="1"></label><label class="field">动画角色<select id="batch-actor"><option value="">转场无需角色</option>')+actors.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.label||p.characters.find(c=>c.id===a.characterId)?.name||a.id)+'</option>').join('')+uiMarkup('</select></label><p>转场替换原转场；角色动画替换同角色同类型效果，其余效果保留。</p></section><button id="batch-apply" class="primary">应用到选中镜头</button>'));
   document.getElementById('batch-apply').onclick=safe(async()=>{const properties=[];for(const kind of ['bgm','sfx'])if(document.querySelector('[data-batch-enable='+kind+']').checked)properties.push({type:'audio',kind,assetId:document.querySelector('[data-batch-asset='+kind+']').value,volume:Number(document.querySelector('[data-batch-volume='+kind+']').value)/100,loop:kind==='bgm'||document.querySelector('[data-batch-loop]').checked});if(document.querySelector('[data-batch-enable=effect]').checked)properties.push({type:'effect',effect:{type:document.getElementById('batch-effect').value,duration:Number(document.getElementById('batch-duration').value),actorId:document.getElementById('batch-actor').value}});if(!properties.length)throw Error(uiText('请勾选至少一个属性'));await applyBatch('properties',targets,{properties});});
 }
 function pack(){const targets=batchTargets();openModal(uiText('打包镜头组'),uiMarkup('<p>将 ')+targets.length+uiMarkup(' 个连续镜头折叠为一个节点，保留所有对白、配音、分支和转场。拆包后恢复内部镜头。</p><label class="field">镜头组名称<input id="batch-group-name" maxlength="100" value="镜头组"></label><button id="batch-pack">打包选中镜头</button>'));document.getElementById('batch-pack').onclick=safe(()=>applyBatch('group',targets,{name:document.getElementById('batch-group-name').value}));}
 async function saveGraph(project,body){
   await beforeRestructure?.();
   const current=context().project;
   if(current.id!==project.id)throw Error(uiText('作品已切换'));
   onProject(await api('/projects/'+current.id+'/story-graph',{revision:current.revision,...body}));
   closeModal();redraw();render();toast(uiText('节点编排已保存'));
 }
 const branchAuthoring=createGraphBranchAuthoring({host,context,api,beforeRestructure,recovery,openModal,
   apply(project,receipt,task,first){
     const current=context().project;
     if(current?.id!==project.id||current.revision>project.revision)return;
     onProject(project);
     if(first){
       const s=project.sessions.find(s=>s.id===receipt.resultSessionId),index=s?.frames.findIndex(f=>f.id===receipt.turnId)??-1;
       if(index>=0){
         if(groupScope){groupScope=null;camera=parentCamera||{};parentCamera=null;}
         if(task.place&&!receipt.replayed){
           positions[s.id+'/'+receipt.turnId]=task.position;
           recovery()?.write('story-graph-positions:'+project.id,positions);
         }
         view='graph';selected.clear();
         seek({sessionId:s.id,turnId:receipt.turnId,index,lineIndex:0});
       }
       if(document.getElementById('graph-branch-form'))closeModal();
       toast(receipt.replayed?uiText('已连接现有镜头'):uiText('分支镜头已连接，素材进度见画布'));
     }
     redraw();render();
     if(first){
       const target=host.querySelector('.story-graph-node.current'),viewport=host.querySelector('.story-graph-scroll');
       if(target&&viewport){
         const node=target.getBoundingClientRect(),area=viewport.getBoundingClientRect();
         if(node.left<area.left||node.right>area.right||node.top<area.top||node.bottom>area.bottom)graph?.center(target);
       }
     }
   }
 });
 function editAppearance(session,frame){
   const project=context().project,from={sessionId:session.id,turnId:frame?.id||null};
   const appearance=storyNodeStyle(project,from);
   openModal(uiText('节点外观 · ')+(frame?.scene.title||session.name),
     uiMarkup('<label class="field">自定义颜色<input id="graph-style-color" type="color" value="')+esc(appearance?.color||'#dcb986')+'"></label>'+
     '<label><input id="graph-style-default" type="checkbox"'+(appearance?.color?'':' checked')+uiMarkup('>使用镜头类型的默认颜色</label>')+
     uiMarkup('<label class="field">制作备注<textarea id="graph-style-note" maxlength="500" rows="4">')+esc(appearance?.note||'')+'</textarea></label>'+
     uiMarkup('<button id="graph-style-save" class="primary">保存外观与备注</button>'));
   const color=document.getElementById('graph-style-color'),useDefault=document.getElementById('graph-style-default');
   color.oninput=()=>{useDefault.checked=false;};
   document.getElementById('graph-style-save').onclick=safe(()=>saveGraph(project,{
     operation:'style',from,color:useDefault.checked?'':color.value,note:document.getElementById('graph-style-note').value}));
 }
 async function writeRoute(from,choice,operation,to){
   if(savingRoute)return;
   savingRoute=true;
   try{
     await saveGraph(context().project,{operation,from,choiceId:choice?.id??null,choiceLabel:choice?.label,to});
   }finally{savingRoute=false;}
 }
 function editRoute(from,choice=null){
   const project=context().project,routing=createStoryRouting(project);
   const result=choice?routing.choice(from,choice):routing.authored(from);
   const session=project.sessions.find(s=>s.id===from.sessionId),frame=session?.frames.find(f=>f.id===from.turnId);
   if(!frame)return;
   const sequence=!choice&&session.frames[session.frames.indexOf(frame)+1];
   const target=result?.target;
   const targetTitle=target?project.sessions.find(s=>s.id===target.sessionId)?.frames.find(f=>f.id===target.turnId)?.scene.title:!result?sequence?.scene.title:undefined;
   const state=targetTitle?'当前目标 · '+targetTitle:result?.kind==='unavailable'?'目标已移除或归档':result?.kind==='unlinked'?'已断开':'待连接';
   openModal(uiText('连线管理 · ')+(choice?.label||frame.scene.title),
     '<p class="form-note">'+esc(state)+'</p>'+
     uiMarkup('<div class="form-actions"><button id="graph-route-unlink">断开</button><button id="graph-route-reset">恢复自动连线</button></div>'));
   document.getElementById('graph-route-unlink').onclick=safe(()=>writeRoute(from,choice,'unlink'));
   document.getElementById('graph-route-reset').onclick=safe(()=>writeRoute(from,choice,'reset'));
 }
 function manage(session,frame){
   openModal(frame?uiText('管理镜头 · ')+frame.scene.title:uiText('管理世界线 · ')+session.name,
    uiMarkup('<p class="form-note">回退保留此镜头及之前内容，后续内容进入恢复点。删除镜头只移除此镜头；删除世界线包括其子分支。所有操作可恢复。</p>')+
    (frame?uiMarkup('<div class="form-actions"><button id="tree-fork">从此镜头后分叉</button><button id="tree-rollback">回退到此镜头</button><button id="tree-delete-turn">删除此镜头</button></div>'):uiMarkup('<label class="field">世界线名称<input id="tree-name" value="')+esc(session.name)+uiMarkup('" maxlength="100"></label><div class="form-actions"><button id="tree-rename">保存名称</button><button id="tree-clear">回退到开头</button><button id="tree-delete-branch">删除世界线及子分支</button></div>'))+
    uiMarkup('<div class="form-actions"><button id="tree-node-style">颜色与备注</button>')+(frame&&!frame.scene.ending?uiMarkup('<button id="tree-node-route">后续连线管理</button>'):'')+'</div>'+
    uiMarkup('<h3>恢复点</h3><div class="story-checkpoints">')+(session.checkpoints?.slice().reverse().map(c=>'<button data-restore-checkpoint="'+c.id+'">↶ '+esc(c.label)+' · '+esc(new Date(c.at).toLocaleString())+'</button>').join('')||uiMarkup('<p class="form-note">回退、删除镜头或恢复后会自动保留恢复点。</p>'))+'</div>');
   const $=id=>document.getElementById(id);
   $('tree-node-style').onclick=()=>editAppearance(session,frame);
   if($('tree-node-route'))$('tree-node-route').onclick=()=>editRoute({sessionId:session.id,turnId:frame.id});
   if(frame){$('tree-rollback').onclick=safe(()=>command(session,'rollback',{turnId:frame.id}));$('tree-delete-turn').onclick=safe(()=>command(session,'delete-turn',{turnId:frame.id}));$('tree-fork').onclick=safe(async()=>{const p=await api('/projects/'+context().project.id+'/fork',{revision:context().project.revision,sessionId:session.id,index:session.frames.findIndex(f=>f.id===frame.id),name:frame.scene.title.slice(0,90)+' · 分支'});onProject(p);const s=p.sessions.at(-1);expanded.add(s.id);seek({sessionId:s.id,turnId:s.frames.at(-1)?.id,index:Math.max(0,s.frames.length-1),lineIndex:0});closeModal();redraw();render();});}
   else{$('tree-rename').onclick=safe(()=>command(session,'rename',{name:$('tree-name').value}));$('tree-clear').onclick=safe(()=>command(session,'rollback',{turnId:null}));$('tree-delete-branch').onclick=safe(()=>command(session,'archive'));}
   document.querySelectorAll('[data-restore-checkpoint]').forEach(b=>b.onclick=safe(()=>command(session,'restore',{checkpointId:b.dataset.restoreCheckpoint})));
 }
 function render(){
   const c=context(),p=c.project;if(!p)return;
   if(pid!==p.id){pid=p.id;groupScope=null;parentCamera=null;selected.clear();expanded.clear();positions=recovery()?.read('story-graph-positions:'+pid)||{};camera=recovery()?.read('story-graph-camera:'+pid)||{};view=recovery()?.read('story-graph:'+pid)?.view||'graph';for(const id of recovery()?.read('story-tree:'+pid)?.expanded||[c.sessionId])expanded.add(id);}
   if(groupScope&&!shotGroup(p,groupScope)){groupScope=null;camera=parentCamera||{};parentCamera=null;}
   const opened=shotGroup(p,groupScope),layoutKey='story-graph-positions:'+pid+(opened?':group:'+opened.session.id+'/'+opened.group.id:''),layoutPositions=opened?(recovery()?.read(layoutKey)||{}):positions;
   const known=new Set(p.sessions.map(s=>s.id));
   function branch(s){return '<details data-story-branch="'+s.id+'"'+(expanded.has(s.id)?' open':'')+'><summary><span>⑂ '+esc(s.name)+'</span><small>'+s.frames.length+'</small><button data-story-manage="'+s.id+'" aria-label="管理世界线 '+esc(s.name)+'">⋯</button></summary><div class="story-tree-children">'+s.frames.map((f,index)=>'<div class="story-tree-row'+(s.id===c.sessionId&&index===c.index?' current':'')+'"><button data-story-seek="'+s.id+'/'+f.id+'"><span>'+String(index+1).padStart(2,'0')+'</span> '+esc(f.scene.title)+'</button><button data-story-node="'+s.id+'/'+f.id+'" aria-label="管理镜头 '+esc(f.scene.title)+'">⋯</button></div>').join('')+p.sessions.filter(x=>x.parentId===s.id).map(branch).join('')+'</div></details>';}
   host.innerHTML=uiMarkup('<div class="section-heading"><h3>分镜与世界线</h3><button data-story-current>管理当前世界线 / 恢复</button></div>')+'<div class="story-graph-toolbar"><button data-graph-view="graph" class="'+(view==='graph'?'active':'')+uiMarkup('">节点图</button><button data-graph-view="list" class="')+(view==='list'?'active':'')+uiMarkup('">列表</button><button data-graph-reset>自动排布</button><button data-graph-fit>查看全图</button><button data-graph-fullscreen>')+(document.fullscreenElement===host?uiText('退出全屏'):uiText('全屏画布'))+uiMarkup('</button><button data-graph-zoom-reset title="恢复 100% 缩放">100%</button><button data-graph-locate>定位当前节点</button><button data-graph-edit>编辑当前分镜</button><button data-graph-current>分叉 / 管理镜头</button><button data-graph-branch-task hidden></button></div>')+(view==='graph'?(opened?uiMarkup('<div class="story-group-path"><button data-group-back>← 返回上层</button><span>')+esc(opened.session.name)+' / '+esc(opened.group.name)+' · '+opened.targets.length+uiMarkup(' 个镜头</span></div>'):'')+storyGraphHTML(p,c,layoutPositions,{group:groupScope})+uiMarkup('<p class="story-graph-hint"><i class="graph-key next"></i>镜头后续 <i class="graph-key choice"></i>选项分支 · 拖同色圆点连线，待编排的蓝点拖到空白可生成分支 · 右键输出点管理</p>'):p.sessions.filter(s=>!known.has(s.parentId)).map(branch).join(''))+(p.archivedSessions?.length?uiMarkup('<details class="story-trash"><summary>已删除世界线（')+p.archivedSessions.length+'）</summary>'+p.archivedSessions.map(s=>'<button data-story-restore="'+s.id+'">恢复 '+esc(s.name)+'</button>').join('')+'</details>':'');
   const batch=document.createElement('div');batch.className='story-batch-toolbar';batch.hidden=view!=='graph';batch.innerHTML='<button data-batch-select aria-pressed="'+selectionMode+uiMarkup('">框选镜头</button><span data-batch-count></span><button data-batch-episode>设为章节</button><button data-batch-properties>添加批量属性</button><button data-batch-group>打包成组</button><button data-batch-ungroup>拆包还原镜头</button><button data-batch-clear>清除选择</button>');host.querySelector('.story-graph-toolbar').after(batch);
   host.querySelector('[data-batch-select]').onclick=()=>{selectionMode=!selectionMode;host.querySelector('[data-batch-select]').setAttribute('aria-pressed',String(selectionMode));};
   host.querySelector('[data-batch-episode]').onclick=safe(createEpisode);host.querySelector('[data-batch-properties]').onclick=safe(batchProperties);host.querySelector('[data-batch-group]').onclick=pack;host.querySelector('[data-batch-ungroup]').onclick=safe(()=>applyBatch('ungroup',unpackSelection()));host.querySelector('[data-batch-clear]').onclick=()=>{selected.clear();render();};
   host.querySelector('[data-group-back]')?.addEventListener('click',leaveGroup);
   host.querySelector('[data-graph-reset]').onclick=()=>{if(!opened)positions={};recovery()?.write(layoutKey,{});render();graph?.fit();};
   graph=mountGraphDrag(host,{positions:layoutPositions,camera,selected,onConnect:({from,choice,to})=>writeRoute(from,choice,'connect',to),onCreateBranch:drop=>branchAuthoring.create(drop,!groupScope),onPortMenu:editRoute,selectionMode:()=>selectionMode,onSelection:selectionChanged,onCamera:value=>{camera=value;if(groupScope)return true;return recovery()?.write('story-graph-camera:'+pid,value);},disabled:c.busy,onSave:value=>recovery()?.write(layoutKey,value),onError:message=>toast(message,true)});
   branchAuthoring.attachProject(p.id);
   const showGraph=()=>{if(view!=='graph'){view='graph';recovery()?.write('story-graph:'+pid,{view});render();}};
   host.querySelector('[data-graph-fit]').onclick=()=>{showGraph();graph?.fit();};
   const fullscreen=host.querySelector('[data-graph-fullscreen]');
   fullscreen.onclick=safe(async()=>{
     if(document.fullscreenElement===host){await document.exitFullscreen();return;}
     showGraph();
     await host.requestFullscreen();
     host.querySelector('.story-graph-scroll')?.focus({preventScroll:true});
   });
   fullscreen.hidden=!document.fullscreenEnabled;
   host.querySelector('[data-graph-zoom-reset]').onclick=()=>{showGraph();graph?.zoom(1);};
   function target(value){const [sid,fid]=value.split('/'),session=p.sessions.find(s=>s.id===sid);return {session,frame:session?.frames.find(f=>f.id===fid)};}
   function select(session,frame){if(!session)return;const f=frame||session.frames.at(-1);seek({sessionId:session.id,turnId:f?.id,index:Math.max(0,session.frames.indexOf(f)),lineIndex:0});render();}
   host.querySelectorAll('[data-graph-view]').forEach(b=>b.onclick=()=>{view=b.dataset.graphView;recovery()?.write('story-graph:'+pid,{view});render();});
   host.querySelectorAll('[data-graph-seek]').forEach(b=>{const node=b.closest('[data-graph-node]'),scope=node.dataset.graphGroup?{sessionId:node.dataset.groupSession,groupId:node.dataset.graphGroup}:null;
     b.onclick=()=>{if(scope){selected.clear();selected.add(node.dataset.graphNode);graph?.paintSelection();return;}const t=target(b.dataset.graphSeek);select(t.session,t.frame);};
     if(scope){b.title=uiText('单击选中，双击进入子图');b.ondblclick=e=>{e.preventDefault();enterGroup(scope);};}
   });
   host.querySelectorAll('[data-graph-manage]').forEach(b=>b.onclick=()=>{const node=b.closest('[data-graph-node]');if(node.dataset.graphGroup)return manageGroup({sessionId:node.dataset.groupSession,groupId:node.dataset.graphGroup});const t=target(b.dataset.graphManage);manage(t.session,t.frame);});
   host.querySelector('[data-graph-current]').onclick=()=>{const s=p.sessions.find(s=>s.id===c.sessionId);if(s)manage(s,s.frames[c.index]);};
   host.querySelector('[data-graph-edit]').onclick=()=>{const s=p.sessions.find(s=>s.id===c.sessionId),f=s?.frames[c.index];if(f){select(s,f);if(edit)edit();else manage(s,f);}};
   host.querySelector('[data-graph-edit]').disabled=!p.sessions.find(s=>s.id===c.sessionId)?.frames[c.index];
   host.querySelector('[data-graph-locate]').onclick=()=>{showGraph();graph?.center(host.querySelector('.story-graph-node.current')||host.querySelector('.route-current'));};
   host.querySelectorAll('[data-story-branch]').forEach(d=>d.ontoggle=()=>{if(d.open)expanded.add(d.dataset.storyBranch);else expanded.delete(d.dataset.storyBranch);recovery()?.write('story-tree:'+pid,{expanded:[...expanded]});});
   host.querySelector('[data-story-current]').onclick=()=>manage(p.sessions.find(s=>s.id===c.sessionId)||p.sessions[0]);
   host.querySelectorAll('[data-story-manage]').forEach(b=>b.onclick=e=>{e.preventDefault();manage(p.sessions.find(s=>s.id===b.dataset.storyManage));});
   for(const [attr,action] of [['storySeek',(s,f)=>{seek({sessionId:s.id,turnId:f.id,index:s.frames.indexOf(f),lineIndex:0});render();}],['storyNode',manage]])host.querySelectorAll('[data-'+attr.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())+']').forEach(b=>b.onclick=()=>{const [sid,fid]=b.dataset[attr].split('/'),s=p.sessions.find(s=>s.id===sid);action(s,s.frames.find(f=>f.id===fid));});
   if(c.busy)host.querySelectorAll('button').forEach(b=>b.disabled=true);
   host.querySelectorAll('[data-story-restore]').forEach(b=>b.onclick=safe(()=>command(p.archivedSessions.find(s=>s.id===b.dataset.storyRestore),'restore-branch')));
 }
 return {render};
}
