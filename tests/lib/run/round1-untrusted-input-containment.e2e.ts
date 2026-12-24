import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { caseFiles, readTextResult } from '../../../packages/bizsim-pack/src/lib/read.ts'
import { exportCase, importCase } from '../../../packages/bizsim-pack/src/lib/case-export.ts'
import { archiveCase, restoreCase } from '../../../packages/bizsim-pack/src/lib/case-archive.ts'
import { buildTar, readTar } from '../../../packages/bizsim-pack/src/lib/case-tar.ts'
import { buildRawTar } from '../../helpers/raw-tar.ts'
import { forEachSessionEvent, readSessionHeader, readSessionTailText, readSessionText } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { extractPdfText } from '../../../packages/bizsim-pack/src/lib/ingest-pdf.ts'
import { extractDocxMarkdown, extractPptxMarkdown, extractXlsxMarkdown } from '../../../packages/bizsim-pack/src/lib/ingest-ooxml.ts'
import { ingestToInbox } from '../../../packages/bizsim-pack/src/lib/ingest.ts'
import { diagnoseExportZip } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { BP } from '../../helpers/paths.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r1b-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

function runChild(
  dir: string,
  name: string,
  source: string,
  args: readonly string[],
  options: { readonly heapMb?: number; readonly timeoutMs?: number } = {},
) {
  const script = path.join(dir, name)
  fs.writeFileSync(script, source)
  const nodeArgs = [
    ...(options.heapMb === undefined ? [] : [`--max-old-space-size=${options.heapMb}`]),
    '--import',
    'tsx',
    script,
    ...args,
  ]
  return spawnSync(process.execPath, nodeArgs, {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: options.timeoutMs ?? 60_000,
  })
}

interface ZipEntryInput {
  readonly name: string
  readonly data: Buffer
  readonly localOffsetOverride?: number
  readonly compMethod?: 0 | 8
  readonly rawSizeOverride?: number
}

