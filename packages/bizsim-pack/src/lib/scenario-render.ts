/**
 * Idempotent, locked, section-scoped projection from the case's declared simulation
 * method artifact into `scenarios/SCENARIOS.md`, plus a shared summary-table renderer
 * reused by `deliverables/FINAL.md` mechanical section sync.
 */
import { parseDocument } from './document.ts'
import { getNodeSimulationMethod, hasNodeSimulationMethod, listNodeSimulationMethods } from './methods/registry.ts'
import { describeReadFailure, readJsonObject, readTextResult } from './read.ts'
import { readState, simulationMethodOf, withGuardedCaseLock } from './state-core.ts'
import { errorMessageOf, isRecord } from './value.ts'
import { writeAtomic } from './write.ts'

const WRITE_BLOCKED_STATUSES = new Set([
  'blocked',
  'superseded',
  'closed_unpublished',
  'accepted_working_view',
])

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

/**
 * Read-only preflight before `bsim calc --project` mutates the case's scenario
 * artifact, ensuring `scenarios/SCENARIOS.md` exists, is contained/parseable,
 * and carries the target sections/columns declared by the active simulation method.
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
  const method = getNodeSimulationMethod(simulationMethodOf(state).method)
  const errors = method.preflightMarkdownProjection(doc)
  return errors.length > 0 ? { ok: false, errors } : { ok: true }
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
    const method = getNodeSimulationMethod(simulationMethodOf(state).method)
    let projected
    try {
      projected = method.projectScenarioMarkdown(runDir, mdRes.value)
    } catch (error) {
      return { ok: false, errors: [errorMessageOf(error)] }
    }
    if (!projected.ok) {
      return { ok: false, errors: projected.errors }
    }
    const changed = projected.text !== mdRes.value
    if (changed) {
      try {
        writeAtomic(runDir, 'scenarios/SCENARIOS.md', projected.text, { rejectSymlinks: true })
      } catch (error) {
        return { ok: false, errors: [`scenarios/SCENARIOS.md: ${errorMessageOf(error)}`] }
      }
    }
    return {
      ok: true,
      changed,
      file: 'scenarios/SCENARIOS.md',
      projected_derived: projected.projectedDerived,
      projected_scenarios: projected.projectedScenarios,
    }
  })
}

/**
 * Render a compact read-only Markdown summary table of computed scenarios or
 * derived base outputs for mechanical sync into `deliverables/FINAL.md`.
 * Returns `null` when no computed scenario model exists yet.
 */
export function renderScenarioSummaryTable(runDir: string): string | null {
  const stateRes = readJsonObject(runDir, 'state.json')
  const rawSim = stateRes.ok && isRecord(stateRes.value.simulation) ? stateRes.value.simulation : null
  const primaryId = rawSim && typeof rawSim.method === 'string' && hasNodeSimulationMethod(rawSim.method)
    ? rawSim.method
    : 'what-if'
  let primaryTable: string | null = null
  let fallbackTable: string | null = null
  for (const method of listNodeSimulationMethods()) {
    const rendered = method.renderSummaryTable(runDir)
    if (method.id === primaryId) primaryTable = rendered
    else if (rendered !== null && fallbackTable === null) fallbackTable = rendered
  }
  return primaryTable ?? fallbackTable
}
