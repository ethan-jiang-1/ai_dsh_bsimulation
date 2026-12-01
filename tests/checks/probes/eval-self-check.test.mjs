import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
