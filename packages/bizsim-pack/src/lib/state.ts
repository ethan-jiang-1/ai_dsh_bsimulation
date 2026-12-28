import path from 'node:path'
import crypto from 'node:crypto'
import { deriveCompass } from './navigation.ts'
import { compareAgentPack, describeAgentPack, packIdentity, type PackIdentity } from './pack-id.ts'
import { sectionTable } from './md.ts'
import { archivedReplacementHint } from './paths.ts'
import {
  lockWaitMs,
  withFileLock,
  withLock,
  writeAtomic,
  writeTransaction,
  type FileLockOptions,
  type TransactionEntry,
} from './write.ts'
import { caseFiles } from './read.ts'
import { asText, errorCodeOf, isRecord } from './value.ts'
import {
  getSharedSimulationMethod,
  resolveSimulationDeclaration,
} from '../shared/methods/registry.ts'
import {
  RUN_PHASES,
  RUN_STATUSES,
  type RunPhase,
  type RunStatus,
  type RunType,
} from '../shared/contracts.ts'
import {
  DEFAULT_SIMULATION_METHOD,
  DEFAULT_SIMULATION_METHOD_VERSION,
  type SimulationMethodDeclaration,
} from '../shared/methods/types.ts'

export const PHASES = RUN_PHASES

export const TRANSITIONS: Readonly<Record<RunPhase, readonly RunPhase[]>> = {
  intake: ['framed'],
  framed: ['basis'],
  basis: ['simulated'],
  simulated: ['reviewed'],
  reviewed: ['candidates', 'closed'],
  candidates: ['validated', 'reviewed'],
  validated: ['closed', 'reviewed'],
  closed: [],
}

export const RUN_TYPES: readonly RunType[] = ['quick_review', 'stress_test', 'decision_review'] as const
export const LANGUAGES = ['zh', 'en'] as const
export const DEFAULT_LANGUAGE = 'zh' as const

export type RunLanguage = (typeof LANGUAGES)[number]
export type { RunPhase, RunStatus, RunType }

/** Oldest case contract version this pack still evaluates and writes. */
export const SUPPORTED_SCHEMA_MIN = 11

/** Current run-contract version; bumped when a new required artifact/gate lands. */
export const RUN_SCHEMA_VERSION = 14

export const STATUSES = RUN_STATUSES

export type PostBasisPhase = 'simulated' | 'reviewed' | 'candidates' | 'validated' | 'closed'

const POST_BASIS_PHASES: ReadonlySet<RunPhase> = new Set<PostBasisPhase>([
  'simulated',
  'reviewed',
  'candidates',
  'validated',
  'closed',
])

export type PostBasisRunState = RunState & {
  readonly phase: PostBasisPhase
  readonly basis_digest: string
}

export type ClosedRunState = RunState & {
  readonly phase: 'closed'
  readonly status: 'closed_unpublished' | 'accepted_working_view'
}

export type BlockedRunState = RunState & {
  readonly status: 'blocked' | 'superseded'
}

/** True once a run has moved past `basis` with a non-empty recorded `basis_digest`. */
export function isPostBasisRunState(state: RunState): state is PostBasisRunState {
  return POST_BASIS_PHASES.has(state.phase)
    && typeof state.basis_digest === 'string'
    && state.basis_digest.trim() !== ''
}

/** True when a run is in `closed` phase with a publishable or published status. */
export function isClosedRunState(state: RunState): state is ClosedRunState {
  return state.phase === 'closed'
    && (state.status === 'closed_unpublished' || state.status === 'accepted_working_view')
}

/** True when a run is blocked or superseded and cannot proceed or publish. */
export function isBlockedRunState(state: RunState): state is BlockedRunState {
  return state.status === 'blocked' || state.status === 'superseded'
}

export interface AgentPackState {
  readonly name: string
  readonly version: string
  readonly digest: string
  readonly behaviorDigest?: string | undefined
  readonly assetsDigest?: string | undefined
}

export interface PackAcceptRecord {
  readonly name?: string | undefined
  readonly version?: string | undefined
  readonly digest: string
  readonly behavior_digest?: string | undefined
  readonly assets_digest?: string | undefined
  readonly accepted_at?: string | undefined
  readonly schema?: number | null | undefined
  readonly at?: string | undefined
  readonly previous_digest?: string | null | undefined
  readonly previous_version?: string | null | undefined
  readonly note?: string | undefined
}

