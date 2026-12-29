import { test } from 'vitest'
import assert from 'node:assert/strict'

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { MAX_CASE_PATHS, readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { freshRun, workspaceOf } from '../../helpers/run.ts'
import { registerCockpitRoutes, type CockpitRouteRequest, type CockpitRouteResponse } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

interface SettingsBody {
  pace?: string
  pace_text?: string
  output?: string
  locale?: string | null
  evidence?: string
  [key: string]: unknown
}

interface CaseRunRowView {
  path?: string
  slug?: string
  session?: string
  sessionId?: string
  status?: string
  isWorkspace?: boolean | null
  runs?: CaseRunRowView[]
  error?: string | null
  [key: string]: unknown
}

interface CaseWorkspaceRowView {
  path?: string | null
  isWorkspace?: boolean | null
  runs: CaseRunRowView[]
  error?: string | null
  [key: string]: unknown
}

interface CaseBody {
  currentRun?: string | null
  cases: CaseWorkspaceRowView[]
  code?: string
  error?: string
  field?: string
  workspace?: string
  run?: { id?: string } | null
  settings: SettingsBody
  [key: string]: unknown
}
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP } from '../../helpers/paths.ts'
import { bsim } from '../../helpers/run.ts'
import { fileHashes } from '../../helpers/hash.ts'

function makeRun(name: string, question = '') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cases-'))
  const runDir = path.join(root, 'runs', name)
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  if (question) {
    const file = path.join(runDir, 'RUN.md')
    const text = fs.readFileSync(file, 'utf8').replace('TBD in H0.', question)
    fs.writeFileSync(file, text, 'utf8')
    // The question is visible only after an explicit H0 confirmation row.
    fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true })
    fs.writeFileSync(
      path.join(runDir, 'decisions/DECISIONS.md'),
      [
        '| decision_id | type | node | option | candidate_id | owner | status | note |',
        '|---|---|---|---|---|---|---|---|',
        '| DEC-001 | frame_run | intake | confirm | none | user | confirmed | |',
        '',
      ].join('\n'),
      'utf8',
    )
  }
  return runDir
}

function projectOf(runDir: string) {
  return path.dirname(path.dirname(runDir))
}

function runRow(result: { body: CaseBody }, runDir: string) {
  for (const workspace of result.body.cases) {
    const row = (workspace.runs || []).find(entry => entry.path === path.resolve(runDir))
    if (row) return row
  }
  return null
}

function caseHandler(extras: Record<string, unknown> = {}) {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } }, ...extras })
  assert.deepEqual([...routes.keys()], ['/bizsim/methods', '/bizsim/specimens', '/bizsim/projection', '/bizsim/final', '/bizsim/cases', '/bizsim/cases/new', '/bizsim/run-settings', '/bizsim/workspace', '/bizsim/workspace/default', '/bizsim/session/enter', '/bizsim/intake/import', '/bizsim/case/accept-pack'])
  return routes.get('/bizsim/cases')!
}

function responseSink() {
  const out = { status: 0, headers: {} as Record<string, string>, body: '' }
  return {
    out,
    res: {
      writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers },
      end: (body = '') => { out.body = body },
    },
  }
}

async function postCases(handler: RouteHandler, payload: unknown, { method = 'POST', raw = null }: { method?: string; raw?: string | null } = {}) {
  const body = raw ?? JSON.stringify(payload)
  const req = Object.assign(Readable.from([body]), { method, url: '/bizsim/cases' })
  const sink = responseSink()
  await handler(req, sink.res)
  const parsed = sink.out.body === '' ? null : (JSON.parse(sink.out.body) as CaseBody)
  return { status: sink.out.status, headers: sink.out.headers, body: parsed as CaseBody }
}

