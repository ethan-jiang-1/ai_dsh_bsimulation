import path from 'node:path'
import { hasDecisionTypeAt } from '../lib/ledger.ts'
import { canonicalPath } from '../lib/paths.ts'
import { caseFiles, readJsonObject } from '../lib/read.ts'
import { expandHome } from '../lib/setup-record.ts'
import { scanShellWriteTargets } from '../lib/shell.ts'
import { errorCodeOf, isRecord } from '../lib/value.ts'
import {
  SHELL_TOOLS,
  WRITE_TOOLS,
  argCommandOf,
  argPathsOf,
  emitHostTrace,
  hostService,
  type HostLoggerContext,
} from '../host/trace-log.ts'
import {
  BIZSIM_CASE_ENTRY_TOOL_NAME,
  BIZSIM_TYPED_TOOL_NAMES,
  resolveCallerPreset,
  type BizSimToolsHostContext,
  type HostToolGuardDenialLike,
  type HostToolGuardExecutionLike,
  type HostToolsServiceLike,
} from '../host/typed-tools.ts'
import {
  effectiveWorkingDirOf,
  fenceScopeOf,
  isHostViewSession,
  type FenceScope,
} from '../host/workspace.ts'
import { BIZSIM_ERROR_CODES } from '../shared/contracts.ts'
import {
  answersWriteDecision,
  askTimeoutDecision,
  checkpointAskDecision,
  shellEgressDecision,
  shellCommandMatchesPath,
  webEgressDecision,
  type PolicyDenyDecision,
} from './egress.ts'

const READ_TOOLS = new Set(['read', 'read_image', 'fs_read', 'read_file', 'glob', 'grep', 'list_dir', 'fs_grep', 'fs_glob'])
const SEARCH_TOOLS = new Set(['glob', 'grep', 'list_dir', 'fs_grep', 'fs_glob'])
const WORKER_PRESETS = new Set(['analyst', 'critic', 'panelist', 'validator'])
const H2_UNLOCKED_PHASES = new Set(['reviewed', 'validated', 'closed'])
const ANONYMOUS_PANELIST_KEY = '__anonymous_panelist__'
const HOST_TYPED_TOOL_NAMES = new Set<string>([...BIZSIM_TYPED_TOOL_NAMES, BIZSIM_CASE_ENTRY_TOOL_NAME])

