/**
 * Zero-dependency boundary field decoders for untrusted JSON, wire, and in-memory payloads.
 *
 * Complements `src/lib/read.ts` (disk/JSON reading via `ReadResult`) and `src/lib/value.ts`
 * (errno classification and loose `isRecord` for host/Cordis instances).
 */

/** Discriminated decode outcome returned by every boundary decoder. */
export type DecodeResult<T> =
  | { readonly ok: true; readonly value: T }
  | {
    readonly ok: false
    readonly path: string
    readonly code: string
    readonly message: string
  }

function fail(path: string, code: string, message: string): DecodeResult<never> {
  return { ok: false, path, code, message }
}

/**
 * Decode a plain data object (`Object.prototype` or `null` prototype).
 * Rejects arrays, `null`, primitives, `Date`, `Map`, `RegExp`, and class instances.
 * @param value - untrusted input value
 * @param path - diagnostic field path
 * @returns decoded record or structured failure
 */
export function plainObject(value: unknown, path = '$'): DecodeResult<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return fail(path, 'expected_plain_object', `${path} must be a plain object`)
  }
  const proto: unknown = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) {
    return fail(path, 'expected_plain_object', `${path} must be a plain object`)
  }
  return { ok: true, value: value as Record<string, unknown> }
}

/**
 * Read an own property without leaking inherited `Object.prototype` keys.
 * @param obj - record-like object to inspect
 * @param key - property name to read
 * @returns own property value, or `undefined` when absent or inherited
 */
export function ownProp(obj: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(obj, key) ? obj[key] : undefined
}

/**
 * Decode a strict string without coercing numbers, booleans, or objects.
 * @param value - untrusted input value
 * @param path - diagnostic field path
 * @returns decoded string or structured failure
 */
export function strictString(value: unknown, path = '$'): DecodeResult<string> {
  if (typeof value !== 'string') {
    return fail(path, 'expected_string', `${path} must be a string`)
  }
  return { ok: true, value }
}

/**
 * Decode a string that contains at least one non-whitespace character, returning the trimmed value.
 * @param value - untrusted input value
 * @param path - diagnostic field path
 * @returns trimmed non-empty string or structured failure
 */
export function nonEmptyString(value: unknown, path = '$'): DecodeResult<string> {
  if (typeof value !== 'string') {
    return fail(path, 'expected_string', `${path} must be a string`)
  }
  const trimmed = value.trim()
  if (trimmed === '') {
    return fail(path, 'expected_non_empty_string', `${path} must be a non-empty string`)
  }
  return { ok: true, value: trimmed }
}

/**
 * Decode a finite IEEE-754 number (rejects `NaN`, `±Infinity`, and numeric strings).
 * @param value - untrusted input value
 * @param path - diagnostic field path
 * @returns decoded finite number or structured failure
 */
export function finiteNumber(value: unknown, path = '$'): DecodeResult<number> {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fail(path, 'expected_finite_number', `${path} must be a finite number`)
  }
  return { ok: true, value }
}

/**
 * Decode a safe integer inside `[min, max]` inclusive.
 * @param value - untrusted input value
 * @param min - inclusive lower bound
 * @param max - inclusive upper bound
 * @param path - diagnostic field path
 * @returns decoded safe integer or structured failure
 */
export function integerInRange(
  value: unknown,
  min: number,
  max: number,
  path = '$',
): DecodeResult<number> {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    return fail(path, 'expected_integer', `${path} must be a safe integer`)
  }
  if (value < min || value > max) {
    return fail(path, 'out_of_range', `${path} must be between ${min} and ${max}`)
  }
  return { ok: true, value }
}

/**
 * Decode a string literal belonging to a closed enum list.
 * @param value - untrusted input value
 * @param allowed - closed array of permitted string values
 * @param path - diagnostic field path
 * @returns matched enum member or structured failure
 */
export function enumOf<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
  path = '$',
): DecodeResult<T[number]> {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    return fail(path, 'invalid_enum', `${path} must be one of ${allowed.join('|')}`)
  }
  return { ok: true, value: value }
}

/**
 * Decode a strict boolean without accepting `'true'`, `0`, or `1`.
 * @param value - untrusted input value
 * @param path - diagnostic field path
 * @returns decoded boolean or structured failure
 */
export function booleanField(value: unknown, path = '$'): DecodeResult<boolean> {
  if (typeof value !== 'boolean') {
    return fail(path, 'expected_boolean', `${path} must be a boolean`)
  }
  return { ok: true, value }
}

/** Options for {@link stringArray}. */
export interface StringArrayOptions {
  /** When true, trim each item and reject empty or whitespace-only elements. */
  readonly nonEmptyItems?: boolean | undefined
}

/**
 * Decode an array of strings, preserving `${path}[index]` on element failures.
 * @param value - untrusted input value
 * @param path - diagnostic field path
 * @param opts - optional per-element trimming/non-empty rules
 * @returns decoded string array or structured failure
 */
export function stringArray(
  value: unknown,
  path = '$',
  opts: StringArrayOptions = {},
): DecodeResult<string[]> {
  if (!Array.isArray(value)) {
    return fail(path, 'expected_array', `${path} must be an array`)
  }
  const out: string[] = []
  for (let i = 0; i < value.length; i += 1) {
    const elemPath = `${path}[${i}]`
    const parsed = opts.nonEmptyItems ? nonEmptyString(value[i], elemPath) : strictString(value[i], elemPath)
    if (!parsed.ok) return parsed
    out.push(parsed.value)
  }
  return { ok: true, value: out }
}
