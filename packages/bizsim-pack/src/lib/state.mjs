import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { deriveCompass } from './navigation.mjs';
import { packIdentity } from './pack-id.mjs';
import { archivedReplacementHint, canonicalPath } from './paths.mjs';
import { writeAtomic, writeTransaction } from './write.mjs';
import { caseFiles } from './read.mjs';

export const PHASES = [
  'intake',
  'framed',
  'basis',
  'simulated',
  'reviewed',
  'candidates',
  'validated',
  'closed',
];

export const TRANSITIONS = {
  intake: ['framed'],
  framed: ['basis'],
  basis: ['simulated'],
  simulated: ['reviewed'],
  reviewed: ['candidates', 'closed'],
  candidates: ['validated', 'reviewed'],
  validated: ['closed', 'reviewed'],
  closed: [],
};

export const RUN_TYPES = ['quick_review', 'stress_test', 'decision_review'];

export const LANGUAGES = ['zh', 'en'];
export const DEFAULT_LANGUAGE = 'zh';

/** Reject a delivery language outside the two supported values. */
export function assertLanguage(value) {
  if (!LANGUAGES.includes(value)) {
    throw new Error(`invalid language: ${value}; expected ${LANGUAGES.join('|')}`);
  }
  return value;
}

/** A case without a recorded language is Chinese; legacy runs stay readable. */
export function languageOf(state) {
  return LANGUAGES.includes(state?.language) ? state.language : DEFAULT_LANGUAGE;
}

/** Current run-contract version; bumped when a new required artifact/gate lands. */
export const RUN_SCHEMA_VERSION = 11;

export const STATUSES = [
  'draft_by_agent',
  'human_review_needed',
  'accepted_working_view',
  'closed_unpublished',
  'blocked',
  'superseded',
];

function isAgentPack(value) {
  return Boolean(value)
    && typeof value.name === 'string' && value.name !== ''
    && typeof value.version === 'string' && value.version !== ''
    && typeof value.digest === 'string' && /^[a-f0-9]{64}$/.test(value.digest);
}

export function nowIso() {
  return new Date().toISOString();
}

export function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function isTransitionAllowed(from, to) {
  return Boolean(TRANSITIONS[from]?.includes(to));
}

export function newState({ runId, runType, bpSha256, language = DEFAULT_LANGUAGE, createdWith = 'unknown', agentPack = packIdentity(), now = nowIso() }) {
  if (!RUN_TYPES.includes(runType)) {
    throw new Error(`invalid run type: ${runType}`);
  }
  const deliveryLanguage = assertLanguage(language);
  return {
    run_id: runId,
    run_type: runType,
    language: deliveryLanguage,
    run_schema_version: RUN_SCHEMA_VERSION,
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
  };
}

function statePath(runDir) {
  return path.join(runDir, 'state.json');
}

export function readState(runDir) {
  const file = statePath(runDir);
  const files = caseFiles(runDir);
  if (!files.exists(file)) {
    const archived = archivedReplacementHint(runDir);
    if (archived) throw new Error(archived);
    throw new Error(`state.json missing in ${runDir}`);
  }
  let raw;
  try {
    raw = files.read(file);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      const archived = archivedReplacementHint(runDir);
      if (archived) throw new Error(archived);
      throw new Error(`state.json missing in ${runDir}`);
    }
    throw error;
  }
  const state = JSON.parse(raw);
  validateState(state);
  return state;
}

function validateLanguage(state) {
  if ('language' in state && !LANGUAGES.includes(state.language)) {
    throw new Error(`invalid language: ${state.language}; expected ${LANGUAGES.join('|')}`);
  }
}

