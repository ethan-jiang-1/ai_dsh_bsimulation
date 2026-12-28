/**
 * Idempotent, locked, section-scoped projection from computed scenario artifacts
 * (`scenarios/model.json` for `what-if`, `scenarios/timeseries.json` for
 * `multi-period-cashflow`) into `scenarios/SCENARIOS.md` (`## Derived Metrics`
 * and `## Scenario Matrix`), plus a shared summary-table renderer reused by
 * `deliverables/FINAL.md` mechanical section sync.
 */
import { replaceSectionTable } from './basis-render.ts'
import { findSection, normalizeLines, parseDocument, tableOf } from './document.ts'
import { V6_DERIVED_COLUMNS } from './methods/what-if.ts'
import { sectionContentLines } from './md.ts'
import { describeReadFailure, readJsonObject, readTextResult } from './read.ts'
import { readState, simulationMethodOf, withGuardedCaseLock } from './state-core.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'
import { writeAtomic } from './write.ts'

const WRITE_BLOCKED_STATUSES = new Set([
  'blocked',
  'superseded',
  'closed_unpublished',
  'accepted_working_view',
])

const DEFAULT_MATRIX_COLUMNS = ['scenario', 'outputs', 'trigger', 'human_owner'] as const

/** Result returned by `projectScenarioTables`. */
export type ScenarioProjectionResult =
  | {
    readonly ok: true
    readonly changed: boolean
    readonly file: 'scenarios/SCENARIOS.md'
    readonly projected_derived: number
    readonly projected_scenarios: number
  }
  | { readonly ok: false; readonly errors: readonly string[] }

function escapeMdCell(raw: unknown): string {
  const text = raw === null || raw === undefined ? '' : asText(raw)
  return text
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/(\\*)\|/g, (_m, slashes: string) => `${slashes}${slashes}\\|`)
    .trim()
}

function formatMetricMap(
  outputs: Record<string, unknown>,
  deltas: Record<string, unknown> | null,
  unitsByMetric: ReadonlyMap<string, string>,
  isBase: boolean,
): string {
  const parts: string[] = []
  for (const [metricId, value] of Object.entries(outputs)) {
    if (value === null) {
      parts.push(`${metricId}=unrecoverable`)
      continue
    }
    const unit = unitsByMetric.get(metricId)
    const valText = unit ? `${asText(value)} ${unit}` : asText(value)
    if (isBase || !deltas) {
      parts.push(`${metricId}=${valText}`)
      continue
    }
    const delta = deltas[metricId]
    if (typeof delta === 'number' && Number.isFinite(delta)) {
      const sign = delta > 0 ? '+' : ''
      parts.push(`${metricId}=${valText} (delta ${sign}${delta})`)
    } else {
      parts.push(`${metricId}=${valText}`)
    }
  }
  return parts.join('; ')
}

const REQUIRED_CASHFLOW_SUMMARY_NUMBERS = [
  'min_cash',
  'cash_trough_period',
  'peak_funding_need',
  'ending_cash',
  'tco_total',
] as const

function assertFiniteSummaryNumber(strategyId: string, summary: Record<string, unknown>, key: string): number {
  const value = summary[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`strategy ${strategyId} computed.summary.${key} must be a finite number`)
  }
  return value
}

function formatCashflowStrategyOutputs(
  strategyId: string,
  summary: Record<string, unknown>,
  currency: string,
  periodUnit: string,
): string {
  for (const key of REQUIRED_CASHFLOW_SUMMARY_NUMBERS) {
    assertFiniteSummaryNumber(strategyId, summary, key)
  }
  const parts = [
    `min_cash=${asText(summary.min_cash)} ${currency}`,
    `trough_period=${asText(summary.cash_trough_period)} ${periodUnit}`,
    `peak_funding=${asText(summary.peak_funding_need)} ${currency}`,
    `ending_cash=${asText(summary.ending_cash)} ${currency}`,
    `tco=${asText(summary.tco_total)} ${currency}`,
  ]
  if (summary.cumulative_net_cash !== undefined) {
    const cumNet = assertFiniteSummaryNumber(strategyId, summary, 'cumulative_net_cash')
    parts.push(`cumulative_net_cash=${cumNet} ${currency}`)
  }
  if (summary.payback_period !== null && summary.payback_period !== undefined) {
    const paybackPeriod = assertFiniteSummaryNumber(strategyId, summary, 'payback_period')
    parts.push(`payback_period=${paybackPeriod} ${periodUnit}`)
  } else if (typeof summary.payback_kind === 'string' && summary.payback_kind.trim() !== '') {
    parts.push(`payback=${summary.payback_kind.trim()}`)
  } else {
    parts.push('payback=unrecovered')
  }
  return parts.join('; ')
}

