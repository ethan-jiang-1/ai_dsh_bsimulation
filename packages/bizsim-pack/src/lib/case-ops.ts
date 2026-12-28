import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { GrammarError, RULE } from './document.ts'
import { packIdentity, type PackIdentity } from './pack-id.ts'
import {
  archivedReplacementHint,
  assertCaseTarget,
  assertOutputOutsideCase,
  assertRealPath,
  assertRunSetChild,
  insidePath,
} from './paths.ts'
import { nowIso, withLock, type RunState } from './state-core.ts'
import { parseJsonObject } from './read.ts'
import { errorCodeOf, errorMessageOf, fsFailureClauseOf } from './value.ts'
import { isDirectoryPath } from './workspace.ts'

const OS_SYMLINK_ROOTS = new Set([
  '/',
  '/tmp',
  '/private/tmp',
  '/var',
  '/private/var',
  path.resolve(os.tmpdir()),
  path.resolve(os.homedir()),
])

export interface TreeCounts {
  readonly files: number
  readonly bytes: number
}

export interface CollectedCaseFile {
  readonly path: string
  readonly data: Buffer
}

export interface CaseMovePayload {
  readonly source: string | null
  readonly target: string | null
  readonly targetExists: boolean
}

export interface WithCaseMoveOptions {
  readonly source?: string | null | undefined
  readonly sourceAnchor?: string | null | undefined
  readonly sourceLabel?: string | undefined
  readonly sourceMissingMessage?: string | null | undefined
  readonly checkSourceSymlinks?: boolean | undefined
  readonly target?: string | null | undefined
  readonly targetAnchor?: string | null | undefined
  readonly targetLabel?: string | undefined
  readonly checkOverlap?: boolean | undefined
  readonly checkCaseTarget?: boolean | undefined
  readonly checkRunSetChild?: boolean | undefined
  readonly allowExistingEmptyDir?: boolean | undefined
  readonly lockSource?: boolean | undefined
}

export interface StagedCaseDeps {
  readonly cp?: typeof fs.cpSync | undefined
  readonly rename?: typeof fs.renameSync | undefined
}

export interface WithStagedCaseDirOptions {
  readonly target: string
  readonly prefix: string
  readonly replaceEmptyTarget?: boolean | undefined
  readonly deps?: StagedCaseDeps | undefined
}

export interface ExternalOutputOptions {
  readonly caseDir: string
  readonly out?: string | null | undefined
  readonly defaultOut?: string | null | undefined
  readonly force?: boolean | undefined
  readonly allowOverwrite?: boolean | undefined
  readonly label?: string | undefined
}

export interface ExternalOutputHelpers {
  readonly write: (content: string | Buffer) => string
}

/** Stat a path without following symlinks; returns null on ENOENT/ENOTDIR. */
export function lstatOrNull(target: string): fs.Stats | null {
  try {
    return fs.lstatSync(target)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw error
  }
}

/** Check whether a path exists lexically (returns true for dangling symlinks too). */
export function pathExists(target: string): boolean {
  return lstatOrNull(target) !== null
}

/** Walk a tree without following symlinks and fail if any entry is a symlink. */
export function assertNoSymlinks(dir: string, { label = 'case source' }: { readonly label?: string } = {}): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    const stat = fs.lstatSync(full)
    if (stat.isSymbolicLink()) {
      throw new Error(`refusing to copy a symlink (${label}): ${full}; replace it with a regular file and retry`)
    }
    if (stat.isDirectory()) assertNoSymlinks(full, { label })
  }
}

/** Match `.bsim.lock` and all transient lock/reclaim/stale/temp sidecars. */
export function isTransientLockName(name: string): boolean {
  return name === '.bsim.lock' || name.startsWith('.bsim.lock.')
}

/** Count regular files and total bytes below `dir`, skipping symlinks and excluded entries. */
export function countRegularTree(
  dir: string,
  {
    excluded = new Set<string>(),
    excludedRel = new Set<string>(),
    excludeMatch = null,
  }: {
    readonly excluded?: ReadonlySet<string>
    readonly excludedRel?: ReadonlySet<string>
    readonly excludeMatch?: ((name: string) => boolean) | null
  } = {},
): TreeCounts {
  let files = 0
  let bytes = 0
  const walk = (current: string, rel = ''): void => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name
      if (excluded.has(entry.name) || excludedRel.has(childRel) || (typeof excludeMatch === 'function' && excludeMatch(entry.name))) {
        continue
      }
      if (entry.isSymbolicLink()) continue
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full, childRel)
      else if (entry.isFile()) {
        files += 1
        bytes += fs.statSync(full).size
      }
    }
  }
  walk(dir)
  return { files, bytes }
}

