import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { summarizeSessionLog, readSessionHeader } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { extractPdfText } from '../../../packages/bizsim-pack/src/lib/ingest-pdf.ts'
import { ingestToInbox, INGEST_LIMITS } from '../../../packages/bizsim-pack/src/lib/ingest.ts'
import { extractDocxMarkdown, extractXlsxMarkdown } from '../../../packages/bizsim-pack/src/lib/ingest-ooxml.ts'
import { parseDocument, tableRows } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { readTraceSummary, traceRun } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { freshRun } from '../../helpers/run.ts'

function tempDir(prefix = 'bsim-r8-ingest-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i] ?? 0
    for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function buildZip(entries: { name: string; content: string | Buffer; method?: number }[]): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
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
    locals.push(local, nameBuf, compressed)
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
    centrals.push(central, nameBuf)
    offset += local.length + nameBuf.length + compressed.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralSize, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, ...centrals, eocd])
}

function docxBuffer(paragraphs: string[], tables: string[] = []): Buffer {
  const body = [...paragraphs.map(p => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`), ...tables].join('')
  const xml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`
  return buildZip([{ name: 'word/document.xml', content: xml, method: 0 }])
}

function xlsxBuffer(rowsXml: string, sharedStrings?: string): Buffer {
  const sheet = `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`
  const wb = '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S1" sheetId="1" r:id="rId1"/></sheets></workbook>'
  const rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
  const entries = [
    { name: 'xl/workbook.xml', content: wb, method: 0 },
    { name: 'xl/_rels/workbook.xml.rels', content: rels, method: 0 },
    { name: 'xl/worksheets/sheet1.xml', content: sheet, method: 0 },
  ]
  if (sharedStrings !== undefined) entries.push({ name: 'xl/sharedStrings.xml', content: sharedStrings, method: 0 })
  return buildZip(entries)
}

test('goal/change clear tombstones clear the summary goal', () => {
  const dir = tempDir()
  try {
    const file = path.join(dir, 'session.v4.jsonl')
    const events = [
      { type: 'session', version: 4, id: 'session-clear-0001', cwd: dir, agentPreset: 'lead' },
      { type: 'goal/change', data: { operation: 'create', goal: { id: 'goal-1', revision: 1, objective: 'go', phase: 'active' }, roundsStarted: 0 } },
      { type: 'goal/change', data: { kind: 'goal/change', version: 1, operation: 'clear', cleared: { id: 'goal-1', revision: 1 }, clearedAt: 2 } },
    ]
    fs.writeFileSync(file, events.map(event => JSON.stringify(event)).join('\n') + '\n')
    const summary = summarizeSessionLog(file)
    assert.equal(summary.goal, null)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('an indirect /Contents array keeps page-local font maps', () => {
  function build(indirectArray: boolean): Buffer {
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
  const direct = extractPdfText(build(false))
  const indirect = extractPdfText(build(true))
  assert.equal(indirect.text, direct.text)
  assert.match(indirect.text, /A[\s\S]*B/)
})

test('multiline quoted TSV fields stay one cell', () => {
  const root = tempDir()
  try {
    const ws = path.join(root, 'ws')
    const src = path.join(root, 'src')
    fs.mkdirSync(ws, { recursive: true })
    fs.mkdirSync(src, { recursive: true })
    fs.writeFileSync(path.join(src, 'bp.md'), '# BP\n')
    fs.writeFileSync(path.join(src, 'notes.tsv'), 'Item\tNote\nRow1\t"line one\nline two"\nRow2\tplain\n')
    const out = ingestToInbox({ workspace: ws, sourcePath: src })
    const bp = fs.readFileSync(path.join(ws, out.bpRel), 'utf8')
    assert.match(bp, /line one line two/)
    assert.match(bp, /Row1/)
    assert.match(bp, /Row2/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('OOXML and CSV GFM table cells escape backticks, comments, pipes and CR', () => {
  const backtickXml = '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Metric</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Value</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Note</w:t></w:r></w:p></w:tc></w:tr>'
    + '<w:tr><w:tc><w:p><w:r><w:t>Code</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>uses a ` to quote</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>other ` tick</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
  const backtickDoc = parseDocument(extractDocxMarkdown(docxBuffer(['Plan'], [backtickXml])))
  assert.deepEqual(backtickDoc.issues, [])
  assert.ok(tableRows(backtickDoc).some(row => row.cells.length === 3 && row.cells.join(' ').includes('to quote')))

  const commentXml = '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Key</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Value</w:t></w:r></w:p></w:tc></w:tr>'
    + '<w:tr><w:tc><w:p><w:r><w:t>note</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>template &lt;!-- keep this visible</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
  const commentDoc = parseDocument(extractDocxMarkdown(docxBuffer(['Plan'], [commentXml])))
  assert.deepEqual(commentDoc.issues, [])
  assert.ok(tableRows(commentDoc).some(row => row.cells.join(' ').includes('keep this visible')))

  const pipeXml = '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Key</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Value</w:t></w:r></w:p></w:tc></w:tr>'
    + '<w:tr><w:tc><w:p><w:r><w:t>path</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>C:\\|temp</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
  const pipeDoc = parseDocument(extractDocxMarkdown(docxBuffer(['Plan'], [pipeXml])))
  assert.deepEqual(pipeDoc.issues, [])
  assert.ok(tableRows(pipeDoc).some(row => row.cells.length === 2 && row.cells[1]?.includes('|temp')))

  const sst = '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Metric</t></si><si><t>Value</t></si><si><t>a&#13;b</t></si></sst>'
  const rows = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>'
    + '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="B2" t="s"><v>2</v></c></row>'
  const xlsxDoc = parseDocument(extractXlsxMarkdown(xlsxBuffer(rows, sst)).markdown)
  assert.deepEqual(xlsxDoc.issues, [])
  assert.ok(tableRows(xlsxDoc).some(row => row.cells.join('|').includes('b')))

  const root = tempDir()
  try {
    const ws = path.join(root, 'ws')
    const src = path.join(root, 'src')
    fs.mkdirSync(ws, { recursive: true })
    fs.mkdirSync(src, { recursive: true })
    fs.writeFileSync(path.join(src, 'bp.md'), '# BP\n')
    fs.writeFileSync(path.join(src, 'notes.csv'), 'Key,Value\ncode,"uses a ` tick"\nnote,template <!-- keep this visible\npath,C:\\|temp\n')
    const out = ingestToInbox({ workspace: ws, sourcePath: src })
    const bp = fs.readFileSync(path.join(ws, out.bpRel), 'utf8')
    assert.equal(parseDocument(bp).issues.length, 0)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a first zstd frame over 1 MiB still yields the session header', () => {
  const dir = tempDir()
  try {
    const file = path.join(dir, 'session.v4.jsonl.zstd')
    const header = { type: 'session', version: 4, id: 'session-fat-0001', cwd: '/tmp/ws', agentPreset: 'lead', note: 'x'.repeat(1_500_000) }
    const text = `${JSON.stringify(header)}\n${JSON.stringify({ type: 'turn/end', data: {} })}\n`
    fs.writeFileSync(file, zlib.zstdCompressSync(Buffer.from(text, 'utf8')))
    assert.equal(readSessionHeader(file)?.id, 'session-fat-0001')
    assert.equal(readSessionHeader(file, { includeWorkingDirectory: true }).header?.id, 'session-fat-0001')
    assert.equal(summarizeSessionLog(file).eventCount, 2)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a frozen trace summary with a malformed shape is rejected instead of throwing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'logs/session-summary.json'), JSON.stringify({ schema: 1, frozen_at: 'x', summary: {} }))
  assert.equal(readTraceSummary(runDir), null)
  assert.doesNotThrow(() => traceRun(runDir))
})

test('assembled BP.md stays within maxAssembledChars', () => {
  for (const limit of [450, 1000, 5000]) {
    const root = tempDir()
    try {
      const ws = path.join(root, 'ws')
      const src = path.join(root, 'src')
      fs.mkdirSync(ws, { recursive: true })
      fs.mkdirSync(src, { recursive: true })
      fs.writeFileSync(path.join(src, 'a.md'), '# Plan\n' + 'Detail sentence. '.repeat(400))
      fs.writeFileSync(path.join(src, 'b.md'), '# Second\n' + 'More detail. '.repeat(100))
      const out = ingestToInbox({ workspace: ws, sourcePath: src, limits: { ...INGEST_LIMITS, maxAssembledChars: limit } })
      const bp = fs.readFileSync(path.join(ws, out.bpRel), 'utf8')
      assert.ok(bp.length <= limit, `limit ${limit}: BP.md is ${bp.length} chars`)
      if (limit >= 1000) {
        assert.match(bp, /Detail sentence\./, 'truncation must keep source content, not drop the whole section')
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  }
})

test('CDATA text keeps a literal comment marker after XML comment stripping', () => {
  const xml = '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + '<w:p><w:r><w:t><![CDATA[Revenue <!-- prior year --> 10]]></w:t></w:r></w:p>'
    + '<w:p><w:r><w:t><![CDATA[Next line &amp; untouched]]></w:t></w:r></w:p>'
    + '</w:body></w:document>'
  const md = extractDocxMarkdown(buildZip([{ name: 'word/document.xml', content: xml, method: 0 }]))
  assert.match(md, /Revenue <!-- prior year --> 10/)
  assert.match(md, /Next line &amp; untouched/)
})
