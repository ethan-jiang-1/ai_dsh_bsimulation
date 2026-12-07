import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REQUIRED = [
  'package.json',
  'cordis.patch.yml',
  'LICENSE',
  'lib/index.js',
  'lib/bsim-cli.js',
  'lib/client.js',
  'lib/types/src/index.d.ts',
  'scripts/bsim/cli.mjs',
  'presets/lead/preset.patch.yml',
  'icon.svg',
  'locale/en.json',
  'locale/zh.json',
  'presets/lead/skills/intake/SKILL.md',
  'scaffold/AGENTS.md',
  'scaffold/templates/run/state.json',
];

const FORBIDDEN_PREFIXES = ['runs/', 'runtime/', 'node_modules/', '_backlog/', 'openspec/'];
const FORBIDDEN_SUFFIXES = ['.tgz', '.log', '.DS_Store'];
const DECLARED_PREFIXES = ['presets/', 'scaffold/'];
const DECLARED_FILES = new Set(['package.json', 'cordis.patch.yml', 'LICENSE', 'icon.svg']);
const NPM_UNCONDITIONAL = new Set(['package.json', 'README.md', 'LICENSE']);
const EXPECTED_LIB_JS = new Set(['lib/index.js', 'lib/bsim-cli.js', 'lib/client.js']);

export function isAllowedBuiltArtifact(rel) {
  return EXPECTED_LIB_JS.has(rel)
    || (rel.startsWith('lib/types/') && rel.endsWith('.d.ts'));
}

export function isDeclaredSurface(rel) {
  if (rel === 'scripts/bsim/cli.mjs') return true;
  if (isAllowedBuiltArtifact(rel)) return true;
  if (rel.startsWith('src/') || rel.startsWith('client/') || rel.startsWith('scripts/') || rel.startsWith('lib/')) return false;
  return DECLARED_FILES.has(rel)
    || DECLARED_PREFIXES.some((prefix) => rel.startsWith(prefix))
    || /^locale\/[^/]+\.json$/.test(rel);
}

/**
 * Pure artifact-shape check over an npm `files` list.
 *
 * When `tracked` is supplied, every packed built artifact must stay untracked,
 * every non-built packed path must be tracked (or one of npm's unconditional
 * files), and every tracked declared runtime path must be packed. This is the
 * clean-tree gate: `files` alone lets `pnpm pack` include an untracked case
 * or probe file under `presets/` or `scaffold/`.
 */
const CLIENT_BUNDLE = 'lib/client.js';
// The client tree ships only the bundle under lib/client.js; `exports['./client']` exposes nothing else,
// so raw files under src/client/ or legacy client/ remain build inputs/removed legacy paths, not runtime files.
/** A shipped document addresses an installed reader: a repository path is a URL, not a checkout path. */
const REPO_ONLY = /(^|\/)(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//;
/** A command or sentence can carry the path mid-token: `node --test tests/x.spec.mjs`, `--out=docs/x.md`. */
const REPO_ONLY_ANY = /(^|[\s(（"'`=:])(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//;

/** Drop ```diff/~~~diff blocks: a reverse patch is data, not a document claim. */
function withoutDiffFences(text) {
  const lines = String(text ?? '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const open = /^(`{3,}|~{3,})diff[ \t]*$/.exec(lines[i]);
    if (!open) { out.push(lines[i]); continue; }
    const marker = open[1][0];
    const close = new RegExp(`^${marker}{${open[1].length},}[ \\t]*$`);
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j])) j += 1;
    if (j >= lines.length) { out.push(lines[i]); continue; }
    i = j;
  }
  return out.join('\n');
}

/**
 * A packed document is what a reader gets; a repository-only path in it is a dead
 * end. The pack README ships because npm requires it, so it must name the repository
 * by URL, while a case-relative token (`basis/BASIS.md`) or a pack-relative one
 * (`scaffold/AGENTS.md`) is legitimate.
 */
function packedDocProblems(files, docs) {
  const packed = new Set(files);
  const problems = [];
  for (const { rel, text } of docs ?? []) {
    if (!packed.has(rel)) continue;
    const prose = withoutDiffFences(text);
    for (const match of prose.matchAll(/`([^`\n]+)`/g)) {
      const token = match[1].trim();
      if (/^(https?:|mailto:)/.test(token)) continue;
      if (REPO_ONLY.test(token) || REPO_ONLY_ANY.test(token)) problems.push(`packed ${rel} names repository-only path \`${token}\`; a shipped document addresses an installed reader`);
    }
    for (const match of prose.matchAll(/\]\(([^)]+)\)/g)) {
      const target = match[1].split('#')[0];
      if (/^(https?:|mailto:)/.test(target)) continue;
      if (REPO_ONLY.test(target)) problems.push(`packed ${rel} links repository-only path \`${target}\``);
    }
  }
  return problems;
}

