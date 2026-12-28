import path from 'node:path'
import { caseFiles } from '../read.ts'
import { isPlaceholderBlock, isPlaceholderText } from '../document.ts'
import { headerValue, sectionBody, sectionTable } from '../md.ts'
import { comparisonSet } from '../decisions.ts'
import { readState, type RunState } from '../state-core.ts'
import { asText, errorMessageOf } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'
import type { GateEvalOptions } from '../check.ts'
import { gateData } from './gate-data.ts'

const LEVELS = ['sketch', 'draft', 'candidate'] as const

export interface PlanTableSpec {
  readonly level: string
  readonly columns: string[]
}

export const TABLES: Readonly<Record<string, PlanTableSpec>> = {
  'Plan At A Glance': { level: 'sketch', columns: ['item', 'statement', 'linked D-ID or assumption'] },
  'Decision Basis': {
    level: 'sketch',
    columns: ['claim', 'linked D-ID / assumption', 'review status', 'evidence', 'plan effect', 'validation route'],
  },
  'Scenario Fit': { level: 'sketch', columns: ['scenario', 'why this path fits', 'key assumption', 'trigger'] },
  Workstreams: {
    level: 'draft',
    columns: ['workstream', 'action / output', 'owner', 'dependency', 'start condition', 'completion condition'],
  },
  'KPI And Guardrails': { level: 'draft', columns: ['metric', 'role', 'baseline', 'target / decision rule', 'owner', 'cadence'] },
  'Risks, Triggers, And Contingencies': {
    level: 'draft',
    columns: ['risk', 'trigger', 'early signal', 'owner', 'response', 'linked D-ID'],
  },
  'Validation And Open Decisions': {
    level: 'candidate',
    columns: ['item', 'type', 'why it matters', 'owner', 'due / checkpoint', 'route if unresolved'],
  },
  'Execution Readiness Summary': { level: 'candidate', columns: ['check', 'readiness', 'evidence / gap', 'next action'] },
  'Main Bets': { level: 'candidate', columns: ['bet', 'why', 'falsifier', 'owner'] },
  'Cadence And Decision Rights': { level: 'candidate', columns: ['cadence', 'decision', 'owner', 'escalation'] },
  'Dependencies And Preconditions': { level: 'candidate', columns: ['dependency', 'owner', 'needed_by', 'fallback'] },
}

