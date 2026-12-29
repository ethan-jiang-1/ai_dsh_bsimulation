import fs from 'node:fs'
import path from 'node:path'
import { buildProjection, isRunDir } from './projection.ts'
import { buildProcessDetail } from './process.ts'
import { buildStudioDetail } from './studio.ts'
import { MAX_BP_BYTES, createCase } from './new-case.ts'
import {
  defaultBsimWorkspacePath,
  ensureDefaultBsimWorkspace,
  isDshDefaultWorkspace,
  resolveConfiguredStartupWorkspace,
  resolveDefaultWorkspaceDirName,
  resolveHostHomeAndProfile,
} from '../host/default-workspace.ts'
import { emitHostTrace, type HostLoggerContext } from '../host/trace-log.ts'
import {
  getHostService,
  type HostConnectionService,
  type HostWorkingDirectoryService,
} from '../host/host-services.ts'
import type { RetryBreakerTracker } from '../host/retry-breaker.ts'
import { enterSession, resolveRunForSession, resolveSessionRun } from '../host/workspace.ts'
import { isLoopingSymlink, lstatOrNull } from '../lib/case-ops.ts'
import { acceptPackForRun } from '../lib/pack-accept.ts'
import { renderCleanBriefExport } from '../lib/pack.ts'
import { isExecutiveBriefExportMode, type ExecutiveBriefExportMode } from '../shared/executive-brief-export.ts'
import type { ChildSubagentSummary } from '../lib/session-log.ts'
import { readState } from '../lib/state.ts'
import { MAX_CASE_PATHS, readCases } from './cases.ts'
import {
  listBundledSpecimens,
  projectBundledSpecimen,
  projectBundledSpecimenProcess,
  projectBundledSpecimenStudio,
  resolveBundledSpecimen,
  type ResolvedSpecimen,
} from './specimen.ts'
import { listSimulationMethodManifests } from '../shared/methods/manifests.generated.ts'
import { booleanField, enumOf, finiteNumber, nonEmptyString, ownProp, plainObject, strictString } from '../lib/decode.ts'
import { canonicalPath, packRoot } from '../lib/paths.ts'
import { caseFiles, finalFile, isArtifactReadError, parseJsonObject } from '../lib/read.ts'
import { GrammarError, RULE } from '../lib/document.ts'
import {
  assertWorkspace,
  assertWorkspaceBoundary,
  hasDirectStateFile,
  isDirectoryPath,
  qualifiesAsRunSet,
  qualifiesAsWorkspace,
} from '../lib/workspace.ts'
import { LOCALE_VALUES, readRunSettingsResult, writeRunSettings } from '../lib/run-settings.ts'
import { ingestToInbox } from '../lib/ingest.ts'
import { asText, codedError, errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'

/** Raw-body ceiling for the bounded cases request. */
const MAX_CASE_BODY_BYTES = 256 * 1024
/** Create request carries the BP text; leave JSON overhead headroom. */
const MAX_CREATE_BODY_BYTES = MAX_BP_BYTES + 64 * 1024

/** Minimal incoming HTTP request contract accepted by cockpit route handlers. */
export interface CockpitRouteRequest {
  readonly method?: string | undefined
  url?: string | undefined
  readonly headers?: Readonly<Record<string, unknown>> | undefined
  readonly [Symbol.asyncIterator]?: (() => AsyncIterator<unknown>) | undefined
}

/** Minimal HTTP response contract written by cockpit route handlers. */
export interface CockpitRouteResponse {
  writeHead: (statusCode: number, headers?: Readonly<Record<string, string>>) => unknown
  end: (body?: string) => unknown
}

/** DSH `webServer` service registration contract consumed by `registerCockpitRoutes`. */
export type CockpitWebAuthPolicy = 'anonymous' | 'required' | 'deny'

/** DSH `WebAuthenticationRule`: fixed policy or synchronous per-request selector. */
export type CockpitWebAuthRule =
  | CockpitWebAuthPolicy
  | ((request: { readonly method?: string | undefined }) => CockpitWebAuthPolicy)

export interface CockpitWebServerLike {
  readonly register: (spec: {
    readonly kind: 'exact' | 'prefix'
    readonly path: string
    readonly handler: (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>
    readonly auth?: CockpitWebAuthRule | undefined
  }) => () => void
}

/** Default-workspace configuration threaded from plugin host config to cockpit routes. */
export interface CockpitDefaultWorkspaceConfig {
  readonly directoryName?: string | null | undefined
  readonly documentsDir?: string | null | undefined
  readonly home?: string | undefined
  readonly env?: Readonly<Record<string, string | undefined>> | undefined
}

/** Optional options passed to `registerCockpitRoutes`. */
export interface RegisterCockpitRoutesOptions {
  readonly defaultWorkspace?: CockpitDefaultWorkspaceConfig | undefined
  readonly retryBreaker?: RetryBreakerTracker | undefined
  readonly specimensRoot?: string | undefined
  /**
   * Host-provided admission callable, bound to a context that injected
   * `connection.authentication`. The route context itself must not access
   * Connection's nested auth service without that inject.
   */
  readonly admitConnection?: ((request: CockpitRouteRequest) => unknown) | undefined
}

/** Cordis child context consumed by `registerCockpitRoutes`. */
export interface CockpitRouteContext extends HostLoggerContext {
  readonly webServer?: CockpitWebServerLike | undefined
  readonly connection?: HostConnectionService | undefined
}

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function send(
  res: CockpitRouteResponse,
  status: number,
  body: unknown,
  type = 'application/json',
  extraHeaders?: Readonly<Record<string, string>>,
): void {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  res.writeHead(status, {
    ...extraHeaders,
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(payload)
}

function runFrom(req: CockpitRouteRequest): string | null {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const value = url.searchParams.get('run')
  if (!value) return null
  // A read route accepts an absolute run bundle or an absolute workspace; a
  // relative value is never resolved against the server cwd (the contract
  // refuses it as `not-a-run`, and `isRunDir` below answers 404 for it).
  if (!path.isAbsolute(value)) return value
  // The client sends the session cwd (the workspace). A workspace path is not a
  // run bundle, so resolve the session's run from it: the single-run rule keeps
  // today's client working without it ever learning a run path.
  if (isDirectoryPath(value) && !hasDirectStateFile(value)) {
    const resolved = resolveRunForSession({ header: { cwd: value } }, {})
    if (resolved.run) return resolved.run
    // A linked single run is still the only case in this workspace: the route is
    // read-only, so naming it beats a bare `not-a-run` for a documented
    // workspace-shaped request.
    const runs = 'runs' in resolved && Array.isArray(resolved.runs) ? resolved.runs : []
    if (runs.length === 1 && typeof runs[0] === 'string') return runs[0]
  }
  return value
}

/**
 * A session opened ON the run set is the one input the read model used to
 * misread: it resolved `<runSet>/runs`, found nothing, and answered `no-run`,
 * so the panel said "no case open" while twenty cases sat one directory up.
 * Name it instead. DSH will happily register a run set as a workspace; only
 * this route can tell the user what they actually opened.
 */
function runSetRefusal(req: CockpitRouteRequest): { readonly code: string; readonly workspace: string } | null {
  const value = new URL(req.url ?? '/', 'http://localhost').searchParams.get('run')
  if (!value || !path.isAbsolute(value) || !isDirectoryPath(value)) return null
  try {
    const canonical = canonicalPath(value)
    if (qualifiesAsRunSet(canonical) && !qualifiesAsWorkspace(canonical)) {
      return { code: 'run-set-as-workspace', workspace: path.dirname(value) }
    }
  } catch (error) {
    if (isArtifactReadError(error)) return null
    throw error
  }
  return null
}

function nulRunRefusal(value: string | null): { readonly error: string; readonly code: string } | null {
  return value !== null && value.includes('\0')
    ? { error: 'run path contains a NUL byte', code: 'invalid-run' }
    : null
}

function symlinkedRunRefusal(run: string): { readonly error: string; readonly code: string } | null {
  const resolved = path.resolve(run)
  let leaf: fs.Stats | null = null
  try {
    leaf = lstatOrNull(resolved)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ELOOP' || code === 'ENAMETOOLONG' || code === 'EACCES') return null
    throw error
  }
  if (leaf?.isSymbolicLink()) {
    if (isLoopingSymlink(resolved)) return null
    return { error: 'symlinked run directory is refused', code: 'symlink-run' }
  }
  const parent = path.dirname(resolved)
  // Skip depth-1 OS symlinks (e.g., macOS /tmp, /var, /etc) so /tmp/nope stays 404 not-a-run.
  if (path.dirname(parent) !== path.parse(parent).root) {
    let parentStat: fs.Stats | null = null
    try {
      parentStat = lstatOrNull(parent)
    } catch (error) {
      const code = errorCodeOf(error)
      if (code === 'ELOOP' || code === 'ENAMETOOLONG' || code === 'EACCES') return null
      throw error
    }
    if (parentStat?.isSymbolicLink()) {
      return { error: 'symlinked runs directory is refused', code: 'symlink-runs' }
    }
  }
  return null
}

const SESSION_TRACE_TIMEOUT_MS = 1500
const MAX_TRACED_SUBAGENTS = 32

function traceSessionServiceOf(
  ctx: CockpitRouteContext,
): ((sessionId: string, signal?: AbortSignal) => Promise<unknown>) | null {
  const service = getHostService(ctx, 'sessionQuery')
  return service && typeof service.traceSession === 'function'
    ? service.traceSession.bind(service)
    : null
}

function collectTracedSubagents(trace: unknown): ChildSubagentSummary[] {
  if (!isRecord(trace)) return []
  const descendants = ownProp(trace, 'descendants')
  if (!Array.isArray(descendants)) return []
  const queue: unknown[] = []
  const pushNodes = (nodes: readonly unknown[]): void => {
    for (const item of nodes) queue.push(item)
  }
  pushNodes(descendants)
  const seen = new Set<string>()
  const out: ChildSubagentSummary[] = []
  while (queue.length > 0 && out.length < MAX_TRACED_SUBAGENTS) {
    const node = queue.shift()
    if (!isRecord(node)) continue
    const rawSession = ownProp(node, 'session')
    const session = isRecord(rawSession) ? rawSession : null
    const rawHeader = session ? ownProp(session, 'header') : undefined
    const header = isRecord(rawHeader) ? rawHeader : null
    const idRes = header ? nonEmptyString(ownProp(header, 'id')) : null
    const id = idRes?.ok ? idRes.value : null
    if (id && !seen.has(id)) {
      seen.add(id)
      if (header && ownProp(header, 'origin') === 'subagent') {
        const presetRes = nonEmptyString(ownProp(header, 'agentPreset'))
        const preset = presetRes.ok ? presetRes.value : null
        out.push({ sessionId: id, mode: 'unknown', role: preset ?? id })
      }
    }
    const childNodes = ownProp(node, 'descendants')
    if (Array.isArray(childNodes)) pushNodes(childNodes)
  }
  return out
}

async function resolveProcessSubagents(
  ctx: CockpitRouteContext,
  run: string,
  sessionId: string,
  traceSession: (sessionId: string, signal?: AbortSignal) => Promise<unknown>,
): Promise<readonly ChildSubagentSummary[] | undefined> {
  try {
    const trace = await traceSession(sessionId, AbortSignal.timeout(SESSION_TRACE_TIMEOUT_MS))
    return collectTracedSubagents(trace)
  } catch (error) {
    emitHostTrace(ctx, 'bizsim:cockpit', 'warn', {
      kind: 'cockpit.sessionQueryFallback',
      run,
      sessionId,
      message: errorMessageOf(error),
    })
    return undefined
  }
}

function resolveSpecimenQuery(
  url: URL,
  res: CockpitRouteResponse,
  specimensRoot?: string,
): ResolvedSpecimen | null {
  if (url.searchParams.has('run') || url.searchParams.has('session')) {
    send(res, 400, { error: 'specimen cannot be combined with run or session', code: 'invalid-specimen' })
    return null
  }
  const allSpecimens = url.searchParams.getAll('specimen')
  if (allSpecimens.length !== 1) {
    send(res, 400, { error: 'duplicate specimen parameter is not allowed', code: 'invalid-specimen' })
    return null
  }
  const resolved = resolveBundledSpecimen(allSpecimens[0], { specimensRoot })
  if (!resolved.ok) {
    send(res, resolved.status, { error: resolved.error, code: resolved.code })
    return null
  }
  return resolved
}

function projectionRoute(
  ctx: CockpitRouteContext,
  req: CockpitRouteRequest,
  res: CockpitRouteResponse,
  retryBreaker?: RetryBreakerTracker,
  specimensRoot?: string,
): void | Promise<void> {
  const method = asText(req.method ?? 'GET', 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    send(res, 405, { error: 'projection is a read-only route; use GET', code: 'method-not-allowed' })
    return
  }
  const url = new URL(req.url ?? '/', 'http://localhost')
  const detail = url.searchParams.get('detail')
  if (detail !== null && !enumOf(detail, ['process', 'studio'] as const, 'detail').ok) {
    send(res, 400, { error: 'unsupported detail; expected process or studio', code: 'invalid-detail' })
    return
  }
  if (url.searchParams.has('specimen')) {
    const resolved = resolveSpecimenQuery(url, res, specimensRoot)
    if (!resolved) return
    if (detail === 'process') {
      const procRes = projectBundledSpecimenProcess(resolved)
      if (!procRes.ok) {
        send(res, procRes.status, { error: procRes.error, code: procRes.code })
        return
      }
      send(res, 200, procRes.data)
      return
    }
    if (detail === 'studio') {
      const studioRes = projectBundledSpecimenStudio(resolved)
      if (!studioRes.ok) {
        send(res, studioRes.status, { error: studioRes.error, code: studioRes.code })
        return
      }
      send(res, 200, studioRes.data)
      return
    }
    const projRes = projectBundledSpecimen(resolved)
    if (!projRes.ok) {
      send(res, projRes.status, { error: projRes.error, code: projRes.code })
      return
    }
    send(res, 200, projRes.data)
    return
  }
  const nulRun = nulRunRefusal(url.searchParams.get('run'))
  if (nulRun) {
    send(res, 400, nulRun)
    return
  }
  const onRunSet = runSetRefusal(req)
  if (onRunSet) {
    send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet })
    return
  }
  const run = runFrom(req)
  if (!run) {
    // The session has no case yet. That is an empty read, not a failure: a
    // steady state answers 200 empty (BUG-329) so the poll logs no warn.
    // `no-run` stays the shared token; an old host still says it as a 404.
    send(res, 200, { code: 'no-run', run: null })
    return
  }
  const symRefusal = symlinkedRunRefusal(run)
  if (symRefusal) {
    send(res, 400, symRefusal)
    return
  }
  if (!isRunDir(run)) {
    send(res, 404, { error: 'run bundle not found', code: 'not-a-run' })
    return
  }
  // A damaged state is a data condition, not a bad request: name the artifact
  // and keep the parser/errno text in the host log instead of the response.
  try {
    readState(run)
  } catch (error) {
    emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.projection', run, detail: 'state', message: errorMessageOf(error) })
    send(res, 400, { error: 'state.json is unreadable; repair the case and refresh', code: 'state-unreadable' })
    return
  }
  try {
    if (detail === 'process' || detail === 'studio') {
      const state = readState(run)
      const buildDetail = detail === 'process' ? buildProcessDetail : buildStudioDetail
      const sessionId = nonEmptyString(state.session_id).ok ? state.session_id : null
      const traceSession = sessionId ? traceSessionServiceOf(ctx) : null
      if (!sessionId || !traceSession) {
        send(res, 200, buildDetail(run, state))
        return
      }
      return resolveProcessSubagents(ctx, run, sessionId, traceSession).then((preloadedSubagents) => {
        try {
          send(
            res,
            200,
            buildDetail(
              run,
              state,
              preloadedSubagents !== undefined ? { preloadedSubagents } : {},
            ),
          )
        } catch (error) {
          emitHostTrace(ctx, 'bizsim:cockpit', 'error', { kind: 'cockpit.projection', run, detail, message: errorMessageOf(error) })
          send(res, 400, { error: 'the projection could not be built; repair the case and refresh', code: 'projection-unreadable' })
        }
      })
    }
    const state = readState(run)
    const sessionParam = url.searchParams.get('session')
    const sessionId = sessionParam && sessionParam.trim() !== '' ? sessionParam.trim() : state.session_id
    send(res, 200, buildProjection(run, { retryBreaker, sessionId }))
  } catch (error) {
    emitHostTrace(ctx, 'bizsim:cockpit', 'error', { kind: 'cockpit.projection', run, detail: detail ?? 'brief', message: errorMessageOf(error) })
    send(res, 400, { error: 'the projection could not be built; repair the case and refresh', code: 'projection-unreadable' })
  }
}

function finalRoute(
  ctx: CockpitRouteContext,
  req: CockpitRouteRequest,
  res: CockpitRouteResponse,
  specimensRoot?: string,
): void {
  const method = asText(req.method ?? 'GET', 'GET').toUpperCase()
  if (method !== 'GET') {
    send(res, 405, { error: 'FINAL is a read-only route; use GET', code: 'method-not-allowed' })
    return
  }
  const url = new URL(req.url ?? '/', 'http://localhost')
  const formatValues = url.searchParams.getAll('format')
  if (formatValues.length > 1) {
    send(res, 400, { error: 'duplicate format parameter is not allowed', code: 'invalid-format' })
    return
  }
  const format = formatValues[0] ?? 'raw'
  if (!enumOf(format, ['raw', 'clean'] as const, 'format').ok) {
    send(res, 400, { error: 'unsupported format; expected raw or clean', code: 'invalid-format' })
    return
  }
  const modeValues = url.searchParams.getAll('mode')
  if (modeValues.length > 1) {
    send(res, 400, { error: 'duplicate mode parameter is not allowed', code: 'invalid-mode' })
    return
  }
  const rawMode = modeValues[0] ?? null
  if (rawMode !== null && !isExecutiveBriefExportMode(rawMode)) {
    send(res, 400, { error: 'unsupported mode; expected one_pager, board_memo, or full_pack', code: 'invalid-mode' })
    return
  }
  const requestedMode: ExecutiveBriefExportMode | undefined = rawMode ?? undefined
  let run: string | null = null
  if (url.searchParams.has('specimen')) {
    const resolved = resolveSpecimenQuery(url, res, specimensRoot)
    if (!resolved) return
    run = resolved.dir
  } else {
    const nulRun = nulRunRefusal(url.searchParams.get('run'))
    if (nulRun) {
      send(res, 400, nulRun)
      return
    }
    const onRunSet = runSetRefusal(req)
    if (onRunSet) {
      send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet })
      return
    }
    run = runFrom(req)
    if (!run) {
      send(res, 404, { error: 'no run bound to this session', code: 'no-run' })
      return
    }
    const symRefusal = symlinkedRunRefusal(run)
    if (symRefusal) {
      send(res, 400, symRefusal)
      return
    }
    if (!isRunDir(run)) {
      send(res, 404, { error: 'run bundle not found', code: 'not-a-run' })
      return
    }
  }
  // The one FINAL predicate: a symlinked FINAL or a symlinked `deliverables/`
  // parent can name any file on the host, so it is refused before any read.
  let file
  try {
    file = finalFile(run)
  } catch (error) {
    if (error instanceof GrammarError && (error.rule === RULE.SYMLINK || error.rule === RULE.CONTAINMENT)) {
      send(res, 400, { error: 'FINAL.md is not a readable regular file inside the case; a symlink, directory, or special file is refused', code: 'symlink-final' })
      return
    }
    // An unreadable `deliverables/` (EACCES, EISDIR, a vanished path) is a
    // data condition: answer the route's own coded refusal instead of throwing
    // to the host's last-resort handler, which turns it into an empty 400.
    emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.final', run, message: errorMessageOf(error) })
    send(res, 400, { error: 'deliverables/FINAL.md is unreadable; repair the case and refresh', code: 'unreadable-final' })
    return
  }
  if (!file.exists) {
    send(res, 404, { error: 'FINAL.md not found', code: 'no-final' })
    return
  }
  if (!file.isFile) {
    send(res, 400, { error: 'FINAL.md is not a readable regular file inside the case; a symlink, directory, or special file is refused', code: 'symlink-final' })
    return
  }
  let final = ''
  try {
    final = caseFiles(run).read('deliverables/FINAL.md')
  } catch (error) {
    // An unreadable FINAL (a directory, a permission error) is a row-level
    // read failure, not a rejected handler the host turns into an empty 400.
    send(res, 400, { error: `FINAL.md is unreadable: ${errorMessageOf(error)}`, code: 'unreadable-final' })
    return
  }
  if (format === 'clean') {
    try {
      const clean = renderCleanBriefExport(run, { mode: requestedMode })
      if (clean.ok) {
        send(res, 200, clean.markdown, 'text/markdown; charset=utf-8', {
          'X-BizSim-Export-Format': 'clean',
          'X-BizSim-Export-Mode': clean.mode,
          'X-BizSim-Export-Degraded': clean.degraded ? 'true' : 'false',
        })
        return
      }
      send(res, 200, final, 'text/markdown; charset=utf-8', {
        'X-BizSim-Export-Format': 'raw',
        'X-BizSim-Export-Fallback': clean.reason,
      })
      return
    } catch (error) {
      if (error instanceof GrammarError && (error.rule === RULE.SYMLINK || error.rule === RULE.CONTAINMENT)) {
        send(res, 400, {
          error: 'structured export artifact escapes case root or traverses a symlink',
          code: 'symlink-final',
        })
        return
      }
      emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.final.clean', run, message: errorMessageOf(error) })
      send(res, 200, final, 'text/markdown; charset=utf-8', {
        'X-BizSim-Export-Format': 'raw',
        'X-BizSim-Export-Fallback': 'unreadable-state',
      })
      return
    }
  }
  send(res, 200, final, 'text/markdown; charset=utf-8')
}

