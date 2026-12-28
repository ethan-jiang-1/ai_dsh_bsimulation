import path from 'node:path'
import { isRegisteredFormulaId } from '../shared/methods/registry.ts'
import { latestDecision } from './decisions.ts'
import { isPlaceholderText } from './document.ts'
import { caseFiles, describeReadFailure, readJsonObject } from './read.ts'
import { PHASES, RUN_SCHEMA_VERSION, recordSchemaVersionOf, sha256, type RunState } from './state-core.ts'
import { asText, errorMessageOf, isRecord, stableStringify } from './value.ts'
import type { ProjectionBrief } from '../shared/contracts.ts'

/** The authored brief schema; v9 is the schema that owns it. */
export const BRIEF_SCHEMA = 'decision-brief/1'
export const BRIEF_SCHEMA_VERSION = 9
export const REGION_START = '<!-- bizsim:brief:start -->'
export const REGION_END = '<!-- bizsim:brief:end -->'

export const RECOMMENDATIONS = ['go', 'conditional_go', 'no_go', 'insufficient_evidence'] as const
export const CONFIDENCES = ['low', 'medium', 'high'] as const
export const CRUX_STATUSES = ['verified', 'not_verified', 'rejected'] as const
export const EFFECT_KINDS = ['delta', 'ending_cash', 'level', 'ratio', 'duration'] as const
export const ROUTE_KINDS = ['evidence', 'decision'] as const
export const SEVERITIES = ['critical', 'major', 'minor'] as const

export interface DecisionBriefGuard {
  readonly id?: unknown
  readonly severity?: unknown
  readonly status?: unknown
  readonly text?: unknown
}

/**
 * The read-only brief view contract (`ProjectionBrief`). Untrusted JSON inputs
 * are validated at runtime by `validateBrief` and `adoptionGuardsOpen`.
 */
export type DecisionBrief = ProjectionBrief

/** The authored object exactly as parsed; write paths and digests use this. */
export interface ParsedBriefRecord extends ProjectionBrief {
  readonly [key: string]: unknown
}

export interface BriefValidationResult {
  readonly errors: string[]
  readonly missing: string[]
}

export interface ValidateBriefOptions {
  readonly runType?: string | undefined
  readonly schemaVersion?: number | null | undefined
  readonly state?: Pick<RunState, 'iteration' | 'basis_digest' | 'run_schema_version'> | null | undefined
}

/** True when the run currently holds an active H2 `candidate_disposition: adopt` row. */
export function hasActiveAdoptDisposition(runDir: string): boolean {
  const row = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed'])
  return row?.option === 'adopt'
}

/**
 * The critical guards a conditional_go adoption still owes: severity critical
 * conditions whose status is anything but satisfied. Empty for every other
 * recommendation or when all critical guards are satisfied.
 */
export function adoptionGuardsOpen(
  brief: DecisionBrief | Readonly<Record<string, unknown>> | null | undefined,
): DecisionBriefGuard[] {
  if (!brief) return []
  const call = isRecord(brief.call) ? brief.call : null
  if (call?.recommendation !== 'conditional_go') return []
  const instrument = isRecord(brief.instrument) ? brief.instrument : null
  const validation = instrument && isRecord(instrument.validation) ? instrument.validation : null
  const raw: unknown = validation ? validation.conditions : undefined
  if (raw !== undefined && raw !== null && !Array.isArray(raw)) {
    // A present container that is not a list is a malformed brief, not "no
    // guards": shrinking the guard set silently is the defect (BUG-740).
    throw new Error(`instrument.validation.conditions must be an array; found ${typeof raw}`)
  }
  const conditions: readonly unknown[] = Array.isArray(raw) ? raw : []
  // A guard list is structured evidence: an element that is not an object is a
  // malformed brief, not an absent guard, so it fails closed with a name
  // instead of dereferencing undefined.
  const guards: DecisionBriefGuard[] = []
  for (const [index, condition] of conditions.entries()) {
    if (!isRecord(condition)) {
      throw new Error(
        `instrument.validation.conditions must contain objects; element ${index} is ${condition === null ? 'null' : typeof condition}`,
      )
    }
    if (condition.severity === 'critical' && condition.status !== 'satisfied') {
      guards.push(condition)
    }
  }
  return guards
}

/**
 * Single-owner check for whether `adopt` / `h2_disposition` `adopt` has
 * satisfied critical guards in `assessment/DECISION.json`. Returns `null` when
 * satisfied or legacy-exempt; returns a descriptive refusal message when
 * unreadable, malformed, or blocked by open critical guards.
 */
