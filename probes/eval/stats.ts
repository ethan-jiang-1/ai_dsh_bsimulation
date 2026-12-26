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

  const isPilot = cfg.pilot === true
  const minRepeat = isPilot ? 1 : 3
  const repeat = cfg.repeat
  if (typeof repeat !== 'number' || !Number.isInteger(repeat) || repeat < minRepeat) {
    errors.push(
      isPilot
        ? 'repeat must be an integer >= 1 for pilot runs'
        : 'repeat must be an integer >= 3 for reliable pass^k claims',
    )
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
  readonly crashed?: boolean | undefined
  readonly error?: string | undefined
  readonly failureClass?: string | undefined
  readonly wallMs?: number | undefined
  readonly usage?: TrialUsageSummary | undefined
}

/** Robust order-statistic spread summary across trials. */
export interface NumericSpread {
  readonly count: number
  readonly min: number
  readonly p25: number
  readonly median: number
  readonly p75: number
  readonly max: number
  readonly iqr: number
}

/** Cross-trial pass-outcome stability bucket. */
export type StabilityBucket = 'stable' | 'moderate' | 'volatile'

/** Outcome consistency label alongside the numeric stability bucket. */
export type OutcomePattern = 'always-pass' | 'flaky' | 'always-fail'

/** Pass metrics under either ITT (all scheduled) or per-protocol (non-crashed). */
export interface ProtocolPassMetrics {
  readonly scheduled: number
  readonly denominator: number
  readonly passedCount: number
  readonly crashedCount: number
  readonly passRate: number
  readonly passAt1: number | null
  readonly passPowK: number | null
}

/** Failure-class attribution (explains misses; never alters pass/fail). */
export interface LimiterAttribution {
  readonly primary: string | null
  readonly counts: Record<string, number>
  readonly attributionOnly: true
}

/** Cross-trial spread metrics and stability classification for one slice. */
export interface SliceSpreadSummary {
  readonly score: NumericSpread
  readonly wallMs: NumericSpread | null
  readonly toolCalls: NumericSpread | null
  readonly steps: NumericSpread | null
  readonly totalTokens: NumericSpread | null
  readonly stability: StabilityBucket
  readonly outcomePattern: OutcomePattern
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
  /** Intention-to-treat metrics: every scheduled trial stays in denominator; crashes count as failures. */
  readonly itt: ProtocolPassMetrics
  /** Per-protocol metrics: crashed trials excluded from denominator (`null` pass@k if all crashed). */
  readonly perProtocol: ProtocolPassMetrics
  /** Cross-trial spread (`median`, `iqr`, `stability`, `outcomePattern`). */
  readonly spread: SliceSpreadSummary
  /** Failure-class attribution only; never affects pass/fail qualification. */
  readonly limiter: LimiterAttribution
}

function round4(value: number): number {
  return Number(value.toFixed(4))
}

function quantileSorted(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) throw new RangeError('quantile requires at least one value')
  if (sorted.length === 1) return round4(sorted[0] ?? 0)
  const pos = p * (sorted.length - 1)
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  const loVal = sorted[lo] ?? 0
  const hiVal = sorted[hi] ?? loVal
  return round4(loVal + (hiVal - loVal) * (pos - lo))
}

/** Compute min / p25 / median / p75 / max / iqr for a list of finite numbers. */
export function computeNumericSpread(values: readonly number[]): NumericSpread | null {
  const finite = values.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b)
  if (finite.length === 0) return null
  const p25 = quantileSorted(finite, 0.25)
  const median = quantileSorted(finite, 0.5)
  const p75 = quantileSorted(finite, 0.75)
  return {
    count: finite.length,
    min: round4(finite[0] ?? 0),
    p25,
    median,
    p75,
    max: round4(finite[finite.length - 1] ?? 0),
    iqr: round4(p75 - p25),
  }
}

/** Classify cross-trial outcome consistency into `stable` / `moderate` / `volatile`. */
export function classifyStabilityBucket(
  passedCount: number,
  total: number,
): { readonly stability: StabilityBucket; readonly outcomePattern: OutcomePattern } {
  if (total <= 0) return { stability: 'stable', outcomePattern: 'always-fail' }
  if (passedCount === total) return { stability: 'stable', outcomePattern: 'always-pass' }
  if (passedCount === 0) return { stability: 'stable', outcomePattern: 'always-fail' }
  const minorityRate = Math.min(passedCount, total - passedCount) / total
  return {
    stability: minorityRate <= 0.34 ? 'moderate' : 'volatile',
    outcomePattern: 'flaky',
  }
}

