import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  BASELINE_PATHS,
  NEW_FILE_MAX_UNCOVERED,
  baselineRelaxationProblems,
  checkBaselineGuard,
  staticBaselineProblems,
} from '../../../checks/quality/baseline-guard.ts'
import { GATE_LIST } from '../../../checks/gates/index.ts'
import { ROOT } from '../../helpers/paths.ts'

interface CoverageFileRule {
  maxUncovered: number
  ignore?: { lines: number[]; reason?: string; remove?: string }
}

interface SampleBaselines {
  coverage: {
    format: number
    branchFloor: number
    clientBranchFloor: number
    lineAllowance: number
    clientLineAllowance: number
    files: Record<string, CoverageFileRule>
    client: { files: Record<string, CoverageFileRule> }
    exempt: Record<string, { reason: string; remove: string }>
  }
  census: {
    schema: number
    suites: Record<string, { lane: string; tests: number }>
  }
  mutants: {
    format: number
    total: number
    killed: number
    survivors: string[] | string
  }
  complexity: {
    max: number
    allow: Record<string, number>
  }
}

function sampleBaselines(): SampleBaselines {
  return {
    coverage: {
      format: 3,
      branchFloor: 85.5,
      clientBranchFloor: 66,
      lineAllowance: 2,
      clientLineAllowance: 5,
      files: { 'packages/bizsim-pack/src/lib/a.mjs': { maxUncovered: 4 } },
      client: { files: { 'packages/bizsim-pack/src/client/b.mjs': { maxUncovered: 5 } } },
      exempt: {},
    },
    census: {
      schema: 2,
      suites: {
        'tests/lib/a.spec.mjs': { lane: 'spec', tests: 10 },
        'tests/cli/b.e2e.mjs': { lane: 'e2e', tests: 5 },
      },
    },
    mutants: {
      format: 1,
      total: 54,
      killed: 54,
      survivors: [],
    },
    complexity: {
      max: 40,
      allow: { 'packages/bizsim-pack/src/lib/state.mjs::validateState': 46 },
    },
  }
}

test('live repository baselines pass checkBaselineGuard', () => {
  const res = checkBaselineGuard(ROOT)
  assert.equal(res.ok, true, res.errors.join('; '))
})

test('staticBaselineProblems rejects surviving mutants, invalid ignores, and bad complexity limits', () => {
  const badMutants = sampleBaselines()
  badMutants.mutants = { format: 1, total: 54, killed: 53, survivors: ['M1'] }
  const mutantErrs = staticBaselineProblems(badMutants).join('\n')
  assert.match(mutantErrs, /killed \(53\) !== total \(54\)/)
  assert.match(mutantErrs, /survivors must be empty/)

  // Non-array survivors (string/object/number) must return gate error data without throwing TypeError
  const nonArrayMutants = sampleBaselines()
  nonArrayMutants.mutants = { format: 1, total: 54, killed: 54, survivors: 'M1' }
  const nonArrayErrs = staticBaselineProblems(nonArrayMutants).join('\n')
  assert.match(nonArrayErrs, /survivors must be empty \(found invalid type\)/)

  const badCoverage = sampleBaselines()
  const badCovFile = badCoverage.coverage.files['packages/bizsim-pack/src/lib/a.mjs']
  assert.ok(badCovFile)
  badCovFile.ignore = { lines: [10] }
  const covErrs = staticBaselineProblems(badCoverage).join('\n')
  assert.match(covErrs, /ignore needs a reason/)
  assert.match(covErrs, /ignore needs a remove condition/)
})