export function adoptionGuardsRejection(
  runDir: string,
  state: Pick<RunState, 'phase' | 'run_schema_version'> | Readonly<Record<string, unknown>>,
): string | null {
  const briefRes = readJsonObject(runDir, 'assessment/DECISION.json')
  if (!briefRes.ok) {
    if (briefRes.status !== 'absent') {
      return `cannot verify adoption guards: assessment/DECISION.json is ${briefRes.status}: ${describeReadFailure(briefRes)}`
    }
    const schemaVersion = typeof state.run_schema_version === 'number' && Number.isInteger(state.run_schema_version)
      ? state.run_schema_version
      : (recordSchemaVersionOf(runDir) ?? 0)
    const phase = typeof state.phase === 'string' ? state.phase : ''
    const requiresBrief = schemaVersion >= BRIEF_SCHEMA_VERSION
      && (PHASES as readonly string[]).indexOf(phase) >= (PHASES as readonly string[]).indexOf('simulated')
    if (requiresBrief) {
      return `adopt requires assessment/DECISION.json at ${phase} for run schema v${schemaVersion}; the critical guards cannot be verified without it`
    }
    return null
  }
  let open: DecisionBriefGuard[]
  try {
    open = adoptionGuardsOpen(briefRes.value)
  } catch (error) {
    return `cannot verify adoption guards: ${errorMessageOf(error)}`
  }
  if (open.length > 0) {
    const ids = open.map(guard => asText(guard.id, 'guard')).join(', ')
    return `critical guard unsatisfied; adoption requires verified guard evidence (${ids})`
  }
  return null
}

const TOP_LEVEL = ['call', 'criteria', 'crux', 'change', 'against', 'gaps', 'instrument', 'ask', 'provenance'] as const
const INLINE_PLACEHOLDER = [
  /\b(?:TBD|TODO)\b/i,
  /^Cited\s+[A-Z]+-\d+\.?$/i,
  // checkBrief.isPlaceholderLine rejects rendered `- pending: ...` option
  // lines; the writer must refuse the same value before rendering (BUG-884).
  /^\(?pending\s*:/i,
]
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/

export function briefPath(runDir: string): string {
  return path.join(runDir, 'assessment/DECISION.json')
}

export function assessmentPath(runDir: string): string {
  return path.join(runDir, 'assessment/ASSESSMENT.md')
}

export function finalPath(runDir: string): string {
  return path.join(runDir, 'deliverables/FINAL.md')
}

function withoutBriefDigest(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutBriefDigest)
  if (isRecord(value)) {
    const out: Record<string, unknown> = {}
    for (const [key, nested] of Object.entries(value)) {
      if (key !== 'brief_digest') out[key] = withoutBriefDigest(nested)
    }
    return out
  }
  return value
}

/** Latest H2 row, or none; the digest binds the render to the recorded call. */
export function dispositionSignature(runDir: string): string {
  const row = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed'])
  if (!row) return 'none'
  return [row.type, row.option, row.candidate, row.note].join('|')
}

/** The digest over the authored brief plus the decision row it rendered. */
export function briefDigest(runDir: string, brief: unknown): string {
  return sha256(`${stableStringify(withoutBriefDigest(brief))}\n${dispositionSignature(runDir)}`)
}

/** Bound JSON nesting so recursive brief validation never overflows the stack. */
function exceedsJsonDepth(value: unknown, max = 64): boolean {
  const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }]
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current) break
    if (current.depth > max) return true
    if (Array.isArray(current.value)) {
      for (const item of current.value) stack.push({ value: item, depth: current.depth + 1 })
    } else if (isRecord(current.value)) {
      for (const item of Object.values(current.value)) stack.push({ value: item, depth: current.depth + 1 })
    }
  }
  return false
}

export function readBrief(runDir: string): {
  readonly brief: DecisionBrief | null
  readonly raw: ParsedBriefRecord | null
  readonly text: string | null
} {
  const file = briefPath(runDir)
  const files = caseFiles(runDir)
  if (!files.exists(file)) return { brief: null, raw: null, text: null }
  const rawText = files.read(file)
  const brief: unknown = JSON.parse(rawText)
  // A parsed non-object (null, array, scalar) is not a brief; it is an invalid
  // shape, not an absent file. The caller's unreadable branch names it.
  // Bound the depth before any recursive validation: a deeply nested object is
  // a coded refusal, never a RangeError from the scalar walk.
  if (exceedsJsonDepth(brief)) {
    throw Object.assign(new Error('assessment/DECISION.json nesting depth exceeds 64'), { code: 'EINVAL', syscall: 'read' })
  }
  const parsed = parseValidatedBrief(brief)
  if (parsed === null) throw new Error('assessment/DECISION.json must contain a JSON object')
  return { brief: parsed.value, raw: parsed.raw, text: rawText }
}

