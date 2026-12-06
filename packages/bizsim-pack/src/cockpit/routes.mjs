import path from 'node:path';
import { buildProjection, isRunDir } from './projection.mjs';
import { buildProcessDetail } from './process.mjs';
import { buildStudioDetail } from './studio.mjs';
import { MAX_BP_BYTES, createCase } from './new-case.mjs';
import {
  defaultBsimWorkspacePath,
  ensureDefaultBsimWorkspace,
  isDshDefaultWorkspace,
  resolveConfiguredStartupWorkspace,
  resolveDefaultWorkspaceDirName,
  resolveHostHomeAndProfile,
} from '../host/default-workspace.mjs';
import { emitHostTrace } from '../host/trace-log.mjs';
import { enterSession, resolveRunForSession, resolveSessionRun } from '../host/workspace.mjs';
import { lstatOrNull } from '../lib/case-ops.mjs';
import { readState } from '../lib/state.mjs';
import { MAX_CASE_PATHS, readCases } from './cases.mjs';
import { canonicalPath, packRoot } from '../lib/paths.mjs';
import { caseFiles, finalFile, isArtifactReadError } from '../lib/read.mjs';
import { GrammarError, RULE } from '../lib/document.mjs';
import {
  assertWorkspace,
  hasDirectStateFile,
  isDirectoryPath,
  qualifiesAsRunSet,
  qualifiesAsWorkspace,
} from '../lib/workspace.mjs';
import { LOCALE_VALUES, readRunSettingsResult, writeRunSettings } from '../lib/run-settings.mjs';
import { ingestToInbox } from '../lib/ingest.mjs';

/** Raw-body ceiling for the bounded cases request. */
const MAX_CASE_BODY_BYTES = 256 * 1024;
/** Create request carries the BP text; leave JSON overhead headroom. */
const MAX_CREATE_BODY_BYTES = MAX_BP_BYTES + 64 * 1024;

function send(res, status, body, type = 'application/json') {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function runFrom(req) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const value = url.searchParams.get('run');
  // The client sends the session cwd (the workspace). A workspace path is not a
  // run bundle, so resolve the session's run from it: the single-run rule keeps
  // today's client working without it ever learning a run path.
  if (value && isDirectoryPath(value) && !hasDirectStateFile(value)) {
    const resolved = resolveRunForSession({ header: { cwd: value } }, {});
    if (resolved?.run) return resolved.run;
  }
  return value;
}

/**
 * A session opened ON the run set is the one input the read model used to
 * misread: it resolved `<runSet>/runs`, found nothing, and answered `no-run`,
 * so the panel said "no case open" while twenty cases sat one directory up.
 * Name it instead. DSH will happily register a run set as a workspace; only
 * this route can tell the user what they actually opened.
 */
function runSetRefusal(req) {
  const value = new URL(req.url ?? '/', 'http://localhost').searchParams.get('run');
  if (!value || !isDirectoryPath(value)) return null;
  try {
    const canonical = canonicalPath(value);
    if (qualifiesAsRunSet(canonical) && !qualifiesAsWorkspace(canonical)) {
      return { code: 'run-set-as-workspace', workspace: path.dirname(value) };
    }
  } catch (error) {
    if (isArtifactReadError(error)) return null;
    throw error;
  }
  return null;
}

function symlinkedRunRefusal(run) {
  const resolved = path.resolve(run);
  if (lstatOrNull(resolved)?.isSymbolicLink()) {
    return { error: 'symlinked run directory is refused', code: 'symlink-run' };
  }
  if (lstatOrNull(path.dirname(resolved))?.isSymbolicLink()) {
    return { error: 'symlinked runs directory is refused', code: 'symlink-runs' };
  }
  return null;
}

