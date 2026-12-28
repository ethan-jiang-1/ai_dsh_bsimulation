import path from 'node:path'
import { planDigest } from '../digest.ts'
import { comparisonSet, iterationNumber } from '../decisions.ts'
import { caseFiles, type CaseFilesHandle } from '../read.ts'
import { type DocumentTable } from '../document.ts'
import { childSessionsForRun, type ChildSessionRecord } from '../trace-read.ts'
import { isSessionId } from '../session-log.ts'
import { headerValue, sectionBody, sectionTable } from '../md.ts'
import { effectiveStateSchemaVersion, readState, type RunState } from '../state-core.ts'
import {
  VALIDATE_PAYLOAD_HINT,
  VALIDATE_REDIRECT_RE,
  auditSessionMutatingCalls,
  isValidateTarget,
  matchedWriteTargets,
  type MutatingTargetCall,
} from '../tamper-audit.ts'
import { asText, errorMessageOf } from '../value.ts'
import type { GateCheckResult, ValidatorProvenance } from './read-state.ts'
import { withGateData } from './gate-data.ts'

const LANE_FILES = ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md'] as const

/** The one candidate-lane path the run manual must document. */
export const CANDIDATE_PEV_PATH = 'candidates/C*/pev/c/iter-<n>'

const PEV_FLUFF_RE = new RegExp(
  '^(?:ok|pass(?:ed)?|good|lgtm|done|verified(?:\\s+ok)?|looks\\s+good|all\\s+passed|n\\/a|tbd'
  + '|已检查通过|检查通过|验证通过|通过|无问题|没问题|已核验|正常)[.。!！]*$',
  'i',
)
const PEV_ANCHOR_RE = new RegExp([
  '\\b(?:B|M|SRC|DEC|D|FC|SM|DP|CRUX)-\\d+\\b|\\bC\\d+\\b',
  '|[a-z0-9_./-]+\\.(?:md|json|csv|tsv|xlsx|pdf|pptx|docx)\\b',
  '|\\bbsim\\b|check\\s+--gate|formula_ref|gate\\s+[a-z]+',
  '|\\d+(?:\\.\\d+)?\\s*(?:%|元|万|亿|月|年|天|倍|次)',
  '|\\d+(?:\\.\\d+)?\\s*(?:x|k|m|b|usd|cny|rmb|months?|days?|years?|rows?|items?|hooks?)\\b',
  '|[=≈<>±]\\s*-?\\d+(?:\\.\\d+)?',
].join(''), 'i')

interface LeadPevEvidenceCache {
  loaded: boolean
  logPresent: boolean
  children: ChildSessionRecord[]
  mutatingCalls: MutatingTargetCall[]
  logError: string | null
  logErrorReported: boolean
  validatorFailed: boolean
  tamperFailed: boolean
}

type PevLane =
  | { readonly rel: string; readonly dir: string; readonly kind: 'assessment' }
  | { readonly rel: string; readonly dir: string; readonly kind: 'candidate'; readonly candidate: string }

function checkLaneHeaders(
  files: CaseFilesHandle,
  errors: string[],
  rel: string,
  name: string,
  iterDir: string,
  expected: Readonly<Record<string, string>>,
): void {
  for (const file of ['PLAN.md', 'VALIDATE.md']) {
    const target = path.join(iterDir, file)
    if (!files.exists(target)) continue
    const text = files.read(target)
    for (const [key, value] of Object.entries(expected)) {
      const actual = headerValue(text, key)
      if (actual !== value) errors.push(`${rel}/${name}/${file} ${key} ${actual ?? 'missing'} does not match ${value}`)
    }
  }
}

const HOOK_ID = /^H-\d+$/
const DISPOSITIONS = new Set(['accept', 'reject', 'defer'])

/** First table under any of the given headings, case-insensitive. */
function tableUnder(text: string, names: readonly string[]): DocumentTable | null {
  for (const name of names) {
    const table = sectionTable(text, name)
    if (table) return table
  }
  return null
}

