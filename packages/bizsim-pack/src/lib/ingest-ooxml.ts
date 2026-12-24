import path from 'node:path'
import { readZipEntries } from './ingest-zip.ts'
import { asText } from './value.ts'

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: '\'',
  nbsp: ' ',
}

export interface PptxExtractionResult {
  readonly markdown: string
  readonly slideCount: number
}

export interface XlsxExtractionResult {
  readonly markdown: string
  readonly sheetCount: number
  readonly truncated: boolean
}

export function decodeXmlEntities(text: unknown): string {
  const raw = asText(text)
  if (!raw.includes('<![CDATA[')) return decodeXmlEntitiesPlain(raw)
  let out = ''
  let cursor = 0
  while (cursor < raw.length) {
    const start = raw.indexOf('<![CDATA[', cursor)
    if (start < 0) { out += decodeXmlEntitiesPlain(raw.slice(cursor)); break }
    out += decodeXmlEntitiesPlain(raw.slice(cursor, start))
    const end = raw.indexOf(']]>', start + 9)
    if (end < 0) { out += raw.slice(start); break }
    out += raw.slice(start + 9, end)
    cursor = end + 3
  }
  return out
}

function decodeXmlEntitiesPlain(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    if (entity.charCodeAt(0) === 0x23) {
      const code = Number.parseInt(entity.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return Object.hasOwn(NAMED_ENTITIES, entity) ? (NAMED_ENTITIES[entity] ?? match) : match
  })
}

function stripXmlTagPrefixes(xml: string): string {
  return xml.replace(/<(\/?)[A-Za-z_][A-Za-z0-9_.-]*:/g, '<$1')
}

function stripXmlComments(xml: string): string {
  let out = ''
  let cursor = 0
  while (cursor < xml.length) {
    const start = xml.indexOf('<!--', cursor)
    const cdata = xml.indexOf('<![CDATA[', cursor)
    if (cdata >= 0 && (start < 0 || cdata < start)) {
      const end = xml.indexOf(']]>', cdata + 9)
      if (end < 0) { out += xml.slice(cursor); break }
      out += xml.slice(cursor, end + 3)
      cursor = end + 3
      continue
    }
    if (start < 0) { out += xml.slice(cursor); break }
    out += xml.slice(cursor, start)
    const end = xml.indexOf('-->', start + 4)
    if (end < 0) break
    cursor = end + 3
  }
  return out
}

function unwrapOuterTag(tagXml: string): string {
  const gt = tagXml.indexOf('>')
  const lt = tagXml.lastIndexOf('</')
  return gt >= 0 && lt > gt ? tagXml.slice(gt + 1, lt) : ''
}

function collectBalancedTagRanges(xml: string, tagName: string): {
  ranges: (readonly [number, number])[]
  unclosed: boolean
} {
  const ranges: (readonly [number, number])[] = []
  const re = new RegExp(`<(\\/?)${tagName}(?=[\\s/>])([^>]*)>`, 'g')
  let depth = 0
  let start = -1
  let match: RegExpExecArray | null
  while ((match = re.exec(xml))) {
    const isClose = match[1] === '/'
    const attrs = match[2] ?? ''
    const isSelfClose = !isClose && attrs.trimEnd().endsWith('/')
    if (isSelfClose) continue
    if (!isClose) {
      if (depth === 0) start = match.index
      depth += 1
    } else if (depth > 0) {
      depth -= 1
      if (depth === 0 && start >= 0) {
        ranges.push([start, re.lastIndex])
        start = -1
      }
    }
  }
  return { ranges, unclosed: depth > 0 }
}

function extractBalancedTags(xml: string, tagName: string): string[] {
  return collectBalancedTagRanges(xml, tagName).ranges.map(([start, end]) => xml.slice(start, end))
}

function stripBalancedTagBlocks(xml: string, tagName: string): string {
  const { ranges, unclosed } = collectBalancedTagRanges(xml, tagName)
  let out = ''
  let lastKept = 0
  for (const [start, end] of ranges) {
    out += xml.slice(lastKept, start)
    lastKept = end
  }
  out += unclosed ? '' : xml.slice(lastKept)
  return out
}