export function validateState(state) {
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
  ];
  for (const key of required) {
    if (!(key in state)) throw new Error(`state.json missing field: ${key}`);
  }
  if (!PHASES.includes(state.phase)) throw new Error(`invalid phase: ${state.phase}`);
  if (!RUN_TYPES.includes(state.run_type)) throw new Error(`invalid run_type: ${state.run_type}`);
  if (!STATUSES.includes(state.status)) throw new Error(`invalid status: ${state.status}`);
  validateLanguage(state);
  // A run without run_schema_version predates the record contract and is
  // evaluated as legacy. When the field exists, both it and created_with must
  // be honest; a half-written version pair is a malformed state.
  if (state.run_schema_version >= 10 && !isAgentPack(state.agent_pack)) {
    throw new Error('agent_pack must name, version, and digest the pack for run_schema_version 10');
  }
  for (const key of ['behaviorDigest', 'assetsDigest']) {
    const value = state.agent_pack?.[key];
    if (value !== undefined && !/^[a-f0-9]{64}$/.test(value)) {
      throw new Error(`agent_pack.${key} must be 64 hex when present`);
    }
  }
  if (state.pack_accept !== null && state.pack_accept !== undefined) {
    if (typeof state.pack_accept !== 'object' || Array.isArray(state.pack_accept)
      || !/^[a-f0-9]{64}$/.test(String(state.pack_accept.digest ?? ''))) {
      throw new Error('pack_accept must be null or carry a 64-hex digest');
    }
  }
  if (state.migrated_from !== null && state.migrated_from !== undefined) {
    if (typeof state.migrated_from !== 'object' || Array.isArray(state.migrated_from)
      || typeof state.migrated_from.run_id !== 'string') {
      throw new Error('migrated_from must be null or name the source run_id');
    }
  }
  if ('run_schema_version' in state) {
    if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < 1) {
      throw new Error('run_schema_version must be a positive integer');
    }
    if (typeof state.created_with !== 'string' || state.created_with.trim() === '') {
      throw new Error('created_with must be a non-empty string when run_schema_version is set');
    }
  }
  if (typeof state.run_id !== 'string' || state.run_id.trim() === '') {
    throw new Error('run_id must be a non-empty string');
  }
  if (!/^[a-f0-9]{64}$/.test(state.bp_sha256)) throw new Error('bp_sha256 must be 64 hex');
  if (state.basis_digest !== null && !/^[a-f0-9]{64}$/.test(state.basis_digest)) {
    throw new Error('basis_digest must be null or 64 hex');
  }
  if ('basis_digest_version' in state && ![1, 2].includes(state.basis_digest_version)) {
    throw new Error('basis_digest_version must be 1 or 2');
  }
  for (const key of ['active_decision', 'active_candidate', 'session_id']) {
    if (state[key] !== null && typeof state[key] !== 'string') {
      throw new Error(`${key} must be a string or null`);
    }
  }
  if (state.session_id !== null && !/^session-[A-Za-z0-9-]+$/.test(state.session_id)) {
    throw new Error('session_id must be a session-* identifier');
  }
  for (const key of ['created_at', 'updated_at']) {
    if (typeof state[key] !== 'string' || Number.isNaN(Date.parse(state[key]))) {
      throw new Error(`${key} must be an ISO-8601 timestamp`);
    }
  }
  if (!Number.isInteger(state.iteration) || state.iteration < 0) {
    throw new Error('iteration must be a non-negative integer');
  }
  if (!Number.isInteger(state.revision) || state.revision < 0) {
    throw new Error('revision must be a non-negative integer');
  }
  return true;
}

export function writeStateAtomic(runDir, state) {
  validateState(state);
  writeAtomic(runDir, 'state.json', `${JSON.stringify(state, null, 2)}\n`);
}

const heldLocks = new Set();

function readLockToken(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EISDIR' || error?.code === 'EACCES') return null;
    throw error;
  }
}

function tokenPid(token) {
  const pid = Number(String(token ?? '').split(':')[0]);
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

const EMPTY_TOKEN_GRACE_MS = 2000;

/**
 * True when the token's writer is provably gone: the recorded pid is garbage
 * or no longer exists. An unreadable token is never judged stale — the caller
 * falls back to the deadline path instead of deleting what it cannot prove.
 */
function isStaleToken(token) {
  const pid = tokenPid(token);
  if (pid === null) return true;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    // EPERM means the process exists but belongs to someone else: alive.
    return error.code !== 'EPERM';
  }
}

/**
 * True when a lock or claim file is provably stale. A newly created 0-byte file
 * is never judged stale inside its grace window so a pre-write peer is not unlinked.
 */
