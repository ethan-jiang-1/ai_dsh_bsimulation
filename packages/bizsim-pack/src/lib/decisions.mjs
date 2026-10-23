import fs from 'node:fs';
import path from 'node:path';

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