test("the cases route marks the session's bound run", async () => {
  const runDir = makeRun('case-alpha', 'Should we open a second store?')
  const project = projectOf(runDir)
  const extras = {
    get: (name: string) => {
      if (name === 'agents') {
        return { get: (id: string) => (id === 'session-viewer' ? { session: { header: { cwd: project } } } : null) }
      }
      if (name === 'workingDirectory') return { get: () => runDir }
      return undefined
    },
  }

  const marked = await postCases(caseHandler(extras), { paths: [project], session: 'session-viewer' })
  assert.equal(marked.status, 200)
  assert.equal(marked.body.currentRun, path.resolve(runDir), 'the viewer binding is the current run')
  assert.equal(marked.body.cases.length, 1)

  const noSession = await postCases(caseHandler(extras), { paths: [project] })
  assert.equal(noSession.body.currentRun, null, 'no session asked: the host answers an explicit null binding')

  const unknown = await postCases(caseHandler(extras), { paths: [project], session: 'session-other' })
  assert.equal('currentRun' in unknown.body, true, 'an unresolvable session still answers the key')
  assert.equal(unknown.body.currentRun, null, 'an unresolvable session marks nothing')

  const noAgent = await postCases(caseHandler({ get: () => undefined }), { paths: [project], session: 'session-viewer' })
  assert.equal(noAgent.body.currentRun, null, 'a host without the services marks nothing')

  // A project-only session: the resolver's single-run fallback is not a binding.
  const projectOnly = {
    get: (name: string) => {
      if (name === 'agents') return { get: () => ({ session: { header: { cwd: project } } }) }
      if (name === 'workingDirectory') return { get: () => null }
      return undefined
    },
  }
  const unbound = await postCases(caseHandler(projectOnly), { paths: [project], session: 'session-project' })
  assert.equal(unbound.body.currentRun, null, 'the project path alone marks no run')
})

test('cases route returns currentRun for live session owning case without workingDirectory binding', async () => {
  const owned = makeRun('case-live-owned', 'Owner question?')
  const project = projectOf(owned)
  const st = JSON.parse(fs.readFileSync(path.join(owned, 'state.json'), 'utf8')) as { session_id?: string }
  st.session_id = 'session-live-owner'
  fs.writeFileSync(path.join(owned, 'state.json'), `${JSON.stringify(st, null, 2)}\n`, 'utf8')

  const ctx = {
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === 'session-live-owner' ? { session: { id, header: { id, cwd: project } } } : null) }
      if (name === 'workingDirectory') return { get: () => project }
      return undefined
    },
  }
  const res = await postCases(caseHandler(ctx), { paths: [project], session: 'session-live-owner' })
  assert.equal(res.status, 200)
  assert.equal(res.body.currentRun, path.resolve(owned))
})

test('the cases route returns project metadata and writes nothing', async () => {
  const runDir = makeRun('case-alpha', 'Should we open a second store?')
  const sibling = makeRun('case-beta', 'Should we expand?')
  const project = projectOf(runDir)
  const nonProject = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cases-not-project-'))
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as { updated_at?: string }
  const before = fileHashes(runDir)
  const siblingBefore = fileHashes(sibling)

  const result = await postCases(caseHandler(), { paths: [project, nonProject] })
  assert.equal(result.status, 200)
  assert.equal(Object.keys(result.body).sort().join(','), 'cases,currentRun', 'the payload carries cases and an explicit binding')
  assert.equal(result.body.cases.length, 2)

  const [row, missing] = result.body.cases
  assert.deepEqual(Object.keys(row!).sort(), ['isWorkspace', 'path', 'runs'])
  assert.equal(row!.path, path.resolve(project))
  assert.equal(row!.isWorkspace, true)
  assert.equal(row!.runs.length, 1)
  const run = row!.runs[0]
  assert.deepEqual(Object.keys(run!).sort(), ['error', 'isRun', 'path', 'pending', 'phase', 'question', 'ready', 'recommendation', 'session', 'sessionId', 'slug', 'status', 'updatedAt'])
  assert.equal(run!.error, null)
  assert.equal(run!.sessionId, null)
  assert.equal(run!.session, 'unlinked')
  assert.equal(run!.pending, null)
  assert.equal(run!.recommendation, null)
  assert.equal(run!.path, path.resolve(runDir))
  assert.equal(run!.isRun, true)
  assert.equal(run!.slug, 'case-alpha')
  assert.equal(run!.question, 'Should we open a second store?')
  assert.equal(run!.phase, 'intake')
  assert.equal(run!.updatedAt, state.updated_at)
  assert.equal(run!.ready, 'not_ready')

  assert.deepEqual(missing, { path: path.resolve(nonProject), isWorkspace: false, runs: [] })

  assert.deepEqual(fileHashes(runDir), before)
  assert.deepEqual(fileHashes(sibling), siblingBefore)
  assert.equal(runRow(result, sibling), null, 'the sibling project was never posted')
})

