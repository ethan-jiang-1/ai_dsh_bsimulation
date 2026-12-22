import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { forEachSessionEvent, readSessionHeader, readSessionTailText, readSessionText } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { extractPdfText } from '../../../packages/bizsim-pack/src/lib/ingest-pdf.ts'
import { extractDocxMarkdown } from '../../../packages/bizsim-pack/src/lib/ingest-ooxml.ts'
import { ROOT, tempDir } from '../../helpers/paths.ts'

interface ZipEntryInput {
  readonly name: string
  readonly data: Buffer
}

function makeZip(entries: readonly ZipEntryInput[]): Buffer {
  const locals: Buffer[] = []
  const cds: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const crc = zlib.crc32(entry.data)
    const payload = zlib.deflateRawSync(entry.data)
    const local = Buffer.alloc(30 + nameBuf.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(payload.length, 18)
    local.writeUInt32LE(entry.data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    nameBuf.copy(local, 30)
    locals.push(local, payload)
    const cd = Buffer.alloc(46 + nameBuf.length)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(8, 10)
    cd.writeUInt32LE(crc, 16)
    cd.writeUInt32LE(payload.length, 20)
    cd.writeUInt32LE(entry.data.length, 24)
    cd.writeUInt16LE(nameBuf.length, 28)
    cd.writeUInt32LE(offset, 42)
    nameBuf.copy(cd, 46)
    cds.push(cd)
    offset += local.length + payload.length
  }
  const cdBuf = Buffer.concat(cds)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cdBuf, eocd])
}

