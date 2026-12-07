import fs from 'node:fs';
import path from 'node:path';
import { exists, git, walk } from './lib.mjs';
import { censusErrors } from '../test/lanes.mjs';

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
  /^packages\/bizsim-pack\/client\/client\.js$/,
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
// Synthetic golden ingest corpus under tests/fixtures/ingest/ (flat pdf/docx/pptx only, total <= 150 KiB).
const INGEST_FIXTURE_ALLOWED = /^tests\/fixtures\/ingest\/[^/]+\.(pdf|docx|pptx)$/;
const MAX_INGEST_FIXTURE_TOTAL_BYTES = 150 * 1024;

const TEXT = /\.(md|mjs|js|ts|tsx|css|json|jsonl|ya?ml|sh|txt)$/;
const CODE_FILE = /\.(mjs|js|ts|tsx|sh)$/;
const HOME_PATH = /\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\/;
const SESSION_ID = /session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/;
const MAX_TRACKED_BYTES = 1024 * 1024;
const VALID_SLOT_CLASSES = new Set([
  'persistent', 'workspace', 'session', 'rolling', 'evidence', 'task', 'disposable', 'archive',
]);

/**
 * Parse the `## Runtime slot registry` table from `docs/engineering/repo-hygiene.md`.
 * Fail-closed: missing heading, malformed delimiter, invalid class, or empty
 * table produces errors instead of silently allowing arbitrary slots.
 */
export function parseRuntimeSlots(text) {
  const lines = String(text ?? '').split('\n');
  const start = lines.findIndex((line) => /^##\s+Runtime slot registry\s*$/i.test(line.trim()));
  if (start < 0) return { slots: new Map(), errors: ['docs/engineering/repo-hygiene.md missing "## Runtime slot registry"'] };

  const tableLines = [];
  let inFence = false;
  for (const raw of lines.slice(start + 1)) {
    const trimmed = raw.trim();
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) { inFence = !inFence; continue; }
    if (inFence) continue;
    if (/^##\s+/.test(trimmed)) break;
    if (trimmed.startsWith('|')) tableLines.push(trimmed);
    else if (tableLines.length > 0) break;
  }
  if (tableLines.length < 3) return { slots: new Map(), errors: ['docs/engineering/repo-hygiene.md runtime slot table is empty or incomplete'] };

  const splitRow = (line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const header = splitRow(tableLines[0]);
  const delim = splitRow(tableLines[1]);
  const expectedHeader = ['Slot', 'Class', 'Owner', 'Retention'];
  const headerValid = header.length === 4 && expectedHeader.every((col, idx) => header[idx] === col);
  if (!headerValid || delim.length !== 4 || !delim.every((c) => /^:?-{3,}:?$/.test(c))) {
    return { slots: new Map(), errors: ['docs/engineering/repo-hygiene.md runtime slot table must have `| Slot | Class | Owner | Retention |`'] };
  }

  const slots = new Map();
  const errors = [];
  for (const rowLine of tableLines.slice(2)) {
    const cells = splitRow(rowLine);
    if (cells.length !== 4 || cells.some((c) => c === '')) {
      errors.push(`docs/engineering/repo-hygiene.md runtime slot row malformed: ${rowLine}`);
      continue;
    }
    const rawSlot = cells[0].replaceAll('`', '').trim();
    const isDir = rawSlot.endsWith('/');
    const name = rawSlot.replace(/\/+$/, '');
    const slotClass = cells[1].replaceAll('`', '').trim();
    if (!name || name.includes('/')) {
      errors.push(`docs/engineering/repo-hygiene.md invalid top-level runtime slot name: ${cells[0]}`);
      continue;
    }
    if (!VALID_SLOT_CLASSES.has(slotClass)) {
      errors.push(`docs/engineering/repo-hygiene.md runtime slot "${name}" has unknown class "${slotClass}"`);
      continue;
    }
    if (slots.has(name)) {
      errors.push(`docs/engineering/repo-hygiene.md repeats runtime slot "${name}"`);
      continue;
    }
    slots.set(name, { name, isDir, slotClass, owner: cells[2], retention: cells[3] });
  }
  if (slots.size === 0) errors.push('docs/engineering/repo-hygiene.md runtime slot table declared zero slots');
  return { slots, errors };
}

function scanTextForRuntimeSlots(rel, text, allowedSlots, errors) {
  const lines = String(text ?? '').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const match of line.matchAll(/(?:^|[^A-Za-z0-9_.-])runtime\/([A-Za-z0-9._-]+)/g)) {
      const slot = match[1].replace(/\.+$/, '');
      if (!slot || allowedSlots.has(slot)) continue;
      errors.push(`${rel}:${i + 1}: unregistered runtime slot "${slot}" (register in docs/engineering/repo-hygiene.md or use runtime/tmp/, runtime/cache/, runtime/workspaces/)`);
      break;
    }
    if (rel.startsWith('probes/e2e/') && (
      /--chrome-profile[^\n]*runtime\/e2e\b/.test(line)
      || /['"]runtime\/e2e['"][^\n]*['"]chrome-/.test(line)
      || /\bruntime\/e2e\/(?:chrome|replay-chrome)/.test(line)
    )) {
      errors.push(`${rel}:${i + 1}: Chrome profiles must default under runtime/cache/chrome/, not runtime/e2e/`);
    }
  }
}

