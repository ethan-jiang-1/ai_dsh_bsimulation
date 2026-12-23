import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { packRoot } from '../lib/paths.ts'
import { shellWriteTargets } from '../lib/shell.ts'
import { isRecord } from '../lib/value.ts'

export const HOST_LOG_FILE = 'bizsim-host.jsonl'
export const HOST_LOG_BACKUP_FILE = 'bizsim-host.1.jsonl'
export const DEFAULT_MAX_LOG_BYTES = 1024 * 1024

const MAX_STRING_CHARS = 400
const MAX_REDACT_DEPTH = 5
const SENSITIVE_KEY = /token|secret|password|passwd|api[-_]?key|authorization|cookie|credential/i
const TARGET_PATH_IN_CMD = '(?:pev/[^/\\s"\'`]+/[^/\\s"\'`]+/VALIDATE\\.md|panel/verdicts/[^/\\s"\'`]+\\.json)'
const INLINE_REDACTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Bearer\s+[a-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]'],
  [/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]'],
  [/([?&](?:token|api_key|apikey|access_token|secret)=)[^&\s"'<>]+/gi, '$1[REDACTED]'],
  [/(\b(?:DEEPSEEK_API_KEY|API_KEY|ACCESS_TOKEN|AUTH_TOKEN)\s*=\s*["']?)[^\s"'`]+/gi, '$1[REDACTED]'],
]

export const WRITE_TOOLS = new Set([
  'write', 'edit', 'fs_write', 'fs_edit', 'write_file', 'edit_file', 'apply_patch', 'multi_edit', 'replace_file_content',
])
export const PROTECTED_ARTIFACT_RE = /(?:^|[/\\])(?:pev[/\\][^/\\]+[/\\][^/\\]+[/\\]VALIDATE\.md|panel[/\\]verdicts[/\\][^/\\]+\.json)$/i
const PROTECTED_PATH_IN_CMD_RE = new RegExp(TARGET_PATH_IN_CMD, 'i')
const SHELL_REDIRECT_PROTECTED_RE = new RegExp(`(?:^|[^0-9&])>>?\\s*(?!\\/dev\\/null\\b)(?!&)["']?[^\\s;&|]*?${TARGET_PATH_IN_CMD}`, 'i')
const SHELL_MUTATE_PROTECTED_RE = new RegExp(
  [
    `\\btee\\s+(?:-a\\s+)?["']?[^\\s;&|]*?${TARGET_PATH_IN_CMD}`,
    `\\b(?:cp|mv|rm|truncate|install)\\b[^\\n;&|]*${TARGET_PATH_IN_CMD}`,
    '\\bsed\\s+(?:-[a-z]*i|--in-place)\\b',
    '\\b(?:perl|ruby)\\s+-[a-z]*i\\b',
  ].join('|'),
  'i',
)
const SCRIPT_WRITE_PRIMITIVE_RE = new RegExp(
  [
    '\\b(?:writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync)\\s*\\(',
    '\\bopen\\s*\\([^)]*,\\s*(?:mode\\s*=\\s*)?[\'"][wax+]',
    '(?:\\.|->)\\s*write(?:_text|_bytes|lines)?\\s*\\(',
    '\\bjson\\.dump\\s*\\(',
    '\\b(?:shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|replace|rename))\\s*\\(',
  ].join('|'),
  'is',
)
export const SOURCE_FISHING_RE = /(?:^|[/\\\s"'`])(?:node_modules|vendor[/\\]dsh)[/\\]/i

/**
 * The pack's own shipped files (templates, skills, scaffold, CLI) are product
 * data a Lead legitimately reads on the skills' instruction (BUG-326): only
 * its implementation source under `src/` stays a fishing target alongside
 * `vendor/dsh` and every other `node_modules` tree.
 */
const PACK_ASSET_PREFIX_RE = /node_modules[/\\](?!dsh-bizsim-pack[/\\]src[/\\])dsh-bizsim-pack/g

export interface HostLogOptions {
  readonly enabled?: boolean | undefined
  readonly logDir?: string | undefined
  readonly home?: string | undefined
  readonly maxBytes?: number | undefined
  readonly env?: Readonly<Record<string, string | undefined>> | undefined
}

export interface HostLoggerContext {
  readonly get?: ((name: string) => unknown) | undefined
  readonly logger?: unknown
}

export interface HostTraceContext extends HostLoggerContext {
  readonly on?: ((event: 'tools/result', listener: (exec: unknown, result: unknown) => void) => unknown) | undefined
}

export interface ShellFailureReport {
  readonly level: 'warn' | 'info'
  readonly exitCode: number | null
  readonly reason: string
}

export interface RuntimeToolSmell {
  readonly smell: string
  readonly level: 'warn' | 'info'
  readonly detail: string
  readonly runDir?: string | null | undefined
  readonly errorCode?: string | undefined
}

export interface DetectToolSmellsOptions {
  readonly runDir?: string | null | undefined
  readonly agentPreset?: string | null | undefined
  readonly homeRoot?: string | null | undefined
  readonly allowedRoots?: readonly string[] | undefined
}

type LoggerFn = (topic: string) => unknown
type LogMethod = (body: unknown) => void
type ExporterFn = (exporter: {
  readonly colors: boolean
  readonly levels: Readonly<Record<string, number>>
  readonly export: (message: unknown) => void
}) => unknown

function isRecordOrFn(value: unknown): value is Record<string, unknown> {
  return (typeof value === 'object' || typeof value === 'function') && value !== null
}

function logMethodOf(target: unknown, level: string): LogMethod | null {
  if (!isRecordOrFn(target)) return null
  const fn = target[level]
  return typeof fn === 'function' ? (fn as LogMethod).bind(target) : null
}

function exporterOf(logger: unknown): ExporterFn | null {
  if (!isRecordOrFn(logger)) return null
  const fn = logger.exporter
  return typeof fn === 'function' ? (fn as ExporterFn).bind(logger) : null
}

/** Look up an optional Cordis host service, returning null when absent or unregistered. */
export function hostService(ctx: HostLoggerContext | null | undefined, name: string): unknown {
  try {
    return typeof ctx?.get === 'function' ? (ctx.get(name) ?? null) : null
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: optional DSH host service returns null when absent
    return null
  }
}

/** Call a Cordis scoped or flat logger method cleanly without throwing on boot paths. */
export function logHost(ctx: HostLoggerContext | null | undefined, level: string, message: string): void {
  try {
    if (typeof ctx?.logger === 'function') {
      logMethodOf((ctx.logger as LoggerFn)('bizsim:host'), level)?.(message)
      return
    }
    logMethodOf(ctx?.logger, level)?.(message)
  } catch {
    /* a logger is not a dependency of a boot */
  }
}

/** True when a path or command fishes in the vendor or dependency source trees. */
export function isSourceTreeFishing(text: unknown): boolean {
  if (typeof text !== 'string' || text === '') return false
  return SOURCE_FISHING_RE.test(text.replace(PACK_ASSET_PREFIX_RE, '<bizsim-pack>'))
}

const HOME_SEARCH_RE = /\b(?:find|grep|rg|fd|fdfind|ag)\b/
const ABS_PATH_TOKEN_RE = /(?<![\w.~-])(\/[^\s"'`;&|)<>]+)/g

/**
 * True when a shell command runs a search primitive with a root inside the
 * host home tree but outside every allowed root (workspace, run, attachment
 * home, pack). `cd <home> && find .` counts through the cd path itself, and
 * `~` / `$HOME` expand against homeRoot (BUG-326).
 */
export function isHomeFishingBash(
  command: unknown,
  { homeRoot = null, allowedRoots = [] }: { readonly homeRoot?: string | null; readonly allowedRoots?: readonly string[] } = {},
): boolean {
  if (typeof command !== 'string' || command === '') return false
  if (typeof homeRoot !== 'string' || homeRoot === '') return false
  if (!HOME_SEARCH_RE.test(command)) return false
  const home = homeRoot.replace(/[/\\]+$/, '')
  const normalized = command
    .replaceAll('${HOME}', home)
    .replaceAll('$HOME', home)
    .replaceAll('~', home)
  const allowed = allowedRoots
    .filter(item => typeof item === 'string' && item !== '')
    .map(item => item.replace(/[/\\]+$/, ''))
  for (const match of normalized.matchAll(ABS_PATH_TOKEN_RE)) {
    const candidate = match[1]
    if (!candidate || !candidate.startsWith(home)) continue
    if (allowed.some(root => candidate === root || candidate.startsWith(`${root}/`) || candidate.startsWith(`${root}\\`))) continue
    return true
  }
  return false
}

export const BSIM_CLI_INVOCATION_RE = /(?:^|&&|;)\s*node\s+["']?[^"'\s]*dsh-bizsim-pack\/scripts\/bsim\/cli\.mjs["']?\s/
const SLEEP_POLL_RE = /\bsleep\s+\d+(?:\.\d+)?\b/
export const SHELL_TOOLS = new Set(['bash', 'pwsh'])
const SHELL_EXIT_CODE_RE = /\n\[exit code: (\d+)\]$/
const SHELL_SIGNAL_RE = /\n\[killed by signal: ([^\]]+)\]$/
const SHELL_TIMEOUT_RE = /\n\[timed out after (\d+ms)\]/
const SHELL_SANDBOX_DENIED_RE = /\n\[sandbox: file access denied[^\]]*\]/

/** True only when a shell command mentions a protected artifact AND performs a write/mutation (not read-only inspection). */
export function isProtectedBashWrite(command: unknown, cwd = '/'): boolean {
  if (typeof command !== 'string') return false
  if (shellWriteTargets(command, cwd).some(target => PROTECTED_ARTIFACT_RE.test(target.replaceAll('\\', '/')))) return true
  if (!PROTECTED_PATH_IN_CMD_RE.test(command)) return false
  return SHELL_REDIRECT_PROTECTED_RE.test(command)
    || SHELL_MUTATE_PROTECTED_RE.test(command)
    || SCRIPT_WRITE_PRIMITIVE_RE.test(command)
}

/** Redact sensitive inline patterns and cap string length. */
function redactString(raw: string): string {
  let out = raw
  for (const [pattern, replacement] of INLINE_REDACTIONS) {
    out = out.replace(pattern, replacement)
  }
  if (out.length > MAX_STRING_CHARS) {
    return `${out.slice(0, MAX_STRING_CHARS)}...(truncated)`
  }
  return out
}

/** Recursively redact sensitive keys/strings with depth and cycle guards. */
export function redactLogValue(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'string') return redactString(value)
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) }
  }
  if (typeof value === 'symbol' || typeof value === 'bigint') return value.toString()
  if (typeof value === 'function') return '[function]'
  if (depth >= MAX_REDACT_DEPTH) return '[truncated]'
  if (seen.has(value)) return '[circular]'
  seen.add(value)
  if (Array.isArray(value)) {
    const items: unknown[] = value
    return items.slice(0, 20).map(item => redactLogValue(item, depth + 1, seen))
  }
  const out: Record<string, unknown> = {}
  const entries = Object.entries(value).slice(0, 40)
  for (const [key, item] of entries) {
    out[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : redactLogValue(item, depth + 1, seen)
  }
  return out
}

function publishInspectorMirror(ctx: HostLoggerContext | null | undefined, topic: string, level: string, safe: unknown): void {
  try {
    const inspector = hostService(ctx, 'inspector')
    if (!isRecordOrFn(inspector) || typeof inspector.publish !== 'function') return
    const body = isRecord(safe) ? safe : { payload: safe ?? null }
    const publish = inspector.publish as (t: string, data: unknown) => void
    publish.call(inspector, topic, JSON.parse(JSON.stringify({ level, ...body })))
  } catch {
    /* optional inspector mirroring is best-effort and must never break host boot or turns */
  }
}

/** Emit one structured record through Cordis `ctx.logger` (fail-soft) and optional inspector. */
export function emitHostTrace(ctx: HostLoggerContext | null | undefined, topic: string, level: string, payload: unknown): void {
  const safe = redactLogValue(payload)
  try {
    let logged = false
    if (typeof ctx?.logger === 'function') {
      const scoped = (ctx.logger as LoggerFn)(topic)
      const fn = logMethodOf(scoped, level)
      if (fn) {
        fn(safe)
        logged = true
      }
    }
    if (!logged) {
      const fn = logMethodOf(ctx?.logger, level)
      if (fn) fn(`${topic} ${JSON.stringify(safe)}`)
    }
  } catch {
    /* logging is best-effort and must never break host boot or turns */
  }
  publishInspectorMirror(ctx, topic, level, safe)
}

/** Resolve the isolated log directory without ever falling back to `~/.dsh`. */
function resolveHostLogDir(ctx: HostLoggerContext | null | undefined, options: HostLogOptions = {}): string | null {
  if (options.enabled === false) return null
  if (typeof options.logDir === 'string' && options.logDir.trim() !== '') {
    return path.resolve(options.logDir)
  }
  if (typeof options.home === 'string' && options.home.trim() !== '') {
    return path.join(path.resolve(options.home), 'logs')
  }
  const homePathFn = hostService(ctx, 'dshHomePath')
  if (typeof homePathFn === 'function') {
    try {
      const resolved: unknown = (homePathFn as (sub: string) => unknown)('logs')
      if (typeof resolved === 'string' && resolved.trim() !== '') return path.resolve(resolved)
    } catch {
      /* fall through to env lookup */
    }
  }
  let profileHome = ''
  const profileCtx = hostService(ctx, 'profileContext')
  if (isRecord(profileCtx) && typeof profileCtx.home === 'string') {
    profileHome = profileCtx.home.trim()
  }
  const env = options.env ?? process.env
  const rawHome = profileHome || (env.DSH_HOME ?? '').trim() || (env.BSIM_HOME ?? '').trim()
  return rawHome ? path.join(path.resolve(rawHome), 'logs') : null
}

/**
 * The host's durable state directory (`<home>/logs`), the same owner the host
 * trace log writes to. Never falls back to `~/.dsh`; `null` means no home, so
 * a caller keeps its own in-memory fallback instead of guessing a path.
 */
export function hostStateDirOf(ctx: HostLoggerContext | null | undefined): string | null {
  return resolveHostLogDir(ctx, {})
}

function fileSizeOrZero(filePath: string): number {
  try {
    // bizsim-lint-allow no-raw-case-fs: inspects external $DSH_HOME/logs/bizsim-host.jsonl rotation size
    return fs.statSync(filePath).size
  } catch {
    return 0
  }
}

function appendRotatingJsonl(logDir: string, line: string, maxBytes: number): void {
  const filePath = path.join(logDir, HOST_LOG_FILE)
  const backupPath = path.join(logDir, HOST_LOG_BACKUP_FILE)
  try {
    // bizsim-lint-allow no-raw-case-fs: creates external $DSH_HOME/logs directory for host JSONL exporter
    fs.mkdirSync(logDir, { recursive: true, mode: 0o700 })
    const incomingBytes = Buffer.byteLength(line, 'utf8')
    const currentSize = fileSizeOrZero(filePath)
    if (currentSize > 0 && currentSize + incomingBytes > maxBytes) {
      try {
        // bizsim-lint-allow no-raw-case-fs: rotates external $DSH_HOME/logs/bizsim-host.jsonl to single backup
        fs.renameSync(filePath, backupPath)
      } catch {
        // bizsim-lint-allow no-raw-case-fs: cross-device or Windows rotation fallback overwrites backup then truncates
        fs.copyFileSync(filePath, backupPath)
        fs.truncateSync(filePath, 0)
      }
    }
    // bizsim-lint-allow no-raw-case-fs: appends redacted JSONL line into external $DSH_HOME/logs/bizsim-host.jsonl
    fs.appendFileSync(filePath, line, { encoding: 'utf8', mode: 0o600 })
  } catch {
    /* fail-soft: unwritable log paths must never interrupt host boot or tool execution */
  }
}

function formatExporterRecord(message: Record<string, unknown>): Record<string, unknown> {
  const name = typeof message.name === 'string' ? message.name : 'default'
  const level = typeof message.type === 'string' ? message.type : 'info'
  const rawTs = typeof message.ts === 'number' && Number.isFinite(message.ts) ? message.ts : Date.now()
  const ts = new Date(rawTs).toISOString()
  const args: unknown[] = Array.isArray(message.args) ? message.args : []
  if (args.length === 1 && isRecord(args[0]) && !(args[0] instanceof Error)) {
    return { ts, level, name, data: redactLogValue(args[0]) }
  }
  const text = args
    .map(arg => (typeof arg === 'string' ? arg : JSON.stringify(redactLogValue(arg))))
    .join(' ')
  return { ts, level, name, message: redactString(text) }
}

/** Register a thin disposable Cordis `ctx.logger.exporter()` persisting `bizsim:*` and host `warn`/`error`. */
export function installHostLogExporter(ctx: HostLoggerContext | null | undefined, options: HostLogOptions = {}): () => void {
  const logDir = resolveHostLogDir(ctx, options)
  const registerExporter = logDir ? exporterOf(ctx?.logger) : null
  if (!logDir || !registerExporter) return () => {}
  const maxBytes = typeof options.maxBytes === 'number' && Number.isInteger(options.maxBytes) && options.maxBytes > 0
    ? options.maxBytes
    : DEFAULT_MAX_LOG_BYTES
  const exporter = {
    colors: false,
    levels: { default: 3 },
    export(message: unknown) {
      try {
        if (!isRecord(message)) return
        const name = typeof message.name === 'string' ? message.name : ''
        const type = typeof message.type === 'string' ? message.type : ''
        if (!name.startsWith('bizsim:') && type !== 'warn' && type !== 'error') return
        const row = formatExporterRecord(message)
        appendRotatingJsonl(logDir, `${JSON.stringify(row)}\n`, maxBytes)
      } catch {
        /* fail-soft: malformed log payloads or throwing getters must never break Cordis logger dispatch */
      }
    },
  }
  try {
    const dispose = registerExporter(exporter)
    return typeof dispose === 'function' ? (dispose as () => void) : () => {}
  } catch {
    return () => {}
  }
}

export function argPathOf(args: unknown): string {
  if (!isRecord(args)) return ''
  for (const key of ['file_path', 'path', 'file', 'filePath', 'target', 'target_file', 'TargetFile', 'Path']) {
    const val = args[key]
    if (typeof val === 'string' && val.trim() !== '') return val.trim()
  }
  return ''
}

/** Patch headers that name a file the batch writes (`*** Add File:`, `*** Update File:`, `*** Delete File:`). */
// Match DSH parsePatch's Unicode `\p{White_Space}` (includes `\u0085` NEL) so leading/trailing whitespace cannot smuggle paths.
const PATCH_WHITE_SPACE_TRIM_RE = /^\p{White_Space}+|\p{White_Space}+$/gu
const PATCH_FILE_HEADER_RE = /^\*{3}\p{White_Space}*(?:Add|Update|Delete)\p{White_Space}+File:\p{White_Space}*(.+?)\p{White_Space}*$/u
const PATCH_MOVE_HEADER_RE = /^\*{3}\p{White_Space}*Move\p{White_Space}+to:\p{White_Space}*(.+?)\p{White_Space}*$/u

/**
 * Every case-relative target one mutating tool call writes.
 *
 * The tool's own schema decides where its target lives: `apply_patch` carries
 * the whole batch in `input`, so its targets are the patch headers, and every
 * other write tool names one path field. One reader, so a new schema cannot
 * bypass a fence that only knew the older field names (BUG-732).
 */
export function argPathsOf(toolName: string, args: unknown): string[] {
  if (toolName === 'apply_patch') {
    const patch = isRecord(args) && typeof args.input === 'string' ? args.input : ''
    const paths: string[] = []
    for (const raw of patch.split(/\r?\n/)) {
      // Match DSH parsePatch Unicode `\p{White_Space}` trimming (incl. `\u0085` NEL).
      const line = raw.replace(PATCH_WHITE_SPACE_TRIM_RE, '')
      const header = PATCH_FILE_HEADER_RE.exec(line) ?? PATCH_MOVE_HEADER_RE.exec(line)
      const target = (header?.[1] ?? '').replace(PATCH_WHITE_SPACE_TRIM_RE, '')
      if (target !== '') paths.push(target)
    }
    return paths
  }
  const single = argPathOf(args)
  return single === '' ? [] : [single]
}

export function argCommandOf(args: unknown): string {
  if (!isRecord(args)) return ''
  if (typeof args.command === 'string') return args.command
  if (typeof args.CommandLine === 'string') return args.CommandLine
  return ''
}

function resultTextOf(result: unknown): string {
  if (!isRecord(result) || !Array.isArray(result.content)) return ''
  const blocks: unknown[] = result.content
  return blocks
    .filter((block): block is Record<string, unknown> & { readonly text: string } => isRecord(block) && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
}

/** Extract a concise human-readable error message from a DSH `tools/result` payload. */
export function toolErrorMessageOf(result: unknown): string {
  const errObj = isRecord(result) && isRecord(result.error) ? result.error : null
  if (errObj && typeof errObj.message === 'string' && errObj.message.trim() !== '') {
    return errObj.message.trim()
  }
  const text = resultTextOf(result).trim()
  return text || 'tool returned isError=true'
}

/** Detect DSH shell-seam failure markers (`[exit code: N]`, signal, timeout, sandbox denial) on non-isError shell results. */
export function detectShellExitFailure(result: unknown): ShellFailureReport | null {
  const text = resultTextOf(result)
  if (!text) return null
  const sandbox = text.match(SHELL_SANDBOX_DENIED_RE)
  if (sandbox) return { level: 'warn', exitCode: null, reason: sandbox[0].trim() }
  const timeout = text.match(SHELL_TIMEOUT_RE)
  const signal = text.match(SHELL_SIGNAL_RE)
  if (timeout || signal) {
    return {
      level: 'warn',
      exitCode: null,
      reason: [timeout ? `timed out after ${timeout[1]}` : null, signal ? `killed by signal ${signal[1]}` : null]
        .filter(Boolean)
        .join('; '),
    }
  }
  const exit = text.match(SHELL_EXIT_CODE_RE)
  if (!exit) return null
  const code = Number(exit[1])
  if (!Number.isFinite(code) || code === 0) return null
  return { level: code >= 126 ? 'warn' : 'info', exitCode: code, reason: `exit code ${code}` }
}

function touchesTmp(targetPath: string, command: string): boolean {
  const tmpPrefix = os.tmpdir().replace(/[/\\]+$/, '')
  const haystacks = [targetPath, command].filter(Boolean)
  for (const text of haystacks) {
    if (/(?:^|[\s"'`=<>])\/tmp(?:[/\\]|$)/.test(text)) return true
    if (tmpPrefix && tmpPrefix !== '/tmp' && text.includes(tmpPrefix)) return true
  }
  return false
}

/** Extract a structured error code from a DSH `tools/result` payload, or null when absent. */
export function toolErrorCodeOf(result: unknown): string | null {
  const errObj = isRecord(result) && isRecord(result.error) ? result.error : null
  const infoObj = errObj && isRecord(errObj.info) ? errObj.info : null
  const code = infoObj?.code ?? errObj?.code
  return typeof code === 'string' && code.trim() !== '' ? code.trim() : null
}

/** Pure detector of runtime BizSim smells from one finalized `tools/result` observation. */
export function detectRuntimeToolSmells(
  exec: unknown,
  result: unknown,
  { runDir = null, agentPreset = null, homeRoot = null, allowedRoots = [] }: DetectToolSmellsOptions = {},
): RuntimeToolSmell[] {
  const execRec = isRecord(exec) ? exec : null
  const tool = execRec && typeof execRec.name === 'string' ? execRec.name : ''
  const args = execRec?.arguments
  const targetPaths = argPathsOf(tool, args)
  const targetPath = targetPaths[0] ?? ''
  const command = argCommandOf(args)
  const smells: RuntimeToolSmell[] = []
  const isLeadOrUnknown = !agentPreset || agentPreset === 'lead'
  const protectedTarget = targetPaths.find(candidate => PROTECTED_ARTIFACT_RE.test(candidate)) ?? ''
  const writeTool = WRITE_TOOLS.has(tool)
    || (tool === 'str_replace_editor' && (!isRecord(args) || args.command !== 'view'))

  if (isLeadOrUnknown && ((writeTool && protectedTarget !== '')
    || (SHELL_TOOLS.has(tool) && isProtectedBashWrite(command, runDir ?? '/')))) {
    smells.push({ smell: 'protected-artifact-write', level: 'warn', detail: protectedTarget || targetPath || command })
  }
  if (SHELL_TOOLS.has(tool) && SLEEP_POLL_RE.test(command)) {
    smells.push({ smell: 'bash-sleep-polling', level: 'warn', detail: command })
  }
  const isBsimCli = SHELL_TOOLS.has(tool) && BSIM_CLI_INVOCATION_RE.test(command)
  if (!isBsimCli && (targetPaths.some(candidate => isSourceTreeFishing(candidate)) || isSourceTreeFishing(command))) {
    smells.push({ smell: 'source-tree-fishing', level: 'warn', detail: targetPath || command })
  }
  if (SHELL_TOOLS.has(tool) && isHomeFishingBash(command, { homeRoot, allowedRoots })) {
    smells.push({ smell: 'host-home-fishing', level: 'warn', detail: command })
  }
  if ((targetPaths.some(candidate => touchesTmp(candidate, '')) || touchesTmp('', command))
    && (WRITE_TOOLS.has(tool) || SHELL_TOOLS.has(tool))) {
    smells.push({ smell: 'tmp-out-of-workspace', level: 'warn', detail: targetPath || command })
  }
  if (isRecord(result) && result.isError === true) {
    const errorCode = toolErrorCodeOf(result)
    smells.push({
      smell: 'tool-error',
      level: 'warn',
      detail: toolErrorMessageOf(result),
      runDir,
      ...(errorCode ? { errorCode } : {}),
    })
  } else if (SHELL_TOOLS.has(tool)) {
    const shellFailure = detectShellExitFailure(result)
    if (shellFailure) {
      smells.push({
        smell: 'shell-non-zero-exit',
        level: shellFailure.level,
        detail: `${shellFailure.reason}: ${command || '(unknown command)'}`,
        runDir,
      })
    }
  }
  return smells
}

/** Observe finalized tool outcomes via DSH's weakest non-waterfall `tools/result` hook. */
export function installRuntimeToolObserver(
  ctx: HostTraceContext | null | undefined,
  resolveRun: ((agent: unknown) => string | null) | undefined,
): () => void {
  if (typeof ctx?.on !== 'function') return () => {}
  const unsub = ctx.on('tools/result', (exec, result) => {
    const execRec = isRecord(exec) ? exec : null
    const agent = execRec?.agent
    const session = isRecord(agent) && isRecord(agent.session) ? agent.session : null
    const header = session && isRecord(session.header) ? session.header : null
    const sessionId = header && typeof header.id === 'string' ? header.id : null
    const agentPreset = header && typeof header.agentPreset === 'string' ? header.agentPreset : null
    const run = typeof resolveRun === 'function' ? resolveRun(agent) : null
    const cwd = header && typeof header.cwd === 'string' ? header.cwd : null
    let profileHome = ''
    const profileCtx = hostService(ctx, 'profileContext')
    if (isRecord(profileCtx) && typeof profileCtx.home === 'string') {
      profileHome = profileCtx.home.trim()
    }
    const dshHome = profileHome || (process.env.DSH_HOME ?? '').trim() || (process.env.BSIM_HOME ?? '').trim()
    const allowedRoots = [cwd, run, packRoot(), dshHome !== '' ? path.resolve(dshHome) : null]
      .filter((item): item is string => typeof item === 'string' && item !== '')
    const smells = detectRuntimeToolSmells(exec, result, {
      runDir: run,
      agentPreset,
      homeRoot: os.homedir(),
      allowedRoots,
    })
    for (const item of smells) {
      emitHostTrace(ctx, 'bizsim:runtime', item.level, {
        kind: 'runtime.smell',
        smell: item.smell,
        tool: execRec && typeof execRec.name === 'string' ? execRec.name : null,
        sessionId,
        preset: agentPreset,
        run,
        ...(item.errorCode ? { errorCode: item.errorCode } : {}),
        detail: item.detail,
      })
    }
  })
  return typeof unsub === 'function' ? (unsub as () => void) : () => {}
}
