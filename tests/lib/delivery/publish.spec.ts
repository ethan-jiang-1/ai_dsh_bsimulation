import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { appendPresentReceipt, makePresentReceipt, type PresentReceiptRow } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'

type MutableReceipt = { -readonly [K in keyof PresentReceiptRow]: PresentReceiptRow[K] }
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { withHome } from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'

const bp = BP
const SESSION = 'session-publish-0001'

function freshClosedRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-publish-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'quick_review' })
  mutateState(runDir, (state) => {
    state.phase = 'closed'
    state.status = 'closed_unpublished'
  })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n', 'utf8')
  withHome(undefined, () => attachSession(runDir, SESSION))
  return runDir
}

function writeSession(runDir: string, events: unknown[]) {
  const home = path.join(path.dirname(runDir), 'home')
  const dir = path.join(home, 'sessions', '--test--', SESSION)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'session.v4.jsonl'),
    `${events.map((event: unknown) => JSON.stringify(event)).join('\n')}\n`,
    'utf8',
  )
  return home
}

function presentEvent(file: string) {
  return { type: 'deliverables/presented', data: { files: [{ path: file, description: 'brief' }] } }
}

/** A persisted event with the `seq` the log and the receipt both carry. */
function presentedAt(seq: number, file: string, callId: string | null = null) {
  return {
    seq,
    type: 'deliverables/presented',
    data: { callId, turn: 1, files: [{ path: file, description: 'brief' }] },
  }
}

function receiptFor(runDir: string, { seq = 1, callId = null, file = 'deliverables/FINAL.md', sessionId = SESSION }: { seq?: number; callId?: string | null; file?: string; sessionId?: string } = {}) {
  return makePresentReceipt({
    sessionId,
    seq,
    callId,
    turn: 1,
    caseDir: runDir,
    file: path.join(runDir, file),
  })
}

function checkLog(runDir: string) {
  return fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8')
}

test('publishing requires a present record for FINAL', () => {
  const runDir = freshClosedRun()
  const home = writeSession(runDir, [presentEvent(path.join(runDir, 'deliverables/FINAL.md'))])
  const state = withHome(home, () => publishRun(runDir))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(checkLog(runDir), /\| publish \| PASS \|/)
  assert.doesNotMatch(checkLog(runDir), /\/Users\//)
  assert.doesNotMatch(checkLog(runDir), /deliverables\/FINAL\.md.*deliverables\/FINAL\.md/)
  assert.throws(() => withHome(home, () => publishRun(runDir)), /already accepted_working_view/)
})

test('a log without a present record fails and keeps status', () => {
  const runDir = freshClosedRun()
  const before = readState(runDir).status
  const home = writeSession(runDir, [])
  assert.throws(() => withHome(home, () => publishRun(runDir)), /present/)
  assert.equal(readState(runDir).status, before)
  assert.match(checkLog(runDir), /\| publish \| FAIL \|/)
})

test('a present record for another file does not satisfy publish', () => {
  const runDir = freshClosedRun()
  const other = path.join(runDir, 'deliverables/OTHER.md')
  const home = writeSession(runDir, [presentEvent(other)])
  assert.throws(() => withHome(home, () => publishRun(runDir)), /present/)
})

test('an unset DSH_HOME fails with an actionable message', () => {
  const runDir = freshClosedRun()
  const before = readState(runDir).status
  assert.throws(
    () => withHome(undefined, () => publishRun(runDir)),
    /DSH_HOME/,
  )
  assert.equal(readState(runDir).status, before)
})

test('a relative present path is resolved against the run directory', () => {
  const runDir = freshClosedRun()
  const home = writeSession(runDir, [presentEvent('deliverables/FINAL.md')])
  const state = withHome(home, () => publishRun(runDir))
  assert.equal(state.status, 'accepted_working_view')
})

test('a relative present path to another file still fails', () => {
  const runDir = freshClosedRun()
  const home = writeSession(runDir, [presentEvent('deliverables/OTHER.md')])
  assert.throws(() => withHome(home, () => publishRun(runDir)), /present/)
})

test('publish refuses a run that is not closed', () => {
  const runDir = freshClosedRun()
  mutateState(runDir, (state) => {
    state.phase = 'reviewed'
  })
  assert.throws(() => publishRun(runDir), /phase is reviewed, expected closed/)
  assert.match(checkLog(runDir), /\| publish \| FAIL \|/)
})

test('publish refuses a closed run without FINAL', () => {
  const runDir = freshClosedRun()
  fs.rmSync(path.join(runDir, 'deliverables/FINAL.md'))
  assert.throws(() => publishRun(runDir), /FINAL\.md missing/)
  assert.match(checkLog(runDir), /\| publish \| FAIL \|/)
})

test('publish refuses without a linked session', () => {
  const runDir = freshClosedRun()
  mutateState(runDir, (state) => {
    state.session_id = null
  })
  assert.throws(() => publishRun(runDir), /session_id not linked/)
})

test('publish refuses when the session log cannot be found', () => {
  const runDir = freshClosedRun()
  const home = writeSession(runDir, [])
  fs.rmSync(path.join(home, 'sessions', '--test--', SESSION, 'session.v4.jsonl'))
  assert.throws(() => withHome(home, () => publishRun(runDir)), /session log not found/)
})

test('publish refuses when the session log is unreadable', () => {
  const runDir = freshClosedRun()
  const home = writeSession(runDir, [])
  fs.writeFileSync(path.join(home, 'sessions', '--test--', SESSION, 'session.v4.jsonl.zstd'), Buffer.from('not zstd'))
  assert.throws(() => withHome(home, () => publishRun(runDir)), /session log unreadable/)
})

test('publish resolves a present path through a symlinked run dir', () => {
  const runDir = freshClosedRun()
  const link = path.join(path.dirname(runDir), 'link')
  fs.symlinkSync(runDir, link, 'dir')
  const realFinal = fs.realpathSync(path.join(runDir, 'deliverables/FINAL.md'))
  writeSession(link, [presentEvent(realFinal)])
  const home = path.join(path.dirname(link), 'home')
  const state = withHome(home, () => publishRun(link))
  assert.equal(state.status, 'accepted_working_view')
})


test('a v10 closed run must be closed_unpublished before publish', () => {
  const runDir = freshClosedRun()
  mutateState(runDir, (state) => {
    state.status = 'draft_by_agent'
  })
  assert.throws(() => publishRun(runDir), /expected closed_unpublished/)
})

test('a receipt publishes a moved case when the original log is gone', () => {
  const runDir = freshClosedRun()
  const receipt = makePresentReceipt({
    sessionId: SESSION,
    seq: 3,
    callId: 'call-1',
    turn: 1,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
    pack: 'dsh-bizsim-pack@0.1.5',
  })
  appendPresentReceipt(runDir, receipt)
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-')), 'case-moved')
  fs.cpSync(runDir, moved, { recursive: true })
  const state = withHome(undefined, () => publishRun(moved))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(checkLog(moved), /FINAL presented: deliverables\/FINAL\.md \(receipt-only\)/)
})

test('a moved case publishes with a receipt even under a different DSH home', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, makePresentReceipt({
    sessionId: SESSION,
    seq: 4,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
  }))
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-home-')), 'case-moved')
  fs.cpSync(runDir, moved, { recursive: true })
  const otherHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-other-home-'))
  const state = withHome(otherHome, () => publishRun(moved))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(checkLog(moved), /\(receipt-only\)/)
})

