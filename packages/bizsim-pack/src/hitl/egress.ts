import path from 'node:path'
import { SHELL_TOOLS, WRITE_TOOLS, argCommandOf, argPathOf } from '../host/trace-log.ts'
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
  runDir: unknown,
  toolName: string,
  args: unknown = {},
  options: { readonly cwd?: string | null | undefined } = {},
): PolicyDenyDecision | null {
  if (!SHELL_TOOLS.has(toolName)) return null
  const blocked = restrictedSourceOf(runDir)
  if (!blocked || typeof runDir !== 'string') return null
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

const PROTECTED_WRITE_FILES = [
  {
    rel: 'human/ANSWERS.json',
    code: BIZSIM_ERROR_CODES.HITL_WRITE_DENIED,
    reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be written by agents',
  },
  {
    rel: 'bin/bsim',
    code: BIZSIM_ERROR_CODES.CLI_WRAPPER_WRITE_DENIED,
    reason: 'CLI wrapper write denied: bin/bsim is pack-owned and cannot be written by agents',
  },
  {
    rel: 'bin/bsim.mjs',
    code: BIZSIM_ERROR_CODES.CLI_WRAPPER_WRITE_DENIED,
    reason: 'CLI wrapper write denied: bin/bsim.mjs is pack-owned and cannot be written by agents',
  },
  {
    rel: 'bin/bsim.cmd',
    code: BIZSIM_ERROR_CODES.CLI_WRAPPER_WRITE_DENIED,
    reason: 'CLI wrapper write denied: bin/bsim.cmd is pack-owned and cannot be written by agents',
  },
] as const
const READ_ONLY_SHELL_RE = /^\s*(?:cat|head|tail|less|more|grep|rg|wc|ls|stat|file)\b[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*$/
const BIN_BSIM_RE = '\\bbin\\/bsim(?:\\.mjs|\\.cmd)?\\b'
const BIN_BSIM_MUTATION_RE = new RegExp(
  [
    `(?:>>?|<<)\\s*["']?[^\\n;&|\`]*?${BIN_BSIM_RE}`,
    '\\b(?:tee|cp|mv|rm|ln|install|dd|truncate|chmod|chown|'
      + `Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\\b[^\\n;&|\`]*?${BIN_BSIM_RE}`,
    `\\bsed\\s+(?:-[a-z]*i|--in-place)\\b[^\\n;&|\`]*?${BIN_BSIM_RE}`,
    `\\b(?:python\\d*|perl|ruby|php)\\b[^\\n]*?${BIN_BSIM_RE}`,
    `\\bnode\\s+(?:[^\\n]*\\s)?(?:-e|--eval|-p|--print|--input-type)\\b[^\\n]*?${BIN_BSIM_RE}`,
  ].join('|'),
  'i',
)

function normalizeShellCommand(command: string): string {
  return command
    .replaceAll('\\', '/')
    .replace(/\/(?:\.\/)+/g, '/')
    .replace(/\/{2,}/g, '/')
}

/**
 * Guard `human/ANSWERS.json` and `bin/bsim*` from agent writes so the model
 * cannot forge operator HITL approvals or replace the restricted case CLI.
 */
export function answersWriteDecision(
  runDir: unknown,
  toolName: string,
  args: unknown = {},
  options: { readonly cwd?: string | null | undefined } = {},
): PolicyDenyDecision | null {
  if (typeof runDir !== 'string' || runDir.trim() === '') return null
  const baseDir = typeof options.cwd === 'string' && options.cwd.trim() !== '' ? options.cwd : runDir
  const argRec = isRecord(args) ? args : null
  if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && argRec?.command !== 'view')) {
    const target = argPathOf(args)
    if (target) {
      const resolvedTarget = canonicalPath(path.resolve(baseDir, expandHome(target))).toLowerCase()
      for (const item of PROTECTED_WRITE_FILES) {
        if (resolvedTarget === canonicalPath(path.join(runDir, item.rel)).toLowerCase()) {
          return denyPolicy(item.code, item.reason)
        }
      }
    }
  }
  if (SHELL_TOOLS.has(toolName)) {
    const rawCommand = argCommandOf(args)
    const normalized = normalizeShellCommand(rawCommand)
    if (/\banswers\.json\b/i.test(normalized) && !READ_ONLY_SHELL_RE.test(rawCommand)) {
      return denyPolicy(
        BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
        'HITL write denied: human/ANSWERS.json is human-owned and cannot be modified by shell tools',
      )
    }
    if (BIN_BSIM_MUTATION_RE.test(normalized)) {
      return denyPolicy(
        BIZSIM_ERROR_CODES.CLI_WRAPPER_SHELL_WRITE_DENIED,
        'CLI wrapper write denied: bin/bsim* is pack-owned and cannot be modified by shell tools',
      )
    }
  }
  return null
}

/** Decide whether a `web_fetch` or `web_search` call is permitted by run posture and `research/plan.json`. */
export function webEgressDecision(runDir: unknown, toolName: string, args: unknown = {}): PolicyDenyDecision | null {
  if (!WEB_TOOLS.has(toolName)) return null
  if (typeof runDir !== 'string' || runDir.trim() === '') return null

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
