import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as gateModule from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { GATES, phaseGates, runGate, runGates } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { BP } from '../../helpers/paths.mjs';

const bp = BP;

test('the gate module exposes five curated names, not the check functions', () => {
  assert.deepEqual(Object.keys(gateModule).sort(), ['GATES', 'PHASE_LOG_GATES', 'phaseGates', 'runGate', 'runGates']);
});

test('phase gate matrix follows the run type', () => {
  assert.deepEqual(phaseGates('quick_review', 'framed'), ['frame']);
  assert.deepEqual(phaseGates('quick_review', 'simulated'), ['basis', 'sources', 'authorize']);
  assert.deepEqual(phaseGates('quick_review', 'reviewed'), ['authorize', 'structure', 'brief', 'assessment', 'scenario']);
  assert.deepEqual(phaseGates('stress_test', 'reviewed'), ['authorize', 'structure', 'brief', 'assessment', 'scenario', 'panel', 'pev']);
  assert.deepEqual(phaseGates('decision_review', 'reviewed'), ['authorize', 'structure', 'brief', 'assessment', 'scenario', 'panel', 'pev']);
  assert.deepEqual(phaseGates('quick_review', 'candidates'), ['review']);
  assert.deepEqual(phaseGates('stress_test', 'closed'), ['authorize', 'structure', 'brief', 'record', 'final', 'review', 'panel', 'pev']);
  assert.deepEqual(phaseGates('quick_review', 'validated'), ['structure', 'pev', 'plan']);
});

test('runGates evaluates a set and prefixes each failure with its gate', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const result = runGates(runDir, ['structure', 'final']);
  assert.equal(result.ok, false);
  assert.equal(result.parts.find((part) => part.name === 'structure').ok, true);
  assert.match(result.errors.join('; '), /^final: /);
});

test('GATES names every gate plus the two aliases', () => {
  assert.deepEqual([...GATES].sort(), ['all', 'assessment', 'authorize', 'basis', 'brief', 'final', 'frame', 'full', 'pack', 'panel', 'pev', 'plan', 'record', 'review', 'scenario', 'sources', 'structure', 'trace']);
});

test('all means every gate, and full is the same set', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const all = runGate(runDir, 'all');
  const full = runGate(runDir, 'full');
  const names = ['assessment', 'authorize', 'basis', 'brief', 'final', 'frame', 'pack', 'panel', 'pev', 'plan', 'record', 'review', 'scenario', 'sources', 'structure', 'trace'];
  assert.equal(all.ok, false, 'a blank run cannot pass every gate');
  assert.deepEqual(all.parts.map((part) => part.name).sort(), names);
  assert.deepEqual(full.parts.map((part) => part.name).sort(), names);
  assert.equal(all.ok, full.ok);
});

test('an unknown gate is an error, not a silent pass', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  assert.throws(() => runGate(runDir, 'nope'), /unknown gate/);
});

test('runGates expands an all entry instead of nesting it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const result = runGates(runDir, ['all']);
  assert.equal(result.parts.length, 16);
  assert.equal(result.parts.some((part) => part.name === 'all'), false);
  assert.equal(result.parts.find((part) => part.name === 'structure').ok, true);
});