function makeStreamPdf(objs: readonly (string | { readonly dict: string; readonly stream: Buffer })[]): Buffer {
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

function runChild(
  dir: string,
  name: string,
  source: string,
  args: readonly string[],
  timeoutMs: number,
  nodeArgs: readonly string[] = [],
): ReturnType<typeof spawnSync> {
  const script = path.join(dir, name)
  fs.writeFileSync(script, source)
  return spawnSync(process.execPath, [...nodeArgs, '--import', 'tsx', script, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: timeoutMs,
  })
}

function childFailure(child: ReturnType<typeof spawnSync>): string {
  return `status=${String(child.status)} signal=${String(child.signal)} error=${String(child.error)} stderr=${String(child.stderr).slice(0, 600)}`
}

test('concatenated zstd frames share one output budget', () => {
  const dir = tempDir('bsim-round2-zstd-')
  const frameRaw = Buffer.alloc(40 * 1024 * 1024, 0x20)
  const frame = zlib.zstdCompressSync(frameRaw)
  const bombPath = path.join(dir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(bombPath, Buffer.concat([frame, frame, frame, frame]))

  assert.throws(() => readSessionText(bombPath), /decompressed size limit/, 'four 40 MiB frames must share one aggregate budget')
  assert.throws(
    () => forEachSessionEvent(bombPath, () => {}),
    /decompressed size limit/,
    'forEachSessionEvent must apply the same aggregate budget',
  )

  // Boundary: a valid multi-frame log inside the budget still reads end to end.
  const events = [
    { type: 'session', id: 's1', cwd: '/w' },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ok' }] } } },
    { type: 'turn/end' },
  ]
  const body = `${events.map(event => JSON.stringify(event)).join('\n')}\n`
  const cut = Math.floor(body.length / 2)
  const validPath = path.join(dir, 'valid.v4.jsonl.zstd')
  fs.writeFileSync(validPath, Buffer.concat([
    zlib.zstdCompressSync(Buffer.from(body.slice(0, cut))),
    zlib.zstdCompressSync(Buffer.from(body.slice(cut))),
  ]))
  assert.equal(readSessionText(validPath), body, 'a valid multi-frame log must stay readable')
  let seen = 0
  forEachSessionEvent(validPath, () => { seen += 1 })
  assert.equal(seen, events.length, 'forEachSessionEvent must still visit every frame of a valid log')
})

test('PDF bfrange lookup stays linear in ranges and codes', () => {
  const dir = tempDir('bsim-round2-bfrange-')
  const ranges = 64_000
  const codes = 320_000
  const lines: string[] = []
  for (let i = 0; i < ranges; i += 1) {
    const h = i.toString(16).padStart(4, '0').toUpperCase()
    lines.push(`<${h}> <${h}> <0041>`)
  }
  const cmap = `begincmap\nbeginbfrange\n${lines.join('\n')}\nendbfrange\nendcmap\n`
  const hex = 'FFFF'.repeat(codes)
  const content = `BT /F1 12 Tf <${hex}> Tj ET`
  const pdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${cmap.length} >>`, stream: Buffer.from(cmap, 'latin1') },
    { dict: `<< /Length ${content.length} >>`, stream: Buffer.from(content, 'latin1') },
  ])
  const pdfPath = path.join(dir, 'bfrange.pdf')
  fs.writeFileSync(pdfPath, pdf)

  const child = runChild(dir, 'bfrange.ts', [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(ROOT, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    'const started = performance.now()',
    'const result = extractPdfText(fs.readFileSync(process.argv[2]))',
    'process.stdout.write(JSON.stringify({ status: result.status, ms: performance.now() - started }))',
  ].join('\n'), [pdfPath], 15_000)
  assert.equal(child.status, 0, `bfrange lookup must stay linear (${childFailure(child)})`)
  const result = JSON.parse(String(child.stdout)) as { status: string; ms: number }
  assert.equal(result.status, 'scanned_pdf')
  assert.ok(result.ms < 10_000, `64000 ranges x 320000 codes took ${Math.round(result.ms)}ms; quadratic lookup is far over this bound`)
})

test('PDF object bounds do not rescan the file per object', () => {
  const dir = tempDir('bsim-round2-pdf-scan-')
  const objects = 80_000
  const block = '1 0 obj\n<< /Length 0 >>\nstream\nX\n'
  const pdf = Buffer.from(`%PDF-1.7\n${block.repeat(objects)}`, 'latin1')
  const pdfPath = path.join(dir, 'objects.pdf')
  fs.writeFileSync(pdfPath, pdf)

  const child = runChild(dir, 'object-scan.ts', [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(ROOT, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    'const started = performance.now()',
    'const result = extractPdfText(fs.readFileSync(process.argv[2]))',
    'process.stdout.write(JSON.stringify({ status: result.status, ms: performance.now() - started }))',
  ].join('\n'), [pdfPath], 15_000)
  assert.equal(child.status, 0, `PDF object bounds must not rescan to EOF per object (${childFailure(child)})`)
  const result = JSON.parse(String(child.stdout)) as { status: string; ms: number }
  assert.equal(result.status, 'scanned_pdf')
  assert.ok(result.ms < 10_000, `${objects} stream objects took ${Math.round(result.ms)}ms; quadratic bounds are far over this bound`)

  // Boundary: a normal PDF whose stream length is missing still finds endstream/endobj.
  const text = 'Hello world this is a real business plan with plenty of readable text content exceeding forty chars.'
  const content = `BT /F1 12 Tf (${text}) Tj ET`
  const normal = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
    { dict: '<< >>', stream: Buffer.from(content, 'latin1') },
  ])
  const extracted = extractPdfText(normal)
  assert.equal(extracted.status, 'ok')
  assert.ok(extracted.text.includes('Hello world this is a real business plan'), extracted.text)
})

test('unclosed OOXML inline tags do not scan to EOF per tag', () => {
  const dir = tempDir('bsim-round2-ooxml-')
  const n = 160_000
  const docxPath = path.join(dir, 'unclosed.docx')
  const xlsxPath = path.join(dir, 'unclosed.xlsx')
  const pptxPath = path.join(dir, 'unclosed.pptx')
  fs.writeFileSync(docxPath, makeZip([{
    name: 'word/document.xml',
    data: Buffer.from(`<w:document><w:body><w:p>${'<w:t>'.repeat(n)}</w:p></w:body></w:document>`),
  }]))
  fs.writeFileSync(xlsxPath, makeZip([
    { name: 'xl/sharedStrings.xml', data: Buffer.from(`<sst>${'<si>'.repeat(n)}</sst>`) },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(`<worksheet><sheetData><row r="1">${'<c>'.repeat(n)}</row></sheetData></worksheet>`) },
  ]))
  fs.writeFileSync(pptxPath, makeZip([{
    name: 'ppt/slides/slide1.xml',
    data: Buffer.from(`<p:sld><p:cSld><p:spTree>${'<a:tbl>'.repeat(n)}</p:spTree></p:cSld></p:sld>`),
  }]))

  const child = runChild(dir, 'unclosed.ts', [
    "import fs from 'node:fs'",
    `import { extractDocxMarkdown, extractPptxMarkdown, extractXlsxMarkdown } from ${JSON.stringify(path.join(ROOT, 'packages/bizsim-pack/src/lib/ingest-ooxml.ts'))}`,
    'const started = performance.now()',
    'const docx = extractDocxMarkdown(fs.readFileSync(process.argv[2]))',
    'const xlsx = extractXlsxMarkdown(fs.readFileSync(process.argv[3]))',
    'const pptx = extractPptxMarkdown(fs.readFileSync(process.argv[4]))',
    'process.stdout.write(JSON.stringify({ docx, xlsx: xlsx.markdown, pptx: pptx.slideCount, ms: performance.now() - started }))',
  ].join('\n'), [docxPath, xlsxPath, pptxPath], 15_000)
  assert.equal(child.status, 0, `unclosed OOXML tags must not scan to EOF per tag (${childFailure(child)})`)
  const result = JSON.parse(String(child.stdout)) as { docx: string; xlsx: string; pptx: number; ms: number }
  assert.equal(result.docx, '\n', 'unclosed <w:t> text is not emitted as content')
  assert.equal(result.xlsx, '', 'unclosed <si>/<c> cells are not emitted as content')
  assert.equal(result.pptx, 1)
  assert.ok(result.ms < 10_000, `160000 unclosed tags per format took ${Math.round(result.ms)}ms; quadratic scans are far over this bound`)
})

test('a valid zstd frame larger than the tail window still yields its last committed lines', () => {
  const dir = tempDir('bsim-round2-tail-')
  const head = `${JSON.stringify({ type: 'session', version: 4, id: 's1', cwd: '/tmp' })}\n`
  const filler = `${JSON.stringify({ type: 'assistant/message', data: { text: 'x'.repeat(200 * 1024) } })}\n`
  const move = `${JSON.stringify({ type: 'workspace-root/change', data: { cwd: '/tmp/run-after' } })}\n`
  const bigFrame = zlib.zstdCompressSync(Buffer.from(filler + move))
  assert.ok(bigFrame.length < 128 * 1024, 'the whole compressed frame must fit the tail window')
  const logPath = path.join(dir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(logPath, Buffer.concat([zlib.zstdCompressSync(Buffer.from(head)), bigFrame]))

  const tail = readSessionTailText(logPath, 128 * 1024)
  assert.ok(tail.length > 0, 'a valid over-window frame must not read as an empty tail')
  assert.ok(tail.length <= 128 * 1024, `tail must stay bounded; got ${tail.length}`)
  assert.ok(tail.includes('/tmp/run-after'), 'the last committed working-directory line must survive the window')
  assert.equal(tail.includes('"id":"s1"'), false, 'the tail must not fall back to the head frame')

  // Boundary: a frame beyond the decompression ceiling is still refused, not decoded unbounded.
  const bombPath = path.join(dir, 'bomb.v4.jsonl.zstd')
  fs.writeFileSync(bombPath, zlib.zstdCompressSync(Buffer.alloc(64 * 1024 * 1024 + 1, 0x20)))
  assert.equal(readSessionTailText(bombPath, 128 * 1024), '', 'an over-ceiling frame still yields no tail')
})

test('overlapping PDF bfrange ranges keep lookup linear', () => {
  const dir = tempDir('bsim-round3-bfrange-overlap-')
  const ranges = 64_000
  const codes = 320_000
  const lines: string[] = []
  for (let i = 0; i < ranges; i += 1) lines.push('<0000> <FFFF> <0041>')
  const cmap = `begincmap\nbeginbfrange\n${lines.join('\n')}\nendbfrange\nendcmap\n`
  const content = `BT /F1 12 Tf <${'FFFF'.repeat(codes)}> Tj ET`
  const pdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${cmap.length} >>`, stream: Buffer.from(cmap, 'latin1') },
    { dict: `<< /Length ${content.length} >>`, stream: Buffer.from(content, 'latin1') },
  ])
  const pdfPath = path.join(dir, 'overlap.pdf')
  fs.writeFileSync(pdfPath, pdf)

  const child = runChild(dir, 'overlap.ts', [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(ROOT, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    'const started = performance.now()',
    'const result = extractPdfText(fs.readFileSync(process.argv[2]))',
    'process.stdout.write(JSON.stringify({ status: result.status, ms: performance.now() - started }))',
  ].join('\n'), [pdfPath], 15_000)
  assert.equal(child.status, 0, `overlapping bfrange lookup must stay linear (${childFailure(child)})`)
  const result = JSON.parse(String(child.stdout)) as { status: string; ms: number }
  assert.equal(result.status, 'scanned_pdf')
  assert.ok(result.ms < 10_000, `64000 overlapping ranges x 320000 codes took ${Math.round(result.ms)}ms; quadratic lookup is far over this bound`)

  // Boundary: where ranges overlap, the first declared range still wins and its
  // target still increments by the code offset.
  const smallCmap = 'begincmap\nbeginbfrange\n<0000> <0001> <0041>\n<0000> <0001> <0058>\nendbfrange\nendcmap\n'
  const smallContent = 'BT /F1 12 Tf <00000001> Tj ET'
  const small = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${smallCmap.length} >>`, stream: Buffer.from(smallCmap, 'latin1') },
    { dict: `<< /Length ${smallContent.length} >>`, stream: Buffer.from(smallContent, 'latin1') },
  ])
  assert.equal(extractPdfText(small).text, 'AB', 'the first declared range must win and increment its target')
})

test('unterminated PDF CMap blocks stay linear', () => {
  const dir = tempDir('bsim-round3-cmap-blocks-')
  const n = 64_000
  const content = 'BT /F1 12 Tf (Hello world this is a text layer with enough chars to pass) Tj ET'
  const files = ['beginbfrange', 'beginbfchar', 'begincodespacerange'].map((opener, index) => {
    const cmap = opener.repeat(n)
    const pdf = makeStreamPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
      '<< /Type /Font /ToUnicode 5 0 R >>',
      { dict: `<< /Length ${cmap.length} >>`, stream: Buffer.from(cmap, 'latin1') },
      { dict: `<< /Length ${content.length} >>`, stream: Buffer.from(content, 'latin1') },
    ])
    const file = path.join(dir, `unterminated-${index}.pdf`)
    fs.writeFileSync(file, pdf)
    return file
  })

  const child = runChild(dir, 'cmap-blocks.ts', [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(ROOT, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    'const started = performance.now()',
    'const statuses = process.argv.slice(2).map(file => extractPdfText(fs.readFileSync(file)).status)',
    'process.stdout.write(JSON.stringify({ statuses, ms: performance.now() - started }))',
  ].join('\n'), files, 15_000)
  assert.equal(child.status, 0, `unterminated CMap blocks must stay linear (${childFailure(child)})`)
  const result = JSON.parse(String(child.stdout)) as { statuses: string[]; ms: number }
  assert.deepEqual(result.statuses, ['ok', 'ok', 'ok'])
  assert.ok(result.ms < 10_000, `64000 unterminated blocks per opener took ${Math.round(result.ms)}ms; quadratic block scans are far over this bound`)

  // Boundary: terminated bfrange and bfchar blocks still decode the same text.
  const rangeCmap = 'begincmap\nbeginbfrange\n<0000> <0002> <0041>\nendbfrange\nendcmap\n'
  const rangeContent = 'BT /F1 12 Tf <000000010002> Tj ET'
  const rangePdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${rangeCmap.length} >>`, stream: Buffer.from(rangeCmap, 'latin1') },
    { dict: `<< /Length ${rangeContent.length} >>`, stream: Buffer.from(rangeContent, 'latin1') },
  ])
  assert.equal(extractPdfText(rangePdf).text, 'ABC')
  const charCmap = 'begincmap\nbeginbfchar\n<0000> <0058>\nendbfchar\nendcmap\n'
  const charContent = 'BT /F1 12 Tf <0000> Tj ET'
  const charPdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${charCmap.length} >>`, stream: Buffer.from(charCmap, 'latin1') },
    { dict: `<< /Length ${charContent.length} >>`, stream: Buffer.from(charContent, 'latin1') },
  ])
  assert.equal(extractPdfText(charPdf).text, 'X')
})

test('a long PDF bfrange target cannot amplify decoded output past the budget', () => {
  const dir = tempDir('bsim-round3-bfrange-target-')
  const targetHex = '0041'.repeat(250_000)
  const cmap = `begincmap\nbeginbfrange\n<0000> <FFFF> <${targetHex}>\nendbfrange\nendcmap\n`
  const content = `BT /F1 12 Tf <${'0000'.repeat(2000)}> Tj ET`
  const pdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${cmap.length} >>`, stream: Buffer.from(cmap, 'latin1') },
    { dict: `<< /Length ${content.length} >>`, stream: Buffer.from(content, 'latin1') },
  ])
  const pdfPath = path.join(dir, 'long-target.pdf')
  fs.writeFileSync(pdfPath, pdf)

  const childSource = [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(ROOT, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    'try {',
    '  const result = extractPdfText(fs.readFileSync(process.argv[2]))',
    '  process.stdout.write(JSON.stringify({ error: null, textLen: result.text.length, status: result.status }))',
    '} catch (error) {',
    '  process.stdout.write(JSON.stringify({ error: error instanceof Error ? error.message : String(error), textLen: 0 }))',
    '}',
  ].join('\n')
  const child = runChild(dir, 'long-target.ts', childSource, [pdfPath], 20_000, ['--max-old-space-size=128'])
  assert.equal(child.status, 0, `a long bfrange target must fail closed without OOM (${childFailure(child)})`)
  const result = JSON.parse(String(child.stdout)) as { error: string | null; textLen: number }
  assert.ok(result.error, 'a long target multiplied by codes must be refused')
  assert.match(result.error, /limit/i)
  assert.equal(result.textLen, 0)

  // Carry growth: incrementing an all-F target adds a hex digit and switches the
  // decode path, so the charge must use the decoded result (charging the
  // pre-increment target undercounts by ~2x).
  const carryTarget = 'F'.repeat(8 * 1024 * 1024)
  const carryCmap = `begincmap\nbeginbfrange\n<0000> <FFFF> <${carryTarget}>\nendbfrange\nendcmap\n`
  const carryContent = 'BT /F1 12 Tf <0001000100010001> Tj ET'
  const carryPdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${carryCmap.length} >>`, stream: Buffer.from(carryCmap, 'latin1') },
    { dict: `<< /Length ${carryContent.length} >>`, stream: Buffer.from(carryContent, 'latin1') },
  ])
  const carryPath = path.join(dir, 'carry-target.pdf')
  fs.writeFileSync(carryPath, carryPdf)
  const carryChild = runChild(dir, 'carry-target.ts', childSource, [carryPath], 20_000)
  assert.equal(carryChild.status, 0, `a carry-grown bfrange target must fail closed (${childFailure(carryChild)})`)
  const carryResult = JSON.parse(String(carryChild.stdout)) as { error: string | null; textLen: number }
  assert.ok(carryResult.error, 'a carry-grown target must be charged at its decoded length')
  assert.match(carryResult.error, /limit/i)

  // Boundary: a normal short target still decodes with the code offset.
  const shortCmap = 'begincmap\nbeginbfrange\n<0000> <0001> <0041>\nendbfrange\nendcmap\n'
  const shortContent = 'BT /F1 12 Tf <00000001> Tj ET'
  const shortPdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${shortCmap.length} >>`, stream: Buffer.from(shortCmap, 'latin1') },
    { dict: `<< /Length ${shortContent.length} >>`, stream: Buffer.from(shortContent, 'latin1') },
  ])
  assert.equal(extractPdfText(shortPdf).text, 'AB')
})

