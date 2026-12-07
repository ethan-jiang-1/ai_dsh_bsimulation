/**
 * Value helpers shared by the digest, the gate shapes, and the receipt walk.
 *
 * `isRecord` existed twice (the HITL answerer and the Basis gate) and
 * `stableStringify` existed twice (the brief digests and the pack identity), each
 * pair byte-identical. A predicate with two owners drifts one edit at a time, so
 * they live here now.
 */

/** True for a plain JSON object: not null, not an array, not a primitive. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A deterministic JSON form: object keys sort, array order is kept. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/** Extract the Node errno/custom `code` property from an unknown thrown value. */
export function errorCodeOf(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined
}

/** Extract a human-readable error message from an unknown thrown value. */
export function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : asText(error)
}

/** Safely coerce an arbitrary value into text while preserving JS `toString()` semantics. */
export function asText(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return `${value}`
  return (value as { toString(): string }).toString()
}

/**
 * Exhaustive branch guard for discriminated unions and closed enums.
 * @param value - Unreachable value in exhaustive branch checks.
 * @param context - Label describing the switched value domain.
 */
export function assertNever(value: never, context = 'value'): never {
  throw new Error(`unexpected ${context}: ${JSON.stringify(value)}`)
}
