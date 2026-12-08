import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** One child command's captured result. `error` is set when the spawn itself failed. */
export interface CommandResult {
  status: number
  stdout: string
  stderr: string
  error?: (Error & { code?: string }) | null
}

/** The injectable process/command seams a test (or a sandbox) may replace. */
export interface DevDeps {
  isAlive?: (pid: number) => boolean
  hasCommand?: (cmd: string) => boolean
  runCommand?: (cmd: string, args: string[], options?: Record<string, unknown>) => CommandResult
  kill?: (pid: number, sig: string) => void
  probeUrl?: (url: string) => boolean
  selfPid?: number
  termTimeoutMs?: number
}

type RunCommand = (cmd: string, args: string[], options?: Record<string, unknown>) => CommandResult
type HasCommand = (cmd: string) => boolean

export interface LsofEntry {
  fd: string
  lock: string
  name: string
}

export interface LsofRecord {
  pid: number
  command: string
  entries: LsofEntry[]
}

export interface PortOwnership {
  owned: boolean
  safeToSignal: boolean
  degraded: boolean
  reason: string
  listenerPids: number[]
  attributedPids: number[]
}

export interface LockHolder {
  pid: number
  command: string
  lockMode: string
  ports: number[]
  role: 'recorded' | 'ghost'
  attributedToHome: boolean
}

export interface LockEntry {
  path: string
  bucket: string
  sessionId: string
  active: boolean
  contention: boolean
  holders: LockHolder[]
}

export interface ProcessEntry {
  pid: number
  command: string
  ports: number[]
  heldLocks: string[]
  attributedToHome: boolean
  role: 'recorded' | 'ghost'
}

export interface LocksReport {
  home: string
  stateFile: string | null
  degraded: boolean
  degradedReasons: string[]
  lockScanStatus: string
  recordedGui: {
    pid: number | null
    port: number | null
    workspace: string | null
    mode: string | null
    url: string | null
    alive: boolean
    healthy: boolean
    portCheck: PortOwnership | null
  } | null
  processes: { recorded: ProcessEntry[]; ghosts: ProcessEntry[] }
  locks: { totalFiles: number; active: LockEntry[]; conflicts: LockEntry[]; items: LockEntry[] }
  hasGhostContention: boolean
}

export interface ReapReport {
  home: string
  reaped: Array<{ pid: number; signal: string; locks: string[] }>
  refused: Array<{ pid: number; reason: string }>
  remainingContention: LockEntry[]
  degraded: boolean
  degradedReasons: string[]
}

const CANDIDATE_COMMANDS = new Set(['node', 'dsh', 'tsx', 'pnpm'])

export function canonicalPath(targetPath: unknown): string {
  if (typeof targetPath !== 'string' || targetPath.trim() === '') return ''
  const resolved = path.resolve(targetPath)
  try {
    return fs.realpathSync(resolved)
  } catch {
    return resolved
  }
}

export function isPathInside(targetPath: unknown, rootDir: unknown): boolean {
  const target = canonicalPath(targetPath)
  const root = canonicalPath(rootDir)
  if (!target || !root) return false
  return target === root || target.startsWith(`${root}${path.sep}`)
}

export function globalDshHome(): string {
  return canonicalPath(path.join(os.homedir(), '.dsh'))
}

export function assertIsolatedHome(home: unknown): string {
  if (typeof home !== 'string' || home.trim() === '') {
    throw new Error('DSH_HOME is required and must not be empty')
  }
  const resolved = canonicalPath(home)
  const globalHome = globalDshHome()
  if (isPathInside(resolved, globalHome)) {
    throw new Error(`refusing to operate on global DSH home (${resolved}); use an isolated home`)
  }
  return resolved
}

/** Text of a scalar without `[object Object]`; this module must stay dependency-free. */
function asText(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value)
  return ''
}

