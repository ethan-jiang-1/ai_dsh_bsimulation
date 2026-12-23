import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { errorMessage } from '../../checks/gates/lib.ts'

/**
 * Shared CLI plumbing for the read-only analyze probes.
 *
 * A probe writes to stdout, and `| head` closes that pipe; Node surfaces the
 * closed pipe as an EPIPE error on the stream. Exiting 0 there is what makes
 * `pnpm backlog:status | head` a normal command; every other stream error is a
 * real failure and must stay visible.
 */

/** The `error` listener every analyze probe installs on stdout. */
export function exitOnEpipe(error: NodeJS.ErrnoException): void {
  if (error.code === 'EPIPE') process.exit(0)
  throw error
}

/**
 * The tail every analyze probe shares: install the EPIPE listener, run only when
 * this module is the entry, and turn a thrown argument error into exit 2 with the
 * probe's name. One copy, so a new probe cannot drift its own convention.
 */
export function runProbeCli(
  name: string,
  main: (argv: readonly string[]) => number,
  moduleUrl: string,
): void {
  process.stdout.on('error', exitOnEpipe)
  // `moduleUrl` is the *caller's* `import.meta.url`: this helper lives in a
  // shared module, so comparing against its own URL would never match.
  const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(moduleUrl)
  if (!isMain) return
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${name}: ${errorMessage(error)}\n`)
    process.exitCode = 2
  }
}
