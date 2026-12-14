import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import * as testkit from '../../vendor/dsh/packages/test-support/agent-loop-testkit/lib/types/index.js'
import * as toolTestkit from '../../vendor/dsh/packages/test-support/tool-testkit/lib/types/index.js'
import * as loaderSmoke from '../../vendor/dsh/packages/test-support/loader-smoke/lib/types/index.js'
import * as llmMod from '../../vendor/dsh/packages/llm/llm/lib/types/index.js'
import * as sessionMod from '../../vendor/dsh/packages/core/session/lib/types/index.js'
import { startMockLlmServer } from '../../vendor/dsh/packages/test-support/llm-mock-server/lib/index.js'
import * as bizsimHost from '../../packages/bizsim-pack/src/index.ts'
import { enterSession } from '../../packages/bizsim-pack/src/host/workspace.ts'
import { BIZSIM_ERROR_CODES } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { bootAndReplay, captureWorkspaceSnapshot } from '../helpers/snapshot-replay.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { BP, tempDir } from '../helpers/paths.ts'
import { confirmFrame } from '../helpers/run.ts'

/**
 * unit-blind-spot: wire-level HTTP retry recovery alongside active case host
 * wiring requires a full vendored DSH process talking to loopback mock HTTP,
 * and multi-step breaker trip -> read-reset -> write recovery inside one real
 * AgentLoop turn requires a live tool pipeline emitting real `tools/result`
 * and `RuntimeContextProjection` events.
 */

