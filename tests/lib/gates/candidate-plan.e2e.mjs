import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import {
  bsim,
  cachedCliTemplate,
  decisionReviewedViaCli,
  initViaCli,
  syncEvidenceHeaders,
  writeCandidate,
  writePevLane,
} from '../../helpers/run.mjs';

function atReviewed() {
  return decisionReviewedViaCli('decision_review');
}

function selectedCandidate() {
  return cachedCliTemplate('candidate-plan:selected-C1', () => {
    const runDir = atReviewed();
    writeCandidate(runDir, 'C1');
    assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1']).status, 0);
    return runDir;
  });
}

function planFile(runDir) {
  return path.join(runDir, 'candidates/C1/PLAN.md');
}

test('a draft candidate plan passes the plan gate', () => {
  const runDir = selectedCandidate();
  const result = runGate(runDir, 'plan');
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('a section heading with zero rows fails, not only a missing heading', () => {
  const runDir = selectedCandidate();
  const file = planFile(runDir);
  const full = fs.readFileSync(file, 'utf8');
  // Keep the heading, the column header and the separator; drop every data row.
  // The gate must reject an empty table, not just an absent one.
  const lines = full.split('\n');
  const start = lines.findIndex((line) => line.trim() === '## Workstreams');
  assert.ok(start >= 0, 'the plan has no Workstreams section');
  let pipes = 0;
  const emptied = [];
  for (const [index, line] of lines.entries()) {
    if (index > start && line.startsWith('## ')) pipes = 2;
    if (index > start && line.startsWith('|') && pipes >= 2) continue;
    if (index > start && line.startsWith('|')) pipes += 1;
    emptied.push(line);
  }
  fs.writeFileSync(file, emptied.join('\n'), 'utf8');

  const result = runGate(runDir, 'plan');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /## Workstreams has no row/);
});

test('a thin plan, a placeholder owner, and a missing candidate section fail', () => {
  const runDir = selectedCandidate();
  const file = planFile(runDir);
  const full = fs.readFileSync(file, 'utf8');

  fs.writeFileSync(file, full.replace(/## Workstreams[\s\S]*?(?=## KPI And Guardrails)/, ''), 'utf8');
  const thin = runGate(runDir, 'plan');
  assert.equal(thin.ok, false);
  assert.match(thin.errors.join('; '), /Workstreams/);

  fs.writeFileSync(file, full.replace('| sales | close 12 seats | founder |', '| sales | close 12 seats | TBD |'), 'utf8');
  const placeholder = runGate(runDir, 'plan');
  assert.equal(placeholder.ok, false);
  assert.match(placeholder.errors.join('; '), /placeholder owner|placeholder/);

  fs.writeFileSync(file, full.replace('- plan_level: draft', '- plan_level: candidate'), 'utf8');
  const level = runGate(runDir, 'plan');
  assert.equal(level.ok, false);
  assert.match(level.errors.join('; '), /Objective And Boundary|Main Bets/);
});

test('unknown is accepted only with an owner and route', () => {
  const runDir = selectedCandidate();
  const file = planFile(runDir);
  const full = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, full.replace('| gross margin | guardrail | 0.4 | stop below 0.35 |', '| gross margin | guardrail | 0.4 | unknown — owner: founder; route: PEV-C |'), 'utf8');
  assert.equal(runGate(runDir, 'plan').ok, true);

  fs.writeFileSync(file, full.replace('| gross margin | guardrail | 0.4 | stop below 0.35 |', '| gross margin | guardrail | 0.4 | unknown |'), 'utf8');
  const bare = runGate(runDir, 'plan');
  assert.equal(bare.ok, false);
  assert.match(bare.errors.join('; '), /unknown/);
});

test('a sketch level needs only the three common sections', () => {
  const runDir = selectedCandidate();
  const file = planFile(runDir);
  fs.writeFileSync(
    file,
    [
      '# Candidate C1',
      '',
      '- plan_level: sketch',
      '',
      '## Plan At A Glance',
      '',
      '| item | statement | linked D-ID or assumption |',
      '|---|---|---|',
      '| goal | test | B-001 |',
      '',
      '## Decision Basis',
      '',
      '| claim | linked D-ID / assumption | review status | evidence | plan effect | validation route |',
      '|---|---|---|---|---|---|',
      '| pricing | D-001 | accepted | SRC-1 | base | PEV-C |',
      '',
      '## Scenario Fit',
      '',
      '| scenario | why this path fits | key assumption | trigger |',
      '|---|---|---|---|',
      '| base | plan as written | pricing | cash below zero |',
      '',
    ].join('\n'),
    'utf8',
  );
  assert.equal(runGate(runDir, 'plan').ok, true);
});

test('quick_review plan is not-applicable', () => {
  const runDir = initViaCli('quick_review');
  const result = runGate(runDir, 'plan');
  assert.equal(result.ok, true);
  assert.match(result.note, /not_applicable/);
});

test('validated requires a passing plan and a PEV source set', () => {
  const runDir = selectedCandidate();
  const file = planFile(runDir);
  const full = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, full.replace(/## Workstreams[\s\S]*?(?=## KPI And Guardrails)/, ''), 'utf8');
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']).status, 0);
  syncEvidenceHeaders(runDir);
  assert.equal(bsim(['advance', runDir, '--to', 'candidates']).status, 0);
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass');
  syncEvidenceHeaders(runDir);
  const blocked = bsim(['advance', runDir, '--to', 'validated']);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /plan/);

  fs.writeFileSync(file, full, 'utf8');
  syncEvidenceHeaders(runDir);
  const validate = path.join(runDir, 'candidates/C1/pev/c/iter-1/VALIDATE.md');
  const text = fs.readFileSync(validate, 'utf8').replace('- source_set: PLAN.md\n', '');
  fs.writeFileSync(validate, text, 'utf8');
  const pev = runGate(runDir, 'pev');
  assert.equal(pev.ok, false);
  assert.match(pev.errors.join('; '), /PLAN\.md/);
});

test('checkPlan surfaces DECISIONS.md grammar corruption instead of asking for an active candidate', () => {
  const runDir = initViaCli('decision_review');
  fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), '# Decisions\n\n| dec_id | bad\n', 'utf8');
  const result = runGate(runDir, 'plan');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /decisions\/DECISIONS\.md/);
  assert.doesNotMatch(result.errors.join('; '), /needs an active candidate/);
});
