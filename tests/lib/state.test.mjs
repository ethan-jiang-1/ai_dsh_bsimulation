import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASES,
  TRANSITIONS,
  isTransitionAllowed,
  newState,
  deriveCurrent,
} from '../../packages/bizsim-pack/src/lib/state.mjs';

test('phase graph has no accidental skips', () => {
  assert.deepEqual(Object.keys(TRANSITIONS), PHASES);
  assert.equal(isTransitionAllowed('intake', 'framed'), true);
  assert.equal(isTransitionAllowed('intake', 'simulated'), false);
  assert.equal(isTransitionAllowed('reviewed', 'candidates'), true);
  assert.equal(isTransitionAllowed('reviewed', 'closed'), true);
  assert.equal(isTransitionAllowed('closed', 'intake'), false);
});

test('new state starts at intake with revision 0', () => {
  const state = newState({ runId: 'r1', runType: 'stress_test', bpSha256: 'a'.repeat(64) });
  assert.equal(state.phase, 'intake');
  assert.equal(state.revision, 0);
  assert.equal(state.active_decision, null);
  assert.equal(state.session_id, null);
});

test('CURRENT is derived from state', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'b'.repeat(64) });
  const text = deriveCurrent(state);
  assert.match(text, /- phase: intake/);
  assert.match(text, /- session_id: none/);
  assert.match(text, /## Next action/);
  assert.match(text, /H0/);
});
