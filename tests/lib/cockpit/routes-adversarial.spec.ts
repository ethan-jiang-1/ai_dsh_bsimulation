import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { registerCockpitRoutes, type CockpitRouteContext, type CockpitRouteRequest, type CockpitRouteResponse, type RegisterCockpitRoutesOptions } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { writeRunSetMarker } from '../../../packages/bizsim-pack/src/lib/case-create.ts'
import { createCase } from '../../../packages/bizsim-pack/src/cockpit/new-case.ts'
import { acceptPackForRun } from '../../../packages/bizsim-pack/src/lib/pack-accept.ts'
import { assertWorkspace } from '../../../packages/bizsim-pack/src/lib/workspace.ts'
import { mutateState, readState, writeStateAtomic } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { errorCodeOf } from '../../../packages/bizsim-pack/src/lib/value.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { enterSession } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { isDshDefaultWorkspace } from '../../../packages/bizsim-pack/src/host/default-workspace.ts'
import { createRetryBreakerTracker } from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import { readiness } from '../../../packages/bizsim-pack/src/lib/brief-readiness.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { deriveCaseSituation } from '../../../packages/bizsim-pack/src/client/contract/situation.ts'
import { writeFrame } from '../../helpers/run.ts'
import { BP, tempDir } from '../../helpers/paths.ts'
import os from 'node:os'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

interface TraceRecord {
  name: string
  level: string
  args: unknown[]
}

interface RouterExtras {
  get?: (name: string) => unknown
  options?: RegisterCockpitRoutesOptions
  [key: string]: unknown
}

interface FakeHost extends CockpitRouteContext {
  get?: (name: string) => unknown
  logger?: (name: string) => Record<'info' | 'warn' | 'error', (...args: unknown[]) => void>
}

interface HostCtx {
  webServer: { register: (def: { path: string; handler: RouteHandler }) => () => void }
  get: (name: string) => unknown
  connection: { admit: () => unknown }
}

interface RouteJson {
  code?: string
  error?: string
  message?: string
  schema?: string
  run?: { id?: string } | null
  settings?: { pace?: string; locale?: string; [key: string]: unknown }
  model?: { derived?: unknown }
  errors?: unknown[]
  [key: string]: unknown
}

function makeRouter(extras: RouterExtras = {}) {
  const routes = new Map<string, RouteHandler>()
  const traceRecords: TraceRecord[] = []
  const ctx: FakeHost = {
    connection: { admit: () => ({ peer: {} }) },
    webServer: {
      register: (def: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => {
        routes.set(def.path, def.handler)
        return () => { routes.delete(def.path) }
      },
    },
    logger: (name: string) => ({
      info: (...args: unknown[]) => traceRecords.push({ name, level: 'info', args }),
      warn: (...args: unknown[]) => traceRecords.push({ name, level: 'warn', args }),
      error: (...args: unknown[]) => traceRecords.push({ name, level: 'error', args }),
    }),
    ...extras,
  }
  const dispose = registerCockpitRoutes(ctx, extras.options)
  return { routes, traceRecords, dispose }
}

async function callRoute(routes: Map<string, RouteHandler>, routePath: string, { method = 'GET', query = '', body }: { method?: string; query?: string; body?: unknown } = {}) {
  const handler = routes.get(routePath)
  assert.ok(handler, `route ${routePath} not registered`)
  const chunks = body === undefined ? [] : [typeof body === 'string' ? body : JSON.stringify(body)]
  const req = Object.assign(Readable.from(chunks), {
    method,
    url: query ? `${routePath}?${query}` : routePath,
  })
  const out = { status: 0, headers: {} as Record<string, string>, raw: '' }
  const res = {
    writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers },
    end: (payload = '') => { out.raw = payload },
  }
  await handler(req, res)
  let json: RouteJson | null = null
  try { json = JSON.parse(out.raw) as RouteJson } catch { /* non-JSON text/markdown body */ }
  return { ...out, json }
}

function makeProject() {
  const root = tempDir('bsim-routes-adv-')
  const project = path.join(root, 'project')
  const runs = path.join(project, 'runs')
  fs.mkdirSync(runs, { recursive: true })
  writeRunSetMarker(runs)
  const runDir = path.join(runs, 'case-alpha')
  initRun({ runDir, bpPath: BP, runType: 'decision_review' })
  return { root, project, runs, runDir }
}

test('POST /bizsim/run-settings persists to real disk _run-settings.json and rejects invalid values without mutating disk', async () => {
  const { project, runs } = makeProject()
  const { routes, traceRecords } = makeRouter()
  const settingsFile = path.join(runs, '_run-settings.json')

  // Invalid pace and invalid evidence must return 400 and leave disk untouched.
  const badPace = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'warp-speed' } },
  })
  assert.equal(badPace.status, 400)
  assert.equal(badPace.json?.code, 'invalid-settings-value')
  assert.equal(fs.existsSync(settingsFile), false, 'rejected write must never create _run-settings.json')
  assert.ok(traceRecords.some(r => r.name === 'bizsim:cockpit' && r.level === 'warn'))

  // Valid write must persist to actual disk and round-trip through GET (RE-03 disk oracle).
  const okWrite = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'fast', evidence: 'public_research', output: 'brief', locale: 'en' } },
  })
  assert.equal(okWrite.status, 200)
  assert.equal(fs.existsSync(settingsFile), true, 'valid write must land on disk')
  const onDisk = JSON.parse(fs.readFileSync(settingsFile, 'utf8')) as { pace?: string; evidence?: string; output?: string; locale?: string }
  assert.equal(onDisk.pace, 'fast')
  assert.equal(onDisk.evidence, 'public_research')
  assert.equal(onDisk.output, 'brief')
  assert.equal(onDisk.locale, 'en')

  const okRead = await callRoute(routes, '/bizsim/run-settings', {
    method: 'GET',
    query: `workspace=${encodeURIComponent(project)}`,
  })
  assert.equal(okRead.status, 200)
  assert.equal(okRead.json?.settings?.pace, 'fast')

  // Corrupt JSON on disk must fail loudly with a portable coded refusal (never
  // silent defaults, never a 500 that implies a server fault, never the path).
  fs.writeFileSync(settingsFile, '{corrupt json', 'utf8')
  const corruptRead = await callRoute(routes, '/bizsim/run-settings', {
    method: 'GET',
    query: `workspace=${encodeURIComponent(project)}`,
  })
  assert.equal(corruptRead.status, 400)
  assert.equal(corruptRead.json?.code, 'settings-unreadable')
  assert.ok(!String(corruptRead.json?.error).includes(settingsFile), 'the absolute settings path must not leak')
  assert.ok(traceRecords.some(r => r.name === 'bizsim:cockpit' && r.level === 'warn'))
})

test('/bizsim/final refuses symlink escape and /bizsim/projection refuses run-set-as-workspace and traversal', async () => {
  const { root, runs, runDir } = makeProject()
  const { routes } = makeRouter()

  // Symlink escape on deliverables/FINAL.md
  const outside = path.join(root, 'outside')
  fs.mkdirSync(outside, { recursive: true })
  fs.writeFileSync(path.join(outside, 'FINAL.md'), '# OUTSIDE SECRET\n', 'utf8')
  fs.rmSync(path.join(runDir, 'deliverables'), { recursive: true, force: true })
  fs.symlinkSync(outside, path.join(runDir, 'deliverables'))

  const symFinal = await callRoute(routes, '/bizsim/final', {
    query: `run=${encodeURIComponent(runDir)}`,
  })
  assert.equal(symFinal.status, 400)
  assert.equal(symFinal.json?.code, 'symlink-final')

  // Run set passed as workspace
  const onRunSet = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runs)}`,
  })
  assert.equal(onRunSet.status, 404)
  assert.equal(onRunSet.json?.code, 'run-set-as-workspace')

  // Traversal outside run bundle
  const traversal = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(path.join(runDir, '../../../etc'))}`,
  })
  assert.equal(traversal.status, 404)
  assert.equal(traversal.json?.code, 'not-a-run')
})

test('/bizsim/projection?detail=studio degrades cleanly on corrupt basis/model/DECISION artifacts without throwing 500', async () => {
  const { runDir } = makeProject()
  const { routes } = makeRouter()

  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{bad json', 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '{bad sources', 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), '{"derived":"not-array"}', 'utf8')
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{"call":', 'utf8')

  const studio = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runDir)}&detail=studio`,
  })
  assert.equal(studio.status, 200)
  assert.equal(studio.json?.schema, 'bizsim-studio/1')
  assert.ok(Array.isArray(studio.json?.errors) && studio.json.errors.length >= 2, 'corrupt basis & sources must surface in errors[]')
  assert.deepEqual(studio.json?.model?.derived, [])

  // A prototype-key detail value is just an unknown detail value: coded 400.
  const proto = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runDir)}&detail=__proto__`,
  })
  assert.equal(proto.status, 400)
  assert.equal(proto.json?.code, 'invalid-detail')
})

