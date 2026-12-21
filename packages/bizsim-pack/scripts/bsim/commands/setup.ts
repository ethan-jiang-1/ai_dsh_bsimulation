import fs from 'node:fs'
import path from 'node:path'
import { optionalText, validateFlags, type CliCommand, type CliFlagSpec } from '../args.ts'
import { assertNoLegacyCasesEnv, assertWorkspace, assertWorkspaceBoundary } from '../workspace.ts'
import { canonicalPath } from '../../../src/lib/paths.ts'
import { refreshWorkspaceCliShims } from '../../../src/lib/pack-accept.ts'
import { packIdentity } from '../../../src/lib/pack-id.ts'
import { asText, errorCodeOf } from '../../../src/lib/value.ts'
import {
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  currentPack,
  dshInvocation,
  dshVersion,
  inside,
  globalHomeRoot,
  isGlobalHome,
  profileDir,
  readJson,
  readSetup,
  resolveHome,
  runDsh,
  skillRootCheck,
  writeSetup,
  type DshInvocation,
  type PackageManifestJson,
} from '../env.ts'

const SHIPPED_WEB_PROFILES = new Set(['web'])
const RESERVED_PROFILES = new Set(['desktop'])
const PACK_NAME = 'dsh-bizsim-pack'

function numberFlag(flags: Readonly<Record<string, unknown>>, name: string, fallback: number): number {
  if (flags[name] === undefined) return fallback
  const value = Number(flags[name])
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`--${name} must be a TCP port`)
  return value
}

function ensureDirectory(dir: string, label: string, mode = 0o700): void {
  let stat: fs.Stats | null = null
  try {
    stat = fs.statSync(dir)
  } catch {
    // Missing is fine; mkdir below creates it.
  }
  if (stat && !stat.isDirectory()) throw new Error(`${label} ${dir} exists but is not a directory`)
  if (!stat) {
    fs.mkdirSync(dir, { recursive: true, mode })
    fs.chmodSync(dir, mode)
  }
}

function shellQuote(value: unknown): string {
  return `'${asText(value).replaceAll("'", "'\\''")}'`
}

function commandOf(invocation: DshInvocation, args: readonly string[]): string {
  return [invocation.file, ...invocation.args, ...args].map(shellQuote).join(' ')
}

/** The path a `--dsh` flag should name: a node-run host's script, else the binary. */
function probeOf(invocation: DshInvocation): string {
  return invocation.args[0] ?? invocation.file
}

function profileBundles(manifest: PackageManifestJson): readonly unknown[] {
  const bundles = manifest.dsh?.profile?.bundles
  if (!Array.isArray(bundles)) throw new Error('profile manifest has no dsh.profile.bundles array')
  return bundles
}

/** Create or verify a web profile; returns whether this run created it. */
function ensureWebProfile(
  invocation: DshInvocation,
  home: string,
  profile: string,
  env: NodeJS.ProcessEnv,
): { readonly created: boolean; readonly manifest: PackageManifestJson } {
  const manifestFile = path.join(profileDir(home, profile), 'package.json')
  if (!fs.existsSync(manifestFile)) {
    // The host's `--from-default-profile` replaces the target directory. Refuse
    // a directory the product does not own rather than delete a user's files.
    const dir = profileDir(home, profile)
    let entries: string[] = []
    try {
      entries = fs.readdirSync(dir)
    } catch {
      entries = []
    }
    if (entries.length > 0) {
      throw new Error(
        `profile directory ${dir} already exists and is not a DSH profile; move it or choose another --profile (bsim setup will not replace it)`,
      )
    }
    if (RESERVED_PROFILES.has(profile)) {
      throw new Error(`profile ${profile} is reserved by the DSH application; choose a custom profile`)
    }
    if (SHIPPED_WEB_PROFILES.has(profile)) {
      runDsh(invocation, ['--profile', profile, '--dump-config'], { env })
    } else {
      runDsh(invocation, ['--profile', profile, '--from-default-profile', 'web', '--dump-config'], { env })
    }
    if (!fs.existsSync(manifestFile)) throw new Error(`profile ${profile} was not created by DSH`)
    return { created: true, manifest: readJson(manifestFile) }
  }
  const manifest = readJson(manifestFile)
  if (!profileBundles(manifest).includes('@deepseek-ai/dsh-web-app')) {
    throw new Error(`profile ${profile} exists without @deepseek-ai/dsh-web-app; create a web profile or install that bundle first`)
  }
  return { created: false, manifest }
}

const REMOVED_FLAGS: ReadonlyArray<readonly [string, string]> = [
  ['install', 'bsim setup no longer installs; use the DSH Plugins page or `dsh plugin --profile <p> add <spec>`'],
  ['from-tarball', 'bsim setup no longer installs; use the DSH Plugins page or `dsh plugin --profile <p> add file:<tarball>`'],
  ['link', 'bsim setup no longer installs; add the pack with `dsh plugin --profile <p> add <tarball-or-registry>`. For a development checkout only, use `add link:<pack>`.'],
  ['profile-mode', 'profile modes are removed: the profile belongs to the user; select the Lead preset in the client or Settings'],
  ['confine-workspace', 'workspace confinement is removed: configure the workspace-controller row yourself if you want it'],
  ['data', '--data was removed in 0.3.0; pass --workspace <project directory>'],
]

