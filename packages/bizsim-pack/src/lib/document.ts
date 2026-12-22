/**
 * The artifact grammar: one parser for every document a gate reads.
 *
 * Norm: docs/architecture/artifact-grammar.md (rules G1-G21). G17-G20 are executed
 * by `paths.ts` and `write.ts`, using the shared `RULE` and `GrammarError`
 * definitions exported here. Every public structural query fails closed with
 * `GrammarError` on a grammar violation (never silently skips).
 */
import { asText } from './value.ts'

export const RULE = Object.freeze({
  ENCODING: 'G1',
  EOL: 'G2',
  BLOCK: 'G3',
  FENCE: 'G4',
  HEADING: 'G5',
  SECTION: 'G6',
  NORMALIZE: 'G7',
  DUPLICATE: 'G8',
  FENCED: 'G9',
  TABLE: 'G10',
  WIDTH: 'G11',
  DELIMITER: 'G12',
  ONE_TABLE: 'G13',
  KEY: 'G14',
  KEY_CASE: 'G15',
  KEY_SCOPE: 'G16',
  CONTAINMENT: 'G17',
  SYMLINK: 'G18',
  ATOMIC: 'G19',
  TRANSACTION: 'G20',
  COMMENT: 'G21',
})

export type GrammarRule = (typeof RULE)[keyof typeof RULE]

export interface StructureIssue {
  readonly rule: GrammarRule
  readonly message: string
}

export interface HeaderIssue extends StructureIssue {
  readonly key: string
  readonly strict: boolean
}

export interface HeaderKeyEntry {
  readonly key: string
  readonly value: string
  readonly line: number
  readonly strict: boolean
}

export interface DocumentTable {
  readonly headers: string[]
  readonly data: string[][]
  readonly startLine: number
  readonly endLine: number
}

export interface DocumentSection {
  readonly level: number
  readonly name: string
  readonly normalized: string
  readonly start: number
  end: number
  readonly bodyStart: number
  bodyEnd: number
  parent: string | null
  readonly tables: DocumentTable[]
  readonly tableIssues: StructureIssue[]
  ambiguous: boolean
  ambiguousIssue: StructureIssue | null
  flatAmbiguous: boolean
}

export interface ParsedDocument {
  readonly lines: string[]
  readonly visible: string[]
  readonly fences: boolean[]
  readonly comments: boolean[]
  readonly issues: StructureIssue[]
  readonly sections: DocumentSection[]
  readonly byName: Map<string, DocumentSection>
  readonly documentTables: DocumentTable[]
  readonly documentTableIssues: StructureIssue[]
  readonly header: Map<string, string>
  readonly headerKeys: HeaderKeyEntry[]
  readonly headerIssues: HeaderIssue[]
  readonly title: string | null
}

export interface KeyLineRow {
  readonly key: string
  readonly value: string
  readonly section: string | null
}

export interface LabeledLineRow {
  readonly label: string
  readonly value: string
  readonly section: string | null
}

export interface TableRowEntry {
  readonly section: string | null
  readonly cells: string[]
}

interface HeadingRecord {
  readonly level: number
  readonly start: number
  readonly name: string
}

interface OpenFenceState {
  readonly char: string
  readonly length: number
  readonly index: number
}

/**
 * G10/G21: the exclusive end of an inline backtick code span that starts at
 * `start`. A run of N backticks opens the span and the next run of exactly N
 * closes it; an unclosed span returns -1 and stays literal text.
 */
function inlineCodeEnd(line: string, start: number): number {
  if (isEscapedBacktick(line, start)) return -1
  let run = 1
  while (line[start + run] === '`') run += 1
  let pos = start + run
  while (pos < line.length) {
    if (line[pos] !== '`') {
      pos += 1
      continue
    }
    let end = pos + 1
    while (line[end] === '`') end += 1
    if (end - pos === run) return end
    pos = end
  }
  return -1
}

function isEscapedBacktick(text: string, index: number): boolean {
  let slashes = 0
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) slashes += 1
  return slashes % 2 === 1
}

function backtickRunEnd(text: string, start: number): number {
  let end = start + 1
  while (text[end] === '`') end += 1
  return end
}

/**
 * G21: the first `-->` outside an inline backtick code span. A span that opens
 * before the close hides it; an unclosed span leaves the close literal, matching
 * the old behavior for malformed input.
 */
