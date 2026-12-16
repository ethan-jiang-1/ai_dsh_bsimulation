/**
 * One disposable home + workspace for manual E2E work.
 *
 * `runtime/workspaces/e2e-sandbox/` is the only place probes, end-to-end GUI
 * runs, and their fixture cases write. It sits outside `runtime/harness-home`
 * and `runtime/default-bsim-workspace` on purpose: those are the operator's
 * data, and a test must never add a session or a run bundle to them.
 *
 * The root carries `.bsim-e2e.json`, so a cleanup can prove what it is about to
 * delete before removing it. Cases, sessions, and the home are never deleted
 * automatically (T-018); removal is an explicit `runtime-clean --e2e-sandbox`.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

/** Repo-relative root of the disposable E2E sandbox. */
export const E2E_SANDBOX_RELATIVE = 'runtime/workspaces/e2e-sandbox'
/** Marker kind written at the sandbox root. */
export const E2E_SANDBOX_KIND = 'bizsim-e2e-sandbox'
/** Sandbox directories and files, resolved from a repository root. */
export interface E2eSandboxPaths {
  readonly root: string
  readonly workspace: string
  readonly home: string
  readonly fixtures: string
  readonly marker: string
  readonly guiState: string
  readonly guiLog: string
}

/** Options for provisioning the sandbox's isolated home. */
export interface EnsureE2eHomeOptions {
  readonly root: string
  readonly dshBin?: string | null | undefined
}

const MARKER_FILE = '.bsim-e2e.json'
const PROFILE = 'bizsim'
const PACK = 'dsh-bizsim-pack'
const MARKER = {
  schema: 1,
  kind: E2E_SANDBOX_KIND,
  owner: 'tools/dev · probes/e2e',
  retention: 'disposable; explicit operator deletion only',
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sandboxRoot(root: string): string {
  return path.resolve(root, E2E_SANDBOX_RELATIVE)
}

/** Resolve the sandbox layout for `root` without touching the filesystem. */
export function e2eSandboxPaths(root: string): E2eSandboxPaths {
  const base = sandboxRoot(root)
  return {
    root: base,
    workspace: path.join(base, 'e2e'),
    home: path.join(base, 'home'),
    fixtures: path.join(base, 'fixtures'),
    marker: path.join(base, MARKER_FILE),
    guiState: path.join(base, 'gui.state'),
    guiLog: path.join(base, 'gui.log'),
  }
}

function markerProblem(root: string): string | null {
  const { marker } = e2eSandboxPaths(root)
  if (!fs.existsSync(marker)) return `missing ${MARKER_FILE}`
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(marker, 'utf8'))
  } catch {
    return `${MARKER_FILE} is unreadable`
  }
  if (!isRecord(parsed) || parsed.kind !== E2E_SANDBOX_KIND || parsed.schema !== 1) {
    return `${MARKER_FILE} is not a ${E2E_SANDBOX_KIND} marker`
  }
  return null
}

/** Why the root cannot be treated as the E2E sandbox, or null when it can. */
export function e2eSandboxMarkerProblem(root: string): string | null {
  return markerProblem(root)
}

/** Create the sandbox directories and marker; idempotent, fails closed on a foreign marker. */
export function ensureE2eSandbox(root: string): E2eSandboxPaths {
  const paths = e2eSandboxPaths(root)
  fs.mkdirSync(paths.root, { recursive: true })
  const problem = markerProblem(root)
  if (problem !== null) {
    if (fs.existsSync(paths.marker)) throw new Error(`E2E sandbox ${paths.root}: ${problem}`)
    fs.writeFileSync(paths.marker, `${JSON.stringify(MARKER, null, 2)}\n`)
  }
  fs.mkdirSync(paths.workspace, { recursive: true })
  fs.mkdirSync(paths.fixtures, { recursive: true })
  fs.mkdirSync(paths.home, { recursive: true })
  return paths
}

function profileReady(home: string): boolean {
  const profileDir = path.join(home, 'profiles', PROFILE)
  const manifestFile = path.join(profileDir, 'package.json')
  let manifest: unknown
  try {
    if (!fs.existsSync(path.join(profileDir, 'node_modules', PACK, 'package.json'))) return false
    manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'))
  } catch {
    return false
  }
  if (!isRecord(manifest) || !isRecord(manifest.dsh) || !isRecord(manifest.dsh.profile)) return false
  const bundles = manifest.dsh.profile.bundles
  return Array.isArray(bundles) && bundles.includes(PACK)
}

function dshCommand(root: string, dshBin: string | null | undefined): { command: string; args: readonly string[] } {
  if (typeof dshBin === 'string' && dshBin.trim() !== '') {
    return { command: path.resolve(dshBin.trim()), args: [] }
  }
  return {
    command: process.execPath,
    args: ['--import', 'tsx/esm', path.join(path.resolve(root), 'vendor/dsh/apps/cli/src/bin.ts')],
  }
}

function runDsh(root: string, dshBin: string | null | undefined, home: string, args: readonly string[]): void {
  const invocation = dshCommand(root, dshBin)
  const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home }
  delete env.BSIM_WORKSPACE
  const result = spawnSync(invocation.command, [...invocation.args, ...args], {
    cwd: path.resolve(root),
    env,
    encoding: 'utf8',
    timeout: 180_000,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    const tail = `${result.stderr}\n${result.stdout}`.trim().slice(-1200)
    throw new Error(`E2E sandbox profile setup failed (${result.status ?? result.signal ?? 'unknown'}): ${tail}`)
  }
}

function expandHome(value: string): string {
  if (value === '~') return os.homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(os.homedir(), value.slice(2))
  return path.resolve(value)
}

/**
 * Copy the operator's credential references into the sandbox home when it has none.
 * The source is read only; values are never logged. The sandbox is gitignored and
 * removed by the explicit sandbox cleanup, so no second durable copy is created.
 */
function copyCredentials(root: string, home: string): void {
  const target = path.join(home, '.credentials.yaml')
  if (fs.existsSync(target)) return
  const candidates = [
    process.env.BSIM_CREDENTIALS_HOME,
    path.join(path.resolve(root), 'runtime/harness-home'),
    path.join(os.homedir(), '.dsh'),
  ]
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || candidate.trim() === '') continue
    const source = path.join(expandHome(candidate.trim()), '.credentials.yaml')
    if (source === target) continue
    try {
      if (!fs.statSync(source).isFile()) continue
      fs.copyFileSync(source, target)
      fs.chmodSync(target, 0o600)
      return
    } catch {
      /* try the next source; a missing credential home is not a sandbox failure */
    }
  }
}

/**
 * Ensure the sandbox home has the BizSim web profile and the pack link. The
 * probe then owns a complete isolated world, never the operator's dev home.
 */
export function ensureE2eHome({ root, dshBin }: EnsureE2eHomeOptions): E2eSandboxPaths {
  const paths = ensureE2eSandbox(root)
  const profileDir = path.join(paths.home, 'profiles', PROFILE)
  if (!profileReady(paths.home)) {
    if (!fs.existsSync(path.join(profileDir, 'package.json'))) {
      runDsh(root, dshBin, paths.home, ['--profile', PROFILE, '--from-default-profile', 'web', '--dump-config'])
    }
    runDsh(root, dshBin, paths.home, ['plugin', '--profile', PROFILE, 'add', `link:${path.join(path.resolve(root), 'packages/bizsim-pack')}`])
    if (!profileReady(paths.home)) throw new Error(`E2E sandbox home ${paths.home} has no usable ${PROFILE} profile`)
  }
  copyCredentials(root, paths.home)
  return paths
}
