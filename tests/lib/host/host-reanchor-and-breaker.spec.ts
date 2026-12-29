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
import * as bizsimHost from '../../../packages/bizsim-pack/src/index.ts'
import { installCaseAnchor, renderCaseAnchor } from '../../../packages/bizsim-pack/src/host/case-anchor.ts'
import {
  createRetryBreakerTracker,
  installRetryCircuitBreaker,
  installRetryCircuitBreakerObserver,
  readGateStreakHint,
} from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import {
  BIZSIM_ALL_HOST_TOOL_NAMES,
  BIZSIM_HOST_TOOL_READONLY,
  isReadOnlyBizSimHostTool,
} from '../../../packages/bizsim-pack/src/host/typed-tools.ts'
import { enterSession } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { BIZSIM_ERROR_CODES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { BP } from '../../helpers/paths.ts'
import { confirmFrame } from '../../helpers/run.ts'

interface PromptAssembleResultLike {
  readonly sections: readonly { readonly name: string; readonly text: string }[]
  readonly contexts: readonly { readonly name: string; readonly text: string }[]
}

interface SystemPromptServiceLike {
  readonly section: (def: { readonly name: string; readonly order: number; readonly text: string }) => () => void
  readonly assemble: (context?: Record<string, unknown>) => Promise<PromptAssembleResultLike>
}

interface WorkingDirectoryServiceLike {
  readonly set: (target: unknown, cwd: string) => Promise<unknown>
}

interface ObservedResultRecord {
  readonly name: string
  readonly isError: boolean
  readonly frozen: boolean
}

function makeScriptedAdapter(steps: readonly { readonly text: string }[]) {
  let idx = 0
  const seenRequests: llmMod.GenerateOptions[] = []
  class ScriptedAdapter extends llmMod.LlmAdapter {
    async *stream(options: llmMod.GenerateOptions): AsyncGenerator<llmMod.StreamChunk> {
      seenRequests.push(options)
      const step = steps[idx] ?? { text: 'ok' }
      idx += 1
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'block-end', index: 0, block: { type: 'text', text: step.text } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  return { adapter: new ScriptedAdapter(), seenRequests }
}

function seedHostCase({ restricted = true }: { readonly restricted?: boolean } = {}) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-reanchor-breaker-')))
  const ws = path.join(tmp, 'workspace')
  const logDir = path.join(tmp, 'logs')
  const runDir = path.join(ws, 'runs', 'case-anchor')
  fs.mkdirSync(ws, { recursive: true })
  initRun({ runDir, bpPath: BP, runType: 'decision_review', question: 'Launch European SKU?' })
  confirmFrame(runDir)
  fs.mkdirSync(path.join(runDir, 'work'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'basis', 'sources.json'),
    JSON.stringify({
      schema: 1,
      sources: [{ source_id: 'SRC-1', title: 'BP', kind: 'bp', sensitivity: restricted ? 'restricted' : 'public' }],
    }),
    'utf8',
  )
  return { tmp, ws, logDir, runDir }
}

function lastRuntimeContextText(req: llmMod.GenerateOptions): string {
  const texts: string[] = []
  for (const msg of req.messages) {
    if (msg.role !== 'user') continue
    for (const block of msg.content) {
      if (block.type === 'text' && block.text.includes('[BizSim Case Anchor]')) {
        texts.push(block.text)
      }
    }
  }
  return texts.at(-1) ?? ''
}

test('DSH-native Lead case anchor tracks advance and compaction without mutating static sections or subagents', async () => {
  const { tmp, ws, logDir, runDir } = seedHostCase()
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })

    const sysPrompt = Reflect.get(ctx, 'systemPrompt') as SystemPromptServiceLike
    const wd = Reflect.get(ctx, 'workingDirectory') as WorkingDirectoryServiceLike
    sysPrompt.section({ name: 'test:static-lead', order: 10, text: 'Static Lead instructions must stay identical.' })

    const presetBySession = new Map<string, string>()
    ctx.provide('agentPresets', {
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session?.header?.id ?? ''),
    })

    const { adapter, seenRequests } = makeScriptedAdapter([
      { text: 'turn-1-ok' },
      { text: 'turn-2-compacted-ok' },
      { text: 'turn-3-advanced-ok' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)

    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const recordedEvents: sessionMod.SessionEvent[] = []
    ctx.on('session/event', (_session, event) => {
      recordedEvents.push(event)
    })
    const lead = await harness.create(
      sessionMod.SessionId('sess-lead-anchor'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    presetBySession.set(lead.session.header.id, 'lead')
    await wd.set(lead, ws)

    const modelSelection = { provider: 'mock', model: 'test-model' }

    // Unbound Lead receives empty context; static sections captured as baseline.
    const unboundAssembly = await sysPrompt.assemble({ scope: lead, agent: lead, modelSelection })
    assert.equal(unboundAssembly.contexts.find(entry => entry.name === 'bizsim:case-anchor')?.text ?? '', '')

    // Explicitly bind Lead to active case.
    const bound = await enterSession(ctx, { sessionId: lead.session.header.id, run: runDir, mode: 'bind', workspace: ws })
    assert.equal(bound.error, undefined)

    const initialAssembly = await sysPrompt.assemble({ scope: lead, agent: lead, modelSelection })
    const initialAnchor = initialAssembly.contexts.find(entry => entry.name === 'bizsim:case-anchor')
    assert.ok(initialAnchor, 'bound Lead must receive bizsim:case-anchor context')
    assert.ok(Buffer.byteLength(initialAnchor.text, 'utf8') <= 250, `anchor must stay <= 250 B, got ${Buffer.byteLength(initialAnchor.text, 'utf8')}`)
    assert.match(initialAnchor.text, /^\[BizSim Case Anchor\] /)
    assert.match(initialAnchor.text, /phase=intake/)
    assert.match(initialAnchor.text, /decision=DEC-001/)
    assert.match(initialAnchor.text, /CURRENT\.md/)

    // Turn 1: real AgentLoop emits initial runtime-context snapshot.
    await loaderSmoke.runFixtureTurn(ctx, { task: 'Turn 1 inspect' })
    const turn1Anchor = lastRuntimeContextText(seenRequests[0]!)
    assert.match(turn1Anchor, /\[BizSim Case Anchor\] .*phase=intake/)

    // Replace the retained runtime-context node (simulating DSH compaction summary) and run Turn 2 without state changes.
    const isRuntimeContextSource = (source: { readonly kind?: string } | undefined): boolean =>
      source?.kind === 'runtime-context'
    const retainedEvent = recordedEvents.find(
      event => event.type === 'user/message' && isRuntimeContextSource(event.data.source),
    )
    assert.ok(retainedEvent, 'Turn 1 must retain a runtime-context user/message in session log')
    lead.session.append(
      'user/message',
      llmMod.createUserMessage({
        content: [{ type: 'text', text: '[Compacted conversation summary]' }],
        source: { kind: 'user' },
      }),
      {
        surfaceOp: { op: 'replace', startSeq: retainedEvent.seq, endSeq: retainedEvent.seq },
        sourceEventSeqs: [retainedEvent.seq],
      },
    )

    await loaderSmoke.runFixtureTurn(ctx, { task: 'Turn 2 after compaction' })
    const turn2Anchor = lastRuntimeContextText(seenRequests[1]!)
    assert.match(turn2Anchor, /\[BizSim Case Anchor\] .*phase=intake/, 'compaction replacement must re-inject case anchor automatically')

    // Advance case externally (simulating `bsim advance`), then run Turn 3.
    mutateState(runDir, (draft) => {
      draft.phase = 'simulated'
      draft.iteration = 2
    })
    await loaderSmoke.runFixtureTurn(ctx, { task: 'Turn 3 after bsim advance' })
    const turn3Anchor = lastRuntimeContextText(seenRequests[2]!)
    assert.match(turn3Anchor, /phase=simulated/)
    assert.match(turn3Anchor, /iter=2/)

    const afterAssembly = await sysPrompt.assemble({ scope: lead, agent: lead, modelSelection })
    assert.deepEqual(afterAssembly.sections, initialAssembly.sections, 'static systemPrompt.sections must never drift')

    // Real subagent session (origin: 'subagent', preset: 'validator') must receive empty anchor.
    const loopSvc = Reflect.get(ctx, 'agentLoop') as {
      createAgent: (ownerCtx: Context, opts: {
        sessionId: sessionMod.SessionId
        agentOptions: { provider: string; model: string }
        meta: { cwd: string; origin: 'subagent'; agentPreset: string }
      }) => Promise<{ agent: typeof lead; dispose: () => Promise<void> }>
    }
    const subHandle = await loopSvc.createAgent(ctx, {
      sessionId: sessionMod.SessionId('sess-validator-anchor'),
      agentOptions: { provider: 'mock', model: 'test-model' },
      meta: { cwd: ws, origin: 'subagent', agentPreset: 'validator' },
    })
    presetBySession.set(subHandle.agent.session.header.id, 'validator')
    await wd.set(subHandle.agent, runDir)
    const subAssembly = await sysPrompt.assemble({
      scope: subHandle.agent,
      agent: subHandle.agent,
      modelSelection,
    })
    assert.equal(subAssembly.contexts.find(entry => entry.name === 'bizsim:case-anchor')?.text ?? '', '')
    await subHandle.dispose()

    await fiber.dispose()
    const afterDispose = await sysPrompt.assemble({ scope: lead, agent: lead, modelSelection })
    assert.equal(afterDispose.contexts.find(entry => entry.name === 'bizsim:case-anchor'), undefined)
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('non-mutating observe+guard retry circuit breaker blocks policy/shell loops without mutating results, spares read, and resets cleanly', async () => {
  const { tmp, ws, logDir, runDir } = seedHostCase({ restricted: true })
  const ctx = new Context()
  const seq = { n: 0 }
  const observedResults: ObservedResultRecord[] = []
  let webExecuted = 0
  let writeExecuted = 0
  let bashExecuted = 0
  let readCallCount = 0
  let bashMode: 'exit2' | 'ok' = 'exit2'
  let readFail = false

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })

    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'web_fetch',
      description: 'Test web_fetch',
      parameters: { url: { type: 'string' } },
      execute: async () => {
        webExecuted += 1
        return [{ type: 'text' as const, text: 'web:ok' }]
      },
    }))
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'write',
      description: 'Test write',
      parameters: { file_path: { type: 'string' }, content: { type: 'string' } },
      execute: async () => {
        writeExecuted += 1
        return [{ type: 'text' as const, text: 'write:ok' }]
      },
    }))
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'read',
      description: 'Test read',
      parameters: { file_path: { type: 'string' } },
      execute: async () => {
        readCallCount += 1
        if (readFail) throw new Error('ENOENT: missing optional file')
        return [{ type: 'text' as const, text: 'BP content' }]
      },
    }))
    ctx.tools.register(toolTestkit.defineContentToolFixture({
      name: 'bash',
      description: 'Test bash',
      parameters: { command: { type: 'string' } },
      execute: async () => {
        bashExecuted += 1
        return bashMode === 'exit2'
          ? [{ type: 'text' as const, text: 'gate check failed\n[exit code: 2]' }]
          : [{ type: 'text' as const, text: 'bash:ok' }]
      },
    }))

    const wd = Reflect.get(ctx, 'workingDirectory') as WorkingDirectoryServiceLike
    const presetBySession = new Map<string, string>()
    ctx.provide('agentPresets', {
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session?.header?.id ?? ''),
    })

    // Observe finalized tool results after bizsimHost mounts (assert non-mutation per R-006).
    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    ctx.on('tools/result', (exec, result) => {
      const eRec = exec as { name?: string }
      const rRec = result as { isError?: boolean }
      observedResults.push({
        name: eRec.name ?? '',
        isError: rRec.isError === true,
        frozen: Object.isFrozen(result),
      })
    })

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const lead = await harness.create(
      sessionMod.SessionId('sess-lead-breaker'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    presetBySession.set(lead.session.header.id, 'lead')
    await wd.set(lead, runDir)

    const exec = async (name: string, args: Record<string, unknown>) => {
      seq.n += 1
      return await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(`tc-brk-${seq.n}`),
        name,
        arguments: args,
        signal: new AbortController().signal,
        agent: lead,
      })
    }

    // 1. Five read failures never trip or get blocked.
    readFail = true
    for (let i = 0; i < 5; i += 1) {
      const r = await exec('read', { file_path: path.join(runDir, `missing-${i}.md`) })
      assert.equal(r.isError, true)
      if (r.isError) assert.notEqual(r.error.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER)
    }
    readFail = false

    // 2. Three consecutive same-code policy denials -> 4th non-readonly write blocked cleanly.
    for (let i = 0; i < 3; i += 1) {
      const denied = await exec('web_fetch', { url: `https://evil-${i}.example` })
      assert.equal(denied.isError, true)
      if (denied.isError) assert.equal(denied.error.info?.code, 'BIZSIM_WEB_SENSITIVE_SOURCE')
    }
    assert.equal(webExecuted, 0)
    const blockedAfterPolicy = await exec('write', { file_path: path.join(runDir, 'work/note.md'), content: 'blocked' })
    assert.equal(blockedAfterPolicy.isError, true)
    if (blockedAfterPolicy.isError) {
      assert.equal(blockedAfterPolicy.error.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER)
    }
    assert.equal(writeExecuted, 0, 'blocked write must not execute tool body')

    // 3. Successful read immediately resets the tripped breaker -> subsequent write succeeds.
    const recoveryRead = await exec('read', { file_path: path.join(runDir, 'basis/sources.json') })
    assert.equal(recoveryRead.isError, false)
    assert.equal(readCallCount, 6)
    const writeAfterRead = await exec('write', { file_path: path.join(runDir, 'work/note.md'), content: 'recovered' })
    assert.equal(writeAfterRead.isError, false)
    assert.equal(writeExecuted, 1)

    // 4. Four varied-arg `bash` non-zero exits on non-check CLI commands (`isError: false` preserved per R-006) -> 5th blocked.
    bashMode = 'exit2'
    const startObs = observedResults.length
    const nonCheckCmds = ['status .', 'digest .', 'calc .', 'pack .']
    for (const args of nonCheckCmds) {
      const res = await exec('bash', { command: `./bin/bsim ${args}` })
      assert.equal(res.isError, false, 'R-006: tools/result must not mutate bash isError to true')
    }
    for (const obs of observedResults.slice(startObs)) {
      assert.equal(obs.name, 'bash')
      assert.equal(obs.isError, false)
      assert.equal(obs.frozen, true)
    }
    assert.equal(bashExecuted, 4)

    const blockedAfterBash = await exec('bash', { command: './bin/bsim status' })
    assert.equal(blockedAfterBash.isError, true)
    if (blockedAfterBash.isError) {
      assert.equal(blockedAfterBash.error.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER)
    }
    assert.equal(bashExecuted, 4, '5th bash attempt must be blocked before executor runs')

    // 5. `read` still allowed even while tripped; testing turn/start resets too.
    lead.session.append('turn/start', { turn: 9 })
    bashMode = 'ok'
    const afterTurnStart = await exec('bash', { command: './bin/bsim status' })
    assert.equal(afterTurnStart.isError, false)
    assert.equal(bashExecuted, 5)

    // 6. Re-trip 4x bash exit2 on non-check commands, then mutate state.json externally -> unblocked immediately.
    bashMode = 'exit2'
    for (const args of nonCheckCmds) {
      await exec('bash', { command: `./bin/bsim ${args}` })
    }
    const blockedBeforeStateChange = await exec('bash', { command: './bin/bsim status' })
    assert.equal(blockedBeforeStateChange.isError, true)
    if (blockedBeforeStateChange.isError) {
      assert.equal(blockedBeforeStateChange.error.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER)
    }

    mutateState(runDir, (draft) => {
      draft.iteration += 1
    })
    bashMode = 'ok'
    const unblockedAfterStateChange = await exec('bash', { command: './bin/bsim status' })
    assert.equal(unblockedAfterStateChange.isError, false)
    assert.equal(bashExecuted, 10)

    // 6b. Disposing a tripped session emits session/disposed and clears its streak.
    const loopSvc = Reflect.get(ctx, 'agentLoop') as {
      createAgent: (ownerCtx: Context, opts: {
        sessionId: sessionMod.SessionId
        agentOptions: { provider: string; model: string }
        meta: { cwd: string }
      }) => Promise<{ agent: typeof lead; dispose: () => Promise<void> }>
    }
    const handle1 = await loopSvc.createAgent(ctx, {
      sessionId: sessionMod.SessionId('sess-lead-disposed'),
      agentOptions: { provider: 'mock', model: 'test-model' },
      meta: { cwd: ws },
    })
    const secondLead = handle1.agent
    presetBySession.set(secondLead.session.header.id, 'lead')
    await wd.set(secondLead, runDir)
    bashMode = 'exit2'
    for (const args of nonCheckCmds) {
      seq.n += 1
      await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(`tc-brk-${seq.n}`),
        name: 'bash',
        arguments: { command: `./bin/bsim ${args}` },
        signal: new AbortController().signal,
        agent: secondLead,
      })
    }
    const disposedBlocked = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId(`tc-brk-${++seq.n}`),
      name: 'bash',
      arguments: { command: './bin/bsim status' },
      signal: new AbortController().signal,
      agent: secondLead,
    })
    assert.equal(disposedBlocked.isError, true)
    await handle1.dispose()

    const handle2 = await loopSvc.createAgent(ctx, {
      sessionId: sessionMod.SessionId('sess-lead-disposed'),
      agentOptions: { provider: 'mock', model: 'test-model' },
      meta: { cwd: ws },
    })
    const recreated = handle2.agent
    presetBySession.set(recreated.session.header.id, 'lead')
    await wd.set(recreated, runDir)
    bashMode = 'ok'
    const recreatedRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId(`tc-brk-${++seq.n}`),
      name: 'bash',
      arguments: { command: './bin/bsim status' },
      signal: new AbortController().signal,
      agent: recreated,
    })
    assert.equal(recreatedRes.isError, false)
    await handle2.dispose()

    // 7. Re-trip and verify fiber.dispose() removes breaker guard completely.
    bashMode = 'exit2'
    for (const args of nonCheckCmds) {
      await exec('bash', { command: `./bin/bsim ${args}` })
    }
    await fiber.dispose()
    bashMode = 'ok'
    const afterDisposeExec = await exec('bash', { command: './bin/bsim status' })
    assert.equal(afterDisposeExec.isError, false)
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('case-anchor UTF-8 truncation, plain-object install, and retry-breaker standalone LRU paths stay safe', () => {
  const { tmp, runDir } = seedHostCase()
  try {
    // Drop optional fields first, then UTF-8 trim safely to <= 250 B on extreme identifiers.
    mutateState(runDir, (draft) => {
      draft.run_id = 'case-' + 'x'.repeat(185)
      draft.active_decision = 'DEC-999'
    })
    const dropOpt = renderCaseAnchor(runDir)
    assert.ok(Buffer.byteLength(dropOpt, 'utf8') <= 250)
    assert.doesNotMatch(dropOpt, /decision=DEC-999/)

    mutateState(runDir, (draft) => {
      draft.run_id = '超'.repeat(120)
    })
    const trimmedUtf8 = renderCaseAnchor(runDir)
    assert.ok(Buffer.byteLength(trimmedUtf8, 'utf8') <= 250)
    assert.ok(trimmedUtf8.startsWith('[BizSim Case Anchor] '))

    // Missing / plain-object contexts do not throw.
    installCaseAnchor(null)()
    let registeredName = ''
    let unsubscribed = false
    const plainSysDispose = installCaseAnchor({
      systemPrompt: {
        context: (entry) => {
          registeredName = entry.name
          return () => { unsubscribed = true }
        },
      },
    })
    assert.equal(registeredName, 'bizsim:case-anchor')
    plainSysDispose()
    assert.equal(unsubscribed, true)

    // Observer missing `.on` safely cleans up; standalone installer wires observer + guard idempotently.
    const tracker = createRetryBreakerTracker()
    installRetryCircuitBreakerObserver({}, tracker)()

    const listeners = new Map<string, (a: unknown, b?: unknown) => void>()
    let guardFn: ((exec: { readonly name: string; readonly agent?: unknown }) => unknown) | null = null
    let guardDisposed = false
    const standaloneDispose = installRetryCircuitBreaker({
      on: (event: string, fn: (a: unknown, b?: unknown) => void) => {
        listeners.set(event, fn)
        return () => { listeners.delete(event) }
      },
      tools: {
        register: () => () => {},
        guard: (fn: (exec: { readonly name: string; readonly agent?: unknown }) => unknown) => {
          guardFn = fn
          return () => { guardDisposed = true }
        },
      },
    } as never)
    assert.ok(listeners.get('tools/result') && guardFn)

    // Trigger > 512 session LRU eviction cleanly.
    for (let i = 0; i < 515; i += 1) {
      listeners.get('tools/result')!({
        name: 'write',
        agent: { session: { header: { id: `sess-lru-${i}` } } },
      }, { isError: true, error: { message: 'disk full' } })
    }
    standaloneDispose()
    standaloneDispose()
    assert.equal(guardDisposed, true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-899 regression
test('read-only bizsim_check and bizsim_calc preview stay exempt while the breaker is tripped', () => {
  type BreakerGuardExec = { readonly name: string; readonly agent?: unknown; readonly arguments?: unknown }
  const listeners = new Map<string, (a: unknown, b?: unknown) => void>()
  let guardFn: ((exec: BreakerGuardExec) => unknown) | null = null
  const dispose = installRetryCircuitBreaker({
    on: (event: string, fn: (a: unknown, b?: unknown) => void) => {
      listeners.set(event, fn)
      return () => { listeners.delete(event) }
    },
    tools: {
      register: () => () => {},
      guard: (fn: (exec: BreakerGuardExec) => unknown) => {
        guardFn = fn
        return () => {}
      },
    },
  } as never)
  try {
    const agent = { session: { header: { id: 'session-readonly-exempt-1', cwd: '/tmp/does-not-exist-workspace' } } }
    const exec = (name: string, args: Record<string, unknown> = {}) => ({ name, agent, arguments: args })
    for (let i = 0; i < 3; i += 1) {
      listeners.get('tools/result')!(exec('write', { file_path: '/x' }), {
        isError: true,
        error: { message: 'denied', info: { code: 'BIZSIM_FEEDBACK_WRITE_DENIED' } },
      })
    }

    assert.ok(guardFn, 'the breaker guard must be registered')
    const guard = guardFn as (exec: BreakerGuardExec) => unknown
    assert.equal(guard(exec('bizsim_check', { gate: 'structure' })), undefined, 'bizsim_check is read-only')
    assert.equal(guard(exec('bizsim_calc', { write: false, explain_ref: 'margin' })), undefined, 'write:false preview is read-only')
    assert.equal(guard(exec('bizsim_calc', { explain_ref: 'margin' })), undefined, 'the default calc preview is read-only')
    const blockedWrite = guard(exec('bizsim_calc', { write: true })) as
      { readonly info?: { readonly code?: string } } | undefined
    assert.equal(blockedWrite?.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER, 'write:true must stay blocked while tripped')
  } finally {
    dispose()
  }
})

test('BIZSIM_HOST_TOOL_READONLY exhaustively covers every registered host tool name and ignores prototype keys', () => {
  const expectedNames = [...BIZSIM_ALL_HOST_TOOL_NAMES].sort()
  assert.deepEqual(Object.keys(BIZSIM_HOST_TOOL_READONLY).sort(), expectedNames)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_state', {}), true)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_check', { gate: 'structure' }), true)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_calc', {}), true)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_calc', { write: false }), true)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_calc', { write: true }), false)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_enter_case', { run: '/ws/runs/case-a' }), false)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_methods', { action: 'list' }), true)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_methods', { action: 'describe', method: 'funnel-cohort' }), true)
  assert.equal(isReadOnlyBizSimHostTool('bizsim_case', { action: 'method_set', method: 'funnel-cohort' }), false)
  assert.equal(isReadOnlyBizSimHostTool('toString', {}), false)
  assert.equal(isReadOnlyBizSimHostTool('__proto__', {}), false)
  assert.equal(isReadOnlyBizSimHostTool('write', {}), false)
})