/** Extract trimmed string value or `''` for non-string inputs. */
export function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Return `value` when it is an array, or `[]`. */
export function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function placeholder(value: unknown, key = ''): boolean {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return false
  if (isPlaceholderText(trimmed) || INLINE_PLACEHOLDER.some(pattern => pattern.test(trimmed))) return true
  // A cell that just repeats its column name is a placeholder, not a value.
  return key !== '' && trimmed.toLowerCase() === key.toLowerCase()
}

type FailFn = (field: string, message: string) => void

function validateCall(call: Record<string, unknown>, runType: string, fail: FailFn): void {
  if (typeof call.recommendation !== 'string' || !(RECOMMENDATIONS as readonly string[]).includes(call.recommendation)) {
    fail('call.recommendation', `must be ${RECOMMENDATIONS.join('|')}`)
  }
  if (typeof call.confidence !== 'string' || !(CONFIDENCES as readonly string[]).includes(call.confidence)) {
    fail('call.confidence', `must be ${CONFIDENCES.join('|')}`)
  }
  if (!text(call.confidence_reason)) fail('call.confidence_reason', 'is required')
  if (!text(call.owner)) fail('call.owner', 'is required')
  if (call.clock !== undefined && typeof call.clock !== 'string') fail('call.clock', 'must be a string')
  if (call.reversibility !== undefined && (typeof call.reversibility !== 'string' || !['one_way', 'two_way', 'not_declared'].includes(call.reversibility))) {
    fail('call.reversibility', 'must be one_way|two_way|not_declared')
  }
  if (runType !== 'quick_review') {
    if (!text(call.clock) || call.clock === 'not_declared') fail('call.clock', 'a stress_test/decision_review needs a clock')
    if (typeof call.reversibility !== 'string' || !['one_way', 'two_way'].includes(call.reversibility)) {
      fail('call.reversibility', 'a stress_test/decision_review needs one_way|two_way')
    }
  }
  if (runType === 'decision_review' && !text(call.review_date)) fail('call.review_date', 'a decision_review needs a review date')
  if (call.recommendation === 'no_go' && !text(call.trigger)) fail('call.trigger', 'a no_go needs a reopen trigger')
}

function validateCriteria(criteria: Record<string, unknown>, runType: string, fail: FailFn): void {
  if (!text(criteria.opposite_branch)) fail('criteria.opposite_branch', 'is required')
  if (!Array.isArray(criteria.used)) fail('criteria.used', 'must be an array')
  else if (criteria.used.length === 0 && runType !== 'quick_review' && !text(criteria.risk_posture)) {
    fail('criteria.used', 'a stress_test/decision_review needs a declared criterion or risk posture')
  }
}

function validateCrux(crux: readonly unknown[], runType: string, fail: FailFn, requireRegisteredFormula: boolean): void {
  if (crux.length === 0) fail('crux', 'needs at least one item')
  const claims = new Set<string>()
  const ids = new Set<string>()
  for (const [index, item] of crux.entries()) {
    const where = `crux[${index}]`
    if (!isRecord(item)) { fail(where, 'must be an object'); continue }
    for (const key of ['id', 'claim', 'why', 'status']) if (!text(item[key])) fail(`${where}.${key}`, 'is required')
    const id = text(item.id)
    if (id && ids.has(id)) fail(`${where}.id`, `repeats ${id}`)
    if (id) ids.add(id)
    if (typeof item.status !== 'string' || !(CRUX_STATUSES as readonly string[]).includes(item.status)) {
      fail(`${where}.status`, `must be ${CRUX_STATUSES.join('|')}`)
    }
    const claim = text(item.claim)
    if (claims.has(claim)) fail(`${where}.claim`, 'repeats another row')
    claims.add(claim)
    const rawFormulaRef = item.formula_ref
    let hasValidFormula = false
    if (rawFormulaRef !== undefined && rawFormulaRef !== null) {
      if (typeof rawFormulaRef !== 'string') {
        fail(`${where}.formula_ref`, 'must be a registered closed formula ID')
      } else {
        const trimmedRef = rawFormulaRef.trim()
        if (trimmedRef !== '') {
          if (requireRegisteredFormula && !isRegisteredFormulaId(trimmedRef)) {
            fail(`${where}.formula_ref`, 'must be a registered closed formula ID')
          } else {
            hasValidFormula = true
          }
        }
      }
    }
    const rawRefs = item.refs
    if (rawRefs !== undefined && rawRefs !== null && !Array.isArray(rawRefs)) {
      fail(`${where}.refs`, 'must be an array')
    }
    const validRefs = Array.isArray(rawRefs)
      ? rawRefs.filter(r => typeof r === 'string' && r.trim() !== '')
      : []
    if (Array.isArray(rawRefs) && rawRefs.some(r => typeof r !== 'string' || r.trim() === '')) {
      fail(`${where}.refs`, 'every ref must be a non-empty string')
    }
    if (item.status === 'verified' && validRefs.length === 0 && !hasValidFormula) {
      fail(`${where}.refs`, 'a verified crux needs refs or a formula_ref')
    }
    if (item.status === 'not_verified' && !text(item.owner) && !text(item.route)) {
      fail(`${where}.owner`, 'a not_verified crux needs an owner or a route')
    }
    if (
      runType === 'decision_review'
      && array(item.refs).length === 0
      && !(item.status === 'verified' && hasValidFormula)
      && !(text(item.owner) && text(item.route))
    ) {
      fail(`${where}.refs`, 'a decision_review crux needs refs, a verified formula_ref, or owner+route')
    }
  }
  if (runType === 'stress_test' && !crux.some(item => isRecord(item) && text(item.falsifier))) {
    fail('crux.falsifier', 'a stress_test needs at least one falsifier')
  }
}

