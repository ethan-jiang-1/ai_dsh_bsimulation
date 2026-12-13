import path from 'node:path'
import { SHELL_TOOLS, WRITE_TOOLS, argCommandOf, argPathsOf } from '../host/trace-log.ts'
import { researchApprovalOf } from '../lib/research.ts'
import { plainOperands, redirectTargets, shellPipelines, shellStatements } from '../lib/shell.ts'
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
  const sources: unknown[] = Array.isArray(res.value.sources) ? res.value.sources : []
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
  const blocked = restrictedSourceOf(runDir)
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
  'test', '[', 'find', 'dirname', 'basename', 'realpath', 'readlink', 'cd', 'pushd', 'popd',
])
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
/** Prefixes that wrap a command without changing what it runs. */
const WRAPPER_PREFIXES = new Set(['env', 'command', 'builtin', 'exec', 'sudo', 'time', 'nohup', 'nice', 'ionice'])
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/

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
/** The case CLI is the governed writer: running it is allowed even though its path is protected. */
const CASE_CLI_BASENAMES = new Set(['bsim', 'bsim.mjs', 'bsim.cmd'])

/** Remove `$(…)` and `` `…` `` bodies from a statement and return them as separate commands. */
function nestedShellBodies(command: string): string[] {
  const bodies: string[] = []
  const patterns = [/\$\(([^()]*)\)/g, /`([^`]*)`/g]
  for (const pattern of patterns) {
    for (const match of command.matchAll(pattern)) {
      if (match[1]) bodies.push(match[1])
    }
  }
  return bodies
}

/** A shell wrapper's script argument (`sh -c '<script>'` and its flag variants). */
function wrappedShellScript(words: readonly string[]): string | null {
  if (!SHELLS.has((words[0] ?? '').toLowerCase().replace(/^.*\//, ''))) return null
  for (let index = 1; index < words.length - 1; index += 1) {
    if (/^-[a-z]*c$/i.test(words[index] ?? '') || /^-command$/i.test(words[index] ?? '')) {
      return words[index + 1] ?? null
    }
  }
  return null
}

/** The `-t`/`--target-directory` value of a copy-like command, in any spelling. */
function targetDirectoryOf(args: readonly string[]): string {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''
    if (arg === '--target-directory' || arg === '--target-directory=') return args[index + 1] ?? ''
    if (arg.startsWith('--target-directory=')) return arg.slice('--target-directory='.length)
    if (/^-[a-zA-Z]*t$/.test(arg)) return args[index + 1] ?? ''
    if (/^-[a-zA-Z]*t./.test(arg) && !arg.startsWith('--')) return arg.slice(arg.indexOf('t') + 1)
  }
  return ''
}

/** True when a path names a protected file, or sits in a protected directory. */
function destinationNamesProtected(target: string): boolean {
  const normalized = target.replaceAll('\\', '/').toLowerCase().replace(/^\.\//, '')
  // `cp -a /tmp/evil/. bin/` writes *into* the protected directory.
  const dirTarget = normalized.replace(/\/+$/, '').replace(/\/\.$/, '')
  for (const dir of PROTECTED_DIRS) {
    if (dirTarget === dir || dirTarget.endsWith(`/${dir}`)) return true
  }
  for (const entry of PROTECTED_WRITE_FILES) {
    const rel = entry.rel.toLowerCase()
    if (normalized === rel) return true
    if (normalized.endsWith(`/${path.basename(rel)}`) && PROTECTED_DIRS.includes(path.dirname(rel))) {
      const parent = normalized.slice(0, -path.basename(rel).length - 1)
      if (PROTECTED_DIRS.some(dir => parent === dir || parent.endsWith(`/${dir}`))) return true
    }
  }
  return false
}

/** The output target a read-only head writes, or null when it writes none. */
function outputTargetOf(head: string, args: readonly string[], words: readonly string[]): string | null {
  const text = words.join(' ')
  if (head === 'sed') {
    // The `w`/`W` command writes a file from the script in any address form:
    // `1w out`, `$w out`, `/x/!w out`, `1,2!w out`, `{w out}`, `s///w out`, and
    // `sed -e 'w out'`. Only a non-word character may precede it.
    const script = args.join(' ')
    const match = /(?:^|[^A-Za-z_\\])(?:w|W)\s+(\S+)/.exec(script) ?? /\/(?:w|W)\s+(\S+)/.exec(text)
    return match?.[1] ?? null
  }
  if (head === 'tree') {
    const index = args.indexOf('-o')
    return index >= 0 ? (args[index + 1] ?? null) : null
  }
  if (head === 'git') {
    const flag = args.find(arg => arg.startsWith('--output'))
    if (!flag) return null
    return flag.includes('=') ? flag.slice(flag.indexOf('=') + 1) : (args[args.indexOf(flag) + 1] ?? null)
  }
  if (head === 'xxd') {
    // `-` is the stdin placeholder, not a flag: `xxd -r -p - out` still names out.
    const operands = args.filter(arg => arg === '-' || !arg.startsWith('-'))
    const out = operands[1] ?? ''
    return args.some(arg => arg.startsWith('-r')) && out !== '' && out !== '-' ? out : null
  }
  return null
}

