import { test } from 'vitest'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { FORMULAS, computeMetric } from '../../packages/bizsim-pack/src/lib/calc.ts'
import { DECISION_OPTIONS, DECISION_PHASES } from '../../packages/bizsim-pack/src/lib/decisions.ts'
import { EVIDENCE_VALUES, LOCALE_VALUES, OUTPUT_VALUES, PACE_VALUES } from '../../packages/bizsim-pack/src/lib/run-settings.ts'
import {
  DECISION_OPTIONS as SHARED_DECISION_OPTIONS,
  DECISION_PHASES as SHARED_DECISION_PHASES,
  EVIDENCE_VALUES as SHARED_EVIDENCE_VALUES,
  LOCALE_VALUES as SHARED_LOCALE_VALUES,
  OUTPUT_VALUES as SHARED_OUTPUT_VALUES,
  PACE_VALUES as SHARED_PACE_VALUES,
} from '../../packages/bizsim-pack/src/shared/contracts.ts'
import { SHARED_DOMAIN_CHECKS, SHARED_FORMULAS, formulaUnitError, isStepGridAligned, mergeDriverDomain, parseUnitSpec } from '../../packages/bizsim-pack/src/shared/what-if.ts'
import { WHAT_IF_FORMULAS, computeWhatIfMetric, evaluateWhatIf, extractWhatIfDrivers } from '../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { buildStudioDetail } from '../../packages/bizsim-pack/src/cockpit/studio.ts'
import { STUDIO_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'
import { EvidenceCoverageBar, PanelSpectrumMatrix, SensitivityTornado, parseEffect } from '../../packages/bizsim-pack/src/client/decision/charts.tsx'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { deriveTrustProof, isSpecimenOfflineProjection } from '../../packages/bizsim-pack/src/client/contract/trust-proof.ts'
import { textOf } from '../helpers/client-bundle.ts'

import type { StudioData, StudioDerivedEntry } from '../../packages/bizsim-pack/src/client/contract/types.ts'

function childrenOf(node: unknown): unknown[] {
  if (node === null || node === undefined || typeof node !== 'object') return []
  if (Array.isArray(node)) return node.flat(Infinity)
  const el = node as { kids?: unknown; props?: { children?: unknown } }
  if (Array.isArray(el.kids) && el.kids.length > 0) return el.kids.flat(Infinity)
  const raw = el.props?.children
  if (raw === null || raw === undefined || typeof raw === 'boolean') return []
  return Array.isArray(raw) ? raw.flat(Infinity) : [raw]
}

const t = (key: string, fallback?: string): string => fallback ?? key

interface ChartNode {
  type?: unknown
  props?: Record<string, unknown>
}

function isChartNode(value: unknown): value is ChartNode {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function findAll(node: unknown, predicate: (n: ChartNode) => boolean, out: ChartNode[] = []): ChartNode[] {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out)
    return out
  }
  if (isChartNode(node) && predicate(node)) out.push(node)
  for (const child of childrenOf(node)) findAll(child, predicate, out)
  return out
}

function isCardNode(n: ChartNode): boolean {
  return typeof n.props?.className === 'string' && /(?:^|\s)bsim-sens-card(?:\s|$)/.test(n.props.className)
}

