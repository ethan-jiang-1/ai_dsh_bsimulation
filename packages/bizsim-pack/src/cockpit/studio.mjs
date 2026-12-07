import path from 'node:path';
import { FORMULAS, parseStrictNumeric, validateMetricUnits } from '../lib/calc.ts';
import { panelVerdictClass } from '../lib/gates/panel.mjs';
import { columnIndex, sectionTable } from '../lib/md.ts';
import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts';
import { basisCounts } from './basis-counts.mjs';

const CAPS = {
  basis: 60,
  sources: 40,
  derived: 24,
  scenarios: 12,
  verdicts: 12,
  criteria: 12,
  listItems: 5,
  text: 240,
};

function clip(value, max = CAPS.text) {
  const s = String(value ?? '').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function stripInlineMarkdown(value) {
  return String(value ?? '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(^|\s)\*([^\s*][^*]*?)\*(?=$|[\s.,;:!?，。；：！？])/g, '$1$2')
    .replace(/\*\*|__/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function deriveBasisLabel(raw, md, id) {
  const explicit = stripInlineMarkdown(raw.label ?? raw.title ?? md.label ?? '');
  if (explicit) return clip(explicit, 160);
  const val = stripInlineMarkdown(raw.value ?? md.value ?? '');
  const unit = stripInlineMarkdown(raw.unit ?? md.unit ?? '');
  const scope = stripInlineMarkdown(raw.time_scope ?? raw.scope ?? md.scope ?? '');
  const role = stripInlineMarkdown(raw.role ?? '');
  const measure = [val, unit].filter(Boolean).join(' ').trim();
  return clip(measure || scope || role || id, 160);
}

const DEFAULT_METRIC_LABELS = {
  'calc.revenue.v1': 'Revenue',
  'calc.cac.v1': 'Customer acquisition cost',
  'calc.ltv.v1': 'Customer lifetime value',
  'calc.runway.v1': 'Cash runway',
  'calc.human_efficiency.v1': 'Revenue per employee',
};

function deriveMetricLabel(entry, md, formulaRef, metricId) {
  const explicit = stripInlineMarkdown(entry.label ?? entry.name ?? md.label ?? '');
  if (explicit) return clip(explicit, 80);
  return clip(DEFAULT_METRIC_LABELS[formulaRef] || metricId || formulaRef, 80);
}

function clipList(list, maxItems = CAPS.listItems) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    const text = clip(item);
    if (text) out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function pushUniqueError(errors, line) {
  if (!errors.includes(line)) errors.push(line);
}

function readSectionTableSafe(runDir, rel, heading, errors) {
  const files = caseFiles(runDir);
  const full = path.join(runDir, rel);
  try {
    if (!files.exists(full)) return null;
    return sectionTable(files.read(full), heading);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `${rel}: ${error.message}`);
    return null;
  }
}

function basisTableMeta(runDir, errors) {
  const table = readSectionTableSafe(runDir, 'basis/BASIS.md', 'Basis Items', errors);
  const byId = new Map();
  if (!table) return byId;
  const idCol = table.headers.indexOf('basis_id');
  if (idCol < 0) return byId;
  const labelCol = ['label', 'title', 'claim', 'assumption', 'summary', 'description']
    .map((h) => table.headers.indexOf(h))
    .find((idx) => idx >= 0) ?? -1;
  const valueCol = table.headers.indexOf('value');
  const unitCol = table.headers.indexOf('unit');
  const scopeCol = ['time_scope', 'scope'].map((h) => table.headers.indexOf(h)).find((idx) => idx >= 0) ?? -1;
  for (const row of table.data) {
    const id = clip(row[idCol], 48);
    if (!id) continue;
    byId.set(id, {
      label: labelCol >= 0 ? clip(row[labelCol], 160) : '',
      value: valueCol >= 0 ? clip(row[valueCol], 64) : '',
      unit: unitCol >= 0 ? clip(row[unitCol], 32) : '',
      scope: scopeCol >= 0 ? clip(row[scopeCol], 64) : '',
    });
  }
  return byId;
}

function readBasis(runDir, errors) {
  const empty = { counts: { total: 0, usable: 0, conditional: 0, missing: 0, conflicting: 0 }, items: [], truncated: false };
  const res = readJsonObject(runDir, 'basis/basis.json');
  if (res.status === 'absent') return { basis: empty, numericBasis: {}, unitMap: {} };
  if (!res.ok) {
    errors.push(`basis/basis.json: ${res.error.message}`);
    return { basis: empty, numericBasis: {}, unitMap: {} };
  }
  const rawItems = Array.isArray(res.value.items) ? res.value.items : [];
  const meta = basisTableMeta(runDir, errors);
  const counts = basisCounts(rawItems) || empty.counts;
  const numericBasis = {};
  const unitMap = {};
  const items = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object' || typeof raw.basis_id !== 'string') continue;
    const id = clip(raw.basis_id, 48);
    if (!id) continue;
    const md = meta.get(id) || {};
    const valStr = clip(raw.value ?? md.value ?? '', 64);
    const num = parseStrictNumeric(raw.value ?? md.value);
    if (num !== null) numericBasis[id] = num;
    unitMap[id] = clip(raw.unit ?? md.unit ?? '', 32);
    if (items.length < CAPS.basis) {
      items.push({
        id,
        label: deriveBasisLabel(raw, md, id),
        role: clip(raw.role ?? '', 48),
        value: valStr,
        unit: unitMap[id],
        scope: clip(raw.time_scope ?? raw.scope ?? md.scope ?? '', 64),
        materiality: clip(raw.materiality ?? '', 48),
        status: clip(raw.status ?? '', 32),
        source_ref: clip(raw.source_ref ?? '', 64),
        route: clip(raw.route_or_revisit ?? '', 64),
      });
    }
  }
  return {
    basis: { counts, items, truncated: rawItems.length > CAPS.basis },
    numericBasis,
    unitMap,
  };
}

function readSources(runDir, errors) {
  const res = readJsonObject(runDir, 'basis/sources.json');
  if (res.status === 'absent') return [];
  if (!res.ok) {
    errors.push(`basis/sources.json: ${res.error.message}`);
    return [];
  }
  const list = Array.isArray(res.value.sources) ? res.value.sources : [];
  const out = [];
  for (const s of list) {
    if (!s || typeof s !== 'object' || typeof s.source_id !== 'string') continue;
    out.push({
      id: clip(s.source_id, 48),
      kind: clip(s.kind ?? '', 48),
      locator: clip(s.locator ?? '', 180),
      readiness: clip(s.readiness ?? '', 48),
      sensitivity: clip(s.sensitivity ?? '', 48),
    });
    if (out.length >= CAPS.sources) break;
  }
  return out;
}

function readModel(runDir, numericBasis, unitMap, errors) {
  const res = readJsonObject(runDir, 'scenarios/model.json');
  if (res.status === 'absent') return { derived: [], numericBasis: {} };
  if (!res.ok) {
    errors.push(`scenarios/model.json: ${res.error.message}`);
    return { derived: [], numericBasis: {} };
  }
  const table = readSectionTableSafe(runDir, 'scenarios/SCENARIOS.md', 'Derived Metrics', errors);
  const mdById = new Map();
  if (table) {
    const idCol = table.headers.indexOf('metric_id');
    const labelCol = ['label', 'name', 'title', 'metric_name', 'description', '指标', '指标名称', '名称']
      .map((h) => columnIndex(table.headers, h))
      .find((idx) => idx >= 0) ?? -1;
    const refCol = table.headers.indexOf('formula_ref');
    const unitCol = table.headers.indexOf('unit');
    const scopeCol = table.headers.indexOf('time_scope');
    if (idCol >= 0) {
      for (const row of table.data) {
        const id = clip(row[idCol], 64);
        if (!id) continue;
        mdById.set(id, {
          label: labelCol >= 0 ? clip(stripInlineMarkdown(row[labelCol]), 80) : '',
          formula_ref: refCol >= 0 ? clip(row[refCol], 64) : '',
          unit: unitCol >= 0 ? clip(row[unitCol], 32) : '',
          time_scope: scopeCol >= 0 ? clip(row[scopeCol], 64) : '',
        });
      }
    }
  }
  const rawDerived = Array.isArray(res.value.derived) ? res.value.derived : [];
  const derived = [];
  const referencedNumeric = {};
  for (const entry of rawDerived) {
    if (!entry || typeof entry !== 'object') continue;
    const metricId = clip(entry.metric_id ?? '', 64);
    const md = mdById.get(metricId) || {};
    const formulaRef = clip(entry.formula_ref || md.formula_ref || '', 64);
    if (!Object.prototype.hasOwnProperty.call(FORMULAS, formulaRef)) continue;
    const formula = FORMULAS[formulaRef];
    const inputs = entry.inputs;
    if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) continue;
    const mapped = {};
    const inputUnits = {};
    let validInputs = true;
    for (const param of formula.params) {
      const refId = clip(inputs[param] ?? '', 48);
      if (!refId || !(refId in numericBasis)) {
        validInputs = false;
        break;
      }
      mapped[param] = refId;
      inputUnits[param] = unitMap[refId] ?? '';
    }
    if (!validInputs) continue;
    try {
      validateMetricUnits(formulaRef, inputUnits);
    } catch (error) {
      errors.push(`scenarios/model.json ${metricId || formulaRef}: ${error.message}`);
      continue;
    }
    for (const refId of Object.values(mapped)) {
      referencedNumeric[refId] = numericBasis[refId];
    }
    const outputNum = parseStrictNumeric(entry.output);
    derived.push({
      metric_id: metricId || formulaRef,
      label: deriveMetricLabel(entry, md, formulaRef, metricId),
      formula_ref: formulaRef,
      inputs: mapped,
      output: outputNum !== null ? outputNum : null,
      unit: clip(entry.unit || md.unit || formula.unit, 32),
      time_scope: clip(entry.time_scope || md.time_scope || '', 64),
    });
    if (derived.length >= CAPS.derived) break;
  }
  return { derived, numericBasis: referencedNumeric };
}

function readScenarios(runDir, errors) {
  const table = readSectionTableSafe(runDir, 'scenarios/SCENARIOS.md', 'Scenario Matrix', errors);
  if (!table) return [];
  const scenarioCol = columnIndex(table.headers, 'scenario');
  if (scenarioCol < 0) return [];
  const outputsCol = columnIndex(table.headers, 'outputs');
  const deltaCol = ['delta', '关键差异', '差异', 'vs_base']
    .map((h) => columnIndex(table.headers, h))
    .find((idx) => idx >= 0) ?? -1;
  const triggerCol = columnIndex(table.headers, 'trigger');
  const ownerCol = columnIndex(table.headers, 'human_owner');
  const reserved = new Set([scenarioCol, outputsCol, deltaCol, triggerCol, ownerCol]);
  const out = [];
  for (const row of table.data) {
    if (!row.some((c) => String(c ?? '').trim() !== '')) continue;
    const extraOutputs = table.headers
      .map((h, idx) => (!reserved.has(idx) && h !== 'no_alternative_reason' && String(row[idx] ?? '').trim()
        ? `${h}: ${clip(stripInlineMarkdown(row[idx]), 80)}` : ''))
      .filter(Boolean)
      .join(' · ');
    out.push({
      scenario: clip(stripInlineMarkdown(row[scenarioCol]), 48),
      outputs: outputsCol >= 0 ? clip(stripInlineMarkdown(row[outputsCol]), 180) : clip(extraOutputs, 180),
      delta: deltaCol >= 0 ? clip(stripInlineMarkdown(row[deltaCol]), 80) : '',
      trigger: triggerCol >= 0 ? clip(stripInlineMarkdown(row[triggerCol]), 180) : '',
      human_owner: ownerCol >= 0 ? clip(stripInlineMarkdown(row[ownerCol]), 80) : '',
    });
    if (out.length >= CAPS.scenarios) break;
  }
  return out;
}

function readVerdicts(runDir, errors) {
  const files = caseFiles(runDir);
  const dir = path.join(runDir, 'panel/verdicts');
  let names = [];
  try {
    if (!files.exists(dir)) return [];
    names = files.list(dir).filter((n) => n.endsWith('.json')).sort();
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `panel/verdicts: ${error.message}`);
    return [];
  }
  const out = [];
  for (const name of names) {
    const res = readJsonObject(runDir, path.join('panel/verdicts', name));
    if (!res.ok) {
      errors.push(`panel/verdicts/${name}: ${res.error.message}`);
      continue;
    }
    const v = res.value;
    const verdict = clip(v.verdict ?? '', 48);
    const conf = typeof v.confidence === 'number' && Number.isFinite(v.confidence) ? v.confidence : null;
    out.push({
      lens: clip(v.lens ?? path.basename(name, '.json'), 64),
      verdict,
      bucket: panelVerdictClass(verdict),
      confidence: conf,
      top_strengths: clipList(v.top_strengths),
      top_risks: clipList(v.top_risks),
      must_answer: clipList(v.must_answer),
      kill_criteria: clipList(v.kill_criteria),
      basis_refs: clipList(v.basis_refs, 10),
      dissent_note: clip(v.dissent_note ?? ''),
    });
    if (out.length >= CAPS.verdicts) break;
  }
  return out;
}