export interface MigratedFromRecord {
  readonly run_id: string
  readonly schema?: number | string | null | undefined
  readonly [key: string]: unknown
}

export type SimulationState = SimulationMethodDeclaration

export interface RunState {
  run_id: string
  run_type: RunType
  language?: RunLanguage | undefined
  run_schema_version?: number | undefined
  simulation?: SimulationState | undefined
  basis_digest_version?: number | undefined
  created_with?: string | undefined
  agent_pack?: AgentPackState | PackIdentity | null | undefined
  pack_accept?: PackAcceptRecord | null | undefined
  migrated_from?: MigratedFromRecord | null | undefined
  phase: RunPhase
  status: RunStatus
  iteration: number
  comparison_round?: number | undefined
  bp_sha256: string
  basis_digest: string | null
  active_decision: string | null
  active_candidate: string | null
  session_id: string | null
  created_at: string
  updated_at: string
  revision: number
  subagents?: readonly unknown[] | undefined
}

export interface NewStateInput {
  readonly runId: string
  readonly runType: string
  readonly bpSha256: string
  readonly language?: unknown
  readonly simulationMethod?: string | undefined
  readonly createdWith?: string | undefined
  readonly agentPack?: PackIdentity | AgentPackState | undefined
  readonly now?: string | undefined
}

export interface MutateStateOptions {
  readonly expect?: ((state: RunState) => boolean) | undefined
  readonly staleMessage?: string | undefined
  /** Explicit opt-out solely for pack-acceptance recovery (`pack-accept.ts`). */
  readonly allowPackMismatch?: boolean | undefined
}

/** Schema version declared inside `RUN_RECORD.md`, or null when absent. */
export function recordSchemaVersionOf(runDir: string): number | null {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'RUN_RECORD.md')
  if (!files.exists(file)) return null
  const table = sectionTable(files.read(file), 'Identity')
  const matches = (table?.data ?? []).filter(cells => cells[0] === 'run_schema_version')
  if (matches.length !== 1) return null
  const raw = (matches[0]?.[1] ?? '').trim()
  if (!/^[1-9]\d*$/.test(raw)) return null
  const version = Number(raw)
  return Number.isSafeInteger(version) ? version : null
}

/** Effective schema version from `state.json`, falling back to `RUN_RECORD.md`. */
export function effectiveStateSchemaVersion(runDir: string, state: RunState): number | null {
  return typeof state.run_schema_version === 'number' && Number.isInteger(state.run_schema_version)
    ? state.run_schema_version
    : recordSchemaVersionOf(runDir)
}

/** True when `version` is within the supported schema range (or unversioned legacy). */
export function isSupportedSchemaVersion(version: unknown): boolean {
  if (typeof version !== 'number' || !Number.isInteger(version)) return true
  return version >= SUPPORTED_SCHEMA_MIN && version <= RUN_SCHEMA_VERSION
}

/** Human-readable supported run schema range string. */
export function describeSupportedSchemaRange(): string {
  return `v${SUPPORTED_SCHEMA_MIN}..v${RUN_SCHEMA_VERSION}`
}

/** Build the canonical error message for a case schema outside the supported range. */
export function unsupportedSchemaError(version: unknown): string {
  return (
    `case schema v${String(version)} is outside this pack's supported range ${describeSupportedSchemaRange()}; `
    + 'install a pack that supports it or migrate the case'
  )
}

/** Throw when a case's schema is outside the supported range or its `agent_pack` mismatches. */
export function assertAgentPackCompat(
  runDir: string,
  state: RunState,
  options: { readonly allowPackMismatch?: boolean | undefined } = {},
): ReturnType<typeof compareAgentPack> {
  const version = effectiveStateSchemaVersion(runDir, state)
  if (!isSupportedSchemaVersion(version)) {
    throw new Error(unsupportedSchemaError(version))
  }
  const result = compareAgentPack(state.agent_pack, undefined, state.pack_accept)
  if (result.status === 'mismatch' && options.allowPackMismatch !== true) {
    throw new Error(describeAgentPack(result) ?? 'agent pack mismatch')
  }
  return result
}

