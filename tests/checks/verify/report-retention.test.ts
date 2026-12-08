import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pruneReports } from '../../../checks/gates/lib.ts'
import { tempDir } from '../../helpers/paths.mjs'

function report(dir: string, name: string, ok: boolean, ageMs: number): void {
  const file = path.join(dir, name)
  fs.writeFileSync(file, JSON.stringify({ ok }))
  const when = new Date(Date.now() - ageMs)
  fs.utimesSync(file, when, when)
}

test('pruneReports keeps all failures, the latest successes, and latest.json', () => {
  const dir = tempDir('bsim-reports-')
  report(dir, 'latest.json', true, 0)
  for (let i = 0; i < 5; i += 1) report(dir, `2026-01-0${i + 1}T00-00-00-000Z.json`, true, (5 - i) * 1000)
  report(dir, '2026-01-01T00-00-00-000Z-bad.json', false, 10_000)
  report(dir, '2026-01-02T00-00-00-000Z-bad.json', false, 9_000)

  const removed = pruneReports(dir, { keepSuccess: 2 })
  const left = fs.readdirSync(dir).sort()
  assert.equal(removed.length, 3)
  assert.ok(left.includes('latest.json'))
  assert.ok(left.includes('2026-01-01T00-00-00-000Z-bad.json'))
  assert.ok(left.includes('2026-01-02T00-00-00-000Z-bad.json'))
  assert.equal(left.filter(name => !name.includes('bad') && name !== 'latest.json').length, 2)
})
