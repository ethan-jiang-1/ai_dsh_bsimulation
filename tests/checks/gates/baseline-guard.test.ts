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
  ignore?: { lines: number[]; reason?: string; remove?: string; owner?: string; expires?: string }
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
    exempt: Record<string, { reason: string; remove: string; owner?: string; expires?: string }>
  }
  mutants: {
    format: number
    total: number
    killed: number
    survivors: string[] | string
  }
  complexity: {
    max: number
    allow: Record<string, { limit: number; reason: string; owner: string; approver: string; expires: string }>
  }
  lintRuleset: {
    format: number
    overrides: Array<{
      index?: number
      files: string
      rules: Record<string, string>
    }>
  }
  documentDebt: {
    format: number
    maxPackLintAllow: number
    errorSwallowCeilings: Record<string, number>
  }
}

/** A dated, owned allowlist entry: the only shape the guards accept. */
function debt(limit: number, expires = '2027-03-31'): { limit: number; reason: string; owner: string; approver: string; expires: string } {
  return {
    limit,
    reason: 'decision table split needs a product change',
    owner: 'human:bowhead',
    approver: 'human:bowhead',
    expires,
  }
}

/** Run a local-checkout assertion without inheriting the GitHub Actions base env. */
function withoutCiEnv<T>(fn: () => T): T {
  const saved = {
    gh: process.env.GITHUB_ACTIONS,
    base: process.env.BSIM_BASELINE_BASE,
    pr: process.env.GITHUB_BASE_REF,
  }
  delete process.env.GITHUB_ACTIONS
  delete process.env.BSIM_BASELINE_BASE
  delete process.env.GITHUB_BASE_REF
  try {
    return fn()
  } finally {
    if (saved.gh === undefined) delete process.env.GITHUB_ACTIONS
    else process.env.GITHUB_ACTIONS = saved.gh
    if (saved.base === undefined) delete process.env.BSIM_BASELINE_BASE
    else process.env.BSIM_BASELINE_BASE = saved.base
    if (saved.pr === undefined) delete process.env.GITHUB_BASE_REF
    else process.env.GITHUB_BASE_REF = saved.pr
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
      files: { 'packages/bizsim-pack/src/lib/a.ts': { maxUncovered: 4 } },
      client: { files: { 'packages/bizsim-pack/src/client/b.ts': { maxUncovered: 5 } } },
      exempt: {},
    },
    mutants: {
      format: 1,
      total: 54,
      killed: 54,
      survivors: [],
    },
    complexity: {
      max: 40,
      allow: { 'packages/bizsim-pack/src/lib/state.ts::validateState': debt(46) },
    },
    lintRuleset: {
      format: 1,
      overrides: [
        {
          index: 0,
          files: 'packages/bizsim-pack/src/**/*.{ts,tsx}',
          rules: {
            'no-var': 'error',
            'no-void': 'off',
            'prefer-const': 'warn',
          },
        },
      ],
    },
    documentDebt: {
      format: 1,
      maxPackLintAllow: 42,
      errorSwallowCeilings: {
        emptyCatch: 59,
        catchContinue: 6,
        catchStringSentinel: 7,
        dotCatchSwallow: 10,
        uncheckedResponseJsonCast: 0,
      },
    },
  }
}

test('live repository baselines pass checkBaselineGuard', () => {
  const res = withoutCiEnv(() => checkBaselineGuard(ROOT))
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
  const badCovFile = badCoverage.coverage.files['packages/bizsim-pack/src/lib/a.ts']
  assert.ok(badCovFile)
  badCovFile.ignore = { lines: [10] }
  const covErrs = staticBaselineProblems(badCoverage).join('\n')
  assert.match(covErrs, /ignore needs a reason/)
  assert.match(covErrs, /ignore needs a remove condition/)
})

