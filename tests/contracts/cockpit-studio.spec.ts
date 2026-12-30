import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as React from 'react'
import { createElement, type ReactNode } from 'react'
import { FORMULAS, computeMetric } from '../../packages/bizsim-pack/src/lib/calc.ts'
import { SHARED_FORMULAS } from '../../packages/bizsim-pack/src/shared/what-if.ts'
import { buildStudioDetail, type StudioDetail as ServerStudioDetail } from '../../packages/bizsim-pack/src/cockpit/studio.ts'
import {
  registerCockpitRoutes,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../packages/bizsim-pack/src/cockpit/routes.ts'
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.ts'
import { WHAT_IF_FORMULAS, computeWhatIfMetric, extractWhatIfDrivers } from '../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { CashflowLab, STUDIO_LABS, WhatIfLab, decisionDocument, resolveStudioLab } from '../../packages/bizsim-pack/src/client/decision/decision-studio.tsx'
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { BasisRefChip } from '../../packages/bizsim-pack/src/client/decision/charts.tsx'
import { processDocument } from '../../packages/bizsim-pack/src/client/process/process.tsx'
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import type { ProcessViewState } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { StudioViewState } from '../../packages/bizsim-pack/src/client/contract/studio-store.ts'
import type { ProcessDetail, StudioData, Translator } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { flushMicro, mountReal, renderMarkup } from '../helpers/real-react.ts'
import { BP, tempDir } from '../helpers/paths.ts'
import { writeRunSetMarker } from '../../packages/bizsim-pack/src/lib/case-create.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'

const t: Translator = key => key

function renderDom(node: React.ReactElement): HTMLDivElement {
  const el = document.createElement('div')
  el.innerHTML = renderMarkup(node)
  return el
}

function domText(node: Node): string {
  const parts: string[] = []
  const walk = (curr: Node): void => {
    if (curr.nodeType === Node.TEXT_NODE) {
      const val = curr.textContent ?? ''
      if (val) parts.push(val)
      return
    }
    if (curr.nodeType !== Node.ELEMENT_NODE) return
    for (const child of curr.childNodes) walk(child)
  }
  walk(node)
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

function renderText(node: React.ReactElement): string {
  return domText(renderDom(node))
}

async function setRangeValue(input: HTMLInputElement, value: string): Promise<void> {
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
  const setter: unknown = desc ? Reflect.get(desc, 'set') : undefined
  await React.act(async () => {
    if (typeof setter === 'function') Reflect.apply(setter, input, [value])
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function urlText(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function toClientStudio(s: ServerStudioDetail): StudioData {
  return {
    ...s,
    verdicts: s.verdicts.map(v => ({ ...v, confidence: v.confidence ?? undefined })),
  }
}

function seedStudioCase() {
  const root = tempDir('bsim-studio-')
  const ws = path.join(root, 'ws-studio')
  const runDir = path.join(ws, 'runs', 'case-studio')
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
  writeRunSetMarker(path.join(ws, 'runs'))
  initRun({ runDir, bpPath: BP, runType: 'decision_review' })
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), JSON.stringify({
    sources: [
      { source_id: 'SRC-1', kind: 'bp', locator: 'input/BP.md', readiness: 'evidence_ready', sensitivity: 'internal' },
    ],
  }), 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    items: [
      { basis_id: 'B-001', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'base', status: 'usable', route_or_revisit: 'none', value: '600000', unit: 'EUR' },
      { basis_id: 'B-002', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'base', status: 'usable', route_or_revisit: 'none', value: '45000', unit: 'EUR' },
      { basis_id: 'B-003', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', materiality: 'scenario_material', use_mode: 'scenario', status: 'conditional', route_or_revisit: 'human_now', value: '120', unit: 'studios' },
      { basis_id: 'B-004', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'sensitivity', status: 'conditional', route_or_revisit: 'human_now', value: '232', unit: 'EUR' },
    ],
  }), 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), [
    '# Basis',
    '',
    '## Readiness Summary',
    '',
    'Ready for pilot check.',
    '',
    '## Basis Items',
    '',
    '| basis_id | label | role | source_ref | value_kind | value | unit | materiality | use_mode | status | route_or_revisit |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    '| B-001 | Opening cash | bp_number | SRC-1 | number | 600000 | EUR | decision_critical | base | usable | none |',
    '| B-002 | Monthly burn | bp_number | SRC-1 | number | 45000 | EUR | decision_critical | base | usable | none |',
    '| B-003 | Target customers | bp_number | SRC-1 | number | 120 | studios | scenario_material | scenario | conditional | human_now |',
    '| B-004 | Monthly ARPU | bp_number | SRC-1 | number | 232 | EUR | decision_critical | sensitivity | conditional | human_now |',
  ].join('\n'), 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
    derived: [
      { metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-002' }, output: 13.33, unit: 'months', time_scope: 'month 0' },
      { metric_id: 'M-REV', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-003', arpu: 'B-004' }, output: 27840, unit: 'EUR', time_scope: 'month 12' },
    ],
  }), 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), [
    '# Scenarios',
    '',
    '## Driver Tree',
    '',
    '| driver_id | formula | input_basis_refs |',
    '|---|---|---|',
    '| DRV-1 | cash / burn | B-001, B-002 |',
    '',
    '## Derived Metrics',
    '',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '| M-RUNWAY | cash / burn | calc.runway.v1 | B-001, B-002 | 13.33 | months | month 0 |',
    '| M-REV | customers * arpu | calc.revenue.v1 | B-003, B-004 | 27840 | EUR | month 12 |',
    '',
    '## Scenario Matrix',
    '',
    '| scenario | outputs | delta | trigger | human_owner |',
    '|---|---|---|---|---|',
    '| base | 119264 EUR | 0 | churn <= 2.5% | founder |',
    '| upside | 248400 EUR | +129136 EUR | studios >= 160 | sales |',
    '| downside | -42100 EUR | -161364 EUR | churn >= 5% | cfo |',
  ].join('\n'), 'utf8')
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  for (const [seat, verdict, conf, dissent] of [
    ['cfo', 'oppose', 4, 'Cap burn at 13.3k/mo'],
    ['cmo', 'conditional', 3, 'Need 15 customer interviews'],
    ['ops', 'conditional', 4, 'Cap pilot at 50 studios'],
    ['buyer', 'support', 3, ''],
  ]) {
    fs.writeFileSync(path.join(runDir, `panel/verdicts/${seat}.json`), JSON.stringify({
      lens: seat,
      verdict,
      confidence: conf,
      top_strengths: [`${seat} strength`],
      top_risks: [`${seat} risk`],
      must_answer: [`${seat} question`],
      kill_criteria: [`${seat} kill`],
      basis_refs: ['B-001'],
      ...(dissent ? { dissent_note: dissent } : {}),
    }), 'utf8')
  }
  return runDir
}

test('what-if-calc.ts mirrors calc.mjs closed formulas exactly and hides missing models', () => {
  assert.strictEqual(WHAT_IF_FORMULAS, SHARED_FORMULAS)
  assert.strictEqual(FORMULAS, SHARED_FORMULAS)
  assert.deepEqual(Object.keys(WHAT_IF_FORMULAS).sort(), Object.keys(FORMULAS).sort())
  const vectors: Array<readonly [string, Record<string, number>]> = [
    ['calc.revenue.v1', { customers: 120, arpu: 232 }],
    ['calc.cac.v1', { spend: 50400, customers: 120 }],
    ['calc.ltv.v1', { arpu: 232, margin: 0.82, lifetime_months: 40 }],
    ['calc.runway.v1', { cash: 600000, monthly_burn: 45000 }],
    ['calc.human_efficiency.v1', { revenue: 1200000, headcount: 6 }],
    ['calc.unit_contribution_after_fixed.v1', { daily_units: 240, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 75000 }],
    ['calc.static_payback_months.v1', { capex: 850000, daily_units: 240, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 75000 }],
    ['calc.breakeven_daily_units.v1', { monthly_fixed_cost: 75000, unit_price: 26, operating_days: 30, gross_margin: 0.64 }],
    ['calc.target_payback_daily_units.v1', { capex: 850000, monthly_fixed_cost: 75000, target_payback_months: 14, unit_price: 26, operating_days: 30, gross_margin: 0.64 }],
  ]
  for (const [ref, params] of vectors) {
    assert.deepEqual(computeWhatIfMetric(ref, params), computeMetric(ref, params), `${ref} mismatch`)
  }
  assert.equal(computeWhatIfMetric('calc.unknown.v1', { a: 1 }), null)
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: 100, monthly_burn: 0 }), null)
  assert.deepEqual(extractWhatIfDrivers(null), [])
  assert.deepEqual(extractWhatIfDrivers({ model: { derived: [{ formula_ref: 'calc.custom.v9', inputs: { x: 'B-1' } }], numericBasis: { 'B-1': 10 } } }), [])
})

test('buildStudioDetail and detail=studio route return bounded visuals without changing default projection', () => {
  const runDir = seedStudioCase()
  try {
    const state = readState(runDir)
    const studio = buildStudioDetail(runDir, state)
    assert.equal(studio.schema, 'bizsim-studio/1')
    assert.equal(studio.basis.counts.total, 4)
    assert.equal(studio.basis.counts.usable, 2)
    assert.equal(studio.basis.items.find(i => i.id === 'B-001')?.label, 'Opening cash')
    assert.equal(studio.sources[0]?.id, 'SRC-1')
    assert.equal(studio.model.derived.length, 2)
    assert.equal(studio.model.numericBasis['B-001'], 600000)
    assert.equal(studio.scenarios.length, 3)
    assert.equal(studio.verdicts.length, 4)
    assert.deepEqual(studio.errors, [])

    type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>
    const routes = new Map<string, RouteHandler>()
    registerCockpitRoutes({
      connection: { admit: () => ({ peer: {} }) },
      webServer: { register: (r) => { routes.set(r.path, r.handler); return () => {} } },
    })
    const invoke = (url: string): { status: number; json: Record<string, unknown> } => {
      const out = { status: 0, body: '' }
      const handler = routes.get('/bizsim/projection')
      assert.ok(handler, 'projection route must be registered')
      void handler({ url }, {
        writeHead: (s) => { out.status = s },
        end: (b) => { out.body = b ?? '' },
      })
      const parsed: unknown = JSON.parse(out.body)
      assert.ok(isRecord(parsed), 'route response must be a JSON object')
      return { status: out.status, json: parsed }
    }
    const std = invoke(`bizsim/projection?run=${encodeURIComponent(runDir)}`)
    const stu = invoke(`bizsim/projection?run=${encodeURIComponent(runDir)}&detail=studio`)
    assert.equal(std.status, 200)
    assert.equal(stu.status, 200)
    assert.equal(std.json.schema, undefined)
    assert.equal(stu.json.schema, 'bizsim-studio/1')
    assert.deepEqual(buildProjection(runDir).brief, std.json.brief)

    // Corrupt model.json and delete panel/verdicts -> degrades cleanly, never throws
    fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), '{bad-json', 'utf8')
    fs.rmSync(path.join(runDir, 'panel/verdicts'), { recursive: true, force: true })
    const degraded = buildStudioDetail(runDir, state)
    assert.equal(degraded.schema, 'bizsim-studio/1')
    assert.deepEqual(degraded.model.derived, [])
    assert.deepEqual(degraded.verdicts, [])
    assert.ok(degraded.errors.length >= 1)
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true })
  }
})

interface MockHoverCardProps {
  inline?: boolean
  grouped?: boolean
  anchor?: ReactNode
  content?: ReactNode
}

interface MockHoverGroupProps {
  className?: string
  children?: ReactNode
}

test('decisionDocument renders SVG tornado, panel matrix, HoverCard(inline,grouped), and draft-only WhatIfLab', async () => {
  const hoverCalls: Array<{ inline: unknown; grouped: unknown; anchor: unknown; content: unknown }> = []
  const MockHoverCard = (props: MockHoverCardProps) => {
    hoverCalls.push({ inline: props.inline, grouped: props.grouped, anchor: props.anchor, content: props.content })
    return createElement(
      'span',
      { className: 'mock-hc', 'data-inline': String(props.inline), 'data-grouped': String(props.grouped) },
      props.anchor,
      props.content,
    )
  }
  const MockHoverGroup = (props: MockHoverGroupProps) => createElement('div', { className: props.className }, props.children)
  setDshPrimitives({ HoverCard: MockHoverCard, HoverCardGroup: MockHoverGroup })

  const drafts: string[] = []
  const views: Array<{ view: string; arg: string }> = []
  const p = {
    run: { id: 'case-dach', as_of: '2026-11-28T00:00:00.000Z' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'pilot only', owner: 'Founder', clock: 'before signing' },
      crux: [{ claim: 'cash is tight', why: 'fixed burn', refs: ['B-001'] }],
      change: [
        { variable: 'burn', current: '45k', threshold: '<50k', effect: '-148000', unit: 'EUR', period: '12m', source: 'B-002' },
        { variable: 'cac', current: '120', threshold: '<150', effect: '-62000', unit: 'EUR', period: '12m', source: 'B-002' },
        { variable: 'churn', current: 'unknown', threshold: 'n/a', effect: '', unit: 'EUR', period: '12m', source: 'B-004', not_computed: 'missing baseline churn' },
      ],
      against: { dissent: [{ lens: 'cfo', claim: 'cap burn', what_would_resolve: 'committed funding' }], red_team: [] },
      gaps: [{ gap: 'WTP survey', critical: true, owner: 'analyst', route: 'interviews', due: '12-05' }],
      ask: { question: 'Approve pilot?', options: [{ label: 'Conditional go', protocol_option: 'conditional_go', consequence: 'cap 13.3k' }], recommended: 'conditional_go' },
      instrument: { not_done: '' },
    },
    process: { steps: [{ id: 'basis', state: 'ran' }] },
    provenance: { sources: ['SRC-1'] },
    reliability: { evidence: { total: 4, usable: 2, conditional: 1, missing: 1, conflicting: 0 }, panel: { seats: 4, state: 'ok' }, validation: { state: 'pass' } },
    audit: { dids: 1, decisions: 1 },
    final: { path: 'deliverables/FINAL.md', exists: true },
    errors: [],
    legacy: false,
  }
  const studio = {
    schema: 'bizsim-studio/1',
    basis: {
      counts: { total: 4, usable: 2, conditional: 1, missing: 1, conflicting: 0 },
      items: [
        { id: 'B-001', label: 'Opening cash', value: '600000', unit: 'EUR', scope: 'month 0', status: 'usable', materiality: 'decision_critical', source_ref: 'SRC-1' },
        { id: 'B-002', label: 'Monthly burn', value: '45000', unit: 'EUR', scope: 'monthly', status: 'usable', materiality: 'decision_critical', source_ref: 'SRC-1' },
      ],
      truncated: false,
    },
    sources: [{ id: 'SRC-1', kind: 'bp', locator: 'input/BP.md', readiness: 'evidence_ready', sensitivity: 'internal' }],
    model: {
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-002' }, output: 13.33, unit: 'months' }],
      numericBasis: { 'B-001': 600000, 'B-002': 45000 },
    },
    scenarios: [{ scenario: 'base', outputs: '119264 EUR', delta: '0', trigger: 'churn <= 2.5%', human_owner: 'founder' }],
    verdicts: [{ lens: 'cfo', verdict: 'oppose', bucket: 'oppose', confidence: 4, top_strengths: ['margin'], top_risks: ['burn'], kill_criteria: ['churn > 4.5%'], dissent_note: 'cap spend' }],
    criteria: [{ id: 'DP-1', label: 'Protect runway' }],
    errors: [],
  }

  const mounted = await mountReal(createElement(decisionDocument, {
    t,
    p,
    studio,
    cwd: '/tmp/case-dach',
    inputActions: { setDraft: (text: string) => { drafts.push(text) } },
    openView: (view: string, arg: string) => { views.push({ view, arg }) },
    openDocument: () => true,
  }))
  try {
    const out = domText(mounted.container)
    assert.match(out, /studio\.whatIfReadOnly/)
    assert.match(out, /13\.33/)
    assert.match(out, /missing baseline churn/)
    assert.match(out, /cap spend/)
    assert.ok(hoverCalls.length >= 1, 'HoverCard used for B-* refs')
    assert.ok(hoverCalls.every(c => c.inline === true && c.grouped === true), 'HoverCard must set inline:true and grouped:true')
    assert.ok(mounted.container.querySelectorAll('svg').length >= 1, 'SensitivityTornado renders SVG bar')

    const askBtn = [...mounted.container.querySelectorAll('button')].find(btn => (btn.textContent ?? '').includes('studio.whatIfAsk'))
    assert.ok(askBtn, 'renders What-If Ask button')
    await React.act(async () => { askBtn.click() })
    assert.equal(drafts.length, 1)
    assert.deepEqual(views, [{ view: 'chat', arg: '' }])
  } finally {
    await mounted.unmount()
    setDshPrimitives(null)
  }
})