function projectionRoute(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const onRunSet = runSetRefusal(req);
  if (onRunSet) {
    send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet });
    return;
  }
  const run = runFrom(req);
  const detail = url.searchParams.get('detail');
  if (!run) {
    // The session has no case yet. That is an empty read, not a failure: a
    // steady state answers 200 empty (BUG-329) so the poll logs no warn.
    // `no-run` stays the shared token; an old host still says it as a 404.
    send(res, 200, { code: 'no-run', run: null });
    return;
  }
  if (!isRunDir(run)) {
    send(res, 404, { error: 'run bundle not found', code: 'not-a-run' });
    return;
  }
  const symRefusal = symlinkedRunRefusal(run);
  if (symRefusal) {
    send(res, 400, symRefusal);
    return;
  }
  try {
    if (detail === 'process') {
      send(res, 200, buildProcessDetail(run, readState(run)));
      return;
    }
    if (detail === 'studio') {
      send(res, 200, buildStudioDetail(run, readState(run)));
      return;
    }
    send(res, 200, buildProjection(run));
  } catch (error) {
    send(res, 400, { error: error.message });
  }
}

function finalRoute(req, res) {
  const method = String(req?.method ?? 'GET').toUpperCase();
  if (method !== 'GET') {
    send(res, 405, { error: 'FINAL is a read-only route; use GET', code: 'method-not-allowed' });
    return;
  }
  const onRunSet = runSetRefusal(req);
  if (onRunSet) {
    send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet });
    return;
  }
  const run = runFrom(req);
  if (!run) {
    send(res, 404, { error: 'no run bound to this session', code: 'no-run' });
    return;
  }
  if (!isRunDir(run)) {
    send(res, 404, { error: 'run bundle not found', code: 'not-a-run' });
    return;
  }
  const symRefusal = symlinkedRunRefusal(run);
  if (symRefusal) {
    send(res, 400, symRefusal);
    return;
  }
  // The one FINAL predicate: a symlinked FINAL or a symlinked `deliverables/`
  // parent can name any file on the host, so it is refused before any read.
  let file;
  try {
    file = finalFile(run);
  } catch (error) {
    if (error instanceof GrammarError && (error.rule === RULE.SYMLINK || error.rule === RULE.CONTAINMENT)) {
      send(res, 400, { error: 'FINAL.md is not a readable regular file inside the case; a symlink, directory, or special file is refused', code: 'symlink-final' });
      return;
    }
    throw error;
  }
  if (!file.exists) {
    send(res, 404, { error: 'FINAL.md not found', code: 'no-final' });
    return;
  }
  if (!file.isFile) {
    send(res, 400, { error: 'FINAL.md is not a readable regular file inside the case; a symlink, directory, or special file is refused', code: 'symlink-final' });
    return;
  }
  let final = '';
  try {
    final = caseFiles(run).read('deliverables/FINAL.md');
  } catch (error) {
    // An unreadable FINAL (a directory, a permission error) is a row-level
    // read failure, not a rejected handler the host turns into an empty 400.
    send(res, 400, { error: `FINAL.md is unreadable: ${error.message}`, code: 'unreadable-final' });
    return;
  }
  send(res, 200, final, 'text/markdown; charset=utf-8');
}

/** Read the JSON body of one request under a fixed ceiling. */
async function readJsonBody(req, limit = MAX_CASE_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit) throw new Error('request body too large');
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/**
 * Read-only cases projection: the client posts the workspace paths it already
 * has, and the host validates and reads only those run bundles. A path that is
 * not a run becomes an `isRun: false` row; a malformed request is a 400, never
 * a 500. Nothing is written and no runs root is scanned.
 */
/**
 * @param {any} ctx
 * @param {any} req
 * @param {any} res
 * @param {{ directoryName?: string | null, documentsDir?: string | null, home?: string, env?: Record<string, string | undefined> } | undefined} [defaultWorkspaceConfig]
 */
