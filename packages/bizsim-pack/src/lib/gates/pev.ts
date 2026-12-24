import path from 'node:path'
import { SHELL_TOOLS as HOST_SHELL_TOOLS, WRITE_TOOLS as HOST_WRITE_TOOLS } from '../../host/trace-log.ts'
import { planDigest } from '../digest.ts'
import { comparisonSet, iterationNumber } from '../decisions.ts'
import { caseFiles, type CaseFilesHandle } from '../read.ts'
import { type DocumentTable } from '../document.ts'
import { childSessionsForRun, type ChildSessionRecord } from '../trace.ts'
import { describeSessionLookup, forEachSessionEvent, isSessionId, type SessionEventRecord } from '../session-log.ts'
import { headerValue, sectionBody, sectionTable } from '../md.ts'
import { effectiveStateSchemaVersion, readState, type RunState } from '../state.ts'
import { shellWriteTargets } from '../shell.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'
import { withGateData } from './gate-data.ts'

const LANE_FILES = ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md'] as const

/** The one candidate-lane path the run manual must document. */
export const CANDIDATE_PEV_PATH = 'candidates/C*/pev/c/iter-<n>'

interface MutatingValidateCall {
  readonly tool: string
  readonly payload: string
  /** Absolute-ish paths a shell call writes, resolved against its workdir and `cd`s. */
  readonly targets?: readonly string[]
}

interface LeadPevEvidenceCache {
  loaded: boolean
  children: ChildSessionRecord[]
  mutatingCalls: MutatingValidateCall[]
  logError: string | null
  logErrorReported: boolean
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
      if (!cellText(cells, evidenceCol)) errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} has no evidence`)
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

const WRITE_TOOLS = new Set([
  ...HOST_WRITE_TOOLS,
  'multi_replace_file_content',
  'patch',
])
const SHELL_TOOLS = new Set([...HOST_SHELL_TOOLS, 'shell', 'run_command', 'terminal'])
const SHELL_REDIRECT_VALIDATE = /(?:^|[\s;|&(])(?:\d+|&)?>>?\s*(?!\/dev\/null\b)(?!&\d)["']?[^\s;|&"'`<>()]*?validate\.md\b/i
const SHELL_MUTATE = new RegExp([
  '(?:tee\\b|sed\\s+-i|perl\\b|python|ruby\\b',
  '|\\bnode\\b[^\\n]*(?:\\s(?:-e|--eval|-p|--print)\\b|--input-type)',
  '|\\bmv\\b|\\bcp\\b|\\brm\\b|\\bln\\b|\\binstall\\b|\\bdd\\b|\\btouch\\b|\\bchmod\\b',
  '|\\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\\b)',
].join(''), 'i')

