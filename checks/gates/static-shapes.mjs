import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { checkedFiles, productFiles, SOURCE_ROOTS } from './product-files.mjs';
import { repoRoot } from './lib.mjs';

const require = createRequire(import.meta.url);

export { checkedFiles, productFiles };

/** Every shipped host, CLI, and client module is checked under `--strictNullChecks --noImplicitAny false`. */
export const STRICT_FILES = checkedFiles(repoRoot());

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

const FORBIDDEN_SUPPRESSION = /\/\/\s*@ts-(?:ignore|expect-error|nocheck)\b|\/\*\s*eslint-disable\b|\/\/\s*eslint-disable(?:-next-line|-line)?\b/;

/** Reject broad type/lint suppression directives across checked product files. */
function findSuppressionErrors(root, files) {
  const errors = [];
  for (const rel of files) {
    const abs = path.resolve(root, rel);
    if (!fs.existsSync(abs)) continue;
    const lines = fs.readFileSync(abs, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      if (FORBIDDEN_SUPPRESSION.test(lines[i])) {
        errors.push(`static-shapes: forbidden type/lint suppression at ${rel}:${i + 1}`);
      }
    }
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

  const errors = [
    ...findSuppressionErrors(root, checked),
    ...runTsc(root, resolved.tsc, checked, { types, strictNullChecks: false }),
  ];

  const strictTargets = strictFiles ?? (files === undefined ? checked : []);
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
