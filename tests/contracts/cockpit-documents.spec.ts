import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadClientBundle, textOf as sharedTextOf, type TestProps } from '../helpers/client-bundle.ts'
import { childrenOf, hooksRuntime, settle, withInertHooks } from '../helpers/client-hooks.ts'
import { AskOptions } from '../../packages/bizsim-pack/src/client/contract/primitives.tsx'
import type {
  AskOptionItem,
  CaseRunRow,
  OpenDocumentFn,
  ProcessDetail,
  ProcessGateEntry,
  ProcessPhaseEntry,
  ProjectionBrief,
  ProjectionData,
  Translator,
  ValidationCondition,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'
import type { DecisionBrief } from '../../packages/bizsim-pack/src/lib/brief-core.ts'
import type { RunState } from '../../packages/bizsim-pack/src/lib/state.ts'
import type { CaseRunRow as ServerCaseRunRow } from '../../packages/bizsim-pack/src/cockpit/cases.ts'
import { buildProcessDetail, type ProcessDetail as ServerProcessDetail } from '../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection, type RunProjection } from '../../packages/bizsim-pack/src/cockpit/projection.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { BP, at } from '../helpers/paths.ts'

const BUNDLE = at('packages', 'bizsim-pack', 'lib', 'client.js')
const t: Translator = key => (key === 'brief.final' ? 'FINAL' : key)

interface DocNode {
  type?: unknown
  props?: TestProps
  kids?: unknown[]
  [key: string]: unknown
}

type DocTree = DocNode | string | number | boolean | null | undefined | DocTree[]

function isDocRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRenderFn(value: unknown): value is (props: Record<string, unknown>) => unknown {
  return typeof value === 'function'
}

function optStr(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function withRawProp<T extends object>(target: T, key: string, value: unknown): T {
  Reflect.set(target, key, value)
  return target
}

function withoutRawProp<T extends object>(target: T, key: string): T {
  Reflect.deleteProperty(target, key)
  return target
}

function toClientCaseRow(row: ServerCaseRunRow): CaseRunRow {
  return {
    slug: row.slug,
    path: row.path,
    phase: row.phase ?? undefined,
    status: row.status ?? undefined,
    pending: row.pending ?? undefined,
    ready: row.ready ?? undefined,
    question: row.question,
    recommendation: optStr(row.recommendation),
    updatedAt: row.updatedAt ?? undefined,
    session: row.session,
    sessionId: row.sessionId ?? undefined,
    isRun: row.isRun,
    error: row.error ?? undefined,
  }
}

function toClientBrief(brief: DecisionBrief): ProjectionBrief {
  return {
    schema: optStr(brief.schema),
    call: brief.call
      ? {
        recommendation: optStr(brief.call.recommendation),
        confidence: optStr(brief.call.confidence),
        confidence_reason: optStr(brief.call.confidence_reason),
        owner: optStr(brief.call.owner),
        clock: optStr(brief.call.clock),
        reversibility: optStr(brief.call.reversibility),
        review_date: optStr(brief.call.review_date),
        trigger: optStr(brief.call.trigger),
      }
      : undefined,
    crux: (brief.crux ?? []).map(item => ({
      id: optStr(item.id),
      claim: optStr(item.claim),
      why: optStr(item.why),
      falsifier: optStr(item.falsifier),
      status: optStr(item.status),
      refs: Array.isArray(item.refs) ? item.refs.filter((r): r is string => typeof r === 'string') : undefined,
    })),
    against: brief.against
      ? {
        dissent: (brief.against.dissent ?? []).map(item => ({
          lens: optStr(item.lens),
          claim: optStr(item.claim),
          what_would_resolve: optStr(item.what_would_resolve),
          resolved_by: optStr(item.resolved_by),
        })),
        red_team: (brief.against.red_team ?? []).map(item => ({
          failure_mode: optStr(item.failure_mode),
          kill_criterion: optStr(item.kill_criterion),
        })),
      }
      : undefined,
    gaps: (brief.gaps ?? []).map(item => ({
      gap: optStr(item.gap),
      impact: optStr(item.impact),
      why: optStr(item.why),
      route: optStr(item.route),
      owner: optStr(item.owner),
      due: optStr(item.due),
      critical: typeof item.critical === 'boolean' ? item.critical : undefined,
    })),
    instrument: brief.instrument
      ? {
        not_done: optStr(brief.instrument.not_done),
        validation: brief.instrument.validation
          ? {
            conditions: (brief.instrument.validation.conditions ?? []).map(c => ({
              id: optStr(c.id),
              severity: optStr(c.severity),
              status: optStr(c.status),
              text: optStr(c.text),
            })),
          }
          : undefined,
      }
      : undefined,
    ask: brief.ask
      ? {
        question: optStr(brief.ask.question) ?? null,
        recommended: optStr(brief.ask.recommended) ?? null,
        options: (brief.ask.options ?? []).map((o): AskOptionItem => ({
          label: optStr(o.label),
          protocol_option: optStr(o.protocol_option),
          consequence: optStr(o.consequence),
        })),
      }
      : undefined,
  }
}

function toClientReliability(rel: RunProjection['reliability']): NonNullable<ProjectionData['reliability']> {
  if (rel.panel.state !== 'ok') return { evidence: rel.evidence, panel: rel.panel, validation: rel.validation }
  const dist: Record<string, number> = {}
  for (const [k, v] of Object.entries(rel.panel.distribution)) {
    if (typeof v === 'number') dist[k] = v
  }
  return {
    evidence: rel.evidence,
    panel: { state: 'ok', seats: rel.panel.seats, distribution: dist },
    validation: rel.validation,
  }
}

function toClientProjection(proj: RunProjection): ProjectionData {
  return {
    run: proj.run,
    readiness: proj.readiness,
    brief: proj.brief ? toClientBrief(proj.brief) : null,
    missing: proj.missing,
    process: {
      level: proj.process.level,
      steps: proj.process.steps,
      refusals: proj.process.refusals,
      gates: proj.process.gates,
      conditions: proj.process.conditions.filter((c): c is ValidationCondition => isDocRecord(c)),
    },
    ask: {
      question: optStr(proj.ask.question) ?? null,
      recommended: optStr(proj.ask.recommended) ?? null,
      hitl: proj.ask.hitl,
      recorded: proj.ask.recorded,
      options: proj.ask.options.filter((o): o is AskOptionItem => isDocRecord(o)),
    },
    provenance: {
      source_digest: optStr(proj.provenance.source_digest) ?? null,
      sources: proj.provenance.sources,
      reviewed_by: proj.provenance.reviewed_by,
      as_of: proj.provenance.as_of,
    },
    reliability: toClientReliability(proj.reliability),
    audit: proj.audit,
    final: proj.final,
    session: proj.session,
    legacy: proj.legacy,
    errors: proj.errors,
  }
}

function toScalarParams(raw: unknown): Readonly<Record<string, string | number>> | undefined {
  if (!isDocRecord(raw)) return undefined
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' || typeof v === 'number') out[k] = v
  }
  return out
}

function toClientProcessDetail(detail: ServerProcessDetail): ProcessDetail {
  return {
    scope: detail.scope,
    phases: detail.phases.map((ph): ProcessPhaseEntry => ({
      id: ph.id,
      stage: ph.stage,
      state: ph.state,
      summary: ph.summary ? { key: ph.summary.key, params: toScalarParams(ph.summary.params) } : undefined,
      exception: ph.exception ? { key: ph.exception.key, params: toScalarParams(ph.exception.params) } : undefined,
      gates: ph.gates.map((g): ProcessGateEntry => ({
        gate: g.gate,
        last: g.last ?? '',
        attempts: g.attempts,
        fails: g.fails,
      })),
    })),
    gates: detail.gates,
    verdicts: detail.verdicts.map(v => ({
      lens: v.lens,
      verdict: optStr(v.verdict),
      confidence: typeof v.confidence === 'number' ? v.confidence : undefined,
      dissent: v.dissent,
    })),
    pev: {
      iteration: detail.pev.iteration ?? undefined,
      verdict: detail.pev.verdict ?? undefined,
      findings: detail.pev.findings,
      items: detail.pev.items,
    },
    hitl: detail.hitl,
    checks: detail.checks,
    truncated: detail.truncated,
    errors: detail.errors,
    subagents: detail.subagents,
  }
}

// The documents suite joins with a space and reads label/value/title props; the
// extractor is shared, these two lines are the only document-specific shape.
const textOf = (node: unknown): string => sharedTextOf(node, { separator: ' ', props: true })
const loadBundle = () => loadClientBundle({ assertReactId: false }).exported

const projection: ProjectionData = {
  run: { id: 'case-a', as_of: '2026-10-27T00:00:00.000Z' },
  brief: {
    call: { recommendation: 'go', confidence: 'high', confidence_reason: 'the pilot clears the bar', owner: 'CEO', clock: 'Q1' },
    crux: [{ claim: 'pricing holds', why: 'two paid pilots', refs: ['B-001'] }],
    change: [{ variable: 'price', current: '10', threshold: '12', effect: '+1', unit: 'EUR', period: 'month', source: 'B-001' }],
    against: {
      dissent: [{ lens: 'finance', claim: 'too rich', what_would_resolve: 'one more pilot' }],
      red_team: [{ failure_mode: 'churn', kill_criterion: '>5%' }],
    },
    gaps: [{ gap: 'churn sample', critical: true, owner: 'lead', route: 'research', due: 'Q2' }],
    ask: {
      question: 'Which route?',
      options: [{ label: 'Go', protocol_option: 'go', consequence: 'close the case' }],
      recommended: 'go',
      recorded: null,
    },
    instrument: { not_done: 'no sample' },
  },
  process: { steps: [{ id: 'intake', state: 'done' }] },
  provenance: { sources: ['SRC-1'] },
  audit: { dids: 2, decisions: 3 },
  final: { path: 'deliverables/FINAL.md', exists: true },
  errors: [],
  legacy: false,
}

const process: ProcessDetail = {
  scope: { kind: 'simulated', counts: {} },
  phases: [
    withRawProp(
      {
        id: 'intake',
        state: 'current',
        gates: [withoutRawProp({ gate: 'frame', last: 'PASS', attempts: 1, fails: 0 }, 'fails')],
      },
      'artifacts',
      [{ id: 'GOAL.md', present: true }],
    ),
  ],
  verdicts: [{ lens: 'finance', verdict: 'conditional', confidence: 3, dissent: 'pricing' }],
  pev: { iteration: 1, verdict: 'pass', findings: { total: 2, minor: 1, major: 1, critical: 0 }, items: [{ id: 'F-1', severity: 'major', summary: 'fix the unit' }] },
  hitl: [{ id: 'DEC-1', type: 'review_route', option: 'finalize', owner: 'user', status: 'confirmed' }],
  checks: { total: 5, shown: 5 },
  truncated: false,
}

test('the brief document renders a projection without a fetch or a model', () => {
  const b = loadBundle()
  const tree = expandDocTree(b.briefDocument({ t, p: projection, cwd: '/tmp/case', sessionId: null }))
  const text = textOf(tree)
  assert.match(text, /the pilot clears the bar/)
  assert.match(text, /pricing holds/)
  assert.match(text, /Which route\?/)
  assert.match(text, /FINAL/)
  assert.match(text, /\bgo\b/)
})

test('the Brief renders noRecommendation for an empty recommended', () => {
  const ask = {
    question: 'Which route?',
    options: [
      { label: 'Go', protocol_option: 'go', consequence: 'close the case' },
      { label: 'Hold', protocol_option: 'hold', consequence: 'wait' },
    ],
  }
  const empty = textOf(withInertHooks(() => expandDocTree(AskOptions({ t, ask: { ...ask, recommended: '' }, footnote: 'answer' }))))
  assert.match(empty, /ask\.noRecommendation/, 'the no-recommendation copy is reachable')
  assert.doesNotMatch(empty, /view\.recommended: /, 'no option is tagged')

  const recommended = textOf(withInertHooks(() => expandDocTree(AskOptions({ t, ask: { ...ask, recommended: 'Go' }, footnote: 'answer' }))))
  assert.match(recommended, /view\.recommended/, 'a valid recommendation still tags its option')
})

test('the Decision view document renders call, dissent, gaps, and evidence', () => {
  const b = loadBundle()
  const tree = expandDocTree(b.decisionDocument({ t, p: projection, cwd: '/tmp/case' }))
  const text = textOf(tree)
  assert.match(text, /case-a/)
  assert.match(text, /pricing holds/)
  assert.match(text, /finance: too rich/)
  assert.match(text, /churn sample \(critical\)/)
  assert.match(text, /FINAL/)
  assert.match(text, /SRC-1/)
})

/** Walk the rendered React element tree; document builders return pure React trees. */
function findElement(node: unknown, predicate: (node: DocNode) => boolean): DocNode | null {
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElement(child, predicate)
      if (hit) return hit
    }
    return null
  }
  if (isDocRecord(node) && predicate(node)) return node
  for (const child of childrenOf(node)) {
    const hit = findElement(child, predicate)
    if (hit) return hit
  }
  return null
}

