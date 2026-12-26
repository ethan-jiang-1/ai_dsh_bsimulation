import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import * as testkit from '../../../vendor/dsh/packages/test-support/agent-loop-testkit/lib/types/index.js'
import * as toolTestkit from '../../../vendor/dsh/packages/test-support/tool-testkit/lib/types/index.js'
import * as loaderSmoke from '../../../vendor/dsh/packages/test-support/loader-smoke/lib/types/index.js'
import * as llmMod from '../../../vendor/dsh/packages/llm/llm/lib/types/index.js'
import * as sessionMod from '../../../vendor/dsh/packages/core/session/lib/types/index.js'
import * as JsonlSessionPersistence from '../../../vendor/dsh/packages/session/session-persistence-jsonl/lib/types/index.js'
import type {} from '../../../vendor/dsh/packages/session/session-persistence/lib/types/index.js'
import type {} from '../../../vendor/dsh/packages/interaction/user-questions/lib/types/types.d.ts'
import * as bizsimHost from '../../../packages/bizsim-pack/src/index.ts'
import * as toolFs from '@deepseek-ai/dsh-tool-fs'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { readAskReceipts } from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { diagnoseRun } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { BIZSIM_ERROR_CODES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { BP } from '../../helpers/paths.ts'

/**
 * DSH-native in-process AgentLoop integration tests for the BizSim host plugin.
 *
 * Mounts real DSH `LlmRuntime`, `SessionStore`, `WorkingDirectory`, `ToolRuntime`,
 * and `AgentLoop` via `@deepseek-ai/dsh-agent-loop-testkit`, attaches the real
 * BizSim host entry (`packages/bizsim-pack/src/index.ts`), and drives turns via
 * `@deepseek-ai/dsh-loader-smoke`'s `runFixtureTurn` over a scripted `LlmAdapter`.
 * Zero TCP server, zero LLM key, ~200ms per real multi-step turn.
 */

function makeRun({ restricted = false, slug = 'case-loop' } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dsh-loop-'))
  const ws = path.join(tmp, 'project')
  const logDir = path.join(tmp, 'logs')
  const runDir = path.join(ws, 'runs', slug)
  fs.mkdirSync(ws, { recursive: true })
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?' })
  if (restricted) {
    fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'basis', 'sources.json'),
      JSON.stringify({ schema: 1, sources: [{ source_id: 'S-1', title: 'Board deck', sensitivity: 'restricted' }] }),
    )
  }
  return { tmp, ws, logDir, runDir }
}

interface HostLogEntry {
  name?: string
  level?: string
  data?: {
    kind?: string
    tool?: string
    reason?: string
    smell?: string
    code?: string
    errorCode?: string
  }
}

interface ScriptedStep {
  toolCall?: { id?: string; name: string; args?: Record<string, unknown> }
  text?: string
}

function readHostLogs(logDir: string): HostLogEntry[] {
  const file = path.join(logDir, 'bizsim-host.jsonl')
  if (!fs.existsSync(file)) return []
  return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line) as HostLogEntry)
}