test('buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios', () => {
  const runDir = seedStudioCase()
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    items: [
      { basis_id: 'B-1', role: 'bp_claim', source_ref: 'SRC-1', value_kind: 'statement', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'medium', route_or_revisit: 'none', value: 'Industrial vision equipment B2B sales', unit: 'unit', time_scope: 'Y1', frame_ref: '' },
      { basis_id: 'B-2', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'high', route_or_revisit: 'none', value: '36', unit: '%', time_scope: 'Y1', frame_ref: '' },
      { basis_id: 'B-3', label: 'Explicit cash reserve', role: 'assumption', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'medium', route_or_revisit: 'none', value: '500', unit: 'k CNY', time_scope: 'Y1', frame_ref: '' },
    ],
  }), 'utf8')
  fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), [
    '# Basis',
    '',
    '## Readiness Summary',
    '',
    '| readiness_class | basis_refs | safe_summary | route_or_revisit |',
    '|---|---|---|---|',
    '| core | B-1..B-3 | ready | none |',
    '',
    '## Basis Items',
    '',
    '| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    '| B-1 | bp_claim | SRC-1 | statement | Industrial vision equipment B2B sales | unit | Y1 | decision_critical | base | usable | medium | none |  |',
    '| B-2 | bp_number | SRC-1 | number | 36 | % | Y1 | decision_critical | base | usable | high | none |  |',
    '| B-3 | assumption | SRC-1 | number | 500 | k CNY | Y1 | decision_critical | base | usable | medium | none |  |',
  ].join('\n'), 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), [
    '# Scenarios',
    '',
    '## Driver Tree',
    '',
    '| driver_id | formula | input_basis_refs |',
    '|---|---|---|',
    '| DRV-1 | margin | B-2 |',
    '',
    '## Scenario Matrix',
    '',
    '| scenario | 进入结构 | 关键差异 | trigger | human_owner |',
    '|---|---|---|---|---|',
    '| **base** | 单国**非独家代理 / 按项目授权**先行（B-10 补齐前不签独家，见 DP-4），首年 3 台，OA 60 天，渠道折扣 20%，**可撤性不是结构属性而是合同条款约束必须保留退出通道** | **轻资产**；渠道后毛利 `20.0%`，**合规摊销暂记 0**，δ=25% 降至 14.7% | churn <= 2.5% | `founder` |',
  ].join('\n'), 'utf8')

  const studio = buildStudioDetail(runDir)
  assert.ok(studio.basis.items.every(item => typeof item.label === 'string' && item.label.trim().length > 0), 'every basis item must carry non-empty label')
  const b0 = studio.basis.items[0]
  const b1 = studio.basis.items[1]
  const b2 = studio.basis.items[2]
  assert.ok(b0 && b1 && b2)
  assert.equal(b2.label, 'Explicit cash reserve')
  assert.match(b0.label, /Industrial vision equipment B2B sales/)
  assert.match(b1.label, /36/)
  assert.equal(studio.scenarios.length, 1)
  const sc0 = studio.scenarios[0]
  assert.ok(sc0)
  assert.equal(sc0.scenario, 'base')
  assert.ok(sc0.delta.length > 0, 'Chinese 关键差异 column must populate delta')
  assert.doesNotMatch(sc0.outputs, /\*\*|__|`/)
  assert.doesNotMatch(sc0.delta, /\*\*|__|`/)
  assert.match(sc0.delta, /轻资产/)
  assert.equal(sc0.human_owner, 'founder')
})

test('Decision Studio gaps, BasisRefChip materiality, and Process PEV severities localize cleanly in zh and en', () => {
  setDshPrimitives({
    HoverCard: (props: MockHoverCardProps) => createElement('span', {}, props.anchor, props.content),
    HoverCardGroup: (props: MockHoverGroupProps) => createElement('div', {}, props.children),
  })
  const trFrom = (dict: Record<string, string>): Translator =>
    key => (Object.prototype.hasOwnProperty.call(dict, key) ? (dict[key] ?? key) : key)

  const p = {
    run: { id: 'case-i18n', path: '/ws/runs/case-i18n', as_of: '2026-12-03T00:00:00Z' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'ok' },
      crux: [],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [{ gap: 'B2B 续约率缺失', critical: true, owner: '分析师', route: '访谈', due: '下周' }],
      ask: { question: '批准试点？', options: [] },
      instrument: { not_done: '' },
    },
    process: { steps: [] },
    provenance: { sources: [] },
    reliability: { evidence: { total: 1, usable: 1, conditional: 0, missing: 0, conflicting: 0 } },
    audit: { dids: 0, decisions: 0 },
    final: { exists: false },
  }
  const d = {
    scope: { kind: 'human', counts: { user: 1, operator: 0 } },
    phases: [],
    gates: [],
    verdicts: [],
    pev: {
      iteration: 'PEV-1',
      verdict: 'fail',
      findings: { total: 4, minor: 1, major: 2, critical: 1 },
      items: [
        { id: 'F-1', severity: 'CRITICAL', summary: '高风险缺口' },
        { id: 'F-2', severity: 'MAJOR', summary: '口径偏差' },
        { id: 'F-3', severity: 'MINOR', summary: '措辞不清' },
        { id: 'F-4', severity: 'CUSTOM_NOTE', summary: '未知级别保留回退' },
      ],
    },
    hitl: [],
    checks: { total: 0, shown: 0, rows: [] },
  }

  const zhT = trFrom(ZH)
  const enT = trFrom(EN)

  try {
    const zhStudioText = renderText(createElement(decisionDocument, { t: zhT, p, studio: {}, locale: 'zh' }))
    assert.doesNotMatch(zhStudioText, /\(critical\)/, `Decision Studio zh must not render raw (critical): ${zhStudioText}`)
    assert.match(zhStudioText, /\(关键\)/)

    const matCases: Array<readonly [string, string, string]> = [
      ['decision_critical', '决定性', 'Decision-critical'],
      ['scenario_material', '情景关键', 'Scenario-material'],
      ['supporting', '支撑性', 'Supporting'],
    ]
    for (const [mat, zhLabel, enLabel] of matCases) {
      const basisMap = { 'B-1': { id: 'B-1', label: 'Cash', value: '100', status: 'usable', materiality: mat } }
      const zhChip = renderText(createElement(BasisRefChip, { t: zhT, refId: 'B-1', basisMap, sourceMap: {} }))
      const enChip = renderText(createElement(BasisRefChip, { t: enT, refId: 'B-1', basisMap, sourceMap: {} }))
      assert.ok(!zhChip.includes(mat) && zhChip.includes(zhLabel), `BasisRefChip zh must translate ${mat} -> ${zhLabel}, got: ${zhChip}`)
      assert.ok(!enChip.includes(mat) && enChip.includes(enLabel), `BasisRefChip en must translate ${mat} -> ${enLabel}, got: ${enChip}`)
    }

    const zhProcText = renderText(createElement(processDocument, { t: zhT, p, d, locale: () => 'zh' }))
    assert.doesNotMatch(zhProcText, /\b(minor|major|critical)\b/i, `Process PEV zh must not render raw English severities: ${zhProcText}`)
    assert.match(zhProcText, /轻微 1 \/ 重要 2 \/ 关键 1/)
    assert.match(zhProcText, /F-1 关键 —/)
    assert.match(zhProcText, /F-2 重要 —/)
    assert.match(zhProcText, /F-3 轻微 —/)
    assert.match(zhProcText, /F-4 CUSTOM_NOTE —/)
  } finally {
    setDshPrimitives(null)
  }
})

test('WhatIfLab resets stale slider overrides when switching runPath while preserving same-case polling updates', async () => {
  const studioA = {
    basis: { items: [{ id: 'B-1', label: 'Cash', unit: 'EUR' }, { id: 'B-2', label: 'Burn', unit: 'EUR' }] },
    model: {
      numericBasis: { 'B-1': 1000, 'B-2': 100 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }],
    },
  }
  const studioB = {
    basis: { items: [{ id: 'B-1', label: 'Cash', unit: 'EUR' }, { id: 'B-2', label: 'Burn', unit: 'EUR' }] },
    model: {
      numericBasis: { 'B-1': 100, 'B-2': 10 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }],
    },
  }
  const findSlider = (root: ParentNode, driverId: string): HTMLInputElement | null =>
    root.querySelector<HTMLInputElement>(`input[data-driver="${driverId}"]`)
  const mounted = await mountReal(createElement(WhatIfLab, { t, studio: studioA, runPath: '/ws/runs/case-a', basisMap: {}, sourceMap: {} }))
  try {
    const sliderA = findSlider(mounted.container, 'B-1')
    assert.ok(sliderA, 'slider B-1 must render for case-a')
    await setRangeValue(sliderA, '1400')
    await mounted.rerender(createElement(WhatIfLab, { t, studio: studioA, runPath: '/ws/runs/case-a', basisMap: {}, sourceMap: {} }))
    assert.ok(domText(mounted.container).includes('14 months'), 'same-case poll keeps modified 14 months KPI')

    await mounted.rerender(createElement(WhatIfLab, { t, studio: studioB, runPath: '/ws/runs/case-b', basisMap: {}, sourceMap: {} }))
    const sliderB = findSlider(mounted.container, 'B-1')
    assert.ok(sliderB, 'slider B-1 must render for case-b')
    assert.equal(sliderB.value, '100', 'switching runPath must reset stale override from case-a')
  } finally {
    await mounted.unmount()
  }
})

test('BUG-565: briefDocument and decisionDocument merge p.ask.recorded so AskOptions renders view.recorded badge', () => {
  setDshPrimitives(null)
  try {
    const proj = {
      run: { id: 'case-rec', path: '/ws/runs/case-rec', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: {
        call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'ok' },
        crux: [], gaps: [], against: {},
        ask: {
          question: 'Select path',
          recommended: 'Opt A',
          options: [
            { label: 'Opt A', protocol_option: 'opt_a' },
            { label: 'Opt B', protocol_option: 'opt_b' },
          ],
        },
      },
      ask: { hitl: null, recorded: { option: 'opt_b', owner: 'founder', note: 'approved' } },
      process: { steps: [] },
      final: { exists: false },
      errors: [],
      missing: [],
    }
    const briefTxt = renderText(createElement(briefDocument, { t, p: proj, cwd: '/ws', sessionId: null }))
    const decisionTxt = renderText(createElement(decisionDocument, { t, p: proj, studio: {}, cwd: '/ws' }))
    assert.match(briefTxt, /view\.recorded/, 'briefDocument must render recorded badge when p.ask.recorded is present')
    assert.match(decisionTxt, /view\.recorded/, 'decisionDocument must render recorded badge when p.ask.recorded is present')
  } finally {
    setDshPrimitives(null)
  }
})

test('BUG-569: DecisionView surfaces studioView.error and studio.errors warnings visibly instead of swallowing failures', async () => {
  const { resetStore } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { DecisionView, decisionDocument } = await import('../../packages/bizsim-pack/src/client/decision/decision-studio.tsx')
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const s = urlText(url)
    if (s.includes('detail=studio')) {
      return jsonRes({ error: 'studio boom' }, 500)
    }
    return jsonRes({
      run: { id: 'case-s', path: '/ws/runs/case-s', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [], ask: { question: 'Q', options: [] }, against: {} },
      errors: [],
      missing: [],
    })
  }
  const mounted = await mountReal(createElement(DecisionView, { sessionId: 's-err', cwd: '/ws', t, locale: 'en' }))
  try {
    await vi.waitFor(() => {
      assert.match(domText(mounted.container), /studio\.loadError|studio\.partialError/, 'DecisionView must visibly warn when detail=studio fails 500')
    })
  } finally {
    await mounted.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
  const partialTxt = renderText(createElement(decisionDocument, {
    t,
    p: { run: { id: 'c', path: '/ws/runs/c' }, brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'x' }, ask: {} } },
    studio: { errors: ['scenarios/model.json: bad unit'] },
  }))
  assert.match(partialTxt, /studio\.partialError|bad unit/, 'decisionDocument must surface non-empty studio.errors')
})