test('an unbound session reads a 200 empty projection and writes no warn', async () => {
  const { runDir } = makeProject()
  const { routes, traceRecords } = makeRouter()

  // No run bound: the steady state the Cockpit 2s poll hits. Empty, not an error.
  const noQuery = await callRoute(routes, '/bizsim/projection')
  assert.equal(noQuery.status, 200, 'an unbound session must read as empty, not 404')
  assert.equal(noQuery.json?.code, 'no-run')
  assert.equal(noQuery.json?.run, null)
  assert.ok(!('readiness' in (noQuery.json ?? {})), 'the empty read must not carry case fields')

  // The live poll shape: a session the host cannot resolve to a run.
  const unknownSession = await callRoute(routes, '/bizsim/projection', { query: 'session=session-nobody' })
  assert.equal(unknownSession.status, 200)
  assert.equal(unknownSession.json?.code, 'no-run')
  assert.equal(unknownSession.json?.run, null)

  // A steady state is not a failure: the observer must not log a single cockpit row.
  assert.ok(!traceRecords.some(r => r.name === 'bizsim:cockpit'), 'an unbound read must not write cockpit rows')

  // Boundary: a bound run still answers the full projection, fields intact.
  const bound = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runDir)}`,
  })
  assert.equal(bound.status, 200)
  assert.equal(bound.json?.run?.id, 'case-alpha')
  assert.ok(bound.json?.readiness, 'a bound read still carries the full projection')

  // Boundary: a real refusal (the param names something that is not a run) stays 4xx and still logs.
  const notARun = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(tempDir('bsim-not-a-run-'))}`,
  })
  assert.equal(notARun.status, 404)
  assert.equal(notARun.json?.code, 'not-a-run')
  assert.ok(traceRecords.some(r => r.name === 'bizsim:cockpit' && r.level === 'warn' && (r.args[0] as { code?: string } | undefined)?.code === 'not-a-run'))
})

test('/bizsim/session/enter enforces POST, valid JSON, sessionId, and workspace containment', async () => {
  const { project, runDir } = makeProject()
  const other = makeProject()
  const { routes } = makeRouter({
    get: (name: string) => {
      if (name === 'agents') {
        return {
          get: (id: string) => (id === 's-1' ? { session: { header: { id: 's-1', cwd: project } } } : null),
        }
      }
      if (name === 'workingDirectory') {
        return { get: () => project, set: () => {} }
      }
      return undefined
    },
  })

  const wrongMethod = await callRoute(routes, '/bizsim/session/enter', { method: 'GET' })
  assert.equal(wrongMethod.status, 405)

  const badJson = await callRoute(routes, '/bizsim/session/enter', { method: 'POST', body: '{bad' })
  assert.equal(badJson.status, 400)

  const missingSid = await callRoute(routes, '/bizsim/session/enter', { method: 'POST', body: {} })
  assert.equal(missingSid.status, 400)
  assert.match(missingSid.json?.error ?? '', /sessionId/)

  // Cross-workspace run binding MUST be refused (containment invariant).
  const crossWorkspace = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-1', run: other.runDir },
  })
  assert.equal(crossWorkspace.status, 400)
  assert.match(crossWorkspace.json?.error ?? '', /outside/)

  // In-workspace run binding succeeds cleanly.
  const okBind = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-1', run: runDir },
  })
  assert.equal(okBind.status, 200)
})

test('an unauthenticated write route is rejected by the host seam and writes nothing', async () => {
  const { project } = makeProject()
  const bpText = fs.readFileSync(BP, 'utf8')
  // A host whose connection service refuses the caller (401). No cookie is sent.
  const { routes } = makeRouter({ connection: { admit: () => ({ rejection: 401 }) } })

  const created = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: { workspace: project, question: 'Will the renewal plan hold?', slug: 'unauth-slip', bpText },
  })
  assert.equal(created.status, 401, `unauthenticated case creation returned ${created.status}`)
  assert.equal(fs.existsSync(path.join(project, 'runs/case-unauth-slip')), false, 'an unauthenticated request must not create a case')

  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  })
  assert.equal(settings.status, 401, `unauthenticated settings write returned ${settings.status}`)
  assert.equal(fs.existsSync(path.join(project, 'runs/_run-settings.json')), false, 'no settings file may be written')

  let boundBy = null
  const hostCtx: HostCtx = {
    webServer: { register: () => () => {} },
    get: (name: string) => (name === 'workingDirectory'
      ? { set: async (_target: string, run: string) => { boundBy = run; return run } }
      : undefined),
    connection: { admit: () => ({ rejection: 401 }) },
  }
  const hostRoutes = new Map<string, RouteHandler>()
  hostCtx.webServer = {
    register: (def: { path: string; handler: RouteHandler }) => { hostRoutes.set(def.path, def.handler); return () => {} },
  }
  registerCockpitRoutes(hostCtx)
  const entered = await callRoute(hostRoutes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 'session-unauth-0001', workspace: project },
  })
  assert.equal(entered.status, 401, `unauthenticated session enter returned ${entered.status}`)
  assert.equal(boundBy, null, 'an unauthenticated request must not rebind the host session')

  const switched = await callRoute(routes, '/bizsim/workspace/default', {
    method: 'POST',
    body: { workspace: project },
  })
  assert.equal(switched.status, 401, `unauthenticated default-workspace switch returned ${switched.status}`)
})

test('a connection service that cannot answer fails closed for writes', async () => {
  const { project } = makeProject()
  const { routes } = makeRouter({ connection: {} })
  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  })
  assert.equal(settings.status, 401, 'a present service without admit must not serve a write')
  assert.equal(fs.existsSync(path.join(project, 'runs/_run-settings.json')), false)
})

test('a throwing host admission seam fails closed with 503', async () => {
  const { project } = makeProject()
  const { routes } = makeRouter({
    options: { admitConnection: () => { throw new Error('host admission unavailable') } },
  })
  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  })
  assert.equal(settings.status, 503)
  assert.equal(settings.json?.code, 'unauthorized')
  assert.equal(fs.existsSync(path.join(project, 'runs/_run-settings.json')), false)
})

test('a connection service whose admit throws fails closed with 503', async () => {
  const { project } = makeProject()
  const { routes } = makeRouter({
    connection: { admit: () => { throw new Error('connection admission unavailable') } },
  })
  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  })
  assert.equal(settings.status, 503)
  assert.equal(settings.json?.code, 'unauthorized')
  assert.equal(fs.existsSync(path.join(project, 'runs/_run-settings.json')), false)
})

test('an authenticated write route still works through the seam', async () => {
  const { project } = makeProject()
  const { routes } = makeRouter({ connection: { admit: () => ({ peer: {} }) } })
  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  })
  assert.equal(settings.status, 200, settings.raw)
})

test('read routes declare anonymous auth while write routes keep the host-required default', () => {
  const specs = new Map<string, { auth?: unknown }>()
  registerCockpitRoutes({
    webServer: {
      register: (def: { path: string; auth?: unknown }) => {
        specs.set(def.path, { auth: def.auth })
        return () => { specs.delete(def.path) }
      },
    },
  })
  for (const path of ['/bizsim/projection', '/bizsim/final', '/bizsim/cases', '/bizsim/workspace']) {
    assert.equal(specs.get(path)?.auth, 'anonymous', `${path} must stay readable without a caller credential`)
  }
  const settingsAuth = specs.get('/bizsim/run-settings')?.auth
  assert.equal(typeof settingsAuth, 'function', 'run-settings must select auth per method')
  assert.equal((settingsAuth as (req: { method?: string }) => string)({ method: 'GET' }), 'anonymous')
  assert.equal((settingsAuth as (req: { method?: string }) => string)({ method: 'POST' }), 'required')
  for (const path of ['/bizsim/cases/new', '/bizsim/workspace/default', '/bizsim/session/enter', '/bizsim/intake/import']) {
    assert.equal(specs.get(path)?.auth, undefined, `${path} must keep the host-required default`)
  }
})