export function artifactViolations({ files = [], filename = '', name = '', version = '', tracked = null, docs = [] } = {}) {
  const errors = [];
  const paths = files.map((file) => (typeof file === 'string' ? file : file.path)).filter(Boolean);
  const set = new Set(paths);
  const expected = `${name}-${version}.tgz`;
  if (filename !== expected) errors.push(`tarball filename ${filename || '(missing)'} != ${expected}`);
  for (const rel of REQUIRED) {
    if (!set.has(rel)) errors.push(`tarball missing ${rel}`);
  }
  for (const rel of paths) {
    if (FORBIDDEN_PREFIXES.some((prefix) => rel.startsWith(prefix))) errors.push(`tarball contains forbidden ${rel}`);
    if (FORBIDDEN_SUFFIXES.some((suffix) => rel.endsWith(suffix))) errors.push(`tarball contains forbidden ${rel}`);
    if (rel.startsWith('/') || rel.includes('..')) errors.push(`tarball path is not package-relative: ${rel}`);
  }
  if (paths.length < 20) errors.push(`tarball has only ${paths.length} files; expected the full pack surface`);
  // The runtime surface: compiled `lib/` bundles and `.d.ts` declarations plus `scripts/bsim/cli.mjs`;
  // no raw `src/**`, legacy `client/**`, unbundled `scripts/**`, or dated records.
  for (const rel of paths) {
    if (rel.startsWith('src/client/')) {
      errors.push(`tarball ships client build input ${rel}; only ${CLIENT_BUNDLE} is loaded by the host`);
    } else if (rel.startsWith('src/')) {
      errors.push(`tarball ships unbundled source ${rel}; runtime host code ships in lib/index.js`);
    }
    if (rel.startsWith('client/')) {
      errors.push(`tarball ships legacy ${rel}; only ${CLIENT_BUNDLE} ships`);
    }
    if (rel.startsWith('scripts/') && rel !== 'scripts/bsim/cli.mjs') {
      errors.push(`tarball ships unbundled script ${rel}; only scripts/bsim/cli.mjs and lib/bsim-cli.js ship`);
    }
    if (rel.startsWith('lib/') && !isAllowedBuiltArtifact(rel)) {
      errors.push(`tarball ships unexpected build output ${rel}`);
    }
    if (rel === 'CHANGELOG.md') {
      errors.push('tarball ships CHANGELOG.md; it is a dated repository record, not a runtime carrier');
    }
  }
  errors.push(...packedDocProblems(paths, docs));

  if (tracked instanceof Set) {
    for (const rel of paths) {
      if (isAllowedBuiltArtifact(rel)) {
        if (tracked.has(rel)) {
          errors.push(`tarball built artifact ${rel} must not be tracked in git`);
        }
        continue;
      }
      if (!tracked.has(rel) && !NPM_UNCONDITIONAL.has(rel)) {
        errors.push(`tarball contains untracked ${rel}; clean the working tree before packing`);
      }
    }
    for (const rel of tracked) {
      if (isAllowedBuiltArtifact(rel)) {
        errors.push(`tracked built artifact ${rel} must stay gitignored`);
        continue;
      }
      if (isDeclaredSurface(rel) && !set.has(rel)) {
        errors.push(`tarball missing tracked ${rel}; the declared surface is incomplete`);
      }
    }
  }
  return errors;
}

/** Tracked files relative to the pack's git root, or null outside a git checkout. */
export function trackedPackFiles(pack) {
  let root;
  try {
    root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: pack,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
  const raw = execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const realRoot = fs.realpathSync(root);
  const realPack = fs.realpathSync(pack);
  const prefix = `${path.relative(realRoot, realPack).split(path.sep).join('/')}/`;
  return new Set(raw.split('\0')
    .filter(Boolean)
    .filter((rel) => rel.startsWith(prefix))
    .map((rel) => rel.slice(prefix.length)));
}

/** Pack the current tree in dry-run mode and inspect the declared surface. */
export function checkPackArtifact(root) {
  const pack = path.join(root, 'packages/bizsim-pack');
  let output;
  try {
    output = execFileSync('pnpm', ['pack', '--dry-run', '--json'], {
      cwd: pack,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 120000,
    });
  } catch (error) {
    return { ok: false, errors: [`npm pack --dry-run failed: ${error.stderr?.trim() || error.message}`] };
  }
  let parsed;
  try {
    parsed = JSON.parse(output);
  } catch (error) {
    return { ok: false, errors: [`pnpm pack --dry-run did not return JSON: ${error.message}`] };
  }
  const entry = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!entry || !Array.isArray(entry.files)) {
    return { ok: false, errors: ['pnpm pack --dry-run returned no file list'] };
  }
  const tracked = trackedPackFiles(pack);
  if (tracked === null) {
    return { ok: false, errors: ['cannot read tracked pack files: release artifact requires a git checkout'] };
  }
  // A shipped document is read from the pack tree: the same bytes the tarball carries.
  const docs = entry.files
    .map((file) => file.path)
    .filter((rel) => rel.endsWith('.md'))
    .map((rel) => {
      try {
        return { rel, text: fs.readFileSync(path.join(pack, rel), 'utf8') };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const errors = artifactViolations({
    files: entry.files,
    filename: entry.filename,
    name: entry.name,
    version: entry.version,
    tracked,
    docs,
  });
  return { ok: errors.length === 0, errors, files: entry.files.map((file) => file.path), tracked: [...tracked] };
}
