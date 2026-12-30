import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MUTANTS,
  applyMutantSource,
  baselineProblems,
  checksChangedSinceBaseline,
  needsClientBundleRebuild,
  onlySelectionErrors,
  orderMutantsForPool,
  resolveMutantWorkers,
  selectMutants,
  suiteConfigErrors,
  type MutantBaselineShape,
  type MutantSpec,
} from '../../../checks/mutants/run.ts'
import { packIdentity } from '../../../packages/bizsim-pack/src/lib/pack-id.ts'
import { checkRelease } from '../../../checks/gates/release.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

const spec = (id: string, name: string, suite: string): MutantSpec => ({
  id,
  name,
  file: 'packages/bizsim-pack/src/lib/document.ts',
  from: 'a',
  to: 'b',
  suite,
})

function gitIn(root: string, args: readonly string[]): string {
  const res = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd: root,
    encoding: 'utf8',
  })
  assert.equal(res.status, 0, `git ${args.join(' ')}: ${res.stderr}`)
  return res.stdout
}

test('a missing mutant suite is a config error, not KILLED', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-config-'))
  fs.mkdirSync(path.join(root, 'tests/lib/gates'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tests/lib/gates/present.spec.mjs'), '// present\n')
  try {
    const missing = suiteConfigErrors([
      spec('M1', 'fence-blind heading', 'tests/lib/gates/does-not-exist.spec.mjs'),
    ], root)
    assert.equal(missing.length, 1, missing.join('; '))
    assert.match(missing[0] ?? '', /M1/)
    assert.match(missing[0] ?? '', /tests\/lib\/gates\/does-not-exist\.spec\.mjs/)

    const directory = suiteConfigErrors([spec('M2', 'directory suite', 'tests/lib/gates')], root)
    assert.equal(directory.length, 1, directory.join('; '))
    assert.match(directory[0] ?? '', /M2/)

    assert.deepEqual(
      suiteConfigErrors([spec('M3', 'present', 'tests/lib/gates/present.spec.mjs')], root),
      [],
    )
    assert.deepEqual(suiteConfigErrors(MUTANTS), [], 'a curated mutant lost its suite')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a mutant suite must be a suite file, not any regular file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-suite-grammar-'))
  fs.mkdirSync(path.join(root, 'tests/lib/gates'), { recursive: true })
  fs.writeFileSync(path.join(root, 'tests/README.md'), '# readme\n')
  fs.writeFileSync(path.join(root, 'tests/lib/gates/real.spec.mjs'), '// real\n')
  try {
    const notSuite = suiteConfigErrors([spec('M1', 'readme', 'tests/README.md')], root)
    assert.equal(notSuite.length, 1, notSuite.join('; '))
    assert.match(notSuite[0] ?? '', /M1/)
    assert.match(notSuite[0] ?? '', /not a suite file/)

    assert.deepEqual(
      suiteConfigErrors([spec('M2', 'real', 'tests/lib/gates/real.spec.mjs')], root),
      [],
    )
    const missing = suiteConfigErrors([spec('M3', 'missing', 'tests/lib/gates/nope.spec.mjs')], root)
    assert.match(missing[0] ?? '', /not a regular file/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an unknown mutant --only id is a configuration error', () => {
  assert.deepEqual(onlySelectionErrors([]), [])
  assert.deepEqual(onlySelectionErrors(['--only', 'M1']), [])

  const unknown = onlySelectionErrors(['--only', 'M999'])
  assert.equal(unknown.length, 1, unknown.join('; '))
  assert.match(unknown[0] ?? '', /M999/)

  const missing = onlySelectionErrors(['--only'])
  assert.equal(missing.length, 1, missing.join('; '))
  assert.match(missing[0] ?? '', /needs a mutant id/)
})

const goodBaseline = {
  format: 1,
  at: '2026-11-25T00:00:00.000Z',
  commit: 'a'.repeat(40),
  packDigest: 'b'.repeat(64),
  total: MUTANTS.length,
  killed: MUTANTS.length,
  survivors: [],
}

test('the tracked mutation baseline names every defect and its run', () => {
  const file = path.join(ROOT, 'checks/mutants/baseline.json')
  const baseline = JSON.parse(fs.readFileSync(file, 'utf8')) as MutantBaselineShape
  assert.deepEqual(baselineProblems({ baseline, mutants: MUTANTS }).errors, [])
  assert.ok(
    baseline.durationMs === undefined || (typeof baseline.durationMs === 'number' && baseline.durationMs > 0),
    'a recorded baseline may name its run duration',
  )
})

test('a baseline that lags the mutant list is an error, not a silent count', () => {
  const { errors } = baselineProblems({
    baseline: { ...goodBaseline, total: MUTANTS.length - 1, killed: MUTANTS.length - 1 },
    mutants: MUTANTS,
  })
  assert.match(errors.join('; '), new RegExp(`records ${MUTANTS.length - 1} mutants, run\\.ts defines ${MUTANTS.length}`))
})

test('a recorded survivor is an error: a baseline is all-killed', () => {
  const { errors } = baselineProblems({ baseline: { ...goodBaseline, killed: MUTANTS.length - 1, survivors: ['M1'] }, mutants: MUTANTS })
  assert.match(errors.join('; '), /1 surviving mutant/)
})

test('a pack that moved since the run is a warning, not a red test', () => {
  const { errors, warnings } = baselineProblems({ baseline: goodBaseline, mutants: MUTANTS, packDigest: 'c'.repeat(64) })
  assert.deepEqual(errors, [])
  assert.match(warnings.join('; '), /the pack changed since the mutation baseline/)
})

test('pack digest drift during daily development stays advisory rather than breaking pnpm test', () => {
  const file = path.join(ROOT, 'checks/mutants/baseline.json')
  const baseline = JSON.parse(fs.readFileSync(file, 'utf8')) as MutantBaselineShape
  const digest = packIdentity(path.join(ROOT, 'packages/bizsim-pack')).digest
  assert.deepEqual(baselineProblems({ baseline, mutants: MUTANTS, packDigest: digest }).errors, [])
})

test('resolveMutantWorkers bounds pool parallelism by mutant count and BSIM_MUTANT_WORKERS', () => {
  assert.equal(resolveMutantWorkers(1, { BSIM_MUTANT_WORKERS: '8' }), 1)
  assert.equal(resolveMutantWorkers(10, { BSIM_MUTANT_WORKERS: '3' }), 3)
  assert.equal(resolveMutantWorkers(4, { BSIM_MUTANT_WORKERS: '10' }), 4)
  assert.ok(resolveMutantWorkers(62, { BSIM_MUTANT_WORKERS: 'invalid' }) >= 1)
  assert.ok(resolveMutantWorkers(62, {}) <= 6)
})

test('orderMutantsForPool schedules slow suites first while preserving original indices', () => {
  const ordered = orderMutantsForPool([
    spec('M1', 'fast-spec', 'tests/lib/gates/artifact-gates.spec.ts'),
    spec('M2', 'checks-suite', 'tests/checks/release/boot-workspace.test.ts'),
    spec('M3', 'e2e-suite', 'tests/cli/export.e2e.ts'),
    spec('M4', 'doc-only', 'tests/checks/gates/document-only.test.ts'),
  ])
  assert.deepEqual(
    ordered.map(entry => [entry.mutant.id, entry.index]),
    [['M3', 2], ['M4', 3], ['M2', 1], ['M1', 0]],
  )
})

test('applyMutantSource replaces single and dual mutation sites and rejects missing or ambiguous matches', () => {
  const okSingle = applyMutantSource('const x = a;', { ...spec('M1', 'single', 'tests/lib/a.spec.ts'), from: 'a', to: 'b' })
  assert.deepEqual(okSingle, { next: 'const x = b;', error: null })

  const okDual = applyMutantSource('foo and bar', {
    ...spec('M2', 'dual', 'tests/lib/a.spec.ts'),
    from: 'foo',
    to: 'baz',
    alsoFrom: 'bar',
    alsoTo: 'qux',
  })
  assert.deepEqual(okDual, { next: 'baz and qux', error: null })

  const missing = applyMutantSource('const x = z;', { ...spec('M3', 'missing', 'tests/lib/a.spec.ts'), from: 'a', to: 'b' })
  assert.equal(missing.next, null)
  assert.match(missing.error ?? '', /found 0/)

  const ambiguous = applyMutantSource('a + a', { ...spec('M4', 'ambiguous', 'tests/lib/a.spec.ts'), from: 'a', to: 'b' })
  assert.equal(ambiguous.next, null)
  assert.match(ambiguous.error ?? '', /found 2/)
})

test('selectMutants supports --files, --changed-since, zero-match exit, and mutually exclusive / --record-baseline conflicts', () => {
  const sample: MutantSpec[] = [
    { ...spec('M1', 'doc', 'tests/lib/a.spec.ts'), file: 'packages/bizsim-pack/src/lib/document.ts' },
    { ...spec('M2', 'state', 'tests/lib/b.spec.ts'), file: 'packages/bizsim-pack/src/lib/state.ts' },
    { ...spec('M3', 'ledger', 'tests/lib/c.spec.ts'), file: 'packages/bizsim-pack/src/lib/ledger.ts' },
  ]

  // --files normalizes leading ./ and backslashes and filters matching mutants
  const byFiles = selectMutants([
    '--files',
    './packages\\bizsim-pack\\src\\lib\\state.ts, packages/bizsim-pack/src/lib/ledger.ts',
  ], sample)
  assert.deepEqual(byFiles.errors, [])
  assert.equal(byFiles.mode, 'files')
  assert.equal(byFiles.emptyNotice, null)
  assert.deepEqual(byFiles.selected.map(m => m.id), ['M2', 'M3'])

  // --files missing value or matching 0 mutants fails closed
  const missingFiles = selectMutants(['--files'], sample)
  assert.match(missingFiles.errors.join('\n'), /--files needs/)
  const emptyFiles = selectMutants(['--files', 'packages/bizsim-pack/src/lib/nope.ts'], sample)
  assert.match(emptyFiles.errors.join('\n'), /matched no curated mutant/)

  // --changed-since filters matching mutants and returns emptyNotice on 0 matching files
  const byChanged = selectMutants(['--changed-since', 'HEAD~1'], sample, {
    changedFiles: ref => ({ ok: ref === 'HEAD~1', files: ['./packages/bizsim-pack/src/lib/state.ts'] }),
  })
  assert.deepEqual(byChanged.errors, [])
  assert.equal(byChanged.mode, 'changed-since')
  assert.equal(byChanged.emptyNotice, null)
  assert.deepEqual(byChanged.selected.map(m => m.id), ['M2'])

  const changedZero = selectMutants(['--changed-since', 'origin/main'], sample, {
    changedFiles: () => ({ ok: true, files: ['docs/engineering/testing.md'] }),
  })
  assert.deepEqual(changedZero.errors, [])
  assert.deepEqual(changedZero.selected, [])
  assert.match(changedZero.emptyNotice ?? '', /0 selected/)

  const changedBadGit = selectMutants(['--changed-since', 'bad-ref'], sample, {
    changedFiles: () => ({ ok: false, files: [], error: 'unknown revision bad-ref' }),
  })
  assert.match(changedBadGit.errors.join('\n'), /unknown revision bad-ref/)

  const changedMissingArg = selectMutants(['--changed-since'], sample)
  assert.match(changedMissingArg.errors.join('\n'), /--changed-since needs/)
  assert.match(selectMutants(['--changed-since', '--list'], sample).errors.join('\n'), /--changed-since needs/)

  // Mutually exclusive selection flags and --record-baseline combinations fail closed
  const conflictOnlyFiles = selectMutants(['--only', 'M1', '--files', 'packages/bizsim-pack/src/lib/state.ts'], sample)
  assert.match(conflictOnlyFiles.errors.join('\n'), /mutually exclusive/)

  const conflictFilesChanged = selectMutants([
    '--files', 'packages/bizsim-pack/src/lib/state.ts', '--changed-since', 'HEAD~1',
  ], sample)
  assert.match(conflictFilesChanged.errors.join('\n'), /mutually exclusive/)

  for (const args of [
    ['--record-baseline', '--only', 'M1'],
    ['--record-baseline', '--files', 'packages/bizsim-pack/src/lib/state.ts'],
    ['--record-baseline', '--changed-since', 'HEAD~1'],
  ]) {
    const recErr = selectMutants(args, sample)
    assert.match(recErr.errors.join('\n'), /--record-baseline needs the full set/, args.join(' '))
  }
})

test('mutants --changed-since selects a renamed mutated file from its old path', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-changed-since-rename-'))
  try {
    fs.mkdirSync(path.join(root, 'packages/bizsim-pack/src/lib'), { recursive: true })
    fs.writeFileSync(path.join(root, 'packages/bizsim-pack/src/lib/document.ts'), 'export const x = 1\n')
    fs.writeFileSync(path.join(root, 'README.md'), 'x\n')
    gitIn(root, ['init', '-q'])
    gitIn(root, ['add', '.'])
    gitIn(root, ['commit', '-q', '-m', 'initial'])
    gitIn(root, ['mv', 'packages/bizsim-pack/src/lib/document.ts', 'packages/bizsim-pack/src/lib/document-moved.ts'])
    gitIn(root, ['commit', '-q', '-m', 'rename the mutated module'])

    const selection = selectMutants(
      ['--changed-since', 'HEAD~1'],
      [spec('M1', 'renamed module', 'tests/lib/x.spec.ts')],
      { root },
    )
    assert.deepEqual(selection.errors, [])
    assert.equal(selection.mode, 'changed-since')
    assert.equal(selection.emptyNotice, null)
    assert.deepEqual(selection.selected.map(entry => entry.id), ['M1'])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the runtime mutant report names the commit and pack digest it measured', () => {
  const source = fs.readFileSync(path.join(ROOT, 'checks/mutants/run.ts'), 'utf8')
  assert.match(
    source,
    /commit: startedCommit, packDigest: startedDigest, killed, total: results\.length, results/,
  )
})

test('strict release refuses a mutation baseline that no longer measures the current pack', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-strict-release-'))
  try {
    fs.mkdirSync(path.join(tmpRoot, 'packages/bizsim-pack'), { recursive: true })
    fs.mkdirSync(path.join(tmpRoot, 'checks/mutants'), { recursive: true })
    fs.writeFileSync(path.join(tmpRoot, 'package.json'), JSON.stringify({ version: '0.7.3' }))
    fs.writeFileSync(
      path.join(tmpRoot, 'packages/bizsim-pack/package.json'),
      JSON.stringify({ name: 'dsh-bizsim-pack', version: '0.7.3', files: ['package.json'] }),
    )
    const baselinePath = path.join(tmpRoot, 'checks/mutants/baseline.json')
    fs.writeFileSync(baselinePath, JSON.stringify({ ...goodBaseline, packDigest: '0'.repeat(64) }))

    const staleStrict = checkRelease(tmpRoot, { strictRelease: true })
    assert.equal(staleStrict.errors.some(error => error.includes('mutants baseline: the pack changed')), true,
      'strict release must refuse a stale mutation baseline')

    const staleDaily = checkRelease(tmpRoot, { strictRelease: false })
    assert.equal(staleDaily.errors.some(error => error.includes('mutants baseline: the pack changed')), false,
      'daily non-strict checks must keep baseline pack drift advisory')

    const currentDigest = packIdentity(path.join(tmpRoot, 'packages/bizsim-pack')).digest
    fs.writeFileSync(baselinePath, JSON.stringify({ ...goodBaseline, packDigest: currentDigest }))
    const freshStrict = checkRelease(tmpRoot, { strictRelease: true })
    assert.equal(freshStrict.errors.some(error => error.includes('mutants baseline: the pack changed')), false,
      'strict release must accept a baseline matching the current pack digest')
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
})

test('selectMutants supports --flag=value and rejects unknown flags instead of running all', () => {
  const eq = selectMutants(['--only=M1'], MUTANTS)
  assert.deepEqual(eq.errors, [])
  assert.equal(eq.mode, 'only')
  assert.equal(eq.selected.length, 1)
  assert.equal(eq.selected[0]?.id, 'M1')

  const filesEq = selectMutants(['--files=packages/bizsim-pack/src/lib/document.ts'], MUTANTS)
  assert.deepEqual(filesEq.errors, [])
  assert.equal(filesEq.mode, 'files')
  assert.ok(filesEq.selected.length > 0)

  const typo = selectMutants(['--record-baselin'], MUTANTS)
  assert.equal(typo.selected.length, 0)
  assert.match(typo.errors.join('; '), /unknown flag.*--record-baselin/)
})

test('needsClientBundleRebuild matches client, shared, and bundler sources symmetrically with prove-red', () => {
  assert.equal(needsClientBundleRebuild('packages/bizsim-pack/src/client/cases/cases.tsx'), true)
  assert.equal(needsClientBundleRebuild('./packages/bizsim-pack/src/shared/what-if.ts'), true)
  assert.equal(needsClientBundleRebuild('tools/build/client.ts'), true)
  assert.equal(needsClientBundleRebuild('packages/bizsim-pack/src/lib/document.ts'), false)
  assert.equal(needsClientBundleRebuild('checks/gates/document-only.ts'), false)
  assert.equal(needsClientBundleRebuild('probes/eval/oracle.ts'), false)
})

test('baselineProblems warns when checks/ or probes/eval/ moved after the baseline commit and excludes baseline.json', () => {
  const targeted = baselineProblems({
    baseline: goodBaseline,
    mutants: MUTANTS,
    checksChangedFiles: ['checks/gates/document-only.ts', 'probes/eval/oracle.ts'],
  })
  assert.deepEqual(targeted.errors, [])
  assert.match(targeted.warnings.join('\n'), /mutant-targeted checks\/ or probes\/eval\/ changed since the mutation baseline/)
  assert.match(targeted.warnings.join('\n'), /--changed-since aaaaaaaa/)

  const nonTargeted = baselineProblems({
    baseline: goodBaseline,
    mutants: MUTANTS,
    otherChecksChangedFiles: ['checks/gates/pack.ts'],
  })
  assert.deepEqual(nonTargeted.errors, [])
  assert.match(nonTargeted.warnings.join('\n'), /no curated mutant directly targets those file\(s\)/)
  assert.doesNotMatch(nonTargeted.warnings.join('\n'), /--changed-since/)

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-checks-changed-'))
  try {
    fs.mkdirSync(path.join(root, 'checks/mutants'), { recursive: true })
    fs.mkdirSync(path.join(root, 'checks/gates'), { recursive: true })
    fs.writeFileSync(path.join(root, 'checks/mutants/baseline.json'), '{"total":1}\n')
    fs.writeFileSync(path.join(root, 'checks/gates/document-only.ts'), 'export const a = 1\n')
    fs.writeFileSync(path.join(root, 'checks/gates/pack.ts'), 'export const b = 1\n')
    gitIn(root, ['init', '-q'])
    gitIn(root, ['add', '.'])
    gitIn(root, ['commit', '-q', '-m', 'base'])
    const baseCommit = gitIn(root, ['rev-parse', 'HEAD']).trim()

    fs.writeFileSync(path.join(root, 'checks/mutants/baseline.json'), '{"total":2}\n')
    gitIn(root, ['add', 'checks/mutants/baseline.json'])
    gitIn(root, ['commit', '-q', '-m', 'update baseline only'])
    assert.deepEqual(
      checksChangedSinceBaseline(root, baseCommit, [{ ...spec('M1', 'doc-only', 'tests/lib/x.spec.ts'), file: 'checks/gates/document-only.ts' }]),
      { mutantTargeted: [], other: [] },
    )

    fs.writeFileSync(path.join(root, 'checks/gates/pack.ts'), 'export const b = 2\n')
    gitIn(root, ['add', 'checks/gates/pack.ts'])
    gitIn(root, ['commit', '-q', '-m', 'change non-mutant gate'])
    assert.deepEqual(
      checksChangedSinceBaseline(root, baseCommit, [{ ...spec('M1', 'doc-only', 'tests/lib/x.spec.ts'), file: 'checks/gates/document-only.ts' }]),
      { mutantTargeted: [], other: ['checks/gates/pack.ts'] },
    )

    fs.writeFileSync(path.join(root, 'checks/gates/document-only.ts'), 'export const a = 2\n')
    gitIn(root, ['add', 'checks/gates/document-only.ts'])
    gitIn(root, ['commit', '-q', '-m', 'change mutant-targeted gate'])
    assert.deepEqual(
      checksChangedSinceBaseline(root, baseCommit, [{ ...spec('M1', 'doc-only', 'tests/lib/x.spec.ts'), file: 'checks/gates/document-only.ts' }]),
      { mutantTargeted: ['checks/gates/document-only.ts'], other: ['checks/gates/pack.ts'] },
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('curated mutants cover presets, probes/eval, src/shared, and whole-client suites', () => {
  assert.ok(MUTANTS.some(m => m.file.endsWith('cordis.patch.yml')))
  assert.ok(MUTANTS.some(m => m.file.startsWith('packages/bizsim-pack/presets/')))
  assert.ok(MUTANTS.some(m => m.file === 'probes/eval/oracle.ts'))
  assert.ok(MUTANTS.some(m => m.file === 'probes/eval/stats.ts'))
  assert.ok(MUTANTS.some(m => m.file === 'probes/eval/fixtures.ts'))
  assert.ok(MUTANTS.some(m => m.file.startsWith('packages/bizsim-pack/src/shared/')))
  assert.ok(MUTANTS.some(m => m.file.startsWith('packages/bizsim-pack/src/client/') && /dsh-whole-client-.*\.vitest\.ts$/.test(m.suite)))
})

test('every curated mutant anchor resolves uniquely in its target file', () => {
  const anchorErrors: string[] = []
  for (const mutant of MUTANTS) {
    const abs = path.join(ROOT, mutant.file)
    let source: string
    try {
      source = fs.readFileSync(abs, 'utf8')
    } catch {
      anchorErrors.push(`${mutant.id}: unreadable target file ${mutant.file}`)
      continue
    }
    const applied = applyMutantSource(source, mutant)
    if (applied.error !== null) anchorErrors.push(`${mutant.id}: ${applied.error}`)
  }
  assert.deepEqual(anchorErrors, [], `broken curated mutant anchor(s):\n${anchorErrors.join('\n')}`)
})

test('release gate rejects broken mutant anchors when checks/mutants/run.ts exists in root', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-release-anchor-'))
  try {
    fs.mkdirSync(path.join(tmpRoot, 'packages/bizsim-pack'), { recursive: true })
    fs.writeFileSync(path.join(tmpRoot, 'package.json'), JSON.stringify({ version: '0.7.3' }))
    fs.writeFileSync(
      path.join(tmpRoot, 'packages/bizsim-pack/package.json'),
      JSON.stringify({ name: 'dsh-bizsim-pack', version: '0.7.3', files: ['package.json'] }),
    )

    const withoutRunner = checkRelease(tmpRoot)
    assert.equal(
      withoutRunner.errors.some(error => error.startsWith('mutants anchor:')),
      false,
      'synthetic fixture roots without checks/mutants/run.ts must not trigger mutant anchor errors',
    )

    fs.mkdirSync(path.join(tmpRoot, 'checks/mutants'), { recursive: true })
    fs.writeFileSync(path.join(tmpRoot, 'checks/mutants/run.ts'), '// marker\n')
    const withBrokenAnchors = checkRelease(tmpRoot)
    assert.equal(
      withBrokenAnchors.errors.some(error => error.startsWith('mutants anchor: M1:')),
      true,
      'real checkout roots containing checks/mutants/run.ts must fail closed on missing mutant targets',
    )
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
})
