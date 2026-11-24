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
import { assertNever, isRecord } from './value.mjs';

/** @typedef {{ ok: true, status: 'ok', value: string, error?: never, code?: never }} ReadTextOk */
/** @typedef {{ ok: true, status: 'ok', value: Record<string, any>, error?: never, code?: never }} ReadJsonOk */
/** @typedef {{ ok: false, status: 'absent' | 'escaped' | 'unreadable', error: any, code?: string, value?: never }} ReadTextFailure */
/** @typedef {{ ok: false, status: 'absent' | 'escaped' | 'corrupt' | 'unreadable', error: any, code?: string, value?: never }} ReadFailure */
/** @typedef {ReadTextOk | ReadTextFailure} ReadTextResult */
/** @typedef {ReadJsonOk | ReadFailure} ReadJsonResult */

function isMissingFsError(error) {
  return error?.code === 'ENOENT' || error?.code === 'ENOTDIR';
}

/**
 * Parse a JSON string and accept only non-null plain objects.
 * Returns a discriminated `ReadResult`: `{ ok: true, status: 'ok', value }` or
 * `{ ok: false, status: 'corrupt', error }`.
 * @param {string} raw
 * @param {string} [label]
 * @returns {ReadJsonOk | { ok: false, status: 'corrupt', error: any }}
 */
export function parseJsonObject(raw, label = 'JSON') {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { ok: false, status: 'corrupt', error: new Error(`${label} is empty`) };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return { ok: false, status: 'corrupt', error };
  }
  if (!isRecord(parsed)) {
    return { ok: false, status: 'corrupt', error: new Error(`${label} must be a JSON object`) };
  }
  return { ok: true, status: 'ok', value: parsed };
}

/**
 * Read one contained case file as a discriminated `ReadResult`:
 * `ok | absent | escaped | unreadable`.
 * @param {string} runDir
 * @param {string} target
 * @returns {ReadTextResult}
 */
export function readTextResult(runDir, target) {
  let resolved;
  try {
    resolved = assertContainedPath(path.resolve(runDir), target).target;
  } catch (error) {
    if (error?.name === 'GrammarError') {
      return { ok: false, status: 'escaped', error };
    }
    return { ok: false, status: 'unreadable', error };
  }
  try {
    return { ok: true, status: 'ok', value: fs.readFileSync(resolved, 'utf8') };
  } catch (error) {
    if (isMissingFsError(error)) {
      return { ok: false, status: 'absent', error, code: error.code };
    }
    return { ok: false, status: 'unreadable', error, code: error?.code };
  }
}

/**
 * Read and parse a contained case JSON object as a discriminated `ReadResult`:
 * `ok | absent | escaped | corrupt | unreadable`.
 * @param {string} runDir
 * @param {string} target
 * @returns {ReadJsonResult}
 */
export function readJsonObject(runDir, target) {
  const text = readTextResult(runDir, target);
  if (!text.ok) return /** @type {ReadTextFailure} */ (text);
  return parseJsonObject(text.value, String(target));
}

/**
 * Exhaustive message formatter for failed ReadResult outcomes.
 * @param {ReadFailure} result
 * @returns {string}
 */
export function describeReadFailure(result) {
  switch (result.status) {
    case 'absent':
    case 'escaped':
    case 'corrupt':
    case 'unreadable':
      return result.error?.message ?? String(result.error ?? result.status);
    default:
      return assertNever(result.status, 'ReadResult.status');
  }
}

/**
 * A portable sentence for a failed artifact read: names the artifact and the
 * class of failure, never a kernel errno or an absolute path.
 * @param {string} rel
 * @param {{ status: string }} result
 */
export function describeArtifactProblem(rel, result) {
  if (result.status === 'absent') return `${rel} is missing`;
  if (result.status === 'escaped') return `${rel} escapes the case`;
  if (result.status === 'corrupt') return `${rel} must be a JSON object`;
  return `${rel} is not a regular file`;
}

/**
 * An artifact read that the caller can report as data: a grammar violation or an
 * fs failure (EISDIR, EACCES, ENOTDIR). A programming error is not one.
 * @param {any} error
 */
export function isArtifactReadError(error) {
  // An fs failure carries both a code and the syscall it failed in; a Node
  // TypeError also carries a code, and must stay a programming error.
  return error?.name === 'GrammarError'
    || (typeof error?.code === 'string' && typeof error?.syscall === 'string');
}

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
    /**
     * The entry kind of a contained path: `file`, `dir`, `other`, or `missing`.
     * A gate that requires a *regular file* asks this, not `exists`: a directory
     * exists but is not the artifact.
     */
    kind(target) {
      const resolved = contained(target);
      let stat = null;
      try {
        stat = fs.statSync(resolved);
      } catch (error) {
        if (isMissingFsError(error)) return 'missing';
        if (error?.syscall) return 'unreadable';
        throw error;
      }
      if (stat.isFile()) return 'file';
      if (stat.isDirectory()) return 'dir';
      return 'other';
    },
    stat(target) {
      const resolved = contained(target);
      try {
        return fs.statSync(resolved);
      } catch (error) {
        if (isMissingFsError(error)) return null;
        throw error;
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
  } catch (error) {
    if (error?.name === 'GrammarError' || isMissingFsError(error)) return false;
    throw error;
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
  } catch (error) {
    if (isMissingFsError(error)) stat = null;
    else throw error;
  }
  return {
    path: target,
    exists: stat !== null,
    isFile: Boolean(stat?.isFile()),
  };
}