/**
 * Verify that `tools/`, `probes/`, `checks/`, and `package.json` only target
 * top-level `runtime/<slot>` directories/files registered in
 * `docs/engineering/repo-hygiene.md`, and that E2E probes keep Chrome profiles
 * under `runtime/cache/`.
 */
export function runtimeSlotViolations(root, allowedSlots) {
  const errors = [];
  for (const dir of ['tools', 'probes', 'checks']) {
    const files = walk(path.join(root, dir)).filter((file) => CODE_FILE.test(file));
    if (files.length === 0) {
      errors.push(`${dir}/: no code files found (a missing or empty scan root must fail, not pass)`);
      continue;
    }
    for (const file of files) {
      const rel = path.relative(root, file).split(path.sep).join('/');
      scanTextForRuntimeSlots(rel, fs.readFileSync(file, 'utf8'), allowedSlots, errors);
    }
  }
  const pkgFile = path.join(root, 'package.json');
  if (exists(pkgFile)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
      for (const [name, script] of Object.entries(pkg.scripts ?? {})) {
        scanTextForRuntimeSlots(`package.json#scripts.${name}`, String(script), allowedSlots, errors);
      }
    } catch {
      // package.json parse error is already reported by checkHygiene
    }
  }
  return errors;
}

/**
 * Classify tracked paths. Pure: the caller supplies `git ls-files` output and
 * any files that exceed the size budget, so tests need no repository.
 */
export function hygieneViolations(files, { largeFiles = [], ingestFixtureBytes = 0 } = {}) {
  const errors = [];
  for (const rel of files) {
    if (rel === 'vendor/dsh') continue; // gitlink, not tracked content
    if (LOCAL_DIRS.some((re) => re.test(rel))) {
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
    } else if (IMAGE.test(rel) && !IMAGE_ALLOWED.some((re) => re.test(rel)) && !INGEST_FIXTURE_ALLOWED.test(rel)) {
      errors.push(`${rel}: image outside snapshots/visual or docs/assets must stay local`);
    }
    if (BINARY_DATA.test(rel) && !INGEST_FIXTURE_ALLOWED.test(rel)) {
      errors.push(`${rel}: binary or archived data must stay local`);
    }
  }
  if (ingestFixtureBytes > MAX_INGEST_FIXTURE_TOTAL_BYTES) {
    errors.push(`tests/fixtures/ingest: binary golden corpus (${ingestFixtureBytes} B) exceeds 150 KiB budget`);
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
  if (!exists(guide)) {
    errors.push('missing docs/engineering/repo-hygiene.md');
  } else {
    const parsed = parseRuntimeSlots(fs.readFileSync(guide, 'utf8'));
    errors.push(...parsed.errors);
    if (parsed.slots.size > 0 && ['tools', 'probes', 'checks'].some((d) => exists(path.join(root, d)))) {
      errors.push(...runtimeSlotViolations(root, parsed.slots));
    }
  }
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

  if (exists(path.join(root, 'checks/test/suite-census.json')) || exists(path.join(root, 'tests'))) {
    errors.push(...censusErrors(root));
  }

  // Runtime slot checks ran above from docs/engineering/repo-hygiene.md.
  if (!exists(path.join(root, '.git'))) {
    return { ok: errors.length === 0, errors, warnings: ['no .git; tracked-file scan skipped'] };
  }

  const files = git(root, ['ls-files']).split('\n').filter(Boolean);
  const largeFiles = [];
  let ingestFixtureBytes = 0;
  for (const rel of files) {
    const file = path.join(root, rel);
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    if (INGEST_FIXTURE_ALLOWED.test(rel)) ingestFixtureBytes += stat.size;
    if (stat.size <= MAX_TRACKED_BYTES) continue;
    if (rel === 'pnpm-lock.yaml') continue;
    largeFiles.push(rel);
  }
  errors.push(...hygieneViolations(files, { largeFiles, ingestFixtureBytes }));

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
