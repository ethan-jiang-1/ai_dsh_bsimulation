import { test } from 'vitest'
import { onTestFinished } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildProjection, isRunDir } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { basisCounts } from '../../../packages/bizsim-pack/src/cockpit/basis-counts.ts'
import { buildProcessDetail, type ProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { registerCockpitRoutes, type CockpitRouteRequest, type CockpitRouteResponse } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { deriveCaseSituation } from '../../../packages/bizsim-pack/src/client/contract/situation.ts'
import { mutateState, readState, simulationMethodOf } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { DECISION_OPTIONS, DECISION_PHASES } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { pendingHitl } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { ROOT, freshRun, initViaCli, reviewedViaCli, workspaceOf, writeFinal } from '../../helpers/run.ts'
import { fileHashes } from '../../helpers/hash.ts'
import { writeExhaustedCandidate } from './fixtures.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function reviewedRun() {
  return reviewedViaCli('quick_review')
}

test('the projection returns the v2 run, readiness, brief, ask, and FINAL', () => {
  const runDir = reviewedRun()
  writeFinal(runDir)
  const data = buildProjection(runDir)
  assert.equal(data.run.id, path.basename(runDir))
  assert.equal(data.run.type, 'quick_review')
  assert.equal(data.run.schema, 14)
  assert.equal(data.legacy, false)
  assert.equal(data.readiness.state, 'ready_with_gaps')
  assert.equal(data.readiness.completeness, 'complete')
  assert.equal(data.brief!.schema, 'decision-brief/1')
  assert.equal(data.brief!.call!.recommendation, 'no_go')
  assert.ok(data.brief!.ask!.options!.length >= 2)
  assert.equal(data.ask.hitl!.type, 'review_route')
  assert.equal(data.ask.recorded, null)
  assert.ok(data.process.steps.some(step => step.id === 'basis' && step.state === 'ran'))
  assert.equal(data.process.level, 'quick')
  assert.ok(data.process.gates.includes('brief'))
  assert.equal(data.audit.dids, 1)
  assert.ok(data.audit.sources >= 1)
  assert.deepEqual(data.final, { path: 'deliverables/FINAL.md', exists: true })
  assert.deepEqual(data.errors, [])
  assert.deepEqual(data.missing, [])
})

test('the projection writes nothing', () => {
  const runDir = reviewedRun()
  const before = fileHashes(runDir)
  buildProjection(runDir)
  buildProjection(runDir)
  assert.deepEqual(fileHashes(runDir), before)
})

test('a non-run directory is rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-not-run-'))
  assert.equal(isRunDir(dir), false)
  assert.throws(() => buildProjection(dir), /not a BizSim run bundle/)
  assert.equal(isRunDir(path.join(dir, 'missing')), false)
})

test('a v8 run is legacy with no brief and no readiness word', () => {
  const runDir = reviewedRun()
  mutateState(runDir, (state) => { state.run_schema_version = 8 })
  const data = buildProjection(runDir)
  assert.equal(data.legacy, true)
  assert.equal(data.readiness.state, 'legacy')
  assert.equal(data.brief, null)
  assert.equal(data.ask.question, null)
})

test('a v9 run without a brief is not_ready, never legacy', () => {
  const runDir = reviewedRun()
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'))
  const data = buildProjection(runDir)
  assert.equal(data.legacy, false)
  assert.equal(data.readiness.state, 'not_ready')
  assert.deepEqual(data.missing.map(item => item.field), ['brief'])
  assert.equal(data.brief, null)
})

test('a truncated brief degrades with errors, not a 500', () => {
  const runDir = reviewedRun()
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{"schema": "decision-brief/1",', 'utf8')
  const data = buildProjection(runDir)
  assert.equal(data.legacy, false)
  assert.equal(data.brief, null)
  assert.ok(data.errors.some(error => /assessment\/DECISION\.json/.test(error)))
})

test('the host routes return a projection, FINAL, and 404 for a non-run', () => {
  const runDir = reviewedRun()
  writeFinal(runDir)
  const routes = new Map<string, RouteHandler>()
  const ctx = { webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } }
  registerCockpitRoutes(ctx)
  assert.deepEqual([...routes.keys()], ['/bizsim/methods', '/bizsim/specimens', '/bizsim/projection', '/bizsim/final', '/bizsim/cases', '/bizsim/cases/new', '/bizsim/run-settings', '/bizsim/workspace', '/bizsim/workspace/default', '/bizsim/session/enter', '/bizsim/intake/import', '/bizsim/case/accept-pack'])

  const response = () => {
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    return { out, res: { writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers }, end: (body = '') => { out.body = body } } }
  }
  const ok = response()
  void routes.get('/bizsim/projection')!({ url: `/bizsim/projection?run=${encodeURIComponent(runDir)}` }, ok.res)
  assert.equal(ok.out.status, 200)
  assert.equal((JSON.parse(ok.out.body) as { run: { type: string } }).run.type, 'quick_review')

  const missing = response()
  void routes.get('/bizsim/projection')!({ url: '/bizsim/projection?run=%2Ftmp%2Fnope' }, missing.res)
  assert.equal(missing.out.status, 404)

  const final = response()
  void routes.get('/bizsim/final')!({ url: `/bizsim/final?run=${encodeURIComponent(runDir)}` }, final.res)
  assert.equal(final.out.status, 200)
  assert.match(final.out.body, /# FINAL/)
  assert.match(final.out.headers['Content-Type'] ?? '', /text\/markdown/)
})

