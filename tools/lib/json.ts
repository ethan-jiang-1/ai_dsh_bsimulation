import fs from 'node:fs'

/**
 * Parse a JSON file this repository owns (a manifest, a recorded snapshot, a
 * tag's record). `shape` names the fields the caller reads, so an unparsable
 * or mis-shaped file fails where it is read instead of flowing downstream as
 * an untyped value.
 */
export function readJson<T>(file: string, shape: (value: unknown) => T): T {
  return shape(JSON.parse(fs.readFileSync(file, 'utf8')))
}

/** Like `readJson`, but a missing or unparsable file reads as `null`. */
export function readJsonOrNull<T>(file: string, shape: (value: unknown) => T): T | null {
  try {
    return readJson(file, shape)
  } catch {
    return null
  }
}
