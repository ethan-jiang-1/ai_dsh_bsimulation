import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { withFileLock } from './write.ts'

/** The default deployment profile name; a pack constant, not a user setting. */
export const DEFAULT_PROFILE = 'bizsim'
/** The home directory that holds the per-profile deployment registry. */
export const SETUP_DIR = 'bizsim'

export type SetupProfileMode = 'dedicated' | 'shared' | 'legacy'

export interface SetupPackRecord {
  readonly name: string
  readonly version: string
  readonly digest: string
}

export interface SetupWorkspaceRecord {
  readonly path: string
}

export interface SetupRecord {
  readonly schema?: number | undefined
  readonly home: string
  readonly profile: string
  readonly installSpec: string
  readonly port: number
  readonly pack: SetupPackRecord
  readonly workspaceDocuments?: string | undefined
  readonly binDir?: string | undefined
  readonly cli?: string | undefined
  readonly casesRoot?: string | undefined
  readonly workspace?: SetupWorkspaceRecord | undefined
  readonly profileMode?: SetupProfileMode | undefined
  readonly workspaceConfined?: boolean | undefined
  readonly dshArgs?: readonly string[] | undefined
  readonly [key: string]: unknown
}

export interface SetupRegistrySchema1 {
  readonly schema: 1
  readonly file: string
  readonly record: SetupRecord
}

export interface SetupRegistrySchema2 {
  readonly schema: 2
  readonly file: string
  readonly profiles: Record<string, SetupRecord>
}

export type SetupRegistry = SetupRegistrySchema1 | SetupRegistrySchema2

export interface SetupProfileEntry {
  readonly profile: string
  readonly record: SetupRecord
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function resolveHome(flags: { readonly home?: unknown } = {}): string {
  if (flags.home !== undefined && (typeof flags.home !== 'string' || flags.home.trim() === '')) {
    throw new Error('missing --home <dir>')
  }
  // Match @deepseek-ai/dsh-home-paths: blank values are unset, not the cwd.
  const env = [process.env.BSIM_HOME, process.env.DSH_HOME]
    .find((value): value is string => typeof value === 'string' && value.trim() !== '')
  const value = (typeof flags.home === 'string' ? flags.home : undefined) ?? env ?? path.join(os.homedir(), '.dsh')
  return path.resolve(expandHome(value))
}

/** Expand the same narrow tilde forms DSH accepts; leave other values alone. */
export function expandHome(value: string, homedir = os.homedir()): string {
  if (value === '~') return homedir
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(homedir, value.slice(2))
  return value
}

export function setupPath(home: string): string {
  return path.join(home, SETUP_DIR, 'setup.json')
}

/** Lock file sitting beside `setup.json` (`<home>/bizsim/.setup.lock`). */
export function setupLockPath(home: string): string {
  return path.join(path.dirname(setupPath(home)), '.setup.lock')
}

function assertRealSetupDir(dir: string, verb: 'write' | 'remove'): fs.Stats | null {
  let stat: fs.Stats | null = null
  try {
    stat = fs.lstatSync(dir)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw error
  }
  if (stat.isSymbolicLink()) {
    throw new Error(verb === 'remove'
      ? `refusing to remove through a symbolic link: ${dir}`
      : `refusing to write ${dir}: it is a symbolic link`)
  }
  if (!stat.isDirectory()) {
    throw new Error(`refusing to ${verb} ${dir}: it is not a directory`)
  }
  return stat
}

function assertRegularSetupFile(file: string): void {
  let stat: fs.Stats | null = null
  try {
    stat = fs.lstatSync(file)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    if (code === 'ENOENT' || code === 'ENOTDIR') return
    throw error
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`refusing to write ${file}: ${stat.isSymbolicLink() ? 'it is a symbolic link' : 'it is not a regular file'}`)
  }
}

/**
 * Serialize setup-registry read-modify-write operations using the shared
 * `withFileLock` primitive on `<home>/bizsim/.setup.lock`.
 */
export function withSetupLock<T>(home: string, fn: () => T): T {
  const dir = path.dirname(setupPath(home))
  if (assertRealSetupDir(dir, 'write') === null) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  }
  return withFileLock(setupLockPath(home), () => {
    assertRealSetupDir(dir, 'write')
    return fn()
  }, {
    subject: 'setup registry',
    missingMessage: lockDir => `setup registry directory is unavailable: ${lockDir}`,
  })
}

/**
 * Atomically replace `setup.json` via a same-directory temp file and rename,
 * refusing symlinked directories or leaves and cleaning up temp files on failure.
 */
export function writeSetupFileAtomic(home: string, data: string | Buffer): void {
  const file = setupPath(home)
  const dir = path.dirname(file)
  if (assertRealSetupDir(dir, 'write') === null) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  }
  assertRegularSetupFile(file)
  const tmp = path.join(dir, `.setup.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`)
  let committed = false
  try {
    fs.writeFileSync(tmp, data, { ...(Buffer.isBuffer(data) ? {} : { encoding: 'utf8' }), mode: 0o600 })
    fs.chmodSync(tmp, 0o600)
    fs.renameSync(tmp, file)
    committed = true
    fs.chmodSync(file, 0o600)
  } finally {
    if (!committed) fs.rmSync(tmp, { force: true })
  }
}

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function validateOptionalStrings(value: Record<string, unknown>, invalid: (detail: string) => Error): void {
  for (const key of ['workspaceDocuments', 'binDir', 'cli']) {
    if (value[key] !== undefined && (typeof value[key] !== 'string' || value[key].trim() === '')) {
      throw invalid(`${key} must be a non-empty string when present`)
    }
  }
  if (value.casesRoot !== undefined && (typeof value.casesRoot !== 'string' || value.casesRoot.trim() === '')) {
    throw invalid('casesRoot must be a non-empty string when present')
  }
}

