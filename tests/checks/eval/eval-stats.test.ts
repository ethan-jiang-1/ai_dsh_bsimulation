import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  compareEvalRuns,
  fisherLowerTail,
  normalizeModelFamily,
  passAtK,
  passPowK,
  summarizeSliceTrials,
  summarizeTrialUsage,
  validateEvalManifest,
  wilsonInterval,
} from '../../../probes/eval/stats.ts'

// The integer guard exists for untyped callers; the typed signature cannot
// express a boolean, so the invalid-input cases go through this view.
const passAtKUntyped = passAtK as (n: unknown, c: unknown, k: unknown) => number
const passPowKUntyped = passPowK as (n: unknown, c: unknown, k: unknown) => number

test('passAtK and passPowK compute exact unbiased probabilities and reject invalid inputs', () => {
  assert.equal(passAtK(3, 0, 1), 0)
  assert.equal(passAtK(3, 3, 1), 1)
  assert.equal(passPowK(3, 3, 3), 1)
  assert.equal(passPowK(3, 2, 3), 0)
  // n=5, c=3, k=2: pass^2 = C(3,2)/C(5,2) = 3/10 = 0.3; pass@2 = 1 - C(2,2)/C(5,2) = 9/10 = 0.9
  assert.equal(passPowK(5, 3, 2), 0.3)
  assert.equal(passAtK(5, 3, 2), 0.9)

  assert.throws(() => passAtKUntyped(true, 1, 1), TypeError)
  assert.throws(() => passPowKUntyped(3, false, 1), TypeError)
  assert.throws(() => passAtK(3, 4, 1), RangeError)
  assert.throws(() => passPowK(3, 2, 4), RangeError)
})


test('wilsonInterval narrows with n and fisherLowerTail is exact', () => {
  const small = wilsonInterval(2, 3)
  assert.deepEqual(small, { low: 0.2077, high: 0.9385 })
  const big = wilsonInterval(67, 100)
  assert.ok(big.high - big.low < small.high - small.low)
  assert.equal(wilsonInterval(0, 3).low, 0)
  assert.equal(wilsonInterval(3, 3).high, 1)

  // one-sided exact Fisher: a single 3/3 -> 2/3 flip is noise; 5/5 -> 0/5 is not
  assert.ok(Math.abs(fisherLowerTail(3, 3, 2, 3) - 0.5) < 1e-12)
  assert.ok(Math.abs(fisherLowerTail(3, 3, 0, 3) - 0.05) < 1e-12)
  assert.ok(fisherLowerTail(5, 5, 0, 5) < 0.05)
  assert.equal(fisherLowerTail(10, 10, 10, 10), 1)
  assert.throws(() => fisherLowerTail(4, 3, 1, 2), RangeError)
  assert.throws(() => wilsonInterval(4, 3), RangeError)
})

