import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { checkedFiles, productFiles, SOURCE_ROOTS } from './product-files.mjs';

const require = createRequire(import.meta.url);

export { checkedFiles, productFiles };

/** Core boundary modules checked under `--strictNullChecks --noImplicitAny false`. */
export const STRICT_FILES = [
  'packages/bizsim-pack/src/lib/paths.mjs',
  'packages/bizsim-pack/src/lib/read.mjs',
  'packages/bizsim-pack/src/lib/write.mjs',
  'packages/bizsim-pack/src/lib/brief-core.mjs',
  'packages/bizsim-pack/src/lib/run-settings.mjs',
  'packages/bizsim-pack/src/lib/case-archive.mjs',
  'packages/bizsim-pack/src/lib/case-export.mjs',
  'packages/bizsim-pack/src/lib/case-ops.mjs',
  'packages/bizsim-pack/src/cockpit/projection.mjs',
  'packages/bizsim-pack/src/cockpit/process.mjs',
  'packages/bizsim-pack/src/cockpit/cases.mjs',
  'packages/bizsim-pack/src/lib/digest.mjs',
  'packages/bizsim-pack/src/lib/manual.mjs',
  'packages/bizsim-pack/src/lib/ledger.mjs',
  'packages/bizsim-pack/src/lib/session-log.mjs',
  'packages/bizsim-pack/src/lib/calc.mjs',
  'packages/bizsim-pack/src/lib/research.mjs',
  'packages/bizsim-pack/src/hitl/egress.mjs',
  'packages/bizsim-pack/src/client/surfaces/settings.mjs',
  'packages/bizsim-pack/src/client/surfaces/process.mjs',
  'packages/bizsim-pack/src/client/surfaces/actions.mjs',
];

function resolveTsc(tscPath) {
  let tsc = tscPath;
  if (!tsc) {
    try {
      tsc = require.resolve('typescript/bin/tsc');
    } catch (error) {
      return { ok: false, errors: [`static-shapes: cannot resolve typescript: ${error.message}`], tsc: null };
    }
  }
  if (!fs.existsSync(tsc)) {
    return { ok: false, errors: [`static-shapes: cannot run tsc: ${tsc} does not exist`], tsc: null };
  }
  return { ok: true, errors: [], tsc };
}

function runTsc(root, tsc, files, { types = ['node'], strictNullChecks = false } = {}) {
  const args = [
    tsc,
    '--ignoreConfig',
    '--noEmit',
    '--allowJs',
    '--checkJs',
    '--strict', 'false',
    ...(strictNullChecks ? ['--strictNullChecks', 'true'] : []),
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
    return [`static-shapes: cannot run tsc: ${result.error.message}`];
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const errors = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /error TS\d+/.test(line));
  if (result.status !== 0 && errors.length === 0) {
    errors.push(`static-shapes: tsc exited ${result.status}: ${output.trim() || '(no output)'}`);
  }
  return errors;
}

/**
 * Run `tsc --allowJs --checkJs` with implicit-any off over the product files,
 * followed by a mandatory `--strictNullChecks` pass over `STRICT_FILES`.
 *
 * Returns `{ ok, errors }`; a missing compiler, missing strict file, or failed
 * spawn is a gate error, never a thrown exception.
 */
export function checkStaticShapes(
  root,
  { files, strictFiles, types = ['node'], tscPath = null } = {},
) {
  const checked = files ?? checkedFiles(root);
  // An empty input is a failure, not a pass. A missing root or a broken
  // discovery path would otherwise compile nothing and report green.
  if (checked.length === 0) {
    const roots = SOURCE_ROOTS.join(', ');
    return { ok: false, errors: [`static-shapes: no product files under ${roots}; an empty input proves nothing`] };
  }

  const resolved = resolveTsc(tscPath);
  if (!resolved.ok) return { ok: false, errors: resolved.errors };

  const errors = runTsc(root, resolved.tsc, checked, { types, strictNullChecks: false });

  const strictTargets = strictFiles ?? (files === undefined ? STRICT_FILES : []);
  if (strictTargets.length > 0) {
    const missing = strictTargets.filter((rel) => !fs.existsSync(path.resolve(root, rel)));
    if (missing.length > 0) {
      for (const rel of missing) errors.push(`static-shapes: missing strict file ${rel}`);
    } else {
      for (const err of runTsc(root, resolved.tsc, strictTargets, { types, strictNullChecks: true })) {
        errors.push(`[strictNullChecks] ${err}`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
