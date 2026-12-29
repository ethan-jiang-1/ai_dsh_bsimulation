import path from 'node:path'
import { GATES } from '../lib/check.ts'
import { deriveGateHints } from '../lib/gate-hints.ts'
import { readJsonObject } from '../lib/read.ts'
import { languageOf, readState } from '../lib/state.ts'
import { isRecord } from '../lib/value.ts'
import { BIZSIM_ERROR_CODES } from '../shared/contracts.ts'
import { createBizSimHostService, type BizSimHostService } from './bizsim-service.ts'
import { flushBufferedAsksForSession } from './ask-receipts.ts'
import {
  BIZSIM_DEEP_TOOL_NAMES,
  WORKSPACE_CASE_ACTIONS,
  buildCaseTool,
  buildProjectTool,
  buildTransitionTool,
  type BizSimDeepToolName,
} from './deep-tools.ts'
import { readGateStreakHint, type RetryBreakerTracker } from './retry-breaker.ts'
import { hostService, type HostLoggerContext } from './trace-log.ts'
import {
  activeLeadCaseDirOf,
  clearHostResetSession,
  effectiveWorkingDirOf,
  fenceScopeOf,
  isHostViewSession,
  isRunDir,
  resolveCaseEntryRun,
  type HostWorkspaceContext,
} from './workspace.ts'

/** Closed set of host-registered BizSim Lead typed tool names. */
export const BIZSIM_TYPED_TOOL_NAMES = ['bizsim_calc', 'bizsim_state', 'bizsim_check'] as const

/** Union of host-registered BizSim Lead typed tool names. */
export type BizSimTypedToolName = (typeof BIZSIM_TYPED_TOOL_NAMES)[number]

/** Host-side case-entry tool available to a Lead session before it is bound to a case. */
export const BIZSIM_CASE_ENTRY_TOOL_NAME = 'bizsim_enter_case'

/** Host-side read-only simulation-method discovery tool available to Lead pre-case and in-case. */
export const BIZSIM_METHODS_TOOL_NAME = 'bizsim_methods'

export { BIZSIM_DEEP_TOOL_NAMES, type BizSimDeepToolName }

/** Closed set of all eight host-registered BizSim Lead tool names. */
export const BIZSIM_ALL_HOST_TOOL_NAMES = [
  ...BIZSIM_TYPED_TOOL_NAMES,
  BIZSIM_CASE_ENTRY_TOOL_NAME,
  BIZSIM_METHODS_TOOL_NAME,
  ...BIZSIM_DEEP_TOOL_NAMES,
] as const

/** Union of every host-registered BizSim Lead tool definition name. */
export type BizSimHostToolName = (typeof BIZSIM_ALL_HOST_TOOL_NAMES)[number]

const BIZSIM_TYPED_TOOL_NAME_SET = new Set<string>(BIZSIM_TYPED_TOOL_NAMES)

/** Exhaustive single-owner read-only classification for every registered BizSim host tool. */
export const BIZSIM_HOST_TOOL_READONLY: Readonly<Record<BizSimHostToolName, (args: unknown) => boolean>> = {
  bizsim_state: () => true,
  bizsim_check: () => true,
  bizsim_calc: args => !isRecord(args) || args.write !== true,
  bizsim_enter_case: () => false,
  bizsim_methods: () => true,
  bizsim_case: args => isRecord(args) && (
    args.action === 'list'
    || args.action === 'digest'
    || (args.action === 'scaffold' && args.write !== true)
  ),
  bizsim_project: args => isRecord(args) && (
    args.action === 'basis_seed_sources'
    || args.action === 'panel_brief'
    || args.action === 'panel_tally'
  ) && args.write !== true,
  bizsim_transition: () => false,
}

/** True when `toolName` is a registered BizSim host tool whose call with `args` is read-only. */
export function isReadOnlyBizSimHostTool(toolName: string, args: unknown): boolean {
  if (!Object.hasOwn(BIZSIM_HOST_TOOL_READONLY, toolName)) return false
  return BIZSIM_HOST_TOOL_READONLY[toolName as BizSimHostToolName](args)
}

/** Rendered plain-text block compatible with DSH `ContentBlock`. */
export interface HostToolTextBlock {
  readonly type: 'text'
  readonly text: string
}

/** Structural output contract matching DSH `ToolOutputDefinition`. */
export interface HostToolOutputLike {
  readonly schema: Record<string, unknown>
  render: (args: unknown, value: unknown) => HostToolTextBlock[]
}

/** Minimal execution handle passed by DSH `ToolsService` to `execute()`. */
export interface HostToolExecLike {
  readonly agent?: unknown
}

/** Structural tool definition compatible with DSH `ToolDefinition`. */
export interface HostToolDefinitionLike {
  readonly name: BizSimHostToolName
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: HostToolOutputLike
  readonly isConcurrencySafe?: (args: unknown) => boolean
  readonly execute: (args: unknown, exec: HostToolExecLike) => Promise<unknown>
}

/** Structural registry source matching DSH `ToolRegistry` reads (`get`/`getAll`). */
export interface HostToolRegistryLike {
  readonly get: (name: string, scope?: unknown) => HostToolDefinitionLike | undefined
  readonly getAll: (scope?: unknown) => readonly HostToolDefinitionLike[]
}

