import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { previewPanelBrief, writePanelBrief, tallyPanel, writePanelTally } from '../../../packages/bizsim-pack/src/lib/panel-render.ts'
import {
  scaffoldAssessment,
  scaffoldPev,
  upsertDocumentHeader,
} from '../../../packages/bizsim-pack/src/lib/scaffold.ts'
import {
  ASK_INVALIDATED_FILE,
  ASK_RECEIPT_FILE,
  askEvidenceInvalidationEntries,
  readAskInvalidation,
} from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import {
  preflightScenarioProjection,
  projectScenarioTables,
} from '../../../packages/bizsim-pack/src/lib/scenario-render.ts'
import { computeIterationDiff, formatIterationDiffText } from '../../../packages/bizsim-pack/src/lib/iteration-diff.ts'
import { crossCheckBrief } from '../../../packages/bizsim-pack/src/lib/brief-crosscheck.ts'
import type { DecisionBrief } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

function makeCase(name: string, runType: 'decision_review' | 'stress_test' | 'quick_review' = 'decision_review', method?: string) {
  const root = tempDir(`bsim-cov-${name}-`)
  const runDir = path.join(root, 'runs', `case-${name}`)
  fs.mkdirSync(path.dirname(runDir), { recursive: true })
  initRun({ runDir, bpPath: BP, runType, question: 'Should we expand in Q2?', simulationMethod: method })
  return { root, runDir }
}

function writeFile(runDir: string, rel: string, content: string): string {
  const target = path.join(runDir, rel)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, content, 'utf8')
  return target
}

function writeVerdict(runDir: string, file: string, data: Record<string, unknown>) {
  writeFile(runDir, `panel/verdicts/${file}`, `${JSON.stringify(data, null, 2)}\n`)
}