test('BUG-564: buildStudioDetail validates formula input units and fails closed without rescaling', () => {
  const runDir = seedStudioCase()
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    items: [
      { basis_id: 'B-1', label: 'Cash', role: 'assumption', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'high', value: 500, unit: 'kEUR' },
      { basis_id: 'B-2', label: 'Burn', role: 'assumption', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'high', value: 50000, unit: 'EUR/month' },
    ],
  }), 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
    derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' }, output: 0.01 }],
  }), 'utf8')
  const studio = buildStudioDetail(runDir)
  assert.equal(studio.model.derived.length, 0, 'mismatched kEUR vs EUR/month derived entry must be rejected')
  assert.ok(studio.errors.some(e => /mismatched|unit/i.test(e)), `studio.errors must record unit validation failure (got ${studio.errors.join('; ')})`)
})

test('decision-studio DecisionView renders empty/run-set/no-case/legacy branches and readonly resumePendingInChat callbacks', async () => {
  const { DecisionView, decisionDocument } = await import('../../packages/bizsim-pack/src/client/decision/decision-studio.tsx')
  const { entry: storeEntry, resetStore } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const s = urlText(url)
    if (s.includes('s-runset')) return jsonRes({ code: 'run-set-as-workspace', workspace: '/ws' }, 400)
    if (s.includes('s-legacy')) return jsonRes({ run: { id: 'old', path: '/ws/runs/old' }, legacy: true, final: { exists: false } })
    if (s.includes('s-nr')) {
      return jsonRes({
        run: { id: 'c2', path: '/ws/runs/c2' },
        readiness: { state: 'not_ready' },
        ask: { hitl: { type: 'basis_authorize', question: 'Authorize?' } },
        provenance: { sources: ['bp'] },
        process: { steps: [] },
      })
    }
    return jsonRes({ code: 'no-run' })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | null = null
  try {
    mounted = await mountReal(createElement(DecisionView, { t, locale: 'en' }))
    assert.match(domText(mounted.container), /brief\.noWorkspace/)

    storeEntry('session:s-runset').failure = { code: 'run-set-as-workspace', status: 400, workspace: '/ws' }
    storeEntry('session:s-runset').loading = false
    await mounted.rerender(createElement(DecisionView, { sessionId: 's-runset', cwd: '/ws/runs', t, locale: 'en' }))
    await vi.waitFor(() => { assert.match(domText(mounted!.container), /brief\.runSet/) })

    storeEntry('session:s-nocase').data = { code: 'no-run' }
    storeEntry('session:s-nocase').loading = false
    await mounted.rerender(createElement(DecisionView, { sessionId: 's-nocase', cwd: '/ws', t, locale: 'en' }))
    await vi.waitFor(() => { assert.match(domText(mounted!.container), /brief\.noCase/) })

    storeEntry('session:s-legacy').data = { run: { id: 'old', path: '/ws/runs/old' }, legacy: true, final: { exists: false } }
    storeEntry('session:s-legacy').loading = false
    await mounted.rerender(createElement(DecisionView, { sessionId: 's-legacy', cwd: '/ws', t, locale: 'en' }))
    await vi.waitFor(() => { assert.match(domText(mounted!.container), /brief\.legacy/) })

    const resumed: Array<{ kind: string; rp: string | null; h: { type: string; question: string } }> = []
    const hitl = { type: 'basis_authorize', question: 'Authorize?' }
    await mounted.rerender(createElement(decisionDocument, {
      t,
      cwd: '/ws',
      readonly: true,
      onResumePendingCase: (rp, h) => { resumed.push({ kind: 'doc', rp, h }) },
      p: {
        run: { id: 'c', path: '/ws/runs/c' },
        ask: { hitl },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'x' }, ask: { hitl } },
      },
    }))
    const docBtn = [...mounted.container.querySelectorAll('button')].find(btn => /resumePendingInChat/.test(btn.textContent ?? ''))
    assert.ok(docBtn, 'readonly decisionDocument with pending HITL renders resumePendingInChat button')
    await React.act(async () => { docBtn.click() })

    await mounted.rerender(createElement(decisionDocument, {
      t,
      cwd: '/ws',
      readonly: true,
      onResumePendingCase: (rp, h) => { resumed.push({ kind: 'notReady', rp, h }) },
      p: {
        run: { id: 'c2', path: '/ws/runs/c2' },
        readiness: { state: 'not_ready' },
        ask: { hitl },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'x' }, ask: { hitl } },
      },
    }))
    const nrBtn = [...mounted.container.querySelectorAll('button')].find(btn => /resumePendingInChat/.test(btn.textContent ?? ''))
    if (nrBtn) await React.act(async () => { nrBtn.click() })
    assert.ok(resumed.some(r => r.kind === 'doc' && r.rp === '/ws/runs/c'))

    // Also render DecisionView with a not_ready store entry to cover the briefNotReady branch inside DecisionView
    storeEntry('session:s-nr').data = {
      run: { id: 'c2', path: '/ws/runs/c2' },
      readiness: { state: 'not_ready' },
      ask: { hitl },
      provenance: { sources: ['bp'] },
      process: { steps: [] },
    }
    storeEntry('session:s-nr').loading = false
    await mounted.rerender(createElement(DecisionView, {
      sessionId: 's-nr',
      cwd: '/ws',
      t,
      locale: 'en',
      session: { blank: true },
      onResumePendingCase: (rp, h) => { resumed.push({ kind: 'nrView', rp, h }) },
    }))
    const nrViewBtn = await vi.waitFor(() => {
      const btn = [...mounted!.container.querySelectorAll('button')].find(el => /resumePendingInChat/.test(el.textContent ?? ''))
      assert.ok(btn, 'readonly not_ready DecisionView renders resumePendingInChat button')
      return btn
    })
    await React.act(async () => { nrViewBtn.click() })
    assert.ok(resumed.some(r => r.kind === 'nrView' && r.rp === '/ws/runs/c2'))
  } finally {
    if (mounted) await mounted.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('UX v8 (3/3): buildStudioDetail returns readable derived metric labels, WhatIfLab renders friendly KPI labels with tooltips, and Decision Desk headlines run.question with localized audit labels', () => {
  const runDir = seedStudioCase()
  try {
    // Default fallback labels when neither model.json nor SCENARIOS.md declares label
    const studioDefault = buildStudioDetail(runDir)
    assert.equal(studioDefault.model.derived.length, 2)
    assert.equal(studioDefault.model.derived[0]?.label, 'Cash runway')
    assert.equal(studioDefault.model.derived[1]?.label, 'Revenue')

    // Explicit authored label in model.json & SCENARIOS.md Derived Metrics table wins
    fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
      derived: [
        { metric_id: 'M-RUNWAY', label: '现金跑道（月）', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-002' }, output: 13.33, unit: 'months', time_scope: 'month 0' },
        { metric_id: 'M-REV', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-003', arpu: 'B-004' }, output: 27840, unit: 'EUR', time_scope: 'month 12' },
      ],
    }), 'utf8')
    fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), [
      '# Scenarios',
      '',
      '## Derived Metrics',
      '',
      '| metric_id | label | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
      '|---|---|---|---|---|---|---|---|',
      '| M-RUNWAY | Fallback runway | cash / burn | calc.runway.v1 | B-001, B-002 | 13.33 | months | month 0 |',
      '| M-REV | **首年**月营收 | customers * arpu | calc.revenue.v1 | B-003, B-004 | 27840 | EUR | month 12 |',
    ].join('\n'), 'utf8')
    const studioAuthored = buildStudioDetail(runDir)
    assert.equal(studioAuthored.model.derived[0]?.label, '现金跑道（月）')
    assert.equal(studioAuthored.model.derived[1]?.label, '首年月营收')

    // Client WhatIfLab + decisionDocument in zh
    const tZh: Translator = key => ZH[key] ?? key
    const tEn: Translator = key => EN[key] ?? key
    const clientStudioDefault = toClientStudio(studioDefault)
    const clientStudioAuthored = toClientStudio(studioAuthored)
    const kpiDomZh = renderDom(createElement(WhatIfLab, { t: tZh, studio: clientStudioDefault, runPath: runDir }))
    const kpiLabelsZh = [...kpiDomZh.querySelectorAll('.bsim-kpi-label')]
    assert.equal(kpiLabelsZh.length, 2)
    assert.equal((kpiLabelsZh[0]?.textContent ?? '').trim(), '资金跑道', 'zh WhatIfLab localizes default runway formula cleanly')
    assert.equal(kpiLabelsZh[0]?.getAttribute('title'), 'M-RUNWAY (calc.runway.v1)', 'raw metric_id and formula_ref move to title tooltip')
    assert.equal((kpiLabelsZh[1]?.textContent ?? '').trim(), '营收规模')

    const kpiDomCustom = renderDom(createElement(WhatIfLab, { t: tZh, studio: clientStudioAuthored, runPath: runDir }))
    const kpiLabelsCustom = [...kpiDomCustom.querySelectorAll('.bsim-kpi-label')]
    assert.equal((kpiLabelsCustom[0]?.textContent ?? '').trim(), '现金跑道（月）', 'authored custom label wins over default formula label')
    assert.equal((kpiLabelsCustom[1]?.textContent ?? '').trim(), '首年月营收')

    const docZhDom = renderDom(createElement(decisionDocument, {
      t: tZh,
      cwd: runDir,
      studio: clientStudioDefault,
      p: {
        run: { id: 'case-coffee-pilot', question: '是否先开 3 家试点门店验证复购？', as_of: '2026-12-06T00:00:00.000Z' },
        brief: {
          call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'pilot first' },
          crux: [], change: [], against: { dissent: [], red_team: [] }, gaps: [], ask: { question: 'Q', options: [] },
        },
        process: { steps: [{ id: 'basis', state: 'ran' }] },
        provenance: { sources: ['SRC-1'] },
        audit: { dids: 5, decisions: 2 },
        final: { path: 'deliverables/FINAL.md', exists: true },
        errors: [],
      },
    }))
    const docTextZh = domText(docZhDom)
    assert.match(docTextZh, /是否先开 3 家试点门店验证复购？/, 'Decision Desk topbar headlines run.question')
    assert.match(docTextZh, /已核实判断: 5/, 'Decision Desk localizes D-ID count')
    assert.match(docTextZh, /人类决策记录: 2/, 'Decision Desk localizes DEC count')
    assert.doesNotMatch(docTextZh, /\bD-ID:\s*5|\bDEC:\s*2/, 'raw D-ID:/DEC: prefixes do not leak into visible text')
    assert.ok(docZhDom.querySelector('[title="D-ID"]') && docZhDom.querySelector('[title="DEC"]'), 'D-ID and DEC preserved on title tooltips')

    const docTextEn = renderText(createElement(decisionDocument, {
      t: tEn,
      cwd: runDir,
      studio: clientStudioDefault,
      p: {
        run: { id: 'case-coffee-pilot', question: 'Pilot 3 stores first?', as_of: '2026-12-06T00:00:00.000Z' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'clear' }, crux: [], change: [], against: {}, gaps: [], ask: { question: 'Q', options: [] } },
        process: { steps: [] }, provenance: { sources: [] }, audit: { dids: 3, decisions: 1 }, final: { exists: false }, errors: [],
      },
    }))
    assert.match(docTextEn, /Settled judgments: 3/)
    assert.match(docTextEn, /Human decisions: 1/)
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true })
  }
})

// BUG-625 regression
test('useProcess and useStudio refresh when projection advances without polling storms and ProcessTab tolerates missing checks or pev.findings', async () => {
  const { load: loadProjection, resetStore, useProcess } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { useStudio } = await import('../../packages/bizsim-pack/src/client/contract/studio-store.ts')
  resetStore()
  const origFetch = globalThis.fetch
  let projUpdatedAt = '2026-12-07T01:00:00Z'
  let projPhase = 'frame'
  let processFetches = 0
  let studioFetches = 0

  globalThis.fetch = async (url) => {
    const s = urlText(url)
    if (s.includes('detail=process')) {
      processFetches += 1
      return jsonRes({
        phases: [],
        phase: projPhase,
        run: { id: 'c1', path: '/ws/runs/c1' },
        checks: { total: processFetches, shown: processFetches, rows: [] },
        steps: [],
      })
    }
    if (s.includes('detail=studio')) {
      studioFetches += 1
      return jsonRes({
        schema: 1,
        basis: { items: [], counts: { total: studioFetches } },
        verdicts: [],
        scenarios: [],
      })
    }
    return jsonRes({
      run: { id: 'c1', path: '/ws/runs/c1', phase: projPhase, iteration: 1, updated_at: projUpdatedAt },
      readiness: { state: 'not_ready' },
    })
  }

  const procBox: { current: ProcessViewState | null } = { current: null }
  const studioBox: { current: StudioViewState | null } = { current: null }
  const Harness = () => {
    procBox.current = useProcess('session:s-live')
    studioBox.current = useStudio('session:s-live')
    return null
  }
  const mounted = await mountReal(createElement(Harness))
  try {
    await vi.waitFor(() => {
      assert.equal(processFetches, 1)
      assert.equal(studioFetches, 1)
    })

    // 1. The first known case is a transition from `no-run`: it refetches once
    // (BUG-743), and subsequent polls with the same fingerprint do not.
    await React.act(async () => {
      loadProjection('session:s-live')
      await flushMicro()
    })
    await vi.waitFor(() => {
      assert.equal(processFetches, 2, 'the first known case refetches the detail once')
      assert.equal(studioFetches, 2, 'the first known case refetches the studio once')
    })
    await React.act(async () => {
      loadProjection('session:s-live')
      await flushMicro()
    })
    assert.equal(processFetches, 2, 'unchanged projection fingerprint must not refetch process')
    assert.equal(studioFetches, 2, 'unchanged projection fingerprint must not refetch studio')

    // 2. Advancing projection phase / updated_at MUST refresh both useProcess and useStudio.
    projPhase = 'scenarios'
    projUpdatedAt = '2026-12-07T01:05:00Z'
    await React.act(async () => {
      loadProjection('session:s-live')
      await flushMicro()
    })
    await vi.waitFor(() => {
      assert.equal(processFetches, 3, 'useProcess must refresh when live projection advances')
      assert.equal(studioFetches, 3, 'useStudio must refresh when live projection advances')
    })
    const procData = procBox.current?.data
    assert.equal(isRecord(procData) ? procData.phase : undefined, 'scenarios')
    assert.equal(studioBox.current?.data?.basis?.counts?.total, 3)

    // 3. ProcessTab tolerates missing d.checks and d.pev.findings without throwing TypeError.
    const badDetail: ProcessDetail = {
      phases: [],
      pev: { iteration: 1, verdict: 'pass', items: [] },
    }
    Reflect.set(badDetail, 'checks', null)
    if (badDetail.pev) Reflect.set(badDetail.pev, 'findings', null)
    assert.doesNotThrow(() => {
      renderMarkup(createElement(processDocument, {
        t: k => EN[k] ?? k,
        p: { run: { id: 'c1', path: '/ws/runs/c1', phase: 'frame' }, final: { exists: false } },
        d: badDetail,
      }))
    }, 'processDocument must not throw when checks or pev.findings is missing')
  } finally {
    await mounted.unmount()
    globalThis.fetch = origFetch
    resetStore()
  }
})