function unescapeBashQuoted(raw: unknown): string {
  const s = asText(raw).trim()
  if (!s) return ''
  if (s.startsWith("$'") && s.endsWith("'") && s.length >= 3) {
    return s.slice(2, -1).replace(/\\([abefnrtv\\'"?]|x[0-9a-fA-F]{2}|[0-7]{1,3})/g, (_, esc: string) => {
      const map: Record<string, string> = {
        a: '\x07', b: '\b', e: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v',
        '\\': '\\', "'": "'", '"': '"', '?': '?',
      }
      if (map[esc]) return map[esc]
      if (esc.startsWith('x')) return String.fromCharCode(parseInt(esc.slice(1), 16))
      return String.fromCharCode(parseInt(esc, 8))
    })
  }
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    const inner = s.slice(1, -1)
    return s.startsWith("'") ? inner : inner.replace(/\\(["\\$`])/g, '$1')
  }
  let out = ''
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '\\' && i + 1 < s.length) {
      i += 1
      out += s[i] ?? ''
    } else {
      out += s[i] ?? ''
    }
  }
  return out
}

export function parseGuiState(stateFile: string | null | undefined): Record<string, string> | null {
  if (!stateFile || !fs.existsSync(stateFile)) return null
  let text = ''
  try {
    text = fs.readFileSync(stateFile, 'utf8')
  } catch {
    return null
  }
  const fields: Record<string, string> = {}
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    if (!/^[A-Z0-9_]+$/.test(key)) continue
    fields[key] = unescapeBashQuoted(line.slice(eq + 1))
  }
  return Object.keys(fields).length > 0 ? fields : null
}

function defaultHasCommand(cmd: string): boolean {
  const res = spawnSync('sh', ['-c', `command -v "${cmd}" >/dev/null 2>&1`], { encoding: 'utf8', timeout: 5000 })
  return res.status === 0
}

function defaultRunCommand(cmd: string, args: string[], options: Record<string, unknown> = {}): CommandResult {
  const res = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000, ...options })
  return {
    status: res.status ?? (res.error ? 1 : 0),
    stdout: asText(res.stdout),
    stderr: asText(res.stderr),
    error: res.error ?? null,
  }
}

export function isPidAlive(pid: unknown, deps: DevDeps = {}): boolean {
  const num = Number(pid)
  if (!Number.isInteger(num) || num <= 1) return false
  if (typeof deps.isAlive === 'function') return deps.isAlive(num)
  try {
    process.kill(num, 0)
    return true
  } catch (error) {
    return errorCodeOf(error) === 'EPERM'
  }
}

function defaultKill(pid: number, sig: string): void {
  process.kill(pid, sig)
}

function parseLsofFields(stdout: unknown): LsofRecord[] {
  const records: LsofRecord[] = []
  let current: LsofRecord | null = null
  for (const line of asText(stdout).split(/\r?\n/)) {
    if (!line) continue
    const tag = line[0]
    const value = line.slice(1)
    if (tag === 'p') {
      const pid = Number(value)
      if (Number.isInteger(pid) && pid > 0) {
        current = { pid, command: '', entries: [] }
        records.push(current)
      } else {
        current = null
      }
      continue
    }
    if (!current) continue
    if (tag === 'c') {
      current.command = value
    } else if (tag === 'f') {
      current.entries.push({ fd: value, lock: '', name: '' })
    } else if (tag === 'l') {
      const last = current.entries[current.entries.length - 1]
      if (last) last.lock = value
    } else if (tag === 'n') {
      let last = current.entries[current.entries.length - 1]
      if (!last) {
        last = { fd: '', lock: '', name: '' }
        current.entries.push(last)
      }
      last.name = value
    }
  }
  return records
}

function runLsof(args: string[], runCmd: RunCommand): CommandResult & { eperm: boolean; missing: boolean } {
  const res = runCmd('lsof', args)
  const stderr = asText(res.stderr)
  const eperm = /EPERM|Operation not permitted|Permission denied/i.test(stderr)
  const missing = res.error?.code === 'ENOENT'
  return { ...res, eperm, missing }
}

interface PortListeners {
  available: boolean
  degradedReason: string | null
  pids: number[]
}

