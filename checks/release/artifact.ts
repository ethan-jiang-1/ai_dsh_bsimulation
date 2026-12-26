import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { errorMessage, errorStderrOrMessage, spawnCommandAsync, stripDiffFences } from '../gates/lib.ts'

const REQUIRED = [
  'package.json',
  'cordis.patch.yml',
  'LICENSE',
  'lib/index.js',
  'lib/bsim-cli.js',
  'lib/client.js',
  'lib/types/src/index.d.ts',
  'scripts/bsim/cli.mjs',
  'presets/lead/preset.patch.yml',
  'icon.svg',
  'locale/en.json',
  'locale/zh.json',
  'presets/lead/skills/intake/SKILL.md',
  'scaffold/AGENTS.md',
  'scaffold/templates/run/state.json',
] as const

const FORBIDDEN_PREFIXES = ['runs/', 'runtime/', 'node_modules/', '_backlog/', 'openspec/'] as const
const FORBIDDEN_SUFFIXES = ['.tgz', '.log', '.DS_Store'] as const
const DECLARED_PREFIXES = ['presets/', 'scaffold/', 'specimens/'] as const
const DECLARED_FILES = new Set(['package.json', 'cordis.patch.yml', 'LICENSE', 'icon.svg'])
const NPM_UNCONDITIONAL = new Set(['package.json', 'README.md', 'LICENSE'])
const EXPECTED_LIB_JS = new Set(['lib/index.js', 'lib/bsim-cli.js', 'lib/client.js'])

/** Expand a package `files` glob into a matcher (`**` spans segments, `*` one). */
export function filesGlobRegExp(glob: string): RegExp {
  const segments = glob.replace(/^\.\//, '').split('/')
  let pattern = '^'
  segments.forEach((segment, index) => {
    const last = index === segments.length - 1
    if (segment === '**') {
      pattern += last ? '.*' : '(?:[^/]+/)*'
      return
    }
    pattern += segment.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^/]*')
    if (!last) pattern += '/'
  })
  return new RegExp(`${pattern}$`)
}

/**
 * Every declared entry must resolve inside the tarball.
 *
 * `files` and `exports` are the package's public promise; a build that silently
 * omitted `lib/` would still produce a tarball, and npm would still accept it.
 * This checks the declaration against the packed list rather than trusting that
 * the build ran.
 */
