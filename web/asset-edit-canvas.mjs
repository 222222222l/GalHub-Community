import {uiText} from './ui-text.mjs';
// The graph stores authored steps. Edges carry a saved library asset, including after an upstream re-edit.
export function createAssetEditCanvas({context,api,onProject,refinery,items,toast,canAdopt,adopt}) {
  let board,world,toggle,frame,projectId='',shown=false,busy=false,gesture;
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
  async function add(item,parentNodeId){
    const c=refinery.processorFor(item);
    if(!c)throw Error(uiText('请在工坊安装支持该素材的修改插件'));
    const p=await change({action:'add',sourceAssetId:item.id,capabilityId:c.id,parentNodeId});
    if(p){switchView(true);reveal(p.assetEditNodes.at(-1));}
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
      if(busy||e.button!==0||e.target.closest('button'))return;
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
      const a=positions.get(n.parentNodeId),b=positions.get(n.id);if(!a||!b)continue;
      const path=document.createElementNS('http://www.w3.org/2000/svg','line');
      for(const [key,v] of Object.entries({x1:a.x+230,y1:a.y+45,x2:b.x,y2:b.y+45}))path.setAttribute(key,v);
      svg.append(path);
    }
  }
  function render(){
    if(!board?.isConnected||!shown||gesture)return;
    const p=context().project;
    if(projectId!==p.id){projectId=p.id;view={x:0,y:0,zoom:1};}
    transform();world.replaceChildren();positions.clear();
    const nodes=p.assetEditNodes||[];
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('aria-hidden','true');world.append(svg);
    if(!nodes.length){const help=make('p','在左侧工程素材上点击「添加修改节点」。可用的节点来自工坊已安装的插件。');help.className='asset-node-empty';world.append(help);}
    const assets=new Map(items().map(a=>[a.id,a]));
    for(const n of nodes){
      const source=assets.get(n.sourceAssetId), result=assets.get(n.resultAssetId);
      const cap=source && refinery.processorFor(source,n.pluginId);
      const card=make('article');card.dataset.editNodeId=n.id;place(card,n);positions.set(n.id,{x:n.x,y:n.y});
      const h=make('h3',cap?.name||n.pluginId);card.append(h,make('p','输入 · '+(source?.title||n.sourceAssetId)),
        make('p','候选 · '+(result?.title||n.resultAssetId||'尚未保存')));
      const open=button(cap?uiText('打开修改'):uiText('需要安装插件'),()=>refinery.open(source,{nodeId:n.id,pluginId:n.pluginId,candidate:result}));
      open.dataset.editNodeOpen='';open.disabled=!source||cap?.id!==n.capabilityId;
      const del=button(uiText('移除节点'),async()=>{
        if(refinery.hasNodeDraft?.(n.id))throw Error(uiText('此节点仍有未保存草稿，请先保存或撤销编辑'));
        if(await change({action:'remove',nodeId:n.id}))refinery.closeNode(n.id);
      });del.dataset.editNodeRemove='';card.append(open,del);
      if (result && canAdopt(result.id)) {
        const use = button(uiText('对比与采用'), () => adopt(result.id,source));
        use.dataset.editNodeAdopt='';card.append(use);
      }
      if(result && refinery.available(result)){const next=button(uiText('用候选继续修改'),()=>add(result,n.id));next.dataset.editNodeChain='';card.append(next);}
      world.append(card);
    }
    drawEdges();
  }
  function unmount(){toggle?.remove();board?.remove();frame=null;gesture=null;}
  return {mount,unmount,add,render};
}
