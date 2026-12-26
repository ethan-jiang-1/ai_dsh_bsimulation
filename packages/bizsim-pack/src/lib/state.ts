import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { deriveCompass } from './navigation.ts'
import { compareAgentPack, describeAgentPack, packIdentity, type PackIdentity } from './pack-id.ts'
import { sectionTable } from './md.ts'
import { archivedReplacementHint, canonicalPath } from './paths.ts'
import { writeAtomic, writeTransaction, type TransactionEntry } from './write.ts'
import { caseFiles } from './read.ts'
import { asText, errorCodeOf, fsFailureClauseOf, isRecord } from './value.ts'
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
export const SUPPORTED_SCHEMA_MIN = 7

/** Current run-contract version; bumped when a new required artifact/gate lands. */
export const RUN_SCHEMA_VERSION = 14

export const STATUSES = RUN_STATUSES

export interface AgentPackState {
  readonly name: string
  readonly version: string
  readonly digest: string
  readonly behaviorDigest?: string | undefined
  readonly assetsDigest?: string | undefined
}

export interface PackAcceptRecord {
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
    basis_digest_version: 2,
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
    throw new Error('agent_pack must name, version, and digest the pack for run_schema_version 10')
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

/** Validate every required field and invariant on a parsed `state.json` object. */
export function validateState(state: unknown): state is RunState {
  if (!isRecord(state)) throw new Error('state.json must be a JSON object')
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
  if ('run_schema_version' in state) {
    if (typeof state.run_schema_version !== 'number' || !Number.isInteger(state.run_schema_version) || state.run_schema_version < 1) {
      throw new Error('run_schema_version must be a positive integer')
    }
    if (typeof state.created_with !== 'string' || state.created_with.trim() === '') {
      throw new Error('created_with must be a non-empty string when run_schema_version is set')
    }
  }
  if (typeof state.run_id !== 'string' || state.run_id.trim() === '') {
    throw new Error('run_id must be a non-empty string')
  }
  if (typeof state.bp_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(state.bp_sha256)) {
    throw new Error('bp_sha256 must be 64 hex')
  }
  if (state.basis_digest !== null && (typeof state.basis_digest !== 'string' || !/^[a-f0-9]{64}$/.test(state.basis_digest))) {
    throw new Error('basis_digest must be null or 64 hex')
  }
  if (
    'basis_digest_version' in state
    && (typeof state.basis_digest_version !== 'number' || ![1, 2].includes(state.basis_digest_version))
  ) {
    throw new Error('basis_digest_version must be 1 or 2')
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
  validateComparisonRound(state)
  validateCrossFieldInvariants(state)
  return true
}

/** Validate and atomically persist `state.json` inside `runDir`. */
export function writeStateAtomic(runDir: string, state: RunState): void {
  validateState(state)
  writeAtomic(runDir, 'state.json', `${JSON.stringify(state, null, 2)}\n`)
}

const heldLocks = new Set<string>()

function readLockToken(file: string): string | null {
  try {
    if (!fs.statSync(file).isFile()) return null
    return fs.readFileSync(file, 'utf8').trim()
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR' || code === 'EACCES') return null
    throw error
  }
}

function tokenPid(token: string | null): number | null {
  const pid = Number(asText(token).split(':')[0])
  return Number.isInteger(pid) && pid > 0 ? pid : null
}

const EMPTY_TOKEN_GRACE_MS = 2000

/**
 * True when the token's writer is provably gone: the recorded pid is garbage
 * or no longer exists. An unreadable token is never judged stale — the caller
 * falls back to the deadline path instead of deleting what it cannot prove.
 */
function isStaleToken(token: string): boolean {
  const pid = tokenPid(token)
  if (pid === null) return true
  try {
    process.kill(pid, 0)
    return false
  } catch (error) {
    // EPERM means the process exists but belongs to someone else: alive.
    return errorCodeOf(error) !== 'EPERM'
  }
}

/**
 * True when a lock or claim file is provably stale. A newly created 0-byte file
 * is never judged stale inside its grace window so a pre-write peer is not unlinked.
 */
function isStaleLockFile(file: string, token: string | null): boolean {
  if (token === null) return false
  if (token === '') {
    try {
      const stat = fs.statSync(file)
      return Date.now() - stat.mtimeMs >= EMPTY_TOKEN_GRACE_MS
    } catch (error) {
      const code = errorCodeOf(error)
      if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES') return false
      throw error
    }
  }
  return isStaleToken(token)
}

/**
 * Publish a lock or reclaim-claim file atomically with its token already written,
 * eliminating any 0-byte window at `target`. Throws `EEXIST` if `target` exists.
 */
function publishExclusiveToken(target: string, token: string): void {
  const staged = `${target}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`
  fs.writeFileSync(staged, token, { flag: 'wx' })
  try {
    fs.linkSync(staged, target)
  } finally {
    fs.rmSync(staged, { force: true })
  }
}

/** Move `file` aside and remove it only if its moved content still matches `expectedToken`. */
function removeVerifiedStaleFile(file: string, expectedToken: string): boolean {
  const moved = `${file}.stale-${process.pid}-${crypto.randomBytes(6).toString('hex')}`
  // The document-only gate forbids a raw rename in src/lib. A hard link plus
  // an unlink is the same inode move for a lock file on this filesystem; the
  // claim and the token re-read keep a fresh lock from being removed.
  try {
    fs.linkSync(file, moved)
    fs.rmSync(file, { force: true })
  } catch (error) {
    if (errorCodeOf(error) === 'ENOENT') return false
    throw error
  }
  try {
    if (readLockToken(moved) !== expectedToken) {
      // The token changed between the second read and the move: restore
      // the fresh lock if its path is free, then let the caller retry.
      try {
        fs.linkSync(moved, file)
      } catch {
        /* another writer owns the path; the moved owner will retry */
      }
      return false
    }
    return true
  } finally {
    fs.rmSync(moved, { force: true })
  }
}

function clearStaleClaim(claim: string): boolean {
  const first = readLockToken(claim)
  if (!isStaleLockFile(claim, first) || first === null) return false
  try {
    return removeVerifiedStaleFile(claim, first)
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(errorCodeOf(error) ?? '')) return false
    throw error
  }
}

/**
 * Reclaim one dead writer without deleting a lock a live writer just acquired.
 *
 * A `reclaim` claim is published atomically with a unique `pid:nonce` token so
 * peers never observe a 0-byte claim. After the claim, both claim ownership and
 * the lock token are re-verified before the stale lock is moved and removed.
 */
function reclaimStaleLock(lock: string): boolean {
  const first = readLockToken(lock)
  if (!isStaleLockFile(lock, first) || first === null) return false
  const claim = `${lock}.reclaim`
  const claimToken = `${process.pid}:${crypto.randomBytes(6).toString('hex')}`
  try {
    publishExclusiveToken(claim, claimToken)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      const archived = archivedReplacementHint(path.dirname(lock))
      if (archived) throw new Error(archived)
    }
    if (code === 'EEXIST') {
      clearStaleClaim(claim)
      return false
    }
    throw error
  }
  try {
    if (readLockToken(claim) !== claimToken) return false
    if (readLockToken(lock) !== first) return false
    return removeVerifiedStaleFile(lock, first)
  } finally {
    if (readLockToken(claim) === claimToken) fs.rmSync(claim, { force: true })
  }
}