test('baselineRelaxationProblems catches all three baseline relaxation classes', () => {
  const base = sampleBaselines()

  // 1. Coverage relaxation: branch floor drop, maxUncovered increase, allowance increase, new ignore w/o meta, new exempt
  const covRelaxed = structuredClone(base)
  covRelaxed.coverage.branchFloor = 80
  covRelaxed.coverage.clientBranchFloor = 60
  covRelaxed.coverage.lineAllowance = 4
  const covFile = covRelaxed.coverage.files['packages/bizsim-pack/src/lib/a.ts']
  assert.ok(covFile)
  covFile.maxUncovered = 7
  const covClientFile = covRelaxed.coverage.client.files['packages/bizsim-pack/src/client/b.ts']
  assert.ok(covClientFile)
  covClientFile.ignore = { lines: [12], reason: 'placeholder', remove: 'never' }
  covRelaxed.coverage.exempt['packages/bizsim-pack/src/lib/x.ts'] = { reason: 'skip', remove: 'never' }
  const covErrs = baselineRelaxationProblems({ base, current: covRelaxed }).join('\n')
  assert.match(covErrs, /branchFloor lowered 85\.5 -> 80/)
  assert.match(covErrs, /clientBranchFloor lowered 66 -> 60/)
  assert.match(covErrs, /lineAllowance raised 2 -> 4/)
  assert.match(covErrs, /maxUncovered raised 4 -> 7/)
  assert.match(covErrs, /ignore\.lines expanded with \[12\]/)
  assert.match(covErrs, /new exempt entry added/)

  // Appending or swapping ignore lines on an existing ignore entry (reusing old reason/remove) is also caught
  const baseWithIgnore = sampleBaselines()
  const baseIgnoreFile = baseWithIgnore.coverage.files['packages/bizsim-pack/src/lib/a.ts']
  assert.ok(baseIgnoreFile)
  baseIgnoreFile.ignore = { lines: [5], reason: 'unreachable', remove: 'when refactored' }
  const expandedIgnore = structuredClone(baseWithIgnore)
  const expandedFile = expandedIgnore.coverage.files['packages/bizsim-pack/src/lib/a.ts']
  assert.ok(expandedFile?.ignore)
  expandedFile.ignore.lines = [5, 99]
  assert.match(
    baselineRelaxationProblems({ base: baseWithIgnore, current: expandedIgnore }).join('\n'),
    /ignore\.lines expanded with \[99\]/,
  )

  // 2. Mutants relaxation: reduced total or survivors
  const mutRelaxed = structuredClone(base)
  mutRelaxed.mutants = { format: 1, total: 50, killed: 49, survivors: ['M2'] }
  const mutErrs = baselineRelaxationProblems({ base, current: mutRelaxed }).join('\n')
  assert.match(mutErrs, /total mutants decreased 54 -> 50/)
  assert.match(mutErrs, /killed mutants decreased 54 -> 49/)
  assert.match(mutErrs, /0 survivors/)

  // 3. Complexity relaxation: raised max, raised allow entry, or new debt entry
  const compRelaxed = structuredClone(base)
  compRelaxed.complexity.max = 45
  compRelaxed.complexity.allow['packages/bizsim-pack/src/lib/state.ts::validateState'] = debt(52)
  compRelaxed.complexity.allow['packages/bizsim-pack/src/lib/new.ts::fn'] = debt(48)
  const compErrs = baselineRelaxationProblems({ base, current: compRelaxed }).join('\n')
  assert.match(compErrs, /max complexity raised 40 -> 45/)
  assert.match(compErrs, /validateState raised 46 -> 52/)
  assert.match(compErrs, /new complexity debt allowlist added/)
})

test('a coverage ignore/exempt expiry pushed out is a relaxation, like the complexity allowlist', () => {
  const base = sampleBaselines()
  const baseFile = base.coverage.files['packages/bizsim-pack/src/lib/a.ts']
  assert.ok(baseFile)
  baseFile.ignore = { lines: [5], reason: 'unreachable', remove: 'when refactored', owner: 'human:bowhead', expires: '2027-03-31' }
  const pushed = structuredClone(base)
  const pushedFile = pushed.coverage.files['packages/bizsim-pack/src/lib/a.ts']
  assert.ok(pushedFile?.ignore)
  pushedFile.ignore.expires = '2099-12-31'
  assert.match(
    baselineRelaxationProblems({ base, current: pushed }).join('\n'),
    /ignore: expiry pushed out 2027-03-31 -> 2099-12-31/,
  )

  const baseExempt = sampleBaselines()
  baseExempt.coverage.exempt['packages/bizsim-pack/src/lib/x.ts'] = {
    reason: 'skip', remove: 'never', owner: 'human:bowhead', expires: '2027-03-31',
  }
  const pushedExempt = structuredClone(baseExempt)
  const exemption = pushedExempt.coverage.exempt['packages/bizsim-pack/src/lib/x.ts']
  assert.ok(exemption)
  exemption.expires = '2099-12-31'
  assert.match(
    baselineRelaxationProblems({ base: baseExempt, current: pushedExempt }).join('\n'),
    /exemption: expiry pushed out 2027-03-31 -> 2099-12-31/,
  )
})

