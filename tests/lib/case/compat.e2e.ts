import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'

import path from 'node:path'
import { checkAgentPack } from '../../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { readState, mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, freshRun } from '../../helpers/run.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

type StateJson = RunState & Record<string, unknown>

const SESSION = 'session-compat-0001'

function driftedRun() {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    const pack = state.agent_pack
    assert.ok(pack);
    (pack as { behaviorDigest: string | null }).behaviorDigest = 'b'.repeat(64)
  })
  return runDir
}

test('a same-schema drift is refused until accept-pack records the current identity', () => {
  const runDir = driftedRun()
  const gate = checkAgentPack(runDir)
  assert.equal(gate.ok, false)
  assert.match(gate.errors.join('; '), /accept-pack/)
  const check = bsim(['check', runDir, '--gate', 'pack'])
  assert.equal(check.status, 1)
  const accepted = bsim(['accept-pack', runDir])
  assert.equal(accepted.status, 0, accepted.stderr)
  const state = readState(runDir)
  assert.match(state.pack_accept!.digest, /^[a-f0-9]{64}$/)
  assert.equal(state.pack_accept!.behavior_digest, readState(runDir).pack_accept!.behavior_digest)
  const after = checkAgentPack(runDir)
  assert.equal(after.ok, true)
  assert.match(after.note ?? '', /accepted/)
  assert.match(fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'), /accept-pack/)
})

test('a schema outside the supported range fails closed', () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    state.run_schema_version = 6
  })
  const gate = checkAgentPack(runDir)
  assert.equal(gate.ok, false)
  assert.match(gate.errors.join('; '), /v11\.\.v14/)
  const advance = bsim(['advance', runDir, '--to', 'framed'])
  assert.equal(advance.status, 2)
  assert.match(advance.stderr, /v11\.\.v14/)
  const accept = bsim(['accept-pack', runDir])
  assert.equal(accept.status, 2)
  assert.match(accept.stderr, /outside this pack's supported range/)
})

test('accept-pack is a no-op error when the pack already matches or is accepted', () => {
  const runDir = freshRun()
  const match = bsim(['accept-pack', runDir])
  assert.equal(match.status, 2)
  assert.match(match.stderr, /already matches/)
  mutateState(runDir, (state) => {
    const pack = state.agent_pack
    assert.ok(pack);
    (pack as { behaviorDigest: string | null }).behaviorDigest = 'c'.repeat(64)
  })
  assert.equal(bsim(['accept-pack', runDir]).status, 0)
  const second = bsim(['accept-pack', runDir])
  assert.equal(second.status, 2)
  assert.match(second.stderr, /already accepted/)
})

test('migrate-case copies forward and never rewrites the source', () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    state.session_id = SESSION
  })
  const before = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const target = path.join(path.dirname(runDir), 'case-migrated')
  const result = bsim(['migrate-case', runDir, target])
  assert.equal(result.status, 0, result.stderr)
  const state = readState(target)
  assert.equal(state.run_id, 'case-migrated')
  assert.equal(state.session_id, null)
  assert.equal(state.migrated_from!.run_id, path.basename(runDir))
  assert.equal(state.migrated_from!.session_id, SESSION)
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), before)
  assert.match(fs.readFileSync(path.join(target, 'RUN_RECORD.md'), 'utf8'), /agent_pack_behavior_digest/)
  assert.match(fs.readFileSync(path.join(target, 'logs/checks.md'), 'utf8'), /migrate/)
  const record = bsim(['check', target, '--gate', 'record'])
  assert.equal(record.status, 0, record.stdout + record.stderr)
})

test('migrate-case accepts an existing empty target and preserves the source', () => {
  const runDir = freshRun()
  const target = path.join(path.dirname(runDir), 'case-empty')
  fs.mkdirSync(target)
  const before = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
  const result = bsim(['migrate-case', runDir, target])
  assert.equal(result.status, 0, result.stderr)
  assert.equal(readState(target).run_id, 'case-empty')
  assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), before)
})

test('migrate-case refuses a target inside the source and a source inside the target', () => {
  const runDir = freshRun()
  const nested = path.join(runDir, 'nested')
  const inside = bsim(['migrate-case', runDir, nested])
  assert.equal(inside.status, 2)
  assert.match(inside.stderr, /inside the source/)
  const parent = path.dirname(runDir)
  const contains = bsim(['migrate-case', runDir, parent])
  assert.equal(contains.status, 2)
  assert.match(contains.stderr, /inside the target/)
})

