import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyzeComplexity, checkComplexity } from '../../checks/gates/complexity.mjs';
import { ROOT } from '../helpers/run.mjs';

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cx-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const BUSY = [
  'export function busy(n) {',
  '  if (n > 0) { n += 1; }',
  '  if (n > 1) { n += 1; }',
  '  if (n > 2) { n += 1; }',
  '  if (n > 3) { n += 1; }',
  '  return n;',
  '}',
  '',
].join('\n');

test('a function over the budget fails the gate', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY);
  const result = checkComplexity(root, { files: ['busy.mjs'], budget: { max: 3, allow: {} } });
  assert.equal(result.ok, false);
  assert.deepEqual(result.errors, ['busy.mjs::busy: complexity 5 exceeds max 3']);
});

test('a matching allowlist entry keeps the gate green', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY);
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 3, allow: { 'busy.mjs::busy': 5 } },
  });
  assert.deepEqual(result, { ok: true, errors: [] });
});

test('an allowlist entry that grows past its budget fails', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY);
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 3, allow: { 'busy.mjs::busy': 4 } },
  });
  assert.match(result.errors.join('\n'), /exceeds allowlist 4/);
});

test('a stale allowlist entry fails', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY);
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 3, allow: { 'busy.mjs::gone': 10 } },
  });
  assert.match(result.errors.join('\n'), /does not match a function/);
});

test('an entry inside the max is reported as removable', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY);
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 10, allow: { 'busy.mjs::busy': 5 } },
  });
  assert.match(result.errors.join('\n'), /remove the allowlist entry/);
});

test('a nested anonymous function gets a stable enclosing key', () => {
  const root = tmp();
  fs.writeFileSync(
    path.join(root, 'outer.mjs'),
    'export function outer(xs) {\n  return xs.map((n) => {\n    if (n > 0) return 1;\n    if (n > 1) return 2;\n    return 0;\n  });\n}\n',
  );
  const rows = analyzeComplexity(root, { files: ['outer.mjs'] });
  const nested = rows.find((row) => !row.key.endsWith('::outer'));
  assert.equal(nested.key, 'outer.mjs::outer/anonymous#1');
  assert.equal(nested.complexity, 3);
});

test('the real product matches its budget', () => {
  const result = checkComplexity(ROOT);
  assert.deepEqual(result, { ok: true, errors: [] });
});
