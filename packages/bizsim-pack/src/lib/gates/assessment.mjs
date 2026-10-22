import path from 'node:path';
import { exists, has, read } from '../md.mjs';
import { readState } from '../state.mjs';

/** Data rows of a `| D-… |` register, as trimmed cells. */
function decisionRows(text) {
  return text
    .split('\n')
    .filter((line) => /^\|\s*D-\d+\s*\|/.test(line.trim()))
    .map((line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()));
}

function headerValue(text, key) {
  const match = text.match(new RegExp(`^\\s*-\\s*${key}:\\s*(\\S+)\\s*$`, 'im'));
  return match?.[1] ?? null;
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
  if (state && Number.isInteger(state.run_schema_version) && state.run_schema_version >= 4 && state.basis_digest) {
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
    const rows = decisionRows(read(decisions));
    if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row');
    for (const row of rows) {
      const id = row[0] || '(no id)';
      if (!row[1]) errors.push(`${id} has no claim`);
    }
  }
  return { ok: errors.length === 0, errors };
}
