/**
 * Structural reads over an artifact, as queries on the grammar parser.
 *
 * The rules live in `docs/design/85-artifact-grammar.md`; the parser lives in
 * `document.mjs`. These helpers keep their historical signatures so every gate
 * reads through one parser, and they fail the read on a grammar violation
 * instead of answering from raw text.
 *
 * `has()` is deliberately not a structural predicate: it is a case-insensitive
 * substring over the whole document, for prose or value checks only. A heading,
 * a table, or a key line is read with `hasSection`/`sectionTable`/
 * `topHeaderValue`, never with `has('## ...')`.
 */
import { parseDocument, findSection, tableOf, keyOf, grammarIssue, GrammarError, splitRow } from './document.mjs';

export { splitRow };

function docOf(text) {
  const doc = parseDocument(text);
  const issue = grammarIssue(doc);
  if (issue) throw new GrammarError(issue.rule, issue.message);
  return doc;
}

/** Prose/value containment only; never a structural read. */
export function has(text, needle) {
  return String(text ?? '').toLowerCase().includes(String(needle ?? '').toLowerCase());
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

/** Body of one section, or null when the section is absent. */
export function sectionBody(text, heading) {
  const doc = docOf(text);
  const section = findSection(doc, heading);
  if (!section) return null;
  return doc.lines.slice(section.bodyStart, section.bodyEnd).join('\n').trim();
}

/** The one table under a section, or null. */
export function sectionTable(text, heading) {
  const doc = docOf(text);
  return tableOf(findSection(doc, heading));
}

/**
 * Value of a `- key: value` line in the document header — before the first
 * section and outside fenced code. A section body cannot supply a top field.
 */
export function topHeaderValue(text, key) {
  const doc = docOf(text);
  const issue = doc.headerIssues[0];
  if (issue) throw new GrammarError(issue.rule, issue.message);
  return doc.header.get(String(key ?? '').toLowerCase()) ?? null;
}

/** Value of the first `- key: value` line outside fences, case-insensitive. */
export function headerValue(text, key) {
  return keyOf(docOf(text), key);
}

export function columnIndex(headers, ...needles) {
  return headers.findIndex((header) => needles.every((needle) => header.includes(needle)));
}
