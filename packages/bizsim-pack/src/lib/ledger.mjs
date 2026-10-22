import fs from 'node:fs';
import path from 'node:path';
import { mutateState, nowIso, readState, withLock } from './state.mjs';

function cell(value) {
  return String(value).replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ');
}

export function appendCheckLog(runDir, gate, ok, detail = '') {
  const file = path.join(runDir, 'logs/checks.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const row = `| ${nowIso()} | ${gate} | ${ok ? 'PASS' : 'FAIL'} | ${cell(detail)} |\n`;
  fs.appendFileSync(file, row, 'utf8');
}

export function appendJournal(runDir, actor, text) {
  const file = path.join(runDir, 'journal.md');
  const entry = `\n## ${nowIso()} · ${actor}\n\n${text}\n`;
  fs.appendFileSync(file, entry, 'utf8');
}

/** Next free DEC-NNN, derived from the ledger rather than the state revision. */
function nextDecisionId(runDir) {
  const file = path.join(runDir, 'decisions/DECISIONS.md');
  let highest = 0;
  if (fs.existsSync(file)) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/^\|\s*DEC-(\d+)\s*\|/gm)) {
      highest = Math.max(highest, Number(match[1]));
    }
  }
  return `DEC-${String(highest + 1).padStart(3, '0')}`;
}

export const DECISION_TYPES = ['frame_run', 'basis_authorize', 'review_route', 'research_approve', 'block_disposition', 'candidate_selection', 'candidate_disposition'];
export const FEEDBACK_SOURCES = ['human', 'system'];
export const FEEDBACK_DISPOSITIONS = ['pending', 'accepted', 'deferred', 'rejected'];
export const FEEDBACK_ROUTES = ['polish', 'rerun', 'new_run', 'new_project', 'human_decision'];

/** The finite option set for each decision type that has one; candidate types are I4. */
const DECISION_OPTIONS = {
  frame_run: ['confirm', 'revise', 'stop'],
  basis_authorize: ['approve', 'revise', 'stop'],
  review_route: ['finalize', 'candidates', 'stop'],
  research_approve: ['approve', 'revise', 'reject'],
  block_disposition: ['block', 'resume', 'supersede'],
  candidate_selection: ['select', 'build_alternatives', 'revise'],
  candidate_disposition: ['adopt', 'revise', 'alternative', 'reject'],
};

/** Types that may only be recorded at a named phase (the row's node). */
const DECISION_PHASES = {
  frame_run: ['intake'],
  basis_authorize: ['basis'],
  review_route: ['reviewed'],
  research_approve: ['intake', 'framed'],
  candidate_selection: ['reviewed'],
  candidate_disposition: ['reviewed', 'validated'],
};

/** Parse the decision ledger into rows; the note is optional. */
export function decisionRows(runDir) {
  const file = path.join(runDir, 'decisions/DECISIONS.md');
  if (!fs.existsSync(file)) return [];
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!/^\|\s*DEC-\d+\s*\|/.test(line.trim())) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (cells.length < 7) continue;
    rows.push({
      id: cells[0],
      type: cells[1],
      phase: cells[2],
      option: cells[3],
      candidate: cells[4],
      owner: cells[5],
      status: cells[6],
      note: cells[7] ?? '',
    });
  }
  return rows;
}

/** Latest row of one type, optionally restricted to the row's phase. */
export function latestDecision(runDir, type, phases = null) {
  const rows = decisionRows(runDir).filter((row) => row.type === type && (!phases || phases.includes(row.phase)));
  return rows.at(-1) ?? null;
}

/** Read one `key=value` token from a decision note. */
export function decisionNoteValue(note, key) {
  const match = String(note ?? '').match(new RegExp(`${key}=([^;\\s]+)`));
  return match?.[1] ?? null;
}

