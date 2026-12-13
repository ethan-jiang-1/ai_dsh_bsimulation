import path from 'node:path'
import { SHELL_TOOLS, WRITE_TOOLS, argCommandOf, argPathsOf } from '../host/trace-log.ts'
import { researchApprovalOf } from '../lib/research.ts'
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

/**
 * One shell statement, tokenized: quotes removed, `;`/`&&`/`||`/`|`/newlines
 * split statements, and a redirect operator kept as its own token. The fence
 * asks "does this statement write the protected path?" of the tokens, so a
 * quoted operand, a trailing `2>&1`, or a comment cannot hide the target the
 * way a substring match could (BUG-732/733/734).
 */
function shellStatements(command: string): string[][] {
  const statements: string[][] = []
  let words: string[] = []
  let word = ''
  let quoted = false
  let quote = ''
  const endWord = (): void => {
    if (quoted || word !== '') words.push(word)
    word = ''
    quoted = false
  }
  const endStatement = (): void => {
    endWord()
    if (words.length > 0) statements.push(words)
    words = []
  }
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? ''
    if (quote !== '') {
      if (char === quote) quote = ''
      else word += char
      quoted = true
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      quoted = true
      continue
    }
    if (char === '\\' && index + 1 < command.length) {
      index += 1
      word += command[index] ?? ''
      continue
    }
    if (char === '\n' || char === ';' || char === '&' || char === '|') {
      const doubled = (char === '&' && command[index + 1] === '&') || (char === '|' && command[index + 1] === '|')
      if (doubled) index += 1
      endStatement()
      continue
    }
    if (/\s/.test(char)) {
      endWord()
      continue
    }
    word += char
  }
  endStatement()
  return statements
}

const REDIRECT_TOKEN = /^(\d*)(>>?|<)(.*)$/
const WRITE_PRIMITIVE = new RegExp(
  [
    'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
    '|write_text|write_bytes|json\\.dump',
    '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace)',
    '|open\\s*\\([^)]*[\'"][wax+]',
  ].join(''),
)
const COPY_COMMANDS = new Set(['cp', 'mv', 'ln', 'install', 'rsync'])
const OPERAND_COMMANDS = new Set([
  'rm', 'rmdir', 'unlink', 'truncate', 'chmod', 'chown', 'dd', 'tee', 'tee.exe',
  'set-content', 'add-content', 'out-file', 'new-item', 'move-item', 'copy-item', 'remove-item', 'clear-content',
])
const INTERPRETERS = new Set(['node', 'nodejs', 'python', 'python3', 'perl', 'ruby', 'php', 'deno'])
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])

/** True when one tokenized statement writes `target`. */
function statementWritesTarget(words: readonly string[], target: RegExp): boolean {
  // `> file`, `>> file`, `2> file`, `>file`, `2>&1` (a descriptor dup, not a file).
  for (let index = 0; index < words.length; index += 1) {
    const match = REDIRECT_TOKEN.exec(words[index] ?? '')
    if (!match) continue
    const inline = (match[3] ?? '').trim()
    if (inline !== '') {
      if (!inline.startsWith('&') && target.test(inline)) return true
      continue
    }
    const next = words[index + 1] ?? ''
    if (next !== '' && !next.startsWith('&') && target.test(next)) return true
  }
  const command = (words[0] ?? '').toLowerCase().replace(/^.*\//, '')
  const args = words.slice(1)
  const operands = args.filter(arg => !arg.startsWith('-') && !REDIRECT_TOKEN.test(arg))
  const commandText = words.join(' ')
  if (COPY_COMMANDS.has(command)) {
    const destination = [...args].reverse().find(arg => !arg.startsWith('-') && !REDIRECT_TOKEN.test(arg))
    return destination !== undefined && target.test(destination)
  }
  if (OPERAND_COMMANDS.has(command)) {
    return operands.some(operand => target.test(operand.replace(/^of=/, '')))
  }
  if (command === 'sed' || command === 'perl' || command === 'ruby') {
    const inPlace = args.some(arg => /^-[a-z]*i/.test(arg) || arg === '--in-place')
    if (!inPlace) return false
    const file = [...operands].reverse().find(operand => !/^s[^ ]*[A-Za-z]?$/.test(operand))
    return file !== undefined && target.test(file)
  }
  if (INTERPRETERS.has(command)) {
    return WRITE_PRIMITIVE.test(commandText) && target.test(commandText)
  }
  if (SHELLS.has(command)) {
    const scriptIndex = args.findIndex(arg => arg === '-c' || arg === '/c' || arg === '-command')
    const script = scriptIndex >= 0 ? args[scriptIndex + 1] ?? '' : ''
    return script !== '' && shellWritesTarget(script, target)
  }
  return false
}

/** True when any statement of `command` writes `target`. */
function shellWritesTarget(command: string, target: RegExp): boolean {
  return shellStatements(command).some(words => statementWritesTarget(words, target))
}

const SHELL_MUTATIONS: readonly { readonly pattern: RegExp; readonly code: string; readonly reason: string }[] =
  PROTECTED_WRITE_FILES.map(entry => ({
    pattern: new RegExp(entry.shellTarget, 'i'),
    code: entry.shellCode ?? entry.code,
    reason: entry.reason.replace('cannot be written by agents', 'cannot be modified by shell tools'),
  }))

/** The cases and bound case one pre-execute fence decision covers. */
export interface CaseFenceScope {
  /** The case the session resolves to, or null when no single case is its own. */
  readonly run: string | null
  /** Every valid case in the session's workspace. */
  readonly cases: readonly string[]
  /** True when the workspace exists but its run set could not be read. */
  readonly unreadable?: boolean | undefined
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
  const { run, cases } = scopeOf(scope)
  const dirs = cases.length > 0 ? cases : (run === null ? [] : [run])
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
    const command = normalizeShellCommand(argCommandOf(args))
    for (const mutation of SHELL_MUTATIONS) {
      if (shellWritesTarget(command, mutation.pattern)) return denyPolicy(mutation.code, mutation.reason)
    }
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