test('a receipt for another session does not publish', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, makePresentReceipt({
    sessionId: 'session-other-0001',
    seq: 3,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
  }))
  assert.throws(() => withHome(undefined, () => publishRun(runDir)), /no matching receipt.*DSH_HOME is unset/)
  assert.equal(readState(runDir).status, 'closed_unpublished')
})

test('a receipt that agrees with the log publishes on the log', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 7, callId: 'call-7' }))
  const home = writeSession(runDir, [presentedAt(7, path.join(runDir, 'deliverables/FINAL.md'), 'call-7')])
  const state = withHome(home, () => publishRun(runDir))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(checkLog(runDir), /\(session log\)/)
  assert.doesNotMatch(checkLog(runDir), /receipt-only/)
})

test('a receipt that disagrees with a readable log fails closed', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 9, callId: 'call-9' }))
  const home = writeSession(runDir, [presentedAt(7, path.join(runDir, 'deliverables/FINAL.md'), 'call-7')])
  assert.throws(
    () => withHome(home, () => publishRun(runDir)),
    (error) => {
      const message = errorMessage(error)
      assert.match(message, /does not reconcile/)
      assert.match(message, /logs\/present\.jsonl/)
      assert.match(message, /session\.v4\.jsonl/)
      assert.ok(message.includes(path.join(home, 'sessions')), 'the operator keeps the real log path')
      return true
    },
  )
  assert.equal(readState(runDir).status, 'closed_unpublished')
  const log = checkLog(runDir)
  assert.match(log, /\| publish \| FAIL \|/)
  assert.match(log, /\.\/logs\/present\.jsonl/)
  assert.match(log, /\$DSH_HOME\/sessions/)
  assert.equal(log.includes(runDir), false, 'the FAIL row carries the case path')
  assert.equal(log.includes(home), false, 'the FAIL row carries the absolute DSH home')
})