test('the cases route accepts at most 50 paths and denies invalid input without a 500', async () => {
  const handler = caseHandler()
  const fifty = Array.from({ length: MAX_CASE_PATHS }, (_, index) => path.join(os.tmpdir(), `bsim-cases-absent-${index}`))
  const bounded = await postCases(handler, { paths: fifty })
  assert.equal(bounded.status, 200)
  assert.equal(bounded.body.cases.length, MAX_CASE_PATHS)
  assert.ok(bounded.body.cases.every(row => row.isWorkspace === false && row.runs.length === 0))

  const over = await postCases(handler, { paths: [...fifty, path.join(os.tmpdir(), 'bsim-cases-extra')] })
  assert.equal(over.status, 400)
  assert.match(over.body.error ?? '', /50/)

  const relative = await postCases(handler, { paths: ['relative/case'] })
  assert.equal(relative.status, 200)
  assert.equal(relative.body.cases[0]!.isWorkspace, false)
  assert.equal(relative.body.cases[0]!.path, 'relative/case')
  assert.match(relative.body.cases[0]!.error ?? '', /absolute/)

  const nonString = await postCases(handler, { paths: [42] })
  assert.equal(nonString.status, 200)
  assert.equal(nonString.body.cases[0]!.path, null)
  assert.equal(nonString.body.cases[0]!.isWorkspace, false)

  const malformed = await postCases(handler, null, { raw: '{not json' })
  assert.equal(malformed.status, 400)
  assert.ok(malformed.body.error)

  const notArray = await postCases(handler, { paths: 'not-an-array' })
  assert.equal(notArray.status, 400)
  assert.match(notArray.body.error ?? '', /array/)

  const wrongMethod = await postCases(handler, null, { raw: '', method: 'GET' })
  assert.equal(wrongMethod.status, 405)
})

test('a run-shaped directory with a broken state is a legacy row, not a 500', async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cases-broken-'))
  const dir = path.join(project, 'runs', 'case-broken')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'state.json'), '{not json', 'utf8')
  fs.writeFileSync(path.join(dir, 'RUN_RECORD.md'), '# RUN RECORD\n', 'utf8')
  fs.writeFileSync(path.join(dir, 'RUN.md'), '# CASE\n\n## Decision question\n\nIs this safe?\n', 'utf8')
  fs.mkdirSync(path.join(dir, 'decisions'), { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | frame_run | intake | confirm | none | user | confirmed | |',
      '',
    ].join('\n'),
    'utf8',
  )

  const result = await postCases(caseHandler(), { paths: [project] })
  assert.equal(result.status, 200)
  const warnings = result.body.cases[0]!.runs
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0]!.isRun, true)
  assert.equal(warnings[0]!.slug, path.basename(dir))
  assert.equal(warnings[0]!.question, 'Is this safe?')
  assert.equal(warnings[0]!.phase, null)
  assert.equal(warnings[0]!.updatedAt, null)
  assert.equal(warnings[0]!.ready, 'not_ready')
})

test('an unreadable ledger degrades one case, not the whole cases home', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cases-degrade-'))
  const project = path.join(root, 'project')
  const healthy = path.join(project, 'runs', 'case-healthy')
  const broken = path.join(project, 'runs', 'case-broken')
  initRun({ runDir: healthy, bpPath: BP, runType: 'quick_review' })
  initRun({ runDir: broken, bpPath: BP, runType: 'quick_review' })
  // Same state.json/RUN_RECORD.md as a real run; only the decision ledger is
  // unreadable (EISDIR). The cases home must degrade this row, not reject.
  const ledger = path.join(broken, 'decisions/DECISIONS.md')
  fs.rmSync(ledger, { force: true })
  fs.mkdirSync(ledger, { recursive: true })

  const result = await postCases(caseHandler(), { paths: [project] })
  assert.equal(result.status, 200)
  const runs = result.body.cases[0]!.runs
  assert.equal(runs.length, 2)
  const healthyRow = runs.find(row => row.path === path.resolve(healthy))
  const brokenRow = runs.find(row => row.path === path.resolve(broken))
  assert.equal(healthyRow!.isRun, true)
  assert.equal(healthyRow!.pending, 'frame_run')
  assert.equal(healthyRow!.error, null)
  assert.equal(brokenRow!.isRun, true, 'a broken ledger still names the run')
  assert.equal(brokenRow!.pending, null)
  assert.match(brokenRow!.error ?? '', /EISDIR|illegal operation|directory/i)
})

