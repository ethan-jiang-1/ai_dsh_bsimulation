import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { deriveGateHints } from '../../../packages/bizsim-pack/src/lib/gate-hints.ts'
import { computeIterationDiff } from '../../../packages/bizsim-pack/src/lib/iteration-diff.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { setCaseSimulationMethod } from '../../../packages/bizsim-pack/src/lib/method-set.ts'
import { readState, RUN_SCHEMA_VERSION, mutateState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  assertIsoCurrency,
  ceilExact,
  parseMethodUnit,
  resolvePayback,
  roundHalfAway,
} from '../../../packages/bizsim-pack/src/shared/methods/primitives.ts'
import { unitVocabularyError } from '../../../packages/bizsim-pack/src/shared/what-if.ts'
import { method as methodCmd } from '../../../packages/bizsim-pack/scripts/bsim/commands/method.ts'
import { rerun } from '../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import { freshRun, writeAssessment, writeBasis, writeScenarios } from '../../helpers/run.ts'

test('primitives separates duration scalars from per-period rates, validates ISO currencies, and unifies rounding/payback', () => {
  // Duration scalar vs per-period rate separation (M-05)
  const days = parseMethodUnit('days')
  assert.equal(days.durationUnit, 'day')
  assert.equal(days.ratePeriod, null)
  const cnDays = parseMethodUnit('天')
  assert.equal(cnDays.durationUnit, 'day')
  assert.equal(cnDays.ratePeriod, null)
  const monthlyRate = parseMethodUnit('CNY/month')
  assert.equal(monthlyRate.currency, 'CNY')
  assert.equal(monthlyRate.ratePeriod, 'month')
  assert.equal(monthlyRate.durationUnit, null)
  const weeklyRate = parseMethodUnit('orders/week')
  assert.equal(weeklyRate.ratePeriod, 'week')
  assert.equal(weeklyRate.durationUnit, null)

  // Extended SMB count denominators in unitVocabularyError
  for (const unit of ['CNY/click', 'CNY/return', 'orders/buyer', 'CNY/份', 'CNY/批']) {
    assert.equal(unitVocabularyError(unit), null, `expected valid SMB unit: ${unit}`)
  }
  assert.match(unitVocabularyError('¥/order') ?? '', /ambiguous symbol "¥"/)

  // ISO currency validation & full 12-ISO currency parsing (P1-3)
  assert.equal(assertIsoCurrency('CNY'), 'CNY')
  assert.equal(assertIsoCurrency('usd'), 'USD')
  assert.equal(parseMethodUnit('AUD/month').currency, 'AUD')
  assert.equal(parseMethodUnit('CAD').currency, 'CAD')
  assert.equal(parseMethodUnit('KRW/order').currency, 'KRW')
  assert.equal(parseMethodUnit('TWD/份').currency, 'TWD')
  assert.throws(() => assertIsoCurrency('¥'), /ISO currency/)
  assert.throws(() => assertIsoCurrency('万元'), /ISO currency/)

  // Exact rounding and ceiling
  assert.equal(roundHalfAway(1.005, 2), 1.01)
  assert.equal(roundHalfAway(-1.005, 2), -1.01)
  assert.equal(ceilExact(10.000000000001), 10)
  assert.equal(ceilExact(10.001), 11)

  // Unified payback resolution
  assert.deepEqual(resolvePayback([10, 20, 30]), { payback_kind: 'positive_from_start', payback_period: null })
  assert.deepEqual(resolvePayback([-100, 40, 80, 10]), { payback_kind: 'recovered', payback_period: 3 })
  // Dip -> brief recovery -> falls negative again stays unrecovered!
  assert.deepEqual(resolvePayback([-100, 120, -50]), { payback_kind: 'unrecovered', payback_period: null })
  assert.deepEqual(resolvePayback([-100, 20, 30]), { payback_kind: 'unrecovered', payback_period: null })
})

