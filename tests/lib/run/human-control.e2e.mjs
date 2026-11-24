import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.mjs';
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.mjs';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { checkReview } from '../../../packages/bizsim-pack/src/lib/gates/review.mjs';
import { bsim, initViaCli, seedReviewed, syncEvidenceHeaders, writeBasis, writeFrame } from '../../helpers/run.mjs';

function decisions(runDir) {
  return fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8');
}

function atBasis(type = 'stress_test') {
  const runDir = initViaCli(type);
  writeFrame(runDir);
  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0);
  assert.equal(bsim(['advance', runDir, '--to', 'framed']).status, 0);
  assert.equal(bsim(['advance', runDir, '--to', 'basis']).status, 0);
  return runDir;
}

test('a filled frame and a confirm row pass the frame gate', () => {
  const runDir = initViaCli();
  writeFrame(runDir);
  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0);
  assert.equal(runGate(runDir, 'frame').ok, true);
  assert.equal(bsim(['advance', runDir, '--to', 'framed']).status, 0);
});

test('a placeholder frame or a missing frame decision fails', () => {
  const runDir = initViaCli();
  assert.equal(bsim(['advance', runDir, '--to', 'framed']).status, 2);

  writeFrame(runDir);
  const file = path.join(runDir, 'frame/GOAL.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('Decide whether the plan holds.', '<what decision>'), 'utf8');
  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0);
  const result = runGate(runDir, 'frame');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /placeholder/);
});

test('a stale Basis authorization fails and a matching one passes', () => {
  const runDir = atBasis();
  writeBasis(runDir);
  const digest = basisDigest(runDir);
  assert.equal(bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', digest, '--owner', 'operator']).status, 0);
  assert.equal(runGate(runDir, 'authorize').ok, true);

  const file = path.join(runDir, 'basis/sources.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.sources[0].note = 'changed after authorization';
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const stale = runGate(runDir, 'authorize');
  assert.equal(stale.ok, false);
  assert.match(stale.errors.join('; '), /does not match/);
});

test('authorize names missing state, legacy schema, no row, refusal, and unavailable basis', () => {
  const empty = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-auth-')), 'missing');
  assert.match(runGate(empty, 'authorize').errors.join('; '), /state/);

  const legacyDir = initViaCli();
  const legacyFile = path.join(legacyDir, 'state.json');
  const legacy = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
  delete legacy.run_schema_version;
  fs.writeFileSync(legacyFile, JSON.stringify(legacy));
  const legacyResult = runGate(legacyDir, 'authorize');
  assert.equal(legacyResult.ok, true);
  assert.equal(legacyResult.legacy, true);

  const runDir = atBasis();
  writeBasis(runDir);
  assert.match(runGate(runDir, 'authorize').errors.join('; '), /no basis_authorize/);
  appendDecision(runDir, { type: 'basis_authorize', option: 'stop', owner: 'operator' });
  assert.match(runGate(runDir, 'authorize').errors.join('; '), /not approve/);
  appendDecision(runDir, { type: 'basis_authorize', option: 'approve', owner: 'operator', digest: 'a'.repeat(64) });
  fs.unlinkSync(path.join(runDir, 'basis/BASIS.md'));
  assert.match(runGate(runDir, 'authorize').errors.join('; '), /basis digest unavailable/);
});

test('a missing authorization fails the simulated advance', () => {
  const runDir = atBasis();
  writeBasis(runDir);
  const result = bsim(['advance', runDir, '--to', 'simulated']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /authorize/);
});

test('the review gate requires a non-stop route at reviewed', () => {
  const runDir = initViaCli();
  seedReviewed(runDir);
  for (const phase of ['framed', 'basis', 'simulated']) {
    if (phase === 'framed') writeFrame(runDir);
    if (phase === 'framed') bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']);
    if (phase === 'simulated') bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(runDir), '--owner', 'operator']);
    const result = bsim(['advance', runDir, '--to', phase]);
    assert.equal(result.status, 0, `${phase}: ${result.stderr}`);
  }
  syncEvidenceHeaders(runDir);
  assert.equal(bsim(['advance', runDir, '--to', 'reviewed']).status, 0);
  assert.equal(runGate(runDir, 'review').ok, false);

  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0);
  assert.equal(runGate(runDir, 'review').ok, true);

  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'stop', '--owner', 'operator']).status, 0);
  assert.equal(runGate(runDir, 'review').ok, false);
});

