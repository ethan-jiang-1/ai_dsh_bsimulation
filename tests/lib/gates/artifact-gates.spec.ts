import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { readRegion } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { appendDecision, appendFeedback, decisionRows, pendingBlockRequest } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { briefDigest } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { checkAuthorize } from '../../../packages/bizsim-pack/src/lib/gates/authorize.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { checkFinal, V9_FINAL_SECTIONS } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { checkFrame } from '../../../packages/bizsim-pack/src/lib/gates/frame.ts'
import { checkReview } from '../../../packages/bizsim-pack/src/lib/gates/review.ts'
import { writePanelBrief, writePanelTally } from '../../../packages/bizsim-pack/src/lib/panel-render.ts'
import { scaffoldAssessment } from '../../../packages/bizsim-pack/src/lib/scaffold.ts'
import { renderDecisionPack } from '../../../packages/bizsim-pack/src/lib/pack.ts'
import { confirmFrame, decisionReviewedViaCli, defaultBasisRow, reviewedViaCli, runCliInProcess, syncEvidenceHeaders, writeAssessment, writeBasis, writeCandidate, writeFinal, writeFrame, writePanel as writeDefaultPanel, writePevLane, writeScenarios } from '../../helpers/run.ts'
import { BP, at } from '../../helpers/paths.ts'
import { ensureBrief, sampleBrief, writeBriefFile } from '../../helpers/brief.ts'
import { caseFiles } from '../../../packages/bizsim-pack/src/lib/read.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

interface BasisJson {
  items: Array<{ materiality?: string; status?: string; route_or_revisit?: string; role?: string; [key: string]: unknown }>
}

const bp = BP
const FINAL_SECTIONS = V9_FINAL_SECTIONS.filter(section => section !== 'Open gaps')

function freshRun({ type = 'quick_review' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-artifact-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: type })
  return runDir
}

/** H2 is only legal at the review route; seed the row there with the brief it needs. */
function seedDisposition(runDir: string) {
  mutateState(runDir, (state) => {
    state.phase = 'reviewed'
  })
  // A current-schema case at reviewed owns a brief; adopt verifies its guards.
  if (!fs.existsSync(path.join(runDir, 'assessment/DECISION.json'))) ensureBrief(runDir)
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
}

function writtenVerdict(overrides = {}) {
  return {
    verdict: 'conditional',
    confidence: 3,
    top_strengths: ['strength'],
    top_risks: ['risk'],
    must_answer: ['question'],
    kill_criteria: ['kill'],
    basis_refs: ['B-001'],
    ...overrides,
  }
}

interface PanelVerdictInput {
  verdict: string
  confidence: number
  top_strengths: string[]
  top_risks: string[]
  must_answer: string[]
  kill_criteria: string[]
  basis_refs: string[]
}

function writePanel(runDir: string, verdicts: PanelVerdictInput[]) {
  if (!fs.existsSync(path.join(runDir, 'basis/basis.json'))) {
    fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
      schema: 1,
      items: [{ basis_id: 'B-001', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', value: '120', unit: 'seats', time_scope: 'annual', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'high', frame_ref: '', route_or_revisit: '' }],
    }, null, 2), 'utf8')
  }
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'panel/RUBRIC.md'), '# Panel rubric\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n\nConsensus: conditional.\nDissent: ops.\nConditions: pilot below 10% churn.\nUnanswered: who owns renewal?\n', 'utf8');
  ['cfo', 'cmo', 'ops'].forEach((lens, index) => {
    fs.writeFileSync(path.join(runDir, `panel/verdicts/${lens}.json`), JSON.stringify({ lens, ...verdicts[index] }), 'utf8')
  })
}

/** Overwrite the scaffold brief with a filled one (the template's own fields). */
function writeFilledBrief(runDir: string) {
  fs.writeFileSync(
    path.join(runDir, 'panel/brief.md'),
    [
      '# Panel brief (frozen)',
      '',
      `- Run: ${(JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState).run_id}`,
      '- Decision question: price the second year?',
      '- Basis summary (B-* refs): B-001 seats at 120',
      '- Scenario table (S-* refs): base, upside',
      '- Red-team summary: churn understated',
      '- Questions for every panelist: what kills this?',
      '- Lens: cfo / cmo / ops',
      '- Allowed files: BASIS.md, SCENARIOS.md',
      '- Output path: `panel/verdicts/<lens>.json`',
      '',
    ].join('\n'),
    'utf8',
  )
}

test('final gate requires the open gaps section', () => {
  const runDir = freshRun()
  seedDisposition(runDir)

  writeBasis(runDir)
  writeFinal(runDir, { sections: FINAL_SECTIONS })
  const missing = runGate(runDir, 'final')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /Open gaps/)

  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  const complete = runGate(runDir, 'final')
  assert.equal(complete.ok, true, complete.errors.join('; '))
})

test('panel gate requires top strengths and must-answer questions', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  assert.equal(runGate(runDir, 'panel').ok, true)

  writePanel(runDir, [writtenVerdict(), writtenVerdict({ top_strengths: undefined }), writtenVerdict()])
  const missingStrength = runGate(runDir, 'panel')
  assert.equal(missingStrength.ok, false)
  assert.match(missingStrength.errors.join('; '), /top_strengths/)

  writePanel(runDir, [writtenVerdict({ must_answer: undefined }), writtenVerdict(), writtenVerdict()])
  const missingQuestion = runGate(runDir, 'panel')
  assert.equal(missingQuestion.ok, false)
  assert.match(missingQuestion.errors.join('; '), /must_answer/)
})

