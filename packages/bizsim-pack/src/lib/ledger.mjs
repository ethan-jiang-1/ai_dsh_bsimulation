import path from 'node:path';
import {
  comparisonSet,
  retryExhausted,
  decisionNoteValue,
  decisionRows,
  hasDecisionTypeAt,
  latestDecision,
} from './decisions.mjs';
import { parseDocument, tableRows } from './document.mjs';
import { adoptionGuardsOpen } from './brief-core.mjs';
import { planDigest } from './digest.mjs';
import { headerValue } from './md.mjs';
import { assertAgentPack } from './gates/agent-pack.mjs';
import { portableCaseText } from './paths.mjs';
import { mutateState, nowIso, readState, withLock } from './state.mjs';
import { appendContained, writeAtomic } from './write.mjs';
import { caseFiles, describeReadFailure, readJsonObject } from './read.mjs';

export { decisionNoteValue, decisionRows, hasDecisionTypeAt, latestDecision };

function cell(value) {
  return String(value).replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ');
}

export function appendCheckLog(runDir, gate, ok, detail = '') {
  const row = `| ${nowIso()} | ${gate} | ${ok ? 'PASS' : 'FAIL'} | ${cell(portableCaseText(runDir, detail))} |\n`;
  appendContained(runDir, 'logs/checks.md', row);
}

export function appendJournal(runDir, actor, text) {
  const entry = `\n## ${nowIso()} · ${actor}\n\n${text}\n`;
  appendContained(runDir, 'journal.md', entry);
}