test('/bizsim/final?format=clean renders clean modes from posture.output and falls back to raw FINAL.md cleanly', () => {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({
    webServer: {
      register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => {
        routes.set(route.path, route.handler)
        return () => {}
      },
    },
  })
  const callFinal = (query: string) => {
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    void routes.get('/bizsim/final')!(
      { url: `/bizsim/final?${query}` },
      {
        writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers },
        end: (body = '') => { out.body = body },
      },
    )
    return out
  }

  // Happy path with posture.output=board_memo and explicit mode override
  const runDir = initViaCli('decision_review')
  mutateState(runDir, (state) => {
    state.phase = 'closed'
    state.status = 'accepted_working_view'
    state.run_schema_version = 12
    state.language = 'zh'
  })
  fs.mkdirSync(path.join(runDir, 'frame'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), [
    '# GOAL',
    '',
    '## Run posture',
    '',
    '| field | value | source | note |',
    '|---|---|---|---|',
    '| family | underwriting | declared | test |',
    '| evidence | bp_only | declared | test |',
    '| output | board_memo | declared | test |',
    '',
  ].join('\n'))
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    items: [{ basis_id: 'B-001', status: 'usable' }, { basis_id: 'B-002', status: 'missing' }],
  }))
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify({
    schema: 'decision-brief/1',
    call: {
      recommendation: 'conditional_go',
      confidence: 'medium',
      confidence_reason: '两个条件满足',
      owner: 'board',
      clock: '2026-12-31',
      reversibility: 'two_way',
      review_date: '2026-12-31',
      trigger: 'stop_and_verify',
    },
    criteria: { used: ['risk'], risk_posture: 'balanced', opposite_branch: '分阶段' },
    crux: [{ id: 'K1', claim: '核心假设', why: '基于 B-001', status: 'verified', refs: ['B-001'], falsifier: '反例', owner: 'board', route: 'decision' }],
    change: [{ variable: '销量', current: 100, unit: 'units', period: 'monthly', threshold: '<= 80', effect: -10, effect_kind: 'delta', source: 'B-001' }],
    against: { dissent: [{ lens: 'cfo', claim: '谨慎扩张', what_would_resolve: '补齐现金流' }], red_team: [{ failure_mode: '跌破', kill_criterion: '停扩' }] },
    gaps: [{ gap: '缺周转金', impact: '资金不明', critical: true, owner: 'finance', route: 'evidence', route_kind: 'evidence', due: '2026-12-31' }],
    ask: { question: '是否先试点？', options: [{ label: '先试点', protocol_option: 'revise', consequence: '可控' }, { label: '直接上', protocol_option: 'adopt', consequence: '风险高' }], recommended: 0 },
    instrument: { inputs: 'B-001', analysis: 'what-if', panel: { nature: 'stress', confidence: 3, scale: '1-5' }, validation: { assessment: 'pass', candidate: 'not_run', conditions: [] }, not_done: '不含融资成本' },
    provenance: { as_of: '2026-12-26T00:00:00Z', decisions_recorded: ['DEC-001'], source_iteration: 0, source_basis_digest: 'b'.repeat(64), brief_digest: 'a'.repeat(64) },
  }, null, 2))
  const rawFinal = `# FINAL\n\n<!-- bizsim:brief:start -->\nbrief_digest: ${'a'.repeat(64)}\nconditional_go\n<!-- bizsim:brief:end -->\n`
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), rawFinal)

  const board = callFinal(`run=${encodeURIComponent(runDir)}&format=clean`)
  assert.equal(board.status, 200)
  assert.equal(board.headers['X-BizSim-Export-Format'], 'clean')
  assert.equal(board.headers['X-BizSim-Export-Mode'], 'board_memo')
  assert.match(board.body, /董事会备忘录/)
  assert.doesNotMatch(board.body, /<!--|-->|[a-f0-9]{64}|\bconditional_go\b|\bstop_and_verify\b|\(protocol:/i)

  const override = callFinal(`run=${encodeURIComponent(runDir)}&format=clean&mode=one_pager`)
  assert.equal(override.status, 200)
  assert.equal(override.headers['X-BizSim-Export-Mode'], 'one_pager')
  assert.match(override.body, /决策一页纸/)

  // Invalid format/mode rejected with 400
  assert.equal(callFinal(`run=${encodeURIComponent(runDir)}&format=bogus`).status, 400)
  assert.equal(callFinal(`run=${encodeURIComponent(runDir)}&format=clean&mode=bogus`).status, 400)
  assert.equal(callFinal(`run=${encodeURIComponent(runDir)}&format=clean&format=raw`).status, 400)
  assert.equal(callFinal(`run=${encodeURIComponent(runDir)}&format=clean&mode=one_pager&mode=board_memo`).status, 400)

  // Escaping basis symlink under format=clean fails closed with coded 400 and no host path leak
  const outsideBasis = path.join(path.dirname(runDir), `outside-basis-${process.pid}.json`)
  const origBasis = fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8')
  fs.writeFileSync(outsideBasis, origBasis, 'utf8')
  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  fs.symlinkSync(outsideBasis, path.join(runDir, 'basis/basis.json'))
  try {
    const escaped = callFinal(`run=${encodeURIComponent(runDir)}&format=clean`)
    assert.equal(escaped.status, 400)
    assert.equal(escaped.body.includes(outsideBasis), false)
    assert.equal((JSON.parse(escaped.body) as { code?: string }).code, 'symlink-final')
  } finally {
    fs.rmSync(path.join(runDir, 'basis/basis.json'), { force: true })
    fs.writeFileSync(path.join(runDir, 'basis/basis.json'), origBasis, 'utf8')
    fs.rmSync(outsideBasis, { force: true })
  }

  // Incomplete DECISION.json (not_ready) -> graceful fallback to raw FINAL.md
  const origDecision = fs.readFileSync(path.join(runDir, 'assessment/DECISION.json'), 'utf8')
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{}\n', 'utf8')
  const notReady = callFinal(`run=${encodeURIComponent(runDir)}&format=clean`)
  assert.equal(notReady.status, 200)
  assert.equal(notReady.headers['X-BizSim-Export-Format'], 'raw')
  assert.equal(notReady.headers['X-BizSim-Export-Fallback'], 'not-ready')
  assert.equal(notReady.body, rawFinal)
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), origDecision, 'utf8')

  // Missing basis.json -> graceful fallback to raw FINAL.md
  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  const noBasis = callFinal(`run=${encodeURIComponent(runDir)}&format=clean`)
  assert.equal(noBasis.status, 200)
  assert.equal(noBasis.headers['X-BizSim-Export-Format'], 'raw')
  assert.equal(noBasis.headers['X-BizSim-Export-Fallback'], 'missing-basis')
  assert.equal(noBasis.body, rawFinal)

  // Missing DECISION.json -> fallback to raw FINAL.md
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'))
  const noDecision = callFinal(`run=${encodeURIComponent(runDir)}&format=clean`)
  assert.equal(noDecision.status, 200)
  assert.equal(noDecision.headers['X-BizSim-Export-Format'], 'raw')
  assert.equal(noDecision.headers['X-BizSim-Export-Fallback'], 'missing-decision')
  assert.equal(noDecision.body, rawFinal)

  // Legacy schema < 9 -> fallback to raw FINAL.md
  mutateState(runDir, (state) => { state.run_schema_version = 8 })
  const legacy = callFinal(`run=${encodeURIComponent(runDir)}&format=clean`)
  assert.equal(legacy.status, 200)
  assert.equal(legacy.headers['X-BizSim-Export-Format'], 'raw')
  assert.equal(legacy.headers['X-BizSim-Export-Fallback'], 'schema-legacy')
  assert.equal(legacy.body, rawFinal)
})

