import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../packages/bizsim-pack/src/lib/check.ts'
import { writeBrief } from '../../packages/bizsim-pack/src/lib/brief-render.ts'
import { validateBrief } from '../../packages/bizsim-pack/src/lib/brief-core.ts'
import { basisDigest, planDigest } from '../../packages/bizsim-pack/src/lib/digest.ts'
import { DECISION_OPTIONS, DECISION_PHASES } from '../../packages/bizsim-pack/src/lib/decisions.ts'
import { BASIS_SECTIONS, REQUIRED_COLUMNS as BASIS_REQUIRED_COLUMNS } from '../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { TABLES as PLAN_TABLES } from '../../packages/bizsim-pack/src/lib/gates/plan.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { mutateState, readState, writeCurrent } from '../../packages/bizsim-pack/src/lib/state.ts'
import { sampleBrief } from '../helpers/brief.ts'
import { confirmFrame, writeBasis, writeFrame, writeScenarios } from '../helpers/run.ts'
import { BP, ROOT } from '../helpers/paths.ts'

const TEMPLATE_ROOT = path.join(ROOT, 'packages/bizsim-pack/scaffold/templates/run')
const PRESETS_ROOT = path.join(ROOT, 'packages/bizsim-pack/presets')

function readTemplate(rel: string): string {
  const full = path.join(TEMPLATE_ROOT, rel)
  assert.ok(fs.existsSync(full), `shipped template missing: ${rel}`)
  return fs.readFileSync(full, 'utf8')
}

function readSkill(rel: string): string {
  const full = path.join(PRESETS_ROOT, rel)
  assert.ok(fs.existsSync(full), `shipped skill missing: ${rel}`)
  return fs.readFileSync(full, 'utf8')
}

function makeTempRun(runType: 'quick_review' | 'stress_test' | 'decision_review' = 'decision_review'): {
  root: string
  runDir: string
  digest: string
} {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tpl-conform-'))
  const runDir = path.join(root, 'runs', 'case-tpl')
  initRun({ runDir, bpPath: BP, runType })
  writeFrame(runDir)
  confirmFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  mutateState(runDir, (s) => {
    s.phase = 'basis'
    s.status = 'draft_by_agent'
    s.basis_digest = digest
  })
  appendDecision(runDir, {
    type: 'basis_authorize',
    option: 'approve',
    owner: 'operator',
    digest,
  })
  writeScenarios(runDir)
  mutateState(runDir, (s) => {
    s.phase = 'simulated'
    s.status = 'draft_by_agent'
    s.iteration = 1
    s.basis_digest = digest
  })
  writeCurrent(runDir)
  return { root, runDir, digest }
}

function writeDecisionsRegister(runDir: string, decId = 'DEC-001'): void {
  const content = [
    '# Assessment Decisions',
    '',
    '| d-id | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |',
    '|---|---|---|---|---|---|---|---|---|',
    `| D-001 | DACH pilot cash buffer requires external financing before launch | B-001 | SRC-1 | high | high | accepted | ${decId} | gate pilot spend on funding commitment |`,
    '',
  ].join('\n')
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISIONS.md'), content, 'utf8')
}

function instantiateAssessmentTemplate(digest: string): string {
  return readTemplate('assessment/ASSESSMENT.template.md')
    .replace('- source_iteration: <n>', '- source_iteration: 1')
    .replace('- source_basis_digest: <64-hex>', `- source_basis_digest: ${digest}`)
    .replace(
      '<Cite settled D-IDs (accepted/revised) and key Basis refs.>',
      'Hold DACH expansion until cash commitment clears B-001 threshold (D-001).',
    )
    .replace(
      '<State the H1 decision question and concrete options.>',
      'Choose review_route: finalize with current evidence or build candidate plans.',
    )
}