/** Drop balanced tag blocks, leaving an unclosed tail in place (a lazy regex would not match it). */
function removeBalancedTagRanges(xml: string, tagName: string): string {
  const { ranges } = collectBalancedTagRanges(xml, tagName)
  if (ranges.length === 0) return xml
  let out = ''
  let lastKept = 0
  for (const [start, end] of ranges) {
    out += xml.slice(lastKept, start)
    lastKept = end
  }
  return out + xml.slice(lastKept)
}

function unwrapAlternateContent(xml: string, depth = 0): string {
  if (depth > 64) throw new Error('OOXML AlternateContent nesting exceeds depth limit')
  const { ranges } = collectBalancedTagRanges(xml, 'mc:AlternateContent')
  if (ranges.length === 0) return xml
  let result = ''
  let cursor = 0
  for (const [start, end] of ranges) {
    result += xml.slice(cursor, start)
    const inner = unwrapOuterTag(xml.slice(start, end))
    const choices = extractBalancedTags(inner, 'mc:Choice').map(unwrapOuterTag)
    if (choices.length > 0) {
      // OOXML: a consumer processes the first Choice it understands. This parser
      // has no namespace-preference table, so the first Choice is the understood one.
      result += unwrapAlternateContent(choices[0] ?? '', depth + 1)
    } else {
      const fallbacks = extractBalancedTags(inner, 'mc:Fallback').map(unwrapOuterTag)
      result += unwrapAlternateContent(fallbacks.join(''), depth + 1)
    }
    cursor = end
  }
  return result + xml.slice(cursor)
}

const TRACKED_DELETION_TAGS = ['w:del', 'w:moveFrom', 'w:rPrChange', 'w:pPrChange', 'w:tblPrChange', 'w:trPrChange', 'w:tcPrChange', 'w:sectPrChange']

function preprocessDocxXml(xml: string): string {
  let clean = unwrapAlternateContent(stripXmlComments(xml))
  for (const tag of TRACKED_DELETION_TAGS) {
    if (clean.includes(`<${tag}`)) clean = stripBalancedTagBlocks(clean, tag)
  }
  return clean
}

function preprocessPptxXml(xml: string): string {
  return unwrapAlternateContent(stripXmlComments(xml))
}

function extractInlineText(xml: string, textTag: string, breakTag: string | null = null): string {
  // A linear scan: a lazy `[\s\S]*?` closing-tag regex retries to EOF for every
  // unclosed tag. Balanced ranges are found in one pass and unclosed tags emit
  // nothing, which is what the old regex did.
  const parts: { readonly start: number; readonly text: string }[] = []
  for (const [start, end] of collectBalancedTagRanges(xml, textTag).ranges) {
    parts.push({ start, text: decodeXmlEntities(unwrapOuterTag(xml.slice(start, end))) })
  }
  if (breakTag) {
    for (const [start] of collectBalancedTagRanges(xml, breakTag).ranges) {
      parts.push({ start, text: '\n' })
    }
    for (const match of xml.matchAll(new RegExp(`<${breakTag}(?:\\s[^>]*)?\\/>`, 'g'))) {
      parts.push({ start: match.index, text: '\n' })
    }
    for (const match of xml.matchAll(/<w:tab(?:\s[^>]*)?\/>/g)) {
      parts.push({ start: match.index, text: '\t' })
    }
  }
  parts.sort((a, b) => a.start - b.start)
  return parts.map(part => part.text).join('').replace(/[ \t]+\n/g, '\n').trim()
}