/** Structural guard execution payload compatible with DSH `ToolExecution`. */
export interface HostToolGuardExecutionLike {
  /** Invoked tool identifier. */
  readonly name: string
  /** Resolved invocation arguments (deep-frozen by DSH pipeline). */
  readonly arguments?: unknown
  /** Calling Agent handle, if running inside a Session turn. */
  readonly agent?: unknown
}

/** Structural guard denial compatible with DSH `ToolGuardDenial`. */
export interface HostToolGuardDenialLike {
  readonly reason: string
  readonly info?: {
    readonly name: string
    readonly code: string
    readonly reason?: string
  }
}

/** Structural surface compatible with DSH `ToolsService`. */
export interface HostToolsServiceLike {
  readonly register: (definition: HostToolDefinitionLike) => () => void
  readonly include?: ((registry: HostToolRegistryLike) => () => void) | undefined
  readonly guard: (
    fn: (execution: HostToolGuardExecutionLike) => HostToolGuardDenialLike | string | undefined,
  ) => () => void
}

/** Structural Agents registry (`ctx.agents`) used for lifecycle visibility refreshes. */
export interface HostAgentsServiceLike {
  readonly list?: (() => unknown) | undefined
  readonly get?: ((id: string) => unknown) | undefined
}

/** Structural event source used to recompute per-Agent tool visibility. */
export type HostToolEventsLike = {
  (event: 'agent/created', listener: (payload: { readonly agent?: unknown }) => void): unknown
  (event: 'session/event', listener: (session: unknown, event: unknown) => void): unknown
  (event: 'session/disposed', listener: (session: unknown) => void): unknown
  (event: 'tools/result', listener: (exec: unknown, result: unknown) => void): unknown
}

/** Structural surface compatible with DSH `AgentPresetRegistry` (`'agentPresets'`). */
export interface HostAgentPresetRegistryLike {
  readonly composedPreset?: ((ctx: unknown) => string | undefined) | undefined
  readonly presetForSession?: ((session: unknown) => string | null) | undefined
}

/** Cordis host/child context accepted by `installBizSimTypedTools`. */
export interface BizSimToolsHostContext extends HostWorkspaceContext, HostLoggerContext {
  readonly tools?: HostToolsServiceLike | undefined
  readonly agentPresets?: HostAgentPresetRegistryLike | undefined
  readonly on?: HostToolEventsLike | undefined
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function sanitizeFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`bizsim tool expected finite number for ${label}`)
  }
  return Object.is(value, -0) ? 0 : value
}

function sanitizeInteger(value: unknown, label: string): number {
  const normalized = sanitizeFiniteNumber(value, label)
  if (!Number.isInteger(normalized)) {
    throw new Error(`bizsim tool expected integer for ${label}`)
  }
  return normalized
}

function nullableSchema(type: 'string' | 'number' | 'integer' | 'boolean'): Record<string, unknown> {
  return {
    oneOf: [
      { type },
      { type: 'null' },
    ],
  }
}

function renderJsonOutput(_args: unknown, value: unknown): HostToolTextBlock[] {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

function toStringRecord(record: Readonly<Record<string, unknown>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, val] of Object.entries(record)) {
    if (typeof val !== 'string') {
      throw new Error(`bizsim_calc: input_units.${key} must be a string`)
    }
    out[key] = val
  }
  return out
}

function readAgentPresets(
  ctx: BizSimToolsHostContext | null | undefined,
  agentCtx: Record<string, unknown> | null,
): HostAgentPresetRegistryLike | null {
  const fromAgent = agentCtx ? hostService(agentCtx, 'agentPresets') : null
  if (isRecord(fromAgent)) return fromAgent
  const fromCtx = hostService(ctx, 'agentPresets')
  if (isRecord(fromCtx)) return fromCtx
  // Cordis Context proxies throw when reading an uninjected property directly, so only read `.agentPresets` on plain objects.
  if (isRecord(ctx) && typeof ctx.get !== 'function' && isRecord(ctx.agentPresets)) {
    return ctx.agentPresets
  }
  return null
}

/**
 * Resolve the calling agent's preset identifier fail-closed.
 * Checks live DSH `AgentPresetRegistry` scopes (`composedPreset(agent.ctx)` and
 * `presetForSession(agent.session)`) before falling back to `session.header.agentPreset`,
 * and blocks any `subagent` session from masquerading as `lead`.
 */
export function resolveCallerPreset(
  ctx: BizSimToolsHostContext | null | undefined,
  agent: unknown,
): string | null {
  if (!isRecord(agent)) return null
  const session = isRecord(agent.session) ? agent.session : null
  const header = session && isRecord(session.header) ? session.header : null
  const origin = header?.origin
  const agentCtx = isRecord(agent.ctx) ? agent.ctx : null
  const presets = readAgentPresets(ctx, agentCtx)

  const fromComposed = agentCtx && typeof presets?.composedPreset === 'function'
    ? nonEmptyString(presets.composedPreset(agentCtx))
    : null
  const fromSession = !fromComposed && session && typeof presets?.presetForSession === 'function'
    ? nonEmptyString(presets.presetForSession(session))
    : null
  const fromHeader = !fromComposed && !fromSession
    ? nonEmptyString(header?.agentPreset)
    : null
  const candidate = fromComposed ?? fromSession ?? fromHeader

  if (origin === 'subagent' && (candidate === null || candidate === 'lead')) {
    return null
  }
  return candidate
}

