import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { assertContainedInbox, ingestToInbox, assertSafeTextBpBuffer, INGEST_LIMITS } from '../../../packages/bizsim-pack/src/lib/ingest.ts'
import { readZipEntries } from '../../../packages/bizsim-pack/src/lib/ingest-zip.ts'
import { extractDocxMarkdown, extractDocxResult, extractPptxMarkdown, extractXlsxMarkdown } from '../../../packages/bizsim-pack/src/lib/ingest-ooxml.ts'
import { extractPdfText } from '../../../packages/bizsim-pack/src/lib/ingest-pdf.ts'
import { parseDocument, tableRows } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { ROOT } from '../../helpers/paths.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'

/** A manifest row the assertions below read; the ingest writer owns the real shape. */
interface ManifestFile {
  status?: string
  reason?: string
  truncated?: boolean
  rawOnly?: boolean
  signals?: {
    chartCount?: number
    imageCount?: number
    imageSlides?: number[]
    hiddenSlideCount?: number
    imageOnlyPages?: number[]
    pageOrderApprox?: boolean
    uncachedFormulaCount?: number
    hiddenSheetCount?: number
  }
  notices?: string[]
  relPath: string
  rawRel: string
  extractedRel: string
}

interface IngestManifest {
  schema?: number
  mode?: string
  bpTruncated?: boolean
  omittedFromBp?: string[]
  warnings?: string[]
  summary?: {
    total?: number
    converted?: number
    rawOnly?: number
    scannedPdf?: number
    skipped?: number
  }
  files: ManifestFile[]
}

interface ZipEntry {
  name: string
  content: string | Buffer
  method?: number
}

/** `assert.throws` hands its predicate an `unknown`; the guards throw tagged errors. */
function errorCode(error: unknown): unknown {
  return (error as { code?: unknown }).code
}

function readManifest(file: string): IngestManifest {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as IngestManifest
}

function tempDir(prefix = 'bsim-ingest-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function crc32(buf: Buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i] ?? 0
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

/** Build a valid ZIP archive buffer (Stored or Deflate) for deterministic OOXML tests. */
function buildZip(entries: ZipEntry[]): Buffer {
  const localParts = []
  const centralParts = []
  let offset = 0
  for (const { name, content, method = 8 } of entries) {
    const nameBuf = Buffer.from(name, 'utf8')
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')
    const compressed = method === 8 ? zlib.deflateRawSync(raw) : raw
    const crc = crc32(raw)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, nameBuf, compressed)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(compressed.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBuf)

    offset += local.length + nameBuf.length + compressed.length
  }
  const centralSize = centralParts.reduce((sum, b) => sum + b.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralSize, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...localParts, ...centralParts, eocd])
}

function sampleDocxBuffer() {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>Regional Fresh Mart Expansion Plan</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>Target 12 community stores in Tier-2 cities &amp; achieve breakeven in 14 months.</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>Unit Economics</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Metric</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Value</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>CapEx per store</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>1.8M CNY</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>`
  return buildZip([{ name: 'word/document.xml', content: xml, method: 8 }])
}

function samplePptxBuffer() {
  // Deliberately order slide2 BEFORE slide1 in presentation.xml to verify true order!
  const pres = `<?xml version="1.0" encoding="UTF-8"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId2"/>
    <p:sldId id="257" r:id="rId1"/>
  </p:sldIdLst>
</p:presentation>`
  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
</Relationships>`
  const slide2 = `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Executive Summary First</a:t></a:r></a:p><a:p><a:r><a:t>Gross margin 32% with direct sourcing.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
</p:sld>`
  const slide1 = `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Financial Forecast Second</a:t></a:r></a:p><a:p><a:r><a:t>Year 1 revenue 24M CNY.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
</p:sld>`
  const slide2Rels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdN1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide2.xml"/>
</Relationships>`
  const notes2 = `<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>CEO note: stress-test supply chain lead time.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
</p:notes>`
  return buildZip([
    { name: 'ppt/presentation.xml', content: pres, method: 8 },
    { name: 'ppt/_rels/presentation.xml.rels', content: rels, method: 0 },
    { name: 'ppt/slides/slide1.xml', content: slide1, method: 8 },
    { name: 'ppt/slides/slide2.xml', content: slide2, method: 8 },
    { name: 'ppt/slides/_rels/slide2.xml.rels', content: slide2Rels, method: 8 },
    { name: 'ppt/notesSlides/notesSlide2.xml', content: notes2, method: 8 },
  ])
}

function buildFlatePdf({ textOps, cmap = null, pages = 1, encrypt = false }: {
  textOps: string
  cmap?: string | null
  pages?: number
  encrypt?: boolean
}): Buffer {
  const parts = ['%PDF-1.4\n']
  const contentCompressed = zlib.deflateSync(Buffer.from(textOps, 'latin1'))
  const objects = []
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  const pageRefs = Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(' ')
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageRefs}] /Count ${pages} >>\nendobj\n`)
  const contentId = 3 + pages
  const fontId = contentId + 1
  const cmapId = fontId + 1
  for (let i = 0; i < pages; i += 1) {
    objects.push(
      `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    )
  }
  const contentObj = Buffer.concat([
    Buffer.from(`${contentId} 0 obj\n<< /Length ${contentCompressed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    contentCompressed,
    Buffer.from('\nendstream\nendobj\n', 'latin1'),
  ])
  const fontDict = cmap
    ? `${fontId} 0 obj\n<< /Type /Font /Subtype /Type0 /BaseFont /TestCJK /ToUnicode ${cmapId} 0 R >>\nendobj\n`
    : `${fontId} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`
  const buffers = [
    Buffer.from(parts[0] ?? '', 'latin1'),
    ...objects.map(o => Buffer.from(o, 'latin1')),
    contentObj,
    Buffer.from(fontDict, 'latin1'),
  ]
  if (cmap) {
    const cmapCompressed = zlib.deflateSync(Buffer.from(cmap, 'latin1'))
    buffers.push(
      Buffer.from(`${cmapId} 0 obj\n<< /Length ${cmapCompressed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
      cmapCompressed,
      Buffer.from('\nendstream\nendobj\n', 'latin1'),
    )
  }
  const trailer = encrypt
    ? 'trailer\n<< /Root 1 0 R /Encrypt 99 0 R >>\n%%EOF\n'
    : 'trailer\n<< /Root 1 0 R >>\n%%EOF\n'
  buffers.push(Buffer.from(trailer, 'latin1'))
  return Buffer.concat(buffers)
}

test('extractDocxMarkdown preserves headings, paragraphs, XML entities, and GFM tables', () => {
  const md = extractDocxMarkdown(sampleDocxBuffer())
  assert.match(md, /^# Regional Fresh Mart Expansion Plan/m)
  assert.match(md, /Tier-2 cities & achieve breakeven in 14 months/)
  assert.match(md, /^## Unit Economics/m)
  assert.match(md, /\|\s*Metric\s*\|\s*Value\s*\|/)
  assert.match(md, /\|\s*CapEx per store\s*\|\s*1\.8M CNY\s*\|/)
})

test('extractPptxMarkdown respects presentation.xml slide order and includes speaker notes', () => {
  const { markdown, slideCount } = extractPptxMarkdown(samplePptxBuffer())
  assert.equal(slideCount, 2)
  const firstIdx = markdown.indexOf('Executive Summary First')
  const secondIdx = markdown.indexOf('Financial Forecast Second')
  assert.ok(firstIdx > 0 && secondIdx > firstIdx, `expected slide2 before slide1:\n${markdown}`)
  assert.match(markdown, /CEO note: stress-test supply chain lead time/)
})

test('extractPdfText decodes FlateDecode ASCII, CJK ToUnicode CMaps, scanned PDFs, and encrypted PDFs', () => {
  const asciiPdf = buildFlatePdf({
    textOps: 'BT /F1 12 Tf 72 720 Td (B2B SaaS Business Plan: ARR target 18M CNY with 78% gross margin and 115% NDR.) Tj ET',
  })
  const asciiRes = extractPdfText(asciiPdf)
  assert.equal(asciiRes.status, 'ok')
  assert.match(asciiRes.text, /B2B SaaS Business Plan: ARR target 18M CNY/)

  // CJK ToUnicode CMap test: 商业计划书扩张方案目标营收两千万元毛利率百分之六十
  const cjkPhrase = '商业计划书：华东区域社区生鲜扩张方案，首批十家门店单店投入一百八十万元，预计十四个月回本，毛利率三十二个百分点，现金流健康。'
  const bfcharLines = Array.from(cjkPhrase).map((ch, idx) => {
    const cid = (idx + 1).toString(16).padStart(4, '0').toUpperCase()
    const uni = (ch.codePointAt(0) ?? 0).toString(16).padStart(4, '0').toUpperCase()
    return `<${cid}> <${uni}>`
  })
  const hexStream = Array.from(cjkPhrase).map((_, idx) => (idx + 1).toString(16).padStart(4, '0').toUpperCase()).join('')
  const cmap = `begincmap\n${bfcharLines.length} beginbfchar\n${bfcharLines.join('\n')}\nendbfchar\nendcmap\n`
  const cjkPdf = buildFlatePdf({
    textOps: `BT /F1 12 Tf <${hexStream}> Tj ET`,
    cmap,
  })
  const cjkRes = extractPdfText(cjkPdf)
  assert.equal(cjkRes.status, 'ok')
  assert.ok(cjkRes.text.includes('华东区域社区生鲜扩张方案'), `CJK text missing: ${cjkRes.text}`)

  const scannedPdf = buildFlatePdf({ textOps: 'q 500 0 0 700 0 0 cm /Im1 Do Q', pages: 3 })
  const scannedRes = extractPdfText(scannedPdf)
  assert.equal(scannedRes.status, 'scanned_pdf')
  assert.equal(scannedRes.pageCount, 3)

  const encryptedPdf = buildFlatePdf({ textOps: 'BT (secret) Tj ET', encrypt: true })
  const encRes = extractPdfText(encryptedPdf)
  assert.equal(encRes.status, 'encrypted_pdf')
})

test('short text-layer PDF is not misclassified as an image-only scan', () => {
  const pdf = buildFlatePdf({ textOps: 'BT /F1 12 Tf (Hello world) Tj ET' })
  const result = extractPdfText(pdf)
  assert.equal(result.status, 'ok')
  assert.match(result.text, /Hello world/)
  assert.equal(extractPdfText(buildFlatePdf({ textOps: 'q Q' })).status, 'scanned_pdf')
})

test('CSV and XLSX folder ingestion preserves columns past 64', () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const folder = path.join(root, 'wide')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, '01-plan.md'), '# Plan\nA narrative for the wide table.\n')
  const headers = Array.from({ length: 65 }, (_, index) => `COL${index + 1}_MARKER`)
  fs.writeFileSync(path.join(folder, '02-wide.csv'), `${headers.join(',')}\n${headers.map(() => '1').join(',')}\n`)
  const col = (n: number): string => { let s = ''; while (n > 0) { n -= 1; s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) } return s }
  const cells = headers.map((h, index) => `<c r="${col(index + 1)}1" t="inlineStr"><is><t>${h}</t></is></c>`).join('')
  const xlsx = buildZip([
    { name: 'xl/workbook.xml', content: '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Wide" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', content: '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', content: `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1">${cells}</row></sheetData></worksheet>` },
  ])
  fs.writeFileSync(path.join(folder, '03-wide.xlsx'), xlsx)
  const res = ingestToInbox({ workspace: ws, sourcePath: folder })
  const extracted = fs.readdirSync(path.join(ws, res.inboxRel, 'extracted')).map(name => fs.readFileSync(path.join(ws, res.inboxRel, 'extracted', name), 'utf8')).join('\n')
  assert.match(extracted, /COL65_MARKER/, 'last column survives CSV and XLSX extraction')
})

test('readZipEntries refuses corrupt archives, traversal entries, and uncompressed size bombs', () => {
  assert.throws(() => readZipEntries(Buffer.from('not a zip')), err => errorCode(err) === 'corrupt_archive')
  const traversal = buildZip([{ name: '../escape.xml', content: 'x', method: 0 }])
  assert.throws(() => readZipEntries(traversal), err => errorCode(err) === 'corrupt_archive')
  const bomb = buildZip([{ name: 'word/document.xml', content: 'A'.repeat(2048), method: 8 }])
  assert.throws(
    () => readZipEntries(bomb, { maxEntryBytes: 512 }),
    err => errorCode(err) === 'corrupt_archive',
  )
})

test('ingestToInbox stages standalone DOCX/PPTX/PDF/MD into workspace runs/_inbox-* and refuses Excel, legacy Office, scanned PDF, and binary MD', () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const ext = path.join(root, 'external')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(ext, { recursive: true })

  const docxFile = path.join(ext, 'plan.docx')
  fs.writeFileSync(docxFile, sampleDocxBuffer())
  const docxBefore = fs.readFileSync(docxFile)

  const res = ingestToInbox({ workspace: ws, sourcePath: docxFile })
  assert.match(res.inboxRel, /^runs\/_inbox-/)
  assert.equal(res.summary.converted, 1)
  assert.equal(res.summary.scannedPdf, 0)
  assert.equal(Buffer.compare(fs.readFileSync(docxFile), docxBefore), 0, 'source must never be mutated')
  const bpContent = fs.readFileSync(path.join(ws, res.bpRel), 'utf8')
  assert.match(bpContent, /Regional Fresh Mart Expansion Plan/)
  const manifest = readManifest(path.join(ws, res.manifestRel))
  assert.equal(manifest.schema, 1)
  assert.equal(manifest.mode, 'file')
  assert.equal(manifest.files.length, 1)
  assert.ok(!JSON.stringify(manifest).includes(ext), 'manifest must never leak host external absolute path')

  // Standalone Excel refused with typed code and no residue
  const xlsxFile = path.join(ext, 'finance.xlsx')
  fs.writeFileSync(xlsxFile, 'fake-xlsx')
  const beforeRuns = fs.readdirSync(path.join(ws, 'runs'))
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: xlsxFile }),
    err => errorCode(err) === 'unsupported_standalone_excel',
  )
  assert.deepEqual(fs.readdirSync(path.join(ws, 'runs')), beforeRuns, 'refused ingest must leave zero inbox residue')

  // Legacy .doc / .ppt refused
  const legacyDoc = path.join(ext, 'old.doc')
  fs.writeFileSync(legacyDoc, 'legacy')
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: legacyDoc }),
    err => errorCode(err) === 'unsupported_legacy_office',
  )

  // Standalone scanned PDF refused
  const scanPdf = path.join(ext, 'scan.pdf')
  fs.writeFileSync(scanPdf, buildFlatePdf({ textOps: 'q Q', pages: 2 }))
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: scanPdf }),
    err => errorCode(err) === 'scanned_pdf',
  )

  // Binary NUL byte in .md refused
  const nulMd = path.join(ext, 'bad.md')
  fs.writeFileSync(nulMd, Buffer.from([0x23, 0x20, 0x00, 0x50, 0x4b]))
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: nulMd }),
    err => errorCode(err) === 'binary_bp',
  )
  assert.throws(() => assertSafeTextBpBuffer(sampleDocxBuffer(), 'plan.docx'), err => errorCode(err) === 'binary_bp')
})

