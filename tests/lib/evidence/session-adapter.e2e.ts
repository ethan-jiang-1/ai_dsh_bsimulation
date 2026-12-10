import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as zlib from 'node:zlib'
import {
  describeSessionLookup,
  readSessionHeader,
} from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, freshRun, withHome, workspaceOf } from '../../helpers/run.ts'

const SESSION = 'session-adapter-0001'

function zstdFrame(events: unknown[]) {
  return zlib.zstdCompressSync(Buffer.from(`${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8'))
}

function writeLog(home: string, runDir: string, { split = false, generation = 'v4' } = {}) {
  const dir = path.join(home, 'sessions', '--group--', SESSION)
  fs.mkdirSync(dir, { recursive: true })
  const parent = path.dirname(runDir)
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent
  const header = { type: 'session', id: SESSION, agentPreset: 'lead', cwd: workspace }
  const change = { type: 'working-directory/change', data: { cwd: runDir } }
  const tool = { type: 'turn/end' }
  const body = split
    ? Buffer.concat([zstdFrame([{ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'hi' }] } } }]), zstdFrame([header, change, tool])])
    : zstdFrame([header, change, tool])
  const file = path.join(dir, `session.${generation}.jsonl.zstd`)
  fs.writeFileSync(file, body)
  return { dir, file }
}

test('a multi-frame zstd log exposes its header without a full read', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'))
  const { file } = writeLog(home, runDir, { split: true })
  const header = readSessionHeader(file)
  assert.equal(header!.id, SESSION)
  assert.equal(header!.cwd, workspaceOf(runDir))
})

test('a header in the first frame stops before a malformed later frame', () => {
  const runDir = freshRun()
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'))
  const dir = path.join(home, 'sessions', '--group--', SESSION)
  fs.mkdirSync(dir, { recursive: true })
  const headerEvent = { type: 'session', id: SESSION, agentPreset: 'lead', cwd: runDir }
  const body = Buffer.concat([zstdFrame([headerEvent]), zstdFrame(['{ not json'])])
  const file = path.join(dir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(file, body)
  const header = readSessionHeader(file)
  assert.equal(header!.id, SESSION)
  assert.equal(header!.type, 'session')
})

test('an unknown or retired generation is reported as unsupported while DSH-migrated v3+v4 resolves v4', () => {
  for (const generation of ['v3', 'v5']) {
    const runDir = freshRun()
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'))
    const { dir } = writeLog(home, runDir, { generation })
    mutateState(runDir, (state) => { state.session_id = SESSION })
    const lookup = withHome(home, () => describeSessionLookup(SESSION))
    assert.deepEqual(lookup.unsupported, [generation])
    assert.equal(lookup.log, null)
    const check = withHome(home, () => bsim(['check', runDir, '--gate', 'trace'], { DSH_HOME: home }))
    assert.equal(check.status, 1)
    assert.match(check.stdout, new RegExp(`unsupported log generation \\(${generation}\\); this pack supports v4\\b`))
    assert.ok(dir)
  }

  // DSH retains session.v3.jsonl[.zstd] alongside session.v4.jsonl[.zstd] after migration; highest generation (v4) wins.
  const migratedRun = freshRun({ type: 'quick_review' })
  const migratedHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-migrated-'))
  const migratedGroup = path.join(migratedHome, 'sessions', '--group--')
  const migratedDir = path.join(migratedGroup, SESSION)
  const analystId = '11111111-1111-4111-8111-111111111111'
  const criticId = '22222222-2222-4222-8222-222222222222'
  fs.mkdirSync(migratedDir, { recursive: true })
  const v4File = path.join(migratedDir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(path.join(migratedDir, 'session.v3.jsonl.zstd'), zstdFrame([{ type: 'session', id: SESSION }]))
  fs.writeFileSync(v4File, zstdFrame([
    { type: 'session', id: SESSION, agentPreset: 'lead', cwd: workspaceOf(migratedRun) },
    { type: 'working-directory/change', data: { cwd: migratedRun } },
    { type: 'subagent/catalog', data: { childId: analystId, mode: 'one-shot', label: 'analyst' } },
    { type: 'subagent/catalog', data: { childId: criticId, mode: 'one-shot', label: 'critic' } },
    { type: 'request/header', data: { header: { tools: [
      { name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' },
      { name: 'critic' }, { name: 'panelist' }, { name: 'validator' },
    ] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'OK' }] } } },
    { type: 'turn/end' },
  ]))
  for (const [childId, preset] of [[analystId, 'analyst'], [criticId, 'critic']] as const) {
    const childDir = path.join(migratedGroup, childId)
    fs.mkdirSync(childDir, { recursive: true })
    fs.writeFileSync(path.join(childDir, 'session.v4.jsonl.zstd'), zstdFrame([
      { type: 'session', id: childId, origin: 'subagent', parentSession: SESSION, delegationDepth: 1, agentPreset: preset, cwd: workspaceOf(migratedRun) },
      { type: 'working-directory/change', data: { cwd: migratedRun } },
      { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'OK' }] } } },
      { type: 'turn/end' },
    ]))
  }
  mutateState(migratedRun, (state) => { state.session_id = SESSION })
  const migratedLookup = withHome(migratedHome, () => describeSessionLookup(SESSION))
  assert.equal(migratedLookup.log, v4File)
  assert.deepEqual(migratedLookup.unsupported, [])
  const migratedCheck = withHome(migratedHome, () => bsim(['check', migratedRun, '--gate', 'trace'], { DSH_HOME: migratedHome }))
  assert.equal(migratedCheck.status, 0, migratedCheck.stdout + migratedCheck.stderr)

  // Conversely, {v4, v5} fails closed on the newer v5 generation rather than reading the stale v4 predecessor.
  const futureRun = freshRun()
  const futureHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-future-'))
  writeLog(futureHome, futureRun, { generation: 'v4' })
  writeLog(futureHome, futureRun, { generation: 'v5' })
  mutateState(futureRun, (state) => { state.session_id = SESSION })
  const futureLookup = withHome(futureHome, () => describeSessionLookup(SESSION))
  assert.equal(futureLookup.log, null)
  assert.deepEqual(futureLookup.unsupported, ['v5'])
  const futureCheck = withHome(futureHome, () => bsim(['check', futureRun, '--gate', 'trace'], { DSH_HOME: futureHome }))
  assert.equal(futureCheck.status, 1)
  assert.match(futureCheck.stdout, /unsupported log generation \(v5\); this pack supports v4\b/)
})

test('a symlinked case links by canonical path', (ctx) => {
  if (process.platform === 'win32') return ctx.skip('symlink semantics differ on Windows')
  const runDir = freshRun()
  const link = path.join(path.dirname(runDir), 'case-link')
  fs.symlinkSync(runDir, link, 'dir')
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-session-home-'))
  writeLog(home, runDir)
  withHome(home, () => attachSession(link, SESSION))
  assert.equal(readState(runDir).session_id, SESSION)
})