test('candidates is decision_review-only', () => {
  const quick = initViaCli('quick_review');
  seedReviewed(quick);
  assert.equal(bsim(['decide', quick, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0);
  writeFrame(quick);
  assert.equal(bsim(['advance', quick, '--to', 'framed']).status, 0);
  assert.equal(bsim(['advance', quick, '--to', 'basis']).status, 0);
  assert.equal(bsim(['decide', quick, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(quick), '--owner', 'operator']).status, 0);
  assert.equal(bsim(['advance', quick, '--to', 'simulated']).status, 0);
  syncEvidenceHeaders(quick);
  assert.equal(bsim(['advance', quick, '--to', 'reviewed']).status, 0);
  assert.equal(bsim(['decide', quick, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']).status, 0);
  const blocked = bsim(['advance', quick, '--to', 'candidates']);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /decision_review/);
});

test('unknown options and wrong phases append no row', () => {
  const runDir = initViaCli();
  const before = decisions(runDir);
  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'maybe']).status, 2);
  assert.equal(bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', 'a'.repeat(64)]).status, 2);
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize']).status, 2);
  assert.equal(decisions(runDir), before);
});


test('a Basis mutation after authorization blocks the reviewed advance', () => {
  const runDir = atBasis();
  writeBasis(runDir);
  assert.equal(bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(runDir), '--owner', 'operator']).status, 0);
  assert.equal(bsim(['advance', runDir, '--to', 'simulated']).status, 0);
  const file = path.join(runDir, 'basis/sources.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.sources[0].note = 'changed after authorization';
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const result = bsim(['advance', runDir, '--to', 'reviewed']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /authorize/);
});

test('the review gate reports a missing state, a legacy schema, and an unknown route', () => {
  const empty = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-review-')), 'missing');
  const noState = runGate(empty, 'review');
  assert.equal(noState.ok, false);
  assert.match(noState.errors.join('; '), /state/);

  const legacyDir = initViaCli();
  const legacyFile = path.join(legacyDir, 'state.json');
  const legacy = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
  delete legacy.run_schema_version;
  fs.writeFileSync(legacyFile, `${JSON.stringify(legacy, null, 2)}\n`, 'utf8');
  const legacyGate = runGate(legacyDir, 'review');
  assert.equal(legacyGate.ok, true);
  assert.equal(legacyGate.legacy, true);
  assert.equal(checkReview(legacyDir).legacy, true, 'the gate itself returns the legacy skip');

  const runDir = initViaCli();
  const stateFile = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.phase = 'reviewed';
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0);
  const file = path.join(runDir, 'decisions/DECISIONS.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('| finalize |', '| bogus |'), 'utf8');
  const unknown = runGate(runDir, 'review');
  assert.equal(unknown.ok, false);
  assert.match(unknown.errors.join('; '), /unknown review_route option bogus/);
});

test('a note cannot shadow the recorded basis_digest', () => {
  const correctRun = atBasis('quick_review');
  writeBasis(correctRun);
  const correct = basisDigest(correctRun);
  const shadowed = bsim([
    'decide', correctRun, '--type', 'basis_authorize', '--option', 'approve',
    '--digest', 'f'.repeat(64), '--note', `basis_digest=${correct}`, '--owner', 'operator',
  ]);
  assert.equal(shadowed.status, 0, shadowed.stderr);
  const wrongGate = runGate(correctRun, 'authorize');
  assert.equal(wrongGate.ok, false, 'the machine fact wins over the note');

  const honestRun = atBasis('quick_review');
  writeBasis(honestRun);
  const honest = basisDigest(honestRun);
  assert.equal(bsim([
    'decide', honestRun, '--type', 'basis_authorize', '--option', 'approve',
    '--digest', honest, '--note', `basis_digest=${'e'.repeat(64)}`, '--owner', 'operator',
  ]).status, 0);
  assert.equal(runGate(honestRun, 'authorize').ok, true, 'a shadow note does not invalidate the fact');
});