/** Collect every regular file under `runDir` while refusing any symlink. */
export function collectCaseFiles(
  runDir: string,
  {
    skipNames = new Set<string>(),
    skipSuffixes = [],
    skipNamesMatch = null,
    noHistory = false,
  }: {
    readonly skipNames?: ReadonlySet<string>
    readonly skipSuffixes?: readonly string[]
    readonly skipNamesMatch?: ((name: string) => boolean) | null
    readonly noHistory?: boolean
  } = {},
): CollectedCaseFile[] {
  const entries: CollectedCaseFile[] = []
  const walk = (rel: string): void => {
    const dir = path.join(runDir, rel)
    for (const name of fs.readdirSync(dir).sort()) {
      const childRel = rel ? `${rel}/${name}` : name
      if (skipNames.has(name) || skipSuffixes.some(suffix => name.endsWith(suffix))) continue
      if (typeof skipNamesMatch === 'function' && skipNamesMatch(name)) continue
      if (noHistory && (childRel === 'history' || childRel.startsWith('history/'))) continue
      const abs = path.join(runDir, childRel)
      const stat = fs.lstatSync(abs)
      if (stat.isSymbolicLink()) throw new Error(`refusing to export a symlink: ${childRel}`)
      if (stat.isDirectory()) walk(childRel)
      else if (stat.isFile()) entries.push({ path: childRel, data: fs.readFileSync(abs) })
    }
  }
  walk('')
  return entries
}

/** Copy regular files from `source` to `target`, skipping excluded names and failing on symlinks. */
export function copyCaseTree(
  source: string,
  target: string,
  {
    skipNames = new Set<string>(),
    skipTmp = false,
    skipNamesMatch = null,
  }: {
    readonly skipNames?: ReadonlySet<string>
    readonly skipTmp?: boolean
    readonly skipNamesMatch?: ((name: string) => boolean) | null
  } = {},
): void {
  fs.mkdirSync(target, { recursive: true })
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (skipNames.has(entry.name) || (skipTmp && entry.name.endsWith('.tmp'))) continue
    if (typeof skipNamesMatch === 'function' && skipNamesMatch(entry.name)) continue
    const from = path.join(source, entry.name)
    const to = path.join(target, entry.name)
    if (entry.isSymbolicLink()) {
      throw new Error(`the source contains a symlink (${path.relative(source, from)}); replace it with a regular file and retry`)
    }
    if (entry.isDirectory()) copyCaseTree(from, to, { skipNames, skipTmp, skipNamesMatch })
    else if (entry.isFile()) fs.copyFileSync(from, to)
  }
}

/** Copy a directory tree through an optional test seam (`cp`). */
export function copyCaseFiltered(
  source: string,
  staging: string,
  {
    excluded = new Set<string>(),
    excludedRel = new Set<string>(),
    excludeMatch = null,
    cp = fs.cpSync,
  }: {
    readonly excluded?: ReadonlySet<string>
    readonly excludedRel?: ReadonlySet<string>
    readonly excludeMatch?: ((name: string) => boolean) | null
    readonly cp?: typeof fs.cpSync | undefined
  } = {},
): void {
  cp(source, staging, {
    recursive: true,
    filter: (src) => {
      if (src === source) return true
      const base = path.basename(src)
      const rel = path.relative(source, src).split(path.sep).join('/')
      return !excluded.has(base) && !excludedRel.has(rel) && !(typeof excludeMatch === 'function' && excludeMatch(base))
    },
  })
}

/** Remove an empty directory placeholder if present. */
export function removeDirIfEmpty(dir: string): void {
  if (lstatOrNull(dir)?.isDirectory() && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir)
}

/** Ensure a directory exists with private permissions inside the workspace/case domain. */
export function ensurePrivateDir(dir: string, mode = 0o700): string {
  fs.mkdirSync(dir, { recursive: true, mode })
  return dir
}

