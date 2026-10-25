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

/** Pure artifact-shape check over an npm `files` list. */
export function artifactViolations({ files = [], filename = '', name = '', version = '' } = {}) {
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
  return errors;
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
  const errors = artifactViolations({
    files: entry.files,
    filename: entry.filename,
    name: entry.name,
    version: entry.version,
  });
  return { ok: errors.length === 0, errors, files: entry.files.map((file) => file.path) };
}
