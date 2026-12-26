import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import {
  registerCockpitRoutes,
  type CockpitRouteContext,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { writeRunSetMarker } from '../../../packages/bizsim-pack/src/lib/case-create.ts'
import { formatScalar } from '../../../checks/gates/lib.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

interface TraceRecord {
  name: string
  level: string
  args: unknown[]
}

interface RouteJson {
  code?: string
  error?: string
  run?: { id?: string } | null
  cases?: Array<{
    path?: string | null
    isWorkspace?: boolean
    runs?: unknown[]
    error?: string | null
    runSet?: boolean
    workspace?: string
  }>
  files?: Array<Record<string, unknown>>
  [key: string]: unknown
}

function makeRouter() {
  const routes = new Map<string, RouteHandler>()
  const traceRecords: TraceRecord[] = []
  const ctx = {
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
  } as CockpitRouteContext
  const dispose = registerCockpitRoutes(ctx)
  return { routes, traceRecords, dispose }
}

async function callRoute(
  routes: Map<string, RouteHandler>,
  routePath: string,
  { method = 'GET', query = '', body }: { method?: string; query?: string; body?: unknown } = {},
) {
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
  try { json = JSON.parse(out.raw) as RouteJson } catch { /* non-JSON body */ }
  return { ...out, json }
}

function makeProject(name = 'case-alpha') {
  const root = tempDir('bsim-routes-hardening-')
  const project = path.join(root, 'project')
  const runs = path.join(project, 'runs')
  fs.mkdirSync(runs, { recursive: true })
  writeRunSetMarker(runs)
  const runDir = path.join(runs, name)
  initRun({ runDir, bpPath: BP, runType: 'decision_review' })
  return { root, project, runs, runDir }
}

function setSessionId(runDir: string, sessionId: string | null): void {
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  if (sessionId === null) delete state.session_id
  else state.session_id = sessionId
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
}

test('projection refuses every non-GET verb with a coded 405', async () => {
  const { runDir } = makeProject()
  const { routes } = makeRouter()
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const res = await callRoute(routes, '/bizsim/projection', { method, query: `run=${encodeURIComponent(runDir)}` })
    assert.equal(res.status, 405, `${method} must be refused`)
    assert.equal(res.json?.code, 'method-not-allowed')
  }
  const get = await callRoute(routes, '/bizsim/projection', { query: `run=${encodeURIComponent(runDir)}` })
  assert.equal(get.status, 200)
  assert.equal(get.json?.code, undefined)
})

