import fs from 'node:fs';
import path from 'node:path';
import { walk } from './lib.mjs';

export function checkHostBoundary(root) {
  const errors = [];
  const pack = path.join(root, 'packages/bizsim-pack');
  for (const file of walk(pack)) {
    if (!/\.(mjs|js|ts|tsx)$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*vendor\/dsh/.test(text) || /import\s*\(['"][^'"]*vendor\/dsh/.test(text)) {
      errors.push(`${path.relative(root, file)} imports vendor/dsh internals`);
    }
  }
  return { ok: errors.length === 0, errors };
}
