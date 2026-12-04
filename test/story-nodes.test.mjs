import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {validateScene,createProject,addManualTurn,editTurn,forkSession,projectState,EXAMPLE} from '../server/engine.mjs';
import {resolveStage} from '../web/staging.mjs';
import {buildStoryGraph,storyGraphHTML} from '../web/story-graph.mjs';
import {exportHtml} from '../server/export.mjs';
const asset=n=>({filename:n.repeat(64)+'.png',url:'/assets/'+n.repeat(64)+'.png',mime:'image/png'});
const characters=[{id:'a',name:'甲',portrait:asset('a'),portraitVariants:[{id:'smile',label:'微笑',asset:asset('c')}]},{id:'b',name:'乙',portrait:asset('b')},{id:'c',name:'未绘制'}];
const scene=(speakers=['a'])=>({title:'镜头',location:'站台',lines:speakers.map(speaker=>({speaker,text:'对白'})),choices:['走','留'],stateDelta:{},media:{}});
const frame=(id,s=scene())=>({id,scene:s,assets:{}});
test('shot cast changes after a manually composed shot; empty shots and missing portraits are explicit',()=>{
 const first=frame('one'),second=frame('two',scene(['b']));
 first.composition={actors:[{id:'custom-a',characterId:'a',asset:asset('a'),x:12,y:3,scale:1.2}],background:asset('d')};
 const frames=[first,second,frame('empty',scene(['narrator'])),frame('missing',scene(['c']))];
 assert.deepEqual(resolveStage(frames,1,0,null,characters).actors.map(a=>a.characterId),['b']);
 assert.equal(resolveStage(frames,1,0,null,characters).background.filename,asset('d').filename);
 assert.equal(resolveStage(frames,2,0,null,characters).actors.length,0);
 assert.deepEqual(resolveStage(frames,3,0,null,characters).missingCharacters,[{characterId:'c',name:'未绘制'}]);
 second.composition={actors:[]};assert.equal(resolveStage(frames,1,0,null,characters).actors.length,0);
});
test('explicit cast handles silent actors, offscreen voices, variants and stable positions without mutating frames',()=>{
 const s=validateScene({...scene(['a']),cast:[{characterId:'b',position:'left'},{characterId:'a',variantId:'smile',position:'right'}]},characters);
 const frames=[frame('one',s),frame('two',scene(['b','a']))],before=structuredClone(frames);
 const stage=resolveStage(frames,0,0,null,characters);
 assert.deepEqual(stage.actors.map(a=>[a.characterId,a.x]),[['b',25],['a',75]]);
 assert.equal(stage.actors[1].asset.filename,asset('c').filename);
 // Explicit cast supersedes legacy single-portrait attachments, including empty shots.
 assert.equal(resolveStage([{...frames[0],assets:{portrait:asset('d')}}],0,0,null,characters).actors.length,2);
 assert.equal(resolveStage([{...frames[0],scene:{...s,cast:[]},assets:{portrait:asset('d')}}],0,0,null,characters).actors.length,0);
 assert.deepEqual(resolveStage(frames,1,0,null,characters).actors.map(a=>a.x),[25,75]);
 assert.deepEqual(frames,before);
 assert.equal(resolveStage([frame('empty',{...s,cast:[]})],0,0,null,characters).actors.length,0);
 for(const cast of [[{characterId:'narrator'}],[{characterId:'a'},{characterId:'a'}],[{characterId:'a',variantId:'absent'}],[{characterId:'a',position:'far'}]])assert.throws(()=>validateScene({...scene(),cast},characters));
});
test('graph connects session-local sequential nodes and stable fork anchors, including empty branches',()=>{
 const p={sessions:[{id:'root',name:'原线',frames:[frame('a'),frame('b')]},{id:'child',name:'分支',parentId:'root',forkAt:1,forkTurnId:'b',frames:[frame('a'),frame('b')]},{id:'empty',name:'空线',parentId:'root',forkAt:-1,forkTurnId:null,frames:[]}]};
 let g=buildStoryGraph(p);assert.equal(new Set(g.nodes.map(n=>n.id)).size,g.nodes.length);
 assert.ok(g.edges.some(e=>e.from==='root/b'&&e.to==='child/'&&e.type==='fork'));
 assert.ok(g.edges.some(e=>e.from==='root/'&&e.to==='empty/'));
 assert.equal(g.nodes.filter(n=>n.turnId==='a').length,1);assert.equal(g.aliases['child/a'],'root/a');
 p.sessions[0].frames.shift();g=buildStoryGraph(p);assert.ok(g.edges.some(e=>e.from==='child/b'&&e.to==='child/'));assert.ok(g.nodes.find(n=>n.id==='child/b').x<g.nodes.find(n=>n.id==='child/').x);
 p.sessions[0].frames=[];assert.ok(!buildStoryGraph(p).edges.some(e=>e.from==='root/b'));assert.ok(buildStoryGraph(p).nodes.some(n=>n.id==='child/a'));
 p.sessions[1].name='<script>';assert.ok(storyGraphHTML(p,{sessionId:'child',index:0}).includes('&lt;script&gt;'));
});
test('cast edits persist, fork snapshots stay independent, and standalone export runs the same resolver offline',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gal-cast-')),store=new Store(dir);await store.init();
 try{
  let p=await createProject(store,{...EXAMPLE,characters:characters.map(c=>({...c,description:'',appearance:''}))}),sid=p.sessions[0].id;
  await store.transaction(p.id,p.revision,p=>{p.characters=structuredClone(characters);});p=await store.get('projects',p.id);
  p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:{...scene(),cast:[{characterId:'a',variantId:'smile',position:'left'}]}});const tid=p.sessions[0].frames[0].id;
  p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:0,name:'分支'});assert.equal(p.sessions[1].forkTurnId,tid);
  p=await editTurn(store,p.id,{revision:p.revision,sessionId:sid,turnId:tid,patch:{cast:[]}});
  assert.deepEqual(p.sessions[0].frames[0].scene.cast,[]);assert.equal(p.sessions[1].frames[0].scene.cast[0].variantId,'smile');
  const persisted=await store.get('projects',p.id);assert.deepEqual(projectState(persisted.sessions[0]).frames[0].scene.cast,[]);
  for(const key of ['a','b','c'])await writeFile(join(dir,'assets',asset(key).filename),'fixture');const html=await exportHtml(store,persisted,p.sessions[1].id);
  const data=JSON.parse(html.match(/id="story-data">(.*?)<\/script>/s)[1]);assert.ok(data.assets[asset('c').filename].startsWith('data:'));
  const standalone=Function('return ('+resolveStage.toString()+')')();assert.equal(standalone(data.frames,0,0,null,data.characters).actors[0].x,25);
  p=await editTurn(store,p.id,{revision:p.revision,sessionId:sid,turnId:tid,patch:{cast:null}});assert.equal(resolveStage(p.sessions[0].frames,0,0,null,characters).actors[0].characterId,'a');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('node graph resources and capabilities are served by the authenticated editor',async()=>{
 const {createApp,fetch}=await import('./helpers/auth.mjs');
 const dir=await mkdtemp(join(tmpdir(),'gal-graph-http-')),app=await createApp({dataDir:dir,seedExample:false});
 try{
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+app.server.address().port;
  const boot=await(await fetch(base+'/api/bootstrap')).json();assert.equal(boot.capabilities.storyNodes,true);assert.equal(boot.capabilities.automaticCast,true);
  for(const path of ['/story-graph.mjs','/story-graph.css']){const response=await fetch(base+path);assert.equal(response.status,200);assert.ok((await response.text()).length>100);}
 }finally{app.queue.stop();await new Promise(resolve=>app.server.close(resolve));await rm(dir,{recursive:true,force:true});}
});