/** First matching column index, or -1. Table headers are lower-case. */
function column(table: DocumentTable, names: readonly string[]): number {
  for (const name of names) {
    const index = table.headers.indexOf(name)
    if (index >= 0) return index
  }
  return -1
}

function dataRows(table: DocumentTable): string[][] {
  return table.data.filter(cells => cells.some(cell => cell.trim() !== ''))
}

function nonEmpty(cell: unknown): boolean {
  return asText(cell).trim() !== ''
}

/**
 * Check the evidence a PEV pass claims: hook coverage, per-hook evidence,
 * verdict consistency, finding dispositions, validator identity, and the
 * attempt cap. Fail stays a gate failure; the caller owns the block escalation.
 */
function checkPlanHooks(plan: string, rel: string, errors: string[]): Set<string> {
  const hooks = tableUnder(plan, ['Hooks'])
  const hookIds = new Set<string>()
  if (!hooks) {
    errors.push(`${rel}: PLAN.md has no ## Hooks table`)
    return hookIds
  }
  const idCol = column(hooks, ['hook_id'])
  const checkCol = column(hooks, ['check', 'what it checks'])
  const evidenceCol = column(hooks, ['required evidence', 'evidence'])
  const passCol = column(hooks, ['pass condition', 'pass/fail criterion'])
  if (idCol < 0) errors.push(`${rel}: PLAN.md Hooks is missing hook_id`)
  if (checkCol < 0 || evidenceCol < 0 || passCol < 0) {
    errors.push(`${rel}: PLAN.md Hooks must name a check, required evidence, and a pass condition`)
  }
  const rows = dataRows(hooks)
  if (rows.length === 0) errors.push(`${rel}: PLAN.md Hooks has no row`)
  for (const cells of rows) {
    const id = (idCol >= 0 ? (cells[idCol] ?? '') : '').trim()
    if (!HOOK_ID.test(id)) errors.push(`${rel}: PLAN.md hook id ${id || 'missing'} is not H-<n>`)
    else if (hookIds.has(id)) errors.push(`${rel}: PLAN.md hook ${id} is duplicated`)
    else hookIds.add(id)
    const fields: readonly [string, number][] = [['check', checkCol], ['required evidence', evidenceCol], ['pass condition', passCol]]
    for (const [label, index] of fields) {
      if (index >= 0 && !nonEmpty(cells[index])) errors.push(`${rel}: PLAN.md ${id || 'hook'} has empty ${label}`)
    }
  }
  return hookIds
}

function readVerdict(text: string): string | null {
  const raw = headerValue(text, 'validation_verdict')
  return raw ? (raw.split(/\s+/)[0] ?? '').toLowerCase() : null
}

function cellText(cells: readonly string[], col: number): string {
  return col >= 0 ? (cells[col] ?? '').trim() : ''
}