async function casesRoute(ctx, req, res, defaultWorkspaceConfig = undefined) {
  if (req.method !== undefined && req.method !== 'POST') {
    send(res, 405, { error: 'POST required' });
    return;
  }
  let payload;
  try {
    payload = await readJsonBody(req);
  } catch (error) {
    send(res, 400, { error: error.message });
    return;
  }
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.paths)) {
    send(res, 400, { error: 'paths must be an array' });
    return;
  }
  if (payload.paths.length > MAX_CASE_PATHS) {
    send(res, 400, { error: `at most ${MAX_CASE_PATHS} paths` });
    return;
  }
  // `readCase` degrades one bad bundle as a row and never throws. A workspace
  // whose `runs` is a symlink or a non-directory is a payload refusal: answer
  // 400 rather than listing runs from outside the workspace.
  let cases;
  try {
    const defaultWorkspacePath = defaultBsimWorkspacePath(defaultWorkspaceConfig);
    cases = readCases(payload.paths, { defaultWorkspacePath });
  } catch (error) {
    send(res, 400, { error: error.message, code: error.code ?? 'cases-unreadable' });
    return;
  }
  // The caller asks which run its session is bound to: only the host can resolve
  // the effective working directory (a viewer's header cwd is the project). No
  // session, a dead one, or an unresolvable one simply answers no current run.
  let currentRun = null;
  if (typeof payload.session === 'string' && payload.session !== '') {
    try {
      const agent = ctx?.get?.('agents')?.get?.(payload.session) ?? null;
      if (agent) {
        const service = ctx?.get?.('workingDirectory') ?? null;
        const resolved = resolveRunForSession(agent.session, { workingDirectory: service });
        // Only an explicit binding counts: the resolver's single-run fallback is a
        // projection convenience, and the project path alone must not mark a run.
        if ((resolved?.source === 'binding' || resolved?.source === 'owner') && typeof resolved.run === 'string' && resolved.run !== '') {
          currentRun = resolved.run;
        }
      } else {
        const resolved = await resolveSessionRun(ctx, payload.session, { allowSingle: false });
        if ((resolved?.source === 'binding' || resolved?.source === 'owner') && typeof resolved.run === 'string' && resolved.run !== '') {
          currentRun = resolved.run;
        }
      }
    } catch {
      currentRun = null;
    }
  }
  // Always answer the key: `null` means "the host resolved no binding", which a
  // viewer surface must distinguish from a legacy payload that has no key at all.
  send(res, 200, { cases, currentRun: currentRun ?? null });
}

/**
 * Host write path for one new simulation. The project folder, slug, BP size, and
 * init are validated in `createCase`; the client never writes the case.
 * @param {any} ctx
 * @param {{ home?: string, env?: Record<string, string | undefined> } | undefined} [defaultWorkspaceConfig]
 */
function newCaseRoute(ctx, defaultWorkspaceConfig = undefined) {
  return async function newCaseHandler(req, res) {
    if (req.method !== undefined && req.method !== 'POST') {
      send(res, 405, { error: 'POST required' });
      return;
    }
    let payload;
    try {
      payload = await readJsonBody(req, MAX_CREATE_BODY_BYTES);
    } catch (error) {
      send(res, 400, { error: error.message });
      return;
    }
    if (!payload || typeof payload !== 'object') {
      send(res, 400, { error: 'expected a JSON object' });
      return;
    }
    try {
      const { home } = resolveHostHomeAndProfile(ctx, {
        home: defaultWorkspaceConfig?.home,
        env: defaultWorkspaceConfig?.env ?? process.env,
      });
      const created = createCase({
        question: payload.question,
        slug: payload.slug,
        bpText: payload.bpText,
        runType: payload.runType,
        language: payload.language,
        workspace: payload.workspace,
        home,
      });
      // The case exists; session linking happens asynchronously through the
      // public session/created event, so the client must not claim a live link.
      send(res, 201, { ...created, session: 'pending' });
    } catch (error) {
      send(res, 400, typeof error?.code === 'string' ? { error: error.message, code: error.code } : { error: error.message });
    }
  };
}