const INLINE_PLACEHOLDER = /\b(?:tbd|todo)\b/i
const UNKNOWN_LEAD = /^(?:unknown(?=$|\b)|未知(?=$|[\s—–\-:：,，;；.。(（]))/i
const HAS_OWNER = /(?:\bowner|负责人)\s*[:：]/i
const HAS_ROUTE = /(?:\broute|路径|验证路径)\s*[:：]/i

function labelledValue(text: string, label: RegExp): string | null {
  const match = label.exec(text)
  return match ? text.slice(match.index + match[0].length).split(/[;；,，]/)[0]?.trim() ?? '' : null
}

const UNKNOWN_PLACEHOLDER_RE = /^(?:unknown|未知|none|无|暂无)$/i

function badCell(value: unknown): boolean {
  const text = asText(value).trim()
  if (isPlaceholderText(text)) return true
  if (INLINE_PLACEHOLDER.test(text)) return true
  if (UNKNOWN_LEAD.test(text)) {
    const owner = labelledValue(text, HAS_OWNER)
    const route = labelledValue(text, HAS_ROUTE)
    return owner === null || route === null
      || isPlaceholderText(owner) || UNKNOWN_PLACEHOLDER_RE.test(owner)
      || isPlaceholderText(route) || UNKNOWN_PLACEHOLDER_RE.test(route)
  }
  return false
}

function checkTable(text: string, heading: string, columns: readonly string[], errors: string[]): void {
  const table = sectionTable(text, heading)
  if (!table) {
    errors.push(`candidate plan missing ## ${heading}`)
    return
  }
  for (const column of columns) {
    if (table.headers.indexOf(column.toLowerCase()) < 0) errors.push(`## ${heading} needs a ${column} column`)
  }
  const rows = table.data.filter(cells => cells.some(cell => cell !== ''))
  if (rows.length === 0) {
    errors.push(`## ${heading} has no row`)
    return
  }
  rows.forEach((cells, index) => {
    for (const column of columns) {
      const headerIndex = table.headers.indexOf(column.toLowerCase())
      if (headerIndex < 0) continue
      if (badCell(cells[headerIndex])) {
        const reason = UNKNOWN_LEAD.test(asText(cells[headerIndex]).trim())
          ? 'unknown needs owner: and route: in'
          : 'empty or placeholder'
        errors.push(`${heading} row ${index + 1} has ${reason} ${column}`)
      }
    }
  })
}

/**
 * The plan gate's subjects: every confirmed comparison-set member when the H1
 * set is open, otherwise the single active candidate (the legacy path). A
 * multi-member set deliberately leaves the active slot empty.
 */
function planSubjects(runDir: string, state: RunState, errors: string[]): string[] | null {
  let set: string[] | null = null
  try {
    set = comparisonSet(runDir)
  } catch (error) {
    errors.push(`decisions/DECISIONS.md: ${errorMessageOf(error)}`)
    return null
  }
  if (set && set.length > 0 && (state.comparison_round ?? 0) >= 1) return set
  return state.active_candidate ? [state.active_candidate] : []
}

function checkCandidatePlan(runDir: string, candidate: string, targetPhase: string | null): string[] {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'candidates', candidate, 'PLAN.md')
  if (!files.exists(file)) return [`candidates/${candidate}/PLAN.md is missing`]
  const errors: string[] = []
  const text = files.read(file)
  const level = headerValue(text, 'plan_level')
  const validLevel = level !== null && (LEVELS as readonly string[]).includes(level)
  if (!validLevel) errors.push(`PLAN.md plan_level ${level ?? 'missing'} is not sketch|draft|candidate`)
  // A sketch is a pre-comparison convenience; the validated boundary requires
  // the full plan matrix (artifacts/candidate-plan spec).
  if (validLevel && level === 'sketch') {
    // The boundary is the phase being entered, not the one already committed:
    // `bsim advance --to validated` evaluates while the state still says
    // `candidates`, so reading state alone let a sketch through (BUG-736).
    let phase: string | null = targetPhase
    if (phase === null) {
      try { phase = readState(runDir).phase } catch { phase = null }
    }
    if (phase === 'validated' || phase === 'closed') {
      errors.push(`PLAN.md plan_level sketch is not accepted at ${phase}; declare draft or candidate`)
    }
  }

  const required = Object.entries(TABLES).filter(([, spec]) => {
    if (!validLevel) return false
    if (level === 'sketch') return spec.level === 'sketch'
    if (level === 'draft') return spec.level === 'sketch' || spec.level === 'draft'
    return true
  })
  for (const [heading, spec] of required) checkTable(text, heading, spec.columns, errors)

  if (validLevel && level === 'candidate') {
    const objective = sectionBody(text, 'Objective And Boundary')
    if (objective === null) errors.push('candidate plan missing ## Objective And Boundary')
    else if (isPlaceholderBlock(objective) || badCell(objective)) errors.push('## Objective And Boundary is empty or a placeholder')
  }
  return errors
}

/**
 * Validate the candidate PLAN.md gate for `decision_review` runs. The optional
 * target phase lets `bsim advance` evaluate the boundary the run is entering.
 */
function checkPlanInner(runDir: string, options?: GateEvalOptions): GateCheckResult {
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
  }
  if (state.run_type !== 'decision_review') {
    return { ok: true, errors: [], note: `not_applicable: plan gate is decision_review only (${state.run_type})` }
  }
  const errors: string[] = []
  const subjects = planSubjects(runDir, state, errors)
  if (subjects === null) return { ok: false, errors }
  if (subjects.length === 0) return { ok: false, errors: ['plan gate needs an active candidate; select one first'] }
  const targetPhase = options?.targetPhase ?? null
  for (const candidate of subjects) {
    const found = checkCandidatePlan(runDir, candidate, targetPhase)
    if (subjects.length > 1) errors.push(...found.map(error => `candidates/${candidate}: ${error}`))
    else errors.push(...found)
  }
  return { ok: errors.length === 0, errors }
}

export function checkPlan(runDir: string, options?: GateEvalOptions): GateCheckResult {
  return gateData(() => checkPlanInner(runDir, options))
}
