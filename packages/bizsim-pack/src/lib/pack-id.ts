import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { packRoot } from './paths.ts'
import { parseJsonObject } from './read.ts'
import { stableStringify } from './value.ts'

/** Paths whose bytes identify the complete installed surface. */
const SURFACE = ['package.json', 'cordis.patch.yml', 'lib', 'presets', 'scaffold', 'scripts'] as const
/** Behavior surfaces a case depends on; docs/templates are snapshotted. */
const BEHAVIOR_SURFACE = ['package.json', 'cordis.patch.yml', 'lib', 'presets', 'scripts'] as const
/** Read-only assets copied into a case; their drift is gated as part of the pack identity tuple. */
const ASSETS_SURFACE = ['scaffold'] as const

export interface PackIdentity {
  readonly name: string
  readonly version: string
  readonly digest: string
  readonly behaviorDigest: string
  readonly assetsDigest: string
}

export interface RecordedPackIdentity {
  readonly name?: string | undefined
  readonly version?: string | undefined
  readonly digest?: string | undefined
  readonly behaviorDigest?: string | undefined
  readonly assetsDigest?: string | null | undefined
}

export interface AcceptedPackRecord {
  readonly digest?: string | undefined
  readonly behavior_digest?: string | undefined
  readonly assets_digest?: string | null | undefined
  readonly name?: string | undefined
  readonly version?: string | undefined
}

export type CompareAgentPackResult =
  | { readonly status: 'unpinned'; readonly current: PackIdentity }
  | { readonly status: 'match'; readonly recorded: RecordedPackIdentity; readonly current: PackIdentity; readonly digest: 'behavior' | 'full' }
  | {
    readonly status: 'accepted'
    readonly recorded: RecordedPackIdentity
    readonly current: PackIdentity
    readonly accepted: AcceptedPackRecord
    readonly digest: 'behavior' | 'full'
  }
  | { readonly status: 'mismatch'; readonly recorded: RecordedPackIdentity; readonly current: PackIdentity; readonly digest: 'behavior' | 'full' }

function collect(root: string, rel: string, out: string[]): void {
  const abs = path.join(root, rel)
  let stat: fs.Stats
  try {
    stat = fs.lstatSync(abs)
  } catch {
    return
  }
  if (stat.isSymbolicLink()) return
  if (stat.isDirectory()) {
    if (path.basename(abs) === 'node_modules') return
    for (const name of fs.readdirSync(abs).sort()) {
      if (name === '.DS_Store' || name.endsWith('.tgz')) continue
      collect(root, path.posix.join(rel, name), out)
    }
    return
  }
  if (stat.isFile()) out.push(rel)
}

/** A manifest glob as a RegExp over posix relative paths (`**` crosses directories). */
function globToRegExp(glob: string): RegExp {
  let out = '^'
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i] ?? ''
    if (char === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          out += '(?:.*/)?'
          i += 2
        } else {
          out += '.*'
          i += 1
        }
      } else {
        out += '[^/]*'
      }
    } else if (char === '?') {
      out += '[^/]'
    } else {
      out += char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`${out}$`)
}

/** Regular files under `root` as posix relative paths; no node_modules, symlinks, or build residue. */
function walkPack(root: string): string[] {
  const files: string[] = []
  const visit = (rel: string): void => {
    let entries: fs.Dirent[] = []
    try {
      entries = fs.readdirSync(rel === '' ? root : path.join(root, rel), { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      if (entry.name === '.DS_Store' || entry.name.endsWith('.tgz')) continue
      const child = rel === '' ? entry.name : `${rel}/${entry.name}`
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) visit(child)
      else if (entry.isFile()) files.push(child)
    }
  }
  visit('')
  return files
}

/** Files `pnpm pack` ships regardless of `files`, when they exist (npm packlist). */
const ALWAYS_SHIPPED = ['package.json', 'README.md', 'LICENSE'] as const

/**
 * The files the artifact ships, from `package.json#files` in order (`!` entries remove,
 * later entries re-include), plus the manifest and the always-shipped README/LICENSE.
 * A walk, not a glob: `pnpm pack` ships dot-named entries and the identity must describe
 * the installed surface (BUG-118, BUG-125). Bare directory entries and `./` prefixes are
 * normalised so both `packIdentity` and `checks/terms.ts` agree with the packager.
 */
export function shippedFiles(root: string, manifest: Readonly<Record<string, unknown>>): Set<string> {
  const shipped = new Set<string>(ALWAYS_SHIPPED.filter(rel => fs.existsSync(path.join(root, rel))))
  const files = walkPack(root)
  for (const entry of Array.isArray(manifest.files) ? manifest.files : []) {
    const pattern = String(entry).replace(/^\.\//, '')
    const exclude = pattern.startsWith('!')
    const bare = exclude ? pattern.slice(1) : pattern
    const matchers = [globToRegExp(bare)]
    try {
      if (fs.statSync(path.join(root, bare)).isDirectory()) matchers.push(globToRegExp(`${bare}/**`))
    } catch {
      // a file entry: the exact matcher is enough
    }
    for (const rel of files) {
      if (!matchers.some(matcher => matcher.test(rel))) continue
      if (exclude) shipped.delete(rel)
      else shipped.add(rel)
    }
  }
  return shipped
}

/**
 * Manifest fields that describe how the package was built, not what it installs.
 *
 * `pnpm pack` rewrites the packed manifest and drops `scripts` once a lifecycle
 * hook (our `prepack`) has run, so hashing the raw object would report a real
 * install as an identity change. `devDependencies` never reach a consumer.
 */
const BUILD_ONLY_MANIFEST_KEYS: ReadonlySet<string> = new Set(['scripts', 'devDependencies'])

function identityManifest(manifest: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const projected: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(manifest)) {
    if (BUILD_ONLY_MANIFEST_KEYS.has(key)) continue
    projected[key] = value
  }
  return projected
}

function digestOf(
  root: string,
  manifest: Readonly<Record<string, unknown>>,
  surface: readonly string[],
  shipped: ReadonlySet<string> = shippedFiles(root, manifest),
): string {
  const files: string[] = []
  for (const rel of surface) collect(root, rel, files)
  const kept = files.filter(rel => shipped.has(rel))
  kept.sort()
  const hash = crypto.createHash('sha256')
  for (const rel of kept) {
    hash.update(rel, 'utf8')
    hash.update('\0')
    if (rel === 'package.json') hash.update(stableStringify(identityManifest(manifest)))
    else hash.update(fs.readFileSync(path.join(root, rel)))
    hash.update('\0')
  }
  return hash.digest('hex')
}

export function packIdentity(root: string = packRoot()): PackIdentity {
  const parsed = parseJsonObject(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), 'package.json')
  if (!parsed.ok) throw parsed.error
  const manifest = parsed.value
  return {
    name: typeof manifest.name === 'string' ? manifest.name : '',
    version: typeof manifest.version === 'string' ? manifest.version : '',
    digest: digestOf(root, manifest, SURFACE),
    behaviorDigest: digestOf(root, manifest, BEHAVIOR_SURFACE),
    assetsDigest: digestOf(root, manifest, ASSETS_SURFACE),
  }
}