test('damaged state answers a coded portable refusal instead of a raw parser or errno string', async () => {
  const { runDir } = makeProject()
  const { routes, traceRecords } = makeRouter()
  fs.writeFileSync(path.join(runDir, 'state.json'), '{ not json')
  const res = await callRoute(routes, '/bizsim/projection', { query: `run=${encodeURIComponent(runDir)}` })
  assert.equal(res.status, 400)
  assert.equal(res.json?.code, 'state-unreadable')
  assert.ok(!/JSON at position|EISDIR|EACCES|\/private\/|\/tmp\//.test(String(res.json?.error)), `raw text leaked: ${String(res.json?.error)}`)
  const detail = await callRoute(routes, '/bizsim/projection', { query: `detail=process&run=${encodeURIComponent(runDir)}` })
  assert.equal(detail.json?.code, 'state-unreadable')
  assert.ok(traceRecords.some(record => record.name === 'bizsim:cockpit' && record.level === 'warn'))
})

test('an unreadable deliverables directory answers JSON instead of an empty 400 from the host', async () => {
  const { runDir } = makeProject()
  const { routes } = makeRouter()
  fs.writeFileSync(path.join(runDir, 'deliverables', 'FINAL.md'), '# Final\n', 'utf8')
  const deliverables = path.join(runDir, 'deliverables')
  fs.chmodSync(deliverables, 0o000)
  try {
    const res = await callRoute(routes, '/bizsim/final', { query: `run=${encodeURIComponent(runDir)}` })
    assert.equal(res.status, 400)
    assert.ok(res.json, 'the FINAL route must answer JSON, not an empty body')
    assert.equal(res.json?.code, 'unreadable-final')
    assert.ok(!res.raw.includes(runDir), 'the absolute host path must not leak')
  } finally {
    fs.chmodSync(deliverables, 0o755)
  }
})

test('one unreadable workspace degrades its row instead of failing the whole cases batch', async () => {
  const good = makeProject('case-good')
  const tightRoot = tempDir('bsim-routes-tight-')
  const tight = path.join(tightRoot, 'tight')
  fs.mkdirSync(path.join(tight, 'runs'), { recursive: true })
  fs.chmodSync(path.join(tight, 'runs'), 0o000)
  const { routes } = makeRouter()
  try {
    const res = await callRoute(routes, '/bizsim/cases', {
      method: 'POST',
      body: { paths: [good.project, tight] },
    })
    assert.equal(res.status, 200)
    const rows = res.json?.cases ?? []
    const goodRow = rows.find(row => row.path === good.project)
    const tightRow = rows.find(row => row.path === tight)
    assert.ok(goodRow, 'the readable workspace must still be listed')
    assert.equal(goodRow?.runs?.length, 1)
    assert.ok(tightRow, 'the unreadable workspace must still get a row')
    assert.equal(tightRow?.error, 'runs directory is unreadable')
  } finally {
    fs.chmodSync(path.join(tight, 'runs'), 0o755)
  }
})

test('the cases route names a run set instead of answering an empty workspace', async () => {
  const { runs } = makeProject()
  const { routes } = makeRouter()
  const res = await callRoute(routes, '/bizsim/cases', { method: 'POST', body: { paths: [runs] } })
  assert.equal(res.status, 200)
  const row = (res.json?.cases ?? [])[0]
  assert.equal(row?.runSet, true)
  assert.equal(row?.workspace, path.dirname(runs))
})

test('a corrupt settings file answers a portable artifact-named refusal', async () => {
  const { project, runs } = makeProject()
  const { routes } = makeRouter()
  fs.writeFileSync(path.join(runs, '_run-settings.json'), '{bad json')
  const res = await callRoute(routes, '/bizsim/run-settings', { query: `workspace=${encodeURIComponent(project)}` })
  assert.equal(res.status, 400)
  assert.equal(res.json?.code, 'settings-unreadable')
  const message = String(res.json?.error)
  assert.ok(message.includes('_run-settings.json'), message)
  assert.ok(!/JSON at position|EISDIR|EACCES|\/private\/|\/tmp\//.test(message), message)
})

test('a reset against a session with no live agent reports the refusal instead of success', async () => {
  const { project } = makeProject()
  const { routes } = makeRouter()
  const res = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { mode: 'reset', sessionId: 'session-does-not-exist', workspace: project },
  })
  assert.equal(res.status, 400)
  assert.match(String(res.json?.error), /has no live agent/)
  const view = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { mode: 'view', sessionId: 'session-does-not-exist', run: path.join(project, 'runs', 'case-alpha') },
  })
  assert.equal(view.status, 400)
  assert.match(String(view.json?.error), /has no live agent/)
})

test('a workspace-shaped run parameter resolves its single linked run', async () => {
  const { project, runDir } = makeProject()
  setSessionId(runDir, 'session-someone-else')
  const { routes } = makeRouter()
  const res = await callRoute(routes, '/bizsim/projection', { query: `run=${encodeURIComponent(project)}` })
  assert.equal(res.status, 200)
  assert.equal((res.json?.run as { id?: string } | null)?.id, 'case-alpha')
})

