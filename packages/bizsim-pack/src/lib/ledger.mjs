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

export const DECISION_TYPES = ['frame_run', 'review_route', 'candidate_selection', 'candidate_disposition'];
export const FEEDBACK_SOURCES = ['human', 'system'];
export const FEEDBACK_DISPOSITIONS = ['pending', 'accepted', 'deferred', 'rejected'];

/** Types that may only be recorded at a named review-route phase. */
const DECISION_PHASES = {
  candidate_disposition: ['reviewed', 'validated'],
};

export function appendDecision(runDir, { type, option, candidate = 'none', note = '', owner = 'human' }) {
  if (!DECISION_TYPES.includes(type)) {
    throw new Error(`unknown decision type: ${type} (expected ${DECISION_TYPES.join('|')})`);
  }
  const ownerColumn = owner === 'human' ? 'user' : owner === 'operator' ? 'operator' : null;
  if (!ownerColumn) throw new Error(`unknown decision owner: ${owner} (expected human|operator)`);
  return withLock(runDir, () => {
    const decisions = path.join(runDir, 'decisions/DECISIONS.md');
    const state = readState(runDir);
    if (state.phase === 'closed') throw new Error('cannot record a decision on a closed run; its status is terminal');
    const allowed = DECISION_PHASES[type];
    if (allowed && !allowed.includes(state.phase)) {
      throw new Error(`${type} is recorded at ${allowed.join(' or ')} (current: ${state.phase})`);
    }
    const id = nextDecisionId(runDir);
    const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(candidate)} | ${ownerColumn} | confirmed | ${cell(note)} |\n`;
    fs.appendFileSync(decisions, row, 'utf8');
    mutateState(runDir, (next) => {
      next.active_decision = id;
      if (candidate !== 'none') next.active_candidate = candidate;
      next.status = 'human_review_needed';
    });
    return id;
  });
}

/** Append one curated feedback row. The DSH session log remains the raw trace. */
export function appendFeedback(runDir, { source = 'human', text, disposition = 'pending', evidence = '' }) {
  if (typeof text !== 'string' || text.trim() === '') throw new Error('feedback text is required');
  if (!FEEDBACK_SOURCES.includes(source)) {
    throw new Error(`unknown feedback source: ${source} (expected ${FEEDBACK_SOURCES.join('|')})`);
  }
  if (!FEEDBACK_DISPOSITIONS.includes(disposition)) {
    throw new Error(`unknown feedback disposition: ${disposition} (expected ${FEEDBACK_DISPOSITIONS.join('|')})`);
  }
  return withLock(runDir, () => {
    const state = readState(runDir);
    const file = path.join(runDir, 'human/FEEDBACK.md');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '# Feedback (append-only)\n\n| timestamp | phase | source | session_id | feedback | disposition | evidence |\n|---|---|---|---|---|---|---|\n', 'utf8');
    }
    const row = `| ${nowIso()} | ${state.phase} | ${source} | ${state.session_id ?? 'none'} | ${cell(text)} | ${cell(disposition)} | ${cell(evidence)} |\n`;
    fs.appendFileSync(file, row, 'utf8');
    return row;
  });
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
