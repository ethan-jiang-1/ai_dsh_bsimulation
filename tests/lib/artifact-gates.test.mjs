import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { appendDecision } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { BP } from '../helpers/paths.mjs';

const bp = BP;
const FINAL_SECTIONS = [
  'One-minute summary',
  'Decision question',
  'BP basis and fragile assumptions',
  'Scenario table',
  'Key judgments',
  'Expert panel',
  'Red team',
  'Risks and triggers',
  '90-day actions',
  'Evidence map',
  'Human decision record',
];

function freshRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-artifact-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  return runDir;
}

function writeFinal(runDir, sections) {
  fs.writeFileSync(
    path.join(runDir, 'deliverables/FINAL.md'),
    `# FINAL\n\n${sections.map((section) => `## ${section}\n\nCited B-001.`).join('\n\n')}\n`,
    'utf8',
  );
}

function writtenVerdict(overrides = {}) {
  return {
    verdict: 'conditional',
    confidence: 3,
    top_strengths: ['strength'],
    top_risks: ['risk'],
    must_answer: ['question'],
    kill_criteria: ['kill'],
    basis_refs: ['B-001'],
    ...overrides,
  };
}

function writePanel(runDir, verdicts) {
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n', 'utf8');
  ['cfo', 'cmo', 'ops'].forEach((lens, index) => {
    fs.writeFileSync(path.join(runDir, `panel/verdicts/${lens}.json`), JSON.stringify(verdicts[index]), 'utf8');
  });
}

/** Overwrite the scaffold brief with a filled one (the template's own fields). */
function writeFilledBrief(runDir) {
  fs.writeFileSync(
    path.join(runDir, 'panel/brief.md'),
    [
      '# Panel brief (frozen)',
      '',
      '- Run: sample-1',
      '- Decision question: price the second year?',
      '- Basis summary (B-* refs): B-001 seats at 120',
      '- Scenario table (S-* refs): base, upside',
      '- Red-team summary: churn understated',
      '- Questions for every panelist: what kills this?',
      '- Lens: cfo / cmo / ops',
      '- Allowed files: BASIS.md, SCENARIOS.md',
      '- Output path: `panel/verdicts/<lens>.json`',
      '',
    ].join('\n'),
    'utf8',
  );
}

test('final gate requires the open gaps section', () => {
  const runDir = freshRun();
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt' });

  writeFinal(runDir, FINAL_SECTIONS);
  const missing = runGate(runDir, 'final');
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join('; '), /Open gaps/);

  writeFinal(runDir, [...FINAL_SECTIONS, 'Open gaps']);
  const complete = runGate(runDir, 'final');
  assert.equal(complete.ok, true, complete.errors.join('; '));
});

test('panel gate requires top strengths and must-answer questions', () => {
  const runDir = freshRun();
  writeFilledBrief(runDir);
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  assert.equal(runGate(runDir, 'panel').ok, true);

  writePanel(runDir, [writtenVerdict(), writtenVerdict({ top_strengths: undefined }), writtenVerdict()]);
  const missingStrength = runGate(runDir, 'panel');
  assert.equal(missingStrength.ok, false);
  assert.match(missingStrength.errors.join('; '), /top_strengths/);

  writePanel(runDir, [writtenVerdict({ must_answer: undefined }), writtenVerdict(), writtenVerdict()]);
  const missingQuestion = runGate(runDir, 'panel');
  assert.equal(missingQuestion.ok, false);
  assert.match(missingQuestion.errors.join('; '), /must_answer/);
});

