import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { enterSession, type HostWorkspaceContext } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { readState, writeCurrent, writeStateAtomic } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { freshRun, workspaceOf } from '../../helpers/run.ts'

test('a failed takeover leaves journal.md unchanged', async () => {
  const runDir = freshRun({ type: 'quick_review' })
  const ws = workspaceOf(runDir)
  const stateFile = path.join(runDir, 'state.json')
  const currentFile = path.join(runDir, 'CURRENT.md')
  const journalFile = path.join(runDir, 'journal.md')

  const owned = readState(runDir)
  owned.session_id = 'session-old'
  writeStateAtomic(runDir, owned)
  writeCurrent(runDir, owned)

  const before = {
    state: fs.readFileSync(stateFile, 'utf8'),
    current: fs.readFileSync(currentFile, 'utf8'),
    journal: fs.readFileSync(journalFile, 'utf8'),
  }

  const agent = { session: { id: 'session-new', header: { id: 'session-new', cwd: ws, agentPreset: 'lead' } } }
  const contextWith = (set: (agent: unknown, target: string) => Promise<unknown>): HostWorkspaceContext => ({
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === 'session-new' ? agent : null) }
      if (name === 'workingDirectory') return { set }
      return null
    },
  })

  const failed = await enterSession(contextWith(async () => { throw new Error('boom') }), {
    sessionId: 'session-new',
    run: runDir,
    mode: 'bind',
    takeover: true,
  })
  assert.match(failed.error ?? '', /could not bind/)
  assert.equal(fs.readFileSync(stateFile, 'utf8'), before.state, 'a failed takeover must restore the state.json bytes')
  assert.equal(fs.readFileSync(currentFile, 'utf8'), before.current, 'a failed takeover must restore the CURRENT.md bytes')
  assert.equal(
    fs.readFileSync(journalFile, 'utf8'),
    before.journal,
    'a failed takeover must not leave a session-released line in journal.md',
  )

  // Boundary: a successful takeover still records the release line.
  const ok = await enterSession(contextWith(async () => runDir), {
    sessionId: 'session-new',
    run: runDir,
    mode: 'bind',
    takeover: true,
  })
  assert.equal(ok.error, undefined)
  assert.match(fs.readFileSync(journalFile, 'utf8'), /session released for takeover: session-old -> session-new/)
  assert.equal(readState(runDir).session_id, null, 'the prior owner is released before the host links the new session')
})
