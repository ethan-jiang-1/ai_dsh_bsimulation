import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { assertAgentPack, checkAgentPack } from '../../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { readState, mutateState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, freshRun } from '../../helpers/run.ts'
import { compareAgentPack, packIdentity } from '../../../packages/bizsim-pack/src/lib/pack-id.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

type StateJson = RunState & Record<string, unknown>

test('a v10 run records the pack and passes the pack gate', () => {
  const runDir = freshRun()
  const state = readState(runDir)
  assert.equal(state.run_schema_version, 14)
  assert.ok(state.agent_pack)
  assert.equal(state.agent_pack.name, 'dsh-bizsim-pack')
  assert.match(state.agent_pack.digest, /^[a-f0-9]{64}$/)
  const gate = checkAgentPack(runDir)
  assert.equal(gate.ok, true, gate.errors.join('; '))
  const cli = bsim(['check', runDir, '--gate', 'pack'])
  assert.equal(cli.status, 0, cli.stderr)
  assert.match(cli.stdout, /PASS pack/)
  const record = fs.readFileSync(path.join(runDir, 'RUN_RECORD.md'), 'utf8')
  assert.match(record, /\| agent_pack_digest \| [a-f0-9]{64} \|/)
})

test('a pack mismatch fails the gate and refuses a state write', () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    const pack = state.agent_pack
    assert.ok(pack);
    (pack as { version: string }).version = '9.9.9'
  })
  writeCurrent(runDir)
  const gate = checkAgentPack(runDir)
  assert.equal(gate.ok, false)
  assert.match(gate.errors.join('; '), /agent pack mismatch/)
  assert.throws(() => assertAgentPack(runDir), /agent pack mismatch/)
  const status = bsim(['status', runDir])
  assert.match(status.stderr, /agent pack mismatch/)
  const result = bsim(['advance', runDir, '--to', 'framed'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /agent pack mismatch/)
  assert.equal(readState(runDir).phase, 'intake')
})

test('an unversioned legacy run is unpinned, not passed as compatible, and v9 fails closed', () => {
  const runDir = freshRun()
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as StateJson
  delete state.agent_pack
  delete state.run_schema_version
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  writeCurrent(runDir)
  const gate = checkAgentPack(runDir)
  assert.equal(gate.ok, true)
  assert.equal(gate.legacy, true)
  assert.match(gate.note ?? '', /unpinned/)
  assert.doesNotThrow(() => assertAgentPack(runDir))
  const status = bsim(['status', runDir])
  assert.match(status.stderr, /unpinned/)

  state.run_schema_version = 9
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  assert.equal(checkAgentPack(runDir).ok, false)
  assert.match(checkAgentPack(runDir).errors.join('; '), /v11\.\.v14/)
})

test('a different agent_pack name or asset digest is a mismatch', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const state = readState(runDir)
  const recorded = state.agent_pack
  const current = packIdentity()
  assert.equal(compareAgentPack(recorded, current).status, 'match')
  assert.equal(compareAgentPack({ ...recorded, name: 'other-pack' }, current).status, 'mismatch')
  assert.equal(compareAgentPack({ ...recorded, assetsDigest: 'f'.repeat(64) }, current).status, 'mismatch')
  assert.equal(compareAgentPack({ ...recorded, version: '0.0.1' }, current).status, 'mismatch')
})