/** Freeze the clock near the fixture instant; relative copy must not expire with today. */
function patchNow(iso: string): () => void {
  const original = Date.now
  Date.now = () => Date.parse(iso)
  return () => { Date.now = original }
}

test('the Decision view dates the document in relative copy and keeps the raw ISO on the element', () => {
  const b = loadBundle()
  const restore = patchNow('2026-10-30T00:00:00.000Z')
  let tree: DocTree
  try {
    tree = expandDocTree(b.decisionDocument({ t, p: projection, cwd: '/tmp/case', locale: 'zh' }))
  } finally {
    restore()
  }
  const time = findElement(tree, node => node.type === 'time')
  assert.ok(time, 'the header carries a time element')
  assert.equal(time.props?.dateTime, projection.run?.as_of)
  assert.equal(time.props?.title, projection.run?.as_of)
  // Only the element's own copy is visible; the raw ISO is an attribute.
  const visible = childrenOf(time).map(textOf).join(' ')
  assert.doesNotMatch(visible, /2026-10-27T00:00:00\.000Z/, 'the visible copy is relative, not the raw ISO')
  assert.match(visible, /天前|昨天/)
})

test('the process document renders phases, verdicts, PEV, HITL, and checks', () => {
  const b = loadBundle()
  const tree = expandDocTree(b.processDocument({ t, p: projection, d: process }))
  const text = textOf(tree)
  assert.match(text, /intake/)
  assert.match(text, /finance/)
  assert.match(text, /F-1 major — fix the unit/)
  assert.match(text, /DEC-1/)
  assert.match(text, /5 → 5/)
})

const executiveDict: Record<string, string> = {
  'process.stage.rework': '返工',
  'process.stage.done': '完成',
  'process.summary.basisStats': '数据 {total} 条：可用 {usable} / 有条件 {conditional} / 缺 {missing} / 冲突 {conflicting}',
  'process.techDetail': '技术明细',
  'process.techSummary': '{attempts} 次校验，{fails} 次未通过',
  'process.reliability': '可靠性',
  'process.reliabilityEvidence': '证据 {usable}/{total}',
  'process.reliabilityPanel': '独立评审 {seats} 席',
  'process.reliabilityValidation': '验证 {verdict}',
  'process.verdict.fail': '未通过',
  'brief.against': '反方',
  'brief.againstDissent': '反对',
  'brief.gaps': '还不知道的',
  'brief.impact': '影响',
  'brief.gapOwner': '负责人',
  'brief.gapDue': '期限',
  'brief.next': '下一步',
  'brief.hitl': '待你决定：{type}',
  'brief.falsifier': '什么会推翻',
  'crux.verified': '已验证',
  'hitl.candidate_disposition': '采纳决定',
  'hitl.option.finalize': '继续采纳',
  'hitl.owner.user': '人工',
  'hitl.status.confirmed': '已确认',
  'reversibility.two_way': '可逆',
}
const executiveT: Translator = key => executiveDict[key] ?? key

function textWithoutDetails(node: unknown): string {
  if (node === null || node === undefined) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textWithoutDetails).join(' ')
  if (isDocRecord(node) && node.type === 'details') return ''
  return childrenOf(node).map(textWithoutDetails).join(' ')
}

