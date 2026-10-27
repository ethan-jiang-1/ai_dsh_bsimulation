import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.mjs';
import { appendPresentReceipt, makePresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.mjs';
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.mjs';
import { withHome } from '../../helpers/run.mjs';
import { BP } from '../../helpers/paths.mjs';

const bp = BP;
const SESSION = 'session-publish-0001';

function freshClosedRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-publish-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  mutateState(runDir, (state) => {
    state.phase = 'closed';
    state.status = 'closed_unpublished';
  });
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n', 'utf8');
  withHome(undefined, () => attachSession(runDir, SESSION));
  return runDir;
}

function writeSession(runDir, events) {
  const home = path.join(path.dirname(runDir), 'home');
  const dir = path.join(home, 'sessions', '--test--', SESSION);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'session.v4.jsonl'),
    `${events.map((event) => JSON.stringify(event)).join('\n')}\n`,
    'utf8',
  );
  return home;
}

function presentEvent(file) {
  return { type: 'deliverables/presented', data: { files: [{ path: file, description: 'brief' }] } };
}

function checkLog(runDir) {
  return fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8');
}

test('publishing requires a present record for FINAL', () => {
  const runDir = freshClosedRun();
  const home = writeSession(runDir, [presentEvent(path.join(runDir, 'deliverables/FINAL.md'))]);
  const state = withHome(home, () => publishRun(runDir));
  assert.equal(state.status, 'accepted_working_view');
  assert.match(checkLog(runDir), /\| publish \| PASS \|/);
  assert.doesNotMatch(checkLog(runDir), /\/Users\//);
  assert.doesNotMatch(checkLog(runDir), /deliverables\/FINAL\.md.*deliverables\/FINAL\.md/);
  assert.throws(() => withHome(home, () => publishRun(runDir)), /already accepted_working_view/);
});

test('a log without a present record fails and keeps status', () => {
  const runDir = freshClosedRun();
  const before = readState(runDir).status;
  const home = writeSession(runDir, []);
  assert.throws(() => withHome(home, () => publishRun(runDir)), /present/);
  assert.equal(readState(runDir).status, before);
  assert.match(checkLog(runDir), /\| publish \| FAIL \|/);
});

test('a present record for another file does not satisfy publish', () => {
  const runDir = freshClosedRun();
  const other = path.join(runDir, 'deliverables/OTHER.md');
  const home = writeSession(runDir, [presentEvent(other)]);
  assert.throws(() => withHome(home, () => publishRun(runDir)), /present/);
});

test('an unset DSH_HOME fails with an actionable message', () => {
  const runDir = freshClosedRun();
  const before = readState(runDir).status;
  assert.throws(
    () => withHome(undefined, () => publishRun(runDir)),
    /DSH_HOME/,
  );
  assert.equal(readState(runDir).status, before);
});

test('a relative present path is resolved against the run directory', () => {
  const runDir = freshClosedRun();
  const home = writeSession(runDir, [presentEvent('deliverables/FINAL.md')]);
  const state = withHome(home, () => publishRun(runDir));
  assert.equal(state.status, 'accepted_working_view');
});

test('a relative present path to another file still fails', () => {
  const runDir = freshClosedRun();
  const home = writeSession(runDir, [presentEvent('deliverables/OTHER.md')]);
  assert.throws(() => withHome(home, () => publishRun(runDir)), /present/);
});

test('publish refuses a run that is not closed', () => {
  const runDir = freshClosedRun();
  mutateState(runDir, (state) => {
    state.phase = 'reviewed';
  });
  assert.throws(() => publishRun(runDir), /phase is reviewed, expected closed/);
  assert.match(checkLog(runDir), /\| publish \| FAIL \|/);
});

test('publish refuses a closed run without FINAL', () => {
  const runDir = freshClosedRun();
  fs.rmSync(path.join(runDir, 'deliverables/FINAL.md'));
  assert.throws(() => publishRun(runDir), /FINAL\.md missing/);
  assert.match(checkLog(runDir), /\| publish \| FAIL \|/);
});

test('publish refuses without a linked session', () => {
  const runDir = freshClosedRun();
  mutateState(runDir, (state) => {
    state.session_id = null;
  });
  assert.throws(() => publishRun(runDir), /session_id not linked/);
});

test('publish refuses when the session log cannot be found', () => {
  const runDir = freshClosedRun();
  const home = writeSession(runDir, []);
  fs.rmSync(path.join(home, 'sessions', '--test--', SESSION, 'session.v4.jsonl'));
  assert.throws(() => withHome(home, () => publishRun(runDir)), /session log not found/);
});

test('publish refuses when the session log is unreadable', () => {
  const runDir = freshClosedRun();
  const home = writeSession(runDir, []);
  fs.writeFileSync(path.join(home, 'sessions', '--test--', SESSION, 'session.v4.jsonl.zstd'), Buffer.from('not zstd'));
  assert.throws(() => withHome(home, () => publishRun(runDir)), /session log unreadable/);
});

test('publish resolves a present path through a symlinked run dir', () => {
  const runDir = freshClosedRun();
  const link = path.join(path.dirname(runDir), 'link');
  fs.symlinkSync(runDir, link, 'dir');
  const realFinal = fs.realpathSync(path.join(runDir, 'deliverables/FINAL.md'));
  writeSession(link, [presentEvent(realFinal)]);
  const home = path.join(path.dirname(link), 'home');
  const state = withHome(home, () => publishRun(link));
  assert.equal(state.status, 'accepted_working_view');
});


test('a v10 closed run must be closed_unpublished before publish', () => {
  const runDir = freshClosedRun();
  mutateState(runDir, (state) => {
    state.status = 'draft_by_agent';
  });
  assert.throws(() => publishRun(runDir), /expected closed_unpublished/);
});

test('a receipt publishes a moved case when the original log is gone', () => {
  const runDir = freshClosedRun();
  const receipt = makePresentReceipt({
    sessionId: SESSION,
    seq: 3,
    callId: 'call-1',
    turn: 1,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
    pack: 'dsh-bizsim-pack@0.1.5',
  });
  appendPresentReceipt(runDir, receipt);
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-')), 'case-moved');
  fs.cpSync(runDir, moved, { recursive: true });
  const state = withHome(undefined, () => publishRun(moved));
  assert.equal(state.status, 'accepted_working_view');
  assert.match(checkLog(moved), /FINAL presented: deliverables\/FINAL\.md \(receipt\)/);
});

test('a moved case publishes with a receipt even under a different DSH home', () => {
  const runDir = freshClosedRun();
  appendPresentReceipt(runDir, makePresentReceipt({
    sessionId: SESSION,
    seq: 4,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
  }));
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-home-')), 'case-moved');
  fs.cpSync(runDir, moved, { recursive: true });
  const otherHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-other-home-'));
  const state = withHome(otherHome, () => publishRun(moved));
  assert.equal(state.status, 'accepted_working_view');
  assert.match(checkLog(moved), /\(receipt\)/);
});

test('a receipt for another session does not publish', () => {
  const runDir = freshClosedRun();
  appendPresentReceipt(runDir, makePresentReceipt({
    sessionId: 'session-other-0001',
    seq: 3,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
  }));
  assert.throws(() => withHome(undefined, () => publishRun(runDir)), /no matching receipt.*DSH_HOME is unset/);
  assert.equal(readState(runDir).status, 'closed_unpublished');
});