const ANALYST_WORK_FILE_RE = /^work\/[^/]+\.md$/i
const CRITIC_WORK_FILE_RE = /^work\/red-team\.md$/i
const PANEL_VERDICT_FILE_RE = /^panel\/verdicts\/[^/]+\.json$/i
const PANEL_VERDICTS_DIR_RE = /^panel\/verdicts(?:\/.*)?$/i
const PANELIST_ENCLOSING_DIRS_RE = /^(?:\.|panel)$/i
const VALIDATOR_ENCLOSING_DIRS_RE = new RegExp(
  '^(?:\\.|panel|pev(?:/[^/]+(?:/iter-\\d+)?)?|candidates(?:/[^/]+(?:/pev(?:/[^/]+(?:/iter-\\d+)?)?)?)?)$',
  'i',
)
const PEV_VALIDATE_RE = /^(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/VALIDATE\.md$/i
const PEV_EXECUTE_RE = /^(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/EXECUTE\.md$/i
const FINAL_DELIVERABLE_RE = /^deliverables\/FINAL[^/]*\.md$/i
const WORKER_OWNED_PATH_RE = /^(?:panel|panel\/verdicts(?:\/.*)?|(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/VALIDATE\.md)$/i

/** Host context accepted by `installHostToolGuards` and `evaluateHostToolGuard`. */
export type HostRoleGuardContext = BizSimToolsHostContext & HostLoggerContext

interface CaseTargetHit {
  readonly canonCase: string
  readonly canonTarget: string
  readonly rel: string
}

interface GuardContextInfo {
  readonly sessionId: string | null
  readonly origin: unknown
  readonly scope: FenceScope
  readonly cwd: string
  readonly cases: readonly string[]
}

function makeDeny(code: string, reason: string): HostToolGuardDenialLike {
  return {
    reason,
    info: {
      name: 'BizSimPolicyError',
      code,
    },
  }
}

function fromPolicyDecision(decision: PolicyDenyDecision): HostToolGuardDenialLike {
  return {
    reason: decision.reason,
    info: decision.info,
  }
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function sessionMetaOf(agent: unknown): { sessionId: string | null; origin: unknown } {
  const agentRec = isRecord(agent) ? agent : null
  const session = agentRec && isRecord(agentRec.session) ? agentRec.session : null
  const header = session && isRecord(session.header) ? session.header : null
  return {
    sessionId: stringOrNull(header?.id) ?? stringOrNull(session?.id),
    origin: header?.origin,
  }
}

function safeSessionMetaOf(agent: unknown): { sessionId: string | null; origin: unknown } {
  try {
    return sessionMetaOf(agent)
  } catch {
    return { sessionId: null, origin: null }
  }
}

function searchTargetAncestsCase(
  rawTargets: readonly string[],
  cwd: string,
  cases: readonly string[],
): boolean {
  if (cwd === '' || cases.length === 0) return false
  for (const rawTarget of rawTargets) {
    if (rawTarget.trim() === '') continue
    const canonTarget = canonicalPath(path.resolve(cwd, expandHome(rawTarget)))
    for (const dir of cases) {
      const canonCase = canonicalPath(dir)
      if (canonTarget === canonCase || canonCase.startsWith(`${canonTarget}${path.sep}`)) {
        return true
      }
    }
  }
  return false
}
function extractPresentPaths(args: unknown): string[] {
  const out = new Set<string>(argPathsOf('present', args))
  if (isRecord(args) && Array.isArray(args.files)) {
    for (const item of args.files) {
      if (isRecord(item) && typeof item.path === 'string' && item.path.trim() !== '') {
        out.add(item.path.trim())
      }
    }
  }
  return [...out]
}

function isReadInvocation(toolName: string, args: unknown): boolean {
  if (READ_TOOLS.has(toolName)) return true
  return toolName === 'str_replace_editor' && isRecord(args) && args.command === 'view'
}

function isWriteInvocation(toolName: string, args: unknown): boolean {
  if (WRITE_TOOLS.has(toolName)) return true
  return toolName === 'str_replace_editor' && isRecord(args) && args.command !== 'view'
}

function caseTargetHits(
  rawTargets: readonly string[],
  cwd: string,
  cases: readonly string[],
): CaseTargetHit[] {
  if (cwd === '' || cases.length === 0) return []
  const hits: CaseTargetHit[] = []
  for (const rawTarget of rawTargets) {
    if (rawTarget.trim() === '') continue
    const canonTarget = canonicalPath(path.resolve(cwd, expandHome(rawTarget)))
    for (const dir of cases) {
      const canonCase = canonicalPath(dir)
      const relRaw = path.relative(canonCase, canonTarget).replaceAll('\\', '/')
      const rel = canonTarget === canonCase ? '.' : relRaw
      const inside = rel === '.' || (!rel.startsWith('../') && rel !== '..' && !path.isAbsolute(rel))
      if (inside) hits.push({ canonCase, canonTarget, rel })
    }
  }
  return hits
}

/** A statement names a worker-owned verdict or validator artifact after tokenization. */
function statementMentionsWorkerOwnedPath(
  statement: readonly string[],
  cwd: string,
  cases: readonly string[],
): boolean {
  return caseTargetHits(statement, cwd, cases).some(hit => WORKER_OWNED_PATH_RE.test(hit.rel))
}

function isFinalH2Unlocked(caseDir: string): boolean {
  const stateRes = readJsonObject(caseDir, 'state.json')
  if (!stateRes.ok) return false
  const phase = typeof stateRes.value.phase === 'string' ? stateRes.value.phase : ''
  if (!H2_UNLOCKED_PHASES.has(phase)) return false
  try {
    return hasDecisionTypeAt(caseDir, 'candidate_disposition', ['reviewed', 'validated'])
  } catch (error: unknown) {
    const code = errorCodeOf(error)
    const isExpected = (error instanceof Error && error.name === 'GrammarError')
      || code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES' || code === 'EPERM'
    if (isExpected) return false
    throw error
  }
}

function isBlindSearchBlocked(
  toolName: string,
  toolArgs: unknown,
  rawPaths: readonly string[],
  hits: readonly CaseTargetHit[],
  info: GuardContextInfo,
  enclosingRe: RegExp,
  filterRe: RegExp,
  extraHitMatch?: RegExp,
): boolean {
  if (!SEARCH_TOOLS.has(toolName)) return false
  if (rawPaths.length === 0 || searchTargetAncestsCase(rawPaths, info.cwd, info.cases)) {
    return true
  }
  if (hits.some(h => enclosingRe.test(h.rel))) return true
  const filterText = isRecord(toolArgs)
    ? `${typeof toolArgs.include === 'string' ? toolArgs.include : ''} ${typeof toolArgs.pattern === 'string' ? toolArgs.pattern : ''}`
    : ''
  if (!filterRe.test(filterText)) return false
  return hits.some(h => enclosingRe.test(h.rel) || (extraHitMatch !== undefined && extraHitMatch.test(h.rel)))
}

function evaluatePanelistRead(
  toolName: string,
  toolArgs: unknown,
  rawPaths: readonly string[],
  hits: readonly CaseTargetHit[],
  info: GuardContextInfo,
  ownedVerdicts: ReadonlyMap<string, string>,
): HostToolGuardDenialLike | undefined {
  const denyBlind = () => makeDeny(
    BIZSIM_ERROR_CODES.PANELIST_BLIND_READ,
    'blind-review read denied: panelist cannot read panel/verdicts directory or sibling verdicts',
  )
  if (isBlindSearchBlocked(toolName, toolArgs, rawPaths, hits, info, PANELIST_ENCLOSING_DIRS_RE, /verdicts?/i, PANEL_VERDICTS_DIR_RE)) {
    return denyBlind()
  }
  const owned = ownedVerdicts.get(info.sessionId ?? ANONYMOUS_PANELIST_KEY)
  for (const hit of hits) {
    if (!PANEL_VERDICTS_DIR_RE.test(hit.rel)) continue
    if (owned && hit.canonTarget === owned) continue
    return denyBlind()
  }
  return undefined
}

function evaluateValidatorRead(
  toolName: string,
  toolArgs: unknown,
  rawPaths: readonly string[],
  hits: readonly CaseTargetHit[],
  info: GuardContextInfo,
): HostToolGuardDenialLike | undefined {
  const denyBlind = () => makeDeny(
    BIZSIM_ERROR_CODES.VALIDATOR_BLIND_READ,
    'blind-review read denied: validator cannot read EXECUTE.md reasoning or panel verdicts',
  )
  if (isBlindSearchBlocked(toolName, toolArgs, rawPaths, hits, info, VALIDATOR_ENCLOSING_DIRS_RE, /(?:execute|verdict)/i)) {
    return denyBlind()
  }
  for (const hit of hits) {
    if (PEV_EXECUTE_RE.test(hit.rel) || PANEL_VERDICTS_DIR_RE.test(hit.rel)) {
      return denyBlind()
    }
  }
  return undefined
}

function evaluatePanelistWrite(
  hits: readonly CaseTargetHit[],
  rawCount: number,
  sessionId: string | null,
  ownedVerdicts: Map<string, string>,
): HostToolGuardDenialLike | undefined {
  if (hits.length === 0 || hits.length !== rawCount) {
    return makeDeny(
      BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
      'role write denied: panelist may only write a single case verdict under panel/verdicts/<lens>.json',
    )
  }
  const ownerKey = sessionId ?? ANONYMOUS_PANELIST_KEY
  const existingOwned = ownedVerdicts.get(ownerKey)
  const uniqueTargets = new Set<string>()
  for (const hit of hits) {
    if (!PANEL_VERDICT_FILE_RE.test(hit.rel)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
        `role write denied: panelist cannot write ${hit.rel}; only panel/verdicts/<lens>.json is allowed`,
      )
    }
    if (existingOwned && hit.canonTarget !== existingOwned) {
      return makeDeny(
        BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
        'role write denied: panelist session already owns a different verdict file',
      )
    }
    if (!existingOwned) {
      const ownedByAnother = [...ownedVerdicts.entries()].some(([key, value]) => key !== ownerKey && value === hit.canonTarget)
      if (ownedByAnother || caseFiles(hit.canonCase).exists(hit.rel)) {
        return makeDeny(
          BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
          'role write denied: panelist may not claim a verdict file it does not own',
        )
      }
    }
    uniqueTargets.add(hit.canonTarget)
  }
  if (uniqueTargets.size > 1) {
    return makeDeny(
      BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
      'role write denied: panelist may only write one owned verdict per session',
    )
  }
  if (hits[0]) {
    ownedVerdicts.set(ownerKey, hits[0].canonTarget)
  }
  return undefined
}

function workerPathAllowed(preset: string, rel: string): boolean {
  if (preset === 'analyst') return ANALYST_WORK_FILE_RE.test(rel) && !CRITIC_WORK_FILE_RE.test(rel)
  if (preset === 'critic') return CRITIC_WORK_FILE_RE.test(rel)
  if (preset === 'validator') return PEV_VALIDATE_RE.test(rel)
  return false
}

function evaluateWorkerWrite(
  preset: string | null,
  toolName: string,
  toolArgs: unknown,
  info: GuardContextInfo,
  ownedVerdicts: Map<string, string>,
): HostToolGuardDenialLike | undefined {
  const rawTargets = argPathsOf(toolName, toolArgs)
  if (preset === null) {
    return makeDeny(
      BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
      'role write denied: unrecognized or spoofed subagent preset cannot modify case files',
    )
  }
  if (rawTargets.length === 0) {
    return makeDeny(
      BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
      `role write denied: ${preset} ${toolName} payload has no parseable file target`,
    )
  }
  const hits = caseTargetHits(rawTargets, info.cwd, info.cases)
  if (preset === 'panelist') {
    return evaluatePanelistWrite(hits, rawTargets.length, info.sessionId, ownedVerdicts)
  }
  if (hits.length === 0 || hits.length !== rawTargets.length) {
    return makeDeny(
      BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
      `role write denied: ${preset} cannot write outside its assigned case lane`,
    )
  }
  for (const hit of hits) {
    if (!workerPathAllowed(preset, hit.rel)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
        `role write denied: ${preset} cannot write ${hit.rel}`,
      )
    }
  }
  return undefined
}

function evaluateWorkerBoundary(
  preset: string | null,
  toolName: string,
  toolArgs: unknown,
  info: GuardContextInfo,
  ownedVerdicts: Map<string, string>,
): HostToolGuardDenialLike | undefined {
  if (toolName === 'present' || SHELL_TOOLS.has(toolName)) {
    return makeDeny(
      BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
      `role write denied: ${preset ?? 'subagent'} cannot execute ${toolName}`,
    )
  }
  if (isReadInvocation(toolName, toolArgs)) {
    const rawPaths = argPathsOf(toolName, toolArgs)
    const readHits = caseTargetHits(rawPaths, info.cwd, info.cases)
    if (preset === 'panelist') return evaluatePanelistRead(toolName, toolArgs, rawPaths, readHits, info, ownedVerdicts)
    if (preset === 'validator') return evaluateValidatorRead(toolName, toolArgs, rawPaths, readHits, info)
    return undefined
  }
  if (isWriteInvocation(toolName, toolArgs)) {
    return evaluateWorkerWrite(preset, toolName, toolArgs, info, ownedVerdicts)
  }
  return undefined
}

function resolveOutsideCaseDenied(
  rawTargets: readonly string[],
  info: GuardContextInfo,
): HostToolGuardDenialLike | undefined {
  if (info.cwd === '' || info.cases.length === 0) return undefined
  for (const rawTarget of rawTargets) {
    if (rawTarget.trim() === '') continue
    if (caseTargetHits([rawTarget], info.cwd, info.cases).length > 0) continue
    const norm = canonicalPath(path.resolve(info.cwd, expandHome(rawTarget))).replaceAll('\\', '/')
    if (/\/deliverables\/FINAL[^/]*\.md$/i.test(norm)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.PRE_H2_FINAL_WRITE,
        'write denied: deliverables/FINAL.md cannot be written outside a verified H2 case',
      )
    }
    if (/\/(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/VALIDATE\.md$/i.test(norm)
      || /\/panel\/verdicts\/[^/]+\.json$/i.test(norm)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.MINEFIELD_ROLE_WRITE,
        `role write denied: Lead cannot write ${rawTarget}; owned by worker preset`,
      )
    }
  }
  return undefined
}

function evaluateLeadBoundary(
  toolName: string,
  toolArgs: unknown,
  info: GuardContextInfo,
): HostToolGuardDenialLike | undefined {
  if (toolName === 'present') {
    const hits = caseTargetHits(extractPresentPaths(toolArgs), info.cwd, info.cases)
    for (const hit of hits) {
      if (FINAL_DELIVERABLE_RE.test(hit.rel) && !isFinalH2Unlocked(hit.canonCase)) {
        return makeDeny(
          BIZSIM_ERROR_CODES.PRE_H2_PRESENT,
          'present denied: deliverables/FINAL.md cannot be presented before H2 candidate_disposition is recorded',
        )
      }
    }
    return undefined
  }
  const write = isWriteInvocation(toolName, toolArgs)
  const shell = SHELL_TOOLS.has(toolName)
  if (!write && !shell) return undefined
  const shellCwd = isRecord(toolArgs) && typeof toolArgs.workdir === 'string' && toolArgs.workdir.trim() !== ''
    ? path.resolve(info.cwd, expandHome(toolArgs.workdir))
    : info.cwd
  let rawTargets: string[]
  if (write) rawTargets = argPathsOf(toolName, toolArgs)
  else {
    const command = argCommandOf(toolArgs)
    const scan = scanShellWriteTargets(command, shellCwd)
    rawTargets = scan.targets
    // A write whose target still contains expansion syntax could not be
    // resolved; an unreadable script file is equally opaque. Fail closed
    // rather than letting an expanded role-owned path through (BUG-916).
    const unresolved = [
      ...scan.unresolved,
      ...scan.targets.filter(target => /[$`]/.test(target)),
    ]
    if (unresolved.length > 0) {
      return makeDeny(
        BIZSIM_ERROR_CODES.MINEFIELD_ROLE_WRITE,
        `role write denied: Lead cannot write an unresolved shell path ${unresolved[0]}`,
      )
    }
    if (shellCommandMatchesPath(command, shellCwd, info.cases, (words, cwd) => (
      statementMentionsWorkerOwnedPath(words, cwd, info.cases)
    ))) {
      return makeDeny(
        BIZSIM_ERROR_CODES.MINEFIELD_ROLE_WRITE,
        'role write denied: Lead cannot write a worker-owned panel/verdicts or PEV VALIDATE artifact '
        + 'through an unmodelled shell writer; use the worker preset or the governed bsim CLI',
      )
    }
  }
  for (const hit of caseTargetHits(rawTargets, info.cwd, info.cases)) {
    if (PEV_VALIDATE_RE.test(hit.rel) || PANEL_VERDICT_FILE_RE.test(hit.rel)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.MINEFIELD_ROLE_WRITE,
        `role write denied: Lead cannot write ${hit.rel}; owned by worker preset`,
      )
    }
    if (FINAL_DELIVERABLE_RE.test(hit.rel) && !isFinalH2Unlocked(hit.canonCase)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.PRE_H2_FINAL_WRITE,
        'write denied: deliverables/FINAL.md cannot be written before H2 candidate_disposition is recorded',
      )
    }
  }
  return resolveOutsideCaseDenied(rawTargets, info)
}

function emitDenyTrace(
  ctx: HostRoleGuardContext,
  toolName: string,
  meta: { sessionId: string | null },
  run: string | null,
  preset: string | null,
  denial: HostToolGuardDenialLike,
): void {
  emitHostTrace(ctx, 'bizsim:egress', 'warn', {
    kind: 'egress.deny',
    sessionId: meta.sessionId,
    run,
    tool: toolName || null,
    preset,
    code: denial.info?.code ?? null,
    reason: denial.reason,
  })
}

function evaluateGuardedInvocation(
  ctx: HostRoleGuardContext,
  exec: HostToolGuardExecutionLike,
  toolName: string,
  toolArgs: unknown,
  ownedVerdicts: Map<string, string>,
): HostToolGuardDenialLike | undefined {
  const meta = sessionMetaOf(exec.agent)
  const askDecision = askTimeoutDecision(toolName, toolArgs)
  if (askDecision) {
    emitHostTrace(ctx, 'bizsim:hitl', 'warn', {
      kind: 'ask.unbounded.deny',
      sessionId: meta.sessionId,
      tool: 'ask_user_question',
      code: askDecision.info.code,
      reason: askDecision.reason,
    })
    return fromPolicyDecision(askDecision)
  }

  const scope = fenceScopeOf(ctx, exec.agent)
  if (meta.sessionId && isHostViewSession(ctx, meta.sessionId)) {
    if (!isReadInvocation(toolName, toolArgs) && !HOST_TYPED_TOOL_NAMES.has(toolName)) {
      const denial = makeDeny(
        BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
        `read-only view session denied: ${toolName} cannot run in a view session`,
      )
      emitDenyTrace(ctx, toolName, meta, scope.run, null, denial)
      return denial
    }
  }
  const checkpointDecision = checkpointAskDecision(scope, toolName, toolArgs)
  if (checkpointDecision) {
    emitHostTrace(ctx, 'bizsim:hitl', 'warn', {
      kind: 'checkpoint.ask.deny',
      sessionId: meta.sessionId,
      run: scope.run,
      tool: 'ask_user_question',
      code: checkpointDecision.info.code,
      reason: checkpointDecision.reason,
    })
    return fromPolicyDecision(checkpointDecision)
  }
  if (scope.run === null && scope.cases.length === 0 && !scope.unreadable) return undefined

  const cwd = effectiveWorkingDirOf(ctx, exec.agent) ?? scope.run ?? scope.workspace ?? ''
  const fenceDecision = answersWriteDecision(scope, toolName, toolArgs, cwd === '' ? {} : { cwd })
    ?? shellEgressDecision(scope, toolName, toolArgs, cwd === '' ? {} : { cwd })
    ?? webEgressDecision(scope, toolName, toolArgs)
  const preset = resolveCallerPreset(ctx, exec.agent)
  if (fenceDecision) {
    const denial = fromPolicyDecision(fenceDecision)
    emitDenyTrace(ctx, toolName, meta, scope.run, preset, denial)
    return denial
  }

  const cases = scope.cases.length > 0 ? scope.cases : (scope.run ? [scope.run] : [])
  const info: GuardContextInfo = { sessionId: meta.sessionId, origin: meta.origin, scope, cwd, cases }
  const recognizedWorker = preset !== null && WORKER_PRESETS.has(preset)
  const isWorker = recognizedWorker || meta.origin === 'subagent'
  const workerPreset = recognizedWorker ? preset : null
  const roleDenial = isWorker
    ? evaluateWorkerBoundary(workerPreset, toolName, toolArgs, info, ownedVerdicts)
    : evaluateLeadBoundary(toolName, toolArgs, info)
  if (roleDenial) {
    emitDenyTrace(ctx, toolName, meta, scope.run, preset, roleDenial)
    return roleDenial
  }
  return undefined
}

/**
 * Synchronously evaluate all BizSim HITL, egress, ParseGap, and 5-role bounds
 * for a single tool invocation, failing closed on unexpected exceptions.
 */
export function evaluateHostToolGuard(
  ctx: HostRoleGuardContext,
  exec: HostToolGuardExecutionLike,
  ownedVerdicts: Map<string, string> = new Map<string, string>(),
): HostToolGuardDenialLike | undefined {
  const toolName = typeof exec.name === 'string' ? exec.name : ''
  try {
    const toolArgs = isRecord(exec.arguments) ? exec.arguments : {}
    return evaluateGuardedInvocation(ctx, exec, toolName, toolArgs, ownedVerdicts)
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error)
    const meta = safeSessionMetaOf(exec.agent)
    const denial = makeDeny(
      BIZSIM_ERROR_CODES.EGRESS_FAIL_CLOSED,
      `tool execution denied: egress guard failed closed (${detail})`,
    )
    emitDenyTrace(ctx, toolName, meta, null, null, denial)
    return denial
  }
}

function isGuardToolsService(value: unknown): value is Pick<HostToolsServiceLike, 'guard'> {
  if (!isRecord(value)) return false
  const candidate = value as Partial<HostToolsServiceLike>
  return typeof candidate.guard === 'function'
}

function resolveGuardToolsService(
  ctx: HostRoleGuardContext | null | undefined,
): Pick<HostToolsServiceLike, 'guard'> | null {
  const fromGet = hostService(ctx, 'tools')
  if (isGuardToolsService(fromGet)) return fromGet
  if (isRecord(ctx) && typeof ctx.get !== 'function' && isGuardToolsService(ctx.tools)) {
    return ctx.tools
  }
  return null
}

/** Release a panelist's verdict reservation when a tool write failed before creating the file. */
export function releasePanelistVerdictOnFailure(
  ownedVerdicts: Map<string, string>,
  sessionId: string | null | undefined,
  caseDirs: string | readonly string[] | null | undefined,
  relOrTarget: string | null | undefined,
): boolean {
  const ownerKey = sessionId ?? ANONYMOUS_PANELIST_KEY
  const reserved = ownedVerdicts.get(ownerKey)
  if (!reserved) return false
  if (typeof relOrTarget !== 'string' || relOrTarget === '') return false
  if (canonicalPath(relOrTarget) !== reserved) return false
  const dirs = typeof caseDirs === 'string'
    ? [caseDirs]
    : Array.isArray(caseDirs) ? caseDirs : []
  for (const caseDir of dirs) {
    if (typeof caseDir !== 'string' || caseDir === '') continue
    const rel = path.relative(canonicalPath(caseDir), reserved).replaceAll('\\', '/')
    if (rel && !rel.startsWith('..') && caseFiles(caseDir).exists(rel)) return false
  }
  return ownedVerdicts.delete(ownerKey)
}

/**
 * Mount the unified monotonic `ctx.tools.guard()` fence on DSH `ToolsService`,
 * returning an idempotent disposer for clean plugin-fiber teardown.
 */
export function installHostToolGuards(ctx: HostRoleGuardContext): () => void {
  const tools = resolveGuardToolsService(ctx)
  if (!tools) return () => {}
  const ownedVerdicts = new Map<string, string>()
  const disposeGuard = tools.guard(execution => evaluateHostToolGuard(ctx, execution, ownedVerdicts))
  const maybeOn = isRecord(ctx) && typeof ctx.on === 'function'
    ? (ctx.on as (event: string, listener: (exec: unknown, result: unknown) => void) => unknown)
    : null
  const offResult = maybeOn?.('tools/result', (exec, result) => {
    if (!isRecord(result) || result.isError !== true || !isRecord(exec)) return
    const toolName = typeof exec.name === 'string' ? exec.name : ''
    if (!WRITE_TOOLS.has(toolName) && toolName !== 'str_replace_editor') return
    if (toolName === 'str_replace_editor' && isRecord(exec.arguments) && exec.arguments.command === 'view') return
    const meta = sessionMetaOf(exec.agent)
    const ownerKey = meta.sessionId ?? ANONYMOUS_PANELIST_KEY
    const reserved = ownedVerdicts.get(ownerKey)
    if (!reserved) return
    const scope = fenceScopeOf(ctx, exec.agent)
    const baseDir = effectiveWorkingDirOf(ctx, exec.agent) ?? scope.run ?? scope.workspace ?? scope.cases[0] ?? ''
    const rawPaths = argPathsOf(toolName, exec.arguments)
    const matchingTarget = rawPaths
      .map(raw => canonicalPath(baseDir !== '' ? path.resolve(baseDir, expandHome(raw)) : path.resolve(expandHome(raw))))
      .find(target => target === reserved)
    if (!matchingTarget) return
    const caseDirs = scope.run ? [scope.run, ...scope.cases] : scope.cases
    releasePanelistVerdictOnFailure(ownedVerdicts, meta.sessionId, caseDirs, matchingTarget)
  })
  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    ownedVerdicts.clear()
    if (typeof offResult === 'function') (offResult as () => void)()
    disposeGuard()
  }
}
