import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPlaybackControlsLayout,movePlaybackControls} from '../web/playback-controls.mjs';

function canvas(width,height){
  const vars={},host={clientWidth:width,clientHeight:height,style:{setProperty:(k,v)=>vars[k]=v}},controls={hidden:false,offsetWidth:1000,offsetHeight:38,style:{}};
  return {host,controls,vars,dock:mountPlaybackControlsLayout(host,controls)};
}
test('small screens keep one scaled bottom row instead of flipping controls into the scene',()=>{
  let expected;
  for(const width of [280,375,800,1280,1920]){
    const {controls,dock,vars}=canvas(width,width*9/16);
    dock.update({panel:{x:4,y:65,width:92,height:30},dialogueOpacity:.3,backgroundColor:'#123456',typography:{color:'#abcdef',fontSize:22},uiScale:1});
    const y=parseFloat(controls.style.top);assert.ok(y>90,'controls remain at the foot of the scene');
    if(expected!==undefined)assert.equal(y,expected);expected=y;
    assert.equal(controls.style.backgroundColor,'rgba(18,52,86,0.3)');assert.equal(controls.style.color,'#abcdef');
    assert.ok(parseFloat(vars['--game-controls-height'])<width*9/16*.08);
    assert.equal(controls.style.width,'max-content');dock.dispose();
  }
});
test('authored positions and independent text colour survive resizing and transparent skins',()=>{
  const style={dialogueOpacity:0,backgroundColor:'#ffffff',uiScale:1.5,controls:{x:12,y:35,width:80,fontColor:'#ff0000'}},before=structuredClone(style);
  for(const width of [300,1280,1920]){
    const {controls,dock}=canvas(width,width*9/16);dock.update(style);
    assert.equal(controls.style.left,'12%');assert.equal(controls.style.top,'35%');assert.equal(controls.style.color,'#ff0000');
    assert.equal(controls.style.backgroundColor,'rgba(255,255,255,0)');assert.equal(controls.style.backdropFilter,'blur(0px)');
    dock.update({...style,controls:{...style.controls,x:99,y:99}});
    const factor=Number(controls.style.transform.match(/scale\(([^)]+)/)[1]);
    assert.ok(parseFloat(controls.style.left)+1000*factor/width*100<=100.0001);
    assert.ok(parseFloat(controls.style.top)+38*factor/(width*9/16)*100<=100.0001);dock.dispose();
  }
  assert.deepEqual(style,before);
});
test('dragging controls uses canvas coordinates and cannot move the row out of bounds',()=>{
  const start={x:10,y:90,width:80,fontColor:'#123456'},rect={width:1000,height:500},size={width:600,height:25};
  assert.deepEqual(movePlaybackControls(start,{x:0,y:0},{x:100,y:-100},rect,size),{...start,x:20,y:70});
  assert.deepEqual(movePlaybackControls(start,{x:0,y:0},{x:9999,y:9999},rect,size),{...start,x:40,y:95});
  assert.deepEqual(movePlaybackControls(start,{x:0,y:0},{x:-9999,y:-9999},rect,size),{...start,x:0,y:0});
  assert.equal(start.x,10);
});
