import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { newState, validateState, withLock } from '../../../packages/bizsim-pack/src/lib/state.mjs';

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-lock-internals-'));
}

function patchFs(overrides) {
  const saved = new Map();
  for (const [key, value] of Object.entries(overrides)) {
    saved.set(key, fs[key]);
    fs[key] = value;
  }
  return () => {
    for (const [key, value] of saved) fs[key] = value;
  };
}

/** Make the deadline pass after one wait, without sleeping. */
function patchNow() {
  const original = Date.now;
  const values = [0, 1000, 5000];
  let index = 0;
  Date.now = () => original() + values[Math.min(index++, values.length - 1)];
  return () => { Date.now = original; };
}

test('newState rejects an unknown run type', () => {
  assert.throws(() => newState({ runId: 'x', runType: 'bogus', bpSha256: 'e'.repeat(64) }), /invalid run type/);
});

test('validateState rejects an unversioned agent pack and a malformed behavior digest', () => {
  const state = newState({ runId: 'x', runType: 'quick_review', bpSha256: 'e'.repeat(64) });
  assert.throws(
    () => validateState({ ...state, run_schema_version: 10, agent_pack: null }),
    /agent_pack must name/,
  );
  assert.throws(
    () => validateState({ ...state, agent_pack: { ...state.agent_pack, behaviorDigest: 'nope' } }),
    /behaviorDigest must be 64 hex/,
  );
});

test('a dead claim is cleared and the lock is acquired', () => {
  const dir = tempDir();
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock.reclaim'), '999999\n');
    let ran = false;
    withLock(dir, () => { ran = true; });
    assert.equal(ran, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a live claim waits until the deadline', () => {
  const dir = tempDir();
  const restoreNow = patchNow();
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock.reclaim'), `${process.pid}\n`);
    assert.throws(() => withLock(dir, () => {}), /locked by another bsim process/);
  } finally {
    restoreNow();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('an unreadable claim is treated as live and waits', () => {
  const dir = tempDir();
  const restoreNow = patchNow();
  try {
    fs.mkdirSync(path.join(dir, '.bsim.lock.reclaim'));
    assert.throws(() => withLock(dir, () => {}), /locked by another bsim process/);
  } finally {
    restoreNow();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a claim EEXIST during reclaim is cleared and retried', () => {
  const dir = tempDir();
  const restoreNow = patchNow();
  const restoreFs = patchFs({
    openSync: () => { throw Object.assign(new Error('EEXIST'), { code: 'EEXIST' }); },
  });
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n');
    assert.throws(() => withLock(dir, () => {}), /locked by another bsim process/);
  } finally {
    restoreFs();
    restoreNow();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a non-EEXIST claim open error surfaces', () => {
  const dir = tempDir();
  const restoreFs = patchFs({
    openSync: () => { throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); },
  });
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n');
    assert.throws(() => withLock(dir, () => {}), /EACCES/);
  } finally {
    restoreFs();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a missing lock during reclaim retries', () => {
  const dir = tempDir();
  const restoreNow = patchNow();
  const restoreFs = patchFs({
    linkSync: () => { throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); },
  });
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n');
    assert.throws(() => withLock(dir, () => {}), /locked by another bsim process/);
  } finally {
    restoreFs();
    restoreNow();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a replaced lock is restored and reclaimed', () => {
  const dir = tempDir();
  const restoreNow = patchNow();
  const original = fs.linkSync;
  const restoreFs = patchFs({
    linkSync: (from, to) => {
      const result = original(from, to);
      if (String(to).includes('.stale-')) fs.writeFileSync(to, '0:foreign\n');
      return result;
    },
  });
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n');
    assert.throws(() => withLock(dir, () => {}), /locked by another bsim process/);
  } finally {
    restoreFs();
    restoreNow();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a claim appearing after acquisition gives the lock back', () => {
  const dir = tempDir();
  const restoreNow = patchNow();
  const originalWrite = fs.writeFileSync;
  const originalExists = fs.existsSync;
  let acquired = false;
  const restoreFs = patchFs({
    writeFileSync: (file, ...args) => {
      const result = originalWrite(file, ...args);
      if (String(file).endsWith('.bsim.lock')) acquired = true;
      return result;
    },
    existsSync: (file) => (String(file).endsWith('.bsim.lock.reclaim') ? acquired : originalExists(file)),
  });
  try {
    assert.throws(() => withLock(dir, () => {}), /locked by another bsim process/);
  } finally {
    restoreFs();
    restoreNow();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
