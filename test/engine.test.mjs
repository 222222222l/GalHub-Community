import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModelJson, validateScene, projectState, EXAMPLE } from '../server/engine.mjs';
import { validateWorkflow, materialize } from '../server/comfy.mjs';
test('scene schema rejects unknown speakers and preserves state types', () => {
  assert.throws(() => validateScene({ title: 'x', location: 'x', lines: [{ speaker: 'ghost', text: 'x' }], choices: [{ label: 'a' }, { label: 'b' }], stateDelta: {} }, EXAMPLE.characters));
  const scene = validateScene({ title: 'x', location: 'x', lines: [{ speaker: 'mio', text: 'x' }], choices: [{ label: 'a' }, { label: 'b' }], stateDelta: { trust: 1, seen: true } }, EXAMPLE.characters);
  assert.deepEqual(scene.stateDelta, { trust: 1, seen: true });
});
test('model JSON fences are accepted', () => { assert.equal(parseModelJson('```json\n{"title":"x"}\n```').title, 'x'); });
test('Comfy API workflows require an explicit prompt mapping', () => {
  assert.throws(() => validateWorkflow({ name: 'bad', kind: 'background', graph: { a: { class_type: 'X', inputs: { text: 'x' } } }, bindings: [] }));
  const w = validateWorkflow({ name: 'ok', kind: 'background', graph: { a: { class_type: 'X', inputs: { text: 'x' } } }, bindings: [{ node: 'a', input: 'text', source: 'prompt' }] });
  assert.equal(materialize(w, { prompt: 'hello' }).a.inputs.text, 'hello');
});
test('event projection applies commits deterministically', () => {
  const session = { events: [{ type: 'turn.committed', data: { id: 't1', action: 'a', scene: { title: 'x', stateDelta: { trust: 1 } } } }] };
  const state = projectState(session); assert.equal(state.frames[0].id, 't1'); assert.equal(state.state.trust, 1);
});
