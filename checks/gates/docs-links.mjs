import fs from 'node:fs';
import path from 'node:path';
import { discoverSpecFiles, exists, globFiles, walk } from './lib.mjs';
import { RETIRED_LEDGER_FILES } from './rejected.mjs';

// GitHub-style heading slug; enough for relative docs links, not a full parser.
function slug(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
}

function headingsOf(file) {
  const headings = new Set();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = /^#{1,6}\s+(.+?)\s*$/.exec(line);
    if (match) headings.add(slug(match[1]));
    // Anchored entries (`openspec/rejected/<domain>.md`) use `<a id="r-NNN"></a>`,
    // not plain headings; cross-document links address them via `#r-NNN`.
    for (const anchor of line.matchAll(/<a\s+(?:id|name)=["']([^"']+)["']\s*>/gi)) {
      headings.add(anchor[1]);
    }
  }
  return headings;
}

// Build outputs are deliberately absent in a fresh clone; the docs name them to
// explain what `pnpm vendor:build` produces. Resolving them would make every
// clean-clone `pnpm verify` fail before the build step exists.
/**
 * A redirect registry exists to name paths that are gone, so resolving its
 * inline paths would fail it for doing its job. Its Markdown links still resolve.
 */
const DEAD_PATH_REGISTRIES = new Set(['docs/reference/surface-redirects.md']);
const CHANGELOG_RETIRED_LEDGERS = new Set(RETIRED_LEDGER_FILES);

const OPTIONAL_BUILD_OUTPUTS = new Set([
  'vendor/dsh/apps/cli/lib/bin.js',
  'vendor/dsh/apps/web/dist/index.html',
]);

/**
 * The archive's historical source/test links are exempt from the live inline
 * check, but a card-pool pointer written for the card's pre-move depth is still
 * a live reference. A broken `../issues|bugs|research/...` target is stale when
 * the same relative target resolves from the card's pre-move home
 * (`_backlog/<pool>/<card>.md`) and that live target exists.
 */