test('an unreadable FINAL is a 400, not a rejected read route', () => {
  const runDir = reviewedRun()
  fs.mkdirSync(path.join(runDir, 'deliverables/FINAL.md'), { recursive: true })
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const out = { status: 0, body: '' }
  void routes.get('/bizsim/final')!({ url: `/bizsim/final?run=${encodeURIComponent(runDir)}` }, {
    writeHead: (status: number) => { out.status = status },
    end: (body = '') => { out.body = body ?? '' },
  })
  assert.equal(out.status, 400)
  assert.match((JSON.parse(out.body) as { error?: string }).error ?? '', /EISDIR|illegal operation|directory/i)
})

test('the projection names the next HITL by phase and degrades malformed sources', () => {
  const runDir = initViaCli('decision_review')
  assert.equal(buildProjection(runDir).ask.hitl!.type, 'frame_run')

  mutateState(runDir, (state) => { state.phase = 'framed' })
  assert.equal(buildProjection(runDir).ask.hitl, null, 'no HITL is due at framed')

  mutateState(runDir, (state) => { state.phase = 'basis' })
  assert.equal(buildProjection(runDir).ask.hitl!.type, 'basis_authorize', 'basis_authorize is due at basis')

  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  assert.equal(buildProjection(runDir).ask.hitl!.type, 'review_route')

  mutateState(runDir, (state) => { state.phase = 'validated' })
  assert.equal(buildProjection(runDir).ask.hitl!.type, 'candidate_disposition')

  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '{bad')
  const degraded = buildProjection(runDir)
  assert.match(degraded.errors.join('; '), /sources\.json/)
  assert.equal(isRunDir('relative/path'), false)
})

test('the host routes reject malformed cases requests and missing FINAL', async () => {
  const routes = new Map<string, RouteHandler>()
  const ctx = { webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } }
  const dispose = registerCockpitRoutes(ctx)
  const response = () => {
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    return { out, res: { writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers }, end: (body = '') => { out.body = body } } }
  }

  const get = response()
  await routes.get('/bizsim/cases')!({ method: 'GET', url: '/bizsim/cases' }, get.res)
  assert.equal(get.out.status, 405)

  const badJson = response()
  await routes.get('/bizsim/cases')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from('{bad') },
  }, badJson.res)
  assert.equal(badJson.out.status, 400)

  const notArray = response()
  await routes.get('/bizsim/cases')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ paths: 'nope' })) },
  }, notArray.res)
  assert.equal(notArray.out.status, 400)

  const tooMany = response()
  await routes.get('/bizsim/cases')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ paths: Array.from({ length: 51 }, (_, i) => `/tmp/${i}`) })) },
  }, tooMany.res)
  assert.equal(tooMany.out.status, 400)

  const empty = response()
  await routes.get('/bizsim/cases')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ paths: [] })) },
  }, empty.res)
  assert.equal(empty.out.status, 200)

  const runDir = freshRun()
  const final = response()
  void routes.get('/bizsim/final')!({ url: `/bizsim/final?run=${encodeURIComponent(runDir)}` }, final.res)
  assert.equal(final.out.status, 404)
  dispose()
})

