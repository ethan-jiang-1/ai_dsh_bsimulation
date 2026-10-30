import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bsim, initViaCli, writeFinal } from '../../helpers/run.mjs';

function reviewedFinalizeRun(name) {
  const runDir = initViaCli('decision_review');
  const stateFile = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.phase = 'reviewed';
  state.status = 'human_review_needed';
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  const h1 = bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'human']);
  assert.equal(h1.status, 0, h1.stderr);
  return runDir;
}

test('a decision_review finalize H2 adopt records candidate none', () => {
  const runDir = reviewedFinalizeRun('run');
  const h2 = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']);
  assert.equal(h2.status, 0, h2.stderr);

  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8');
  assert.match(ledger, /\| DEC-\d+ \| candidate_disposition \| reviewed \| adopt \| none \| (human|user) \| confirmed \|/);
});

test('a no-candidate finalize H2 accepts all four dispositions', () => {
  for (const option of ['revise', 'alternative', 'reject']) {
    const runDir = reviewedFinalizeRun(`run-${option}`);
    const h2 = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', option, '--owner', 'human']);
    assert.equal(h2.status, 0, `${option}: ${h2.stderr}`);
    const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8');
    assert.match(ledger, new RegExp(`\\| DEC-\\d+ \\| candidate_disposition \\| reviewed \\| ${option} \\| none \\| (human|user) \\| confirmed \\|`));
  }
});

test('a candidates route still requires an active candidate for H2', () => {
  const runDir = reviewedFinalizeRun('run');
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'human']).status, 0);
  const refused = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /active candidate/);
});

test('without an H2 row, FINAL cannot close the no-candidate run', () => {
  const runDir = reviewedFinalizeRun('run');
  writeFinal(runDir);
  const blocked = bsim(['advance', runDir, '--to', 'closed']);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /candidate_disposition/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')).phase, 'reviewed');
});