/**
 * The digest a case actually depends on. A case created after the split uses
 * `behaviorDigest`; a v10 case created before it keeps the full digest, so its
 * old behavior is unchanged.
 */
function caseDigest(recorded: RecordedPackIdentity, current: PackIdentity): {
  recorded: string | undefined
  current: string
  kind: 'behavior' | 'full'
} {
  return recorded.behaviorDigest
    ? { recorded: recorded.behaviorDigest, current: current.behaviorDigest, kind: 'behavior' }
    : { recorded: recorded.digest, current: current.digest, kind: 'full' }
}

function acceptedMatches(
  accepted: AcceptedPackRecord | null | undefined,
  recorded: RecordedPackIdentity | null | undefined,
  current: PackIdentity,
): boolean {
  if (!accepted) return false
  // Enforce the same identity tuple fields as `compareAgentPack`'s match branch
  // whenever the acceptance record carries them (BUG-1011). Legacy records
  // without `assets_digest` fall back to digest/behavior matching.
  if (accepted.name !== undefined && accepted.name !== current.name) return false
  if (accepted.version !== undefined && accepted.version !== current.version) return false
  if (accepted.assets_digest !== undefined && (accepted.assets_digest ?? null) !== (current.assetsDigest || null)) {
    return false
  }
  if (recorded?.behaviorDigest) {
    if (accepted.behavior_digest !== undefined) {
      return accepted.behavior_digest === current.behaviorDigest
    }
    return accepted.digest === current.digest
  }
  return accepted.digest === current.digest
}

/**
 * Compare a case identity with the running pack. `match` is the same digest,
 * `accepted` is an explicit `bsim accept-pack` of the current identity, and
 * `mismatch` needs that command. `unpinned` is a legacy case without identity.
 */
export function compareAgentPack(
  recorded: RecordedPackIdentity | null | undefined,
  current: PackIdentity = packIdentity(),
  accepted: AcceptedPackRecord | null | undefined = null,
): CompareAgentPackResult {
  if (!recorded) {
    if (acceptedMatches(accepted, null, current)) {
      return { status: 'accepted', recorded: {}, current, accepted: accepted ?? {}, digest: 'full' }
    }
    return { status: 'unpinned', current }
  }
  const digest = caseDigest(recorded, current)
  // Identity is the whole tuple: name, version, behavior digest, asset digest.
  // A behaviour match alone let a renamed or asset-swapped pack pass.
  const sameName = recorded.name === current.name
  const sameAssets = (recorded.assetsDigest ?? null) === (current.assetsDigest || null)
  if (digest.recorded === digest.current && recorded.version === current.version && sameName && sameAssets) {
    return { status: 'match', recorded, current, digest: digest.kind }
  }
  if (acceptedMatches(accepted, recorded, current)) {
    return { status: 'accepted', recorded, current, accepted: accepted ?? {}, digest: digest.kind }
  }
  return { status: 'mismatch', recorded, current, digest: digest.kind }
}

/** One actionable line for a mismatch/accepted/unpinned run, or null on a match. */
export function describeAgentPack(result: CompareAgentPackResult): string | null {
  if (result.status === 'match') return null
  const b = result.current
  if (result.status === 'unpinned') {
    return `agent pack is unpinned (legacy run); current ${b.name}@${b.version}`
  }
  const a = result.recorded
  const recLabel = !a.name && !a.version ? 'unpinned' : `${a.name ?? 'unknown'}@${a.version ?? 'unknown'}`
  const short = (value: unknown): string => (typeof value === 'string' ? value.slice(0, 12) : 'missing')
  if (result.status === 'accepted') {
    return `agent pack accepted: case ${recLabel}, current ${b.name}@${b.version} (${short(result.accepted.digest ?? b.digest)}); writes continue under the accepted identity`
  }
  return `agent pack mismatch: case ${recLabel} (${short(a.behaviorDigest ?? a.digest)}), current ${b.name}@${b.version} (${short(b.behaviorDigest)}); run bsim accept-pack <case> (or installed CLI scripts/bsim/cli.mjs accept-pack <case>) to continue under this pack, or install the case's pack`
}
