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

export function appendDecision(runDir, { type, option, candidate = 'none', note = '', owner = 'human' }) {
  const ownerColumn = owner === 'human' ? 'user' : owner === 'operator' ? 'operator' : null;
  if (!ownerColumn) throw new Error(`unknown decision owner: ${owner} (expected human|operator)`);
  return withLock(runDir, () => {
    const decisions = path.join(runDir, 'decisions/DECISIONS.md');
    const state = readState(runDir);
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