export function declaredTargetProblems(manifest: unknown, files: readonly string[]): string[] {
  const errors: string[] = []
  const record = (manifest ?? {}) as Record<string, unknown>
  if (typeof record !== 'object' || Array.isArray(record)) return ['package.json is not an object']
  const set = new Set(files)
  const declared = Array.isArray(record.files) ? record.files.filter((entry): entry is string => typeof entry === 'string') : []
  if (declared.length === 0) errors.push('package.json declares no files list; the packed surface would be implicit')
  for (const entry of declared) {
    if (entry.includes('*')) {
      const matcher = filesGlobRegExp(entry)
      if (!files.some(file => matcher.test(file))) errors.push(`files entry ${entry} matches nothing in the tarball`)
      continue
    }
    const rel = entry.replace(/^\.\//, '')
    if (!set.has(rel)) errors.push(`files entry ${entry} is missing from the tarball`)
  }
  for (const key of ['main', 'types', 'icon', 'browser'] as const) {
    const value = record[key]
    if (typeof value !== 'string') continue
    const rel = value.replace(/^\.\//, '')
    if (!set.has(rel)) errors.push(`${key} target ${value} is missing from the tarball`)
  }
  const exportsField = record.exports
  const collect = (value: unknown): string[] => {
    if (typeof value === 'string') return [value]
    if (Array.isArray(value)) return value.flatMap(collect)
    if (value && typeof value === 'object') return Object.values(value).flatMap(collect)
    return []
  }
  for (const target of collect(exportsField)) {
    if (!target.startsWith('./') || target.includes('*')) continue
    const rel = target.slice(2)
    if (!set.has(rel)) errors.push(`exports target ${target} is missing from the tarball`)
  }
  return [...new Set(errors)]
}

export function isAllowedBuiltArtifact(rel: string): boolean {
  return EXPECTED_LIB_JS.has(rel)
    || (rel.startsWith('lib/types/') && rel.endsWith('.d.ts'))
}

export function isDeclaredSurface(rel: string): boolean {
  if (rel === 'scripts/bsim/cli.mjs') return true
  if (isAllowedBuiltArtifact(rel)) return true
  if (rel.startsWith('src/') || rel.startsWith('client/') || rel.startsWith('scripts/') || rel.startsWith('lib/')) return false
  return DECLARED_FILES.has(rel)
    || DECLARED_PREFIXES.some(prefix => rel.startsWith(prefix))
    || /^locale\/[^/]+\.json$/.test(rel)
}

const CLIENT_BUNDLE = 'lib/client.js'
const REPO_ONLY = /(^|\/)(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//
const REPO_ONLY_ANY = /(^|[\s(（"'`=:])(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//
// `src/` is a repository-only build input, but a shipped declaration can
// legitimately contain it inside `lib/types/src/…`; require the token to begin
// with the repository path, not merely contain a `/src/` segment.
const REPO_ONLY_SRC = /(^|[\s(（"'`=:])(?:\.\/)?src\//

export interface PackedDocEntry {
  rel: string
  text: string
}

function packedDocProblems(files: readonly string[], docs: readonly PackedDocEntry[]): string[] {
  const packed = new Set(files)
  const problems: string[] = []
  for (const { rel, text } of docs) {
    if (!packed.has(rel)) continue
    const prose = stripDiffFences(text)
    for (const match of prose.matchAll(/`([^`\n]+)`/g)) {
      const token = (match[1] ?? '').trim()
      if (/^(https?:|mailto:)/.test(token)) continue
      if (REPO_ONLY.test(token) || REPO_ONLY_ANY.test(token) || REPO_ONLY_SRC.test(token)) {
        problems.push(`packed ${rel} names repository-only path \`${token}\`; a shipped document addresses an installed reader`)
      }
    }
    for (const match of prose.matchAll(/\]\(([^)]+)\)/g)) {
      const target = (match[1] ?? '').split('#')[0] ?? ''
      if (/^(https?:|mailto:)/.test(target)) continue
      if (REPO_ONLY.test(target) || REPO_ONLY_SRC.test(target)) problems.push(`packed ${rel} links repository-only path \`${target}\``)
    }
  }
  return problems
}

export function artifactViolations({
  files = [],
  filename = '',
  name = '',
  version = '',
  tracked = null,
  docs = [],
}: {
  files?: ReadonlyArray<string | { path?: string | undefined }>
  filename?: string
  name?: string
  version?: string
  tracked?: Set<string> | null
  docs?: readonly PackedDocEntry[]
} = {}): string[] {
  const errors: string[] = []
  const paths = files
    .map(file => (typeof file === 'string' ? file : (file.path ?? '')))
    .filter(Boolean)
  const set = new Set(paths)
  const expected = `${name}-${version}.tgz`
  if (filename !== expected) errors.push(`tarball filename ${filename || '(missing)'} != ${expected}`)
  for (const rel of REQUIRED) {
    if (!set.has(rel)) errors.push(`tarball missing ${rel}`)
  }
  for (const rel of paths) {
    if (FORBIDDEN_PREFIXES.some(prefix => rel.startsWith(prefix))) errors.push(`tarball contains forbidden ${rel}`)
    if (FORBIDDEN_SUFFIXES.some(suffix => rel.endsWith(suffix))) errors.push(`tarball contains forbidden ${rel}`)
    if (rel.startsWith('/') || rel.includes('..')) errors.push(`tarball path is not package-relative: ${rel}`)
  }
  if (paths.length < 20) errors.push(`tarball has only ${paths.length} files; expected the full pack surface`)
  for (const rel of paths) {
    if (rel.startsWith('src/client/')) {
      errors.push(`tarball ships client build input ${rel}; only ${CLIENT_BUNDLE} is loaded by the host`)
    } else if (rel.startsWith('src/')) {
      errors.push(`tarball ships unbundled source ${rel}; runtime host code ships in lib/index.js`)
    }
    if (rel.startsWith('client/')) {
      errors.push(`tarball ships legacy ${rel}; only ${CLIENT_BUNDLE} ships`)
    }
    if (rel.startsWith('scripts/') && rel !== 'scripts/bsim/cli.mjs') {
      errors.push(`tarball ships unbundled script ${rel}; only scripts/bsim/cli.mjs and lib/bsim-cli.js ship`)
    }
    if (rel.startsWith('lib/') && !isAllowedBuiltArtifact(rel)) {
      errors.push(`tarball ships unexpected build output ${rel}`)
    }
    if (rel === 'CHANGELOG.md') {
      errors.push('tarball ships CHANGELOG.md; it is a dated repository record, not a runtime carrier')
    }
  }
  errors.push(...packedDocProblems(paths, docs))

  if (tracked instanceof Set) {
    for (const rel of paths) {
      if (isAllowedBuiltArtifact(rel)) {
        if (tracked.has(rel)) {
          errors.push(`tarball built artifact ${rel} must not be tracked in git`)
        }
        continue
      }
      if (!tracked.has(rel) && !NPM_UNCONDITIONAL.has(rel)) {
        errors.push(`tarball contains untracked ${rel}; clean the working tree before packing`)
      }
    }
    for (const rel of tracked) {
      if (isAllowedBuiltArtifact(rel)) {
        errors.push(`tracked built artifact ${rel} must stay gitignored`)
        continue
      }
      if (isDeclaredSurface(rel) && !set.has(rel)) {
        errors.push(`tarball missing tracked ${rel}; the declared surface is incomplete`)
      }
    }
  }
  return errors
}

/** Tracked files relative to the pack's git root, or null outside a git checkout. */
export function trackedPackFiles(pack: string): Set<string> | null {
  let root: string
  try {
    root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: pack,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return null
  }
  const raw = execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const realRoot = fs.realpathSync(root)
  const realPack = fs.realpathSync(pack)
  const prefix = `${path.relative(realRoot, realPack).split(path.sep).join('/')}/`
  return new Set(raw.split('\0')
    .filter(Boolean)
    .filter(rel => rel.startsWith(prefix))
    .map(rel => rel.slice(prefix.length)))
}

interface PackDryRunEntry {
  files?: Array<{ path?: string | undefined }> | undefined
  filename?: string | undefined
  name?: string | undefined
  version?: string | undefined
}

function evaluatePackArtifactOutput(
  pack: string,
  output: string,
): { ok: boolean; errors: string[]; files?: string[]; tracked?: string[] } {
  let parsed: unknown
  try {
    parsed = JSON.parse(output)
  } catch (error) {
    return { ok: false, errors: [`pnpm pack --dry-run did not return JSON: ${errorMessage(error)}`] }
  }
  const entry = (Array.isArray(parsed) ? parsed[0] : parsed) as PackDryRunEntry | undefined
  if (!entry || !Array.isArray(entry.files)) {
    return { ok: false, errors: ['pnpm pack --dry-run returned no file list'] }
  }
  const tracked = trackedPackFiles(pack)
  if (tracked === null) {
    return { ok: false, errors: ['cannot read tracked pack files: release artifact requires a git checkout'] }
  }
  const docs: PackedDocEntry[] = []
  for (const file of entry.files) {
    const rel = file.path
    if (!rel || !rel.endsWith('.md')) continue
    try {
      docs.push({ rel, text: fs.readFileSync(path.join(pack, rel), 'utf8') })
    } catch {
      // ignore unreadable entry
    }
  }
  const errors = artifactViolations({
    files: entry.files,
    filename: entry.filename ?? '',
    name: entry.name ?? '',
    version: entry.version ?? '',
    tracked,
    docs,
  })
  let manifest: unknown = null
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8'))
  } catch (error) {
    errors.push(`cannot read packages/bizsim-pack/package.json: ${errorMessage(error)}`)
  }
  if (manifest !== null) {
    errors.push(...declaredTargetProblems(manifest, entry.files.map(file => file.path ?? '').filter(Boolean)))
  }
  return {
    ok: errors.length === 0,
    errors,
    files: entry.files.map(file => file.path ?? '').filter(Boolean),
    tracked: [...tracked],
  }
}

/** Pack the current tree in dry-run mode and inspect the declared surface. */
export function checkPackArtifact(root: string): { ok: boolean; errors: string[]; files?: string[]; tracked?: string[] } {
  const pack = path.join(root, 'packages/bizsim-pack')
  const pnpmBin = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  let output: string
  try {
    output = execFileSync(pnpmBin, ['pack', '--dry-run', '--json'], {
      cwd: pack,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 120000,
      shell: process.platform === 'win32',
    })
  } catch (error) {
    return { ok: false, errors: [`npm pack --dry-run failed: ${errorStderrOrMessage(error)}`] }
  }
  return evaluatePackArtifactOutput(pack, output)
}

/** Asynchronous twin of {@link checkPackArtifact}. */
export async function checkPackArtifactAsync(
  root: string,
): Promise<{ ok: boolean; errors: string[]; files?: string[]; tracked?: string[] }> {
  const pack = path.join(root, 'packages/bizsim-pack')
  const pnpmBin = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const res = await spawnCommandAsync(pnpmBin, ['pack', '--dry-run', '--json'], {
    cwd: pack,
    timeoutMs: 120000,
    shell: process.platform === 'win32',
  })
  if (res.error || res.timedOut || res.status !== 0) {
    const detail = res.stderr.trim() || res.stdout.trim() || res.error?.message || `exit ${String(res.status ?? res.signal)}`
    return { ok: false, errors: [`npm pack --dry-run failed: ${detail}`] }
  }
  return evaluatePackArtifactOutput(pack, res.stdout)
}
