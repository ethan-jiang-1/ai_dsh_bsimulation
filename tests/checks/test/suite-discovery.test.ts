import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'
import {
  LANES,
  assignLane,
  censusErrors,
  discover,
  laneViolations,
  misdeclaration,
  skippedByFile,
  testCount,
} from '../../../checks/test/lanes.ts'

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
  scripts?: Record<string, string>
}

test('a glob inside a fixture is not a comment for the census', () => {
  // The same stripper feeds the case count; a glob string used to swallow the
  // following tests and undercount a suite (BUG-104).
  const source = "const t = 'checks/probe/*.mjs';\ntest('a', () => {});\ntest('b', () => {});\n/* a later real comment */\n"
  assert.equal(testCount(source), 2)
  // A real block comment does not count.
  assert.equal(testCount("/* test('hidden', () => {}) */\ntest('visible', () => {});"), 1)
  // A regex literal with quotes must not hide a following case either.
  assert.equal(testCount("const r = /['\"]/g;\n/* test('hidden', () => {}) */\ntest('real', () => {});"), 1)
})

test('the suffix grammar assigns each file to exactly one lane', () => {
  assert.equal(assignLane('tests/lib/run/run.spec.ts').lane?.id, 'spec')
  assert.equal(assignLane('tests/lib/run/run.e2e.ts').lane?.id, 'e2e')
  assert.equal(assignLane('tests/entry/client.entry.ts').lane?.id, 'entry')
  assert.equal(assignLane('tests/checks/gates.spec.ts').lane?.id, 'checks')
  assert.equal(assignLane('tests/checks/gates/surface.test.ts').lane?.id, 'checks')
  assert.equal(assignLane('tests/checks/gates/surface.test.ts').lane?.id, 'checks')
  // The checks lane is path-owned, but its suffix is fixed: a .spec.ts in that
  // path is a misdeclaration, not a second way to spell a policy test.
  assert.equal(assignLane('tests/checks/gates/surface.spec.ts').lane?.id, 'checks')
  assert.equal(assignLane('tests/README.md').orphan, true)
})

test('a .test.ts outside tests/checks is an orphan, not a policy suite', () => {
  // CHARTER §11: the lane is path-owned, so the suffix alone cannot smuggle a
  // policy test into tests/cli, tests/lib, or the repo root. The runner fails
  // the orphan before it can run or enter the census.
  for (const rel of ['tests/cli/x.test.ts', 'tests/lib/run/x.test.ts', 'tests/x.test.ts', 'tests/contracts/x.test.ts']) {
    assert.equal(assignLane(rel).orphan, true, `${rel} must not join the checks lane`)
  }
})

test('a spec that spawns is a misdeclaration, in code or through a helper', () => {
  assert.equal(misdeclaration('tests/lib/a.spec.ts', "import { spawnSync } from 'node:child_process'"), 'imports child_process')
  assert.equal(misdeclaration('tests/lib/a.spec.ts', 'const r = bsim(["--help"])'), 'calls bsim()')
  assert.equal(misdeclaration('tests/lib/a.spec.ts', 'advanceViaCli(dir, ["framed"])'), 'calls advanceViaCli()')
  // A shared driver that boots the real host is a spawn door too, even though
  // the suite body never mentions `spawn`: the lane follows the product.
  assert.equal(misdeclaration('tests/lib/a.spec.ts', 'await bootAndReplay(home, workspace)'), 'calls bootAndReplay()')
  // Comments are stripped: quoting the pattern is not spawning.
  assert.equal(misdeclaration('tests/lib/a.spec.ts', '// spawnSync("node")'), null)
  // The e2e lane exists precisely for this; the same body is legal there.
  assert.equal(misdeclaration('tests/lib/a.e2e.ts', "import { spawnSync } from 'node:child_process'"), null)
  // The checks lane keeps the policy-test suffix.
  assert.equal(misdeclaration('tests/checks/a.test.ts', 'const r = bsim(["--help"])'), null)
  assert.equal(misdeclaration('tests/checks/a.test.ts', 'const r = bsim(["--help"])'), null)
  assert.equal(misdeclaration('tests/checks/gates/surface.test.ts', 'const r = bsim(["--help"])'), null)
  assert.equal(misdeclaration('tests/checks/gates/surface.test.ts', 'const r = bsim(["--help"])'), null)
  assert.equal(misdeclaration('tests/checks/a.spec.ts', ''), 'a checks suite must end .test.ts or .test.tsx')
  assert.equal(misdeclaration('tests/checks/gates/surface.spec.ts', ''), 'a checks suite must end .test.ts or .test.tsx')
})

test('an e2e suite that never spawns is a misdeclaration', () => {
  assert.equal(
    misdeclaration('tests/lib/method/md.e2e.ts', 'export const value = 1;'),
    'does not spawn the product',
  )
  assert.equal(
    misdeclaration('tests/cli/calc.e2e.ts', 'export const value = 1;'),
    'does not spawn the product',
  )
  assert.equal(
    misdeclaration('tests/lib/method/md.e2e.ts', '// bsim(["--help"])'),
    'does not spawn the product',
  )
  assert.equal(
    misdeclaration('tests/lib/method/md.e2e.ts', "import { spawnSync } from 'node:child_process'"),
    null,
  )
  assert.equal(
    misdeclaration('tests/evidence/x.e2e.ts', "import { bootAndReplay } from '../helpers/snapshot-replay.mjs'\nawait bootAndReplay(home, workspace, { fixture });"),
    null,
  )
})