test('/bizsim/session/enter refuses archived, nested, and cwd-is-run sessions and requires absolute workspace for retire', async () => {
  const { project, runs, runDir } = makeProject()
  const archivedRun = path.join(runs, '.archive/case-archived')
  fs.mkdirSync(path.dirname(archivedRun), { recursive: true })
  initRun({ runDir: archivedRun, bpPath: BP, runType: 'decision_review' })

  const nestedRun = path.join(runs, 'sub/case-nested')
  fs.mkdirSync(path.dirname(nestedRun), { recursive: true })
  initRun({ runDir: nestedRun, bpPath: BP, runType: 'decision_review' })

  // A child run nested under runDir/runs so runInsideWorkspace alone would pass on a legacy cwd-is-run session.
  const legacyChildRun = path.join(runDir, 'runs/case-legacy-child')
  fs.mkdirSync(path.dirname(legacyChildRun), { recursive: true })
  initRun({ runDir: legacyChildRun, bpPath: BP, runType: 'decision_review' })

  const setCalls = []
  const archivedSessions = []
  const { routes } = makeRouter({
    get: (name: string) => {
      if (name === 'agents') {
        return {
          get: (id: string) => {
            if (id === 's-ok') return { session: { header: { id: 's-ok', cwd: project } } }
            if (id === 's-legacy') return { session: { header: { id: 's-legacy', cwd: runDir } } }
            return null
          },
        }
      }
      if (name === 'workingDirectory') {
        return {
          get: () => project,
          set: async (_agent: unknown, target: string) => { setCalls.push(target); return target },
        }
      }
      if (name === 'workspaceRegistry') {
        return {
          list: () => [{ path: project, sessionIds: ['s-viewer'] }],
          archiveSession: async (id: string) => { archivedSessions.push(id) },
        }
      }
      if (name === 'sessionQuery') {
        return {
          observeSession: async () => ({
            header: { cwd: project },
            events: [{ type: 'working-directory/change', data: { cwd: runDir } }],
          }),
        }
      }
      return undefined
    },
  })

  for (const mode of ['bind', 'view']) {
    const resArchived = await callRoute(routes, '/bizsim/session/enter', {
      method: 'POST',
      body: { sessionId: 's-ok', run: archivedRun, mode },
    })
    assert.equal(resArchived.status, 400, `${mode} on .archive/* must be refused: ${resArchived.raw}`)

    const resNested = await callRoute(routes, '/bizsim/session/enter', {
      method: 'POST',
      body: { sessionId: 's-ok', run: nestedRun, mode },
    })
    assert.equal(resNested.status, 400, `${mode} on nested runs/sub/* must be refused: ${resNested.raw}`)
  }

  const resLegacy = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-legacy', run: legacyChildRun, mode: 'bind' },
  })
  assert.equal(resLegacy.status, 400, `cwd-is-run legacy session must be refused: ${resLegacy.raw}`)
  assert.match(resLegacy.json?.error ?? '', /legacy-cwd-is-run/)
  assert.equal(setCalls.length, 0, 'refused binds/views must never call workingDirectory.set')

  const relWorkspace = path.relative(process.cwd(), project) || '.'
  const resRetireRel = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { mode: 'retire', workspace: relWorkspace, candidates: ['s-viewer'] },
  })
  assert.equal(resRetireRel.status, 400, `retire with relative workspace must be refused: ${resRetireRel.raw}`)
  assert.equal(archivedSessions.length, 0, 'refused retire must not archive any session')

  // Boundary: direct child run on a project-scoped session still succeeds.
  const resOk = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-ok', run: runDir, mode: 'bind' },
  })
  assert.equal(resOk.status, 200, resOk.raw)
  assert.equal(setCalls.length, 1)
})

test('POST /bizsim/run-settings refuses symlink, directory, and unreadable _run-settings.json leaving disk unchanged', async () => {
  const { root, project, runs } = makeProject()
  const { routes } = makeRouter()
  const settingsFile = path.join(runs, '_run-settings.json')
  const outsideTarget = path.join(root, 'outside-secret.json')
  fs.writeFileSync(outsideTarget, '{"keep":"me"}\n', 'utf8')

  // 1. Symlink _run-settings.json must fail closed with 500 settings-unreadable.
  fs.symlinkSync(outsideTarget, settingsFile)
  const symPost = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'fast' } },
  })
  assert.equal(symPost.status, 500, `POST over symlink must fail closed with 500: ${symPost.raw}`)
  assert.equal(symPost.json?.code, 'settings-unreadable')
  assert.equal(fs.lstatSync(settingsFile).isSymbolicLink(), true, 'symlink on disk must remain untouched')
  assert.equal(fs.readFileSync(outsideTarget, 'utf8'), '{"keep":"me"}\n')

  // 2. Directory _run-settings.json (non-regular file) must fail closed leaving directory intact.
  fs.rmSync(settingsFile, { force: true })
  fs.mkdirSync(settingsFile)
  const dirPost = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'fast' } },
  })
  assert.equal(dirPost.status, 500, `POST over directory must fail closed with 500: ${dirPost.raw}`)
  assert.equal(dirPost.json?.code, 'settings-unreadable')
  assert.equal(fs.lstatSync(settingsFile).isDirectory(), true, 'directory on disk must remain untouched')

  // 3. Unreadable runs/ parent directory (lstat EACCES) fails closed with 500 settings-unreadable.
  fs.rmSync(settingsFile, { recursive: true, force: true })
  if (typeof process.getuid === 'function' && process.getuid() !== 0) {
    fs.chmodSync(runs, 0o000)
    try {
      const noSearchPost = await callRoute(routes, '/bizsim/run-settings', {
        method: 'POST',
        body: { workspace: project, settings: { pace: 'fast' } },
      })
      assert.equal(noSearchPost.status, 500, `POST into chmod 000 runs/ must fail closed with 500: ${noSearchPost.raw}`)
      assert.equal(noSearchPost.json?.code, 'settings-unreadable')
    } finally {
      fs.chmodSync(runs, 0o700)
    }
  }

  // 4. A corrupt regular JSON file is an unreadable settings value: explicit POST fails closed.
  fs.writeFileSync(settingsFile, '{not-valid-json', 'utf8')
  const repairPost = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'fast' } },
  })
  assert.equal(repairPost.status, 500, `corrupt JSON must fail closed: ${repairPost.raw}`)
  assert.equal(repairPost.json?.code, 'settings-unreadable')
  assert.equal(fs.readFileSync(settingsFile, 'utf8'), '{not-valid-json', 'a refused save must leave disk unchanged')
})

test('/bizsim/projection, /bizsim/final, and GET /bizsim/run-settings return structured JSON errors on ELOOP, ENAMETOOLONG, and EACCES', async () => {
  const { root } = makeProject()
  const { routes } = makeRouter()

  // 1. Symlink cycle (ELOOP / G18)
  const loopA = path.join(root, 'loop-a')
  const loopB = path.join(root, 'loop-b')
  fs.symlinkSync(loopB, loopA)
  fs.symlinkSync(loopA, loopB)

  // 2. Overlong segment (ENAMETOOLONG)
  const tooLong = path.join(root, 'x'.repeat(300))

  // 3. Unreadable parent directory (EACCES) + readable workspace with chmod 000 runs/ (runsIn EACCES)
  const sealed = path.join(root, 'sealed')
  fs.mkdirSync(sealed, { recursive: true })
  const insideSealed = path.join(sealed, 'case-hidden')
  fs.chmodSync(sealed, 0o000)

  const sealedRunsWs = path.join(root, 'sealed-runs-ws')
  const sealedRunsDir = path.join(sealedRunsWs, 'runs')
  fs.mkdirSync(sealedRunsDir, { recursive: true })
  fs.chmodSync(sealedRunsDir, 0o000)

  try {
    for (const [label, target] of [['eloop', loopA], ['enametoolong', tooLong], ['eacces', insideSealed]] as Array<[string, string]>) {
      const proj = await callRoute(routes, '/bizsim/projection', {
        query: `run=${encodeURIComponent(target)}`,
      })
      assert.equal(proj.status, 404, `projection ${label} must answer structured 404, got ${proj.status}: ${proj.raw}`)
      assert.equal(proj.json?.code, 'not-a-run')
      assert.equal(typeof proj.json?.error, 'string')

      const fin = await callRoute(routes, '/bizsim/final', {
        query: `run=${encodeURIComponent(target)}`,
      })
      assert.equal(fin.status, 404, `final ${label} must answer structured 404, got ${fin.status}: ${fin.raw}`)
      assert.equal(fin.json?.code, 'not-a-run')
      assert.equal(typeof fin.json?.error, 'string')

      const settings = await callRoute(routes, '/bizsim/run-settings', {
        method: 'GET',
        query: `workspace=${encodeURIComponent(target)}`,
      })
      assert.equal(settings.status, 400, `run-settings ${label} must answer structured 400, got ${settings.status}: ${settings.raw}`)
      assert.equal(typeof settings.json?.error, 'string')
    }

    // Sibling EACCES path: readable workspace whose runs/ dir is chmod 000 (runsIn).
    const sealedRunsProj = await callRoute(routes, '/bizsim/projection', {
      query: `run=${encodeURIComponent(sealedRunsWs)}`,
    })
    assert.equal(sealedRunsProj.status, 404, `projection on chmod 000 runs/ must answer 404: ${sealedRunsProj.raw}`)
    assert.equal(sealedRunsProj.json?.code, 'not-a-run')
  } finally {
    fs.chmodSync(sealed, 0o700)
    fs.chmodSync(sealedRunsDir, 0o700)
  }
})