/**
 * Acquire the run lock, read `state.json`, and enforce `assertAgentPackCompat`
 * inside the lock so writers have zero TOCTOU gap and cannot forget the guard.
 * `allowPackMismatch` relaxes same-schema digest mismatches only; schema range stays enforced.
 */
export function withGuardedCaseLock<T>(
  runDir: string,
  fn: (state: RunState) => T,
  options: { readonly allowPackMismatch?: boolean | undefined } = {},
): T {
  return withLock(runDir, () => {
    const state = readState(runDir)
    assertAgentPackCompat(runDir, state, options)
    return fn(state)
  })
}

/** Reject a delivery language outside the two supported values. */
export function assertLanguage(value: unknown): RunLanguage {
  if (typeof value !== 'string' || !(LANGUAGES as readonly string[]).includes(value)) {
    throw new Error(`invalid language: ${asText(value)}; expected ${LANGUAGES.join('|')}`)
  }
  return value as RunLanguage
}

/** A case without a recorded language is Chinese; legacy runs stay readable. */
export function languageOf(state: { readonly language?: unknown } | null | undefined): RunLanguage {
  const lang = state?.language
  return typeof lang === 'string' && (LANGUAGES as readonly string[]).includes(lang)
    ? (lang as RunLanguage)
    : DEFAULT_LANGUAGE
}

/** Reject a missing or invalid `simulation` declaration on a case state object. */
export function assertSimulationMethod(value: unknown): SimulationState {
  if (!isRecord(value)) {
    throw new Error('simulation must be an object with { method, method_version }')
  }
  return resolveSimulationDeclaration(value)
}

/**
 * Resolve the case's declared simulation method read-only.
 * Legacy `v7..v11` states omitting `simulation` fall back to `{ method: 'what-if', method_version: 1 }`
 * without rewriting `state.json` (`R-028`).
 */
export function simulationMethodOf(state: { readonly simulation?: unknown } | null | undefined): SimulationState {
  if (!state || state.simulation === undefined) {
    return { method: DEFAULT_SIMULATION_METHOD, method_version: DEFAULT_SIMULATION_METHOD_VERSION }
  }
  return assertSimulationMethod(state.simulation)
}

function isAgentPack(value: unknown): boolean {
  return isRecord(value)
    && typeof value.name === 'string' && value.name !== ''
    && typeof value.version === 'string' && value.version !== ''
    && typeof value.digest === 'string' && /^[a-f0-9]{64}$/.test(value.digest)
}

/** Return the current UTC timestamp in ISO-8601 format. */
export function nowIso(): string {
  return new Date().toISOString()
}

/** Compute the lowercase hex SHA-256 digest of a UTF-8 string or byte buffer. */
export function sha256(text: string | Uint8Array): string {
  const hash = crypto.createHash('sha256')
  if (typeof text === 'string') return hash.update(text, 'utf8').digest('hex')
  return hash.update(text).digest('hex')
}

/** Return true when advancing from `from` directly to `to` is allowed. */
export function isTransitionAllowed(from: string, to: string): boolean {
  const allowed = (TRANSITIONS as Readonly<Record<string, readonly string[]>>)[from]
  return Boolean(allowed?.includes(to))
}

/** Build a fresh intake `RunState` record ready for atomic persistence. */
export function newState({
  runId,
  runType,
  bpSha256,
  language = DEFAULT_LANGUAGE,
  simulationMethod = DEFAULT_SIMULATION_METHOD,
  createdWith = 'unknown',
  agentPack = packIdentity(),
  now = nowIso(),
}: NewStateInput): RunState {
  if (!(RUN_TYPES as readonly string[]).includes(runType)) {
    throw new Error(`invalid run type: ${runType}`)
  }
  const typedRunType = runType as RunType
  const deliveryLanguage = assertLanguage(language)
  const methodSpec = getSharedSimulationMethod(simulationMethod)
  return {
    run_id: runId,
    run_type: typedRunType,
    language: deliveryLanguage,
    run_schema_version: RUN_SCHEMA_VERSION,
    simulation: { method: methodSpec.id, method_version: methodSpec.version },
    basis_digest_version: 3,
    created_with: createdWith,
    agent_pack: agentPack,
    pack_accept: null,
    migrated_from: null,
    phase: 'intake',
    status: 'draft_by_agent',
    iteration: 0,
    bp_sha256: bpSha256,
    basis_digest: null,
    active_decision: null,
    active_candidate: null,
    session_id: null,
    created_at: now,
    updated_at: now,
    revision: 0,
  }
}

