import assert from 'node:assert/strict'
import { test } from 'vitest'

import {
  decodeAcceptPack,
  decodeCasesResponse,
  decodeCreatedCase,
  decodeErrorEnvelope,
  decodeIntakeImport,
  decodeProcessDetail,
  decodeProjection,
  decodeSessionEnterResponse,
  decodeSettingsResponse,
  decodeSettingsWriteResponse,
  decodeStudioData,
  decodeWire,
  decodeWorkspaceActivation,
  decodeWorkspaceResponse,
  WireShapeError,
} from '../../packages/bizsim-pack/src/client/contract/wire.ts'
import { resetStore, subscribe } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { ProjectionViewState } from '../../packages/bizsim-pack/src/client/contract/types.ts'

async function flushMicro(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve))
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

test('client wire guards accept their documented JSON shapes and fail closed on malformed ones', () => {
  // Documented shapes: the minimal legal wire text for each endpoint.
  const projection = decodeProjection({ run: { id: 'case-a' }, readiness: { state: 'ready' }, errors: [] })
  assert.equal(projection.run?.id, 'case-a')
  assert.equal(decodeProjection({ code: 'no-run', run: null }).code, 'no-run')
  assert.equal(decodeProcessDetail({ phases: [], errors: [] }).phases?.length, 0)
  assert.equal(decodeStudioData({ basis: { items: [], counts: { total: 0 } }, errors: [] }).basis?.counts?.total, 0)
  assert.equal(decodeStudioData({
    basis: { items: [], counts: { total: 0 } },
    model: {
      causal: {
        schema: 'bizsim-causal-what-if/2',
        title_zh: 'Demo',
        period_unit: 'month',
        horizon: 12,
        nodes: [{ id: 'cash', kind: 'input', label_zh: 'Cash', basis_ref: 'B-01', unit: 'CNY', value: 100 }],
        scenarios: [{ id: 'base', label_zh: 'Base', overrides: {} }],
        summaries: {},
        series: { cash: [100] },
      },
    },
    errors: [],
  }).model?.causal?.horizon, 12)
  assert.deepEqual(decodeSettingsResponse({ settings: null }).settings, null)
  assert.equal(decodeSettingsResponse({ settings: { pace: 'fast' }, code: 'dsh-default-workspace' }).code, 'dsh-default-workspace')
  assert.equal(decodeSettingsWriteResponse({ settings: { pace: 'fast' } }).settings?.pace, 'fast')
  assert.equal(decodeCasesResponse({ cases: [] }).cases?.length, 0)
  assert.equal(decodeWorkspaceResponse({ workspace: '/w', exists: true }).workspace, '/w')
  assert.equal(decodeWorkspaceResponse({ defaultWorkspaceName: 'default-bsim-workspace' }).workspace, undefined)
  assert.equal(decodeWorkspaceActivation({ workspaceId: 'w-1' }).workspaceId, 'w-1')
  assert.equal(decodeCreatedCase({ casePath: '/w/runs/case-a', session: 'pending' }).casePath, '/w/runs/case-a')
  assert.deepEqual(decodeAcceptPack({ ok: true }), { ok: true })
  assert.equal(decodeIntakeImport({ code: 'ingest-failed', error: 'no' }).code, 'ingest-failed')
  assert.equal(decodeErrorEnvelope({ error: 'bad', code: 'invalid-detail' }).code, 'invalid-detail')
  assert.equal(decodeErrorEnvelope({}).code, undefined)
  assert.deepEqual(decodeSessionEnterResponse({ retired: ['s1', 's2'] }).retired, ['s1', 's2'])
  assert.equal(decodeSessionEnterResponse({}).retired, undefined)

  // Malformed shapes: null / array / wrong discriminant / wrong field type.
  const malformed: Array<[string, () => unknown]> = [
    ['projection absent run and code', () => decodeProjection({})],
    ['projection non-object run', () => decodeProjection({ run: 42 })],
    ['projection non-array errors', () => decodeProjection({ run: { id: 'a' }, errors: 'nope' })],
    ['process detail without phases', () => decodeProcessDetail({})],
    ['process detail non-array gates', () => decodeProcessDetail({ phases: [], gates: {} })],
    ['studio detail without basis', () => decodeStudioData({ verdicts: [] })],
    ['studio detail non-object basis', () => decodeStudioData({ basis: [] })],
    ['studio detail malformed causal empty nodes', () => decodeStudioData({
      basis: {},
      model: { causal: { schema: 'bizsim-causal-what-if/2', title_zh: 'x', period_unit: 'month', horizon: 12, nodes: [], scenarios: [{ id: 'base', label_zh: 'b', overrides: {} }], summaries: {}, series: {} } },
    })],
    ['studio detail malformed causal bad schema', () => decodeStudioData({
      basis: {},
      model: { causal: { schema: 'bad', title_zh: 'x', period_unit: 'month', horizon: 12, nodes: [{}], scenarios: [{}], summaries: {}, series: {} } },
    })],
    ['studio detail malformed causal missing series', () => decodeStudioData({
      basis: {},
      model: { causal: { schema: 'bizsim-causal-what-if/2', title_zh: 'x', period_unit: 'month', horizon: 12, nodes: [{}], scenarios: [{}], summaries: {} } },
    })],
    ['settings missing settings', () => decodeSettingsResponse({})],
    ['settings non-object settings', () => decodeSettingsResponse({ settings: 'fast' })],
    ['settings write missing settings', () => decodeSettingsWriteResponse({})],
    ['cases missing cases', () => decodeCasesResponse({})],
    ['cases non-array cases', () => decodeCasesResponse({ cases: 'x' })],
    ['workspace without a named response', () => decodeWorkspaceResponse({})],
    ['workspace activation without an id', () => decodeWorkspaceActivation({})],
    ['created case without casePath', () => decodeCreatedCase({})],
    ['error envelope array', () => decodeErrorEnvelope([])],
    ['error envelope numeric error', () => decodeErrorEnvelope({ error: 7 })],
    ['session enter non-string retired row', () => decodeSessionEnterResponse({ retired: [1] })],
    ['cases array body (array tolerance dropped)', () => decodeCasesResponse([])],
    ['intake non-object', () => decodeIntakeImport(null)],
  ]
  for (const [label, call] of malformed) {
    assert.throws(call, WireShapeError, `${label} must fail closed`)
  }
  const isOkShape = (record: Record<string, unknown>): record is Record<string, unknown> & { ok: boolean } => record.ok === true
  assert.equal(decodeWire({ ok: true }, 'any', isOkShape).ok, true)
})