function expandChartTree(node: unknown): unknown {
  if (node === null || node === undefined || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(expandChartTree)
  const rec = node as ChartNode
  if (typeof rec.type === 'function') {
    const fn = rec.type as (p: Record<string, unknown>) => unknown
    return expandChartTree(fn(rec.props ?? {}))
  }
  const kids = childrenOf(node).map(expandChartTree)
  const anchor = rec.props?.anchor !== undefined ? expandChartTree(rec.props.anchor) : undefined
  const merged = anchor !== undefined ? [anchor, ...kids] : kids
  return { ...rec, props: { ...(rec.props ?? {}), children: merged }, kids: merged }
}

test('parseEffect parses legitimate scalar numbers and strictly rejects multi-number prose instead of concatenating digits', () => {
  // Legitimate scalar inputs
  assert.equal(parseEffect(119264), 119264)
  assert.equal(parseEffect(-148000), -148000)
  assert.equal(parseEffect('+1'), 1)
  assert.equal(parseEffect('-148,000'), -148000)
  assert.equal(parseEffect('+18.5%'), 18.5)
  assert.equal(parseEffect('€45,000'), 45000)
  assert.equal(parseEffect('-3.2 months'), -3.2)
  assert.equal(parseEffect('+12.5pp'), 12.5)

  // Adversarial multi-number prose that previously fabricated concatenated numbers (e.g. 3080, 52027, 1025)
  assert.equal(parseEffect('30% → 80万'), null)
  assert.equal(parseEffect('+5% in 2027'), null)
  assert.equal(parseEffect('10% to 25%'), null)
  assert.equal(parseEffect('30% → 0–10% 使单台垫资峰值从 0 升到 80 万元（P0=150 万）'), null)
  assert.equal(parseEffect('bound the irreversible action'), null)
  assert.equal(parseEffect(''), null)
  assert.equal(parseEffect('   '), null)
  assert.equal(parseEffect(null), null)
  assert.equal(parseEffect(undefined), null)
  assert.equal(parseEffect(NaN), null)
  assert.equal(parseEffect(Infinity), null)
})

test('SensitivityTornado renders uncomputed fallback for prose effects and never draws fabricated SVG bars', () => {
  const tree = SensitivityTornado({
    t,
    change: [
      { variable: 'Deposit ratio', current: '—', threshold: '<20%', effect: '30% → 80万', unit: '%', period: '2027', source: 'B-3' },
      { variable: 'Monthly burn', current: '45k', threshold: '<50k', effect: '-148,000', unit: 'EUR', period: '12m', source: 'B-2' },
      { variable: 'ARPU', current: '232', threshold: '>200', effect: '+42,000', unit: 'EUR', period: '12m', source: 'B-4' },
    ],
  })
  const svgs = findAll(tree, n => n.type === 'svg')
  const uncomputed = findAll(tree, n => n.props?.className === 'bsim-sens-uncomputed')
  assert.equal(svgs.length, 2, 'only the 2 genuine scalar rows may draw SVG tornado bars')
  assert.equal(uncomputed.length, 1, 'prose row must render as uncomputed, not fabricated 3080')
  // Sort order: |-148000| > |+42000| > null (prose row must sort last, never ahead of -148000).
  const names = findAll(tree, n => n.props?.className === 'bsim-sens-name').map(n => textOf(n))
  assert.ok(names[0]?.includes('Monthly burn'))
  assert.ok(names[1]?.includes('ARPU'))
  assert.ok(names[2]?.includes('Deposit ratio'))
})

test('STUDIO_CSS prevents horizontal blowout on long sensitivity prose in narrow split panes', () => {
  assert.equal(
    /\.bsim-sens-val\s*\{[^}]*white-space\s*:\s*nowrap/.test(STUDIO_CSS),
    false,
    '.bsim-sens-val must wrap instead of white-space: nowrap blowing out narrow panes',
  )
  assert.match(STUDIO_CSS, /\.bsim-sens-row\s*>\s*\*\s*\{[^}]*min-width\s*:\s*0/)
  assert.match(STUDIO_CSS, /\.bsim-sens-val\s*\{[^}]*overflow-wrap\s*:\s*anywhere/)
  assert.match(STUDIO_CSS, /@container\s*\(max-width:\s*560px\)\s*\{[^}]*\.bsim-sens-row/)
})

test('WHAT_IF_FORMULAS stays isomorphic with src/lib/calc.mjs and safely refuses zero-divisors and non-finite inputs', () => {
  // Exact key & parameter parity with canonical host calculator.
  assert.deepEqual(Object.keys(WHAT_IF_FORMULAS).sort(), Object.keys(FORMULAS).sort())
  const samples: Record<string, Record<string, number>> = {
    'calc.revenue.v1': { customers: 120, arpu: 232.5 },
    'calc.cac.v1': { spend: 48000, customers: 60 },
    'calc.ltv.v1': { arpu: 232, margin: 0.65, lifetime_months: 18 },
    'calc.runway.v1': { cash: 600000, monthly_burn: 45000 },
    'calc.human_efficiency.v1': { revenue: 1250000, headcount: 14 },
    'calc.unit_contribution_after_fixed.v1': { daily_units: 240, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 75000 },
    'calc.static_payback_months.v1': { capex: 850000, daily_units: 240, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 75000 },
    'calc.breakeven_daily_units.v1': { monthly_fixed_cost: 75000, unit_price: 26, operating_days: 30, gross_margin: 0.64 },
    'calc.target_payback_daily_units.v1': { capex: 850000, monthly_fixed_cost: 75000, target_payback_months: 14, unit_price: 26, operating_days: 30, gross_margin: 0.64 },
  }
  for (const [ref, args] of Object.entries(samples)) {
    const clientFormula = WHAT_IF_FORMULAS[ref]
    const hostFormula = FORMULAS[ref]
    assert.ok(clientFormula && hostFormula, `missing formula ${ref}`)
    assert.deepEqual(clientFormula.params, hostFormula.params)
    assert.equal(clientFormula.unit, hostFormula.unit)
    assert.equal(clientFormula.decimals, hostFormula.decimals)
    const hostVal = computeMetric(ref, args)
    const clientVal = computeWhatIfMetric(ref, args)
    assert.ok(clientVal, `parity drift on ${ref}`)
    assert.equal(clientVal.value, hostVal.value, `parity drift on ${ref}`)
  }

  // Zero-division & malformed inputs must return null, never Infinity or NaN.
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: 600000, monthly_burn: 0 }), null)
  assert.equal(computeWhatIfMetric('calc.cac.v1', { spend: 1000, customers: 0 }), null)
  assert.equal(computeWhatIfMetric('calc.human_efficiency.v1', { revenue: 1000, headcount: 0 }), null)
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: '', arpu: 100 }), null)
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: Infinity, arpu: 100 }), null)
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: NaN, arpu: 100 }), null)
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: -100000, monthly_burn: -5000 }), null)
  assert.equal(computeWhatIfMetric('calc.human_efficiency.v1', { revenue: -10, headcount: 5 }), null)
  assert.equal(computeWhatIfMetric('calc.unknown.v1', { a: 1 }), null)
})

test('extractWhatIfDrivers produces valid slider bounds across zero, fractional, small, and large bases', () => {
  const studio = {
    basis: {
      items: [
        { id: 'B-ZERO', label: 'Zero', unit: 'EUR' },
        { id: 'B-FRAC', label: 'Margin', unit: '' },
        { id: 'B-SMALL', label: 'Small count', unit: '' },
        { id: 'B-BIG', label: 'Cash', unit: 'EUR' },
        { id: 'B-LIFE', label: 'Life', unit: 'mo' },
      ],
    },
    model: {
      numericBasis: { 'B-ZERO': 0, 'B-FRAC': 0.05, 'B-SMALL': 5, 'B-BIG': 10000000, 'B-LIFE': 24 },
      derived: [
        { metric_id: 'M1', formula_ref: 'calc.ltv.v1', inputs: { arpu: 'B-ZERO', margin: 'B-FRAC', lifetime_months: 'B-LIFE' } },
        { metric_id: 'M2', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-SMALL', arpu: 'B-BIG' } },
      ],
    },
  }
  const drivers = extractWhatIfDrivers(studio)
  assert.equal(drivers.length, 5)
  for (const d of drivers) {
    assert.ok(Number.isFinite(d.min) && Number.isFinite(d.max) && Number.isFinite(d.step), `non-finite bounds for ${d.id}`)
    assert.ok(d.step > 0, `step must be > 0 for ${d.id}`)
    assert.ok(d.min < d.max, `min < max violated for ${d.id}: ${d.min}..${d.max}`)
    assert.ok(d.min <= d.base && d.base <= d.max, `base outside [min, max] for ${d.id}`)
  }
  // Zero-divisor override drops the affected metric cleanly without throwing.
  const evaluated = evaluateWhatIf({
    model: {
      numericBasis: { 'B-1': 600000, 'B-2': 45000 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }],
    },
  }, { 'B-2': 0 })
  assert.deepEqual(evaluated, [])
})