function statePath(runDir: string): string {
  return path.join(runDir, 'state.json')
}

/** Read, parse, and validate `state.json` from a contained run directory. */
export function readState(runDir: string): RunState {
  const file = statePath(runDir)
  const files = caseFiles(runDir)
  if (!files.exists(file)) {
    const archived = archivedReplacementHint(runDir)
    if (archived) throw new Error(archived)
    throw new Error('state.json is missing')
  }
  let raw: string
  try {
    raw = files.read(file)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      const archived = archivedReplacementHint(runDir)
      if (archived) throw new Error(archived)
      throw new Error('state.json is missing')
    }
    throw error
  }
  let state: unknown
  try {
    state = JSON.parse(raw)
  } catch {
    // Name the artifact and the class: a raw `Unexpected end of JSON input`
    // says nothing about which file or what to do (BUG-778).
    throw new Error('state.json is not valid JSON')
  }
  if (!validateState(state)) throw new Error('state.json must be valid')
  return state
}

function validateLanguageAndSimulation(state: Record<string, unknown>): void {
  if ('language' in state && (typeof state.language !== 'string' || !(LANGUAGES as readonly string[]).includes(state.language))) {
    throw new Error(`invalid language: ${asText(state.language)}; expected ${LANGUAGES.join('|')}`)
  }
  const requiresSimulation = typeof state.run_schema_version === 'number' && state.run_schema_version >= 12
  if (requiresSimulation && (state.simulation === undefined || state.simulation === null)) {
    throw new Error(`simulation is required for run_schema_version ${asText(state.run_schema_version)}`)
  }
  if ('simulation' in state && state.simulation !== undefined) {
    assertSimulationMethod(state.simulation)
  }
}

function validatePackAndMigration(state: Record<string, unknown>): void {
  if (state.agent_pack !== null && state.agent_pack !== undefined && !isAgentPack(state.agent_pack)) {
    // A present agent_pack is an identity tuple at every schema: legacy v9 was
    // the hole that let non-string name/version reach describeAgentPack.
    throw new Error('agent_pack must name, version, and digest the pack')
  }
  if (typeof state.run_schema_version === 'number' && state.run_schema_version >= 10 && !isAgentPack(state.agent_pack)) {
    throw new Error(`agent_pack must name, version, and digest the pack for run_schema_version ${asText(state.run_schema_version)}`)
  }
  if (isRecord(state.agent_pack)) {
    for (const key of ['behaviorDigest', 'assetsDigest']) {
      const value = state.agent_pack[key]
      if (value !== undefined && (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value))) {
        throw new Error(`agent_pack.${key} must be 64 hex when present`)
      }
    }
  }
  if (state.pack_accept !== null && state.pack_accept !== undefined) {
    if (!isRecord(state.pack_accept) || typeof state.pack_accept.digest !== 'string' || !/^[a-f0-9]{64}$/.test(state.pack_accept.digest)) {
      throw new Error('pack_accept must be null or carry a 64-hex digest')
    }
  }
  if (state.migrated_from !== null && state.migrated_from !== undefined) {
    if (!isRecord(state.migrated_from) || typeof state.migrated_from.run_id !== 'string') {
      throw new Error('migrated_from must be null or name the source run_id')
    }
  }
}

function validateCrossFieldInvariants(state: Record<string, unknown>): void {
  if (
    (state.status === 'closed_unpublished' || state.status === 'accepted_working_view')
    && state.phase !== 'closed'
  ) {
    throw new Error(`invalid state combination: status "${asText(state.status)}" requires phase "closed" (got "${asText(state.phase)}")`)
  }
  if ((state.phase === 'intake' || state.phase === 'framed') && state.active_candidate !== null) {
    throw new Error(`invalid state combination: phase "${asText(state.phase)}" cannot carry active_candidate "${asText(state.active_candidate)}"`)
  }
}

