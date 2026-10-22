import path from 'node:path';
import { columnIndex, exists, has, read, sectionTable } from '../md.mjs';

export function checkBasis(runDir) {
  const errors = [];
  const basis = path.join(runDir, 'basis/BASIS.md');
  if (!exists(basis)) return { ok: false, errors: ['missing basis/BASIS.md'] };
  const text = read(basis);
  if (!has(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');

  const table = sectionTable(text, 'Basis Items');
  if (!table) {
    errors.push('missing ## Basis Items table');
  } else {
    const idCol = columnIndex(table.headers, 'basis_id');
    const sourceCol = columnIndex(table.headers, 'source_ref');
    if (idCol < 0 || sourceCol < 0) {
      errors.push('Basis Items needs basis_id and source_ref columns');
    } else {
      const rows = table.data.filter((row) => row.some((cell) => cell !== ''));
      if (rows.length === 0) errors.push('no B-* row');
      for (const row of rows) {
        const id = row[idCol] || '(no basis_id)';
        if (!/^B-\d+/.test(id)) errors.push(`Basis row "${id}" has no B-* basis_id`);
        if (!row[sourceCol]) errors.push(`${id} has no source_ref`);
      }
    }
  }

  const json = path.join(runDir, 'basis/basis.json');
  if (!exists(json)) {
    errors.push('missing basis/basis.json');
  } else {
    try {
      const data = JSON.parse(read(json));
      if (!Array.isArray(data.items)) errors.push('basis.json items must be an array');
    } catch (error) {
      errors.push(`basis.json: ${error.message}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
