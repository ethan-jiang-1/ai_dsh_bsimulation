import { test } from 'vitest'
import assert from 'node:assert/strict'
import { CLIENT_ENTRY, bootPayloadProblems } from '../../../checks/release/boot-page.ts'

const page = (body: string, status = 200): { status: number; body: string } => ({ status, body })

test('a boot payload that carries the client module has no problems', () => {
  assert.deepEqual(
    bootPayloadProblems(page(`{"entries":[{"id":"${CLIENT_ENTRY}","url":"plugins/??x"}]}`)),
    [],
  )
})

test('a boot payload without the client module is named, not silently green', () => {
  const problems = bootPayloadProblems(page('<html><body>other plugins</body></html>'))
  assert.equal(problems.length, 1)
  const p0 = problems[0]
  assert.ok(p0)
  assert.match(p0, /does not ship dsh-bizsim-pack\/client\.js/)
  assert.match(p0, /never mounts BizSim/)
})

test('a non-200 first screen fails before the body is read', () => {
  assert.deepEqual(bootPayloadProblems(page('', 401)), ['the Web surface answered 401, not 200'])
  assert.deepEqual(bootPayloadProblems({ body: '' }), ['the Web surface answered undefined, not 200'])
})
