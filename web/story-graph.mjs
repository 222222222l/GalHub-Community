import {uiMarkup, uiText} from './ui-text.mjs';
import {createStoryRouting,storyNodeStyle} from './story-routing.mjs';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
// Share narrative identity, not per-worldline staging or generated media.
const narrative=frame=>{
  const {cast,media,...scene}=frame.scene;
  return JSON.stringify([scene,frame.texts,frame.storyCues,frame.origins]);
};
const sameFrame=(a,b)=>a&&b&&a.id===b.id&&narrative(a)===narrative(b);
const routeMember=(node,current)=>node.members.find(m=>m.sessionId===current)||node.members[0];
const width=196,headerHeight=100,optionHeight=28,columnStep=248;
const sockets={next:25,choice:55};
const nodeHeight=node=>headerHeight+(node.ports?.length||0)*optionHeight;
function place(node,pos){
  if(Number.isFinite(pos?.x)&&Number.isFinite(pos?.y))Object.assign(node,{x:pos.x,y:pos.y});
}
export function graphPortsMatch(a,b){
  return Boolean(a&&b&&(a.direction==='input'&&b.direction==='output'||a.direction==='output'&&b.direction==='input')&&a.type===b.type&&
    (a.ref.sessionId!==b.ref.sessionId||a.ref.turnId!==b.ref.turnId));
}
export function shotGroup(project,scope){const session=project.sessions.find(s=>s.id===scope?.sessionId),group=session?.shotGroups?.find(g=>g.id===scope?.groupId);return group?{session,group,targets:group.turnIds.filter(id=>session.frames.some(f=>f.id===id)).map(turnId=>({sessionId:session.id,turnId}))}:null;}
export function unpackTargets(project,targets,current,scope){
  if(targets.length)return targets;
  const opened=shotGroup(project,scope);if(opened)return opened.targets;
  const session=project.sessions.find(s=>s.id===current.sessionId),frame=session?.frames[current.index],group=session?.shotGroups?.find(g=>g.turnIds.includes(frame?.id));
  return group?shotGroup(project,{sessionId:session.id,groupId:group.id}).targets:[];
}
export function buildStoryGraph(project, positions = {}, options = {}) {
  const opened=shotGroup(project,options.group);
  if(opened){
    const {session,group}=opened,nodes=session.frames.flatMap((f,index)=>group.turnIds.includes(f.id)?[{id:session.id+'/'+f.id,sessionId:session.id,turnId:f.id,index,title:f.scene.title,location:f.scene.location,ending:f.scene.ending,start:index===0,members:[{sessionId:session.id,turnId:f.id,index}]}]:[]);
    nodes.forEach((n,i)=>{Object.assign(n,{x:24+i*columnStep,y:24});place(n,positions[n.id]);});
    return graphRoutes(project,nodes,nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id,type:'sequence'})),Object.fromEntries(nodes.map(n=>[n.id,n.id])),session.id);
  }
  let nodes=[],edges=[];const aliases={},sessions=project.sessions||[],done=new Set(),visiting=new Set(),byId=new Map();
  const nodeId=(sid,fid='')=>sid+'/'+fid;
  const laneHeight=132+optionHeight*Math.max(0,...sessions.flatMap(s=>s.frames.map(f=>f.scene.choices?.length||0)));
  function add(node){nodes.push(node);byId.set(node.id,node);return node;}
  function edge(from,to,type='sequence'){if(from&&from!==to)edges.push({from,to,type});}
  function branch(s){
    if(done.has(s.id)||visiting.has(s.id))return;visiting.add(s.id);
    const parent=sessions.find(p=>p.id===s.parentId);if(parent)branch(parent);
    const lane=sessions.indexOf(s),y=24+lane*laneHeight;
    const anchor=Object.hasOwn(s,'forkTurnId')?s.forkTurnId:s.frames[s.forkAt]?.id;
    let prefix=parent&&anchor?s.frames.findLastIndex(f=>f.id===anchor||f.origins?.some(o=>o.turnId===anchor))+1:0;
    // If the anchor was removed in this branch, only the still-shared prefix is history.
    if(parent&&anchor&&!prefix)while(prefix<s.frames.length&&sameFrame(s.frames[prefix],parent.frames[prefix]))prefix++;
    let shared=0,last=null;
    while(parent&&shared<prefix&&sameFrame(s.frames[shared],parent.frames[shared])){
      const f=s.frames[shared],canonical=aliases[nodeId(parent.id,parent.frames[shared].id)];if(!canonical)break;
      aliases[nodeId(s.id,f.id)]=canonical;byId.get(canonical).members.push({sessionId:s.id,turnId:f.id,index:shared});last=canonical;shared++;
    }
    let x=last?(byId.get(last).x+columnStep):244;
    const frameNode=index=>{
      const f=s.frames[index],key=nodeId(s.id,f.id),node=add({id:key,sessionId:s.id,turnId:f.id,index,x,y,title:f.scene.title,location:f.scene.location,ending:f.scene.ending,start:index===prefix,members:[{sessionId:s.id,turnId:f.id,index}]});
      aliases[key]=key;edge(last,key);last=key;x=node.x+columnStep;return node;
    };
    // A changed inherited snapshot stays BEFORE the branch marker, never after it.
    for(let i=shared;i<prefix;i++)frameNode(i);
    const rootId=nodeId(s.id),root=add({id:rootId,sessionId:s.id,index:-1,x:parent?x:20,y,title:s.name,root:true,shared,members:[]});
    let source=last;
    if(parent&&!source&&anchor){const f=parent.frames.findLast(f=>f.origins?.some(o=>o.turnId===anchor)||f.id===anchor);if(f)source=aliases[nodeId(parent.id,f.id)];}
    if(parent)edge(source||(!anchor?nodeId(parent.id):null),rootId,'fork');
    last=rootId;x=root.x+columnStep;for(let i=prefix;i<s.frames.length;i++)frameNode(i);
    done.add(s.id);visiting.delete(s.id);
  }
  for(const s of sessions)branch(s);
  // Collapse only the view. Original frames, cue boundaries and outgoing branches
  // remain intact; aliases and selection expand back to their actual frames.
  for(const s of [...sessions].sort((a,b)=>Number(b.id===options.currentSessionId)-Number(a.id===options.currentSessionId)))for(const group of s.shotGroups||[]){
    const parts=group.turnIds.map(id=>nodes.find(n=>n.id===aliases[nodeId(s.id,id)]&&!n.root&&!n.groupId));
    if(parts.some(n=>!n)||new Set(parts).size!==parts.length)continue;
    const first=parts[0],ids=new Set(parts.map(n=>n.id)),key=s.id+'/group-'+group.id;
    const combined={...first,id:key,sessionId:s.id,turnId:group.turnIds[0],title:group.name,location:parts.length+' 个镜头 · 保留内部演出',groupId:group.id,turnIds:group.turnIds,members:parts.flatMap(n=>n.members)};
    nodes=nodes.filter(n=>!ids.has(n.id));nodes.push(combined);
    edges=edges.map(e=>({...e,from:ids.has(e.from)?key:e.from,to:ids.has(e.to)?key:e.to})).filter((e,i,list)=>e.from!==e.to&&list.findIndex(x=>x.from===e.from&&x.to===e.to&&x.type===e.type)===i);
    for(const alias of Object.keys(aliases))if(ids.has(aliases[alias]))aliases[alias]=key;
  }
  for(const node of nodes)place(node,positions[node.id]);
  return graphRoutes(project,nodes,edges,aliases,options.currentSessionId);
}