test('final gate rejects an empty evidence map', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  const body = [...FINAL_SECTIONS, 'Open gaps']
    .map(section => (section === 'Evidence map' ? `## ${section}\n` : `## ${section}\n\nCited B-001.`))
    .join('\n\n')
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n${body}\n`, 'utf8')

  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'an empty evidence map must not satisfy the final gate')
  assert.match(result.errors.join('; '), /Evidence map/)
})

test('panel gate fails when the rubric is removed', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  fs.rmSync(path.join(runDir, 'panel/RUBRIC.md'))
  const result = runGate(runDir, 'panel')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /panel\/RUBRIC\.md/)
})

test('an empty PANEL.md fails the panel gate', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n', 'utf8')
  const result = runGate(runDir, 'panel')
  assert.equal(result.ok, false, 'a PANEL.md with only a heading must not pass')
  assert.match(result.errors.join('; '), /consensus|dissent|conditions|unanswered/)
})

test('a heading-style PANEL.md passes, but a placeholder report fails', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  const panel = path.join(runDir, 'panel/PANEL.md')
  fs.writeFileSync(panel, [
    '# PANEL',
    '',
    '## Consensus',
    'conditional: proceed with conditions.',
    '',
    '## Dissent',
    'ops expects churn above plan.',
    '',
    '## Conditions',
    'pilot below 10% churn.',
    '',
    '## Unanswered',
    'who owns renewal?',
    '',
  ].join('\n'), 'utf8')
  const headingStyle = runGate(runDir, 'panel')
  assert.equal(headingStyle.ok, true, headingStyle.errors.join('; '))

  fs.writeFileSync(panel, [
    '# PANEL',
    '',
    '## Consensus',
    'TBD',
    '',
    '## Dissent',
    'ops.',
    '',
    '## Conditions',
    'pilot.',
    '',
    '## Unanswered',
    'who?',
    '',
  ].join('\n'), 'utf8')
  const placeholder = runGate(runDir, 'panel')
  assert.equal(placeholder.ok, false)
  assert.match(placeholder.errors.join('; '), /consensus/)
})

test('panel gate rejects an unfilled brief', () => {
  const runDir = freshRun()
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), '# Panel brief\n\n- Run: \n', 'utf8')
  const scaffold = runGate(runDir, 'panel')
  assert.equal(scaffold.ok, false, 'a brief nobody filled must not pass')
  assert.match(scaffold.errors.join('; '), /unfilled field|no labeled fields/)

  writeFilledBrief(runDir)
  const filled = runGate(runDir, 'panel')
  assert.equal(filled.ok, true, filled.errors.join('; '))
})

test('panel gate rejects content-free verdicts', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict({ top_strengths: [], basis_refs: [] }), writtenVerdict()])
  const hollow = runGate(runDir, 'panel')
  assert.equal(hollow.ok, false, 'keys without content must not pass')
  assert.match(hollow.errors.join('; '), /cmo\.json: top_strengths/)
  assert.match(hollow.errors.join('; '), /cmo\.json: basis_refs/)

  writePanel(runDir, [writtenVerdict(), writtenVerdict({ verdict: '', confidence: 'high' }), writtenVerdict()])
  const untyped = runGate(runDir, 'panel')
  assert.equal(untyped.ok, false)
  assert.match(untyped.errors.join('; '), /cmo\.json: verdict/)
  assert.match(untyped.errors.join('; '), /cmo\.json: confidence/)

  writePanel(runDir, [writtenVerdict(), writtenVerdict({ kill_criteria: [] }), writtenVerdict()])
  const noKill = runGate(runDir, 'panel')
  assert.equal(noKill.ok, true, 'an empty kill_criteria is honest, not hollow')
})

test('panel gate accepts both legacy (>=3 items) and relaxed (1-3 items) verdict arrays while still rejecting empty required arrays', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)

  // Legacy inflated shape (4 strengths/risks/questions + 2 kill_criteria) stays valid
  writePanel(runDir, [
    writtenVerdict({
      top_strengths: ['s1', 's2', 's3', 's4'],
      top_risks: ['r1', 'r2', 'r3', 'r4'],
      must_answer: ['q1', 'q2', 'q3', 'q4'],
      kill_criteria: ['k1', 'k2'],
    }),
    writtenVerdict(),
    writtenVerdict(),
  ])
  assert.equal(runGate(runDir, 'panel').ok, true, 'legacy >=3-item verdict must keep passing')

  // New core-only shape (1 item each, empty kill_criteria) passes
  writePanel(runDir, [
    writtenVerdict({
      top_strengths: ['unit margin'],
      top_risks: ['churn spike'],
      must_answer: ['Q1 retention?'],
      kill_criteria: [],
    }),
    writtenVerdict({
      top_strengths: ['channel fit', 'fast payback'],
      top_risks: ['CAC drift'],
      must_answer: ['CAC ceiling?'],
      kill_criteria: ['CAC > 2x LTV'],
    }),
    writtenVerdict(),
  ])
  assert.equal(runGate(runDir, 'panel').ok, true, 'relaxed 1-3-item verdict with empty kill_criteria must pass')

  // Negative: empty required array still fails
  writePanel(runDir, [
    writtenVerdict({ top_risks: [] }),
    writtenVerdict(),
    writtenVerdict(),
  ])
  const emptyRisk = runGate(runDir, 'panel')
  assert.equal(emptyRisk.ok, false)
  assert.match(emptyRisk.errors.join('; '), /top_risks has no content/)
})

test('panel gate accepts ordinary unanimous approval and rejection wording', () => {
  for (const wording of ['The panel does not approve the plan.', 'All three seats do not recommend proceeding.', 'The panel cannot approve the plan.', "The panel can't approve the plan.", "The panel doesn't approve the plan.", 'No seat approves the plan.', 'No panelist endorses the plan.', 'Nobody approves the plan.', 'None of the panelists approve the plan.']) {
    const runDir = freshRun()
    writeFilledBrief(runDir)
    writePanel(runDir, [writtenVerdict({ verdict: 'support' }), writtenVerdict({ verdict: 'support' }), writtenVerdict({ verdict: 'support' })])
    const panel = path.join(runDir, 'panel/PANEL.md')
    fs.writeFileSync(panel, fs.readFileSync(panel, 'utf8').replace('Consensus: conditional.', `Consensus: ${wording}`).replace('Dissent: ops.', 'Dissent: none.'))
    assert.equal(runGate(runDir, 'panel').ok, false, `${wording} must contradict support`)
  }
  for (const [verdict, wording] of [
    ['support', 'The panel unanimously approves.'],
    ['support', 'All three seats recommend proceeding.'],
    ['support', 'No dissent and the panel approves.'],
    ['oppose', 'The panel advises against the plan.'],
    ['oppose', 'All three seats recommend rejection of the plan.'],
    ['oppose', '三席都不建议推进。'],
  ] as const) {
    const runDir = freshRun()
    writeFilledBrief(runDir)
    writePanel(runDir, [writtenVerdict({ verdict }), writtenVerdict({ verdict }), writtenVerdict({ verdict })])
    const panel = path.join(runDir, 'panel/PANEL.md')
    const text = fs.readFileSync(panel, 'utf8').replace('Consensus: conditional.', `Consensus: ${wording}`).replace('Dissent: ops.', 'Dissent: none.')
    fs.writeFileSync(panel, text)
    const result = runGate(runDir, 'panel')
    assert.equal(result.ok, true, `${wording}: ${result.errors.join('; ')}`)
  }
})

test('basis gate names every structural hole', () => {
  const runDir = freshRun()

  // No Basis Items table at all.
  fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), '# Basis\n\n## Readiness Summary\n', 'utf8')
  const noTable = runGate(runDir, 'basis')
  assert.equal(noTable.ok, false)
  assert.match(noTable.errors.join('; '), /missing ## Basis Items table/)

  // Table present but the source_ref column is gone.
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    ['# Basis', '', '## Basis Items', '', '| basis_id | role |', '|---|---|', '| B-001 | bp_number |', '', '## Readiness Summary', ''].join('\n'),
    'utf8',
  )
  const noColumns = runGate(runDir, 'basis')
  assert.equal(noColumns.ok, false)
  assert.match(noColumns.errors.join('; '), /needs a source_ref column/)

  // A row whose id is not B-* and whose source_ref is empty.
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    [
      '# Basis', '',
      '## Basis Items', '',
      '| basis_id | role | source_ref |', '|---|---|---|', '| X-9 | bp_number |  |', '',
      '## Readiness Summary', '',
    ].join('\n'),
    'utf8',
  )
  const badRow = runGate(runDir, 'basis')
  assert.equal(badRow.ok, false)
  assert.match(badRow.errors.join('; '), /Basis row "X-9" has no B-\* basis_id/)
  assert.match(badRow.errors.join('; '), /X-9 has no source_ref/)

  // basis.json missing, then unparseable.
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{}\n', 'utf8')
  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  const noJson = runGate(runDir, 'basis')
  assert.equal(noJson.ok, false)
  assert.match(noJson.errors.join('; '), /missing basis\/basis\.json/)

  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{oops', 'utf8')
  const badJson = runGate(runDir, 'basis')
  assert.equal(badJson.ok, false)
  assert.match(badJson.errors.join('; '), /basis\.json: /)
})

test('scenario gate names a missing tree, matrix, or column set', () => {
  const runDir = freshRun()

  // Matrix only: the Driver Tree table is gone.
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), '# Scenarios\n\n## Scenario Matrix\n\n| scenario | trigger | human_owner |\n|---|---|---|\n| base | t | founder |\n| up | t | founder |\n', 'utf8')
  const noTree = runGate(runDir, 'scenario')
  assert.equal(noTree.ok, false)
  assert.match(noTree.errors.join('; '), /missing ## Driver Tree table/)

  // Tree only: the matrix is gone.
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), '# Scenarios\n\n## Driver Tree\n\n| driver_id | formula / relation | input_basis_refs |\n|---|---|---|\n| D1 | x | B-001 |\n', 'utf8')
  const noMatrix = runGate(runDir, 'scenario')
  assert.equal(noMatrix.ok, false)
  assert.match(noMatrix.errors.join('; '), /missing ## Scenario Matrix table/)

  // Tree without the formula column; matrix without the trigger column.
  fs.writeFileSync(
    path.join(runDir, 'scenarios/SCENARIOS.md'),
    [
      '# Scenarios', '',
      '## Driver Tree', '',
      '| driver_id | input_basis_refs |', '|---|---|', '| D1 | B-001 |', '',
      '## Scenario Matrix', '',
      '| scenario | human_owner |', '|---|---|', '| base | founder |', '| up | founder |', '',
    ].join('\n'),
    'utf8',
  )
  const noColumns = runGate(runDir, 'scenario')
  assert.equal(noColumns.ok, false)
  assert.match(noColumns.errors.join('; '), /Driver Tree needs formula and input_basis_refs columns/)
  assert.match(noColumns.errors.join('; '), /Scenario Matrix needs scenario, trigger, and human_owner columns/)
})

test('assessment gate fails when the decision register is gone', () => {
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n\n## Core conclusion\n\nx\n\n## Human decisions needed\n\ny\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'assessment/DECISIONS.md'), '# Decision register\n', 'utf8')
  fs.rmSync(path.join(runDir, 'assessment/DECISIONS.md'))
  const result = runGate(runDir, 'assessment')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /missing assessment\/DECISIONS\.md/)
})

test('structure gate fails on an unreadable state and on an early FINAL', () => {
  const runDir = freshRun()

  fs.writeFileSync(path.join(runDir, 'state.json'), '{not json', 'utf8')
  const unreadable = runGate(runDir, 'structure')
  assert.equal(unreadable.ok, false)
  assert.match(unreadable.errors.join('; '), /^state: /)

  // A valid fresh run (state restored by init semantics): rewrite via re-init dir.
  const runDir2 = freshRun()
  fs.mkdirSync(path.join(runDir2, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(runDir2, 'deliverables/FINAL.md'), '# FINAL\n', 'utf8')
  const early = runGate(runDir2, 'structure')
  assert.equal(early.ok, false)
  assert.match(early.errors.join('; '), /FINAL\.md exists before reviewed/)
})

test('final gate notices Evidence map mentioned but not headed', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  const sections = [...FINAL_SECTIONS, 'Open gaps'].filter(section => section !== 'Evidence map')
  const body = sections.map(section => `## ${section}\n\nCited B-001.`).join('\n\n')
  // The phrase appears in prose, so the substring check passes, but no
  // `## Evidence map` heading exists.
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n${body}\n\nSee the evidence map above.\n`, 'utf8')
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /Evidence map/)
})

test('final gate rejects section names listed only in prose', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  const names = [...FINAL_SECTIONS, 'Open gaps'].filter(section => section !== 'Evidence map')
  fs.writeFileSync(
    path.join(runDir, 'deliverables/FINAL.md'),
    `# FINAL\n\nThis brief covers: ${names.join(', ')}.\n\n## Evidence map\n\nB-001\n`,
    'utf8',
  )
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'a prose list is not a set of sections')
  assert.match(result.errors.join('; '), /missing section: Decision brief/)
})

test('panel gate rejects an empty brief and wrong-typed verdicts', () => {
  const runDir = freshRun()
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), '', 'utf8')
  const empty = runGate(runDir, 'panel')
  assert.equal(empty.ok, false)
  assert.match(empty.errors.join('; '), /no labeled fields/)

  writeFilledBrief(runDir)
  writePanel(runDir, [
    writtenVerdict(),
    writtenVerdict({ top_strengths: 'not an array', top_risks: {}, must_answer: null, basis_refs: 42 }),
    writtenVerdict(),
  ])
  const wrongTypes = runGate(runDir, 'panel')
  assert.equal(wrongTypes.ok, false)
  assert.match(wrongTypes.errors.join('; '), /top_strengths must be an array/)
  assert.match(wrongTypes.errors.join('; '), /top_risks must be an array/)
  assert.match(wrongTypes.errors.join('; '), /must_answer must be an array/)
  assert.match(wrongTypes.errors.join('; '), /basis_refs must be an array/)

  writePanel(runDir, [
    writtenVerdict(),
    writtenVerdict({ top_strengths: ['   '], top_risks: [{}], basis_refs: ['  '] }),
    writtenVerdict(),
  ])
  const hollow = runGate(runDir, 'panel')
  assert.equal(hollow.ok, false)
  assert.match(hollow.errors.join('; '), /top_strengths has no content/)
  assert.match(hollow.errors.join('; '), /top_risks has no content/)
  assert.match(hollow.errors.join('; '), /basis_refs has no content/)
})

test('final gate rejects an H2 row recorded before the review route', () => {
  const runDir = freshRun()
  fs.appendFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    '| DEC-900 | candidate_disposition | intake | adopt | none | user | confirmed | old |\n',
    'utf8',
  )
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'an intake-recorded H2 row must not satisfy the final gate')
  assert.match(result.errors.join('; '), /recorded at reviewed or validated/)
})

test('final gate requires a real DEC reference and non-empty open gaps', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  const valid = runGate(runDir, 'final')
  assert.equal(valid.ok, true, valid.errors.join('; '))

  const file = path.join(runDir, 'deliverables/FINAL.md')
  const text = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, text.replace('DEC-001 adopted.', 'No decision yet.'), 'utf8')
  const noDec = runGate(runDir, 'final')
  assert.equal(noDec.ok, false)
  assert.match(noDec.errors.join('; '), /no DEC-\* reference/)

  fs.writeFileSync(file, text.replace('DEC-001 adopted.', 'DEC-999 adopted.'), 'utf8')
  const ghost = runGate(runDir, 'final')
  assert.equal(ghost.ok, false)
  assert.match(ghost.errors.join('; '), /DEC-999.*not in decisions/)

  fs.writeFileSync(file, text.replace('## Open gaps\n\nnone', '## Open gaps\n\n'), 'utf8')
  const noGaps = runGate(runDir, 'final')
  assert.equal(noGaps.ok, false)
  assert.match(noGaps.errors.join('; '), /Open gaps is empty/)
})

