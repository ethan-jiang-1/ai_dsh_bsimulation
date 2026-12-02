import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readState, withLock } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { appendCheckLog } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { appendContained, writeAtomic } from '../../packages/bizsim-pack/src/lib/write.mjs';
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

test('restore and purge wait for a live writer lock', async () => {
  const runDir = initViaCli();
  const runId = readState(runDir).run_id;
  const archived = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' });
  assert.equal(archived.status, 0, archived.stderr);
  const archiveRoot = path.join(path.dirname(runDir), '.archive');
  const archivedName = fs.readdirSync(archiveRoot)
    .find((name) => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'));
  assert.ok(archivedName, 'archived bundle must exist');
  const archivedDir = path.join(archiveRoot, archivedName);

  // Restore must wait for a live writer lock on the archived bundle (fail closed when wait budget expires).
  const holder1 = hold(archivedDir, 1000);
  await holder1.held;
  const blockedRestore = bsim(['restore', archivedDir], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' });
  assert.notEqual(blockedRestore.status, 0, 'restore must refuse while another process holds the lock');
  assert.match(blockedRestore.stderr, /locked by another bsim process/);
  assert.equal(fs.existsSync(archivedDir), true, 'archived bundle must stay untouched while locked');
  await holder1.exited;

  const okRestore = bsim(['restore', archivedDir], { DSH_HOME: '' });
  assert.equal(okRestore.status, 0, okRestore.stderr);
  assert.equal(fs.existsSync(path.join(runDir, '.bsim.lock')), false, 'restored bundle must carry no lock');

  // Boundary: restore/purge on an active (non-archived) run must reject immediately
  // without acquiring or waiting on `.bsim.lock`.
  const activeHolder = hold(runDir, 1000);
  await activeHolder.held;
  const nonArchivedRestore = bsim(['restore', runDir], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' });
  assert.notEqual(nonArchivedRestore.status, 0);
  assert.match(nonArchivedRestore.stderr, /not an archived case/);
  const nonArchivedPurge = bsim(['purge', runDir, '--id', runId, '--yes'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' });
  assert.notEqual(nonArchivedPurge.status, 0);
  assert.match(nonArchivedPurge.stderr, /refusing to purge a non-archived case/);
  await activeHolder.exited;

  // Re-archive and verify purge also waits for a live writer lock.
  const archived2 = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' });
  assert.equal(archived2.status, 0, archived2.stderr);
  const archivedName2 = fs.readdirSync(archiveRoot)
    .find((name) => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'));
  const archivedDir2 = path.join(archiveRoot, archivedName2);

  const holder2 = hold(archivedDir2, 1000);
  await holder2.held;
  const blockedPurge = bsim(['purge', archivedDir2, '--id', runId, '--yes'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' });
  assert.notEqual(blockedPurge.status, 0, 'purge must refuse while another process holds the lock');
  assert.match(blockedPurge.stderr, /locked by another bsim process/);
  assert.equal(fs.existsSync(archivedDir2), true, 'archived bundle must not be deleted while locked');
  await holder2.exited;

  const okPurge = bsim(['purge', archivedDir2, '--id', runId, '--yes'], { DSH_HOME: '' });
  assert.equal(okPurge.status, 0, okPurge.stderr);
  assert.equal(fs.existsSync(archivedDir2), false);
});

test('a writer whose bundle was archived gets a readable refusal, not ENOENT', () => {
  const runDir = initViaCli();
  const archived = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' });
  assert.equal(archived.status, 0, archived.stderr);

  const lateDecide = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm'], { DSH_HOME: '' });
  assert.notEqual(lateDecide.status, 0);
  assert.match(lateDecide.stderr, /archived.*\.archive/i, `expected readable archive refusal, got: ${lateDecide.stderr}`);
  assert.doesNotMatch(lateDecide.stderr, /ENOENT/);

  const secondArchive = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' });
  assert.notEqual(secondArchive.status, 0);
  assert.match(secondArchive.stderr, /archived.*\.archive/i, `expected readable archive refusal on second archive, got: ${secondArchive.stderr}`);

  assert.throws(
    () => withLock(runDir, () => {}),
    (err) => /archived.*\.archive/i.test(err.message) && !/ENOENT/.test(err.message),
    'withLock on an archived path must report archived/.archive, not raw ENOENT',
  );

  // Boundary: a case that never existed still reports a normal missing error (not archived).
  const never = path.join(path.dirname(runDir), 'case-never-existed');
  const missingDecide = bsim(['decide', never, '--type', 'frame_run', '--option', 'confirm'], { DSH_HOME: '' });
  assert.notEqual(missingDecide.status, 0);
  assert.doesNotMatch(missingDecide.stderr, /archived/i);

  // Boundary: an existing directory missing state.json must report state.json missing,
  // not falsely claim it was archived just because a prior archive shares its basename.
  fs.mkdirSync(runDir, { recursive: true });
  try {
    assert.throws(() => readState(runDir), /state\.json missing/);
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true });
  }
});

test('unlocked and post-lock writers never recreate a ghost directory after archive', async () => {
  const runDir = initViaCli();

  // Prove writeTrace itself joins the writer lock on a live run.
  const traceHolder = hold(runDir, 1000);
  await traceHolder.held;
  const blockedTrace = bsim(['trace', runDir, '--write'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' });
  assert.notEqual(blockedTrace.status, 0, 'bsim trace --write must fail closed while locked');
  assert.match(blockedTrace.stderr, /locked by another bsim process/);
  assert.equal(fs.existsSync(path.join(runDir, 'TRACE.md')), false, 'blocked trace --write must not write TRACE.md');
  await traceHolder.exited;
  const okTrace = bsim(['trace', runDir, '--write'], { DSH_HOME: '' });
  assert.equal(okTrace.status, 0, okTrace.stderr);
  assert.equal(fs.existsSync(path.join(runDir, 'TRACE.md')), true);

  const archived = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' });
  assert.equal(archived.status, 0, archived.stderr);
  const archiveRoot = path.join(path.dirname(runDir), '.archive');
  const archivedName = fs.readdirSync(archiveRoot)
    .find((name) => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'));
  const archivedDir = path.join(archiveRoot, archivedName);

  assert.throws(() => appendCheckLog(runDir, 'advance:framed', false, 'late'), /archived|does not exist/i);
  assert.equal(fs.existsSync(runDir), false, 'appendCheckLog must not recreate archived runDir');

  assert.throws(() => writeAtomic(runDir, 'TRACE.md', 'late\n'), /archived|does not exist/i);
  assert.equal(fs.existsSync(runDir), false, 'writeAtomic must not recreate archived runDir');

  assert.throws(() => appendContained(runDir, 'journal.md', 'late\n'), /archived|does not exist/i);
  assert.equal(fs.existsSync(runDir), false, 'appendContained must not recreate archived runDir');

  const lateTrace = bsim(['trace', runDir, '--write'], { DSH_HOME: '' });
  assert.notEqual(lateTrace.status, 0);
  assert.equal(fs.existsSync(runDir), false, 'bsim trace --write must not recreate archived runDir');

  const restored = bsim(['restore', archivedDir], { DSH_HOME: '' });
  assert.equal(restored.status, 0, `restore after late writers failed: ${restored.stderr}`);
  assert.equal(fs.existsSync(path.join(runDir, 'state.json')), true);
});
