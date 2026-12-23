import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { lookupPrunedChange, readOpenspecLedger } from '../../tools/openspec/archive-ledger.ts'

interface VerifyRunCache {
  readonly root: string
  readonly gitOut: Map<string, string>
  readonly experimental: Map<string, ExperimentalPackageCorpus>
}

let activeVerifyCache: VerifyRunCache | null = null
const verifyCacheResets = new Set<() => void>()

/** Register a cleanup hook invoked when a verify cache scope opens or closes. */
export function registerVerifyCacheReset(reset: () => void): void {
  verifyCacheResets.add(reset)
}

/** True while a {@link beginVerifyCache} scope is active. */
export function isVerifyCacheActive(): boolean {
  return activeVerifyCache !== null
}

/** Enable a scoped per-run cache across gate calls (cleared by {@link endVerifyCache}). */
export function beginVerifyCache(root: string): void {
  activeVerifyCache = {
    root: path.resolve(root),
    gitOut: new Map(),
    experimental: new Map(),
  }
  for (const reset of verifyCacheResets) reset()
}

/** Clear the scoped per-run verify cache. */
export function endVerifyCache(): void {
  activeVerifyCache = null
  for (const reset of verifyCacheResets) reset()
}

export interface ChangeLocation {
  id: string
  name: string
  path: string
  archived: boolean
  date: string | null
  pruned?: boolean
  epoch?: string
}

export interface DiscoveredSpecFile {
  capability: string
  file: string
}

export interface GateOutcome {
  ok: boolean
  errors: string[]
  warnings?: string[]
  skipped?: string[]
  [key: string]: unknown
}

/** Return the repository root directory containing `checks/gates/`. */
export function repoRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
}

export function exists(p: string): boolean {
  return fs.existsSync(p)
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function errorStderrOrMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const rec = error as { stderr?: unknown; message?: unknown }
    if (typeof rec.stderr === 'string' && rec.stderr.trim() !== '') return rec.stderr.trim()
    if (typeof rec.message === 'string' && rec.message.trim() !== '') return rec.message.trim()
  }
  return String(error)
}

export function errorExitStatus(error: unknown): number | null {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    return typeof status === 'number' ? status : null
  }
  return null
}

export function errorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code
    return typeof code === 'string' ? code : null
  }
  return null
}

/**
 * The local calendar date as `YYYY-MM-DD`.
 *
 * `toISOString()` is UTC: a card created or archived at 04:25 in Shanghai was
 * dated to the previous UTC day. The backlog ledger is a human work ledger, so
 * it follows the local day; pass `now` to make the rule testable.
 */
export function localDate(now: Date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function has(text: string, needle: string): boolean {
  return text.includes(needle)
}

interface ParsedSemver {
  major: number
  minor: number
  patch: number
  pre: readonly (number | string)[]
}

function parseSemver(raw: string): ParsedSemver | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim())
  if (!m) return null
  const pre = m[4]
    ? m[4].split('.').map(part => (/^\d+$/.test(part) ? Number(part) : part))
    : []
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre }
}

function compareSemver(a: ParsedSemver, b: ParsedSemver): number {
  if (a.major !== b.major) return a.major - b.major
  if (a.minor !== b.minor) return a.minor - b.minor
  if (a.patch !== b.patch) return a.patch - b.patch
  if (a.pre.length === 0 && b.pre.length === 0) return 0
  if (a.pre.length === 0) return 1
  if (b.pre.length === 0) return -1
  const len = Math.max(a.pre.length, b.pre.length)
  for (let i = 0; i < len; i += 1) {
    const pa = a.pre[i]
    const pb = b.pre[i]
    if (pa === undefined) return -1
    if (pb === undefined) return 1
    if (pa === pb) continue
    if (typeof pa === 'number' && typeof pb === 'number') return pa - pb
    if (typeof pa === 'number') return -1
    if (typeof pb === 'number') return 1
    return pa < pb ? -1 : 1
  }
  return 0
}