function whatIfScenarioOutputsById(model: Record<string, unknown>): Map<string, string> {
  const out = new Map<string, string>()
  const derived = Array.isArray(model.derived) ? model.derived : []
  const unitsByMetric = new Map<string, string>()
  for (const entry of derived) {
    if (!isRecord(entry) || typeof entry.metric_id !== 'string') continue
    if (typeof entry.unit === 'string' && entry.unit.trim() !== '') {
      unitsByMetric.set(entry.metric_id.trim(), entry.unit.trim())
    }
  }
  const scenarios = Array.isArray(model.scenarios) ? model.scenarios : []
  for (const scenario of scenarios) {
    if (!isRecord(scenario) || typeof scenario.id !== 'string' || scenario.id.trim() === '') continue
    const id = scenario.id.trim()
    if (typeof scenario.uncomputed_reason === 'string' && scenario.uncomputed_reason.trim() !== '' && !isRecord(scenario.outputs)) {
      out.set(id, `uncomputed: ${scenario.uncomputed_reason.trim()}`)
      continue
    }
    if (!isRecord(scenario.outputs)) continue
    const isBase = id.toLowerCase() === 'base'
    const deltas = isRecord(scenario.deltas) ? scenario.deltas : null
    out.set(id, formatMetricMap(scenario.outputs, deltas, unitsByMetric, isBase))
  }
  return out
}

function cashflowOutputsById(ts: Record<string, unknown>): Map<string, string> {
  const out = new Map<string, string>()
  const currency = typeof ts.currency === 'string' ? ts.currency.trim() : ''
  const periodUnit = typeof ts.period_unit === 'string' ? ts.period_unit.trim() : ''
  const strategies = Array.isArray(ts.strategies) ? ts.strategies : []
  for (const strategy of strategies) {
    if (!isRecord(strategy) || typeof strategy.id !== 'string' || strategy.id.trim() === '') continue
    const computed = isRecord(strategy.computed) ? strategy.computed : null
    const summary = computed && isRecord(computed.summary) ? computed.summary : null
    if (!summary) continue
    out.set(strategy.id.trim(), formatCashflowStrategyOutputs(strategy.id.trim(), summary, currency, periodUnit))
  }
  return out
}

