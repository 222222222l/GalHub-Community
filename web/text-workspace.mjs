import {uiMarkup, uiText} from './ui-text.mjs';
import {chapterSections} from './chapters.mjs';
import {foldSection} from './panel-folds.mjs';
import {createWebgalEditor} from './webgal-editor.mjs';
import {createWorkspaceSplitter,createGraphSplitter} from './workspace-splitter.mjs';
import {audioAssetVolume} from './staging.mjs';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const rowKey=r=>r.sessionId+'/'+r.turnId+'/'+r.lineIndex;
const target=r=>({turnId:r.turnId,lineIndex:r.lineIndex,lineText:r.line.text,speaker:r.line.speaker});
const audioKinds={bgm:'背景音乐',sfx:'音效'};
export function createTextWorkspace({onEpisode,beforeRestructure,voiceVolumes,saves,context,api,onProject,redraw,seek,voice,languages,legacyAudio,effects,editShot,addCharacter,openPane,openModal,closeModal,toast,art,generateAsset,recovery}){
 let projectId='',branch='',query='',language='',anchor='',end='',stamp='',layout=recovery()?.read('text-layout')?.value||'auto';
 const host=document.createElement('section');host.id='text-workspace';host.setAttribute('aria-label',uiText('全文与音频属性'));
 document.querySelector('.workspace').insertBefore(host,document.querySelector('.workspace>main'));document.body.classList.add('text-workspace-open');
 host.innerHTML=uiMarkup('<header class="text-workspace-head"><div><span class="eyebrow">SCRIPT &amp; DIRECTING</span><h2>剧本与分镜 <span id="script-total"></span></h2></div><div class="text-head-actions"><button id="text-add-char" title="新增登场角色">＋ 角色</button><button id="text-languages">多语版本</button><button id="text-create" class="primary">＋ 手写镜头</button></div></header><div class="script-filters"><select id="text-branch" aria-label="文本世界线"></select><select id="text-language" aria-label="显示语言"><option value="">默认原文</option><option value="zh">中文稿</option><option value="en">English</option><option value="ja">日本語</option></select><input id="text-query" type="search" placeholder="搜索台词或说话人…" aria-label="搜索全文"></div><div class="script-guide"><div id="workflow-stepper" class="workflow-stepper" aria-label="四步创作进度引导"></div><button id="text-locate" title="滚动到当前预览句">定位当前句</button></div><div id="script-document" tabindex="0" aria-label="按章节排列的全文"></div><section id="text-properties" aria-label="选区音频属性"></section><details id="text-composer"><summary>✦ AI 辅助续写（可选 · 未接模型可忽略）</summary></details>');
 const treeHost=document.createElement('section');treeHost.className='story-tree';treeHost.id='story-tree';host.querySelector('.script-filters').before(treeHost);let storyTree;treeHost.hidden=true;if(context().boot.capabilities?.studioEditing)import('./story-tree.mjs').then(({createStoryTree})=>{storyTree=createStoryTree({onEpisode,beforeRestructure,host:treeHost,context,api,onProject,seek:r=>{branch=r.sessionId;anchor=end='';seek(r);render(true);},redraw,openModal,closeModal,toast,recovery,edit:()=>{if(editShot)editShot(context().index,context().line);else{document.querySelector('[data-pane=data]')?.click();$('edit-title')?.focus();}}});treeHost.hidden=false;storyTree.render();graphSplitter.refresh();}).catch(e=>toast(uiText('故事树加载失败：')+e.message,true));
 const graphSplitter=createGraphSplitter({workspace:host,first:treeHost,second:$('script-document'),read:()=>recovery()?.read('graph-text-split'),write:value=>recovery()?.write('graph-text-split',value)});
 $('text-composer').append(document.querySelector('.interaction'));
 const main=document.querySelector('.workspace>main');main.insertAdjacentHTML('afterbegin',uiMarkup('<header class="visual-workspace-head"><div><span class="eyebrow">STAGE MONITOR</span><h2>舞台监视器</h2></div><label>分栏 <select id="workspace-layout" aria-label="编辑器两栏布局"><option value="auto">自动</option><option value="horizontal">左右</option><option value="vertical">上下</option></select></label></header>'));
 document.querySelector('.playback-toolbar').insertAdjacentHTML('afterend',uiMarkup('<div class="visual-attributes"><button data-quick-stage title="为当前镜头放置背景、立绘与调整站位">▣ 编排本幕舞台</button><button data-quick-edit-shot title="直接修改当前镜头的台词、说话人与选项">✎ 编辑本幕台词</button><button data-art-property="ui" title="套用界面质感预设与定制菜单">◫ 界面皮肤</button></div>'));
 const sidebar=document.querySelector('.sidebar'),inspector=document.querySelector('.inspector'),workspace=document.querySelector('.workspace');
 workspace.id='studio-workspace';main.id='visual-workspace';
 const splitter=createWorkspaceSplitter({workspace,first:host,second:main,read:()=>recovery()?.read('workspace-split'),write:value=>recovery()?.write('workspace-split',value)});
 const tools=document.createElement('section');tools.id='visual-tools';tools.innerHTML=uiMarkup('<h3 id="visual-tools-title">制作工具与镜头设置</h3><div class="visual-tools-grid"></div>');tools.querySelector('div').append(document.querySelector('.sidebar'),document.querySelector('.inspector'));main.append(tools);
 const previewPane=document.createElement('section');previewPane.id='visual-preview-pane';previewPane.setAttribute('aria-label',uiText('游戏画面预览'));
 const toolsPane=document.createElement('section');toolsPane.id='visual-edit-pane';toolsPane.setAttribute('aria-label',uiText('素材与制作工具'));
 const stageViewport=document.createElement('div');stageViewport.id='stage-viewport';
 const head=main.querySelector('.visual-workspace-head'),toolbar=main.querySelector('.canvas-toolbar');
 const layoutLabel=head.querySelector('label');head.insertBefore(toolbar,layoutLabel);
 const layoutFold=foldSection(head,[layoutLabel],'workspace-layout',uiText('布局'));layoutFold.classList.add('compact-fold');
 previewPane.append(head);
 stageViewport.append($('stage'));previewPane.append(stageViewport,main.querySelector('.playback-toolbar'));
 const controls=document.createElement('div');controls.id='preview-controls';
 for(const selector of ['.visual-attributes','.dialogue-layout-tools']){const e=main.querySelector(selector);if(e)controls.append(e);}
 previewPane.append(controls);
 const dialogue=controls.querySelector('.dialogue-layout-tools');
 if(dialogue){const fold=foldSection(controls,[dialogue],'preview-dialogue',uiText('对白与按钮'));fold.classList.add('compact-fold');fold.querySelector('.panel-fold-body').addEventListener('click',e=>{if(e.target.closest('button'))fold.open=false;});}
 const history=main.querySelector('.timeline');
 const historyFold=foldSection(main,[history],'scene-history','故事轨迹');historyFold.id='scene-history';
 for(const selector of ['.editor-modebar','#stage-tools','#asset-studio','#visual-tools','#scene-history']){const element=main.querySelector(selector);if(element)toolsPane.append(element);}
 main.append(previewPane,toolsPane);
 const previewSplitter=createGraphSplitter({workspace:main,first:previewPane,second:toolsPane,id:'preview-tools-divider',className:'preview-split-enabled',firstVar:'--preview-fr',secondVar:'--tools-fr',firstLabel:'游戏预览',secondLabel:'素材与制作工具',defaultRatio:.55,minFirst:260,minSecond:120,read:()=>recovery()?.read('preview-tools-split'),write:value=>recovery()?.write('preview-tools-split',value)});
 for(const id of ['dialogue-voice-button','replay-voice-button','dialogue-texts-button','line-audio-button'])$(id)?.remove();
 $('workspace-layout').value=layout;applyLayout();$('workspace-layout').onchange=e=>{layout=e.target.value;recovery()?.write('text-layout',{value:layout});applyLayout();};
 function applyLayout(){document.body.dataset.workspaceLayout=layout;splitter.refresh();}
 const safe=fn=>async e=>{const b=e?.currentTarget;if(b)b.disabled=true;try{await fn(e);}catch(error){toast(error.message,true);}finally{if(b?.isConnected)b.disabled=false;}};
 $('text-add-char').onclick=()=>{if(addCharacter)addCharacter();};
 $('text-languages').onclick=safe(languages);$('text-create').onclick=()=>webgal.active()?webgal.newScene():$('manual-button').click();$('text-query').oninput=e=>{query=e.target.value;render(true);};$('text-language').onchange=e=>{language=e.target.value;render(true);};
 $('text-branch').onchange=e=>{branch=e.target.value;anchor=end='';render(true);};$('text-locate').onclick=()=>{$('script-document').querySelector('.is-current')?.scrollIntoView({block:'center',behavior:'smooth'});};
 document.querySelector('[data-quick-stage]')?.addEventListener('click',()=>{if(openPane)openPane('stage');else art('stage');});
 document.querySelector('[data-quick-edit-shot]')?.addEventListener('click',()=>{const c=context();if(!c.frames.length)return $('manual-button').click();if(editShot)editShot(c.index,c.line);});
 document.querySelectorAll('[data-art-property]').forEach(b=>b.onclick=()=>{art(b.dataset.artProperty);tools.open=true;$('asset-studio')?.scrollIntoView({block:'nearest'});});
 function allRows(){return context().project?.sessions.flatMap(s=>s.frames.flatMap((f,index)=>f.scene.lines.map((line,lineIndex)=>({sessionId:s.id,sessionName:s.name,turnId:f.id,index,lineIndex,line,frame:f}))))||[];}
 const webgal=createWebgalEditor({host,context,api,onProject,redraw,recovery,saves,toast});
 function rows(){return allRows().filter(r=>(!branch||r.sessionId===branch)&&(!query||[r.line.text,...Object.values(r.frame.texts?.[r.lineIndex]?.variants||{})].join(' ').toLowerCase().includes(query.toLowerCase())));}
 function selection(){const all=allRows(),a=all.findIndex(r=>rowKey(r)===anchor),b=all.findIndex(r=>rowKey(r)===end);if(a<0||b<0)return [];const list=all.slice(Math.min(a,b),Math.max(a,b)+1);return list.every(r=>r.sessionId===list[0].sessionId)?list:[];}
 function regions(){return context().project?.sessions.flatMap(s=>s.frames.flatMap(f=>(f.audioRegions||[]).map(r=>({...r,sessionId:s.id}))))||[];}
 function includes(region,row){return region.sessionId===row.sessionId&&region.targets.some(t=>t.turnId===row.turnId&&t.lineIndex===row.lineIndex);}
 function select(a,b=a){if(a.sessionId!==b.sessionId)throw Error(uiText('请在同一世界线内选择连续文本'));anchor=rowKey(a);end=rowKey(b);seek(a);render(true);}
 function update(p){if(context().project.id===p.id){onProject(p);redraw();render(true);}}
 function render(force=false){
  const c=context();if(!c.project)return;
  webgal.render();
  $('scene-history').hidden=true;
  tools.classList.toggle('single-tool-column',c.pane==='story');
  // UI authoring owns its sidebar and inspector; keep script layout out of its grid.
  const uiMode=c.pane==='ui',parent=uiMode?workspace:tools.querySelector('.visual-tools-grid');
  if(sidebar.parentElement!==parent)parent.append(sidebar,inspector);
  const dedicated=['assets','workflows','data'].includes(c.pane);
  host.hidden=c.mode==='live'||uiMode||c.pane==='live2d'||dedicated;previewPane.hidden=dedicated;
  if(c.pane==='assets')toolsPane.prepend(tools);else toolsPane.append(tools);
  previewSplitter.refresh();splitter.setEnabled(!host.hidden);$('preview-tools-divider').hidden=host.hidden;if(!host.hidden)previewSplitter.refresh();
  $('visual-tools-title').textContent=({story:uiText('角色设定与世界书'),assets:'素材目录',stage:'舞台构图与图层',data:'玩法与数值机制',workflows:'生成工作流设置'})[c.pane]||uiText('制作工具与镜头设置');
  $('text-create').textContent=webgal.active()?uiText('＋ 场景'):uiText('＋ 手写镜头');$('text-languages').hidden=webgal.active();$('text-add-char').hidden=webgal.active();
  if($('workflow-stepper')&&!webgal.active()){
    const charCount=c.project.characters.length,shotCount=c.frames.length;
    const bgShots=c.frames.filter(f=>f.composition?.background||f.assets?.background||f.assets?.cg).length;
    const uiPreset=c.project.gameUI?.designPresetId;
    const nextStep=!charCount?1:!shotCount?2:bgShots<shotCount?3:4;
    $('workflow-stepper').innerHTML=[
      {step:1,done:charCount>0,label:uiText('① 角色'),meta:charCount?charCount+uiText(' 人'):'待创建',action:'char'},
      {step:2,done:shotCount>0,label:uiText('② 分镜'),meta:shotCount?shotCount+uiText(' 幕'):uiText('手写首幕'),action:'shot'},
      {step:3,done:shotCount>0&&bgShots>0,label:uiText('③ 舞台'),meta:shotCount?bgShots+'/'+shotCount+' 配景':uiText('待编排'),action:'stage'},
      {step:4,done:!!uiPreset||!!c.project.gameUI?.screens?.title?.elements?.length,label:uiText('④ 界面'),meta:uiPreset||uiText('定制/导出'),action:'ui'}
    ].map(s=>'<button type="button" class="step-pill'+(s.done?' is-done':'')+(s.step===nextStep?' is-next':'')+'" data-step-action="'+s.action+'"><b>'+s.label+'</b><small>'+esc(s.meta)+'</small></button>').join('');
    $('workflow-stepper').querySelectorAll('[data-step-action]').forEach(b=>b.onclick=()=>{
      const act=b.dataset.stepAction;
      if(act==='char'&&addCharacter)addCharacter();
      else if(act==='shot')$('manual-button').click();
      else if(act==='stage'&&openPane)openPane('stage');
      else if(act==='ui'&&openPane)openPane('ui');
    });
  }
  if(webgal.active()){$('script-total').textContent=webgal.content().sourceScenes+uiText(' 场景');return;}
  storyTree?.render();
  if(projectId!==c.project.id){projectId=c.project.id;branch=c.sessionId;query='';anchor=end='';$('text-query').value='';stamp='';}
  if(branch&&!c.project.sessions.some(s=>s.id===branch))branch=c.sessionId;
  const current=c.frames[c.index],currentKey=[c.sessionId,current?.id,c.line].join('/');if(!anchor&&current)anchor=end=currentKey;
  if(c.mode==='live')$('text-composer').open=true;
  const signature=[projectId,c.project.revision,branch,query,language,anchor,end].join('|');
  if(!force&&stamp===signature){syncPosition();return;}stamp=signature;
  $('text-branch').innerHTML=uiMarkup('<option value="">所有世界线</option>')+c.project.sessions.map(s=>'<option value="'+s.id+'"'+(branch===s.id?' selected':'')+'>'+esc(s.name)+'</option>').join('');
  const list=rows(),selected=new Set(selection().map(rowKey)),allRegions=regions(),scroll=$('script-document').scrollTop;let previous='',previousChapter='';
  $('script-total').textContent=list.length+uiText(' 句');
  $('script-document').innerHTML=list.map((r,i)=>{
   const section=r.sessionId+'/'+r.turnId,heading=section!==previous;previous=section;
   const active=allRegions.filter(region=>includes(region,r)).sort((a,b)=>b.targets.length-a.targets.length),v=r.frame.voices?.[r.lineIndex],cue=r.frame.audioCues?.[r.lineIndex];
   const chips=active.filter(a=>a.targets[0].turnId===r.turnId&&a.targets[0].lineIndex===r.lineIndex||a.targets.length===1).map(a=>'<button class="audio-chip '+a.kind+'" data-region="'+a.id+'" data-session="'+a.sessionId+'" title="编辑覆盖 '+a.targets.length+' 句的属性">'+(a.kind==='bgm'?'♫ ':'◖ ')+esc(a.name)+' <small>'+a.targets.length+uiMarkup(' 句</small></button>')).join('')+(v?'<button class="audio-chip voice" data-voice="'+i+uiMarkup('">配音 · 试听 / 编辑</button>'):'')+(cue&&['bgm','sfx'].some(k=>Object.hasOwn(cue,k))?'<button class="audio-chip" data-cue="'+i+uiMarkup('">段落声音</button>'):'');
   const chapter=chapterSections(c.project.sessions.find(s=>s.id===r.sessionId).frames).find(ch=>ch.turnIds.includes(r.turnId)),chapterKey=r.sessionId+'/'+chapter?.start;
   const chapterHeader=chapterKey!==previousChapter?'<header class="script-chapter-heading"><small>'+esc(r.sessionName)+' · 第 '+((chapter?.index||0)+1)+' 章 · '+chapter?.count+uiMarkup(' 镜</small><h3>')+esc(chapter?.name||'未命名章节')+'</h3>'+(chapter?.warning?'<p>'+esc(chapter.warning)+'</p>':'')+'</header>':'';previousChapter=chapterKey;
   return chapterHeader+(heading?'<div class="script-section"><div><small>'+esc(r.sessionName)+' · '+esc(r.frame.scene.location||uiText('未设地点'))+'</small><h3>'+String(r.index+1).padStart(2,'0')+' '+esc(r.frame.scene.title)+'</h3></div><div class="script-section-actions"><button data-shot-edit="'+i+uiMarkup('" title="可视化编辑本镜全部台词与分支选项">✎ 编辑台词</button><button data-shot-stage="')+i+uiMarkup('" title="切换到舞台编排此镜头画面">▣ 舞台</button>')+(context().boot.capabilities?.sceneEffects?'<button data-scene-effects="'+i+'">效果'+(r.frame.effects?.length?' · '+r.frame.effects.length:'')+'</button>':'')+'<button data-section="'+i+uiMarkup('">选整段</button></div></div>'):'')+'<article class="script-line'+(selected.has(rowKey(r))?' is-selected':'')+'" data-row="'+i+'" data-row-key="'+rowKey(r)+uiText('" tabindex="0" title="单击选中配音/音轨 · 双击直接编辑本句台词" aria-label="第 ')+(r.lineIndex+1)+uiText(' 句 ')+esc(r.line.text)+'"><div class="scope-guides">'+active.filter(a=>a.targets.length>1).map(a=>'<i class="'+a.kind+'" title="'+esc(audioKinds[a.kind]+'：'+a.name)+'"></i>').join('')+'</div><span class="script-number">'+String(r.lineIndex+1).padStart(2,'0')+'</span><div class="script-line-content"><small class="script-speaker">'+esc(r.line.speaker==='player'?(c.project.sessions.find(s=>s.id===r.sessionId)?.immersive?.player?.name||uiText('你')):c.project.characters.find(x=>x.id===r.line.speaker)?.name||uiText('旁白'))+'</small><p class="script-prose">'+esc(language?r.frame.texts?.[r.lineIndex]?.variants?.[language]||r.line.text:r.line.text)+'</p><div class="script-audio-chips">'+chips+'</div></div></article><div class="shot-boundary-actions"><small>'+((r.frame.shotCues?.[r.lineIndex+1]||r.frame.storyCues?.[r.lineIndex])?uiText('保留原画面 / 选择属性'):'')+'</small>'+ (r.lineIndex<r.frame.scene.lines.length-1?'<button data-shot-split="'+i+'"'+(c.busy?' disabled':'')+uiMarkup('>在此段后拆分镜头</button>'):c.project.sessions.find(s=>s.id===r.sessionId)?.frames[r.index+1]?'<button data-shot-merge="'+i+'"'+(c.busy||r.frame.scene.ending?' disabled':'')+uiMarkup('>移除此边界 · 合并下一镜头</button>'):uiMarkup('<small>世界线末尾</small>'))+'</div>';
  }).join('')||uiMarkup('<div class="script-empty"><h3>还没有分镜剧本</h3><p>点击右上方「＋ 手写镜头」直接用可视化表格逐句编写，或从顶栏「⋯ → 剧本导入」批量导入 TXT / JSON，全程无需外部模型。</p></div>');
  $('script-document').scrollTop=scroll;
  $('script-document').querySelectorAll('[data-row]').forEach(node=>{node.onmousedown=e=>{if(e.shiftKey)e.preventDefault();};node.onclick=safe(e=>{if(e.target.closest('button'))return;if(window.getSelection()?.toString()&&!e.shiftKey)return;if(e.shiftKey)window.getSelection()?.removeAllRanges();const r=list[Number(node.dataset.row)],first=e.shiftKey?allRows().find(r=>rowKey(r)===anchor):null;select(first||r,r);});node.ondblclick=safe(e=>{if(e.target.closest('button')||!editShot)return;const r=list[Number(node.dataset.row)];select(r);editShot(r.index,r.lineIndex);});node.onkeydown=safe(e=>{if(e.target!==node||!['Enter',' '].includes(e.key))return;e.preventDefault();const r=list[Number(node.dataset.row)],first=e.shiftKey?allRows().find(r=>rowKey(r)===anchor):null;select(first||r,r);});});
  $('script-document').querySelectorAll('[data-shot-edit]').forEach(b=>b.onclick=safe(()=>{const r=list[Number(b.dataset.shotEdit)];select(r);if(editShot)editShot(r.index,0);}));
  $('script-document').querySelectorAll('[data-shot-stage]').forEach(b=>b.onclick=safe(()=>{const r=list[Number(b.dataset.shotStage)];select(r);if(openPane)openPane('stage');}));
  $('script-document').onmouseup=safe(e=>{if(e.target.closest('button'))return;const sel=window.getSelection();if(!sel?.toString().trim())return;const container=n=>(n?.nodeType===1?n:n?.parentElement)?.closest('[data-row]');const a=container(sel.anchorNode),b=container(sel.focusNode);if(a&&b){const from=list[Number(a.dataset.row)],to=list[Number(b.dataset.row)];sel.removeAllRanges();select(from,to);}});
  $('script-document').querySelectorAll('[data-section]').forEach(b=>b.onclick=safe(()=>{const r=list[Number(b.dataset.section)],part=allRows().filter(x=>x.sessionId===r.sessionId&&x.turnId===r.turnId);select(part[0],part.at(-1));}));
  $('script-document').querySelectorAll('[data-voice]').forEach(b=>b.onclick=safe(()=>{const r=list[Number(b.dataset.voice)];select(r);return voice();}));
  $('script-document').querySelectorAll('[data-cue]').forEach(b=>b.onclick=safe(()=>{select(list[Number(b.dataset.cue)]);return legacyAudio();}));
  $('script-document').querySelectorAll('[data-region]').forEach(b=>b.onclick=safe(()=>regionDialog(allRegions.find(r=>r.id===b.dataset.region&&r.sessionId===b.dataset.session))));
  $('script-document').querySelectorAll('[data-scene-effects]').forEach(b=>b.onclick=safe(()=>effects(list[Number(b.dataset.sceneEffects)])));
  for(const operation of ['split','merge'])$('script-document').querySelectorAll('[data-shot-'+operation+']').forEach(b=>b.onclick=safe(()=>restructure(list[Number(b.dataset[operation==='split'?'shotSplit':'shotMerge'])],operation)));
  renderProperties();syncPosition();
 }
 async function restructure(row,operation){
  if(context().busy)throw Error(uiText('请等待当前生成完成'));
  const pid=context().project.id,lineText=row.line.text,speaker=row.line.speaker;
  await beforeRestructure?.();
  const c=context();if(c.project.id!==pid)throw Error(uiText('作品已切换，请重新选择段落'));
  const current=c.project.sessions.find(s=>s.id===row.sessionId)?.frames.find(f=>f.id===row.turnId)?.scene.lines[row.lineIndex];
  if(current?.text!==lineText||current?.speaker!==speaker)throw Error(uiText('段落内容刚刚改变，请在保存后的文本上重新拆分 / 合并'));
  const result=await api('/projects/'+pid+'/shot-boundary',{revision:c.project.revision,sessionId:row.sessionId,turnId:row.turnId,lineIndex:row.lineIndex,operation});
  onProject(result.project);branch=row.sessionId;anchor=end='';seek(result.position);redraw();render(true);toast(operation==='split'?uiText('已在此段后拆分，原内容可从恢复点找回'):uiText('已合并镜头，原画面与选择保留为段落属性'));
 }
 function syncPosition(){const c=context(),f=c.frames[c.index],key=[c.sessionId,f?.id,c.line].join('/');for(const node of $('script-document').querySelectorAll('[data-row-key]'))node.classList.toggle('is-current',node.dataset.rowKey===key);}
 function renderProperties(){
  const chosen=selection(),list=regions().filter(r=>chosen.some(row=>includes(r,row))),one=chosen.length===1,voiceBound=one&&chosen[0].frame.voices?.[chosen[0].lineIndex];
  $('text-properties').innerHTML='<div class="selection-heading"><div><b>'+(chosen.length?uiText('已选 ')+chosen.length+uiText(' 句'):uiText('选择文本以添加属性'))+'</b><small>'+esc(chosen.length?chosen[0].frame.scene.title+uiText(' · 第 ')+(chosen[0].lineIndex+1)+uiText(' 句')+(one?'':' → '+chosen.at(-1).frame.scene.title+uiText(' · 第 ')+(chosen.at(-1).lineIndex+1)+uiText(' 句')):uiText('单句配音，连续段落配置声音范围'))+'</small></div><button id="text-add-property" class="primary"'+(!chosen.length?' disabled':'')+uiMarkup('>＋ 添加属性</button></div><div id="selection-properties">')+(voiceBound?uiMarkup('<button id="selection-voice" class="audio-chip voice">配音 · ')+esc(voiceBound.text.slice(0,28))+'</button>':'')+list.map(r=>'<button class="audio-chip '+r.kind+'" data-edit-region="'+r.id+'">'+audioKinds[r.kind]+' · '+esc(r.name)+' <small>'+r.targets.length+uiMarkup(' 句</small></button>')).join('')+'</div>';
  if(context().boot.capabilities?.sceneEffects&&chosen.length&&chosen.every(r=>r.turnId===chosen[0].turnId&&r.sessionId===chosen[0].sessionId)){const row=chosen[0];$('selection-properties').insertAdjacentHTML('beforeend',(row.frame.effects||[]).map(e=>'<button class="audio-chip visual" data-edit-scene-effect>'+esc(e.name)+(e.enabled?'':' · 已停用')+'</button>').join(''));$('selection-properties').querySelectorAll('[data-edit-scene-effect]').forEach(b=>b.onclick=safe(()=>effects(row)));}
  if(voiceBound){const panel=document.createElement('div');panel.className='voice-line-volume';$('text-properties').append(panel);voiceVolumes.mount(panel,{...chosen[0],voice:voiceBound});}
  $('text-add-property').onclick=safe(propertyMenu);$('selection-voice')?.addEventListener('click',safe(()=>{seek(chosen[0]);return voice();}));$('selection-properties').querySelectorAll('[data-edit-region]').forEach(b=>b.onclick=safe(()=>regionDialog(list.find(r=>r.id===b.dataset.editRegion))));
 }
 function propertyMenu(){
  const chosen=selection();if(!chosen.length)throw Error(uiText('请先选择文本'));if(chosen.length>500)throw Error(uiText('一次最多为 500 句添加范围属性'));
  openModal(uiText('为选区添加属性'),'<p class="form-note">'+esc(chosen[0].line.text)+(chosen.length>1?' … '+esc(chosen.at(-1).line.text):'')+'</p><div class="property-kind-grid"><button id="add-voice-property"'+(chosen.length!==1?' disabled':'')+uiMarkup('><b>配音</b><span>')+(chosen.length===1?uiText('翻译、生成或修改这一句的声音'):uiText('配音请先选中单句'))+uiMarkup('</span></button><button id="add-bgm-property"><b>背景音乐</b><span>覆盖这 ')+chosen.length+uiMarkup(' 句，可在内部嵌套其他声音</span></button><button id="add-sfx-property"><b>音效 / 环境声</b><span>独立音轨，可重复添加多个音效</span></button></div><button id="add-existing-voice"')+(chosen.length!==1?' disabled':'')+uiMarkup('>从配音素材库选择</button>'));
  if(context().boot.capabilities?.sceneEffects){const same=chosen.every(r=>r.turnId===chosen[0].turnId&&r.sessionId===chosen[0].sessionId);$('modal-content').querySelector('.property-kind-grid').insertAdjacentHTML('beforeend','<button id="add-scene-effects"'+(same?'':' disabled')+uiMarkup('><b>转场 / 角色动画</b><span>')+(same?'为所在镜头添加效果，调整参数与时间':'请先选择同一镜头中的文字')+'</span></button>');$('add-scene-effects').onclick=safe(()=>effects(chosen[0]));}
  $('add-existing-voice').onclick=safe(async()=>{const pid=context().project.id;openModal(uiText('选择配音属性'),uiMarkup('<p role="status">正在读取配音…</p>'));const items=(await api('/assets')).items.filter(a=>a.kind==='voice'&&a.references.some(r=>r.projectId===pid));if(!$('modal').open||context().project.id!==pid)return;openModal(uiText('选择配音属性'),uiMarkup('<label class="field">配音素材<select id="voice-property-asset">')+items.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.organizations?.find(o=>o.projectId===pid)?.name||a.title)+'</option>').join('')+'</select></label><audio id="voice-property-preview" controls></audio><div class="form-actions"><button id="voice-property-use" class="primary"'+(!items.length?' disabled':'')+uiMarkup('>使用此配音</button></div>')+(!items.length?uiMarkup('<p>当前作品尚无配音素材，可使用配音属性生成。</p>'):''));const preview=()=>{const item=items.find(a=>a.id===$('voice-property-asset').value);if(item){$('voice-property-preview').src=item.asset.url;$('voice-property-preview').volume=audioAssetVolume(context().project.audioVolumes,item.asset);}};$('voice-property-asset').onchange=preview;preview();$('voice-property-use').onclick=safe(()=>{seek(chosen[0]);return voice(items.find(a=>a.id===$('voice-property-asset').value));});});
  $('add-voice-property').onclick=safe(()=>{seek(chosen[0]);return voice();});$('add-bgm-property').onclick=safe(()=>regionDialog(null,'bgm',chosen));$('add-sfx-property').onclick=safe(()=>regionDialog(null,'sfx',chosen));
 }
 async function regionDialog(existing=null,kind=existing?.kind,chosen=selection()){
  const c=context(),pid=c.project.id,sid=existing?.sessionId||chosen[0]?.sessionId,available=allRows().filter(r=>r.sessionId===sid);if(!sid)throw Error(uiText('请选择文本'));
  let targets=existing?.targets||chosen.map(target);const first=available.findIndex(r=>r.turnId===targets[0].turnId&&r.lineIndex===targets[0].lineIndex),last=available.findIndex(r=>r.turnId===targets.at(-1).turnId&&r.lineIndex===targets.at(-1).lineIndex);
  openModal(audioKinds[kind]+uiText('属性'),uiMarkup('<p role="status">正在读取声音素材…</p>'));
  let catalog=(await api('/assets')).items.filter(a=>a.kind===kind&&a.references.some(r=>r.projectId===pid));if(context().project.id!==pid||!$('modal').open)return;
  const options=index=>available.map((r,i)=>'<option value="'+i+'"'+(i===index?' selected':'')+'>'+esc((r.index+1)+'.'+(r.lineIndex+1)+' '+r.line.text.slice(0,45))+'</option>').join('');
  openModal(audioKinds[kind]+uiText('属性'),uiMarkup('<label class="field">声音素材<select id="region-asset"></select></label><audio id="region-preview" controls hidden></audio><div class="form-actions"><button id="region-upload">上传自己的音频</button><button id="region-generate">生成新素材</button></div><label class="field">属性名称<input id="region-name" maxlength="120" value="')+esc(existing?.name||'')+uiMarkup('" placeholder="留空使用素材名称"></label><div class="form-grid"><label class="field">开始句<select id="region-start">')+options(first)+uiMarkup('</select></label><label class="field">结束句（包含）<select id="region-end">')+options(last)+uiMarkup('</select></label></div><label class="field">音量（%）<input id="region-volume" type="number" min="0" max="100" value="')+Math.round((existing?.volume??(kind==='bgm'?.4:.7))*100)+'"></label>'+(kind==='sfx'?'<label class="checkbox-label"><input id="region-loop" type="checkbox"'+(existing?.loop?' checked':'')+uiMarkup('> 在范围内循环播放</label>'):'')+'<p class="form-note">'+(kind==='bgm'?uiText('背景音乐在范围结束后自动恢复外层音乐。重叠时较小范围优先，同范围后添加的优先。'):uiText('每个音效属性使用独立音轨。进入范围时播放，离开后停止；同一句可叠加多个音效。'))+'</p><div class="form-actions">'+(existing?uiMarkup('<button id="region-remove">移除此属性</button>'):'')+'<button id="region-save" class="primary">'+(existing?uiText('保存属性'):uiText('添加到选区'))+'</button></div>');
  const list=selected=>{$('region-asset').innerHTML=uiMarkup('<option value="">选择声音素材</option>')+catalog.map(a=>'<option value="'+esc(a.id)+'"'+(a.id===selected?' selected':'')+'>'+esc(a.organizations?.find(o=>o.projectId===pid)?.name||a.title)+'</option>').join('');preview();};
  const preview=()=>{const item=catalog.find(a=>a.id===$('region-asset').value);$('region-preview').hidden=!item;$('region-preview').pause();if(item){$('region-preview').src=item.asset.url;$('region-preview').volume=Math.max(0,Math.min(1,Number($('region-volume').value)/100))*audioAssetVolume(context().project.audioVolumes,item.asset);}else $('region-preview').removeAttribute('src');};
  list(existing?kind+':'+existing.asset.filename:'');$('region-asset').onchange=preview;$('region-volume').oninput=()=>{if($('region-volume').validity.valid){const item=catalog.find(a=>a.id===$('region-asset').value);$('region-preview').volume=Number($('region-volume').value)/100*audioAssetVolume(context().project.audioVolumes,item?.asset);}};
  $('region-generate').onclick=()=>{closeModal();generateAsset(kind);};
  $('region-upload').onclick=()=>{const input=document.createElement('input');input.type='file';input.accept='.wav,.mp3,.ogg,.flac,.m4a';input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>18*1024*1024)throw Error(uiText('音频请控制在 18 MB 内'));const bytes=await file.arrayBuffer(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});update(await api('/projects/'+pid+'/library-upload',{revision:context().project.revision,kind,filename:file.name,base64}));catalog=(await api('/assets')).items.filter(a=>a.kind===kind&&a.references.some(r=>r.projectId===pid));if($('region-asset')&&$('modal').open)list(kind+':'+digest+'.'+file.name.split('.').at(-1).toLowerCase());toast(uiText('已上传，请保存范围属性'));}catch(error){toast(error.message,true);}};input.click();};
  const root=$('region-save').closest('#modal-content'),fields=Object.fromEntries([...root.querySelectorAll('input[id],select[id]')].map(el=>[el.id,el]));
  const read=()=>({assetId:fields['region-asset'].value,name:fields['region-name'].value,volume:fields['region-volume'].value,first:fields['region-start'].value,last:fields['region-end'].value,loop:kind==='bgm'||fields['region-loop'].checked});
  const saveKey=['region',pid,sid,existing?.id||kind+'/'+targets.map(t=>t.turnId+':'+t.lineIndex).join(',')].join('/'),restored=saves.peek(saveKey);let saved=JSON.stringify(read()),regionId=existing?.id;
  if(restored){for(const [key,id] of Object.entries({assetId:'region-asset',name:'region-name',volume:'region-volume',first:'region-start',last:'region-end'}))fields[id].value=restored[key];if(fields['region-loop'])fields['region-loop'].checked=restored.loop;preview();}
  async function saveRegion(){const data=read(),a=Number(data.first),b=Number(data.last);if(b<a)throw Error(uiText('结束句不能早于开始句'));if(!data.assetId)throw Error(uiText('请选择声音素材'));if(data.volume===''||!fields['region-volume'].checkValidity())throw Error(uiText('音量须为 0–100%'));
    const p=await api('/projects/'+pid+'/audio-regions',{revision:context().project.revision,sessionId:sid,id:regionId,kind,assetId:data.assetId,name:data.name,volume:Number(data.volume)/100,loop:data.loop,targets:available.slice(a,b+1).map(target)});
    saved=JSON.stringify(data);regionId=regionId||p.sessions.find(s=>s.id===sid).frames.flatMap(f=>f.audioRegions||[]).sort((a,b)=>b.order-a.order)[0]?.id;update(p);
  }
  saves.track({key:saveKey,projectId:pid,label:audioKinds[kind]+'属性',read,dirty:()=>JSON.stringify(read())!==saved,save:saveRegion});
  $('region-save').onclick=safe(async()=>{await saveRegion();closeModal();toast(uiText('声音属性已保存'));});
  $('region-remove')?.addEventListener('click',safe(async()=>{update(await api('/projects/'+pid+'/audio-regions',{revision:context().project.revision,sessionId:sid,id:existing.id,remove:true}));saves.forget(saveKey);closeModal();toast(uiText('已移除此声音属性，其他音轨保留'));}));
 }
 return {render,syncPosition,webgal};
}
