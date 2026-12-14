import assert from 'node:assert/strict'

/**
 * The error a command threw, or a failed assertion when it did not refuse.
 *
 * A refusal test needs the error object to assert its message after the
 * behavioral assertions; `assert.throws` inverts that order (the message check
 * runs first), which makes the red observe the wrong thing when the message is
 * exactly what the reverse patch changes.
 * @param fn - the call that must refuse
 * @returns the refusal
 */
export function refusalOf(fn: () => unknown): Error {
  try {
    fn()
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error))
  }
  return assert.fail('expected the command to refuse')
}
