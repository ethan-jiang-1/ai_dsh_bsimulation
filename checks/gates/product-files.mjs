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
 * The shipped JavaScript surface the coverage floor measures: the host half and
 * the CLI. The client half is separate (`clientModules`) because it is browser
 * code: the modules are type-checked and recorded in the lcov, but they enter the
 * per-file coverage gate only when `product-file-floor` lands.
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

/**
 * The client module graph: real ES modules, minus the generated bundle. These are
 * shipped source, so `static-shapes` checks them; the coverage gate follows in
 * the `product-file-floor` change once their branch coverage can meet a floor.
 */
export function clientModules(root) {
  const dir = path.join(root, 'packages/bizsim-pack/src/client');
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js') && entry.name !== 'client.js') {
        out.push(path.relative(root, full).split(path.sep).join('/'));
      }
    }
  };
  walk(dir);
  return out.sort();
}

/** Everything `tsc --checkJs` must see: the measured product plus the client modules. */
export function checkedFiles(root) {
  return [...productFiles(root), ...clientModules(root)].sort();
}