test('ingestToInbox handles multi-file directories safely: converts docs, skips Excel/symlinks, flags scanned PDFs, and enforces caps & sensitive roots', () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const folder = path.join(root, 'project-pack')
  const secretFile = path.join(root, 'outside-secret.txt')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(path.join(folder, 'sub'), { recursive: true })
  fs.writeFileSync(secretFile, 'TOP SECRET OUTSIDE')

  fs.writeFileSync(path.join(folder, '01-bp.docx'), sampleDocxBuffer())
  fs.writeFileSync(path.join(folder, '02-deck.pptx'), samplePptxBuffer())
  fs.writeFileSync(path.join(folder, 'sub', '03-notes.md'), '# Channel Strategy\nDirect sales + partner resellers.')
  fs.writeFileSync(path.join(folder, '04-scan.pdf'), buildFlatePdf({ textOps: 'q Q', pages: 2 }))
  fs.writeFileSync(path.join(folder, '05-diagram.png'), 'not-standalone')
  fs.writeFileSync(path.join(folder, '.DS_Store'), 'junk')
  fs.symlinkSync(secretFile, path.join(folder, 'escape.md'))

  const res = ingestToInbox({ workspace: ws, sourcePath: folder })
  assert.equal(res.summary.converted, 3)
  assert.equal(res.summary.scannedPdf, 1)
  assert.ok(res.summary.skipped >= 2)
  const bp = fs.readFileSync(path.join(ws, res.bpRel), 'utf8')
  assert.match(bp, /Regional Fresh Mart Expansion Plan/)
  assert.match(bp, /Executive Summary First/)
  assert.match(bp, /Channel Strategy/)
  assert.ok(!bp.includes('TOP SECRET OUTSIDE'), 'escaping symlink content must never enter inbox')
  const manifest = readManifest(path.join(ws, res.manifestRel))
  assert.ok(manifest.files.some(f => f.status === 'scanned_pdf' && f.relPath === '04-scan.pdf'))
  assert.ok(manifest.files.some(f => f.status === 'skipped' && f.reason === 'symlink_skipped'))
  assert.ok(manifest.files.some(f => f.status === 'skipped' && f.reason === 'unsupported_format'))
  assert.ok(!JSON.stringify(manifest).includes(root), 'manifest must not leak host absolute root')

  // Sensitive root refusal (DSH home)
  const fakeHome = path.join(root, 'dsh-home')
  fs.mkdirSync(fakeHome, { recursive: true })
  fs.writeFileSync(path.join(fakeHome, 'note.md'), 'hello')
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: fakeHome, home: fakeHome }),
    err => errorCode(err) === 'sensitive_source_path',
  )

  // File count cap refusal
  const bigFolder = path.join(root, 'too-many')
  fs.mkdirSync(bigFolder, { recursive: true })
  for (let i = 0; i < 4; i += 1) fs.writeFileSync(path.join(bigFolder, `f${i}.md`), `doc ${i}`)
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: bigFolder, limits: { ...INGEST_LIMITS, maxFiles: 3 } }),
    err => errorCode(err) === 'file_limit_exceeded',
  )

  // Directory with only valid Excel/CSV files (zero narrative docs) still fails cleanly with no_readable_documents
  const excelOnly = path.join(root, 'excel-only')
  fs.mkdirSync(excelOnly, { recursive: true })
  fs.writeFileSync(path.join(excelOnly, 'a.xlsx'), sampleXlsxBuffer())
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: excelOnly }),
    err => errorCode(err) === 'no_readable_documents',
  )

  // Directory with only scanned PDFs fails cleanly with all_scanned_pdf
  const scanOnly = path.join(root, 'scan-only')
  fs.mkdirSync(scanOnly, { recursive: true })
  fs.writeFileSync(path.join(scanOnly, 'scan.pdf'), buildFlatePdf({ textOps: 'q Q', pages: 1 }))
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: scanOnly }),
    err => errorCode(err) === 'all_scanned_pdf',
  )

  // Total byte cap refusal
  const byteCapDir = path.join(root, 'byte-cap')
  fs.mkdirSync(byteCapDir, { recursive: true })
  fs.writeFileSync(path.join(byteCapDir, 'a.md'), 'A'.repeat(200))
  fs.writeFileSync(path.join(byteCapDir, 'b.md'), 'B'.repeat(200))
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: byteCapDir, limits: { ...INGEST_LIMITS, maxTotalBytes: 250 } }),
    err => errorCode(err) === 'total_size_exceeded',
  )

  // DSH attachment single file inside <DSH_HOME>/attachments/ is allowed (while other DSH_HOME paths stay refused)
  const attDir = path.join(fakeHome, 'attachments', 'v1', 'files')
  fs.mkdirSync(attDir, { recursive: true })
  const attFile = path.join(attDir, 'uploaded.docx')
  fs.writeFileSync(attFile, sampleDocxBuffer())
  const attRes = ingestToInbox({ workspace: ws, sourcePath: attFile, home: fakeHome })
  assert.equal(attRes.summary.converted, 1)

  // Corrupt DOCX/PPTX/PDF fault-injection
  assert.throws(() => extractDocxMarkdown(buildZip([{ name: 'other.xml', content: '<x/>', method: 0 }])), err => errorCode(err) === 'corrupt_archive')
  assert.throws(() => extractPptxMarkdown(buildZip([{ name: 'other.xml', content: '<x/>', method: 0 }])), err => errorCode(err) === 'corrupt_archive')
  assert.throws(() => extractPdfText(Buffer.from('not-a-pdf')), err => errorCode(err) === 'corrupt_pdf')

  // PDF TJ kerning array + beginbfrange CMap (>= 40 chars so text-density threshold passes)
  const rangeCmap = 'begincmap\n1 beginbfrange\n<0001> <0003> <0041>\nendbfrange\nendcmap\n'
  const tjPdf = buildFlatePdf({
    textOps: `BT /F1 12 Tf [<0001> -200 <00020003> -200 <${'000100020003'.repeat(16)}>] TJ ET`,
    cmap: rangeCmap,
  })
  const tjRes = extractPdfText(tjPdf)
  assert.equal(tjRes.status, 'ok')
  assert.ok(tjRes.text.includes('A BC'), `expected kerning space in TJ output: ${tjRes.text}`)

  // Non-UTF-8 binary payload without NUL bytes fails closed (strict UTF-8)
  const badUtf8 = Buffer.from([0x80, 0x81, 0xff, 0xfe, 0x41, 0x42])
  assert.throws(() => assertSafeTextBpBuffer(badUtf8, 'bad-utf8.txt'), err => errorCode(err) === 'binary_bp')

  // Symlinked source root pointing into sensitive root & dangling symlink fail closed
  const linkToSensitive = path.join(root, 'link-to-home')
  fs.symlinkSync(fakeHome, linkToSensitive)
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: linkToSensitive, home: fakeHome }),
    err => errorCode(err) === 'sensitive_source_path',
  )
  const danglingLink = path.join(root, 'dangling.md')
  fs.symlinkSync(path.join(root, 'does-not-exist.md'), danglingLink)
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: danglingLink }),
    err => errorCode(err) === 'source_not_found' && !errorMessage(err).includes(root),
  )

  // Source containing workspace or source inside workspace/runs refuses (anti-self-ingest)
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: root }),
    err => errorCode(err) === 'source_contains_workspace',
  )
  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: path.join(ws, 'runs') }),
    err => errorCode(err) === 'source_inside_run_set',
  )

  // Fresh workspace refusal cleans up newly created runs/ dir
  const virginWs = path.join(root, 'virgin-ws')
  fs.mkdirSync(virginWs, { recursive: true })
  assert.throws(
    () => ingestToInbox({ workspace: virginWs, sourcePath: excelOnly }),
    err => errorCode(err) === 'no_readable_documents',
  )
  assert.equal(fs.existsSync(path.join(virginWs, 'runs')), false, 'refused ingest must remove newly-created empty runs/')

  // Multi-file directory skips corrupt docx alongside valid md & enforces maxAssembledChars truncation
  const mixedCorrupt = path.join(root, 'mixed-corrupt')
  fs.mkdirSync(mixedCorrupt, { recursive: true })
  fs.writeFileSync(path.join(mixedCorrupt, '01-good.md'), `# Plan\n${'Detail sentence. '.repeat(40)}`)
  fs.writeFileSync(path.join(mixedCorrupt, '02-corrupt.docx'), 'not-a-zip')
  const mixedRes = ingestToInbox({ workspace: ws, sourcePath: mixedCorrupt, limits: { ...INGEST_LIMITS, maxAssembledChars: 450 } })
  assert.equal(mixedRes.summary.converted, 1)
  assert.equal(mixedRes.summary.skipped, 1)
  assert.match(fs.readFileSync(path.join(ws, mixedRes.bpRel), 'utf8'), /Truncated/)

  // Out-of-range XML numeric entity must not throw RangeError
  const oddXml = '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Safe &#x110000; &#999999999; text</w:t></w:r></w:p></w:body></w:document>'
  const oddDocx = buildZip([{ name: 'word/document.xml', content: oddXml, method: 0 }])
  assert.match(extractDocxMarkdown(oddDocx), /Safe &#x110000; &#999999999; text/)

  // ZIP limits: maxEntries & maxTotalBytes
  const twoEntryZip = buildZip([
    { name: 'a.txt', content: 'A'.repeat(200), method: 0 },
    { name: 'b.txt', content: 'B'.repeat(200), method: 0 },
  ])
  assert.throws(() => readZipEntries(twoEntryZip, { maxEntries: 1 }), err => errorCode(err) === 'corrupt_archive')
  assert.throws(() => readZipEntries(twoEntryZip, { maxTotalBytes: 300 }), err => errorCode(err) === 'corrupt_archive')

  // PDF ASCIIHexDecode & ASCII85Decode stream decoding
  const hexOps = Buffer.from('BT /F1 12 Tf (ASCIIHex business plan text exceeding forty non-whitespace characters.) Tj ET', 'latin1').toString('hex')
  const hexPdf = Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Page >>\nendobj\n2 0 obj\n<< /Filter /ASCIIHexDecode /Length ${hexOps.length} >>\nstream\n${hexOps}\nendstream\nendobj\n%%EOF`,
    'latin1',
  )
  assert.equal(extractPdfText(hexPdf).status, 'ok')
})

test('extractPdfText preserves inline Td numbers, skips marked-content dicts, breaks on Tm y-shift, isolates per-page fonts, and unpacks ObjStm', () => {
  // 1. Inline dx 0 Td (Chrome/Skia kerning) must NOT split numbers/words across newlines;
  //    /Span<</ActualText <FEFF8FB0> >> BDC must not corrupt text or emit stray symbols;
  //    Tm y-shift must insert a line break.
  const cmapF4 = 'begincmap\n4 beginbfchar\n<16> <661F>\n<3A> <667A>\n<03> <0020>\n<15> <0032>\nendbfchar\nendcmap'
  const cmapF5 = 'begincmap\n1 beginbfchar\n<37> <2FA0>\nendbfchar\nendcmap'
  const chromeLikeStream = [
    'BT',
    '/F4 22 Tf',
    '1 0 0 -1 44 84 Tm',
    '<16> Tj',
    '/Span<</ActualText <FEFF8FB0> >> BDC',
    '/F5 22 Tf',
    '<37> Tj',
    'EMC',
    '/F4 22 Tf',
    '<3A> Tj',
    '13.2 0 Td <15> Tj',
    '/F1 12 Tf',
    '13.2 0 Td (026 ARR $2.4M) Tj',
    '1 0 0 -1 44 120 Tm',
    '(Second line margin 74% payback 9 months) Tj',
    'ET',
  ].join('\n')
  const chromePdf = Buffer.from(
    '%PDF-1.4\n' +
    '1 0 obj\n<< /Type /Page /Resources << /Font << /F4 10 0 R /F5 11 0 R >> >> /Contents 20 0 R >>\nendobj\n' +
    '10 0 obj\n<< /Type /Font /ToUnicode 12 0 R >>\nendobj\n' +
    '11 0 obj\n<< /Type /Font /ToUnicode 13 0 R >>\nendobj\n' +
    `12 0 obj\n<< /Length ${cmapF4.length} >>\nstream\n${cmapF4}\nendstream\nendobj\n` +
    `13 0 obj\n<< /Length ${cmapF5.length} >>\nstream\n${cmapF5}\nendstream\nendobj\n` +
    `20 0 obj\n<< /Length ${chromeLikeStream.length} >>\nstream\n${chromeLikeStream}\nendstream\nendobj\n%%EOF\n`,
    'latin1',
  )
  const chromeRes = extractPdfText(chromePdf)
  assert.equal(chromeRes.status, 'ok')
  assert.ok(chromeRes.text.includes('2026 ARR $2.4M'), `inline Td must not split digits/words: ${JSON.stringify(chromeRes.text)}`)
  assert.ok(chromeRes.text.includes('星辰智'), `ActualText span must yield clean CJK without corruption: ${JSON.stringify(chromeRes.text)}`)
  assert.ok(!chromeRes.text.includes('†'), `dict hex must never corrupt glyphs: ${JSON.stringify(chromeRes.text)}`)
  assert.ok(/\nSecond line margin 74%/.test(chromeRes.text), `Tm y-shift must insert newline: ${JSON.stringify(chromeRes.text)}`)

  // 2. Two pages both using local font name /F1 with distinct ToUnicode CMaps must NOT overwrite each other
  const cmapA = 'begincmap\n1 beginbfchar\n<01> <0041>\nendbfchar\nendcmap'
  const cmapB = 'begincmap\n1 beginbfchar\n<01> <0042>\nendbfchar\nendcmap'
  const p1 = 'BT /F1 12 Tf <' + '01'.repeat(24) + '> Tj ET'
  const p2 = 'BT /F1 12 Tf <' + '01'.repeat(24) + '> Tj ET'
  const multiFontPdf = Buffer.from(
    '%PDF-1.4\n' +
    '1 0 obj\n<< /Type /Page /Resources << /Font << /F1 10 0 R >> >> /Contents 20 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Page /Resources << /Font << /F1 11 0 R >> >> /Contents 21 0 R >>\nendobj\n' +
    '10 0 obj\n<< /Type /Font /ToUnicode 12 0 R >>\nendobj\n' +
    '11 0 obj\n<< /Type /Font /ToUnicode 13 0 R >>\nendobj\n' +
    `12 0 obj\n<< /Length ${cmapA.length} >>\nstream\n${cmapA}\nendstream\nendobj\n` +
    `13 0 obj\n<< /Length ${cmapB.length} >>\nstream\n${cmapB}\nendstream\nendobj\n` +
    `20 0 obj\n<< /Length ${p1.length} >>\nstream\n${p1}\nendstream\nendobj\n` +
    `21 0 obj\n<< /Length ${p2.length} >>\nstream\n${p2}\nendstream\nendobj\n%%EOF\n`,
    'latin1',
  )
  const multiRes = extractPdfText(multiFontPdf)
  assert.equal(multiRes.status, 'ok')
  assert.ok(multiRes.text.includes('AAAAAAAAAAAAAAAAAAAAAAAA'), `page 1 /F1 must decode to A: ${multiRes.text}`)
  assert.ok(multiRes.text.includes('BBBBBBBBBBBBBBBBBBBBBBBB'), `page 2 /F1 must decode to B: ${multiRes.text}`)

  // 3. PDF 1.5 /Type /ObjStm compressed object stream holding /Font + /Page dicts
  const obj10 = '<< /Type /Font /Subtype /Type0 /ToUnicode 11 0 R >>'
  const obj12 = '<< /Type /Page /Resources << /Font << /F1 10 0 R >> >> /Contents 13 0 R >>'
  const objStmHeader = `10 0 12 ${obj10.length + 1} `
  const objStmComp = zlib.deflateSync(Buffer.from(`${objStmHeader}${obj10}\n${obj12}`, 'latin1'))
  const zhCmap = 'begincmap\n2 beginbfchar\n<0041> <4E2D>\n<0042> <6587>\nendbfchar\nendcmap'
  const objStmPage = 'BT /F1 12 Tf <' + '00410042'.repeat(22) + '> Tj ET'
  const objStmPdf = Buffer.concat([
    Buffer.from(`%PDF-1.5\n1 0 obj\n<< /Type /ObjStm /N 2 /First ${objStmHeader.length} /Filter /FlateDecode /Length ${objStmComp.length} >>\nstream\n`, 'latin1'),
    objStmComp,
    Buffer.from(`\nendstream\nendobj\n11 0 obj\n<< /Length ${zhCmap.length} >>\nstream\n${zhCmap}\nendstream\nendobj\n13 0 obj\n<< /Length ${objStmPage.length} >>\nstream\n${objStmPage}\nendstream\nendobj\n%%EOF\n`, 'latin1'),
  ])
  const objStmRes = extractPdfText(objStmPdf)
  assert.equal(objStmRes.status, 'ok')
  assert.ok(objStmRes.text.includes('中文中文'), `ObjStm font CMap must decode CJK text: ${objStmRes.text}`)

  // 4. Stream payload ending with 0x0d (\r) before \nendstream must honor /Length and not strip binary bytes
  const rawCrPayload = Buffer.from('BT /F1 12 Tf (Trailing CR stream payload preserved cleanly with forty plus chars.) Tj ET\r', 'latin1')
  const crPdf = Buffer.concat([
    Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Page /Contents 2 0 R >>\nendobj\n2 0 obj\n<< /Length ${rawCrPayload.length} >>\nstream\n`, 'latin1'),
    rawCrPayload,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ])
  const crRes = extractPdfText(crPdf)
  assert.equal(crRes.status, 'ok')
  assert.ok(crRes.text.includes('Trailing CR stream payload preserved cleanly'))
})

