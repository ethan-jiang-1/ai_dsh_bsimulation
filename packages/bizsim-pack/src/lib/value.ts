/**
 * Value helpers shared by the digest, the gate shapes, and the receipt walk.
 *
 * `isRecord` existed twice (the HITL answerer and the Basis gate) and
 * `stableStringify` existed twice (the brief digests and the pack identity), each
 * pair byte-identical. A predicate with two owners drifts one edit at a time, so
 * they live here now.
 */

import { assertNever, stableStringify } from '../shared/contracts.ts'

export { assertNever, stableStringify }

/** True for a plain JSON object: not null, not an array, not a primitive. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Extract the Node errno/custom `code` property from an unknown thrown value. */
export function errorCodeOf(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined
}

/** Create an Error carrying a stable machine-readable `.code` without changing its message. */
export function codedError(code: string, message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code })
}

/** Extract a human-readable error message from an unknown thrown value. */
export function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : asText(error)
}

/** The coarse class of a failed case-file operation, shared by read and write surfaces. */
export type FsFailureCategory = 'directory' | 'permission' | 'symlink' | 'space' | 'missing' | 'unknown'

/**
 * The bounded clause a case diagnostic may show for a filesystem failure.
 *
 * An fs failure is named by class; its kernel text is never shown because it
 * carries the host's absolute path, the temp name, and the errno (BUG-787). A
 * caller's own error (an injected rename hook, a refused mode) carries no `code`
 * and keeps its sentence: it is not the host talking.
 * @param error - the thrown failure
 * @returns the clause to append after the artifact name
 */
export function fsFailureClauseOf(error: unknown): string {
  if (errorCodeOf(error) === undefined) return errorMessageOf(error)
  const category = fsFailureCategoryOf(error)
  switch (category) {
    case 'directory':
      return 'it is a directory, not a regular file'
    case 'permission':
      return 'permission denied'
    case 'symlink':
      return 'refusing to write through a symlink'
    case 'space':
      return 'the volume is out of space'
    case 'missing':
      return 'a parent directory is missing or not a directory'
    case 'unknown':
      return 'the write failed'
    default:
      return assertNever(category, 'FsFailureCategory')
  }
}

/**
 * Classify a filesystem failure by its cause, never by its rendered message.
 *
 * The kernel's text carries the host's absolute path and the errno name, which a
 * case diagnostic may not carry: it owes the run-relative artifact and a bounded
 * class (CHARTER §3). The reader and the writer ask this one function, so the two
 * surfaces cannot drift into two vocabularies (BUG-787).
 * @param error - the thrown fs failure
 * @returns the class a sentence may name
 */
export function fsFailureCategoryOf(error: unknown): FsFailureCategory {
  switch (errorCodeOf(error)) {
    case 'EISDIR':
      return 'directory'
    case 'EACCES':
    case 'EPERM':
    case 'EROFS':
      return 'permission'
    case 'ELOOP':
    case 'EMLINK':
      return 'symlink'
    case 'ENOSPC':
    case 'EDQUOT':
      return 'space'
    case 'ENOENT':
    case 'ENOTDIR':
      return 'missing'
    default:
      return 'unknown'
  }
}

/** Safely coerce an arbitrary value into text while preserving JS `toString()` semantics. */
export function asText(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return `${value}`
  const convert = (value as { toString?: unknown }).toString
  if (typeof convert !== 'function') return fallback
  try {
    const text: unknown = convert.call(value)
    return typeof text === 'string' ? text : fallback
  } catch {
    // A hostile or broken toString is data, not a reason to crash a gate.
    return fallback
  }
}