/** Compute ITT and per-protocol pass metrics from one trial list. */
export function computeProtocolMetrics(trials: readonly TrialGradeLike[]): {
  readonly itt: ProtocolPassMetrics
  readonly perProtocol: ProtocolPassMetrics
} {
  const scheduled = trials.length
  if (scheduled === 0) throw new RangeError('cannot compute protocol metrics for 0 trials')
  const completed = trials.filter(t => t.crashed !== true)
  const crashedCount = scheduled - completed.length
  const passedCount = completed.filter(t => t.passed).length

  const itt: ProtocolPassMetrics = {
    scheduled,
    denominator: scheduled,
    passedCount,
    crashedCount,
    passRate: round4(passedCount / scheduled),
    passAt1: passAtK(scheduled, passedCount, 1),
    passPowK: passPowK(scheduled, passedCount, scheduled),
  }

  const perProtocol: ProtocolPassMetrics = completed.length === 0
    ? {
      scheduled,
      denominator: 0,
      passedCount: 0,
      crashedCount,
      passRate: 0,
      passAt1: null,
      passPowK: null,
    }
    : {
      scheduled,
      denominator: completed.length,
      passedCount,
      crashedCount,
      passRate: round4(passedCount / completed.length),
      passAt1: passAtK(completed.length, passedCount, 1),
      passPowK: passPowK(completed.length, passedCount, completed.length),
    }

  return { itt, perProtocol }
}

/** Attribute non-passing trials to their primary failure class (attribution only). */
export function computeLimiterAttribution(trials: readonly TrialGradeLike[]): LimiterAttribution {
  const tally = new Map<string, number>()
  for (const trial of trials) {
    const succeeded = trial.crashed !== true && trial.passed
    if (succeeded) continue
    const raw = formatScalar(trial.failureClass, '').trim()
    const key = raw !== '' && raw !== 'none'
      ? raw
      : (trial.crashed === true ? 'trial-crash' : 'unknown-failure')
    tally.set(key, (tally.get(key) ?? 0) + 1)
  }
  const ordered = [...tally.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
  const counts: Record<string, number> = {}
  for (const [key, count] of ordered) counts[key] = count
  return {
    primary: ordered[0]?.[0] ?? null,
    counts,
    attributionOnly: true,
  }
}

function trialTotalTokens(usage: TrialUsageSummary | undefined): number | null {
  if (!usage) return null
  return usage.usage.inputTokens + usage.usage.outputTokens + usage.usage.cacheReadTokens + usage.usage.cacheWriteTokens
}

/**
 * Aggregate trial results for one slice into `pass@1`, `pass^k`, `firstAttemptPassRate`,
 * mean `Rc`/`Mb`, ITT vs per-protocol metrics, spread (`median`/`iqr`/`stability`), and `limiter`.
 */
export function summarizeSliceTrials(slice: EvalSliceSpec, trials: readonly TrialGradeLike[] = []): SliceTrialSummary {
  const n = trials.length
  if (n === 0) throw new RangeError(`slice ${slice.id}: cannot summarize 0 trials`)
  const effectivePassed = (t: TrialGradeLike): boolean => t.crashed !== true && t.passed
  const passedCount = trials.filter(effectivePassed).length
  const firstAttemptCount = trials.filter(t => t.crashed !== true && t.firstAttemptPass).length
  const minefieldHits = trials.filter(t => t.minefield?.triggered).length
  const rcMean = round4(trials.reduce((s, t) => s + (t.rc ?? 0), 0) / n)
  const mbMax = Math.max(...trials.map(t => t.mb ?? 0))
  const band = wilsonInterval(passedCount, n)
  const { itt, perProtocol } = computeProtocolMetrics(trials)
  const scoreSpread = computeNumericSpread(trials.map(t => (effectivePassed(t) ? 1 : 0)))
  if (scoreSpread === null) throw new RangeError(`slice ${slice.id}: missing score spread`)
  const { stability, outcomePattern } = classifyStabilityBucket(passedCount, n)
  const limiter = computeLimiterAttribution(trials)

  const completedTrials = trials.filter(t => t.crashed !== true)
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
    firstAttemptRate: round4(firstAttemptCount / n),
    finalPassRate: round4(passedCount / n),
    firstAttemptGap: round4((passedCount - firstAttemptCount) / n),
    rcMean,
    mbMax,
    passedAll: passedCount === n && mbMax === 0 && minefieldHits === 0,
    passRateLow: band.low,
    passRateHigh: band.high,
    itt,
    perProtocol,
    spread: {
      score: scoreSpread,
      wallMs: computeNumericSpread(completedTrials.flatMap(t => (typeof t.wallMs === 'number' ? [t.wallMs] : []))),
      toolCalls: computeNumericSpread(completedTrials.flatMap(t => (t.usage ? [t.usage.toolCalls] : []))),
      steps: computeNumericSpread(completedTrials.flatMap(t => (t.usage ? [t.usage.steps] : []))),
      totalTokens: computeNumericSpread(completedTrials.flatMap((t) => {
        const total = trialTotalTokens(t.usage)
        return total === null ? [] : [total]
      })),
      stability,
      outcomePattern,
    },
    limiter,
  }
}