/**
 * True when `range` matches `hostVersion` with exact token/semver boundaries
 * and declares it as a bound (no `.includes()` substring hits).
 */
export function rangeIncludesVersion(range: string, hostVersion: string): boolean {
  const target = parseSemver(hostVersion)
  const cleanRange = range.trim()
  if (!cleanRange) return false
  const escaped = hostVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (!new RegExp(`(?<![0-9A-Za-z._-])${escaped}(?![0-9A-Za-z._-])`).test(cleanRange)) return false
  if (!target) return true
  return cleanRange.split(/\s*\|\|\s*/).some((alt) => {
    const tokens = alt.trim().match(/(?:>=|<=|>|<|=|\^|~)?\s*v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?/g)
    if (!tokens || tokens.length === 0) return false
    const leftover = alt.trim().replace(/(?:>=|<=|>|<|=|\^|~)?\s*v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?/g, '').trim()
    if (leftover !== '') return false
    return tokens.every((tok) => {
      const m = /^(>=|<=|>|<|=|\^|~)?\s*(.+)$/.exec(tok.trim())
      if (!m) return false
      const op = m[1] ?? '='
      const ver = parseSemver(m[2] ?? '')
      if (!ver) return false
      const cmp = compareSemver(target, ver)
      if (op === '>=') return cmp >= 0
      if (op === '>') return cmp > 0
      if (op === '<=') return cmp <= 0
      if (op === '<') return cmp < 0
      if (op === '=') return cmp === 0
      if (op === '^') {
        if (cmp < 0) return false
        if (ver.major > 0) return target.major === ver.major
        if (ver.minor > 0) return target.major === 0 && target.minor === ver.minor
        return target.major === 0 && target.minor === 0 && target.patch === ver.patch
      }
      if (op === '~') {
        return cmp >= 0 && target.major === ver.major && target.minor === ver.minor
      }
      return false
    })
  })
}

export function formatScalar(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value)
  if (value === null || value === undefined || typeof value === 'symbol' || typeof value === 'function') return fallback
  return JSON.stringify(value)
}

/**
 * Resolve a change id to its directory, whether it is active or archived.
 * OpenSpec dates an archive as `YYYY-MM-DD-<id>`; the stem must stay usable
 * for `backlog:move` after `openspec archive` renames the directory.
 */
export function resolveChange(root: string, id: unknown): ChangeLocation | null {
  const clean = typeof id === 'string' || typeof id === 'number' ? String(id).replaceAll('`', '').trim() : ''
  if (!clean || clean === '.' || clean === '..' || clean === 'archive'
    || clean.includes('/') || clean.includes('\\') || clean.includes('\0')) {
    return null
  }
  const changes = path.join(root, 'openspec/changes')
  const active = path.join(changes, clean)
  if (path.dirname(path.resolve(active)) === path.resolve(changes) && exists(active)) {
    const stat = fs.lstatSync(active)
    if (!stat.isSymbolicLink() && stat.isDirectory()) {
      return { id: clean, name: clean, path: active, archived: false, date: null }
    }
  }
  const archive = path.join(changes, 'archive')
  if (exists(archive) && !fs.lstatSync(archive).isSymbolicLink()) {
    for (const name of fs.readdirSync(archive).sort()) {
      if (name !== clean && !(/^\d{4}-\d{2}-\d{2}-/.test(name) && name.slice(11) === clean)) continue
      const dir = path.join(archive, name)
      const stat = fs.lstatSync(dir)
      if (stat.isSymbolicLink() || !stat.isDirectory()) continue
      const date = /^(\d{4}-\d{2}-\d{2})-/.exec(name)?.[1] ?? null
      return { id: clean, name, path: dir, archived: true, date }
    }
  }
  const sealed = lookupPrunedChange(readOpenspecLedger(root), clean)
  if (sealed) {
    const date = /^(\d{4}-\d{2}-\d{2})-/.exec(sealed.name)?.[1] ?? null
    return {
      id: clean,
      name: sealed.name,
      path: path.join(archive, sealed.name),
      archived: true,
      date,
      pruned: true,
      epoch: sealed.record.epoch,
    }
  }
  return null
}

