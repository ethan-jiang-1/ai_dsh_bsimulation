import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fixtureFreshnessError, staleFixtureRuns } from '../../../probes/e2e/fixture-freshness.ts'

const current = {
  name: 'dsh-bizsim-pack',
  version: '9.9.9',
  digest: 'a'.repeat(64),
  behaviorDigest: 'b'.repeat(64),
  assetsDigest: 'c'.repeat(64),
}

function fixtureWorkspace(state: Record<string, unknown>, name = 'case-a'): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-fixture-freshness-'))
  fs.mkdirSync(path.join(root, 'runs', name), { recursive: true })
  fs.writeFileSync(path.join(root, 'runs', name, 'state.json'), JSON.stringify(state))
  return root
}

test('a fixture built by the current pack is fresh', () => {
  const ws = fixtureWorkspace({ agent_pack: current })
  assert.deepEqual(staleFixtureRuns(ws, current), [])
  assert.equal(fixtureFreshnessError(ws, current), null)
})

test('a fixture recorded under another pack is refused before the journeys run', () => {
  const ws = fixtureWorkspace({ agent_pack: { ...current, behaviorDigest: 'd'.repeat(64) } })
  const stale = staleFixtureRuns(ws, current)
  assert.equal(stale.length, 1)
  assert.equal(stale[0]?.dir, 'case-a')
  assert.match(fixtureFreshnessError(ws, current) ?? '', /recorded under another agent pack/)
  assert.match(fixtureFreshnessError(ws, current) ?? '', /--fixtures-from/)
})

test('a fixture that accepted the current pack is fresh, a legacy unpinned one is not blocked', () => {
  const accepted = fixtureWorkspace({
    agent_pack: { ...current, behaviorDigest: 'd'.repeat(64) },
    pack_accept: { digest: current.digest, behavior_digest: current.behaviorDigest, assets_digest: current.assetsDigest },
  })
  assert.deepEqual(staleFixtureRuns(accepted, current), [])
  const legacy = fixtureWorkspace({})
  assert.deepEqual(staleFixtureRuns(legacy, current), [])
})