function instantiatePanelTemplates(runDir: string): void {
  const state = readState(runDir)
  const brief = readTemplate('panel/brief.template.md')
    .replace('<run_id>', state.run_id)
    .replace('<the decision question>', 'Should we fund the DACH pilot in Q3?')
    .replace('<B-001 and the one fact it pins>', 'B-001 starting cash is 600000 EUR')
    .replace('<S-1 base / upside / downside>', 'S-1 base, S-2 upside, S-3 downside')
    .replace('<the H1 question the panel informs>', 'Finalize now or evaluate candidate options')
    .replace('<budget, time, or policy that bounds the answer>', 'Runway must stay above 12 months')
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'panel/RUBRIC.md'), '# Panel Rubric\n\nScore each lens 1-5 on cash durability, execution feasibility, and evidence quality.\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), brief, 'utf8')

  const baseVerdict = JSON.parse(readTemplate('panel/verdict.template.json')) as { lens: string; [key: string]: unknown }
  const seats = [
    {
      ...baseVerdict,
      lens: 'cfo',
      verdict: 'conditional',
      confidence: 4,
      top_strengths: ['Unit margin supports pilot'],
      top_risks: ['Cash buffer falls below floor in downside'],
      must_answer: ['Can external credit line close before Q3?'],
      kill_criteria: ['Ending cash below 500k EUR'],
      basis_refs: ['B-001'],
      dissent_note: '',
    },
    {
      ...baseVerdict,
      lens: 'market',
      verdict: 'conditional',
      confidence: 3,
      top_strengths: ['Existing pipeline shows DACH pull'],
      top_risks: ['Pricing elasticity unverified'],
      must_answer: ['Will anchor customers sign annual prepay?'],
      kill_criteria: ['Win rate below 15%'],
      basis_refs: ['B-001'],
      dissent_note: '',
    },
    {
      ...baseVerdict,
      lens: 'ops',
      verdict: 'oppose',
      confidence: 4,
      top_strengths: ['Delivery playbook is repeatable domestically'],
      top_risks: ['Support staffing cannot absorb DACH ramp without churn'],
      must_answer: ['How will local onboarding be staffed in 90 days?'],
      kill_criteria: ['Churn exceeds 5%'],
      basis_refs: ['B-001'],
      dissent_note: 'Ops opposes immediate DACH launch until local support headcount is funded.',
    },
  ]
  for (const seat of seats) {
    fs.writeFileSync(
      path.join(runDir, 'panel/verdicts', `${seat.lens}.json`),
      `${JSON.stringify(seat, null, 2)}\n`,
      'utf8',
    )
  }

  const panelSummary = readTemplate('panel/PANEL.md')
    .replace('<TBD: what the panel agrees on>', 'Split view: CFO and Market are conditional while Ops opposes immediate launch.')
    .replace('<TBD: the disagreement, with the lens that holds it>', 'ops opposes immediate launch due to local onboarding capacity risk.')
    .replace('<TBD: conditions for proceeding, or none>', 'Secure external financing and staff local onboarding before launch.')
    .replace('<TBD: the questions still open>', 'Annual prepay conversion rate in DACH.')
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), panelSummary, 'utf8')
}

function instantiatePevATemplates(runDir: string, digest: string): string {
  const iterDir = path.join(runDir, 'pev/a/iter-1')
  fs.mkdirSync(iterDir, { recursive: true })
  const plan = readTemplate('pev/a/PLAN.template.md')
    .replace('# PEV PLAN — <lane> / iter-<n>', '# PEV PLAN — PEV-A / iter-1')
    .replace('- lane: `PEV-A` (assessment) | `PEV-C` (candidate)', '- lane: PEV-A')
    .replace('- validated_artifact: `<path>`', '- validated_artifact: assessment/ASSESSMENT.md')
    .replace('- source_iteration: <n>', '- source_iteration: 1')
    .replace('- source_basis_digest: <64-hex>', `- source_basis_digest: ${digest}`)
    .replace('| H-001 |  |  |  |', '| H-001 | Verify D-001 cites B-001 and SRC-1 | assessment/ASSESSMENT.md, assessment/DECISIONS.md | Settled D-001 matches B-001 |')
    .replace('- named artifact(s):', '- named artifact(s): assessment/ASSESSMENT.md')
  const exec = readTemplate('pev/a/EXECUTE.template.md')
    .replace('# PEV EXECUTE — <lane> / iter-<n>', '# PEV EXECUTE — PEV-A / iter-1')
    .replace('- executor:', '- executor: lead')
    .replace('| H-001 |  |  |', '| H-001 | pass | D-001 cites B-001 and SRC-1 |')
    .replace('- none | <deviation + why + landing>', '- none')
  const validate = readTemplate('pev/a/VALIDATE.template.md')
    .replace('# PEV VALIDATE — <lane> / iter-<n>', '# PEV VALIDATE — PEV-A / iter-1')
    .replace('- source_iteration: <n>', '- source_iteration: 1')
    .replace('- source_basis_digest: <64-hex>', `- source_basis_digest: ${digest}`)
    .replace('validation_verdict: fail', 'validation_verdict: pass')
    .replace('| H-001 |  |  |', '| H-001 | pass | Verified B-001 in basis/BASIS.md and D-001 in assessment/DECISIONS.md |')
    .replace('| F-001 | CRITICAL/MAJOR/MINOR |  |  |\n', '')
    .replace('- none | <what could not be checked + why>', '- none')
  const disposition = readTemplate('pev/a/DISPOSITION.template.md')
    .replace('# PEV DISPOSITION — <lane> / iter-<n>', '# PEV DISPOSITION — PEV-A / iter-1')
    .replace('| F-001 | accept / reject / defer |  |  |\n', '')
  fs.writeFileSync(path.join(iterDir, 'PLAN.md'), plan, 'utf8')
  fs.writeFileSync(path.join(iterDir, 'EXECUTE.md'), exec, 'utf8')
  fs.writeFileSync(path.join(iterDir, 'VALIDATE.md'), validate, 'utf8')
  fs.writeFileSync(path.join(iterDir, 'DISPOSITION.md'), disposition, 'utf8')
  return iterDir
}

