import path from 'node:path';
import { decisionRows } from '../ledger.mjs';
import { caseFiles, readJsonObject } from '../read.mjs';
import { hasSection, hasSectionContent, headerValue, sectionBody } from '../md.mjs';
import { readState } from '../state.mjs';
import { assertStructuralClean, parseDocument } from '../document.mjs';

const STATUSES = ['draft', 'accepted', 'revised', 'rejected'];
const SETTLED = ['accepted', 'revised'];

/** Parse the D-* decision register table with its column headers intact. */
function decisionRegisterTable(text) {
  const doc = parseDocument(text);
  assertStructuralClean(doc);
  const tables = [
    ...(doc.documentTables ?? []),
    ...doc.sections.flatMap((section) => section.tables),
  ];
  return tables.find((table) => table.headers.some((h) => String(h).trim().toLowerCase() === 'd-id'))
    ?? tables[0]
    ?? null;
}

function registerColumn(headers, ...names) {
  for (const name of names) {
    const idx = headers.indexOf(name);
    if (idx >= 0) return idx;
  }
  return -1;
}

function sourceLedger(runDir, errors) {
  const result = readJsonObject(runDir, 'basis/sources.json');
  if (!result.ok) {
    if (result.status !== 'absent') {
      errors.push(`basis/sources.json: ${result.error?.message ?? result.status}`);
    }
    return null;
  }
  const sources = result.value.sources;
  if (sources !== undefined && !Array.isArray(sources)) {
    errors.push('basis/sources.json sources must be an array');
    return null;
  }
  return new Map(
    (sources ?? [])
      .filter((source) => source && typeof source === 'object' && !Array.isArray(source))
      .map((source) => [source.source_id, source]),
  );
}

function checkSettlement(runDir, table, errors) {
  const files = caseFiles(runDir);
  const headers = (table?.headers ?? []).map((h) => String(h).trim().toLowerCase());
  const cols = {
    id: registerColumn(headers, 'd-id'),
    claim: registerColumn(headers, 'claim / judgment', 'claim'),
    basis: registerColumn(headers, 'basis_refs'),
    evidence: registerColumn(headers, 'evidence_refs'),
    confidence: registerColumn(headers, 'confidence'),
    impact: registerColumn(headers, 'impact'),
    status: registerColumn(headers, 'status'),
    reviewer: registerColumn(headers, 'reviewer'),
    planEffect: registerColumn(headers, 'plan_effect'),
  };
  let missingCols = false;
  for (const [key, idx] of [
    ['d-id', cols.id], ['claim / judgment', cols.claim], ['basis_refs', cols.basis],
    ['evidence_refs', cols.evidence], ['confidence', cols.confidence], ['impact', cols.impact],
    ['status', cols.status], ['reviewer', cols.reviewer], ['plan_effect', cols.planEffect],
  ]) {
    if (idx < 0) {
      errors.push(`assessment/DECISIONS.md needs a ${key} column`);
      missingCols = true;
    }
  }
  if (missingCols) return;

  const rows = (table?.data ?? [])
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => /^D-\d+$/.test(cells[cols.id] ?? ''));
  if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row');

  // One id, one row: the settlement map would otherwise silently keep the last.
  const seen = new Set();
  for (const cells of rows) {
    const id = cells[cols.id];
    if (seen.has(id)) errors.push(`${id} appears more than once in assessment/DECISIONS.md`);
    else seen.add(id);
  }
  const sources = sourceLedger(runDir, errors);
  const ledger = decisionRows(runDir);
  const known = new Map(rows.map((cells) => [cells[cols.id], cells]));
  for (const cells of rows) {
    const id = cells[cols.id];
    const claim = cells[cols.claim];
    const basis = cells[cols.basis];
    const evidence = cells[cols.evidence];
    const confidence = cells[cols.confidence];
    const impact = cells[cols.impact];
    const status = cells[cols.status];
    const reviewer = cells[cols.reviewer];
    const planEffect = cells[cols.planEffect];
    const label = id || '(no D-ID)';
    for (const [name, value] of [
      ['claim', claim], ['basis_refs', basis], ['evidence_refs', evidence],
      ['confidence', confidence], ['impact', impact], ['status', status],
      ['reviewer', reviewer], ['plan_effect', planEffect],
    ]) {
      if (!String(value ?? '').trim()) errors.push(`${label} has no ${name}`);
    }
    if (!STATUSES.includes(status)) {
      errors.push(`${label} has unknown status "${status}"`);
      continue;
    }
    if (!SETTLED.includes(status)) continue;
    const reviewerText = String(reviewer ?? '').trim();
    if (!/^human:\s*\S+/.test(reviewerText) && !/^DEC-\d+$/.test(reviewerText)) {
      errors.push(`${label} is ${status} but its reviewer is not DEC-* or human:<name>`);
    } else if (/^DEC-\d+$/.test(reviewerText) && !ledger.some((row) => row.id === reviewerText)) {
      errors.push(`${label} reviewer ${reviewerText} is not in decisions/DECISIONS.md`);
    }
    const refs = [...String(evidence ?? '').matchAll(/SRC-\d+/g)].map((match) => match[0]);
    if (refs.length === 0) {
      errors.push(`${label} is ${status} without an SRC-* evidence ref`);
      continue;
    }
    for (const ref of refs) {
      const source = sources?.get(ref);
      if (!source) errors.push(`${label} evidence ${ref} is not in basis/sources.json`);
      else if (source.readiness !== 'evidence_ready') {
        errors.push(`${label} evidence ${ref} is ${source.readiness}, not evidence_ready`);
      }
    }
  }

  const conclusion = sectionBody(files.read(path.join(runDir, 'assessment/ASSESSMENT.md')), 'Core conclusion');
  if (conclusion) {
    for (const ref of [...new Set([...conclusion.matchAll(/D-\d+/g)].map((match) => match[0]))]) {
      const cells = known.get(ref);
      if (!cells) errors.push(`Core conclusion cites ${ref}, which is not in assessment/DECISIONS.md`);
      else if (!SETTLED.includes(cells[cols.status])) errors.push(`Core conclusion cites ${ref} with status ${cells[cols.status]}, not accepted/revised`);
    }
  }
}