test('the cases route reads each run from its bundle files only', async () => {
  const runDir = makeRun('case-gamma', 'Which route keeps the margin?')
  const changed = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as { phase?: string; updated_at?: string }
  changed.phase = 'framed'
  changed.updated_at = '2026-10-23T10:00:00.000Z'
  fs.writeFileSync(path.join(runDir, 'state.json'), `${JSON.stringify(changed, null, 2)}\n`, 'utf8')

  const result = await postCases(caseHandler(), { paths: [projectOf(runDir)] })
  assert.equal(result.status, 200)
  const row = result.body.cases[0]!.runs[0]
  assert.equal(row!.phase, 'framed')
  assert.equal(row!.updatedAt, '2026-10-23T10:00:00.000Z')
  assert.equal(row!.question, 'Which route keeps the margin?')
})

test('the cases route exposes the session link state per case', async () => {
  const runDir = makeRun('case-link', 'Q?')
  const project = projectOf(runDir)
  const result = await postCases(caseHandler(), { paths: [project] })
  assert.equal(result.body.cases[0]!.runs[0]!.session, 'unlinked')
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as { session_id?: string }
  state.session_id = 'session-link-0009'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const linked = await postCases(caseHandler(), { paths: [project] })
  assert.equal(linked.body.cases[0]!.runs[0]!.session, 'linked')
})


test('a read route distinguishes no case from a path that is not a run', async () => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const projection = routes.get('/bizsim/projection')!
  const read = async (url: string) => {
    const req = Object.assign(Readable.from(['']), { method: 'GET', url })
    const sink = responseSink()
    await projection(req, sink.res)
    return { status: sink.out.status, body: JSON.parse(sink.out.body) as CaseBody }
  }

  // Nothing bound to the session: the client shows an empty state, so the read is a 200 empty projection.
  const empty = await read('/bizsim/projection?session=no-such-session')
  assert.equal(empty.status, 200)
  assert.equal(empty.body.code, 'no-run')
  assert.equal(empty.body.run, null)

  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-not-a-run-'))
  const notARun = await read(`/bizsim/projection?run=${encodeURIComponent(project)}`)
  assert.equal(notARun.status, 404)
  assert.equal(notARun.body.code, 'not-a-run')
  assert.notEqual(notARun.body.code, empty.body.code)
})

test('a session opened on the run set is named, not read as empty', async () => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const projection = routes.get('/bizsim/projection')!
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-run-set-ws-'))
  const runSet = path.join(project, 'runs')
  fs.mkdirSync(path.join(runSet, 'case-a'), { recursive: true })
  fs.writeFileSync(path.join(runSet, 'case-a', 'state.json'), '{"run_id":"case-a"}')

  const req = Object.assign(Readable.from(['']), { method: 'GET', url: `/bizsim/projection?run=${encodeURIComponent(runSet)}` })
  const sink = responseSink()
  await projection(req, sink.res)
  const body = JSON.parse(sink.out.body) as CaseBody
  assert.equal(sink.out.status, 404)
  assert.equal(body.code, 'run-set-as-workspace')
  assert.equal(body.workspace, project, 'the refusal names the project directory to open')
})

test('the projection of a bound run is unchanged', async () => {
  const runDir = makeRun('case-gamma', 'Should we hold?')
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const req = Object.assign(Readable.from(['']), { method: 'GET', url: `/bizsim/projection?run=${encodeURIComponent(runDir)}` })
  const sink = responseSink()
  await routes.get('/bizsim/projection')!(req, sink.res)
  assert.equal(sink.out.status, 200)
  const body = JSON.parse(sink.out.body) as CaseBody
  assert.equal(body.run?.id, 'case-gamma')
})

