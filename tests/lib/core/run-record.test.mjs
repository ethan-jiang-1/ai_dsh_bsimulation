import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate, runGates, phaseGates } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { freshRun, writeAssessment, writeBasis, writePanel, writeScenarios } from '../../helpers/run.mjs';

/** Turn an initialized run into a pre-version legacy bundle. */
function makeLegacy(runDir) {
  writeBasis(runDir);
  writeScenarios(runDir);
  writeAssessment(runDir);
  writePanel(runDir);
  const file = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete state.run_schema_version;
  delete state.created_with;
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true });
}

test('init writes a matching identity record and a versioned state', () => {
  const runDir = freshRun({ type: 'quick_review' });
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  assert.equal(state.run_schema_version, 10);
  assert.match(state.created_with, /^dsh-bizsim-pack@/);
  const record = fs.readFileSync(path.join(runDir, 'RUN_RECORD.md'), 'utf8');
  assert.match(record, new RegExp(`\\| run_id \\| ${path.basename(runDir)} \\|`));
  assert.match(record, /\| run_schema_version \| 10 \|/);
  assert.match(record, /\| bp_sha256 \| [a-f0-9]{64} \|/);
  assert.equal(runGate(runDir, 'record').ok, true);
  assert.equal(runGate(runDir, 'structure').ok, true);
});

test('the structure gate rejects a record that disagrees with state', () => {
  const runDir = freshRun({ type: 'quick_review' });
  const file = path.join(runDir, 'RUN_RECORD.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(`| run_id | ${path.basename(runDir)} |`, '| run_id | other |'), 'utf8');
  const result = runGate(runDir, 'structure');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /RUN_RECORD\.run_id/);
});

test('a legacy run has no record obligation and is skipped, not passed', () => {
  const runDir = freshRun({ type: 'quick_review' });
  makeLegacy(runDir);
  assert.equal(runGate(runDir, 'structure').ok, true, 'the old structure checks still run');
  const record = runGate(runDir, 'record');
  assert.equal(record.ok, true);
  assert.equal(record.legacy, true);
  assert.match(record.note, /legacy: skipped record/);
  const set = runGates(runDir, ['record']);
  assert.equal(set.ok, true);
  assert.deepEqual(set.legacy, ['record']);
});

test('gate applicability follows the run schema version', () => {
  assert.deepEqual(phaseGates('quick_review', 'closed', 0), ['structure', 'final']);
  assert.deepEqual(phaseGates('quick_review', 'closed', 1), ['structure', 'record', 'final']);
  assert.deepEqual(phaseGates('quick_review', 'closed', null), ['authorize', 'structure', 'brief', 'record', 'final', 'review']);
});

test('a legacy decision_review keeps the pre-v7 validated set', () => {
  assert.ok(!phaseGates('decision_review', 'validated', 0).includes('plan'));
  assert.ok(phaseGates('decision_review', 'validated', 9).includes('plan'));
});

test('a missing state fails the record gate instead of skipping it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-record-'));
  const missing = path.join(root, 'missing');
  const result = runGate(missing, 'record');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /state/);
  assert.notEqual(result.legacy, true);
});
