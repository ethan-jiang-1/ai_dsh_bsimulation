import fs from 'node:fs'
import path from 'node:path'
import { isRenderableRun } from './read.ts'
import { canonicalPath, dshHomeRoots, insidePath, RUN_SET_MARKER } from './paths.ts'
import { codedError, errorCodeOf } from './value.ts'

export type ResolvedTargetSource = 'argument' | 'env' | 'setup' | 'ancestor'

export type ResolvedTarget =
  | { readonly kind: 'run'; readonly run: string; readonly runSet: string; readonly source: ResolvedTargetSource }
  | { readonly kind: 'runSet'; readonly runSet: string; readonly source: ResolvedTargetSource }
  | { readonly kind: 'workspace'; readonly workspace: string; readonly runSet: string; readonly source: ResolvedTargetSource }

export interface WorkspaceBoundaryOptions {
  readonly packRoot?: string | undefined
  readonly home?: string | undefined
}

export interface AssertWorkspaceOptions extends WorkspaceBoundaryOptions {
  readonly create?: boolean | undefined
}

export interface ResolveTargetOptions {
  readonly explicit?: string | null | undefined
  readonly env?: string | null | undefined
  readonly record?: string | null | undefined
  readonly cwd?: string | undefined
}

/** A run set is `<something>/runs`-shaped content: a marker or a real run child. */
export function qualifiesAsRunSet(dir: string): boolean {
  try {
    if (!fs.statSync(dir).isDirectory()) return false
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return false
    throw error
  }
  if (fs.existsSync(path.join(dir, '.bizsim.json'))) return true
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .some(entry => entry.isDirectory() && !entry.name.startsWith('.') && fs.existsSync(path.join(dir, entry.name, 'state.json')))
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return false
    throw error
  }
}

/** A workspace is a directory whose `runs/` is a real qualifying directory. */
export function qualifiesAsWorkspace(dir: string): boolean {
  const runs = path.join(dir, 'runs')
  try {
    if (fs.lstatSync(runs).isSymbolicLink()) return false
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return false
    throw error
  }
  return qualifiesAsRunSet(runs)
}

/** A typed refusal: `code` is what the routes and doctor report. */
function runSetRefusal(code: string, message: string): Error & { code: string } {
  return codedError(code, message)
}

/**
 * The one owner of the run-set path: `<workspace>/runs` is a real directory
 * inside the workspace. Missing is legal (the caller may create it); a directory
 * is legal; a symlink or a non-directory is refused with the link and target
 * named, so no consumer follows it to write or read outside the workspace.
 *
 * `lstat`, not `stat`: the point is the directory entry, not what it resolves to.
 */
export function runSetDir(workspace: string): string {
  const root = path.resolve(workspace)
  const runs = path.join(root, 'runs')
  let stat: fs.Stats | null = null
  try {
    stat = fs.lstatSync(runs)
  } catch {
    stat = null
  }
  if (stat === null) return runs
  if (stat.isSymbolicLink()) {
    let target = ''
    try {
      target = canonicalPath(runs)
    } catch {
      target = ''
    }
    throw runSetRefusal(
      'symlink-runs',
      `workspace ${root} has a symlinked runs directory (${runs} -> ${target || 'unresolved'}); `
      + 'move the real run set into the workspace and pass the project directory',
    )
  }
  if (!stat.isDirectory()) {
    throw runSetRefusal(
      'runs-not-directory',
      stat.isFile()
        ? `workspace ${root}: ${runs} is a file, not a run set directory; move it or choose another workspace`
        : `workspace ${root} has a runs path that is not a directory (${runs}); `
          + 'remove it or pass a project whose runs/ is a real directory',
    )
  }
  return runs
}

/**
 * The run-set refusal, shared by the read resolver and the write guard.
 *
 * A run set is not a workspace: reading `<runSet>/runs` answers "no runs" for a
 * directory full of them, and writing there scatters product data into a nested
 * `<runSet>/runs` no command lists. A directory that qualifies as both stays a
 * workspace. `resolved` is compared canonically; `shown` is what the caller
 * typed, so the message names the path the user can fix.
 */
function assertNotInsideRunBundle(resolved: string, shown: string = resolved): void {
  let ancestor = path.dirname(canonicalPath(resolved))
  for (;;) {
    if (fs.existsSync(path.join(ancestor, 'state.json'))) {
      throw codedError(
        'workspace-in-run-bundle',
        `workspace ${shown} is inside an existing run bundle (${ancestor}); choose a project directory outside it`,
      )
    }
    const parent = path.dirname(ancestor)
    if (parent === ancestor) break
    ancestor = parent
  }
}

