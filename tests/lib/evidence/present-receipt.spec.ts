import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  appendPresentReceipt,
  caseRelativePath,
  findCaseRootForFile,
  findPresentReceipt,
  makePresentReceipt,
  presentEvidenceInvalidation,
  readPresentReceipts,
} from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'
import { freshRun, writeFinal } from '../../helpers/run.ts'
import { sessionHeader, writeSessionEvents } from '../../helpers/session-events.ts'

const SESSION = 'session-receipt-0001'

function caseWithSession() {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    state.session_id = SESSION
  })
  return runDir
}

test('a present receipt round-trips and matches its session and file', () => {
  const runDir = caseWithSession()
  const file = path.join(runDir, 'deliverables/FINAL.md')
  const row = makePresentReceipt({ sessionId: SESSION, seq: 7, callId: 'call-1', turn: 2, caseDir: runDir, file, pack: 'dsh-bizsim-pack@0.1.5' })
  appendPresentReceipt(runDir, row)
  const rows = readPresentReceipts(runDir)
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.path, 'deliverables/FINAL.md')
  assert.equal(findPresentReceipt(runDir, SESSION, 'deliverables/FINAL.md')!.seq, 7)
  assert.equal(findPresentReceipt(runDir, 'session-other', 'deliverables/FINAL.md'), null)
  assert.equal(findPresentReceipt(runDir, SESSION, 'deliverables/OTHER.md'), null)
})

test('a receipt path cannot escape the case', () => {
  const runDir = caseWithSession()
  assert.equal(caseRelativePath(runDir, path.join(runDir, '..', 'outside.md')), null)
  assert.throws(() => makePresentReceipt({
    sessionId: SESSION,
    seq: 1,
    caseDir: runDir,
    file: path.join(runDir, '..', 'outside.md'),
  }), /outside the case/)
  appendPresentReceipt(runDir, { schema: 1, session_id: SESSION, seq: 2, path: '../outside.md' } as never)
  assert.equal(findPresentReceipt(runDir, SESSION, 'deliverables/FINAL.md'), null)
})

test('a malformed receipt line is skipped, not fatal', () => {
  const runDir = caseWithSession()
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'logs/present.jsonl'), '{ not json\n{"schema":1,"session_id":"x","path":"a"}\n')
  assert.equal(readPresentReceipts(runDir).length, 1)
})

test('the case root is found by walking up from a presented file', () => {
  const runDir = caseWithSession()
  const file = path.join(runDir, 'deliverables/FINAL.md')
  assert.equal(findCaseRootForFile(file), runDir)
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-outside-'))
  fs.writeFileSync(path.join(outside, 'state.json'), '{}')
  fs.writeFileSync(path.join(outside, 'RUN_RECORD.md'), '# record\n')
  assert.equal(findCaseRootForFile(path.join(outside, 'FINAL.md')), null)
})

test('an escaping receipt file is refused, not followed', () => {
  const runDir = caseWithSession()
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  const outside = path.join(runDir, '..', `outside-receipt-${process.pid}.jsonl`)
  fs.writeFileSync(outside, '{"schema":1,"session_id":"session-other","path":"deliverables/FINAL.md"}\n')
  fs.symlinkSync(outside, path.join(runDir, 'logs/present.jsonl'))
  try {
    assert.throws(
      () => readPresentReceipts(runDir),
      error => /G18|contain|symlink/i.test(errorMessage(error)),
      'an escaping receipt file must be refused, not read',
    )
  } finally {
    fs.rmSync(outside, { force: true })
  }
})

test('publishRun logs a FAIL audit row and names receipt when present.jsonl is EISDIR or escapes case', () => {
  const makeClosedRun = () => {
    const runDir = caseWithSession()
    mutateState(runDir, (state) => {
      state.phase = 'closed'
      state.status = 'closed_unpublished'
    })
    fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n', 'utf8')
    return runDir
  }

  // Case 1: logs/present.jsonl is a directory (EISDIR).
  const dirRun = makeClosedRun()
  fs.mkdirSync(path.join(dirRun, 'logs/present.jsonl'), { recursive: true })
  const beforeDirChecks = fs.readFileSync(path.join(dirRun, 'logs/checks.md'), 'utf8')
  assert.throws(
    () => publishRun(dirRun),
    error => /receipt|unreadable|EISDIR/i.test(errorMessage(error)),
  )
  const afterDirChecks = fs.readFileSync(path.join(dirRun, 'logs/checks.md'), 'utf8')
  assert.notEqual(afterDirChecks, beforeDirChecks)
  assert.match(afterDirChecks.slice(beforeDirChecks.length), /\|\s*publish\s*\|\s*FAIL\s*\|/)

  // Case 2: logs/present.jsonl is an escaping symlink (G18).
  const symRun = makeClosedRun()
  const outside = path.join(path.dirname(symRun), `outside-publish-receipt-${process.pid}.jsonl`)
  fs.writeFileSync(outside, '{"schema":1,"session_id":"session-receipt-0001","seq":1,"path":"deliverables/FINAL.md"}\n', 'utf8')
  fs.mkdirSync(path.join(symRun, 'logs'), { recursive: true })
  fs.symlinkSync(outside, path.join(symRun, 'logs/present.jsonl'))
  try {
    const beforeSymChecks = fs.readFileSync(path.join(symRun, 'logs/checks.md'), 'utf8')
    assert.throws(
      () => publishRun(symRun),
      error => /G18|symlink/i.test(errorMessage(error)) && /cannot publish from receipt/i.test(errorMessage(error)),
    )
    const afterSymChecks = fs.readFileSync(path.join(symRun, 'logs/checks.md'), 'utf8')
    assert.notEqual(afterSymChecks, beforeSymChecks)
    assert.match(afterSymChecks.slice(beforeSymChecks.length), /\|\s*publish\s*\|\s*FAIL\s*\|/)
  } finally {
    fs.rmSync(outside, { force: true })
  }
})

