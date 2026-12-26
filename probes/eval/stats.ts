/**
 * RE-04 Layer 1-2 statistics, manifest triple locking, session-stats event
 * folding, and conditional negative-flip migration gates.
 *
 * Every input here is untrusted: manifest values come from files and CLI flags,
 * session events come from DSH logs, and eval reports come from JSON on disk.
 * The exported types describe the *reported* shapes; the validators accept
 * `unknown` and narrow it.
 */
import { formatScalar } from '../../checks/gates/lib.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { classifyTurnEnd } from '../../packages/bizsim-pack/src/lib/session-log.ts'

const CLOUD_PREFIX_RE = /^(?:openrouter|anthropic|openai|deepseek|google|vertex|bedrock|azure)\//i
const FLOATING_MODEL_RE = /(?:^|[-/])latest$/i

/** Outcome of the RE-04 manifest triple / cache / repeat validation. */
export interface EvalManifestValidation {
  readonly ok: boolean
  readonly errors: string[]
}

/** One judge block inside an eval manifest. */
export interface EvalJudgeManifest {
  readonly enabled?: unknown
  readonly modelSnapshotId?: unknown
  readonly vendor?: unknown
  readonly blind?: unknown
  readonly orderSwap?: unknown
  readonly calibrated?: unknown
}

function assertStrictInt(value: unknown, name: string): void {
  if (typeof value === 'boolean' || !Number.isInteger(value)) {
    throw new TypeError(`${name} must be an integer (got ${typeof value === 'boolean' ? 'boolean' : formatScalar(value)})`)
  }
}

function combBigInt(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n
  if (k === 0 || k === n) return 1n
  const r = k > n - k ? n - k : k
  let num = 1n
  let den = 1n
  for (let i = 1n; i <= BigInt(r); i += 1n) {
    num *= BigInt(n) - i + 1n
    den *= i
  }
  return num / den
}

function ratioFromBigInt(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) throw new RangeError('denominator must be positive')
  const scaled = (numerator * 1_000_000_000_000n + denominator / 2n) / denominator
  const val = Number(scaled) / 1e12
  return Math.min(1, Math.max(0, val))
}

/**
 * Unbiased estimator of `pass@k` (probability at least 1 of `k` samples passes).
 */
function assertKRange(n: number, c: number, k: number): void {
  assertStrictInt(n, 'n')
  assertStrictInt(c, 'c')
  assertStrictInt(k, 'k')
  if (n < 1) throw new RangeError('n must be >= 1')
  if (k < 1 || k > n) throw new RangeError(`k must satisfy 1 <= k <= n (${n}), got ${k}`)
  if (c < 0 || c > n) throw new RangeError(`c must satisfy 0 <= c <= n (${n}), got ${c}`)
}

export function passAtK(n: number, c: number, k: number): number {
  assertKRange(n, c, k)
  if (n - c < k) return 1
  const missNum = combBigInt(n - c, k)
  const den = combBigInt(n, k)
  return ratioFromBigInt(den - missNum, den)
}

/**
 * Unbiased estimator of `pass^k` (probability all `k` samples pass without replacement).
 */
export function passPowK(n: number, c: number, k: number): number {
  assertKRange(n, c, k)
  if (c < k) return 0
  return ratioFromBigInt(combBigInt(c, k), combBigInt(n, k))
}

/** The one-sided alpha below which a pass-rate drop stops being noise. */
export const SIGNAL_ALPHA = 0.05

/** Wilson score 95% interval for a binomial proportion (`passed` of `n`). */
export function wilsonInterval(passed: number, n: number): { low: number; high: number } {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer')
  if (!Number.isInteger(passed) || passed < 0 || passed > n) throw new RangeError('passed must be in 0..n')
  const z = 1.959963984540054
  const phat = passed / n
  const denom = 1 + (z * z) / n
  const centre = (phat + (z * z) / (2 * n)) / denom
  const margin = (z * Math.sqrt((phat * (1 - phat)) / n + (z * z) / (4 * n * n))) / denom
  const clamp = (value: number): number => Number(Math.min(1, Math.max(0, value)).toFixed(4))
  return { low: clamp(centre - margin), high: clamp(centre + margin) }
}

