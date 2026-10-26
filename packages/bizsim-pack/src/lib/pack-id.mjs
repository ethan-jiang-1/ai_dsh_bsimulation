import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { packRoot } from './paths.mjs';

/** Paths whose bytes identify the agent/CLI surface, not the case or docs. */
const SURFACE = ['package.json', 'cordis.patch.yml', 'presets', 'workspace', 'src', 'scripts'];

function collect(root, rel, out) {
  const abs = path.join(root, rel);
  let stat;
  try {
    stat = fs.lstatSync(abs);
  } catch {
    return;
  }
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    if (path.basename(abs) === 'node_modules') return;
    for (const name of fs.readdirSync(abs).sort()) {
      if (name === '.DS_Store' || name.endsWith('.tgz')) continue;
      collect(root, path.posix.join(rel, name), out);
    }
    return;
  }
  if (stat.isFile()) out.push(rel);
}

/**
 * The pack's identity as its consumers should see it: name, version, and a
 * digest of the agent/CLI surface. The digest excludes README, node_modules,
 * tarballs, and build output, so a case is not invalidated by a doc edit.
 *
 * `package.json` is hashed as canonical JSON, not raw bytes: pnpm rewrites its
 * key order and trailing newline on install, and the identity must describe the
 * semantic surface rather than the packager's formatting.
 */
export function packIdentity(root = packRoot()) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const files = [];
  for (const rel of SURFACE) collect(root, rel, files);
  files.sort();
  const hash = crypto.createHash('sha256');
  for (const rel of files) {
    hash.update(rel, 'utf8');
    hash.update('\0');
    if (rel === 'package.json') hash.update(canonicalJson(manifest));
    else hash.update(fs.readFileSync(path.join(root, rel)));
    hash.update('\0');
  }
  return { name: manifest.name, version: manifest.version, digest: hash.digest('hex') };
}

/** Stable JSON: recursively sort object keys; arrays keep their order. */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function samePack(recorded, current) {
  return Boolean(recorded)
    && recorded.name === current.name
    && recorded.version === current.version
    && recorded.digest === current.digest;
}

/**
 * Compare a run's recorded pack with the current one. `unpinned` is a real
 * state (a v9 run), not a pass; `mismatch` carries both identities so a caller
 * can print the actionable difference.
 */
export function compareAgentPack(recorded, current = packIdentity()) {
  if (!recorded) return { status: 'unpinned', current };
  if (samePack(recorded, current)) return { status: 'match', recorded, current };
  return { status: 'mismatch', recorded, current };
}

/** One actionable line for a mismatch or an unpinned run, or null on a match. */
export function describeAgentPack(result) {
  if (result.status === 'match') return null;
  if (result.status === 'unpinned') {
    return `agent pack is unpinned (legacy run); current ${result.current.name}@${result.current.version}`;
  }
  const a = result.recorded;
  const b = result.current;
  return `agent pack mismatch: case ${a.name}@${a.version} (${a.digest.slice(0, 12)}), current ${b.name}@${b.version} (${b.digest.slice(0, 12)}); install the case's pack or start a new run`;
}
