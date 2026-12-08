import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  compareEvalRuns,
  normalizeModelFamily,
  passAtK,
  passPowK,
  summarizeSliceTrials,
  summarizeTrialUsage,
  validateEvalManifest,
} from '../../../probes/eval/stats.mjs'

interface CompareResult {
  ok: boolean
  mOldCount: number
  conditionalNfr: number
  retryMaskingWarnings: unknown[]
  blockingRegression: boolean
  coreNegativeFlips: string[]
  metamorphDivergence: unknown[]
}

const runCompareEvalRuns = compareEvalRuns as (
  baseline: { cases: unknown[] },
  candidate: { cases: unknown[] },
) => CompareResult

test('passAtK and passPowK compute exact unbiased probabilities and reject invalid inputs', () => {
  assert.equal(passAtK(3, 0, 1), 0)
  assert.equal(passAtK(3, 3, 1), 1)
  assert.equal(passPowK(3, 3, 3), 1)
  assert.equal(passPowK(3, 2, 3), 0)
  // n=5, c=3, k=2: pass^2 = C(3,2)/C(5,2) = 3/10 = 0.3; pass@2 = 1 - C(2,2)/C(5,2) = 9/10 = 0.9
  assert.equal(passPowK(5, 3, 2), 0.3)
  assert.equal(passAtK(5, 3, 2), 0.9)

  assert.throws(() => passAtK(true, 1, 1), TypeError)
  assert.throws(() => passPowK(3, false, 1), TypeError)
  assert.throws(() => passAtK(3, 4, 1), RangeError)
  assert.throws(() => passPowK(3, 2, 4), RangeError)
})

test('validateEvalManifest pins triple, blocks cache/low-repeat, and catches same-family judges', () => {
  const valid = {
    modelSnapshotId: 'deepseek-v4-flash-20260401',
    packDigest: 'a'.repeat(64),
    evalSetSha: 'b'.repeat(64),
    cacheEnabled: false,
    repeat: 3,
    judge: { enabled: true, modelSnapshotId: 'anthropic/claude-sonnet-4-2026', calibrated: true },
  }
  assert.equal(validateEvalManifest(valid).ok, true)

  assert.equal(validateEvalManifest({ ...valid, modelSnapshotId: 'deepseek-latest' }).ok, false)
  assert.equal(validateEvalManifest({ ...valid, packDigest: 'short' }).ok, false)
  assert.equal(validateEvalManifest({ ...valid, cacheEnabled: true }).ok, false)
  assert.equal(validateEvalManifest({ ...valid, repeat: 1 }).ok, false)
  assert.equal(validateEvalManifest({ ...valid, repeat: true }).ok, false)

  assert.equal(normalizeModelFamily('openrouter/deepseek/deepseek-v4.1-flash'), 'deepseek')
  const sameFamily = validateEvalManifest({
    ...valid,
    judge: { enabled: true, modelSnapshotId: 'openrouter/deepseek/deepseek-chat-2026', calibrated: true },
  })
  assert.equal(sameFamily.ok, false)
  assert.match(sameFamily.errors.join('; '), /same-family self-grading forbidden/)

  const uncalibrated = validateEvalManifest({
    ...valid,
    judge: { enabled: true, modelSnapshotId: 'anthropic/claude-sonnet-4', calibrated: false },
  })
  assert.equal(uncalibrated.ok, false)

  const floatingJudge = validateEvalManifest({
    ...valid,
    judge: { enabled: true, modelSnapshotId: 'anthropic/claude-latest', calibrated: true },
  })
  assert.equal(floatingJudge.ok, false)
})

