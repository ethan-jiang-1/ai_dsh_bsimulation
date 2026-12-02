import path from 'node:path';
import { caseFiles, finalFile } from '../read.mjs';
import { sectionBody } from '../md.mjs';
import { readState } from '../state.mjs';
import {
  BRIEF_SCHEMA_VERSION,
  assessmentPath,
  readRegion,
  regionDigest,
  briefStatus,
} from '../brief.mjs';
import { V9_FINAL_SECTIONS } from './final.mjs';
import { GrammarError, isPlaceholderText } from '../document.mjs';
import { decisionRows } from '../decisions.mjs';

const PLACEHOLDER_LINE = /^(?:\*|-\s*)?(?:Cited\s+[A-Z]+-\d+\.?|TBD|TODO|\.\.\.|pending:.*|\(pending:.*\)|<[^>]*>|not set)$/i;

function isPlaceholderLine(trimmed) {
  if (!trimmed) return false;
  if (PLACEHOLDER_LINE.test(trimmed)) return true;
  const stripped = trimmed.replace(/^(?:\*|-\s*)/, '').trim();
  return stripped !== '' && isPlaceholderText(stripped);
}

function regionErrors(runDir, file, label, digest, errors) {
  const files = caseFiles(runDir);
  if (!files.exists(file)) {
    errors.push(`missing ${path.relative(runDir, file)}`);
    return;
  }
  const text = files.read(file);
  // A gate returns data: a malformed document is an error row, never a raw throw.
  let region = null;
  let actual = null;
  try {
    region = readRegion(text);
    if (region) actual = regionDigest(text);
  } catch (error) {
    errors.push(`${label}: ${error.message}`);
    return;
  }
  if (!region) {
    errors.push(`${label} has no marked decision-brief region`);
    return;
  }
  if (actual !== digest) errors.push(`${label} brief digest does not match the authored brief (re-render with bsim brief --write)`);
  for (const line of region.body.split('\n')) {
    const trimmed = line.trim();
    if (isPlaceholderLine(trimmed)) {
      errors.push(`${label} brief region still has a placeholder: ${trimmed}`);
    }
  }
}

/**
 * The v9 brief gate: one authored brief, a matching rendered region, a derived
 * readiness, and no placeholder form. It does not grade prose.
 */
export function checkBrief(runDir) {
  // CHARTER §3: a gate returns data. A malformed document is one error row.
  try {
    return checkBriefInner(runDir);
  } catch (error) {
    if (error instanceof GrammarError) return { ok: false, errors: [`${error.rule}: ${error.message}`] };
    throw error;
  }
}

function checkConfirmedDecisions(runDir, brief, errors) {
  let rows = [];
  try {
    rows = decisionRows(runDir);
  } catch (error) {
    errors.push(`decisions/DECISIONS.md: ${error.message}`);
    return;
  }
  const recorded = new Set(
    (Array.isArray(brief.provenance?.decisions_recorded) ? brief.provenance.decisions_recorded : [])
      .map((id) => String(id ?? '').trim()),
  );
  const missing = rows
    .filter((row) => String(row.status ?? '').toLowerCase() === 'confirmed' && !recorded.has(row.id))
    .map((row) => row.id);
  if (missing.length > 0) {
    errors.push(`provenance.decisions_recorded is missing confirmed ledger decisions: ${missing.join(', ')}`);
  }
}

function checkBriefInner(runDir) {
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
    // A read failure is its own diagnosis; only an absent brief is "missing".
    if (status.errors.length > 0) {
      return { ok: false, errors: [...new Set(errors)], readiness: status.readiness };
    }
    return { ok: false, errors: [...new Set([...errors, 'assessment/DECISION.json is missing'])], readiness: status.readiness };
  }
  if (status.readiness.state === 'not_ready') {
    const why = status.readiness.errors?.length ? `: ${status.readiness.errors.slice(0, 3).join('; ')}` : '';
    errors.push(`readiness not_ready${why}`);
  }

  checkConfirmedDecisions(runDir, status.brief, errors);
  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', status.digest, errors);
  const final = finalFile(runDir);
  if (final.isFile) {
    regionErrors(runDir, final.path, 'FINAL.md', status.digest, errors);
    const text = caseFiles(runDir).read(final.path);
    for (const section of V9_FINAL_SECTIONS) {
      if (section === 'Evidence map' || section === 'Decision brief') continue;
      const body = sectionBody(text, section);
      if (body === null) continue;
      if (body.split('\n').every((line) => !line.trim() || isPlaceholderLine(line.trim()))) {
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