test('baselineRelaxationProblems catches all four baseline relaxation classes', () => {
  const base = sampleBaselines()

  // 1. Coverage relaxation: branch floor drop, maxUncovered increase, allowance increase, new ignore w/o meta, new exempt
  const covRelaxed = structuredClone(base)
  covRelaxed.coverage.branchFloor = 80
  covRelaxed.coverage.clientBranchFloor = 60
  covRelaxed.coverage.lineAllowance = 4
  const covFile = covRelaxed.coverage.files['packages/bizsim-pack/src/lib/a.mjs']
  assert.ok(covFile)
  covFile.maxUncovered = 7
  const covClientFile = covRelaxed.coverage.client.files['packages/bizsim-pack/src/client/b.mjs']
  assert.ok(covClientFile)
  covClientFile.ignore = { lines: [12], reason: 'placeholder', remove: 'never' }
  covRelaxed.coverage.exempt['packages/bizsim-pack/src/lib/x.mjs'] = { reason: 'skip', remove: 'never' }
  const covErrs = baselineRelaxationProblems({ base, current: covRelaxed }).join('\n')
  assert.match(covErrs, /branchFloor lowered 85\.5 -> 80/)
  assert.match(covErrs, /clientBranchFloor lowered 66 -> 60/)
  assert.match(covErrs, /lineAllowance raised 2 -> 4/)
  assert.match(covErrs, /maxUncovered raised 4 -> 7/)
  assert.match(covErrs, /ignore\.lines expanded with \[12\]/)
  assert.match(covErrs, /new exempt entry added/)

  // Appending or swapping ignore lines on an existing ignore entry (reusing old reason/remove) is also caught
  const baseWithIgnore = sampleBaselines()
  const baseIgnoreFile = baseWithIgnore.coverage.files['packages/bizsim-pack/src/lib/a.mjs']
  assert.ok(baseIgnoreFile)
  baseIgnoreFile.ignore = { lines: [5], reason: 'unreachable', remove: 'when refactored' }
  const expandedIgnore = structuredClone(baseWithIgnore)
  const expandedFile = expandedIgnore.coverage.files['packages/bizsim-pack/src/lib/a.mjs']
  assert.ok(expandedFile?.ignore)
  expandedFile.ignore.lines = [5, 99]
  assert.match(
    baselineRelaxationProblems({ base: baseWithIgnore, current: expandedIgnore }).join('\n'),
    /ignore\.lines expanded with \[99\]/,
  )

  // 2. Census relaxation: deleted suite, reduced test count, or rename + shrink double-counting bypass
  const censusDeleted = structuredClone(base)
  delete censusDeleted.census.suites['tests/cli/b.e2e.mjs']
  const delErrs = baselineRelaxationProblems({ base, current: censusDeleted }).join('\n')
  assert.match(delErrs, /net static test count dropped 15 -> 10/)
  assert.match(delErrs, /suite\(s\) removed/)

  const censusShrunk = structuredClone(base)
  const shrunkSuite = censusShrunk.census.suites['tests/lib/a.spec.mjs']
  assert.ok(shrunkSuite)
  shrunkSuite.tests = 6
  const shrunkErrs = baselineRelaxationProblems({ base, current: censusShrunk }).join('\n')
  assert.match(shrunkErrs, /tests\/lib\/a\.spec\.mjs static test count dropped 10 -> 6/)

  // Simultaneous rename + shrink cannot hide behind one added suite and growth in a third suite
  const baseThree = structuredClone(base)
  baseThree.census.suites['tests/lib/c.spec.mjs'] = { lane: 'spec', tests: 1 }
  const renamePlusShrink = structuredClone(baseThree)
  delete renamePlusShrink.census.suites['tests/cli/b.e2e.mjs']
  renamePlusShrink.census.suites['tests/cli/b-renamed.e2e.mjs'] = { lane: 'e2e', tests: 5 }
  const renamedA = renamePlusShrink.census.suites['tests/lib/a.spec.mjs']
  const renamedC = renamePlusShrink.census.suites['tests/lib/c.spec.mjs']
  assert.ok(renamedA && renamedC)
  renamedA.tests = 5
  renamedC.tests = 6
  const doubleCountErrs = baselineRelaxationProblems({ base: baseThree, current: renamePlusShrink }).join('\n')
  assert.match(doubleCountErrs, /tests\/lib\/a\.spec\.mjs static test count dropped 10 -> 5/)

  // Deleting even a 0-test suite with no replacement is caught
  const baseZero = structuredClone(base)
  baseZero.census.suites['tests/lib/empty.spec.mjs'] = { lane: 'spec', tests: 0 }
  const zeroDeleted = structuredClone(baseZero)
  delete zeroDeleted.census.suites['tests/lib/empty.spec.mjs']
  assert.match(baselineRelaxationProblems({ base: baseZero, current: zeroDeleted }).join('\n'), /suite\(s\) removed/)

  // Pure rename/split transfer without test loss passes cleanly
  const censusRenamed = structuredClone(base)
  delete censusRenamed.census.suites['tests/cli/b.e2e.mjs']
  censusRenamed.census.suites['tests/cli/b-renamed.e2e.mjs'] = { lane: 'e2e', tests: 5 }
  assert.deepEqual(baselineRelaxationProblems({ base, current: censusRenamed }), [])

  // 3. Mutants relaxation: reduced total or survivors
  const mutRelaxed = structuredClone(base)
  mutRelaxed.mutants = { format: 1, total: 50, killed: 49, survivors: ['M2'] }
  const mutErrs = baselineRelaxationProblems({ base, current: mutRelaxed }).join('\n')
  assert.match(mutErrs, /total mutants decreased 54 -> 50/)
  assert.match(mutErrs, /killed mutants decreased 54 -> 49/)
  assert.match(mutErrs, /0 survivors/)

  // 4. Complexity relaxation: raised max, raised allow entry, or new debt entry
  const compRelaxed = structuredClone(base)
  compRelaxed.complexity.max = 45
  compRelaxed.complexity.allow['packages/bizsim-pack/src/lib/state.mjs::validateState'] = 52
  compRelaxed.complexity.allow['packages/bizsim-pack/src/lib/new.mjs::fn'] = 48
  const compErrs = baselineRelaxationProblems({ base, current: compRelaxed }).join('\n')
  assert.match(compErrs, /max complexity raised 40 -> 45/)
  assert.match(compErrs, /validateState raised 46 -> 52/)
  assert.match(compErrs, /new complexity debt allowlist added/)
})