function isLeadActiveCase(ctx: BizSimToolsHostContext, agent: unknown): boolean {
  return resolveCallerPreset(ctx, agent) === 'lead' && activeLeadCaseDirOf(ctx, agent) !== null
}

function agentSessionIdOf(agent: unknown): string | null {
  if (!isRecord(agent)) return null
  const session = isRecord(agent.session) ? agent.session : null
  const header = session !== null && isRecord(session.header) ? session.header : null
  const id = header?.id ?? session?.id
  return typeof id === 'string' && id !== '' ? id : null
}

/** A Lead session on a project workspace that has at least one case to enter. */
function isLeadCaseEntryReady(ctx: BizSimToolsHostContext, agent: unknown): boolean {
  if (resolveCallerPreset(ctx, agent) !== 'lead') return false
  const sessionId = agentSessionIdOf(agent)
  if (sessionId === null || isHostViewSession(ctx, sessionId)) return false
  const current = effectiveWorkingDirOf(ctx, agent)
  if (current !== null && isRunDir(current)) return false
  return fenceScopeOf(ctx, agent).cases.length > 0
}

function isLeadCaseEntryAllowed(ctx: BizSimToolsHostContext, agent: unknown): boolean {
  return isLeadActiveCase(ctx, agent) || isLeadCaseEntryReady(ctx, agent)
}

function resolveLeadWorkspaceRoot(ctx: BizSimToolsHostContext, agent: unknown): string | null {
  if (resolveCallerPreset(ctx, agent) !== 'lead') return null
  const sessionId = agentSessionIdOf(agent)
  if (sessionId === null || isHostViewSession(ctx, sessionId)) return null
  const agentRec = isRecord(agent) ? agent : null
  const session = agentRec && isRecord(agentRec.session) ? agentRec.session : null
  const header = session && isRecord(session.header) ? session.header : null
  const rawCwd = header && typeof header.cwd === 'string' && header.cwd.trim() !== '' ? header.cwd : null
  if (rawCwd !== null && isRunDir(rawCwd)) return null
  const current = effectiveWorkingDirOf(ctx, agent)
  if (current !== null && isRunDir(current) && !isLeadActiveCase(ctx, agent)) return null
  const scoped = fenceScopeOf(ctx, agent).workspace
  if (scoped !== null) return scoped
  return current !== null && !isRunDir(current) ? path.resolve(current) : null
}

function isLeadWorkspaceReady(ctx: BizSimToolsHostContext, agent: unknown): boolean {
  return resolveLeadWorkspaceRoot(ctx, agent) !== null
}

function visibleToolNamesFor(ctx: BizSimToolsHostContext, agent: unknown): ReadonlySet<string> {
  let active = false
  try {
    active = isLeadActiveCase(ctx, agent)
  } catch {
    // Fail closed: a malformed Agent handle hides the tools rather than throwing in a lifecycle hook.
    active = false
  }
  if (active) return new Set([...BIZSIM_TYPED_TOOL_NAMES, BIZSIM_METHODS_TOOL_NAME, ...BIZSIM_DEEP_TOOL_NAMES])
  let entryReady = false
  try {
    entryReady = isLeadCaseEntryReady(ctx, agent)
  } catch {
    // Fail closed: an unreadable workspace or session hides the case-entry tool.
    entryReady = false
  }
  let workspaceReady = false
  try {
    workspaceReady = isLeadWorkspaceReady(ctx, agent)
  } catch {
    workspaceReady = false
  }
  const names: string[] = []
  if (entryReady) names.push(BIZSIM_CASE_ENTRY_TOOL_NAME)
  if (workspaceReady) {
    names.push('bizsim_case')
    names.push(BIZSIM_METHODS_TOOL_NAME)
  }
  return new Set(names)
}

function isBizSimHostService(value: unknown): value is BizSimHostService {
  if (!isRecord(value)) return false
  const svc = value as Partial<BizSimHostService>
  return typeof svc.resolveCaseMethod === 'function'
    && typeof svc.listMethods === 'function'
    && typeof svc.getMethod === 'function'
    && typeof svc.computeMetric === 'function'
    && typeof svc.runCaseCalc === 'function'
    && typeof svc.checkCase === 'function'
    && typeof svc.explainMethod === 'function'
}

function resolveService(
  ctx: BizSimToolsHostContext,
  fallback: BizSimHostService,
): BizSimHostService {
  const raw = hostService(ctx, 'bizsim')
  return isBizSimHostService(raw) ? raw : fallback
}

function requireActiveRunDir(ctx: BizSimToolsHostContext, exec: HostToolExecLike): string {
  const runDir = activeLeadCaseDirOf(ctx, exec.agent)
  if (!runDir) {
    throw new Error('bizsim typed tool requires an active case Lead session')
  }
  return runDir
}

function resolveExplainRef(
  service: BizSimHostService,
  primaryMethod: string,
  ref: string,
): string | null {
  const primary = service.explainMethod(primaryMethod, ref)
  if (primary !== null) return primary
  for (const method of service.listMethods()) {
    if (method.id === primaryMethod) continue
    const found = service.explainMethod(method.id, ref)
    if (found !== null) return found
  }
  return null
}

