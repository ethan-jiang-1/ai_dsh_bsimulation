import path from 'node:path';
import { caseFiles, readJsonObject } from '../read.ts';
import { hasSectionContent, sectionTable } from '../md.ts';
import { readRunState } from './read-state.mjs';
import { parseDocument, registerRows } from '../document.ts';

const KINDS = ['bp', 'local_file', 'url', 'human_statement', 'model_inference', 'tool_output'];
const READINESS = ['evidence_ready', 'reference_only', 'missing', 'stale'];
const SENSITIVITY = ['public', 'internal', 'restricted', 'secret'];
const SOURCE_COLUMNS = ['source_id', 'kind', 'locator', 'owner', 'sha256', 'readiness', 'sensitivity'];
const COVERAGE_COLUMNS = ['item', 'requirement', 'state', 'route'];
const COVERAGE_ROUTES = /^(human_now|hard_stop|research_batch|revisit:)/i;

function tokens(value) {
  return String(value ?? '')
    .replace(/`/g, '')
    .split(/[,;、，；\s]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function sourceTokens(value) {
  return [...String(value ?? '').matchAll(/SRC-\d+/g)].map((match) => match[0]);
}

function readJson(runDir, relFile, errors, label) {
  const result = readJsonObject(runDir, relFile);
  if (!result.ok) {
    if (result.status === 'absent') errors.push(`missing ${label}`);
    else errors.push(`${label}: ${result.error?.message ?? result.status}`);
    return null;
  }
  return result.value;
}

/** The declared values of one source, shared by the JSON ledger and its Markdown view. */
function checkSourceFields(errors, label, source, where) {
  if (!KINDS.includes(source.kind)) errors.push(`${label} has unknown kind "${source.kind}"${where}`);
  if (!READINESS.includes(source.readiness)) errors.push(`${label} has unknown readiness "${source.readiness}"${where}`);
  if (!SENSITIVITY.includes(source.sensitivity)) errors.push(`${label} has unknown sensitivity "${source.sensitivity}"${where}`);
  if (source.sha256 !== 'not_available' && !/^[a-f0-9]{64}$/.test(source.sha256 ?? '')) {
    errors.push(`${label} sha256 must be 64 hex or not_available${where}`);
  }
  if (source.sensitivity === 'secret') {
    errors.push(`${label} is secret${where}; a secret source must not enter the run bundle`);
  }
}

/**
 * `SRC-1` is the BP: the ledger's own BP fingerprint must be the fingerprint the
 * run froze. Two views that agree with each other but not with `state.bp_sha256`
 * are still a drifted provenance chain.
 */
function checkBpBinding(sources, state, errors) {
  const bp = sources.find((source) => source && source.source_id === 'SRC-1');
  if (!bp) {
    errors.push('SRC-1 is missing: the BP is the first source');
    return;
  }
  if (bp.kind !== 'bp') errors.push(`SRC-1 must be the BP source (kind bp), not "${bp.kind}"`);
  const expected = typeof state?.bp_sha256 === 'string' ? state.bp_sha256 : '';
  if (!expected) {
    errors.push('state.bp_sha256 is missing; SRC-1 cannot be verified against the frozen BP');
    return;
  }
  if (bp.sha256 !== expected) errors.push('SRC-1 sha256 does not match state.bp_sha256');
}

function checkLedger(runDir, errors, state) {
  const data = readJson(runDir, 'basis/sources.json', errors, 'basis/sources.json');
  if (!data) return new Set();
  if (data.schema !== 1) errors.push('basis/sources.json schema must be 1');
  if (!Array.isArray(data.sources) || data.sources.length === 0) {
    errors.push('basis/sources.json needs a non-empty sources array');
    return new Set();
  }
  const ids = new Set();
  for (const [index, source] of data.sources.entries()) {
    const label = source && typeof source.source_id === 'string' ? source.source_id : `sources[${index}]`;
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      errors.push(`${label} is not an object`);
      continue;
    }
    if (typeof source.source_id !== 'string' || !/^SRC-\d+$/.test(source.source_id)) {
      errors.push(`${label} has no SRC-* source_id`);
    } else if (ids.has(source.source_id)) {
      errors.push(`${label} is duplicated`);
    } else {
      ids.add(source.source_id);
    }
    for (const key of SOURCE_COLUMNS) {
      if (typeof source[key] !== 'string' || source[key].trim() === '') errors.push(`${label} has no ${key}`);
    }
    checkSourceFields(errors, label, source, '');
  }
  checkBpBinding(data.sources, state, errors);
  return ids;
}

function checkSourceTable(runDir, ids, errors, state) {
  const files = caseFiles(runDir);
  const file = path.join(runDir, 'basis/BASIS.md');
  if (!files.exists(file)) {
    errors.push('missing basis/BASIS.md');
    return;
  }
  const table = sectionTable(files.read(file), 'Sources');
  if (!table) {
    errors.push('missing ## Sources table');
    return;
  }
  const columns = {};
  for (const name of SOURCE_COLUMNS) {
    columns[name] = table.headers.indexOf(name);
    if (columns[name] < 0) errors.push(`## Sources needs a ${name} column`);
  }
  const markdownIds = new Set();
  for (const row of table.data.filter((cells) => cells.some((cell) => cell !== ''))) {
    const id = row[columns.source_id] ?? '(no source_id)';
    if (!/^SRC-\d+$/.test(id)) errors.push(`Sources row "${id}" has no SRC-* source_id`);
    else if (markdownIds.has(id)) errors.push(`Sources row "${id}" is duplicated`);
    else markdownIds.add(id);
    for (const name of SOURCE_COLUMNS) {
      if (columns[name] >= 0 && !String(row[columns[name]] ?? '').trim()) {
        errors.push(`${id} has no ${name} in ## Sources`);
      }
    }
    const cell = (name) => (columns[name] >= 0 ? String(row[columns[name]] ?? '').trim() : '');
    // The BP fingerprint is one value in two views: the Markdown row must carry
    // the same `state.bp_sha256` the JSON ledger is bound to.
    if (id === 'SRC-1' && typeof state?.bp_sha256 === 'string' && cell('sha256') !== state.bp_sha256) {
      errors.push('SRC-1 ## Sources sha256 does not match state.bp_sha256');
    }
    checkSourceFields(errors, id, {
      kind: cell('kind'),
      readiness: cell('readiness'),
      sensitivity: cell('sensitivity'),
      sha256: cell('sha256'),
    }, ' in ## Sources');
  }
  for (const id of ids) if (!markdownIds.has(id)) errors.push(`${id} is missing from ## Sources`);
  for (const id of markdownIds) if (!ids.has(id)) errors.push(`${id} is missing from basis/sources.json`);
}