test('a run exposes the session that created it', () => {
  const runDir = makeRun('case-session', 'Should we start?')
  const project = projectOf(runDir)
  const bound = bsim(['session', runDir, '--id', 'session-x'], { DSH_HOME: '' })
  assert.equal(bound.status, 0, bound.stderr)
  const cases = readCases([project])
  const row = cases[0]!.runs.find(entry => entry.path === path.resolve(runDir))!
  assert.equal(row.sessionId, 'session-x')
  assert.equal(row.session, 'linked')
})

function settingsHandler() {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  return routes.get('/bizsim/run-settings')!
}

async function callRoute(handler: RouteHandler, { method = 'GET', url, body = null }: { method?: string; url: string; body?: unknown } = { url: '' }) {
  const req = body === null
    ? Object.assign(Readable.from([]), { method, url })
    : Object.assign(Readable.from([JSON.stringify(body)]), { method, url })
  const sink = responseSink()
  await handler(req, sink.res)
  return { status: sink.out.status, body: (sink.out.body === '' ? null : JSON.parse(sink.out.body)) as CaseBody }
}

test('run settings default to auto and persist a custom pace', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  const handler = settingsHandler()
  const read = await callRoute(handler, { url: '/bizsim/run-settings?workspace=' + encodeURIComponent(workspace) })
  assert.equal(read.status, 200, JSON.stringify(read.body))
  assert.equal(read.body.settings.pace, 'auto')
  const write = await callRoute(handler, {
    method: 'POST',
    url: '/bizsim/run-settings',
    body: { workspace, settings: { pace: 'custom', pace_text: 'two days', output: 'board_memo' } },
  })
  assert.equal(write.status, 200, JSON.stringify(write.body))
  assert.equal(write.body.settings.pace, 'custom')
  assert.equal(write.body.settings.pace_text, 'two days')
  assert.equal(fs.existsSync(path.join(workspace, 'runs', '_run-settings.json')), true)
})

test('the settings route records the interface locale and preserves it on a save', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-locale-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  const handler = settingsHandler()

  const read = await callRoute(handler, { url: '/bizsim/run-settings?workspace=' + encodeURIComponent(workspace) })
  assert.equal(read.status, 200, JSON.stringify(read.body))
  assert.equal(read.body.settings.locale, null, 'no interface locale has been observed yet')

  const recorded = await callRoute(handler, {
    method: 'POST',
    url: '/bizsim/run-settings',
    body: { workspace, settings: { locale: 'en' } },
  })
  assert.equal(recorded.status, 200, JSON.stringify(recorded.body))
  assert.equal(recorded.body.settings.locale, 'en')
  assert.equal(recorded.body.settings.pace, 'auto')

  const saved = await callRoute(handler, {
    method: 'POST',
    url: '/bizsim/run-settings',
    body: { workspace, settings: { pace: 'fast', output: 'board_memo' } },
  })
  assert.equal(saved.status, 200, JSON.stringify(saved.body))
  assert.equal(saved.body.settings.pace, 'fast')
  assert.equal(saved.body.settings.locale, 'en', 'a three-group save must preserve the locale')
  const stored = JSON.parse(fs.readFileSync(path.join(workspace, 'runs', '_run-settings.json'), 'utf8')) as { locale?: string }
  assert.equal(stored.locale, 'en')
})

test('the settings route refuses an empty custom for every group and writes nothing', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-empty-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  const handler = settingsHandler()
  for (const field of ['pace', 'evidence', 'output']) {
    const refused = await callRoute(handler, {
      method: 'POST',
      url: '/bizsim/run-settings',
      body: { workspace, settings: { [field]: 'custom', [`${field}_text`]: '   ' } },
    })
    assert.equal(refused.status, 400, JSON.stringify(refused.body))
    assert.equal(refused.body.code, 'custom-requires-text')
    assert.equal(refused.body.field, field, 'the refusal names the group to fix')
    assert.match(refused.body.error ?? '', new RegExp(field))
  }
  assert.equal(fs.existsSync(path.join(workspace, 'runs')), false, 'a refused save creates nothing')
})