test('a malformed projection JSON response lands in the existing store error path without partial data', async () => {
  const previousFetch = globalThis.fetch
  resetStore()
  const seen: ProjectionViewState[] = []
  globalThis.fetch = async () => jsonRes({ run: 42 })
  const unsubscribe = subscribe('session:wire-malformed', snapshot => seen.push(snapshot))
  try {
    await flushMicro()
    const last = seen[seen.length - 1]
    assert.ok(last)
    assert.equal(last.data, null, 'no partially typed projection may be stored')
    assert.match(last.error ?? '', /projection response has an unexpected shape/)
    assert.equal(last.failure?.code, 'error')
    assert.equal(last.loading, false)
  } finally {
    unsubscribe()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a well-formed projection response still loads through the narrowed path', async () => {
  const previousFetch = globalThis.fetch
  resetStore()
  const seen: ProjectionViewState[] = []
  globalThis.fetch = async () => jsonRes({ run: { id: 'case-ok', path: '/ws/runs/case-ok' }, readiness: { state: 'ready' } })
  const unsubscribe = subscribe('session:wire-good', snapshot => seen.push(snapshot))
  try {
    await flushMicro()
    const last = seen[seen.length - 1]
    assert.equal(last?.data?.run?.id, 'case-ok')
    assert.equal(last?.error, null)
  } finally {
    unsubscribe()
    globalThis.fetch = previousFetch
    resetStore()
  }
})