test('v14 panel gate requires existing basis_refs and rejects anchoring conclusions in panel/brief.md while v13 stays exempt', () => {
  const verdictBase = {
    verdict: 'conditional',
    confidence: 3,
    top_strengths: ['margin'],
    top_risks: ['churn'],
    must_answer: ['renewal owner'],
    kill_criteria: ['churn > 10%'],
    basis_refs: ['B-001'],
  }

  // v14 valid neutral brief + existing B-001 passes.
  const runDir = freshRun({ type: 'decision_review' })
  writeBasis(runDir)
  writePanel(runDir, [verdictBase, verdictBase, verdictBase])
  writeFilledBrief(runDir)
  const briefPath = path.join(runDir, 'panel/brief.md')
  fs.writeFileSync(
    briefPath,
    fs.readFileSync(briefPath, 'utf8').replace('- Decision question: price the second year?', '- Decision question: Should we go ahead or stop?'),
    'utf8',
  )
  assert.equal(runGate(runDir, 'panel').ok, true, runGate(runDir, 'panel').errors.join('; '))

  // v14 unknown B-999 and non-B-* basis_refs fail.
  fs.writeFileSync(
    path.join(runDir, 'panel/verdicts/cfo.json'),
    JSON.stringify({ lens: 'cfo', ...verdictBase, basis_refs: ['B-999'] }),
    'utf8',
  )
  assert.match(runGate(runDir, 'panel').errors.join('; '), /B-999/)
  fs.writeFileSync(
    path.join(runDir, 'panel/verdicts/cfo.json'),
    JSON.stringify({ lens: 'cfo', ...verdictBase, basis_refs: ['SRC-1'] }),
    'utf8',
  )
  assert.match(runGate(runDir, 'panel').errors.join('; '), /SRC-1/)

  // Restore valid verdict, test anchoring conclusion labels and leaked enums in brief.md.
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/cfo.json'), JSON.stringify({ lens: 'cfo', ...verdictBase }), 'utf8')
  const baseBrief = fs.readFileSync(briefPath, 'utf8')
  for (const leak of [
    '- Recommendation: proceed now',
    '- Verdict: hold',
    '- 结论: 建议推进',
    '- Note: leaning conditional_go pending pilot',
    '- Note: likely no_go without funding',
    '- Note: watch insufficient_evidence risk',
    '- Note: expect strong_oppose from finance',
    '- Note: expecting strong_support',
  ]) {
    fs.writeFileSync(briefPath, `${baseBrief}\n${leak}\n`, 'utf8')
    const res = runGate(runDir, 'panel')
    assert.equal(res.ok, false, `v14 must reject anchoring line: ${leak}`)
  }

  // v13 remains exempt from both new checks.
  const statePath = path.join(runDir, 'state.json')
  const stateDoc = JSON.parse(fs.readFileSync(statePath, 'utf8')) as RunState
  stateDoc.run_schema_version = 13
  fs.writeFileSync(statePath, `${JSON.stringify(stateDoc, null, 2)}\n`, 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'panel/verdicts/cfo.json'),
    JSON.stringify({ lens: 'cfo', ...verdictBase, basis_refs: ['B-999'] }),
    'utf8',
  )
  fs.writeFileSync(briefPath, `${baseBrief}\n- Recommendation: conditional_go\n`, 'utf8')
  assert.equal(runGate(runDir, 'panel').ok, true, 'v13 must remain exempt from v14 panel rules')
})

test('panel gate requires the brief to name Basis and scenario inputs', () => {
  const runDir = freshRun()
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  const brief = path.join(runDir, 'panel/brief.md')
  const runId = (JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState).run_id
  const base = ['# Panel brief', '', `- Run: ${runId}`, '- Decision question: y', '- Basis summary: seats', '- Scenario table: two cases', ''].join('\n')

  fs.writeFileSync(brief, base, 'utf8')
  const noBasis = runGate(runDir, 'panel')
  assert.equal(noBasis.ok, false)
  assert.match(noBasis.errors.join('; '), /B-\* Basis input/)

  fs.writeFileSync(brief, base.replace('seats', 'B-001 seats'), 'utf8')
  const noScenario = runGate(runDir, 'panel')
  assert.equal(noScenario.ok, false)
  assert.match(noScenario.errors.join('; '), /scenario input/)

  fs.writeFileSync(brief, base.replace('seats', 'B-001 seats').replace('two cases', 'base and upside'), 'utf8')
  const filled = runGate(runDir, 'panel')
  assert.equal(filled.ok, true, filled.errors.join('; '))
})

test('the authorize gate rejects a mismatched basis digest and accepts the matching one', () => {
  const runDir = freshRun()
  mutateState(runDir, (state) => { state.phase = 'basis' })
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  appendDecision(runDir, {
    type: 'basis_authorize',
    option: 'approve',
    owner: 'operator',
    digest: 'b'.repeat(64),
  })
  const bad = checkAuthorize(runDir)
  assert.equal(bad.ok, false)
  assert.match(bad.errors.join('; '), /does not match the current basisDigest/)

  appendDecision(runDir, {
    type: 'basis_authorize',
    option: 'approve',
    owner: 'operator',
    digest,
  })
  const good = checkAuthorize(runDir)
  assert.equal(good.ok, true, good.errors.join('; '))
})

test('a heading inside a fenced block does not satisfy the gate', () => {
  // structure: a stale CURRENT plus a fenced phase line must not pass
  const structured = freshRun()
  confirmFrame(structured)
  mutateState(structured, (state) => { state.phase = 'framed' })
  const current = path.join(structured, 'CURRENT.md')
  const stale = fs.readFileSync(current, 'utf8').replace('- phase: framed', '- phase: intake')
  fs.writeFileSync(current, `${stale}\n\`\`\`\n- phase: framed\n\`\`\`\n`, 'utf8')
  assert.equal(runGate(structured, 'structure').ok, false, 'a fenced phase line satisfied structure')

  // assessment: a fenced heading is not a section
  const assessed = freshRun()
  writeAssessment(assessed)
  writeScenarios(assessed)
  const assessment = path.join(assessed, 'assessment/ASSESSMENT.md')
  fs.writeFileSync(
    assessment,
    fs.readFileSync(assessment, 'utf8').replace('## Core conclusion', '\`\`\`\n## Core conclusion\n\`\`\`'),
    'utf8',
  )
  assert.equal(runGate(assessed, 'assessment').ok, false, 'a fenced heading satisfied assessment')

  // basis: a fenced readiness heading is not a section
  const based = freshRun()
  writeBasis(based)
  const basis = path.join(based, 'basis/BASIS.md')
  fs.writeFileSync(
    basis,
    fs.readFileSync(basis, 'utf8').replace('## Readiness Summary', '\`\`\`\n## Readiness Summary\n\`\`\`'),
    'utf8',
  )
  assert.equal(runGate(based, 'basis').ok, false, 'a fenced heading satisfied basis')
})

test('outcome_kind must be in the top identity block, not a section body', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  const file = path.join(runDir, 'deliverables/FINAL.md')
  const text = fs.readFileSync(file, 'utf8')
  const moved = text.replace('\n- outcome_kind: adopted\n', '\n').replace('## Open gaps\n\nnone', '## Open gaps\n\n- outcome_kind: adopted')
  fs.writeFileSync(file, moved, 'utf8')
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'a section-body outcome line satisfied the identity header')
  assert.match(result.errors.join('; '), /outcome_kind/)
  assert.match(result.errors.join('; '), /\bG16\b/)
})

test('the residual PEV header and RUN.md question cases stay gate-level', () => {
  // The corpus absorbs the frame/basis/assessment/panel/final cases; these two
  // residuals cover a gate (pev) and a target (frame/RUN.md) it does not reach.
  const pevRun = freshRun({ type: 'stress_test' })
  writeBasis(pevRun)
  writeScenarios(pevRun)
  writeAssessment(pevRun)
  writePevLane(pevRun, 'pev/a', 1, 'pass')
  const validateFile = path.join(pevRun, 'pev/a/iter-1/VALIDATE.md')
  const validValidate = fs.readFileSync(validateFile, 'utf8')

  fs.writeFileSync(
    validateFile,
    validValidate.replace('validation_verdict: pass', 'validation_verdict: pass\nValidation_Verdict: fail'),
    'utf8',
  )
  const dupVerdict = runGate(pevRun, 'pev')
  assert.equal(dupVerdict.ok, false)
  assert.match(dupVerdict.errors.join('; '), /\bG15\b/)

  fs.writeFileSync(
    validateFile,
    `${validValidate.replace('validation_verdict: pass\n', '')}\n## Notes\n\nvalidation_verdict: pass\n`,
    'utf8',
  )
  const bodyVerdict = runGate(pevRun, 'pev')
  assert.equal(bodyVerdict.ok, false)
  assert.match(bodyVerdict.errors.join('; '), /\bG16\b/)

  fs.writeFileSync(validateFile, `${validValidate}\n## Notes\n\nvalidation_verdict: fail\n`, 'utf8')
  const bothVerdicts = runGate(pevRun, 'pev')
  assert.equal(bothVerdicts.ok, false)
  assert.match(bothVerdicts.errors.join('; '), /\bG16\b/)

  const frameRun = freshRun()
  confirmFrame(frameRun)
  const runMdFile = path.join(frameRun, 'RUN.md')
  fs.writeFileSync(runMdFile, '# RUN\n\n## Decision question\n\n```\nShould we launch?\n```\n', 'utf8')
  assert.equal(runGate(frameRun, 'frame').ok, false, 'fenced decision question in RUN.md must fail frame')
})

/** Replace one section's body, keeping its heading and the following sections. */
function setSectionBody(file: string, heading: string, body: string) {
  const text = fs.readFileSync(file, 'utf8')
  const start = text.indexOf(`## ${heading}\n`)
  assert.notEqual(start, -1, `## ${heading} is not in ${file}`)
  const headEnd = start + `## ${heading}\n`.length
  const next = text.indexOf('\n## ', headEnd)
  fs.writeFileSync(file, `${text.slice(0, headEnd)}\n${body}\n${next === -1 ? '' : text.slice(next)}`, 'utf8')
}

test('assessment rejects an empty or fenced required section', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  writeAssessment(runDir)
  const file = path.join(runDir, 'assessment/ASSESSMENT.md')
  assert.equal(runGate(runDir, 'assessment').ok, true, 'the fixture must start green')

  setSectionBody(file, 'Core conclusion', '')
  const empty = runGate(runDir, 'assessment')
  assert.equal(empty.ok, false, 'an empty Core conclusion must not satisfy the assessment gate')
  assert.match(empty.errors.join('; '), /Core conclusion/)

  setSectionBody(file, 'Core conclusion', '```\nthe plan holds\n```')
  const fenced = runGate(runDir, 'assessment')
  assert.equal(fenced.ok, false, 'a fenced Core conclusion must not satisfy the assessment gate')

  setSectionBody(file, 'Core conclusion', '---')
  assert.equal(runGate(runDir, 'assessment').ok, false, 'a horizontal rule is not content')

  setSectionBody(file, 'Human decisions needed', '```\napprove the base case\n```')
  const fencedHuman = runGate(runDir, 'assessment')
  assert.equal(fencedHuman.ok, false, 'a fenced Human decisions needed must not satisfy the assessment gate')
  assert.match(fencedHuman.errors.join('; '), /Human decisions/)
})

