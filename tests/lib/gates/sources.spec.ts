import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { freshRun, writeAssessment, writeBasis } from '../../helpers/run.ts'
import { writeFile } from '../../helpers/paths.ts'

function read(runDir: string, rel: string) {
  return fs.readFileSync(path.join(runDir, rel), 'utf8')
}

function write(runDir: string, rel: string, text: string) {
  writeFile(path.join(runDir, rel), text)
}

interface SourcesRow {
  source_id: string
  sha256: string
  kind: string
  readiness: string
  [key: string]: unknown
}

interface BasisRow {
  basis_id: string
  source_ref?: string
  [key: string]: unknown
}

interface LedgerDoc {
  sources: SourcesRow[]
  items: BasisRow[]
  [key: string]: unknown
}

function readJson(runDir: string, rel: string): LedgerDoc {
  return JSON.parse(read(runDir, rel)) as LedgerDoc
}

test('a valid source ledger, coverage, and Basis refs pass the sources gate', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('an unknown source_ref fails and names the row', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const data = readJson(runDir, 'basis/basis.json')
  data.items[0]!.source_ref = 'SRC-9'
  write(runDir, 'basis/basis.json', `${JSON.stringify(data, null, 2)}\n`)
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /B-001 source_ref "SRC-9" is not in basis\/sources\.json/)
})

test('a secret source fails the gate', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const data = readJson(runDir, 'basis/sources.json') as {
    sources: Array<{ source_id: string; readiness: string; [key: string]: unknown }>
  }
  data.sources.push({
    source_id: 'SRC-2',
    kind: 'human_statement',
    locator: 'interview',
    owner: 'lead',
    sha256: 'not_available',
    readiness: 'reference_only',
    sensitivity: 'secret',
    note: 'do not persist',
  })
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`)
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /SRC-2 is secret/)
})

test('a required missing coverage row needs a route', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const basis = read(runDir, 'basis/BASIS.md').replace('| pricing | required | available | none |', '| pricing | required | missing |  |')
  write(runDir, 'basis/BASIS.md', basis)
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /required\+missing/)
})

test('coverage route values require an exact closed value and dated revisit', () => {
  for (const route of ['human_now_later', 'hard_stopXYZ', 'research_batch_typo', 'revisit:']) {
    const runDir = freshRun({ type: 'quick_review' })
    writeBasis(runDir)
    const basis = read(runDir, 'basis/BASIS.md').replace('| pricing | required | available | none |', `| pricing | required | missing | ${route} |`)
    write(runDir, 'basis/BASIS.md', basis)
    const result = runGate(runDir, 'sources')
    assert.equal(result.ok, false, `${route} must be rejected`)
  }
})

test('the Markdown Sources table and the JSON ledger must name the same ids', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const basis = read(runDir, 'basis/BASIS.md').replace(/\| SRC-1 \| bp \| input\/BP\.md \| lead \| [a-f0-9]{64} \| evidence_ready \| internal \| fixture BP \|/, '')
  write(runDir, 'basis/BASIS.md', basis)
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /SRC-1 is missing from ## Sources/)
})

test('a D-ID evidence token must resolve', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const file = path.join(runDir, 'assessment/DECISIONS.md')
  fs.appendFileSync(file, [
    '| decision_id | claim | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |',
    '|---|---|---|---|---|---|---|---|---|',
    '| D-002 | second claim | B-001 | SRC-9 | medium | high | accepted | human:lead | base |',
    '',
  ].join('\n'), 'utf8')
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /D-002 evidence cites SRC-9/)
})

test('the Basis digest includes the source ledger', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const before = basisDigest(runDir)
  const data = readJson(runDir, 'basis/sources.json') as {
    sources: Array<{ source_id: string; readiness: string; [key: string]: unknown }>
  }
  data.sources[0]!.note = 'changed note'
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`)
  assert.notEqual(basisDigest(runDir), before)
})

