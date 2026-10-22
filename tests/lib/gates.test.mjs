import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as gateModule from '../../packages/bizsim-pack/src/lib/check.mjs';
import { phaseGates, runGates } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';

const bp = path.resolve('tests/fixtures/bp/sample.md');

test('the gate module exposes four names, not eight check functions', () => {
  assert.deepEqual(Object.keys(gateModule).sort(), ['GATES', 'phaseGates', 'runGate', 'runGates']);
});

test('phase gate matrix follows the run type', () => {
  assert.deepEqual(phaseGates('quick_review', 'reviewed'), ['structure', 'assessment', 'scenario']);
  assert.deepEqual(phaseGates('stress_test', 'reviewed'), ['structure', 'assessment', 'scenario', 'panel', 'pev']);
  assert.deepEqual(phaseGates('decision_review', 'reviewed'), ['structure', 'assessment', 'scenario', 'panel', 'pev']);
  assert.deepEqual(phaseGates('stress_test', 'closed'), ['structure', 'final', 'panel', 'pev']);
  assert.deepEqual(phaseGates('quick_review', 'framed'), []);
  assert.deepEqual(phaseGates('quick_review', 'validated'), ['structure', 'pev']);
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