test('basis rejects an empty Readiness Summary', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  const file = path.join(runDir, 'basis/BASIS.md')
  assert.equal(runGate(runDir, 'basis').ok, true, 'the fixture must start green')

  setSectionBody(file, 'Readiness Summary', '| readiness_class | basis_refs | safe_summary | route_or_revisit |\n|---|---|---|---|')
  const scaffold = runGate(runDir, 'basis')
  assert.equal(scaffold.ok, false, 'a header-only Readiness Summary must not satisfy the basis gate')
  assert.match(scaffold.errors.join('; '), /Readiness Summary/)
})

test('final rejects an empty or fenced required section', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir)
  const file = path.join(runDir, 'deliverables/FINAL.md')
  assert.equal(runGate(runDir, 'final').ok, true, 'the fixture must start green')

  setSectionBody(file, 'Risks and triggers', '')
  const empty = runGate(runDir, 'final')
  assert.equal(empty.ok, false, 'an empty Risks and triggers must not satisfy the final gate')
  assert.match(empty.errors.join('; '), /Risks and triggers/)

  setSectionBody(file, '90-day actions', '```\n```')
  const fenced = runGate(runDir, 'final')
  assert.equal(fenced.ok, false, 'a fenced 90-day actions must not satisfy the final gate')
})

test('panel rejects a heading-only or table-only report', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  const panel = path.join(runDir, 'panel/PANEL.md')
  assert.equal(runGate(runDir, 'panel').ok, true, 'the fixture must start green')

  const withConsensus = (consensus: string) => [
    '# PANEL',
    '',
    '## Consensus',
    consensus,
    '',
    '## Dissent',
    'ops expects churn above plan.',
    '',
    '## Conditions',
    'pilot below 10% churn.',
    '',
    '## Unanswered',
    'who owns renewal?',
    '',
  ].join('\n')

  fs.writeFileSync(panel, withConsensus('### none today'), 'utf8')
  const headingOnly = runGate(runDir, 'panel')
  assert.equal(headingOnly.ok, false, 'a heading-only Consensus must not satisfy the panel gate')
  assert.match(headingOnly.errors.join('; '), /consensus/i)

  fs.writeFileSync(panel, withConsensus('| lens | view |\n|---|---|'), 'utf8')
  const tableOnly = runGate(runDir, 'panel')
  assert.equal(tableOnly.ok, false, 'a table-header-only Consensus must not satisfy the panel gate')
})

test('panel/brief.md Run must match state.run_id', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  assert.equal(runGate(runDir, 'panel').ok, true, 'the fixture is bound to the run')
  const brief = path.join(runDir, 'panel/brief.md')
  fs.writeFileSync(brief, fs.readFileSync(brief, 'utf8').replace(/^- Run: .*$/m, '- Run: another-run'), 'utf8')
  const result = runGate(runDir, 'panel')
  assert.equal(result.ok, false, 'a brief for another run must fail')
  assert.match(result.errors.join('; '), /run/i)
})

test('PANEL consensus and dissent agree with the verdicts', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  const panel = path.join(runDir, 'panel/PANEL.md')
  const sections = (consensus: string, dissent: string) => [
    '# PANEL', '', '## Consensus', consensus, '', '## Dissent', dissent, '',
    '## Conditions', 'pilot below 10% churn.', '', '## Unanswered', 'who owns renewal?', '',
  ].join('\n')

  fs.writeFileSync(panel, sections('conditional: proceed with conditions.', 'none'), 'utf8')
  assert.equal(runGate(runDir, 'panel').ok, true, 'unanimous conditional with no dissent passes')

  fs.writeFileSync(panel, sections('approve: all good.', 'none'), 'utf8')
  const wrong = runGate(runDir, 'panel')
  assert.equal(wrong.ok, false, 'a consensus the verdicts do not support must fail')
  assert.match(wrong.errors.join('; '), /consensus/i)

  writePanel(runDir, [writtenVerdict(), writtenVerdict({ verdict: 'oppose' }), writtenVerdict()])
  fs.writeFileSync(panel, sections('split: two of three conditional.', 'cfo argues for oppose.'), 'utf8')
  assert.equal(runGate(runDir, 'panel').ok, true, 'a split panel with dissent passes')
  fs.writeFileSync(panel, sections('split: two of three conditional.', 'none'), 'utf8')
  assert.equal(runGate(runDir, 'panel').ok, false, 'a split panel may not claim no dissent')
})

test('a required section is not satisfied by a deeper heading', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  const file = path.join(runDir, 'basis/BASIS.md')
  const text = fs.readFileSync(file, 'utf8').replace('## Basis Items', '### Basis Items')
  fs.writeFileSync(file, text, 'utf8')
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, false, 'a ### heading satisfied the required ## section')
  assert.match(result.errors.join('; '), /Basis Items/)
})

test('the panel brief template exists and the skill names its required labels', () => {
  const tmpl = fs.readFileSync(at('packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md'), 'utf8')
  for (const label of ['- Run', '- Question', '- Basis', '- Scenarios']) {
    assert.match(tmpl, new RegExp(label.replace('- ', '^\\s*- '), 'm'), `the brief template lacks ${label}`)
  }
  const skill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md'), 'utf8')
  for (const name of ['brief.md', '- Run', '- Basis', '- Scenarios']) {
    assert.match(skill, new RegExp(name.replace(/[-]/g, '\\-')), `the simulate skill does not name ${name}`)
  }
})

test('a fresh case can write the ASSESSMENT brief region from the shipped scaffold', () => {
  const skill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md'), 'utf8')
  assert.match(skill, /<!-- bizsim:brief:start -->/)
  assert.match(skill, /<!-- bizsim:brief:end -->/)
  const document = `# Assessment\n\n${skill.match(/<!-- bizsim:brief:start -->[\s\S]*?<!-- bizsim:brief:end -->/)![0]}\n`
  const region = readRegion(document)
  assert.notEqual(region, null, 'the shipped skeleton is not a readable region')
  assert.equal(readRegion('# Assessment\n\n## Decision brief\n'), null, 'a heading without the markers is not a region')
})

test('the basis skill names every section and column the gate requires', () => {
  const skill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/basis/SKILL.md'), 'utf8')
  assert.match(skill, /## Readiness Summary/)
  const requiredColumns = ['basis_id', 'role', 'source_ref', 'value_kind', 'materiality', 'use_mode', 'status', 'route_or_revisit']
  for (const column of requiredColumns) {
    assert.match(skill, new RegExp(column), `the basis skill does not name ${column}`)
  }
  for (const column of ['readiness_class', 'basis_refs', 'safe_summary', 'route_or_revisit']) {
    assert.match(skill, new RegExp(column), `the basis skill does not name ${column}`)
  }
})

test('the final gate refuses a FINAL outside the case', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  assert.equal(runGate(runDir, 'final').ok, true, 'the fixture must start green')

  const outside = path.join(path.dirname(runDir), 'outside-deliverables')
  fs.renameSync(path.join(runDir, 'deliverables'), outside)
  fs.symlinkSync(outside, path.join(runDir, 'deliverables'), 'dir')

  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'a FINAL outside the case must not pass the gate')
  assert.match(result.errors.join('; '), /G18/)
})

test('an in-case symlinked FINAL is not delivered', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  assert.equal(runGate(runDir, 'final').ok, true, 'the fixture must start green')

  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  const copy = path.join(runDir, 'deliverables/FINAL-real.md')
  fs.copyFileSync(finalPath, copy)
  fs.rmSync(finalPath)
  fs.symlinkSync(copy, finalPath)

  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'a symlinked FINAL is not a deliverable even when the target is inside')
  assert.match(result.errors.join('; '), /G18/)
})

test('a brief symlink outside the case fails G18', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  assert.equal(runGate(runDir, 'brief').ok, true, 'the fixture must start green')

  const file = path.join(runDir, 'assessment/DECISION.json')
  const outside = path.join(path.dirname(runDir), 'outside-brief.json')
  fs.renameSync(file, outside)
  fs.symlinkSync(outside, file)

  const result = runGate(runDir, 'brief')
  assert.equal(result.ok, false, 'an outside brief must not pass the gate')
  assert.match(result.errors.join('; '), /G18/)
})

test('a basis symlink outside the case fails G18', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  assert.equal(runGate(runDir, 'basis').ok, true, 'the fixture must start green')

  const file = path.join(runDir, 'basis/BASIS.md')
  const outside = path.join(path.dirname(runDir), 'outside-basis.md')
  fs.renameSync(file, outside)
  fs.symlinkSync(outside, file)

  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, false, 'an outside basis must not pass the gate')
  assert.match(result.errors.join('; '), /G18/)
})

test('a case-internal symlink still reads', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  const file = path.join(runDir, 'basis/BASIS.md')
  const copy = path.join(runDir, 'basis/BASIS-copy.md')
  fs.copyFileSync(file, copy)
  fs.rmSync(file)
  fs.symlinkSync(copy, file)

  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, true, `a case-internal symlink must read: ${result.errors.join('; ')}`)
})

test('an evidence path leaving the case fails G17', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  const outside = path.join(path.dirname(runDir), 'outside-evidence.md')
  fs.writeFileSync(outside, 'outside evidence\n', 'utf8')
  const file = path.join(runDir, 'deliverables/FINAL.md')
  const text = fs.readFileSync(file, 'utf8').replace(
    '| summary | B-001 | none | DEC-001 | BP |',
    '| summary | B-001 | none | DEC-001 | ../outside-evidence.md |',
  )
  fs.writeFileSync(file, text, 'utf8')

  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'an evidence path outside the case must not pass')
  assert.match(result.errors.join('; '), /G17/)
})

test('a missing FINAL is missing, not a containment error', () => {
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  fs.rmSync(path.join(runDir, 'deliverables/FINAL.md'), { force: true })
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /missing deliverables\/FINAL\.md/)
  assert.doesNotMatch(result.errors.join('; '), /G1[78]/)
})