function sevenColumnSources(runDir: string, readiness = 'evidence_ready') {
  const bpSha = (JSON.parse(read(runDir, 'state.json')) as { bp_sha256?: string }).bp_sha256 ?? ''
  const text = read(runDir, 'basis/BASIS.md')
  const start = text.indexOf('## Sources')
  const end = text.indexOf('## Coverage')
  assert.ok(start >= 0 && end > start, 'fixture needs Sources and Coverage sections')
  const table = [
    '## Sources',
    '',
    '| source_id | kind | locator | owner | sha256 | readiness | sensitivity |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    `| SRC-1 | bp | input/BP.md | lead | ${bpSha} | ${readiness} | internal |`,
    '',
  ].join('\n')
  write(runDir, 'basis/BASIS.md', text.slice(0, start) + table + text.slice(end))
}

function flipReadiness(runDir: string, sourceId: string, readiness: string) {
  const md = read(runDir, 'basis/BASIS.md')
  const row = `| ${sourceId} | bp | input/BP.md | lead | ${(JSON.parse(read(runDir, 'state.json')) as { bp_sha256?: string }).bp_sha256 ?? ''} | evidence_ready | internal |`
  assert.ok(md.includes(row), 'fixture row must be the 7-column shape')
  write(runDir, 'basis/BASIS.md', md.replace(row, row.replace('evidence_ready', readiness)))
  const data = readJson(runDir, 'basis/sources.json') as {
    sources: Array<{ source_id: string; readiness: string; [key: string]: unknown }>
  }
  data.sources.find(source => source.source_id === sourceId)!.readiness = readiness
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`)
}

test('a v2 digest ignores a readiness-only flip on a 7-column Sources table', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  sevenColumnSources(runDir)
  const before = basisDigest(runDir)
  flipReadiness(runDir, 'SRC-1', 'reference_only')
  assert.equal(basisDigest(runDir), before)
})

test('a v2 digest still moves on a content change', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  sevenColumnSources(runDir)
  const before = basisDigest(runDir)
  const data = readJson(runDir, 'basis/sources.json') as {
    sources: Array<{ source_id: string; readiness: string; [key: string]: unknown }>
  }
  data.sources[0]!.locator = 'input/BP-renamed.md'
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`)
  assert.notEqual(basisDigest(runDir), before)
})

test('a v1 digest keeps the legacy readiness sensitivity', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  sevenColumnSources(runDir)
  mutateState(runDir, (state) => { state.basis_digest_version = 1 })
  const before = basisDigest(runDir)
  flipReadiness(runDir, 'SRC-1', 'reference_only')
  assert.notEqual(basisDigest(runDir), before)
})


