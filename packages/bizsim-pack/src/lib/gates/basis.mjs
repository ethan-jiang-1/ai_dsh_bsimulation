import path from 'node:path';
import { caseFiles, describeReadFailure, readJsonObject } from '../read.ts';
import { hasSection, hasSectionContent, sectionTable } from '../md.ts';
import { readRunState } from './read-state.mjs';
import { stateSchemaVersion } from '../state.ts';
import { isRecord } from '../value.ts';
import { parseDocument, registerRows } from '../document.ts';

export const REQUIRED_COLUMNS = [
  'basis_id',
  'role',
  'source_ref',
  'value_kind',
  'materiality',
  'use_mode',
  'status',
  'route_or_revisit',
];

/** The two required sections a scaffolded BASIS.md must declare. */
export const BASIS_SECTIONS = ['Readiness Summary', 'Basis Items'];

const FRAME_ROLES = ['constraint', 'decision_preference'];

const STATUSES = ['usable', 'conditional', 'missing', 'conflicting', 'stale', 'excluded'];

function exactColumn(headers, name) {
  return headers.indexOf(name);
}

/** The run's contract version; 0 for a legacy run or an unreadable state. */
function runVersion(runDir, errors) {
  const result = readRunState(runDir);
  if (result.error !== undefined) {
    errors.push(result.error);
    return 0;
  }
  return stateSchemaVersion(result.state);
}

/** The `FC-*` and `DP-*` ids declared in frame/GOAL.md. */
function frameIds(runDir) {
  const files = caseFiles(runDir);
  const file = path.join(runDir, 'frame/GOAL.md');
  const ids = { FC: new Set(), DP: new Set(), found: files.exists(file) };
  if (!ids.found) return ids;
  const text = files.read(file);
  for (const [heading, prefix] of [['Fixed constraints', 'FC'], ['Decision preferences', 'DP']]) {
    const table = sectionTable(text, heading);
    if (!table) continue;
    const idColumn = table.headers.indexOf('id');
    if (idColumn < 0) continue;
    for (const row of table.data) {
      const id = String(row[idColumn] ?? '').trim();
      if (new RegExp(`^${prefix}-\\d+$`).test(id)) ids[prefix].add(id);
    }
  }
  return ids;
}

function checkFrameRef(errors, label, role, ref, frame) {
  const value = String(ref ?? '').trim();
  const roleName = String(role ?? '').trim();
  if (value === '') {
    if (FRAME_ROLES.includes(roleName)) errors.push(`${label} has no frame_ref for role ${roleName}`);
    return;
  }
  // Spec: "Any non-empty frame_ref SHALL resolve; other roles SHALL leave it empty."
  if (roleName !== '' && !FRAME_ROLES.includes(roleName)) {
    errors.push(`${label} has a frame_ref for role ${roleName}, which must be empty`);
    return;
  }
  const match = /^(FC|DP)-\d+$/.exec(value);
  if (!match) {
    errors.push(`${label} frame_ref "${value}" is not an FC-* or DP-* id`);
    return;
  }
  const ids = match[1] === 'FC' ? frame.FC : frame.DP;
  if (!ids.has(value)) errors.push(`${label} frame_ref "${value}" is not in frame/GOAL.md`);
}

/** The closed enums `role`, `materiality`, and `use_mode` declare. */
const ROLES = ['bp_claim', 'bp_number', 'assumption', 'constraint', 'market_fact', 'operating_rule', 'decision_preference', 'evidence_gap', 'derived_metric'];
const MATERIALITIES = ['decision_critical', 'scenario_material', 'supporting'];
const USE_MODES = ['base', 'scenario', 'sensitivity', 'blocked'];

/**
 * A spelling variant is neither legal nor rule-triggering: `checkRoute` and
 * `checkFrameRef` match exact strings, so an unvalidated "Decision_Critical"
 * would silently disable the rule it was meant to trigger. Fail closed instead.
 */
function checkEnums(errors, label, role, materiality, useMode) {
  const fields = [
    ['role', role, ROLES],
    ['materiality', materiality, MATERIALITIES],
    ['use_mode', useMode, USE_MODES],
  ];
  for (const [name, value, allowed] of fields) {
    const text = String(value ?? '').trim();
    if (text !== '' && !allowed.includes(text)) errors.push(`${label} has unknown ${name} "${text}"`);
  }
}

/** The route rule shared by the Markdown row and the JSON item. */
function checkRoute(errors, id, status, materiality, route) {
  // Trim before matching: `checkEnums` trims too, so a padded value that passes
  // the enum must not then slip past the rule it names.
  const statusName = String(status ?? '').trim();
  const materialityName = String(materiality ?? '').trim();
  if (statusName && !STATUSES.includes(statusName)) errors.push(`${id} has unknown status "${statusName}"`);
  if (materialityName === 'decision_critical' && ['missing', 'conflicting'].includes(statusName)) {
    if (!/^(human_now|hard_stop)\b/i.test(String(route ?? '').trim())) {
      errors.push(`${id} is decision_critical ${status} but its route is not human_now or hard_stop`);
    }
  }
}

/**
 * One ledger, two views: an id in both must declare the same values. `value`
 * and `unit` are excluded on purpose — the Markdown view may carry a unit text
 * where the JSON carries the bare number.
 */