/** Read the JSON body of one request under a fixed ceiling. */
async function readJsonBody(req: CockpitRouteRequest, limit = MAX_CASE_BODY_BYTES): Promise<unknown> {
  const iterFactory = req[Symbol.asyncIterator]
  if (typeof iterFactory !== 'function') throw new Error('request body stream unavailable')
  const iterable: AsyncIterable<unknown> = { [Symbol.asyncIterator]: () => iterFactory.call(req) }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of iterable) {
    const buffer = Buffer.isBuffer(chunk)
      ? chunk
      : chunk instanceof Uint8Array
        ? Buffer.from(chunk)
        : Buffer.from(asText(chunk))
    size += buffer.length
    if (size > limit) throw new Error('request body too large')
    chunks.push(buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/**
 * Read-only cases projection: the client posts the workspace paths it already
 * has, and the host validates and reads only those run bundles. A path that is
 * not a run becomes an `isRun: false` row; a malformed request is a 400, never
 * a 500. Nothing is written and no runs root is scanned.
 */
async function casesRoute(
  ctx: CockpitRouteContext,
  req: CockpitRouteRequest,
  res: CockpitRouteResponse,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): Promise<void> {
  if (req.method !== undefined && req.method !== 'POST') {
    send(res, 405, { error: 'POST required' })
    return
  }
  let payload: unknown
  try {
    payload = await readJsonBody(req)
  } catch (error) {
    send(res, 400, { error: errorMessageOf(error) })
    return
  }
  const bodyRes = plainObject(payload)
  const rawPaths = bodyRes.ok ? ownProp(bodyRes.value, 'paths') : undefined
  if (!bodyRes.ok || !Array.isArray(rawPaths)) {
    send(res, 400, { error: 'paths must be an array' })
    return
  }
  const body = bodyRes.value
  const paths: unknown[] = rawPaths
  if (paths.length > MAX_CASE_PATHS) {
    send(res, 400, { error: `at most ${MAX_CASE_PATHS} paths` })
    return
  }
  if (paths.some(value => typeof value === 'string' && value.includes('\0'))) {
    send(res, 400, { error: 'workspace path contains a NUL byte', code: 'invalid-path' })
    return
  }
  // `readCase` degrades one bad bundle as a row and never throws. A workspace
  // whose `runs` is a symlink or a non-directory is a payload refusal: answer
  // 400 rather than listing runs from outside the workspace.
  let cases
  try {
    const defaultWorkspacePath = defaultBsimWorkspacePath(defaultWorkspaceConfig)
    cases = readCases(paths, { defaultWorkspacePath })
  } catch (error) {
    const code = errorCodeOf(error) ?? 'cases-unreadable'
    emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.cases', code, message: errorMessageOf(error) })
    const message = code === 'symlink-runs'
      ? 'symlinked runs directory is refused'
      : code === 'runs-not-directory'
        ? 'runs path is not a directory'
        : 'workspace cases are unreadable'
    send(res, 400, { error: message, code })
    return
  }
  // The caller asks which run its session is bound to: only the host can resolve
  // the effective working directory (a viewer's header cwd is the project). No
  // session, a dead one, or an unresolvable one simply answers no current run.
  let currentRun: string | null = null
  const sessionIdRes = nonEmptyString(ownProp(body, 'session'))
  const sessionId = sessionIdRes.ok ? sessionIdRes.value : ''
  if (sessionId !== '') {
    try {
      const agents = getHostService(ctx, 'agents')
      const agent = typeof agents?.get === 'function' ? agents.get(sessionId) : null
      if (isRecord(agent)) {
        const service = safeService(ctx)
        const resolved = resolveRunForSession(agent.session, { ctx, workingDirectory: service })
        // Only an explicit binding counts: the resolver's single-run fallback is a
        // projection convenience, and the project path alone must not mark a run.
        if ((resolved.source === 'binding' || resolved.source === 'owner') && typeof resolved.run === 'string' && resolved.run !== '') {
          currentRun = resolved.run
        }
      } else {
        const resolved = await resolveSessionRun(ctx, sessionId, { allowSingle: false })
        if ((resolved?.source === 'binding' || resolved?.source === 'owner') && typeof resolved.run === 'string' && resolved.run !== '') {
          currentRun = resolved.run
        }
      }
    } catch {
      currentRun = null
    }
  }
  // Always answer the key: `null` means "the host resolved no binding", which a
  // viewer surface must distinguish from a legacy payload that has no key at all.
  send(res, 200, { cases, currentRun: currentRun ?? null })
}

async function readPostJsonObject(
  req: CockpitRouteRequest,
  res: CockpitRouteResponse,
  limit: number,
): Promise<Record<string, unknown> | null> {
  if (req.method !== undefined && req.method !== 'POST') {
    send(res, 405, { error: 'POST required' })
    return null
  }
  let payload: unknown
  try {
    payload = await readJsonBody(req, limit)
  } catch (error) {
    send(res, 400, { error: errorMessageOf(error) })
    return null
  }
  const decoded = plainObject(payload)
  if (!decoded.ok) {
    send(res, 400, { error: 'expected a JSON object' })
    return null
  }
  return decoded.value
}

/**
 * Host write path for one new simulation. The project folder, slug, BP size, and
 * init are validated in `createCase`; the client never writes the case.
 */
function redactCockpitFsError(code: string | undefined, rawMessage: string): string | null {
  if (code === 'EACCES' || code === 'EPERM') return 'permission denied while accessing workspace files'
  if (code === 'ENOSPC') return 'insufficient disk space while writing workspace files'
  if (code === 'EROFS') return 'workspace filesystem is read-only'
  if (code === 'EIO') return 'I/O error while accessing workspace files'
  if (/permission denied|no space left|read-only file system|input\/output error/i.test(rawMessage)) {
    return 'unable to access workspace files due to a filesystem error'
  }
  return null
}

const NEW_CASE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'symlink-runs': 'symlinked runs directory is refused',
  'runs-not-directory': 'runs path is not a directory',
  'case-exists': 'case already exists for that slug',
  'workspace-in-home': 'workspace is inside the DSH home; choose a project directory outside it',
  'run-bundle-as-workspace': 'workspace is a run bundle, not a project directory',
  'run-set-as-workspace': 'workspace is a run set, not a project directory',
  'workspace-missing': 'workspace is unavailable or protected',
  'workspace-not-directory': 'workspace is unavailable or protected',
  'workspace-in-pack': 'workspace is unavailable or protected',
  'workspace-in-protected-root': 'workspace is unavailable or protected',
  'workspace-in-run-bundle': 'workspace is unavailable or protected',
  'workspace-root': 'workspace is unavailable or protected',
}

const WORKSPACE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'workspace-required': 'workspace is unavailable; create it first or pass an existing directory',
  'workspace-not-absolute': 'workspace must be an absolute path',
  'run-bundle-as-workspace': 'workspace is a run bundle, not a project directory',
  'run-set-as-workspace': 'workspace is a run set, not a project directory',
  'workspace-missing': 'workspace is unavailable; create it first or pass an existing directory',
  'workspace-not-directory': 'workspace is unavailable; create it first or pass an existing directory',
  'workspace-in-pack': 'workspace is unavailable; create it first or pass an existing directory',
  'workspace-in-home': 'workspace is unavailable; create it first or pass an existing directory',
  'workspace-in-protected-root': 'workspace is unavailable; create it first or pass an existing directory',
  'workspace-in-run-bundle': 'workspace is unavailable; create it first or pass an existing directory',
  'workspace-root': 'workspace is unavailable; create it first or pass an existing directory',
}

