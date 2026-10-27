import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readHeadlessAnswerBatch, readOperatorAnswerBatch } from '../../../packages/bizsim-pack/src/hitl/answers.mjs';

function runDir() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-hitl-'));
  const dir = path.join(root, 'run');
  fs.mkdirSync(path.join(dir, 'human'), { recursive: true });
  return dir;
}

function writePhase(dir, phase) {
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ phase }), 'utf8');
}

function writeAnswers(dir, body) {
  fs.writeFileSync(path.join(dir, 'human/ANSWERS.json'), JSON.stringify(body), 'utf8');
}

const questions = [
  {
    id: 'h0-frame',
    question: 'Confirm the frame',
    options: [{ label: 'Confirm' }, { label: 'Revise' }],
  },
];

test('headless HITL reads a complete operator answer batch', () => {
  const dir = runDir();
  writePhase(dir, 'intake');
  writeAnswers(dir, {
    schema: 1,
    operatorSupplied: true,
    answers: { 'h0-frame': { selected: ['Confirm'], custom: 'fixture' } },
  });
  assert.deepEqual(readHeadlessAnswerBatch(dir, questions), {
    answers: [{ id: 'h0-frame', selected: ['Confirm'], custom: 'fixture' }],
  });
});

test('headless HITL fails closed when the answer file is absent', () => {
  assert.equal(readOperatorAnswerBatch(runDir(), questions), null);
});

test('headless HITL refuses an answer file without operator provenance', () => {
  const dir = runDir();
  writeAnswers(dir, {
    schema: 1,
    operatorSupplied: false,
    answers: { 'h0-frame': { selected: ['Confirm'] } },
  });
  assert.equal(readOperatorAnswerBatch(dir, questions), null);
});

test('headless HITL fails closed on a missing question id', () => {
  const dir = runDir();
  writeAnswers(dir, { schema: 1, operatorSupplied: true, answers: {} });
  assert.equal(readOperatorAnswerBatch(dir, questions), null);
});

test('headless HITL fails closed on an unknown option', () => {
  const dir = runDir();
  writeAnswers(dir, {
    schema: 1,
    operatorSupplied: true,
    answers: { 'h0-frame': { selected: ['Not an option'] } },
  });
  assert.equal(readOperatorAnswerBatch(dir, questions), null);
});


test('headless HITL does not answer after the H0 window', () => {
  const dir = runDir();
  writePhase(dir, 'reviewed');
  writeAnswers(dir, {
    schema: 1,
    operatorSupplied: true,
    answers: { 'h0-frame': { selected: ['Confirm'] } },
  });
  assert.equal(readHeadlessAnswerBatch(dir, questions), null);
  assert.ok(readOperatorAnswerBatch(dir, questions));
});

test('headless HITL fails closed on an unparseable answer file', () => {
  const dir = runDir();
  fs.writeFileSync(path.join(dir, 'human/ANSWERS.json'), '{not json', 'utf8');
  assert.equal(readOperatorAnswerBatch(dir, questions), null);
});

test('headless HITL fails closed on an unreadable run state', () => {
  const dir = runDir();
  fs.writeFileSync(path.join(dir, 'state.json'), '{not json', 'utf8');
  writeAnswers(dir, {
    schema: 1,
    operatorSupplied: true,
    answers: { 'h0-frame': { selected: ['Confirm'] } },
  });
  // The phase cannot be proven, so the H0 window cannot be proven either.
  assert.equal(readHeadlessAnswerBatch(dir, questions), null);
  assert.ok(readOperatorAnswerBatch(dir, questions), 'the operator batch itself stays readable');
});
