import path from 'node:path';
import { SHELL_TOOLS, WRITE_TOOLS, argCommandOf, argPathOf } from '../host/trace-log.mjs';
import { RUN_CLI_SCRIPT, expectedRunCliMjs } from '../lib/init.mjs';
import { assertContainedPath, canonicalPath, packRoot } from '../lib/paths.ts';
import { caseFiles, readJsonObject } from '../lib/read.ts';
import { expandHome } from '../lib/setup-record.ts';

const WEB_TOOLS = new Set(['web_fetch', 'web_search']);
const FROZEN_PHASES = ['reviewed', 'candidates', 'validated', 'closed'];

function denyPolicy(code, reason) {
  return {
    kind: 'deny',
    reason,
    info: {
      name: 'BizSimPolicyError',
      code,
    },
  };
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
const SHELL_ALLOW = [
  /^(?:\.\/)?bin\/bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
  /^bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
  /^node[ \t]+(?:\.\/)?bin\/bsim\.mjs(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
];
const NODE_CLI_ALLOW = /^node[ \t]+((?![-])[A-Za-z0-9_.~/@:-]*\/scripts\/bsim\/cli\.mjs)(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/;
const SHELL_CHAIN = /[\u0000-\u0008\u000a-\u001f\u007f;|&`<>$]/;

function isCanonicalCaseWrapper(runDir, relPath, expectedText) {
  try {
    assertContainedPath(runDir, relPath, { rejectSymlinks: true });
    const files = caseFiles(runDir);
    if (!files.exists(relPath)) return false;
    return files.read(relPath) === expectedText;
  } catch (error) {
    if (error?.name === 'GrammarError'
      || ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'].includes(error?.code)) {
      return false;
    }
    throw error;
  }
}

function isAllowedShellCli(runDir, command) {
  if (/^(?:\.\/)?bin\/bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/.test(command)) {
    return isCanonicalCaseWrapper(runDir, 'bin/bsim', RUN_CLI_SCRIPT)
      && isCanonicalCaseWrapper(runDir, 'bin/bsim.mjs', expectedRunCliMjs());
  }
  if (/^node[ \t]+(?:\.\/)?bin\/bsim\.mjs(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/.test(command)) {
    return isCanonicalCaseWrapper(runDir, 'bin/bsim.mjs', expectedRunCliMjs());
  }
  if (SHELL_ALLOW[1].test(command)) return true;
  const match = NODE_CLI_ALLOW.exec(command);
  if (!match) return false;
  const resolvedScript = canonicalPath(path.resolve(runDir, expandHome(match[1])));
  const realPackCli = canonicalPath(path.join(packRoot(), 'scripts/bsim/cli.mjs'));
  return resolvedScript === realPackCli;
}

/** The restricted/secret source a readable ledger declares, or null. */
function restrictedSourceOf(runDir) {
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;
  const res = readJsonObject(runDir, 'basis/sources.json');
  if (res.status === 'absent') return null;
  if (!res.ok) return { source_id: 'basis/sources.json', sensitivity: res.status };
  const sources = Array.isArray(res.value.sources) ? res.value.sources : [];
  return sources.find((source) => source?.sensitivity === 'restricted' || source?.sensitivity === 'secret') ?? null;
}

/**
 * The shell half of the restricted-run fence: only the case CLI may run. A
 * missing ledger means no restricted source is declared, so an intake run can
 * still call `bsim`.
 */
export function shellEgressDecision(runDir, toolName, args = {}, options = {}) {
  if (!SHELL_TOOLS.has(toolName)) return null;
  const blocked = restrictedSourceOf(runDir);
  if (!blocked) return null;
  const label = `${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}`;
  const hasCwd = typeof options?.cwd === 'string' && options.cwd.trim() !== '';
  const baseCwd = hasCwd ? options.cwd : runDir;
  if (args?.workdir !== undefined && args?.workdir !== null && args?.workdir !== '') {
    const resolvedWorkdir = typeof args.workdir === 'string'
      ? canonicalPath(path.resolve(baseCwd, expandHome(args.workdir)))
      : null;
    if (!resolvedWorkdir || resolvedWorkdir !== canonicalPath(runDir)) {
      return denyPolicy('BIZSIM_SHELL_WORKDIR_ESCAPE', `shell access denied: ${label}; shell workdir escapes run directory`);
    }
  } else if (hasCwd && canonicalPath(options.cwd) !== canonicalPath(runDir)) {
    return denyPolicy('BIZSIM_SHELL_CWD_OUTSIDE_RUN', `shell access denied: ${label}; session working directory is outside run directory`);
  }
  const command = typeof args?.command === 'string' ? args.command.trim() : '';
  if (SHELL_CHAIN.test(command)) {
    return denyPolicy('BIZSIM_SHELL_CHAIN_DENIED', `shell access denied: ${label}; shell chaining or substitution is not allowed`);
  }
  if (command !== '' && isAllowedShellCli(runDir, command)) return null;
  return denyPolicy('BIZSIM_SHELL_NON_CLI_DENIED', `shell access denied: ${label}; only the case CLI (./bin/bsim) may run`);
}

/**
 * The unbounded-ask guard (BUG-325): a blocking `-1` ask parks the turn
 * forever — the composer answer splices to next-step and no step boundary
 * ever arrives. The preset's timed mode returns `pending` at the 600s
 * deadline, so an indefinite override is denied with the remedy; the model
 * re-calls without `timeout` and the row-level budget applies. Run-
 * independent: the incident's asks ran at H0, before any case existed.
 */
export function askTimeoutDecision(toolName, args = {}) {
  if (toolName !== 'ask_user_question') return null;
  const timeout = args?.timeout;
  if (timeout !== -1 && timeout !== '-1') return null;
  return denyPolicy(
    'BIZSIM_ASK_UNBOUNDED_DENY',
    "ask_user_question timeout -1 is refused: an unbounded ask parks the turn and strands the queued answer; call it without timeout so the preset's 600s timed budget returns pending",
  );
}

const PROTECTED_WRITE_FILES = [
  { rel: 'human/ANSWERS.json', code: 'BIZSIM_HITL_WRITE_DENIED', reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be written by agents' },
  { rel: 'bin/bsim', code: 'BIZSIM_CLI_WRAPPER_WRITE_DENIED', reason: 'CLI wrapper write denied: bin/bsim is pack-owned and cannot be written by agents' },
  { rel: 'bin/bsim.mjs', code: 'BIZSIM_CLI_WRAPPER_WRITE_DENIED', reason: 'CLI wrapper write denied: bin/bsim.mjs is pack-owned and cannot be written by agents' },
  { rel: 'bin/bsim.cmd', code: 'BIZSIM_CLI_WRAPPER_WRITE_DENIED', reason: 'CLI wrapper write denied: bin/bsim.cmd is pack-owned and cannot be written by agents' },
];
const READ_ONLY_SHELL_RE = /^\s*(?:cat|head|tail|less|more|grep|rg|wc|ls|stat|file)\b[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*$/;
const BIN_BSIM_MUTATION_RE = /(?:(?:>>?|<<)\s*["']?[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\b(?:tee|cp|mv|rm|ln|install|dd|truncate|chmod|chown|Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\bsed\s+(?:-[a-zA-Z]*i|--in-place)\b[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\b(?:python\d*|perl|ruby|php)\b[^\n]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\bnode\s+(?:[^\n]*\s)?(?:-e|--eval|-p|--print|--input-type)\b[^\n]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b)/i;

function normalizeShellCommand(command) {
  return String(command ?? '')
    .replaceAll('\\', '/')
    .replace(/\/(?:\.\/)+/g, '/')
    .replace(/\/{2,}/g, '/');
}

/**
 * Guard `human/ANSWERS.json` and `bin/bsim*` from agent writes so the model
 * cannot forge operator HITL approvals or replace the restricted case CLI.
 */
export function answersWriteDecision(runDir, toolName, args = {}, options = {}) {
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;
  const baseDir = typeof options?.cwd === 'string' && options.cwd.trim() !== '' ? options.cwd : runDir;
  if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && args?.command !== 'view')) {
    const target = argPathOf(args);
    if (target) {
      const resolvedTarget = canonicalPath(path.resolve(baseDir, expandHome(target))).toLowerCase();
      for (const item of PROTECTED_WRITE_FILES) {
        if (resolvedTarget === canonicalPath(path.join(runDir, item.rel)).toLowerCase()) {
          return denyPolicy(item.code, item.reason);
        }
      }
    }
  }
  if (SHELL_TOOLS.has(toolName)) {
    const rawCommand = argCommandOf(args);
    const normalized = normalizeShellCommand(rawCommand);
    if (/\banswers\.json\b/i.test(normalized) && !READ_ONLY_SHELL_RE.test(rawCommand)) {
      return denyPolicy(
        'BIZSIM_HITL_SHELL_WRITE_DENIED',
        'HITL write denied: human/ANSWERS.json is human-owned and cannot be modified by shell tools',
      );
    }
    if (BIN_BSIM_MUTATION_RE.test(normalized)) {
      return denyPolicy(
        'BIZSIM_CLI_WRAPPER_SHELL_WRITE_DENIED',
        'CLI wrapper write denied: bin/bsim* is pack-owned and cannot be modified by shell tools',
      );
    }
  }
  return null;
}

export function webEgressDecision(runDir, toolName, args = {}) {
  if (!WEB_TOOLS.has(toolName)) return null;
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;

  const ledgerRes = readJsonObject(runDir, 'basis/sources.json');
  if (ledgerRes.status === 'escaped' || ledgerRes.status === 'corrupt') {
    return denyPolicy(
      'BIZSIM_WEB_LEDGER_UNREADABLE',
      `web access denied: the source ledger is unreadable (${ledgerRes.error?.message ?? ledgerRes.status})`,
    );
  }
  const ledgerSources = ledgerRes.ok && Array.isArray(ledgerRes.value?.sources) ? ledgerRes.value.sources : null;
  const blocked = ledgerSources?.find((source) => source?.sensitivity === 'restricted' || source?.sensitivity === 'secret');
  if (blocked) {
    return denyPolicy(
      'BIZSIM_WEB_SENSITIVE_SOURCE',
      `web access denied: ${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}; remove/exclude it or start a new run`,
    );
  }

  const stateRes = readJsonObject(runDir, 'state.json');
  if (stateRes.status === 'escaped' || stateRes.status === 'corrupt') {
    return denyPolicy('BIZSIM_WEB_STATE_UNREADABLE', `web access denied: state.json is ${stateRes.status}`);
  }
  if (!stateRes.ok) return null;
  const state = stateRes.value;
  if (typeof state.run_schema_version !== 'number' || !Number.isInteger(state.run_schema_version) || state.run_schema_version < 2) return null;

  if (!ledgerRes.ok) {
    return denyPolicy(
      'BIZSIM_WEB_V2_LEDGER_UNREADABLE',
      `web access denied: the v2+ source ledger is unreadable (${ledgerRes.error.message})`,
    );
  }
  if (!ledgerSources) {
    return denyPolicy('BIZSIM_WEB_V2_LEDGER_INVALID', 'web access denied: the v2+ source ledger has no sources array');
  }
  if (toolName === 'web_search') {
    return denyPolicy(
      'BIZSIM_WEB_SEARCH_DENIED',
      'web access denied: governed research v1 is fetch-only; add exact URLs to research/plan.json',
    );
  }
  if (typeof state.phase === 'string' && FROZEN_PHASES.includes(state.phase)) {
    return denyPolicy(
      'BIZSIM_WEB_PHASE_FROZEN',
      `web access denied: the research batch is frozen at ${state.phase}; no fetch after H1`,
    );
  }

  const planRes = readJsonObject(runDir, 'research/plan.json');
  if (!planRes.ok) {
    if (planRes.status === 'absent') {
      return denyPolicy(
        'BIZSIM_WEB_PLAN_ABSENT',
        'web access denied: no approved research plan; run bsim research plan|approve first',
      );
    }
    return denyPolicy(
      'BIZSIM_WEB_PLAN_UNREADABLE',
      `web access denied: research plan is unreadable (${planRes.error.message})`,
    );
  }
  const plan = planRes.value;
  if (plan.status !== 'approved') {
    return denyPolicy(
      'BIZSIM_WEB_PLAN_UNAPPROVED',
      `web access denied: research plan is ${plan.status ?? 'unapproved'}, not approved`,
    );
  }
  const url = typeof args?.url === 'string' ? args.url : null;
  if (!url) return denyPolicy('BIZSIM_WEB_URL_MISSING', 'web access denied: web_fetch has no URL');
  if (!Array.isArray(plan.urls)) {
    return denyPolicy('BIZSIM_WEB_PLAN_URLS_INVALID', 'web access denied: research plan urls must be an array');
  }
  if (plan.urls.some((entry) => !entry || typeof entry !== 'object' || Array.isArray(entry))) {
    return denyPolicy('BIZSIM_WEB_PLAN_ENTRY_INVALID', 'web access denied: research plan urls must contain objects');
  }
  const allowed = plan.urls.some((entry) => entry.url === url);
  if (!allowed) {
    return denyPolicy('BIZSIM_WEB_URL_NOT_APPROVED', `web access denied: ${url} is not in the approved research plan`);
  }
  return null;
}