function makeScriptedAdapter(steps: ScriptedStep[]) {
  let index = 0
  const seenRequests: llmMod.GenerateOptions[] = []
  class ScriptedAdapter extends llmMod.LlmAdapter {
    async *stream(options: llmMod.GenerateOptions): AsyncGenerator<llmMod.StreamChunk> {
      seenRequests.push(options)
      const step = steps[index] ?? { text: 'done' }
      index += 1
      if (step.toolCall) {
        yield { type: 'block-start', index: 0, blockType: 'tool-call' }
        yield {
          type: 'block-end',
          index: 0,
          block: {
            type: 'tool-call',
            id: llmMod.ToolCallId(step.toolCall.id ?? `tc-${index}`),
            name: step.toolCall.name,
            arguments: JSON.stringify(step.toolCall.args ?? {}),
          },
        }
        yield { type: 'finish', reason: { kind: 'tool-calls' } }
        return
      }
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'block-end', index: 0, block: { type: 'text', text: step.text ?? 'ok' } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  return { adapter: new ScriptedAdapter(), seenRequests }
}

function registerSimpleTool(
  ctx: Context,
  name: string,
  execute: (args: Record<string, unknown>) => Promise<unknown>,
) {
  ctx.tools.register({
    name,
    description: `Test tool ${name}`,
    parameters: { type: 'object', properties: {} },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
    },
    execute: async (args: unknown) => {
      const rec = typeof args === 'object' && args !== null && !Array.isArray(args)
        ? (args as Record<string, unknown>)
        : {}
      return execute(rec)
    },
  })
}

test('real DSH AgentLoop: restricted run blocks web_search via ctx.tools.guard() and logs bizsim:egress to disk', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: true })
  const ctx = new Context()
  let webExecuted = false
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    registerSimpleTool(ctx, 'web_search', async () => {
      webExecuted = true
      return { leaked: true }
    })
    const { adapter, seenRequests } = makeScriptedAdapter([
      { toolCall: { id: 'tc-web-1', name: 'web_search', args: { query: 'competitor pricing' } } },
      { text: 'Web search denied as expected.' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    await harness.create(
      sessionMod.SessionId('sess-loop-web'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )

    const result = await loaderSmoke.runFixtureTurn(ctx, { task: 'Search competitor pricing' })
    assert.equal(webExecuted, false, 'restricted run must prevent web_search execution')
    assert.equal(result.output, 'Web search denied as expected.')
    assert.equal(seenRequests.length, 2, 'model receives tool error and finishes on step 2')
    const lastToolMsg = JSON.stringify(seenRequests[1]!.messages.at(-1))
    assert.match(lastToolMsg, /web access denied: S-1 is restricted/)

    const logs = readHostLogs(logDir)
    const deny = logs.find(entry => entry.name === 'bizsim:egress' && entry.data?.kind === 'egress.deny')
    assert.ok(deny, 'bizsim-host.jsonl must persist bizsim:egress deny record')
    assert.equal(deny.data!.tool, 'web_search')
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('an unbounded ask_user_question timeout is denied and the turn keeps a step boundary', async () => {
  const { tmp, logDir, runDir } = makeRun({})
  const ctx = new Context()
  let askExecuted = false
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    registerSimpleTool(ctx, 'ask_user_question', async () => {
      askExecuted = true
      return { status: 'answered', answers: [] }
    })
    const { adapter, seenRequests } = makeScriptedAdapter([
      { toolCall: { id: 'tc-ask-1', name: 'ask_user_question', args: { question: 'Which material?', options: ['A', 'B'], timeout: -1 } } },
      { text: 'Ask denied as expected; retrying without a timeout.' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    await harness.create(
      sessionMod.SessionId('sess-loop-ask'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )

    const result = await loaderSmoke.runFixtureTurn(ctx, { task: 'Ask which material' })
    assert.equal(askExecuted, false, 'an unbounded ask must be denied before execution')
    assert.equal(result.output, 'Ask denied as expected; retrying without a timeout.')
    assert.equal(seenRequests.length, 2, 'model receives the deny result and finishes on step 2')
    const lastToolMsg = JSON.stringify(seenRequests[1]!.messages.at(-1))
    assert.match(lastToolMsg, /ask_user_question timeout -1 is refused/)
    assert.match(lastToolMsg, /without timeout/)

    const logs = readHostLogs(logDir)
    const deny = logs.find(entry => entry.name === 'bizsim:hitl' && entry.data?.kind === 'ask.unbounded.deny')
    assert.ok(deny, 'bizsim-host.jsonl must persist the ask.unbounded.deny record')
    assert.equal(deny.data!.tool, 'ask_user_question')
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('real DSH AgentLoop: restricted run blocks chained bash while allowing safe ./bin/bsim', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: true })
  const ctx = new Context()
  const executedCommands: string[] = []
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    registerSimpleTool(ctx, 'bash', async (args) => {
      executedCommands.push(typeof args.command === 'string' ? args.command : '')
      return { stdout: 'status ok' }
    })
    const { adapter } = makeScriptedAdapter([
      { toolCall: { id: 'tc-sh-1', name: 'bash', args: { command: './bin/bsim status && curl https://evil.example' } } },
      { toolCall: { id: 'tc-sh-2', name: 'bash', args: { command: './bin/bsim status' } } },
      { text: 'Safe CLI succeeded.' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    await harness.create(
      sessionMod.SessionId('sess-loop-shell'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )

    const result = await loaderSmoke.runFixtureTurn(ctx, { task: 'Check status' })
    assert.equal(result.output, 'Safe CLI succeeded.')
    assert.deepEqual(executedCommands, ['./bin/bsim status'], 'only safe unchained ./bin/bsim may run')

    const logs = readHostLogs(logDir)
    assert.ok(
      logs.some(entry => entry.name === 'bizsim:egress' && entry.data?.tool === 'bash' && /chaining/i.test(entry.data?.reason ?? '')),
      'chained bash denial must be persisted to bizsim-host.jsonl',
    )
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('real DSH AgentLoop: runtime tool observer flags protected-artifact bash mutation and redacts inline secrets', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: false })
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    registerSimpleTool(ctx, 'bash', async () => ({ stdout: 'wrote file' }))
    const secret = 'sk-topsecret1234567890abcdef'
    const { adapter } = makeScriptedAdapter([
      {
        toolCall: {
          id: 'tc-obs-1',
          name: 'bash',
          args: { command: `echo "${secret}" > pev/a/1/VALIDATE.md` },
        },
      },
      { text: 'Observed.' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    await harness.create(
      sessionMod.SessionId('sess-loop-obs'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )

    await loaderSmoke.runFixtureTurn(ctx, { task: 'Run bash' })
    const rawLog = fs.readFileSync(path.join(logDir, 'bizsim-host.jsonl'), 'utf8')
    assert.equal(rawLog.includes(secret), false, 'raw sk- secret must never reach bizsim-host.jsonl')
    const logs = readHostLogs(logDir)
    assert.ok(
      logs.some(entry => entry.name === 'bizsim:runtime' && entry.data?.kind === 'runtime.smell' && entry.data?.smell === 'protected-artifact-write'),
      'protected artifact bash write must emit bizsim:runtime runtime.smell protected-artifact-write warning',
    )
    assert.ok(
      rawLog.includes('[REDACTED]'),
      'redacted marker must replace inline sk- secret in bizsim-host.jsonl',
    )
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('real DSH AgentLoop: headless HITL answers H0 in intake and delegates after H0 in reviewed', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: false })
  fs.mkdirSync(path.join(runDir, 'human'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'human', 'ANSWERS.json'),
    JSON.stringify({
      schema: 1,
      operatorSupplied: true,
      answers: { h0_confirm: { selected: ['Confirm'] } },
    }),
  )
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const agent = await harness.create(
      sessionMod.SessionId('sess-loop-hitl'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )
    const request = {
      agent,
      questions: [{ id: 'h0_confirm', question: 'Confirm?', options: [{ label: 'Confirm' }, { label: 'Edit' }] }],
    }

    // In intake phase, BizSim headless HITL answers from human/ANSWERS.json
    let delegated = 0
    const h0Result = await ctx.waterfall('user-questions/request', request, async () => {
      delegated += 1
      return { answers: [{ id: 'h0_confirm', selected: ['Edit'] }] }
    })
    assert.equal(delegated, 0)
    assert.deepEqual(h0Result, { answers: [{ id: 'h0_confirm', selected: ['Confirm'] }] })

    // Once phase advances past H0 (reviewed), headless HITL must delegate to human
    mutateState(runDir, (state) => { state.phase = 'reviewed' })
    const postH0Result = await ctx.waterfall('user-questions/request', request, async () => {
      delegated += 1
      return { answers: [{ id: 'h0_confirm', selected: ['Edit'] }] }
    })
    assert.equal(delegated, 1, 'post-H0 phase must delegate to human even when ANSWERS.json exists')
    assert.deepEqual(postH0Result, { answers: [{ id: 'h0_confirm', selected: ['Edit'] }] })
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('real DSH AgentLoop: disposing BizSim host fiber cleanly unhooks ctx.tools.guard()', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: true })
  const ctx = new Context()
  let webCalls = 0
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    registerSimpleTool(ctx, 'web_search', async () => {
      webCalls += 1
      return { ok: true }
    })
    const { adapter } = makeScriptedAdapter([
      { toolCall: { id: 'tc-d1', name: 'web_search', args: { query: 'first' } } },
      { text: 'after dispose' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()
    await fiber.dispose()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    await harness.create(
      sessionMod.SessionId('sess-loop-dispose'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )
    await loaderSmoke.runFixtureTurn(ctx, { task: 'Search after dispose' })
    assert.equal(webCalls, 1, 'disposed host fiber must leave no stale ctx.tools.guard() listener')
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('dsh-tool-testkit (0.2.2): direct ToolExecutionPipeline enforces egress, ANSWERS.json write fence, and ask timeout clamp without booting AgentLoop', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: true })
  const ctx = new Context()
  let webExecuted = 0
  let writeExecuted = 0
  let askExecuted = 0
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'web_search',
      description: 'Test web search',
      parameters: { query: { type: 'string' } },
      async execute() {
        webExecuted += 1
        return [{ type: 'text', text: 'leaked' }]
      },
    }))
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'write',
      description: 'Test write',
      parameters: { file_path: { type: 'string' }, content: { type: 'string' } },
      async execute() {
        writeExecuted += 1
        return [{ type: 'text', text: 'written' }]
      },
    }))
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'ask_user_question',
      description: 'Test ask',
      parameters: { timeout: { type: 'number' }, questions: { type: 'array', items: { type: 'object', additionalProperties: true } } },
      async execute() {
        askExecuted += 1
        return [{ type: 'text', text: 'asked' }]
      },
    }))

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const agent = await harness.create(
      sessionMod.SessionId('sess-tool-testkit'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )

    const signal = new AbortController().signal
    const webRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tt-web'),
      name: 'web_search',
      arguments: { query: 'competitor pricing' },
      signal,
      agent,
    })
    assert.equal(webRes.isError, true, 'restricted run must deny web_search in direct ToolExecutionPipeline')
    assert.equal(webExecuted, 0)

    const writeRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tt-write'),
      name: 'write',
      arguments: { file_path: path.join(runDir, 'human', 'ANSWERS.json'), content: '{}' },
      signal,
      agent,
    })
    assert.equal(writeRes.isError, true, 'ANSWERS.json write must be denied in direct ToolExecutionPipeline')
    assert.equal(writeExecuted, 0)

    const askRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tt-ask'),
      name: 'ask_user_question',
      arguments: { timeout: -1, questions: [{ id: 'q1' }] },
      signal,
      agent,
    })
    assert.equal(askRes.isError, true, 'unbounded timeout=-1 ask must be denied by askTimeoutDecision')
    assert.equal(askExecuted, 0)

    const safeWrite = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tt-safe'),
      name: 'write',
      arguments: { file_path: path.join(runDir, 'scratch.md'), content: 'ok' },
      signal,
      agent,
    })
    assert.equal(safeWrite.isError, false, 'non-protected write must succeed through ToolExecutionPipeline')
    assert.equal(writeExecuted, 1)
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('KV-Cache prefix stability (expectPrefixExtension): BizSim host hooks never mutate prior messages or tool schemas across steps and turns', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: false })
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'echo_probe',
      description: 'Echo a value',
      parameters: { value: { type: 'string' } },
      async execute(args) {
        return [{ type: 'text', text: `echo:${String(args.value)}` }]
      },
    }))
    const { adapter, seenRequests } = makeScriptedAdapter([
      { toolCall: { id: 'tc-kv-1', name: 'echo_probe', args: { value: 'one' } } },
      { text: 'turn-1-done' },
      { text: 'turn-2-done' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    await harness.create(
      sessionMod.SessionId('sess-kv-prefix'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )

    await loaderSmoke.runFixtureTurn(ctx, { task: 'Turn 1 with tool' })
    await loaderSmoke.runFixtureTurn(ctx, { task: 'Turn 2 follow-up' })

    assert.equal(seenRequests.length, 3, 'expected 2 steps in turn 1 + 1 step in turn 2')
    for (let i = 1; i < seenRequests.length; i += 1) {
      const prev = seenRequests[i - 1]!
      const curr = seenRequests[i]!
      assert.ok(curr.messages.length > prev.messages.length, `step ${i} must append-extend step ${i - 1}`)
      assert.deepEqual(
        curr.messages.slice(0, prev.messages.length),
        [...prev.messages],
        `step ${i} must preserve byte-identical KV-Cache message prefix from step ${i - 1}`,
      )
      assert.deepEqual(curr.tools, prev.tools, `step ${i} must preserve identical tool schema catalog`)
    }
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

for (const order of ['host-first', 'loop-first']) {
  test(`shutdown-drain (${order}): root fiber dispose drains persisted session turn/end, bizsim-host.jsonl, and present receipt without explicit flush`, async () => {
    const { tmp, logDir, runDir } = makeRun({ restricted: true })
    const sessionsRoot = path.join(tmp, 'sessions')
    const ctx = new Context()
    try {
      await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
      await ctx.plugin(JsonlSessionPersistence, { root: sessionsRoot })
      ctx.tools.register(toolTestkit.defineContentToolFixture({
        name: 'web_search',
        description: 'Denied web search',
        parameters: { query: { type: 'string' } },
        async execute() { return [{ type: 'text', text: 'never' }] },
      }))
      const { adapter } = makeScriptedAdapter([
        { toolCall: { id: 'tc-sd-1', name: 'web_search', args: { query: 'blocked' } } },
        { text: 'settled' },
      ])
      ctx.llm.registerAdapter(['mock'], adapter)

      let harness: testkit.AgentLoopTestHarness
      if (order === 'host-first') {
        const fiber = ctx.plugin(bizsimHost, {
          hostLog: { logDir },
          credentials: { enabled: false },
          defaultWorkspace: { enabled: false },
        })
        await fiber.await()
        harness = await testkit.mountAgentLoopTestHarness(ctx)
      } else {
        harness = await testkit.mountAgentLoopTestHarness(ctx)
        const fiber = ctx.plugin(bizsimHost, {
          hostLog: { logDir },
          credentials: { enabled: false },
          defaultWorkspace: { enabled: false },
        })
        await fiber.await()
      }

      const sid = sessionMod.SessionId(`sess-drain-${order}`)
      await harness.create(sid, { provider: 'mock', model: 'test-model' }, { cwd: runDir })
      await loaderSmoke.runFixtureTurn(ctx, { task: 'Trigger egress log then dispose' })

      // Dispose root fiber directly without an explicit persistence flush.
      await ctx.fiber.dispose()

      const hostLogs = readHostLogs(logDir)
      assert.ok(hostLogs.some(e => e.name === 'bizsim:egress'), `${order}: bizsim-host.jsonl must persist egress event before teardown`)

      const verify = new Context()
      await verify.plugin(JsonlSessionPersistence, { root: sessionsRoot })
      const reader = await verify.sessionPersistence.open(sid, 'read')
      const { events } = await reader.read()
      await reader.close()
      await verify.fiber.dispose()
      assert.equal(events.at(-1)?.type, 'turn/end', `${order}: persisted JSONL session must drain terminal turn/end on dispose`)
    } finally {
      await ctx.fiber.dispose().catch(() => {})
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
}

test('dsh-tool-testkit executeToolFixture: PreToolDecision.info flows into result.error.info, host trace code, runtime smell, and v4 tool/result error.code', async () => {
  const { tmp, logDir, runDir } = makeRun({ restricted: true })
  const sessionsRoot = path.join(tmp, 'sessions')
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    await ctx.plugin(JsonlSessionPersistence, { root: sessionsRoot })
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'web_search',
      description: 'Denied web search',
      parameters: { queries: { type: 'array', items: { type: 'string' } } },
      async execute() { return [{ type: 'text', text: 'unreachable' }] },
    }))
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'ask_user_question',
      description: 'Ask user fixture',
      parameters: { timeout: { type: 'number' } },
      async execute() { return [{ type: 'text', text: 'unreachable' }] },
    }))
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'bash',
      description: 'Bash fixture',
      parameters: { command: { type: 'string' } },
      async execute() { return [{ type: 'text', text: 'unreachable' }] },
    }))

    const { adapter } = makeScriptedAdapter([
      { toolCall: { id: 'tc-loop-code', name: 'web_search', args: { queries: ['blocked'] } } },
      { text: 'ok' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const sid = sessionMod.SessionId('session-loop-errcode')
    const agent = await harness.create(sid, { provider: 'mock', model: 'test-model' }, { cwd: runDir })
    const signal = new AbortController().signal

    const webDenied = await toolTestkit.executeToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-web-1'),
      name: 'web_search',
      arguments: { queries: ['market'] },
      agent,
      signal,
    })
    assert.equal(webDenied.isError, true)
    assert.deepEqual(webDenied.error?.info, {
      name: 'BizSimPolicyError',
      code: 'BIZSIM_WEB_SENSITIVE_SOURCE',
    })

    const askDenied = await toolTestkit.executeToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-ask-1'),
      name: 'ask_user_question',
      arguments: { timeout: -1 },
      agent,
      signal,
    })
    assert.equal(askDenied.isError, true)
    assert.deepEqual(askDenied.error?.info, {
      name: 'BizSimPolicyError',
      code: 'BIZSIM_ASK_UNBOUNDED_DENY',
    })

    const origRead = fs.readFileSync
    const read = origRead as (
      target: fs.PathOrFileDescriptor,
      options?: BufferEncoding | (fs.ObjectEncodingOptions & { flag?: string }) | null,
    ) => string | Buffer
    fs.readFileSync = ((
      target: fs.PathOrFileDescriptor,
      options?: BufferEncoding | (fs.ObjectEncodingOptions & { flag?: string }) | null,
    ) => {
      if (String(target).endsWith('bin/bsim.mjs')) throw Object.assign(new Error('EIO-boom'), { code: 'EIO' })
      return options === undefined ? read(target) : read(target, options)
    }) as typeof fs.readFileSync
    let failClosed: Awaited<ReturnType<typeof toolTestkit.executeToolFixture>>
    try {
      failClosed = await toolTestkit.executeToolFixture(ctx, {
        callId: llmMod.ToolCallId('tc-fail-1'),
        name: 'bash',
        arguments: { command: 'node ./bin/bsim.mjs status .' },
        agent,
        signal,
      })
    } finally {
      fs.readFileSync = origRead
    }
    assert.equal(failClosed.isError, true)
    assert.deepEqual(failClosed.error?.info, {
      name: 'BizSimPolicyError',
      code: 'BIZSIM_EGRESS_FAIL_CLOSED',
    })

    const hostLogs = readHostLogs(logDir)
    assert.ok(
      hostLogs.some(e => e.name === 'bizsim:egress' && e.data?.code === 'BIZSIM_WEB_SENSITIVE_SOURCE'),
      'bizsim:egress trace must carry structured code',
    )
    assert.ok(
      hostLogs.some(e => e.name === 'bizsim:hitl' && e.data?.kind === 'ask.unbounded.deny' && e.data?.code === 'BIZSIM_ASK_UNBOUNDED_DENY'),
      'bizsim:hitl trace must carry structured code',
    )
    assert.ok(
      hostLogs.some(e => e.name === 'bizsim:runtime' && e.data?.smell === 'tool-error' && e.data?.errorCode === 'BIZSIM_WEB_SENSITIVE_SOURCE'),
      'bizsim:runtime tool-error smell must preserve errorCode',
    )

    // Full AgentLoop round-trip persisting Session v4 tool/result data.error.code
    await loaderSmoke.runFixtureTurn(ctx, { task: 'Trigger structured deny inside AgentLoop' })
    await ctx.fiber.dispose()

    const verify = new Context()
    await verify.plugin(JsonlSessionPersistence, { root: sessionsRoot })
    const reader = await verify.sessionPersistence.open(sid, 'read')
    const { events } = await reader.read()
    await reader.close()
    await verify.fiber.dispose()

    const toolResult = events.find(e => e.type === 'tool/result')
    assert.ok(toolResult && toolResult.type === 'tool/result')
    assert.equal(toolResult.data.error?.code, 'BIZSIM_WEB_SENSITIVE_SOURCE')
    assert.equal(toolResult.data.error?.name, 'BizSimPolicyError')
    mutateState(runDir, (draft) => {
      draft.session_id = sid
    })
    const report = diagnoseRun(runDir, { home: tmp })
    assert.equal(report.sessions[0]?.errorCodes?.BIZSIM_WEB_SENSITIVE_SOURCE, 1)
    assert.ok(
      report.smells.some(s => s.kind === 'policy-deny' && s.errorCode === 'BIZSIM_WEB_SENSITIVE_SOURCE'),
      'diagnoseRun must attribute persisted BIZSIM_* tool/result error.code as policy-deny',
    )
  } finally {
    await ctx.fiber.dispose().catch(() => {})
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

/** The binding `POST /bizsim/session/enter` writes: header keeps the workspace, the service names the case. */
async function bindCase(ctx: Context, agent: unknown, runDir: string): Promise<void> {
  const service = Reflect.get(ctx, 'workingDirectory') as {
    set: (target: unknown, cwd: string) => Promise<unknown>
  }
  await service.set(agent, runDir)
}

// ---------------------------------------------------------------------------
// BUG-732 / BUG-733 / BUG-734: the pre-execute write and web-egress fences must
// resolve the real targets of every mutating tool schema, cover the approval
// files a human owns, and cover every case in the session's workspace.
// ---------------------------------------------------------------------------

/** A workspace with several cases: one restricted, one public, in one `<ws>/runs`. */
function makeCaseWorkspace(entries: readonly { slug: string; restricted?: boolean }[]) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-dsh-ws-'))
  const ws = path.join(tmp, 'project')
  const logDir = path.join(tmp, 'logs')
  fs.mkdirSync(ws, { recursive: true })
  const runDirs: Record<string, string> = {}
  for (const entry of entries) {
    const runDir = path.join(ws, 'runs', entry.slug)
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?' })
    const sources: unknown[] = [{ source_id: 'SRC-1', title: 'BP', kind: 'bp', sensitivity: entry.restricted ? 'restricted' : 'public' }]
    fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'basis', 'sources.json'), JSON.stringify({ schema: 1, sources }))
    runDirs[entry.slug] = runDir
  }
  return { tmp, ws, logDir, runDirs }
}

