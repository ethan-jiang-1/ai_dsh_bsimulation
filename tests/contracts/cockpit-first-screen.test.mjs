import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const BUNDLE = path.join(ROOT, 'packages/bizsim-pack/src/client/client.js');

/** D88: the new-simulation first screen states the task before any field. */
test('the first screen keeps the D88 task statement in both locales', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  for (const key of ['new.guide', 'new.guideDesc', 'new.nonGoals', 'new.needQuestion', 'new.needBp']) {
    const occurrences = source.split(`'${key}'`).length - 1;
    assert.ok(occurrences >= 2, `${key} must be defined for zh and en (found ${occurrences})`);
  }
});

test('a blocked submit names the missing input instead of only disabling', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  assert.match(source, /new\.missing/);
});

test('the entry offers a workspace step without dropping the statement', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  // The onboarding control must exist as a distinct affordance, not replace the form.
  assert.match(source, /workspaces\.create/);
  assert.match(source, /new\.guide/);
});
