import test from 'node:test';
import assert from 'node:assert/strict';
import {loadReferenceCapacity} from '../web/ui-editor.mjs';

test('capacity selection recovers from one transient failure without user input',async()=>{
  let calls=0;const errors=[],waits=[];
  const result=await loadReferenceCapacity(async path=>{assert.equal(path,'/workflows/qwen/references');if(++calls===1)throw Error('连接外部服务超时');return {maxCount:16,mode:'autogrow'};},'qwen',{onRetry:e=>errors.push(e.message),wait:async ms=>waits.push(ms)});
  assert.equal(result.maxCount,16);assert.equal(calls,2);assert.deepEqual(errors,['连接外部服务超时']);assert.deepEqual(waits,[700]);
});

test('capacity failure remains actionable and invalid responses never become a guessed limit',async()=>{
  let calls=0;await assert.rejects(loadReferenceCapacity(async()=>{calls++;throw Error('ComfyUI 缺少节点：TextEncodeQwenImage21');},'qwen',{wait:async()=>{}}),/缺少节点/);assert.equal(calls,2);
  await assert.rejects(loadReferenceCapacity(async()=>({maxCount:0}),'qwen',{wait:async()=>{}}),/容量响应无效/);
});

test('switching workflows stops obsolete retries and ignores late success',async()=>{
  let active=true,calls=0;
  const result=await loadReferenceCapacity(async()=>{calls++;throw Error('temporary');},'qwen',{isCurrent:()=>active,wait:async()=>{active=false;}});
  assert.equal(result,null);assert.equal(calls,1);
  active=true;const late=await loadReferenceCapacity(async()=>{active=false;return {maxCount:10};},'qwen',{isCurrent:()=>active});assert.equal(late,null);
});
