import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root, independent of the process cwd. */
export const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const BP = path.join(ROOT, 'tests/fixtures/bp/sample.md');

export function at(...parts) {
  return path.join(ROOT, ...parts);
}