test('/bizsim/run-settings and /bizsim/cases/new require absolute workspace and POST /bizsim/run-settings refuses DSH default-workspace', async () => {
  const { root } = makeProject()
  const { routes } = makeRouter()
  const bpText = fs.readFileSync(BP, 'utf8')

  // Relative workspace must be refused by GET/POST run-settings and POST cases/new without touching disk.
  const getRel = await callRoute(routes, '/bizsim/run-settings', {
    method: 'GET',
    query: 'workspace=.',
  })
  assert.equal(getRel.status, 400, `GET run-settings relative workspace must return 400: ${getRel.raw}`)
  assert.match(getRel.json?.error ?? '', /absolute/i)

  const postRel = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: 'relative-nonexistent-ws', settings: { pace: 'fast' } },
  })
  assert.equal(postRel.status, 400, `POST run-settings relative workspace must return 400: ${postRel.raw}`)
  assert.match(postRel.json?.error ?? '', /absolute/i)

  const newRel = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: { workspace: '.', question: 'Will relative workspace fail?', slug: 'rel-check', bpText },
  })
  assert.equal(newRel.status, 400, `POST cases/new relative workspace must return 400: ${newRel.raw}`)
  assert.match(newRel.json?.error ?? '', /absolute/i)

  // DSH generic default-workspace: POST must refuse and leave disk untouched, matching GET's dsh-default-workspace status.
  const dshDefault = path.join(root, 'deepseek-harness/default-workspace')
  fs.mkdirSync(dshDefault, { recursive: true })
  const postDefault = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: dshDefault, settings: { pace: 'fast' } },
  })
  assert.equal(postDefault.status, 400, `POST run-settings on default-workspace must return 400: ${postDefault.raw}`)
  assert.equal(postDefault.json?.code, 'dsh-default-workspace')
  assert.equal(fs.existsSync(path.join(dshDefault, 'runs/_run-settings.json')), false,
    'refused POST on default-workspace must not create runs/_run-settings.json')

  const getDefault = await callRoute(routes, '/bizsim/run-settings', {
    method: 'GET',
    query: `workspace=${encodeURIComponent(dshDefault)}`,
  })
  assert.equal(getDefault.status, 200)
  assert.equal(getDefault.json?.code, 'dsh-default-workspace')
})

test('/bizsim/* read routes accept unregistered local run bundles under localhost single-user model and reject non-bundle or relative paths', async () => {
  const { root, runDir } = makeProject()
  const { routes } = makeRouter()

  // 1. Unregistered local run bundle outside any DSH workspace registry is readable read-only.
  const outsideRuns = path.join(root, 'other-home-ws', 'runs', 'case-standalone')
  initRun({ runDir: outsideRuns, bpPath: BP, runType: 'quick_review' })
  fs.mkdirSync(path.join(outsideRuns, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(outsideRuns, 'deliverables/FINAL.md'), '# Standalone Final\n', 'utf8')

  const proj = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(outsideRuns)}`,
  })
  assert.equal(proj.status, 200, `unregistered local run bundle must be readable: ${proj.raw}`)
  assert.equal(proj.json?.run?.id, 'case-standalone')

  const fin = await callRoute(routes, '/bizsim/final', {
    query: `run=${encodeURIComponent(outsideRuns)}`,
  })
  assert.equal(fin.status, 200)
  assert.match(fin.raw, /# Standalone Final/)

  // 2. Relative paths and plain directories missing RUN_RECORD.md or state.json are refused (404 not-a-run).
  const relativeProj = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent('relative/case-dir')}`,
  })
  assert.equal(relativeProj.status, 404)
  assert.equal(relativeProj.json?.code, 'not-a-run')

  const incomplete = path.join(root, 'not-a-bundle')
  fs.mkdirSync(incomplete, { recursive: true })
  fs.writeFileSync(path.join(incomplete, 'state.json'), JSON.stringify({ run_id: 'fake' }), 'utf8')
  const missingRecordProj = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(incomplete)}`,
  })
  assert.equal(missingRecordProj.status, 404)
  assert.equal(missingRecordProj.json?.code, 'not-a-run')

  const missingRecordFinal = await callRoute(routes, '/bizsim/final', {
    query: `run=${encodeURIComponent(incomplete)}`,
  })
  assert.equal(missingRecordFinal.status, 404)
  assert.equal(missingRecordFinal.json?.code, 'not-a-run')

  // 3. Control: original project bundle still reads 200.
  const okProj = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runDir)}`,
  })
  assert.equal(okProj.status, 200)
})

// BUG-452 + BUG-475 regression
test('/bizsim/projection and /bizsim/final refuse symlinked run and symlinked runs directories', async () => {
  const { root, project } = makeProject()
  const { routes } = makeRouter()
  const outsideCase = path.join(root, 'outside-store', 'runs', 'case-secret')
  initRun({ runDir: outsideCase, bpPath: BP, runType: 'quick_review' })
  fs.mkdirSync(path.join(outsideCase, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(outsideCase, 'deliverables/FINAL.md'), '# OUTSIDE SECRET\n', 'utf8')

  const symCase = path.join(root, 'symlink-to-case')
  fs.symlinkSync(outsideCase, symCase)
  const symRuns = path.join(project, 'symlink-runs')
  fs.symlinkSync(path.dirname(outsideCase), symRuns)
  const throughSymRuns = path.join(symRuns, 'case-secret')

  for (const badTarget of [symCase, throughSymRuns]) {
    const pRes = await callRoute(routes, '/bizsim/projection', { query: `run=${encodeURIComponent(badTarget)}` })
    assert.equal(pRes.status, 400, `expected 400 for projection symlink ${badTarget}, got ${pRes.status}`)
    assert.match(pRes.json?.code ?? '', /^symlink-runs?$/)

    const fRes = await callRoute(routes, '/bizsim/final', { query: `run=${encodeURIComponent(badTarget)}` })
    assert.equal(fRes.status, 400, `expected 400 for final symlink ${badTarget}, got ${fRes.status}`)
    assert.match(fRes.json?.code ?? '', /^symlink-runs?$/)
  }
})

// BUG-453 regression
test('POST /bizsim/cases/new refuses DSH default-workspace without creating case directories', async () => {
  const { root } = makeProject()
  const { routes } = makeRouter()
  const dshDefault = path.join(root, 'deepseek-harness', 'default-workspace')
  fs.mkdirSync(dshDefault, { recursive: true })

  const res = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: {
      workspace: dshDefault,
      bpText: '# BP\nTest plan.\n',
      runType: 'quick_review',
      question: 'Should we expand?',
    },
  })
  assert.equal(res.status, 400, `expected 400 for DSH default-workspace, got ${res.status}`)
  assert.equal(res.json?.code, 'dsh-default-workspace')
  assert.equal(fs.existsSync(path.join(dshDefault, 'runs')), false)
})

// BUG-454 regression
test('POST /bizsim/run-settings rejects invalid locale with 400 while allowing omitted, null, empty, zh, and en', async () => {
  const { project, runs } = makeProject()
  const { routes } = makeRouter()
  const settingsFile = path.join(runs, '_run-settings.json')

  const okEn = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'en' } },
  })
  assert.equal(okEn.status, 200)
  assert.equal(okEn.json?.settings?.locale, 'en')

  const badFr = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'fr' } },
  })
  assert.equal(badFr.status, 400, `expected 400 for locale=fr, got ${badFr.status}: ${badFr.raw}`)
  assert.equal(badFr.json?.code, 'invalid-settings-value')
  assert.equal(badFr.json?.field, 'locale')
  assert.equal((JSON.parse(fs.readFileSync(settingsFile, 'utf8')) as { locale?: string }).locale, 'en')

  for (const okLocale of [null, '', 'zh']) {
    const res = await callRoute(routes, '/bizsim/run-settings', {
      method: 'POST',
      body: { workspace: project, settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: okLocale } },
    })
    assert.equal(res.status, 200)
  }
})

test('POST /bizsim/cases/new rejects non-POST methods, corrupt JSON, and non-object JSON bodies', async () => {
  const { routes } = makeRouter()
  const wrongMethod = await callRoute(routes, '/bizsim/cases/new', { method: 'GET' })
  assert.equal(wrongMethod.status, 405)
  const badJson = await callRoute(routes, '/bizsim/cases/new', { method: 'POST', body: '{bad' })
  assert.equal(badJson.status, 400)
  const nonObj = await callRoute(routes, '/bizsim/cases/new', { method: 'POST', body: 'null' })
  assert.equal(nonObj.status, 400)
})

