import { GATES } from '../lib/check.ts'
import { languageOf, readState } from '../lib/state.ts'
import { isRecord } from '../lib/value.ts'
import { BIZSIM_ERROR_CODES } from '../shared/contracts.ts'
import { createBizSimHostService, type BizSimHostService } from './bizsim-service.ts'
import { hostService, type HostLoggerContext } from './trace-log.ts'
import { activeLeadCaseDirOf, type HostWorkspaceContext } from './workspace.ts'

/** Closed set of host-registered BizSim Lead typed tool names. */
export const BIZSIM_TYPED_TOOL_NAMES = ['bizsim_calc', 'bizsim_state', 'bizsim_check'] as const

/** Union of host-registered BizSim Lead typed tool names. */
export type BizSimTypedToolName = (typeof BIZSIM_TYPED_TOOL_NAMES)[number]

const BIZSIM_TYPED_TOOL_NAME_SET = new Set<string>(BIZSIM_TYPED_TOOL_NAMES)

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
  readonly name: BizSimTypedToolName
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: HostToolOutputLike
  readonly isConcurrencySafe?: (args: unknown) => boolean
  readonly execute: (args: unknown, exec: HostToolExecLike) => Promise<unknown>
}

/** Structural step-activation context passed to DSH `when`. */
export interface HostToolActivationLike {
  readonly agent?: unknown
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
  readonly register: (
    definition: HostToolDefinitionLike,
    options?: { readonly when?: (context: HostToolActivationLike) => boolean | Promise<boolean> },
  ) => () => void
  readonly guard: (
    fn: (execution: HostToolGuardExecutionLike) => HostToolGuardDenialLike | string | undefined,
  ) => () => void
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
          value: { type: 'number' },
          unit: { type: 'string' },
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
          value: sanitizeFiniteNumber(item.value, `outputs.${item.metric_id}.value`),
          unit: item.unit,
        })),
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
      return {
        gate: res.gate,
        ok: res.ok,
        errors: [...res.errors],
        note: res.note ?? null,
        digest: res.digest ?? null,
        parts: res.parts
          ? res.parts.map(part => ({
            name: part.name,
            ok: part.ok,
            errors: [...part.errors],
          }))
          : [],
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

/**
 * Register the three case-scoped Lead simulation typed tools (`bizsim_calc`,
 * `bizsim_state`, `bizsim_check`) and monotonic `R-014` role/case guard on DSH
 * `ToolsService`, returning an idempotent disposer for clean fiber unload.
 */
export function installBizSimTypedTools(
  ctx: BizSimToolsHostContext,
  fallbackService: BizSimHostService = createBizSimHostService(),
): () => void {
  const tools = resolveToolsService(ctx)
  if (!tools) return () => {}

  const activationOptions = {
    when: (activation: HostToolActivationLike) => isLeadActiveCase(ctx, activation.agent),
  }
  const disposers: Array<() => void> = [
    tools.register(buildCalcTool(ctx, fallbackService), activationOptions),
    tools.register(buildStateTool(ctx, fallbackService), activationOptions),
    tools.register(buildCheckTool(ctx, fallbackService), activationOptions),
    tools.guard((execution) => {
      if (!BIZSIM_TYPED_TOOL_NAME_SET.has(execution.name)) return undefined
      if (isLeadActiveCase(ctx, execution.agent)) return undefined
      return {
        reason: 'tool execution denied: BizSim typed tools require an active case Lead session (R-014)',
        info: {
          name: 'BizSimPolicyError',
          code: BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED,
        },
      }
    }),
  ]

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    for (const dispose of disposers) dispose()
  }
}
