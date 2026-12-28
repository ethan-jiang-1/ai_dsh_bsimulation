import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { REGION_END, REGION_START, syncBriefFacts, writeBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { runCashflowCalc } from '../../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts'
import { bsim, freshRun, writeBasis } from '../../helpers/run.ts'

function writeAssessmentShell(runDir: string): void {
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  const state = readState(runDir)
  fs.writeFileSync(
    path.join(runDir, 'assessment/ASSESSMENT.md'),
    `# Assessment\n\n- source_iteration: ${state.iteration}\n- source_basis_digest: ${state.basis_digest ?? 'null'}\n\n${REGION_START}\n${REGION_END}\n`,
    'utf8',
  )
  fs.writeFileSync(
    path.join(runDir, 'assessment/DECISIONS.md'),
    '| D-ID | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |\n|---|---|---|---|---|---|---|---|---|\n| D-001 | Unit margin holds | B-01 | SRC-1 | medium | high | accepted | human:founder | base |\n',
    'utf8',
  )
}

function cafeBasis(extra: string[][] = []): string[][] {
  return [
    ['B-01', 'bp_number', 'SRC-1', 'number', '850000', 'CNY', 'opening', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-02', 'assumption', 'SRC-1', 'number', '240', 'cups/day', 'month 1-12', 'decision_critical', 'sensitivity', 'conditional', 'low', 'pilot count', ''],
    ['B-03', 'bp_number', 'SRC-1', 'number', '26', 'CNY/unit', 'steady', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-04', 'bp_number', 'SRC-1', 'number', '0.64', 'ratio', 'steady', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ['B-07', 'operating_rule', 'SRC-1', 'number', '30', 'days', 'monthly', 'supporting', 'base', 'usable', 'high', 'none', ''],
    ['B-08', 'bp_number', 'SRC-1', 'number', '75000', 'CNY/month', 'steady', 'decision_critical', 'base', 'usable', 'medium', 'none', ''],
    ...extra,
  ]
}

function setupWhatIfModel(runDir: string): void {
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), `${JSON.stringify({
    schema_version: 1,
    drivers: [],
    derived: [
      {
        metric_id: 'M-NET',
        formula_ref: 'calc.unit_contribution_after_fixed.v1',
        inputs: { daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' },
        output: 0,
        unit: 'CNY/month',
        time_scope: 'monthly',
      },
      {
        metric_id: 'M-PAYBACK',
        formula_ref: 'calc.static_payback_months.v1',
        inputs: { capex: 'B-01', daily_units: 'B-02', unit_price: 'B-03', operating_days: 'B-07', gross_margin: 'B-04', monthly_fixed_cost: 'B-08' },
        output: 0,
        unit: 'months',
        time_scope: 'per store',
      },
    ],
    scenarios: [
      { id: 'base' },
      { id: 'upside', overrides: { 'B-02': 300 } },
    ],
  }, null, 2)}\n`, 'utf8')
  const calc = bsim(['calc', runDir])
  assert.equal(calc.status, 0, calc.stderr || calc.stdout)
}

function writeOpposePanel(runDir: string): void {
  const dir = path.join(runDir, 'panel/verdicts')
  fs.mkdirSync(dir, { recursive: true })
  const rows = [
    { lens: 'cfo', verdict: 'oppose', confidence: 4, top_strengths: ['Margin'], top_risks: ['Payback > 14m'], must_answer: ['Rent'], kill_criteria: ['< 200 cups'], basis_refs: ['B-01'] },
    { lens: 'cmo', verdict: 'support', confidence: 3, top_strengths: ['Brand'], top_risks: ['Churn'], must_answer: ['CAC'], kill_criteria: ['CAC > 30'], basis_refs: ['B-02'] },
    { lens: 'ops', verdict: 'strong_oppose', confidence: 5, top_strengths: ['Simple'], top_risks: ['Staffing'], must_answer: ['Roster'], kill_criteria: ['Wait > 10m'], basis_refs: ['B-07'] },
  ]
  for (const row of rows) {
    fs.writeFileSync(path.join(dir, `${row.lens}.json`), `${JSON.stringify(row, null, 2)}\n`, 'utf8')
  }
}

function writePevIter(
  runDir: string,
  relDir: string,
  verdict: string,
  findings: Array<{ id: string; severity: string; disposition: string }>,
): void {
  const dir = path.join(runDir, relDir)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'VALIDATE.md'), [
    '# Validate',
    '',
    `- validation_verdict: ${verdict}`,
    '- validated_by: validator',
    '',
    '## Findings',
    '',
    '| finding_id | severity | basis_refs | required_action |',
    '|---|---|---|---|',
    ...findings.map(f => `| ${f.id} | ${f.severity} | B-01 | verify |`),
    '',
  ].join('\n'), 'utf8')
  fs.writeFileSync(path.join(dir, 'DISPOSITION.md'), [
    '# Disposition',
    '',
    '## Disposition',
    '',
    '| finding_id | disposition | reason | landing |',
    '|---|---|---|---|',
    ...findings.map(f => `| ${f.id} | ${f.disposition} | pending pilot | condition |`),
    '',
    '## Next',
    '',
    verdict === 'pass' ? 'proceed with disclosed conditions' : 'repair and re-validate',
    '',
  ].join('\n'), 'utf8')
}

