import path from 'node:path'
import { SHELL_TOOLS, WRITE_TOOLS, argCommandOf, argPathsOf } from '../host/trace-log.ts'
import { adoptionGuardsRejection } from '../lib/brief-core.ts'
import { decisionRejection } from '../lib/decisions.ts'
import { pendingBlockRequest } from '../lib/ledger.ts'
import { readEvidencePosture } from '../lib/posture.ts'
import { researchApprovalOf } from '../lib/research.ts'
import {
  RECURSIVE_COPY_FLAG,
  ansiCQuoteEnd,
  hasOpaqueShellMetasyntax,
  plainOperands,
  pythonModuleWriteInfo,
  redirectTargets,
  sedUsesScriptFile,
  sedWriteTargets,
  shellCodeOnly,
  shellHeredocParts,
  shellHeredocSubstitutions,
  shellPipelines,
  shellScriptFilesOfStatement,
  shellStageOutputText,
  shellStatements,
  shellWriteTargets,
  targetDirectoriesOf,
  unwrapStatementHead,
} from '../lib/shell.ts'
import { RUN_CLI_SCRIPT, expectedRunCliMjs } from '../lib/init.ts'
import { assertContainedPath, canonicalPath, packRoot } from '../lib/paths.ts'
import { caseFiles, readJsonObject } from '../lib/read.ts'
import { expandHome } from '../lib/setup-record.ts'
import { asText, errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'
import { BIZSIM_ERROR_CODES } from '../shared/contracts.ts'

const WEB_TOOLS = new Set(['web_fetch', 'web_search'])
const FROZEN_PHASES = ['reviewed', 'candidates', 'validated', 'closed']

export interface PolicyDenyDecision {
  readonly kind: 'deny'
  readonly reason: string
  readonly info: {
    readonly name: 'BizSimPolicyError'
    readonly code: string
  }
}

function denyPolicy(code: string, reason: string): PolicyDenyDecision {
  return {
    kind: 'deny',
    reason,
    info: {
      name: 'BizSimPolicyError',
      code,
    },
  }
}

/**
 * The v2+ public-research guard.
 *
 * A run with a restricted/secret source denies all web. Otherwise:
 * - `web_search` is denied (v1 is fetch-only);
 * - `web_fetch` is denied after H1 (`reviewed` onward);
 * - `web_fetch` requires an approved `research/plan.json` and an exact URL.
 * A missing/malformed plan fails closed on a v2+ run. A legacy run or a session
 * without a run delegates. The event wiring stays thin in `src/index.ts`.
 */
const SHELL_BARE_CLI = /^bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/
const NODE_CLI_ALLOW =
  /^node[ \t]+((?![-])[A-Za-z0-9_.~/@:-]*\/scripts\/bsim\/cli\.mjs)(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/
const SHELL_CHAIN = /[\u0000-\u0008\u000a-\u001f\u007f;|&`<>$]/

function isCanonicalCaseWrapper(runDir: string, relPath: string, expectedText: string): boolean {
  try {
    assertContainedPath(runDir, relPath, { rejectSymlinks: true })
    const files = caseFiles(runDir)
    if (!files.exists(relPath)) return false
    return files.read(relPath) === expectedText
  } catch (error) {
    const isGrammar = error instanceof Error && error.name === 'GrammarError'
    if (isGrammar || ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(errorCodeOf(error) ?? '')) {
      return false
    }
    throw error
  }
}

function isAllowedShellCli(runDir: string, command: string): boolean {
  if (/^(?:\.\/)?bin\/bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/.test(command)) {
    return isCanonicalCaseWrapper(runDir, 'bin/bsim', RUN_CLI_SCRIPT)
      && isCanonicalCaseWrapper(runDir, 'bin/bsim.mjs', expectedRunCliMjs())
  }
  if (/^node[ \t]+(?:\.\/)?bin\/bsim\.mjs(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/.test(command)) {
    return isCanonicalCaseWrapper(runDir, 'bin/bsim.mjs', expectedRunCliMjs())
  }
  if (SHELL_BARE_CLI.test(command)) return true
  const match = NODE_CLI_ALLOW.exec(command)
  if (!match?.[1]) return false
  const resolvedScript = canonicalPath(path.resolve(runDir, expandHome(match[1])))
  const realPackCli = canonicalPath(path.join(packRoot(), 'scripts/bsim/cli.mjs'))
  return resolvedScript === realPackCli
}

/** The restricted/secret source a readable ledger declares, or null. */
function restrictedSourceOf(runDir: unknown): Record<string, unknown> | null {
  if (typeof runDir !== 'string' || runDir.trim() === '') return null
  const res = readJsonObject(runDir, 'basis/sources.json')
  if (res.status === 'absent') return null
  if (!res.ok) return { source_id: 'basis/sources.json', sensitivity: res.status }
  if (!Array.isArray(res.value.sources)) {
    return { source_id: 'basis/sources.json', sensitivity: 'invalid-sources' }
  }
  const sources: unknown[] = res.value.sources
  const hit = sources.find(src => isRecord(src) && (src.sensitivity === 'restricted' || src.sensitivity === 'secret'))
  return isRecord(hit) ? hit : null
}

/**
 * The shell half of the restricted-run fence: only the case CLI may run. A
 * missing ledger means no restricted source is declared, so an intake run can
 * still call `bsim`.
 */
export function shellEgressDecision(
  scope: unknown,
  toolName: string,
  args: unknown = {},
  options: { readonly cwd?: string | null | undefined } = {},
): PolicyDenyDecision | null {
  if (!SHELL_TOOLS.has(toolName)) return null
  const { run, cases, unreadable } = scopeOf(scope)
  const runDir = run
  if (unreadable) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
      'shell access denied: this workspace holds cases but its run set is unreadable, so no restricted-case check can be proven',
    )
  }
  if (runDir === null) {
    // No case resolves for this session: a workspace that holds a restricted
    // case still cannot prove the caller is outside it, so the fence fails
    // closed here instead of delegating (BUG-734).
    const workspaceSource = restrictedCaseOf(cases)
    if (workspaceSource === null) return null
    const label = `${asText(workspaceSource.source_id, 'a source')} is ${asText(workspaceSource.sensitivity)}`
    return denyPolicy(
      BIZSIM_ERROR_CODES.SHELL_UNBOUND_RESTRICTED,
      `shell access denied: a case in this workspace declares ${label}; bind the session to a case first`,
    )
  }
  const blocked = restrictedCaseOf(cases)
  if (!blocked) return null
  const label = `${asText(blocked.source_id, 'a source')} is ${asText(blocked.sensitivity)}`
  const hasCwd = typeof options.cwd === 'string' && options.cwd.trim() !== ''
  const baseCwd = hasCwd && typeof options.cwd === 'string' ? options.cwd : runDir
  const argRec = isRecord(args) ? args : null
  if (argRec?.workdir !== undefined && argRec.workdir !== null && argRec.workdir !== '') {
    const resolvedWorkdir = typeof argRec.workdir === 'string'
      ? canonicalPath(path.resolve(baseCwd, expandHome(argRec.workdir)))
      : null
    if (!resolvedWorkdir || resolvedWorkdir !== canonicalPath(runDir)) {
      return denyPolicy(BIZSIM_ERROR_CODES.SHELL_WORKDIR_ESCAPE, `shell access denied: ${label}; shell workdir escapes run directory`)
    }
  } else if (hasCwd && typeof options.cwd === 'string' && canonicalPath(options.cwd) !== canonicalPath(runDir)) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.SHELL_CWD_OUTSIDE_RUN,
      `shell access denied: ${label}; session working directory is outside run directory`,
    )
  }
  const command = typeof argRec?.command === 'string' ? argRec.command.trim() : ''
  if (SHELL_CHAIN.test(command)) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.SHELL_CHAIN_DENIED,
      `shell access denied: ${label}; shell chaining or substitution is not allowed`,
    )
  }
  if (command !== '' && isAllowedShellCli(runDir, command)) return null
  return denyPolicy(BIZSIM_ERROR_CODES.SHELL_NON_CLI_DENIED, `shell access denied: ${label}; only the case CLI (./bin/bsim) may run`)
}

/**
 * The unbounded-ask guard (BUG-325): a blocking `-1` ask parks the turn
 * forever — the composer answer splices to next-step and no step boundary
 * ever arrives. The preset's timed mode returns `pending` at the 600s
 * deadline, so an indefinite override is denied with the remedy; the model
 * re-calls without `timeout` and the row-level budget applies. Run-
 * independent: the incident's asks ran at H0, before any case existed.
 */
export function askTimeoutDecision(toolName: string, args: unknown = {}): PolicyDenyDecision | null {
  if (toolName !== 'ask_user_question') return null
  const timeout = isRecord(args) ? args.timeout : undefined
  if (timeout !== -1 && timeout !== '-1') return null
  return denyPolicy(
    BIZSIM_ERROR_CODES.ASK_UNBOUNDED_DENY,
    'ask_user_question timeout -1 is refused: an unbounded ask parks the turn and strands the queued answer; '
      + 'call it without timeout so the preset\'s 600s timed budget returns pending',
  )
}

/**
 * The human-owned and pack-owned files one case protects (R-023, R-029).
 *
 * One list drives both halves of the fence: the write half compares a resolved
 * target path, the shell half asks whether a statement mutates `shellTarget`.
 * A new protected file therefore cannot ship guarding only one half.
 */
interface ProtectedFile {
  readonly rel: string
  readonly code: string
  readonly reason: string
  /** Regex source the shell half looks for; the wrapper family differs from its exact paths. */
  readonly shellTarget: string
  /** Stable code the shell half reports, when it differs from the write half's. */
  readonly shellCode?: string
}

const PROTECTED_WRITE_FILES: readonly ProtectedFile[] = [
  {
    rel: 'human/ANSWERS.json',
    code: BIZSIM_ERROR_CODES.HITL_WRITE_DENIED,
    shellTarget: 'human\\/answers\\.json',
    shellCode: BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
    reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be written by agents',
  },
  {
    rel: 'human/FEEDBACK.md',
    code: BIZSIM_ERROR_CODES.FEEDBACK_WRITE_DENIED,
    shellTarget: 'human\\/feedback\\.md',
    reason: 'HITL write denied: human/FEEDBACK.md is governed and cannot be written by agents; use bsim block or bsim feedback',
  },
  {
    rel: 'research/plan.json',
    code: BIZSIM_ERROR_CODES.RESEARCH_PLAN_WRITE_DENIED,
    shellTarget: 'research\\/plan\\.json',
    reason: 'HITL write denied: research/plan.json is human-owned and cannot be written by agents; '
      + 'record the batch with bsim research plan|approve',
  },
  {
    rel: 'decisions/DECISIONS.md',
    code: BIZSIM_ERROR_CODES.DECISIONS_WRITE_DENIED,
    shellTarget: 'decisions\\/decisions\\.md',
    reason: 'HITL write denied: decisions/DECISIONS.md is human-owned and cannot be written by agents; '
      + 'record decisions with bsim decide',
  },
  {
    rel: 'logs/asks.jsonl',
    code: BIZSIM_ERROR_CODES.ASK_RECEIPT_WRITE_DENIED,
    shellTarget: 'logs\\/asks\\.jsonl',
    reason: 'HITL write denied: logs/asks.jsonl is written by the host passive ask observer only',
  },
  {
    rel: 'logs/asks.invalidated.json',
    code: BIZSIM_ERROR_CODES.ASK_RECEIPT_WRITE_DENIED,
    shellTarget: 'logs\\/asks\\.invalidated\\.json',
    reason: 'HITL write denied: logs/asks.invalidated.json is written by bsim rerun only',
  },
  {
    rel: 'state.json',
    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
    shellTarget: '(?:^|[\\s=<>|;&(])state\\.json(?:$|[\\s=<>|;&)])',
    reason: 'state write denied: state.json is the run\'s single state authority and is written by bsim only',
  },
  {
    rel: 'CURRENT.md',
    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
    shellTarget: '(?:^|[\\s=<>|;&(])current\\.md(?:$|[\\s=<>|;&)])',
    reason: 'state write denied: CURRENT.md is derived from state.json by bsim and cannot be written directly',
  },
  {
    rel: 'RUN_RECORD.md',
    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
    shellTarget: '(?:^|[\\s=<>|;&(])run_record\\.md(?:$|[\\s=<>|;&)])',
    reason: 'state write denied: RUN_RECORD.md is the run\'s write-once identity record and is written by bsim only',
  },
  {
    rel: 'logs/checks.md',
    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
    shellTarget: 'checks\\.md',
    reason: 'state write denied: logs/checks.md is the product\'s own gate audit and cannot be appended by agents',
  },
  {
    rel: 'logs/present.jsonl',
    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
    shellTarget: 'present\\.jsonl',
    reason: 'state write denied: logs/present.jsonl is the host\'s present receipt and cannot be minted by an agent',
  },
  {
    rel: 'bin/bsim',
    code: BIZSIM_ERROR_CODES.CLI_WRAPPER_WRITE_DENIED,
    shellTarget: '\\bbin\\/bsim(?:\\.mjs|\\.cmd)?\\b',
    shellCode: BIZSIM_ERROR_CODES.CLI_WRAPPER_SHELL_WRITE_DENIED,
    reason: 'CLI wrapper write denied: bin/bsim is pack-owned and cannot be written by agents',
  },
  {
    rel: 'bin/bsim.mjs',
    code: BIZSIM_ERROR_CODES.CLI_WRAPPER_WRITE_DENIED,
    shellTarget: '\\bbin\\/bsim\\.mjs\\b',
    shellCode: BIZSIM_ERROR_CODES.CLI_WRAPPER_SHELL_WRITE_DENIED,
    reason: 'CLI wrapper write denied: bin/bsim.mjs is pack-owned and cannot be written by agents',
  },
  {
    rel: 'bin/bsim.cmd',
    code: BIZSIM_ERROR_CODES.CLI_WRAPPER_WRITE_DENIED,
    shellTarget: '\\bbin\\/bsim\\.cmd\\b',
    shellCode: BIZSIM_ERROR_CODES.CLI_WRAPPER_SHELL_WRITE_DENIED,
    reason: 'CLI wrapper write denied: bin/bsim.cmd is pack-owned and cannot be written by agents',
  },
]

/** A command that does not mutate its arguments. A statement naming a protected
 * path is allowed only when its head is one of these and it carries no redirect. */
const READ_ONLY_COMMANDS = new Set([
  'cat', 'head', 'tail', 'less', 'more', 'grep', 'egrep', 'fgrep', 'rg', 'wc', 'ls', 'stat', 'file',
  'diff', 'cmp', 'strings', 'od', 'xxd', 'jq', 'sha256sum', 'shasum', 'md5', 'md5sum', 'du', 'tree',
  'test', '[', '[[', 'find', 'dirname', 'basename', 'realpath', 'readlink', 'cd', 'pushd', 'popd',
  'awk', 'gawk', 'mawk', 'nawk', 'sort', 'cut', 'uniq', 'comm', 'column', 'tac', 'nl', 'fold', 'tr',
  'base64', 'rev', 'paste', 'join', 'fmt', 'pr', 'expand', 'unexpand', 'cksum', 'b2sum', 'sha1sum',
  'sha512sum', 'which', 'type', 'pwd', 'date', 'id', 'uname', 'true', 'false',
])
const AWK_HEADS = new Set(['awk', 'gawk', 'mawk', 'nawk'])
/** Read-only git subcommands; a `git checkout`/`restore`/`rm` is not one of them. */
const READ_ONLY_GIT = new Set(['diff', 'log', 'status', 'show', 'grep', 'ls-files', 'cat-file', 'blame', 'rev-parse'])
/** `git` options that take the next word as their value, so it is not the subcommand. */
const GIT_GLOBAL_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env', '--exec-path', '--upload-pack'])

/**
 * The git subcommand, skipping the global options that precede it.
 *
 * `git -C . diff <path>` runs `diff`, but taking the first non-flag word made
 * `-C`'s directory look like the subcommand, so a read became `unknown` and was
 * denied (BUG-772).
 */
function gitSubcommand(args: readonly string[]): string {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (GIT_GLOBAL_VALUE.has(arg)) { index += 1; continue }
    if (/^--[^=]+=/.test(arg)) continue
    if (arg.startsWith('-')) continue
    return arg
  }
  return ''
}
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])

/**
 * The shell half of the fence reads statements, not substrings: a statement that
 * names a protected path and is not a recognised read-only command is refused,
 * so a writer this file never enumerated (an archive, `xargs`, a `-delete`, a
 * shell wrapper) cannot slip through (BUG-732/733/734). False positives are the
 * accepted cost: a Lead has no reason to name `human/ANSWERS.json`,
 * `research/plan.json`, `decisions/DECISIONS.md`, or `bin/bsim*` from a shell
 * except to read it or to run it.
 */
const PROTECTED_BASENAMES: readonly string[] = [...new Set(
  PROTECTED_WRITE_FILES.map(entry => path.basename(entry.rel).toLowerCase()),
)].filter(name => name !== '')
const PROTECTED_DIRS: readonly string[] = [...new Set(
  PROTECTED_WRITE_FILES.map(entry => path.dirname(entry.rel).toLowerCase()).filter(dir => dir !== '.' && dir !== ''),
)]
const ROOT_PROTECTED_FILES: readonly ProtectedFile[] = PROTECTED_WRITE_FILES.filter(entry => !entry.rel.includes('/'))
/** The case CLI is the governed writer: running it is allowed even though its path is protected. */
const CASE_CLI_BASENAMES = new Set(['bsim', 'bsim.mjs', 'bsim.cmd'])

function scanParenSpan(command: string, openIndex: number): number {
  let depth = 1
  let quote = ''
  for (let i = openIndex; i < command.length; i += 1) {
    const ch = command[i] ?? ''
    if (quote !== '') {
      if (ch === '\\' && quote === '"') { i += 1; continue }
      if (ch === quote) quote = ''
      continue
    }
    if (ch === '$' && command[i + 1] === "'") {
      const end = ansiCQuoteEnd(command, i)
      if (end >= 0) { i = end; continue }
    }
    if (ch === "'" || ch === '"') { quote = ch; continue }
    if (ch === '\\') { i += 1; continue }
    if (ch === '(') depth += 1
    else if (ch === ')') {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

/** Extract executable `$(…)`, `<(…)`, `>(…)`, and `` `…` `` bodies and replace them with `$__SUB__`. */
function scanNestedSubstitutions(command: string): { readonly bodies: string[]; readonly sanitized: string } {
  const bodies: string[] = []
  let sanitized = ''
  let quote = ''
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i] ?? ''
    if (quote === "'") {
      sanitized += ch
      if (ch === "'") quote = ''
      continue
    }
    if (quote === '' && ch === '$' && command[i + 1] === "'") {
      const end = ansiCQuoteEnd(command, i)
      if (end >= 0) {
        sanitized += command.slice(i, end + 1)
        i = end
        continue
      }
    }
    if (ch === '\\' && i + 1 < command.length) {
      sanitized += ch + (command[i + 1] ?? '')
      i += 1
      continue
    }
    if (ch === '"' || (ch === "'" && quote === '')) {
      quote = quote === ch ? '' : (quote === '' ? ch : quote)
      sanitized += ch
      continue
    }
    if ((ch === '$' || ch === '<' || ch === '>') && command[i + 1] === '(') {
      const end = scanParenSpan(command, i + 2)
      if (end > i + 1) {
        const body = command.slice(i + 2, end).trim()
        if (body !== '') bodies.push(body)
        sanitized += '$__SUB__'
        i = end
        continue
      }
    }
    if (ch === '`') {
      let end = i + 1
      while (end < command.length) {
        if (command[end] === '\\') { end += 2; continue }
        if (command[end] === '`') break
        end += 1
      }
      if (end < command.length) {
        const body = command.slice(i + 1, end).trim()
        if (body !== '') bodies.push(body)
        sanitized += '$__SUB__'
        i = end
        continue
      }
    }
    sanitized += ch
  }
  return { bodies, sanitized }
}