/** Validate the optional positive-integer comparison round. */
function validateComparisonRound(state: Record<string, unknown>): void {
  if (!('comparison_round' in state) || state.comparison_round === undefined) return
  if (typeof state.comparison_round !== 'number' || !Number.isInteger(state.comparison_round) || state.comparison_round < 0) {
    throw new Error('comparison_round must be a non-negative integer when set')
  }
}

function validateStateEnvelope(state: Record<string, unknown>): boolean {
  // Phase 1: validate envelope version and run_id before version-specific enums
  // so retired (<MIN) and future (>CURRENT) bundles are classified cleanly.
  if ('run_schema_version' in state) {
    if (typeof state.run_schema_version !== 'number' || !Number.isInteger(state.run_schema_version) || state.run_schema_version < 1) {
      throw new Error('run_schema_version must be a positive integer')
    }
  }
  if (typeof state.run_id !== 'string' || state.run_id.trim() === '') {
    throw new Error('run_id must be a non-empty string')
  }
  // Phase 2: out-of-range schema versions preserve their envelope for compat callers.
  if (typeof state.run_schema_version === 'number' && !isSupportedSchemaVersion(state.run_schema_version)) {
    if (state.agent_pack !== null && state.agent_pack !== undefined && !isRecord(state.agent_pack)) {
      throw new Error('agent_pack must be a JSON object when present')
    }
    return false
  }
  return true
}

function validateStateScalars(state: Record<string, unknown>): void {
  if ('run_schema_version' in state) {
    if (typeof state.created_with !== 'string' || state.created_with.trim() === '') {
      throw new Error('created_with must be a non-empty string when run_schema_version is set')
    }
  }
  if (typeof state.bp_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(state.bp_sha256)) {
    throw new Error('bp_sha256 must be 64 hex')
  }
  if (state.basis_digest !== null && (typeof state.basis_digest !== 'string' || !/^[a-f0-9]{64}$/.test(state.basis_digest))) {
    throw new Error('basis_digest must be null or 64 hex')
  }
  if (
    'basis_digest_version' in state
    && (typeof state.basis_digest_version !== 'number' || ![1, 2, 3].includes(state.basis_digest_version))
  ) {
    throw new Error('basis_digest_version must be 1, 2, or 3')
  }
  for (const key of ['active_decision', 'active_candidate', 'session_id']) {
    if (state[key] !== null && typeof state[key] !== 'string') {
      throw new Error(`${key} must be a string or null`)
    }
  }
  if (typeof state.session_id === 'string' && !/^session-[A-Za-z0-9-]+$/.test(state.session_id)) {
    throw new Error('session_id must be a session-* identifier')
  }
  for (const key of ['created_at', 'updated_at']) {
    const val = state[key]
    if (typeof val !== 'string' || Number.isNaN(Date.parse(val))) {
      throw new Error(`${key} must be an ISO-8601 timestamp`)
    }
  }
  if (typeof state.iteration !== 'number' || !Number.isInteger(state.iteration) || state.iteration < 0) {
    throw new Error('iteration must be a non-negative integer')
  }
  if (typeof state.revision !== 'number' || !Number.isInteger(state.revision) || state.revision < 0) {
    throw new Error('revision must be a non-negative integer')
  }
}

/** Validate every required field and invariant on a parsed `state.json` object. */
export function validateState(state: unknown): state is RunState {
  if (!isRecord(state)) throw new Error('state.json must be a JSON object')
  if (!validateStateEnvelope(state)) return true
  const required = [
    'run_id',
    'run_type',
    'phase',
    'status',
    'iteration',
    'bp_sha256',
    'basis_digest',
    'active_decision',
    'active_candidate',
    'session_id',
    'created_at',
    'updated_at',
    'revision',
  ]
  for (const key of required) {
    if (!(key in state)) throw new Error(`state.json missing field: ${key}`)
  }
  if (typeof state.phase !== 'string' || !(PHASES as readonly string[]).includes(state.phase)) {
    throw new Error(`invalid phase: ${asText(state.phase)}`)
  }
  if (typeof state.run_type !== 'string' || !(RUN_TYPES as readonly string[]).includes(state.run_type)) {
    throw new Error(`invalid run_type: ${asText(state.run_type)}`)
  }
  if (typeof state.status !== 'string' || !(STATUSES as readonly string[]).includes(state.status)) {
    throw new Error(`invalid status: ${asText(state.status)}`)
  }
  validateLanguageAndSimulation(state)
  validatePackAndMigration(state)
  validateStateScalars(state)
  validateComparisonRound(state)
  validateCrossFieldInvariants(state)
  return true
}