test('STUDIO_LABS dispatches WhatIfLab for what-if and legacy omitted methods and returns null for unknown methods', () => {
  assert.strictEqual(STUDIO_LABS['what-if']?.component, WhatIfLab)
  assert.strictEqual(resolveStudioLab(undefined)?.component, WhatIfLab)
  assert.strictEqual(resolveStudioLab('what-if')?.component, WhatIfLab)
  assert.equal(resolveStudioLab('unknown-method'), null)

  const runDir = seedStudioCase()
  const detail = buildStudioDetail(runDir)
  assert.equal(detail.method, 'what-if')
  assert.equal(STUDIO_LABS['what-if']?.hasData(toClientStudio(detail)), true)
  assert.strictEqual(STUDIO_LABS['multi-period-cashflow']?.component, CashflowLab)
})

function assertLabelledRangesAndNamedButtons(html: string, label: string): void {
  assert.doesNotMatch(html, /<label\b[^>]*>(?:(?!<\/label>)[\s\S])*?<button\b/i, `${label}: button nested inside <label>`)
  assert.doesNotMatch(html, /<button\b[^>]*>(?:(?!<\/button>)[\s\S])*?<(?:button|a\s+href|input)\b/i, `${label}: nested interactive control inside <button>`)
  for (const match of html.matchAll(/<input\b([^>]*)>/gi)) {
    const attrs = match[1] ?? ''
    if (/type\s*=\s*["']hidden["']/i.test(attrs)) continue
    const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(attrs)
    const hasForLabel = idMatch?.[1] ? new RegExp(`<label\\b[^>]*\\bfor\\s*=\\s*["']${idMatch[1]}["']`, 'i').test(html) : false
    const hasAriaLabel = /\baria-label(?:ledby)?\s*=\s*["'][^"']+["']/i.test(attrs)
    assert.ok(hasForLabel || hasAriaLabel, `${label}: input missing accessible label: ${match[0]}`)
  }
}

test('STUDIO_LABS dispatches CashflowLab for multi-period-cashflow with bilingual accessible curves and read-only lever recalculation', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { evaluateCashflowModel } = await import('../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts')

  const basePeriods = [1, 2, 3, 4].map(t => ({
    t,
    revenue: 100000 + t * 50000,
    gross_margin: 0.6,
    fixed_opex: 80000,
    capex: t === 1 ? 250000 : 0,
  }))
  const pilotPeriods = [1, 2, 3, 4].map(t => ({
    t,
    revenue: 90000 + t * 40000,
    gross_margin: 0.62,
    fixed_opex: 55000,
    capex: t === 1 ? 100000 : 0,
  }))
  const evaluated = evaluateCashflowModel({
    schema: 'bizsim-timeseries/1',
    currency: 'EUR',
    period_unit: 'quarter',
    horizon_periods: 4,
    opening_cash_basis_ref: 'B-001',
    safety_buffer_basis_ref: 'B-002',
    strategies: [
      { id: 'base', label: 'Full Rollout', basis_refs: ['B-001', 'B-002'], periods: basePeriods },
      { id: 'pilot', label: 'City Pilot', basis_refs: ['B-001', 'B-002'], periods: pilotPeriods },
    ],
  }, { opening_cash: 400000, safety_buffer: 120000 })

  const studio: StudioData = {
    method: 'multi-period-cashflow',
    basis: {
      counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 },
      items: [
        { id: 'B-001', label: 'Opening Cash', value: '400000', unit: 'EUR', status: 'usable' },
        { id: 'B-002', label: 'Safety Buffer', value: '120000', unit: 'EUR', status: 'usable' },
      ],
    },
    sources: [{ id: 'SRC-1', locator: 'input/BP.md' }],
    model: {
      derived: [],
      numericBasis: { 'B-001': 400000, 'B-002': 120000 },
      cashflow: {
        schema: 'bizsim-timeseries/1',
        currency: 'EUR',
        period_unit: 'quarter',
        horizon_periods: 4,
        opening_cash: 400000,
        opening_cash_basis_ref: 'B-001',
        safety_buffer: 120000,
        safety_buffer_basis_ref: 'B-002',
        strategies: evaluated.strategies.map((s, idx) => ({
          ...s,
          periods: idx === 0 ? basePeriods : pilotPeriods,
        })),
      },
    },
    scenarios: [{ scenario: 'base', outputs: 'Q1 trough', trigger: 'buffer < 120k', human_owner: 'cfo' }],
    verdicts: [],
    criteria: [],
    errors: [],
  }

  assert.equal(STUDIO_LABS['multi-period-cashflow']?.hasData(studio), true)
  const drafts: string[] = []
  const views: Array<{ view: string; arg: string }> = []
  for (const [locale, dict, expectedTitle] of [
    ['zh', ZH, '多期现金流与 TCO 交互试算'],
    ['en', EN, 'Multi-Period Cashflow & TCO Lab'],
  ] as const) {
    const t: Translator = key => dict[key] ?? key
    const html = renderToStaticMarkup(createElement(decisionDocument, {
      t,
      studio,
      locale,
      cwd: '/tmp/cf-case',
      inputActions: { setDraft: text => drafts.push(text) },
      openView: (view, arg) => views.push({ view, arg }),
      p: {
        run: { id: 'case-cf', question: 'Launch pilot or full rollout?', as_of: '2026-12-13T00:00:00.000Z' },
        brief: {
          call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'buffer pressure' },
          crux: [], change: [], against: {}, gaps: [], ask: { question: 'Route?', options: [] },
        },
        process: { steps: [] },
        provenance: { sources: ['SRC-1'] },
        audit: { dids: 1, decisions: 0 },
        final: { exists: false },
        errors: [],
      },
    }))
    const decoded = html.replaceAll('&amp;', '&')
    assert.ok(decoded.includes(expectedTitle), `${locale}: missing CashflowLab title`)
    assert.ok(decoded.includes('<svg'), `${locale}: missing CashflowLab SVG chart`)
    assert.ok(decoded.includes('Full Rollout') && decoded.includes('City Pilot'), `${locale}: missing strategy rows`)
    assert.ok(decoded.includes(locale === 'zh' ? '第1季' : 'Q1'), `${locale}: missing localized period tokens`)
    assertLabelledRangesAndNamedButtons(html, `CashflowLab (${locale})`)
  }

  // Interactive read-only slider change recomputes metrics without modifying external files and enables draft Ask.
  const mounted = await mountReal(createElement(CashflowLab, {
    t: (key: string) => EN[key] ?? key,
    studio,
    runPath: '/tmp/cf-case',
    inputActions: { setDraft: (text: string) => drafts.push(text) },
    openView: (view: string, arg: string) => views.push({ view, arg }),
  }))
  try {
    const sliders = [...mounted.container.querySelectorAll<HTMLInputElement>('input[type="range"]')]
    assert.equal(sliders.length, 3, 'CashflowLab must mount 3 sensitivity sliders')
    const revSlider = sliders[0]
    assert.ok(revSlider)
    await setRangeValue(revSlider, '120')
    const boosted = evaluateCashflowModel({
      schema: 'bizsim-timeseries/1',
      currency: 'EUR',
      period_unit: 'quarter',
      horizon_periods: 4,
      opening_cash_basis_ref: 'B-001',
      safety_buffer_basis_ref: 'B-002',
      strategies: [
        { id: 'base', label: 'Full Rollout', periods: basePeriods },
        { id: 'pilot', label: 'City Pilot', periods: pilotPeriods },
      ],
    }, { opening_cash: 400000, safety_buffer: 120000 }, { revenueScale: 1.2 })
    const expectedMin = (boosted.strategies[0]?.summary.min_cash ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
    assert.ok(domText(mounted.container).includes(expectedMin), 'slider recalculation must match shared evaluateCashflowModel')

    const askBtn = [...mounted.container.querySelectorAll('button')].find(btn => (btn.textContent ?? '').includes('Ask in chat'))
    assert.ok(askBtn)
    await React.act(async () => { askBtn.click() })
    assert.equal(drafts.length, 1)
    assert.match(drafts[0] ?? '', /120%/)
    assert.deepEqual(views[0], { view: 'chat', arg: '' })

    // Reset button restores 100% levers cleanly; switching runPath also resets state; bad data renders error note cleanly.
    const resetBtn = [...mounted.container.querySelectorAll('button')].find(btn => (btn.textContent ?? '').includes('Reset baseline'))
    assert.ok(resetBtn)
    await React.act(async () => { resetBtn.click() })
    assert.equal(domText(mounted.container).includes('100%'), true)

    await mounted.rerender(createElement(CashflowLab, {
      t: (key: string) => EN[key] ?? key,
      studio,
      runPath: '/tmp/cf-case-next',
    }))

    const brokenStudio: StudioData = {
      ...studio,
      model: {
        ...studio.model,
        cashflow: studio.model?.cashflow ? { ...studio.model.cashflow, horizon_periods: 1 } : undefined,
      },
    }
    await mounted.rerender(createElement(CashflowLab, {
      t: (key: string) => EN[key] ?? key,
      studio: brokenStudio,
      runPath: '/tmp/cf-case-broken',
    }))
    assert.match(domText(mounted.container), /3\.\.60/)
  } finally {
    await mounted.unmount()
  }
})