const ACCEPT_PACK_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'pack-already-matched': 'case already matches the running pack',
  'pack-already-accepted': 'case already accepted the running pack',
  'unsupported-schema': 'case schema version is outside this pack\'s supported range',
  'terminal-case': 'terminal case cannot accept a pack update',
}

function mappedMessage(table: Readonly<Record<string, string>>, code: string | undefined): string | undefined {
  if (code === undefined) return undefined
  const value = ownProp(table, code)
  const decoded = strictString(value)
  return decoded.ok ? decoded.value : undefined
}

function newCaseRoute(
  ctx: CockpitRouteContext,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): RouteHandler {
  return async function newCaseHandler(req, res) {
    const body = await readPostJsonObject(req, res, MAX_CREATE_BODY_BYTES)
    if (!body) return
    try {
      const { home } = resolveHostHomeAndProfile(ctx, {
        home: defaultWorkspaceConfig?.home,
        env: defaultWorkspaceConfig?.env ?? process.env,
      })
      const created = createCase({
        question: body.question,
        slug: body.slug,
        bpText: body.bpText,
        runType: body.runType,
        simulationMethod: body.simulationMethod,
        language: body.language,
        workspace: body.workspace,
        home,
      })
      // The case exists; session linking happens asynchronously through the
      // public session/created event, so the client must not claim a live link.
      send(res, 201, { ...created, session: 'pending' })
    } catch (error) {
      const code = errorCodeOf(error)
      const rawMessage = errorMessageOf(error)
      emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.cases.new', code, message: rawMessage })
      const fsError = redactCockpitFsError(code, rawMessage)
      const portable = fsError ?? mappedMessage(NEW_CASE_ERROR_MESSAGES, code) ?? rawMessage
      send(res, 400, code !== undefined ? { error: portable, code } : { error: portable })
    }
  }
}

