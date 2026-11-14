import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.mjs';
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.mjs';
import { checkAuthorize } from '../../../packages/bizsim-pack/src/lib/gates/authorize.mjs';
import { V9_FINAL_SECTIONS } from '../../../packages/bizsim-pack/src/lib/gates/final.mjs';
import { confirmFrame, writeAssessment, writeBasis, writeFinal, writePevLane, writeScenarios } from '../../helpers/run.mjs';
import { BP } from '../../helpers/paths.mjs';

const bp = BP;
const FINAL_SECTIONS = V9_FINAL_SECTIONS.filter((section) => section !== 'Open gaps');

function freshRun({ type = 'quick_review' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-artifact-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: type });
  return runDir;
}

/** H2 is only legal at the review route; seed the row there. */
function seedDisposition(runDir) {
  mutateState(runDir, (state) => {
    state.phase = 'reviewed';
  });
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt' });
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
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'panel/RUBRIC.md'), '# Panel rubric\n', 'utf8');
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n\nConsensus: conditional.\nDissent: ops.\nConditions: pilot below 10% churn.\nUnanswered: who owns renewal?\n', 'utf8');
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
  seedDisposition(runDir);

  writeFinal(runDir, { sections: FINAL_SECTIONS });
  const missing = runGate(runDir, 'final');
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join('; '), /Open gaps/);

  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] });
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
  seedDisposition(runDir);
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

test('an empty PANEL.md fails the panel gate', () => {
  const runDir = freshRun();
  writeFilledBrief(runDir);
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n', 'utf8');
  const result = runGate(runDir, 'panel');
  assert.equal(result.ok, false, 'a PANEL.md with only a heading must not pass');
  assert.match(result.errors.join('; '), /consensus|dissent|conditions|unanswered/);
});

test('a heading-style PANEL.md passes, but a placeholder report fails', () => {
  const runDir = freshRun();
  writeFilledBrief(runDir);
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  const panel = path.join(runDir, 'panel/PANEL.md');
  fs.writeFileSync(panel, [
    '# PANEL',
    '',
    '## Consensus',
    'conditional: proceed with conditions.',
    '',
    '## Dissent',
    'ops expects churn above plan.',
    '',
    '## Conditions',
    'pilot below 10% churn.',
    '',
    '## Unanswered',
    'who owns renewal?',
    '',
  ].join('\n'), 'utf8');
  const headingStyle = runGate(runDir, 'panel');
  assert.equal(headingStyle.ok, true, headingStyle.errors.join('; '));

  fs.writeFileSync(panel, [
    '# PANEL',
    '',
    '## Consensus',
    'TBD',
    '',
    '## Dissent',
    'ops.',
    '',
    '## Conditions',
    'pilot.',
    '',
    '## Unanswered',
    'who?',
    '',
  ].join('\n'), 'utf8');
  const placeholder = runGate(runDir, 'panel');
  assert.equal(placeholder.ok, false);
  assert.match(placeholder.errors.join('; '), /consensus/);
});

test('panel gate rejects an unfilled brief', () => {
  const runDir = freshRun();
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), '# Panel brief\n\n- Run: \n', 'utf8');
  const scaffold = runGate(runDir, 'panel');
  assert.equal(scaffold.ok, false, 'a brief nobody filled must not pass');
  assert.match(scaffold.errors.join('; '), /unfilled field|no labeled fields/);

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
  assert.match(noColumns.errors.join('; '), /needs a source_ref column/);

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
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{}\n', 'utf8');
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
  fs.writeFileSync(path.join(runDir, 'assessment/DECISIONS.md'), '# Decision register\n', 'utf8');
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
  seedDisposition(runDir);
  const sections = [...FINAL_SECTIONS, 'Open gaps'].filter((section) => section !== 'Evidence map');
  const body = sections.map((section) => `## ${section}\n\nCited B-001.`).join('\n\n');
  // The phrase appears in prose, so the substring check passes, but no
  // `## Evidence map` heading exists.
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n${body}\n\nSee the evidence map above.\n`, 'utf8');
  const result = runGate(runDir, 'final');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /Evidence map/);
});

test('final gate rejects section names listed only in prose', () => {
  const runDir = freshRun();
  seedDisposition(runDir);
  const names = [...FINAL_SECTIONS, 'Open gaps'].filter((section) => section !== 'Evidence map');
  fs.writeFileSync(
    path.join(runDir, 'deliverables/FINAL.md'),
    `# FINAL\n\nThis brief covers: ${names.join(', ')}.\n\n## Evidence map\n\nB-001\n`,
    'utf8',
  );
  const result = runGate(runDir, 'final');
  assert.equal(result.ok, false, 'a prose list is not a set of sections');
  assert.match(result.errors.join('; '), /missing section: Decision brief/);
});

