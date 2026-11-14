import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from '../helpers/paths.mjs';
import { bsim } from '../helpers/run.mjs';

function tmp() {
  return tempDir('bsim-setup-boundary-');
}

test('a refused --create leaves the protected root untouched', () => {
  const base = tmp();
  const home = path.join(base, 'home');
  fs.mkdirSync(home);
  const target = path.join(home, 'project');
  const result = bsim(['setup', '--home', home, '--workspace', target, '--create'], { DSH_HOME: '' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /inside the DSH home/);
  assert.equal(fs.existsSync(target), false, 'a refused setup created a directory inside the protected home');
  assert.deepEqual(fs.readdirSync(home), [], 'a refused setup wrote into the protected home');
});

test('an allowed --create still creates the workspace before install', () => {
  const base = tmp();
  const home = path.join(base, 'home');
  const workspace = path.join(base, 'project');
  const fakeDsh = path.join(base, 'fake-dsh');
  fs.writeFileSync(fakeDsh, '#!/bin/sh\nexit 1\n', 'utf8');
  fs.chmodSync(fakeDsh, 0o755);
  // The fake host fails after the workspace is accepted; this isolates the
  // ordering under test (create only after the boundary checks pass).
  const result = bsim(['setup', '--home', home, '--workspace', workspace, '--create', '--dsh', fakeDsh], { DSH_HOME: '' });
  assert.notEqual(result.status, 0);
  assert.ok(fs.existsSync(workspace), 'an allowed --create did not create the workspace');
});