function commentClose(line: string): number {
  let offset = 0
  while (offset < line.length) {
    const tick = line.indexOf('`', offset)
    const end = line.indexOf('-->', offset)
    if (tick >= 0 && (end < 0 || tick < end)) {
      const spanEnd = inlineCodeEnd(line, tick)
      if (spanEnd < 0) {
        offset = backtickRunEnd(line, tick)
        continue
      }
      offset = spanEnd
      continue
    }
    return end
  }
  return -1
}

/** G10: split a table row on unescaped pipes, dropping the outer edges. */
export function splitRow(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let trimmed = line.trim()
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1)
  // G10: the trailing pipe is the table edge unless an odd run of backslashes
  // escapes it.
  if (trimmed.endsWith('|')) {
    let slashes = 0
    for (let back = trimmed.length - 2; back >= 0 && trimmed[back] === '\\'; back -= 1) slashes += 1
    if (slashes % 2 === 0) trimmed = trimmed.slice(0, -1)
  }
  for (let index = 0; index < trimmed.length; index += 1) {
    const ch = trimmed[index] ?? ''
    if (ch === '`') {
      // An inline code span hides a pipe: append the whole span and skip it.
      const end = inlineCodeEnd(trimmed, index)
      if (end >= 0) {
        current += trimmed.slice(index, end)
        index = end - 1
        continue
      }
    }
    if (ch === '\\') {
      let slashes = 0
      while (trimmed[index] === '\\') {
        slashes += 1
        current += '\\'
        index += 1
      }
      if (trimmed[index] === '|') {
        if (slashes % 2 === 1) {
          current += '|'
          index += 1
        } else {
          cells.push(current.trim())
          current = ''
          index += 1
        }
      }
      index -= 1
      continue
    }
    if (ch === '|') {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  cells.push(current.trim())
  return cells
}

export class GrammarError extends Error {
  readonly rule: string

  constructor(rule: string, message: string) {
    super(`${rule}: ${message}`)
    this.name = 'GrammarError'
    this.rule = rule
  }
}

/** G1/G2: strip a BOM and normalise every line ending to LF. */
export function normalizeLines(text: unknown): string[] {
  const raw = asText(text).replace(/^\uFEFF/, '')
  return raw.split(/\r\n|\r|\n/)
}

export function normalizeHeading(name: unknown): string {
  return asText(name).replace(/^#+\s*/, '').trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * Strip HTML comments from one top-level line, hiding comment markers inside
 * inline backtick code spans. Returns the visible text, whether any comment
 * marker was touched, and whether a comment is left open at the end of the line.
 */
function stripComments(line: string): { text: string; touched: boolean; open: boolean } {
  let rest = line
  let text = ''
  let touched = false
  let open = false
  while (rest !== '') {
    if (!open) {
      const tick = rest.indexOf('`')
      const start = rest.indexOf('<!--')
      if (tick >= 0 && (start < 0 || tick < start)) {
        // An inline code span hides its content from comment detection.
        text += rest.slice(0, tick)
        const end = inlineCodeEnd(rest, tick)
        if (end < 0) {
          const runEnd = backtickRunEnd(rest, tick)
          text += rest.slice(tick, runEnd)
          rest = rest.slice(runEnd)
        } else {
          text += rest.slice(tick, end)
          rest = rest.slice(end)
        }
        continue
      }
      if (start < 0) {
        text += rest
        rest = ''
        continue
      }
      text += rest.slice(0, start)
      rest = rest.slice(start + 4)
      open = true
      touched = true
      continue
    }
    const end = commentClose(rest)
    touched = true
    if (end < 0) {
      rest = ''
    } else {
      rest = rest.slice(end + 3)
      open = false
    }
  }
  return { text, touched, open }
}

/**
 * One pass over the lines that resolves the mutual precedence between fences and
 * comments: a fence marker inside an HTML comment is comment content (never G4),
 * an `<!--` inside a fence is literal text (never G21), and an inline backtick
 * code span hides its `<!--`/`-->` from comment detection.
 *
 * Exported so a caller that must find a marker in *structure* (never in a fence,
 * a comment body, or an inline-code mention) reads the same classification the
 * parser uses instead of re-implementing the quoting rules.
 */
export function scanStructure(lines: readonly string[]): {
  fences: boolean[]
  comments: boolean[]
  visible: string[]
  issues: StructureIssue[]
} {
  const fences = new Array<boolean>(lines.length).fill(false)
  const comments = new Array<boolean>(lines.length).fill(false)
  const visible = new Array<string>(lines.length).fill('')
  const issues: StructureIssue[] = []
  let openFence: OpenFenceState | null = null
  let inComment = false
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    if (openFence !== null) {
      const match = line.match(/^\s*(`{3,}|~{3,})([ \t]*)$/)
      const closing = match?.[1]
      if (closing && closing[0] === openFence.char && closing.length >= openFence.length) {
        openFence = null
      }
      fences[index] = true
      visible[index] = line
      continue
    }
    if (inComment) {
      comments[index] = true
      const end = commentClose(line)
      if (end < 0) {
        visible[index] = ''
      } else {
        const tail = stripComments(line.slice(end + 3))
        inComment = tail.open
        const tailFence = !inComment ? tail.text.match(/^\s*(?:(`{3,})([^`]*)|(~{3,})(.*))$/) : null
        if (tailFence) {
          const fence = tailFence[1] ?? tailFence[3] ?? ''
          openFence = { char: fence[0] ?? '`', length: fence.length, index }
          fences[index] = true
          visible[index] = tail.text
        } else {
          visible[index] = tail.text
        }
      }
      continue
    }
    const match = line.match(/^\s*(?:(`{3,})([^`]*)|(~{3,})(.*))$/)
    if (match) {
      const fence = match[1] ?? match[3] ?? ''
      openFence = { char: fence[0] ?? '`', length: fence.length, index }
      fences[index] = true
      visible[index] = line
      continue
    }
    const stripped = stripComments(line)
    if (stripped.touched && !stripped.open) {
      const tailFence = stripped.text.match(/^\s*(?:(`{3,})([^`]*)|(~{3,})(.*))$/)
      if (tailFence) {
        const fence = tailFence[1] ?? tailFence[3] ?? ''
        openFence = { char: fence[0] ?? '`', length: fence.length, index }
        fences[index] = true
      }
    }
    visible[index] = stripped.text
    if (stripped.touched) comments[index] = true
    if (stripped.open) inComment = true
  }
  if (openFence !== null) {
    issues.push({ rule: RULE.FENCE, message: `fence opened at line ${openFence.index + 1} is never closed` })
  }
  if (inComment) {
    issues.push({ rule: RULE.COMMENT, message: 'an HTML comment is never closed' })
  }
  return { fences, comments, visible, issues }
}

/** G4/G9: mark fence markers and fenced content. An unclosed fence is an issue. */
export function scanFences(lines: readonly string[]): { flags: boolean[]; issues: StructureIssue[] } {
  const structure = scanStructure(lines)
  return { flags: structure.fences, issues: structure.issues.filter(issue => issue.rule === RULE.FENCE) }
}

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/
const DELIMITER = /^\s*\|?[\s:|-]+\|?\s*$/
const DELIMITER_CELL = /^:?-+:?$/
const KEY_LINE = /^\s*[-*]\s+([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/
const HEADER_KEY_LINE = /^\s*(?:[-*]\s+)?([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/
const LABELED_LINE = /^\s*[-*]\s+([^:：]+)[:：]\s*(.*)$/
const BARE_PLACEHOLDER = new RegExp(
  `^(?:${[
    '<[^>]*>', 'tbd', 'todo', 'tba', 'pending', 'n\\/a', 'as\\s+needed', 'not\\s+set', 'placeholder',
    '\\.\\.\\.', '-', '—', '–', '待定', '待补充', '待填写', '待确认', '待完善', '待定稿', '待补',
    '未填写', '未定', '占位', '占位符',
  ].join('|')})$`,
  'i',
)
const TRAILING_PLACEHOLDER_PUNCT = /[.!?;,。！？；，…]+$/g

/**
 * Single-owner bilingual placeholder detector for gate fields, table cells, and
 * sections. Matches empty values, angle-bracket stubs, dashes/ellipses, or bare
 * English/Chinese placeholder tokens (with optional trailing punctuation)
 * without rejecting concrete prose that merely uses words like "pending" or
 * "as needed".
 */
const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g

export function isPlaceholderText(value: unknown): boolean {
  const trimmed = asText(value).replace(ZERO_WIDTH_RE, '').trim()
  if (trimmed === '') return true
  if (BARE_PLACEHOLDER.test(trimmed)) return true
  const unbulleted = trimmed.replace(/^[-*]\s+/, '').trim()
  const normalized = unbulleted.replace(TRAILING_PLACEHOLDER_PUNCT, '').trim()
  return normalized === '' || BARE_PLACEHOLDER.test(normalized)
}

/**
 * True when a whole section body carries nothing but placeholders: every
 * non-empty line is a bare `TBD`/`TODO`/`...`, or the body is only a table
 * (prose where prose is required). The single-line predicate is not enough:
 * a required prose section can be "filled" with a list of placeholders.
 */
export function isPlaceholderBlock(value: unknown, options: { readonly allowTable?: boolean | undefined } = {}): boolean {
  const lines = asText(value).split('\n').map(line => line.trim()).filter(line => line !== '')
  if (lines.length === 0) return true
  // A table is data in a table-shaped section (a readiness summary) and a
  // placeholder in a prose section (an objective).
  if (options.allowTable !== true && lines.every(line => isTableLine(line))) return true
  const narrative = lines.filter(line => !isTableLine(line))
  if (narrative.length === 0) return false
  return narrative.every(line => isPlaceholderText(line))
}

function isTableLine(line: string): boolean {
  return line.trim().startsWith('|')
}

function assertDocClean(doc: ParsedDocument): void {
  const issue = doc.issues[0]
  if (issue) throw new GrammarError(issue.rule, issue.message)
}

function assertSectionClean(section: DocumentSection): void {
  if (section.ambiguous) {
    const issue = section.ambiguousIssue ?? { rule: RULE.DUPLICATE, message: `heading "${section.name}" appears more than once at the same level` }
    throw new GrammarError(issue.rule, issue.message)
  }
}

/**
 * A single-line text that a Markdown block parser would read as structure
 * (ATX heading, HTML comment, fence, or a four-space indent) rather than text.
 * The grammar owner answers this question; callers must not re-derive it.
 */
export function startsAsBlockStructure(text: unknown): boolean {
  const value = String(text)
  return /^[ \t]{4,}/.test(value) || /^#{1,6}\s/.test(value) || /^<!--/.test(value) || /^```/.test(value)
}

export function assertStructuralClean(doc: ParsedDocument): void {
  assertDocClean(doc)
  const headerIssue = doc.headerIssues.find(issue => issue.strict)
  if (headerIssue) throw new GrammarError(headerIssue.rule, headerIssue.message)
  const firstDocTableIssue = doc.documentTableIssues[0]
  if (firstDocTableIssue) {
    throw new GrammarError(firstDocTableIssue.rule, firstDocTableIssue.message)
  }
  for (const section of doc.sections) {
    assertSectionClean(section)
    const firstTableIssue = section.tableIssues[0]
    if (firstTableIssue) {
      throw new GrammarError(firstTableIssue.rule, firstTableIssue.message)
    }
  }
}

function recordHeaderKey(
  line: string,
  index: number,
  key: string,
  value: string,
  header: Map<string, string>,
  headerKeys: HeaderKeyEntry[],
  headerIssues: HeaderIssue[],
): void {
  const strict = KEY_LINE.test(line) || key.includes('_') || key.includes('-')
  if (header.has(key)) {
    const priorStrict = headerKeys.some(entry => entry.key === key && entry.strict)
    headerIssues.push({
      rule: RULE.KEY_CASE,
      key,
      strict: strict || priorStrict,
      message: `document header repeats "${key}"`,
    })
  } else {
    header.set(key, value)
    headerKeys.push({ key, value, line: index, strict })
  }
}

function wireSectionHierarchy(
  sections: DocumentSection[],
  byName: Map<string, DocumentSection>,
  headings: readonly HeadingRecord[],
): void {
  // G6: a section body ends at the next heading of level <= its own; a level-1
  // heading is a boundary even though it is not a section.
  const ordered = [...headings].sort((left, right) => left.start - right.start)
  for (const section of sections) {
    const next = ordered.find(heading => heading.start > section.start && heading.level <= section.level)
    if (next) {
      section.end = next.start
      section.bodyEnd = next.start
    }
    let parent: HeadingRecord | null = null
    for (const heading of ordered) {
      if (heading.start >= section.start) break
      if (heading.level < section.level) parent = heading
    }
    section.parent = parent ? (parent.level === 1 ? `title:${parent.start}` : normalizeHeading(parent.name)) : null
  }
  // G8: duplicate sibling headings are ambiguous; cross-parent duplicates are ambiguous on flat lookup.
  const seen = new Map<string, DocumentSection>()
  for (const section of sections) {
    const key = `${section.parent ?? ''}|${section.level}|${section.normalized}`
    const first = seen.get(key)
    if (first) {
      const message = `heading "${section.name}" appears more than once at the same level`
      if (!first.ambiguousIssue) first.ambiguousIssue = { rule: RULE.DUPLICATE, message }
      first.ambiguous = true
      section.ambiguous = true
      section.ambiguousIssue = section.ambiguousIssue ?? { rule: RULE.DUPLICATE, message }
    } else {
      seen.set(key, section)
    }
    const existingByName = byName.get(section.normalized)
    if (!existingByName) {
      byName.set(section.normalized, section)
    } else {
      existingByName.flatAmbiguous = true
      section.flatAmbiguous = true
    }
  }
}

function parseTablesPass(
  lines: readonly string[],
  flags: readonly boolean[],
  visible: readonly string[],
  sections: readonly DocumentSection[],
  documentTables: DocumentTable[],
  documentTableIssues: StructureIssue[],
): void {
  const sectionOfLine = (line: number): DocumentSection | null => sectionAt({ sections }, line)
  for (let index = 0; index < lines.length; index += 1) {
    if (flags[index] || !isTableLine(visible[index] ?? '')) continue
    if (index > 0 && isTableLine(visible[index - 1] ?? '') && !flags[index - 1]) continue
    const start = index
    const rows: string[] = []
    while (index < lines.length && !flags[index] && isTableLine(visible[index] ?? '')) {
      rows.push((visible[index] ?? '').trim())
      index += 1
    }
    const section = sectionOfLine(start)
    const cells = rows.map(row => splitRow(row))
    const targetIssues = section ? section.tableIssues : documentTableIssues
    const label = section ? `"${section.name}"` : 'document header'
    const delimiterCells = cells[1]
    const delimiterRow = rows[1] ?? ''
    if (
      cells.length < 2
      || !delimiterCells
      || !DELIMITER.test(delimiterRow)
      || !delimiterCells.every(cell => DELIMITER_CELL.test(cell.trim()))
    ) {
      targetIssues.push({ rule: RULE.DELIMITER, message: `table under ${label} has no delimiter row` })
      continue
    }
    const headerCells = cells[0] ?? []
    const width = headerCells.length
    for (let row = 1; row < cells.length; row += 1) {
      const rowCells = cells[row] ?? []
      if (rowCells.length !== width) {
        const rowLabel = row === 1 ? 'delimiter row' : `row ${row - 1}`
        targetIssues.push({ rule: RULE.WIDTH, message: `table under ${label} ${rowLabel} has ${rowCells.length} cells, header has ${width}` })
      }
    }
    const table: DocumentTable = {
      headers: headerCells.map(cell => cell.toLowerCase()),
      data: cells.slice(2),
      startLine: start,
      endLine: index,
    }
    if (section) {
      if (section.tables.length > 0) {
        section.tableIssues.push({ rule: RULE.ONE_TABLE, message: `section "${section.name}" holds more than one table` })
      }
      section.tables.push(table)
    } else {
      if (documentTables.length > 0) {
        documentTableIssues.push({ rule: RULE.ONE_TABLE, message: 'document header holds more than one table' })
      }
      documentTables.push(table)
    }
  }
}

/**
 * Parse a document into blocks, sections, tables, and keys. Never throws: the
 * query functions fail closed on `issues`, keeping `parseDocument` usable by
 * diagnostics and corpus inspection.
 */
export function parseDocument(text: unknown): ParsedDocument {
  const lines = normalizeLines(text)
  const structure = scanStructure(lines)
  const flags = structure.fences
  const visible = structure.visible
  const issues = structure.issues

  const sections: DocumentSection[] = []
  const byName = new Map<string, DocumentSection>()
  const headings: HeadingRecord[] = []
  let title: string | null = null

  for (let index = 0; index < lines.length; index += 1) {
    if (flags[index]) continue
    const match = (visible[index] ?? '').match(HEADING)
    if (!match) continue
    const level = (match[1] ?? '').length
    const name = (match[2] ?? '').trim()
    headings.push({ level, start: index, name })
    if (level === 1) {
      if (title === null) title = name
      continue
    }
    sections.push({
      level,
      name,
      normalized: normalizeHeading(name),
      start: index,
      end: lines.length,
      bodyStart: index + 1,
      bodyEnd: lines.length,
      parent: null,
      tables: [],
      tableIssues: [],
      ambiguous: false,
      ambiguousIssue: null,
      flatAmbiguous: false,
    })
  }

  wireSectionHierarchy(sections, byName, headings)

  const documentTables: DocumentTable[] = []
  const documentTableIssues: StructureIssue[] = []
  // G10-G13: tables, scoped to their section or document header.
  parseTablesPass(lines, flags, visible, sections, documentTables, documentTableIssues)

  // G14-G16: key lines. The document header (before the first section) accepts
  // both `- key: value` and top-level `key: value`, case-folded under one scope.
  const firstSectionStart = sections.reduce((first, section) => Math.min(first, section.start), lines.length)
  const header = new Map<string, string>()
  const headerKeys: HeaderKeyEntry[] = []
  const headerIssues: HeaderIssue[] = []
  for (let index = 0; index < firstSectionStart; index += 1) {
    if (flags[index]) continue
    const line = visible[index] ?? ''
    const match = line.match(HEADER_KEY_LINE)
    if (!match) continue
    const key = (match[1] ?? '').toLowerCase()
    recordHeaderKey(line, index, key, (match[2] ?? '').trim(), header, headerKeys, headerIssues)
  }

  return {
    lines,
    visible,
    fences: flags,
    comments: structure.comments,
    issues,
    sections,
    byName,
    documentTables,
    documentTableIssues,
    header,
    headerKeys,
    headerIssues,
    title,
  }
}

/**
 * The innermost section containing a line. A table under a ### subsection
 * belongs to that subsection, not to its parent.
 */
export function sectionAt(doc: { readonly sections: readonly DocumentSection[] }, line: number): DocumentSection | null {
  return doc.sections
    .filter(section => line > section.start && line < section.end)
    .sort((a, b) => b.start - a.start)[0] ?? null
}

/**
 * Every table row in the document, with the section that owns it. Fails closed
 * on G4, G8, and G11-G13/G15 across both sectionless and sectioned tables.
 */
export function tableRows(doc: ParsedDocument): TableRowEntry[] {
  assertStructuralClean(doc)
  const rows: TableRowEntry[] = []
  for (const table of doc.documentTables) {
    for (const cells of table.data) rows.push({ section: null, cells })
  }
  for (const section of doc.sections) {
    for (const table of section.tables) {
      for (const cells of table.data) rows.push({ section: section.normalized, cells })
    }
  }
  return rows
}

/**
 * Rows of every table whose first cell matches `id`, with trimmed cells. Fails
 * closed on any grammar violation in the document's tables or headings.
 */
/** The register table: the one whose header names `d-id`, else the first table. */
export function registerTable(doc: ParsedDocument): DocumentTable | null {
  const tables = [...doc.documentTables, ...doc.sections.flatMap(section => section.tables)]
  return tables.find(table => table.headers.some(header => header.trim().toLowerCase() === 'd-id'))
    ?? tables[0]
    ?? null
}

/** The zero-based index of the first header named in `names`, or -1. */
export function registerColumn(headers: readonly string[], ...names: readonly string[]): number {
  for (const name of names) {
    const index = headers.indexOf(name)
    if (index >= 0) return index
  }
  return -1
}

export function registerRows(doc: ParsedDocument, id: RegExp): string[][] {
  return tableRows(doc)
    .map(({ cells }) => cells.map(cell => cell.trim()))
    .filter(cells => id.test((cells[0] ?? '').trim()))
}

function scanScopedLines<T>(
  doc: ParsedDocument,
  pattern: RegExp,
  duplicatePrefix: string,
  buildRow: (rawKey: string, value: string, scope: string | null) => { folded: string; row: T },
): T[] {
  assertStructuralClean(doc)
  const rows: T[] = []
  const seen = new Set<string>()
  for (let index = 0; index < doc.visible.length; index += 1) {
    if (doc.fences[index]) continue
    const match = (doc.visible[index] ?? '').match(pattern)
    if (!match) continue
    const section = sectionAt(doc, index)
    const scope = section ? section.normalized : null
    const { folded, row } = buildRow(match[1] ?? '', (match[2] ?? '').trim(), scope)
    const scopeKey = `${scope ?? ''}|${folded}`
    if (seen.has(scopeKey)) {
      throw new GrammarError(RULE.KEY_CASE, `scope "${scope ?? 'document header'}" repeats ${duplicatePrefix}"${folded}"`)
    }
    seen.add(scopeKey)
    rows.push(row)
  }
  return rows
}

/** Every `- key: value` line outside fences, with its scope (null = document header). */
export function keyLines(doc: ParsedDocument): KeyLineRow[] {
  return scanScopedLines(doc, KEY_LINE, '', (rawKey, value, scope) => {
    const folded = rawKey.trim().toLowerCase()
    return { folded, row: { key: folded, value, section: scope } }
  })
}

/** Every `- Label: value` bullet line outside fences (allowing multi-word labels). */
export function labeledLines(doc: ParsedDocument): LabeledLineRow[] {
  return scanScopedLines(doc, LABELED_LINE, 'label ', (rawLabel, value, scope) => {
    const label = rawLabel.trim()
    const folded = label.replace(/\s+/g, ' ').toLowerCase()
    return { folded, row: { label, value, section: scope } }
  })
}

/** Unfenced document text, failing closed on structural grammar errors. */
export function unfencedText(doc: ParsedDocument): string {
  assertStructuralClean(doc)
  return doc.visible.filter((_, index) => !doc.fences[index]).join('\n')
}

/** G4/G8: the section, or null; an unclosed fence or ambiguous name throws. */
export function findSection(doc: ParsedDocument, heading: unknown): DocumentSection | null {
  assertStructuralClean(doc)
  const raw = asText(heading).trim()
  const explicit = raw.match(/^(#{1,6})\s+/)
  const level = explicit?.[1] ? explicit[1].length : 2
  const name = normalizeHeading(raw)
  const section = doc.sections.find(candidate => candidate.level === level && candidate.normalized === name)
  if (!section) {
    // A generic lookup still surfaces a cross-parent duplicate at another level;
    // an unambiguous deeper heading is simply not the required section.
    const fallback = doc.byName.get(name)
    if (fallback) {
      assertSectionClean(fallback)
      if (fallback.flatAmbiguous) {
        throw new GrammarError(RULE.DUPLICATE, `heading "${fallback.name}" appears under multiple parent sections`)
      }
    }
    return null
  }
  assertSectionClean(section)
  if (section.flatAmbiguous) {
    throw new GrammarError(RULE.DUPLICATE, `heading "${section.name}" appears under multiple parent sections`)
  }
  return section
}

/** G10/G11/G12/G13: the one table of a section, or null. */
export function tableOf(section: DocumentSection | null | undefined): DocumentTable | null {
  if (!section) return null
  return section.tables[0] ?? null
}

/** G14/G15/G16: document-header key lookup; fails on duplicates or misplaced body keys. */
export function headerOf(doc: ParsedDocument, key: unknown): string | null {
  assertStructuralClean(doc)
  const wanted = asText(key).toLowerCase()
  const keyIssue = doc.headerIssues.find(issue => issue.key === wanted)
  if (keyIssue) throw new GrammarError(keyIssue.rule, keyIssue.message)
  const firstHeader = doc.headerKeys.find(entry => entry.key === wanted)
  const firstSectionStart = doc.sections.reduce((first, section) => Math.min(first, section.start), doc.visible.length)
  for (let index = 0; index < doc.visible.length; index += 1) {
    if (doc.fences[index] || index === firstHeader?.line) continue
    if (index < firstSectionStart) continue
    const match = (doc.visible[index] ?? '').match(HEADER_KEY_LINE)
    if (match?.[1]?.toLowerCase() === wanted) {
      const section = sectionAt(doc, index)
      const where = section ? `section "${section.name}"` : 'a section body'
      throw new GrammarError(RULE.KEY_SCOPE, `header key "${wanted}" appears under ${where}, after the first heading`)
    }
  }
  return doc.header.get(wanted) ?? null
}