/**
 * Read-only startup workspace lookup. The client cannot read the host process
 * env or `setup.json`; this route is the bridge. It never creates a directory.
 */
function workspaceRoute(
  ctx: CockpitRouteContext,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): RouteHandler {
  return function workspaceHandler(req, res) {
    if (req.method !== undefined && req.method !== 'GET') {
      send(res, 405, { error: 'GET required' })
      return
    }
    const { workspace, source, exists } = resolveConfiguredStartupWorkspace(ctx, {
      home: defaultWorkspaceConfig?.home,
      env: defaultWorkspaceConfig?.env ?? process.env,
    })
    const resolved = { workspace, source }
    try {
      const defaultWorkspaceName = resolveDefaultWorkspaceDirName({
        directoryName: defaultWorkspaceConfig?.directoryName,
        env: defaultWorkspaceConfig?.env,
      })
      send(res, 200, { ...resolved, exists, defaultWorkspaceName })
    } catch (error) {
      const msg = isRecord(error) && typeof error.message === 'string' ? error.message : errorMessageOf(error)
      send(res, 200, {
        ...resolved,
        exists,
        defaultWorkspaceName: null,
        defaultWorkspaceError: msg,
      })
    }
  }
}

function workspaceOfRequest(
  ctx: CockpitRouteContext,
  url: URL,
  payload: Record<string, unknown> | null,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): string {
  const raw = (payload ? ownProp(payload, 'workspace') : undefined) ?? url.searchParams.get('workspace')
  const trimmedRes = nonEmptyString(raw, 'workspace')
  if (!trimmedRes.ok) throw codedError('workspace-required', 'workspace is required')
  const trimmed = trimmedRes.value
  if (!path.isAbsolute(trimmed)) throw codedError('workspace-not-absolute', 'workspace must be an absolute path')
  const { home } = resolveHostHomeAndProfile(ctx, {
    home: defaultWorkspaceConfig?.home,
    env: defaultWorkspaceConfig?.env ?? process.env,
  })
  return assertWorkspace(path.resolve(trimmed), {
    packRoot: packRoot(),
    home,
  })
}

