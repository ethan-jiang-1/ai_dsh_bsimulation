import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'
import {
  LANES,
  assignLane,
  discover,
  laneViolations,
  misdeclaration,
  skippedByFile,
  stripComments,
} from '../../../checks/test/lanes.ts'

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
  scripts?: Record<string, string>
}

test('a glob inside a fixture is not a comment for stripComments', () => {
  // Comments are stripped before inspecting lane predicates; a glob string must
  // not swallow subsequent test declarations (BUG-104).
  const source = "const t = 'checks/probe/*.mjs';\ntest('a', () => {});\ntest('b', () => {});\n/* a later real comment */\n"
  assert.equal((stripComments(source).match(/\btest\s*\(/g) ?? []).length, 2)
  assert.equal((stripComments("/* test('hidden', () => {}) */\ntest('visible', () => {});").match(/\btest\s*\(/g) ?? []).length, 1)
  assert.equal((stripComments("const r = /['\"]/g;\n/* test('hidden', () => {}) */\ntest('real', () => {});").match(/\btest\s*\(/g) ?? []).length, 1)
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

test('a skipped case is visible: the JUnit skip counter names the file', () => {
  const xml = '<testsuites><testsuite name="tests/lib/a.spec.ts"><testcase name="x" classname="tests/lib/a.spec.ts" time="0.1"><skipped/></testcase><testcase name="y" classname="tests/lib/a.spec.ts" time="0.1"/></testsuite></testsuites>'
  assert.deepEqual([...skippedByFile(xml)], [['tests/lib/a.spec.ts', 1]])
})

test('runner runs --list and --lane checks cleanly without suite-census.json and fails on lane misdeclaration', async () => {
  const { spawnSync } = await import('node:child_process')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-no-census-'))
  try {
    fs.mkdirSync(path.join(root, 'checks/test'), { recursive: true })
    fs.mkdirSync(path.join(root, 'checks/report'), { recursive: true })
    fs.mkdirSync(path.join(root, 'tests/checks'), { recursive: true })
    fs.mkdirSync(path.join(root, 'tests/contracts'), { recursive: true })
    fs.copyFileSync(path.join(ROOT, 'checks/test/preload.ts'), path.join(root, 'checks/test/preload.ts'))
    fs.copyFileSync(path.join(ROOT, 'checks/test/home.ts'), path.join(root, 'checks/test/home.ts'))
    fs.copyFileSync(path.join(ROOT, 'checks/report/junit.ts'), path.join(root, 'checks/report/junit.ts'))
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(root, 'node_modules'), 'dir')
    fs.writeFileSync(
      path.join(root, 'vitest.config.ts'),
      "import { defineConfig } from 'vitest/config'\nexport default defineConfig({ test: { projects: [{ test: { name: 'node', include: ['tests/**/*.test.ts'], environment: 'node' } }] } })\n",
    )
    fs.writeFileSync(path.join(root, 'tests/checks/sample.test.ts'), "import { test } from 'vitest';\ntest('one', () => {});\n")
    fs.writeFileSync(path.join(root, 'tests/contracts/sample.spec.ts'), "import { test } from 'vitest';\ntest('spec', () => {});\n")
    const runner = path.join(ROOT, 'checks/test/run.ts')
    const env = { ...process.env, BSIM_TEST_ROOT: root }

    const listed = spawnSync(process.execPath, [runner, '--list'], { cwd: root, encoding: 'utf8', env })
    assert.equal(listed.status, 0, `--list must pass cleanly without suite-census.json: ${listed.stderr}`)
    assert.match(listed.stdout, /checks: 1 file\(s\)/)
    assert.match(listed.stdout, /spec: 1 file\(s\)/)

    const laneOk = spawnSync(process.execPath, [runner, '--lane', 'checks'], { cwd: root, encoding: 'utf8', env })
    assert.equal(laneOk.status, 0, `--lane checks must pass cleanly without suite-census.json: ${laneOk.stderr}`)

    fs.writeFileSync(path.join(root, 'tests/contracts/bad.spec.ts'), "import { spawnSync } from 'node:child_process';\nvoid spawnSync;\n")
    const bad = spawnSync(process.execPath, [runner, '--all'], { cwd: root, encoding: 'utf8', env })
    assert.equal(bad.status, 2)
    assert.match(bad.stderr, /lane grammar is broken/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}, 90000)

test('multiple --lane flags run only the selected lanes', async () => {
  const { spawnSync } = await import('node:child_process')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-multilane-'))
  try {
    for (const dir of ['tests/spec', 'tests/checks', 'tests/e2e', 'tests/entry', 'node_modules/.bin', 'runtime/reports/test']) {
      fs.mkdirSync(path.join(root, dir), { recursive: true })
    }
    for (const rel of [
      'vendor/dsh/vendor/loader/lib/index.js',
      'vendor/dsh/vendor/include/lib/index.js',
      'vendor/dsh/packages/client/ui-slots/lib/index.js',
      'vendor/dsh/packages/client/ui-renderer/lib/client.js',
      'vendor/dsh/packages/test-support/session-snapshot/lib/index.js',
      'vendor/dsh/packages/test-support/llm-mock-server/lib/index.js',
    ]) {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
      fs.writeFileSync(path.join(root, rel), '')
    }
    fs.writeFileSync(path.join(root, 'tests/spec/a.spec.ts'), "import { test } from 'vitest'\ntest('spec-a', () => {})\n")
    fs.writeFileSync(path.join(root, 'tests/checks/b.test.ts'), "import { test } from 'vitest'\ntest('checks-b', () => {})\n")
    fs.writeFileSync(
      path.join(root, 'tests/e2e/c.e2e.ts'),
      "import { test } from 'vitest'\nimport { spawnSync } from 'node:child_process'\ntest('e2e-c', () => { void spawnSync })\n",
    )
    fs.writeFileSync(path.join(root, 'tests/entry/d.entry.ts'), "import { test } from 'vitest'\ntest('entry-d', () => {})\n")
    fs.writeFileSync(path.join(root, 'vitest.config.ts'), 'export default {}\n')
    const fakeVitest = path.join(root, 'node_modules/.bin/vitest')
    fs.writeFileSync(fakeVitest, [
      '#!/usr/bin/env node',
      "import fs from 'node:fs'",
      'const args = process.argv.slice(2)',
      "fs.appendFileSync(new URL('../invocations.log', import.meta.url), JSON.stringify(args) + '\\n')",
      "const files = args.filter(arg => arg.startsWith('tests/'))",
      "const out = args.find(arg => arg.startsWith('--outputFile.junit='))?.slice('--outputFile.junit='.length)",
      "const cases = files.map(file => '      <testcase classname=\"' + file + '\" name=\"' + file + '\"></testcase>').join('\\n')",
      "const xml = '<?xml version=\"1.0\" encoding=\"UTF-8\"?>\\n<testsuites tests=\"' + files.length + '\" failures=\"0\" errors=\"0\" time=\"0.01\">\\n  <testsuite name=\"' + (files[0] ?? 'none') + '\" tests=\"' + files.length + '\" failures=\"0\" errors=\"0\" skipped=\"0\" time=\"0.01\">\\n' + cases + '\\n  </testsuite>\\n</testsuites>\\n'",
      'if (out) fs.writeFileSync(out, xml)',
      'process.exit(0)',
      '',
    ].join('\n'))
    fs.chmodSync(fakeVitest, 0o755)

    const runner = path.join(ROOT, 'checks/test/run.ts')
    const env = { ...process.env, BSIM_TEST_ROOT: root }
    const res = spawnSync(process.execPath, [runner, '--lane', 'spec', '--lane', 'checks'], {
      cwd: root,
      encoding: 'utf8',
      env,
    })
    assert.equal(res.status, 0, `runner failed: ${res.stderr}\n${res.stdout}`)
    const invocations = fs.readFileSync(path.join(root, 'node_modules/invocations.log'), 'utf8')
      .trim()
      .split('\n')
      .map(line => JSON.parse(line) as string[])
    const handed = invocations.flatMap(args => args.filter(arg => arg.startsWith('tests/'))).sort()
    assert.deepEqual(handed, ['tests/checks/b.test.ts', 'tests/spec/a.spec.ts'])
    assert.match(res.stdout, /\(spec=1 checks=1\)/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
