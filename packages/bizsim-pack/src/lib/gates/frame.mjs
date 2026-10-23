import path from 'node:path';
import { exists, read, sectionTable } from '../md.mjs';
import { latestDecision } from '../ledger.mjs';
import { readQuestion } from '../navigation.mjs';
import { readState } from '../state.mjs';

function sectionBody(text, heading) {
  const lines = text.split('\n');
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

function placeholder(value) {
  const text = String(value ?? '').trim();
  return text === '' || /^(<.*>|TBD|TODO)$/i.test(text);
}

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
  for (const row of rows) {
    const id = row[columns.id] ?? '(no id)';
    if (!idPattern.test(id)) errors.push(`${heading} row "${id}" has no matching id`);
    for (const name of fields) {
      if (columns[name] >= 0 && placeholder(row[columns[name]])) {
        errors.push(`${heading} ${id} has an empty or placeholder ${name}`);
      }
    }
  }
}

/** H0 frame: one filled GOAL and a confirmed frame_run at intake. */
export function checkFrame(runDir) {
  let state;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (!Number.isInteger(state.run_schema_version)) {
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' };
  }
  const errors = [];
  const file = path.join(runDir, 'frame/GOAL.md');
  if (!exists(file)) {
    errors.push('missing frame/GOAL.md');
  } else {
    const text = read(file);
    for (const heading of ['Objective', 'Intended outcome', 'Decision owner', 'Non-goals', 'Risk posture']) {
      const body = sectionBody(text, heading);
      if (body === null) errors.push(`frame missing ## ${heading}`);
      else if (placeholder(body)) errors.push(`frame ## ${heading} is empty or a placeholder`);
    }
    checkTable(text, 'Success measures', /^SM-\d+$/, ['measure', 'target', 'horizon', 'owner'], errors);
    checkTable(text, 'Fixed constraints', /^FC-\d+$/, ['constraint', 'source'], errors);
    checkTable(text, 'Decision preferences', /^DP-\d+$/, ['preference', 'tradeoff'], errors, { required: false });
  }
  if (state.run_schema_version >= 8 && readQuestion(runDir) === '(H0 pending)') {
    errors.push('RUN.md has no decision question');
  }
  const decision = latestDecision(runDir, 'frame_run', ['intake']);
  if (!decision) errors.push('no frame_run decision at intake');
  else if (decision.option !== 'confirm') errors.push(`latest frame_run option is ${decision.option}, not confirm`);
  return { ok: errors.length === 0, errors };
}
