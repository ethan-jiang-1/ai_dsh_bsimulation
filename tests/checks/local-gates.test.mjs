import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runAllGates } from '../../checks/gates/index.mjs';
import { ROOT } from '../helpers/paths.mjs';

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function executable(rel) {
  return (fs.statSync(path.join(ROOT, rel)).mode & 0o100) !== 0;
}

test('the pre-commit hook is tiered and the pre-push hook is full', () => {
  const pre = read('dev/hooks/pre-commit');
  assert.match(pre, /git diff --cached/, 'pre-commit must look at the staged set');
  assert.match(pre, /pnpm verify:fast/, 'docs-only commits use the fast verify');
  assert.match(pre, /pnpm verify\n/, 'code commits use the full verify');
  assert.match(pre, /pnpm test/, 'code commits run the test suite');
  assert.equal(executable('dev/hooks/pre-commit'), true);

  const push = read('dev/hooks/pre-push');
  assert.match(push, /pnpm verify/);
  assert.match(push, /pnpm test/);
  assert.equal(executable('dev/hooks/pre-push'), true);
});

test('verify:fast skips the pack gates but the full gate does not', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(String(pkg.scripts['verify:fast'] ?? ''), /--skip-pack/);

  const gates = [
    ['alpha', () => ({ ok: true, errors: [] })],
    ['pack-install', () => ({ ok: false, errors: ['should be skipped'] })],
  ];
  const fast = runAllGates(ROOT, gates, { skip: ['pack-install'] });
  assert.deepEqual(fast.results.map((gate) => gate.name), ['alpha']);
  assert.deepEqual(fast.skipped, ['pack-install']);
  assert.equal(fast.ok, true);

  const full = runAllGates(ROOT, gates, {});
  assert.deepEqual(full.results.map((gate) => gate.name), ['alpha', 'pack-install']);
  assert.equal(full.ok, false);
});

test('the install gate reuses a fresh verify report instead of running twice', () => {
  const testFile = read('tests/checks/install-gate.test.mjs');
  assert.match(testFile, /runtime\/reports\/verify\/latest\.json/, 'the test reads verify evidence');
  assert.match(testFile, /freshGate/, 'the test has a fresh-report reuse path');
  assert.match(testFile, /checkPackInstall/, 'the test still runs the real gate without a fresh report');
  assert.match(read('checks/README.md'), /reuse/i, 'the checks README names the reuse');
  assert.doesNotMatch(read('tests/README.md'), /does not re-run it/, 'the README must not claim the install is skipped entirely');
});