function makeMultiStepAdapter(
  steps: ReadonlyArray<
    | { readonly toolCall: { readonly id: string; readonly name: string; readonly args: Record<string, unknown> } }
    | { readonly text: string }
  >,
) {
  let idx = 0
  const seenRequests: llmMod.GenerateOptions[] = []
  class ScriptedAdapter extends llmMod.LlmAdapter {
    async *stream(options: llmMod.GenerateOptions): AsyncGenerator<llmMod.StreamChunk> {
      seenRequests.push(options)
      const step = steps[idx] ?? { text: 'done' }
      idx += 1
      if ('toolCall' in step) {
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield {
          type: 'block-end',
          index: 0,
          block: {
            type: 'tool-call',
            id: llmMod.ToolCallId(step.toolCall.id),
            name: step.toolCall.name,
            arguments: JSON.stringify(step.toolCall.args),
          },
        }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
        return
      }
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'block-end', index: 0, block: { type: 'text', text: step.text } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  return { adapter: new ScriptedAdapter(), seenRequests }
}

function hasCaseAnchor(req: llmMod.GenerateOptions): boolean {
  for (const msg of req.messages) {
    if (msg.role !== 'user') continue
    for (const block of msg.content) {
      if (block.type === 'text' && block.text.includes('[BizSim Case Anchor]')) return true
    }
  }
  return false
}

describe.concurrent('re-anchor and breaker $0 recovery evidence', () => {
  test('dsh-llm-mock-server (0.2.2): full DSH host with case-anchor and breaker recovers across transient faults at Mb=0', async () => {
    const server = await startMockLlmServer({
      sequence: ['partial_disconnect', 'rate_limit', 'success'],
      successText: 'REANCHOR_WIRE_RECOVERY_OK',
      retryAfterMs: 10,
      disconnectDelayMs: 5,
      apiKey: 'mock-key-reanchor-wire',
    })
    const root = tempDir('bsim-reanchor-wire-')
    const home = path.join(root, 'home')
    const workspace = path.join(root, 'workspace')
    try {
      const result = await bootAndReplay(home, workspace, {
        mockLlm: {
          baseURL: server.baseURL,
          apiKey: 'mock-key-reanchor-wire',
          retryPolicy: {
            mode: 'normal',
            maxRetries: 4,
            backoff: { initialDelayMs: 10, maxDelayMs: 1000, jitterRatio: 0 },
          },
        },
        promptOverride: 'Acknowledge $0 loopback recovery.',
      })
      const finalWorkspace: unknown = await captureWorkspaceSnapshot(workspace)
      assert.equal(server.requests.length, 3)
      assert.equal(result.answer, 'REANCHOR_WIRE_RECOVERY_OK')
      assert.equal(result.turnEndReason, 'completed')
      assert.deepEqual(finalWorkspace, result.initialWorkspace)
    } finally {
      await server.close()
    }
  })

  test('real DSH AgentLoop: Lead sees case-anchor, trips BIZSIM_RETRY_CIRCUIT_BREAKER, recovers via read, and finishes cleanly ($0)', async () => {
    const root = fs.realpathSync(tempDir('bsim-loop-recovery-'))
    const ws = path.join(root, 'ws')
    const logDir = path.join(root, 'logs')
    const runDir = path.join(ws, 'runs', 'case-recovery')
    fs.mkdirSync(ws, { recursive: true })
    initRun({ runDir, bpPath: BP, runType: 'decision_review', question: 'Launch SKU?' })
    confirmFrame(runDir)
    fs.mkdirSync(path.join(runDir, 'work'), { recursive: true })
    fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'basis', 'sources.json'),
      JSON.stringify({ schema: 1, sources: [{ source_id: 'SRC-1', title: 'BP', kind: 'bp', sensitivity: 'restricted' }] }),
      'utf8',
    )

    const ctx = new Context()
    let webExecuted = 0
    let writeExecuted = 0
    try {
      await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
      const wd = Reflect.get(ctx, 'workingDirectory') as { set: (target: unknown, cwd: string) => Promise<void> }
      ctx.tools.register(toolTestkit.defineContentToolFixture({
        name: 'web_fetch',
        description: 'Test web_fetch',
        parameters: { url: { type: 'string' } },
        execute: async () => { webExecuted += 1; return [{ type: 'text' as const, text: 'web:ok' }] },
      }))
      ctx.tools.register(toolTestkit.defineContentToolFixture({
        name: 'write',
        description: 'Test write',
        parameters: { file_path: { type: 'string' }, content: { type: 'string' } },
        execute: async (args) => {
          writeExecuted += 1
          const target = isRecord(args) && typeof args.file_path === 'string' ? args.file_path : ''
          const content = isRecord(args) && typeof args.content === 'string' ? args.content : ''
          fs.writeFileSync(target, content, 'utf8')
          return [{ type: 'text' as const, text: 'write:ok' }]
        },
      }))
      ctx.tools.register(toolTestkit.defineContentToolFixture({
        name: 'read',
        description: 'Test read',
        parameters: { file_path: { type: 'string' } },
        execute: async (args) => {
          const target = isRecord(args) && typeof args.file_path === 'string' ? args.file_path : ''
          return [{ type: 'text' as const, text: fs.readFileSync(target, 'utf8') }]
        },
      }))

      const recordedEvents: sessionMod.SessionEvent[] = []
      ctx.on('session/event', (_session, event) => {
        recordedEvents.push(event)
      })

      const presetBySession = new Map<string, string>()
      ctx.provide('agentPresets', {
        presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session?.header?.id ?? ''),
      })

      const { adapter, seenRequests } = makeMultiStepAdapter([
        { toolCall: { id: 'c1', name: 'web_fetch', args: { url: 'https://blocked-1.example' } } },
        { toolCall: { id: 'c2', name: 'web_fetch', args: { url: 'https://blocked-2.example' } } },
        { toolCall: { id: 'c3', name: 'web_fetch', args: { url: 'https://blocked-3.example' } } },
        { toolCall: { id: 'c4', name: 'write', args: { file_path: path.join(runDir, 'work/blocked.md'), content: 'no' } } },
        { toolCall: { id: 'c5', name: 'read', args: { file_path: path.join(runDir, 'basis/sources.json') } } },
        { toolCall: { id: 'c6', name: 'write', args: { file_path: path.join(runDir, 'work/recovered.md'), content: 'ok' } } },
        { text: 'RECOVERED_AFTER_BREAKER' },
      ])
      ctx.llm.registerAdapter(['mock'], adapter)

      const fiber = ctx.plugin(bizsimHost, {
        hostLog: { logDir },
        credentials: { enabled: false },
        defaultWorkspace: { enabled: false },
      })
      await fiber.await()

      const harness = await testkit.mountAgentLoopTestHarness(ctx)
      const lead = await harness.create(
        sessionMod.SessionId('sess-loop-recovery'),
        { provider: 'mock', model: 'test-model' },
        { cwd: ws },
      )
      presetBySession.set(lead.session.header.id, 'lead')
      await wd.set(lead, ws)
      await enterSession(ctx, { sessionId: lead.session.header.id, run: runDir, mode: 'bind', workspace: ws })

      const res = await loaderSmoke.runFixtureTurn(ctx, { task: 'Attempt research then write recovered note.' })
      assert.equal(res.output, 'RECOVERED_AFTER_BREAKER')
      assert.equal(webExecuted, 0)
      assert.equal(writeExecuted, 1)
      assert.equal(fs.existsSync(path.join(runDir, 'work/blocked.md')), false)
      assert.equal(fs.existsSync(path.join(runDir, 'work/recovered.md')), true)
      assert.ok(seenRequests[0] && hasCaseAnchor(seenRequests[0]), 'step 1 must carry [BizSim Case Anchor]')

      const toolErrors = recordedEvents.filter(
        (event): event is Extract<sessionMod.SessionEvent, { type: 'tool/result' }> =>
          event.type === 'tool/result' && event.data.message.isError === true,
      )
      assert.equal(toolErrors.length, 4)
      const fourthErr = toolErrors[3]
      assert.ok(fourthErr)
      assert.match(JSON.stringify(fourthErr.data.message.content), /retry circuit breaker active/)

      const logRows = fs.readFileSync(path.join(logDir, 'bizsim-host.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line) as { name?: string; data?: { kind?: string; code?: string } })
      assert.ok(
        logRows.some(row => row.name === 'bizsim:breaker' && row.data?.kind === 'breaker.deny' && row.data?.code === BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER),
        'bizsim-host.jsonl must persist breaker.deny with RETRY_CIRCUIT_BREAKER',
      )
    } finally {
      await ctx.fiber.dispose()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
