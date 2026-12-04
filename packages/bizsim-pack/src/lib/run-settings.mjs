import fs from 'node:fs';
import path from 'node:path';
import { lstatOrNull } from './case-ops.mjs';
import { parseJsonObject } from './read.mjs';
import { DEFAULT_LANGUAGE, assertLanguage } from './state.mjs';
import { runSetDir } from './workspace.mjs';

/** The workspace default settings file; `_*` is run-set meta. */
export const RUN_SETTINGS_FILE = '_run-settings.json';
export const SETTINGS_FIELDS = ['pace', 'evidence', 'output'];
export const PACE_VALUES = ['auto', 'fast', 'medium', 'slow', 'custom'];
export const EVIDENCE_VALUES = ['auto', 'bp_only', 'public_research', 'internal_data', 'named_human', 'custom'];
export const OUTPUT_VALUES = ['auto', 'brief', 'one_pager', 'board_memo', 'custom'];
/** The interface locale the client last observed; not a page control. */
export const LOCALE_VALUES = ['zh', 'en'];
/** Values H0 derives instead of copying into a posture column. */
export const DERIVED_SETTINGS_VALUES = ['auto', 'custom'];

/**
 * The one settings→posture table. `null` means H0 derives the value (and says
 * why); every other entry is a legal run type or `## Run posture` value. The
 * `start` skill states the same table in prose; the keyless mapping test makes
 * this one total.
 */
export const POSTURE_MAP = {
  pace: {
    auto: null,
    fast: 'quick_review',
    medium: 'stress_test',
    slow: 'decision_review',
    custom: null,
  },
  evidence: {
    auto: null,
    bp_only: 'bp_only',
    public_research: 'public_research',
    internal_data: 'internal_data',
    named_human: 'named_human',
    custom: null,
  },
  output: {
    auto: null,
    brief: 'brief',
    one_pager: 'one_pager',
    board_memo: 'board_memo',
    custom: null,
  },
};

/** A settings input that cannot be stored; the route maps it to a 400. */
export class RunSettingsError extends Error {
  /**
   * @param {string} message
   * @param {{ code?: string, field?: string | null }} [options]
   */
  constructor(message, { code = 'invalid-run-settings', field = null } = {}) {
    super(message);
    this.name = 'RunSettingsError';
    this.code = code;
    this.field = field;
  }
}

export function defaultRunSettings() {
  return {
    v: 1,
    pace: 'auto',
    pace_text: '',
    evidence: 'auto',
    evidence_text: '',
    output: 'auto',
    output_text: '',
    locale: null,
    updatedAt: null,
  };
}

function valueOf(input, key, allowed, fallback) {
  const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
  return allowed.includes(value) ? value : fallback;
}

function textOf(input, key) {
  // The requirement is the user's text and the posture note must carry it
  // whole; the route's body ceiling bounds the input, so no silent cut here.
  return typeof input?.[key] === 'string' ? input[key].trim() : '';
}

function localeOf(input) {
  const value = typeof input?.locale === 'string' ? input.locale.trim() : '';
  return LOCALE_VALUES.includes(value) ? value : null;
}

/**
 * Reject a custom branch with no requirement. This runs on the raw request,
 * before normalization: normalizing first would turn the empty selection into
 * `auto` and hide the misuse.
 * @param {unknown} input
 * @returns {true}
 */
export function validateRunSettingsInput(input) {
  const record = input && typeof input === 'object' && !Array.isArray(input) ? /** @type {Record<string, any>} */ (input) : {};
  // A POST is validated, not normalized: an unknown value is a client error,
  // not a silent fall back to `auto`.
  const enums = { pace: PACE_VALUES, evidence: EVIDENCE_VALUES, output: OUTPUT_VALUES };
  for (const [field, allowed] of Object.entries(enums)) {
    if (!(field in record)) continue;
    const value = record[field];
    if (typeof value !== 'string' || !allowed.includes(value.trim())) {
      throw new RunSettingsError(`unknown ${field}: ${String(value)}`, { code: 'invalid-settings-value', field });
    }
  }
  if ('v' in record && record.v !== 1) {
    throw new RunSettingsError(`unsupported settings version: ${String(record.v)}`, { code: 'invalid-settings-value', field: 'v' });
  }
  for (const field of SETTINGS_FIELDS) {
    const value = typeof input?.[field] === 'string' ? input[field].trim() : '';
    if (value !== 'custom') continue;
    const text = typeof input?.[`${field}_text`] === 'string' ? input[`${field}_text`].trim() : '';
    if (text === '') {
      throw new RunSettingsError(`${field} is custom and needs ${field}_text`, {
        code: 'custom-requires-text',
        field,
      });
    }
  }
  return true;
}