function makeBrief(runDir: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const state = readState(runDir)
  return {
    schema: 'decision-brief/1',
    call: {
      recommendation: 'no_go',
      confidence: 'medium',
      confidence_reason: 'volume assumption unverified',
      owner: 'founder',
      clock: 'before lease signing',
      reversibility: 'two_way',
      review_date: '2027-01-31',
      trigger: 'reopen if pilot < 200 cups/day',
    },
    criteria: { used: ['payback <= 14m'], risk_posture: 'balanced', opposite_branch: 'defer lease if pilot misses' },
    crux: [{
      id: 'K1',
      claim: 'Static payback exceeds 14 months',
      why: 'payback gate',
      status: 'verified',
      refs: ['B-01', 'B-02'],
      formula_ref: 'calc.static_payback_months.v1',
      falsifier: 'pilot sustains 272 cups/day',
      owner: 'founder',
      route: 'pilot',
    }],
    change: [
      {
        variable: 'daily cups (level)',
        current: 240,
        unit: 'months',
        period: 'per store',
        effect: 18.97,
        effect_kind: 'duration',
        metric_id: 'M-PAYBACK',
        formula_ref: 'calc.static_payback_months.v1',
        threshold: '<= 14',
        source: 'B-02',
      },
      {
        variable: 'daily cups (upside delta)',
        current: 240,
        unit: 'months',
        period: 'per store',
        effect: -7.6,
        effect_kind: 'delta',
        metric_id: 'M-PAYBACK',
        scenario_id: 'upside',
        formula_ref: 'calc.static_payback_months.v1',
        threshold: '<= 14',
        source: 'B-02',
      },
    ],
    against: {
      dissent: [
        { lens: 'cfo', claim: 'payback exceeds 14m', what_would_resolve: 'pilot data' },
        { lens: 'ops', claim: 'peak staffing risk', what_would_resolve: 'rush test' },
      ],
      red_team: [{ failure_mode: 'traffic shortfall', kill_criterion: '< 151 cups/day' }],
    },
    gaps: [{
      gap: 'real foot traffic',
      basis_ref: 'B-09',
      critical: true,
      impact: 'volume',
      owner: 'ops',
      route: '14-day count',
      route_kind: 'evidence',
      due: '2027-01-15',
    }],
    instrument: {
      inputs: 'BP + Basis',
      analysis: 'stress_test; 3 panelists',
      panel: { nature: 'model personas', confidence: 3, scale: '1-5' },
      validation: {
        assessment: 'pass',
        candidate: 'not run',
        conditions: [{ id: 'F-CRIT-1', severity: 'critical', status: 'open', text: 'rent escalation check' }],
      },
      not_done: 'no multi-period ramp yet',
    },
    ask: {
      question: 'Run 14-day pilot?',
      options: [
        { label: 'Pilot first', consequence: 'low risk', protocol_option: 'finalize' },
        { label: 'Stop', consequence: 'save capex', protocol_option: 'stop' },
      ],
      recommended: 'Pilot first',
    },
    provenance: {
      as_of: state.updated_at,
      decisions_recorded: [],
      source_iteration: state.iteration,
      source_basis_digest: state.basis_digest,
    },
    ...overrides,
  }
}

