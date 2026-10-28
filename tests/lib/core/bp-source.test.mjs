import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { BP } from '../../helpers/paths.mjs';

function freshRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bp-source-'));
  return { root, runDir: path.join(root, 'case') };
}

function noteText(runDir) {
  return fs.readFileSync(path.join(runDir, 'input/BP.source.json'), 'utf8');
}

function note(runDir) {
  return JSON.parse(noteText(runDir));
}

test('init records the BP basename, digest, and capture time', () => {
  const { runDir } = freshRun();
  const state = initRun({ runDir, bpPath: BP, runType: 'quick_review' });
  const source = note(runDir);
  assert.equal(source.schema, 1);
  assert.equal(source.name, path.basename(BP));
  assert.equal(source.sha256, state.bp_sha256);
  assert.match(source.captured_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
});

test('the provenance note never carries the source directory', () => {
  const { runDir } = freshRun();
  initRun({ runDir, bpPath: BP, runType: 'quick_review' });
  const text = noteText(runDir);
  assert.equal(text.includes(path.dirname(BP)), false);
  assert.equal(text.includes(path.sep), false, 'the note holds a basename, not a path');
  assert.equal(note(runDir).name, path.basename(BP));
});

test('a case without the note stays valid for status and the structure gate', () => {
  const { runDir } = freshRun();
  initRun({ runDir, bpPath: BP, runType: 'quick_review' });
  fs.rmSync(path.join(runDir, 'input/BP.source.json'));
  assert.equal(readState(runDir).run_id, path.basename(runDir));
  const structure = runGate(runDir, 'structure');
  assert.equal(structure.ok, true, structure.errors.join('; '));
});