test('appendContained refuses a symlinked leaf via O_NOFOLLOW and leaves outside targets intact', async () => {
  const { appendContained } = await import('../../../packages/bizsim-pack/src/lib/write.ts')
  const runDir = freshRun()
  const outside = path.join(path.dirname(runDir), 'outside-audit.md')
  fs.writeFileSync(outside, 'safe\n', 'utf8')
  const insideTarget = path.join(runDir, 'logs/checks.md')
  fs.rmSync(insideTarget, { force: true })
  fs.symlinkSync(outside, insideTarget)

  assert.throws(
    () => appendContained(runDir, 'logs/checks.md', 'leaked\n', { rejectSymlinks: false }),
    /G18|symlink|ELOOP/i,
  )
  assert.equal(fs.readFileSync(outside, 'utf8'), 'safe\n')

  const inCaseReal = path.join(runDir, 'logs/checks-real.md')
  fs.writeFileSync(inCaseReal, 'in-case\n', 'utf8')
  const inCaseLink = path.join(runDir, 'logs/checks-link.md')
  fs.symlinkSync(inCaseReal, inCaseLink)
  assert.throws(
    () => appendContained(runDir, 'logs/checks-link.md', 'via-link\n', { rejectSymlinks: false }),
    /G18|symlink|ELOOP/i,
  )
  assert.equal(fs.readFileSync(inCaseReal, 'utf8'), 'in-case\n')

  const dirLeaf = path.join(runDir, 'logs/dir-leaf.md')
  fs.mkdirSync(dirLeaf, { recursive: true })
  assert.throws(
    () => appendContained(runDir, 'logs/dir-leaf.md', 'nope\n'),
    /G19|EISDIR|regular file/i,
  )
})


test('basis gate names an unknown role, materiality, and use_mode instead of silently disabling its critical rules', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir, [defaultBasisRow()])
  const healthy = runGate(runDir, 'basis')
  assert.equal(healthy.ok, true, healthy.errors.join('; '))

  // A materiality variant must not slip past the decision-critical routing rule.
  const critical = defaultBasisRow('B-002')
  critical[7] = 'Decision_Critical'
  critical[9] = 'missing'
  critical[11] = 'none'
  writeBasis(runDir, [defaultBasisRow(), critical])
  const routing = runGate(runDir, 'basis')
  assert.equal(routing.ok, false)
  assert.match(routing.errors.join('; '), /B-002 has unknown materiality "Decision_Critical"/)

  // A role variant must not slip past the frame_ref requirement.
  const role = defaultBasisRow('B-003')
  role[1] = 'Constraint'
  writeBasis(runDir, [defaultBasisRow(), role])
  const roles = runGate(runDir, 'basis')
  assert.equal(roles.ok, false)
  assert.match(roles.errors.join('; '), /B-003 has unknown role "Constraint"/)

  // A use_mode variant is a spelling error, not a mode.
  const mode = defaultBasisRow('B-004')
  mode[8] = 'Base'
  writeBasis(runDir, [defaultBasisRow(), mode])
  const modes = runGate(runDir, 'basis')
  assert.equal(modes.ok, false)
  assert.match(modes.errors.join('; '), /B-004 has unknown use_mode "Base"/)

  // A padded value is legal after trimming and must still trigger its rule.
  writeBasis(runDir, [defaultBasisRow(), defaultBasisRow('B-006')])
  const jsonFile = path.join(runDir, 'basis/basis.json')
  const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8')) as BasisJson
  data.items[1]!.materiality = ' decision_critical '
  data.items[1]!.status = 'missing'
  data.items[1]!.route_or_revisit = 'none'
  fs.writeFileSync(jsonFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const padded = runGate(runDir, 'basis')
  assert.equal(padded.ok, false, 'a padded decision_critical still triggers the routing rule')
  assert.match(padded.errors.join('; '), /B-006 is decision_critical missing but its route is not human_now or hard_stop/)

  // Every legal enum value still passes.
  const legal = defaultBasisRow('B-005')
  legal[1] = 'market_fact'
  legal[7] = 'supporting'
  legal[8] = 'sensitivity'
  writeBasis(runDir, [defaultBasisRow(), legal])
  const ok = runGate(runDir, 'basis')
  assert.equal(ok.ok, true, ok.errors.join('; '))
})

test('pev gate still requires a Next section when the Disposition table is absent', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePevLane(runDir, 'pev/a', 1, 'fail')
  const disposition = path.join(runDir, 'pev/a/iter-1/DISPOSITION.md')
  fs.writeFileSync(disposition, '# DISPOSITION\n\nA failed lane still owes a next step.\n', 'utf8')
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /pev\/a\/iter-1: DISPOSITION\.md has no ## Next/)
})

test('structure fails when a required path is a directory instead of a regular file', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const healthy = runGate(runDir, 'structure')
  assert.equal(healthy.ok, true, healthy.errors.join('; '))

  for (const rel of ['RUN.md', 'RUN_RECORD.md', 'frame/GOAL.md', 'CURRENT.md']) {
    const target = path.join(runDir, rel)
    const saved = fs.readFileSync(target, 'utf8')
    fs.rmSync(target)
    fs.mkdirSync(target)
    const result = runGate(runDir, 'structure')
    assert.equal(result.ok, false, `${rel} as a directory fails the gate`)
    assert.match(result.errors.join('; '), new RegExp(`${rel.replace(/\./g, '\\.')} is a directory`), rel)
    fs.rmdirSync(target)
    fs.writeFileSync(target, saved, 'utf8')
  }
})

test('panel needs three distinct lenses, not three files', () => {
  const runDir = freshRun({ type: 'decision_review' })
  writeFilledBrief(runDir)
  writePanel(runDir, [
    writtenVerdict({ lens: 'cfo' }),
    writtenVerdict({ lens: 'cfo' }),
    writtenVerdict({ lens: 'cfo' }),
  ])
  const result = runGate(runDir, 'panel')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /panel needs >=3 distinct lenses; found cfo, cfo, cfo/)

  writePanel(runDir, [
    writtenVerdict({ lens: 'cfo' }),
    writtenVerdict({ lens: 'cmo' }),
    writtenVerdict({ lens: 'ops' }),
  ])
  const ok = runGate(runDir, 'panel')
  assert.equal(ok.ok, true, ok.errors.join('; '))
})

test('a verdict outside the panel vocabulary fails the panel gate', () => {
  const runDir = freshRun({ type: 'decision_review' })
  writeFilledBrief(runDir)
  writePanel(runDir, [
    writtenVerdict({ lens: 'cfo', verdict: 'mostly_yes' }),
    writtenVerdict({ lens: 'cmo' }),
    writtenVerdict({ lens: 'ops' }),
  ])
  const result = runGate(runDir, 'panel')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /cfo\.json: verdict "mostly_yes" is not support\|strong_support\|conditional\|oppose\|strong_oppose/)
})

test('the two Basis views must agree on every declared field', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const healthy = runGate(runDir, 'basis')
  assert.equal(healthy.ok, true, healthy.errors.join('; '))

  const jsonFile = path.join(runDir, 'basis/basis.json')
  const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8')) as BasisJson
  data.items[0]!.role = 'market_fact'
  fs.writeFileSync(jsonFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const drifted = runGate(runDir, 'basis')
  assert.equal(drifted.ok, false)
  assert.match(drifted.errors.join('; '), /B-001 basis\.json role "market_fact" != Basis Items "bp_number"/)
})

test('pev rejects two lane directories that name the same numeric iteration', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  const duplicate = path.join(runDir, 'pev/a/iter-01')
  fs.cpSync(path.join(runDir, 'pev/a/iter-1'), duplicate, { recursive: true })
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /are the same iteration/)
  fs.rmSync(duplicate, { recursive: true, force: true })
  const ok = runGate(runDir, 'pev')
  assert.equal(ok.ok, true, ok.errors.join('; '))
})

test('structure gate handles missing status line and malformed GOAL.md or RUN.md during compass check', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const currentFile = path.join(runDir, 'CURRENT.md')
  const current = fs.readFileSync(currentFile, 'utf8').replace(/^- status: .*$/m, '')
  fs.writeFileSync(currentFile, current, 'utf8')
  // Unclosed fences in GOAL.md and RUN.md exercise postureSummary/readQuestionSafe error tolerance.
  fs.writeFileSync(path.join(runDir, 'frame/GOAL.md'), '```unclosed\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'RUN.md'), '```unclosed\n', 'utf8')

  const res = runGate(runDir, 'structure')
  assert.equal(res.ok, false)
  assert.match(res.errors.join('; '), /status mismatch/)

  // A pre-v8 versioned run does not list frame/GOAL.md in LEGACY_REQUIRED, so a
  // directory at frame/GOAL.md reaches compassErrors and makes postureSummary
  // throw EISDIR (deterministically exercising structure.mjs posture catch).
  const statePath = path.join(runDir, 'state.json')
  const st = JSON.parse(fs.readFileSync(statePath, 'utf8')) as RunState & Record<string, unknown>
  st.run_schema_version = 7
  fs.writeFileSync(statePath, `${JSON.stringify(st, null, 2)}\n`, 'utf8')
  const goalPath = path.join(runDir, 'frame/GOAL.md')
  fs.rmSync(goalPath)
  fs.mkdirSync(goalPath)
  const res2 = runGate(runDir, 'structure')
  assert.equal(res2.ok, false)
  assert.match(res2.errors.join('; '), /status mismatch/)
})

test('structure gate requires PLAN.md and pev/c for multi-candidate comparison sets and renderDecisionPack includes candidate pev/c verdicts', () => {
  // BUG-423: 2-candidate comparison set (active_candidate=null, comparison_round=1) at validated phase
  const runDir = freshRun({ type: 'decision_review' })
  writeFrame(runDir)
  confirmFrame(runDir)
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'panel/RUBRIC.md'), '# Rubric\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), '# Brief\n', 'utf8')
  writePevLane(runDir, 'pev/a', 1, 'pass')
  writeCandidate(runDir, 'C1')
  writeCandidate(runDir, 'C2')
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass')
  writePevLane(runDir, 'candidates/C2/pev/c', 1, 'pass')
  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  appendDecision(runDir, { type: 'candidate_selection', option: 'select', candidates: ['C1', 'C2'] as never, owner: 'operator' })
  mutateState(runDir, (state) => {
    state.phase = 'validated'
    state.active_candidate = null
    state.comparison_round = 1
    state.basis_digest = basisDigest(runDir)
  })

  // Pack must include pev/a and candidate PEV-C lanes (including dot-containing IDs like C1.1)
  writeCandidate(runDir, 'C1.1')
  writePevLane(runDir, 'candidates/C1.1/pev/c', 1, 'pass')
  const pack = renderDecisionPack(runDir)
  assert.match(pack.markdown, /pev\/a/, 'pack Validation appendix must preserve pev/a')
  assert.match(pack.markdown, /candidates\/C1\/pev\/c/, 'pack Validation appendix must include C1 PEV-C')
  assert.match(pack.markdown, /candidates\/C2\/pev\/c/, 'pack Validation appendix must include C2 PEV-C')
  assert.match(pack.markdown, /candidates\/C1\.1\/pev\/c/, 'pack Validation appendix must include dot-containing candidate IDs')

  // Clean 2-candidate validated run passes structure gate
  const clean = runGate(runDir, 'structure')
  assert.equal(clean.ok, true, `clean 2-candidate validated run should pass structure: ${clean.errors.join('; ')}`)

  // Removing candidates/C2/PLAN.md and candidates/C2/pev/c must FAIL structure gate even though active_candidate is null
  fs.rmSync(path.join(runDir, 'candidates/C2/PLAN.md'))
  fs.rmSync(path.join(runDir, 'candidates/C2/pev/c'), { recursive: true, force: true })
  const missing = runGate(runDir, 'structure')
  assert.equal(missing.ok, false, 'deleting multi-candidate PLAN.md and pev/c must fail structure gate')
  assert.match(missing.errors.join('; '), /candidates\/C2\/PLAN\.md/)
  assert.match(missing.errors.join('; '), /candidates\/C2\/pev\/c/)

  // Corrupt decisions/DECISIONS.md under comparison_round >= 1 must fail closed rather than skipping candidate checks
  fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), '```md\nunclosed fence\n', 'utf8')
  const corruptLedger = runGate(runDir, 'structure')
  assert.equal(corruptLedger.ok, false, 'corrupt DECISIONS.md under comparison_round >= 1 must fail structure gate')
  assert.match(corruptLedger.errors.join('; '), /decisions\/DECISIONS\.md/)
})

