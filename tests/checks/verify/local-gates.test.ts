import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  runAllGates,
  runAllGatesConcurrently,
  SEQUENTIAL_GATES,
  type AsyncGateEntry,
  type GateEntry,
} from '../../../checks/gates/index.ts'
import { ROOT } from '../../helpers/paths.ts'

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

test('the concurrent runner reports the same shape as the sequential one', async () => {
  const gates: readonly AsyncGateEntry[] = [
    ['alpha', () => ({ ok: true, errors: [], warnings: ['note'] })],
    ['beta', async () => ({ ok: false, errors: ['second'] })],
  ]
  // The sequential runner is synchronous, so it takes the plain gate bodies.
  const sequentialGates: readonly GateEntry[] = [
    ['alpha', () => ({ ok: true, errors: [], warnings: ['note'] })],
    ['beta', () => ({ ok: false, errors: ['second'] })],
  ]
  const sequential = runAllGates(ROOT, sequentialGates)
  const concurrent = await runAllGatesConcurrently(ROOT, gates)

  assert.deepEqual(concurrent.results.map(gate => gate.name), sequential.results.map(gate => gate.name))
  assert.deepEqual(concurrent.errors, sequential.errors)
  assert.deepEqual(concurrent.warnings, sequential.warnings)
  assert.equal(concurrent.ok, sequential.ok)
  assert.deepEqual(concurrent.results.map(gate => gate.ok), sequential.results.map(gate => gate.ok))
})

test('the concurrent runner keeps declaration order even when gates finish out of order', async () => {
  const gates: readonly AsyncGateEntry[] = [
    ['slow', async () => { await new Promise(resolve => setTimeout(resolve, 30)); return { ok: true, errors: [] } }],
    ['fast', () => ({ ok: true, errors: [] })],
  ]
  const result = await runAllGatesConcurrently(ROOT, gates)
  assert.deepEqual(result.results.map(gate => gate.name), ['slow', 'fast'])
})

test('a crashing async gate is reported, not thrown past the aggregator', async () => {
  const gates: readonly AsyncGateEntry[] = [
    ['broken', async () => { throw new Error('boom') }],
    ['fine', () => ({ ok: true, errors: [] })],
  ]
  const result = await runAllGatesConcurrently(ROOT, gates)
  assert.equal(result.ok, false)
  const broken = result.results.find(gate => gate.name === 'broken')
  assert.ok(broken)
  assert.equal(broken.crashed, true)
  assert.match(broken.errors[0] ?? '', /gate crashed: boom/)
})

test('the concurrent runner honours skip and keeps the pack chain sequential', async () => {
  const order: string[] = []
  const gates: readonly AsyncGateEntry[] = [
    ['pack', () => { order.push('pack'); return { ok: true, errors: [] } }],
    ['pack-artifact', () => { order.push('pack-artifact'); return { ok: true, errors: [] } }],
    ['pack-install', () => { order.push('pack-install'); return { ok: true, errors: [] } }],
    ['other', () => { order.push('other'); return { ok: true, errors: [] } }],
  ]
  assert.deepEqual([...SEQUENTIAL_GATES], ['pack', 'pack-artifact', 'pack-install'])

  const result = await runAllGatesConcurrently(ROOT, gates, { skip: ['pack-install'] })
  assert.deepEqual(result.skipped, ['pack-install'])
  assert.deepEqual(result.results.map(gate => gate.name), ['pack', 'pack-artifact', 'other'])
  // The chain stays ordered; the independent gate may land anywhere.
  assert.deepEqual(order.filter(name => name.startsWith('pack')), ['pack', 'pack-artifact'])
})