function instantiateCandidateDraftTemplate(digest: string): string {
  return readTemplate('candidates/CANDIDATE.template.md')
    .replace('# Candidate <C-ID>', '# Candidate C1')
    .replace('- plan_level: sketch | draft | candidate', '- plan_level: draft')
    .replace('- source_iteration: <n>', '- source_iteration: 1')
    .replace('- source_basis_digest: <64-hex>', `- source_basis_digest: ${digest}`)
    .replace('| goal / decision question |  |  |', '| goal / decision question | Fund DACH pilot safely | D-001 |')
    .replace('| candidate path |  |  |', '| candidate path | Staged DACH pilot with credit line | D-001 |')
    .replace('| execution summary |  |  |', '| execution summary | Close credit line then hire onboarding lead | B-001 |')
    .replace('| human decisions needed |  |  |', '| human decisions needed | Approve credit-line condition | DEC-001 |')
    .replace('| next review / adoption route |  |  |', '| next review / adoption route | PEV-C then H2 disposition | D-001 |')
    .replace('| top workstreams |  |  |', '| top workstreams | Financing + onboarding hiring | D-001 |')
    .replace('| KPI / guardrails |  |  |', '| KPI / guardrails | Cash >= 500k EUR, churn < 5% | B-001 |')
    .replace(
      '| claim | linked D-ID / assumption | review status | evidence | plan effect | validation route |\n|---|---|---|---|---|---|',
      '| claim | linked D-ID / assumption | review status | evidence | plan effect | validation route |\n|---|---|---|---|---|---|\n| Credit line preserves cash floor | D-001 | accepted | basis/BASIS.md | Gate hiring spend | PEV-C H-001 |',
    )
    .replace(
      '| scenario | why this path fits | key assumption | trigger |\n|---|---|---|---|',
      '| scenario | why this path fits | key assumption | trigger |\n|---|---|---|---|\n| base | Caps downside burn | Credit line closes | Cash < 500k EUR |',
    )
    .replace(
      '| workstream | action / output | owner | dependency | start condition | completion condition |\n|---|---|---|---|---|---|',
      '| workstream | action / output | owner | dependency | start condition | completion condition |\n|---|---|---|---|---|---|\n| Financing | Sign facility term sheet | CFO | Board approval | H2 adopt | Signed facility |',
    )
    .replace(
      '| metric | role | baseline | target / decision rule | owner | cadence |\n|---|---|---|---|---|---|',
      '| metric | role | baseline | target / decision rule | owner | cadence |\n|---|---|---|---|---|---|\n| Ending cash | guardrail | 600k EUR | >= 500k EUR | CFO | monthly |',
    )
    .replace(
      '| risk | trigger | early signal | owner | response | linked D-ID |\n|---|---|---|---|---|---|',
      '| risk | trigger | early signal | owner | response | linked D-ID |\n|---|---|---|---|---|---|\n| Churn spike | Churn > 5% | Ticket backlog > 48h | Ops | Pause DACH ramp | D-001 |',
    )
}

function instantiatePevCTemplates(runDir: string, pDigest: string): string {
  const iterDir = path.join(runDir, 'candidates/C1/pev/c/iter-1')
  fs.mkdirSync(iterDir, { recursive: true })
  const plan = readTemplate('candidates/PEV-C/PLAN.template.md')
    .replace('# PEV-C PLAN — <candidate-id> / iter-<n>', '# PEV-C PLAN — C1 / iter-1')
    .replace('- source_iteration: <n>', '- source_iteration: 1')
    .replace('- plan_digest: <64-hex>', `- plan_digest: ${pDigest}`)
    .replace('- comparison_round: <n>', '- comparison_round: 1')
    .replace('- candidate:', '- candidate: C1')
    .replace('- decision question:', '- decision question: Should we fund the DACH pilot?')
    .replace('- plan artifact:', '- plan artifact: candidates/C1/PLAN.md')
    .replace('- basis digest:', `- basis digest: ${basisDigest(runDir)}`)
    .replace('| H-001 |  |  |  |', '| H-001 | Cash guardrail matches B-001 | basis/BASIS.md | Guardrail >= 500k EUR |')
    .replace('| H-001 |  |  |  |', '| H-001 | Verify C1 guardrail aligns with B-001 | candidates/C1/PLAN.md, basis/BASIS.md | Guardrail cites B-001 |')
    .replace('- current round:', '- current round: 1')
  const exec = readTemplate('candidates/PEV-C/EXECUTE.template.md')
    .replace('# PEV-C EXECUTE — <candidate-id> / iter-<n>', '# PEV-C EXECUTE — C1 / iter-1')
    .replace('- plan:', '- plan: candidates/C1/pev/c/iter-1/PLAN.md')
    .replace('- basis:', '- basis: basis/BASIS.md')
    .replace('- scenarios:', '- scenarios: scenarios/SCENARIOS.md')
    .replace('- candidate:', '- candidate: candidates/C1/PLAN.md')
    .replace('| check | command / method | result |\n|---|---|---|', '| check | command / method | result |\n|---|---|---|\n| H-001 | cross-check B-001 | pass |')
    .replace('\n-\n', '\n- All candidate hooks passed.\n')
  const validate = readTemplate('candidates/PEV-C/VALIDATE.template.md')
    .replace('# PEV-C VALIDATE — <candidate-id> / iter-<n>', '# PEV-C VALIDATE — C1 / iter-1')
    .replace('- source_iteration: <n>', '- source_iteration: 1')
    .replace('- plan_digest: <64-hex>', `- plan_digest: ${pDigest}`)
    .replace('- comparison_round: <n>', '- comparison_round: 1')
    .replace('- source_set: candidates/<candidate-id>/PLAN.md, pev/c/iter-<n>/PLAN.md', '- source_set: candidates/C1/PLAN.md, candidates/C1/pev/c/iter-1/PLAN.md')
    .replace('validation_verdict: pass | fail', 'validation_verdict: pass')
    .replace('| H-001 |  |  |', '| H-001 | pass | Verified guardrail in candidates/C1/PLAN.md against B-001 |')
    .replace('## Uncovered\n-', '## Uncovered\n- none')
  const disposition = readTemplate('candidates/PEV-C/DISPOSITION.template.md')
    .replace('# PEV-C DISPOSITION — <candidate-id> / iter-<n>', '# PEV-C DISPOSITION — C1 / iter-1')
    .replace('- validator verdict:', '- validator verdict: pass')
    .replace('- repair budget used:', '- repair budget used: 0/2')
    .replace('## Adoption Conditions\n1.', '## Adoption Conditions\n1. Close credit facility before hiring.')
  fs.writeFileSync(path.join(iterDir, 'PLAN.md'), plan, 'utf8')
  fs.writeFileSync(path.join(iterDir, 'EXECUTE.md'), exec, 'utf8')
  fs.writeFileSync(path.join(iterDir, 'VALIDATE.md'), validate, 'utf8')
  fs.writeFileSync(path.join(iterDir, 'DISPOSITION.md'), disposition, 'utf8')
  return iterDir
}

