import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { defaultBasisRow, freshRun, writeBasis, writeFrame } from '../../helpers/run.mjs';

function constraint(ref = 'FC-1', id = 'B-002') {
  return [id, 'constraint', 'SRC-1', 'statement', 'budget cap', 'EUR', 'FY', 'decision_critical', 'base', 'usable', 'high', 'none', ref];
}

function preference(ref = 'DP-1', id = 'B-003') {
  return [id, 'decision_preference', 'SRC-1', 'statement', 'speed first', 'not_applicable', 'FY', 'scenario_material', 'base', 'usable', 'medium', 'none', ref];
}

test('a constraint and a preference resolve to the H0 frame', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeFrame(runDir);
  writeBasis(runDir, [defaultBasisRow(), constraint(), preference()]);
  const result = runGate(runDir, 'basis');
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('a constraint without a frame_ref fails', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeFrame(runDir);
  writeBasis(runDir, [defaultBasisRow(), constraint('')]);
  const result = runGate(runDir, 'basis');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /B-002 has no frame_ref/);
});

test('an unknown frame_ref fails', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeFrame(runDir);
  writeBasis(runDir, [defaultBasisRow(), preference('DP-9')]);
  const result = runGate(runDir, 'basis');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /DP-9.*not in frame/);
});

test('a v3 run without the frame file fails', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir, [defaultBasisRow(), constraint()]);
  fs.rmSync(path.join(runDir, 'frame/GOAL.md'));
  const result = runGate(runDir, 'basis');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /missing frame\/GOAL\.md/);
});

test('a legacy run keeps the old basis rules', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const file = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete state.run_schema_version;
  delete state.created_with;
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  const result = runGate(runDir, 'basis');
  assert.equal(result.ok, true, result.errors.join('; '));
});
