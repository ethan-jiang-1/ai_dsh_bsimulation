import fs from 'node:fs'
import path from 'node:path'
import { lstatOrNull } from './case-ops.ts'
import { parseJsonObject } from './read.ts'
import { DEFAULT_LANGUAGE, assertLanguage, withFileLock, type RunLanguage } from './state-core.ts'
import { asText, errorCodeOf, errorMessageOf, isRecord } from './value.ts'
import {
  EVIDENCE_VALUES,
  LOCALE_VALUES,
  OUTPUT_VALUES,
  PACE_VALUES,
  type RunSettings as SharedRunSettings,
} from '../shared/contracts.ts'
import { getSharedSimulationMethod, listSharedSimulationMethods } from '../shared/methods/registry.ts'
import { DEFAULT_SIMULATION_METHOD } from '../shared/methods/types.ts'
import { runSetDir } from './workspace.ts'

export { EVIDENCE_VALUES, LOCALE_VALUES, OUTPUT_VALUES, PACE_VALUES }

/** The workspace default settings file; `_*` is run-set meta. */
export const RUN_SETTINGS_FILE = '_run-settings.json'
export const SETTINGS_FIELDS = ['pace', 'evidence', 'output'] as const
/** Default simulation-method setting (`auto` lets H0 pick the best registered engine). */
export const DEFAULT_SIMULATION_METHOD_SETTING = 'auto' as const
/** Values H0 derives instead of copying into a posture column. */
export const DERIVED_SETTINGS_VALUES = ['auto', 'custom'] as const

/** Allowed values for `_run-settings.json#simulation_method` (`auto` plus registered engine IDs; never `custom`). */
export function allowedSimulationMethodSettings(): readonly string[] {
  return [DEFAULT_SIMULATION_METHOD_SETTING, ...listSharedSimulationMethods().map(m => m.id)]
}

export type SettingsField = (typeof SETTINGS_FIELDS)[number]

/**
 * The one settings→posture table. `null` means H0 derives the value (and says
 * why); every other entry is a legal run type or `## Run posture` value. The
 * `start` skill states the same table in prose; the keyless mapping test makes
 * this one total.
 */
export const POSTURE_MAP: Readonly<Record<SettingsField, Readonly<Record<string, string | null>>>> = {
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
}

/** Host-side normalized settings; extends the one shared wire declaration. */
export interface RunSettings extends SharedRunSettings {
  readonly v: number
  pace: string
  pace_text: string
  evidence: string
  evidence_text: string
  output: string
  output_text: string
  simulation_method: string
  locale: string | null
  updatedAt: string | null
}

export interface RunSettingsPosture {
  readonly run_type: string | null
  readonly evidence: string | null
  readonly output: string | null
  readonly derived: Record<string, boolean>
  readonly notes: Record<string, string>
}

export type ReadRunSettingsResult =
  | { readonly ok: true; readonly absent: boolean; readonly settings: RunSettings; readonly code?: undefined; readonly error?: undefined }
  | { readonly ok: false; readonly absent: false; readonly code: string; readonly error: string; readonly settings?: undefined }

export interface DeliveryLanguageResult {
  readonly language: RunLanguage
  readonly source: 'explicit' | 'settings' | 'default'
}

/** Resolved simulation method for new case initialization (`init` / `createCase`). */
export interface ResolvedSimulationMethodResult {
  readonly method: string
  readonly source: 'explicit' | 'settings' | 'default'
}

/** A settings input that cannot be stored; the route maps it to a 400. */
export class RunSettingsError extends Error {
  readonly code: string
  readonly field: string | null

  constructor(
    message: string,
    { code = 'invalid-run-settings', field = null }: { readonly code?: string; readonly field?: string | null } = {},
  ) {
    super(message)
    this.name = 'RunSettingsError'
    this.code = code
    this.field = field
  }
}

/** Return the canonical default workspace run settings record. */
export function defaultRunSettings(): RunSettings {
  return {
    v: 1,
    pace: 'auto',
    pace_text: '',
    evidence: 'auto',
    evidence_text: '',
    output: 'auto',
    output_text: '',
    simulation_method: DEFAULT_SIMULATION_METHOD_SETTING,
    locale: null,
    updatedAt: null,
  }
}

