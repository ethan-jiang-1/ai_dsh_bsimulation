import { test } from 'vitest'
import assert from 'node:assert/strict'
import { runAllGates, type GateEntry } from '../../../checks/gates/index.ts'
import { ROOT } from '../../helpers/paths.mjs'

test('runAllGates can skip a named gate and reports it', () => {
  const gates: readonly GateEntry[] = [
    ['alpha', () => ({ ok: true, errors: [] })],
    ['pack-install', () => ({ ok: false, errors: ['should be skipped'] })],
  ]
  const fast = runAllGates(ROOT, gates, { skip: ['pack-install'] })
  assert.deepEqual(fast.results.map(gate => gate.name), ['alpha'])
  assert.deepEqual(fast.skipped, ['pack-install'])
  assert.equal(fast.ok, true)

  const full = runAllGates(ROOT, gates, {})
  assert.deepEqual(full.results.map(gate => gate.name), ['alpha', 'pack-install'])
  assert.equal(full.ok, false)
})