test('panel gate rejects an empty brief and wrong-typed verdicts', () => {
  const runDir = freshRun();
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), '', 'utf8');
  const empty = runGate(runDir, 'panel');
  assert.equal(empty.ok, false);
  assert.match(empty.errors.join('; '), /no labeled fields/);

  writeFilledBrief(runDir);
  writePanel(runDir, [
    writtenVerdict(),
    writtenVerdict({ top_strengths: 'not an array', top_risks: {}, must_answer: null, basis_refs: 42 }),
    writtenVerdict(),
  ]);
  const wrongTypes = runGate(runDir, 'panel');
  assert.equal(wrongTypes.ok, false);
  assert.match(wrongTypes.errors.join('; '), /top_strengths must be an array/);
  assert.match(wrongTypes.errors.join('; '), /top_risks must be an array/);
  assert.match(wrongTypes.errors.join('; '), /must_answer must be an array/);
  assert.match(wrongTypes.errors.join('; '), /basis_refs must be an array/);

  writePanel(runDir, [
    writtenVerdict(),
    writtenVerdict({ top_strengths: ['   '], top_risks: [{}], basis_refs: ['  '] }),
    writtenVerdict(),
  ]);
  const hollow = runGate(runDir, 'panel');
  assert.equal(hollow.ok, false);
  assert.match(hollow.errors.join('; '), /top_strengths has no content/);
  assert.match(hollow.errors.join('; '), /top_risks has no content/);
  assert.match(hollow.errors.join('; '), /basis_refs has no content/);
});

test('final gate rejects an H2 row recorded before the review route', () => {
  const runDir = freshRun();
  fs.appendFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    '| DEC-900 | candidate_disposition | intake | adopt | none | user | confirmed | old |\n',
    'utf8',
  );
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] });
  const result = runGate(runDir, 'final');
  assert.equal(result.ok, false, 'an intake-recorded H2 row must not satisfy the final gate');
  assert.match(result.errors.join('; '), /recorded at reviewed or validated/);
});

test('final gate requires a real DEC reference and non-empty open gaps', () => {
  const runDir = freshRun();
  seedDisposition(runDir);
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] });
  const valid = runGate(runDir, 'final');
  assert.equal(valid.ok, true, valid.errors.join('; '));

  const file = path.join(runDir, 'deliverables/FINAL.md');
  const text = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, text.replace('DEC-001 adopted.', 'No decision yet.'), 'utf8');
  const noDec = runGate(runDir, 'final');
  assert.equal(noDec.ok, false);
  assert.match(noDec.errors.join('; '), /no DEC-\* reference/);

  fs.writeFileSync(file, text.replace('DEC-001', 'DEC-999'), 'utf8');
  const ghost = runGate(runDir, 'final');
  assert.equal(ghost.ok, false);
  assert.match(ghost.errors.join('; '), /DEC-999.*not in decisions/);

  fs.writeFileSync(file, text.replace('## Open gaps\n\nnone', '## Open gaps\n\n'), 'utf8');
  const noGaps = runGate(runDir, 'final');
  assert.equal(noGaps.ok, false);
  assert.match(noGaps.errors.join('; '), /Open gaps is empty/);
});

test('panel gate requires the brief to name Basis and scenario inputs', () => {
  const runDir = freshRun();
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  const brief = path.join(runDir, 'panel/brief.md');
  const base = ['# Panel brief', '', '- Run: x', '- Decision question: y', '- Basis summary: seats', '- Scenario table: two cases', ''].join('\n');

  fs.writeFileSync(brief, base, 'utf8');
  const noBasis = runGate(runDir, 'panel');
  assert.equal(noBasis.ok, false);
  assert.match(noBasis.errors.join('; '), /B-\* Basis input/);

  fs.writeFileSync(brief, base.replace('seats', 'B-001 seats'), 'utf8');
  const noScenario = runGate(runDir, 'panel');
  assert.equal(noScenario.ok, false);
  assert.match(noScenario.errors.join('; '), /scenario input/);

  fs.writeFileSync(brief, base.replace('seats', 'B-001 seats').replace('two cases', 'base and upside'), 'utf8');
  const filled = runGate(runDir, 'panel');
  assert.equal(filled.ok, true, filled.errors.join('; '));
});

