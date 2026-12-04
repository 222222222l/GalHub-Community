import {test} from 'node:test';
import assert from 'node:assert/strict';
import {modelPreparationState} from '../web/model-preparation.mjs';

const model = {ready:false, weightsReady:false, venvReady:true, canManage:true, operation:null};

test('prepared weights alone do not mark the image model ready', () => {
  const weights = modelPreparationState({...model, weightsReady:true});
  assert.equal(weights.readyLabel, '权重齐全 · 待完成离线自检');
  assert.equal(weights.canCheck, true);
  const external = modelPreparationState({...model,files:[{location:'external',candidateMatchesSize:true}]});
  assert.equal(external.readyLabel, '已检测权重 · 待完成离线自检');
  assert.equal(external.canCheck, true);
  const ready = modelPreparationState({...model, weightsReady:true, ready:true});
  assert.equal(ready.readyLabel, '可用 · 已通过离线自检');
  assert.equal(ready.canInstall, false);
  assert.equal(ready.canCheck, true);
});

test('local candidate weights without Python lead to preparation, including after an older failed check', () => {
  const pending = {
    ...model, venvReady:false, files:[{location:'external',candidateMatchesSize:true,size:100,partialBytes:0}],
    remainingBytes:100, venv:{location:'managed',reason:'尚未准备图像 Python 环境。'}
  };
  for (const operation of [null,{action:'check',status:'failed',code:'venv_failed',error:'无法准备图像虚拟环境。'}]) {
    const state = modelPreparationState({...pending,weightsReady:!!operation,operation});
    assert.match(state.readyLabel,/待准备图像 Python 环境/);
    assert.equal(state.downloadBytes,0);
    assert.equal(state.canInstall,true);
    assert.equal(state.canCheck,false);
    assert.match(state.guidance,/点击「准备模型」自动准备图像 Python 环境/);
    assert.doesNotMatch(state.guidance,/重新运行离线自检/);
    assert.equal(state.operationError,operation ? pending.venv.reason : undefined);
  }
  const fixed = modelPreparationState({...pending,venvReady:true});
  assert.equal(fixed.canCheck,true);
});

test('unavailable configured Python points to configuration before model preparation', () => {
  const state = modelPreparationState({...model,venvReady:false,venv:{location:'configured'}});
  assert.equal(state.canCheck,false);
  assert.match(state.guidance,/检查已配置或共享的 Python 环境/);
});

test('download estimate reuses matching local candidates and retained partial bytes', () => {
  const files = [
    {location:'external',candidateMatchesSize:true,size:15_000,partialBytes:0},
    {location:'managed',candidateMatchesSize:false,size:1_500,partialBytes:500},
    {location:'missing',size:500,partialBytes:0}
  ];
  assert.equal(modelPreparationState({...model, files, remainingBytes:16_500}).downloadBytes, 1_500);
  assert.equal(modelPreparationState({...model, files, remainingBytes:null}).downloadBytes, null);
});

test('only an administrator can prepare, cancel, resume, or check a model', () => {
  const install = status => ({action:'install', status});
  const running = modelPreparationState({...model, operation:install('running')});
  assert.equal(running.canCancel, true);
  assert.equal(running.canInstall, false);
  const cancelling = modelPreparationState({...model, operation:install('cancelling')});
  assert.equal(cancelling.canCancel, false);
  assert.equal(cancelling.canInstall, false);
  for (const status of ['cancelled','interrupted','failed']) {
    const resumable = modelPreparationState({...model, operation:install(status)});
    assert.equal(resumable.canInstall, true);
    assert.equal(resumable.installLabel, status === 'failed' ? '重试准备' : '恢复准备');
  }
  for (const status of ['running','cancelled','failed','completed']) {
    const editor = modelPreparationState({...model, canManage:false, weightsReady:true, operation:install(status)});
    assert.equal(editor.canCancel, false);
    assert.equal(editor.canInstall, false);
    assert.equal(editor.canCheck, false);
  }
});
