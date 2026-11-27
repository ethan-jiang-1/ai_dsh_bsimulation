import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { packRoot } from './paths.mjs';
import { parseJsonObject } from './read.mjs';
import { stableStringify } from './value.mjs';

/** Paths whose bytes identify the complete installed surface. */
const SURFACE = ['package.json', 'cordis.patch.yml', 'client', 'presets', 'scaffold', 'src', 'scripts'];
/** Behavior surfaces a case depends on; docs/templates are snapshotted. */
const BEHAVIOR_SURFACE = ['package.json', 'cordis.patch.yml', 'client', 'presets', 'src', 'scripts'];
/** Read-only assets copied into a case; their drift is warned, not gated. */
const ASSETS_SURFACE = ['scaffold'];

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
/**
 * The files the artifact ships, from `package.json#files` in order (`!` entries
 * remove, later entries re-include), plus the manifest itself. The identity
 * describes the installed surface, so a file the pack does not carry must not
 * move a digest (BUG-118).
 */
/** A manifest glob as a RegExp over posix relative paths (`**` crosses directories). */
function globToRegExp(glob) {
  let out = '^';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i];
    if (char === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          out += '(?:.*/)?';
          i += 2;
        } else {
          out += '.*';
          i += 1;
        }
      } else {
        out += '[^/]*';
      }
    } else if (char === '?') {
      out += '[^/]';
    } else {
      out += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`${out}$`);
}

/** Regular files under `root` as posix relative paths; no node_modules, symlinks, or build residue. */
function walkPack(root) {
  const files = [];
  const visit = (rel) => {
    let entries = [];
    try {
      entries = fs.readdirSync(rel === '' ? root : path.join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      if (entry.name === '.DS_Store' || entry.name.endsWith('.tgz')) continue;
      const child = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) visit(child);
      else if (entry.isFile()) files.push(child);
    }
  };
  visit('');
  return files;
}

/** Files `pnpm pack` ships regardless of `files`, when they exist (npm packlist). */
const ALWAYS_SHIPPED = ['package.json', 'README.md', 'LICENSE'];

/**
 * The files the artifact ships, from `package.json#files` in order (`!` entries remove,
 * later entries re-include), plus the manifest and the always-shipped README/LICENSE.
 * A walk, not a glob: `pnpm pack` ships dot-named entries and the identity must describe
 * the installed surface (BUG-118, BUG-125). Bare directory entries and `./` prefixes are
 * normalised so both `packIdentity` and `checks/terms.mjs` agree with the packager.
 */
export function shippedFiles(root, manifest) {
  const shipped = new Set(ALWAYS_SHIPPED.filter((rel) => fs.existsSync(path.join(root, rel))));
  const files = walkPack(root);
  for (const entry of Array.isArray(manifest.files) ? manifest.files : []) {
    const pattern = String(entry).replace(/^\.\//, '');
    const exclude = pattern.startsWith('!');
    const bare = exclude ? pattern.slice(1) : pattern;
    const matchers = [globToRegExp(bare)];
    try {
      if (fs.statSync(path.join(root, bare)).isDirectory()) matchers.push(globToRegExp(`${bare}/**`));
    } catch {
      // a file entry: the exact matcher is enough
    }
    for (const rel of files) {
      if (!matchers.some((matcher) => matcher.test(rel))) continue;
      if (exclude) shipped.delete(rel);
      else shipped.add(rel);
    }
  }
  return shipped;
}

function digestOf(root, manifest, surface, shipped = shippedFiles(root, manifest)) {
  const files = [];
  for (const rel of surface) collect(root, rel, files);
  const kept = files.filter((rel) => shipped.has(rel));
  kept.sort();
  const hash = crypto.createHash('sha256');
  for (const rel of kept) {
    hash.update(rel, 'utf8');
    hash.update('\0');
    if (rel === 'package.json') hash.update(stableStringify(manifest));
    else hash.update(fs.readFileSync(path.join(root, rel)));
    hash.update('\0');
  }
  return hash.digest('hex');
}

export function packIdentity(root = packRoot()) {
  const parsed = parseJsonObject(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), 'package.json');
  if (!parsed.ok) throw parsed.error;
  const manifest = parsed.value;
  return {
    name: manifest.name,
    version: manifest.version,
    digest: digestOf(root, manifest, SURFACE),
    behaviorDigest: digestOf(root, manifest, BEHAVIOR_SURFACE),
    assetsDigest: digestOf(root, manifest, ASSETS_SURFACE),
  };
}


/**
 * The digest a case actually depends on. A case created after the split uses
 * `behaviorDigest`; a v10 case created before it keeps the full digest, so its
 * old behavior is unchanged.
 */
function caseDigest(recorded, current) {
  return recorded.behaviorDigest
    ? { recorded: recorded.behaviorDigest, current: current.behaviorDigest, kind: 'behavior' }
    : { recorded: recorded.digest, current: current.digest, kind: 'full' };
}

function acceptedMatches(accepted, recorded, current) {
  if (!accepted) return false;
  if (recorded.behaviorDigest) {
    return accepted.behavior_digest === current.behaviorDigest || accepted.digest === current.digest;
  }
  return accepted.digest === current.digest;
}

/**
 * Compare a case identity with the running pack. `match` is the same digest,
 * `accepted` is an explicit `bsim accept-pack` of the current identity, and
 * `mismatch` needs that command. `unpinned` is a legacy case without identity.
 */
export function compareAgentPack(recorded, current = packIdentity(), accepted = null) {
  if (!recorded) return { status: 'unpinned', current };
  const digest = caseDigest(recorded, current);
  // Identity is the whole tuple: name, version, behavior digest, asset digest.
  // A behaviour match alone let a renamed or asset-swapped pack pass.
  const sameName = recorded.name === current.name;
  const sameAssets = (recorded.assetsDigest ?? null) === (current.assetsDigest ?? null);
  if (digest.recorded === digest.current && recorded.version === current.version && sameName && sameAssets) {
    return { status: 'match', recorded, current, digest: digest.kind };
  }
  if (acceptedMatches(accepted, recorded, current)) {
    return { status: 'accepted', recorded, current, accepted, digest: digest.kind };
  }
  return { status: 'mismatch', recorded, current, digest: digest.kind };
}

/** One actionable line for a mismatch/accepted/unpinned run, or null on a match. */
export function describeAgentPack(result) {
  if (result.status === 'match') return null;
  const a = result.recorded;
  const b = result.current;
  const short = (value) => (typeof value === 'string' ? value.slice(0, 12) : 'missing');
  if (result.status === 'unpinned') {
    return `agent pack is unpinned (legacy run); current ${b.name}@${b.version}`;
  }
  if (result.status === 'accepted') {
    return `agent pack accepted: case ${a.name}@${a.version}, current ${b.name}@${b.version} (${short(result.accepted?.digest ?? b.digest)}); writes continue under the accepted identity`;
  }
  return `agent pack mismatch: case ${a.name}@${a.version} (${short(a.behaviorDigest ?? a.digest)}), current ${b.name}@${b.version} (${short(b.behaviorDigest ?? b.digest)}); run bsim accept-pack <case> to continue under this pack, or install the case's pack`;
}
