import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { basisDigest, planDigest } from '../../packages/bizsim-pack/src/lib/digest.ts'
import { checkPanel } from '../../packages/bizsim-pack/src/lib/gates/panel.ts'
import { projectScenarioTables } from '../../packages/bizsim-pack/src/lib/scenario-render.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { BIZSIM_ERROR_CODES } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import {
  advanceViaCli,
  BP,
  bsim,
  confirmFrame,
  defaultBasisRow,
  initViaCli,
  reviewedViaCli,
  writeBasis,
  writeFrame,
  writePanel,
  writeScenarios,
} from '../helpers/run.ts'

function writeBasisJson(runDir: string, items: Record<string, unknown>[]): void {
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'basis/basis.json'),
    `${JSON.stringify({ schema_version: 1, items }, null, 2)}\n`,
    'utf8',
  )
}

function writeFullBasisMd(runDir: string, extraTail = ''): void {
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  const md = [
    '# Basis',
    '',
    '## Readiness Summary',
    '',
    '| readiness_class | basis_refs | safe_summary | route_or_revisit |',
    '|---|---|---|---|',
    '| base | B-001 | Cash balance ready | none |',
    '',
    '## Basis Items',
    '',
    '| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | frame_ref | route_or_revisit |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    '',
    '## Sources',
    '',
    'Authored note kept verbatim.',
    '',
    '## Coverage',
    '',
    '| item | requirement | state | route |',
    '|---|---|---|---|',
    '| Financial model | required | available | none |',
    '',
    extraTail,
  ].join('\n')
  fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), `${md}\n`, 'utf8')
}

test('lever 1: bsim basis --seed-sources seeds SRC-1 and manifest blind spots idempotently while preserving prose', () => {
  const runDir = initViaCli('quick_review')
  writeFrame(runDir)
  confirmFrame(runDir)
  advanceViaCli(runDir, ['framed', 'basis'])

  const sentinel = '## Author Notes\n\nKeep this prose | untouched.\n'
  writeFullBasisMd(runDir, sentinel)
  writeBasisJson(runDir, [
    {
      basis_id: 'B-001',
      role: 'bp_number',
      source_ref: 'SRC-1',
      value_kind: 'number',
      value: '100',
      unit: 'EUR',
      time_scope: 'now',
      materiality: 'decision_critical',
      use_mode: 'base',
      status: 'usable',
      confidence: 'high',
      frame_ref: '',
      route_or_revisit: 'none',
    },
  ])
  fs.mkdirSync(path.join(runDir, 'input/materials'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'input/materials/manifest.json'),
    `${JSON.stringify({
      schema: 1,
      inboxId: 'inbox-1',
      mode: 'directory',
      sourceName: 'deck.pptx',
      createdAt: '2026-12-27T00:00:00Z',
      summary: { total: 2, converted: 1, rawOnly: 1, scannedPdf: 0, skipped: 0 },
      warnings: [],
      files: [
        { relPath: 'slides.pptx', format: 'pptx', status: 'converted', signals: { imageCount: 2 }, notices: ['pptx_embedded_images'] },
        { relPath: 'raw.xlsx', format: 'xlsx', status: 'raw_only', rawOnly: true, notices: ['raw_only_spreadsheet'] },
      ],
    }, null, 2)}\n`,
    'utf8',
  )

  const first = bsim(['basis', runDir, '--seed-sources', '--write', '--json'])
  assert.equal(first.status, 0, first.stdout + first.stderr)
  const firstJson = JSON.parse(first.stdout) as { ok: boolean; seeded: { seeded_src1: boolean; seeded_coverage: number; changed: boolean } }
  assert.equal(firstJson.ok, true)
  assert.equal(firstJson.seeded.seeded_src1, true)
  assert.equal(firstJson.seeded.seeded_coverage, 2)

  const sourcesJson = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')) as {
    sources: Array<{ source_id: string; kind: string; sha256: string }>
  }
  const state = readState(runDir)
  assert.equal(sourcesJson.sources[0]?.source_id, 'SRC-1')
  assert.equal(sourcesJson.sources[0]?.kind, 'bp')
  assert.equal(sourcesJson.sources[0]?.sha256, state.bp_sha256)

  const mdAfterFirst = fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8')
  assert.ok(mdAfterFirst.includes('Authored note kept verbatim.'))
  assert.ok(mdAfterFirst.includes('Keep this prose | untouched.'))
  assert.ok(mdAfterFirst.includes('slides.pptx (pptx_embedded_images)'))
  assert.ok(mdAfterFirst.includes('raw.xlsx (raw_only_spreadsheet)'))

  // sources gate must pass on seeded SRC-1 + blind-spot disclosures.
  const srcCheck = bsim(['check', runDir, '--gate', 'sources', '--json'])
  assert.equal(srcCheck.status, 0, srcCheck.stdout + srcCheck.stderr)

  // Second run is strictly idempotent.
  const second = bsim(['basis', runDir, '--seed-sources', '--json'])
  assert.equal(second.status, 0, second.stdout + second.stderr)
  const secondJson = JSON.parse(second.stdout) as { changed: boolean; seeded_src1: boolean; seeded_coverage: number }
  assert.equal(secondJson.changed, false)
  assert.equal(secondJson.seeded_src1, false)
  assert.equal(secondJson.seeded_coverage, 0)
  assert.equal(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'), mdAfterFirst)

  // Negative: drifted SRC-1 sha256 fails closed with coded non-zero error.
  const firstSource = sourcesJson.sources[0]
  assert.ok(firstSource)
  firstSource.sha256 = '0'.repeat(64)
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), `${JSON.stringify(sourcesJson, null, 2)}\n`, 'utf8')
  const drifted = bsim(['basis', runDir, '--seed-sources', '--json'])
  assert.equal(drifted.status, 2)
  assert.equal((JSON.parse(drifted.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)
})