function checkValidateEvidence(
  validate: string,
  hookIds: ReadonlySet<string>,
  rel: string,
  errors: string[],
  v14: boolean,
): { verdict: string | null; findingIds: Set<string> } {
  const verdict = readVerdict(validate)
  if (verdict && !['pass', 'fail', 'human_review_required'].includes(verdict)) {
    errors.push(`${rel}: VALIDATE.md validation_verdict ${verdict} is not pass|fail|human_review_required`)
  }

  const results = tableUnder(validate, ['Hook results', 'Hook Results'])
  if (!results) errors.push(`${rel}: VALIDATE.md has no ## Hook results table`)
  const resultIds = new Set<string>()
  let failingHook = false
  if (results) {
    const idCol = column(results, ['hook_id'])
    const resultCol = column(results, ['result'])
    const evidenceCol = column(results, ['evidence'])
    if (idCol < 0 || resultCol < 0 || evidenceCol < 0) {
      errors.push(`${rel}: VALIDATE.md Hook results must name hook_id, result, and evidence`)
    }
    for (const cells of dataRows(results)) {
      const id = cellText(cells, idCol)
      if (!hookIds.has(id)) errors.push(`${rel}: VALIDATE.md result ${id || 'missing'} does not match a PLAN hook`)
      if (resultIds.has(id)) errors.push(`${rel}: VALIDATE.md result ${id} is duplicated`)
      resultIds.add(id)
      const result = cellText(cells, resultCol).toLowerCase()
      if (result !== 'pass' && result !== 'fail') errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} result ${result || 'missing'} is not pass|fail`)
      if (result === 'fail') failingHook = true
      const evidence = cellText(cells, evidenceCol)
      if (!evidence) {
        errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} has no evidence`)
      } else if (v14) {
        if (evidence.replace(/\s+/g, '').length < 8) {
          errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} evidence is too short (min 8 non-space chars on v14+)`)
        } else if (PEV_FLUFF_RE.test(evidence.trim())) {
          errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} evidence "${evidence}" is generic fluff; cite a verifiable anchor`)
        } else if (!PEV_ANCHOR_RE.test(evidence)) {
          errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} evidence "${evidence}" lacks a verifiable anchor (ID, file, gate, or value)`)
        }
      }
    }
    for (const id of hookIds) {
      if (!resultIds.has(id)) errors.push(`${rel}: VALIDATE.md is missing a result for ${id}`)
    }
  }

  const findings = tableUnder(validate, ['Findings'])
  if (!findings) errors.push(`${rel}: VALIDATE.md has no ## Findings table`)
  const findingIds = new Set<string>()
  let critical = false
  if (findings) {
    const idCol = column(findings, ['finding_id'])
    const severityCol = column(findings, ['severity'])
    if (idCol < 0 || severityCol < 0) errors.push(`${rel}: VALIDATE.md Findings must name finding_id and severity`)
    for (const cells of dataRows(findings)) {
      const id = cellText(cells, idCol)
      if (!id) errors.push(`${rel}: VALIDATE.md finding has no id`)
      else if (findingIds.has(id)) errors.push(`${rel}: VALIDATE.md finding ${id} is duplicated`)
      else findingIds.add(id)
      if (cellText(cells, severityCol).toUpperCase() === 'CRITICAL') critical = true
    }
  }
  if (verdict === 'pass' && failingHook) errors.push(`${rel}: VALIDATE.md says pass but a hook result is fail`)
  if (verdict === 'pass' && critical) errors.push(`${rel}: VALIDATE.md says pass but a CRITICAL finding exists`)
  return { verdict, findingIds }
}

/** A lane's "iteration N" is one directory; a second spelling is malformed. */
function checkIterationUniqueness(
  valid: readonly { readonly name: string; readonly number: number | null }[],
  rel: string,
  errors: string[],
): void {
  const byNumber = new Map<number | null, string>()
  for (const entry of valid) {
    const seen = byNumber.get(entry.number)
    if (seen === undefined) byNumber.set(entry.number, entry.name)
    else errors.push(`${rel}/${entry.name} and ${rel}/${seen} are the same iteration`)
  }
}

const NON_PASS_NEXT = new RegExp([
  '\\b(?:repair(?:s|ed|ing)?|escalat(?:e|es|ed|ing|ion)|block(?:s|ed|ing)?|human[_\\s-]review)\\b',
  '|修复|整改|修正|返工|补修|重做|重跑|升级|上报|阻塞|阻断|暂停|中止|人工复核|人工评审|人工确认|人工介入',
].join(''), 'i')

