import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  createRetryBreakerTracker,
  installRetryCircuitBreakerObserver,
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
