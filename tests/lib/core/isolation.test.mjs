import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { bsim } from '../../helpers/run.mjs';
import { BP } from '../../helpers/paths.mjs';

function twoCases() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-isolation-'));
  const a = path.join(root, 'case-a');
  const b = path.join(root, 'case-b');
  initRun({ runDir: a, bpPath: BP, runType: 'quick_review' });
  initRun({ runDir: b, bpPath: BP, runType: 'quick_review' });
  return { root, a, b };
}

test('a decision in one case does not move another case', () => {
  const { a, b } = twoCases();
  const beforeB = readState(b);
  const decided = bsim(['decide', a, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']);
  assert.equal(decided.status, 0, decided.stderr);
  const afterA = readState(a);
  const afterB = readState(b);
  assert.ok(afterA.revision > 0);
  assert.equal(afterB.revision, beforeB.revision);
  assert.equal(afterB.phase, 'intake');
  assert.equal(afterB.active_decision, null);

  const listed = bsim(['list', path.dirname(a)]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /case-a/);
  assert.match(listed.stdout, /case-b/);
});

test('BSIM_CASES selects one root and never scans a sibling root', () => {
  const { root } = twoCases();
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-isolation-other-'));
  initRun({ runDir: path.join(other, 'case-other'), bpPath: BP, runType: 'quick_review' });
  const listed = bsim(['list'], { BSIM_CASES: root });
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /case-a/);
  assert.match(listed.stdout, /case-b/);
  assert.doesNotMatch(listed.stdout, /case-other/);
});
