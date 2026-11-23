import fs from 'node:fs';
import path from 'node:path';
import { packRoot } from './paths.mjs';
import { GrammarError } from './document.mjs';
import { caseFiles } from './read.mjs';

/** The four root run-facing docs `bsim init` copies into a bundle. */
const MANUAL_FILES = ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md'];

/** The reference files copied into a new run; old runs never had them. */
/**
 * Every reference file the pack ships, derived from its own scaffold so a new
 * file is compared the day it ships rather than the day someone updates a list.
 * A missing scaffold directory means the pack has no reference set (an older
 * pack), not a silent pass; another read failure is raised.
 */
export function referenceFiles(root = packRoot()) {
  const dir = path.join(root, 'scaffold/templates/run/reference');
  let names;
  try {
    // bizsim-lint-allow no-raw-case-fs: enumerates shipped reference templates under packRoot()
    names = fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  return names.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
}

/**
 * Compare a run's copied manual with the current pack. A run is a snapshot:
 * the copy is allowed to age, but an agent must not trust it silently. A run
 * without `reference/PHASES.md` predates the reference move; it is not warned
 * about files it never had.
 */
export function manualDrift(runDir) {
  const stale = [];
  const missing = [];
  const unreadable = [];
  const files = caseFiles(runDir);
  /**
   * A manual that resolves outside the case is a containment failure, not an
   * absent copy; the warning names it instead of telling the human to copy a
   * file that exists.
   */
  const runText = (target) => {
    try {
      return files.exists(target) ? files.read(target) : null;
    } catch (error) {
      if (error instanceof GrammarError) return { unreadable: target };
      return null;
    }
  };
  for (const name of MANUAL_FILES) {
    const text = runText(path.join(runDir, name));
    if (text === null) {
      missing.push(name);
      continue;
    }
    if (typeof text === 'object' && text.unreadable) {
      unreadable.push(name);
      continue;
    }
    const packFile = path.join(packRoot(), 'scaffold', name);
    // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
    if (!fs.existsSync(packFile)) continue;
    // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
    if (text !== fs.readFileSync(packFile, 'utf8')) stale.push(name);
  }
  if (runText(path.join(runDir, 'reference/PHASES.md')) !== null) {
    for (const name of referenceFiles()) {
      const rel = `reference/${name}`;
      const text = runText(path.join(runDir, rel));
      if (text === null) {
        missing.push(rel);
        continue;
      }
      if (typeof text === 'object' && text.unreadable) {
        unreadable.push(rel);
        continue;
      }
      const packFile = path.join(packRoot(), 'scaffold/templates/run', rel);
      // bizsim-lint-allow no-raw-case-fs: reads shipped reference template under packRoot()
      if (!fs.existsSync(packFile)) continue;
      // bizsim-lint-allow no-raw-case-fs: reads shipped reference template under packRoot()
      if (text !== fs.readFileSync(packFile, 'utf8')) stale.push(rel);
    }
  }
  return { stale, missing, unreadable };
}

/** One actionable line, or null when the run manual is current. */
export function describeManualDrift(runDir) {
  const { stale, missing, unreadable } = manualDrift(runDir);
  if (stale.length === 0 && missing.length === 0 && unreadable.length === 0) return null;
  const parts = [];
  if (stale.length > 0) parts.push(`stale ${stale.join(', ')}`);
  if (missing.length > 0) parts.push(`missing ${missing.join(', ')}`);
  if (unreadable.length > 0) parts.push(`unreadable ${unreadable.join(', ')}`);
  return `run manual does not match the pack (${parts.join('; ')}); compare packages/bizsim-pack/scaffold before trusting this run`;
}
