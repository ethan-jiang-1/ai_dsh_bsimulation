import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { installPresentReceipts, recordPresentEvent, type PresentSkipNotice } from '../../../packages/bizsim-pack/src/host/receipts.ts'
import { readPresentReceipts } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { freshRun } from '../../helpers/run.mjs'

const SESSION = 'session-host-0001'

// Each case stands alone: a refused append is reported, never fatal to the batch.

function eventFor(runDir: string, name = 'deliverables/FINAL.md') {
  return {
    type: 'deliverables/presented',
    seq: 11,
    data: { turn: 1, callId: 'call-9', files: [{ path: path.join(runDir, name) }] },
  }
}

test('a presented file in a case gets one relative receipt', () => {
  const runDir = freshRun()
  const written = recordPresentEvent({ session: { header: { id: SESSION } }, event: eventFor(runDir) })
  assert.equal(written.length, 1)
  const rows = readPresentReceipts(runDir)
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.session_id, SESSION)
  assert.equal(rows[0]!.path, 'deliverables/FINAL.md')
  assert.equal(rows[0]!.seq, 11)
})

test('a file outside a case is ignored', () => {
  const runDir = freshRun()
  const outside = path.join(path.dirname(runDir), 'not-a-case')
  fs.mkdirSync(outside, { recursive: true })
  const written = recordPresentEvent({ session: { header: { id: SESSION } }, event: eventFor(outside, 'FINAL.md') })
  assert.deepEqual(written, [])
})

test('a non-present event is ignored', () => {
  freshRun()
  const written = recordPresentEvent({ session: { header: { id: SESSION } }, event: { type: 'turn/end', seq: 1 } })
  assert.deepEqual(written, [])
})

test('the listener is best-effort when the case is read-only', (ctx) => {
  if (process.platform === 'win32') return ctx.skip('POSIX permissions only')
  const runDir = freshRun()
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.chmodSync(path.join(runDir, 'logs'), 0o500)
  const warnings: string[] = []
  let listener: ((session: unknown, event: unknown) => void) | null = null
  installPresentReceipts({ on: (_name, fn) => { listener = fn }, logger: { warn: (line: string) => warnings.push(line) } })
  try {
    assert.doesNotThrow(() => { listener!({ header: { id: SESSION } }, eventFor(runDir)) })
    assert.equal(readPresentReceipts(runDir).length, 0)
    assert.equal(warnings.length, 1)
  } finally {
    fs.chmodSync(path.join(runDir, 'logs'), 0o700)
  }
})

test('malformed present events are ignored instead of throwing', () => {
  const runDir = freshRun()
  assert.deepEqual(recordPresentEvent({ session: { header: { id: SESSION } }, event: { type: 'other' } }), [])
  assert.deepEqual(recordPresentEvent({ session: { header: { id: SESSION } }, event: { type: 'deliverables/presented', data: { files: 'x' } } }), [])
  assert.deepEqual(recordPresentEvent({ session: {}, event: eventFor(runDir) }), [])
  assert.deepEqual(recordPresentEvent({ session: { header: { id: SESSION } }, event: { type: 'deliverables/presented', data: { files: [{}, { path: ' ' }] } } }), [])
  const callIdFallback = { type: 'deliverables/presented', seq: 12, data: { turn: 2, callID: 'call-10', files: [{ path: path.join(runDir, 'deliverables/FINAL.md') }] } }
  assert.equal(recordPresentEvent({ session: { header: { id: SESSION } }, event: callIdFallback }).length, 1)
})

test('a read-only case in a batch does not cost the other cases their receipt', () => {
  const writable = freshRun()
  const readOnly = freshRun()
  fs.chmodSync(path.join(readOnly, 'logs'), 0o500)
  try {
    const event = {
      type: 'deliverables/presented',
      seq: 12,
      data: {
        turn: 1,
        callId: 'call-10',
        files: [
          { path: path.join(readOnly, 'deliverables/FINAL.md') },
          { path: path.join(writable, 'deliverables/FINAL.md') },
        ],
      },
    }
    const skipped: PresentSkipNotice[] = []
    const written = recordPresentEvent({
      session: { header: { id: SESSION } },
      event,
      onSkip: skip => skipped.push(skip),
    })
    assert.equal(written.length, 1, 'the writable case still gets its receipt')
    assert.equal(skipped.length, 1, 'the refusal is reported, not swallowed')
    assert.match(skipped[0]!.error, /G19|EACCES|denied/)
    assert.equal(readPresentReceipts(writable).length, 1)
    assert.deepEqual(readPresentReceipts(readOnly), [], 'the read-only case has no receipt')
  } finally {
    fs.chmodSync(path.join(readOnly, 'logs'), 0o700)
  }
})