test('relative run values are refused as not-a-run even when they resolve to a real run', async () => {
  const { root, runDir } = makeProject()
  const relative = path.relative(process.cwd(), runDir)
  assert.ok(!path.isAbsolute(relative))
  const relativeProject = path.relative(process.cwd(), path.join(root, 'project'))
  const { routes } = makeRouter()
  for (const value of [relative, relativeProject]) {
    for (const routePath of ['/bizsim/projection', '/bizsim/final']) {
      const res = await callRoute(routes, routePath, { query: `run=${encodeURIComponent(value)}` })
      assert.equal(res.status, 404, `${routePath} must refuse ${value}`)
      assert.equal(res.json?.code, 'not-a-run')
    }
  }
})

test('intake import answers metadata only and does not persist document bodies in the manifest', async () => {
  const { project } = makeProject()
  const materials = path.join(tempDir('bsim-intake-src-'), 'materials')
  fs.mkdirSync(materials, { recursive: true })
  fs.writeFileSync(path.join(materials, 'bp.md'), '# Plan\n\nWe will grow revenue.\n', 'utf8')
  const { routes } = makeRouter()
  const res = await callRoute(routes, '/bizsim/intake/import', {
    method: 'POST',
    body: { workspace: project, sourcePath: materials },
  })
  assert.equal(res.status, 201)
  const files = res.json?.files ?? []
  assert.ok(files.length > 0)
  for (const file of files) {
    assert.ok(!('markdown' in file), `response file leaked markdown: ${JSON.stringify(file).slice(0, 120)}`)
  }
  const manifestRel = formatScalar(res.json?.manifestRel)
  assert.ok(manifestRel.endsWith('manifest.json'))
  const manifest = JSON.parse(fs.readFileSync(path.join(project, manifestRel), 'utf8')) as { files?: Array<Record<string, unknown>> }
  for (const file of manifest.files ?? []) {
    assert.ok(!('markdown' in file), 'the manifest must not duplicate the converted document body')
  }
})

test('projection refuses an unknown detail value with 400 invalid-detail before resolving a run', async () => {
  const { runDir } = makeProject()
  const { routes } = makeRouter()
  for (const detail of ['bogus', '', 'process2', 'STUDIO']) {
    const res = await callRoute(routes, '/bizsim/projection', {
      query: `run=${encodeURIComponent(runDir)}&detail=${encodeURIComponent(detail)}`,
    })
    assert.equal(res.status, 400, `detail=${JSON.stringify(detail)} must be refused`)
    assert.equal(res.json?.code, 'invalid-detail')
  }
  // The check precedes run resolution: even a missing run names invalid-detail.
  const missing = await callRoute(routes, '/bizsim/projection', { query: 'detail=bogus' })
  assert.equal(missing.status, 400)
  assert.equal(missing.json?.code, 'invalid-detail')
  for (const detail of ['process', 'studio']) {
    const res = await callRoute(routes, '/bizsim/projection', {
      query: `run=${encodeURIComponent(runDir)}&detail=${detail}`,
    })
    assert.equal(res.status, 200, `detail=${detail} must keep working`)
  }
  const brief = await callRoute(routes, '/bizsim/projection', { query: `run=${encodeURIComponent(runDir)}` })
  assert.equal(brief.status, 200)
})

test('cases rejects a non-object body as 400 while an object body still answers', async () => {
  const { project } = makeProject()
  const { routes } = makeRouter()
  const array = await callRoute(routes, '/bizsim/cases', { method: 'POST', body: [] })
  assert.equal(array.status, 400)
  const missingPaths = await callRoute(routes, '/bizsim/cases', { method: 'POST', body: {} })
  assert.equal(missingPaths.status, 400)
  const ok = await callRoute(routes, '/bizsim/cases', { method: 'POST', body: { paths: [project] } })
  assert.equal(ok.status, 200)
  assert.ok(Array.isArray(ok.json?.cases))
  // BUG-1208: the shared post-body helper still rejects a JSON array for write routes.
  const writeArray = await callRoute(routes, '/bizsim/cases/new', { method: 'POST', body: [] })
  assert.equal(writeArray.status, 400)
})