function projectDerivedMetrics(mdText: string, model: Record<string, unknown>): { text: string; count: number } {
  const rawDerived = Array.isArray(model.derived) ? model.derived : []
  const naReason = typeof model.derived_not_applicable_reason === 'string'
    ? model.derived_not_applicable_reason.trim()
    : ''
  if (rawDerived.length === 0 && naReason !== '') {
    const headerOnly = [
      `| ${V6_DERIVED_COLUMNS.join(' | ')} |`,
      `|${V6_DERIVED_COLUMNS.map(() => '---').join('|')}|`,
    ]
    // Preserve authored intro prose and keep the GFM header-only table required by `checkDerivedV6`.
    const withHeader = replaceSectionTable(mdText, 'Derived Metrics', headerOnly, 'scenarios/SCENARIOS.md')
    const hasDisclosure = sectionContentLines(withHeader, 'Derived Metrics').some(line => line.includes(naReason))
    if (hasDisclosure) return { text: withHeader, count: 0 }
    const docAfter = parseDocument(withHeader)
    const sectionAfter = findSection(docAfter, 'Derived Metrics')
    if (!sectionAfter) throw new Error('scenarios/SCENARIOS.md is missing ## Derived Metrics section')
    const linesAfter = normalizeLines(withHeader)
    let insertAt = sectionAfter.bodyEnd
    while (insertAt > sectionAfter.bodyStart && (linesAfter[insertAt - 1] ?? '').trim() === '') insertAt -= 1
    const nextLines = [
      ...linesAfter.slice(0, insertAt),
      '',
      `Not applicable: ${naReason}`,
      '',
      ...linesAfter.slice(sectionAfter.bodyEnd),
    ]
    const joined = nextLines.join('\n')
    return { text: joined.endsWith('\n') ? joined : `${joined}\n`, count: 0 }
  }

  const doc = parseDocument(mdText)
  const section = findSection(doc, 'Derived Metrics')
  if (!section) throw new Error('scenarios/SCENARIOS.md is missing ## Derived Metrics section')
  const existing = tableOf(section)
  const existingMeta = new Map<string, { formula: string; time_scope: string }>()
  if (existing) {
    const idIdx = existing.headers.indexOf('metric_id')
    const formulaIdx = existing.headers.indexOf('formula')
    const scopeIdx = existing.headers.indexOf('time_scope')
    for (const cells of existing.data) {
      const id = (idIdx >= 0 ? (cells[idIdx] ?? '') : '').trim()
      if (!id) continue
      existingMeta.set(id, {
        formula: (formulaIdx >= 0 ? (cells[formulaIdx] ?? '') : '').trim(),
        time_scope: (scopeIdx >= 0 ? (cells[scopeIdx] ?? '') : '').trim(),
      })
    }
  }

  const rows: string[] = []
  for (const [index, entry] of rawDerived.entries()) {
    if (!isRecord(entry)) throw new Error(`scenarios/model.json derived[${index}] must be an object`)
    const metricId = typeof entry.metric_id === 'string' ? entry.metric_id.trim() : ''
    if (!metricId) throw new Error(`scenarios/model.json derived[${index}] has no metric_id`)
    const formulaRef = typeof entry.formula_ref === 'string' ? entry.formula_ref.trim() : ''
    if (!formulaRef) throw new Error(`derived metric ${metricId} has no formula_ref`)
    if (entry.output === undefined || entry.output === null || typeof entry.unit !== 'string' || entry.unit.trim() === '') {
      throw new Error(`derived metric ${metricId} has no computed output/unit; run bsim calc first`)
    }
    const prev = existingMeta.get(metricId)
    const formula = prev?.formula || (typeof entry.formula === 'string' && entry.formula.trim() !== '' ? entry.formula.trim() : formulaRef)
    const timeScope = prev?.time_scope || (typeof entry.time_scope === 'string' && entry.time_scope.trim() !== '' ? entry.time_scope.trim() : 'model horizon')
    const inputs = isRecord(entry.inputs)
      ? Object.values(entry.inputs).filter((v): v is string => typeof v === 'string' && v.trim() !== '').join(', ')
      : ''
    const values: Record<string, string> = {
      metric_id: metricId,
      formula,
      formula_ref: formulaRef,
      input_basis_refs: inputs,
      output: asText(entry.output),
      unit: entry.unit.trim(),
      time_scope: timeScope,
    }
    rows.push(`| ${V6_DERIVED_COLUMNS.map(col => escapeMdCell(values[col] ?? '')).join(' | ')} |`)
  }
  const tableLines = [
    `| ${V6_DERIVED_COLUMNS.join(' | ')} |`,
    `|${V6_DERIVED_COLUMNS.map(() => '---').join('|')}|`,
    ...rows,
  ]
  return { text: replaceSectionTable(mdText, 'Derived Metrics', tableLines, 'scenarios/SCENARIOS.md'), count: rows.length }
}