function makeZip(entries: readonly ZipEntryInput[]): Buffer {
  const locals: Buffer[] = []
  const cds: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const crc = zlib.crc32(entry.data)
    const method = entry.compMethod ?? 8
    const payload = method === 8 ? zlib.deflateRawSync(entry.data) : entry.data
    let localOffset = offset
    if (entry.localOffsetOverride !== undefined) {
      localOffset = entry.localOffsetOverride
    } else {
      const lh = Buffer.alloc(30 + nameBuf.length)
      lh.writeUInt32LE(0x04034b50, 0)
      lh.writeUInt16LE(20, 4)
      lh.writeUInt16LE(method, 8)
      lh.writeUInt32LE(crc, 14)
      lh.writeUInt32LE(payload.length, 18)
      lh.writeUInt32LE(entry.data.length, 22)
      lh.writeUInt16LE(nameBuf.length, 26)
      nameBuf.copy(lh, 30)
      locals.push(lh, payload)
      offset += lh.length + payload.length
    }
    const cd = Buffer.alloc(46 + nameBuf.length)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(method, 10)
    cd.writeUInt32LE(crc, 16)
    cd.writeUInt32LE(payload.length, 20)
    cd.writeUInt32LE(entry.rawSizeOverride ?? entry.data.length, 24)
    cd.writeUInt16LE(nameBuf.length, 28)
    cd.writeUInt32LE(localOffset, 42)
    nameBuf.copy(cd, 46)
    cds.push(cd)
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

function seededRun(base: string, name: string): string {
  const runDir = path.join(base, 'runs', name)
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  return runDir
}

test('symlink plus dotdot containment cannot read or list outside a case', () => {
  const tmp = tempDir('821')
  const ws = path.join(tmp, 'runs')
  const caseDir = seededRun(tmp, 'case-a')
  fs.mkdirSync(path.join(caseDir, 'a/b/c'), { recursive: true })
  fs.symlinkSync('a/b/c', path.join(caseDir, 'jump'))
  fs.writeFileSync(path.join(ws, 'outside-secret.txt'), 'TOP_SECRET')
  const read = readTextResult(caseDir, 'jump/../../outside-secret.txt')
  assert.equal(read.ok, false, 'readTextResult must not read outside through symlink + dotdot')
  const listed = caseFiles(caseDir).list('jump/../..')
  assert.equal(listed.includes('outside-secret.txt'), false, 'listing must not reveal the outside file')
  assert.throws(() => caseFiles(caseDir).read('jump/../../outside-secret.txt'))
})

test('importCase strips executable bits and refuses embedded session logs', () => {
  const tmp = tempDir('822')
  const ws = path.join(tmp, 'runs')
  const src = path.join(ws, 'case-src')
  const dst = path.join(ws, 'case-imported')
  const tarPath = path.join(tmp, 'export.tar')
  const evilTarPath = path.join(tmp, 'evil.tar')
  initRun({ runDir: src, bpPath: BP, runType: 'quick_review', question: 'q' })
  exportCase(src, { out: tarPath })
  const entries = readTar(tarPath)
  const shim = Buffer.from('#!/usr/bin/env sh\necho INJECTED_SHIM\n', 'utf8')
  entries.set('bin/bsim', shim)
  entries.set('session.v4.jsonl', Buffer.from('{"type":"session","id":"s1"}\n', 'utf8'))
  const manifest = JSON.parse(entries.get('manifest.json')!.toString('utf8')) as { files: { path: string; bytes: number; sha256: string }[] }
  for (const file of manifest.files) {
    if (file.path === 'bin/bsim') {
      file.bytes = shim.length
      file.sha256 = crypto.createHash('sha256').update(shim).digest('hex')
    }
  }
  const session = entries.get('session.v4.jsonl')!
  manifest.files.push({ path: 'session.v4.jsonl', bytes: session.length, sha256: crypto.createHash('sha256').update(session).digest('hex') })
  entries.set('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'))
  fs.writeFileSync(evilTarPath, buildTar([...entries.entries()].map(([name, data]) => ({ path: name, data }))))
  importCase(evilTarPath, dst)
  const mode = fs.statSync(path.join(dst, 'bin/bsim')).mode & 0o777
  assert.equal(mode & 0o111, 0, 'imported shim must not carry executable bits')
  assert.equal(fs.existsSync(path.join(dst, 'session.v4.jsonl')), false, 'import must not extract DSH session logs')
})

