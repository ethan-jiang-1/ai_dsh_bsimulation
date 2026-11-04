import fs from 'node:fs';
import path from 'node:path';

const SOURCE_DIRS = [
  path.join('packages', 'bizsim-pack', 'src'),
  path.join('packages', 'bizsim-pack', 'scripts'),
];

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
 * DOM parts. A missing source dir is not an error: a checkout may carry only
 * one half, and a gate over an empty list is vacuously green.
 */
export function productFiles(root) {
  const files = [];
  for (const rel of SOURCE_DIRS) {
    const dir = path.join(root, rel);
    if (fs.existsSync(dir)) walk(dir, root, files);
  }
  return files
    .filter((rel) => !rel.startsWith('packages/bizsim-pack/src/client/'))
    .sort();
}