/**
 * Workspace-level run settings: one bounded read/write route, no run file.
 */
function runSettingsRoute(
  ctx: CockpitRouteContext,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): RouteHandler {
  return async function runSettingsHandler(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const { home } = resolveHostHomeAndProfile(ctx, {
      home: defaultWorkspaceConfig?.home,
      env: defaultWorkspaceConfig?.env ?? process.env,
    })
    if (req.method === undefined || req.method === 'GET') {
      try {
        if (isDshDefaultWorkspace(url.searchParams.get('workspace'), home)) {
          send(res, 200, { settings: null, code: 'dsh-default-workspace' })
          return
        }
        const workspace = workspaceOfRequest(ctx, url, null, defaultWorkspaceConfig)
        const result = readRunSettingsResult(workspace)
        if (!result.ok) {
          // A damaged settings file is a user-fixable data condition, not a
          // server fault: answer a portable artifact-named refusal and keep the
          // parser/errno text in the host log.
          emitHostTrace(ctx, 'bizsim:cockpit', 'warn', {
            kind: 'cockpit.run-settings',
            workspace,
            code: result.code,
            message: result.error,
          })
          send(res, 400, { error: 'runs/_run-settings.json is unreadable; repair or delete it and retry', code: result.code })
          return
        }
        send(res, 200, { settings: result.settings })
      } catch (error) {
        const code = errorCodeOf(error)
        const message = errorMessageOf(error)
        emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.run-settings', code, message })
        send(res, 400, {
          error: mappedMessage(WORKSPACE_ERROR_MESSAGES, code)
            ?? 'workspace is unavailable; create it first or pass an existing directory',
          code: 'invalid-workspace',
        })
      }
      return
    }
    if (req.method !== 'POST') {
      send(res, 405, { error: 'GET or POST required' })
      return
    }
    let payload: unknown
    try {
      payload = await readJsonBody(req, 64 * 1024)
    } catch (error) {
      send(res, 400, { error: errorMessageOf(error) })
      return
    }
    const payloadRes = plainObject(payload)
    const settingsRes = payloadRes.ok ? plainObject(ownProp(payloadRes.value, 'settings')) : null
    if (!payloadRes.ok || !settingsRes?.ok) {
      send(res, 400, { error: 'settings must be an object', code: 'invalid-settings-payload' })
      return
    }
    const bodyObj = payloadRes.value
    const settingsObj = settingsRes.value
    try {
      const rawWorkspace = ownProp(bodyObj, 'workspace') ?? url.searchParams.get('workspace')
      if (isDshDefaultWorkspace(rawWorkspace, home)) {
        send(res, 400, {
          error: 'DSH default workspace does not store BizSim run settings; switch to a BizSim workspace first',
          code: 'dsh-default-workspace',
        })
        return
      }
      if (Object.hasOwn(settingsObj, 'locale')) {
        const loc = ownProp(settingsObj, 'locale')
        if (loc !== null && loc !== undefined && loc !== '') {
          const locText = typeof loc === 'string' ? loc.trim() : loc
          if (!enumOf(locText, LOCALE_VALUES, 'locale').ok) {
            send(res, 400, {
              error: `unknown locale: ${asText(loc)}`,
              code: 'invalid-settings-value',
              field: 'locale',
            })
            return
          }
        }
      }
      const workspace = workspaceOfRequest(ctx, url, bodyObj, defaultWorkspaceConfig)
      send(res, 200, { settings: writeRunSettings(workspace, settingsObj) })
    } catch (error) {
      // A refused settings write keeps its machine code and field so the client
      // can point at the group instead of showing a generic failure.
      const rawMessage = errorMessageOf(error)
      const code = errorCodeOf(error)
      emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.run-settings', code, message: rawMessage })
      if (code === 'settings-unreadable') {
        send(res, 500, {
          error: 'runs/_run-settings.json is unreadable; repair or delete it and retry',
          code: 'settings-unreadable',
        })
        return
      }
      if (code === 'symlink-runs' || code === 'runs-not-directory') {
        send(res, 400, {
          error: code === 'symlink-runs' ? 'symlinked runs directory is refused' : 'runs path is not a directory',
          code,
        })
        return
      }
      const workspaceError = mappedMessage(WORKSPACE_ERROR_MESSAGES, code)
      if (workspaceError !== undefined) {
        send(res, 400, { error: workspaceError, code: 'invalid-workspace' })
        return
      }
      const fsError = redactCockpitFsError(code, rawMessage)
      if (fsError) {
        send(res, code === 'ENOSPC' ? 507 : 400, code !== undefined ? { error: fsError, code } : { error: fsError })
        return
      }
      const body: { error: string; code?: string; field?: string } = { error: rawMessage }
      if (code !== undefined) body.code = code
      if (isRecord(error) && typeof error.field === 'string') body.field = error.field
      send(res, 400, body)
    }
  }
}