test('HTTP routes enforce HTTP methods, handle malformed payloads, and degrade cleanly on host service throws', async () => {
  const { project, runDir } = makeProject()
  const throwingCtx = {
    get: (name: string) => {
      if (name === 'workingDirectory') throw new Error('workingDirectory offline')
      if (name === 'agents') throw new Error('agents offline')
      return undefined
    },
  }
  const { routes } = makeRouter({ ...throwingCtx })

  // 1. /bizsim/final when deliverables/FINAL.md is a directory -> 400 symlink-final; unreadable 0000 file -> 400 unreadable-final
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.mkdirSync(finalPath, { recursive: true })
  const dirFinal = await callRoute(routes, '/bizsim/final', {
    query: `run=${encodeURIComponent(runDir)}`,
  })
  assert.equal(dirFinal.status, 400)
  assert.equal(dirFinal.json?.code, 'symlink-final')
  fs.rmSync(finalPath, { recursive: true, force: true })
  if (process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() !== 0) {
    fs.writeFileSync(finalPath, '# locked\n', 'utf8')
    fs.chmodSync(finalPath, 0o000)
    try {
      const lockedFinal = await callRoute(routes, '/bizsim/final', {
        query: `run=${encodeURIComponent(runDir)}`,
      })
      assert.equal(lockedFinal.status, 400)
      assert.equal(lockedFinal.json?.code, 'unreadable-final')
    } finally {
      fs.chmodSync(finalPath, 0o600)
    }
  }

  // 2. /bizsim/workspace rejects non-GET with 405
  const wsPost = await callRoute(routes, '/bizsim/workspace', { method: 'POST' })
  assert.equal(wsPost.status, 405)

  // 3. /bizsim/run-settings rejects PUT with 405 and corrupt JSON body with 400
  const settingsPut = await callRoute(routes, '/bizsim/run-settings', { method: 'PUT' })
  assert.equal(settingsPut.status, 405)
  const settingsBadJson = await callRoute(routes, '/bizsim/run-settings', { method: 'POST', body: '{bad' })
  assert.equal(settingsBadJson.status, 400)

  // 4. /bizsim/intake/import rejects invalid/missing workspace with 400 invalid-workspace
  const badIntake = await callRoute(routes, '/bizsim/intake/import', {
    method: 'POST',
    body: { workspace: 'relative/path', sourcePath: path.join(project, 'bp.md') },
  })
  assert.equal(badIntake.status, 400)
  assert.equal(badIntake.json?.code, 'invalid-workspace')

  // 5. /bizsim/session/enter rejects non-object JSON payload with 400
  const nullEnter = await callRoute(routes, '/bizsim/session/enter', { method: 'POST', body: 'null' })
  assert.equal(nullEnter.status, 400)

  // 6. bindRoute tolerates throwing ctx.get('workingDirectory') / ctx.get('agents')
  const boundThrow = await callRoute(routes, '/bizsim/projection', { query: 'session=session-throw-test' })
  assert.equal(boundThrow.status, 200)
  assert.equal(boundThrow.json?.code, 'no-run')

  // 7. POST /bizsim/cases with throwing resolveSessionRun degrades currentRun to null
  const casesRes = await callRoute(routes, '/bizsim/cases', {
    method: 'POST',
    body: { paths: [project], session: 'session-throw-test' },
  })
  assert.equal(casesRes.status, 200)
  assert.equal(casesRes.json?.currentRun, null)
})

test('/bizsim/session/enter handles mode=retire/reset validation, ENOENT canonical path, and workingDirectory.set errors', async () => {
  const { project } = makeProject()
  const { routes } = makeRouter({
    get: (name: string) => {
      if (name === 'agents') {
        return {
          get: (id: string) => (id === 's-err' ? { session: { header: { id: 's-err', cwd: project } } } : null),
        }
      }
      if (name === 'workingDirectory') {
        return {
          get: () => project,
          set: async () => { throw new Error('set locked') },
        }
      }
      return undefined
    },
  })

  const missingWs = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { mode: 'retire', workspace: '   ' },
  })
  assert.equal(missingWs.status, 400)
  assert.match(missingWs.json?.error ?? '', /workspace is required/)

  const relWs = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { mode: 'retire', workspace: 'relative/workspace' },
  })
  assert.equal(relWs.status, 400)
  assert.match(relWs.json?.error ?? '', /absolute path/)

  const loopLink = path.join(project, 'loop-ws')
  fs.symlinkSync(loopLink, loopLink)
  const loopReset = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { mode: 'reset', sessionId: 's-missing', workspace: loopLink },
  })
  assert.equal(loopReset.status, 400)
  assert.match(loopReset.json?.error ?? '', /workspace is required for mode=reset/)

  const setFail = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { mode: 'reset', sessionId: 's-err', workspace: project },
  })
  assert.equal(setFail.status, 400)
  assert.match(setFail.json?.error ?? '', /could not reset workingDirectory/)

  assert.throws(() => registerCockpitRoutes({}), /webServer service is unavailable/)
  const { routes: agentsThrowRoutes } = makeRouter({
    get: (name: string) => (name === 'agents' ? { get: () => { throw new Error('agents unavailable') } } : undefined),
  })
  const throwingCases = await callRoute(agentsThrowRoutes, '/bizsim/cases', {
    method: 'POST',
    body: { paths: [project], session: 's-boom' },
  })
  assert.equal(throwingCases.status, 200)
  assert.equal(throwingCases.json?.currentRun, null)
})

test('GET /bizsim/run-settings refuses a missing workspace portably', async () => {
  const { root } = makeProject()
  const { routes } = makeRouter()
  const missing = path.join(root, 'missing-workspace')
  const result = await callRoute(routes, '/bizsim/run-settings', { query: `workspace=${encodeURIComponent(missing)}` })
  assert.equal(result.status, 400)
  assert.equal(result.json?.code, 'invalid-workspace')
  assert.doesNotMatch(result.json?.error ?? '', new RegExp(missing.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
})

// BUG-1034 regression
test('POST /bizsim/case/accept-pack refuses runs inside DSH_HOME and omits host paths', async () => {
  const { root } = makeProject()
  const home = path.join(root, 'dsh-home')
  const inHomeRun = path.join(home, 'runs', 'case-in-home')
  initRun({ runDir: inHomeRun, bpPath: BP, runType: 'quick_review', question: 'q' })
  const statePath = path.join(inHomeRun, 'state.json')
  const st = JSON.parse(fs.readFileSync(statePath, 'utf8')) as { agent_pack?: Record<string, unknown> }
  st.agent_pack = { name: 'dsh-bizsim-pack', version: '0.0.1', digest: '0'.repeat(64), behaviorDigest: '0'.repeat(64), assetsDigest: '0'.repeat(64) }
  fs.writeFileSync(statePath, `${JSON.stringify(st, null, 2)}\n`)
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const { routes } = makeRouter()
    const refused = await callRoute(routes, '/bizsim/case/accept-pack', {
      method: 'POST',
      body: { run: inHomeRun },
    })
    assert.equal(refused.status, 400)
    assert.equal(refused.json?.code, 'protected-root')
    assert.ok(!(refused.json?.error ?? '').includes(home), 'must not leak DSH_HOME path')

    const plainDir = path.join(root, 'plain-dir-secret')
    fs.mkdirSync(plainDir, { recursive: true })
    const nonRun = await callRoute(routes, '/bizsim/case/accept-pack', {
      method: 'POST',
      body: { run: plainDir },
    })
    assert.equal(nonRun.status, 400)
    assert.equal(nonRun.json?.code, 'not-a-run')
    assert.ok(!(nonRun.json?.error ?? '').includes(plainDir), 'must not leak non-run host path')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})

// BUG-1035 regression
test('POST /bizsim/cases refuses symlinked runs without leaking host or target paths', async () => {
  const { root, runs } = makeProject()
  const symWs = path.join(root, 'ws-sym-runs')
  fs.mkdirSync(symWs, { recursive: true })
  fs.symlinkSync(runs, path.join(symWs, 'runs'), 'dir')
  const { routes } = makeRouter()
  const res = await callRoute(routes, '/bizsim/cases', {
    method: 'POST',
    body: { paths: [symWs] },
  })
  assert.equal(res.status, 400)
  assert.equal(res.json?.code, 'symlink-runs')
  const body = JSON.stringify(res.json ?? {})
  assert.ok(!body.includes(symWs), 'must not leak workspace path')
  assert.ok(!body.includes(runs), 'must not leak symlink target path')
})

// BUG-1036 regression (HTTP 500 on symlinked settings preserved per pinned test at line 513; host paths redacted)
test('POST /bizsim/run-settings returns portable 400 on symlinked settings and missing workspace', async () => {
  const { root, project, runs } = makeProject()
  const { routes } = makeRouter()
  const ext = path.join(root, 'ext-settings.json')
  fs.writeFileSync(ext, '{}')
  const settingsFile = path.join(runs, '_run-settings.json')
  fs.symlinkSync(ext, settingsFile)
  const symRes = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'fast' } },
  })
  assert.equal(symRes.json?.code, 'settings-unreadable')
  assert.ok(!(symRes.json?.error ?? '').includes(project), 'must not leak project path')
  assert.ok(!(symRes.json?.error ?? '').includes(ext), 'must not leak target path')

  const missing = path.join(root, 'does-not-exist-ws')
  const missRes = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: missing, settings: { pace: 'fast' } },
  })
  assert.equal(missRes.status, 400)
  assert.equal(missRes.json?.code, 'invalid-workspace')
  assert.ok(!(missRes.json?.error ?? '').includes(missing), 'must not leak missing workspace path')

  const intakeRes = await callRoute(routes, '/bizsim/intake/import', {
    method: 'POST',
    body: { workspace: missing, sourcePath: path.join(root, 'bp.md') },
  })
  assert.equal(intakeRes.status, 400)
  assert.equal(intakeRes.json?.code, 'invalid-workspace')
  assert.ok(!(intakeRes.json?.error ?? '').includes(missing), 'intake/import must not leak workspace path')

  const symWs = path.join(root, 'ws-sym-post-settings')
  fs.mkdirSync(symWs, { recursive: true })
  fs.symlinkSync(runs, path.join(symWs, 'runs'), 'dir')
  const symSettingsRes = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: symWs, settings: { pace: 'fast' } },
  })
  assert.equal(symSettingsRes.status, 400)
  assert.equal(symSettingsRes.json?.code, 'symlink-runs')
  assert.ok(!(symSettingsRes.json?.error ?? '').includes(symWs), 'run-settings symlink-runs must not leak ws path')
  assert.ok(!(symSettingsRes.json?.error ?? '').includes(runs), 'run-settings symlink-runs must not leak target path')

  const symNewRes = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: { question: 'q', bpText: '# BP\n', workspace: symWs },
  })
  assert.equal(symNewRes.status, 400)
  assert.equal(symNewRes.json?.code, 'symlink-runs')
  assert.ok(!(symNewRes.json?.error ?? '').includes(symWs), 'cases/new symlink-runs must not leak ws path')
  assert.ok(!(symNewRes.json?.error ?? '').includes(runs), 'cases/new symlink-runs must not leak target path')
})

