import path from 'node:path';
import { decisionRows } from '../ledger.mjs';
import { exists, has, read } from '../md.mjs';
import { readState } from '../state.mjs';

const STATUSES = ['draft', 'accepted', 'revised', 'rejected'];
const SETTLED = ['accepted', 'revised'];

/** Data rows of a `| D-… |` register, as trimmed cells. */
function decisionRowsOf(text) {
  return text
    .split('\n')
    .filter((line) => /^\|\s*D-\d+\s*\|/.test(line.trim()))
    .map((line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()));
}

function headerValue(text, key) {
  const match = text.match(new RegExp(`^\\s*-\\s*${key}:\\s*(\\S+)\\s*$`, 'im'));
  return match?.[1] ?? null;
}

function sectionBody(text, heading) {
  const lines = text.split('\n');
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

function sourceLedger(runDir) {
  const file = path.join(runDir, 'basis/sources.json');
  if (!exists(file)) return null;
  try {
    const data = JSON.parse(read(file));
    return new Map((data.sources ?? []).map((source) => [source.source_id, source]));
  } catch {
    return new Map();
  }
}

function checkSettlement(runDir, rows, errors) {
  const sources = sourceLedger(runDir);
  const ledger = decisionRows(runDir);
  const known = new Map(rows.map((cells) => [cells[0], cells]));
  for (const cells of rows) {
    const [id, claim, basis, evidence, confidence, impact, status, reviewer, planEffect] = cells;
    const label = id || '(no D-ID)';
    if (!/^D-\d+$/.test(id)) errors.push(`${label} has no D-* id`);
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
    if (!String(reviewer ?? '').startsWith('human:') && !/^DEC-\d+$/.test(reviewer ?? '')) {
      errors.push(`${label} is ${status} but its reviewer is not DEC-* or human:<name>`);
    } else if (/^DEC-\d+$/.test(reviewer) && !ledger.some((row) => row.id === reviewer)) {
      errors.push(`${label} reviewer ${reviewer} is not in decisions/DECISIONS.md`);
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

  const conclusion = sectionBody(read(path.join(runDir, 'assessment/ASSESSMENT.md')), 'Core conclusion');
  if (conclusion) {
    for (const ref of [...new Set([...conclusion.matchAll(/D-\d+/g)].map((match) => match[0]))]) {
      const cells = known.get(ref);
      if (!cells) errors.push(`Core conclusion cites ${ref}, which is not in assessment/DECISIONS.md`);
      else if (!SETTLED.includes(cells[6])) errors.push(`Core conclusion cites ${ref} with status ${cells[6]}, not accepted/revised`);
    }
  }
}

export function checkAssessment(runDir) {
  const errors = [];
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md');
  if (!exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] };
  const text = read(assessment);
  if (!has(text, '## Core conclusion')) errors.push('missing ## Core conclusion');
  if (!has(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed');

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
  if (!exists(decisions)) {
    errors.push('missing assessment/DECISIONS.md');
  } else {
    const rows = decisionRowsOf(read(decisions));
    if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row');
    if (version >= 5) {
      checkSettlement(runDir, rows, errors);
    } else {
      for (const row of rows) {
        const id = row[0] || '(no id)';
        if (!row[1]) errors.push(`${id} has no claim`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
