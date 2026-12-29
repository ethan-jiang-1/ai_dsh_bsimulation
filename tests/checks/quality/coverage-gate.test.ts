import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  baselineFrom,
  coverageProblems,
  exemptionLockErrors,
  parseLcov,
  type CoverageBaseline,
  type CoverageFileEntry,
  type CoverageIgnoreConfig,
} from '../../../checks/quality/coverage-gate.ts'
import { baselineRelaxationProblems } from '../../../checks/quality/baseline-guard.ts'
import { ROOT } from '../../helpers/paths.ts'

interface LcovEntry {
  file: string
  lf: number
  lh: number
  brf: number
  brh: number
  fnf: number
  fnh: number
  uncoveredLines: readonly number[]
}

function lcov(entries: readonly LcovEntry[]): string {
  return entries.map(entry => [
    `SF:${entry.file}`,
    `LF:${entry.lf}`,
    `LH:${entry.lh}`,
    `BRF:${entry.brf}`,
    `BRH:${entry.brh}`,
    `FNF:${entry.fnf}`,
    `FNH:${entry.fnh}`,
    ...entry.uncoveredLines.map(line => `DA:${line},0`),
    'end_of_record',
  ].join('\n')).join('\n')
}

const FILE = 'packages/bizsim-pack/src/lib/a.mjs'
const record = { file: FILE, lf: 10, lh: 8, brf: 10, brh: 8, fnf: 5, fnh: 5, uncoveredLines: [4, 7] }

function baseline(files: Record<string, CoverageFileEntry> = {}, extra: Partial<CoverageBaseline> = {}): CoverageBaseline {
  return {
    format: 3,
    branchFloor: 0,
    clientBranchFloor: 0,
    lineAllowance: 2,
    clientLineAllowance: 5,
    files,
    client: { files: {} },
    exempt: {},
    ...extra,
  }
}

test('the parser keeps product records and counts uncovered lines', () => {
  const parsed = parseLcov(lcov([
    record,
    { file: 'checks/a.mjs', lf: 1, lh: 1, brf: 1, brh: 1, fnf: 1, fnh: 1, uncoveredLines: [1] },
  ]))
  assert.equal(parsed.length, 1)
  assert.deepEqual(parsed[0]?.uncoveredLines, [4, 7])
})

test('a file within its ledger passes', () => {
  assert.deepEqual(coverageProblems([record], baseline({ [FILE]: { maxUncovered: 3 } }), { productFiles: [FILE] }), [])
})