function defaultWorkspaceRoute(
  ctx: CockpitRouteContext,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): RouteHandler {
  return async function defaultWorkspace(req, res) {
    if (req.method !== undefined && req.method !== 'POST') {
      send(res, 405, { error: 'POST required', code: 'method-not-allowed' })
      return
    }
    try {
      const result = await ensureDefaultBsimWorkspace(ctx, defaultWorkspaceConfig ?? {})
      send(res, 200, result)
    } catch (error) {
      const statusRes = isRecord(error) ? finiteNumber(error.status, 'status') : null
      const status = statusRes?.ok ? statusRes.value : 400
      const msgRes = isRecord(error) ? strictString(error.message, 'message') : null
      const msg = msgRes?.ok ? msgRes.value : errorMessageOf(error)
      const body: { error: string; code?: string } = { error: msg }
      const code = errorCodeOf(error)
      if (code !== undefined) body.code = code
      send(res, status, body)
    }
  }
}

function parseRouteErrorPayload(payload: unknown): { readonly code: string | null; readonly error: string | null } {
  if (typeof payload !== 'string' || !payload.startsWith('{')) return { code: null, error: null }
  const parsed = parseJsonObject(payload)
  if (!parsed.ok) return { code: null, error: null }
  const obj = plainObject(parsed.value)
  if (!obj.ok) return { code: null, error: null }
  const codeRes = strictString(ownProp(obj.value, 'code'))
  const errRes = strictString(ownProp(obj.value, 'error'))
  return {
    code: codeRes.ok ? codeRes.value : null,
    error: errRes.ok ? errRes.value : null,
  }
}

/**
 * The host's own caller decision: its trust fence and cookie/Peer check in one
 * call (`ctx.connection.admit`: `{ peer }` allows, `{ rejection }` refuses).
 * A context without the service cannot authenticate anybody, which is not a
 * licence to serve a write.
 * @returns the status to refuse with, or undefined to proceed
 */
function callerRefusal(
  ctx: CockpitRouteContext,
  req: CockpitRouteRequest,
  admitConnection?: (request: CockpitRouteRequest) => unknown,
): number | undefined {
  // Real Cordis contexts are strict proxies: nested service reads inside
  // `connection.admit` require the calling context to have injected both
  // `connection` and `connection.authentication`. The host passes an admit
  // callable bound to that injected context; a fake/plain connection service
  // remains usable through the direct fallback below.
  let admission: unknown
  let attempted = false
  if (typeof admitConnection === 'function') {
    attempted = true
    try {
      admission = admitConnection(req)
    } catch {
      return 503
    }
  }
  if (!attempted || admission === undefined) {
    let connection: HostConnectionService | undefined
    try {
      connection = getHostService(ctx, 'connection') ?? undefined
      if (connection === undefined) connection = ctx.connection
    } catch {
      connection = undefined
    }
    // No service, or a service that cannot answer, authenticates nobody: a write is
    // refused rather than served. The host's contract is `{ peer } | { rejection }`.
    if (!connection || typeof connection.admit !== 'function') return 401
    try {
      admission = connection.admit(req)
    } catch {
      return 503
    }
  }
  if (!isRecord(admission)) return 401
  if (Object.hasOwn(admission, 'peer')) return undefined
  const rejection = finiteNumber(ownProp(admission, 'rejection'))
  return rejection.ok ? rejection.value : 401
}

/**
 * Observe 4xx/5xx Cockpit responses via `ctx.logger('bizsim:cockpit')` without touching request bodies.
 * `isWrite` marks a route that changes product or host state: those pass the
 * host's caller decision before any read or effect.
 */