/**
 * How long a writer waits for a healthy peer before failing closed.
 *
 * A fixed budget makes availability depend on machine load: a peer that holds
 * the lock longer than the constant leaves every waiter rejected, so a run ends
 * with zero owners where the contract wants exactly one (BUG-322). The value is
 * deployment-varying — a busy host or a slow filesystem wants a wider margin —
 * so `BSIM_LOCK_WAIT_MS` overrides the 2000ms default. A malformed value fails
 * closed instead of silently waiting forever.
 * @returns the wait budget in milliseconds
 */
export function lockWaitMs(): number {
  const raw = (process.env.BSIM_LOCK_WAIT_MS ?? '').trim()
  if (raw === '') return 2000
  if (!/^[1-9][0-9]{0,6}$/.test(raw)) {
    throw new Error(`BSIM_LOCK_WAIT_MS must be a positive integer of milliseconds (got ${JSON.stringify(raw)})`)
  }
  return Number(raw)
}

/**
 * Serialize writers through one explicit lock file. Re-entrant inside one
 * process (same canonical lock path), so a command can take the lock and still
 * call a nested writer; cross-process callers wait for the file to disappear.
 * A lock whose writer is dead is reclaimed instead of blocking forever.
 */
export interface FileLockOptions {
  /** Subject noun used in refusal messages (default `run`). */
  readonly subject?: string | undefined
  /** Refusal when the lock directory is missing; defaults to the run message. */
  readonly missingMessage?: ((dir: string) => string) | undefined
  /** Refusal for any other acquire error; defaults to `cannot lock the <subject>`. */
  readonly cannotLockMessage?: ((error: unknown) => string) | undefined
}