/** Remove `$(…)` and `` `…` `` bodies from a statement and return them as separate commands. */
function nestedShellBodies(command: string): string[] {
  return scanNestedSubstitutions(command).bodies
}

/** A shell wrapper's script argument (`sh -c '<script>'`, `bash -ce '<script>'`, and its flag variants). */
function wrappedShellScript(words: readonly string[]): string | null {
  const { head, args } = unwrapStatementHead(words)
  if (!SHELLS.has(head)) return null
  for (let index = 0; index < args.length - 1; index += 1) {
    if (/^-(?=[a-z]*c)[a-z]+$/i.test(args[index] ?? '') || /^-command$/i.test(args[index] ?? '')) {
      return args[index + 1] === '--' ? (args[index + 2] ?? null) : (args[index + 1] ?? null)
    }
  }
  const hereString = args.indexOf('<<<')
  if (hereString >= 0) return args[hereString + 1] ?? null
  return null
}

/**
 * A script word whose value only exists at runtime (a command substitution
 * placeholder, a backtick, or a variable expansion anywhere in the script)
 * cannot be read statically, so the re-parsing channel fails closed instead of
 * trusting a read-only producer (`R-060`).
 */
function shellScriptIsDynamic(script: string): boolean {
  const trimmed = script.trim()
  if (trimmed === '') return false
  if (trimmed.includes('$__SUB__') || trimmed.includes('`')) return true
  return /\$(?:\{[^}]*\}|[A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$!-])/.test(trimmed)
}

