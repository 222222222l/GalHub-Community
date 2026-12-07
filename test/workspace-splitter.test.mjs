import {uiText} from '../web/ui-text.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {splitRatio,createWorkspaceSplitter,createGraphSplitter,moveWorkspaceElements} from '../web/workspace-splitter.mjs';

test('temporary workbench grouping restores preview before its divider and toolbar inside tools across repeated switches',()=>{
 class Node{
  constructor(name){this.name=name;this.children=[];this.parentNode=null;}
  remove(){if(this.parentNode)this.parentNode.children.splice(this.parentNode.children.indexOf(this),1);this.parentNode=null;}
  append(...nodes){for(const node of nodes){node.remove();this.children.push(node);node.parentNode=this;}}
  insertBefore(node,before){assert.equal(before.parentNode,this);node.remove();this.children.splice(this.children.indexOf(before),0,node);node.parentNode=this;}
  replaceChild(node,old){this.insertBefore(node,old);old.remove();}
 }
 const move=runInNewContext('('+moveWorkspaceElements.toString()+')',{document:{createComment:()=>new Node('#comment')}}),main=new Node('main'),preview=new Node('preview'),divider=new Node('divider'),tools=new Node('tools'),before=new Node('before'),toolbar=new Node('toolbar'),after=new Node('after');
 main.append(preview,divider,tools);tools.append(before,toolbar,after);
 for(let i=0;i<20;i++){
  const top=new Node('workbench');main.insertBefore(top,preview);const restore=move(top,[toolbar,preview]);assert.deepEqual(top.children.map(n=>n.name),['toolbar','preview']);
  restore();restore();top.remove();assert.deepEqual(main.children.map(n=>n.name),['preview','divider','tools']);assert.deepEqual(tools.children.map(n=>n.name),['before','toolbar','after']);assert.equal(main.children[0],preview);assert.equal(tools.children[1],toolbar);assert.equal(top.children.length,0);
 }
 const top=new Node('workbench'),restore=move(top,[after,toolbar,before]);restore();assert.deepEqual(tools.children.map(n=>n.name),['before','toolbar','after']);
});

test('split constraints keep both editor panels usable',()=>{
  assert.equal(splitRatio(.7,1000),.7);assert.equal(splitRatio(0,1000),.24);assert.equal(splitRatio(1,1000),.72);
  for(const width of [300,520,900,1920]){const r=splitRatio(10,width);assert.ok(r>=.2&&r<=.8);assert.ok(splitRatio(-10,width)>=.2);}
  assert.equal(splitRatio(NaN,1200),.46);
});
test('preview separator uses independent variables, constraints and saved preference',()=>{
 const dom=playerDOM(),workspace=dom.append(dom.document.body,'main','main'),first=dom.append(workspace,'section','preview'),second=dom.append(workspace,'section','tools'),vars={},writes=[];
 workspace.style.setProperty=(k,v)=>vars[k]=v;first.after=node=>workspace.append(node);first.getBoundingClientRect=()=>({height:400});second.getBoundingClientRect=()=>({height:300});
 dom.document.body.classList.add=name=>dom.document.body.classList.toggle(name,true);dom.document.body.classList.remove=name=>dom.document.body.classList.toggle(name,false);
 const create=runInNewContext('const splitRatio='+splitRatio.toString()+';('+createGraphSplitter.toString()+')',{...dom.globals,uiText,ResizeObserver:class{observe(){}disconnect(){}}});
 const api=create({workspace,first,second,id:'preview-tools-divider',className:'preview-split-enabled',firstVar:'--preview-fr',secondVar:'--tools-fr',firstLabel:'游戏预览',secondLabel:'制作工具',defaultRatio:.55,minFirst:180,minSecond:120,read:()=>({ratio:.6}),write:v=>writes.push(v)});
 const d=dom.document.getElementById('preview-tools-divider');assert.equal(vars['--preview-fr'],'0.6fr');assert.equal(vars['--graph-fr'],undefined);assert.match(d.getAttribute('aria-label'),/游戏预览/);
 d.dispatch('keydown',{key:'ArrowUp',preventDefault(){},stopPropagation(){}});assert.ok(Math.abs(writes.at(-1).ratio-.58)<1e-8);
 d.dispatch('dblclick',{});assert.equal(writes.at(-1).ratio,.55);api.dispose();
});
test('separator drag, cancel, keyboard and reset preserve independent horizontal/vertical preferences',()=>{
  const dom=playerDOM(),workspace=dom.append(dom.document.body,'div','workspace'),first=dom.append(workspace,'section','text'),second=dom.append(workspace,'main','visual'),rail=dom.append(workspace,'nav','rail');rail.className='rail';
  const vars={},writes=[];let axis='horizontal';workspace.style.setProperty=(key,value)=>vars[key]=value;
  first.getBoundingClientRect=()=>({top:0,height:316});second.getBoundingClientRect=()=>({height:474});workspace.getBoundingClientRect=()=>({top:0,width:1066,height:800});rail.getBoundingClientRect=()=>({right:56,width:56});workspace.insertBefore=node=>workspace.append(node);
  dom.document.body.classList.add=name=>dom.document.body.classList.toggle(name,true);dom.document.body.classList.remove=name=>dom.document.body.classList.toggle(name,false);
  const create=runInNewContext('const splitRatio='+splitRatio.toString()+';('+createWorkspaceSplitter.toString()+')',{...dom.globals,uiText,getComputedStyle:()=>({getPropertyValue:()=>axis}),ResizeObserver:class{observe(){}disconnect(){}}});
  const api=create({workspace,first,second,read:()=>({horizontal:.6,vertical:.4}),write:value=>writes.push(value)}),divider=dom.document.getElementById('workspace-divider');
  let captured=false;divider.setPointerCapture=()=>captured=true;divider.hasPointerCapture=()=>captured;divider.releasePointerCapture=()=>captured=false;
  const fire=(type,extra={})=>divider.dispatch(type,{type,target:divider,button:0,pointerId:1,preventDefault(){},stopPropagation(){this.stopped=true;},...extra});
  assert.equal(divider.getAttribute('aria-valuenow'),'60');assert.equal(divider.getAttribute('aria-orientation'),'vertical');
  fire('pointerdown');fire('pointermove',{clientX:761});assert.equal(writes.length,0);fire('pointerup');assert.equal(writes[0].horizontal,.7);
  fire('pointerdown');fire('pointermove',{clientX:361});fire('pointercancel');assert.equal(divider.getAttribute('aria-valuenow'),'70');assert.equal(writes.length,1);
  fire('keydown',{key:'ArrowLeft'});assert.ok(Math.abs(writes.at(-1).horizontal-.68)<1e-8);
  axis='vertical';api.refresh();assert.equal(divider.getAttribute('aria-valuenow'),'40');assert.equal(divider.getAttribute('aria-orientation'),'horizontal');
  fire('keydown',{key:'ArrowDown'});assert.ok(Math.abs(writes.at(-1).vertical-.42)<1e-8);fire('dblclick');assert.equal(writes.at(-1).vertical,.5);
  axis='horizontal';api.refresh();assert.equal(divider.getAttribute('aria-valuenow'),'68');api.setEnabled(false);assert.equal(divider.hidden,true);api.dispose();
});

