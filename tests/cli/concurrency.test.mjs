import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { ROOT, bsim, initViaCli } from '../helpers/run.mjs';

const HOLDER = path.join(ROOT, 'tests/fixtures/lock-holder.mjs');
const HOLD_MS = 3200;

/** Start the holder and resolve once it actually owns the lock. */
function hold(runDir) {
  const child = spawn(process.execPath, [HOLDER, runDir, String(HOLD_MS)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  const held = new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      out += chunk;
      if (out.includes('held')) resolve();
    });
    child.on('error', reject);
  });
  const exited = new Promise((resolve, reject) => {
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`lock holder exited ${code}`));
    });
  });
  return { held, exited };
}

test('a held lock fails a second writer closed, then the writer proceeds', async () => {
  const runDir = initViaCli();
  const before = readState(runDir);
  const holder = hold(runDir);
  await holder.held;

  // `session` mutates state without evaluating gates, so the lock is the only
  // thing that can stop it.
  const link = ['session', runDir, '--id', 'session-lock-0001'];
  const blocked = bsim(link, { DSH_HOME: '' });
  assert.notEqual(blocked.status, 0, 'a held lock must fail the writer');
  assert.match(blocked.stderr, /locked by another bsim process/);
  const during = readState(runDir);
  assert.equal(during.revision, before.revision, 'a failed writer must not bump the revision');
  assert.equal(during.session_id, null);

  await holder.exited;
  const passed = bsim(link, { DSH_HOME: '' });
  assert.equal(passed.status, 0, passed.stderr);
  const after = readState(runDir);
  assert.equal(after.session_id, 'session-lock-0001');
  assert.equal(after.revision, before.revision + 1, 'exactly one accepted write');
});