function refuseRunSet(resolved: string, shown: string = resolved): void {
  const canonical = canonicalPath(resolved)
  assertNotInsideRunBundle(canonical, shown)
  if (isRenderableRun(canonical)) {
    const parent = path.dirname(canonical)
    const project = path.basename(parent) === 'runs' ? path.dirname(parent) : parent
    throw codedError(
      'run-bundle-as-workspace',
      `workspace ${shown} is a run bundle, not a project directory; pass ${project} as the workspace`,
    )
  }
  if (qualifiesAsRunSet(canonical) && !qualifiesAsWorkspace(canonical)) {
    throw codedError(
      'run-set-as-workspace',
      `workspace ${shown} is a run set, not a project directory; pass ${path.dirname(resolved)}`,
    )
  }
}

/**
 * The one resolver for a workspace input (argument, env, or setup record).
 */
export function workspaceOfInput(
  value: string,
  source = 'argument',
): { workspace: string; runSet: string; source: string } {
  const resolved = path.resolve(value)
  let stat: fs.Stats
  try {
    stat = fs.statSync(resolved)
  } catch {
    throw codedError('workspace-missing', `workspace ${value} does not exist; create it first or pass an existing directory`)
  }
  if (!stat.isDirectory()) throw codedError('workspace-not-directory', `workspace ${value} is not a directory`)
  // Keep the caller's spelling in the answer: a read path must not rewrite the
  // directory a user typed. The run-set path is validated before `refuseRunSet`
  // reads it, so even that predicate cannot follow a link.
  const runSet = runSetDir(resolved)
  refuseRunSet(resolved, value)
  return { workspace: resolved, runSet, source }
}

function requireDirectory(value: string, label: string): string {
  const resolved = canonicalPath(value)
  let stat: fs.Stats
  try {
    stat = fs.statSync(resolved)
  } catch {
    throw codedError(
      label === 'workspace' ? 'workspace-missing' : 'target-missing',
      `${label} ${value} does not exist; create it first or pass an existing directory`,
    )
  }
  if (!stat.isDirectory()) {
    throw codedError(
      label === 'workspace' ? 'workspace-not-directory' : 'target-not-directory',
      `${label} ${value} is not a directory`,
    )
  }
  return resolved
}

/**
 * One classifier for every read path. Explicit input wins, then the env value,
 * then the recorded workspace, then the nearest qualifying ancestor. Returns
 * { kind, workspace, runSet, source } or throws with actionable commands.
 */
