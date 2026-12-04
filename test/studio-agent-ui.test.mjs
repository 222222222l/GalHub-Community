import test from 'node:test';
import assert from 'node:assert/strict';
import {clampAgentPosition} from '../extensions/studio-assistant/studio-agent.mjs';
test('floating assistant remains recoverable after dragging and resizing the viewport',()=>{
  for(const [width,height] of [[390,720],[820,640],[1280,800]]){
    for(const [w,h] of [[Math.min(430,width-16),Math.min(680,height-24)],[58,58]]){
      const left=clampAgentPosition(-1000,-1000,w,h,width,height),right=clampAgentPosition(10000,10000,w,h,width,height);
      assert.equal(left.x,8);assert.equal(left.y,8);assert.ok(right.x+w<=width-8);assert.ok(right.y+h<=height-8);
    }
  }
  const p=clampAgentPosition(undefined,NaN,430,680,1280,800);assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
});