/** `eval` (including behind `command`/`builtin`) joins its arguments into the script bash parses next. */
function evalScriptOf(words: readonly string[]): string | null {
  const { head, args } = unwrapStatementHead(words)
  if (head !== 'eval' || args.length === 0) return null
  return args.join(' ')
}

/** Keep only redirect tokens (and their targets) after the script has been analysed. */
function redirectOnlyWords(words: readonly string[]): string[] {
  const out: string[] = []
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? ''
    const match = /^\d*(>>?|<>|<)(.*)$/.exec(word)
    if (match === null) continue
    out.push(word)
    if ((match[2] ?? '').trim() === '' && words[index + 1] !== undefined) {
      out.push(words[index + 1] ?? '')
      index += 1
    }
  }
  return out
}

function awkScriptWrites(content: string): boolean {
  return /\bsystem\s*\(/i.test(content)
    || /\|\s*getline\b/i.test(content)
    || /\b(?:print|printf)\b[^;}\n]*(?:>>?|\|)/i.test(content)
}

/** Resolve a raw path against `curDir` and match it against every case's protected files and dirs. */
function resolvedProtectedEntry(rawTarget: string, curDir: string, cases: readonly string[]): ProtectedFile | null {
  if (rawTarget.trim() === '' || curDir === '' || cases.length === 0) return null
  const abs = canonicalPath(path.resolve(curDir, expandHome(rawTarget))).toLowerCase()
  for (const caseDir of cases) {
    const canonCase = canonicalPath(caseDir).toLowerCase()
    for (const entry of PROTECTED_WRITE_FILES) {
      if (abs === canonicalPath(path.join(canonCase, entry.rel)).toLowerCase()) {
        return entry
      }
    }
    const dirMatch = abs.slice(canonCase.length + 1).replaceAll('\\', '/')
    if (abs.startsWith(`${canonCase}${path.sep.toLowerCase()}`)) {
      for (const dir of PROTECTED_DIRS) {
        if (dirMatch === dir || dirMatch.startsWith(`${dir}/`)) {
          return PROTECTED_WRITE_FILES.find(e => e.rel.toLowerCase().startsWith(`${dir}/`)) ?? PROTECTED_WRITE_FILES[0] ?? null
        }
      }
    }
  }
  return null
}

/** True when a path resolves to or literally names a protected file or directory. */
function targetNamesOrResolvesProtected(rawTarget: string, curDir: string, cases: readonly string[]): boolean {
  return mentionsProtectedPath(rawTarget) || resolvedProtectedEntry(rawTarget, curDir, cases) !== null
}

/** True when a path names a protected file, sits in a protected directory, or resolves to one. */
function destinationNamesProtected(target: string, curDir = '', cases: readonly string[] = []): boolean {
  if (resolvedProtectedEntry(target, curDir, cases) !== null) return true
  const normalized = target.replaceAll('\\', '/').toLowerCase().replace(/^\.\//, '')
  // `cp -a /tmp/evil/. bin/` writes *into* the protected directory.
  const dirTarget = normalized.replace(/\/+$/, '').replace(/\/\.$/, '')
  for (const dir of PROTECTED_DIRS) {
    if (dirTarget === dir || dirTarget.endsWith(`/${dir}`)) return true
  }
  for (const entry of PROTECTED_WRITE_FILES) {
    const rel = entry.rel.toLowerCase()
    if (normalized === rel || normalized.endsWith(`/${rel}`)) return true
  }
  if (/^(?:.*\/)?deliverables\/final[^/]*\.md$/.test(normalized)) return true
  return false
}

function sortOutputTargets(args: readonly string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '--') break
    if (arg === '-o' || arg === '--output' || /^-[a-zA-Z]*o$/.test(arg)) {
      if (args[i + 1] !== undefined) out.push(args[i + 1] ?? '')
      i += 1
    } else if (arg.startsWith('--output=')) {
      out.push(arg.slice('--output='.length))
    } else if (/^-[a-zA-Z]*o./.test(arg) && !arg.startsWith('--')) {
      out.push(arg.slice(arg.indexOf('o') + 1))
    }
  }
  return out
}

function treeOutputTargets(args: readonly string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '--') break
    if (arg === '-o' && args[i + 1] !== undefined) {
      out.push(args[i + 1] ?? '')
      i += 1
    } else if (arg.startsWith('-o') && !arg.startsWith('--') && arg.length > 2) {
      out.push(arg.slice(2))
    }
  }
  return out
}

function gitOutputTargets(args: readonly string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '--') break
    if (arg.startsWith('--output=')) out.push(arg.slice('--output='.length))
    else if (arg === '--output' && args[i + 1] !== undefined) {
      out.push(args[i + 1] ?? '')
      i += 1
    }
  }
  return out
}

function xxdOutputTargets(args: readonly string[]): string[] {
  // `-` is the stdin placeholder, not a flag; after `--` every token is an operand.
  const operands: string[] = []
  const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
  let afterDoubleDash = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (!afterDoubleDash && arg === '--') { afterDoubleDash = true; continue }
    if (!afterDoubleDash && valueFlags.has(arg)) { index += 1; continue }
    if (afterDoubleDash || arg === '-' || !arg.startsWith('-')) operands.push(arg)
  }
  const out = operands[1] ?? ''
  return args.some(arg => /^-[a-zA-Z]*r/.test(arg)) && out !== '' && out !== '-' ? [out] : []
}

/** All output targets a read-only head writes (handles repeated flags and `--`). */
function outputTargetsOf(head: string, args: readonly string[], words: readonly string[]): string[] {
  if (head === 'sed') return sedWriteTargets(args, words)
  if (head === 'sort') return sortOutputTargets(args)
  if (head === 'tree') return treeOutputTargets(args)
  if (head === 'git') return gitOutputTargets(args)
  if (head === 'xxd') return xxdOutputTargets(args)
  return []
}

/** Drop env assignments and command wrappers so the real head is visible. */
function statementHead(words: readonly string[]): { head: string; args: readonly string[] } {
  return unwrapStatementHead(words)
}

function mentionsProtectedPath(statement: string): boolean {
  const lower = statement.toLowerCase()
  for (const entry of PROTECTED_WRITE_FILES) {
    if (new RegExp(entry.shellTarget, 'i').test(lower)) return true
  }
  const boundary = String.raw`(?:^|[\s"'=<>|;&(/.])`
  const tail = String.raw`(?:$|[\s"'=<>|;&)])`
  for (const name of PROTECTED_BASENAMES) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (new RegExp(`${boundary}${escaped}${tail}`).test(lower)) return true
  }
  for (const dir of PROTECTED_DIRS) {
    const escaped = dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (new RegExp(`${boundary}${escaped}/`).test(lower)) return true
    if (new RegExp(String.raw`(?:^|\s)(?:-C|--directory|--target-directory)[\s=]+${escaped}${tail}`).test(lower)) return true
    if (new RegExp(`${boundary}${escaped}${tail}`).test(lower)) return true
  }
  return false
}

/** A write primitive an inline interpreter script must name to count as a write. */
const SCRIPT_WRITE_PRIMITIVE = new RegExp(
  [
    'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
    '|write_text|write_bytes|json\\.dump',
    '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace|mkfifo|mknod|symlink|link|chmod|system)',
    '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*(?:mode\\s*=\\s*)?[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
    '|copyFile(?:Sync)?|createWriteStream|truncateSync|mkfifo|mknod|symlinkSync|chmodSync',
    '|File\\.write|IO\\.write|file_put_contents|Deno\\.write(?:Text)?File(?:Sync)?|Deno\\.remove(?:Sync)?',
    '|child_process|subprocess',
    '|(?:^|[^0-9&])>>?\\s',
  ].join(''),
)

/** Where a statement's mention of a protected path lands. */
type MutationVerdict = 'read' | 'write' | 'unknown'

/** True when a redirect target (not its source) names a protected path. */
/** True when one statement's redirect target names a protected path. */
function redirectWritesProtected(words: readonly string[], curDir = '', cases: readonly string[] = []): boolean {
  return redirectTargets(words).some(target => targetNamesOrResolvesProtected(target, curDir, cases))
}

const SOURCE_ONLY_HEADS = new Set(['cp', 'dd'])
/** Heads whose protected operand is destroyed or replaced even when it is not the target. */
const DESTRUCTIVE_HEADS = new Set([
  'mv', 'ln', 'rm', 'rmdir', 'unlink', 'truncate', 'chmod', 'chown', 'install',
  'rsync', 'xargs', 'find', 'tar', 'bsdtar', 'gtar', 'unzip', 'cpio', 'pax', '7z', '7za', '7zz',
  'patch', 'ed', 'mkfifo', 'mknod',
])
const INTERPRETER_HEADS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])

/**
 * The case CLI's human-approval writer is closed to agents; other subcommands are governed.
 */
function caseCliVerdict(args: readonly string[]): MutationVerdict {
  const sub = args.filter(arg => !arg.startsWith('-'))
  if (sub[0] === 'research' && sub[1] === 'approve') return 'write'
  // A research approval is a human decision with one writer: `bsim decide`
  // accepts the same `research_approve` record, so the fence must deny that
  // spelling too or the authority has two doors (BUG-771).
  const researchApproval = args.some((arg, index) => (arg === '--type'
    ? args[index + 1] === 'research_approve'
    : arg === '--type=research_approve'))
  if (sub[0] === 'decide' && researchApproval) return 'write'
  return 'read'
}

/** `sed`/`perl`/`ruby`: an in-place flag writes the file operand; an inline script is judged by its primitives. */
function editorVerdict(
  head: string,
  args: readonly string[],
  text: string,
  words: readonly string[],
  curDir: string,
  cases: readonly string[],
): MutationVerdict {
  if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))) return 'write'
  if (head === 'sed' && sedUsesScriptFile(args)) return 'unknown'
  // A `sed` script can write a file without `-i`: `s///w out`, `1w out`, `1wout`.
  if (outputTargetsOf(head, args, words).some(output => targetNamesOrResolvesProtected(output, curDir, cases))) return 'write'
  if (head !== 'sed' && args.some(arg => /^-[a-zA-Z]*[eE]/.test(arg) && !arg.startsWith('--'))) {
    if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
    return plainOperands(args).some(operand => targetNamesOrResolvesProtected(operand, curDir, cases)) ? 'write' : 'read'
  }
  return 'read'
}