function hasFiniteOrText(value: unknown): boolean {
  return (typeof value === 'number' && Number.isFinite(value)) || Boolean(text(value))
}

function validateChange(change: readonly unknown[], runType: string, fail: FailFn, requireRegisteredFormula: boolean): void {
  if (change.length === 0) fail('change', 'needs at least one row')
  const variables = new Set<string>()
  for (const [index, item] of change.entries()) {
    const where = `change[${index}]`
    if (!isRecord(item)) { fail(where, 'must be an object'); continue }
    for (const key of ['variable', 'unit', 'period']) if (!text(item[key])) fail(`${where}.${key}`, 'is required')
    if (!hasFiniteOrText(item.effect)) fail(`${where}.effect`, 'is required')
    if (typeof item.effect_kind !== 'string' || !(EFFECT_KINDS as readonly string[]).includes(item.effect_kind)) {
      fail(`${where}.effect_kind`, `must be ${EFFECT_KINDS.join('|')}`)
    }
    const variable = text(item.variable)
    if (variables.has(variable)) fail(`${where}.variable`, 'repeats another row')
    variables.add(variable)
    if (item.not_computed === true && !text(item.reason)) fail(`${where}.reason`, 'a not_computed row needs a reason')
    if (runType !== 'quick_review' && !hasFiniteOrText(item.threshold) && !text(item.verification_step)) {
      fail(`${where}.threshold`, 'a stress_test/decision_review row needs a threshold or a verification step')
    }
    for (const optKey of ['metric_id', 'scenario_id', 'strategy_id', 'formula_ref'] as const) {
      const val = item[optKey]
      if (val !== undefined && val !== null && typeof val !== 'string') {
        fail(`${where}.${optKey}`, 'must be a string')
      }
    }
    if (
      requireRegisteredFormula
      && typeof item.formula_ref === 'string'
      && item.formula_ref.trim() !== ''
      && !isRegisteredFormulaId(item.formula_ref.trim())
    ) {
      fail(`${where}.formula_ref`, 'must be a registered closed formula ID')
    }
  }
}

function validateAgainst(against: Record<string, unknown>, runType: string, fail: FailFn): void {
  const dissent = array(against.dissent)
  const redTeam = array(against.red_team)
  // Every downstream renderer reads item.claim/item.lens and item.failure_mode
  // directly, so a non-object row is a validator defect, not a renderer one.
  for (const [index, item] of dissent.entries()) {
    const where = `against.dissent[${index}]`
    if (!isRecord(item)) { fail(where, 'must be an object'); continue }
    if (!text(item.lens)) fail(`${where}.lens`, 'is required')
    if (!text(item.claim) && !text(item.dissent)) fail(`${where}.claim`, 'is required')
  }
  for (const [index, item] of redTeam.entries()) {
    const where = `against.red_team[${index}]`
    if (!isRecord(item)) { fail(where, 'must be an object'); continue }
    if (!text(item.failure_mode) && !text(item.criterion)) fail(`${where}.failure_mode`, 'is required')
    if (!text(item.kill_criterion) && !text(item.criterion)) fail(`${where}.kill_criterion`, 'is required')
  }
  if (runType === 'stress_test' && dissent.length === 0 && redTeam.length === 0) {
    fail('against', 'a stress_test needs one dissent or red-team kill criterion')
  }
  if (runType === 'decision_review' && (dissent.length === 0 || redTeam.length === 0)) {
    fail('against', 'a decision_review needs per-lens dissent and red-team kill criteria')
  }
}

