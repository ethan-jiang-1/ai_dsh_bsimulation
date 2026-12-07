import fs from 'node:fs';
import path from 'node:path';

/** The shipped roots, in POSIX form: they appear in gate errors and tests. */
export const SOURCE_ROOTS = ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts'];

function isCodeFile(name) {
  return /\.(mjs|js|ts|tsx)$/.test(name) && !name.endsWith('.d.ts');
}

function walk(dir, root, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, root, out);
    else if (isCodeFile(entry.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
  }
}

/**
 * The shipped JavaScript/TypeScript surface for the host/CLI coverage gate (`branchFloor`).
 * The browser client half (`clientModules`) is measured separately under
 * `clientBranchFloor` and `client.files` in `checks/quality/coverage-baseline.json`.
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
 * The client module graph: real ES/TS modules, minus the generated bundle. These are
 * shipped source, so `static-shapes` checks them and `posttest:coverage` enforces
 * their per-file ledger and branch floor (`clientBranchFloor`).
 */
export function clientModules(root) {
  const dir = path.join(root, 'packages/bizsim-pack/src/client');
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walkClient = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walkClient(full);
      else if (/\.(mjs|ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        out.push(path.relative(root, full).split(path.sep).join('/'));
      }
    }
  };
  walkClient(dir);
  return out.sort();
}

/** Everything `static-shapes` must inspect: the measured product plus the client modules. */
export function checkedFiles(root) {
  return [...productFiles(root), ...clientModules(root)].sort();
}