function instantiateFinalTemplate(h2DecId: string): string {
  return readTemplate('deliverables/FINAL.template.md')
    .replace('- outcome_kind: adopted | revised | alternative | rejected', '- outcome_kind: adopted')
    .replace('## Decision question\n', '## Decision question\n\nShould we fund the DACH pilot in Q3? (B-001)\n')
    .replace('## BP basis and fragile assumptions\n', '## BP basis and fragile assumptions\n\nStarting cash is 600000 EUR (B-001, `basis/BASIS.md`).\n')
    .replace('## Scenario table\n', '## Scenario table\n\nBase, upside, and downside scenarios evaluated (`scenarios/SCENARIOS.md`).\n')
    .replace('## Key judgments\n', '## Key judgments\n\nHold launch until credit facility closes (D-001).\n')
    .replace('## Expert panel\n', '## Expert panel\n\nCFO and Market conditional; Ops opposes immediate launch (`panel/PANEL.md`).\n')
    .replace('## Red team\n', '## Red team\n\nChurn above 5% triggers pause (`assessment/ASSESSMENT.md`).\n')
    .replace('## Risks and triggers\n', '## Risks and triggers\n\nPause spend if cash drops below 500k EUR (B-001).\n')
    .replace('## 90-day actions\n', '## 90-day actions\n\n1. Close credit facility.\n2. Staff onboarding.\n')
    .replace(
      '| claim | basis | judgment | decision | evidence |\n|---|---|---|---|---|',
      `| claim | basis | judgment | decision | evidence |\n|---|---|---|---|---|\n| Gate DACH launch on credit facility | B-001 | D-001 | ${h2DecId} | SRC-1, basis/BASIS.md |`,
    )
    .replace('## Human decision record\n', `## Human decision record\n\nAdopted under ${h2DecId} after reviewing assessment and panel.\n`)
    .replace('## Open gaps\n', '## Open gaps\n\nDACH annual prepay willingness to pay (owner: analyst, route: interviews).\n')
}