test('malformed source ledgers fail with named errors, not a gate crash', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)

  fs.rmSync(path.join(runDir, 'basis/sources.json'))
  const missing = runGate(runDir, 'sources')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /missing basis\/sources\.json/)

  writeBasis(runDir)
  write(runDir, 'basis/sources.json', '{')
  const badJson = runGate(runDir, 'sources')
  assert.equal(badJson.ok, false)
  assert.match(badJson.errors.join('; '), /basis\/sources\.json:/)

  writeBasis(runDir)
  write(runDir, 'basis/sources.json', `${JSON.stringify({ schema: 1, sources: [] }, null, 2)}\n`)
  const empty = runGate(runDir, 'sources')
  assert.equal(empty.ok, false)
  assert.match(empty.errors.join('; '), /needs a non-empty sources array/)

  writeBasis(runDir)
  const notObject = readJson(runDir, 'basis/sources.json')
  notObject.sources = [null] as never
  write(runDir, 'basis/sources.json', `${JSON.stringify(notObject, null, 2)}\n`)
  const object = runGate(runDir, 'sources')
  assert.equal(object.ok, false)
  assert.match(object.errors.join('; '), /sources\[0\] is not an object/)

  writeBasis(runDir)
  const badId = readJson(runDir, 'basis/sources.json')
  badId.sources[0]!.source_id = 'bad'
  write(runDir, 'basis/sources.json', `${JSON.stringify(badId, null, 2)}\n`)
  const id = runGate(runDir, 'sources')
  assert.equal(id.ok, false)
  assert.match(id.errors.join('; '), /has no SRC-\* source_id/)

  writeBasis(runDir)
  const duplicate = readJson(runDir, 'basis/sources.json')
  duplicate.sources.push({ ...duplicate.sources[0]! })
  write(runDir, 'basis/sources.json', `${JSON.stringify(duplicate, null, 2)}\n`)
  const dup = runGate(runDir, 'sources')
  assert.equal(dup.ok, false)
  assert.match(dup.errors.join('; '), /duplicated/)

  writeBasis(runDir)
  const badHash = readJson(runDir, 'basis/sources.json')
  badHash.sources[0]!.sha256 = 'nope'
  write(runDir, 'basis/sources.json', `${JSON.stringify(badHash, null, 2)}\n`)
  const hash = runGate(runDir, 'sources')
  assert.equal(hash.ok, false)
  assert.match(hash.errors.join('; '), /sha256 must be 64 hex/)

  writeBasis(runDir)
  fs.rmSync(path.join(runDir, 'basis/BASIS.md'))
  const noTable = runGate(runDir, 'sources')
  assert.equal(noTable.ok, false)
  assert.match(noTable.errors.join('; '), /missing basis\/BASIS\.md/)
  assert.doesNotMatch(noTable.errors.join('; '), /gate crashed/)

  writeBasis(runDir)
  write(runDir, 'basis/BASIS.md', read(runDir, 'basis/BASIS.md').replace('## Sources', '## Sources Renamed'))
  const noSources = runGate(runDir, 'sources')
  assert.equal(noSources.ok, false)
  assert.match(noSources.errors.join('; '), /missing ## Sources table/)

  writeBasis(runDir)
  write(runDir, 'basis/BASIS.md', read(runDir, 'basis/BASIS.md').replace('## Coverage', '## Coverage Renamed'))
  const noCoverage = runGate(runDir, 'sources')
  assert.equal(noCoverage.ok, false)
  assert.match(noCoverage.errors.join('; '), /missing ## Coverage table/)

  writeBasis(runDir)
  write(runDir, 'basis/BASIS.md', read(runDir, 'basis/BASIS.md').replace('| SRC-1 | bp |', '| SRC-1 |  |'))
  const blankCell = runGate(runDir, 'sources')
  assert.equal(blankCell.ok, false)
  assert.match(blankCell.errors.join('; '), /has no kind in ## Sources/)

  writeBasis(runDir)
  const badBasis = readJson(runDir, 'basis/basis.json')
  badBasis.items[0]!.source_ref = 'nope'
  write(runDir, 'basis/basis.json', `${JSON.stringify(badBasis, null, 2)}\n`)
  const token = runGate(runDir, 'sources')
  assert.equal(token.ok, false)
  assert.match(token.errors.join('; '), /not a SRC-\* id/)

  writeBasis(runDir)
  write(runDir, 'basis/basis.json', '{')
  const brokenBasis = runGate(runDir, 'sources')
  assert.equal(brokenBasis.ok, true, 'the basis gate owns the JSON error; sources only resolves tokens')

  const emptyDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-sources-')), 'missing')
  const noState = runGate(emptyDir, 'sources')
  assert.equal(noState.ok, false)
  assert.match(noState.errors.join('; '), /state/)

  writeBasis(runDir)
  mutateState(runDir, (state) => { delete state.run_schema_version })
  const recordFile = path.join(runDir, 'RUN_RECORD.md')
  fs.writeFileSync(recordFile, fs.readFileSync(recordFile, 'utf8').replace(/^\| run_schema_version \|.*\|\n/m, ''), 'utf8')
  const legacy = runGate(runDir, 'sources')
  assert.equal(legacy.ok, true)
  assert.equal(legacy.legacy, true)
})

test('a v2 digest ignores readiness with a mixed-case header', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  sevenColumnSources(runDir)
  const md = read(runDir, 'basis/BASIS.md')
  write(runDir, 'basis/BASIS.md', md.replace('| readiness |', '| Readiness |'))
  const before = basisDigest(runDir)
  flipReadiness(runDir, 'SRC-1', 'reference_only')
  assert.equal(basisDigest(runDir), before)
})