test('graph separator resizes script space, restores preference and rolls back canceled drags',async()=>{
  const {createGraphSplitter}=await import('../web/workspace-splitter.mjs');
  const dom=playerDOM(),workspace=dom.append(dom.document.body,'div','workspace'),first=dom.append(workspace,'section','graph'),second=dom.append(workspace,'div','document');
  const vars={},writes=[];workspace.style.setProperty=(k,v)=>vars[k]=v;first.after=node=>workspace.append(node);
  first.getBoundingClientRect=()=>({height:300});second.getBoundingClientRect=()=>({height:300});
  dom.document.body.classList.add=name=>dom.document.body.classList.toggle(name,true);dom.document.body.classList.remove=name=>dom.document.body.classList.toggle(name,false);
  const create=runInNewContext('const splitRatio='+splitRatio.toString()+';('+createGraphSplitter.toString()+')',{...dom.globals,uiText,ResizeObserver:class{observe(){}disconnect(){}}});
  const api=create({workspace,first,second,read:()=>({ratio:.5}),write:v=>writes.push(v)}),divider=dom.document.getElementById('graph-text-divider');
  let captured=false;divider.setPointerCapture=()=>captured=true;divider.hasPointerCapture=()=>captured;divider.releasePointerCapture=()=>captured=false;
  const fire=(type,extra={})=>divider.dispatch(type,{type,button:0,pointerId:1,clientY:300,preventDefault(){},stopPropagation(){},...extra});
  assert.equal(divider.getAttribute('aria-valuenow'),'50');
  fire('pointerdown');fire('pointermove',{clientY:360});assert.equal(writes.length,0);fire('pointerup');assert.equal(writes.at(-1).ratio,.6);
  fire('pointerdown');fire('pointermove',{clientY:180});fire('pointercancel');assert.equal(divider.getAttribute('aria-valuenow'),'60');assert.equal(writes.length,1);
  fire('keydown',{key:'ArrowUp'});assert.ok(Math.abs(writes.at(-1).ratio-.58)<1e-8);
  fire('keydown',{key:'Home'});assert.ok(Number(divider.getAttribute('aria-valuenow'))>=26);
  fire('dblclick');assert.equal(writes.at(-1).ratio,.48);first.hidden=true;api.refresh();assert.equal(divider.hidden,true);api.dispose();
});