function validateGaps(gaps: readonly unknown[], fail: FailFn): void {
  for (const [index, item] of gaps.entries()) {
    const where = `gaps[${index}]`
    if (!isRecord(item)) { fail(where, 'must be an object'); continue }
    for (const key of ['gap', 'impact', 'owner', 'route', 'due']) if (!text(item[key])) fail(`${where}.${key}`, 'is required')
    if (typeof item.critical !== 'boolean') fail(`${where}.critical`, 'must be a boolean')
    if (typeof item.route_kind !== 'string' || !(ROUTE_KINDS as readonly string[]).includes(item.route_kind)) {
      fail(`${where}.route_kind`, `must be ${ROUTE_KINDS.join('|')}`)
    }
    if (item.route_kind === 'evidence' && /^candidate[:_]/i.test(text(item.route))) {
      fail(`${where}.route`, 'an evidence route cannot be the candidate decision')
    }
    if (item.basis_ref !== undefined && item.basis_ref !== null) {
      if (typeof item.basis_ref !== 'string') fail(`${where}.basis_ref`, 'must be a B-* id string')
      else if (item.basis_ref.trim() !== '' && !/^B-\d+$/.test(item.basis_ref.trim())) {
        fail(`${where}.basis_ref`, 'must match B-*')
      }
    }
  }
}

function validateInstrument(instrument: Record<string, unknown> | null, fail: FailFn): void {
  if (!instrument) { fail('instrument', 'must be an object'); return }
  if (!text(instrument.inputs)) fail('instrument.inputs', 'is required')
  if (!text(instrument.analysis)) fail('instrument.analysis', 'is required')
  if (!text(instrument.not_done)) fail('instrument.not_done', 'is required')
  const panel = isRecord(instrument.panel) ? instrument.panel : null
  if (!panel) fail('instrument.panel', 'must be an object')
  else {
    if (!text(panel.nature)) fail('instrument.panel.nature', 'is required')
    if (typeof panel.confidence !== 'number' || !Number.isFinite(panel.confidence)) {
      fail('instrument.panel.confidence', 'must be a number')
    }
    if (!text(panel.scale)) fail('instrument.panel.scale', 'is required')
  }
  const validation = isRecord(instrument.validation) ? instrument.validation : null
  if (!validation) fail('instrument.validation', 'must be an object')
  else {
    if (!text(validation.assessment)) fail('instrument.validation.assessment', 'is required')
    if (!text(validation.candidate)) fail('instrument.validation.candidate', 'is required')
    if (validation.conditions !== undefined && validation.conditions !== null && !Array.isArray(validation.conditions)) {
      fail('instrument.validation.conditions', `must be an array; found ${typeof validation.conditions}`)
    }
    for (const [index, rawCond] of array(validation.conditions).entries()) {
      const where = `instrument.validation.conditions[${index}]`
      const condition = isRecord(rawCond) ? rawCond : {}
      for (const key of ['id', 'severity', 'status', 'text']) if (!text(condition[key])) fail(`${where}.${key}`, 'is required')
      if (typeof condition.severity !== 'string' || !(SEVERITIES as readonly string[]).includes(condition.severity)) {
        fail(`${where}.severity`, `must be ${SEVERITIES.join('|')}`)
      }
    }
  }
}

function validateAsk(ask: Record<string, unknown>, fail: FailFn): void {
  if (!text(ask.question)) fail('ask.question', 'is required')
  const options = array(ask.options)
  if (options.length < 2) fail('ask.options', 'needs at least two options')
  for (const [index, rawOption] of options.entries()) {
    const where = `ask.options[${index}]`
    const option = isRecord(rawOption) ? rawOption : {}
    for (const key of ['label', 'consequence', 'protocol_option']) if (!text(option[key])) fail(`${where}.${key}`, 'is required')
  }
  // An empty recommendation is a state the Brief renders (ask.noRecommendation),
  // not a missing field: absent, null, and whitespace-only are one state.
  const recommended = ask.recommended
  const noRecommendation = recommended === undefined
    || recommended === null
    || (typeof recommended === 'string' && recommended.trim() === '')
  if (!noRecommendation) {
    const labels = options.map(option => text(isRecord(option) ? option.label : undefined)).filter(Boolean)
    const validLabel = typeof recommended === 'string' && labels.includes(text(recommended))
    const validIndex = typeof recommended === 'number'
      && Number.isInteger(recommended)
      && recommended >= 0
      && recommended < options.length
    if (!validLabel && !validIndex) {
      fail('ask.recommended', 'must name an option label or index')
    }
  }
}