test('sources rejects an empty Coverage table', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const file = path.join(runDir, 'basis/BASIS.md')
  assert.equal(runGate(runDir, 'sources').ok, true, 'the fixture must start green')

  const text = fs.readFileSync(file, 'utf8')
  const scaffold = text.replace(
    /## Coverage\n[\s\S]*?(?=\n## |$)/,
    '## Coverage\n\n| item | requirement | state | route |\n|---|---|---|---|\n',
  )
  fs.writeFileSync(file, scaffold, 'utf8')
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, false, 'a header-only Coverage table must not satisfy the sources gate')
  assert.match(result.errors.join('; '), /Coverage/)
})

test('sources and assessment gates fail closed on non-object or corrupt basis/sources.json', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  writeAssessment(runDir)
  write(runDir, 'basis/sources.json', 'null\n')
  const srcRes = runGate(runDir, 'sources')
  assert.equal(srcRes.ok, false)
  assert.match(srcRes.errors.join('; '), /must be a JSON object/)

  const assessRes = runGate(runDir, 'assessment')
  assert.equal(assessRes.ok, false)
  assert.match(assessRes.errors.join('; '), /must be a JSON object/)
})


test('SRC-1 is the BP: a drifted sha256, a non-bp kind, or an absent SRC-1 fails the sources gate', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const ledgerFile = path.join(runDir, 'basis/sources.json')
  const mdFile = path.join(runDir, 'basis/BASIS.md')
  const ledger = readJson(runDir, 'basis/sources.json')
  const md = read(runDir, 'basis/BASIS.md')
  const good = JSON.stringify(ledger, null, 2) + '\n'

  // A drifted BP fingerprint in both views.
  ledger.sources[0]!.sha256 = 'f'.repeat(64)
  fs.writeFileSync(ledgerFile, JSON.stringify(ledger, null, 2) + '\n', 'utf8')
  fs.writeFileSync(mdFile, md.replace(ledger.sources[0]!.sha256, 'f'.repeat(64)), 'utf8')
  const drifted = runGate(runDir, 'sources')
  assert.equal(drifted.ok, false)
  assert.match(drifted.errors.join('; '), /SRC-1.*bp_sha256/)

  // Only the Markdown view drifts: one value in two views must still agree.
  fs.writeFileSync(ledgerFile, good, 'utf8')
  const freshMd = read(runDir, 'basis/BASIS.md')
  const landed = (JSON.parse(good) as LedgerDoc).sources[0]!.sha256
  fs.writeFileSync(mdFile, freshMd.replace(landed, 'e'.repeat(64)), 'utf8')
  const mdDrift = runGate(runDir, 'sources')
  assert.equal(mdDrift.ok, false)
  assert.match(mdDrift.errors.join('; '), /SRC-1 ## Sources sha256 does not match state\.bp_sha256/)

  // A non-bp kind for the BP row.
  const kind = JSON.parse(good) as LedgerDoc
  kind.sources[0]!.kind = 'url'
  kind.sources[0]!.sha256 = 'not_available'
  fs.writeFileSync(ledgerFile, JSON.stringify(kind, null, 2) + '\n', 'utf8')
  const kindRow = runGate(runDir, 'sources')
  assert.equal(kindRow.ok, false)
  assert.match(kindRow.errors.join('; '), /SRC-1.*kind bp/)

  // The ledger renumbered away from SRC-1: both views agree, and it still fails.
  const renamed = JSON.parse(good) as LedgerDoc
  renamed.sources[0]!.source_id = 'SRC-2'
  fs.writeFileSync(ledgerFile, JSON.stringify(renamed, null, 2) + '\n', 'utf8')
  fs.writeFileSync(mdFile, md.replaceAll('SRC-1', 'SRC-2'), 'utf8')
  const absent = runGate(runDir, 'sources')
  assert.equal(absent.ok, false)
  assert.match(absent.errors.join('; '), /SRC-1 is missing/)
})

