import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { advanceViaCli, bsim, initViaCli } from '../../helpers/run.mjs';

function atSimulated() {
  const runDir = initViaCli('quick_review', { seed: true });
  advanceViaCli(runDir, ['framed', 'basis', 'simulated']);
  return runDir;
}

test('a block request is human-routed and does not set the status', () => {
  const runDir = atSimulated();
  const result = bsim(['block', runDir, '--reason', 'Basis source unreachable']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readState(runDir).status, 'draft_by_agent');
  const feedback = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8');
  assert.match(feedback, /BLOCK REQUEST: Basis source unreachable/);
  assert.match(feedback, /\| pending \| human_decision \|/);
  const status = bsim(['status', runDir]);
  assert.match(status.stderr, /block requested/);
});

test('only a human block_disposition changes the blocked status', () => {
  const runDir = atSimulated();
  assert.equal(bsim(['block', runDir, '--reason', 'needs a human']).status, 0);
  assert.equal(bsim(['decide', runDir, '--type', 'block_disposition', '--option', 'block', '--owner', 'operator']).status, 0);
  assert.equal(readState(runDir).status, 'blocked');

  const blockedAdvance = bsim(['advance', runDir, '--to', 'reviewed']);
  assert.equal(blockedAdvance.status, 2);
  assert.match(blockedAdvance.stderr, /blocked/);
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt']).status, 2);

  assert.equal(bsim(['decide', runDir, '--type', 'block_disposition', '--option', 'resume', '--owner', 'operator']).status, 0);
  assert.equal(readState(runDir).status, 'draft_by_agent');
});

test('supersede is a terminal human control state', () => {
  const runDir = atSimulated();
  assert.equal(bsim(['decide', runDir, '--type', 'block_disposition', '--option', 'supersede', '--owner', 'operator']).status, 0);
  assert.equal(readState(runDir).status, 'superseded');
  assert.equal(bsim(['advance', runDir, '--to', 'reviewed']).status, 2);
  assert.equal(bsim(['decide', runDir, '--type', 'block_disposition', '--option', 'resume']).status, 2);
});

test('feedback routes are finite', () => {
  const runDir = atSimulated();
  assert.equal(bsim(['feedback', runDir, '--text', 'route me', '--route', 'rerun']).status, 0);
  assert.equal(bsim(['feedback', runDir, '--text', 'nope', '--route', 'banana']).status, 2);
  const feedback = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8');
  assert.match(feedback, /\| rerun \|/);
  assert.doesNotMatch(feedback, /banana/);
});

test('rerun archives evidence, increments the iteration, and returns to basis', () => {
  const runDir = atSimulated();
  assert.equal(readState(runDir).iteration, 0);
  const result = bsim(['rerun', runDir, '--reason', 'material assumption changed']);
  assert.equal(result.status, 0, result.stderr);
  const state = readState(runDir);
  assert.equal(state.iteration, 1);
  assert.equal(state.phase, 'basis');
  assert.equal(state.status, 'draft_by_agent');
  assert.equal(state.basis_digest, null);
  assert.equal(state.active_candidate, null);
  assert.ok(fs.existsSync(path.join(runDir, 'history/iter-0/assessment')));
  assert.ok(fs.existsSync(path.join(runDir, 'history/iter-0/scenarios')));
  assert.equal(fs.existsSync(path.join(runDir, 'assessment/ASSESSMENT.md')), false, 'the live assessment is a later-phase artifact');
  assert.equal(runGate(runDir, 'structure').ok, true);
  assert.equal(runGate(runDir, 'assessment').ok, false, 'the old settled assessment is not current');
});

test('rerun is refused on a legacy run and outside the material phases', () => {
  const legacy = atSimulated();
  const stateFile = path.join(legacy, 'state.json');
  const data = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  delete data.run_schema_version;
  delete data.created_with;
  fs.writeFileSync(stateFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const legacyResult = bsim(['rerun', legacy, '--reason', 'legacy']);
  assert.equal(legacyResult.status, 2);
  assert.match(legacyResult.stderr, /v4\+/);

  const intake = initViaCli('quick_review');
  const early = bsim(['rerun', intake, '--reason', 'too early']);
  assert.equal(early.status, 2);
  assert.match(early.stderr, /simulated\|reviewed\|validated/);
});
