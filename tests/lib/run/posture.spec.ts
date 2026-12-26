import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  POSTURE_FIELDS,
  parsePosture,
  postureSummary,
  readEvidencePosture,
  readPosture,
} from '../../../packages/bizsim-pack/src/lib/posture.ts'

const TABLE = (rows: string[]): string => [
  '## Run posture',
  '',
  '| field | value | source | note |',
  '| --- | --- | --- | --- |',
  ...rows,
].join('\n')

const VALID = TABLE([
  '| family | underwriting | derived | the cost question dominates |',
  '| evidence | bp_only | declared |  |',
  '| output | brief | declared |  |',
  '| conventions | no board style | declared |  |',
])

function errorsOf(text: string): string[] {
  return parsePosture(text).errors
}

test('a missing table is absent, not an error', () => {
  assert.deepEqual(parsePosture('# Frame\n\nNo table here.\n'), { present: false, rows: [], errors: [] })
  assert.deepEqual(parsePosture('## Run posture\n\nProse only.\n'), { present: false, rows: [], errors: [] })
})

test('a valid table with an optional conventions row has no errors', () => {
  const parsed = parsePosture(VALID)
  assert.equal(parsed.present, true)
  assert.deepEqual(parsed.errors, [])
  assert.equal(parsed.rows.length, 4)
  const first = parsed.rows[0]
  assert.ok(first)
  assert.equal(first.field, 'family')
  assert.equal(first.source, 'derived')
})

test('a missing column is named', () => {
  const text = [
    '## Run posture',
    '',
    '| field | value |',
    '| --- | --- |',
    '| family | underwriting |',
  ].join('\n')
  const errors = errorsOf(text)
  assert.ok(errors.includes('## Run posture needs a source column'))
  assert.ok(errors.includes('## Run posture needs a note column'))
  assert.ok(errors.some(error => /source must be/.test(error)), 'a short row reads as an empty source')
})

test('an empty row is skipped and a fieldless row fails', () => {
  const skipped = parsePosture(TABLE([
    '|  |  |  |  |',
    '| family | underwriting | declared |  |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
  ]))
  assert.deepEqual(skipped.errors, [])
  const fieldless = errorsOf(TABLE([
    '|  | underwriting | declared |  |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
  ]))
  assert.ok(fieldless.includes('## Run posture has a row without a field'))
})

test('a duplicate, unknown, or short row is named', () => {
  const duplicate = errorsOf(TABLE([
    '| family | underwriting | declared |  |',
    '| family | diligence | declared |  |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
  ]))
  assert.ok(duplicate.includes('## Run posture has a duplicate family row'))

  const unknown = errorsOf(TABLE([
    '| family | underwriting | declared |  |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
    '| platform | cloud | declared |  |',
  ]))
  assert.ok(unknown.includes('## Run posture field "platform" is not a known field'))

  const short = parsePosture(TABLE([
    '| family | underwriting |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
  ]))
  assert.match(short.errors.join('; '), /G11/)
})

test('placeholder and out-of-enum values are named', () => {
  const placeholder = errorsOf(TABLE([
    '| family | TBD | derived | a real reason |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
  ]))
  assert.ok(placeholder.includes('## Run posture family has an empty or placeholder value'))

  const invalid = errorsOf(TABLE([
    '| family | platform | declared |  |',
    '| evidence | web | declared |  |',
    '| output | deck | declared |  |',
  ]))
  assert.ok(invalid.some(error => /family value "platform" is not one of/.test(error)))
  assert.ok(invalid.some(error => /evidence value "web" is not one of/.test(error)))
  assert.ok(invalid.some(error => /output value "deck" is not one of/.test(error)))
})

test('an invalid source and a derived row with no note are named', () => {
  const source = errorsOf(TABLE([
    '| family | underwriting | guessed |  |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
  ]))
  assert.ok(source.includes('## Run posture family source must be declared|derived|default'))

  const derived = errorsOf(TABLE([
    '| family | underwriting | derived |  |',
    '| evidence | bp_only | declared |  |',
    '| output | brief | declared |  |',
  ]))
  assert.ok(derived.includes('## Run posture family is derived and needs a real note'))
})