function findPortListeners(port: number, hasCmd: HasCommand, runCmd: RunCommand): PortListeners {
  if (hasCmd('lsof')) {
    const res = runLsof(['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-F', 'p'], runCmd)
    if (res.missing || res.eperm) {
      return { available: false, degradedReason: res.missing ? 'lsof-missing' : 'lsof-eperm', pids: [] }
    }
    const pids = [...new Set(parseLsofFields(res.stdout).map(r => r.pid))]
    return { available: true, degradedReason: null, pids }
  }
  if (hasCmd('ss')) {
    const res = runCmd('ss', ['-ltnp', `sport = :${port}`])
    const pids = []
    for (const match of asText(res.stdout).matchAll(/pid=(\d+)/g)) {
      const num = Number(match[1])
      if (Number.isInteger(num) && num > 1) pids.push(num)
    }
    return { available: true, degradedReason: null, pids: [...new Set(pids)] }
  }
  return { available: false, degradedReason: 'tools-missing', pids: [] }
}

function queryPsField(flag: string, pid: number, runCmd: RunCommand): { ok: boolean; eperm: boolean; value: string } {
  const res = runCmd('ps', ['-o', `${flag}=`, '-p', String(pid)])
  const stderr = asText(res.stderr)
  if (res.error?.code === 'ENOENT' || /EPERM|Operation not permitted/i.test(stderr)) {
    return { ok: false, eperm: true, value: '' }
  }
  if (res.status !== 0) {
    return { ok: false, eperm: false, value: '' }
  }
  return { ok: true, eperm: false, value: asText(res.stdout).trim() }
}

function psMatchesTarget(lpid: number, targetPid: number, runCmd: RunCommand): { matched: boolean; psFailed: boolean } {
  const pgid = queryPsField('pgid', lpid, runCmd)
  if (!pgid.ok) return { matched: false, psFailed: true }
  if (Number(pgid.value) === targetPid) return { matched: true, psFailed: false }

  let cur = lpid
  for (let hop = 0; hop < 8 && cur > 1; hop += 1) {
    const ppid = queryPsField('ppid', cur, runCmd)
    if (!ppid.ok) return { matched: false, psFailed: true }
    const next = Number(ppid.value)
    if (!Number.isInteger(next) || next <= 1) break
    if (next === targetPid) return { matched: true, psFailed: false }
    cur = next
  }
  return { matched: false, psFailed: false }
}

interface OpenPaths {
  available: boolean
  pathsByPid: Map<number, string[]>
}

function openPathsForPids(pids: number[], hasCmd: HasCommand, runCmd: RunCommand): OpenPaths {
  const out = new Map<number, string[]>()
  if (!hasCmd('lsof') || pids.length === 0) return { available: false, pathsByPid: out }
  const chunkSize = 40
  for (let i = 0; i < pids.length; i += chunkSize) {
    const chunk = pids.slice(i, i + chunkSize).join(',')
    const res = runLsof(['-nP', '-a', '-p', chunk, '-Fn'], runCmd)
    if (res.missing || res.eperm) return { available: false, pathsByPid: out }
    for (const rec of parseLsofFields(res.stdout)) {
      const names = out.get(rec.pid) ?? []
      for (const entry of rec.entries) {
        if (entry.name && entry.name.startsWith('/')) names.push(entry.name)
      }
      out.set(rec.pid, names)
    }
  }
  return { available: true, pathsByPid: out }
}

interface PathAttribution {
  attributedToHome: boolean
  attributedToRepo: boolean
  touchesGlobalHome: boolean
}

function pidAttributedToRepoOrHome(
  openPaths: string[] | undefined,
  { home, repoRoot }: { home: string; repoRoot: string },
): PathAttribution {
  const globalHome = globalDshHome()
  let touchesHome = false
  let touchesRepoRuntime = false
  let touchesGlobalHome = false

  const vendorRoot = repoRoot ? canonicalPath(path.join(repoRoot, 'vendor/dsh')) : ''
  const packRoot = repoRoot ? canonicalPath(path.join(repoRoot, 'packages/bizsim-pack')) : ''
  for (const raw of openPaths ?? []) {
    if (isPathInside(raw, globalHome)) touchesGlobalHome = true
    if (home && isPathInside(raw, home)) touchesHome = true
    if (vendorRoot && isPathInside(raw, vendorRoot)) touchesRepoRuntime = true
    if (packRoot && isPathInside(raw, packRoot)) touchesRepoRuntime = true
  }
  if (touchesGlobalHome) return { attributedToHome: false, attributedToRepo: false, touchesGlobalHome: true }
  return {
    attributedToHome: touchesHome,
    attributedToRepo: touchesHome || touchesRepoRuntime,
    touchesGlobalHome: false,
  }
}

