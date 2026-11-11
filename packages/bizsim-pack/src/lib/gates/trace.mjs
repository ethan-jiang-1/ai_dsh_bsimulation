import path from 'node:path';
import { canonicalPath } from '../paths.mjs';
import { exists } from '../read.mjs';
import { LOG_CANDIDATES, SUPPORTED_GENERATIONS, describeSessionLookup, summarizeSessionLog } from '../session-log.mjs';
import { readState } from '../state.mjs';
import { childSessionsForRun } from '../trace.mjs';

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
    } else if (lookup.unsupported.length > 0) {
      errors.push(
        `session ${state.session_id} uses an unsupported log generation (${lookup.unsupported.join(', ')}); this pack supports ${SUPPORTED_GENERATIONS.join('/')}`,
      );
    } else if (!lookup.log) {
      errors.push(`session log not found for ${state.session_id}: ${lookup.dir} has none of ${LOG_CANDIDATES.join(', ')}`);
    } else {
      try {
        const summary = summarizeSessionLog(lookup.log);
        const runPath = canonicalPath(runDir);
        const parent = path.dirname(runPath);
        const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent;
        if (!summary.cwd) {
          errors.push(`session ${state.session_id} has no session.cwd; cannot prove which workspace it belongs to`);
        } else if (canonicalPath(summary.cwd) === runPath) {
          errors.push(
            `legacy-cwd-is-run: session ${state.session_id} was created on ${summary.cwd}; open a new session on ${workspace}`,
          );
        } else if (canonicalPath(summary.cwd) !== workspace) {
          errors.push(
            `session ${state.session_id} belongs to workspace ${summary.cwd}, not ${workspace}; link this run to its own session`,
          );
        } else if (!summary.workingDirectory) {
          errors.push(
            `session ${state.session_id} has no working-directory/change; it is not bound to ${runDir}`,
          );
        } else if (canonicalPath(summary.workingDirectory) !== runPath) {
          errors.push(
            `session ${state.session_id} is working in ${summary.workingDirectory}, not ${runDir}; link this run to its own session`,
          );
        }
        if (summary.agentPreset !== 'lead') {
          errors.push(`session preset ${summary.agentPreset ?? 'missing'}, expected lead`);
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
  const childSessions = state?.session_id ? childSessionsForRun(runDir, state.session_id) : [];
  const roleClones = childSessions.filter((child) => child.agentPreset === 'lead');
  const unavailable = childSessions.filter((child) => child.unavailable);
  const notes = [];
  if (childSessions.length > 0) notes.push(`child sessions: ${childSessions.length}`);
  if (roleClones.length > 0) notes.push(`role-clone: ${roleClones.map((child) => child.id).join(', ')}`);
  if (unavailable.length > 0) notes.push(`unavailable: ${unavailable.map((child) => child.id).join(', ')}`);
  return {
    ok: errors.length === 0,
    errors,
    ...(notes.length > 0 ? { note: notes.join('; ') } : {}),
  };
}
