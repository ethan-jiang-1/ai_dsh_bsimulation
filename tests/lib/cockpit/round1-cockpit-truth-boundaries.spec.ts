import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { registerCockpitRoutes } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { createCase } from '../../../packages/bizsim-pack/src/cockpit/new-case.ts'
import { enterSession } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { isDshDefaultWorkspace } from '../../../packages/bizsim-pack/src/host/default-workspace.ts'
import { createRetryBreakerTracker } from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import { readiness } from '../../../packages/bizsim-pack/src/lib/brief-readiness.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { readState, writeStateAtomic } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { deriveCaseSituation } from '../../../packages/bizsim-pack/src/client/contract/situation.ts'
import { deriveCaseViewModel } from '../../../packages/bizsim-pack/src/client/contract/view-model.ts'
import { FullLifecycleDossier } from '../../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx'
import { briefNotReady } from '../../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx'
import { setDshPrimitives } from '../../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { hooksRuntime, settle } from '../../helpers/client-hooks.ts'
import { expand, findNode } from '../../helpers/cockpit-client-fixture.ts'
import { textOf } from '../../helpers/client-bundle.ts'
import { BP } from '../../helpers/paths.ts'
import { writeFrame } from '../../helpers/run.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r1c-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

type HandlerResponse = {
  writeHead: (status: number, headers?: Record<string, string>) => unknown
  end: (body?: string) => unknown
}
type Handler = (req: Record<string, unknown>, res: HandlerResponse) => unknown