test('the cases route reads a project workspace and the startup route resolves env/none', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cases-ws-'))
  onTestFinished(() =>{  fs.rmSync(base, { recursive: true, force: true }) })
  const ws = path.join(base, 'project')
  const run = path.join(ws, 'runs', 'case-a')
  fs.mkdirSync(run, { recursive: true })
  fs.writeFileSync(path.join(run, 'state.json'), JSON.stringify({ run_id: 'case-a', run_schema_version: 10 }))
  fs.writeFileSync(path.join(run, 'RUN_RECORD.md'), '# run\n')
  const routes = new Map<string, RouteHandler>()
  const dispose = registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const response = () => {
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    return { out, res: { writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers }, end: (body = '') => { out.body = body } } }
  }
  const post = response()
  await routes.get('/bizsim/cases')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ paths: [ws, run] })) },
  }, post.res)
  assert.equal(post.out.status, 200)
  const body = JSON.parse(post.out.body) as { cases: Array<{ isWorkspace?: boolean; legacyRun?: boolean; runs: Array<{ path?: string }> }> }
  assert.equal(body.cases[0]!.isWorkspace, true)
  assert.equal(body.cases[0]!.runs.length, 1)
  assert.equal(body.cases[0]!.runs[0]!.path, run)
  assert.equal(body.cases[1]!.isWorkspace, false)
  assert.equal(body.cases[1]!.legacyRun, true)

  const previousHome = process.env.BSIM_HOME
  const previousDshHome = process.env.DSH_HOME
  const previousWorkspace = process.env.BSIM_WORKSPACE
  const isolatedHome = path.join(base, 'home')
  fs.mkdirSync(isolatedHome, { recursive: true })
  try {
    process.env.DSH_HOME = isolatedHome
    delete process.env.BSIM_HOME
    process.env.BSIM_WORKSPACE = ws
    const env = response()
    void routes.get('/bizsim/workspace')!({ method: 'GET', url: '/bizsim/workspace' }, env.res)
    assert.equal(env.out.status, 200)
    assert.deepEqual(JSON.parse(env.out.body), { workspace: ws, source: 'env', exists: true, defaultWorkspaceName: 'default-bsim-workspace' })
    delete process.env.BSIM_WORKSPACE
    const none = response()
    void routes.get('/bizsim/workspace')!({ method: 'GET', url: '/bizsim/workspace' }, none.res)
    assert.deepEqual(JSON.parse(none.out.body), { workspace: null, source: null, exists: false, defaultWorkspaceName: 'default-bsim-workspace' })
  } finally {
    if (previousHome === undefined) delete process.env.BSIM_HOME; else process.env.BSIM_HOME = previousHome
    if (previousDshHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousDshHome
    if (previousWorkspace === undefined) delete process.env.BSIM_WORKSPACE; else process.env.BSIM_WORKSPACE = previousWorkspace
  }
  dispose()
})

test('the projection route returns 400 for a malformed run and 404 for no run', () => {
  const routes = new Map<string, RouteHandler>()
  const ctx = { webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } }
  registerCockpitRoutes(ctx)
  const response = () => {
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    return { out, res: { writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers }, end: (body = '') => { out.body = body } } }
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-bad-run-'))
  fs.writeFileSync(path.join(dir, 'state.json'), '{bad')
  fs.writeFileSync(path.join(dir, 'RUN_RECORD.md'), '# record\n')
  const broken = response()
  void routes.get('/bizsim/projection')!({ url: `/bizsim/projection?run=${encodeURIComponent(dir)}` }, broken.res)
  assert.equal(broken.out.status, 400)

  const noRun = response()
  void routes.get('/bizsim/final')!({ url: '/bizsim/final' }, noRun.res)
  assert.equal(noRun.out.status, 404)
})

test('the projection exposes the session link state', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const unlinked = buildProjection(runDir)
  assert.equal(unlinked.session, 'unlinked')
  mutateState(runDir, (state) => { state.session_id = 'session-link-0010' })
  assert.equal(buildProjection(runDir).session, 'linked')
})

test('a retry-exhausted case is projected as blocked, not as a pending H2', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (state) => {
    state.phase = 'validated'
    state.status = 'blocked'
    state.comparison_round = 3
  })
  // One confirmed member whose lanes record three failed PEV-C attempts.
  writeExhaustedCandidate(runDir)

  const projection = buildProjection(runDir)
  assert.equal(projection.ask.hitl!.type, 'blocked', 'an exhausted route must not offer an H2 card')
  assert.equal(projection.ask.hitl!.options, '')
  assert.match(projection.ask.hitl!.reason ?? '', /retry cap exhausted/)
  assert.ok(projection.process.refusals.some(line => /retry cap exhausted/.test(line)),
    `refusals must name the block, got ${JSON.stringify(projection.process.refusals)}`)
})

test('a workspace path resolves to its single run on the read routes', async () => {
  const { registerCockpitRoutes } = await import('../../../packages/bizsim-pack/src/cockpit/routes.ts')
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-readws-'))
  onTestFinished(() =>{  fs.rmSync(ws, { recursive: true, force: true }) })
  const run = path.join(ws, 'runs', 'case-a')
  fs.mkdirSync(run, { recursive: true })
  fs.writeFileSync(path.join(run, 'state.json'), JSON.stringify({ run_id: 'a', run_schema_version: 8 }))
  fs.writeFileSync(path.join(run, 'RUN_RECORD.md'), '# run\n')
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  let status = 0
  let body = ''
  const res = { writeHead: (code: number) => { status = code }, end: (payload = '') => { body = payload } }
  await routes.get('/bizsim/projection')!({ url: `/bizsim/projection?run=${encodeURIComponent(ws)}` }, res)
  // 404 means "not a run bundle": the workspace path itself is not one, so a
  // non-404 proves the route resolved the single run inside `runs/`.
  assert.notEqual(status, 404, body)
})