/** Validate brief provenance metadata and, when state is supplied, its freshness. */
function validateProvenance(
  provenance: Record<string, unknown>,
  state: Pick<RunState, 'iteration' | 'basis_digest'> | null,
  fail: FailFn,
): void {
  if (!ISO_INSTANT.test(text(provenance.as_of))) fail('provenance.as_of', 'must be an ISO instant')
  if (!Array.isArray(provenance.decisions_recorded)) fail('provenance.decisions_recorded', 'must be an array')
  if (typeof provenance.source_iteration !== 'number' || !Number.isInteger(provenance.source_iteration)) {
    fail('provenance.source_iteration', 'must be an integer')
  } else if (state && Number.isInteger(state.iteration) && provenance.source_iteration !== state.iteration) {
    fail('provenance.source_iteration', `${provenance.source_iteration} does not match state ${state.iteration}`)
  }
  if (provenance.source_basis_digest !== null && !/^[a-f0-9]{64}$/.test(text(provenance.source_basis_digest))) {
    fail('provenance.source_basis_digest', 'must be null or 64 hex')
  } else if (state && typeof state.basis_digest === 'string' && provenance.source_basis_digest !== state.basis_digest) {
    // A frozen basis binds the brief: `null` is "no claim", not a match, so it
    // cannot launder a stale brief past the freshness gate (BUG-739). Before
    // the freeze `state.basis_digest` is null, and null === null passes.
    fail(
      'provenance.source_basis_digest',
      `${provenance.source_basis_digest === null ? 'null' : text(provenance.source_basis_digest)} does not match state ${state.basis_digest}`,
    )
  }
}

function validatePlaceholders(brief: Record<string, unknown>, fail: FailFn): void {
  // Placeholders anywhere a string is a value, and a cell equal to its key.
  // Structured condition status enums ('pending') are not free-text placeholders.
  const walk = (value: unknown, key: string, fieldPath: string): void => {
    if (typeof value === 'string') {
      const isConditionStatus = fieldPath === 'instrument.validation.conditions[].status'
        && value.trim().toLowerCase() !== 'status'
      if (!isConditionStatus && placeholder(value, key)) fail(key || 'value', `placeholder value "${value}"`)
      return
    }
    if (Array.isArray(value)) { value.forEach((item) => { walk(item, key, `${fieldPath}[]`) }); return }
    if (isRecord(value)) {
      for (const [nestedKey, nested] of Object.entries(value)) {
        walk(nested, nestedKey, fieldPath ? `${fieldPath}.${nestedKey}` : nestedKey)
      }
    }
  }
  walk(brief, '', '')
}

/** A brief scalar is one line without HTML comment delimiters that would break regions. */
function checkScalarLines(value: unknown, where: string, fail: FailFn): void {
  if (typeof value === 'string') {
    const field = where.replace(/^\./, '') || 'brief'
    if (/[\r\n]/.test(value)) fail(field, 'must be a single line')
    if (/<!--|-->/.test(value)) fail(field, 'must not contain HTML comment delimiters <!-- or -->')
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => { checkScalarLines(item, `${where}[${index}]`, fail) })
    return
  }
  if (isRecord(value)) {
    for (const [key, item] of Object.entries(value)) checkScalarLines(item, where ? `${where}.${key}` : key, fail)
  }
}

/** Run the one validation pass over a parsed brief shape; no prose grading. */
function validateBriefShape(brief: Record<string, unknown>, options: ValidateBriefOptions = {}): BriefValidationResult {
  const { runType = 'quick_review', state = null } = options
  const effectiveVersion = options.schemaVersion
    ?? (typeof state?.run_schema_version === 'number' && Number.isInteger(state.run_schema_version)
      ? state.run_schema_version
      : RUN_SCHEMA_VERSION)
  const requireRegisteredFormula = effectiveVersion >= 12
  const errors: string[] = []
  const missing: string[] = []
  const fail: FailFn = (field, message) => {
    errors.push(`${field}: ${message}`)
    missing.push(field)
  }

  if (!isRecord(brief)) return { errors: ['brief: must be a JSON object'], missing: ['brief'] }
  if (brief.schema !== BRIEF_SCHEMA) fail('schema', `must be ${BRIEF_SCHEMA}`)
  for (const key of TOP_LEVEL) {
    if (!(key in brief)) fail(key, 'is required')
    else if (brief[key] === null || brief[key] === '') fail(key, 'is empty')
  }

  checkScalarLines(brief, '', fail)
  validateCall(isRecord(brief.call) ? brief.call : {}, runType, fail)
  validateCriteria(isRecord(brief.criteria) ? brief.criteria : {}, runType, fail)
  validateCrux(array(brief.crux), runType, fail, requireRegisteredFormula)
  validateChange(array(brief.change), runType, fail, requireRegisteredFormula)
  validateAgainst(isRecord(brief.against) ? brief.against : {}, runType, fail)
  validateGaps(array(brief.gaps), fail)
  validateInstrument(isRecord(brief.instrument) ? brief.instrument : null, fail)
  validateAsk(isRecord(brief.ask) ? brief.ask : {}, fail)
  validateProvenance(isRecord(brief.provenance) ? brief.provenance : {}, state, fail)
  validatePlaceholders(brief, fail)
  return { errors, missing }
}

