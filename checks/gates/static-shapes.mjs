import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { checkedFiles, productFiles, SOURCE_ROOTS } from './product-files.mjs';

const require = createRequire(import.meta.url);

export { checkedFiles, productFiles };

/**
 * Run `tsc --allowJs --checkJs` with implicit-any off over the product files.
 *
 * This is a shape check, not a type migration: unannotated parameters stay
 * `any`, but a property that does not exist on a known object, or a call site
 * that passes an unknown option, is reported. Returns `{ ok, errors }`; a
 * missing compiler or a failed spawn is a gate error, never a thrown exception.
 */
export function checkStaticShapes(root, { files = checkedFiles(root), types = ['node'], tscPath = null } = {}) {
  // An empty input is a failure, not a pass. A missing root or a broken
  // discovery path would otherwise compile nothing and report green.
  if (files.length === 0) {
    const roots = SOURCE_ROOTS.join(', ');
    return { ok: false, errors: [`static-shapes: no product files under ${roots}; an empty input proves nothing`] };
  }

  let tsc = tscPath;
  if (!tsc) {
    try {
      tsc = require.resolve('typescript/bin/tsc');
    } catch (error) {
      return { ok: false, errors: [`static-shapes: cannot resolve typescript: ${error.message}`] };
    }
  }
  if (!fs.existsSync(tsc)) {
    return { ok: false, errors: [`static-shapes: cannot run tsc: ${tsc} does not exist`] };
  }

  const args = [
    tsc,
    '--ignoreConfig',
    '--noEmit',
    '--allowJs',
    '--checkJs',
    '--strict', 'false',
    '--noImplicitAny', 'false',
    '--noUnusedLocals',
    '--noUnusedParameters',
    '--skipLibCheck',
    '--module', 'nodenext',
    '--moduleResolution', 'nodenext',
    '--target', 'es2022',
  ];
  if (types.length > 0) args.push('--types', types.join(','));
  args.push(...files);

  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) {
    return { ok: false, errors: [`static-shapes: cannot run tsc: ${result.error.message}`] };
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const errors = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /error TS\d+/.test(line));
  if (result.status !== 0 && errors.length === 0) {
    errors.push(`static-shapes: tsc exited ${result.status}: ${output.trim() || '(no output)'}`);
  }
  return { ok: errors.length === 0, errors };
}
