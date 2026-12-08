import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply, type HostContext } from '../../../packages/bizsim-pack/src/index.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { readPresentReceipts } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { withHome } from '../../helpers/run.mjs'
import { BP } from '../../helpers/paths.mjs'

const SESSION = 'session-host-publish-0001'

test('a simulated host present event produces the receipt that publish consumes', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-host-publish-'))
  const runDir = path.join(root, 'case')
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n')
  mutateState(runDir, (state) => {
    state.phase = 'closed'
    state.status = 'closed_unpublished'
    state.session_id = SESSION
  })

  // Cordis allows several handlers per event; the host registers one for
  // receipts and one for session linking, so the mock must keep them all.
  type SessionEventListener = (session: unknown, event: unknown) => void
  const eventListeners: SessionEventListener[] = []
  const on: HostContext['on'] = (name: string, fn: (...args: never[]) => unknown) => {
    if (name === 'session/event') eventListeners.push(fn as SessionEventListener)
    return () => {}
  }
  const ctx: HostContext = {
    on,
    inject: () => {},
    get: () => null,
  }
  apply(ctx)
  assert.ok(eventListeners.length >= 1, 'host half did not register session/event')
  for (const listener of eventListeners) listener({ header: { id: SESSION } }, {
    type: 'deliverables/presented',
    seq: 12,
    data: {
      turn: 1,
      callId: 'call-simulated',
      files: [{ path: path.join(runDir, 'deliverables/FINAL.md') }],
    },
  })

  const rows = readPresentReceipts(runDir)
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.session_id, SESSION)
  assert.equal(rows[0]!.path, 'deliverables/FINAL.md')

  const state = withHome(undefined, () => publishRun(runDir))
  assert.equal(state.status, 'accepted_working_view')
  assert.match(fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'), /FINAL presented: deliverables\/FINAL\.md \(receipt-only\)/)
  assert.equal(readState(runDir).status, 'accepted_working_view')
})
