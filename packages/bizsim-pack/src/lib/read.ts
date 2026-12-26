/**
 * The one case-document read owner.
 *
 * A gate, projection, process, or helper reads case files through `caseFiles`,
 * which binds the read to the case root and asserts every target stays inside
 * it: a `..` escape fails G17, a symlink resolving outside fails G18, and a
 * symlink whose target stays inside is read normally. The raw `exists`/`read`
 * pair is deliberately not exported: a reader cannot opt out of the boundary.
 */
import fs from 'node:fs'
import path from 'node:path'
import { assertContainedPath, canonicalPath, type ContainedPath } from './paths.ts'
import { assertNever, errorCodeOf, errorMessageOf, fsFailureCategoryOf, fsFailureClauseOf, isRecord } from './value.ts'

function artifactShownPath(root: string, resolved: string, target: string): string {
  let displayRoot = root
  try {
    displayRoot = canonicalPath(root)
  } catch {
    // The lexical root still yields the closest run-relative label.
  }
  return path.relative(displayRoot, resolved).replaceAll('\\', '/') || target
}

function artifactListError(error: unknown, root: string, resolved: string, target: string): Error {
  const shown = artifactShownPath(root, resolved, target)
  return Object.assign(new Error(`${shown}: ${fsFailureClauseOf(error)}`), {
    code: errorCodeOf(error),
    syscall: 'read',
  })
}

function artifactUnreadableError(error: unknown, root: string, resolved: string, target: string): Error {
  const shown = artifactShownPath(root, resolved, target)
  return Object.assign(new Error(`${shown}: is unreadable, not a regular file`), {
    code: errorCodeOf(error),
    syscall: 'lstat',
  })
}

export interface ReadTextOk {
  readonly ok: true
  readonly status: 'ok'
  readonly value: string
}

export interface ReadJsonOk {
  readonly ok: true
  readonly status: 'ok'
  readonly value: Record<string, unknown>
}

export interface ReadTextFailure {
  readonly ok: false
  readonly status: 'absent' | 'escaped' | 'unreadable'
  readonly error: Error
  readonly code?: string | undefined
}

export interface ReadFailure {
  readonly ok: false
  readonly status: 'absent' | 'escaped' | 'corrupt' | 'unreadable'
  readonly error: Error
  readonly code?: string | undefined
}

export type ReadTextResult = ReadTextOk | ReadTextFailure
export type ReadJsonResult = ReadJsonOk | ReadFailure
export type ReadJsonObjectResult = ReadJsonOk | { readonly ok: false; readonly status: 'corrupt'; readonly error: Error }

export interface CaseFilesHandle {
  readonly root: string
  path: (target: string) => ContainedPath
  exists: (target: string) => boolean
  read: (target: string) => string
  kind: (target: string) => 'file' | 'dir' | 'other' | 'missing' | 'unreadable'
  requireFile: (target: string) => string | null
  stat: (target: string) => fs.Stats | null
  list: (target: string) => string[]
  dirents: (target: string) => fs.Dirent[]
}

export interface FinalFileInfo {
  readonly path: ContainedPath
  readonly exists: boolean
  readonly isFile: boolean
}

function errorNameOf(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
    ? error.name
    : undefined
}

function isMissingFsError(error: unknown): boolean {
  const code = errorCodeOf(error)
  return code === 'ENOENT' || code === 'ENOTDIR'
}

/**
 * Parse a JSON string and accept only non-null plain objects.
 * Returns a discriminated `ReadResult`: `{ ok: true, status: 'ok', value }` or
 * `{ ok: false, status: 'corrupt', error }`.
 */
export function parseJsonObject(raw: unknown, label = 'JSON'): ReadJsonObjectResult {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { ok: false, status: 'corrupt', error: new Error(`${label} is empty`) }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    return { ok: false, status: 'corrupt', error: err }
  }
  if (!isRecord(parsed)) {
    return { ok: false, status: 'corrupt', error: new Error(`${label} must be a JSON object`) }
  }
  return { ok: true, status: 'ok', value: parsed }
}

function assertRegularFileStat(resolved: string, root: string, target: string): void {
  const stat = fs.statSync(resolved)
  if (stat.isFile()) return
  const code = stat.isDirectory() ? 'EISDIR' : 'EINVAL'
  const kind = stat.isDirectory() ? 'a directory' : 'not a regular file'
  const shown = artifactShownPath(root, resolved, target)
  throw Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
}

/**
 * Read one contained case file as a discriminated `ReadResult`:
 * `ok | absent | escaped | unreadable`.
 */