test('a receipt without a seq cannot reconcile against a readable log', () => {
  const runDir = freshClosedRun()
  const row: Partial<MutableReceipt> = receiptFor(runDir, { seq: 3 })
  delete row.seq
  appendPresentReceipt(runDir, row as PresentReceiptRow)
  const home = writeSession(runDir, [presentedAt(3, path.join(runDir, 'deliverables/FINAL.md'))])
  assert.throws(() => withHome(home, () => publishRun(runDir)), /does not reconcile/)
  assert.equal(readState(runDir).status, 'closed_unpublished')
})

test('a receipt alone is labelled receipt-only', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 3 }))
  const state = withHome(undefined, () => publishRun(runDir))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(checkLog(runDir), /\(receipt-only\)/)
})

test('a moved case still reconciles through the log by seq', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 5, callId: 'call-5' }))
  const home = writeSession(runDir, [presentedAt(5, path.join(runDir, 'deliverables/FINAL.md'), 'call-5')])
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-reconcile-')), 'case-moved')
  fs.cpSync(runDir, moved, { recursive: true })
  fs.writeFileSync(
    path.join(moved, 'logs/migration.json'),
    `${JSON.stringify({ schema: 1, migrated_from: runDir }, null, 2)}\n`,
    'utf8',
  )
  const state = withHome(home, () => publishRun(moved))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(checkLog(moved), /\(session log\)/)
})

test('a receipt must reconcile with a presented FINAL, not any presented file', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 7 }))
  const home = writeSession(runDir, [presentedAt(7, path.join(runDir, 'deliverables/DRAFT.md'))])
  assert.throws(
    () => withHome(home, () => publishRun(runDir)),
    /does not reconcile/,
  )
  assert.equal(readState(runDir).status, 'closed_unpublished')
  assert.match(checkLog(runDir), /\| publish \| FAIL \|/)
})

test('a presented FINAL from a different case root does not publish this run', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 7 }))
  const otherRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-other-case-'))
  const other = path.join(otherRoot, path.basename(runDir))
  fs.cpSync(runDir, other, { recursive: true })
  const home = writeSession(runDir, [presentedAt(7, path.join(other, 'deliverables/FINAL.md'))])
  assert.throws(
    () => withHome(home, () => publishRun(runDir)),
    (error) => {
      const message = errorMessage(error)
      assert.match(message, /does not reconcile/)
      assert.match(message, /\bG17\b/)
      return true
    },
  )
  assert.equal(readState(runDir).status, 'closed_unpublished')
})

test('G17/G18: publish rejects a cross-workspace receipt or escaping symlink receipt naming its rule id', () => {
  const runDir = freshClosedRun()
  const otherRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-other-ws-'))
  const otherCase = path.join(otherRoot, path.basename(runDir))
  fs.cpSync(runDir, otherCase, { recursive: true })

  appendPresentReceipt(runDir, {
    schema: 1,
    session_id: SESSION,
    seq: 9,
    path: path.join(otherCase, 'deliverables/FINAL.md'),
  } as PresentReceiptRow)
  assert.throws(() => withHome(undefined, () => publishRun(runDir)), /\bG17\b/)

  const symRun = freshClosedRun()
  fs.symlinkSync(path.join(otherCase, 'deliverables'), path.join(symRun, 'escape'))
  appendPresentReceipt(symRun, {
    schema: 1,
    session_id: SESSION,
    seq: 9,
    path: 'escape/FINAL.md',
  } as PresentReceiptRow)
  assert.throws(() => withHome(undefined, () => publishRun(symRun)), /\bG18\b/)

  // C1.1: dangling escaping symlink in receipt must also fail naming G18
  const danglingRun = freshClosedRun()
  fs.symlinkSync(path.join(otherRoot, 'missing-dir'), path.join(danglingRun, 'escape_dangling'))
  appendPresentReceipt(danglingRun, {
    schema: 1,
    session_id: SESSION,
    seq: 9,
    path: 'escape_dangling/FINAL.md',
  } as PresentReceiptRow)
  assert.throws(() => withHome(undefined, () => publishRun(danglingRun)), /\bG18\b/)

  // M1.1: an older valid receipt paired with a newer cross-workspace receipt must STILL fail G17
  const mixedRun = freshClosedRun()
  appendPresentReceipt(mixedRun, receiptFor(mixedRun, { seq: 1 }))
  appendPresentReceipt(mixedRun, {
    schema: 1,
    session_id: SESSION,
    seq: 2,
    path: path.join(otherCase, 'deliverables/FINAL.md'),
  } as PresentReceiptRow)
  assert.throws(() => withHome(undefined, () => publishRun(mixedRun)), /\bG17\b/)

  // M1.2: log-only cross-workspace deliverables/presented event (no receipt) must surface G17
  const logOnlyOutside = freshClosedRun()
  const home = writeSession(logOnlyOutside, [presentedAt(4, path.join(otherCase, 'deliverables/FINAL.md'))])
  assert.throws(() => withHome(home, () => publishRun(logOnlyOutside)), /\bG17\b/)
})

