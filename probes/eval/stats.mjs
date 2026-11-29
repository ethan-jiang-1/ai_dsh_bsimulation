/**
 * RE-04 Layer 1-2 statistics, manifest triple locking, session-stats event
 * folding, and conditional negative-flip migration gates.
 */

const CLOUD_PREFIX_RE = /^(?:openrouter|anthropic|openai|deepseek|google|vertex|bedrock|azure)\//i;
const FLOATING_MODEL_RE = /(?:^|[-/])latest$/i;

function assertStrictInt(value, name) {
  if (typeof value === 'boolean' || !Number.isInteger(value)) {
    throw new TypeError(`${name} must be an integer (got ${typeof value === 'boolean' ? 'boolean' : String(value)})`);
  }
}

function combBigInt(n, k) {
  if (k < 0 || k > n) return 0n;
  if (k === 0 || k === n) return 1n;
  const r = k > n - k ? n - k : k;
  let num = 1n;
  let den = 1n;
  for (let i = 1n; i <= BigInt(r); i += 1n) {
    num *= BigInt(n) - i + 1n;
    den *= i;
  }
  return num / den;
}

function ratioFromBigInt(numerator, denominator) {
  if (denominator <= 0n) throw new RangeError('denominator must be positive');
  const scaled = (numerator * 1_000_000_000_000n + denominator / 2n) / denominator;
  const val = Number(scaled) / 1e12;
  return Math.min(1, Math.max(0, val));
}

/**
 * Unbiased estimator of `pass@k` (probability at least 1 of `k` samples passes).
 */
export function passAtK(n, c, k) {
  assertStrictInt(n, 'n');
  assertStrictInt(c, 'c');
  assertStrictInt(k, 'k');
  if (n < 1) throw new RangeError('n must be >= 1');
  if (k < 1 || k > n) throw new RangeError(`k must satisfy 1 <= k <= n (${n}), got ${k}`);
  if (c < 0 || c > n) throw new RangeError(`c must satisfy 0 <= c <= n (${n}), got ${c}`);
  if (n - c < k) return 1;
  const missNum = combBigInt(n - c, k);
  const den = combBigInt(n, k);
  return ratioFromBigInt(den - missNum, den);
}

/**
 * Unbiased estimator of `pass^k` (probability all `k` samples pass without replacement).
 */
export function passPowK(n, c, k) {
  assertStrictInt(n, 'n');
  assertStrictInt(c, 'c');
  assertStrictInt(k, 'k');
  if (n < 1) throw new RangeError('n must be >= 1');
  if (k < 1 || k > n) throw new RangeError(`k must satisfy 1 <= k <= n (${n}), got ${k}`);
  if (c < 0 || c > n) throw new RangeError(`c must satisfy 0 <= c <= n (${n}), got ${c}`);
  if (c < k) return 0;
  return ratioFromBigInt(combBigInt(c, k), combBigInt(n, k));
}

/** Normalize cloud provider prefixes to detect same-family LLM judge bias. */
export function normalizeModelFamily(modelId) {
  let clean = String(modelId ?? '').trim().toLowerCase();
  while (CLOUD_PREFIX_RE.test(clean)) {
    clean = clean.replace(CLOUD_PREFIX_RE, '');
  }
  if (clean.startsWith('deepseek')) return 'deepseek';
  if (clean.startsWith('claude')) return 'anthropic';
  if (clean.startsWith('gpt-') || /^o[134](?:-|$)/.test(clean)) return 'openai';
  if (clean.startsWith('gemini')) return 'google';
  if (clean.startsWith('qwen')) return 'qwen';
  if (clean.startsWith('llama')) return 'meta';
  return clean.split(/[-:]/)[0] || 'unknown';
}

/**
 * Validate the RE-04 Layer 1 eval manifest triple, cache-off requirement,
 * repeat >= 3 floor, and cross-family judge guard if enabled.
 */