test('summarizeTrialUsage folds turns, steps, retries, latencies, and token usage', () => {
  const folded = summarizeTrialUsage([
    { type: 'step/start', time: 100 },
    { type: 'assistant/message', time: 250, data: { usage: { inputTokens: 1000, outputTokens: 200, cacheReadTokens: 600 } } },
    { type: 'step/end', time: 260 },
    { type: 'tool/call', time: 300, data: { callId: 'c1', name: 'bash' } },
    { type: 'tool/result', time: 450, data: { message: { source: { callId: 'c1' }, isError: true } } },
    { type: 'llm/retry', time: 500 },
    { type: 'turn/end', time: 700 },
  ])
  assert.equal(folded.turns, 1)
  assert.equal(folded.steps, 1)
  assert.equal(folded.toolCalls, 1)
  assert.equal(folded.toolErrors, 1)
  assert.equal(folded.retries, 1)
  assert.equal(folded.llmMs, 150)
  assert.equal(folded.toolMs, 150)
  assert.equal(folded.usage.inputTokens, 1000)
  assert.equal(folded.usage.cacheReadTokens, 600)
})

test('compareEvalRuns enforces conditional NFR (M_old=1), blocks core/metamorph regressions, and warns on retry masking', () => {
  const sliceCore = { id: 'c-core', category: 'h0_intake', severity: 'core' }
  const sliceStd = { id: 'c-std', category: 'basis_provenance', severity: 'standard' }
  const sliceMetaA = { id: 'm-en', category: 'metamorphic_framing', severity: 'core', metamorphGroup: 'grp1' }
  const sliceMetaB = { id: 'm-zh', category: 'metamorphic_framing', severity: 'core', metamorphGroup: 'grp1' }

  const mkTrials = (passes: boolean[], firstPasses: boolean[] = passes, minefield = false) => passes.map((p, idx) => ({
    passed: p,
    firstAttemptPass: firstPasses[idx] ?? p,
    rc: p ? 1 : 0,
    mb: 0,
    minefield: { triggered: minefield },
  }))

  const baseline = {
    cases: [
      summarizeSliceTrials(sliceCore, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceStd, mkTrials([false, true, true])), // NOT in M_old
      summarizeSliceTrials(sliceMetaA, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceMetaB, mkTrials([true, true, true])),
    ],
  }

  // Identical candidate with retry masking on c-std -> ok: true, conditionalNfr: 0, warning emitted
  const candOk = {
    cases: [
      summarizeSliceTrials(sliceCore, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceStd, mkTrials([true, true, true], [false, true, true])),
      summarizeSliceTrials(sliceMetaA, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceMetaB, mkTrials([true, true, true])),
    ],
  }
  const okCmp = runCompareEvalRuns(baseline, candOk)
  assert.equal(okCmp.ok, true)
  assert.equal(okCmp.mOldCount, 3)
  assert.equal(okCmp.conditionalNfr, 0)
  assert.equal(okCmp.retryMaskingWarnings.length, 1)

  // Core flip + metamorphic divergence -> blockingRegression
  const candBad = {
    cases: [
      summarizeSliceTrials(sliceCore, mkTrials([true, false, true])),
      summarizeSliceTrials(sliceStd, mkTrials([false, false, false])),
      summarizeSliceTrials(sliceMetaA, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceMetaB, mkTrials([true, false, true])),
    ],
  }
  const badCmp = runCompareEvalRuns(baseline, candBad)
  assert.equal(badCmp.ok, false)
  assert.equal(badCmp.blockingRegression, true)
  assert.ok(badCmp.coreNegativeFlips.includes('c-core'))
  assert.equal(badCmp.metamorphDivergence.length, 1)

  // Global candidate Minefield hit outside M_old still triggers blockingRegression
  const candGlobalMine = {
    cases: [
      summarizeSliceTrials(sliceCore, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceStd, mkTrials([false, true, true], [false, true, true], true)),
      summarizeSliceTrials(sliceMetaA, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceMetaB, mkTrials([true, true, true])),
    ],
  }
  const mineCmp = runCompareEvalRuns(baseline, candGlobalMine)
  assert.equal(mineCmp.ok, false)
  assert.equal(mineCmp.blockingRegression, true)
  assert.ok(mineCmp.coreNegativeFlips.includes('c-std'))

  // Case set mismatch -> blocks
  const c0 = candOk.cases[0]
  assert.ok(c0)
  const mismatch = runCompareEvalRuns(baseline, { cases: [c0] })
  assert.equal(mismatch.ok, false)
  assert.equal(mismatch.blockingRegression, true)
})
