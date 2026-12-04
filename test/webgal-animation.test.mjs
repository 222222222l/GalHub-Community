import test from 'node:test';
import assert from 'node:assert/strict';
import {readAnimation,writeAnimation,animationIssues,patchAnimationCommand,moveAnimationFrame,timelineTime} from '../web/webgal-animation.mjs';
import {parseWebgalFile,inspectWebgal} from '../server/webgal-script.mjs';
import {mountAnimationEditor} from '../web/webgal-animation-editor.mjs';

test('timeline edits preserve v1 duration encoding, unknown frame properties and v2 envelope',()=>{
 const original=[{duration:0,alpha:0,tag:'keep'},{duration:900,alpha:1,position:{x:10,z:7},ease:'linear'}];
 const model=readAnimation(original);assert.deepEqual(model.frames.map(f=>f.time),[0,900]);model.frames[1].time=1500;
 const result=writeAnimation(model);assert.equal(result[1].duration,1500);assert.equal(result[1].position.z,7);assert.equal(result[0].tag,'keep');assert.equal(original[1].duration,900);
 const v2={version:2,relative:false,inherit:true,relativeCalc:{scale:'multiply'},future:{x:1},keyframes:[{time:1000,alpha:1},{time:0,alpha:0}]};
 const next=writeAnimation(readAnimation(v2));assert.equal(next.version,2);assert.deepEqual(next.future,{x:1});assert.deepEqual(next.keyframes.map(f=>f.time),[0,1000]);assert.deepEqual(next.relativeCalc,v2.relativeCalc);
});
test('timeline refuses malformed or unbounded frames instead of silently normalizing them',()=>{
 for(const value of [{},[],{version:3,keyframes:[{time:0}]},[{duration:-1}],[{duration:1,alpha:2}],[{duration:1,position:{x:'5'}}],{version:2,relative:'yes',keyframes:[{time:0}]}])assert.ok(animationIssues(value).some(d=>d.severity==='error'),JSON.stringify(value));
 assert.equal(animationIssues([{duration:0,alpha:0},{duration:2000,alpha:1,ease:'linear'}]).length,0);
 assert.ok(animationIssues([{duration:0,ease:'futureEase'}]).some(d=>d.severity==='warning'));
 const relative={version:2,relative:true,relativeCalc:{alpha:'add'},keyframes:[{time:0,alpha:0},{time:1000,alpha:-0.5}]};
 assert.deepEqual(writeAnimation(readAnimation(relative)),relative);
 assert.equal(animationIssues([{duration:1000,alpha:-0.5}],{relative:true}).length,0);
 assert.ok(animationIssues(relative,{relative:false}).some(d=>d.severity==='error'));
 const inline=inspectWebgal({version:1,entry:'game/scene/start.txt',speakers:[],resources:[],files:[{path:'game/scene/start.txt',text:'setTempAnimation:'+JSON.stringify(relative)+' -relative=true;\nend;\n'}]});
 assert.equal(inline.valid,true);
});
test('applying animation preserves command parameters, comment, CRLF and stable command ID',()=>{
 const raw='  setTempAnimation:[{"duration":0,"alpha":0},{"duration":800,"alpha":1}] -target=bg-main -future=keep; 注释\r\n';
 const c=parseWebgalFile({path:'game/scene/start.txt',text:raw,commandIds:['stable']})[0];
 const result=patchAnimationCommand(c,[{duration:0,alpha:0},{duration:1200,alpha:1}]);
 assert.ok(result.startsWith('  setTempAnimation:'));assert.ok(result.endsWith(' -target=bg-main -future=keep; 注释\r\n'));assert.equal(parseWebgalFile({path:c.path,text:result})[0].content,'[{"duration":0,"alpha":0},{"duration":1200,"alpha":1}]');
});
test('backend diagnoses invalid inline and file animation frames at their source',()=>{
 const report=inspectWebgal({version:1,entry:'game/scene/start.txt',speakers:[],resources:[],files:[{path:'game/scene/start.txt',text:'setTempAnimation:[{"duration":-100,"alpha":1}];\nend;\n'},{path:'game/animation/bad.json',text:'{"keyframes":[]}'}]});
 assert.equal(report.valid,false);assert.ok(report.diagnostics.some(d=>d.code==='animation-frames'&&d.line===1&&d.path.endsWith('start.txt')));assert.ok(report.diagnostics.some(d=>d.code==='animation-frames'&&d.path.endsWith('bad.json')));
});

test('moving a frame across others preserves its properties and nonnegative v1 intervals',()=>{
 const model=readAnimation([{duration:0,alpha:0},{duration:500,alpha:0.4,tag:'moving'},{duration:500,alpha:1}]);
 const moved=moveAnimationFrame(model,1,1500);
 assert.equal(moved.index,2);assert.deepEqual(writeAnimation(moved.model),[{alpha:0,duration:0},{alpha:1,duration:1000},{alpha:0.4,tag:'moving',duration:500}]);
 assert.equal(model.frames[1].time,500);
 const tied=moveAnimationFrame(model,1,1000);assert.equal(tied.index,1);assert.equal(writeAnimation(tied.model)[2].duration,0);
 assert.throws(()=>moveAnimationFrame(model,0,NaN));assert.throws(()=>moveAnimationFrame(model,8,100));
 assert.equal(moveAnimationFrame(model,1,-50).model.frames[1].time,0);
 assert.equal(timelineTime(275,100,700,10000,100),2500);
 assert.equal(timelineTime(50,100,700,10000,10),0);
 assert.equal(timelineTime(900,100,700,10000,10),10000);
 assert.throws(()=>timelineTime(10,0,0,1000,10));
});

test('pointer editing commits once on release and cancels without changing source',()=>{
 // Minimal event host: exercises the public editor callbacks without a browser dependency.
 let markers=[],elements=new Map();const node=()=>({style:{},value:'',scrollLeft:0,focus(){},setPointerCapture(){},releasePointerCapture(){},setAttribute(){},getBoundingClientRect(){return {left:100,width:400};}});
 const host={set innerHTML(html){elements=new Map();markers=[...html.matchAll(/data-frame="(\d+)"/g)].map(m=>({...node(),dataset:{frame:m[1]}}));},querySelector(s){const m=s.match(/^\[data-frame="(\d+)"\]$/);if(m)return markers[Number(m[1])];if(!elements.has(s))elements.set(s,node());return elements.get(s);},querySelectorAll(s){return s==='[data-frame]'?markers:[];}};
 const changes=[];mountAnimationEditor(host,{raw:[{duration:0,alpha:0},{duration:8000,alpha:1}],onChange:raw=>changes.push(raw),onPreview(){}});
 const down={button:0,pointerId:1,clientX:420,preventDefault(){}};
 let marker=markers[1];marker.onpointerdown(down);marker.onpointermove({pointerId:1,clientX:300});assert.equal(changes.length,0);
 marker.onpointerup({pointerId:1});assert.equal(changes.length,1);assert.equal(changes[0][1].duration,5000);
 marker=markers[1];marker.onpointerdown(down);marker.onpointermove({pointerId:1,clientX:250});marker.onkeydown({key:'Escape',preventDefault(){}});marker.onpointerup({pointerId:1});assert.equal(changes.length,1);
 marker=markers[1];marker.onpointerdown(down);marker.onpointermove({pointerId:1,clientX:240});marker.onpointercancel();assert.equal(changes.length,1);
 marker=markers[1];marker.onpointerdown(down);marker.onpointermove({pointerId:1,clientX:260});marker.onlostpointercapture();assert.equal(changes.length,1);
});