test('migrate-case refuses a non-empty target and an unsupported source', () => {
  const runDir = freshRun()
  const target = path.join(path.dirname(runDir), 'case-nonempty')
  fs.mkdirSync(target, { recursive: true })
  fs.writeFileSync(path.join(target, 'keep.txt'), 'x')
  const blocked = bsim(['migrate-case', runDir, target])
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /not empty/)
  assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'x')

  mutateState(runDir, (state) => {
    state.run_schema_version = 6
  })
  const unsupported = bsim(['migrate-case', runDir, path.join(path.dirname(runDir), 'case-unsupported')])
  assert.equal(unsupported.status, 2)
  assert.match(unsupported.stderr, /supported range/)
})

test('migrate-case refuses a missing source, a nested target, and an occupied target', () => {
  const runDir = freshRun()
  const base = path.dirname(runDir)
  assert.match(bsim(['migrate-case', path.join(base, 'missing'), path.join(base, 'new')]).stderr, /not a directory/)
  assert.match(bsim(['migrate-case', runDir, path.join(runDir, 'child')]).stderr, /inside the source/)
  const occupied = path.join(base, 'occupied')
  fs.mkdirSync(occupied, { recursive: true })
  fs.writeFileSync(path.join(occupied, 'x'), 'x')
  assert.match(bsim(['migrate-case', runDir, occupied]).stderr, /not empty/)
})

test('accept-pack fingerprints a legacy run with null previous fields', () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    delete state.run_schema_version
    delete state.created_with
    state.pack_accept = null
    delete state.agent_pack
  })
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  const result = bsim(['accept-pack', runDir])
  assert.equal(result.status, 0, result.stderr)
  const state = readState(runDir)
  assert.equal(state.pack_accept!.previous_digest, null)
  assert.equal(state.pack_accept!.previous_version, null)
})

test('accept-pack accepts an unversioned legacy state and records a null schema', () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    delete state.run_schema_version
    delete state.created_with
    delete state.agent_pack
    state.pack_accept = null
  })
  const result = bsim(['accept-pack', runDir])
  assert.equal(result.status, 0, result.stderr)
  const state = readState(runDir)
  assert.equal(state.pack_accept!.schema, null)
  assert.equal(state.pack_accept!.previous_digest, null)
})

test('migrate-case migrates an unversioned legacy case cleanly and records legacy schema in RUN_RECORD.md', () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => {
    delete state.run_schema_version
    delete state.created_with
    delete state.agent_pack
    state.pack_accept = null
  })
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  const target = path.join(path.dirname(runDir), 'case-unversioned-migrated')
  const migrated = bsim(['migrate-case', runDir, target])
  assert.equal(migrated.status, 0, `migrate-case must not crash on unversioned legacy case: ${migrated.stderr}`)
  const state = readState(target)
  assert.equal('run_schema_version' in state, false, 'unversioned legacy case stays unversioned without undefined key')
  const recordText = fs.readFileSync(path.join(target, 'RUN_RECORD.md'), 'utf8')
  assert.doesNotMatch(recordText, /\|\s*run_schema_version\s*\|\s*undefined\s*\|/)
  assert.match(recordText, /\|\s*run_schema_version\s*\|\s*legacy\s*\|/)
  const recGate = bsim(['check', target, '--gate', 'record'])
  assert.equal(recGate.status, 0, recGate.stdout + recGate.stderr)
})

