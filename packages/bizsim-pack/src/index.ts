/**
 * BizSim host half.
 *
 * The pack's runtime value is its presets, skills, workspace seed, bsim CLI,
 * and the headless HITL answerer row. This entry is loaded by the
 * `bizsim-hitl-answerer` row in cordis.patch.yml.
 */
import { readHeadlessAnswerBatch } from './hitl/answers.ts'
import {
  answersWriteDecision,
  askTimeoutDecision,
  shellEgressDecision,
  webEgressDecision,
  type PolicyDenyDecision,
} from './hitl/egress.ts'
import { BIZSIM_ERROR_CODES } from './shared/contracts.ts'
import { registerCockpitRoutes, type CockpitWebServerLike } from './cockpit/routes.ts'
import { installCredentialInheritance } from './host/credentials.ts'
import { createBizSimHostService, installBizSimService } from './host/bizsim-service.ts'
import { installDefaultWorkspaceBootstrap } from './host/default-workspace.ts'
import { installPresentReceipts } from './host/receipts.ts'
import { installSessionLink } from './host/session-link.ts'
import { emitHostTrace, installHostLogExporter, installRuntimeToolObserver } from './host/trace-log.ts'
import { installBizSimTypedTools, type HostToolsServiceLike } from './host/typed-tools.ts'
import { effectiveWorkingDirOf, fenceScopeOf, sessionDirectoryOf } from './host/workspace.ts'

/**
 * Configuration block for host-level trace logging in `bizsim-hitl-answerer`.
 */
export interface HostLogConfig {
  /** Override directory for `bizsim-host.jsonl`. */
  readonly logDir?: string
  /** Override DSH home directory used to derive default trace log path. */
  readonly home?: string
  /** Toggle rotating JSONL log persistence (`false` keeps in-memory `ctx.logger` only). */
  readonly enabled?: boolean
  /** Byte ceiling before rotating `bizsim-host.jsonl` to `bizsim-host.1.jsonl`. */
  readonly maxBytes?: number
}

/**
 * Configuration block for one-way boot-time credential inheritance.
 */
export interface CredentialsConfig {
  /** Master toggle for credential reference inheritance. */
  readonly enabled?: boolean
  /** Whether unresolved `refs:` inherit from `sourceHome`. */
  readonly inherit?: boolean
  /** Target DSH home override. */
  readonly home?: string
  /** Source DSH home override (defaults to user global `.dsh`). */
  readonly sourceHome?: string
}

/**
 * Configuration block for fresh-home default BizSim workspace bootstrapping.
 */
export interface DefaultWorkspaceConfig {
  /** Enable automatic workspace registration on fresh empty homes. */
  readonly enabled?: boolean
  /** Override target DSH home path. */
  readonly home?: string
  /** Environment dictionary override used during workspace resolution. */
  readonly env?: Record<string, string | undefined>
  /** Override Documents base directory for default workspace creation. */
  readonly documentsDir?: string
  /** Plain single-segment directory name for the managed default workspace. */
  readonly directoryName?: string
}

/**
 * Validated Cordis row configuration for the `bizsim-hitl-answerer` plugin entry.
 */
export interface BizSimHostConfig {
  /** Trace log exporter options. */
  readonly hostLog?: HostLogConfig
  /** Boot-time credential reference inheritance options. */
  readonly credentials?: CredentialsConfig
  /** Fresh-home workspace bootstrap options. */
  readonly defaultWorkspace?: DefaultWorkspaceConfig
}

/**
 * One validation failure reported by the Standard Schema validator.
 */
export interface StandardSchemaIssue {
  /** Human-readable validation error message. */
  readonly message: string
  /** Path segments to the invalid configuration key. */
  readonly path?: readonly string[]
}

/**
 * Result returned by the Standard Schema `validate` method.
 */
export type StandardSchemaResult<T> =
  | { readonly value: T }
  | { readonly issues: readonly StandardSchemaIssue[] }

/**
 * Standard Schema v1 container recognized by Cordis Loader for row validation.
 */
