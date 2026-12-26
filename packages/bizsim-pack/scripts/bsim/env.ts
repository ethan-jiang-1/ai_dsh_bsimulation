import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, type ExecFileSyncOptionsWithStringEncoding } from 'node:child_process'
import { canonicalPath, insidePath, packRoot } from '../../src/lib/paths.ts'
import { packIdentity, type PackIdentity } from '../../src/lib/pack-id.ts'
import {
  DEFAULT_PROFILE,
  SETUP_DIR,
  expandHome,
  readSetup,
  readSetupRegistry,
  resolveHome,
  resolveSetupProfile,
  setupLockPath,
  setupPath,
  setupProfiles,
  withSetupLock,
  writeSetupFileAtomic,
} from '../../src/lib/setup-record.ts'
import { asText, errorCodeOf, errorMessageOf, isRecord } from '../../src/lib/value.ts'

export {
  DEFAULT_PROFILE,
  SETUP_DIR,
  expandHome,
  readSetup,
  readSetupRegistry,
  resolveHome,
  resolveSetupProfile,
  setupLockPath,
  setupPath,
  setupProfiles,
  withSetupLock,
}

/** Default HTTP port reserved by `bsim setup` for the managed DSH profile. */
export const DEFAULT_PORT = 3132

/** Command invocation descriptor returned by `dshInvocation`. */
export interface DshInvocation {
  readonly file: string
  readonly args: readonly string[]
}

/** Package/profile manifest JSON shape returned by `readJson` and `profileManifest`. */
export interface PackageManifestJson {
  readonly name?: unknown
  readonly version?: unknown
  readonly dependencies?: Readonly<Record<string, unknown>> | undefined
  readonly dsh?: {
    readonly profile?: { readonly bundles?: readonly unknown[] | undefined } | undefined
    readonly bundle?: { readonly patch?: string | readonly unknown[] | undefined } | undefined
  } | undefined
  readonly [key: string]: unknown
}

/** Return the user's global `~/.dsh` root path. */
export function globalHomeRoot(): string {
  return path.join(os.homedir(), '.dsh')
}

/** True when `home` points at or inside the global `~/.dsh` root. */
export function isGlobalHome(home: string): boolean {
  // The exact global home and every descendant are global; a sibling `~/.dsh2`
  // is not. `insidePath` canonicalizes both sides.
  return insidePath(globalHomeRoot(), home)
}

/** Validate profile name and resolve `<home>/profiles/<profile>`. */
export function profileDir(home: string, profile: string = DEFAULT_PROFILE): string {
  if (typeof profile !== 'string' || profile === '' || profile === '.' || profile === '..'
    || profile.includes('/') || profile.includes('\\') || profile === 'node_modules') {
    throw new Error(`invalid profile name: ${JSON.stringify(profile)}`)
  }
  return path.join(home, 'profiles', profile)
}

/** Synchronously parse a UTF-8 JSON manifest object at `file`. */
export function readJson(file: string): PackageManifestJson {
  const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!isRecord(raw)) throw new Error(`${file}: expected a JSON object`)
  const dependencies = isRecord(raw.dependencies) ? raw.dependencies : undefined
  const rawDsh = isRecord(raw.dsh) ? raw.dsh : undefined
  const rawProfile = isRecord(rawDsh?.profile) ? rawDsh.profile : undefined
  const profile = rawProfile
    ? { ...rawProfile, bundles: Array.isArray(rawProfile.bundles) ? rawProfile.bundles : undefined }
    : undefined
  const dsh = rawDsh ? { ...rawDsh, profile } : undefined
  return { ...raw, dependencies, dsh }
}

function writeSetupRegistry(home: string, registry: unknown): void {
  writeSetupFileAtomic(home, `${JSON.stringify(registry, null, 2)}\n`)
}

function readRegistryProfiles(home: string): {
  readonly registry: ReturnType<typeof readSetupRegistry>
  readonly profiles: Record<string, Record<string, unknown>>
} {
  const registry = readSetupRegistry(home)
  // A null-prototype map makes assignment an own-property write for every name,
  // including `__proto__`, `constructor`, and `toString`; a plain `{}` would
  // invoke an inherited setter and then serialize as an empty registry.
  const profiles = Object.create(null) as Record<string, Record<string, unknown>>
  if (registry) {
    if (registry.schema === 1) {
      const { schema: _schema, ...clean } = registry.record
      profiles[registry.record.profile] = clean
    } else {
      for (const [name, entry] of Object.entries(registry.profiles)) profiles[name] = entry
    }
  }
  return { registry, profiles }
}

