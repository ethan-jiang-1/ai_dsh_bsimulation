/**
 * Read-only cross-iteration diff across `basis/basis.json`, derived scenario
 * metrics (`model.json` / `timeseries.json`), panel verdicts, and `DECISION.json`
 * call (`#13`). Consumes strictly contained `caseFiles` / `readJsonObject` reads.
 */
import path from 'node:path'
import { caseFiles, readJsonObject } from './read.ts'
import { readState } from './state.ts'
import { isRecord } from './value.ts'

/** One changed `B-*` row between two iterations. */
export interface IterationBasisChange {
  readonly id: string
  readonly change: 'added' | 'removed' | 'modified'
  readonly before?: {
    readonly value: string | null
    readonly unit: string | null
    readonly status: string | null
    readonly use_mode: string | null
  } | undefined
  readonly after?: {
    readonly value: string | null
    readonly unit: string | null
    readonly status: string | null
    readonly use_mode: string | null
  } | undefined
}

/** One changed derived metric or strategy summary value between two iterations. */
export interface IterationMetricChange {
  readonly id: string
  readonly source: 'model' | 'timeseries'
  readonly unit: string | null
  readonly before: number | null
  readonly after: number | null
  readonly delta: number | null
}

/** One changed panelist seat verdict/confidence between two iterations. */
export interface IterationPanelChange {
  readonly lens: string
  readonly beforeVerdict: string | null
  readonly afterVerdict: string | null
  readonly beforeConfidence: number | null
  readonly afterConfidence: number | null
}

/** Top-level `DECISION.json` call recommendation and confidence transition. */
export interface IterationCallChange {
  readonly beforeRecommendation: string | null
  readonly afterRecommendation: string | null
  readonly beforeConfidence: string | null
  readonly afterConfidence: string | null
  readonly changed: boolean
}

/** Complete read-only diff report comparing two iterations of one case. */
export interface IterationDiffReport {
  readonly available: boolean
  readonly from: number | null
  readonly to: number | null
  readonly reason?: string | undefined
  readonly basis: {
    readonly available: boolean
    readonly note?: string | undefined
    readonly changes: readonly IterationBasisChange[]
  }
  readonly metrics: readonly IterationMetricChange[]
  readonly panel: readonly IterationPanelChange[]
  readonly decision: IterationCallChange
}

interface BasisSnap {
  readonly value: string | null
  readonly unit: string | null
  readonly status: string | null
  readonly use_mode: string | null
}

function strOrNull(val: unknown): string | null {
  if (typeof val === 'string') return val
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  return null
}

function numOrNull(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null
}

function prefixRel(iterPrefix: string | null, rel: string): string {
  return iterPrefix ? `${iterPrefix}/${rel}` : rel
}

function readBasisMap(runDir: string, iterPrefix: string | null): Map<string, BasisSnap> | null {
  const res = readJsonObject(runDir, prefixRel(iterPrefix, 'basis/basis.json'))
  if (!res.ok || !Array.isArray(res.value.items)) return null
  const map = new Map<string, BasisSnap>()
  for (const item of res.value.items) {
    if (!isRecord(item) || typeof item.basis_id !== 'string') continue
    map.set(item.basis_id, {
      value: strOrNull(item.value),
      unit: strOrNull(item.unit),
      status: strOrNull(item.status),
      use_mode: strOrNull(item.use_mode),
    })
  }
  return map
}

function diffBasis(runDir: string, fromPrefix: string, toPrefix: string | null): IterationDiffReport['basis'] {
  const before = readBasisMap(runDir, fromPrefix)
  const after = readBasisMap(runDir, toPrefix)
  if (!before) {
    return { available: false, note: `missing ${fromPrefix}/basis/basis.json snapshot`, changes: [] }
  }
  if (!after) {
    return { available: false, note: `missing ${prefixRel(toPrefix, 'basis/basis.json')}`, changes: [] }
  }
  const ids = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a.localeCompare(b))
  const changes: IterationBasisChange[] = []
  for (const id of ids) {
    const b = before.get(id)
    const a = after.get(id)
    if (!b && a) {
      changes.push({ id, change: 'added', after: a })
    } else if (b && !a) {
      changes.push({ id, change: 'removed', before: b })
    } else if (
      b && a && (b.value !== a.value || b.unit !== a.unit || b.status !== a.status || b.use_mode !== a.use_mode)
    ) {
      changes.push({ id, change: 'modified', before: b, after: a })
    }
  }
  return { available: true, changes }
}