const CALC_TOOL_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    write: {
      type: 'boolean',
      default: false,
      description: 'When true on case recalculation, write derived artifacts under scenarios/ without touching state.json.',
    },
    formula_ref: {
      type: 'string',
      description: 'Closed formula ID for a single-metric read-only preview (requires values).',
    },
    values: {
      type: 'object',
      additionalProperties: true,
      description: 'Numeric variable inputs for single-metric formula_ref evaluation.',
    },
    input_units: {
      type: 'object',
      additionalProperties: true,
      description: 'Optional input unit labels keyed by variable name for compatibility validation.',
    },
    explain_ref: {
      type: 'string',
      description: 'Optional metric or formula reference to explain via the active simulation method.',
    },
  },
}

const CALC_TOOL_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: [
    'mode',
    'method',
    'method_version',
    'write',
    'model_path',
    'not_applicable_reason',
    'explanation',
    'formula_result',
    'outputs',
  ],
  properties: {
    mode: { type: 'string', enum: ['case', 'formula', 'explain'] },
    method: { type: 'string' },
    method_version: { type: 'integer' },
    write: { type: 'boolean' },
    model_path: nullableSchema('string'),
    not_applicable_reason: nullableSchema('string'),
    explanation: nullableSchema('string'),
    formula_result: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['formula_ref', 'value', 'raw', 'unit', 'decimals'],
          properties: {
            formula_ref: { type: 'string' },
            value: { type: 'number' },
            raw: { type: 'number' },
            unit: { type: 'string' },
            decimals: { type: 'integer' },
          },
        },
        { type: 'null' },
      ],
    },
    outputs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['metric_id', 'formula_ref', 'value', 'unit'],
        properties: {
          metric_id: { type: 'string' },
          formula_ref: { type: 'string' },
          value: nullableSchema('number'),
          unit: { type: 'string' },
          conditional_refs: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    conditional_refs: { type: 'array', items: { type: 'string' } },
    scenarios: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string' },
          outputs: { type: 'object', additionalProperties: true },
          deltas: { type: 'object', additionalProperties: true },
          uncomputed_reason: { type: 'string' },
          conditional_refs: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
}

const STATE_TOOL_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {},
}

const STATE_TOOL_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: [
    'run_dir',
    'run_id',
    'run_type',
    'language',
    'phase',
    'status',
    'iteration',
    'comparison_round',
    'basis_digest',
    'active_decision',
    'active_candidate',
    'simulation',
  ],
  properties: {
    run_dir: { type: 'string' },
    run_id: { type: 'string' },
    run_type: { type: 'string' },
    language: { type: 'string' },
    phase: { type: 'string' },
    status: { type: 'string' },
    iteration: { type: 'integer' },
    comparison_round: nullableSchema('integer'),
    basis_digest: nullableSchema('string'),
    active_decision: nullableSchema('string'),
    active_candidate: nullableSchema('string'),
    simulation: {
      type: 'object',
      additionalProperties: false,
      required: ['method', 'method_version', 'label', 'description'],
      properties: {
        method: { type: 'string' },
        method_version: { type: 'integer' },
        label: { type: 'string' },
        description: { type: 'string' },
      },
    },
  },
}

const CHECK_TOOL_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    gate: {
      type: 'string',
      enum: [...GATES],
      default: 'all',
      description: 'Named BizSim verification gate to run against the active case (defaults to all).',
    },
  },
}

const CHECK_TOOL_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['gate', 'ok', 'errors', 'note', 'digest', 'parts'],
  properties: {
    gate: { type: 'string' },
    ok: { type: 'boolean' },
    errors: { type: 'array', items: { type: 'string' } },
    note: nullableSchema('string'),
    digest: nullableSchema('string'),
    parts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'ok', 'errors'],
        properties: {
          name: { type: 'string' },
          ok: { type: 'boolean' },
          errors: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    hints: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['file', 'section_or_key'],
        properties: {
          file: { type: 'string' },
          section_or_key: { type: 'string' },
          allowed_values: { type: 'array', items: { type: 'string' } },
          command: { type: 'string' },
        },
      },
    },
  },
}

