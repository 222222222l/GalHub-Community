import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {Store} from '../server/store.mjs';
import {appendEvent,prepareImmersiveTurn,updateStoryGraph,validateImmersiveCandidate,viewProject} from '../server/engine.mjs';
import {playbackStory} from '../server/playback.mjs';
import {buildStoryGraph,storyGraphHTML} from '../web/story-graph.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';

const quest='驱赶在农场跳踢踏舞的吵闹史莱姆（F级·偏战斗）';
const mission='揭下“踢踏舞史莱姆”委托单，去农场活动筋骨';
const ask='询问两位同伴擅长什么';
const choice=(label,i)=>({label,id:String(i+1)});
const scene=(title,labels=[])=>({title,location:'公会',lines:[{speaker:'narrator',text:title}],
  choices:labels.map(choice),ending:null,stateDelta:{},continuation:!labels.length,media:{}});
const ref=(sessionId,turnId)=>({sessionId,turnId});
function route(id,frames,parentId,forkTurnId){
  const s={id,name:id,...(parentId?{parentId,forkTurnId,forkAt:0}:{}),events:[]};
  appendEvent(s,'branch.snapshot',{frames,state:{}});
  return s;
}
function fixture(){
  const first={id:'first',action:'开场',assets:{},stateAfter:{},scene:scene('公告栏',[quest,ask,'留在公会大厅'])};
  const second={id:'second',action:ask,assets:{},stateAfter:{},scene:scene('队友回答',[mission,'接下其他委托'])};
  const farm={id:'farm',action:'1',assets:{},stateAfter:{},scene:scene('农场')};
  const end={id:'end',action:'下一步',assets:{},stateAfter:{},scene:scene('农场深处')};
  const at=new Date().toISOString();
  return {id:'game',title:'委托',premise:'在公会接受委托',style:'幻想',schemaVersion:1,revision:0,characters:[],
    sessions:[route('main',[first,second,farm,end]),route('other',[{...end,id:'bonus'}])],createdAt:at,updatedAt:at};
}

test('equivalent nearby quests converge, but changed state needs author confirmation',()=>{
  const p=fixture(),input={sessionId:'main',fromTurnId:'first',mode:'play',choiceId:'1',text:quest,seed:1};
  assert.deepEqual(prepareImmersiveTurn(p,input).replay,ref('main','farm'));
  const graph=buildStoryGraph(viewProject(p));
  assert.deepEqual(graph.ports.slice(0,3).map(port=>port.kind),['equivalent','recorded','pending']);
  assert(graph.nodes.find(n=>n.id==='main/first').start);
  assert(graph.edges.some(edge=>edge.from==='main/first/choice-0'&&edge.to==='main/farm'));
  const fork=structuredClone(p.sessions[0].events[0].data.frames);
  fork[1].stateAfter={coins:1};
  appendEvent(p.sessions[0],'branch.snapshot',{frames:fork,state:{}});
  assert.equal(prepareImmersiveTurn(p,input).replay,undefined);
});

test('manual links, disconnected slots and node appearance are durable and shared by immersive and HTML playback',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'story-routing-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=new Store(dir);await store.init();
  const p=fixture();await store.put('projects',p);
  let current=viewProject(p);
  async function save(input){
    current=await updateStoryGraph(store,p.id,{revision:current.revision,from:ref('main','first'),...input});
  }
  const input={sessionId:'main',fromTurnId:'first',mode:'play',choiceId:'1',text:quest,seed:1};
  await save({operation:'connect',choiceId:'1',choiceLabel:quest,to:ref('other','bonus')});
  await save({operation:'connect',choiceId:null,to:ref('main','end')});
  await save({operation:'style',color:'#334455',note:'保留这个 <镜头>'});
  let raw=await store.get('projects',p.id);
  assert.deepEqual(prepareImmersiveTurn(raw,input).replay,ref('other','bonus'));
  assert.equal(prepareImmersiveTurn(raw,{...input,mode:'meta',text:'重新生成选项 1'}).replay,undefined);
  let story=playbackStory(raw,'main');
  assert.deepEqual(story.branches.main[0][0].target,{sessionId:'other',index:0,line:0});
  assert.deepEqual(story.continuations.main[0].target,{sessionId:'main',index:3,line:0});
  assert.match(storyGraphHTML(current,{sessionId:'main',index:0}),/保留这个 &lt;镜头&gt;/);
  const packed=await exportProjectPackage(store,raw),loaded=await inspectProjectPackage(store,packed);
  assert.deepEqual(loaded.project.storyLinks,raw.storyLinks);
  assert.deepEqual(loaded.project.storyNodeStyles,raw.storyNodeStyles);
  await save({operation:'unlink',choiceId:'1',choiceLabel:quest});
  raw=await store.get('projects',p.id);
  assert.throws(()=>prepareImmersiveTurn(raw,input),/已手工断开/);
  assert.equal(playbackStory(raw,'main').branches.main[0][0].target,null);
  await save({operation:'reset',choiceId:'1',choiceLabel:quest});
  assert.deepEqual(prepareImmersiveTurn(await store.get('projects',p.id),input).replay,ref('main','farm'));
  await assert.rejects(save({operation:'connect',choiceId:null,to:ref('main','first')}),/当前镜头自身/);
  await assert.rejects(save({operation:'connect',choiceId:'1',choiceLabel:'旧标签',to:ref('other','bonus')}),/选项已变化/);
});

test('new scenes inherit their source look and reject stale expression bases',()=>{
  const p=fixture(),asset=(filename,portraitPurpose)=>({filename,portraitPurpose});
  const actor={id:'guide',name:'向导',portrait:asset('current.png'),portraitVariants:[
    {id:'hood',asset:asset('hood.png','full-variant'),stageAsset:asset('hood-waist.png')},
    {id:'alternate',asset:asset('alternate.png')},
    {id:'smile',asset:asset('smile.png'),patch:{base:asset('current.png')}},
    {id:'old_smile',asset:asset('old_smile.png'),patch:{base:asset('old.png')}}
  ]};
  p.characters=[actor];
  const bridge=p.sessions[0].events[0].data.frames[1];
  const raw={scene:{...scene('下一幕'),cast:[{characterId:'guide',variantId:'smile'}]}};
  const input={sessionId:'main',fromTurnId:'second',mode:'play',text:'新的行动',seed:1};
  for(const variantId of ['hood','alternate']){
    bridge.scene.cast=[{characterId:'guide',variantId}];
    const prepared=prepareImmersiveTurn(p,input);
    assert.equal(prepared.prompt.currentCast[0].variantId,variantId);
    assert.equal(validateImmersiveCandidate(raw,prepared,'play').scene.cast[0].variantId,variantId);
  }
  bridge.scene.cast=[{characterId:'guide',variantId:''}];
  raw.scene.cast[0].variantId='old_smile';
  assert.equal(validateImmersiveCandidate(raw,prepareImmersiveTurn(p,input),'play').scene.cast[0].variantId,'');
});