// BUG-1046 regression
test('bindRoute resolves session when run query param is empty', async () => {
  const { project, runs } = makeProject()
  const runDir = path.join(runs, 'case-empty-run')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  const sid = 'session-empty-run-1'
  const stPath = path.join(runDir, 'state.json')
  const st = JSON.parse(fs.readFileSync(stPath, 'utf8')) as { session_id?: string }
  st.session_id = sid
  fs.writeFileSync(stPath, `${JSON.stringify(st, null, 2)}\n`)
  const agent = { session: { id: sid, header: { id: sid, cwd: project } } }
  const { routes } = makeRouter({
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === sid ? agent : null) }
      if (name === 'workingDirectory') return { get: () => runDir }
      return undefined
    },
  })
  const projRes = await callRoute(routes, '/bizsim/projection', { query: `run=&session=${encodeURIComponent(sid)}` })
  assert.equal(projRes.status, 200, JSON.stringify(projRes.json))
  assert.equal((projRes.json?.run as { id?: string } | undefined)?.id, path.basename(runDir))
})

// BUG-1047 regression
test('read routes reject symlink runs before isRunDir and session enter rejects same-workspace symlink runs', async () => {
  const { root, project, runs, runDir } = makeProject()
  const plainDir = path.join(root, 'plain-dir')
  fs.mkdirSync(plainDir, { recursive: true })
  const symToRun = path.join(runs, 'case-sym-run')
  const symToNonRun = path.join(runs, 'case-sym-plain')
  fs.symlinkSync(runDir, symToRun, 'dir')
  fs.symlinkSync(plainDir, symToNonRun, 'dir')
  const { routes } = makeRouter({
    get: (name: string) => {
      if (name === 'agents') return { get: () => ({ session: { id: 's-sym', header: { id: 's-sym', cwd: project } } }) }
      if (name === 'workingDirectory') return { get: () => project, set: async () => symToRun }
      return undefined
    },
  })
  for (const endpoint of ['/bizsim/projection', '/bizsim/final']) {
    for (const sym of [symToRun, symToNonRun]) {
      const res = await callRoute(routes, endpoint, { query: `run=${encodeURIComponent(sym)}` })
      assert.equal(res.status, 400, `${endpoint} ${path.basename(sym)} must return 400`)
      assert.equal(res.json?.code, 'symlink-run')
    }
  }
  const enterRes = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-sym', run: symToRun, mode: 'bind' },
  })
  assert.equal(enterRes.status, 400)
  assert.match(enterRes.json?.error ?? '', /symlink/i)

  const enterSlashRes = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-sym', run: `${symToRun}/`, mode: 'bind' },
  })
  assert.equal(enterSlashRes.status, 400)
  assert.match(enterSlashRes.json?.error ?? '', /symlink/i)

  const enterNonRunSym = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-sym', run: symToNonRun, mode: 'bind' },
  })
  assert.equal(enterNonRunSym.status, 400)
  assert.match(enterNonRunSym.json?.error ?? '', /symlink/i)
})

test('POST JSON routes reject arrays, primitives, and null with 400 expected a JSON object', async () => {
  const { routes } = makeRouter({ connection: { admit: () => ({ peer: {} }) } })
  const targets = ['/bizsim/cases/new', '/bizsim/session/enter', '/bizsim/case/accept-pack'] as const
  const nonObjects = ['[]', '[1, 2]', 'null', '"str"', '42', 'true'] as const

  for (const endpoint of targets) {
    for (const rawBody of nonObjects) {
      const res = await callRoute(routes, endpoint, { method: 'POST', body: rawBody })
      assert.equal(res.status, 400, `${endpoint} body=${rawBody} must return 400`)
      assert.equal(res.json?.error, 'expected a JSON object', `${endpoint} body=${rawBody} must report expected a JSON object`)
    }
    // Control: `{}` passes JSON-object validation and hits route-specific validation instead.
    const emptyObj = await callRoute(routes, endpoint, { method: 'POST', body: '{}' })
    assert.notEqual(emptyObj.json?.error, 'expected a JSON object', `${endpoint} body={} must pass JSON-object validation`)
  }
})

