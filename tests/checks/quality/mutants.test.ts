import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MUTANTS,
  applyMutantSource,
  baselineProblems,
  onlySelectionErrors,
  orderMutantsForPool,
  resolveMutantWorkers,
  suiteConfigErrors,
  type MutantBaselineShape,
  type MutantSpec,
} from '../../../checks/mutants/run.ts'
import { packIdentity } from '../../../packages/bizsim-pack/src/lib/pack-id.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

const spec = (id: string, name: string, suite: string): MutantSpec => ({
  id,
  name,
  file: 'packages/bizsim-pack/src/lib/document.ts',
  from: 'a',
  to: 'b',
  suite,
})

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

  const unknown = onlySelectionErrors(['--only', 'M99'])
  assert.equal(unknown.length, 1, unknown.join('; '))
  assert.match(unknown[0] ?? '', /M99/)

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