function urlPortMatches(url: unknown, expectedPort: number): boolean {
  const m = /^http:\/\/127\.0\.0\.1:(\d+)\//.exec(asText(url))
  return Boolean(m && Number(m[1]) === expectedPort)
}

function probeLocalUrlSync(url: string, deps: DevDeps): boolean {
  if (typeof deps.probeUrl === 'function') return deps.probeUrl(url)
  const res = spawnSync(
    process.execPath,
    ['-e', 'const http=require("node:http");const req=http.get(process.argv[1],{timeout:2000},(r)=>process.exit(r.statusCode>=200&&r.statusCode<400?0:1));req.on("error",()=>process.exit(1));req.on("timeout",()=>{req.destroy();process.exit(1);});', url],
    { encoding: 'utf8', timeout: 3000 },
  )
  return res.status === 0
}

export function checkPidOwnsPort({ pid, port, home = '', repoRoot = '', url = '', deps = {} }: {
  pid?: unknown
  port?: unknown
  home?: string
  repoRoot?: string
  url?: string
  deps?: DevDeps
} = {}): PortOwnership {
  const targetPid = Number(pid)
  const targetPort = Number(port)
  const hasCmd = deps.hasCommand ?? defaultHasCommand
  const runCmd = deps.runCommand ?? defaultRunCommand

  if (!Number.isInteger(targetPid) || targetPid <= 1) {
    return { owned: false, safeToSignal: false, degraded: false, reason: 'invalid-pid', listenerPids: [], attributedPids: [] }
  }
  if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535 || targetPort === 3080) {
    return { owned: false, safeToSignal: false, degraded: false, reason: 'invalid-or-global-port', listenerPids: [], attributedPids: [] }
  }
  if (!isPidAlive(targetPid, deps)) {
    return { owned: false, safeToSignal: false, degraded: false, reason: 'pid-dead', listenerPids: [], attributedPids: [] }
  }

  const listeners = findPortListeners(targetPort, hasCmd, runCmd)
  if (!listeners.available) {
    const canProbeUrl = Boolean(url && urlPortMatches(url, targetPort) && probeLocalUrlSync(url, deps))
    return {
      owned: canProbeUrl,
      safeToSignal: false,
      degraded: true,
      reason: canProbeUrl ? `${listeners.degradedReason}-url-reachable` : listeners.degradedReason ?? 'scan-unavailable',
      listenerPids: [],
      attributedPids: [],
    }
  }
  if (listeners.pids.length === 0) {
    return { owned: false, safeToSignal: false, degraded: false, reason: 'no-port-listener', listenerPids: [], attributedPids: [] }
  }
  if (listeners.pids.includes(targetPid)) {
    return {
      owned: true,
      safeToSignal: true,
      degraded: false,
      reason: 'direct-listener-match',
      listenerPids: listeners.pids,
      attributedPids: [targetPid],
    }
  }

  let psFailed = false
  const psMatched = []
  for (const lpid of listeners.pids) {
    const check = psMatchesTarget(lpid, targetPid, runCmd)
    if (check.psFailed) psFailed = true
    if (check.matched) psMatched.push(lpid)
  }
  if (psMatched.length > 0) {
    return {
      owned: true,
      safeToSignal: true,
      degraded: false,
      reason: 'ps-ancestry-match',
      listenerPids: listeners.pids,
      attributedPids: psMatched,
    }
  }

  if (psFailed && (home || repoRoot)) {
    const safeHome = home ? assertIsolatedHome(home) : ''
    const openInfo = openPathsForPids(listeners.pids, hasCmd, runCmd)
    if (openInfo.available) {
      const attributed = []
      for (const lpid of listeners.pids) {
        const attr = pidAttributedToRepoOrHome(openInfo.pathsByPid.get(lpid), { home: safeHome, repoRoot })
        if (attr.attributedToRepo) attributed.push(lpid)
      }
      if (attributed.length > 0) {
        return {
          owned: true,
          safeToSignal: true,
          degraded: true,
          reason: 'sandbox-ps-fallback-home-attributed',
          listenerPids: listeners.pids,
          attributedPids: attributed,
        }
      }
    }
    return {
      owned: false,
      safeToSignal: false,
      degraded: true,
      reason: 'ps-eperm-unattributed',
      listenerPids: listeners.pids,
      attributedPids: [],
    }
  }

  return {
    owned: false,
    safeToSignal: false,
    degraded: psFailed,
    reason: 'port-not-owned',
    listenerPids: listeners.pids,
    attributedPids: [],
  }
}