test('checkStructure detects Question mismatch and scalar tampering in CRLF CURRENT.md', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const compassFile = path.join(runDir, 'CURRENT.md')
  const original = fs.readFileSync(compassFile, 'utf8')
  const tampered = original
    .replace(/(## Question\r?\n\r?\n)[^\r\n]+/, '$1TAMPERED QUESTION?')
    .replace(/\r?\n/g, '\r\n')
  fs.writeFileSync(compassFile, tampered, 'utf8')
  const mismatch = runGate(runDir, 'structure')
  assert.equal(mismatch.ok, false)
  assert.match(mismatch.errors.join('; '), /CURRENT\.md Question is not derived/)

  const deletedSection = original
    .replace(/## Question[\s\S]*?(?=## )/, '')
    .replace(/\r?\n/g, '\r\n')
  fs.writeFileSync(compassFile, deletedSection, 'utf8')
  const missingQ = runGate(runDir, 'structure')
  assert.equal(missingQ.ok, false)
  assert.match(missingQ.errors.join('; '), /CURRENT\.md Question/)
})

test('appendDecision and appendFeedback preserve backslash-pipe sequences without corrupting G11 tables', () => {
  const runDir = freshRun({ type: 'quick_review' })
  appendDecision(runDir, { type: 'frame_run',
    option: 'confirm',
    note: 'ratio a\\|b ok',
    authorizeCandidates: false,owner: 'operator' })
  appendFeedback(runDir, {
    source: 'human',
    text: 'check x\\|y note',
    evidence: 'path\\|1',
  })
  const rows = decisionRows(runDir)
  assert.equal(rows.length, 1)
  assert.match(rows[0]!.note, /ratio a\\\\\\\|b ok/)
  assert.equal(pendingBlockRequest(runDir), null)
  const frameResult = runGate(runDir, 'frame')
  assert.equal(frameResult.errors.filter(e => /\bG1[01]\b/.test(e)).length, 0, frameResult.errors.join('; '))
})

test('checkFinal rejects FINAL when region brief_digest is missing or non-hex', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  seedDisposition(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  const written = writeBrief(runDir)
  assert.equal(written.ok, true, (written as { errors?: string[] }).errors?.join('; '))
  assert.equal(runGate(runDir, 'final').ok, true, runGate(runDir, 'final').errors.join('; '))

  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(finalPath, 'utf8')

  fs.writeFileSync(finalPath, original.replace(/- brief_digest: [a-f0-9]{64}/, '- brief_digest: FORGED_NON_HEX'), 'utf8')
  const nonHex = runGate(runDir, 'final')
  assert.equal(nonHex.ok, false, 'non-hex brief_digest in FINAL must fail final gate')
  assert.match(nonHex.errors.join('; '), /brief digest does not match/)

  fs.writeFileSync(finalPath, original.replace(/- brief_digest: [a-f0-9]{64}\n?/, ''), 'utf8')
  const missingDigest = runGate(runDir, 'final')
  assert.equal(missingDigest.ok, false, 'missing brief_digest in FINAL must fail final gate')
  assert.match(missingDigest.errors.join('; '), /brief digest does not match/)
})

// BUG-744 regression (the direct-JSON gates share the same diagnostic)
test('directory-swapped basis and sources artifacts fail their gates naming the artifact instead of an errno', () => {
  const basisRun = freshRun()
  writeBasis(basisRun)
  const basisPath = path.join(basisRun, 'basis/basis.json')
  const basisBody = fs.readFileSync(basisPath, 'utf8')
  fs.rmSync(basisPath)
  fs.mkdirSync(basisPath)
  try {
    const result = runGate(basisRun, 'basis')
    assert.equal(result.ok, false)
    const text = result.errors.join('; ')
    assert.match(text, /basis\.json: is a directory, not a regular file/)
    assert.doesNotMatch(text, /EISDIR|illegal operation/i, 'a kernel errno is not a diagnostic')
  } finally {
    fs.rmSync(basisPath, { recursive: true, force: true })
    fs.writeFileSync(basisPath, basisBody)
  }
})

// BUG-744 regression
test('directory-swapped panel/RUBRIC.md fails panel gate and caseFiles.read reports relative artifact path without leaking host absolute path', () => {
  const runDir = freshRun()
  writeFilledBrief(runDir)
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()])
  assert.equal(runGate(runDir, 'panel').ok, true, 'the control panel passes')
  const escape = runDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  for (const rel of ['panel/RUBRIC.md', 'panel/PANEL.md']) {
    const target = path.join(runDir, rel)
    const original = fs.readFileSync(target, 'utf8')
    fs.rmSync(target)
    fs.mkdirSync(target)
    try {
      const gate = runGate(runDir, 'panel')
      assert.equal(gate.ok, false, `a directory-swapped ${rel} must fail the panel gate`)
      const text = gate.errors.join('; ')
      assert.match(text, new RegExp(`${rel.replace(/\//g, '\\/')} is a directory, not a regular file`))
      assert.doesNotMatch(text, new RegExp(escape), `the diagnostic must not leak the host path: ${text}`)
    } finally {
      fs.rmSync(target, { recursive: true, force: true })
      fs.writeFileSync(target, original)
    }
  }

  // The shared reader attributes a directory to the artifact, not the host path.
  const dir = path.join(runDir, 'panel/RUBRIC.md')
  const rubricText = fs.readFileSync(dir, 'utf8')
  fs.rmSync(dir)
  fs.mkdirSync(dir)
  try {
    assert.throws(
      () => caseFiles(runDir).read(dir),
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        return /panel\/RUBRIC\.md: is a directory, not a regular file/.test(message) && !message.includes(runDir)
      },
      'caseFiles.read must report the run-relative artifact',
    )
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.writeFileSync(dir, rubricText)
  }
})

test('the brief gate fails a FINAL that is a directory', () => {
  // The writer (`bsim brief --write`) and the final gate both refuse a same-named
  // directory; the brief gate wrapped its FINAL-region checks in `if (final.isFile)`
  // with no `else if (final.exists)`, so the same replaced deliverable passed and
  // the FINAL region digest/placeholder checks were skipped silently (BUG-760).
  const runDir = freshRun()
  writeBasis(runDir)
  writeScenarios(runDir)
  seedDisposition(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  assert.equal(runGate(runDir, 'brief').ok, true, 'the fixture must start green')

  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.rmSync(finalPath, { recursive: true, force: true })
  fs.mkdirSync(finalPath)

  const result = runGate(runDir, 'brief')
  assert.equal(result.ok, false, 'a FINAL directory is not a deliverable')
  assert.match(result.errors.join('; '), /not a regular file/)
})

test('bsim pack degrades a brief whose state-bound provenance the brief gate rejects', () => {
  // `renderDecisionPack` called `validateBrief` without `state`, so the two
  // state-bound provenance checks (`source_iteration`, `source_basis_digest`)
  // never ran and the page rendered clean for a brief the gate rejects (BUG-759).
  const runDir = freshRun()
  writeBasis(runDir)
  writeScenarios(runDir)
  seedDisposition(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  assert.equal(runGate(runDir, 'brief').ok, true, 'the fixture must start green')
  assert.equal(renderDecisionPack(runDir).degraded, false, 'a valid brief renders clean')

  const file = path.join(runDir, 'assessment/DECISION.json')
  const brief = JSON.parse(fs.readFileSync(file, 'utf8')) as { provenance?: Record<string, unknown> }
  const stale = Number(brief.provenance?.source_iteration ?? 1) + 1
  brief.provenance = { ...(brief.provenance ?? {}), source_iteration: stale }
  fs.writeFileSync(file, JSON.stringify(brief, null, 2), 'utf8')

  const gate = runGate(runDir, 'brief')
  assert.equal(gate.ok, false, 'the gate rejects a stale source_iteration')
  assert.match(gate.errors.join('; '), /source_iteration/)
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, true, 'the page must degrade exactly as the gate rejects')
  assert.match(pack.errors.join('; '), /source_iteration/)
})

// BUG-761 regression
test('final refuses an absolute evidence path even when a same-named file exists in the case', () => {
  // `files.exists(path.join(runDir, '/etc/hosts.md'))` re-anchors the absolute
  // fragment under the case, so a decoy passed while a real in-case absolute
  // path was reported missing (BUG-761).
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  assert.equal(runGate(runDir, 'final').ok, true, 'the fixture must start green')

  fs.mkdirSync(path.join(runDir, 'etc'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'etc/hosts.md'), 'decoy\n', 'utf8')
  const file = path.join(runDir, 'deliverables/FINAL.md')
  const original = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, original.replace(/(\| summary \| B-001 \| none \| DEC-\d+ \| )BP \|/, '$1/etc/hosts.md |'), 'utf8')
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'an absolute evidence path is not a case-relative record')
  assert.match(result.errors.join('; '), /\/etc\/hosts\.md.*not case-relative/)

  // Boundary: a real case-relative evidence file still passes.
  fs.writeFileSync(file, original.replace(/(\| summary \| B-001 \| none \| DEC-\d+ \| )BP \|/, '$1basis/BASIS.md |'), 'utf8')
  assert.equal(runGate(runDir, 'final').ok, true, runGate(runDir, 'final').errors.join('; '))
})

// BUG-775 regression
test('each gate failure names its rule and artifact exactly once', () => {
  // `GrammarError.message` already begins with `${rule}: `, and final/brief
  // prepended the rule again, so one failure read `G18: G18: ...` (BUG-775).
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never })
  const file = path.join(runDir, 'deliverables/FINAL.md')
  const outside = path.join(path.dirname(runDir), 'outside-final.md')
  fs.renameSync(file, outside)
  fs.symlinkSync(outside, file)

  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false)
  for (const line of result.errors) {
    assert.doesNotMatch(line, /^(G\d+): \1: /, `rule named twice: ${line}`)
  }
  assert.ok(result.errors.some(line => /^G18: .*FINAL\.md/.test(line)), result.errors.join('; '))
})