/** The row rules a present disposition table owes. */
function checkDispositionRows(
  dispositions: DocumentTable,
  findingIds: ReadonlySet<string>,
  rel: string,
  errors: string[],
): void {
  const idCol = column(dispositions, ['finding_id'])
  const actionCol = column(dispositions, ['disposition'])
  const reasonCol = column(dispositions, ['reason'])
  const landingCol = column(dispositions, ['landing'])
  if (idCol < 0 || actionCol < 0) errors.push(`${rel}: DISPOSITION.md must name finding_id and disposition`)
  for (const cells of dataRows(dispositions)) {
    const id = (idCol >= 0 ? (cells[idCol] ?? '') : '').trim()
    if (!id) continue
    if (!findingIds.has(id)) errors.push(`${rel}: DISPOSITION.md ${id} does not match a finding`)
    const action = (actionCol >= 0 ? (cells[actionCol] ?? '') : '').trim()
    if (!DISPOSITIONS.has(action.toLowerCase())) {
      errors.push(`${rel}: DISPOSITION.md ${id} disposition ${action || 'missing'} is not accept|reject|defer`)
    }
    if (reasonCol >= 0 && !nonEmpty(cells[reasonCol])) errors.push(`${rel}: DISPOSITION.md ${id} has no reason`)
    if (landingCol >= 0 && !nonEmpty(cells[landingCol])) errors.push(`${rel}: DISPOSITION.md ${id} has no landing`)
  }
  for (const id of findingIds) {
    const found = dataRows(dispositions).some(cells => (idCol >= 0 ? (cells[idCol] ?? '') : '').trim() === id)
    if (!found) errors.push(`${rel}: DISPOSITION.md has no disposition for ${id}`)
  }
}

function checkDispositions(
  disposition: string,
  findingIds: ReadonlySet<string>,
  verdict: string | null,
  rel: string,
  errors: string[],
): void {
  const dispositions = tableUnder(disposition, ['Disposition', 'Finding Dispositions'])
  // A missing table yields the single table error; it is not a reason to skip
  // the document: `## Next` is required whatever the table says.
  if (!dispositions && findingIds.size > 0) errors.push(`${rel}: DISPOSITION.md has no disposition table for its findings`)
  if (dispositions) checkDispositionRows(dispositions, findingIds, rel, errors)
  const next = sectionBody(disposition, 'Next')
  if (!next || !next.trim()) errors.push(`${rel}: DISPOSITION.md has no ## Next`)
  else if (verdict !== 'pass' && !NON_PASS_NEXT.test(next)) {
    errors.push(`${rel}: DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`)
  }
}

/** Load child sessions and Lead VALIDATE.md tampering calls once per checkPev run. */
function loadLeadPevEvidence(runDir: string, sessionId: string, cache: LeadPevEvidenceCache): LeadPevEvidenceCache {
  if (cache.loaded) return cache
  cache.loaded = true
  cache.children = childSessionsForRun(runDir, sessionId)
  const audit = auditSessionMutatingCalls(sessionId, {
    payloadHintRe: VALIDATE_PAYLOAD_HINT,
    isCandidateTarget: isValidateTarget,
    redirectRe: VALIDATE_REDIRECT_RE,
  })
  cache.logPresent = audit.logPresent
  cache.logError = audit.logError
  cache.mutatingCalls = audit.calls
  return cache
}

function checkLeadValidateTampering(cache: LeadPevEvidenceCache, rel: string, errors: string[]): void {
  if (cache.logError) {
    cache.tamperFailed = true
    if (!cache.logErrorReported) {
      cache.logErrorReported = true
      errors.push(`lead session log unreadable: ${cache.logError}`)
    }
    return
  }
  const validateLower = `${rel}/VALIDATE.md`.replaceAll('\\', '/').toLowerCase()
  const laneLower = rel.replaceAll('\\', '/').toLowerCase()
  const matched = matchedWriteTargets(
    cache.mutatingCalls,
    normalized => normalized === validateLower || (isValidateTarget(normalized) && normalized.includes(laneLower)),
  )
  const lastTarget = matched.targets[matched.targets.length - 1]
  if (lastTarget) {
    cache.tamperFailed = true
    errors.push(`${rel}: Lead session directly modified VALIDATE.md (${matched.toolByTarget.get(lastTarget) ?? 'write'})`)
  }
}

function isValidatorOrigin(id: string): boolean {
  return id === 'validator' || isSessionId(id)
}