function validateSetupRecord(value: unknown, file: string): SetupRecord {
  const invalid = (detail: string): Error => new Error(`invalid setup.json at ${file}: ${detail}`)
  if (!isPlainRecord(value)) throw invalid('expected an object')
  for (const key of ['home', 'profile', 'installSpec']) {
    const field = value[key]
    if (typeof field !== 'string' || field.trim() === '') throw invalid(`missing ${key}`)
  }
  validateOptionalStrings(value, invalid)
  if (value.workspace !== undefined) {
    if (!isPlainRecord(value.workspace)) throw invalid('workspace must be an object')
    if (typeof value.workspace.path !== 'string' || value.workspace.path.trim() === '') {
      throw invalid('workspace.path must be a non-empty string')
    }
  }
  if (typeof value.port !== 'number' || !Number.isInteger(value.port) || value.port < 1 || value.port > 65535) {
    throw invalid('port must be an integer between 1 and 65535')
  }
  if (!isPlainRecord(value.pack)) throw invalid('missing pack')
  if (
    typeof value.pack.name !== 'string'
    || typeof value.pack.version !== 'string'
    || typeof value.pack.digest !== 'string'
    || !/^[a-f0-9]{64}$/.test(value.pack.digest)
  ) {
    throw invalid('pack must name, version, and digest the installed package')
  }
  if (
    value.profileMode !== undefined
    && (typeof value.profileMode !== 'string' || !['dedicated', 'shared', 'legacy'].includes(value.profileMode))
  ) {
    throw invalid('profileMode must be dedicated, shared, or legacy')
  }
  if (value.workspaceConfined !== undefined && typeof value.workspaceConfined !== 'boolean') {
    throw invalid('workspaceConfined must be a boolean')
  }
  if (value.dshArgs !== undefined && (!Array.isArray(value.dshArgs) || value.dshArgs.some(arg => typeof arg !== 'string'))) {
    throw invalid('dshArgs must be an array of strings')
  }
  return value as SetupRecord
}

/**
 * Read the setup file as a registry. Schema 1 is the old one-record file; it
 * is accepted as one profile entry so a deployment can upgrade on the next
 * write without a forced migration.
 */
export function readSetupRegistry(home: string): SetupRegistry | null {
  const file = setupPath(home)
  if (!fs.existsSync(file)) return null
  const invalid = (detail: string): Error => new Error(`invalid setup.json at ${file}: ${detail}`)
  let value: unknown
  try {
    value = readJson(file)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw invalid(message)
  }
  if (!isPlainRecord(value)) throw invalid('expected an object')
  if (value.schema === 1) {
    const record = validateSetupRecord(value, file)
    return { schema: 1, file, record }
  }
  if (value.schema !== 2) throw invalid(`unsupported schema ${JSON.stringify(value.schema)}`)
  if (!isPlainRecord(value.profiles)) {
    throw invalid('schema 2 needs a profiles object')
  }
  const profiles = Object.create(null) as Record<string, SetupRecord>
  for (const [name, record] of Object.entries(value.profiles)) {
    if (name === '' || name === '.' || name === '..' || name === 'node_modules' || name.includes('/') || name.includes('\\')) {
      throw invalid(`invalid profile key ${JSON.stringify(name)}`)
    }
    if (isPlainRecord(record) && (record.profile === undefined || record.profile === name)) {
      profiles[name] = { ...validateSetupRecord({ ...record, profile: name }, file), profile: name }
    } else {
      throw invalid(`profile ${name} record does not name that profile`)
    }
  }
  return { schema: 2, file, profiles }
}

/** Every profile entry, schema 1 included, as `{profile, record}` rows. */
export function setupProfiles(home: string): SetupProfileEntry[] {
  const registry = readSetupRegistry(home)
  if (!registry) return []
  if (registry.schema === 1) return [{ profile: registry.record.profile, record: registry.record }]
  return Object.entries(registry.profiles)
    .map(([profile, record]) => ({ profile, record }))
    .sort((a, b) => a.profile.localeCompare(b.profile))
}

/**
 * The selected profile's record. Without a profile, a single entry is
 * unambiguous and the default profile wins over a multi-entry registry; a
 * caller that needs to reject ambiguity uses `setupProfiles`/`resolveSetupProfile`.
 */
export function readSetup(home: string, profile?: string | null): SetupRecord | null {
  const entries = setupProfiles(home)
  if (entries.length === 0) return null
  if (profile) return entries.find(entry => entry.profile === profile)?.record ?? null
  if (entries.length === 1) return entries[0]?.record ?? null
  return entries.find(entry => entry.profile === DEFAULT_PROFILE)?.record ?? null
}

/** The profile a command should use when none was passed explicitly. */
export function resolveSetupProfile(home: string, requested?: string | null): string {
  if (requested) return requested
  const entries = setupProfiles(home)
  const sole = entries[0]
  if (entries.length === 1 && sole) return sole.profile
  if (entries.some(entry => entry.profile === DEFAULT_PROFILE)) return DEFAULT_PROFILE
  return DEFAULT_PROFILE
}