export function appendDecision(runDir, { type, option, candidate = 'none', note = '', owner = 'human', digest = null }) {
  if (!DECISION_TYPES.includes(type)) {
    throw new Error(`unknown decision type: ${type} (expected ${DECISION_TYPES.join('|')})`);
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
  const noteText = digest ? [note, `basis_digest=${digest}`].filter(Boolean).join('; ') : note;
  return withLock(runDir, () => {
    const decisions = path.join(runDir, 'decisions/DECISIONS.md');
    const state = readState(runDir);
    if (state.phase === 'closed') throw new Error('cannot record a decision on a closed run; its status is terminal');
    if (state.status === 'superseded') throw new Error('run is superseded; it accepts no decisions');
    if (type === 'block_disposition') {
      if (option === 'block' && state.status !== 'blocked') {
        // Allowed from an ordinary status; a second block on an already blocked run is a no-op error.
      } else if (option === 'block') {
        throw new Error('run is already blocked');
      }
      if (option === 'resume' && state.status !== 'blocked') throw new Error('run is not blocked');
      if (option === 'supersede' && state.status === 'superseded') throw new Error('run is already superseded');
    } else if (state.status === 'blocked') {
      throw new Error('run is blocked; record block_disposition resume first');
    }
    const allowed = DECISION_PHASES[type];
    if (allowed && !allowed.includes(state.phase)) {
      throw new Error(`${type} is recorded at ${allowed.join(' or ')} (current: ${state.phase})`);
    }
    let effectiveCandidate = candidate;
    if (type === 'candidate_selection') {
      if (option === 'select' && candidate === 'none') {
        throw new Error('candidate_selection select requires --candidate <id>');
      }
      if (candidate !== 'none') {
        if (!/^[A-Za-z0-9._-]+$/.test(candidate)) throw new Error(`invalid candidate id: ${candidate}`);
        const dir = path.join(runDir, 'candidates', candidate);
        if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
          throw new Error(`candidate ${candidate} has no candidates/${candidate}/ directory`);
        }
      }
    }
    if (type === 'candidate_disposition') {
      if (state.run_type === 'decision_review') {
        if (!state.active_candidate) throw new Error('candidate_disposition requires an active candidate');
        if (candidate !== 'none' && candidate !== state.active_candidate) {
          throw new Error(`candidate_disposition candidate ${candidate} is not the active candidate ${state.active_candidate}`);
        }
        effectiveCandidate = candidate === 'none' ? state.active_candidate : candidate;
      } else if (candidate !== 'none') {
        throw new Error(`candidate_disposition on ${state.run_type} must not name a candidate`);
      } else {
        effectiveCandidate = 'none';
      }
    }
    const id = nextDecisionId(runDir);
    const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(effectiveCandidate)} | ${ownerColumn} | confirmed | ${cell(noteText)} |\n`;
    fs.appendFileSync(decisions, row, 'utf8');
    mutateState(runDir, (next) => {
      next.active_decision = id;
      if (candidate !== 'none') next.active_candidate = candidate;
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
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '# Feedback (append-only)\n\n| timestamp | phase | source | session_id | feedback | disposition | route | evidence |\n|---|---|---|---|---|---|---|---|\n', 'utf8');
    }
    const row = `| ${nowIso()} | ${state.phase} | ${source} | ${state.session_id ?? 'none'} | ${cell(text)} | ${cell(disposition)} | ${cell(route)} | ${cell(evidence)} |\n`;
    fs.appendFileSync(file, row, 'utf8');
    return row;
  });
}

/** The latest pending human-decision feedback, used by `bsim status` to warn. */
export function pendingBlockRequest(runDir) {
  const file = path.join(runDir, 'human/FEEDBACK.md');
  if (!fs.existsSync(file)) return null;
  let latest = null;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!/^\|/.test(line.trim()) || /^\|\s*[-:]+/.test(line.trim())) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (cells.length >= 7 && cells[5] === 'pending' && cells[6] === 'human_decision') latest = cells[4];
  }
  return latest;
}

/** True when the run's decision ledger holds a row of the given decision type. */
export function hasDecisionType(runDir, type) {
  const file = path.join(runDir, 'decisions/DECISIONS.md');
  if (!fs.existsSync(file)) return false;
  const pattern = new RegExp(`^\\|\\s*DEC-\\d+\\s*\\|\\s*${type}\\s*\\|`, 'm');
  return pattern.test(fs.readFileSync(file, 'utf8'));
}

/** True when a row of `type` was recorded at one of `phases` (the row's node). */
export function hasDecisionTypeAt(runDir, type, phases) {
  const file = path.join(runDir, 'decisions/DECISIONS.md');
  if (!fs.existsSync(file)) return false;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (cells.length < 3) continue;
    if (cells[0].startsWith('DEC-') && cells[1] === type && phases.includes(cells[2])) return true;
  }
  return false;
}