// BUG-757 regression
test('final resolves D-ID status by header and refuses a rejected judgment', () => {
  // `didStatuses` read `cells[6]` while the register is parsed by header. A legal
  // column reorder put `plan_effect` (accepted) in that cell, so a rejected
  // judgment closed as settled (BUG-757).
  const runDir = freshRun()
  seedDisposition(runDir)
  writeBasis(runDir)
  writeFinal(runDir, { sections: [...FINAL_SECTIONS, 'Open gaps'] as never, body: 'The judgment D-001 holds.' })
  fs.writeFileSync(path.join(runDir, 'assessment/DECISIONS.md'), [
    '# Decisions',
    '',
    '| D-ID | claim / judgment | basis_refs | evidence_refs | confidence | impact | plan_effect | reviewer | status |',
    '|---|---|---|---|---|---|---|---|---|',
    '| D-001 | expand | B-001 | SRC-001 | 3 | high | accepted | ana | rejected |',
    '',
  ].join('\n'), 'utf8')
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'a rejected judgment cannot support FINAL')
  assert.match(result.errors.join('; '), /D-001/)
  assert.match(result.errors.join('; '), /rejected/)
})

// BUG-775 regression (panel half)
test('a panel verdict failure names its file once, never as a bare basename plus full path', () => {
  const runDir = freshRun()
  writePanel(runDir, [writtenVerdict(), writtenVerdict(), writtenVerdict()] as never)
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/cfo.json'), '{"lens":', 'utf8')

  const result = runGate(runDir, 'panel')
  assert.equal(result.ok, false)
  const lines = result.errors.join('\n')
  assert.match(lines, /panel\/verdicts\/cfo\.json is not valid JSON/)
  assert.doesNotMatch(lines, /cfo\.json: panel\/verdicts\/cfo\.json/)
  assert.doesNotMatch(lines, /Unexpected end of JSON input/)
})

// BUG-775 regression (sources half)
test('a sources failure names its file once, keeping the <rel>: <detail> shape', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  fs.rmSync(path.join(runDir, 'basis/sources.json'), { force: true })
  fs.mkdirSync(path.join(runDir, 'basis/sources.json'))
  const result = runGate(runDir, 'sources')
  assert.equal(result.ok, false)
  const lines = result.errors.join('\n')
  assert.doesNotMatch(lines, /basis\/sources\.json: basis\/sources\.json/)
  assert.match(lines, /basis\/sources\.json:/)
})