test('baselineRelaxationProblems allows tightening across all three baselines', () => {
  const base = sampleBaselines()
  const tightened = structuredClone(base)
  tightened.coverage.branchFloor = 86
  const tightenedHost = tightened.coverage.files['packages/bizsim-pack/src/lib/a.ts']
  assert.ok(tightenedHost)
  tightenedHost.maxUncovered = 2
  tightened.mutants = { format: 1, total: 55, killed: 55, survivors: [] }
  tightened.complexity.max = 35
  tightened.complexity.allow['packages/bizsim-pack/src/lib/state.ts::validateState'] = debt(42)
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

    const waived = checkBaselineGuard(tmp, { baseRef: 'HEAD', allowRelax: `${BASELINE_PATHS.coverage}: approved new parser waiver` })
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

    const acked = checkBaselineGuard(tmp, { baseRef: 'HEAD', allowRelax: `${BASELINE_PATHS.complexity}: reviewed by user` })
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

test('the registered baseline-guard gate fails a relaxed baseline without an explicit --base', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-entry-'))
  const savedEnv = {
    gh: process.env.GITHUB_ACTIONS,
    base: process.env.BSIM_BASELINE_BASE,
    pr: process.env.GITHUB_BASE_REF,
    relax: process.env.BSIM_ALLOW_BASELINE_RELAX,
  }
  delete process.env.GITHUB_ACTIONS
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
    const relaxedFile = relaxed.files['packages/bizsim-pack/src/lib/a.ts']
    assert.ok(relaxedFile)
    relaxedFile.maxUncovered = 44
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.coverage), `${JSON.stringify(relaxed, null, 2)}\n`, 'utf8')

    const entry = GATE_LIST.find(([name]) => name === 'baseline-guard')
    assert.ok(entry, 'baseline-guard must stay registered in GATE_LIST')

    // The registered shape: the registry calls the gate with no options at all.
    const red = entry[1](tmp)
    assert.equal(red.ok, false, 'the registered gate must compare the working tree against the committed baseline')
    assert.match(red.errors.join('\n'), /maxUncovered raised 4 -> 44/)

    // A grant naming this baseline still downgrades its own relaxation to a
    // warning (CI --strict-warnings keeps it red); a free-text reason no longer
    // waives anything.
    process.env.BSIM_ALLOW_BASELINE_RELAX = `${BASELINE_PATHS.coverage}: approved by the baseline owner`
    const waived = entry[1](tmp)
    assert.equal(waived.ok, true, waived.errors.join('; '))
    assert.match((waived.warnings ?? []).join('\n'), /acknowledged \(approved by the baseline owner\)/)
    delete process.env.BSIM_ALLOW_BASELINE_RELAX

    // A grant for another baseline must not waive this one, and an unknown path
    // is an error rather than a silent no-op.
    process.env.BSIM_ALLOW_BASELINE_RELAX = `${BASELINE_PATHS.mutants}: unrelated waiver`
    const other = entry[1](tmp)
    assert.equal(other.ok, false, 'a grant for another baseline must not waive this relaxation')
    process.env.BSIM_ALLOW_BASELINE_RELAX = 'free text is no longer a grant'
    const unknown = entry[1](tmp)
    assert.equal(unknown.ok, false)
    assert.match(unknown.errors.join('\n'), /is not a baseline; grant one of/)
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
    if (savedEnv.gh === undefined) delete process.env.GITHUB_ACTIONS
    else process.env.GITHUB_ACTIONS = savedEnv.gh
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
  const saved = {
    gh: process.env.GITHUB_ACTIONS,
    base: process.env.BSIM_BASELINE_BASE,
    pr: process.env.GITHUB_BASE_REF,
  }
  delete process.env.GITHUB_ACTIONS
  delete process.env.BSIM_BASELINE_BASE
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
    if (saved.gh === undefined) delete process.env.GITHUB_ACTIONS
    else process.env.GITHUB_ACTIONS = saved.gh
    if (saved.base === undefined) delete process.env.BSIM_BASELINE_BASE
    else process.env.BSIM_BASELINE_BASE = saved.base
    if (saved.pr === undefined) delete process.env.GITHUB_BASE_REF
    else process.env.GITHUB_BASE_REF = saved.pr
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('a GitHub push without a PR base compares the committed baseline to the previous commit, not HEAD', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-push-'))
  const saved = {
    gh: process.env.GITHUB_ACTIONS,
    base: process.env.BSIM_BASELINE_BASE,
    pr: process.env.GITHUB_BASE_REF,
  }
  delete process.env.GITHUB_ACTIONS
  delete process.env.BSIM_BASELINE_BASE
  delete process.env.GITHUB_BASE_REF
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
    const relaxedFile = relaxed.files['packages/bizsim-pack/src/lib/a.ts']
    assert.ok(relaxedFile)
    relaxedFile.maxUncovered = 44
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.coverage), `${JSON.stringify(relaxed, null, 2)}\n`, 'utf8')
    git(['add', '-A'])
    git(['commit', '-m', 'relax'])

    process.env.GITHUB_ACTIONS = 'true'
    const result = checkBaselineGuard(tmp)
    assert.equal(result.base, 'HEAD~1')
    assert.equal(result.baseSource, 'ci-previous')
    assert.equal(result.ok, false, 'a committed push relaxation must not compare HEAD with itself')
    assert.match(result.errors.join('\n'), /maxUncovered raised 4 -> 44/)
  } finally {
    if (saved.gh === undefined) delete process.env.GITHUB_ACTIONS
    else process.env.GITHUB_ACTIONS = saved.gh
    if (saved.base === undefined) delete process.env.BSIM_BASELINE_BASE
    else process.env.BSIM_BASELINE_BASE = saved.base
    if (saved.pr === undefined) delete process.env.GITHUB_BASE_REF
    else process.env.GITHUB_BASE_REF = saved.pr
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('staticBaselineProblems validates lintRuleset format, overrides, and severity levels', () => {
  const badFormat = sampleBaselines()
  badFormat.lintRuleset = { format: 2, overrides: badFormat.lintRuleset.overrides }
  assert.match(staticBaselineProblems(badFormat).join('\n'), /lint-ruleset\.baseline\.json: expected format 1/)

  const emptyOverrides = sampleBaselines()
  emptyOverrides.lintRuleset = { format: 1, overrides: [] }
  assert.match(staticBaselineProblems(emptyOverrides).join('\n'), /lint-ruleset\.baseline\.json: overrides must be non-empty/)

  const badLevel = sampleBaselines()
  badLevel.lintRuleset.overrides[0]!.rules['no-var'] = 'silent'
  assert.match(staticBaselineProblems(badLevel).join('\n'), /invalid level.*silent/)
})

test('baselineRelaxationProblems rejects lint-ruleset downgrades/removals and allows tightening', () => {
  const base = sampleBaselines()

  const downgraded = structuredClone(base)
  downgraded.lintRuleset.overrides[0]!.rules['no-var'] = 'warn'
  downgraded.lintRuleset.overrides[0]!.rules['prefer-const'] = 'off'
  const downgradeErrs = baselineRelaxationProblems({ base, current: downgraded }).join('\n')
  assert.match(downgradeErrs, /no-var downgraded error -> warn/)
  assert.match(downgradeErrs, /prefer-const downgraded warn -> off/)

  const removedRule = structuredClone(base)
  delete removedRule.lintRuleset.overrides[0]!.rules['no-var']
  assert.match(baselineRelaxationProblems({ base, current: removedRule }).join('\n'), /rule no-var removed/)

  const removedOverride = structuredClone(base)
  removedOverride.lintRuleset.overrides = []
  assert.match(baselineRelaxationProblems({ base, current: removedOverride }).join('\n'), /override\[0\] removed/)

  const shrunkScope = structuredClone(base)
  shrunkScope.lintRuleset.overrides[0]!.files = 'packages/bizsim-pack/src/**/*.ts'
  assert.match(
    baselineRelaxationProblems({ base, current: shrunkScope }).join('\n'),
    /override\[0\].*scope glob packages\/bizsim-pack\/src\/\*\*\/\*\.\{ts,tsx\} removed/,
  )

  const widenedScope = structuredClone(base)
  widenedScope.lintRuleset.overrides[0]!.files = 'packages/bizsim-pack/src/**/*.{ts,tsx}, checks/**/*.ts'
  assert.deepEqual(baselineRelaxationProblems({ base, current: widenedScope }), [])

  const tightened = structuredClone(base)
  tightened.lintRuleset.overrides[0]!.rules['no-void'] = 'warn'
  tightened.lintRuleset.overrides[0]!.rules['prefer-const'] = 'error'
  tightened.lintRuleset.overrides[0]!.rules['new-strict-rule'] = 'error'
  tightened.lintRuleset.overrides.push({
    index: 1,
    files: 'tests/**/*.ts',
    rules: { 'no-var': 'error' },
  })
  assert.deepEqual(baselineRelaxationProblems({ base, current: tightened }), [])
})

test('checkBaselineGuard catches lint-ruleset downgrades against git base and rejects retired no-unknown-casts baseline unconditionally', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-ruleset-retired-'))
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

    // 1. Downgrading a lint rule in the working tree fails against HEAD.
    const downgraded = structuredClone(base.lintRuleset)
    downgraded.overrides[0]!.rules['no-var'] = 'off'
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.lintRuleset), `${JSON.stringify(downgraded, null, 2)}\n`, 'utf8')
    const redDowngrade = checkBaselineGuard(tmp, { baseRef: 'HEAD' })
    assert.equal(redDowngrade.ok, false)
    assert.match(redDowngrade.errors.join('\n'), /no-var downgraded error -> off/)

    // Restore clean lint-ruleset baseline, then resurrect retired zero-debt baseline.
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.lintRuleset), `${JSON.stringify(base.lintRuleset, null, 2)}\n`, 'utf8')
    const retired = path.join(tmp, 'checks/quality/no-unknown-casts.baseline.json')
    fs.writeFileSync(retired, '{"casts":[]}\n', 'utf8')
    const redRetired = checkBaselineGuard(tmp, { baseRef: 'HEAD', allowRelax: `${BASELINE_PATHS.mutants}: waiver cannot revive retired ledger` })
    assert.equal(redRetired.ok, false, 'retired zero-debt baseline must fail non-waivably')
    assert.match(redRetired.errors.join('\n'), /no-unknown-casts\.baseline\.json.*retired zero-debt baseline must not be recreated/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('baseline-guard rejects appended oxlint overrides that disable or downgrade rules', () => {
  const base = {
    lintRuleset: {
      overrides: [{ files: ['**/*.ts'], rules: { 'no-unused-vars': 'error' } }],
    },
  }
  const current = {
    lintRuleset: {
      overrides: [
        { files: ['**/*.ts'], rules: { 'no-unused-vars': 'error' } },
        { files: ['**/*.ts'], rules: { 'no-unused-vars': 'off' } },
      ],
    },
  }
  const problems = baselineRelaxationProblems({ base, current })
  assert.ok(problems.some(line => /override\[1\].*no-unused-vars.*off/.test(line)), problems.join('\n'))
})

test('baseline-guard protects document-debt.baseline.json and bootstraps only when absent from a valid git base', () => {
  const base = sampleBaselines()

  const badFormat = structuredClone(base)
  badFormat.documentDebt = { format: 2, maxPackLintAllow: 42, errorSwallowCeilings: base.documentDebt.errorSwallowCeilings }
  assert.match(staticBaselineProblems(badFormat).join('\n'), /document-debt\.baseline\.json: expected format 1/)

  const badAllow = structuredClone(base)
  badAllow.documentDebt.maxPackLintAllow = -1
  assert.match(staticBaselineProblems(badAllow).join('\n'), /maxPackLintAllow must be a non-negative integer/)

  const emptyCeilings = structuredClone(base)
  emptyCeilings.documentDebt.errorSwallowCeilings = {}
  assert.match(staticBaselineProblems(emptyCeilings).join('\n'), /errorSwallowCeilings\.emptyCatch must be a non-negative integer/)

  const extraKeyStatic = structuredClone(base)
  extraKeyStatic.documentDebt.errorSwallowCeilings.newKind = 999
  assert.match(staticBaselineProblems(extraKeyStatic).join('\n'), /errorSwallowCeilings\.newKind is not a recognized ceiling key/)

  const relaxed = structuredClone(base)
  relaxed.documentDebt.maxPackLintAllow = 43
  relaxed.documentDebt.errorSwallowCeilings.emptyCatch = 60
  relaxed.documentDebt.errorSwallowCeilings.newKind = 999
  delete relaxed.documentDebt.errorSwallowCeilings.catchContinue
  const relaxErrs = baselineRelaxationProblems({ base, current: relaxed }).join('\n')
  assert.match(relaxErrs, /maxPackLintAllow raised 42 -> 43/)
  assert.match(relaxErrs, /errorSwallowCeilings\.emptyCatch raised 59 -> 60/)
  assert.match(relaxErrs, /errorSwallowCeilings\.newKind added unexpectedly/)
  assert.match(relaxErrs, /errorSwallowCeilings\.catchContinue removed or non-numeric/)

  const badRelaxTypes = {
    documentDebt: {
      format: 1,
      maxPackLintAllow: 'bad',
      errorSwallowCeilings: { ...base.documentDebt.errorSwallowCeilings, emptyCatch: 1.5 },
    },
  }
  const typeRelaxErrs = baselineRelaxationProblems({ base, current: badRelaxTypes }).join('\n')
  assert.match(typeRelaxErrs, /maxPackLintAllow must be a non-negative integer/)
  assert.match(typeRelaxErrs, /errorSwallowCeilings\.emptyCatch must be a non-negative integer/)

  const tightened = structuredClone(base)
  tightened.documentDebt.maxPackLintAllow = 40
  tightened.documentDebt.errorSwallowCeilings.emptyCatch = 49
  assert.deepEqual(baselineRelaxationProblems({ base, current: tightened }), [])

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-guard-doc-debt-'))
  try {
    const git = (args: readonly string[]): string => execFileSync('git', args, { cwd: tmp, encoding: 'utf8', stdio: 'pipe' })
    git(['init'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])

    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof SampleBaselines, string]>) {
      if (key === 'documentDebt') continue
      const abs = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, `${JSON.stringify(base[key], null, 2)}\n`, 'utf8')
    }
    git(['add', '-A'])
    git(['commit', '-m', 'pre-document-debt'])

    const debtPath = path.join(tmp, BASELINE_PATHS.documentDebt)
    fs.mkdirSync(path.dirname(debtPath), { recursive: true })
    fs.writeFileSync(debtPath, `${JSON.stringify(base.documentDebt, null, 2)}\n`, 'utf8')
    assert.equal(checkBaselineGuard(tmp, { baseRef: 'HEAD' }).ok, true)

    // Invalid ref must NOT skip documentDebt delta.
    assert.equal(checkBaselineGuard(tmp, { baseRef: 'nonexistent-ref-xyz' }).ok, false)

    // Missing coverage-baseline.json at base must NOT be skipped.
    fs.unlinkSync(path.join(tmp, BASELINE_PATHS.coverage))
    const missingCov = checkBaselineGuard(tmp, { baseRef: 'HEAD' })
    assert.equal(missingCov.ok, false)
    fs.writeFileSync(path.join(tmp, BASELINE_PATHS.coverage), `${JSON.stringify(base.coverage, null, 2)}\n`, 'utf8')

    // Symlinked local document-debt.baseline.json must fail closed.
    const outsideDebt = path.join(tmp, 'outside-debt.json')
    fs.writeFileSync(outsideDebt, `${JSON.stringify(base.documentDebt, null, 2)}\n`, 'utf8')
    fs.unlinkSync(debtPath)
    fs.symlinkSync(outsideDebt, debtPath)
    const symlinkDebt = checkBaselineGuard(tmp, { baseRef: 'HEAD' })
    assert.equal(symlinkDebt.ok, false)
    assert.match(symlinkDebt.errors.join('\n'), /must be a regular file \(symlinks refused\)/)
    fs.unlinkSync(debtPath)
    fs.writeFileSync(debtPath, `${JSON.stringify(base.documentDebt, null, 2)}\n`, 'utf8')

    // Once committed, raising maxPackLintAllow must fail.
    git(['add', '-A'])
    git(['commit', '-m', 'with-document-debt'])
    const raised = structuredClone(base.documentDebt)
    raised.maxPackLintAllow = 43
    fs.writeFileSync(debtPath, `${JSON.stringify(raised, null, 2)}\n`, 'utf8')
    const afterCommit = checkBaselineGuard(tmp, { baseRef: 'HEAD' })
    assert.equal(afterCommit.ok, false)
    assert.match(afterCommit.errors.join('\n'), /maxPackLintAllow raised 42 -> 43/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