test('basisCounts rejects a non-array and counts every status bucket', () => {
  assert.equal(basisCounts(null), null)
  assert.deepEqual(basisCounts([
    { status: 'usable' },
    { status: 'conditional' },
    { status: 'missing' },
    { status: 'conflicting' },
    null,
  ]), { total: 5, usable: 1, conditional: 1, missing: 1, conflicting: 1 })
})


test('session/enter binds a live session to a run inside its workspace', async () => {
  const runDir = freshRun()
  const workspace = workspaceOf(runDir)
  const routes = new Map<string, RouteHandler>()
  let bound: { target: string; run: string } | null = null
  const agent = { session: { header: { cwd: workspace } } }
  const ctx = {
    webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } },
    get: (name: string) => {
      if (name === 'connection') return { admit: () => ({ peer: {} }) }
      if (name === 'agents') return { get: (id: string) => (id === 's1' ? agent : null) }
      if (name === 'workingDirectory') return { set: async (target: string, run: string) => { bound = { target, run }; return run } }
      return null
    },
  }
  registerCockpitRoutes(ctx)
  const out = { status: 0, body: '' }
  const res = { writeHead: (status: number) => { out.status = status }, end: (body = '') => { out.body = body } }
  await routes.get('/bizsim/session/enter')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ sessionId: 's1', run: runDir })) },
  }, res)
  assert.equal(out.status, 200)
  assert.equal((JSON.parse(out.body) as { run?: string }).run, runDir)
  assert.equal(bound!.target, agent)
  assert.equal(bound!.run, runDir)

  const refused = { status: 0, body: '' }
  await routes.get('/bizsim/session/enter')!({ method: 'GET' }, {
    writeHead: (status: number) => { refused.status = status },
    end: (body = '') => { refused.body = body },
  })
  assert.equal(refused.status, 405)
})

test('session/enter answers a foreign owner with 400 and binds nothing', async () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => { state.session_id = 'session-owner-0001' })
  const workspace = workspaceOf(runDir)
  const routes = new Map<string, RouteHandler>()
  let bound: { target: string; run: string } | string | null = null
  const second = { session: { header: { cwd: workspace } } }
  const ctx = {
    webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } },
    get: (name: string) => {
      if (name === 'connection') return { admit: () => ({ peer: {} }) }
      if (name === 'agents') return { get: (id: string) => (id === 'session-second-0002' ? second : null) }
      if (name === 'workingDirectory') return { set: async (_target: string, run: string) => { bound = run; return run } }
      return null
    },
  }
  registerCockpitRoutes(ctx)
  const out = { status: 0, body: '' }
  await routes.get('/bizsim/session/enter')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ sessionId: 'session-second-0002', run: runDir })) },
  }, {
    writeHead: (status: number) => { out.status = status },
    end: (body = '') => { out.body = body },
  })
  assert.equal(out.status, 400)
  assert.match((JSON.parse(out.body) as { error?: string }).error ?? '', /already linked to session-owner-0001/)
  assert.equal(bound, null, 'a refused bind must not change the working directory')
})

test('session/enter view mode points at a foreign-owned run without taking it', async () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => { state.session_id = 'session-owner-0001' })
  const workspace = workspaceOf(runDir)
  const routes = new Map<string, RouteHandler>()
  let bound: { target: string; run: string } | string | null = null
  const second = { session: { header: { cwd: workspace } } }
  const ctx = {
    webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } },
    get: (name: string) => {
      if (name === 'connection') return { admit: () => ({ peer: {} }) }
      if (name === 'agents') return { get: (id: string) => (id === 'session-second-0002' ? second : null) }
      if (name === 'workingDirectory') return { set: async (_target: string, run: string) => { bound = run; return run } }
      return null
    },
  }
  registerCockpitRoutes(ctx)
  const out = { status: 0, body: '' }
  await routes.get('/bizsim/session/enter')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ sessionId: 'session-second-0002', run: runDir, mode: 'view' })) },
  }, {
    writeHead: (status: number) => { out.status = status },
    end: (body = '') => { out.body = body },
  })
  assert.equal(out.status, 200)
  assert.equal((JSON.parse(out.body) as { run?: string }).run, runDir)
  assert.equal(bound, runDir, 'a view request still points the session at the run')
  assert.equal(readState(runDir).session_id, 'session-owner-0001', 'view mode never takes ownership')
})

