/**
 * Value helpers shared by the digest, the gate shapes, and the receipt walk.
 *
 * `isRecord` existed twice (the HITL answerer and the Basis gate) and
 * `stableStringify` existed twice (the brief digests and the pack identity), each
 * pair byte-identical. A predicate with two owners drifts one edit at a time, so
 * they live here now.
 */

/** True for a plain JSON object: not null, not an array, not a primitive. */
export function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A deterministic JSON form: object keys sort, array order is kept. */
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Exhaustive branch guard for discriminated unions and closed enums.
 * @param {never} value
 * @param {string} [context]
 * @returns {never}
 */
export function assertNever(value, context = 'value') {
  throw new Error(`unexpected ${context}: ${JSON.stringify(value)}`);
}