function valueOf(input: Record<string, unknown>, key: string, allowed: readonly string[], fallback: string): string {
  const raw = input[key]
  const value = typeof raw === 'string' ? raw.trim() : ''
  return allowed.includes(value) ? value : fallback
}

function textOf(input: Record<string, unknown>, key: string): string {
  // The requirement is the user's text and the posture note must carry it
  // whole; the route's body ceiling bounds the input, so no silent cut here.
  const raw = input[key]
  return typeof raw === 'string' ? raw.trim() : ''
}

function localeOf(input: Record<string, unknown>): string | null {
  const raw = input.locale
  const value = typeof raw === 'string' ? raw.trim() : ''
  return LOCALE_VALUES.includes(value) ? value : null
}

/**
 * Reject a custom branch with no requirement. This runs on the raw request,
 * before normalization: normalizing first would turn the empty selection into
 * `auto` and hide the misuse.
 */
export function validateRunSettingsInput(input: unknown): true {
  const record = isRecord(input) ? input : {}
  // A POST is validated, not normalized: an unknown value is a client error,
  // not a silent fall back to `auto`. `locale` stays governed by the HTTP
  // route (routes.ts) because pinned library tests preserve recorded locale on
  // null/invalid direct writeRunSettings calls (BUG-1006 / run-settings.spec.ts).
  const enums: Readonly<Record<string, readonly string[]>> = {
    pace: PACE_VALUES,
    evidence: EVIDENCE_VALUES,
    output: OUTPUT_VALUES,
    simulation_method: allowedSimulationMethodSettings(),
  }
  for (const [field, allowed] of Object.entries(enums)) {
    if (!(field in record)) continue
    const value = record[field]
    if (typeof value !== 'string' || !allowed.includes(value.trim())) {
      throw new RunSettingsError(`unknown ${field}: ${asText(value)}`, { code: 'invalid-settings-value', field })
    }
  }
  if ('v' in record && record.v !== 1) {
    throw new RunSettingsError(`unsupported settings version: ${asText(record.v)}`, { code: 'invalid-settings-value', field: 'v' })
  }
  for (const field of SETTINGS_FIELDS) {
    const rawVal = record[field]
    const value = typeof rawVal === 'string' ? rawVal.trim() : ''
    if (value !== 'custom') continue
    const rawText = record[`${field}_text`]
    const text = typeof rawText === 'string' ? rawText.trim() : ''
    if (text === '') throw new RunSettingsError(`${field} is custom and needs ${field}_text`, { code: 'custom-requires-text', field })
  }
  return true
}

/**
 * Validate and normalize one settings object; unknown values fall back to auto.
 * A legacy `custom` with no text is read as `auto` (it never named a
 * requirement); new writes cannot take that branch because they validate first.
 */
export function normalizeRunSettings(input: unknown): RunSettings {
  const record = isRecord(input) ? input : {}
  const base = defaultRunSettings()
  const next: RunSettings = {
    ...base,
    pace: valueOf(record, 'pace', PACE_VALUES, base.pace),
    pace_text: textOf(record, 'pace_text'),
    evidence: valueOf(record, 'evidence', EVIDENCE_VALUES, base.evidence),
    evidence_text: textOf(record, 'evidence_text'),
    output: valueOf(record, 'output', OUTPUT_VALUES, base.output),
    output_text: textOf(record, 'output_text'),
    simulation_method: valueOf(
      record,
      'simulation_method',
      allowedSimulationMethodSettings(),
      base.simulation_method,
    ),
    locale: localeOf(record),
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : null,
  }
  for (const field of SETTINGS_FIELDS) {
    const textVal = next[`${field}_text`]
    if (next[field] === 'custom' && textVal === '') next[field] = 'auto'
  }
  return next
}

/**
 * Resolve the settings into the posture vocabulary. `null` names a value H0
 * has to derive; `notes` carries the custom text that belongs in the posture
 * `note` column (never in `value`).
 */
export function postureFromSettings(input: unknown): RunSettingsPosture {
  const settings = normalizeRunSettings(input)
  const derived: Record<string, boolean> = {}
  const notes: Record<string, string> = {}
  for (const field of SETTINGS_FIELDS) {
    const fieldVal = settings[field]
    derived[field] = (DERIVED_SETTINGS_VALUES as readonly string[]).includes(fieldVal)
    notes[field] = fieldVal === 'custom' ? settings[`${field}_text`] : ''
  }
  return {
    run_type: POSTURE_MAP.pace[settings.pace] ?? null,
    evidence: POSTURE_MAP.evidence[settings.evidence] ?? null,
    output: POSTURE_MAP.output[settings.output] ?? null,
    derived,
    notes,
  }
}

