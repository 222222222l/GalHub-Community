import {uiMarkup, uiText} from './ui-text.mjs';
import {projectContent} from './project-content.mjs';
import {openPublishPreview} from './publish-preview.mjs';
import {mountAnimationEditor} from './webgal-animation-editor.mjs';
import {patchAnimationCommand,DEFAULT_ANIMATION,animationOverrides} from './webgal-animation.mjs';
import {WEBGAL_COMMANDS,WEBGAL_COMMAND_MAP} from './webgal-schema.mjs';
import {parseWebgalFile,sceneWithAsset} from './webgal-source.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const copy=v=>structuredClone(v);
function download(data,name,type='application/json'){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}

export function createWebgalEditor({host,context,api,onProject,redraw,recovery,saves,toast}){
  let projectId='',doc,baseHash=null,revision=0,dirty=false,active=false,filePath='',mode='visual',report=null,selected=0,page=0,busy=false,undo=[],redo=[],loadId=0,version=0,loading=Promise.resolve(),preferred;
  const section=document.createElement('section');section.className='webgal-editor';section.hidden=true;
  const modeControl=document.createElement('select');modeControl.setAttribute('aria-label',uiText('当前编辑内容'));modeControl.hidden=true;modeControl.innerHTML=uiMarkup('<option value="native">镜头剧情</option><option value="source">导入的场景剧情</option>'); host.querySelector('.text-workspace-head>div:last-child').prepend(modeControl);
  section.innerHTML=uiMarkup('<div class="wg-toolbar"><button data-wg="folder">导入 game 文件夹</button><button data-wg="source-import">导入源文件 JSON</button><button data-wg="new">＋ 场景</button><button data-wg="rename">重命名场景</button><button data-wg="asset">绑定素材库</button><button data-wg="check">检查</button><button data-wg="save" class="primary">保存源文件</button><button data-wg="preview">预览草稿</button><button data-wg="stop-preview" hidden>停止预览</button></div><div class="wg-toolbar"><button data-wg="undo">撤销</button><button data-wg="redo">重做</button><button data-wg="history">已保存版本</button><button data-wg="source-export">导出源文件</button><button data-wg="publish">发布…</button><select data-wg-mode aria-label="场景编辑方式"><option value="source">源码</option><option value="visual">可视化</option></select></div><div class="wg-status" role="status"></div><details class="wg-settings"><summary>入口与说话人</summary><label>入口场景<select data-wg-entry></select></label><label>说话人名称（逗号分隔，避免将拼写错误当作台词）<input data-wg-speakers></label><button data-wg="settings">应用设置</button></details><nav class="wg-tabs" aria-label="场景文件"></nav><textarea class="wg-source" spellcheck="false" aria-label="场景源码"></textarea><div class="wg-visual" hidden><div class="wg-toolbar"><input data-wg-search type="search" placeholder="搜索命令或对白" aria-label="搜索命令"><select data-wg-command aria-label="添加命令">')+WEBGAL_COMMANDS.map(c=>'<option value="'+c.name+'">'+esc(c.label)+' · '+c.name+'</option>').join('')+uiMarkup('</select><button data-wg="add">插入命令</button></div><div class="wg-commands"></div><div class="wg-toolbar"><button data-wg="previous">上一页</button><span class="wg-page"></span><button data-wg="next">下一页</button></div><div class="wg-property"></div></div><details class="wg-diagnostics" open><summary>检查结果与引用</summary><div></div></details><details class="wg-flow"><summary>场景流程与资源</summary><div></div></details>');
  host.append(section);
  const resourceButton=document.createElement('button');resourceButton.dataset.wg='resources';resourceButton.textContent=uiText('工程资源');section.querySelector('[data-wg=asset]').after(resourceButton);
  const source=section.querySelector('.wg-source'),status=section.querySelector('.wg-status'),q=s=>section.querySelector(s);
  const placeholder=document.createElement('div');placeholder.className='source-stage-placeholder';placeholder.innerHTML=uiMarkup('<strong>游戏预览</strong><p>编辑场景后，点击上方「发布预览」试玩当前内容。</p>');placeholder.hidden=true;document.getElementById('stage-viewport').append(placeholder);
  const advanced=document.createElement('details');advanced.className='wg-advanced';advanced.innerHTML=uiMarkup('<summary>源文件与兼容设置</summary>');section.append(advanced);
  for(const key of ['folder','source-import','rename','history','source-export','check','resources'])advanced.append(qButton(key));
  for(const selector of ['.wg-settings','.wg-diagnostics','.wg-flow'])advanced.append(section.querySelector(selector));
  for(const key of ['preview','stop-preview','publish','save','new','asset'])qButton(key).remove();
  function qButton(key){return section.querySelector('[data-wg='+key+']');}
  const content=()=>projectContent({...context().project,...(projectId===context().project?.id&&doc?{webgal:doc}:{})},projectId===context().project?.id?preferred:undefined);
  const getFile=()=>doc?.files.find(f=>f.path===filePath);
  const url=action=>'/projects/'+projectId+'/webgal'+(action?'-'+action:'');
  function message(text,error=false){status.textContent=text;status.classList.toggle('error',error);}
  function remember(){if(!doc)return;recovery()?.write('webgal-draft:'+projectId,{document:doc,baseHash,revision,dirty,filePath,mode});}
  function checkpoint(){if(!doc)return;undo.push(copy(doc));if(undo.length>30)undo.shift();redo=[];}
  function changed(){dirty=true;version++;report=null;remember();message(uiText('有未保存修改 · 草稿基于修订 ')+revision);redraw();}
  function rows(){const f=getFile();return f&&/^game\/scene\/.+\.txt$/.test(f.path)?parseWebgalFile(f,doc.speakers):[];}
  async function closePreview(){document.querySelector('.publish-preview')?.close();}
  function selectMode(value){preferred=value==='webgal'?'source':value;active=content().target==='source';modeControl.value=active?'source':'native';modeControl.hidden=content().kind!=='mixed';host.classList.toggle('webgal-active',active);document.body.classList.toggle('webgal-active',active);section.hidden=!active;placeholder.hidden=!active;recovery()?.write('webgal-mode:'+projectId,{value:preferred});if(active)paint();redraw();}
  modeControl.onchange=()=>{void closePreview();selectMode(modeControl.value);};
  async function load(){const pid=context().project.id,request=++loadId;projectId=pid;dirty=false;doc=null;preferred=undefined;await closePreview();
    try{const saved=await api('/projects/'+pid+'/webgal');if(request!==loadId)return;const draft=recovery()?.read('webgal-draft:'+pid);baseHash=draft?.dirty?draft.baseHash:saved.baseHash;revision=draft?.dirty?draft.revision:saved.revision;dirty=!!draft?.dirty;doc=copy(draft?.dirty?draft.document:saved.document||null);filePath=draft?.filePath||doc?.entry||'';mode=draft?.mode||'visual';undo=[];redo=[];report=saved.document&&!dirty?saved:null;
      saves.track({key:'webgal:'+pid,projectId:pid,label:'场景剧情',dirty:()=>projectId===pid&&dirty,read:()=>copy(doc),save});selectMode(recovery()?.read('webgal-mode:'+pid)?.value);paint();message(dirty?uiText('已恢复未保存草稿')+(baseHash!==saved.baseHash?uiText('；服务器源文件已改变，请导出草稿后比较'):''):uiText('已读取修订 ')+revision);
    }catch(e){message(e.message,true);}}
  function paint(){if(!doc)return;const file=getFile()||doc.files[0];filePath=file.path;source.value=file.text;
    q('[data-wg-mode]').value=mode;source.hidden=mode!=='source';q('.wg-visual').hidden=mode!=='visual';
    q('.wg-tabs').innerHTML=doc.files.map(f=>'<button data-file="'+esc(f.path)+'" aria-current="'+(f.path===filePath)+'">'+esc(f.path.replace('game/scene/',''))+'</button>').join('');
    q('.wg-tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{filePath=b.dataset.file;selected=0;page=0;paint();remember();});
    q('[data-wg-entry]').innerHTML=doc.files.filter(f=>/^game\/scene\/.+\.txt$/.test(f.path)).map(f=>'<option'+(f.path===doc.entry?' selected':'')+'>'+esc(f.path)+'</option>').join('');q('[data-wg-speakers]').value=doc.speakers.join(', ');
    paintVisual();paintReport();
  }
  function paintVisual(){const all=rows(),query=q('[data-wg-search]').value.toLowerCase(),filtered=all.map((c,i)=>({...c,index:i})).filter(c=>(c.head+' '+c.content).toLowerCase().includes(query));page=Math.max(0,Math.min(page,Math.ceil(filtered.length/60)-1));
    q('.wg-commands').innerHTML=filtered.slice(page*60,(page+1)*60).map(c=>'<button class="wg-command'+(c.index===selected?' selected':'')+'" data-index="'+c.index+'"><small>'+c.line+' · '+esc(WEBGAL_COMMAND_MAP[c.command]?.label||c.head)+'</small><span>'+esc(c.content.slice(0,180))+'</span></button>').join('')||uiMarkup('<p>当前文件没有可视化命令。使用源码模式编辑配置或注释。</p>');
    q('.wg-commands').querySelectorAll('button').forEach(b=>b.onclick=()=>{selected=Number(b.dataset.index);paintVisual();});q('.wg-page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(filtered.length/60))+' · '+all.length+uiText(' 条命令');
    const c=all[selected],props=q('.wg-property');props.innerHTML=c?uiMarkup('<h4>第 ')+c.line+' 行 · '+esc(c.head)+uiMarkup('</h4><label>命令内容<input data-content value="')+esc(c.content)+'"'+(c.multiline?' disabled':'')+uiMarkup('></label><label>参数（未知参数也保留）<textarea data-args rows="2"')+(c.multiline?' disabled':'')+'>'+esc(c.args.map(a=>'-'+a.raw).join(' '))+'</textarea></label><small>'+esc((WEBGAL_COMMAND_MAP[c.command]?.params||[]).map(p=>'-'+p).join(' '))+'</small><div class="wg-toolbar"><button data-wg="property"'+(c.multiline?' disabled':'')+uiMarkup('>应用参数</button><button data-wg="duplicate">复制</button><button data-wg="up">上移</button><button data-wg="down">下移</button><button data-wg="delete">删除</button><button data-wg="locate">定位源码</button><button data-wg="preview-line">从此行预览</button></div>')+(c.multiline?uiMarkup('<p>多行语句在源码中编辑；原文及续行会完整保留。</p>'):''):'';
    let animationHost=q('.wg-animation-editor');if(!animationHost){animationHost=document.createElement('section');animationHost.className='wg-animation-editor';q('.wg-visual').append(animationHost);}
    animationHost.replaceChildren();animationHost.hidden=true;
    const file=getFile(),isFile=/^game\/animation\/.+\.json$/.test(file.path)&&!file.path.endsWith('/animationTable.json');
    for(const child of q('.wg-visual').children)if(child!==animationHost)child.hidden=isFile;
    if(isFile||(c?.command==='setTempAnimation'&&!c.multiline)){
      animationHost.hidden=false;
      try{mountAnimationEditor(animationHost,{raw:JSON.parse(isFile?file.text:c.content),overrides:isFile?{}:animationOverrides(c.args),label:isFile?'动画文件 · '+file.path:'动画关键帧 · 目标 '+(c.args.find(a=>a.key==='target')?.value||'0'),onPreview:()=>run(()=>preview()),onChange:value=>{
        if(busy)throw Error(uiText('正在检查或保存，请稍后编辑关键帧'));
        checkpoint();if(isFile)file.text=JSON.stringify(value,null,2)+'\n';else{const current=rows()[selected];file.text=file.text.slice(0,current.start)+patchAnimationCommand(current,value)+file.text.slice(current.end);}
        source.value=file.text;if(!isFile){q('[data-content]').value=JSON.stringify(value);const summary=q('.wg-command.selected span');if(summary)summary.textContent=JSON.stringify(value).slice(0,180);}
        changed();paintReport();
      }});}catch(e){animationHost.textContent=uiText('动画格式无效：')+e.message+uiText('。请在源码中修复。');}
    }
  }
  function paintReport(){q('.wg-diagnostics>div').innerHTML=report?'<p>'+report.summary.commands+' 条命令 · '+report.summary.errors+' 个错误 · '+report.summary.warnings+uiMarkup(' 个提示</p>')+report.diagnostics.slice(0,150).map(d=>'<button class="wg-diagnostic '+d.severity+'" data-path="'+esc(d.path)+'" data-line="'+d.line+'">'+esc(d.path+':'+d.line+' · '+d.message)+'</button>').join(''):uiMarkup('<p>修改后点击“检查”，获取当前草稿的诊断和资源清单。</p>');
    q('.wg-diagnostics').querySelectorAll('[data-line]').forEach(b=>b.onclick=()=>locate(b.dataset.path,Number(b.dataset.line)));
    q('.wg-flow>div').innerHTML=report?(report.edges.map(e=>'<button data-origin="'+esc(e.from)+'" data-line="'+e.line+'">'+esc(e.from+' → '+e.to+(e.label?' #'+e.label:''))+'</button>').join('')+uiMarkup('<p>资源 ')+report.dependencies.length+uiMarkup(' 项</p>')+report.dependencies.map(d=>'<button data-origin="'+esc(d.from)+'" data-line="'+d.line+'">'+esc(d.path+' ← '+d.from+':'+d.line)+'</button>').join('')):'';q('.wg-flow').querySelectorAll('[data-origin]').forEach(b=>b.onclick=()=>locate(b.dataset.origin,Number(b.dataset.line)));}
  function locate(path,line){filePath=path;mode='source';paint();const start=source.value.split('\n').slice(0,line-1).join('\n').length+(line>1?1:0);source.focus();source.setSelectionRange(start,start);source.scrollTop=Math.max(0,(line-4)*22);}
  function replace(c,text){checkpoint();const f=getFile();f.text=f.text.slice(0,c.start)+text+f.text.slice(c.end);delete f.commandIds;changed();paint();}
  source.addEventListener('beforeinput',()=>{if(!busy)checkpoint();});source.oninput=()=>{getFile().text=source.value;delete getFile().commandIds;changed();};
  source.addEventListener('keydown',e=>{if(e.isComposing)return;if((e.ctrlKey||e.metaKey)&&e.key===' '){e.preventDefault();const chosen=q('[data-wg-command]').value;source.setRangeText(chosen+':;',source.selectionStart,source.selectionEnd,'end');checkpoint();getFile().text=source.value;delete getFile().commandIds;changed();}});
  q('[data-wg-mode]').onchange=e=>{mode=e.target.value;paint();remember();};q('[data-wg-search]').oninput=()=>{page=0;paintVisual();};
  async function inspect(){const pid=projectId,v=version;const r=await api(url('inspect'),{revision:context().project.revision,baseHash,document:doc});if(pid!==projectId||v!==version)throw Error(uiText('检查期间草稿已改变，请重新检查'));report=r;revision=r.revision;doc=r.document;paintReport();message(uiText('检查完成：')+r.summary.errors+uiText(' 个错误，')+r.summary.warnings+uiText(' 个提示。')+(r.changes?uiText('新增 ')+r.changes.added.length+uiText(' / 修改 ')+r.changes.changed.length+uiText(' / 移除 ')+r.changes.removed.length+uiText(' 个文件。'):''));remember();return r;}
  async function save(){if(!doc)return;const pid=projectId,v=version,r=await inspect();const result=await api(url('apply'),{draftId:r.draftId});if(projectId!==pid)return;onProject(result.project);baseHash=result.hash;revision=result.project.revision;if(v===version){dirty=false;doc=copy(result.project.webgal);recovery()?.remove('webgal-draft:'+pid);}else remember();redraw();message(uiText('已保存修订 ')+revision+'。'+(r.valid?uiText('可预览与发布。'):uiText('含诊断的源文件已保存；错误解决前不能发布。')));}
  async function preview(fromLine){await loading;if(!doc)throw Error(uiText('请先导入场景剧情'));const pid=projectId;
    document.querySelectorAll('audio').forEach(a=>a.pause());
    await openPublishPreview({api,project:context().project,notice:'使用当前场景草稿，存档与正式游戏隔离。'+(fromLine?'从选中行开始，不恢复前文变量与舞台。':''),createSnapshot:async()=>{if(pid!==projectId)throw Error(uiText('作品已切换，请重新预览'));const r=await inspect();if(!r.valid)throw Error(uiText('请先解决检查结果中的错误'));const result=await api('/projects/'+pid+'/webgal-preview',{revision:context().project.revision,draftId:r.draftId,...(fromLine?{entry:filePath,fromLine}: {})});return {...result,projectId:pid};},releaseSnapshot:s=>api('/projects/'+s.projectId+'/webgal-close',{id:s.id})});
  }
  function chooseFile(folder,callback){const input=document.createElement('input');input.type='file';if(folder){input.webkitdirectory=true;input.multiple=true;}else input.accept='.json';input.onchange=()=>run(()=>callback([...input.files]));input.click();}
  async function importFolder(files){if(!files.length)return;let total=0;const next={version:1,entry:'game/scene/start.txt',speakers:doc?.speakers||['旁白'],files:[],resources:[]};for(const file of files){total+=file.size;if(total>40*1024*1024)throw Error(uiText('导入文件超过 40 MiB'));const name=file.webkitRelativePath.replaceAll('\\','/'),marker=name.indexOf('game/');if(marker<0)continue;const path=name.slice(marker);if(/\.(txt|json|css|scss|js|html|svg)$/i.test(path))next.files.push({path,text:await file.text()});else{const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let n=0;n<bytes.length;n+=16384)binary+=String.fromCharCode(...bytes.subarray(n,n+16384));next.resources.push({path,data:btoa(binary)});}}if(!next.files.length)throw Error(uiText('请选择包含 game/scene/start.txt 的文件夹'));await stageDocument(next);}
  async function bindAsset(preselected){
    const pid=projectId,v=version,rowIndex=selected,scenePath=filePath;
    const library=await api('/assets'),items=library.items.filter(a=>a.references.some(r=>r.projectId===projectId));
    const dialog=document.createElement('dialog');dialog.className='wg-dialog';dialog.innerHTML=uiMarkup('<h3>选择场景素材</h3><p>背景、角色、音乐在选中语句前插入；配音绑定选中的对白。可以撤销，保存后生效。</p><label>素材<select data-asset>')+items.map((a,i)=>'<option value="'+i+'">'+esc(a.title||a.asset.filename)+'</option>').join('')+uiMarkup('</select></label><details><summary>资源路径与高级选项</summary><label>游戏内资源路径<input data-path placeholder="game/video/过场.mp4"></label><label><input type="checkbox" data-insert checked> 同时应用到当前场景</label></details><button data-bind>使用此素材</button><button data-close>关闭</button><p role="status"></p>');dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
    const assetSelect=dialog.querySelector('[data-asset]'),path=dialog.querySelector('[data-path]');const suggest=()=>{const a=items[Number(assetSelect.value)];if(a)path.value='game/'+({portrait:'figure',background:'background',bgm:'bgm',sfx:'vocal',voice:'vocal',video:'video',ui:'background'}[a.kind]||'background')+'/'+a.asset.filename;};assetSelect.onchange=suggest;if(preselected){const i=items.findIndex(a=>a.id===preselected.id);if(i<0)throw Error(uiText('请先将此素材导入当前项目'));assetSelect.value=String(i);}suggest();
    dialog.querySelector('[data-bind]').onclick=async e=>{e.target.disabled=true;try{if(projectId!==pid||version!==v)throw Error(uiText('草稿已变化，请重新选择素材'));const item=items[Number(assetSelect.value)];if(!item)throw Error(uiText('当前作品没有可绑定素材'));const response=await fetch('/assets/'+item.asset.filename);if(!response.ok)throw Error(uiText('素材文件无法读取'));const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>40*1024*1024)throw Error(uiText('素材超过 40 MiB'));let binary='';for(let n=0;n<bytes.length;n+=16384)binary+=String.fromCharCode(...bytes.subarray(n,n+16384));if(projectId!==pid||version!==v||filePath!==scenePath)throw Error(uiText('草稿已变化，请重新选择素材'));const f=getFile(),text=dialog.querySelector('[data-insert]').checked?sceneWithAsset(f,doc.speakers,rowIndex,item,path.value):null;checkpoint();doc.resources=doc.resources.filter(r=>r.path!==path.value);doc.resources.push({path:path.value,data:btoa(binary)});if(text!==null){f.text=text;delete f.commandIds;}changed();paint();dialog.close();message(text!==null?uiText('素材已应用到当前场景；保存后生效'):uiText('素材已加入工程资源'));}catch(err){dialog.querySelector('[role=status]').textContent=err.message;}finally{e.target.disabled=false;}};
    document.body.append(dialog);dialog.showModal();
  }
  async function history(){const result=await api(url('history'));const dialog=document.createElement('dialog');dialog.className='wg-dialog';dialog.innerHTML=uiMarkup('<h3>恢复已保存版本</h3><p>恢复会追加一个新事件，保留历史。当前草稿仍可用“撤销”恢复。</p>')+result.items.map(i=>'<button data-id="'+i.id+'">'+esc(i.at)+' · '+i.files+uiMarkup(' 个文件</button>')).join('')+uiMarkup('<button data-close>关闭</button>');dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>run(async()=>{checkpoint();const r=await api(url('restore'),{revision:context().project.revision,baseHash,restoreEventId:b.dataset.id});onProject(r.project);doc=copy(r.project.webgal);baseHash=r.hash;revision=r.project.revision;dirty=false;recovery()?.remove('webgal-draft:'+projectId);dialog.close();paint();redraw();message(uiText('已追加恢复事件 · 修订 ')+revision);}));document.body.append(dialog);dialog.showModal();}
  async function manageResources(){
    const pid=projectId,v=version,checked=await inspect();if(pid!==projectId||v!==version)throw Error(uiText('草稿已变化，请重新打开工程资源'));
    const dialog=document.createElement('dialog');dialog.className='wg-dialog wg-resources';
    dialog.innerHTML=uiMarkup('<form><h3>工程资源</h3><p>搜索导入或绑定的资源，查看引用并重命名。修改先进入草稿，可撤销，保存源文件后生效。</p><label>搜索资源<input type="search" data-search placeholder="文件名或目录"></label><label>资源列表<select data-resource size="7"></select></label><p data-info></p><div data-references></div><label>新资源路径<input data-path required placeholder="game/background/章节/黄昏.png"></label><p>保留原分类目录和扩展名。动态引用、未支持的配置引用会提示手动处理。</p><button type="submit" class="primary">应用重命名到草稿</button><button type="button" data-close>关闭</button><p role="status" data-status></p></form>');
    const field=s=>dialog.querySelector(s),list=field('[data-resource]'),search=field('[data-search]'),path=field('[data-path]'),submit=field('[type=submit]');
    const describe=()=>{const resource=doc.resources.find(r=>r.path===list.value);submit.disabled=!resource;path.value=resource?.path||'';
      const refs=checked.dependencies.filter(d=>d.path===resource?.path);field('[data-info]').textContent=resource?Math.ceil(resource.data.length*3/4/1024)+' KiB · '+refs.length+uiText(' 处静态引用'):uiText('没有匹配资源，可先导入工程或绑定素材库。');
      field('[data-references]').innerHTML=refs.map((r,i)=>'<button type="button" data-reference="'+i+'">'+esc(r.from+':'+r.line)+'</button>').join('');
      field('[data-references]').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(projectId!==pid||version!==v){field('[data-status]').textContent=uiText('草稿已变化，请关闭后重新打开');return;}const ref=refs[Number(b.dataset.reference)];locate(ref.from,ref.line);dialog.close();});
    };
    const filter=()=>{const previous=list.value,items=doc.resources.filter(r=>r.path.toLowerCase().includes(search.value.toLowerCase()));list.innerHTML=items.map(r=>'<option value="'+esc(r.path)+'">'+esc(r.path)+'</option>').join('');list.value=items.some(r=>r.path===previous)?previous:(items[0]?.path||'');describe();};
    search.oninput=filter;list.onchange=describe;field('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
    field('form').onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{
      if(pid!==projectId||v!==version)throw Error(uiText('草稿已变化，请关闭后重新打开工程资源'));
      const result=await api(url('inspect'),{revision:context().project.revision,baseHash,document:doc,renameResource:{from:list.value,to:path.value.trim()}});
      if(!dialog.isConnected)return;if(pid!==projectId||v!==version)throw Error(uiText('重命名期间草稿已变化，请重新打开工程资源'));
      checkpoint();doc=result.document;changed();report=result;paint();dialog.close();message(uiText('资源已重命名，同步 ')+result.renamedReferences+uiText(' 处引用；保存后生效，可撤销'));
    }catch(error){field('[data-status]').textContent=error.message;}finally{submit.disabled=false;}};
    document.body.append(dialog);filter();dialog.showModal();search.focus();
  }
  async function stageDocument(next,path=next.entry){
    const pid=projectId,v=version,result=await api(url('inspect'),{revision:context().project.revision,baseHash,document:next});
    if(pid!==projectId||v!==version)throw Error(uiText('导入期间草稿已变化'));
    checkpoint();doc=result.document;filePath=path;changed();report=result;selectMode('source');paint();message(uiText('源文件已载入草稿 · ')+result.summary.errors+uiText(' 个错误；保存后生效'));
  }
  async function renameScene(){
    if(!/^game\/scene\/.+\.txt$/.test(filePath))throw Error(uiText('请先选择场景文件'));
    const name=await scenePathDialog('重命名场景',filePath.slice(11));if(!name)return;
    const to='game/scene/'+name,pid=projectId,v=version;
    const result=await api(url('inspect'),{revision:context().project.revision,baseHash,document:doc,renameScene:{from:filePath,to}});
    if(pid!==projectId||v!==version)throw Error(uiText('草稿已变化，请重新重命名'));
    checkpoint();doc=result.document;filePath=to;changed();report=result;paint();message(uiText('已重命名草稿，同步 ')+result.renamedReferences+uiText(' 处引用；保存后生效'));
  }
  function scenePathDialog(title,value=''){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.className='wg-dialog';
      dialog.innerHTML='<form><h3>'+esc(title)+uiMarkup('</h3><label>场景相对路径<input name="path" required placeholder="章节/车站.txt" value="')+esc(value)+uiMarkup('"></label><p>相对于 game/scene/。重命名会同步静态场景跳转；不会替换对白和注释。</p><button type="submit" class="primary">应用到草稿</button><button type="button" data-cancel>取消</button></form>');
      let result=null;dialog.querySelector('form').onsubmit=e=>{e.preventDefault();result=dialog.querySelector('input').value.trim();dialog.close();};dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>{dialog.remove();resolve(result);};document.body.append(dialog);dialog.showModal();dialog.querySelector('input').focus();
    });
  }
  async function publish(){await loading;if(!doc)throw Error(uiText('请先导入场景剧情'));await openWebgalPublish({api,project:context().project,dirty,save,inspect});}
  const actions={rename:renameScene,asset:bindAsset,check:inspect,save,preview:()=>preview(),publish,history,folder:()=>chooseFile(true,importFolder),'source-import':()=>chooseFile(false,async files=>{if(!files[0])return;if(files[0].size>60*1024*1024)throw Error(uiText('源文件超过 60 MiB'));const value=JSON.parse(await files[0].text());await stageDocument(value.document||value);}),'source-export':()=>download(JSON.stringify({format:'studio-webgal-source',version:1,document:doc},null,2),context().project.title+'-WebGAL源文件.json'),new:async()=>{const name=await scenePathDialog('新建场景');if(!name)return;const path='game/scene/'+name;if(doc.files.some(f=>f.path===path))throw Error(uiText('场景已存在'));const next=copy(doc);next.files.push({path,text:'; 新场景\n'});await stageDocument(next,path);},settings:()=>{checkpoint();doc.entry=q('[data-wg-entry]').value;doc.speakers=q('[data-wg-speakers]').value.split(/[,，]/).map(s=>s.trim()).filter(Boolean);changed();paint();},undo:()=>{if(!undo.length)return;redo.push(copy(doc));doc=undo.pop();changed();paint();},redo:()=>{if(!redo.length)return;undo.push(copy(doc));doc=redo.pop();changed();paint();},previous:()=>{page--;paintVisual();},next:()=>{page++;paintVisual();},add:()=>{checkpoint();const f=getFile(),command=q('[data-wg-command]').value;f.text+=(f.text.endsWith('\n')?'':'\n')+(command==='setTempAnimation'?'setTempAnimation:'+JSON.stringify(DEFAULT_ANIMATION)+' -target=bg-main;':command+':;')+'\n';delete f.commandIds;selected=rows().length-1;changed();paint();},property:()=>{const c=rows()[selected];if(!c||c.multiline)return;const value=q('[data-content]').value,args=q('[data-args]').value.trim();if(/[\r\n]/.test(value+args))throw Error(uiText('多行内容请使用源码模式'));replace(c,c.head+':'+value.replaceAll(';','\\;')+(args?' '+args:'')+';'+c.comment+'\n');},duplicate:()=>{const c=rows()[selected];if(c)replace(c,c.raw+c.raw);},delete:()=>{const c=rows()[selected];if(c)replace(c,'');},up:()=>move(-1),down:()=>move(1),locate:()=>{const c=rows()[selected];if(c)locate(filePath,c.line);},'preview-line':()=>preview(rows()[selected]?.line)};
  function move(step){const all=rows(),c=all[selected],other=all[selected+step];if(!c||!other)return;checkpoint();const f=getFile(),first=step<0?other:c,last=step<0?c:other;f.text=f.text.slice(0,first.start)+last.raw+f.text.slice(first.end,last.start)+first.raw+f.text.slice(last.end);delete f.commandIds;selected+=step;changed();paint();}
  async function run(fn){if(busy)return;busy=true;source.disabled=true;section.setAttribute('aria-busy','true');try{await fn();}catch(e){message(e.message,true);toast(e.message,true);}finally{busy=false;source.disabled=false;section.removeAttribute('aria-busy');}}
  actions.resources=manageResources;
  section.addEventListener('click',e=>{const key=e.target.closest('[data-wg]')?.dataset.wg;if(actions[key])void run(actions[key]);});
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
  return {render(){if(context().project?.id!==projectId)loading=load();const c=content();active=c.target==='source';modeControl.hidden=c.kind!=='mixed';modeControl.value=active?'source':'native';host.classList.toggle('webgal-active',active);document.body.classList.toggle('webgal-active',active);section.hidden=!active;placeholder.hidden=!active;},content,active:()=>content().target==='source',preview:()=>run(()=>preview()),publish:()=>run(publish),importSource:kind=>{void run(async()=>{await loading;await actions[kind]();});},bindAsset:()=>run(bindAsset),newScene:()=>run(actions.new),open(){selectMode('source');},isDirty:()=>dirty};
}

