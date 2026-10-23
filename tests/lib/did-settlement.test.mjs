import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { advanceViaCli, bsim, initViaCli, writeFinal } from '../helpers/run.mjs';

function atReviewed() {
  const runDir = initViaCli('quick_review', { seed: true });
  advanceViaCli(runDir, ['framed', 'basis', 'simulated', 'reviewed']);
  return runDir;
}

function assessment(runDir) {
  return path.join(runDir, 'assessment/ASSESSMENT.md');
}

function register(runDir) {
  return path.join(runDir, 'assessment/DECISIONS.md');
}

function final(runDir) {
  return path.join(runDir, 'deliverables/FINAL.md');
}

test('the assessment gate accepts the settled register', () => {
  const runDir = atReviewed();
  const result = runGate(runDir, 'assessment');
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('a draft D-ID in the core conclusion fails', () => {
  const runDir = atReviewed();
  const file = assessment(runDir);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('The plan depends on seat pricing holding.', 'The plan depends on D-001.'), 'utf8');
  assert.equal(runGate(runDir, 'assessment').ok, true);

  const reg = register(runDir);
  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| accepted |', '| draft |'), 'utf8');
  const result = runGate(runDir, 'assessment');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /D-001 with status draft/);
});

test('a settled D-ID needs evidence_ready and a real reviewer', () => {
  const runDir = atReviewed();
  const source = path.join(runDir, 'basis/sources.json');
  const data = JSON.parse(fs.readFileSync(source, 'utf8'));
  data.sources.push({
    source_id: 'SRC-2',
    kind: 'url',
    locator: 'https://example.test',
    owner: 'lead',
    sha256: 'not_available',
    readiness: 'reference_only',
    sensitivity: 'public',
    note: 'reference only',
  });
  fs.writeFileSync(source, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const reg = register(runDir);
  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| SRC-1 |', '| SRC-2 |'), 'utf8');
  const referenceOnly = runGate(runDir, 'assessment');
  assert.equal(referenceOnly.ok, false);
  assert.match(referenceOnly.errors.join('; '), /SRC-2 is reference_only/);

  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| human:founder |', '| lead |'), 'utf8');
  const lead = runGate(runDir, 'assessment');
  assert.equal(lead.ok, false);
  assert.match(lead.errors.join('; '), /not DEC-\* or human/);
});

test('FINAL outcome cannot contradict the disposition', () => {
  const runDir = atReviewed();
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'reject', '--owner', 'operator']).status, 0);
  writeFinal(runDir);
  const result = runGate(runDir, 'final');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /outcome_kind adopted does not match the disposition reject/);
});

test('FINAL key judgments and source map only cite settled D-IDs', () => {
  const runDir = atReviewed();
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);
  writeFinal(runDir);
  assert.equal(runGate(runDir, 'final').ok, true);

  const file = final(runDir);
  const text = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, text.replace('## Key judgments\n\nThe plan depends on seat pricing and cash.', '## Key judgments\n\nD-999 is settled.'), 'utf8');
  const unknown = runGate(runDir, 'final');
  assert.equal(unknown.ok, false);
  assert.match(unknown.errors.join('; '), /D-999/);

  fs.writeFileSync(file, text.replace('| summary | B-001 | none | DEC-001 | BP |', '| summary | B-001 | D-001 | DEC-999 | BP |'), 'utf8');
  const ghost = runGate(runDir, 'final');
  assert.equal(ghost.ok, false);
  assert.match(ghost.errors.join('; '), /DEC-999/);

  fs.writeFileSync(file, text.replace(/\| claim \| basis \| judgment \| decision \| evidence \|\n\|---\|---\|---\|---\|---\|\n\| summary \| B-001 \| none \| DEC-001 \| BP \|/, ''), 'utf8');
  const noTable = runGate(runDir, 'final');
  assert.equal(noTable.ok, false);
  assert.match(noTable.errors.join('; '), /source-map table/);
});

test('a v5 register without a settled evidence id fails', () => {
  const runDir = atReviewed();
  const reg = register(runDir);
  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| SRC-1 |', '| free text |'), 'utf8');
  const result = runGate(runDir, 'assessment');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /without an SRC-\* evidence ref/);
});

test('a legacy register keeps the old claim-only rule', () => {
  const runDir = atReviewed();
  const stateFile = path.join(runDir, 'state.json');
  const data = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  data.run_schema_version = 4;
  fs.writeFileSync(stateFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const reg = register(runDir);
  fs.writeFileSync(reg, '# Decision register\n\n| D-ID | claim / judgment | evidence_refs |\n|---|---|---|\n| D-001 | claim only | BP |\n', 'utf8');
  const result = runGate(runDir, 'assessment');
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('a closed run records accepted_working_view', () => {
  const runDir = atReviewed();
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0);
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);
  writeFinal(runDir);
  const closed = bsim(['advance', runDir, '--to', 'closed']);
  assert.equal(closed.status, 0, closed.stderr);
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  assert.equal(state.phase, 'closed');
  assert.equal(state.status, 'accepted_working_view');
});

test('re-advancing closed repairs the derived status', () => {
  const runDir = atReviewed();
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0);
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0);
  writeFinal(runDir);
  assert.equal(bsim(['advance', runDir, '--to', 'closed']).status, 0);
  const stateFile = path.join(runDir, 'state.json');
  const legacy = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  legacy.status = 'draft_by_agent';
  fs.writeFileSync(stateFile, `${JSON.stringify(legacy, null, 2)}\n`, 'utf8');
  const repaired = bsim(['advance', runDir, '--to', 'closed']);
  assert.equal(repaired.status, 0, repaired.stderr);
  assert.equal(JSON.parse(fs.readFileSync(stateFile, 'utf8')).status, 'accepted_working_view');
});