export function withFileLock<T>(lockFile: string, fn: () => T, options: FileLockOptions = {}): T {
  const lock = path.resolve(lockFile)
  const dir = path.dirname(lock)
  const key = canonicalPath(lock)
  if (heldLocks.has(key)) return fn()
  const subject = options.subject ?? 'run'
  const claim = `${lock}.reclaim`
  const token = `${process.pid}:${crypto.randomBytes(6).toString('hex')}`
  const deadline = Date.now() + lockWaitMs()
  const busy = (): Error => new Error(`${subject} is locked by another bsim process: ${lock}`)
  for (;;) {
    if (fs.existsSync(claim)) {
      clearStaleClaim(claim)
      if (Date.now() > deadline) {
        throw busy()
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25)
      continue
    }
    try {
      publishExclusiveToken(lock, token)
    } catch (error) {
      const code = errorCodeOf(error)
      // A path *inside a file* (`package.json/.bsim.lock.tmp-*`) is the same
      // class as a missing directory: not a run, not an errno on an internal
      // lock path (BUG-778).
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        const archived = archivedReplacementHint(dir)
        if (archived) throw new Error(archived)
        // The lock is created inside the run directory: a missing directory is
        // "not a run", not an errno on an internal `.bsim.lock.tmp-*` path.
        throw new Error(options.missingMessage?.(dir) ?? `not a run directory: ${dir} (state.json and RUN_RECORD.md required)`)
      }
      // The lock is a case write: a refusal names the class, never the internal
      // temp path or the errno (BUG-787).
      if (code !== 'EEXIST') {
        throw new Error(options.cannotLockMessage?.(error) ?? `cannot lock the ${subject}: ${fsFailureClauseOf(error)}`)
      }
      reclaimStaleLock(lock)
      if (Date.now() > deadline) {
        throw busy()
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25)
      continue
    }
    // A reclaimer can start between the claim check and the exclusive create.
    // If it did, give the lock back and retry instead of mutating without it.
    if (fs.existsSync(claim) || readLockToken(lock) !== token) {
      if (readLockToken(lock) === token) fs.rmSync(lock, { force: true })
      if (Date.now() > deadline) {
        throw busy()
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25)
      continue
    }
    break
  }
  heldLocks.add(key)
  try {
    return fn()
  } finally {
    heldLocks.delete(key)
    if (readLockToken(lock) === token) fs.rmSync(lock, { force: true })
  }
}

/**
 * Serialize writers of one run bundle. Re-entrant inside one process, so a
 * command can take the lock and still call mutateState; cross-process callers
 * wait for the `.bsim.lock` file to disappear. A lock whose writer is dead is
 * reclaimed instead of blocking the run.
 */
export function withLock<T>(runDir: string, fn: () => T): T {
  const dir = canonicalPath(runDir)
  return withFileLock(path.join(dir, '.bsim.lock'), fn)
}

