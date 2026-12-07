import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { checkedFiles, productFiles, SOURCE_ROOTS } from './product-files.mjs';
import { repoRoot } from './lib.mjs';

const require = createRequire(import.meta.url);

export { checkedFiles, productFiles };

/** Every shipped host, CLI, and client module is checked under `--strictNullChecks`. */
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

function collectTscErrors(result, prefix = '') {
  if (result.error) {
    return [`static-shapes: cannot run tsc: ${result.error.message}`];
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const errors = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /error TS\d+/.test(line))
    .map((line) => (prefix ? `${prefix} ${line}` : line));
  if (result.status !== 0 && errors.length === 0) {
    errors.push(`static-shapes: tsc exited ${result.status}: ${output.trim() || '(no output)'}`);
  }
  return errors;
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
    '--allowImportingTsExtensions',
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
  return collectTscErrors(result);
}

function runTscProject(root, tsc, projectArgs, prefix) {
  const result = spawnSync(process.execPath, [tsc, ...projectArgs], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return collectTscErrors(result, prefix);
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

function isJsScript(rel) {
  return /\.(?:mjs|js)$/.test(String(rel));
}

function sameFileSet(a, b) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

/**
 * Run single-pass `tsc --allowJs --checkJs --strictNullChecks` over legacy `.mjs`/`.js`
 * files plus `tsc -b packages/bizsim-pack` and `tsc --noEmit -p tsconfig.scripts.json`
 * when configured (eliminating duplicate double-pass tsc runs over identical JS targets).
 *
 * Returns `{ ok, errors }`; a missing compiler, missing strict file, or failed
 * spawn is a gate error, never a thrown exception.
 *
 * @param {string} root
 * @param {{ files?: string[], strictFiles?: string[], types?: string[], tscPath?: string | null }} [options]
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

  const errors = [...findSuppressionErrors(root, checked)];
  const explicitMode = files !== undefined || strictFiles !== undefined;

  if (!explicitMode) {
    const jsChecked = checked.filter(isJsScript);
    if (jsChecked.length > 0) {
      for (const err of runTsc(root, resolved.tsc, jsChecked, { types, strictNullChecks: true })) {
        errors.push(`[strictNullChecks] ${err}`);
      }
    }
    if (fs.existsSync(path.join(root, 'packages/bizsim-pack/tsconfig.json'))) {
      errors.push(...runTscProject(root, resolved.tsc, ['-b', 'packages/bizsim-pack'], '[tsc -b]'));
    }
    if (fs.existsSync(path.join(root, 'tsconfig.scripts.json'))) {
      errors.push(...runTscProject(root, resolved.tsc, ['--noEmit', '-p', 'tsconfig.scripts.json'], '[tsconfig.scripts]'));
    }
    return { ok: errors.length === 0, errors };
  }

  const strictTargets = strictFiles ?? checked;
  const jsStrict = strictTargets.filter(isJsScript);
  const jsChecked = checked.filter(isJsScript);

  const missing = strictTargets.filter((rel) => !fs.existsSync(path.resolve(root, rel)));
  if (missing.length > 0) {
    for (const rel of missing) errors.push(`static-shapes: missing strict file ${rel}`);
    if (jsChecked.length > 0) {
      errors.push(...runTsc(root, resolved.tsc, jsChecked, { types, strictNullChecks: false }));
    }
    return { ok: false, errors };
  }

  if (jsStrict.length > 0 && sameFileSet(jsChecked, jsStrict)) {
    for (const err of runTsc(root, resolved.tsc, jsStrict, { types, strictNullChecks: true })) {
      errors.push(`[strictNullChecks] ${err}`);
    }
  } else {
    const strictSet = new Set(jsStrict);
    const nonStrict = jsChecked.filter((rel) => !strictSet.has(rel));
    if (nonStrict.length > 0) {
      errors.push(...runTsc(root, resolved.tsc, nonStrict, { types, strictNullChecks: false }));
    }
    if (jsStrict.length > 0) {
      for (const err of runTsc(root, resolved.tsc, jsStrict, { types, strictNullChecks: true })) {
        errors.push(`[strictNullChecks] ${err}`);
      }
    }
  }

  const tsTargets = [...new Set([...checked, ...strictTargets])].filter((rel) => !isJsScript(rel));
  if (tsTargets.length > 0) {
    for (const err of runTsc(root, resolved.tsc, tsTargets, { types, strictNullChecks: true })) {
      errors.push(`[strict] ${err}`);
    }
  }

  return { ok: errors.length === 0, errors };
}