test('EvidenceCoverageBar and PanelSpectrumMatrix degrade cleanly on empty, partial, and extreme inputs', () => {
  assert.equal(EvidenceCoverageBar({ t, evidence: { total: 0 } }), null)
  const cov = EvidenceCoverageBar({ t, evidence: { total: 10, usable: 4, conditional: 3, missing: 2 } })
  const segs = findAll(cov, n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-cov-seg--'))
  assert.equal(segs.length, 4, 'remaining 1 item must derive as conflicting')

  assert.equal(PanelSpectrumMatrix({ t, verdicts: [] }), null)
  const matrix = PanelSpectrumMatrix({
    t,
    verdicts: [
      { lens: 'finance', verdict: 'conditional', bucket: 'conditional', confidence: 2, top_risks: ['r1'], kill_criteria: ['k1'] },
      { lens: 'risk', verdict: 'oppose', bucket: 'oppose', confidence: 5, dissent_note: 'missing data' },
    ],
  })
  const cards = findAll(matrix, n => n.props?.className === 'bsim-seat-card')
  assert.equal(cards.length, 2)
})

// BUG-439 regression
test('WhatIf driverBounds respects margin <= 1 and strict-positive denominator domains without dropping KPIs', () => {
  const studio = {
    basis: {
      items: [
        { id: 'B-ARPU', label: 'ARPU', unit: 'EUR' },
        { id: 'B-MARGIN', label: 'Gross Margin', unit: '' },
        { id: 'B-LIFE', label: 'Lifetime', unit: 'months' },
        { id: 'B-CASH', label: 'Cash', unit: 'EUR' },
        { id: 'B-BURN', label: 'Burn', unit: 'EUR' },
      ],
    },
    model: {
      numericBasis: { 'B-ARPU': 200, 'B-MARGIN': 0.8, 'B-LIFE': 24, 'B-CASH': 1000, 'B-BURN': 1 },
      derived: [
        { metric_id: 'M-LTV', formula_ref: 'calc.ltv.v1', inputs: { arpu: 'B-ARPU', margin: 'B-MARGIN', lifetime_months: 'B-LIFE' } },
        { metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-CASH', monthly_burn: 'B-BURN' } },
      ],
    },
  }
  const drivers = extractWhatIfDrivers(studio)
  const margin = drivers.find(d => d.id === 'B-MARGIN')
  assert.ok(margin, 'margin driver must exist')
  assert.ok(margin.max <= 1, `margin max must be <= 1 (got ${margin.max})`)
  assert.ok(margin.min >= 0, `margin min must be >= 0 (got ${margin.min})`)
  const ltvAtMax = evaluateWhatIf(studio, { 'B-MARGIN': margin.max }).find(m => m.metric_id === 'M-LTV')
  assert.ok(ltvAtMax, 'LTV KPI must stay present across full [min, max] margin range')
  assert.equal(ltvAtMax.currentValue, Number((200 * margin.max * 24).toFixed(2)))

  const burn = drivers.find(d => d.id === 'B-BURN')
  assert.ok(burn && burn.min > 0, `strict-positive burn denominator min must be > 0 (got ${burn?.min})`)
  const runwayAtMin = evaluateWhatIf(studio, { 'B-BURN': burn.min }).find(m => m.metric_id === 'M-RUNWAY')
  assert.ok(runwayAtMin, 'Runway KPI must stay present at min burn')
})

// BUG-469 regression
test('WhatIf driverBounds aligns min and max on an exact step grid containing base', () => {
  const studio = {
    basis: {
      items: [
        { id: 'B-001', label: 'Opening cash', unit: 'EUR' },
        { id: 'B-002', label: 'Monthly burn', unit: 'EUR' },
        { id: 'B-003', label: 'Customers', unit: 'studios' },
        { id: 'B-004', label: 'Monthly ARPU', unit: 'EUR' },
        { id: 'B-MARGIN', label: 'Margin', unit: '' },
        { id: 'B-BURN-TINY1', label: 'Micro burn', unit: 'EUR' },
        { id: 'B-BURN-TINY5', label: 'Small burn', unit: 'EUR' },
        { id: 'B-HIGH-PREC', label: 'Fine ARPU', unit: 'EUR' },
      ],
    },
    model: {
      numericBasis: {
        'B-001': 600000,
        'B-002': 45000,
        'B-003': 120,
        'B-004': 232,
        'B-MARGIN': 0.999,
        'B-BURN-TINY1': 0.001,
        'B-BURN-TINY5': 0.005,
        'B-HIGH-PREC': 12.345,
      },
      derived: [
        { metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-002' } },
        { metric_id: 'M-REV', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-003', arpu: 'B-004' } },
        { metric_id: 'M-LTV', formula_ref: 'calc.ltv.v1', inputs: { arpu: 'B-HIGH-PREC', margin: 'B-MARGIN', lifetime_months: 'B-003' } },
        { metric_id: 'M-RUNWAY-T1', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-BURN-TINY1' } },
        { metric_id: 'M-RUNWAY-T5', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-BURN-TINY5' } },
      ],
    },
  }
  for (const d of extractWhatIfDrivers(studio)) {
    const baseSteps = (d.base - d.min) / d.step
    const maxSteps = (d.max - d.min) / d.step
    assert.ok(d.min <= d.base && d.base <= d.max, `driver ${d.id} base=${d.base} outside [${d.min}, ${d.max}]`)
    assert.ok(
      Math.abs(baseSteps - Math.round(baseSteps)) < 1e-9,
      `driver ${d.id} base=${d.base} is off HTML5 step grid (min=${d.min}, step=${d.step}, steps=${baseSteps})`,
    )
    assert.ok(
      Math.abs(maxSteps - Math.round(maxSteps)) < 1e-9,
      `driver ${d.id} max=${d.max} is off HTML5 step grid (min=${d.min}, step=${d.step}, steps=${maxSteps})`,
    )
  }
  const tinyBurn1 = extractWhatIfDrivers(studio).find(d => d.id === 'B-BURN-TINY1')
  const tinyBurn5 = extractWhatIfDrivers(studio).find(d => d.id === 'B-BURN-TINY5')
  assert.ok(tinyBurn1 && tinyBurn1.min > 0, `tiny burn 0.001 min must be > 0 (got ${tinyBurn1?.min})`)
  assert.ok(tinyBurn5 && tinyBurn5.min > 0, `tiny burn 0.005 min must be > 0 (got ${tinyBurn5?.min})`)
  assert.ok(evaluateWhatIf(studio, { 'B-BURN-TINY1': tinyBurn1.min }).some(m => m.metric_id === 'M-RUNWAY-T1'))

  const microEntry: StudioDerivedEntry & { id: string } = {
    id: 'M-MICRO',
    formula_ref: 'calc.runway.v1',
    inputs: { cash: 'B-MICRO', monthly_burn: 'B-MICRO2' },
  }
  const microStudio: StudioData = {
    basis: { items: [{ id: 'B-MICRO', label: 'Micro Cash' }, { id: 'B-MICRO2', label: 'Micro Burn' }] },
    model: {
      numericBasis: { 'B-MICRO': 1e-7, 'B-MICRO2': 1e-8 },
      derived: [microEntry],
    },
  }
  const microDriver = extractWhatIfDrivers(microStudio).find(d => d.id === 'B-MICRO')
  assert.ok(microDriver && microDriver.step > 0 && microDriver.max > microDriver.min)
})

// BUG-455 regression
test('parseEffect scales k/M/B/万/亿 magnitude suffixes and supports plus-minus prefix while SensitivityTornado sorts proportionally', () => {
  assert.equal(parseEffect('+200k'), 200000)
  assert.equal(parseEffect('+1.5M'), 1500000)
  assert.equal(parseEffect('-0.8b'), -800000000)
  assert.equal(parseEffect('¥50万'), 500000)
  assert.equal(parseEffect('¥2亿'), 200000000)
  assert.equal(parseEffect('±10%'), 10)
  assert.equal(parseEffect('+12.5pp'), 12.5)
  assert.equal(parseEffect('-3.2 months'), -3.2)
  assert.equal(parseEffect('+10bp'), 10)

  const tree = SensitivityTornado({
    t,
    change: [
      { variable: 'Smaller driver', current: '100', threshold: '150', effect: '+200k', unit: 'EUR', period: '12m' },
      { variable: 'Larger driver', current: '1M', threshold: '2M', effect: '+1.5M', unit: 'EUR', period: '12m' },
      { variable: 'Range driver', current: '10%', threshold: '15%', effect: '±10%', unit: '%', period: '12m' },
    ],
  })
  const names = findAll(tree, n => n.props?.className === 'bsim-sens-name').map(n => textOf(n))
  assert.ok(names[0]?.includes('Larger driver'), `1.5M must rank first (got order: ${names.join(', ')})`)
  assert.ok(names[1]?.includes('Smaller driver'))
  const bars = findAll(
    tree,
    n => n.type === 'rect' && n.props?.y === 7 && typeof n.props?.fill === 'string' && n.props.fill !== 'var(--dsw-alias-border-l1)',
  )
  assert.equal(bars.length, 2, 'only same-unit EUR group with >= 2 comparable delta rows draws SVG bars')
  assert.ok(bars[0] && bars[1])
  assert.ok(
    Number(bars[0].props?.width) > Number(bars[1].props?.width),
    `1.5M bar (${Number(bars[0].props?.width)}) must be wider than 200k bar (${Number(bars[1].props?.width)})`,
  )
  const thresholdCards = findAll(tree, isCardNode)
  assert.equal(thresholdCards.length, 1, 'single-row % driver degrades honestly to a threshold card')
  assert.match(textOf(thresholdCards[0]), /Range driver/)
})

test('extractWhatIfDrivers excludes out-of-domain inputs and handles 1e-13 strictPositive bounds without max lt min', () => {
  const invalidDomainStudio = {
    basis: { items: [{ id: 'B-1' }, { id: 'B-2' }, { id: 'B-3' }] },
    model: {
      derived: [{ metric_id: 'M-LTV', formula_ref: 'calc.ltv.v1', inputs: { arpu: 'B-1', margin: 'B-2', lifetime_months: 'B-3' } }],
      numericBasis: { 'B-1': 200, 'B-2': 64, 'B-3': 24 },
    },
  }
  assert.deepEqual(extractWhatIfDrivers(invalidDomainStudio), [])

  const tinyStrictStudio = {
    basis: { items: [{ id: 'B-1' }, { id: 'B-2' }] },
    model: {
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }],
      numericBasis: { 'B-1': 100, 'B-2': 1e-13 },
    },
  }
  const tinyBurn = extractWhatIfDrivers(tinyStrictStudio).find(d => d.id === 'B-2')
  assert.ok(tinyBurn && tinyBurn.min > 0 && tinyBurn.max > tinyBurn.min && tinyBurn.base >= tinyBurn.min && tinyBurn.base <= tinyBurn.max)
})

test('driverBounds keeps a tiny valid basis value inside its [min, max]', () => {
  const studio = {
    basis: { items: [{ id: 'B-1', unit: '', label: 'customers' }, { id: 'B-2', unit: '', label: 'arpu' }] },
    model: {
      derived: [{ metric_id: 'M', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-1', arpu: 'B-2' } }],
      numericBasis: { 'B-1': 1e-21, 'B-2': 100 },
    },
  } as never
  for (const base of [1e-21, 1e-101, 1e-200]) {
    ;(studio as { model: { numericBasis: Record<string, number> } }).model.numericBasis['B-1'] = base
    const driver = extractWhatIfDrivers(studio)[0]
    assert.ok(driver)
    assert.ok(driver.base >= driver.min && driver.base <= driver.max, JSON.stringify(driver))
    assert.ok(driver.step > 0)
  }
})

test('parseEffect supports Chinese currency and slash rate suffixes while preserving uncomputed non-scalars', () => {
  assert.equal(parseEffect('+10万元/月'), 100000)
  assert.equal(parseEffect('+50万人民币'), 500000)
  assert.equal(parseEffect('+6个月'), 6)
  assert.equal(parseEffect('+50k/mo'), 50000)
  assert.equal(parseEffect('+200k EUR/yr'), 200000)
  assert.equal(parseEffect('+100元/月'), 100)
  assert.equal(parseEffect('TBD'), null)
})

test('BUG-559: SensitivityTornado omits fabricated threshold line, groups bars by unit, avoids duplicate units, and formats boolean not_computed or prose effects cleanly', () => {
  const change = [
    { variable: 'Churn shock', effect: '-15%', unit: '%', period: 'Q1' },
    { variable: 'FX headwind', effect: -200000, unit: 'EUR' },
    { variable: 'Boolean uncomputed', not_computed: true },
    { variable: 'Prose note', effect: 'breaks covenant in Q3' },
  ]
  const tree = SensitivityTornado({ change, t })
  const lines = findAll(tree, n => n.type === 'line')
  assert.equal(lines.filter(l => Number(l.props?.x1) === 168).length, 0)

  const rects = findAll(tree, n => n.type === 'rect')
  const bars = rects.filter(
    r => Number(r.props?.width) > 0 && typeof r.props?.fill === 'string' && r.props.fill !== 'var(--dsw-alias-border-l1)',
  )
  assert.equal(bars.length, 0, 'single-row cross-unit groups never render fake 100% full bars')

  const effectTexts = findAll(
    tree,
    n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-sens-val'),
  ).map(n => textOf(n).trim())
  assert.ok(effectTexts.includes('-15% / Q1'))
  assert.ok(!effectTexts.some(txt => txt.includes('% %')))

  const middleTexts = findAll(tree, n => n.props?.className === 'bsim-sens-uncomputed').map(n => textOf(n).trim())
  assert.equal(middleTexts.length, 2)
  assert.equal(middleTexts[0], 'studio.notComputed')
  assert.ok(!middleTexts.includes('true'))
  assert.equal(middleTexts[1], 'breaks covenant in Q3')
})

test('BUG-564: studio.mjs and what-if-calc refuse mismatched units, exclude negative rule.min baselines, and keep decimal steps for margin=0', () => {
  const unitMismatchStudio = {
    basis: {
      items: [
        { id: 'B-CASH', unit: 'kEUR' },
        { id: 'B-BURN', unit: 'EUR/month' },
      ],
    },
    model: {
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-CASH', monthly_burn: 'B-BURN' } }],
      numericBasis: { 'B-CASH': 500, 'B-BURN': 50000 },
    },
  }
  assert.deepEqual(extractWhatIfDrivers(unitMismatchStudio), [])
  assert.deepEqual(evaluateWhatIf(unitMismatchStudio, { 'B-CASH': 600 }), [])

  const tmpDir = mkdtempSync(join(tmpdir(), 'bug564-'))
  try {
    mkdirSync(join(tmpDir, 'basis'), { recursive: true })
    mkdirSync(join(tmpDir, 'scenarios'), { recursive: true })
    writeFileSync(join(tmpDir, 'basis/basis.json'), JSON.stringify({
      items: [
        { basis_id: 'B-CASH', label: 'Cash', value: 500, unit: 'kEUR', status: 'usable' },
        { basis_id: 'B-BURN', label: 'Burn', value: 50000, unit: 'EUR/month', status: 'usable' },
      ],
    }))
    writeFileSync(join(tmpDir, 'scenarios/model.json'), JSON.stringify({
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-CASH', monthly_burn: 'B-BURN' }, output: 0.01 }],
    }))
    const studioDetail = buildStudioDetail(tmpDir)
    assert.equal(studioDetail.model.derived.length, 0)
    assert.ok(studioDetail.errors.some(e => /mismatched|unit|scale/i.test(e)))
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }

  const negMinStudio = {
    basis: { items: [{ id: 'B-ARPU', unit: 'EUR/month' }, { id: 'B-MARGIN', unit: '%' }, { id: 'B-LIFE', unit: 'months' }] },
    model: {
      derived: [{ metric_id: 'M-LTV', formula_ref: 'calc.ltv.v1', inputs: { arpu: 'B-ARPU', margin: 'B-MARGIN', lifetime_months: 'B-LIFE' } }],
      numericBasis: { 'B-ARPU': -50, 'B-MARGIN': 0.25, 'B-LIFE': 12 },
    },
  }
  assert.deepEqual(extractWhatIfDrivers(negMinStudio), [])

  const zeroMarginStudio = {
    basis: { items: [{ id: 'B-ARPU', unit: 'EUR/month' }, { id: 'B-MARGIN', unit: '%' }, { id: 'B-LIFE', unit: 'months' }] },
    model: {
      derived: [{ metric_id: 'M-LTV', formula_ref: 'calc.ltv.v1', inputs: { arpu: 'B-ARPU', margin: 'B-MARGIN', lifetime_months: 'B-LIFE' } }],
      numericBasis: { 'B-ARPU': 1000, 'B-MARGIN': 0, 'B-LIFE': 12 },
    },
  }
  const zeroMarginDriver = extractWhatIfDrivers(zeroMarginStudio).find(d => d.id === 'B-MARGIN')
  assert.ok(zeroMarginDriver && zeroMarginDriver.min === 0 && zeroMarginDriver.max === 1)
  assert.ok(zeroMarginDriver.step > 0 && zeroMarginDriver.step < 1)
})

test('shared contracts and what-if helpers match lib/calc, decisions, and run-settings across all unit/domain branches', () => {
  assert.deepEqual(SHARED_PACE_VALUES, PACE_VALUES)
  assert.deepEqual(SHARED_EVIDENCE_VALUES, EVIDENCE_VALUES)
  assert.deepEqual(SHARED_OUTPUT_VALUES, OUTPUT_VALUES)
  assert.deepEqual(SHARED_LOCALE_VALUES, LOCALE_VALUES)
  assert.deepEqual(SHARED_DECISION_OPTIONS, DECISION_OPTIONS)
  assert.deepEqual(SHARED_DECISION_PHASES, DECISION_PHASES)

  assert.deepEqual(Object.keys(SHARED_FORMULAS).sort(), Object.keys(FORMULAS).sort())
  const sampleArgs: Record<string, Record<string, number>> = {
    'calc.revenue.v1': { customers: 100, arpu: 20 },
    'calc.cac.v1': { spend: 500, customers: 10 },
    'calc.ltv.v1': { arpu: 50, margin: 0.8, lifetime_months: 12 },
    'calc.runway.v1': { cash: 10000, monthly_burn: 2000 },
    'calc.human_efficiency.v1': { revenue: 100000, headcount: 10 },
    'calc.unit_contribution_after_fixed.v1': { daily_units: 240, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 75000 },
    'calc.static_payback_months.v1': { capex: 850000, daily_units: 240, unit_price: 26, operating_days: 30, gross_margin: 0.64, monthly_fixed_cost: 75000 },
    'calc.breakeven_daily_units.v1': { monthly_fixed_cost: 75000, unit_price: 26, operating_days: 30, gross_margin: 0.64 },
    'calc.target_payback_daily_units.v1': { capex: 850000, monthly_fixed_cost: 75000, target_payback_months: 14, unit_price: 26, operating_days: 30, gross_margin: 0.64 },
  }
  for (const [id, spec] of Object.entries(SHARED_FORMULAS)) {
    const libFormula = FORMULAS[id]
    const args = sampleArgs[id]
    const check = SHARED_DOMAIN_CHECKS[id]
    assert.ok(libFormula && args && check, `missing formula or sample for ${id}`)
    assert.deepEqual(spec.params, libFormula.params)
    assert.equal(spec.unit, libFormula.unit)
    assert.equal(spec.decimals, libFormula.decimals)
    assert.equal(spec.compute(args), libFormula.compute(args))
    assert.equal(Number.isNaN(spec.compute({})), true)
    assert.equal(check(args), null)
  }

  assert.match(SHARED_DOMAIN_CHECKS['calc.revenue.v1']!({ customers: -1, arpu: 10 })!, /customers/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.revenue.v1']!({ customers: 1, arpu: -1 })!, /arpu/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.cac.v1']!({ spend: -1, customers: 1 })!, /spend/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.cac.v1']!({ spend: 1, customers: 0 })!, /customers/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.ltv.v1']!({ arpu: -1, margin: 0.5, lifetime_months: 1 })!, /arpu/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.ltv.v1']!({ arpu: 1, margin: 1.5, lifetime_months: 1 })!, /margin/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.ltv.v1']!({ arpu: 1, margin: 0.5, lifetime_months: -1 })!, /lifetime_months/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.runway.v1']!({ cash: -1, monthly_burn: 10 })!, /cash/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.runway.v1']!({ cash: 10, monthly_burn: 0 })!, /monthly_burn/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.human_efficiency.v1']!({ revenue: -1, headcount: 2 })!, /revenue/)
  assert.match(SHARED_DOMAIN_CHECKS['calc.human_efficiency.v1']!({ revenue: 10, headcount: 0 })!, /headcount/)

  assert.deepEqual(parseUnitSpec(null), { raw: '', currency: null, scale: 'base', period: null })
  assert.equal(parseUnitSpec('EUR/year').period, 'year')
  assert.equal(parseUnitSpec('USD/qtr').period, 'quarter')
  assert.equal(parseUnitSpec('GBP/week').period, 'week')
  assert.equal(parseUnitSpec('JPY/day').period, 'day')
  assert.equal(parseUnitSpec('CNY/month').period, 'month')

  assert.equal(formulaUnitError('calc.runway.v1', null), null)
  assert.match(formulaUnitError('calc.runway.v1', { cash: 'USD', monthly_burn: 'EUR' })!, /currencies/)
  assert.match(formulaUnitError('calc.runway.v1', { cash: 'kEUR', monthly_burn: 'EUR' })!, /scales/)
  assert.match(formulaUnitError('calc.runway.v1', { cash: 'EUR', monthly_burn: 'EUR/year' })!, /not monthly/)
  assert.equal(formulaUnitError('calc.runway.v1', { cash: 'EUR', monthly_burn: 'EUR/month' }), null)
  assert.match(formulaUnitError('calc.cac.v1', { spend: 'USD', customers: 'users' })!, /base EUR/)
  assert.match(formulaUnitError('calc.ltv.v1', { arpu: 'EUR/year' })!, /monthly/)
  assert.match(formulaUnitError('calc.revenue.v1', { arpu: 'EUR', customers: '万' })!, /base units/)
  assert.equal(formulaUnitError('calc.revenue.v1', { arpu: 'EUR/month', customers: 'users' }), null)
})

test('mergeDriverDomain and isStepGridAligned enforce finite, ordered, step-aligned bounds', () => {
  // mergeDriverDomain intersects bounds, drops undefined keys, and ignores non-finite rules.
  const d1 = mergeDriverDomain(undefined, { min: 0, max: 10 })
  assert.deepEqual(d1, { min: 0, max: 10 })
  assert.equal('strictPositive' in d1, false)
  const d2 = mergeDriverDomain(d1, { min: 2, strictPositive: true })
  assert.deepEqual(d2, { min: 2, max: 10, strictPositive: true })
  const d3 = mergeDriverDomain(d2, { min: Number.NaN, max: Number.POSITIVE_INFINITY })
  assert.deepEqual(d3, { min: 2, max: 10, strictPositive: true })

  // isStepGridAligned accepts valid integer and decimal grids.
  assert.equal(isStepGridAligned(240, 120, 480, 1), true)
  assert.equal(isStepGridAligned(0.3, 0, 0.9, 0.1), true)
  assert.equal(isStepGridAligned(0.3, 0.1, 0.7, 0.2), true)

  // Rejects zero/negative step, inverted range, out-of-range base, NaN, and off-grid values.
  assert.equal(isStepGridAligned(10, 0, 20, 0), false)
  assert.equal(isStepGridAligned(10, 0, 20, -5), false)
  assert.equal(isStepGridAligned(10, 20, 0, 5), false)
  assert.equal(isStepGridAligned(100, 0, 20, 5), false)
  assert.equal(isStepGridAligned(Number.NaN, 0, 20, 5), false)
  assert.equal(isStepGridAligned(10, 0, 20, 7), false)
  assert.equal(isStepGridAligned(12, 0, 20, 5), false)
})

test('deriveTrustProof derives 4 real gate-backed proofs and keeps specimen offline neutral for panel/ledger', () => {
  const specimenProj = {
    specimen: { id: 'bp-chain-expansion', readonly: true as const },
    session: 'unlinked',
    has_deterministic_calc: true,
    run: { id: 'specimen-bp-chain-expansion', type: 'stress_test', phase: 'closed', schema: 14 },
    reliability: {
      evidence: { state: 'gaps', total: 9, usable: 6, conditional: 1, missing: 2, conflicting: 0 },
      panel: { state: 'ok', seats: 3, distribution: { support: 1, conditional: 1, oppose: 1 } },
      validation: {
        state: 'pass',
        verdict: 'pass',
        iteration: 'iter-1',
        lane: 'a',
        hooks_passed: 8,
        hooks_total: 8,
        findings_by_severity: { critical: 0, major: 0, minor: 1 },
      },
    },
    audit: { dids: 2, sources: 1, decisions: 4, checks: 6 },
    decisions: [{ id: 'DEC-001', type: 'frame_run', phase: 'intake', option: 'confirm', candidate: 'none', owner: 'user', status: 'confirmed' }],
  }
  const specimenStudio: StudioData = {
    basis: { counts: { state: 'gaps', total: 9, usable: 6, conditional: 1, missing: 2, conflicting: 0 }, items: [] },
    model: { derived: [{ metric_id: 'M-1', formula_ref: 'calc.static_payback_months.v1' }] },
  }
  assert.equal(isSpecimenOfflineProjection(specimenProj), true)
  const specProof = deriveTrustProof(specimenProj, specimenStudio)
  assert.equal(specProof.isSpecimenOffline, true)
  assert.equal(specProof.items.length, 4)
  assert.equal(specProof.items[0]?.id, 'calc')
  assert.equal(specProof.items[0]?.status, 'verified')
  assert.equal(specProof.items[1]?.id, 'evidence')
  assert.equal(specProof.items[1]?.status, 'partial')
  assert.equal(specProof.items[2]?.id, 'panel_pev')
  assert.equal(specProof.items[2]?.status, 'neutral')
  assert.equal(specProof.items[3]?.id, 'ledger')
  assert.equal(specProof.items[3]?.status, 'neutral')

  const liveProj = {
    ...specimenProj,
    specimen: undefined,
    session: 'linked',
    decisions: [{
      id: 'DEC-001',
      type: 'frame_run',
      phase: 'intake',
      option: 'confirm',
      candidate: 'none',
      owner: 'user',
      status: 'confirmed',
      call_id: 'call_h0',
    }],
  }
  assert.equal(isSpecimenOfflineProjection(liveProj), false)
  const liveProof = deriveTrustProof(liveProj, specimenStudio)
  assert.equal(liveProof.items[2]?.status, 'verified')
  assert.equal(liveProof.items[2]?.summaryParams?.hooksPassed, 8)
  assert.equal(liveProof.items[2]?.summaryParams?.hooksTotal, 8)
  assert.equal(liveProof.items[3]?.status, 'verified')
})

test('SensitivityTornado handles all 5 EFFECT_KINDS and never draws fake bars for non-delta or single-row groups', () => {
  const tZh = (k: string, fb?: string): string => ZH[k] ?? fb ?? k
  const tree = SensitivityTornado({
    t: tZh,
    change: [
      { variable: 'Cash trough', current: '150k', threshold: '>= 0', effect: '-50000', effect_kind: 'ending_cash', unit: 'CNY', source: 'B-1' },
      { variable: 'Monthly surplus', current: '240', threshold: '>= 272', effect: '44808', effect_kind: 'level', unit: 'CNY/month', source: 'B-2' },
      { variable: 'Gross margin', current: '0.64', threshold: '>= 0.6', effect: '0.58', effect_kind: 'ratio', unit: '%', source: 'B-4' },
      { variable: 'Payback period', current: '26', threshold: '<= 14', effect: '18.97', effect_kind: 'duration', unit: 'months', source: 'B-3' },
      { variable: 'Price delta', current: '26', threshold: '>= 24', effect: '+12000', effect_kind: 'delta', unit: 'CNY', source: 'B-3' },
      { variable: 'Volume delta', current: '240', threshold: '>= 200', effect: '-28000', effect_kind: 'delta', unit: 'CNY', source: 'B-2' },
      { variable: 'Lone pct delta', current: '10%', threshold: '<= 15%', effect: '-8%', effect_kind: 'delta', unit: '%', source: 'B-5' },
    ],
    basisMap: {
      'B-1': { id: 'B-1', label: 'Cash', value: 150000, unit: 'CNY', status: 'usable', role: 'bp_number' },
      'B-2': { id: 'B-2', label: 'Volume', value: 240, unit: 'cups', status: 'conditional', role: 'assumption' },
    },
  })
  const svgs = findAll(tree, n => n.type === 'svg')
  assert.equal(svgs.length, 2, 'only the 2 comparable same-unit delta rows draw SVG tornado bars')
  const cards = findAll(tree, isCardNode)
  assert.equal(cards.length, 5, 'ending_cash, level, ratio, duration, and lone delta all degrade to threshold cards')
  const cashCardText = textOf(expandChartTree(cards.find(c => textOf(c).includes('Cash trough'))))
  assert.match(cashCardText, /现金跌破 0|红线/)
  // UI-10: thousands formatting, period deduplication, duplicate ref stripping, and metric context
  const surplusCardText = textOf(expandChartTree(cards.find(c => textOf(c).includes('Monthly surplus'))))
  assert.match(surplusCardText, /44,808\s*CNY\/month/)
  assert.doesNotMatch(surplusCardText, /CNY\/month\s*\/\s*monthly/i)
  const dupRefTree = SensitivityTornado({
    t: tZh,
    change: [
      { variable: '日均杯数（B-02）', metric_id: 'M-NET', formula_ref: 'calc.unit_contribution_after_fixed.v1', current: '240', threshold: '>= 272', effect: '44808', effect_kind: 'level', unit: 'CNY/month', period: 'monthly', source: 'B-02' },
    ],
  })
  const dupRefText = textOf(expandChartTree(dupRefTree))
  assert.doesNotMatch(dupRefText, /（B-02）/)
  assert.doesNotMatch(dupRefText, /\/ monthly/i)
  assert.match(dupRefText, /44,808\s*CNY\/month/)
  assert.match(dupRefText, /B-02/)
  assert.match(dupRefText, /月毛利扣固定成本/)
})

test('PanelSpectrumMatrix renders bilingual seat labels, strengths/risks/kill/basis_refs chips, and hides link on specimen', () => {
  const tZh = (k: string, fb?: string): string => ZH[k] ?? fb ?? k
  const tEn = (k: string, fb?: string): string => EN[k] ?? fb ?? k
  const verdicts = [
    {
      lens: 'cfo',
      verdict: 'oppose',
      bucket: 'oppose',
      confidence: 4,
      top_strengths: ['Formula verified'],
      top_risks: ['Cash gap during ramp'],
      kill_criteria: ['Below 151 cups/day'],
      basis_refs: ['B-01', 'B-06'],
      subagent_session_id: 'sub-cfo-1',
      subagent_mode: 'one-shot' as const,
    },
  ]
  const specimenTree = PanelSpectrumMatrix({
    t: tZh,
    verdicts,
    sessionId: 'sess-1',
    readonlySpecimen: true,
    openResource: () => true,
  })
  const specText = textOf(expandChartTree(specimenTree))
  assert.match(specText, /财务/)
  assert.doesNotMatch(specText, /^cfo$/)
  assert.match(specText, /Formula verified/)
  assert.match(specText, /Cash gap during ramp/)
  assert.match(specText, /Below 151 cups\/day/)
  assert.match(specText, /B-01/)
  assert.match(specText, /B-06/)
  assert.equal(findAll(specimenTree, n => Boolean(n.props?.onClick) && textOf(n).includes('查看推理过程')).length, 0)
  assert.match(specText, /示例/)

  const liveTree = PanelSpectrumMatrix({
    t: tEn,
    verdicts,
    sessionId: 'sess-1',
    readonlySpecimen: false,
    openResource: () => true,
  })
  assert.match(textOf(expandChartTree(liveTree)), /Finance/)
  assert.equal(findAll(liveTree, n => Boolean(n.props?.onClick) && textOf(n).includes('View reasoning')).length, 1)
})

test('EvidenceCoverageBar expands B-* items into verified, conditional, and missing groups with provenance badges', async () => {
  const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const tZh = (k: string, fb?: string): string => ZH[k] ?? fb ?? k
  const props = {
    t: tZh,
    evidence: { total: 3, usable: 1, conditional: 1, missing: 1, conflicting: 0 },
    items: [
      { id: 'B-01', label: 'Capex', value: '850000', unit: 'CNY', status: 'usable', role: 'bp_number' },
      { id: 'B-02', label: 'Daily cups', value: '240', unit: 'cups/day', status: 'conditional', role: 'assumption' },
      { id: 'B-05', label: '60d retention', value: 'missing', unit: 'ratio', status: 'missing', role: 'evidence_gap' },
    ],
  }
  try {
    await React.act(async () => { root.render(React.createElement(EvidenceCoverageBar, props)) })
    const toggle = container.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')
    assert.ok(toggle, 'expand button renders when B-* items provided')
    await React.act(async () => { toggle.click() })
    const expandedText = container.textContent ?? ''
    assert.match(expandedText, /B-01/)
    assert.match(expandedText, /B-02/)
    assert.match(expandedText, /B-05/)
    assert.match(expandedText, /已核实/)
    assert.match(expandedText, /含条件假设/)
    assert.match(expandedText, /显式缺失/)
  } finally {
    await React.act(async () => { root.unmount() })
    container.remove()
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
  }
})

test('PanelSpectrumMatrix formats legacy 0..1 confidence as percent rather than /5', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const matrixTxt = renderToStaticMarkup(React.createElement(PanelSpectrumMatrix, {
    t: (k: string) => k,
    verdicts: [
      { lens: 'cfo', verdict: 'conditional', bucket: 'conditional', confidence: 0.6 },
      { lens: 'ops', verdict: 'support', bucket: 'support', confidence: 4 },
    ],
  }))
  assert.doesNotMatch(matrixTxt, /0\.6\s*\/\s*5/)
  assert.match(matrixTxt, /60%/)
  assert.match(matrixTxt, /4\/5/)
})