function saveBrief(runDir: string, brief: Record<string, unknown>): void {
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
}

test('v13 checkBrief passes reconciled four-way brief and catches drift in all four dimensions', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir, cafeBasis([
    ['B-09', 'assumption', 'SRC-1', 'number', 'unknown', 'cups/day', 'month 1-12', 'decision_critical', 'blocked', 'missing', 'low', 'human_now', ''],
  ]))
  setupWhatIfModel(runDir)
  writeAssessmentShell(runDir)
  writeOpposePanel(runDir)
  writePevIter(runDir, 'pev/a/iter-1', 'pass', [{ id: 'F-CRIT-1', severity: 'CRITICAL', disposition: 'defer' }])
  const base = makeBrief(runDir)
  saveBrief(runDir, base)
  assert.equal(writeBrief(runDir).ok, true)

  const ok = checkBrief(runDir)
  assert.equal(ok.ok, true, ok.errors.join('; '))
  const cross = ok.crossCheck as { applied: boolean; basis: string; scenarios: string; panel: string; validation: string }
  assert.equal(cross.applied, true)
  assert.equal(cross.basis, 'pass')
  assert.equal(cross.scenarios, 'pass')
  assert.equal(cross.panel, 'pass')
  assert.equal(cross.validation, 'pass')

  // Dim 1: unknown B-999, omitted critical missing gap, wrong change[].current
  const badBasis = structuredClone(base)
  ;(badBasis.crux as Array<Record<string, unknown>>)[0]!.refs = ['B-999']
  badBasis.gaps = []
  ;(badBasis.change as Array<Record<string, unknown>>)[0]!.current = 999
  saveBrief(runDir, badBasis)
  const r1 = checkBrief(runDir)
  assert.equal(r1.ok, false)
  assert.match(r1.errors.join('; '), /B-999/)
  assert.match(r1.errors.join('; '), /B-09/)
  assert.match(r1.errors.join('; '), /current/i)

  // Dim 2: uncomputed formula_ref, mismatched formula_ref on metric_id, delta compared to base level (18.97) instead of -7.6
  const badScen = structuredClone(base)
  ;(badScen.crux as Array<Record<string, unknown>>)[0]!.formula_ref = 'calc.revenue.v1'
  ;(badScen.change as Array<Record<string, unknown>>)[0]!.formula_ref = 'calc.runway.v1'
  ;(badScen.change as Array<Record<string, unknown>>)[1]!.effect = 18.97
  saveBrief(runDir, badScen)
  const r2 = checkBrief(runDir)
  assert.equal(r2.ok, false)
  assert.match(r2.errors.join('; '), /calc\.revenue\.v1/)
  assert.match(r2.errors.join('; '), /calc\.runway\.v1.*M-PAYBACK|does not match M-PAYBACK/i)
  assert.match(r2.errors.join('; '), /delta/i)

  // Dim 3: omitted strong_oppose ops panelist lens
  const badPanel = structuredClone(base)
  ;(badPanel.against as { dissent: Array<Record<string, unknown>> }).dissent = [
    { lens: 'cfo', claim: 'payback exceeds 14m', what_would_resolve: 'pilot data' },
  ]
  saveBrief(runDir, badPanel)
  const r3 = checkBrief(runDir)
  assert.equal(r3.ok, false)
  assert.match(r3.errors.join('; '), /ops/)

  // Dim 4: contradicted assessment verdict + deferred CRITICAL finding weakened to satisfied
  const badVal = structuredClone(base)
  const val = (badVal.instrument as { validation: { assessment: string; conditions: Array<Record<string, unknown>> } }).validation
  val.assessment = 'not run'
  val.conditions = [{ id: 'F-CRIT-1', severity: 'critical', status: 'satisfied', text: 'rent escalation check' }]
  saveBrief(runDir, badVal)
  const r4 = checkBrief(runDir)
  assert.equal(r4.ok, false)
  assert.match(r4.errors.join('; '), /assessment|verdict/i)
  assert.match(r4.errors.join('; '), /F-CRIT-1/)

  // Dim 4: not_run must not satisfy actual pass verdict, and unknown candidate verdict must fail closed instead of collapsing to pass
  const badNotRun = structuredClone(base)
  ;(badNotRun.instrument as { validation: { assessment: string } }).validation.assessment = 'not_run; pass'
  saveBrief(runDir, badNotRun)
  assert.equal(checkBrief(runDir).ok, false)

  saveBrief(runDir, base)
  mutateState(runDir, (s) => {
    s.phase = 'validated'
    s.active_candidate = 'C1'
  })
  writePevIter(runDir, 'candidates/C1/pev/c/iter-1', 'pending_review', [])
  const rUnknownCand = checkBrief(runDir)
  assert.equal(rUnknownCand.ok, false)
  assert.match(rUnknownCand.errors.join('; '), /unknown validation_verdict/i)
})

