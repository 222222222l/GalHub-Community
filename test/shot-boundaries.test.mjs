import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createProject,addManualTurn,appendEvent,restructureShots,forkSession,manageStory,editTurn,EXAMPLE,projectState} from '../server/engine.mjs';
import {playbackStory} from '../server/playback.mjs';
import {resolveStage} from '../web/staging.mjs';
import {exportHtml} from '../server/export.mjs';
import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import {hash} from '../server/util.mjs';
import {buildStoryGraph,storyGraphHTML,graphPath} from '../web/story-graph.mjs';
const scene=(n,count=3)=>({title:'镜头'+n,location:'场景'+n,lines:Array.from({length:count},(_,i)=>({speaker:'mio',text:n+'-'+i})),choices:['继续','离开'],ending:null,stateDelta:{chapter:n},media:{}});
async function setup(t){const dir=await mkdtemp(join(tmpdir(),'gal-boundary-')),store=new Store(dir);await store.init();t.after(()=>rm(dir,{recursive:true,force:true}));let p=await createProject(store,EXAMPLE);const sid=p.sessions[0].id;for(let i=1;i<=3;i++)p=await addManualTurn(store,p.id,{sessionId:sid,revision:p.revision,scene:scene(i)});return {store,dir,p,sid};}
const change=async(store,p,sid,operation,turnId,lineIndex)=>(await restructureShots(store,p.id,{revision:p.revision,sessionId:sid,operation,turnId,lineIndex})).project;
test('split and merge migrate voices, languages, audio ranges and preserve ordered text/state with restore and branch isolation',async t=>{
 let {store,dir,p,sid}=await setup(t);const ids=p.sessions[0].frames.map(f=>f.id),bytes=Buffer.from('fixture'),asset={filename:hash(bytes)+'.wav',url:'/assets/'+hash(bytes)+'.wav',mime:'audio/wav'};await writeFile(join(dir,'assets',asset.filename),bytes);
 let raw=await store.get('projects',p.id),s=raw.sessions[0],line=p.sessions[0].frames[0].scene.lines[2];
 appendEvent(s,'voice.attached',{turnId:ids[0],lineIndex:2,voice:{asset,text:line.text,caption:'',lineText:line.text,speaker:line.speaker,volume:.3}});
 appendEvent(s,'dialogue.text.saved',{turnId:ids[0],lineIndex:2,draft:{lineText:line.text,speaker:line.speaker,variants:{en:'hello'},selected:false,sourceLanguage:'en',captionLanguage:'en',captionSource:'',captionJa:''}});
 appendEvent(s,'audio.region.saved',{turnId:ids[0],region:{id:'region',name:'音乐',kind:'bgm',asset,volume:.4,loop:true,order:1,targets:p.sessions[0].frames.slice(0,2).flatMap(f=>f.scene.lines.map((l,lineIndex)=>({turnId:f.id,lineIndex,lineText:l.text,speaker:l.speaker})))}});
 await store.put('projects',raw);p=await forkSession(store,p.id,{sessionId:sid,revision:p.revision,index:1,name:'独立分支'});const childBefore=structuredClone(p.sessions[1].frames);
 p=await change(store,p,sid,'split',ids[0],0);let fs=p.sessions[0].frames;assert.deepEqual(fs.map(f=>f.scene.lines.length),[1,2,3,3]);assert.deepEqual(fs[0].scene.choices,[]);assert.equal(fs[1].voices[1].volume,.3);assert.equal(fs[1].texts[1].variants.en,'hello');assert.equal(fs[0].audioRegions[0].targets[2].turnId,fs[1].id);assert.deepEqual(fs[0].stateAfter,{});assert.equal(fs[1].stateAfter.chapter,1);assert.deepEqual(p.sessions[1].frames,childBefore);
 p=await change(store,p,sid,'merge',ids[0],0);fs=p.sessions[0].frames;assert.equal(fs[0].voices[2].volume,.3);assert.equal(fs[0].scene.lines.length,3);assert.equal(fs[0].stateAfter.chapter,1);
 p=await change(store,p,sid,'merge',ids[0],2);fs=p.sessions[0].frames;assert.equal(fs[0].scene.lines.length,6);assert.equal(fs[0].storyCues[2].stateDelta.chapter,1);assert.equal(fs[0].stateAfter.chapter,2);assert.equal(fs[0].shotCues[3].location,'场景2');assert.equal(fs[0].audioRegions[0].targets[5].lineIndex,5);
 const pack=await exportProjectPackage(store,await store.get('projects',p.id));const imported=await inspectProjectPackage(store,pack);assert.equal(projectState(imported.project.sessions[0]).frames[0].scene.lines.length,6);
 const checkpoint=p.sessions[0].checkpoints.at(-1).id;p=await manageStory(store,p.id,{revision:p.revision,sessionId:sid,operation:'restore',checkpointId:checkpoint});assert.equal(p.sessions[0].frames.length,3);assert.equal(p.sessions[0].frames[0].voices[2].volume,.3);
});
test('merged presentation, decision paths and offline exports survive parent regrouping',async t=>{
 let {store,p,sid}=await setup(t);const first=p.sessions[0].frames[0].id,second=p.sessions[0].frames[1].id;
 let raw=await store.get('projects',p.id);raw.sessions[0].events.find(e=>e.type==='turn.committed'&&e.data.id===second).data.action='继续';await store.put('projects',raw);
 p=await forkSession(store,p.id,{revision:p.revision,sessionId:sid,index:0,name:'分支'});const child=p.sessions[1].id;
 p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:child,scene:scene(9)});raw=await store.get('projects',p.id);raw.sessions[1].events.at(-1).data.action='离开';await store.put('projects',raw);
 p=await change(store,p,sid,'merge',first,2);const fs=p.sessions[0].frames;
 assert.equal(resolveStage(fs,0,0,undefined,p.characters).sceneLocation,'场景1');assert.equal(resolveStage(fs,0,3,undefined,p.characters).sceneLocation,'场景2');
 let story=playbackStory(await store.get('projects',p.id),sid);assert.equal(story.branches[sid][0][1].target.sessionId,child);assert.equal(story.frames[0].scene.lines.length,3);assert.equal(story.frames[1].scene.location,'场景2');assert.deepEqual(story.frames[1].authorShot,{id:first,index:0,count:2,offset:3,length:6});
 p=await change(store,p,sid,'split',first,0);story=playbackStory(await store.get('projects',p.id),sid);assert.equal(story.branches[sid][1][1].target.sessionId,child);
 const html=await exportHtml(store,await store.get('projects',p.id),sid);const data=JSON.parse(html.match(/id="story-data">(.*?)<\/script>/s)[1]);assert.equal(data.sessions.length,2);assert.equal(data.frames.flatMap(f=>f.scene.lines).length,9);
});
test('shared history appears once, divergent history before branch marker, layout is bounded and stable',()=>{
 const f=id=>({id,scene:scene(id),assets:{}}),a=f('a'),b=f('b');const p={sessions:[{id:'root',name:'原线',frames:[a,b]},{id:'child',parentId:'root',forkAt:1,forkTurnId:'b',name:'支线',frames:structuredClone([a,b])}]};
 let g=buildStoryGraph(p);assert.equal(g.nodes.filter(n=>!n.root).length,2);assert.equal(g.nodes.find(n=>n.id==='root/b').members.length,2);assert.ok(!g.edges.some(e=>e.from==='child/'&&e.to==='child/a'));
 const positions={'root/a':{x:620,y:310}};g=buildStoryGraph(p,positions);assert.equal(g.nodes.find(n=>n.id==='root/a').x,620);assert.match(storyGraphHTML(p,{sessionId:'child',index:0},positions),/data-graph-seek="child\/a"/);
 p.sessions[1].frames[0].scene.title='修改历史';g=buildStoryGraph(p);assert.ok(g.nodes.find(n=>n.id==='child/a').x<g.nodes.find(n=>n.id==='child/').x);assert.match(graphPath({x:10,y:20},{x:40,y:400}),/450/);
});
test('author boundaries support more than sixteen paragraphs and reject stale/invalid operations atomically',async t=>{
 let {store,p,sid}=await setup(t);p=await addManualTurn(store,p.id,{revision:p.revision,sessionId:sid,scene:scene(4,40)});let id=p.sessions[0].frames.at(-1).id;
 p=await change(store,p,sid,'split',id,19);assert.equal(p.sessions[0].frames.at(-2).scene.lines.length,20);p=await editTurn(store,p.id,{revision:p.revision,sessionId:sid,turnId:id,patch:{title:'作者边界'}});assert.equal(p.sessions[0].frames.at(-2).scene.title,'作者边界');
 const edited=[...p.sessions[0].frames.at(-2).scene.lines,{speaker:'narrator',text:'作者新增段落'}];p=await editTurn(store,p.id,{revision:p.revision,sessionId:sid,turnId:id,patch:{lines:edited}});assert.equal(p.sessions[0].frames.at(-2).origins.length,21);
 const before=await store.get('projects',p.id);for(const value of [{revision:0,lineIndex:1,operation:'split'},{revision:p.revision,lineIndex:999,operation:'split'},{revision:p.revision,lineIndex:0,operation:'merge'}])await assert.rejects(restructureShots(store,p.id,{sessionId:sid,turnId:id,...value}));assert.deepEqual(await store.get('projects',p.id),before);
});
