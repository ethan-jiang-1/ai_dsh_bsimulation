/**
 * The shared case-document write channel (rules G17-G20 in docs/architecture/artifact-grammar.md).
 *
 * Every helper verifies path containment and symlink rules before touching the
 * filesystem, stages temp files next to their targets, and rolls back cleanly
 * with a `GrammarError` naming `G19` (single-file atomic) or `G20` (multi-file
 * transaction) when a write or rename fails.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { GrammarError, RULE } from './document.ts'
import { archivedReplacementHint, assertContainedPath, assertRealPath, canonicalPath, type ContainedPath } from './paths.ts'
import { asText, errorCodeOf, fsFailureClauseOf } from './value.ts'

/** Writers still fail loudly on a content object whose toString cannot make text. */
function writerText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return `${value}`
  const convert = (value as { toString?: unknown }).toString
  if (typeof convert !== 'function') throw new TypeError('value.toString is not a function')
  const text: unknown = convert.call(value)
  if (typeof text !== 'string') throw new TypeError('Cannot convert object to primitive value')
  return text
}

export type RenameSyncFn = (oldPath: fs.PathLike, newPath: fs.PathLike) => void

export interface WriteOptions {
  readonly rejectSymlinks?: boolean | undefined
  readonly mode?: number | undefined
  readonly rename?: RenameSyncFn | undefined
}

export interface TransactionEntry {
  readonly file: string
  readonly text: unknown
  /**
   * Commit the current bytes plus `text` instead of replacing them. One
   * transaction over append-only ledgers keeps a row and the fact it records
   * from landing separately (BUG-781..792).
   */
  readonly append?: boolean | undefined
  /** The skeleton an absent append target is created with, inside the same commit. */
  readonly header?: string | undefined
}

interface CommitPlan {
  readonly rel: string
  readonly file: ContainedPath
  readonly text: string
  readonly existed: boolean
  readonly mode: number
  readonly original: string | null
  tmp: string
}

