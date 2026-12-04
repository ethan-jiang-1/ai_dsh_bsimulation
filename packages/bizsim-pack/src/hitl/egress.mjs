import path from 'node:path';
import { SHELL_TOOLS, WRITE_TOOLS, argCommandOf, argPathOf } from '../host/trace-log.mjs';
import { canonicalPath, packRoot } from '../lib/paths.mjs';
import { readJsonObject } from '../lib/read.mjs';
import { expandHome } from '../lib/setup-record.mjs';

const WEB_TOOLS = new Set(['web_fetch', 'web_search']);
const FROZEN_PHASES = ['reviewed', 'candidates', 'validated', 'closed'];

/**
 * The v2+ public-research guard.
 *
 * A run with a restricted/secret source denies all web. Otherwise:
 * - `web_search` is denied (v1 is fetch-only);
 * - `web_fetch` is denied after H1 (`reviewed` onward);
 * - `web_fetch` requires an approved `research/plan.json` and an exact URL.
 * A missing/malformed plan fails closed on a v2+ run. A legacy run or a session
 * without a run delegates. The event wiring stays thin in `src/index.js`.
 */
const SHELL_ALLOW = [
  /^(?:\.\/)?bin\/bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
  /^bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
  /^node[ \t]+(?:\.\/)?bin\/bsim\.mjs(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
];
const NODE_CLI_ALLOW = /^node[ \t]+((?![-])[A-Za-z0-9_.~/@:-]*\/scripts\/bsim\/cli\.mjs)(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/;
const SHELL_CHAIN = /[\u0000-\u0008\u000a-\u001f\u007f;|&`<>$]/;

function isAllowedShellCli(runDir, command) {
  if (SHELL_ALLOW.some((pattern) => pattern.test(command))) return true;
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
export function shellEgressDecision(runDir, toolName, args = {}) {
  if (!SHELL_TOOLS.has(toolName)) return null;
  const blocked = restrictedSourceOf(runDir);
  if (!blocked) return null;
  const label = `${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}`;
  if (args?.workdir !== undefined && args?.workdir !== null && args?.workdir !== '') {
    const resolvedWorkdir = typeof args.workdir === 'string'
      ? canonicalPath(path.resolve(runDir, args.workdir))
      : null;
    if (!resolvedWorkdir || resolvedWorkdir !== canonicalPath(runDir)) {
      return { kind: 'deny', reason: `shell access denied: ${label}; shell workdir escapes run directory` };
    }
  }
  const command = typeof args?.command === 'string' ? args.command.trim() : '';
  if (SHELL_CHAIN.test(command)) {
    return { kind: 'deny', reason: `shell access denied: ${label}; shell chaining or substitution is not allowed` };
  }
  if (command !== '' && isAllowedShellCli(runDir, command)) return null;
  return { kind: 'deny', reason: `shell access denied: ${label}; only the case CLI (./bin/bsim) may run` };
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
  return {
    kind: 'deny',
    reason: "ask_user_question timeout -1 is refused: an unbounded ask parks the turn and strands the queued answer; call it without timeout so the preset's 600s timed budget returns pending",
  };
}

const ANSWERS_FILE = 'human/ANSWERS.json';
const ANSWERS_SHELL_MUTATION_RE = /(?:>>?\s*[^\n;&|]*human[/\\]ANSWERS\.json|\b(?:tee|cp|mv|rm|truncate|install|Set-Content|Out-File|writeFileSync|writeFile)\b[^\n]*human[/\\]ANSWERS\.json|\bsed\s+(?:-[a-zA-Z]*i|--in-place)\b[^\n]*human[/\\]ANSWERS\.json)/i;

/**
 * Guard `human/ANSWERS.json` from agent writes so the model cannot forge
 * operator HITL approvals before calling `ask_user_question`.
 */
export function answersWriteDecision(runDir, toolName, args = {}) {
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;
  if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && args?.command !== 'view')) {
    const target = argPathOf(args);
    if (target && canonicalPath(path.resolve(runDir, target)) === canonicalPath(path.join(runDir, ANSWERS_FILE))) {
      return {
        kind: 'deny',
        reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be written by agents',
      };
    }
  }
  if (SHELL_TOOLS.has(toolName) && ANSWERS_SHELL_MUTATION_RE.test(argCommandOf(args))) {
    return {
      kind: 'deny',
      reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be modified by shell tools',
    };
  }
  return null;
}

export function webEgressDecision(runDir, toolName, args = {}) {
  if (!WEB_TOOLS.has(toolName)) return null;
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;

  const ledgerRes = readJsonObject(runDir, 'basis/sources.json');
  if (ledgerRes.status === 'escaped' || ledgerRes.status === 'corrupt') {
    return { kind: 'deny', reason: `web access denied: the source ledger is unreadable (${ledgerRes.error?.message ?? ledgerRes.status})` };
  }
  const ledgerSources = ledgerRes.ok && Array.isArray(ledgerRes.value?.sources) ? ledgerRes.value.sources : null;
  const blocked = ledgerSources?.find((source) => source?.sensitivity === 'restricted' || source?.sensitivity === 'secret');
  if (blocked) {
    return {
      kind: 'deny',
      reason: `web access denied: ${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}; remove/exclude it or start a new run`,
    };
  }

  const stateRes = readJsonObject(runDir, 'state.json');
  if (stateRes.status === 'escaped' || stateRes.status === 'corrupt') {
    return { kind: 'deny', reason: `web access denied: state.json is ${stateRes.status}` };
  }
  if (!stateRes.ok) return null;
  const state = stateRes.value;
  if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < 2) return null;

  if (!ledgerRes.ok) {
    return { kind: 'deny', reason: `web access denied: the v2+ source ledger is unreadable (${ledgerRes.error.message})` };
  }
  if (!ledgerSources) {
    return { kind: 'deny', reason: 'web access denied: the v2+ source ledger has no sources array' };
  }
  if (toolName === 'web_search') {
    return { kind: 'deny', reason: 'web access denied: governed research v1 is fetch-only; add exact URLs to research/plan.json' };
  }
  if (FROZEN_PHASES.includes(state.phase)) {
    return { kind: 'deny', reason: `web access denied: the research batch is frozen at ${state.phase}; no fetch after H1` };
  }

  const planRes = readJsonObject(runDir, 'research/plan.json');
  if (!planRes.ok) {
    if (planRes.status === 'absent') {
      return { kind: 'deny', reason: 'web access denied: no approved research plan; run bsim research plan|approve first' };
    }
    return { kind: 'deny', reason: `web access denied: research plan is unreadable (${planRes.error.message})` };
  }
  const plan = planRes.value;
  if (plan.status !== 'approved') {
    return { kind: 'deny', reason: `web access denied: research plan is ${plan.status ?? 'unapproved'}, not approved` };
  }
  const url = typeof args?.url === 'string' ? args.url : null;
  if (!url) return { kind: 'deny', reason: 'web access denied: web_fetch has no URL' };
  const allowed = (plan.urls ?? []).some((entry) => entry.url === url);
  if (!allowed) {
    return { kind: 'deny', reason: `web access denied: ${url} is not in the approved research plan` };
  }
  return null;
}