/** A brief parsed through the one validated-brief path. */
export interface ValidatedBrief {
  /** The authored object exactly as parsed; digest and round-trip source. */
  readonly raw: ParsedBriefRecord
  /** Strongly typed in-memory view: legacy aliases folded, nothing written back. */
  readonly value: ProjectionBrief
  readonly errors: string[]
  readonly missing: string[]
  readonly ok: boolean
}

function recordOfBrief(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null
}

function recordsOfBrief(value: unknown): Record<string, unknown>[] | undefined {
  return Array.isArray(value) ? value.filter(isRecord) : undefined
}

function stringOfBrief(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function nullableStringOfBrief(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function stringListOfBrief(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined
}

function numberOrStringOfBrief(value: unknown): string | number | undefined {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

function boolOrStringOfBrief(value: unknown): boolean | string | undefined {
  return typeof value === 'boolean' || typeof value === 'string' ? value : undefined
}

/**
 * The one read-only alias normalization: legacy `dissent`/`criterion` spellings
 * and integer `ask.recommended` become canonical typed fields in a fresh view.
 * The authored object is never mutated and no caller writes this view to disk.
 */
function normalizedBriefView(raw: Record<string, unknown>): ProjectionBrief {
  const call = recordOfBrief(raw.call)
  const criteria = recordOfBrief(raw.criteria)
  const against = recordOfBrief(raw.against)
  const instrument = recordOfBrief(raw.instrument)
  const panel = recordOfBrief(instrument?.panel)
  const validation = recordOfBrief(instrument?.validation)
  const ask = recordOfBrief(raw.ask)
  const provenance = recordOfBrief(raw.provenance)
  const askOptions = recordsOfBrief(ask?.options)?.map(option => ({
    ...option,
    label: stringOfBrief(option.label),
    labelKey: stringOfBrief(option.labelKey),
    protocol_option: stringOfBrief(option.protocol_option),
    consequence: stringOfBrief(option.consequence),
    consequenceKey: stringOfBrief(option.consequenceKey),
  }))
  const rawRecommended = ask?.recommended
  let recommended: string | null = null
  if (typeof rawRecommended === 'string') recommended = rawRecommended
  else if (typeof rawRecommended === 'number' && Number.isInteger(rawRecommended)) {
    recommended = askOptions?.[rawRecommended]?.label ?? null
  }
  const hitl = recordOfBrief(ask?.hitl)
  const recorded = recordOfBrief(ask?.recorded)
  return {
    ...raw,
    schema: stringOfBrief(raw.schema),
    brief_digest: raw.brief_digest === undefined ? undefined : nullableStringOfBrief(raw.brief_digest),
    call: call
      ? {
        ...call,
        recommendation: stringOfBrief(call.recommendation),
        confidence: stringOfBrief(call.confidence),
        confidence_reason: stringOfBrief(call.confidence_reason),
        owner: stringOfBrief(call.owner),
        clock: stringOfBrief(call.clock),
        reversibility: stringOfBrief(call.reversibility),
        review_date: stringOfBrief(call.review_date),
        trigger: stringOfBrief(call.trigger),
      }
      : undefined,
    criteria: criteria
      ? {
        ...criteria,
        opposite_branch: stringOfBrief(criteria.opposite_branch),
        used: stringListOfBrief(criteria.used),
        risk_posture: stringOfBrief(criteria.risk_posture),
      }
      : undefined,
    crux: recordsOfBrief(raw.crux)?.map(item => ({
      ...item,
      id: stringOfBrief(item.id),
      claim: stringOfBrief(item.claim),
      why: stringOfBrief(item.why),
      falsifier: stringOfBrief(item.falsifier),
      status: stringOfBrief(item.status),
      refs: stringListOfBrief(item.refs),
      formula_ref: stringOfBrief(item.formula_ref),
      owner: stringOfBrief(item.owner),
      route: stringOfBrief(item.route),
    })),
    against: against
      ? {
        ...against,
        dissent: recordsOfBrief(against.dissent)?.map(item => ({
          ...item,
          lens: stringOfBrief(item.lens),
          claim: stringOfBrief(item.claim) ?? stringOfBrief(item.dissent),
          dissent: stringOfBrief(item.dissent),
          what_would_resolve: stringOfBrief(item.what_would_resolve ?? item.resolved_by),
          resolved_by: stringOfBrief(item.resolved_by),
        })),
        red_team: recordsOfBrief(against.red_team)?.map(item => ({
          ...item,
          failure_mode: stringOfBrief(item.failure_mode) ?? stringOfBrief(item.criterion),
          kill_criterion: stringOfBrief(item.kill_criterion) ?? stringOfBrief(item.criterion),
          criterion: stringOfBrief(item.criterion),
        })),
      }
      : undefined,
    gaps: recordsOfBrief(raw.gaps)?.map(item => ({
      ...item,
      gap: stringOfBrief(item.gap),
      impact: stringOfBrief(item.impact),
      why: stringOfBrief(item.why),
      route: stringOfBrief(item.route),
      route_kind: stringOfBrief(item.route_kind),
      owner: stringOfBrief(item.owner),
      due: stringOfBrief(item.due),
      critical: typeof item.critical === 'boolean' ? item.critical : undefined,
      basis_ref: stringOfBrief(item.basis_ref),
    })),
    change: recordsOfBrief(raw.change)?.map(item => ({
      ...item,
      variable: stringOfBrief(item.variable),
      metric_id: stringOfBrief(item.metric_id),
      scenario_id: stringOfBrief(item.scenario_id),
      strategy_id: stringOfBrief(item.strategy_id),
      formula_ref: stringOfBrief(item.formula_ref),
      current: numberOrStringOfBrief(item.current),
      threshold: numberOrStringOfBrief(item.threshold),
      effect: numberOrStringOfBrief(item.effect),
      effect_kind: stringOfBrief(item.effect_kind),
      unit: stringOfBrief(item.unit),
      period: stringOfBrief(item.period),
      source: stringOfBrief(item.source),
      baseline: numberOrStringOfBrief(item.baseline),
      refs: stringListOfBrief(item.refs),
      verification_step: stringOfBrief(item.verification_step),
      not_computed: boolOrStringOfBrief(item.not_computed),
      reason: stringOfBrief(item.reason),
    })),
    instrument: instrument
      ? {
        ...instrument,
        inputs: stringOfBrief(instrument.inputs),
        analysis: stringOfBrief(instrument.analysis),
        not_done: stringOfBrief(instrument.not_done),
        panel: panel
          ? {
            ...panel,
            nature: stringOfBrief(panel.nature),
            confidence: typeof panel.confidence === 'number' ? panel.confidence : undefined,
            scale: stringOfBrief(panel.scale),
          }
          : undefined,
        validation: validation
          ? {
            ...validation,
            assessment: stringOfBrief(validation.assessment),
            candidate: stringOfBrief(validation.candidate),
            conditions: recordsOfBrief(validation.conditions)?.map(condition => ({
              ...condition,
              id: stringOfBrief(condition.id),
              severity: stringOfBrief(condition.severity),
              status: stringOfBrief(condition.status),
              text: stringOfBrief(condition.text),
            })),
          }
          : undefined,
      }
      : undefined,
    ask: ask
      ? {
        ...ask,
        question: nullableStringOfBrief(ask.question),
        options: askOptions,
        recommended,
        hitl: hitl
          ? {
            ...hitl,
            type: stringOfBrief(hitl.type),
            phase: stringOfBrief(hitl.phase),
            options: stringOfBrief(hitl.options),
            reason: stringOfBrief(hitl.reason),
            question: stringOfBrief(hitl.question),
          }
          : undefined,
        recorded: recorded
          ? {
            ...recorded,
            option: stringOfBrief(recorded.option),
            owner: stringOfBrief(recorded.owner),
            note: stringOfBrief(recorded.note),
          }
          : undefined,
      }
      : undefined,
    provenance: provenance
      ? {
        ...provenance,
        as_of: stringOfBrief(provenance.as_of),
        decisions_recorded: stringListOfBrief(provenance.decisions_recorded),
        source_iteration: typeof provenance.source_iteration === 'number' ? provenance.source_iteration : undefined,
        source_basis_digest: nullableStringOfBrief(provenance.source_basis_digest),
        brief_digest: nullableStringOfBrief(provenance.brief_digest),
      }
      : undefined,
  }
}

/**
 * The one validated-brief parser. It returns the raw authored object (digest
 * source) plus the normalized typed view and the existing field errors; callers
 * never read an untyped leaf.
 */
export function parseValidatedBrief(raw: unknown, options: ValidateBriefOptions = {}): ValidatedBrief | null {
  if (!isRecord(raw)) return null
  const shape = validateBriefShape(raw, options)
  return {
    raw,
    value: normalizedBriefView(raw),
    errors: shape.errors,
    missing: shape.missing,
    ok: shape.errors.length === 0,
  }
}

/** Validate one brief and return `{errors, missing}`; no prose grading. */
export function validateBrief(brief: unknown, options: ValidateBriefOptions = {}): BriefValidationResult {
  const parsed = parseValidatedBrief(brief, options)
  if (parsed === null) return { errors: ['brief: must be a JSON object'], missing: ['brief'] }
  return { errors: parsed.errors, missing: parsed.missing }
}
