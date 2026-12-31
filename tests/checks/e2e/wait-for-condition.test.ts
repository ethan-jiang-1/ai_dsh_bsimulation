import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { WaitTimeoutError, catchWaitTimeout, waitForCondition } from '../../../probes/e2e/cdp-harness.ts'
import { at } from '../../helpers/paths.ts'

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
  const source = fs.readFileSync(at('probes/e2e/cockpit-shot.ts'), 'utf8')
  const matches = [...source.matchAll(/evaluate(?:Text)?\(`([\s\S]*?)`\)/g)]
  assert.ok(matches.length >= 5, `expected multiple evaluate template calls in cockpit-shot.ts, found ${matches.length}`)
  for (const match of matches) {
    const jsBody = match[1] ?? ''
    assert.equal(/\(\s*[a-zA-Z_]\w*\s*:\s*(?:number|string|boolean)\s*\)/.test(jsBody), false, `TS param annotation in browser JS: ${jsBody.slice(0, 120)}`)
    assert.equal(/:\s*Promise<[^>]+>/.test(jsBody), false, `TS Promise return annotation in browser JS: ${jsBody.slice(0, 120)}`)
  }
})

test('waitForCondition throws WaitTimeoutError, resolves 0/empty string immediately, and clamps pollMs >= 10', async () => {
  assert.equal(await waitForCondition({ label: 'zero', timeoutMs: 200, check: () => 0 }), 0)
  assert.equal(await waitForCondition({ label: 'empty-str', timeoutMs: 200, check: () => '' }), '')

  const start = Date.now()
  let calls = 0
  await assert.rejects(
    () => waitForCondition({
      label: 'clamped-poll',
      timeoutMs: 25,
      pollMs: 1,
      check: () => {
        calls += 1
        return false
      },
    }),
    (err: unknown) => {
      assert.ok(err instanceof WaitTimeoutError)
      assert.equal(err.label, 'clamped-poll')
      assert.equal(err.timeoutMs, 25)
      return true
    },
  )
  assert.ok(Date.now() - start >= 20)
  assert.ok(calls <= 4, `expected pollMs clamp >= 10ms to limit calls, got ${calls}`)
})

test('catchWaitTimeout handles WaitTimeoutError and rethrows transport or JS errors', async () => {
  const timeoutHandled = await Promise.reject(new WaitTimeoutError('tab', 50, 'timed out'))
    .catch(catchWaitTimeout(err => `fallback:${err.label}:${err.timeoutMs}`))
  assert.equal(timeoutHandled, 'fallback:tab:50')

  await assert.rejects(
    () => Promise.reject(new TypeError('CDP socket closed')).catch(catchWaitTimeout(() => 'swallowed')),
    (err: unknown) => err instanceof TypeError && err.message === 'CDP socket closed',
  )
})

test('E2E probes guard timeouts with catchWaitTimeout/WaitTimeoutError and keep cockpit-shot clicks once-guarded', () => {
  for (const rel of ['probes/e2e/cockpit-shot.ts', 'probes/e2e/session.ts', 'probes/e2e/page-replay.ts']) {
    const src = fs.readFileSync(at(rel), 'utf8')
    assert.equal(
      /\}\)\.catch\(\s*(?:async\s*)?\(\s*\)\s*=>/.test(src),
      false,
      `${rel} has an untyped .catch(() => ...) on waitForCondition that can swallow non-timeout errors`,
    )
  }

  const shot = fs.readFileSync(at('probes/e2e/cockpit-shot.ts'), 'utf8')
  const decisionIdx = shot.indexOf("if (view === 'decision')")
  const processIdx = shot.indexOf("if (view === 'process' || view === 'settings')")
  assert.ok(decisionIdx > 0 && processIdx > decisionIdx)
  const decisionBlock = shot.slice(decisionIdx, processIdx)
  assert.match(decisionBlock, /\[role=menuitem\]/, 'decision overflow poll must query [role=menuitem]')
  assert.match(decisionBlock, /\[role=option\]/, 'decision overflow poll must query [role=option]')
  assert.ok(
    decisionBlock.indexOf('adders[adders.length - 1].click()') < decisionBlock.indexOf('waitForCondition('),
    'decision overflow/+ button must be clicked once before waitForCondition polling',
  )

  const briefIdx = shot.indexOf("if (view === 'brief')")
  const briefBlock = shot.slice(briefIdx, decisionIdx)
  for (const flagName of ['clickedTab', 'clickedGuide', 'clickedStart', 'clickedAdd']) {
    assert.match(briefBlock, new RegExp(`let ${flagName} = false`))
  }
  const processBlock = shot.slice(processIdx)
  for (const flagName of ['clickedToggle', 'clickedBizsim', 'clickedGuide', 'clickedStart', 'clickedAdd']) {
    assert.match(processBlock, new RegExp(`let ${flagName} = false`))
  }
})

test('page-replay waits for the new session to persist before binding', () => {
  const source = fs.readFileSync(at('probes/e2e/page-replay.ts'), 'utf8')
  // 76975e50c replaced the 2.5s settle sleep with an immediate composer-exists
  // check; the composer already exists on the old page, so the bind raced the
  // new session. The readiness signal must be a *new* session id on disk.
  assert.match(source, /new session persisted/, 'page-replay must wait for the new session to persist')
  assert.match(source, /sessionsBefore/, 'page-replay must compare against the pre-click session set')
})
