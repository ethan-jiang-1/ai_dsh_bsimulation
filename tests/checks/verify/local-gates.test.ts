import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  ASYNC_GATE_LIST,
  defaultAsyncGateConcurrency,
  GATE_LIST,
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

test('ASYNC_GATE_LIST mirrors GATE_LIST names in declaration order', () => {
  assert.deepEqual(
    ASYNC_GATE_LIST.map(([name]) => name),
    GATE_LIST.map(([name]) => name),
  )
})

test('concurrent runner launches async-first gates ahead of sync gates and records true sync durationMs', async () => {
  const started: string[] = []
  const gates: readonly AsyncGateEntry[] = [
    ['hygiene', () => {
      started.push('hygiene')
      return { ok: true, errors: [] }
    }],
    ['lint', async () => {
      started.push('lint')
      await new Promise(resolve => setTimeout(resolve, 100))
      return { ok: true, errors: [] }
    }],
  ]
  const result = await runAllGatesConcurrently(ROOT, gates)
  assert.deepEqual(started, ['lint', 'hygiene'])
  assert.deepEqual(result.results.map(gate => gate.name), ['hygiene', 'lint'])
  const syncGate = result.results.find(gate => gate.name === 'hygiene')
  const asyncGate = result.results.find(gate => gate.name === 'lint')
  assert.ok(syncGate && asyncGate)
  assert.ok(syncGate.durationMs < 50, `sync gate durationMs (${syncGate.durationMs}) should not include async sibling`)
  assert.ok(asyncGate.durationMs >= 80, `async gate durationMs (${asyncGate.durationMs}) should reflect its await`)
})

test('heavy subprocess gates remain async in ASYNC_GATE_LIST so verify overlaps them', () => {
  const syncByName = new Map(GATE_LIST)
  const asyncByName = new Map(ASYNC_GATE_LIST)
  for (const heavy of ['static-shapes', 'node-next-types', 'lint', 'openspec']) {
    const syncFn = syncByName.get(heavy)
    const asyncFn = asyncByName.get(heavy)
    assert.ok(syncFn && asyncFn, `missing gate ${heavy}`)
    assert.notEqual(asyncFn, syncFn, `${heavy} must keep a true async wrapper in ASYNC_GATE_LIST so verify overlaps it`)
  }
})

test('GATE_LIST stays capped at <= 32 while keeping node-next-types and export-jsdoc active', () => {
  assert.ok(
    GATE_LIST.length <= 32,
    `GATE_LIST exceeded ceiling 32 (got ${GATE_LIST.length}); retire or merge instead of bloating meta-gates`,
  )
  const syncNames = new Set(GATE_LIST.map(([name]) => name))
  const asyncNames = new Set(ASYNC_GATE_LIST.map(([name]) => name))
  for (const retained of ['node-next-types', 'export-jsdoc']) {
    assert.ok(syncNames.has(retained), `GATE_LIST must retain ${retained}`)
    assert.ok(asyncNames.has(retained), `ASYNC_GATE_LIST must retain ${retained}`)
  }
})

test('runAllGatesConcurrently caps in-flight async-first gates while preserving declaration order', async () => {
  const defaultLimit = defaultAsyncGateConcurrency()
  assert.ok(defaultLimit >= 2 && defaultLimit <= 4, `expected defaultAsyncGateConcurrency in [2,4], got ${defaultLimit}`)

  let inFlight = 0
  let peak = 0
  const makeSlow = (name: string): AsyncGateEntry => [name, async () => {
    inFlight += 1
    if (inFlight > peak) peak = inFlight
    await new Promise(resolve => setTimeout(resolve, 25))
    inFlight -= 1
    return { ok: true, errors: [] }
  }]
  const gates: readonly AsyncGateEntry[] = [
    makeSlow('static-shapes'),
    makeSlow('node-next-types'),
    makeSlow('dup'),
    makeSlow('lint'),
    makeSlow('openspec'),
  ]
  const res = await runAllGatesConcurrently(ROOT, gates, { maxConcurrency: 2 })
  assert.equal(res.ok, true)
  assert.ok(peak <= 2, `expected peak concurrency <= 2, got ${peak}`)
  assert.deepEqual(res.results.map(g => g.name), ['static-shapes', 'node-next-types', 'dup', 'lint', 'openspec'])
})
