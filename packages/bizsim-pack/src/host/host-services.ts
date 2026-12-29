import { isRecord } from '../lib/value.ts'
import { hostService, type HostLoggerContext } from './trace-log.ts'

/**
 * The narrow DSH host service shapes BizSim asks for through `ctx.get(name)`.
 * They stay structural (the host owns the real classes): a service may expose
 * any subset, and a caller still checks the method it is about to call.
 */
export interface HostWorkingDirectoryService {
  readonly get?: ((session: unknown) => unknown) | undefined
  readonly set?: ((agent: unknown, target: string) => unknown) | undefined
}

export interface HostWorkspaceRegistryService {
  readonly archivedSessionIds?: Iterable<unknown> | undefined
  readonly list?: (() => unknown) | undefined
  readonly archiveSession?: ((id: string) => unknown) | undefined
}

export interface HostSessionQueryService {
  readonly observeSession?: ((id: string, opts: { readonly signal: AbortSignal }) => Promise<unknown>) | undefined
  readonly traceSession?: ((sessionId: string, signal?: AbortSignal) => Promise<unknown>) | undefined
}

export interface HostAgentsService {
  readonly get?: ((id: string) => unknown) | undefined
}

export interface HostAgentPresetsService {
  readonly composedPreset?: ((ctx: unknown) => unknown) | undefined
  readonly presetForSession?: ((session: unknown) => unknown) | undefined
}

export interface HostConnectionService {
  readonly admit?: ((request: unknown) => unknown) | undefined
}

export interface HostBizSimService {
  readonly listMethodManifests?: (() => readonly unknown[]) | undefined
}

/** The host services the pack reads, keyed by their `ctx.get(name)` name. */
export interface HostServiceMap {
  agents: HostAgentsService
  bizsim: HostBizSimService
  workingDirectory: HostWorkingDirectoryService
  workspaceRegistry: HostWorkspaceRegistryService
  sessionQuery: HostSessionQueryService
  agentPresets: HostAgentPresetsService
  connection: HostConnectionService
}

/**
 * Read one optional DSH host service and validate it is a record exactly once.
 * The returned facade is typed but no method is guaranteed: callers still check
 * the method they need, so a partial host service degrades instead of throwing.
 */
export function getHostService<K extends keyof HostServiceMap>(
  ctx: HostLoggerContext | null | undefined,
  name: K,
): HostServiceMap[K] | null {
  const raw = hostService(ctx, name)
  return isRecord(raw) ? raw : null
}
