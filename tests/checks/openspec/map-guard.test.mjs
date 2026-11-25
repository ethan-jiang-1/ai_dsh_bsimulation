import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAP_SUITES, assertDocMapsGreen, mapGuardPlan } from '../../../tools/openspec/map-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

test('the guard names the two map suites and both exist', () => {
  const plan = mapGuardPlan();
  assert.equal(plan.command, process.execPath);
  assert.deepEqual(plan.args.slice(0, 1), ['--test']);
  assert.deepEqual(plan.args.slice(1), MAP_SUITES);
  for (const suite of MAP_SUITES) {
    assert.ok(fs.existsSync(path.join(ROOT, suite)), `${suite} must exist`);
  }
});

test('a stale map refuses the archive with the offending line and the fix', () => {
  const run = () => ({
    status: 1,
    stdout: '✖ the src map names every source module\n  modules missing from packages/bizsim-pack/src/README.md: lib/new.mjs',
    stderr: '',
  });
  assert.throws(
    () => assertDocMapsGreen({ root: ROOT, run }),
    (error) => {
      assert.match(error.message, /cannot archive: the doc maps are stale/);
      assert.match(error.message, /pnpm test:spec/);
      assert.match(error.message, /lib\/new\.mjs/, 'the failing map line is quoted');
      return true;
    },
  );
});

test('a green map passes through the child status', () => {
  const run = () => ({ status: 0, stdout: '# pass 120', stderr: '' });
  assert.equal(assertDocMapsGreen({ root: ROOT, run }).status, 0);
});

test('a missing suite is named, not silently skipped', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'map-guard-'));
  try {
    assert.throws(
      () => assertDocMapsGreen({ root: empty, run: () => ({ status: 0 }) }),
      /doc-map suite tests\/contracts\/doc-structure\.spec\.mjs is missing/,
    );
  } finally {
    fs.rmSync(empty, { recursive: true, force: true });
  }
});

test('the archive CLI runs the guard before it renames the change', () => {
  const source = fs.readFileSync(path.join(ROOT, 'tools/openspec/archive-change.mjs'), 'utf8');
  const guard = source.indexOf('assertDocMapsGreen({ root })');
  const rename = source.indexOf('const result = closeout(root, {');
  assert.ok(guard > 0, 'archive-change must call the map guard');
  assert.ok(rename > guard, 'the guard must run before closeout/archive');
});