function checkCoverage(runDir, errors) {
  const files = caseFiles(runDir);
  const file = path.join(runDir, 'basis/BASIS.md');
  // `checkSourceTable` already names a missing BASIS; do not crash the gate
  // with a raw ENOENT on the follow-up read.
  if (!files.exists(file)) return;
  const table = sectionTable(files.read(file), 'Coverage');
  if (!table) {
    errors.push('missing ## Coverage table');
    return;
  }
  const columns = {};
  for (const name of COVERAGE_COLUMNS) {
    columns[name] = table.headers.indexOf(name);
    if (columns[name] < 0) errors.push(`## Coverage needs a ${name} column`);
  }
  if (!hasSectionContent(files.read(file), 'Coverage')) errors.push('## Coverage has no data rows');
  const seenItems = new Set();
  for (const row of table.data.filter((cells) => cells.some((cell) => cell !== ''))) {
    const item = row[columns.item] || '(no item)';
    if (seenItems.has(item)) errors.push(`coverage ${item} is duplicated`);
    else seenItems.add(item);
    const requirement = row[columns.requirement];
    const state = row[columns.state];
    const route = String(row[columns.route] ?? '').trim();
    if (!['required', 'useful'].includes(requirement)) errors.push(`coverage ${item} has unknown requirement "${requirement}"`);
    if (!['available', 'partial', 'missing'].includes(state)) errors.push(`coverage ${item} has unknown state "${state}"`);
    if (requirement === 'required' && state === 'missing' && !COVERAGE_ROUTES.test(route)) {
      errors.push(`coverage ${item} is required+missing but its route is not human_now, hard_stop, research_batch, or revisit:`);
    }
  }
}

function checkBasisRefs(runDir, ids, errors) {
  const files = caseFiles(runDir);
  const basis = path.join(runDir, 'basis/BASIS.md');
  if (!files.exists(basis)) return;
  const table = sectionTable(files.read(basis), 'Basis Items');
  if (table) {
    const sourceCol = table.headers.indexOf('source_ref');
    const idCol = table.headers.indexOf('basis_id');
    if (sourceCol >= 0) {
      for (const row of table.data.filter((cells) => cells.some((cell) => cell !== ''))) {
        const label = row[idCol] || '(no basis_id)';
        for (const token of tokens(row[sourceCol])) {
          checkToken(token, ids, errors, `${label} source_ref`);
        }
      }
    }
  }

  const basisRes = readJsonObject(runDir, 'basis/basis.json');
  if (basisRes.ok && Array.isArray(basisRes.value.items)) {
    for (const [index, item] of basisRes.value.items.entries()) {
      const label = item && typeof item.basis_id === 'string' ? item.basis_id : `items[${index}]`;
      for (const token of tokens(item?.source_ref)) {
        checkToken(token, ids, errors, `${label} source_ref`);
      }
    }
  }
}

function checkToken(token, ids, errors, label) {
  if (!/^SRC-\d+$/.test(token)) {
    errors.push(`${label} "${token}" is not a SRC-* id`);
    return;
  }
  if (!ids.has(token)) errors.push(`${label} "${token}" is not in basis/sources.json`);
}

function checkDecisionRefs(runDir, ids, errors) {
  const files = caseFiles(runDir);
  const file = path.join(runDir, 'assessment/DECISIONS.md');
  if (!files.exists(file)) return;
  for (const cells of registerRows(parseDocument(files.read(file)), /^D-\d+$/)) {
    const id = cells[0];
    const evidence = cells[3] ?? '';
    for (const token of sourceTokens(evidence)) {
      if (!ids.has(token)) errors.push(`${id} evidence cites ${token}, which is not in basis/sources.json`);
    }
  }
}

/**
 * The v2+ source ledger gate: identity, readiness, sensitivity, coverage, and
 * resolution. A legacy run has no ledger contract; the caller skips it and
 * never reports PASS.
 */
export function checkSources(runDir) {
  const res = readRunState(runDir);
  if (res.error !== undefined) return { ok: false, errors: [res.error] };
  const { state } = res;
  if (!Number.isInteger(state.run_schema_version)) {
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' };
  }
  const errors = [];
  const ids = checkLedger(runDir, errors, state);
  checkSourceTable(runDir, ids, errors, state);
  checkCoverage(runDir, errors);
  checkBasisRefs(runDir, ids, errors);
  checkDecisionRefs(runDir, ids, errors);
  return { ok: errors.length === 0, errors };
}