test('model-produced cast is committed before replay and no provider call is needed to replay it',async()=>{
 const {createServer}=await import('node:http'),{advance}=await import('../server/engine.mjs');let calls=0,prompt='';
 const provider=createServer(async(req,res)=>{calls++;for await(const chunk of req)prompt+=chunk;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({...scene(),cast:[{characterId:'b',position:'center'}]})}}]}));});
 const dir=await mkdtemp(join(tmpdir(),'gal-cast-provider-')),store=new Store(dir);await store.init();
 try{
  await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
  let p=await createProject(store,{...EXAMPLE,characters:characters.map(c=>({...c,description:'',appearance:''}))}),sid=p.sessions[0].id;
  p=await advance(store,{provider:'openai-chat',model:'fixture',baseUrl:'http://127.0.0.1:'+provider.address().port},p.id,{sessionId:sid,revision:p.revision,action:'开始'});
  assert.match(JSON.parse(prompt).messages[0].content,/cast/);assert.equal(calls,1);
  const saved=await store.get('projects',p.id),frames=projectState(saved.sessions[0]).frames;
  assert.equal(frames[0].scene.cast[0].characterId,'b');assert.deepEqual(resolveStage(frames,0,0,null,characters).actors.map(a=>a.characterId),['b']);assert.equal(calls,1);
 }finally{await new Promise(resolve=>provider.close(resolve));await rm(dir,{recursive:true,force:true});}
});