export interface HostConfigSchema {
  /** Standard Schema v1 protocol metadata and validator hook. */
  readonly '~standard': {
    /** Schema protocol version (`1`). */
    readonly version: 1
    /** Vendor identifier (`bizsim-pack`). */
    readonly vendor: string
    /**
     * Validate one parsed YAML row configuration object.
     * @param value - The raw YAML config value supplied to Cordis Loader.
     * @returns Validated configuration value or structured validation issues.
     */
    readonly validate: (value: unknown) => StandardSchemaResult<BizSimHostConfig>
  }
}

/**
 * Agent handle attached to incoming HITL and pre-execute hook payloads.
 */
export interface HostAgentLike {
  /** Underlying session metadata carrier. */
  readonly session?: {
    /** Session header containing immutable `id` and project workspace `cwd`. */
    readonly header?: {
      /** Unique session identifier. */
      readonly id?: string
      /** Immutable project workspace root. */
      readonly cwd?: string
    }
  }
}

/**
 * Incoming user-questions hook payload observed by `user-questions/request`.
 */
export interface UserQuestionsHookPayload {
  /** Agent invoking the question prompt. */
  readonly agent?: HostAgentLike
  /** Question items requested from the operator or headless answer file. */
  readonly questions?: readonly unknown[]
}

/**
 * Incoming tool pre-execution hook payload observed by `tools/pre-execute`.
 */
export interface ToolPreExecuteHookPayload {
  /** Agent executing the tool call. */
  readonly agent?: HostAgentLike
  /** Tool identifier being invoked. */
  readonly name?: string
  /** Raw tool call arguments object. */
  readonly arguments?: unknown
}

/**
 * Narrow Cordis Context interface consumed by the BizSim host entry.
 */
export interface HostContext {
  /** Look up an optional service registered on the host Context. */
  readonly get?: (name: string) => unknown
  /** Provide a named Cordis service owned by the current plugin fiber. */
  readonly provide?: (name: string, value: unknown) => (() => void) | void
  /** Optional Cordis logger or callable logger factory exposed on the host Context. */
  readonly logger?: unknown
  /** Defer plugin initialization until named host services are ready. */
  readonly inject: (services: readonly string[], callback: (child: HostChildContext) => unknown) => unknown
  /** Register an intercept/event hook on the Cordis Context. */
  readonly on: {
    (
      event: 'user-questions/request',
      listener: (request: UserQuestionsHookPayload, next: () => Promise<unknown>) => Promise<unknown>,
      options?: { prepend?: boolean },
    ): () => void
    (
      event: 'tools/pre-execute',
      listener: (exec: ToolPreExecuteHookPayload, next: () => Promise<unknown>) => Promise<unknown>,
    ): () => void
    (
      event: 'session/created',
      listener: (session: unknown) => void,
    ): unknown
    (
      event: 'session/event',
      listener: (session: unknown, event: unknown) => void,
    ): unknown
    (
      event: 'tools/result',
      listener: (exec: unknown, result: unknown) => void,
    ): unknown
  }
}

/**
 * Child Cordis Context exposed inside `ctx.inject(['webServer'], ...)`.
 */
export interface HostChildContext {
  /** Look up an optional service registered on the child Context. */
  readonly get?: (name: string) => unknown
  /** Optional Cordis logger or callable logger factory exposed on the child Context. */
  readonly logger?: unknown
  /** Optional webServer service registered on the child Context. */
  readonly webServer?: CockpitWebServerLike | undefined
  /** Optional DSH ToolsService registered on the child Context. */
  readonly tools?: HostToolsServiceLike | undefined
  /** Register a disposable effect inside the injected scope. */
  readonly effect: (fn: () => () => void, label?: string) => unknown
}

function isPlainRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

type LeafKind = 'string' | 'boolean' | 'object' | 'number'

function validateLeafGroup(
  root: Record<string, unknown>,
  group: string,
  expected: Readonly<Record<string, LeafKind>>,
  issues: StandardSchemaIssue[],
): void {
  const block = root[group]
  if (block === undefined) return
  if (!isPlainRecord(block)) {
    issues.push({ message: `$.${group} expected object`, path: [group] })
    return
  }
  for (const key of Object.keys(block)) {
    if (!Object.hasOwn(expected, key)) {
      issues.push({ message: `${group}.${key} is not a known option`, path: [group, key] })
    }
  }
  for (const [leaf, kind] of Object.entries(expected)) {
    const candidate = block[leaf]
    if (candidate === undefined) continue
    if (kind === 'object') {
      if (!isPlainRecord(candidate)) {
        issues.push({ message: `$.${group}.${leaf} expected object`, path: [group, leaf] })
      }
      continue
    }
    if (typeof candidate !== kind) {
      issues.push({ message: `$.${group}.${leaf} expected ${kind}`, path: [group, leaf] })
    }
  }
}