test('domain refusals carry stable .code values and routes map them without regex message coupling', async () => {
  const { root, project, runs, runDir } = makeProject()
  const home = path.join(root, 'dsh-home')
  fs.mkdirSync(home, { recursive: true })
  const missingDir = path.join(root, 'does-not-exist')
  const regularFile = path.join(root, 'plain.txt')
  fs.writeFileSync(regularFile, 'hi\n', 'utf8')
  const insideHome = path.join(home, 'nested')
  fs.mkdirSync(insideHome, { recursive: true })

  // Direct domain .code contract checks (messages preserved verbatim).
  const checkCode = (fn: () => unknown, expectedCode: string, expectedMessage: RegExp) => {
    let caught: unknown
    try { fn() } catch (error) { caught = error }
    assert.ok(caught instanceof Error, `expected Error with code ${expectedCode}`)
    assert.equal(errorCodeOf(caught), expectedCode)
    assert.match(caught.message, expectedMessage)
  }

  checkCode(() => createCase({ question: 'q', bpText: 'bp', slug: 'alpha', workspace: '' }), 'workspace-required', /workspace is required/)
  checkCode(() => createCase({ question: 'q', bpText: 'bp', slug: 'alpha', workspace: 'relative/path' }), 'workspace-not-absolute', /absolute path/)
  checkCode(() => createCase({ question: 'q', bpText: 'bp', slug: 'alpha', workspace: project, home }), 'case-exists', /already exists/)
  checkCode(() => assertWorkspace(runDir, { home }), 'run-bundle-as-workspace', /run bundle, not a project directory/)
  checkCode(() => assertWorkspace(runs, { home }), 'run-set-as-workspace', /run set, not a project directory/)
  checkCode(() => assertWorkspace(missingDir, { home }), 'workspace-missing', /does not exist/)
  checkCode(() => assertWorkspace(regularFile, { home }), 'workspace-not-directory', /not a directory/)
  checkCode(() => assertWorkspace(insideHome, { home }), 'workspace-in-home', /inside the DSH home/)
  checkCode(() => assertWorkspace(path.parse(root).root, { home }), 'workspace-root', /filesystem root/)
  checkCode(() => acceptPackForRun(runDir), 'pack-already-matched', /already matches/)

  const oldSchemaRun = path.join(runs, 'case-old-schema')
  initRun({ runDir: oldSchemaRun, bpPath: BP, runType: 'decision_review' })
  mutateState(oldSchemaRun, (draft) => { draft.run_schema_version = 1 })
  checkCode(() => acceptPackForRun(oldSchemaRun), 'unsupported-schema', /supported range/)

  const { routes } = makeRouter({ connection: { admit: () => ({ peer: {} }) } })

  // /bizsim/cases/new maps case-exists, run-bundle-as-workspace, run-set-as-workspace, workspace-in-home.
  const dupCase = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: { question: 'q', slug: 'alpha', bpText: 'bp', workspace: project },
  })
  assert.equal(dupCase.status, 400)
  assert.equal(dupCase.json?.code, 'case-exists')
  assert.equal(dupCase.json?.error, 'case already exists for that slug')

  const bundleCase = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: { question: 'q', slug: 'beta', bpText: 'bp', workspace: runDir },
  })
  assert.equal(bundleCase.status, 400)
  assert.equal(bundleCase.json?.code, 'run-bundle-as-workspace')
  assert.equal(bundleCase.json?.error, 'workspace is a run bundle, not a project directory')

  const setCase = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: { question: 'q', slug: 'gamma', bpText: 'bp', workspace: runs },
  })
  assert.equal(setCase.status, 400)
  assert.equal(setCase.json?.code, 'run-set-as-workspace')
  assert.equal(setCase.json?.error, 'workspace is a run set, not a project directory')

  // /bizsim/run-settings preserves public code invalid-workspace while mapping workspace-not-absolute & run-bundle.
  const relSettings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'GET',
    query: 'workspace=relative/dir',
  })
  assert.equal(relSettings.status, 400)
  assert.equal(relSettings.json?.code, 'invalid-workspace')
  assert.equal(relSettings.json?.error, 'workspace must be an absolute path')

  const bundleSettings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: runDir, settings: { locale: 'en' } },
  })
  assert.equal(bundleSettings.status, 400)
  assert.equal(bundleSettings.json?.code, 'invalid-workspace')
  assert.equal(bundleSettings.json?.error, 'workspace is a run bundle, not a project directory')

  // /bizsim/intake/import maps workspace-not-absolute cleanly.
  const relIntake = await callRoute(routes, '/bizsim/intake/import', {
    method: 'POST',
    body: { workspace: 'relative/dir', sourcePath: regularFile },
  })
  assert.equal(relIntake.status, 400)
  assert.equal(relIntake.json?.code, 'invalid-workspace')
  assert.equal(relIntake.json?.error, 'workspace must be an absolute path')

  // /bizsim/case/accept-pack preserves public code accept-pack-refused while mapping internal codes.
  const matched = await callRoute(routes, '/bizsim/case/accept-pack', {
    method: 'POST',
    body: { run: runDir },
  })
  assert.equal(matched.status, 400)
  assert.equal(matched.json?.code, 'accept-pack-refused')
  assert.equal(matched.json?.error, 'case already matches the running pack')

  const badSchema = await callRoute(routes, '/bizsim/case/accept-pack', {
    method: 'POST',
    body: { run: oldSchemaRun },
  })
  assert.equal(badSchema.status, 400)
  assert.equal(badSchema.json?.code, 'accept-pack-refused')
  assert.equal(badSchema.json?.error, 'case schema version is outside this pack\'s supported range')

  const closedRun = path.join(runs, 'case-closed-term')
  initRun({ runDir: closedRun, bpPath: BP, runType: 'decision_review' })
  mutateState(closedRun, (draft) => {
    draft.phase = 'closed'
    draft.status = 'closed_unpublished'
    if (draft.agent_pack) (draft.agent_pack as { behaviorDigest: string | null }).behaviorDigest = 'e'.repeat(64)
  })
  checkCode(() => acceptPackForRun(closedRun), 'terminal-case', /terminal/)
  const closedResp = await callRoute(routes, '/bizsim/case/accept-pack', {
    method: 'POST',
    body: { run: closedRun },
  })
  assert.equal(closedResp.status, 400)
  assert.equal(closedResp.json?.code, 'accept-pack-refused')
  assert.equal(closedResp.json?.error, 'terminal case cannot accept a pack update')
})

type R1HandlerResponse = {
  writeHead: (status: number, headers?: Record<string, string>) => unknown
  end: (body?: string) => unknown
}
type R1Handler = (req: Record<string, unknown>, res: R1HandlerResponse) => unknown

function makeR1ServerHarness(options: { readonly home?: string; readonly retryBreaker?: unknown } = {}) {
  const routesMap = new Map<string, R1Handler>()
  const webServer = {
    register: (spec: { path: string; handler: R1Handler }) => {
      routesMap.set(spec.path, spec.handler)
      return () => routesMap.delete(spec.path)
    },
  }
  const connection = { admit: () => ({ peer: { id: 'local' } }) }
  const agents = new Map<string, unknown>()
  const wdMap = new Map<string, string>()
  const workingDirectory = {
    get: (session: { id?: string; header?: { id?: string } } | null | undefined) => wdMap.get(session?.header?.id ?? session?.id ?? ''),
    set: async (agent: { session?: { id?: string; header?: { id?: string } } } | null | undefined, dir: string) => {
      const id = agent?.session?.header?.id ?? agent?.session?.id ?? ''
      wdMap.set(id, dir)
    },
  }
  const ctx = {
    webServer,
    connection,
    get: (name: string) => {
      if (name === 'connection') return connection
      if (name === 'agents') return { get: (id: string) => agents.get(id) ?? null }
      if (name === 'workingDirectory') return workingDirectory
      if (name === 'profileContext' && options.home) return { home: options.home }
      return null
    },
    logger: () => ({ warn: () => {}, info: () => {}, error: () => {}, debug: () => {} }),
  }
  registerCockpitRoutes(ctx, {
    defaultWorkspace: options.home ? { home: options.home } : undefined,
    retryBreaker: options.retryBreaker as never,
    admitConnection: () => ({ peer: { id: 'local' } }),
  })
  async function invoke(routePath: string, req: { method?: string; url: string; body?: unknown }) {
    const handler = routesMap.get(routePath)
    if (!handler) throw new Error(`missing route ${routePath}`)
    let status = 200
    let text = ''
    const res = {
      writeHead: (value: number) => { status = value },
      end: (value = '') => { text = value },
    }
    const rawReq: Record<string | symbol, unknown> = { method: req.method ?? 'GET', url: req.url }
    if (req.body !== undefined) {
      const chunk = Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body))
      rawReq[Symbol.asyncIterator] = async function* () { yield chunk }
    }
    await handler(rawReq, res)
    let json: unknown = null
    try { json = JSON.parse(text) } catch {}
    return { status, text, json }
  }
  return { agents, wdMap, invoke }
}

function makeR1Run(root: string, label: string, type = 'quick_review'): string {
  const runDir = path.join(root, 'runs', `case-${label}`)
  initRun({ runDir, bpPath: BP, runType: type, question: 'q' })
  return runDir
}

test('cockpit read routes refuse NUL path inputs with coded responses', async () => {
  const root = tempDir('bsim-r1c-830-')
  const ws = path.join(root, 'ws')
  makeR1Run(root, 'a')
  const h = makeR1ServerHarness({ home: path.join(root, 'home') })
  const projection = await h.invoke('/bizsim/projection', { url: '/bizsim/projection?run=/tmp/foo%00bar' })
  const final = await h.invoke('/bizsim/final', { url: '/bizsim/final?run=a%00b' })
  const accept = await h.invoke('/bizsim/case/accept-pack', { method: 'POST', url: '/bizsim/case/accept-pack', body: { run: '/tmp/foo\u0000bar' } })
  const batch = await h.invoke('/bizsim/cases', { method: 'POST', url: '/bizsim/cases', body: { paths: [ws, '/tmp/foo\u0000bar'] } })
  for (const result of [projection, final, accept, batch]) {
    assert.equal(result.status, 400)
    assert.ok(result.json && typeof result.json === 'object' && 'code' in result.json)
    assert.equal(result.text.includes('Received '), false)
    assert.equal(result.text.includes('null bytes'), false)
  }
})

test('a failed takeover leaves the original state owner and revision unchanged', async () => {
  const root = tempDir('bsim-r1c-831-')
  const ws = path.join(root, 'ws')
  const runDir = makeR1Run(ws, 'takeover')
  const state = readState(runDir)
  state.session_id = 'session-old'
  writeStateAtomic(runDir, state)
  const stateFile = path.join(runDir, 'state.json')
  const before = fs.readFileSync(stateFile, 'utf8')
  const failWdCtx = {
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === 'session-new' ? { session: { id: 'session-new', header: { id: 'session-new', cwd: ws, agentPreset: 'lead' } } } : null) }
      if (name === 'workingDirectory') return { get: () => ws, set: async () => { throw new Error('boom') } }
      return null
    },
    logger: () => ({ warn: () => {}, info: () => {}, error: () => {}, debug: () => {} }),
  }
  const result = await enterSession(failWdCtx, { sessionId: 'session-new', run: runDir, mode: 'bind', takeover: true })
  assert.ok(result.error)
  assert.equal(fs.readFileSync(stateFile, 'utf8'), before)
  assert.equal(readState(runDir).revision, state.revision)
  assert.equal(readState(runDir).session_id, 'session-old')
})