test('v13 crossCheck validates multi-period-cashflow summaries and strategy deltas', () => {
  const runDir = freshRun({ type: 'quick_review' })
  mutateState(runDir, (s) => { s.simulation = { method: 'multi-period-cashflow', method_version: 1 } })
  writeBasis(runDir, [
    ['B-01', 'bp_number', 'SRC-1', 'number', '100000', 'CNY', 'opening', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
  ])
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/timeseries.json'), `${JSON.stringify({
    schema: 'bizsim-timeseries/1',
    currency: 'CNY',
    period_unit: 'month',
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-01',
    strategies: [
      { id: 'base', periods: [{ t: 1, revenue: 50000, cogs: 20000, fixed_opex: 40000 }, { t: 2, revenue: 50000, cogs: 20000, fixed_opex: 40000 }, { t: 3, revenue: 50000, cogs: 20000, fixed_opex: 40000 }] },
      { id: 'lean', periods: [{ t: 1, revenue: 50000, cogs: 20000, fixed_opex: 25000 }, { t: 2, revenue: 50000, cogs: 20000, fixed_opex: 25000 }, { t: 3, revenue: 50000, cogs: 20000, fixed_opex: 25000 }] },
    ],
  }, null, 2)}\n`, 'utf8')
  const cf = runCashflowCalc(runDir, { write: true })
  assert.ok(cf.outputs.length > 0)
  writeAssessmentShell(runDir)
  // base ending_cash = 70000, lean ending_cash = 115000, delta = +45000
  const brief = makeBrief(runDir, {
    crux: [{ id: 'K1', claim: 'Ending cash tracks burn', why: 'runway', status: 'verified', refs: ['B-01'], formula_ref: 'cf.ending_cash.v1', falsifier: 'burn spikes', owner: 'founder', route: 'ledger' }],
    change: [
      { variable: 'base ending cash', current: 100000, unit: 'CNY', period: 'month 3', effect: 70000, effect_kind: 'ending_cash', strategy_id: 'base', formula_ref: 'cf.ending_cash.v1', source: 'B-01' },
      { variable: 'lean ending cash delta', current: 100000, unit: 'CNY', period: 'month 3', effect: 45000, effect_kind: 'delta', strategy_id: 'lean', formula_ref: 'cf.ending_cash.v1', source: 'B-01' },
    ],
    gaps: [],
    instrument: {
      inputs: 'BP + Basis',
      analysis: 'quick_review cashflow',
      panel: { nature: 'none', confidence: 3, scale: '1-5' },
      validation: { assessment: 'not run', candidate: 'not run', conditions: [] },
      not_done: 'no tax',
    },
  })
  saveBrief(runDir, brief)
  assert.equal(writeBrief(runDir).ok, true)
  const ok = checkBrief(runDir)
  assert.equal(ok.ok, true, ok.errors.join('; '))

  // Wrong strategy delta must fail.
  ;(brief.change as Array<Record<string, unknown>>)[1]!.effect = 115000
  saveBrief(runDir, brief)
  const bad = checkBrief(runDir)
  assert.equal(bad.ok, false)
  assert.match(bad.errors.join('; '), /delta/i)
})

test('bsim brief --sync-facts populates objective facts while preserving human judgments and refuses invalid targets', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir, cafeBasis([
    ['B-09', 'assumption', 'SRC-1', 'number', 'unknown', 'cups/day', 'month 1-12', 'decision_critical', 'blocked', 'missing', 'low', 'human_now', ''],
  ]))
  setupWhatIfModel(runDir)
  writeAssessmentShell(runDir)
  writeOpposePanel(runDir)
  writePevIter(runDir, 'pev/a/iter-1', 'pass', [{ id: 'F-CRIT-1', severity: 'CRITICAL', disposition: 'defer' }])

  const stale = makeBrief(runDir, {
    gaps: [],
    against: { dissent: [], red_team: [{ failure_mode: 'traffic shortfall', kill_criterion: '< 151 cups/day' }] },
    instrument: {
      inputs: 'BP + Basis',
      analysis: 'stress_test',
      panel: { nature: 'model personas', confidence: 3, scale: '1-5' },
      validation: { assessment: 'not run', candidate: 'not run', conditions: [] },
      not_done: 'no multi-period ramp yet',
    },
  })
  ;(stale.change as Array<Record<string, unknown>>)[0]!.current = 1
  ;(stale.change as Array<Record<string, unknown>>)[0]!.effect = 1
  ;(stale.change as Array<Record<string, unknown>>)[1]!.effect = 1
  saveBrief(runDir, stale)

  const sync = bsim(['brief', runDir, '--sync-facts', '--write'])
  assert.equal(sync.status, 0, sync.stderr || sync.stdout)
  const gate = checkBrief(runDir)
  assert.equal(gate.ok, true, gate.errors.join('; '))
  const updated = JSON.parse(fs.readFileSync(path.join(runDir, 'assessment/DECISION.json'), 'utf8')) as Record<string, unknown>
  assert.equal((updated.call as { recommendation: string }).recommendation, 'no_go')
  assert.equal((updated.ask as { question: string }).question, 'Run 14-day pilot?')

  // Refuses v8 and closed runs.
  mutateState(runDir, (s) => { s.run_schema_version = 13; s.phase = 'closed' })
  assert.notEqual(bsim(['brief', runDir, '--sync-facts']).status, 0)
  mutateState(runDir, (s) => { s.phase = 'simulated' })
  const stateFile = path.join(runDir, 'state.json')
  const rawState = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  rawState.run_schema_version = 8
  fs.writeFileSync(stateFile, `${JSON.stringify(rawState, null, 2)}\n`, 'utf8')
  assert.notEqual(bsim(['brief', runDir, '--sync-facts']).status, 0)

  // Refuses symlinked DECISION.json without modifying target.
  rawState.run_schema_version = 13
  fs.writeFileSync(stateFile, `${JSON.stringify(rawState, null, 2)}\n`, 'utf8')
  const targetFile = path.join(path.dirname(runDir), 'outside-decision.json')
  const originalContent = '{"untouched":true}\n'
  fs.writeFileSync(targetFile, originalContent, 'utf8')
  const decisionPath = path.join(runDir, 'assessment/DECISION.json')
  fs.rmSync(decisionPath)
  fs.symlinkSync(targetFile, decisionPath)
  assert.notEqual(bsim(['brief', runDir, '--sync-facts']).status, 0)
  assert.equal(fs.readFileSync(targetFile, 'utf8'), originalContent)
})

test('v13 crossCheck enforces active candidate pev/c deferred MAJOR finding normalized to major', () => {
  const runDir = freshRun({ type: 'decision_review' })
  mutateState(runDir, (s) => { s.phase = 'candidates'; s.active_candidate = 'C1' })
  writeBasis(runDir, cafeBasis())
  setupWhatIfModel(runDir)
  writeAssessmentShell(runDir)
  writeOpposePanel(runDir)
  writePevIter(runDir, 'pev/a/iter-1', 'pass', [])
  writePevIter(runDir, 'candidates/C1/pev/c/iter-1', 'pass', [{ id: 'F-MAJ-1', severity: 'MAJOR', disposition: 'defer' }])
  const brief = makeBrief(runDir, {
    gaps: [],
    instrument: {
      inputs: 'BP + Basis',
      analysis: 'decision_review',
      panel: { nature: 'model personas', confidence: 3, scale: '1-5' },
      validation: {
        assessment: 'pass',
        candidate: 'pass',
        conditions: [{ id: 'F-MAJ-1', severity: 'major', status: 'open', text: 'check lease renewal' }],
      },
      not_done: 'no multi-period ramp yet',
    },
  })
  saveBrief(runDir, brief)
  assert.equal(writeBrief(runDir).ok, true)
  assert.equal(checkBrief(runDir).ok, true)

  // Duplicate condition id with one satisfied row must still fail closed.
  const dup = structuredClone(brief)
  const val = (dup.instrument as { validation: { conditions: Array<Record<string, unknown>> } }).validation
  val.conditions = [
    { id: 'F-MAJ-1', severity: 'major', status: 'satisfied', text: 'premature close' },
    { id: 'F-MAJ-1', severity: 'major', status: 'open', text: 'open copy' },
  ]
  saveBrief(runDir, dup)
  const dupRes = checkBrief(runDir)
  assert.equal(dupRes.ok, false)
  assert.match(dupRes.errors.join('; '), /F-MAJ-1.*satisfied/i)
})

test('v12 run stays exempt from four-way brief cross-check', () => {
  const runDir = freshRun({ type: 'stress_test' })
  mutateState(runDir, (s) => { s.run_schema_version = 12 })
  writeBasis(runDir, cafeBasis([
    ['B-09', 'assumption', 'SRC-1', 'number', 'unknown', 'cups/day', 'month 1-12', 'decision_critical', 'blocked', 'missing', 'low', 'human_now', ''],
  ]))
  writeAssessmentShell(runDir)
  const brief = makeBrief(runDir, {
    gaps: [],
    against: { dissent: [], red_team: [{ failure_mode: 'x', kill_criterion: 'y' }] },
  })
  ;(brief.crux as Array<Record<string, unknown>>)[0]!.refs = ['B-999']
  saveBrief(runDir, brief)
  assert.equal(writeBrief(runDir).ok, true)
  const res = checkBrief(runDir)
  assert.equal(res.ok, true, res.errors.join('; '))
  assert.equal((res.crossCheck as { applied: boolean }).applied, false)
})

test('syncBriefFacts refuses blocked, terminal, and non-v1 brief schema leaving DECISION.json untouched', () => {
  for (const patch of [
    { label: 'blocked', apply: (s: ReturnType<typeof readState>) => { s.status = 'blocked' } },
    { label: 'closed_unpublished', apply: (s: ReturnType<typeof readState>) => { s.phase = 'closed'; s.status = 'closed_unpublished' } },
    { label: 'accepted_working_view', apply: (s: ReturnType<typeof readState>) => { s.phase = 'closed'; s.status = 'accepted_working_view' } },
    { label: 'superseded', apply: (s: ReturnType<typeof readState>) => { s.status = 'superseded' } },
  ]) {
    const runDir = freshRun({ type: 'stress_test' })
    writeAssessmentShell(runDir)
    const briefPath = path.join(runDir, 'assessment/DECISION.json')
    const brief = { schema: 'decision-brief/1', call: {}, provenance: {} }
    fs.writeFileSync(briefPath, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
    mutateState(runDir, patch.apply)
    const before = fs.readFileSync(briefPath, 'utf8')
    const res = syncBriefFacts(runDir)
    assert.equal(res.ok, false, `${patch.label}: syncBriefFacts must refuse`)
    assert.match(res.errors.join('; '), /cannot sync brief facts/)
    assert.equal(fs.readFileSync(briefPath, 'utf8'), before, `${patch.label}: DECISION.json mutated`)
  }

  for (const badSchema of ['decision-brief/2', undefined] as const) {
    const runDir = freshRun({ type: 'stress_test' })
    writeAssessmentShell(runDir)
    const briefPath = path.join(runDir, 'assessment/DECISION.json')
    const brief: Record<string, unknown> = { call: {}, provenance: {} }
    if (badSchema !== undefined) brief.schema = badSchema
    fs.writeFileSync(briefPath, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
    const before = fs.readFileSync(briefPath, 'utf8')
    const res = syncBriefFacts(runDir)
    assert.equal(res.ok, false, `schema=${String(badSchema)}: syncBriefFacts must refuse`)
    assert.match(res.errors.join('; '), /decision-brief\/1/)
    assert.equal(fs.readFileSync(briefPath, 'utf8'), before, `schema=${String(badSchema)}: DECISION.json mutated`)
  }
})