/** Drop env assignments and command wrappers so the real head is visible. */
function statementHead(words: readonly string[]): { head: string; args: readonly string[] } {
  let index = 0
  while (index < words.length && (ASSIGNMENT.test(words[index] ?? '') || WRAPPER_PREFIXES.has((words[index] ?? '').toLowerCase()))) {
    index += 1
  }
  const head = (words[index] ?? '').toLowerCase().replace(/^.*\//, '')
  return { head, args: words.slice(index + 1) }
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
    '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace)',
    '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*[\\u0027"][wax]|[\\u0027"][^\\u0027"]*[>])',
    '|copyFile(?:Sync)?|createWriteStream|truncateSync',
    '|(?:^|[^0-9&])>>?\\s',
  ].join(''),
)

/** Where a statement's mention of a protected path lands. */
type MutationVerdict = 'read' | 'write' | 'unknown'

/** True when a redirect target (not its source) names a protected path. */
/** True when one statement's redirect target names a protected path. */
function redirectWritesProtected(words: readonly string[]): boolean {
  return redirectTargets(words).some(target => mentionsProtectedPath(target))
}

const SOURCE_ONLY_HEADS = new Set(['cp', 'dd'])
/** Heads whose protected operand is destroyed or replaced even when it is not the target. */
const DESTRUCTIVE_HEADS = new Set(['mv', 'ln', 'rm', 'rmdir', 'unlink', 'truncate', 'chmod', 'chown', 'install', 'rsync', 'xargs', 'find', 'tar', 'unzip', 'patch', 'ed'])
const INTERPRETER_HEADS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])

/**
 * Classify one statement that names a protected path.
 *
 * `read` is granted only for a shape this file can justify (a read-only head, a
 * copy whose protected operand is the source, `dd if=`, an in-place-less
 * editor, a redirected-in `tee`, or an interpreter with no write primitive).
 * Everything else is `unknown`, which the caller denies: the fence must not
 * depend on having enumerated every writer.
 */
/** The case CLI's human-approval writer is closed to agents; other subcommands are governed. */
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
function editorVerdict(head: string, args: readonly string[], text: string, words: readonly string[]): MutationVerdict {
  if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))) return 'write'
  // A `sed` script can write a file without `-i`: `s///w out`, `1w out`.
  const output = outputTargetOf(head, args, words)
  if (output !== null && mentionsProtectedPath(output)) return 'write'
  if (head !== 'sed' && args.some(arg => /^-[a-zA-Z]*[eE]$/.test(arg))) {
    if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
    return plainOperands(args).some(operand => mentionsProtectedPath(operand)) ? 'write' : 'read'
  }
  return 'read'
}

/** `cp`/`dd`: a protected source is a read, a protected destination or target directory is a write. */
function copyVerdict(args: readonly string[]): MutationVerdict {
  const operands = plainOperands(args)
  const ofTarget = operands.find(arg => arg.startsWith('of='))?.slice(3) ?? ''
  if (ofTarget !== '' && mentionsProtectedPath(ofTarget)) return 'write'
  const explicitDir = targetDirectoryOf(args)
  if (explicitDir !== '') {
    // `cp -t <dir> <src>...`: the target directory holds the destination and
    // every other operand is a source, so a protected operand is a copy out.
    return mentionsProtectedPath(explicitDir) ? 'write' : 'read'
  }
  const destination = [...operands].reverse().find(arg => !arg.startsWith('if=') && !arg.startsWith('-'))
  // `cp <protected> /tmp/plan.json` is a copy out (the name survives, the parent
  // changes); only a destination inside a protected directory — or with no
  // parent at all — writes the protected file.
  if (destination !== undefined && destinationNamesProtected(destination)) return 'write'
  return 'read'
}

