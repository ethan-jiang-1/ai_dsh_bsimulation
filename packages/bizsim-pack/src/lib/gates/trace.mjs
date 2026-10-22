import path from 'node:path';
import { exists } from '../md.mjs';
import { describeSessionLookup, summarizeSessionLog } from '../session-log.mjs';
import { readState } from '../state.mjs';

export function checkTrace(runDir) {
  const errors = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (!state.session_id) {
    errors.push('session_id not linked; run bsim session <run> --id <sessionId>; bsim trace <run> --orphans lists candidates');
  } else {
    const lookup = describeSessionLookup(state.session_id);
    if (!lookup.home) {
      errors.push(`DSH_HOME is unset; cannot resolve session ${state.session_id}`);
    } else if (!lookup.dir) {
      errors.push(
        `session log not found for ${state.session_id}: no directory under ${lookup.sessions} (DSH_HOME=${lookup.home}); set DSH_HOME to the home that ran this session`,
      );
    } else if (!lookup.log) {
      errors.push(`session log not found for ${state.session_id}: ${lookup.dir} has no session.v4.jsonl[.zstd]`);
    } else {
      try {
        const summary = summarizeSessionLog(lookup.log);
        if (!summary.cwd) {
          errors.push(`session ${state.session_id} has no session.cwd; cannot prove which run it belongs to`);
        } else if (path.resolve(summary.cwd) !== path.resolve(runDir)) {
          errors.push(
            `session ${state.session_id} belongs to ${summary.cwd}, not ${path.resolve(runDir)}; link this run to its own session`,
          );
        }
        if (summary.agentPreset !== 'lead') {
          errors.push(`session preset ${summary.agentPreset ?? 'missing'}, expected lead`);
        }
        if (!/BizSim|推演主编|商业推演/.test(summary.systemText)) {
          errors.push('system message does not contain the BizSim Lead persona');
        }
        if (!summary.assistantText.trim()) errors.push('session has no assistant message');
        if (summary.lastTurnOutcome !== 'end') {
          errors.push(
            summary.lastTurnOutcome
              ? `last turn ended as ${summary.lastTurnOutcome}, not turn/end`
              : 'session has no turn/end',
          );
        }
        const names = summary.tools.map((tool) => (typeof tool === 'string' ? tool : tool.name)).filter(Boolean);
        for (const tool of ['ask_user_question', 'present', 'spawn_teammate']) {
          if (!names.includes(tool)) errors.push(`lead tool face missing: ${tool}`);
        }
      } catch (error) {
        errors.push(`session log unreadable: ${error.message}`);
      }
    }
  }
  if (!exists(path.join(runDir, 'human/FEEDBACK.md'))) errors.push('missing human/FEEDBACK.md');
  return { ok: errors.length === 0, errors };
}