function makeServerHarness(options: { readonly home?: string; readonly retryBreaker?: unknown } = {}) {
  const routes = new Map<string, Handler>()
  const webServer = {
    register: (spec: { path: string; handler: Handler }) => {
      routes.set(spec.path, spec.handler)
      return () => routes.delete(spec.path)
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
    const handler = routes.get(routePath)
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

function makeRun(root: string, label: string, type = 'quick_review'): string {
  const runDir = path.join(root, 'runs', `case-${label}`)
  initRun({ runDir, bpPath: BP, runType: type, question: 'q' })
  return runDir
}

test('cockpit read routes refuse NUL path inputs with coded responses', async () => {
  const root = tempDir('830')
  const ws = path.join(root, 'ws')
  makeRun(root, 'a')
  const h = makeServerHarness({ home: path.join(root, 'home') })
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
  const root = tempDir('831')
  const ws = path.join(root, 'ws')
  const runDir = makeRun(ws, 'takeover')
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

test('FullLifecycleDossier keeps a stale projection non-actionable', () => {
  const root = tempDir('832')
  const runDir = makeRun(root, 'stale')
  const p = buildProjection(runDir)
  const view = { data: p, loading: false, error: null, syncStale: true }
  const outer = deriveCaseViewModel({ view, lang: 'en', wsConnected: true } as never)
  assert.equal(outer.situation.fault, 'sync_stale')
  assert.equal(outer.situation.canAct, false)
  const previousGlobalReact = Reflect.get(globalThis, 'React')
  const primitives = new Proxy({}, {
    get: (_target, prop) => {
      if (prop === 'cn') return (...xs: unknown[]) => xs.filter(Boolean).join(' ')
      if (prop === 'useDismissableLayer' || prop === 'useFloatingPosition') return () => ({})
      return (props: Record<string, unknown> = {}) => {
        const { children, ...rest } = props
        return React.createElement('div', { 'data-prim': String(prop), disabled: rest.disabled ? true : undefined }, children as React.ReactNode)
      }
    },
  })
  Reflect.set(globalThis, 'React', React)
  try {
    setDshPrimitives(primitives)
    const translator = (key: string): string => key
    const props = {
      t: translator,
      p,
      syncStale: true,
      studio: null,
      locale: 'en',
      wsConnected: true,
      sessionId: 's1',
      runPath: runDir,
      userQuestions: null,
      onRevealQuestion: () => false,
      inputActions: { setDraft: () => {} },
    }
    const html = renderToStaticMarkup(React.createElement(FullLifecycleDossier, props as never))
    assert.ok(html.includes('dossier.syncStaleBanner'), 'stale dossier must keep the banner after re-derivation')
    const freshHtml = renderToStaticMarkup(React.createElement(FullLifecycleDossier, { ...props, syncStale: false } as never))
    assert.equal(freshHtml.includes('dossier.syncStaleBanner'), false)
    const noMiddle = {
      ...p,
      ask: undefined,
      pack_compat: undefined,
      blockers: [],
      candidates: undefined,
      decisions: [],
      research: undefined,
    }
    const bareProps = { ...props, p: noMiddle, stayInDesk: false }
    const staleBare = renderToStaticMarkup(React.createElement(briefNotReady, { ...bareProps, syncStale: true } as never))
    assert.equal(staleBare.includes('brief.askInChat'), false)
    const freshBare = renderToStaticMarkup(React.createElement(briefNotReady, { ...bareProps, syncStale: false } as never))
    assert.ok(freshBare.includes('brief.askInChat'))
  } finally {
    setDshPrimitives(null)
    Reflect.set(globalThis, 'React', previousGlobalReact)
  }
})

test('under syncStale the accept-pack control is disabled and does not POST', async () => {
  const runtime = hooksRuntime()
  const previousFetch = globalThis.fetch
  const acceptPosts: unknown[] = []
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('bizsim/case/accept-pack')) {
      acceptPosts.push(JSON.parse(typeof init?.body === 'string' ? init.body : '{}'))
      return new Response(JSON.stringify({ accepted: true, status: { phase: 'intake', revision: 1 } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const p = {
      run: { id: 'case-drift-stale', path: '/ws/runs/case-drift-stale', phase: 'intake', as_of: '2026-12-16T00:00:00Z' },
      readiness: { state: 'ready' },
      pack_compat: {
        status: 'compatible_drift',
        recordedVersion: '0.6.1',
        installedVersion: '0.7.1',
        acceptedVersion: null,
        recoverable: true,
        commands: ['bsim accept-pack <run>'],
      },
      brief: { call: { recommendation: 'go', confidence: 'medium', confidence_reason: 'ok' }, crux: [], gaps: [], ask: null },
      ask: { hitl: null },
      final: { exists: false },
      errors: [],
    }
    const props = {
      t: (key: string) => key,
      p,
      syncStale: true,
      studio: null,
      locale: 'en',
      wsConnected: true,
      sessionId: 's1',
      runPath: '/ws/runs/case-drift-stale',
      userQuestions: null,
      onRevealQuestion: () => false,
      inputActions: { setDraft: () => {} },
    }
    const tree = expand(await settle(runtime, FullLifecycleDossier, props as never))
    const button = findNode(
      tree,
      node => typeof node.props?.onClick === 'function' && textOf(node, { props: true }).includes('dossier.compatAcceptAction'),
    )
    assert.ok(button, 'the accept-pack control is still rendered under syncStale')
    assert.equal(button.props?.disabled, true, 'the accept-pack control must be disabled under syncStale')
    button.props?.onClick?.()
    await new Promise(r => setTimeout(r, 20))
    assert.equal(acceptPosts.length, 0, 'a click on the disabled accept-pack control must not POST')
  } finally {
    runtime.dispose()
    globalThis.fetch = previousFetch
  }
})

test('projection separates gate errors from read errors and counts real rerun history', () => {
  const root = tempDir('833')
  const g12Run = makeRun(root, 'g12')
  writeFrame(g12Run)
  fs.writeFileSync(path.join(g12Run, 'human/FEEDBACK.md'), '# Feedback\n\n| a | b |\n| x | y |\n')
  const g12 = buildProjection(g12Run)
  assert.ok(g12.errors.some(line => line.includes('G12')))
  assert.equal(g12.readErrors.length, 0)
  assert.equal(g12.blockers.some(blocker => blocker.kind === 'unreadable'), false)
  const g12Situation = deriveCaseSituation({ projection: g12 as never })
  assert.notEqual(g12Situation.fault, 'corrupt')
  assert.equal(g12Situation.canAct, true)

  const dirRun = makeRun(root, 'feedbackdir')
  fs.rmSync(path.join(dirRun, 'human/FEEDBACK.md'), { force: true })
  fs.mkdirSync(path.join(dirRun, 'human/FEEDBACK.md'), { recursive: true })
  const dirProjection = buildProjection(dirRun)
  assert.equal(dirProjection.errors.length, 1)
  assert.equal(dirProjection.readErrors.length, 1)
  assert.ok(dirProjection.readErrors[0]?.includes('human/FEEDBACK.md'))

  const historyRun = makeRun(root, 'history')
  fs.mkdirSync(path.join(historyRun, 'history/iter-0'), { recursive: true })
  assert.equal(buildProjection(historyRun).lineage.rerunCount, 1)
})

test('projection reports legacy readiness, invalid FINAL, and superseded publish truthfully', () => {
  const root = tempDir('834')
  const legacy = makeRun(root, 'legacy')
  const legacyFile = path.join(legacy, 'state.json')
  const legacyState = JSON.parse(fs.readFileSync(legacyFile, 'utf8')) as Record<string, unknown>
  delete legacyState.run_schema_version
  fs.writeFileSync(legacyFile, JSON.stringify(legacyState, null, 2))
  const recordFile = path.join(legacy, 'RUN_RECORD.md')
  fs.writeFileSync(recordFile, fs.readFileSync(recordFile, 'utf8').replace(/^\| run_schema_version \|.*\|\n/m, ''), 'utf8')
  assert.equal(checkBrief(legacy).legacy, true)
  assert.equal(readiness(legacy).state, 'legacy')
  assert.equal(buildProjection(legacy).legacy, true)

  const finalRun = makeRun(root, 'finaldir')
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

  const superseded = makeRun(root, 'superseded')
  const supState = readState(superseded)
  supState.phase = 'closed'
  supState.status = 'superseded'
  writeStateAtomic(superseded, supState)
  const supProjection = buildProjection(superseded)
  assert.equal(supProjection.publish.published, false)
  assert.notEqual(deriveCaseSituation({ projection: supProjection as never }).stage, 'published')
})

test('projection route exposes the retry breaker found through the session query', async () => {
  const root = tempDir('835')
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
  const h = makeServerHarness({ home: path.join(root, 'home'), retryBreaker: tracker })
  h.agents.set('session-new', { session: { id: 'session-new', header: { id: 'session-new', cwd: ws, agentPreset: 'lead' } } })
  h.wdMap.set('session-new', runDir)
  const result = await h.invoke('/bizsim/projection', { url: '/bizsim/projection?session=session-new' })
  assert.equal(result.status, 200)
  const body = result.json as { breaker?: { active?: boolean; count?: number } }
  assert.equal(body.breaker?.active, true)
  assert.equal(body.breaker?.count, 3)
})

test('route input refusals leave no partial writes, batch degradation is per workspace, and projection errors are relative', async () => {
  const root = tempDir('836')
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
    const h = makeServerHarness({ home: path.join(root, 'home') })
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

  const laneRun = makeRun(okWs, 'case-lane-denied')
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

  const historyRun = makeRun(okWs, 'case-history-denied')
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

  const h = makeServerHarness({ home: path.join(root, 'home') })
  const previousCwd = process.cwd()
  try {
    process.chdir(okWs)
    const relative = await h.invoke('/bizsim/projection', { url: '/bizsim/projection?run=runs' })
    assert.equal((relative.json as { code?: string }).code, 'not-a-run')
  } finally {
    process.chdir(previousCwd)
  }
})
