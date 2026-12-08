import { execFileSync } from 'node:child_process'

/**
 * `git archive` is buffered through `execFileSync`, whose default `maxBuffer` is 1 MiB.
 * Keep a bound far above the pack source's growth curve and test it with a >1 MiB fixture.
 */
export const PACK_ARCHIVE_MAX_BUFFER = 64 * 1024 * 1024

/** Read the pack subtree at a git ref as a tar buffer. */
export function readPackArchive(tag: string, { cwd }: { cwd: string }): Buffer {
  return execFileSync('git', ['archive', tag, 'packages/bizsim-pack'], {
    cwd,
    encoding: 'buffer',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: PACK_ARCHIVE_MAX_BUFFER,
  })
}
