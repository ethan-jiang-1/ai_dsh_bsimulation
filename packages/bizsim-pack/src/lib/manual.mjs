import fs from 'node:fs';
import path from 'node:path';
import { packRoot } from './paths.mjs';

/** The four run-facing docs `bsim init` copies into a bundle. */
export const MANUAL_FILES = ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md'];

/**
 * Compare a run's copied manual with the current pack. A run is a snapshot:
 * the copy is allowed to age, but an agent must not trust it silently.
 */
export function manualDrift(runDir) {
  const stale = [];
  const missing = [];
  for (const name of MANUAL_FILES) {
    const runFile = path.join(runDir, name);
    if (!fs.existsSync(runFile)) {
      missing.push(name);
      continue;
    }
    const packFile = path.join(packRoot(), 'workspace', name);
    if (!fs.existsSync(packFile)) continue;
    if (fs.readFileSync(runFile, 'utf8') !== fs.readFileSync(packFile, 'utf8')) stale.push(name);
  }
  return { stale, missing };
}

/** One actionable line, or null when the run manual is current. */
export function describeManualDrift(runDir) {
  const { stale, missing } = manualDrift(runDir);
  if (stale.length === 0 && missing.length === 0) return null;
  const parts = [];
  if (stale.length > 0) parts.push(`stale ${stale.join(', ')}`);
  if (missing.length > 0) parts.push(`missing ${missing.join(', ')}`);
  return `run manual does not match the pack (${parts.join('; ')}); compare packages/bizsim-pack/workspace before trusting this run`;
}
