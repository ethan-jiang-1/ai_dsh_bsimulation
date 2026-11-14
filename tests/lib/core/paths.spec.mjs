import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { insidePath, assertCaseTarget } from '../../../packages/bizsim-pack/src/lib/paths.mjs';

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-path-'));
}

test('G17: containment is decided on segments, not a string prefix', () => {
  const root = scratch();
  const inside = path.join(root, 'a', 'b');
  const sibling = path.join(root, 'a', 'bc');
  fs.mkdirSync(inside, { recursive: true });
  fs.mkdirSync(sibling, { recursive: true });
  assert.equal(insidePath(inside, path.join(inside, 'c.md')), true);
  assert.equal(insidePath(inside, inside), true);
  assert.equal(insidePath(inside, path.join(sibling, 'c.md')), false, 'a sibling prefix is outside');
  assert.equal(insidePath(inside, path.join(inside, '..', 'escape.md')), false, 'a parent walk is outside');
  fs.rmSync(root, { recursive: true, force: true });
});

test('G18: a symlink that leaves the case root is outside', () => {
  const root = scratch();
  const caseDir = path.join(root, 'case');
  const outside = path.join(root, 'outside');
  fs.mkdirSync(caseDir);
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(caseDir, 'link'));
  assert.equal(insidePath(caseDir, path.join(caseDir, 'link', 'x.md')), false);
  fs.rmSync(root, { recursive: true, force: true });
});

test('G17: a run-set root is not a case target', () => {
  const root = scratch();
  const runs = path.join(root, 'runs');
  const leaf = path.join(runs, 'case-x');
  fs.mkdirSync(leaf, { recursive: true });
  assert.throws(() => assertCaseTarget(runs), /run-set|case leaf/);
  assert.equal(assertCaseTarget(leaf), path.resolve(leaf));
  fs.rmSync(root, { recursive: true, force: true });
});
