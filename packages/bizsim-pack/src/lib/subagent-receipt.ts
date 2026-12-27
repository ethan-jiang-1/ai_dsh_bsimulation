/**
 * Zero-dependency structured receipt validator for worker subagent handoffs.
 * Fails closed on missing keys, extra unexpected keys, invalid enums, malformed
 * `B-*` refs, unbounded strings, path traversal, or inconsistent status/stop_reason.
 */
import { isRecord } from './value.ts'

export const SUBAGENT_RECEIPT_KEYS = [
  'artifact_path',
  'status',
  'basis_refs',
  'gaps',
  'dropped',
  'stop_reason',
] as const

export const SUBAGENT_RECEIPT_STATUSES = [
  'completed',
  'blocked',
  'partial',
  'failed',
] as const

export const SUBAGENT_RECEIPT_STOP_REASONS = [
  'done',
  'missing_basis',
  'conflict',
  'scope_limit',
  'error',
] as const

export type SubagentReceiptStatus = (typeof SUBAGENT_RECEIPT_STATUSES)[number]
export type SubagentReceiptStopReason = (typeof SUBAGENT_RECEIPT_STOP_REASONS)[number]

export interface SubagentReceipt {
  readonly artifact_path: string
  readonly status: SubagentReceiptStatus
  readonly basis_refs: readonly string[]
  readonly gaps: readonly string[]
  readonly dropped: readonly string[]
  readonly stop_reason: SubagentReceiptStopReason
}

export type SubagentReceiptValidationResult =
  | { readonly ok: true; readonly value: SubagentReceipt }
  | { readonly ok: false; readonly errors: readonly string[] }

const ALLOWED_KEY_SET = new Set<string>(SUBAGENT_RECEIPT_KEYS)
const STATUS_SET = new Set<string>(SUBAGENT_RECEIPT_STATUSES)
const STOP_REASON_SET = new Set<string>(SUBAGENT_RECEIPT_STOP_REASONS)
const BASIS_ID_RE = /^B-\d+$/
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/
const MAX_PATH_CHARS = 240
const MAX_ITEM_CHARS = 400
const MAX_BASIS_REFS = 100
const MAX_LIST_ITEMS = 50

function isSafeRelativeCasePath(value: string): boolean {
  if (value.length === 0 || value.length > MAX_PATH_CHARS) return false
  if (CONTROL_CHAR_RE.test(value) || value.includes('\\')) return false
  if (value.startsWith('/') || /^[A-Za-z]:/.test(value)) return false
  const segments = value.split('/')
  if (segments.some(seg => seg === '' || seg === '.' || seg === '..')) return false
  return true
}

function validateBoundedStringArray(
  value: unknown,
  field: string,
  maxItems: number,
  errors: string[],
): string[] {
  if (!Array.isArray(value)) {
    errors.push(`${field} must be an array`)
    return []
  }
  if (value.length > maxItems) {
    errors.push(`${field} exceeds max length ${maxItems} (got ${value.length})`)
    return []
  }
  const out: string[] = []
  for (let i = 0; i < value.length; i += 1) {
    const item: unknown = value[i]
    if (typeof item !== 'string' || item.trim() === '') {
      errors.push(`${field}[${i}] must be a non-empty string`)
      continue
    }
    if (CONTROL_CHAR_RE.test(item)) {
      errors.push(`${field}[${i}] contains control characters`)
      continue
    }
    if (item.length > MAX_ITEM_CHARS) {
      errors.push(`${field}[${i}] exceeds ${MAX_ITEM_CHARS} characters`)
      continue
    }
    out.push(item.trim())
  }
  return out
}

/** Validate an unknown decoded value against the strict subagent receipt schema. */
export function validateSubagentReceipt(input: unknown): SubagentReceiptValidationResult {
  if (!isRecord(input)) {
    return { ok: false, errors: ['receipt must be a plain JSON object'] }
  }
  const errors: string[] = []
  for (const key of SUBAGENT_RECEIPT_KEYS) {
    if (!Object.hasOwn(input, key)) {
      errors.push(`missing required field: ${key}`)
    }
  }
  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEY_SET.has(key)) {
      errors.push(`unexpected field: ${key}`)
    }
  }

  let artifactPath = ''
  if (Object.hasOwn(input, 'artifact_path')) {
    if (
      typeof input.artifact_path !== 'string'
      || input.artifact_path.length > MAX_PATH_CHARS
      || CONTROL_CHAR_RE.test(input.artifact_path)
      || !isSafeRelativeCasePath(input.artifact_path.trim())
    ) {
      errors.push('artifact_path must be a bounded safe relative path within the case')
    } else {
      artifactPath = input.artifact_path.trim()
    }
  }

  let status: SubagentReceiptStatus | null = null
  if (Object.hasOwn(input, 'status')) {
    if (typeof input.status !== 'string' || !STATUS_SET.has(input.status)) {
      errors.push(`status must be one of ${SUBAGENT_RECEIPT_STATUSES.join('|')}`)
    } else {
      status = input.status as SubagentReceiptStatus
    }
  }

  let stopReason: SubagentReceiptStopReason | null = null
  if (Object.hasOwn(input, 'stop_reason')) {
    if (typeof input.stop_reason !== 'string' || !STOP_REASON_SET.has(input.stop_reason)) {
      errors.push(`stop_reason must be one of ${SUBAGENT_RECEIPT_STOP_REASONS.join('|')}`)
    } else {
      stopReason = input.stop_reason as SubagentReceiptStopReason
    }
  }

  const rawBasisRefs = Object.hasOwn(input, 'basis_refs')
    ? validateBoundedStringArray(input.basis_refs, 'basis_refs', MAX_BASIS_REFS, errors)
    : []
  const seenBasis = new Set<string>()
  for (let i = 0; i < rawBasisRefs.length; i += 1) {
    const ref = rawBasisRefs[i] ?? ''
    if (!BASIS_ID_RE.test(ref)) {
      errors.push(`basis_refs[${i}] "${ref}" must match B-<digits>`)
    } else if (seenBasis.has(ref)) {
      errors.push(`basis_refs contains duplicate id: ${ref}`)
    } else {
      seenBasis.add(ref)
    }
  }

  const gaps = Object.hasOwn(input, 'gaps')
    ? validateBoundedStringArray(input.gaps, 'gaps', MAX_LIST_ITEMS, errors)
    : []
  const dropped = Object.hasOwn(input, 'dropped')
    ? validateBoundedStringArray(input.dropped, 'dropped', MAX_LIST_ITEMS, errors)
    : []

  if (status !== null && stopReason !== null) {
    if (status === 'completed' && stopReason !== 'done') {
      errors.push(`status "completed" requires stop_reason "done" (got "${stopReason}")`)
    } else if (status !== 'completed' && stopReason === 'done') {
      errors.push(`status "${status}" cannot use stop_reason "done"`)
    }
  }

  if (errors.length > 0 || status === null || stopReason === null) {
    return { ok: false, errors }
  }
  return {
    ok: true,
    value: {
      artifact_path: artifactPath,
      status,
      basis_refs: rawBasisRefs,
      gaps,
      dropped,
      stop_reason: stopReason,
    },
  }
}

/** Parse raw JSON text and validate it against the strict subagent receipt schema. */
export function parseSubagentReceipt(raw: string): SubagentReceiptValidationResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return { ok: false, errors: [`invalid JSON receipt: ${detail}`] }
  }
  return validateSubagentReceipt(parsed)
}