test('migrate-case omits transient lock reclaim files and refreshes pack manuals and bin/bsim resolvers', () => {
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, '.bsim.lock.reclaim'), '99999:stale', 'utf8')
  fs.writeFileSync(path.join(runDir, '.bsim.lock.stale-123'), '99999:stale', 'utf8')
  fs.writeFileSync(path.join(runDir, 'AGENTS.md'), '# OLD PACK AGENTS\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'reference/PHASES.md'), '# OLD PACK PHASES\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'bin/bsim.mjs'), '// OLD RESOLVER\n', 'utf8')

  const target = path.join(path.dirname(runDir), 'case-clean-migrated')
  const migrated = bsim(['migrate-case', runDir, target])
  assert.equal(migrated.status, 0, migrated.stderr)
  assert.equal(fs.existsSync(path.join(target, '.bsim.lock.reclaim')), false, 'must not copy .bsim.lock.reclaim')
  assert.equal(fs.existsSync(path.join(target, '.bsim.lock.stale-123')), false, 'must not copy .bsim.lock.stale-*')
  assert.notEqual(fs.readFileSync(path.join(target, 'AGENTS.md'), 'utf8'), '# OLD PACK AGENTS\n', 'AGENTS.md must refresh to current pack')
  assert.notEqual(fs.readFileSync(path.join(target, 'reference/PHASES.md'), 'utf8'), '# OLD PACK PHASES\n', 'reference manuals must refresh to current pack')
  assert.notEqual(fs.readFileSync(path.join(target, 'bin/bsim.mjs'), 'utf8'), '// OLD RESOLVER\n', 'bin/bsim.mjs must refresh to current pack')
  const st = bsim(['status', target])
  assert.equal(st.status, 0, st.stderr)
  assert.doesNotMatch(st.stderr, /run manual does not match the pack/, `migrated case must not emit manual drift warning: ${st.stderr}`)
})