export function findSessionLockFiles(home: unknown): string[] {
  const safeHome = assertIsolatedHome(home)
  const sessionsRoot = path.join(safeHome, 'sessions')
  if (!fs.existsSync(sessionsRoot)) return []
  const results: string[] = []
  const visit = (dir: string, depth: number): void => {
    if (depth > 4) return
    let entries = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isSymbolicLink()) {
        if (!isPathInside(full, safeHome)) continue
      }
      if (entry.isDirectory()) {
        visit(full, depth + 1)
      } else if (entry.isFile() && entry.name === 'session.lock') {
        results.push(canonicalPath(full))
      }
    }
  }
  visit(sessionsRoot, 0)
  return [...new Set(results)].sort()
}

interface LockHolderRow {
  pid: number
  command: string
  lockMode: string
}

interface LockHolders {
  available: boolean
  degradedReason: string | null
  holdersByLock: Map<string, LockHolderRow[]>
}

function scanActiveLockHolders(lockFiles: string[], hasCmd: HasCommand, runCmd: RunCommand): LockHolders {
  const holdersByLock = new Map<string, LockHolderRow[]>()
  if (lockFiles.length === 0) return { available: true, degradedReason: null, holdersByLock }
  if (!hasCmd('lsof')) return { available: false, degradedReason: 'lsof-missing', holdersByLock }

  const chunkSize = 40
  for (let i = 0; i < lockFiles.length; i += chunkSize) {
    const chunk = lockFiles.slice(i, i + chunkSize)
    const res = runLsof(['-nP', '-F', 'pcfln', '--', ...chunk], runCmd)
    if (res.missing || res.eperm) {
      return { available: false, degradedReason: res.missing ? 'lsof-missing' : 'lsof-eperm', holdersByLock }
    }
    const targetSet = new Set(chunk.map(canonicalPath))
    for (const rec of parseLsofFields(res.stdout)) {
      for (const entry of rec.entries) {
        const normName = canonicalPath(entry.name)
        if (!targetSet.has(normName)) continue
        const list = holdersByLock.get(normName) ?? []
        if (!list.some(item => item.pid === rec.pid)) {
          list.push({ pid: rec.pid, command: rec.command || 'unknown', lockMode: entry.lock || '' })
        }
        holdersByLock.set(normName, list)
      }
    }
  }
  return { available: true, degradedReason: null, holdersByLock }
}

interface LocalListeners {
  available: boolean
  portsByPid: Map<number, number[]>
  cmdByPid: Map<number, string>
}

function scanLocalListeners(hasCmd: HasCommand, runCmd: RunCommand): LocalListeners {
  const portsByPid = new Map<number, number[]>()
  const cmdByPid = new Map<number, string>()
  if (!hasCmd('lsof')) return { available: false, portsByPid, cmdByPid }
  const res = runLsof(['-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pcn'], runCmd)
  if (res.missing || res.eperm) return { available: false, portsByPid, cmdByPid }
  for (const rec of parseLsofFields(res.stdout)) {
    if (rec.command) cmdByPid.set(rec.pid, rec.command)
    for (const entry of rec.entries) {
      const m = /:(\d+)$/.exec(asText(entry.name))
      if (!m) continue
      const port = Number(m[1])
      if (!Number.isInteger(port)) continue
      const ports = portsByPid.get(rec.pid) ?? []
      if (!ports.includes(port)) ports.push(port)
      portsByPid.set(rec.pid, ports)
    }
  }
  return { available: true, portsByPid, cmdByPid }
}