test('a custom with text and named_human persist', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-custom-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  const handler = settingsHandler()
  const saved = await callRoute(handler, {
    method: 'POST',
    url: '/bizsim/run-settings',
    body: {
      workspace,
      settings: { pace: 'custom', pace_text: '  two days  ', evidence: 'named_human', output: 'board_memo' },
    },
  })
  assert.equal(saved.status, 200, JSON.stringify(saved.body))
  assert.equal(saved.body.settings.pace, 'custom')
  assert.equal(saved.body.settings.pace_text, 'two days')
  assert.equal(saved.body.settings.evidence, 'named_human')
  assert.equal(saved.body.settings.output, 'board_memo')
})

test('the settings route refuses a run bundle as workspace', async () => {
  const runDir = makeRun('case-settings-workspace')
  const handler = settingsHandler()
  const refused = await callRoute(handler, {
    method: 'POST',
    url: '/bizsim/run-settings',
    body: { workspace: runDir, settings: { pace: 'fast' } },
  })
  assert.equal(refused.status, 400, JSON.stringify(refused.body))
  assert.match(refused.body.error ?? '', /run bundle, not a project directory/)
  assert.equal(fs.existsSync(path.join(runDir, 'runs')), false, 'a refused settings write must not nest a run set')
})

test('a malformed settings payload is refused without changing the file', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-payload-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  const handler = settingsHandler()
  const seeded = await callRoute(handler, {
    method: 'POST',
    url: '/bizsim/run-settings',
    body: { workspace, settings: { pace: 'fast' } },
  })
  assert.equal(seeded.status, 200, JSON.stringify(seeded.body))
  const file = path.join(workspace, 'runs', '_run-settings.json')
  const before = fs.readFileSync(file, 'utf8')
  const malformed = [
    { workspace },
    { workspace, settings: null },
    { workspace, settings: [] },
    { workspace, settings: 'auto' },
  ]
  for (const body of malformed) {
    const refused = await callRoute(handler, { method: 'POST', url: '/bizsim/run-settings', body })
    assert.equal(refused.status, 400, JSON.stringify(body))
    assert.equal(refused.body.code, 'invalid-settings-payload', JSON.stringify(body))
    assert.equal(fs.readFileSync(file, 'utf8'), before, 'a malformed POST must not change the file')
  }
})

test('the cases route refuses a symlinked runs', async () => {
  const runDir = makeRun('case-leak')
  const project = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cases-link-')), 'project')
  fs.mkdirSync(project)
  fs.symlinkSync(path.dirname(runDir), path.join(project, 'runs'), 'dir')
  const before = fileHashes(runDir)

  const result = await postCases(caseHandler(), { paths: [project] })
  assert.equal(result.status, 400, JSON.stringify(result.body))
  assert.match(result.body.error ?? '', /symlinked runs/)
  assert.equal(result.body.code, 'symlink-runs')
  assert.deepEqual(fileHashes(runDir), before, 'the read route must not touch the link target')
})

test('the settings route answers an unreadable file as a read failure', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-corrupt-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true })
  const file = path.join(workspace, 'runs', '_run-settings.json')
  fs.writeFileSync(file, '{"v":1,"pace":"slow",', 'utf8')

  const result = await callRoute(settingsHandler(), {
    url: '/bizsim/run-settings?workspace=' + encodeURIComponent(workspace),
  })
  assert.equal(result.status, 400, JSON.stringify(result.body))
  assert.equal(result.body.code, 'settings-unreadable')
  assert.ok(!String(result.body.error).includes(file), 'the absolute settings path must not leak')
  assert.equal(fs.readFileSync(file, 'utf8'), '{"v":1,"pace":"slow",', 'the read must not rewrite the file')
})

