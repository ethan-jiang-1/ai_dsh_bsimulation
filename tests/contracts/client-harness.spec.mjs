import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

const FILES = [
  'tests/contracts/cockpit-client.spec.mjs',
  'tests/contracts/cockpit-client-store.spec.mjs',
  'tests/contracts/cockpit-client-interactions.spec.mjs',
  'tests/contracts/cockpit-client-surfaces.spec.mjs',
  'tests/contracts/cockpit-documents.spec.mjs',
  'tests/contracts/cockpit-shell.spec.mjs',
  'tests/contracts/cockpit-surface.spec.mjs',
  'tests/contracts/cockpit-settings-client.spec.mjs',
];

test('every client contract suite imports the shared harness', () => {
  for (const rel of FILES) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(
      text,
      /from '\.\.\/helpers\/client-bundle\.mjs'/,
      `${rel} must import the shared client harness`,
    );
    assert.doesNotMatch(
      text,
      /^function (?:loadBundle|textOf)\b/m,
      `${rel} must not define a local loader or text extractor; use tests/helpers/client-bundle.mjs`,
    );
  }
});

test('the shared harness exports the loader and the extractor', () => {
  const text = fs.readFileSync(path.join(root, 'tests/helpers/client-bundle.mjs'), 'utf8');
  assert.match(text, /export function loadClientBundle/);
  assert.match(text, /import \{ apply, inject \}/, 'the harness imports the real module');
  assert.doesNotMatch(text, /new Function\(/, 'the harness must not evaluate the bundle text');
  assert.match(text, /export function textOf/);
  assert.doesNotMatch(text, /proves rendering/i, 'the harness is not a rendering proof');
});