test('session/enter retire mode archives blank run-bound viewers while sparing owners and active turns', async () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => { state.session_id = 'session-owner-0001' })
  const workspace = workspaceOf(runDir)
  const routes = new Map<string, RouteHandler>()
  const archived: string[] = []
  const records: Record<string, { header: { id: string; cwd: string }; events: Array<{ type: string; data: Record<string, unknown> }> }> = {
    'session-viewer-blank': {
      header: { id: 'session-viewer-blank', cwd: workspace },
      events: [{ type: 'working-directory/change', data: { cwd: runDir } }],
    },
    'session-owner-0001': {
      header: { id: 'session-owner-0001', cwd: workspace },
      events: [{ type: 'working-directory/change', data: { cwd: runDir } }],
    },
    'session-started': {
      header: { id: 'session-started', cwd: workspace },
      events: [{ type: 'turn/start', data: {} }, { type: 'working-directory/change', data: { cwd: runDir } }],
    },
  }
  const ctx = {
    webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } },
    get: (name: string) => {
      if (name === 'connection') return { admit: () => ({ peer: {} }) }
      if (name === 'workspaceRegistry') {
        return {
          list: () => [{ id: 'w1', path: workspace, sessionIds: Object.keys(records) }],
          archiveSession: async (id: string) => { archived.push(id) },
        }
      }
      if (name === 'sessionQuery') {
        return { observeSession: async (id: string) => records[id] }
      }
      return null
    },
  }
  registerCockpitRoutes(ctx)
  const out = { status: 0, body: '' }
  await routes.get('/bizsim/session/enter')!({
    method: 'POST',
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(JSON.stringify({
        mode: 'retire',
        workspace,
        candidates: ['session-viewer-blank', 'session-owner-0001', 'session-started'],
      }))
    },
  }, {
    writeHead: (status: number) => { out.status = status },
    end: (body = '') => { out.body = body },
  })
  assert.equal(out.status, 200)
  assert.deepEqual(JSON.parse(out.body), { run: null, retired: ['session-viewer-blank'] })
  assert.deepEqual(archived, ['session-viewer-blank'])
})

test('a candidate PEV-C lane appears in the projection and process detail', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (state) => {
    state.phase = 'validated'
    state.status = 'human_review_needed'
  })
  // The only lane the protocol, gates, and scaffold actually write for a
  // candidate; the old readers looked only at root pev/{a,c}.
  const lane = path.join(runDir, 'candidates/C1/pev/c/iter-1')
  fs.mkdirSync(lane, { recursive: true })
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), [
    '# VALIDATE',
    '',
    'validation_verdict: pass',
    '',
    '| id | severity | location | description |',
    '|---|---|---|---|',
    '| F-001 | MINOR | PLAN.md L3 | cite the source |',
    '',
  ].join('\n'), 'utf8')
  fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), [
    '| decision_id | type | node | option | candidate_id | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-001 | review_route | reviewed | candidates | none | user | confirmed | |',
    '| DEC-002 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
    '',
  ].join('\n'), 'utf8')

  const projection = buildProjection(runDir)
  assert.equal(projection.reliability.validation.state, 'pass')
  assert.equal(projection.reliability.validation.iteration, 'iter-1')
  const detail = buildProcessDetail(runDir, readState(runDir))
  assert.equal(detail.pev.iteration, 'iter-1')
  assert.equal(detail.pev.verdict, 'pass')
  assert.equal(detail.pev.findings.total, 1)
})

test('final refuses a symlink outside the case and non-GET methods', () => {
  const runDir = reviewedRun()
  writeFinal(runDir)
  const outside = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-final-')), 'secret.txt')
  fs.writeFileSync(outside, 'TOP-SECRET-OUTSIDE-THE-CASE')
  fs.rmSync(path.join(runDir, 'deliverables/FINAL.md'), { force: true })
  fs.symlinkSync(outside, path.join(runDir, 'deliverables/FINAL.md'))
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const response = () => {
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    return { out, res: { writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers }, end: (body = '') => { out.body = body ?? '' } } }
  }
  const url = `/bizsim/final?run=${encodeURIComponent(runDir)}`
  const got = response()
  void routes.get('/bizsim/final')!({ url, method: 'GET' }, got.res)
  assert.notEqual(got.out.status, 200, 'a symlinked FINAL was served')
  assert.doesNotMatch(got.out.body, /TOP-SECRET/)
  const posted = response()
  void routes.get('/bizsim/final')!({ url, method: 'POST' }, posted.res)
  assert.equal(posted.out.status, 405)
  const headed = response()
  void routes.get('/bizsim/final')!({ url, method: 'HEAD' }, headed.res)
  assert.equal(headed.out.status, 405)
})

test('final refuses a symlinked deliverables parent directory', () => {
  const runDir = reviewedRun()
  writeFinal(runDir)
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-final-parent-'))
  fs.writeFileSync(path.join(outside, 'FINAL.md'), 'OUTSIDE-SECRET-THROUGH-PARENT')
  fs.rmSync(path.join(runDir, 'deliverables'), { recursive: true, force: true })
  fs.symlinkSync(outside, path.join(runDir, 'deliverables'))
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const response = () => {
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    return { out, res: { writeHead: (status: number, headers: Record<string, string> = {}) => { out.status = status; out.headers = headers }, end: (body = '') => { out.body = body ?? '' } } }
  }
  const got = response()
  void routes.get('/bizsim/final')!({ url: `/bizsim/final?run=${encodeURIComponent(runDir)}`, method: 'GET' }, got.res)
  assert.notEqual(got.out.status, 200, 'a symlinked deliverables parent was served')
  assert.doesNotMatch(got.out.body, /OUTSIDE-SECRET/)
  assert.equal((JSON.parse(got.out.body) as { code?: string }).code, 'symlink-final')
})

