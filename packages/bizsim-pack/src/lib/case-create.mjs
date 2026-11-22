import fs from 'node:fs';
import path from 'node:path';
import { RUN_SET_MARKER, packRoot } from './paths.mjs';
import { RUN_TYPES } from './state.mjs';
import { runSetDir } from './workspace.mjs';

/**
 * The input rules every case-creation path shares: a slug, a run type, and the
 * `runs/` directory. The `.bizsim.json` marker is deliberately *not* written by
 * every caller: a run set is identified by the marker or by a real case child,
 * and only `bsim init` creates a run set before a case exists.
 */
export const CASE_SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;

export function assertCaseSlug(slug) {
  if (typeof slug !== 'string' || !CASE_SLUG.test(slug)) {
    throw new Error('slug must match [a-z0-9][a-z0-9-]{0,40}');
  }
  return slug;
}

export function defaultCaseSlug(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export function assertRunType(runType) {
  if (!RUN_TYPES.includes(runType)) {
    throw new Error(`invalid run type: ${runType}; expected ${RUN_TYPES.join('|')}`);
  }
  return runType;
}

/** Create `runs/` and its one-shot `*` gitignore; never touches an existing file. */
export function ensureRunsDir(workspace) {
  const runs = runSetDir(workspace);
  fs.mkdirSync(runs, { recursive: true, mode: 0o700 });
  const gitignore = path.join(runs, '.gitignore');
  if (!fs.existsSync(gitignore)) {
    fs.writeFileSync(gitignore, '*\n', { encoding: 'utf8', mode: 0o600 });
  }
  return runs;
}

/**
 * Write the run-set marker once. Only `bsim init` calls this: it is the one
 * path that creates a run set before a case child exists. A marker that is
 * already there is never rewritten, so a rejected retry cannot re-date it.
 */
export function writeRunSetMarker(runs) {
  const marker = path.join(runs, RUN_SET_MARKER);
  if (fs.existsSync(marker)) return marker;
  // `packRoot()` resolves with `fileURLToPath`; deriving it again from
  // `import.meta.url.pathname` percent-encodes a path with a space.
  const pack = JSON.parse(fs.readFileSync(path.join(packRoot(), 'package.json'), 'utf8'));
  fs.writeFileSync(marker, `${JSON.stringify({
    schema: 1,
    created_at: new Date().toISOString(),
    pack: { name: pack.name, version: pack.version },
  }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  return marker;
}
