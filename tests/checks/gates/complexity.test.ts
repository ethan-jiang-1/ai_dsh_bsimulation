import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { analyzeComplexity, checkComplexity, complexityProblems, type ComplexityAllowEntry } from '../../../checks/gates/complexity.ts'
import { tempDir, write } from '../../helpers/paths.ts'

/** A dated, owned allowlist entry: the only shape the gate accepts. */
function debt(limit: number, extra: Record<string, string> = {}): ComplexityAllowEntry {
  write(root, 'tests/a.spec.ts', '// asset\n')
  return {
    limit,
    reason: 'the decision table cannot be split without a product change',
    owner: 'human:bowhead',
    approver: 'human:bowhead',
    expires: '2027-03-31',
    ...extra,
  }
}

let root = ''
function tmp() {
  root = tempDir('bsim-cx-')
  return root
}

const BUSY = [
  'export function busy(n) {',
  '  if (n > 0) { n += 1; }',
  '  if (n > 1) { n += 1; }',
  '  if (n > 2) { n += 1; }',
  '  if (n > 3) { n += 1; }',
  '  return n;',
  '}',
  '',
].join('\n')

test('a function over the budget fails the gate', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY)
  const result = checkComplexity(root, { files: ['busy.mjs'], budget: { max: 3, allow: {} } })
  assert.equal(result.ok, false)
  assert.deepEqual(result.errors, ['busy.mjs::busy: complexity 5 exceeds max 3'])
})

test('a matching allowlist entry keeps the gate green', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY)
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 3, allow: { 'busy.mjs::busy': debt(5) } },
  })
  assert.deepEqual(result, { ok: true, errors: [] })
})

test('an allowlist entry that grows past its budget fails', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY)
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 3, allow: { 'busy.mjs::busy': debt(4) } },
  })
  assert.match(result.errors.join('\n'), /exceeds allowlist 4/)
})

test('a stale allowlist entry fails', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY)
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 3, allow: { 'busy.mjs::gone': debt(10) } },
  })
  assert.match(result.errors.join('\n'), /does not match a function/)
})

test('an entry inside the max is reported as removable', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY)
  const result = checkComplexity(root, {
    files: ['busy.mjs'],
    budget: { max: 10, allow: { 'busy.mjs::busy': debt(5) } },
  })
  assert.match(result.errors.join('\n'), /remove the allowlist entry/)
})

test('a nested anonymous function gets a stable enclosing key', () => {
  const root = tmp()
  fs.writeFileSync(
    path.join(root, 'outer.mjs'),
    'export function outer(xs) {\n  return xs.map((n) => {\n    if (n > 0) return 1;\n    if (n > 1) return 2;\n    return 0;\n  });\n}\n',
  )
  const rows = analyzeComplexity(root, { files: ['outer.mjs'] })
  const nested = rows.find(row => !row.key.endsWith('::outer'))
  assert.ok(nested)
  assert.equal(nested.key, 'outer.mjs::outer/anonymous#1')
  assert.equal(nested.complexity, 3)
})

test('a bare-number allowlist entry is refused: an undated, unowned debt', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY)
  const rows = analyzeComplexity(root, { files: ['busy.mjs'] })
  // `complexityProblems` takes an unknown budget on purpose: this is the shape a
  // pre-object ledger still has on disk.
  const errors = complexityProblems(rows, { max: 3, allow: { 'busy.mjs::busy': 5 } })
  assert.match(errors.join('\n'), /must be \{ limit, reason, owner, approver, expires \}/)
})

test('an allowlist entry needs an owner and an expiry, and an expired one is red', () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, 'busy.mjs'), BUSY)
  const rows = analyzeComplexity(root, { files: ['busy.mjs'] })
  const noOwner = complexityProblems(rows, { max: 3, allow: { 'busy.mjs::busy': { limit: 5, reason: 'r', expires: '2027-03-31' } } })
  assert.match(noOwner.join('\n'), /needs an owner \(human:<name>\)/)

  const expired = complexityProblems(
    rows,
    { max: 3, allow: { 'busy.mjs::busy': { limit: 5, reason: 'r', owner: 'human:bowhead', expires: '2020-01-01' } } },
    { now: '2026-12-23' },
  )
  assert.match(expired.join('\n'), /expired on 2020-01-01/)

  const noApprover = complexityProblems(
    rows,
    { max: 3, allow: { 'busy.mjs::busy': { ...debt(5), approver: '' } } },
  )
  assert.match(noApprover.join('\n'), /needs an approver \(human:<name>\)/)
})

test('complexityProblems requires a reason on allowlist entries', () => {
  const rows = [{ key: 'a.ts::f', file: 'a.ts', name: 'f', line: 1, complexity: 5 }]
  const missingReason = complexityProblems(rows, {
    max: 3,
    allow: { 'a.ts::f': { limit: 5, owner: 'human:bowhead', approver: 'human:bowhead', expires: '2027-03-31' } },
  }, { now: '2026-12-23' })
  assert.ok(missingReason.some(e => /needs a reason/.test(e)), missingReason.join('; '))
  assert.deepEqual(complexityProblems(rows, {
    max: 3,
    allow: { 'a.ts::f': { limit: 5, reason: 'kept debt', owner: 'human:bowhead', approver: 'human:bowhead', expires: '2027-03-31' } },
  }, { now: '2026-12-23' }), [])
})