test('the pending HITL derives from the ledger decision phases and options', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const state = readState(runDir)

  // Every HITL decision type the projection can name must be recorded at the
  // ledger's phase and offer exactly the ledger's options — no private copy.
  for (const type of Object.keys(DECISION_PHASES)) {
    assert.ok(DECISION_OPTIONS[type], `${type} has no options in the ledger`)
  }
  // The basis authorize is due at `basis`, not `framed`; candidate selection is
  // due at `reviewed` after a candidates review route.
  mutateState(runDir, (next) => { next.phase = 'basis' })
  const basis = pendingHitl(runDir, readState(runDir))
  assert.equal(basis!.type, 'basis_authorize')
  assert.equal(basis!.options, DECISION_OPTIONS.basis_authorize!.join('|'))
  assert.ok(DECISION_PHASES.basis_authorize!.includes(basis!.phase))

  mutateState(runDir, (next) => { next.phase = 'reviewed' })
  // A candidates review route makes candidate_selection the next HITL.
  fs.appendFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    '| DEC-001 | review_route | reviewed | candidates | none | user | confirmed | |\n',
    'utf8',
  )
  const selection = pendingHitl(runDir, readState(runDir))
  assert.equal(selection!.type, 'candidate_selection')
  assert.equal(selection!.options, DECISION_OPTIONS.candidate_selection!.join('|'))
  assert.ok(DECISION_PHASES.candidate_selection!.includes(selection!.phase))
  assert.equal(state.run_id, readState(runDir).run_id)
})

test('process and brief agree with the final route on a symlinked FINAL', () => {
  const runDir = reviewedRun()
  writeFinal(runDir)
  mutateState(runDir, (next) => { next.phase = 'closed'; next.status = 'closed_unpublished' })
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const call = (handler: RouteHandler, url: string) => {
    const out = { status: 0, body: '' }
    void handler({ url }, { writeHead: (status: number) => { out.status = status }, end: (body = '') => { out.body = body ?? '' } })
    return out
  }
  const closed = (detail: ProcessDetail) => detail.phases.find(phase => phase.id === 'closed')!.summary!.key

  assert.equal(buildProjection(runDir).final.exists, true, 'the fixture must start with a regular FINAL')
  assert.equal(closed(buildProcessDetail(runDir, readState(runDir))), 'closedDelivered')

  const outside = path.join(path.dirname(runDir), 'outside-deliverables')
  fs.renameSync(path.join(runDir, 'deliverables'), outside)
  fs.symlinkSync(outside, path.join(runDir, 'deliverables'), 'dir')

  const response = call(routes.get('/bizsim/final')!, `/bizsim/final?run=${encodeURIComponent(runDir)}`)
  assert.equal(response.status, 400)
  assert.equal((JSON.parse(response.body) as { code?: string }).code, 'symlink-final')

  const projection = buildProjection(runDir)
  assert.equal(projection.final.exists, false, 'the page must not claim an outside FINAL')
  assert.ok(projection.errors.some(error => /G18/.test(error)), projection.errors.join('; '))

  assert.equal(closed(buildProcessDetail(runDir, readState(runDir))), 'closedPending', 'a symlinked FINAL is not delivered')
})

test('the FINAL consumers agree on an in-case symlink', () => {
  const runDir = reviewedRun()
  writeFinal(runDir)
  mutateState(runDir, (next) => { next.phase = 'closed'; next.status = 'closed_unpublished' })
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({ connection: { admit: () => ({ peer: {} }) }, webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } } })
  const file = path.join(runDir, 'deliverables/FINAL.md')
  const copy = path.join(runDir, 'deliverables/FINAL-real.md')
  fs.copyFileSync(file, copy)
  fs.rmSync(file)
  fs.symlinkSync(copy, file)

  const out = { status: 0, body: '' }
  void routes.get('/bizsim/final')!({ url: `/bizsim/final?run=${encodeURIComponent(runDir)}` }, {
    writeHead: (status: number) => { out.status = status },
    end: (body = '') => { out.body = body ?? '' },
  })
  assert.equal(out.status, 400, out.body)
  assert.equal((JSON.parse(out.body) as { code?: string }).code, 'symlink-final')

  const projection = buildProjection(runDir)
  assert.equal(projection.final.exists, false, 'an in-case symlink is still not a deliverable')
  assert.ok(projection.errors.some(error => /G18/.test(error)), projection.errors.join('; '))
  const closed = buildProcessDetail(runDir, readState(runDir)).phases.find(phase => phase.id === 'closed')
  assert.equal(closed!.summary!.key, 'closedPending')
})

test('projection does not render a symlinked brief outside the case', () => {
  const runDir = reviewedRun()
  writeFinal(runDir)
  const before = buildProjection(runDir)
  assert.ok(before.brief, 'the fixture must start with a brief')

  const file = path.join(runDir, 'assessment/DECISION.json')
  const outside = path.join(path.dirname(runDir), 'outside-brief.json')
  fs.renameSync(file, outside)
  fs.symlinkSync(outside, file)

  const after = buildProjection(runDir)
  assert.equal(after.brief, null, 'the projection rendered a brief read through a symlink')
  assert.equal(after.readiness.completeness, 'unreadable:brief')
  assert.ok(after.errors.some(error => /G18/.test(error)), after.errors.join('; '))
})