/** Canonical path to `<workspace>/runs/_run-settings.json`. */
export function runSettingsPath(workspace: string): string {
  return path.join(runSetDir(workspace), RUN_SETTINGS_FILE)
}

/**
 * One read result for the workspace default:
 * - missing file: `{ ok: true, absent: true, settings: <defaults> }`
 * - readable file: `{ ok: true, absent: false, settings }`
 * - present but unreadable/unparsable: `{ ok: false, code: 'settings-unreadable', error }`
 *
 * A present file that cannot be used is a read failure, never an empty file; no
 * automatic write may replace it.
 */
export function readRunSettingsResult(workspace: string): ReadRunSettingsResult {
  const file = runSettingsPath(workspace)
  let stat: fs.Stats | null
  try {
    stat = lstatOrNull(file)
  } catch (error) {
    return { ok: false, absent: false, code: 'settings-unreadable', error: `settings file ${file} is unreadable: ${errorMessageOf(error)}` }
  }
  if (!stat) return { ok: true, absent: true, settings: defaultRunSettings() }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return {
      ok: false,
      absent: false,
      code: 'settings-unreadable',
      error: `settings file ${file} is ${stat.isSymbolicLink() ? 'a symlink' : 'not a regular file'}`,
    }
  }
  let text: string
  try {
    // bizsim-lint-allow no-raw-case-fs: reads workspace-level .run-settings.json with explicit ENOENT/unreadable codes
    text = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (errorCodeOf(error) === 'ENOENT') return { ok: true, absent: true, settings: defaultRunSettings() }
    return { ok: false, absent: false, code: 'settings-unreadable', error: `settings file ${file} is unreadable: ${errorMessageOf(error)}` }
  }
  const parsed = parseJsonObject(text, file)
  if (!parsed.ok) {
    return { ok: false, absent: false, code: 'settings-unreadable', error: `settings file ${file} is not valid JSON: ${parsed.error.message}` }
  }
  if ('v' in parsed.value && parsed.value.v !== 1) {
    return {
      ok: false,
      absent: false,
      code: 'settings-unreadable',
      error: `settings file ${file} has unsupported version: ${asText(parsed.value.v)}`,
    }
  }
  return { ok: true, absent: false, settings: normalizeRunSettings(parsed.value) }
}

/** The raw reader: throws on an unreadable file, so no caller silently gets defaults. */
export function readRunSettings(workspace: string): RunSettings {
  const result = readRunSettingsResult(workspace)
  if (!result.ok) throw Object.assign(new Error(result.error), { code: result.code })
  return result.settings
}

/** The workspace/run-set lock path beside `_run-settings.json` (never a run lock). */
export function runSettingsLockPath(workspace: string): string {
  return path.join(runSetDir(workspace), '_run-settings.lock')
}

/** Refuse an un-stat-able, symlinked, or non-regular settings leaf before writing. */
function assertSettingsLeaf(file: string): void {
  let existing: fs.Stats | null
  try {
    existing = lstatOrNull(file)
  } catch (error) {
    throw new RunSettingsError(`settings file ${file} is unreadable: ${errorMessageOf(error)}`, { code: 'settings-unreadable' })
  }
  if (existing && (existing.isSymbolicLink() || !existing.isFile())) {
    throw new RunSettingsError(`settings file ${file} is ${existing.isSymbolicLink() ? 'a symlink' : 'not a regular file'}`, {
      code: 'settings-unreadable',
    })
  }
}

/**
 * Atomic write of the workspace default; the caller has validated the path.
 * An empty custom is refused before the first write, so a bad request cannot
 * create `runs/` or the file. A caller that omits `locale` keeps the recorded
 * locale: the three settings groups must not erase the interface handoff.
 *
 * The whole read -> merge -> normalize -> tmp -> rename sequence runs inside
 * one workspace-level lock beside the settings file (not the run-level lock).
 */