function classifySessionIdFromLock(lockPath: string): { bucket: string; sessionId: string } {
  const dir = path.dirname(lockPath)
  const sessionId = path.basename(dir)
  const bucket = path.basename(path.dirname(dir))
  return { bucket, sessionId }
}

export function inspectHomeLocksAndProcesses({ home, stateFile = '', repoRoot = '', deps = {} }: { home: unknown; stateFile?: string; repoRoot?: string; deps?: DevDeps } = { home: '' }): LocksReport {
  const safeHome = assertIsolatedHome(home)
  const hasCmd = deps.hasCommand ?? defaultHasCommand
  const runCmd = deps.runCommand ?? defaultRunCommand
  const selfPid = deps.selfPid ?? process.pid

  const state = stateFile ? parseGuiState(stateFile) : null
  const recordedPid = state?.GUI_PID ? Number(state.GUI_PID) : null
  const recordedPort = state?.GUI_PORT ? Number(state.GUI_PORT) : null
  const recordedAlive = recordedPid ? isPidAlive(recordedPid, deps) : false
  const portCheck = recordedPid && recordedPort
    ? checkPidOwnsPort({ pid: recordedPid, port: recordedPort, home: safeHome, repoRoot, url: state?.GUI_URL ?? '', deps })
    : null
  const recordedAllowedPids = new Set()
  if (recordedPid && recordedAlive && portCheck?.owned) {
    recordedAllowedPids.add(recordedPid)
    for (const p of portCheck.attributedPids) recordedAllowedPids.add(p)
  }

  const lockFiles = findSessionLockFiles(safeHome)
  const lockScan = scanActiveLockHolders(lockFiles, hasCmd, runCmd)
  const listenerScan = scanLocalListeners(hasCmd, runCmd)

  const degradedReasons = []
  if (!lockScan.available && lockScan.degradedReason) degradedReasons.push(lockScan.degradedReason)
  if (!listenerScan.available) degradedReasons.push('listener-scan-unavailable')
  if (portCheck?.degraded && portCheck.reason) degradedReasons.push(portCheck.reason)

  const candidatePids = new Set<number>()
  if (recordedPid && recordedPid !== selfPid && recordedAlive) candidatePids.add(recordedPid)
  for (const holders of lockScan.holdersByLock.values()) {
    for (const h of holders) {
      if (h.pid !== selfPid) candidatePids.add(h.pid)
    }
  }
  for (const [pid, ports] of listenerScan.portsByPid.entries()) {
    if (pid === selfPid || ports.includes(3080)) continue
    const cmd = (listenerScan.cmdByPid.get(pid) ?? '').toLowerCase()
    if (CANDIDATE_COMMANDS.has(cmd)) candidatePids.add(pid)
  }

  const openInfo = openPathsForPids([...candidatePids], hasCmd, runCmd)
  if (candidatePids.size > 0 && !openInfo.available) degradedReasons.push('process-fd-scan-unavailable')

  const lockRefsByPid = new Map<number, string[]>()
  for (const [lockPath, holders] of lockScan.holdersByLock.entries()) {
    for (const h of holders) {
      const list = lockRefsByPid.get(h.pid) ?? []
      list.push(lockPath)
      lockRefsByPid.set(h.pid, list)
    }
  }

  const processes: ProcessEntry[] = []
  for (const pid of [...candidatePids].sort((a, b) => a - b)) {
    const ports = listenerScan.portsByPid.get(pid) ?? []
    if (ports.includes(3080)) continue
    const openPaths = openInfo.pathsByPid.get(pid) ?? []
    const attr = pidAttributedToRepoOrHome(openPaths, { home: safeHome, repoRoot })
    if (attr.touchesGlobalHome) continue
    const heldLocks = lockRefsByPid.get(pid) ?? []
    const attributedToHome = attr.attributedToHome || heldLocks.length > 0
    const isRecorded = recordedAllowedPids.has(pid)
    if (!attributedToHome && !isRecorded) continue
    processes.push({
      pid,
      command: listenerScan.cmdByPid.get(pid) || lockScan.holdersByLock.get(heldLocks[0] ?? '')?.find(h => h.pid === pid)?.command || 'node',
      ports,
      heldLocks,
      attributedToHome,
      role: isRecorded ? 'recorded' : 'ghost',
    })
  }

  const procByPid = new Map(processes.map(p => [p.pid, p]))
  const locks: LockEntry[] = []
  const conflicts: LockEntry[] = []
  for (const lockPath of lockFiles) {
    const holders = (lockScan.holdersByLock.get(lockPath) ?? []).map((h) => {
      const proc = procByPid.get(h.pid)
      return {
        pid: h.pid,
        command: h.command,
        lockMode: h.lockMode,
        ports: proc?.ports ?? listenerScan.portsByPid.get(h.pid) ?? [],
        role: proc?.role ?? (recordedAllowedPids.has(h.pid) ? 'recorded' : 'ghost'),
        attributedToHome: Boolean(proc?.attributedToHome),
      }
    })
    const hasGhost = holders.some(h => h.role === 'ghost')
    const multiHolder = holders.length > 1
    const contention = hasGhost || multiHolder
    const { bucket, sessionId } = classifySessionIdFromLock(lockPath)
    const entry = { path: lockPath, bucket, sessionId, active: holders.length > 0, contention, holders }
    locks.push(entry)
    if (contention) conflicts.push(entry)
  }

  const ghosts = processes.filter(p => p.role === 'ghost')
  return {
    home: safeHome,
    stateFile: stateFile || null,
    degraded: degradedReasons.length > 0,
    degradedReasons: [...new Set(degradedReasons)],
    lockScanStatus: lockScan.available ? 'ok' : 'degraded',
    recordedGui: state
      ? {
        pid: recordedPid,
        port: recordedPort,
        workspace: state.GUI_WORKSPACE ?? null,
        mode: state.GUI_MODE ?? null,
        url: state.GUI_URL ?? null,
        alive: recordedAlive,
        healthy: Boolean(recordedAlive && portCheck?.owned),
        portCheck,
      }
      : null,
    processes: {
      recorded: processes.filter(p => p.role === 'recorded'),
      ghosts,
    },
    locks: {
      totalFiles: lockFiles.length,
      active: locks.filter(l => l.active),
      conflicts,
      items: locks,
    },
    hasGhostContention: conflicts.length > 0 || ghosts.some(g => g.heldLocks.length > 0),
  }
}

