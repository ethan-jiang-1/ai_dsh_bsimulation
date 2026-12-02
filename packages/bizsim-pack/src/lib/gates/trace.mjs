import path from 'node:path';
import { canonicalPath } from '../paths.mjs';
import { caseFiles } from '../read.mjs';
import { LOG_CANDIDATES, SUPPORTED_GENERATIONS, describeSessionLookup, summarizeSessionLog } from '../session-log.mjs';
import { readState } from '../state.mjs';
import { childSessionsForRun } from '../trace.mjs';

/** Require the run-level goal once the run reached a terminal phase. */
function checkRunGoal(state, summary, errors) {
  const closed = state.phase === 'closed';
  // blocked/superseded are statuses, not phases: a blocked run keeps its
  // simulated/reviewed phase, so the goal check used to be skipped entirely.
  const blocked = state.status === 'blocked' || state.status === 'superseded'
    || state.phase === 'blocked' || state.phase === 'superseded';
  if (!closed && !blocked) return;
  if (!summary.goal) {
    errors.push('no run goal recorded in the Lead log');
    return;
  }
  if (!summary.goal.objective || !String(summary.goal.objective).trim()) {
    errors.push('run goal has no objective');
    return;
  }
  const allowed = closed ? ['complete'] : ['complete', 'blocked'];
  if (!allowed.includes(summary.goal.phase)) {
    errors.push(`run goal phase is ${summary.goal.phase ?? 'missing'}, not ${allowed.join('|')}`);
  }
}

/** Collect presets of available child sessions that completed a turn with visible output. */
function completedChildPresets(childSessions, errors) {
  const completed = new Set();
  for (const child of childSessions) {
    if (child.unavailable) continue;
    const roleLabel = child.agentPreset ?? 'unknown';
    if (child.lastTurnOutcome !== 'end') {
      errors.push(
        child.lastTurnOutcome
          ? `child session ${child.id} (${roleLabel}) last turn ended as ${child.lastTurnOutcome}, not completed`
          : `child session ${child.id} (${roleLabel}) has no completed turn/end`,
      );
      continue;
    }
    if (!child.hasAssistantText) {
      errors.push(`child session ${child.id} (${roleLabel}) has no assistant message`);
      continue;
    }
    if (child.agentPreset) completed.add(child.agentPreset);
  }
  return completed;
}

export function checkTrace(runDir) {
  const files = caseFiles(runDir);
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
        for (const tool of ['ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator']) {
          if (!names.includes(tool)) errors.push(`lead tool face missing: ${tool}`);
        }
        checkRunGoal(state, summary, errors);
      } catch (error) {
        errors.push(`session log unreadable: ${error.message}`);
      }
    }
  }
  if (!files.exists(path.join(runDir, 'human/FEEDBACK.md'))) errors.push('missing human/FEEDBACK.md');
  const childSessions = state?.session_id ? childSessionsForRun(runDir, state.session_id) : [];
  const roleSet = new Set(['analyst', 'critic', 'panelist', 'validator']);
  const roleClones = childSessions.filter((child) => child.agentPreset === 'lead');
  const unknown = childSessions.filter((child) => !child.agentPreset || !roleSet.has(child.agentPreset));
  const unavailable = childSessions.filter((child) => child.unavailable);
  for (const child of roleClones) errors.push(`role-clone child ${child.id}: agentPreset is lead`);
  for (const child of unknown) {
    if (child.agentPreset) errors.push(`child ${child.id}: agentPreset ${child.agentPreset} is outside the role set`);
    else if (!child.unavailable) errors.push(`child ${child.id}: agentPreset is missing`);
  }
  for (const child of unavailable) errors.push(`child session ${child.id} unavailable: ${child.unavailable}`);
  const completedPresets = completedChildPresets(childSessions, errors);
  const required = state?.run_type === 'decision_review' || state?.run_type === 'stress_test'
    ? ['analyst', 'critic', 'panelist', 'validator']
    : ['analyst', 'critic'];
  for (const preset of required) {
    if (!completedPresets.has(preset)) errors.push(`full run missing ${preset} child`);
  }
  const notes = [];
  if (childSessions.length > 0) notes.push(`child sessions: ${childSessions.length}`);
  return {
    ok: errors.length === 0,
    errors,
    ...(notes.length > 0 ? { note: notes.join('; ') } : {}),
  };
}
