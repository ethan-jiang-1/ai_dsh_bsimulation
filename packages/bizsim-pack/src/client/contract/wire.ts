/**
 * Zero-dependency runtime guards for Cockpit HTTP JSON payloads.
 *
 * The client used to trust `response.json() as T`. Every endpoint now goes
 * through `decodeWire`, which validates the object and its wire-required
 * top-level shape; a miss throws `WireShapeError` and lands in the caller's
 * existing error path. Only the fields the client actually reads are checked,
 * and optional fields stay optional.
 */
import type {
  BundledSpecimenSummary,
  CaseRunRow,
  ProcessDetail,
  ProjectionData,
  RunSettings,
  StudioData,
  WorkspaceCasesRow,
} from '../../shared/contracts.ts'
import type { SimulationMethodManifest } from '../../shared/methods/types.ts'
import { isCausalWhatIfStudioPayload } from '../../shared/methods/what-if-causal.ts'
import type { IngestFileRecord, IngestSummary } from '../../shared/ingest-contract.ts'

export class WireShapeError extends Error {
  readonly label: string

  constructor(label: string, reason: string) {
    super(`${label} response ${reason}`)
    this.name = 'WireShapeError'
    this.label = label
  }
}

function isWireRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function isNullableRecord(value: unknown): boolean {
  return value === null || typeof value === 'undefined' || isWireRecord(value)
}

/** The single zero-dependency narrowing entry point for an HTTP JSON response. */
export function decodeWire<T extends Record<string, unknown>>(
  value: unknown,
  label: string,
  shape: (record: Record<string, unknown>) => record is T,
): T {
  if (!isWireRecord(value)) throw new WireShapeError(label, 'must be a JSON object')
  if (!shape(value)) throw new WireShapeError(label, 'has an unexpected shape')
  return value
}

/** Projection payloads: a brief projection has `run`; a no-run answer has `code`. */
export function isProjectionShape(
  record: Record<string, unknown>,
): record is Record<string, unknown> & ProjectionData {
  if (!(typeof record.code === 'string' || isWireRecord(record.run))) return false
  if ('run' in record && !isNullableRecord(record.run)) return false
  if ('readiness' in record && !isNullableRecord(record.readiness)) return false
  if ('brief' in record && !isNullableRecord(record.brief)) return false
  if ('process' in record && !isNullableRecord(record.process)) return false
  if ('ask' in record && !isNullableRecord(record.ask)) return false
  for (const key of ['errors', 'readErrors'] as const) {
    if (key in record && !isStringArray(record[key])) return false
  }
  for (const key of ['missing', 'decisions', 'blockers', 'feedback_notes'] as const) {
    if (key in record && !Array.isArray(record[key]) && !isWireRecord(record[key])) return false
  }
  return true
}

/** Process detail: a no-run envelope, else the host's `phases` array. */
export function isProcessDetailShape(
  record: Record<string, unknown>,
): record is Record<string, unknown> & ProcessDetail {
  if (typeof record.code === 'string') return true
  if (!Array.isArray(record.phases)) return false
  for (const key of ['gates', 'verdicts', 'hitl', 'subagents'] as const) {
    if (key in record && !Array.isArray(record[key])) return false
  }
  if ('checks' in record && !isNullableRecord(record.checks)) return false
  if ('scope' in record && !isNullableRecord(record.scope)) return false
  if ('pev' in record && !isNullableRecord(record.pev)) return false
  if ('errors' in record && !isStringArray(record.errors)) return false
  return true
}

/** Studio detail: a no-run envelope, else the host's `basis` object. */
export function isStudioDataShape(
  record: Record<string, unknown>,
): record is Record<string, unknown> & StudioData {
  if (typeof record.code === 'string') return true
  if (!isWireRecord(record.basis)) return false
  for (const key of ['sources', 'verdicts', 'scenarios', 'criteria'] as const) {
    if (key in record && !Array.isArray(record[key])) return false
  }
  if ('model' in record && !isNullableRecord(record.model)) return false
  if (
    isWireRecord(record.model)
    && 'causal' in record.model
    && record.model.causal !== undefined
    && !isCausalWhatIfStudioPayload(record.model.causal)
  ) return false
  if ('posture' in record && !isNullableRecord(record.posture)) return false
  if ('iterationDiff' in record && !isNullableRecord(record.iterationDiff)) return false
  if ('errors' in record && !isStringArray(record.errors)) return false
  return true
}