test('lever 1b: bsim basis --write re-projects ## Sources from basis/sources.json (single owner)', () => {
  const runDir = initViaCli('quick_review')
  writeFrame(runDir)
  confirmFrame(runDir)
  advanceViaCli(runDir, ['framed', 'basis'])
  writeFullBasisMd(runDir)
  writeBasisJson(runDir, [
    {
      basis_id: 'B-001',
      role: 'bp_number',
      source_ref: 'SRC-1',
      value_kind: 'number',
      value: '100',
      unit: 'EUR',
      time_scope: 'now',
      materiality: 'decision_critical',
      use_mode: 'base',
      status: 'usable',
      confidence: 'high',
      frame_ref: '',
      route_or_revisit: 'none',
    },
  ])
  const seeded = bsim(['basis', runDir, '--seed-sources', '--write', '--json'])
  assert.equal(seeded.status, 0, seeded.stdout + seeded.stderr)

  const sourcesPath = path.join(runDir, 'basis/sources.json')
  const sourcesJson = JSON.parse(fs.readFileSync(sourcesPath, 'utf8')) as { sources: Array<Record<string, unknown>> }
  const first = sourcesJson.sources[0]
  assert.ok(first)
  first.owner = 'founder'
  fs.writeFileSync(sourcesPath, `${JSON.stringify(sourcesJson, null, 2)}\n`, 'utf8')

  const projected = bsim(['basis', runDir, '--write', '--json'])
  assert.equal(projected.status, 0, projected.stdout + projected.stderr)
  const md = fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8')
  assert.match(md, /\| SRC-1 \| bp \| input\/BP\.md \| founder \|/)
  const check = bsim(['check', runDir, '--gate', 'sources', '--json'])
  assert.equal(check.status, 0, check.stdout + check.stderr)

  // No sources.json: --write still succeeds and leaves ## Sources unchanged.
  const mdBeforeAbsent = fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8')
  fs.rmSync(sourcesPath)
  const absent = bsim(['basis', runDir, '--write', '--json'])
  assert.equal(absent.status, 0, absent.stdout + absent.stderr)
  assert.equal(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'), mdBeforeAbsent)

  // Malformed JSON and a non-1 schema fail closed without touching the markdown.
  fs.writeFileSync(sourcesPath, '{ not json\n', 'utf8')
  const malformed = bsim(['basis', runDir, '--write', '--json'])
  assert.equal(malformed.status, 2)
  assert.equal(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'), mdBeforeAbsent)
  fs.writeFileSync(sourcesPath, JSON.stringify({ schema: 2, sources: [] }), 'utf8')
  const badSchema = bsim(['basis', runDir, '--write', '--json'])
  assert.equal(badSchema.status, 2)
  assert.equal(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'), mdBeforeAbsent)
})

test('lever 2: bsim calc --project updates Derived Metrics and Scenario Matrix idempotently preserving prose and judgment columns', () => {
  const runDir = initViaCli('quick_review')
  writeBasis(runDir, [
    defaultBasisRow('B-001'),
    defaultBasisRow('B-002'),
  ])
  writeScenarios(runDir)

  const scenariosPath = path.join(runDir, 'scenarios/SCENARIOS.md')
  const modelPath = path.join(runDir, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as {
    scenarios: Array<Record<string, unknown>>
    derived: Array<Record<string, unknown>>
  }
  const derived0 = model.derived[0]
  assert.ok(derived0)
  derived0.inputs = { cash: 'B-001', monthly_burn: 'B-002' }
  model.scenarios = [
    { id: 'base' },
    { id: 'downside', overrides: { 'B-002': 240 } },
  ]
  fs.writeFileSync(modelPath, `${JSON.stringify(model, null, 2)}\n`, 'utf8')

  const seededMd = [
    '# Scenarios',
    '',
    '## Driver Tree',
    '',
    '| driver_id | formula | input_basis_refs |',
    '|---|---|---|',
    '| D1 | cash / monthly_burn | B-001, B-002 |',
    '',
    '## Derived Metrics',
    '',
    'Intro prose kept intact.',
    '',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '| M1 | cash / burn | calc.runway.v1 | B-001, B-002 | 999 | months | Q1 2027 |',
    '',
    '## Scenario Matrix',
    '',
    '| scenario | outputs | trigger | human_owner |',
    '|---|---|---|---|',
    '| base | old=999 | baseline plan | CFO |',
    '| downside | old=888 | burn doubles | CEO |',
    '',
    '## Notes',
    '',
    'Surrounding scenario note stays verbatim.',
    '',
  ].join('\n')
  fs.writeFileSync(scenariosPath, seededMd, 'utf8')

  const first = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(first.status, 0, first.stdout + first.stderr)
  const firstJson = JSON.parse(first.stdout) as {
    ok: boolean
    projection: { changed: boolean; projected_derived: number; projected_scenarios: number }
  }
  assert.equal(firstJson.ok, true)
  assert.equal(firstJson.projection.changed, true)
  assert.equal(firstJson.projection.projected_derived, 1)
  assert.equal(firstJson.projection.projected_scenarios, 2)

  const afterFirst = fs.readFileSync(scenariosPath, 'utf8')
  assert.ok(afterFirst.includes('Intro prose kept intact.'))
  assert.ok(afterFirst.includes('Surrounding scenario note stays verbatim.'))
  assert.ok(afterFirst.includes('| M1 | cash / burn | calc.runway.v1 | B-001, B-002 | 1 | months | Q1 2027 |'))
  assert.ok(afterFirst.includes('| base | M1=1 months | baseline plan | CFO |'))
  assert.ok(afterFirst.includes('| downside | M1=0.5 months (delta -0.5) | burn doubles | CEO |'))

  const gateCheck = bsim(['check', runDir, '--gate', 'scenario', '--json'])
  assert.equal(gateCheck.status, 0, gateCheck.stdout + gateCheck.stderr)

  // Second run is strictly idempotent.
  const second = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(second.status, 0, second.stdout + second.stderr)
  assert.equal((JSON.parse(second.stdout) as { projection: { changed: boolean } }).projection.changed, false)
  assert.equal(fs.readFileSync(scenariosPath, 'utf8'), afterFirst)

  // Negative: corrupt model.json returns coded non-zero error without touching SCENARIOS.md.
  fs.writeFileSync(modelPath, '{broken json', 'utf8')
  const bad = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(bad.status, 2)
  assert.equal((JSON.parse(bad.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)
  assert.equal(fs.readFileSync(scenariosPath, 'utf8'), afterFirst)
})

test('lever 3: bsim scaffold prefills assessment, pev, candidate, and final headers idempotently and refuses pre-H2 final', () => {
  const runDir = initViaCli('decision_review')
  writeFrame(runDir)
  confirmFrame(runDir)
  advanceViaCli(runDir, ['framed', 'basis'])
  writeBasis(runDir)
  const expectedBasisDigest = basisDigest(runDir)

  // Assessment scaffold (preview then write then idempotent repeat).
  const aPreview = bsim(['scaffold', 'assessment', runDir, '--json'])
  assert.equal(aPreview.status, 0, aPreview.stdout + aPreview.stderr)
  assert.equal((JSON.parse(aPreview.stdout) as { wrote: boolean }).wrote, false)
  assert.equal(fs.existsSync(path.join(runDir, 'assessment/ASSESSMENT.md')), false)

  const aWrite = bsim(['scaffold', 'assessment', runDir, '--write', '--json'])
  assert.equal(aWrite.status, 0, aWrite.stdout + aWrite.stderr)
  const assessmentPath = path.join(runDir, 'assessment/ASSESSMENT.md')
  const authoredAssessment = fs.readFileSync(assessmentPath, 'utf8').replace('<Cite settled D-IDs (accepted/revised) and key Basis refs.>', 'Custom conclusion line.')
  fs.writeFileSync(assessmentPath, authoredAssessment, 'utf8')

  const aSecond = bsim(['scaffold', 'assessment', runDir, '--write', '--json'])
  assert.equal(aSecond.status, 0, aSecond.stdout + aSecond.stderr)
  assert.equal((JSON.parse(aSecond.stdout) as { changed: boolean }).changed, false)
  assert.ok(fs.readFileSync(assessmentPath, 'utf8').includes(expectedBasisDigest))
  assert.ok(fs.readFileSync(assessmentPath, 'utf8').includes('Custom conclusion line.'))

  // PEV-A scaffold + preserve existing VALIDATE.md.
  const pevA = bsim(['scaffold', 'pev', runDir, '--lane', 'a', '--write', '--json'])
  assert.equal(pevA.status, 0, pevA.stdout + pevA.stderr)
  const valAPath = path.join(runDir, 'pev/a/iter-1/VALIDATE.md')
  assert.ok(fs.readFileSync(valAPath, 'utf8').includes(expectedBasisDigest))
  fs.writeFileSync(valAPath, `${fs.readFileSync(valAPath, 'utf8')}\nValidator authored note.\n`, 'utf8')
  const pevASecond = bsim(['scaffold', 'pev', runDir, '--lane', 'a', '--write', '--json'])
  assert.equal(pevASecond.status, 0, pevASecond.stdout + pevASecond.stderr)
  assert.ok(fs.readFileSync(valAPath, 'utf8').includes('Validator authored note.'))

  // Candidate scaffold + PEV-C digest prefill.
  const cand = bsim(['scaffold', 'candidate', runDir, '--candidate', 'C1', '--level', 'draft', '--write', '--json'])
  assert.equal(cand.status, 0, cand.stdout + cand.stderr)
  const candPlanPath = path.join(runDir, 'candidates/C1/PLAN.md')
  const cDigest = planDigest(runDir, 'C1')
  assert.ok(fs.readFileSync(candPlanPath, 'utf8').includes('- plan_level: draft'))
  assert.ok(fs.readFileSync(candPlanPath, 'utf8').includes(expectedBasisDigest))

  const pevC = bsim(['scaffold', 'pev', runDir, '--lane', 'c', '--candidate', 'C1', '--write', '--json'])
  assert.equal(pevC.status, 0, pevC.stdout + pevC.stderr)
  assert.ok(fs.readFileSync(path.join(runDir, 'candidates/C1/pev/c/iter-1/PLAN.md'), 'utf8').includes(cDigest))

  // Negative: iter-4 refused (max 3 attempts); invalid lane refused; pre-H2 final refused.
  const badIter = bsim(['scaffold', 'pev', runDir, '--lane', 'a', '--iter', '4', '--write', '--json'])
  assert.equal(badIter.status, 2)
  assert.equal((JSON.parse(badIter.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)

  const badLane = bsim(['scaffold', 'pev', runDir, '--lane', 'z', '--write', '--json'])
  assert.equal(badLane.status, 2)
  assert.equal((JSON.parse(badLane.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)

  const preH2 = bsim(['scaffold', 'final', runDir, '--write', '--json'])
  assert.equal(preH2.status, 2)
  assert.equal((JSON.parse(preH2.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)
})

test('lever 4: bsim panel brief generates anti-anchored brief and panel tally writes deterministic PANEL.md without averaging', () => {
  const runDir = initViaCli('stress_test')
  writeFrame(runDir)
  writeBasis(runDir, [
    defaultBasisRow('B-001'),
    defaultBasisRow('B-002'),
  ])
  writeScenarios(runDir)
  const modelPath = path.join(runDir, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as {
    scenarios: Array<Record<string, unknown>>
    derived: Array<Record<string, unknown>>
  }
  const derived0 = model.derived[0]
  assert.ok(derived0)
  derived0.inputs = { cash: 'B-001', monthly_burn: 'B-002' }
  model.scenarios = [{ id: 'base' }, { id: 'upside', overrides: { 'B-002': 60 } }]
  fs.writeFileSync(modelPath, `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  assert.equal(bsim(['calc', runDir]).status, 0)

  const briefRes = bsim(['panel', 'brief', runDir, '--write', '--json'])
  assert.equal(briefRes.status, 0, briefRes.stdout + briefRes.stderr)
  const briefText = fs.readFileSync(path.join(runDir, 'panel/brief.md'), 'utf8')
  assert.ok(briefText.includes(`- Run: ${path.basename(runDir)}`))
  assert.ok(briefText.includes('B-001'))
  assert.ok(briefText.includes('base'))
  assert.doesNotMatch(briefText, /\b(?:conditional_go|no_go|strong_support|strong_oppose)\b/i)

  const briefRepeat = bsim(['panel', 'brief', runDir, '--write', '--json'])
  assert.equal(briefRepeat.status, 0)
  assert.equal((JSON.parse(briefRepeat.stdout) as { changed: boolean }).changed, false)

  // Seed 3 split verdicts cleanly, replacing PANEL.md with a custom extra section.
  writePanel(runDir)
  const verdictsDir = path.join(runDir, 'panel/verdicts')
  fs.rmSync(verdictsDir, { recursive: true, force: true })
  fs.mkdirSync(verdictsDir, { recursive: true })
  const baseVerdict = {
    confidence: 4,
    top_strengths: ['clear demand'],
    top_risks: ['burn spike risk'],
    must_answer: ['what breaks payback?'],
    kill_criteria: ['runway < 6 months'],
    basis_refs: ['B-001'],
  }
  fs.writeFileSync(path.join(verdictsDir, 'cfo.json'), `${JSON.stringify({ ...baseVerdict, lens: 'cfo', verdict: 'strong_oppose' }, null, 2)}\n`)
  fs.writeFileSync(path.join(verdictsDir, 'market.json'), `${JSON.stringify({ ...baseVerdict, lens: 'market', verdict: 'support', kill_criteria: [] }, null, 2)}\n`)
  fs.writeFileSync(path.join(verdictsDir, 'ops.json'), `${JSON.stringify({ ...baseVerdict, lens: 'ops', verdict: 'conditional' }, null, 2)}\n`)
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n\n## Consensus\n\n<TBD>\n\n## Dissent\n\n<TBD>\n\n## Conditions\n\n<TBD>\n\n## Unanswered\n\n<TBD>\n\n## Chair Note\n\nPreserve me verbatim.\n', 'utf8')

  const tallyRes = bsim(['panel', 'tally', runDir, '--write', '--json'])
  assert.equal(tallyRes.status, 0, tallyRes.stdout + tallyRes.stderr)
  const tallyJson = JSON.parse(tallyRes.stdout) as { ok: boolean; seats: number; unanimous: boolean; wrote: boolean }
  assert.equal(tallyJson.ok, true)
  assert.equal(tallyJson.seats, 3)
  assert.equal(tallyJson.unanimous, false)
  assert.equal(tallyJson.wrote, true)

  const panelText = fs.readFileSync(path.join(runDir, 'panel/PANEL.md'), 'utf8')
  assert.ok(panelText.includes('Split ('))
  assert.ok(panelText.includes('H1 options: request more evidence, rerun, or conditional progression.'))
  assert.ok(panelText.includes('Preserve me verbatim.'))
  assert.deepEqual(checkPanel(runDir), { ok: true, errors: [] })

  // Idempotent repeat.
  const tallyRepeat = bsim(['panel', 'tally', runDir, '--write', '--json'])
  assert.equal(tallyRepeat.status, 0)
  assert.equal((JSON.parse(tallyRepeat.stdout) as { changed: boolean }).changed, false)

  // Negative: <3 verdicts fails closed with coded error.
  fs.rmSync(path.join(verdictsDir, 'ops.json'))
  const tooFew = bsim(['panel', 'tally', runDir, '--json'])
  assert.equal(tooFew.status, 2)
  assert.equal((JSON.parse(tooFew.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)
})

test('lever 5: bsim init reads _run-settings.json when --type omitted, and brief --sync-final syncs FINAL.md sections', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-init-settings-'))
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
  fs.writeFileSync(
    path.join(ws, 'runs/_run-settings.json'),
    `${JSON.stringify({ v: 1, pace: 'medium', evidence: 'auto', output: 'auto', locale: 'en' }, null, 2)}\n`,
    'utf8',
  )
  const initRes = bsim(['init', '--workspace', ws, '--slug', 'from-settings', '--bp', BP])
  assert.equal(initRes.status, 0, initRes.stderr)
  const created = JSON.parse(initRes.stdout) as { run_type: string; language: string }
  assert.equal(created.run_type, 'stress_test')
  assert.equal(created.language, 'en')

  // Negative: pace="auto" cannot omit --type.
  fs.writeFileSync(
    path.join(ws, 'runs/_run-settings.json'),
    `${JSON.stringify({ v: 1, pace: 'auto', evidence: 'auto', output: 'auto', locale: 'zh' }, null, 2)}\n`,
    'utf8',
  )
  const missingPace = bsim(['init', '--workspace', ws, '--slug', 'needs-type', '--bp', BP])
  assert.notEqual(missingPace.status, 0)
  assert.match(missingPace.stderr, /missing --type/)

  // Negative: corrupt _run-settings.json fails closed when --type omitted.
  fs.writeFileSync(path.join(ws, 'runs/_run-settings.json'), '{not json', 'utf8')
  const badSettings = bsim(['init', '--workspace', ws, '--slug', 'corrupt-settings', '--bp', BP])
  assert.notEqual(badSettings.status, 0)
  assert.match(badSettings.stderr, /not valid JSON|unreadable/)

  // FINAL.md mechanical section sync (with scaffold final + brief --sync-final).
  const runDir = reviewedViaCli('quick_review')
  const routeRes = bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])
  assert.equal(routeRes.status, 0, routeRes.stdout + routeRes.stderr)
  const dispRes = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  assert.equal(dispRes.status, 0, dispRes.stdout + dispRes.stderr)

  const scaffoldFinalRes = bsim(['scaffold', 'final', runDir, '--write', '--json'])
  assert.equal(scaffoldFinalRes.status, 0, scaffoldFinalRes.stdout + scaffoldFinalRes.stderr)
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.writeFileSync(
    finalPath,
    fs.readFileSync(finalPath, 'utf8').replace('## Decision question\n', '## Decision question\n\nAuthored question stays verbatim.\n'),
    'utf8',
  )

  const syncFirst = bsim(['brief', runDir, '--sync-final', '--json'])
  assert.equal(syncFirst.status, 0, syncFirst.stdout + syncFirst.stderr)
  const syncJson = JSON.parse(syncFirst.stdout) as { ok: boolean; final_updated: string[] }
  assert.equal(syncJson.ok, true)
  assert.ok(syncJson.final_updated.includes('Scenario table'))
  assert.ok(syncJson.final_updated.includes('Human decision record'))

  const afterSync = fs.readFileSync(finalPath, 'utf8')
  assert.ok(afterSync.includes('- outcome_kind: adopted'))
  assert.ok(afterSync.includes('Authored question stays verbatim.'))
  assert.ok(afterSync.includes('DEC-001'))
  assert.ok(afterSync.includes('M1=1 months'))

  // Idempotent second run.
  const syncSecond = bsim(['brief', runDir, '--sync-final', '--json'])
  assert.equal(syncSecond.status, 0, syncSecond.stdout + syncSecond.stderr)
  assert.deepEqual((JSON.parse(syncSecond.stdout) as { final_updated: string[] }).final_updated, [])
  assert.equal(fs.readFileSync(finalPath, 'utf8'), afterSync)
})

test('regression: non-applicable what-if preserves intro prose and header-only Derived Metrics table', () => {
  const runDir = initViaCli('quick_review')
  writeBasis(runDir, [defaultBasisRow('B-001')])
  const reason = 'Industrial cashflow model uses no closed EUR SaaS formula'
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'scenarios/model.json'),
    `${JSON.stringify({
      schema_version: 1,
      drivers: [],
      scenarios: [],
      derived: [],
      derived_not_applicable_reason: reason,
    }, null, 2)}\n`,
    'utf8',
  )
  const scenariosPath = path.join(runDir, 'scenarios/SCENARIOS.md')
  fs.writeFileSync(
    scenariosPath,
    [
      '# Scenarios',
      '',
      '## Driver Tree',
      '',
      '| driver_id | formula | input_basis_refs |',
      '|---|---|---|',
      '| D1 | direct cash balance | B-001 |',
      '',
      '## Derived Metrics',
      '',
      'Authored intro prose stays intact.',
      '',
      '## Scenario Matrix',
      '',
      '| scenario | outputs | trigger | human_owner | no_alternative_reason |',
      '|---|---|---|---|---|',
      '| base | manual review | cash < 0 | CFO | Single baseline plan |',
      '',
    ].join('\n'),
    'utf8',
  )

  const first = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(first.status, 0, first.stdout + first.stderr)
  const afterFirst = fs.readFileSync(scenariosPath, 'utf8')
  assert.ok(afterFirst.includes('Authored intro prose stays intact.'))
  assert.ok(afterFirst.includes('| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |'))
  assert.ok(afterFirst.includes(`Not applicable: ${reason}`))

  const gateCheck = bsim(['check', runDir, '--gate', 'scenario', '--json'])
  assert.equal(gateCheck.status, 0, gateCheck.stdout + gateCheck.stderr)

  const second = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(second.status, 0, second.stdout + second.stderr)
  assert.equal((JSON.parse(second.stdout) as { projection: { changed: boolean } }).projection.changed, false)
  assert.equal(fs.readFileSync(scenariosPath, 'utf8'), afterFirst)
})

test('regression: brief --sync-final preserves Scenario table narrative prose when no table exists yet', () => {
  const runDir = reviewedViaCli('quick_review')
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['scaffold', 'final', runDir, '--write', '--json']).status, 0)

  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.writeFileSync(
    finalPath,
    fs.readFileSync(finalPath, 'utf8').replace(
      '## Scenario table\n',
      '## Scenario table\n\nNarrative explanation stays verbatim.\n',
    ),
    'utf8',
  )
  const syncRes = bsim(['brief', runDir, '--sync-final', '--json'])
  assert.equal(syncRes.status, 0, syncRes.stdout + syncRes.stderr)
  const after = fs.readFileSync(finalPath, 'utf8')
  assert.ok(after.includes('Narrative explanation stays verbatim.'))
  assert.ok(after.includes('| scenario | outputs |'))
  assert.ok(after.includes('M1=1 months'))
})

test('regression: multi-period-cashflow projection handles missing outputs column, positive_from_start, preflight, and malformed summary', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cf-project-'))
  const initRes = bsim(['init', '--workspace', ws, '--slug', 'cf-proj', '--bp', BP, '--type', 'quick_review', '--method', 'multi-period-cashflow'])
  assert.equal(initRes.status, 0, initRes.stderr)
  const runDir = path.join(ws, 'runs/case-cf-proj')
  writeBasis(runDir, [defaultBasisRow('B-001')])

  const tsPath = path.join(runDir, 'scenarios/timeseries.json')
  const scenariosPath = path.join(runDir, 'scenarios/SCENARIOS.md')
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  const rawTs = `${JSON.stringify({
    schema: 'bizsim-timeseries/1',
    currency: 'EUR',
    period_unit: 'month',
    horizon_periods: 3,
    opening_cash_basis_ref: 'B-001',
    safety_buffer: 0,
    strategies: [
      {
        id: 'base',
        periods: [
          { t: 1, revenue: 100, cogs: 20, fixed_opex: 30 },
          { t: 2, revenue: 120, cogs: 20, fixed_opex: 30 },
          { t: 3, revenue: 140, cogs: 20, fixed_opex: 30 },
        ],
      },
    ],
  }, null, 2)}\n`
  fs.writeFileSync(tsPath, rawTs, 'utf8')

  // Preflight failure when ## Scenario Matrix is missing must not mutate timeseries.json.
  fs.writeFileSync(scenariosPath, '# Scenarios\n\n## Notes\n\nNo matrix yet.\n', 'utf8')
  const preflightFail = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(preflightFail.status, 2)
  assert.equal((JSON.parse(preflightFail.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)
  assert.equal(fs.readFileSync(tsPath, 'utf8'), rawTs)

  // Spec-legal cashflow Scenario Matrix without an `outputs` column.
  fs.writeFileSync(
    scenariosPath,
    [
      '# Scenarios',
      '',
      '## Scenario Matrix',
      '',
      '| scenario | trigger | human_owner | no_alternative_reason |',
      '|---|---|---|---|',
      '| base | revenue drop | CFO | Baseline cashflow plan |',
      '',
      '## Notes',
      '',
      'Cashflow prose stays verbatim.',
      '',
    ].join('\n'),
    'utf8',
  )
  const first = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(first.status, 0, first.stdout + first.stderr)
  const afterFirst = fs.readFileSync(scenariosPath, 'utf8')
  assert.ok(afterFirst.includes('Cashflow prose stays verbatim.'))
  assert.ok(afterFirst.includes('| scenario | trigger | human_owner | no_alternative_reason | outputs |'))
  assert.ok(afterFirst.includes('payback=positive_from_start'))
  assert.ok(afterFirst.includes('cumulative_net_cash='))
  assert.ok(!afterFirst.includes('payback=none'))

  const gateRes = bsim(['check', runDir, '--gate', 'scenario', '--json'])
  assert.equal(gateRes.status, 0, gateRes.stdout + gateRes.stderr)

  const second = bsim(['calc', runDir, '--project', '--json'])
  assert.equal(second.status, 0, second.stdout + second.stderr)
  assert.equal((JSON.parse(second.stdout) as { projection: { changed: boolean } }).projection.changed, false)
  assert.equal(fs.readFileSync(scenariosPath, 'utf8'), afterFirst)

  // Malformed empty computed.summary fails closed without touching SCENARIOS.md or FINAL.md.
  const parsedTs = JSON.parse(fs.readFileSync(tsPath, 'utf8')) as {
    strategies: Array<{ computed: { summary: Record<string, unknown> } }>
  }
  const strat0 = parsedTs.strategies[0]
  assert.ok(strat0)
  strat0.computed.summary = {}
  fs.writeFileSync(tsPath, `${JSON.stringify(parsedTs, null, 2)}\n`, 'utf8')

  const badProj = projectScenarioTables(runDir)
  assert.equal(badProj.ok, false)
  assert.match(badProj.errors.join('; '), /computed\.summary\.min_cash/)
  assert.equal(fs.readFileSync(scenariosPath, 'utf8'), afterFirst)

  // Also prove real CLI seam (`brief --sync-final`) fails closed on malformed summary.
  const finalRun = reviewedViaCli('quick_review')
  assert.equal(bsim(['decide', finalRun, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['decide', finalRun, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['scaffold', 'final', finalRun, '--write', '--json']).status, 0)
  const finalPath = path.join(finalRun, 'deliverables/FINAL.md')
  const beforeFinal = fs.readFileSync(finalPath, 'utf8')
  fs.writeFileSync(path.join(finalRun, 'scenarios/timeseries.json'), `${JSON.stringify(parsedTs, null, 2)}\n`, 'utf8')
  const badSync = bsim(['brief', finalRun, '--sync-final', '--json'])
  assert.equal(badSync.status, 2)
  assert.equal((JSON.parse(badSync.stdout) as { code: string }).code, BIZSIM_ERROR_CODES.PROJECTION_INVALID)
  assert.equal(fs.readFileSync(finalPath, 'utf8'), beforeFinal)
})
