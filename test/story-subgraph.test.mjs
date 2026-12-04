import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStoryGraph,storyGraphHTML,unpackTargets} from '../web/story-graph.mjs';
const frame=id=>({id,scene:{title:id,location:'车站',lines:[{speaker:'a',text:id}]},assets:{},composition:{actors:[]},voices:{}});
function fixture(){const frames=['a','b','c','d'].map(frame);return {sessions:[{id:'main',name:'共同篇',frames},{id:'left',name:'左线',parentId:'main',forkTurnId:'d',forkAt:3,frames:[...structuredClone(frames),frame('e')]},{id:'right',name:'右线',parentId:'main',forkTurnId:'d',forkAt:3,frames:[...structuredClone(frames),frame('f')]}]};}
test('shared narrative is drawn once despite per-worldline voice and stage differences, retaining correct targets',()=>{
 const p=fixture();p.sessions[1].frames[0].voices={0:{filename:'left.wav'}};p.sessions[2].frames[0].composition={actors:[{id:'other'}]};p.sessions[2].frames[1].audioRegions=[{id:'rain'}];const before=structuredClone(p),g=buildStoryGraph(p);
 assert.equal(g.nodes.filter(n=>!n.root).length,6);assert.equal(g.nodes.find(n=>n.id==='main/a').members.length,3);assert.equal(g.aliases['right/d'],'main/d');
 assert(g.edges.some(e=>e.from==='main/d'&&e.to==='left/'));assert(g.edges.some(e=>e.from==='main/d'&&e.to==='right/'));
 assert.match(storyGraphHTML(p,{sessionId:'right',index:0}),/data-graph-seek="right\/a"/);assert.deepEqual(p,before);
 p.sessions[1].frames[0].scene.lines[0].text='不同剧情';assert.notEqual(buildStoryGraph(p).aliases['left/a'],'main/a');
});
test('groups on shared child history open the owning worldline subgraph with original indices and no mutation',()=>{
 const p=fixture();p.sessions[1].shotGroups=[{id:'g',name:'来客',turnIds:['b','c']}];const before=structuredClone(p),scope={sessionId:'left',groupId:'g'},g=buildStoryGraph(p,{}, {currentSessionId:'left'}),group=g.nodes.find(n=>n.groupId==='g');
 assert.equal(group.sessionId,'left');assert.equal(g.aliases['right/b'],group.id);assert.equal(group.members.length,6);
 const sub=buildStoryGraph(p,{}, {group:scope});assert.deepEqual(sub.nodes.map(n=>[n.id,n.index]),[['left/b',1],['left/c',2]]);assert.deepEqual(sub.edges,[{from:'left/b',to:'left/c',type:'sequence'}]);assert(!sub.nodes.some(n=>n.root||n.groupId));
 assert.match(storyGraphHTML(p,{sessionId:'right',index:1},{},{group:scope}),/data-graph-targets="\[{&quot;sessionId&quot;:&quot;left&quot;/);assert.deepEqual(p,before);
 assert.equal(buildStoryGraph(p,{}, {group:{sessionId:'left',groupId:'deleted'}}).nodes.length,g.nodes.length);
});
test('unpack uses explicit selection first, then open group or focused group without requiring marquee mode',()=>{
 const p=fixture();p.sessions[0].shotGroups=[{id:'g',turnIds:['a','b']}];const targets=['a','b'].map(turnId=>({sessionId:'main',turnId}));
 assert.deepEqual(unpackTargets(p,[],{sessionId:'main',index:1}),targets);
 assert.deepEqual(unpackTargets(p,[],{sessionId:'right',index:4},{sessionId:'main',groupId:'g'}),targets);
 const selected=[{sessionId:'right',turnId:'f'}];assert.deepEqual(unpackTargets(p,selected,{sessionId:'main',index:0}),selected);
 assert.deepEqual(unpackTargets(p,[],{sessionId:'right',index:0}),[]);
});