test('panel-render covers brief errors, timeseries/derived summaries, anchors, symlink/closed guards, and tally branches', () => {
  const { runDir } = makeCase('panel')
  // Missing basis/basis.json & scenarios
  const missing = previewPanelBrief(runDir)
  assert.equal(missing.ok, false)
  if (!missing.ok) assert.ok(missing.errors.some(e => e.includes('basis/basis.json')))

  // Empty basis items
  writeFile(runDir, 'basis/basis.json', JSON.stringify({ items: [{ role: 'x' }] }))
  const emptyBasis = previewPanelBrief(runDir)
  assert.equal(emptyBasis.ok, false)
  if (!emptyBasis.ok) assert.match(emptyBasis.errors.join('\n'), /no B-\* items/)

  // Valid basis + timeseries strategies (with & without summary) + GOAL constraints + extra existing brief prose
  writeFile(runDir, 'basis/basis.json', JSON.stringify({
    items: [
      { basis_id: 'B-01', role: 'assumption', value: 100, unit: 'USD', status: 'usable' },
      { basis_id: 'B-02' },
    ],
  }))
  writeFile(runDir, 'scenarios/timeseries.json', JSON.stringify({
    currency: 'USD',
    strategies: [
      { id: 'base', computed: { summary: { min_cash: 10, ending_cash: 50 } } },
      { id: 'lean' },
    ],
  }))
  writeFile(runDir, 'frame/GOAL.md', [
    '# Goal',
    '',
    '## Fixed constraints',
    '| id | description |',
    '|---|---|',
    '| C-01 | Max burn 50k |',
    '| <placeholder> | ignore |',
    '',
    '## Decision preferences',
    '| id | description |',
    '|---|---|',
    '| P-01 | Prefer fast payback |',
    '',
  ].join('\n'))
  writeFile(runDir, 'panel/brief.md', '<!-- header note -->\n# Panel brief\n\nCustom context line\n\n## Notes\nKeep me.\n')

  const briefTs = writePanelBrief(runDir)
  assert.equal(briefTs.ok, true)
  if (briefTs.ok) {
    assert.equal(briefTs.wrote, true)
    assert.match(briefTs.content, /min_cash=10 USD/)
    assert.match(briefTs.content, /lean/)
    assert.match(briefTs.content, /C-01: Max burn 50k/)
    assert.match(briefTs.content, /Custom context line/)
  }

  // Fallback to scenarios/model.json derived-only & scenario without outputs
  fs.rmSync(path.join(runDir, 'scenarios/timeseries.json'), { force: true })
  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    derived: [{ metric_id: 'm_rev', output: 120, unit: 'USD' }],
  }))
  const derivedOnly = previewPanelBrief(runDir)
  assert.equal(derivedOnly.ok, true)
  if (derivedOnly.ok) assert.match(derivedOnly.content, /base \(m_rev=120 USD\)/)

  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    scenarios: [{ id: 'upside' }, { id: 'down', outputs: { npv: null, irr: 0.1 } }],
  }))
  const modelBrief = previewPanelBrief(runDir)
  assert.equal(modelBrief.ok, true)
  if (modelBrief.ok) assert.match(modelBrief.content, /upside; down \(npv=unrecoverable, irr=0.1\)/)

  // Unreadable GOAL.md falls back cleanly; directory panel/brief.md fails closed
  writeFile(runDir, 'frame/GOAL.md', '# Bad\n```unclosed\n')
  assert.equal(previewPanelBrief(runDir).ok, true)

  fs.rmSync(path.join(runDir, 'panel/brief.md'), { force: true })
  fs.mkdirSync(path.join(runDir, 'panel/brief.md'), { recursive: true })
  assert.equal(previewPanelBrief(runDir).ok, false)
  assert.equal(writePanelBrief(runDir).ok, false)
  fs.rmSync(path.join(runDir, 'panel/brief.md'), { recursive: true, force: true })

  // Invalid state error path in previewPanelBrief
  const emptyDir = path.join(path.dirname(runDir), 'not-a-case')
  fs.mkdirSync(emptyDir, { recursive: true })
  assert.equal(previewPanelBrief(emptyDir).ok, false)

  // Tally error branches: missing dir, <3 seats, missing keys, empty/duplicate lens, bad verdict/confidence
  assert.equal(tallyPanel(runDir).ok, false)
  writeVerdict(runDir, 'a.json', { lens: 'finance', verdict: 'support', confidence: 4, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: ['r1'], must_answer: ['q1'], kill_criteria: [] })
  writeVerdict(runDir, 'b.json', { lens: 'ops', verdict: 'support', confidence: 4, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: ['r2'], must_answer: ['q2'], kill_criteria: [] })
  const tooFew = tallyPanel(runDir)
  assert.equal(tooFew.ok, false)
  if (!tooFew.ok) assert.match(tooFew.errors.join('\n'), />=3 verdicts/)

  writeVerdict(runDir, 'c.json', { lens: '', verdict: 'support', confidence: 3 })
  writeVerdict(runDir, 'd.json', { lens: 'ops', verdict: 'support', confidence: 3, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: [], must_answer: [], kill_criteria: [] })
  writeVerdict(runDir, 'e.json', { lens: 'legal', verdict: 'maybe', confidence: 3, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: [], must_answer: [], kill_criteria: [] })
  writeVerdict(runDir, 'f.json', { lens: 'growth', verdict: 'support', confidence: 9, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: [], must_answer: [], kill_criteria: [] })
  const badTally = tallyPanel(runDir)
  assert.equal(badTally.ok, false)
  const badMsg = badTally.ok ? '' : badTally.errors.join('\n')
  assert.match(badMsg, /lens is empty/)
  assert.match(badMsg, /repeats lens ops/)
  assert.match(badMsg, /not .*support/)
  assert.match(badMsg, /confidence must be between 1 and 5/)

  // Unanimous same bucket with mixed verdicts (support + strong_support) and directory PANEL.md write error
  for (const name of ['c.json', 'd.json', 'e.json', 'f.json']) fs.rmSync(path.join(runDir, 'panel/verdicts', name))
  writeVerdict(runDir, 'a.json', { lens: 'finance', verdict: 'support', confidence: 4, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: ['r1'], must_answer: [], kill_criteria: [] })
  writeVerdict(runDir, 'b.json', { lens: 'ops', verdict: 'conditional', confidence: 3, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: ['r2'], must_answer_questions: ['m1'], kill_criteria: ['k1', 'k1'] })
  writeVerdict(runDir, 'c.json', { lens: 'legal', verdict: 'strong_oppose', confidence: 5, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: ['r3'], must_answer: [], kill_criteria: ['k2'] })
  const split = tallyPanel(runDir)
  assert.equal(split.ok, true, split.ok ? '' : split.errors.join('; '))
  if (split.ok) {
    assert.equal(split.unanimous, false)
    assert.match(split.sections.consensus, /H1 options/)
  }
  writeVerdict(runDir, 'a.json', { lens: 'finance', verdict: 'support', confidence: 4, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: [], must_answer: [], kill_criteria: [] })
  writeVerdict(runDir, 'b.json', { lens: 'ops', verdict: 'strong_support', confidence: 4, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: [], must_answer: [], kill_criteria: [] })
  writeVerdict(runDir, 'c.json', { lens: 'legal', verdict: 'strong_support', confidence: 5, top_strengths: ['s'], basis_refs: ['B-01'], top_risks: [], must_answer: [], kill_criteria: [] })
  const mixedSame = tallyPanel(runDir)
  assert.equal(mixedSame.ok, true, mixedSame.ok ? '' : mixedSame.errors.join('; '))
  if (mixedSame.ok) assert.equal(mixedSame.unanimous, true)

  fs.rmSync(path.join(runDir, 'panel/PANEL.md'), { force: true })
  fs.mkdirSync(path.join(runDir, 'panel/PANEL.md'), { recursive: true })
  assert.equal(tallyPanel(runDir).ok, false)
  assert.equal(writePanelTally(runDir).ok, false)

  // Closed state refuses brief & tally writes
  mutateState(runDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished' })
  assert.equal(writePanelBrief(runDir).ok, false)
  assert.equal(writePanelTally(runDir).ok, false)
})