function checkViewAgreement(errors, table, markdownRows, jsonItems) {
  const DECLARED = ['role', 'source_ref', 'value_kind', 'materiality', 'use_mode', 'status', 'route_or_revisit', 'frame_ref'];
  for (const [id, item] of jsonItems) {
    const row = markdownRows.get(id);
    if (!row || !table) continue;
    for (const field of DECLARED) {
      const column = table.headers.indexOf(field);
      if (column < 0) continue;
      // Authored cells may wrap a value in backticks or pad it; compare the value.
      const cellValue = (raw) => String(raw ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
      const left = cellValue(item[field]);
      const right = cellValue(row[column]);
      if (left !== right) errors.push(`${id} basis.json ${field} "${left}" != Basis Items "${right}"`);
    }
  }
}

/** The JSON view of the ledger: ids, items by id, and every per-item rule. */
function checkJsonView(runDir, errors, frame, requireFrame) {
  const jsonIds = new Set();
  const jsonItems = new Map();
  const result = readJsonObject(runDir, 'basis/basis.json');
  if (!result.ok) {
    errors.push(result.status === 'absent' ? 'missing basis/basis.json' : `basis.json: ${describeReadFailure(/** @type {any} */ (result))}`);
    return { jsonIds, jsonItems };
  }
  const data = result.value;
  if (!Array.isArray(data.items)) {
    errors.push('basis.json items must be an array');
    return { jsonIds, jsonItems };
  }
  if (data.items.length === 0) errors.push('basis.json items is empty');
  for (const [index, item] of data.items.entries()) {
    const label = isRecord(item) && typeof item.basis_id === 'string' ? item.basis_id : `items[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${label} is not an object`);
      continue;
    }
    if (typeof item.basis_id === 'string') jsonItems.set(item.basis_id, item);
    if (typeof item.basis_id !== 'string' || !/^B-\d+$/.test(item.basis_id)) {
      errors.push(`${label} has no B-* basis_id`);
    } else if (jsonIds.has(item.basis_id)) {
      errors.push(`${label} is duplicated`);
    } else {
      jsonIds.add(item.basis_id);
    }
    for (const key of REQUIRED_COLUMNS) {
      if (typeof item[key] !== 'string' || item[key].trim() === '') {
        errors.push(`${label} has no ${key}`);
      }
    }
    checkEnums(errors, label, item.role, item.materiality, item.use_mode);
    if (requireFrame) {
      if (typeof item.frame_ref !== 'string') errors.push(`${label} has no frame_ref`);
      else checkFrameRef(errors, label, item.role, item.frame_ref, frame);
    }
    checkRoute(errors, label, item.status, item.materiality, item.route_or_revisit);
  }
  return { jsonIds, jsonItems };
}

export function checkBasis(runDir) {
  const files = caseFiles(runDir);
  const errors = [];
  const requireFrame = runVersion(runDir, errors) >= 3;
  const frame = requireFrame ? frameIds(runDir) : null;
  if (frame && !frame.found) errors.push('missing frame/GOAL.md');

  const basis = path.join(runDir, 'basis/BASIS.md');
  if (!files.exists(basis)) {
    errors.push('missing basis/BASIS.md');
    return { ok: false, errors };
  }
  const text = files.read(basis);
  if (!hasSection(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');
  else if (!hasSectionContent(text, 'Readiness Summary')) errors.push('## Readiness Summary has no data rows');

  const markdownIds = new Set();
  const markdownRows = new Map();
  const table = sectionTable(text, 'Basis Items');
  if (!table) {
    errors.push('missing ## Basis Items table');
  } else {
    const columns = {};
    for (const name of REQUIRED_COLUMNS) {
      columns[name] = exactColumn(table.headers, name);
      if (columns[name] < 0) errors.push(`Basis Items needs a ${name} column`);
    }
    const frameColumn = requireFrame ? exactColumn(table.headers, 'frame_ref') : -1;
    if (requireFrame && frameColumn < 0) errors.push('Basis Items needs a frame_ref column');
    const rows = table.data.filter((row) => row.some((cell) => cell !== ''));
    if (rows.length === 0) errors.push('no B-* row');
    for (const row of rows) {
      const rowId = row[columns.basis_id];
      if (rowId && !markdownRows.has(rowId)) markdownRows.set(rowId, row);
      const id = row[columns.basis_id] || '(no basis_id)';
      if (!/^B-\d+$/.test(id)) errors.push(`Basis row "${id}" has no B-* basis_id`);
      else if (markdownIds.has(id)) errors.push(`Basis row "${id}" is duplicated`);
      else markdownIds.add(id);
      for (const name of REQUIRED_COLUMNS) {
        if (columns[name] >= 0 && !String(row[columns[name]] ?? '').trim()) {
          errors.push(`${id} has no ${name}`);
        }
      }
      checkEnums(errors, id, row[columns.role], row[columns.materiality], row[columns.use_mode]);
      if (requireFrame) {
        checkFrameRef(errors, id, row[columns.role], frameColumn >= 0 ? row[frameColumn] : '', frame);
      }
      checkRoute(
        errors,
        id,
        row[columns.status],
        row[columns.materiality],
        row[columns.route_or_revisit],
      );
    }
  }

  // A conflict register may be a second human table; the id must still be a
  // full basis.json item, so cross-check against every table row in the file.
  const allMarkdownIds = new Set(registerRows(parseDocument(text), /^B-\d+$/).map((cells) => cells[0]));

  const { jsonIds, jsonItems } = checkJsonView(runDir, errors, frame, requireFrame);

  if ((allMarkdownIds.size > 0 || table) && jsonIds.size > 0) {
    for (const id of allMarkdownIds) if (!jsonIds.has(id)) errors.push(`${id} is missing from basis.json`);
    for (const id of jsonIds) if (!allMarkdownIds.has(id)) errors.push(`${id} is missing from the Markdown tables`);
  }
  checkViewAgreement(errors, table, markdownRows, jsonItems);
  return { ok: errors.length === 0, errors };
}