function checkValidatorEvidence(
  validate: string,
  {
    state,
    runDir,
    rel,
    errors,
    notes,
    leadCache,
  }: {
    readonly state: RunState | null
    readonly runDir: string
    readonly rel: string
    readonly errors: string[]
    readonly notes: string[]
    readonly leadCache: LeadPevEvidenceCache
  },
): void {
  const validatedBy = headerValue(validate, 'validated_by')
  if (!validatedBy) {
    leadCache.validatorFailed = true
    errors.push(`${rel}: VALIDATE.md missing validated_by`)
  } else if (!isValidatorOrigin(validatedBy)) {
    leadCache.validatorFailed = true
    errors.push(`${rel}: VALIDATE.md validated_by ${validatedBy} must be validator or a validator child session id`)
  }
  const configuredHome = (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim()
  if (!configuredHome) {
    notes.push('validator child evidence unavailable: DSH_HOME unset')
  } else if (!state?.session_id) {
    notes.push('validator child evidence unavailable: no linked session')
  } else {
    const evidence = loadLeadPevEvidence(runDir, state.session_id, leadCache)
    const validators = evidence.children.filter(child => child.agentPreset === 'validator')
    if (validators.some(child => child.unavailable)) {
      leadCache.validatorFailed = true
      errors.push(`${rel}: validator child session unavailable`)
    }
    if (validators.length === 0) {
      leadCache.validatorFailed = true
      errors.push(`${rel}: no validator child session for this run`)
    } else if (validatedBy && isSessionId(validatedBy) && !validators.some(child => child.id === validatedBy)) {
      leadCache.validatorFailed = true
      errors.push(`${rel}: validated_by ${validatedBy} is not a validator child`)
    }
    checkLeadValidateTampering(evidence, rel, errors)
  }
}

function checkPevEvidence({
  rel,
  iterDir,
  runDir,
  state,
  v14,
  errors,
  notes,
  leadCache,
}: {
  readonly rel: string
  readonly iterDir: string
  readonly runDir: string
  readonly state: RunState
  readonly v14: boolean
  readonly errors: string[]
  readonly notes: string[]
  readonly leadCache: LeadPevEvidenceCache
}): void {
  const files = caseFiles(runDir)
  const planFile = path.join(iterDir, 'PLAN.md')
  const validateFile = path.join(iterDir, 'VALIDATE.md')
  const dispositionFile = path.join(iterDir, 'DISPOSITION.md')
  if (!files.exists(planFile) || !files.exists(validateFile) || !files.exists(dispositionFile)) return
  const hookIds = checkPlanHooks(files.read(planFile), rel, errors)
  const validate = files.read(validateFile)
  const { verdict, findingIds } = checkValidateEvidence(validate, hookIds, rel, errors, v14)
  checkDispositions(files.read(dispositionFile), findingIds, verdict, rel, errors)
  checkValidatorEvidence(validate, { state, runDir, rel, errors, notes, leadCache })
}

function checkAttempts(valid: readonly unknown[], rel: string, errors: string[]): void {
  if (valid.length > 3) errors.push(`${rel}: ${valid.length} attempts; cap is 3 (initial + two retries)`)
}

function comparisonRoundOf(state: RunState): number {
  return typeof state.comparison_round === 'number' && Number.isInteger(state.comparison_round) ? state.comparison_round : 0
}

/** The candidate-lane requirement a decision_review carries at candidates, validated, or closed. */
function candidateLaneRequirementErrors(
  state: RunState,
  setMembers: readonly string[] | null,
  active: string | null,
  candidateLanes: number,
): string[] {
  if (state.run_type !== 'decision_review' || candidateLanes !== 0) return []
  if (state.phase !== 'candidates' && state.phase !== 'validated' && state.phase !== 'closed') return []
  if (setMembers) return [`decision_review at ${state.phase} needs a current-round PEV-C lane for every confirmed set member`]
  if (active) return [`decision_review at ${state.phase} needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`]
  if (state.phase === 'candidates') return ['decision_review at candidates needs an active candidate; select one first']
  return []
}

function resolveValidatorProvenance(
  inspected: number,
  state: RunState,
  leadCache: LeadPevEvidenceCache,
): ValidatorProvenance | undefined {
  if (inspected === 0) return undefined
  const configuredHome = (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim()
  if (!configuredHome) return 'unverified_no_home'
  const verified = Boolean(state.session_id)
    && leadCache.loaded
    && leadCache.logPresent
    && !leadCache.logError
    && !leadCache.validatorFailed
    && !leadCache.tamperFailed
  return verified ? 'session_verified' : 'unverified_no_session'
}

/** Validate assessment and candidate PEV-A / PEV-C lanes, hooks, verdicts, and validator independence. */
export const checkPev = withGateData(function checkPev(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  const notes: string[] = []
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
  }
  const version = effectiveStateSchemaVersion(runDir, state) ?? 0
  const v4 = version >= 4
  const v7 = version >= 7
  const v14 = version >= 14
  const active = state.active_candidate

  const lanes: PevLane[] = [{ rel: 'pev/a', dir: path.join(runDir, 'pev/a'), kind: 'assessment' }]
  const setMembers = comparisonRoundOf(state) >= 1
    ? (comparisonSet(runDir) ?? [])
    : null
  const memberLanes = new Set(setMembers ?? [])
  if (setMembers) {
    // A confirmed comparison set is the lane set: every member is inspected;
    // there is no single active slot in the set flow.
    for (const id of setMembers) {
      lanes.push({ rel: `candidates/${id}/pev/c`, dir: path.join(runDir, 'candidates', id, 'pev/c'), kind: 'candidate', candidate: id })
    }
  } else if (active) {
    lanes.push({ rel: `candidates/${active}/pev/c`, dir: path.join(runDir, 'candidates', active, 'pev/c'), kind: 'candidate', candidate: active })
  }

  const superseded: string[] = []
  const candidatesRoot = path.join(runDir, 'candidates')
  if (files.exists(candidatesRoot)) {
    for (const entry of files.list(candidatesRoot)) {
      if (entry === active || memberLanes.has(entry)) continue
      const lane = path.join(candidatesRoot, entry, 'pev/c')
      if (files.exists(lane)) superseded.push(entry)
    }
  }

  let inspected = 0
  let candidateLanes = 0
  const inspectedMembers = new Set<string>()
  const leadCache: LeadPevEvidenceCache = {
    loaded: false,
    logPresent: false,
    children: [],
    mutatingCalls: [],
    logError: null,
    logErrorReported: false,
    validatorFailed: false,
    tamperFailed: false,
  }
  for (const lane of lanes) {
    if (!files.exists(lane.dir)) continue
    const iters = files.list(lane.dir).filter(entry => entry.startsWith('iter-'))
    if (iters.length === 0) continue

    const parsed = iters.map(name => ({ name, number: iterationNumber(name) }))
    for (const entry of parsed.filter(entry => entry.number === null)) {
      errors.push(`${lane.rel}/${entry.name}: invalid iteration name (expected iter-<number>)`)
    }
    const valid = parsed.filter(entry => entry.number !== null).sort((a, b) => Number(a.number) - Number(b.number))
    if (valid.length === 0) continue
    if (lane.kind === 'candidate') inspectedMembers.add(lane.candidate)
    checkIterationUniqueness(valid, lane.rel, errors)
    checkAttempts(valid, lane.rel, errors)

    inspected += 1
    if (lane.kind === 'candidate') candidateLanes += 1
    const newestEntry = valid[valid.length - 1]
    if (!newestEntry) continue
    const newest = newestEntry.name
    const iterDir = path.join(lane.dir, newest)
    for (const file of LANE_FILES) {
      if (!files.exists(path.join(iterDir, file))) errors.push(`missing ${lane.rel}/${newest}/${file}`)
    }
    checkPevEvidence({ rel: `${lane.rel}/${newest}`, iterDir, runDir, state, v14, errors, notes, leadCache })
    // The tamper rule is about the Lead's log, not about which iteration is
    // current: rewriting an earlier VALIDATE.md hides as much as rewriting the
    // newest one, and the contract has no "latest round only" clause (BUG-756).
    for (const entry of valid) {
      if (entry.name === newest) continue
      if (!files.exists(path.join(lane.dir, entry.name, 'VALIDATE.md'))) continue
      checkLeadValidateTampering(leadCache, `${lane.rel}/${entry.name}`, errors)
    }
    const validate = path.join(iterDir, 'VALIDATE.md')
    if (files.exists(validate)) {
      const verdict = readVerdict(files.read(validate))
      if (!verdict) errors.push(`${lane.rel}/${newest}/VALIDATE.md missing validation_verdict`)
      else if (verdict !== 'pass') errors.push(`${lane.rel}/${newest} validation_verdict is ${verdict}, not pass`)
    }
    if (v7 && lane.kind === 'candidate' && files.exists(validate) && !/PLAN\.md/.test(files.read(validate))) {
      errors.push(`${lane.rel}/${newest}/VALIDATE.md source set does not name PLAN.md`)
    }
    if (v4 && state.basis_digest) {
      if (lane.kind === 'assessment') {
        checkLaneHeaders(files, errors, lane.rel, newest, iterDir, {
          source_iteration: String(state.iteration),
          source_basis_digest: state.basis_digest,
        })
      } else {
        let digest: string
        try {
          digest = planDigest(runDir, lane.candidate)
        } catch (error) {
          errors.push(`candidates/${lane.candidate}/PLAN.md unavailable: ${errorMessageOf(error)}`)
          continue
        }
        checkLaneHeaders(files, errors, lane.rel, newest, iterDir, {
          source_iteration: String(state.iteration),
          plan_digest: digest,
          ...(comparisonRoundOf(state) >= 1 ? { comparison_round: String(state.comparison_round) } : {}),
        })
        const plan = path.join(runDir, 'candidates', lane.candidate, 'PLAN.md')
        if (files.exists(plan)) {
          const planText = files.read(plan)
          const iteration = headerValue(planText, 'source_iteration')
          const basis = headerValue(planText, 'source_basis_digest')
          if (iteration !== String(state.iteration)) {
            errors.push(`candidates/${lane.candidate}/PLAN.md source_iteration ${iteration ?? 'missing'} does not match ${state.iteration}`)
          }
          if (basis !== state.basis_digest) {
            errors.push(`candidates/${lane.candidate}/PLAN.md source_basis_digest ${basis ?? 'missing'} does not match ${state.basis_digest}`)
          }
        }
      }
    }
  }

  // Aggregate completeness: every confirmed member needs a current-round lane.
  // A member whose newest iteration is not a current-round pass already fails
  // through the per-lane checks above; a member with no lane at all fails here.
  if (setMembers) {
    for (const id of setMembers) {
      if (!inspectedMembers.has(id)) {
        errors.push(`candidates/${id}/pev/c has no current-round PEV-C iteration for comparison round ${state.comparison_round}`)
      }
    }
  }

  if (inspected === 0) {
    if (errors.length === 0 && state.run_type === 'quick_review') return { ok: true, errors, note: 'quick_review: no PEV lane required' }
    errors.push('no PEV lane with iter-* (expected PEV-A or PEV-C)')
  }
  errors.push(...candidateLaneRequirementErrors(state, setMembers, active, candidateLanes))
  const validatorProvenance = resolveValidatorProvenance(inspected, state, leadCache)
  const allNotes = [...new Set(notes)]
  if (superseded.length > 0) allNotes.push(`superseded candidate lanes ignored: ${superseded.join(', ')}`)
  return {
    ok: errors.length === 0,
    errors,
    ...(allNotes.length > 0 ? { note: allNotes.join('; ') } : {}),
    ...(validatorProvenance !== undefined ? { validator_provenance: validatorProvenance } : {}),
  }
})