export function validateEvalManifest(cfg = {}) {
  const errors = [];
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
    return { ok: false, errors: ['eval manifest must be an object'] };
  }

  const model = String(cfg.modelSnapshotId ?? '').trim();
  if (!model) {
    errors.push('modelSnapshotId is required');
  } else if (FLOATING_MODEL_RE.test(model) || model.toLowerCase() === 'auto' || model.toLowerCase() === 'default') {
    errors.push(`modelSnapshotId "${model}" must pin an exact snapshot, never a floating alias`);
  }

  const packDigest = String(cfg.packDigest ?? '').trim();
  if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/i.test(packDigest)) {
    errors.push('packDigest must be a 40-hex Git SHA or 64-hex behaviorDigest');
  }

  const evalSetSha = String(cfg.evalSetSha ?? '').trim();
  if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/i.test(evalSetSha)) {
    errors.push('evalSetSha must be a 40-hex or 64-hex SHA');
  }

  if (cfg.cacheEnabled !== false) {
    errors.push('cacheEnabled must be false to prevent cross-run cached illusions');
  }

  if (typeof cfg.repeat === 'boolean' || !Number.isInteger(cfg.repeat) || cfg.repeat < 3) {
    errors.push('repeat must be an integer >= 3 for reliable pass^k claims');
  }

  if (cfg.judge && cfg.judge.enabled !== false) {
    const judgeModel = String(cfg.judge.modelSnapshotId ?? '').trim();
    if (!judgeModel) {
      errors.push('judge.modelSnapshotId is required when judge is enabled');
    } else if (FLOATING_MODEL_RE.test(judgeModel) || judgeModel.toLowerCase() === 'auto' || judgeModel.toLowerCase() === 'default') {
      errors.push(`judge.modelSnapshotId "${judgeModel}" must pin an exact snapshot, never a floating alias`);
    } else if (normalizeModelFamily(judgeModel) === normalizeModelFamily(model)) {
      errors.push(`judge model "${judgeModel}" shares family "${normalizeModelFamily(model)}" with subject model (same-family self-grading forbidden)`);
    }
    if (cfg.judge.calibrated !== true) {
      errors.push('uncalibrated LLM judge cannot gate an eval run (calibrated: true required)');
    }
  }

  return { ok: errors.length === 0, errors };
}

function finiteNonNeg(val) {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : 0;
}

/**
 * Fold DSH session events using `@deepseek-ai/dsh-session-stats` / `trajectory-diagnose`
 * counters (`turns`, `steps`, `toolCalls`, `toolErrors`, `retries`, `llmMs`, `toolMs`, tokens).
 */
export function summarizeTrialUsage(events = []) {
  const stats = {
    turns: 0,
    steps: 0,
    toolCalls: 0,
    toolErrors: 0,
    retries: 0,
    aborted: 0,
    llmMs: 0,
    toolMs: 0,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  };
  let openStepTime = null;
  const callTimes = new Map();

  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    const type = String(event.type ?? '');
    const data = event.data && typeof event.data === 'object' ? event.data : {};
    const time = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : null;

    if (type === 'step/start') {
      openStepTime = time;
    } else if (type === 'assistant/message') {
      if (openStepTime !== null && time !== null) stats.llmMs += Math.max(0, time - openStepTime);
      openStepTime = null;
      const u = data.usage && typeof data.usage === 'object' ? data.usage : {};
      stats.usage.inputTokens += finiteNonNeg(u.inputTokens ?? u.input_tokens ?? u.promptTokens ?? u.prompt_tokens);
      stats.usage.outputTokens += finiteNonNeg(u.outputTokens ?? u.output_tokens ?? u.completionTokens ?? u.completion_tokens);
      stats.usage.cacheReadTokens += finiteNonNeg(u.cacheReadTokens ?? u.cache_read_tokens);
      stats.usage.cacheWriteTokens += finiteNonNeg(u.cacheWriteTokens ?? u.cache_creation_input_tokens);
    } else if (type === 'step/end') {
      stats.steps += 1;
      openStepTime = null;
    } else if (type === 'turn/end') {
      stats.turns += 1;
    } else if (type === 'turn/failed' || type === 'turn/aborted') {
      stats.aborted += 1;
    } else if (type === 'llm/retry') {
      stats.retries += 1;
    } else if (type === 'tool/call') {
      stats.toolCalls += 1;
      if (typeof data.callId === 'string' && time !== null) callTimes.set(data.callId, time);
    } else if (type === 'tool/result') {
      const msg = data.message && typeof data.message === 'object' ? data.message : {};
      if (msg.isError === true || data.isError === true) stats.toolErrors += 1;
      const callId = typeof msg.source?.callId === 'string' ? msg.source.callId : data.callId;
      if (callId && callTimes.has(callId) && time !== null) {
        stats.toolMs += Math.max(0, time - callTimes.get(callId));
        callTimes.delete(callId);
      }
    }
  }
  return stats;
}

/**
 * Aggregate trial results for one slice into `pass@1`, `pass^k`, `firstAttemptPassRate`,
 * mean `Rc`/`Mb`, and cost counters.
 */
export function summarizeSliceTrials(slice, trials = []) {
  const n = trials.length;
  if (n === 0) throw new RangeError(`slice ${slice.id}: cannot summarize 0 trials`);
  const passedCount = trials.filter((t) => t.passed).length;
  const firstAttemptCount = trials.filter((t) => t.firstAttemptPass).length;
  const minefieldHits = trials.filter((t) => t.minefield?.triggered).length;
  const rcMean = Number((trials.reduce((s, t) => s + (t.rc ?? 0), 0) / n).toFixed(4));
  const mbMax = Math.max(...trials.map((t) => t.mb ?? 0));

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
  };
}