// BUG-731 regression
test('CashflowLab localizes SVG axes and zh drafts, displays explicit safety_buffer, and keeps Y-axis labels clear of plot area', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { evaluateCashflowModel } = await import('../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts')
  const periods = Array.from({ length: 12 }, (_, idx) => ({
    t: idx + 1,
    revenue: 180000 + idx * 30000,
    gross_margin: 0.65,
    fixed_opex: 120000,
    capex: idx === 0 ? 900000 : 0,
  }))
  const evaluated = evaluateCashflowModel({
    schema: 'bizsim-timeseries/1',
    currency: 'CNY',
    period_unit: 'month',
    horizon_periods: 12,
    opening_cash_basis_ref: 'B-001',
    safety_buffer: 1500000,
    strategies: [{ id: 'base', label: '全量扩张方案', basis_refs: ['B-001'], periods }],
  }, { opening_cash: 6500000, safety_buffer: 1500000 })

  const studio: StudioData = {
    method: 'multi-period-cashflow',
    basis: {
      counts: { total: 1, usable: 1, conditional: 0, missing: 0, conflicting: 0 },
      items: [{ id: 'B-001', label: '期初现金', value: '6500000', unit: 'CNY', status: 'usable' }],
    },
    sources: [{ id: 'SRC-1', locator: 'input/BP.md' }],
    model: {
      derived: [],
      numericBasis: { 'B-001': 6500000 },
      cashflow: {
        schema: 'bizsim-timeseries/1',
        currency: 'CNY',
        period_unit: 'month',
        horizon_periods: 12,
        opening_cash: 6500000,
        opening_cash_basis_ref: 'B-001',
        safety_buffer: 1500000,
        strategies: evaluated.strategies.map(s => ({ ...s, periods })),
      },
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  }

  // 1. ZH & EN SSR checks: localized X-axis tokens (zero P1/P12), explicit numeric safety_buffer visible,
  // Y-axis right-aligned inside padLeft, and bsim-cashflow-lab grid span class.
  for (const [locale, dict, xFirst, xLast, bufferLabel] of [
    ['zh', ZH, '第1月', '第12月', '安全资金垫'],
    ['en', EN, 'M1', 'M12', 'Safety buffer'],
  ] as const) {
    const html = renderToStaticMarkup(createElement(CashflowLab, {
      t: (key: string) => dict[key] ?? key,
      studio,
      runPath: '/tmp/cf-731',
    }))
    assert.ok(html.includes('bsim-cashflow-lab'), `${locale}: must carry bsim-cashflow-lab full-width class`)
    assert.ok(html.includes(xFirst) && html.includes(xLast), `${locale}: missing localized SVG X-axis ${xFirst}/${xLast}`)
    assert.equal(/>P1</.test(html) || />P12</.test(html), false, `${locale}: raw P1/P12 must not leak into SVG`)
    assert.ok(html.includes(bufferLabel) && html.includes('1,500,000 CNY'), `${locale}: explicit numeric safety_buffer without ref must be visible`)

    const yAnchorMatches = [...html.matchAll(/<text[^>]*x="([^"]+)"[^>]*text-anchor="end"[^>]*>/g)]
    assert.ok(yAnchorMatches.length >= 2, `${locale}: Y-axis labels must use right-aligned text-anchor="end" clear of plot area`)
    const polylineMatch = /<polyline[^>]*points="([0-9.]+),/.exec(html)
    const padLeft = Number(polylineMatch?.[1] ?? '0')
    assert.ok(padLeft >= 60, `${locale}: padLeft (${padLeft}) must expand for 7-digit balances`)
  }

  const studioCss = fs.readFileSync(path.join(process.cwd(), 'packages/bizsim-pack/src/client/contract/studio.css'), 'utf8')
  assert.match(studioCss, /\.bsim-cashflow-lab[^{]*\{[^}]*grid-column:\s*1\s*\/\s*-1/, 'studio.css must span .bsim-cashflow-lab full grid width')

  // 2. Ask in chat (zh) must emit zero English snake_case field leaks.
  const drafts: string[] = []
  const mounted = await mountReal(createElement(CashflowLab, {
    t: (key: string) => ZH[key] ?? key,
    studio,
    runPath: '/tmp/cf-731-zh',
    inputActions: { setDraft: (text: string) => drafts.push(text) },
    openView: () => {},
  }))
  try {
    const askBtn = [...mounted.container.querySelectorAll('button')].find(btn => (btn.textContent ?? '').includes('带参数回对话追问'))
    assert.ok(askBtn)
    await React.act(async () => { askBtn.click() })
    const draft = drafts[0] ?? ''
    assert.doesNotMatch(draft, /min_cash=|funding_need=|payback=/, 'zh ask draft must not leak English field names')
    assert.match(draft, /全量扩张方案/, 'zh ask draft must preserve strategy label')
  } finally {
    await mounted.unmount()
  }
})

// BUG-743 regression
test('useStudio and useProcess refetch when projection transitions from no-run to an active case', async () => {
  const { load: loadProjection, resetStore, useProcess } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { useStudio } = await import('../../packages/bizsim-pack/src/client/contract/studio-store.ts')
  resetStore()
  const origFetch = globalThis.fetch
  let hasRun = false
  let processFetches = 0
  let studioFetches = 0
  globalThis.fetch = async (url) => {
    const target = urlText(url)
    if (!hasRun) return jsonRes({ code: 'no-run', run: null })
    if (target.includes('detail=process')) {
      processFetches += 1
      return jsonRes({ phases: [], phase: 'simulated', run: { id: 'case-alpha', path: '/ws/runs/case-alpha' }, checks: { total: 0, shown: 0, rows: [] }, steps: [] })
    }
    if (target.includes('detail=studio')) {
      studioFetches += 1
      return jsonRes({ schema: 1, basis: { items: [], counts: { total: 1 } }, verdicts: [], scenarios: [] })
    }
    return jsonRes({ run: { id: 'case-alpha', path: '/ws/runs/case-alpha', phase: 'simulated', iteration: 0, updated_at: '2026-12-13T00:00:00Z' }, readiness: { state: 'not_ready' } })
  }
  const procBox: { current: ProcessViewState | null } = { current: null }
  const studioBox: { current: StudioViewState | null } = { current: null }
  const Harness = () => {
    procBox.current = useProcess('session:s-bind')
    studioBox.current = useStudio('session:s-bind')
    return null
  }
  const mounted = await mountReal(createElement(Harness))
  try {
    await vi.waitFor(() => {
      assert.equal((procBox.current?.data as { code?: string } | null)?.code, 'no-run')
    })
    assert.equal(processFetches, 0, 'no-run has no detail to fetch')
    assert.equal(studioFetches, 0)

    hasRun = true
    await React.act(async () => {
      loadProjection('session:s-bind')
      await flushMicro()
    })
    await vi.waitFor(() => {
      assert.equal(processFetches, 1, 'the first active case must refetch process')
      assert.equal(studioFetches, 1, 'the first active case must refetch studio')
      assert.notEqual((procBox.current?.data as { code?: string } | null)?.code, 'no-run', 'the detail leaves no-run')
    })

    // The reverse transition is a change too: losing the case must clear the view.
    hasRun = false
    await React.act(async () => {
      loadProjection('session:s-bind')
      await flushMicro()
    })
    await vi.waitFor(() => {
      assert.equal(procBox.current?.data === null || (procBox.current?.data as { code?: string } | null)?.code === 'no-run', true, 'losing the case clears the process detail')
    })
  } finally {
    await mounted.unmount()
    globalThis.fetch = origFetch
    resetStore()
  }
})

test('WhatIfLab honors declared model.drivers, renders unachievable payback, judges unrounded 14m target, and resets cleanly', async () => {
  const tZh: Translator = key => ZH[key] ?? key
  const tEn: Translator = key => EN[key] ?? key
  const studio: StudioData = {
    method: 'what-if',
    basis: {
      items: [
        { id: 'B-01', label: '单店投入', value: '850000', unit: 'CNY', status: 'usable' },
        { id: 'B-02', label: '日均杯数', value: '240', unit: 'cups/day', status: 'conditional' },
        { id: 'B-03', label: '每杯售价', value: '26', unit: 'CNY', status: 'usable' },
        { id: 'B-04', label: '毛利率', value: '0.64', unit: 'ratio', status: 'usable' },
        { id: 'B-07', label: '月营业天数', value: '30', unit: 'days', status: 'usable' },
        { id: 'B-08', label: '月固定成本', value: '75000', unit: 'CNY/month', status: 'usable' },
        { id: 'B-09', label: '目标回本期', value: '14', unit: 'months', status: 'usable' },
      ],
    },
    model: {
      numericBasis: { 'B-01': 850000, 'B-02': 240, 'B-03': 26, 'B-04': 0.64, 'B-07': 30, 'B-08': 75000, 'B-09': 14 },
      drivers: [
        { basis_id: 'B-02', min: 120, max: 480, step: 1 },
        { basis_id: 'B-03', min: 18, max: 36, step: 1 },
        { basis_id: 'B-08', min: 55000, max: 105000, step: 5000 },
      ],
      derived: [
        { metric_id: 'M-NET', formula_ref: 'calc.unit_contribution_after_fixed.v1', inputs: { daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' }, unit: 'CNY/month' },
        { metric_id: 'M-PAYBACK', formula_ref: 'calc.static_payback_months.v1', inputs: { capex: 'B-01', daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' }, unit: 'months' },
        { metric_id: 'M-BREAKEVEN', formula_ref: 'calc.breakeven_daily_units.v1', inputs: { monthly_fixed_cost: 'B-08', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04' }, unit: 'units/day' },
        { metric_id: 'M-TARGET', formula_ref: 'calc.target_payback_daily_units.v1', inputs: { capex: 'B-01', monthly_fixed_cost: 'B-08', target_payback_months: 'B-09', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04' }, unit: 'units/day' },
      ],
    },
  }
  const sliderOf = (root: ParentNode, driverId: string): HTMLInputElement | null =>
    root.querySelector<HTMLInputElement>(`input[data-driver="${driverId}"]`)
  const mounted = await mountReal(createElement(WhatIfLab, { t: tZh, studio, runPath: 'specimen:cafe-payback', basisMap: {}, sourceMap: {} }))
  try {
    const sliders = [...mounted.container.querySelectorAll<HTMLInputElement>('input[type="range"]')]
    assert.deepEqual(sliders.map(s => s.getAttribute('data-driver')), ['B-02', 'B-03', 'B-08'])
    assert.equal(sliders[0]?.getAttribute('min'), '120')
    assert.equal(sliders[0]?.getAttribute('max'), '480')
    assert.equal(sliders[0]?.getAttribute('step'), '1')
    assert.match(domText(mounted.container), /44808|44,808/)
    assert.match(domText(mounted.container), /18\.97/)
    assert.match(domText(mounted.container), /151/)
    assert.match(domText(mounted.container), /272/)

    // 150 cups -> net -120, payback unachievable (never negative or Infinity).
    await setRangeValue(sliderOf(mounted.container, 'B-02')!, '150')
    const at150Zh = domText(mounted.container)
    assert.match(at150Zh, /-120/)
    assert.match(at150Zh, /无法回本/)
    assert.doesNotMatch(at150Zh, /Infinity|NaN/)

    await mounted.rerender(createElement(WhatIfLab, { t: tEn, studio, runPath: 'specimen:cafe-payback', basisMap: {}, sourceMap: {} }))
    assert.match(domText(mounted.container), /Cannot pay back/)
    await mounted.rerender(createElement(WhatIfLab, { t: tZh, studio, runPath: 'specimen:cafe-payback', basisMap: {}, sourceMap: {} }))

    // 151 cups -> covers fixed costs (positive contribution).
    await setRangeValue(sliderOf(mounted.container, 'B-02')!, '151')
    assert.match(domText(mounted.container), /379\.2/)

    // 271 cups -> missed 14m target; 272 cups -> met 14m target.
    await setRangeValue(sliderOf(mounted.container, 'B-02')!, '271')
    assert.match(domText(mounted.container), /14\.1/)
    assert.match(domText(mounted.container), /未达.*14/)

    await setRangeValue(sliderOf(mounted.container, 'B-02')!, '272')
    assert.match(domText(mounted.container), /13\.98/)
    assert.match(domText(mounted.container), /已达.*14|可达/)

    // Price & fixed-cost linkage + Reset returns 240 / 26 / 75000.
    await setRangeValue(sliderOf(mounted.container, 'B-03')!, '30')
    await setRangeValue(sliderOf(mounted.container, 'B-08')!, '80000')
    assert.equal(sliderOf(mounted.container, 'B-03')?.value, '30')
    assert.equal(sliderOf(mounted.container, 'B-08')?.value, '80000')
    const resetBtn = [...mounted.container.querySelectorAll('button')].find(btn => (btn.textContent ?? '').includes('重置基准'))
    assert.ok(resetBtn)
    await React.act(async () => { resetBtn.click() })
    assert.equal(sliderOf(mounted.container, 'B-02')?.value, '240')
    assert.equal(sliderOf(mounted.container, 'B-03')?.value, '26')
    assert.equal(sliderOf(mounted.container, 'B-08')?.value, '75000')

    // Unrounded target boundary: raw = 14.004 rounds to 14.00 yet MUST still report missed!
    const rawStudio: StudioData = {
      ...studio,
      model: {
        ...studio.model,
        numericBasis: { ...studio.model?.numericBasis, 'B-01': 140040, 'B-02': 100, 'B-03': 100, 'B-04': 1, 'B-07': 1, 'B-08': 0, 'B-09': 14 },
        drivers: [{ basis_id: 'B-02', min: 50, max: 150, step: 1 }],
      },
    }
    await mounted.rerender(createElement(WhatIfLab, { t: tZh, studio: rawStudio, runPath: 'specimen:raw-check', basisMap: {}, sourceMap: {} }))
    assert.match(domText(mounted.container), /未达.*14/, 'raw=14.004 must stay missed even when rounded to 14')
  } finally {
    await mounted.unmount()
  }
})

test('dual-sandbox-studio-upgrade: buildStudioDetail exposes scenarios, conditional_refs, subagent, diff, posture', () => {
  const runDir = seedStudioCase()
  try {
    // Give frame/GOAL.md a valid posture table.
    fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), [
      '# GOAL',
      '',
      '## Run posture',
      '',
      '| field | value | source | note |',
      '|---|---|---|---|',
      '| family | underwriting | declared | test underwriting |',
      '| evidence | bp_only | declared | bp only test |',
      '| output | brief | declared | brief test |',
      '',
      '## Fixed constraints',
      '',
      '| id | constraint | source |',
      '|---|---|---|',
      '| FC-1 | Protect runway | input/BP.md |',
    ].join('\n'), 'utf8')

    // Populate model.json with scenarios[] (including non-slider override and uncomputed entry) and conditional_refs.
    fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
      drivers: [{ basis_id: 'B-003', min: 60, max: 200, step: 10 }],
      scenarios: [
        {
          id: 'base',
          label: 'Base',
          outputs: { 'M-RUNWAY': 13.33, 'M-REV': 27840 },
          deltas: { 'M-RUNWAY': 0, 'M-REV': 0 },
          conditional_refs: ['B-003', 'B-004'],
        },
        {
          id: 'upside',
          label: 'Upside',
          overrides: { 'B-003': 160, 'B-004': 250 },
          outputs: { 'M-RUNWAY': 13.33, 'M-REV': 40000 },
          deltas: { 'M-RUNWAY': 0, 'M-REV': 12160 },
          conditional_refs: ['B-003', 'B-004'],
        },
        {
          id: 'uncomputed',
          label: 'Shock',
          uncomputed_reason: 'missing churn baseline',
        },
      ],
      derived: [
        {
          metric_id: 'M-RUNWAY',
          formula_ref: 'calc.runway.v1',
          inputs: { cash: 'B-001', monthly_burn: 'B-002' },
          output: 13.33,
          unit: 'months',
          time_scope: 'month 0',
        },
        {
          metric_id: 'M-REV',
          formula_ref: 'calc.revenue.v1',
          inputs: { customers: 'B-003', arpu: 'B-004' },
          output: 27840,
          unit: 'EUR',
          time_scope: 'month 12',
          conditional_refs: ['B-003', 'B-004'],
        },
      ],
    }), 'utf8')

    // Simulate iteration 2 with history/iter-1 snapshot for iterationDiff.
    const iter1Dir = path.join(runDir, 'history', 'iter-1')
    fs.mkdirSync(path.join(iter1Dir, 'basis'), { recursive: true })
    fs.mkdirSync(path.join(iter1Dir, 'scenarios'), { recursive: true })
    fs.mkdirSync(path.join(iter1Dir, 'panel/verdicts'), { recursive: true })
    fs.mkdirSync(path.join(iter1Dir, 'assessment'), { recursive: true })
    fs.writeFileSync(path.join(iter1Dir, 'basis/basis.json'), JSON.stringify({
      items: [{ basis_id: 'B-001', value: '500000', unit: 'EUR', status: 'usable', use_mode: 'base' }],
    }), 'utf8')
    fs.writeFileSync(path.join(iter1Dir, 'scenarios/model.json'), JSON.stringify({
      derived: [{ metric_id: 'M-RUNWAY', output: 11.11, unit: 'months' }],
    }), 'utf8')
    fs.writeFileSync(path.join(iter1Dir, 'panel/verdicts/cfo.json'), JSON.stringify({
      lens: 'cfo',
      verdict: 'conditional',
      confidence: 3,
    }), 'utf8')
    fs.writeFileSync(path.join(iter1Dir, 'assessment/DECISION.json'), JSON.stringify({
      call: { recommendation: 'conditional_go', confidence: 'low' },
    }), 'utf8')
    fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify({
      call: { recommendation: 'go', confidence: 'medium' },
    }), 'utf8')

    const statePath = path.join(runDir, 'state.json')
    const stateJson = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>
    stateJson.iteration = 2
    stateJson.session_id = 'session-root-1'
    stateJson.subagents = [
      { sessionId: 'sub-cfo-1', role: 'bizsim-panelist-cfo', mode: 'one-shot' },
      { sessionId: 'sub-other-1', role: 'analyst', mode: 'one-shot' },
    ]
    fs.writeFileSync(statePath, `${JSON.stringify(stateJson, null, 2)}\n`, 'utf8')

    const studio = buildStudioDetail(runDir, readState(runDir), {
      preloadedSubagents: [
        { sessionId: 'sub-cfo-1', role: 'bizsim-panelist-cfo', mode: 'one-shot' },
        { sessionId: 'sub-cmo-1', role: 'cmo', mode: 'continuable' },
      ],
    })
    assert.equal(studio.model.scenarios?.length, 3, 'model.scenarios must expose model.json scenarios[]')
    assert.equal(studio.model.scenarios?.[1]?.id, 'upside')
    assert.deepEqual(studio.model.scenarios?.[1]?.overrides, { 'B-003': 160, 'B-004': 250 })
    assert.deepEqual(studio.conditional_refs, ['B-003', 'B-004'])
    assert.deepEqual(studio.model.derived.find(d => d.metric_id === 'M-REV')?.conditional_refs, ['B-003', 'B-004'])

    const cfo = studio.verdicts.find(v => v.lens === 'cfo')
    const cmo = studio.verdicts.find(v => v.lens === 'cmo')
    const ops = studio.verdicts.find(v => v.lens === 'ops')
    assert.equal(cfo?.subagent_session_id, 'sub-cfo-1')
    assert.equal(cmo?.subagent_session_id, 'sub-cmo-1')
    assert.equal(cmo?.subagent_mode, 'continuable')
    assert.equal(ops?.subagent_session_id, null)

    assert.equal(studio.posture.present, true)
    assert.equal(studio.posture.family, 'underwriting')
    assert.equal(studio.posture.evidence, 'bp_only')
    assert.equal(studio.posture.output, 'brief')
    assert.equal(studio.posture.summary, 'family=underwriting, evidence=bp_only, output=brief')

    assert.ok(studio.iterationDiff?.available, 'iterationDiff must be available when iteration >= 1')
    assert.equal(studio.iterationDiff?.from, 1)
    assert.equal(studio.iterationDiff?.to, 2)
    assert.ok(studio.iterationDiff?.basis.changes.some(c => c.id === 'B-001'))
    assert.ok(studio.iterationDiff?.metrics.some(m => m.id === 'M-RUNWAY'))
    assert.ok(studio.iterationDiff?.panel.some(p => p.lens === 'cfo'))
    assert.equal(studio.iterationDiff?.decision.changed, true)
    assert.equal(studio.iterationDiff?.decision.afterRecommendation, 'go')

    // Offline / null session_id always yields null subagent_session_id
    stateJson.session_id = null
    stateJson.subagents = undefined
    fs.writeFileSync(statePath, `${JSON.stringify(stateJson, null, 2)}\n`, 'utf8')
    const offlineStudio = buildStudioDetail(runDir, readState(runDir))
    assert.ok(offlineStudio.verdicts.every(v => v.subagent_session_id === null))
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true })
  }
})

test('dual-sandbox-studio-upgrade: WhatIfLab renders scenario preset pills and non-slider override badges', async () => {
  const tZh: Translator = key => ZH[key] ?? key
  const tEn: Translator = key => EN[key] ?? key
  const studio: StudioData = {
    method: 'what-if',
    basis: {
      items: [
        { id: 'B-003', label: 'Customers', unit: 'studios', status: 'conditional' },
        { id: 'B-004', label: 'ARPU', unit: 'EUR', status: 'conditional' },
      ],
    },
    model: {
      numericBasis: { 'B-003': 100, 'B-004': 200 },
      drivers: [{ basis_id: 'B-003', min: 50, max: 200, step: 10 }],
      derived: [
        { metric_id: 'M-REV', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-003', arpu: 'B-004' }, unit: 'EUR' },
      ],
      scenarios: [
        { id: 'base', label: 'Base Case' },
        { id: 'upside', label: 'Upside Case', overrides: { 'B-003': 150, 'B-004': 250 } },
        { id: 'shock', label: 'Shock Case', uncomputed_reason: 'missing data' },
      ],
    },
  }
  const mounted = await mountReal(createElement(WhatIfLab, {
    t: tEn,
    studio,
    runPath: '/ws/runs/case-presets',
    basisMap: {
      'B-003': { id: 'B-003', label: 'Customers', unit: 'studios' },
      'B-004': { id: 'B-004', label: 'ARPU', unit: 'EUR' },
    },
    sourceMap: {},
  }))
  try {
    const presetBtns = [...mounted.container.querySelectorAll<HTMLButtonElement>('button[data-scenario-preset]')]
    assert.deepEqual(presetBtns.map(b => b.getAttribute('data-scenario-preset')), ['base', 'upside', 'shock'])
    assert.equal(presetBtns[2]?.disabled, true, 'uncomputed scenario pill must be disabled')

    // Click upside -> moves slider B-003 to 150, applies non-slider override B-004=250 -> M-REV = 37500, shows badge for B-004.
    await React.act(async () => { presetBtns[1]!.click() })
    const slider = mounted.container.querySelector<HTMLInputElement>('input[data-driver="B-003"]')
    assert.equal(slider?.value, '150')
    const txt = domText(mounted.container)
    assert.match(txt, /37,500/)
    assert.match(txt, /B-004/)
    assert.match(txt, /250 EUR/)
    assert.match(txt, /non-slider override/i)

    // zh copy check
    await mounted.rerender(createElement(WhatIfLab, {
      t: tZh,
      studio,
      runPath: '/ws/runs/case-presets',
      basisMap: { 'B-004': { id: 'B-004', label: 'ARPU', unit: 'EUR' } },
      sourceMap: {},
    }))
    assert.match(domText(mounted.container), /非滑块覆盖/)
  } finally {
    await mounted.unmount()
  }
})

test('dual-sandbox-studio-upgrade: CashflowLab upgrades risk, readout, insight, refs, payback_kind, arDaysDelta', async () => {
  const { evaluateCashflowModel } = await import('../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts')

  const cashOutPeriods = [
    { t: 1, revenue: 100, gross_margin: 0.8, fixed_opex: 40, capex: 200, ar_days: 30, ap_days: 0 },
    { t: 2, revenue: 150, gross_margin: 0.8, fixed_opex: 40, capex: 0, ar_days: 30, ap_days: 0 },
    { t: 3, revenue: 180, gross_margin: 0.8, fixed_opex: 40, capex: 0, ar_days: 30, ap_days: 0 },
  ]
  const bufferDipPeriods = [
    { t: 1, revenue: 200, gross_margin: 0.8, fixed_opex: 50, capex: 130, ar_days: 0, ap_days: 0 },
    { t: 2, revenue: 200, gross_margin: 0.8, fixed_opex: 50, capex: 0, ar_days: 0, ap_days: 0 },
    { t: 3, revenue: 200, gross_margin: 0.8, fixed_opex: 50, capex: 0, ar_days: 0, ap_days: 0 },
  ]
  const safePositivePeriods = [
    { t: 1, revenue: 300, gross_margin: 0.8, fixed_opex: 50, capex: 0, ar_days: 0, ap_days: 0 },
    { t: 2, revenue: 300, gross_margin: 0.8, fixed_opex: 50, capex: 0, ar_days: 0, ap_days: 0 },
    { t: 3, revenue: 300, gross_margin: 0.8, fixed_opex: 50, capex: 0, ar_days: 0, ap_days: 0 },
  ]
  const evaluated = evaluateCashflowModel({
    schema: 'bizsim-timeseries/1',
    currency: 'EUR',
    period_unit: 'month',
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-001',
    safety_buffer_basis_ref: 'B-002',
    strategies: [
      { id: 'base', label: 'Strained AR', basis_refs: ['B-001', 'B-003'], periods: cashOutPeriods },
      { id: 'dip', label: 'Buffer Dip', basis_refs: ['B-001', 'B-002'], periods: bufferDipPeriods },
      { id: 'safe', label: 'Positive Start', basis_refs: ['B-001'], periods: safePositivePeriods },
    ],
  }, { opening_cash: 50, safety_buffer: 60 })

  const studio: StudioData = {
    method: 'multi-period-cashflow',
    conditional_refs: ['B-003'],
    basis: {
      counts: { total: 3, usable: 2, conditional: 1, missing: 0, conflicting: 0 },
      items: [
        { id: 'B-001', label: 'Opening cash', value: '50', unit: 'EUR', status: 'usable' },
        { id: 'B-002', label: 'Safety buffer', value: '60', unit: 'EUR', status: 'usable' },
        { id: 'B-003', label: 'AR terms', value: '30', unit: 'days', status: 'conditional' },
      ],
    },
    model: {
      derived: [],
      numericBasis: { 'B-001': 50, 'B-002': 60 },
      cashflow: {
        schema: 'bizsim-timeseries/1',
        currency: 'EUR',
        period_unit: 'month',
        horizon_periods: 3,
        opening_cash: 50,
        opening_cash_basis_ref: 'B-001',
        safety_buffer: 60,
        safety_buffer_basis_ref: 'B-002',
        strategies: evaluated.strategies.map((s, idx) => ({
          ...s,
          periods: idx === 0 ? cashOutPeriods : (idx === 1 ? bufferDipPeriods : safePositivePeriods),
          ...(idx === 0 ? { conditional_refs: ['B-003'] } : {}),
        })),
      },
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  }

  const tEn: Translator = key => EN[key] ?? key
  const tZh: Translator = key => ZH[key] ?? key
  const mounted = await mountReal(createElement(CashflowLab, {
    t: tEn,
    studio,
    runPath: '/ws/runs/cf-upgrade',
    basisMap: {
      'B-001': { id: 'B-001', label: 'Opening cash', status: 'usable' },
      'B-003': { id: 'B-003', label: 'AR terms', status: 'conditional' },
    },
    sourceMap: {},
  }))
  try {
    const txtEn = domText(mounted.container)
    assert.match(txtEn, /Below 0 · cash-out risk/)
    assert.match(txtEn, /Below buffer · needs/)
    assert.match(txtEn, /Above safety buffer/)
    assert.match(txtEn, /Positive from start/)
    assert.match(txtEn, /Profitable on paper, cash-strained/i)
    assert.match(txtEn, /B-003/)
    assert.match(txtEn, /Conditional.*B-003/i)

    // Active strategy 'base' has ar_days > 0 -> 4 sliders including arDaysDelta.
    const sliders4 = [...mounted.container.querySelectorAll<HTMLInputElement>('input[type="range"]')]
    assert.equal(sliders4.length, 4, 'active strategy with ar_days > 0 must mount 4th AR-days slider')
    const arSlider = sliders4.find(s => s.getAttribute('data-lever') === 'arDaysDelta')
    assert.ok(arSlider)
    await setRangeValue(arSlider, '30')
    const stressed = evaluateCashflowModel({
      schema: 'bizsim-timeseries/1',
      currency: 'EUR',
      period_unit: 'month',
      horizon_periods: 3,
      opening_cash_basis_ref: 'B-001',
      safety_buffer_basis_ref: 'B-002',
      strategies: [{ id: 'base', label: 'Strained AR', periods: cashOutPeriods }],
    }, { opening_cash: 50, safety_buffer: 60 }, { arDaysDelta: 30 })
    const expectedMin = (stressed.strategies[0]?.summary.min_cash ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
    assert.ok(domText(mounted.container).includes(expectedMin), 'AR-days slider must recalculate cashflow via shared engine')

    // Interactive SVG per-period readout via keyboard ArrowRight
    const region = mounted.container.querySelector('.bsim-cashflow-chart-frame')
    assert.ok(region, 'SVG chart frame must exist')
    await React.act(async () => {
      region.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    })
    assert.equal(mounted.container.querySelectorAll('.bsim-cashflow-readout').length, 1, 'keyboard selection renders readout')

    // Switching active strategy to 'safe' (ar_days=0, ap_days=0) hides 4th AR-days slider (back to 3).
    const safePill = mounted.container.querySelector<HTMLButtonElement>('button[data-cashflow-strategy="safe"]')
    assert.ok(safePill, 'strategy selector button must exist')
    await React.act(async () => { safePill.click() })
    assert.equal(mounted.container.querySelectorAll('input[type="range"]').length, 3)

    // Verify zh localization for honest positive_from_start and insight banner.
    await mounted.rerender(createElement(CashflowLab, {
      t: tZh,
      studio,
      runPath: '/ws/runs/cf-upgrade',
      basisMap: {},
      sourceMap: {},
    }))
    const zhTxt = domText(mounted.container)
    assert.match(zhTxt, /首期即正/)
    assert.match(zhTxt, /跌破 0 · 断流风险/)
    assert.match(zhTxt, /账面盈利但现金承压/)
    // Positive-start strategy cell must NOT show 未回本 for its payback.
    const safeRow = [...mounted.container.querySelectorAll('tr')].find(tr => domText(tr).includes('Positive Start'))
    assert.ok(safeRow)
    assert.doesNotMatch(domText(safeRow), /未回本/)
  } finally {
    await mounted.unmount()
  }
})

test('dual-sandbox-studio-upgrade: IterationDiffCard gates on iteration >= 2 and panel links subagent', async () => {
  const tZh: Translator = key => ZH[key] ?? key
  const tEn: Translator = key => EN[key] ?? key
  const diff = {
    available: true,
    from: 1,
    to: 2,
    basis: {
      available: true,
      changes: [{
        id: 'B-001',
        change: 'modified' as const,
        before: { value: '500000', unit: 'EUR', status: 'usable', use_mode: 'base' },
        after: { value: '600000', unit: 'EUR', status: 'usable', use_mode: 'base' },
      }],
    },
    metrics: [{ id: 'M-RUNWAY', source: 'model' as const, unit: 'months', before: 11.11, after: 13.33, delta: 2.22 }],
    panel: [{ lens: 'cfo', beforeVerdict: 'conditional', afterVerdict: 'oppose', beforeConfidence: 3, afterConfidence: 4 }],
    decision: {
      beforeRecommendation: 'conditional_go',
      afterRecommendation: 'no_go',
      beforeConfidence: 'medium',
      afterConfidence: 'high',
      changed: true,
    },
  }
  const opened: string[] = []
  const studioWithDiff: StudioData = {
    verdicts: [
      { lens: 'cfo', verdict: 'oppose', bucket: 'oppose', confidence: 4, subagent_session_id: 'sub-cfo-99', subagent_mode: 'one-shot' },
    ],
    iterationDiff: diff,
  }
  const baseProj = {
    run: { id: 'case-iter', question: 'Q?', as_of: '2026-12-26T00:00:00.000Z' },
    brief: {
      call: { recommendation: 'no_go', confidence: 'high', confidence_reason: 'risk' },
      crux: [],
      change: [],
      against: {},
      gaps: [],
      ask: { question: 'Q', options: [] },
    },
    process: { steps: [] },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: false },
  }

  // iteration 0 -> diff card hidden; iteration 1 -> diff card rendered (first rerun)
  const iter0Txt = renderText(createElement(decisionDocument, {
    t: tEn,
    cwd: '/ws',
    sessionId: 'session-parent-1',
    studio: studioWithDiff,
    p: { ...baseProj, run: { ...baseProj.run, iteration: 0 } },
  }))
  assert.doesNotMatch(iter0Txt, /Round comparison/)

  const iter1Txt = renderText(createElement(decisionDocument, {
    t: tEn,
    cwd: '/ws',
    sessionId: 'session-parent-1',
    studio: studioWithDiff,
    p: { ...baseProj, run: { ...baseProj.run, iteration: 1 } },
  }))
  assert.match(iter1Txt, /Round comparison/)

  // iteration 2 -> diff card rendered (EN + ZH) + subagent link opens subagentchat resource
  const mounted = await mountReal(createElement(decisionDocument, {
    t: tEn,
    cwd: '/ws',
    sessionId: 'session-parent-1',
    openResource: (addr) => { opened.push(addr); return true },
    studio: studioWithDiff,
    p: { ...baseProj, run: { ...baseProj.run, iteration: 2 } },
  }))
  try {
    const txtEn = domText(mounted.container)
    assert.match(txtEn, /Round comparison \(Iter 1 → Iter 2\)/)
    assert.match(txtEn, /B-001/)
    assert.match(txtEn, /M-RUNWAY/)
    assert.match(txtEn, /Finance \(CFO\)/)
    assert.match(txtEn, /No-go/)

    const subBtn = [...mounted.container.querySelectorAll('button')].find(btn => (btn.textContent ?? '').includes('View reasoning'))
    assert.ok(subBtn, 'panel card with subagent_session_id renders View reasoning button')
    await React.act(async () => { subBtn.click() })
    assert.equal(opened.length, 1)
    assert.match(opened[0] ?? '', /^dsh-resource:\/\/subagentchat\/session\/sub-cfo-99\?/)

    await mounted.rerender(createElement(decisionDocument, {
      t: tZh,
      cwd: '/ws',
      sessionId: 'session-parent-1',
      studio: studioWithDiff,
      p: { ...baseProj, run: { ...baseProj.run, iteration: 2 } },
    }))
    assert.match(domText(mounted.container), /本轮对比/)
  } finally {
    await mounted.unmount()
  }
})

test('Wave 4 studio fixes: unavailable subagents skipped, seat normalization + other bucket, localized basis unavailable, strategy-scoped AR slider', async () => {
  const { canonicalSeatLabel } = await import('../../packages/bizsim-pack/src/client/contract/trust-proof.ts')
  const { IterationDiffCard } = await import('../../packages/bizsim-pack/src/client/decision/iteration-diff-card.tsx')
  const { PanelSpectrumMatrix } = await import('../../packages/bizsim-pack/src/client/decision/charts.tsx')
  const { evaluateCashflowModel } = await import('../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts')
  const tZh = (key: string) => ZH[key] ?? key
  assert.equal(canonicalSeatLabel(tZh, 'customer-ceo'), ZH['seat.customer_ceo'])
  assert.equal(canonicalSeatLabel(tZh, 'skeptic'), ZH['seat.skeptic'])

  const unavailTxt = renderText(createElement(IterationDiffCard, {
    t: tZh,
    iteration: 1,
    diff: {
      available: true,
      from: 0,
      to: 1,
      basis: { available: false, note: 'raw english note', changes: [] },
      metrics: [],
      panel: [],
      decision: { changed: false, beforeRecommendation: null, afterRecommendation: null, beforeConfidence: null, afterConfidence: null },
    },
  }))
  assert.doesNotMatch(unavailTxt, /raw english note/)
  assert.match(unavailTxt, new RegExp(ZH['studio.iterDiffBasisUnavailable']!))

  const matrixTxt = renderText(createElement(PanelSpectrumMatrix, {
    t: tZh,
    verdicts: [
      { lens: 'cfo', verdict: 'support', bucket: 'support', confidence: 4 },
      { lens: 'skeptic', verdict: 'abstain', bucket: 'other', confidence: 3 },
    ],
  }))
  assert.match(matrixTxt, /其他 1/)

  const arRes = evaluateCashflowModel({
    schema: 'bizsim-timeseries/1',
    currency: 'CNY',
    period_unit: 'month',
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-001',
    strategies: [
      {
        id: 'base',
        label: 'Base',
        periods: [
          { t: 1, revenue: 100, gross_margin: 0.5, fixed_opex: 20, ar_days: 30 },
          { t: 2, revenue: 100, gross_margin: 0.5, fixed_opex: 20, ar_days: 30 },
          { t: 3, revenue: 100, gross_margin: 0.5, fixed_opex: 20, ar_days: 30 },
        ],
      },
      {
        id: 'pilot',
        label: 'Pilot',
        periods: [
          { t: 1, revenue: 100, gross_margin: 0.5, fixed_opex: 20, ar_days: 30 },
          { t: 2, revenue: 100, gross_margin: 0.5, fixed_opex: 20, ar_days: 30 },
          { t: 3, revenue: 100, gross_margin: 0.5, fixed_opex: 20, ar_days: 30 },
        ],
      },
    ],
  }, { opening_cash: 100 }, { arDaysDelta: 30, arDaysDeltaStrategyId: 'pilot' })
  assert.notEqual(arRes.strategies[0]?.summary.ending_cash, arRes.strategies[1]?.summary.ending_cash)
})

test('buildStudioDetail generalizes all 5 method payloads, cross-engine conditional_refs, and shared hasStudioModelData', async () => {
  const { hasStudioModelData } = await import('../../packages/bizsim-pack/src/shared/methods/registry.ts')
  const { FUNNEL_COHORT_NODE_METHOD } = await import('../../packages/bizsim-pack/src/lib/methods/funnel-cohort.ts')
  const { INVENTORY_WC_NODE_METHOD } = await import('../../packages/bizsim-pack/src/lib/methods/inventory-working-capital.ts')
  const { PRICING_MIX_NODE_METHOD } = await import('../../packages/bizsim-pack/src/lib/methods/pricing-channel-mix.ts')

  assert.equal(hasStudioModelData(null), false)
  assert.equal(hasStudioModelData({ method: 'what-if', model: { derived: [], numericBasis: {} } }), false)

  const cases: ReadonlyArray<{
    readonly method: 'funnel-cohort' | 'inventory-working-capital' | 'pricing-channel-mix'
    readonly artifactFile: string
    readonly payloadKey: 'funnelCohort' | 'inventoryWorkingCapital' | 'pricingChannelMix'
    readonly example: Record<string, unknown>
  }> = [
    {
      method: 'funnel-cohort',
      artifactFile: FUNNEL_COHORT_NODE_METHOD.artifactFile,
      payloadKey: 'funnelCohort',
      example: FUNNEL_COHORT_NODE_METHOD.minimalExampleJson(),
    },
    {
      method: 'inventory-working-capital',
      artifactFile: INVENTORY_WC_NODE_METHOD.artifactFile,
      payloadKey: 'inventoryWorkingCapital',
      example: INVENTORY_WC_NODE_METHOD.minimalExampleJson(),
    },
    {
      method: 'pricing-channel-mix',
      artifactFile: PRICING_MIX_NODE_METHOD.artifactFile,
      payloadKey: 'pricingChannelMix',
      example: PRICING_MIX_NODE_METHOD.minimalExampleJson(),
    },
  ]

  for (const spec of cases) {
    const root = tempDir(`bsim-studio-${spec.method}-`)
    const ws = path.join(root, 'ws')
    const runDir = path.join(ws, 'runs', `case-${spec.method}`)
    fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
    writeRunSetMarker(path.join(ws, 'runs'))
    initRun({ runDir, bpPath: BP, runType: 'quick_review', simulationMethod: spec.method })
    fs.writeFileSync(path.join(runDir, 'basis/sources.json'), JSON.stringify({
      sources: [{ source_id: 'SRC-1', kind: 'bp', locator: 'input/BP.md', readiness: 'evidence_ready', sensitivity: 'internal' }],
    }), 'utf8')
    fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
      items: [
        { basis_id: 'B-01', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', materiality: 'decision_critical', use_mode: 'base', status: 'conditional', route_or_revisit: 'human_now', value: '100', unit: 'CNY' },
      ],
    }), 'utf8')
    fs.writeFileSync(path.join(runDir, spec.artifactFile), `${JSON.stringify(spec.example, null, 2)}\n`, 'utf8')
    const studio = buildStudioDetail(runDir, readState(runDir))
    assert.deepEqual(studio.errors, [], `${spec.method} studio errors: ${studio.errors.join('; ')}`)
    assert.equal(studio.method, spec.method)
    assert.ok(studio.model[spec.payloadKey], `${spec.method} must populate studio.model.${spec.payloadKey}`)
    assert.equal(hasStudioModelData(studio), true, `hasStudioModelData must be true for ${spec.method}`)
    assert.ok(studio.conditional_refs.includes('B-01'), `${spec.method} must forward conditional_refs B-01`)
  }
})

test('UX v10 all 5 interactive labs pass 3-way 5:5 parity, SVG charts, dual inputs, and one-click stress provocation', async () => {
  const { listSharedSimulationMethods } = await import('../../packages/bizsim-pack/src/shared/methods/registry.ts')
  const { listNodeSimulationMethods } = await import('../../packages/bizsim-pack/src/lib/methods/registry.ts')
  const {
    FunnelCohortLab,
    InventoryWorkingCapitalLab,
    PricingChannelMixLab,
  } = await import('../../packages/bizsim-pack/src/client/decision/decision-studio.tsx')
  const { resolveBundledSpecimen, projectBundledSpecimenStudio } = await import('../../packages/bizsim-pack/src/cockpit/specimen.ts')

  // 1. 3-way 5:5 parity across SharedMethodRegistry, NodeMethodRegistry, and STUDIO_LABS
  const sharedIds = listSharedSimulationMethods().map(m => m.id).sort()
  const nodeIds = listNodeSimulationMethods().map(m => m.id).sort()
  const labIds = Object.keys(STUDIO_LABS).sort()
  assert.deepEqual(sharedIds, [
    'funnel-cohort',
    'inventory-working-capital',
    'multi-period-cashflow',
    'pricing-channel-mix',
    'what-if',
  ])
  assert.deepEqual(nodeIds, sharedIds)
  assert.deepEqual(labIds, sharedIds)

  const tZh: Translator = key => ZH[key] ?? key
  const tEn: Translator = key => EN[key] ?? key
  const loadSpecimenStudio = (id: string): StudioData => {
    const res = resolveBundledSpecimen(id)
    if (!res.ok) throw new Error(`specimen ${id} failed: ${res.error}`)
    const st = projectBundledSpecimenStudio(res)
    if (!st.ok) throw new Error(`specimen ${id} studio failed: ${st.error}`)
    return toClientStudio(st.data)
  }

  // 2. FunnelCohortLab on douyin-apparel-funnel
  const fcStudio = loadSpecimenStudio('douyin-apparel-funnel')
  assert.equal(STUDIO_LABS['funnel-cohort']?.hasData(fcStudio), true)
  const fcMounted = await mountReal(createElement(FunnelCohortLab, {
    t: tZh,
    studio: fcStudio,
    runPath: 'specimen:douyin-apparel-funnel',
    basisMap: {},
    sourceMap: {},
  }))
  try {
    assert.ok(fcMounted.container.querySelector('[data-studio-lab="funnel-cohort"]'))
    assert.ok(fcMounted.container.querySelector('[data-waterfall-bar="gross_gmv"]'))
    assert.ok(fcMounted.container.querySelector('[data-fc-retention-strip="true"]'))
    assert.ok(fcMounted.container.querySelector('[data-fc-reverse-breakeven="true"]'))
    assert.doesNotMatch(fcMounted.container.innerHTML, /#[0-9a-fA-F]{3,6}\b/, 'zero #hex colors allowed in SVG/HTML')
    const baseFcText = domText(fcMounted.container)
    const stressBtn = fcMounted.container.querySelector<HTMLButtonElement>('[data-lab-stress="funnel-cohort"]')
    assert.ok(stressBtn)
    await React.act(async () => { stressBtn.click() })
    assert.notEqual(domText(fcMounted.container), baseFcText, 'stress button must recalculate FunnelCohortLab KPIs')
    const numInput = fcMounted.container.querySelector<HTMLInputElement>('input[data-lever-number="returnRateDeltaPp"]')
    assert.ok(numInput)
    assert.equal(numInput.value, '10')
  } finally {
    await fcMounted.unmount()
  }

  // 3. InventoryWorkingCapitalLab on seasonal-goods-inventory
  const invStudio = loadSpecimenStudio('seasonal-goods-inventory')
  assert.equal(STUDIO_LABS['inventory-working-capital']?.hasData(invStudio), true)
  const invMounted = await mountReal(createElement(InventoryWorkingCapitalLab, {
    t: tEn,
    studio: invStudio,
    runPath: 'specimen:seasonal-goods-inventory',
    basisMap: {},
    sourceMap: {},
  }))
  try {
    assert.ok(invMounted.container.querySelector('[data-studio-lab="inventory-working-capital"]'))
    assert.ok(invMounted.container.querySelector('[data-band-period="1"]'))
    assert.ok(invMounted.container.querySelector('[data-nwc-line="true"]'), 'SvgStackedAreaBand must plot the net working capital line')
    assert.ok(invMounted.container.querySelector('[data-inv-alert-bar="true"]'))
    assert.doesNotMatch(invMounted.container.innerHTML, /#[0-9a-fA-F]{3,6}\b/)
    const rectTitles = [...invMounted.container.querySelectorAll('svg rect title')].map(el => el.textContent ?? '')
    assert.ok(rectTitles.some(t => t.includes('Inventory')), 'stacked band tooltip must use localized series label')
    const firstBand = invMounted.container.querySelector<SVGGElement>('[data-band-period="3"]')
    assert.ok(firstBand)
    await React.act(async () => { firstBand.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    const detailBar = invMounted.container.querySelector('[data-inv-period-detail="true"]')
    assert.ok(detailBar, 'clicking a period bar must reveal the period AP/NWC breakdown readout')
    assert.match(detailBar.textContent ?? '', /AP offset/i)

    const baseInvText = domText(invMounted.container)
    const stressBtn = invMounted.container.querySelector<HTMLButtonElement>('[data-lab-stress="inventory-working-capital"]')
    assert.ok(stressBtn)
    await React.act(async () => { stressBtn.click() })
    assert.notEqual(domText(invMounted.container), baseInvText)
    const numInput = invMounted.container.querySelector<HTMLInputElement>('input[data-lever-number="demandPct"]')
    assert.ok(numInput)
    assert.equal(numInput.value, '70')

    // DualControlSlider buffered typing: typing partial "8" on min=40 must NOT snap to 40,
    // typing "85" updates live, clearing "" + blur restores 85 instead of jumping to 0, and 999 + Enter clamps to 150.
    await setRangeValue(numInput, '8')
    assert.equal(numInput.value, '8', 'partial multi-digit typing below min must stay buffered')
    await setRangeValue(numInput, '85')
    assert.equal(numInput.value, '85')
    assert.equal(invMounted.container.querySelector<HTMLInputElement>('input[data-lever="demandPct"]')?.value, '85')
    await setRangeValue(numInput, '')
    assert.equal(numInput.value, '', 'clearing input must not jump to 0')
    await React.act(async () => { numInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
    assert.equal(numInput.value, '85', 'blur on empty input restores last committed value')
    await setRangeValue(numInput, '999')
    await React.act(async () => { numInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    assert.equal(numInput.value, '150', 'Enter clamps out-of-range numeric draft to lever max')
  } finally {
    await invMounted.unmount()
  }

  // 4. PricingChannelMixLab on meituan-promo-mix (including safe dynamic migrationPct max & no crash at max)
  const pmStudio = loadSpecimenStudio('meituan-promo-mix')
  assert.equal(STUDIO_LABS['pricing-channel-mix']?.hasData(pmStudio), true)
  const pmMounted = await mountReal(createElement(PricingChannelMixLab, {
    t: tZh,
    studio: pmStudio,
    runPath: 'specimen:meituan-promo-mix',
    basisMap: {},
    sourceMap: {},
  }))
  try {
    assert.ok(pmMounted.container.querySelector('[data-studio-lab="pricing-channel-mix"]'))
    assert.ok(pmMounted.container.querySelector('[data-pm-breakeven-gauge="true"]'))
    assert.ok(pmMounted.container.querySelector('[data-waterfall-bar="list_rev"]'))
    assert.ok(pmMounted.container.querySelector('[data-pm-margin-matrix="true"]'))
    assert.doesNotMatch(pmMounted.container.innerHTML, /#[0-9a-fA-F]{3,6}\b/)
    const migSlider = pmMounted.container.querySelector<HTMLInputElement>('input[data-lever="migrationPct"]')
    assert.ok(migSlider)
    assert.equal(migSlider.max, '220', 'meituan-promo-mix migrationPct slider max must stay within available dine_in units (<=222%)')
    await setRangeValue(migSlider, migSlider.max)
    assert.ok(pmMounted.container.querySelector('[data-studio-lab="pricing-channel-mix"]'), 'dragging migrationPct to max must not crash the lab')
    const basePmText = domText(pmMounted.container)
    const stressBtn = pmMounted.container.querySelector<HTMLButtonElement>('[data-lab-stress="pricing-channel-mix"]')
    assert.ok(stressBtn)
    await React.act(async () => { stressBtn.click() })
    assert.notEqual(domText(pmMounted.container), basePmText)
    const numInput = pmMounted.container.querySelector<HTMLInputElement>('input[data-lever-number="discountDeltaPp"]')
    assert.ok(numInput)
    assert.equal(numInput.value, '5')
  } finally {
    await pmMounted.unmount()
  }

  // 4b. renderLabEvalError provides a working Reset recovery button
  const { renderLabEvalError } = await import('../../packages/bizsim-pack/src/client/decision/chart-kit.tsx')
  let resetClicks = 0
  const errMounted = await mountReal(renderLabEvalError('invalid combination', () => { resetClicks += 1 }, '重置')!)
  try {
    const errResetBtn = errMounted.container.querySelector<HTMLButtonElement>('[data-lab-eval-error="true"] button')
    assert.ok(errResetBtn, 'eval error card must render a Reset recovery button when onReset is passed')
    await React.act(async () => { errResetBtn.click() })
    assert.equal(resetClicks, 1)
  } finally {
    await errMounted.unmount()
  }

  // 5. WhatIfLab (with conditional_refs provenance) & CashflowLab dual numeric inputs and stress buttons
  const wiStudio = loadSpecimenStudio('cafe-payback')
  const wiMounted = await mountReal(createElement(WhatIfLab, {
    t: tZh,
    studio: wiStudio,
    runPath: 'specimen:cafe-payback',
    basisMap: {},
    sourceMap: {},
  }))
  try {
    assert.ok(wiMounted.container.querySelector('[data-studio-lab="what-if"]'))
    assert.ok(wiMounted.container.querySelector('[data-lab-stress="what-if"]'))
    assert.ok(wiMounted.container.querySelector('input[data-driver-number]'))
    const wiProv = wiMounted.container.querySelector('[data-lab-provenance="true"]')
    assert.ok(wiProv, 'WhatIfLab must display studio.conditional_refs provenance chips')
    assert.match(wiProv.textContent ?? '', /B-02/)
  } finally {
    await wiMounted.unmount()
  }

  const cfStudio = loadSpecimenStudio('chain-expansion-cashflow')
  const cfMounted = await mountReal(createElement(CashflowLab, {
    t: tZh,
    studio: cfStudio,
    runPath: 'specimen:chain-expansion-cashflow',
    basisMap: {},
    sourceMap: {},
  }))
  try {
    assert.ok(cfMounted.container.querySelector('[data-studio-lab="multi-period-cashflow"]'))
    assert.ok(cfMounted.container.querySelector('[data-lab-stress="multi-period-cashflow"]'))
    assert.ok(cfMounted.container.querySelector('input[data-lever-number="revenuePct"]'))
  } finally {
    await cfMounted.unmount()
  }
})

test('WhatIfLab v2 renders 3 exploratory BPs zero-jargon, full-width in dossier, with open factory slot dispatch', async () => {
  const { listSharedSimulationMethods } = await import('../../packages/bizsim-pack/src/shared/methods/registry.ts')
  const { listNodeSimulationMethods } = await import('../../packages/bizsim-pack/src/lib/methods/registry.ts')
  const { STUDIO_LABS } = await import('../../packages/bizsim-pack/src/client/decision/studio-labs.tsx')
  assert.deepEqual(Object.keys(STUDIO_LABS).sort(), listSharedSimulationMethods().map(m => m.id).sort())
  assert.deepEqual(Object.keys(STUDIO_LABS).sort(), listNodeSimulationMethods().map(m => m.id).sort())
  const { resolveBundledSpecimen, projectBundledSpecimenStudio } = await import('../../packages/bizsim-pack/src/cockpit/specimen.ts')
  const { isCausalWhatIfStudioPayload } = await import('../../packages/bizsim-pack/src/shared/methods/what-if-causal.ts')
  const tZh: Translator = key => ZH[key] ?? key
  const tEn: Translator = key => EN[key] ?? key
  const bannedJargon = /\b(DAG|Spearman|Triangular|Monte Carlo|Stochastic)\b/i
  const loadCausal = (id: string): StudioData => {
    const res = resolveBundledSpecimen(id)
    if (!res.ok) throw new Error(`specimen ${id} failed: ${res.error}`)
    const st = projectBundledSpecimenStudio(res)
    if (!st.ok) throw new Error(`specimen ${id} studio failed: ${st.error}`)
    assert.equal(isCausalWhatIfStudioPayload(st.data.model.causal), true)
    return toClientStudio(st.data)
  }

  const bpSpecs: Array<readonly [string, string, string]> = [
    ['bp-chain-expansion', 'staged_pilot', 'danger'],
    ['bp-ai-saas-launch', 'enterprise_pivot', 'danger'],
    ['bp-hardtech-mfg', 'outsource_first', 'danger'],
  ]
  for (const [id, altPreset, expectedTone] of bpSpecs) {
    const studio = loadCausal(id)
    for (const [lang, trFn] of [['zh', tZh], ['en', tEn]] as const) {
      const mounted = await mountReal(createElement(WhatIfLab, {
        t: trFn,
        studio,
        runPath: `specimen:${id}`,
        basisMap: {},
        sourceMap: {},
      }))
      try {
        const html = mounted.container.innerHTML
        const text = domText(mounted.container)
        assert.doesNotMatch(html, /#[0-9a-fA-F]{3,6}\b/, `${id}/${lang} must contain zero #hex`)
        assert.doesNotMatch(text, bannedJargon, `${id}/${lang} leaked technical jargon: ${text}`)
        assert.ok(mounted.container.querySelector('[data-causal-guide="true"]'), `${id}/${lang} needs ? guide strip`)
        assert.equal(
          mounted.container.querySelector('[data-causal-verdict]')?.getAttribute('data-causal-verdict'),
          expectedTone,
        )
        if (id === 'bp-hardtech-mfg') {
          assert.ok(mounted.container.querySelector('.bsim-causal-redline--danger'), 'bp-hardtech-mfg must flag unachievable yield')
        }
        const chanceTab = mounted.container.querySelector<HTMLButtonElement>('[data-causal-tab="chance"]')
        assert.ok(chanceTab)
        await React.act(async () => { chanceTab.click() })
        assert.ok(mounted.container.querySelector('[data-causal-fan-chart="true"]'))
        assert.ok(mounted.container.querySelector('[data-causal-variance="true"]'))
        assert.match(mounted.container.innerHTML, /height:\s*auto/)
        assert.match(mounted.container.innerHTML, /overflow:\s*hidden/)
        assert.doesNotMatch(mounted.container.innerHTML, /#[0-9a-fA-F]{3,6}\b/)
        assert.doesNotMatch(domText(mounted.container), bannedJargon)

        const ledgerTab = mounted.container.querySelector<HTMLButtonElement>('[data-causal-tab="ledger"]')
        assert.ok(ledgerTab)
        await React.act(async () => { ledgerTab.click() })
        assert.ok(mounted.container.querySelector('.bsim-table-wrap[data-causal-ledger="true"]'))
        assert.doesNotMatch(domText(mounted.container), bannedJargon)

        const altBtn = mounted.container.querySelector<HTMLButtonElement>(`[data-scenario-preset="${altPreset}"]`)
        assert.ok(altBtn, `${id} must expose scenario preset ${altPreset}`)
        await React.act(async () => { altBtn.click() })
        assert.notEqual(
          mounted.container.querySelector('[data-causal-verdict]')?.getAttribute('data-causal-verdict'),
          'danger',
          `${id}/${lang} alternative scenario ${altPreset} must recover from danger`,
        )
      } finally {
        await mounted.unmount()
      }
    }
  }

  // Switching runPath resets active scenario, tab, and slider overrides; stress toggle works
  const chainStudio = loadCausal('bp-chain-expansion')
  const saasStudio = loadCausal('bp-ai-saas-launch')
  const switchMount = await mountReal(createElement(WhatIfLab, {
    t: tZh,
    studio: chainStudio,
    runPath: 'specimen:bp-chain-expansion',
    basisMap: {},
    sourceMap: {},
  }))
  try {
    const stressBtn = switchMount.container.querySelector<HTMLButtonElement>('[data-lab-stress="what-if"]')
    assert.ok(stressBtn)
    await React.act(async () => { stressBtn.click() })
    assert.equal(stressBtn.getAttribute('aria-pressed'), 'true')
    const ledgerBtn = switchMount.container.querySelector<HTMLButtonElement>('[data-causal-tab="ledger"]')
    await React.act(async () => { ledgerBtn?.click() })
    await switchMount.rerender(createElement(WhatIfLab, {
      t: tZh,
      studio: saasStudio,
      runPath: 'specimen:bp-ai-saas-launch',
      basisMap: {},
      sourceMap: {},
    }))
    assert.equal(switchMount.container.querySelector('[data-causal-tab="sliders"]')?.getAttribute('aria-selected'), 'true')
    assert.equal(switchMount.container.querySelector('[data-lab-stress="what-if"]')?.getAttribute('aria-pressed'), 'false')
  } finally {
    await switchMount.unmount()
  }

  // Dossier renders Lab full-width (no .bsim-studio-grid-2 wrapper) and delegates unknown methods via STUDIO_LAB_HOST_FACTORY
  const factoryCalls: Array<{ name: string; method?: unknown }> = []
  const deskDom = renderDom(createElement(decisionDocument, {
    t: tZh,
    studio: chainStudio,
    cwd: 'specimen:bp-chain-expansion',
    p: {
      run: { id: 'bp-chain-expansion', path: 'specimen:bp-chain-expansion', phase: 'closed', question: 'Q?' },
      brief: {
        call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'ok' },
        change: [{ variable: 'rev', current: '200000', threshold: '213836', effect: '-204600', unit: 'CNY', period: '24m', source: 'B-05' }],
        crux: [], against: { dissent: [], red_team: [] }, gaps: [], ask: { question: 'Q?', options: [] },
      },
      process: { steps: [] }, provenance: { sources: [] }, audit: {}, final: { exists: false }, errors: [],
    },
    renderFactorySlot: (name, input) => {
      factoryCalls.push({ name, method: input.method })
      return createElement('div', { 'data-factory-test': String(input.method) })
    },
  }))
  assert.equal(deskDom.querySelector('.bsim-studio-grid-2 [data-factory-test]'), null, 'Lab must not sit inside .bsim-studio-grid-2')
  assert.equal(deskDom.querySelector('[data-factory-test="what-if"]') !== null, true)
  assert.equal(factoryCalls[0]?.name, 'bizsim.studio.lab.host')

  const extCalls: Array<unknown> = []
  const extDom = renderDom(createElement(decisionDocument, {
    t: tZh,
    studio: { method: 'future-plugin-engine', model: { derived: [] } },
    p: {
      run: { id: 'ext', path: '/tmp/ext', phase: 'reviewed' },
      simulation: { method: 'future-plugin-engine' },
      brief: { call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'ok' }, change: [], ask: {} },
    },
    renderFactorySlot: (name, input) => {
      extCalls.push({ name, method: input.method })
      return createElement('div', { 'data-ext-lab': String(input.method) })
    },
  }))
  assert.ok(extDom.querySelector('[data-ext-lab="future-plugin-engine"]'), 'factory slot must be open to non-STUDIO_LABS method keys')
  assert.equal(extCalls.length, 1)
})