test('session-scoped projection reads an empty 200 no-run projection for an unbound session in a single-run workspace', () => {
  const runDir = reviewedRun()
  mutateState(runDir, (state) => { state.session_id = 'session-old-0001' })
  const workspace = workspaceOf(runDir)
  const routes = new Map<string, RouteHandler>()
  let effectiveDir: string | null = null
  const freshAgent = { session: { header: { id: 'session-fresh-0002', cwd: workspace } } }
  const oldAgent = { session: { header: { id: 'session-old-0001', cwd: workspace } } }
  const ctx = {
    webServer: { register: (route: { kind?: 'exact' | 'prefix'; path: string; handler: RouteHandler }) => { routes.set(route.path, route.handler); return () => {} } },
    get: (name: string) => {
      if (name === 'connection') return { admit: () => ({ peer: {} }) }
      if (name === 'agents') return { get: (id: string) => (id === 'session-fresh-0002' ? freshAgent : id === 'session-old-0001' ? oldAgent : null) }
      if (name === 'workingDirectory') return { get: () => effectiveDir }
      return null
    },
  }
  registerCockpitRoutes(ctx)
  const call = (url: string) => {
    const out = { status: 0, body: '' }
    void routes.get('/bizsim/projection')!({ url }, { writeHead: (status: number) => { out.status = status }, end: (body = '') => { out.body = body ?? '' } })
    return out
  }
  const unbound = call('/bizsim/projection?session=session-fresh-0002')
  assert.equal(unbound.status, 200)
  assert.equal((JSON.parse(unbound.body) as { code?: string }).code, 'no-run')
  assert.equal((JSON.parse(unbound.body) as { run?: unknown }).run, null, 'an unbound session must not project the unrelated single run')

  const owner = call('/bizsim/projection?session=session-old-0001')
  assert.equal(owner.status, 200)

  effectiveDir = runDir
  const bound = call('/bizsim/projection?session=session-fresh-0002')
  assert.equal(bound.status, 200)
})

test('consistency probe exits 1 with failing === 1 on tests/fixtures/consistency-known-bad', () => {
  const res = spawnSync(
    process.execPath,
    [
      '--import',
      'tsx/esm',
      path.join(ROOT, 'probes/e2e/consistency.ts'),
      '--workspace',
      path.join(ROOT, 'tests/fixtures/consistency-known-bad'),
      '--json',
    ],
    { encoding: 'utf8' },
  )
  assert.equal(res.status, 1, `probe must exit 1 on known-bad workspace; stderr=${res.stderr}`)
  const report = JSON.parse(res.stdout) as { cases: Array<{ name: string; problems: string[] }>; failing: number }
  assert.equal(report.cases.length, 3)
  assert.equal(report.failing, 1)
  const byName = Object.fromEntries(report.cases.map(item => [item.name, item]))
  assert.deepEqual(byName['case-clean']!.problems, [])
  assert.deepEqual(byName['case-superseded']!.problems, [])
  assert.ok(byName['case-bad']!.problems.length > 0)
})

test('UX v8 (3/3): buildProjection exposes read-only run.question and run.phase without mutating files', () => {
  const runDir = reviewedRun()
  fs.writeFileSync(
    path.join(runDir, 'RUN.md'),
    '# RUN\n\n## Decision question\n\nShould we pilot 3 East China specialty coffee stores first?\n',
    'utf8',
  )
  const before = fileHashes(runDir)
  const data = buildProjection(runDir)
  assert.equal(data.run.phase, 'reviewed')
  assert.equal(data.run.question, 'Should we pilot 3 East China specialty coffee stores first?')
  assert.deepEqual(fileHashes(runDir), before, 'reading run.question/phase must stay strictly read-only')

  fs.writeFileSync(path.join(runDir, 'RUN.md'), '# RUN\n\n(empty)\n', 'utf8')
  const withoutQuestion = buildProjection(runDir)
  assert.equal(withoutQuestion.run.question, null)
  assert.equal(withoutQuestion.run.phase, 'reviewed')
})

test('legacy run without run_schema_version keeps a compatible pack projection and can act', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))
  const recordFile = path.join(runDir, 'RUN_RECORD.md')
  fs.writeFileSync(
    recordFile,
    fs.readFileSync(recordFile, 'utf8').replace(/^\| run_schema_version \|.*\|\n/m, ''),
    'utf8',
  )
  const projection = buildProjection(runDir)
  assert.equal(projection.legacy, true)
  assert.notEqual(projection.pack_compat.status, 'incompatible')
  assert.equal(projection.blockers.some(blocker => blocker.kind === 'pack_compat'), false)
  const situation = deriveCaseSituation({ projection: projection })
  assert.notEqual(situation.fault, 'pack_drift')
})

test('buildProjection surfaces malformed non-array basis, sources and research fields', () => {
  for (const [rel, body] of [
    ['basis/basis.json', JSON.stringify({ items: 'CORRUPT_STRING' })],
    ['basis/sources.json', JSON.stringify({ sources: 'CORRUPT_STRING' })],
    ['research/plan.json', JSON.stringify({ urls: 'CORRUPT_STRING', status: 'approved' })],
  ] as const) {
    const runDir = freshRun({ type: 'decision_review' })
    fs.mkdirSync(path.dirname(path.join(runDir, rel)), { recursive: true })
    fs.writeFileSync(path.join(runDir, rel), body)
    const projection = buildProjection(runDir)
    assert.ok(
      projection.errors.some(error => error.includes(rel)),
      `${rel} malformed shape must be an error, got ${JSON.stringify(projection.errors)}`,
    )
  }
})

test('buildProjection reports the legacy what-if simulation method', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  state.run_schema_version = 11
  delete state.simulation
  fs.writeFileSync(file, JSON.stringify(state, null, 2))
  const parsed = readState(runDir)
  const method = simulationMethodOf(parsed)
  const projection = buildProjection(runDir)
  assert.equal(projection.simulation.method, method.method)
  assert.equal(projection.simulation.method_version, method.method_version)
  assert.equal(projection.simulation.method, 'what-if')
})


