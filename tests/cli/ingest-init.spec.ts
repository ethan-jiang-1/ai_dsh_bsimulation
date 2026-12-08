import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { runCliInProcess } from '../helpers/run.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'

/** The `bsim ingest --json` row and BP source metadata this suite reads. */
interface IngestPayload {
  inboxRel: string
}

interface SourceMeta {
  name: string
}

function tempDir(prefix = 'bsim-ingest-cli-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function minimalDocx() {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Clinic Chain Business Plan</w:t></w:r></w:p>
    <w:p><w:r><w:t>Open 5 dental clinics with 45% gross margin and 16-month payback.</w:t></w:r></w:p>
  </w:body>
</w:document>`
  const nameBuf = Buffer.from('word/document.xml', 'utf8')
  const raw = Buffer.from(xml, 'utf8')
  const comp = zlib.deflateRawSync(raw)
  let crc = 0xffffffff
  for (let i = 0; i < raw.length; i += 1) {
    crc ^= raw[i] ?? 0
    for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  crc = (crc ^ 0xffffffff) >>> 0
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(comp.length, 18)
  local.writeUInt32LE(raw.length, 22)
  local.writeUInt16LE(nameBuf.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt16LE(8, 10)
  central.writeUInt32LE(crc, 16)
  central.writeUInt32LE(comp.length, 20)
  central.writeUInt32LE(raw.length, 24)
  central.writeUInt16LE(nameBuf.length, 28)
  central.writeUInt32LE(0, 42)
  const offset = local.length + nameBuf.length + comp.length
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(1, 8)
  eocd.writeUInt16LE(1, 10)
  eocd.writeUInt32LE(central.length + nameBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([local, nameBuf, comp, central, nameBuf, eocd])
}

test('bsim ingest stages a DOCX and bsim init --inbox freezes input/materials and cleans up _inbox-*', async () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const ext = path.join(root, 'external')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(ext, { recursive: true })

  const docxPath = path.join(ext, 'clinic-plan.docx')
  fs.writeFileSync(docxPath, minimalDocx())

  // 1. Direct bsim init --bp on binary .docx must fail closed before creating runs/
  const badInit = await runCliInProcess([
    'init', '--workspace', ws, '--bp', docxPath, '--type', 'quick_review', '--slug', 'bad-bin',
  ], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(badInit.status, 2)
  assert.match(badInit.stderr, /bsim ingest|binary/i)
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'binary --bp refusal must not create runs/')

  // 2. bsim ingest stages into runs/_inbox-*
  const ingested = await runCliInProcess([
    'ingest', docxPath, '--workspace', ws, '--json',
  ], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(ingested.status, 0, `ingest failed: ${ingested.stderr}`)
  const payload = JSON.parse(ingested.stdout) as IngestPayload
  assert.match(payload.inboxRel, /^runs\/_inbox-/)
  const inboxAbs = path.join(ws, payload.inboxRel)
  assert.ok(fs.existsSync(path.join(inboxAbs, 'BP.md')))
  assert.ok(fs.existsSync(path.join(inboxAbs, 'manifest.json')))

  // _inbox-* is hidden from bsim list and bsim index
  const listed = await runCliInProcess(['list', '--workspace', ws, '--json'], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(listed.status, 0)
  assert.deepEqual(JSON.parse(listed.stdout), [])

  // 3. bsim init --inbox freezes input/BP.md + input/materials/ and removes _inbox-*
  const initRes = await runCliInProcess([
    'init', '--workspace', ws, '--inbox', inboxAbs, '--type', 'quick_review',
    '--slug', 'clinic-demo', '--language', 'zh', '--question', 'Should we open 5 clinics?',
  ], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(initRes.status, 0, `init --inbox failed: ${initRes.stderr}`)
  assert.equal(fs.existsSync(inboxAbs), false, 'staged _inbox-* must be cleaned up after init commits')

  const caseDir = path.join(ws, 'runs', 'case-clinic-demo')
  assert.ok(fs.existsSync(path.join(caseDir, 'input/BP.md')))
  assert.match(fs.readFileSync(path.join(caseDir, 'input/BP.md'), 'utf8'), /Clinic Chain Business Plan/)
  assert.ok(fs.existsSync(path.join(caseDir, 'input/materials/manifest.json')))
  const extractedDir = path.join(caseDir, 'input/materials/extracted')
  assert.ok(fs.readdirSync(extractedDir).some(name => name.endsWith('.md')))

  // 4. Frozen case passes structure gate
  const checkRes = await runCliInProcess(['check', caseDir, '--gate', 'structure'], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(checkRes.status, 0, `structure gate failed: ${checkRes.stderr}\n${checkRes.stdout}`)
})

test('bsim init rejects mutually exclusive --bp + --inbox and rejects uncontained or symlinked --inbox', async () => {
  const root = tempDir()
  const ws = path.join(root, 'workspace')
  const outside = path.join(root, '_inbox-outside')
  fs.mkdirSync(ws, { recursive: true })
  fs.mkdirSync(outside, { recursive: true })
  fs.writeFileSync(path.join(outside, 'BP.md'), '# Plan\n')
  fs.writeFileSync(path.join(outside, 'manifest.json'), JSON.stringify({ schema: 1, files: [] }))
  const bpFile = path.join(root, 'plan.md')
  fs.writeFileSync(bpFile, '# Plan\n')

  const both = await runCliInProcess([
    'init', '--workspace', ws, '--bp', bpFile, '--inbox', outside, '--type', 'quick_review',
  ], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(both.status, 2)
  assert.match(both.stderr, /either --bp or --inbox/i)

  const escaped = await runCliInProcess([
    'init', '--workspace', ws, '--inbox', outside, '--type', 'quick_review',
  ], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(escaped.status, 2)
  assert.match(escaped.stderr, /inbox/i)

  // Symlink planted inside a contained _inbox-* must be refused by bsim init --inbox
  const goodInbox = path.join(ws, 'runs', '_inbox-symlinktest')
  fs.mkdirSync(path.join(goodInbox, 'extracted'), { recursive: true })
  fs.writeFileSync(path.join(goodInbox, 'BP.md'), '# Plan\nDetails.')
  fs.writeFileSync(path.join(goodInbox, 'manifest.json'), JSON.stringify({ schema: 1, files: [] }))
  fs.symlinkSync(bpFile, path.join(goodInbox, 'extracted', 'escape.md'))
  const symRes = await runCliInProcess([
    'init', '--workspace', ws, '--inbox', goodInbox, '--type', 'quick_review', '--slug', 'sym-bad',
  ], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(symRes.status, 2)
  assert.match(symRes.stderr, /symlink/i)
  assert.equal(fs.existsSync(path.join(ws, 'runs', 'case-sym-bad')), false)

  // Direct initRun caller passing uncontained inboxDir must refuse and NOT delete it
  assert.throws(
    () => initRun({ runDir: path.join(ws, 'runs', 'case-direct-bad'), inboxDir: outside, runType: 'quick_review' }),
    /inbox/i,
  )
  assert.ok(fs.existsSync(outside), 'refused direct initRun must never delete uncontained inboxDir')
  assert.throws(
    () => initRun({ runDir: path.join(ws, 'runs', 'case-both'), bpPath: bpFile, inboxDir: outside, runType: 'quick_review' }),
    /either bpPath or inboxDir/i,
  )
  assert.throws(
    () => initRun({ runDir: path.join(ws, 'runs', 'case-neither'), runType: 'quick_review' }),
    /requires either bpPath or inboxDir/i,
  )
  // Inbox manifest without sourceName falls back cleanly to BP.md
  const noNameInbox = path.join(ws, 'runs', '_inbox-noname')
  fs.mkdirSync(noNameInbox, { recursive: true })
  fs.writeFileSync(path.join(noNameInbox, 'BP.md'), '# Fallback Name Plan\n')
  fs.writeFileSync(path.join(noNameInbox, 'manifest.json'), JSON.stringify({ schema: 1, files: [] }))
  initRun({ runDir: path.join(ws, 'runs', 'case-noname'), inboxDir: noNameInbox, runType: 'quick_review', language: 'en' })
  const srcMeta = JSON.parse(fs.readFileSync(path.join(ws, 'runs', 'case-noname', 'input', 'BP.source.json'), 'utf8')) as SourceMeta
  assert.equal(srcMeta.name, 'BP.md')

  // Corrupt manifest.json in inbox fails BEFORE writing .bizsim.json in a clean workspace
  const cleanWs = path.join(root, 'clean-ws')
  const badJsonInbox = path.join(cleanWs, 'runs', '_inbox-badjson')
  fs.mkdirSync(badJsonInbox, { recursive: true })
  fs.writeFileSync(path.join(badJsonInbox, 'BP.md'), '# Plan\nDetails.')
  fs.writeFileSync(path.join(badJsonInbox, 'manifest.json'), '{broken')
  const badManifestRes = await runCliInProcess([
    'init', '--workspace', cleanWs, '--inbox', badJsonInbox, '--type', 'quick_review', '--slug', 'bad-manifest',
  ], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(badManifestRes.status, 2)
  assert.equal(fs.existsSync(path.join(cleanWs, 'runs', '.bizsim.json')), false, 'invalid inbox must not leave .bizsim.json residue')

  // CLI bsim ingest refusal includes typed [code] in stderr
  const xlsxPath = path.join(root, 'sheet.xlsx')
  fs.writeFileSync(xlsxPath, 'excel')
  const excelCli = await runCliInProcess(['ingest', xlsxPath, '--workspace', ws], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(excelCli.status, 2)
  assert.match(excelCli.stderr, /\[unsupported_standalone_excel\]/)
})
