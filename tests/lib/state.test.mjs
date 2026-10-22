import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASES,
  STATUSES,
  TRANSITIONS,
  isTransitionAllowed,
  deriveCurrent,
  newState,
  validateState,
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

test('validateState rejects a status outside the declared enum', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'c'.repeat(64) });
  assert.equal(validateState(state), true);
  for (const status of STATUSES) {
    assert.equal(validateState({ ...state, status }), true, status);
  }
  assert.throws(() => validateState({ ...state, status: 'agent_confident' }), /invalid status/);
});

test('validateState rejects a bad digest, revision, or missing field', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'd'.repeat(64) });
  assert.throws(() => validateState({ ...state, bp_sha256: 'zz' }), /bp_sha256 must be 64 hex/);
  assert.throws(() => validateState({ ...state, revision: -1 }), /revision must be a non-negative integer/);
  assert.throws(() => validateState({ ...state, revision: 1.5 }), /revision must be a non-negative integer/);
  const { run_type, ...withoutType } = state;
  assert.ok(run_type);
  assert.throws(() => validateState(withoutType), /missing field: run_type/);
});
