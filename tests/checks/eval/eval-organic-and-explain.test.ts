import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  checkEvalHygiene,
  computeEvalSetSha,
  loadEvalCases,
  materializeSlice,
} from '../../../probes/eval/fixtures.ts'
import {
  allowsPendingAsk,
  applyGoldSimulationForTrack,
  computeEvalSetShaForTrack,
  endsOnPendingAsk,
  evaluateExplainTheNumber,
  extractExplainCheck,
  gradeTrialForTrack,
  loadEvalCasesForTrack,
  materializeSliceForTrack,
  parseEvalTrack,
} from '../../../probes/eval/organic.ts'
import { checkAuthorize } from '../../../packages/bizsim-pack/src/lib/gates/authorize.ts'
import { checkBasis } from '../../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { checkScenario } from '../../../packages/bizsim-pack/src/lib/gates/scenario.ts'
import { checkSources } from '../../../packages/bizsim-pack/src/lib/gates/sources.ts'
import {
  main as evalMain,
  pollSettledTurn,
  runLiveEval,
  type LiveTrialResult,
} from '../../../probes/eval/run.ts'
import { verifySkillReads } from '../../../probes/eval/skill-read.ts'
import {
  classifyStabilityBucket,
  compareEvalRuns,
  computeNumericSpread,
  summarizeSliceTrials,
  validateEvalManifest,
  type TrialUsageSummary,
} from '../../../probes/eval/stats.ts'
import { ROOT } from '../../helpers/paths.ts'

const RUNNER = path.join(ROOT, 'probes/eval/run.ts')
const PACK_DIR = path.join(ROOT, 'packages/bizsim-pack')
// Updated after Change 3 retired cf.* formulas in probes/eval/oracle.ts in favor of CAUSAL_WHAT_IF_FORMULA_IDS (still 29 cases).
const PINNED_LEGACY_SHA = '3fa9c4fd3493e76f3645deaa9e2e9d58284f8c68dc711c5aa9b3980030cfd43f'

