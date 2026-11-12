import fs from 'node:fs';
import path from 'node:path';

/** The shipped roots, in POSIX form: they appear in gate errors and tests. */
export const SOURCE_ROOTS = ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts'];

function walk(dir, root, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, root, out);
    else if (/\.(mjs|js)$/.test(entry.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
  }
}

/**
 * The shipped JavaScript surface, minus the generated client and its readable
 * DOM parts. A missing source dir is not an error for the walker — a checkout may
 * carry only one half — but an empty result is: the caller fails it rather than
 * reporting a green gate over nothing.
 */
export function productFiles(root) {
  const files = [];
  for (const rel of SOURCE_ROOTS) {
    const dir = path.join(root, rel);
    if (fs.existsSync(dir)) walk(dir, root, files);
  }
  return files
    .filter((rel) => !rel.startsWith('packages/bizsim-pack/src/client/'))
    .sort();
}
