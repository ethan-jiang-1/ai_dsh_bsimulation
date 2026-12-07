import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { repoRoot } from './lib.mjs';

export const UNKNOWN_CASTS_BASELINE_PATH = 'checks/quality/no-unknown-casts.baseline.json';

const EXCLUDED_PREFIXES = [
  'vendor/',
  'runtime/',
  'node_modules/',
  '_dist/',
  'openspec/',
  '_backlog/',
  'packages/bizsim-pack/lib/',
];

function syntaxFingerprint(node, source) {
  const tokens = [];
  const visit = (child) => {
    if (ts.isJSDoc(child)) return;
    if (ts.isToken(child)) tokens.push(child.getText(source));
    else child.getChildren(source).forEach(visit);
  };
  visit(node);
  return createHash('sha256').update(JSON.stringify(tokens)).digest('hex');
}

function assertsUnknown(type) {
  if (ts.isParenthesizedTypeNode(type)) return assertsUnknown(type.type);
  return type.kind === ts.SyntaxKind.UnknownKeyword
    || (ts.isUnionTypeNode(type) && type.types.some(assertsUnknown));
}

/** Find all direct `as unknown` or `<unknown>` casts (including unions containing `unknown`) in one source file. */
export function findUnknownCasts(file, text) {
  const normalized = String(file).replaceAll('\\', '/');
  const source = ts.createSourceFile(normalized, text, ts.ScriptTarget.Latest, true);
  const casts = [];
  const visit = (node) => {
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      if (assertsUnknown(node.type)) {
        casts.push({
          file: normalized,
          line: source.getLineAndCharacterOfPosition(node.type.getStart(source)).line + 1,
          fingerprint: syntaxFingerprint(node, source),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return casts;
}

function isSource(file) {
  return /\.(?:[cm]?[jt]s|[jt]sx)$/.test(file)
    && !EXCLUDED_PREFIXES.some((prefix) => file.startsWith(prefix));
}

export function scanUnknownCasts(root) {
  let candidates;
  if (fs.existsSync(path.join(root, '.git'))) {
    candidates = [...new Set(
      execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
      })
        .split('\0')
        .filter(Boolean)
        .map((file) => file.replaceAll('\\', '/'))
        .filter(isSource),
    )].sort();
  } else {
    candidates = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(root, full).split(path.sep).join('/');
        if (EXCLUDED_PREFIXES.some((prefix) => `${rel}/`.startsWith(prefix)) || entry.name === '.git' || entry.name === 'node_modules') continue;
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && isSource(rel)) candidates.push(rel);
      }
    };
    walk(root);
    candidates.sort();
  }

  const present = candidates.filter((file) => {
    const stat = fs.lstatSync(path.join(root, file), { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) {
      throw new Error(`verify-no-unknown-casts: source symlink is unsupported: ${file}`);
    }
    return stat?.isFile() === true;
  });
  return present.flatMap((file) => findUnknownCasts(file, fs.readFileSync(path.join(root, file), 'utf8')));
}

export function countUnknownCasts(casts) {
  const baseline = {};
  for (const { file, fingerprint } of casts) {
    const counts = (baseline[file] ??= {});
    counts[fingerprint] = (counts[fingerprint] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(baseline)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([file, counts]) => [file, Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))]),
  );
}

function readBaseline(root) {
  const file = path.join(root, UNKNOWN_CASTS_BASELINE_PATH);
  if (!fs.existsSync(file)) return { error: `verify-no-unknown-casts: missing ${UNKNOWN_CASTS_BASELINE_PATH}` };
  let value;
  try {
    value = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return { error: `verify-no-unknown-casts: invalid JSON (${error.message})` };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'verify-no-unknown-casts: baseline must be a file-to-counts object' };
  }
  for (const [rel, counts] of Object.entries(value)) {
    if (!isSource(rel) || rel.startsWith('/') || rel.includes('\\') || rel.split('/').includes('..')
      || !counts || typeof counts !== 'object' || Array.isArray(counts) || Object.keys(counts).length === 0) {
      return { error: `verify-no-unknown-casts: invalid baseline entry: ${rel}` };
    }
    for (const [fp, count] of Object.entries(counts)) {
      if (!/^[a-f0-9]{64}$/.test(fp) || !Number.isSafeInteger(count) || count <= 0) {
        return { error: `verify-no-unknown-casts: invalid baseline count: ${rel}:${fp}` };
      }
    }
  }
  return { data: value };
}

export function noUnknownCastProblems(casts, baseline) {
  const remaining = structuredClone(baseline);
  const added = [];
  for (const cast of casts) {
    const counts = remaining[cast.file];
    const allowance = counts?.[cast.fingerprint] ?? 0;
    if (counts !== undefined && allowance > 0) counts[cast.fingerprint] = allowance - 1;
    else added.push(cast);
  }
  const errors = [];
  if (added.length > 0) {
    for (const cast of added) {
      errors.push(`verify-no-unknown-casts: new assertion to unknown at ${cast.file}:${cast.line} (${cast.fingerprint})`);
    }
  }
  const stale = Object.entries(remaining).flatMap(([file, counts]) =>
    Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([fp]) => `${file} (${fp})`),
  );
  if (stale.length > 0) {
    for (const item of stale) {
      errors.push(`verify-no-unknown-casts: stale baseline entry ${item}; run node checks/gates/verify-no-unknown-casts.mjs --prune`);
    }
  }
  return { errors, added, stale };
}

export function checkNoUnknownCasts(root = repoRoot(), { prune = false } = {}) {
  const loaded = readBaseline(root);
  if (loaded.error) return { ok: false, errors: [loaded.error] };
  let casts;
  try {
    casts = scanUnknownCasts(root);
  } catch (error) {
    return { ok: false, errors: [error.message] };
  }
  const { errors, added, stale } = noUnknownCastProblems(casts, loaded.data);
  if (prune && added.length === 0 && stale.length > 0) {
    const current = countUnknownCasts(casts);
    fs.writeFileSync(path.join(root, UNKNOWN_CASTS_BASELINE_PATH), `${JSON.stringify(current, null, 2)}\n`, 'utf8');
    return { ok: true, errors: [], pruned: stale.length, count: casts.length };
  }
  return { ok: errors.length === 0, errors, count: casts.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const prune = process.argv.includes('--prune');
  const res = checkNoUnknownCasts(repoRoot(), { prune });
  for (const err of res.errors) process.stderr.write(`${err}\n`);
  if (res.ok) process.stdout.write(`verify-no-unknown-casts: PASS (${res.count} existing)\n`);
  process.exitCode = res.ok ? 0 : 1;
}