/** An interpreter: a write primitive writes; the case CLI stays the CLI; `-m`/`-c` operands are data. */
function interpreterVerdict(args: readonly string[], text: string): MutationVerdict {
  if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
  const operands = plainOperands(args)
  const script = operands[0] ?? ''
  if (CASE_CLI_BASENAMES.has(script.toLowerCase().replace(/^.*\//, ''))) return caseCliVerdict(operands.slice(1))
  // An inline script is arbitrary code, so it cannot be granted `read` just
  // because it holds no enumerated primitive; `-m <module>` stays a read
  // (`python3 -m json.tool <plan>`), and a script file's operands are judged.
  if (args.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))) return 'write'
  if (args.some(arg => /^-(?:m)$/.test(arg))) return 'read'
  return operands.some(operand => mentionsProtectedPath(operand)) ? 'write' : 'read'
}

function classifyStatement(words: readonly string[]): MutationVerdict {
  const { head, args } = statementHead(words)
  const text = words.join(' ')
  if (redirectWritesProtected(words)) return 'write'
  if (CASE_CLI_BASENAMES.has(head)) return caseCliVerdict(args)
  if (head === 'git') {
    const sub = gitSubcommand(args)
    if (!READ_ONLY_GIT.has(sub)) return 'unknown'
    const target = outputTargetOf(head, args, words)
    return target !== null && mentionsProtectedPath(target) ? 'write' : 'read'
  }
  if (READ_ONLY_COMMANDS.has(head)) {
    if (head === 'find') return findVerdict(args)
    // `rg --pre <program>` executes an arbitrary program.
    if (head === 'rg' && args.some(arg => arg === '--pre' || arg.startsWith('--pre=') || arg === '--pre-glob')) return 'unknown'
    // Several "read" commands can be pointed at an output file: `sed … w file`,
    // `tree -o file`, `git … --output=file`, `xxd -r in out`. A statement that
    // names a protected path is a write then, whatever the head is.
    const target = outputTargetOf(head, args, words)
    return target !== null && mentionsProtectedPath(target) ? 'write' : 'read'
  }
  if (DESTRUCTIVE_HEADS.has(head)) return 'write'
  if (head === 'sed' || head === 'perl' || head === 'ruby') return editorVerdict(head, args, text, words)
  if (SOURCE_ONLY_HEADS.has(head)) return copyVerdict(args)
  if (head === 'tee') return plainOperands(args).some(operand => mentionsProtectedPath(operand)) ? 'write' : 'read'
  if (INTERPRETER_HEADS.has(head)) return interpreterVerdict(args, text)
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
    .replace(/[*?[\]{}]/g, '')
    .replace(/\$\{?[A-Za-z_][A-Za-z0-9_]*(?::[-=?][^}]*)?\}?/g, '')
}

/**
 * True when a token the matcher cannot resolve could still name a protected file.
 *
 * A glob that keeps enough of the name (`hum` + `ANSWERS.jso`) still proves it
 * targets `ANSWERS.json`; `work/tmp-*`, `scripts/` plus `*.sh`, and `work/` keep nothing
 * protected, so ordinary local work is not refused. A target with no literal left
 * at all (`$D/$F`) is opaque and fails closed (BUG-752).
 */
function namesProtectedFragment(word: string): boolean {
  const probe = expansionProbe(word)
  if (probe.trim() === '' || probe.trim() === '/') return true
  const last = probe.split('/').filter(segment => segment !== '').pop() ?? ''
  if (last === '') return true
  return PROTECTED_BASENAMES.some(name => name.startsWith(last) || last.startsWith(name.replace(/\.[^.]+$/, '')))
}

function writesUnresolvableTarget(statement: readonly string[]): boolean {
  if (redirectTargets(statement).some(target => namesProtectedFragment(target))) return true
  const { head, args } = statementHead(statement)
  if (!DESTRUCTIVE_HEADS.has(head) && head !== 'tee' && head !== 'dd') return false
  return plainOperands(args).some(operand => namesProtectedFragment(operand))
}