test('shipped ASSESSMENT, panel, PEV-A, CANDIDATE, PEV-C, and FINAL templates pass real runGate(...) and fail when required structure is removed', () => {
  const { root, runDir, digest } = makeTempRun('decision_review')
  try {
    // 1. ASSESSMENT.template.md + assessment/DECISIONS.md + DECISION.json -> assessment + brief gates
    writeDecisionsRegister(runDir, 'DEC-001')
    fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), instantiateAssessmentTemplate(digest), 'utf8')
    fs.writeFileSync(
      path.join(runDir, 'assessment/DECISION.json'),
      `${JSON.stringify(sampleBrief(runDir), null, 2)}\n`,
      'utf8',
    )
    writeBrief(runDir)
    const assessmentPass = runGate(runDir, 'assessment')
    assert.equal(assessmentPass.ok, true, `ASSESSMENT.template.md failed real assessment gate: ${assessmentPass.errors.join('; ')}`)
    const briefPass = runGate(runDir, 'brief')
    assert.equal(briefPass.ok, true, `ASSESSMENT.template.md brief region failed real brief gate: ${briefPass.errors.join('; ')}`)

    // Negative control: removing required ## Core conclusion fails real assessment gate
    const brokenAssessment = fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8')
      .replace(/## Core conclusion[\s\S]*?(?=## Human decisions needed)/, '')
    fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), brokenAssessment, 'utf8')
    assert.equal(runGate(runDir, 'assessment').ok, false, 'deleting ## Core conclusion must fail assessment gate')
    // Restore valid assessment
    fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), instantiateAssessmentTemplate(digest), 'utf8')
    writeBrief(runDir)

    // 2. panel/brief.template.md + panel/verdict.template.json + panel/PANEL.md -> panel gate
    instantiatePanelTemplates(runDir)
    const panelPass = runGate(runDir, 'panel')
    assert.equal(panelPass.ok, true, `panel templates failed real panel gate: ${panelPass.errors.join('; ')}`)

    // Negative control: unfilled verdict.template.json arrays fail real panel gate
    const rawVerdict = readTemplate('panel/verdict.template.json')
    const cfoBackup = fs.readFileSync(path.join(runDir, 'panel/verdicts/cfo.json'), 'utf8')
    fs.writeFileSync(path.join(runDir, 'panel/verdicts/cfo.json'), rawVerdict, 'utf8')
    assert.equal(runGate(runDir, 'panel').ok, false, 'unfilled verdict.template.json must fail panel gate')
    fs.writeFileSync(path.join(runDir, 'panel/verdicts/cfo.json'), cfoBackup, 'utf8')

    // 3. pev/a/*.template.md -> pev gate
    const pevADir = instantiatePevATemplates(runDir, digest)
    const pevAPass = runGate(runDir, 'pev')
    assert.equal(pevAPass.ok, true, `pev/a templates failed real pev gate: ${pevAPass.errors.join('; ')}`)

    // Negative control: deleting ## Hook results fails real pev gate
    const pevAValidatePath = path.join(pevADir, 'VALIDATE.md')
    const pevAValidateBackup = fs.readFileSync(pevAValidatePath, 'utf8')
    fs.writeFileSync(
      pevAValidatePath,
      pevAValidateBackup.replace(/## Hook results[\s\S]*?(?=## Findings)/, ''),
      'utf8',
    )
    assert.equal(runGate(runDir, 'pev').ok, false, 'deleting ## Hook results from PEV-A VALIDATE.md must fail pev gate')
    fs.writeFileSync(pevAValidatePath, pevAValidateBackup, 'utf8')

    // 4. candidates/CANDIDATE.template.md -> plan gate & candidates/PEV-C/*.template.md -> pev gate
    mutateState(runDir, (s) => {
      s.phase = 'reviewed'
      s.status = 'human_review_needed'
    })
    writeCurrent(runDir)
    appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'operator' })
    fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true })
    const candPlanPath = path.join(runDir, 'candidates/C1/PLAN.md')
    fs.writeFileSync(candPlanPath, instantiateCandidateDraftTemplate(digest), 'utf8')
    appendDecision(runDir, { type: 'candidate_selection', option: 'select', candidates: 'C1', owner: 'operator' })
    const planPass = runGate(runDir, 'plan')
    assert.equal(planPass.ok, true, `CANDIDATE.template.md failed real plan gate: ${planPass.errors.join('; ')}`)

    // Negative control: removing required ## Workstreams table fails real plan gate
    const candPlanBackup = fs.readFileSync(candPlanPath, 'utf8')
    fs.writeFileSync(candPlanPath, candPlanBackup.replace(/## Workstreams[\s\S]*?(?=## KPI And Guardrails)/, ''), 'utf8')
    assert.equal(runGate(runDir, 'plan').ok, false, 'deleting ## Workstreams from draft PLAN.md must fail plan gate')
    fs.writeFileSync(candPlanPath, candPlanBackup, 'utf8')

    // PEV-C templates -> real pev gate at candidates phase
    const pDigest = planDigest(runDir, 'C1')
    const pevCDir = instantiatePevCTemplates(runDir, pDigest)
    mutateState(runDir, (s) => {
      s.phase = 'candidates'
      s.status = 'draft_by_agent'
    })
    writeCurrent(runDir)
    const pevCPass = runGate(runDir, 'pev')
    assert.equal(pevCPass.ok, true, `candidates/PEV-C templates failed real pev gate: ${pevCPass.errors.join('; ')}`)

    // Negative control (BUG-497/544): non-enum prose in Hook Results result cell fails real pev gate
    const pevCValidatePath = path.join(pevCDir, 'VALIDATE.md')
    const pevCValidateBackup = fs.readFileSync(pevCValidatePath, 'utf8')
    fs.writeFileSync(pevCValidatePath, pevCValidateBackup.replace('| H-001 | pass |', '| H-001 | looks good |'), 'utf8')
    assert.equal(runGate(runDir, 'pev').ok, false, 'non-enum Hook Results value must fail pev gate')
    fs.writeFileSync(pevCValidatePath, pevCValidateBackup, 'utf8')

    // 5. deliverables/FINAL.template.md -> real final + structure gates at validated
    mutateState(runDir, (s) => {
      s.phase = 'validated'
      s.status = 'human_review_needed'
    })
    const h2 = appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', candidate: 'C1', owner: 'operator' })
    writeCurrent(runDir)
    fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
    const finalPath = path.join(runDir, 'deliverables/FINAL.md')
    fs.writeFileSync(finalPath, instantiateFinalTemplate(h2), 'utf8')
    writeBrief(runDir)
    const finalPass = runGate(runDir, 'final')
    assert.equal(finalPass.ok, true, `FINAL.template.md failed real final gate: ${finalPass.errors.join('; ')}`)
    const structurePass = runGate(runDir, 'structure')
    assert.equal(structurePass.ok, true, `template-instantiated run failed real structure gate: ${structurePass.errors.join('; ')}`)

    // Negative control: removing required Evidence map column fails real final gate
    const finalBackup = fs.readFileSync(finalPath, 'utf8')
    fs.writeFileSync(finalPath, finalBackup.replace('| claim | basis | judgment | decision | evidence |', '| claim | basis | judgment | evidence |'), 'utf8')
    assert.equal(runGate(runDir, 'final').ok, false, 'removing decision column from FINAL Evidence map must fail final gate')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

type RunType = 'quick_review' | 'stress_test' | 'decision_review'

const DECISION_TEMPLATE = 'assessment/DECISION.template.json'
const RUN_TYPES: readonly RunType[] = ['quick_review', 'stress_test', 'decision_review']

/** Every `<a|b|c>` placeholder in the template, as a dotted path (array indexes are numeric segments). */
function enumPlaceholders(value: unknown, prefix = '', out: string[] = []): string[] {
  if (typeof value === 'string') {
    if (/^<[^<>]*\|[^<>]*>$/.test(value)) out.push(prefix)
    return out
  }
  if (Array.isArray(value)) {
    value.forEach((item: unknown, index: number) => { enumPlaceholders(item, `${prefix}.${index}`, out) })
    return out
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) enumPlaceholders(nested, prefix ? `${prefix}.${key}` : key, out)
  }
  return out
}

/** The values an enum placeholder teaches: the alternatives before any `;` hint. */
function taughtValues(template: Record<string, unknown>, field: string): Set<string> {
  const placeholder = String(templateSlot(template, field).holder[templateSlot(template, field).key])
  return new Set((placeholder.slice(1, -1).split(';')[0] ?? '').split('|').map(value => value.trim()))
}

/**
 * Fill every `<...>` placeholder of the shipped template with a value the gate accepts, taking the first
 * alternative of an enum list so the instance is valid for the strictest run type. Nothing here encodes
 * the gate's rules: `validateBrief` is the authority.
 */
interface TemplateSlot {
  holder: Record<string, unknown>
  key: string | number
}

function fillDecisionTemplate(
  template: unknown,
  ctx: { state: { iteration: number; basis_digest: string | null }; decisions: string[] },
): unknown {
  const one = (raw: string): unknown => {
    if (!/^<.*>$/.test(raw)) return raw
    const body = (raw.slice(1, -1).split(';')[0] ?? '').trim()
    if (body === 'DEC-*') return ctx.decisions
    if (body.includes('|')) return (body.split('|')[0] ?? '').trim()
    switch (body) {
      case 'integer': return ctx.state.iteration
      case '64-hex or null': return ctx.state.basis_digest
      case 'ISO instant': return '2026-01-01T00:00:00Z'
      case 'number': return 3
      case 'boolean': return false
      case 'optional: registered formula id': return 'calc.runway.v1'
      case 'optional: B-*': return 'B-001'
      case 'optional: metric_id': return 'M1'
      case 'optional: scenario id': return 'base'
      case 'optional: strategy id': return ''
      default: return 'sample'
    }
  }
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') return one(value)
    if (Array.isArray(value)) {
      // a one-row `["<DEC-*>"]` stands for the whole confirmed set
      const only: unknown = value[0]
      if (value.length === 1 && typeof only === 'string' && /^<DEC-\*>$/.test(only)) return ctx.decisions
      return value.map(item => walk(item))
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]))
    }
    return value
  }
  return walk(template)
}

