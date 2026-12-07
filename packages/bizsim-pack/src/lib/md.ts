/**
 * Structural reads over an artifact, as fail-closed queries on the grammar parser.
 *
 * The rules live in `docs/architecture/artifact-grammar.md`; the parser lives in
 * `document.ts`. Every helper here fails closed with `GrammarError` on a
 * grammar violation (`G4`, `G8`, `G11`-`G13`, `G15`-`G16`, `G21`) rather than
 * answering from raw text or skipping malformed constructs.
 */
import {
  assertStructuralClean,
  type DocumentTable,
  findSection,
  headerOf,
  parseDocument,
  type ParsedDocument,
  splitRow,
  tableOf,
} from './document.ts'
import { asText } from './value.ts'

export { splitRow }

function docOf(text: unknown): ParsedDocument {
  const doc = parseDocument(text)
  assertStructuralClean(doc)
  return doc
}

/** True when a real section with that name exists outside fenced code. */
export function hasSection(text: unknown, heading: unknown): boolean {
  const name = asText(heading).replace(/^#+\s*/, '').trim()
  if (name === '') return false
  return Boolean(findSection(docOf(text), name))
}

/** True when `needle` occurs on a line outside fenced code. */
export function hasLine(text: unknown, needle: unknown): boolean {
  const target = asText(needle).toLowerCase()
  if (target === '') return false
  const doc = docOf(text)
  return doc.visible.some((line, index) => !doc.fences[index] && line.toLowerCase().includes(target))
}

/** Unfenced body of one section, or null when the section is absent. */
export function sectionBody(text: unknown, heading: unknown): string | null {
  const doc = docOf(text)
  const section = findSection(doc, heading)
  if (!section) return null
  return doc.visible
    .slice(section.bodyStart, section.bodyEnd)
    .filter((_, offset) => !doc.fences[section.bodyStart + offset])
    .join('\n')
    .trim()
}

/** A line carries a word/number (Latin or CJK), not just Markdown punctuation. */
const SUBSTANTIVE = /[A-Za-z0-9\u00c0-\u024f\u4e00-\u9fff]/
const HTML_COMMENT = /^<!--[\s\S]*-->$/

/**
 * A required section's content: unfenced lines that carry data — prose, list items, or
 * table data rows. Blank lines, headings, table delimiters, and a table's header row are
 * structure, not content (BUG-120..124).
 */
export function sectionContentLines(text: unknown, heading: unknown): string[] {
  const doc = docOf(text)
  const section = findSection(doc, heading)
  if (!section) return []
  const lines: string[] = []
  let inTable = false
  for (let i = section.bodyStart; i < section.bodyEnd; i += 1) {
    if (doc.fences[i]) { inTable = false; continue }
    const line = (doc.visible[i] ?? '').trim()
    if (line === '' || /^#{1,6}\s/.test(line) || HTML_COMMENT.test(line)) { inTable = false; continue }
    if (!line.startsWith('|')) {
      inTable = false
      if (SUBSTANTIVE.test(line)) lines.push(line)
      continue
    }
    const cells = splitRow(line).map(cell => cell.trim())
    if (cells.every(cell => cell === '' || /^:?-{3,}:?$/.test(cell))) continue
    if (!inTable) { inTable = true; continue } // the table's header row
    if (cells.some(cell => SUBSTANTIVE.test(cell))) lines.push(line)
  }
  return lines
}

/** True when a required section carries content, not just structure. */
export function hasSectionContent(text: unknown, heading: unknown): boolean {
  return sectionContentLines(text, heading).length > 0
}

/** The one table under a section, or null. */
export function sectionTable(text: unknown, heading: unknown): DocumentTable | null {
  const doc = docOf(text)
  return tableOf(findSection(doc, heading))
}

/**
 * Value of a document-header key (`- key: value`, `* key: value`, or top-level
 * `key: value` before the first section, outside fences). Throws `G15` on
 * case-folded duplicates and `G16` if the key was placed inside a section body.
 */
export function topHeaderValue(text: unknown, key: unknown): string | null {
  return headerOf(docOf(text), key)
}

/** Document-header key lookup (unified with `topHeaderValue` under G14-G16). */
export function headerValue(text: unknown, key: unknown): string | null {
  return headerOf(docOf(text), key)
}

/**
 * The normalized `validation_verdict` header value (`pass` | `fail` |
 * `human_review_required`), or null when absent. The one reader every consumer
 * uses, so the underscore in `human_review_required` is never truncated.
 */
export function validationVerdict(text: unknown): string | null {
  const raw = headerValue(text, 'validation_verdict')
  return raw ? (raw.split(/\s+/)[0] ?? '').toLowerCase() : null
}

export function columnIndex(headers: readonly string[], ...needles: readonly string[]): number {
  return headers.findIndex(header => needles.every(needle => header.includes(needle)))
}