export async function openWebgalPublish({api,project,dirty=false,save,inspect}){
  const capabilities=await api('/webgal/capabilities'),dialog=document.createElement('dialog');dialog.className='wg-dialog';dialog.innerHTML=uiMarkup('<h3>发布游戏</h3><p data-version>作品修订 ')+project.revision+' · 场景运行时 '+esc(capabilities.runtime.version)+uiMarkup('</p><p>网页 ZIP 包包含游戏与运行时，以 HTTP 部署或运行包内 serve.mjs。发布当前场景剧情，不调用 AI。</p><p data-draft>')+ (dirty?'当前有未保存草稿；请先保存，再发布。':'发布锁定提交时的修订；后续编辑不影响本次产物。')+uiMarkup('</p><details><summary>构建与缓存</summary><p>关闭后继续构建，再次打开可查看。下载缓存保留 24 小时。</p></details><div class="wg-release-result" role="status"></div><button data-save')+(!save||!dirty?' hidden':'')+uiMarkup('>保存草稿</button><button data-release class="primary">开始构建</button><button data-cancel hidden>取消构建</button><button data-refresh>刷新任务</button><button data-close>关闭</button>');
  const q=s=>dialog.querySelector(s),result=q('.wg-release-result'),release=q('[data-release]'),cancel=q('[data-cancel]');let current=project,task,timer,closed=false,requesting=false;
  const path='/projects/'+project.id+'/webgal-build',active=()=>task&&['queued','running'].includes(task.status);
  const controls=()=>{release.disabled=requesting||!!active();cancel.hidden=!active();cancel.disabled=requesting;q('[data-save]').disabled=requesting||!!active();};
  function paint(){
    if(closed)return;result.replaceChildren();controls();if(!task){result.textContent=uiText('尚无发布任务');return;}
    const summary=document.createElement('p'),states={queued:'排队中',running:'构建中',ready:'构建完成',failed:'构建失败',cancelled:'已取消'},phases={queued:'等待构建',compile:'检查源文件与组装运行时',archive:'生成 ZIP',complete:'产物已保存'};
    summary.textContent=(states[task.status]||task.status)+uiText(' · 修订 ')+task.revision+' · '+(task.error||phases[task.phase]||'');result.append(summary);
    if(active()){const progress=document.createElement('progress');progress.setAttribute('aria-label',uiText('发布构建进行中'));result.append(progress);}
    if(task.status==='ready'){
      const details=document.createElement('p');details.textContent=(task.bytes/1024/1024).toFixed(1)+uiText(' MiB · 清单 ')+task.manifest.manifestHash;
      const link=document.createElement('a');link.href='/api'+path+'-download?id='+task.id;link.download=current.title+'-WebGAL-r'+task.revision+'.zip';link.textContent=uiText('下载网页游戏 ZIP');link.className='wg-download';result.append(details,link);
    }
  }
  async function refresh(){
    clearTimeout(timer);if(closed)return;
    try{task=task?await api(path+'?id='+task.id):(await api(path)).items[0];paint();if(active())timer=setTimeout(refresh,700);}
    catch(err){if(!closed){result.textContent=uiText('任务状态读取失败：')+err.message+uiText('；可点击刷新任务重试');controls();}}
  }
  q('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>{closed=true;clearTimeout(timer);dialog.remove();};q('[data-refresh]').onclick=()=>{if(!requesting)void refresh();};
  q('[data-save]').onclick=async e=>{requesting=true;controls();try{await save();current=await api('/projects/'+project.id);dirty=false;q('[data-version]').textContent=uiText('作品修订 ')+current.revision+uiText(' · 场景运行时 ')+capabilities.runtime.version;q('[data-draft]').textContent=uiText('已保存修订 ')+current.revision;q('[data-save]').hidden=true;}catch(err){result.textContent=err.message;}finally{requesting=false;controls();}};
  release.onclick=async()=>{requesting=true;controls();clearTimeout(timer);try{
    if(dirty)throw Error(uiText('请先保存草稿'));const saved=await api('/projects/'+project.id+'/webgal');
    if(saved.revision!==current.revision)throw Error(uiText('作品已更新，请关闭发布窗口后重新打开'));
    result.textContent=uiText('正在提交构建…');const submitted=await api(path,{revision:saved.revision,baseHash:saved.baseHash});task=submitted.task;paint();await refresh();
  }catch(err){result.textContent=err.message;}finally{requesting=false;controls();}};
  cancel.onclick=async()=>{if(!task)return;requesting=true;controls();clearTimeout(timer);try{task=await api(path+'-cancel',{id:task.id});paint();}catch(err){result.textContent=err.message;}finally{requesting=false;controls();if(active())timer=setTimeout(refresh,700);}};
  document.body.append(dialog);dialog.showModal();await refresh();
}
