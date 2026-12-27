import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  SUBAGENT_RECEIPT_KEYS,
  parseSubagentReceipt,
  validateSubagentReceipt,
} from '../../../packages/bizsim-pack/src/lib/subagent-receipt.ts'

function validCompleted() {
  return {
    artifact_path: 'work/finance.md',
    status: 'completed',
    basis_refs: ['B-001', 'B-002'],
    gaps: [],
    dropped: [],
    stop_reason: 'done',
  }
}

test('validateSubagentReceipt accepts well-formed completed and non-completed receipts', () => {
  const ok = validateSubagentReceipt(validCompleted())
  assert.equal(ok.ok, true)
  if (ok.ok) {
    assert.deepEqual(Object.keys(ok.value).sort(), [...SUBAGENT_RECEIPT_KEYS].sort())
    assert.equal(ok.value.artifact_path, 'work/finance.md')
    assert.deepEqual(ok.value.basis_refs, ['B-001', 'B-002'])
  }

  const partial = parseSubagentReceipt(JSON.stringify({
    artifact_path: 'work/red-team.md',
    status: 'blocked',
    basis_refs: ['B-003'],
    gaps: ['Missing churn cohort retention by channel'],
    dropped: ['Q4 expansion forecast omitted due to missing source'],
    stop_reason: 'missing_basis',
  }))
  assert.equal(partial.ok, true)
  if (partial.ok) {
    assert.equal(partial.value.status, 'blocked')
    assert.equal(partial.value.stop_reason, 'missing_basis')
  }
})

test('validateSubagentReceipt fails closed on missing keys, extra keys, bad JSON, and non-objects', () => {
  assert.equal(parseSubagentReceipt('{bad json').ok, false)
  assert.equal(validateSubagentReceipt(null).ok, false)
  assert.equal(validateSubagentReceipt([]).ok, false)
  assert.equal(validateSubagentReceipt('text').ok, false)

  const missing = { ...validCompleted() } as Record<string, unknown>
  delete missing.stop_reason
  const missingRes = validateSubagentReceipt(missing)
  assert.equal(missingRes.ok, false)
  if (!missingRes.ok) assert.match(missingRes.errors.join('; '), /missing required field: stop_reason/)

  const extraRes = validateSubagentReceipt({ ...validCompleted(), bogus: true })
  assert.equal(extraRes.ok, false)
  if (!extraRes.ok) assert.match(extraRes.errors.join('; '), /unexpected field: bogus/)
})

test('validateSubagentReceipt rejects traversal, bad enums, mismatched status/stop_reason, bad basis_refs, and oversized fields', () => {
  for (const badPath of ['', '/etc/passwd', '../state.json', 'work\\finance.md', 'work/a\nb.md', 'work/finance.md\n', ` ${'a'.repeat(240)}`, 'a'.repeat(241)]) {
    const res = validateSubagentReceipt({ ...validCompleted(), artifact_path: badPath })
    assert.equal(res.ok, false, `expected path "${badPath}" to fail`)
  }

  assert.equal(validateSubagentReceipt({ ...validCompleted(), status: 'maybe' }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), stop_reason: 'bored' }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), stop_reason: 'error' }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), status: 'failed', stop_reason: 'done' }).ok, false)

  assert.equal(validateSubagentReceipt({ ...validCompleted(), basis_refs: ['B-001', 'B-001'] }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), basis_refs: ['BAD-1'] }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), gaps: [''] }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), gaps: ['x'.repeat(401)] }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), dropped: Array.from({ length: 51 }, (_, i) => `item ${i}`) }).ok, false)
  assert.equal(validateSubagentReceipt({ ...validCompleted(), basis_refs: Array.from({ length: 101 }, (_, i) => `B-${i + 1}`) }).ok, false)
})
