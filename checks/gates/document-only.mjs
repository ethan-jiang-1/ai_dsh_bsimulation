/**
 * Runtime case documents are read and written through one artifact channel
 * (CHARTER.md §12, docs/design/85-artifact-grammar.md).
 *
 * Every `.mjs` module under `packages/bizsim-pack/src/lib/` outside the grammar
 * parser/query pair (`document.mjs`, `md.mjs`) is scanned for ad-hoc structural
 * re-derivations (manual pipe-splitting, heading regexes, bullet/verdict key
 * regexes, or retired `has()` needles). Iterating a section body's lines for
 * prose content is allowed — the grammar already scoped it; re-deciding
 * Markdown structure is what fails.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCAN_DIRS = ['packages/bizsim-pack/src/lib', 'packages/bizsim-pack/src/cockpit'];

/** Only the grammar parser and its query wrapper implement Markdown lexing. */
export const CHANNEL_FILES = new Set([
  'packages/bizsim-pack/src/lib/document.mjs',
  'packages/bizsim-pack/src/lib/md.mjs',
]);

/** Storage/bootstrap modules outside active case-document mutation. */
const STORAGE_CHANNEL_FILES = new Set([
  'packages/bizsim-pack/src/lib/write.mjs',
  'packages/bizsim-pack/src/lib/init.mjs',
  'packages/bizsim-pack/src/lib/case-create.mjs',
  'packages/bizsim-pack/src/lib/case-adopt.mjs',
  'packages/bizsim-pack/src/lib/case-archive.mjs',
  'packages/bizsim-pack/src/lib/case-export.mjs',
  'packages/bizsim-pack/src/lib/case-tar.mjs',
  'packages/bizsim-pack/src/lib/run-settings.mjs',
]);

/** A structural re-derivation or uncontained write no module outside the channel may contain. */
export const PATTERNS = [
  {
    id: 'table-row scan',
    re: /\.startsWith\(['"`]\|['"`]\)|\.split\((?:['"`]\|['"`]|\/\\\|\/)\)|\/\^(?:\\s\*)?\\\||new\s+RegExp\(\s*['"`]\^\\\\\||\[0\]\s*===?\s*['"`]\||charAt\(0\)\s*===?\s*['"`]\|/,
  },
  {
    id: 'heading scan',
    re: /\/\^\(?(?: \{0,3\})?#|\.startsWith\(['"`]#|new\s+RegExp\(\s*['"`]\^#+/,
  },
  {
    id: 'fence scan',
    re: /\.startsWith\(['"`](?:```|~~~)|\/\^(?:\\s\*)?\(?[`~]/,
  },
  {
    id: 'key-line scan',
    re: /\/\^(?:\\s\*)?(?:-|\[-\*\])\??(?:\\s\*|\\s\+|\s+)(?:\([^)]+\)|[A-Za-z0-9_-]+):/,
  },
  { id: 'verdict regex', re: /validation_verdict:\\s\*/i },
  { id: 'structural has()', re: /\bhas\([^,]+,\s*['"`](##\s|-\s|\|\s)/ },
  {
    id: 'raw case read',
    // Every read in a gate body, the two cockpit readers, and the pack/receipt
    // readers is a case read: it must go through `caseFiles`/`finalFile`, never
    // a bare fs call.
    only: (rel) => rel.startsWith('packages/bizsim-pack/src/lib/gates/')
      || rel === 'packages/bizsim-pack/src/cockpit/projection.mjs'
      || rel === 'packages/bizsim-pack/src/cockpit/process.mjs'
      || rel === 'packages/bizsim-pack/src/lib/pack.mjs'
      || rel === 'packages/bizsim-pack/src/lib/present-receipt.mjs',
    re: /\bfs\.(?:existsSync|readFileSync|readdirSync)\s*\(/,
  },
  {
    id: 'raw file write',
    re: /\bfs\.(?:promises\.)?(?:writeFileSync|appendFileSync|writeFile|appendFile|createWriteStream|renameSync)\s*\((?![^\n;]*flag:\s*['"`]wx['"`])|\bfsp\.(?:writeFile|appendFile|rename)\s*\(|import\s*\{[^}]*\b(?:writeFileSync|appendFileSync|writeFile|appendFile|createWriteStream|renameSync)\b[^}]*\}\s*from\s*['"](?:node:)?fs/,
    skipFiles: STORAGE_CHANNEL_FILES,
  },
];

/** Reviewed exceptions. Empty by contract (D139). */
export const ALLOW = {};

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function collectMjsFiles(dir, root) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectMjsFiles(full, root));
    else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
  return out.sort();
}

export function scannedFiles(root) {
  const out = [];
  for (const dir of SCAN_DIRS) {
    out.push(...collectMjsFiles(path.join(root, dir), root));
  }
  return out.filter((rel) => !CHANNEL_FILES.has(rel)).sort();
}

/** Structural re-derivations in one module source, excluding its allowlist. */
export function violationsIn(source, rel, allow = ALLOW) {
  const allowed = new Set((allow[rel] ?? []).map((entry) => entry.id));
  const out = [];
  for (const { id, re, skipFiles, only } of PATTERNS) {
    if (allowed.has(id) || skipFiles?.has(rel)) continue;
    if (only && !only(rel)) continue;
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const pattern = new RegExp(re.source, flags);
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const line = source.slice(0, match.index).split('\n').length;
      const hint = id === 'raw case read'
        ? 'read it through caseFiles/finalFile'
        : 'read it through document.mjs';
      out.push(`${rel}:${line}: ${id} — ${hint} (${match[0].slice(0, 40)})`);
      if (match.index === pattern.lastIndex) pattern.lastIndex += 1;
    }
  }
  return out;
}

export function checkDocumentOnly(root) {
  const errors = [];
  for (const rel of scannedFiles(root)) {
    errors.push(...violationsIn(fs.readFileSync(path.join(root, rel), 'utf8'), rel));
  }
  return { ok: errors.length === 0, errors };
}

export { escape };
