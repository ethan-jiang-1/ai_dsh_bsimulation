import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../../helpers/paths.mjs';

const RUNNER = path.join(ROOT, 'probes/eval/run.mjs');

// The keyless self-check is the only eval entry that needs no credentials, so a
// silent hang there costs an explorer a whole session with no verdict. Two runs
// on 2026-12-01 produced no output at all; the budget flag turns that into a
// loud failure. This test judges the two properties a caller depends on: the
// process always terminates inside its budget, and it always says which of the
// two outcomes happened.
test('self-check reaches a verdict inside its budget', () => {
  const budgetMs = 8000;
  const started = Date.now();
  const res = spawnSync(process.execPath, [RUNNER, '--self-check', '--self-check-timeout', String(budgetMs)], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: budgetMs + 60000,
  });
  const elapsed = Date.now() - started;
  const output = `${res.stdout ?? ''}${res.stderr ?? ''}`;

  assert.equal(res.error, undefined, `the run must terminate on its own: ${res.error?.message ?? ''}`);
  assert.ok(elapsed < budgetMs + 60000, `the run must not outlive its budget (elapsed ${elapsed}ms)`);
  const passed = /self-check PASS: \d+ slices/.test(output);
  const timedOut = /self-check exceeded \d+ms; the run is stuck \(no verdict\)/.test(output);
  assert.ok(
    passed || timedOut,
    `the run must report PASS or a stuck verdict, got: ${output.slice(0, 400) || '(no output)'}`,
  );
  // A stuck run is a failure even though it is now visible; only PASS exits 0.
  assert.equal(res.status === 0, passed, `exit code must track the verdict (status ${res.status}, passed ${passed})`);
});

test('self-check still lists cases without a model or credentials', () => {
  const res = spawnSync(process.execPath, [RUNNER, '--list'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /^evalSetSha: [0-9a-f]{12}/m);
  assert.match(res.stdout, /^slices: \d+$/m);
});

// The contract is isolation, not the watchdog: the keyless self-check must not read
// the caller's session store. A poisoned ambient home proves it in one run — the
// slices are throwaway, so a home full of other people's logs must be invisible.
test('a populated ambient DSH_HOME does not slow the self-check down', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-poison-home-'));
  try {
    const group = path.join(home, 'sessions', '--poison--', 'session-00000000-0000-4000-8000-000000000000');
    fs.mkdirSync(group, { recursive: true });
    // 8 MB of zstd-framed-ish noise: enough that decompressing it would dominate the run.
    fs.writeFileSync(path.join(group, 'session.v4.jsonl.zstd'), Buffer.alloc(8 * 1024 * 1024, 0x28));
    const started = Date.now();
    const res = spawnSync(process.execPath, [RUNNER, '--self-check', '--self-check-timeout', '90000'], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 150000,
      env: { ...process.env, DSH_HOME: home },
    });
    const elapsed = Date.now() - started;
    const output = `${res.stdout ?? ''}${res.stderr ?? ''}`;
    assert.equal(res.status, 0, `the self-check must not depend on the ambient home: ${output.slice(-400)}`);
    assert.match(output, /self-check PASS: \d+ slices/);
    assert.match(output, /\[self-check\] isolated DSH_HOME /, 'the run must announce the home it isolated');
    assert.ok(elapsed < 120000, `a poisoned ambient home must not cost the run its budget (elapsed ${elapsed}ms)`);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