test('OOXML extractor preserves nested DOCX tables and typed/PPTX line breaks, and directory BP.md escapes pipe filenames', () => {
  // 1. Nested <w:tbl> inside a DOCX cell must not truncate subsequent outer table rows
  const nestedDocxXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
  <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Metrics</w:t></w:r></w:p>
  <w:tbl>
    <w:tr>
      <w:tc><w:p><w:r><w:t>KPI</w:t></w:r></w:p></w:tc>
      <w:tc>
        <w:p><w:r><w:t>Breakdown:</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>SubItem</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      </w:tc>
    </w:tr>
    <w:tr>
      <w:tc><w:p><w:r><w:t>ARR</w:t></w:r></w:p></w:tc>
      <w:tc><w:p><w:r><w:t>$5M</w:t></w:r></w:p></w:tc>
    </w:tr>
  </w:tbl>
  <w:p><w:r><w:t>Gross Margin 72%</w:t><w:br w:type="textWrapping"/><w:t>Net Retention 128%</w:t></w:r></w:p>
</w:body></w:document>`
  const nestedMd = extractDocxMarkdown(buildZip([{ name: 'word/document.xml', content: nestedDocxXml, method: 8 }]))
  assert.match(nestedMd, /\|\s*ARR\s*\|\s*\$5M\s*\|/, `outer row after nested table must stay inside GFM table:\n${nestedMd}`)
  assert.match(nestedMd, /Gross Margin 72%\nNet Retention 128%/, `typed <w:br w:type="textWrapping"/> must emit newline:\n${nestedMd}`)

  // 2. PowerPoint non-self-closing <a:br><a:rPr .../></a:br> must emit newline
  const pptxXml = `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld><p:spTree><p:sp><p:txBody>
    <a:p><a:r><a:t>Revenue 2026</a:t></a:r><a:br><a:rPr lang="en-US"/></a:br><a:r><a:t>Margin 74%</a:t></a:r></a:p>
  </p:txBody></p:sp></p:spTree></p:cSld>
</p:sld>`
  const pptxRes = extractPptxMarkdown(buildZip([{ name: 'ppt/slides/slide1.xml', content: pptxXml, method: 8 }]))
  assert.match(pptxRes.markdown, /Revenue 2026\nMargin 74%/, `PPTX <a:br><a:rPr/></a:br> must emit newline:\n${pptxRes.markdown}`)

  // 3. Pipe `|` in directory filename must be escaped in assembled BP.md GFM index table
  const root = tempDir()
  const ws = path.join(root, 'ws')
  const dir = path.join(root, 'pipe-pack')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, '01|summary.md'), '# Summary\nRevenue plan.')
  const ing = ingestToInbox({ workspace: ws, sourcePath: dir })
  const bp = fs.readFileSync(path.join(ws, ing.bpRel), 'utf8')
  assert.match(bp, /\|\s*1\s*\|\s*01\\\|summary\.md\s*\|/, `pipe in filename must be escaped in BP.md GFM table:\n${bp}`)
})

test('extractPdfText does not truncate BT..ET blocks on ET/BT words inside text strings', () => {
  const ops = [
    'BT',
    '/F1 12 Tf',
    '72 720 Td',
    '(Market ET sizing and BET analysis for B2B SaaS platform growth 2026) Tj',
    '0 -20 Td',
    '(Second line after BT and ET tokens inside text literals) Tj',
    'ET',
  ].join('\n')
  const res = extractPdfText(buildFlatePdf({ textOps: ops }))
  assert.equal(res.status, 'ok')
  assert.ok(res.text.includes('Market ET sizing and BET analysis'), res.text)
  assert.ok(res.text.includes('Second line after BT and ET tokens inside text literals'), res.text)
})

test('extractPdfText inherits /Pages /Resources along /Parent while isolating page /F1 CMaps', () => {
  const cmap1 = 'begincmap\n1 beginbfchar\n<0001> <0041>\nendbfchar\nendcmap'
  const cmap2 = 'begincmap\n1 beginbfchar\n<0001> <005A>\nendbfchar\nendcmap'
  const p1 = `BT /F1 12 Tf <${'0001'.repeat(25)}> Tj ET`
  const p2 = `BT /F1 12 Tf <${'0001'.repeat(25)}> Tj ET`
  const pdf = Buffer.from(
    '%PDF-1.4\n' +
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /Resources << /Font << /F1 10 0 R >> >> >>\nendobj\n' +
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 20 0 R >>\nendobj\n' +
    '4 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 11 0 R >> >> /Contents 21 0 R >>\nendobj\n' +
    '10 0 obj\n<< /Type /Font /ToUnicode 12 0 R >>\nendobj\n' +
    '11 0 obj\n<< /Type /Font /ToUnicode 13 0 R >>\nendobj\n' +
    `12 0 obj\n<< /Length ${cmap1.length} >>\nstream\n${cmap1}\nendstream\nendobj\n` +
    `13 0 obj\n<< /Length ${cmap2.length} >>\nstream\n${cmap2}\nendstream\nendobj\n` +
    `20 0 obj\n<< /Length ${p1.length} >>\nstream\n${p1}\nendstream\nendobj\n` +
    `21 0 obj\n<< /Length ${p2.length} >>\nstream\n${p2}\nendstream\nendobj\n%%EOF\n`,
    'latin1',
  )
  const res = extractPdfText(pdf)
  assert.equal(res.status, 'ok')
  assert.ok(res.text.includes('AAAAAAAAAAAAAAAAAAAAAAAAA'), res.text)
  assert.ok(res.text.includes('ZZZZZZZZZZZZZZZZZZZZZZZZZ'), res.text)
})

test('extractPdfText parses multiline beginbfrange arrays and trailing-dot Tf sizes', () => {
  const cmap = [
    'begincmap',
    '1 beginbfrange',
    '<0001> <0004> [',
    '<0048> <0069>',
    '<0021> <0041>',
    ']',
    'endbfrange',
    'endcmap',
  ].join('\n')
  const ops = `BT /F1 12. Tf <${'0001000200030004'.repeat(12)}> Tj ET`
  const res = extractPdfText(buildFlatePdf({ textOps: ops, cmap }))
  assert.equal(res.status, 'ok')
  assert.ok(res.text.includes('Hi!A'), res.text)
})

test('extractPdfText inserts word spaces on horizontal Td and Tm column advances without splitting inline kerning', () => {
  const ops = [
    'BT',
    '/F1 12 Tf',
    '72 720 Td',
    '(Revenue) Tj 50 0 Td ($120M) Tj 50 0 Td (EBITDA) Tj 50 0 Td ($30M) Tj',
    '1 0 0 1 72 700 Tm (Target) Tj',
    '1 0 0 1 130 700 Tm (2026) Tj',
    '1 0 0 1 72 680 Tm (GrossMargin74PercentInEnterpriseSegment) Tj',
    'ET',
  ].join('\n')
  const res = extractPdfText(buildFlatePdf({ textOps: ops }))
  assert.equal(res.status, 'ok')
  assert.ok(res.text.includes('Revenue $120M EBITDA $30M'), res.text)
  assert.ok(res.text.includes('Target 2026'), res.text)
})

test('extractPdfText ignores literal /Encrypt and endobj/endstream inside streams while rejecting encrypted trailers', () => {
  const textPayload = 'BT /F1 12 Tf (This business plan covers /Encrypt << TLS, backendobj, and endstream stream parsing in 2026.) Tj ET'
  const compressed = zlib.deflateSync(Buffer.from(textPayload, 'latin1'))
  const safePdf = Buffer.concat([
    Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n',
      'latin1',
    ),
    Buffer.from(`4 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    compressed,
    Buffer.from('\nendstream\nendobj\n', 'latin1'),
    Buffer.from(
      `5 0 obj\n<< /Length ${textPayload.length} >>\nstream\n${textPayload}\nendstream\nendobj\n` +
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents [4 0 R 5 0 R] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
      'latin1',
    ),
  ])
  // Use single clean page with uncompressed literal endobj/endstream and /Encrypt << in stream
  const rawOps = 'BT /F1 12 Tf (Security note: /Encrypt << TLS in enterprise SaaS 2026.) Tj ET'
  const streamPdf = Buffer.from(
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n' +
    `4 0 obj\n<< /Length ${rawOps.length} >>\nstream\n${rawOps}\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`,
    'latin1',
  )
  const res = extractPdfText(streamPdf)
  assert.equal(res.status, 'ok')
  assert.ok(res.text.includes('/Encrypt << TLS in enterprise SaaS 2026'), res.text)

  const endobjOps = 'BT /F1 12 Tf (Prefix text before endobj and endstream followed by real revenue $50M in 2026.) Tj ET'
  const endobjPdf = Buffer.from(
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n' +
    `4 0 obj\n<< /Length ${endobjOps.length} >>\nstream\n${endobjOps}\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`,
    'latin1',
  )
  const endobjRes = extractPdfText(endobjPdf)
  assert.equal(endobjRes.status, 'ok')
  assert.ok(endobjRes.text.includes('real revenue $50M in 2026'), endobjRes.text)
  assert.equal(extractPdfText(safePdf).status, 'ok')

  const encRes = extractPdfText(buildFlatePdf({ textOps: 'BT (secret) Tj ET', encrypt: true }))
  assert.equal(encRes.status, 'encrypted_pdf')
})

test('extractPdfText advances by 2-byte CID code width on unmapped glyphs without desynchronizing subsequent characters', () => {
  const cmap = [
    'begincmap',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
    '5 beginbfchar',
    '<0000> <0020>',
    '<0010> <0041>',
    '<0011> <0042>',
    '<0012> <0043>',
    '<0013> <0044>',
    'endbfchar',
    'endcmap',
  ].join('\n')
  const seq = '00100011990000120013'.repeat(12)
  const res = extractPdfText(buildFlatePdf({ textOps: `BT /F1 12 Tf <${seq}> Tj ET`, cmap }))
  assert.equal(res.status, 'ok')
  assert.ok(res.text.includes('ABCDABCD'), res.text)
})

test('extractPdfText resolves inline font dictionaries inside /Resources /Font with /ToUnicode CMaps', () => {
  const cmap = 'begincmap\n4 beginbfchar\n<0001> <0041>\n<0002> <0042>\n<0003> <0043>\n<0004> <0044>\nendbfchar\nendcmap'
  const ops = `BT /F1 12 Tf <${'0001000200030004'.repeat(12)}> Tj ET`
  const pdf = Buffer.from(
    '%PDF-1.4\n' +
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type0 /ToUnicode 4 0 R >> >> >> /Contents 5 0 R >>\nendobj\n' +
    `4 0 obj\n<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream\nendobj\n` +
    `5 0 obj\n<< /Length ${ops.length} >>\nstream\n${ops}\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`,
    'latin1',
  )
  const res = extractPdfText(pdf)
  assert.equal(res.status, 'ok')
  assert.ok(res.text.includes('ABCDABCD'), res.text)
})

test('extractPdfText decodes FlateDecode PNG/TIFF predictors and preserves unmapped ASCII alongside ObjStm /ToUnicode', () => {
  // 1. /FlateDecode + /DecodeParms << /Predictor 12 /Columns 1 >>
  const raw = Buffer.from('BT /F1 12 Tf (Revenue is $42M in 2026 with strong unit economics and cash flow.) Tj ET', 'latin1')
  const pred = Buffer.alloc(raw.length * 2)
  for (let i = 0, prev = 0; i < raw.length; i += 1) {
    const byte = raw[i] ?? 0
    pred[i * 2] = 2 // PNG Up filter
    pred[i * 2 + 1] = (byte - prev) & 0xff
    prev = byte
  }
  const comp = zlib.deflateSync(pred)
  const pdfPred = Buffer.concat([
    Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n' +
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n' +
      '3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n' +
      `4 0 obj << /Length ${comp.length} /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 1 >> >>\nstream\n`,
      'latin1',
    ),
    comp,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ])
  const predRes = extractPdfText(pdfPred)
  assert.equal(predRes.status, 'ok')
  assert.ok(predRes.text.includes('Revenue is $42M in 2026'), predRes.text)

  // 2. PDF 1.5 /Type /ObjStm with /Page + /Font having partial 1-byte /ToUnicode
  const contentRaw = `BT /F1 12 Tf (${'Revenue target is $45M with 72% gross margin. '.repeat(3)}) Tj ET`
  const cmap = 'begincmap\n1 beginbfchar\n<52> <0058>\nendbfchar\nendcmap'
  const o3 = '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>'
  const o5 = '<< /Type /Font /Subtype /Type1 /ToUnicode 6 0 R >>'
  const hdr = `3 0 5 ${o3.length} `
  const stm = zlib.deflateSync(Buffer.from(hdr + o3 + o5, 'latin1'))
  const pdf15 = Buffer.concat([
    Buffer.from('%PDF-1.5\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n', 'latin1'),
    Buffer.from(`4 0 obj << /Length ${contentRaw.length} >>\nstream\n${contentRaw}\nendstream\nendobj\n`, 'latin1'),
    Buffer.from(`6 0 obj << /Length ${cmap.length} >>\nstream\n${cmap}\nendstream\nendobj\n`, 'latin1'),
    Buffer.from(`7 0 obj << /Type /ObjStm /N 2 /First ${hdr.length} /Length ${stm.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    stm,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ])
  const stmRes = extractPdfText(pdf15)
  assert.equal(stmRes.status, 'ok')
  assert.ok(stmRes.text.includes('Xevenue target is $45M with 72% gross margin.'), stmRes.text)
})

function sampleXlsxBuffer() {
  return buildZip([
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="P&amp;L" sheetId="1" r:id="rId1"/>
    <sheet name="KPIs" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/sharedStrings.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3" uniqueCount="3">
  <si><t>Metric</t></si>
  <si><t>FY26</t></si>
  <si><t>Revenue</t><rPh sb="0" eb="2"><t>ignored</t></rPh></si>
</sst>`,
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
    <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>4200</v></c></row>
  </sheetData>
</worksheet>`,
    },
    {
      name: 'xl/worksheets/sheet2.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>GM%</t></is></c><c r="C1"><v>0.72</v></c></row>
  </sheetData>
</worksheet>`,
    },
  ])
}

// BUG-440 regression
test('extractDocxMarkdown and extractPptxMarkdown do not leak raw XML on self-closing w:t and a:t tags', () => {
  const docx = buildZip([
    {
      name: 'word/document.xml',
      content: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
        <w:p><w:r><w:t xml:space="preserve" /></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Clean Business Plan</w:t></w:r></w:p>
        <w:p><w:r><w:t xml:space="preserve">Keep </w:t></w:r><w:r><w:t/></w:r><w:r><w:t>Spaces</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p w:rsidR="1"/><w:p><w:r><w:t xml:space="preserve" /></w:r><w:r><w:t>CellOk</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      </w:body></w:document>`,
    },
  ])
  const md = extractDocxMarkdown(docx)
  assert.doesNotMatch(md, /<\/?w:/)
  assert.ok(md.includes('Clean Business Plan'), md)
  assert.ok(md.includes('Keep Spaces'), md)
  assert.ok(md.includes('| CellOk |'), md)

  const pptx = buildZip([
    {
      name: 'ppt/slides/slide1.xml',
      content: `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t xml:space="preserve" /></a:r><a:r><a:rPr b="1"/><a:t>Real Slide Title</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
      </p:sld>`,
    },
  ])
  const ppt = extractPptxMarkdown(pptx)
  assert.doesNotMatch(ppt.markdown, /<\/?a:/)
  assert.ok(ppt.markdown.includes('Real Slide Title'), ppt.markdown)
})

// BUG-441 regression
test('extractDocxMarkdown unwraps mc:Choice and drops mc:Fallback inside mc:AlternateContent', () => {
  const docx = buildZip([
    {
      name: 'word/document.xml',
      content: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
        <w:body>
          <mc:AlternateContent>
            <mc:Choice Requires="wps"><w:p><w:r><w:t>Target ARR $25M</w:t></w:r></w:p></mc:Choice>
            <mc:Fallback><w:p><w:r><w:t>Target ARR $25M</w:t></w:r></w:p></mc:Fallback>
          </mc:AlternateContent>
          <mc:AlternateContent>
            <mc:Fallback><w:p><w:r><w:t>Fallback Only Note</w:t></w:r></w:p></mc:Fallback>
          </mc:AlternateContent>
        </w:body>
      </w:document>`,
    },
  ])
  const md = extractDocxMarkdown(docx)
  assert.equal(md.match(/Target ARR \$25M/g)?.length ?? 0, 1, md)
  assert.ok(md.includes('Fallback Only Note'), md)
})