test('projection separates gate errors from read errors and counts real rerun history', () => {
  const root = tempDir('bsim-r1c-833-')
  const g12Run = makeR1Run(root, 'g12')
  writeFrame(g12Run)
  fs.writeFileSync(path.join(g12Run, 'human/FEEDBACK.md'), '# Feedback\n\n| a | b |\n| x | y |\n')
  const g12 = buildProjection(g12Run)
  assert.ok(g12.errors.some(line => line.includes('G12')))
  assert.equal(g12.readErrors.length, 0)
  assert.equal(g12.blockers.some(blocker => blocker.kind === 'unreadable'), false)
  const g12Situation = deriveCaseSituation({ projection: g12 })
  assert.notEqual(g12Situation.fault, 'corrupt')
  assert.equal(g12Situation.canAct, true)

  const dirRun = makeR1Run(root, 'feedbackdir')
  fs.rmSync(path.join(dirRun, 'human/FEEDBACK.md'), { force: true })
  fs.mkdirSync(path.join(dirRun, 'human/FEEDBACK.md'), { recursive: true })
  const dirProjection = buildProjection(dirRun)
  assert.equal(dirProjection.errors.length, 1)
  assert.equal(dirProjection.readErrors.length, 1)
  assert.ok(dirProjection.readErrors[0]?.includes('human/FEEDBACK.md'))

  const historyRun = makeR1Run(root, 'history')
  fs.mkdirSync(path.join(historyRun, 'history/iter-0'), { recursive: true })
  assert.equal(buildProjection(historyRun).lineage.rerunCount, 1)
})

test('projection reports legacy readiness, invalid FINAL, and superseded publish truthfully', () => {
  const root = tempDir('bsim-r1c-834-')
  const legacy = makeR1Run(root, 'legacy')
  const legacyFile = path.join(legacy, 'state.json')
  const legacyState = JSON.parse(fs.readFileSync(legacyFile, 'utf8')) as Record<string, unknown>
  delete legacyState.run_schema_version
  fs.writeFileSync(legacyFile, JSON.stringify(legacyState, null, 2))
  const recordFile = path.join(legacy, 'RUN_RECORD.md')
  fs.writeFileSync(recordFile, fs.readFileSync(recordFile, 'utf8').replace(/^\| run_schema_version \|.*\|\n/m, ''), 'utf8')
  assert.equal(checkBrief(legacy).legacy, true)
  assert.equal(readiness(legacy).state, 'legacy')
  assert.equal(buildProjection(legacy).legacy, true)

  const finalRun = makeR1Run(root, 'finaldir')
  const finalState = readState(finalRun)
  finalState.phase = 'closed'
  finalState.status = 'accepted_working_view'
  writeStateAtomic(finalRun, finalState)
  fs.rmSync(path.join(finalRun, 'deliverables/FINAL.md'), { force: true })
  fs.mkdirSync(path.join(finalRun, 'deliverables/FINAL.md'), { recursive: true })
  fs.mkdirSync(path.join(finalRun, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(finalRun, 'logs/present.jsonl'), `${JSON.stringify({ schema: 1, session_id: 'session-1', path: 'deliverables/FINAL.md', seq: 1 })}\n`)
  const finalProjection = buildProjection(finalRun)
  assert.equal(finalProjection.final.exists, true)
  assert.equal(finalProjection.publish.verified, false)

  const superseded = makeR1Run(root, 'superseded')
  const supState = readState(superseded)
  supState.phase = 'closed'
  supState.status = 'superseded'
  writeStateAtomic(superseded, supState)
  const supProjection = buildProjection(superseded)
  assert.equal(supProjection.publish.published, false)
  assert.notEqual(deriveCaseSituation({ projection: supProjection }).stage, 'published')
})

test('projection route exposes the retry breaker found through the session query', async () => {
  const root = tempDir('bsim-r1c-835-')
  const ws = path.join(root, 'ws')
  const runDir = path.join(ws, 'runs', 'case-brk')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  const tracker = createRetryBreakerTracker()
  const resolvedRun = path.resolve(runDir)
  tracker.streaks.set('session-new', {
    signature: 'policy:BIZSIM_STATE_WRITE_DENIED',
    threshold: 3,
    count: 3,
    stateRunDir: resolvedRun,
    stateFingerprint: null,
  })
  const h = makeR1ServerHarness({ home: path.join(root, 'home'), retryBreaker: tracker })
  h.agents.set('session-new', { session: { id: 'session-new', header: { id: 'session-new', cwd: ws, agentPreset: 'lead' } } })
  h.wdMap.set('session-new', runDir)
  const result = await h.invoke('/bizsim/projection', { url: '/bizsim/projection?session=session-new' })
  assert.equal(result.status, 200)
  const body = result.json as { breaker?: { active?: boolean; count?: number } }
  assert.equal(body.breaker?.active, true)
  assert.equal(body.breaker?.count, 3)
})

test('route input refusals leave no partial writes, batch degradation is per workspace, and projection errors are relative', async () => {
  const root = tempDir('bsim-r1c-836-')
  const freshWs = path.join(root, 'fresh-ws')
  fs.mkdirSync(freshWs, { recursive: true })
  assert.throws(() => createCase({ workspace: freshWs, question: '## Heading', bpText: 'valid plan', home: path.join(root, 'home') }))
  assert.equal(fs.existsSync(path.join(freshWs, 'runs/.gitignore')), false)
  assert.equal(fs.existsSync(path.join(freshWs, 'runs')), false)
  assert.equal(isDshDefaultWorkspace(path.join(os.homedir(), 'Documents/deepseek-harness/default-workspace/sub')), true)

  const okWs = path.join(root, 'ok-ws')
  const deniedWs = path.join(root, 'denied-ws')
  fs.mkdirSync(path.join(okWs, 'runs'), { recursive: true })
  fs.mkdirSync(path.join(deniedWs, 'runs'), { recursive: true })
  fs.chmodSync(deniedWs, 0o000)
  try {
    const h = makeR1ServerHarness({ home: path.join(root, 'home') })
    const batch = await h.invoke('/bizsim/cases', { method: 'POST', url: '/bizsim/cases', body: { paths: [okWs, deniedWs] } })
    assert.equal(batch.status, 200)
    const rows = (batch.json as { cases?: Array<{ path?: string | null; error?: string }> }).cases ?? []
    assert.equal(rows.length, 2)
    assert.ok(rows.some(row => row.path === okWs))
    assert.ok(rows.some(row => row.error === 'runs directory is unreadable'))
  } finally {
    fs.chmodSync(deniedWs, 0o755)
  }

  const leakRun = path.join(okWs, 'runs', 'case-leak')
  initRun({ runDir: leakRun, bpPath: BP, runType: 'quick_review', question: 'q' })
  fs.mkdirSync(path.join(leakRun, 'pev/a/iter-1/VALIDATE.md'), { recursive: true })
  const leakProjection = buildProjection(leakRun)
  assert.equal(leakProjection.errors.some(line => line.includes(leakRun)), false)
  assert.equal(leakProjection.readErrors.some(line => line.includes(leakRun)), false)
  assert.ok(leakProjection.errors.some(line => line.includes('pev/a/iter-1/VALIDATE.md')))

  const laneRun = makeR1Run(okWs, 'case-lane-denied')
  const laneDir = path.join(laneRun, 'pev/a')
  fs.chmodSync(laneDir, 0o000)
  try {
    const laneProjection = buildProjection(laneRun)
    assert.equal([...laneProjection.errors, ...laneProjection.readErrors].some(line => line.includes(laneRun)), false)
    assert.equal(laneProjection.blockers.some(blocker => blocker.message.includes(laneRun)), false)
    const laneText = [...laneProjection.errors, ...laneProjection.readErrors, ...laneProjection.blockers.map(blocker => blocker.message)].join('\n')
    assert.equal(laneText.includes('EACCES'), false)
    assert.equal(laneText.includes('scandir'), false)
    assert.ok(laneProjection.readErrors.some(line => line.includes('pev/a')))
  } finally {
    fs.chmodSync(laneDir, 0o755)
  }

  const historyRun = makeR1Run(okWs, 'case-history-denied')
  const historyDir = path.join(historyRun, 'history')
  fs.mkdirSync(historyDir, { recursive: true })
  fs.chmodSync(historyDir, 0o000)
  try {
    const historyProjection = buildProjection(historyRun)
    assert.equal([...historyProjection.errors, ...historyProjection.readErrors].some(line => line.includes(historyRun)), false)
    assert.equal(historyProjection.blockers.some(blocker => blocker.message.includes(historyRun)), false)
    const historyText = [...historyProjection.errors, ...historyProjection.readErrors, ...historyProjection.blockers.map(blocker => blocker.message)].join('\n')
    assert.equal(historyText.includes('EACCES'), false)
    assert.equal(historyText.includes('scandir'), false)
    assert.ok(historyProjection.readErrors.some(line => line.includes('history')))
  } finally {
    fs.chmodSync(historyDir, 0o755)
  }

  const h = makeR1ServerHarness({ home: path.join(root, 'home') })
  const previousCwd = process.cwd()
  try {
    process.chdir(okWs)
    const relative = await h.invoke('/bizsim/projection', { url: '/bizsim/projection?run=runs' })
    assert.equal((relative.json as { code?: string }).code, 'not-a-run')
  } finally {
    process.chdir(previousCwd)
  }
})
