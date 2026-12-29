import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import path from 'node:path'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { projectionState } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { deriveCaseSituation } from '../../packages/bizsim-pack/src/client/contract/situation.ts'
import {
  entry,
  load,
  projectionFingerprint,
  resetStore,
  setConnectionConnected,
  setSessionUserQuestions,
  useProcess,
} from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { mountEnhancements } from '../../packages/bizsim-pack/src/client/contract/enhancements.tsx'
import { apply } from '../../packages/bizsim-pack/src/client/index.ts'
import type { ClientPluginContext, ProjectionData, StudioSourceItem } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { deriveCaseViewModel } from '../../packages/bizsim-pack/src/client/contract/view-model.ts'
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildProcessDetail } from '../../packages/bizsim-pack/src/cockpit/process.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { freshRun } from '../helpers/run.ts'
import { writeFile } from '../helpers/paths.ts'

test('deriveCaseSituation maps every stage, owner, and fault axis deterministically and freezes actions when sync_stale or disconnected', () => {
  // No run yet
  const noRun = deriveCaseSituation({ projection: null })
  assert.equal(noRun.stage, 'no_run')
  assert.equal(noRun.fault, 'none')
  assert.equal(noRun.owner, 'none')

  // Remaining phases map cleanly onto stages and owners
  assert.equal(deriveCaseSituation({ projection: { run: { id: 'c', phase: 'intake' } } }).stage, 'intake')
  assert.equal(deriveCaseSituation({ projection: { run: { id: 'c', phase: 'framed' } } }).stage, 'framed')
  assert.equal(deriveCaseSituation({ projection: { run: { id: 'c', phase: 'basis' } } }).stage, 'basis_frozen')
  assert.equal(deriveCaseSituation({ projection: { run: { id: 'c', phase: 'simulated' } } }).stage, 'simulated')
  assert.equal(deriveCaseSituation({ projection: { run: { id: 'c', phase: 'reviewed' } } }).stage, 'reviewed')
  assert.equal(
    deriveCaseSituation({
      projection: { run: { id: 'c', phase: 'validated' }, ask: { recorded: { option: 'revise', owner: 'operator' } } },
    }).stage,
    'decided',
  )
  assert.equal(deriveCaseSituation({ projection: { run: { id: 'c', phase: 'closed' } } }).stage, 'closed')
  assert.equal(
    deriveCaseSituation({
      projection: { run: { id: 'c', phase: 'framed' }, ask: { recorded: { option: 'confirm', owner: 'operator' } } },
    }).owner,
    'operator',
  )

  // Candidate review stage awaiting human + live active question correlation
  const candProj: ProjectionData = {
    run: { id: 'case-c', phase: 'candidates', status: 'human_review_needed', type: 'decision_review', revision: 3 },
    readiness: { state: 'not_ready' },
    ask: { hitl: { type: 'candidate_selection', phase: 'candidates' } },
  }
  const candSit = deriveCaseSituation({
    projection: candProj,
    wsConnected: true,
    syncStale: false,
    userQuestions: { active: [{ callId: 'c1', state: 'continued', questions: [{ id: 'h1_candidates' }] }] },
  })
  assert.equal(candSit.stage, 'candidate_review')
  assert.equal(candSit.owner, 'human')
  assert.equal(candSit.fault, 'none')
  assert.equal(candSit.canAct, true)
  assert.equal(candSit.activeQuestionId, 'h1_candidates')
  assert.equal(candSit.activeCallId, 'c1')
  assert.equal(candSit.pendingQuestionState, 'continued')

  // Answered userQuestions path
  assert.equal(
    deriveCaseSituation({ projection: candProj, userQuestions: { answered: true, active: [] } }).pendingQuestionState,
    'answered',
  )

  // Stopped review route
  const stoppedSit = deriveCaseSituation({
    projection: {
      run: { id: 'case-stop', phase: 'reviewed', status: 'human_review_needed', type: 'decision_review' },
      process: { refusals: ['review_route: stop'] },
    },
    wsConnected: true,
  })
  assert.equal(stoppedSit.stage, 'stopped')
  assert.equal(stoppedSit.owner, 'human')

  // Published closed case
  const pubSit = deriveCaseSituation({
    projection: {
      run: { id: 'case-pub', phase: 'closed', status: 'closed_unpublished' },
      publish: {
        published: true,
        verified: true,
        finalExists: true,
        receiptCount: 1,
        closedUnpublished: false,
        acceptedWorkingView: true,
      },
    },
    wsConnected: true,
  })
  assert.equal(pubSit.stage, 'published')
  assert.equal(pubSit.owner, 'none')

  // Disconnected overrides healthy stage and freezes canAct
  const discSit = deriveCaseSituation({ projection: candProj, wsConnected: false, syncStale: false })
  assert.equal(discSit.fault, 'disconnected')
  assert.equal(discSit.canAct, false)

  // Blocker-only fault & idle userQuestions object return expected axes
  const blockerOnly = deriveCaseSituation({
    projection: { run: { id: 'c-blk' }, blockers: [{ kind: 'blocked', message: 'waiting' }] },
    userQuestions: { active: [], answered: false, timedOut: false },
  })
  assert.equal(blockerOnly.fault, 'blocked')
  assert.equal(blockerOnly.pendingQuestionState, 'none')

  // sync_stale freezes canAct
  const staleSit = deriveCaseSituation({ projection: candProj, wsConnected: true, syncStale: true })
  assert.equal(staleSit.fault, 'sync_stale')
  assert.equal(staleSit.canAct, false)

  // breaker_tripped & pack_drift & blocked & pending_timeout & corrupt
  assert.equal(
    deriveCaseSituation({ projection: { ...candProj, breaker: { active: true, signature: 'policy:X', count: 3, threshold: 3 } }, wsConnected: true }).fault,
    'breaker_tripped',
  )
  assert.equal(
    deriveCaseSituation({ projection: { ...candProj, pack_compat: { status: 'compatible_drift' } }, wsConnected: true }).fault,
    'pack_drift',
  )
  // Terminal cases suppress compatible_drift; live blocked beats compatible_drift; incompatible always flags
  const terminalCases: ProjectionData[] = [
    { run: { id: 'c-closed', phase: 'closed', status: 'closed_unpublished' }, pack_compat: { status: 'compatible_drift' } },
    { run: { id: 'c-sup', phase: 'reviewed', status: 'superseded' }, pack_compat: { status: 'compatible_drift' } },
    {
      run: { id: 'c-pub', phase: 'closed', status: 'accepted_working_view' },
      publish: { published: true, verified: true, finalExists: true, receiptCount: 1, closedUnpublished: false, acceptedWorkingView: true },
      pack_compat: { status: 'compatible_drift' },
    },
  ]
  for (const termProj of terminalCases) {
    assert.equal(
      deriveCaseSituation({ projection: termProj, wsConnected: true }).fault,
      'none',
      `${termProj.run?.id} terminal case must suppress compatible_drift`,
    )
  }
  const blockedDrift = deriveCaseSituation({
    projection: {
      run: { id: 'c-blk-drift', phase: 'basis', status: 'blocked' },
      ask: { hitl: { type: 'blocked' } },
      pack_compat: { status: 'compatible_drift' },
    },
    wsConnected: true,
  })
  assert.equal(blockedDrift.fault, 'blocked', 'active blocked fault must take precedence over compatible_drift')
  assert.equal(blockedDrift.owner, 'human')
  const incompatClosed = deriveCaseSituation({
    projection: { run: { id: 'c-incompat', phase: 'closed', status: 'closed_unpublished' }, pack_compat: { status: 'incompatible' } },
    wsConnected: true,
  })
  assert.equal(incompatClosed.fault, 'pack_drift', 'incompatible schema remains flagged even when phase is closed')
  assert.equal(incompatClosed.canAct, false)
  assert.equal(
    deriveCaseSituation({ projection: { run: { id: 'case-blk', phase: 'basis', status: 'blocked' }, ask: { hitl: { type: 'blocked' } } }, wsConnected: true }).fault,
    'blocked',
  )
  assert.equal(
    deriveCaseSituation({ projection: candProj, wsConnected: true, userQuestions: { timedOut: true, active: [] } }).fault,
    'pending_timeout',
  )
  assert.equal(
    deriveCaseSituation({ projection: { ...candProj, readErrors: ['DECISIONS.md: corrupt'] }, wsConnected: true }).fault,
    'corrupt',
  )

  // deriveCaseViewModel propagates syncStale action freeze cleanly
  const vm = deriveCaseViewModel({
    view: { loading: false, data: candProj, error: null, failure: null, syncStale: true, lastSuccessAt: 1000 },
    projection: candProj,
    inputActions: { setDraft: () => {} },
  })
  assert.equal(vm.canDraftInComposer, false)
  assert.equal(vm.syncStale, true)

  // StudioSourceItem keeps readiness typed
  const src: StudioSourceItem = { id: 'SRC-1', locator: 'bp.md', readiness: 'verified' }
  assert.equal(src.readiness, 'verified')

  // Reactive connection & userQuestions store setters stay safe without listeners
  setConnectionConnected(false)
  setConnectionConnected(true)
  setSessionUserQuestions('s1', { answered: true })
  setSessionUserQuestions('s1', null)
})

