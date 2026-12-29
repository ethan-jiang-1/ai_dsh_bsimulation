import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { rotateRunIterationDirs, writeTransaction } from '../../../packages/bizsim-pack/src/lib/write.ts'
import { parseDocument, tableRows } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { appendCheckLog, appendDecision, decisionRows } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { freshRun } from '../../helpers/run.ts'

/**
 * The commit helper is only as good as its rollback at every position.
 *
 * The per-bug regressions injected one rename failure into one transaction.
 * This table fails the first, second, and third rename of a three-entry commit,
 * then asserts every pre-existing file is byte-identical and every new file is
 * absent. A future command that adds a fourth artifact gets a cell here, not a
 * new hand-written failure case.
 */
test('writeTransaction rolls back every entry position of a multi-file commit', () => {
  for (const failAt of [1, 2, 3]) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tx-'))
    fs.writeFileSync(path.join(root, 'a.md'), 'a-before\n', 'utf8')
    fs.writeFileSync(path.join(root, 'b.md'), 'b-before\n', 'utf8')
    fs.writeFileSync(path.join(root, 'c.md'), 'c-before\n', 'utf8')

    let calls = 0
    assert.throws(
      () => writeTransaction(root, [
        { file: 'a.md', text: 'a-after\n' },
        { file: 'b.md', text: 'b-after\n' },
        { file: 'c.md', text: 'c-after\n' },
        { file: 'new.md', text: 'new\n' },
      ], {
        rename(from, to) {
          calls += 1
          if (calls === failAt) throw new Error('injected rename failure')
          fs.renameSync(from, to)
        },
      }),
      /injected rename failure/,
      `failure at rename ${failAt} must throw`,
    )

    assert.equal(fs.readFileSync(path.join(root, 'a.md'), 'utf8'), 'a-before\n', `a.md after failAt=${failAt}`)
    assert.equal(fs.readFileSync(path.join(root, 'b.md'), 'utf8'), 'b-before\n', `b.md after failAt=${failAt}`)
    assert.equal(fs.readFileSync(path.join(root, 'c.md'), 'utf8'), 'c-before\n', `c.md after failAt=${failAt}`)
    assert.equal(fs.existsSync(path.join(root, 'new.md')), false, `new.md after failAt=${failAt}`)
  }
})

/**
 * A commit that creates only new files must leave none of them when a later
 * rename fails. The command-level half of the same contract is pinned in the
 * bug cards (BUG-781..786): a command that writes past this helper needs its
 * own fault cell.
 */
test('writeTransaction removes every newly created file when a later rename fails', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tx-new-'))
  let calls = 0
  assert.throws(() => writeTransaction(root, [
    { file: 'one/new-a.md', text: 'a\n' },
    { file: 'two/new-b.md', text: 'b\n' },
  ], {
    rename(from, to) {
      calls += 1
      if (calls === 2) throw new Error('injected rename failure')
      fs.renameSync(from, to)
    },
  }), /injected rename failure/)
  assert.equal(fs.existsSync(path.join(root, 'one/new-a.md')), false)
  assert.equal(fs.existsSync(path.join(root, 'two/new-b.md')), false)
})

