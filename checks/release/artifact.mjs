import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REQUIRED = [
  'package.json',
  'cordis.patch.yml',
  'LICENSE',
  'src/index.js',
  'src/client/client.js',
  'src/cockpit/routes.mjs',
  'src/hitl/answers.mjs',
  'scripts/bsim/cli.mjs',
  'presets/lead/preset.patch.yml',
  'icon.svg',
  'locale/en.json',
  'locale/zh.json',
  'presets/lead/skills/intake/SKILL.md',
  'workspace/AGENTS.md',
  'workspace/templates/run/state.json',
];

const FORBIDDEN_PREFIXES = ['runs/', 'runtime/', 'node_modules/', '_backlog/', 'openspec/'];
const FORBIDDEN_SUFFIXES = ['.tgz', '.log', '.DS_Store'];
const DECLARED_PREFIXES = ['presets/', 'workspace/', 'scripts/', 'src/'];
const DECLARED_FILES = new Set(['package.json', 'cordis.patch.yml', 'LICENSE', 'icon.svg']);
const NPM_UNCONDITIONAL = new Set(['package.json', 'README.md', 'LICENSE']);

export function isDeclaredSurface(rel) {
  return DECLARED_FILES.has(rel)
    || DECLARED_PREFIXES.some((prefix) => rel.startsWith(prefix))
    || /^locale\/[^/]+\.json$/.test(rel);
}

/**
 * Pure artifact-shape check over an npm `files` list.
 *
 * When `tracked` is supplied, every packed path must be tracked (or one of
 * npm's unconditional files), and every tracked declared runtime path must be
 * packed. This is the clean-tree gate: `files` alone lets `pnpm pack` include an
 * untracked case or probe file under `src/`.
 */
export function artifactViolations({ files = [], filename = '', name = '', version = '', tracked = null } = {}) {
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

  if (tracked instanceof Set) {
    for (const rel of paths) {
      if (!tracked.has(rel) && !NPM_UNCONDITIONAL.has(rel)) {
        errors.push(`tarball contains untracked ${rel}; clean the working tree before packing`);
      }
    }
    for (const rel of tracked) {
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
  const errors = artifactViolations({
    files: entry.files,
    filename: entry.filename,
    name: entry.name,
    version: entry.version,
    tracked,
  });
  return { ok: errors.length === 0, errors, files: entry.files.map((file) => file.path), tracked: [...tracked] };
}
