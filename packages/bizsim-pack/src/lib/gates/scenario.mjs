import path from 'node:path';
import { columnIndex, exists, read, sectionTable } from '../md.mjs';

const DERIVED_COLUMNS = ['metric_id', 'formula', 'input_basis_refs', 'output'];

function exactColumn(headers, name) {
  return headers.indexOf(name);
}

function checkDerived(text, errors) {
  const table = sectionTable(text, 'Derived Metrics');
  if (!table) {
    errors.push('missing ## Derived Metrics table');
    return;
  }
  const columns = {};
  for (const name of DERIVED_COLUMNS) {
    columns[name] = exactColumn(table.headers, name);
    if (columns[name] < 0) errors.push(`Derived Metrics needs a ${name} column`);
  }
  const rows = table.data.filter((row) => row.some((cell) => cell !== ''));
  if (rows.length === 0) {
    errors.push('Derived Metrics has no row');
    return;
  }
  for (const row of rows) {
    const id = row[columns.metric_id] || '(no metric_id)';
    if (!String(row[columns.formula] ?? '').trim()) errors.push(`derived metric ${id} has no formula`);
    if (!/B-\d+/.test(row[columns.input_basis_refs] ?? '')) errors.push(`derived metric ${id} has no B-* input`);
    if (!String(row[columns.output] ?? '').trim()) errors.push(`derived metric ${id} has no output`);
  }
}

export function checkScenario(runDir) {
  const errors = [];
  const file = path.join(runDir, 'scenarios/SCENARIOS.md');
  if (!exists(file)) return { ok: false, errors: ['missing scenarios/SCENARIOS.md'] };
  const text = read(file);

  const drivers = sectionTable(text, 'Driver Tree');
  if (!drivers) {
    errors.push('missing ## Driver Tree table');
  } else {
    const idCol = columnIndex(drivers.headers, 'driver_id');
    const formulaCol = columnIndex(drivers.headers, 'formula');
    const refsCol = columnIndex(drivers.headers, 'input_basis_refs');
    if (formulaCol < 0 || refsCol < 0) {
      errors.push('Driver Tree needs formula and input_basis_refs columns');
    } else {
      const rows = drivers.data.filter((row) => row.some((cell) => cell !== ''));
      if (rows.length === 0) errors.push('Driver Tree has no driver rows');
      for (const row of rows) {
        const name = idCol >= 0 && row[idCol] ? row[idCol] : '?';
        if (!row[formulaCol]) errors.push(`driver ${name} has no formula`);
        if (!/B-\d+/.test(row[refsCol] ?? '')) errors.push(`driver ${name} has no B-* basis ref`);
      }
    }
  }

  checkDerived(text, errors);

  const matrix = sectionTable(text, 'Scenario Matrix');
  if (!matrix) {
    errors.push('missing ## Scenario Matrix table');
  } else {
    const scenarioCol = columnIndex(matrix.headers, 'scenario');
    const triggerCol = columnIndex(matrix.headers, 'trigger');
    const ownerCol = columnIndex(matrix.headers, 'human_owner');
    const reasonCol = exactColumn(matrix.headers, 'no_alternative_reason');
    if (scenarioCol < 0 || triggerCol < 0 || ownerCol < 0) {
      errors.push('Scenario Matrix needs scenario, trigger, and human_owner columns');
    } else {
      const rows = matrix.data.filter((row) => row.some((cell) => cell !== ''));
      const names = rows.map((row) => (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase());
      if (!names.includes('base')) errors.push('Scenario Matrix has no base row');
      if (rows.length === 1) {
        if (reasonCol < 0) errors.push('base-only Scenario Matrix needs a no_alternative_reason column');
        else if (!String(rows[0][reasonCol] ?? '').trim()) {
          errors.push('base-only Scenario Matrix needs a no_alternative_reason value');
        }
      }
      rows.forEach((row, index) => {
        const name = names[index] || `row ${index + 1}`;
        if (!row[triggerCol]) errors.push(`scenario ${name} has no trigger`);
        if (!row[ownerCol]) errors.push(`scenario ${name} has no human_owner`);
      });
    }
  }
  return { ok: errors.length === 0, errors };
}
