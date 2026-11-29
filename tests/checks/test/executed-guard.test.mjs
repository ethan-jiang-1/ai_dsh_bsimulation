import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../../helpers/paths.mjs';
import { executedTestSummary, writeCensus } from '../../../checks/test/lanes.mjs';

const RUNNER = path.join(ROOT, 'checks/test/run.mjs');

function makeRunnerFixture(suiteSource) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-executed-guard-'));
  fs.mkdirSync(path.join(root, 'checks/test'), { recursive: true });
  fs.mkdirSync(path.join(root, 'checks/report'), { recursive: true });
  fs.mkdirSync(path.join(root, 'tests/checks'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'checks/test/preload.mjs'), path.join(root, 'checks/test/preload.mjs'));
  fs.copyFileSync(path.join(ROOT, 'checks/test/home.mjs'), path.join(root, 'checks/test/home.mjs'));
  fs.copyFileSync(path.join(ROOT, 'checks/report/junit.mjs'), path.join(root, 'checks/report/junit.mjs'));
  fs.writeFileSync(path.join(root, 'tests/checks/sample.test.mjs'), suiteSource, 'utf8');
  writeCensus(root);
  return root;
}

test('executedTestSummary parses total, skipped, and executed testcase counts', () => {
  const xml = [
    '<testsuites tests="3" failures="0" time="0.1">',
    '<testsuite name="tests/a.spec.mjs" tests="3" failures="0" time="0.1">',
    '<testcase name="pass" classname="tests/a.spec.mjs" time="0.01"/>',
    '<testcase name="fail" classname="tests/a.spec.mjs" time="0.01"><failure message="boom">err</failure></testcase>',
    '<testcase name="skip" classname="tests/a.spec.mjs" time="0.01"><skipped/></testcase>',
    '</testsuite>',
    '</testsuites>',
  ].join('');
  assert.deepEqual(executedTestSummary(xml), { total: 3, skipped: 1, executed: 2 });
  assert.deepEqual(executedTestSummary('<testsuites tests="0" failures="0" time="0"/>'), { total: 0, skipped: 0, executed: 0 });
});

test('checks/test/run.mjs fails non-zero when a suite file executes zero tests', () => {
  const root = makeRunnerFixture('// empty suite with zero test() definitions\nexport const empty = true;\n');
  try {
    const res = spawnSync(process.execPath, [RUNNER, '--lane', 'checks'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    });
    assert.notEqual(res.status, 0, '0-test suite must never exit 0');
    assert.match(res.stderr, /executedTests === 0/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('checks/test/run.mjs fails non-zero when --test-name-pattern matches zero tests', () => {
  const root = makeRunnerFixture("import test from 'node:test';\ntest('real check', () => {});\n");
  try {
    const ok = spawnSync(process.execPath, [RUNNER, '--lane', 'checks'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /1 executed case\(s\)/);

    const zero = spawnSync(process.execPath, [RUNNER, '--lane', 'checks', '--test-name-pattern', 'NO_SUCH_TEST_CASE'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    });
    assert.notEqual(zero.status, 0, 'unmatched test filter executing 0 tests must never exit 0');
    assert.match(zero.stderr, /executedTests === 0/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('checks/test/run.mjs reports suite before() hook failure in JUnit and deletes stale JUnit XML', () => {
  const root = makeRunnerFixture(
    "import { describe, before, it } from 'node:test';\ndescribe('hook suite', () => { before(() => { throw new Error('hook boom'); }); it('leaf', () => {}); });\n",
  );
  try {
    const staleXml = path.join(root, 'runtime/reports/test/junit-checks.xml');
    fs.mkdirSync(path.dirname(staleXml), { recursive: true });
    fs.writeFileSync(staleXml, '<testsuites tests="99" failures="0"><testcase name="stale"/></testsuites>');

    const res = spawnSync(process.execPath, [RUNNER, '--lane', 'checks'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    });
    assert.notEqual(res.status, 0, 'suite hook failure must fail non-zero');
    const xml = fs.readFileSync(staleXml, 'utf8');
    assert.doesNotMatch(xml, /stale/);
    assert.match(xml, /failures="[^0]/);
    assert.match(xml, /hook boom|before hook/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
