import test from 'node:test';
import assert from 'node:assert/strict';
import {mountUICanvasSelection} from '../web/ui-canvas-selection.mjs';
import {replacePanelHTML} from '../web/panel-state.mjs';
import {defaultGameUI,makeSpeakerElement} from '../web/ui-config.mjs';
import {mountGameUI} from '../web/game-ui-player.mjs';
import {validateGameUI} from '../server/game-ui.mjs';
import {playerDOM} from '../scripts/test-support/player-dom.mjs';
import {runInNewContext} from 'node:vm';

function canvas(){
  const config={screens:{ingame:{elements:[{id:'panel',x:0,y:0,width:100,height:100},{id:'a',x:10,y:10,width:10,height:10},{id:'b',x:40,y:30,width:15,height:10},{id:'hidden-tab',x:15,y:15,width:5,height:5}]}}},d={config,selected:'',multi:[]},commits=[],capture=new Set(),rendered=['panel','a','b'];
  const nodes=rendered.map(id=>({dataset:{uiElement:id},style:{},classList:{toggle(){}},closest:selector=>selector==='[data-ui-element]'?nodes.find(n=>n.dataset.uiElement===id):null}));
  const root={ownerDocument:{createElement:()=>({style:{},remove(){}})},append(){},focus(){},getBoundingClientRect:()=>({left:0,top:0,width:1000,height:500}),querySelectorAll:()=>nodes,setPointerCapture:id=>capture.add(id),hasPointerCapture:id=>capture.has(id),releasePointerCapture:id=>capture.delete(id)};
  const controls=mountUICanvasSelection(root,{draft:()=>d,elements:()=>d.config.screens.ingame.elements,render(){},inspect(){},commit:before=>commits.push(before)});
  const event=(id,x,y,options={})=>({button:0,pointerId:1,clientX:x,clientY:y,target:nodes.find(n=>n.dataset.uiElement===id)||{closest:()=>null},preventDefault(){},...options});
  const click=(id,options={})=>{root.onpointerdown(event(id,100,100,options));root.onpointerup(event(id,100,100,options));};
  return {d,root,event,click,commits,controls};
}

test('Ctrl / Meta clicks toggle multi-selection and keep the primary inside the selection',()=>{
  const c=canvas();c.click('a');c.click('b',{ctrlKey:true});assert.deepEqual(c.d.multi,['a','b']);assert.equal(c.d.selected,'b');
  c.click('b',{metaKey:true});assert.deepEqual(c.d.multi,['a']);assert.equal(c.d.selected,'a');
  c.click('a',{ctrlKey:true});assert.deepEqual(c.d.multi,[]);assert.equal(c.d.selected,'');assert.equal(c.commits.length,0);
});

test('reverse Ctrl marquee selects only enclosed rendered controls and never moves its starting panel',()=>{
  const c=canvas();c.root.onpointerdown(c.event('panel',600,230,{ctrlKey:true}));c.root.onpointermove(c.event('panel',50,20,{ctrlKey:true}));c.root.onpointerup(c.event('panel',50,20));
  assert.deepEqual(c.d.multi,['a','b']);assert.equal(c.d.config.screens.ingame.elements[0].x,0);assert.equal(c.commits.length,0);
});

test('blank marquee replaces selection; additive marquee keeps it; cancellation restores it',()=>{
  const c=canvas();c.click('b');c.root.onpointerdown(c.event(null,50,20));c.root.onpointermove(c.event(null,250,120));c.root.onpointerup(c.event(null,250,120));assert.deepEqual(c.d.multi,['a']);
  c.root.onpointerdown(c.event('panel',350,130,{ctrlKey:true}));c.root.onpointermove(c.event('panel',600,230,{ctrlKey:true}));c.root.onpointerup(c.event('panel',600,230));assert.deepEqual(c.d.multi,['a','b']);
  c.root.onpointerdown(c.event(null,0,0));c.root.onpointermove(c.event(null,20,20));assert.deepEqual(c.d.multi,[]);c.controls.cancel();assert.deepEqual(c.d.multi,['a','b']);assert.equal(c.commits.length,0);
});

