import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bsim, initViaCli, writeCandidate } from '../../helpers/run.mjs';
import { ensureBrief } from '../../helpers/brief.mjs';

function validatedSingleMemberRun() {
  const runDir = initViaCli('decision_review');
  const stateFile = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.phase = 'reviewed';
  state.status = 'human_review_needed';
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  writeCandidate(runDir, 'C1');
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1']).status, 0);
  const next = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  next.phase = 'validated';
  next.status = 'human_review_needed';
  next.active_candidate = 'C1';
  next.basis_digest = next.basis_digest ?? 'c'.repeat(64);
  fs.writeFileSync(stateFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return runDir;
}

function setGuard(runDir, status) {
  const file = path.join(runDir, 'assessment/DECISION.json');
  const brief = JSON.parse(fs.readFileSync(file, 'utf8'));
  brief.recommendation = 'conditional_go';
  brief.instrument = brief.instrument ?? {};
  brief.instrument.validation = brief.instrument.validation ?? {};
  brief.instrument.validation.conditions = [
    { id: 'G-1', severity: 'critical', status, text: 'funding proof received' },
  ];
  fs.writeFileSync(file, `${JSON.stringify(brief, null, 2)}\n`, 'utf8');
}

test('an unsatisfied critical guard blocks adoption', () => {
  const runDir = validatedSingleMemberRun();
  ensureBrief(runDir);
  setGuard(runDir, 'unsatisfied');
  const adopt = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']);
  assert.equal(adopt.status, 2);
  assert.match(adopt.stderr, /critical guard/);
  setGuard(runDir, 'satisfied');
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']).status, 0);
});