function isSettingsRecord(value: unknown): boolean {
  return value === null || typeof value === 'undefined' || isWireRecord(value)
}

export interface SettingsResponse {
  settings?: RunSettings | null
  code?: string
}

function isSettingsResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & SettingsResponse {
  if (!('settings' in record) || !isSettingsRecord(record.settings)) return false
  if ('code' in record && record.code !== undefined && typeof record.code !== 'string') return false
  return true
}

/** `{ settings }` answers of the workspace settings route. */
export function decodeSettingsResponse(value: unknown): SettingsResponse {
  return decodeWire(value, 'run-settings', isSettingsResponse)
}

export interface SettingsWriteResponse {
  settings?: RunSettings | null
}

function isSettingsWriteResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & SettingsWriteResponse {
  return 'settings' in record && isSettingsRecord(record.settings)
}

export function decodeSettingsWriteResponse(value: unknown): SettingsWriteResponse {
  return decodeWire(value, 'run-settings write', isSettingsWriteResponse)
}

function isCaseRunRow(value: unknown): value is CaseRunRow {
  return isWireRecord(value) && typeof value.path === 'string'
}

function isWorkspaceCasesRow(value: unknown): value is WorkspaceCasesRow {
  return isWireRecord(value) && Array.isArray(value.runs) && value.runs.every(isCaseRunRow)
}

/** A workspace row may also be an error row from one unreadable workspace. */
function isCasesRowOrErrorRow(value: unknown): boolean {
  if (isWorkspaceCasesRow(value)) return true
  return isWireRecord(value) && typeof value.error === 'string'
}

export interface CasesResponse {
  cases?: readonly WorkspaceCasesRow[]
  currentRun?: string | null
}

function isCasesResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & CasesResponse {
  if (!('cases' in record) || !Array.isArray(record.cases)) return false
  if (!(record.cases as unknown[]).every(isCasesRowOrErrorRow)) return false
  if ('currentRun' in record && record.currentRun !== null && typeof record.currentRun !== 'string') return false
  return true
}

/** `POST /bizsim/cases` answer: the validated workspace rows. */
export function decodeCasesResponse(value: unknown): CasesResponse {
  return decodeWire(value, 'cases', isCasesResponse)
}

export interface WorkspaceResponse {
  workspace?: string | null
  exists?: boolean
  defaultWorkspaceName?: unknown
}

function isWorkspaceResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & WorkspaceResponse {
  if ('workspace' in record && record.workspace !== undefined && record.workspace !== null
    && typeof record.workspace !== 'string') return false
  if ('exists' in record && record.exists !== undefined && typeof record.exists !== 'boolean') return false
  return typeof record.workspace === 'string' || record.workspace === null
    || typeof record.defaultWorkspaceName === 'string'
}

/** `GET /bizsim/workspace` answer (workspace and/or CLI default name). */
export function decodeWorkspaceResponse(value: unknown): WorkspaceResponse {
  return decodeWire(value, 'workspace', isWorkspaceResponse)
}

export interface WorkspaceActivationResponse {
  workspaceId?: string
  id?: string
}

function isWorkspaceActivationResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & WorkspaceActivationResponse {
  return typeof record.workspaceId === 'string' || typeof record.id === 'string'
}

/** `POST /bizsim/workspace/default` answer: one addressable workspace id. */
export function decodeWorkspaceActivation(value: unknown): WorkspaceActivationResponse {
  return decodeWire(value, 'workspace activation', isWorkspaceActivationResponse)
}

export interface CreatedCaseResponse {
  casePath: string
  [key: string]: unknown
}

function isCreatedCaseResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & CreatedCaseResponse {
  return typeof record.casePath === 'string'
}

/** `POST /bizsim/cases/new` answer: the created case path. */
export function decodeCreatedCase(value: unknown): CreatedCaseResponse {
  return decodeWire(value, 'new case', isCreatedCaseResponse)
}

function isAnyWireRecord(record: Record<string, unknown>): record is Record<string, unknown> {
  return isWireRecord(record)
}

