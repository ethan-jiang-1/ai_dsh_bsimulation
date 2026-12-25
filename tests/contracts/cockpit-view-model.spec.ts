import { test } from 'vitest'
import assert from 'node:assert/strict'
import type { ClientPluginContext } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import {
  SESSION_MODES,
  deriveCaseViewModel,
  deriveSessionMode,
  isRunBoundWorkingDir,
  sessionCapabilities,
} from '../../packages/bizsim-pack/src/client/contract/view-model.ts'
import { classifyPickerError, createLatestAction, resolvePickerTimeoutMs } from '../../packages/bizsim-pack/src/client/contract/async-guard.ts'
import {
  importFolderForSession,
  resetIntakeState,
} from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'

function hasErrorCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === code
}

function makePickerCtx(pickDirectory: () => Promise<string | null>): ClientPluginContext {
  return {
    locale: { bind: () => key => key, register: () => () => {} },
    effect: () => {},
    slots: { inject: () => () => {}, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    uiWorkspace: { pickDirectory },
  }
}

test('sessionCapabilities enforces closed 4-state SessionMode table and fails closed on unknown modes', () => {
  assert.deepEqual([...SESSION_MODES], [
    'blank_intake',
    'live_case',
    'readonly_viewer',
    'readonly_resumable_hitl',
  ])
  assert.deepEqual(sessionCapabilities('blank_intake'), {
    mode: 'blank_intake',
    readonly: false,
    lockComposer: false,
    canDraft: true,
    canResumePendingHitl: false,
    showIntakeStrip: true,
  })
  assert.deepEqual(sessionCapabilities('live_case'), {
    mode: 'live_case',
    readonly: false,
    lockComposer: false,
    canDraft: true,
    canResumePendingHitl: false,
    showIntakeStrip: false,
  })
  assert.deepEqual(sessionCapabilities('readonly_viewer'), {
    mode: 'readonly_viewer',
    readonly: true,
    lockComposer: true,
    canDraft: false,
    canResumePendingHitl: false,
    showIntakeStrip: false,
  })
  assert.deepEqual(sessionCapabilities('readonly_resumable_hitl'), {
    mode: 'readonly_resumable_hitl',
    readonly: true,
    lockComposer: true,
    canDraft: false,
    canResumePendingHitl: true,
    showIntakeStrip: false,
  })
  // Unknown / null / omitted mode must fail closed to locked readonly_viewer.
  assert.deepEqual(sessionCapabilities('unknown_mode'), sessionCapabilities('readonly_viewer'))
  assert.deepEqual(sessionCapabilities(null), sessionCapabilities('readonly_viewer'))
})

test('deriveSessionMode classifies blank_intake, live_case, readonly_viewer, and readonly_resumable_hitl deterministically', () => {
  assert.equal(isRunBoundWorkingDir('/ws/runs/case-a', '/ws'), true)
  assert.equal(isRunBoundWorkingDir('/ws', '/ws'), false)
  assert.equal(isRunBoundWorkingDir('', '/ws'), false)

  // Fresh blank workspace session without bound case -> blank_intake
  assert.equal(
    deriveSessionMode({
      session: { blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws' } },
    }),
    'blank_intake',
  )
  // Active non-blank session -> live_case even when HITL is pending
  assert.equal(
    deriveSessionMode({
      session: { blank: false, cwd: '/ws/runs/case-a' },
      projection: { run: { id: 'case-a', path: '/ws/runs/case-a' }, ask: { hitl: { type: 'review_route' } } },
    }),
    'live_case',
  )
  // Blank session bound to a run or marked isViewed without resumable HITL -> readonly_viewer
  assert.equal(
    deriveSessionMode({
      session: { blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } },
      projection: { run: { id: 'case-a', path: '/ws/runs/case-a' }, ask: { hitl: { type: 'blocked' } } },
    }),
    'readonly_viewer',
  )
  assert.equal(
    deriveSessionMode({
      session: { blank: true, cwd: '/ws' },
      isViewed: true,
    }),
    'readonly_viewer',
  )
  // Readonly viewer with resumable HITL -> readonly_resumable_hitl
  assert.equal(
    deriveSessionMode({
      readonly: true,
      projection: {
        run: { id: 'case-a', path: '/ws/runs/case-a' },
        ask: { hitl: { type: 'candidate_disposition' } },
      },
    }),
    'readonly_resumable_hitl',
  )
})

test('a resumed blank run-bound session stays editable instead of readonly_viewer', () => {
  const session = { blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } }
  assert.equal(deriveSessionMode({ session }), 'readonly_viewer')
  assert.equal(deriveSessionMode({ session, isResumed: true }), 'live_case')
  assert.equal(sessionCapabilities(deriveSessionMode({ session, isResumed: true })).lockComposer, false)
})

