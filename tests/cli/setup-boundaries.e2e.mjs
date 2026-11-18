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

test('an allowed --create creates the workspace before the profile check', () => {
  const base = tmp();
  const home = path.join(base, 'home');
  const workspace = path.join(base, 'project');
  const fakeDsh = path.join(base, 'fake-dsh');
  fs.writeFileSync(fakeDsh, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo 0.2.1-rc.2; exit 0; fi\nexit 0\n', 'utf8');
  fs.chmodSync(fakeDsh, 0o755);
  // The fake host passes the preflight but creates no profile: this isolates the
  // ordering under test (create after the preflight, before the profile check).
  const result = bsim(['setup', '--home', home, '--workspace', workspace, '--create', '--dsh', fakeDsh], { DSH_HOME: '', DSH_BIN: '' });
  assert.notEqual(result.status, 0);
  assert.ok(fs.existsSync(workspace), 'an allowed --create did not create the workspace');
});

test('a failed dsh preflight leaves no created workspace', () => {
  const base = tmp();
  const home = path.join(base, 'home');
  fs.mkdirSync(home);
  const workspace = path.join(base, 'new-project');
  const missing = path.join(base, 'no-such-dsh');
  const result = bsim(['setup', '--home', home, '--workspace', workspace, '--create', '--dsh', missing], { DSH_HOME: '' });
  assert.notEqual(result.status, 0);
  assert.equal(fs.existsSync(workspace), false, 'a failed preflight must not leave the created workspace');
});