test('the executive brief carries the countercase, gaps, reliability, and the next step', () => {
  const b = loadBundle()
  const p: ProjectionData = {
    ...projection,
    reliability: {
      evidence: { total: 4, usable: 2, conditional: 1, missing: 1, state: 'gaps' },
      panel: { seats: 3, state: 'ok', distribution: { support: 1, conditional: 1, oppose: 1, other: 0 } },
      validation: { verdict: 'fail', iteration: 'iter-1', state: 'fail' },
    },
    brief: {
      ...projection.brief,
      crux: [{ claim: 'pricing holds', status: 'verified', falsifier: 'a price cut', why: 'two paid pilots' }],
    },
    ask: { ...projection.brief!.ask, hitl: { type: 'candidate_disposition', phase: 'reviewed', options: '' } },
  }
  const tree = expandDocTree(b.briefDocument({ t: executiveT, p, cwd: '/tmp/case', sessionId: null }))
  const text = textOf(tree)
  assert.match(text, /反方/)
  assert.match(text, /反对 finance/)
  assert.match(text, /还不知道的/)
  assert.match(text, /churn sample/)
  assert.match(text, /可靠性/)
  assert.match(text, /证据 3\/4/)
  assert.match(text, /独立评审 3 席/)
  assert.match(text, /验证 未通过/)
  assert.match(text, /已验证/)
  assert.match(text, /什么会推翻/)
  assert.match(text, /下一步/)
  assert.match(text, /待你决定：采纳决定/)
  assert.ok(
    findElement(tree, n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-cov-bar')),
    'briefDocument renders EvidenceCoverageBar',
  )
})

test('the process document keeps gate detail out of the main list', () => {
  const b = loadBundle()
  const d: ProcessDetail = {
    ...process,
    phases: [withRawProp({
      id: 'basis',
      state: 'done',
      stage: 'rework',
      summary: { key: 'basisStats', params: { total: 4, usable: 2, conditional: 1, missing: 1, conflicting: 0 } },
      exception: undefined,
      gates: [{ gate: 'check:basis', last: 'PASS', attempts: 2, fails: 1 }],
    }, 'artifacts', [])],
    gates: [withRawProp({ gate: 'check:basis', last: 'PASS', attempts: 2, fails: 1 }, 'gate', 'check:basis')],
  }
  const tree = expandDocTree(b.processDocument({ t: executiveT, p: projection, d }))
  const main = textWithoutDetails(tree)
  assert.match(main, /返工/)
  assert.match(main, /数据 4 条/)
  assert.doesNotMatch(main, /check:/)
  assert.doesNotMatch(main, /PASS|FAIL/)
  const detail = textOf(tree)
  assert.match(detail, /check:basis/)
  assert.match(detail, /技术明细/)
})

test('processDocument renders self-heal summary and breaker notice above details without raw gate codes (R-042)', () => {
  const b = loadBundle()
  const dict: Record<string, string> = {
    ...executiveDict,
    'process.selfHealFixed': '本轮门禁拦截并自动修正 {count} 次',
    'process.selfHealBreakerActive': '保护暂停（{kind} · {gate}，{count}/{threshold}）',
    'process.selfHealBreakerWarn': '重试提醒（{kind} · {gate}，{count}/{threshold}）',
    'process.breakerKind.gate': '门槛核验',
    'process.breakerKind.tool': '工具调用',
    'process.breakerGate.brief': '决策简报',
    'process.breakerGate.default': '当前核验',
    'process.breakerDetailLabel': '熔断签名',
  }
  const tHeal: Translator = key => dict[key] ?? key
  const d: ProcessDetail = {
    ...process,
    phases: [withRawProp({
      id: 'basis',
      state: 'done',
      stage: 'done',
      summary: { key: 'basisStats', params: { total: 4, usable: 4, conditional: 0, missing: 0, conflicting: 0 } },
      exception: undefined,
      gates: [
        { gate: 'check:basis', last: 'PASS', attempts: 3, fails: 2 },
        { gate: 'check:panel', last: 'FAIL', attempts: 1, fails: 1 },
      ],
    }, 'artifacts', [])],
    gates: [
      withRawProp({ gate: 'check:basis', attempts: 3, fails: 2, last: 'PASS' }, 'gate', 'check:basis'),
      withRawProp({ gate: 'check:panel', attempts: 1, fails: 1, last: 'FAIL' }, 'gate', 'check:panel'),
    ],
  }
  const pWithBreaker: ProjectionData = {
    ...projection,
    breaker: {
      active: true,
      kind: 'gate',
      gate: 'brief',
      signature: 'gate:brief:abc123',
      count: 3,
      threshold: 3,
    },
  }
  const tree = expandDocTree(b.processDocument({ t: tHeal, p: pWithBreaker, d }))
  const main = textWithoutDetails(tree)
  assert.match(main, /本轮门禁拦截并自动修正 2 次/, 'counts only resolved auto-fixed failures')
  assert.match(main, /保护暂停（门槛核验 · 决策简报，3\/3）/)
  assert.doesNotMatch(main, /check:/)
  assert.doesNotMatch(main, /gate:brief:abc123/)
  assert.doesNotMatch(main, /PASS|FAIL/)
  const detail = textOf(tree)
  assert.match(detail, /gate:brief:abc123/, 'raw breaker signature stays inside details.bsim-tech')
})

test('the cases home groups by what the manager must do', () => {
  const b = loadBundle()
  const groups = b.groupCases([
    { workspace: {}, row: { path: '/ws/runs/c1', pending: 'candidate_disposition', phase: 'reviewed' } },
    { workspace: {}, row: { path: '/ws/runs/c2', phase: 'simulated' } },
    { workspace: {}, row: { path: '/ws/runs/c3', phase: 'closed' } },
  ])
  assert.equal(groups.needsYou.length, 1)
  assert.equal(groups.active.length, 1)
  assert.equal(groups.closed.length, 1)
})

test('the process tab translates HITL enums and hides an empty summary', () => {
  const b = loadBundle()
  const d: ProcessDetail = {
    ...process,
    phases: [withRawProp({ id: 'candidates', state: 'n/a', stage: 'na', summary: undefined, exception: undefined, gates: [] }, 'artifacts', [])],
  }
  const text = textOf(expandDocTree(b.processDocument({ t: executiveT, p: projection, d })))
  assert.match(text, /继续采纳 · 人工 · 已确认/)
  assert.doesNotMatch(text, /候选已生成/)
})

test('the brief translates reversibility and does not repeat the recommendation', () => {
  const b = loadBundle()
  const p: ProjectionData = {
    ...projection,
    brief: { ...projection.brief, call: { ...projection.brief?.call, reversibility: 'two_way' } },
  }
  const text = textOf(expandDocTree(b.briefDocument({ t: executiveT, p, cwd: '/tmp/case', sessionId: null })))
  assert.match(text, /可逆/)
  assert.doesNotMatch(text, /推荐: /)
})

test('an unreadable brief is named as unreadable, not missing', () => {
  const b = loadBundle()
  const tree = expandDocTree(b.briefNotReady({
    t,
    p: {
      readiness: { state: 'not_ready', completeness: 'unreadable:brief' },
      missing: [{ field: 'brief', why: 'assessment/DECISION.json is unreadable: Unexpected end of JSON input' }],
    },
    cwd: '/tmp/case',
    sessionId: 'session-1',
  }))
  const text = textOf(tree)
  assert.match(text, /brief\.unreadable/)
  assert.match(text, /Unexpected end of JSON input/)
  assert.doesNotMatch(text, /brief\.notReady/)
})

test('both cockpit documents use the shared not-ready renderer', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(source, /brief\.unreadable/)
  const statusStart = source.indexOf('function renderCaseStatusOrNotReady(')
  assert.ok(statusStart >= 0, 'function renderCaseStatusOrNotReady( is missing')
  const statusNext = source.indexOf('\nfunction ', statusStart + 10)
  const statusBody = source.slice(statusStart, statusNext >= 0 ? statusNext : undefined)
  assert.match(statusBody, /briefNotReady\(/, 'renderCaseStatusOrNotReady( does not delegate to briefNotReady')
  for (const fn of ['function Brief(', 'function DecisionView(']) {
    const start = source.indexOf(fn)
    assert.ok(start >= 0, `${fn} is missing`)
    const nextFn = source.indexOf('\nfunction ', start + 10)
    const body = source.slice(start, nextFn >= 0 ? nextFn : undefined)
    assert.match(body, /renderCaseStatusOrNotReady\(/, `${fn} does not use the shared renderer`)
  }
})

test('the Brief and Decision documents skip non-object against rows instead of crashing', () => {
  const b = loadBundle()
  const badAgainst: NonNullable<ProjectionBrief['against']> = {}
  withRawProp(badAgainst, 'dissent', [null])
  withRawProp(badAgainst, 'red_team', ['not an object'])
  const hostile: ProjectionData = {
    ...projection,
    brief: { ...projection.brief, against: badAgainst },
  }
  const briefTree = expandDocTree(b.briefDocument({ t, p: hostile, cwd: '/tmp/case', sessionId: null }))
  assert.ok(textOf(briefTree).length > 0, 'the Brief renders with no usable against row')
  assert.equal(typeof b.decisionDocument, 'function', 'the bundle still exports the Decision view')
  const decisionTree = expandDocTree(b.decisionDocument({ t, p: hostile, cwd: '/tmp/case' }))
  assert.ok(textOf(decisionTree).length > 0, 'the Decision view renders with no usable against row')
})

function makeCaseDir({ runId = 'case-guard', symlinkDeliverables = false, withDecision = true } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-final-guard-'))
  const runDir = path.join(base, 'workspace', 'runs', runId)
  fs.mkdirSync(runDir, { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    run_id: runId,
    run_type: 'quick_review',
    run_schema_version: 11,
    agent_pack: { name: 'dsh-bizsim-pack', version: '0.7.3', digest: '0'.repeat(64) },
    created_with: '0.5.6',
    phase: 'reviewed',
    iteration: 1,
    status: 'draft_by_agent',
    bp_sha256: '0'.repeat(64),
    basis_digest: null,
    active_decision: null,
    active_candidate: null,
    session_id: null,
    created_at: '2026-11-27T00:00:00.000Z',
    updated_at: '2026-11-27T00:00:00.000Z',
    revision: 1,
  }))
  fs.writeFileSync(path.join(runDir, 'RUN_RECORD.md'), '# Run\n')
  if (withDecision) {
    fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'assessment', 'DECISION.json'), JSON.stringify({
      schema: 'decision-brief/1',
      call: {
        recommendation: 'go',
        confidence: 'medium',
        confidence_reason: 'pilot supported',
        owner: 'CEO',
        clock: 'Q1',
        reversibility: 'two_way',
        review_date: '2026-12-31',
        trigger: 'margin < 10%',
      },
      crux: [{ claim: 'demand holds', status: 'verified', falsifier: 'churn > 5%', why: 'pilot data', refs: ['B-001'] }],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [{ gap: 'scale cost', critical: false, owner: 'ops', route: 'monitor', due: 'Q2' }],
      ask: { question: 'Proceed?', options: [{ label: 'Go', protocol_option: 'finalize', consequence: 'close' }], recommended: 'Go', recorded: null },
      instrument: { not_done: '' },
    }))
  }
  if (symlinkDeliverables) {
    const outside = path.join(base, 'outside-secret')
    fs.mkdirSync(outside, { recursive: true })
    fs.writeFileSync(path.join(outside, 'FINAL.md'), 'OUTSIDE SECRET\nNever serve this.\n')
    fs.symlinkSync(outside, path.join(runDir, 'deliverables'), 'dir')
  }
  return { base, runDir }
}

