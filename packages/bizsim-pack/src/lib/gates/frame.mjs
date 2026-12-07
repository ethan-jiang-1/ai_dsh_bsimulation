import path from 'node:path';
import { caseFiles } from '../read.ts';
import { isPlaceholderText } from '../document.ts';
import { sectionBody, sectionTable } from '../md.ts';
import { latestDecision } from '../ledger.ts';
import { readQuestion } from '../run-question.ts';
import { readState, stateSchemaVersion } from '../state.ts';
import { parsePosture } from '../posture.ts';

function placeholder(value) {
  return isPlaceholderText(value);
}

/** The required prose sections a filled GOAL.md must declare. */
export const FRAME_SECTIONS = ['Objective', 'Intended outcome', 'Decision owner', 'Non-goals', 'Risk posture'];

/** The required/optional tables a filled GOAL.md must declare, with their id and fields. */
export const FRAME_TABLES = [
  { heading: 'Success measures', idPattern: /^SM-\d+$/, fields: ['measure', 'target', 'horizon', 'owner'], required: true },
  { heading: 'Fixed constraints', idPattern: /^FC-\d+$/, fields: ['constraint', 'source'], required: true },
  { heading: 'Decision preferences', idPattern: /^DP-\d+$/, fields: ['preference', 'tradeoff'], required: false },
];

/** The run-posture section required at schema >= 11. */
export const FRAME_POSTURE_SECTION = 'Run posture';

function checkTable(text, heading, idPattern, fields, errors, { required = true } = {}) {
  const table = sectionTable(text, heading);
  if (!table) {
    if (required) errors.push(`missing ## ${heading} table`);
    return;
  }
  const columns = {};
  for (const name of ['id', ...fields]) {
    columns[name] = table.headers.indexOf(name);
    if (columns[name] < 0) errors.push(`## ${heading} needs a ${name} column`);
  }
  const rows = table.data.filter((cells) => cells.some((cell) => cell !== ''));
  if (required && rows.length === 0) errors.push(`## ${heading} has no row`);
  const seen = new Set();
  for (const row of rows) {
    const id = row[columns.id] ?? '(no id)';
    if (!idPattern.test(id)) errors.push(`${heading} row "${id}" has no matching id`);
    else if (seen.has(id)) errors.push(`${heading} row ${id} is duplicated`);
    else seen.add(id);
    for (const name of fields) {
      if (columns[name] >= 0 && placeholder(row[columns[name]])) {
        errors.push(`${heading} ${id} has an empty or placeholder ${name}`);
      }
    }
  }
}

/** H0 frame: one filled GOAL and a confirmed frame_run at intake. */
export function checkFrame(runDir) {
  const files = caseFiles(runDir);
  let state;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (!Number.isInteger(state.run_schema_version)) {
    // The explicit-H0-confirm boundary applies to every schema: a legacy run
    // without a confirm row stays pending and cannot advance. No migration.
    const decision = latestDecision(runDir, 'frame_run', ['intake']);
    if (decision?.option !== 'confirm') {
      return { ok: false, legacy: true, errors: ['legacy run: no frame_run confirm at intake; the question stays pending'] };
    }
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version; H0 confirm verified' };
  }
  const errors = [];
  const file = path.join(runDir, 'frame/GOAL.md');
  if (!files.exists(file)) {
    errors.push('missing frame/GOAL.md');
  } else {
    const text = files.read(file);
    for (const heading of FRAME_SECTIONS) {
      const body = sectionBody(text, heading);
      if (body === null) errors.push(`frame missing ## ${heading}`);
      else if (placeholder(body)) errors.push(`frame ## ${heading} is empty or a placeholder`);
    }
    for (const table of FRAME_TABLES) {
      checkTable(text, table.heading, table.idPattern, table.fields, errors, { required: table.required });
    }
    if (stateSchemaVersion(state) >= 11) {
      const posture = parsePosture(text);
      if (!posture.present) errors.push('missing ## Run posture table');
      else errors.push(...posture.errors);
    }
  }
  if (stateSchemaVersion(state) >= 8 && readQuestion(runDir) === '(H0 pending)') {
    errors.push('RUN.md decision question is missing or pending H0 confirmation');
  }
  const decision = latestDecision(runDir, 'frame_run', ['intake']);
  if (!decision) errors.push('no frame_run decision at intake');
  else if (decision.option !== 'confirm') errors.push(`latest frame_run option is ${decision.option}, not confirm`);
  return { ok: errors.length === 0, errors };
}