test('deriveCaseViewModel unifies status precedence, recommendation suppression, conditions, and error states', () => {
  assert.equal(deriveCaseViewModel({ missingWorkspace: true }).status, 'no-workspace')
  assert.equal(deriveCaseViewModel({ view: { loading: true, data: null, error: null } }).status, 'loading')
  assert.equal(
    deriveCaseViewModel({
      view: {
        loading: false,
        data: null,
        error: null,
        failure: { code: 'run-set-as-workspace', status: 400, workspace: '/ws' },
      },
    }).status,
    'run-set',
  )
  assert.equal(
    deriveCaseViewModel({ view: { loading: false, data: null, error: null, failure: { code: 'no-run', status: 404 } } }).status,
    'no-case',
  )
  assert.equal(deriveCaseViewModel({ view: { loading: false, data: null, error: null } }).status, 'error')

  // Legacy runs and not_ready runs NEVER leak brief.call.recommendation
  const legacyVm = deriveCaseViewModel({
    projection: {
      legacy: true,
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high' } },
      run: { path: '/ws/runs/case-old' },
      final: { exists: true },
    },
    readonly: true,
  })
  assert.equal(legacyVm.status, 'legacy')
  assert.equal(legacyVm.canShowRecommendation, false)
  assert.equal(legacyVm.recommendation, null)
  assert.equal(legacyVm.finalExists, true)

  const notReadyVm = deriveCaseViewModel({
    projection: {
      readiness: { state: 'not_ready' },
      brief: { call: { recommendation: 'no_go', confidence: 'medium' } },
      ask: { question: 'Choose scope', hitl: { type: 'scope', options: 'narrow | wide' } },
      run: { id: 'case-nr', path: '/ws/runs/case-nr' },
    },
    session: { blank: false, cwd: '/ws/runs/case-nr' },
    inputActions: { setDraft: () => {} },
    onResumePendingCase: () => {},
  })
  assert.equal(notReadyVm.status, 'not_ready')
  assert.equal(notReadyVm.canShowRecommendation, false)
  assert.equal(notReadyVm.recommendation, null)
  assert.equal(notReadyVm.canDraftInComposer, true)
  assert.equal(notReadyVm.canResumeInChat, false)
  assert.equal(notReadyVm.pendingAsk?.question, 'Choose scope')
  assert.equal(notReadyVm.shouldAutoOpen, true)

  // Ready_with_gaps + readonly resumable HITL + merged conditions + degraded errors
  const readyVm = deriveCaseViewModel({
    projection: {
      readiness: { state: 'ready_with_gaps' },
      brief: { call: { recommendation: 'conditional_go', confidence: 'medium' }, ask: { question: 'Adopt?' } },
      ask: { hitl: { type: 'review_route' } },
      process: { conditions: [{ id: 'C-fallback', text: 'fallback' }] },
      errors: ['DECISION.md warning', ''],
      run: { id: 'case-ready', path: '/ws/runs/case-ready' },
      final: { exists: false },
    },
    processDetail: {
      conditions: [{ id: 'C-detail', text: 'detail wins' }],
      errors: ['trace error'],
    },
    studioDetail: { errors: ['calc warn'] },
    studioError: 'network',
    readonly: true,
    onResumePendingCase: () => {},
  })
  assert.equal(readyVm.status, 'ready')
  assert.equal(readyVm.mode, 'readonly_resumable_hitl')
  assert.equal(readyVm.canShowRecommendation, true)
  assert.equal(readyVm.recommendation, 'conditional_go')
  assert.equal(readyVm.canResumeInChat, true)
  assert.deepEqual(readyVm.conditions, [{ id: 'C-detail', text: 'detail wins' }])
  assert.deepEqual(readyVm.errors, {
    projection: ['DECISION.md warning'],
    read: [],
    gate: ['DECISION.md warning'],
    process: ['trace error'],
    studio: ['calc warn'],
    studioLoad: true,
  })
  // BUG-711: a gate complaint degrades the view without claiming a read failure.
  assert.equal(readyVm.degraded, false)
})

