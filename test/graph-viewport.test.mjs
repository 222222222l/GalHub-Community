import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStoryGraph,graphCamera,graphPortsMatch,storyGraphHTML,zoomGraphAt} from '../web/story-graph.mjs';

test('zoom keeps the same graph point under the pointer through repeated zoom and clamps',()=>{
  const point={x:413,y:167};let camera={x:-350,y:87,scale:.75};
  const world={x:(point.x-camera.x)/camera.scale,y:(point.y-camera.y)/camera.scale};
  for(const scale of [1.8,30,.01,.56,1]){
    camera=zoomGraphAt(camera,point,scale);
    assert.ok(Math.abs((point.x-camera.x)/camera.scale-world.x)<1e-8);
    assert.ok(Math.abs((point.y-camera.y)/camera.scale-world.y)<1e-8);
    assert.ok(camera.scale>=.15&&camera.scale<=3);
  }
});
test('invalid stored camera values recover without blocking navigation',()=>{
  assert.deepEqual(graphCamera(null),{x:0,y:0,scale:1});
  assert.deepEqual(graphCamera({x:Infinity,y:NaN,scale:0}),{x:0,y:0,scale:.15});
  assert.deepEqual(graphCamera({x:-800,y:300,scale:2}),{x:-800,y:300,scale:2});
});

test('sockets connect in either gesture direction and reject mismatched types, two outputs and self-links',()=>{
  const ref=turnId=>({sessionId:'route',turnId});
  const choice={direction:'output',type:'choice',ref:ref('from')};
  const input={direction:'input',type:'choice',ref:ref('to')};
  assert(graphPortsMatch(choice,input));
  assert(graphPortsMatch(input,choice));
  assert(!graphPortsMatch(choice,{...input,type:'next'}));
  assert(!graphPortsMatch(choice,{...input,direction:'output'}));
  assert(!graphPortsMatch(choice,{...input,ref:choice.ref}));
});

test('signed node positions and typed ports survive graph reconstruction',()=>{
  const frame={id:'fork',scene:{title:'取道山区',lines:[{text:'两条路'}],choices:[{id:'1',label:'沿溪流走'}]}};
  const project={sessions:[{id:'route',name:'山路',frames:[frame]}]};
  const positions={'route/fork':{x:-320,y:-640}};
  const graph=buildStoryGraph(project,positions);
  assert.deepEqual(graph.nodes.filter(n=>!n.root).map(n=>[n.x,n.y]),[[-320,-640]]);
  const html=storyGraphHTML(project,{sessionId:'route',index:0},positions);
  assert.match(html,/data-graph-socket="route\/fork\/choice-0"/);
  assert.match(html,/data-graph-socket="route\/fork\/in-choice"/);
  assert.match(html,/data-graph-socket="route\/fork\/in-next"/);
  assert.doesNotMatch(html,/data-graph-route/);
});