/** Register the pack's nine routes (four read-only, four write, one settings pair) on the host webserver. */
/**
 * Read-only startup workspace lookup. The client cannot read the host process
 * env or `setup.json`; this route is the bridge. It never creates a directory.
 * @param {{ directoryName?: string | null, documentsDir?: string | null, home?: string, env?: Record<string, string | undefined> } | undefined} [defaultWorkspaceConfig]
 */
function workspaceRoute(ctx, defaultWorkspaceConfig = undefined) {
  return function workspaceHandler(req, res) {
    if (req.method !== undefined && req.method !== 'GET') {
      send(res, 405, { error: 'GET required' });
      return;
    }
    const { workspace, source, exists } = resolveConfiguredStartupWorkspace(ctx, {
      home: defaultWorkspaceConfig?.home,
      env: defaultWorkspaceConfig?.env ?? process.env,
    });
    const resolved = { workspace, source };
    try {
      const defaultWorkspaceName = resolveDefaultWorkspaceDirName({
        directoryName: defaultWorkspaceConfig?.directoryName,
        env: defaultWorkspaceConfig?.env,
      });
      send(res, 200, { ...resolved, exists, defaultWorkspaceName });
    } catch (error) {
      send(res, 200, {
        ...resolved,
        exists,
        defaultWorkspaceName: null,
        defaultWorkspaceError: error?.message ?? String(error),
      });
    }
  };
}

/**
 * @param {any} ctx
 * @param {URL} url
 * @param {any} payload
 * @param {{ home?: string, env?: Record<string, string | undefined> } | undefined} [defaultWorkspaceConfig]
 */
function workspaceOfRequest(ctx, url, payload, defaultWorkspaceConfig = undefined) {
  const raw = payload?.workspace ?? url.searchParams.get('workspace');
  if (typeof raw !== 'string' || raw.trim() === '') throw new Error('workspace is required');
  const trimmed = raw.trim();
  if (!path.isAbsolute(trimmed)) throw new Error('workspace must be an absolute path');
  const { home } = resolveHostHomeAndProfile(ctx, {
    home: defaultWorkspaceConfig?.home,
    env: defaultWorkspaceConfig?.env ?? process.env,
  });
  return assertWorkspace(path.resolve(trimmed), {
    packRoot: packRoot(),
    home,
  });
}

/**
 * Workspace-level run settings: one bounded read/write route, no run file.
 * @param {any} ctx
 * @param {{ home?: string, env?: Record<string, string | undefined> } | undefined} [defaultWorkspaceConfig]
 */
function runSettingsRoute(ctx, defaultWorkspaceConfig = undefined) {
  return async function runSettingsHandler(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const { home } = resolveHostHomeAndProfile(ctx, {
      home: defaultWorkspaceConfig?.home,
      env: defaultWorkspaceConfig?.env ?? process.env,
    });
    if (req.method === undefined || req.method === 'GET') {
      try {
        if (isDshDefaultWorkspace(url.searchParams.get('workspace'), home)) {
          send(res, 200, { settings: null, code: 'dsh-default-workspace' });
          return;
        }
        const workspace = workspaceOfRequest(ctx, url, null, defaultWorkspaceConfig);
        const result = readRunSettingsResult(workspace);
        if (!result.ok) {
          send(res, 500, { error: result.error, code: result.code });
          return;
        }
        send(res, 200, { settings: result.settings });
      } catch (error) {
        send(res, 400, { error: error.message });
      }
      return;
    }
    if (req.method !== 'POST') {
      send(res, 405, { error: 'GET or POST required' });
      return;
    }
    let payload;
    try {
      payload = await readJsonBody(req, 64 * 1024);
    } catch (error) {
      send(res, 400, { error: error.message });
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || !payload.settings || typeof payload.settings !== 'object' || Array.isArray(payload.settings)) {
      send(res, 400, { error: 'settings must be an object', code: 'invalid-settings-payload' });
      return;
    }
    try {
      const rawWorkspace = payload.workspace ?? url.searchParams.get('workspace');
      if (isDshDefaultWorkspace(rawWorkspace, home)) {
        send(res, 400, {
          error: 'DSH default workspace does not store BizSim run settings; switch to a BizSim workspace first',
          code: 'dsh-default-workspace',
        });
        return;
      }
      if ('locale' in payload.settings) {
        const loc = payload.settings.locale;
        if (loc !== null && loc !== undefined && loc !== ''
          && (typeof loc !== 'string' || !LOCALE_VALUES.includes(loc.trim()))) {
          send(res, 400, {
            error: `unknown locale: ${String(loc)}`,
            code: 'invalid-settings-value',
            field: 'locale',
          });
          return;
        }
      }
      const workspace = workspaceOfRequest(ctx, url, payload, defaultWorkspaceConfig);
      send(res, 200, { settings: writeRunSettings(workspace, payload.settings) });
    } catch (error) {
      // A refused settings write keeps its machine code and field so the client
      // can point at the group instead of showing a generic failure.
      const body = { error: error.message };
      if (typeof error?.code === 'string') body.code = error.code;
      if (typeof error?.field === 'string') body.field = error.field;
      send(res, error?.code === 'settings-unreadable' ? 500 : 400, body);
    }
  };
}