/**
 * Inspect `cp`/`dd` copy destination (including `cd`/relative path resolution, `-t`,
 * and recursive/root-basename copies onto a case root directory).
 */
function copyWriteEntry(args: readonly string[], curDir: string, cases: readonly string[]): ProtectedFile | 'dir-write' | null {
  const operands = plainOperands(args)
  const ofTarget = operands.find(arg => arg.startsWith('of='))?.slice(3) ?? ''
  if (ofTarget !== '') {
    const resolved = resolvedProtectedEntry(ofTarget, curDir, cases)
    if (resolved) return resolved
    if (destinationNamesProtected(ofTarget, curDir, cases)) return 'dir-write'
  }
  const recursive = args.some(arg => RECURSIVE_COPY_FLAG.test(arg))
  const checkCaseRootDest = (dest: string, sources: readonly string[]): ProtectedFile | 'dir-write' | null => {
    if (curDir === '' || cases.length === 0) return null
    const destAbs = canonicalPath(path.resolve(curDir, expandHome(dest))).toLowerCase()
    if (!cases.some(c => canonicalPath(c).toLowerCase() === destAbs)) return null
    for (const src of sources) {
      const base = path.posix.basename(src.replaceAll('\\', '/')).toLowerCase()
      const hit = ROOT_PROTECTED_FILES.find(e => e.rel.toLowerCase() === base)
      if (hit) return hit
    }
    if (recursive) return ROOT_PROTECTED_FILES[0] ?? 'dir-write'
    return null
  }
  const explicitDirs = targetDirectoriesOf(args)
  if (explicitDirs.length > 0) {
    for (const explicitDir of explicitDirs) {
      if (explicitDir === '') continue
      const resolved = resolvedProtectedEntry(explicitDir, curDir, cases)
      if (resolved) return resolved
      if (destinationNamesProtected(explicitDir, curDir, cases)) return 'dir-write'
      const rootHit = checkCaseRootDest(explicitDir, operands.filter(a => !a.startsWith('-')))
      if (rootHit) return rootHit
    }
    return null
  }
  const nonFlagOperands = operands.filter(arg => !arg.startsWith('if=') && !arg.startsWith('-'))
  const destination = nonFlagOperands.at(-1)
  if (destination !== undefined) {
    const resolved = resolvedProtectedEntry(destination, curDir, cases)
    if (resolved) return resolved
    if (destinationNamesProtected(destination, curDir, cases)) return 'dir-write'
    const rootHit = checkCaseRootDest(destination, nonFlagOperands.slice(0, -1))
    if (rootHit) return rootHit
  }
  return null
}

/** `cp`/`dd`: a protected source is a read, a protected or unresolvable destination/target directory is a write. */
function copyVerdict(args: readonly string[], curDir: string, cases: readonly string[]): MutationVerdict {
  if (copyWriteEntry(args, curDir, cases) !== null) return 'write'
  const operands = plainOperands(args)
  const ofTarget = operands.find(arg => arg.startsWith('of='))?.slice(3) ?? ''
  if (ofTarget !== '' && namesProtectedFragment(ofTarget)) return 'write'
  const explicitDirs = targetDirectoriesOf(args)
  if (explicitDirs.some(dir => dir !== '' && namesProtectedFragment(dir))) return 'write'
  const dest = operands.filter(arg => !arg.startsWith('if=') && !arg.startsWith('-')).at(-1) ?? ''
  return dest !== '' && namesProtectedFragment(dest) ? 'write' : 'read'
}

const READ_ONLY_PYTHON_MODULES = new Set(['json.tool', 'pydoc', 'http.server'])

/** An interpreter: a write primitive writes; `-m <module>` distinguishes read-only modules vs file-writing invocations. */
function interpreterWriteEntry(args: readonly string[], text: string, curDir: string, cases: readonly string[]): ProtectedFile | 'write' | null {
  const isInlineScript = args.some(arg => /^-(?:c|e|E|r)/.test(arg) && !arg.startsWith('--'))
    || args.some(arg => /^--eval(?:=|$)/.test(arg))
    || args[0] === 'eval'
  const pyInfo = pythonModuleWriteInfo(args)
  if (pyInfo) {
    if (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile') return 'write'
    for (const target of pyInfo.targets) {
      const resolved = resolvedProtectedEntry(target, curDir, cases)
      if (resolved) return resolved
      if (mentionsProtectedPath(target)) return 'write'
    }
    if (pyInfo.hasExplicitWriteFlag) return 'write'
    if (!READ_ONLY_PYTHON_MODULES.has(pyInfo.moduleName)) return 'write'
    return null
  }
  if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
  const operands = plainOperands(args)
  const script = operands[0] ?? ''
  if (CASE_CLI_BASENAMES.has(script.toLowerCase().replace(/^.*\//, ''))) {
    return caseCliVerdict(operands.slice(1)) === 'write' ? 'write' : null
  }
  if (isInlineScript) return 'write'
  for (const operand of operands) {
    const resolved = resolvedProtectedEntry(operand, curDir, cases)
    if (resolved) return resolved
    if (mentionsProtectedPath(operand)) return 'write'
  }
  return null
}

function interpreterVerdict(args: readonly string[], text: string, curDir: string, cases: readonly string[]): MutationVerdict {
  return interpreterWriteEntry(args, text, curDir, cases) !== null ? 'write' : 'read'
}

function awkMutatesFile(args: readonly string[]): boolean {
  const joined = args.filter(arg => !arg.startsWith('-')).join('\n')
  if (/\bsystem\s*\(/i.test(joined)) return true
  if (/\|\s*getline\b/i.test(joined)) return true
  if (/\b(?:print|printf)\b/i.test(joined) && /(?:>>?|\|)/.test(joined)) return true
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (/^-(?:[a-zA-Z]*i|-inplace(?:=|$))/.test(arg)) return true
    if (arg === '-f' || /^-[a-zA-Z]*f/.test(arg) || arg === '--file' || arg.startsWith('--file=')) return true
    if (arg === '-F' || arg === '-v') { i += 1; continue }
    if (arg.startsWith('-')) continue
    if (/\bsystem\s*\(/i.test(arg)) return true
    if (/(?:print|printf)\b[^;}\n]*(?:>>?|\|)/i.test(arg)) return true
  }
  return false
}

const DANGEROUS_ENV_EXEC_RE = /^(?:GIT_EXTERNAL_DIFF|GIT_PAGER|PAGER|LESSOPEN|LESSCLOSE|EDITOR|VISUAL)=/

function classifyStatement(words: readonly string[], curDir = '', cases: readonly string[] = []): MutationVerdict {
  const { head, args } = statementHead(words)
  const text = words.join(' ')
  if (words.some(word => DANGEROUS_ENV_EXEC_RE.test(word))) return 'unknown'
  if (redirectWritesProtected(words, curDir, cases)) return 'write'
  if (CASE_CLI_BASENAMES.has(head)) return caseCliVerdict(args)
  if ((head === 'echo' || head === 'printf') && nestedShellBodies(text).length === 0 && !writesUnresolvableTarget(words)) {
    return 'read'
  }
  if (head === 'git') {
    if (args.some(arg => arg === '-c' || arg === '--config-env' || arg.startsWith('--config-env=') || arg === '--ext-diff')) {
      return 'unknown'
    }
    const sub = gitSubcommand(args)
    if (sub === 'apply' && args.some(a => ['--check', '--stat', '--numstat', '--summary'].includes(a))) return 'read'
    if (!READ_ONLY_GIT.has(sub)) return 'unknown'
    return outputTargetsOf(head, args, words).some(target => targetNamesOrResolvesProtected(target, curDir, cases)) ? 'write' : 'read'
  }
  if (READ_ONLY_COMMANDS.has(head)) {
    if (head === 'find') return findVerdict(args)
    if (AWK_HEADS.has(head) && awkMutatesFile(args)) return 'unknown'
    // `rg --pre <program>` and `sort --compress-program=<prog>` execute arbitrary programs.
    if (head === 'rg' && args.some(arg => arg === '--pre' || arg.startsWith('--pre=') || arg === '--pre-glob')) return 'unknown'
    if (head === 'sort' && args.some(arg => arg === '--compress-program' || arg.startsWith('--compress-program='))) {
      return 'unknown'
    }
    return outputTargetsOf(head, args, words).some(target => targetNamesOrResolvesProtected(target, curDir, cases)) ? 'write' : 'read'
  }
  if (DESTRUCTIVE_HEADS.has(head)) return 'write'
  if (head === 'sed' || head === 'perl' || head === 'ruby') {
    if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
      && plainOperands(args).some(operand => namesProtectedFragment(operand))) {
      return 'write'
    }
    return editorVerdict(head, args, text, words, curDir, cases)
  }
  if (SOURCE_ONLY_HEADS.has(head)) return copyVerdict(args, curDir, cases)
  if (head === 'tee') {
    return plainOperands(args).some(operand => targetNamesOrResolvesProtected(operand, curDir, cases) || namesProtectedFragment(operand))
      ? 'write'
      : 'read'
  }
  if (INTERPRETER_HEADS.has(head)) return interpreterVerdict(args, text, curDir, cases)
  return 'unknown'
}

/** `find` is a read unless it deletes or executes. */
function findVerdict(args: readonly string[]): MutationVerdict {
  return args.some(arg => /^-(?:delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/.test(arg)) ? 'unknown' : 'read'
}

/** True when one statement may write a protected path. */
/**
 * True when a statement a matcher cannot resolve may still write somewhere.
 *
 * The shell fence reads strings, not a shell: an unexpanded glob or variable in
 * a write target (`> hum*\/ANSWERS.jso?`, `rm $f`) names no protected path until
 * the shell expands it. Only writes fail closed here, so ordinary reads with a
 * wildcard (`grep -n foo *.md`, `find . -name '*.md'`) stay allowed (BUG-752).
 */
/** The literal text of an unresolvable token, with its expansion syntax removed. */
function expansionProbe(word: string): string {
  return word.toLowerCase()
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/\$[A-Za-z_][A-Za-z0-9_]*/g, '')
    .replace(/\$\d+/g, '')
    .replace(/[*?[\]{}]/g, '')
}

/**
 * True when a token the matcher cannot resolve could still name a protected file.
 *
 * A glob that keeps enough of the name (`hum` + `ANSWERS.jso`) still proves it
 * targets `ANSWERS.json`; `work/tmp-*`, `scripts/` plus `*.sh`, and `work/` keep nothing
 * protected, so ordinary local work is not refused. A target with no literal left
 * at all (`$D/$F`) is opaque and fails closed (BUG-752).
 */
const SAFE_WORK_DIRS = new Set(['work', 'basis', 'assessment', 'scenarios', 'scripts'])

function hasSafeUnexpandedDir(word: string): boolean {
  const norm = word.replaceAll('\\', '/').replace(/^\.\//, '')
  if (norm.includes('..')) return false
  const slash = norm.indexOf('/')
  if (slash <= 0) return false
  const firstDir = norm.slice(0, slash)
  if (/[*?[\]{}$]/.test(firstDir)) return false
  return SAFE_WORK_DIRS.has(firstDir.toLowerCase())
}

function namesProtectedFragment(word: string): boolean {
  if (!/[*?[\]{}$]/.test(word)) return false
  if (hasSafeUnexpandedDir(word)) return false
  const probe = expansionProbe(word)
  if (probe.trim() === '' || probe.trim() === '/') return true
  const last = probe.split('/').filter(segment => segment !== '').pop() ?? ''
  if (last === '') return true
  const basenames = [...PROTECTED_BASENAMES, 'final.md']
  const rawLast = word.toLowerCase().replace(/\/+$/, '').split('/').pop() ?? ''
  if (/[*?]/.test(rawLast)) {
    const escaped = rawLast.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.')
    const pattern = new RegExp(`^${escaped}$`)
    if (basenames.some(name => pattern.test(name))) return true
  }
  return basenames.some(name => name.startsWith(last) || name.endsWith(last) || last.startsWith(name.replace(/\.[^.]+$/, '')))
}

function writesUnresolvableTarget(statement: readonly string[]): boolean {
  if (redirectTargets(statement).some(target => namesProtectedFragment(target))) return true
  const { head, args } = statementHead(statement)
  if (outputTargetsOf(head, args, statement).some(out => namesProtectedFragment(out))) return true
  if (head === 'dd') {
    const ofTarget = plainOperands(args).find(arg => arg.startsWith('of='))?.slice(3) ?? ''
    return ofTarget !== '' && namesProtectedFragment(ofTarget)
  }
  if (head === 'cp') {
    if (targetDirectoriesOf(args).some(dir => dir !== '' && namesProtectedFragment(dir))) return true
    const dest = plainOperands(args).filter(arg => !arg.startsWith('-')).at(-1) ?? ''
    return dest !== '' && namesProtectedFragment(dest)
  }
  if ((head === 'sed' || head === 'perl' || head === 'ruby')
    && args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
    && plainOperands(args).some(operand => namesProtectedFragment(operand))) {
    return true
  }
  if (!DESTRUCTIVE_HEADS.has(head) && head !== 'tee') return false
  return plainOperands(args).some(operand => namesProtectedFragment(operand))
}

/** Resolve direct write/mutation entries on one statement before falling back to textual mentions. */
function resolvedStatementMatch(statement: readonly string[], curDir: string, cases: readonly string[]): ProtectedFile | null {
  for (const target of redirectTargets(statement)) {
    const hit = resolvedProtectedEntry(target, curDir, cases)
    if (hit) return hit
  }
  const { head, args } = statementHead(statement)
  if (SOURCE_ONLY_HEADS.has(head)) {
    const cpHit = copyWriteEntry(args, curDir, cases)
    if (cpHit && cpHit !== 'dir-write') return cpHit
    if (cpHit === 'dir-write') return PROTECTED_WRITE_FILES[0] ?? null
  }
  if (head === 'sed' || head === 'perl' || head === 'ruby') {
    for (const out of outputTargetsOf(head, args, statement)) {
      const hit = resolvedProtectedEntry(out, curDir, cases)
      if (hit) return hit
    }
    if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))) {
      for (const operand of plainOperands(args)) {
        const hit = resolvedProtectedEntry(operand, curDir, cases)
        if (hit) return hit
      }
    }
  }
  if (INTERPRETER_HEADS.has(head)) {
    const modHit = interpreterWriteEntry(args, statement.join(' '), curDir, cases)
    if (modHit && modHit !== 'write') return modHit
  }
  if ((DESTRUCTIVE_HEADS.has(head) && !(head === 'find' && findVerdict(args) === 'read')) || head === 'tee') {
    for (const operand of plainOperands(args)) {
      const hit = resolvedProtectedEntry(operand, curDir, cases)
      if (hit) return hit
    }
  }
  return null
}

