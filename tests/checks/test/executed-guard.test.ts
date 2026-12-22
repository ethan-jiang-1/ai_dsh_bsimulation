import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/paths.ts'
import { executedTestSummary } from '../../../checks/test/lanes.ts'

const RUNNER = path.join(ROOT, 'checks/test/run.ts')

function makeRunnerFixture(suiteSource: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-executed-guard-'))
  fs.mkdirSync(path.join(root, 'checks/test'), { recursive: true })
  fs.mkdirSync(path.join(root, 'checks/report'), { recursive: true })
  fs.mkdirSync(path.join(root, 'tests/checks'), { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'checks/test/preload.ts'), path.join(root, 'checks/test/preload.ts'))
  fs.copyFileSync(path.join(ROOT, 'checks/test/home.ts'), path.join(root, 'checks/test/home.ts'))
  fs.copyFileSync(path.join(ROOT, 'checks/report/junit.ts'), path.join(root, 'checks/report/junit.ts'))
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(root, 'node_modules'), 'dir')
  fs.writeFileSync(
    path.join(root, 'vitest.config.ts'),
    "import { defineConfig } from 'vitest/config'\nexport default defineConfig({ test: { projects: [{ test: { name: 'node', include: ['tests/**/*.test.ts'], environment: 'node' } }] } })\n",
  )
  fs.writeFileSync(path.join(root, 'tests/checks/sample.test.ts'), suiteSource, 'utf8')
  return root
}

test('executedTestSummary parses total, skipped, and executed testcase counts', () => {
  const xml = [
    '<testsuites tests="3" failures="0" time="0.1">',
    '<testsuite name="tests/a.spec.ts" tests="3" failures="0" time="0.1">',
    '<testcase name="pass" classname="tests/a.spec.ts" time="0.01"/>',
    '<testcase name="fail" classname="tests/a.spec.ts" time="0.01"><failure message="boom">err</failure></testcase>',
    '<testcase name="skip" classname="tests/a.spec.ts" time="0.01"><skipped/></testcase>',
    '</testsuite>',
    '</testsuites>',
  ].join('')
  assert.deepEqual(executedTestSummary(xml), { total: 3, skipped: 1, executed: 2 })
  assert.deepEqual(executedTestSummary('<testsuites tests="0" failures="0" time="0"/>'), { total: 0, skipped: 0, executed: 0 })
})

test('checks/test/run.ts fails non-zero when a suite file executes zero tests', () => {
  const root = makeRunnerFixture("import { test } from 'vitest';\nvoid test;\nexport const empty = true;\n")
  try {
    const res = spawnSync(process.execPath, [RUNNER, '--lane', 'checks'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    })
    assert.notEqual(res.status, 0, '0-test suite must never exit 0')
    assert.match(res.stderr, /No test suite found|executedTests === 0/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checks/test/run.ts fails non-zero when --test-name-pattern matches zero tests', () => {
  const root = makeRunnerFixture("import { test } from 'vitest';\ntest('real check', () => {});\n")
  try {
    const ok = spawnSync(process.execPath, [RUNNER, '--lane', 'checks'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    })
    assert.equal(ok.status, 0, ok.stderr)
    assert.match(ok.stdout, /1 executed case\(s\)/)

    const zero = spawnSync(process.execPath, [RUNNER, '--lane', 'checks', '--test-name-pattern', 'NO_SUCH_TEST_CASE'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    })
    assert.notEqual(zero.status, 0, 'unmatched test filter executing 0 tests must never exit 0')
    assert.match(zero.stderr, /skipped case|executedTests === 0/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checks/test/run.ts reports suite before() hook failure in JUnit and deletes stale JUnit XML', () => {
  const root = makeRunnerFixture(
    "import { describe, beforeAll, it } from 'vitest';\ndescribe('hook suite', () => { beforeAll(() => { throw new Error('hook boom'); }); it('leaf', () => {}); });\n",
  )
  try {
    const staleXml = path.join(root, 'runtime/reports/test/junit-checks.xml')
    fs.mkdirSync(path.dirname(staleXml), { recursive: true })
    fs.writeFileSync(staleXml, '<testsuites tests="99" failures="0"><testcase name="stale"/></testsuites>')

    const res = spawnSync(process.execPath, [RUNNER, '--lane', 'checks'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BSIM_TEST_ROOT: root },
    })
    assert.notEqual(res.status, 0, 'suite hook failure must fail non-zero')
    const xml = fs.readFileSync(staleXml, 'utf8')
    assert.doesNotMatch(xml, /stale/)
    assert.match(xml, /failures="[^0]/)
    assert.match(xml, /hook boom|before hook/)
    const leftovers = fs.readdirSync(path.join(root, 'runtime/reports/test')).filter(name => name.endsWith('.tmp.xml') || name.endsWith('.tmp'))
    assert.deepEqual(leftovers, [], 'per-PID staged JUnit temp files must be cleaned up')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('childCoverageDir isolates per-PID spool directories while preserving default path', async () => {
  const { childCoverageDir } = await import('../../../checks/test/child-coverage.ts')
  assert.equal(childCoverageDir('/repo'), path.join('/repo', 'runtime/reports/test/child-v8'))
  assert.equal(childCoverageDir('/repo', 4242), path.join('/repo', 'runtime/reports/test/child-v8-4242'))
  assert.notEqual(childCoverageDir('/repo', 1001), childCoverageDir('/repo', 1002))
})