function archivePointerErrors(root, errors) {
  const archive = path.join(root, '_backlog/_archive');
  if (!exists(archive)) return;
  const files = [];
  walk(archive, files);
  for (const file of files) {
    if (!file.endsWith('.md')) continue;
    const rel = path.relative(root, file);
    const liveFile = path.join(root, rel.replace(`${path.sep}_archive${path.sep}`, path.sep));
    const text = fs.readFileSync(file, 'utf8');
    const re = /\]\(([^)]+)\)/g;
    let match;
    while ((match = re.exec(text))) {
      const [rawTarget, fragment] = match[1].split('#');
      if (/^(https?:|mailto:)/.test(rawTarget) || rawTarget.includes('{{')) continue;
      if (fragment && /^L\d+/.test(fragment)) continue;
      const raw = rawTarget || path.basename(file);
      if (!/^\.\.\/(issues|bugs|research|_archive)\//.test(raw)) continue;
      if (exists(path.resolve(path.dirname(file), raw))) continue;
      const liveResolved = path.resolve(path.dirname(liveFile), raw);
      if (!exists(liveResolved)) continue;
      errors.push(`${rel} -> stale archive pointer ${rawTarget} (live: ${path.relative(root, liveResolved)})`);
    }

    // Inline card pointers are how this repository often names a source card.
    // Only archived issue/bug **cards** are in scope: a research shelf file is
    // material, not a card. A live-card path follows its `_backlog/_archive/...`
    // counterpart; a historical `tests/...` path is not a card pointer.
    if (!rel.startsWith(`_backlog${path.sep}_archive${path.sep}issues${path.sep}`)
      && !rel.startsWith(`_backlog${path.sep}_archive${path.sep}bugs${path.sep}`)) continue;
    const inline = /`(_backlog\/(?:(?:issues|bugs)\/|_archive\/(?:issues|bugs)\/)[A-Za-z0-9_./-]+)`/g;
    let token;
    while ((token = inline.exec(text))) {
      const raw = token[1].split('#')[0];
      if (raw.includes('<') || raw.includes('*') || raw.includes('{{') || raw.includes('...')) continue;
      if (exists(path.resolve(root, raw))) continue;
      if (!raw.startsWith('_backlog/_archive/')
        && exists(path.resolve(root, raw.replace(/^_backlog\//, '_backlog/_archive/')))) continue;
      errors.push(`${rel} -> archive inline card pointer ${raw} does not resolve (live or archive)`);
    }
  }
}

/**
 * A token resolves when a file exists there, or a glob matches at least one
 * **file**. A glob that matches nothing is how `installation/*.test.mjs` and a
 * pre-move `checks/**` hide: the old scan skipped every token containing `*`. A
 * glob that matches only a directory is the same false positive one level down,
 * so the match must be a regular file (`globFiles`).
 */
function resolves(candidate) {
  if (!candidate.includes('*')) return exists(candidate);
  return globFiles(candidate).length > 0;
}

/**
 * Drop ```diff (or ~~~diff) blocks before the prose scan. A reverse patch is stored
 * data: its links are relative to the files it reverts, not to the document that
 * carries it (a card's evidence block). Other fences stay scanned — a command
 * example that names a dead path is a real claim (BUG-117). An opener without its
 * own closing fence is not stripped: the text is then scanned as prose, which can
 * only add an error, never hide one.
 */
function withoutDiffFences(text) {
  const lines = String(text).split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const open = /^(`{3,}|~{3,})diff[ \t]*$/.exec(lines[i]);
    if (!open) {
      out.push(lines[i]);
      continue;
    }
    const fence = open[1];
    const close = new RegExp(`^${fence[0]}{${fence.length},}[ \\t]*$`);
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j])) j += 1;
    if (j >= lines.length) {
      out.push(lines[i]);
      continue;
    }
    i = j;
  }
  return out.join('\n');
}

/**
 * Requirements in `openspec/specs/<cap>/spec.md` whose text is already replaced
 * or removed by an active change in `openspec/changes/<id>/specs/<cap>/spec.md`.
 * `openspec/AGENTS.md` forbids editing `openspec/specs/` before archive, while an
 * applied change has already moved or removed the file on disk; scanning the
 * active delta holds the replacement to the live tree, and archive merges it.
 */
function supersededSpecRequirements(root) {
  const out = new Map();
  const changesDir = path.join(root, 'openspec/changes');
  if (!exists(changesDir)) return out;
  for (const change of fs.readdirSync(changesDir, { withFileTypes: true })) {
    if (!change.isDirectory() || change.name === 'archive') continue;
    const specsDir = path.join(changesDir, change.name, 'specs');
    for (const { capability, file: deltaFile } of discoverSpecFiles(specsDir)) {
      let deltaText = '';
      try {
        deltaText = fs.readFileSync(deltaFile, 'utf8');
      } catch {
        continue;
      }
      const targetRel = `openspec/specs/${capability}/spec.md`;
      for (const block of deltaText.split(/^## /m).slice(1)) {
        const heading = block.split('\n', 1)[0].trim();
        if (!/^(?:MODIFIED|REMOVED)\s+Requirements/i.test(heading)) continue;
        for (const req of block.matchAll(/^### Requirement:\s*(.+?)\s*$/gm)) {
          if (!out.has(targetRel)) out.set(targetRel, new Set());
          out.get(targetRel).add(req[1]);
        }
      }
    }
  }
  return out;
}

function withoutSupersededRequirements(text, superseded) {
  if (!superseded || superseded.size === 0) return text;
  const out = [];
  let skip = false;
  for (const line of String(text).split('\n')) {
    const req = /^### Requirement:\s*(.+?)\s*$/.exec(line);
    if (req) {
      skip = superseded.has(req[1]);
    } else if (/^##\s+/.test(line)) {
      skip = false;
    }
    if (!skip) out.push(line);
  }
  return out.join('\n');
}

/** Generated or local-only trees: a doc may name them even when a clone is empty (including pack build output `lib/`). */
const LOCAL_ONLY = ['runtime/', 'runs/', '_dist/', 'node_modules/', '.git/', 'lib/'];

/**
 * The places a backticked path may be written relative to: the repo root, the
 * document's own directory, or the pack root. A bare relative token (no known
 * repo root) is only a path claim when its first segment is a real directory
 * beside the document, at the root, or in the pack; otherwise it is a
 * run-bundle path such as `basis/BASIS.md` and is not this tree's business.
 */
function tokenCandidates(root, file, token) {
  if (LOCAL_ONLY.some((prefix) => token.startsWith(prefix)) || token.startsWith('packages/bizsim-pack/lib/')) return [];
  const known = /^(?:tests|checks|docs|probes|tools|packages|dev|_backlog|openspec|snapshots|scripts|src|vendor)\//.test(token);
  const dir = path.dirname(file);
  if (known) {
    // A named top-level root is repo- or pack-relative, never "next to this
    // document": allowing that is how `checks/**` in tests/README passed by
    // silently meaning tests/checks/**.
    return [
      path.join(root, token),
      path.join(root, 'packages/bizsim-pack', token),
    ];
  }
  if (token.startsWith('./') || token.startsWith('../')) return [];
  const first = token.split('/')[0];
  const candidates = [];
  for (const base of [dir, root, path.join(root, 'packages/bizsim-pack')]) {
    const head = path.join(base, first);
    if (exists(head) && fs.statSync(head).isDirectory()) candidates.push(path.join(base, token));
  }
  return candidates;
}

/**
 * The live carriers this gate judges: every Markdown file except the frozen layer
 * (skipped per file below) and the trees that are tool state or a vendored copy.
 * The set is an **exclusion** list on purpose. The old inclusion list named 18
 * roots and silently omitted `_dist/安装手册.md` (the tracked install entry) and
 * `packages/bizsim-pack/CHANGELOG.md`; a new carrier there was never read
 * (BUG-099/102). Dot-directories are agent/profile state (` .agents`, `.dsh`,
 * `.pnpm-store`) and CI config, not prose.
 */
const NON_CARRIER_ROOTS = new Set(['node_modules', 'vendor', 'runtime', 'runs']);

/**
 * Walk one directory for Markdown carriers, skipping expected-output files.
 * @param {string} dir - directory to walk
 * @param {string[]} files - accumulator
 */
function walkCarriers(dir, files) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    // Same depth-aware exclusions as lib.mjs `walk`: a dependency's README is
    // not a carrier of this repository's links.
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'runs' || entry.name === 'runtime') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkCarriers(full, files);
    else if (entry.name.endsWith('.md') && !entry.name.endsWith('.expected.md')) files.push(full);
  }
}

export function carrierFiles(root) {
  const files = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || NON_CARRIER_ROOTS.has(entry.name)) continue;
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) walkCarriers(full, files);
    // `*.expected.md` is expected output, not a document: a pinned prompt or
    // transcript legitimately quotes paths and links that resolve nowhere here.
    else if (entry.name.endsWith('.md') && !entry.name.endsWith('.expected.md')) files.push(full);
  }
  return files;
}