function headingLevelOf(paragraphXml: string): number {
  const styleMatch = /<w:pStyle\b[^>]*\bw:val=["']([^"']+)["']/.exec(paragraphXml)
  if (styleMatch?.[1]) {
    const val = styleMatch[1].trim()
    const numMatch = /^(?:Heading|Title|标题|TOC)\s*([1-6])$/i.exec(val)
    if (numMatch?.[1]) return Number.parseInt(numMatch[1], 10)
    if (/^Title$/i.test(val)) return 1
  }
  const outlineMatch = /<w:outlineLvl\b[^>]*\bw:val=["']([0-5])["']/.exec(paragraphXml)
  if (outlineMatch?.[1]) return Number.parseInt(outlineMatch[1], 10) + 1
  return 0
}

function escapeGfmCell(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('`', '\\`')
    .replaceAll('<!--', '&lt;!--')
    .replaceAll('-->', '--&gt;')
    .replace(/[\r\n]+/g, ' ')
}

function renderGfmTable(rows: readonly (readonly string[])[]): string {
  if (rows.length === 0) return ''
  const width = Math.max(...rows.map(r => r.length))
  if (width === 0) return ''
  const padRow = (row: readonly string[]): string[] =>
    Array.from({ length: width }, (_, idx) => escapeGfmCell(row[idx] ?? '').trim())
  const header = padRow(rows[0] ?? [])
  const sep = Array.from({ length: width }, () => '---')
  const body = rows.slice(1).map(padRow)
  return [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map(r => `| ${r.join(' | ')} |`),
  ].join('\n')
}

function extractTopLevelDocxBlocks(bodyXml: string): { kind: 'tbl' | 'p'; xml: string }[] {
  const blocks: { kind: 'tbl' | 'p'; xml: string }[] = []
  const re = /<(\/?)(w:tbl|w:p)(?=[\s/>])([^>]*)>/g
  let tblDepth = 0
  let pDepth = 0
  let start = -1
  let kind: 'tbl' | 'p' | null = null
  let match: RegExpExecArray | null
  while ((match = re.exec(bodyXml))) {
    const isClose = match[1] === '/'
    const tag = match[2]
    const attrs = match[3] ?? ''
    const isSelfClose = !isClose && attrs.trimEnd().endsWith('/')
    if (isSelfClose) continue
    if (tag === 'w:tbl') {
      if (!isClose) {
        if (tblDepth === 0 && pDepth === 0) {
          start = match.index
          kind = 'tbl'
        }
        tblDepth += 1
      } else if (tblDepth > 0) {
        tblDepth -= 1
        if (tblDepth === 0 && kind === 'tbl' && start >= 0) {
          blocks.push({ kind: 'tbl', xml: bodyXml.slice(start, re.lastIndex) })
          start = -1
          kind = null
        }
      }
    } else if (tblDepth === 0) {
      if (!isClose) {
        if (pDepth === 0) {
          start = match.index
          kind = 'p'
        }
        pDepth += 1
      } else if (pDepth > 0) {
        pDepth -= 1
        if (pDepth === 0 && kind === 'p' && start >= 0) {
          blocks.push({ kind: 'p', xml: bodyXml.slice(start, re.lastIndex) })
          start = -1
          kind = null
        }
      }
    }
  }
  return blocks
}

function parseDocxTable(tableXml: string): string {
  const innerStart = tableXml.indexOf('>')
  const innerEnd = tableXml.lastIndexOf('</w:tbl>')
  const inner = innerStart >= 0 && innerEnd > innerStart ? tableXml.slice(innerStart + 1, innerEnd) : tableXml
  const rows: string[][] = []
  // Strip nested tables when scanning outer rows, while keeping nested table text inside their parent <w:tc>
  for (const rowXml of extractBalancedTags(inner, 'w:tr')) {
    const rowStart = rowXml.indexOf('>')
    const rowEnd = rowXml.lastIndexOf('</w:tr>')
    const rowInner = rowStart >= 0 && rowEnd > rowStart ? rowXml.slice(rowStart + 1, rowEnd) : rowXml
    const cells: string[] = []
    for (const cellXml of extractBalancedTags(rowInner, 'w:tc')) {
      const paras = extractBalancedTags(cellXml, 'w:p')
        .map(p => extractInlineText(p, 'w:t', 'w:br'))
        .filter(Boolean)
      cells.push(paras.join(' '))
    }
    if (cells.some(c => c !== '')) rows.push(cells)
  }
  return renderGfmTable(rows)
}

function extractDocxNotesSection(
  entries: ReadonlyMap<string, Buffer>,
  entryPath: string,
  itemTag: string,
  heading: string,
): string {
  const buf = entries.get(entryPath)
  if (!buf) return ''
  const xml = preprocessDocxXml(buf.toString('utf8'))
  const items: string[] = []
  for (const noteXml of extractBalancedTags(xml, itemTag)) {
    const gt = noteXml.indexOf('>')
    const attrs = gt > 0 ? noteXml.slice(0, gt) : ''
    if (/\bw:type=["'](?:separator|continuationSeparator|continuationNotice)["']/i.test(attrs)) continue
    const paras = extractBalancedTags(unwrapOuterTag(noteXml), 'w:p')
      .map(p => extractInlineText(p, 'w:t', 'w:br'))
      .filter(Boolean)
    const text = paras.join(' ').trim()
    if (!text) continue
    const id = /\bw:id=["']([^"']+)["']/.exec(attrs)?.[1]
    items.push(id ? `- [^${id}]: ${text}` : `- ${text}`)
  }
  return items.length > 0 ? `## ${heading}\n\n${items.join('\n')}` : ''
}

/**
 * Extract Markdown (headings, paragraphs, footnotes/endnotes, and GFM tables) from a `.docx` buffer.
 * @param buf - Raw `.docx` ZIP buffer.
 * @returns Normalized Markdown content ending with a newline.
 */
export function extractDocxMarkdown(buf: Buffer): string {
  const entries = readZipEntries(buf)
  const docBuf = entries.get('word/document.xml')
  if (!docBuf) {
    throw Object.assign(new Error('DOCX archive is missing word/document.xml'), { code: 'corrupt_archive' })
  }
  const xml = preprocessDocxXml(docBuf.toString('utf8'))
  const bodyOpen = /<w:body\b[^>]*>/.exec(xml)
  const bodyClose = bodyOpen ? xml.indexOf('</w:body>', bodyOpen.index + bodyOpen[0].length) : -1
  const body = bodyOpen && bodyClose >= 0
    ? xml.slice(bodyOpen.index + bodyOpen[0].length, bodyClose)
    : xml

  const blocks: string[] = []
  for (const item of extractTopLevelDocxBlocks(body)) {
    if (item.kind === 'tbl') {
      const rendered = parseDocxTable(item.xml)
      if (rendered) blocks.push(rendered)
      continue
    }
    const text = extractInlineText(item.xml, 'w:t', 'w:br')
    if (!text) continue
    const level = headingLevelOf(item.xml)
    blocks.push(level > 0 ? `${'#'.repeat(level)} ${text.replace(/\s*\n\s*/g, ' ')}` : text)
  }
  const footnotes = extractDocxNotesSection(entries, 'word/footnotes.xml', 'w:footnote', 'Footnotes')
  if (footnotes) blocks.push(footnotes)
  const endnotes = extractDocxNotesSection(entries, 'word/endnotes.xml', 'w:endnote', 'Endnotes')
  if (endnotes) blocks.push(endnotes)
  return `${blocks.join('\n\n').trim()}\n`
}

function parseRelsMap(xml: string): Map<string, { target: string; type: string }> {
  const map = new Map<string, { target: string; type: string }>()
  for (const match of xml.matchAll(/<Relationship\b([^>]+)\/?>/g)) {
    const attrs = match[1] ?? ''
    const id = /\bId=["']([^"']+)["']/.exec(attrs)?.[1]
    const target = /\bTarget=["']([^"']+)["']/.exec(attrs)?.[1]
    const type = /\bType=["']([^"']+)["']/.exec(attrs)?.[1] ?? ''
    if (id && target) map.set(id, { target, type })
  }
  return map
}

function resolveZipRelPath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  return path.posix.normalize(path.posix.join(baseDir, target))
}

function isHiddenSlideXml(xml: string): boolean {
  const sldTag = /<p:sld\b([^>]*)>/i.exec(stripXmlComments(xml))
  return Boolean(sldTag?.[1] && /\bshow\s*=\s*["'](?:0|false)["']/i.test(sldTag[1]))
}

function orderedSlides(entries: ReadonlyMap<string, Buffer>): {
  rawCount: number
  slides: { path: string; buf: Buffer }[]
} {
  const presBuf = entries.get('ppt/presentation.xml')
  const relsBuf = entries.get('ppt/_rels/presentation.xml.rels')
  let rawSlides: { path: string; buf: Buffer }[] = []
  const seenSlides = new Set<string>()
  if (presBuf && relsBuf) {
    const rels = parseRelsMap(stripXmlComments(relsBuf.toString('utf8')))
    for (const match of stripXmlComments(presBuf.toString('utf8')).matchAll(/<p:sldId\b[^>]*\br:id=["']([^"']+)["']/g)) {
      const rel = rels.get(match[1] ?? '')
      if (!rel) continue
      const target = resolveZipRelPath('ppt', rel.target)
      const slideBuf = entries.get(target)
      if (slideBuf && !seenSlides.has(target)) {
        seenSlides.add(target)
        rawSlides.push({ path: target, buf: slideBuf })
      }
    }
  }
  if (rawSlides.length === 0) {
    rawSlides = [...entries.entries()]
      .filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort(([a], [b]) => Number.parseInt(a.match(/\d+/)?.[0] ?? '0', 10) - Number.parseInt(b.match(/\d+/)?.[0] ?? '0', 10))
      .filter(([slidePath]) => !seenSlides.has(slidePath))
      .map(([slidePath, buf]) => ({ path: slidePath, buf }))
  }
  const visible = rawSlides.filter(s => !isHiddenSlideXml(s.buf.toString('utf8')))
  return { rawCount: rawSlides.length, slides: visible }
}

function extractDrawingTable(tblXml: string): string {
  const rows: string[][] = []
  for (const rowXml of extractBalancedTags(tblXml, 'a:tr')) {
    const cells: string[] = []
    for (const cellXml of extractBalancedTags(rowXml, 'a:tc')) {
      const lines = extractBalancedTags(cellXml, 'a:p')
        .map(p => extractInlineText(p, 'a:t', 'a:br'))
        .filter(Boolean)
      cells.push(lines.join(' '))
    }
    if (cells.some(c => c !== '')) rows.push(cells)
  }
  return renderGfmTable(rows)
}

function extractSlideContent(slideXml: string): string {
  const blocks: string[] = []
  let withoutTables = ''
  let cursor = 0
  for (const [start, end] of collectBalancedTagRanges(slideXml, 'a:tbl').ranges) {
    withoutTables += slideXml.slice(cursor, start)
    const md = extractDrawingTable(slideXml.slice(start, end))
    if (md) blocks.push(md)
    cursor = end
  }
  withoutTables += slideXml.slice(cursor)
  const lines: string[] = []
  for (const para of extractBalancedTags(withoutTables, 'a:p')) {
    const text = extractInlineText(para, 'a:t', 'a:br')
    if (text) lines.push(text)
  }
  const parts: string[] = []
  if (lines.length > 0) parts.push(lines.join('\n\n'))
  parts.push(...blocks)
  return parts.join('\n\n').trim()
}

function extractSlideNotes(entries: ReadonlyMap<string, Buffer>, slidePath: string): string {
  const relPath = `ppt/slides/_rels/${path.posix.basename(slidePath)}.rels`
  const relBuf = entries.get(relPath)
  if (!relBuf) return ''
  const rels = parseRelsMap(stripXmlComments(relBuf.toString('utf8')))
  for (const rel of rels.values()) {
    if (!rel.type.includes('notesSlide')) continue
    const notesPath = resolveZipRelPath('ppt/slides', rel.target)
    const notesBuf = entries.get(notesPath)
    if (!notesBuf) continue
    const lines = extractBalancedTags(preprocessPptxXml(notesBuf.toString('utf8')), 'a:p')
      .map(p => extractInlineText(p, 'a:t', 'a:br'))
      .filter(line => line && !/^\d+$/.test(line))
    if (lines.length > 0) return lines.join(' ')
  }
  return ''
}

/**
 * Extract Markdown from a `.pptx` buffer in true visible presentation slide order, with speaker notes.
 * @param buf - Raw `.pptx` ZIP buffer.
 * @returns Rendered slide Markdown and visible slide count.
 */
export function extractPptxMarkdown(buf: Buffer): PptxExtractionResult {
  const entries = readZipEntries(buf)
  const { rawCount, slides } = orderedSlides(entries)
  if (rawCount === 0) {
    throw Object.assign(new Error('PPTX archive contains no readable slides'), { code: 'corrupt_archive' })
  }
  const sections: string[] = []
  for (const [index, slide] of slides.entries()) {
    const xml = preprocessPptxXml(slide.buf.toString('utf8'))
    const body = extractSlideContent(xml)
    const notes = extractSlideNotes(entries, slide.path)
    const parts = [`## Slide ${index + 1}`]
    if (body) parts.push(body)
    if (notes) parts.push(`> Speaker Notes: ${notes}`)
    sections.push(parts.join('\n\n'))
  }
  return {
    markdown: sections.length > 0 ? `${sections.join('\n\n').trim()}\n` : '',
    slideCount: slides.length,
  }
}

const XLSX_MAX_ROWS = 200
const XLSX_MAX_COLS = 128

function parseSharedStringsXml(xml: string): string[] {
  const clean = stripXmlComments(stripXmlTagPrefixes(xml))
  const strings: string[] = []
  for (const [siStart, siEnd] of collectBalancedTagRanges(clean, 'si').ranges) {
    const si = clean.slice(siStart, siEnd)
    const withoutPhonetic = removeBalancedTagRanges(si, 'rPh')
    const parts: string[] = []
    for (const [tStart, tEnd] of collectBalancedTagRanges(withoutPhonetic, 't').ranges) {
      parts.push(decodeXmlEntities(unwrapOuterTag(withoutPhonetic.slice(tStart, tEnd))))
    }
    strings.push(parts.join(''))
  }
  return strings
}

function colIndexFromCellRef(ref: string | undefined): number {
  const letters = /^([A-Za-z]+)/.exec(ref ?? '')?.[1]
  if (!letters) return -1
  let col = 0
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.toUpperCase().charCodeAt(i) - 64)
    if (col - 1 >= XLSX_MAX_COLS) return XLSX_MAX_COLS
  }
  return col - 1
}

function parseXlsxCellValue(attrs: string, body: string, sharedStrings: readonly string[]): string {
  const type = /\bt=["']([^"']+)["']/.exec(attrs)?.[1] ?? ''
  if (type === 'inlineStr') {
    const withoutPhonetic = removeBalancedTagRanges(body, 'rPh')
    const parts: string[] = []
    for (const [start, end] of collectBalancedTagRanges(withoutPhonetic, 't').ranges) {
      parts.push(decodeXmlEntities(unwrapOuterTag(withoutPhonetic.slice(start, end))))
    }
    return parts.join('')
  }
  const vRange = collectBalancedTagRanges(body, 'v').ranges[0]
  const v = vRange ? unwrapOuterTag(body.slice(vRange[0], vRange[1])) : undefined
  if (v === undefined || v === '') {
    const fRange = collectBalancedTagRanges(body, 'f').ranges[0]
    const f = fRange ? unwrapOuterTag(body.slice(fRange[0], fRange[1])) : undefined
    return f ? `=${decodeXmlEntities(f)}` : ''
  }
  const decoded = decodeXmlEntities(v)
  if (type === 's') {
    const idx = Number.parseInt(decoded, 10)
    return Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? (sharedStrings[idx] ?? decoded) : decoded
  }
  if (type === 'b') return decoded === '1' ? 'TRUE' : 'FALSE'
  return decoded
}

function parseXlsxSheetRows(xml: string, sharedStrings: readonly string[]): { rows: string[][]; truncated: boolean } {
  const clean = stripXmlComments(stripXmlTagPrefixes(xml))
  const rows: string[][] = []
  let truncated = false
  for (const rowXml of extractBalancedTags(clean, 'row')) {
    if (rows.length >= XLSX_MAX_ROWS) {
      truncated = true
      break
    }
    const row: string[] = []
    let cursor = 0
    let depth = 0
    let openStart = -1
    let openEnd = -1
    let openAttrs = ''
    const cellTagRe = /<(\/?)c(?=[\s/>])([^>]*)>/g
    let match: RegExpExecArray | null
    while ((match = cellTagRe.exec(rowXml))) {
      const isClose = match[1] === '/'
      const rawAttrs = match[2] ?? ''
      const isSelfClose = !isClose && rawAttrs.trimEnd().endsWith('/')
      if (isSelfClose) {
        if (depth === 0) {
          const ref = /\br=["']([^"']+)["']/.exec(rawAttrs)?.[1]
          const idx = colIndexFromCellRef(ref)
          const col = idx >= 0 ? idx : cursor
          if (col >= XLSX_MAX_COLS) truncated = true
          else while (row.length <= col) row.push('')
          cursor = col + 1
        }
        continue
      }
      if (!isClose) {
        if (depth === 0) {
          openStart = match.index
          openEnd = cellTagRe.lastIndex
          openAttrs = rawAttrs
        }
        depth += 1
      } else if (depth > 0) {
        depth -= 1
        if (depth === 0 && openStart >= 0) {
          const body = rowXml.slice(openEnd, match.index)
          const ref = /\br=["']([^"']+)["']/.exec(openAttrs)?.[1]
          const idx = colIndexFromCellRef(ref)
          const col = idx >= 0 ? idx : cursor
          if (col >= XLSX_MAX_COLS) {
            truncated = true
          } else {
            while (row.length <= col) row.push('')
            if (body) row[col] = parseXlsxCellValue(openAttrs, body, sharedStrings)
          }
          cursor = col + 1
          openStart = -1
        }
      }
    }
    if (row.some(cell => cell.trim() !== '')) rows.push(row)
  }
  return { rows, truncated }
}

function orderedXlsxSheets(entries: ReadonlyMap<string, Buffer>): { name: string; buf: Buffer }[] {
  const wbBuf = entries.get('xl/workbook.xml')
  const relsBuf = entries.get('xl/_rels/workbook.xml.rels')
  const sheets: { name: string; buf: Buffer }[] = []
  const seenSheets = new Set<string>()
  if (wbBuf && relsBuf) {
    const rels = parseRelsMap(stripXmlComments(stripXmlTagPrefixes(relsBuf.toString('utf8'))))
    for (const m of stripXmlComments(stripXmlTagPrefixes(wbBuf.toString('utf8'))).matchAll(/<sheet\b([^>]+)\/?>/g)) {
      const attrs = m[1] ?? ''
      const name = decodeXmlEntities(/\bname=["']([^"']+)["']/.exec(attrs)?.[1] ?? `Sheet ${sheets.length + 1}`)
      const rid = /\br:id=["']([^"']+)["']/.exec(attrs)?.[1]
      const rel = rid ? rels.get(rid) : null
      if (!rel) continue
      const target = resolveZipRelPath('xl', rel.target)
      const buf = entries.get(target)
      if (buf && !seenSheets.has(target)) {
        seenSheets.add(target)
        sheets.push({ name, buf })
      }
    }
  }
  if (sheets.length === 0) {
    for (const [entryName, buf] of [...entries.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/.test(entryName)) {
        if (seenSheets.has(entryName)) continue
        seenSheets.add(entryName)
        sheets.push({ name: path.posix.basename(entryName, '.xml'), buf })
      }
    }
  }
  return sheets
}

/**
 * Extract Markdown tables from a `.xlsx` / `.xlsm` workbook buffer.
 * @param buf - Raw `.xlsx` or `.xlsm` ZIP buffer.
 * @returns Rendered Markdown tables and worksheet count.
 */
export function extractXlsxMarkdown(buf: Buffer): XlsxExtractionResult {
  const entries = readZipEntries(buf)
  const sheets = orderedXlsxSheets(entries)
  if (sheets.length === 0) {
    throw Object.assign(new Error('XLSX archive contains no readable worksheets'), { code: 'corrupt_archive' })
  }
  let sstBuf = entries.get('xl/sharedStrings.xml')
  if (!sstBuf) {
    for (const [name, buf] of entries) {
      if (name.toLowerCase() === 'xl/sharedstrings.xml') {
        sstBuf = buf
        break
      }
    }
  }
  const sharedStrings = sstBuf ? parseSharedStringsXml(sstBuf.toString('utf8')) : []
  const sections: string[] = []
  let truncatedAny = false
  for (const sheet of sheets) {
    const { rows, truncated } = parseXlsxSheetRows(sheet.buf.toString('utf8'), sharedStrings)
    const table = renderGfmTable(rows)
    if (!table) continue
    const part = [`## Sheet: ${sheet.name}`, '', table]
    if (truncated) {
      truncatedAny = true
      part.push('', `> Truncated to first ${XLSX_MAX_ROWS} rows; full workbook preserved in raw/.`)
    }
    sections.push(part.join('\n'))
  }
  return {
    markdown: sections.length > 0 ? `${sections.join('\n\n').trim()}\n` : '',
    sheetCount: sheets.length,
    truncated: truncatedAny,
  }
}
