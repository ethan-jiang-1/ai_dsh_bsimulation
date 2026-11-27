/**
 * Test-only preload: every test process gets its own empty DSH home.
 *
 * Node's test runner propagates `--import` to each test file's child process,
 * so each file calls this module once, creates one temp home, and removes it on
 * exit. Nothing here is product code; `pnpm test` is the only supported entry.
 *
 * The preload overrides `DSH_HOME` unconditionally. A test that needs a
 * specific home passes it explicitly (`withHome(home, fn)` or an env override
 * on a spawned CLI); an explicit value wins for that call, and the preload's
 * home is restored afterwards.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { TEST_HOME_ENV } from './home.mjs';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-test-home-'));
process.env.DSH_HOME = home;
process.env[TEST_HOME_ENV] = home;
// A suite must never read the developer's default home or ambient model keys.
// Credential inheritance is a product behavior with its own test, which opts
// back in explicitly.
process.env.BSIM_INHERIT_CREDENTIALS = '0';
for (const key of Object.keys(process.env)) {
  if (key.endsWith('_API_KEY')) delete process.env[key];
}

process.on('exit', () => {
  try {
    fs.rmSync(home, { recursive: true, force: true });
  } catch {
    /* a leaked temp dir is harmless; the OS reclaims it */
  }
});