test('setCaseSimulationMethod allows pre-authorization switches, stays idempotent, and fails closed after basis_authorize or conflicts', () => {
  const runDir = freshRun({ type: 'quick_review' })
  assert.equal(readState(runDir).run_schema_version, RUN_SCHEMA_VERSION)
  assert.equal(RUN_SCHEMA_VERSION, 14)

  // 1. Switch cleanly at intake (no ask_receipt consumed)
  const res1 = setCaseSimulationMethod(runDir, 'multi-period-cashflow', { reason: 'capex ramp' })
  assert.equal(res1.changed, true)
  assert.equal(res1.state.simulation?.method, 'multi-period-cashflow')
  assert.equal(res1.state.run_schema_version, 14)
  assert.match(fs.readFileSync(path.join(runDir, 'CURRENT.md'), 'utf8'), /- simulation: multi-period-cashflow/)
  assert.match(fs.readFileSync(path.join(runDir, 'journal.md'), 'utf8'), /multi-period-cashflow/)

  // 2. Idempotent no-op when already set to same method
  const revBefore = readState(runDir).revision
  const resSame = setCaseSimulationMethod(runDir, 'multi-period-cashflow')
  assert.equal(resSame.changed, false)
  assert.equal(readState(runDir).revision, revBefore)

  // 3. Move to basis with Basis files, switch back to what-if BEFORE basis_authorize approve
  writeBasis(runDir)
  mutateState(runDir, (d) => { d.phase = 'basis'; d.basis_digest = null })
  const res2 = setCaseSimulationMethod(runDir, 'what-if', { reason: 'single store steady state' })
  assert.equal(res2.changed, true)
  assert.equal(res2.state.simulation?.method, 'what-if')

  // 4. Conflicting scenario artifact on disk blocks switch
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), '{}\n', 'utf8')
  assert.throws(
    () => setCaseSimulationMethod(runDir, 'multi-period-cashflow'),
    /conflicting scenario artifact/i,
  )
  fs.rmSync(path.join(runDir, 'scenarios/model.json'))

  // 5. After matching basis_authorize approve, switching MUST fail closed (P-03 security fix)
  const digest = basisDigest(runDir)
  appendDecision(runDir, {
    type: 'basis_authorize',
    option: 'approve',
    owner: 'operator',
    digest,
    note: 'approved what-if',
  })
  assert.throws(
    () => setCaseSimulationMethod(runDir, 'multi-period-cashflow'),
    /basis_authorize.*approved/i,
  )
  assert.equal(readState(runDir).simulation?.method, 'what-if')

  // 5b. CLI `bsim method set` executes cleanly on a fresh pre-auth case
  const cliRun = freshRun({ type: 'quick_review' })
  assert.equal(
    methodCmd.subcommands?.set?.run?.({
      positional: ['set', cliRun],
      flags: { method: 'multi-period-cashflow', reason: 'cli smoke', json: true },
    }),
    0,
  )
  assert.equal(readState(cliRun).simulation?.method, 'multi-period-cashflow')

  // 6. Simulated phase and unknown method fail closed
  mutateState(runDir, (d) => { d.phase = 'simulated'; d.basis_digest = digest })
  assert.throws(() => setCaseSimulationMethod(runDir, 'multi-period-cashflow'), /intake\|framed\|basis/)
  assert.throws(() => setCaseSimulationMethod(runDir, 'nonexistent'), /unknown simulation method/)

  // 7. Legacy v11 run without simulation fails closed without mutating state.json
  const v11Run = freshRun({ type: 'quick_review' })
  mutateState(v11Run, (d) => { d.run_schema_version = 11; delete d.simulation })
  const recPath = path.join(v11Run, 'RUN_RECORD.md')
  fs.writeFileSync(
    recPath,
    fs.readFileSync(recPath, 'utf8').replace(/\|\s*run_schema_version\s*\|\s*\d+\s*\|/, '| run_schema_version | 11 |'),
    'utf8',
  )
  writeCurrent(v11Run, readState(v11Run))
  assert.throws(() => setCaseSimulationMethod(v11Run, 'multi-period-cashflow'), /v12\+/)

  // 8. P0-2 fail-closed security guards: corrupt DECISIONS.md, symlinked DECISIONS.md,
  //    symlinked scenario artifact, blocked status, and frozen basis_digest all refuse mutation.
  const corruptDecRun = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(corruptDecRun, 'decisions'), { recursive: true })
  fs.writeFileSync(
    path.join(corruptDecRun, 'decisions/DECISIONS.md'),
    '# Decisions\n\n| id | type | phase | option | candidate | owner | status | note |\n'
    + '|---|---|---|---|---|---|---|---|\n'
    + '| DEC-001 | frame_run | intake | confirm |  | operator | recorded | dup1 |\n'
    + '| DEC-001 | frame_run | intake | confirm |  | operator | recorded | dup2 |\n',
    'utf8',
  )
  assert.throws(() => setCaseSimulationMethod(corruptDecRun, 'funnel-cohort'), /DEC-001|duplicate/i)
  assert.equal(readState(corruptDecRun).simulation?.method, 'what-if')

  const symDecRun = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(symDecRun, 'decisions'), { recursive: true })
  const outsideFile = path.join(path.dirname(symDecRun), 'outside-dec.md')
  fs.writeFileSync(outsideFile, '# outside\n', 'utf8')
  const decPath = path.join(symDecRun, 'decisions/DECISIONS.md')
  if (fs.existsSync(decPath)) fs.unlinkSync(decPath)
  fs.symlinkSync(outsideFile, decPath)
  assert.throws(() => setCaseSimulationMethod(symDecRun, 'funnel-cohort'), /symlink|escap|DECISIONS/i)
  assert.equal(readState(symDecRun).simulation?.method, 'what-if')

  const symScenRun = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(symScenRun, 'scenarios'), { recursive: true })
  fs.symlinkSync(path.join(symScenRun, 'does-not-exist.json'), path.join(symScenRun, 'scenarios/model.json'))
  assert.throws(() => setCaseSimulationMethod(symScenRun, 'funnel-cohort'), /symlink|escap|model\.json/i)
  assert.equal(readState(symScenRun).simulation?.method, 'what-if')

  const blockedRun = freshRun({ type: 'quick_review' })
  mutateState(blockedRun, (d) => { d.status = 'blocked' })
  assert.throws(() => setCaseSimulationMethod(blockedRun, 'funnel-cohort'), /status is blocked/i)

  const digestFrozenRun = freshRun({ type: 'quick_review' })
  mutateState(digestFrozenRun, (d) => { d.phase = 'basis'; d.basis_digest = 'a'.repeat(64) })
  assert.throws(() => setCaseSimulationMethod(digestFrozenRun, 'funnel-cohort'), /basis_digest is frozen/i)
})

test('bsim rerun snapshots state.json for cross-engine diff and deriveGateHints accepts methodId', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  mutateState(runDir, (d) => {
    d.phase = 'simulated'
    d.basis_digest = basisDigest(runDir)
  })
  writeCurrent(runDir, readState(runDir))

  assert.equal(rerun.run({ positional: ['rerun', runDir], flags: { reason: 'switch method test' } }), 0)
  assert.equal(fs.existsSync(path.join(runDir, 'history/iter-0/state.json')), true)
  const diff = computeIterationDiff(runDir)
  assert.equal(diff.available, true)
  assert.equal(diff.from, 0)
  assert.equal(diff.to, 1)

  const hints = deriveGateHints('scenario', ['missing scenarios/timeseries.json'], [], { methodId: 'multi-period-cashflow' })
  assert.ok(hints.some(h => h.file === 'scenarios/timeseries.json'))
})