// BUG-449 regression
test('extractDocxMarkdown excludes tracked w:del and w:moveFrom deletions while keeping w:ins text', () => {
  const docx = buildZip([
    {
      name: 'word/document.xml',
      content: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
        <w:p>
          <w:r><w:t>Gross margin is </w:t></w:r>
          <w:del w:id="1"><w:r><w:t>40%</w:t></w:r></w:del>
          <w:moveFrom w:id="2"><w:r><w:t> OLD-MOVED</w:t></w:r></w:moveFrom>
          <w:ins w:id="3"><w:r><w:t>65%</w:t></w:r></w:ins>
        </w:p>
      </w:body></w:document>`,
    },
  ])
  const md = extractDocxMarkdown(docx)
  assert.ok(md.includes('Gross margin is 65%'), md)
  assert.doesNotMatch(md, /40%|OLD-MOVED/)
})

// BUG-465 regression
test('extractPptxMarkdown skips hidden slides marked with show="0" or show="false"', () => {
  const pptx = buildZip([
    {
      name: 'ppt/presentation.xml',
      content: `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:sldIdLst>
          <p:sldId id="256" r:id="rId1"/>
          <p:sldId id="257" r:id="rId2"/>
          <p:sldId id="258" r:id="rId3"/>
        </p:sldIdLst>
      </p:presentation>`,
    },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      content: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
        <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/>
      </Relationships>`,
    },
    {
      name: 'ppt/slides/slide1.xml',
      content: '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Visible One</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    },
    {
      name: 'ppt/slides/slide2.xml',
      content: '<p:sld show="0" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Secret Hidden Draft</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    },
    {
      name: 'ppt/slides/slide3.xml',
      content: '<p:sld show="false" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Also Hidden</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    },
  ])
  const ppt = extractPptxMarkdown(pptx)
  assert.equal(ppt.slideCount, 1)
  assert.ok(ppt.markdown.includes('Visible One'), ppt.markdown)
  assert.doesNotMatch(ppt.markdown, /Secret Hidden Draft|Also Hidden/)
})

// BUG-474 regression
test('extractDocxMarkdown and extractPptxMarkdown ignore nodes inside XML comments', () => {
  const docx = buildZip([
    {
      name: 'word/document.xml',
      content: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
        <!-- <w:p><w:r><w:t>LEAKED COMMENTED DOCX</w:t></w:r></w:p> -->
        <w:p><w:r><w:t>Live &lt;!-- escaped --&gt; Body</w:t></w:r></w:p>
      </w:body></w:document>`,
    },
  ])
  const md = extractDocxMarkdown(docx)
  assert.doesNotMatch(md, /LEAKED COMMENTED DOCX/)
  assert.ok(md.includes('Live <!-- escaped --> Body'), md)

  const pptx = buildZip([
    {
      name: 'ppt/slides/slide1.xml',
      content: `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld>
        <!-- <a:p><a:r><a:t>LEAKED COMMENTED PPTX</a:t></a:r></a:p> -->
        <p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Live Slide</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
    },
  ])
  const ppt = extractPptxMarkdown(pptx)
  assert.doesNotMatch(ppt.markdown, /LEAKED COMMENTED PPTX/)
  assert.ok(ppt.markdown.includes('Live Slide'), ppt.markdown)
})

// BUG-476 regression
test('extractDocxMarkdown appends user footnotes and endnotes while skipping separator entries', () => {
  const docx = buildZip([
    {
      name: 'word/document.xml',
      content: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
        <w:p><w:r><w:t>Main Contract Claim</w:t></w:r></w:p>
      </w:body></w:document>`,
    },
    {
      name: 'word/footnotes.xml',
      content: `<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:footnote w:type="separator" w:id="-1"/>
        <w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:t>SEP-IGNORE</w:t></w:r></w:p></w:footnote>
        <w:footnote w:id="1"><w:p><w:r><w:t>Unit economics assume $18 CAC.</w:t></w:r></w:p></w:footnote>
      </w:footnotes>`,
    },
    {
      name: 'word/endnotes.xml',
      content: `<w:endnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:endnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:t>CONT-IGNORE</w:t></w:r></w:p></w:endnote>
        <w:endnote w:id="1"><w:p><w:r><w:t>Audited FY25 Appendix B.</w:t></w:r></w:p></w:endnote>
      </w:endnotes>`,
    },
  ])
  const md = extractDocxMarkdown(docx)
  assert.ok(md.includes('Unit economics assume $18 CAC.'), md)
  assert.ok(md.includes('Audited FY25 Appendix B.'), md)
  assert.doesNotMatch(md, /SEP-IGNORE|CONT-IGNORE/)
})

// BUG-438 regression
test('ingestToInbox converts Excel spreadsheets inside folders while rejecting standalone Excel files', () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const folder = path.join(root, 'bp-with-excel')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(folder, { recursive: true })
  const xlsxPath = path.join(folder, '02-financials.xlsx')
  fs.writeFileSync(path.join(folder, '01-plan.md'), '# Expansion Plan\nTarget 50 stores in 2026.\n')
  fs.writeFileSync(xlsxPath, sampleXlsxBuffer())
  fs.writeFileSync(path.join(folder, '03-metrics.csv'), 'Region,Stores\nEast,30\nSouth,20\n')

  assert.throws(
    () => ingestToInbox({ workspace: ws, sourcePath: xlsxPath }),
    err => errorCode(err) === 'unsupported_standalone_excel',
  )

  const res = ingestToInbox({ workspace: ws, sourcePath: folder })
  assert.equal(res.summary.converted, 3)
  const manifest = readManifest(path.join(ws, res.manifestRel))
  const xlsxRec = manifest.files.find(f => f.relPath === '02-financials.xlsx')
  assert.ok(xlsxRec, 'the manifest records the converted spreadsheet')
  assert.equal(xlsxRec.status, 'converted')
  assert.ok(fs.existsSync(path.join(ws, res.inboxRel, xlsxRec.rawRel)))
  const extractedXlsx = fs.readFileSync(path.join(ws, res.inboxRel, xlsxRec.extractedRel), 'utf8')
  assert.ok(extractedXlsx.includes('Revenue') && extractedXlsx.includes('4200'), extractedXlsx)
  assert.doesNotMatch(extractedXlsx, /ignored/) // <rPh> phonetic furigana excluded
  const bp = fs.readFileSync(path.join(ws, res.bpRel), 'utf8')
  assert.ok(bp.includes('02-financials.xlsx') && bp.includes('03-metrics.csv'), bp)
})

// BUG-446 regression
test('ingestToInbox does not count unsupported asset files toward maxFiles limit', () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const folder = path.join(root, 'assets-heavy')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(path.join(folder, 'images'), { recursive: true })
  fs.writeFileSync(path.join(folder, 'plan.md'), '# Core Plan\nNarrative document.\n')
  for (let i = 0; i < 12; i += 1) {
    fs.writeFileSync(path.join(folder, 'images', `shot-${i}.png`), 'PNGDATA')
  }
  const res = ingestToInbox({ workspace: ws, sourcePath: folder, limits: { ...INGEST_LIMITS, maxFiles: 3 } })
  assert.equal(res.summary.converted, 1)
  assert.equal(res.summary.skipped, 12)
})

function encodeAscii85(buf: Buffer): Buffer {
  let out = ''
  for (let i = 0; i < buf.length; i += 4) {
    const chunkLen = Math.min(4, buf.length - i)
    const b0 = buf[i] ?? 0
    const b1 = buf[i + 1] ?? 0
    const b2 = buf[i + 2] ?? 0
    const b3 = buf[i + 3] ?? 0
    const val = (((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0)
    if (chunkLen === 4 && val === 0) {
      out += 'z'
      continue
    }
    const digits = []
    let rem = val
    for (let k = 0; k < 5; k += 1) {
      digits.unshift(String.fromCharCode((rem % 85) + 33))
      rem = Math.floor(rem / 85)
    }
    out += digits.slice(0, chunkLen + 1).join('')
  }
  return Buffer.from(`${out}~>`, 'latin1')
}

test('extractPdfText handles ASCII85Decode with z/trailing chunks, PNG Paeth/Sub/Avg predictors, TIFF predictor, and indirect Length', () => {
  // Build raw PNG rows of width 4 bytes using filters: Sub (1), Avg (3), Paeth (4).
  const textBody = 'BT /F1 12 Tf (ASCII85 Paeth & TIFF revenue $99M grows 20% YoY!) Tj ET\x00\x00\x00\x00'
  const paddedLen = Math.ceil(textBody.length / 4) * 4
  const padded = Buffer.alloc(paddedLen, 0x20)
  Buffer.from(textBody, 'latin1').copy(padded)
  const cols = 4
  const numRows = padded.length / cols
  const pngEncoded = Buffer.alloc(numRows * (cols + 1))
  const paeth = (a: number, b: number, c: number): number => {
    const p = a + b - c
    const pa = Math.abs(p - a)
    const pb = Math.abs(p - b)
    const pc = Math.abs(p - c)
    return pa <= pb && pa <= pc ? a : (pb <= pc ? b : c)
  }
  for (let r = 0; r < numRows; r += 1) {
    const filter = r % 3 === 0 ? 1 : (r % 3 === 1 ? 3 : 4)
    pngEncoded[r * (cols + 1)] = filter
    for (let j = 0; j < cols; j += 1) {
      const cur = padded[r * cols + j] ?? 0
      const left = j > 0 ? (padded[r * cols + j - 1] ?? 0) : 0
      const above = r > 0 ? (padded[(r - 1) * cols + j] ?? 0) : 0
      const upLeft = r > 0 && j > 0 ? (padded[(r - 1) * cols + j - 1] ?? 0) : 0
      let predByte = 0
      if (filter === 1) predByte = left
      else if (filter === 3) predByte = (left + above) >> 1
      else if (filter === 4) predByte = paeth(left, above, upLeft)
      pngEncoded[r * (cols + 1) + 1 + j] = (cur - predByte) & 0xff
    }
  }
  const comp = zlib.deflateSync(pngEncoded)
  const a85 = encodeAscii85(comp)
  const indirectLengthPdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n', 'latin1'),
    Buffer.from('3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n5 0 obj << /Predictor 15 /Columns 4 >> endobj\n', 'latin1'),
    Buffer.from(`6 0 obj ${a85.length} endobj\n4 0 obj << /Length 6 0 R /Filter [/ASCII85Decode /FlateDecode] /DecodeParms 5 0 R >>\nstream\n`, 'latin1'),
    a85,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ])
  const res1 = extractPdfText(indirectLengthPdf)
  assert.equal(res1.status, 'ok')
  assert.ok(res1.text.includes('ASCII85 Paeth'), res1.text)

  // TIFF predictor 2 + no explicit /Length fallback
  const tiffPlain = Buffer.from('BT /F1 12 Tf (TIFF horizontal differencing keeps ARR $12M intact!) Tj ET ', 'latin1')
  const rowWidth = 8
  const tiffDiff = Buffer.from(tiffPlain.subarray(0, Math.floor(tiffPlain.length / rowWidth) * rowWidth))
  for (let off = 0; off < tiffDiff.length; off += rowWidth) {
    for (let j = rowWidth - 1; j >= 1; j -= 1) {
      tiffDiff[off + j] = ((tiffDiff[off + j] ?? 0) - (tiffDiff[off + j - 1] ?? 0)) & 0xff
    }
  }
  const tiffComp = zlib.deflateSync(tiffDiff)
  const tiffPdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n', 'latin1'),
    Buffer.from('3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n4 0 obj << /Filter /FlateDecode /DecodeParms << /Predictor 2 /Columns 8 >> >>\nstream\n', 'latin1'),
    tiffComp,
    Buffer.from('\r\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ])
  const res2 = extractPdfText(tiffPdf)
  assert.equal(res2.status, 'ok')
  assert.ok(res2.text.includes('TIFF horizontal differencing'), res2.text)
})

test('extractPptxMarkdown and extractXlsxMarkdown cover drawing tables, formula cells, fallback sheet scan, and empty archives', () => {
  const pptxWithTable = buildZip([{
    name: 'ppt/slides/slide1.xml',
    content: `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree><a:tbl><a:tr><a:tc><a:txBody><a:p><a:r><a:t>Item</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>Value</a:t></a:r></a:p></a:txBody></a:tc></a:tr>
      <a:tr><a:tc><a:txBody><a:p><a:r><a:t>ARR</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>$8M</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></p:spTree></p:cSld></p:sld>`,
  }])
  const pptMd = extractPptxMarkdown(pptxWithTable).markdown
  assert.ok(pptMd.includes('| Item | Value |') && pptMd.includes('| ARR | $8M |'), pptMd)

  const docxSelfClosingAlt = buildZip([{
    name: 'word/document.xml',
    content: '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><w:body><mc:AlternateContent/><w:p><w:r><w:t>AfterAlt</w:t></w:r></w:p></w:body></w:document>',
  }])
  assert.ok(extractDocxMarkdown(docxSelfClosingAlt).includes('AfterAlt'))

  const xlsxFallback = buildZip([{
    name: 'xl/worksheets/sheet1.xml',
    content: `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
      <row r="1"><c r="A1" t="b"><v>1</v></c><c r="B1"><f>SUM(A2:A5)</f></c></row>
    </sheetData></worksheet>`,
  }])
  const xlsxMd = extractXlsxMarkdown(xlsxFallback).markdown
  assert.ok(xlsxMd.includes('TRUE') && xlsxMd.includes('=SUM(A2:A5)'), xlsxMd)

  assert.throws(
    () => extractXlsxMarkdown(buildZip([{ name: 'docProps/app.xml', content: '<Properties/>' }])),
    err => errorCode(err) === 'corrupt_archive',
  )
})

test('ingestToInbox and assertContainedInbox cover empty formats, quoted CSV, binary xls, depth limits, and inbox guards', () => {
  const root = tempDir()
  const ws = path.join(root, 'ws')
  const folder = path.join(root, 'mix')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(folder, { recursive: true })

  fs.writeFileSync(path.join(folder, 'empty.docx'), buildZip([{ name: 'word/document.xml', content: '<w:document><w:body/></w:document>' }]))
  fs.writeFileSync(path.join(folder, 'empty.pptx'), buildZip([{ name: 'ppt/slides/slide1.xml', content: '<p:sld><p:cSld><p:spTree/></p:cSld></p:sld>' }]))
  fs.writeFileSync(path.join(folder, 'empty.xlsx'), buildZip([{ name: 'xl/worksheets/sheet1.xml', content: '<worksheet><sheetData/></worksheet>' }]))
  fs.writeFileSync(path.join(folder, 'empty.csv'), '')
  fs.writeFileSync(path.join(folder, 'legacy.xls'), 'BINARY')
  fs.writeFileSync(path.join(folder, 'quoted.csv'), '\uFEFF"Col ""1""",Col2\r\n"A,B",42\r\n')

  const res = ingestToInbox({ workspace: ws, sourcePath: folder })
  assert.equal(res.summary.converted, 2)
  assert.equal(res.summary.rawOnly, 1)
  const bp = fs.readFileSync(path.join(ws, res.bpRel), 'utf8')
  assert.ok(bp.includes('legacy.xls') && bp.includes('quoted.csv'), bp)

  const okInbox = assertContainedInbox(ws, res.inboxRel)
  assert.ok(fs.existsSync(okInbox))

  assert.throws(() => assertContainedInbox(ws, ''), err => errorCode(err) === 'invalid_inbox')
  assert.throws(() => assertContainedInbox(ws, path.join(ws, 'runs', '_inbox-missing')), err => errorCode(err) === 'inbox_not_found')
  const badManifestInbox = path.join(ws, 'runs', '_inbox-badjson')
  fs.mkdirSync(badManifestInbox, { recursive: true })
  fs.writeFileSync(path.join(badManifestInbox, 'BP.md'), '# ok\n')
  fs.writeFileSync(path.join(badManifestInbox, 'manifest.json'), '{bad')
  assert.throws(() => assertContainedInbox(ws, badManifestInbox), err => errorCode(err) === 'invalid_inbox')

  const deep = path.join(root, 'deep')
  fs.mkdirSync(deep, { recursive: true })
  let cur = deep
  for (let i = 0; i < 9; i += 1) {
    cur = path.join(cur, `d${i}`)
    fs.mkdirSync(cur, { recursive: true })
  }
  fs.writeFileSync(path.join(cur, 'plan.md'), '# Deep')
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: deep }), err => errorCode(err) === 'directory_too_deep')
})

test('extractPdfText isolates per-page Type0 ToUnicode CMaps from standard Type1 fonts sharing F1', () => {
  const cmap1 = 'begincmap\n1 beginbfchar\n<0001> <0058>\nendbfchar\nendcmap'
  const p1 = 'BT /F1 12 Tf <0001> Tj ET'
  const p2 = 'BT /F1 12 Tf (FY2026 Revenue: $42.5M, Gross Margin: 74% across enterprise accounts) Tj ET'
  const pdf = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /Contents 8 0 R >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type0 /ToUnicode 9 0 R >> endobj',
    `6 0 obj << /Length ${p1.length} >>\nstream\n${p1}\nendstream\nendobj`,
    '7 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `8 0 obj << /Length ${p2.length} >>\nstream\n${p2}\nendstream\nendobj`,
    `9 0 obj << /Length ${cmap1.length} >>\nstream\n${cmap1}\nendstream\nendobj`,
    'trailer << /Root 1 0 R >>\n%%EOF',
  ].join('\n'), 'latin1')

  const out = extractPdfText(pdf)
  assert.equal(out.status, 'ok')
  assert.match(out.text, /X/)
  assert.match(out.text, /FY2026 Revenue: \$42\.5M, Gross Margin: 74%/)

  // Boundary: parent page /Resources /Font ToUnicode overridden on child page by standard Type1 /F1.
  const childOverridePdf = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Resources << /Font << /F1 4 0 R >> >> /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type0 /ToUnicode 7 0 R >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `6 0 obj << /Length ${p2.length} >>\nstream\n${p2}\nendstream\nendobj`,
    `7 0 obj << /Length ${cmap1.length} >>\nstream\n${cmap1}\nendstream\nendobj`,
    'trailer << /Root 1 0 R >>\n%%EOF',
  ].join('\n'), 'latin1')
  const childOut = extractPdfText(childOverridePdf)
  assert.equal(childOut.status, 'ok')
  assert.match(childOut.text, /FY2026 Revenue: \$42\.5M/)

  // Inline Type1 font override without /ToUnicode also clears inherited CMap.
  const inlineOverridePdf = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Resources << /Font << /F1 4 0 R >> >> /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 >> >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type0 /ToUnicode 6 0 R >> endobj',
    `5 0 obj << /Length ${p2.length} >>\nstream\n${p2}\nendstream\nendobj`,
    `6 0 obj << /Length ${cmap1.length} >>\nstream\n${cmap1}\nendstream\nendobj`,
    'trailer << /Root 1 0 R >>\n%%EOF',
  ].join('\n'), 'latin1')
  assert.equal(extractPdfText(inlineOverridePdf).status, 'ok')
})

test('golden real-producer corpus (headless Chrome PDF, rich DOCX, rich PPTX) stays compact (<150KB) and extracts faithfully', () => {
  const corpusDir = path.join(ROOT, 'tests/fixtures/ingest')
  const pdfPath = path.join(corpusDir, 'bp-zh-en-chrome.pdf')
  const docxPath = path.join(corpusDir, 'bp-rich.docx')
  const pptxPath = path.join(corpusDir, 'bp-deck.pptx')

  const totalBytes = [pdfPath, docxPath, pptxPath].reduce((sum, f) => sum + fs.statSync(f).size, 0)
  assert.ok(totalBytes > 0 && totalBytes < 150 * 1024, `golden corpus size ${totalBytes} bytes must stay under 150KB`)

  // 1. Real headless Chrome Skia PDF (multi-page ZH+EN, FlateDecode + real /ToUnicode CMaps)
  const pdfBuf = fs.readFileSync(pdfPath)
  assert.match(pdfBuf.toString('latin1'), /Skia\/PDF|Chromium/i, 'bp-zh-en-chrome.pdf must be produced by real Chrome/Skia')
  const pdfOut = extractPdfText(pdfBuf)
  assert.equal(pdfOut.status, 'ok', `Chrome PDF extraction failed: ${JSON.stringify(pdfOut)}`)
  assert.equal(pdfOut.pageCount, 2)
  assert.match(pdfOut.text, /星辰智算 2026 商业计划书/)
  assert.match(pdfOut.text, /StellarGrid BP/)
  assert.match(pdfOut.text, /\$2\.4M/)
  assert.match(pdfOut.text, /FY2025/)
  assert.match(pdfOut.text, /FY2026E/)
  assert.match(pdfOut.text, /76%/)
  assert.match(pdfOut.text, /第二页：扩张边界与风险/)
  assert.match(pdfOut.text, /500k EUR/)

  // 2. Spec-rich DOCX: nested tables, self-closing <w:t/>, <mc:AlternateContent>, stripped <w:del> & comments, footnotes
  const docxMd = extractDocxMarkdown(fs.readFileSync(docxPath))
  assert.match(docxMd, /# StellarGrid 2026 Commercial Plan/)
  assert.match(docxMd, /Target ARR is \$2\.4M in 2026\./)
  assert.match(docxMd, /Choice KPI: Runway 18 months/)
  assert.doesNotMatch(docxMd, /DELETED_NUMBER/, '<w:del> tracked deletions must not leak')
  assert.doesNotMatch(docxMd, /MUST_NOT_LEAK_COMMENT/, 'XML comments must not leak')
  assert.doesNotMatch(docxMd, /FALLBACK_DUPLICATE_TEXT/, '<mc:Fallback> must not duplicate <mc:Choice>')
  assert.match(docxMd, /DACH Pilot/)
  assert.match(docxMd, /Nested Tier A/)
  assert.match(docxMd, /300k EUR/)
  assert.match(docxMd, /Footnote 1: Audited Q4 baseline cash is 600k EUR\./)

  // 3. Spec-rich PPTX: hidden slide skipped, <a:br/> line break preserved, speaker notes included
  const pptxOut = extractPptxMarkdown(fs.readFileSync(pptxPath))
  assert.equal(pptxOut.slideCount, 2, 'hidden slide show="0" must be skipped')
  assert.match(pptxOut.markdown, /StellarGrid Series A\nFY2026 Target \$2\.4M/)
  assert.doesNotMatch(pptxOut.markdown, /Hidden Backup Slide Appendix/)
  assert.match(pptxOut.markdown, /DACH Go-To-Market Milestones/)
  assert.match(pptxOut.markdown, /Speaker Notes: Speaker note: Confirm credit line before Q3 hiring\./)

  // 4. End-to-end directory ingestToInbox over the real golden corpus produces clean BP.md + manifest
  const ws = tempDir('bsim-golden-ws-')
  try {
    const res = ingestToInbox({ workspace: ws, sourcePath: corpusDir })
    assert.equal(res.summary.scannedPdf, 0)
    const manifest = readManifest(path.join(ws, res.manifestRel))
    const byName = new Map(manifest.files.map(f => [f.relPath, f] as const))
    for (const name of ['bp-zh-en-chrome.pdf', 'bp-rich.docx', 'bp-deck.pptx']) {
      assert.equal(byName.get(name)?.status, 'converted', `golden doc ${name} must convert cleanly`)
    }
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

test('deterministic seeded fuzzing over PDF content-stream operators and OOXML XML constructs never crashes or corrupts payloads', () => {
  // Deterministic LCG PRNG (repeatable across every run)
  let seed = 0x5eed2026
  const nextInt = (max: number): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % max
  }
  const pick = (arr: string[]): string => arr[nextInt(arr.length)] ?? ''

  // 1. 40 seeded PDF content-stream permutations (nested parens, comments, Td/TD/Tm/TJ, FlateDecode)
  for (let i = 0; i < 40; i += 1) {
    const marker = `FUZZ_PDF_${i}_ARR_${100 + i}K_COMMERCIAL_PLAN_PAYLOAD_SECTION`
    const comment = pick(['% BT fake comment\n', '% ET (unbalanced\n', ''])
    const opPrefix = pick([
      '1 0 0 1 72 720 Tm ',
      '10 0 Td ',
      '0 -14 TD ',
      '0 -12 Td T* ',
    ])
    const emit = pick([
      `(${marker}) Tj`,
      `[(${marker.slice(0, 8)}) -20 (${marker.slice(8)})] TJ`,
      `/Span << /ActualText (${marker}) >> BDC (X) Tj EMC`,
      `(${marker} \\(note\\)) Tj`,
    ])
    const rawStream = `${comment}BT\n/F1 12 Tf\n${opPrefix}\n${emit}\nET\n`
    const compressed = i % 2 === 0
    const payload = compressed ? zlib.deflateSync(Buffer.from(rawStream, 'latin1')) : Buffer.from(rawStream, 'latin1')
    const filter = compressed ? '/Filter /FlateDecode ' : ''
    const head = Buffer.from([
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      `5 0 obj << ${filter}/Length ${payload.length} >>\nstream\n`,
    ].join('\n'), 'latin1')
    const tail = Buffer.from('\nendstream\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1')
    const out = extractPdfText(Buffer.concat([head, payload, tail]))
    assert.equal(out.status, 'ok', `seeded PDF fuzz #${i} failed: ${JSON.stringify(out)}`)
    assert.ok(out.text.includes(marker), `seeded PDF fuzz #${i} lost marker ${marker}: got ${JSON.stringify(out.text)}`)
  }

  // 2. 40 PRNG-seeded OOXML DOCX permutations: comments wrapping <w:p><w:r><w:t>,
  // <w:del> wrapping <w:r><w:t>, <mc:AlternateContent>, self-closing <w:t/>,
  // entities, and nested tables.
  for (let i = 0; i < 40; i += 1) {
    const marker = `FUZZ_DOCX_${i}_VAL_${200 + i}`
    const hasComment = nextInt(2) === 0
    const hasDel = nextInt(2) === 0
    const hasAlt = nextInt(2) === 0
    const noiseComment = hasComment ? `<!-- <w:p><w:r><w:t>LEAK_${i}</w:t></w:r></w:p> -->` : ''
    const delBlock = hasDel ? `<w:del w:id="${i}"><w:r><w:t>DEL_${i}</w:t></w:r></w:del>` : ''
    const altBlock = hasAlt
      ? `<mc:AlternateContent><mc:Choice Requires="w14"><w:p><w:r><w:t>ALT_${i}</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>FB_${i}</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent>`
      : ''
    const selfClose = '<w:r><w:t xml:space="preserve"/></w:r>'
    const bodyXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
  <w:body>
    ${noiseComment}
    <w:p>${selfClose}${delBlock}<w:r><w:t>${marker} &amp; &#x24;${i}</w:t></w:r></w:p>
    ${altBlock}
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>CELL_${i}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body>
</w:document>`
    const buf = buildZip([{ name: 'word/document.xml', content: bodyXml }])
    const md = extractDocxMarkdown(buf)
    assert.ok(md.includes(`${marker} & $${i}`), `seeded DOCX fuzz #${i} lost marker/entity: ${md}`)
    assert.ok(md.includes(`CELL_${i}`), `seeded DOCX fuzz #${i} lost table cell: ${md}`)
    assert.ok(!md.includes(`LEAK_${i}`), `seeded DOCX fuzz #${i} leaked XML comment`)
    assert.ok(!md.includes(`DEL_${i}`), `seeded DOCX fuzz #${i} leaked <w:del>`)
    if (hasAlt) {
      assert.ok(md.includes(`ALT_${i}`) && !md.includes(`FB_${i}`), `seeded DOCX fuzz #${i} mis-handled AlternateContent`)
    }
  }
})

test('extractPdfText decodes ASCII85 z-zeroes, octal/continuation/UTF-16BE literals, quote operators, and outside-BT tokens', () => {
  // 1. ASCII85 stream containing 'z' zero quad followed by FlateDecode or raw ASCII85 text
  const rawPayload = 'BT /F1 12 Tf (Hello (nested) \\101\\\r\nLine2) \' <424344> \' '
    + '(\xfe\xff\x00Z\x00Y\x00X Business Plan Revenue 2026) Tj ET'
  const padded = Buffer.concat([Buffer.alloc(4, 0), Buffer.from(rawPayload, 'latin1')])
  const a85Chunks = ['z']
  const rest = padded.subarray(4)
  for (let i = 0; i < rest.length; i += 4) {
    const slice = rest.subarray(i, Math.min(i + 4, rest.length))
    const len = slice.length
    const b0 = slice[0] ?? 0
    const b1 = slice[1] ?? 0
    const b2 = slice[2] ?? 0
    const b3 = slice[3] ?? 0
    let val = (((b0 << 24) >>> 0) + (b1 << 16) + (b2 << 8) + b3) >>> 0
    const chars = new Array(5)
    for (let k = 4; k >= 0; k -= 1) {
      chars[k] = String.fromCharCode((val % 85) + 33)
      val = Math.floor(val / 85)
    }
    a85Chunks.push(chars.slice(0, len + 1).join(''))
  }
  const a85Stream = `${a85Chunks.join('')}~>`
  const a85Pdf = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Filter /ASCII85Decode /Length ${a85Stream.length} >>\nstream\n${a85Stream}\nendstream\nendobj`,
    'trailer << /Root 1 0 R >>\n%%EOF\n',
  ].join('\n'), 'latin1')
  const out = extractPdfText(a85Pdf)
  assert.equal(out.status, 'ok')
  assert.ok(out.text.includes('Hello (nested) ALine2'), `expected octal+continuation+nested literal: ${out.text}`)
  assert.ok(out.text.includes('BCD'), `expected hex quote operator: ${out.text}`)
  assert.ok(out.text.includes('ZYX Business Plan Revenue 2026'), `expected UTF-16BE literal: ${out.text}`)

  // 2. Outside-BT hex/array tokens and unclosed tokens do not crash or swallow BT content
  const outsideStream = '<deadbeef> [1 2 (abc)] /Tag << /Other 1 >> BDC EMC BT /F1 12 Tf (Valid Revenue Plan For Enterprise SaaS Customers 2026) Tj ET'
  const outsidePdf = Buffer.from([
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Length ${outsideStream.length} >>\nstream\n${outsideStream}\nendstream\nendobj`,
    'trailer << /Root 1 0 R >>\n%%EOF\n',
  ].join('\n'), 'latin1')
  const out2 = extractPdfText(outsidePdf)
  assert.equal(out2.status, 'ok')
  assert.ok(out2.text.includes('Valid Revenue Plan For Enterprise SaaS Customers 2026'))
})

test('ingestToInbox and assertContainedInbox reject malformed source paths, formats, limits, encrypted/empty files, and invalid inbox layouts', () => {
  const ws = tempDir('bsim-ingest-edges-ws-')
  const srcDir = tempDir('bsim-ingest-edges-src-')

  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: '' }), err => errorCode(err) === 'invalid_source_path')
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: path.join(srcDir, 'missing.md') }), err => errorCode(err) === 'source_not_found')
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: path.parse(srcDir).root }), err => errorCode(err) === 'sensitive_source_path')

  const png = path.join(srcDir, 'slide.png')
  fs.writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: png }), err => errorCode(err) === 'unsupported_format')

  const bigMd = path.join(srcDir, 'big.md')
  fs.writeFileSync(bigMd, 'x'.repeat(2048))
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: bigMd, limits: { maxFileBytes: 512 } }), err => errorCode(err) === 'file_too_large')

  const emptyMd = path.join(srcDir, 'empty.md')
  fs.writeFileSync(emptyMd, '   \n\t  \n')
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: emptyMd }), err => errorCode(err) === 'empty_bp')

  const encPdf = path.join(srcDir, 'locked.pdf')
  fs.writeFileSync(encPdf, '%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF\n')
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: encPdf }), err => errorCode(err) === 'encrypted_pdf')

  // Directory with one oversized file fails closed with zero residue
  const bigDir = path.join(srcDir, 'big-folder')
  fs.mkdirSync(bigDir)
  fs.writeFileSync(path.join(bigDir, 'plan.md'), 'A'.repeat(2048))
  assert.throws(() => ingestToInbox({ workspace: ws, sourcePath: bigDir, limits: { maxFileBytes: 512 } }), err => errorCode(err) === 'file_too_large')

  // assertContainedInbox rejects non-directory inbox and missing BP.md/manifest.json
  const runsDir = path.join(ws, 'runs')
  fs.mkdirSync(runsDir, { recursive: true })
  const fakeInboxFile = path.join(runsDir, '_inbox-file')
  fs.writeFileSync(fakeInboxFile, 'not a dir')
  assert.throws(() => assertContainedInbox(ws, fakeInboxFile), err => errorCode(err) === 'invalid_inbox')

  const emptyInbox = path.join(runsDir, '_inbox-empty')
  fs.mkdirSync(emptyInbox)
  assert.throws(() => assertContainedInbox(ws, emptyInbox), err => errorCode(err) === 'invalid_inbox')

  const badBpDir = path.join(runsDir, '_inbox-badbp')
  fs.mkdirSync(path.join(badBpDir, 'BP.md'), { recursive: true })
  fs.writeFileSync(path.join(badBpDir, 'manifest.json'), '{}')
  assert.throws(() => assertContainedInbox(ws, badBpDir), err => errorCode(err) === 'invalid_inbox')
})


