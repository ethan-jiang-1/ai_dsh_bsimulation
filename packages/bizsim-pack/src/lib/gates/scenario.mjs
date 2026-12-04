import path from 'node:path';
import { basisUnits, computeMetric, numericBasisValues, parseStrictNumeric } from '../calc.mjs';
import { isPlaceholderText } from '../document.mjs';
import { caseFiles, readJsonObject } from '../read.mjs';
import { sectionContentLines, sectionTable } from '../md.mjs';
import { readState } from '../state.mjs';
import { isRecord } from '../value.mjs';

const DERIVED_COLUMNS = ['metric_id', 'formula', 'input_basis_refs', 'output'];
const V6_DERIVED_COLUMNS = ['metric_id', 'formula', 'formula_ref', 'input_basis_refs', 'output', 'unit', 'time_scope'];

function exactColumn(headers, ...names) {
  for (const name of names) {
    const index = headers.indexOf(name);
    if (index >= 0) return index;
  }
  return -1;
}

function numberFrom(value) {
  return parseStrictNumeric(value);
}

function basisInputs(runDir, errors) {
  const result = readJsonObject(runDir, 'basis/basis.json');
  const values = new Map();
  const units = new Map();
  if (!result.ok) {
    if (result.status === 'absent') errors.push('missing basis/basis.json for the calculator');
    else errors.push(`basis.json: ${result.error?.message ?? result.status}`);
    return { values, units };
  }
  for (const [basisId, value] of numericBasisValues(result.value.items)) values.set(basisId, value);
  for (const [basisId, unit] of basisUnits(result.value.items)) units.set(basisId, unit);
  return { values, units };
}

function checkDerivedRow(row, columns, entries, basisData, seen, errors) {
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
  const jsonRef = typeof entry.formula_ref === 'string' ? entry.formula_ref.trim() : '';
  if (!jsonRef) errors.push(`derived metric ${id} model.json has no formula_ref`);
  else if (ref && jsonRef !== ref) {
    errors.push(`derived metric ${id} model.json formula_ref ${jsonRef} != Markdown ${ref}`);
  }
  const inputs = entry.inputs;
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs) || Object.keys(inputs).length === 0) {
    errors.push(`derived metric ${id} has no inputs object`);
    return;
  }
  const { values, units } = basisData;
  const args = {};
  const inputUnits = {};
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
    if (units.has(basisId)) inputUnits[param] = units.get(basisId);
  }
  const markdownRefs = new Set(String(row[columns.input_basis_refs] ?? '').match(/B-\d+/g) ?? []);
  for (const basisId of refs) {
    if (!markdownRefs.has(basisId)) errors.push(`derived metric ${id} input_basis_refs does not name ${basisId}`);
  }
  let computed;
  try {
    computed = computeMetric(ref, args, { inputUnits });
  } catch (error) {
    errors.push(`derived metric ${id}: ${error.message}`);
    return;
  }
  const unit = String(row[columns.unit] ?? '').trim();
  if (unit !== computed.unit) errors.push(`derived metric ${id} unit ${unit || 'missing'} != ${computed.unit}`);
  const jsonUnit = typeof entry.unit === 'string' ? entry.unit.trim() : '';
  if (jsonUnit !== computed.unit) {
    errors.push(`derived metric ${id} model.json unit ${jsonUnit || 'missing'} != ${computed.unit}`);
  }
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
  const entries = new Map();
  for (const [index, entry] of (model?.derived ?? []).entries()) {
    if (!isRecord(entry)) {
      errors.push(`scenarios/model.json derived[${index}] must be an object`);
      continue;
    }
    entries.set(entry.metric_id, entry);
  }
  const basisData = basisInputs(runDir, errors);
  const seen = new Set();

  for (const row of rows) checkDerivedRow(row, columns, entries, basisData, seen, errors);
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

function checkDriverTree(text, errors) {
  const drivers = sectionTable(text, 'Driver Tree');
  if (!drivers) {
    errors.push('missing ## Driver Tree table');
    return;
  }
  const idCol = exactColumn(drivers.headers, 'driver_id');
  const formulaCol = exactColumn(drivers.headers, 'formula', 'formula / relation', 'formula/relation');
  const refsCol = exactColumn(drivers.headers, 'input_basis_refs');
  if (formulaCol < 0 || refsCol < 0) {
    errors.push('Driver Tree needs formula and input_basis_refs columns');
    return;
  }
  const rows = drivers.data.filter((row) => row.some((cell) => cell !== ''));
  if (rows.length === 0) errors.push('Driver Tree has no driver rows');
  for (const row of rows) {
    const name = idCol >= 0 && row[idCol] ? row[idCol] : '?';
    if (!row[formulaCol]) errors.push(`driver ${name} has no formula`);
    if (!/B-\d+/.test(row[refsCol] ?? '')) errors.push(`driver ${name} has no B-* basis ref`);
  }
}

function checkScenarioMatrix(text, errors) {
  const matrix = sectionTable(text, 'Scenario Matrix');
  if (!matrix) {
    errors.push('missing ## Scenario Matrix table');
    return;
  }
  const scenarioCol = exactColumn(matrix.headers, 'scenario');
  const triggerCol = exactColumn(matrix.headers, 'trigger');
  const ownerCol = exactColumn(matrix.headers, 'human_owner');
  const reasonCol = exactColumn(matrix.headers, 'no_alternative_reason');
  if (scenarioCol < 0 || triggerCol < 0 || ownerCol < 0) {
    errors.push('Scenario Matrix needs scenario, trigger, and human_owner columns');
    return;
  }
  const rows = matrix.data.filter((row) => row.some((cell) => cell !== ''));
  const names = rows.map((row) => (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase());
  const seenNames = new Set();
  names.forEach((name, index) => {
    if (!name) {
      errors.push(`Scenario Matrix row ${index + 1} has no scenario name`);
      return;
    }
    if (seenNames.has(name)) errors.push(`Scenario Matrix has duplicate scenario row: ${name}`);
    else seenNames.add(name);
  });
  if (!seenNames.has('base')) errors.push('Scenario Matrix has no base row');
  if (seenNames.size === 1 && seenNames.has('base')) {
    if (reasonCol < 0) errors.push('base-only Scenario Matrix needs a no_alternative_reason column');
    else {
      const baseRow = rows.find((_, index) => names[index] === 'base');
      const reason = String(baseRow?.[reasonCol] ?? '').trim();
      if (!reason || isPlaceholderReason(reason)) {
        errors.push('base-only Scenario Matrix needs a non-placeholder no_alternative_reason value');
      }
    }
  }
  rows.forEach((row, index) => {
    const name = names[index] || `row ${index + 1}`;
    if (!row[triggerCol]) errors.push(`scenario ${name} has no trigger`);
    if (!row[ownerCol]) errors.push(`scenario ${name} has no human_owner`);
  });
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

  checkDriverTree(text, errors);
  if (v6) checkDerivedV6(runDir, text, errors);
  else checkDerivedLegacy(text, errors);
  checkScenarioMatrix(text, errors);
  return { ok: errors.length === 0, errors };
}