test('the authorize gate rejects a mismatched basis digest and accepts the matching one', () => {
  const runDir = freshRun();
  mutateState(runDir, (state) => { state.phase = 'basis'; });
  writeBasis(runDir);
  const digest = basisDigest(runDir);
  appendDecision(runDir, {
    type: 'basis_authorize',
    option: 'approve',
    owner: 'operator',
    digest: 'b'.repeat(64),
  });
  const bad = checkAuthorize(runDir);
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join('; '), /does not match the current basisDigest/);

  appendDecision(runDir, {
    type: 'basis_authorize',
    option: 'approve',
    owner: 'operator',
    digest,
  });
  const good = checkAuthorize(runDir);
  assert.equal(good.ok, true, good.errors.join('; '));
});

test('a heading inside a fenced block does not satisfy the gate', () => {
  // structure: a stale CURRENT plus a fenced phase line must not pass
  const structured = freshRun();
  confirmFrame(structured);
  mutateState(structured, (state) => { state.phase = 'framed'; });
  const current = path.join(structured, 'CURRENT.md');
  const stale = fs.readFileSync(current, 'utf8').replace('- phase: framed', '- phase: intake');
  fs.writeFileSync(current, `${stale}\n\`\`\`\n- phase: framed\n\`\`\`\n`, 'utf8');
  assert.equal(runGate(structured, 'structure').ok, false, 'a fenced phase line satisfied structure');

  // assessment: a fenced heading is not a section
  const assessed = freshRun();
  writeAssessment(assessed);
  writeScenarios(assessed);
  const assessment = path.join(assessed, 'assessment/ASSESSMENT.md');
  fs.writeFileSync(
    assessment,
    fs.readFileSync(assessment, 'utf8').replace('## Core conclusion', '\`\`\`\n## Core conclusion\n\`\`\`'),
    'utf8',
  );
  assert.equal(runGate(assessed, 'assessment').ok, false, 'a fenced heading satisfied assessment');

  // basis: a fenced readiness heading is not a section
  const based = freshRun();
  writeBasis(based);
  const basis = path.join(based, 'basis/BASIS.md');
  fs.writeFileSync(
    basis,
    fs.readFileSync(basis, 'utf8').replace('## Readiness Summary', '\`\`\`\n## Readiness Summary\n\`\`\`'),
    'utf8',
  );
  assert.equal(runGate(based, 'basis').ok, false, 'a fenced heading satisfied basis');
});

test('outcome_kind must be in the top identity block, not a section body', () => {
  const runDir = freshRun();
  seedDisposition(runDir);
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] });
  const file = path.join(runDir, 'deliverables/FINAL.md');
  const text = fs.readFileSync(file, 'utf8');
  const moved = text.replace('\n- outcome_kind: adopted\n', '\n').replace('## Open gaps\n\nnone', '## Open gaps\n\n- outcome_kind: adopted');
  fs.writeFileSync(file, moved, 'utf8');
  const result = runGate(runDir, 'final');
  assert.equal(result.ok, false, 'a section-body outcome line satisfied the identity header');
  assert.match(result.errors.join('; '), /outcome_kind/);
  assert.match(result.errors.join('; '), /\bG16\b/);
});

