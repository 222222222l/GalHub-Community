import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portraitCropState} from '../web/plugin-manager.mjs';

const plugin = {
  id: 'native-portrait-crop',
  status: 'not-installed',
  capabilities: [{id: 'portrait.crop', ready: false}]
};

test('portrait crop offers installation only to an administrator', () => {
  assert.equal(portraitCropState({plugins: [plugin], canManage: true}), 'install');
  assert.equal(portraitCropState({plugins: [plugin], canManage: false}), 'ask-admin');
});

test('portrait crop uses readiness of the specific catalog capability for every role', () => {
  const ready = {...plugin, status: 'ready', capabilities: [{id: 'portrait.crop', ready: true}]};
  const unavailable = {...plugin, status: 'ready', capabilities: [
    ...plugin.capabilities, {id: 'different.capability', ready: true}
  ]};
  assert.equal(portraitCropState({plugins: [ready], canManage: false}), 'ready');
  assert.equal(portraitCropState({plugins: [unavailable], canManage: true}), 'unavailable');
  assert.equal(portraitCropState({plugins: [], canManage: true}), 'unavailable');
});
