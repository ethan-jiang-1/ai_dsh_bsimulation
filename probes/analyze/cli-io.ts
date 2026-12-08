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