const ARCHIVE_PATCH_HEADS = new Set([
  'tar', 'bsdtar', 'gtar', 'unzip', '7z', '7za', '7zz', 'cpio', 'pax', 'patch', 'rsync',
])
const MUTATING_GIT_SUBS = new Set([
  'apply', 'am', 'stash', 'checkout', 'restore', 'reset', 'clean', 'merge', 'rebase', 'cherry-pick', 'pull',
])

function extractFlagDir(args: readonly string[], shortLetter: string, longName: string): string | null {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === `--${longName}` || arg === `-${shortLetter}`) return args[i + 1] ?? null
    if (arg.startsWith(`--${longName}=`)) return arg.slice(longName.length + 3)
    if (!arg.startsWith('--') && arg.startsWith('-')) {
      const idx = arg.indexOf(shortLetter, 1)
      if (idx > 0) {
        return idx === arg.length - 1 ? (args[i + 1] ?? null) : arg.slice(idx + 1)
      }
    }
  }
  return null
}

function targetTouchesAnyCase(targetDir: string, curDir: string, cases: readonly string[]): boolean {
  if (cases.length === 0) return false
  const base = curDir !== '' ? curDir : cases[0] ?? ''
  if (base === '') return false
  const canonTarget = canonicalPath(path.resolve(base, expandHome(targetDir))).toLowerCase()
  const sep = path.sep.toLowerCase()
  return cases.some((c) => {
    const cc = canonicalPath(c).toLowerCase()
    return canonTarget === cc || canonTarget.startsWith(`${cc}${sep}`) || cc.startsWith(`${canonTarget}${sep}`)
  })
}

function isReadOnlyArchiveOrPatch(head: string, args: readonly string[]): boolean {
  if (head === 'tar' || head === 'bsdtar' || head === 'gtar') {
    if (args.some(a => a === '--remove-files' || a === '--checkpoint-action' || a.startsWith('--checkpoint-action=')
      || a === '--use-compress-program' || a.startsWith('--use-compress-program=') || /^-I/.test(a))) {
      return false
    }
    const hasList = args.some(a => a === '--list' || (/^-[^-]*t/.test(a) && !/^-[^-]*[xcru]/.test(a)))
    const hasMut = args.some(a => /^--(?:extract|get|create|append|update|to-command)/.test(a) || /^-[^-]*[xcru]/.test(a))
    if (hasList && !hasMut) return true
    const hasCreate = args.some(a => a === '--create' || /^-[^-]*c/.test(a))
      && !args.some(a => a === '--extract' || a === '--get' || /^-[^-]*x/.test(a) || a.startsWith('--to-command'))
    if (hasCreate) {
      const archiveFile = extractFlagDir(args, 'f', 'file')
      if (archiveFile && !destinationNamesProtected(archiveFile) && archiveFile !== '.') return true
    }
    return false
  }
  if (head === 'unzip') return args.some(a => a === '-l' || a === '-Z' || a === '-t')
  if (head === '7z' || head === '7za' || head === '7zz') {
    const sub = args.find(a => !a.startsWith('-')) ?? ''
    return sub === 'l' || sub === 't'
  }
  if (head === 'cpio') return args.some(a => a === '--list' || /^-[^-]*t/.test(a)) && !args.some(a => /^-[^-]*[iop]/.test(a))
  if (head === 'patch') return args.some(a => a === '--dry-run' || a === '--check')
  if (head === 'rsync') return args.some(a => a === '-n' || a === '--dry-run')
  return false
}

/** The cwd archive and patch commands extract into; unknown heads keep the current directory. */
export function archiveTargetDir(head: string, args: readonly string[], curDir: string): string {
  if (head === 'tar' || head === 'bsdtar' || head === 'gtar') return extractFlagDir(args, 'C', 'directory') ?? curDir
  if (head === 'unzip') return extractFlagDir(args, 'd', 'directory') ?? curDir
  if (head === 'patch') return extractFlagDir(args, 'd', 'directory') ?? curDir
  if (head === '7z' || head === '7za' || head === '7zz') return extractFlagDir(args, 'o', 'output') ?? curDir
  if (head === 'cpio' || head === 'pax') return extractFlagDir(args, 'D', 'directory') ?? curDir
  if (head === 'rsync') {
    const explicit = targetDirectoriesOf(args).at(-1) ?? ''
    if (explicit !== '') return explicit
    const pos = plainOperands(args).filter(a => !a.startsWith('-'))
    return pos.at(-1) ?? curDir
  }
  if (head === 'git') return extractFlagDir(args, 'C', 'work-tree') ?? curDir
  return curDir
}

function archivePatchMutatesCase(head: string, args: readonly string[], curDir: string, cases: readonly string[]): boolean {
  if (cases.length === 0) return false
  if (head === 'git') {
    const sub = gitSubcommand(args)
    if (!MUTATING_GIT_SUBS.has(sub)) return false
    if (sub === 'apply' && args.some(a => ['--check', '--stat', '--numstat', '--summary'].includes(a))) return false
    if (sub === 'stash' && args.some(a => a === 'list' || a === 'show')) return false
    return targetTouchesAnyCase(archiveTargetDir(head, args, curDir), curDir, cases)
  }
  if (!ARCHIVE_PATCH_HEADS.has(head)) return false
  if (isReadOnlyArchiveOrPatch(head, args)) return false
  return targetTouchesAnyCase(archiveTargetDir(head, args, curDir), curDir, cases)
}