export function checkAssessment(runDir) {
  const files = caseFiles(runDir);
  const errors = [];
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md');
  if (!files.exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] };
  const text = files.read(assessment);
  if (!hasSection(text, '## Core conclusion')) errors.push('missing ## Core conclusion');
  else if (!hasSectionContent(text, 'Core conclusion')) errors.push('## Core conclusion is empty');
  if (!hasSection(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed');
  else if (!hasSectionContent(text, 'Human decisions needed')) errors.push('## Human decisions needed is empty');

  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    errors.push(`state: ${error.message}`);
  }
  const version = Number.isInteger(state?.run_schema_version) ? state.run_schema_version : 0;
  if (state && version >= 4 && state.basis_digest) {
    const iteration = headerValue(text, 'source_iteration');
    const digest = headerValue(text, 'source_basis_digest');
    if (iteration !== String(state.iteration)) {
      errors.push(`ASSESSMENT source_iteration ${iteration ?? 'missing'} does not match state ${state.iteration}`);
    }
    if (digest !== state.basis_digest) {
      errors.push(`ASSESSMENT source_basis_digest ${digest ?? 'missing'} does not match state ${state.basis_digest}`);
    }
  }

  const decisions = path.join(runDir, 'assessment/DECISIONS.md');
  if (!files.exists(decisions)) {
    errors.push('missing assessment/DECISIONS.md');
  } else {
    const table = decisionRegisterTable(files.read(decisions));
    if (version >= 5) {
      checkSettlement(runDir, table, errors);
    } else {
      const headers = (table?.headers ?? []).map((h) => String(h).trim().toLowerCase());
      const idCol = Math.max(0, registerColumn(headers, 'd-id'));
      const claimCol = Math.max(1, registerColumn(headers, 'claim / judgment', 'claim'));
      const rows = (table?.data ?? [])
        .map((cells) => cells.map((cell) => cell.trim()))
        .filter((cells) => /^D-\d+$/.test(cells[idCol] ?? ''));
      if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row');
      for (const row of rows) {
        const id = row[idCol] || '(no id)';
        if (!row[claimCol]) errors.push(`${id} has no claim`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
