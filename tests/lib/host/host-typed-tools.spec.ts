import { test, vi } from 'vitest'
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
import type { Agent } from '../../../vendor/dsh/packages/core/agent/lib/types/index.js'
import * as toolsMod from '../../../vendor/dsh/packages/core/tools/lib/types/index.js'
import { AgentPresetRegistry } from '../../../vendor/dsh/packages/preset/agent-preset-registry/lib/types/index.js'
import * as bizsimHost from '../../../packages/bizsim-pack/src/index.ts'
import { BIZSIM_ERROR_CODES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { createBizSimHostService } from '../../../packages/bizsim-pack/src/host/bizsim-service.ts'
import {
  clearHostViewSession,
  enterSession,
  isHostViewSession,
  markHostViewSession,
} from '../../../packages/bizsim-pack/src/host/workspace.ts'
import {
  BIZSIM_HOST_TOOL_READONLY,
  BIZSIM_TYPED_TOOL_NAMES,
  installBizSimTypedTools,
  resolveCallerPreset,
  type HostToolRegistryLike,
} from '../../../packages/bizsim-pack/src/host/typed-tools.ts'
import { calc } from '../../../packages/bizsim-pack/scripts/bsim/commands/calc.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendPresentReceipt, makePresentReceipt } from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { packIdentity } from '../../../packages/bizsim-pack/src/lib/pack-id.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { BP } from '../../helpers/paths.ts'
import {
  confirmFrame,
  syncEvidenceHeaders,
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'

interface TurnStep {
  readonly toolCall?: { readonly id: string; readonly name: string; readonly args: Record<string, unknown> }
  readonly text?: string
}

interface WorkingDirectorySetter {
  set: (target: unknown, cwd: string) => Promise<unknown>
}

function hasWorkingDirectorySetter(value: unknown): value is WorkingDirectorySetter {
  return typeof value === 'object' && value !== null && 'set' in value && typeof value.set === 'function'
}

async function setAgentWorkingDir(ctx: Context, agent: unknown, dir: string): Promise<void> {
  const wd: unknown = Reflect.get(ctx, 'workingDirectory')
  assert.ok(hasWorkingDirectorySetter(wd), 'workingDirectory service must be mounted')
  await wd.set(agent, dir)
}

function toolDefinition(ctx: Context, name: string): toolsMod.ToolDefinition {
  const definition = ctx.tools.get(name)
  assert.ok(definition, `missing unscoped ToolDefinition for ${name}`)
  return definition
}

function makeTurnAdapter(steps: readonly TurnStep[]) {
  let idx = 0
  const seenRequests: llmMod.GenerateOptions[] = []
  class TurnAdapter extends llmMod.LlmAdapter {
    async *stream(options: llmMod.GenerateOptions): AsyncGenerator<llmMod.StreamChunk> {
      seenRequests.push(options)
      const step = steps[idx] ?? { text: 'done' }
      idx += 1
      if (step.toolCall) {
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
      yield { type: 'block-end', index: 0, block: { type: 'text', text: step.text ?? 'ok' } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  return { adapter: new TurnAdapter(), seenRequests }
}

function makeWhatIfRun(): { tmp: string; logDir: string; ws: string; runDir: string } {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-typed-whatif-')))
  const ws = path.join(tmp, 'workspace')
  const logDir = path.join(tmp, 'logs')
  const runDir = path.join(ws, 'runs', 'case-whatif')
  fs.mkdirSync(ws, { recursive: true })
  initRun({ runDir, bpPath: BP, runType: 'decision_review', question: 'Launch European SKU?' })
  confirmFrame(runDir)
  writeBasis(runDir, [
    ['B-001', 'bp_number', 'SRC-1', 'number', '600', 'EUR', 'opening', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
    ['B-002', 'assumption', 'SRC-1', 'number', '100', 'EUR/month', 'burn', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
  ])
  writeScenarios(runDir)
  // Fix runway model inputs to B-001/B-002 and mark stale output so write=false vs write=true is directly observable.
  fs.writeFileSync(
    path.join(runDir, 'scenarios/model.json'),
    `${JSON.stringify({
      schema_version: 1,
      drivers: [],
      scenarios: [],
      derived: [{
        metric_id: 'M1',
        formula_ref: 'calc.runway.v1',
        inputs: { cash: 'B-001', monthly_burn: 'B-002' },
        output: 999,
        unit: 'months',
        time_scope: 'month 1-12',
      }],
    }, null, 2)}\n`,
    'utf8',
  )
  return { tmp, logDir, ws, runDir }
}

function makeCashflowRun(): { tmp: string; logDir: string; ws: string; runDir: string } {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-typed-cf-')))
  const ws = path.join(tmp, 'workspace')
  const logDir = path.join(tmp, 'logs')
  const runDir = path.join(ws, 'runs', 'case-cashflow')
  fs.mkdirSync(ws, { recursive: true })
  initRun({
    runDir,
    bpPath: BP,
    runType: 'decision_review',
    question: 'Expand direct or staged?',
    simulationMethod: 'multi-period-cashflow',
  })
  confirmFrame(runDir)
  writeBasis(runDir, [
    ['B-001', 'bp_number', 'SRC-1', 'number', '600000', 'CNY', 'period 0', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
    ['B-002', 'assumption', 'SRC-1', 'number', '150000', 'CNY', 'horizon', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
  ])
  const periods = [1, 2, 3].map(t => ({
    t,
    revenue: 140000 + t * 25000,
    gross_margin: 0.6,
    fixed_opex: 85000,
    variable_spend: 10000,
    capex: t === 1 ? 250000 : 0,
    ar_days: 15,
    ap_days: 10,
  }))
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'scenarios/timeseries.json'),
    `${JSON.stringify({
      schema: 'bizsim-timeseries/1',
      currency: 'CNY',
      period_unit: 'month',
      horizon_periods: 3,
      opening_cash_basis_ref: 'B-001',
      safety_buffer_basis_ref: 'B-002',
      strategies: [
        { id: 'base', label: 'Base Plan', basis_refs: ['B-001', 'B-002'], periods },
        {
          id: 'pilot',
          label: 'Staged Pilot',
          basis_refs: ['B-001', 'B-002'],
          periods: periods.map(p => ({ ...p, revenue: p.revenue - 20000, fixed_opex: 68000, capex: 80000 })),
        },
      ],
    }, null, 2)}\n`,
    'utf8',
  )
  fs.writeFileSync(
    path.join(runDir, 'scenarios/SCENARIOS.md'),
    [
      '# Scenarios',
      '',
      '## Model Mode',
      '',
      '- method: multi-period-cashflow',
      '- artifact: scenarios/timeseries.json',
      '',
      '## Scenario Matrix',
      '',
      '| scenario | outputs | delta | trigger | human_owner |',
      '|---|---|---|---|---|',
      '| base | 3-month direct expansion cash trajectory | baseline | cumulative shortfall <= 150k CNY | founder |',
      '| pilot | 3-month staged pilot cash trajectory | lower fixed opex | repeat rate >= 35% by M2 | cfo |',
      '',
    ].join('\n'),
    'utf8',
  )
  writeAssessment(runDir)
  return { tmp, logDir, ws, runDir }
}

test('upstream DSH AgentPresetRegistry and ToolsService contracts match host typed-tool bindings', () => {
  assert.equal(typeof AgentPresetRegistry.prototype.presetForSession, 'function')
  assert.equal(typeof AgentPresetRegistry.prototype.composedPreset, 'function')
  assert.equal(typeof toolsMod.ToolsService.prototype.register, 'function')
  assert.equal(typeof toolsMod.ToolsService.prototype.guard, 'function')
  assert.deepEqual(Object.keys(bizsimHost).sort(), ['Config', 'apply', 'name'])

  // Fail-closed preset resolution edge checks + no-op dispose when tools service is absent.
  assert.equal(resolveCallerPreset(null, null), null)
  assert.equal(
    resolveCallerPreset(null, { session: { header: { id: 's-sub', origin: 'subagent', agentPreset: 'lead' } } }),
    null,
  )
  assert.equal(
    resolveCallerPreset(
      { agentPresets: { presetForSession: () => 'analyst' } },
      { session: { header: { id: 's-reg', agentPreset: 'lead' } } },
    ),
    'analyst',
  )
  const noopDispose = installBizSimTypedTools({})
  assert.doesNotThrow(() => {
    noopDispose()
    noopDispose()
  })
})

test('typed-tool visibility fails closed when an Agent handle cannot be evaluated', async () => {
  const ctx = new Context()
  let registry: HostToolRegistryLike | undefined
  try {
    ctx.provide('tools', {
      register: () => () => {},
      include: (source: HostToolRegistryLike) => {
        registry = source
        return () => {}
      },
      guard: () => () => {},
    })
    const dispose = installBizSimTypedTools(ctx as never)
    const badAgent = Object.defineProperty({}, 'session', {
      get() {
        throw new Error('malformed Agent handle')
      },
    })
    assert.doesNotThrow(() => {
      ctx.emit('agent/created', { agent: badAgent, source: 'startup' } as never)
    })
    assert.ok(registry, 'the tools service must include the structural visibility registry')
    assert.equal(registry.get('bizsim_calc', badAgent), undefined)
    assert.deepEqual(registry.getAll(badAgent), [])
    dispose()
  } finally {
    await ctx.fiber.dispose()
  }
})

test('bizsim_enter_case moves a Lead into a workspace case and exposes the calculation tools', async () => {
  const { tmp, logDir, ws, runDir } = makeWhatIfRun()
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const leadAgent = await harness.create(
      sessionMod.SessionId('sess-enter-case'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    const before = ctx.tools.getAll(leadAgent).map(definition => definition.name)
    assert.ok(before.includes('bizsim_enter_case'), 'a Lead on a workspace with a case sees the entry tool')
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      assert.equal(before.includes(name), false, `${name} stays hidden before the case is entered`)
    }
    const entered = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-enter-case'),
      name: 'bizsim_enter_case',
      arguments: { run: runDir },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(entered.isError, false)
    if (!entered.isError) {
      const val = entered.value as { run: string; working_directory: string }
      assert.equal(val.run, runDir)
      assert.equal(val.working_directory, runDir)
    }
    const after = ctx.tools.getAll(leadAgent).map(definition => definition.name)
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      assert.ok(after.includes(name), `${name} becomes visible after entering the case`)
    }
    assert.equal(after.includes('bizsim_enter_case'), false, 'the entry tool hides once the case is active')

    const spoofDenial = ctx.tools.checkGuards({
      callId: llmMod.ToolCallId('tc-enter-spoof'),
      rootCallId: llmMod.ToolCallId('tc-enter-spoof'),
      token: 'tok-enter-spoof' as never,
      name: 'bizsim_enter_case',
      arguments: { run: runDir },
      signal: AbortSignal.timeout(5000),
      agent: {
        session: {
          header: { ...leadAgent.session.header, origin: 'subagent', agentPreset: 'lead' },
        },
      } as never,
    })
    assert.equal(spoofDenial?.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('bizsim_enter_case refuses outside, symlinked, and foreign-owned runs and stays hidden from workers and viewers', async () => {
  const { tmp, logDir, ws, runDir } = makeWhatIfRun()
  const ctx = new Context()
  const presetBySession = new Map<string, string>()
  const outsideTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-enter-outside-'))
  const outsideRun = path.join(outsideTmp, 'case-outside')
  initRun({ runDir: outsideRun, bpPath: BP, runType: 'quick_review' })

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', {
      composedPreset: () => undefined,
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session.header?.id ?? '') ?? null,
    })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const signal = AbortSignal.timeout(5000)

    presetBySession.set('sess-enter-refusal-lead', 'lead')
    const leadAgent = await harness.create(
      sessionMod.SessionId('sess-enter-refusal-lead'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    const entryDefinition = toolDefinition(ctx, 'bizsim_enter_case')
    const attemptEntry = async (run: unknown) => toolTestkit.executeDefinitionFixture(ctx, entryDefinition, {
      callId: llmMod.ToolCallId(`tc-enter-refusal-${String(run)}`),
      name: 'bizsim_enter_case',
      arguments: { run },
      signal,
      agent: leadAgent,
    })

    assert.ok(ctx.tools.getAll(leadAgent).some(s => s.name === 'bizsim_enter_case'))

    const outside = await attemptEntry(outsideRun)
    assert.equal(outside.isError, true, 'a run outside the project workspace must be refused')
    if (outside.isError) assert.match(outside.error.message, /outside/)
    assert.ok(ctx.tools.getAll(leadAgent).some(s => s.name === 'bizsim_enter_case'), 'refusal must not hide the entry tool')

    const symlinkRun = path.join(ws, 'runs', 'case-entry-symlink')
    fs.symlinkSync(runDir, symlinkRun)
    const symlinked = await attemptEntry(symlinkRun)
    assert.equal(symlinked.isError, true, 'a symlinked case must be refused')
    if (symlinked.isError) assert.match(symlinked.error.message, /not a case directory/)

    mutateState(runDir, (draft) => { draft.session_id = 'session-case-owner-other' })
    const foreign = await attemptEntry(runDir)
    assert.equal(foreign.isError, true, 'a case owned by another session must be refused')
    if (foreign.isError) assert.match(foreign.error.message, /already bound to another session/)
    assert.equal(readState(runDir).session_id, 'session-case-owner-other', 'refusal must not rewrite the owner')
    assert.deepEqual(
      ctx.tools.getAll(leadAgent).map(s => s.name).filter(name => name.startsWith('bizsim_')).sort(),
      ['bizsim_case', 'bizsim_enter_case', 'bizsim_methods'],
      'a refused Lead stays unbound and does not gain case tools',
    )

    const viewerSid = 'sess-enter-refusal-viewer'
    markHostViewSession(ctx, viewerSid)
    presetBySession.set(viewerSid, 'lead')
    const viewer = await harness.create(
      sessionMod.SessionId(viewerSid),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    assert.equal(ctx.tools.getAll(viewer).some(s => s.name === 'bizsim_enter_case'), false, 'a view Lead must not see the entry tool')
    const viewerDenied = await toolTestkit.executeDefinitionFixture(ctx, entryDefinition, {
      callId: llmMod.ToolCallId('tc-enter-refusal-viewer'),
      name: 'bizsim_enter_case',
      arguments: { run: runDir },
      signal,
      agent: viewer,
    })
    assert.equal(viewerDenied.isError, true)
    if (viewerDenied.isError) assert.equal(viewerDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    clearHostViewSession(ctx, viewerSid)

    const workerSid = 'sess-enter-refusal-worker'
    presetBySession.set(workerSid, 'validator')
    const worker = await harness.create(
      sessionMod.SessionId(workerSid),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    assert.equal(ctx.tools.getAll(worker).some(s => s.name === 'bizsim_enter_case'), false, 'a worker must not see the entry tool')
    const workerDenied = await toolTestkit.executeDefinitionFixture(ctx, entryDefinition, {
      callId: llmMod.ToolCallId('tc-enter-refusal-worker'),
      name: 'bizsim_enter_case',
      arguments: { run: runDir },
      signal,
      agent: worker,
    })
    assert.equal(workerDenied.isError, true)
    if (workerDenied.isError) assert.equal(workerDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
  } finally {
    clearHostViewSession(ctx, 'sess-enter-refusal-viewer')
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
    fs.rmSync(outsideTmp, { recursive: true, force: true })
  }
})

test('host plugin mounts bizsim_calc, bizsim_state, bizsim_check regardless of startup order and disposes cleanly', async () => {
  const { tmp, logDir, ws, runDir } = makeWhatIfRun()
  const ctx = new Context()
  const presetBySession = new Map<string, string>()

  try {
    // Mount bizsimHost BEFORE ToolsService to verify ctx.inject(['tools'], ...) waits cleanly.
    const fiber = ctx.plugin(bizsimHost, { hostLog: { logDir } })
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', {
      composedPreset: () => undefined,
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session.header?.id ?? '') ?? null,
    })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const leadAgent = await harness.create(
      sessionMod.SessionId('sess-whatif-lead'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    presetBySession.set(leadAgent.session.header.id, 'lead')
    await setAgentWorkingDir(ctx, leadAgent, runDir)
    const visibleNames = ctx.tools.getAll(leadAgent).map(s => s.name)
    for (const expectedName of BIZSIM_TYPED_TOOL_NAMES) {
      assert.ok(visibleNames.includes(expectedName), `expected ${expectedName} in lead toolSchemas`)
      const def = ctx.tools.get(expectedName, leadAgent)
      assert.ok(def, `missing ToolDefinition for ${expectedName}`)
      toolsMod.assertSupportedJsonSchema(def.parameters)
      toolsMod.assertSupportedJsonSchema(def.output.schema)
    }

    // Check isConcurrencySafe classification.
    assert.equal(ctx.tools.get('bizsim_state', leadAgent)?.isConcurrencySafe?.({}), true)
    assert.equal(ctx.tools.get('bizsim_check', leadAgent)?.isConcurrencySafe?.({ gate: 'structure' }), true)
    assert.equal(ctx.tools.get('bizsim_calc', leadAgent)?.isConcurrencySafe?.({}), true)
    assert.equal(ctx.tools.get('bizsim_calc', leadAgent)?.isConcurrencySafe?.({ write: true }), false)

    // 1) bizsim_state
    const stateRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-state'),
      name: 'bizsim_state',
      arguments: {},
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(stateRes.isError, false)
    if (!stateRes.isError) {
      const val = stateRes.value as {
        simulation: { method: string; method_version: number; label: string; description: string }
        phase: string
        run_dir: string
      }
      assert.equal(val.run_dir, runDir)
      assert.equal(val.simulation.method, 'what-if')
      assert.equal(val.simulation.method_version, 1)
      assert.ok(val.simulation.label.length > 0)
    }

    // 2) bizsim_calc default (write=false preview) leaves stale model.json untouched
    const previewRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-calc-preview'),
      name: 'bizsim_calc',
      arguments: {},
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(previewRes.isError, false)
    if (!previewRes.isError) {
      const val = previewRes.value as { mode: string; write: boolean; outputs: Array<{ value: number }> }
      assert.equal(val.mode, 'case')
      assert.equal(val.write, false)
      assert.equal(val.outputs[0]?.value, 6)
    }
    const afterPreviewModel = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/model.json'), 'utf8')) as {
      derived: Array<{ output: number }>
    }
    assert.equal(afterPreviewModel.derived[0]?.output, 999, 'read-only preview must not modify scenarios/model.json')

    // 3) bizsim_calc write=true + explain_ref updates scenarios/model.json and NEVER modifies state.json (R-019)
    const stateBeforeRaw = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
    const writeRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-calc-write'),
      name: 'bizsim_calc',
      arguments: { write: true, explain_ref: 'calc.runway.v1' },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(writeRes.isError, false)
    if (!writeRes.isError) {
      const val = writeRes.value as { write: boolean; explanation: string | null }
      assert.equal(val.write, true)
      assert.ok(val.explanation && val.explanation.includes('calc.runway.v1'))
    }
    const afterWriteModel = JSON.parse(fs.readFileSync(path.join(runDir, 'scenarios/model.json'), 'utf8')) as {
      derived: Array<{ output: number }>
    }
    assert.equal(afterWriteModel.derived[0]?.output, 6)
    assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), stateBeforeRaw, 'state.json must never be mutated')

    // 4) bizsim_calc formula_ref + input_units and explain-only mode + null explanation
    const formulaRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-formula'),
      name: 'bizsim_calc',
      arguments: {
        formula_ref: 'calc.runway.v1',
        values: { cash: 600, monthly_burn: 100 },
        input_units: { cash: 'EUR', monthly_burn: 'EUR/month' },
        explain_ref: 'calc.runway.v1',
      },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(formulaRes.isError, false)
    if (!formulaRes.isError) {
      const val = formulaRes.value as { mode: string; formula_result: { value: number } | null; explanation: string | null }
      assert.equal(val.mode, 'formula')
      assert.equal(val.formula_result?.value, 6)
      assert.ok(val.explanation?.includes('calc.runway.v1'))
    }

    const explainOnlyRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-explain'),
      name: 'bizsim_calc',
      arguments: { explain_ref: 'calc.nonexistent.v9' },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(explainOnlyRes.isError, false)
    if (!explainOnlyRes.isError) {
      const val = explainOnlyRes.value as { mode: string; explanation: string | null }
      assert.equal(val.mode, 'explain')
      assert.equal(val.explanation, null)
    }

    // 5) bizsim_check (default all + specific failing gates returning capped constant-derived hints[])
    const checkAllRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-check-all'),
      name: 'bizsim_check',
      arguments: {},
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(checkAllRes.isError, false)
    if (!checkAllRes.isError) {
      const val = checkAllRes.value as { gate: string; parts: Array<{ name: string; ok: boolean }> }
      assert.equal(val.gate, 'all')
      assert.ok(val.parts.some(p => p.name === 'structure' && p.ok))
    }

    for (const gate of ['basis', 'sources', 'frame', 'panel', 'brief']) {
      const failRes = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(`tc-check-hint-${gate}`),
        name: 'bizsim_check',
        arguments: { gate },
        signal: AbortSignal.timeout(5000),
        agent: leadAgent,
      })
      assert.equal(failRes.isError, false)
      if (!failRes.isError) {
        const val = failRes.value as {
          ok: boolean
          hints?: Array<{ file: string; section_or_key: string; allowed_values?: string[]; command?: string }>
        }
        if (!val.ok) {
          assert.ok(Array.isArray(val.hints) && val.hints.length >= 1, `${gate} failure must return hints[]`)
          assert.ok(val.hints.length <= 5, `${gate} hints must be capped at 5`)
          assert.ok(val.hints[0]!.file.length > 0 && val.hints[0]!.section_or_key.length > 0)
        }
      }
    }

    // 6) Fault paths fail loud without hanging
    const missingValues = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-bad-formula'),
      name: 'bizsim_calc',
      arguments: { formula_ref: 'calc.runway.v1' },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(missingValues.isError, true)

    const badWriteFormula = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-bad-write-formula'),
      name: 'bizsim_calc',
      arguments: { formula_ref: 'calc.runway.v1', values: { cash: 100, monthly_burn: 10 }, write: true },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(badWriteFormula.isError, true)

    const badUnitsFormula = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-bad-units'),
      name: 'bizsim_calc',
      arguments: { formula_ref: 'calc.runway.v1', values: { cash: 100, monthly_burn: 10 }, input_units: { cash: 123 } },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
    })
    assert.equal(badUnitsFormula.isError, true)

    // 7) Disposal cleans up tools cleanly
    await fiber.dispose()
    const remainingNames = ctx.tools.getAll(leadAgent).map(s => s.name)
    for (const toolName of BIZSIM_TYPED_TOOL_NAMES) {
      assert.equal(remainingNames.includes(toolName), false, `${toolName} must unregister on plugin disposal`)
    }
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('R-014 dual isolation hides and rejects worker presets, subagent spoof, and non-case sessions', async () => {
  const { tmp, logDir, ws, runDir } = makeWhatIfRun()
  const ctx = new Context()
  const presetBySession = new Map<string, string>()

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', {
      composedPreset: () => undefined,
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session.header?.id ?? '') ?? null,
    })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const signal = AbortSignal.timeout(5000)

    const leadAgent = await harness.create(
      sessionMod.SessionId('sess-r014-lead'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    presetBySession.set(leadAgent.session.header.id, 'lead')
    await setAgentWorkingDir(ctx, leadAgent, runDir)

    const emptyWs = path.join(tmp, 'empty-workspace')
    fs.mkdirSync(emptyWs, { recursive: true })

    // Verify all four worker presets, unknown preset, and non-case lead session.
    const isolatedCases = [
      { id: 'sess-r014-analyst', preset: 'analyst', cwd: ws, bind: runDir },
      { id: 'sess-r014-critic', preset: 'critic', cwd: ws, bind: runDir },
      { id: 'sess-r014-panelist', preset: 'panelist', cwd: ws, bind: runDir },
      { id: 'sess-r014-validator', preset: 'validator', cwd: ws, bind: runDir },
      { id: 'sess-r014-unknown', preset: 'unknown-role', cwd: ws, bind: runDir },
      { id: 'sess-r014-nocase', preset: 'lead', cwd: emptyWs, bind: null },
    ]

    for (const entry of isolatedCases) {
      const worker = await harness.create(
        sessionMod.SessionId(entry.id),
        { provider: 'mock', model: 'test-model' },
        { cwd: entry.cwd },
      )
      presetBySession.set(worker.session.header.id, entry.preset)
      if (entry.bind) await setAgentWorkingDir(ctx, worker, entry.bind)

      // Half 1: per-Agent registry visibility omits every BizSim tool for this Agent.
      const schemas = ctx.tools.getAll(worker).map(s => s.name)
      for (const name of BIZSIM_TYPED_TOOL_NAMES) {
        assert.equal(schemas.includes(name), false, `${entry.preset} (${entry.id}) must not see ${name}`)
      }

      // Half 2: Even when a caller reaches the definition directly, monotonic ctx.tools.guard() denies with BIZSIM_TOOL_ROLE_DENIED.
      for (const name of BIZSIM_TYPED_TOOL_NAMES) {
        const denied = await toolTestkit.executeDefinitionFixture(ctx, toolDefinition(ctx, name), {
          callId: llmMod.ToolCallId(`tc-deny-${entry.id}-${name}`),
          name,
          arguments: {},
          signal,
          agent: worker,
        })
        assert.equal(denied.isError, true, `${entry.preset} call to ${name} must fail closed`)
        if (denied.isError) {
          assert.equal(denied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
        }
      }
    }

    // Subagent origin attempting to spoof 'lead' is also denied cleanly.
    const spoofDenial = ctx.tools.checkGuards({
      callId: llmMod.ToolCallId('tc-spoof'),
      rootCallId: llmMod.ToolCallId('tc-spoof'),
      token: 'tok-spoof' as never,
      name: 'bizsim_calc',
      arguments: {},
      signal,
      agent: {
        session: {
          header: { ...leadAgent.session.header, origin: 'subagent', agentPreset: 'lead' },
        },
      } as never,
    })
    assert.equal(spoofDenial?.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Cordis Context without agentPresets resolves when() false safely without throwing uninjected property errors', async () => {
  const { tmp, logDir, ws, runDir } = makeWhatIfRun()
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const agent = await harness.create(
      sessionMod.SessionId('sess-no-presets-svc'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    await setAgentWorkingDir(ctx, agent, runDir)
    const visible = ctx.tools.getAll(agent).map(s => s.name)
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      assert.equal(visible.includes(name), false)
    }
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('multi-period-cashflow case executes in real AgentLoop turn via Lead typed tools without touching state.json', async () => {
  const { tmp, logDir, ws, runDir } = makeCashflowRun()
  const ctx = new Context()
  const stateBeforeRaw = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', {
      composedPreset: () => 'lead',
      presetForSession: () => 'lead',
    })
    const { adapter, seenRequests } = makeTurnAdapter([
      { toolCall: { id: 'tc-1', name: 'bizsim_state', args: {} } },
      { toolCall: { id: 'tc-2', name: 'bizsim_calc', args: { write: true, explain_ref: 'cf.peak_funding_need.v1' } } },
      { toolCall: { id: 'tc-3', name: 'bizsim_check', args: { gate: 'scenario' } } },
      { text: 'Multi-period cashflow recalculated and scenario gate verified.' },
    ])
    ctx.llm.registerAdapter(['mock'], adapter)
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const cfLead = await harness.create(
      sessionMod.SessionId('sess-cashflow-turn'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    await setAgentWorkingDir(ctx, cfLead, runDir)

    const result = await loaderSmoke.runFixtureTurn(ctx, {
      task: 'Inspect cashflow method state, run calc write-back, and check scenario gate',
    })
    assert.equal(result.output, 'Multi-period cashflow recalculated and scenario gate verified.')
    assert.equal(seenRequests.length, 4)

    const declaredTools = (seenRequests[0]?.tools ?? []).map(t => t.name)
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      assert.ok(declaredTools.includes(name), `AgentLoop request must advertise ${name} to case Lead`)
    }
    const statePayload = JSON.parse(
      (seenRequests[1]?.messages.at(-1)?.content[0] as { text: string }).text,
    ) as { simulation: { method: string } }
    assert.equal(statePayload.simulation.method, 'multi-period-cashflow')

    const calcPayload = JSON.parse(
      (seenRequests[2]?.messages.at(-1)?.content[0] as { text: string }).text,
    ) as { model_path: string; explanation: string | null; outputs: Array<{ formula_ref: string }> }
    assert.equal(calcPayload.model_path, 'scenarios/timeseries.json')
    assert.ok(calcPayload.explanation?.includes('cf.peak_funding_need.v1'))
    assert.ok(calcPayload.outputs.some(row => row.formula_ref === 'cf.peak_funding_need.v1'))

    const checkPayload = JSON.parse(
      (seenRequests[3]?.messages.at(-1)?.content[0] as { text: string }).text,
    ) as { gate: string; ok: boolean }
    assert.equal(checkPayload.gate, 'scenario')
    assert.equal(checkPayload.ok, true, JSON.stringify(checkPayload))
    assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), stateBeforeRaw, 'state.json must stay immutable')

    // Also prove fallback direct service invocation throws clean error on non-finite value.
    const directSvc = createBizSimHostService()
    const checkMethod = directSvc.getMethod('multi-period-cashflow')
    assert.equal(checkMethod.id, 'multi-period-cashflow')
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-721 regression
test('unbound Lead session on workspace with one unowned case hides and denies BizSim typed tools', async () => {
  const { tmp, logDir, ws, runDir } = makeCashflowRun()
  const ctx = new Context()
  const signal = AbortSignal.timeout(5000)

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)

    // Bound session on runDir exposes tools cleanly for leak-toolSet guard probe.
    const boundLead = await harness.create(sessionMod.SessionId('session-bound-lead'), { provider: 'mock', model: 'test-model' }, { cwd: ws })
    await setAgentWorkingDir(ctx, boundLead, runDir)

    // Unbound Lead session sitting at project workspace root with 1 unowned (session_id: null) case.
    const unboundLead = await harness.create(sessionMod.SessionId('session-unbound-lead'), { provider: 'mock', model: 'test-model' }, { cwd: ws })
    assert.equal(readState(runDir).session_id, null)

    const visible = ctx.tools.getAll(unboundLead).map(s => s.name)
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      assert.equal(visible.includes(name), false, `unbound Lead must not see ${name} via single-run fallback`)
    }

    const beforeTs = fs.readFileSync(path.join(runDir, 'scenarios/timeseries.json'), 'utf8')
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      const denied = await toolTestkit.executeDefinitionFixture(ctx, toolDefinition(ctx, name), {
        callId: llmMod.ToolCallId(`tc-unbound-${name}`),
        name,
        arguments: name === 'bizsim_calc' ? { write: true } : {},
        signal,
        agent: unboundLead,
      })
      assert.equal(denied.isError, true, `unbound Lead direct call to ${name} must be denied`)
      if (denied.isError) assert.equal(denied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    }
    assert.equal(fs.readFileSync(path.join(runDir, 'scenarios/timeseries.json'), 'utf8'), beforeTs, 'unowned case must remain untouched')

    // Legacy R-020 `{ cwd: runDir }` Lead session and cross-workspace / symlinked bindings must also deny tools.
    const legacyLead = await harness.create(sessionMod.SessionId('session-legacy-cwd-run'), { provider: 'mock', model: 'test-model' }, { cwd: runDir })
    assert.deepEqual(ctx.tools.getAll(legacyLead).map(s => s.name).filter(n => n.startsWith('bizsim_')), [])

    const foreign = makeCashflowRun()
    try {
      await setAgentWorkingDir(ctx, unboundLead, foreign.runDir)
      assert.deepEqual(ctx.tools.getAll(unboundLead).map(s => s.name).filter(n => n.startsWith('bizsim_')), [])

      const symlinkRun = path.join(ws, 'runs', 'case-symlink')
      fs.symlinkSync(foreign.runDir, symlinkRun)
      await setAgentWorkingDir(ctx, unboundLead, symlinkRun)
      assert.deepEqual(ctx.tools.getAll(unboundLead).map(s => s.name).filter(n => n.startsWith('bizsim_')), [])

      const crossDenied = await toolTestkit.executeDefinitionFixture(ctx, toolDefinition(ctx, 'bizsim_calc'), {
        callId: llmMod.ToolCallId('tc-cross-ws-symlink'),
        name: 'bizsim_calc',
        arguments: { write: true },
        signal,
        agent: unboundLead,
      })
      assert.equal(crossDenied.isError, true)
      if (crossDenied.isError) assert.equal(crossDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    } finally {
      fs.rmSync(foreign.tmp, { recursive: true, force: true })
    }
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-722 regression
test('read-only viewer session on foreign-owned case denies BizSim typed tools and blocks writes', async () => {
  const { tmp, logDir, ws, runDir } = makeCashflowRun()
  const ctx = new Context()
  const signal = AbortSignal.timeout(5000)

  try {
    mutateState(runDir, (draft) => {
      draft.session_id = 'session-owner-a'
    })
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)

    // Owner session bound to runDir sees and executes tools cleanly.
    const ownerAgent = await harness.create(sessionMod.SessionId('session-owner-a'), { provider: 'mock', model: 'test-model' }, { cwd: ws })
    await setAgentWorkingDir(ctx, ownerAgent, runDir)
    assert.ok(ctx.tools.getAll(ownerAgent).some(s => s.name === 'bizsim_calc'))

    // Foreign viewer opens case via POST /bizsim/session/enter mode=view.
    const viewerAgent = await harness.create(sessionMod.SessionId('session-viewer-b'), { provider: 'mock', model: 'test-model' }, { cwd: ws })
    const entered = await enterSession(ctx, { sessionId: 'session-viewer-b', run: runDir, mode: 'view' })
    assert.equal(entered.error, undefined)

    const beforeTs = fs.readFileSync(path.join(runDir, 'scenarios/timeseries.json'), 'utf8')
    const assertViewerDenied = async (label: string) => {
      const visible = ctx.tools.getAll(viewerAgent).map(s => s.name)
      for (const name of BIZSIM_TYPED_TOOL_NAMES) {
        assert.equal(visible.includes(name), false, `${label}: viewer must not see ${name}`)
      }

      const denied = await toolTestkit.executeDefinitionFixture(ctx, toolDefinition(ctx, 'bizsim_calc'), {
        callId: llmMod.ToolCallId(`tc-viewer-${label}`),
        name: 'bizsim_calc',
        arguments: { write: true },
        signal,
        agent: viewerAgent,
      })
      assert.equal(denied.isError, true, `${label}: viewer direct write call must be denied`)
      if (denied.isError) assert.equal(denied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    }

    await assertViewerDenied('active-view-mode')

    // Boundary: even if in-memory view set clears (e.g. host restart), foreign ownership still denies.
    clearHostViewSession(ctx, 'session-viewer-b')
    await assertViewerDenied('foreign-owner-after-restart')
    assert.equal(fs.readFileSync(path.join(runDir, 'scenarios/timeseries.json'), 'utf8'), beforeTs, 'foreign case must remain untouched')

    // Viewer entering an unowned case (`session_id: null`) in mode=view is also blocked by hostViewSessions.
    mutateState(runDir, (draft) => { draft.session_id = null })
    const enteredUnowned = await enterSession(ctx, { sessionId: 'session-viewer-b', run: runDir, mode: 'view' })
    assert.equal(enteredUnowned.error, undefined)
    await assertViewerDenied('unowned-view-mode')

    // Owner with workingDirectory still on ws (source: 'owner') keeps access after explicit bind back.
    mutateState(runDir, (draft) => { draft.session_id = 'session-owner-a' })
    await setAgentWorkingDir(ctx, ownerAgent, ws)
    assert.ok(ctx.tools.getAll(ownerAgent).some(s => s.name === 'bizsim_calc'), 'owner resolved via source:owner keeps tools')
  } finally {
    clearHostViewSession(ctx, 'session-viewer-b')
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-723 regression
test('bizsim_calc write mode and bsim calc fail closed on pack mismatch and terminal closed/superseded cases under lock', async () => {
  const { tmp, logDir, ws, runDir } = makeCashflowRun()
  const ctx = new Context()
  const signal = AbortSignal.timeout(5000)
  const prevLockWait = process.env.BSIM_LOCK_WAIT_MS

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const leadAgent = await harness.create(sessionMod.SessionId('session-calc-guards'), { provider: 'mock', model: 'test-model' }, { cwd: ws })
    await setAgentWorkingDir(ctx, leadAgent, runDir)

    const tsPath = path.join(runDir, 'scenarios/timeseries.json')
    const rawTs = fs.readFileSync(tsPath, 'utf8')

    // 1. Pack mismatch: bizsim_calc({ write: true }) fails closed while read-only preview still works.
    mutateState(runDir, (draft) => {
      draft.agent_pack = { name: 'dsh-bizsim-pack', version: '0.0.1', digest: '0'.repeat(64) }
    })
    const packMismatchWrite = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-pack-mismatch'),
      name: 'bizsim_calc',
      arguments: { write: true },
      signal,
      agent: leadAgent,
    })
    assert.equal(packMismatchWrite.isError, true, 'write=true must reject mismatched agent_pack')
    if (packMismatchWrite.isError) assert.match(packMismatchWrite.error.message, /agent pack mismatch/i)
    assert.equal(fs.readFileSync(tsPath, 'utf8'), rawTs)

    const packMismatchPreview = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-pack-preview'),
      name: 'bizsim_calc',
      arguments: { write: false },
      signal,
      agent: leadAgent,
    })
    assert.equal(packMismatchPreview.isError, false, 'read-only preview on pack-mismatched case stays available')

    // 2. Terminal and blocked control states: both bizsim_calc({ write: true }) and CLI bsim calc refuse writes.
    mutateState(runDir, (draft) => {
      draft.agent_pack = packIdentity()
    }, { allowPackMismatch: true })
    const terminalCases = [
      { phase: 'closed', status: 'accepted_working_view' },
      { phase: 'closed', status: 'closed_unpublished' },
      { phase: 'reviewed', status: 'superseded' },
      { phase: 'simulated', status: 'blocked' },
    ] as const
    for (const entry of terminalCases) {
      mutateState(runDir, (draft) => {
        draft.phase = entry.phase
        draft.status = entry.status
      })
      const toolWrite = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(`tc-term-${entry.phase}-${entry.status}`),
        name: 'bizsim_calc',
        arguments: { write: true },
        signal,
        agent: leadAgent,
      })
      assert.equal(toolWrite.isError, true, `write=true must refuse ${entry.phase}/${entry.status}`)
      assert.throws(
        () => calc.run({ positional: ['calc', runDir], flags: {} }),
        /closed|accepted_working_view|closed_unpublished|superseded|blocked/i,
        `CLI bsim calc must refuse ${entry.phase}/${entry.status}`,
      )
      assert.equal(fs.readFileSync(tsPath, 'utf8'), rawTs, `${entry.phase}/${entry.status} must remain byte-identical`)

      const previewOk = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(`tc-term-ro-${entry.phase}-${entry.status}`),
        name: 'bizsim_calc',
        arguments: { write: false },
        signal,
        agent: leadAgent,
      })
      assert.equal(previewOk.isError, false, `write=false read-only preview must still work on ${entry.phase}/${entry.status}`)
    }

    // 3. Active case under .bsim.lock: write=true & CLI calc fail on lock contention, while write=false stays lock-free.
    mutateState(runDir, (draft) => {
      draft.phase = 'simulated'
      draft.status = 'draft_by_agent'
    })
    process.env.BSIM_LOCK_WAIT_MS = '80'
    const lockFile = path.join(runDir, '.bsim.lock')
    fs.writeFileSync(lockFile, `${process.pid}:external-holder\n`, 'utf8')
    try {
      const lockedToolWrite = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId('tc-locked-write'),
        name: 'bizsim_calc',
        arguments: { write: true },
        signal,
        agent: leadAgent,
      })
      assert.equal(lockedToolWrite.isError, true, 'write=true must respect .bsim.lock')
      if (lockedToolWrite.isError) assert.match(lockedToolWrite.error.message, /locked/i)

      assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /locked/i)
      assert.equal(fs.readFileSync(tsPath, 'utf8'), rawTs)

      const lockedPreview = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId('tc-locked-preview'),
        name: 'bizsim_calc',
        arguments: { write: false },
        signal,
        agent: leadAgent,
      })
      assert.equal(lockedPreview.isError, false, 'read-only preview must remain lock-free')
    } finally {
      fs.rmSync(lockFile, { force: true })
    }
  } finally {
    if (prevLockWait === undefined) delete process.env.BSIM_LOCK_WAIT_MS
    else process.env.BSIM_LOCK_WAIT_MS = prevLockWait
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-726 regression
test('bizsim_calc explain_ref honors explicit write:false default and resolves cross-method formula_ref explanations', async () => {
  const { tmp, logDir, ws, runDir } = makeCashflowRun()
  const ctx = new Context()
  const signal = AbortSignal.timeout(5000)

  try {
    // Delete timeseries.json to simulate basis-phase explain calls before scenario authoring.
    fs.rmSync(path.join(runDir, 'scenarios/timeseries.json'), { force: true })

    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const leadAgent = await harness.create(sessionMod.SessionId('session-explain-default'), { provider: 'mock', model: 'test-model' }, { cwd: ws })
    await setAgentWorkingDir(ctx, leadAgent, runDir)

    // 1. Explicit write:false (matching JSON Schema default) must enter explain mode instead of running missing timeseries.json.
    const explicitFalseExplain = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-explain-write-false'),
      name: 'bizsim_calc',
      arguments: { explain_ref: 'bizsim-timeseries/1', write: false },
      signal,
      agent: leadAgent,
    })
    assert.equal(explicitFalseExplain.isError, false, 'explain_ref + write:false must not attempt case calculation')
    if (!explicitFalseExplain.isError) {
      const val = explicitFalseExplain.value as { mode: string; write: boolean; explanation: string | null }
      assert.equal(val.mode, 'explain')
      assert.equal(val.write, false)
      assert.match(val.explanation ?? '', /bizsim-timeseries\/1/)
    }

    // 2. Cross-method formula_ref + explain_ref on a multi-period-cashflow case resolves what-if explanations cleanly.
    const crossMethodFormula = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-cross-formula-explain'),
      name: 'bizsim_calc',
      arguments: {
        formula_ref: 'calc.runway.v1',
        values: { cash: 600000, monthly_burn: 50000 },
        explain_ref: 'calc.runway.v1',
      },
      signal,
      agent: leadAgent,
    })
    assert.equal(crossMethodFormula.isError, false)
    if (!crossMethodFormula.isError) {
      const val = crossMethodFormula.value as { mode: string; formula_result: { value: number } | null; explanation: string | null }
      assert.equal(val.mode, 'formula')
      assert.equal(val.formula_result?.value, 12)
      assert.match(val.explanation ?? '', /calc\.runway\.v1/)
    }

    const crossMethodExplainOnly = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-cross-explain-only'),
      name: 'bizsim_calc',
      arguments: { explain_ref: 'calc.runway.v1', write: false },
      signal,
      agent: leadAgent,
    })
    assert.equal(crossMethodExplainOnly.isError, false)
    if (!crossMethodExplainOnly.isError) {
      const val = crossMethodExplainOnly.value as { mode: string; explanation: string | null }
      assert.equal(val.mode, 'explain')
      assert.match(val.explanation ?? '', /calc\.runway\.v1/)
    }
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-735 regression
test('mode=view viewer session remains read-only and never hijacks session_id after host restart', async () => {
  const { tmp, ws, runDir } = makeWhatIfRun()
  const home = path.join(tmp, 'home')
  const logDir = path.join(tmp, 'logs')
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const signal = AbortSignal.timeout(5000)
  const modelFile = path.join(runDir, 'scenarios/model.json')
  const modelBefore = fs.readFileSync(modelFile, 'utf8')
  const viewerSid = 'session-viewer-b735'

  const boot = async (host: typeof bizsimHost) => {
    const ctx = new Context()
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    await ctx.plugin(JsonlSessionPersistence, { root: path.join(home, 'sessions') })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    const fiber = ctx.plugin(host, { hostLog: { logDir } })
    await fiber.await()
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    return { ctx, harness }
  }

  const assertViewerReadOnly = async (ctx: Context, agent: Agent, label: string) => {
    const visible = ctx.tools.getAll(agent).map(schema => schema.name)
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      assert.equal(visible.includes(name), false, `${label}: read-only viewer must not see ${name}`)
    }
    const denied = await toolTestkit.executeDefinitionFixture(ctx, toolDefinition(ctx, 'bizsim_calc'), {
      callId: llmMod.ToolCallId(`tc-viewer-${label}`),
      name: 'bizsim_calc',
      arguments: { write: true },
      signal,
      agent,
    })
    assert.equal(denied.isError, true, `${label}: viewer write must be denied`)
    if (denied.isError) assert.equal(denied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
  }

  try {
    const first = await boot(bizsimHost)
    try {
      const viewer = await first.harness.create(
        sessionMod.SessionId(viewerSid),
        { provider: 'mock', model: 'test-model' },
        { cwd: ws },
      )
      const entered = await enterSession(first.ctx, { sessionId: viewerSid, run: runDir, mode: 'view' })
      assert.equal(entered.error, undefined, 'view enter must succeed')
      await assertViewerReadOnly(first.ctx, viewer, 'boot-1')
    } finally {
      await first.ctx.fiber.dispose()
    }

    // Boot #2: a fresh module graph (a restarted host process) keeps no in-memory
    // marks; only durable host state can say the session is read-only.
    vi.resetModules()
    const freshHost = await import('../../../packages/bizsim-pack/src/index.ts')
    const second = await boot(freshHost)
    try {
      const loop = Reflect.get(second.ctx, 'agentLoop') as {
        resume: (owner: unknown, options: Record<string, unknown>) => Promise<{ agent: Agent }>
      }
      const restored = await loop.resume(second.ctx, {
        resumeSessionId: sessionMod.SessionId(viewerSid),
        agentOptions: { provider: 'mock', model: 'test-model' },
      })
      await assertViewerReadOnly(second.ctx, restored.agent, 'boot-2')
      assert.equal(fs.readFileSync(modelFile, 'utf8'), modelBefore, 'restored viewer must never write the case')
      // A real turn emits the events the auto-link listener watches: a persisted
      // viewer must not claim the unclaimed case it is looking at.
      const { adapter } = makeTurnAdapter([{ text: 'looked around' }])
      second.ctx.llm.registerAdapter(['mock'], adapter)
      await loaderSmoke.runFixtureTurn(second.ctx, { task: 'Look at the case' })
      assert.equal(readState(runDir).session_id ?? null, null, 'a read-only viewer must never claim the case')
    } finally {
      await second.ctx.fiber.dispose()
    }
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// BUG-735 review regressions
test('a refused reset never demotes a read-only viewer and an unreadable mark fails closed', async () => {
  const { tmp, ws, runDir } = makeWhatIfRun()
  const home = path.join(tmp, 'home')
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const viewerSid = 'session-viewer-guard'
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    ctx.plugin(bizsimHost, { hostLog: { logDir: path.join(tmp, 'logs') } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    await harness.create(sessionMod.SessionId(viewerSid), { provider: 'mock', model: 'test-model' }, { cwd: ws })
    assert.equal((await enterSession(ctx, { sessionId: viewerSid, run: runDir, mode: 'view' })).error, undefined)

    // A reset that cannot be performed (no live agent) is refused; the mark
    // must survive it, whichever refusal path fires.
    markHostViewSession(ctx, 'session-view-dormant')
    const refused = await enterSession(ctx, { sessionId: 'session-view-dormant', mode: 'reset' })
    assert.ok(refused.error, 'the reset is refused')
    assert.equal(isHostViewSession(ctx, 'session-view-dormant'), true, 'a refused reset must not demote the viewer')
    clearHostViewSession(ctx, 'session-view-dormant')

    // A mark directory that cannot be read still means "read-only" for an id
    // this process does not remember (a second host's viewer).
    const markDir = path.join(home, 'logs', 'view-sessions')
    const mark = path.join(markDir, `${viewerSid}.json`)
    assert.ok(fs.existsSync(mark), 'the mark is durable')
    const foreignSid = 'session-view-foreign'
    const foreignFile = path.join(markDir, `${foreignSid}.json`)
    fs.writeFileSync(foreignFile, '{}\n')
    fs.chmodSync(markDir, 0o000)
    try {
      assert.equal(isHostViewSession(ctx, foreignSid), true, 'an unreadable mark fails closed')
    } finally {
      fs.chmodSync(markDir, 0o700)
    }

    // A mark directory that cannot be written degrades to memory, not a throw.
    fs.chmodSync(markDir, 0o500)
    try {
      assert.doesNotThrow(() => { markHostViewSession(ctx, 'session-view-other') })
      assert.equal(isHostViewSession(ctx, 'session-view-other'), true, 'the in-memory fallback still holds the mark')
      assert.equal(fs.existsSync(path.join(markDir, 'session-view-other.json')), false, 'the write really failed')
    } finally {
      fs.chmodSync(markDir, 0o700)
      clearHostViewSession(ctx, 'session-view-other')
    }

    // A successful reset clears the mark.
    const reset = await enterSession(ctx, { sessionId: viewerSid, run: runDir, mode: 'reset' })
    assert.equal(reset.error, undefined)
    assert.equal(isHostViewSession(ctx, viewerSid), false, 'a committed reset clears the mark')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    clearHostViewSession(ctx, viewerSid)
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('deep typed tools enforce empty-workspace, role, viewer, BUG-771, path containment, and readonly contracts', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-deep-guards-')))
  const home = path.join(tmp, 'home')
  const ws = path.join(tmp, 'workspace')
  const logDir = path.join(tmp, 'logs')
  const outsideFile = path.join(tmp, 'outside-secret.md')
  const bpFile = path.join(ws, 'BP.md')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(ws, { recursive: true })
  fs.writeFileSync(bpFile, '# BP\n\nProduct: B2B SaaS\n', 'utf8')
  fs.writeFileSync(outsideFile, 'secret', 'utf8')
  fs.symlinkSync(outsideFile, path.join(ws, 'escape-link.md'))

  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const ctx = new Context()
  const presetBySession = new Map<string, string>()

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', {
      composedPreset: () => undefined,
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session.header?.id ?? '') ?? null,
    })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const signal = AbortSignal.timeout(15_000)

    const readonlyTable = BIZSIM_HOST_TOOL_READONLY as Record<string, (args: unknown) => boolean>
    assert.equal(typeof readonlyTable.bizsim_case, 'function', 'BIZSIM_HOST_TOOL_READONLY must classify bizsim_case')
    assert.equal(typeof readonlyTable.bizsim_project, 'function', 'BIZSIM_HOST_TOOL_READONLY must classify bizsim_project')
    assert.equal(typeof readonlyTable.bizsim_transition, 'function', 'BIZSIM_HOST_TOOL_READONLY must classify bizsim_transition')
    assert.equal(readonlyTable.bizsim_case?.({ action: 'list' }), true)
    assert.equal(readonlyTable.bizsim_case?.({ action: 'digest' }), true)
    assert.equal(readonlyTable.bizsim_case?.({ action: 'scaffold', kind: 'final', write: false }), true)
    assert.equal(readonlyTable.bizsim_case?.({ action: 'scaffold', kind: 'final', write: true }), false)
    assert.equal(readonlyTable.bizsim_case?.({ action: 'init' }), false)
    assert.equal(readonlyTable.bizsim_project?.({ action: 'basis_seed_sources', write: false }), true)
    assert.equal(readonlyTable.bizsim_project?.({ action: 'basis_seed_sources', write: true }), false)
    assert.equal(readonlyTable.bizsim_project?.({ action: 'panel_brief' }), true)
    assert.equal(readonlyTable.bizsim_project?.({ action: 'panel_tally', write: true }), false)
    assert.equal(readonlyTable.bizsim_project?.({ action: 'research', subcommand: 'plan' }), false)
    assert.equal(readonlyTable.bizsim_transition?.({ action: 'publish' }), false)

    presetBySession.set('session-empty-lead', 'lead')
    const leadAgent = await harness.create(
      sessionMod.SessionId('session-empty-lead'),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    const emptyVisible = ctx.tools.getAll(leadAgent).map(d => d.name).filter(n => n.startsWith('bizsim_')).sort()
    assert.deepEqual(emptyVisible, ['bizsim_case', 'bizsim_methods'])

    const listed = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-empty-list'),
      name: 'bizsim_case',
      arguments: { action: 'list' },
      signal,
      agent: leadAgent,
    })
    assert.equal(listed.isError, false)

    for (const [toolName, args] of [
      ['bizsim_case', { action: 'digest' }],
      ['bizsim_project', { action: 'basis_write' }],
      ['bizsim_transition', { action: 'publish' }],
    ] as const) {
      const def = toolDefinition(ctx, toolName)
      const denied = await toolTestkit.executeDefinitionFixture(ctx, def, {
        callId: llmMod.ToolCallId(`tc-unbound-${toolName}`),
        name: toolName,
        arguments: args,
        signal,
        agent: leadAgent,
      })
      assert.equal(denied.isError, true)
      if (denied.isError) assert.equal(denied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    }

    for (const badBp of ['../outside-secret.md', outsideFile, 'escape-link.md', '-bad.md']) {
      const badInit = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(`tc-bad-bp-${badBp}`),
        name: 'bizsim_case',
        arguments: { action: 'init', slug: 'bad', bp: badBp },
        signal,
        agent: leadAgent,
      })
      assert.equal(badInit.isError, true, `escaping bp ${badBp} must fail closed`)
    }

    const created = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-guard-init'),
      name: 'bizsim_case',
      arguments: { action: 'init', slug: 'guarded', bp: 'BP.md', type: 'quick_review' },
      signal,
      agent: leadAgent,
    })
    assert.equal(created.isError, false)
    const runDir = path.join(ws, 'runs', 'case-guarded')

    const beforeEnter = ctx.tools.getAll(leadAgent).map(d => d.name).filter(n => n.startsWith('bizsim_')).sort()
    assert.deepEqual(beforeEnter, ['bizsim_case', 'bizsim_enter_case', 'bizsim_methods'])

    const entered = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-guard-enter'),
      name: 'bizsim_enter_case',
      arguments: { run: runDir },
      signal,
      agent: leadAgent,
    })
    assert.equal(entered.isError, false)

    const afterEnter = ctx.tools.getAll(leadAgent).map(d => d.name).filter(n => n.startsWith('bizsim_')).sort()
    assert.deepEqual(afterEnter, [
      'bizsim_calc',
      'bizsim_case',
      'bizsim_check',
      'bizsim_methods',
      'bizsim_project',
      'bizsim_state',
      'bizsim_transition',
    ])

    const stateBefore = fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')
    const researchApprove = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-refuse-research-approve'),
      name: 'bizsim_project',
      arguments: { action: 'research', subcommand: 'approve' },
      signal,
      agent: leadAgent,
    })
    assert.equal(researchApprove.isError, true)
    if (researchApprove.isError) {
      assert.doesNotMatch(researchApprove.error.message, /bsim research approve/i)
    }

    const decideApprove = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-refuse-decide-approve'),
      name: 'bizsim_transition',
      arguments: { action: 'decide', type: 'research_approve', option: 'approve' },
      signal,
      agent: leadAgent,
    })
    assert.equal(decideApprove.isError, true)
    assert.equal(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'), stateBefore)

    const activeList = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-active-list'),
      name: 'bizsim_case',
      arguments: { action: 'list' },
      signal,
      agent: leadAgent,
    })
    assert.equal(activeList.isError, false)

    for (const [id, args] of [
      ['tc-bad-ingest-dash', { action: 'ingest', source: '-bad.md' }],
      ['tc-bad-case-action', { action: 'unknown' }],
    ] as const) {
      const bad = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(id),
        name: 'bizsim_case',
        arguments: args,
        signal,
        agent: leadAgent,
      })
      assert.equal(bad.isError, true)
    }

    for (const workerPreset of ['analyst', 'critic', 'panelist', 'validator'] as const) {
      const sid = `sess-deep-${workerPreset}`
      presetBySession.set(sid, workerPreset)
      const worker = await harness.create(
        sessionMod.SessionId(sid),
        { provider: 'mock', model: 'test-model' },
        { cwd: ws },
      )
      await setAgentWorkingDir(ctx, worker, runDir)
      assert.deepEqual(ctx.tools.getAll(worker).filter(d => d.name.startsWith('bizsim_')), [])
      for (const toolName of ['bizsim_case', 'bizsim_project', 'bizsim_transition'] as const) {
        const denied = await toolTestkit.executeDefinitionFixture(ctx, toolDefinition(ctx, toolName), {
          callId: llmMod.ToolCallId(`tc-worker-${workerPreset}-${toolName}`),
          name: toolName,
          arguments: { action: toolName === 'bizsim_case' ? 'list' : toolName === 'bizsim_project' ? 'basis_write' : 'publish' },
          signal,
          agent: worker,
        })
        assert.equal(denied.isError, true)
        if (denied.isError) assert.equal(denied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
      }
    }

    const viewerSid = 'sess-deep-viewer'
    markHostViewSession(ctx, viewerSid)
    presetBySession.set(viewerSid, 'lead')
    const viewer = await harness.create(
      sessionMod.SessionId(viewerSid),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    await setAgentWorkingDir(ctx, viewer, runDir)
    assert.deepEqual(ctx.tools.getAll(viewer).filter(d => d.name.startsWith('bizsim_')), [])
    for (const toolName of ['bizsim_case', 'bizsim_project', 'bizsim_transition'] as const) {
      const denied = await toolTestkit.executeDefinitionFixture(ctx, toolDefinition(ctx, toolName), {
        callId: llmMod.ToolCallId(`tc-viewer-${toolName}`),
        name: toolName,
        arguments: { action: toolName === 'bizsim_case' ? 'list' : toolName === 'bizsim_project' ? 'basis_write' : 'publish' },
        signal,
        agent: viewer,
      })
      assert.equal(denied.isError, true)
      if (denied.isError) assert.equal(denied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    }
    clearHostViewSession(ctx, viewerSid)

    // Spoofed subagent claiming preset `lead` must be denied across all 3 deep tools.
    for (const toolName of ['bizsim_case', 'bizsim_project', 'bizsim_transition'] as const) {
      const spoofDenial = ctx.tools.checkGuards({
        callId: llmMod.ToolCallId(`tc-spoof-deep-${toolName}`),
        rootCallId: llmMod.ToolCallId(`tc-spoof-deep-${toolName}`),
        token: `tok-spoof-deep-${toolName}` as never,
        name: toolName,
        arguments: { action: toolName === 'bizsim_case' ? 'list' : toolName === 'bizsim_project' ? 'basis_write' : 'publish' },
        signal,
        agent: {
          session: {
            header: { ...leadAgent.session.header, origin: 'subagent', agentPreset: 'lead' },
          },
        } as never,
      })
      assert.equal(spoofDenial?.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    }

    // Retry-breaker: 4 failing mutating deep calls trip the breaker while read-only `bizsim_case(list)` stays exempt.
    const breakerExec = {
      name: 'bizsim_case',
      arguments: { action: 'init', slug: 'bad', bp: 'missing.md' },
      agent: leadAgent,
    }
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      ctx.emit('tools/result', breakerExec as never, { isError: true, error: { message: 'BP not found' } } as never)
    }
    const blockedMut = ctx.tools.checkGuards({
      callId: llmMod.ToolCallId('tc-breaker-mut'),
      rootCallId: llmMod.ToolCallId('tc-breaker-mut'),
      token: 'tok-breaker-mut' as never,
      name: 'bizsim_case',
      arguments: { action: 'init', slug: 'blocked', bp: 'BP.md' },
      signal,
      agent: leadAgent,
    })
    assert.equal(blockedMut?.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER)
    const allowedRead = ctx.tools.checkGuards({
      callId: llmMod.ToolCallId('tc-breaker-read'),
      rootCallId: llmMod.ToolCallId('tc-breaker-read'),
      token: 'tok-breaker-read' as never,
      name: 'bizsim_case',
      arguments: { action: 'list' },
      signal,
      agent: leadAgent,
    })
    assert.equal(allowedRead, undefined)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    clearHostViewSession(ctx, 'sess-deep-viewer')
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Lead completes full BizSim lifecycle via the 7 typed tools with zero bash calls', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-zero-bash-')))
  const home = path.join(tmp, 'home')
  const ws = path.join(tmp, 'workspace')
  const logDir = path.join(tmp, 'logs')
  const bpFile = path.join(ws, 'BP.md')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(ws, { recursive: true })
  fs.copyFileSync(BP, bpFile)

  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const ctx = new Context()
  let bashCalls = 0
  const calledTools = new Set<string>()

  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.provide('agentPresets', { composedPreset: () => 'lead', presetForSession: () => 'lead' })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const sessionId = 'session-zero-bash-lead'
    const leadAgent = await harness.create(
      sessionMod.SessionId(sessionId),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    const runTool = async (id: string, name: string, args: Record<string, unknown>) => {
      if (name === 'bash' || name === 'pwsh') bashCalls += 1
      calledTools.add(name)
      const res = await toolTestkit.executeModelToolFixture(ctx, {
        callId: llmMod.ToolCallId(id),
        name,
        arguments: args,
        signal: AbortSignal.timeout(15_000),
        agent: leadAgent,
      })
      assert.equal(res.isError, false, `${name}(${JSON.stringify(args)}) failed: ${res.isError ? res.error.message : ''}`)
      return res.value
    }

    await runTool('zb-init', 'bizsim_case', {
      action: 'init',
      slug: 'zero-bash',
      bp: 'BP.md',
      type: 'decision_review',
      question: 'Should the plan hold?',
    })
    const runDir = path.join(ws, 'runs', 'case-zero-bash')
    await runTool('zb-enter', 'bizsim_enter_case', { run: runDir })
    const sessDir = path.join(home, 'sessions', '--zero-bash--', sessionId)
    fs.mkdirSync(sessDir, { recursive: true })
    const nowMs = Date.now()
    const childSpecs = [
      { role: 'analyst', id: 'session-zb-analyst-1', lens: null },
      { role: 'critic', id: 'session-zb-critic-1', lens: null },
      { role: 'panelist', id: 'session-zb-panelist-cfo', lens: 'cfo' },
      { role: 'panelist', id: 'session-zb-panelist-cmo', lens: 'cmo' },
      { role: 'panelist', id: 'session-zb-panelist-ops', lens: 'ops' },
      { role: 'validator', id: 'session-zb-validator-1', lens: null },
    ] as const
    for (const child of childSpecs) {
      const cDir = path.join(home, 'sessions', '--zero-bash--', child.id)
      fs.mkdirSync(cDir, { recursive: true })
      const verdictEvents = child.lens
        ? [
          { type: 'tool/call', seq: 3, time: nowMs + 13, data: { callId: `vc-${child.lens}`, name: 'write', arguments: { file_path: `panel/verdicts/${child.lens}.json`, content: '{}' } } },
          { type: 'tool/result', seq: 4, time: nowMs + 14, data: { callId: `vc-${child.lens}`, isError: false, content: 'ok' } },
        ]
        : []
      fs.writeFileSync(
        path.join(cDir, 'session.v4.jsonl'),
        `${[
          { type: 'session', id: child.id, formatVersion: 4, createdAt: nowMs + 10, cwd: ws, agentPreset: child.role, parentSession: sessionId, origin: 'subagent', delegationDepth: 1 },
          { type: 'working-directory/change', seq: 1, time: nowMs + 11, data: { cwd: runDir } },
          { type: 'system/message', seq: 2, time: nowMs + 12, data: { message: { role: 'system', content: [{ type: 'text', text: `BizSim ${child.role}` }] } } },
          ...verdictEvents,
          { type: 'assistant/message', seq: 5, time: nowMs + 15, data: { message: { role: 'assistant', content: [{ type: 'text', text: 'done' }] } } },
          { type: 'turn/end', seq: 6, time: nowMs + 16, data: { turn: 1 } },
        ].map(e => JSON.stringify(e)).join('\n')}\n`,
        'utf8',
      )
    }
    fs.writeFileSync(
      path.join(sessDir, 'session.v4.jsonl'),
      `${[
        { type: 'session', id: sessionId, formatVersion: 4, createdAt: nowMs, cwd: ws, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
        ...childSpecs.map(child => ({ type: 'subagent/catalog', data: { version: 0, childId: child.id, childCreatedAt: nowMs + 10, mode: 'one-shot' } })),
        { type: 'working-directory/change', seq: 1, time: nowMs + 1, data: { cwd: runDir } },
        { type: 'goal/change', seq: 2, time: nowMs + 2, data: { operation: 'create', goal: { id: 'goal-zb', revision: 1, objective: 'Complete zero-bash lifecycle', phase: 'complete', maxGoalRounds: 16 }, roundsStarted: 1 } },
        { type: 'system/message', seq: 3, time: nowMs + 3, data: { message: { role: 'system', content: [{ type: 'text', text: '你是 BizSim 推演主编（Lead）。' }] } } },
        {
          type: 'request/header',
          seq: 4,
          time: nowMs + 4,
          data: {
            header: {
              tools: [
                'ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator',
                'bizsim_case', 'bizsim_project', 'bizsim_transition', 'bizsim_calc', 'bizsim_state', 'bizsim_check', 'bizsim_enter_case',
              ].map(name => ({ name })),
            },
          },
        },
        { type: 'assistant/message', seq: 5, time: nowMs + 5, data: { message: { role: 'assistant', content: [{ type: 'text', text: 'OK' }] } } },
        { type: 'turn/end', seq: 6, time: nowMs + 6, data: { turn: 1 } },
      ].map(e => JSON.stringify(e)).join('\n')}\n`,
      'utf8',
    )
    await runTool('zb-session', 'bizsim_case', { action: 'session', id: sessionId })
    await runTool('zb-state', 'bizsim_state', {})

    writeFrame(runDir)
    await runTool('zb-h0', 'bizsim_transition', {
      action: 'decide',
      type: 'frame_run',
      option: 'confirm',
      owner: 'operator',
    })
    await runTool('zb-adv-framed', 'bizsim_transition', { action: 'advance', to: 'framed' })
    await runTool('zb-adv-basis', 'bizsim_transition', { action: 'advance', to: 'basis' })

    writeBasis(runDir, [
      ['B-001', 'bp_number', 'SRC-1', 'number', '600', 'EUR', 'opening', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
      ['B-002', 'assumption', 'SRC-1', 'number', '100', 'EUR/month', 'burn', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ])
    await runTool('zb-seed', 'bizsim_project', { action: 'basis_seed_sources', write: true })
    await runTool('zb-basis-write', 'bizsim_project', { action: 'basis_write' })
    const digestVal = await runTool('zb-digest', 'bizsim_case', { action: 'digest' }) as { text?: string }
    const digest = typeof digestVal.text === 'string' ? digestVal.text.trim() : ''
    assert.match(digest, /^[a-f0-9]{64}$/)
    await runTool('zb-auth', 'bizsim_transition', {
      action: 'decide',
      type: 'basis_authorize',
      option: 'approve',
      owner: 'operator',
      digest,
    })

    writeScenarios(runDir)
    await runTool('zb-calc', 'bizsim_calc', { write: true })
    await runTool('zb-adv-sim', 'bizsim_transition', { action: 'advance', to: 'simulated' })

    fs.writeFileSync(
      path.join(runDir, 'work/red-team.md'),
      '# Red team\n\n## Failure modes\n\n- Churn spike under tight cash (B-001).\n\n## Attacked assumptions\n\n- B-002 burn rate assumed flat.\n',
      'utf8',
    )
    await runTool('zb-panel-brief', 'bizsim_project', { action: 'panel_brief', write: true })
    fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
    for (const lens of ['cfo', 'cmo', 'ops']) {
      fs.writeFileSync(
        path.join(runDir, `panel/verdicts/${lens}.json`),
        JSON.stringify({
          lens,
          verdict: 'conditional',
          confidence: 3,
          top_strengths: [`${lens} strength`],
          top_risks: [`${lens} risk`],
          must_answer: [`${lens} question`],
          kill_criteria: [`${lens} kill`],
          basis_refs: ['B-001'],
        }),
        'utf8',
      )
    }
    fs.writeFileSync(
      path.join(runDir, 'panel/RUBRIC.md'),
      '# Panel rubric\n\n| criterion | weight | what good looks like |\n|---|---|---|\n| evidence | 0.4 | cites B-* |\n',
      'utf8',
    )
    await runTool('zb-panel-tally', 'bizsim_project', { action: 'panel_tally', write: true })
    writeAssessment(runDir)
    writePevLane(runDir, 'pev/a', 1, 'pass')
    syncEvidenceHeaders(runDir)
    await runTool('zb-adv-rev', 'bizsim_transition', { action: 'advance', to: 'reviewed' })

    await runTool('zb-h1', 'bizsim_transition', {
      action: 'decide',
      type: 'review_route',
      option: 'finalize',
      owner: 'operator',
    })
    await runTool('zb-h2', 'bizsim_transition', {
      action: 'decide',
      type: 'candidate_disposition',
      option: 'adopt',
      owner: 'operator',
    })
    await runTool('zb-brief-write', 'bizsim_project', { action: 'brief_write', write: true })
    writeFinal(runDir)
    await runTool('zb-brief-sync', 'bizsim_project', { action: 'brief_sync_final' })
    for (const gate of ['brief', 'final', 'trace'] as const) {
      const checked = await runTool(`zb-check-${gate}`, 'bizsim_check', { gate }) as { ok: boolean; errors: string[] }
      assert.equal(checked.ok, true, `expected bizsim_check(${gate}) pass, got: ${checked.errors.join('; ')}`)
    }

    await runTool('zb-adv-closed', 'bizsim_transition', { action: 'advance', to: 'closed' })
    fs.appendFileSync(
      path.join(sessDir, 'session.v4.jsonl'),
      `${JSON.stringify({
        seq: 7,
        type: 'deliverables/presented',
        data: { callId: 'zb-present', turn: 1, files: [{ path: path.join(runDir, 'deliverables/FINAL.md'), description: 'brief' }] },
      })}\n`,
      'utf8',
    )
    appendPresentReceipt(
      runDir,
      makePresentReceipt({
        sessionId,
        seq: 7,
        callId: 'zb-present',
        turn: 1,
        caseDir: runDir,
        file: path.join(runDir, 'deliverables/FINAL.md'),
      }),
    )
    await runTool('zb-publish', 'bizsim_transition', { action: 'publish' })

    const finalState = readState(runDir)
    assert.equal(finalState.phase, 'closed')
    assert.equal(finalState.status, 'accepted_working_view')
    assert.equal(bashCalls, 0)
    assert.deepEqual([...calledTools].sort(), [
      'bizsim_calc',
      'bizsim_case',
      'bizsim_check',
      'bizsim_enter_case',
      'bizsim_project',
      'bizsim_state',
      'bizsim_transition',
    ])
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('bizsim_methods exposes 5-engine manifests/guides pre-case and in-case to Lead only and bizsim_case method_set switches safely', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-methods-tool-')))
  const ws = path.join(tmp, 'workspace')
  const logDir = path.join(tmp, 'logs')
  fs.mkdirSync(ws, { recursive: true })
  fs.writeFileSync(path.join(ws, 'BP.md'), '# BP\nSeasonal wholesale stock plan.\n', 'utf8')
  const ctx = new Context()
  const viewerSid = 'sess-methods-viewer'
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    const presetBySession = new Map<string, string>()
    ctx.provide('agentPresets', {
      presetForSession: (session: { header?: { id?: string } }) => presetBySession.get(session?.header?.id ?? ''),
    })
    const { adapter } = makeTurnAdapter([])
    ctx.llm.registerAdapter(['mock'], adapter)
    const fiber = ctx.plugin(bizsimHost, {
      hostLog: { logDir },
      credentials: { enabled: false },
      defaultWorkspace: { enabled: false },
    })
    await fiber.await()

    // 1. ctx.bizsim exposes manifest/guide/describe queries cleanly.
    const svc = createBizSimHostService()
    assert.equal(svc.listMethodManifests().length, 5)
    assert.equal(svc.getMethodManifest('funnel-cohort').artifact_file, 'scenarios/funnel-cohort.json')
    assert.match(svc.getMethodGuide('pricing-channel-mix'), /pricing-channel-mix/)
    assert.equal(svc.describeMethod('inventory-working-capital').minimal_example.schema, 'bizsim-inventory-wc/1')

    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const signal = new AbortController().signal

    // 2. Unbound non-viewer Lead on an empty workspace sees bizsim_methods and queries all 5 engines.
    const leadSid = 'sess-methods-lead'
    presetBySession.set(leadSid, 'lead')
    const leadAgent = await harness.create(
      sessionMod.SessionId(leadSid),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    await setAgentWorkingDir(ctx, leadAgent, ws)
    const emptyWsTools = ctx.tools.getAll(leadAgent).map(d => d.name).filter(n => n.startsWith('bizsim_')).sort()
    assert.deepEqual(emptyWsTools, ['bizsim_case', 'bizsim_methods'])

    const listed = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-list'),
      name: 'bizsim_methods',
      arguments: { action: 'list' },
      signal,
      agent: leadAgent,
    })
    assert.equal(listed.isError, false)
    const listText = !listed.isError ? listed.content.map(c => ('text' in c ? c.text : '')).join('') : ''
    const listJson = JSON.parse(listText) as { action: string; methods: Array<{ id: string }>; detail: null }
    assert.equal(listJson.action, 'list')
    assert.equal(listJson.methods.length, 5)
    assert.equal(listJson.detail, null)

    const described = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-desc'),
      name: 'bizsim_methods',
      arguments: { action: 'describe', method: 'funnel-cohort' },
      signal,
      agent: leadAgent,
    })
    assert.equal(described.isError, false)
    const descText = !described.isError ? described.content.map(c => ('text' in c ? c.text : '')).join('') : ''
    const descJson = JSON.parse(descText) as {
      action: string
      detail: { id: string; guide_markdown: string; minimal_example: { schema: string } } | null
    }
    assert.equal(descJson.action, 'describe')
    assert.equal(descJson.detail?.id, 'funnel-cohort')
    assert.equal(descJson.detail?.minimal_example.schema, 'bizsim-funnel-cohort/1')
    assert.match(descJson.detail?.guide_markdown ?? '', /funnel-cohort/)

    // Unknown method / missing method fail closed.
    const badDesc = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-bad'),
      name: 'bizsim_methods',
      arguments: { action: 'describe', method: 'monte-carlo' },
      signal,
      agent: leadAgent,
    })
    assert.equal(badDesc.isError, true)

    // 3. Workers, subagents spoofing lead, and read-only viewers are hidden and denied with BIZSIM_TOOL_ROLE_DENIED.
    const methodsDef = toolDefinition(ctx, 'bizsim_methods')
    const workerSid = 'sess-methods-worker'
    presetBySession.set(workerSid, 'analyst')
    const worker = await harness.create(
      sessionMod.SessionId(workerSid),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    assert.equal(ctx.tools.getAll(worker).some(d => d.name === 'bizsim_methods'), false)
    const workerDenied = await toolTestkit.executeDefinitionFixture(ctx, methodsDef, {
      callId: llmMod.ToolCallId('tc-methods-worker-deny'),
      name: 'bizsim_methods',
      arguments: { action: 'list' },
      signal,
      agent: worker,
    })
    assert.equal(workerDenied.isError, true)
    if (workerDenied.isError) assert.equal(workerDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)

    const spoofSubagent = {
      session: { header: { id: 'sess-methods-spoof', origin: 'subagent', agentPreset: 'lead', cwd: ws } },
    }
    const spoofDenied = await toolTestkit.executeDefinitionFixture(ctx, methodsDef, {
      callId: llmMod.ToolCallId('tc-methods-spoof-deny'),
      name: 'bizsim_methods',
      arguments: { action: 'list' },
      signal,
      agent: spoofSubagent as never,
    })
    assert.equal(spoofDenied.isError, true)
    if (spoofDenied.isError) assert.equal(spoofDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)

    markHostViewSession(ctx, viewerSid)
    presetBySession.set(viewerSid, 'lead')
    const viewer = await harness.create(
      sessionMod.SessionId(viewerSid),
      { provider: 'mock', model: 'test-model' },
      { cwd: ws },
    )
    assert.equal(ctx.tools.getAll(viewer).some(d => d.name === 'bizsim_methods'), false)
    const viewerDenied = await toolTestkit.executeDefinitionFixture(ctx, methodsDef, {
      callId: llmMod.ToolCallId('tc-methods-viewer-deny'),
      name: 'bizsim_methods',
      arguments: { action: 'list' },
      signal,
      agent: viewer,
    })
    assert.equal(viewerDenied.isError, true)
    if (viewerDenied.isError) assert.equal(viewerDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    clearHostViewSession(ctx, viewerSid)

    // 4. Case-level bizsim_case(method_set) refuses when unbound, succeeds in active pre-auth case, and refuses unknown methods.
    const unboundSet = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-case-method-set-unbound'),
      name: 'bizsim_case',
      arguments: { action: 'method_set', method: 'inventory-working-capital' },
      signal,
      agent: leadAgent,
    })
    assert.equal(unboundSet.isError, true)
    if (unboundSet.isError) assert.equal(unboundSet.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)

    const initRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-init'),
      name: 'bizsim_case',
      arguments: { action: 'init', slug: 'methods-switch', bp: 'BP.md', type: 'quick_review' },
      signal,
      agent: leadAgent,
    })
    assert.equal(initRes.isError, false)
    const runDir = path.join(ws, 'runs', 'case-methods-switch')
    const enterRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-enter'),
      name: 'bizsim_enter_case',
      arguments: { run: runDir },
      signal,
      agent: leadAgent,
    })
    assert.equal(enterRes.isError, false)
    const switched = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-set'),
      name: 'bizsim_case',
      arguments: { action: 'method_set', method: 'inventory-working-capital', reason: 'MOQ stocking cycle' },
      signal,
      agent: leadAgent,
    })
    assert.equal(switched.isError, false)
    assert.equal(readState(runDir).simulation?.method, 'inventory-working-capital')

    // In-case Lead still invokes bizsim_methods cleanly.
    const inCaseDesc = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-incase-desc'),
      name: 'bizsim_methods',
      arguments: { action: 'describe', method: 'pricing-channel-mix' },
      signal,
      agent: leadAgent,
    })
    assert.equal(inCaseDesc.isError, false)

    // Unbound non-workspace (empty cwd) and unbound runDir-cwd sessions are denied bizsim_methods.
    const noCwdLead = { session: { header: { id: 'sess-no-cwd-lead', agentPreset: 'lead', cwd: '' } } }
    const noCwdDenied = await toolTestkit.executeDefinitionFixture(ctx, methodsDef, {
      callId: llmMod.ToolCallId('tc-methods-nocwd-deny'),
      name: 'bizsim_methods',
      arguments: { action: 'list' },
      signal,
      agent: noCwdLead as never,
    })
    assert.equal(noCwdDenied.isError, true)
    if (noCwdDenied.isError) assert.equal(noCwdDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)

    const legacyRunCwdLead = { session: { header: { id: 'sess-legacy-runcwd', agentPreset: 'lead', cwd: runDir } } }
    const legacyDenied = await toolTestkit.executeDefinitionFixture(ctx, methodsDef, {
      callId: llmMod.ToolCallId('tc-methods-legacy-deny'),
      name: 'bizsim_methods',
      arguments: { action: 'list' },
      signal,
      agent: legacyRunCwdLead as never,
    })
    assert.equal(legacyDenied.isError, true)
    if (legacyDenied.isError) assert.equal(legacyDenied.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)

    // bizsim_case(method_set) refuses missing/unknown methods, worker/subagent/viewer callers, and post-basis_authorize runs.
    const missingMethodSet = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-set-missing'),
      name: 'bizsim_case',
      arguments: { action: 'method_set' },
      signal,
      agent: leadAgent,
    })
    assert.equal(missingMethodSet.isError, true)

    const unknownMethodSet = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-set-unknown'),
      name: 'bizsim_case',
      arguments: { action: 'method_set', method: 'monte-carlo' },
      signal,
      agent: leadAgent,
    })
    assert.equal(unknownMethodSet.isError, true)
    assert.equal(readState(runDir).simulation?.method, 'inventory-working-capital')

    const caseDef = toolDefinition(ctx, 'bizsim_case')
    for (const [label, caller] of [
      ['worker', worker],
      ['subagent', spoofSubagent as never],
    ] as const) {
      const deniedSet = await toolTestkit.executeDefinitionFixture(ctx, caseDef, {
        callId: llmMod.ToolCallId(`tc-methods-set-${label}-deny`),
        name: 'bizsim_case',
        arguments: { action: 'method_set', method: 'funnel-cohort' },
        signal,
        agent: caller,
      })
      assert.equal(deniedSet.isError, true)
      if (deniedSet.isError) assert.equal(deniedSet.error.info?.code, BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED)
    }

    // Post-basis_authorize lock: setting basis_digest blocks further bizsim_case(method_set) mutations.
    mutateState(runDir, (draft) => {
      draft.phase = 'basis'
      draft.basis_digest = 'a'.repeat(64)
    })
    const postAuthSet = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-methods-set-post-auth'),
      name: 'bizsim_case',
      arguments: { action: 'method_set', method: 'funnel-cohort' },
      signal,
      agent: leadAgent,
    })
    assert.equal(postAuthSet.isError, true)
    assert.equal(readState(runDir).simulation?.method, 'inventory-working-capital')
  } finally {
    clearHostViewSession(ctx, viewerSid)
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
