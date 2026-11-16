import fs from 'node:fs';
import path from 'node:path';
import { staleDistTarballs } from './dist-cleanup.mjs';

/**
 * Apply a validated artifact to `_dist/`.
 *
 * Validation happens first: a refusal returns before the destination is
 * touched, so the existing tarball for the same version survives a failed
 * re-cut. Only a validated artifact may replace the current tarball or remove
 * an older one.
 */
export function refreshDist({ dist, stagedTarball, tarballName, packName, taggedProblems }) {
  const errors = [...(taggedProblems?.errors ?? [])];
  const target = path.join(dist, tarballName);
  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      removed: [],
      preserved: fs.existsSync(target) ? target : null,
    };
  }

  fs.mkdirSync(dist, { recursive: true });
  // Copy beside the target and rename only after the staged bytes are in the
  // destination filesystem. A failed copy leaves the previous artifact alone.
  const stagedTarget = path.join(dist, `.${tarballName}.tmp`);
  fs.copyFileSync(stagedTarball, stagedTarget);
  try {
    fs.renameSync(stagedTarget, target);
  } catch (error) {
    if (error.code !== 'EEXIST' && error.code !== 'EPERM') throw error;
    fs.rmSync(target, { force: true });
    fs.renameSync(stagedTarget, target);
  }

  const removed = [];
  for (const name of staleDistTarballs(fs.readdirSync(dist), { packName })) {
    if (name === tarballName) continue;
    const file = path.join(dist, name);
    fs.rmSync(file, { force: true });
    removed.push(file);
  }
  return { ok: true, errors: [], removed, preserved: target };
}