test('scaffold covers write-blocked, header upsert variants, DECISION.json provenance, and PEV error branches', () => {
  const { runDir } = makeCase('scaffold')
  // Header upsert without title and with bare/existing key
  assert.equal(upsertDocumentHeader('source_iteration: 1\n## Body\n', 'source_iteration', '2'), 'source_iteration: 2\n## Body\n')
  assert.equal(upsertDocumentHeader('## Body\n', 'source_basis_digest', 'abc'), '- source_basis_digest: abc\n\n## Body\n')
  assert.equal(upsertDocumentHeader('# Title\n\nBody line\n', 'source_iteration', '1'), '# Title\n\n- source_iteration: 1\n\nBody line\n')

  // Missing basis digest fails cleanly
  assert.equal(scaffoldAssessment(runDir, { write: false }).ok, false)
  const digest = 'a'.repeat(64)
  mutateState(runDir, (s) => { s.basis_digest = digest; s.iteration = 2 })

  // Preview on empty dir error path
  assert.equal(scaffoldAssessment(path.dirname(runDir), { write: false }).ok, false)

  // Existing DECISION.json provenance updates and idempotent skip on second call
  writeFile(runDir, 'assessment/DECISION.json', JSON.stringify({ schema: 1, provenance: { source_iteration: 1 } }))
  const first = scaffoldAssessment(runDir, { write: true })
  assert.equal(first.ok, true)
  const second = scaffoldAssessment(runDir, { write: true })
  assert.equal(second.ok, true)
  if (second.ok) assert.equal(second.changed, false)

  // Directory ASSESSMENT.md & DECISION.json fail closed
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'), { force: true })
  fs.mkdirSync(path.join(runDir, 'assessment/DECISION.json'), { recursive: true })
  assert.equal(scaffoldAssessment(runDir, { write: false }).ok, false)
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'), { recursive: true, force: true })

  // PEV validation errors
  assert.equal(scaffoldPev(runDir, { lane: 'z' }).ok, false)
  assert.equal(scaffoldPev(runDir, { lane: 'c', candidate: 'bad id!' }).ok, false)
  assert.equal(scaffoldPev(runDir, { lane: 'c', candidate: 'cand-1' }).ok, false)
  assert.equal(scaffoldPev(runDir, { lane: 'a', iter: 0 }).ok, false)
  assert.equal(scaffoldPev(runDir, { lane: 'a', iter: 4 }).ok, false)

  // Closed run refuses scaffold
  mutateState(runDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished' })
  assert.equal(scaffoldAssessment(runDir, { write: true }).ok, false)
})

test('ask-receipt covers invalidation marker faults and non-file guards', async () => {
  const { runDir } = makeCase('ask')
  const plan = { sessionId: 's1', maxSeq: 5, iteration: 1, retiredCallIds: ['c1'] }

  // Non-file asks.jsonl & asks.invalidated.json throw GrammarError
  fs.mkdirSync(path.join(runDir, ASK_RECEIPT_FILE), { recursive: true })
  assert.throws(() => askEvidenceInvalidationEntries(runDir, plan), /not a regular file/)
  fs.rmSync(path.join(runDir, ASK_RECEIPT_FILE), { recursive: true, force: true })

  fs.mkdirSync(path.join(runDir, ASK_INVALIDATED_FILE), { recursive: true })
  assert.throws(() => askEvidenceInvalidationEntries(runDir, plan), /not a regular file/)
  assert.deepEqual(readAskInvalidation(runDir), { kind: 'never' })
  fs.rmSync(path.join(runDir, ASK_INVALIDATED_FILE), { recursive: true, force: true })

  // Corrupt marker & invalid retired_call_ids fail closed as never
  writeFile(runDir, ASK_INVALIDATED_FILE, '{bad json')
  assert.deepEqual(readAskInvalidation(runDir), { kind: 'never' })
  writeFile(runDir, ASK_INVALIDATED_FILE, JSON.stringify({
    invalidated_at: new Date().toISOString(),
    session_id: 's1',
    max_seq: 3,
    iteration: 1,
    retired_call_ids: [42],
  }))
  assert.deepEqual(readAskInvalidation(runDir), { kind: 'never' })

  // Valid marker round-trips cleanly
  writeFile(runDir, ASK_INVALIDATED_FILE, JSON.stringify({
    invalidated_at: new Date().toISOString(),
    session_id: 'session-ask',
    max_seq: 3,
    iteration: 1,
    retired_call_ids: ['c-old'],
  }))
  const parsed = readAskInvalidation(runDir)
  assert.equal(parsed?.kind, 'at')

  // Verify ask evidence scan against a real v4 session log with user-question-reply & invalidation watermark
  const askHome = tempDir('bsim-ask-home-')
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = askHome
  try {
    const sessDir = path.join(askHome, 'sessions', 'bucket-1', 'session-ask')
    fs.mkdirSync(sessDir, { recursive: true })
    const nowMs = Date.now()
    const events = [
      { type: 'session', id: 'session-ask', formatVersion: 4, cwd: path.dirname(path.dirname(runDir)), createdAt: nowMs - 5000 },
      { type: 'assistant/message', seq: 1, time: nowMs - 4000, data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Ask?' }] } } },
      { type: 'tool/call', seq: 2, time: nowMs - 3000, data: { callId: 'c-old', name: 'ask_user_question', arguments: '{}' } },
      { type: 'user/message', seq: 4, time: nowMs + 1000, data: { source: { kind: 'user-question-reply', callId: 'c-new' }, answers: [{ question: 'q', answer: 'a' }] } },
      { type: 'user/message', seq: 5, time: nowMs + 2000, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Proceed' }] } },
    ]
    fs.writeFileSync(path.join(sessDir, 'session.v4.jsonl'), `${events.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
    mutateState(runDir, (s) => { s.session_id = 'session-ask' })
    const { verifyHumanDecisionProof } = await import('../../../packages/bizsim-pack/src/lib/ask-receipt.ts')
    const proof = verifyHumanDecisionProof(runDir, readState(runDir), { type: 'basis_authorize', callId: 'c-new' })
    assert.equal(proof.ok, false)
    const oldProof = verifyHumanDecisionProof(runDir, readState(runDir), { type: 'basis_authorize', callId: 'c-old' })
    assert.equal(oldProof.ok, false)
    // Exercise corrupt invalidation marker (`never`) path during proof scan
    writeFile(runDir, ASK_INVALIDATED_FILE, '{corrupt')
    const neverProof = verifyHumanDecisionProof(runDir, readState(runDir), { type: 'basis_authorize', callId: 'c-new' })
    assert.equal(neverProof.ok, false)
    // Exercise `since_rerun` watermark path
    writeFile(runDir, ASK_INVALIDATED_FILE, JSON.stringify({
      invalidated_at: new Date(nowMs - 1000).toISOString(),
      session_id: 'session-ask',
      iteration: 1,
    }))
    const sinceProof = verifyHumanDecisionProof(runDir, readState(runDir), { type: 'basis_authorize', callId: 'c-new' })
    assert.equal(sinceProof.ok, false)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})

test('scenario-render covers preflight errors, unrecoverable/delta formats, na reason, and cashflow summary checks', () => {
  const { runDir } = makeCase('scen')
  assert.equal(preflightScenarioProjection(runDir).ok, false)

  // Invalid fence inside SCENARIOS.md triggers GrammarError in findSection (preflight fails closed)
  writeFile(runDir, 'scenarios/SCENARIOS.md', '# Scenarios\n```unclosed\n')
  assert.throws(() => preflightScenarioProjection(runDir), /never closed/)

  writeFile(runDir, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Scenario Matrix\n| badcol |\n|---|\n')
  assert.equal(preflightScenarioProjection(runDir).ok, false)

  // Missing Derived Metrics & missing outputs column
  writeFile(runDir, 'scenarios/SCENARIOS.md', [
    '# Scenarios',
    '',
    '## Derived Metrics',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '',
    '## Scenario Matrix',
    '| scenario | outputs |',
    '|---|---|',
    '| base | pending |',
    '',
  ].join('\n'))
  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    derived: [],
    derived_not_applicable_reason: 'qualitative only',
    scenarios: [
      { id: 'base', outputs: { m1: null, m2: 10 }, deltas: { m2: 0 } },
      { id: 'up', outputs: { m2: 15 }, deltas: { m2: 5 } },
      { id: 'skip', uncomputed_reason: 'missing input' },
    ],
  }))
  const proj = projectScenarioTables(runDir)
  assert.equal(proj.ok, true)
  // Second run hits existing disclosure branch
  const proj2 = projectScenarioTables(runDir)
  assert.equal(proj2.ok, true)

  // Cashflow summary validation errors and payback_kind/cumulative_net_cash formatting
  const cf = makeCase('scen-cf', 'decision_review', 'multi-period-cashflow')
  writeFile(cf.runDir, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Scenario Matrix\n| note |\n|---|\n| hi |\n')
  assert.equal(preflightScenarioProjection(cf.runDir).ok, false)

  writeFile(cf.runDir, 'scenarios/SCENARIOS.md', '# Scenarios\n\n## Scenario Matrix\n| scenario | outputs |\n|---|---|\n| base | pending |\n')
  writeFile(cf.runDir, 'scenarios/timeseries.json', JSON.stringify({
    currency: 'USD',
    period_unit: 'month',
    strategies: [{
      id: 'base',
      computed: {
        summary: {
          min_cash: -10,
          cash_trough_period: 2,
          peak_funding_need: 10,
          ending_cash: 50,
          tco_total: 100,
          cumulative_net_cash: 25,
          payback_kind: 'unrecovered',
        },
      },
    }],
  }))
  const cfProj = projectScenarioTables(cf.runDir)
  assert.equal(cfProj.ok, true)

  // Cover payback_period and default payback=unrecovered
  writeFile(cf.runDir, 'scenarios/timeseries.json', JSON.stringify({
    currency: 'USD',
    period_unit: 'month',
    strategies: [
      { id: 'fast', computed: { summary: { min_cash: 0, cash_trough_period: 1, peak_funding_need: 0, ending_cash: 80, tco_total: 40, payback_period: 3 } } },
      { id: 'never', computed: { summary: { min_cash: -5, cash_trough_period: 2, peak_funding_need: 5, ending_cash: -5, tco_total: 50 } } },
    ],
  }))
  assert.equal(projectScenarioTables(cf.runDir).ok, true)

  // Missing finite summary number fails loudly
  writeFile(cf.runDir, 'scenarios/timeseries.json', JSON.stringify({
    currency: 'USD',
    period_unit: 'month',
    strategies: [{ id: 'base', computed: { summary: { min_cash: 'NaN' } } }],
  }))
  assert.equal(projectScenarioTables(cf.runDir).ok, false)
})

test('iteration-diff and brief-crosscheck cover basis add/remove/modify, timeseries metrics, and validation error branches', () => {
  const { runDir } = makeCase('diff')
  mutateState(runDir, (s) => { s.iteration = 1 })
  writeFile(runDir, 'history/iter-0/basis/basis.json', JSON.stringify({
    items: [
      { basis_id: 'B-01', value: 10, unit: 'USD', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-02', value: 20, unit: 'USD', status: 'usable', use_mode: 'direct' },
    ],
  }))
  writeFile(runDir, 'basis/basis.json', JSON.stringify({
    items: [
      { basis_id: 'B-01', value: 15, unit: 'USD', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-03', value: 30, unit: 'USD', status: 'conditional', use_mode: 'direct' },
    ],
  }))
  writeFile(runDir, 'history/iter-0/scenarios/timeseries.json', JSON.stringify({
    currency: 'USD',
    strategies: [{ id: 'base', computed: { summary: { ending_cash: 100 } } }],
  }))
  writeFile(runDir, 'scenarios/timeseries.json', JSON.stringify({
    currency: 'USD',
    strategies: [{ id: 'base', computed: { summary: { ending_cash: 150 } } }],
  }))
  const diff = computeIterationDiff(runDir, { from: 0 })
  assert.equal(diff.basis.available, true)
  assert.deepEqual(diff.basis.changes.map(c => c.change).sort(), ['added', 'modified', 'removed'])
  assert.ok(diff.metrics.some(m => m.id === 'base.ending_cash' && m.before === 100 && m.after === 150))
  const text = formatIterationDiffText(diff)
  assert.match(text, /B-01/)
  assert.match(text, /B-03/)

  // Missing before snapshot reports note
  mutateState(runDir, (s) => { s.iteration = 10 })
  const missingDiff = computeIterationDiff(runDir, { from: 9 })
  assert.equal(missingDiff.basis.available, false)
  assert.match(missingDiff.basis.note ?? '', /missing/)

  // brief-crosscheck: derived metrics, delta/scenario errors, and validation contradictions
  const state = readState(runDir)
  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    derived: [{ metric_id: 'm_rev', formula_ref: 'calc.revenue.v1', output: 50, unit: 'USD' }],
    scenarios: [
      { id: 'base', outputs: { m_rev: 50 }, deltas: { m_rev: 0 } },
      { id: 'up', outputs: { m_rev: 'NaN' }, deltas: { m_rev: 'NaN' } },
    ],
  }))
  writeFile(runDir, 'pev/a/iter-1/VALIDATE.md', '# Validate\n- validation_verdict: fail\n\n## Findings\n| finding_id | severity | required_action |\n|---|---|---|\n| F-01 | MAJOR | Check churn |\n')
  writeFile(runDir, 'pev/a/iter-1/DISPOSITION.md', '# Disposition\n\n## Disposition\n| finding_id | disposition |\n|---|---|\n| F-01 | defer |\n')
  const briefFixture: DecisionBrief = {
    schema: 'bizsim-brief/1',
    against: { dissent: [] },
    change: [
      { variable: 'x', formula_ref: 'calc.revenue.v1', effect_kind: 'delta', effect: 1, unit: 'USD' },
      { variable: 'y', metric_id: 'missing', effect_kind: 'value', effect: 1, unit: 'USD' },
      { variable: 'z', metric_id: 'm_rev', formula_ref: 'calc.wrong.v1', effect_kind: 'value', effect: 1, unit: 'USD' },
      { variable: 'w', metric_id: 'm_rev', scenario_id: 'up', effect_kind: 'delta', effect: 1, unit: 'USD' },
      { variable: 'v', metric_id: 'm_rev', scenario_id: 'up', effect_kind: 'value', effect: 1, unit: 'USD' },
    ],
    instrument: { validation: { assessment: 'pass', candidate: 'fail', conditions: [] } },
    provenance: { source_iteration: 0, source_basis_digest: null },
  }
  const cc = crossCheckBrief(runDir, briefFixture, state)
  assert.equal(cc.ok, false)
  assert.ok(cc.errors.length >= 4)

  // Also cover derivedCount === 0 and deferred finding severity/satisfied mismatch
  writeFile(runDir, 'scenarios/model.json', JSON.stringify({ derived: [], scenarios: [] }))
  const emptyDerivedCc = crossCheckBrief(runDir, {
    ...briefFixture,
    change: [{ variable: 'x', metric_id: 'm_rev', effect_kind: 'value', effect: 1, unit: 'USD' }],
    instrument: {
      validation: {
        assessment: 'fail',
        candidate: 'fail',
        conditions: [{ id: 'F-01', severity: 'minor', status: 'satisfied', text: 'bad' }],
      },
    },
  }, state)
  assert.equal(emptyDerivedCc.ok, false)
  assert.ok(emptyDerivedCc.errors.some(e => e.includes('no computed derived')))
  assert.ok(emptyDerivedCc.errors.some(e => e.includes('severity') || e.includes('satisfied')))

  // Missing deferred finding in conditions[] + valid pass mismatch
  const missingDeferredCc = crossCheckBrief(runDir, {
    ...briefFixture,
    change: [],
    instrument: {
      validation: {
        assessment: 'fail',
        candidate: 'fail',
        conditions: [],
      },
    },
  }, state)
  assert.equal(missingDeferredCc.ok, false)
  assert.ok(missingDeferredCc.errors.some(e => e.includes('missing from instrument.validation.conditions')))

  // ask-receipt: since_rerun watermark + user-question-reply + seq: null receipt + unreadable log
  const { root: askRoot, runDir: askRun } = makeCase('ask-extra')
  const askHome = path.join(askRoot, 'dsh-home')
  const askSess = path.join(askHome, 'sessions', 'bucket-1', 'session-ask-extra')
  fs.mkdirSync(askSess, { recursive: true })
  const t0 = Date.now() - 5000
  const askLog = [
    { type: 'session', id: 'session-ask-extra', formatVersion: 4, createdAt: t0, cwd: askRun, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'user/message', seq: 1, time: t0 + 100, data: { source: { kind: 'user-question-reply' }, callId: 'q1', answers: [{ id: 'a', value: 'yes' }] } },
    { type: 'user/message', seq: 2, time: t0 + 200, data: { content: 'follow up turn' } },
  ].map(o => JSON.stringify(o)).join('\n')
  fs.writeFileSync(path.join(askSess, 'session.v4.jsonl'), `${askLog}\n`, 'utf8')
  writeFile(askRun, ASK_INVALIDATED_FILE, `${JSON.stringify({
    invalidated_at: new Date(t0).toISOString(),
    session_id: 'session-ask-extra',
    max_seq: null,
    iteration: 1,
    retired_call_ids: [],
  })}\n`)
  writeFile(askRun, ASK_RECEIPT_FILE, `${JSON.stringify({
    schema: 1,
    session_id: 'session-ask-extra',
    call_id: 'q1',
    seq: null,
    answered_at: new Date(t0 + 500).toISOString(),
    answer_count: 1,
    question_count: 1,
  })}\n`)
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = askHome
  try {
    assert.equal(readAskInvalidation(askRun)?.kind, 'at')
    const plan = { sessionId: 'session-ask-extra', maxSeq: null, iteration: 2, retiredCallIds: ['q1'] }
    assert.ok(askEvidenceInvalidationEntries(askRun, plan).length === 1)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})