interface MetricSnap {
  readonly source: 'model' | 'timeseries'
  readonly unit: string | null
  readonly value: number
}

function readMetricMap(runDir: string, iterPrefix: string | null): Map<string, MetricSnap> {
  const map = new Map<string, MetricSnap>()
  const modelRes = readJsonObject(runDir, prefixRel(iterPrefix, 'scenarios/model.json'))
  if (modelRes.ok && Array.isArray(modelRes.value.derived)) {
    for (const row of modelRes.value.derived) {
      if (!isRecord(row)) continue
      const id = typeof row.metric_id === 'string' ? row.metric_id : null
      const val = numOrNull(row.output)
      if (id && val !== null) {
        map.set(id, { source: 'model', unit: strOrNull(row.unit), value: val })
      }
    }
  }
  const tsRes = readJsonObject(runDir, prefixRel(iterPrefix, 'scenarios/timeseries.json'))
  if (tsRes.ok && Array.isArray(tsRes.value.strategies)) {
    const unit = strOrNull(tsRes.value.currency)
    for (const strat of tsRes.value.strategies) {
      if (!isRecord(strat) || typeof strat.id !== 'string') continue
      const computed = isRecord(strat.computed) ? strat.computed : null
      const summary = computed && isRecord(computed.summary) ? computed.summary : null
      if (!summary) continue
      for (const [k, v] of Object.entries(summary)) {
        const val = numOrNull(v)
        if (val !== null) map.set(`${strat.id}.${k}`, { source: 'timeseries', unit, value: val })
      }
    }
  }
  return map
}

function diffMetrics(runDir: string, fromPrefix: string, toPrefix: string | null): IterationMetricChange[] {
  const before = readMetricMap(runDir, fromPrefix)
  const after = readMetricMap(runDir, toPrefix)
  const ids = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a.localeCompare(b))
  const out: IterationMetricChange[] = []
  for (const id of ids) {
    const b = before.get(id)
    const a = after.get(id)
    const bVal = b?.value ?? null
    const aVal = a?.value ?? null
    if (bVal === aVal) continue
    out.push({
      id,
      source: a?.source ?? b?.source ?? 'model',
      unit: a?.unit ?? b?.unit ?? null,
      before: bVal,
      after: aVal,
      delta: bVal !== null && aVal !== null ? Number((aVal - bVal).toFixed(6)) : null,
    })
  }
  return out
}

interface PanelSnap {
  readonly verdict: string | null
  readonly confidence: number | null
}

function readPanelMap(runDir: string, iterPrefix: string | null): Map<string, PanelSnap> {
  const files = caseFiles(runDir)
  const dirRel = prefixRel(iterPrefix, 'panel/verdicts')
  const absDir = path.join(runDir, dirRel)
  const map = new Map<string, PanelSnap>()
  if (files.kind(absDir) !== 'dir') return map
  for (const name of files.list(absDir).filter(f => f.endsWith('.json'))) {
    const res = readJsonObject(runDir, `${dirRel}/${name}`)
    if (!res.ok) continue
    const lens = typeof res.value.lens === 'string' ? res.value.lens.trim().toLowerCase() : ''
    if (!lens) continue
    map.set(lens, {
      verdict: strOrNull(res.value.verdict),
      confidence: numOrNull(res.value.confidence),
    })
  }
  return map
}

function diffPanel(runDir: string, fromPrefix: string, toPrefix: string | null): IterationPanelChange[] {
  const before = readPanelMap(runDir, fromPrefix)
  const after = readPanelMap(runDir, toPrefix)
  const lenses = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a.localeCompare(b))
  const out: IterationPanelChange[] = []
  for (const lens of lenses) {
    const b = before.get(lens)
    const a = after.get(lens)
    const bVerdict = b?.verdict ?? null
    const aVerdict = a?.verdict ?? null
    const bConf = b?.confidence ?? null
    const aConf = a?.confidence ?? null
    if (bVerdict === aVerdict && bConf === aConf) continue
    out.push({
      lens,
      beforeVerdict: bVerdict,
      afterVerdict: aVerdict,
      beforeConfidence: bConf,
      afterConfidence: aConf,
    })
  }
  return out
}