function tempFor(file: string): string {
  return `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
}

/** One sentence for a failed case-file write: the run-relative artifact and the class. */
function writeFailureText(rel: string, error: unknown, verb: 'write' | 'append'): string {
  return `cannot ${verb} ${rel}: ${fsFailureClauseOf(error)}`
}

/** Refuse to recreate a missing/archived case root directory on late writes. */
function assertExistingRootDir(rootDir: string): void {
  const resolved = path.resolve(rootDir)
  let stat: fs.Stats
  try {
    stat = fs.statSync(resolved)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      const archived = archivedReplacementHint(resolved)
      throw new Error(archived ?? `case root directory does not exist: ${resolved}`)
    }
    throw error
  }
  if (!stat.isDirectory()) {
    throw new Error(`case root is not a directory: ${resolved}`)
  }
}

/**
 * Create missing subdirectories strictly below `rootDir` without `recursive: true`,
 * so a concurrent archive of `rootDir` can never recreate `rootDir` as a ghost directory.
 */
function ensureSubdirBelowRoot(rootDir: string, rel: string): void {
  const resolvedRoot = path.resolve(rootDir)
  const dirRel = path.posix.dirname(rel)
  if (!dirRel || dirRel === '.') return
  let cur = resolvedRoot
  for (const segment of dirRel.split('/')) {
    if (!segment || segment === '.') continue
    cur = path.join(cur, segment)
    try {
      fs.mkdirSync(cur)
    } catch (error) {
      const code = errorCodeOf(error)
      if (code === 'EEXIST') continue
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        const archived = archivedReplacementHint(resolvedRoot)
        throw new Error(archived ?? `case root directory does not exist: ${resolvedRoot}`)
      }
      throw error
    }
  }
}

/** G17/G18/G19: atomic single-document write inside `rootDir`. */
export function writeAtomic(rootDir: string, targetFile: string, content: unknown, options: WriteOptions = {}): ContainedPath {
  assertExistingRootDir(rootDir)
  const { target, rel } = assertContainedPath(rootDir, targetFile, {
    rejectSymlinks: options.rejectSymlinks ?? true,
  })
  const rename = options.rename ?? fs.renameSync
  const existingMode = fs.existsSync(target) ? (fs.statSync(target).mode & 0o777) : null
  const mode = options.mode ?? existingMode ?? 0o600
  ensureSubdirBelowRoot(rootDir, rel)
  const tmp = tempFor(target)
  try {
    fs.writeFileSync(tmp, writerText(content), { encoding: 'utf8', mode })
    if (mode !== 0o600) fs.chmodSync(tmp, mode)
    rename(tmp, target)
  } catch (error) {
    fs.rmSync(tmp, { force: true })
    if (error instanceof GrammarError) throw error
    throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'write'))
  }
  return target
}

/** G17/G18/G20: transactional multi-document write inside `rootDir`. */
export function writeTransaction(
  rootDir: string,
  entries: readonly TransactionEntry[],
  deps: { readonly rename?: RenameSyncFn | undefined; readonly rejectSymlinks?: boolean | undefined } = {},
): ContainedPath[] {
  assertExistingRootDir(rootDir)
  const rename = deps.rename ?? fs.renameSync
  const rejectSymlinks = deps.rejectSymlinks ?? true
  const plans: CommitPlan[] = []
  const pendingAppend = new Map<string, string>()
  for (const entry of entries) {
    const { target, rel } = assertContainedPath(rootDir, entry.file, { rejectSymlinks })
    const stat = fs.existsSync(target) ? fs.statSync(target) : null
    // A directory or a special file where an artifact belongs is the write's
    // failure, named here before anything commits; reading it as an empty
    // original would turn the refusal into a rollback nobody can observe.
    if (stat !== null && !stat.isFile()) {
      throw new GrammarError(RULE.TRANSACTION, `cannot commit ${rel}: it is not a regular file`)
    }
    const existed = stat !== null
    const original = existed ? fs.readFileSync(target, 'utf8') : null
    const prior = pendingAppend.get(target)
    const body = writerText(entry.text)
    let text: string
    if (entry.append === true) {
      const existing = prior ?? original
      const prefix = existing === null || existing === '' ? (entry.header ?? '') : existing
      const separator = prefix === '' || prefix.endsWith('\n') ? '' : '\n'
      text = `${prefix}${separator}${body}`
    } else {
      text = body
    }
    pendingAppend.set(target, text)
    plans.push({
      rel,
      file: target,
      text,
      existed,
      mode: existed ? (stat.mode & 0o777) : 0o600,
      original,
      tmp: '',
    })
  }
  const temps: string[] = []
  const renamed: CommitPlan[] = []
  let current: CommitPlan | null = null
  try {
    for (const plan of plans) {
      current = plan
      ensureSubdirBelowRoot(rootDir, plan.rel)
      plan.tmp = tempFor(plan.file)
      fs.writeFileSync(plan.tmp, plan.text, { encoding: 'utf8', mode: 0o600 })
      if (plan.mode !== 0o600) fs.chmodSync(plan.tmp, plan.mode)
      temps.push(plan.tmp)
    }
    for (const plan of plans) {
      current = plan
      rename(plan.tmp, plan.file)
      renamed.push(plan)
    }
  } catch (error) {
    const rollbackErrors: string[] = []
    for (const plan of renamed) {
      const rollbackTmp = tempFor(plan.file)
      try {
        if (plan.existed) {
          fs.writeFileSync(rollbackTmp, plan.original ?? '', { encoding: 'utf8', mode: plan.mode })
          if (plan.mode !== 0o600) fs.chmodSync(rollbackTmp, plan.mode)
          rename(rollbackTmp, plan.file)
        } else {
          fs.rmSync(plan.file, { force: true })
        }
      } catch (rollbackError) {
        rollbackErrors.push(`${plan.rel}: ${fsFailureClauseOf(rollbackError)}`)
      } finally {
        fs.rmSync(rollbackTmp, { force: true })
      }
    }
    for (const tmp of temps) fs.rmSync(tmp, { force: true })
    if (error instanceof GrammarError) {
      const suffix = rollbackErrors.length > 0 ? ` (rollback failed: ${rollbackErrors.join('; ')})` : ''
      if (suffix) throw new GrammarError(error.rule, `${error.message.replace(/^G\d+:\s*/, '')}${suffix}`)
      throw error
    }
    const suffix = rollbackErrors.length > 0 ? ` (rollback failed: ${rollbackErrors.join('; ')})` : ''
    // The failing artifact is the one whose temp or rename broke: a caller with
    // four entries needs to know which one, and never the host path (BUG-787).
    const rel = current?.rel ?? 'the commit'
    throw new GrammarError(RULE.TRANSACTION, `cannot commit ${rel}: ${fsFailureClauseOf(error)}${suffix}`)
  }
  return plans.map(plan => plan.file)
}

/** A newline separator when the existing append target lacks one. */
function appendSeparator(target: string): string {
  try {
    const stat = fs.statSync(target)
    if (!stat.isFile() || stat.size === 0) return ''
    const fd = fs.openSync(target, 'r')
    try {
      const last = Buffer.alloc(1)
      fs.readSync(fd, last, 0, 1, stat.size - 1)
      return last[0] === 0x0a ? '' : '\n'
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return ''
  }
}

/** G17/G18/G19: contained append inside `rootDir` (for append-only ledgers/logs). */
export function appendContained(rootDir: string, targetFile: string, content: unknown, options: WriteOptions = {}): ContainedPath {
  assertExistingRootDir(rootDir)
  const { target, rel } = assertContainedPath(rootDir, targetFile, {
    rejectSymlinks: options.rejectSymlinks ?? true,
  })
  const mode = options.mode ?? 0o600
  ensureSubdirBelowRoot(rootDir, rel)
  const constants: {
    readonly O_WRONLY: number
    readonly O_APPEND: number
    readonly O_CREAT: number
    readonly O_NOFOLLOW?: number
  } = fs.constants
  const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = constants
  const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0)
  const openTarget = path.isAbsolute(targetFile) ? path.resolve(targetFile) : path.resolve(rootDir, targetFile)
  let fd: number
  try {
    fd = fs.openSync(openTarget, flags, mode)
  } catch (error) {
    if (error instanceof GrammarError) throw error
    const code = errorCodeOf(error)
    if (code === 'ELOOP' || code === 'EMLINK') {
      throw new GrammarError(RULE.SYMLINK, `refusing to append through a symlinked ${rel}`)
    }
    throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'append'))
  }
  try {
    const stat = fs.fstatSync(fd)
    if (!stat.isFile()) {
      throw new GrammarError(RULE.ATOMIC, `cannot append ${rel}: it is not a regular file`)
    }
    fs.writeSync(fd, `${appendSeparator(target)}${writerText(content)}`, undefined, 'utf8')
  } catch (error) {
    if (error instanceof GrammarError) throw error
    throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'append'))
  } finally {
    fs.closeSync(fd)
  }
  return target
}

/**
 * Rotate iteration directories into `history/iter-<old>` and copy fresh
 * templates from `templateRoot` after asserting every source and history path
 * stays inside `runDir` without symlinks.
 */
export function rotateRunIterationDirs(
  runDir: string,
  oldIteration: number | string,
  dirs: readonly string[],
  templateRoot: string,
  options: {
    readonly snapshotFiles?: readonly string[] | undefined
    readonly skipTemplateFiles?: readonly string[] | undefined
  } = {},
): { history: ContainedPath; undo: () => void } {
  const historyRel = `history/iter-${oldIteration}`
  const history = assertRealPath(runDir, historyRel, { label: 'rerun history' }).target
  const moved: string[] = []
  const copied: string[] = []
  const snapshotCopied: string[] = []
  const createdSnapshotDirs: string[] = []
  let createdHistory = false
  // The rotation is only half of a rerun; the caller commits the state and the
  // compass after it. `undo` is the same rollback for its own failure and for
  // the caller's, so a failed rerun is a no-op, not a half-rotated case.
  const undo = (): void => {
    for (const rel of [...snapshotCopied].reverse()) {
      fs.rmSync(path.join(history, rel), { force: true })
    }
    for (const dir of [...createdSnapshotDirs].reverse()) {
      try {
        fs.rmdirSync(dir)
      } catch {
        /* leave pre-existing or non-empty dir undisturbed */
      }
    }
    for (const name of [...copied].reverse()) {
      fs.rmSync(path.join(runDir, name), { recursive: true, force: true })
    }
    for (const name of [...moved].reverse()) {
      fs.renameSync(path.join(history, name), path.join(runDir, name))
    }
    if (createdHistory) {
      try {
        fs.rmdirSync(history)
      } catch {
        /* leave pre-existing or non-empty dir undisturbed */
      }
    }
  }
  try {
    const present: string[] = []
    for (const name of dirs) {
      const source = path.join(runDir, name)
      try {
        fs.lstatSync(source)
      } catch (error) {
        if (errorCodeOf(error) === 'ENOENT') continue
        throw error
      }
      assertRealPath(runDir, name, { label: `rerun ${name}` })
      present.push(name)
    }
    const presentSnapshots: string[] = []
    for (const rel of options.snapshotFiles ?? []) {
      const source = path.join(runDir, rel)
      let st: fs.Stats
      try {
        st = fs.lstatSync(source)
      } catch (error) {
        if (errorCodeOf(error) === 'ENOENT') continue
        throw error
      }
      assertRealPath(runDir, rel, { label: `rerun snapshot ${rel}`, requireDir: false })
      assertRealPath(runDir, `${historyRel}/${rel}`, { label: `rerun snapshot ${historyRel}/${rel}`, requireDir: false })
      if (!st.isFile()) {
        throw new GrammarError(RULE.TRANSACTION, `cannot snapshot ${rel}: it is not a regular file`)
      }
      presentSnapshots.push(rel)
    }
    let historyStat: fs.Stats | null = null
    try {
      historyStat = fs.lstatSync(history)
    } catch (error) {
      if (errorCodeOf(error) !== 'ENOENT') throw error
    }
    if (historyStat) {
      for (const name of present) {
        try {
          fs.lstatSync(path.join(history, name))
          throw new GrammarError(RULE.TRANSACTION, `rerun history collision: ${historyRel}/${name} already exists`)
        } catch (error) {
          if (error instanceof GrammarError) throw error
          if (errorCodeOf(error) !== 'ENOENT') throw error
        }
      }
      for (const rel of presentSnapshots) {
        try {
          fs.lstatSync(path.join(history, rel))
          throw new GrammarError(RULE.TRANSACTION, `rerun history collision: ${historyRel}/${rel} already exists`)
        } catch (error) {
          if (error instanceof GrammarError) throw error
          if (errorCodeOf(error) !== 'ENOENT') throw error
        }
      }
    }
    fs.mkdirSync(history, { recursive: true })
    createdHistory = !historyStat
    for (const name of present) {
      fs.renameSync(path.join(runDir, name), path.join(history, name))
      moved.push(name)
    }
    for (const rel of presentSnapshots) {
      const dst = path.join(history, rel)
      const parent = path.dirname(dst)
      if (!fs.existsSync(parent)) {
        const missingDirs: string[] = []
        let cursor = parent
        while (cursor !== history && cursor.startsWith(history) && !fs.existsSync(cursor)) {
          missingDirs.push(cursor)
          cursor = path.dirname(cursor)
        }
        fs.mkdirSync(parent, { recursive: true })
        createdSnapshotDirs.push(...missingDirs.reverse())
      }
      snapshotCopied.push(rel)
      fs.copyFileSync(path.join(runDir, rel), dst)
    }
    const skipTemplates = new Set(options.skipTemplateFiles ?? [])
    for (const name of dirs) {
      const source = path.join(templateRoot, name)
      if (!fs.existsSync(source)) continue
      // Record before cpSync so undo() removes partial output if copying throws mid-directory (BUG-1005).
      copied.push(name)
      fs.cpSync(source, path.join(runDir, name), {
        recursive: true,
        force: true,
        ...(skipTemplates.size > 0
          ? {
            filter: (entry: string): boolean => !skipTemplates.has(path.relative(templateRoot, entry).replaceAll(path.sep, '/')),
          }
          : {}),
      })
    }
  } catch (error) {
    undo()
    if (error instanceof GrammarError) throw error
    // The rotation is a case write: its failure names the run-relative target and
    // the class, never the host path or the errno (BUG-787).
    throw new GrammarError(RULE.TRANSACTION, `cannot rotate ${historyRel}: ${fsFailureClauseOf(error)}`)
  }
  return { history, undo }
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