const REMOVED_FLAG_SPECS: Readonly<Record<string, CliFlagSpec>> = Object.fromEntries(
  REMOVED_FLAGS.map(([name, message]) => [name, { type: 'removed', message }]),
)

const SETUP_FLAGS: Readonly<Record<string, CliFlagSpec>> = {
  home: { type: 'string' },
  profile: { type: 'string' },
  workspace: { type: 'string', role: 'workspace', missingMessage: 'missing --workspace <dir>' },
  create: { type: 'boolean' },
  port: { type: 'string', allowNumber: true, missingMessage: '--port must be a TCP port' },
  dsh: { type: 'string' },
  'allow-global': { type: 'boolean' },
  json: { type: 'boolean' },
  ...REMOVED_FLAG_SPECS,
}

function executeSetupInner(
  flags: Record<string, string | boolean | undefined>,
  onWorkspaceCreated?: (workspace: string) => void,
): number {
  validateFlags(flags, SETUP_FLAGS)
  const home = resolveHome(flags)
  if (isGlobalHome(home) && flags['allow-global'] !== true) {
    throw new Error(
      `refusing to write the global DSH home (${globalHomeRoot()}); pass --allow-global only if this home is the intended target`,
    )
  }
  const pack = currentPack()
  if (inside(pack.root, home)) throw new Error(`home ${home} is inside the pack; choose a directory outside ${pack.root}`)
  const profile = optionalText(flags, 'profile', DEFAULT_PROFILE)
  profileDir(home, profile)
  if (RESERVED_PROFILES.has(profile)) {
    throw new Error(`profile ${profile} is reserved by the DSH application; choose a custom profile`)
  }
  const existing = readSetup(home, profile)
  const envWorkspace = (process.env.BSIM_WORKSPACE || '').trim()
  const requestedWorkspace = flags.workspace !== undefined
    ? flags.workspace
    : (envWorkspace !== '' ? envWorkspace : (existing?.workspace?.path ?? null))
  // Validate the port before touching the host: a usage error must not probe
  // or start anything.
  const port = numberFlag(flags, 'port', DEFAULT_PORT)
  // Preflight the host before `--create` makes a directory: a missing dsh must
  // not leave a workspace behind.
  const invocation = dshInvocation(flags)
  const version = dshVersion(invocation)
  if (!version) throw new Error('dsh not found; install DSH or pass --dsh <path> (or set DSH_BIN)')
  let wsTarget: string | null = null
  let wsCandidate: string | null = null
  if (requestedWorkspace !== null) {
    if (typeof requestedWorkspace !== 'string' || requestedWorkspace.trim() === '') throw new Error('missing --workspace <dir>')
    const candidate = path.resolve(requestedWorkspace)
    let lstat: fs.Stats | null = null
    try {
      lstat = fs.lstatSync(candidate)
    } catch {
      lstat = null
    }
    if (flags.create === true && lstat === null) {
      // Boundary checks run before touching home or creating anything: a failed
      // profile/pack check must not leave a created workspace behind.
      wsCandidate = assertWorkspaceBoundary(canonicalPath(candidate), { packRoot: pack.root, home })
    } else {
      wsTarget = assertWorkspace(candidate, { packRoot: pack.root, home, create: false })
    }
  }

  ensureDirectory(home, 'home')
  const activeWs = wsTarget ?? wsCandidate
  const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home, ...(activeWs ? { BSIM_WORKSPACE: activeWs } : {}) }
  const { manifest } = ensureWebProfile(invocation, home, profile, env)
  const bundles = profileBundles(manifest)
  if (bundles.includes('@deepseek-ai/dsh-experimental-agent-team-profile')) {
    throw new Error('the profile also selects @deepseek-ai/dsh-experimental-agent-team-profile; remove one Agent Teams layer before setup')
  }

  // Preflight: the pack must already be a profile layer. Nothing is written
  // before this passes, so a failed setup leaves the profile untouched.
  const installedRoot = path.join(profileDir(home, profile), 'node_modules', PACK_NAME)
  const installedManifest = path.join(installedRoot, 'package.json')
  if (!bundles.includes(PACK_NAME) || !fs.existsSync(installedManifest)) {
    throw new Error(
      `pack is not a profile layer; install it in the DSH Plugins page or with \`dsh plugin --profile ${profile} add <spec>\`, then rerun bsim setup`,
    )
  }
  const installedIdentity = packIdentity(installedRoot)
  if (installedIdentity.name !== PACK_NAME) {
    throw new Error(`installed package is ${installedIdentity.name}, not ${PACK_NAME}`)
  }
  const profileManifestFile = path.join(profileDir(home, profile), 'package.json')
  const profileManifest = readJson(profileManifestFile)
  const installedBundles = profileBundles(profileManifest)
  if (!installedBundles.includes(PACK_NAME)) {
    throw new Error(`${PACK_NAME} is not in dsh.profile.bundles; rerun dsh plugin add`)
  }
  if (!profileManifest.dependencies || !Object.hasOwn(profileManifest.dependencies, PACK_NAME)) {
    throw new Error(
      `profile manifest ${profileManifestFile} has ${PACK_NAME} in dsh.profile.bundles but not in dependencies; reinstall the pack with \`dsh plugin --profile ${profile} add <spec>\``,
    )
  }
  const cli = path.join(installedRoot, 'scripts', 'bsim', 'cli.mjs')
  let cliStat: fs.Stats | null = null
  try {
    cliStat = fs.statSync(cli)
  } catch {
    cliStat = null
  }
  if (!cliStat?.isFile()) {
    throw new Error(`installed pack has no scripts/bsim/cli.mjs at ${cli}; reinstall dsh-bizsim-pack in the profile`)
  }
  const skillRoot = skillRootCheck(profileDir(home, profile))
  if (!skillRoot.ok) {
    throw new Error(`installed pack has no preset skills: ${skillRoot.detail}; reinstall ${PACK_NAME} in the profile`)
  }
  if (wsCandidate) {
    wsTarget = assertWorkspace(wsCandidate, { packRoot: pack.root, home, create: true })
    onWorkspaceCreated?.(wsTarget)
  }

  const record = {
    home,
    profile,
    ...(wsTarget ? { workspace: { path: wsTarget } } : {}),
    port,
    installSpec: 'already-installed',
    pack: installedIdentity,
    dsh: invocation.file,
    dshArgs: invocation.args,
    dshCommand: commandOf(invocation, ['--profile', profile, '--port', String(port), '--no-open']),
    cli,
    installedAt: new Date().toISOString(),
    allowGlobal: flags['allow-global'] === true,
  }
  const written = writeSetup(home, record)
  if (wsTarget) {
    refreshWorkspaceCliShims(wsTarget)
  }

  if (flags.json === true) {
    process.stdout.write(`${JSON.stringify(written, null, 2)}\n`)
    return 0
  }
  process.stdout.write([
    `setup: ${home}`,
    `profile: ${profile}`,
    `pack: ${installedIdentity.name}@${installedIdentity.version}`,
    `workspace: ${wsTarget ?? '(none)'}`,
    '',
    `export DSH_HOME=${shellQuote(home)}`,
    ...(wsTarget ? [`export BSIM_WORKSPACE=${shellQuote(wsTarget)}`] : []),
    `bsim: ${shellQuote(cli)}`,
    record.dshCommand,
    ...(wsTarget ? [`bsim init --workspace ${shellQuote(wsTarget)} --bp <bp> --type quick_review`] : []),
    `bsim doctor --home ${shellQuote(home)} --profile ${shellQuote(profile)}`
    + (wsTarget ? ` --workspace ${shellQuote(wsTarget)}` : '')
    // A node-run host is probed through its script, not through `node`.
    + (probeOf(invocation) !== 'dsh' ? ` --dsh ${shellQuote(probeOf(invocation))}` : ''),
    '',
  ].join('\n'))
  return 0
}