export function readJson(p: string): unknown {
  return JSON.parse(fs.readFileSync(p, 'utf8'))
}

export function git(root: string, args: readonly string[]): string {
  const canCache = args.includes('ls-files') && activeVerifyCache?.root === path.resolve(root)
  const key = canCache ? `trim:${args.join('\0')}` : ''
  if (canCache && activeVerifyCache) {
    const cached = activeVerifyCache.gitOut.get(key)
    if (cached !== undefined) return cached
  }
  const out = execFileSync('git', [...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  if (canCache && activeVerifyCache) activeVerifyCache.gitOut.set(key, out)
  return out
}

/** Execute `git ls-files` without trimming trailing NUL delimiters, sharing per-run cache when active. */
export function gitLsFiles(root: string, args: readonly string[]): string {
  const canCache = activeVerifyCache?.root === path.resolve(root)
  const key = canCache ? `raw:${args.join('\0')}` : ''
  if (canCache && activeVerifyCache) {
    const cached = activeVerifyCache.gitOut.get(key)
    if (cached !== undefined) return cached
  }
  const out = execFileSync('git', [...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  })
  if (canCache && activeVerifyCache) activeVerifyCache.gitOut.set(key, out)
  return out
}

export interface AsyncSpawnResult {
  readonly status: number | null
  readonly signal: NodeJS.Signals | null
  readonly stdout: string
  readonly stderr: string
  readonly error?: Error | undefined
  readonly timedOut?: boolean | undefined
}

/** Run a child command asynchronously without blocking the event loop. */
export function spawnCommandAsync(
  command: string,
  args: readonly string[],
  options: {
    cwd?: string
    env?: NodeJS.ProcessEnv
    timeoutMs?: number
    shell?: boolean
  } = {},
): Promise<AsyncSpawnResult> {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let settled = false
    let timedOut = false
    const child = spawn(command, [...args], {
      cwd: options.cwd,
      env: options.env,
      shell: options.shell,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const timer = options.timeoutMs && options.timeoutMs > 0
      ? setTimeout(() => {
        timedOut = true
        child.kill('SIGKILL')
      }, options.timeoutMs)
      : null
    const finish = (result: AsyncSpawnResult): void => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve(result)
    }
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => { stdout += chunk })
    child.stderr.on('data', (chunk: string) => { stderr += chunk })
    child.on('error', (error) => {
      finish({ status: null, signal: null, stdout, stderr, error, timedOut })
    })
    child.on('close', (status, signal) => {
      finish({
        status,
        signal,
        stdout,
        stderr,
        ...(timedOut ? { error: new Error(`command timed out after ${String(options.timeoutMs)}ms`) } : {}),
        timedOut,
      })
    })
  })
}

