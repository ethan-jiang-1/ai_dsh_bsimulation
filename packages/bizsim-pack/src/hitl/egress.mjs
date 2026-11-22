import path from 'node:path';
import { caseFiles } from '../lib/read.mjs';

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
  /^(?:\.\/)?bin\/bsim(?:\s[^;&|`$]*)?$/,
  /^bsim(?:\s[^;&|`$]*)?$/,
  /^node\s+(?:\.\/)?bin\/bsim\.mjs(?:\s[^;&|`$]*)?$/,
  /^node\s+\S*\/scripts\/bsim\/cli\.mjs(?:\s[^;&|`$]*)?$/,
];
const SHELL_CHAIN = /[;|`]|&&|\$\(/;

/** The restricted/secret source a readable ledger declares, or null. */
function restrictedSourceOf(runDir) {
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;
  try {
    const ledger = JSON.parse(caseFiles(runDir).read(path.join(runDir, 'basis/sources.json')));
    const sources = Array.isArray(ledger?.sources) ? ledger.sources : [];
    return sources.find((source) => source?.sensitivity === 'restricted' || source?.sensitivity === 'secret') ?? null;
  } catch {
    return null;
  }
}

/**
 * The shell half of the restricted-run fence: only the case CLI may run. A
 * missing ledger means no restricted source is declared, so an intake run can
 * still call `bsim`.
 */
export function shellEgressDecision(runDir, toolName, args = {}) {
  if (toolName !== 'bash') return null;
  const blocked = restrictedSourceOf(runDir);
  if (!blocked) return null;
  const label = `${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}`;
  const command = typeof args?.command === 'string' ? args.command.trim() : '';
  if (SHELL_CHAIN.test(command)) {
    return { kind: 'deny', reason: `shell access denied: ${label}; shell chaining or substitution is not allowed` };
  }
  if (command !== '' && SHELL_ALLOW.some((pattern) => pattern.test(command))) return null;
  return { kind: 'deny', reason: `shell access denied: ${label}; only the case CLI (./bin/bsim) may run` };
}

export function webEgressDecision(runDir, toolName, args = {}) {
  if (!WEB_TOOLS.has(toolName)) return null;
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;

  let state;
  try {
    state = JSON.parse(caseFiles(runDir).read(path.join(runDir, 'state.json')));
  } catch {
    return null;
  }
  if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < 2) return null;

  let ledger;
  try {
    ledger = JSON.parse(caseFiles(runDir).read(path.join(runDir, 'basis/sources.json')));
  } catch (error) {
    return { kind: 'deny', reason: `web access denied: the v2+ source ledger is unreadable (${error.message})` };
  }
  const sources = Array.isArray(ledger?.sources) ? ledger.sources : null;
  if (!sources) {
    return { kind: 'deny', reason: 'web access denied: the v2+ source ledger has no sources array' };
  }
  const blocked = sources.find((source) => source?.sensitivity === 'restricted' || source?.sensitivity === 'secret');
  if (blocked) {
    return {
      kind: 'deny',
      reason: `web access denied: ${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}; remove/exclude it or start a new run`,
    };
  }
  if (toolName === 'web_search') {
    return { kind: 'deny', reason: 'web access denied: governed research v1 is fetch-only; add exact URLs to research/plan.json' };
  }
  if (FROZEN_PHASES.includes(state.phase)) {
    return { kind: 'deny', reason: `web access denied: the research batch is frozen at ${state.phase}; no fetch after H1` };
  }

  let plan;
  try {
    plan = JSON.parse(caseFiles(runDir).read(path.join(runDir, 'research/plan.json')));
  } catch {
    return { kind: 'deny', reason: 'web access denied: no approved research plan; run bsim research plan|approve first' };
  }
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