test('final gate rejects an empty evidence map', () => {
  const runDir = freshRun();
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt' });
  const body = [...FINAL_SECTIONS, 'Open gaps']
    .map((section) => (section === 'Evidence map' ? `## ${section}\n` : `## ${section}\n\nCited B-001.`))
    .join('\n\n');
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n${body}\n`, 'utf8');

  const result = runGate(runDir, 'final');
  assert.equal(result.ok, false, 'an empty evidence map must not satisfy the final gate');
  assert.match(result.errors.join('; '), /Evidence map/);
});

test('panel gate fails when the rubric is removed', () => {
  const runDir = freshRun();
  writeFilledBrief(runDir);
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  fs.rmSync(path.join(runDir, 'panel/RUBRIC.md'));
  const result = runGate(runDir, 'panel');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /panel\/RUBRIC\.md/);
});

test('panel gate rejects the untouched scaffold brief', () => {
  const runDir = freshRun();
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  const scaffold = runGate(runDir, 'panel');
  assert.equal(scaffold.ok, false, 'a brief nobody filled must not pass');
  assert.match(scaffold.errors.join('; '), /brief\.md.*Run/);

  writeFilledBrief(runDir);
  const filled = runGate(runDir, 'panel');
  assert.equal(filled.ok, true, filled.errors.join('; '));
});

test('panel gate rejects content-free verdicts', () => {
  const runDir = freshRun();
  writeFilledBrief(runDir);
  writePanel(runDir, [writtenVerdict(), writtenVerdict({ top_strengths: [], basis_refs: [] }), writtenVerdict()]);
  const hollow = runGate(runDir, 'panel');
  assert.equal(hollow.ok, false, 'keys without content must not pass');
  assert.match(hollow.errors.join('; '), /cmo\.json: top_strengths/);
  assert.match(hollow.errors.join('; '), /cmo\.json: basis_refs/);

  writePanel(runDir, [writtenVerdict(), writtenVerdict({ verdict: '', confidence: 'high' }), writtenVerdict()]);
  const untyped = runGate(runDir, 'panel');
  assert.equal(untyped.ok, false);
  assert.match(untyped.errors.join('; '), /cmo\.json: verdict/);
  assert.match(untyped.errors.join('; '), /cmo\.json: confidence/);

  writePanel(runDir, [writtenVerdict(), writtenVerdict({ kill_criteria: [] }), writtenVerdict()]);
  const noKill = runGate(runDir, 'panel');
  assert.equal(noKill.ok, true, 'an empty kill_criteria is honest, not hollow');
});

test('basis gate names every structural hole', () => {
  const runDir = freshRun();

  // No Basis Items table at all.
  fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), '# Basis\n\n## Readiness Summary\n', 'utf8');
  const noTable = runGate(runDir, 'basis');
  assert.equal(noTable.ok, false);
  assert.match(noTable.errors.join('; '), /missing ## Basis Items table/);

  // Table present but the source_ref column is gone.
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    ['# Basis', '', '## Basis Items', '', '| basis_id | role |', '|---|---|', '| B-001 | bp_number |', '', '## Readiness Summary', ''].join('\n'),
    'utf8',
  );
  const noColumns = runGate(runDir, 'basis');
  assert.equal(noColumns.ok, false);
  assert.match(noColumns.errors.join('; '), /needs basis_id and source_ref columns/);

  // A row whose id is not B-* and whose source_ref is empty.
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    [
      '# Basis', '',
      '## Basis Items', '',
      '| basis_id | role | source_ref |', '|---|---|---|', '| X-9 | bp_number |  |', '',
      '## Readiness Summary', '',
    ].join('\n'),
    'utf8',
  );
  const badRow = runGate(runDir, 'basis');
  assert.equal(badRow.ok, false);
  assert.match(badRow.errors.join('; '), /Basis row "X-9" has no B-\* basis_id/);
  assert.match(badRow.errors.join('; '), /X-9 has no source_ref/);

  // basis.json missing, then unparseable.
  fs.rmSync(path.join(runDir, 'basis/basis.json'));
  const noJson = runGate(runDir, 'basis');
  assert.equal(noJson.ok, false);
  assert.match(noJson.errors.join('; '), /missing basis\/basis\.json/);

  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{oops', 'utf8');
  const badJson = runGate(runDir, 'basis');
  assert.equal(badJson.ok, false);
  assert.match(badJson.errors.join('; '), /basis\.json: /);
});

test('scenario gate names a missing tree, matrix, or column set', () => {
  const runDir = freshRun();

  // Matrix only: the Driver Tree table is gone.
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), '# Scenarios\n\n## Scenario Matrix\n\n| scenario | trigger | human_owner |\n|---|---|---|\n| base | t | founder |\n| up | t | founder |\n', 'utf8');
  const noTree = runGate(runDir, 'scenario');
  assert.equal(noTree.ok, false);
  assert.match(noTree.errors.join('; '), /missing ## Driver Tree table/);

  // Tree only: the matrix is gone.
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), '# Scenarios\n\n## Driver Tree\n\n| driver_id | formula / relation | input_basis_refs |\n|---|---|---|\n| D1 | x | B-001 |\n', 'utf8');
  const noMatrix = runGate(runDir, 'scenario');
  assert.equal(noMatrix.ok, false);
  assert.match(noMatrix.errors.join('; '), /missing ## Scenario Matrix table/);

  // Tree without the formula column; matrix without the trigger column.
  fs.writeFileSync(
    path.join(runDir, 'scenarios/SCENARIOS.md'),
    [
      '# Scenarios', '',
      '## Driver Tree', '',
      '| driver_id | input_basis_refs |', '|---|---|', '| D1 | B-001 |', '',
      '## Scenario Matrix', '',
      '| scenario | human_owner |', '|---|---|', '| base | founder |', '| up | founder |', '',
    ].join('\n'),
    'utf8',
  );
  const noColumns = runGate(runDir, 'scenario');
  assert.equal(noColumns.ok, false);
  assert.match(noColumns.errors.join('; '), /Driver Tree needs formula and input_basis_refs columns/);
  assert.match(noColumns.errors.join('; '), /Scenario Matrix needs scenario, trigger, and human_owner columns/);
});

test('assessment gate fails when the decision register is gone', () => {
  const runDir = freshRun();
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n\n## Core conclusion\n\nx\n\n## Human decisions needed\n\ny\n', 'utf8');
  fs.rmSync(path.join(runDir, 'assessment/DECISIONS.md'));
  const result = runGate(runDir, 'assessment');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /missing assessment\/DECISIONS\.md/);
});

test('structure gate fails on an unreadable state and on an early FINAL', () => {
  const runDir = freshRun();

  fs.writeFileSync(path.join(runDir, 'state.json'), '{not json', 'utf8');
  const unreadable = runGate(runDir, 'structure');
  assert.equal(unreadable.ok, false);
  assert.match(unreadable.errors.join('; '), /^state: /);

  // A valid fresh run (state restored by init semantics): rewrite via re-init dir.
  const runDir2 = freshRun();
  fs.mkdirSync(path.join(runDir2, 'deliverables'), { recursive: true });
  fs.writeFileSync(path.join(runDir2, 'deliverables/FINAL.md'), '# FINAL\n', 'utf8');
  const early = runGate(runDir2, 'structure');
  assert.equal(early.ok, false);
  assert.match(early.errors.join('; '), /FINAL\.md exists before reviewed/);
});

test('final gate notices Evidence map mentioned but not headed', () => {
  const runDir = freshRun();
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt' });
  const sections = [...FINAL_SECTIONS, 'Open gaps'].filter((section) => section !== 'Evidence map');
  const body = sections.map((section) => `## ${section}\n\nCited B-001.`).join('\n\n');
  // The phrase appears in prose, so the substring check passes, but no
  // `## Evidence map` heading exists.
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n${body}\n\nSee the evidence map above.\n`, 'utf8');
  const result = runGate(runDir, 'final');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /missing section: Evidence map/);
});