export function resolveTarget({
  explicit = null,
  env = process.env.BSIM_WORKSPACE ?? null,
  record = null,
  cwd = process.cwd(),
}: ResolveTargetOptions = {}): ResolvedTarget {
  const candidates: [string, ResolvedTargetSource][] = []
  if (typeof explicit === 'string' && explicit.trim() !== '') candidates.push([explicit, 'argument'])
  else if (typeof env === 'string' && env.trim() !== '') candidates.push([env, 'env'])
  else if (typeof record === 'string' && record.trim() !== '') candidates.push([record, 'setup'])

  for (const [value, source] of candidates) {
    const resolved = requireDirectory(value, 'target')
    if (fs.existsSync(path.join(resolved, 'state.json'))) {
      return { kind: 'run', run: resolved, runSet: path.dirname(resolved), source }
    }
    if (qualifiesAsRunSet(resolved) && !qualifiesAsWorkspace(resolved)) {
      return { kind: 'runSet', runSet: resolved, source }
    }
    return { kind: 'workspace', workspace: resolved, runSet: runSetDir(resolved), source }
  }

  let dir: string = canonicalPath(cwd)
  for (;;) {
    if (qualifiesAsWorkspace(dir)) {
      return { kind: 'workspace', workspace: dir, runSet: runSetDir(dir), source: 'ancestor' }
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error('no workspace resolved; pass --workspace <dir>, set BSIM_WORKSPACE, or run bsim setup --workspace <dir>')
}

/** The pack/home/DSH-root refusals, shared by existing and to-be-created paths. */
function refuseProtected(target: string, { packRoot, home }: WorkspaceBoundaryOptions): void {
  if (packRoot && insidePath(packRoot, target)) {
    throw codedError('workspace-in-pack', `workspace ${target} is inside the pack (${packRoot}); choose a project directory outside it`)
  }
  const homes: string[] = []
  if (home) homes.push(path.resolve(home))
  for (const root of dshHomeRoots()) {
    if (!homes.includes(root)) homes.push(root)
  }
  for (const homeRoot of homes) {
    if (insidePath(homeRoot, target)) {
      throw codedError('workspace-in-home', `workspace ${target} is inside the DSH home (${homeRoot}); choose a project directory outside it`)
    }
    if (insidePath(target, homeRoot)) {
      throw codedError('workspace-in-home', `DSH home ${homeRoot} is inside the workspace (${target}); choose a project directory outside it`)
    }
    for (const [label, guarded] of [
      ['profiles tree', path.join(homeRoot, 'profiles')],
      ['session state', path.join(homeRoot, 'sessions')],
      ['deployment metadata', path.join(homeRoot, 'bizsim')],
      ['workspace documents', path.join(homeRoot, 'workspace-documents')],
    ] as const) {
      if (insidePath(guarded, target)) {
        throw codedError(
          'workspace-in-protected-root',
          `workspace ${target} is inside the ${label} (${guarded}); choose a project directory outside it`,
        )
      }
    }
  }
}

/**
 * Refuse the filesystem root and every pack/DSH-owned protected root.
 */
export function assertWorkspaceBoundary(target: string, { packRoot, home }: WorkspaceBoundaryOptions = {}): string {
  if (path.dirname(target) === target) {
    throw codedError('workspace-root', `workspace ${target} is the filesystem root; choose a project directory`)
  }
  assertNotInsideRunBundle(target)
  refuseProtected(target, { packRoot, home })
  return target
}

/**
 * Refuse a workspace inside the pack, the home, or a DSH-owned root — and a run
 * set or a run bundle, because every write entry passes through here.
 *
 * `create` is for the one caller allowed to make the directory (`bsim setup
 * --create`): the boundary checks run on the not-yet-existing path first, and
 * only an accepted path is created. Every refusal therefore leaves the
 * protected root untouched.
 */
export function assertWorkspace(dir: string, { packRoot, home, create = false }: AssertWorkspaceOptions = {}): string {
  let target: string
  try {
    target = requireDirectory(dir, 'workspace')
  } catch (error) {
    if (!create || fs.existsSync(dir)) throw error
    target = canonicalPath(dir)
    assertWorkspaceBoundary(target, { packRoot, home })
    fs.mkdirSync(target, { recursive: true, mode: 0o700 })
    return target
  }
  if (path.dirname(target) === target) {
    throw codedError('workspace-root', `workspace ${target} is the filesystem root; choose a project directory`)
  }
  if (fs.existsSync(path.join(target, 'state.json'))) {
    const parent = path.dirname(target)
    const project = path.basename(parent) === 'runs' ? path.dirname(parent) : parent
    throw codedError(
      'run-bundle-as-workspace',
      `workspace ${target} is a run bundle, not a project directory; pass ${project} as the workspace`,
    )
  }
  runSetDir(target)
  refuseRunSet(target, dir)
  assertWorkspaceBoundary(target, { packRoot, home })
  return target
}

/** True when `dir` exists and is a directory. */
export function isDirectoryPath(dir: string): boolean {
  try {
    return fs.statSync(dir).isDirectory()
  } catch (error) {
    const code = errorCodeOf(error) ?? ''
    if (['ENOENT', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG', 'EACCES', 'EPERM'].includes(code)) {
      return false
    }
    throw error
  }
}

/** True when `dir` exists and directly holds a `state.json` entry. */
export function hasDirectStateFile(dir: unknown): boolean {
  return typeof dir === 'string' && dir !== '' && fs.existsSync(dir) && fs.existsSync(path.join(dir, 'state.json'))
}

/** True when `runsDir` holds the `.bizsim.json` run-set marker. */
export function hasRunSetMarker(runsDir: string): boolean {
  return fs.existsSync(path.join(runsDir, RUN_SET_MARKER))
}

/** Enumerate `Dirent` entries in a run-set directory, or `[]` when absent. */
export function readRunSetEntries(runsRoot: string): fs.Dirent[] {
  if (!fs.existsSync(runsRoot)) return []
  try {
    return fs.readdirSync(runsRoot, { withFileTypes: true })
  } catch (error) {
    if (errorCodeOf(error) === 'ENOTDIR') {
      throw new Error(`${runsRoot} is a file, not a run set directory; move it or choose another workspace`)
    }
    throw error
  }
}