/** Bounded `for var in ...; do ... <write> "$var"; done` writes to VALIDATE.md. */
function shellLoopValidateTargets(command: string): string[] {
  const out: string[] = []
  const writeVerb = /\b(?:cp|mv|tee|install|dd|touch|rm|ln|truncate|chmod|sed\s+-i|perl|python3?|ruby|node)\b/i
  for (const match of command.matchAll(/\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([^;]+);?\s*do\b([\s\S]*?)\bdone\b/g)) {
    const name = match[1] ?? ''
    const values = (match[2] ?? '').trim().split(/\s+/).map(value => value.replace(/^['"]|['"]$/g, ''))
    const validateValues = values.filter(value => /(?:^|\/)validate\.md$/i.test(value))
    if (validateValues.length === 0) continue
    const body = match[3] ?? ''
    const varRef = new RegExp(`["']?\\$(?:\\{${name}\\}|${name}(?![A-Za-z0-9_]))["']?`)
    const redirectsVar = new RegExp(`(?:^|[\\s;|&(])(?:\\d+|&)?>>?\\s*["']?\\$\\{?${name}\\}?["']?`, 'i').test(body)
    if (redirectsVar || (writeVerb.test(body) && varRef.test(body))) {
      out.push(...validateValues)
    }
  }
  return out
}

function toolInputText(input: unknown): string {
  if (typeof input === 'string') return input
  if (!isRecord(input)) return ''
  return JSON.stringify(input)
}

function toolArguments(input: unknown): Record<string, unknown> | null {
  if (isRecord(input)) return input
  if (typeof input !== 'string' || !input.trim().startsWith('{')) return null
  try {
    const parsed: unknown = JSON.parse(input)
    return isRecord(parsed) ? parsed : null
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

function shellCommandText(rawInput: unknown, fallbackPayload: string): string {
  const parsed = toolArguments(rawInput)
  const obj: unknown = parsed ?? rawInput
  if (typeof obj === 'string') return obj.replaceAll('\\', '/')
  if (isRecord(obj)) {
    const cmd = obj.command ?? obj.CommandLine
    if (typeof cmd === 'string') return cmd.replaceAll('\\', '/')
  }
  return fallbackPayload
}

/** Normalize one target path to a case-relative `a/b` form. */
function normalizeTargetPath(value: string): string {
  const normalized = path.posix.normalize(value.replaceAll('\\', '/'))
  return normalized.replace(/\/{2,}/g, '/')
}

/**
 * The paths a structured write tool names, normalized.
 *
 * The serialized payload is not a path: it is JSON, so a target written as
 * `pev/a/iter-1/./VALIDATE.md` never equals the literal lane path, and an
 * unrelated write whose *body* mentions the path is not a write to it (BUG-750).
 */
function writeToolTargets(input: unknown): string[] {
  const out: string[] = []
  const record = toolArguments(input) ?? {}
  // Tool schemas spell the target `file_path`, `path`, or `Path`; compare keys
  // case-insensitively so a schema rename cannot silently un-target the audit.
  const targetKeys = new Set(['file_path', 'filepath', 'path', 'file', 'target'])
  for (const [key, value] of Object.entries(record)) {
    if (!targetKeys.has(key.toLowerCase())) continue
    if (typeof value === 'string' && value.trim() !== '') out.push(normalizeTargetPath(value.trim()))
  }
  const patchText = record.input ?? record.patch ?? record.diff
  if (typeof patchText === 'string') {
    for (const line of patchText.split('\n')) {
      const match = /^\*\*\* (?:Add|Update|Delete) File:\s*(.+)$/.exec(line.trim())
        ?? /^\*\*\* Move to:\s*(.+)$/.exec(line.trim())
      if (match?.[1] !== undefined) out.push(normalizeTargetPath(match[1].trim()))
    }
  }
  return out
}

function mutatingValidateToolCall(event: SessionEventRecord): MutatingValidateCall | null {
  if (event.type !== 'tool/call') return null
  const data = isRecord(event.data) ? event.data : {}
  const msg = isRecord(data.message) ? data.message : {}
  const name = asText(msg.name ?? data.name ?? data.tool).trim()
  const lower = name.toLowerCase()
  const rawInput = msg.input ?? msg.arguments ?? data.arguments ?? data.input ?? data.args
  const payload = toolInputText(rawInput).replaceAll('\\', '/')
  if (!/validate\.md/i.test(payload)) return null
  const argRecord = toolArguments(rawInput)
  const strReplaceCommand = argRecord?.command
  if ((lower === 'str_replace_editor' && strReplaceCommand !== 'view')
    || WRITE_TOOLS.has(lower)
    || /^(write|edit|patch|replace)/.test(lower)) {
    return { tool: name || 'write', payload, targets: writeToolTargets(argRecord ?? rawInput) }
  }
  if (SHELL_TOOLS.has(lower)) {
    const cmdText = shellCommandText(rawInput, payload)
    // A `workdir` or `cd` splits the path in the serialized payload; resolve the
    // statement's real write targets so the attribution cannot be evaded (BUG-741).
    const workdir = typeof argRecord?.workdir === 'string' && argRecord.workdir.trim() !== ''
      ? argRecord.workdir.trim()
      : ''
    const targets = shellWriteTargets(cmdText, workdir)
    // Only a call that writes *a* VALIDATE.md counts; a redirect elsewhere
    // (`2>/dev/null`) must not turn a read into tampering.
    const writesValidate = targets.some((target) => {
      const normalized = target.replaceAll('\\', '/').replace(/\/{2,}/g, '/').toLowerCase()
      return normalized.endsWith('/validate.md')
    })
    const loopTargets = shellLoopValidateTargets(cmdText)
    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText) || writesValidate || loopTargets.length > 0) {
      const resolvedLoopTargets = loopTargets.map(target => path.posix.resolve(workdir || '/', target))
      return { tool: name || 'bash', payload, targets: [...targets, ...resolvedLoopTargets] }
    }
  }
  return null
}

/** Load child sessions and Lead VALIDATE.md tampering calls once per checkPev run. */
function loadLeadPevEvidence(runDir: string, sessionId: string, cache: LeadPevEvidenceCache): LeadPevEvidenceCache {
  if (cache.loaded) return cache
  cache.loaded = true
  cache.children = childSessionsForRun(runDir, sessionId)
  const lookup = describeSessionLookup(sessionId)
  if (!lookup.log) return cache
  try {
    forEachSessionEvent(lookup.log, (event) => {
      const match = mutatingValidateToolCall(event)
      if (match) cache.mutatingCalls.push(match)
    })
  } catch (error) {
    cache.logError = errorMessageOf(error)
  }
  return cache
}

function checkLeadValidateTampering(cache: LeadPevEvidenceCache, rel: string, errors: string[]): void {
  if (cache.logError) {
    if (!cache.logErrorReported) {
      cache.logErrorReported = true
      errors.push(`lead session log unreadable: ${cache.logError}`)
    }
    return
  }
  const validateLower = `${rel}/VALIDATE.md`.replaceAll('\\', '/').toLowerCase()
  const laneLower = rel.replaceAll('\\', '/').toLowerCase()
  let matchedTool: string | null = null
  for (const call of cache.mutatingCalls) {
    // Every mutation is attributed by its resolved write targets, never by the
    // serialized payload: the payload names a *source* in `cp VALIDATE.md /tmp/x`
    // (a read the BUG-586 matrix requires to pass) and names the file in the
    // body of an unrelated write (BUG-741, BUG-750).
    for (const target of call.targets ?? []) {
      const normalized = path.posix.normalize(target.replaceAll('\\', '/')).toLowerCase()
      if (normalized === validateLower || (normalized.endsWith('/validate.md') && normalized.includes(laneLower))) {
        matchedTool = call.tool
      }
    }
  }
  if (matchedTool) errors.push(`${rel}: Lead session directly modified VALIDATE.md (${matchedTool})`)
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
    errors.push(`${rel}: VALIDATE.md missing validated_by`)
  } else if (!isValidatorOrigin(validatedBy)) {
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
    if (validators.some(child => child.unavailable)) errors.push(`${rel}: validator child session unavailable`)
    if (validators.length === 0) errors.push(`${rel}: no validator child session for this run`)
    else if (validatedBy && isSessionId(validatedBy) && !validators.some(child => child.id === validatedBy)) {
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
  errors,
  notes,
  leadCache,
}: {
  readonly rel: string
  readonly iterDir: string
  readonly runDir: string
  readonly state: RunState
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
  const { verdict, findingIds } = checkValidateEvidence(validate, hookIds, rel, errors)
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
  const leadCache: LeadPevEvidenceCache = { loaded: false, children: [], mutatingCalls: [], logError: null, logErrorReported: false }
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
    checkPevEvidence({ rel: `${lane.rel}/${newest}`, iterDir, runDir, state, errors, notes, leadCache })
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
  const allNotes = [...new Set(notes)]
  if (superseded.length > 0) allNotes.push(`superseded candidate lanes ignored: ${superseded.join(', ')}`)
  return {
    ok: errors.length === 0,
    errors,
    ...(allNotes.length > 0 ? { note: allNotes.join('; ') } : {}),
  }
})
