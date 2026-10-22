import fs from 'node:fs';
import path from 'node:path';
import { mutateState, nowIso, readState } from './state.mjs';

export function appendCheckLog(runDir, gate, ok, detail = '') {
  const file = path.join(runDir, 'logs/checks.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const row = `| ${nowIso()} | ${gate} | ${ok ? 'PASS' : 'FAIL'} | ${String(detail).replaceAll('|', '\\|')} |\n`;
  fs.appendFileSync(file, row, 'utf8');
}

export function appendJournal(runDir, actor, text) {
  const file = path.join(runDir, 'journal.md');
  const entry = `\n## ${nowIso()} · ${actor}\n\n${text}\n`;
  fs.appendFileSync(file, entry, 'utf8');
}

export function appendDecision(runDir, { type, option, candidate = 'none', note = '', owner = 'human' }) {
  const ownerColumn = owner === 'human' ? 'user' : owner === 'operator' ? 'operator' : null;
  if (!ownerColumn) throw new Error(`unknown decision owner: ${owner} (expected human|operator)`);
  const decisions = path.join(runDir, 'decisions/DECISIONS.md');
  const state = readState(runDir);
  const id = `DEC-${String(state.revision + 1).padStart(3, '0')}`;
  const row = `| ${id} | ${type} | ${state.phase} | ${option} | ${candidate} | ${ownerColumn} | confirmed | ${note.replaceAll('|', '\\|')} |\n`;
  fs.appendFileSync(decisions, row, 'utf8');
  mutateState(runDir, (next) => {
    next.active_decision = id;
    if (candidate !== 'none') next.active_candidate = candidate;
    next.status = 'human_review_needed';
  });
  return id;
}

/** Append one curated feedback row. The DSH session log remains the raw trace. */
export function appendFeedback(runDir, { source = 'human', text, disposition = 'pending', evidence = '' }) {
  if (typeof text !== 'string' || text.trim() === '') throw new Error('feedback text is required');
  const state = readState(runDir);
  const file = path.join(runDir, 'human/FEEDBACK.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, '# Feedback (append-only)\n\n| timestamp | phase | source | session_id | feedback | disposition | evidence |\n|---|---|---|---|---|---|---|\n', 'utf8');
  }
  const row = `| ${nowIso()} | ${state.phase} | ${source} | ${state.session_id ?? 'none'} | ${text.replaceAll('|', '\\|')} | ${disposition} | ${String(evidence).replaceAll('|', '\\|')} |\n`;
  fs.appendFileSync(file, row, 'utf8');
  return row;
}