/** `POST /bizsim/case/accept-pack` answer: the host's created object. */
export function decodeAcceptPack(value: unknown): Record<string, unknown> {
  return decodeWire(value, 'accept-pack', isAnyWireRecord)
}

export interface IntakeImportResult {
  sourceName?: string | undefined
  manifestRel?: string | undefined
  code?: string | undefined
  error?: string | undefined
  summary?: Partial<IngestSummary> | undefined
  files?: readonly IngestFileRecord[] | undefined
  bpTruncated?: boolean | undefined
  omittedFromBp?: readonly string[] | undefined
}

function isIntakeImportResult(
  record: Record<string, unknown>,
): record is Record<string, unknown> & IntakeImportResult {
  for (const key of ['code', 'error'] as const) {
    if (key in record && record[key] !== undefined && typeof record[key] !== 'string') return false
  }
  return true
}

/** `POST /bizsim/intake/import` answer: success or a coded `{error, code}`. */
export function decodeIntakeImport(value: unknown): IntakeImportResult {
  return decodeWire(value, 'intake import', isIntakeImportResult)
}

export interface ErrorEnvelope {
  error?: string
  code?: string
  workspace?: string
  field?: string | null
}

function isErrorEnvelope(
  record: Record<string, unknown>,
): record is Record<string, unknown> & ErrorEnvelope {
  for (const key of ['error', 'code', 'workspace'] as const) {
    if (key in record && record[key] !== undefined && typeof record[key] !== 'string') return false
  }
  if ('field' in record && record.field !== null && record.field !== undefined && typeof record.field !== 'string') return false
  return true
}

/** Coded HTTP error bodies read by setters/stores after a non-ok response. */
export function decodeErrorEnvelope(value: unknown): ErrorEnvelope {
  return decodeWire(value, 'error', isErrorEnvelope)
}

export function decodeProjection(value: unknown): ProjectionData {
  return decodeWire(value, 'projection', isProjectionShape)
}

export function decodeProcessDetail(value: unknown): ProcessDetail {
  return decodeWire(value, 'process detail', isProcessDetailShape)
}

export function decodeStudioData(value: unknown): StudioData {
  return decodeWire(value, 'studio detail', isStudioDataShape)
}

export interface SessionEnterResponse {
  retired?: readonly string[]
}

function isSessionEnterResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & SessionEnterResponse {
  if (!('retired' in record) || record.retired === undefined) return true
  return Array.isArray(record.retired) && record.retired.every(item => typeof item === 'string')
}

/** `POST /bizsim/session/enter` answer: the sessions it retired (optional). */
export function decodeSessionEnterResponse(value: unknown): SessionEnterResponse {
  return decodeWire(value, 'session enter', isSessionEnterResponse)
}

export interface MethodsResponse {
  readonly methods: readonly SimulationMethodManifest[]
}

function isMethodManifestSummary(value: unknown): value is SimulationMethodManifest {
  return isWireRecord(value)
    && typeof value.id === 'string'
    && typeof value.version === 'number'
    && typeof value.title_zh === 'string'
    && typeof value.title_en === 'string'
}

function isMethodsResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & MethodsResponse {
  return Array.isArray(record.methods) && record.methods.every(isMethodManifestSummary)
}

/** `GET /bizsim/methods` answer: registered simulation method manifests. */
export function decodeMethodsResponse(value: unknown): MethodsResponse {
  return decodeWire(value, 'methods', isMethodsResponse)
}

export interface SpecimensResponse {
  readonly specimens: readonly BundledSpecimenSummary[]
}

function isBundledSpecimenSummary(value: unknown): value is BundledSpecimenSummary {
  return isWireRecord(value)
    && typeof value.id === 'string'
    && typeof value.method === 'string'
    && value.readonly === true
}

function isSpecimensResponse(
  record: Record<string, unknown>,
): record is Record<string, unknown> & SpecimensResponse {
  return Array.isArray(record.specimens) && record.specimens.every(isBundledSpecimenSummary)
}

/** `GET /bizsim/specimens` answer: validated bundled specimens catalog. */
export function decodeSpecimensResponse(value: unknown): SpecimensResponse {
  return decodeWire(value, 'specimens', isSpecimensResponse)
}