/** Script files a statement executes are command input, not opaque data (BUG-914). */
function scriptFilesTouched(
  statement: readonly string[],
  rawCommand: string,
  curDir: string,
  cases: readonly string[],
  depth: number,
  startCwd: string,
  matcher: ShellPathMatcher | null = null,
): { readonly touched: boolean; readonly entry: ProtectedFile | null } | null {
  const scriptBase = cases.find(c => curDir === c || curDir.startsWith(`${c}${path.sep}`)) ?? cases[0] ?? curDir
  for (const file of shellScriptFilesOfStatement(statement, rawCommand, curDir, scriptBase, startCwd)) {
    if (file.content === null) {
      // Missing files make bash fail before executing anything; a file that
      // exists but cannot be read (outside the case, over budget, unreadable)
      // is a write the guard cannot prove safe, so it fails closed.
      if (!file.missing) return { touched: true, entry: null }
      continue
    }
    if (SHELLS.has(file.head) || file.head === 'source' || file.head === '.') {
      const nested = shellCommandTouchesProtected(file.content, depth + 1, curDir, cases, matcher)
      if (nested.touched) return nested
      continue
    }
    if (file.head === 'sed') {
      for (const line of file.content.split('\n')) {
        for (const target of sedWriteTargets([line], [line])) {
          if (targetNamesOrResolvesProtected(target, curDir, cases)) {
            return { touched: true, entry: null }
          }
        }
      }
      continue
    }
    if (file.head === 'awk' || file.head === 'gawk' || file.head === 'mawk' || file.head === 'nawk') {
      if (awkScriptWrites(file.content) && mentionsProtectedPath(file.content)) return { touched: true, entry: null }
      continue
    }
    if (INTERPRETER_HEADS.has(file.head)) {
      // The governed case CLI is executed by its interpreter (`node bin/bsim.mjs
      // status .`); its subcommand verdict already decides the invocation.
      if (/(?:^|\/)bin\/bsim(?:\.mjs|\.cmd)?$/i.test(file.path)) continue
      if (SCRIPT_WRITE_PRIMITIVE.test(file.content) && mentionsProtectedPath(file.content)) {
        return { touched: true, entry: null }
      }
    }
  }
  return null
}