function statementTouchesProtected(statement: readonly string[]): boolean {
  // A statement whose only mention is a `<` redirect source is a read, not a
  // write: drop the source operand before asking whether it names a target.
  const withoutSources = statement.filter((word, index) => {
    if (!/^<?$/.test(word) && !/^\d*<$/.test(word)) return true
    return index < 0
  })
  if (writesUnresolvableTarget(statement) && classifyStatement(withoutSources) !== 'read') return true
  const mentions = mentionsProtectedPath(statement.join(' '))
    || mentionsProtectedPath(withoutSources.join(' '))
  if (!mentions) return false
  if (classifyStatement(statement) === 'read') return false
  // Re-classify with `<` sources removed: `xxd -r -p < plan` reads stdin.
  return classifyStatement(withoutSources) !== 'read'
}

function shellCommandTouchesProtected(command: string, depth = 0): boolean {
  if (depth > 3) return true
  // `>|` is a clobber redirect; normalise it so the tokenizer cannot split it
  // into a redirect and a bare word.
  const normalized = command.replace(/>\|/g, '>')
  for (const body of nestedShellBodies(normalized)) {
    if (shellCommandTouchesProtected(body, depth + 1)) return true
  }
  const statements = shellStatements(normalized)
  for (const statement of statements) {
    const script = wrappedShellScript(statement)
    if (script !== null && shellCommandTouchesProtected(script, depth + 1)) return true
    if (statementTouchesProtected(statement)) return true
  }
  // A pipeline hands the path to a consumer in another stage
  // (`ls human/ANSWERS.json | xargs rm`): a stage that names a protected path
  // feeding a stage that consumes stdin destructively is refused.
  const stages = shellPipelines(normalized)
  if (stages.length > 1) {
    const namesProtected = stages.some(stage => mentionsProtectedPath(stage))
    const destructiveStage = stages.some((stage) => {
      const [first] = shellStatements(stage)
      const { head } = statementHead(first ?? [])
      return head === 'xargs' || head === 'rm' || head === 'tee' || head === 'sed' || head === 'sh' || head === 'bash'
    })
    if (namesProtected && destructiveStage) return true
  }
  return false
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
  for (const statement of shellStatements(command)) {
    const text = statement.join(' ').toLowerCase()
    if (!HOME_ASSIGNMENT.test(text)) continue
    const names = statement.map(word => word.replace(/^.*[/\\]/, '').toLowerCase().replace(/=.*$/, ''))
    if (names.some(name => CASE_CLI_BASENAMES.has(name))) return true
  }
  return false
}