test('every suite file lands in a lane, and no spec suite spawns', () => {
  const { files, orphans, ambiguous } = discover(ROOT)
  assert.deepEqual(orphans, [], `these suites match no lane: ${orphans.join(', ')}`)
  assert.deepEqual(ambiguous, [], `these suites match more than one lane: ${JSON.stringify(ambiguous)}`)
  assert.ok(files.length > 100, 'the lane walk found far fewer files than expected')
  assert.deepEqual(laneViolations(ROOT), [], 'the grammar is broken: a spec spawns or a checks suite has the wrong suffix')
})

test('every lane has a command, and the entry lane declares its empty owner', () => {
  for (const id of LANES.map(lane => lane.id)) {
    const script = pkg.scripts?.[`test:${id}`]
    assert.ok(typeof script === 'string', `package.json has no test:${id}`)
    assert.match(script, new RegExp(`--lane ${id}`), `test:${id} must select its lane through the runner`)
  }
  assert.match(pkg.scripts?.test ?? '', /checks\/test\/run\.ts --all/)
  const entry = LANES.find(lane => lane.id === 'entry')
  assert.ok(entry)
  assert.equal(entry.emptyOk, true)
  assert.ok(entry.emptyOwner, 'an empty lane must name its owner')
})

test('the live tree matches the tracked suite census', () => {
  const errors = censusErrors(ROOT)
  assert.deepEqual(errors, [], errors.join('\n'))
})

test('a removed suite, a lane change, or a new suite fails against the census', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'suite-census-'))
  const censusFile = path.join(root, 'checks/test/suite-census.json')
  const suite = path.join(root, 'tests/lib/a.spec.ts')
  fs.mkdirSync(path.dirname(suite), { recursive: true })
  fs.mkdirSync(path.dirname(censusFile), { recursive: true })
  fs.writeFileSync(suite, "test('a', () => {});\n")
  const writeCensus = (suites: Record<string, { lane: string; tests: number }>): void => {
    fs.writeFileSync(censusFile, `${JSON.stringify({ schema: 2, suites }, null, 2)}\n`)
  }
  try {
    writeCensus({ 'tests/lib/a.spec.ts': { lane: 'spec', tests: 1 } })
    assert.deepEqual(censusErrors(root), [])

    writeCensus({ 'tests/lib/a.spec.ts': { lane: 'e2e', tests: 1 } })
    assert.match(censusErrors(root).join('; '), /suite changed lane: tests\/lib\/a\.spec\.ts \(census e2e, live spec\)/)

    fs.rmSync(suite)
    writeCensus({ 'tests/lib/a.spec.ts': { lane: 'spec', tests: 1 } })
    assert.match(censusErrors(root).join('; '), /suite missing from the live tree: tests\/lib\/a\.spec\.ts \(lane spec\)/)

    fs.writeFileSync(suite, "test('a', () => {});\n")
    writeCensus({})
    assert.match(censusErrors(root).join('; '), /suite is not in the tracked census: tests\/lib\/a\.spec\.ts \(lane spec\)/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("the census pins each suite's case count", () => {
  assert.deepEqual(censusErrors(ROOT), [], 'the live census must carry every suite and count')

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'census-count-'))
  const suite = path.join(root, 'tests/lib/a.spec.ts')
  const censusFile = path.join(root, 'checks/test/suite-census.json')
  fs.mkdirSync(path.dirname(suite), { recursive: true })
  fs.mkdirSync(path.dirname(censusFile), { recursive: true })
  fs.writeFileSync(suite, "test('a', () => {});\ntest('b', () => {});\n")
  fs.writeFileSync(censusFile, `${JSON.stringify({ schema: 2, suites: { 'tests/lib/a.spec.ts': { lane: 'spec', tests: 1 } } }, null, 2)}\n`)
  try {
    const errors = censusErrors(root)
    assert.match(errors.join('; '), /suite test count changed: tests\/lib\/a\.spec\.ts \(census 1, live 2\)/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a skipped case is visible: the JUnit skip counter names the file', () => {
  const xml = '<testsuites><testsuite name="tests/lib/a.spec.ts"><testcase name="x" classname="tests/lib/a.spec.ts" time="0.1"><skipped/></testcase><testcase name="y" classname="tests/lib/a.spec.ts" time="0.1"/></testsuite></testsuites>'
  assert.deepEqual([...skippedByFile(xml)], [['tests/lib/a.spec.ts', 1]])
})

test('single-lane inner loop warns on suite-census drift without blocking, while --all and --list still fail exit 2', async () => {
  const { spawnSync } = await import('node:child_process')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-census-mode-'))
  try {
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
    fs.writeFileSync(path.join(root, 'tests/checks/sample.test.ts'), "import { test } from 'vitest';\ntest('one', () => {});\ntest('two', () => {});\n")
    fs.writeFileSync(
      path.join(root, 'checks/test/suite-census.json'),
      `${JSON.stringify({ schema: 2, suites: { 'tests/checks/sample.test.ts': { lane: 'checks', tests: 1 } } }, null, 2)}\n`,
    )
    const runner = path.join(ROOT, 'checks/test/run.ts')
    const env = { ...process.env, BSIM_TEST_ROOT: root }

    const single = spawnSync(process.execPath, [runner, '--lane', 'checks'], { cwd: root, encoding: 'utf8', env })
    assert.equal(single.status, 0, `single lane should warn and run, got ${single.status}: ${single.stderr}`)
    assert.match(single.stderr, /WARN.*suite census/i)

    const all = spawnSync(process.execPath, [runner, '--all'], { cwd: root, encoding: 'utf8', env })
    assert.equal(all.status, 2, `--all must stay hard-blocking on census drift: ${all.stderr}`)

    const list = spawnSync(process.execPath, [runner, '--list'], { cwd: root, encoding: 'utf8', env })
    assert.equal(list.status, 2, `--list must stay hard-blocking on census drift: ${list.stderr}`)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
