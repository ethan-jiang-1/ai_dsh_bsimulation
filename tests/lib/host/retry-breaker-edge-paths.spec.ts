import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  createRetryBreakerTracker,
  installRetryCircuitBreakerObserver,
  readRetryBreakerSnapshot,
} from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'

type Handler = (first?: unknown, second?: unknown) => unknown

function observerHandlers(): Map<string, Handler> {
  const handlers = new Map<string, Handler>()
  const ctx = {
    on(event: string, handler: Handler): () => void {
      handlers.set(event, handler)
      return () => {}
    },
  }
  installRetryCircuitBreakerObserver(ctx as never, createRetryBreakerTracker())
  return handlers
}

test('a throwing session header id is swallowed for an Error and rethrown for a non-Error', () => {
  const handlers = observerHandlers()
  const turn = { type: 'turn/start' }
  const errorSession = { header: { get id(): string { throw new Error('bad id') } } }
  assert.doesNotThrow(() => { handlers.get('session/event')?.(errorSession, turn) })
  const thrown = 'not-an-error'
  const nonErrorSession = { header: { get id(): string { throw thrown } } }
  assert.throws(
    () => { handlers.get('session/event')?.(nonErrorSession, turn) },
    (error: unknown) => error === thrown,
  )
})

test('a throwing agent session getter is swallowed for an Error and rethrown for a non-Error', () => {
  const handlers = observerHandlers()
  const result = { type: 'tool/result', isError: true }
  const errorAgent = { get session(): never { throw new Error('bad session') } }
  assert.doesNotThrow(() => {
    handlers.get('tools/result')?.({ name: 'bash', agent: errorAgent }, result)
  })
  const thrown = 'not-an-error'
  const nonErrorAgent = { get session(): never { throw thrown } }
  assert.throws(
    () => { handlers.get('tools/result')?.({ name: 'bash', agent: nonErrorAgent }, result) },
    (error: unknown) => error === thrown,
  )
})

test('readRetryBreakerSnapshot matches active trips across symlinked runDir aliases', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-rb-canon-'))
  try {
    const realCase = path.join(tmp, 'real-case')
    const linkCase = path.join(tmp, 'link-case')
    fs.mkdirSync(realCase, { recursive: true })
    fs.writeFileSync(path.join(realCase, 'state.json'), '{"phase":"intake","revision":1}\n')
    fs.symlinkSync(realCase, linkCase)
    const tracker = createRetryBreakerTracker()
    const realCanon = fs.realpathSync(realCase)
    tracker.streaks.set('s-canon', {
      signature: 'bash:fail',
      count: 3,
      threshold: 3,
      stateRunDir: realCanon,
      stateFingerprint: null,
    })
    assert.equal(readRetryBreakerSnapshot(tracker, 's-canon', realCase)?.active, true)
    assert.equal(readRetryBreakerSnapshot(tracker, 's-canon', realCase)?.kind, 'tool')
    assert.equal(readRetryBreakerSnapshot(tracker, 's-canon', linkCase)?.active, true)

    // Seed gateTracker with realCanon stateRunDir matching the exact pattern used for s-canon above.
    const gateTracker = createRetryBreakerTracker()
    gateTracker.gateStreaks.set('s-gate', new Map([['basis', {
      gate: 'basis',
      errorHash: 'h3',
      sameErrorCount: 1,
      totalCount: 3,
      stateRunDir: realCanon,
      stateFingerprint: null,
    }]]))
    const warnSnap = readRetryBreakerSnapshot(gateTracker, 's-gate', realCase)
    assert.equal(warnSnap?.active, false)
    assert.equal(warnSnap?.kind, 'gate')
    assert.equal(warnSnap?.gate, 'basis')
    assert.equal(warnSnap?.warning, true)
    assert.equal(warnSnap?.count, 3)
    assert.equal(warnSnap?.threshold, 5)

    gateTracker.gateStreaks.get('s-gate')!.set('sources', {
      gate: 'sources',
      errorHash: 'same',
      sameErrorCount: 3,
      totalCount: 3,
      stateRunDir: realCanon,
      stateFingerprint: null,
    })
    const trippedSnap = readRetryBreakerSnapshot(gateTracker, 's-gate', linkCase)
    assert.equal(trippedSnap?.active, true)
    assert.equal(trippedSnap?.kind, 'gate')
    assert.equal(trippedSnap?.gate, 'sources')
    assert.equal(trippedSnap?.count, 3)
    assert.equal(trippedSnap?.threshold, 3)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