/** Next free DEC-NNN, derived from the ledger through the artifact grammar. */
function nextDecisionId(runDir) {
  let highest = 0;
  for (const row of decisionRows(runDir)) {
    const match = /^DEC-(\d+)$/.exec(row.id);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  // The last issued id also counts: deleting the newest row must not recycle it,
  // and `state.active_decision` is the one durable record of that issue.
  let state = null;
  try {
    state = readState(runDir);
  } catch {
    state = null;
  }
  const active = /^DEC-(\d+)$/.exec(String(state?.active_decision ?? ''));
  if (active) highest = Math.max(highest, Number(active[1]));
  return `DEC-${String(highest + 1).padStart(3, '0')}`;
}

export const DECISION_TYPES = ['frame_run', 'basis_authorize', 'review_route', 'research_approve', 'block_disposition', 'candidate_selection', 'candidate_disposition'];
export const FEEDBACK_SOURCES = ['human', 'system'];
export const FEEDBACK_DISPOSITIONS = ['pending', 'accepted', 'deferred', 'rejected'];
export const FEEDBACK_ROUTES = ['polish', 'rerun', 'new_run', 'new_project', 'human_decision'];

/** The finite option set for each decision type that has one; candidate types are I4. */
export const DECISION_OPTIONS = {
  frame_run: ['confirm', 'revise', 'stop'],
  basis_authorize: ['approve', 'revise', 'stop'],
  review_route: ['finalize', 'candidates', 'stop'],
  research_approve: ['approve', 'revise', 'reject'],
  block_disposition: ['block', 'resume', 'supersede'],
  candidate_selection: ['select', 'build_alternatives', 'revise'],
  candidate_disposition: ['adopt', 'revise', 'alternative', 'reject'],
};

/** Types that may only be recorded at a named phase (the row's node). */
export const DECISION_PHASES = {
  frame_run: ['intake'],
  basis_authorize: ['basis'],
  review_route: ['reviewed'],
  research_approve: ['intake', 'framed', 'basis'],
  candidate_selection: ['reviewed'],
  candidate_disposition: ['reviewed', 'validated'],
};

/**
 * The general H2 windows are reviewed|validated; the candidates route narrows
 * that to validated. H2 is the disposition after validation, so a reviewed
 * phase row would let the final/structure gates treat an unvalidated candidate
 * as decided.
 */
function dispositionPhaseRejection(runDir, state, type) {
  if (type !== 'candidate_disposition' || state.run_type !== 'decision_review') return null;
  const route = latestDecision(runDir, 'review_route', ['reviewed', 'validated', 'closed']);
  if (route?.option === 'candidates' && state.phase !== 'validated') {
    return `candidate_disposition on the candidates route is recorded at validated (current: ${state.phase})`;
  }
  return null;
}

/**
 * The one owner of "may this decision be recorded?": the state writer's gate
 * order, shared with every read-only consumer so none of them re-derives it.
 * @param {string} runDir
 * @param {{ phase?: string, status?: string }} state
 * @param {string} type
 * @param {string} option
 * @returns {string | null} the refusal message, or null when the writer accepts it
 */
export function decisionRejection(runDir, state, type, option) {
  if (state.phase === 'closed') return 'cannot record a decision on a closed run; its status is terminal';
  if (state.status === 'superseded') return 'run is superseded; it accepts no decisions';
  if (type === 'block_disposition') {
    if (option === 'block' && state.status === 'blocked') return 'run is already blocked';
    if (option === 'resume' && state.status !== 'blocked') return 'run is not blocked';
    if (option === 'supersede' && state.status === 'superseded') return 'run is already superseded';
  } else if (state.status === 'blocked') {
    return 'run is blocked; record block_disposition resume first';
  }
  const allowed = DECISION_PHASES[type];
  if (allowed && !allowed.includes(state.phase)) {
    return `${type} is recorded at ${allowed.join(' or ')} (current: ${state.phase})`;
  }
  return dispositionPhaseRejection(runDir, state, type);
}

/**
 * Resolve the candidate an H2 row names. A finalize route records `none`; the
 * candidates route uses the active slot for a one-member/legacy selection, and
 * at validated may name a member of the confirmed multi-member set (which has no
 * single active slot by design).
 */
function resolveDispositionCandidate(runDir, state, candidate, setMembers) {
  if (!state.active_candidate) {
    const route = latestDecision(runDir, 'review_route', ['reviewed', 'validated', 'closed']);
    if (route && route.option === 'finalize') return 'none';
    if (setMembers && setMembers.length > 0) {
      if (state.phase !== 'validated' || candidate === 'none') {
        throw new Error(`candidate_disposition on a confirmed set requires --candidate <id> (${setMembers.join('|')})`);
      }
      if (!setMembers.includes(candidate)) {
        throw new Error(`candidate_disposition candidate ${candidate} is not in the confirmed set ${setMembers.join(',')}`);
      }
      return candidate;
    }
    throw new Error('candidate_disposition requires an active candidate unless H1 finalize is recorded');
  }
  if (candidate !== 'none' && candidate !== state.active_candidate) {
    throw new Error(`candidate_disposition candidate ${candidate} is not the active candidate ${state.active_candidate}`);
  }
  return candidate === 'none' ? state.active_candidate : candidate;
}

export function appendDecision(runDir, { type, option, candidate = 'none', candidates = null, note = '', owner = 'human', digest = null, authorizeCandidates = false }) {
  const files = caseFiles(runDir);
  assertAgentPack(runDir);
  if (!DECISION_TYPES.includes(type)) {
    throw new Error(`unknown decision type: ${type} (expected ${DECISION_TYPES.join('|')})`);
  }
  if (authorizeCandidates && (type !== 'frame_run' || option !== 'confirm')) {
    throw new Error('--authorize-candidates is only valid for frame_run confirm');
  }
  if (authorizeCandidates && owner !== 'human') {
    throw new Error('candidate drafting authorization requires owner human');
  }
  const allowedOptions = DECISION_OPTIONS[type];
  if (allowedOptions && !allowedOptions.includes(option)) {
    throw new Error(`unknown option for ${type}: ${option} (expected ${allowedOptions.join('|')})`);
  }
  if (digest !== null && digest !== undefined) {
    if (type !== 'basis_authorize') throw new Error('--digest is only valid for basis_authorize');
    if (option !== 'approve') throw new Error('--digest is only valid for basis_authorize --option approve');
    if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error('--digest must be 64 lowercase hex');
  }
  if (type === 'basis_authorize' && option === 'approve' && !digest) {
    throw new Error('basis_authorize approve requires --digest <64-hex>');
  }
  const ownerColumn = owner === 'human' ? 'user' : owner === 'operator' ? 'operator' : null;
  if (!ownerColumn) throw new Error(`unknown decision owner: ${owner} (expected human|operator)`);
  const facts = [];
  if (digest) facts.push(`basis_digest=${digest}`);
  if (type === 'frame_run') facts.push(`candidate_drafting=${authorizeCandidates ? 'authorized' : 'not_authorized'}`);
  // Machine facts come first: a user note that repeats a fact key must not
  // shadow the recorded value for the readers.
  const noteText = [...facts, note].filter(Boolean).join('; ');
  return withLock(runDir, () => {
    const state = readState(runDir);
    const rejection = decisionRejection(runDir, state, type, option);
    if (rejection) throw new Error(rejection);
    let effectiveCandidate = candidate;
    if (type === 'candidate_selection') {
      if (option === 'select' && candidate === 'none' && !candidates) {
        throw new Error('candidate_selection select requires --candidate <id> or --candidates <id,id,id>');
      }
      if (candidates) {
        // One H1 answer records the complete comparison set: 1-3 distinct,
        // existing candidate ids in one row. Baseline/no-action lives outside
        // this column and never counts toward the cap. Only the retry flow may
        // open another round: an unchanged-set H1 reconfirmation, allowed only
        // after an owner PLAN revision that invalidated a recorded PEV-C
        // digest for at least one member.
        const ids = String(candidates).split(',').map((id) => id.trim()).filter(Boolean);
        const prior = comparisonSet(runDir);
        if (prior) {
          if (ids.join(',') !== prior.join(',')) {
            throw new Error('retry confirmation must reconfirm the unchanged comparison set');
          }
          if (retryExhausted(runDir, ids)) {
            throw new Error('retry cap exhausted for the comparison set; the candidate route is terminal-blocked with no H2 or FINAL');
          }
          const revised = ids.some((id) => {
            const recorded = latestPevDigest(runDir, id);
            return recorded !== null && recorded !== planDigest(runDir, id);
          });
          if (!revised) {
            throw new Error('comparison set already confirmed; a retry needs an owner PLAN revision that invalidates a recorded PEV-C digest');
          }
        }
        if (ids.length < 1 || ids.length > 3) {
          throw new Error('the comparison set allows at most 3 user candidates');
        }
        if (new Set(ids).size !== ids.length) {
          throw new Error('comparison set members must be distinct candidate ids');
        }
        for (const id of ids) {
          if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error(`invalid candidate id: ${id}`);
          const dir = path.join(runDir, 'candidates', id);
          if (!files.exists(dir) || !files.stat(dir)?.isDirectory()) {
            throw new Error(`candidate ${id} has no candidates/${id}/ directory`);
          }
        }
        effectiveCandidate = ids.join(',');
      } else if (option === 'select' && candidate !== 'none') {
        // A confirmed set is the H1 fact; one selection may pick a member, but a
        // candidate outside the set would silently replace it (BUG-167).
        const members = comparisonSet(runDir);
        if (members && !members.includes(candidate)) {
          throw new Error('a single selection cannot replace the confirmed comparison set; record a PLAN revision and reconfirm the set');
        }
        if (!/^[A-Za-z0-9._-]+$/.test(candidate)) throw new Error(`invalid candidate id: ${candidate}`);
        const dir = path.join(runDir, 'candidates', candidate);
        if (!files.exists(dir) || !files.stat(dir)?.isDirectory()) {
          throw new Error(`candidate ${candidate} has no candidates/${candidate}/ directory`);
        }
      }
    }
    if (type === 'candidate_disposition') {
      if (option === 'adopt') {
        const briefRes = readJsonObject(runDir, 'assessment/DECISION.json');
        if (!briefRes.ok) {
          if (briefRes.status !== 'absent') {
            throw new Error(`cannot verify adoption guards: assessment/DECISION.json is ${briefRes.status}: ${describeReadFailure(/** @type {import('./read.mjs').ReadFailure} */ (briefRes))}`);
          }
        } else {
          const open = adoptionGuardsOpen(briefRes.value);
          if (open.length > 0) {
            throw new Error(`critical guard unsatisfied; adoption requires verified guard evidence (${open.map((guard) => guard.id).join(', ')})`);
          }
        }
      }
      if (state.run_type === 'decision_review') {
        const setMembers = comparisonSet(runDir);
        if (setMembers && retryExhausted(runDir, setMembers)) {
          throw new Error('candidate route is terminal-blocked: the retry cap is exhausted, so no H2 disposition or FINAL can be recorded');
        }
        effectiveCandidate = resolveDispositionCandidate(runDir, state, candidate, setMembers);
      } else if (candidate !== 'none') {
        throw new Error(`candidate_disposition on ${state.run_type} must not name a candidate`);
      } else {
        effectiveCandidate = 'none';
      }
    }
    const id = nextDecisionId(runDir);
    // A recorded disposition answers the block request that opened it, and the
    // answer is written first: if this file cannot be written the decision is not
    // committed either, so a committed disposition always has its answer.
    if (type === 'block_disposition') {
      appendFeedback(runDir, {
        source: 'system',
        text: `block_disposition ${option}`,
        disposition: 'accepted',
        route: 'human_decision',
        evidence: id,
      });
    }
    const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(effectiveCandidate)} | ${ownerColumn} | confirmed | ${cell(noteText)} |\n`;
    appendContained(runDir, 'decisions/DECISIONS.md', row);
    mutateState(runDir, (next) => {
      next.active_decision = id;
      // A multi-member set is the H1 fact; the single-slot active candidate is
      // only set by a one-member selection (the legacy single-candidate path).
      if (type === 'candidate_selection') {
        if (candidates) {
          const ids = effectiveCandidate.split(',');
          if (ids.length === 1) next.active_candidate = ids[0];
          next.comparison_round = (next.comparison_round ?? 0) + 1;
        } else if (candidate !== 'none') {
          next.active_candidate = candidate;
        }
      } else if (candidate !== 'none') {
        next.active_candidate = candidate;
      }
      if (type === 'block_disposition') {
        if (option === 'block') next.status = 'blocked';
        else if (option === 'supersede') next.status = 'superseded';
        else next.status = state.phase === 'reviewed' ? 'human_review_needed' : 'draft_by_agent';
      } else {
        next.status = 'human_review_needed';
      }
    });
    return id;
  });
}

/** The plan_digest recorded by the newest PEV-C iteration of one candidate. */
function latestPevDigest(runDir, candidate) {
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c');
  const files = caseFiles(runDir);
  if (!files.exists(lane)) return null;
  const iters = files.list(lane)
    .filter((name) => /^iter-(\d+)$/.test(name))
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
  if (iters.length === 0) return null;
  const validate = path.join(lane, iters[iters.length - 1], 'VALIDATE.md');
  if (!files.exists(validate)) return null;
  return headerValue(files.read(validate), 'plan_digest');
}

/** Append one curated feedback row. The DSH session log remains the raw trace. */
export function appendFeedback(runDir, { source = 'human', text, disposition = 'pending', route = 'polish', evidence = '' }) {
  if (typeof text !== 'string' || text.trim() === '') throw new Error('feedback text is required');
  if (!FEEDBACK_SOURCES.includes(source)) {
    throw new Error(`unknown feedback source: ${source} (expected ${FEEDBACK_SOURCES.join('|')})`);
  }
  if (!FEEDBACK_DISPOSITIONS.includes(disposition)) {
    throw new Error(`unknown feedback disposition: ${disposition} (expected ${FEEDBACK_DISPOSITIONS.join('|')})`);
  }
  if (!FEEDBACK_ROUTES.includes(route)) {
    throw new Error(`unknown feedback route: ${route} (expected ${FEEDBACK_ROUTES.join('|')})`);
  }
  return withLock(runDir, () => {
    const state = readState(runDir);
    const file = path.join(runDir, 'human/FEEDBACK.md');
    const files = caseFiles(runDir);
    if (!files.exists(file)) {
      writeAtomic(runDir, 'human/FEEDBACK.md', '# Feedback (append-only)\n\n| timestamp | phase | source | session_id | feedback | disposition | route | evidence |\n|---|---|---|---|---|---|---|---|\n');
    }
    const row = `| ${nowIso()} | ${state.phase} | ${source} | ${state.session_id ?? 'none'} | ${cell(text)} | ${cell(disposition)} | ${cell(route)} | ${cell(evidence)} |\n`;
    appendContained(runDir, 'human/FEEDBACK.md', row);
    return row;
  });
}

/** The latest pending human-decision feedback, used by `bsim status` to warn. */
/**
 * The newest pending block request, or null. A caller may pass an array to be
 * told when the feedback ledger exists but is not a regular file.
 * @param {string} runDir
 * @param {string[] | null} [problems]
 */
export function pendingBlockRequest(runDir, problems = null) {
  const file = path.join(runDir, 'human/FEEDBACK.md');
  const files = caseFiles(runDir);
  const kind = files.kind(file);
  if (kind === 'missing') return null;
  if (kind !== 'file') {
    // A directory or an unreadable entry is not "no pending block": it is an
    // artifact a caller may want to name.
    if (Array.isArray(problems)) problems.push(`human/FEEDBACK.md is ${kind === 'dir' ? 'a directory' : 'unreadable'}, not a regular file`);
    return null;
  }
  let latest = null;
  for (const { cells } of tableRows(parseDocument(files.read(file)))) {
    if (cells.length < 8 || cells[6] !== 'human_decision') continue;
    const [text, source, disposition] = [cells[4], cells[2], cells[5]];
    // Only the writer's own answer resolves a request. A free-form human row on
    // the same route (`bsim feedback --route human_decision`) is not a
    // block_disposition and must not clear one.
    if (source === 'system' && /^block_disposition\b/.test(text)) {
      latest = null;
      continue;
    }
    if (disposition === 'pending') latest = text;
  }
  return latest;
}
