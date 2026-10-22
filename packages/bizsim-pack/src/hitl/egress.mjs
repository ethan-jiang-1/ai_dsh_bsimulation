import fs from 'node:fs';
import path from 'node:path';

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
export function webEgressDecision(runDir, toolName, args = {}) {
  if (!WEB_TOOLS.has(toolName)) return null;
  if (typeof runDir !== 'string' || runDir.trim() === '') return null;

  let state;
  try {
    state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  } catch {
    return null;
  }
  if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < 2) return null;

  let ledger;
  try {
    ledger = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8'));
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
    plan = JSON.parse(fs.readFileSync(path.join(runDir, 'research/plan.json'), 'utf8'));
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
