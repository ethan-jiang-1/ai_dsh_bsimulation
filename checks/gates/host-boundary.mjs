import fs from 'node:fs';
import path from 'node:path';
import { walk } from './lib.mjs';

export function checkHostBoundary(root) {
  const errors = [];
  const pack = path.join(root, 'packages/bizsim-pack');
  const codeFiles = walk(pack).filter((file) => /\.(mjs|js|ts|tsx)$/.test(file));
  // A pack with no source is not a clean pack: the scan observed nothing, so it
  // cannot claim the boundary held (`static-shapes`' empty-input rule, CHARTER §3).
  if (codeFiles.length === 0) {
    errors.push('packages/bizsim-pack: no code files found (an empty scan proves nothing)');
  }
  for (const file of codeFiles) {
    const text = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*vendor\/dsh/.test(text) || /import\s*\(['"][^'"]*vendor\/dsh/.test(text)) {
      errors.push(`${path.relative(root, file)} imports vendor/dsh internals (remove the vendor/dsh import; record host gaps in _backlog/issues/ and consume public DSH slots instead)`);
    }
    // `src/` must not reach back into the CLI tree. This is a substring check,
    // not a module graph: it catches an import specifier, and would miss `src/`
    // *spawning* the CLI through child_process (no such use today). It also does
    // not see the inverse failure — `src/` re-deriving a judgement that `lib/`
    // already owns — which is why containment has one implementation
    // (`lib/paths.mjs:insidePath`) and `host/workspace.mjs` imports it.
    if (path.relative(pack, file).startsWith('src/') && /from\s+['"][^'"]*scripts\/bsim/.test(text)) {
      errors.push(`${path.relative(root, file)} imports the CLI tree from the host half (extract shared helpers into packages/bizsim-pack/src/lib/ instead)`);
    }
  }
  return { ok: errors.length === 0, errors };
}