function graphRoutes(project,nodes,edges,aliases,current){
  const routing=createStoryRouting(project),ports=[],drawn=new Set(),bySession=new Map(project.sessions.map(s=>[s.id,s]));
  for(const n of nodes){
    const member=routeMember(n,current),ref=n.root?{sessionId:n.sessionId,turnId:null}:member;
    n.appearance=storyNodeStyle(project,ref);
    if(n.root||n.groupId)continue;
    const session=bySession.get(member.sessionId),frame=session.frames[member.index];
    const route=routing.authored(member);
    n.continuation=route;
    n.sequence=!!session.frames[member.index+1];
    if(route){
      const sequence=session.frames[member.index+1],next=sequence&&aliases[session.id+'/'+sequence.id];
      if(next)drawn.add(n.id+'|'+next);
      const target=route.target&&aliases[route.target.sessionId+'/'+route.target.turnId];
      if(target&&target!==n.id)edges.push({from:n.id,to:target,type:'manual'});
    }
    n.ports=(frame.scene.choices||[]).map((choice,index)=>{
      const result=routing.choice(member,choice);
      const target=result?.target,found=target&&bySession.get(target.sessionId)?.frames.find(f=>f.id===target.turnId);
      const port={id:n.id+'/choice-'+index,nodeId:n.id,offset:headerHeight+optionHeight*(index+.5),choice,
        from:{sessionId:member.sessionId,turnId:member.turnId},kind:result?.kind||'pending',title:found?.scene.title};
      ports.push(port);
      const destination=target&&aliases[target.sessionId+'/'+target.turnId];
      if(destination&&destination!==n.id){edges.push({from:port.id,to:destination,type:port.kind});drawn.add(n.id+'|'+destination);}
      return port;
    });
  }
  return {nodes,ports,edges:edges.filter(e=>e.type!=='sequence'||!drawn.has(e.from+'|'+e.to)),aliases,
    width:Math.max(460,...nodes.map(n=>n.x+width+24)),height:Math.max(180,...nodes.map(n=>n.y+nodeHeight(n)+24))};
}

