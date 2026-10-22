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
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()]);
  fs.rmSync(path.join(runDir, 'panel/RUBRIC.md'));
  const result = runGate(runDir, 'panel');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /panel\/RUBRIC\.md/);
});
