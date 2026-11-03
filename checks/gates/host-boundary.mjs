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
    // `src/` must not reach back into the CLI tree. This is a substring check,
    // not a module graph: it catches an import specifier, and would miss `src/`
    // *spawning* the CLI through child_process (no such use today). It also does
    // not see the inverse failure — `src/` re-deriving a judgement that `lib/`
    // already owns — which is why containment has one implementation
    // (`lib/paths.mjs:insidePath`) and `host/workspace.mjs` imports it.
    if (path.relative(pack, file).startsWith('src/') && /from\s+['"][^'"]*scripts\/bsim/.test(text)) {
      errors.push(`${path.relative(root, file)} imports the CLI tree from the host half`);
    }
  }
  return { ok: errors.length === 0, errors };
}
