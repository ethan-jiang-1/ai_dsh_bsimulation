import path from 'node:path';
import { columnIndex, exists, read, sectionTable } from '../md.mjs';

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

  const matrix = sectionTable(text, 'Scenario Matrix');
  if (!matrix) {
    errors.push('missing ## Scenario Matrix table');
  } else {
    const scenarioCol = columnIndex(matrix.headers, 'scenario');
    const triggerCol = columnIndex(matrix.headers, 'trigger');
    const ownerCol = columnIndex(matrix.headers, 'human_owner');
    if (scenarioCol < 0 || triggerCol < 0 || ownerCol < 0) {
      errors.push('Scenario Matrix needs scenario, trigger, and human_owner columns');
    } else {
      const rows = matrix.data.filter((row) => row.some((cell) => cell !== ''));
      const names = rows.map((row) => (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase());
      if (!names.includes('base')) errors.push('Scenario Matrix has no base row');
      if (rows.length < 2) errors.push('Scenario Matrix needs base plus one alternative');
      rows.forEach((row, index) => {
        const name = names[index] || `row ${index + 1}`;
        if (!row[triggerCol]) errors.push(`scenario ${name} has no trigger`);
        if (!row[ownerCol]) errors.push(`scenario ${name} has no human_owner`);
      });
    }
  }
  return { ok: errors.length === 0, errors };
}