function buildCalcTool(
  ctx: BizSimToolsHostContext,
  fallback: BizSimHostService,
): HostToolDefinitionLike {
  return {
    name: 'bizsim_calc',
    description:
      'Compute or inspect deterministic BizSim metrics for the active case. Defaults to read-only preview (write=false); set write=true to persist derived scenario artifacts under scenarios/ without mutating state.json, pass formula_ref + values for a single formula preview, or pass explain_ref for formula guidance.',
    parameters: CALC_TOOL_PARAMETERS,
    output: { schema: CALC_TOOL_OUTPUT_SCHEMA, render: renderJsonOutput },
    isConcurrencySafe: (args: unknown) => !isRecord(args) || args.write !== true,
    execute: (rawArgs: unknown, exec: HostToolExecLike) => Promise.resolve().then(() => {
      const args = isRecord(rawArgs) ? rawArgs : {}
      const runDir = requireActiveRunDir(ctx, exec)
      const service = resolveService(ctx, fallback)
      const decl = service.resolveCaseMethod(runDir)
      const methodVersion = sanitizeInteger(decl.method_version, 'method_version')
      const formulaRef = nonEmptyString(args.formula_ref)
      const explainRef = nonEmptyString(args.explain_ref)
      const write = args.write === true

      if (formulaRef !== null) {
        if (write) {
          throw new Error('bizsim_calc: write=true is only supported for case recalculation, not single formula_ref preview')
        }
        if (!isRecord(args.values)) {
          throw new Error('bizsim_calc: values object is required when formula_ref is provided')
        }
        const inputUnits = isRecord(args.input_units) ? toStringRecord(args.input_units) : undefined
        const res = service.computeMetric(
          formulaRef,
          args.values,
          inputUnits ? { inputUnits } : undefined,
        )
        const explanation = explainRef ? resolveExplainRef(service, decl.method, explainRef) : null
        return {
          mode: 'formula',
          method: decl.method,
          method_version: methodVersion,
          write: false,
          model_path: null,
          not_applicable_reason: null,
          explanation,
          formula_result: {
            formula_ref: formulaRef,
            value: sanitizeFiniteNumber(res.value, 'formula_result.value'),
            raw: sanitizeFiniteNumber(res.raw, 'formula_result.raw'),
            unit: res.unit,
            decimals: sanitizeInteger(res.decimals, 'formula_result.decimals'),
          },
          outputs: [],
        }
      }

      if (explainRef !== null && !write) {
        return {
          mode: 'explain',
          method: decl.method,
          method_version: methodVersion,
          write: false,
          model_path: null,
          not_applicable_reason: null,
          explanation: resolveExplainRef(service, decl.method, explainRef),
          formula_result: null,
          outputs: [],
        }
      }

      const calc = service.runCaseCalc(runDir, { write })
      const explanation = explainRef ? resolveExplainRef(service, calc.method, explainRef) : null
      return {
        mode: 'case',
        method: calc.method,
        method_version: methodVersion,
        write,
        model_path: calc.modelPath,
        not_applicable_reason: calc.notApplicableReason ?? null,
        explanation,
        formula_result: null,
        outputs: calc.outputs.map(item => ({
          metric_id: item.metric_id,
          formula_ref: item.formula_ref,
          value: item.value === null ? null : sanitizeFiniteNumber(item.value, `outputs.${item.metric_id}.value`),
          unit: item.unit,
          ...(item.conditional_refs && item.conditional_refs.length > 0 ? { conditional_refs: [...item.conditional_refs] } : {}),
        })),
        ...(calc.scenarios && calc.scenarios.length > 0
          ? {
            scenarios: calc.scenarios.map(s => ({
              id: s.id,
              ...(s.outputs ? { outputs: { ...s.outputs } } : {}),
              ...(s.deltas ? { deltas: { ...s.deltas } } : {}),
              ...(s.uncomputed_reason ? { uncomputed_reason: s.uncomputed_reason } : {}),
              ...(s.conditional_refs && s.conditional_refs.length > 0 ? { conditional_refs: [...s.conditional_refs] } : {}),
            })),
          }
          : {}),
        ...(calc.conditional_refs && calc.conditional_refs.length > 0 ? { conditional_refs: [...calc.conditional_refs] } : {}),
      }
    }),
  }
}

function buildStateTool(
  ctx: BizSimToolsHostContext,
  fallback: BizSimHostService,
): HostToolDefinitionLike {
  return {
    name: 'bizsim_state',
    description:
      'Inspect the active BizSim case state, resolved simulation method metadata, phase progress, iteration counters, and basis digest without modifying any files.',
    parameters: STATE_TOOL_PARAMETERS,
    output: { schema: STATE_TOOL_OUTPUT_SCHEMA, render: renderJsonOutput },
    isConcurrencySafe: () => true,
    execute: (_args: unknown, exec: HostToolExecLike) => Promise.resolve().then(() => {
      const runDir = requireActiveRunDir(ctx, exec)
      const service = resolveService(ctx, fallback)
      const state = readState(runDir)
      const decl = service.resolveCaseMethod(runDir)
      const method = service.getMethod(decl.method)
      return {
        run_dir: runDir,
        run_id: state.run_id,
        run_type: state.run_type,
        language: languageOf(state),
        phase: state.phase,
        status: state.status,
        iteration: sanitizeInteger(state.iteration, 'iteration'),
        comparison_round: typeof state.comparison_round === 'number'
          ? sanitizeInteger(state.comparison_round, 'comparison_round')
          : null,
        basis_digest: state.basis_digest ?? null,
        active_decision: state.active_decision ?? null,
        active_candidate: state.active_candidate ?? null,
        simulation: {
          method: decl.method,
          method_version: sanitizeInteger(decl.method_version, 'simulation.method_version'),
          label: method.label,
          description: method.description,
        },
      }
    }),
  }
}