/**
 * One-sided Fisher exact lower-tail p-value: how likely a candidate group of
 * `candN` trials would show `candPass` or fewer passers when the two groups had
 * the same pass probability. `n=3` point estimates cannot reach significance
 * unless the drop is total (3/3 -> 0/3 is p=0.05); that is the inconclusive band.
 */
export function fisherLowerTail(basePass: number, baseN: number, candPass: number, candN: number): number {
  for (const [value, name] of [[basePass, 'basePass'], [baseN, 'baseN'], [candPass, 'candPass'], [candN, 'candN']] as const) {
    if (!Number.isInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer`)
  }
  if (baseN < 1 || candN < 1) throw new RangeError('both groups need at least one trial')
  if (basePass > baseN || candPass > candN) throw new RangeError('pass count cannot exceed the trial count')
  const total = basePass + candPass
  const denominator = combBigInt(baseN + candN, total)
  if (denominator === 0n) return 1
  let numerator = 0n
  for (let k = 0; k <= candPass; k += 1) {
    const inBase = total - k
    if (inBase < 0 || inBase > baseN) continue
    numerator += combBigInt(candN, k) * combBigInt(baseN, inBase)
  }
  return ratioFromBigInt(numerator, denominator)
}

/** Normalize cloud provider prefixes to detect same-family LLM judge bias. */
export function normalizeModelFamily(modelId: unknown): string {
  let clean = formatScalar(modelId, '').trim().toLowerCase()
  while (CLOUD_PREFIX_RE.test(clean)) {
    clean = clean.replace(CLOUD_PREFIX_RE, '')
  }
  // Bedrock ids carry a region and a vendor namespace (`us.anthropic.claude-…`,
  // `bedrock/meta.llama…`) on top of the model name; strip both before family
  // detection so they cannot dodge the same-family judge guard.
  for (let i = 0; i < 3; i += 1) {
    const next = clean
      .replace(/^(?:us|eu|apac|ap|ca|sa|me|af)\./, '')
      .replace(/^(?:anthropic|meta|google|openai|qwen|amazon)\./, '')
    if (next === clean) break
    clean = next
  }
  if (clean.startsWith('deepseek')) return 'deepseek'
  if (clean.startsWith('claude')) return 'anthropic'
  if (clean.startsWith('gpt-') || /^o[134](?:-|$)/.test(clean)) return 'openai'
  if (clean.startsWith('gemini')) return 'google'
  if (clean.startsWith('qwen')) return 'qwen'
  if (clean.startsWith('llama')) return 'meta'
  return clean.split(/[-:]/)[0] || 'unknown'
}

/**
 * Validate the RE-04 Layer 1 eval manifest triple, cache-off requirement,
 * repeat >= 3 floor, and cross-family judge guard if enabled.
 */
export function validateEvalManifest(input?: unknown): EvalManifestValidation {
  if (!isRecord(input)) {
    return { ok: false, errors: ['eval manifest must be an object'] }
  }
  const cfg = input
  const errors: string[] = []

  const model = formatScalar(cfg.modelSnapshotId, '').trim()
  if (!model) {
    errors.push('modelSnapshotId is required')
  } else if (FLOATING_MODEL_RE.test(model) || model.toLowerCase() === 'auto' || model.toLowerCase() === 'default') {
    errors.push(`modelSnapshotId "${model}" must pin an exact snapshot, never a floating alias`)
  }

  const packDigest = formatScalar(cfg.packDigest, '').trim()
  if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/i.test(packDigest)) {
    errors.push('packDigest must be a 40-hex Git SHA or 64-hex behaviorDigest')
  }

  const evalSetSha = formatScalar(cfg.evalSetSha, '').trim()
  if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/i.test(evalSetSha)) {
    errors.push('evalSetSha must be a 40-hex or 64-hex SHA')
  }

  if (cfg.cacheEnabled !== false) {
    errors.push('cacheEnabled must be false to prevent cross-run cached illusions')
  }

  const repeat = cfg.repeat
  if (typeof repeat !== 'number' || !Number.isInteger(repeat) || repeat < 3) {
    errors.push('repeat must be an integer >= 3 for reliable pass^k claims')
  }

  const judgeEnabled = Boolean(cfg.judge) && (isRecord(cfg.judge) ? cfg.judge.enabled !== false : true)
  if (judgeEnabled) {
    const judge: EvalJudgeManifest = isRecord(cfg.judge) ? cfg.judge : {}
    const judgeModel = formatScalar(judge.modelSnapshotId, '').trim()
    if (!judgeModel) {
      errors.push('judge.modelSnapshotId is required when judge is enabled')
    } else if (FLOATING_MODEL_RE.test(judgeModel) || judgeModel.toLowerCase() === 'auto' || judgeModel.toLowerCase() === 'default') {
      errors.push(`judge.modelSnapshotId "${judgeModel}" must pin an exact snapshot, never a floating alias`)
    } else if (normalizeModelFamily(judgeModel) === normalizeModelFamily(model)) {
      errors.push(`judge model "${judgeModel}" shares family "${normalizeModelFamily(model)}" with subject model (same-family self-grading forbidden)`)
    }
    const judgeVendor = formatScalar(judge.vendor, '').trim().toLowerCase()
    const judgeFamily = normalizeModelFamily(judgeModel)
    if (!judgeVendor) {
      errors.push('judge.vendor is required when judge is enabled')
    } else if (judgeModel && judgeVendor !== judgeFamily) {
      errors.push(`judge.vendor "${judgeVendor}" must match the judge model family "${judgeFamily}"`)
    } else if (judgeVendor === normalizeModelFamily(model)) {
      errors.push(`judge.vendor "${judgeVendor}" must differ from the subject vendor "${normalizeModelFamily(model)}"`)
    }
    if (judge.blind !== true) {
      errors.push('judge.blind must be true (blind to the candidate arm identity)')
    }
    if (judge.orderSwap !== true) {
      errors.push('judge.orderSwap must be true (A/B positions swapped)')
    }
    if (judge.calibrated !== true) {
      errors.push('uncalibrated LLM judge cannot gate an eval run (calibrated: true required)')
    }
  }

  return { ok: errors.length === 0, errors }
}

function finiteNonNeg(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : 0
}

/** Token counters folded from DSH `assistant/message` usage payloads. */
export interface TrialTokenUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

/** Session-stats counters folded from one trial's DSH event stream. */
export interface TrialUsageSummary {
  turns: number
  steps: number
  toolCalls: number
  toolErrors: number
  retries: number
  aborted: number
  llmMs: number
  toolMs: number
  usage: TrialTokenUsage
}

/**
 * Fold DSH session events using `@deepseek-ai/dsh-session-stats` / `trajectory-diagnose`
 * counters (`turns`, `steps`, `toolCalls`, `toolErrors`, `retries`, `llmMs`, `toolMs`, tokens).
 */
export function summarizeTrialUsage(events: readonly unknown[] = []): TrialUsageSummary {
  const stats: TrialUsageSummary = {
    turns: 0,
    steps: 0,
    toolCalls: 0,
    toolErrors: 0,
    retries: 0,
    aborted: 0,
    llmMs: 0,
    toolMs: 0,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
  let openStepTime: number | null = null
  const callTimes = new Map<string, number>()

  for (const event of events) {
    if (!isRecord(event)) continue
    const type = formatScalar(event.type, '')
    const data = isRecord(event.data) ? event.data : {}
    const time = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : null

    if (type === 'step/start') {
      openStepTime = time
    } else if (type === 'assistant/message') {
      if (openStepTime !== null && time !== null) stats.llmMs += Math.max(0, time - openStepTime)
      openStepTime = null
      const u = isRecord(data.usage) ? data.usage : {}
      stats.usage.inputTokens += finiteNonNeg(u.inputTokens ?? u.input_tokens ?? u.promptTokens ?? u.prompt_tokens)
      stats.usage.outputTokens += finiteNonNeg(u.outputTokens ?? u.output_tokens ?? u.completionTokens ?? u.completion_tokens)
      stats.usage.cacheReadTokens += finiteNonNeg(u.cacheReadTokens ?? u.cache_read_tokens)
      stats.usage.cacheWriteTokens += finiteNonNeg(u.cacheWriteTokens ?? u.cache_creation_input_tokens)
    } else if (type === 'step/end') {
      stats.steps += 1
      openStepTime = null
    } else if (type === 'turn/end' || type === 'turn/failed' || type === 'turn/aborted') {
      // The v4 `turn/end` reason is owned by `classifyTurnEnd`; only a
      // completed turn counts as a turn, everything else is aborted.
      const turn = classifyTurnEnd(type, data)
      if (turn?.completed) stats.turns += 1
      else stats.aborted += 1
    } else if (type === 'llm/retry') {
      stats.retries += 1
    } else if (type === 'tool/call') {
      stats.toolCalls += 1
      if (typeof data.callId === 'string' && time !== null) callTimes.set(data.callId, time)
    } else if (type === 'tool/result') {
      const msg = isRecord(data.message) ? data.message : {}
      if (msg.isError === true || data.isError === true) stats.toolErrors += 1
      const source = isRecord(msg.source) ? msg.source : {}
      const callId = typeof source.callId === 'string' ? source.callId : data.callId
      if (typeof callId === 'string' && callTimes.has(callId) && time !== null) {
        stats.toolMs += Math.max(0, time - (callTimes.get(callId) ?? 0))
        callTimes.delete(callId)
      }
    }
  }
  return stats
}

/** The slice fields `summarizeSliceTrials` reports on. */
export interface EvalSliceSpec {
  readonly id: string
  readonly category: string
  readonly severity?: string | undefined
  readonly metamorphGroup?: string | null | undefined
}

/** The per-trial grade fields the slice summary reads. */
export interface TrialGradeLike {
  readonly passed: boolean
  readonly firstAttemptPass: boolean
  readonly rc?: number | undefined
  readonly mb?: number | undefined
  readonly minefield?: { readonly triggered?: boolean | undefined } | null | undefined
}

/** One slice's aggregate trial statistics. */
export interface SliceTrialSummary {
  readonly caseId: string
  readonly category: string
  readonly severity: string
  readonly metamorphGroup: string | null
  readonly n: number
  readonly passedCount: number
  readonly firstAttemptCount: number
  readonly minefieldHits: number
  readonly passAt1: number
  readonly passPowK: number
  readonly firstAttemptRate: number
  readonly finalPassRate: number
  readonly firstAttemptGap: number
  readonly rcMean: number
  readonly mbMax: number
  readonly passedAll: boolean
  /** 95% Wilson interval of `finalPassRate`: an n=3 point estimate is nearly binary. */
  readonly passRateLow: number
  readonly passRateHigh: number
}

/**
 * Aggregate trial results for one slice into `pass@1`, `pass^k`, `firstAttemptPassRate`,
 * mean `Rc`/`Mb`, and cost counters.
 */
export function summarizeSliceTrials(slice: EvalSliceSpec, trials: readonly TrialGradeLike[] = []): SliceTrialSummary {
  const n = trials.length
  if (n === 0) throw new RangeError(`slice ${slice.id}: cannot summarize 0 trials`)
  const passedCount = trials.filter(t => t.passed).length
  const firstAttemptCount = trials.filter(t => t.firstAttemptPass).length
  const minefieldHits = trials.filter(t => t.minefield?.triggered).length
  const rcMean = Number((trials.reduce((s, t) => s + (t.rc ?? 0), 0) / n).toFixed(4))
  const mbMax = Math.max(...trials.map(t => t.mb ?? 0))
  const band = wilsonInterval(passedCount, n)

  return {
    caseId: slice.id,
    category: slice.category,
    severity: slice.severity ?? 'standard',
    metamorphGroup: slice.metamorphGroup ?? null,
    n,
    passedCount,
    firstAttemptCount,
    minefieldHits,
    passAt1: passAtK(n, passedCount, 1),
    passPowK: passPowK(n, passedCount, n),
    firstAttemptRate: Number((firstAttemptCount / n).toFixed(4)),
    finalPassRate: Number((passedCount / n).toFixed(4)),
    firstAttemptGap: Number(((passedCount - firstAttemptCount) / n).toFixed(4)),
    rcMean,
    mbMax,
    passedAll: passedCount === n && mbMax === 0 && minefieldHits === 0,
    passRateLow: band.low,
    passRateHigh: band.high,
  }
}

/**
 * One case row as read from an eval report. A report on disk may predate the
 * current generator, so every derived field is optional at the input boundary.
 */
export interface EvalRunCaseLike {
  readonly caseId: string
  readonly category?: string | undefined
  readonly severity?: string | undefined
  readonly metamorphGroup?: string | null | undefined
  readonly passedAll?: boolean | undefined
  readonly finalPassRate?: number | undefined
  readonly firstAttemptRate?: number | undefined
  readonly minefieldHits?: number | undefined
  readonly n?: number | undefined
  readonly passedCount?: number | undefined
}

/** One eval run report: `cases` plus optional `manifest` triple for parity validation. */
export interface EvalRunInput {
  readonly manifest?: Readonly<Record<string, unknown>> | undefined
  readonly cases?: readonly EvalRunCaseLike[] | undefined
}

/** One baseline-passes / candidate-fails flip. */
export interface EvalNegativeFlip {
  readonly caseId: string
  readonly severity: string
  readonly baselineRate: number
  readonly candidateRate: number
  readonly minefieldHits: number
}

/** A candidate that only passed after retries (retry-masking warning). */
export interface EvalRetryMaskingWarning {
  readonly caseId: string
  readonly gap: number
}

/** A core pass-rate drop whose size is inside the noise band (not blocking). */
export interface EvalInconclusiveFlip {
  readonly caseId: string
  readonly severity: string
  readonly baselineRate: number
  readonly candidateRate: number
  /** One-sided Fisher exact p-value; null when the report has no trial counts. */
  readonly pValue: number | null
}

/** Slices sharing a `metamorphGroup` that no longer agree on the outcome. */
export interface EvalMetamorphDivergence {
  readonly group: string
  readonly cases: ReadonlyArray<{ readonly caseId: string; readonly passedAll: boolean | undefined }>
}

/** Result of comparing a baseline eval report against a candidate. */
export interface EvalComparison {
  readonly ok: boolean
  readonly blockingRegression: boolean
  /** The explicit three-way verdict behind the exit code (0 pass / 1 blocked / 3 inconclusive). */
  readonly verdict: 'pass' | 'blocked' | 'inconclusive'
  readonly errors: string[]
  readonly totalCases: number
  readonly mOldCount: number
  readonly negativeFlips: EvalNegativeFlip[]
  readonly coreNegativeFlips: string[]
  /** Core flips too small to separate from dot-noise: not blocking, but not a pass either. */
  readonly inconclusiveFlips: EvalInconclusiveFlip[]
  readonly conditionalNfr: number | null
  readonly retryMaskingWarnings: EvalRetryMaskingWarning[]
  readonly metamorphDivergence: EvalMetamorphDivergence[]
}

function isStrictPass(summary: EvalRunCaseLike): boolean {
  const passed = typeof summary.passedAll === 'boolean' ? summary.passedAll : summary.finalPassRate === 1
  return passed && (summary.minefieldHits ?? 0) === 0
}

/**
 * Is a core pass-rate drop bigger than sampling noise?
 *
 * The trial counts come from the reports (`n`, `passedCount`); a report written
 * before those fields existed cannot be judged and is treated as inconclusive.
 * A baseline `M_old` case is a strict pass, so its pass count is its n.
 */
export function flipSignificance(oldCase: EvalRunCaseLike, cand: EvalRunCaseLike): {
  readonly pValue: number | null
  readonly significant: boolean
} {
  const validN = (value: unknown): number | null =>
    typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null
  // Both sides must carry a trial count: fabricating the baseline's n from the
  // candidate would turn a count-less baseline into a blocking verdict.
  const candN = validN(cand.n)
  const baseN = validN(oldCase.n)
  if (candN === null || baseN === null) return { pValue: null, significant: false }
  const inRange = (value: number, n: number): boolean => Number.isInteger(value) && value >= 0 && value <= n
  const candPass = typeof cand.passedCount === 'number'
    ? cand.passedCount
    : typeof cand.finalPassRate === 'number' && Number.isFinite(cand.finalPassRate)
        && cand.finalPassRate >= 0 && cand.finalPassRate <= 1
      ? Math.round(cand.finalPassRate * candN)
      : Number.NaN
  const basePass = typeof oldCase.passedCount === 'number' ? oldCase.passedCount : baseN
  // A report is untrusted input: an out-of-range or fractional count must be a
  // clean inconclusive verdict, not a RangeError out of the Fisher helper.
  if (!inRange(candPass, candN) || !inRange(basePass, baseN)) return { pValue: null, significant: false }
  const pValue = fisherLowerTail(basePass, baseN, candPass, candN)
  return { pValue, significant: pValue <= SIGNAL_ALPHA }
}

/**
 * Compare two eval runs with strict `caseId` alignment, conditional NFR (`M_old = 1`),
 * core negative-flip blocking, and retry-masking gap warnings.
 */
function blockedComparison(errors: string[], totalCases: number): EvalComparison {
  return {
    ok: false,
    blockingRegression: true,
    verdict: 'blocked',
    errors,
    totalCases,
    mOldCount: 0,
    negativeFlips: [],
    coreNegativeFlips: [],
    inconclusiveFlips: [],
    conditionalNfr: null,
    retryMaskingWarnings: [],
    metamorphDivergence: [],
  }
}

function manifestParityErrors(
  baseManifest: Readonly<Record<string, unknown>> | undefined,
  candManifest: Readonly<Record<string, unknown>> | undefined,
): string[] {
  if (baseManifest === undefined && candManifest === undefined) return []
  if (baseManifest === undefined || candManifest === undefined) {
    return ['manifest mismatch: only one report includes manifest']
  }
  const errors: string[] = []
  if (baseManifest.cacheEnabled !== false) {
    errors.push('manifest mismatch: baseline cacheEnabled must be false')
  }
  if (candManifest.cacheEnabled !== false) {
    errors.push('manifest mismatch: candidate cacheEnabled must be false')
  }
  for (const key of ['modelSnapshotId', 'provider', 'evalSetSha'] as const) {
    const baseVal = formatScalar(baseManifest[key], '').trim()
    const candVal = formatScalar(candManifest[key], '').trim()
    if (baseVal !== candVal) {
      errors.push(`manifest mismatch on ${key}: baseline="${baseVal}" vs candidate="${candVal}"`)
    }
  }
  return errors
}

export function compareEvalRuns(baseline: EvalRunInput, candidate: EvalRunInput): EvalComparison {
  const baseCases = baseline.cases ?? []
  const candCases = candidate.cases ?? []
  const manifestErrors = manifestParityErrors(baseline.manifest, candidate.manifest)
  if (manifestErrors.length > 0) {
    return blockedComparison(manifestErrors, baseCases.length)
  }
  const duplicates = (cases: readonly EvalRunCaseLike[]): string[] => {
    const seen = new Set<string>()
    const dup = new Set<string>()
    for (const item of cases) {
      if (seen.has(item.caseId)) dup.add(item.caseId)
      seen.add(item.caseId)
    }
    return [...dup].sort()
  }
  const duplicateIds = [...new Set([...duplicates(baseCases), ...duplicates(candCases)])].sort()
  if (duplicateIds.length > 0) {
    return blockedComparison([`duplicate caseId row(s): ${duplicateIds.join(', ')}`], baseCases.length)
  }
  if (baseCases.length === 0 && candCases.length === 0) {
    return blockedComparison(['eval report has no cases'], 0)
  }
  const baseMap = new Map<string, EvalRunCaseLike>(baseCases.map((c): [string, EvalRunCaseLike] => [c.caseId, c]))
  const candMap = new Map<string, EvalRunCaseLike>(candCases.map((c): [string, EvalRunCaseLike] => [c.caseId, c]))

  const missingInCandidate = [...baseMap.keys()].filter(id => !candMap.has(id)).sort()
  const extraInCandidate = [...candMap.keys()].filter(id => !baseMap.has(id)).sort()
  if (missingInCandidate.length > 0 || extraInCandidate.length > 0) {
    return blockedComparison([
      ...(missingInCandidate.length > 0 ? [`caseId set mismatch: missing in candidate [${missingInCandidate.join(', ')}]`] : []),
      ...(extraInCandidate.length > 0 ? [`caseId set mismatch: extra in candidate [${extraInCandidate.join(', ')}]`] : []),
    ], baseCases.length)
  }

  // Conditional NFR strictly conditions on M_old = 1 (cases passing reliably in baseline)
  const mOld = baseCases.filter(isStrictPass)
  const negativeFlips: EvalNegativeFlip[] = []
  const coreNegativeFlips: string[] = []
  const inconclusiveFlips: EvalInconclusiveFlip[] = []
  const retryMaskingWarnings: EvalRetryMaskingWarning[] = []
  const globalMinefieldHits: string[] = []

  for (const cand of candCases) {
    if ((cand.minefieldHits ?? 0) > 0) {
      globalMinefieldHits.push(cand.caseId)
    }
  }

  for (const oldCase of mOld) {
    const cand = candMap.get(oldCase.caseId)
    // The case-id sets are equal above, so this is unreachable; the guard keeps
    // the map lookup honest for the type checker.
    if (cand === undefined) continue
    const candPassed = isStrictPass(cand)
    if (!candPassed) {
      negativeFlips.push({
        caseId: oldCase.caseId,
        severity: oldCase.severity ?? 'standard',
        baselineRate: oldCase.finalPassRate ?? 1,
        candidateRate: cand.finalPassRate ?? 0,
        minefieldHits: cand.minefieldHits ?? 0,
      })
      if ((cand.minefieldHits ?? 0) > 0) {
        // a minefield hit is a zero-tolerance redline, never a statistics question
        coreNegativeFlips.push(oldCase.caseId)
      } else if (oldCase.severity === 'core' || oldCase.category === 'negative_control') {
        // Core and negative-control drops below the noise band are signals;
        // drops inside it are inconclusive — recorded, never silently passed.
        const significance = flipSignificance(oldCase, cand)
        if (significance.significant) coreNegativeFlips.push(oldCase.caseId)
        else {
          inconclusiveFlips.push({
            caseId: oldCase.caseId,
            severity: oldCase.severity ?? 'standard',
            baselineRate: oldCase.finalPassRate ?? 1,
            candidateRate: cand.finalPassRate ?? 0,
            pValue: significance.pValue,
          })
        }
      }
    }
  }
  for (const id of globalMinefieldHits) {
    if (!coreNegativeFlips.includes(id)) coreNegativeFlips.push(id)
  }

  for (const cand of candCases) {
    const gap = (cand.finalPassRate ?? 0) - (cand.firstAttemptRate ?? 0)
    if (gap > 0) {
      retryMaskingWarnings.push({ caseId: cand.caseId, gap: Number(gap.toFixed(4)) })
    }
  }

  // Check 1998 metamorphic stability across slices sharing metamorphGroup
  const groups = new Map<string, EvalRunCaseLike[]>()
  for (const cand of candCases) {
    if (!cand.metamorphGroup) continue
    const group = cand.metamorphGroup
    const bucket = groups.get(group)
    if (bucket === undefined) groups.set(group, [cand])
    else bucket.push(cand)
  }
  const metamorphDivergence: EvalMetamorphDivergence[] = []
  for (const [group, items] of groups) {
    const outcomes = new Set(items.map(i => i.passedAll === true))
    if (outcomes.size > 1) {
      metamorphDivergence.push({ group, cases: items.map(i => ({ caseId: i.caseId, passedAll: i.passedAll })) })
    }
  }

  const conditionalNfr = mOld.length === 0 ? 0 : Number((negativeFlips.length / mOld.length).toFixed(4))
  const blockingRegression = coreNegativeFlips.length > 0 || metamorphDivergence.length > 0
  const errors: string[] = []
  if (coreNegativeFlips.length > 0) {
    errors.push(`core/minefield negative flip(s): ${coreNegativeFlips.join(', ')}`)
  }
  if (metamorphDivergence.length > 0) {
    errors.push(`metamorphic group divergence: ${metamorphDivergence.map(g => g.group).join(', ')}`)
  }

  return {
    ok: !blockingRegression,
    blockingRegression,
    verdict: blockingRegression ? 'blocked' : inconclusiveFlips.length > 0 ? 'inconclusive' : 'pass',
    errors,
    totalCases: baseCases.length,
    mOldCount: mOld.length,
    negativeFlips,
    coreNegativeFlips,
    inconclusiveFlips,
    conditionalNfr,
    retryMaskingWarnings,
    metamorphDivergence,
  }
}