test('readSessionHeader shares the zstd aggregate budget', () => {
  const dir = tempDir('bsim-round3-header-budget-')
  const frame = zlib.zstdCompressSync(Buffer.from(`${'x'.repeat(1024 * 1024 - 1)}\n`))
  const headerFrame = zlib.zstdCompressSync(Buffer.from(`${JSON.stringify({ type: 'session', id: 's-after-budget', cwd: '/tmp' })}\n`))
  const logPath = path.join(dir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(logPath, Buffer.concat([...Array.from({ length: 64 }, () => frame), headerFrame]))

  // A header placed after 64 MiB of decompressed frames must be unreachable: the
  // aggregate budget is shared, not reset for every frame.
  assert.equal(readSessionHeader(logPath), null, 'a header beyond the shared 64 MiB budget must not be decoded')
  assert.throws(() => readSessionText(logPath), /decompressed size limit/)

  // Boundary: a normal zstd header still returns its session event.
  const normal = path.join(dir, 'normal.v4.jsonl.zstd')
  fs.writeFileSync(normal, zlib.zstdCompressSync(Buffer.from(`${JSON.stringify({ type: 'session', id: 's-normal', cwd: '/tmp' })}\n`)))
  assert.equal(readSessionHeader(normal)?.id, 's-normal')
})

test('a compressed frame larger than the tail window still yields its last committed lines', () => {
  const dir = tempDir('bsim-round3-tail-')
  let state = 0x9e3779b9
  const nextByte = (): number => {
    state ^= state << 13
    state >>>= 0
    state ^= state >>> 17
    state ^= state << 5
    state >>>= 0
    return state & 0xff
  }
  const payload = Buffer.from(Array.from({ length: 200 * 1024 }, () => nextByte()))
  const head = `${JSON.stringify({ type: 'session', version: 4, id: 's1', cwd: '/tmp' })}\n`
  const filler = `${JSON.stringify({ type: 'assistant/message', data: { text: payload.toString('base64') } })}\n`
  const move = `${JSON.stringify({ type: 'workspace-root/change', data: { cwd: '/tmp/run-after' } })}\n`
  const bigFrame = zlib.zstdCompressSync(Buffer.from(filler + move))
  assert.ok(bigFrame.length > 128 * 1024, 'the last valid frame must be compressed larger than the 128 KiB tail window')
  const logPath = path.join(dir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(logPath, Buffer.concat([zlib.zstdCompressSync(Buffer.from(head)), bigFrame]))

  const tail = readSessionTailText(logPath, 128 * 1024)
  assert.ok(tail.length > 0, 'a valid over-window frame must not read as an empty tail')
  assert.ok(tail.length <= 128 * 1024, `tail must stay bounded; got ${tail.length}`)
  assert.ok(tail.includes('/tmp/run-after'), 'the last committed working-directory line must survive the window')
  assert.equal(tail.includes('"id":"s1"'), false, 'the tail must not fall back to the head frame')

  // Boundary: the existing sub-window big-frame tail still reads end to end.
  const smallPayload = 'y'.repeat(200 * 1024)
  const smallFrame = zlib.zstdCompressSync(Buffer.from(
    `${JSON.stringify({ type: 'assistant/message', data: { text: smallPayload } })}\n`
    + `${JSON.stringify({ type: 'workspace-root/change', data: { cwd: '/tmp/run-small' } })}\n`,
  ))
  assert.ok(smallFrame.length < 128 * 1024)
  const smallPath = path.join(dir, 'small.v4.jsonl.zstd')
  fs.writeFileSync(smallPath, Buffer.concat([zlib.zstdCompressSync(Buffer.from(head)), smallFrame]))
  assert.ok(readSessionTailText(smallPath, 128 * 1024).includes('/tmp/run-small'))
})

test('the PDF trailer scan stays linear in objects and trailer tokens', () => {
  const dir = tempDir('bsim-round3-pdf-trailers-')
  const build = (objects: number, trailers: number): Buffer => Buffer.from([
    '%PDF-1.7\n',
    '1 0 obj\n<< /Length 0 >>\nstream\nX\n'.repeat(objects),
    '\n',
    'trailer '.repeat(trailers),
    '\n%%EOF\n',
  ].join(''), 'latin1')
  const fewPath = path.join(dir, 'few-trailers.pdf')
  const manyPath = path.join(dir, 'many-trailers.pdf')
  const dictManyPath = path.join(dir, 'many-trailer-dicts.pdf')
  fs.writeFileSync(fewPath, build(64_000, 10))
  fs.writeFileSync(manyPath, build(64_000, 32_000))
  fs.writeFileSync(dictManyPath, Buffer.from([
    '%PDF-1.7\n',
    '1 0 obj\n<< /Length 0 >>\nstream\nX\n'.repeat(64_000),
    '\n',
    'trailer << '.repeat(32_000),
    '\n%%EOF\n',
  ].join(''), 'latin1'))

  const child = runChild(dir, 'trailers.ts', [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(ROOT, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    'const run = file => { const started = performance.now(); const result = extractPdfText(fs.readFileSync(file)); return { status: result.status, ms: performance.now() - started } }',
    'run(process.argv[2])',
    'const few = run(process.argv[2])',
    'const many = run(process.argv[3])',
    'const dictMany = run(process.argv[4])',
    'process.stdout.write(JSON.stringify({ few, many, dictMany }))',
  ].join('\n'), [fewPath, manyPath, dictManyPath], 20_000)
  assert.equal(child.status, 0, `the PDF trailer scan must stay linear (${childFailure(child)})`)
  const result = JSON.parse(String(child.stdout)) as {
    few: { status: string; ms: number }
    many: { status: string; ms: number }
    dictMany: { status: string; ms: number }
  }
  assert.equal(result.few.status, 'scanned_pdf')
  assert.equal(result.many.status, 'scanned_pdf')
  assert.equal(result.dictMany.status, 'scanned_pdf')
  assert.ok(result.many.ms < 10_000, `64000 objects x 32000 trailers took ${Math.round(result.many.ms)}ms; quadratic trailer scans are far over this bound`)
  assert.ok(
    result.many.ms < result.few.ms * 5 + 500,
    `32000 trailers took ${Math.round(result.many.ms)}ms vs ${Math.round(result.few.ms)}ms for 10 trailers at the same object count; the scan must not be objects x trailers`,
  )
  assert.ok(
    result.dictMany.ms < result.few.ms * 5 + 500,
    `32000 unterminated trailer dicts took ${Math.round(result.dictMany.ms)}ms vs ${Math.round(result.few.ms)}ms for 10 trailers at the same object count; the dict scan must stay bounded`,
  )

  // Boundary: a real trailer dict still flags encryption, and a trailer word inside
  // a stream is ignored.
  const encrypted = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R /Encrypt 2 0 R >>\n%%EOF\n', 'latin1')
  assert.equal(extractPdfText(encrypted).status, 'encrypted_pdf')
  // The trailer dict may start at offset 63 (the old `< 64` window) but not 64.
  const at63 = Buffer.from(`%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer${' '.repeat(56)}<< /Root 1 0 R /Encrypt 2 0 R >>\n%%EOF\n`, 'latin1')
  assert.equal(extractPdfText(at63).status, 'encrypted_pdf', 'a trailer dict at offset 63 must still be in the 64-char window')
  const at64 = Buffer.from(`%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer${' '.repeat(57)}<< /Root 1 0 R /Encrypt 2 0 R >>\n%%EOF\n`, 'latin1')
  assert.equal(extractPdfText(at64).status, 'scanned_pdf', 'a trailer dict at offset 64 is outside the 64-char window')
  const inStream = Buffer.from('%PDF-1.7\n1 0 obj << /Length 32 >>\nstream\ntrailer << /Encrypt 2 0 R >>\nendstream\nendobj\n%%EOF\n', 'latin1')
  assert.equal(extractPdfText(inStream).status, 'scanned_pdf')
  const streamEncryptPlusPlainTrailer = Buffer.from(
    '%PDF-1.7\n1 0 obj << /Length 32 >>\nstream\ntrailer << /Encrypt 2 0 R >>\nendstream\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF\n',
    'latin1',
  )
  assert.equal(extractPdfText(streamEncryptPlusPlainTrailer).status, 'scanned_pdf')
})

test('DOCX AlternateContent emits only the first understood Choice', () => {
  const dir = tempDir('bsim-round3-docx-choice-')
  const documentXml = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><w:body>'
    + '<mc:AlternateContent>'
    + '<mc:Choice Requires="wps"><w:p><w:r><w:t>ChoiceA</w:t></w:r></w:p></mc:Choice>'
    + '<mc:Choice Requires="wpg"><w:p><w:r><w:t>ChoiceB</w:t></w:r></w:p></mc:Choice>'
    + '<mc:Fallback><w:p><w:r><w:t>FallbackBranch</w:t></w:r></w:p></mc:Fallback>'
    + '</mc:AlternateContent>'
    + '<mc:AlternateContent><mc:Fallback><w:p><w:r><w:t>FallbackOnly</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent>'
    + '</w:body></w:document>'
  const docxPath = path.join(dir, 'choices.docx')
  fs.writeFileSync(docxPath, makeZip([{ name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') }]))

  const markdown = extractDocxMarkdown(fs.readFileSync(docxPath))
  assert.equal(markdown.match(/ChoiceA/g)?.length ?? 0, 1, markdown)
  assert.equal(markdown.includes('ChoiceB'), false, `the second Choice must not be concatenated: ${markdown}`)
  assert.equal(markdown.includes('FallbackBranch'), false, `a Choice branch must suppress its Fallback: ${markdown}`)
  assert.ok(markdown.includes('FallbackOnly'), `a Fallback with no Choice must still be emitted: ${markdown}`)
})

test('PDF bfrange with repeated unclosed brackets stays linear', () => {
  const repeated = '<0001> <0002> ['.repeat(16_000)
  const cmap = Buffer.from(`begincmap\nbeginbfrange\n${repeated}\nendbfrange\nendcmap\n`, 'latin1')
  const compressed = zlib.deflateSync(cmap)
  const content = Buffer.from('BT /F1 12 Tf <0001> Tj ET', 'latin1')
  const pdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${compressed.length} /Filter /FlateDecode >>`, stream: compressed },
    { dict: `<< /Length ${content.length} >>`, stream: content },
  ])
  const started = performance.now()
  const result = extractPdfText(pdf)
  const elapsed = performance.now() - started
  assert.equal(result.status, 'scanned_pdf')
  assert.ok(elapsed < 200, `repeated unclosed bfrange brackets took ${Math.round(elapsed)}ms (expected linear < 200ms)`)
})