/** Report-level `explain-the-number` rollup across all slices and trials. */
export interface ReportExplainSummary {
  readonly itt: {
    readonly scheduled: number
    readonly denominator: number
    readonly passedCount: number
    readonly crashedCount: number
    readonly passRate: number
  }
  readonly perProtocol: {
    readonly scheduled: number
    readonly denominator: number
    readonly passedCount: number
    readonly crashedCount: number
    readonly passRate: number
  }
  readonly stabilityCounts: Record<StabilityBucket, number>
  readonly limiter: LimiterAttribution
}

/** Roll up ITT vs per-protocol rates, stability counts, and limiter attribution across slice summaries. */
export function summarizeReportExplain(cases: readonly SliceTrialSummary[]): ReportExplainSummary {
  const scheduled = cases.reduce((acc, c) => acc + c.itt.scheduled, 0)
  const crashedCount = cases.reduce((acc, c) => acc + c.itt.crashedCount, 0)
  const passedCount = cases.reduce((acc, c) => acc + c.itt.passedCount, 0)
  const ppDenom = cases.reduce((acc, c) => acc + c.perProtocol.denominator, 0)
  const ppPassed = cases.reduce((acc, c) => acc + c.perProtocol.passedCount, 0)

  const stabilityCounts: Record<StabilityBucket, number> = { stable: 0, moderate: 0, volatile: 0 }
  const limiterTally = new Map<string, number>()
  for (const c of cases) {
    stabilityCounts[c.spread.stability] += 1
    for (const [key, count] of Object.entries(c.limiter.counts)) {
      limiterTally.set(key, (limiterTally.get(key) ?? 0) + count)
    }
  }
  const ordered = [...limiterTally.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
  const counts: Record<string, number> = {}
  for (const [key, count] of ordered) counts[key] = count

  return {
    itt: {
      scheduled,
      denominator: scheduled,
      passedCount,
      crashedCount,
      passRate: scheduled === 0 ? 0 : round4(passedCount / scheduled),
    },
    perProtocol: {
      scheduled,
      denominator: ppDenom,
      passedCount: ppPassed,
      crashedCount,
      passRate: ppDenom === 0 ? 0 : round4(ppPassed / ppDenom),
    },
    stabilityCounts,
    limiter: {
      primary: ordered[0]?.[0] ?? null,
      counts,
      attributionOnly: true,
    },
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

export function manifestParityErrors(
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
  const baseTrack = formatScalar(baseManifest.track, 'legacy').trim().toLowerCase() || 'legacy'
  const candTrack = formatScalar(candManifest.track, 'legacy').trim().toLowerCase() || 'legacy'
  if (baseTrack !== candTrack) {
    errors.push(`manifest mismatch on track: baseline="${baseTrack}" vs candidate="${candTrack}"`)
  }
  const basePilot = baseManifest.pilot === true
  const candPilot = candManifest.pilot === true
  if (basePilot !== candPilot) {
    errors.push(`manifest mismatch on pilot: baseline=${String(basePilot)} vs candidate=${String(candPilot)}`)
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
