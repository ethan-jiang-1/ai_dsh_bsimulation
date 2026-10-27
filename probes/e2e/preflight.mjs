import fs from 'node:fs';
import path from 'node:path';

/**
 * Fail before the probe types when a named workspace cannot be the page's
 * workspace. The page remembers its last workspace and the probe does not drive
 * the DSH workspace picker, so a stale chip would send the turn into another
 * case and leave an orphan session in that case's log.
 */
export function workspaceArgError(workspaceArg) {
  if (!workspaceArg) return null;
  const target = path.resolve(workspaceArg);
  if (!fs.existsSync(target)) return `--workspace does not exist: ${target}`;
  if (!fs.statSync(target).isDirectory()) return `--workspace is not a directory: ${target}`;
  return null;
}

/**
 * @returns null when the chip matches or cannot be read; otherwise the refusal
 * text. A full path on the chip is compared by basename, matching the page.
 */
export function workspaceChipError(workspaceArg, chipText) {
  if (!workspaceArg || !chipText) return null;
  const expected = path.basename(path.resolve(workspaceArg));
  const actual = String(chipText).trim();
  if (!actual || path.basename(actual) === expected) return null;
  return `workspace not selected: page shows ${JSON.stringify(actual)}, expected ${expected}; select it in the page or omit --workspace`;
}
