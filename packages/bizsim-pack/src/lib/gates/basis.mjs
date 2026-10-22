import path from 'node:path';
import { exists, has, read, sectionTable } from '../md.mjs';

const REQUIRED_COLUMNS = [
  'basis_id',
  'role',
  'source_ref',
  'value_kind',
  'materiality',
  'use_mode',
  'status',
  'route_or_revisit',
];

const STATUSES = ['usable', 'conditional', 'missing', 'conflicting', 'stale', 'excluded'];

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exactColumn(headers, name) {
  return headers.indexOf(name);
}

/** The route rule shared by the Markdown row and the JSON item. */
function checkRoute(errors, id, status, materiality, route) {
  if (status && !STATUSES.includes(status)) errors.push(`${id} has unknown status "${status}"`);
  if (materiality === 'decision_critical' && ['missing', 'conflicting'].includes(status)) {
    if (!/^(human_now|hard_stop)\b/i.test(route ?? '')) {
      errors.push(`${id} is decision_critical ${status} but its route is not human_now or hard_stop`);
    }
  }
}

export function checkBasis(runDir) {
  const errors = [];
  const basis = path.join(runDir, 'basis/BASIS.md');
  if (!exists(basis)) return { ok: false, errors: ['missing basis/BASIS.md'] };
  const text = read(basis);
  if (!has(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');

  const markdownIds = new Set();
  const table = sectionTable(text, 'Basis Items');
  if (!table) {
    errors.push('missing ## Basis Items table');
  } else {
    const columns = {};
    for (const name of REQUIRED_COLUMNS) {
      columns[name] = exactColumn(table.headers, name);
      if (columns[name] < 0) errors.push(`Basis Items needs a ${name} column`);
    }
    const rows = table.data.filter((row) => row.some((cell) => cell !== ''));
    if (rows.length === 0) errors.push('no B-* row');
    for (const row of rows) {
      const id = row[columns.basis_id] || '(no basis_id)';
      if (!/^B-\d+/.test(id)) errors.push(`Basis row "${id}" has no B-* basis_id`);
      else if (markdownIds.has(id)) errors.push(`Basis row "${id}" is duplicated`);
      else markdownIds.add(id);
      for (const name of REQUIRED_COLUMNS) {
        if (columns[name] >= 0 && !String(row[columns[name]] ?? '').trim()) {
          errors.push(`${id} has no ${name}`);
        }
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
  const allMarkdownIds = new Set();
  for (const line of text.split('\n')) {
    const match = line.match(/^\|\s*(B-\d+)\s*\|/);
    if (match) allMarkdownIds.add(match[1]);
  }

  const json = path.join(runDir, 'basis/basis.json');
  const jsonIds = new Set();
  if (!exists(json)) {
    errors.push('missing basis/basis.json');
  } else {
    try {
      const data = JSON.parse(read(json));
      if (!Array.isArray(data.items)) {
        errors.push('basis.json items must be an array');
      } else {
        if (data.items.length === 0) errors.push('basis.json items is empty');
        for (const [index, item] of data.items.entries()) {
          const label = isRecord(item) && typeof item.basis_id === 'string' ? item.basis_id : `items[${index}]`;
          if (!isRecord(item)) {
            errors.push(`${label} is not an object`);
            continue;
          }
          if (typeof item.basis_id !== 'string' || !/^B-\d+/.test(item.basis_id)) {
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
          checkRoute(errors, label, item.status, item.materiality, item.route_or_revisit);
        }
      }
    } catch (error) {
      errors.push(`basis.json: ${error.message}`);
    }
  }

  if (allMarkdownIds.size > 0 && jsonIds.size > 0) {
    for (const id of allMarkdownIds) if (!jsonIds.has(id)) errors.push(`${id} is missing from basis.json`);
    for (const id of jsonIds) if (!allMarkdownIds.has(id)) errors.push(`${id} is missing from the Markdown tables`);
  }
  return { ok: errors.length === 0, errors };
}
