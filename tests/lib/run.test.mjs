import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { mutateState, readState, writeCurrent } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { BP as bp, freshRun as makeRun, writeAssessment, writeBasis, writePevLane } from '../helpers/run.mjs';

function freshRun(type = 'stress_test') {
  return makeRun({ type });
}

test('init creates a structurally valid run', () => {
  const runDir = freshRun();
  const result = runGate(runDir, 'structure');
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(fs.existsSync(path.join(runDir, 'state.json')), true);
  assert.equal(fs.existsSync(path.join(runDir, 'deliverables/FINAL.md')), false);
  assert.equal(fs.existsSync(path.join(runDir, 'AGENTS.md')), true);
  assert.equal(fs.existsSync(path.join(runDir, 'NODES.md')), true);
  assert.equal(fs.existsSync(path.join(runDir, 'bin/bsim')), true);
  assert.equal(fs.statSync(path.join(runDir, 'bin/bsim')).mode & 0o111, 0o111);
  assert.equal(fs.existsSync(path.join(runDir, 'work/market.template.md')), true);
  assert.equal(fs.existsSync(path.join(runDir, 'work/market.md')), false);
});

test('blank basis and assessment templates fail their gates', () => {
  const runDir = freshRun();
  const basis = runGate(runDir, 'basis');
  const assessment = runGate(runDir, 'assessment');
  assert.equal(basis.ok, false, 'an untouched Basis scaffold must not pass');
  assert.match(basis.errors.join('; '), /source_ref|B-\* row/i);
  assert.equal(assessment.ok, false, 'an untouched assessment scaffold must not pass');
  assert.match(assessment.errors.join('; '), /claim|D-\* row/i);
});

test('a filled Basis and a real D-* claim pass their gates', () => {
  const runDir = freshRun();
  writeBasis(runDir);
  writeAssessment(runDir);
  assert.equal(runGate(runDir, 'basis').ok, true, runGate(runDir, 'basis').errors.join('; '));
  assert.equal(runGate(runDir, 'assessment').ok, true, runGate(runDir, 'assessment').errors.join('; '));
});

test('final gate fails before a FINAL exists', () => {
  const runDir = freshRun();
  const result = runGate(runDir, 'final');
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

test('init refuses a missing BP file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'));
  assert.throws(
    () => initRun({ runDir: path.join(root, 'x'), bpPath: path.join(root, 'nope.md'), runType: 'quick_review' }),
    /BP not found/,
  );
});

test('init refuses a run directory that is not empty', () => {
  const runDir = freshRun();
  assert.throws(
    () => initRun({ runDir, bpPath: bp, runType: 'quick_review' }),
    /run directory is not empty/,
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

test('pev gate reads iterations numerically, not lexicographically', () => {
  const runDir = freshRun();
  writePevLane(runDir, 'pev/a', 2, 'pass');
  writePevLane(runDir, 'pev/a', 10, 'fail');
  const result = runGate(runDir, 'pev');
  assert.equal(result.ok, false, 'iter-10 must win over iter-2');
  assert.match(result.errors.join('; '), /iter-10/);
});

test('pev gate rejects an iteration name without a number', () => {
  const runDir = freshRun();
  writePevLane(runDir, 'pev/a', 'one', 'pass');
  const result = runGate(runDir, 'pev');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /invalid iteration|iter-one/i);
});

test('decision_review at candidates needs a candidate PEV-C lane', () => {
  const runDir = freshRun('decision_review');
  writePevLane(runDir, 'pev/a', 1, 'pass');
  mutateState(runDir, (state) => {
    state.phase = 'candidates';
  });
  writeCurrent(runDir, readState(runDir));
  const result = runGate(runDir, 'pev');
  assert.equal(result.ok, false, 'PEV-A alone must not satisfy the validated step');
  assert.match(result.errors.join('; '), /candidate|PEV-C/i);
});


test('structure gate rejects a Basis changed after freeze', () => {
  const runDir = freshRun();
  const digest = basisDigest(runDir);
  mutateState(runDir, (state) => {
    state.phase = 'simulated';
    state.basis_digest = digest;
  });
  writeCurrent(runDir, readState(runDir));
  assert.equal(runGate(runDir, 'structure').ok, true, runGate(runDir, 'structure').errors.join('; '));
  fs.appendFileSync(path.join(runDir, 'basis/BASIS.md'), '\nchanged\n');
  const result = runGate(runDir, 'structure');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /basis_digest|changed after freeze/i);
});

test('structure gate rejects a missing basis_digest after simulated', () => {
  const runDir = freshRun();
  mutateState(runDir, (state) => {
    state.phase = 'simulated';
    state.basis_digest = null;
  });
  writeCurrent(runDir, readState(runDir));
  const result = runGate(runDir, 'structure');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /basis_digest missing/);
});
