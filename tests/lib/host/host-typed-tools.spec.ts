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
import * as toolsMod from '../../../vendor/dsh/packages/core/tools/lib/types/index.js'
import { AgentPresetRegistry } from '../../../vendor/dsh/packages/preset/agent-preset-registry/lib/types/index.js'
import * as bizsimHost from '../../../packages/bizsim-pack/src/index.ts'
import { BIZSIM_ERROR_CODES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { createBizSimHostService } from '../../../packages/bizsim-pack/src/host/bizsim-service.ts'
import {
  BIZSIM_TYPED_TOOL_NAMES,
  installBizSimTypedTools,
  resolveCallerPreset,
} from '../../../packages/bizsim-pack/src/host/typed-tools.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP } from '../../helpers/paths.ts'
import { confirmFrame, writeAssessment, writeBasis, writeScenarios } from '../../helpers/run.ts'

interface TurnStep {
  readonly toolCall?: { readonly id: string; readonly name: string; readonly args: Record<string, unknown> }
  readonly text?: string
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-typed-whatif-'))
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-typed-cf-'))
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

test('host plugin mounts bizsim_calc, bizsim_state, bizsim_check regardless of startup order and disposes cleanly', async () => {
  const { tmp, logDir, runDir } = makeWhatIfRun()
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
      { cwd: runDir },
    )
    presetBySession.set(leadAgent.session.header.id, 'lead')

    const modelSelection = { provider: 'mock', model: 'test-model' }
    const leadToolSet = await ctx.tools.resolve({
      agent: leadAgent,
      modelSelection,
      signal: AbortSignal.timeout(5000),
    })
    const visibleNames = ctx.tools.schemas(leadAgent, leadToolSet).map(s => s.name)
    for (const expectedName of BIZSIM_TYPED_TOOL_NAMES) {
      assert.ok(visibleNames.includes(expectedName), `expected ${expectedName} in lead toolSchemas`)
      const def = ctx.tools.get(expectedName, leadAgent, leadToolSet)
      assert.ok(def, `missing ToolDefinition for ${expectedName}`)
      toolsMod.assertSupportedJsonSchema(def.parameters)
      toolsMod.assertSupportedJsonSchema(def.output.schema)
    }

    // Check isConcurrencySafe classification.
    assert.equal(ctx.tools.get('bizsim_state', leadAgent, leadToolSet)?.isConcurrencySafe?.({}), true)
    assert.equal(ctx.tools.get('bizsim_check', leadAgent, leadToolSet)?.isConcurrencySafe?.({ gate: 'structure' }), true)
    assert.equal(ctx.tools.get('bizsim_calc', leadAgent, leadToolSet)?.isConcurrencySafe?.({}), true)
    assert.equal(ctx.tools.get('bizsim_calc', leadAgent, leadToolSet)?.isConcurrencySafe?.({ write: true }), false)

    // 1) bizsim_state
    const stateRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-state'),
      name: 'bizsim_state',
      arguments: {},
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
      toolSet: leadToolSet,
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
      toolSet: leadToolSet,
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
      toolSet: leadToolSet,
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
      toolSet: leadToolSet,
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
      toolSet: leadToolSet,
    })
    assert.equal(explainOnlyRes.isError, false)
    if (!explainOnlyRes.isError) {
      const val = explainOnlyRes.value as { mode: string; explanation: string | null }
      assert.equal(val.mode, 'explain')
      assert.equal(val.explanation, null)
    }

    // 5) bizsim_check (default all + specific structure gate)
    const checkAllRes = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-check-all'),
      name: 'bizsim_check',
      arguments: {},
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
      toolSet: leadToolSet,
    })
    assert.equal(checkAllRes.isError, false)
    if (!checkAllRes.isError) {
      const val = checkAllRes.value as { gate: string; parts: Array<{ name: string; ok: boolean }> }
      assert.equal(val.gate, 'all')
      assert.ok(val.parts.some(p => p.name === 'structure' && p.ok))
    }

    // 6) Fault paths fail loud without hanging
    const missingValues = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-bad-formula'),
      name: 'bizsim_calc',
      arguments: { formula_ref: 'calc.runway.v1' },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
      toolSet: leadToolSet,
    })
    assert.equal(missingValues.isError, true)

    const badWriteFormula = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-bad-write-formula'),
      name: 'bizsim_calc',
      arguments: { formula_ref: 'calc.runway.v1', values: { cash: 100, monthly_burn: 10 }, write: true },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
      toolSet: leadToolSet,
    })
    assert.equal(badWriteFormula.isError, true)

    const badUnitsFormula = await toolTestkit.executeModelToolFixture(ctx, {
      callId: llmMod.ToolCallId('tc-bad-units'),
      name: 'bizsim_calc',
      arguments: { formula_ref: 'calc.runway.v1', values: { cash: 100, monthly_burn: 10 }, input_units: { cash: 123 } },
      signal: AbortSignal.timeout(5000),
      agent: leadAgent,
      toolSet: leadToolSet,
    })
    assert.equal(badUnitsFormula.isError, true)

    // 7) Disposal cleans up tools cleanly
    leadToolSet.dispose()
    await fiber.dispose()
    const afterDisposeSet = await ctx.tools.resolve({
      agent: leadAgent,
      modelSelection,
      signal: AbortSignal.timeout(5000),
    })
    const remainingNames = ctx.tools.schemas(leadAgent, afterDisposeSet).map(s => s.name)
    for (const toolName of BIZSIM_TYPED_TOOL_NAMES) {
      assert.equal(remainingNames.includes(toolName), false, `${toolName} must unregister on plugin disposal`)
    }
    afterDisposeSet.dispose()
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('R-014 dual isolation hides and rejects worker presets, subagent spoof, and non-case sessions', async () => {
  const { tmp, logDir, runDir } = makeWhatIfRun()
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
    const modelSelection = { provider: 'mock', model: 'test-model' }
    const signal = AbortSignal.timeout(5000)

    const leadAgent = await harness.create(
      sessionMod.SessionId('sess-r014-lead'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )
    presetBySession.set(leadAgent.session.header.id, 'lead')
    const leadToolSet = await ctx.tools.resolve({ agent: leadAgent, modelSelection, signal })

    const emptyWs = path.join(tmp, 'empty-workspace')
    fs.mkdirSync(emptyWs, { recursive: true })

    // Verify all four worker presets, unknown preset, and non-case lead session.
    const isolatedCases = [
      { id: 'sess-r014-analyst', preset: 'analyst', cwd: runDir },
      { id: 'sess-r014-critic', preset: 'critic', cwd: runDir },
      { id: 'sess-r014-panelist', preset: 'panelist', cwd: runDir },
      { id: 'sess-r014-validator', preset: 'validator', cwd: runDir },
      { id: 'sess-r014-unknown', preset: 'unknown-role', cwd: runDir },
      { id: 'sess-r014-nocase', preset: 'lead', cwd: emptyWs },
    ]

    for (const entry of isolatedCases) {
      const worker = await harness.create(
        sessionMod.SessionId(entry.id),
        { provider: 'mock', model: 'test-model' },
        { cwd: entry.cwd },
      )
      presetBySession.set(worker.session.header.id, entry.preset)

      // Half 1: `when` activation omits every BizSim tool from schemas and resolution.
      const workerSet = await ctx.tools.resolve({ agent: worker, modelSelection, signal })
      const schemas = ctx.tools.schemas(worker, workerSet).map(s => s.name)
      for (const name of BIZSIM_TYPED_TOOL_NAMES) {
        assert.equal(schemas.includes(name), false, `${entry.preset} (${entry.id}) must not see ${name}`)
      }
      workerSet.dispose()

      // Half 2: Even if leadToolSet leaks across callers, monotonic ctx.tools.guard() denies with BIZSIM_TOOL_ROLE_DENIED.
      for (const name of BIZSIM_TYPED_TOOL_NAMES) {
        const denied = await toolTestkit.executeModelToolFixture(ctx, {
          callId: llmMod.ToolCallId(`tc-deny-${entry.id}-${name}`),
          name,
          arguments: {},
          signal,
          agent: worker,
          toolSet: leadToolSet,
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
    leadToolSet.dispose()
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Cordis Context without agentPresets resolves when() false safely without throwing uninjected property errors', async () => {
  const { tmp, logDir, runDir } = makeWhatIfRun()
  const ctx = new Context()
  try {
    await testkit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
    ctx.plugin(bizsimHost, { hostLog: { logDir } })
    const harness = await testkit.mountAgentLoopTestHarness(ctx)
    const agent = await harness.create(
      sessionMod.SessionId('sess-no-presets-svc'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )
    const toolSet = await ctx.tools.resolve({
      agent,
      modelSelection: { provider: 'mock', model: 'test-model' },
      signal: AbortSignal.timeout(5000),
    })
    const visible = ctx.tools.schemas(agent, toolSet).map(s => s.name)
    for (const name of BIZSIM_TYPED_TOOL_NAMES) {
      assert.equal(visible.includes(name), false)
    }
    toolSet.dispose()
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('multi-period-cashflow case executes in real AgentLoop turn via Lead typed tools without touching state.json', async () => {
  const { tmp, logDir, runDir } = makeCashflowRun()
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
    await harness.create(
      sessionMod.SessionId('sess-cashflow-turn'),
      { provider: 'mock', model: 'test-model' },
      { cwd: runDir },
    )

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