/** Read a JSON object sidecar/metadata file if present; returns null on ENOENT. */
export function readOptionalJson(file: string, label = 'metadata'): Record<string, unknown> | null {
  const stat = lstatOrNull(file)
  if (!stat) return null
  if (stat.isSymbolicLink()) throw new Error(`invalid ${label}: refusing symlinked file ${file}`)
  if (!stat.isFile()) throw new Error(`invalid ${label}: not a regular file`)
  let raw: string
  try {
    raw = fs.readFileSync(file, 'utf8')
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw new Error(`invalid ${label}: ${errorMessageOf(error)}`)
  }
  const parsed = parseJsonObject(raw, label)
  if (!parsed.ok) throw new Error(`invalid ${label}: ${parsed.error.message}`)
  return parsed.value
}

/** Write a file inside a staging or archive control directory. */
export function writeKernelFile(file: string, data: string | Buffer, mode = 0o600): void {
  ensurePrivateDir(path.dirname(file), 0o700)
  fs.writeFileSync(file, data, { ...(Buffer.isBuffer(data) ? {} : { encoding: 'utf8' }), mode })
}

/**
 * Atomically write a file inside a staging or host state directory via a
 * same-directory temp file and rename, refusing symlinked leaves and cleaning
 * up temp residue on failure.
 */