export function checkDocsLinks(root) {
  const errors = [];
  const files = carrierFiles(root);
  // A scan that found no carrier proves nothing; fail instead of reporting clean.
  if (files.length === 0) {
    errors.push('docs-links: no live Markdown carrier found (an empty scan proves nothing)');
  }

  // A probe's KNOWN row names a *filed* bug. Once its card archives the row is a
  // stale pointer: it would report a fixed check as known and hide a regression.
  let probeFiles = [];
  try {
    probeFiles = globFiles(path.join(root, 'probes/**/*.mjs'));
  } catch {
    probeFiles = [];
  }
  for (const file of probeFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const text = fs.readFileSync(file, 'utf8');
    const calls = /\bknown\(/g;
    let call;
    while ((call = calls.exec(text)) !== null) {
      // A call may span lines; a 400-character window carries its bug id.
      const tail = text.slice(call.index, call.index + 400);
      const id = /['"](BUG-\d{3,4})['"]/.exec(tail);
      if (!id) continue;
      let live = false;
      try {
        live = fs.readdirSync(path.join(root, '_backlog/bugs'))
          .some((name) => name.startsWith(`${id[1]}-`) && name.endsWith('.md'));
      } catch {
        live = false;
      }
      if (!live) errors.push(`${rel} -> KNOWN ${id[1]} is not a live bug card`);
    }
  }
  const supersededSpecs = supersededSpecRequirements(root);
  for (const file of files) {
    if (!file.endsWith('.md')) continue;
    // Archive is history: an old change's test paths were true when it landed,
    // and the archive is not rewritten. Only live carriers are held to now.
    // POSIX form: the exemptions below are written with '/', and path.relative
    // returns backslashes on Windows, which would silently lapse them.
    const rel = path.relative(root, file).split(path.sep).join('/');
    if (rel.startsWith('openspec/changes/archive/') || rel.startsWith('_backlog/_archive/')) continue;
    const rawText = withoutSupersededRequirements(fs.readFileSync(file, 'utf8'), supersededSpecs.get(rel));
    const text = withoutDiffFences(rawText);
    const re = /\]\(([^)]+)\)/g;
    let match;
    while ((match = re.exec(text))) {
      const [rawTarget, fragment] = match[1].split('#');
      if (/^(https?:|mailto:)/.test(rawTarget) || rawTarget.includes('{{')) continue;
      if (fragment && /^L\d+/.test(fragment)) continue;
      const target = rawTarget || path.basename(file);
      const resolved = path.resolve(path.dirname(file), target);
      if (!exists(resolved)) {
        errors.push(`${path.relative(root, file)} -> missing ${rawTarget}`);
        continue;
      }
      if (fragment && resolved.endsWith('.md') && !headingsOf(resolved).has(fragment)) {
        errors.push(`${path.relative(root, file)} -> ${rawTarget || path.basename(file)}#${fragment}: no heading anchor`);
      }
    }
    // Inline code paths are how the docs point at a test or a module far more
    // often than a markdown link. A stale one reads as "that file is gone" to a
    // fresh agent, so resolve the same way a reader would: repo root, the
    // document's own directory, or the pack root for pack-relative paths.
    // A token that starts with a slash-bearing first segment is a claim; a
    // run-bundle path whose first segment exists nowhere here is not. Globs
    // must match at least one file: a skipped `*` is how a moved path hides.
    const code = /`((?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_./*-]+\.[a-z]{2,5})`/g;
    if (!DEAD_PATH_REGISTRIES.has(rel)) {
      while ((match = code.exec(text))) {
        const token = match[1];
        if (token.includes('<') || token.includes('{') || OPTIONAL_BUILD_OUTPUTS.has(token)) continue;
        if (rel === 'packages/bizsim-pack/CHANGELOG.md' && CHANGELOG_RETIRED_LEDGERS.has(token)) continue;
        const candidates = tokenCandidates(root, file, token);
        if (candidates.length === 0) continue;
        if (!candidates.some(resolves)) {
          errors.push(token.includes('*')
            ? `${path.relative(root, file)} -> inline glob ${token} matches no file`
            : `${path.relative(root, file)} -> inline path ${token} does not resolve`);
        }
      }
    }
  }
  archivePointerErrors(root, errors);
  return { ok: errors.length === 0, errors };
}
