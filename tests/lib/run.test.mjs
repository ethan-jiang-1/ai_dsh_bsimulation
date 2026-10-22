import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from '../../packages/bizsim-pack/src/lib/run.mjs';
import { checkStructure, checkBasis, checkAssessment, checkFinal, runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';

const bp = path.resolve('tests/fixtures/bp/sample.md');

function freshRun(type = 'stress_test') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: type });
  return runDir;
}

test('init creates a structurally valid run', () => {
  const runDir = freshRun();
  const result = checkStructure(runDir);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(fs.existsSync(path.join(runDir, 'state.json')), true);
  assert.equal(fs.existsSync(path.join(runDir, 'deliverables/FINAL.md')), false);
  assert.equal(fs.existsSync(path.join(runDir, 'AGENTS.md')), true);
  assert.equal(fs.existsSync(path.join(runDir, 'NODES.md')), true);
  assert.equal(fs.existsSync(path.join(runDir, 'bin/bsim')), true);
  assert.equal(fs.statSync(path.join(runDir, 'bin/bsim')).mode & 0o111, 0o111);
});

test('basis and assessment templates pass their gates', () => {
  const runDir = freshRun();
  assert.equal(checkBasis(runDir).ok, true, checkBasis(runDir).errors.join('; '));
  assert.equal(checkAssessment(runDir).ok, true, checkAssessment(runDir).errors.join('; '));
});

test('final gate fails before a FINAL exists', () => {
  const runDir = freshRun();
  const result = checkFinal(runDir);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /FINAL/);
});

test('unknown run type is rejected', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'));
  assert.throws(
    () => initRun({ runDir: path.join(root, 'x'), bpPath: bp, runType: 'nope' }),
    /invalid run type/,
  );
});


test('pev gate skips an empty pev/a lane and validates a candidate PEV-C lane', () => {
  const runDir = freshRun();
  const lane = path.join(runDir, 'candidates/C1/pev/c/iter-1');
  fs.mkdirSync(lane, { recursive: true });
  for (const name of ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md']) {
    fs.writeFileSync(path.join(lane, name), `${name}\n`, 'utf8');
  }
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), 'validation_verdict: pass\n', 'utf8');
  const result = runGate(runDir, 'pev');
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('pev gate rejects a newest validation_verdict: fail', () => {
  const runDir = freshRun();
  const lane = path.join(runDir, 'candidates/C1/pev/c/iter-1');
  fs.mkdirSync(lane, { recursive: true });
  for (const name of ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md']) {
    fs.writeFileSync(path.join(lane, name), `${name}\n`, 'utf8');
  }
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), 'validation_verdict: fail\n', 'utf8');
  const result = runGate(runDir, 'pev');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /not pass/);
});

test('pev gate fails when no lane has an iteration', () => {
  const runDir = freshRun();
  const result = runGate(runDir, 'pev');
  assert.equal(result.ok, false);
});
