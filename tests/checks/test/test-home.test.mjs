import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { isAmbientHome, TEST_HOME_ENV } from '../../../checks/test/home.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// The pure cases are the negative fixture: they prove the predicate can go red
// without touching the machine's real home.
test('only the global ~/.dsh is ambient', () => {
  const user = path.join(os.tmpdir(), 'bsim-fake-user');
  assert.equal(isAmbientHome(path.join(user, '.dsh'), user), true);
  assert.equal(isAmbientHome(path.join(user, 'dsh-dev'), user), false);
  assert.equal(isAmbientHome(path.join(user, 'runtime', 'harness-home'), user), false);
  assert.equal(isAmbientHome('', user), false);
  assert.equal(isAmbientHome(undefined, user), false);
});

test('a test process never runs against the developer global home', () => {
  const home = process.env.DSH_HOME;
  assert.equal(
    isAmbientHome(home),
    false,
    `DSH_HOME=${home} is the developer global home; run \`pnpm test\` (the runner creates a temp home) or set an isolated DSH_HOME`,
  );
  const marker = process.env[TEST_HOME_ENV];
  if (marker) {
    assert.equal(
      path.resolve(marker),
      path.resolve(home ?? ''),
      'BSIM_TEST_HOME must name the same home as DSH_HOME, not a second one',
    );
  }
  const child = spawnSync(
    process.execPath,
    ['--import', './checks/test/preload.mjs', '-e', 'process.stdout.write(String(process.env.OPENROUTER_API_KEY ?? ""))'],
    { cwd: REPO_ROOT, env: { ...process.env, OPENROUTER_API_KEY: 'sk-ambient-leak' }, encoding: 'utf8' },
  );
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stdout, '', 'preload must scrub ambient *_API_KEY variables for hermetic keyless suites');
});