function validateHostConfig(value: unknown): StandardSchemaResult<BizSimHostConfig> {
  if (value === undefined || value === null) return { value: {} }
  if (!isPlainRecord(value)) return { issues: [{ message: '$ expected an object' }] }

  const issues: StandardSchemaIssue[] = []
  const known = new Set(['hostLog', 'credentials', 'defaultWorkspace'])
  for (const key of Object.keys(value)) {
    if (!known.has(key)) issues.push({ message: `${key} is not a known option`, path: [key] })
  }

  validateLeafGroup(value, 'hostLog', {
    logDir: 'string',
    home: 'string',
    enabled: 'boolean',
    maxBytes: 'number',
  }, issues)
  validateLeafGroup(value, 'credentials', {
    enabled: 'boolean',
    inherit: 'boolean',
    home: 'string',
    sourceHome: 'string',
  }, issues)
  validateLeafGroup(value, 'defaultWorkspace', {
    enabled: 'boolean',
    home: 'string',
    env: 'object',
    documentsDir: 'string',
    directoryName: 'string',
  }, issues)

  const wsBlock = value.defaultWorkspace
  if (isPlainRecord(wsBlock) && typeof wsBlock.directoryName === 'string') {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(wsBlock.directoryName)) {
      issues.push({
        message: '$.defaultWorkspace.directoryName must be a plain single-segment directory name',
        path: ['defaultWorkspace', 'directoryName'],
      })
    }
  }
  const logBlock = value.hostLog
  if (isPlainRecord(logBlock) && typeof logBlock.maxBytes === 'number') {
    if (!Number.isInteger(logBlock.maxBytes) || logBlock.maxBytes <= 0) {
      issues.push({ message: '$.hostLog.maxBytes expected positive integer', path: ['hostLog', 'maxBytes'] })
    }
  }

  return issues.length > 0 ? { issues } : { value }
}

/**
 * The plugin name the Loader and `--dump-config` report.
 */
export const name = 'bizsim-host'

/**
 * Standard-schema predicate for the `bizsim-hitl-answerer` row.
 *
 * `resolveConfig` in cordis validates a row only when the plugin declares a
 * `Config` and otherwise accepts the object verbatim, so a typo in
 * `cordis.patch.yml` would reach a consumer that silently ignores it. This
 * object closes that hole without adding a dependency: it implements the
 * standard-schema `~standard.validate` seam cordis already calls.
 *
 * Unknown keys fail rather than pass through: a misspelled `defaultWorkspac`
 * is the exact failure this exists to catch. Leaves are validated where the
 * consumer would otherwise throw or silently fall back.
 */
export const Config: HostConfigSchema = {
  '~standard': {
    version: 1,
    vendor: 'bizsim-pack',
    validate: validateHostConfig,
  },
}

/**
 * Register BizSim host hooks, trace logging, credential inheritance, workspace
 * bootstrapping, present receipts, egress guards, headless HITL answering,
 * and optional web cockpit routes on the Cordis host context.
 */