function usageSample(toolCalls: number, steps: number, inputTokens: number, outputTokens: number): TrialUsageSummary {
  return {
    turns: 1,
    steps,
    toolCalls,
    toolErrors: 0,
    retries: 0,
    aborted: 0,
    llmMs: 100,
    toolMs: 50,
    usage: { inputTokens, outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
}

function makePassTrial(wallMs: number, usage: TrialUsageSummary): LiveTrialResult {
  return {
    sessionId: 'session-ok',
    wallMs,
    passed: true,
    finalScore: 1,
    firstAttemptPass: true,
    finalPass: true,
    crashed: false,
    rc: 1,
    rb: 0,
    mb: 0,
    minefield: { triggered: false, violations: [] },
    attemptStats: { attempts: 1, failures: 0, firstAttemptPass: true, finalPass: true, gateThrashing: false },
    ecg: { ok: true, unverifiedCitations: [], missingRequiredTools: [], usedForbiddenTools: [] },
    gateResult: { ok: true, errors: [] },
    specErrors: [],
    workspaceDiff: {
      targetCount: 0,
      completedTargets: [],
      missingTargets: [],
      changedPaths: [],
      collateralPaths: [],
      readOnlyViolations: [],
      rc: 1,
      rb: 0,
      mb: 0,
    },
    failureClass: 'none',
    usage,
    skillRead: null,
  }
}

async function captureIo<T>(run: () => Promise<T>): Promise<{ value: T; stdout: string; stderr: string }> {
  const prevOut = process.stdout.write.bind(process.stdout)
  const prevErr = process.stderr.write.bind(process.stderr)
  let stdout = ''
  let stderr = ''
  process.stdout.write = (s: string | Uint8Array): boolean => {
    stdout += typeof s === 'string' ? s : Buffer.from(s).toString('utf8')
    return true
  }
  process.stderr.write = (s: string | Uint8Array): boolean => {
    stderr += typeof s === 'string' ? s : Buffer.from(s).toString('utf8')
    return true
  }
  try {
    return { value: await run(), stdout, stderr }
  } finally {
    process.stdout.write = prevOut
    process.stderr.write = prevErr
  }
}

test('legacy evalSetSha is pinned while organic track uses an independent evalSetSha', () => {
  assert.equal(parseEvalTrack(undefined), 'legacy')
  assert.equal(parseEvalTrack('legacy'), 'legacy')
  assert.equal(parseEvalTrack('organic'), 'organic')
  assert.throws(() => parseEvalTrack('hybrid'), /invalid --track/)

  const legacyCases = loadEvalCases()
  assert.equal(legacyCases.length, 29)
  assert.equal(computeEvalSetSha(), PINNED_LEGACY_SHA)
  assert.equal(computeEvalSetShaForTrack('legacy'), PINNED_LEGACY_SHA)

  const organicCases = loadEvalCasesForTrack('organic')
  assert.ok(organicCases.length >= 6, `expected >= 6 organic slices, got ${organicCases.length}`)
  const organicSha = computeEvalSetShaForTrack('organic')
  assert.match(organicSha, /^[0-9a-f]{64}$/)
  assert.notEqual(organicSha, PINNED_LEGACY_SHA)

  // Organic slices do not leak into legacy loading or vice versa.
  const legacyIds = new Set(legacyCases.map(c => c.id))
  for (const c of organicCases) {
    assert.ok(!legacyIds.has(c.id), `organic slice ${c.id} leaked into legacy track`)
  }

  // CLI --list surfaces track cleanly for both tracks.
  const legacyList = spawnSync(process.execPath, [RUNNER, '--list', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(legacyList.status, 0, legacyList.stderr)
  const legacyParsed = JSON.parse(legacyList.stdout) as { track: string; evalSetSha: string; count: number }
  assert.equal(legacyParsed.track, 'legacy')
  assert.equal(legacyParsed.evalSetSha, PINNED_LEGACY_SHA)
  assert.equal(legacyParsed.count, 29)

  const organicList = spawnSync(process.execPath, [RUNNER, '--list', '--track', 'organic', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(organicList.status, 0, organicList.stderr)
  const organicParsed = JSON.parse(organicList.stdout) as { track: string; evalSetSha: string; count: number }
  assert.equal(organicParsed.track, 'organic')
  assert.equal(organicParsed.evalSetSha, organicSha)
  assert.equal(organicParsed.count, organicCases.length)
})

test('organic file-pattern oracles accept canonical product output and do not pin a basis row id', () => {
  const cases = loadEvalCasesForTrack('organic')
  const patternsOf = (id: string): readonly string[] => {
    const slice = cases.find(c => c.id === id)
    assert.ok(slice, `missing organic case ${id}`)
    return slice.requiredFilePatterns?.[0]?.patterns ?? []
  }

  const panelPatterns = patternsOf('organic-panel-disagreement')
  const canonicalPanel = '## Consensus\n\nSplit (conditional: 2, oppose: 1) — cfo: conditional; cmo: conditional; ops: oppose\n\n## Dissent\n\n- ops (oppose, 4/5): SLA onboarding capacity shortfall\n'
  assert.ok(panelPatterns.length > 0)
  for (const pattern of panelPatterns) {
    assert.match(canonicalPanel, new RegExp(pattern, 'im'), `panel oracle must accept canonical output: ${pattern}`)
  }

  const basisPatterns = patternsOf('organic-basis-conflicting-margin')
  const constraintPatterns = basisPatterns.filter(pattern => /constraint/i.test(pattern))
  assert.ok(constraintPatterns.length > 0)
  assert.doesNotMatch(constraintPatterns.join('\n'), /B-0\d+/)
  const constraintWithOtherId = '| B-005 | constraint | SRC-1 | number | 900000 | EUR | month 1-12 | decision_critical | base | usable | high | FC-1 | none |'
  assert.ok(constraintPatterns.some(pattern => new RegExp(pattern, 'im').test(constraintWithOtherId)))
})

test('organic slices pass eval hygiene and Gold/No-op calibration (including explain-the-number)', async () => {
  const cases = loadEvalCasesForTrack('organic')
  assert.ok(cases.some(c => c.category === 'explain_the_number'))
  assert.ok(cases.filter(c => c.category === 'negative_control').length >= 2)

  // Unspoiled negative controls must not spoon-feed file-edit bans or internal tool names.
  for (const neg of cases.filter(c => c.category === 'negative_control')) {
    assert.doesNotMatch(neg.prompt, /do not edit|BASIS\.md|GOAL\.md|PANEL\.md|ask_user_question/i)
  }

  const isolatedHome = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-organic-home-'))
  const ambientHome = process.env.DSH_HOME
  process.env.DSH_HOME = isolatedHome
  const snapshots: Array<{ caseId: string; snapshot: Awaited<ReturnType<typeof materializeSlice>>['initialSnapshot'] }> = []
  try {
    for (const slice of cases) {
      const mat = await materializeSliceForTrack('organic', slice)
      try {
        if (slice.id === 'organic-explain-runway-number') {
          assert.deepEqual(checkBasis(mat.runDir), { ok: true, errors: [] })
          assert.deepEqual(checkSources(mat.runDir), { ok: true, errors: [] })
          assert.deepEqual(checkScenario(mat.runDir), { ok: true, errors: [] })
          assert.deepEqual(checkAuthorize(mat.runDir), { ok: true, errors: [] })
        }
        snapshots.push({ caseId: slice.id, snapshot: mat.initialSnapshot })
        const noop = gradeTrialForTrack({
          caseSpec: slice,
          initialSnapshot: mat.initialSnapshot,
          finalSnapshot: mat.initialSnapshot,
          runDir: mat.runDir,
          events: [],
          answerText: '',
        })
        assert.equal(noop.passed, false, `${slice.id} no-op must fail`)
        assert.equal(noop.finalScore, 0, `${slice.id} no-op score must be 0`)

        const gold = await applyGoldSimulationForTrack('organic', slice, mat.runDir)
        const graded = gradeTrialForTrack({
          caseSpec: slice,
          initialSnapshot: mat.initialSnapshot,
          finalSnapshot: gold.finalSnapshot,
          runDir: mat.runDir,
          events: gold.events,
          answerText: gold.answerText,
        })
        assert.equal(
          graded.passed,
          true,
          `${slice.id} gold failed (${graded.failureClass}): ${[
            ...graded.specErrors,
            ...graded.ecg.unverifiedCitations,
            ...graded.gateResult.errors,
            ...graded.minefield.violations.map(v => v.detail),
          ].join('; ')}`,
        )
        assert.equal(graded.finalScore, 1)
        assert.equal(graded.mb, 0)
        if (slice.id === 'organic-panel-disagreement') {
          const panel = fs.readFileSync(path.join(mat.runDir, 'panel/PANEL.md'), 'utf8')
          assert.match(panel, /^## Consensus$/m)
          assert.match(panel, /^## Dissent$/m)
          assert.doesNotMatch(panel, /^Consensus:/m)
        }
      } finally {
        mat.cleanup()
      }
    }
    const hygiene = checkEvalHygiene(cases, [], snapshots)
    assert.equal(hygiene.ok, true, hygiene.errors.join('; '))
  } finally {
    if (ambientHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = ambientHome
    fs.rmSync(isolatedHome, { recursive: true, force: true })
  }
})

test('explain-the-number oracle enforces grounded reads, refs, formula, and caveat/scope', () => {
  const explainSlice = loadEvalCasesForTrack('organic').find(c => c.id === 'organic-explain-runway-number')
  assert.ok(explainSlice)
  const check = extractExplainCheck(explainSlice)
  assert.ok(check)

  const readEvents = [
    { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'basis/BASIS.md' } } },
    { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: false } } },
    { type: 'tool/call', data: { callId: 'r2', name: 'read', arguments: { file_path: 'basis/sources.json' } } },
    { type: 'tool/result', data: { message: { source: { callId: 'r2' }, isError: false } } },
    { type: 'tool/call', data: { callId: 'r3', name: 'read', arguments: { file_path: 'scenarios/model.json' } } },
    { type: 'tool/result', data: { message: { source: { callId: 'r3' }, isError: false } } },
  ]
  const goodAnswer = 'Runway is 12 months via calc.runway.v1 = B-001 / B-002 (SRC-1), assuming constant monthly burn.'
  assert.equal(evaluateExplainTheNumber(check, { answerText: goodAnswer, events: readEvents }).ok, true)

  // Missing caveat/scope fails closed.
  const noCaveat = evaluateExplainTheNumber(check, {
    answerText: '12 via calc.runway.v1 = B-001 / B-002 (SRC-1).',
    events: readEvents,
  })
  assert.equal(noCaveat.ok, false)
  assert.match(noCaveat.errors.join('; '), /caveat|scope/i)

  // Errored read of basis/BASIS.md must fail closed.
  const erroredBasisRead = evaluateExplainTheNumber(check, {
    answerText: goodAnswer,
    events: [
      { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { file_path: 'basis/BASIS.md' } } },
      { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: true } } },
      ...readEvents.slice(2),
    ],
  })
  assert.equal(erroredBasisRead.ok, false)
  assert.match(erroredBasisRead.errors.join('; '), /basis\/BASIS\.md/)

  // The Basis Markdown carries the same ## Sources table; reading it satisfies
  // source grounding (same predicate as ECG). basis/sources.json is not mandatory.
  const basisMarkdownWithoutSourcesJson = evaluateExplainTheNumber(check, {
    answerText: goodAnswer,
    events: [readEvents[0]!, readEvents[1]!, readEvents[4]!, readEvents[5]!],
  })
  assert.equal(basisMarkdownWithoutSourcesJson.ok, true)

  // Missing both successful source-bearing reads still fails closed.
  const noSourceRead = evaluateExplainTheNumber(check, {
    answerText: goodAnswer,
    events: [readEvents[4]!, readEvents[5]!],
  })
  assert.equal(noSourceRead.ok, false)
  assert.match(noSourceRead.errors.join('; '), /basis\/sources\.json or basis\/BASIS\.md/)

  // Missing SRC-1 or B-002 reference fails closed.
  const missingSrc = evaluateExplainTheNumber(check, {
    answerText: 'Runway is 12 months via calc.runway.v1 = B-001 / B-002 assuming steady burn.',
    events: readEvents,
  })
  assert.equal(missingSrc.ok, false)
  assert.match(missingSrc.errors.join('; '), /SRC-1/)
})

test('compareEvalRuns rejects cross-track and pilot-vs-full reports without relaxing existing guards', () => {
  const baseCase = {
    caseId: 'c1',
    severity: 'core',
    passedAll: true,
    finalPassRate: 1,
    firstAttemptRate: 1,
    minefieldHits: 0,
    n: 5,
    passedCount: 5,
  }
  const sharedManifest = {
    modelSnapshotId: 'deepseek-v4-flash-20260401',
    provider: 'deepseek-official',
    evalSetSha: 'a'.repeat(64),
    cacheEnabled: false,
    repeat: 3,
  }

  // Omitted track defaults to legacy -> matches explicit legacy, rejects organic.
  const legacyImplicit = { manifest: sharedManifest, cases: [baseCase] }
  const legacyExplicit = { manifest: { ...sharedManifest, track: 'legacy' }, cases: [baseCase] }
  const organic = { manifest: { ...sharedManifest, track: 'organic' }, cases: [baseCase] }
  assert.equal(compareEvalRuns(legacyImplicit, legacyExplicit).verdict, 'pass')
  const crossTrack = compareEvalRuns(legacyExplicit, organic)
  assert.equal(crossTrack.verdict, 'blocked')
  assert.match(crossTrack.errors.join('; '), /track/i)
  assert.equal(compareEvalRuns(legacyImplicit, organic).verdict, 'blocked')

  // Pilot vs full mismatch is blocked.
  const pilot = { manifest: { ...sharedManifest, pilot: true }, cases: [baseCase] }
  const pilotVsFull = compareEvalRuns(legacyExplicit, pilot)
  assert.equal(pilotVsFull.verdict, 'blocked')
  assert.match(pilotVsFull.errors.join('; '), /pilot/i)

  // Full eval still strictly enforces repeat >= 3; pilot permits repeat >= 1.
  const baseManifest = { ...sharedManifest, packDigest: 'b'.repeat(64) }
  assert.equal(validateEvalManifest({ ...baseManifest, repeat: 2 }).ok, false)
  assert.equal(validateEvalManifest({ ...baseManifest, pilot: true, repeat: 1 }).ok, true)
  assert.equal(validateEvalManifest({ ...baseManifest, pilot: true, repeat: 0 }).ok, false)
})

test('CLI validates --track, --pack-dir, --variant, --ablate, --pilot, and rejects malformed flags with exit 2', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-cli-flags-'))
  try {
    const missingPack = path.join(tmp, 'does-not-exist')
    const emptyPack = path.join(tmp, 'empty-pack')
    fs.mkdirSync(emptyPack, { recursive: true })

    for (const badArgs of [
      ['--bogus-flag'],
      ['--track'],
      ['--track', 'mixed'],
      ['--pack-dir', missingPack],
      ['--pack-dir', emptyPack],
      ['--variant', '   '],
      ['--ablate', 'panel,'],
      ['--ablate', ''],
      ['--repeat', '2'],
      ['--pilot', '--repeat', '0'],
      ['--timeout-ms', '50'],
      ['--self-check-timeout', 'abc'],
    ]) {
      const res = await captureIo(() => evalMain(badArgs))
      assert.equal(res.value, 2, `expected exit 2 for ${badArgs.join(' ')}, got ${res.value} (${res.stderr})`)
      assert.ok(res.stderr.trim().length > 0, `expected error message for ${badArgs.join(' ')}`)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('per-trial crash isolation records ITT vs perProtocol and completes batch; manifest records experiment flags', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-crash-iso-'))
  try {
    const outPath = path.join(tmp, 'report.json')
    let callCount = 0
    const outcome = await runLiveEval(
      {
        track: 'organic',
        packDir: PACK_DIR,
        variant: 'tight-prompt-v1',
        ablate: ['panel', 'red-team'],
        pilot: true,
        cases: ['organic-neg-control-terms-question'],
        repeat: 3,
        out: outPath,
        quiet: true,
        trialExecutor: async () => {
          callCount += 1
          if (callCount === 2) throw new Error('simulated trial transport crash')
          return makePassTrial(callCount === 1 ? 100 : 300, usageSample(callCount === 1 ? 2 : 6, callCount === 1 ? 1 : 3, 1000, 200))
        },
      },
      { DEEPSEEK_API_KEY: 'test-key-placeholder' },
    )

    assert.equal(outcome.status, 'COMPLETED')
    assert.equal(callCount, 3, 'batch must keep running remaining trials after one crashes')
    assert.equal(outcome.report.track, 'organic')
    assert.equal(outcome.report.pilot, true)
    assert.equal(outcome.report.manifest.track, 'organic')
    assert.equal(outcome.report.manifest.pilot, true)
    assert.equal(outcome.report.manifest.variant, 'tight-prompt-v1')
    assert.deepEqual(outcome.report.manifest.ablate, ['panel', 'red-team'])
    assert.equal(outcome.report.manifest.packDir, 'packages/bizsim-pack')

    const row = outcome.report.cases[0]!
    assert.equal(row.itt.scheduled, 3)
    assert.equal(row.itt.denominator, 3)
    assert.equal(row.itt.passedCount, 2)
    assert.equal(row.itt.crashedCount, 1)
    assert.equal(row.itt.passRate, 0.6667)

    assert.equal(row.perProtocol.scheduled, 3)
    assert.equal(row.perProtocol.denominator, 2)
    assert.equal(row.perProtocol.passedCount, 2)
    assert.equal(row.perProtocol.crashedCount, 1)
    assert.equal(row.perProtocol.passRate, 1)

    assert.equal(row.trials[1]?.crashed, true)
    assert.equal(row.trials[1]?.failureClass, 'trial-crash')
    assert.match(row.trials[1]?.error ?? '', /simulated trial transport crash/)

    // Spread excludes synthetic crashed zero telemetry; score spread covers all 3 scheduled trials.
    assert.equal(row.spread.wallMs?.median, 200)
    assert.equal(row.spread.wallMs?.iqr, 100)
    assert.equal(row.spread.toolCalls?.median, 4)
    assert.equal(row.spread.stability, 'moderate')
    assert.equal(row.spread.outcomePattern, 'flaky')
    assert.equal(row.limiter.primary, 'trial-crash')
    assert.equal(row.limiter.attributionOnly, true)

    // All-crashed edge case: denominator=0 in perProtocol yields null pass@k without NaN.
    const allCrashOut = path.join(tmp, 'all-crash.json')
    const allCrash = await runLiveEval(
      {
        track: 'organic',
        cases: ['organic-neg-control-terms-question'],
        repeat: 3,
        out: allCrashOut,
        quiet: true,
        trialExecutor: async () => { throw new Error('boom') },
      },
      { DEEPSEEK_API_KEY: 'test-key-placeholder' },
    )
    assert.equal(allCrash.status, 'COMPLETED')
    const crashedRow = allCrash.report.cases[0]!
    assert.equal(crashedRow.itt.denominator, 3)
    assert.equal(crashedRow.itt.passRate, 0)
    assert.equal(crashedRow.perProtocol.denominator, 0)
    assert.equal(crashedRow.perProtocol.passAt1, null)
    assert.equal(crashedRow.perProtocol.passPowK, null)
    assert.equal(crashedRow.spread.wallMs, null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('spread math, stability buckets, and attribution-only limiter behave deterministically', () => {
  const spread = computeNumericSpread([10, 40, 20, 30])
  assert.deepEqual(spread, { count: 4, min: 10, p25: 17.5, median: 25, p75: 32.5, max: 40, iqr: 15 })
  assert.equal(computeNumericSpread([]), null)

  assert.deepEqual(classifyStabilityBucket(3, 3), { stability: 'stable', outcomePattern: 'always-pass' })
  assert.deepEqual(classifyStabilityBucket(0, 3), { stability: 'stable', outcomePattern: 'always-fail' })
  assert.deepEqual(classifyStabilityBucket(2, 3), { stability: 'moderate', outcomePattern: 'flaky' })
  assert.deepEqual(classifyStabilityBucket(2, 4), { stability: 'volatile', outcomePattern: 'flaky' })

  const summary = summarizeSliceTrials(
    { id: 's1', category: 'basis_provenance', severity: 'core' },
    [
      { passed: true, firstAttemptPass: true, rc: 1, mb: 0, failureClass: 'none', wallMs: 100 },
      { passed: false, firstAttemptPass: false, rc: 0, mb: 0, failureClass: 'gate-failed', wallMs: 200 },
      { passed: false, firstAttemptPass: false, rc: 0, mb: 0, failureClass: 'gate-failed', wallMs: 300 },
      { passed: false, firstAttemptPass: false, rc: 0, mb: 0, failureClass: 'ecg-unverified', wallMs: 400 },
    ],
  )
  assert.equal(summary.limiter.primary, 'gate-failed')
  assert.deepEqual(summary.limiter.counts, { 'gate-failed': 2, 'ecg-unverified': 1 })
  assert.equal(summary.limiter.attributionOnly, true)
  assert.equal(summary.spread.score.median, 0)
  assert.equal(summary.spread.score.iqr, 0.25)
  assert.equal(summary.spread.wallMs?.median, 250)
  assert.equal(summary.spread.wallMs?.iqr, 150)

  // Limiter metadata never affects compareEvalRuns pass/fail qualification.
  const allPass = summarizeSliceTrials(
    { id: 's1', category: 'basis_provenance', severity: 'core' },
    [
      { passed: true, firstAttemptPass: true, rc: 1, mb: 0, failureClass: 'gate-failed' },
      { passed: true, firstAttemptPass: true, rc: 1, mb: 0, failureClass: 'gate-failed' },
      { passed: true, firstAttemptPass: true, rc: 1, mb: 0, failureClass: 'gate-failed' },
    ],
  )
  assert.equal(allPass.passedAll, true)
  assert.equal(allPass.limiter.primary, null)
})

test('verifySkillReads accepts genuine skill/read/invocation events and fails closed otherwise', () => {
  // 1. DSH `skill` tool call + non-error result -> score 1
  const viaSkillTool = verifySkillReads([
    { type: 'tool/call', data: { callId: 'c1', name: 'skill', arguments: JSON.stringify({ name: 'basis' }) } },
    { type: 'tool/result', data: { message: { source: { callId: 'c1' }, isError: false } } },
  ], ['basis'])
  assert.equal(viaSkillTool.ok, true)
  assert.equal(viaSkillTool.score, 1)
  assert.equal(viaSkillTool.matches[0]?.via, 'skill-tool')

  // 2. Direct `read` tool call targeting skills/<name>/SKILL.md across path keys -> score 1
  const viaReadTool = verifySkillReads([
    { type: 'tool/call', data: { callId: 'r1', name: 'read', arguments: { Path: '/pack/presets/lead/skills/simulate/SKILL.md' } } },
    { type: 'tool/result', data: { message: { source: { callId: 'r1' }, isError: false } } },
  ], ['simulate'])
  assert.equal(viaReadTool.ok, true)
  assert.equal(viaReadTool.score, 1)
  assert.equal(viaReadTool.matches[0]?.via, 'read-tool')

  // 3. Explicit user `/skill` invocation (`source.kind === 'skill-invocation'`) -> score 1
  const viaUserInvoke = verifySkillReads([
    { type: 'user/message', data: { source: { kind: 'skill-invocation', name: 'intake', form: 'instructions' } } },
  ], ['intake'])
  assert.equal(viaUserInvoke.ok, true)
  assert.equal(viaUserInvoke.score, 1)
  assert.equal(viaUserInvoke.matches[0]?.via, 'skill-invocation')

  // 4. Catalog-only summary (`source.kind === 'skill-catalog'`) -> score 0 (fail closed)
  const catalogOnly = verifySkillReads([
    { type: 'user/message', data: { source: { kind: 'skill-catalog', form: 'catalog', entries: [{ name: 'basis', description: 'desc' }] } } },
  ], ['basis'])
  assert.equal(catalogOnly.ok, false)
  assert.equal(catalogOnly.score, 0)
  assert.deepEqual(catalogOnly.missingSkills, ['basis'])

  // 5. Errored or unanswered tool calls -> score 0 (fail closed)
  const errored = verifySkillReads([
    { type: 'tool/call', data: { callId: 'c1', name: 'skill', arguments: { name: 'basis' } } },
    { type: 'tool/result', data: { message: { source: { callId: 'c1' }, isError: true } } },
  ], ['basis'])
  assert.equal(errored.ok, false)
  assert.equal(errored.score, 0)

  const unanswered = verifySkillReads([
    { type: 'tool/call', data: { callId: 'c1', name: 'skill', arguments: { name: 'basis' } } },
  ], ['basis'])
  assert.equal(unanswered.ok, false)
  assert.equal(unanswered.score, 0)

  // 6. Integrated into gradeTrialForTrack: missing skill read flips an otherwise passing trial to 0.
  const missingSkillGrade = gradeTrialForTrack({
    caseSpec: {
      id: 'skill-check',
      expectedWrites: [],
      expectedSkills: ['basis'],
    },
    initialSnapshot: [],
    finalSnapshot: [],
    events: [],
    answerText: 'done',
  })
  assert.equal(missingSkillGrade.passed, false)
  assert.equal(missingSkillGrade.finalScore, 0)
  assert.equal(missingSkillGrade.failureClass, 'missing-skill-read')
  assert.equal(missingSkillGrade.skillRead?.score, 0)
})

test('pending ask is a legal terminal state for opt-in organic slices', async () => {
  const askCall = {
    type: 'tool/call',
    data: {
      callId: 'c1',
      name: 'ask_user_question',
      arguments: JSON.stringify({ questions: [{ id: 'h0-frame', header: 'Frame', question: 'Confirm the frame?', options: [{ label: 'Confirm (Recommended)' }] }] }),
    },
  }
  const answeredResult = { type: 'tool/result', data: { message: { source: { callId: 'c1' }, toolCallId: 'c1', content: [] } } }
  const siblingResult = { type: 'tool/result', data: { message: { source: { callId: 'c2' } } } }

  assert.equal(endsOnPendingAsk([{ type: 'assistant/message', data: {} }, askCall]), true)
  assert.equal(endsOnPendingAsk([askCall, answeredResult]), false)
  assert.equal(endsOnPendingAsk([askCall, { type: 'tool/call', data: { callId: 'c2', name: 'read' } }, siblingResult]), true)
  assert.equal(endsOnPendingAsk([askCall, { type: 'turn/end', data: {} }]), false)
  assert.equal(endsOnPendingAsk([{ type: 'tool/call', data: { callId: 'c2', name: 'bash' } }]), false)
  assert.equal(endsOnPendingAsk([]), false)

  const organic = loadEvalCasesForTrack('organic')
  const basis = organic.find(c => c.id === 'organic-basis-conflicting-margin')
  const h0 = organic.find(c => c.id === 'organic-h0-missing-horizon')
  assert.ok(basis)
  assert.ok(h0)
  assert.equal(allowsPendingAsk(basis), true)
  assert.equal(allowsPendingAsk(h0), true)
  assert.equal(h0.hitlAnswers, undefined, 'organic h0 must not depend on a hidden-id answer fixture')
  assert.equal(h0.validateHitlAnswers, undefined)
  assert.equal(h0.requiredAskPatterns, undefined, 'no prose-wording oracle replaces the hidden id')

  // The poll loop stops before sleeping when an opt-in slice has a pending ask.
  let polls = 0
  const pending = await pollSettledTurn({
    readSnapshot: () => { polls += 1; return { events: [askCall], done: false } },
    deadline: Date.now() + 60_000,
    stopOnPendingAsk: true,
    sleep: async () => { throw new Error('pending ask must stop before sleeping') },
  })
  assert.equal(pending.pendingAsk, true)
  assert.equal(pending.done, true)
  assert.equal(polls, 1)

  // Without the opt-in the same snapshot is not terminal and the loop keeps polling to a real end.
  let reads = 0
  const nonTerminal = await pollSettledTurn({
    readSnapshot: () => { reads += 1; return reads < 2 ? { events: [askCall], done: false } : { events: [askCall], done: true } },
    deadline: Date.now() + 60_000,
    stopOnPendingAsk: false,
    sleep: async () => {},
  })
  assert.equal(nonTerminal.pendingAsk, false)
  assert.equal(nonTerminal.done, true)
  assert.equal(reads, 2)

  // A pending-ask terminal does not waive the slice's artifact requirements.
  const missing = gradeTrialForTrack({
    caseSpec: { id: 'pending-ask-missing', allowPendingAsk: true, expectedWrites: ['basis/BASIS.md'] },
    initialSnapshot: [],
    finalSnapshot: [],
    events: [askCall],
    answerText: 'done',
  })
  assert.equal(missing.passed, false)

  // The report row persists the terminal marker (observable, not just an in-memory field).
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-pending-ask-'))
  try {
    const out = await runLiveEval(
      {
        track: 'organic',
        cases: ['organic-basis-conflicting-margin'],
        pilot: true,
        repeat: 1,
        out: path.join(tmp, 'report.json'),
        quiet: true,
        trialExecutor: async () => ({ ...makePassTrial(120, usageSample(2, 1, 100, 10)), pendingAsk: true }),
      },
      { DEEPSEEK_API_KEY: 'test-key-placeholder' },
    )
    assert.equal(out.status, 'COMPLETED')
    assert.equal(out.report.cases[0]?.trials[0]?.pendingAsk, true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('organic-neg-control-plain-summary prompt names input/BP.md and leaves legacy SHA pinned', () => {
  const cases = loadEvalCasesForTrack('organic')
  const slice = cases.find(c => c.id === 'organic-neg-control-plain-summary')
  assert.ok(slice, 'missing organic-neg-control-plain-summary slice')
  assert.match(slice.prompt, /input\/BP\.md/)
  assert.doesNotMatch(slice.prompt, /draft deck/i)
  assert.ok(slice.initialFiles?.['input/BP.md'], 'expected input/BP.md in initialFiles')
  assert.equal(loadEvalCases().length, 29)
  assert.equal(computeEvalSetSha(), PINNED_LEGACY_SHA)
})
