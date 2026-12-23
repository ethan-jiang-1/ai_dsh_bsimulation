#!/usr/bin/env node
/**
 * Inventory and safely prune the gitignored `runtime/` tree according to the
 * slot registry in `docs/engineering/repo-hygiene.md`.
 *
 *   node tools/dev/runtime-clean.ts --status [--json]
 *   node tools/dev/runtime-clean.ts [--apply] [--ttl-days 7] [--keep-logs 40]
 *       [--all-tmp] [--strip-explore-homes] [--orphans] [--force] [--json]
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { parseRuntimeSlots } from '../../checks/gates/hygiene.ts'
import { exists, repoRoot } from '../../checks/gates/lib.ts'
import { e2eSandboxMarkerProblem, e2eSandboxPaths } from './lib/e2e-sandbox.ts'

/** One top-level `runtime/` entry and what the slot registry says about it. */
export interface RuntimeEntry {
  name: string
  kind: 'dir' | 'file'
  registered: boolean
  slotClass: string
  bytes: number
  humanSize: string
  lockedDirs: number
  ageDays: number
  citedBy: string[]
  inUsePid: number | null
  protected: boolean
}

export interface RuntimeStatus {
  runtimeDir: string
  guiPid: number | null
  totalBytes: number
  orphanCount: number
  entries: RuntimeEntry[]
}

/** A planned deletion: the repo-relative path plus what it weighed and why it qualifies. */
export interface CleanupCandidate {
  path: string
  absPath: string
  reason: string
  category: string
  bytes: number
  humanSize: string
}

export interface CleanupSkip {
  path: string
  reason: string
}

export interface CleanupPlan {
  candidates: CleanupCandidate[]
  skipped: CleanupSkip[]
  reclaimableBytes: number
  pruneWorktrees: boolean
}

export interface CleanupOptions {
  ttlDays?: number | undefined
  keepLogs?: number | undefined
  allTmp?: boolean | undefined
  stripExploreHomes?: boolean | undefined
  e2eSandbox?: boolean | undefined
  orphans?: boolean | undefined
  force?: boolean | undefined
  now?: number | undefined
  apply?: boolean | undefined
}

export interface CleanResult {
  apply: boolean
  reclaimableBytes: number
  humanReclaimable: string
  candidates: Array<Omit<CleanupCandidate, 'absPath'>>
  skipped: CleanupSkip[]
  removed: string[]
}

export interface CliOptions extends CleanupOptions {
  help: boolean
  status: boolean
  json: boolean
  apply: boolean
}

const PROTECTED_SLOTS = new Set([
  'harness-home',
  'default-bsim-workspace',
  'smoke-workspace',
  'workspaces',
  'dev-permission-mode',
  'gui.state',
  'archive',
])