export function readTextResult(
  runDir: string,
  target: string,
  opts?: { readonly rejectSymlinks?: boolean | undefined },
): ReadTextResult {
  let resolved: ContainedPath
  try {
    resolved = assertContainedPath(path.resolve(runDir), target, {
      rejectSymlinks: opts?.rejectSymlinks === true,
    }).target
  } catch (error) {
    const err = error instanceof Error ? error : new Error(errorMessageOf(error) || 'containment check failed')
    if (errorNameOf(error) === 'GrammarError') {
      return { ok: false, status: 'escaped', error: err }
    }
    return { ok: false, status: 'unreadable', error: err }
  }
  try {
    assertRegularFileStat(resolved, path.resolve(runDir), target)
    return { ok: true, status: 'ok', value: fs.readFileSync(resolved, 'utf8') }
  } catch (error) {
    const code = errorCodeOf(error)
    // A directory or a permission failure is named as the artifact, never as a
    // kernel errno: the gates that read JSON directly owe the same sentence the
    // rest of the case reader uses (BUG-744), and reads and writes share one
    // classifier rather than each keeping its own errno table (BUG-787).
    const category = fsFailureCategoryOf(error)
    const kind = category === 'directory' ? 'a directory' : category === 'permission' ? 'unreadable' : null
    const shown = artifactShownPath(path.resolve(runDir), resolved, target)
    const err = kind !== null
      ? Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
      : error instanceof Error ? error : new Error(errorMessageOf(error) || 'read failed')
    if (isMissingFsError(error)) {
      return { ok: false, status: 'absent', error: err, code }
    }
    return { ok: false, status: 'unreadable', error: err, code }
  }
}

/**
 * Read and parse a contained case JSON object as a discriminated `ReadResult`:
 * `ok | absent | escaped | corrupt | unreadable`.
 */
export function readJsonObject(
  runDir: string,
  target: string,
  opts?: { readonly rejectSymlinks?: boolean | undefined },
): ReadJsonResult {
  const text = readTextResult(runDir, target, opts)
  if (!text.ok) return text
  return parseJsonObject(text.value, target)
}

/**
 * Exhaustive message formatter for failed ReadResult outcomes.
 */
export function describeReadFailure(result: ReadFailure): string {
  switch (result.status) {
    case 'absent':
    case 'escaped':
    case 'corrupt':
    case 'unreadable':
      return result.error.message || result.status
    default:
      return assertNever(result.status, 'ReadResult.status')
  }
}

/**
 * A portable sentence for a failed artifact read: names the artifact and the
 * class of failure, never a kernel errno or an absolute path.
 */
export function describeArtifactProblem(rel: string, result: { readonly status: string }): string {
  if (result.status === 'absent') return `${rel} is missing`
  if (result.status === 'escaped') return `${rel} escapes the case`
  if (result.status === 'corrupt') return `${rel} must be a JSON object`
  return `${rel} is not a regular file`
}

/**
 * An artifact read that the caller can report as data: a grammar violation or an
 * fs failure (EISDIR, EACCES, ENOTDIR). A programming error is not one.
 */
export function isArtifactReadError(error: unknown): boolean {
  // An fs failure carries both a code and the syscall it failed in; a Node
  // TypeError also carries a code, and must stay a programming error.
  if (errorNameOf(error) === 'GrammarError') return true
  if (!error || typeof error !== 'object') return false
  const record = error as Record<string, unknown>
  return typeof record.code === 'string' && typeof record.syscall === 'string'
}

/**
 * A reader bound to one case root. Every method takes the case-relative or
 * absolute path the caller already builds; the containment walk decides.
 */