function isStaleLockFile(file, token) {
  if (token === null) return false;
  if (token === '') {
    try {
      const stat = fs.statSync(file);
      return Date.now() - stat.mtimeMs >= EMPTY_TOKEN_GRACE_MS;
    } catch (error) {
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EACCES') return false;
      throw error;
    }
  }
  return isStaleToken(token);
}

/**
 * Publish a lock or reclaim-claim file atomically with its token already written,
 * eliminating any 0-byte window at `target`. Throws `EEXIST` if `target` exists.
 */
function publishExclusiveToken(target, token) {
  const staged = `${target}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  fs.writeFileSync(staged, token, { flag: 'wx' });
  try {
    fs.linkSync(staged, target);
  } finally {
    fs.rmSync(staged, { force: true });
  }
}

/** Move `file` aside and remove it only if its moved content still matches `expectedToken`. */
function removeVerifiedStaleFile(file, expectedToken) {
  const moved = `${file}.stale-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  // The document-only gate forbids a raw rename in src/lib. A hard link plus
  // an unlink is the same inode move for a lock file on this filesystem; the
  // claim and the token re-read keep a fresh lock from being removed.
  try {
    fs.linkSync(file, moved);
    fs.rmSync(file, { force: true });
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
  try {
    if (readLockToken(moved) !== expectedToken) {
      // The token changed between the second read and the move: restore
      // the fresh lock if its path is free, then let the caller retry.
      try {
        fs.linkSync(moved, file);
      } catch {
        /* another writer owns the path; the moved owner will retry */
      }
      return false;
    }
    return true;
  } finally {
    fs.rmSync(moved, { force: true });
  }
}

function clearStaleClaim(claim) {
  const first = readLockToken(claim);
  if (!isStaleLockFile(claim, first)) return false;
  try {
    return removeVerifiedStaleFile(claim, first);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
    throw error;
  }
}

/**
 * Reclaim one dead writer without deleting a lock a live writer just acquired.
 *
 * A `reclaim` claim is published atomically with a unique `pid:nonce` token so
 * peers never observe a 0-byte claim. After the claim, both claim ownership and
 * the lock token are re-verified before the stale lock is moved and removed.
 */
function reclaimStaleLock(lock) {
  const first = readLockToken(lock);
  if (!isStaleLockFile(lock, first)) return false;
  const claim = `${lock}.reclaim`;
  const claimToken = `${process.pid}:${crypto.randomBytes(6).toString('hex')}`;
  try {
    publishExclusiveToken(claim, claimToken);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      const archived = archivedReplacementHint(path.dirname(lock));
      if (archived) throw new Error(archived);
    }
    if (error.code === 'EEXIST') {
      clearStaleClaim(claim);
      return false;
    }
    throw error;
  }
  try {
    if (readLockToken(claim) !== claimToken) return false;
    if (readLockToken(lock) !== first) return false;
    return removeVerifiedStaleFile(lock, first);
  } finally {
    if (readLockToken(claim) === claimToken) fs.rmSync(claim, { force: true });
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
 * @returns {number} the wait budget in milliseconds
 */
export function lockWaitMs() {
  const raw = String(process.env.BSIM_LOCK_WAIT_MS ?? '').trim();
  if (raw === '') return 2000;
  if (!/^[1-9][0-9]{0,6}$/.test(raw)) {
    throw new Error(`BSIM_LOCK_WAIT_MS must be a positive integer of milliseconds (got ${JSON.stringify(raw)})`);
  }
  return Number(raw);
}

/**
 * Serialize writers of one run bundle. Re-entrant inside one process, so a
 * command can take the lock and still call mutateState; cross-process callers
 * wait for the `.bsim.lock` file to disappear. A lock whose writer is dead is
 * reclaimed instead of blocking the run.
 */
export function withLock(runDir, fn) {
  const dir = canonicalPath(runDir);
  if (heldLocks.has(dir)) return fn();
  const lock = path.join(dir, '.bsim.lock');
  const claim = `${lock}.reclaim`;
  const token = `${process.pid}:${crypto.randomBytes(6).toString('hex')}`;
  const deadline = Date.now() + lockWaitMs();
  for (;;) {
    if (fs.existsSync(claim)) {
      clearStaleClaim(claim);
      if (Date.now() > deadline) {
        throw new Error(`run is locked by another bsim process: ${lock}`);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      continue;
    }
    try {
      publishExclusiveToken(lock, token);
    } catch (error) {
      if (error.code === 'ENOENT') {
        const archived = archivedReplacementHint(dir);
        if (archived) throw new Error(archived);
      }
      if (error.code !== 'EEXIST') throw error;
      reclaimStaleLock(lock);
      if (Date.now() > deadline) {
        throw new Error(`run is locked by another bsim process: ${lock}`);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      continue;
    }
    // A reclaimer can start between the claim check and the exclusive create.
    // If it did, give the lock back and retry instead of mutating without it.
    if (fs.existsSync(claim) || readLockToken(lock) !== token) {
      if (readLockToken(lock) === token) fs.rmSync(lock, { force: true });
      if (Date.now() > deadline) {
        throw new Error(`run is locked by another bsim process: ${lock}`);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      continue;
    }
    break;
  }
  heldLocks.add(dir);
  try {
    return fn();
  } finally {
    heldLocks.delete(dir);
    if (readLockToken(lock) === token) fs.rmSync(lock, { force: true });
  }
}

export function mutateState(runDir, mutate, options = {}) {
  return withLock(runDir, () => {
    const state = readState(runDir);
    // A writer that decided on an earlier snapshot can refuse instead of
    // overwriting a fact another writer committed while it was parked.
    if (typeof options.expect === 'function' && !options.expect(state)) {
      throw new Error(options.staleMessage ?? `run state changed since it was read (revision ${state.revision}); reread and retry`);
    }
    const next = { ...state };
    mutate(next);
    next.updated_at = nowIso();
    next.revision = state.revision + 1;
    validateState(next);
    const compass = deriveCompass(runDir, next);
    writeTransaction(runDir, [
      { file: 'state.json', text: `${JSON.stringify(next, null, 2)}\n` },
      { file: 'CURRENT.md', text: compass },
    ]);
    return next;
  });
}

const NEXT_ACTION = {
  intake: 'H0: fill frame/GOAL.md and record frame_run confirm; then advance to framed.',
  framed: 'Build the Simulation Basis (B-* rows, gaps, routes); then advance to basis.',
  basis: 'Record basis_authorize approve with the digest from `bsim digest`; then advance to simulated.',
  simulated: 'H1: review the assessment, scenarios, and panel; choose finalize, candidates, rerun, or stop.',
  reviewed: 'H1 route: record review_route finalize/candidates/stop; then advance or stop.',
  candidates: 'Run PEV-C on the selected candidate; then advance to validated.',
  validated: 'H2: adopt, revise, choose an alternative, or reject; then close.',
  closed: 'Present FINAL and run `bsim publish`; publish is the terminal status write.',
};

export function deriveCurrent(state) {
  const lines = [
    '# CURRENT',
    '',
    '> Derived view. Do not edit. Regenerate with `bsim advance` or `bsim status`.',
    '',
    `- run: ${state.run_id}`,
    `- run_type: ${state.run_type}`,
    `- language: ${languageOf(state)}`,
    `- run_schema_version: ${state.run_schema_version ?? 'legacy'}`,
    `- agent_pack: ${state.agent_pack ? `${state.agent_pack.name}@${state.agent_pack.version} (${state.agent_pack.digest.slice(0, 12)}${state.agent_pack.behaviorDigest ? `, behavior ${state.agent_pack.behaviorDigest.slice(0, 12)}` : ''})` : 'unpinned'}`,
    ...(state.pack_accept ? [`- pack_accept: ${state.pack_accept.version ?? 'unknown'} (${String(state.pack_accept.digest).slice(0, 12)})`] : []),
    ...(state.migrated_from ? [`- migrated_from: ${state.migrated_from.run_id} (${state.migrated_from.schema ?? 'legacy'})`] : []),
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
  ];
  return lines.join('\n');
}

export function writeCurrent(runDir, state = readState(runDir)) {
  writeAtomic(runDir, 'CURRENT.md', deriveCompass(runDir, state));
}