async function waitForExit(pid: number, timeoutMs: number, deps: DevDeps): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!isPidAlive(pid, deps)) return true
    await new Promise(r => setTimeout(r, 50))
  }
  return !isPidAlive(pid, deps)
}

export async function reapGhostLockHolders({ home, stateFile = '', repoRoot = '', deps = {} }: { home: unknown; stateFile?: string; repoRoot?: string; deps?: DevDeps } = { home: '' }): Promise<ReapReport> {
  const killFn = deps.kill ?? defaultKill
  const selfPid = deps.selfPid ?? process.pid
  const termTimeoutMs = deps.termTimeoutMs ?? 3000
  const report = inspectHomeLocksAndProcesses({ home, stateFile, repoRoot, deps })

  const candidates = new Map<number, { pid: number; ports: number[]; attributedToHome: boolean; locks: string[] }>()
  for (const conflict of report.locks.conflicts) {
    for (const h of conflict.holders) {
      if (h.role !== 'ghost') continue
      if (!candidates.has(h.pid)) {
        candidates.set(h.pid, { pid: h.pid, ports: h.ports, attributedToHome: h.attributedToHome, locks: [conflict.path] })
      } else {
        candidates.get(h.pid)?.locks.push(conflict.path)
      }
    }
  }

  const reaped = []
  const refused = []
  for (const item of candidates.values()) {
    if (!Number.isInteger(item.pid) || item.pid <= 1 || item.pid === selfPid) {
      refused.push({ pid: item.pid, reason: 'invalid-or-self-pid' })
      continue
    }
    if (item.ports.includes(3080)) {
      refused.push({ pid: item.pid, reason: 'port-3080-out-of-bounds' })
      continue
    }
    if (!item.attributedToHome) {
      refused.push({ pid: item.pid, reason: 'not-attributed-to-isolated-home' })
      continue
    }
    try {
      killFn(item.pid, 'SIGTERM')
    } catch (error) {
      if (errorCodeOf(error) !== 'ESRCH') {
        refused.push({ pid: item.pid, reason: `sigterm-failed:${errorCodeOf(error) ?? 'unknown'}` })
        continue
      }
    }
    let exited = await waitForExit(item.pid, termTimeoutMs, deps)
    let signalUsed = 'SIGTERM'
    if (!exited) {
      try {
        killFn(item.pid, 'SIGKILL')
        signalUsed = 'SIGKILL'
      } catch (error) {
        if (errorCodeOf(error) !== 'ESRCH') {
          refused.push({ pid: item.pid, reason: `sigkill-failed:${errorCodeOf(error) ?? 'unknown'}` })
          continue
        }
      }
      exited = await waitForExit(item.pid, 500, deps)
    }
    if (exited) reaped.push({ pid: item.pid, signal: signalUsed, locks: item.locks })
    else refused.push({ pid: item.pid, reason: 'process-survived-sigkill' })
  }

  const after = inspectHomeLocksAndProcesses({ home, stateFile, repoRoot, deps })
  return {
    home: report.home,
    reaped,
    refused,
    remainingContention: after.locks.conflicts,
    degraded: after.degraded,
    degradedReasons: after.degradedReasons,
  }
}