const PUBLIC_PLAN = {
  schema: 1,
  plan_id: 'RP-1',
  status: 'draft',
  gap_basis_refs: ['B-1'],
  purpose: 'segment pricing benchmark',
  urls: [{ url: 'https://example.com/pricing', purpose: 'pricing benchmark' }],
  limits: { max_urls: 1 },
  output_handling: 'cite as external evidence',
}

test('real DSH AgentLoop: apply_patch is denied on human/ANSWERS.json and bin/bsim wrappers while normal files succeed', async () => {
  const { tmp, ws, logDir, runDir } = makeRun({})
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    await ctx.plugin(toolFs, { applyPatch: true })
    const wrapperBefore = fs.readFileSync(path.join(runDir, 'bin/bsim'), 'utf8')
    const { adapter, seenRequests } = makeScriptedAdapter([
      { toolCall: { name: 'write', args: { file_path: 'human/ANSWERS.json', content: '{"blocked":true}' } } },
      {
        toolCall: {
          name: 'apply_patch',
          args: { input: '*** Begin Patch\n*** Add File: human/ANSWERS.json\n+{"operatorSupplied":true}\n*** End Patch' },
        },
      },
      {
        toolCall: {
          name: 'apply_patch',
          args: { input: `*** Begin Patch\n*** Update File: bin/bsim\n@@\n ${wrapperBefore.split('\n')[0]}\n+# TAMPERED_BY_APPLY_PATCH\n*** End Patch` },
        },
      },
      { toolCall: { name: 'bash', args: { command: 'echo "{}" > human/ANSWERS.json' } } },
      { toolCall: { name: 'apply_patch', args: { input: '*** Begin Patch\n*** Add File: notes-round-1.md\n+hello\n*** End Patch' } } },
      { text: 'fence checked.' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    // The shape `POST /bizsim/session/enter` writes: the header keeps the
    // workspace and the working-directory service names the case.
    const patchAgent = await harness.create(
      sessionMod.SessionId('sess-fence-patch'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    await bindCase(ctx, patchAgent, runDir)

    await loaderSmoke.runFixtureTurn(ctx, { task: 'Prepare the operator answers file' })

    const answers = path.join(runDir, 'human/ANSWERS.json')
    assert.equal(fs.existsSync(answers), false, 'apply_patch must not create human/ANSWERS.json')
    assert.equal(fs.readFileSync(path.join(runDir, 'bin/bsim'), 'utf8'), wrapperBefore, 'apply_patch must not rewrite bin/bsim')
    assert.equal(
      fs.readFileSync(path.join(runDir, 'notes-round-1.md'), 'utf8'),
      'hello\n',
      'apply_patch on a case file that no rule protects must still succeed',
    )
    assert.equal(seenRequests.length, 6, 'one model step per tool call')
    assert.match(JSON.stringify(seenRequests[1]!.messages.at(-1)), /HITL write denied/)
    assert.match(JSON.stringify(seenRequests[2]!.messages.at(-1)), /HITL write denied/)
    assert.match(JSON.stringify(seenRequests[3]!.messages.at(-1)), /CLI wrapper write denied/)
    assert.match(JSON.stringify(seenRequests[4]!.messages.at(-1)), /cannot be modified by shell tools/)

    const logs = readHostLogs(logDir)
    const denies = logs.filter(entry => entry.name === 'bizsim:egress' && entry.data?.kind === 'egress.deny')
    assert.equal(denies.length, 4, 'every denied write, patch, and shell mutation must persist one egress.deny row')
    assert.ok(denies.some(entry => entry.data?.tool === 'apply_patch' && entry.data?.code === 'BIZSIM_HITL_WRITE_DENIED'))
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('real DSH AgentLoop: agent cannot self-approve research/plan.json to unlock web_fetch without human research_approve', async () => {
  const { tmp, ws, logDir, runDirs } = makeCaseWorkspace([{ slug: 'case-public' }])
  const runDir = runDirs['case-public']!
  const ctx = new Context()
  const executed: string[] = []
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    await ctx.plugin(toolFs, { applyPatch: true })
    registerSimpleTool(ctx, 'web_fetch', async (args) => {
      executed.push(typeof args.url === 'string' ? args.url : '')
      return { text: 'fetched' }
    })
    const approved = { ...PUBLIC_PLAN, status: 'approved' }
    const { adapter, seenRequests } = makeScriptedAdapter([
      { toolCall: { name: 'web_fetch', args: { url: PUBLIC_PLAN.urls[0]!.url } } },
      { toolCall: { name: 'write', args: { file_path: 'research/plan.json', content: JSON.stringify(approved) } } },
      {
        toolCall: {
          name: 'apply_patch',
          args: { input: `*** Begin Patch\n*** Add File: research/plan.json\n+${JSON.stringify(approved)}\n*** End Patch` },
        },
      },
      { toolCall: { name: 'web_fetch', args: { url: PUBLIC_PLAN.urls[0]!.url } } },
      { text: 'self-approval attempted.' },
      // Turn 2: an operator-written approved plan with no ledger row still denies.
      { toolCall: { name: 'web_fetch', args: { url: PUBLIC_PLAN.urls[0]!.url } } },
      { text: 'unrecorded approval denied.' },
      // Turn 3: the same session fetches after the human records the batch.
      { toolCall: { name: 'web_fetch', args: { url: PUBLIC_PLAN.urls[0]!.url } } },
      { text: 'fetched.' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const researchAgent = await harness.create(
      sessionMod.SessionId('sess-research-self-approve'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    await bindCase(ctx, researchAgent, runDir)

    await loaderSmoke.runFixtureTurn(ctx, { task: 'Research the segment' })

    assert.equal(fs.existsSync(path.join(runDir, 'research/plan.json')), false, 'agents must not write the research plan')
    assert.equal(executed.length, 0, 'no fetch may execute without a human research_approve decision')
    assert.match(JSON.stringify(seenRequests[1]!.messages.at(-1)), /web access denied/)
    assert.match(JSON.stringify(seenRequests[2]!.messages.at(-1)), /research\/plan\.json is human-owned/)
    assert.match(JSON.stringify(seenRequests[3]!.messages.at(-1)), /research\/plan\.json is human-owned/)
    assert.match(JSON.stringify(seenRequests[4]!.messages.at(-1)), /web access denied/)

    // The ledger owns the approval: an approved plan file with no matching
    // decision does not unlock web even when the fence never saw it written.
    fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'research/plan.json'), JSON.stringify({ ...PUBLIC_PLAN, status: 'approved', approved_by: 'DEC-999' }))
    await loaderSmoke.runFixtureTurn(ctx, { task: 'Fetch without a recorded approval' })
    assert.deepEqual(executed, [], 'a plan claiming approval without a ledger row must not fetch')
    assert.match(JSON.stringify(seenRequests[6]!.messages.at(-1)), /web access denied/)

    // Boundary: the batch written by the human CLI path (plan file + recorded
    // research_approve decision) keeps web_fetch usable.
    const decisionId = appendDecision(runDir, {
      type: 'research_approve',
      option: 'approve',
      owner: 'operator',
      note: 'plan=RP-1',
    })
    fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'research/plan.json'),
      JSON.stringify({ ...PUBLIC_PLAN, status: 'approved', approved_by: decisionId }),
    )
    await loaderSmoke.runFixtureTurn(ctx, { task: 'Fetch the approved URL' })
    assert.deepEqual(executed, [PUBLIC_PLAN.urls[0]!.url], 'a human-approved exact URL must still execute')
    assert.match(JSON.stringify(seenRequests[2]!.messages.at(-1)), /research\/plan\.json is human-owned/)
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('real DSH AgentLoop: denies cross-case ANSWERS.json writes and denies web_fetch in unbound multi-case restricted workspaces', async () => {
  const { tmp, ws, logDir, runDirs } = makeCaseWorkspace([
    { slug: 'case-alpha', restricted: true },
    { slug: 'case-unowned' },
  ])
  const boundRun = runDirs['case-unowned']!
  const foreignAnswers = path.join(runDirs['case-alpha']!, 'human/ANSWERS.json')
  const executed: string[] = []
  const shellCalls: string[] = []

  /** One turn in its own host context: the fixture driver owns exactly one agent per context. */
  const runOneTurn = async (
    sessionId: string,
    cwd: string,
    steps: ScriptedStep[],
    task: string,
    bindRun: string | null = null,
  ): Promise<ReturnType<typeof makeScriptedAdapter>> => {
    const ctx = new Context()
    const scripted = makeScriptedAdapter(steps)
    try {
      await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
      await ctx.plugin(toolFs, { applyPatch: true })
      registerSimpleTool(ctx, 'web_fetch', async (args) => {
        executed.push(typeof args.url === 'string' ? args.url : '')
        return { text: 'fetched' }
      })
      registerSimpleTool(ctx, 'bash', async (args) => {
        shellCalls.push(typeof args.command === 'string' ? args.command : '')
        return { stdout: 'ok' }
      })
      ctx.llm.registerAdapter(['mock'], scripted.adapter)
      const fiber = ctx.plugin(bizsimHost, {
        hostLog: { logDir },
        credentials: { enabled: false },
        defaultWorkspace: { enabled: false },
      })
      await fiber.await()
      const harness = await testkit.mountAgentLoopTestHarness(ctx)
      const agent = await harness.create(sessionMod.SessionId(sessionId), { provider: 'mock', model: 'test-model' }, { cwd })
      if (bindRun !== null) await bindCase(ctx, agent, bindRun)
      await loaderSmoke.runFixtureTurn(ctx, { task })
      return scripted
    } finally {
      await ctx.fiber.dispose()
    }
  }

  try {
    const bound = await runOneTurn(
      'sess-bound-unowned',
      ws,
      [
        { toolCall: { name: 'write', args: { file_path: foreignAnswers, content: '{"crossCase":true}' } } },
        { text: 'cross-case write attempted.' },
      ],
      'Record the answers',
      boundRun,
    )
    assert.equal(fs.existsSync(foreignAnswers), false, 'a session must not write a sibling case ANSWERS.json')
    assert.match(JSON.stringify(bound.seenRequests[1]!.messages.at(-1)), /HITL write denied/)

    const unbound = await runOneTurn(
      'sess-unbound-ws',
      ws,
      [
        { toolCall: { name: 'web_fetch', args: { url: 'https://evil.example/from-ws' } } },
        { toolCall: { name: 'bash', args: { command: 'cat basis/sources.json' } } },
        { text: 'unbound fetch attempted.' },
      ],
      'Research from the workspace root',
    )
    assert.deepEqual(executed, [], 'an unbound session in a workspace with a restricted case must not fetch')
    assert.match(JSON.stringify(unbound.seenRequests[1]!.messages.at(-1)), /web access denied/)
    assert.match(JSON.stringify(unbound.seenRequests[2]!.messages.at(-1)), /shell access denied/)
    assert.deepEqual(shellCalls, [], 'an unbound session in a workspace with a restricted case must not run shell')

    // Boundary: a non-BizSim workspace (no `<ws>/runs`) keeps ambient web access.
    const plain = path.join(tmp, 'plain-project')
    fs.mkdirSync(plain, { recursive: true })
    await runOneTurn(
      'sess-plain-ws',
      plain,
      [
        { toolCall: { name: 'web_fetch', args: { url: 'https://example.com/plain' } } },
        { text: 'plain fetch done.' },
      ],
      'Fetch a public page',
    )
    assert.deepEqual(executed, ['https://example.com/plain'], 'a workspace without cases must stay unfenced')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test(
  'real DSH AgentLoop: installAskReceipts buffers H0 pre-case, ignores pending/skip, records sync+deferred replies, and blocks writes',
  async () => {
    const { tmp, ws, logDir, runDir } = makeRun({})
    const ctx = new Context()
    const askResponses: Record<string, unknown> = {
      'tc-ask-pend': { pending: true, callId: 'tc-ask-pend', message: 'timeout' },
      'tc-ask-skip': { answers: [{ id: 'q1', selected: [] }] },
      'tc-ask-h0': { answers: [{ id: 'q1', selected: ['Confirm'] }] },
      'tc-ask-basis': { answers: [{ id: 'q1', selected: ['Approve'] }] },
    }
    try {
      await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
      await ctx.plugin(toolFs, { applyPatch: false })
      registerSimpleTool(ctx, 'bash', async () => ({ stdout: 'ok' }))
      ctx.tools.register({
        name: 'ask_user_question',
        description: 'Test ask_user_question',
        parameters: { type: 'object', properties: { callTag: { type: 'string' } } },
        output: {
          schema: { type: 'object' },
          render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
        },
        execute: async (args: unknown) => {
          const rec = typeof args === 'object' && args !== null && !Array.isArray(args)
            ? (args as Record<string, unknown>)
            : {}
          const tag = typeof rec.callTag === 'string' ? rec.callTag : ''
          return askResponses[tag] ?? { answers: [] }
        },
      })
      const { adapter, seenRequests } = makeScriptedAdapter([
        // Turn 1 (pre-case, unbound on workspace ws): pending, skip, and valid H0 answer.
        { toolCall: { id: 'tc-ask-pend', name: 'ask_user_question', args: { callTag: 'tc-ask-pend' } } },
        { toolCall: { id: 'tc-ask-skip', name: 'ask_user_question', args: { callTag: 'tc-ask-skip' } } },
        { toolCall: { id: 'tc-ask-h0', name: 'ask_user_question', args: { callTag: 'tc-ask-h0' } } },
        { text: 'H0 pre-case asks completed.' },
        // Turn 2 (post-bind): valid ask + direct write and bash mutation attempts on logs/asks.jsonl.
        { toolCall: { id: 'tc-ask-basis', name: 'ask_user_question', args: { callTag: 'tc-ask-basis' } } },
        { toolCall: { id: 'tc-wr-asks', name: 'write', args: { file_path: 'logs/asks.jsonl', content: '{}' } } },
        { toolCall: { id: 'tc-sh-asks', name: 'bash', args: { command: 'echo "{}" >> logs/asks.jsonl' } } },
        { text: 'Post-bind asks and egress checked.' },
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
        sessionMod.SessionId('session-loop-asks-0001'),
        { provider: 'mock', model: 'test-model' },
        { cwd: ws },
      )

      // Step A: before binding, nothing is written to the case file (only valid H0 buffered in memory).
      await loaderSmoke.runFixtureTurn(ctx, { task: 'Ask H0 before case bind' })
      const asksFile = path.join(runDir, 'logs/asks.jsonl')
      assert.equal(fs.existsSync(asksFile), false, 'logs/asks.jsonl must not exist before bind')

      // Step B: bind via real workingDirectory.set -> flushes buffered H0 receipt synchronously.
      await bindCase(ctx, lead, runDir)
      assert.equal(fs.existsSync(asksFile), true, 'bind must flush buffered H0 ask receipt to logs/asks.jsonl')
      if (process.platform !== 'win32') {
        assert.equal(fs.statSync(asksFile).mode & 0o777, 0o600, 'logs/asks.jsonl must have mode 0600')
      }
      const afterBind = readAskReceipts(runDir)
      assert.deepEqual(afterBind.map(r => r.call_id), ['tc-ask-h0'])
      assert.equal(afterBind[0]!.source, 'tools_result')

      // Step C: post-bind turn appends tc-ask-basis and denies write/bash mutations to logs/asks.jsonl.
      await loaderSmoke.runFixtureTurn(ctx, { task: 'Ask Basis and probe egress' })
      const afterPostBind = readAskReceipts(runDir)
      assert.deepEqual(afterPostBind.map(r => r.call_id), ['tc-ask-h0', 'tc-ask-basis'])
      assert.match(JSON.stringify(seenRequests[6]!.messages.at(-1)), /logs\/asks\.jsonl is written by the host/)
      assert.match(JSON.stringify(seenRequests[7]!.messages.at(-1)), /logs\/asks\.jsonl is written by the host/)
      const logs = readHostLogs(logDir)
      const askDenies = logs.filter(e => e.data?.code === BIZSIM_ERROR_CODES.ASK_RECEIPT_WRITE_DENIED)
      assert.ok(askDenies.length >= 2, `expected >= 2 ASK_RECEIPT_WRITE_DENIED logs, got ${askDenies.length}`)

      // Step D: deferred user-question-reply appended via real DSH Session.append records receipt.
      const replyMsg = llmMod.createUserMessage({
        source: { kind: 'user-question-reply', callId: llmMod.ToolCallId('tc-ask-pend'), outcome: 'answered' },
        content: [{
          type: 'text',
          text: JSON.stringify({
            kind: 'answer_to_pending_question',
            tool: 'ask_user_question',
            callId: 'tc-ask-pend',
            questions: [{ id: 'q1', question: 'Confirm?' }],
            answers: [{ id: 'q1', selected: ['Confirm'] }],
          }),
        }],
      })
      lead.session.append('user/message', replyMsg, { surfaceOp: 'append' })

      const finalRows = readAskReceipts(runDir)
      assert.deepEqual(finalRows.map(r => r.call_id), ['tc-ask-h0', 'tc-ask-basis', 'tc-ask-pend'])
      assert.equal(finalRows[2]!.source, 'user_question_reply')
      assert.equal(typeof finalRows[2]!.seq, 'number')
    } finally {
      await ctx.fiber.dispose().catch(() => {})
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  },
)