test('a 200+ row CSV records its truncation like XLSX', () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const folder = path.join(root, 'csv-truncation')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, '01-plan.md'), '# Plan\n\nNarrative business plan.\n')
  const rows = ['id,name']
  for (let i = 1; i <= 250; i += 1) rows.push(`${i},row-${i}`)
  fs.writeFileSync(path.join(folder, '02-data.csv'), `${rows.join('\n')}\n`)

  const res = ingestToInbox({ workspace: ws, sourcePath: folder })
  const record = res.files.find(f => f.relPath === '02-data.csv')
  assert.ok(record)
  assert.equal(record.truncated, true)
  const extracted = fs.readFileSync(path.join(ws, res.inboxRel, record.extractedRel!), 'utf8')
  assert.match(extracted, /> Truncated to first 200 rows/)
  assert.equal(extracted.includes('row-250'), false)
  const manifest = readManifest(path.join(ws, res.manifestRel))
  assert.equal(manifest.files.find(f => f.relPath === '02-data.csv')?.truncated, true)

  // Boundary: exactly 200 rows is not truncation; no note and no flag.
  const exactFolder = path.join(root, 'csv-exact')
  fs.mkdirSync(exactFolder, { recursive: true })
  fs.writeFileSync(path.join(exactFolder, '01-plan.md'), '# Plan\n\nNarrative business plan.\n')
  const exactRows = ['id,name']
  for (let i = 1; i <= 199; i += 1) exactRows.push(`${i},row-${i}`)
  fs.writeFileSync(path.join(exactFolder, '02-data.csv'), `${exactRows.join('\n')}\n`)
  const exact = ingestToInbox({ workspace: ws, sourcePath: exactFolder })
  const exactRecord = exact.files.find(f => f.relPath === '02-data.csv')
  assert.ok(exactRecord)
  assert.equal(exactRecord.truncated, undefined)
  const exactExtracted = fs.readFileSync(path.join(ws, exact.inboxRel, exactRecord.extractedRel!), 'utf8')
  assert.equal(/truncat/i.test(exactExtracted), false)
  assert.ok(exactExtracted.includes('row-199'))

  // Boundary: XLSX exposes the same record flag for its own row truncation.
  const xlsxRows = Array.from({ length: 201 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${i + 1}</v></c></row>`).join('')
  const xlsx = buildZip([{ name: 'xl/worksheets/sheet1.xml', content: `<worksheet><sheetData>${xlsxRows}</sheetData></worksheet>` }])
  const xlsxResult = extractXlsxMarkdown(xlsx)
  assert.match(xlsxResult.markdown, /> Truncated to first 200 rows/)
  assert.equal(xlsxResult.truncated, true)
})

function buildSimplePdf(objs: readonly (string | { readonly dict: string; readonly stream: Buffer })[]): Buffer {
  const chunks: Buffer[] = [Buffer.from('%PDF-1.7\n', 'latin1')]
  objs.forEach((obj, index) => {
    chunks.push(Buffer.from(`${index + 1} 0 obj\n`, 'latin1'))
    if (typeof obj === 'string') {
      chunks.push(Buffer.from(`${obj}\nendobj\n`, 'latin1'))
    } else {
      chunks.push(Buffer.from(`${obj.dict}\nstream\n`, 'latin1'))
      chunks.push(obj.stream)
      chunks.push(Buffer.from('\nendstream\nendobj\n', 'latin1'))
    }
  })
  chunks.push(Buffer.from('%%EOF\n', 'latin1'))
  return Buffer.concat(chunks)
}

test('XLSX rejects or truncates unbounded sparse column refs', () => {
  const xml = '<worksheet><sheetData><row r="1"><c r="A1"><v>1</v></c><c r="ZZZZ1"><v>2</v></c></row></sheetData></worksheet>'
  const xlsx = buildZip([{ name: 'xl/worksheets/sheet1.xml', content: xml }])
  const result = extractXlsxMarkdown(xlsx)
  assert.equal(result.truncated, true)
  assert.ok(result.markdown.length < 20_000, `sparse ZZZZ1 expanded to ${result.markdown.length} bytes`)
})

test('PDF detects /Encrypt without space and with hex name escapes', () => {
  const content = Buffer.from('BT (Secret Revenue) Tj ET', 'latin1')
  const base = buildSimplePdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    { dict: `<< /Length ${content.length} >>`, stream: content },
  ])
  const noSpace = Buffer.concat([base, Buffer.from('\ntrailer<</Size 5/Root 1 0 R/Encrypt<</Filter/Standard/V 2/R 3>>>>\n%%EOF\n', 'latin1')])
  const hexEsc = Buffer.concat([base, Buffer.from('\ntrailer << /Size 6 /Root 1 0 R /Encr#79pt 5 0 R >>\n%%EOF\n', 'latin1')])
  assert.equal(extractPdfText(noSpace).status, 'encrypted_pdf')
  assert.equal(extractPdfText(hexEsc).status, 'encrypted_pdf')
})

test('PDF preserves page text mentioning begincmap or beginbfchar', () => {
  const content = Buffer.from('BT (Technical Architecture: PDF beginbfchar parser) Tj ET', 'latin1')
  const pdf = buildSimplePdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    { dict: `<< /Length ${content.length} >>`, stream: content },
  ])
  const result = extractPdfText(pdf)
  assert.equal(result.status, 'ok')
  assert.ok(result.text.includes('beginbfchar'), result.text)
})

test('XLSX strips inlineStr rPh, keeps formula on empty v, preserves sparse col cursor, resolves SharedStrings case-insensitively', () => {
  const sheetXml = '<worksheet><sheetData>'
    + '<row r="1">'
    + '<c r="A1" t="inlineStr"><is><r><t>東京</t></r><rPh sb="0" eb="2"><t>トウキョウ</t></rPh></is></c>'
    + '<c r="B1"><f>SUM(A2:A5)</f><v></v></c>'
    + '<c/><c><v>99</v></c>'
    + '</row>'
    + '<row r="2"><c r="A2" t="s"><v>0</v></c></row>'
    + '</sheetData></worksheet>'
  const xlsx = buildZip([
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
    { name: 'xl/SharedStrings.xml', content: '<sst><si><t>Revenue</t></si></sst>' },
  ])
  const result = extractXlsxMarkdown(xlsx)
  assert.ok(result.markdown.includes('東京'), result.markdown)
  assert.equal(result.markdown.includes('トウキョウ'), false, result.markdown)
  assert.ok(result.markdown.includes('=SUM(A2:A5)'), result.markdown)
  assert.ok(result.markdown.includes('| Revenue |'), result.markdown)
  assert.match(result.markdown, /\|\s*東京\s*\|\s*=SUM\(A2:A5\)\s*\|\s*\|\s*99\s*\|/)
})

test('PDF extracts stream after >4096B dict and handles unclosed ActualText BDC', () => {
  const longDict = `<< /Note (${' '.repeat(4200)}) /Length 31 >>`
  const longContent = Buffer.from('BT (Revenue is $100M USD) Tj ET', 'latin1')
  const longPdf = buildSimplePdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    { dict: longDict, stream: longContent },
  ])
  const longResult = extractPdfText(longPdf)
  assert.equal(longResult.status, 'ok')
  assert.ok(longResult.text.includes('Revenue is $100M USD'), longResult.text)

  const unclosedBdc = Buffer.from('BT <</ActualText (Intro)>> BDC (Old) Tj ( Revenue $50M) Tj ET', 'latin1')
  const bdcPdf = buildSimplePdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    { dict: `<< /Length ${unclosedBdc.length} >>`, stream: unclosedBdc },
  ])
  const bdcResult = extractPdfText(bdcPdf)
  assert.equal(bdcResult.status, 'ok')
  assert.ok(bdcResult.text.includes('Revenue $50M'), bdcResult.text)

  const pairedBdc = Buffer.from('BT /F1 12 Tf << /ActualText (Net Revenue) >> BDC (NET) Tj EMC ET', 'latin1')
  const pairedPdf = buildSimplePdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    { dict: `<< /Length ${pairedBdc.length} >>`, stream: pairedBdc },
  ])
  const pairedResult = extractPdfText(pairedPdf)
  assert.equal(pairedResult.text, 'Net Revenue')
})

test('CSV trims leading space before quoted field and TSV recovers from unclosed leading quote', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-csv-tsv-'))
  const src = path.join(ws, 'src')
  fs.mkdirSync(src, { recursive: true })
  fs.writeFileSync(path.join(src, 'bp.md'), '# BP\n')
  fs.writeFileSync(path.join(src, 'metrics.csv'), 'Metric, Value, Note\nRev, "1,000,000", Q1\n')
  fs.writeFileSync(path.join(src, 'parts.tsv'), 'Item\tPrice\n"Pro Plan\t100\nBasic Plan\t50\n')
  const out = ingestToInbox({ workspace: ws, sourcePath: src })
  const csvRec = out.files.find(f => f.relPath === 'metrics.csv')
  const tsvRec = out.files.find(f => f.relPath === 'parts.tsv')
  assert.ok(csvRec?.extractedRel && tsvRec?.extractedRel)
  const csvMd = fs.readFileSync(path.join(ws, out.inboxRel, csvRec.extractedRel), 'utf8')
  const tsvMd = fs.readFileSync(path.join(ws, out.inboxRel, tsvRec.extractedRel), 'utf8')
  assert.match(csvMd, /\|\s*Rev\s*\|\s*1,000,000\s*\|\s*Q1\s*\|/)
  assert.match(tsvMd, /\|\s*"Pro Plan\s*\|\s*100\s*\|/)
  assert.match(tsvMd, /\|\s*Basic Plan\s*\|\s*50\s*\|/)
})

test('readZipEntries rejects encrypted entries, CRC/size mismatch, and duplicate names', () => {
  const nameBuf = Buffer.from('a.txt', 'utf8')
  const data = Buffer.from('hello', 'utf8')
  const validCrc = zlib.crc32(data)
  const buildSingle = (flag: number, crc: number, uncompSize: number, dup = false): Buffer => {
    const locals: Buffer[] = []
    const cds: Buffer[] = []
    let off = 0
    const count = dup ? 2 : 1
    for (let i = 0; i < count; i += 1) {
      const lh = Buffer.alloc(30 + nameBuf.length)
      lh.writeUInt32LE(0x04034b50, 0)
      lh.writeUInt16LE(20, 4)
      lh.writeUInt16LE(flag, 6)
      lh.writeUInt16LE(0, 8)
      lh.writeUInt32LE(crc, 14)
      lh.writeUInt32LE(data.length, 18)
      lh.writeUInt32LE(uncompSize, 22)
      lh.writeUInt16LE(nameBuf.length, 26)
      nameBuf.copy(lh, 30)
      locals.push(lh, data)
      const cd = Buffer.alloc(46 + nameBuf.length)
      cd.writeUInt32LE(0x02014b50, 0)
      cd.writeUInt16LE(20, 4)
      cd.writeUInt16LE(20, 6)
      cd.writeUInt16LE(flag, 8)
      cd.writeUInt16LE(0, 10)
      cd.writeUInt32LE(crc, 16)
      cd.writeUInt32LE(data.length, 20)
      cd.writeUInt32LE(uncompSize, 24)
      cd.writeUInt16LE(nameBuf.length, 28)
      cd.writeUInt32LE(off, 42)
      nameBuf.copy(cd, 46)
      cds.push(cd)
      off += lh.length + data.length
    }
    const cdBuf = Buffer.concat(cds)
    const eocd = Buffer.alloc(22)
    eocd.writeUInt32LE(0x06054b50, 0)
    eocd.writeUInt16LE(count, 8)
    eocd.writeUInt16LE(count, 10)
    eocd.writeUInt32LE(cdBuf.length, 12)
    eocd.writeUInt32LE(off, 16)
    return Buffer.concat([...locals, cdBuf, eocd])
  }
  assert.throws(() => readZipEntries(buildSingle(0x0001, validCrc, data.length)), /encrypted/)
  assert.throws(() => readZipEntries(buildSingle(0, 0xdeadbeef, data.length)), /CRC32/)
  assert.throws(() => readZipEntries(buildSingle(0, validCrc, 1)), /size mismatch/)
  assert.throws(() => readZipEntries(buildSingle(0, validCrc, data.length, true)), /duplicate/)
})

test('extractPptxMarkdown extracts native XML charts, embedded image slides, and hidden slide count', () => {
  const chartXml = `<?xml version="1.0" encoding="UTF-8"?>
    <c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart">
      <c:chart>
        <c:title><c:tx><c:rich><a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:r><a:t>FY26 Revenue</a:t></a:r></a:p></c:rich></c:tx></c:title>
        <c:plotArea>
          <c:barChart>
            <c:ser>
              <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>Base</c:v></c:pt></c:strCache></c:strRef></c:tx>
              <c:cat><c:strRef><c:strCache>
                <c:pt idx="0"><c:v>Q1</c:v></c:pt>
                <c:pt idx="1"><c:v>Q2</c:v></c:pt>
              </c:strCache></c:strRef></c:cat>
              <c:val><c:numRef><c:numCache>
                <c:pt idx="0"><c:v>120</c:v></c:pt>
                <c:pt idx="1"><c:v>185</c:v></c:pt>
              </c:numCache></c:numRef></c:val>
            </c:ser>
          </c:barChart>
        </c:plotArea>
      </c:chart>
    </c:chartSpace>`
  const pptx = buildZip([
    {
      name: 'ppt/presentation.xml',
      content: '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/><p:sldId id="258" r:id="rId3"/></p:sldIdLst></p:presentation>',
    },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      content: '<Relationships>'
        + '<Relationship Id="rId1" Target="slides/slide1.xml"/>'
        + '<Relationship Id="rId2" Target="slides/slide2.xml"/>'
        + '<Relationship Id="rId3" Target="slides/slide3.xml"/>'
        + '</Relationships>',
    },
    {
      name: 'ppt/slides/slide1.xml',
      content: '<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Overview</a:t></a:r></a:p></p:txBody></p:sp><p:graphicFrame><a:graphic><a:graphicData><c:chart r:id="rChart1"/></a:graphicData></a:graphic></p:graphicFrame></p:spTree></p:cSld></p:sld>',
    },
    {
      name: 'ppt/slides/_rels/slide1.xml.rels',
      content: '<Relationships><Relationship Id="rChart1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/></Relationships>',
    },
    {
      name: 'ppt/charts/chart1.xml',
      content: chartXml,
    },
    {
      name: 'ppt/slides/slide2.xml',
      content: '<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Financial Table Screenshot</a:t></a:r></a:p></p:txBody></p:sp><p:pic><p:blipFill><a:blip r:embed="rImg1"/></p:blipFill></p:pic></p:spTree></p:cSld></p:sld>',
    },
    {
      name: 'ppt/slides/slide3.xml',
      content: '<p:sld show="0"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Hidden Appendix</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    },
  ])
  const res = extractPptxMarkdown(pptx)
  assert.equal(res.slideCount, 2)
  assert.ok(res.markdown.includes('FY26 Revenue'), res.markdown)
  assert.ok(res.markdown.includes('| Q1 | 120 |'), res.markdown)
  assert.ok(res.markdown.includes('| Q2 | 185 |'), res.markdown)
  assert.equal(res.markdown.includes('Hidden Appendix'), false)
  assert.deepEqual(res.signals, { chartCount: 1, imageCount: 1, imageSlides: [2], hiddenSlideCount: 1 })
})

test('extractDocxResult extracts native XML charts and counts embedded bitmaps', () => {
  const docx = buildZip([
    {
      name: 'word/document.xml',
      content: '<w:document><w:body>'
        + '<w:p><w:r><w:t>Unit Economics</w:t></w:r></w:p>'
        + '<w:p><w:drawing><c:chart r:id="rChart1"/></w:drawing></w:p>'
        + '<w:p><w:drawing><a:blip r:embed="rImg1"/></w:drawing></w:p>'
        + '</w:body></w:document>',
    },
    {
      name: 'word/_rels/document.xml.rels',
      content: '<Relationships><Relationship Id="rChart1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/></Relationships>',
    },
    {
      name: 'word/charts/chart1.xml',
      content: '<c:chartSpace><c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>Margin Trend</a:t></a:r></a:p></c:rich></c:tx></c:title>'
        + '<c:plotArea><c:lineChart><c:ser>'
        + '<c:tx><c:v>Gross Margin</c:v></c:tx>'
        + '<c:cat><c:numRef><c:numCache><c:pt idx="0"><c:v>2025</c:v></c:pt><c:pt idx="1"><c:v>2026</c:v></c:pt></c:numCache></c:numRef></c:cat>'
        + '<c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>0.62</c:v></c:pt><c:pt idx="1"><c:v>0.68</c:v></c:pt></c:numCache></c:numRef></c:val>'
        + '</c:ser></c:lineChart></c:plotArea></c:chart></c:chartSpace>',
    },
  ])
  const res = extractDocxResult(docx)
  assert.ok(res.markdown.includes('Margin Trend'), res.markdown)
  assert.ok(res.markdown.includes('| 2025 | 0.62 |'), res.markdown)
  assert.ok(res.markdown.includes('| 2026 | 0.68 |'), res.markdown)
  assert.deepEqual(res.signals, { chartCount: 1, imageCount: 1 })
})

function buildRawPdf(objects: readonly { id: number; body: string; stream?: Buffer }[], trailerExtra = ''): Buffer {
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')]
  for (const obj of objects) {
    if (obj.stream) {
      const dict = obj.body.replace(/\/Length\s+\d+/, `/Length ${obj.stream.length}`)
      parts.push(Buffer.from(`${obj.id} 0 obj\n${dict}\nstream\n`, 'latin1'))
      parts.push(obj.stream)
      parts.push(Buffer.from('\nendstream\nendobj\n', 'latin1'))
    } else {
      parts.push(Buffer.from(`${obj.id} 0 obj\n${obj.body}\nendobj\n`, 'latin1'))
    }
  }
  parts.push(Buffer.from(`trailer\n<< /Size ${objects.length + 1} ${trailerExtra}>>\n%%EOF\n`, 'latin1'))
  return Buffer.concat(parts)
}

test('extractPdfText follows /Pages /Kids order, expands /Subtype /Form XObjects, and detects true imageOnlyPages', () => {
  // Objects deliberately out of reading order: /Kids orders [page1=4, imgPage2=6, formPage3=5].
  const pdf = buildRawPdf([
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [4 0 R 6 0 R 5 0 R] /Count 3 >>' },
    { id: 4, body: '<< /Type /Page /Parent 2 0 R /Contents 7 0 R >>' },
    { id: 5, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Fm1 10 0 R >> >> /Contents 8 0 R >>' },
    { id: 6, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 11 0 R >> >> /Contents 9 0 R >>' },
    { id: 7, body: '<< /Length 28 >>', stream: Buffer.from('BT /F1 12 Tf (Page One) Tj ET', 'latin1') },
    { id: 8, body: '<< /Length 14 >>', stream: Buffer.from('q /Fm1 Do Q', 'latin1') },
    { id: 9, body: '<< /Length 14 >>', stream: Buffer.from('q /Im1 Do Q', 'latin1') },
    { id: 10, body: '<< /Type /XObject /Subtype /Form /Length 34 >>', stream: Buffer.from('BT /F1 12 Tf (Form Text Three) Tj ET', 'latin1') },
    { id: 11, body: '<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /Length 3 >>', stream: Buffer.from([0, 0, 0]) },
  ], '/Root 1 0 R ')

  const res = extractPdfText(pdf)
  assert.equal(res.status, 'ok')
  assert.equal(res.pageCount, 3)
  assert.ok(res.text.includes('Page One'), res.text)
  assert.ok(res.text.includes('Form Text Three'), res.text)
  assert.ok(res.text.indexOf('Page One') < res.text.indexOf('Form Text Three'), res.text)
  assert.deepEqual(res.signals?.imageOnlyPages, [2])
  assert.equal(res.signals?.pageOrderApprox, undefined)

  // Multi-page PDF without /Root catalog falls back with pageOrderApprox: true.
  const brokenTree = buildRawPdf([
    { id: 1, body: '<< /Type /Page /Contents 3 0 R >>' },
    { id: 2, body: '<< /Type /Page /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>' },
    { id: 3, body: '<< /Length 24 >>', stream: Buffer.from('BT (Alpha) Tj ET', 'latin1') },
    { id: 4, body: '<< /Length 12 >>', stream: Buffer.from('q /Im1 Do Q', 'latin1') },
    { id: 5, body: '<< /Type /XObject /Subtype /Image /Length 1 >>', stream: Buffer.from([0]) },
  ])
  const approxRes = extractPdfText(brokenTree)
  assert.equal(approxRes.status, 'ok')
  assert.equal(approxRes.signals?.pageOrderApprox, true)
  assert.deepEqual(approxRes.signals?.imageOnlyPages, [2])

  // A shared /Subtype /Form XObject drawn on two pages must extract text on BOTH
  // pages without misclassifying the second page as image-only.
  const sharedFormPdf = buildRawPdf([
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>' },
    { id: 3, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Fm1 7 0 R >> >> /Contents 5 0 R >>' },
    { id: 4, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Fm1 7 0 R /Im1 8 0 R >> >> /Contents 6 0 R >>' },
    { id: 5, body: '<< /Length 12 >>', stream: Buffer.from('q /Fm1 Do Q', 'latin1') },
    { id: 6, body: '<< /Length 22 >>', stream: Buffer.from('q /Fm1 Do /Im1 Do Q', 'latin1') },
    { id: 7, body: '<< /Type /XObject /Subtype /Form /Length 30 >>', stream: Buffer.from('BT (Shared Header) Tj ET', 'latin1') },
    { id: 8, body: '<< /Type /XObject /Subtype /Image /Length 1 >>', stream: Buffer.from([0]) },
  ], '/Root 1 0 R ')
  const sharedRes = extractPdfText(sharedFormPdf)
  assert.equal(sharedRes.status, 'ok')
  assert.equal(sharedRes.text.split('Shared Header').length - 1, 2, sharedRes.text)
  assert.equal(sharedRes.signals?.imageOnlyPages, undefined)
})

test('extractXlsxMarkdown skips hidden sheets, counts uncached formulas, and uses honest truncation copy', () => {
  const rows = Array.from({ length: 205 }, (_, i) => {
    const r = i + 1
    if (r === 1) return '<row r="1"><c r="A1" t="inlineStr"><is><t>Item</t></is></c><c r="B1" t="inlineStr"><is><t>Amount</t></is></c></row>'
    if (r === 2) return '<row r="2"><c r="A2" t="inlineStr"><is><t>Total</t></is></c><c r="B2"><f>SUM(B3:B5)</f></c></row>'
    return `<row r="${r}"><c r="A${r}" t="inlineStr"><is><t>R${r}</t></is></c><c r="B${r}"><v>${r}</v></c></row>`
  }).join('')
  const xlsx = buildZip([
    {
      name: 'xl/workbook.xml',
      content: '<workbook><sheets>'
        + '<sheet name="Data" sheetId="1" r:id="rId1"/>'
        + '<sheet name="SecretTab" sheetId="2" state="hidden" r:id="rId2"/>'
        + '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: '<Relationships>'
        + '<Relationship Id="rId1" Target="worksheets/sheet1.xml"/>'
        + '<Relationship Id="rId2" Target="worksheets/sheet2.xml"/>'
        + '</Relationships>',
    },
    { name: 'xl/worksheets/sheet1.xml', content: `<worksheet><sheetData>${rows}</sheetData></worksheet>` },
    { name: 'xl/worksheets/sheet2.xml', content: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>HIDDEN_CELL</t></is></c></row></sheetData></worksheet>' },
  ])
  const res = extractXlsxMarkdown(xlsx)
  assert.equal(res.sheetCount, 1)
  assert.equal(res.truncated, true)
  assert.equal(res.markdown.includes('HIDDEN_CELL'), false)
  assert.equal(res.markdown.includes('preserved in raw/'), false)
  assert.deepEqual(res.signals, { hiddenSheetCount: 1, uncachedFormulaCount: 1 })
})

test('ingestToInbox separates raw_only spreadsheets, records notices, and flags BP truncation with omittedFromBp', () => {
  const root = tempDir('bsim-ingest-signals-')
  const ws = path.join(root, 'ws')
  const folder = path.join(root, 'deck')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(folder, { recursive: true })

  fs.writeFileSync(path.join(folder, '01-intro.md'), `# Intro\n${'A'.repeat(1200)}\n`)
  fs.writeFileSync(path.join(folder, '02-legacy.xls'), 'OLE2BINARY')
  fs.writeFileSync(path.join(folder, '03-appendix.md'), `# Appendix\n${'B'.repeat(1200)}\n`)

  const res = ingestToInbox({ workspace: ws, sourcePath: folder, limits: { maxAssembledChars: 900 } })
  const manifest = readManifest(path.join(ws, res.manifestRel))
  assert.equal(res.summary.rawOnly, 1)
  assert.equal(res.summary.converted, 2)
  assert.equal(res.summary.skipped, 0)
  assert.equal(manifest.summary?.rawOnly, 1)
  const xlsRec = manifest.files.find(f => f.relPath === '02-legacy.xls')
  assert.equal(xlsRec?.status, 'raw_only')
  assert.equal(xlsRec?.rawOnly, true)
  assert.ok(xlsRec?.notices?.includes('raw_only_spreadsheet'))
  assert.ok(xlsRec?.rawRel && fs.existsSync(path.join(ws, res.inboxRel, xlsRec.rawRel)))
  assert.equal(manifest.bpTruncated, true)
  assert.ok(manifest.omittedFromBp?.includes('03-appendix.md'), JSON.stringify(manifest.omittedFromBp))
  const bp = fs.readFileSync(path.join(ws, res.bpRel), 'utf8')
  assert.ok(bp.includes('02-legacy.xls'), bp)
})