/** The deny a shell call earns, in the protected list's order. */
function shellMutationOf(command: string): { readonly code: string; readonly reason: string } | null {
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
  if (!shellCommandTouchesProtected(command)) return null
  if (/\bbsim(?:\.mjs)?\b[^;&|\n]*\bresearch\s+approve\b/.test(lower)) {
    return {
      code: BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
      reason: 'HITL write denied: research approval is a human decision; an agent may run bsim research plan, not approve',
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
    .replaceAll('\\', '/')
    .replace(/\/(?:\.\/)+/g, '/')
    .replace(/\/{2,}/g, '/')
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
  if (unreadable && typeof workspace === 'string') {
    // The workspace holds cases we could not list: a write under its run set
    // cannot be attributed, so it fails closed like the egress fences (BUG-734).
    const base = typeof options.cwd === 'string' && options.cwd.trim() !== '' ? options.cwd : (run ?? workspace)
    const runsRoot = canonicalPath(path.join(workspace, 'runs')).toLowerCase()
    if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && isRecord(args) && args.command !== 'view')) {
      for (const rawTarget of argPathsOf(toolName, args)) {
        const resolved = canonicalPath(path.resolve(base, expandHome(rawTarget))).toLowerCase()
        if (resolved === runsRoot || resolved.startsWith(`${runsRoot}${path.sep.toLowerCase()}`)) {
          return denyPolicy(
            BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
            `write denied: ${rawTarget} is inside an unreadable case run set, so its owner cannot be proven`,
          )
        }
      }
    }
  }
  if (dirs.length === 0) return null
  const baseDir = typeof options.cwd === 'string' && options.cwd.trim() !== ''
    ? options.cwd
    : (run ?? dirs[0] ?? '')
  const argRec = isRecord(args) ? args : null
  if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && argRec?.command !== 'view')) {
    for (const rawTarget of argPathsOf(toolName, args)) {
      const resolvedTarget = canonicalPath(path.resolve(baseDir, expandHome(rawTarget))).toLowerCase()
      for (const dir of dirs) {
        for (const item of PROTECTED_WRITE_FILES) {
          if (resolvedTarget === canonicalPath(path.join(dir, item.rel)).toLowerCase()) {
            return denyPolicy(item.code, item.reason)
          }
        }
      }
    }
  }
  if (SHELL_TOOLS.has(toolName)) {
    const mutation = shellMutationOf(normalizeShellCommand(argCommandOf(args)))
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
      'BIZSIM_WEB_LEDGER_UNREADABLE',
      `web access denied: the source ledger is unreadable (${errorMessageOf(ledgerRes.error) || ledgerRes.status})`,
    )
  }
  const ledgerSources: unknown[] | null = ledgerRes.ok && Array.isArray(ledgerRes.value.sources) ? ledgerRes.value.sources : null
  const blocked = ledgerSources?.find(src => isRecord(src) && (src.sensitivity === 'restricted' || src.sensitivity === 'secret'))
  if (isRecord(blocked)) {
    return denyPolicy(
      'BIZSIM_WEB_SENSITIVE_SOURCE',
      `web access denied: ${asText(blocked.source_id, 'a source')} is ${asText(blocked.sensitivity)}; remove/exclude it or start a new run`,
    )
  }

  const stateRes = readJsonObject(runDir, 'state.json')
  if (stateRes.status === 'escaped' || stateRes.status === 'corrupt') {
    return denyPolicy('BIZSIM_WEB_STATE_UNREADABLE', `web access denied: state.json is ${stateRes.status}`)
  }
  if (!stateRes.ok) return null
  const state = stateRes.value
  if (typeof state.run_schema_version !== 'number' || !Number.isInteger(state.run_schema_version) || state.run_schema_version < 2) {
    return null
  }

  if (!ledgerRes.ok) {
    return denyPolicy(
      'BIZSIM_WEB_V2_LEDGER_UNREADABLE',
      `web access denied: the v2+ source ledger is unreadable (${errorMessageOf(ledgerRes.error)})`,
    )
  }
  if (!ledgerSources) {
    return denyPolicy('BIZSIM_WEB_V2_LEDGER_INVALID', 'web access denied: the v2+ source ledger has no sources array')
  }
  if (toolName === 'web_search') {
    return denyPolicy(
      'BIZSIM_WEB_SEARCH_DENIED',
      'web access denied: governed research v1 is fetch-only; add exact URLs to research/plan.json',
    )
  }
  if (typeof state.phase === 'string' && FROZEN_PHASES.includes(state.phase)) {
    return denyPolicy(
      'BIZSIM_WEB_PHASE_FROZEN',
      `web access denied: the research batch is frozen at ${state.phase}; no fetch after H1`,
    )
  }

  const planRes = readJsonObject(runDir, 'research/plan.json')
  if (!planRes.ok) {
    if (planRes.status === 'absent') {
      return denyPolicy(
        'BIZSIM_WEB_PLAN_ABSENT',
        'web access denied: no approved research plan; run bsim research plan|approve first',
      )
    }
    return denyPolicy(
      'BIZSIM_WEB_PLAN_UNREADABLE',
      `web access denied: research plan is unreadable (${errorMessageOf(planRes.error)})`,
    )
  }
  const plan = planRes.value
  if (plan.status !== 'approved') {
    return denyPolicy(
      'BIZSIM_WEB_PLAN_UNAPPROVED',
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
  if (!url) return denyPolicy('BIZSIM_WEB_URL_MISSING', 'web access denied: web_fetch has no URL')
  if (!Array.isArray(plan.urls)) {
    return denyPolicy('BIZSIM_WEB_PLAN_URLS_INVALID', 'web access denied: research plan urls must be an array')
  }
  const planUrls: unknown[] = plan.urls
  if (planUrls.some(entry => !isRecord(entry))) {
    return denyPolicy('BIZSIM_WEB_PLAN_ENTRY_INVALID', 'web access denied: research plan urls must contain objects')
  }
  const allowed = planUrls.some(entry => isRecord(entry) && entry.url === url)
  if (!allowed) {
    return denyPolicy('BIZSIM_WEB_URL_NOT_APPROVED', `web access denied: ${url} is not in the approved research plan`)
  }
  return null
}