function buildCheckTool(
  ctx: BizSimToolsHostContext,
  fallback: BizSimHostService,
  breakerTracker?: RetryBreakerTracker | null,
): HostToolDefinitionLike {
  return {
    name: 'bizsim_check',
    description:
      'Run read-only BizSim structural and phase gate diagnostics for the active case without mutating state.json or logs.',
    parameters: CHECK_TOOL_PARAMETERS,
    output: { schema: CHECK_TOOL_OUTPUT_SCHEMA, render: renderJsonOutput },
    isConcurrencySafe: () => true,
    execute: (rawArgs: unknown, exec: HostToolExecLike) => Promise.resolve().then(() => {
      const runDir = requireActiveRunDir(ctx, exec)
      const service = resolveService(ctx, fallback)
      const gate = isRecord(rawArgs) ? nonEmptyString(rawArgs.gate) ?? 'all' : 'all'
      const res = service.checkCase(runDir, gate)
      const stateRes = readJsonObject(runDir, 'state.json')
      const rawSim = stateRes.ok && isRecord(stateRes.value.simulation) ? stateRes.value.simulation : null
      const methodId = rawSim && typeof rawSim.method === 'string' && rawSim.method.trim() ? rawSim.method.trim() : undefined
      const warning = !res.ok
        ? readGateStreakHint(breakerTracker, agentSessionIdOf(exec.agent), res.gate, res.errors)
        : null
      const note = [res.note, warning].filter((s): s is string => typeof s === 'string' && s !== '').join(' | ') || null
      return {
        gate: res.gate,
        ok: res.ok,
        errors: [...res.errors],
        note,
        digest: res.digest ?? null,
        parts: res.parts
          ? res.parts.map(part => ({
            name: part.name,
            ok: part.ok,
            errors: [...part.errors],
          }))
          : [],
        ...(!res.ok ? { hints: deriveGateHints(res.gate, res.errors, res.parts ?? [], { methodId }) } : {}),
      }
    }),
  }
}

const ENTER_CASE_TOOL_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  properties: {
    run: {
      type: 'string',
      description: 'Absolute or workspace-relative path of the BizSim case directory to enter, for example <workspace>/runs/case-<slug>.',
    },
  },
  required: ['run'],
  additionalProperties: false,
}

const ENTER_CASE_TOOL_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    run: { type: 'string' },
    working_directory: { type: 'string' },
  },
  required: ['run', 'working_directory'],
  additionalProperties: false,
}

function buildEnterCaseTool(ctx: BizSimToolsHostContext): HostToolDefinitionLike {
  return {
    name: BIZSIM_CASE_ENTRY_TOOL_NAME,
    description:
      'Move this Lead session\'s working directory to a case directory inside its project workspace so later tools can work relative to the case. Use after bsim init creates a case and before binding the session.',
    parameters: ENTER_CASE_TOOL_PARAMETERS,
    output: { schema: ENTER_CASE_TOOL_OUTPUT_SCHEMA, render: renderJsonOutput },
    isConcurrencySafe: () => false,
    execute: async (rawArgs: unknown, exec: HostToolExecLike) => {
      const target = resolveCaseEntryRun(ctx, exec.agent, isRecord(rawArgs) ? rawArgs.run : undefined)
      if ('error' in target) throw new Error(target.error)
      const workingDirectory = resolveWorkingDirectoryService(ctx)
      if (!workingDirectory || typeof workingDirectory.set !== 'function') {
        throw new Error('bizsim_enter_case requires the workingDirectory service')
      }
      const updated = await workingDirectory.set(exec.agent, target.run)
      clearHostResetSession(ctx, agentSessionIdOf(exec.agent))
      flushBufferedAsksForSession(agentSessionIdOf(exec.agent), target.run, ctx)
      return { run: target.run, working_directory: typeof updated === 'string' ? updated : target.run }
    },
  }
}

const METHODS_TOOL_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'describe'],
      description: 'Use "list" to inspect all registered simulation engines, or "describe" with `method` for full SOP and minimal valid JSON example.',
    },
    method: {
      type: 'string',
      description: 'Registered simulation method ID (required when action is "describe").',
    },
  },
  required: ['action'],
  additionalProperties: false,
}

const METHOD_MANIFEST_PROPERTIES: Record<string, unknown> = {
  id: { type: 'string' },
  version: { type: 'integer' },
  skill_name: { type: 'string' },
  status: { type: 'string' },
  title_zh: { type: 'string' },
  title_en: { type: 'string' },
  boss_question_zh: { type: 'string' },
  boss_question_en: { type: 'string' },
  artifact_file: { type: 'string' },
  schema_tag: { type: 'string' },
  specimen_id: nullableSchema('string'),
  use_when: { type: 'array', items: { type: 'string' } },
  avoid_when: { type: 'array', items: { type: 'string' } },
  required_anchors: { type: 'array', items: { type: 'string' } },
  key_formulas: { type: 'array', items: { type: 'string' } },
}

const METHOD_MANIFEST_REQUIRED = [
  'id',
  'version',
  'skill_name',
  'status',
  'title_zh',
  'title_en',
  'boss_question_zh',
  'boss_question_en',
  'artifact_file',
  'schema_tag',
  'specimen_id',
  'use_when',
  'avoid_when',
  'required_anchors',
  'key_formulas',
]

const METHODS_TOOL_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['action', 'methods', 'detail'],
  properties: {
    action: { type: 'string', enum: ['list', 'describe'] },
    methods: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: METHOD_MANIFEST_REQUIRED,
        properties: METHOD_MANIFEST_PROPERTIES,
      },
    },
    detail: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: [...METHOD_MANIFEST_REQUIRED, 'guide_markdown', 'minimal_example'],
          properties: {
            ...METHOD_MANIFEST_PROPERTIES,
            guide_markdown: { type: 'string' },
            minimal_example: { type: 'object', additionalProperties: true },
          },
        },
        { type: 'null' },
      ],
    },
  },
}

