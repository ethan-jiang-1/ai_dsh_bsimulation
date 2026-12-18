import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { at } from '../helpers/paths.ts'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
import { summarizeSessionLog } from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { checkTrace } from '../../packages/bizsim-pack/src/lib/gates/trace.ts'

const PATCH = at('packages/bizsim-pack/cordis.patch.yml')
const CLIENT = at('packages/bizsim-pack/lib/client.js')

/** Built Node half of upstream agent-preset-registry; the Config the bundle row validates against. */
const UPSTREAM_PRESET_REGISTRY = at('vendor/dsh/packages/preset/agent-preset-registry/lib/index.js')

interface BundleEntry {
  id?: string
  name?: string
  disabled?: boolean
  config?: {
    default?: string
    [key: string]: unknown
  }
  entries?: BundleEntry[]
}

interface IncludeModule {
  applyEntryPatches: (
    base: BundleEntry[],
    patches: BundleEntry[],
    warn: (message: string, ...args: unknown[]) => void,
  ) => { data: BundleEntry[] }
  parseEntryYaml: (content: string) => unknown
}

interface PresetRegistryModule {
  AgentPresetRegistry?: {
    Config?: {
      dict?: {
        default: { meta: { required?: boolean } }
        selectedDefault: { meta: { volatile?: boolean } }
        [key: string]: unknown
      }
    }
  }
}

function flattenEntries(entries: readonly BundleEntry[], out: BundleEntry[] = []): BundleEntry[] {
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    out.push(entry)
    if (Array.isArray(entry.entries)) flattenEntries(entry.entries, out)
  }
  return out
}

async function composeWebBundleWithPack(extraPatches: BundleEntry[] = []): Promise<{ entries: BundleEntry[]; warnings: string[] }> {
  const { applyEntryPatches, parseEntryYaml } = (await import(at('vendor/dsh/vendor/include/lib/index.js'))) as IncludeModule
  const readPatches = (relPath: string): BundleEntry[] => {
    const parsed = parseEntryYaml(fs.readFileSync(at(relPath), 'utf8'))
    return Array.isArray(parsed) ? (parsed as BundleEntry[]) : []
  }
  const warnings: string[] = []
  const patches: BundleEntry[] = [
    ...readPatches('vendor/dsh/packages/bundle/base/cordis.patch.yml'),
    ...readPatches('vendor/dsh/packages/bundle/web-app/cordis.patch.yml'),
    ...readPatches('vendor/dsh/packages/bundle/web-app/cua.patch.yml'),
    ...readPatches('packages/bizsim-pack/cordis.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/lead/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/analyst/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/critic/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/panelist/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/validator/preset.patch.yml'),
    ...extraPatches,
  ]
  const entries = applyEntryPatches([], patches, (message, ...args) => {
    warnings.push(`${message} ${args.map(String).join(' ')}`.trim())
  }).data
  return { entries, warnings }
}

