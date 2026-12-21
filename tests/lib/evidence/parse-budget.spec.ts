import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as zlib from 'node:zlib'
import { createParseBudget } from '../../../packages/bizsim-pack/src/lib/parse-budget.ts'
import { forEachSessionEvent, readSessionHeader, readSessionText } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { extractPdfText } from '../../../packages/bizsim-pack/src/lib/ingest-pdf.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-budget-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

test('createParseBudget enforces output byte ceilings, step ceilings, defaults, and invalid charges', () => {
  const unbounded = createParseBudget({ errorMessage: 'unbounded limit' })
  assert.equal(unbounded.usedOutput, 0)
  assert.equal(unbounded.usedSteps, 0)
  assert.equal(unbounded.remainingOutput(), Infinity)
  unbounded.chargeOutput(128)
  unbounded.chargeSteps()
  unbounded.chargeSteps(4)
  assert.equal(unbounded.usedOutput, 128)
  assert.equal(unbounded.usedSteps, 5)

  const coded = createParseBudget({
    maxOutputBytes: 100,
    maxSteps: 3,
    errorMessage: 'budget exceeded',
    errorCode: 'corrupt_pdf',
  })
  coded.chargeOutput(40)
  assert.equal(coded.remainingOutput(), 60)
  assert.throws(
    () => { coded.chargeOutput(61) },
    (err: unknown) => err instanceof Error && err.message === 'budget exceeded' && (err as { code?: string }).code === 'corrupt_pdf',
  )
  assert.throws(() => { coded.chargeOutput(-1) }, /budget exceeded/)
  assert.throws(() => { coded.chargeOutput(Number.NaN) }, /budget exceeded/)
  assert.throws(() => { coded.chargeSteps(-1) }, /budget exceeded/)
  assert.throws(() => { coded.chargeSteps(Number.POSITIVE_INFINITY) }, /budget exceeded/)

  const stepBounded = createParseBudget({ maxOutputBytes: 10, maxSteps: 2, errorMessage: 'steps exceeded' })
  stepBounded.chargeSteps(2)
  assert.throws(
    () => { stepBounded.chargeSteps(1) },
    (err: unknown) => err instanceof Error && err.message === 'steps exceeded' && !('code' in err),
  )
  stepBounded.chargeOutput(10)
  assert.equal(stepBounded.remainingOutput(), 0)
  assert.throws(() => { createParseBudget({ maxOutputBytes: Number.NaN, errorMessage: 'bad max' }) }, /bad max/)
  assert.throws(() => { createParseBudget({ maxOutputBytes: -5, errorMessage: 'bad max' }) }, /bad max/)
  assert.throws(() => { createParseBudget({ maxSteps: Number.NaN, errorMessage: 'bad steps' }) }, /bad steps/)
  assert.throws(() => { createParseBudget({ maxSteps: -1, errorMessage: 'bad steps' }) }, /bad steps/)
})

test('readSessionHeader, forEachSessionEvent, and readSessionText share the bounded zstd frame iterator across concatenated frames', () => {
  const dir = tempDir('zstd')
  const validLog = path.join(dir, 'session.v4.jsonl.zstd')
  const headerLine = `${JSON.stringify({ type: 'session', id: 'session-ok', cwd: '/ws' })}\n`
  const eventLine = `${JSON.stringify({ type: 'turn/start', seq: 1 })}\n`
  fs.writeFileSync(validLog, Buffer.concat([
    zlib.zstdCompressSync(Buffer.from(headerLine, 'utf8')),
    zlib.zstdCompressSync(Buffer.from(eventLine, 'utf8')),
  ]))
  assert.equal(readSessionHeader(validLog)?.id, 'session-ok')
  assert.equal(readSessionHeader(validLog, { includeWorkingDirectory: true }).header?.id, 'session-ok')

  // 65 frames × 1 MiB of spaces compresses to a few KiB yet exceeds the 64 MiB aggregate cap.
  const fillerFrame = zlib.zstdCompressSync(Buffer.from(`${' '.repeat(1024 * 1024 - 1)}\n`, 'utf8'))
  const bombLog = path.join(dir, 'bomb.v4.jsonl.zstd')
  fs.writeFileSync(bombLog, Buffer.concat(Array.from({ length: 65 }, () => fillerFrame)))

  // readSessionHeader scans until the 64 MiB aggregate cap and fails closed with null.
  assert.equal(readSessionHeader(bombLog), null, 'readSessionHeader must fail closed at the aggregate zstd budget')
  // includeWorkingDirectory halts early at META_HEAD_BYTES (256 KiB) after frame 1 without returning a header.
  assert.equal(readSessionHeader(bombLog, { includeWorkingDirectory: true }).header, null)
  assert.throws(() => { readSessionText(bombLog) }, /exceeds decompressed size limit/)
  assert.throws(() => { forEachSessionEvent(bombLog, () => true) }, /exceeds decompressed size limit/)
})

test('extractPdfText enforces the shared ParseBudget step ceiling on pathological content streams', () => {
  // 500_005 non-whitespace tokens inside a BT..ET stream exceed MAX_PDF_PARSE_STEPS without growing decoded output.
  const content = `BT\n${'q '.repeat(500_005)}ET\n`
  const compressed = zlib.deflateSync(Buffer.from(content, 'latin1'))
  const pdf = Buffer.concat([
    Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    compressed,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ])
  assert.throws(
    () => { extractPdfText(pdf) },
    (err: unknown) => err instanceof Error && (err as { code?: string }).code === 'corrupt_pdf',
  )
})