/** The `code` an OS/child error carries, when it has one. */
function errorCodeOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

function cliFlag(args: string[], name: string): string {
  const idx = args.indexOf(name)
  return idx >= 0 ? args[idx + 1] ?? '' : ''
}

async function runCli(): Promise<void> {
  const [subcmd, ...rest] = process.argv.slice(2)
  if (subcmd === 'check-port') {
    const pid = Number(cliFlag(rest, '--pid'))
    const port = Number(cliFlag(rest, '--port'))
    const home = cliFlag(rest, '--home')
    const repoRoot = cliFlag(rest, '--repo-root')
    const url = cliFlag(rest, '--url')
    const result = checkPidOwnsPort({ pid, port, home, repoRoot, url })
    if (rest.includes('--flat')) {
      const pids = result.attributedPids.join(' ')
      process.stdout.write(`${result.owned ? 1 : 0}|${result.safeToSignal ? 1 : 0}|${result.reason}|${pids}\n`)
    } else {
      process.stdout.write(`${JSON.stringify(result)}\n`)
    }
    process.exit(result.owned ? 0 : 1)
  }
  if (subcmd === 'check-locks') {
    const home = cliFlag(rest, '--home') || process.env.DSH_HOME || ''
    const stateFile = cliFlag(rest, '--state')
    const repoRoot = cliFlag(rest, '--repo-root')
    const reap = rest.includes('--reap')
    if (reap) {
      const result = await reapGhostLockHolders({ home, stateFile, repoRoot })
      process.stdout.write(`${JSON.stringify(result)}\n`)
      process.exit(result.remainingContention.length > 0 ? 3 : 0)
    }
    const result = inspectHomeLocksAndProcesses({ home, stateFile, repoRoot })
    process.stdout.write(`${JSON.stringify(result)}\n`)
    process.exit(result.locks.conflicts.length > 0 ? 3 : 0)
  }
  process.stderr.write('usage: node tools/dev/lib/dev-instance.ts <check-port|check-locks> ...\n')
  process.exit(2)
}

const isMain = Boolean(
  process.argv[1] && canonicalPath(process.argv[1]) === canonicalPath(fileURLToPath(import.meta.url)),
)
if (isMain) {
  runCli().catch((error: unknown) => {
    process.stderr.write(`dev-instance: ${error instanceof Error ? error.message : asText(error)}\n`)
    process.exit(2)
  })
}