function buildMethodsTool(
  ctx: BizSimToolsHostContext,
  fallback: BizSimHostService,
): HostToolDefinitionLike {
  return {
    name: BIZSIM_METHODS_TOOL_NAME,
    description:
      'Discover registered BizSim deterministic simulation engines (action: "list") or fetch one engine\'s full modeling SOP guide and minimal valid scenario JSON skeleton (action: "describe", method). Read-only; available to Lead pre-case and in-case.',
    parameters: METHODS_TOOL_PARAMETERS,
    output: { schema: METHODS_TOOL_OUTPUT_SCHEMA, render: renderJsonOutput },
    isConcurrencySafe: () => true,
    execute: (rawArgs: unknown, exec: HostToolExecLike) => Promise.resolve().then(() => {
      if (!isLeadActiveCase(ctx, exec.agent) && !isLeadWorkspaceReady(ctx, exec.agent)) {
        throw new Error('bizsim_methods requires a non-viewer Lead session on a workspace or active case')
      }
      const args = isRecord(rawArgs) ? rawArgs : {}
      const action = args.action
      if (action !== 'list' && action !== 'describe') {
        throw new Error(`bizsim_methods: action must be "list" or "describe" (got ${String(action)})`)
      }
      const service = resolveService(ctx, fallback)
      if (action === 'list') {
        const manifests = typeof service.listMethodManifests === 'function'
          ? service.listMethodManifests()
          : fallback.listMethodManifests()
        return {
          action: 'list',
          methods: manifests.map(entry => ({
            ...entry,
            use_when: [...entry.use_when],
            avoid_when: [...entry.avoid_when],
            required_anchors: [...entry.required_anchors],
            key_formulas: [...entry.key_formulas],
          })),
          detail: null,
        }
      }
      const methodId = nonEmptyString(args.method)
      if (!methodId) {
        throw new Error('bizsim_methods: action "describe" requires a non-empty method ID')
      }
      const described = typeof service.describeMethod === 'function'
        ? service.describeMethod(methodId)
        : fallback.describeMethod(methodId)
      return {
        action: 'describe',
        methods: [],
        detail: {
          ...described.manifest,
          use_when: [...described.manifest.use_when],
          avoid_when: [...described.manifest.avoid_when],
          required_anchors: [...described.manifest.required_anchors],
          key_formulas: [...described.manifest.key_formulas],
          guide_markdown: described.guide_markdown,
          minimal_example: described.minimal_example,
        },
      }
    }),
  }
}

function isHostToolsService(value: unknown): value is HostToolsServiceLike {
  if (!isRecord(value)) return false
  const tools = value as Partial<HostToolsServiceLike>
  return typeof tools.register === 'function' && typeof tools.guard === 'function'
}

function resolveToolsService(ctx: BizSimToolsHostContext | null | undefined): HostToolsServiceLike | null {
  const fromGet = hostService(ctx, 'tools')
  if (isHostToolsService(fromGet)) return fromGet
  // Cordis Context proxies throw on uninjected property access, so read `.tools` only on plain objects without `.get()`.
  if (isRecord(ctx) && typeof ctx.get !== 'function' && isHostToolsService(ctx.tools)) {
    return ctx.tools
  }
  return null
}

interface HostWorkingDirectoryServiceLike {
  readonly set?: ((agent: unknown, path: string) => unknown) | undefined
}

function resolveWorkingDirectoryService(
  ctx: BizSimToolsHostContext | null | undefined,
): HostWorkingDirectoryServiceLike | null {
  const raw = hostService(ctx, 'workingDirectory')
  if (!isRecord(raw)) return null
  const service = raw as HostWorkingDirectoryServiceLike
  return typeof service.set === 'function' ? service : null
}

function resolveAgentsService(
  ctx: BizSimToolsHostContext | null | undefined,
): HostAgentsServiceLike | null {
  const raw = hostService(ctx, 'agents')
  if (!isRecord(raw)) return null
  const agents = raw as HostAgentsServiceLike
  return typeof agents.get === 'function' || typeof agents.list === 'function' ? agents : null
}

function agentIdOf(session: unknown): string | null {
  if (!isRecord(session)) return null
  const direct = nonEmptyString(session.id)
  if (direct !== null) return direct
  const header = isRecord(session.header) ? session.header : null
  return nonEmptyString(header?.id)
}

const VISIBILITY_EVENT_TYPES = new Set([
  'working-directory/change',
  'workspace-root/change',
  'turn/start',
  'turn/end',
  'tool/result',
  'agent-preset/selected',
])

function isVisibilityEvent(event: unknown): boolean {
  return isRecord(event)
    && typeof event.type === 'string'
    && VISIBILITY_EVENT_TYPES.has(event.type)
}

/**
 * Register the eight Lead BizSim host tools (`bizsim_calc`, `bizsim_state`,
 * `bizsim_check`, `bizsim_enter_case`, `bizsim_methods`, `bizsim_case`,
 * `bizsim_project`, and `bizsim_transition`) through a structural per-Agent
 * tool registry (`ctx.tools.include` + `set(agent, names)`), keeping the
 * monotonic `R-014` role/case guard as the fail-closed fence. Returns an
 * idempotent disposer for clean fiber unload.
 */