/** Merge one profile record into the registry, upgrading schema 1 on write. */
export function writeSetup(home: string, record: unknown): Record<string, unknown> {
  if (!isRecord(record) || typeof record.profile !== 'string' || record.profile === '') {
    throw new Error('writeSetup needs a record with a profile')
  }
  const profileName = record.profile
  return withSetupLock(home, () => {
    const { profiles } = readRegistryProfiles(home)
    const { schema: _schema, ...clean } = record
    const nextEntry: Record<string, unknown> = { ...clean, profile: profileName }
    profiles[profileName] = nextEntry
    writeSetupRegistry(home, { schema: 2, profiles })
    return nextEntry
  })
}

export type RemovedSetupSnapshot =
  | { readonly kind: 'schema1'; readonly record: Record<string, unknown> }
  | { readonly kind: 'profile'; readonly profile: string; readonly entry: Record<string, unknown> }

export interface RemoveSetupResult {
  readonly removed: string[]
  readonly file: string
  readonly snapshot?: RemovedSetupSnapshot | undefined
}

/**
 * Restore a single profile entry captured by `removeSetup`, merging it into
 * the current on-disk registry under `withSetupLock` so concurrent profile
 * writes are never clobbered.
 */
export function restoreSetupSnapshot(home: string, snapshot: RemovedSetupSnapshot): void {
  withSetupLock(home, () => {
    const { registry, profiles } = readRegistryProfiles(home)
    if (snapshot.kind === 'schema1' && !registry) {
      writeSetupRegistry(home, { schema: 1, ...snapshot.record })
      return
    }
    if (snapshot.kind === 'schema1') {
      const { schema: _schema, ...clean } = snapshot.record
      const name = typeof clean.profile === 'string' ? clean.profile : ''
      if (name !== '') profiles[name] = clean
    } else {
      profiles[snapshot.profile] = snapshot.entry
    }
    writeSetupRegistry(home, { schema: 2, profiles })
  })
}

/** Remove one profile entry; `profile` omitted removes the whole registry. */
export function removeSetup(home: string, profile?: string): RemoveSetupResult {
  const file = setupPath(home)
  const dir = path.dirname(file)
  let dirStat: fs.Stats | null = null
  try {
    dirStat = fs.lstatSync(dir)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return { removed: [], file }
    throw error
  }
  if (dirStat.isSymbolicLink()) throw new Error(`refusing to remove through a symbolic link: ${dir}`)
  try {
    fs.lstatSync(file)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR') return { removed: [], file }
    throw error
  }
  return withSetupLock(home, () => {
    try {
      fs.lstatSync(file)
    } catch (error) {
      const code = errorCodeOf(error)
      if (code === 'ENOENT' || code === 'ENOTDIR') return { removed: [], file }
      throw error
    }
    if (!profile) {
      fs.rmSync(file, { force: true })
      return { removed: ['*'], file }
    }
    const registry = readSetupRegistry(home)
    if (!registry) return { removed: [], file }
    if (registry.schema === 1) {
      if (registry.record.profile !== profile) return { removed: [], file }
      const snapshot: RemovedSetupSnapshot = { kind: 'schema1', record: { ...registry.record } }
      fs.rmSync(file, { force: true })
      return { removed: [profile], file, snapshot }
    }
    if (!Object.hasOwn(registry.profiles, profile)) return { removed: [], file }
    const removedEntry = registry.profiles[profile]
    const snapshot: RemovedSetupSnapshot | undefined = removedEntry
      ? { kind: 'profile', profile, entry: { ...removedEntry } }
      : undefined
    const profiles = Object.create(null) as Record<string, Record<string, unknown>>
    for (const [name, entry] of Object.entries(registry.profiles)) {
      if (name !== profile) profiles[name] = entry
    }
    if (Object.keys(profiles).length === 0) {
      fs.rmSync(file, { force: true })
    } else {
      writeSetupRegistry(home, { schema: 2, profiles })
    }
    return { removed: [profile], file, ...(snapshot ? { snapshot } : {}) }
  })
}