test('a file above its ledger fails, naming the lines', () => {
  const errors = coverageProblems([record], baseline({ [FILE]: { maxUncovered: 1 } }), { productFiles: [FILE] })
  assert.match(errors.join('\n'), /2 uncovered line\(s\) exceed the ledger's 1 \(4, 7\)/)
})

const LOCKS = { owner: 'human:bowhead', expires: '2027-03-31' }

test('an ignored dead line is filtered from the count and needs a reason, removal condition, owner and expiry', () => {
  const reviewed = (ignore: CoverageIgnoreConfig): CoverageBaseline => baseline({ [FILE]: { maxUncovered: 1, ignore } })
  const ok = reviewed({ lines: [7], reason: 'unreachable guard', remove: 'when the guard is removed', ...LOCKS })
  assert.deepEqual(coverageProblems([record], ok, { productFiles: [FILE], now: '2026-12-23' }), [])
  const noReason = reviewed({ lines: [7], remove: 'when the guard is removed', ...LOCKS })
  assert.match(coverageProblems([record], noReason, { productFiles: [FILE] }).join('\n'), /ignore needs a reason/)
  const noRemove = reviewed({ lines: [7], reason: 'unreachable guard', ...LOCKS })
  assert.match(coverageProblems([record], noRemove, { productFiles: [FILE] }).join('\n'), /ignore needs a removal condition/)
  const noOwner = reviewed({ lines: [7], reason: 'unreachable guard', remove: 'when the guard is removed', expires: '2027-03-31' })
  assert.match(coverageProblems([record], noOwner, { productFiles: [FILE] }).join('\n'), /needs an owner \(human:<name>\)/)
  const noExpiry = reviewed({ lines: [7], reason: 'unreachable guard', remove: 'when the guard is removed', owner: 'human:bowhead' })
  assert.match(coverageProblems([record], noExpiry, { productFiles: [FILE] }).join('\n'), /needs an expiry date/)
  const expired = reviewed({ lines: [7], reason: 'unreachable guard', remove: 'when the guard is removed', owner: 'human:bowhead', expires: '2020-01-01' })
  assert.match(coverageProblems([record], expired, { productFiles: [FILE], now: '2026-12-23' }).join('\n'), /expired on 2020-01-01/)
})

test('an expiry must be a real calendar date', () => {
  const bad = baseline({ [FILE]: { maxUncovered: 1, ignore: { lines: [7], reason: 'x', remove: 'y', owner: 'human:bowhead', expires: '2027-02-30' } } })
  assert.match(coverageProblems([record], bad, { productFiles: [FILE], now: '2026-12-23' }).join('\n'), /not a real calendar date/)
  const okDate = baseline({ [FILE]: { maxUncovered: 1, ignore: { lines: [7], reason: 'x', remove: 'y', owner: 'human:bowhead', expires: '2027-02-28' } } })
  assert.deepEqual(coverageProblems([record], okDate, { productFiles: [FILE], now: '2026-12-23' }), [])
})

test('ignore lines must be unique positive integers', () => {
  const bad = baseline({ [FILE]: { maxUncovered: 1, ignore: { lines: [7, 7, 0], reason: 'x', remove: 'y' } } })
  const errors = coverageProblems([record], bad, { productFiles: [FILE] }).join('\n')
  assert.match(errors, /positive integers/)
  assert.match(errors, /unique/)
})

test('an ignored line does not hide a different uncovered line', () => {
  const base = baseline({ [FILE]: { maxUncovered: 1, ignore: { lines: [7], reason: 'x', remove: 'y' } } })
  const worse = { ...record, uncoveredLines: [4, 5, 7] }
  assert.match(coverageProblems([worse], base, { productFiles: [FILE] }).join('\n'), /2 uncovered line\(s\) exceed the ledger's 1 \(4, 5\)/)
})

test('update preserves the reviewed ignore list', () => {
  const previous = {
    format: 3,
    files: { [FILE]: { maxUncovered: 1, ignore: { lines: [7], reason: 'x', remove: 'y' } } },
    lineAllowance: 2,
    clientLineAllowance: 5,
  }
  const next = baselineFrom([record], previous, { scope: 'files' })
  assert.deepEqual(next.files?.[FILE]?.ignore, previous.files[FILE]?.ignore)
})

test('a new file with uncovered lines is a reviewed gap, not a silent pass', () => {
  assert.match(coverageProblems([record], baseline({}), { productFiles: [FILE] }).join('\n'), /new file has 2 uncovered line\(s\)/)
  const clean = { ...record, uncoveredLines: [] }
  assert.deepEqual(coverageProblems([clean], baseline({}), { productFiles: [FILE] }), [])
})

test('a product file with no coverage record fails', () => {
  assert.match(coverageProblems([], baseline({ [FILE]: { maxUncovered: 3 } }), { productFiles: [FILE] }).join('\n'), /no coverage record/)
})

test('a stale baseline entry fails', () => {
  const base = baseline({ 'packages/bizsim-pack/src/lib/gone.mjs': { maxUncovered: 3 } })
  assert.match(coverageProblems([record], base, { productFiles: [FILE] }).join('\n'), /not a product file/)
})

test('total branch coverage below the floor fails', () => {
  const base = baseline({ [FILE]: { maxUncovered: 3 } }, { branchFloor: 90 })
  assert.match(coverageProblems([record], base, { productFiles: [FILE] }).join('\n'), /total branch coverage 80% is below floor 90%/)
})

test('an exemption needs a reason, a removal condition, an owner and an expiry, and cannot also be measured', () => {
  const ok = baseline({}, { exempt: { [FILE]: { reason: 'external runner', remove: 'TODO(owner): when the runner lands', ...LOCKS } } })
  assert.deepEqual(coverageProblems([], ok, { productFiles: [FILE], now: '2026-12-23' }), [])
  const noReason = baseline({}, { exempt: { [FILE]: { remove: 'TODO(x)', ...LOCKS } } })
  assert.match(coverageProblems([], noReason, { productFiles: [FILE] }).join('\n'), /needs a reason/)
  const noLocks = baseline({}, { exempt: { [FILE]: { reason: 'x', remove: 'y' } } })
  assert.match(coverageProblems([], noLocks, { productFiles: [FILE] }).join('\n'), /needs an owner|needs an expiry/)
  const both = baseline({ [FILE]: { maxUncovered: 3 } }, { exempt: { [FILE]: { reason: 'x', remove: 'y', ...LOCKS } } })
  assert.match(coverageProblems([record], both, { productFiles: [FILE] }).join('\n'), /cannot be exempt and measured/)
})

test('update adds the allowance for a new file and never raises an existing ledger', () => {
  const next = baselineFrom([record], { format: 3 }, { scope: 'files' })
  assert.equal(next.files?.[FILE]?.maxUncovered, 4, 'observed 2 + allowance 2')
  const kept = baselineFrom([record], { format: 3, files: { [FILE]: { maxUncovered: 1 } } }, { scope: 'files' })
  assert.equal(kept.files?.[FILE]?.maxUncovered, 1, 'an existing lower ledger is kept')
  assert.equal(next.format, 3)
})

test('the client scope has its own allowance and preserves the host scope', () => {
  const previous = {
    format: 3,
    files: { host: { maxUncovered: 1 } },
    client: { files: { c: { maxUncovered: 2 } } },
    branchFloor: 85.5,
    clientBranchFloor: 66,
    lineAllowance: 2,
    clientLineAllowance: 5,
  }
  const next = baselineFrom([record], previous, { scope: 'client' })
  assert.deepEqual(next.files, previous.files)
  assert.equal(next.client?.files?.[FILE]?.maxUncovered, 7, 'observed 2 + client allowance 5')
  assert.equal(next.branchFloor, 85.5)
  assert.equal(next.clientBranchFloor, 66)
})

test('a v2 baseline is refused with the update instruction', () => {
  const errors = coverageProblems([record], { format: 2, files: {}, branchFloor: 0 }, { productFiles: [FILE] })
  assert.match(errors.join('\n'), /not format 3/)
})

test('a combined lcov isolates host and client branch floors and baseline updates', () => {
  const hostRec = { file: 'packages/bizsim-pack/src/lib/a.mjs', lf: 10, lh: 10, brf: 10, brh: 9, fnf: 1, fnh: 1, uncoveredLines: [] }
  const clientRec = { file: 'packages/bizsim-pack/src/client/b.mjs', lf: 10, lh: 10, brf: 10, brh: 7, fnf: 1, fnh: 1, uncoveredLines: [] }
  const base = {
    format: 3,
    branchFloor: 85.5,
    clientBranchFloor: 66,
    lineAllowance: 2,
    clientLineAllowance: 5,
    files: { [hostRec.file]: { maxUncovered: 2 } },
    client: { files: { [clientRec.file]: { maxUncovered: 5 } } },
    exempt: {},
  }
  // Combined branch would be 16/20 = 80% (< 85.5), yet host alone is 90% and client alone is 70%.
  assert.deepEqual(coverageProblems([hostRec, clientRec], base, { productFiles: [hostRec.file], scope: 'files' }), [])
  assert.deepEqual(coverageProblems([hostRec, clientRec], base, { productFiles: [clientRec.file], scope: 'client' }), [])
  const nextHost = baselineFrom([hostRec, clientRec], base, { scope: 'files', productFiles: [hostRec.file] })
  assert.deepEqual(Object.keys(nextHost.files ?? {}), [hostRec.file])
  const nextClient = baselineFrom([hostRec, clientRec], base, { scope: 'client', productFiles: [clientRec.file] })
  assert.deepEqual(Object.keys(nextClient.client?.files ?? {}), [clientRec.file])
})

test('coverage --update refuses a partial lcov and leaves the ledger intact', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-update-partial-'))
  try {
    const ledgerText = fs.readFileSync(path.join(ROOT, 'checks/quality/coverage-baseline.json'), 'utf8')
    const ledger = JSON.parse(ledgerText) as CoverageBaseline
    const hostFiles = Object.keys(ledger.files ?? {})
    const first = hostFiles[0]
    assert.ok(hostFiles.length > 1, 'the real ledger names more than one host file')
    assert.ok(first, 'the real ledger names a host file')
    const partial = path.join(root, 'partial.lcov')
    fs.writeFileSync(
      partial,
      lcov([{ file: first, lf: 1, lh: 1, brf: 1, brh: 1, fnf: 1, fnh: 1, uncoveredLines: [] }]),
      'utf8',
    )
    const scratchLedger = path.join(root, 'coverage-baseline.json')
    fs.writeFileSync(scratchLedger, ledgerText, 'utf8')

    const update = spawnSync(
      process.execPath,
      [path.join(ROOT, 'checks/verify/coverage.ts'), '--update', '--lcov', partial, '--baseline', scratchLedger],
      { cwd: ROOT, encoding: 'utf8' },
    )
    assert.notEqual(update.status, 0, `a partial lcov must not update the ledger: ${update.stdout}${update.stderr}`)
    assert.match(update.stderr, /partial lcov report/)
    assert.equal(fs.readFileSync(scratchLedger, 'utf8'), ledgerText, 'the ledger must be left intact')

    const relaxed: CoverageBaseline = {
      ...ledger,
      files: Object.fromEntries(Object.entries(ledger.files ?? {}).filter(([file]) => file !== first)),
    }
    const errors = baselineRelaxationProblems({ base: { coverage: ledger }, current: { coverage: relaxed } })
    assert.ok(
      errors.some(error => error.includes(first) && error.includes('ledger entry removed')),
      `baseline-guard must report the removed per-file entry: ${errors.join('; ')}`,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('rejects non-finite branch floors and duplicate SF records', () => {
  const recBad = { file: FILE, lf: 2, lh: 0, brf: 10, brh: 0, fnf: 1, fnh: 0, uncoveredLines: [1, 2] }
  const recGood = { file: FILE, lf: 2, lh: 2, brf: 10, brh: 10, fnf: 1, fnh: 1, uncoveredLines: [] }
  const nanFloor = coverageProblems([recBad], {
    format: 3,
    files: { [FILE]: { maxUncovered: 2 } },
    branchFloor: Number.NaN,
  }, { productFiles: [FILE] })
  assert.ok(nanFloor.some(e => e.includes('branchFloor must be a finite number')), nanFloor.join('; '))
  const dup = coverageProblems([recBad, recGood], {
    format: 3,
    files: { [FILE]: { maxUncovered: 0 } },
    branchFloor: 80,
  }, { productFiles: [FILE] })
  assert.ok(dup.some(e => e.includes('duplicate coverage SF record')), dup.join('; '))
})

test('exemptionLockErrors validates owner/expiry types, rejects placeholders, and uses local calendar day', () => {
  const badOwner = exemptionLockErrors('x', { owner: 42, expires: '2027-03-31' }, { now: '2026-12-23' })
  assert.ok(badOwner.some(e => /owner/.test(e) && /human:<name>/.test(e)), badOwner.join('; '))
  const badExpires = exemptionLockErrors('x', { owner: 'human:bowhead', expires: ['2027-03-31'] }, { now: '2026-12-23' })
  assert.ok(badExpires.some(e => /expires/.test(e) && /YYYY-MM-DD/.test(e)), badExpires.join('; '))
  for (const owner of ['human: TBD', 'human: <name>', 'human: team:platform', 'human: agent']) {
    assert.ok(exemptionLockErrors('x', { owner, expires: '2027-03-31' }, { now: '2026-12-23' }).some(e => /must be human:<name>/.test(e)), owner)
  }
  assert.deepEqual(exemptionLockErrors('x', { owner: 'human:bowhead', expires: '2027-03-31' }, { now: '2026-12-23' }), [])

  const prevTz = process.env.TZ
  process.env.TZ = 'Asia/Shanghai'
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-12-24T20:19:00.000Z'))
    assert.ok(exemptionLockErrors('x', { owner: 'human:bowhead', expires: '2026-12-24' }).some(e => /expired on 2026-12-24/.test(e)))
  } finally {
    vi.useRealTimers()
    if (prevTz === undefined) delete process.env.TZ
    else process.env.TZ = prevTz
  }
})