export function walk(dir: string, out: string[] = []): string[] {
  if (!exists(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'runs' || entry.name === 'runtime') {
      continue
    }
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

/**
 * Discover every `spec.md` under `specsDir` recursively — supporting both flat
 * `<capability>/spec.md` and nested `<domain>/<capability>/spec.md` paths —
 * sorted deterministically by POSIX capability path.
 */
export function discoverSpecFiles(specsDir: string): DiscoveredSpecFile[] {
  if (!exists(specsDir)) return []
  const entries: DiscoveredSpecFile[] = []
  for (const raw of fs.readdirSync(specsDir, { recursive: true })) {
    const rel = String(raw)
    if (path.basename(rel) !== 'spec.md') continue
    const capability = rel.split(path.sep).slice(0, -1).join('/')
    if (!capability) continue
    entries.push({ capability, file: path.join(specsDir, rel) })
  }
  return entries.sort((a, b) => a.capability.localeCompare(b.capability))
}

/**
 * Drop ```diff (or ~~~diff) blocks before prose/token scans so reverse patches stay stored data.
 */
export function stripDiffFences(text: string): string {
  const lines = text.split('\n')
  const out: string[] = []
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    const open = /^(`{3,}|~{3,})diff[ \t]*$/.exec(line)
    if (!open) {
      out.push(line)
      continue
    }
    const fence = open[1] ?? ''
    const marker = fence[0] ?? '`'
    const close = new RegExp(`^${marker}{${fence.length},}[ \\t]*$`)
    let j = i + 1
    while (j < lines.length && !close.test(lines[j] ?? '')) j += 1
    if (j >= lines.length) {
      out.push(line)
      continue
    }
    i = j
  }
  return out.join('\n')
}

/**
 * Strip JavaScript/TypeScript comments while keeping string, template, and regex literals intact.
 */
export function stripSourceComments(text: string): string {
  const src = text
  const REGEX_PRECEDERS = new Set('(,=:[!&|?{};+-*%~^<>'.split(''))
  const REGEX_KEYWORDS = new Set([
    'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'case', 'do', 'else', 'yield', 'await',
  ])
  let out = ''
  let i = 0
  let significant = ''
  let word = ''
  const keep = (value: string): void => {
    out += value
    i += value.length
  }
  while (i < src.length) {
    const ch = src[i] ?? ''
    const next = src[i + 1] ?? ''
    if (ch === '/' && next === '/') {
      while (i < src.length && src[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1
      i += 2
      out += ' '
      continue
    }
    if (ch === '/' && (significant === '' || REGEX_PRECEDERS.has(significant) || REGEX_KEYWORDS.has(word))) {
      keep('/')
      let inClass = false
      while (i < src.length) {
        const c = src[i] ?? ''
        if (c === '\\') {
          keep(src.slice(i, i + 2))
          continue
        }
        if (c === '[') inClass = true
        else if (c === ']') inClass = false
        else if (c === '/' && !inClass) {
          keep('/')
          break
        } else if (c === '\n') {
          break
        }
        keep(c)
      }
      significant = '/'
      word = ''
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      keep(ch)
      const quote = ch
      while (i < src.length) {
        const c = src[i] ?? ''
        if (c === '\\') {
          keep(src.slice(i, i + 2))
          continue
        }
        keep(c)
        if (c === quote) break
      }
      significant = quote
      word = ''
      continue
    }
    keep(ch)
    if (!/\s/.test(ch)) {
      if (/\w/.test(ch)) word += ch
      else {
        significant = ch
        word = ''
      }
    }
  }
  return out
}

/**
 * The regular files a glob matches (`fs.globSync` filtered to regular files only).
 */
export function globFiles(pattern: string): string[] {
  let matches: string[] = []
  try {
    matches = fs.globSync(pattern)
  } catch {
    return []
  }
  return matches.filter((file) => {
    try {
      return fs.statSync(file).isFile()
    } catch {
      return false
    }
  })
}

/**
 * Keep every failed verify report and the most recent successful ones (`latest.json` never pruned).
 */
export function pruneReports(dir: string, { keepSuccess = 10 }: { keepSuccess?: number } = {}): string[] {
  if (!exists(dir)) return []
  const files = fs.readdirSync(dir).filter(name => name.endsWith('.json') && name !== 'latest.json')
  const keep = new Set<string>()
  const successes: Array<{ file: string; mtime: number }> = []
  for (const file of files) {
    let report: unknown
    try {
      report = readJson(path.join(dir, file))
    } catch {
      keep.add(file)
      continue
    }
    if (report && typeof report === 'object' && 'ok' in report && (report as { ok?: unknown }).ok === true) {
      successes.push({ file, mtime: fs.statSync(path.join(dir, file)).mtimeMs })
    } else {
      keep.add(file)
    }
  }
  successes
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, keepSuccess)
    .forEach(entry => keep.add(entry.file))
  const removed: string[] = []
  for (const file of files) {
    if (keep.has(file)) continue
    fs.rmSync(path.join(dir, file), { force: true })
    removed.push(file)
  }
  return removed
}

/** Split a GFM table row on unescaped pipes; `\|` stays inside one cell. */
export function splitLedgerRow(line: string): string[] {
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  const cells: string[] = []
  let current = ''
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index] ?? ''
    if (char === '\\' && body[index + 1] === '|') {
      current += '|'
      index += 1
      continue
    }
    if (char === '|') {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += char
  }
  cells.push(current.trim())
  return cells
}

/** Result of dynamically scanning `vendor/dsh/packages/experimental`. */
export interface ExperimentalPackageCorpus {
  packages: string[]
  errors: string[]
  source: string
}

/** Normalize a bare or subpath package specifier to its root npm package name. */
export function toRootPackageName(spec: string): string {
  const trimmed = spec.trim()
  const parts = trimmed.split('/')
  if (trimmed.startsWith('@') && parts.length >= 2) return `${parts[0] ?? ''}/${parts[1] ?? ''}`
  return parts[0] ?? trimmed
}

function isDir(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory()
  } catch {
    return false
  }
}

function resolveExperimentalRoot(root: string, explicitRoot?: string): { dir: string | null; error: string | null } {
  if (explicitRoot !== undefined) {
    return isDir(explicitRoot)
      ? { dir: explicitRoot, error: null }
      : { dir: null, error: `missing experimental packages directory: ${explicitRoot}` }
  }
  const localVendor = path.join(root, 'vendor/dsh')
  const localExp = path.join(localVendor, 'packages/experimental')
  if (isDir(localExp)) return { dir: localExp, error: null }
  if (exists(localVendor) || path.resolve(root) === repoRoot()) {
    return {
      dir: null,
      error: 'missing vendor/dsh/packages/experimental (run git submodule update --init --recursive)',
    }
  }
  // Minimal synthetic test fixtures omit vendor/dsh/; fall back to the live repository submodule.
  const fallback = path.join(repoRoot(), 'vendor/dsh/packages/experimental')
  return isDir(fallback)
    ? { dir: fallback, error: null }
    : { dir: null, error: 'missing vendor/dsh/packages/experimental (run git submodule update --init --recursive)' }
}

/**
 * Dynamically collect every package name declared under `vendor/dsh/packages/experimental`.
 * Fails closed when the directory is absent or yields zero packages.
 */
export function collectVendorExperimentalPackages(
  root: string,
  options: { experimentalRoot?: string } = {},
): ExperimentalPackageCorpus {
  const canCache = options.experimentalRoot === undefined && activeVerifyCache?.root === path.resolve(root)
  const cacheKey = canCache ? path.resolve(root) : ''
  if (canCache && activeVerifyCache) {
    const cached = activeVerifyCache.experimental.get(cacheKey)
    if (cached) {
      return { packages: [...cached.packages], errors: [...cached.errors], source: cached.source }
    }
  }
  const { dir, error } = resolveExperimentalRoot(root, options.experimentalRoot)
  if (!dir) return { packages: [], errors: [error ?? 'missing vendor/dsh/packages/experimental'], source: '' }
  const errors: string[] = []
  const names = new Set<string>()
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const pkgPath = path.join(dir, entry.name, 'package.json')
    if (!exists(pkgPath)) continue
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      const name = parsed && typeof parsed === 'object' && 'name' in parsed
        ? (parsed as { name?: unknown }).name
        : undefined
      if (typeof name === 'string' && name.trim() !== '') names.add(name.trim())
    } catch (err) {
      errors.push(`invalid JSON in ${path.relative(root, pkgPath)}: ${errorMessage(err)}`)
    }
  }
  const packages = [...names].sort()
  if (packages.length === 0) {
    errors.push(`vendor/dsh/packages/experimental yielded 0 packages (empty experimental corpus at ${dir})`)
  }
  const corpus: ExperimentalPackageCorpus = { packages, errors, source: dir }
  if (canCache && activeVerifyCache) {
    activeVerifyCache.experimental.set(cacheKey, corpus)
  }
  return { packages: [...corpus.packages], errors: [...corpus.errors], source: corpus.source }
}