test('the settings route refuses a symlinked runs', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-link-'))
  const workspace = path.join(root, 'project')
  const outside = path.join(root, 'outside')
  fs.mkdirSync(workspace)
  fs.mkdirSync(outside)
  fs.symlinkSync(outside, path.join(workspace, 'runs'), 'dir')

  const result = await callRoute(settingsHandler(), {
    method: 'POST',
    url: '/bizsim/run-settings',
    body: { workspace, settings: { pace: 'slow' } },
  })
  assert.equal(result.status, 400, JSON.stringify(result.body))
  assert.match(result.body.error ?? '', /symlinked runs/)
  assert.deepEqual(fs.readdirSync(outside), [], 'settings were written through the link')
})

test('the settings route treats DSH internal default workspace as unconfigured on GET while refusing POST', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-settings-defws-'))
  const defaultWs = path.join(tmpHome, 'workspaces', 'default')
  const profilesDir = path.join(tmpHome, 'profiles', 'bizsim')
  fs.mkdirSync(defaultWs, { recursive: true })
  fs.mkdirSync(profilesDir, { recursive: true })
  const prevHome = process.env.DSH_HOME
  const prevBsimHome = process.env.BSIM_HOME
  process.env.DSH_HOME = tmpHome
  delete process.env.BSIM_HOME
  try {
    const handler = settingsHandler()
    const getDef = await callRoute(handler, {
      url: '/bizsim/run-settings?workspace=' + encodeURIComponent(defaultWs),
    })
    assert.equal(getDef.status, 200, JSON.stringify(getDef.body))
    assert.equal(getDef.body.settings, null)
    assert.equal(getDef.body.code, 'dsh-default-workspace')

    const postDef = await callRoute(handler, {
      method: 'POST',
      url: '/bizsim/run-settings',
      body: { workspace: defaultWs, settings: { pace: 'fast' } },
    })
    assert.equal(postDef.status, 400, 'POST into DSH home must stay refused')

    const getProfiles = await callRoute(handler, {
      url: '/bizsim/run-settings?workspace=' + encodeURIComponent(profilesDir),
    })
    assert.equal(getProfiles.status, 400, 'non-workspaces DSH home paths must stay refused')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    if (prevBsimHome === undefined) delete process.env.BSIM_HOME
    else process.env.BSIM_HOME = prevBsimHome
    fs.rmSync(tmpHome, { recursive: true, force: true })
  }
})

// BUG-1048 regression
test('readCases surfaces corrupt DECISION.json and process distinguishes corrupt verdicts from reviewedNone', () => {
  const runDir = makeRun('case-corrupt-1048')
  const ws = path.dirname(path.dirname(runDir))
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{broken json')
  const [wsRow] = readCases([ws])
  const row = wsRow?.runs.find(r => r.slug === 'case-corrupt-1048')
  assert.ok(row?.error && /DECISION\.json/.test(row.error), `expected DECISION.json error, got ${String(row?.error)}`)

  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/finance.json'), '{bad json')
  const detail = buildProcessDetail(runDir, readState(runDir))
  const rev = detail.phases.find(p => p.id === 'reviewed')
  assert.equal(rev?.summary?.key, 'reviewedUnreadable')
})

test('readCases error keeps symlink containment paths portable', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const outside = path.join(os.tmpdir(), `bsim-r8-outside-${process.pid}.json`)
  fs.writeFileSync(outside, '{"items":[]}')
  try {
    const target = path.join(runDir, 'basis/basis.json')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.rmSync(target, { force: true })
    fs.symlinkSync(outside, target)
    const row = readCases([workspaceOf(runDir)])[0]?.runs[0]
    assert.ok(row?.error, 'the symlink containment error must be reported')
    assert.equal(row.error.includes(os.tmpdir()), false, `error leaks host path: ${row.error}`)
  } finally {
    fs.rmSync(outside, { force: true })
  }
})

test('readCases reports a corrupt research plan alongside the projection readErrors', () => {
  const runDir = freshRun({ type: 'decision_review' })
  fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'research/plan.json'), '{bad')
  const row = readCases([workspaceOf(runDir)])[0]?.runs[0]
  assert.ok(row?.error, 'a corrupt research plan must surface in the case row error')
  assert.match(row.error, /research\/plan\.json/)
  assert.ok(buildProjection(runDir).readErrors.some(error => error.includes('research/plan.json')))
})