/**
 * @param {any} ctx
 * @param {{ directoryName?: string | null, documentsDir?: string | null, home?: string, env?: Record<string, string | undefined> } | undefined} [defaultWorkspaceConfig]
 */
function defaultWorkspaceRoute(ctx, defaultWorkspaceConfig = undefined) {
  return async function defaultWorkspace(req, res) {
    if (req.method !== undefined && req.method !== 'POST') {
      send(res, 405, { error: 'POST required', code: 'method-not-allowed' });
      return;
    }
    try {
      const result = await ensureDefaultBsimWorkspace(ctx, defaultWorkspaceConfig ?? {});
      send(res, 200, result);
    } catch (error) {
      const status = typeof error?.status === 'number' ? error.status : 400;
      const body = { error: error?.message ?? String(error) };
      if (typeof error?.code === 'string') body.code = error.code;
      send(res, status, body);
    }
  };
}

function parseRouteErrorPayload(payload) {
  if (typeof payload !== 'string' || !payload.startsWith('{')) return { code: null, error: null };
  try {
    const parsed = JSON.parse(payload);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { code: null, error: null };
    return {
      code: typeof parsed.code === 'string' ? parsed.code : null,
      error: typeof parsed.error === 'string' ? parsed.error : null,
    };
  } catch {
    return { code: null, error: null };
  }
}

/**
 * The host's own caller decision: its trust fence and cookie/Peer check in one
 * call (`ctx.connection.requestRejection`). A context without the service cannot
 * authenticate anybody, which is not a licence to serve a write.
 * @returns {number | undefined} the status to refuse with, or undefined to proceed
 */
function callerRefusal(ctx, req) {
  // Real Cordis contexts are strict proxies: `ctx.get('connection')` reads the
  // active service without requiring `inject: ['connection']`, so routes stay
  // mountable in webServer-only compositions while still honoring live auth.
  let connection = typeof ctx?.get === 'function' ? ctx.get('connection') : undefined;
  if (connection === undefined) {
    try {
      connection = ctx?.connection;
    } catch {
      // Strict Cordis proxy throws on uninjected property access; fail closed as 401 below.
      connection = undefined;
    }
  }
  // No service, or a service that cannot answer, authenticates nobody: a write is
  // refused rather than served. The host's contract is `401 | 403 | undefined`.
  if (!connection || typeof connection.requestRejection !== 'function') return 401;
  const rejection = connection.requestRejection(req);
  if (rejection === undefined) return undefined;
  return typeof rejection === 'number' ? rejection : 401;
}