test('store preserves stale projection with syncStale on fetch failure, evicts on no-run, and updates expanded fingerprint', async () => {
  resetStore()
  const origFetch = globalThis.fetch
  let mode: 'ok' | 'fail' | 'no-run' | 'no-run-err' = 'ok'
  let rev = 1

  globalThis.fetch = async () => {
    if (mode === 'fail') throw new Error('network down')
    if (mode === 'no-run-err') return new Response(JSON.stringify({ code: 'no-run', error: 'no run' }), { status: 404 })
    if (mode === 'no-run') return new Response(JSON.stringify({ code: 'no-run', run: null }), { status: 200 })
    return new Response(
      JSON.stringify({
        run: { id: 'case-1', path: '/ws/runs/case-1', phase: 'basis', status: 'draft_by_agent', revision: rev },
        readiness: { state: 'not_ready' },
      }),
      { status: 200 },
    )
  }

  try {
    const key = 'session:s-fresh'
    load(key)
    await vi.waitFor(() => { assert.ok(entry(key).data) })
    const fp1 = projectionFingerprint(key)
    const e1 = entry(key)
    assert.ok(e1.data)
    assert.equal(e1.syncStale, false)
    assert.ok(typeof e1.lastSuccessAt === 'number' && e1.lastSuccessAt > 0)

    rev = 2
    load(key)
    await vi.waitFor(() => { assert.notEqual(projectionFingerprint(key), fp1) })
    assert.notEqual(projectionFingerprint(key), fp1, 'revision change must invalidate projectionFingerprint')

    mode = 'fail'
    load(key)
    await vi.waitFor(() => { assert.equal(entry(key).syncStale, true) })
    const e2 = entry(key)
    assert.ok(e2.data, 'transient fetch failure must retain last valid projection')
    assert.equal(e2.syncStale, true)
    const readyUi = projectionState({
      loading: false,
      data: e2.data,
      error: e2.error,
      failure: e2.failure,
      syncStale: e2.syncStale,
      lastSuccessAt: e2.lastSuccessAt,
    })
    assert.equal(readyUi.kind, 'ready')
    if (readyUi.kind === 'ready') {
      assert.equal(readyUi.stale, true)
      assert.ok(typeof readyUi.lastSuccessAt === 'number' && readyUi.lastSuccessAt > 0)
    }

    // process.refusals and audit shifts change projectionFingerprint
    const fpBeforeRefusal = projectionFingerprint(key)
    e2.data.process = { refusals: ['review_route: stop'] }
    assert.notEqual(projectionFingerprint(key), fpBeforeRefusal)
    const fpBeforeAudit = projectionFingerprint(key)
    e2.data.audit = { dids: 1, sources: 1, decisions: 1, checks: 2 }
    assert.notEqual(projectionFingerprint(key), fpBeforeAudit)

    mode = 'no-run'
    load(key)
    await vi.waitFor(() => { assert.equal(entry(key).data?.code, 'no-run') })
    const e3 = entry(key)
    assert.equal(e3.data?.code, 'no-run')
    assert.equal(e3.syncStale, false)

    mode = 'no-run-err'
    load(key)
    await vi.waitFor(() => { assert.equal(entry(key).data, null) })
    assert.equal(entry(key).data, null)
    assert.equal(entry(key).syncStale, false)
  } finally {
    globalThis.fetch = origFetch
    resetStore()
  }
})