test('the bundle defaults agent preset to lead and disables ui-agent-preset while user overrides win', async () => {
  const patch = fs.readFileSync(PATCH, 'utf8')
  assert.match(
    patch,
    /^- id: agent-preset-registry\n  name: '@deepseek-ai\/dsh-agent-preset-registry'\n  config:\n    default: lead$/m,
    'cordis.patch.yml must set default: lead through agent-preset-registry Config; a profile or user preference wins',
  )
  const registryBlock = patch.split(/^- id: agent-preset-registry\n/m)[1]?.split(/\n(?=\S)/)[0]
  assert.ok(registryBlock, 'agent-preset-registry override block must exist')
  assert.doesNotMatch(registryBlock, /disabled/, 'agent-preset-registry must remain enabled')

  const { entries, warnings } = await composeWebBundleWithPack()
  assert.deepEqual(warnings, [], `unexpected patch warnings: ${warnings.join('; ')}`)
  const byId = new Map<string, BundleEntry>(
    flattenEntries(entries).filter((e): e is BundleEntry & { id: string } => typeof e.id === 'string').map(e => [e.id, e]),
  )

  assert.equal(byId.get('agent-preset-registry')?.config?.default, 'lead')
  assert.equal(byId.get('ui-agent-preset')?.disabled, true, 'ui-agent-preset must be disabled by default')

  // All internal BizSim presets + lead must stay mounted in the composed registry.
  for (const presetId of ['preset-lead', 'preset-analyst', 'preset-critic', 'preset-panelist', 'preset-validator']) {
    assert.ok(byId.get(presetId), `preset row ${presetId} must stay registered for orchestration`)
  }

  // User profile patch or Settings override wins cleanly over bundle defaults.
  const overridden = await composeWebBundleWithPack([
    { id: 'agent-preset-registry', name: '@deepseek-ai/dsh-agent-preset-registry', config: { default: 'standard' } },
    { id: 'ui-agent-preset', disabled: false },
  ])
  assert.deepEqual(overridden.warnings, [])
  const overriddenById = new Map<string, BundleEntry>(
    flattenEntries(overridden.entries).filter((e): e is BundleEntry & { id: string } => typeof e.id === 'string').map(e => [e.id, e]),
  )
  assert.equal(overriddenById.get('agent-preset-registry')?.config?.default, 'standard')
  assert.equal(overriddenById.get('ui-agent-preset')?.disabled, false)
})

test('the pack client never mutates selectedDefault or writes profile preset patches', () => {
  const source = fs.readFileSync(CLIENT, 'utf8')
  assert.doesNotMatch(source, /selectedDefault/, 'Settings owns selectedDefault; the pack client must not write it')
})

test('upstream AgentPresetRegistry Config keeps the wholesale row override safe', async () => {
  const { AgentPresetRegistry } = (await import(UPSTREAM_PRESET_REGISTRY)) as PresetRegistryModule
  const Config = AgentPresetRegistry?.Config
  assert.ok(Config && Config.dict && typeof Config.dict === 'object', 'expected Schemastery object Config on upstream AgentPresetRegistry')
  assert.deepEqual(
    Object.keys(Config.dict),
    ['default', 'selectedDefault'],
    'upstream AgentPresetRegistry.Config gained, renamed, or reordered fields; review cordis.patch.yml override',
  )
  assert.equal(Config.dict.selectedDefault.meta.volatile, true, 'selectedDefault must stay volatile so Settings overrides bundle default')
})