function templateSlot(root: Record<string, unknown>, dotted: string): TemplateSlot {
  const parts = dotted.split('.')
  const key = parts.pop() ?? ''
  let holder: Record<string, unknown> = root
  for (const part of parts) holder = holder[part] as Record<string, unknown>
  return { holder, key: /^\d+$/.test(key) ? Number(key) : key }
}

test('the shipped DECISION template instantiates into a brief every run type accepts and its enum lists match the gate\'s own messages', () => {
  const templatePath = path.join(TEMPLATE_ROOT, DECISION_TEMPLATE)
  assert.ok(fs.existsSync(templatePath), `${DECISION_TEMPLATE} must ship: the brief gate has no schema instance for the Lead to copy`)
  const rawText = fs.readFileSync(templatePath, 'utf8')
  const template = JSON.parse(rawText) as Record<string, unknown>

  const { root, runDir, digest } = makeTempRun('decision_review')
  try {
    const state = readState(runDir)
    const decisions = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8').match(/DEC-\d+/g) ?? []
    assert.ok(decisions.length > 0, 'the temp run must carry confirmed ledger decisions')
    const ctx = { state: { iteration: state.iteration, basis_digest: state.basis_digest ?? null }, decisions }
    const filled = fillDecisionTemplate(template, ctx) as Record<string, unknown>

    // 1. Unfilled, the template is refused as a placeholder copy — for every run type.
    for (const runType of RUN_TYPES) {
      const raw = validateBrief(template, { runType, state })
      assert.equal(raw.errors.length > 0, true, `${runType}: an unfilled DECISION template must not pass the brief gate`)
      assert.ok(raw.errors.some(error => /placeholder value/.test(error)), `${runType}: the unfilled template must be refused as placeholders`)
    }

    // 2. Filled, it is a complete instance of the gate — for every run type, against the run's own state.
    for (const runType of RUN_TYPES) {
      const result = validateBrief(filled, { runType, state })
      assert.deepEqual(result.errors, [], `${runType}: the filled DECISION template must satisfy every rule the brief gate enforces`)
    }

    // 3. Every enum list the template teaches is checked against the single owner of that field:
    //    checkpoint options against DECISION_OPTIONS, gate enums against the gate's own message.
    const enumFields = enumPlaceholders(template)
    const isCheckpointOption = (field: string): boolean => /^ask\.options\.\d+\.protocol_option$/.test(field)
    const checkpointOwned = enumFields.filter(isCheckpointOption)
    assert.ok(checkpointOwned.length >= 2, 'the template must teach the protocol option of at least two ask options')
    for (const field of checkpointOwned) {
      // The brief is first written before the reviewed advance, while the route choice is the pending checkpoint.
      assert.deepEqual(
        taughtValues(template, field),
        new Set(DECISION_OPTIONS.review_route ?? []),
        `${field}: the template must list the review_route options, the checkpoint pending when the brief is first written`,
      )
    }
    const gateOwned = enumFields.filter(field => !isCheckpointOption(field) && field !== 'instrument.validation.conditions.0.status')
    for (const field of gateOwned) {
      const probe = structuredClone(filled)
      const slot = templateSlot(probe, field)
      slot.holder[slot.key] = '__not_a_value__'
      const gateField = field.replace(/\.(\d+)\./g, '[$1].')
      const message = validateBrief(probe, { runType: 'decision_review', state }).errors
        .find(error => error.startsWith(`${gateField}: must be `))
      assert.ok(message, `${field}: an invalid value must make the gate print the allowed values`)
      const allowed = new Set(message.slice(`${gateField}: must be `.length).split('|').map(value => value.trim()))
      assert.deepEqual(taughtValues(template, field), allowed, `${field}: the template's enum list drifted from the gate's own message`)
    }

    // 3b. Every condition a hint names is a real gate rule: break it and the gate names that field.
    type Json = Record<string, unknown>
    const row = (list: unknown, index: number): Json => (list as Json[])[index] as Json
    const conditions: Array<[string, (brief: Json) => void, RegExp]> = [
      ['a no_go needs a reopen trigger', (brief) => { (brief.call as Json).recommendation = 'no_go'; delete (brief.call as Json).trigger }, /^call\.trigger:/],
      ['a declared criterion or risk posture is needed outside quick_review', (brief) => { (brief.criteria as Json).used = []; delete (brief.criteria as Json).risk_posture }, /^criteria\.used:/],
      ['a not_computed row needs a reason', (brief) => { const change = row(brief.change, 0); change.not_computed = true; change.reason = '' }, /^change\[0\]\.reason:/],
      ['not_declared reversibility is refused outside quick_review', (brief) => { (brief.call as Json).reversibility = 'not_declared' }, /^call\.reversibility:/],
      ['a not_verified crux needs an owner or a route', (brief) => { const crux = row(brief.crux, 0); crux.status = 'not_verified'; delete crux.owner; delete crux.route }, /^crux\[0\]\.owner:/],
    ]
    for (const [claim, mutate, expected] of conditions) {
      const probe = structuredClone(filled)
      mutate(probe)
      assert.ok(
        validateBrief(probe, { runType: 'decision_review', state }).errors.some(error => expected.test(error)),
        `the template hint "${claim}" must name a real gate rule`,
      )
    }

    // 4. Through the real gate: the instantiated template plus the ASSESSMENT template pass `brief`; the raw copy fails.
    writeDecisionsRegister(runDir, 'DEC-001')
    const gateBrief = structuredClone(filled)
    const firstChange = (gateBrief.change as Array<Record<string, unknown>>)[0]!
    firstChange.effect_kind = 'duration'
    firstChange.effect = 1
    firstChange.source = 'B-001'
    firstChange.current = 120
    fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), instantiateAssessmentTemplate(digest), 'utf8')
    fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), `${JSON.stringify(gateBrief, null, 2)}\n`, 'utf8')
    const rendered = writeBrief(runDir)
    const renderProblem = rendered.ok ? '' : rendered.errors.join('; ')
    assert.equal(rendered.ok, true, `the instantiated DECISION template must render: ${renderProblem}`)
    const briefPass = runGate(runDir, 'brief')
    assert.equal(briefPass.ok, true, `the instantiated DECISION template failed the real brief gate: ${briefPass.errors.join('; ')}`)
    fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), rawText, 'utf8')
    const rawGate = runGate(runDir, 'brief')
    assert.equal(rawGate.ok, false, 'an unfilled copy of DECISION.template.json must fail the real brief gate')
    assert.ok(rawGate.errors.some(error => /placeholder value/.test(error)), 'the real gate must refuse the unfilled template as placeholders')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('shipped Lead and Validator SKILL.md files align required columns, paths, and phase order with real gate contracts', () => {
  const synthTemplateSkill = readSkill('lead/skills/synthesize/SKILL.md')
  assert.ok(synthTemplateSkill.includes('assessment/DECISION.template.json'), 'synthesize/SKILL.md must point the Lead at the shipped DECISION template')
  // 1. basis/SKILL.md vs gates/basis.mjs REQUIRED_COLUMNS, BASIS_SECTIONS, and advance-before-authorize order
  const basisSkill = readSkill('lead/skills/basis/SKILL.md')
  for (const col of BASIS_REQUIRED_COLUMNS) {
    assert.ok(basisSkill.includes(col), `basis/SKILL.md missing required basis column: ${col}`)
  }
  for (const heading of BASIS_SECTIONS) {
    assert.ok(basisSkill.includes(`## ${heading}`), `basis/SKILL.md missing required heading: ## ${heading}`)
  }
  assert.ok(basisSkill.includes('frame_ref'), 'basis/SKILL.md must document frame_ref')
  const advBasisIdx = basisSkill.indexOf('--to basis')
  const authBasisIdx = basisSkill.indexOf('--type basis_authorize')
  assert.ok(advBasisIdx >= 0 && authBasisIdx > advBasisIdx, 'basis/SKILL.md must instruct advancing --to basis before recording basis_authorize')

  // 2. synthesize/SKILL.md vs gates/assessment.mjs register columns & DECISION_OPTIONS.review_route
  const synthSkill = readSkill('lead/skills/synthesize/SKILL.md')
  for (const col of ['d-id', 'claim / judgment', 'basis_refs', 'evidence_refs', 'confidence', 'impact', 'status', 'reviewer', 'plan_effect']) {
    assert.ok(synthSkill.includes(col), `synthesize/SKILL.md missing assessment/DECISIONS.md column: ${col}`)
  }
  for (const opt of DECISION_OPTIONS.review_route ?? []) {
    assert.ok(synthSkill.includes(opt), `synthesize/SKILL.md missing review_route option: ${opt}`)
  }
  assert.ok(synthSkill.includes('assessment/ASSESSMENT.template.md'), 'synthesize/SKILL.md must reference assessment/ASSESSMENT.template.md')
  assert.ok(synthSkill.includes('assessment/DECISION.json'), 'synthesize/SKILL.md must reference assessment/DECISION.json')

  // 3. candidate/SKILL.md vs gates/plan.mjs TABLES & phase order
  const candSkill = readSkill('lead/skills/candidate/SKILL.md')
  for (const heading of Object.keys(PLAN_TABLES)) {
    assert.ok(candSkill.includes(heading), `candidate/SKILL.md missing gates/plan.mjs table heading: ${heading}`)
  }
  assert.ok(candSkill.includes('Objective And Boundary'), 'candidate/SKILL.md missing candidate-level Objective And Boundary section')
  const selectAtReviewedIdx = candSkill.indexOf('--type candidate_selection --option select')
  const advCandidatesIdx = candSkill.indexOf('--to candidates')
  assert.ok(
    selectAtReviewedIdx >= 0 && advCandidatesIdx > selectAtReviewedIdx,
    'candidate/SKILL.md must instruct recording candidate_selection before advancing --to candidates',
  )
  assert.ok(candSkill.includes('plan_digest') && candSkill.includes('comparison_round'), 'candidate/SKILL.md must name plan_digest and comparison_round')

  // 4. deliver/SKILL.md vs DECISION_OPTIONS.candidate_disposition, DECISION_PHASES, and FINAL Evidence map columns
  const deliverSkill = readSkill('lead/skills/deliver/SKILL.md')
  for (const opt of DECISION_OPTIONS.candidate_disposition ?? []) {
    assert.ok(deliverSkill.includes(opt), `deliver/SKILL.md missing candidate_disposition option: ${opt}`)
  }
  for (const phase of DECISION_PHASES.candidate_disposition ?? []) {
    assert.ok(deliverSkill.includes(phase), `deliver/SKILL.md missing candidate_disposition phase: ${phase}`)
  }
  assert.ok(
    deliverSkill.includes('claim | basis | judgment | decision | evidence'),
    'deliver/SKILL.md must match exact FINAL Evidence map column order',
  )
  const presentIdx = deliverSkill.indexOf('Call `present`')
  const publishIdx = deliverSkill.indexOf('bsim publish')
  assert.ok(presentIdx >= 0 && publishIdx > presentIdx, 'deliver/SKILL.md must instruct Call `present` before bsim publish')

  // 5. validator/skills/pev-validate/SKILL.md vs gates/pev.mjs strict headers & Hook results / Findings tables
  const pevSkill = readSkill('validator/skills/pev-validate/SKILL.md')
  for (const token of ['## Hook results', '## Findings', 'finding_id', 'severity', 'basis_refs', 'required_action', 'source_iteration', 'source_basis_digest', 'plan_digest', 'comparison_round', 'source_set', 'EXECUTE.md']) {
    assert.ok(pevSkill.includes(token), `pev-validate/SKILL.md missing required PEV contract token: ${token}`)
  }
  assert.match(pevSkill, /`pass` or `fail`/, 'pev-validate/SKILL.md must require strict pass or fail Hook results')
})