/**
 * Validate and normalize one settings object; unknown values fall back to auto.
 * A legacy `custom` with no text is read as `auto` (it never named a
 * requirement); new writes cannot take that branch because they validate first.
 */
export function normalizeRunSettings(input) {
  const base = defaultRunSettings();
  const next = {
    ...base,
    pace: valueOf(input, 'pace', PACE_VALUES, base.pace),
    pace_text: textOf(input, 'pace_text'),
    evidence: valueOf(input, 'evidence', EVIDENCE_VALUES, base.evidence),
    evidence_text: textOf(input, 'evidence_text'),
    output: valueOf(input, 'output', OUTPUT_VALUES, base.output),
    output_text: textOf(input, 'output_text'),
    locale: localeOf(input),
    updatedAt: typeof input?.updatedAt === 'string' ? input.updatedAt : null,
  };
  for (const field of SETTINGS_FIELDS) {
    if (next[field] === 'custom' && next[`${field}_text`] === '') next[field] = 'auto';
  }
  return next;
}

/**
 * Resolve the settings into the posture vocabulary. `null` names a value H0
 * has to derive; `notes` carries the custom text that belongs in the posture
 * `note` column (never in `value`).
 * @param {unknown} input
 * @returns {{
 *   run_type: string | null,
 *   evidence: string | null,
 *   output: string | null,
 *   derived: Record<string, boolean>,
 *   notes: Record<string, string>,
 * }}
 */
export function postureFromSettings(input) {
  const settings = normalizeRunSettings(input);
  /** @type {Record<string, boolean>} */
  const derived = {};
  /** @type {Record<string, string>} */
  const notes = {};
  for (const field of SETTINGS_FIELDS) {
    derived[field] = DERIVED_SETTINGS_VALUES.includes(settings[field]);
    notes[field] = settings[field] === 'custom' ? settings[`${field}_text`] : '';
  }
  return {
    run_type: POSTURE_MAP.pace[settings.pace],
    evidence: POSTURE_MAP.evidence[settings.evidence],
    output: POSTURE_MAP.output[settings.output],
    derived,
    notes,
  };
}

export function runSettingsPath(workspace) {
  return path.join(runSetDir(workspace), RUN_SETTINGS_FILE);
}

/**
 * One read result for the workspace default:
 * - missing file: `{ ok: true, absent: true, settings: <defaults> }`
 * - readable file: `{ ok: true, absent: false, settings }`
 * - present but unreadable/unparsable: `{ ok: false, code: 'settings-unreadable', error }`
 *
 * A present file that cannot be used is a read failure, never an empty file; no
 * automatic write may replace it.
 * @param {string} workspace
 * @returns {{ ok: true, absent: boolean, settings: ReturnType<typeof defaultRunSettings>, code?: never, error?: never } | { ok: false, absent: false, code: string, error: string, settings?: never }}
 */
export function readRunSettingsResult(workspace) {
  const file = runSettingsPath(workspace);
  let stat;
  try {
    stat = lstatOrNull(file);
  } catch (error) {
    return {
      ok: false,
      absent: false,
      code: 'settings-unreadable',
      error: `settings file ${file} is unreadable: ${error.message}`,
    };
  }
  if (!stat) return { ok: true, absent: true, settings: defaultRunSettings() };
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return {
      ok: false,
      absent: false,
      code: 'settings-unreadable',
      error: `settings file ${file} is ${stat.isSymbolicLink() ? 'a symlink' : 'not a regular file'}`,
    };
  }
  let text;
  try {
    // bizsim-lint-allow no-raw-case-fs: reads workspace-level .run-settings.json with explicit ENOENT/unreadable codes
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { ok: true, absent: true, settings: defaultRunSettings() };
    return {
      ok: false,
      absent: false,
      code: 'settings-unreadable',
      error: `settings file ${file} is unreadable: ${error.message}`,
    };
  }
  const parsed = parseJsonObject(text, file);
  if (!parsed.ok) {
    return {
      ok: false,
      absent: false,
      code: 'settings-unreadable',
      error: `settings file ${file} is not valid JSON: ${parsed.error.message}`,
    };
  }
  return { ok: true, absent: false, settings: normalizeRunSettings(parsed.value) };
}