/** The profile's user patch file. */
function profilePatchFile(home: string, profile: string = DEFAULT_PROFILE): string {
  return path.join(profileDir(home, profile), 'cordis.patch.yml')
}

/** Read the profile patch as text; a missing file reads as empty. */
export function readProfilePatch(home: string, profile: string = DEFAULT_PROFILE): { readonly file: string; readonly text: string } {
  const file = profilePatchFile(home, profile)
  return { file, text: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '' }
}

/** Replace the profile patch atomically, keeping its mode. */
export function writeProfilePatch(file: string, text: string): void {
  let component = path.resolve(file)
  for (let depth = 0; depth < 4; depth += 1) {
    let stat: fs.Stats | null = null
    try {
      stat = fs.lstatSync(component)
    } catch (error) {
      if (errorCodeOf(error) !== 'ENOENT') throw error
    }
    if (stat?.isSymbolicLink()) {
      throw new Error(`refusing to write the profile patch through a symbolic link: ${component}`)
    }
    const parent = path.dirname(component)
    if (parent === component) break
    component = parent
  }
  let mode = 0o644
  try {
    mode = fs.statSync(file).mode & 0o777
  } catch (error) {
    if (errorCodeOf(error) !== 'ENOENT') throw error
    mode = 0o644
  }
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`)
  try {
    fs.writeFileSync(tmp, text, { encoding: 'utf8', mode })
    fs.chmodSync(tmp, mode)
    fs.renameSync(tmp, file)
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

/** Read the profile's `package.json` manifest or return null when absent. */
export function profileManifest(home: string, profile: string = DEFAULT_PROFILE): PackageManifestJson | null {
  const file = path.join(profileDir(home, profile), 'package.json')
  if (!fs.existsSync(file)) return null
  return readJson(file)
}

/** Path where `dsh-bizsim-pack` is installed inside the given profile. */
export function installedPackDir(home: string, profile: string = DEFAULT_PROFILE): string {
  return path.join(profileDir(home, profile), 'node_modules', 'dsh-bizsim-pack')
}

/**
 * Check every installed preset's skill root. `presets/` missing, a role without
 * `skills/`, and an empty `skills/` are the same "mounts with no procedures"
 * failure, so none of them may collapse into an empty loop that passes.
 */
export function skillRootCheck(dir: string): { readonly ok: boolean; readonly detail: string } {
  const presetsDir = path.join(dir, 'node_modules/dsh-bizsim-pack/presets')
  let roles: string[] = []
  try {
    roles = fs.readdirSync(presetsDir, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .sort()
  } catch {
    roles = []
  }
  if (roles.length === 0) {
    return {
      ok: false,
      detail: `no preset role under ${path.relative(dir, presetsDir)}/ in the installed pack; the preset mounts with no procedures`,
    }
  }
  const emptyRoles: string[] = []
  for (const role of roles) {
    const skillsDir = path.join(presetsDir, role, 'skills')
    let skillFiles = 0
    try {
      for (const skill of fs.readdirSync(skillsDir)) {
        if (fs.existsSync(path.join(skillsDir, skill, 'SKILL.md'))) skillFiles += 1
      }
    } catch (error) {
      const code = errorCodeOf(error)
      if (code !== 'ENOENT' && code !== 'ENOTDIR') {
        return {
          ok: false,
          detail: `unreadable ${path.relative(dir, skillsDir)} in the installed pack: ${errorMessageOf(error)}`,
        }
      }
      skillFiles = 0
    }
    if (skillFiles === 0) emptyRoles.push(role)
  }
  if (emptyRoles.length > 0) {
    return {
      ok: false,
      detail: `no SKILL.md under presets/${emptyRoles.join(', presets/')}/skills in the installed pack; the preset mounts with no procedures`,
    }
  }
  return { ok: true, detail: 'every preset skill root holds at least one SKILL.md' }
}

/** Return the running pack root directory and computed pack identity digests. */
export function currentPack(): { readonly root: string; readonly identity: PackIdentity } {
  return { root: packRoot(), identity: packIdentity() }
}

/** Resolve the `dsh` executable from a setup record without treating flag strings as binaries. */
export function recordedDshOf(
  setup: { readonly dsh?: unknown; readonly dshArgs?: readonly unknown[] | undefined } | null | undefined,
): string | undefined {
  const firstArg = setup?.dshArgs?.[0]
  const setupIsNode = typeof setup?.dsh === 'string' && /(?:^|[\\/])node(?:\.exe)?$/i.test(setup.dsh)
  if (setupIsNode && typeof firstArg === 'string' && /\.(?:mjs|cjs|js)$/i.test(firstArg)) return firstArg
  return typeof setup?.dsh === 'string' && setup.dsh !== '' ? setup.dsh : undefined
}

/** One executable + fixed args; a source CLI runs through Node. */
export function dshInvocation(flags: Readonly<Record<string, unknown>> = {}): DshInvocation {
  const raw = asText(flags.dsh ?? process.env.DSH_BIN ?? 'dsh', 'dsh')
  if (raw.endsWith('.ts')) {
    throw new Error(
      `a .ts source CLI needs a TypeScript loader the pack does not ship; pass the installed dsh binary or its .mjs/.js entry instead of ${raw}`,
    )
  }
  if (raw.endsWith('.mjs') || raw.endsWith('.js')) return { file: process.execPath, args: [raw] }
  return { file: raw, args: [] }
}

/** Run `dsh` synchronously using the resolved `DshInvocation` and UTF-8 output capture. */
export function runDsh(
  invocation: DshInvocation,
  args: readonly string[],
  options: Omit<ExecFileSyncOptionsWithStringEncoding, 'encoding'> = {},
): string {
  return execFileSync(invocation.file, [...invocation.args, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 180000,
    ...options,
    encoding: 'utf8',
  })
}

/** Query the installed `dsh --version` string or return null when unavailable/exiting non-zero. */
export function dshVersion(invocation: DshInvocation): string | null {
  try {
    return runDsh(invocation, ['--version'], { timeout: 90000 }).trim()
  } catch (error) {
    if (errorCodeOf(error) === 'ENOENT' || (isRecord(error) && error.status !== undefined)) return null
    throw error
  }
}

/** True when canonicalized `child` equals or is contained inside canonicalized `parent`. */
export function inside(parent: string, child: string): boolean {
  const rel = path.relative(canonicalPath(parent), canonicalPath(child))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/**
 * The bundles the profile selects, or `null` when its manifest is missing or has
 * no `dsh.profile.bundles` array. Three commands used to read this themselves
 * (setup, doctor, and now start), which is how a check ends up on one install
 * path and not another.
 */
export function profileBundles(home: string, profile: string = DEFAULT_PROFILE): unknown[] | null {
  try {
    const manifest: unknown = JSON.parse(fs.readFileSync(path.join(profileDir(home, profile), 'package.json'), 'utf8'))
    const dsh = isRecord(manifest) ? manifest.dsh : null
    const prof = isRecord(dsh) ? dsh.profile : null
    const bundles = isRecord(prof) ? prof.bundles : null
    return Array.isArray(bundles) ? bundles : null
  } catch (error) {
    const code = errorCodeOf(error)
    const name = error instanceof Error ? error.name : undefined
    if (code === 'ENOENT' || code === 'ENOTDIR' || name === 'SyntaxError') return null
    throw error
  }
}

/** The official bundle that owns the same two Agent Teams rows this pack inserts. */
export const AGENT_TEAM_PROFILE_BUNDLE = '@deepseek-ai/dsh-experimental-agent-team-profile'

/**
 * True when both owners of the Agent Teams rows are selected. The two layers are
 * not interchangeable: the official bundle disables `tool-subagent*`, and this
 * pack's presets declare `tool-subagent` to reach panelists and validators, so a
 * profile that carries both would lose a tool face depending on layer order.
 * One-of-two is a refusal, not a warning.
 */
export function agentTeamOwnerConflict(bundles: unknown): boolean {
  return Array.isArray(bundles)
    && bundles.includes('dsh-bizsim-pack')
    && bundles.includes(AGENT_TEAM_PROFILE_BUNDLE)
}