function wirePath(a,b){
  const bend=Math.max(40,Math.abs(b.x-a.x)*.45);
  const start=a.direction==='input'?-1:1,end=b.direction==='output'?1:-1;
  return 'M '+a.x+' '+a.y+' C '+(a.x+bend*start)+' '+a.y+', '+(b.x+bend*end)+' '+b.y+', '+b.x+' '+b.y;
}
export function graphPath(a,b){
  return wirePath({x:a.x+width,y:a.y+(a.height||headerHeight)/2},{x:b.x,y:b.y+(b.height||headerHeight)/2});
}
function portPoint(node,direction,offset){
  return {x:node.x+(direction==='output'?width:0),y:node.y+offset,direction};
}
export function storyGraphHTML(project,current,positions={},options={}){
  const graph=buildStoryGraph(project,positions,{...options,currentSessionId:current.sessionId});
  const nodes=new Map(graph.nodes.map(n=>[n.id,n])),choices=new Map(graph.ports.map(port=>[port.id,port]));
  function socketHTML({id,ref,direction,type,offset,choice=null,label,connected=false,canCreate=false}){
    const title=esc(label),info=esc(JSON.stringify({ref,direction,type,choice,canCreate}));
    return '<button type="button" class="graph-socket '+direction+' '+type+(connected?' connected':'')+'" data-graph-socket="'+esc(id)+'" data-socket="'+info+'" data-port-offset="'+offset+'" style="--port-y:'+offset+'px" aria-pressed="false" aria-label="'+title+'" title="'+title+'"></button>';
  }
  const activeNodes=new Set(graph.nodes.filter(n=>n.root?n.sessionId===current.sessionId:n.members.some(m=>m.sessionId===current.sessionId)).map(n=>n.id));
  const lines=graph.edges.map(e=>{
    const choice=choices.get(e.from),a=nodes.get(choice?.nodeId||e.from),b=nodes.get(e.to);
    if(!a||!b)return '';
    const type=choice?'choice':'next',structural=a.root||b.root||e.type==='fork',sourcePort=choice?.id||a.id+'/out-next';
    const start=portPoint(a,'output',choice?.offset??(structural||a.groupId?40:sockets.next));
    const end=portPoint(b,'input',structural||b.groupId?40:sockets[type]);
    const muted=structural?' structure':!activeNodes.has(a.id)?' quiet':'';
    return '<path data-graph-from="'+esc(a.id)+'" data-graph-to="'+esc(b.id)+'" data-wire-source="'+esc(sourcePort)+'" data-from-offset="'+(start.y-a.y)+'" data-to-offset="'+(end.y-b.y)+'" class="graph-wire '+type+' graph-'+e.type+muted+'" d="'+wirePath(start,end)+'"/>';
  }).join('');
  const status={manual:'手工连线',recorded:'已生成',equivalent:'自动复用',pending:uiText('待编排'),unlinked:'已断开',unavailable:'目标失效'};
  return uiMarkup('<div class="story-graph-scroll" tabindex="0" aria-label="分镜节点图。滚轮缩放，拖空白处平移，拖同色端口连线。方向键平移，Home 查看全图"><div class="story-graph-canvas"><svg width="')+graph.width+'" height="'+graph.height+'" aria-hidden="true">'+lines+'<path class="graph-wire-draft" hidden/></svg>'+graph.nodes.map(n=>{
    const member=routeMember(n,current.sessionId);
    const active=n.root?n.sessionId===current.sessionId&&!project.sessions.find(s=>s.id===n.sessionId)?.frames.length:n.members.some(m=>m.sessionId===current.sessionId&&m.index===current.index);
    const target=n.root?n.id:member.sessionId+'/'+member.turnId;
    const ref=!n.root&&!n.groupId?{sessionId:member.sessionId,turnId:member.turnId}:null;
    const tags=[n.start?'起始':null,n.ports?.length?'分支':null,n.ending?'结局':null,n.members.length>1?'共享':null].filter(Boolean);
    const title=n.root?(n.shared?'共享前 '+n.shared+' 个镜头 · 切换世界线':uiText('切换世界线')):n.location;
    const type=n.root?' graph-root'+(n.sessionId===current.sessionId?' route-current':''):n.groupId?' graph-group':n.ending?' graph-ending':n.start?' graph-start':n.ports?.length?' graph-decision':'';
    const color=n.appearance?.color,note=n.appearance?.note,height=nodeHeight(n);
    const inputs=ref?Object.entries(sockets).map(([type,offset])=>socketHTML({id:n.id+'/in-'+type,ref,type,offset,direction:'input',label:(type==='choice'?'选项':'后续')+'输入 · '+n.title,connected:true})).join(''):'';
    const outgoing=ref&&!n.ending?socketHTML({id:n.id+'/out-next',ref,type:'next',offset:sockets.next,direction:'output',
      label:'后续输出 · '+(n.continuation?status[n.continuation.kind]:n.sequence?'顺序接续':'待连接'),
      connected:n.continuation?!!n.continuation.target:n.sequence}):'';
    const labels=n.ports?.map(port=>{
      const detail=port.choice.label+' · '+status[port.kind]+(port.title?' → '+port.title:'');
      return '<div class="graph-option" title="'+esc(detail)+'">'+esc(port.choice.label)+'</div>';
    }).join('')||'';
    const outputs=n.ports?.map(port=>socketHTML({id:port.id,ref:port.from,choice:port.choice,type:'choice',offset:port.offset,direction:'output',
      label:port.choice.label+' · '+status[port.kind]+(port.title?' → '+port.title:port.kind==='pending'?' · 拖到空白处生成分支':''),connected:!!port.title,canCreate:port.kind==='pending'})).join('')||'';
    return '<div data-graph-node="'+esc(n.id)+'" data-node-height="'+height+'"'+(n.groupId?' data-graph-group="'+esc(n.groupId)+'" data-group-session="'+esc(n.sessionId)+'"':'')+' data-graph-targets="'+esc(JSON.stringify(n.root?[]:n.groupId?n.members.filter(m=>m.sessionId===n.sessionId):[member]))+'" class="story-graph-node'+(active?' current':'')+type+'" style="left:'+n.x+'px;top:'+n.y+'px;height:'+height+'px'+(color&&/^#[a-f0-9]{6}$/i.test(color)?';--graph-node-color:'+color:'')+'"><div class="graph-card-head"><button class="graph-card-main" data-graph-seek="'+esc(target)+'" aria-current="'+active+'"><small>'+(n.root?uiText('世界线'):n.groupId?n.turnIds.length+' 个镜头':[String(member.index+1).padStart(2,'0'),...tags].join(' · '))+'</small><strong>'+esc(n.title)+'</strong><span>'+esc(title)+'</span>'+(note?'<span class="graph-note" title="'+esc(note)+'">'+esc(note)+'</span>':'')+'</button><button class="graph-node-menu" data-graph-manage="'+esc(target)+'" aria-label="管理 '+(n.groupId?'镜头组 ':'')+esc(n.title)+'">⋯</button></div>'+labels+inputs+outgoing+outputs+'</div>';
  }).join('')+'</div></div>';
}
export function graphCamera(value={}){
  return {x:Number.isFinite(value?.x)?value.x:0,y:Number.isFinite(value?.y)?value.y:0,scale:Math.max(.15,Math.min(3,Number.isFinite(value?.scale)?value.scale:1))};
}
export function zoomGraphAt(camera,point,scale){
  const next=graphCamera({...camera,scale}),ratio=next.scale/camera.scale;
  return {...next,x:point.x-(point.x-camera.x)*ratio,y:point.y-(point.y-camera.y)*ratio};
}
// Camera coordinates are screen pixels; node coordinates remain in graph space.
export function nodesInMarquee(nodes,from,to,camera){
  const left=(Math.min(from.x,to.x)-camera.x)/camera.scale,top=(Math.min(from.y,to.y)-camera.y)/camera.scale,right=(Math.max(from.x,to.x)-camera.x)/camera.scale,bottom=(Math.max(from.y,to.y)-camera.y)/camera.scale;
  return nodes.filter(n=>!n.root&&n.x<=right&&n.x+width>=left&&n.y<=bottom&&n.y+(n.height||headerHeight)>=top).map(n=>n.id);
}
export function mountGraphDrag(host,{positions,camera={},onCamera=()=>{},onSave,onConnect=()=>{},onCreateBranch=()=>{},onPortMenu=()=>{},onError=()=>{},disabled=false,selected=new Set(),selectionMode=()=>false,onSelection=()=>{}}){
  const viewport=host.querySelector('.story-graph-scroll'),canvas=viewport?.querySelector('.story-graph-canvas');
  if(!canvas)return;
  let view=graphCamera(camera),drag=null,armed=null,suppress=false,raf=0;
  const nodes=new Map([...canvas.querySelectorAll('[data-graph-node]')].map(node=>[node.dataset.graphNode,node]));
  const ports=new Map([...canvas.querySelectorAll('[data-graph-socket]')].map(el=>[el,{
    ...JSON.parse(el.dataset.socket),el,offset:Number(el.dataset.portOffset),node:el.closest('[data-graph-node]')
  }]));
  const wires=[...canvas.querySelectorAll('[data-wire-source]')],draft=canvas.querySelector('.graph-wire-draft');
  const coordinates=node=>({x:parseFloat(node.style.left),y:parseFloat(node.style.top)});
  const rectOf=node=>({...coordinates(node),height:Number(node.dataset.nodeHeight)});
  const point=(x,y)=>{
    const r=viewport.getBoundingClientRect();
    return {x:x-r.left-viewport.clientLeft,y:y-r.top-viewport.clientTop};
  };
  const world=p=>({x:(p.x-view.x)/view.scale,y:(p.y-view.y)/view.scale});
  const anchor=port=>portPoint(coordinates(port.node),port.direction,port.offset);
  function paint(){
    canvas.style.transform='translate('+view.x+'px,'+view.y+'px) scale('+view.scale+')';
    viewport.style.backgroundPosition=view.x+'px '+view.y+'px';
    viewport.style.backgroundSize=16*view.scale+'px '+16*view.scale+'px';
    const label=host.querySelector('[data-graph-zoom-reset]');
    if(label)label.textContent=Math.round(view.scale*100)+'%';
  }
  function saveCamera(){if(onCamera({...view})===false)onError('画布视图保存失败，请勿关闭页面');}
  function paintSelection(){
    for(const [id,node] of nodes){
      const yes=selected.has(id);
      node.classList.toggle('batch-selected',yes);
      node.querySelector('[data-graph-seek]')?.setAttribute('aria-pressed',String(yes));
    }
    onSelection([...selected]);
  }
  function toggleSelection(node){
    if(node.dataset.graphTargets==='[]')return;
    const id=node.dataset.graphNode;
    if(selected.has(id))selected.delete(id);else selected.add(id);
    paintSelection();
  }
  function links(){
    for(const wire of wires){
      wire.setAttribute('d',wirePath(
        portPoint(coordinates(nodes.get(wire.dataset.graphFrom)),'output',Number(wire.dataset.fromOffset)),
        portPoint(coordinates(nodes.get(wire.dataset.graphTo)),'input',Number(wire.dataset.toOffset))
      ));
    }
  }
  function zoom(scale,p={x:viewport.clientWidth/2,y:viewport.clientHeight/2}){
    view=zoomGraphAt(view,p,scale);paint();saveCamera();
  }
  function center(node){
    if(!node)return;
    const p=rectOf(node);
    view={...view,x:viewport.clientWidth/2-(p.x+width/2)*view.scale,y:viewport.clientHeight/2-(p.y+p.height/2)*view.scale};
    paint();saveCamera();
  }
  function fit(){
    const rects=[...nodes.values()].map(rectOf);
    if(!rects.length)return;
    const left=Math.min(...rects.map(n=>n.x)),top=Math.min(...rects.map(n=>n.y));
    const w=Math.max(...rects.map(n=>n.x+width))-left,h=Math.max(...rects.map(n=>n.y+n.height))-top;
    view=graphCamera({scale:Math.min(1,(viewport.clientWidth-44)/w,(viewport.clientHeight-32)/h)});
    view.x=(viewport.clientWidth-w*view.scale)/2-left*view.scale;
    view.y=(viewport.clientHeight-h*view.scale)/2-top*view.scale;
    paint();saveCamera();
  }

  function showPorts(source,target){
    viewport.classList.toggle('is-wiring',!!source);
    for(const port of ports.values()){
      port.el.classList.toggle('compatible',graphPortsMatch(source,port));
      port.el.classList.toggle('snap',port===target);
      port.el.setAttribute('aria-pressed',String(port===source));
    }
    for(const wire of wires)wire.classList.toggle('rewiring',source?.direction==='output'&&wire.dataset.wireSource===source.el.dataset.graphSocket);
  }
  function selectPort(port){
    armed=port;draft.setAttribute('hidden','');showPorts(armed);
  }
  function connect(a,b){
    if(!graphPortsMatch(a,b))return;
    selectPort(null);
    const output=a.direction==='output'?a:b,input=output===a?b:a;
    Promise.resolve(onConnect({from:output.ref,choice:output.choice,to:input.ref})).catch(error=>onError(error.message));
  }
  function socketNear(x,y,source){
    const hit=document.elementFromPoint(x,y);
    if(!viewport.contains(hit))return null;
    const exact=ports.get(hit.closest('[data-graph-socket]'));
    if(exact)return exact;
    const p=point(x,y);
    let near=null,best=12;
    for(const port of ports.values()){
      if(port===source)continue;
      const a=anchor(port),sx=a.x*view.scale+view.x,sy=a.y*view.scale+view.y;
      if(sx<0||sy<0||sx>viewport.clientWidth||sy>viewport.clientHeight)continue;
      const distance=Math.hypot(sx-p.x,sy-p.y);
      if(distance<best){near=port;best=distance;}
    }
    return near;
  }
  function previewWire(){
    const {port,client}=drag;
    const found=socketNear(client.x,client.y,port),target=graphPortsMatch(port,found)?found:null;
    const end=target?anchor(target):{...world(point(client.x,client.y)),direction:port.direction==='output'?'input':'output'};
    draft.setAttribute('class','graph-wire-draft '+port.type);
    draft.setAttribute('d',wirePath(anchor(port),end));
    draft.removeAttribute('hidden');
    if(drag.target!==target){drag.target=target;showPorts(port,target);}
  }
  function moveNode(){
    const p=world(point(drag.client.x,drag.client.y));
    Object.assign(drag.node.style,{left:p.x-drag.grab.x+'px',top:p.y-drag.grab.y+'px'});
    links();
  }
  function autoPan(){
    raf=0;
    if(!drag?.moved||!(drag.node||drag.port)||!viewport.isConnected)return;
    const p=point(drag.client.x,drag.client.y);
    const edge=(n,size)=>{
      const margin=Math.min(42,size/4);
      if(n<margin)return Math.min(16,(margin-n)*.32);
      if(n>size-margin)return -Math.min(16,(n-size+margin)*.32);
      return 0;
    };
    const x=edge(p.x,viewport.clientWidth),y=edge(p.y,viewport.clientHeight);
    if(x||y){
      view={...view,x:view.x+x,y:view.y+y};paint();
      if(drag.port)previewWire();else moveNode();
      raf=requestAnimationFrame(autoPan);
    }
  }
  function selectionDrag(from){
    const box=document.createElement('div');box.className='graph-marquee';viewport.append(box);
    return {box,from,base:[...selected],moved:true};
  }
  function updateMarquee(e){
    const {box,from,base}=drag,to=point(e.clientX,e.clientY);
    Object.assign(box.style,{left:Math.min(to.x,from.x)+'px',top:Math.min(to.y,from.y)+'px',width:Math.abs(to.x-from.x)+'px',height:Math.abs(to.y-from.y)+'px'});
    const entries=[...nodes].map(([id,node])=>({...rectOf(node),id,root:node.dataset.graphTargets==='[]'}));
    selected.clear();
    for(const id of [...base,...nodesInMarquee(entries,from,to,view)])selected.add(id);
    paintSelection();
  }

  viewport.addEventListener('wheel',e=>{
    e.preventDefault();if(drag)return;
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?viewport.clientHeight:1);
    zoom(view.scale*Math.exp(-Math.max(-500,Math.min(500,delta))*.0015),point(e.clientX,e.clientY));
  },{passive:false});
  viewport.addEventListener('pointerdown',e=>{
    if(drag||![0,1].includes(e.button))return;
    suppress=false;
    if(e.button===0&&e.target.closest('[data-graph-manage]'))return;
    const node=e.button===0?e.target.closest('[data-graph-node]'):null;
    if(node&&disabled)return;
    const port=e.button===0?ports.get(e.target.closest('[data-graph-socket]')):null;
    const client={x:e.clientX,y:e.clientY},screen=point(client.x,client.y);
    const capture=port?.el||e.target.closest('[data-graph-seek]')||(node?e.target:viewport);
    const gesture={id:e.pointerId,client,initial:client,camera:{...view},capture,port,node,moved:false};
    const modifier=e.ctrlKey||e.metaKey||e.shiftKey;
    if(port){drag=gesture;}
    else if(node&&modifier){toggleSelection(node);suppress=true;e.preventDefault();return;}
    else if(!node&&!disabled&&e.button===0&&(modifier||selectionMode())){
      drag={...gesture,...selectionDrag(screen)};
      if(!modifier){selected.clear();drag.base=[];paintSelection();}
    }else{
      const start=node&&coordinates(node),p=world(screen);
      drag={...gesture,start,grab:start&&{x:p.x-start.x,y:p.y-start.y}};
    }
    capture.setPointerCapture(e.pointerId);
    if(!e.target.closest('button'))viewport.focus({preventScroll:true});
    if(e.button===1||drag.box)e.preventDefault();
  });
  viewport.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.box){updateMarquee(e);e.preventDefault();return;}
    const dx=e.clientX-drag.initial.x,dy=e.clientY-drag.initial.y;
    if(!drag.moved&&Math.hypot(dx,dy)<3)return;
    if(!drag.moved){
      if(drag.port){armed=null;showPorts(drag.port);}
      viewport.classList.add('dragging');
    }
    drag.moved=true;drag.client={x:e.clientX,y:e.clientY};e.preventDefault();
    if(drag.port)previewWire();
    else if(drag.node)moveNode();
    else{view={...drag.camera,x:drag.camera.x+dx,y:drag.camera.y+dy};paint();}
    if(!raf&&(drag.node||drag.port))raf=requestAnimationFrame(autoPan);
  });
  function finish(commit){
    if(!drag)return;
    const d=drag;drag=null;
    cancelAnimationFrame(raf);raf=0;
    if(d.capture.hasPointerCapture(d.id))d.capture.releasePointerCapture(d.id);
    viewport.classList.remove('dragging');
    suppress=d.moved;
    if(d.box){
      d.box.remove();
      if(!commit){selected.clear();for(const id of d.base)selected.add(id);}
      paintSelection();return;
    }
    if(!d.moved)return;
    if(!commit){
      view=d.camera;paint();
      if(d.start){Object.assign(d.node.style,{left:d.start.x+'px',top:d.start.y+'px'});links();}
    }else{
      if(d.node&&!d.port){
        positions[d.node.dataset.graphNode]=coordinates(d.node);
        if(onSave(positions)===false)onError('节点位置保存失败，请勿关闭页面');
      }
      if(view.x!==d.camera.x||view.y!==d.camera.y)saveCamera();
    }
    if(d.port){
      selectPort(null);
      if(commit&&d.target)connect(d.port,d.target);
      else if(commit&&d.createAt)onCreateBranch({from:d.port.ref,choice:d.port.choice,position:d.createAt});
    }
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(name,e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(name==='pointerup'&&drag.moved&&drag.port){
      drag.target=socketNear(e.clientX,e.clientY,drag.port);
      const hit=document.elementFromPoint(e.clientX,e.clientY);
      if(drag.port.canCreate&&!drag.target&&viewport.contains(hit)&&!hit.closest('[data-graph-node]')){
        const drop=world(point(e.clientX,e.clientY));
        drag.createAt={x:drop.x,y:drop.y-sockets.choice};
      }
    }
    finish(name==='pointerup');
  });
  viewport.addEventListener('click',e=>{
    if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;return;}
    const port=ports.get(e.target.closest('[data-graph-socket]'));
    if(disabled)return;
    if(!port){
      const node=e.target.closest('[data-graph-node]');
      if(node&&selectionMode()&&!e.target.closest('[data-graph-manage]')){toggleSelection(node);e.stopPropagation();}
      return;
    }
    if(port===armed)selectPort(null);
    else if(graphPortsMatch(armed,port))connect(armed,port);
    else selectPort(port);
  },true);
  function portMenu(e){
    const port=ports.get(e.target.closest('[data-graph-socket]'));
    if(port?.direction!=='output'||disabled)return;
    e.preventDefault();selectPort(null);onPortMenu(port.ref,port.choice);
  }
  viewport.addEventListener('contextmenu',portMenu);
  viewport.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(drag||armed)){e.stopPropagation();finish(false);selectPort(null);e.preventDefault();return;}
    if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){portMenu(e);return;}
    if(e.key==='Escape'){selected.clear();paintSelection();e.preventDefault();return;}
    if(e.target!==viewport)return;
    const step=e.shiftKey?100:40;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();e.stopPropagation();view.x+=e.key==='ArrowLeft'?step:e.key==='ArrowRight'?-step:0;view.y+=e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0;paint();saveCamera();
    }
    if(['+','=','-','0','Home'].includes(e.key)){
      e.preventDefault();e.stopPropagation();if(e.key==='Home')fit();else zoom(e.key==='0'?1:view.scale*(e.key==='-'?.8:1.25));
    }
  });
  paint();paintSelection();return {zoom,center,fit,paintSelection};
}
