import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

/** Repository root, independent of the process cwd. */
export const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const BP = path.join(ROOT, 'tests/fixtures/bp/sample.md');

export function at(...parts) {
  return path.join(ROOT, ...parts);
}

/**
 * A throwaway directory under the OS temp root. One helper, so a suite cannot
 * drift into its own prefix convention or forget to create the directory.
 */
export function tempRoot(prefix = 'bsim-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** A temp root registered for cleanup after the suite. */
export function tempDir(prefix = 'bsim-test-') {
  const dir = tempRoot(prefix);
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/**
 * Write a fixture file under `root`, creating parents, and return its absolute
 * path. The default empty body keeps a "touch this file" call short.
 */
export function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

/** Write an absolute file, creating parents; return the path. */
export function writeFile(file, text = '') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}

export function write(root, rel, text = '') {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}
