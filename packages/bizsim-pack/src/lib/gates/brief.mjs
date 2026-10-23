import fs from 'node:fs';
import path from 'node:path';
import { readState } from '../state.mjs';
import {
  BRIEF_SCHEMA_VERSION,
  assessmentPath,
  finalPath,
  readRegion,
  regionDigest,
  briefStatus,
  briefDigest,
} from '../brief.mjs';
import { V9_FINAL_SECTIONS } from './final.mjs';

const PLACEHOLDER_LINE = /^(?:\*|-\s*)?(?:Cited\s+[A-Z]+-\d+\.?|TBD|TODO|\.\.\.|pending:.*|\(pending:.*\)|<[^>]*>|not set)$/i;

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

function regionErrors(runDir, file, label, digest, errors) {
  if (!fs.existsSync(file)) {
    errors.push(`missing ${path.relative(runDir, file)}`);
    return;
  }
  const text = fs.readFileSync(file, 'utf8');
  const region = readRegion(text);
  if (!region) {
    errors.push(`${label} has no marked decision-brief region`);
    return;
  }
  if (regionDigest(text) !== digest) errors.push(`${label} brief digest does not match the authored brief (re-render with bsim brief --write)`);
  for (const line of region.body.split('\n')) {
    if (PLACEHOLDER_LINE.test(line.trim())) errors.push(`${label} brief region still has a placeholder: ${line.trim()}`);
  }
}

/**
 * The v9 brief gate: one authored brief, a matching rendered region, a derived
 * readiness, and no placeholder form. It does not grade prose.
 */
export function checkBrief(runDir) {
  const errors = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < BRIEF_SCHEMA_VERSION) {
    return { ok: true, legacy: true, note: `legacy: the brief gate requires v${BRIEF_SCHEMA_VERSION}; this run is v${state.run_schema_version ?? 'legacy'}` };
  }

  const status = briefStatus(runDir);
  errors.push(...status.errors);
  if (!status.brief) {
    return { ok: false, errors: [...new Set([...errors, 'assessment/DECISION.json is missing'])], readiness: status.readiness };
  }
  if (status.readiness.state === 'not_ready') {
    const why = status.readiness.errors?.length ? `: ${status.readiness.errors.slice(0, 3).join('; ')}` : '';
    errors.push(`readiness not_ready${why}`);
  }

  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', status.digest, errors);
  const final = finalPath(runDir);
  if (fs.existsSync(final)) {
    regionErrors(runDir, final, 'FINAL.md', status.digest, errors);
    const text = fs.readFileSync(final, 'utf8');
    for (const section of V9_FINAL_SECTIONS) {
      if (section === 'Evidence map' || section === 'Decision brief') continue;
      const body = sectionBody(text, section);
      if (body === null) continue;
      if (body.split('\n').every((line) => !line.trim() || PLACEHOLDER_LINE.test(line.trim()))) {
        errors.push(`FINAL section "${section}" is only a placeholder`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    readiness: status.readiness,
    digest: status.digest,
  };
}

/** The final gate's read-only digest check; the brief gate owns readiness. */
export function finalBriefErrors(runDir, text) {
  let state = null;
  try { state = readState(runDir); } catch { return []; }
  if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < BRIEF_SCHEMA_VERSION) return [];
  const region = readRegion(text);
  if (!region) return ['FINAL has no marked decision-brief region'];
  let brief = null;
  try { brief = JSON.parse(fs.readFileSync(path.join(runDir, 'assessment/DECISION.json'), 'utf8')); } catch { return ['FINAL brief digest cannot be checked: assessment/DECISION.json is missing or invalid']; }
  const expected = briefDigest(runDir, brief);
  if (regionDigest(text) !== expected) return ['FINAL brief digest does not match the authored brief (re-render with bsim brief --write)'];
  return [];
}