function observeRouteErrors(
  ctx: CockpitRouteContext,
  routePath: string,
  handler: RouteHandler,
  isWrite: ((req: CockpitRouteRequest) => boolean) | null = null,
  admitConnection?: (request: CockpitRouteRequest) => unknown,
): RouteHandler {
  return function observedRoute(req, res) {
    if (isWrite && isWrite(req)) {
      const refusal = callerRefusal(ctx, req, admitConnection)
      if (refusal !== undefined) {
        send(res, refusal, { error: 'unauthorized', code: 'unauthorized' })
        return
      }
    }
    let status = 200
    const wrappedRes: CockpitRouteResponse = {
      writeHead: (code, ...rest) => {
        if (typeof code === 'number') status = code
        return res.writeHead(code, ...rest)
      },
      end: (payload) => {
        if (status >= 400) {
          const parsed = parseRouteErrorPayload(payload)
          emitHostTrace(ctx, 'bizsim:cockpit', status >= 500 ? 'error' : 'warn', {
            kind: 'cockpit.error',
            method: asText(req.method ?? 'GET', 'GET').toUpperCase(),
            path: routePath,
            status,
            code: parsed.code,
            error: parsed.error,
          })
        }
        return res.end(payload)
      },
    }
    return handler(req, wrappedRes)
  }
}

/** Read-only engine manifest catalog served directly from generated manifests (or `ctx.bizsim`). */
function methodsRoute(ctx: CockpitRouteContext): RouteHandler {
  return function methodsHandler(req, res) {
    const method = asText(req.method ?? 'GET', 'GET').toUpperCase()
    if (method !== 'GET' && method !== 'HEAD') {
      send(res, 405, { error: 'methods is a read-only route; use GET', code: 'method-not-allowed' })
      return
    }
    const service = getHostService(ctx, 'bizsim')
    const methods = typeof service?.listMethodManifests === 'function'
      ? service.listMethodManifests()
      : listSimulationMethodManifests()
    send(res, 200, { methods })
  }
}

/** Read-only catalog of validated bundled specimens (never listed in `/bizsim/cases`). */
function specimensRoute(specimensRoot?: string): RouteHandler {
  return function specimensHandler(req, res) {
    const method = asText(req.method ?? 'GET', 'GET').toUpperCase()
    if (method !== 'GET' && method !== 'HEAD') {
      send(res, 405, { error: 'specimens is a read-only route; use GET', code: 'method-not-allowed' })
      return
    }
    send(res, 200, { specimens: listBundledSpecimens({ specimensRoot }) })
  }
}

/** Register the pack's twelve routes (six read-only, five write, one settings pair) on the host webserver. */
export function registerCockpitRoutes(
  ctx: CockpitRouteContext,
  options: RegisterCockpitRoutesOptions = {},
): () => void {
  if (!ctx.webServer) {
    throw new Error('webServer service is unavailable')
  }
  const defaultWorkspaceConfig = options.defaultWorkspace
  const disposers = [
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/methods',
      handler: observeRouteErrors(ctx, '/bizsim/methods', methodsRoute(ctx)),
      auth: 'anonymous',
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/specimens',
      handler: observeRouteErrors(ctx, '/bizsim/specimens', specimensRoute(options.specimensRoot)),
      auth: 'anonymous',
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/projection',
      handler: observeRouteErrors(
        ctx,
        '/bizsim/projection',
        bindRoute(ctx, (req, res) => projectionRoute(ctx, req, res, options.retryBreaker, options.specimensRoot)),
      ),
      auth: 'anonymous',
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/final',
      handler: observeRouteErrors(
        ctx,
        '/bizsim/final',
        bindRoute(ctx, (req, res) => { finalRoute(ctx, req, res, options.specimensRoot) }),
      ),
      auth: 'anonymous',
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/cases',
      handler: observeRouteErrors(ctx, '/bizsim/cases', (req, res) => casesRoute(ctx, req, res, defaultWorkspaceConfig)),
      auth: 'anonymous',
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/cases/new',
      handler: observeRouteErrors(ctx, '/bizsim/cases/new', newCaseRoute(ctx, defaultWorkspaceConfig), () => true, options.admitConnection),
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/run-settings',
      handler: observeRouteErrors(
        ctx,
        '/bizsim/run-settings',
        runSettingsRoute(ctx, defaultWorkspaceConfig),
        req => asText(req.method ?? '', '').toUpperCase() === 'POST',
        options.admitConnection,
      ),
      auth: request => (asText(request.method ?? '', '').toUpperCase() === 'POST' ? 'required' : 'anonymous'),
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/workspace',
      handler: observeRouteErrors(ctx, '/bizsim/workspace', workspaceRoute(ctx, defaultWorkspaceConfig), null, options.admitConnection),
      auth: 'anonymous',
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/workspace/default',
      handler: observeRouteErrors(ctx, '/bizsim/workspace/default', defaultWorkspaceRoute(ctx, defaultWorkspaceConfig), () => true, options.admitConnection),
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/session/enter',
      handler: observeRouteErrors(ctx, '/bizsim/session/enter', sessionEnterRoute(ctx), () => true, options.admitConnection),
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/intake/import',
      handler: observeRouteErrors(ctx, '/bizsim/intake/import', intakeImportRoute(ctx, defaultWorkspaceConfig), () => true, options.admitConnection),
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/bizsim/case/accept-pack',
      handler: observeRouteErrors(ctx, '/bizsim/case/accept-pack', acceptPackRoute(ctx, defaultWorkspaceConfig), () => true, options.admitConnection),
    }),
  ]
  return () => {
    for (const dispose of disposers) dispose()
  }
}

function intakeImportRoute(
  ctx: CockpitRouteContext,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): RouteHandler {
  return async function intakeImport(req, res) {
    if (req.method !== undefined && req.method !== 'POST') {
      send(res, 405, { error: 'POST required', code: 'method-not-allowed' })
      return
    }
    let payload: unknown
    try {
      payload = await readJsonBody(req, 64 * 1024)
    } catch (error) {
      send(res, 400, { error: errorMessageOf(error), code: 'invalid-json' })
      return
    }
    const payloadRes = plainObject(payload)
    if (!payloadRes.ok) {
      send(res, 400, { error: 'expected a JSON object', code: 'invalid-payload' })
      return
    }
    const bodyObj = payloadRes.value
    const url = new URL(req.url ?? '/', 'http://localhost')
    const rawWorkspace = ownProp(bodyObj, 'workspace') ?? url.searchParams.get('workspace')
    const { home } = resolveHostHomeAndProfile(ctx, {
      home: defaultWorkspaceConfig?.home,
      env: defaultWorkspaceConfig?.env ?? process.env,
    })
    if (isDshDefaultWorkspace(rawWorkspace, home)) {
      send(res, 400, {
        error: 'DSH default workspace cannot store BizSim intake materials; switch to a BizSim workspace first',
        code: 'dsh-default-workspace',
      })
      return
    }
    let workspace: string
    try {
      workspace = workspaceOfRequest(ctx, url, bodyObj, defaultWorkspaceConfig)
    } catch (error) {
      const code = errorCodeOf(error)
      const rawMessage = errorMessageOf(error)
      emitHostTrace(ctx, 'bizsim:cockpit', 'warn', { kind: 'cockpit.intake.import', code, message: rawMessage })
      send(res, 400, {
        error: mappedMessage(WORKSPACE_ERROR_MESSAGES, code)
          ?? 'workspace is unavailable; create it first or pass an existing directory',
        code: 'invalid-workspace',
      })
      return
    }
    const sourcePathRes = nonEmptyString(ownProp(bodyObj, 'sourcePath'), 'sourcePath')
    if (!sourcePathRes.ok || !path.isAbsolute(sourcePathRes.value)) {
      send(res, 400, { error: 'sourcePath must be an absolute path', code: 'invalid_source_path' })
      return
    }
    try {
      const result = ingestToInbox({
        workspace,
        sourcePath: sourcePathRes.value,
        home,
      })
      send(res, 201, result)
    } catch (error) {
      const msg = isRecord(error) && typeof error.message === 'string' ? error.message : errorMessageOf(error)
      const errCode = errorCodeOf(error)
      const fsError = redactCockpitFsError(errCode, msg)
      const body: { error: string; code: string; details?: unknown } = {
        error: fsError ?? msg,
        code: errCode ?? 'ingest-failed',
      }
      if (!fsError && isRecord(error) && error.details !== undefined) body.details = error.details
      send(res, 400, body)
    }
  }
}

