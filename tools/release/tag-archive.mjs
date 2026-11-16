import { execFileSync } from 'node:child_process';

/**
 * `git archive` is buffered through `execFileSync`, whose default `maxBuffer`
 * is 1 MiB. The pack source passed 1 MiB in 0.5.4 (1,085,440 bytes at the 0.5.4
 * tag), so `release:tag-smoke` died with ENOBUFS before it ever packed. Keep a
 * bound far above the source's growth curve and test it with a >1 MiB fixture.
 */
export const PACK_ARCHIVE_MAX_BUFFER = 64 * 1024 * 1024;

/** Read the pack subtree at a git ref as a tar buffer. */
export function readPackArchive(tag, { cwd }) {
  return execFileSync('git', ['archive', tag, 'packages/bizsim-pack'], {
    cwd,
    encoding: 'buffer',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: PACK_ARCHIVE_MAX_BUFFER,
  });
}