// BUG-468 regression
test('recordPresentEvent resolves relative deliverables/presented paths against workingDirectory and session cwd', () => {
  const runDir = freshRun()
  const relEvent = {
    type: 'deliverables/presented',
    seq: 21,
    data: { turn: 2, callId: 'call-rel-1', files: [{ path: 'deliverables/FINAL.md' }] },
  }
  const written = recordPresentEvent({
    session: { id: SESSION, header: { id: SESSION, cwd: runDir } },
    event: relEvent,
  })
  assert.equal(written.length, 1)

  const wsRoot = path.dirname(path.dirname(runDir))
  const wdWritten = recordPresentEvent({
    session: { id: SESSION, header: { id: SESSION, cwd: wsRoot } },
    workingDirectory: { get: () => runDir },
    event: { ...relEvent, seq: 22, data: { ...relEvent.data, files: [{ path: 'deliverables/OTHER.md' }] } },
  })
  assert.equal(wdWritten.length, 1)

  const rows = readPresentReceipts(runDir)
  assert.equal(rows.length, 2)
  assert.equal(rows[0]!.path, 'deliverables/FINAL.md')
  assert.equal(rows[1]!.path, 'deliverables/OTHER.md')

  // Outside/nonexistent relative path with no matching case still skips safely
  assert.deepEqual(
    recordPresentEvent({
      session: { id: SESSION, header: { id: SESSION, cwd: wsRoot } },
      event: { type: 'deliverables/presented', seq: 23, data: { files: [{ path: '../outside.md' }] } },
    }),
    [],
  )

  // Listener forwards workingDirectory safely and degrades if ctx.get throws
  let wdThrowListener: ((session: unknown, event: unknown) => void) | null = null
  installPresentReceipts({
    on: (_n, fn) => { wdThrowListener = fn },
    get: () => { throw new Error('no wd service') },
    logger: { warn: () => {} },
  })
  wdThrowListener!(
    { id: SESSION, header: { id: SESSION, cwd: runDir } },
    { ...relEvent, seq: 24, data: { ...relEvent.data, files: [{ path: 'deliverables/THIRD.md' }] } },
  )
  assert.equal(readPresentReceipts(runDir).length, 3)
})

test('recordPresentEvent isolates per-entry readState/makePresentReceipt errors without aborting remaining files', () => {
  const badStateRun = freshRun()
  const goodRun = freshRun()
  const st = JSON.parse(fs.readFileSync(path.join(badStateRun, 'state.json'), 'utf8')) as { phase: string }
  st.phase = 'BOGUS_PHASE'
  fs.writeFileSync(path.join(badStateRun, 'state.json'), JSON.stringify(st), 'utf8')
  const skipped: PresentSkipNotice[] = []
  const written = recordPresentEvent({
    session: { header: { id: SESSION } },
    event: {
      type: 'deliverables/presented',
      seq: 30,
      data: {
        files: [
          { path: path.join(badStateRun, 'deliverables/FINAL.md') },
          { path: path.join(goodRun, 'deliverables/FINAL.md') },
        ],
      },
    },
    onSkip: info => skipped.push(info),
  })
  assert.equal(written.length, 1)
  assert.equal(skipped.length, 1)

  const badSeqSkips: PresentSkipNotice[] = []
  const badSeqWritten = recordPresentEvent({
    session: { header: { id: SESSION } },
    event: {
      type: 'deliverables/presented',
      seq: undefined,
      data: { files: [{ path: path.join(goodRun, 'deliverables/FINAL.md') }] },
    },
    onSkip: info => badSeqSkips.push(info),
  })
  assert.deepEqual(badSeqWritten, [])
  assert.equal(badSeqSkips.length, 1)
})