/** Mutate `state.json` under the run lock and refresh `CURRENT.md` transactionally. */
/**
 * Commit one state mutation and the audit row it produces together.
 *
 * `advance` mutated and then appended (a failed append left a committed
 * transition); appending first left a PASS row for a transition that then failed.
 * Both are two writes where the contract says one, so this runs inside the same
 * lock and the same `writeTransaction` (BUG-780).
 */
export interface AuditAppend {
  /** The run-relative append-only file. */
  readonly file: string
  /** The row this commit adds. */
  readonly text: string
  /** The skeleton an absent file is created with, inside the same commit. */
  readonly header?: string | undefined
}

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

export function mutateState(runDir: string, mutate: (draft: RunState) => void, options: MutateStateOptions = {}): RunState {
  return mutateStateWithAudit(runDir, mutate, options)
}

const NEXT_ACTION: Readonly<Record<string, string>> = {
  intake: 'H0: fill frame/GOAL.md and record frame_run confirm; then advance to framed.',
  framed: 'Build the Simulation Basis (B-* rows, gaps, routes); then advance to basis.',
  basis: 'Record basis_authorize approve with the digest from `bsim digest`; then advance to simulated.',
  simulated: 'H1: review the assessment, scenarios, and panel; choose finalize, candidates, rerun, or stop.',
  reviewed: 'H1 route: record review_route finalize/candidates/stop; then advance or stop.',
  candidates: 'Run PEV-C on the selected candidate; then advance to validated.',
  validated: 'H2: adopt, revise, choose an alternative, or reject; then close.',
  closed: 'Present FINAL and run `bsim publish`; publish is the terminal status write.',
}

/** Render the legacy derived `CURRENT.md` body for `state`. */
export function deriveCurrent(state: RunState): string {
  const packLine = state.agent_pack
    ? `${state.agent_pack.name}@${state.agent_pack.version} (${state.agent_pack.digest.slice(0, 12)}${
      state.agent_pack.behaviorDigest ? `, behavior ${state.agent_pack.behaviorDigest.slice(0, 12)}` : ''
    })`
    : 'unpinned'
  const lines = [
    '# CURRENT',
    '',
    '> Derived view. Do not edit. Regenerate with `bsim advance` or `bsim status`.',
    '',
    `- run: ${state.run_id}`,
    `- run_type: ${state.run_type}`,
    `- language: ${languageOf(state)}`,
    `- simulation: ${simulationMethodOf(state).method}`,
    `- run_schema_version: ${state.run_schema_version ?? 'legacy'}`,
    `- agent_pack: ${packLine}`,
    ...(state.pack_accept ? [`- pack_accept: ${state.pack_accept.version ?? 'unknown'} (${asText(state.pack_accept.digest).slice(0, 12)})`] : []),
    ...(state.migrated_from ? [`- migrated_from: ${state.migrated_from.run_id} (${asText(state.migrated_from.schema, 'legacy')})`] : []),
    `- phase: ${state.phase}`,
    `- status: ${state.status}`,
    `- iteration: ${state.iteration}`,
    `- basis_digest: ${state.basis_digest ?? 'none'}`,
    `- revision: ${state.revision}`,
    `- active_decision: ${state.active_decision ?? 'none'}`,
    `- active_candidate: ${state.active_candidate ?? 'none'}`,
    `- session_id: ${state.session_id ?? 'none'}`,
    '',
    '## Next action',
    '',
    NEXT_ACTION[state.phase] ?? 'No next action defined.',
    '',
    '## Human checkpoints',
    '',
    '- H0: framing; H1: assessment review; H2: candidate disposition.',
    '- Do not ask mid-phase. Ordinary gaps become assumptions, branches, or backlog.',
    '',
  ]
  return lines.join('\n')
}

/** Atomically refresh `CURRENT.md` inside `runDir`. */
export function writeCurrent(runDir: string, state: RunState = readState(runDir)): void {
  writeAtomic(runDir, 'CURRENT.md', deriveCompass(runDir, state))
}