/**
 * Observe 4xx/5xx Cockpit responses via `ctx.logger('bizsim:cockpit')` without touching request bodies.
 * `isWrite` marks a route that changes product or host state: those pass the
 * host's caller decision before any read or effect.
 */
function observeRouteErrors(ctx, routePath, handler, isWrite = /** @type {((req: any) => boolean) | null} */ (null)) {
  return function observedRoute(req, res) {
    if (isWrite && isWrite(req)) {
      const refusal = callerRefusal(ctx, req);
      if (refusal !== undefined) {
        send(res, refusal, { error: 'unauthorized', code: 'unauthorized' });
        return;
      }
    }
    let status = 200;
    const wrappedRes = Object.create(res);
    wrappedRes.writeHead = (code, ...rest) => {
      if (typeof code === 'number') status = code;
      return res.writeHead(code, ...rest);
    };
    wrappedRes.end = (payload, ...rest) => {
      if (status >= 400) {
        const parsed = parseRouteErrorPayload(payload);
        emitHostTrace(ctx, 'bizsim:cockpit', status >= 500 ? 'error' : 'warn', {
          kind: 'cockpit.error',
          method: String(req?.method ?? 'GET').toUpperCase(),
          path: routePath,
          status,
          code: parsed.code,
          error: parsed.error,
        });
      }
      return res.end(payload, ...rest);
    };
    return handler(req, wrappedRes);
  };
}

/**
 * @param {any} ctx
 * @param {{ defaultWorkspace?: { directoryName?: string | null, documentsDir?: string | null, home?: string, env?: Record<string, string | undefined> } }} [options]
 */
export function registerCockpitRoutes(ctx, options = {}) {
  const defaultWorkspaceConfig = options?.defaultWorkspace;
  const disposers = [
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/projection', handler: observeRouteErrors(ctx, '/bizsim/projection', bindRoute(ctx, projectionRoute)) }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/final', handler: observeRouteErrors(ctx, '/bizsim/final', bindRoute(ctx, finalRoute)) }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/cases', handler: observeRouteErrors(ctx, '/bizsim/cases', (req, res) => casesRoute(ctx, req, res, defaultWorkspaceConfig)) }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/cases/new', handler: observeRouteErrors(ctx, '/bizsim/cases/new', newCaseRoute(ctx, defaultWorkspaceConfig), () => true) }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/run-settings', handler: observeRouteErrors(ctx, '/bizsim/run-settings', runSettingsRoute(ctx, defaultWorkspaceConfig), (req) => String(req?.method ?? '').toUpperCase() === 'POST') }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/workspace', handler: observeRouteErrors(ctx, '/bizsim/workspace', workspaceRoute(ctx, defaultWorkspaceConfig)) }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/workspace/default', handler: observeRouteErrors(ctx, '/bizsim/workspace/default', defaultWorkspaceRoute(ctx, defaultWorkspaceConfig), () => true) }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/session/enter', handler: observeRouteErrors(ctx, '/bizsim/session/enter', sessionEnterRoute(ctx), () => true) }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/intake/import', handler: observeRouteErrors(ctx, '/bizsim/intake/import', intakeImportRoute(ctx, defaultWorkspaceConfig), () => true) }),
  ];
  return () => {
    for (const dispose of disposers) dispose();
  };
}


/**
 * @param {any} ctx
 * @param {{ directoryName?: string | null, documentsDir?: string | null, home?: string, env?: Record<string, string | undefined> } | undefined} [defaultWorkspaceConfig]
 */