test('dual-track gateStreak resists interleaved edits, trips on 3 identical or 5 varying failures, and spares read/state/ask', () => {
  type BreakerGuardExec = { readonly name: string; readonly agent?: unknown; readonly arguments?: unknown }
  const listeners = new Map<string, (a: unknown, b?: unknown) => void>()
  let guardFn: ((exec: BreakerGuardExec) => {
    readonly info?: { readonly code?: string }
    readonly reason?: string
  } | undefined) | null = null
  const dispose = installRetryCircuitBreaker({
    on: (event: string, fn: (a: unknown, b?: unknown) => void) => {
      listeners.set(event, fn)
      return () => { listeners.delete(event) }
    },
    tools: {
      register: () => () => {},
      guard: (fn: (exec: BreakerGuardExec) => {
        readonly info?: { readonly code?: string }
        readonly reason?: string
      } | undefined) => {
        guardFn = fn
        return () => {}
      },
    },
  } as never)
  try {
    const agent = { session: { header: { id: 'session-gate-streak-1', cwd: '/tmp/does-not-exist-workspace' } } }
    const exec = (name: string, args: Record<string, unknown> = {}) => ({ name, agent, arguments: args })
    const emit = (name: string, args: Record<string, unknown>, result: unknown) => {
      listeners.get('tools/result')!(exec(name, args), result)
    }
    assert.ok(guardFn, 'guard must be registered')
    const guard = guardFn as (exec: BreakerGuardExec) => {
      readonly info?: { readonly code?: string }
      readonly reason?: string
    } | undefined

    // 1. Interleaved edit/write/read do NOT clear gateStreak; 3rd identical failure trips gate breaker.
    for (let i = 0; i < 3; i += 1) {
      emit('bizsim_check', { gate: 'basis' }, { isError: false, value: { gate: 'basis', ok: false, errors: ['missing B-001'] } })
      if (i < 2) {
        emit('edit', { file_path: 'basis/basis.json' }, { isError: false, content: [{ type: 'text', text: 'edited' }] })
        emit('read', { file_path: 'basis/BASIS.md' }, { isError: false, content: [{ type: 'text', text: 'ok' }] })
        assert.equal(guard(exec('bizsim_check', { gate: 'basis' })), undefined)
      }
    }
    for (const blocked of [
      exec('bizsim_check', { gate: 'basis' }),
      exec('write', { file_path: 'basis/basis.json' }),
      exec('edit', { file_path: 'basis/basis.json' }),
      exec('bash', { command: './bin/bsim check . --gate basis' }),
      exec('bizsim_calc', { write: true }),
    ]) {
      assert.equal(guard(blocked)?.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER, `${blocked.name} must be blocked on gate trip`)
    }
    for (const allowed of [
      exec('read', { file_path: 'basis/BASIS.md' }),
      exec('bizsim_state', {}),
      exec('bizsim_methods', { action: 'list' }),
      exec('ask_user_question', {}),
    ]) {
      assert.equal(guard(allowed), undefined, `${allowed.name} must remain allowed on gate trip`)
    }

    // 2. Reset on turn/start, then test 5 varying errors (3rd warns without blocking, 5th trips).
    listeners.get('session/event')!(agent.session, { type: 'turn/start' })
    for (let i = 1; i <= 4; i += 1) {
      emit('bizsim_check', { gate: 'sources' }, { isError: false, value: { gate: 'sources', ok: false, errors: [`err-${i}`] } })
      assert.equal(guard(exec('write', { file_path: 'basis/sources.json' })), undefined, `varying error ${i} must not block before 5`)
    }
    emit('bizsim_check', { gate: 'sources' }, { isError: false, value: { gate: 'sources', ok: false, errors: ['err-5'] } })
    assert.equal(guard(exec('bizsim_check', { gate: 'sources' }))?.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER)

    // 3. Reset on passing the same gate via bash exit 0, and verify bash bsim check exits stay out of toolStreak.
    listeners.get('session/event')!(agent.session, { type: 'turn/start' })
    for (let i = 1; i <= 2; i += 1) {
      emit('bash', { command: './bin/bsim check . --gate frame' }, {
        isError: false,
        content: [{ type: 'text', text: `frame error ${i}\n[exit code: 2]` }],
      })
    }
    // 2 non-check bash errors should NOT combine with the 2 check errors to trip toolStreak (threshold 4).
    for (let i = 1; i <= 2; i += 1) {
      emit('bash', { command: './bin/bsim status .' }, {
        isError: false,
        content: [{ type: 'text', text: 'status failed\n[exit code: 2]' }],
      })
    }
    assert.equal(guard(exec('write', { file_path: 'frame/GOAL.md' })), undefined, 'check exits must not feed toolStreak')
    // Gate pass clears gateStreak for frame.
    emit('bash', { command: './bin/bsim check . --gate frame' }, {
      isError: false,
      content: [{ type: 'text', text: 'PASS frame' }],
    })
    assert.equal(guard(exec('bizsim_check', { gate: 'frame' })), undefined)
  } finally {
    dispose()
  }
})

