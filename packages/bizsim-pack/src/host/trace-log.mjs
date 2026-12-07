import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { packRoot } from '../lib/paths.mjs';

export const HOST_LOG_FILE = 'bizsim-host.jsonl';
export const HOST_LOG_BACKUP_FILE = 'bizsim-host.1.jsonl';
export const DEFAULT_MAX_LOG_BYTES = 1024 * 1024;

const MAX_STRING_CHARS = 400;
const MAX_REDACT_DEPTH = 5;
const SENSITIVE_KEY = /token|secret|password|passwd|api[-_]?key|authorization|cookie|credential/i;
const INLINE_REDACTIONS = [
  [/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]'],
  [/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]'],
  [/([?&](?:token|api_key|apikey|access_token|secret)=)[^&\s"'<>]+/gi, '$1[REDACTED]'],
  [/(\b(?:DEEPSEEK_API_KEY|API_KEY|ACCESS_TOKEN|AUTH_TOKEN)\s*=\s*["']?)[^\s"'`]+/gi, '$1[REDACTED]'],
];

export const WRITE_TOOLS = new Set([
  'write', 'edit', 'fs_write', 'fs_edit', 'write_file', 'edit_file', 'apply_patch', 'multi_edit', 'replace_file_content',
]);
export const PROTECTED_ARTIFACT_RE = /(?:^|[/\\])(?:pev[/\\][^/\\]+[/\\][^/\\]+[/\\]VALIDATE\.md|panel[/\\]verdicts[/\\][^/\\]+\.json)$/i;
const PROTECTED_PATH_IN_CMD_RE = /(?:pev\/[^/\s"'`]+\/[^/\s"'`]+\/VALIDATE\.md|panel\/verdicts\/[^/\s"'`]+\.json)/i;
const SHELL_REDIRECT_PROTECTED_RE = /(?:^|[^0-9&])>>?\s*(?!\/dev\/null\b)(?!&)["']?[^\s;&|]*?(?:pev\/[^/\s"'`]+\/[^/\s"'`]+\/VALIDATE\.md|panel\/verdicts\/[^/\s"'`]+\.json)/i;
const SHELL_MUTATE_PROTECTED_RE = /(?:\btee\s+(?:-a\s+)?["']?[^\s;&|]*?(?:pev\/[^/\s"'`]+\/[^/\s"'`]+\/VALIDATE\.md|panel\/verdicts\/[^/\s"'`]+\.json)|\b(?:cp|mv|rm|truncate|install)\b[^\n;&|]*(?:pev\/[^/\s"'`]+\/[^/\s"'`]+\/VALIDATE\.md|panel\/verdicts\/[^/\s"'`]+\.json)|\bsed\s+(?:-[a-zA-Z]*i|--in-place)\b|\b(?:perl|ruby)\s+-[a-zA-Z]*i\b)/i;
const SCRIPT_WRITE_PRIMITIVE_RE = /(?:\b(?:writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync)\s*\(|\bopen\s*\([^)]*,\s*(?:mode\s*=\s*)?['"][wax+]|(?:\.|->)\s*write(?:_text|_bytes|lines)?\s*\(|\bjson\.dump\s*\(|\b(?:shutil\.(?:copy|copy2|copyfile|move)|os\.(?:remove|unlink|replace|rename))\s*\()/is;
export const SOURCE_FISHING_RE = /(?:^|[/\\\s"'`])(?:node_modules|vendor[/\\]dsh)[/\\]/i;
/**
 * The pack's own shipped files (templates, skills, scaffold, CLI) are product
 * data a Lead legitimately reads on the skills' instruction (BUG-326): only
 * its implementation source under `src/` stays a fishing target alongside
 * `vendor/dsh` and every other `node_modules` tree.
 */
const PACK_ASSET_PREFIX_RE = /node_modules[/\\](?!dsh-bizsim-pack[/\\]src[/\\])dsh-bizsim-pack/g;

/** True when a path or command fishes in the vendor or dependency source trees. */
export function isSourceTreeFishing(text) {
  if (typeof text !== 'string' || text === '') return false;
  return SOURCE_FISHING_RE.test(text.replace(PACK_ASSET_PREFIX_RE, '<bizsim-pack>'));
}

const HOME_SEARCH_RE = /\b(?:find|grep|rg|fd|fdfind|ag)\b/;
const ABS_PATH_TOKEN_RE = /(?<![\w.~-])(\/[^\s"'`;&|)<>]+)/g;

/**
 * True when a shell command runs a search primitive with a root inside the
 * host home tree but outside every allowed root (workspace, run, attachment
 * home, pack). `cd <home> && find .` counts through the cd path itself, and
 * `~` / `$HOME` expand against homeRoot (BUG-326).
 * @param {string} command
 * @param {{ homeRoot?: string | null, allowedRoots?: string[] }} [options]
 */
export function isHomeFishingBash(command, { homeRoot, allowedRoots = [] } = {}) {
  if (typeof command !== 'string' || command === '') return false;
  if (typeof homeRoot !== 'string' || homeRoot === '') return false;
  if (!HOME_SEARCH_RE.test(command)) return false;
  const home = homeRoot.replace(/[/\\]+$/, '');
  const normalized = command
    .replaceAll('${HOME}', home)
    .replaceAll('$HOME', home)
    .replaceAll('~', home);
  const allowed = allowedRoots
    .filter((item) => typeof item === 'string' && item !== '')
    .map((item) => item.replace(/[/\\]+$/, ''));
  for (const match of normalized.matchAll(ABS_PATH_TOKEN_RE)) {
    const candidate = match[1];
    if (!candidate.startsWith(home)) continue;
    if (allowed.some((root) => candidate === root || candidate.startsWith(`${root}/`) || candidate.startsWith(`${root}\\`))) continue;
    return true;
  }
  return false;
}
export const BSIM_CLI_INVOCATION_RE = /(?:^|&&|;)\s*node\s+["']?[^"'\s]*dsh-bizsim-pack\/scripts\/bsim\/cli\.mjs["']?\s/;
const SLEEP_POLL_RE = /\bsleep\s+\d+(?:\.\d+)?\b/;
export const SHELL_TOOLS = new Set(['bash', 'pwsh']);
const SHELL_EXIT_CODE_RE = /\n\[exit code: (\d+)\]$/;
const SHELL_SIGNAL_RE = /\n\[killed by signal: ([^\]]+)\]$/;
const SHELL_TIMEOUT_RE = /\n\[timed out after (\d+ms)\]/;
const SHELL_SANDBOX_DENIED_RE = /\n\[sandbox: file access denied[^\]]*\]/;

/** True only when a shell command mentions a protected artifact AND performs a write/mutation (not read-only inspection). */
export function isProtectedBashWrite(command) {
  if (typeof command !== 'string' || !PROTECTED_PATH_IN_CMD_RE.test(command)) return false;
  return SHELL_REDIRECT_PROTECTED_RE.test(command)
    || SHELL_MUTATE_PROTECTED_RE.test(command)
    || SCRIPT_WRITE_PRIMITIVE_RE.test(command);
}

/** Redact sensitive inline patterns and cap string length. */
function redactString(raw) {
  let out = raw;
  for (const [pattern, replacement] of INLINE_REDACTIONS) {
    out = out.replace(pattern, replacement);
  }
  if (out.length > MAX_STRING_CHARS) {
    return `${out.slice(0, MAX_STRING_CHARS)}...(truncated)`;
  }
  return out;
}

/** Recursively redact sensitive keys/strings with depth and cycle guards. */
export function redactLogValue(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) };
  }
  if (typeof value !== 'object') return String(value);
  if (depth >= MAX_REDACT_DEPTH) return '[truncated]';
  if (seen.has(value)) return '[circular]';
  seen.add(value);
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactLogValue(item, depth + 1, seen));
  }
  /** @type {Record<string, unknown>} */
  const out = {};
  const entries = Object.entries(value).slice(0, 40);
  for (const [key, item] of entries) {
    out[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : redactLogValue(item, depth + 1, seen);
  }
  return out;
}

function publishInspectorMirror(ctx, topic, level, safe) {
  try {
    const inspector = typeof ctx?.get === 'function' ? ctx.get('inspector') : null;
    if (typeof inspector?.publish !== 'function') return;
    const body = safe && typeof safe === 'object' && !Array.isArray(safe) ? safe : { payload: safe ?? null };
    inspector.publish(topic, JSON.parse(JSON.stringify({ level, ...body })));
  } catch {
    /* optional inspector mirroring is best-effort and must never break host boot or turns */
  }
}

/** Emit one structured record through Cordis `ctx.logger` (fail-soft) and optional inspector. */
export function emitHostTrace(ctx, topic, level, payload) {
  const safe = redactLogValue(payload);
  try {
    let logged = false;
    if (typeof ctx?.logger === 'function') {
      const scoped = ctx.logger(topic);
      if (typeof scoped?.[level] === 'function') {
        scoped[level](safe);
        logged = true;
      }
    }
    if (!logged && typeof ctx?.logger?.[level] === 'function') {
      ctx.logger[level](`${topic} ${JSON.stringify(safe)}`);
    }
  } catch {
    /* logging is best-effort and must never break host boot or turns */
  }
  publishInspectorMirror(ctx, topic, level, safe);
}

/** Resolve the isolated log directory without ever falling back to `~/.dsh`. */
function resolveHostLogDir(ctx, options = {}) {
  if (options.enabled === false) return null;
  if (typeof options.logDir === 'string' && options.logDir.trim() !== '') {
    return path.resolve(options.logDir);
  }
  if (typeof options.home === 'string' && options.home.trim() !== '') {
    return path.join(path.resolve(options.home), 'logs');
  }
  let homePathFn = null;
  try {
    homePathFn = typeof ctx?.get === 'function' ? ctx.get('dshHomePath') : null;
  } catch {
    homePathFn = null;
  }
  if (typeof homePathFn === 'function') {
    try {
      const resolved = homePathFn('logs');
      if (typeof resolved === 'string' && resolved.trim() !== '') return path.resolve(resolved);
    } catch {
      /* fall through to env lookup */
    }
  }
  let profileHome = '';
  try {
    const profileCtx = typeof ctx?.get === 'function' ? ctx.get('profileContext') : null;
    if (typeof profileCtx?.home === 'string') profileHome = profileCtx.home.trim();
  } catch {
    profileHome = '';
  }
  const env = options.env ?? process.env;
  const rawHome = profileHome || String(env.DSH_HOME ?? '').trim() || String(env.BSIM_HOME ?? '').trim();
  return rawHome ? path.join(path.resolve(rawHome), 'logs') : null;
}

function fileSizeOrZero(filePath) {
  try {
    // bizsim-lint-allow no-raw-case-fs: inspects external $DSH_HOME/logs/bizsim-host.jsonl rotation size
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

function appendRotatingJsonl(logDir, line, maxBytes) {
  const filePath = path.join(logDir, HOST_LOG_FILE);
  const backupPath = path.join(logDir, HOST_LOG_BACKUP_FILE);
  try {
    // bizsim-lint-allow no-raw-case-fs: creates external $DSH_HOME/logs directory for host JSONL exporter
    fs.mkdirSync(logDir, { recursive: true, mode: 0o700 });
    const incomingBytes = Buffer.byteLength(line, 'utf8');
    const currentSize = fileSizeOrZero(filePath);
    if (currentSize > 0 && currentSize + incomingBytes > maxBytes) {
      try {
        // bizsim-lint-allow no-raw-case-fs: rotates external $DSH_HOME/logs/bizsim-host.jsonl to single backup
        fs.renameSync(filePath, backupPath);
      } catch {
        // bizsim-lint-allow no-raw-case-fs: cross-device or Windows rotation fallback overwrites backup then truncates
        fs.copyFileSync(filePath, backupPath);
        fs.truncateSync(filePath, 0);
      }
    }
    // bizsim-lint-allow no-raw-case-fs: appends redacted JSONL line into external $DSH_HOME/logs/bizsim-host.jsonl
    fs.appendFileSync(filePath, line, { encoding: 'utf8', mode: 0o600 });
  } catch {
    /* fail-soft: unwritable log paths must never interrupt host boot or tool execution */
  }
}

function formatExporterRecord(message) {
  const name = typeof message?.name === 'string' ? message.name : 'default';
  const level = typeof message?.type === 'string' ? message.type : 'info';
  const rawTs = typeof message?.ts === 'number' && Number.isFinite(message.ts) ? message.ts : Date.now();
  const ts = new Date(rawTs).toISOString();
  const args = Array.isArray(message?.args) ? message.args : [];
  if (args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && !(args[0] instanceof Error)) {
    return { ts, level, name, data: redactLogValue(args[0]) };
  }
  const text = args
    .map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(redactLogValue(arg))))
    .join(' ');
  return { ts, level, name, message: redactString(text) };
}

/** Register a thin disposable Cordis `ctx.logger.exporter()` persisting `bizsim:*` and host `warn`/`error`. */
export function installHostLogExporter(ctx, options = {}) {
  const logDir = resolveHostLogDir(ctx, options);
  if (!logDir || typeof ctx?.logger?.exporter !== 'function') return () => {};
  const maxBytes = Number.isInteger(options.maxBytes) && options.maxBytes > 0
    ? options.maxBytes
    : DEFAULT_MAX_LOG_BYTES;
  const exporter = {
    colors: false,
    levels: { default: 3 },
    export(message) {
      try {
        const name = typeof message?.name === 'string' ? message.name : '';
        const type = typeof message?.type === 'string' ? message.type : '';
        const keep = name.startsWith('bizsim:') || type === 'warn' || type === 'error';
        if (!keep) return;
        const row = formatExporterRecord(message);
        appendRotatingJsonl(logDir, `${JSON.stringify(row)}\n`, maxBytes);
      } catch {
        /* fail-soft: malformed log payloads or throwing getters must never break Cordis logger dispatch */
      }
    },
  };
  try {
    const dispose = ctx.logger.exporter(exporter);
    return typeof dispose === 'function' ? dispose : () => {};
  } catch {
    return () => {};
  }
}

export function argPathOf(args) {
  if (!args || typeof args !== 'object') return '';
  for (const key of ['file_path', 'path', 'file', 'filePath', 'target', 'target_file', 'TargetFile', 'Path']) {
    if (typeof args[key] === 'string' && args[key].trim() !== '') return args[key].trim();
  }
  return '';
}

export function argCommandOf(args) {
  if (!args || typeof args !== 'object') return '';
  if (typeof args.command === 'string') return args.command;
  if (typeof args.CommandLine === 'string') return args.CommandLine;
  return '';
}

function resultTextOf(result) {
  if (!Array.isArray(result?.content)) return '';
  return result.content
    .filter((block) => typeof block?.text === 'string')
    .map((block) => block.text)
    .join('\n');
}

function errorMessageOf(result) {
  if (typeof result?.error?.message === 'string' && result.error.message.trim() !== '') {
    return result.error.message.trim();
  }
  const text = resultTextOf(result).trim();
  return text || 'tool returned isError=true';
}

/** Detect DSH shell-seam failure markers (`[exit code: N]`, signal, timeout, sandbox denial) on non-isError shell results. */
export function detectShellExitFailure(result) {
  const text = resultTextOf(result);
  if (!text) return null;
  const sandbox = text.match(SHELL_SANDBOX_DENIED_RE);
  if (sandbox) return { level: 'warn', exitCode: null, reason: sandbox[0].trim() };
  const timeout = text.match(SHELL_TIMEOUT_RE);
  const signal = text.match(SHELL_SIGNAL_RE);
  if (timeout || signal) {
    return {
      level: 'warn',
      exitCode: null,
      reason: [timeout ? `timed out after ${timeout[1]}` : null, signal ? `killed by signal ${signal[1]}` : null].filter(Boolean).join('; '),
    };
  }
  const exit = text.match(SHELL_EXIT_CODE_RE);
  if (!exit) return null;
  const code = Number(exit[1]);
  if (!Number.isFinite(code) || code === 0) return null;
  return { level: code >= 126 ? 'warn' : 'info', exitCode: code, reason: `exit code ${code}` };
}

function touchesTmp(targetPath, command) {
  const tmpPrefix = os.tmpdir().replace(/[/\\]+$/, '');
  const haystacks = [targetPath, command].filter(Boolean);
  for (const text of haystacks) {
    if (/(?:^|[\s"'`=<>])\/tmp(?:[/\\]|$)/.test(text)) return true;
    if (tmpPrefix && tmpPrefix !== '/tmp' && text.includes(tmpPrefix)) return true;
  }
  return false;
}

function errorCodeOf(result) {
  const code = result?.error?.info?.code ?? result?.error?.code;
  return typeof code === 'string' && code.trim() !== '' ? code.trim() : null;
}

/**
 * Pure detector of runtime BizSim smells from one finalized `tools/result` observation.
 * @param {any} exec
 * @param {any} result
 * @param {{ runDir?: string | null, agentPreset?: string | null, homeRoot?: string | null, allowedRoots?: string[] }} [options]
 */
export function detectRuntimeToolSmells(exec, result, { runDir = null, agentPreset = null, homeRoot = null, allowedRoots = [] } = {}) {
  const tool = typeof exec?.name === 'string' ? exec.name : '';
  const args = exec?.arguments;
  const targetPath = argPathOf(args);
  const command = argCommandOf(args);
  /** @type {Array<{ smell: string, level: string, detail: any, runDir?: string | null, errorCode?: string }>} */
  const smells = [];
  const isLeadOrUnknown = !agentPreset || agentPreset === 'lead';

  if (isLeadOrUnknown && ((WRITE_TOOLS.has(tool) && PROTECTED_ARTIFACT_RE.test(targetPath))
    || (SHELL_TOOLS.has(tool) && isProtectedBashWrite(command)))) {
    smells.push({ smell: 'protected-artifact-write', level: 'warn', detail: targetPath || command });
  }
  if (SHELL_TOOLS.has(tool) && SLEEP_POLL_RE.test(command)) {
    smells.push({ smell: 'bash-sleep-polling', level: 'warn', detail: command });
  }
  const isBsimCli = SHELL_TOOLS.has(tool) && BSIM_CLI_INVOCATION_RE.test(command);
  if (!isBsimCli && (isSourceTreeFishing(targetPath) || isSourceTreeFishing(command))) {
    smells.push({ smell: 'source-tree-fishing', level: 'warn', detail: targetPath || command });
  }
  if (SHELL_TOOLS.has(tool) && isHomeFishingBash(command, { homeRoot, allowedRoots })) {
    smells.push({ smell: 'host-home-fishing', level: 'warn', detail: command });
  }
  if (touchesTmp(targetPath, command) && (WRITE_TOOLS.has(tool) || SHELL_TOOLS.has(tool))) {
    smells.push({ smell: 'tmp-out-of-workspace', level: 'warn', detail: targetPath || command });
  }
  if (result?.isError === true) {
    const errorCode = errorCodeOf(result);
    smells.push({
      smell: 'tool-error',
      level: 'warn',
      detail: errorMessageOf(result),
      runDir,
      ...(errorCode ? { errorCode } : {}),
    });
  } else if (SHELL_TOOLS.has(tool)) {
    const shellFailure = detectShellExitFailure(result);
    if (shellFailure) {
      smells.push({
        smell: 'shell-non-zero-exit',
        level: shellFailure.level,
        detail: `${shellFailure.reason}: ${command || '(unknown command)'}`,
        runDir,
      });
    }
  }
  return smells;
}

/** Observe finalized tool outcomes via DSH's weakest non-waterfall `tools/result` hook. */
export function installRuntimeToolObserver(ctx, resolveRun) {
  if (typeof ctx?.on !== 'function') return () => {};
  return ctx.on('tools/result', (exec, result) => {
    const agent = exec?.agent;
    const session = agent?.session;
    const sessionId = typeof session?.header?.id === 'string' ? session.header.id : null;
    const agentPreset = typeof session?.header?.agentPreset === 'string' ? session.header.agentPreset : null;
    const run = typeof resolveRun === 'function' ? resolveRun(agent) : null;
    const cwd = typeof session?.header?.cwd === 'string' ? session.header.cwd : null;
    let profileHome = '';
    try {
      const profileCtx = typeof ctx?.get === 'function' ? ctx.get('profileContext') : null;
      if (typeof profileCtx?.home === 'string') profileHome = profileCtx.home.trim();
    } catch {
      profileHome = '';
    }
    const dshHome = profileHome || String(process.env.DSH_HOME ?? '').trim() || String(process.env.BSIM_HOME ?? '').trim();
    const smells = detectRuntimeToolSmells(exec, result, {
      runDir: run,
      agentPreset,
      homeRoot: os.homedir(),
      allowedRoots: [cwd, run, packRoot(), dshHome !== '' ? path.resolve(dshHome) : null].filter(Boolean),
    });
    for (const item of smells) {
      emitHostTrace(ctx, 'bizsim:runtime', item.level, {
        kind: 'runtime.smell',
        smell: item.smell,
        tool: typeof exec?.name === 'string' ? exec.name : null,
        sessionId,
        preset: agentPreset,
        run,
        ...(item.errorCode ? { errorCode: item.errorCode } : {}),
        detail: item.detail,
      });
    }
  });
}