test('each required row is demanded when missing', () => {
  const errors = errorsOf(TABLE(['| family | underwriting | declared |  |']))
  for (const field of POSTURE_FIELDS) {
    if (field === 'family') continue
    assert.ok(errors.includes(`## Run posture is missing the ${field} row`), `missing ${field}`)
  }
})

test('readPosture and postureSummary degrade to none', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-posture-'))
  try {
    const runDir = path.join(root, 'case')
    fs.mkdirSync(runDir)
    assert.deepEqual(readPosture(runDir), { present: false, rows: [], errors: [] })
    assert.equal(postureSummary(runDir), 'none')

    fs.mkdirSync(path.join(runDir, 'frame'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), VALID, 'utf8')
    assert.equal(postureSummary(runDir), 'family=underwriting, evidence=bp_only, output=brief')

    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      TABLE(['| family | platform | declared |  |', '| evidence | bp_only | declared |  |', '| output | brief | declared |  |']),
      'utf8',
    )
    assert.equal(postureSummary(runDir), 'none', 'an invalid table never renders a summary')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('readEvidencePosture distinguishes bp_only, public_research, placeholder/absent, and unreadable/symlink GOAL.md', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-ev-posture-'))
  try {
    const runDir = path.join(root, 'case')
    fs.mkdirSync(runDir)
    assert.deepEqual(readEvidencePosture(runDir), { status: 'ok', evidence: null })

    fs.mkdirSync(path.join(runDir, 'frame'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), VALID, 'utf8')
    assert.deepEqual(readEvidencePosture(runDir), { status: 'ok', evidence: 'bp_only' })

    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      TABLE([
        '| family | underwriting | declared |  |',
        '| evidence | public_research | declared |  |',
        '| output | brief | declared |  |',
      ]),
      'utf8',
    )
    assert.deepEqual(readEvidencePosture(runDir), { status: 'ok', evidence: 'public_research' })

    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      TABLE([
        '| family | <underwriting> | derived | <why> |',
        '| evidence | <bp_only / public_research> | declared |  |',
        '| output | <brief> | declared |  |',
      ]),
      'utf8',
    )
    assert.deepEqual(readEvidencePosture(runDir), { status: 'ok', evidence: null })

    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      TABLE(['| family | underwriting | declared |  |', '| evidence | web | declared |  |', '| output | brief | declared |  |']),
      'utf8',
    )
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')

    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      TABLE(['| family | underwriting | declared |  |', '| output | brief | declared |  |']),
      'utf8',
    )
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')

    const outside = path.join(root, 'outside-goal.md')
    fs.writeFileSync(outside, VALID, 'utf8')
    fs.rmSync(path.join(runDir, 'frame/GOAL.md'))
    fs.symlinkSync(outside, path.join(runDir, 'frame/GOAL.md'))
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')

    // Missing `value` column, blank cell, bare TBD, and intra-case symlink must all fail closed.
    fs.rmSync(path.join(runDir, 'frame/GOAL.md'))
    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      [
        '## Run posture',
        '',
        '| field | val | source | note |',
        '| --- | --- | --- | --- |',
        '| family | underwriting | declared |  |',
        '| evidence | bp_only | declared |  |',
        '| output | brief | declared |  |',
      ].join('\n'),
      'utf8',
    )
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')

    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      TABLE(['| family | underwriting | declared |  |', '| evidence |  | declared |  |', '| output | brief | declared |  |']),
      'utf8',
    )
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')

    fs.writeFileSync(
      path.join(runDir, 'frame/GOAL.md'),
      TABLE(['| family | underwriting | declared |  |', '| evidence | TBD | declared |  |', '| output | brief | declared |  |']),
      'utf8',
    )
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')

    const decoy = path.join(runDir, 'other.md')
    fs.writeFileSync(
      decoy,
      TABLE([
        '| family | underwriting | declared |  |',
        '| evidence | public_research | declared |  |',
        '| output | brief | declared |  |',
      ]),
      'utf8',
    )
    fs.rmSync(path.join(runDir, 'frame/GOAL.md'))
    fs.symlinkSync('../other.md', path.join(runDir, 'frame/GOAL.md'))
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')

    fs.rmSync(path.join(runDir, 'frame/GOAL.md'))
    fs.mkdirSync(path.join(runDir, 'frame/GOAL.md'))
    assert.equal(readEvidencePosture(runDir).status, 'unreadable')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