test('a Lead goal created before intake questions satisfies goal authority across question-reply and the trace gate', async () => {
  const leadPatch = fs.readFileSync(at('packages/bizsim-pack/presets/lead/preset.patch.yml'), 'utf8')
  const startSkill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')

  // Contract alignment: Lead persona & start skill must instruct creating the durable goal
  // on the initial substantive direct human turn BEFORE any triage/H0 ask_user_question,
  // because user-question-reply turns lack create_goal authority under DSH 0.3.0.
  assert.match(
    leadPatch,
    /问前建.*问询回复无建权限/,
    'presets/lead/preset.patch.yml must warn that create_goal runs before ask_user_question because question replies lack create_goal authority',
  )
  assert.match(
    startSkill,
    /call `create_goal` before any triage or H0 `ask_user_question`/,
    'presets/lead/skills/start/SKILL.md must require calling create_goal before any triage or H0 ask_user_question',
  )
  assert.match(
    startSkill,
    /user-question-reply|question[- ]card reply/i,
    'presets/lead/skills/start/SKILL.md must explain why create_goal cannot be deferred until after question replies',
  )

  // Real DSH 0.3.0 authority seam proof: requireDirectHuman + goalToolTurnProjectionDefinition + checkTrace
  const { goalToolTurnProjectionDefinition } = await import(
    at('vendor/dsh/packages/goal/tool-goal/src/projection.ts'),
  ) as {
    goalToolTurnProjectionDefinition: {
      init: () => unknown
      apply: (state: unknown, event: Record<string, unknown>) => unknown
    }
  }
  const { requireDirectHuman, completionAuthority } = await import(
    at('vendor/dsh/packages/goal/tool-goal/src/authority.ts'),
  ) as {
    requireDirectHuman: (ctx: unknown, execution: { agent: unknown; turn: unknown }) => void
    completionAuthority: (ctx: unknown, execution: { agent: unknown; turn: unknown }) => { kind: string }
  }

  const foldTurn = (events: Array<Record<string, unknown>>) => {
    let state = goalToolTurnProjectionDefinition.init()
    for (const event of events) state = goalToolTurnProjectionDefinition.apply(state, event)
    return state
  }

  const turn1Direct = foldTurn([
    { type: 'turn/start' },
    { type: 'user/message', data: { source: { kind: 'user' } } },
  ])
  const turn2QuestionReply = foldTurn([
    { type: 'turn/start' },
    { type: 'user/message', data: { source: { kind: 'user-question-reply', callId: 'call-triage', outcome: 'answered' } } },
  ])
  const turn3GoalRound = foldTurn([
    { type: 'turn/start' },
    { type: 'user/message', data: { source: { kind: 'goal', goalId: 'goal-intake-1', revision: 1, round: 1 } } },
  ])

  const leadAgent = { id: 'lead-1', session: { header: { origin: 'user' } } }
  const subAgent = { id: 'analyst-1', session: { header: { origin: 'subagent' } } }
  const mockCtx = {
    agents: {
      get: (id: string) => (id === 'lead-1' ? leadAgent : id === 'analyst-1' ? subAgent : undefined),
    },
    goals: {
      get: (agent: unknown) =>
        agent === leadAgent ? { id: 'goal-intake-1', revision: 1, roundsStarted: 1 } : undefined,
    },
  }

  // Negative controls: question-card reply (create and complete) and subagent sessions are rejected.
  assert.throws(
    () => { requireDirectHuman(mockCtx, { agent: leadAgent, turn: turn2QuestionReply }) },
    /direct human turn/,
  )
  assert.throws(
    () => { completionAuthority(mockCtx, { agent: leadAgent, turn: turn2QuestionReply }) },
    /direct human turn or the current goal round/,
  )
  assert.throws(
    () => { requireDirectHuman(mockCtx, { agent: subAgent, turn: turn1Direct }) },
    /direct human turn/,
  )

  // Positive control: Turn 1 creates goal pre-ask -> question-reply progresses intake -> goal round completes cleanly -> trace passes.
  assert.doesNotThrow(() => { requireDirectHuman(mockCtx, { agent: leadAgent, turn: turn1Direct }) })
  assert.equal(completionAuthority(mockCtx, { agent: leadAgent, turn: turn3GoalRound }).kind, 'goal-round')

  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bug806-')))
  try {
    const home = path.join(tmp, 'home')
    const prevHome = process.env.DSH_HOME
    process.env.DSH_HOME = home
    try {
      const ws = path.join(tmp, 'ws')
      const runDir = path.join(ws, 'runs/case-goal-intake')
      fs.mkdirSync(path.join(home, 'sessions/default/session-lead-intake'), { recursive: true })
      fs.mkdirSync(path.join(runDir, 'human'), { recursive: true })
      fs.writeFileSync(path.join(runDir, 'human/FEEDBACK.md'), '# Feedback\n')
      fs.writeFileSync(
        path.join(runDir, 'state.json'),
        JSON.stringify({
          run_id: 'case-goal-intake',
          run_type: 'quick_review',
          language: 'zh',
          run_schema_version: 12,
          created_with: '0.7.1',
          simulation: { method: 'multi-period-cashflow', method_version: 1 },
          agent_pack: packIdentity(),
          phase: 'closed',
          status: 'accepted_working_view',
          iteration: 1,
          bp_sha256: '0'.repeat(64),
          basis_digest: null,
          active_decision: null,
          active_candidate: null,
          session_id: 'session-lead-intake',
          created_at: '2026-12-16T00:00:00Z',
          updated_at: '2026-12-16T00:01:00Z',
          revision: 1,
        }),
      )

      const writeChild = (id: string, preset: string) => {
        const dir = path.join(home, 'sessions/default', id)
        fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(
          path.join(dir, 'session.v4.jsonl'),
          [
            JSON.stringify({ type: 'session', id, origin: 'subagent', agentPreset: preset, parentSession: 'session-lead-intake', cwd: runDir }),
            JSON.stringify({ type: 'assistant/message', data: { message: { content: `${preset} done` } } }),
            JSON.stringify({ type: 'turn/end', data: { reason: 'completed' } }),
          ].join('\n') + '\n',
        )
      }
      writeChild('session-child-a', 'analyst')
      writeChild('session-child-c', 'critic')

      const leadLog = path.join(home, 'sessions/default/session-lead-intake/session.v4.jsonl')
      fs.writeFileSync(
        leadLog,
        [
          JSON.stringify({ type: 'session', id: 'session-lead-intake', cwd: ws, agentPreset: 'lead' }),
          JSON.stringify({ type: 'tools/changed', data: { tools: ['ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator', 'create_goal', 'update_goal'] } }),
          JSON.stringify({ type: 'subagent/catalog', data: { childId: 'session-child-a' } }),
          JSON.stringify({ type: 'subagent/catalog', data: { childId: 'session-child-c' } }),
          JSON.stringify({ type: 'workspace-root/change', data: { cwd: runDir } }),
          JSON.stringify({ type: 'user/message', data: { source: { kind: 'user' }, message: { content: 'Evaluate BP' } } }),
          JSON.stringify({ type: 'goal/change', data: { goal: { id: 'goal-intake-1', objective: 'Publish brief with H0/H1/H2', phase: 'active', maxGoalRounds: 12, revision: 1 }, roundsStarted: 0 } }),
          JSON.stringify({ type: 'turn/end', data: { reason: 'completed' } }),
          JSON.stringify({ type: 'turn/start' }),
          JSON.stringify({ type: 'user/message', data: { source: { kind: 'user-question-reply', callId: 'call-triage', outcome: 'answered' }, message: { content: 'Confirmed scope' } } }),
          JSON.stringify({ type: 'assistant/message', data: { message: { content: 'Proceeding with brief' } } }),
          JSON.stringify({ type: 'turn/end', data: { reason: 'completed' } }),
          JSON.stringify({ type: 'turn/start' }),
          JSON.stringify({ type: 'user/message', data: { source: { kind: 'goal', goalId: 'goal-intake-1', revision: 1, round: 1 }, message: { content: 'Goal round completion' } } }),
          JSON.stringify({ type: 'goal/change', data: { goal: { id: 'goal-intake-1', objective: 'Publish brief with H0/H1/H2', phase: 'complete', maxGoalRounds: 12, revision: 2 }, roundsStarted: 1 } }),
          JSON.stringify({ type: 'assistant/message', data: { message: { content: 'Published brief' } } }),
          JSON.stringify({ type: 'turn/end', data: { reason: 'completed' } }),
        ].join('\n') + '\n',
      )

      const summary = summarizeSessionLog(leadLog)
      assert.equal(summary.goal?.phase, 'complete')
      const trace = checkTrace(runDir)
      assert.equal(trace.ok, true, `expected trace gate pass, got: ${trace.errors.join('; ')}`)

      // Missing goal negative control: omitting goal/change fails checkRunGoal on close.
      fs.writeFileSync(
        leadLog,
        fs.readFileSync(leadLog, 'utf8')
          .split('\n')
          .filter(line => !line.includes('"goal/change"'))
          .join('\n'),
      )
      const missingGoalTrace = checkTrace(runDir)
      assert.equal(missingGoalTrace.ok, false)
      assert.ok(
        missingGoalTrace.errors.some(err => err.includes('no run goal recorded in the Lead log')),
        `expected missing goal error, got: ${missingGoalTrace.errors.join('; ')}`,
      )
    } finally {
      if (prevHome === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = prevHome
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