function readCall(runDir: string, iterPrefix: string | null): { recommendation: string | null; confidence: string | null } {
  const res = readJsonObject(runDir, prefixRel(iterPrefix, 'assessment/DECISION.json'))
  if (!res.ok || !isRecord(res.value.call)) return { recommendation: null, confidence: null }
  return {
    recommendation: strOrNull(res.value.call.recommendation),
    confidence: strOrNull(res.value.call.confidence),
  }
}

/**
 * Compute a deterministic read-only diff between two iterations of `runDir`.
 * Defaults to comparing `iteration - 1` against the current live iteration.
 */
export function computeIterationDiff(
  runDir: string,
  options: { readonly from?: number | undefined; readonly to?: number | undefined } = {},
): IterationDiffReport {
  const state = readState(runDir)
  const emptyDecision: IterationCallChange = {
    beforeRecommendation: null,
    afterRecommendation: null,
    beforeConfidence: null,
    afterConfidence: null,
    changed: false,
  }
  if (state.iteration < 1 && options.from === undefined && options.to === undefined) {
    return {
      available: false,
      from: null,
      to: state.iteration,
      reason: 'no prior iteration to compare (iteration is 0)',
      basis: { available: false, note: 'no prior iteration', changes: [] },
      metrics: [],
      panel: [],
      decision: emptyDecision,
    }
  }
  const to = options.to ?? state.iteration
  const from = options.from ?? to - 1
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= to || to > state.iteration) {
    throw new Error(`invalid diff range: from=${String(from)} to=${String(to)} (current iteration=${state.iteration})`)
  }
  const fromPrefix = `history/iter-${from}`
  const toPrefix = to === state.iteration ? null : `history/iter-${to}`
  const basis = diffBasis(runDir, fromPrefix, toPrefix)
  const metrics = diffMetrics(runDir, fromPrefix, toPrefix)
  const panel = diffPanel(runDir, fromPrefix, toPrefix)
  const beforeCall = readCall(runDir, fromPrefix)
  const afterCall = readCall(runDir, toPrefix)
  const decision: IterationCallChange = {
    beforeRecommendation: beforeCall.recommendation,
    afterRecommendation: afterCall.recommendation,
    beforeConfidence: beforeCall.confidence,
    afterConfidence: afterCall.confidence,
    changed: beforeCall.recommendation !== afterCall.recommendation || beforeCall.confidence !== afterCall.confidence,
  }
  return { available: true, from, to, basis, metrics, panel, decision }
}

/** Format an `IterationDiffReport` as compact plain text for CLI output. */
export function formatIterationDiffText(report: IterationDiffReport): string {
  if (!report.available) {
    return `diff unavailable: ${report.reason ?? 'no prior iteration'}\n`
  }
  const lines = [`iter ${report.from} -> iter ${report.to}`]
  if (!report.basis.available) {
    lines.push(`basis: unavailable (${report.basis.note ?? 'snapshot missing'})`)
  } else if (report.basis.changes.length === 0) {
    lines.push('basis: unchanged')
  } else {
    lines.push(`basis (${report.basis.changes.length} change(s)):`)
    for (const c of report.basis.changes) {
      const bVal = c.before?.value ?? 'none'
      const aVal = c.after?.value ?? 'none'
      lines.push(`  - ${c.id} [${c.change}]: ${bVal} -> ${aVal}`)
    }
  }
  if (report.metrics.length === 0) lines.push('metrics: unchanged')
  else {
    lines.push(`metrics (${report.metrics.length} change(s)):`)
    for (const m of report.metrics) {
      lines.push(`  - ${m.id}: ${m.before ?? 'none'} -> ${m.after ?? 'none'}${m.unit ? ` ${m.unit}` : ''}`)
    }
  }
  if (report.panel.length === 0) lines.push('panel: unchanged')
  else {
    lines.push(`panel (${report.panel.length} change(s)):`)
    for (const p of report.panel) {
      lines.push(`  - ${p.lens}: ${p.beforeVerdict ?? 'none'} -> ${p.afterVerdict ?? 'none'}`)
    }
  }
  if (report.decision.changed) {
    lines.push(
      `decision: ${report.decision.beforeRecommendation ?? 'none'} (${report.decision.beforeConfidence ?? 'none'})`
      + ` -> ${report.decision.afterRecommendation ?? 'none'} (${report.decision.afterConfidence ?? 'none'})`,
    )
  } else {
    lines.push('decision: unchanged')
  }
  return `${lines.join('\n')}\n`
}
