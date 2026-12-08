import { test } from 'vitest'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { diagnoseRun } from '../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { bootAndReplay, captureWorkspaceSnapshot } from '../helpers/snapshot-replay.ts'
import { BP, tempDir } from '../helpers/paths.ts'

/**
 * unit-blind-spot: `dsh-llm-replay` `childFiles` session routing, `paceMs`
 * chunk pacing, real `analyst` subagent process creation, and persisted child
 * `session.v4.jsonl` catalog linkage only happen inside the assembled DSH
 * host/subagent runtime.
 */

test('dsh-llm-replay (0.2.2 childFiles + paceMs): multi-role Lead -> analyst delegation settles child log and feeds diagnoseRun without touching workspace (Mb = 0)', async () => {
  const root = tempDir('bsim-subagent-replay-')
  const home = path.join(root, 'home')
  const workspace = path.join(root, 'workspace')
  const fixtureDir = fileURLToPath(new URL('../fixtures/session/lead-subagent-delegate', import.meta.url))
  const parentFile = path.join(fixtureDir, 'parent.v4.jsonl')
  const childFile = path.join(fixtureDir, 'child-analyst.v4.jsonl')

  const result = await bootAndReplay(home, workspace, {
    fixture: parentFile,
    childFiles: [childFile],
    paceMs: 2,
    waitForChildren: true,
    promptOverride: 'Delegate unit economics analysis to analyst-1 and confirm delegation.',
  })
  const finalWorkspace: unknown = await captureWorkspaceSnapshot(workspace)

  assert.equal(result.turnEndReason, 'completed', `turn events=${JSON.stringify(result.events.slice(-6))}`)
  assert.ok(result.toolCalls.some(c => c.name === 'analyst'), `expected analyst tool call, got ${JSON.stringify(result.toolCalls)}`)
  assert.ok(result.childLogs.length >= 1, `expected >= 1 cataloged child session log, got ${JSON.stringify(result.childLogs)}`)
  const childLog = result.childLogs[0]
  assert.ok(childLog, 'the cataloged child session must have a log')
  assert.equal(childLog.settled, true, 'child analyst session must persist terminal turn event')
  assert.ok(childLog.events.some(e => e.type === 'session' && e.agentPreset === 'analyst'), 'child log must carry agentPreset=analyst')
  assert.deepEqual(finalWorkspace, result.initialWorkspace, 'multi-role delegation smoke must preserve initial workspace (Mb = 0)')

  // Link the replayed root session into a clean run bundle and run multi-role trajectory diagnosis.
  const runDir = path.join(workspace, 'runs', 'case-subagent-diag')
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  mutateState(runDir, (state) => { state.session_id = result.sessionId })

  const diagnosis = diagnoseRun(runDir, { home })
  assert.ok(diagnosis.sessions.length >= 2, `diagnoseRun must attribute both lead and child sessions, got ${diagnosis.sessions.length}`)
  assert.ok(diagnosis.sessions.some(s => s.role === 'lead'), 'diagnosis must include lead role')
  assert.ok(diagnosis.sessions.some(s => s.role === 'analyst'), 'diagnosis must include child analyst role')
})