export function writeKernelFileAtomic(file: string, data: string | Buffer, mode = 0o600): void {
  const dir = path.dirname(file)
  ensurePrivateDir(dir, 0o700)
  if (lstatOrNull(file)?.isSymbolicLink()) {
    throw new GrammarError(RULE.SYMLINK, `refusing to overwrite symlinked file: ${path.basename(file)}`)
  }
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`)
  let committed = false
  try {
    fs.writeFileSync(tmp, data, { ...(Buffer.isBuffer(data) ? {} : { encoding: 'utf8' }), mode })
    fs.chmodSync(tmp, mode)
    fs.renameSync(tmp, file)
    committed = true
  } finally {
    if (!committed) fs.rmSync(tmp, { force: true })
  }
}

/** Read entries in a staging or control directory without raw fs in callers. */
export function listDirNames(dir: string): string[] {
  return fs.readdirSync(dir)
}

/** Copy one file into a staging or control directory. */
export function copyKernelFile(from: string, to: string): void {
  ensurePrivateDir(path.dirname(to), 0o700)
  fs.copyFileSync(from, to)
}

/** Stat a path following symlinks; returns null on ENOENT/ENOTDIR. */
export function statOrNull(target: string): fs.Stats | null {
  try {
    return fs.statSync(target)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw error
  }
}

/** Read UTF-8 text through the audited case I/O kernel. */
export function readKernelText(file: string): string {
  const stat = fs.statSync(file)
  if (!stat.isFile()) {
    throw Object.assign(new Error(`${path.basename(file)}: is not a regular file`), { code: stat.isDirectory() ? 'EISDIR' : 'EINVAL', syscall: 'read' })
  }
  return fs.readFileSync(file, 'utf8')
}

/** Read raw bytes through the audited case I/O kernel. */
export function readKernelBytes(file: string): Buffer {
  const stat = fs.statSync(file)
  if (!stat.isFile()) {
    throw Object.assign(new Error(`${path.basename(file)}: is not a regular file`), { code: stat.isDirectory() ? 'EISDIR' : 'EINVAL', syscall: 'read' })
  }
  return fs.readFileSync(file)
}

/** Atomically create a new UTF-8 file with `wx` (fails with EEXIST if present). */
export function writeExclusiveFile(file: string, data: string, mode = 0o600): void {
  fs.writeFileSync(file, data, { encoding: 'utf8', mode, flag: 'wx' })
}

/** Create an isolated staging directory next to its target parent. */
export function createStagingDir(parent: string, prefix: string): string {
  return fs.mkdtempSync(path.join(parent, prefix))
}

/** Non-recursively claim an empty directory (throws EEXIST if present). */
export function claimEmptyDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: false })
}

/** Recursively copy a read-only template or staged subtree without overwriting. */
export function copyKernelTree(from: string, to: string): void {
  fs.cpSync(from, to, { recursive: true, force: false })
}

/** Set file permissions inside a staging or case directory. */
export function chmodKernelFile(file: string, mode: number): void {
  fs.chmodSync(file, mode)
}

/** Atomically rename a staged directory or file into place. */
export function renameKernelPath(from: string, to: string): void {
  fs.renameSync(from, to)
}

/** Read directory entries with file-type metadata. */
export function listDirEntries(dir: string): fs.Dirent[] {
  return fs.readdirSync(dir, { withFileTypes: true })
}

/** Remove a file or temporary staging/rollback directory cleanly. */
export function removePathForce(target: string, { recursive = false }: { readonly recursive?: boolean } = {}): void {
  fs.rmSync(target, { recursive, force: true })
}

/** True when resolving a path fails with ELOOP (a circular symlink chain). */
export function isLoopingSymlink(target: string): boolean {
  try {
    fs.statSync(target)
    return false
  } catch (error) {
    return errorCodeOf(error) === 'ELOOP'
  }
}

/** Rename a directory with automatic rollback when the follow-up commit step fails. */
export function renameDirWithRollback<T>(
  from: string,
  to: string,
  commitFn: () => T,
  { rollbackMessage }: { readonly rollbackMessage?: string | undefined } = {},
): T {
  fs.renameSync(from, to)
  try {
    return commitFn()
  } catch (error) {
    try {
      fs.renameSync(to, from)
    } catch (rollbackError) {
      throw Object.assign(
        new Error(`${rollbackMessage ?? 'move'} to ${to} hit an audit error (${fsFailureClauseOf(error)}); rollback failed: ${fsFailureClauseOf(rollbackError)}`),
        { code: 'rollback-failed' },
      )
    }
    throw error
  }
}

function openAuditAppend(archiveDir: string, fileName: string): number {
  ensurePrivateDir(archiveDir, 0o700)
  const file = path.join(archiveDir, fileName)
  const leaf = lstatOrNull(file)
  if (leaf?.isSymbolicLink()) {
    throw new Error(`refusing to write the purge audit through a symlinked ${fileName}; replace it with a regular file`)
  }
  if (leaf && !leaf.isFile()) {
    throw new Error(`refusing to write the purge audit: ${fileName} is not a regular file`)
  }
  const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants
  const flags = O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW
  try {
    return fs.openSync(file, flags, 0o600)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ELOOP' || code === 'EMLINK') {
      throw new Error(`refusing to write the purge audit through a symlinked ${fileName}; replace it with a regular file`)
    }
    // The audit sink is a case write too: name the file and the class, never the
    // host path or the errno (BUG-787).
    throw new GrammarError(RULE.ATOMIC, `cannot append ${fileName}: ${fsFailureClauseOf(error)}`)
  }
}

/** Preflight one JSONL audit sink without appending a row. */
export function assertAuditWritable(archiveDir: string, fileName: string): void {
  const fd = openAuditAppend(archiveDir, fileName)
  fs.closeSync(fd)
}

/** Append one JSONL record to a symlink-refused file opened with O_NOFOLLOW. */
export function appendAuditRecord(archiveDir: string, fileName: string, row: Record<string, unknown>): void {
  const fd = openAuditAppend(archiveDir, fileName)
  try {
    fs.writeSync(fd, `${JSON.stringify(row)}\n`)
  } catch (error) {
    throw new GrammarError(RULE.ATOMIC, `cannot append ${fileName}: ${fsFailureClauseOf(error)}`)
  } finally {
    fs.closeSync(fd)
  }
}

function validateTargetState(
  target: string,
  { allowExistingEmptyDir, targetLabel }: { readonly allowExistingEmptyDir: boolean; readonly targetLabel: string },
): boolean {
  const stat = lstatOrNull(target)
  if (!stat) return false
  if (stat.isSymbolicLink()) {
    throw new GrammarError(RULE.SYMLINK, `${targetLabel}: ${target} is a symlink; refusing to overwrite`)
  }
  if (!allowExistingEmptyDir) throw new Error(`target already exists: ${target}`)
  if (!stat.isDirectory()) throw new Error(`${targetLabel} is not a directory: ${target}`)
  if (fs.readdirSync(target).length > 0) throw new Error(`${targetLabel} is not empty: ${target}`)
  return true
}

/**
 * Shared boundary guard for case moves (`archive`, `restore`, `adopt`, `import`,
 * `migrate-case`). Validates source real-path/symlinks, non-overlap, target
 * domain boundaries (`assertCaseTarget`, `assertRunSetChild`), real parent chain,
 * and empty/unoccupied target status before any filesystem mutation happens.
 */
export function withCaseMove<T>(options: WithCaseMoveOptions, fn: (payload: CaseMovePayload) => T): T {
  const {
    source = null,
    sourceAnchor = source ? path.dirname(path.resolve(source)) : null,
    sourceLabel = 'case source',
    sourceMissingMessage = null,
    checkSourceSymlinks = false,
    target = null,
    targetAnchor = target ? path.dirname(path.resolve(target)) : null,
    targetLabel = 'case target',
    checkOverlap = false,
    checkCaseTarget = false,
    checkRunSetChild = false,
    allowExistingEmptyDir = false,
    lockSource = false,
  } = options

  const resolvedSource = source ? path.resolve(source) : null
  if (resolvedSource) {
    if (!isDirectoryPath(resolvedSource)) {
      const archived = archivedReplacementHint(resolvedSource)
      if (archived) throw new Error(archived)
      throw new Error(sourceMissingMessage ?? `case not found: ${resolvedSource}`)
    }
    assertRealPath(sourceAnchor ?? path.dirname(resolvedSource), resolvedSource, { label: sourceLabel })
    if (checkSourceSymlinks) assertNoSymlinks(resolvedSource, { label: sourceLabel })
  }

  const resolvedTarget = target ? path.resolve(target) : null
  let targetExists = false
  if (resolvedTarget) {
    if (resolvedSource && checkOverlap && resolvedSource !== resolvedTarget) {
      if (insidePath(resolvedSource, resolvedTarget)) throw new Error('the target is inside the source')
      if (insidePath(resolvedTarget, resolvedSource)) throw new Error('the source is inside the target')
    }
    if (checkCaseTarget) assertCaseTarget(resolvedTarget)
    if (checkRunSetChild) assertRunSetChild(resolvedTarget)
    assertRealPath(targetAnchor ?? path.dirname(resolvedTarget), resolvedTarget, { label: targetLabel })
    targetExists = validateTargetState(resolvedTarget, { allowExistingEmptyDir, targetLabel })
    if (resolvedSource && checkOverlap && resolvedSource === resolvedTarget) {
      throw new Error(`target already exists: ${resolvedTarget}`)
    }
  }

  const payload: CaseMovePayload = { source: resolvedSource, target: resolvedTarget, targetExists }
  return lockSource && resolvedSource ? withLock(resolvedSource, () => fn(payload)) : fn(payload)
}

/**
 * Shared staging-and-commit skeleton for directory-creating case operations
 * (`adopt`, `import`, `migrate-case`). Stages into a sibling temp directory, runs
 * `buildFn(staging)`, optionally clears an empty directory placeholder, and
 * atomically renames staging to `target`, always removing staging on throw.
 */
export function withStagedCaseDir<T>(
  { target, prefix, replaceEmptyTarget = false, deps = {} }: WithStagedCaseDirOptions,
  buildFn: (staging: string) => T,
): T {
  const resolved = path.resolve(target)
  const rename = deps.rename ?? fs.renameSync
  const existing = lstatOrNull(resolved)
  if (existing && !replaceEmptyTarget) {
    throw new Error(`target already exists: ${resolved}`)
  }
  const parent = path.dirname(resolved)
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 })
  const staging = fs.mkdtempSync(path.join(parent, prefix))
  try {
    fs.chmodSync(staging, 0o700)
    const result = buildFn(staging)
    if (replaceEmptyTarget) removeDirIfEmpty(resolved)
    rename(staging, resolved)
    return result
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true })
    throw error
  }
}

function assertNoOutputParentSymlinks(target: string, label: string): void {
  let cur = path.dirname(path.resolve(target))
  while (cur && !OS_SYMLINK_ROOTS.has(cur)) {
    const stat = lstatOrNull(cur)
    if (stat) {
      if (stat.isSymbolicLink()) {
        throw new GrammarError(RULE.SYMLINK, `${label} parent is a symlink: ${cur}; replace it with a real directory`)
      }
      if (!stat.isDirectory()) {
        throw new GrammarError(RULE.CONTAINMENT, `${label} parent is not a directory: ${cur}`)
      }
    }
    const next = path.dirname(cur)
    if (next === cur) break
    cur = next
  }
}

function writeAtomicOutput(
  target: string,
  content: string | Buffer,
  { exclusive = false, existsMessage = null }: { readonly exclusive?: boolean; readonly existsMessage?: string | null } = {},
): string {
  const parent = path.dirname(target)
  const tmp = path.join(parent, `.${path.basename(target)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`)
  try {
    fs.writeFileSync(tmp, content, Buffer.isBuffer(content) ? { mode: 0o600 } : { encoding: 'utf8', mode: 0o600 })
    fs.chmodSync(tmp, 0o600)
    if (exclusive) {
      try {
        fs.linkSync(tmp, target)
      } catch (error) {
        if (errorCodeOf(error) === 'EEXIST') throw new Error(existsMessage ?? `output exists: ${target}; pass --force to replace it`)
        throw error
      }
    } else {
      fs.renameSync(tmp, target)
    }
  } finally {
    fs.rmSync(tmp, { force: true })
  }
  return target
}

/**
 * Shared boundary-and-atomic-write skeleton for external artifact outputs
 * (`bsim export`, `bsim pack --out`). Rejects in-case destinations, symlinked
 * parent directories, and symlinked leaves, then commits via atomic write
 * (`linkSync` when `!force && !allowOverwrite` to prevent concurrent overwrites).
 */
export function withExternalCaseOutput(
  options: ExternalOutputOptions,
  produceFn: (target: string, helpers: ExternalOutputHelpers) => string | Buffer,
): string
export function withExternalCaseOutput<T>(
  options: ExternalOutputOptions,
  produceFn: (target: string, helpers: ExternalOutputHelpers) => T,
): T
export function withExternalCaseOutput<T>(
  { caseDir, out = null, defaultOut = null, force = false, allowOverwrite = false, label = 'output' }: ExternalOutputOptions,
  produceFn: (target: string, helpers: ExternalOutputHelpers) => T | string | Buffer,
): T | string {
  if (out !== null && (typeof out !== 'string' || out.trim() === '')) {
    throw new Error(`${label} path must be a non-empty string`)
  }
  const fallback = defaultOut ?? ''
  const target = out !== null ? path.resolve(out) : path.resolve(fallback)
  assertOutputOutsideCase(caseDir, target, { label })
  assertNoOutputParentSymlinks(target, label)
  const existsMessage = `${label} exists: ${target}; pass --force to replace it`
  const leaf = lstatOrNull(target)
  if (leaf?.isSymbolicLink()) throw new Error(`${label} is a symlink: ${target}`)
  if (leaf && !force && !allowOverwrite) throw new Error(existsMessage)
  if (leaf && !leaf.isFile()) throw new Error(`${label} is not a regular file: ${target}`)
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 })
  const exclusive = !force && !allowOverwrite
  const write = (content: string | Buffer): string => writeAtomicOutput(target, content, { exclusive, existsMessage })
  const payload = produceFn(target, { write })
  if (typeof payload === 'string' || Buffer.isBuffer(payload)) return write(payload)
  return payload
}

/**
 * Shared state-identity transfer for imported/migrated cases: always detaches
 * `session_id` and records `migrated_from`; optionally stamps a new run ID and
 * pack ownership when `bumpMeta` is true (`migrate-case`).
 */
export function transferCaseIdentity(
  state: RunState,
  {
    runId = state.run_id,
    currentPack = packIdentity(),
    at = nowIso(),
    bumpMeta = false,
  }: {
    readonly runId?: string | undefined
    readonly currentPack?: PackIdentity | undefined
    readonly at?: string | undefined
    readonly bumpMeta?: boolean | undefined
  } = {},
): RunState {
  const transferred: RunState = {
    ...state,
    migrated_from: {
      run_id: state.run_id,
      schema: state.run_schema_version ?? null,
      digest: state.agent_pack?.digest ?? null,
      session_id: state.session_id ?? null,
      at,
    },
    session_id: null,
  }
  if (!bumpMeta) return transferred
  const next: RunState = {
    ...transferred,
    run_id: runId,
    created_with: `${currentPack.name}@${currentPack.version}`,
    agent_pack: currentPack,
    pack_accept: null,
    created_at: at,
    updated_at: at,
    revision: state.revision + 1,
  }
  if (state.run_schema_version !== undefined) next.run_schema_version = state.run_schema_version
  else delete next.run_schema_version
  return next
}
