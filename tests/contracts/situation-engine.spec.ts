import { test } from 'vitest'
import assert from 'node:assert/strict'
import { projectionState } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { deriveCaseSituation } from '../../packages/bizsim-pack/src/client/contract/situation.ts'
import {
  entry,
  load,
  projectionFingerprint,
  resetStore,
  setConnectionConnected,
  setSessionUserQuestions,
} from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { ProjectionData, StudioSourceItem } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { deriveCaseViewModel } from '../../packages/bizsim-pack/src/client/contract/view-model.ts'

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
      publish: { published: true, verified: true, finalExists: true, receiptCount: 1 },
    },
    wsConnected: true,
  })
  assert.equal(pubSit.stage, 'published')
  assert.equal(pubSit.owner, 'none')

  // Disconnected overrides healthy stage and freezes canAct
  const discSit = deriveCaseSituation({ projection: candProj, wsConnected: false, syncStale: false })
  assert.equal(discSit.fault, 'disconnected')
  assert.equal(discSit.canAct, false)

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
    await new Promise(r => setTimeout(r, 20))
    const fp1 = projectionFingerprint(key)
    const e1 = entry(key)
    assert.ok(e1.data)
    assert.equal(e1.syncStale, false)
    assert.ok(typeof e1.lastSuccessAt === 'number' && e1.lastSuccessAt > 0)

    rev = 2
    load(key)
    await new Promise(r => setTimeout(r, 20))
    assert.notEqual(projectionFingerprint(key), fp1, 'revision change must invalidate projectionFingerprint')

    mode = 'fail'
    load(key)
    await new Promise(r => setTimeout(r, 20))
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
    await new Promise(r => setTimeout(r, 20))
    const e3 = entry(key)
    assert.equal(e3.data?.code, 'no-run')
    assert.equal(e3.syncStale, false)

    mode = 'no-run-err'
    load(key)
    await new Promise(r => setTimeout(r, 20))
    assert.equal(entry(key).data, null)
    assert.equal(entry(key).syncStale, false)
  } finally {
    globalThis.fetch = origFetch
    resetStore()
  }
})
