import fs from 'node:fs';
import path from 'node:path';
import { exists, git } from './lib.mjs';

const LOCAL_DIRS = [
  /^runtime\//,
  /^runs\//,
  /^node_modules\//,
  /(^|\/)node_modules\//,
  /^coverage\//,
  /^_tmp\//,
  /^_cache\//,
  /^\.dsh\//,
  /^\.agents\//,
  /^\.pi\//,
  /^\.pnpm-store/,
];

const BUILD_OUTPUT = [
  /\.(log|tgz|tsbuildinfo)$/,
  /^packages\/[^/]+\/lib\//,
];

const SECRETS = [
  /^\.env(\.|$)/,
  /(^|\/)\.credentials\.yaml$/,
  /\.(pem|key|p12)$/,
];

// Run residue is local: measurements live in Markdown, raw run snapshots and
// logs do not. Figures are exempt — see IMAGE_ALLOWED.
const EVIDENCE_BINARY = [
  /^_backlog\/.*\/evidence\/.*\.(log|json)$/,
  /^_backlog\/.*\/evidence\/.*\.snapshot\.md$/,
];

const IMAGE = /\.(png|jpe?g|webp|gif|pdf|svg)$/;
// Research material may ship its own diagrams and screenshots: a figure that a
// tracked note cites is part of the argument, not run residue. Run evidence has
// its own narrower rule below (paths under `evidence/` stay local) and the size
// budget still applies.
const IMAGE_ALLOWED = [
  /^snapshots\/visual\//,
  /^docs\/assets\//,
  /^_backlog\//,
  /^packages\/bizsim-pack\/icon\.svg$/,
];
const BINARY_DATA = /\.(pdf|xlsx?|docx?|pptx?|zip|tar|gz|zst|sqlite|db|bin|dmg|exe)$/;

// Tracked placeholders: the gitignore keeps these so the local directories
// exist after a clone. They carry no run data.
const LOCAL_ALLOWED = new Set([
  'runtime/README.md',
  'runtime/harness-home/.gitkeep',
  'runtime/smoke-workspace/.gitkeep',
  'runs/.gitkeep',
]);

const TEXT = /\.(md|mjs|js|ts|json|jsonl|ya?ml|sh|txt)$/;
const HOME_PATH = /\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\/;
const SESSION_ID = /session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/;
const MAX_TRACKED_BYTES = 1024 * 1024;

/**
 * Classify tracked paths. Pure: the caller supplies `git ls-files` output and
 * any files that exceed the size budget, so tests need no repository.
 */
export function hygieneViolations(files, { largeFiles = [] } = {}) {
  const errors = [];
  for (const rel of files) {
    if (rel === 'vendor/dsh') continue; // gitlink, not tracked content
    if (LOCAL_DIRS.some((re) => re.test(rel)) && !LOCAL_ALLOWED.has(rel)) {
      errors.push(`${rel}: local runtime path must not be tracked`);
    }
    if (BUILD_OUTPUT.some((re) => re.test(rel))) {
      errors.push(`${rel}: build artifact or log must not be tracked`);
    }
    if (SECRETS.some((re) => re.test(rel))) {
      errors.push(`${rel}: local env or credential file must not be tracked`);
    }
    if (EVIDENCE_BINARY.some((re) => re.test(rel))) {
      errors.push(`${rel}: observation evidence stays local (keep the Markdown measurements)`);
    } else if (IMAGE.test(rel) && !IMAGE_ALLOWED.some((re) => re.test(rel))) {
      errors.push(`${rel}: image outside snapshots/visual or docs/assets must stay local`);
    }
    if (BINARY_DATA.test(rel)) {
      errors.push(`${rel}: binary or archived data must stay local`);
    }
  }
  for (const rel of largeFiles) {
    errors.push(`${rel}: tracked file over 1 MiB; keep bulk data local`);
  }
  return errors;
}

/**
 * Markdown links whose resolved target lives in the gitignored run/data
 * directories. They render as broken links on a fresh clone, so local paths
 * must be code text, not links.
 */
export function localMarkdownLinks(rel, text) {
  const out = [];
  const re = /\]\(([^)]+)\)/g;
  let match;
  while ((match = re.exec(text))) {
    const target = match[1].split('#')[0];
    if (!target || /^(https?:|mailto:)/.test(target) || target.includes('{{')) continue;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), target));
    if (/^(runs|runtime)\//.test(resolved)) out.push(resolved);
  }
  return out;
}

export function checkHygiene(root) {
  const errors = [];
  const warnings = [];
  const guide = path.join(root, 'docs/engineering/repo-hygiene.md');
  if (!exists(guide)) errors.push('missing docs/engineering/repo-hygiene.md');
  const agents = path.join(root, 'AGENTS.md');
  if (!exists(agents) || !fs.readFileSync(agents, 'utf8').includes('Portable by default')) {
    errors.push('AGENTS.md missing "Portable by default" rule');
  }
  const attrs = path.join(root, '.gitattributes');
  if (!exists(attrs)) {
    errors.push('missing .gitattributes (line endings must be pinned)');
  } else {
    const text = fs.readFileSync(attrs, 'utf8');
    if (!text.includes('text=auto')) errors.push('.gitattributes must set text=auto');
    if (!text.includes('*.sh text eol=lf')) errors.push('.gitattributes must pin *.sh to LF');
  }
  const pkgFile = path.join(root, 'package.json');
  if (!exists(pkgFile)) {
    errors.push('missing package.json');
  } else {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
      if (!pkg.engines?.node) errors.push('package.json missing engines.node');
      if (!pkg.packageManager) errors.push('package.json missing packageManager');
    } catch {
      errors.push('package.json is not valid JSON');
    }
  }

  if (!exists(path.join(root, '.git'))) {
    return { ok: errors.length === 0, errors, warnings: ['no .git; tracked-file scan skipped'] };
  }

  const files = git(root, ['ls-files']).split('\n').filter(Boolean);
  const largeFiles = [];
  for (const rel of files) {
    const file = path.join(root, rel);
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    if (stat.size <= MAX_TRACKED_BYTES) continue;
    if (rel === 'pnpm-lock.yaml') continue;
    largeFiles.push(rel);
  }
  errors.push(...hygieneViolations(files, { largeFiles }));

  for (const rel of files) {
    if (rel === 'pnpm-lock.yaml' || !TEXT.test(rel)) continue;
    const file = path.join(root, rel);
    let text;
    try {
      if (fs.statSync(file).size > 512 * 1024) continue;
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const lines = text.split('\n');
    const homeLine = lines.findIndex((line) => HOME_PATH.test(line));
    if (homeLine >= 0) errors.push(`${rel}:${homeLine + 1}: absolute home path in tracked text`);
    const sessionLine = lines.findIndex((line) => SESSION_ID.test(line));
    if (sessionLine >= 0) warnings.push(`${rel}:${sessionLine + 1}: session id in tracked text (use a placeholder)`);
    if (rel.endsWith('.sh') && text.includes('\r')) {
      errors.push(`${rel}: CRLF line endings; .gitattributes must keep scripts LF`);
    }
    if (rel.endsWith('.md')) {
      for (const target of localMarkdownLinks(rel, text)) {
        errors.push(`${rel}: link into local ${target.split('/')[0]}/ data (use code text)`);
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
