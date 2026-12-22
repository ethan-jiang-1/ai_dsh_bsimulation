import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeTransaction } from '../../../packages/bizsim-pack/src/lib/write.ts'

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