export function installBizSimTypedTools(
  ctx: BizSimToolsHostContext,
  fallbackService: BizSimHostService = createBizSimHostService(),
  breakerTracker?: RetryBreakerTracker | null,
): () => void {
  const tools = resolveToolsService(ctx)
  if (!tools) return () => {}

  const visible = new WeakMap<object, ReadonlySet<string>>()
  const setFor = (agent: unknown): void => {
    if (typeof agent !== 'object' || agent === null) return
    visible.set(agent, visibleToolNamesFor(ctx, agent))
  }
  const deepResolvers = {
    ctx,
    requireWorkspace: (agent: unknown): string => {
      const ws = resolveLeadWorkspaceRoot(ctx, agent)
      if (!ws) throw new Error('bizsim deep tool requires a Lead session on a project workspace')
      return ws
    },
    requireActiveRunDir: (agent: unknown): string => requireActiveRunDir(ctx, { agent }),
    sessionIdOf: agentSessionIdOf,
    isReadOnly: (toolName: BizSimDeepToolName, args: unknown): boolean => BIZSIM_HOST_TOOL_READONLY[toolName](args),
    onWorkspaceChanged: setFor,
  }
  const definitions = new Map<string, HostToolDefinitionLike>()
  for (const definition of [
    buildCalcTool(ctx, fallbackService),
    buildStateTool(ctx, fallbackService),
    buildCheckTool(ctx, fallbackService, breakerTracker),
    buildEnterCaseTool(ctx),
    buildMethodsTool(ctx, fallbackService),
    buildCaseTool(deepResolvers),
    buildProjectTool(deepResolvers),
    buildTransitionTool(deepResolvers),
  ]) {
    definitions.set(definition.name, definition)
  }
  const registry: HostToolRegistryLike = {
    get(name, scope) {
      if (scope !== undefined) {
        const names = typeof scope === 'object' && scope !== null ? visible.get(scope) : undefined
        if (names?.has(name) !== true) return undefined
      }
      return definitions.get(name)
    },
    getAll(scope) {
      const all = [...definitions.values()]
      if (scope === undefined) return all
      if (typeof scope !== 'object' || scope === null) return []
      const names = visible.get(scope)
      return names === undefined ? [] : all.filter(definition => names.has(definition.name))
    },
  }
  const disposers: Array<() => void> = []
  if (typeof tools.include === 'function') {
    disposers.push(tools.include(registry))
    const initialAgents = resolveAgentsService(ctx)
    const listed = typeof initialAgents?.list === 'function' ? initialAgents.list() : []
    for (const agent of Array.isArray(listed) ? listed : []) setFor(agent)
    if (typeof ctx.on === 'function') {
      const disposeCreated = ctx.on('agent/created', (payload) => {
        setFor(payload.agent)
      })
      if (typeof disposeCreated === 'function') disposers.push(disposeCreated as () => void)
      const disposeEvent = ctx.on('session/event', (session, event) => {
        if (!isVisibilityEvent(event)) return
        const id = agentIdOf(session)
        if (id === null) return
        const agents = resolveAgentsService(ctx)
        const agent = typeof agents?.get === 'function' ? agents.get(id) : undefined
        if (agent !== undefined) setFor(agent)
      })
      if (typeof disposeEvent === 'function') disposers.push(disposeEvent as () => void)
      const disposeToolResult = ctx.on('tools/result', (exec) => {
        if (!isRecord(exec) || exec.name !== 'bizsim_case') return
        setFor(exec.agent)
      })
      if (typeof disposeToolResult === 'function') disposers.push(disposeToolResult as () => void)
    }
  }
  disposers.push(
    tools.guard((execution) => {
      if (execution.name === BIZSIM_CASE_ENTRY_TOOL_NAME) {
        if (isLeadCaseEntryAllowed(ctx, execution.agent)) return undefined
        return {
          reason: 'tool execution denied: BizSim case-entry requires a Lead session',
          info: {
            name: 'BizSimPolicyError',
            code: BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED,
          },
        }
      }
      if (execution.name === BIZSIM_METHODS_TOOL_NAME) {
        if (isLeadActiveCase(ctx, execution.agent) || isLeadWorkspaceReady(ctx, execution.agent)) return undefined
        return {
          reason: 'tool execution denied: bizsim_methods requires a non-viewer Lead session on a workspace or active case',
          info: {
            name: 'BizSimPolicyError',
            code: BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED,
          },
        }
      }
      if (execution.name === 'bizsim_case') {
        const action = isRecord(execution.arguments) ? execution.arguments.action : undefined
        const allowed = typeof action === 'string' && WORKSPACE_CASE_ACTIONS.has(action)
          ? isLeadWorkspaceReady(ctx, execution.agent)
          : isLeadActiveCase(ctx, execution.agent)
        if (allowed) return undefined
        return {
          reason: 'tool execution denied: bizsim_case requires a Lead session with the required workspace or active case scope',
          info: {
            name: 'BizSimPolicyError',
            code: BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED,
          },
        }
      }
      if (execution.name === 'bizsim_project' || execution.name === 'bizsim_transition') {
        if (isLeadActiveCase(ctx, execution.agent)) return undefined
        return {
          reason: 'tool execution denied: BizSim deep case tools require an active case Lead session',
          info: {
            name: 'BizSimPolicyError',
            code: BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED,
          },
        }
      }
      if (!BIZSIM_TYPED_TOOL_NAME_SET.has(execution.name)) return undefined
      if (isLeadActiveCase(ctx, execution.agent)) return undefined
      return {
        reason: 'tool execution denied: BizSim typed tools require an active case Lead session',
        info: {
          name: 'BizSimPolicyError',
          code: BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED,
        },
      }
    }),
  )

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    for (const dispose of disposers) dispose()
  }
}
