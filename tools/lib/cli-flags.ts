/**
 * Read one `--name value` flag from a raw argv list.
 *
 * @param argv - the argument list after the program name
 * @param name - the flag to find, including its leading dashes
 * @param fallback - what to return when the flag is absent
 * @returns the flag's value, or `fallback` when it is absent
 * @throws when the flag is present but has no value
 */
export function flag<T = string>(argv: readonly string[], name: string, fallback: T): T | string
export function flag(argv: readonly string[], name: string): string | null
export function flag(argv: readonly string[], name: string, fallback: string | null = null): string | null {
  const index = argv.indexOf(name)
  if (index < 0) return fallback
  const value = argv[index + 1]
  if (!value || value.startsWith('--')) throw new Error(`missing value for ${name}`)
  return value
}

/** Every value of a repeatable `--name value` flag, in argument order. */
export function flagValues(argv: readonly string[], name: string): string[] {
  const values: string[] = []
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] !== name) continue
    const value = argv[i + 1]
    if (!value || value.startsWith('--')) throw new Error(`missing value for ${name}`)
    values.push(value)
  }
  return values
}