test('a panel verdict write changes the fingerprint and refetches process detail', async () => {
  resetStore()
  const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const runDir = freshRun({ type: 'decision_review' })
  const key = 'session:probe-panel-verdict'
  const before = buildProjection(runDir)
  const detailBefore = buildProcessDetail(runDir, readState(runDir))
  for (const lens of ['finance', 'operations_delivery', 'outsider_board']) {
    writeFile(path.join(runDir, 'panel/verdicts', `${lens}.json`), JSON.stringify({
      lens,
      verdict: 'conditional',
      confidence: 3,
      dissent_note: '',
      top_risks: ['r1', 'r2'],
    }))
  }
  const after = buildProjection(runDir)
  const detailAfter = buildProcessDetail(runDir, readState(runDir))
  assert.notDeepEqual(before.process, after.process, 'the panel verdict write must change the projection process')
  assert.equal(detailBefore.verdicts?.length ?? 0, 0)
  assert.equal(detailAfter.verdicts?.length ?? 0, 3)

  const previousFetch = globalThis.fetch
  let detailCalls = 0
  let projectionPayload: unknown = before
  globalThis.fetch = async (input: string | URL | Request): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('detail=process')) {
      detailCalls += 1
      const body = detailCalls === 1 ? detailBefore : detailAfter
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify(projectionPayload), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  let captured: ReturnType<typeof useProcess> | undefined
  function Component(): null {
    captured = useProcess(key)
    return null
  }
  try {
    load(key)
    await vi.waitFor(() => { assert.ok(entry(key).data) })
    assert.equal(detailCalls, 0)

    await React.act(async () => { root.render(React.createElement(Component)) })
    await vi.waitFor(() => { assert.equal(detailCalls, 1) })
    await React.act(async () => { await Promise.resolve() })
    assert.equal(detailCalls, 1, 'useProcess fetches the detail once on mount')
    assert.equal(captured?.data?.verdicts?.length ?? 0, 0)

    const fpBefore = projectionFingerprint(key)
    projectionPayload = after
    load(key)
    await vi.waitFor(() => { assert.notEqual(projectionFingerprint(key), fpBefore) })
    assert.notEqual(projectionFingerprint(key), fpBefore, 'a panel verdict write must change the projection fingerprint')
    await vi.waitFor(() => { assert.equal(detailCalls, 2) })
    await React.act(async () => { await Promise.resolve() })
    assert.equal(detailCalls, 2, 'useProcess must refetch detail after the fingerprint changes')
    assert.equal(captured?.data?.verdicts?.length ?? 0, 3, 'the Process tab shows the new panel verdicts')
  } finally {
    await React.act(async () => { root.unmount() })
    container.remove()
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('mountEnhancements and registration wire connection, userQuestions, and lazy userQuestionPanels cleanly', async () => {
  const { resetSettings } = await import('../../packages/bizsim-pack/src/client/contract/settings.ts')
  resetStore()
  resetSettings()
  const { deriveCaseSituation: derive } = await import('../../packages/bizsim-pack/src/client/contract/situation.ts')
  let connState = 'connected'
  const cbs: { conn: (() => void) | null; sess: (() => void) | null } = { conn: null, sess: null }
  let throwConnInject = false
  let revealReturn: boolean | Error = true
  type SlotEntry = {
    name: string
    key?: string | undefined
    id?: string | undefined
    inject?: ((sid: string) => Record<string, unknown>) | undefined
    comp: (p: Record<string, unknown>) => unknown
  }
  const registered: SlotEntry[] = []

  const snapshotPayload = {
    ids: ['s-q1'],
    byId: { 's-q1': { id: 's-q1', cwd: '/ws' } },
    projectionsBySession: {
      's-q1': {
        values: Object.assign(
          { subagentCatalog: [] },
          { userQuestions: { active: [{ callId: 'c1', questions: [{ id: 'q1' }] }] } },
        ),
      },
    },
  }
  const ctx: ClientPluginContext = {
    locale: { bind: () => (k: string) => k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
    effect: (fn) => { fn() },
    slots: {
      inject: (_n, fn) => fn(),
      register: (meta, comp) => {
        registered.push({
          name: typeof meta.name === 'string' ? meta.name : '',
          key: typeof meta.key === 'string' ? meta.key : undefined,
          id: typeof meta.id === 'string' ? meta.id : undefined,
          inject: typeof meta.inject === 'function' ? (meta.inject as (sid: string) => Record<string, unknown>) : undefined,
          comp: comp as (p: Record<string, unknown>) => unknown,
        })
        return () => {}
      },
    },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    sessions: {
      list: {
        getSnapshot: () => snapshotPayload,
        subscribe: (fn) => { cbs.sess = fn; return () => {} },
      },
    },
    workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
    get: (name) => {
      if (name === 'connection') return { state: { getSnapshot: () => connState, subscribe: (fn: () => void) => { cbs.conn = fn; return () => {} } } }
      if (name === 'userQuestionPanels') {
        return {
          reveal: () => {
            if (revealReturn instanceof Error) throw revealReturn
            return revealReturn
          },
        }
      }
      return undefined
    },
    inject: (deps, fn) => {
      if (throwConnInject && (deps.includes('connection') || deps.includes('sessions'))) throw new Error('inject boom')
      if (deps.includes('connection')) {
        const scopeConn = Object.assign(
          { ...ctx, get: undefined },
          { connection: { state: { getSnapshot: () => connState, subscribe: (fn2: () => void) => { cbs.conn = fn2; return () => {} } } } },
        )
        fn(scopeConn)
      } else {
        fn(ctx)
      }
    },
  }

  try {
    mountEnhancements(ctx, k => k)
    assert.ok(cbs.conn)
    connState = 'disconnected'
    cbs.conn()
    assert.ok(cbs.sess)
    cbs.sess()

    throwConnInject = true
    mountEnhancements(ctx, k => k)
    assert.equal(derive({ projection: { run: { id: 'x' } }, wsConnected: false }).fault, 'disconnected')

    apply(ctx)
    const decSlot = registered.find(r => r.name === 'conversation.view')
    assert.ok(decSlot)
    const decInject = decSlot.inject?.('s-q1') as { onRevealQuestion?: (s: string, c?: string) => boolean } | undefined
    assert.equal(decInject?.onRevealQuestion?.('s-q1', 'c1'), true)
    revealReturn = new Error('reveal boom')
    assert.equal(decInject?.onRevealQuestion?.('s-q1', 'c1'), false)

    const casesSlot = registered.find(r => r.name === 'main' && r.key === 'dsh-bizsim-cases')
    const casesEl = casesSlot?.comp({}) as {
      props?: {
        renderBriefDocument?: (p: Record<string, unknown>) => unknown
        renderBriefNotReady?: (p: Record<string, unknown>) => unknown
      }
    }
    assert.ok(casesEl?.props?.renderBriefDocument?.({ t: (k: string) => k, p: { run: { id: 'c1' } }, cwd: '/ws', sessionId: 's-q1' }))
    assert.ok(casesEl?.props?.renderBriefNotReady?.({ t: (k: string) => k, p: { run: { id: 'c1' } }, cwd: '/ws', sessionId: 's-q1' }))
    const unreadablePreview = {
      t: (k: string) => k,
      p: { readiness: { state: 'not_ready', completeness: 'unreadable:brief' }, missing: [{ field: 'brief', why: 'corrupt JSON' }] },
      cwd: '/ws',
      sessionId: 's-q1',
    }
    assert.ok(casesEl?.props?.renderBriefDocument?.(unreadablePreview))
    assert.ok(casesEl?.props?.renderBriefNotReady?.(unreadablePreview))
  } finally {
    resetStore()
    resetSettings()
  }
})

test('projectionFingerprint uses full canonical serialization: detects unlisted nested changes and ignores key order', () => {
  resetStore()
  const key = 'session:s-canon'
  const slot = entry(key)
  slot.data = {
    run: { id: 'case-1', path: '/ws/runs/case-1', phase: 'basis', status: 'draft_by_agent', revision: 1 },
    readiness: { state: 'ready', completeness: 'complete' },
    readErrors: [],
  }
  const fpA = projectionFingerprint(key)
  assert.ok(fpA.length > 0)

  // Key-order permutation produces the identical fingerprint.
  slot.data = {
    readErrors: [],
    readiness: { completeness: 'complete', state: 'ready' },
    run: { revision: 1, status: 'draft_by_agent', phase: 'basis', path: '/ws/runs/case-1', id: 'case-1' },
  }
  assert.equal(projectionFingerprint(key), fpA, 'key order must not perturb canonical fingerprint')

  // Volatile `observed_at` refreshed on every server poll must NOT invalidate the fingerprint.
  const fpStable = projectionFingerprint(key)
  slot.data = {
    ...slot.data,
    observed_at: '2026-12-21T23:59:59.000Z',
  }
  assert.equal(projectionFingerprint(key), fpStable, 'observed_at-only poll must not thrash detail refetches')

  // Previously unlisted nested field changes invalidate the fingerprint automatically.
  slot.data = {
    ...slot.data,
    readErrors: ['basis/BASIS.md: unreadable'],
  }
  assert.notEqual(projectionFingerprint(key), fpStable, 'readErrors change must invalidate fingerprint')
  resetStore()
})
