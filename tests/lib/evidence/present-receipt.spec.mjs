import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  appendPresentReceipt,
  caseRelativePath,
  findCaseRootForFile,
  findPresentReceipt,
  makePresentReceipt,
  readPresentReceipts,
} from '../../../packages/bizsim-pack/src/lib/present-receipt.mjs';
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { freshRun } from '../../helpers/run.mjs';

const SESSION = 'session-receipt-0001';

function caseWithSession() {
  const runDir = freshRun();
  mutateState(runDir, (state) => {
    state.session_id = SESSION;
  });
  return runDir;
}

test('a present receipt round-trips and matches its session and file', () => {
  const runDir = caseWithSession();
  const file = path.join(runDir, 'deliverables/FINAL.md');
  const row = makePresentReceipt({ sessionId: SESSION, seq: 7, callId: 'call-1', turn: 2, caseDir: runDir, file, pack: 'dsh-bizsim-pack@0.1.5' });
  appendPresentReceipt(runDir, row);
  const rows = readPresentReceipts(runDir);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].path, 'deliverables/FINAL.md');
  assert.equal(findPresentReceipt(runDir, SESSION, 'deliverables/FINAL.md').seq, 7);
  assert.equal(findPresentReceipt(runDir, 'session-other', 'deliverables/FINAL.md'), null);
  assert.equal(findPresentReceipt(runDir, SESSION, 'deliverables/OTHER.md'), null);
});

test('a receipt path cannot escape the case', () => {
  const runDir = caseWithSession();
  assert.equal(caseRelativePath(runDir, path.join(runDir, '..', 'outside.md')), null);
  assert.throws(() => makePresentReceipt({
    sessionId: SESSION,
    seq: 1,
    caseDir: runDir,
    file: path.join(runDir, '..', 'outside.md'),
  }), /outside the case/);
  appendPresentReceipt(runDir, { schema: 1, session_id: SESSION, seq: 2, path: '../outside.md' });
  assert.equal(findPresentReceipt(runDir, SESSION, 'deliverables/FINAL.md'), null);
});

test('a malformed receipt line is skipped, not fatal', () => {
  const runDir = caseWithSession();
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'logs/present.jsonl'), '{ not json\n{"schema":1,"session_id":"x","path":"a"}\n');
  assert.equal(readPresentReceipts(runDir).length, 1);
});

test('the case root is found by walking up from a presented file', () => {
  const runDir = caseWithSession();
  const file = path.join(runDir, 'deliverables/FINAL.md');
  assert.equal(findCaseRootForFile(file), runDir);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-outside-'));
  fs.writeFileSync(path.join(outside, 'state.json'), '{}');
  fs.writeFileSync(path.join(outside, 'RUN_RECORD.md'), '# record\n');
  assert.equal(findCaseRootForFile(path.join(outside, 'FINAL.md')), null);
});

test('an escaping receipt file is refused, not followed', () => {
  const runDir = caseWithSession();
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true });
  const outside = path.join(runDir, '..', `outside-receipt-${process.pid}.jsonl`);
  fs.writeFileSync(outside, '{"schema":1,"session_id":"session-other","path":"deliverables/FINAL.md"}\n');
  fs.symlinkSync(outside, path.join(runDir, 'logs/present.jsonl'));
  try {
    assert.throws(
      () => readPresentReceipts(runDir),
      (error) => /G18|contain|symlink/i.test(String(error.message)),
      'an escaping receipt file must be refused, not read',
    );
  } finally {
    fs.rmSync(outside, { force: true });
  }
});