export function writeRunSettings(workspace: string, input: unknown): RunSettings {
  validateRunSettingsInput(input)
  const dir = runSetDir(workspace)
  const file = runSettingsPath(workspace)
  assertSettingsLeaf(file)
  // The lock lives in the run set; ensure that directory exists before publish.
  // bizsim-lint-allow no-raw-case-fs: ensures workspace runs/ dir exists before atomic settings write
  fs.mkdirSync(dir, { recursive: true })
  return withFileLock(runSettingsLockPath(workspace), () => {
    assertSettingsLeaf(file)
    const recordedResult = readRunSettingsResult(workspace)
    if (!recordedResult.ok) {
      throw new RunSettingsError(recordedResult.error, { code: recordedResult.code })
    }
    const recordedSettings = recordedResult.settings
    const recorded = recordedSettings.locale
    const inputRecord = isRecord(input) ? input : {}
    const merged = { ...recordedSettings, ...inputRecord }
    for (const field of SETTINGS_FIELDS) {
      const textField = `${field}_text`
      // A partial edit of the prose alone cannot demote a recorded custom mode
      // merely because the text happens to be empty in this request.
      if (!(field in inputRecord) && textField in inputRecord
        && recordedSettings[field] === 'custom'
        && typeof inputRecord[textField] === 'string' && inputRecord[textField].trim() === '') {
        merged[textField] = recordedSettings[textField]
      }
    }
    const requested = 'locale' in inputRecord ? inputRecord.locale : undefined
    const cleaned = typeof requested === 'string' ? requested.trim() : ''
    // Surrounding whitespace is the same value, not an unknown one that silently
    // keeps the old locale; an unknown value still preserves the recorded one.
    const locale = cleaned === 'zh' || cleaned === 'en' ? cleaned : recorded
    const next = normalizeRunSettings({ ...merged, locale, updatedAt: new Date().toISOString() })
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
    let committed = false
    try {
      // bizsim-lint-allow no-raw-case-fs: stages workspace .run-settings.json temp file for atomic rename
      fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      // bizsim-lint-allow no-raw-case-fs: atomic rename for workspace .run-settings.json
      fs.renameSync(tmp, file)
      committed = true
    } finally {
      // bizsim-lint-allow no-raw-case-fs: cleans up uncommitted workspace .run-settings.json temp file
      if (!committed) fs.rmSync(tmp, { force: true })
    }
    return next
  }, {
    subject: 'workspace settings',
    missingMessage: lockDir => `workspace settings directory is unavailable: ${lockDir}`,
  })
}

export function resolveDeliveryLanguage({
  workspace = null,
  explicit = null,
}: {
  readonly workspace?: string | null | undefined
  readonly explicit?: string | null | undefined
} = {}): DeliveryLanguageResult {
  if (explicit !== null) {
    return { language: assertLanguage(asText(explicit).trim()), source: 'explicit' }
  }
  const settings = typeof workspace === 'string' && workspace.trim() !== '' ? readRunSettingsResult(workspace) : null
  const recorded = settings?.ok ? settings.settings.locale : null
  if (recorded) return { language: assertLanguage(recorded), source: 'settings' }
  return { language: DEFAULT_LANGUAGE, source: 'default' }
}

/**
 * Resolve the simulation method for a new case: explicit flag/option wins,
 * then a non-`auto` workspace `_run-settings.json#simulation_method`, then the
 * default registered method (`what-if`).
 */
export function resolveWorkspaceSimulationMethod({
  workspace = null,
  explicit = null,
}: {
  readonly workspace?: string | null | undefined
  readonly explicit?: string | null | undefined
} = {}): ResolvedSimulationMethodResult {
  if (typeof explicit === 'string' && explicit.trim() !== '') {
    return { method: getSharedSimulationMethod(explicit.trim()).id, source: 'explicit' }
  }
  if (typeof workspace === 'string' && workspace.trim() !== '') {
    const settingsRes = readRunSettingsResult(workspace)
    if (!settingsRes.ok) throw new Error(settingsRes.error)
    const configured = settingsRes.settings.simulation_method
    if (configured && configured !== DEFAULT_SIMULATION_METHOD_SETTING) {
      return { method: getSharedSimulationMethod(configured).id, source: 'settings' }
    }
  }
  return { method: DEFAULT_SIMULATION_METHOD, source: 'default' }
}