function projectScenarioMatrix(
  mdText: string,
  outputsById: ReadonlyMap<string, string>,
  options: { readonly addMissingOutputsColumn?: boolean } = {},
): { text: string; count: number } {
  if (outputsById.size === 0) return { text: mdText, count: 0 }
  const doc = parseDocument(mdText)
  const section = findSection(doc, 'Scenario Matrix')
  if (!section) throw new Error('scenarios/SCENARIOS.md is missing ## Scenario Matrix section')
  const existing = tableOf(section)
  const headers = existing ? [...existing.headers] : [...DEFAULT_MATRIX_COLUMNS]
  const scenarioCol = headers.indexOf('scenario')
  if (scenarioCol < 0) {
    throw new Error('scenarios/SCENARIOS.md ## Scenario Matrix needs a scenario column')
  }
  let outputsCol = headers.indexOf('outputs')
  if (outputsCol < 0) {
    if (!options.addMissingOutputsColumn) {
      throw new Error('scenarios/SCENARIOS.md ## Scenario Matrix needs scenario and outputs columns')
    }
    outputsCol = headers.length
    headers.push('outputs')
  }

  const normalizedOutputs = new Map<string, { id: string; text: string }>()
  for (const [id, text] of outputsById) {
    normalizedOutputs.set(id.toLowerCase(), { id, text })
  }

  const handled = new Set<string>()
  const nextRows: string[][] = []
  if (existing) {
    for (const rawRow of existing.data) {
      if (!rawRow.some(cell => cell.trim() !== '')) continue
      const row = headers.map((_, idx) => rawRow[idx] ?? '')
      const key = (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase()
      const computed = normalizedOutputs.get(key)
      if (computed) {
        row[outputsCol] = escapeMdCell(computed.text)
        handled.add(key)
      }
      nextRows.push(row)
    }
  }
  for (const [key, computed] of normalizedOutputs) {
    if (handled.has(key)) continue
    const row = headers.map(() => '')
    row[scenarioCol] = escapeMdCell(computed.id)
    row[outputsCol] = escapeMdCell(computed.text)
    nextRows.push(row)
  }

  const tableLines = [
    `| ${headers.join(' | ')} |`,
    `|${headers.map(() => '---').join('|')}|`,
    ...nextRows.map(cells => `| ${cells.map(cell => cell.trim()).join(' | ')} |`),
  ]
  return { text: replaceSectionTable(mdText, 'Scenario Matrix', tableLines, 'scenarios/SCENARIOS.md'), count: normalizedOutputs.size }
}

/**
 * Read-only preflight before `bsim calc --project` mutates `scenarios/model.json`
 * or `scenarios/timeseries.json`, ensuring `scenarios/SCENARIOS.md` exists, is
 * contained/parseable, and carries the required target sections and columns.
 */
export function preflightScenarioProjection(
  runDir: string,
): { readonly ok: true } | { readonly ok: false; readonly errors: readonly string[] } {
  const mdRes = readTextResult(runDir, 'scenarios/SCENARIOS.md', { rejectSymlinks: true })
  if (!mdRes.ok) {
    return {
      ok: false,
      errors: [mdRes.status === 'absent' ? 'missing scenarios/SCENARIOS.md' : `scenarios/SCENARIOS.md: ${describeReadFailure(mdRes)}`],
    }
  }
  let doc
  try {
    doc = parseDocument(mdRes.value)
  } catch (error) {
    return { ok: false, errors: [`scenarios/SCENARIOS.md: ${errorMessageOf(error)}`] }
  }
  let state
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
  const method = simulationMethodOf(state).method
  if (method === 'multi-period-cashflow') {
    const matrix = findSection(doc, 'Scenario Matrix')
    if (!matrix) return { ok: false, errors: ['scenarios/SCENARIOS.md is missing ## Scenario Matrix section'] }
    const table = tableOf(matrix)
    if (table && table.headers.indexOf('scenario') < 0) {
      return { ok: false, errors: ['scenarios/SCENARIOS.md ## Scenario Matrix needs a scenario column'] }
    }
  } else {
    if (!findSection(doc, 'Derived Metrics')) {
      return { ok: false, errors: ['scenarios/SCENARIOS.md is missing ## Derived Metrics section'] }
    }
    const matrix = findSection(doc, 'Scenario Matrix')
    const table = matrix ? tableOf(matrix) : null
    if (table && (table.headers.indexOf('scenario') < 0 || table.headers.indexOf('outputs') < 0)) {
      return { ok: false, errors: ['scenarios/SCENARIOS.md ## Scenario Matrix needs scenario and outputs columns'] }
    }
  }
  return { ok: true }
}

/**
 * Project already-computed scenario JSON outputs into `scenarios/SCENARIOS.md`
 * under `withGuardedCaseLock`, preserving all authored judgment columns and prose.
 */
export function projectScenarioTables(runDir: string): ScenarioProjectionResult {
  return withGuardedCaseLock(runDir, (state) => {
    if (state.phase === 'closed' || WRITE_BLOCKED_STATUSES.has(state.status)) {
      return {
        ok: false,
        errors: [`cannot project scenarios/SCENARIOS.md: case is ${state.phase} (${state.status})`],
      }
    }
    const mdRes = readTextResult(runDir, 'scenarios/SCENARIOS.md', { rejectSymlinks: true })
    if (!mdRes.ok) {
      return {
        ok: false,
        errors: [mdRes.status === 'absent' ? 'missing scenarios/SCENARIOS.md' : `scenarios/SCENARIOS.md: ${describeReadFailure(mdRes)}`],
      }
    }
    const method = simulationMethodOf(state).method
    let nextText = mdRes.value
    let projectedDerived = 0
    let projectedScenarios = 0
    try {
      if (method === 'multi-period-cashflow') {
        const tsRes = readJsonObject(runDir, 'scenarios/timeseries.json', { rejectSymlinks: true })
        if (!tsRes.ok) {
          return {
            ok: false,
            errors: [tsRes.status === 'absent' ? 'missing scenarios/timeseries.json' : `scenarios/timeseries.json: ${describeReadFailure(tsRes)}`],
          }
        }
        const projected = projectScenarioMatrix(nextText, cashflowOutputsById(tsRes.value), { addMissingOutputsColumn: true })
        nextText = projected.text
        projectedScenarios = projected.count
      } else {
        const modelRes = readJsonObject(runDir, 'scenarios/model.json', { rejectSymlinks: true })
        if (!modelRes.ok) {
          return {
            ok: false,
            errors: [modelRes.status === 'absent' ? 'missing scenarios/model.json' : `scenarios/model.json: ${describeReadFailure(modelRes)}`],
          }
        }
        const derivedRes = projectDerivedMetrics(nextText, modelRes.value)
        nextText = derivedRes.text
        projectedDerived = derivedRes.count
        const matrixRes = projectScenarioMatrix(nextText, whatIfScenarioOutputsById(modelRes.value))
        nextText = matrixRes.text
        projectedScenarios = matrixRes.count
      }
    } catch (error) {
      return { ok: false, errors: [errorMessageOf(error)] }
    }
    const changed = nextText !== mdRes.value
    if (changed) {
      try {
        writeAtomic(runDir, 'scenarios/SCENARIOS.md', nextText, { rejectSymlinks: true })
      } catch (error) {
        return { ok: false, errors: [`scenarios/SCENARIOS.md: ${errorMessageOf(error)}`] }
      }
    }
    return {
      ok: true,
      changed,
      file: 'scenarios/SCENARIOS.md',
      projected_derived: projectedDerived,
      projected_scenarios: projectedScenarios,
    }
  })
}

/**
 * Render a compact read-only Markdown summary table of computed scenarios or
 * derived base outputs for mechanical sync into `deliverables/FINAL.md`.
 * Returns `null` when no computed scenario model exists yet.
 */
export function renderScenarioSummaryTable(runDir: string): string | null {
  const tsRes = readJsonObject(runDir, 'scenarios/timeseries.json', { rejectSymlinks: true })
  if (tsRes.ok) {
    const byId = cashflowOutputsById(tsRes.value)
    if (byId.size > 0) {
      return [
        '| scenario | outputs |',
        '|---|---|',
        ...[...byId.entries()].map(([id, text]) => `| ${escapeMdCell(id)} | ${escapeMdCell(text)} |`),
      ].join('\n')
    }
  }
  const modelRes = readJsonObject(runDir, 'scenarios/model.json', { rejectSymlinks: true })
  if (!modelRes.ok) return null
  const byId = whatIfScenarioOutputsById(modelRes.value)
  if (byId.size > 0) {
    return [
      '| scenario | outputs |',
      '|---|---|',
      ...[...byId.entries()].map(([id, text]) => `| ${escapeMdCell(id)} | ${escapeMdCell(text)} |`),
    ].join('\n')
  }
  const derived = Array.isArray(modelRes.value.derived) ? modelRes.value.derived : []
  const computedBase = derived.filter(
    (item): item is Record<string, unknown> => isRecord(item) && typeof item.metric_id === 'string' && item.output !== undefined,
  )
  if (computedBase.length === 0) return null
  const baseText = computedBase
    .map(item => `${asText(item.metric_id)}=${asText(item.output)}${typeof item.unit === 'string' && item.unit ? ` ${item.unit}` : ''}`)
    .join('; ')
  return [
    '| scenario | outputs |',
    '|---|---|',
    `| base | ${escapeMdCell(baseText)} |`,
  ].join('\n')
}