test('readSessionTailText and header bound zstd decompression output', () => {
  const dir = tempDir('823')
  const rawLine = Buffer.concat([
    Buffer.from('{"type":"session","id":"s-bomb","cwd":"/tmp"}\n'),
    Buffer.alloc(9 * 1024 * 1024, 0x20),
    Buffer.from('\n'),
  ])
  const compressed = zlib.zstdCompressSync(rawLine)
  const zstdPath = path.join(dir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(zstdPath, compressed)
  const tail = readSessionTailText(zstdPath, 128 * 1024)
  assert.ok(tail.length <= 128 * 1024, `tail must stay bounded; got ${tail.length}`)
  assert.equal(readSessionHeader(zstdPath), null)
  const hugeRaw = Buffer.concat([
    Buffer.from('{"type":"session","id":"s-huge","cwd":"/tmp"}\n'),
    Buffer.alloc(64 * 1024 * 1024 + 1, 0x20),
    Buffer.from('\n'),
  ])
  const hugePath = path.join(dir, 'session.v4.jsonl.huge.zstd')
  fs.writeFileSync(hugePath, zlib.zstdCompressSync(hugeRaw))
  assert.throws(() => readSessionText(hugePath), /decompressed size limit/)
  assert.throws(() => forEachSessionEvent(hugePath, () => {}), /decompressed size limit/)
})

test('PDF CMap ranges expand lazily and ASCII85 decoding stays memory-bounded', () => {
  const dir = tempDir('824')
  const ranges: string[] = []
  for (let i = 0; i < 1000; i += 1) {
    const start = (i * 0x1001).toString(16).padStart(6, '0')
    const end = (i * 0x1001 + 0x1000).toString(16).padStart(6, '0')
    ranges.push(`<${start}> <${end}> <0000>`)
  }
  const cmap = `begincmap\nbeginbfrange\n${ranges.join('\n')}\nendbfrange\nendcmap\n`
  const compressed = zlib.deflateSync(Buffer.from(cmap, 'latin1'))
  const cmapPdf = makeStreamPdf([
    '<< /Type /Font /ToUnicode 2 0 R >>',
    { dict: `<< /Filter /FlateDecode /Length ${compressed.length} >>`, stream: compressed },
  ])
  const zComp = zlib.deflateSync(Buffer.alloc(2 * 1024 * 1024, 0x7a))
  const a85Pdf = makeStreamPdf([
    { dict: `<< /Filter [/FlateDecode /ASCII85Decode] /Length ${zComp.length} >>`, stream: zComp },
  ])
  const cmapPath = path.join(dir, 'cmap.pdf')
  const a85Path = path.join(dir, 'a85.pdf')
  fs.writeFileSync(cmapPath, cmapPdf)
  fs.writeFileSync(a85Path, a85Pdf)
  const child = runChild(dir, 'extract-pdf.ts', [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(repoRoot, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    'const statuses = process.argv.slice(2).map(file => extractPdfText(fs.readFileSync(file)).status)',
    "process.stdout.write(statuses.join(','))",
  ].join('\n'), [cmapPath, a85Path], { heapMb: 96 })
  assert.equal(child.status, 0, `PDF extraction must stay inside a 96 MB old-space without OOM: ${child.stderr}`)
  assert.equal(child.stdout, 'scanned_pdf,scanned_pdf')
})

test('OOXML nesting, repeated slide/sheet ids, and ReDoS prefixes stay bounded', () => {
  const dir = tempDir('825')
  const depth = 500
  const deepXml = `<w:document><w:body>${'<mc:AlternateContent><mc:Choice>'.repeat(depth)}<w:p><w:r><w:t>Hi</w:t></w:r></w:p>${'</mc:Choice></mc:AlternateContent>'.repeat(depth)}</w:body></w:document>`
  const deepDocx = makeZip([{ name: 'word/document.xml', data: Buffer.from(deepXml, 'utf8') }])
  assert.throws(() => extractDocxMarkdown(deepDocx), /nest|depth|limit|deep/i)

  const selfCloseDocx = makeZip([{
    name: 'word/document.xml',
    data: Buffer.from('<w:document><w:body><mc:AlternateContent><mc:Choice Requires="wps"><mc:AlternateContent/><w:p><w:r><w:t>ChoiceOnly</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>FallbackDup</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent></w:body></w:document>'),
  }])
  const choiceMd = extractDocxMarkdown(selfCloseDocx)
  assert.ok(choiceMd.includes('ChoiceOnly'))
  assert.equal(choiceMd.includes('FallbackDup'), false, 'a present Choice must not also emit Fallback')

  const slideIds = Array.from({ length: 500 }, (_, i) => `<p:sldId id="${256 + i}" r:id="rId1"/>`).join('')
  const pptx = makeZip([
    { name: 'ppt/presentation.xml', data: Buffer.from(`<p:presentation><p:sldIdLst>${slideIds}</p:sldIdLst></p:presentation>`) },
    { name: 'ppt/_rels/presentation.xml.rels', data: Buffer.from('<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>') },
    { name: 'ppt/slides/slide1.xml', data: Buffer.from(`<p:sld><p:txBody><a:p><a:r><a:t>${'A'.repeat(10000)}</a:t></a:r></a:p></p:txBody></p:sld>`) },
  ])
  const pptxRes = extractPptxMarkdown(pptx)
  assert.equal(pptxRes.slideCount, 1)
  assert.ok(pptxRes.markdown.length < 20_000, `pptx output must not amplify repeated slide ids; got ${pptxRes.markdown.length}`)

  const sheetRefs = Array.from({ length: 300 }, (_, i) => `<sheet name="S${i}" sheetId="${i + 1}" r:id="rId1"/>`).join('')
  const xlsx = makeZip([
    { name: 'xl/workbook.xml', data: Buffer.from(`<workbook><sheets>${sheetRefs}</sheets></workbook>`) },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(`<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>${'B'.repeat(2000)}</t></is></c></row></sheetData></worksheet>`) },
  ])
  const xlsxRes = extractXlsxMarkdown(xlsx)
  assert.equal(xlsxRes.sheetCount, 1)
  assert.ok(xlsxRes.markdown.length < 20_000, `xlsx output must not amplify repeated sheet ids; got ${xlsxRes.markdown.length}`)

  const n = 200_000
  const docxReDoS = makeZip([{ name: 'word/document.xml', data: Buffer.from('<!--'.repeat(n)) }])
  const pdfReDoS = Buffer.from(`%PDF-1.7\n${'1 0 obj '.repeat(n)}`, 'latin1')
  const docxReDoSFile = path.join(dir, 'redos.docx')
  const pdfReDoSFile = path.join(dir, 'redos.pdf')
  fs.writeFileSync(docxReDoSFile, docxReDoS)
  fs.writeFileSync(pdfReDoSFile, pdfReDoS)
  const child = runChild(dir, 'parser-redos.ts', [
    "import fs from 'node:fs'",
    `import { extractPdfText } from ${JSON.stringify(path.join(repoRoot, 'packages/bizsim-pack/src/lib/ingest-pdf.ts'))}`,
    `import { extractDocxMarkdown } from ${JSON.stringify(path.join(repoRoot, 'packages/bizsim-pack/src/lib/ingest-ooxml.ts'))}`,
    'extractDocxMarkdown(fs.readFileSync(process.argv[2]))',
    'extractPdfText(fs.readFileSync(process.argv[3]))',
    "process.stdout.write('ok')",
  ].join('\n'), [docxReDoSFile, pdfReDoSFile], { timeoutMs: 8000 })
  assert.equal(child.status, 0, `ReDoS prefixes must finish within the child time limit: ${child.stderr}`)
  assert.equal(child.stdout, 'ok')
})

test('export ZIP diagnosis dedupes overlapping entries and counts attempts with own-property maps', () => {
  const dir = tempDir('826')
  const payload = Buffer.alloc(1024 * 1024, 0x20)
  const bombEntries: ZipEntryInput[] = [{ name: 'subagents/s0/session.jsonl', data: payload }]
  for (let i = 1; i < 50; i += 1) {
    bombEntries.push({ name: `subagents/s${i}/session.jsonl`, data: payload, localOffsetOverride: 0 })
  }
  const bombZipPath = path.join(dir, 'bomb.zip')
  fs.writeFileSync(bombZipPath, makeZip(bombEntries))
  assert.throws(() => diagnoseExportZip(bombZipPath), /duplicate ZIP entry payload/)

  const tooManyZipPath = path.join(dir, 'too-many.zip')
  fs.writeFileSync(tooManyZipPath, makeZip(Array.from({ length: 129 }, (_, index) => ({
    name: `subagents/a${index}/session.v4.jsonl`,
    data: Buffer.from('{"type":"session","id":"tiny"}\n'),
  }))))
  assert.throws(() => diagnoseExportZip(tooManyZipPath), /too many entries/)

  const bigData = Buffer.alloc(43 * 1024 * 1024, 0x20)
  const oversizedZipPath = path.join(dir, 'oversized.zip')
  fs.writeFileSync(oversizedZipPath, makeZip([
    { name: 'subagents/big1/session.v4.jsonl', data: bigData },
    { name: 'subagents/big2/session.v4.jsonl', data: bigData },
    { name: 'subagents/big3/session.v4.jsonl', data: bigData },
  ]))
  assert.throws(() => diagnoseExportZip(oversizedZipPath), /session logs exceed the diagnosis size limit/)

  const rootLog = Buffer.from([
    JSON.stringify({ type: 'session', id: 'lead-1', cwd: '/ws' }),
    JSON.stringify({
      type: 'assistant/attempt',
      data: { turn: 1, step: 1, stream: [{ type: 'chunk', time: 1, chunk: { type: 'usage', usage: { inputTokens: 500, outputTokens: 200 } } }] },
    }),
    JSON.stringify({ type: 'tool/call', data: { turn: 1, step: 1, callId: 'c1', name: 'toString', arguments: '{}' } }),
  ].join('\n') + '\n')
  const childLine = Buffer.from([
    JSON.stringify({ type: 'session', id: 'child-1', cwd: '/ws' }),
    JSON.stringify({ type: 'turn/start', data: { turn: 1 } }),
    JSON.stringify({ type: 'assistant/message', data: { turn: 1, usage: { inputTokens: 100, outputTokens: 50 } } }),
    JSON.stringify({ type: 'turn/end', data: { turn: 1 } }),
  ].join('\n') + '\n')
  const mixZipPath = path.join(dir, 'mix.zip')
  fs.writeFileSync(mixZipPath, makeZip([
    { name: 'session.v4.jsonl', data: rootLog },
    { name: 'subagents/child-1/session.v3.jsonl', data: childLine },
    { name: 'subagents/child-1/session.v4.jsonl', data: childLine },
  ]))
  const mix = diagnoseExportZip(mixZipPath)
  assert.equal(mix.totals.sessions, 2)
  assert.equal(mix.totals.usage.inputTokens, 600)
  const lead = mix.sessions.find(session => session.sessionId === 'lead-1')
  assert.ok(lead)
  assert.equal(Object.hasOwn(lead.toolCounts, 'toString'), true)
  assert.equal(Object.getOwnPropertyDescriptor(lead.toolCounts, 'toString')?.value, 1)
})

test('PDF extraction keeps CJK ranges, UTF-16 targets, and a literal stream title', () => {
  const text = 'Hello world this is a real business plan with plenty of readable text content exceeding forty chars.'
  const pageStream = zlib.deflateSync(Buffer.from(`BT /F1 12 Tf (${text}) Tj ET`, 'latin1'))
  const swallowPdf = makeStreamPdf([
    '<< /Title (Revenue stream\nAnalysis) >>',
    '<< /Type /Catalog /Pages 3 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 3 0 R /Contents 5 0 R >>',
    { dict: `<< /Filter /FlateDecode /Length ${pageStream.length} >>`, stream: pageStream },
  ])
  const swallow = extractPdfText(swallowPdf)
  assert.equal(swallow.status, 'ok')
  assert.ok(swallow.text.includes('Hello world this is a real business plan'))

  const cjkChars = '一市户融资盈利营收产品客'
  const cjkHex = Array.from(cjkChars).map(ch => ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join('')
  const cjkCmap = 'begincmap\nbeginbfrange\n<4E00> <9FFF> <4E00>\nendbfrange\nendcmap\n'
  const cjkPdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${cjkCmap.length} >>`, stream: Buffer.from(cjkCmap, 'latin1') },
    { dict: `<< /Length ${40 + cjkHex.length} >>`, stream: Buffer.from(`BT /F1 12 Tf <${cjkHex}> Tj ET`, 'latin1') },
  ])
  assert.ok(extractPdfText(cjkPdf).text.includes(cjkChars))

  const uniCmap = 'begincmap\nbeginbfrange\n<0001> <0001> <00414E00>\nendbfrange\nendcmap\n'
  const uniPdf = makeStreamPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /ToUnicode 5 0 R >>',
    { dict: `<< /Length ${uniCmap.length} >>`, stream: Buffer.from(uniCmap, 'latin1') },
    { dict: '<< /Length 30 >>', stream: Buffer.from('BT /F1 12 Tf <0001> Tj ET', 'latin1') },
  ])
  assert.equal(extractPdfText(uniPdf).text.trim(), 'A一')
})

test('OOXML prefixed namespaces, CDATA, and NUL-bearing CSV are handled without poisoning init', () => {
  const nsXlsx = makeZip([
    { name: 'xl/workbook.xml', data: Buffer.from('<x:workbook><x:sheets><x:sheet name="Sheet1" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from('<x:worksheet><x:sheetData><x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>Revenue</x:t></x:is></x:c></x:row></x:sheetData></x:worksheet>') },
  ])
  const nsRes = extractXlsxMarkdown(nsXlsx)
  assert.ok(nsRes.markdown.includes('Revenue'))
  assert.equal(nsRes.sheetCount, 1)

  const cdataDocx = makeZip([{
    name: 'word/document.xml',
    data: Buffer.from('<w:document><w:body><w:p><w:r><w:t><![CDATA[Margin < 20% &amp; Revenue > $10M]]></w:t></w:r></w:p></w:body></w:document>'),
  }])
  const cdataMd = extractDocxMarkdown(cdataDocx)
  assert.equal(cdataMd.includes('<![CDATA['), false)
  assert.ok(cdataMd.includes('Margin < 20%'))
  assert.ok(cdataMd.includes('Revenue > $10M'))

  const nulWs = path.join(tempDir('828'), 'ws')
  const src = path.join(tempDir('828'), 'src')
  fs.mkdirSync(nulWs, { recursive: true })
  fs.mkdirSync(src, { recursive: true })
  fs.writeFileSync(path.join(src, 'bp.md'), '# Sample BP\n\nRevenue plan.\n')
  fs.writeFileSync(path.join(src, 'notes.csv'), Buffer.from('col,val\nfoo,bar\x00baz\n'))
  const ingested = ingestToInbox({ workspace: nulWs, sourcePath: src })
  const inboxDir = path.join(nulWs, ingested.inboxRel)
  assert.equal(fs.readFileSync(path.join(inboxDir, 'BP.md')).includes(0), false)
  for (const file of fs.readdirSync(path.join(inboxDir, 'extracted'))) {
    assert.equal(fs.readFileSync(path.join(inboxDir, 'extracted', file)).includes(0), false)
  }
  assert.doesNotThrow(() => initRun({
    runDir: path.join(nulWs, 'runs/case-nul'),
    bpPath: path.join(inboxDir, 'BP.md'),
    runType: 'quick_review',
    question: 'q',
  }))
})

test('case restore stays inside runs and tar reader rejects NFC/NFD collisions', () => {
  const tmp = tempDir('829')
  const ws = path.join(tmp, 'workspace')
  const caseDir = seededRun(ws, 'case-x')
  const archived = archiveCase(caseDir, { yes: true })
  const stateFile = path.join(archived.to, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as { run_id: string }
  state.run_id = '../../escaped-case'
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))
  const sidecarFile = archived.sidecar ?? `${archived.to}.json`
  const sidecar = JSON.parse(fs.readFileSync(sidecarFile, 'utf8')) as { original_basename: string }
  sidecar.original_basename = '..'
  fs.writeFileSync(sidecarFile, JSON.stringify(sidecar, null, 2))
  assert.throws(() => restoreCase(archived.to), /unsafe|basename|escaped|outside|invalid/i)
  assert.ok(fs.existsSync(archived.to), 'archived case must stay in place after refusal')

  const nfdTarPath = path.join(tmp, 'nfd.tar')
  fs.writeFileSync(nfdTarPath, buildRawTar([
    { path: 'caf\u00e9.md', data: 'NFC' },
    { path: 'cafe\u0301.md', data: 'NFD' },
  ]))
  assert.throws(() => readTar(nfdTarPath), /duplicate/i)
})
