import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import path from 'node:path'
import { startMockLlmServer } from '../../vendor/dsh/packages/test-support/llm-mock-server/lib/index.js'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { summarizeSessionLog } from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { diagnoseRun } from '../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { bootAndReplay, captureWorkspaceSnapshot } from '../helpers/snapshot-replay.ts'
import { BP, tempDir } from '../helpers/paths.ts'

/**
 * unit-blind-spot: real HTTP/SSE wire faults (partial disconnect, 429 rate
 * limit, 500 server error, semantic-empty response) and DSH `llm-retry`
 * recovery events exist only when the full vendored DSH host talks to a real
 * HTTP Messages endpoint over loopback.
 */

describe.concurrent('llm fault recovery', () => {
  test('dsh-llm-mock-server (0.2.2): real DSH host + BizSim pack recovers across partial_disconnect, rate_limit, server_error, and empty without losing the turn', async () => {
    const server = await startMockLlmServer({
      sequence: ['partial_disconnect', 'rate_limit', 'server_error', 'empty', 'success'],
      successText: 'MOCK_RECOVERY_OK',
      retryAfterMs: 10,
      disconnectDelayMs: 5,
      apiKey: 'mock-key-bizsim-fault',
    })
    const root = tempDir('bsim-llm-fault-')
    const home = path.join(root, 'home')
    const workspace = path.join(root, 'workspace')
    try {
      const result = await bootAndReplay(home, workspace, {
        mockLlm: {
          baseURL: server.baseURL,
          apiKey: 'mock-key-bizsim-fault',
          retryPolicy: {
            mode: 'normal',
            maxRetries: 5,
            backoff: { initialDelayMs: 10, maxDelayMs: 1500, jitterRatio: 0 },
          },
        },
        promptOverride: 'Acknowledge fault recovery smoke in one token.',
      })
      const finalWorkspace: unknown = await captureWorkspaceSnapshot(workspace)

      assert.equal(server.requests.length, 5, 'all 4 transient faults must retry and settle on the 5th request')
      assert.deepEqual(
        (server as { requests: Array<{ behavior: unknown }> }).requests.map(r => r.behavior),
        ['partial_disconnect', 'rate_limit', 'server_error', 'empty', 'success'],
      )
      assert.equal(result.answer, 'MOCK_RECOVERY_OK', 'final persisted answer must reflect the recovered 5th response')
      assert.equal(result.turnEndReason, 'completed', 'recovered turn must close with completed reason')
      const retries = result.events.filter(e => e.type === 'llm/retry')
      assert.equal(retries.length, 4, 'persisted session log must record all 4 llm/retry events honestly')
      assert.equal(
        result.events.filter(e => e.type === 'llm/retry-started').length,
        4,
        'persisted session log must record all 4 llm/retry-started events',
      )
      assert.deepEqual(finalWorkspace, result.initialWorkspace, 'fault-recovery smoke turn must leave workspace untouched (Mb = 0)')

      // Fault -> Trajectory round-trip closure: BizSim's own log reader & trajectory diagnostics must capture all 4 retries.
      const logSummary = summarizeSessionLog(result.logPath)
      assert.equal(logSummary.counts.retries, 4)
      assert.equal(logSummary.turnEnded, true)
      const diagRoot = tempDir('bsim-llm-fault-diag-')
      const runDir = path.join(diagRoot, 'runs', 'case-fault-diag')
      initRun({ runDir, bpPath: BP, runType: 'quick_review' })
      mutateState(runDir, (state) => { state.session_id = result.sessionId })
      const diagnosis = diagnoseRun(runDir, { home })
      assert.equal(diagnosis.totals.retries, 4)
      assert.equal(diagnosis.sessions[0]?.turnEnded, true)
    } finally {
      await server.close()
    }
  })

  test('dsh-llm-mock-server (0.2.2): non-retryable auth_error fails loud on attempt 1 without blind retry loop', async () => {
    const server = await startMockLlmServer({
      sequence: ['auth_error', 'success'],
      successText: 'MUST_NOT_REACH',
      apiKey: 'mock-key-bizsim-auth',
    })
    const root = tempDir('bsim-llm-auth-')
    const home = path.join(root, 'home')
    const workspace = path.join(root, 'workspace')
    try {
      const result = await bootAndReplay(home, workspace, {
        mockLlm: {
          baseURL: server.baseURL,
          apiKey: 'mock-key-bizsim-auth',
        },
        promptOverride: 'Confirm auth failure surfaces immediately.',
      })

      assert.equal(server.requests.length, 1, 'non-retryable auth_error must stop on attempt 1')
      assert.notEqual(result.answer, 'MUST_NOT_REACH')
      assert.notEqual(result.turnEndReason, 'completed', 'auth_error must never finish as completed')

      const logSummary = summarizeSessionLog(result.logPath)
      assert.equal(logSummary.turnEnded, false, 'summarizeSessionLog must record incomplete/error turn on auth_error')
      const diagRoot = tempDir('bsim-llm-auth-diag-')
      const runDir = path.join(diagRoot, 'runs', 'case-auth-diag')
      initRun({ runDir, bpPath: BP, runType: 'quick_review' })
      mutateState(runDir, (state) => { state.session_id = result.sessionId })
      const diagnosis = diagnoseRun(runDir, { home })
      assert.ok(diagnosis.totals.aborted >= 1, `diagnoseRun must surface aborted/failed turn on auth_error, got ${JSON.stringify(diagnosis.totals)}`)
    } finally {
      await server.close()
    }
  })
})