function expandDocTree(node: unknown): DocTree {
  if (node === null || node === undefined || typeof node !== 'object') {
    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') return node
    return null
  }
  if (Array.isArray(node)) return node.map(expandDocTree)
  const rec = isDocRecord(node) ? node : {}
  const rawProps = isDocRecord(rec.props) ? rec.props : undefined
  if (isRenderFn(rec.type)) {
    const typeFn = rec.type
    const kids = childrenOf(node)
    const extra = kids.length === 1 ? { children: kids[0] } : (kids.length > 1 ? { children: kids } : {})
    const props: Record<string, unknown> = {
      ...(rawProps ?? {}),
      ...(rawProps?.children !== undefined ? {} : extra),
    }
    return expandDocTree(withInertHooks(() => typeFn(props)))
  }
  const kids = childrenOf(node).map(expandDocTree)
  return {
    ...rec,
    props: { ...(rawProps ?? {}), children: kids },
    kids,
  }
}

test('FinalLink and openDocument refuse symlinked or blocked final deliverables instead of handing to openResource', () => {
  const b = loadBundle()
  const { base, runDir } = makeCaseDir({ runId: 'case-symlink', symlinkDeliverables: true, withDecision: true })
  try {
    const rawProj = buildProjection(runDir)
    assert.equal(rawProj.final.exists, false, 'projection must mark escaped symlink FINAL as non-existent')
    assert.ok(rawProj.errors.some(e => e.includes('deliverables/FINAL.md')), 'projection reports containment refusal')
    const proj = toClientProjection(rawProj)

    const openedResources: Array<{ address: string; opts?: { preferNewPane?: boolean | undefined } | undefined }> = []
    interface RegEntry {
      name?: unknown
      inject?: unknown
      component: unknown
    }
    const registrations: RegEntry[] = []
    b.apply({
      effect: (fn) => { fn() },
      locale: { bind: () => t, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-sym': { cwd: runDir } } }) }, create: async () => 's-sym' },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        openTab: () => {},
        openResource: (address, opts) => { openedResources.push({ address, opts }) },
      },
      slots: {
        inject: (_name, cb) => cb(),
        register: (opts, component) => { registrations.push({ ...opts, component }); return () => {} },
      },
    })
    const viewReg = registrations.find(r => r.name === 'conversation.view')
    assert.ok(viewReg && typeof viewReg.inject === 'function')
    const injectFn = viewReg.inject as (sid: string) => { openDocument?: OpenDocumentFn }
    const viewInject = injectFn('s-sym')

    for (const rawTree of [
      b.briefDocument({ t, p: proj, cwd: runDir, sessionId: 's-sym', openDocument: viewInject.openDocument }),
      b.decisionDocument({ t, p: proj, cwd: runDir, sessionId: 's-sym', openDocument: viewInject.openDocument }),
      b.processDocument({ t, p: proj, d: process, cwd: runDir, sessionId: 's-sym', openDocument: viewInject.openDocument }),
      b.briefNotReady({ t, p: proj, cwd: runDir, sessionId: 's-sym', openDocument: viewInject.openDocument }),
    ]) {
      const tree = expandDocTree(rawTree)
      const link = findElement(tree, n => n.type === 'a' && n.props?.className === 'bsim-link')
      if (link && typeof link.props?.onClick === 'function') {
        link.props.onClick({ preventDefault: () => {} })
      }
      assert.equal(link, null, 'blocked symlink FINAL must not render a clickable FINAL anchor')
    }
    assert.equal(openedResources.length, 0, 'blocked symlink FINAL must never invoke openResource')
  } finally {
    loadBundle()
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('briefNotReady omits FinalLink when deliverables FINAL.md does not exist', () => {
  const b = loadBundle()
  const { base, runDir } = makeCaseDir({ runId: 'case-notready', symlinkDeliverables: false, withDecision: false })
  try {
    const rawProj = buildProjection(runDir)
    assert.equal(rawProj.readiness.state, 'not_ready')
    assert.equal(rawProj.final.exists, false)
    const proj = toClientProjection(rawProj)

    const openCalls: Array<{ sid: string; rpath: string; rel: string }> = []
    const openDocument: OpenDocumentFn = (sid, rpath, rel) => { openCalls.push({ sid, rpath, rel }); return true }
    const tree = expandDocTree(b.briefNotReady({ t, p: proj, cwd: runDir, sessionId: 's-nr', openDocument }))
    const link = findElement(tree, n => n.type === 'a' && n.props?.className === 'bsim-link')
    assert.equal(link, null, 'not_ready case without FINAL.md must omit FinalLink')

    const procTree = expandDocTree(b.processDocument({ t, p: proj, d: process, cwd: runDir, sessionId: 's-nr', openDocument }))
    const procLink = findElement(procTree, n => n.type === 'a' && n.props?.className === 'bsim-link')
    assert.equal(procLink, null, 'ProcessTab footer must omit FinalLink when FINAL.md does not exist')
    assert.equal(openCalls.length, 0)
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('buildProcessDetail and ProcessTab share the exact subagents contract shape', () => {
  const b = loadBundle()
  const { base, runDir } = makeCaseDir({ runId: 'case-subagent-contract', withDecision: true })
  const statePath = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as RunState
  state.session_id = 'session-lead-1'
  fs.writeFileSync(statePath, JSON.stringify(state))

  const sessionsDir = path.join(base, 'dsh-home', 'sessions')
  const parentDir = path.join(sessionsDir, 'default-group', 'session-lead-1')
  fs.mkdirSync(parentDir, { recursive: true })
  fs.writeFileSync(path.join(parentDir, 'session.v4.jsonl'), [
    JSON.stringify({ type: 'session', id: 'session-lead-1', agentPreset: 'lead', cwd: base }),
    JSON.stringify({ type: 'subagent/catalog', data: { version: 0, childId: 'session-sub-1', childCreatedAt: 1, mode: 'one-shot', label: 'market-analyst' } }),
  ].join('\n') + '\n')
  const subDir = path.join(sessionsDir, 'default-group', 'session-sub-1')
  fs.mkdirSync(subDir, { recursive: true })
  fs.writeFileSync(path.join(subDir, 'session.v4.jsonl'), [
    JSON.stringify({ type: 'session', id: 'session-sub-1', parentSession: 'session-lead-1', origin: 'subagent', agentPreset: 'analyst' }),
    JSON.stringify({ type: 'subagent/descriptor', seq: 0, time: 1, data: { version: 3, mode: 'one-shot', label: 'market-analyst' } }),
  ].join('\n') + '\n')

  const outsideSub = path.join(base, 'outside-sub')
  fs.mkdirSync(outsideSub, { recursive: true })
  fs.writeFileSync(path.join(outsideSub, 'session.v4.jsonl'), JSON.stringify({
    type: 'session', id: 'session-sym-escape', parentSession: 'session-lead-1', origin: 'subagent',
  }) + '\n')
  fs.symlinkSync(outsideSub, path.join(sessionsDir, 'default-group', 'session-sym-escape'), 'dir')
  state.subagents = [{ sessionId: 'session-explicit-2', mode: 'continuable', role: 'risk-reviewer' }]

  try {
    const proj = toClientProjection(buildProjection(runDir))
    const detail = buildProcessDetail(runDir, state, { sessionsDir })
    assert.deepEqual(detail.subagents, [
      { sessionId: 'session-explicit-2', mode: 'continuable', role: 'risk-reviewer', available: false },
      { sessionId: 'session-sub-1', mode: 'one-shot', role: 'market-analyst', available: true },
    ], 'buildProcessDetail must emit bounded subagents matching child session logs and state.subagents without following symlinks')

    const opened: Array<{ address: string; opts?: { preferNewPane?: boolean | undefined } | undefined }> = []
    const tree = expandDocTree(b.processDocument({
      t,
      p: proj,
      d: toClientProcessDetail(detail),
      cwd: runDir,
      sessionId: 'session-lead-1',
      openResource: (address, opts) => { opened.push({ address, opts }); return true },
    }))
    const subBtn = findElement(tree, n => n.type === 'button' && textOf(n).includes('market-analyst'))
    assert.ok(subBtn, 'ProcessTab renders clickable button from real buildProcessDetail subagents output')
    subBtn.props?.onClick?.()
    assert.deepEqual(opened, [{
      address: 'dsh-resource://subagentchat/session/session-sub-1?parent=session-lead-1&mode=one-shot',
      opts: { preferNewPane: true },
    }])
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('not-ready brief explains human gaps, offers draft CTA, and folds technical schema fields', () => {
  const b = loadBundle()
  const drafts: string[] = []
  const views: Array<{ view: string; arg: string }> = []
  const p: ProjectionData = {
    run: { id: 'case-nr', phase: 'simulated' },
    readiness: { state: 'not_ready', completeness: 'missing:brief' },
    missing: [
      { field: 'brief', why: 'assessment/DECISION.json is missing' },
      { field: 'criteria', why: 'criteria missing' },
      { field: 'change[0].effect_kind', why: 'missing effect_kind' },
      { field: 'gaps[0].route_kind', why: 'missing route_kind' },
      { field: 'provenance.source_basis_digest', why: 'missing source_basis_digest' },
    ],
    final: { exists: false },
  }
  const tree = expandDocTree(b.briefNotReady({
    t,
    p,
    cwd: '/tmp/case-nr',
    sessionId: 'session-nr',
    inputActions: { setDraft: (text: string) => { drafts.push(text) } },
    openView: (view: string, arg: string) => { views.push({ view, arg }) },
  }))
  const mainText = textWithoutDetails(tree)
  assert.match(mainText, /brief\.notReadyLead/, 'not-ready surface shows humanized business lead')
  assert.match(mainText, /brief\.missingBrief/, 'maps brief to business copy')
  assert.match(mainText, /brief\.missingCriteria/, 'maps criteria to business copy')
  assert.match(mainText, /brief\.missingChange/, 'maps change[0].effect_kind to business copy')
  assert.doesNotMatch(mainText, /change\[0\]\.effect_kind|gaps\[0\]\.route_kind|source_basis_digest/, 'raw JSON schema paths stay out of main message')

  const fullText = textOf(tree)
  assert.match(fullText, /brief\.techMissing/, 'technical disclosure carries label')
  assert.match(fullText, /change\[0\]\.effect_kind/, 'raw schema paths stay inspectable inside technical disclosure')

  const cta = findElement(tree, n => n.type === 'button' && textOf(n).includes('brief.askInChat'))
  assert.ok(cta, 'renders draft CTA when inputActions.setDraft is provided')
  cta.props?.onClick?.()
  assert.deepEqual(drafts, ['brief.notReadyDraft'], 'clicking CTA only sets localized draft without sending')
  assert.deepEqual(views, [{ view: 'chat', arg: '' }], 'clicking CTA switches back to chat view when openView is present')

  const withoutActions = expandDocTree(b.briefNotReady({ t, p, cwd: '/tmp/case-nr', sessionId: 'session-nr' }))
  assert.equal(
    findElement(withoutActions, n => n.type === 'button' && textOf(n).includes('brief.askInChat')),
    null,
    'omits draft CTA when inputActions is absent',
  )
})

test('BUG-560: ProcessTab surfaces detail.loading Skeleton and detail.error process.error before not_ready fallback', async () => {
  const { resetStore } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { ProcessTab } = await import('../../packages/bizsim-pack/src/client/process/process.tsx')
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  resetStore()
  const procSlot: { resolve?: (res: Response) => void } = {}
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const s = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
    if (s.includes('detail=process')) {
      return new Promise((res) => { procSlot.resolve = res })
    }
    return new Response(JSON.stringify({
      run: { id: 'case-nr', path: '/ws/runs/case-nr', phase: 'basis', as_of: '2026-12-05T00:00:00Z' },
      readiness: { state: 'not_ready', completeness: 'incomplete', missing: [] },
      errors: [],
      missing: [],
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const props = { sessionId: 's-nr', cwd: '/ws', t }
    const loadingTree = expandDocTree(await settle(runtime, ProcessTab, props))
    assert.ok(
      findElement(loadingTree, n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-skeleton')),
      'not_ready case while detail=process loading must show Skeleton',
    )
    assert.doesNotMatch(textOf(loadingTree), /brief\.notReady/, 'must not mask detail.loading with brief.notReady')

    assert.ok(procSlot.resolve)
    procSlot.resolve(new Response(JSON.stringify({ error: 'boom' }), { status: 500, headers: { 'content-type': 'application/json' } }))
    const errTree = expandDocTree(await settle(runtime, ProcessTab, props))
    assert.match(textOf(errTree), /process\.error/, 'not_ready case when detail=process fails 500 must render process.error')
    assert.doesNotMatch(textOf(errTree), /brief\.notReady/, 'must not swallow process fetch failure into brief.notReady')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('not-ready brief with a pending frame_run HITL names the decision and its options', async () => {
  const { briefNotReady } = await import('../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx')
  const p = {
    run: { id: 'case-h0', path: '/ws/runs/case-h0', phase: 'intake', as_of: '2026-12-05T00:00:00Z' },
    readiness: { state: 'not_ready', completeness: 'missing:brief' },
    missing: [{ field: 'brief', why: 'assessment/DECISION.json is missing' }],
    ask: {
      question: 'Confirm framing and runway objective?',
      options: [],
      recommended: null,
      hitl: { type: 'frame_run', phase: 'intake', options: 'confirm|revise|reject' },
      recorded: null,
    },
    final: { exists: false },
  }
  const rendered = textOf(expandDocTree(briefNotReady({ t, p, cwd: '/ws', sessionId: 's-h0' })))
  assert.match(rendered, /\bframe_run\b|hitl\.frame_run/, 'not-ready brief must name pending HITL type')
  assert.match(rendered, /Confirm framing and runway objective\?/, 'not-ready brief must name the pending HITL question')
  assert.match(rendered, /\bconfirm\b|hitl\.option\.confirm/, 'not-ready brief must render pending HITL protocol options')
})

test('a pending candidate_disposition renders adopt/revise/alternative/reject without a Recommended tag', async () => {
  const { briefDocument } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { decisionDocument } = await import('../../packages/bizsim-pack/src/client/decision/decision-studio.tsx')
  const p = {
    run: { id: 'case-h2', path: '/ws/runs/case-h2', phase: 'validated', as_of: '2026-12-05T00:00:00Z' },
    readiness: { state: 'ready', missing: [] },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'viable with guardrails' },
      crux: [], against: {}, gaps: [],
      ask: {
        question: 'Which path do you recommend?',
        recommended: 'proceed_capped',
        options: [
          { label: 'Proceed capped', protocol_option: 'proceed_capped', consequence: 'cap burn' },
          { label: 'Hold', protocol_option: 'hold', consequence: 'delay launch' },
        ],
      },
    },
    ask: {
      hitl: { type: 'candidate_disposition', phase: 'validated', options: 'adopt|revise|alternative|reject' },
      recorded: null,
    },
    process: { steps: [{ id: 'validated', state: 'ran' }] },
    final: { exists: false },
    errors: [],
  }
  const decTxt = textOf(expandDocTree(decisionDocument({ t, p, studio: {}, cwd: '/ws' })))
  const briefTxt = textOf(expandDocTree(briefDocument({ t, p, cwd: '/ws', sessionId: null })))
  for (const opt of ['adopt', 'revise', 'alternative', 'reject']) {
    assert.match(decTxt, new RegExp(`\\b${opt}\\b`), `DecisionView H2 must include ${opt}`)
  }
  assert.doesNotMatch(decTxt, /proceed_capped/, 'DecisionView H2 must replace strategic advice options with protocol disposition options')
  assert.doesNotMatch(briefTxt, /view\.recommended/, 'Brief H2 candidate_disposition must never tag Recommended')
  assert.doesNotMatch(decTxt, /view\.recommended/, 'DecisionView H2 candidate_disposition must never tag Recommended')
  assert.match(briefTxt, /ask\.noRecommendation/, 'Brief H2 shows explicit no-recommendation notice')
})

test('a pending review_route only renders recordable protocol options', async () => {
  const { decisionDocument } = await import('../../packages/bizsim-pack/src/client/decision/decision-studio.tsx')
  const p = {
    run: { id: 'case-h1', path: '/ws/runs/case-h1', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
    readiness: { state: 'ready', missing: [] },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'ok' },
      crux: [], against: {}, gaps: [],
      ask: {
        question: 'Choose H1 route',
        recommended: 'finalize',
        options: [
          { label: 'Finalize direct', protocol_option: 'finalize', consequence: 'PEV-A only' },
          { label: 'Explore candidates', protocol_option: 'candidates', consequence: 'compare variants' },
          { label: 'Rework scope', protocol_option: 'rework', consequence: 'illegal option' },
          { label: 'Abandon', protocol_option: 'abandon', consequence: 'illegal option' },
        ],
      },
    },
    ask: {
      hitl: { type: 'review_route', phase: 'reviewed', options: 'finalize|candidates|stop' },
      recorded: null,
    },
    process: { steps: [] },
    final: { exists: false },
    errors: [],
  }
  const decTxt = textOf(expandDocTree(decisionDocument({ t, p, studio: {}, cwd: '/ws' })))
  assert.match(decTxt, /Finalize direct/, 'legal H1 option finalize kept')
  assert.match(decTxt, /Explore candidates/, 'legal H1 option candidates kept')
  assert.match(decTxt, /\bstop\b|hitl\.option\.stop/, 'missing legal H1 option stop added')
  assert.doesNotMatch(decTxt, /Rework scope|Abandon|illegal option/, 'unrecordable H1 options rework/abandon must be filtered out')
  assert.match(decTxt, /view\.recommended/, 'legal H1 recommended option retains Recommended badge')
})

test('the Decision view and the Brief render the same pending HITL cue', async () => {
  const { briefDocument } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { decisionDocument } = await import('../../packages/bizsim-pack/src/client/decision/decision-studio.tsx')
  const p = {
    run: { id: 'case-cue', path: '/ws/runs/case-cue', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
    readiness: { state: 'ready', missing: [] },
    brief: {
      call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' },
      crux: [], against: {}, gaps: [],
      ask: {
        question: 'Proceed to H1?',
        recommended: 'finalize',
        options: [{ label: 'Finalize', protocol_option: 'finalize', consequence: 'go' }],
      },
    },
    ask: {
      hitl: { type: 'review_route', phase: 'reviewed', options: 'finalize|candidates|stop' },
      recorded: null,
    },
    process: { steps: [] },
    final: { exists: false },
    errors: [],
  }
  const briefTree = expandDocTree(briefDocument({ t, p, cwd: '/ws', sessionId: null }))
  const decTree = expandDocTree(decisionDocument({ t, p, studio: {}, cwd: '/ws' }))
  const briefTxt = textOf(briefTree)
  const decTxt = textOf(decTree)
  assert.match(briefTxt, /\breview_route\b|hitl\.review_route/)
  assert.match(decTxt, /\breview_route\b|hitl\.review_route/, 'DecisionView must render the same pending HITL tag as Brief')
  assert.match(decTxt, /brief\.hitlFocus/, 'DecisionView must render the same HITL focus cue as Brief')
  assert.match(decTxt, /brief\.next/, 'DecisionView must render the same brief.next footer cue as Brief')
})

// BUG-747 regression
test('buildProcessDetail uses the latest review_route option instead of a historical finalize row when advancing to candidates', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'bsim-747-'))
  try {
    const runDir = path.join(dir, 'ws', 'runs', 'case-route')
    initRun({ runDir, bpPath: BP, runType: 'decision_review' })
    const baseState = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
    fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
      ...baseState,
      phase: 'candidates',
      status: 'human_review_needed',
      language: 'zh',
    }, null, 2))
    fs.writeFileSync(path.join(runDir, 'decisions', 'DECISIONS.md'), [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | review_route | reviewed | finalize | none | operator | confirmed | first choice |',
      '| DEC-002 | review_route | reviewed | candidates | none | operator | confirmed | switched |',
      '',
    ].join('\n'))
    const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
    const detail = buildProcessDetail(runDir, state)
    const phaseOf = (id: string) => detail.phases.find(phase => phase.id === id)
    assert.equal(phaseOf('candidates')?.state, 'current', 'the run is in candidates')
    assert.equal(phaseOf('validated')?.state, 'pending', 'a superseded finalize row must not mark validated skipped')

    // Boundary: a run whose latest route is finalize still skips the candidate lanes.
    const finalizeState = { ...state, phase: 'validated' as const }
    fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify(finalizeState, null, 2))
    fs.writeFileSync(path.join(runDir, 'decisions', 'DECISIONS.md'), [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | review_route | reviewed | candidates | none | operator | confirmed | first |',
      '| DEC-002 | review_route | reviewed | finalize | none | operator | confirmed | switched back |',
      '',
    ].join('\n'))
    const finalizeDetail = buildProcessDetail(runDir, JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState)
    assert.equal(finalizeDetail.phases.find(phase => phase.id === 'candidates')?.state, 'skipped')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('DEFAULT_HITL_OPTIONS in client helpers matches server DECISION_OPTIONS 1:1', async () => {
  const { DEFAULT_HITL_OPTIONS } = await import('../../packages/bizsim-pack/src/client/contract/format.ts')
  const { DECISION_OPTIONS } = await import('../../packages/bizsim-pack/src/lib/decisions.ts')
  assert.deepEqual(DEFAULT_HITL_OPTIONS, DECISION_OPTIONS)
})

test('direct-lane PEV pass never renders validated-skipped without a candidate-lane qualifier', async () => {
  const { processDocument } = await import('../../packages/bizsim-pack/src/client/process/process.tsx')
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'bsim-576-'))
  try {
    const runDir = path.join(dir, 'ws', 'runs', 'case-direct')
    initRun({ runDir, bpPath: BP, runType: 'decision_review' })
    const baseState = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
    fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
      ...baseState,
      phase: 'closed',
      status: 'closed_unpublished',
      language: 'zh',
    }, null, 2))
    fs.mkdirSync(path.join(runDir, 'pev', 'a', 'iter-1'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'decisions', 'DECISIONS.md'), [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | review_route | reviewed | finalize | none | user | confirmed | |',
      '',
    ].join('\n'))
    fs.writeFileSync(path.join(runDir, 'pev', 'a', 'iter-1', 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: pass\n')
    const detail = buildProcessDetail(runDir, JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState)
    const validated = detail.phases.find(phase => phase.id === 'validated')
    assert.ok(validated)
    assert.equal(validated.stage, 'na')
    assert.equal(validated.summary?.key, 'validatedDirectOnly')
    const tZh: Translator = key => ZH[key] ?? key
    const rendered = textOf(expandDocTree(processDocument({
      t: tZh,
      p: toClientProjection(buildProjection(runDir)),
      d: toClientProcessDetail(detail),
      cwd: runDir,
    })))
    assert.doesNotMatch(rendered, /未走验证流程/, 'Chinese process page must not claim validation was skipped when direct PEV-A passed')

    // A direct-lane PEV fail must NOT falsely claim direct PEV-A completed.
    fs.writeFileSync(path.join(runDir, 'pev', 'a', 'iter-1', 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n')
    const failedDetail = buildProcessDetail(runDir, JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState)
    const failedValidated = failedDetail.phases.find(phase => phase.id === 'validated')
    assert.equal(failedValidated?.summary?.key, 'validatedSkipped')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a major open PEV condition renders in Brief and Process', async () => {
  const { briefDocument } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { processDocument } = await import('../../packages/bizsim-pack/src/client/process/process.tsx')
  const condProj = {
    ...projection,
    process: {
      steps: [{ id: 'intake', state: 'done' }],
      conditions: [{ id: 'COND-1', severity: 'major', status: 'open', text: 'Cap churn below 4% during Q1 pilot' }],
    },
  }
  const briefTxt = textOf(expandDocTree(briefDocument({ t, p: condProj, cwd: '/ws', sessionId: null })))
  const procTxt = textOf(expandDocTree(processDocument({ t, p: condProj, d: process, cwd: '/ws' })))
  assert.match(briefTxt, /COND-1.*Cap churn below 4% during Q1 pilot/, 'Brief must render non-empty PEV validation conditions')
  assert.match(procTxt, /COND-1.*Cap churn below 4% during Q1 pilot/, 'Process must render non-empty PEV validation conditions')

  // When PEV iteration is absent, Process renders ValidationConditions under one Section heading without duplicating the title.
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const tZh: Translator = k => ZH[k] ?? k
  const noPevProc = expandDocTree(processDocument({
    t: tZh,
    p: {
      ...projection,
      process: {
        steps: [{ id: 'intake', state: 'done' }],
        conditions: [
          { id: 'COND-2', severity: 'minor', status: 'unsatisfied', text: 'Need partner letter' },
          { id: 'COND-3', severity: 'minor', status: 'satisfied', text: 'Unit math reconciled' },
        ],
      },
    },
    d: {
      ...process,
      pev: withRawProp(
        withRawProp(
          withRawProp({ findings: { total: 0, minor: 0, major: 0, critical: 0 }, items: [] }, 'lane', 'none'),
          'iteration',
          null,
        ),
        'verdict',
        null,
      ),
    },
    cwd: '/ws',
  }))
  const noPevTxt = textOf(noPevProc)
  assert.equal(noPevTxt.split('验证前置条件').length - 1, 1, 'Process must not duplicate Validation conditions heading when pev.iteration is absent')
  assert.match(noPevTxt, /未满足/, 'zh UI translates unsatisfied condition status')
  assert.match(noPevTxt, /已满足/, 'zh UI translates satisfied condition status')

  // Falsy or empty condition lists omit the empty Section/conditions wrapper cleanly.
  const nullConds: ValidationCondition[] = []
  withRawProp(nullConds, '0', null)
  const emptyProcTxt = textOf(expandDocTree(processDocument({
    t,
    p: { ...projection, process: { steps: [{ id: 'intake', state: 'done' }], conditions: nullConds } },
    d: {
      ...process,
      pev: withRawProp(
        withRawProp(
          withRawProp({ findings: { total: 0, minor: 0, major: 0, critical: 0 }, items: [] }, 'lane', 'none'),
          'iteration',
          null,
        ),
        'verdict',
        null,
      ),
    },
    cwd: '/ws',
  })))
  assert.doesNotMatch(emptyProcTxt, /process\.conditions/, 'empty/null conditions must not render an empty Section')
})

test('process detail errors render a degraded banner naming the artifact', async () => {
  const { processDocument } = await import('../../packages/bizsim-pack/src/client/process/process.tsx')
  const tree = expandDocTree(processDocument({
    t,
    p: projection,
    d: { ...process, errors: ['deliverables/FINAL.md: symlink escapes run directory'] },
    cwd: '/ws',
  }))
  const text = textOf(tree)
  assert.match(text, /process\.degraded/, 'Process view must show degraded banner when d.errors is non-empty')
  assert.match(text, /deliverables\/FINAL\.md/, 'Process error banner must name the unreadable artifact')

  const cleanText = textOf(expandDocTree(processDocument({
    t,
    p: projection,
    d: { ...process, errors: [] },
    cwd: '/ws',
  })))
  assert.doesNotMatch(cleanText, /process\.degraded/, 'Healthy process view omits degraded banner when errors is empty')
})

test('human_review_needed without a protocol HITL is grouped as needing the human', async () => {
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const { groupCases } = await import('../../packages/bizsim-pack/src/client/contract/cases.ts')
  const { CaseCard } = await import('../../packages/bizsim-pack/src/client/cases/case-card.tsx')
  const { readCases } = await import('../../packages/bizsim-pack/src/cockpit/cases.ts')
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'bsim-585-'))
  try {
    const ws = path.join(dir, 'ws')
    const runDir = path.join(ws, 'runs', 'case-hrn')
    initRun({ runDir, bpPath: BP, runType: 'decision_review' })
    const baseState = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
    fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
      ...baseState,
      phase: 'simulated',
      status: 'human_review_needed',
      language: 'en',
    }, null, 2))
    fs.writeFileSync(path.join(runDir, 'RUN.md'), '# RUN\n\nQuestion?\n')
    fs.writeFileSync(path.join(runDir, 'decisions', 'DECISIONS.md'), [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | frame_run | intake | confirm | none | user | confirmed | |',
      '| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | |',
      '| DEC-003 | review_route | reviewed | finalize | none | user | confirmed | |',
      '',
    ].join('\n'))
    const [listed] = readCases([ws])
    assert.ok(listed && listed.runs[0])
    const row = toClientCaseRow(listed.runs[0])
    assert.equal(row.pending, 'human_review', 'readCases flags human_review_needed without protocol HITL as pending human_review')
    const groups = groupCases([{ workspace: { workspaceId: 'w1', title: 'WS', path: ws }, row }], null)
    assert.equal(groups.needsYou.length, 1, 'human_review_needed without protocol HITL must group under needsYou')
    assert.equal(groups.active.length, 0, 'human_review_needed must not group under active in-progress')
    assert.equal(groupCases([{ workspace: { workspaceId: 'w1', title: 'WS', path: ws }, row: { ...row, pending: undefined, phase: 'closed', status: 'closed_unpublished' } }], null).needsYou.length, 0)
    assert.equal(groupCases([{ workspace: { workspaceId: 'w1', title: 'WS', path: ws }, row: { ...row, pending: undefined, status: 'superseded' } }], null).needsYou.length, 0)
    assert.equal(groupCases([{ workspace: { workspaceId: 'w1', title: 'WS', path: ws }, row: { ...row, pending: undefined, phase: 'framed', status: 'draft_by_agent' } }], null).needsYou.length, 0)
    const cardTxt = textOf(expandDocTree(CaseCard({
      t: k => EN[k] ?? k,
      workspace: { workspaceId: 'w1', title: 'WS' },
      row,
      open: () => {},
    })))
    assert.match(cardTxt, /Needs human review/, 'CaseCard must badge human_review_needed cleanly')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('UX v8 (3/3): Process omits duplicated gaps/trigger and localizes subagent roles, Brief shows read-only HITL return cue, and EvidenceFooter/FinalLink keep raw paths on title', async () => {
  const { processDocument } = await import('../../packages/bizsim-pack/src/client/process/process.tsx')
  const { briefDocument } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const tZh: Translator = k => ZH[k] ?? k
  const tEn: Translator = k => EN[k] ?? k
  const baseBrief = projection.brief ?? {}
  const p = {
    ...projection,
    run: { id: 'case-u8', path: '/ws/runs/case-u8', as_of: '2026-12-06T00:00:00.000Z' },
    brief: {
      ...baseBrief,
      call: { ...(baseBrief.call ?? {}), trigger: 'REOPEN_UNIQUE_TRIGGER_XYZ' },
      gaps: [{ gap: 'UNIQUE_GAP_XYZ', critical: true, owner: 'lead', route: 'research', due: 'Q2' }],
    },
    ask: {
      ...(baseBrief.ask ?? {}),
      hitl: { type: 'review_route', phase: 'reviewed', options: '' },
    },
    process: { steps: [{ id: 'basis', state: 'ran' }, { id: 'scenario', state: 'ran' }] },
  }
  const d = {
    ...process,
    subagents: [{ sessionId: 'sub-1', role: 'critic', mode: 'one-shot', available: true }],
  }

  // Process omits duplicated gaps & trigger and localizes subagent role
  const pTree = expandDocTree(processDocument({
    t: tZh,
    p,
    d,
    cwd: '/ws/runs/case-u8',
    sessionId: 'sess-u8',
    openDocument: () => true,
    openResource: () => true,
  }))
  const pVisible = sharedTextOf(pTree, { separator: ' ', props: false })
  assert.doesNotMatch(pVisible, /UNIQUE_GAP_XYZ/, 'Process must not duplicate Brief gaps')
  assert.doesNotMatch(pVisible, /REOPEN_UNIQUE_TRIGGER_XYZ/, 'Process must not duplicate Brief trigger')
  assert.match(pVisible, /查看完整推理过程 \(红队质疑官\)/, 'Process localizes subagent role name')
  assert.doesNotMatch(pVisible, /\(critic\)/, 'raw English subagent role must not leak in zh')
  assert.match(pVisible, /证据依据/, 'EvidenceFooter displays localized basis doc label')
  assert.match(pVisible, /情景测算/, 'EvidenceFooter displays localized scenarios doc label')
  const basisBtn = findElement(pTree, n => n.props?.title === 'basis/BASIS.md')
  assert.ok(basisBtn, 'EvidenceFooter preserves basis/BASIS.md on title tooltip')
  const finalLink = findElement(pTree, n => n.type === 'a' && n.props?.title === 'deliverables/FINAL.md')
  assert.ok(finalLink, 'FinalLink preserves deliverables/FINAL.md on title tooltip')

  // Brief shows read-only HITL return-to-chat cue on active session, omits on readonly viewer
  const bActiveZh = expandDocTree(briefDocument({ t: tZh, p, cwd: '/ws/runs/case-u8', sessionId: 'sess-u8', readonly: false }))
  const bActiveEn = expandDocTree(briefDocument({ t: tEn, p, cwd: '/ws/runs/case-u8', sessionId: 'sess-u8', readonly: false }))
  assert.match(sharedTextOf(bActiveZh, { separator: ' ', props: false }), /请回到左侧对话区拍板/)
  assert.match(sharedTextOf(bActiveEn, { separator: ' ', props: false }), /Return to chat on the left to decide/)

  const bReadonlyZh = expandDocTree(briefDocument({ t: tZh, p, cwd: '/ws/runs/case-u8', sessionId: 'sess-u8', readonly: true }))
  assert.doesNotMatch(sharedTextOf(bReadonlyZh, { separator: ' ', props: false }), /请回到左侧对话区拍板/)
})

test('FullLifecycleDossier renders TrustProofStrip, neutral specimen status, plain-language decision ledger, and adjacent red lines', async () => {
  const { decisionDocument } = await import('../../packages/bizsim-pack/src/client/decision/decision-studio.tsx')
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const tZh: Translator = k => ZH[k] ?? k
  const specimenProj: ProjectionData = {
    ...projection,
    specimen: { id: 'cafe-payback', readonly: true },
    session: 'unlinked',
    has_deterministic_calc: true,
    run: { id: 'specimen-cafe-payback', path: 'specimen:cafe-payback', type: 'stress_test', phase: 'closed', schema: 12, as_of: '2026-12-26T00:00:00.000Z' },
    readiness: { state: 'ready_with_gaps' },
    reliability: {
      evidence: { state: 'gaps', total: 9, usable: 6, conditional: 1, missing: 2, conflicting: 0 },
      panel: { state: 'ok', seats: 3, distribution: { support: 1, conditional: 1, oppose: 1 } },
      validation: { state: 'pass', verdict: 'pass', iteration: 'iter-1', lane: 'a', hooks_passed: 8, hooks_total: 8, findings_by_severity: { critical: 0, major: 0, minor: 0 } },
    },
    process: {
      steps: [{ id: 'basis', state: 'ran' }],
      conditions: [{ id: 'CND-1', severity: 'critical', status: 'open', text: 'Need pilot cash buffer' }],
    },
    decisions: [
      { id: 'DEC-001', type: 'frame_run', phase: 'intake', option: 'confirm', candidate: 'none', owner: 'user', status: 'confirmed', call_id: 'call_h0' },
    ],
    brief: {
      ...projection.brief,
      instrument: { not_done: '未计入开业爬坡与多期现金流' },
    },
  }
  const tree = expandDocTree(decisionDocument({ t: tZh, p: specimenProj, cwd: '/ws', sessionId: 's-spec' }))
  const strip = findElement(tree, n => n.props?.['data-trust-proof-strip'] === 'true')
  assert.ok(strip, 'decision desk renders single-row TrustProofStrip')
  const stripText = sharedTextOf(strip, { separator: ' ', props: false })
  assert.match(stripText, /静态内置示例/)
  for (const id of ['panel_pev', 'ledger'] as const) {
    const pill = findElement(strip, n => n.props?.['data-trust-proof'] === id)
    assert.ok(pill, `${id} trust pill renders`)
    const pillMarkup = JSON.stringify(pill)
    assert.match(pillMarkup, /bsim-tag--neutral/, `${id} stays neutral on offline specimen`)
    assert.doesNotMatch(pillMarkup, /bsim-tag--warn|bsim-tag--danger/, `${id} never warns on offline specimen`)
  }

  const decisionSec = findElement(tree, n => n.props?.['data-dossier-section'] === 'decision')
  assert.ok(decisionSec, 'decision section renders')
  const decisionVisible = sharedTextOf(decisionSec, { separator: ' ', props: false })
  assert.match(decisionVisible, /立项确认/)
  assert.match(decisionVisible, /已确认/)
  assert.doesNotMatch(decisionVisible, /frame_run|confirm · confirmed/)
  assert.match(decisionVisible, /未计入开业爬坡与多期现金流/)
  assert.match(decisionVisible, /禁止采纳/)
  const decBadge = findElement(decisionSec, n => typeof n.props?.title === 'string' && n.props.title.includes('call_h0'))
  assert.ok(decBadge, 'call_id stays tucked into tooltip title')
})

test('clean-export helper strips HTML comments, 64-hex digests, and raw enums while keeping 4-item footer and falling back cleanly', async () => {
  const { fetchCleanOnePager, fetchRawAuditDraft, sanitizeCleanExportMarkdown } = await import('../../packages/bizsim-pack/src/client/contract/clean-export.ts')
  const digest = 'a'.repeat(64)
  const messy = [
    '<!-- bizsim:brief:start -->',
    '# 决策一页纸',
    '- 建议：conditional_go (protocol: revise)',
    `- brief_digest: ${digest}`,
    '<!-- bizsim:brief:end -->',
  ].join('\n')
  const cleaned = sanitizeCleanExportMarkdown(messy, 'zh', {
    has_deterministic_calc: true,
    reliability: { evidence: { state: 'gaps', total: 4, usable: 2, conditional: 1, missing: 1, conflicting: 0 } },
    brief: { instrument: { not_done: '未含真实客流抽样' } },
  })
  assert.doesNotMatch(cleaned, /<!--|-->/)
  assert.doesNotMatch(cleaned, new RegExp(digest))
  assert.doesNotMatch(cleaned, /conditional_go|\(protocol:/i)
  assert.match(cleaned, /有条件进入/)
  assert.match(cleaned, /核验说明/)
  assert.match(cleaned, /未含真实客流抽样/)

  const origFetch = globalThis.fetch
  const requestedUrls: string[] = []
  globalThis.fetch = async (url) => {
    const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
    requestedUrls.push(u)
    if (u.includes('format=clean')) {
      return new Response(messy, {
        status: 200,
        headers: { 'X-BizSim-Export-Format': 'raw', 'X-BizSim-Export-Fallback': 'schema-legacy' },
      })
    }
    return new Response(messy, { status: 200 })
  }
  try {
    const cleanRes = await fetchCleanOnePager('/ws/runs/case-exp', {
      language: 'zh',
      cachedProjection: { legacy: true, readErrors: [], errors: [] },
    })
    assert.equal(cleanRes.status, 'ok')
    assert.equal(cleanRes.source, 'raw_sanitized', 'schema-legacy must preserve sanitized raw FINAL.md over cache stub')
    assert.ok(requestedUrls.some(u => u.includes('format=clean')))
    assert.doesNotMatch(cleanRes.text ?? '', /<!--|-->|conditional_go|只提供 FINAL；不重建结论/)
    assert.match(cleanRes.text ?? '', /有条件进入/)
    assert.match(cleanRes.text ?? '', /核验说明/)

    const rawRes = await fetchRawAuditDraft('/ws/runs/case-exp')
    assert.equal(rawRes.status, 'ok')
    assert.ok(requestedUrls.some(u => !u.includes('format=clean')))
    assert.match(rawRes.text ?? '', /<!-- bizsim:brief:start -->/)
  } finally {
    globalThis.fetch = origFetch
  }
})