function setupPathPresent(target: string): boolean {
  try {
    fs.lstatSync(target)
    return true
  } catch (error) {
    if (errorCodeOf(error) === 'ENOENT') return false
    throw error
  }
}

function executeSetup(flags: Record<string, string | boolean | undefined>): number {
  assertNoLegacyCasesEnv()
  let home: string | null = null
  let profilePath: string | null = null
  const createdWorkspaces: string[] = []
  try {
    home = resolveHome(flags)
    profilePath = profileDir(home, optionalText(flags, 'profile', DEFAULT_PROFILE))
  } catch {
    // Let the inner command produce the same validation error as before.
  }
  const hadHome = home === null ? true : setupPathPresent(home)
  const hadProfile = profilePath === null ? true : setupPathPresent(profilePath)
  try {
    return executeSetupInner(flags, (workspace) => {
      createdWorkspaces.push(workspace)
    })
  } catch (error) {
    for (const workspace of createdWorkspaces) fs.rmSync(workspace, { recursive: true, force: true })
    if (!hadProfile && profilePath !== null) fs.rmSync(profilePath, { recursive: true, force: true })
    if (!hadHome && home !== null) fs.rmSync(home, { recursive: true, force: true })
    throw error
  }
}

/** CLI command for `bsim setup ...`. */
export const setup = {
  usage: 'bsim setup [--home <dir>] [--profile <name>] [--workspace <dir>] [--create] [--port <n>] [--dsh <path>] [--allow-global] [--json]',
  positionalMax: 0,
  flags: SETUP_FLAGS,
  run({ flags }) {
    return Promise.resolve().then(() => executeSetup(flags))
  },
} satisfies CliCommand
