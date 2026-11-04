import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const SOURCE_DIRS = [
  path.join('packages', 'bizsim-pack', 'src'),
  path.join('packages', 'bizsim-pack', 'scripts'),
];

function walk(dir, root, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, root, out);
    else if (/\.(mjs|js)$/.test(entry.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
  }
}

/**
 * The shipped JavaScript surface, minus the generated client and its readable
 * DOM parts. A missing source dir is not an error: a checkout may carry only
 * one half, and the gate over an empty list is vacuously green.
 */
export function productFiles(root) {
  const files = [];
  for (const rel of SOURCE_DIRS) {
    const dir = path.join(root, rel);
    if (fs.existsSync(dir)) walk(dir, root, files);
  }
  return files
    .filter((rel) => !rel.startsWith('packages/bizsim-pack/src/client/'))
    .sort();
}

/**
 * Run `tsc --allowJs --checkJs` with implicit-any off over the product files.
 *
 * This is a shape check, not a type migration: unannotated parameters stay
 * `any`, but a property that does not exist on a known object, or a call site
 * that passes an unknown option, is reported. Returns `{ ok, errors }`; a
 * missing compiler or a failed spawn is a gate error, never a thrown exception.
 */
export function checkStaticShapes(root, { files = productFiles(root), types = ['node'], tscPath = null } = {}) {
  if (files.length === 0) return { ok: true, errors: [] };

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
