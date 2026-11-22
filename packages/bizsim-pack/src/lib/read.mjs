/**
 * The one case-document read owner.
 *
 * A gate, projection, process, or helper reads case files through `caseFiles`,
 * which binds the read to the case root and asserts every target stays inside
 * it: a `..` escape fails G17, a symlink resolving outside fails G18, and a
 * symlink whose target stays inside is read normally. The raw `exists`/`read`
 * pair is deliberately not exported: a reader cannot opt out of the boundary.
 */
import fs from 'node:fs';
import path from 'node:path';
import { assertContainedPath } from './paths.mjs';

/**
 * A reader bound to one case root. Every method takes the case-relative or
 * absolute path the caller already builds; the containment walk decides.
 * @param {string} runDir
 */
export function caseFiles(runDir) {
  const root = path.resolve(runDir);
  const contained = (target) => assertContainedPath(root, target).target;
  return {
    root,
    /** The contained absolute path (for a parser that needs a path, not text). */
    path(target) {
      return contained(target);
    },
    exists(target) {
      return fs.existsSync(contained(target));
    },
    read(target) {
      return fs.readFileSync(contained(target), 'utf8');
    },
    stat(target) {
      try {
        return fs.statSync(contained(target));
      } catch {
        return null;
      }
    },
    /** File names under a contained directory. */
    list(target) {
      return fs.readdirSync(contained(target));
    },
    /** `Dirent` entries under a contained directory. */
    dirents(target) {
      return fs.readdirSync(contained(target), { withFileTypes: true });
    },
  };
}

/**
 * A renderable run bundle: `state.json` and `RUN_RECORD.md` both exist inside the
 * case. A state-only directory is a tampered/hand-made bundle, not something the
 * host may bind or the cockpit may render; containment failures answer false.
 * The spec's protected-root refusal keeps its own `state.json` probe.
 * @param {string} runDir
 */
export function isRenderableRun(runDir) {
  if (typeof runDir !== 'string' || !path.isAbsolute(runDir)) return false;
  try {
    const files = caseFiles(runDir);
    return files.exists('state.json') && files.exists('RUN_RECORD.md');
  } catch {
    return false;
  }
}

/**
 * The one FINAL predicate: `deliverables/FINAL.md` counts only when it is a
 * regular file inside the case with no symlinked segment. A symlinked parent or
 * leaf fails G18; a directory is present but not a file; a missing file is
 * absent. Gate, route, projection, process, and publish all consume this.
 * @param {string} runDir
 */
export function finalFile(runDir) {
  const root = path.resolve(runDir);
  const { target } = assertContainedPath(root, 'deliverables/FINAL.md', { rejectSymlinks: true });
  let stat = null;
  try {
    stat = fs.lstatSync(target);
  } catch {
    stat = null;
  }
  return {
    path: target,
    exists: stat !== null,
    isFile: Boolean(stat?.isFile()),
  };
}