export function caseFiles(runDir: string): CaseFilesHandle {
  const root = path.resolve(runDir)
  const contained = (target: string): ContainedPath => assertContainedPath(root, target).target
  return {
    root,
    /** The contained absolute path (for a parser that needs a path, not text). */
    path(target: string): ContainedPath {
      return contained(target)
    },
    exists(target: string): boolean {
      const resolved = contained(target)
      try {
        fs.statSync(resolved)
        return true
      } catch (error) {
        if (isMissingFsError(error)) return false
        if (errorCodeOf(error) === undefined) throw error
        // existsSync answered false for an EACCES parent, so a gate reported the
        // existing artifact as missing (BUG-888). An entry that cannot be
        // stat'ed is unreadable data naming the artifact, never missing.
        throw artifactUnreadableError(error, root, resolved, target)
      }
    },
    read(target: string): string {
      const resolved = contained(target)
      try {
        assertRegularFileStat(resolved, root, target)
        return fs.readFileSync(resolved, 'utf8')
      } catch (error) {
        // A directory or a permission failure is data the gate names, never a
        // kernel errno the operator has to decode (CHARTER §3), and never a
        // host path: the diagnostic carries the run-relative artifact (BUG-744).
        const code = errorCodeOf(error)
        const category = fsFailureCategoryOf(error)
        const kind = category === 'directory' ? 'a directory' : category === 'permission' ? 'unreadable' : null
        if (kind !== null) {
          const shown = artifactShownPath(root, resolved, target)
          throw Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
        }
        throw error
      }
    },
    /**
     * The regular-file diagnostic a gate reports for a target: `null` when the
     * entry is a file, otherwise the sentence to name. One reader, so a gate,
     * the brief writer, and a projection agree on what a missing directory-swap
     * looks like (BUG-744/745).
     */
    requireFile(target: string): string | null {
      const resolved = contained(target)
      const shown = artifactShownPath(root, resolved, target)
      const kind = this.kind(resolved)
      if (kind === 'file') return null
      if (kind === 'missing') return `${shown} is missing`
      if (kind === 'dir') return `${shown} is a directory, not a regular file`
      if (kind === 'unreadable') return `${shown} is unreadable, not a regular file`
      return `${shown} is not a regular file`
    },
    /**
     * The entry kind of a contained path: `file`, `dir`, `other`, or `missing`.
     * A gate that requires a *regular file* asks this, not `exists`: a directory
     * exists but is not the artifact.
     */
    kind(target: string): 'file' | 'dir' | 'other' | 'missing' | 'unreadable' {
      const resolved = contained(target)
      let stat: fs.Stats
      try {
        stat = fs.statSync(resolved)
      } catch (error) {
        if (isMissingFsError(error)) return 'missing'
        if (error && typeof error === 'object' && 'syscall' in error && error.syscall) return 'unreadable'
        throw error
      }
      if (stat.isFile()) return 'file'
      if (stat.isDirectory()) return 'dir'
      return 'other'
    },
    stat(target: string): fs.Stats | null {
      const resolved = contained(target)
      try {
        return fs.statSync(resolved)
      } catch (error) {
        if (isMissingFsError(error)) return null
        throw error
      }
    },
    /** File names under a contained directory. */
    list(target: string): string[] {
      const resolved = contained(target)
      try {
        return fs.readdirSync(resolved)
      } catch (error) {
        if (errorCodeOf(error) === undefined) throw error
        throw artifactListError(error, root, resolved, target)
      }
    },
    /** `Dirent` entries under a contained directory. */
    dirents(target: string): fs.Dirent[] {
      const resolved = contained(target)
      try {
        return fs.readdirSync(resolved, { withFileTypes: true })
      } catch (error) {
        if (errorCodeOf(error) === undefined) throw error
        throw artifactListError(error, root, resolved, target)
      }
    },
  }
}

/**
 * A renderable run bundle: `state.json` and `RUN_RECORD.md` both exist inside the
 * case. A state-only directory is a tampered/hand-made bundle, not something the
 * host may bind or the cockpit may render; containment failures answer false.
 * The spec's protected-root refusal keeps its own `state.json` probe.
 */
export function isRenderableRun(runDir: unknown): boolean {
  if (typeof runDir !== 'string' || !path.isAbsolute(runDir)) return false
  try {
    const files = caseFiles(runDir)
    return files.exists('state.json') && files.exists('RUN_RECORD.md')
  } catch (error) {
    if (isArtifactReadError(error)) return false
    throw error
  }
}

/**
 * The one FINAL predicate: `deliverables/FINAL.md` counts only when it is a
 * regular file inside the case with no symlinked segment. A symlinked parent or
 * leaf fails G18; a directory is present but not a file; a missing file is
 * absent. Gate, route, projection, process, and publish all consume this.
 */
export function finalFile(runDir: string): FinalFileInfo {
  const root = path.resolve(runDir)
  const { target } = assertContainedPath(root, 'deliverables/FINAL.md', { rejectSymlinks: true })
  let stat: fs.Stats | null = null
  try {
    stat = fs.lstatSync(target)
  } catch (error) {
    if (isMissingFsError(error)) stat = null
    else if (errorCodeOf(error) === undefined) throw error
    else throw artifactUnreadableError(error, root, target, 'deliverables/FINAL.md')
  }
  return {
    path: target,
    exists: stat !== null,
    isFile: Boolean(stat?.isFile()),
  }
}
