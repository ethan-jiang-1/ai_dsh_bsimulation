import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function packRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

export function templateDir() {
  return path.join(packRoot(), 'workspace/templates/run');
}

/** Canonicalize the deepest existing ancestor, then restore missing segments. */
export function canonicalPath(value) {
  let absolute = path.resolve(value);
  const missing = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(absolute);
      return missing.length > 0 ? path.join(real, ...missing) : real;
    } catch {
      const parent = path.dirname(absolute);
      if (parent === absolute) return path.resolve(value);
      missing.unshift(path.basename(absolute));
      absolute = parent;
    }
  }
}

/** True when `child` is `parent` or below it after symlink canonicalization. */
export function insidePath(parent, child) {
  const rel = path.relative(canonicalPath(parent), canonicalPath(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