export function apply(ctx: HostContext, config: BizSimHostConfig = {}): void {
  // Persist redacted bizsim:* traces and host warn/error records through
  // Cordis's native ctx.logger.exporter() seam before later boot hooks run.
  installHostLogExporter(ctx, config.hostLog)

  // Provide ctx.bizsim for sibling host hooks and DSH Typed Tools; automatically
  // unregistered when the plugin fiber unloads.
  const bizsimService = createBizSimHostService()
  installBizSimService(ctx, bizsimService)

  // Expose Lead-only case-scoped typed tools when DSH ToolsService activates.
  ctx.inject(['tools'], (child) => {
    child.effect(
      () => installBizSimTypedTools(child, bizsimService),
      'bizsim: typed tools',
    )
  })

  // A fresh environment must not ask the user for a key it already has
  // (BUG-095). The seam is provided by a sibling row that may activate after
  // this one, so the copy waits for it instead of sampling a missing service;
  // a composition with no seam (headless) leaves this fiber waiting, which is
  // how the optional cockpit route already behaves.
  installCredentialInheritance(ctx, config.credentials)

  // Isolate a fresh home onto default-bsim-workspace (or configured workspace)
  // before DSH's first-use flow falls back to generic default-workspace.
  installDefaultWorkspaceBootstrap(ctx, config.defaultWorkspace)

  // Present receipts travel with the case; the log remains the fallback.
  installPresentReceipts(ctx)

  // Link a newly created Lead session to its case after the log proves cwd.
  installSessionLink(ctx)

  // Observe finalized tool outcomes on DSH's weakest non-waterfall hook.
  installRuntimeToolObserver(ctx, (agent: unknown) => sessionDirectoryOf(ctx, agent))

  // The cockpit route is optional: a headless profile has no webserver.
  ctx.inject(['webServer'], (child) => {
    child.effect(
      () => registerCockpitRoutes(child, config.defaultWorkspace ? { defaultWorkspace: config.defaultWorkspace } : {}),
      'bizsim: cockpit routes',
    )
  })

  ctx.on('user-questions/request', async (request, next) => {
    const runDir = sessionDirectoryOf(ctx, request.agent)
    if (typeof runDir !== 'string') return next()
    const batch = readHeadlessAnswerBatch(runDir, request.questions)
    if (batch) {
      const sessionId = stringOrNull(request.agent?.session?.header?.id)
      emitHostTrace(ctx, 'bizsim:hitl', 'info', {
        kind: 'hitl.headless',
        sessionId,
        run: runDir,
        questionCount: Array.isArray(request.questions) ? request.questions.length : 0,
      })
    }
    return batch ?? next()
  }, { prepend: true })

  // A v2+ run with a restricted/secret source denies web tools for every role;
  // the analyst/critic also lose the tool face, so this is the second half.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const toolName = typeof exec.name === 'string' ? exec.name : ''
    const toolArgs = isPlainRecord(exec.arguments) ? exec.arguments : {}
    // The unbounded-ask guard runs before the run gate: the incident's `-1`
    // asks (BUG-325) fired at H0, before any case existed.
    const askDecision = askTimeoutDecision(toolName, toolArgs)
    if (askDecision) {
      const askSessionId = stringOrNull(exec.agent?.session?.header?.id)
      emitHostTrace(ctx, 'bizsim:hitl', 'warn', {
        kind: 'ask.unbounded.deny',
        sessionId: askSessionId,
        tool: 'ask_user_question',
        code: stringOrNull(askDecision.info.code),
        reason: stringOrNull(askDecision.reason) ?? '',
      })
      return askDecision
    }
    // The fences cover every case in the session's workspace, not only the
    // bound one, and keep deciding when no single case resolves (BUG-734).
    const scope = fenceScopeOf(ctx, exec.agent)
    if (scope.run === null && scope.cases.length === 0 && !scope.unreadable) return next()
    const cwd = effectiveWorkingDirOf(ctx, exec.agent) ?? scope.run ?? scope.workspace
    let decision: PolicyDenyDecision | null = null
    try {
      decision = answersWriteDecision(scope, toolName, toolArgs, cwd === null ? {} : { cwd })
        ?? shellEgressDecision(scope, toolName, toolArgs, cwd === null ? {} : { cwd })
        ?? webEgressDecision(scope, toolName, toolArgs)
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error)
      decision = {
        kind: 'deny',
        reason: `tool execution denied: egress guard failed closed (${detail})`,
        info: {
          name: 'BizSimPolicyError',
          code: BIZSIM_ERROR_CODES.EGRESS_FAIL_CLOSED,
        },
      }
    }
    if (decision) {
      const sessionId = stringOrNull(exec.agent?.session?.header?.id)
      emitHostTrace(ctx, 'bizsim:egress', 'warn', {
        kind: 'egress.deny',
        sessionId,
        run: scope.run,
        tool: typeof exec.name === 'string' ? exec.name : null,
        code: stringOrNull(decision.info.code),
        reason: stringOrNull(decision.reason),
      })
    }
    return decision ?? next()
  })
}