test('the Markdown Sources view rejects an unknown kind, readiness, or sensitivity, including secret', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const mdFile = path.join(runDir, 'basis/BASIS.md')
  const original = read(runDir, 'basis/BASIS.md')

  fs.writeFileSync(mdFile, original.replace('| SRC-1 | bp |', '| SRC-1 | nonsense_kind |'), 'utf8')
  const kind = runGate(runDir, 'sources')
  assert.equal(kind.ok, false)
  assert.match(kind.errors.join('; '), /SRC-1 has unknown kind "nonsense_kind" in ## Sources/)

  fs.writeFileSync(mdFile, original.replace('| evidence_ready |', '| ready_maybe |'), 'utf8')
  const readiness = runGate(runDir, 'sources')
  assert.equal(readiness.ok, false)
  assert.match(readiness.errors.join('; '), /SRC-1 has unknown readiness "ready_maybe" in ## Sources/)

  fs.writeFileSync(mdFile, original.replace('| internal |', '| secret |'), 'utf8')
  const secret = runGate(runDir, 'sources')
  assert.equal(secret.ok, false)
  assert.match(secret.errors.join('; '), /SRC-1 is secret in ## Sources/)

  fs.writeFileSync(mdFile, original, 'utf8')
  const ok = runGate(runDir, 'sources')
  assert.equal(ok.ok, true, ok.errors.join('; '))
})

test('checkBasis rejects non-numeric B-1a suffixes consistently and catches JSON to MD drift', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const mdPath = path.join(runDir, 'basis/BASIS.md')
  const jsonPath = path.join(runDir, 'basis/basis.json')
  fs.writeFileSync(mdPath, fs.readFileSync(mdPath, 'utf8').replace('| B-001 |', '| B-1a |'), 'utf8')
  const json = readJson(runDir, 'basis/basis.json')
  json.items[0]!.basis_id = 'B-1a'
  json.items.push({ ...json.items[0]!, basis_id: 'B-002' })
  fs.writeFileSync(jsonPath, `${JSON.stringify(json, null, 2)}\n`, 'utf8')

  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /B-1a.*no B-\* basis_id/)
  assert.match(result.errors.join('; '), /B-002/)
})