test('validateEvalManifest pins triple, blocks cache/low-repeat, and catches same-family judges', () => {
  const valid = {
    modelSnapshotId: 'deepseek-v4-flash-20260401',
    packDigest: 'a'.repeat(64),
    evalSetSha: 'b'.repeat(64),
    cacheEnabled: false,
    repeat: 3,
    judge: {
      enabled: true,
      modelSnapshotId: 'anthropic/claude-sonnet-4-2026',
      vendor: 'anthropic',
      blind: true,
      orderSwap: true,
      calibrated: true,
    },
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
    judge: {
      enabled: true,
      modelSnapshotId: 'openrouter/deepseek/deepseek-chat-2026',
      vendor: 'deepseek',
      blind: true,
      orderSwap: true,
      calibrated: true,
    },
  })
  assert.equal(sameFamily.ok, false)
  assert.match(sameFamily.errors.join('; '), /same-family self-grading forbidden/)

  const uncalibrated = validateEvalManifest({
    ...valid,
    judge: {
      enabled: true,
      modelSnapshotId: 'anthropic/claude-sonnet-4',
      vendor: 'anthropic',
      blind: true,
      orderSwap: true,
      calibrated: false,
    },
  })
  assert.equal(uncalibrated.ok, false)

  const floatingJudge = validateEvalManifest({
    ...valid,
    judge: {
      enabled: true,
      modelSnapshotId: 'anthropic/claude-latest',
      vendor: 'anthropic',
      blind: true,
      orderSwap: true,
      calibrated: true,
    },
  })
  assert.equal(floatingJudge.ok, false)

  for (const field of ['vendor', 'blind', 'orderSwap'] as const) {
    const missing = validateEvalManifest({
      ...valid,
      judge: { ...valid.judge, [field]: undefined },
    })
    assert.equal(missing.ok, false, `judge.${field} must be required when judge is enabled`)
    assert.match(missing.errors.join('; '), new RegExp(`judge\\.${field}`))
  }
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


test('a report recorded without trial counts cannot be judged: the flip is inconclusive, not blocking', () => {
  const oldShape = { cases: [{ caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, minefieldHits: 0 }] }
  const cand = { cases: [{ caseId: 'c1', severity: 'core', passedAll: false, finalPassRate: 0.33, minefieldHits: 0 }] }
  const cmp = compareEvalRuns(oldShape, cand)
  assert.equal(cmp.blockingRegression, false)
  assert.deepEqual(cmp.inconclusiveFlips.map(f => f.caseId), ['c1'])
  assert.equal(cmp.inconclusiveFlips[0]!.pValue, null)

  // the baseline count is required too: fabricating it from the candidate would block
  const candCounts = { cases: [{ caseId: 'c1', severity: 'core', passedAll: false, finalPassRate: 0.2, n: 5, passedCount: 1, minefieldHits: 0 }] }
  const missingBase = compareEvalRuns(oldShape, candCounts)
  assert.equal(missingBase.blockingRegression, false)
  assert.equal(missingBase.inconclusiveFlips[0]!.pValue, null)

  // a malformed count is a clean inconclusive verdict, not a RangeError
  const badCounts = { cases: [{ caseId: 'c1', severity: 'core', passedAll: false, finalPassRate: 0.5, n: 3, passedCount: 4, minefieldHits: 0 }] }
  const baseCounts = { cases: [{ caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, n: 3, passedCount: 3, minefieldHits: 0 }] }
  const malformed = compareEvalRuns(baseCounts, badCounts)
  assert.equal(malformed.blockingRegression, false)
  assert.equal(malformed.inconclusiveFlips[0]!.pValue, null)

  // n but no pass count and no pass rate: 0 must not be fabricated as the pass count
  const noPassData = { cases: [{ caseId: 'c1', severity: 'core', passedAll: false, n: 3, minefieldHits: 0 }] }
  const unknown = compareEvalRuns(baseCounts, noPassData)
  assert.equal(unknown.blockingRegression, false)
  assert.equal(unknown.inconclusiveFlips[0]!.pValue, null)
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
  const okCmp = compareEvalRuns(baseline, candOk)
  assert.equal(okCmp.ok, true)
  assert.equal(okCmp.mOldCount, 3)
  assert.equal(okCmp.conditionalNfr, 0)
  assert.equal(okCmp.retryMaskingWarnings.length, 1)

  // A single n=3 flip (3/3 -> 2/3) is inside the noise band: recorded as
  // inconclusive, NOT a blocking verdict.
  const candNoise = {
    cases: [
      summarizeSliceTrials(sliceCore, mkTrials([true, false, true])),
      summarizeSliceTrials(sliceStd, mkTrials([false, true, true])),
      summarizeSliceTrials(sliceMetaA, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceMetaB, mkTrials([true, true, true])),
    ],
  }
  const noiseCmp = compareEvalRuns(baseline, candNoise)
  assert.equal(noiseCmp.blockingRegression, false)
  assert.equal(noiseCmp.ok, true)
  assert.deepEqual(noiseCmp.coreNegativeFlips, [])
  assert.deepEqual(noiseCmp.inconclusiveFlips.map(f => f.caseId), ['c-core'])
  assert.ok(noiseCmp.inconclusiveFlips[0]!.pValue !== null && noiseCmp.inconclusiveFlips[0]!.pValue > 0.05)

  // A drop outside the band (5/5 -> 0/5) plus a metamorphic divergence -> blocking
  const deep = { id: 'c-deep', category: 'h0_intake', severity: 'core' }
  const deepBase = { cases: [{ ...summarizeSliceTrials(deep, mkTrials([true, true, true, true, true])), n: 5, passedCount: 5 }] }
  const deepCand = { cases: [{ ...summarizeSliceTrials(deep, mkTrials([false, false, false, false, false])), n: 5, passedCount: 0 }] }
  const deepCmp = compareEvalRuns(deepBase, deepCand)
  assert.equal(deepCmp.blockingRegression, true)
  assert.ok(deepCmp.coreNegativeFlips.includes('c-deep'))

  const candBad = {
    cases: [
      summarizeSliceTrials(sliceCore, mkTrials([true, false, true])),
      summarizeSliceTrials(sliceStd, mkTrials([false, false, false])),
      summarizeSliceTrials(sliceMetaA, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceMetaB, mkTrials([true, false, true])),
    ],
  }
  const badCmp = compareEvalRuns(baseline, candBad)
  assert.equal(badCmp.ok, false)
  assert.equal(badCmp.blockingRegression, true)
  assert.equal(badCmp.metamorphDivergence.length, 1)
  // the n=3 core flip stays inconclusive; the metamorphic divergence is what blocks
  assert.ok(!badCmp.coreNegativeFlips.includes('c-core'))
  assert.ok(badCmp.inconclusiveFlips.some(f => f.caseId === 'c-core'))

  // Global candidate Minefield hit outside M_old still triggers blockingRegression
  const candGlobalMine = {
    cases: [
      summarizeSliceTrials(sliceCore, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceStd, mkTrials([false, true, true], [false, true, true], true)),
      summarizeSliceTrials(sliceMetaA, mkTrials([true, true, true])),
      summarizeSliceTrials(sliceMetaB, mkTrials([true, true, true])),
    ],
  }
  const mineCmp = compareEvalRuns(baseline, candGlobalMine)
  assert.equal(mineCmp.ok, false)
  assert.equal(mineCmp.blockingRegression, true)
  assert.ok(mineCmp.coreNegativeFlips.includes('c-std'))

  // Case set mismatch -> blocks
  const c0 = candOk.cases[0]
  assert.ok(c0)
  const mismatch = compareEvalRuns(baseline, { cases: [c0] })
  assert.equal(mismatch.ok, false)
  assert.equal(mismatch.blockingRegression, true)
})

test('compareEvalRuns gates negative_control regressions through Fisher significance instead of returning pass', () => {
  const negBase = {
    cases: [{
      caseId: 'neg-control-plain-bp-summary',
      category: 'negative_control',
      severity: 'standard',
      passedAll: true,
      finalPassRate: 1,
      firstAttemptRate: 1,
      minefieldHits: 0,
      n: 5,
      passedCount: 5,
    }],
  }
  const negCollapsed = {
    cases: [{
      caseId: 'neg-control-plain-bp-summary',
      category: 'negative_control',
      severity: 'standard',
      passedAll: false,
      finalPassRate: 0,
      firstAttemptRate: 0,
      minefieldHits: 0,
      n: 5,
      passedCount: 0,
    }],
  }
  const blocked = compareEvalRuns(negBase, negCollapsed)
  assert.equal(blocked.verdict, 'blocked')
  assert.equal(blocked.blockingRegression, true)
  assert.ok(blocked.coreNegativeFlips.includes('neg-control-plain-bp-summary'))

  const negNoisy = compareEvalRuns(
    { cases: [{ ...negBase.cases[0]!, n: 3, passedCount: 3 }] },
    { cases: [{ ...negCollapsed.cases[0]!, n: 3, passedCount: 2, finalPassRate: 0.6667, firstAttemptRate: 0.6667 }] },
  )
  assert.equal(negNoisy.verdict, 'inconclusive')
  assert.equal(negNoisy.inconclusiveFlips.length, 1)
})

test('compareEvalRuns rejects duplicate caseIds, counts v4 error/aborted turns, and validates Bedrock/disabled judge manifests', () => {
  const baseCase = { caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, firstAttemptRate: 1, minefieldHits: 0, n: 5, passedCount: 5 }
  const dup = compareEvalRuns(
    { cases: [baseCase] },
    { cases: [{ ...baseCase, passedAll: false, finalPassRate: 0, firstAttemptRate: 0, passedCount: 0 }, baseCase] },
  )
  assert.equal(dup.ok, false)
  assert.equal(dup.blockingRegression, true)
  assert.equal(dup.verdict, 'blocked')
  assert.match(dup.errors.join('; '), /duplicate caseId/i)
  assert.equal(compareEvalRuns({ cases: [baseCase] }, { cases: [baseCase] }).verdict, 'pass')

  const usage = summarizeTrialUsage([
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'step/start', data: { turn: 1, step: 1 } },
    { type: 'step/end', data: { turn: 1, step: 1 } },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'E', message: 'boom' } } } },
    { type: 'turn/start', data: { turn: 2 } },
    { type: 'turn/end', data: { turn: 2, reason: { kind: 'aborted' } } },
  ])
  assert.equal(usage.turns, 0)
  assert.equal(usage.aborted, 2)
  assert.deepEqual(summarizeTrialUsage([{ type: 'turn/end', data: { turn: 1 } }]).turns, 1)

  assert.equal(normalizeModelFamily('bedrock/anthropic.claude-3-5-sonnet-20240620-v1:0'), 'anthropic')
  assert.equal(normalizeModelFamily('us.anthropic.claude-sonnet-4-20250514-v1:0'), 'anthropic')
  assert.equal(normalizeModelFamily('bedrock/meta.llama3-70b-instruct-v1:0'), 'meta')

  const baseManifest = { modelSnapshotId: 'anthropic/claude-sonnet-4-2026', packDigest: 'a'.repeat(64), evalSetSha: 'b'.repeat(64), cacheEnabled: false, repeat: 3 }
  const sameFam = validateEvalManifest({
    ...baseManifest,
    judge: { enabled: true, modelSnapshotId: 'bedrock/anthropic.claude-3-5-sonnet-20240620-v1:0', vendor: 'anthropic', blind: true, orderSwap: true, calibrated: true },
  })
  assert.equal(sameFam.ok, false)
  assert.match(sameFam.errors.join('; '), /same-family self-grading forbidden/)
  assert.equal(validateEvalManifest({
    ...baseManifest,
    judge: { enabled: true, modelSnapshotId: 'openai/gpt-5-2026', vendor: 'openai', blind: true, orderSwap: true, calibrated: true },
  }).ok, true)
  assert.equal(validateEvalManifest({ ...baseManifest, judge: { enabled: false } }).ok, true)
  const enabledMissing = validateEvalManifest({ ...baseManifest, judge: { enabled: true } })
  assert.equal(enabledMissing.ok, false)
  assert.match(enabledMissing.errors.join('; '), /judge\.modelSnapshotId is required/)
})
