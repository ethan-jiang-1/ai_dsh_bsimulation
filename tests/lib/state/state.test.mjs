import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  PHASES,
  STATUSES,
  TRANSITIONS,
  isTransitionAllowed,
  deriveCurrent,
  mutateState,
  newState,
  validateState,
} from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { freshRun } from '../../helpers/run.mjs';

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
  assert.equal(state.basis_digest_version, 2);
});

test('validateState accepts digest versions 1 and 2 and rejects others', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'f'.repeat(64) });
  assert.equal(validateState({ ...state, basis_digest_version: 1 }), true);
  assert.equal(validateState({ ...state, basis_digest_version: 2 }), true);
  const { basis_digest_version, ...legacy } = state;
  assert.ok(basis_digest_version);
  assert.equal(validateState(legacy), true, 'an absent field is legacy version 1');
  assert.throws(() => validateState({ ...state, basis_digest_version: 3 }), /basis_digest_version/);
  assert.throws(() => validateState({ ...state, basis_digest_version: '2' }), /basis_digest_version/);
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

test('validateState rejects wrong types, not only missing fields', () => {
  const state = newState({ runId: 'r1', runType: 'quick_review', bpSha256: 'e'.repeat(64) });
  assert.throws(() => validateState({ ...state, iteration: 'many' }), /iteration must be a non-negative integer/);
  assert.throws(() => validateState({ ...state, session_id: 42 }), /session_id must be a string or null/);
  assert.throws(() => validateState({ ...state, created_at: null }), /created_at must be an ISO-8601 timestamp/);
  assert.throws(() => validateState({ ...state, basis_digest: 'nothex' }), /basis_digest must be null or 64 hex/);
  assert.throws(() => validateState({ ...state, run_id: '' }), /run_id must be a non-empty string/);
});

const exitedPid = async () => {
  const child = spawn(process.execPath, ['-e', 'process.exit(0)']);
  await new Promise((resolve) => child.on('exit', resolve));
  return child.pid;
};

test('withLock reclaims a stale lock whose writer is dead', async () => {
  const runDir = freshRun({ type: 'quick_review' });
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), String(await exitedPid()), 'utf8');
  const next = mutateState(runDir, (draft) => {
    draft.status = 'draft_by_agent';
  });
  assert.equal(next.revision, 1, 'a dead writer must not block the run');
  assert.equal(fs.existsSync(path.join(runDir, '.bsim.lock')), false, 'the reclaimed lock is cleaned up');
});

test('withLock still refuses a lock held by a live writer', async () => {
  const runDir = freshRun({ type: 'quick_review' });
  const holder = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 4000)'], { stdio: 'ignore' });
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), String(holder.pid), 'utf8');
  try {
    assert.throws(() => mutateState(runDir, () => {}), /run is locked by another bsim process/);
  } finally {
    holder.kill('SIGKILL');
  }
});