/** The raw reader: throws on an unreadable file, so no caller silently gets defaults. */
export function readRunSettings(workspace) {
  const result = readRunSettingsResult(workspace);
  if (!result.ok) throw Object.assign(new Error(result.error), { code: result.code });
  return result.settings;
}

/**
 * Atomic write of the workspace default; the caller has validated the path.
 * An empty custom is refused before the first write, so a bad request cannot
 * create `runs/` or the file. A caller that omits `locale` keeps the recorded
 * locale: the three settings groups must not erase the interface handoff.
 */
export function writeRunSettings(workspace, input) {
  validateRunSettingsInput(input);
  const dir = runSetDir(workspace);
  const file = runSettingsPath(workspace);
  // Fail closed before mutating disk if _run-settings.json is un-stat-able, a
  // symlink, or a non-regular file (directory/FIFO). Explicit POST saves still
  // repair corrupt regular JSON files (2026-11-22-read-failure-attribution).
  let existing;
  try {
    existing = lstatOrNull(file);
  } catch (error) {
    throw Object.assign(new Error(`settings file ${file} is unreadable: ${error.message}`), {
      code: 'settings-unreadable',
    });
  }
  if (existing && (existing.isSymbolicLink() || !existing.isFile())) {
    throw Object.assign(
      new Error(`settings file ${file} is ${existing.isSymbolicLink() ? 'a symlink' : 'not a regular file'}`),
      { code: 'settings-unreadable' },
    );
  }
  // bizsim-lint-allow no-raw-case-fs: ensures workspace runs/ dir exists before atomic settings write
  fs.mkdirSync(dir, { recursive: true });
  const recordedResult = readRunSettingsResult(workspace);
  const recordedSettings = recordedResult.ok ? recordedResult.settings : defaultRunSettings();
  const recorded = recordedSettings.locale;
  const inputRecord = input && typeof input === 'object' && !Array.isArray(input) ? /** @type {Record<string, any>} */ (input) : {};
  const merged = { ...recordedSettings, ...inputRecord };
  const requested = 'locale' in inputRecord ? inputRecord.locale : undefined;
  const cleaned = typeof requested === 'string' ? requested.trim() : '';
  // Surrounding whitespace is the same value, not an unknown one that silently
  // keeps the old locale; an unknown value still preserves the recorded one.
  const locale = cleaned === 'zh' || cleaned === 'en' ? cleaned : recorded;
  const next = normalizeRunSettings({ ...merged, locale, updatedAt: new Date().toISOString() });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  let committed = false;
  try {
    // bizsim-lint-allow no-raw-case-fs: stages workspace .run-settings.json temp file for atomic rename
    fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    // bizsim-lint-allow no-raw-case-fs: atomic rename for workspace .run-settings.json
    fs.renameSync(tmp, file);
    committed = true;
  } finally {
    // bizsim-lint-allow no-raw-case-fs: cleans up uncommitted workspace .run-settings.json temp file
    if (!committed) fs.rmSync(tmp, { force: true });
  }
  return next;
}

/**
 * Resolve a new case's delivery language from one place.
 *
 * An explicit value wins; otherwise the interface locale the cockpit recorded
 * in the workspace settings is used; a workspace with no record falls back to
 * `zh`. `source` is the provenance the run writes to `logs/checks.md`, so a
 * fallback is visible instead of being reported as an explicit `zh`.
 * @param {{ workspace?: string | null, explicit?: string | null }} [input]
 * @returns {{ language: 'zh' | 'en', source: 'explicit' | 'settings' | 'default' }}
 */
export function resolveDeliveryLanguage({ workspace = null, explicit = null } = {}) {
  if (explicit !== null && explicit !== undefined) {
    return { language: assertLanguage(String(explicit).trim()), source: 'explicit' };
  }
  const settings = typeof workspace === 'string' && workspace.trim() !== ''
    ? readRunSettingsResult(workspace)
    : null;
  const recorded = settings?.ok ? settings.settings.locale : null;
  if (recorded) return { language: assertLanguage(recorded), source: 'settings' };
  return { language: DEFAULT_LANGUAGE, source: 'default' };
}
