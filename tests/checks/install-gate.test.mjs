import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkPackInstall } from '../../checks/release/install.mjs';
import { ROOT } from '../helpers/paths.mjs';

const MAX_AGE_MS = 30 * 60 * 1000;

function currentTree() {
  try {
    return execFileSync('git', ['write-tree'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** A passing pack-install result for the same staged tree, written by verify. */
function freshGate() {
  const file = path.join(ROOT, 'runtime/reports/verify/latest.json');
  if (!fs.existsSync(file)) return null;
  let report;
  try {
    report = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  if (!report.ok || !report.tree || report.tree !== currentTree()) return null;
  if (Date.now() - Date.parse(report.finishedAt) > MAX_AGE_MS) return null;
  const gate = (report.gates ?? []).find((entry) => entry.name === 'pack-install');
  return gate?.ok ? gate : null;
}

test('the install gate packs, installs, and composes the tarball and standalone profiles', () => {
  // The full local/pre-push path runs verify first; reuse that result for the
  // same staged tree instead of paying for the same tarball install twice. A
  // run without a fresh report still executes the real gate.
  const cached = freshGate();
  if (cached) {
    assert.match(String(cached.detail), /profile smoke: PASS/);
    assert.match(String(cached.detail), /standalone smoke: PASS/);
    return;
  }
  const result = checkPackInstall(ROOT);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.match(result.detail, /profile smoke: PASS/);
  assert.match(result.detail, /standalone smoke: PASS/);
});