test('createLatestAction enforces latest-wins suppression, cancel(), timeout recovery, and error fault tolerance', async () => {
  const action = createLatestAction({ timeoutMs: 30 })
  assert.equal(action.isBusy(), false)

  // 1. Rapid overlapping calls: earlier resolve & earlier reject both return stale without throwing
  let finishFirst: (value: string) => void = () => {}
  let rejectSecond: (reason: Error) => void = () => {}
  const p1 = action.run(() => new Promise<string>((r) => { finishFirst = r }))
  assert.equal(action.isBusy(), true)
  const p2 = action.run(() => new Promise<string>((_, rej) => { rejectSecond = rej }))
  const p3 = action.run(async (ctrl) => {
    assert.equal(ctrl.isCurrent(), true)
    return 'winner'
  })
  const r3 = await p3
  assert.deepEqual(r3, { stale: false, timedOut: false, value: 'winner' })
  assert.equal(action.isBusy(), false)
  finishFirst('old')
  rejectSecond(new Error('late stale failure'))
  assert.deepEqual(await p1, { stale: true, timedOut: false, value: undefined })
  assert.deepEqual(await p2, { stale: true, timedOut: false, value: undefined })

  // 2. Cancel mid-flight drops resolution cleanly
  let finishCanceled: (value: string) => void = () => {}
  const pc = action.run(() => new Promise<string>((r) => { finishCanceled = r }))
  await Promise.resolve()
  action.cancel()
  assert.equal(action.isBusy(), false)
  finishCanceled('after-cancel')
  assert.deepEqual(await pc, { stale: true, timedOut: false, value: undefined })

  // 3. Timeout rejects active call with code='timeout' and suppresses late settlement
  let resolveTimedOut: (value: string) => void = () => {}
  await assert.rejects(
    () => action.run(() => new Promise<string>((r) => { resolveTimedOut = r }), { timeoutMs: 15 }),
    err => hasErrorCode(err, 'timeout'),
  )
  assert.equal(action.isBusy(), false)
  resolveTimedOut('too-late')

  // 4. Current call async & synchronous errors propagate and reset busy state
  await assert.rejects(
    () => action.run(async () => { throw new Error('boom') }, { timeoutMs: 200 }),
    /boom/,
  )
  assert.equal(action.isBusy(), false)
  await assert.rejects(
    () => action.run(() => { throw new Error('sync-boom') }, { timeoutMs: 200 }),
    /sync-boom/,
  )
  assert.equal(action.isBusy(), false)
})

test('importFolderForSession handles missing fetch and resetIntakeState cancellation via createLatestAction', async () => {
  const prevFetch = globalThis.fetch
  try {
    resetIntakeState()
    // 1. no-fetch fault branch
    const g: { fetch?: typeof globalThis.fetch } = globalThis
    delete g.fetch
    const noFetchRes = await importFolderForSession({
      ctx: makePickerCtx(async () => '/external/bp'),
      sessionId: 's-nofetch',
      workspace: '/ws',
    })
    assert.deepEqual(noFetchRes, { ok: false, code: 'no-fetch', error: 'fetch is unavailable' })

    // 2. resetIntakeState while pickDirectory is pending drops stale result cleanly
    let resolvePick: (value: string | null) => void = () => {}
    const pendingPick = importFolderForSession({
      ctx: makePickerCtx(() => new Promise<string | null>((r) => { resolvePick = r })),
      sessionId: 's-cancel',
      workspace: '/ws',
    })
    resetIntakeState()
    resolvePick('/external/bp')
    assert.deepEqual(await pendingPick, { ok: false, cancelled: true })

    // 3. Slow ingestion (> pickTimeoutMs) after quick pickDirectory must NOT trigger no-picker timeout
    globalThis.fetch = async () => {
      await new Promise(r => setTimeout(r, 40))
      return new Response(JSON.stringify({ manifestRel: 'input/materials/manifest.json' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    const slowImportRes = await importFolderForSession({
      ctx: makePickerCtx(async () => '/external/bp'),
      sessionId: 's-slow-import',
      workspace: '/ws',
      pickTimeoutMs: 15,
    })
    assert.deepEqual(slowImportRes, { ok: true, result: { manifestRel: 'input/materials/manifest.json' } })
  } finally {
    globalThis.fetch = prevFetch
    resetIntakeState()
  }
})

test('resolvePickerTimeoutMs and classifyPickerError keep default human wait unbounded and distinguish timeout from no-picker', () => {
  for (const invalid of [undefined, null, 0, -10, Number.NaN, Number.POSITIVE_INFINITY, '40']) {
    assert.equal(resolvePickerTimeoutMs(invalid), 0)
  }
  assert.equal(resolvePickerTimeoutMs(40), 40)

  assert.equal(classifyPickerError({ code: 'no-picker' }), 'no-picker')
  assert.equal(classifyPickerError({ code: 'timeout' }), 'timeout')
  assert.equal(classifyPickerError(new Error('picker boom')), 'error')
  assert.equal(classifyPickerError(null), 'error')
})