function appendCoverageRow(runDir: string, row: string): void {
  const mdFile = path.join(runDir, 'basis/BASIS.md')
  const original = read(runDir, 'basis/BASIS.md')
  const next = original.replace(/(## Coverage[\s\S]*?)(\n+## |\s*$)/, (_m, head: string, tail: string) => `${head.trimEnd()}\n${row}\n${tail.startsWith('\n') ? tail : '\n'}`)
  assert.notEqual(next, original, 'must insert row into ## Coverage')
  fs.writeFileSync(mdFile, next, 'utf8')
}

test('checkSources enforces BASIS.md ## Coverage disclosure for manifest readability blind spots and fails closed on corrupt/symlinked manifests', () => {
  // Missing disclosure fails naming relPath and notice code.
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  write(runDir, 'input/materials/manifest.json', `${JSON.stringify({
    schema: 1,
    bpTruncated: true,
    omittedFromBp: ['appendix.md'],
    files: [
      { relPath: 'deck/a.pdf', status: 'converted', notices: ['pdf_image_pages'], signals: { imageOnlyPages: [2] } },
      { relPath: 'fin/legacy.xls', status: 'raw_only', rawOnly: true, notices: ['raw_only_spreadsheet'] },
      { relPath: 'fin/model.xlsx', status: 'converted', notices: ['xlsx_uncached_formulas'], signals: { uncachedFormulaCount: 3 } },
      { relPath: 'appendix.md', status: 'converted', notices: [] },
    ],
  }, null, 2)}\n`)
  const missing = runGate(runDir, 'sources')
  assert.equal(missing.ok, false)
  const msg = missing.errors.join('; ')
  assert.match(msg, /deck\/a\.pdf/)
  assert.match(msg, /pdf_image_pages/)
  assert.match(msg, /fin\/legacy\.xls/)
  assert.match(msg, /fin\/model\.xlsx/)
  assert.match(msg, /appendix\.md/)

  // `available` state, partial-filename collision (`extra.pdf`), and cross-directory
  // basename collision (`other/a.pdf`) must NOT satisfy disclosure for `deck/a.pdf`.
  appendCoverageRow(runDir, '| extra.pdf | required | partial | human_now |')
  appendCoverageRow(runDir, '| other/a.pdf | required | partial | human_now |')
  appendCoverageRow(runDir, '| fin/legacy.xls | useful | available | none |')
  const badRows = runGate(runDir, 'sources')
  assert.equal(badRows.ok, false)
  assert.match(badRows.errors.join('; '), /deck\/a\.pdf/)
  assert.match(badRows.errors.join('; '), /fin\/legacy\.xls/)

  // Matching exact relPath or basename-boundary rows with `partial`/`missing` pass.
  const okRun = freshRun({ type: 'quick_review' })
  writeBasis(okRun)
  write(okRun, 'input/materials/manifest.json', `${JSON.stringify({
    schema: 1,
    bpTruncated: true,
    omittedFromBp: ['appendix.md'],
    files: [
      { relPath: 'deck/a.pdf', status: 'converted', notices: ['pdf_image_pages'], signals: { imageOnlyPages: [2] } },
      { relPath: 'fin/legacy.xls', status: 'raw_only', rawOnly: true, notices: ['raw_only_spreadsheet'] },
      { relPath: 'appendix.md', status: 'converted', notices: [] },
    ],
  }, null, 2)}\n`)
  appendCoverageRow(okRun, '| deck/a.pdf (page 2 image) | required | partial | human_now |')
  appendCoverageRow(okRun, '| legacy.xls | useful | missing | human_now |')
  appendCoverageRow(okRun, '| appendix.md | useful | partial | revisit: 2027-01-15 |')
  const disclosed = runGate(okRun, 'sources')
  assert.equal(disclosed.ok, true, disclosed.errors.join('; '))

  // Legacy manifest without signals/notices/raw_only passes cleanly.
  const legacyRun = freshRun({ type: 'quick_review' })
  writeBasis(legacyRun)
  write(legacyRun, 'input/materials/manifest.json', `${JSON.stringify({
    schema: 1,
    files: [{ relPath: 'bp.md', status: 'converted' }],
  }, null, 2)}\n`)
  assert.equal(runGate(legacyRun, 'sources').ok, true)

  // Malformed JSON and symlinked manifest fail closed.
  const badJsonRun = freshRun({ type: 'quick_review' })
  writeBasis(badJsonRun)
  write(badJsonRun, 'input/materials/manifest.json', '{broken')
  const badJson = runGate(badJsonRun, 'sources')
  assert.equal(badJson.ok, false)
  assert.match(badJson.errors.join('; '), /input\/materials\/manifest\.json/)

  const symRun = freshRun({ type: 'quick_review' })
  writeBasis(symRun)
  const outside = path.join(os.tmpdir(), `bsim-sym-manifest-${process.pid}-${Date.now()}.json`)
  fs.writeFileSync(outside, '{"schema":1,"files":[]}\n', 'utf8')
  const matDir = path.join(symRun, 'input/materials')
  fs.mkdirSync(matDir, { recursive: true })
  fs.symlinkSync(outside, path.join(matDir, 'manifest.json'))
  const symRes = runGate(symRun, 'sources')
  assert.equal(symRes.ok, false)
  assert.match(symRes.errors.join('; '), /manifest\.json|symlink/i)
  fs.rmSync(outside, { force: true })

  // Non-object JSON (`null`, `[]`) and directory swap fail closed.
  for (const payload of ['null\n', '[]\n']) {
    const nonObjRun = freshRun({ type: 'quick_review' })
    writeBasis(nonObjRun)
    write(nonObjRun, 'input/materials/manifest.json', payload)
    const nonObj = runGate(nonObjRun, 'sources')
    assert.equal(nonObj.ok, false)
    assert.match(nonObj.errors.join('; '), /input\/materials\/manifest\.json/)
  }

  const dirRun = freshRun({ type: 'quick_review' })
  writeBasis(dirRun)
  fs.mkdirSync(path.join(dirRun, 'input/materials/manifest.json'), { recursive: true })
  const dirRes = runGate(dirRun, 'sources')
  assert.equal(dirRes.ok, false)
  assert.match(dirRes.errors.join('; '), /input\/materials\/manifest\.json/)

  // Internal symlink (`-> ../../state.json`) and dangling internal symlink fail closed.
  const internalSymRun = freshRun({ type: 'quick_review' })
  writeBasis(internalSymRun)
  const internalMatDir = path.join(internalSymRun, 'input/materials')
  fs.mkdirSync(internalMatDir, { recursive: true })
  fs.symlinkSync('../../state.json', path.join(internalMatDir, 'manifest.json'))
  const internalSym = runGate(internalSymRun, 'sources')
  assert.equal(internalSym.ok, false)
  assert.match(internalSym.errors.join('; '), /manifest\.json|symlink/i)

  const danglingSymRun = freshRun({ type: 'quick_review' })
  writeBasis(danglingSymRun)
  const danglingMatDir = path.join(danglingSymRun, 'input/materials')
  fs.mkdirSync(danglingMatDir, { recursive: true })
  fs.symlinkSync('./does-not-exist.json', path.join(danglingMatDir, 'manifest.json'))
  const danglingSym = runGate(danglingSymRun, 'sources')
  assert.equal(danglingSym.ok, false)
  assert.match(danglingSym.errors.join('; '), /manifest\.json|symlink/i)

  // Malformed subfields fail closed instead of silently reading as empty.
  for (const manifest of [
    { schema: 1, files: 'bad' },
    { schema: 1, files: [], omittedFromBp: 'x' },
    { schema: 1, files: [{ relPath: 'a.pdf', status: 'converted', signals: { imageOnlyPages: ['2'] } }] },
    { schema: 1, files: [], bpTruncated: 'yes' },
  ]) {
    const badShapeRun = freshRun({ type: 'quick_review' })
    writeBasis(badShapeRun)
    write(badShapeRun, 'input/materials/manifest.json', `${JSON.stringify(manifest)}\n`)
    const badShape = runGate(badShapeRun, 'sources')
    assert.equal(badShape.ok, false)
    assert.match(badShape.errors.join('; '), /input\/materials\/manifest\.json/)
  }

  // `raw_only`, `scanned_pdf`, and `imageOnlyPages` require disclosure even with empty `notices`.
  const derivedRun = freshRun({ type: 'quick_review' })
  writeBasis(derivedRun)
  write(derivedRun, 'input/materials/manifest.json', `${JSON.stringify({
    schema: 1,
    files: [
      { relPath: 'fin/old.xls', status: 'raw_only', notices: [] },
      { relPath: 'scan/doc.pdf', status: 'scanned_pdf', notices: [] },
      { relPath: 'deck/mix.pdf', status: 'converted', notices: [], signals: { imageOnlyPages: [2] } },
    ],
  }, null, 2)}\n`)
  const derivedRes = runGate(derivedRun, 'sources')
  assert.equal(derivedRes.ok, false)
  const derivedMsg = derivedRes.errors.join('; ')
  assert.match(derivedMsg, /fin\/old\.xls/)
  assert.match(derivedMsg, /scan\/doc\.pdf/)
  assert.match(derivedMsg, /deck\/mix\.pdf/)

  // Partial `BP.md` truncation requires disclosure both via per-file notice and bare `bpTruncated: true`.
  const partialBpRun = freshRun({ type: 'quick_review' })
  writeBasis(partialBpRun)
  write(partialBpRun, 'input/materials/manifest.json', `${JSON.stringify({
    schema: 1,
    bpTruncated: true,
    files: [{ relPath: '01-plan.md', status: 'converted', notices: ['bp_assembled_truncated'] }],
  }, null, 2)}\n`)
  const partialBp = runGate(partialBpRun, 'sources')
  assert.equal(partialBp.ok, false)
  assert.match(partialBp.errors.join('; '), /01-plan\.md/)
  assert.match(partialBp.errors.join('; '), /bp_assembled_truncated/)
  appendCoverageRow(partialBpRun, '| 01-plan.md | required | partial | human_now |')
  assert.equal(runGate(partialBpRun, 'sources').ok, true)

  const bareTruncRun = freshRun({ type: 'quick_review' })
  writeBasis(bareTruncRun)
  write(bareTruncRun, 'input/materials/manifest.json', `${JSON.stringify({
    schema: 1,
    bpTruncated: true,
    files: [{ relPath: '01-plan.md', status: 'converted' }],
  }, null, 2)}\n`)
  const bareTrunc = runGate(bareTruncRun, 'sources')
  assert.equal(bareTrunc.ok, false)
  assert.match(bareTrunc.errors.join('; '), /BP\.md/)
  assert.match(bareTrunc.errors.join('; '), /bp_assembled_truncated/)
})

test('v14 sources gate rejects kind:url under bp_only and corrupt GOAL.md while allowing public_research and v13', () => {
  const postureTable = (ev: string) => [
    '## Run posture',
    '',
    '| field | value | source | note |',
    '|---|---|---|---|',
    '| family | underwriting | declared | |',
    `| evidence | ${ev} | declared | |`,
    '| output | brief | declared | |',
  ].join('\n')

  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  write(runDir, 'frame/GOAL.md', postureTable('bp_only'))
  const ledgerFile = path.join(runDir, 'basis/sources.json')
  const mdFile = path.join(runDir, 'basis/BASIS.md')
  const ledger = JSON.parse(read(runDir, 'basis/sources.json')) as LedgerDoc
  ledger.sources.push({
    source_id: 'SRC-2',
    kind: 'url',
    locator: 'https://example.test/data',
    owner: 'lead',
    sha256: 'not_available',
    readiness: 'reference_only',
    sensitivity: 'public',
  })
  write(runDir, 'basis/sources.json', `${JSON.stringify(ledger, null, 2)}\n`)
  const md = read(runDir, 'basis/BASIS.md')
  write(
    runDir,
    'basis/BASIS.md',
    md.replace(
      /(## Sources[\s\S]*?\| SRC-1 \|[^\n]*\n)/,
      '$1| SRC-2 | url | https://example.test/data | lead | not_available | reference_only | public | |\n',
    ),
  )

  const bpOnlyFail = runGate(runDir, 'sources')
  assert.equal(bpOnlyFail.ok, false)
  assert.match(bpOnlyFail.errors.join('; '), /bp_only/i)
  assert.match(bpOnlyFail.errors.join('; '), /SRC-2/)

  write(runDir, 'frame/GOAL.md', postureTable('bogus'))
  const corruptFail = runGate(runDir, 'sources')
  assert.equal(corruptFail.ok, false)
  assert.match(corruptFail.errors.join('; '), /GOAL\.md|posture/i)

  write(runDir, 'frame/GOAL.md', postureTable('public_research'))
  const pubPass = runGate(runDir, 'sources')
  assert.equal(pubPass.ok, true, pubPass.errors.join('; '))

  // v13 remains exempt.
  write(runDir, 'frame/GOAL.md', postureTable('bp_only'))
  const statePath = path.join(runDir, 'state.json')
  const st = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>
  st.run_schema_version = 13
  fs.writeFileSync(statePath, `${JSON.stringify(st, null, 2)}\n`, 'utf8')
  assert.equal(fs.existsSync(ledgerFile) && fs.existsSync(mdFile), true)
  const v13Pass = runGate(runDir, 'sources')
  assert.equal(v13Pass.ok, true, v13Pass.errors.join('; '))
})
