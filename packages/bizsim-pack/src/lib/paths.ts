import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GrammarError, RULE } from './document.ts'
import { asText } from './value.ts'

/** The run-set marker filename; bookkeeping, not a state file. */
export const RUN_SET_MARKER = '.bizsim.json'

export type CaseRootPath = string & { readonly __brand: 'CaseRootPath' }
export type WorkspaceRootPath = string & { readonly __brand: 'WorkspaceRootPath' }
export type ContainedPath = string & { readonly __brand: 'ContainedPath' }

export interface ContainedPathResult {
  readonly target: ContainedPath
  readonly canonical: ContainedPath
  readonly rel: string
}

export interface ContainPathOptions {
  readonly rejectSymlinks?: boolean | undefined
  readonly allowRoot?: boolean | undefined
  readonly requireDirectory?: boolean | undefined
}

export interface RealPathOptions {
  readonly label?: string | undefined
  readonly requireDir?: boolean | undefined
}

let cachedPackRoot: string | null = null

function errorCodeOf(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined
}

/**
 * Resolve the nearest ancestor carrying `cordis.patch.yml` and `package.json`.
 * @param startDir - Directory to begin searching upward from.
 * @returns Resolved BizSim pack root path.
 */
export function resolvePackRoot(startDir: string = path.dirname(fileURLToPath(import.meta.url))): string {
  let dir = path.resolve(startDir)
  for (let depth = 0; depth < 5; depth += 1) {
    if (fs.existsSync(path.join(dir, 'cordis.patch.yml')) && fs.existsSync(path.join(dir, 'package.json'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return path.resolve(startDir, '../..')
}

/**
 * Return the cached resolved root directory of the BizSim pack.
 * @returns Resolved BizSim pack root path.
 */
export function packRoot(): string {
  cachedPackRoot ??= resolvePackRoot()
  return cachedPackRoot
}

export function templateDir(): string {
  return path.join(packRoot(), 'scaffold/templates/run')
}

function resolveCanonical(value: string, hops = 0): string {
  if (hops > 32) {
    throw new GrammarError(RULE.SYMLINK, `symlink cycle while resolving ${value}`)
  }
  const absolute = path.resolve(value)
  try {
    return fs.realpathSync.native(absolute)
  } catch {
    /* missing leaf or dangling symlink; inspect segments below */
  }
  let linkTarget: string | null = null
  try {
    if (fs.lstatSync(absolute).isSymbolicLink()) {
      linkTarget = path.resolve(path.dirname(absolute), fs.readlinkSync(absolute))
    }
  } catch {
    linkTarget = null
  }
  if (linkTarget !== null) return resolveCanonical(linkTarget, hops + 1)
  const parent = path.dirname(absolute)
  if (parent === absolute) return absolute
  const resolvedParent = resolveCanonical(parent, hops)
  const joined = path.join(resolvedParent, path.basename(absolute))
  if (joined !== absolute) {
    let joinedIsLink = false
    try {
      joinedIsLink = fs.lstatSync(joined).isSymbolicLink()
    } catch {
      joinedIsLink = false
    }
    if (joinedIsLink) return resolveCanonical(joined, hops + 1)
  }
  return joined
}

/** Canonicalize the deepest existing ancestor (following dangling symlinks), then restore missing segments. */
export function canonicalPath(value: string): ContainedPath {
  return resolveCanonical(value, 0) as ContainedPath
}

/** True when `child` is `parent` or below it after symlink canonicalization. */
export function insidePath(parent: string, child: string): boolean {
  const rel = path.relative(canonicalPath(parent), canonicalPath(child))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function uncollapsedRelative(raw: string, resolvedRoot: string, canonicalRoot: string): string | null {
  // Preserve literal backslashes on POSIX so filenames like `a\b.md` walk as real segments.
  const normalized = path.sep === '/' ? raw : raw.replaceAll('\\', path.sep)
  if (!path.isAbsolute(normalized)) return normalized
  if (normalized === resolvedRoot || normalized === canonicalRoot) return ''
  if (normalized.startsWith(`${resolvedRoot}${path.sep}`)) return normalized.slice(resolvedRoot.length + 1)
  if (normalized.startsWith(`${canonicalRoot}${path.sep}`)) return normalized.slice(canonicalRoot.length + 1)
  return null
}

function walkContainedSegments(
  canonicalRoot: string,
  rawRel: string,
  targetPath: string,
  rejectSymlinks: boolean,
  requireDirectory = false,
): string {
  let cursor = canonicalRoot
  // A diagnostic names the run-relative artifact, never the host's absolute
  // path: the walker is the one place every write refusal is rendered (BUG-787).
  const shown = (absolute: string): string => {
    const rel = path.relative(canonicalRoot, absolute)
    return rel === '' ? targetPath : rel.split(path.sep).join('/')
  }
  for (const part of rawRel.split(path.sep)) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      cursor = path.dirname(cursor)
      if (!insidePath(canonicalRoot, cursor)) {
        throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`)
      }
      continue
    }
    cursor = path.join(cursor, part)
    let stat: fs.Stats | null = null
    try {
      stat = fs.lstatSync(cursor)
    } catch {
      stat = null
    }
    if (stat?.isSymbolicLink()) {
      let linkTarget = 'unresolved'
      try {
        linkTarget = fs.readlinkSync(cursor)
      } catch {
        linkTarget = 'unresolved'
      }
      if (rejectSymlinks) {
        throw new GrammarError(RULE.SYMLINK, `${shown(cursor)} is a symlink -> ${linkTarget}; refusing to write through it`)
      }
      const hop = canonicalPath(cursor)
      if (!insidePath(canonicalRoot, hop)) {
        throw new GrammarError(RULE.SYMLINK, `symlink ${shown(cursor)} -> ${linkTarget} leaves the case root; refusing to write through it`)
      }
      cursor = hop
    } else if (stat !== null && requireDirectory && !stat.isDirectory()) {
      throw new GrammarError(RULE.CONTAINMENT, `${shown(cursor)} is not a directory; a case path is a chain of real directories`)
    }
  }
  return cursor
}

/**
 * G17/G18: assert `targetPath` resolves strictly below `rootDir`, naming G18 when
 * a symlink inside `rootDir` escapes (or when `rejectSymlinks` forbids any
 * symlinked segment) and G17 on containment escape. `requireDirectory` also
 * refuses an existing non-directory component.
 */
export function assertContainedPath(
  rootDir: string,
  targetPath: string,
  { rejectSymlinks = false, allowRoot = false, requireDirectory = false }: ContainPathOptions = {},
): ContainedPathResult {
  // A path is a string with no NUL: coercing a number/object hides a caller bug.
  if (typeof targetPath !== 'string' || targetPath.includes('\0')) {
    throw new GrammarError(RULE.CONTAINMENT, 'target is not a path')
  }
  const resolvedRoot = path.resolve(rootDir)
  const canonicalRoot = canonicalPath(resolvedRoot)
  const raw = targetPath
  const rawRel = uncollapsedRelative(raw, resolvedRoot, canonicalRoot)
  const resolvedTarget = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(resolvedRoot, raw)
  if (rawRel === null) {
    const canonicalOutside = canonicalPath(resolvedTarget)
    const outsideRel = path.relative(canonicalRoot, canonicalOutside)
    if (rejectSymlinks && (outsideRel === '' || (!outsideRel.startsWith('..') && !path.isAbsolute(outsideRel)))) {
      throw new GrammarError(RULE.SYMLINK, `${targetPath} crosses an external symlink into ${resolvedRoot}; refusing to write through it`)
    }
    throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`)
  }
  const walked = walkContainedSegments(canonicalRoot, rawRel, targetPath, rejectSymlinks, requireDirectory)
  const canonicalTarget = canonicalPath(walked)
  const rel = path.relative(canonicalRoot, canonicalTarget)
  if ((!allowRoot && rel === '') || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`)
  }
  return {
    target: canonicalTarget,
    canonical: canonicalTarget,
    rel: rel.split(path.sep).join('/'),
  }
}

/**
 * The case-move guard: every existing component the caller was *named* must be a
 * real directory, so no symlink can relocate a case's source, destination, or
 * destination parent. `anchor` is the named root (its ancestors are the
 * environment and stay unjudged); `target` may be missing and is then created as
 * real directories. Built on the G18 walker so containment keeps one owner.
 */
export function assertRealPath(
  anchor: string,
  target: string,
  { label = 'case path', requireDir = true }: RealPathOptions = {},
): ContainedPathResult {
  try {
    return assertContainedPath(anchor, target, { rejectSymlinks: true, requireDirectory: requireDir })
  } catch (error) {
    if (!(error instanceof GrammarError)) throw error
    const detail = error.message.replace(/^G\d+:\s*/, '')
    throw new GrammarError(error.rule, `${label}: ${detail}`)
  }
}

/**
 * A renderer's output is never its input case. The target is judged twice: by its
 * spelling (a link written inside the case stays refused) and by its real location
 * (a link outside the case that resolves inside it is refused too). This is the
 * one rule `bsim pack` and `bsim export` share; a third renderer calls it rather
 * than re-implementing the comparison.
 */
export function assertOutputOutsideCase(caseDir: string, target: string, { label = 'output' }: { readonly label?: string } = {}): string {
  const source = path.resolve(caseDir)
  const file = path.resolve(target)
  const lexicalInside = file === source || file.startsWith(`${source}${path.sep}`)
  if (lexicalInside || insidePath(source, file)) {
    throw new Error(`${label} is inside the case: ${file}`)
  }
  return file
}

/** The explicitly configured DSH home, or null when the caller did not set one. */
function dshHome(): string | null {
  const raw = (process.env.DSH_HOME ?? '').trim() || (process.env.BSIM_HOME ?? '').trim()
  return raw === '' ? null : path.resolve(raw)
}

/**
 * Machine roots in text that is persisted inside a case become portable tokens:
 * the case root is `.`, the DSH home is `$DSH_HOME`, the OS home is `~`.
 * Callers keep the real path in what they print; only the on-disk copy travels.
 */
export function portableCaseText(runDir: string, text: unknown): string {
  let out = asText(text)
  const replaceRoot = (root: string, replacement: string): void => {
    if (root.length <= 1) return
    const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(
      new RegExp(`(^|[^A-Za-z0-9._-])${escaped}(?=$|[^A-Za-z0-9._-])`, 'g'),
      (_match, lead: string) => `${lead}${replacement}`,
    )
  }
  for (const root of [...new Set([path.resolve(runDir), canonicalPath(runDir)])].sort((left, right) => right.length - left.length)) {
    replaceRoot(root, '.')
  }
  const home = dshHome()
  if (home) replaceRoot(home, '$DSH_HOME')
  const userHome = os.homedir()
  if (userHome) replaceRoot(userHome, '~')
  return out
}

/**
 * The homes that can hold DSH-owned data: the explicitly configured home and
 * the spec's default `~/.dsh` fallback. A configured home does not make the
 * default global home writable. `portableCaseText` keeps using `dshHome()` so
 * trace output only rewrites a home the environment named.
 */
export function dshHomeRoots(): string[] {
  const roots: string[] = []
  const pushUnique = (candidate: string): void => {
    const resolved = path.resolve(candidate)
    if (!roots.some(root => canonicalPath(root) === canonicalPath(resolved))) {
      roots.push(resolved)
    }
  }
  for (const raw of [process.env.DSH_HOME, process.env.BSIM_HOME]) {
    if (typeof raw === 'string' && raw.trim() !== '') pushUnique(raw.trim())
  }
  pushUnique(path.resolve(os.homedir(), '.dsh'))
  return roots
}

/**
 * Roots that never hold a case: the pack, the profile tree, session state,
 * deployment metadata, the first-use workspace, and the home itself. A case
 * under the OS home is allowed; only a DSH-owned root is not.
 */
function protectedCaseRoots(): { label: string; path: string }[] {
  const roots = [{ label: 'pack', path: packRoot() }]
  for (const home of dshHomeRoots()) {
    roots.push(
      { label: 'profiles tree', path: path.join(home, 'profiles') },
      { label: 'session state', path: path.join(home, 'sessions') },
      { label: 'deployment metadata', path: path.join(home, 'bizsim') },
      { label: 'workspace documents', path: path.join(home, 'workspace-documents') },
    )
  }
  return roots
}

/**
 * G-target: a case this command creates must live in a run set —
 * `<workspace>/runs/<case>`. A bundle elsewhere is invisible to `bsim list` and
 * to the cockpit's Cases page, which read only the run set.
 */
export function assertRunSetChild(target: string): string {
  const resolved = path.resolve(target)
  if (path.basename(path.dirname(resolved)) !== 'runs') {
    throw new Error(`case target ${resolved} is not inside a run set; pass <workspace>/runs/case-<slug>`)
  }
  return resolved
}

/** Refuse a case root inside a DSH-owned root before the first write. */
export function assertCaseRoot(dir: string): string {
  const target = path.resolve(dir)
  for (const root of protectedCaseRoots()) {
    if (insidePath(root.path, target)) {
      throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the ${root.label} (${root.path}); choose a directory outside it`)
    }
  }
  for (const home of dshHomeRoots()) {
    if (insidePath(home, target)) {
      throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the DSH home (${home}); choose a directory outside it`)
    }
  }
  return target
}

export function assertCaseTarget(dir: string): string {
  const target = assertCaseRoot(dir)
  if (path.basename(target) === 'runs') {
    throw new GrammarError(RULE.CONTAINMENT, `case target ${target} is a run-set directory, not a case leaf; pass <workspace>/runs/<case>`)
  }
  if (fs.existsSync(target)) {
    const marker = fs.existsSync(path.join(target, '.bizsim.json'))
    let childRun = false
    try {
      childRun = fs.readdirSync(target).some(name => fs.existsSync(path.join(target, name, 'state.json')))
    } catch {
      childRun = false
    }
    if (marker || childRun) {
      throw new GrammarError(RULE.CONTAINMENT, `case target ${target} is a run set, not a case directory; pass <workspace>/runs/<case>`)
    }
  }
  let ancestor = path.dirname(target)
  for (;;) {
    if (fs.existsSync(path.join(ancestor, 'state.json'))) {
      throw new GrammarError(RULE.CONTAINMENT, `case target ${target} is inside an existing run bundle (${ancestor})`)
    }
    const parent = path.dirname(ancestor)
    if (parent === ancestor) break
    ancestor = parent
  }
  return target
}

/**
 * If `caseDir` no longer exists at its original path, check whether a matching
 * archived copy lives under `<parent>/.archive` and return a readable refusal.
 * Returns `null` for paths that were never archived so ordinary not-found errors stay intact.
 */
export function archivedReplacementHint(caseDir: string): string | null {
  const resolved = path.resolve(caseDir)
  const parent = path.dirname(resolved)
  if (path.basename(parent) === '.archive') return null
  try {
    fs.lstatSync(resolved)
    return null
  } catch (error) {
    const code = errorCodeOf(error)
    if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error
  }
  const archiveDir = path.join(parent, '.archive')
  let archiveStat: fs.Stats
  try {
    archiveStat = fs.lstatSync(archiveDir)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES') return null
    throw error
  }
  if (archiveStat.isSymbolicLink() || !archiveStat.isDirectory()) return null
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(archiveDir, { withFileTypes: true })
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES') return null
    throw error
  }
  const prefix = `${path.basename(resolved)}__`
  const matches = entries
    .filter(entry => entry.isDirectory() && !entry.isSymbolicLink() && entry.name.startsWith(prefix))
    .map(entry => entry.name)
    .sort()
    .reverse()
  const latest = matches[0]
  if (!latest) return null
  return `case was archived to ${path.join(archiveDir, latest)} (see .archive): ${resolved}`
}
