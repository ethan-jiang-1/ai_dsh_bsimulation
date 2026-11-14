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

const SCAN_DIR = 'packages/bizsim-pack/src/lib';

/** Only the grammar parser and its query wrapper implement Markdown lexing. */
export const CHANNEL_FILES = new Set([
  'packages/bizsim-pack/src/lib/document.mjs',
  'packages/bizsim-pack/src/lib/md.mjs',
]);

/** A structural re-derivation no module outside the grammar channel may contain. */
export const PATTERNS = [
  { id: 'table-row scan', re: /\.startsWith\(['"`]\|['"`]\)|\.split\(['"`]\|['"`]\)/ },
  { id: 'heading scan', re: /\/\^#\{1,6\}\\s|\/\^##\\s/ },
  { id: 'key-line scan', re: /\/\^(?:\\s\*)?-\??\\s\*\([^)]+\):\\s\*\(\.\*\)/ },
  { id: 'verdict regex', re: /validation_verdict:\\s\*/i },
  { id: 'structural has()', re: /\bhas\([^,]+,\s*['"`](##\s|-\s|\|\s)/ },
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
  return collectMjsFiles(path.join(root, SCAN_DIR), root)
    .filter((rel) => !CHANNEL_FILES.has(rel));
}

/** Structural re-derivations in one module source, excluding its allowlist. */
export function violationsIn(source, rel, allow = ALLOW) {
  const allowed = new Set((allow[rel] ?? []).map((entry) => entry.id));
  const out = [];
  for (const { id, re } of PATTERNS) {
    if (allowed.has(id)) continue;
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const pattern = new RegExp(re.source, flags);
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const line = source.slice(0, match.index).split('\n').length;
      out.push(`${rel}:${line}: ${id} — read it through document.mjs (${match[0].slice(0, 40)})`);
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
