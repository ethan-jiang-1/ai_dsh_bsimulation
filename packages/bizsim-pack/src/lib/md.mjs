/**
 * Structural reads over an artifact, as fail-closed queries on the grammar parser.
 *
 * The rules live in `docs/design/85-artifact-grammar.md`; the parser lives in
 * `document.mjs`. Every helper here fails closed with `GrammarError` on a
 * grammar violation (`G4`, `G8`, `G11`-`G13`, `G15`-`G16`) rather than
 * answering from raw text or skipping malformed constructs.
 */
import { parseDocument, findSection, tableOf, headerOf, assertStructuralClean, splitRow } from './document.mjs';

export { splitRow };

function docOf(text) {
  const doc = parseDocument(text);
  assertStructuralClean(doc);
  return doc;
}

/** True when a real section with that name exists outside fenced code. */
export function hasSection(text, heading) {
  const name = String(heading ?? '').replace(/^#+\s*/, '').trim();
  if (name === '') return false;
  return Boolean(findSection(docOf(text), name));
}

/** True when `needle` occurs on a line outside fenced code. */
export function hasLine(text, needle) {
  const target = String(needle ?? '').toLowerCase();
  if (target === '') return false;
  const doc = docOf(text);
  return doc.lines.some((line, index) => !doc.fences[index] && line.toLowerCase().includes(target));
}

/** Unfenced body of one section, or null when the section is absent. */
export function sectionBody(text, heading) {
  const doc = docOf(text);
  const section = findSection(doc, heading);
  if (!section) return null;
  return doc.lines
    .slice(section.bodyStart, section.bodyEnd)
    .filter((_, offset) => !doc.fences[section.bodyStart + offset])
    .join('\n')
    .trim();
}

/**
 * A required section's content: unfenced lines that carry data — prose, list items, or
 * table data rows. Blank lines, headings, table delimiters, and a table's header row are
 * structure, not content (BUG-120..124).
 */
export function sectionContentLines(text, heading) {
  const doc = docOf(text);
  const section = findSection(doc, heading);
  if (!section) return [];
  const lines = [];
  let inTable = false;
  for (let i = section.bodyStart; i < section.bodyEnd; i += 1) {
    if (doc.fences[i]) { inTable = false; continue; }
    const line = String(doc.lines[i]).trim();
    if (line === '' || /^#{1,6}\s/.test(line)) { inTable = false; continue; }
    if (!line.startsWith('|')) { inTable = false; lines.push(line); continue; }
    const cells = splitRow(line).map((cell) => String(cell).trim());
    if (cells.every((cell) => cell === '' || /^:?-{3,}:?$/.test(cell))) continue;
    if (!inTable) { inTable = true; continue; } // the table's header row
    lines.push(line);
  }
  return lines;
}

/** True when a required section carries content, not just structure. */
export function hasSectionContent(text, heading) {
  return sectionContentLines(text, heading).length > 0;
}

/** The one table under a section, or null. */
export function sectionTable(text, heading) {
  const doc = docOf(text);
  return tableOf(findSection(doc, heading));
}

/**
 * Value of a document-header key (`- key: value`, `* key: value`, or top-level
 * `key: value` before the first section, outside fences). Throws `G15` on
 * case-folded duplicates and `G16` if the key was placed inside a section body.
 */
export function topHeaderValue(text, key) {
  return headerOf(docOf(text), key);
}

/** Document-header key lookup (unified with `topHeaderValue` under G14-G16). */
export function headerValue(text, key) {
  return headerOf(docOf(text), key);
}

export function columnIndex(headers, ...needles) {
  return headers.findIndex((header) => needles.every((needle) => header.includes(needle)));
}