test('extractPdfText guards Form XObject DAG blowup, cycles, stream /Root spoofing, control-char pages, and shared image streams', () => {
  // Exponential Form XObject DAG (8 levels, each calling next form 10 times, no BT) must throw fast.
  const dagObjs: { id: number; body: string; stream?: Buffer }[] = [
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>' },
    { id: 3, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /F1 10 0 R >> >> /Contents 4 0 R >>' },
    { id: 4, body: '<< /Length 12 >>', stream: Buffer.from('q /F1 Do Q', 'latin1') },
  ]
  for (let i = 0; i < 8; i += 1) {
    const id = 10 + i
    const nextId = id + 1
    const ref = i < 7
      ? { dict: `<< /Type /XObject /Subtype /Form /Resources << /XObject << /Fa ${nextId} 0 R /Fb ${nextId} 0 R >> >> /Length 0 >>`, body: 'q /Fa Do /Fb Do /Fa Do /Fb Do /Fa Do /Fb Do /Fa Do /Fb Do /Fa Do /Fb Do Q' }
      : { dict: '<< /Type /XObject /Subtype /Form /Length 0 >>', body: 'q Q' }
    dagObjs.push({ id, body: ref.dict, stream: Buffer.from(ref.body, 'latin1') })
  }
  // Distinct XObject names pointing to distinct forms in a diamond DAG to exercise MAX_PDF_FORM_EXPANSIONS within depth < 8.
  const width = 4
  const layers = 8
  const diamondObjs: { id: number; body: string; stream?: Buffer }[] = [
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>' },
    { id: 3, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /F0 10 0 R /F1 11 0 R /F2 12 0 R /F3 13 0 R >> >> /Contents 4 0 R >>' },
    { id: 4, body: '<< /Length 0 >>', stream: Buffer.from('q /F0 Do /F1 Do /F2 Do /F3 Do Q', 'latin1') },
  ]
  for (let layer = 0; layer < layers; layer += 1) {
    for (let slot = 0; slot < width; slot += 1) {
      const id = 10 + layer * width + slot
      if (layer < layers - 1) {
        const nextBase = 10 + (layer + 1) * width
        const entries = Array.from({ length: width }, (_, k) => `/N${k} ${nextBase + k} 0 R`).join(' ')
        const invokes = Array.from({ length: width }, (_, k) => `/N${k} Do`).join(' ')
        diamondObjs.push({
          id,
          body: `<< /Type /XObject /Subtype /Form /Resources << /XObject << ${entries} >> >> /Length 0 >>`,
          stream: Buffer.from(`q ${invokes} Q`, 'latin1'),
        })
      } else {
        diamondObjs.push({ id, body: '<< /Type /XObject /Subtype /Form /Length 0 >>', stream: Buffer.from('q Q', 'latin1') })
      }
    }
  }
  const start = Date.now()
  assert.equal(extractPdfText(buildRawPdf(dagObjs, '/Root 1 0 R ')).status, 'scanned_pdf')
  assert.ok(Date.now() - start < 1000, 'repeated same-target Form XObject must deduplicate quickly')
  const dagStart = Date.now()
  assert.throws(
    () => extractPdfText(buildRawPdf(diamondObjs, '/Root 1 0 R ')),
    (err: unknown) => err instanceof Error && (err as { code?: string }).code === 'corrupt_pdf',
  )
  assert.ok(Date.now() - dagStart < 1000, 'diamond Form XObject DAG must trip expansion cap quickly')

  // Cyclic /Pages /Kids and cyclic /Subtype /Form terminate cleanly.
  const cyclicPdf = buildRawPdf([
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [3 0 R 2 0 R] /Count 1 >>' },
    { id: 3, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /F1 5 0 R >> >> /Contents 4 0 R >>' },
    { id: 4, body: '<< /Length 0 >>', stream: Buffer.from('q /F1 Do Q', 'latin1') },
    { id: 5, body: '<< /Type /XObject /Subtype /Form /Resources << /XObject << /F1 5 0 R >> >> /Length 0 >>', stream: Buffer.from('BT (Loop Safe) Tj ET q /F1 Do Q', 'latin1') },
  ], '/Root 1 0 R ')
  const cyclicRes = extractPdfText(cyclicPdf)
  assert.equal(cyclicRes.status, 'ok')
  assert.ok(cyclicRes.text.includes('Loop Safe'), cyclicRes.text)

  // Stream containing literal `/Root 99 0 R` before trailer must not hijack page ordering.
  const spoofRootPdf = buildRawPdf([
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [4 0 R 3 0 R] /Count 2 >>' },
    { id: 3, body: '<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>' },
    { id: 4, body: '<< /Type /Page /Parent 2 0 R /Contents 6 0 R >>' },
    { id: 5, body: '<< /Length 0 >>', stream: Buffer.from('BT (Second Page) Tj ET', 'latin1') },
    { id: 6, body: '<< /Length 0 >>', stream: Buffer.from('BT (First /Root 99 0 R Page) Tj ET', 'latin1') },
  ], '/Root 1 0 R ')
  const spoofRes = extractPdfText(spoofRootPdf)
  assert.equal(spoofRes.status, 'ok')
  assert.ok(spoofRes.text.indexOf('First') < spoofRes.text.indexOf('Second Page'), spoofRes.text)
  assert.equal(spoofRes.signals?.pageOrderApprox, undefined)

  // Control-char-only page (`BT (\x00) ET`) with an image is still reported in imageOnlyPages.
  const ctrlPdf = buildRawPdf([
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>' },
    { id: 3, body: '<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>' },
    { id: 4, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 7 0 R >> >> /Contents 6 0 R >>' },
    { id: 5, body: '<< /Length 0 >>', stream: Buffer.from('BT (Readable) Tj ET', 'latin1') },
    { id: 6, body: '<< /Length 0 >>', stream: Buffer.from('BT (\x00) Tj ET q /Im1 Do Q', 'latin1') },
    { id: 7, body: '<< /Type /XObject /Subtype /Image /Length 1 >>', stream: Buffer.from([0]) },
  ], '/Root 1 0 R ')
  const ctrlRes = extractPdfText(ctrlPdf)
  assert.equal(ctrlRes.status, 'ok')
  assert.deepEqual(ctrlRes.signals?.imageOnlyPages, [2])

  // Two pages sharing an image-only /Contents stream report BOTH pages in imageOnlyPages.
  const sharedImgPdf = buildRawPdf([
    { id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' },
    { id: 2, body: '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>' },
    { id: 3, body: '<< /Type /Page /Parent 2 0 R /Contents 6 0 R >>' },
    { id: 4, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 8 0 R >> >> /Contents 7 0 R >>' },
    { id: 5, body: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 8 0 R >> >> /Contents 7 0 R >>' },
    { id: 6, body: '<< /Length 0 >>', stream: Buffer.from('BT (Cover) Tj ET', 'latin1') },
    { id: 7, body: '<< /Length 0 >>', stream: Buffer.from('q /Im1 Do Q', 'latin1') },
    { id: 8, body: '<< /Type /XObject /Subtype /Image /Length 1 >>', stream: Buffer.from([0]) },
  ], '/Root 1 0 R ')
  const sharedImgRes = extractPdfText(sharedImgPdf)
  assert.equal(sharedImgRes.status, 'ok')
  assert.deepEqual(sharedImgRes.signals?.imageOnlyPages, [2, 3])

  // Single-page PDF without /Root does not flag pageOrderApprox.
  const singleNoRoot = buildRawPdf([
    { id: 1, body: '<< /Type /Page /Contents 2 0 R >>' },
    { id: 2, body: '<< /Length 0 >>', stream: Buffer.from('BT (Solo) Tj ET', 'latin1') },
  ])
  const singleRes = extractPdfText(singleNoRoot)
  assert.equal(singleRes.status, 'ok')
  assert.equal(singleRes.signals?.pageOrderApprox, undefined)
})

test('OOXML extractors align disjoint chart categories, ignore axis titles, read DOCX table charts, and handle veryHidden/shared XLSX formulas', () => {
  const disjointChart = `<c:chartSpace><c:chart><c:plotArea>
    <c:barChart>
      <c:ser>
        <c:tx><c:v>S1</c:v></c:tx>
        <c:cat><c:strRef><c:strCache><c:pt idx="0"><c:v>Q1</c:v></c:pt><c:pt idx="2"><c:v>Q3</c:v></c:pt></c:strCache></c:strRef></c:cat>
        <c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>10</c:v></c:pt><c:pt idx="2"><c:v>30</c:v></c:pt></c:numCache></c:numRef></c:val>
      </c:ser>
      <c:ser>
        <c:tx><c:v>S2</c:v></c:tx>
        <c:cat><c:strRef><c:strCache><c:pt idx="1"><c:v>Q2</c:v></c:pt></c:strCache></c:strRef></c:cat>
        <c:val><c:numRef><c:numCache><c:pt idx="1"><c:v>20</c:v></c:pt></c:numCache></c:numRef></c:val>
      </c:ser>
    </c:barChart>
    <c:catAx><c:title><c:tx><c:rich><a:p><a:r><a:t>Quarter Axis</c:t></a:r></a:p></c:rich></c:tx></c:title></c:catAx>
  </c:plotArea></c:chart></c:chartSpace>`

  const docxWithTableChart = buildZip([
    {
      name: 'word/document.xml',
      content: '<w:document><w:body><w:tbl><w:tr><w:tc><w:p><w:drawing><c:chart r:id="rC1"/></w:drawing></w:p></w:tc></w:tr></w:tbl></w:body></w:document>',
    },
    {
      name: 'word/_rels/document.xml.rels',
      content: '<Relationships><Relationship Id="rC1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/></Relationships>',
    },
    { name: 'word/charts/chart1.xml', content: disjointChart },
  ])
  const docxRes = extractDocxResult(docxWithTableChart)
  assert.equal(docxRes.signals?.chartCount, 1)
  assert.ok(docxRes.markdown.includes('### Chart\n'), docxRes.markdown)
  assert.equal(docxRes.markdown.includes('Quarter Axis'), false)
  assert.ok(docxRes.markdown.includes('| Q1 | 10 |  |'), docxRes.markdown)
  assert.ok(docxRes.markdown.includes('| Q2 |  | 20 |'), docxRes.markdown)
  assert.ok(docxRes.markdown.includes('| Q3 | 30 |  |'), docxRes.markdown)

  const xlsxShared = buildZip([
    {
      name: 'xl/workbook.xml',
      content: '<workbook><sheets>'
        + '<sheet name="Main" sheetId="1" r:id="rId1"/>'
        + '<sheet name="UltraHidden" sheetId="2" state="veryHidden" r:id="rId2"/>'
        + '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: '<Relationships>'
        + '<Relationship Id="rId1" Target="worksheets/sheet1.xml"/>'
        + '<Relationship Id="rId2" Target="worksheets/sheet2.xml"/>'
        + '</Relationships>',
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content: '<worksheet><sheetData>'
        + '<row r="1"><c r="A1"><f t="shared" ref="A1:A2" si="0">B1*2</f></c></row>'
        + '<row r="2"><c r="A2"><f t="shared" si="0"/></c></row>'
        + '</sheetData></worksheet>',
    },
    { name: 'xl/worksheets/sheet2.xml', content: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>VH</t></is></c></row></sheetData></worksheet>' },
  ])
  const xlsxRes = extractXlsxMarkdown(xlsxShared)
  assert.deepEqual(xlsxRes.signals, { hiddenSheetCount: 1, uncachedFormulaCount: 2 })
})

test('ingestToInbox flags partial single-file BP truncation and preserves hiddenSheetCount on skipped all-hidden xlsx', () => {
  const root = tempDir('bsim-ingest-partial-bp-')
  const ws = path.join(root, 'ws')
  const folder = path.join(root, 'deck')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(folder, { recursive: true })

  fs.writeFileSync(path.join(folder, '01-plan.md'), `# Plan\n${'X'.repeat(1600)}\n`)
  const allHiddenXlsx = buildZip([
    {
      name: 'xl/workbook.xml',
      content: '<workbook><sheets><sheet name="OnlyHidden" sheetId="1" state="veryHidden" r:id="rId1"/></sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    },
    { name: 'xl/worksheets/sheet1.xml', content: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>H</t></is></c></row></sheetData></worksheet>' },
  ])
  fs.writeFileSync(path.join(folder, '02-hidden.xlsx'), allHiddenXlsx)

  const res = ingestToInbox({ workspace: ws, sourcePath: folder, limits: { maxAssembledChars: 900 } })
  const manifest = readManifest(path.join(ws, res.manifestRel))
  assert.equal(manifest.bpTruncated, true)
  const planRec = manifest.files.find(f => f.relPath === '01-plan.md')
  assert.ok(planRec?.notices?.includes('bp_assembled_truncated'), JSON.stringify(planRec))
  assert.ok(manifest.warnings?.some(w => w.includes('partially truncated') && w.includes('01-plan.md')), JSON.stringify(manifest.warnings))
  const hiddenRec = manifest.files.find(f => f.relPath === '02-hidden.xlsx')
  assert.equal(hiddenRec?.status, 'skipped')
  assert.equal(hiddenRec?.signals?.hiddenSheetCount, 1)
  assert.ok(hiddenRec?.notices?.includes('xlsx_hidden_sheets'), JSON.stringify(hiddenRec))
})

test('indirect PDF /Contents arrays, multiline TSV, GFM-escaped OOXML/CSV cells, CDATA comments, and maxAssembledChars stay sound', () => {
  const buildPdf = (indirectArray: boolean): Buffer => {
    const cmapA = 'begincmap\n1 beginbfchar\n<01> <0041>\nendbfchar\nendcmap'
    const cmapB = 'begincmap\n1 beginbfchar\n<01> <0042>\nendbfchar\nendcmap'
    const content = 'BT /F1 12 Tf <' + '01'.repeat(24) + '> Tj ET'
    const c1 = indirectArray ? '/Contents 20 0 R' : '/Contents [22 0 R]'
    const c2 = indirectArray ? '/Contents 21 0 R' : '/Contents [23 0 R]'
    const objs = [
      `1 0 obj\n<< /Type /Page /Parent 3 0 R /Resources << /Font << /F1 10 0 R >> >> ${c1} >>\nendobj\n`,
      `2 0 obj\n<< /Type /Page /Parent 3 0 R /Resources << /Font << /F1 11 0 R >> >> ${c2} >>\nendobj\n`,
      '3 0 obj\n<< /Type /Pages /Kids [1 0 R 2 0 R] /Count 2 >>\nendobj\n',
      '9 0 obj\n<< /Type /Catalog /Pages 3 0 R >>\nendobj\n',
      '10 0 obj\n<< /Type /Font /ToUnicode 12 0 R >>\nendobj\n',
      '11 0 obj\n<< /Type /Font /ToUnicode 13 0 R >>\nendobj\n',
      `12 0 obj\n<< /Length ${cmapA.length} >>\nstream\n${cmapA}\nendstream\nendobj\n`,
      `13 0 obj\n<< /Length ${cmapB.length} >>\nstream\n${cmapB}\nendstream\nendobj\n`,
      ...(indirectArray ? ['20 0 obj\n[22 0 R]\nendobj\n', '21 0 obj\n[23 0 R]\nendobj\n'] : []),
      `22 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`,
      `23 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`,
    ]
    return Buffer.from(['%PDF-1.4\n', ...objs, 'trailer\n<< /Root 9 0 R >>\n%%EOF\n'].join(''), 'latin1')
  }
  const indirectPdf = extractPdfText(buildPdf(true))
  assert.equal(indirectPdf.text, extractPdfText(buildPdf(false)).text)
  assert.match(indirectPdf.text, /A[\s\S]*B/)

  const docx = (tbl: string) => buildZip([{
    name: 'word/document.xml',
    content: `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Plan</w:t></w:r></w:p>${tbl}</w:body></w:document>`,
    method: 0,
  }])
  const backtickDoc = parseDocument(extractDocxMarkdown(docx('<w:tbl><w:tr><w:tc><w:p><w:r><w:t>M</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>V</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>N</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Code</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>uses a ` to quote</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>other ` tick</w:t></w:r></w:p></w:tc></w:tr></w:tbl>')))
  assert.deepEqual(backtickDoc.issues, [])
  assert.ok(tableRows(backtickDoc).some(r => r.cells.length === 3 && r.cells.join(' ').includes('to quote')))
  const commentDoc = parseDocument(extractDocxMarkdown(docx('<w:tbl><w:tr><w:tc><w:p><w:r><w:t>K</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>V</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>note</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>template &lt;!-- keep this visible</w:t></w:r></w:p></w:tc></w:tr></w:tbl>')))
  assert.deepEqual(commentDoc.issues, [])
  assert.ok(tableRows(commentDoc).some(r => r.cells.join(' ').includes('keep this visible')))
  const pipeDoc = parseDocument(extractDocxMarkdown(docx('<w:tbl><w:tr><w:tc><w:p><w:r><w:t>K</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>V</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>path</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>C:\\|temp</w:t></w:r></w:p></w:tc></w:tr></w:tbl>')))
  assert.deepEqual(pipeDoc.issues, [])
  assert.ok(tableRows(pipeDoc).some(r => r.cells.length === 2 && r.cells[1]?.includes('|temp')))

  const xlsx = buildZip([
    { name: 'xl/workbook.xml', content: '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S1" sheetId="1" r:id="rId1"/></sheets></workbook>', method: 0 },
    { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>', method: 0 },
    { name: 'xl/worksheets/sheet1.xml', content: '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="B2" t="s"><v>2</v></c></row></sheetData></worksheet>', method: 0 },
    { name: 'xl/sharedStrings.xml', content: '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>M</t></si><si><t>V</t></si><si><t>a&#13;b</t></si></sst>', method: 0 },
  ])
  const xlsxDoc = parseDocument(extractXlsxMarkdown(xlsx).markdown)
  assert.deepEqual(xlsxDoc.issues, [])
  assert.ok(tableRows(xlsxDoc).some(r => r.cells.join('|').includes('b')))

  const cdataMd = extractDocxMarkdown(buildZip([{
    name: 'word/document.xml',
    content: '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t><![CDATA[Revenue <!-- prior year --> 10]]></w:t></w:r></w:p><w:p><w:r><w:t><![CDATA[Next line &amp; untouched]]></w:t></w:r></w:p></w:body></w:document>',
    method: 0,
  }]))
  assert.match(cdataMd, /Revenue <!-- prior year --> 10/)
  assert.match(cdataMd, /Next line &amp; untouched/)

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-ingest-truth-'))
  try {
    const ws = path.join(root, 'ws')
    const src = path.join(root, 'src')
    fs.mkdirSync(ws, { recursive: true })
    fs.mkdirSync(src, { recursive: true })
    fs.writeFileSync(path.join(src, 'bp.md'), '# BP\n')
    fs.writeFileSync(path.join(src, 'notes.tsv'), 'Item\tNote\nRow1\t"line one\nline two"\nRow2\tplain\n')
    fs.writeFileSync(path.join(src, 'notes.csv'), 'Key,Value\ncode,"uses a ` tick"\nnote,template <!-- keep this visible\npath,C:\\|temp\n')
    const bp = fs.readFileSync(path.join(ws, ingestToInbox({ workspace: ws, sourcePath: src }).bpRel), 'utf8')
    assert.match(bp, /line one line two/)
    assert.equal(parseDocument(bp).issues.length, 0)

    for (const limit of [450, 1000, 5000]) {
      const wsL = path.join(root, `ws-${limit}`)
      const srcL = path.join(root, `src-${limit}`)
      fs.mkdirSync(wsL, { recursive: true })
      fs.mkdirSync(srcL, { recursive: true })
      fs.writeFileSync(path.join(srcL, 'a.md'), '# Plan\n' + 'Detail sentence. '.repeat(400))
      fs.writeFileSync(path.join(srcL, 'b.md'), '# Second\n' + 'More detail. '.repeat(100))
      const bpL = fs.readFileSync(path.join(wsL, ingestToInbox({ workspace: wsL, sourcePath: srcL, limits: { ...INGEST_LIMITS, maxAssembledChars: limit } }).bpRel), 'utf8')
      assert.ok(bpL.length <= limit, `limit ${limit}: ${bpL.length} chars`)
      if (limit >= 1000) assert.match(bpL, /Detail sentence\./)
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