test('the artifact grammar fails runGate with its rule id on malformed artifacts', () => {
  // G9 fenced table: a table inside a code fence does not satisfy frame
  const fencedTableRun = freshRun();
  confirmFrame(fencedTableRun);
  assert.equal(runGate(fencedTableRun, 'frame').ok, true, 'baseline confirmed frame must pass');
  const goalPath = path.join(fencedTableRun, 'frame/GOAL.md');
  const validGoal = fs.readFileSync(goalPath, 'utf8');
  const fencedGoal = validGoal.replace(
    /## Success measures[\s\S]*?(?=\n## Fixed constraints)/,
    '## Success measures\n\n```md\n| id | measure | target | horizon | owner |\n|---|---|---|---|---|\n| SM-1 | ARR | 1M | 12m | CEO |\n```\n',
  );
  assert.notEqual(fencedGoal, validGoal);
  fs.writeFileSync(goalPath, fencedGoal, 'utf8');
  assert.equal(runGate(fencedTableRun, 'frame').ok, false, 'fenced table must not satisfy frame');

  // G8 duplicate heading in frame/GOAL.md
  fs.writeFileSync(goalPath, `${validGoal}\n## Objective\n\nSecond objective.\n`, 'utf8');
  const dupHeading = runGate(fencedTableRun, 'frame');
  assert.equal(dupHeading.ok, false);
  assert.match(dupHeading.errors.join('; '), /\bG8\b/);

  // G11 jagged row width in frame/GOAL.md ## Success measures
  const jaggedGoal = validGoal.replace(/^\|\s*(SM-\d+)\s*\|/m, '| $1 | extra |');
  assert.notEqual(jaggedGoal, validGoal);
  fs.writeFileSync(goalPath, jaggedGoal, 'utf8');
  const badWidth = runGate(fencedTableRun, 'frame');
  assert.equal(badWidth.ok, false);
  assert.match(badWidth.errors.join('; '), /\bG11\b/);

  // G13 second table in one section of frame/GOAL.md
  fs.writeFileSync(
    goalPath,
    validGoal.replace(
      '## Fixed constraints',
      '| id | measure | target | horizon | owner |\n|---|---|---|---|---|\n| SM-9 | x | y | z | w |\n\n## Fixed constraints',
    ),
    'utf8',
  );
  const secondTable = runGate(fencedTableRun, 'frame');
  assert.equal(secondTable.ok, false);
  assert.match(secondTable.errors.join('; '), /\bG13\b/);

  // G15 case-folded duplicate header key in deliverables/FINAL.md
  const finalRun = freshRun();
  seedDisposition(finalRun);
  writeFinal(finalRun, { sections: [...FINAL_SECTIONS, 'Open gaps'] });
  const finalFile = path.join(finalRun, 'deliverables/FINAL.md');
  fs.writeFileSync(
    finalFile,
    fs.readFileSync(finalFile, 'utf8').replace('- outcome_kind: adopted', '- outcome_kind: adopted\n- Outcome_kind: stopped'),
    'utf8',
  );
  const dupKey = runGate(finalRun, 'final');
  assert.equal(dupKey.ok, false);
  assert.match(dupKey.errors.join('; '), /\bG15\b/);

  // Probe P1 (G9/G4): fenced panel brief or report does not satisfy panel, and unclosed fence names G4
  const panelRun = freshRun();
  writePanel(panelRun, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  const briefFile = path.join(panelRun, 'panel/brief.md');
  const validBrief = [
    '# Panel brief',
    '',
    '- Run: x',
    '- Decision question: y',
    '- Basis summary: B-001 seats',
    '- Scenario table: base and upside',
    '',
  ].join('\n');
  fs.writeFileSync(briefFile, validBrief, 'utf8');
  assert.equal(runGate(panelRun, 'panel').ok, true, 'baseline panel must pass');

  fs.writeFileSync(briefFile, `\`\`\`md\n${validBrief}\`\`\`\n`, 'utf8');
  const fencedBrief = runGate(panelRun, 'panel');
  assert.equal(fencedBrief.ok, false, 'fenced brief.md must not satisfy panel');

  fs.writeFileSync(briefFile, validBrief, 'utf8');
  const panelFile = path.join(panelRun, 'panel/PANEL.md');
  const validPanel = fs.readFileSync(panelFile, 'utf8');
  fs.writeFileSync(panelFile, `\`\`\`md\n${validPanel}\`\`\`\n`, 'utf8');
  const fencedPanel = runGate(panelRun, 'panel');
  assert.equal(fencedPanel.ok, false, 'fenced PANEL.md must not satisfy panel');

  fs.writeFileSync(panelFile, `\`\`\`md\n${validPanel}\n`, 'utf8');
  const unclosedPanel = runGate(panelRun, 'panel');
  assert.equal(unclosedPanel.ok, false);
  assert.match(unclosedPanel.errors.join('; '), /\bG4\b/);

  // Probe P2 (G11): jagged register row in basis/BASIS.md and assessment/SCENARIOS.md fails naming G11
  const basisRun = freshRun();
  writeBasis(basisRun);
  const basisFile = path.join(basisRun, 'basis/BASIS.md');
  fs.writeFileSync(
    basisFile,
    fs.readFileSync(basisFile, 'utf8').replace(/^\|\s*(B-\d+)\s*\|/m, '| $1 | extra |'),
    'utf8',
  );
  const jaggedBasis = runGate(basisRun, 'basis');
  assert.equal(jaggedBasis.ok, false);
  assert.match(jaggedBasis.errors.join('; '), /\bG11\b/);

  const scenarioRun = freshRun();
  writeAssessment(scenarioRun);
  writeScenarios(scenarioRun);
  const registerFile = path.join(scenarioRun, 'assessment/DECISIONS.md');
  fs.writeFileSync(registerFile, `${fs.readFileSync(registerFile, 'utf8').trimEnd()}\n| D-99 | broken |\n`, 'utf8');
  const jaggedScenario = runGate(scenarioRun, 'assessment');
  assert.equal(jaggedScenario.ok, false);
  assert.match(jaggedScenario.errors.join('; '), /\bG11\b/);

  // Probe P3 (G15/G16 in PEV): duplicate or section-misplaced validation_verdict fails naming G15/G16
  const pevRun = freshRun({ type: 'stress_test' });
  writeBasis(pevRun);
  writeScenarios(pevRun);
  writeAssessment(pevRun);
  writePevLane(pevRun, 'pev/a', 1, 'pass');
  const validateFile = path.join(pevRun, 'pev/a/iter-1/VALIDATE.md');
  const validValidate = fs.readFileSync(validateFile, 'utf8');
  fs.writeFileSync(
    validateFile,
    validValidate.replace('validation_verdict: pass', 'validation_verdict: pass\nValidation_Verdict: fail'),
    'utf8',
  );
  const dupVerdict = runGate(pevRun, 'pev');
  assert.equal(dupVerdict.ok, false);
  assert.match(dupVerdict.errors.join('; '), /\bG15\b/);

  fs.writeFileSync(
    validateFile,
    `${validValidate.replace('validation_verdict: pass\n', '')}\n## Notes\n\nvalidation_verdict: pass\n`,
    'utf8',
  );
  const bodyVerdict = runGate(pevRun, 'pev');
  assert.equal(bodyVerdict.ok, false);
  assert.match(bodyVerdict.errors.join('; '), /\bG16\b/);

  // Header + body duplicate verdict must also fail naming G16
  fs.writeFileSync(
    validateFile,
    `${validValidate}\n## Notes\n\nvalidation_verdict: fail\n`,
    'utf8',
  );
  const bothVerdicts = runGate(pevRun, 'pev');
  assert.equal(bothVerdicts.ok, false);
  assert.match(bothVerdicts.errors.join('; '), /\bG16\b/);

  // C2: fenced placeholders/citations inside section bodies must not satisfy panel, frame, or final
  const fencedBodyPanel = [
    '# PANEL',
    '',
    '## Consensus',
    '```',
    'TBD',
    '```',
    '',
    '## Dissent',
    '```',
    'TBD',
    '```',
    '',
    '## Conditions',
    '```',
    'TBD',
    '```',
    '',
    '## Unanswered',
    '```',
    'TBD',
    '```',
    '',
  ].join('\n');
  fs.writeFileSync(briefFile, validBrief, 'utf8');
  fs.writeFileSync(panelFile, fencedBodyPanel, 'utf8');
  assert.equal(runGate(panelRun, 'panel').ok, false, 'fenced TBD inside panel sections must fail');

  // C3.2: duplicate labels (G15) or broken table (G11) in panel/brief.md or duplicate heading (G8) in PANEL.md fail panel
  fs.writeFileSync(panelFile, validPanel, 'utf8');
  fs.writeFileSync(briefFile, `${validBrief}- run: second\n`, 'utf8');
  const dupBriefLabel = runGate(panelRun, 'panel');
  assert.equal(dupBriefLabel.ok, false);
  assert.match(dupBriefLabel.errors.join('; '), /\bG15\b/);

  fs.writeFileSync(briefFile, validBrief, 'utf8');
  fs.writeFileSync(panelFile, `${validPanel}\n## Extra\n\none\n\n## Extra\n\ntwo\n`, 'utf8');
  const dupPanelHeading = runGate(panelRun, 'panel');
  assert.equal(dupPanelHeading.ok, false);
  assert.match(dupPanelHeading.errors.join('; '), /\bG8\b/);

  // C2 on frame/RUN.md: fenced question or fenced section body in GOAL.md must fail frame
  const c2FrameRun = freshRun();
  confirmFrame(c2FrameRun);
  const runMdFile = path.join(c2FrameRun, 'RUN.md');
  fs.writeFileSync(runMdFile, '# RUN\n\n## Decision question\n\n```\nShould we launch?\n```\n', 'utf8');
  assert.equal(runGate(c2FrameRun, 'frame').ok, false, 'fenced decision question in RUN.md must fail frame');

  // C2 on final: fenced DEC-001 citation in Human decision record must fail final
  const c2FinalRun = freshRun();
  seedDisposition(c2FinalRun);
  writeFinal(c2FinalRun, { sections: [...FINAL_SECTIONS, 'Open gaps'] });
  const c2FinalFile = path.join(c2FinalRun, 'deliverables/FINAL.md');
  fs.writeFileSync(
    c2FinalFile,
    fs.readFileSync(c2FinalFile, 'utf8').replace(
      /## Human decision record[\s\S]*?(?=\n## )/,
      '## Human decision record\n\n```\nDEC-001\n```\n',
    ),
    'utf8',
  );
  assert.equal(runGate(c2FinalRun, 'final').ok, false, 'fenced DEC-001 must not satisfy final citation');
});