/** Validate and atomically persist `state.json` inside `runDir`. */
export function writeStateAtomic(runDir: string, state: RunState): void {
  validateState(state)
  writeAtomic(runDir, 'state.json', `${JSON.stringify(state, null, 2)}\n`)
}

export { lockWaitMs, withFileLock, withLock, type FileLockOptions }

/**
 * Commit one state mutation and the audit row it produces together.
 *
 * `advance` mutated and then appended (a failed append left a committed
 * transition); appending first left a PASS row for a transition that then failed.
 * Both are two writes where the contract says one, so this runs inside the same
 * lock and the same `writeTransaction` (BUG-780).
 */
export function mutateStateWithAudit(
  runDir: string,
  mutate: (draft: RunState) => void,
  options: MutateStateOptions & {
    /** A run-relative file whose full text must land in the same transaction. */
    readonly append?: AuditAppend | undefined
    /** Every append this commit carries, for a command with more than one ledger. */
    readonly appends?: readonly AuditAppend[] | undefined
    /** Whole documents (a mirror, a derived view) that must land with the state. */
    readonly entries?: readonly TransactionEntry[] | undefined
    /** The decision this append commits, so the compass renders the post-commit world. */
    readonly pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | undefined
  } = {},
): RunState {
  return withLock(runDir, () => {
    const state = readState(runDir)
    assertAgentPackCompat(runDir, state, options)
    // A writer that decided on an earlier snapshot can refuse instead of
    // mutating or validating stale state after another writer committed.
    if (typeof options.expect === 'function' && !options.expect(state)) {
      throw new Error(options.staleMessage ?? `run state changed since it was read (revision ${state.revision}); reread and retry`)
    }
    const next = { ...state }
    mutate(next)
    next.updated_at = nowIso()
    next.revision = state.revision + 1
    validateState(next)
    const compass = deriveCompass(runDir, next, options.pending ?? null)
    const entries: TransactionEntry[] = [
      { file: 'state.json', text: `${JSON.stringify(next, null, 2)}\n` },
      { file: 'CURRENT.md', text: compass },
    ]
    const appends = [...(options.append ? [options.append] : []), ...(options.appends ?? [])]
    for (const append of appends) {
      entries.push({ file: append.file, text: append.text, append: true, ...(append.header ? { header: append.header } : {}) })
    }
    for (const entry of options.entries ?? []) entries.push({ file: entry.file, text: entry.text })
    // One file, one entry: a duplicate would rename the same target twice and
    // roll itself back, which is a caller bug, not a commit.
    const seen = new Set<string>()
    for (const entry of entries) {
      if (seen.has(entry.file)) throw new Error(`one commit cannot write ${entry.file} twice`)
      seen.add(entry.file)
    }
    writeTransaction(runDir, entries)
    return next
  })
}

export interface AuditAppend {
  /** The run-relative append-only file. */
  readonly file: string
  /** The row this commit adds. */
  readonly text: string
  /** The skeleton an absent file is created with, inside the same commit. */
  readonly header?: string | undefined
}

/** Mutate `state.json` under the run lock and refresh `CURRENT.md` transactionally. */
export function mutateState(runDir: string, mutate: (draft: RunState) => void, options: MutateStateOptions = {}): RunState {
  return mutateStateWithAudit(runDir, mutate, options)
}

/** Atomically refresh `CURRENT.md` inside `runDir`. */
export function writeCurrent(runDir: string, state: RunState = readState(runDir)): void {
  writeAtomic(runDir, 'CURRENT.md', deriveCompass(runDir, state))
}