function statementTouchesProtected(
  statement: readonly string[],
  curDir = '',
  cases: readonly string[] = [],
  rawCommand = '',
  depth = 0,
  startCwd = curDir,
  matcher: ShellPathMatcher | null = null,
): { readonly touched: boolean; readonly entry: ProtectedFile | null } {
  const withoutSources = statement.filter((word, index) => {
    if (!/^<?$/.test(word) && !/^\d*<$/.test(word)) return true
    return index < 0
  })
  const directMatch = resolvedStatementMatch(statement, curDir, cases)
  if (directMatch !== null) return { touched: true, entry: directMatch }
  const { head, args } = statementHead(statement)
  const scriptHit = scriptFilesTouched(statement, rawCommand, curDir, cases, depth, startCwd, matcher)
  if (scriptHit !== null) return scriptHit
  if (matcher !== null) {
    const outputTargets = outputTargetsOf(head, args, statement)
    if (outputTargets.some(target => matcher([target], curDir))) return { touched: true, entry: null }
  }
  if (head === 'ln' && args.some(arg => /^-[a-zA-Z]*s/.test(arg)) && curDir !== '') {
    const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
    const source = operands[0] ?? ''
    const destination = operands[1] ?? ''
    if (source !== '' && destination !== '') {
      const linkPath = path.resolve(curDir, expandHome(destination))
      const symlinkTarget = path.resolve(path.dirname(linkPath), expandHome(source))
      if (targetTouchesAnyCase(symlinkTarget, curDir, cases)) return { touched: true, entry: null }
    }
  }
  if (archivePatchMutatesCase(head, args, curDir, cases)) {
    return { touched: true, entry: null }
  }
  if (statement.some(word => DANGEROUS_ENV_EXEC_RE.test(word))) {
    return { touched: true, entry: null }
  }
  if ((head === 'tar' || head === 'bsdtar' || head === 'gtar')
    && args.some(a => a === '--checkpoint-action' || a.startsWith('--checkpoint-action=')
      || a === '--use-compress-program' || a.startsWith('--use-compress-program=') || /^-I/.test(a))) {
    return { touched: true, entry: null }
  }
  if (head === 'sort' && args.some(a => a === '--compress-program' || a.startsWith('--compress-program='))) {
    return { touched: true, entry: null }
  }
  if (head === 'git' && args.some(a => a === '--ext-diff')) {
    return { touched: true, entry: null }
  }
  if (cases.length > 0 && INTERPRETER_HEADS.has(head)) {
    const stmtText = statement.join(' ')
    const modHit = interpreterWriteEntry(args, stmtText, curDir, cases)
    const pyInfo = pythonModuleWriteInfo(args)
    if (modHit === 'write' && pyInfo && (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile')) {
      return { touched: true, entry: null }
    }
    if (modHit === 'write' && SCRIPT_WRITE_PRIMITIVE.test(stmtText)) {
      return { touched: true, entry: null }
    }
    if (statement.some(w => /^<<-?/.test(w)) && SCRIPT_WRITE_PRIMITIVE.test(rawCommand)) {
      return { touched: true, entry: null }
    }
  }
  if (writesUnresolvableTarget(statement) && classifyStatement(withoutSources, curDir, cases) !== 'read') {
    return { touched: true, entry: null }
  }
  const mentions = mentionsProtectedPath(statement.join(' '))
    || mentionsProtectedPath(withoutSources.join(' '))
    || matcher?.(statement, curDir) === true
    || matcher?.(withoutSources, curDir) === true
  if (!mentions) return { touched: false, entry: null }
  if (classifyStatement(statement, curDir, cases) === 'read') return { touched: false, entry: null }
  // Re-classify with `<` sources removed: `xxd -r -p < plan` reads stdin.
  const touched = classifyStatement(withoutSources, curDir, cases) !== 'read'
  return { touched, entry: null }
}

interface ShellMatchResult {
  readonly touched: boolean
  readonly entry: ProtectedFile | null
}

/** An optional path matcher for a second fence (for example the role-owned paths). */
export type ShellPathMatcher = (statement: readonly string[], curDir: string) => boolean

function shellCommandTouchesProtected(
  command: string,
  depth = 0,
  initialCwd = '',
  cases: readonly string[] = [],
  matcher: ShellPathMatcher | null = null,
): ShellMatchResult {
  if (depth > 3) return { touched: true, entry: null }
  if (hasOpaqueShellMetasyntax(command)) return { touched: true, entry: null }
  // `>|` is a clobber redirect; normalise it so the tokenizer cannot split it
  // into a redirect and a bare word.
  const normalized = command.replace(/>\|/g, '>')
  let curDir = initialCwd
  // Comment text and heredoc bodies are data; blanking them keeps their quotes
  // from desynchronising the substitution scanner (BUG-915).
  const { bodies, sanitized } = scanNestedSubstitutions(shellCodeOnly(normalized))
  for (const body of bodies) {
    const nested = shellCommandTouchesProtected(body, depth + 1, curDir, cases, matcher)
    if (nested.touched) return nested
  }
  const heredocParts = shellHeredocParts(normalized)
  let heredocIndex = 0
  const statements = shellStatements(sanitized)
  for (const statement of statements) {
    const script = wrappedShellScript(statement)
    let evalStmt = statement
    if (script !== null) {
      if (shellScriptIsDynamic(script)) return { touched: true, entry: null }
      const nested = shellCommandTouchesProtected(script, depth + 1, curDir, cases, matcher)
      if (nested.touched) return nested
      evalStmt = statement.map(word => (word === script ? '__SCRIPT__' : word))
    }
    const evalScript = evalScriptOf(evalStmt)
    if (evalScript !== null) {
      if (shellScriptIsDynamic(evalScript)) return { touched: true, entry: null }
      const nested = shellCommandTouchesProtected(evalScript, depth + 1, curDir, cases, matcher)
      if (nested.touched) return nested
      evalStmt = redirectOnlyWords(evalStmt)
    }
    // The tokenizer skips a heredoc body because it is data for the outer
    // command; when a shell reads its script from it (`sh <<EOF`), the body is
    // shell code and must be analysed like `sh -c` (BUG-915).
    const heredocCount = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
    if (heredocCount > 0) {
      const parts = heredocParts.slice(heredocIndex, heredocIndex + heredocCount)
      heredocIndex += heredocCount
      const { head: heredocHead } = statementHead(statement)
      for (const part of parts) {
        // An unquoted heredoc body is expanded by bash: its command
        // substitutions run even though the body is not outer shell code.
        if (!part.quoted) {
          for (const body of shellHeredocSubstitutions(part.body)) {
            const nested = shellCommandTouchesProtected(body, depth + 1, curDir, cases, matcher)
            if (nested.touched) return nested
          }
        }
        if (SHELLS.has(heredocHead) && script === null) {
          const nested = shellCommandTouchesProtected(part.body, depth + 1, curDir, cases, matcher)
          if (nested.touched) return nested
        }
      }
    }
    const { head, args } = statementHead(evalStmt)
    if ((head === 'cd' || head === 'pushd') && curDir !== '') {
      const target = plainOperands(args).find(arg => !arg.startsWith('-'))
      if (target) curDir = canonicalPath(path.resolve(curDir, expandHome(target)))
      if (redirectTargets(evalStmt).length === 0) continue
    }
    const hit = statementTouchesProtected(evalStmt, curDir, cases, normalized, depth, initialCwd, matcher)
    if (hit.touched) return hit
  }
  // A pipeline hands the path to a consumer in another stage
  // (`ls human/ANSWERS.json | xargs rm`): a stage that names a protected path
  // feeding a stage that consumes stdin destructively is refused.
  const stages = shellPipelines(sanitized)
  if (stages.length > 1) {
    const namesProtected = stages.some(stage => mentionsProtectedPath(stage))
    const destructiveStage = stages.some((stage) => {
      const [first] = shellStatements(stage)
      const { head } = statementHead(first ?? [])
      return head === 'xargs' || head === 'rm' || head === 'tee' || head === 'sed' || head === 'sh' || head === 'bash'
    })
    if (namesProtected && destructiveStage) return { touched: true, entry: null }
    // A shell that reads its script from a pipe (`printf … | sh`) executes the
    // producer's stdout as code; reconstruct it or fail closed (BUG-913).
    for (let index = 1; index < stages.length; index += 1) {
      const [first] = shellStatements(stages[index] ?? '')
      const { head } = statementHead(first ?? [])
      if (!SHELLS.has(head)) continue
      if (wrappedShellScript(first ?? []) !== null) continue
      if (index !== 1) return { touched: true, entry: null }
      const text = shellStageOutputText(stages[0] ?? '', curDir)
      if (text === null) return { touched: true, entry: null }
      const nested = shellCommandTouchesProtected(text, depth + 1, curDir, cases, matcher)
      if (nested.touched) return nested
    }
  }
  return { touched: false, entry: null }
}

/**
 * Run the same shell traversal with an additional path predicate. The role
 * guard uses this to fail closed on worker-owned paths without growing a
 * second Bash grammar model (R-060).
 */
export function shellCommandMatchesPath(
  command: string,
  cwd: string,
  cases: readonly string[],
  matcher: ShellPathMatcher,
): boolean {
  return shellCommandTouchesProtected(command, 0, cwd, cases, matcher).touched
}

/** `DSH_HOME=<dir> bsim ...`: the product's own home, re-pointed by the caller. */
const HOME_ASSIGNMENT = /\b(?:dsh_home|bsim_home|bizsim_home)\s*=/

/**
 * True when one statement re-points the product home and then runs the case CLI.
 *
 * Publish resolves the present evidence from the home it is given, so an agent
 * that can choose the home can also choose a home where the session log is
 * missing and a standalone receipt is trusted (BUG-755).
 */
function envDoctoredCaseCli(command: string): boolean {
  let homeRepointed = false
  for (const statement of shellStatements(command)) {
    const text = statement.join(' ').toLowerCase()
    if (HOME_ASSIGNMENT.test(text)) homeRepointed = true
    if (!homeRepointed) continue
    const names = statement.map(word => word.replace(/^.*[/\\]/, '').toLowerCase().replace(/=.*$/, ''))
    if (names.some(name => CASE_CLI_BASENAMES.has(name))) return true
  }
  return false
}

/** The deny a shell call earns, in the protected list's order. */
function shellMutationOf(
  command: string,
  cwd = '',
  cases: readonly string[] = [],
): { readonly code: string; readonly reason: string } | null {
  const lower = command.toLowerCase()
  if (/\bbsim(?:\.mjs)?\b[^;&|\n]*\bdecide\b[^;&|\n]*\bresearch_approve\b/.test(lower)) {
    return {
      code: BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
      reason: 'HITL write denied: research approval is a human decision; an agent may run bsim research plan, not record the approval',
    }
  }
  if (envDoctoredCaseCli(command)) {
    return {
      code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
      reason: 'policy denied: re-pointing DSH_HOME/BSIM_HOME before the case CLI chooses the evidence the run is judged on',
    }
  }
  const hit = shellCommandTouchesProtected(command, 0, cwd, cases)
  if (!hit.touched) {
    for (const target of shellWriteTargets(command, cwd)) {
      const entry = resolvedProtectedEntry(target, cwd, cases)
      if (entry) {
        return {
          code: entry.shellCode ?? entry.code,
          reason: entry.reason.replace('cannot be written by agents', 'cannot be modified by shell tools'),
        }
      }
    }
    return null
  }
  if (/\bbsim(?:\.mjs)?\b[^;&|\n]*\bresearch\s+approve\b/.test(lower)) {
    return {
      code: BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
      reason: 'HITL write denied: research approval is a human decision; an agent may run bsim research plan, not approve',
    }
  }
  if (hit.entry) {
    return {
      code: hit.entry.shellCode ?? hit.entry.code,
      reason: hit.entry.reason.replace('cannot be written by agents', 'cannot be modified by shell tools'),
    }
  }
  for (const entry of PROTECTED_WRITE_FILES) {
    if (new RegExp(entry.shellTarget, 'i').test(lower)) {
      return {
        code: entry.shellCode ?? entry.code,
        reason: entry.reason.replace('cannot be written by agents', 'cannot be modified by shell tools'),
      }
    }
  }
  // The statement names a protected directory rather than one file: name the
  // case directory as a whole instead of guessing which file it would touch.
  return {
    code: BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
    reason: 'HITL write denied: a shell statement mutates a protected case directory and cannot be attributed to one file',
  }
}

/** The cases and bound case one pre-execute fence decision covers. */
export interface CaseFenceScope {
  /** The case the session resolves to, or null when no single case is its own. */
  readonly run: string | null
  /** Every valid case in the session's workspace. */
  readonly cases: readonly string[]
  /** True when the workspace exists but its run set could not be read. */
  readonly unreadable?: boolean | undefined
  /** The workspace root that holds `<workspace>/runs/`, when known. */
  readonly workspace?: string | null | undefined
}

/** Normalize a bare run directory or a host fence scope; every fence entry shares this reader. */
function scopeOf(scope: unknown): CaseFenceScope {
  if (typeof scope === 'string') {
    const run = scope.trim() === '' ? null : scope
    return { run, cases: run === null ? [] : [run], unreadable: false }
  }
  if (isRecord(scope)) {
    const run = typeof scope.run === 'string' && scope.run.trim() !== '' ? scope.run : null
    const listed = Array.isArray(scope.cases)
      ? scope.cases.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
      : []
    return {
      run,
      cases: run !== null && !listed.includes(run) ? [run, ...listed] : listed,
      unreadable: scope.unreadable === true,
      workspace: typeof scope.workspace === 'string' && scope.workspace.trim() !== '' ? scope.workspace : null,
    }
  }
  return { run: null, cases: [] }
}

/** The first case in scope that declares a restricted/secret source, or null. */
function restrictedCaseOf(cases: readonly string[]): Record<string, unknown> | null {
  for (const caseDir of cases) {
    const source = restrictedSourceOf(caseDir)
    if (source !== null) return source
  }
  return null
}

function normalizeShellCommand(command: string): string {
  return command
    .replace(/\/(?:\.\/)+/g, '/')
    .replace(/\/{2,}/g, '/')
}

function unreadableRunsDecision(
  rawTargets: readonly string[],
  base: string,
  runsRoot: string,
): PolicyDenyDecision | null {
  for (const rawTarget of rawTargets) {
    const resolved = canonicalPath(path.resolve(base, expandHome(rawTarget))).toLowerCase()
    if (resolved === runsRoot || resolved.startsWith(`${runsRoot}${path.sep.toLowerCase()}`)) {
      return denyPolicy(
        BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
        `write denied: ${rawTarget} is inside an unreadable case run set, so its owner cannot be proven`,
      )
    }
  }
  return null
}

/**
 * Guard every human-owned file in every case of the workspace from agent
 * writes, so the model can neither forge operator HITL approvals, approve its
 * own research batch, rewrite the decision ledger, nor replace the case CLI
 * (R-023, R-029). The target set comes from each tool's own schema, and the
 * comparison covers every case, not only the bound one (BUG-732/733/734).
 */
export function answersWriteDecision(
  scope: unknown,
  toolName: string,
  args: unknown = {},
  options: { readonly cwd?: string | null | undefined } = {},
): PolicyDenyDecision | null {
  const { run, cases, unreadable, workspace } = scopeOf(scope)
  const dirs = cases.length > 0 ? cases : (run === null ? [] : [run])
  const argRec = isRecord(args) ? args : null
  const baseDir = typeof options.cwd === 'string' && options.cwd.trim() !== ''
    ? options.cwd
    : (run ?? workspace ?? dirs[0] ?? '')
  const shellBaseDir = SHELL_TOOLS.has(toolName) && argRec && typeof argRec.workdir === 'string' && argRec.workdir.trim() !== ''
    ? path.resolve(baseDir, expandHome(argRec.workdir))
    : baseDir
  if (unreadable && typeof workspace === 'string') {
    // The workspace holds cases we could not list: a write under its run set
    // cannot be attributed, so it fails closed like the egress fences (BUG-734).
    const runsRoot = canonicalPath(path.join(workspace, 'runs')).toLowerCase()
    if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && isRecord(args) && args.command !== 'view')) {
      const deny = unreadableRunsDecision(argPathsOf(toolName, args), baseDir, runsRoot)
      if (deny) return deny
    }
    if (SHELL_TOOLS.has(toolName)) {
      const command = normalizeShellCommand(argCommandOf(args))
      if (hasOpaqueShellMetasyntax(command)) {
        return denyPolicy(
          BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
          'shell access denied: opaque dynamic shell syntax inside an unreadable case run set',
        )
      }
      const targets = shellWriteTargets(command, shellBaseDir)
      const deny = unreadableRunsDecision(targets, shellBaseDir, runsRoot)
      if (deny) return deny
    }
  }
  if (dirs.length === 0) return null
  if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && argRec?.command !== 'view')) {
    for (const rawTarget of argPathsOf(toolName, args)) {
      const resolvedTarget = canonicalPath(path.resolve(baseDir, expandHome(rawTarget))).toLowerCase()
      const normTarget = resolvedTarget.replaceAll('\\', '/')
      for (const item of PROTECTED_WRITE_FILES) {
        const matchedCase = dirs.some(dir => resolvedTarget === canonicalPath(path.join(dir, item.rel)).toLowerCase())
        if (matchedCase || normTarget.endsWith(`/${item.rel.toLowerCase()}`)) {
          return denyPolicy(item.code, item.reason)
        }
      }
    }
  }
  if (SHELL_TOOLS.has(toolName)) {
    const mutation = shellMutationOf(normalizeShellCommand(argCommandOf(args)), shellBaseDir, dirs)
    if (mutation) return denyPolicy(mutation.code, mutation.reason)
  }
  return null
}