/**
 * Host write path for one session binding. The session id travels in the body so
 * the route stays an exact path; every refusal is a 4xx with a readable error.
 */
function acceptPackRoute(
  ctx?: CockpitRouteContext,
  defaultWorkspaceConfig?: CockpitDefaultWorkspaceConfig,
): RouteHandler {
  return async function acceptPackHandler(req, res) {
    const body = await readPostJsonObject(req, res, 16 * 1024)
    if (!body) return
    const rawRunRes = nonEmptyString(ownProp(body, 'run'), 'run')
    const rawRun = rawRunRes.ok ? rawRunRes.value : ''
    if (!rawRun || !path.isAbsolute(rawRun)) {
      send(res, 400, { error: 'run must be an absolute run directory path', code: 'invalid-run' })
      return
    }
    const nulRun = nulRunRefusal(rawRun)
    if (nulRun) {
      send(res, 400, nulRun)
      return
    }
    const target = path.resolve(rawRun)
    const symlinkRefusal = symlinkedRunRefusal(target)
    if (symlinkRefusal) {
      send(res, 400, symlinkRefusal)
      return
    }
    if (!isRunDir(target)) {
      send(res, 400, { error: 'run bundle not found', code: 'not-a-run' })
      return
    }
    const runsParent = path.dirname(target)
    const workspaceDir = path.basename(runsParent) === 'runs' ? path.dirname(runsParent) : runsParent
    const { home } = resolveHostHomeAndProfile(ctx ?? { get: () => undefined }, {
      home: defaultWorkspaceConfig?.home,
      env: defaultWorkspaceConfig?.env ?? process.env,
    })
    try {
      assertWorkspaceBoundary(workspaceDir, { packRoot: packRoot(), home })
    } catch (error) {
      emitHostTrace(ctx ?? { get: () => undefined }, 'bizsim:cockpit', 'warn', {
        kind: 'cockpit.accept-pack',
        message: errorMessageOf(error),
      })
      send(res, 400, { error: 'run is outside an allowed project workspace', code: 'protected-root' })
      return
    }
    try {
      const updated = acceptPackForRun(target)
      send(res, 200, {
        accepted: true,
        status: {
          run_id: updated.run_id,
          phase: updated.phase,
          revision: updated.revision,
          pack_accept: updated.pack_accept ?? null,
        },
      })
    } catch (error) {
      const code = errorCodeOf(error)
      const rawMessage = errorMessageOf(error)
      emitHostTrace(ctx ?? { get: () => undefined }, 'bizsim:cockpit', 'warn', {
        kind: 'cockpit.accept-pack',
        code,
        message: rawMessage,
      })
      const portable = mappedMessage(ACCEPT_PACK_ERROR_MESSAGES, code) ?? 'pack acceptance was refused'
      send(res, 400, { error: portable, code: 'accept-pack-refused' })
    }
  }
}

/**
 * Mount the read-only projection routes and bounded session-enter endpoint on
 * the host `webServer`. Returns a single disposer owned by Cordis's effect fiber.
 */
function sessionEnterRoute(ctx: CockpitRouteContext): RouteHandler {
  return async function sessionEnter(req, res) {
    const body = await readPostJsonObject(req, res, 64 * 1024)
    if (!body) return
    const sessionIdRes = strictString(ownProp(body, 'sessionId'))
    const runRes = strictString(ownProp(body, 'run'))
    const modeRes = strictString(ownProp(body, 'mode'))
    const takeoverRes = booleanField(ownProp(body, 'takeover'))
    const rawCandidates = ownProp(body, 'candidates')
    const rawActiveSessions = ownProp(body, 'activeSessions')
    const wsRes = strictString(ownProp(body, 'workspace'))
    const result = await enterSession(ctx, {
      sessionId: sessionIdRes.ok ? sessionIdRes.value : undefined,
      run: runRes.ok ? runRes.value : undefined,
      mode: modeRes.ok ? modeRes.value : undefined,
      takeover: takeoverRes.ok ? takeoverRes.value : false,
      candidates: Array.isArray(rawCandidates) ? rawCandidates : undefined,
      activeSessions: Array.isArray(rawActiveSessions) ? rawActiveSessions : undefined,
      workspace: wsRes.ok ? wsRes.value : undefined,
    })
    send(res, result.error ? 400 : 200, result)
  }
}

function applyResolvedRunToUrl(
  req: CockpitRouteRequest,
  url: URL,
  resolved: { readonly run?: string | undefined } | null | undefined,
): void {
  if (resolved?.run) {
    url.searchParams.set('run', resolved.run)
    req.url = `${url.pathname}?${url.searchParams.toString()}`
  }
}

function bindRoute(ctx: CockpitRouteContext, handler: RouteHandler): RouteHandler {
  return function bound(req, res) {
    if (req.url && /[?&]session=/.test(req.url)) {
      const url = new URL(req.url, 'http://localhost')
      if (url.searchParams.has('specimen')) return handler(req, res)
      const allRuns = url.searchParams.getAll('run')
      const sessionId = url.searchParams.get('session') ?? ''
      if (allRuns.every(v => v.trim() === '') && sessionId) {
        let agent: unknown = null
        try {
          const agents = getHostService(ctx, 'agents')
          agent = typeof agents?.get === 'function' ? agents.get(sessionId) : null
        } catch {
          agent = null
        }
        if (isRecord(agent)) {
          const resolved = resolveRunForSession(agent.session, { ctx, workingDirectory: safeService(ctx), allowSingle: false })
          applyResolvedRunToUrl(req, url, resolved)
          return handler(req, res)
        }
        return (async () => {
          const resolved = await resolveSessionRun(ctx, sessionId, { allowSingle: false })
          applyResolvedRunToUrl(req, url, resolved)
          return handler(req, res)
        })()
      }
    }
    return handler(req, res)
  }
}

function safeService(ctx: CockpitRouteContext): HostWorkingDirectoryService | null {
  try {
    const service = getHostService(ctx, 'workingDirectory')
    return service && typeof service.get === 'function' ? service : null
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: optional DSH workingDirectory service returns null when unregistered
    return null
  }
}