test('writeTransaction preserves all bytes for duplicate append entries targeting one canonical file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tx-dup-append-'))
  try {
    fs.writeFileSync(path.join(root, 'log.md'), 'init\n', 'utf8')
    writeTransaction(root, [
      { file: 'log.md', text: 'first\n', append: true },
      { file: './log.md', text: 'second\n', append: true },
    ])
    assert.equal(fs.readFileSync(path.join(root, 'log.md'), 'utf8'), 'init\nfirst\nsecond\n')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('append writes a new line when a ledger lacks a trailing newline and seeds an empty ledger header', () => {
  const header = '# Decisions\n\n| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n'
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tx-newline-'))
  try {
    fs.mkdirSync(path.join(root, 'decisions'), { recursive: true })
    const target = path.join(root, 'decisions/DECISIONS.md')
    fs.writeFileSync(target, `${header}| DEC-000 | frame_run | intake | confirm | none | user | confirmed | old |`)
    writeTransaction(root, [{ file: 'decisions/DECISIONS.md', append: true, text: '| DEC-001 | frame_run | intake | confirm | none | user | confirmed | new |\n' }])
    assert.ok(fs.readFileSync(target, 'utf8').split('\n').includes('| DEC-001 | frame_run | intake | confirm | none | user | confirmed | new |'))
    fs.writeFileSync(target, '')
    writeTransaction(root, [{ file: 'decisions/DECISIONS.md', append: true, text: '| DEC-002 | frame_run | intake | confirm | none | user | confirmed | fresh |\n', header }])
    const empty = fs.readFileSync(target, 'utf8')
    assert.ok(empty.startsWith('# Decisions'))
    assert.match(empty, /\| DEC-002 \|/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), '')
  appendDecision(runDir, { type: 'frame_run', option: 'confirm', note: 'x', owner: 'operator' })
  assert.equal(decisionRows(runDir)[0]?.type, 'frame_run')
  const checksFile = path.join(runDir, 'logs/checks.md')
  fs.mkdirSync(path.dirname(checksFile), { recursive: true })
  fs.writeFileSync(checksFile, '| when | gate | result | detail |\n|---|---|---|---|\n| t | g | PASS | ok |')
  appendCheckLog(runDir, 'append-newline', true, 'ok')
  assert.doesNotThrow(() => tableRows(parseDocument(fs.readFileSync(checksFile, 'utf8'))))
})

test('rotateRunIterationDirs rolls back on mid-directory cpSync failure and refuses collisions or non-regular snapshots', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-rot-tx-'))
  try {
    const runDir = freshRun()
    fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
    fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'orig-assessment\n')
    fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'orig-decisions\n')
    const tpl = path.join(root, 'tpl')
    fs.mkdirSync(path.join(tpl, 'assessment/ok'), { recursive: true })
    fs.mkdirSync(path.join(tpl, 'decisions/sub'), { recursive: true })
    fs.writeFileSync(path.join(tpl, 'assessment/ok/f.txt'), 'new-a\n')
    fs.writeFileSync(path.join(tpl, 'decisions/sub/a.txt'), 'new-d\n')
    const realCpSync = fs.cpSync
    const spy = vi.spyOn(fs, 'cpSync').mockImplementation((src, dst, opts) => {
      if (String(dst).endsWith('decisions')) {
        fs.mkdirSync(path.join(String(dst), 'sub'), { recursive: true })
        fs.writeFileSync(path.join(String(dst), 'sub/partial.txt'), 'half-written\n')
        throw new Error('simulated mid-directory copy failure')
      }
      realCpSync(src, dst, opts)
    })
    try {
      assert.throws(() => rotateRunIterationDirs(runDir, 0, ['assessment', 'decisions'], tpl), /simulated mid-directory copy failure|rotate/i)
    } finally {
      spy.mockRestore()
    }
    assert.equal(fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8'), 'orig-assessment\n')
    assert.equal(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), 'orig-decisions\n')
    assert.equal(fs.existsSync(path.join(runDir, 'history/iter-0')), false)

    const colDir = freshRun()
    const colTpl = path.join(root, 'col-tpl')
    fs.mkdirSync(path.join(colTpl, 'basis'), { recursive: true })
    fs.writeFileSync(path.join(colTpl, 'basis/p.txt'), 'tpl')
    fs.mkdirSync(path.join(colDir, 'history/iter-0/basis'), { recursive: true })
    fs.writeFileSync(path.join(colDir, 'history/iter-0/basis/existing.txt'), 'old')
    assert.throws(() => rotateRunIterationDirs(colDir, 0, ['basis'], colTpl), /collision/)
    fs.rmSync(path.join(colDir, 'history/iter-0/basis'), { recursive: true, force: true })
    fs.mkdirSync(path.join(colDir, 'history/iter-0/notes'), { recursive: true })
    fs.writeFileSync(path.join(colDir, 'history/iter-0/notes/snap.txt'), 'old-snap')
    fs.mkdirSync(path.join(colDir, 'notes'), { recursive: true })
    fs.writeFileSync(path.join(colDir, 'notes/snap.txt'), 'cur-snap')
    assert.throws(() => rotateRunIterationDirs(colDir, 0, [], colTpl, { snapshotFiles: ['notes/snap.txt'] }), /collision/)
    fs.mkdirSync(path.join(colDir, 'notes/dirsnap'), { recursive: true })
    assert.throws(() => rotateRunIterationDirs(colDir, 0, [], colTpl, { snapshotFiles: ['notes/dirsnap'] }), /not a regular file/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