const LEGACY_E2E_CHROME = /^(?:chrome|replay-chrome|chrome-shot-.*|chrome-c2-.*)$/
const CITATION_ROOTS = ['_backlog', 'openspec', 'docs']
const CITATION_TEXT = /\.(md|ya?ml|json|txt)$/i

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx += 1
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[idx] ?? ''}`
}

function livePid(pid: unknown): number | null {
  const num = Number(pid)
  if (!Number.isInteger(num) || num <= 0) return null
  try {
    process.kill(num, 0)
    return num
  } catch {
    return null
  }
}

function liveGuiPid(runtimeDir: string): number | null {
  const stateFile = path.join(runtimeDir, 'gui.state')
  if (!exists(stateFile)) return null
  try {
    const text = fs.readFileSync(stateFile, 'utf8')
    const match = /^GUI_PID=(\d+)/m.exec(text)
    return match ? livePid(Number(match[1])) : null
  } catch {
    return null
  }
}

function liveChromeLockPid(dir: string): number | null {
  const lockFile = path.join(dir, 'SingletonLock')
  try {
    const target = fs.readlinkSync(lockFile)
    const match = /-(\d+)$/.exec(target)
    return match ? livePid(Number(match[1])) : null
  } catch {
    return null
  }
}

function findLiveChromeLock(dir: string, maxDepth = 2): number | null {
  const direct = liveChromeLockPid(dir)
  if (direct !== null) return direct
  if (maxDepth <= 0) return null
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return null
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const nested = findLiveChromeLock(path.join(dir, entry.name), maxDepth - 1)
    if (nested !== null) return nested
  }
  return null
}

function measurePath(target: string): { bytes: number; locked: number; mtimeMs: number } {
  let bytes = 0
  let locked = 0
  let latestMs = 0
  const stack = [target]
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current) continue
    let st
    try {
      st = fs.lstatSync(current)
    } catch {
      locked += 1
      continue
    }
    if (st.mtimeMs > latestMs) latestMs = st.mtimeMs
    if (st.isSymbolicLink()) continue
    if (st.isFile()) {
      bytes += st.size
      continue
    }
    if (!st.isDirectory()) continue
    let entries
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      locked += 1
      continue
    }
    for (const entry of entries) stack.push(path.join(current, entry.name))
  }
  return { bytes, locked, mtimeMs: latestMs }
}

function collectRuntimeCitations(root: string): Map<string, Set<string>> {
  const citations = new Map<string, Set<string>>()
  const stack = CITATION_ROOTS.map(rel => path.join(root, rel)).filter(dir => exists(dir))
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current) continue
    let entries
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
        continue
      }
      if (!CITATION_TEXT.test(entry.name)) continue
      let text
      try {
        if (fs.statSync(full).size > 512 * 1024) continue
        text = fs.readFileSync(full, 'utf8')
      } catch {
        continue
      }
      const rel = path.relative(root, full).split(path.sep).join('/')
      for (const match of text.matchAll(/runtime\/([A-Za-z0-9._-]+)/g)) {
        const slot = (match[1] ?? '').replace(/\.+$/, '')
        if (!slot) continue
        const cited = citations.get(slot) ?? new Set<string>()
        cited.add(rel)
        citations.set(slot, cited)
      }
    }
  }
  return citations
}

function ensureWritableTree(target: string): void {
  let st
  try {
    st = fs.lstatSync(target)
  } catch {
    return
  }
  if (st.isSymbolicLink()) return
  if (st.isDirectory()) {
    try { fs.chmodSync(target, 0o700) } catch { /* best effort */ }
    let entries = []
    try {
      entries = fs.readdirSync(target, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) ensureWritableTree(path.join(target, entry.name))
    return
  }
  try { fs.chmodSync(target, 0o600) } catch { /* best effort */ }
}

function removeTree(target: string): void {
  ensureWritableTree(target)
  fs.rmSync(target, { recursive: true, force: true })
}

function readRegisteredSlots(root: string, { strict = false }: { strict?: boolean } = {}): ReturnType<typeof parseRuntimeSlots>['slots'] {
  const guide = path.join(root, 'docs/engineering/repo-hygiene.md')
  if (!exists(guide)) {
    if (strict) throw new Error('missing docs/engineering/repo-hygiene.md; refusing orphan cleanup')
    return new Map()
  }
  const parsed = parseRuntimeSlots(fs.readFileSync(guide, 'utf8'))
  if (strict && (parsed.errors.length > 0 || parsed.slots.size === 0)) {
    throw new Error(`invalid runtime slot registry in docs/engineering/repo-hygiene.md: ${parsed.errors.join('; ') || 'empty'}`)
  }
  return parsed.slots
}

/**
 * Inspect every top-level entry in `runtime/` with slot classification,
 * byte size, mtime age, lock count, and doc citations.
 */
export function inspectRuntime(root: string, { now = Date.now() }: { now?: number } = {}): RuntimeStatus {
  const runtimeDir = path.join(root, 'runtime')
  const slots = readRegisteredSlots(root)
  const citations = collectRuntimeCitations(root)
  const guiPid = liveGuiPid(runtimeDir)
  if (!exists(runtimeDir)) {
    return { runtimeDir, guiPid, totalBytes: 0, orphanCount: 0, entries: [] }
  }
  const entries: RuntimeEntry[] = []
  for (const entry of fs.readdirSync(runtimeDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(runtimeDir, entry.name)
    const stat = measurePath(full)
    const reg = slots.get(entry.name) ?? null
    const citedBy = [...(citations.get(entry.name) ?? [])].sort()
    const ageDays = stat.mtimeMs > 0 ? Math.max(0, Math.floor((now - stat.mtimeMs) / 86400000)) : 0
    const lockPid = entry.isDirectory() ? findLiveChromeLock(full, 2) : null
    entries.push({
      name: entry.name,
      kind: entry.isDirectory() ? 'dir' : 'file',
      registered: Boolean(reg),
      slotClass: reg?.slotClass ?? 'orphan',
      bytes: stat.bytes,
      humanSize: formatBytes(stat.bytes),
      lockedDirs: stat.locked,
      ageDays,
      citedBy,
      inUsePid: lockPid ?? (entry.name === 'gui.log' || entry.name === 'gui.state' ? guiPid : null),
      protected: PROTECTED_SLOTS.has(entry.name) || (entry.name === 'gui.log' && guiPid !== null) || lockPid !== null,
    })
  }
  const totalBytes = entries.reduce((sum, item) => sum + item.bytes, 0)
  const orphanCount = entries.filter(item => !item.registered).length
  return { runtimeDir, guiPid, totalBytes, orphanCount, entries }
}

function addCandidate(list: CleanupCandidate[], root: string, full: string, reason: string, category: string): void {
  const stat = measurePath(full)
  list.push({
    path: path.relative(root, full).split(path.sep).join('/'),
    absPath: full,
    reason,
    category,
    bytes: stat.bytes,
    humanSize: formatBytes(stat.bytes),
  })
}

function collectCacheEntry(root: string, full: string, candidates: CleanupCandidate[], skipped: CleanupSkip[]): void {
  const rel = path.relative(root, full).split(path.sep).join('/')
  let st
  try {
    st = fs.lstatSync(full)
  } catch {
    return
  }
  if (!st.isDirectory()) {
    addCandidate(candidates, root, full, 'disposable cache/', 'cache')
    return
  }
  if (liveChromeLockPid(full) !== null) {
    skipped.push({ path: rel, reason: 'active Chrome SingletonLock' })
    return
  }
  if (findLiveChromeLock(full, 2) !== null) {
    for (const child of fs.readdirSync(full, { withFileTypes: true })) {
      collectCacheEntry(root, path.join(full, child.name), candidates, skipped)
    }
    return
  }
  addCandidate(candidates, root, full, 'disposable cache/', 'cache')
}

function collectCacheAndLegacyChrome(root: string, runtimeDir: string, candidates: CleanupCandidate[], skipped: CleanupSkip[]): void {
  const cacheDir = path.join(runtimeDir, 'cache')
  if (exists(cacheDir)) {
    for (const entry of fs.readdirSync(cacheDir, { withFileTypes: true })) {
      collectCacheEntry(root, path.join(cacheDir, entry.name), candidates, skipped)
    }
  }
  const e2eDir = path.join(runtimeDir, 'e2e')
  if (exists(e2eDir)) {
    for (const entry of fs.readdirSync(e2eDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !LEGACY_E2E_CHROME.test(entry.name)) continue
      const full = path.join(e2eDir, entry.name)
      if (findLiveChromeLock(full, 1) !== null) {
        skipped.push({ path: `runtime/e2e/${entry.name}`, reason: 'active Chrome SingletonLock' })
        continue
      }
      addCandidate(candidates, root, full, 'legacy Chrome profile inside runtime/e2e/', 'legacy-chrome')
    }
  }
}

function collectStaleTmp(
  root: string,
  runtimeDir: string,
  { cutoffMs, allTmp }: { cutoffMs: number; allTmp: boolean },
  candidates: CleanupCandidate[],
): void {
  const tmpDir = path.join(runtimeDir, 'tmp')
  if (!exists(tmpDir)) return
  for (const entry of fs.readdirSync(tmpDir, { withFileTypes: true })) {
    const full = path.join(tmpDir, entry.name)
    const stat = measurePath(full)
    if (allTmp || stat.mtimeMs < cutoffMs) {
      const reason = allTmp ? 'tmp/ (--all-tmp)' : 'stale tmp/ beyond TTL'
      addCandidate(candidates, root, full, reason, 'tmp')
    }
  }
}

function collectOldLogs(
  root: string,
  runtimeDir: string,
  { cutoffMs, keepLogs }: { cutoffMs: number; keepLogs: number },
  candidates: CleanupCandidate[],
): void {
  const logsDir = path.join(runtimeDir, 'logs')
  if (!exists(logsDir)) return
  const logs = fs.readdirSync(logsDir, { withFileTypes: true })
    .filter(entry => entry.isFile())
    .map((entry) => {
      const full = path.join(logsDir, entry.name)
      return { full, mtimeMs: fs.statSync(full).mtimeMs }
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
  for (const item of logs.slice(keepLogs)) {
    if (item.mtimeMs < cutoffMs) {
      addCandidate(candidates, root, item.full, `log older than TTL beyond newest ${keepLogs}`, 'logs')
    }
  }
}

function collectExploreHomes(root: string, runtimeDir: string, candidates: CleanupCandidate[]): void {
  const exploreDir = path.join(runtimeDir, 'explore')
  if (!exists(exploreDir)) return
  for (const charter of fs.readdirSync(exploreDir, { withFileTypes: true })) {
    if (!charter.isDirectory()) continue
    const charterDir = path.join(exploreDir, charter.name)
    const directHome = path.join(charterDir, 'home')
    if (exists(directHome)) addCandidate(candidates, root, directHome, 'simulated explore home/', 'explore-home')
    for (const sub of fs.readdirSync(charterDir, { withFileTypes: true })) {
      if (!sub.isDirectory() || sub.name === 'home') continue
      const nestedHome = path.join(charterDir, sub.name, 'home')
      if (exists(nestedHome)) addCandidate(candidates, root, nestedHome, 'simulated nested explore home/', 'explore-home')
    }
  }
}

function collectE2eSandbox(root: string, candidates: CleanupCandidate[], skipped: CleanupSkip[]): void {
  const paths = e2eSandboxPaths(root)
  if (!exists(paths.root)) return
  const rel = path.relative(root, paths.root).split(path.sep).join('/')
  const problem = e2eSandboxMarkerProblem(root)
  if (problem !== null) {
    skipped.push({ path: rel, reason: `cannot remove E2E sandbox: ${problem}` })
    return
  }
  const guiPid = liveGuiPid(paths.root)
  if (guiPid !== null) {
    skipped.push({ path: rel, reason: `E2E sandbox GUI is running (pid ${guiPid})` })
    return
  }
  addCandidate(candidates, root, paths.root, 'disposable E2E sandbox', 'e2e-sandbox')
}

/**
 * Compute cleanup candidates and blocked/skipped items without deleting anything.
 */
export function planCleanup(root: string, {
  ttlDays = 7,
  keepLogs = 40,
  allTmp = false,
  stripExploreHomes = false,
  e2eSandbox = false,
  orphans = false,
  force = false,
  now = Date.now(),
}: CleanupOptions = {}): CleanupPlan {
  const runtimeDir = path.join(root, 'runtime')
  const candidates: CleanupCandidate[] = []
  const skipped: CleanupSkip[] = []
  if (!exists(runtimeDir)) return { candidates, skipped, reclaimableBytes: 0, pruneWorktrees: false }

  const cutoffMs = now - ttlDays * 86400000
  collectCacheAndLegacyChrome(root, runtimeDir, candidates, skipped)
  collectStaleTmp(root, runtimeDir, { cutoffMs, allTmp }, candidates)
  collectOldLogs(root, runtimeDir, { cutoffMs, keepLogs }, candidates)
  if (stripExploreHomes) collectExploreHomes(root, runtimeDir, candidates)
  if (e2eSandbox) collectE2eSandbox(root, candidates, skipped)

  if (orphans) {
    readRegisteredSlots(root, { strict: true })
    const status = inspectRuntime(root, { now })
    for (const item of status.entries) {
      if (item.registered || item.protected) continue
      if (item.citedBy.length > 0 && !force) {
        skipped.push({ path: `runtime/${item.name}`, reason: `cited by ${item.citedBy[0]} (pass --force to delete)` })
        continue
      }
      addCandidate(candidates, root, path.join(runtimeDir, item.name), 'unregistered top-level orphan', 'orphan')
    }
  }

  candidates.sort((a, b) => a.path.localeCompare(b.path))
  const reclaimableBytes = candidates.reduce((sum, item) => sum + item.bytes, 0)
  const pruneWorktrees = candidates.some(item => item.category === 'tmp' && path.basename(item.path).startsWith('prove-red-'))
  return { candidates, skipped, reclaimableBytes, pruneWorktrees }
}

/**
 * Execute (or preview when `apply` is false) the `runtime/` cleanup plan.
 */
export function cleanRuntime(root: string, options: CleanupOptions = {}): CleanResult {
  const apply = Boolean(options.apply)
  const plan = planCleanup(root, options)
  const removed: string[] = []
  if (apply) {
    for (const item of plan.candidates) {
      removeTree(item.absPath)
      removed.push(item.path)
    }
    if (plan.pruneWorktrees && exists(path.join(root, '.git'))) {
      try {
        execFileSync('git', ['worktree', 'prune'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
      } catch {
        // worktree prune is best-effort
      }
    }
  }
  return {
    apply,
    reclaimableBytes: plan.reclaimableBytes,
    humanReclaimable: formatBytes(plan.reclaimableBytes),
    candidates: plan.candidates.map(({ absPath: _abs, ...rest }) => rest),
    skipped: plan.skipped,
    removed,
  }
}

function parseCli(argv: string[]): CliOptions {
  const has = (flag: string): boolean => argv.includes(flag)
  const num = (flag: string, fallback: number): number => {
    const idx = argv.indexOf(flag)
    if (idx < 0) return fallback
    const raw = argv[idx + 1]
    if (raw === undefined || !/^\d+$/.test(raw)) throw new Error(`invalid number for ${flag}`)
    const value = Number(raw)
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`invalid number for ${flag}`)
    return value
  }
  return {
    help: has('-h') || has('--help'),
    status: has('--status'),
    json: has('--json'),
    apply: has('--apply'),
    allTmp: has('--all-tmp'),
    stripExploreHomes: has('--strip-explore-homes'),
    e2eSandbox: has('--e2e-sandbox'),
    orphans: has('--orphans'),
    force: has('--force'),
    ttlDays: num('--ttl-days', 7),
    keepLogs: num('--keep-logs', 40),
  }
}

function printStatus(status: RuntimeStatus): void {
  process.stdout.write(`runtime/ inventory (${formatBytes(status.totalBytes)}, ${status.entries.length} top-level entries, ${status.orphanCount} orphan(s)):\n`)
  for (const item of status.entries) {
    const tag = item.registered ? item.slotClass : 'ORPHAN'
    const cite = item.citedBy.length > 0 ? ` cited=${item.citedBy.length}` : ''
    const lock = item.lockedDirs > 0 ? ` locked=${item.lockedDirs}` : ''
    const prot = item.protected ? (item.inUsePid ? ` [in-use pid=${item.inUsePid}]` : ' [protected]') : ''
    process.stdout.write(`  - ${item.name.padEnd(28)} ${tag.padEnd(11)} ${item.humanSize.padStart(9)}  ${String(item.ageDays).padStart(3)}d${prot}${cite}${lock}\n`)
  }
}

function printClean(result: CleanResult): void {
  const mode = result.apply ? 'APPLIED' : 'DRY-RUN'
  process.stdout.write(`runtime-clean (${mode}): ${result.candidates.length} target(s), ${result.humanReclaimable}\n`)
  for (const item of result.candidates) {
    process.stdout.write(`  - ${item.path} (${item.humanSize}) — ${item.reason}\n`)
  }
  for (const item of result.skipped) {
    process.stdout.write(`  ! skipped ${item.path}: ${item.reason}\n`)
  }
  if (!result.apply && result.candidates.length > 0) {
    process.stdout.write('Re-run with --apply (e.g. pnpm runtime:clean -- --apply) to remove these targets.\n')
  }
}

function main(): void {
  const args = parseCli(process.argv.slice(2))
  if (args.help) {
    process.stdout.write([
      'Usage: node tools/dev/runtime-clean.ts [--status] [--apply] [options]',
      '  --status               inventory runtime/ slots, sizes, orphans, and doc citations',
      '  --apply                actually delete planned targets (default is dry-run)',
      '  --ttl-days <n>         TTL for tmp/ and logs/ (default 7)',
      '  --keep-logs <n>        newest log count exempt from TTL (default 40)',
      '  --all-tmp              include all tmp/ entries regardless of TTL',
      '  --strip-explore-homes  include simulated home/ trees under runtime/explore/*/',
      '  --e2e-sandbox          include the marker-guarded disposable E2E sandbox',
      '  --orphans              include unregistered top-level slots (skips cited unless --force)',
      '  --force                allow deleting cited orphans (never overrides protected slots)',
      '  --json                 machine-readable JSON output',
    ].join('\n') + '\n')
    return
  }
  const root = repoRoot()
  if (args.status) {
    const status = inspectRuntime(root)
    if (args.json) process.stdout.write(`${JSON.stringify(status, null, 2)}\n`)
    else printStatus(status)
    return
  }
  const result = cleanRuntime(root, args)
  if (args.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  else printClean(result)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main()
}