function intakeImportRoute(ctx, defaultWorkspaceConfig = undefined) {
  return async function intakeImport(req, res) {
    if (req.method !== undefined && req.method !== 'POST') {
      send(res, 405, { error: 'POST required', code: 'method-not-allowed' });
      return;
    }
    let payload;
    try {
      payload = await readJsonBody(req, 64 * 1024);
    } catch (error) {
      send(res, 400, { error: error.message, code: 'invalid-json' });
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      send(res, 400, { error: 'expected a JSON object', code: 'invalid-payload' });
      return;
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    const rawWorkspace = payload.workspace ?? url.searchParams.get('workspace');
    const { home } = resolveHostHomeAndProfile(ctx, {
      home: defaultWorkspaceConfig?.home,
      env: defaultWorkspaceConfig?.env ?? process.env,
    });
    if (isDshDefaultWorkspace(rawWorkspace, home)) {
      send(res, 400, {
        error: 'DSH default workspace cannot store BizSim intake materials; switch to a BizSim workspace first',
        code: 'dsh-default-workspace',
      });
      return;
    }
    let workspace;
    try {
      workspace = workspaceOfRequest(ctx, url, payload, defaultWorkspaceConfig);
    } catch (error) {
      send(res, 400, { error: error.message, code: 'invalid-workspace' });
      return;
    }
    if (typeof payload.sourcePath !== 'string' || payload.sourcePath.trim() === '' || !path.isAbsolute(payload.sourcePath.trim())) {
      send(res, 400, { error: 'sourcePath must be an absolute path', code: 'invalid_source_path' });
      return;
    }
    try {
      const result = ingestToInbox({
        workspace,
        sourcePath: payload.sourcePath.trim(),
        home,
      });
      send(res, 201, result);
    } catch (error) {
      const body = { error: error?.message ?? String(error), code: typeof error?.code === 'string' ? error.code : 'ingest-failed' };
      if (error?.details !== undefined) body.details = error.details;
      send(res, 400, body);
    }
  };
}

/**
 * Host write path for one session binding. The session id travels in the body so
 * the route stays an exact path; every refusal is a 4xx with a readable error.
 */
function sessionEnterRoute(ctx) {
  return async function sessionEnter(req, res) {
    if (req.method !== undefined && req.method !== 'POST') {
      send(res, 405, { error: 'POST required' });
      return;
    }
    let payload;
    try {
      payload = await readJsonBody(req, 64 * 1024);
    } catch (error) {
      send(res, 400, { error: error.message });
      return;
    }
    if (!payload || typeof payload !== 'object') {
      send(res, 400, { error: 'expected a JSON object' });
      return;
    }
    const result = await enterSession(ctx, {
      sessionId: payload.sessionId,
      run: payload.run,
      mode: payload.mode,
      candidates: payload.candidates,
      activeSessions: payload.activeSessions,
      workspace: payload.workspace,
    });
    send(res, result.error ? 400 : 200, result);
  };
}


function applyResolvedRunToUrl(req, url, resolved) {
  if (resolved?.run) {
    url.searchParams.set('run', resolved.run);
    url.searchParams.delete('session');
    req.url = `${url.pathname}?${url.searchParams.toString()}`;
  }
}

function bindRoute(ctx, handler) {
  return function bound(req, res) {
    if (req.url && !/[?&]run=/.test(req.url) && /[?&]session=/.test(req.url)) {
      const url = new URL(req.url, 'http://localhost');
      const sessionId = url.searchParams.get('session') ?? '';
      if (sessionId) {
        let agent = null;
        try {
          agent = ctx.get?.('agents')?.get?.(sessionId) ?? null;
        } catch {
          agent = null;
        }
        if (agent) {
          const resolved = resolveRunForSession(agent.session, { workingDirectory: safeService(ctx), allowSingle: false });
          applyResolvedRunToUrl(req, url, resolved);
          return handler(req, res);
        }
        return (async () => {
          const resolved = await resolveSessionRun(ctx, sessionId, { allowSingle: false });
          applyResolvedRunToUrl(req, url, resolved);
          return handler(req, res);
        })();
      }
    }
    return handler(req, res);
  };
}

function safeService(ctx) {
  try {
    const service = ctx.get?.('workingDirectory');
    return service && typeof service.get === 'function' ? service : null;
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: optional DSH workingDirectory service returns null when unregistered
    return null;
  }
}