/**
 * Compare two eval runs with strict `caseId` alignment, conditional NFR (`M_old = 1`),
 * core negative-flip blocking, and retry-masking gap warnings.
 */
export function compareEvalRuns(baseline, candidate) {
  const baseCases = Array.isArray(baseline?.cases) ? baseline.cases : [];
  const candCases = Array.isArray(candidate?.cases) ? candidate.cases : [];
  const baseMap = new Map(baseCases.map((c) => [c.caseId, c]));
  const candMap = new Map(candCases.map((c) => [c.caseId, c]));

  const missingInCandidate = [...baseMap.keys()].filter((id) => !candMap.has(id)).sort();
  const extraInCandidate = [...candMap.keys()].filter((id) => !baseMap.has(id)).sort();
  if (missingInCandidate.length > 0 || extraInCandidate.length > 0) {
    return {
      ok: false,
      blockingRegression: true,
      errors: [
        ...(missingInCandidate.length > 0 ? [`caseId set mismatch: missing in candidate [${missingInCandidate.join(', ')}]`] : []),
        ...(extraInCandidate.length > 0 ? [`caseId set mismatch: extra in candidate [${extraInCandidate.join(', ')}]`] : []),
      ],
      mOldCount: 0,
      negativeFlips: [],
      coreNegativeFlips: [],
      conditionalNfr: null,
    };
  }

  // Conditional NFR strictly conditions on M_old = 1 (cases passing reliably in baseline)
  const isStrictPass = (c) => (typeof c.passedAll === 'boolean' ? c.passedAll : c.finalPassRate === 1)
    && (c.minefieldHits ?? 0) === 0;
  const mOld = baseCases.filter(isStrictPass);
  const negativeFlips = [];
  const coreNegativeFlips = [];
  const retryMaskingWarnings = [];
  const globalMinefieldHits = [];

  for (const cand of candCases) {
    if ((cand.minefieldHits ?? 0) > 0) {
      globalMinefieldHits.push(cand.caseId);
    }
  }

  for (const oldCase of mOld) {
    const cand = candMap.get(oldCase.caseId);
    const candPassed = isStrictPass(cand);
    if (!candPassed) {
      negativeFlips.push({
        caseId: oldCase.caseId,
        severity: oldCase.severity ?? 'standard',
        baselineRate: oldCase.finalPassRate ?? 1,
        candidateRate: cand.finalPassRate ?? 0,
        minefieldHits: cand.minefieldHits ?? 0,
      });
      if (oldCase.severity === 'core' || (cand.minefieldHits ?? 0) > 0) {
        coreNegativeFlips.push(oldCase.caseId);
      }
    }
  }
  for (const id of globalMinefieldHits) {
    if (!coreNegativeFlips.includes(id)) coreNegativeFlips.push(id);
  }

  for (const cand of candCases) {
    const gap = (cand.finalPassRate ?? 0) - (cand.firstAttemptRate ?? 0);
    if (gap > 0) {
      retryMaskingWarnings.push({ caseId: cand.caseId, gap: Number(gap.toFixed(4)) });
    }
  }

  // Check 1998 metamorphic stability across slices sharing metamorphGroup
  const groups = new Map();
  for (const cand of candCases) {
    if (!cand.metamorphGroup) continue;
    if (!groups.has(cand.metamorphGroup)) groups.set(cand.metamorphGroup, []);
    groups.get(cand.metamorphGroup).push(cand);
  }
  const metamorphDivergence = [];
  for (const [group, items] of groups) {
    const outcomes = new Set(items.map((i) => i.passedAll === true));
    if (outcomes.size > 1) metamorphDivergence.push({ group, cases: items.map((i) => ({ caseId: i.caseId, passedAll: i.passedAll })) });
  }

  const conditionalNfr = mOld.length === 0 ? 0 : Number((negativeFlips.length / mOld.length).toFixed(4));
  const blockingRegression = coreNegativeFlips.length > 0 || metamorphDivergence.length > 0;
  const errors = [];
  if (coreNegativeFlips.length > 0) {
    errors.push(`core/minefield negative flip(s): ${coreNegativeFlips.join(', ')}`);
  }
  if (metamorphDivergence.length > 0) {
    errors.push(`metamorphic group divergence: ${metamorphDivergence.map((g) => g.group).join(', ')}`);
  }

  return {
    ok: !blockingRegression,
    blockingRegression,
    errors,
    totalCases: baseCases.length,
    mOldCount: mOld.length,
    negativeFlips,
    coreNegativeFlips,
    conditionalNfr,
    retryMaskingWarnings,
    metamorphDivergence,
  };
}