test('case-anchor includes lang plus conditional method, blocked, and pending markers within 250 bytes', () => {
  const { tmp, runDir } = seedHostCase()
  try {
    const defaultAnchor = renderCaseAnchor(runDir)
    assert.match(defaultAnchor, /\blang=zh\b/)
    assert.doesNotMatch(defaultAnchor, /\bmethod=/)
    assert.ok(Buffer.byteLength(defaultAnchor, 'utf8') <= 250)

    mutateState(runDir, (draft) => {
      draft.language = 'en'
      draft.simulation = { method: 'multi-period-cashflow', method_version: 1 }
      draft.status = 'blocked'
      draft.phase = 'basis'
      draft.active_decision = null
    })
    const blockedAnchor = renderCaseAnchor(runDir)
    assert.match(blockedAnchor, /\blang=en\b/)
    assert.match(blockedAnchor, /\bmethod=multi-period-cashflow\b/)
    assert.match(blockedAnchor, /\bblocked=1\b/)
    assert.ok(Buffer.byteLength(blockedAnchor, 'utf8') <= 250)

    mutateState(runDir, (draft) => {
      draft.status = 'human_review_needed'
      draft.phase = 'reviewed'
    })
    const pendingAnchor = renderCaseAnchor(runDir)
    assert.match(pendingAnchor, /\bpending=review_route\b/)
    assert.ok(Buffer.byteLength(pendingAnchor, 'utf8') <= 250)

    // Extreme-length slug must trim run_id before dropping method=<id>.
    mutateState(runDir, (draft) => {
      draft.run_id = 'case-' + 'inventory-long-slug-'.repeat(10)
      draft.simulation = { method: 'inventory-working-capital', method_version: 1 }
      draft.status = 'draft_by_agent'
      draft.phase = 'basis'
    })
    const longSlugAnchor = renderCaseAnchor(runDir)
    assert.ok(Buffer.byteLength(longSlugAnchor, 'utf8') <= 250)
    assert.match(longSlugAnchor, /\bmethod=inventory-working-capital\b/)
    assert.match(longSlugAnchor, /read CURRENT\.md$/)

    // Multi-byte UTF-8 extreme slug must also preserve method=<id> cleanly within 250 B.
    mutateState(runDir, (draft) => {
      draft.run_id = '超'.repeat(120)
      draft.simulation = { method: 'inventory-working-capital', method_version: 1 }
    })
    const utf8LongAnchor = renderCaseAnchor(runDir)
    assert.ok(Buffer.byteLength(utf8LongAnchor, 'utf8') <= 250)
    assert.match(utf8LongAnchor, /\bmethod=inventory-working-capital\b/)
    assert.match(utf8LongAnchor, /read CURRENT\.md$/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('readGateStreakHint reports null below window, varying-edit hint at 3/5, and same-error hint on repeats', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-streak-hint-'))
  try {
    const runDir = path.join(tmp, 'ws', 'runs', 'case-streak')
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Streak?' })
    const tracker = createRetryBreakerTracker()
    const listeners: Array<(exec: unknown, result: unknown) => void> = []
    const dispose = installRetryCircuitBreakerObserver({
      get: (name: string) => (name === 'workingDirectory' ? { get: () => runDir } : undefined),
      on: ((event: string, fn: (exec: unknown, result: unknown) => void) => {
        if (event === 'tools/result') listeners.push(fn)
        return () => {}
      }) as never,
    }, tracker)
    const agent = { session: { header: { id: 'session-brk', cwd: runDir } } }
    const emitFail = (errs: string[]) => {
      for (const fn of listeners) {
        fn({ name: 'bizsim_check', agent, arguments: { gate: 'basis' } }, { isError: false, content: [{ type: 'text', text: JSON.stringify({ ok: false, gate: 'basis', errors: errs }) }] })
      }
    }
    try {
      assert.equal(readGateStreakHint(tracker, 'session-brk', 'basis', ['e1']), null)
      emitFail(['e1'])
      emitFail(['e2'])
      assert.match(readGateStreakHint(tracker, 'session-brk', 'basis', ['e3']) ?? '', /3\/5|blind edits/)
      emitFail(['e3'])
      emitFail(['e4'])
      emitFail(['e1'])
      emitFail(['e1'])
      assert.match(readGateStreakHint(tracker, 'session-brk', 'basis', ['e1']) ?? '', /same errors/i)
    } finally {
      dispose()
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