test('moved case rejects non-FINAL presented file under migrated_from', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 11, callId: 'call-11' }))
  const home = writeSession(runDir, [presentedAt(11, path.join(runDir, 'work/scratch.txt'), 'call-11')])
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-nonfinal-')), 'case-moved')
  fs.cpSync(runDir, moved, { recursive: true })
  fs.writeFileSync(
    path.join(moved, 'logs/migration.json'),
    `${JSON.stringify({ schema: 1, migrated_from: runDir }, null, 2)}\n`,
    'utf8',
  )
  assert.throws(() => withHome(home, () => publishRun(moved)), /does not reconcile/)
  assert.equal(readState(moved).status, 'closed_unpublished')
  assert.match(checkLog(moved), /\| publish \| FAIL \|/)
})

test('moved case reconciles deliverables FINAL after adopt move removes migrated_from', () => {
  const runDir = freshClosedRun()
  appendPresentReceipt(runDir, receiptFor(runDir, { seq: 12, callId: 'call-12' }))
  const home = writeSession(runDir, [presentedAt(12, path.join(runDir, 'deliverables/FINAL.md'), 'call-12')])
  const moved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-moved-deleted-')), 'case-moved')
  fs.cpSync(runDir, moved, { recursive: true })
  fs.writeFileSync(
    path.join(moved, 'logs/migration.json'),
    `${JSON.stringify({ schema: 1, migrated_from: runDir }, null, 2)}\n`,
    'utf8',
  )
  fs.rmSync(runDir, { recursive: true, force: true })
  const state = withHome(home, () => publishRun(moved))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(checkLog(moved), /\(session log\)/)
})

// BUG-774 regression
test('every publish refusal appends exactly one FAIL row', async () => {
  // The CLI's blocked/superseded branch refuses before `publishRun`, so the
  // audit path inside it never ran and the case kept no record of the attempt.
  const { publish } = await import('../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts')
  for (const status of ['blocked', 'superseded'] as const) {
    const runDir = freshClosedRun()
    mutateState(runDir, (state) => { state.status = status })
    const log = path.join(runDir, 'logs/checks.md')
    const before = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0

    assert.throws(() => publish.run({ positional: ['publish', runDir], flags: {} }), /cannot publish a /)

    const rows = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean)
    assert.equal(rows.length, before + 1, `${status}: exactly one audit row`)
    assert.match(rows[rows.length - 1] ?? '', /\| publish \| FAIL \|/)
    assert.equal(readState(runDir).status, status, 'the refusal does not change status')
  }
})

// BUG-774 regression (pack refusal)
test('a pack-mismatch publish refusal appends exactly one FAIL row too', async () => {
  // The blocked/superseded branch was the card's example; `assertAgentPack` runs
  // before it and refused with no audit row (reviewer4 finding 5).
  const { publish } = await import('../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts')
  const runDir = freshClosedRun()
  const file = path.join(runDir, 'state.json')
  const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  doc.agent_pack = { ...(doc.agent_pack as Record<string, unknown>), version: '0.0.1' }
  fs.writeFileSync(file, JSON.stringify(doc, null, 2))
  const log = path.join(runDir, 'logs/checks.md')
  const before = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0

  assert.throws(() => publish.run({ positional: ['publish', runDir], flags: {} }), /agent pack/i)

  const rows = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean)
  assert.equal(rows.length, before + 1, 'exactly one audit row')
  assert.match(rows[rows.length - 1] ?? '', /\| publish \| FAIL \|/)
})

// BUG-781 regression
test('a publish whose audit append fails leaves the status and the log unchanged', () => {
  // `accept()` committed the status and then appended its PASS row (and the
  // frozen summary), so a failed audit append left a published case with no
  // PASS row and a retry that was refused as already published (BUG-781).
  const runDir = freshClosedRun()
  const home = writeSession(runDir, [presentEvent(path.join(runDir, 'deliverables/FINAL.md'))])
  const statusBefore = readState(runDir).status
  const log = path.join(runDir, 'logs/checks.md')
  fs.rmSync(log, { force: true })
  fs.mkdirSync(log)

  let refused: Error | null = null
  try {
    withHome(home, () => publishRun(runDir))
  } catch (error) {
    refused = error as Error
  }
  assert.ok(refused, 'a broken audit sink must refuse the publish')
  assert.equal(readState(runDir).status, statusBefore, 'the status did not commit')
  assert.ok(fs.lstatSync(log).isDirectory(), 'the refusal leaves the swapped entry alone')
  assert.equal(fs.existsSync(path.join(runDir, 'logs/session-summary.json')), false, 'no frozen summary was written either')
  assert.match(refused.message, /G20: cannot commit logs\/checks\.md: it is not a regular file/)
})
