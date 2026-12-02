import path from 'node:path';
import { computeMetric, numericBasisValues } from '../calc.mjs';
import { isPlaceholderText } from '../document.mjs';
import { caseFiles, readJsonObject } from '../read.mjs';
import { columnIndex, sectionContentLines, sectionTable } from '../md.mjs';
import { readState } from '../state.mjs';

const DERIVED_COLUMNS = ['metric_id', 'formula', 'input_basis_refs', 'output'];
const V6_DERIVED_COLUMNS = ['metric_id', 'formula', 'formula_ref', 'input_basis_refs', 'output', 'unit', 'time_scope'];

function exactColumn(headers, name) {
  return headers.indexOf(name);
}

function numberFrom(value) {
  const text = String(value ?? '').replaceAll(',', '').trim();
  if (text === '') return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function basisValues(runDir, errors) {
  const result = readJsonObject(runDir, 'basis/basis.json');
  const values = new Map();
  if (!result.ok) {
    if (result.status === 'absent') errors.push('missing basis/basis.json for the calculator');
    else errors.push(`basis.json: ${result.error?.message ?? result.status}`);
    return values;
  }
  for (const [basisId, value] of numericBasisValues(result.value.items)) values.set(basisId, value);
  return values;
}

function checkDerivedRow(row, columns, entries, values, seen, errors) {
  const id = row[columns.metric_id] || '(no metric_id)';
  if (seen.has(id)) errors.push(`derived metric ${id} is duplicated`);
  seen.add(id);
  if (!String(row[columns.formula] ?? '').trim()) errors.push(`derived metric ${id} has no formula`);
  if (!String(row[columns.time_scope] ?? '').trim()) errors.push(`derived metric ${id} has no time_scope`);
  const ref = String(row[columns.formula_ref] ?? '').trim();
  if (!ref) errors.push(`derived metric ${id} has no formula_ref`);
  const entry = entries.get(id);
  if (!entry) {
    errors.push(`derived metric ${id} has no scenarios/model.json entry`);
    return;
  }
  const inputs = entry.inputs;
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs) || Object.keys(inputs).length === 0) {
    errors.push(`derived metric ${id} has no inputs object`);
    return;
  }
  const args = {};
  const refs = [];
  for (const [param, basisId] of Object.entries(inputs)) {
    if (!/^B-\d+$/.test(String(basisId))) {
      errors.push(`derived metric ${id} input ${param} is not a B-* id`);
      continue;
    }
    refs.push(basisId);
    if (!values.has(basisId)) {
      errors.push(`derived metric ${id} input ${basisId} is missing or non-numeric in basis.json`);
      continue;
    }
    args[param] = values.get(basisId);
  }
  const markdownRefs = new Set(String(row[columns.input_basis_refs] ?? '').match(/B-\d+/g) ?? []);
  for (const basisId of refs) {
    if (!markdownRefs.has(basisId)) errors.push(`derived metric ${id} input_basis_refs does not name ${basisId}`);
  }
  let computed;
  try {
    computed = computeMetric(ref, args);
  } catch (error) {
    errors.push(`derived metric ${id}: ${error.message}`);
    return;
  }
  const unit = String(row[columns.unit] ?? '').trim();
  if (unit !== computed.unit) errors.push(`derived metric ${id} unit ${unit || 'missing'} != ${computed.unit}`);
  const markdownOutput = numberFrom(row[columns.output]);
  if (markdownOutput === null) errors.push(`derived metric ${id} output is not numeric`);
  else if (markdownOutput !== computed.value) {
    errors.push(`derived metric ${id} output ${markdownOutput} != computed ${computed.value}`);
  }
  const jsonOutput = numberFrom(entry.output);
  if (jsonOutput === null) errors.push(`derived metric ${id} model.json output is not numeric`);
  else if (jsonOutput !== computed.value) {
    errors.push(`derived metric ${id} model.json output ${jsonOutput} != computed ${computed.value}`);
  }
}

function isPlaceholderReason(value) {
  const trimmed = String(value ?? '').trim();
  if (isPlaceholderText(trimmed) || /\b(?:tbd|todo)\b/i.test(trimmed)) return true;
  return /^(?:none|无|暂无)$/i.test(trimmed.replace(/[.!。！]+$/g, '').trim());
}

function readScenarioModel(runDir, errors) {
  const files = caseFiles(runDir);
  const modelFile = path.join(runDir, 'scenarios/model.json');
  if (!files.exists(modelFile)) {
    errors.push('missing scenarios/model.json (the machine view of derived metrics)');
    return null;
  }
  try {
    const model = JSON.parse(files.read(modelFile));
    if (!model || typeof model !== 'object' || Array.isArray(model) || !Array.isArray(model.derived)) {
      errors.push('scenarios/model.json needs a derived array');
      return null;
    }
    return model;
  } catch (error) {
    errors.push(`scenarios/model.json: ${error.message}`);
    return null;
  }
}

function allowNotApplicableDerived(model, text, errors) {
  const reason = typeof model?.derived_not_applicable_reason === 'string'
    ? model.derived_not_applicable_reason.trim()
    : '';
  if (!reason) {
    errors.push('Derived Metrics has no row');
    return;
  }
  if (isPlaceholderReason(reason)) {
    errors.push('Derived Metrics derived_not_applicable_reason is a placeholder');
    return;
  }
  if (!model || model.derived.length > 0) {
    errors.push('Derived Metrics has no row (model.derived must be [] when not applicable)');
    return;
  }
  const disclosure = sectionContentLines(text, 'Derived Metrics')
    .some((line) => !isPlaceholderReason(line.trim()));
  if (!disclosure) {
    errors.push('Derived Metrics has no row and ## Derived Metrics lacks a non-applicable explanation');
  }
}

function checkDerivedV6(runDir, text, errors) {
  const table = sectionTable(text, 'Derived Metrics');
  if (!table) {
    errors.push('missing ## Derived Metrics table');
    return;
  }
  const columns = {};
  for (const name of V6_DERIVED_COLUMNS) {
    columns[name] = exactColumn(table.headers, name);
    if (columns[name] < 0) errors.push(`Derived Metrics needs a ${name} column`);
  }
  const model = readScenarioModel(runDir, errors);
  const rows = table.data.filter((row) => row.some((cell) => cell !== ''));
  if (rows.length === 0) {
    allowNotApplicableDerived(model, text, errors);
    return;
  }
  const entries = new Map((model?.derived ?? []).map((entry) => [entry.metric_id, entry]));
  const values = basisValues(runDir, errors);
  const seen = new Set();

  for (const row of rows) checkDerivedRow(row, columns, entries, values, seen, errors);
  for (const id of entries.keys()) {
    if (!seen.has(id)) errors.push(`scenarios/model.json derived ${id} has no Markdown row`);
  }
}

function checkDerivedLegacy(text, errors) {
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
  const files = caseFiles(runDir);
  const errors = [];
  const file = path.join(runDir, 'scenarios/SCENARIOS.md');
  if (!files.exists(file)) return { ok: false, errors: ['missing scenarios/SCENARIOS.md'] };
  const text = files.read(file);

  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    errors.push(`state: ${error.message}`);
  }
  const v6 = Number.isInteger(state?.run_schema_version) && state.run_schema_version >= 6;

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

  if (v6) checkDerivedV6(runDir, text, errors);
  else checkDerivedLegacy(text, errors);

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
