import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  registerCockpitRoutes,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { runGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { crossCheckBrief } from '../../../packages/bizsim-pack/src/lib/brief-crosscheck.ts'
import { readBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'
import { runWhatIfCalc } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import { packRoot } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { readState, RUN_SCHEMA_VERSION } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { isCausalWhatIfStudioPayload } from '../../../packages/bizsim-pack/src/shared/methods/what-if-causal.ts'
import { isRecord } from '../../../packages/bizsim-pack/src/lib/value.ts'
import { ROOT, tempDir } from '../../helpers/paths.ts'

const SPECIMEN_GATES = [
  'structure', 'record', 'frame', 'basis', 'sources', 'authorize',
  'scenario', 'assessment', 'brief', 'panel', 'pev', 'plan', 'review', 'final',
] as const

const SPECIMEN_DIR = path.join(ROOT, 'packages/bizsim-pack/specimens/bp-chain-expansion')

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function mountRoutes(options?: { specimensRoot?: string; agents?: { get: (id: string) => unknown } }) {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes(
    {
      connection: { admit: () => ({ peer: {} }) },
      ...(options?.agents ? { get: (key: string) => (key === 'agents' ? options.agents : undefined) } : {}),
      webServer: {
        register: (spec) => {
          routes.set(spec.path, spec.handler)
          return () => {}
        },
      },
    },
    options?.specimensRoot ? { specimensRoot: options.specimensRoot } : undefined,
  )
  const call = async (
    routePath: string,
    url: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<{ status: number; body: string; json: Record<string, unknown> | null }> => {
    const handler = routes.get(routePath)
    assert.ok(handler, `route ${routePath} must be registered`)
    const payload = init.body !== undefined ? JSON.stringify(init.body) : undefined
    const req: CockpitRouteRequest = {
      method: init.method ?? 'GET',
      url,
      ...(payload !== undefined
        ? {
          [Symbol.asyncIterator]: async function* () {
            yield Buffer.from(payload, 'utf8')
          },
        }
        : {}),
    }
    const out = { status: 0, body: '' }
    await handler(req, {
      writeHead: (status) => { out.status = status },
      end: (chunk) => { out.body = chunk ?? '' },
    })
    let json: Record<string, unknown> | null = null
    try {
      const parsed: unknown = JSON.parse(out.body)
      if (isRecord(parsed)) json = parsed
    } catch {
      json = null
    }
    return { status: out.status, body: out.body, json }
  }
  return { routes, call }
}

test('bundled bp-chain-expansion specimen passes all 14 content/protocol gates and matches bsim calc', () => {
  assert.equal(fs.existsSync(SPECIMEN_DIR), true, 'packages/bizsim-pack/specimens/bp-chain-expansion must exist')
  const gateResult = runGates(SPECIMEN_DIR, SPECIMEN_GATES)
  assert.equal(gateResult.ok, true, `specimen failed gates:\n${gateResult.errors.join('\n')}`)
  assert.equal(readState(SPECIMEN_DIR).run_schema_version, RUN_SCHEMA_VERSION, 'bp-chain-expansion must track current RUN_SCHEMA_VERSION')

  const calc = runWhatIfCalc(SPECIMEN_DIR, { write: false })
  const byId = new Map(calc.outputs.map(row => [row.metric_id, row.value]))
  assert.equal(byId.get('min_cash'), -204600)
  assert.equal(byId.get('ending_cash_24m'), 6327200)
  assert.equal(byId.get('payback_months'), 19)
})

test('existing projection and final routes serve bp-chain-expansion read-only with redacted path and zero Cases registration', async () => {
  const { routes, call } = mountRoutes()
  assert.equal(routes.size, 12, 'cockpit registers 12 routes including /bizsim/methods and /bizsim/specimens')

  const proj = await call('/bizsim/projection', '/bizsim/projection?specimen=bp-chain-expansion')
  assert.equal(proj.status, 200, proj.body)
  assert.ok(proj.json)
  assert.equal((proj.json.run as Record<string, unknown>).path, 'specimen:bp-chain-expansion')
  assert.doesNotMatch(proj.body, new RegExp(SPECIMEN_DIR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.deepEqual(proj.json.specimen, { id: 'bp-chain-expansion', readonly: true })
  assert.equal((proj.json.pack_compat as Record<string, unknown>).status, 'matched')
  assert.deepEqual(proj.json.errors, [])
  assert.deepEqual(proj.json.readErrors, [])

  const studio = await call('/bizsim/projection', '/bizsim/projection?specimen=bp-chain-expansion&detail=studio')
  assert.equal(studio.status, 200, studio.body)
  assert.ok(studio.json)
  assert.equal(studio.json.schema, 'bizsim-studio/1')
  assert.deepEqual(studio.json.errors, [])
  const model = studio.json.model as {
    derived: unknown[]
    causal?: { summaries?: Record<string, number | null>; scenarios?: Array<{ id: string }> }
  }
  assert.equal(model.derived.length, 3)
  assert.equal(isCausalWhatIfStudioPayload(model.causal), true)
  assert.deepEqual(model.causal?.summaries, {
    min_cash: -204600,
    ending_cash_24m: 6327200,
    payback_months: 19,
  })
  assert.deepEqual(
    (model.causal?.scenarios ?? []).map(s => s.id),
    ['base', 'staged_pilot'],
    'bp-chain-expansion must expose causal scenarios[] presets',
  )
  assert.deepEqual(studio.json.conditional_refs, ['B-05', 'B-09'])
  const verdicts = studio.json.verdicts as Array<{ lens: string; verdict: string; subagent_session_id?: string | null }>
  assert.deepEqual(
    verdicts.map(v => `${v.lens}:${v.verdict}`).sort(),
    ['cfo:oppose', 'cmo:support', 'ops:conditional'],
  )
  assert.ok(verdicts.every(v => v.subagent_session_id === null), 'offline specimen verdicts must keep subagent_session_id: null')
  const posture = studio.json.posture as { present: boolean; family: string; evidence: string; output: string }
  assert.equal(posture.present, true)
  assert.equal(posture.family, 'scenario-planning')
  assert.equal(posture.evidence, 'bp_only')
  assert.equal(posture.output, 'brief')

  // Verify cross-check link parity on bp-chain-expansion brief using the specimen's own state (no synthetic override).
  const loadedBrief = readBrief(SPECIMEN_DIR)
  assert.ok(loadedBrief.brief)
  assert.deepEqual(
    (loadedBrief.brief.gaps ?? []).map(g => g.basis_ref),
    ['B-10', 'B-11'],
  )
  assert.deepEqual(
    (loadedBrief.brief.change ?? []).map(c => c.metric_id),
    ['min_cash', 'success_rate', 'mature_rev_per_store'],
  )
  const specimenState = readState(SPECIMEN_DIR)
  assert.equal(specimenState.run_schema_version, RUN_SCHEMA_VERSION)
  const crossCheck = crossCheckBrief(SPECIMEN_DIR, loadedBrief.brief, specimenState)
  assert.equal(crossCheck.ok, true, `bp-chain-expansion must pass crossCheckBrief: ${crossCheck.errors.join('; ')}`)

  const proc = await call('/bizsim/projection', '/bizsim/projection?specimen=bp-chain-expansion&detail=process')
  assert.equal(proc.status, 200, proc.body)

  const fin = await call('/bizsim/final', '/bizsim/final?specimen=bp-chain-expansion')
  assert.equal(fin.status, 200, fin.body)
  assert.match(fin.body, /Decision brief/)

  const cleanFin = await call('/bizsim/final', '/bizsim/final?specimen=bp-chain-expansion&format=clean')
  assert.equal(cleanFin.status, 200, cleanFin.body)
  assert.doesNotMatch(cleanFin.body, /<!--|-->|[a-f0-9]{64}|\bconditional_go\b|\btwo_way\b|\(protocol:/i)
  assert.match(cleanFin.body, /决策一页纸/)
  assert.match(cleanFin.body, /有条件进入/)
  assert.match(cleanFin.body, /确定性公式重算/)
  assert.match(cleanFin.body, /3 席独立评审/)
  assert.match(cleanFin.body, /2 项显式缺失/)
  assert.match(cleanFin.body, /推演边界/)

  const boardFin = await call('/bizsim/final', '/bizsim/final?specimen=bp-chain-expansion&format=clean&mode=board_memo')
  assert.equal(boardFin.status, 200, boardFin.body)
  assert.match(boardFin.body, /董事会备忘录/)
  assert.doesNotMatch(boardFin.body, /<!--|-->|[a-f0-9]{64}|\bconditional_go\b|\(protocol:/i)

  const fullFin = await call('/bizsim/final', '/bizsim/final?specimen=bp-chain-expansion&format=clean&mode=full_pack')
  assert.equal(fullFin.status, 200, fullFin.body)
  assert.match(fullFin.body, /决策包/)
  assert.doesNotMatch(fullFin.body, /<!--|-->|[a-f0-9]{64}|\bconditional_go\b|\(protocol:/i)

  const postProj = await call('/bizsim/projection', '/bizsim/projection?specimen=bp-chain-expansion', { method: 'POST' })
  assert.equal(postProj.status, 405)
  const postFin = await call('/bizsim/final', '/bizsim/final?specimen=bp-chain-expansion', { method: 'POST' })
  assert.equal(postFin.status, 405)

  // R-045: user workspace Cases list never includes bundled specimens.
  const ws = tempDir('bsim-specimen-ws-')
  const cases = await call('/bizsim/cases', '/bizsim/cases', { method: 'POST', body: { paths: [ws] } })
  assert.equal(cases.status, 200)
  assert.doesNotMatch(cases.body, /bp-chain-expansion/)

  // Write route refuses paths inside packRoot().
  const accept = await call('/bizsim/case/accept-pack', '/bizsim/case/accept-pack', {
    method: 'POST',
    body: { run: path.join(packRoot(), 'specimens/bp-chain-expansion') },
  })
  assert.equal(accept.status, 400)
  assert.equal(accept.json?.code, 'protected-root')
})

test('specimen routes fail closed on traversal, bad slug, combined params, symlinks, escaping FINAL, and corruption', async () => {
  const { call: liveCall } = mountRoutes()
  for (const bad of ['../scaffold', 'bp-chain-expansion/../../etc', '/etc/passwd', 'a\0b', '', 'Bp_Chain', 'has space']) {
    const res = await liveCall('/bizsim/projection', `/bizsim/projection?specimen=${encodeURIComponent(bad)}`)
    assert.equal(res.status, 400, `expected 400 for specimen=${JSON.stringify(bad)}, got ${res.status}: ${res.body}`)
    assert.equal(res.json?.code, 'invalid-specimen')
  }
  const missing = await liveCall('/bizsim/projection', '/bizsim/projection?specimen=nope-missing')
  assert.equal(missing.status, 404)
  assert.equal(missing.json?.code, 'specimen-not-found')

  const withRun = await liveCall('/bizsim/projection', '/bizsim/projection?specimen=bp-chain-expansion&run=/tmp/x')
  assert.equal(withRun.status, 400)
  assert.equal(withRun.json?.code, 'invalid-specimen')
  const withSession = await liveCall('/bizsim/final', '/bizsim/final?specimen=bp-chain-expansion&session=session-1')
  assert.equal(withSession.status, 400)
  assert.equal(withSession.json?.code, 'invalid-specimen')

  // Adversarial isolated specimensRoot fixtures:
  const base = tempDir('bsim-specimen-adv-')
  const outsideFile = path.join(base, 'secret.md')
  fs.writeFileSync(outsideFile, '# SECRET\n', 'utf8')

  const assertNoPathOrErrno = (res: { body: string }, label: string): void => {
    assert.equal(res.body.includes(base), false, `${label} must not leak temp root: ${res.body}`)
    assert.equal(res.body.includes(packRoot()), false, `${label} must not leak pack root: ${res.body}`)
    assert.doesNotMatch(res.body, /\bE[A-Z]{2,}\b/, `${label} must not leak OS errno: ${res.body}`)
  }

  // Duplicate specimen param refused
  const dup = await liveCall('/bizsim/projection', '/bizsim/projection?specimen=bp-chain-expansion&specimen=other')
  assert.equal(dup.status, 400)
  assert.equal(dup.json?.code, 'invalid-specimen')
  assertNoPathOrErrno(dup, 'dup')

  // Combined specimen+session must never invoke host agent/session lookup
  let agentLookupCalls = 0
  const spyRoutes = mountRoutes({
    agents: {
      get: () => {
        agentLookupCalls += 1
        throw new Error('agents.get must not be called for specimen queries')
      },
    },
  })
  const spyRes = await spyRoutes.call('/bizsim/projection', '/bizsim/projection?specimen=bp-chain-expansion&session=session-1')
  assert.equal(spyRes.status, 400)
  assert.equal(spyRes.json?.code, 'invalid-specimen')
  assert.equal(agentLookupCalls, 0, 'bindRoute must bypass session resolution when specimen param is present')

  // 1. Symlinked specimens root
  const realRoot = path.join(base, 'real-specimens')
  fs.cpSync(path.dirname(SPECIMEN_DIR), realRoot, { recursive: true })
  const symRoot = path.join(base, 'sym-specimens')
  fs.symlinkSync(realRoot, symRoot)
  const symRootRes = await mountRoutes({ specimensRoot: symRoot }).call(
    '/bizsim/projection',
    '/bizsim/projection?specimen=bp-chain-expansion',
  )
  assert.equal(symRootRes.status, 400)
  assert.equal(symRootRes.json?.code, 'symlink-specimen')
  assertNoPathOrErrno(symRootRes, 'symRoot')

  // 2. Symlinked specimen leaf escaping root
  const advRoot = path.join(base, 'adv-specimens')
  fs.mkdirSync(advRoot, { recursive: true })
  fs.symlinkSync(SPECIMEN_DIR, path.join(advRoot, 'escaped'))
  const symLeafRes = await mountRoutes({ specimensRoot: advRoot }).call(
    '/bizsim/projection',
    '/bizsim/projection?specimen=escaped',
  )
  assert.equal(symLeafRes.status, 400)
  assert.equal(symLeafRes.json?.code, 'symlink-specimen')
  assertNoPathOrErrno(symLeafRes, 'symLeaf')

  // 3. Escaping symlink inside specimen (deliverables/FINAL.md)
  const badFinalDir = path.join(advRoot, 'bad-final')
  fs.cpSync(SPECIMEN_DIR, badFinalDir, { recursive: true })
  fs.unlinkSync(path.join(badFinalDir, 'deliverables/FINAL.md'))
  fs.symlinkSync(outsideFile, path.join(badFinalDir, 'deliverables/FINAL.md'))
  const badFinalRoutes = mountRoutes({ specimensRoot: advRoot })
  const badFinalProj = await badFinalRoutes.call('/bizsim/projection', '/bizsim/projection?specimen=bad-final')
  assert.equal(badFinalProj.status, 400)
  assert.equal(badFinalProj.json?.code, 'invalid-specimen')
  assertNoPathOrErrno(badFinalProj, 'badFinalProj')
  assert.doesNotMatch(badFinalProj.body, /refusing to copy/i)
  const badFinalRoute = await badFinalRoutes.call('/bizsim/final', '/bizsim/final?specimen=bad-final')
  assert.equal(badFinalRoute.status, 400)
  assertNoPathOrErrno(badFinalRoute, 'badFinalRoute')

  // 4. Tampered scenarios/model.json causal summary output
  const tamperedDir = path.join(advRoot, 'tampered')
  fs.cpSync(SPECIMEN_DIR, tamperedDir, { recursive: true })
  const modelPath = path.join(tamperedDir, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as { computed: { summaries: Record<string, number> } }
  model.computed.summaries.min_cash = 999999
  fs.writeFileSync(modelPath, `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  const tamperedRes = await mountRoutes({ specimensRoot: advRoot }).call(
    '/bizsim/projection',
    '/bizsim/projection?specimen=tampered',
  )
  assert.equal(tamperedRes.status, 400)
  assert.equal(tamperedRes.json?.code, 'invalid-specimen')
  assertNoPathOrErrno(tamperedRes, 'tampered')

  // 5. Specimen with non-null session_id refused
  const withSessDir = path.join(advRoot, 'with-session')
  fs.cpSync(SPECIMEN_DIR, withSessDir, { recursive: true })
  const statePath = path.join(withSessDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as { session_id: string | null }
  state.session_id = 'session-leak'
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const sessRes = await mountRoutes({ specimensRoot: advRoot }).call(
    '/bizsim/projection',
    '/bizsim/projection?specimen=with-session',
  )
  assert.equal(sessRes.status, 400)
  assert.equal(sessRes.json?.code, 'invalid-specimen')
  assertNoPathOrErrno(sessRes, 'withSession')

  // 6. Corrupt state.json refused without host path or errno leak
  const badStateDir = path.join(advRoot, 'bad-state')
  fs.cpSync(SPECIMEN_DIR, badStateDir, { recursive: true })
  fs.writeFileSync(path.join(badStateDir, 'state.json'), '{not-json', 'utf8')
  const badStateRes = await mountRoutes({ specimensRoot: advRoot }).call(
    '/bizsim/projection',
    '/bizsim/projection?specimen=bad-state',
  )
  assert.equal(badStateRes.status, 400)
  assert.equal(badStateRes.json?.code, 'invalid-specimen')
  assertNoPathOrErrno(badStateRes, 'badState')

  // 7. Invalid causal model (empty nodes[]) fails closed on both brief and studio
  const badDriversDir = path.join(advRoot, 'bad-drivers')
  fs.cpSync(SPECIMEN_DIR, badDriversDir, { recursive: true })
  const badDriversPath = path.join(badDriversDir, 'scenarios/model.json')
  const badDriversModel = JSON.parse(fs.readFileSync(badDriversPath, 'utf8')) as { nodes: unknown[] }
  badDriversModel.nodes = []
  fs.writeFileSync(badDriversPath, `${JSON.stringify(badDriversModel, null, 2)}\n`, 'utf8')
  const badDriversRoutes = mountRoutes({ specimensRoot: advRoot })
  const badDriversBrief = await badDriversRoutes.call('/bizsim/projection', '/bizsim/projection?specimen=bad-drivers')
  assert.equal(badDriversBrief.status, 400)
  assert.equal(badDriversBrief.json?.code, 'invalid-specimen')
  assertNoPathOrErrno(badDriversBrief, 'badDriversBrief')
  const badDriversStudio = await badDriversRoutes.call('/bizsim/projection', '/bizsim/projection?specimen=bad-drivers&detail=studio')
  assert.equal(badDriversStudio.status, 400)
  assert.equal(badDriversStudio.json?.code, 'invalid-specimen')
  assertNoPathOrErrno(badDriversStudio, 'badDriversStudio')
})

test('GET /bizsim/methods and GET /bizsim/specimens serve sole what-if engine and 3 validated 14-gate exploratory BP specimens read-only', async () => {
  const { call } = mountRoutes()
  const methodsPost = await call('/bizsim/methods', '/bizsim/methods', { method: 'POST' })
  assert.equal(methodsPost.status, 405)
  const specimensPost = await call('/bizsim/specimens', '/bizsim/specimens', { method: 'POST' })
  assert.equal(specimensPost.status, 405)

  const methodsRes = await call('/bizsim/methods', '/bizsim/methods')
  assert.equal(methodsRes.status, 200, methodsRes.body)
  const methods = (methodsRes.json?.methods ?? []) as Array<{ id: string; specimen_id: string | null }>
  assert.deepEqual(
    methods.map(m => m.id).sort(),
    ['what-if'],
  )
  assert.ok(methods.every(m => typeof m.specimen_id === 'string' && m.specimen_id.length > 0))

  const specimensRes = await call('/bizsim/specimens', '/bizsim/specimens')
  assert.equal(specimensRes.status, 200, specimensRes.body)
  const specimens = (specimensRes.json?.specimens ?? []) as Array<{
    id: string
    method: string
    question: string | null
    readonly: boolean
  }>
  const causalIds = ['bp-ai-saas-launch', 'bp-chain-expansion', 'bp-hardtech-mfg']
  const expectedIds = [...causalIds].sort()
  assert.deepEqual(specimens.map(s => s.id).sort(), expectedIds)
  assert.ok(specimens.every(s => s.readonly))

  for (const id of expectedIds) {
    const dir = path.join(ROOT, 'packages/bizsim-pack/specimens', id)
    assert.equal(fs.existsSync(dir), true, `missing specimen dir ${id}`)
    const gate = runGates(dir, SPECIMEN_GATES)
    assert.equal(gate.ok, true, `specimen ${id} failed gates:\n${gate.errors.join('\n')}`)
    assert.equal(readState(dir).run_schema_version, RUN_SCHEMA_VERSION, `${id} must track RUN_SCHEMA_VERSION`)
    assert.equal(readState(dir).session_id, null, `${id} must keep session_id: null`)

    const proj = await call('/bizsim/projection', `/bizsim/projection?specimen=${id}`)
    assert.equal(proj.status, 200, `${id} projection failed: ${proj.body}`)
    assert.equal((proj.json?.run as Record<string, unknown>)?.path, `specimen:${id}`)
    assert.deepEqual(proj.json?.errors, [])

    const studio = await call('/bizsim/projection', `/bizsim/projection?specimen=${id}&detail=studio`)
    assert.equal(studio.status, 200, `${id} studio failed: ${studio.body}`)
    assert.deepEqual(studio.json?.errors, [])
    const model = studio.json?.model as Record<string, unknown> | undefined
    assert.equal(isCausalWhatIfStudioPayload(model?.causal), true, `${id} must expose valid model.causal`)
    const proc = await call('/bizsim/projection', `/bizsim/projection?specimen=${id}&detail=process`)
    assert.equal(proc.status, 200, `${id} process failed: ${proc.body}`)
    const loadedBrief = readBrief(dir)
    assert.ok(loadedBrief.brief, `${id} brief must parse`)
    const xc = crossCheckBrief(dir, loadedBrief.brief, readState(dir))
    assert.equal(xc.ok, true, `${id} crossCheckBrief failed: ${xc.errors.join('; ')}`)
    const files: string[] = []
    const walkDir = (cur: string): void => {
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, entry.name)
        if (entry.isDirectory()) walkDir(full)
        else files.push(full)
      }
    }
    walkDir(dir)
    assert.ok(files.length <= 36, `${id} must stay compact (<=36 files, got ${files.length})`)
    assert.equal(fs.statSync(dir).mode & 0o777, 0o755, `${id} dir mode must be 0755`)
    const stubLines = fs.readFileSync(path.join(dir, 'bin/bsim'), 'utf8').trim().split('\n')
    assert.ok(stubLines.length <= 3, `${id} bin/bsim must be a minimal read-only stub`)
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8')
      assert.equal(text.includes('packages/bizsim-pack'), false, `${id} leaks repo path in ${path.relative(dir, f)}`)
    }
  }

  // GET /bizsim/specimens omits symlinked and tampered specimen directories fail-closed
  const customRoot = tempDir('bsim-specimens-filter-')
  const validDir = path.join(customRoot, 'bp-chain-expansion')
  const tamperedDir = path.join(customRoot, 'tampered-specimen')
  fs.cpSync(path.join(ROOT, 'packages/bizsim-pack/specimens/bp-chain-expansion'), validDir, { recursive: true })
  fs.cpSync(path.join(ROOT, 'packages/bizsim-pack/specimens/bp-chain-expansion'), tamperedDir, { recursive: true })
  fs.writeFileSync(path.join(tamperedDir, 'state.json'), '{not-json\n', 'utf8')
  fs.symlinkSync(validDir, path.join(customRoot, 'symlink-specimen'))

  const filtered = mountRoutes({ specimensRoot: customRoot })
  const filteredRes = await filtered.call('/bizsim/specimens', '/bizsim/specimens')
  assert.equal(filteredRes.status, 200, filteredRes.body)
  const filteredIds = ((filteredRes.json?.specimens ?? []) as Array<{ id: string }>).map(s => s.id)
  assert.deepEqual(filteredIds, ['bp-chain-expansion'])
})
