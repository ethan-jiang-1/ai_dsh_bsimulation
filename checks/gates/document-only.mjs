/**
 * The gates read artifacts through the grammar (docs/design/85-artifact-grammar.md).
 * A gate that re-derives a heading, a table row, or a key line from raw text is
 * the defect pattern the grammar exists to retire: it fails at the next
 * construction the ad-hoc scanner did not imagine.
 *
 * This gate scans `src/lib/gates/*.mjs` for those re-derivations. Iterating a
 * section body's lines for content is allowed — the grammar already scoped it;
 * re-deciding *structure* is what fails.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCAN_DIR = 'packages/bizsim-pack/src/lib/gates';

/** A structural re-derivation a gate must not contain. */
export const PATTERNS = [
  { id: 'table-row scan', re: /startsWith\(['"]\|['"]\)|split\(['"]\|['"]\)/ },
  { id: 'heading scan', re: /\/\^#{1,6}\\s/ },
  { id: 'key-line scan', re: /\/\^\s\*-\?\\s\*\(\[a-z_\]|exec\(line\.trim\(\)\).*:\s\*\(\.\*\)/i },
  { id: 'structural has()', re: /\bhas\([^,]+,\s*['"`](##\s|-\s|\|\s)/ },
];

/** Reviewed exceptions. Add one only with a reason; the review asks for it. */
export const ALLOW = {
  // 'gates/x.mjs': [{ id: 'table-row scan', reason: '...' }],
};

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Structural re-derivations in one gate source, excluding its allowlist. */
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
  const dir = path.join(root, SCAN_DIR);
  if (!fs.existsSync(dir)) return { ok: true, errors: [] };
  const errors = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith('.mjs')) continue;
    const rel = `${SCAN_DIR}/${name}`;
    errors.push(...violationsIn(fs.readFileSync(path.join(dir, name), 'utf8'), rel));
  }
  return { ok: errors.length === 0, errors };
}

export { escape };
