import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { CLI, ROOT, bsim, initViaCli } from '../helpers/run.mjs';

const HOLDER = path.join(ROOT, 'tests/fixtures/lock-holder.mjs');
const HOLD_MS = 3200;

/** Start the holder and resolve once it actually owns the lock. */
function hold(runDir, holdMs = HOLD_MS) {
  const child = spawn(process.execPath, [HOLDER, runDir, String(holdMs)], {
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

test('concurrent bind writers leave exactly one owner', async () => {
  const runDir = initViaCli();
  // Both writers read the unbound state while the lock is held; the second
  // must then refuse from inside the locked mutation, not from the fast check.
  const holder = hold(runDir, 600);
  await holder.held;
  const writer = (id) => {
    const child = spawn(process.execPath, [CLI, 'session', runDir, '--id', id], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, DSH_HOME: '' },
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const done = new Promise((resolve) => child.on('close', (status) => resolve({ status, stderr })));
    return done;
  };
  const results = await Promise.all([writer('session-race-a'), writer('session-race-b')]);
  await holder.exited;
  const won = results.filter((result) => result.status === 0);
  const lost = results.filter((result) => result.status !== 0);
  assert.equal(won.length, 1, JSON.stringify(results));
  assert.equal(lost.length, 1, JSON.stringify(results));
  assert.match(lost[0].stderr, /already linked to session-race-/);
  assert.match(readState(runDir).session_id, /^session-race-[ab]$/);
});

/**
 * The lock's wait budget must be deployable, because a healthy peer can hold the
 * lock longer than any fixed default. Before this existed the budget was the
 * constant 2000ms, so a 2500ms hold made BOTH writers fail — zero owners where
 * the contract requires exactly one. BUG-322.
 */
test('a lock-wait budget wider than the hold still yields exactly one owner', async () => {
  const runDir = initViaCli();
  const holder = hold(runDir, 2500);
  await holder.held;
  const writer = (id) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, 'session', runDir, '--id', id], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, DSH_HOME: '', BSIM_LOCK_WAIT_MS: '8000' },
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (status) => resolve({ status, stderr }));
  });
  const results = await Promise.all([writer('session-race-a'), writer('session-race-b')]);
  await holder.exited;
  const won = results.filter((result) => result.status === 0);
  assert.equal(won.length, 1, `exactly one writer must own the run: ${JSON.stringify(results)}`);
  assert.match(readState(runDir).session_id, /^session-race-[ab]$/);
});

test('an invalid lock-wait budget fails closed instead of waiting forever', () => {
  const runDir = initViaCli();
  const result = bsim(['session', runDir, '--id', 'session-budget-01'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: 'soon' });
  assert.notEqual(result.status, 0, 'a non-numeric budget must be refused');
  assert.match(result.stderr, /BSIM_LOCK_WAIT_MS/);
});

test('archive waits for a live writer lock and never moves a bundle under it', async () => {
  const runDir = initViaCli();
  const holder = hold(runDir);
  await holder.held;

  // The archive must join the writer's lock, not sample it and move on: moving
  // the bundle inside a writer's commit splits one state transition in half.
  const archived = bsim(['archive', runDir, '--yes'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '8000' });
  await holder.exited;

  assert.equal(archived.status, 0, archived.stderr);
  assert.equal(fs.existsSync(runDir), false, 'the case must move only after the writer released');
  const archiveRoot = path.join(path.dirname(runDir), '.archive');
  const moved = fs.readdirSync(archiveRoot)
    .filter((name) => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'));
  assert.equal(moved.length, 1, `expected one archived bundle, got ${JSON.stringify(moved)}`);
  assert.equal(
    fs.existsSync(path.join(archiveRoot, moved[0], '.bsim.lock')),
    false,
    'the lock travelled with the bundle and would lock the archived case forever',
  );
});