test('PEV anti-tamper rejects a bounded for-loop write to VALIDATE', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  confirmFrame(runDir)
  writeBasis(runDir)
  mutateState(runDir, (state) => { state.phase = 'basis'; state.status = 'draft_by_agent'; state.basis_digest = basisDigest(runDir) })
  appendDecision(runDir, { type: 'basis_authorize', option: 'approve', digest: basisDigest(runDir), owner: 'operator' })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  mutateState(runDir, (state) => { state.phase = 'reviewed'; state.status = 'human_review_needed' })
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pev-loop-home-'))
  const lead = 'session-pev-loop-lead'
  const validator = '91a2b3c4-1111-4222-8333-444455556777'
  const workspace = path.dirname(runDir)
  const sessions = path.join(home, 'sessions', '--group--')
  const writeSession = (id: string, events: unknown[]) => {
    const dir = path.join(sessions, id)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), events.map(event => JSON.stringify(event)).join('\n') + '\n')
  }
  writeSession(lead, [
    { type: 'session', id: lead, agentPreset: 'lead', cwd: workspace, workingDirectory: runDir },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'subagent/catalog', data: { version: 0, childId: validator, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
    { type: 'tool/call', data: { message: { name: 'bash', input: { command: 'for target in pev/a/iter-1/VALIDATE.md; do printf "tampered" > "$target"; done' } } } },
    { type: 'turn/end' },
  ])
  writeSession(validator, [
    { type: 'session', id: validator, agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: lead, origin: 'subagent', delegationDepth: 1 },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'turn/end' },
  ])
  mutateState(runDir, (state) => { state.session_id = lead })
  const oldHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const result = runGate(runDir, 'pev')
    assert.equal(result.ok, false)
    assert.match(result.errors.join('; '), /Lead session directly modified VALIDATE\.md/)
  } finally {
    if (oldHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = oldHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

// BUG-969 regression
test('panel gate rejects negated and contradictory unanimous consensus prose', () => {
  const cases: string[] = [
    'All three seats decline to support the plan.',
    'Neither CFO nor ops supports launch.',
    'Zero panelists support this proposal.',
    'The panel conditionally supports launch.',
    'Do the seats support launch? No.',
    'All three seats do not support proceeding.',
    'All three seats cannot support this plan.',
    'The panel does not support launch.',
    '三席一致不同意推进。',
    '三席不予支持。',
    '无人支持该方案。',
  ]
  for (const consensus of cases) {
    const runDir = freshRun({ type: 'stress_test' })
    writeFilledBrief(runDir)
    writePanel(runDir, [
      writtenVerdict({ verdict: 'support' }),
      writtenVerdict({ verdict: 'support' }),
      writtenVerdict({ verdict: 'support' }),
    ])
    fs.writeFileSync(
      path.join(runDir, 'panel/PANEL.md'),
      `# PANEL\n\nConsensus: ${consensus}\nDissent: none.\nConditions: none.\nUnanswered: none.\n`,
      'utf8',
    )
    assert.equal(runGate(runDir, 'panel').ok, false, `unanimous support must reject: ${consensus}`)
  }
  const okRun = freshRun({ type: 'stress_test' })
  writeFilledBrief(okRun)
  writePanel(okRun, [
    writtenVerdict({ verdict: 'support' }),
    writtenVerdict({ verdict: 'support' }),
    writtenVerdict({ verdict: 'support' }),
  ])
  fs.writeFileSync(
    path.join(okRun, 'panel/PANEL.md'),
    '# PANEL\n\nConsensus: All three seats support proceeding.\nDissent: none.\nConditions: monitor churn.\nUnanswered: none.\n',
    'utf8',
  )
  assert.equal(runGate(okRun, 'panel').ok, true)
})

// BUG-970 regression
test('panel gate rejects contradictory oppose and conditional consensus prose', () => {
  const oppRun = freshRun({ type: 'stress_test' })
  writeFilledBrief(oppRun)
  writePanel(oppRun, [
    writtenVerdict({ verdict: 'oppose' }),
    writtenVerdict({ verdict: 'oppose' }),
    writtenVerdict({ verdict: 'oppose' }),
  ])
  fs.writeFileSync(
    path.join(oppRun, 'panel/PANEL.md'),
    '# PANEL\n\nConsensus: All three seats oppose, though CFO supports proceeding.\nDissent: none.\nConditions: none.\nUnanswered: none.\n',
    'utf8',
  )
  assert.equal(runGate(oppRun, 'panel').ok, false, 'oppose consensus must reject positive support clause')

  const condRun = freshRun({ type: 'stress_test' })
  writeFilledBrief(condRun)
  writePanel(condRun, [
    writtenVerdict({ verdict: 'conditional' }),
    writtenVerdict({ verdict: 'conditional' }),
    writtenVerdict({ verdict: 'conditional' }),
  ])
  fs.writeFileSync(
    path.join(condRun, 'panel/PANEL.md'),
    '# PANEL\n\nConsensus: All three seats are conditional and reject the launch outright.\nDissent: none.\nConditions: pilot first.\nUnanswered: none.\n',
    'utf8',
  )
  assert.equal(runGate(condRun, 'panel').ok, false, 'conditional consensus must reject outright reject/veto')
})

// BUG-980 regression
test('panel gate rejects strong_oppose when only negated evidence appears in Unanswered', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeFilledBrief(runDir)
  writePanel(runDir, [
    writtenVerdict({ verdict: 'strong_oppose' }),
    writtenVerdict({ verdict: 'strong_oppose' }),
    writtenVerdict({ verdict: 'strong_oppose' }),
  ])
  fs.writeFileSync(
    path.join(runDir, 'panel/PANEL.md'),
    '# PANEL\n\nConsensus: All seats strongly oppose.\nDissent: none.\nConditions: None; abandon completely.\n\n## Unanswered\n\nNo evidence exists for this market.\n',
    'utf8',
  )
  const bad = runGate(runDir, 'panel')
  assert.equal(bad.ok, false)
  assert.match(bad.errors.join('; '), /strong_oppose/)

  fs.writeFileSync(
    path.join(runDir, 'panel/PANEL.md'),
    '# PANEL\n\nConsensus: All seats strongly oppose.\nDissent: none.\nConditions: None; do not rerun; unconditional rejection.\n\n## Unanswered\n\nNo evidence exists for this market.\n',
    'utf8',
  )
  assert.equal(runGate(runDir, 'panel').ok, false, 'do not rerun and unconditional must not count as H1 options')

  fs.writeFileSync(
    path.join(runDir, 'panel/PANEL.md'),
    '# PANEL\n\nConsensus: All seats strongly oppose.\nDissent: none.\nConditions: collect more evidence before any rerun.\n\n## Unanswered\n\nMarket size.\n',
    'utf8',
  )
  assert.equal(runGate(runDir, 'panel').ok, true)
})

function seedBriefReadyCase(runDir: string, phase = 'reviewed'): void {
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  mutateState(runDir, (s) => { s.phase = 'basis'; s.status = 'draft_by_agent'; s.basis_digest = digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writeDefaultPanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  mutateState(runDir, (s) => { s.phase = phase as RunState['phase']; s.status = 'human_review_needed'; s.basis_digest = digest })
}

test('writeBrief refuses or escapes a pending: ask option label and renders escaped change/gap cells', () => {
  const pendingDir = freshRun()
  seedBriefReadyCase(pendingDir)
  const brief = sampleBrief(pendingDir)
  ;(brief.ask as { options: Array<{ label?: string }> }).options[1]!.label = 'pending: x'
  writeBriefFile(pendingDir, brief)
  const written = writeBrief(pendingDir)
  if (written.ok) assert.equal(checkBrief(pendingDir).ok, true, checkBrief(pendingDir).errors.join('; '))
  else assert.ok(written.errors.some(e => /pending/i.test(e)), written.errors.join('; '))

  const btDir = freshRun()
  seedBriefReadyCase(btDir)
  const decBtPath = path.join(btDir, 'assessment/DECISION.json')
  const decBt = JSON.parse(fs.readFileSync(decBtPath, 'utf8')) as { change?: Array<Record<string, unknown>> }
  decBt.change = [{ ...(decBt.change?.[0] ?? {}), variable: 'margin `a', current: '10%', threshold: '5%', effect: 'high', not_computed: true, reason: 'qualitative sensitivity note', unit: '%', period: 'Q1', source: 'calc `b' }]
  fs.writeFileSync(decBtPath, JSON.stringify(decBt, null, 2))
  assert.equal(writeBrief(btDir).ok, true)
  assert.equal(checkBrief(btDir).ok, true, JSON.stringify(checkBrief(btDir).errors))

  const gapDir = freshRun()
  seedBriefReadyCase(gapDir)
  const decGapPath = path.join(gapDir, 'assessment/DECISION.json')
  const decGap = JSON.parse(fs.readFileSync(decGapPath, 'utf8')) as { gaps?: unknown }
  decGap.gaps = [
    { gap: 'CAC: Q1 missing', impact: 'high', owner: 'ops', route_kind: 'evidence', route: 'assume Q1', due: 'H1', critical: false },
    { gap: 'CAC: Q2 missing', impact: 'high', owner: 'ops', route_kind: 'evidence', route: 'assume Q2', due: 'H1', critical: false },
  ]
  fs.writeFileSync(decGapPath, JSON.stringify(decGap, null, 2))
  assert.equal(writeBrief(gapDir).ok, true)
  assert.equal(checkBrief(gapDir).ok, true, JSON.stringify(checkBrief(gapDir).errors))
})

test('reordered assessment/decision ledgers, draft decisions, and must_answer_questions behave consistently', async () => {
  const finalDir = reviewedViaCli('quick_review')
  await runCliInProcess(['decide', finalDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])
  await runCliInProcess(['decide', finalDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  writeFinal(finalDir)
  const finalFile = path.join(finalDir, 'deliverables/FINAL.md')
  fs.writeFileSync(finalFile, fs.readFileSync(finalFile, 'utf8').replace('| summary | B-001 | none | DEC-004 | BP |', '| summary | B-001 | D-001 | DEC-004 | BP |'))
  assert.equal(checkFinal(finalDir).ok, true)
  const assessFile = path.join(finalDir, 'assessment/DECISIONS.md')
  const aLines = fs.readFileSync(assessFile, 'utf8').split('\n')
  const headerAt = aLines.findIndex(l => l.trim().startsWith('|') && /D-ID/i.test(l))
  const headers = (aLines[headerAt] ?? '').split('|').map(c => c.trim()).filter(Boolean)
  const statusAt = headers.indexOf('status')
  const idAt = headers.indexOf('D-ID')
  const order = [statusAt, idAt, ...headers.map((_, i) => i).filter(i => i !== statusAt && i !== idAt)]
  for (let i = headerAt; i < aLines.length; i += 1) {
    if (!(aLines[i] ?? '').trim().startsWith('|')) continue
    const body = (aLines[i] ?? '').split('|').map(c => c.trim()).slice(1, -1)
    aLines[i] = `| ${order.map(pos => body[pos] ?? '').join(' | ')} |`
  }
  fs.writeFileSync(assessFile, aLines.join('\n'))
  assert.equal(runGate(finalDir, 'assessment').ok, true)
  assert.equal(checkFinal(finalDir).ok, true)

  const decFile = path.join(finalDir, 'decisions/DECISIONS.md')
  const origDec = fs.readFileSync(decFile, 'utf8')
  fs.writeFileSync(decFile, origDec.replace(/\| confirmed \|/g, '| draft |'))
  assert.equal(checkFrame(finalDir).ok, false)
  assert.equal(checkAuthorize(finalDir).ok, false)
  assert.equal(checkReview(finalDir).ok, false)
  assert.equal(checkFinal(finalDir).ok, false)

  const reorderDir = freshRun()
  appendDecision(reorderDir, { type: 'frame_run', option: 'confirm', note: 'x', owner: 'operator' })
  const rFile = path.join(reorderDir, 'decisions/DECISIONS.md')
  const rLines = fs.readFileSync(rFile, 'utf8').split('\n').map((line) => {
    if (!line.startsWith('|')) return line
    const cells = line.split('|').map(c => c.trim())
    ;[cells[2], cells[3]] = [cells[3] ?? '', cells[2] ?? '']
    return `| ${cells.slice(1, -1).join(' | ')} |`
  })
  fs.writeFileSync(rFile, rLines.join('\n'))
  assert.equal(decisionRows(reorderDir)[0]?.type, 'frame_run')
  assert.equal(decisionRows(reorderDir)[0]?.phase, 'intake')
  assert.equal(checkFrame(reorderDir).errors.some(e => /frame_run/.test(e)), false)

  const panelDir = decisionReviewedViaCli('decision_review')
  for (const name of fs.readdirSync(path.join(panelDir, 'panel/verdicts')).filter(n => n.endsWith('.json'))) {
    const file = path.join(panelDir, 'panel/verdicts', name)
    const v = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
    v.must_answer_questions = v.must_answer
    delete v.must_answer
    fs.writeFileSync(file, `${JSON.stringify(v, null, 2)}\n`)
  }
  assert.equal(runGate(panelDir, 'panel').ok, true)
})

test('ledger cells escape markdown/CR, runGate hides host paths on read errors, forged briefs fail, and prototype lookups stay total', () => {
  const comments = freshRun()
  appendDecision(comments, { type: 'frame_run', option: 'confirm', note: 'see <!-- draft', owner: 'operator' })
  assert.doesNotThrow(() => decisionRows(comments))
  assert.equal(fs.readFileSync(path.join(comments, 'decisions/DECISIONS.md'), 'utf8').includes('<!--'), false)
  appendDecision(comments, { type: 'research_approve', option: 'revise', note: 'ok\r```\nline2', owner: 'operator' })
  assert.doesNotThrow(() => decisionRows(comments))
  mutateState(comments, (s) => { s.phase = 'basis'; s.status = 'draft_by_agent' })
  appendFeedback(comments, { text: 'check `margin', evidence: 'see `B-1' })
  assert.doesNotThrow(() => pendingBlockRequest(comments))

  const recErrDir = freshRun()
  fs.writeFileSync(path.join(recErrDir, 'state.json'), '{"phase":"intake"}\n')
  fs.rmSync(path.join(recErrDir, 'RUN_RECORD.md'), { force: true })
  fs.mkdirSync(path.join(recErrDir, 'RUN_RECORD.md'))
  const recGate = runGate(recErrDir, 'structure')
  assert.equal(recGate.ok, false)
  assert.match(recGate.errors.join('; '), /RUN_RECORD\.md/)
  assert.equal(recGate.errors.join('; ').includes(recErrDir), false)

  const laneErrDir = freshRun({ type: 'stress_test' })
  mutateState(laneErrDir, (s) => { s.phase = 'simulated'; s.status = 'draft_by_agent' })
  fs.rmSync(path.join(laneErrDir, 'pev/a'), { recursive: true, force: true })
  fs.writeFileSync(path.join(laneErrDir, 'pev/a'), 'not a dir\n')
  const laneGate = runGate(laneErrDir, 'structure')
  assert.equal(laneGate.ok, false)
  assert.match(laneGate.errors.join('; '), /pev\/a/)
  assert.equal(/ENOTDIR|EACCES/.test(laneGate.errors.join('; ')), false)
  assert.equal(laneGate.errors.join('; ').includes(laneErrDir), false)

  const forge = freshRun()
  seedBriefReadyCase(forge)
  appendDecision(forge, { type: 'review_route', option: 'finalize', owner: 'operator' })
  writeFinal(forge)
  appendDecision(forge, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  syncEvidenceHeaders(forge)
  const briefObj = JSON.parse(fs.readFileSync(path.join(forge, 'assessment/DECISION.json'), 'utf8')) as Record<string, unknown>
  const forged = `<!-- bizsim:brief:start -->\n\n## Decision brief\n\n- brief_digest: ${briefDigest(forge, briefObj)}\n\nGo ahead! All risks eliminated!\n\n<!-- bizsim:brief:end -->`
  for (const rel of ['assessment/ASSESSMENT.md', 'deliverables/FINAL.md']) {
    const file = path.join(forge, rel)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/<!-- bizsim:brief:start -->[\s\S]*<!-- bizsim:brief:end -->/, forged))
  }
  assert.equal(runGate(forge, 'brief').ok, false)
  const finalFile = path.join(forge, 'deliverables/FINAL.md')
  fs.writeFileSync(finalFile, fs.readFileSync(finalFile, 'utf8').replace('## Human decision record\n', '## Human decision record\n\n- H2 decision: DEC-002\n'))
  assert.equal(runGate(forge, 'final').ok, false)
  const curFile = path.join(forge, 'CURRENT.md')
  fs.writeFileSync(curFile, fs.readFileSync(curFile, 'utf8').replace(/^- Gate:.*$/m, '- Gate: structure'))
  const sGate = runGate(forge, 'structure')
  assert.equal(sGate.ok, false)
  assert.match(sGate.errors.join('; '), /CURRENT\.md Gate line/)

  const proto = freshRun({ type: 'decision_review' })
  seedBriefReadyCase(proto)
  const basisFile = path.join(proto, 'basis/basis.json')
  const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8')) as BasisJson
  const origRole = basis.items[0]?.role
  if (basis.items[0]) Reflect.set(basis.items[0], 'role', { toString: null })
  fs.writeFileSync(basisFile, JSON.stringify(basis, null, 2))
  const bGate = runGate(proto, 'basis')
  assert.equal(bGate.ok, false)
  assert.equal(bGate.errors.some(l => l.includes('gate crashed')), false)
  assert.match(bGate.errors.join('; '), /role/)
  if (basis.items[0]) {
    if (origRole !== undefined) basis.items[0].role = origRole
    else delete basis.items[0].role
  }
  fs.writeFileSync(basisFile, JSON.stringify(basis, null, 2))
  assert.throws(() => runGate(proto, 'toString/structure'), /unknown gate/)
  const pbFile = path.join(proto, 'panel/brief.md')
  fs.writeFileSync(pbFile, fs.readFileSync(pbFile, 'utf8').replace(/^- Run:.*$/m, ''))
  fs.writeFileSync(path.join(proto, 'panel/verdicts/cfo-dup.json'), fs.readFileSync(path.join(proto, 'panel/verdicts/cfo.json'), 'utf8'))
  const pGate = runGate(proto, 'panel')
  assert.equal(pGate.ok, false)
  assert.match(pGate.errors.join('; '), /Run/)
  assert.match(pGate.errors.join('; '), /repeat lens/)
})

test('closed runs refuse writePanelBrief, writePanelTally, and scaffoldAssessment', () => {
  const runDir = freshRun()
  mutateState(runDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished' })
  assert.equal(writePanelBrief(runDir).ok, false)
  assert.equal(writePanelTally(runDir).ok, false)
  assert.equal(scaffoldAssessment(runDir, { write: true }).ok, false)
})
