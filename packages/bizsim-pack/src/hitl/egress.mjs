import fs from 'node:fs';
import path from 'node:path';

const WEB_TOOLS = new Set(['web_fetch', 'web_search']);

/**
 * The v2+ restricted-source egress rule.
 *
 * A run with a restricted or secret source must not use a web tool from any
 * role. A missing/malformed source ledger on a v2+ run fails closed; a legacy
 * run or a session without a run delegates to the next decision.
 *
 * Returns a deny decision, or null to delegate. I9 extends this function with
 * the approved-URL allowlist; it is kept pure so the wiring stays thin.
 */
export function webEgressDecision(runDir, toolName) {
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
    return {
      kind: 'deny',
      reason: `web access denied: the v2+ source ledger is unreadable (${error.message})`,
    };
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
  return null;
}