test('baselineRelaxationProblems allows tightening across all four baselines', () => {
  const base = sampleBaselines()
  const tightened = structuredClone(base)
  tightened.coverage.branchFloor = 86
  const tightenedHost = tightened.coverage.files['packages/bizsim-pack/src/lib/a.mjs']
  assert.ok(tightenedHost)
  tightenedHost.maxUncovered = 2
  tightened.census.suites['tests/lib/c.spec.mjs'] = { lane: 'spec', tests: 3 }
  tightened.mutants = { format: 1, total: 55, killed: 55, survivors: [] }
  tightened.complexity.max = 35
  tightened.complexity.allow['packages/bizsim-pack/src/lib/state.mjs::validateState'] = 42
  assert.deepEqual(baselineRelaxationProblems({ base, current: tightened }), [])
})

test('baselineRelaxationProblems caps maxUncovered on newly added host and client files', () => {
  assert.deepEqual(NEW_FILE_MAX_UNCOVERED, { host: 8, client: 12 })
  const base = sampleBaselines()

  // At-cap new files pass cleanly
  const atCap = structuredClone(base)
  atCap.coverage.files['packages/bizsim-pack/src/lib/new-host.mjs'] = { maxUncovered: 8 }
  atCap.coverage.client.files['packages/bizsim-pack/src/client/new-client.mjs'] = { maxUncovered: 12 }
  assert.deepEqual(baselineRelaxationProblems({ base, current: atCap }), [])

  // Over-cap new files (host=9, client=13) are rejected
  const overCap = structuredClone(base)
  overCap.coverage.files['packages/bizsim-pack/src/lib/over-host.mjs'] = { maxUncovered: 9 }
  overCap.coverage.client.files['packages/bizsim-pack/src/client/over-client.mjs'] = { maxUncovered: 13 }
  const errs = baselineRelaxationProblems({ base, current: overCap }).join('\n')
  assert.match(errs, /over-host\.mjs\): new file maxUncovered \(9\) exceeds cap 8/)
  assert.match(errs, /over-client\.mjs\): new file maxUncovered \(13\) exceeds cap 12/)

  // Explicit BSIM_ALLOW_BASELINE_RELAX / allowRelax waives the cap with a warning in checkBaselineGuard
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-new-cap-'))
  try {
    const git = (args: readonly string[]): string => execFileSync('git', args, { cwd: tmp, encoding: 'utf8', stdio: 'pipe' })
    git(['init'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])
    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof SampleBaselines, string]>) {
      const abs = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, `${JSON.stringify(base[key], null, 2)}\n`, 'utf8')
    }
    git(['add', '-A'])
    git(['commit', '-m', 'base'])

    fs.writeFileSync(
      path.join(tmp, BASELINE_PATHS.coverage),
      `${JSON.stringify(overCap.coverage, null, 2)}\n`,
      'utf8',
    )
    const blocked = checkBaselineGuard(tmp, { baseRef: 'HEAD' })
    assert.equal(blocked.ok, false)
    assert.match(blocked.errors.join('\n'), /new file maxUncovered \(9\) exceeds cap 8/)
    assert.match(blocked.errors.join('\n'), /new file maxUncovered \(13\) exceeds cap 12/)

    const waived = checkBaselineGuard(tmp, { baseRef: 'HEAD', allowRelax: 'approved new parser waiver' })
    assert.equal(waived.ok, true)
    assert.match((waived.warnings ?? []).join('\n'), /acknowledged \(approved new parser waiver\)/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('checkBaselineGuard compares against git baseRef and supports explicit allowRelax warning', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-git-'))
  try {
    const git = (args: readonly string[]): string => execFileSync('git', args, { cwd: tmp, encoding: 'utf8', stdio: 'pipe' })
    git(['init'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])

    const base = sampleBaselines()
    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof SampleBaselines, string]>) {
      const abs = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, `${JSON.stringify(base[key], null, 2)}\n`, 'utf8')
    }
    git(['add', '-A'])
    git(['commit', '-m', 'base'])

    // Mutate working tree to relax complexity max
    const relaxed = structuredClone(base.complexity)
    relaxed.max = 45
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.complexity), `${JSON.stringify(relaxed, null, 2)}\n`, 'utf8')

    const red = checkBaselineGuard(tmp, { baseRef: 'HEAD' })
    assert.equal(red.ok, false)
    assert.match(red.errors.join('\n'), /max complexity raised 40 -> 45/)

    const acked = checkBaselineGuard(tmp, { baseRef: 'HEAD', allowRelax: 'reviewed by user' })
    assert.equal(acked.ok, true)
    assert.match((acked.warnings ?? []).join('\n'), /acknowledged \(reviewed by user\)/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('baseline-guard CLI exits 0 on pass/--help, 1 on diff relaxation, and 2 on invalid options', () => {
  const cli = path.join(ROOT, 'checks/quality/baseline-guard.ts')
  const runCli = (args: readonly string[], cwd = ROOT) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' })

  const help = runCli(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /baseline-guard\.ts/)

  const ok = runCli(['--', '--base', 'HEAD', '--json'])
  assert.equal(ok.status, 0, ok.stderr)
  assert.equal((JSON.parse(ok.stdout) as { ok?: boolean }).ok, true)

  const missingBase = runCli(['--base'])
  assert.equal(missingBase.status, 2)
  assert.match(missingBase.stderr, /--base needs a git ref/)

  const unknown = runCli(['--unknown'])
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /unknown argument: --unknown/)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-cli-'))
  try {
    const git = (args: readonly string[]): string => execFileSync('git', args, { cwd: tmp, encoding: 'utf8', stdio: 'pipe' })
    git(['init'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])
    const base = sampleBaselines()
    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof SampleBaselines, string]>) {
      const abs = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, `${JSON.stringify(base[key], null, 2)}\n`, 'utf8')
    }
    git(['add', '-A'])
    git(['commit', '-m', 'base'])

    const relaxed = structuredClone(base.complexity)
    relaxed.max = 45
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.complexity), `${JSON.stringify(relaxed, null, 2)}\n`, 'utf8')

    const fail = runCli(['--root', tmp, '--base', 'HEAD'], tmp)
    assert.equal(fail.status, 1)
    assert.match(fail.stderr, /max complexity raised 40 -> 45/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('baselineRelaxationProblems tracks 3-layer client move continuity and rejects +1 maxUncovered on moved files', () => {
  const base = sampleBaselines()
  base.coverage.client.files = {
    'packages/bizsim-pack/src/client/cases.mjs': { maxUncovered: 6 },
    'packages/bizsim-pack/src/client/surfaces/cases.mjs': { maxUncovered: 17 },
    'packages/bizsim-pack/src/client/surfaces/actions.mjs': { maxUncovered: 30 },
    'packages/bizsim-pack/src/client/registration.mjs': { maxUncovered: 17 },
  }
  const movedClean = structuredClone(base)
  movedClean.coverage.client.files = {
    'packages/bizsim-pack/src/client/contract/cases.ts': { maxUncovered: 6 },
    'packages/bizsim-pack/src/client/cases/cases.tsx': { maxUncovered: 17 },
    'packages/bizsim-pack/src/client/contract/actions.ts': { maxUncovered: 30 },
    'packages/bizsim-pack/src/client/registration.tsx': { maxUncovered: 17 },
  }
  assert.deepEqual(baselineRelaxationProblems({ base, current: movedClean }), [])

  const movedRelaxed = structuredClone(movedClean)
  const relaxedCases = movedRelaxed.coverage.client.files['packages/bizsim-pack/src/client/contract/cases.ts']
  const relaxedCasesTsx = movedRelaxed.coverage.client.files['packages/bizsim-pack/src/client/cases/cases.tsx']
  const relaxedActions = movedRelaxed.coverage.client.files['packages/bizsim-pack/src/client/contract/actions.ts']
  assert.ok(relaxedCases && relaxedCasesTsx && relaxedActions)
  relaxedCases.maxUncovered = 7
  relaxedCasesTsx.maxUncovered = 18
  relaxedActions.maxUncovered = 31
  const errs = baselineRelaxationProblems({ base, current: movedRelaxed }).join('\n')
  assert.match(errs, /cases\.mjs -> .*contract\/cases\.ts\): maxUncovered raised 6 -> 7/)
  assert.match(errs, /surfaces\/cases\.mjs -> .*cases\/cases\.tsx\): maxUncovered raised 17 -> 18/)
  assert.match(errs, /surfaces\/actions\.mjs -> .*contract\/actions\.ts\): maxUncovered raised 30 -> 31/)
})