test('group dragging clamps shared bounds, commits once, and cancellation restores geometry',()=>{
  const c=canvas();c.click('a');c.click('b',{ctrlKey:true});c.root.onpointerdown(c.event('a',100,100));c.root.onpointermove(c.event('a',1100,100));c.root.onpointerup(c.event('a',1100,100));
  const list=c.d.config.screens.ingame.elements;assert.equal(list[1].x,55);assert.equal(list[2].x,85);assert.equal(c.commits.length,1);assert.equal(c.commits[0].screens.ingame.elements[1].x,10);
  c.root.onpointerdown(c.event('a',100,100));c.root.onpointermove(c.event('a',0,0));c.root.onlostpointercapture(c.event('a',0,0));assert.equal(c.d.config.screens.ingame.elements[1].x,55);assert.equal(c.commits.length,1);
});

test('pointer jitter cannot move a component or create an undo record',()=>{
  const c=canvas();c.root.onpointerdown(c.event('a',100,100));c.root.onpointermove(c.event('a',102,101));c.root.onpointerup(c.event('a',102,101));assert.equal(c.d.config.screens.ingame.elements[1].x,10);assert.equal(c.commits.length,0);
});

test('panel replacement preserves open and closed sections, dynamic counts and separate pane state',()=>{
  const detail=(text,open=false)=>({tagName:'DETAILS',dataset:{},children:[{tagName:'SUMMARY',textContent:text}],open}),fixtures={first:[detail('主题'),detail('网格 · 2 项',true)],next:[detail('主题'),detail('网格 · 3 项')],other:[detail('主题',true)]};
  const root={scrollTop:72,nodes:[],querySelectorAll(){return this.nodes;},set innerHTML(key){this.nodes=fixtures[key].map(n=>({...n,parentElement:this}));}};
  replacePanelHTML(root,'first','ui');root.nodes[0].open=true;root.nodes[1].open=false;
  replacePanelHTML(root,'next','ui');assert.equal(root.nodes[0].open,true);assert.equal(root.nodes[1].open,false);assert.equal(root.scrollTop,72);
  replacePanelHTML(root,'other','stage');root.nodes[0].open=false;replacePanelHTML(root,'next','ui');assert.equal(root.nodes[0].open,true);
});

test('speaker nameplate validates, renders dynamic speaker independently and suppresses the nested duplicate',async()=>{
  const config=defaultGameUI();config.screens.ingame.elements=[{id:'dialogue',kind:'text',action:'dialogue',label:'对白',asset:null,visible:true,opacity:1,z:1,x:4,y:70,width:92,height:20}];
  const speaker=makeSpeakerElement(config,{x:6,y:62,width:14,height:6});config.screens.ingame.elements.push(speaker);speaker.typography={fontSize:24,color:'#ffffff'};
  const asset={filename:'a'.repeat(64)+'.png',mime:'image/png',url:'/assets/'+'a'.repeat(64)+'.png'};speaker.asset=asset;
  const valid=await validateGameUI({hasAsset:async()=>true},config,[{asset}]);assert.deepEqual(valid.screens.ingame.elements[1],speaker);
  const dom=playerDOM();const create=dom.document.createElement;dom.document.createElement=tag=>{const n=create(tag);n.classList.add=(...names)=>names.forEach(name=>n.classList.toggle(name,true));return n;};
  const mount=runInNewContext('('+mountGameUI.toString()+')',dom.globals);mount(dom.host,config,{screen:'ingame',dialogue:{speaker:'莉莉',text:'今天的对白'}});
  assert.equal(dom.host.querySelector('.ui-speaker-region').textContent,'莉莉');assert.equal(dom.host.querySelector('.dialogue-nameplate'),null);assert(dom.host.querySelector('.ui-speaker-region').querySelector('img'));
  mount(dom.host,config,{screen:'ingame',dialogue:{speaker:'',text:'旁白'}});assert.equal(dom.host.querySelector('.ui-speaker-region').hidden,true);
  speaker.visible=false;mount(dom.host,config,{screen:'ingame',dialogue:{speaker:'莉莉',text:'对白'}});assert.equal(dom.host.querySelector('.ui-speaker-region'),null);assert.equal(dom.host.querySelector('.dialogue-nameplate'),null);
  const duplicate=structuredClone(config);duplicate.screens.ingame.elements.push({...speaker,id:'second'});await assert.rejects(validateGameUI({hasAsset:async()=>true},duplicate,[{asset}]),/只能关联一个角色名字框/);
});
