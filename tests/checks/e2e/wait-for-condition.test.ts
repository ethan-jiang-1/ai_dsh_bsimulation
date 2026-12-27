import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { waitForCondition } from '../../../probes/e2e/cdp-harness.ts'

test('waitForCondition returns immediately on truthy value without polling delay', async () => {
  let calls = 0
  const value = await waitForCondition({
    label: 'immediate-ok',
    timeoutMs: 500,
    pollMs: 50,
    check: () => {
      calls += 1
      return 'ready'
    },
  })
  assert.equal(value, 'ready')
  assert.equal(calls, 1)
})

test('waitForCondition polls until falsy/nullish values turn truthy', async () => {
  const sequence: Array<string | null | undefined | false> = [false, null, undefined, 'mounted']
  let index = 0
  const value = await waitForCondition({
    label: 'eventual-ok',
    timeoutMs: 500,
    pollMs: 10,
    check: async () => {
      const next = sequence[index]
      index += 1
      return next
    },
  })
  assert.equal(value, 'mounted')
  assert.equal(index, 4)
})

test('waitForCondition throws actionable timeout error with label, timeoutMs, and diagnostics', async () => {
  await assert.rejects(
    () => waitForCondition({
      label: 'composer-input',
      timeoutMs: 35,
      pollMs: 10,
      check: () => false,
      diagnostics: async () => 'url=about:blank buttons=0',
    }),
    (err: unknown) => {
      assert.ok(err instanceof Error)
      assert.match(err.message, /composer-input/)
      assert.match(err.message, /35ms/)
      assert.match(err.message, /url=about:blank buttons=0/)
      return true
    },
  )
})

test('waitForCondition does not let a throwing diagnostics callback mask timeout', async () => {
  await assert.rejects(
    () => waitForCondition({
      label: 'dialog-closed',
      timeoutMs: 30,
      pollMs: 10,
      check: () => null,
      diagnostics: () => { throw new Error('cdp socket closed') },
    }),
    (err: unknown) => {
      assert.ok(err instanceof Error)
      assert.match(err.message, /dialog-closed/)
      assert.match(err.message, /30ms/)
      assert.match(err.message, /cdp socket closed/)
      return true
    },
  )
})

test('waitForCondition fails fast when check throws by default, and retries when retryOnThrow is true', async () => {
  let fastCalls = 0
  await assert.rejects(
    () => waitForCondition({
      label: 'fast-fail',
      timeoutMs: 200,
      pollMs: 10,
      check: () => {
        fastCalls += 1
        throw new Error('deterministic syntax error')
      },
    }),
    /deterministic syntax error/,
  )
  assert.equal(fastCalls, 1)

  let retryCalls = 0
  const recovered = await waitForCondition({
    label: 'transient-cdp',
    timeoutMs: 300,
    pollMs: 10,
    retryOnThrow: true,
    check: () => {
      retryCalls += 1
      if (retryCalls < 3) throw new Error(`transient-${retryCalls}`)
      return 'ok-after-retry'
    },
  })
  assert.equal(recovered, 'ok-after-retry')
  assert.equal(retryCalls, 3)

  await assert.rejects(
    () => waitForCondition({
      label: 'always-throw-retry',
      timeoutMs: 30,
      pollMs: 10,
      retryOnThrow: true,
      check: () => { throw new Error('still-down') },
    }),
    (err: unknown) => {
      assert.ok(err instanceof Error)
      assert.match(err.message, /always-throw-retry/)
      assert.match(err.message, /lastError=still-down/)
      return true
    },
  )
})

test('cockpit-shot browser evaluate template strings contain no TypeScript type annotations', () => {
  const source = fs.readFileSync(path.resolve('probes/e2e/cockpit-shot.ts'), 'utf8')
  const matches = [...source.matchAll(/evaluate(?:Text)?\(`([\s\S]*?)`\)/g)]
  assert.ok(matches.length >= 5, `expected multiple evaluate template calls in cockpit-shot.ts, found ${matches.length}`)
  for (const match of matches) {
    const jsBody = match[1] ?? ''
    assert.equal(/\(\s*[a-zA-Z_]\w*\s*:\s*(?:number|string|boolean)\s*\)/.test(jsBody), false, `TS param annotation in browser JS: ${jsBody.slice(0, 120)}`)
    assert.equal(/:\s*Promise<[^>]+>/.test(jsBody), false, `TS Promise return annotation in browser JS: ${jsBody.slice(0, 120)}`)
  }
})