test('the registered baseline-guard gate fails a relaxed baseline without an explicit --base', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-entry-'))
  const savedEnv = {
    base: process.env.BSIM_BASELINE_BASE,
    pr: process.env.GITHUB_BASE_REF,
    relax: process.env.BSIM_ALLOW_BASELINE_RELAX,
  }
  delete process.env.BSIM_BASELINE_BASE
  delete process.env.GITHUB_BASE_REF
  delete process.env.BSIM_ALLOW_BASELINE_RELAX
  try {
    const git = (args: readonly string[]): string =>
      execFileSync('git', args, { cwd: tmp, encoding: 'utf8', stdio: 'pipe' })
    git(['init'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])

    const base = sampleBaselines()
    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof SampleBaselines, string]>) {
      const abs = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, `${JSON.stringify(base[key], null, 2)}\n`, 'utf8')
    }
    git(['add', '-A'])
    git(['commit', '-m', 'base'])

    const relaxed = structuredClone(base.coverage)
    const relaxedFile = relaxed.files['packages/bizsim-pack/src/lib/a.mjs']
    assert.ok(relaxedFile)
    relaxedFile.maxUncovered = 44
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.coverage), `${JSON.stringify(relaxed, null, 2)}\n`, 'utf8')

    const entry = GATE_LIST.find(([name]) => name === 'baseline-guard')
    assert.ok(entry, 'baseline-guard must stay registered in GATE_LIST')

    // The registered shape: the registry calls the gate with no options at all.
    const red = entry[1](tmp)
    assert.equal(red.ok, false, 'the registered gate must compare the working tree against the committed baseline')
    assert.match(red.errors.join('\n'), /maxUncovered raised 4 -> 44/)

    // A recorded reason still downgrades to a warning (CI --strict-warnings keeps it red).
    process.env.BSIM_ALLOW_BASELINE_RELAX = 'approved by the baseline owner'
    const waived = entry[1](tmp)
    assert.equal(waived.ok, true, waived.errors.join('; '))
    assert.match((waived.warnings ?? []).join('\n'), /acknowledged \(approved by the baseline owner\)/)
    delete process.env.BSIM_ALLOW_BASELINE_RELAX

    // Without git the comparison cannot run; that must be a named warning, never a silent pass.
    const noGit = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-nogit-'))
    try {
      for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof SampleBaselines, string]>) {
        const abs = path.join(noGit, rel)
        fs.mkdirSync(path.dirname(abs), { recursive: true })
        fs.writeFileSync(abs, `${JSON.stringify(base[key], null, 2)}\n`, 'utf8')
      }
      const bare = entry[1](noGit)
      assert.equal(bare.ok, true, bare.errors.join('; '))
      assert.match((bare.warnings ?? []).join('\n'), /no git base/)
    } finally {
      fs.rmSync(noGit, { recursive: true, force: true })
    }
  } finally {
    if (savedEnv.base === undefined) delete process.env.BSIM_BASELINE_BASE
    else process.env.BSIM_BASELINE_BASE = savedEnv.base
    if (savedEnv.pr === undefined) delete process.env.GITHUB_BASE_REF
    else process.env.GITHUB_BASE_REF = savedEnv.pr
    if (savedEnv.relax === undefined) delete process.env.BSIM_ALLOW_BASELINE_RELAX
    else process.env.BSIM_ALLOW_BASELINE_RELAX = savedEnv.relax
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('a declared pull-request base that is missing warns instead of comparing HEAD with itself', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-pr-'))
  const savedPr = process.env.GITHUB_BASE_REF
  try {
    const base = sampleBaselines()
    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof SampleBaselines, string]>) {
      const abs = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, `${JSON.stringify(base[key], null, 2)}\n`, 'utf8')
    }
    const git = (args: readonly string[]): string =>
      execFileSync('git', args, { cwd: tmp, encoding: 'utf8', stdio: 'pipe' })
    git(['init'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])
    git(['add', '-A'])
    git(['commit', '-m', 'base'])

    process.env.GITHUB_BASE_REF = 'main-that-was-never-fetched'
    const result = checkBaselineGuard(tmp, {})
    assert.equal(result.ok, true, result.errors.join('; '))
    assert.match((result.warnings ?? []).join('\n'), /pull-request base "main-that-was-never-fetched" is not in this checkout/)
    assert.equal(result.baseSource, 'pull-request-missing')
    delete process.env.GITHUB_BASE_REF

    const detected = checkBaselineGuard(tmp, {})
    assert.equal(detected.base, 'HEAD', 'a git checkout still resolves HEAD by default')
    assert.equal(detected.baseSource, 'head')

    const noDetect = checkBaselineGuard(tmp, { autodetect: false })
    assert.equal(noDetect.base, null, 'an explicit --root must not borrow this checkout HEAD')
    assert.match((noDetect.warnings ?? []).join('\n'), /no git base resolved/)
  } finally {
    if (savedPr === undefined) delete process.env.GITHUB_BASE_REF
    else process.env.GITHUB_BASE_REF = savedPr
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
