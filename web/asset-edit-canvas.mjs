import {uiText} from './ui-text.mjs';
// The graph stores authored steps. Edges carry a saved library asset, including after an upstream re-edit.
export function createAssetEditCanvas({context,api,onProject,refinery,items,toast,canAdopt,adopt,refresh,showDependencies}) {
  let board,world,toggle,frame,projectId='',shown=false,busy=false,gesture;
  let selected, rootPositions=new Map();
  let view={x:0,y:0,zoom:1};
  const positions=new Map();
  const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
  function button(label,action) {
    const b=make('button',label);b.type='button';
    b.onclick=async()=>{try{await action();}catch(e){toast(e.message,true);}};
    return b;
  }
  function transform(){world.style.transform='translate('+view.x+'px,'+view.y+'px) scale('+view.zoom+')';}
  function zoom(factor,x,y){
    const next=Math.max(.25,Math.min(2,view.zoom*factor)),ratio=next/view.zoom;
    view={zoom:next,x:x-(x-view.x)*ratio,y:y-(y-view.y)*ratio};transform();
  }
  function reveal(node){
    const box=board.getBoundingClientRect(), x=view.x+node.x*view.zoom,y=view.y+node.y*view.zoom;
    if(x<0||y<0||x+238*view.zoom>box.width||y+150*view.zoom>box.height){
      view.x=20-node.x*view.zoom;view.y=16-node.y*view.zoom;transform();
    }
  }
  function switchView(active){
    if(!frame)return;
    shown=active;frame.classList.toggle('editing-asset-nodes',active);
    toggle.textContent=active?uiText('返回界面编排'):uiText('素材节点');
    toggle.setAttribute('aria-pressed',String(active));board.hidden=!active;
    if(active)render();
  }
  async function change(input){
    if(busy)throw Error(uiText('请等待节点保存完成'));
    const {id,revision}=context().project;busy=true;
    try{
      const project=await api('/projects/'+id+'/asset-edit-nodes',{revision,...input});
      if(context().project?.id!==id)return;
      onProject(project);render();return project;
    }finally{busy=false;}
  }
  function indexAssets(){
    const p=context().project,assets=new Map(items().filter(a=>a.references.some(r=>r.projectId===p.id)).map(a=>[a.id,a]));
    for(const row of p.libraryAssets||[]){
      const id=row.kind+':'+row.asset.filename;
      if(!assets.has(id))assets.set(id,{id,kind:row.kind,title:row.name,asset:row.asset,references:[{projectId:p.id}]});
    }
    return assets;
  }
  async function edit(item,parentNodeId,capability){
    const p=await change({action:'add',sourceAssetId:item.id,capabilityId:capability.id,parentNodeId});
    if(!p)return;
    const node=p.assetEditNodes.at(-1);selected=node.id;switchView(true);reveal(node);
    await openEditor(item,node);
  }
  function openEditor(item,node){
    return refinery.open(item,{nodeId:node.id,pluginId:node.pluginId,onSaved:async(saved)=>{
      const states=context().project.assetEditNodes;
      const state=states.findLast(n=>n.sourceAssetId===node.sourceAssetId && n.resultAssetId===saved.id && n.pluginId===node.pluginId);
      if(state){selected=state.id;render();reveal(state);}
    }});
  }
  async function add(item){
    const nodes=context().project.assetEditNodes||[];
    const prior=nodes.findLast(n=>n.resultAssetId===item.id)||nodes.find(n=>n.sourceAssetId===item.id);
    if(prior){selected=prior.resultAssetId===item.id?prior.id:'root:'+item.id;switchView(true);refinery.inspect(item);reveal(selected===prior.id?prior:rootPositions.get(item.id)||prior);return;}
    const capability=refinery.processorFor(item);
    if(!capability)throw Error(uiText('请在工坊安装支持该素材的修改插件'));
    await edit(item,undefined,capability);
  }
  function preview(card,item){
    if(!item){card.append(make('small',uiText('缺少本地素材')));return;}
    const tag=item.asset.mime.startsWith('image/')?'img':item.asset.mime.startsWith('video/')?'video':'audio';
    const media=make(tag);media.src=item.asset.url;media.className='state-preview';
    if(tag==='img'){media.alt=item.title;media.loading='lazy';}else{media.controls=true;media.preload='metadata';}
    card.append(media);
  }
  function editActions(card,item,parent){
    if(!item)return;
    for(const cap of refinery.processorsFor(item)){
      const b=button(uiText(cap.name),()=>edit(item,parent,cap));b.dataset.editNodeChain='';card.append(b);
    }
  }
  function workflow(nodes,selectedNode){
    const root=n=>{while(n.parentNodeId){const p=nodes.find(p=>p.id===n.parentNodeId && p.resultAssetId===n.sourceAssetId);if(!p)break;n=p;}return n.sourceAssetId;};
    const family=nodes.filter(n=>n.resultAssetId && root(n)===root(selectedNode));
    return {format:'galhub.asset-workflow/v1',selected:selectedNode.id,nodes:family.map(n=>{
      const {id,pluginId,capabilityId,sourceAssetId,resultAssetId,x,y,parameters,version}=n;
      const parent=family.find(p=>p.id===n.parentNodeId&&p.resultAssetId===sourceAssetId);
      return {id,pluginId,capabilityId,version,parameters,sourceAssetId,resultAssetId,x,y,parentNodeId:parent?.id};
    })};
  }
  function download(item,node){
    const filename=item.asset.filename;
    const media=make('a',uiText('导出成品'));media.href=item.asset.url;media.download=filename;
    if(!board.querySelector('[data-with-workflow]').checked){media.click();return;}
    const modal=make('dialog'), sidecar=make('a',uiText('下载工作流 JSON'));
    const url=URL.createObjectURL(new Blob([JSON.stringify(workflow(context().project.assetEditNodes,node),null,2)],{type:'application/json'}));
    sidecar.href=url;sidecar.download=filename+'.workflow.json';
    modal.className='asset-export-dialog';modal.setAttribute('aria-label',uiText('导出成品'));
    modal.append(make('h3',item.title),media,sidecar,button(uiText('关闭'),()=>modal.close()));
    modal.addEventListener('close',()=>{URL.revokeObjectURL(url);modal.remove();},{once:true});
    document.body.append(modal);modal.showModal();
  }
  async function loadFiles(files){
    const json=files.find(f=>f.name.toLowerCase().endsWith('.json'));
    if(!json || json.size>512000)throw Error(uiText('请选择工作流 JSON'));
    const data=JSON.parse(await json.text());
    const final=data.nodes?.find(n=>n.id===data.selected);
    if(data.format!=='galhub.asset-workflow/v1'||!final)throw Error(uiText('工作流格式无效'));
    const p=context().project,media=files.find(f=>f!==json);
    if(media){
      if(media.size>32*1024*1024)throw Error(uiText('文件超过大小限制'));
      const [kind,filename]=final.resultAssetId.split(':');
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await media.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
      if(hash!==filename.split('.')[0])throw Error(uiText('成品与工作流摘要不匹配'));
      const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(media);});
      if(context().project.id!==p.id)return;
      const updated=await api('/projects/'+p.id+'/library-upload',{revision:p.revision,kind,filename,base64});
      if(context().project.id!==p.id)return;onProject(updated);await refresh();
    }
    if(context().project.id!==p.id)return;
    const project=await change({action:'import',workflow:data});
    if(project){selected=project.projectEvents.at(-1).data.nodeId;render();reveal(project.assetEditNodes.find(n=>n.id===selected));}
  }
  function mount(top,modebar){
    if(top===frame && board?.isConnected){if(shown)render();return;}
    frame=top;toggle=button(uiText('素材节点'),()=>switchView(!shown));toggle.dataset.editCanvasToggle='';
    modebar.append(toggle);
    board=make('section');board.id='asset-edit-nodes';board.setAttribute('aria-label',uiText('素材修改节点画布'));top.append(board);
    world=make('div');world.className='asset-node-world';board.append(world);
    const nav=make('div');nav.className='asset-node-nav';
    nav.append(button(uiText('缩小'),()=>zoom(.8,board.clientWidth/2,board.clientHeight/2)),button(uiText('放大'),()=>zoom(1.25,board.clientWidth/2,board.clientHeight/2)),
      button(uiText('回到首个节点'),()=>{const first=context().project.assetEditNodes?.[0];view={zoom:1,x:16-(first?.x||0),y:16-(first?.y||0)};transform();}));
    const label=make('label'),check=make('input');check.type='checkbox';check.dataset.withWorkflow='';
    label.append(check,document.createTextNode(uiText('附带工作流 JSON')));
    const file=make('input');file.type='file';file.multiple=true;file.hidden=true;file.accept='.json,image/*,audio/*,video/*';
    file.onchange=async()=>{try{if(file.files.length)await loadFiles([...file.files]);}catch(e){toast(e.message,true);}finally{file.value='';}};
    nav.prepend(button(uiText('依赖与故障影响'),showDependencies),label,button(uiText('导入制作过程'),()=>file.click()),file);
    board.append(nav);
    board.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-gal-asset'))e.preventDefault();};
    board.ondrop=async e=>{
      const key=e.dataTransfer.getData('application/x-gal-asset');if(!key)return;
      e.preventDefault();
      const item=items().find(a=>a.id===key && a.references.some(r=>r.projectId===context().project.id));
      try{if(!item)throw Error(uiText('请先将素材复制到当前工程'));await add(item);}
      catch(error){toast(error.message,true);}
    };
    board.onwheel=e=>{e.preventDefault();const r=board.getBoundingClientRect();zoom(e.deltaY>0?.9:1.1,e.clientX-r.left,e.clientY-r.top);};
    board.onpointerdown=e=>{
      if(busy||e.button!==0||e.target.closest('button,input,label,a,video,audio'))return;
      const card=e.target.closest('[data-edit-node-id]');
      if(card && !e.target.closest('h3'))return;
      const point=card?positions.get(card.dataset.editNodeId):view;
      gesture={id:e.pointerId,card,x:point.x,y:point.y,startX:e.clientX,startY:e.clientY};board.setPointerCapture(e.pointerId);
    };
    board.onpointermove=e=>{
      if(gesture?.id!==e.pointerId)return;
      const {card,x,y,startX,startY}=gesture;
      if(card){
        const p={x:Math.round(x+(e.clientX-startX)/view.zoom),y:Math.round(y+(e.clientY-startY)/view.zoom)};
        positions.set(card.dataset.editNodeId,p);place(card,p);drawEdges();
      }else{view.x=x+e.clientX-startX;view.y=y+e.clientY-startY;transform();}
    };
    board.onpointerup=async e=>{
      if(gesture?.id!==e.pointerId)return;
      const {card,x,y}=gesture;gesture=null;
      if(card){const p=positions.get(card.dataset.editNodeId);if(p.x!==x||p.y!==y){
        try{await change({action:'move',nodeId:card.dataset.editNodeId,...p});}catch(error){toast(error.message,true);render();}
      }}
    };
    board.onpointercancel=()=>{gesture=null;render();};
    switchView(shown);
  }
  const place=(el,p)=>{el.style.left=p.x+'px';el.style.top=p.y+'px';};
  function drawEdges(){
    const svg=world.querySelector('svg');if(!svg)return;svg.replaceChildren();
    for(const n of context().project.assetEditNodes||[]){
      const a=((context().project.assetEditNodes||[]).some(p=>p.id===n.parentNodeId&&p.resultAssetId===n.sourceAssetId)?positions.get(n.parentNodeId):rootPositions.get(n.sourceAssetId)),b=positions.get(n.id);if(!a||!b)continue;
      const path=document.createElementNS('http://www.w3.org/2000/svg','line');
      for(const [key,v] of Object.entries({x1:a.x+230,y1:a.y+45,x2:b.x,y2:b.y+45}))path.setAttribute(key,v);
      svg.append(path);
    }
  }
  function render(){
    if(!board?.isConnected||!shown||gesture)return;
    const p=context().project;
    if(projectId!==p.id){projectId=p.id;selected=undefined;view={x:0,y:0,zoom:1};}
    transform();world.replaceChildren();positions.clear();
    const nodes=p.assetEditNodes||[];
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('aria-hidden','true');world.append(svg);
    if(!nodes.length){const help=make('p',uiText('从素材栏选择素材，或拖到这里开始编辑。'));help.className='asset-node-empty';world.append(help);}
    const assets=indexAssets();rootPositions.clear();
    const roots=nodes.filter(n=>!nodes.some(up=>up.id===n.parentNodeId && up.resultAssetId===n.sourceAssetId));
    for(const n of roots){
      if(rootPositions.has(n.sourceAssetId))continue;
      const item=assets.get(n.sourceAssetId),card=make('article'),key='root:'+n.sourceAssetId;
      const point={x:n.x-275,y:n.y};rootPositions.set(n.sourceAssetId,point);place(card,point);
      card.dataset.selected=String(selected===key);card.append(make('h3',uiText('原始素材')),make('p',item?.title||n.sourceAssetId));
      preview(card,item);editActions(card,item);
      card.onclick=e=>{if(!e.target.closest('button,input,video,audio')&&item){selected=key;refinery.inspect(item);render();}};
      world.append(card);
    }
    for(const n of nodes){
      const source=assets.get(n.sourceAssetId),result=assets.get(n.resultAssetId);
      const cap=source && refinery.processorFor(source,n.pluginId),card=make('article');
      card.dataset.editNodeId=n.id;card.dataset.selected=String(selected===n.id);place(card,n);positions.set(n.id,{x:n.x,y:n.y});
      const name=uiText(cap?.name||n.pluginId);
      card.append(make('h3',n.resultAssetId?(result?.title||uiText('已保存状态')):name),
        make('small',name+' · '+(n.version||uiText('版本未知'))));
      if(n.parameters && Object.keys(n.parameters).length){
        const details=make('details');details.append(make('summary',uiText('处理参数')),make('pre',JSON.stringify(n.parameters,null,2)));card.append(details);
      }
      if(!cap)card.append(make('small',uiText('需要安装插件')));
      if(n.imported && !source)card.append(make('small',uiText('缺少本地素材')+' · '+n.sourceAssetId));
      preview(card,n.resultAssetId?result:source);
      if(!n.resultAssetId){
        const open=button(uiText('打开修改'),()=>openEditor(source,n));open.disabled=!cap;open.dataset.editNodeOpen='';card.append(open);
        const del=button(uiText('移除节点'),async()=>{if(refinery.hasNodeDraft(n.id))throw Error(uiText('此节点仍有未保存草稿，请先保存或撤销编辑'));
          await change({action:'remove',nodeId:n.id});refinery.closeNode(n.id);});del.dataset.editNodeRemove='';card.append(del);
      } else {
        editActions(card,result,n.id);
        card.append(button(uiText('回到上一步'),()=>{const parent=nodes.find(up=>up.id===n.parentNodeId && up.resultAssetId===n.sourceAssetId);
          selected=parent?.id||'root:'+n.sourceAssetId;if(source)refinery.inspect(source);render();reveal(parent||rootPositions.get(n.sourceAssetId));}));
        if(result){
          card.onclick=e=>{if(!e.target.closest('button,input,video,audio,details')&&!gesture){selected=n.id;refinery.inspect(result);render();}};
          if(p.libraryAssets?.some(a=>a.nodeOnly && a.kind+':'+a.asset.filename===result.id))
            card.append(button(uiText('存入素材库'),async()=>{await change({action:'publish',nodeId:n.id});await refresh();}));
          card.append(button(uiText('导出成品'),()=>download(result,n)));
          if(canAdopt(result.id)){const b=button(uiText('对比与采用'),()=>adopt(result.id,source));b.dataset.editNodeAdopt='';card.append(b);}
        }
      }
      world.append(card);
    }
    drawEdges();
  }
  function unmount(){toggle?.remove();board?.remove();frame=null;gesture=null;}
  return {mount,unmount,add,render};
}
