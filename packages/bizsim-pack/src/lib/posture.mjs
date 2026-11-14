import path from 'node:path';
import { exists, read } from './read.mjs';
import { sectionTable } from './md.mjs';

/** The three declared rows; `conventions` is optional and free text. */
export const POSTURE_FIELDS = ['family', 'evidence', 'output'];
export const POSTURE_OPTIONAL_FIELDS = ['conventions'];
export const POSTURE_SOURCES = ['declared', 'derived', 'default'];
export const POSTURE_VALUES = {
  family: [
    'underwriting',
    'strategic-positioning',
    'operational-feasibility',
    'decision-analysis',
    'diligence',
    'scenario-planning',
  ],
  evidence: ['bp_only', 'public_research', 'internal_data', 'named_human'],
  output: ['brief', 'one_pager', 'board_memo'],
};

const PLACEHOLDER = /^(<.*>|TBD|TODO)$/i;

function placeholder(value) {
  const text = String(value ?? '').trim();
  return text === '' || PLACEHOLDER.test(text);
}

/** Count Markdown table starts inside the (first) `## Run posture` section. */
function postureTableCount(text) {
  const lines = String(text ?? '').split('\n');
  const pattern = /^##\s+Run posture\s*$/i;
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return 0;
  let count = 0;
  let inTable = false;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (/^##\s+/.test(line)) break;
    const isRow = line.startsWith('|');
    if (isRow && !inTable) count += 1;
    inTable = isRow;
  }
  return count;
}

/**
 * Parse the `## Run posture` table from a frame. A run without the table is not
 * an error here: the frame gate decides whether the run's schema requires it.
 * @returns {{ present: boolean, rows: Array<{field: string, value: string, source: string, note: string}>, errors: string[] }}
 */
export function parsePosture(text) {
  const headings = String(text ?? '')
    .split('\n')
    .filter((line) => /^##\s+Run posture\s*$/i.test(line.trim())).length;
  // A second heading or a second table under one heading is the same defect:
  // per-section readers silently keep the first, so a hand-merged frame can
  // carry two contradictory postures while the gate stays green.
  if (headings > 1 || postureTableCount(text) > 1) {
    return { present: true, rows: [], errors: ['## Run posture appears more than once'] };
  }
  const table = sectionTable(text, 'Run posture');
  if (!table) return { present: false, rows: [], errors: [] };
  const errors = [];
  const columns = {};
  for (const name of ['field', 'value', 'source', 'note']) {
    columns[name] = table.headers.indexOf(name);
    if (columns[name] < 0) errors.push(`## Run posture needs a ${name} column`);
  }
  const rows = [];
  for (const cells of table.data) {
    if (!cells.some((cell) => cell !== '')) continue;
    const row = {
      field: cells[columns.field] ?? '',
      value: cells[columns.value] ?? '',
      source: cells[columns.source] ?? '',
      note: cells[columns.note] ?? '',
    };
    rows.push(row);
  }
  const seen = new Set();
  for (const row of rows) {
    const label = row.field || '(no field)';
    if (!row.field) {
      errors.push('## Run posture has a row without a field');
      continue;
    }
    if (seen.has(row.field)) errors.push(`## Run posture has a duplicate ${row.field} row`);
    seen.add(row.field);
    if (!POSTURE_FIELDS.includes(row.field) && !POSTURE_OPTIONAL_FIELDS.includes(row.field)) {
      errors.push(`## Run posture field "${row.field}" is not a known field`);
      continue;
    }
    if (placeholder(row.value)) errors.push(`## Run posture ${label} has an empty or placeholder value`);
    else if (POSTURE_VALUES[row.field] && !POSTURE_VALUES[row.field].includes(row.value)) {
      errors.push(`## Run posture ${label} value "${row.value}" is not one of ${POSTURE_VALUES[row.field].join('|')}`);
    }
    if (!POSTURE_SOURCES.includes(row.source)) {
      errors.push(`## Run posture ${label} source must be ${POSTURE_SOURCES.join('|')}`);
    }
    if (row.source === 'derived' && placeholder(row.note)) {
      errors.push(`## Run posture ${label} is derived and needs a real note`);
    }
  }
  for (const field of POSTURE_FIELDS) {
    if (!seen.has(field)) errors.push(`## Run posture is missing the ${field} row`);
  }
  return { present: true, rows, errors };
}

/** Read the posture from a run's frame. Missing frame is not an error here. */
export function readPosture(runDir) {
  const file = path.join(runDir, 'frame/GOAL.md');
  if (!exists(file)) return { present: false, rows: [], errors: [] };
  return parsePosture(read(file));
}

/** One derived line for the compass; `none` when the table is absent or invalid. */
export function postureSummary(runDir) {
  const posture = readPosture(runDir);
  if (!posture.present || posture.errors.length > 0) return 'none';
  const value = Object.fromEntries(posture.rows.map((row) => [row.field, row.value]));
  return POSTURE_FIELDS.map((field) => `${field}=${value[field]}`).join(', ');
}