/** Decide whether a `web_fetch` or `web_search` call is permitted by run posture and `research/plan.json`. */
export function webEgressDecision(scope: unknown, toolName: string, args: unknown = {}): PolicyDenyDecision | null {
  if (!WEB_TOOLS.has(toolName)) return null
  const { run, cases, unreadable } = scopeOf(scope)
  if (unreadable) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
      'web access denied: this workspace holds cases but its run set is unreadable, so no case approval can be proven',
    )
  }
  if (run === null) {
    // A workspace with cases has per-case approvals; a session that names no
    // case has nothing to approve against, so it cannot fetch (BUG-734). A
    // workspace with no case at all is not BizSim's to govern.
    if (cases.length === 0) return null
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_UNBOUND_CASE,
      `web access denied: the session is not bound to a case and this workspace governs ${cases.length} case(s); bind the session first`,
    )
  }
  const runDir = run

  const ledgerRes = readJsonObject(runDir, 'basis/sources.json')
  if (ledgerRes.status === 'escaped' || ledgerRes.status === 'corrupt') {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_LEDGER_UNREADABLE,
      `web access denied: the source ledger is unreadable (${errorMessageOf(ledgerRes.error) || ledgerRes.status})`,
    )
  }
  const ledgerSources: unknown[] | null = ledgerRes.ok && Array.isArray(ledgerRes.value.sources) ? ledgerRes.value.sources : null
  const blocked = ledgerSources?.find(src => isRecord(src) && (src.sensitivity === 'restricted' || src.sensitivity === 'secret'))
  if (isRecord(blocked)) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_SENSITIVE_SOURCE,
      `web access denied: ${asText(blocked.source_id, 'a source')} is ${asText(blocked.sensitivity)}; remove/exclude it or start a new run`,
    )
  }

  const stateRes = readJsonObject(runDir, 'state.json')
  if (stateRes.status === 'escaped' || stateRes.status === 'corrupt') {
    return denyPolicy(BIZSIM_ERROR_CODES.WEB_STATE_UNREADABLE, `web access denied: state.json is ${stateRes.status}`)
  }
  if (!stateRes.ok) return null
  const state = stateRes.value
  if (typeof state.run_schema_version !== 'number' || !Number.isInteger(state.run_schema_version) || state.run_schema_version < 2) {
    return null
  }

  const evidencePosture = readEvidencePosture(runDir)
  if (evidencePosture.status === 'unreadable') {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_POSTURE_UNREADABLE,
      `web access denied: ${evidencePosture.error}`,
    )
  }
  if (evidencePosture.evidence === 'bp_only') {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_BP_ONLY,
      'web access denied: frame/GOAL.md declares evidence: bp_only; external research is disallowed in this run',
    )
  }

  if (!ledgerRes.ok) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_V2_LEDGER_UNREADABLE,
      `web access denied: the v2+ source ledger is unreadable (${errorMessageOf(ledgerRes.error)})`,
    )
  }
  if (!ledgerSources) {
    return denyPolicy(BIZSIM_ERROR_CODES.WEB_V2_LEDGER_INVALID, 'web access denied: the v2+ source ledger has no sources array')
  }
  if (toolName === 'web_search') {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_SEARCH_DENIED,
      'web access denied: governed research v1 is fetch-only; add exact URLs to research/plan.json',
    )
  }
  if (typeof state.phase === 'string' && FROZEN_PHASES.includes(state.phase)) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_PHASE_FROZEN,
      `web access denied: the research batch is frozen at ${state.phase}; no fetch after H1`,
    )
  }

  const planRes = readJsonObject(runDir, 'research/plan.json')
  if (!planRes.ok) {
    if (planRes.status === 'absent') {
      return denyPolicy(
        BIZSIM_ERROR_CODES.WEB_PLAN_ABSENT,
        'web access denied: no approved research plan; run bsim research plan|approve first',
      )
    }
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_PLAN_UNREADABLE,
      `web access denied: research plan is unreadable (${errorMessageOf(planRes.error)})`,
    )
  }
  const plan = planRes.value
  if (plan.status !== 'approved') {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_PLAN_UNAPPROVED,
      `web access denied: research plan is ${asText(plan.status, 'unapproved')}, not approved`,
    )
  }
  // The approval is a human decision, so the ledger owns it; the plan file only
  // mirrors it. An approved status written by anything else cannot unlock web.
  const approval = researchApprovalOf(runDir, plan)
  if (!approval.approved) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WEB_PLAN_UNRECORDED,
      `web access denied: research/plan.json claims approval but ${approval.reason}; run bsim research approve`,
    )
  }
  const url = isRecord(args) && typeof args.url === 'string' ? args.url : null
  if (!url) return denyPolicy(BIZSIM_ERROR_CODES.WEB_URL_MISSING, 'web access denied: web_fetch has no URL')
  if (!Array.isArray(plan.urls)) {
    return denyPolicy(BIZSIM_ERROR_CODES.WEB_PLAN_URLS_INVALID, 'web access denied: research plan urls must be an array')
  }
  const planUrls: unknown[] = plan.urls
  if (planUrls.some(entry => !isRecord(entry))) {
    return denyPolicy(BIZSIM_ERROR_CODES.WEB_PLAN_ENTRY_INVALID, 'web access denied: research plan urls must contain objects')
  }
  const allowed = planUrls.some(entry => isRecord(entry) && entry.url === url)
  if (!allowed) {
    return denyPolicy(BIZSIM_ERROR_CODES.WEB_URL_NOT_APPROVED, `web access denied: ${url} is not in the approved research plan`)
  }
  return null
}

type ReservedCheckpointKind = 'h0_frame' | 'basis_authorize' | 'h1_candidates' | 'h1_route' | 'h2_disposition'

function reservedCheckpointKind(id: string): ReservedCheckpointKind | null {
  if (id === 'h0_frame' || id.startsWith('h0_frame')) return 'h0_frame'
  if (id === 'basis_authorize' || id.startsWith('basis_authorize')) return 'basis_authorize'
  if (id.startsWith('h1_')) return id.includes('candidate') ? 'h1_candidates' : 'h1_route'
  if (id === 'h2_disposition' || id.startsWith('h2_disposition')) return 'h2_disposition'
  return null
}

function classifyAskOptionText(raw: string): 'adopt' | 'non_adopt' | 'unknown' {
  const text = raw.trim().replace(/\b(?:no|without|w\/o)\s+(?:revision|revise|revisions|amend(?:ment|ments)?)(?:\s+needed)?\b/gi, '')
  if (/\b(?:revise|revision|amend)\b|修订后采纳|修订/i.test(text)) return 'non_adopt'
  if (/^(?:\d+[.)]\s*)?(?:(?:choose an alternative|alternative|reject|stop)\b|选替代|拒绝|停)/i.test(text)) return 'non_adopt'
  if (/\badopt\b|采纳/i.test(text)) return 'adopt'
  return 'unknown'
}

function questionOffersAdopt(question: Record<string, unknown>): boolean {
  const options = question.options
  if (!Array.isArray(options) || options.length === 0) return true
  return options.some((opt) => {
    if (typeof opt === 'string') return classifyAskOptionText(opt) === 'adopt'
    if (!isRecord(opt)) return true
    const val = asText(opt.value).toLowerCase()
    const proto = asText(opt.protocol_option).toLowerCase()
    if (val === 'adopt' || proto === 'adopt') return true
    return classifyAskOptionText(asText(opt.label)) === 'adopt'
  })
}

/** Run the H2 adopt guard, converting an unexpected guard read into a refusal. */
export function h2AdoptGuardReason(runDir: string, state: Record<string, unknown>): string | null {
  try {
    return adoptionGuardsRejection(runDir, state)
  } catch (error) {
    return `checkpoint ask denied: cannot verify adoption guards (${errorMessageOf(error)})`
  }
}

function validateBoundCheckpointQuestion(
  runDir: string,
  state: Record<string, unknown>,
  kind: ReservedCheckpointKind,
  question: Record<string, unknown>,
): string | null {
  const phase = typeof state.phase === 'string' ? state.phase : undefined
  const status = typeof state.status === 'string' ? state.status : undefined
  const runType = typeof state.run_type === 'string' ? state.run_type : undefined
  const rejState = { phase, status, run_type: runType }
  if (kind === 'h0_frame') return decisionRejection(runDir, rejState, 'frame_run', 'confirm')
  if (kind === 'basis_authorize') return decisionRejection(runDir, rejState, 'basis_authorize', 'approve')
  if (kind === 'h1_candidates') {
    if (runType !== 'decision_review') return 'candidate selection is only valid on decision_review runs'
    return decisionRejection(runDir, rejState, 'candidate_selection', 'select')
  }
  if (kind === 'h1_route') {
    const routeErr = decisionRejection(runDir, rejState, 'review_route', 'finalize')
    if (routeErr === null) return null
    const selErr = decisionRejection(runDir, rejState, 'candidate_selection', 'select')
    return selErr === null ? null : routeErr
  }
  const dispErr = decisionRejection(runDir, rejState, 'candidate_disposition', 'revise')
  if (dispErr) return dispErr
  if (questionOffersAdopt(question)) return h2AdoptGuardReason(runDir, state)
  return null
}

/**
 * Guard reserved human checkpoint IDs (`h0_frame`, `basis_authorize`, `h1_*`,
 * `h2_disposition`) against out-of-state calls, blocked runs, pending feedback
 * block requests, and unverified `h2_disposition` `adopt` guards.
 */
export function checkpointAskDecision(scope: unknown, toolName: string, args: unknown = {}): PolicyDenyDecision | null {
  if (toolName !== 'ask_user_question') return null
  const rawQuestions = isRecord(args) && Array.isArray(args.questions) ? args.questions : []
  const reserved = rawQuestions
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((question) => {
      const id = typeof question.id === 'string' ? question.id.trim().toLowerCase() : ''
      const kind = reservedCheckpointKind(id)
      return kind ? { id, kind, question } : null
    })
    .filter((item): item is { id: string; kind: ReservedCheckpointKind; question: Record<string, unknown> } => item !== null)
  if (reserved.length === 0) return null

  const { run, unreadable } = scopeOf(scope)
  if (unreadable) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
      'checkpoint ask denied: this workspace holds cases but its run set is unreadable',
    )
  }
  if (run === null) {
    const postH0 = reserved.find(item => item.kind !== 'h0_frame')
    if (!postH0) return null
    return denyPolicy(
      BIZSIM_ERROR_CODES.CHECKPOINT_ASK_GUARD_DENIED,
      `checkpoint ask denied: ${postH0.id} requires an active bound case session`,
    )
  }

  const stateRes = readJsonObject(run, 'state.json')
  if (!stateRes.ok) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.CHECKPOINT_ASK_GUARD_DENIED,
      `checkpoint ask denied: state.json is ${stateRes.status} (${errorMessageOf(stateRes.error)})`,
    )
  }
  let blockReq: string | null = null
  const feedbackProblems: string[] = []
  try {
    blockReq = pendingBlockRequest(run, feedbackProblems)
  } catch (error) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.CHECKPOINT_ASK_GUARD_DENIED,
      `checkpoint ask denied: human/FEEDBACK.md is unreadable (${errorMessageOf(error)})`,
    )
  }
  if (feedbackProblems.length > 0) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.CHECKPOINT_ASK_GUARD_DENIED,
      `checkpoint ask denied: ${feedbackProblems[0]}`,
    )
  }
  if (blockReq) {
    return denyPolicy(
      BIZSIM_ERROR_CODES.CHECKPOINT_ASK_GUARD_DENIED,
      `checkpoint ask denied: a human block request is pending (${blockReq}); resolve block_disposition first`,
    )
  }
  for (const item of reserved) {
    const err = validateBoundCheckpointQuestion(run, stateRes.value, item.kind, item.question)
    if (err) {
      const msg = err.startsWith('checkpoint ask denied:') ? err : `checkpoint ask denied (${item.id}): ${err}`
      return denyPolicy(BIZSIM_ERROR_CODES.CHECKPOINT_ASK_GUARD_DENIED, msg)
    }
  }
  return null
}
