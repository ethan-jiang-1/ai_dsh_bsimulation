import fs from 'node:fs';
import path from 'node:path';

/** The workspace default settings file; `_*` is run-set meta. */
export const RUN_SETTINGS_FILE = '_run-settings.json';
export const PACE_VALUES = ['auto', 'fast', 'medium', 'slow', 'custom'];
export const EVIDENCE_VALUES = ['auto', 'bp_only', 'public_research', 'internal_data', 'custom'];
export const OUTPUT_VALUES = ['auto', 'brief', 'one_pager', 'board_memo', 'custom'];

export function defaultRunSettings() {
  return {
    v: 1,
    pace: 'auto',
    pace_text: '',
    evidence: 'auto',
    evidence_text: '',
    output: 'auto',
    output_text: '',
    updatedAt: null,
  };
}

function valueOf(input, key, allowed, fallback) {
  const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
  return allowed.includes(value) ? value : fallback;
}

function textOf(input, key) {
  return typeof input?.[key] === 'string' ? input[key].trim().slice(0, 500) : '';
}

/** Validate and normalize one settings object; unknown values fall back to auto. */
export function normalizeRunSettings(input) {
  const base = defaultRunSettings();
  return {
    ...base,
    pace: valueOf(input, 'pace', PACE_VALUES, base.pace),
    pace_text: textOf(input, 'pace_text'),
    evidence: valueOf(input, 'evidence', EVIDENCE_VALUES, base.evidence),
    evidence_text: textOf(input, 'evidence_text'),
    output: valueOf(input, 'output', OUTPUT_VALUES, base.output),
    output_text: textOf(input, 'output_text'),
    updatedAt: typeof input?.updatedAt === 'string' ? input.updatedAt : null,
  };
}

export function runSettingsPath(workspace) {
  return path.join(workspace, 'runs', RUN_SETTINGS_FILE);
}

/** Read the workspace default; a missing or malformed file is the default. */
export function readRunSettings(workspace) {
  const file = runSettingsPath(workspace);
  try {
    return normalizeRunSettings(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return defaultRunSettings();
  }
}

/** Atomic write of the workspace default; the caller has validated the path. */
export function writeRunSettings(workspace, input) {
  const dir = path.join(workspace, 'runs');
  fs.mkdirSync(dir, { recursive: true });
  const next = normalizeRunSettings({ ...input, updatedAt: new Date().toISOString() });
  const file = runSettingsPath(workspace);
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, file);
  return next;
}