function readCriteria(runDir, errors) {
  const out = [];
  for (const [heading, kind] of [['Fixed constraints', 'constraint'], ['Decision preferences', 'preference']]) {
    const table = readSectionTableSafe(runDir, 'frame/GOAL.md', heading, errors);
    if (!table) continue;
    const idCol = table.headers.indexOf('id');
    const textCol = table.headers.findIndex((h, idx) => idx !== idCol && !h.includes('source'));
    for (const row of table.data) {
      const id = idCol >= 0 ? clip(row[idCol], 32) : '';
      const label = textCol >= 0 ? clip(row[textCol], 180) : '';
      if (!id && !label) continue;
      out.push({ id, kind, label });
      if (out.length >= CAPS.criteria) return out;
    }
  }
  return out;
}

/**
 * Read-only bounded studio projection (`bizsim-studio/1`); never writes state.
 * @param {string} runDir
 * @param {import('../lib/state.ts').RunState | null} [_state]
 */
export function buildStudioDetail(runDir, _state = null) {
  const errors = [];
  const { basis, numericBasis, unitMap } = readBasis(runDir, errors);
  const sources = readSources(runDir, errors);
  const model = readModel(runDir, numericBasis, unitMap, errors);
  const scenarios = readScenarios(runDir, errors);
  const verdicts = readVerdicts(runDir, errors);
  const criteria = readCriteria(runDir, errors);
  return {
    schema: 'bizsim-studio/1',
    basis,
    sources,
    model,
    scenarios,
    verdicts,
    criteria,
    errors,
  };
}