test('presentEvidenceInvalidation returns a discriminated PresentWatermark for seq and null max_seq markers', () => {
  const runDir = freshRun()
  assert.equal(presentEvidenceInvalidation(runDir), null)
  const marker = path.join(runDir, 'logs', 'present.invalidated.json')
  fs.mkdirSync(path.dirname(marker), { recursive: true })
  fs.writeFileSync(marker, JSON.stringify({ invalidated_at: '2026-12-21T00:00:00.000Z', session_id: SESSION, max_seq: 12 }))
  assert.deepEqual(presentEvidenceInvalidation(runDir), {
    kind: 'at',
    at: Date.parse('2026-12-21T00:00:00.000Z'),
    sessionId: SESSION,
    watermark: { kind: 'seq', maxSeq: 12 },
  })

  fs.writeFileSync(marker, JSON.stringify({ invalidated_at: '2026-12-21T00:00:00.000Z', session_id: SESSION, max_seq: null }))
  assert.equal(presentEvidenceInvalidation(runDir)?.kind, 'at')
  assert.deepEqual((presentEvidenceInvalidation(runDir) as { watermark: unknown }).watermark, { kind: 'since_rerun' })

  fs.writeFileSync(marker, JSON.stringify({ invalidated_at: '2026-12-21T00:00:00.000Z', session_id: SESSION }))
  assert.deepEqual((presentEvidenceInvalidation(runDir) as { watermark: unknown }).watermark, { kind: 'since_rerun' })

  fs.writeFileSync(marker, JSON.stringify({ invalidated_at: '2026-12-21T00:00:00.000Z', session_id: SESSION, max_seq: -1 }))
  assert.deepEqual((presentEvidenceInvalidation(runDir) as { watermark: unknown }).watermark, { kind: 'never' })

  fs.writeFileSync(marker, JSON.stringify({ invalidated_at: '2026-12-21T00:00:00.000Z', session_id: SESSION, max_seq: 'bad' }))
  assert.deepEqual((presentEvidenceInvalidation(runDir) as { watermark: unknown }).watermark, { kind: 'never' })

  fs.writeFileSync(marker, '{not-json')
  assert.deepEqual(presentEvidenceInvalidation(runDir), { kind: 'never' })
})

test('receipt-backed publishRun honors since_rerun invalidation marker timestamps', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-since-rerun-receipt-'))
  const home = path.join(base, 'home')
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const runDir = caseWithSession()
    writeFinal(runDir)
    mutateState(runDir, (state) => {
      state.phase = 'closed'
      state.status = 'closed_unpublished'
    })
    const finalFile = path.join(runDir, 'deliverables/FINAL.md')
    const invalidatedAtMs = Date.parse('2026-12-21T12:00:00.000Z')
    const marker = path.join(runDir, 'logs', 'present.invalidated.json')
    fs.mkdirSync(path.dirname(marker), { recursive: true })
    fs.writeFileSync(
      marker,
      JSON.stringify({ invalidated_at: new Date(invalidatedAtMs).toISOString(), session_id: SESSION, max_seq: null }),
    )

    const sessionFile = path.join(home, 'sessions', 'ws', SESSION, 'session.v4.jsonl')
    writeSessionEvents(sessionFile, [
      sessionHeader({ id: SESSION, cwd: path.dirname(path.dirname(runDir)) }),
      { type: 'deliverables/presented', seq: 10, time: invalidatedAtMs - 1000, data: { files: ['deliverables/FINAL.md'] } },
      { type: 'deliverables/presented', seq: 11, time: invalidatedAtMs + 1000, data: { files: ['deliverables/FINAL.md'] } },
    ])

    // Stale receipt predating invalidated_at must be rejected.
    appendPresentReceipt(runDir, makePresentReceipt({
      sessionId: SESSION,
      seq: 10,
      caseDir: runDir,
      file: finalFile,
      now: new Date(invalidatedAtMs - 1000).toISOString(),
    }))
    assert.throws(() => publishRun(runDir), /present evidence predates the latest rerun/)

    // Replace with a fresh receipt postdating invalidated_at; publishRun succeeds.
    fs.writeFileSync(path.join(runDir, 'logs', 'present.receipts.jsonl'), '')
    appendPresentReceipt(runDir, makePresentReceipt({
      sessionId: SESSION,
      seq: 11,
      caseDir: runDir,
      file: finalFile,
      now: new Date(invalidatedAtMs + 1000).toISOString(),
    }))
    assert.equal(publishRun(runDir).status, 'accepted_working_view')
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(base, { recursive: true, force: true })
  }
})