test('advance fails record gate instead of downgrading to legacy when state omits run_schema_version', () => {
  const runDir = freshRun()
  assert.equal(bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
  const statePath = path.join(runDir, 'state.json')
  const st = JSON.parse(fs.readFileSync(statePath, 'utf8')) as StateJson
  delete st.run_schema_version
  fs.writeFileSync(statePath, `${JSON.stringify(st, null, 2)}\n`, 'utf8')

  const res = bsim(['advance', runDir, '--to', 'framed'])
  assert.notEqual(res.status, 0, 'advance must refuse a state that dropped run_schema_version while RUN_RECORD.md declares v11')
  assert.match(res.stderr, /lost run_schema_version|GOAL\.md/)

  // Boundary: true unversioned legacy case with neither state nor RUN_RECORD version still advances.
  const legacyDir = freshRun()
  assert.equal(bsim(['decide', legacyDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']).status, 0)
  const legacyState = JSON.parse(fs.readFileSync(path.join(legacyDir, 'state.json'), 'utf8')) as StateJson
  delete legacyState.run_schema_version
  fs.writeFileSync(path.join(legacyDir, 'state.json'), `${JSON.stringify(legacyState, null, 2)}\n`, 'utf8')
  fs.rmSync(path.join(legacyDir, 'RUN_RECORD.md'), { force: true })
  const legacyAdvance = bsim(['advance', legacyDir, '--to', 'framed'])
  assert.equal(legacyAdvance.status, 0, legacyAdvance.stderr)
})

// BUG-789 regression
test('an accept-pack whose audit append fails leaves no pack_accept', () => {
  // `accept-pack` committed the acceptance and then appended its audit row; the
  // retry was refused as already accepted, so the row was lost forever (BUG-789).
  const runDir = driftedRun()
  const log = path.join(runDir, 'logs/checks.md')
  fs.rmSync(log, { force: true })
  fs.mkdirSync(log)
  const before = readState(runDir)

  const accepted = bsim(['accept-pack', runDir])
  assert.equal(accepted.status, 2)
  const after = readState(runDir)
  assert.equal(after.pack_accept ?? null, null, 'the acceptance did not commit')
  assert.equal(after.revision, before.revision, 'state is untouched')
  assert.ok(fs.lstatSync(log).isDirectory(), 'the refusal leaves the swapped entry alone')
  assert.match(accepted.stderr, /G20: cannot commit logs\/checks\.md: it is not a regular file/)
})

test('unpinned legacy accept-pack records name, rejects repeat, and terminal cases refuse accept-pack', () => {
  const unpinned = freshRun()
  mutateState(unpinned, (state) => {
    delete state.run_schema_version
    delete state.created_with
    state.pack_accept = null
    delete state.agent_pack
  })
  fs.rmSync(path.join(unpinned, 'RUN_RECORD.md'), { force: true })
  const first = bsim(['accept-pack', unpinned])
  assert.equal(first.status, 0, first.stderr)
  assert.equal(readState(unpinned).pack_accept?.name, 'dsh-bizsim-pack')
  const second = bsim(['accept-pack', unpinned])
  assert.equal(second.status, 2)
  assert.match(second.stderr, /already accepted/)

  for (const patch of [
    (s: RunState) => { s.phase = 'closed'; s.status = 'closed_unpublished' },
    (s: RunState) => { s.status = 'superseded' },
  ]) {
    const term = freshRun()
    mutateState(term, (s) => {
      patch(s)
      if (s.agent_pack) (s.agent_pack as { behaviorDigest: string | null }).behaviorDigest = 'b'.repeat(64)
    })
    const before = fs.readFileSync(path.join(term, 'state.json'), 'utf8')
    const refused = bsim(['accept-pack', term])
    assert.equal(refused.status, 2)
    assert.match(refused.stderr, /terminal/)
    assert.equal(fs.readFileSync(path.join(term, 'state.json'), 'utf8'), before)
  }
})

test('bsim status performs zero writes on terminal, drifted, unpinned, or unsupported runs and skips manual drift below v14', () => {
  const cases: Array<{ label: string; setup: (dir: string) => void; expectDrift?: boolean }> = [
    { label: 'closed', setup: (d) => { mutateState(d, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished' }); fs.writeFileSync(path.join(d, 'AGENTS.md'), '# OLD\n') }, expectDrift: false },
    { label: 'superseded', setup: (d) => { mutateState(d, (s) => { s.status = 'superseded' }); fs.writeFileSync(path.join(d, 'AGENTS.md'), '# OLD\n') }, expectDrift: false },
    { label: 'drifted', setup: (d) => { mutateState(d, (s) => { const p = s.agent_pack!; (p as { behaviorDigest: string | null }).behaviorDigest = 'd'.repeat(64) }); fs.writeFileSync(path.join(d, 'AGENTS.md'), '# OLD\n') }, expectDrift: true },
    { label: 'unpinned', setup: (d) => { mutateState(d, (s) => { s.run_schema_version = 9; delete s.agent_pack; s.pack_accept = null }); fs.writeFileSync(path.join(d, 'AGENTS.md'), '# OLD\n') }, expectDrift: false },
    { label: 'unsupported-v6', setup: (d) => { mutateState(d, (s) => { s.run_schema_version = 6 }); fs.writeFileSync(path.join(d, 'AGENTS.md'), '# OLD\n') }, expectDrift: false },
    { label: 'unsupported-v15', setup: (d) => { mutateState(d, (s) => { s.run_schema_version = 15 }); fs.writeFileSync(path.join(d, 'AGENTS.md'), '# OLD\n') }, expectDrift: false },
  ]
  for (const item of cases) {
    const dir = freshRun()
    item.setup(dir)
    const currentPath = path.join(dir, 'CURRENT.md')
    const sentinel = '# SENTINEL CURRENT\n'
    fs.writeFileSync(currentPath, sentinel, 'utf8')
    const lockPath = path.join(dir, '.bsim.lock')
    fs.rmSync(lockPath, { force: true })
    const res = bsim(['status', dir])
    assert.equal(res.status, 0, `${item.label}: ${res.stderr}`)
    assert.equal(fs.readFileSync(currentPath, 'utf8'), sentinel, `${item.label}: CURRENT.md must not be rewritten`)
    assert.equal(fs.existsSync(lockPath), false, `${item.label}: .bsim.lock must not be created`)
    if (item.expectDrift) assert.match(res.stderr, /run manual does not match/)
    else assert.doesNotMatch(res.stderr, /run manual does not match/, `${item.label}: unexpected manual drift warning`)
  }
})

test('migrate-case preserves source manuals on v11 runs while refreshing bin/bsim resolvers', () => {
  const runDir = freshRun()
  mutateState(runDir, (s) => { s.run_schema_version = 11 })
  fs.writeFileSync(path.join(runDir, 'AGENTS.md'), '# V11 AGENTS\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'reference/PHASES.md'), '# V11 PHASES\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'bin/bsim.mjs'), '// OLD RESOLVER\n', 'utf8')

  const target = path.join(path.dirname(runDir), 'case-v11-migrated')
  const migrated = bsim(['migrate-case', runDir, target])
  assert.equal(migrated.status, 0, migrated.stderr)
  assert.equal(fs.readFileSync(path.join(target, 'AGENTS.md'), 'utf8'), '# V11 AGENTS\n')
  assert.equal(fs.readFileSync(path.join(target, 'reference/PHASES.md'), 'utf8'), '# V11 PHASES\n')
  assert.notEqual(fs.readFileSync(path.join(target, 'bin/bsim.mjs'), 'utf8'), '// OLD RESOLVER\n')
})
