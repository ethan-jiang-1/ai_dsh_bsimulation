import { test } from 'vitest'
import assert from 'node:assert/strict'
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { fill } from '../../packages/bizsim-pack/src/client/contract/style.ts'
import { briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx'
import { expand, flatText } from '../helpers/cockpit-client-fixture.ts'

const t = (key: string): string => ZH[key] ?? EN[key] ?? key
const render = (node: unknown): string => flatText(expand(node as never))

test('a blocked case shows the block reason and offers no decision options', () => {
  const text = render(briefDocument({
    t: t as never,
    cwd: '/ws',
    sessionId: 's-blocked',
    readonly: true,
    p: {
      run: { id: 'case-blocked', path: '/ws/runs/case-blocked', type: 'decision_review', phase: 'validated', question: 'Proceed?', iteration: 0, schema: 11, updated_at: '2026-11-26T00:00:00.000Z', as_of: '2026-11-26T00:00:00.000Z' },
      readiness: { state: 'ready_with_gaps', completeness: 'complete', evidence: 'ok', judgments: 'settled', missing: [] },
      brief: { call: { recommendation: 'no_go' }, crux: [], change: [], against: null, gaps: [], ask: { question: 'Proceed?', options: ['finalize', 'stop'], recommended: null } },
      missing: [],
      process: { level: 'decision', steps: [], refusals: ['retry cap exhausted'], gates: [], conditions: [] },
      ask: {
        question: 'Proceed?',
        options: ['finalize', 'stop'],
        recommended: null,
        hitl: { type: 'blocked', phase: 'validated', options: '' },
        recorded: null,
      },
      provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: '2026-11-26T00:00:00.000Z' },
      reliability: { evidence: { state: 'unknown' }, panel: { state: 'na' }, validation: { state: 'na' } },
      audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
      final: { path: 'deliverables/FINAL.md', exists: false },
      session: 'linked',
      legacy: false,
      errors: [],
    } as never,
  }))
  // With no reason on the ask, only the block banner explains the state.
  assert.match(text, new RegExp(ZH['brief.blockedNotice'] ?? '该案件已阻塞'))
  assert.match(text, new RegExp(ZH['hitl.blocked'] ?? '已阻塞'))
  // The block banner replaces the decision form: its option labels must be gone.
  assert.doesNotMatch(text, new RegExp(ZH['hitl.option.finalize'] ?? '继续采纳'))
  assert.doesNotMatch(text, new RegExp(ZH['hitl.option.stop'] ?? '停'))
})

test('a legacy case is labelled and offers no new decision', () => {
  const text = render(briefDocument({
    t: t as never,
    cwd: '/ws',
    sessionId: 's-legacy',
    readonly: true,
    p: {
      run: { id: 'cockpit-smoke', path: '/ws/runs/case-legacy', type: 'decision_review', phase: 'closed', question: 'Should the plan hold?', iteration: 0, schema: 8, updated_at: '2026-11-26T00:00:00.000Z', as_of: '2026-11-26T00:00:00.000Z' },
      readiness: { state: 'legacy', completeness: 'legacy', evidence: 'unknown', judgments: 'draft', missing: [] },
      brief: { call: { recommendation: 'conditional_go' }, crux: [], change: [], against: null, gaps: [] },
      missing: [],
      process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
      ask: { question: 'Should the plan hold?', options: [{ label: 'Adopt', consequence: 'ship', protocol_option: 'adopt' }], recommended: null, hitl: null, recorded: { option: 'adopt', owner: 'operator', note: '' } },
      provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: '2026-11-26T00:00:00.000Z' },
      reliability: { evidence: { state: 'unknown' }, panel: { state: 'na' }, validation: { state: 'na' } },
      audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
      final: { path: 'deliverables/FINAL.md', exists: true },
      session: 'linked',
      legacy: true,
      errors: [],
    } as never,
  }))
  assert.match(text, new RegExp(ZH['brief.legacyNotice'] ?? '旧版本案件'))
  assert.doesNotMatch(text, new RegExp(ZH['hitl.option.adopt'] ?? '采纳'))
})

test('a not-ready run waiting on a human says so instead of claiming progress', () => {
  const text = render(briefNotReady({
    t: t as never,
    p: {
      run: { id: 'case-intake', path: '/ws/runs/case-intake', type: 'stress_test', phase: 'intake', question: null, iteration: 0, schema: 11, updated_at: '2026-11-26T00:00:00.000Z', as_of: '2026-11-26T00:00:00.000Z' },
      readiness: { state: 'not_ready', completeness: 'missing:brief', evidence: 'unknown', judgments: 'draft', missing: [] },
      brief: null,
      missing: [],
      process: { level: 'stress', steps: [], refusals: [], gates: [], conditions: [] },
      ask: { question: null, options: [], recommended: null, hitl: { type: 'frame_run', phase: 'intake', options: '' }, recorded: null },
      provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: '2026-11-26T00:00:00.000Z' },
      reliability: { evidence: { state: 'unknown' }, panel: { state: 'na' }, validation: { state: 'na' } },
      audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
      final: { path: 'deliverables/FINAL.md', exists: false },
      session: 'linked',
      legacy: false,
      errors: [],
    } as never,
    readonly: false,
    inputActions: null,
  } as never))
  assert.match(text, new RegExp(ZH['brief.notReadyWaiting'] ?? '等你确认'))
  assert.doesNotMatch(text, new RegExp(ZH['brief.notReadyLead'] ?? '仍在推进中'))
})

test('the frame_run revise option describes its own checkpoint', () => {
  const zh = fill(ZH['hitl.consequence.revise'] ?? '', {})
  const en = fill(EN['hitl.consequence.revise'] ?? '', {})
  assert.equal(zh, '修订后重新进入该检查点')
  assert.equal(en, 'Revise, then return to this checkpoint')
  assert.doesNotMatch(zh, /采纳/)
})
