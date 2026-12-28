import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { REGION_END, REGION_START, briefStatus, readiness, readBrief, readRegion, regionDigest, renderBriefText, validateBrief, writeBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { FINAL_SECTIONS, V9_FINAL_SECTIONS, checkFinal } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { mutateState, readState, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, freshRun, writeAssessment, writeBasis, writeFinal, writePanel, writePevLane, writeScenarios } from '../../helpers/run.ts'
import { ensureBrief, sampleBrief, writeBriefFile } from '../../helpers/brief.ts'

type MutableDeep<T> = T extends readonly (infer E)[]
  ? Array<MutableDeep<E>>
  : T extends object
    ? { -readonly [K in keyof T]: MutableDeep<T[K]> } & { [key: string]: unknown }
    : T

type BriefDraft = MutableDeep<ReturnType<typeof sampleBrief>>

/** A shape-loose mutable draft: these cases author invalid brief JSON on purpose. */
function draft(value: unknown): BriefDraft {
  return structuredClone(value) as BriefDraft
}

function assessedRun(type = 'quick_review') {
  const runDir = freshRun({ type })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  return runDir
}

test('a complete v9 brief validates for every run type', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const brief = draft(sampleBrief(runDir))
  for (const type of ['quick_review', 'stress_test', 'decision_review']) {
    assert.deepEqual(validateBrief(brief, { runType: type }).errors, [], `${type} should accept the sample`)
  }
})

test('a missing field is named and a placeholder is rejected', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const brief = draft(sampleBrief(runDir))
  const missing = draft(brief)
  delete (missing.call as { confidence_reason?: unknown }).confidence_reason
  assert.match(validateBrief(missing).errors.join('; '), /call\.confidence_reason/)

  const hollow = draft(brief)
  hollow.crux[0]!.claim = 'Cited B-001.'
  assert.match(validateBrief(hollow).errors.join('; '), /placeholder/)

  const unowned = draft(brief)
  unowned.crux[0]!.status = 'not_verified'
  unowned.crux[0]!.owner = ''
  unowned.crux[0]!.route = ''
  assert.match(validateBrief(unowned).errors.join('; '), /owner|route/)

  const circular = draft(brief)
  circular.gaps[0]!.route = 'candidate:C1'
  assert.match(validateBrief(circular).errors.join('; '), /evidence route cannot be the candidate decision/)
})

test('a decision_review needs a clock and a review date', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const brief = draft(sampleBrief(runDir))
  brief.call.clock = ''
  brief.call.review_date = ''
  const errors = validateBrief(brief, { runType: 'decision_review' }).errors.join('; ')
  assert.match(errors, /call\.clock/)
  assert.match(errors, /call\.review_date/)
})

test('legacy is a schema fact; a v9 run without the brief is not_ready', () => {
  const v9 = freshRun({ type: 'quick_review' })
  const absent = readiness(v9)
  assert.equal(absent.state, 'not_ready')
  assert.deepEqual(absent.missing.map(item => item.field), ['brief'])

  mutateState(v9, (state) => { state.run_schema_version = 8 })
  const legacy = readiness(v9)
  assert.equal(legacy.state, 'legacy')
  assert.equal(legacy.completeness, 'legacy')
})

test('readiness becomes ready_with_gaps for an owned critical gap', () => {
  const runDir = assessedRun()
  const body = readBrief(runDir).brief
  const state = readiness(runDir, { brief: body })
  assert.equal(state.state, 'ready_with_gaps')
  assert.equal(state.completeness, 'complete')
  assert.match(state.evidence, /gaps:/)
})

test('readiness names invalid fields and still catches an unowned critical gap', () => {
  const runDir = assessedRun()
  const body = readBrief(runDir).brief

  const invalid = draft(body)
  invalid.call.owner = ''
  const notReady = readiness(runDir, { brief: invalid })
  assert.equal(notReady.state, 'not_ready')
  assert.match(notReady.completeness, /^missing:/)
  assert.ok(notReady.missing.some(item => item.field === 'call.owner'))

  const unowned = draft(body)
  unowned.gaps[0] = { ...unowned.gaps[0], critical: true, owner: '', route: '' } as never
  const gap = readiness(runDir, { brief: unowned, validation: { errors: [], missing: [] } })
  assert.equal(gap.state, 'not_ready')
  assert.equal(gap.completeness, 'complete')
  assert.match(gap.evidence, /^gaps:/)
  assert.equal(gap.missing[0]!.field, 'gaps.owner')
})

test('run-type depth rules name the missing trigger, falsifier, dissent, and refs', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const brief = draft(sampleBrief(runDir))

  const noTrigger = draft(brief)
  noTrigger.call.trigger = ''
  assert.match(validateBrief(noTrigger).errors.join('; '), /call\.trigger/)

  const stress = draft(brief)
  stress.crux[0]!.falsifier = ''
  stress.against = { dissent: [], red_team: [] }
  const stressErrors = validateBrief(stress, { runType: 'stress_test' }).errors.join('; ')
  assert.match(stressErrors, /crux\.falsifier/)
  assert.match(stressErrors, /against/)

  const decision = draft(brief)
  decision.crux[0]!.refs = []
  decision.crux[0]!.formula_ref = ''
  decision.crux[0]!.owner = ''
  decision.crux[0]!.route = ''
  decision.against.red_team = []
  const decisionErrors = validateBrief(decision, { runType: 'decision_review' }).errors.join('; ')
  assert.match(decisionErrors, /crux\[0\]\.refs/)
  assert.match(decisionErrors, /against/)
})

test('validation names invalid enums, empty depth, and provenance', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const brief = draft(sampleBrief(runDir))
  const invalid = draft(brief)
  invalid.call.reversibility = 'sometimes'
  invalid.criteria.used = []
  invalid.criteria.risk_posture = ''
  invalid.crux[0]!.status = 'verified'
  invalid.crux[0]!.refs = []
  invalid.crux[0]!.formula_ref = ''
  invalid.change[0]!.threshold = ''
  invalid.change[0]!.verification_step = ''
  invalid.ask.recommended = 'missing'
  invalid.provenance.source_basis_digest = 'abc'

  const errors = validateBrief(invalid, { runType: 'stress_test' }).errors.join('; ')
  for (const pattern of [
    /call\.reversibility/,
    /criteria\.used/,
    /crux\[0\]\.refs/,
    /change\[0\]\.threshold/,
    /ask\.recommended/,
    /provenance\.source_basis_digest/,
  ]) {
    assert.match(errors, pattern)
  }
})

test('validation reports shallow shape errors without throwing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const base = draft(sampleBrief(runDir))
  const cases: Array<[string, (brief: BriefDraft) => void, RegExp]> = [
    ['missing top-level', (brief) => { delete (brief as Record<string, unknown>).call }, /call: is required/],
    ['empty top-level', (brief) => { (brief as Record<string, unknown>).call = null }, /call: is empty/],
    ['call not an object', (brief) => { (brief as Record<string, unknown>).call = 'x' }, /call\.recommendation/],
    ['clock not a string', (brief) => { Reflect.set(brief.call, 'clock', 42) }, /call\.clock: must be a string/],
    ['criteria.used not an array', (brief) => { (brief.criteria as Record<string, unknown>).used = 'x' }, /criteria\.used: must be an array/],
    ['crux item not an object', (brief) => { (brief as Record<string, unknown>).crux = [null] }, /crux\[0\]: must be an object/],
    ['duplicate crux claim', (brief) => { brief.crux.push(structuredClone(brief.crux[0]!)) }, /crux\[1\]\.claim: repeats/],
    ['change item not an object', (brief) => { (brief as Record<string, unknown>).change = [null] }, /change\[0\]: must be an object/],
    ['duplicate change variable', (brief) => { brief.change.push(structuredClone(brief.change[0]!)) }, /change\[1\]\.variable: repeats/],
    ['not_computed without reason', (brief) => { brief.change[0]!.not_computed = true; brief.change[0]!.reason = '' }, /change\[0\]\.reason: a not_computed/],
    ['gap item not an object', (brief) => { (brief as Record<string, unknown>).gaps = [null] }, /gaps\[0\]: must be an object/],
    ['gap critical not a boolean', (brief) => { Reflect.set(brief.gaps[0]!, 'critical', 'yes') }, /gaps\[0\]\.critical: must be a boolean/],
    ['gap route kind invalid', (brief) => { brief.gaps[0]!.route_kind = 'maybe' }, /gaps\[0\]\.route_kind/],
    ['instrument missing', (brief) => { delete (brief as Record<string, unknown>).instrument }, /instrument: must be an object/],
    ['panel missing', (brief) => { (brief.instrument as Record<string, unknown>).panel = null }, /instrument\.panel: must be an object/],
    ['condition severity invalid', (brief) => { brief.instrument.validation.conditions[0]!.severity = 'blocker' }, /conditions\[0\]\.severity/],
    ['ask has too few options', (brief) => { brief.ask.options = [] }, /ask\.options: needs at least two/],
    ['option field missing', (brief) => { delete (brief.ask.options[0] as { label?: unknown }).label }, /ask\.options\[0\]\.label: is required/],
    ['provenance date invalid', (brief) => { brief.provenance.as_of = 'yesterday' }, /provenance\.as_of: must be an ISO instant/],
    ['provenance decisions not an array', (brief) => { (brief.provenance as Record<string, unknown>).decisions_recorded = 'H0' }, /provenance\.decisions_recorded: must be an array/],
    ['source iteration not an integer', (brief) => { Reflect.set(brief.provenance, 'source_iteration', '1') }, /provenance\.source_iteration: must be an integer/],
    ['a value placeholder', (brief) => { brief.ask.question = 'TBD' }, /placeholder value "TBD"/],
  ]
  assert.match(validateBrief(null).errors.join('; '), /must be a JSON object/)
  for (const [label, mutate, pattern] of cases) {
    const brief = draft(base)
    mutate(brief)
    assert.match(validateBrief(brief).errors.join('; '), pattern, label)
  }
})

test('the gate passes a rendered brief and fails a stale digest', () => {
  const runDir = assessedRun()
  const passed = runGate(runDir, 'brief')
  assert.equal(passed.ok, true, passed.errors.join('; '))
  assert.equal((passed.readiness as { state?: string } | null)?.state, 'ready_with_gaps')

  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  const stale = runGate(runDir, 'brief')
  assert.equal(stale.ok, false)
  assert.match(stale.errors.join('; '), /digest/)

  assert.equal(bsim(['brief', runDir, '--write']).status, 0)
  const fresh = runGate(runDir, 'brief')
  assert.equal(fresh.ok, true, fresh.errors.join('; '))
})

test('a v8 run keeps the legacy gate and refuses --write', () => {
  const runDir = assessedRun()
  mutateState(runDir, (state) => { state.run_schema_version = 8 })
  assert.equal(bsim(['brief', runDir, '--write']).status, 2)
  const gate = runGate(runDir, 'brief')
  assert.equal(gate.ok, true)
  assert.equal(gate.legacy, true)
})

test('the renderer replaces only the region and is idempotent', () => {
  const runDir = assessedRun()
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  const before = fs.readFileSync(assessment, 'utf8')
  const head = before.slice(0, before.indexOf(REGION_START))
  const tail = before.slice(before.indexOf(REGION_END) + REGION_END.length)
  assert.match(before, /## Decision brief/)
  assert.ok(regionDigest(before), 'the rendered region carries a digest')

  assert.equal(bsim(['brief', runDir, '--write']).status, 0)
  const after = fs.readFileSync(assessment, 'utf8')
  assert.equal(after.slice(0, after.indexOf(REGION_START)), head)
  assert.equal(after.slice(after.indexOf(REGION_END) + REGION_END.length), tail)
  assert.equal(readRegion(after)!.body, readRegion(before)!.body)
})

test('the renderer handles an empty brief without undefined text', () => {
  const text = renderBriefText({}, '0'.repeat(64))
  assert.match(text, /## Decision brief/)
  assert.doesNotMatch(text, /undefined|\[object Object\]/)
  assert.match(text, /missing/)
})

test('the renderer refuses a missing marker and writes nothing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n\nno region\n', 'utf8')
  writeBriefFile(runDir, sampleBrief(runDir))
  const before = fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8')
  const result = writeBrief(runDir)
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /marked/)
  assert.equal(fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8'), before)
})

test('the final gate requires the v9 brief region', () => {
  const runDir = assessedRun()
  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  writeFinal(runDir)
  const ok = runGate(runDir, 'final')
  assert.equal(ok.ok, true, ok.errors.join('; '))

  const final = path.join(runDir, 'deliverables/FINAL.md')
  const text = fs.readFileSync(final, 'utf8')
  fs.writeFileSync(final, text.replace(REGION_START, REGION_START).replace(/\n- brief_digest: [a-f0-9]{64}/, '\n- brief_digest: ' + '0'.repeat(64)), 'utf8')
  const stale = runGate(runDir, 'final')
  assert.equal(stale.ok, false)
  assert.match(stale.errors.join('; '), /digest/)
})

test('the v9 template, skills, persona, and ledger carry the contract', () => {
  const root = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)))
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8')
  const template = read('packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md')
  assert.match(template, /## Decision brief/)
  assert.match(template, /bizsim:brief:start/)
  assert.equal(template.includes('## One-minute summary'), false)

  const ledger = read('packages/bizsim-pack/scaffold/templates/run/decisions/DECISIONS.md')
  assert.match(ledger, /\| note \|/)

  const synthesize = read('packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md')
  assert.match(synthesize, /assessment\/DECISION\.json/)
  assert.match(synthesize, /brief <run> --write/)
  assert.match(synthesize, /--gate brief/)

  const deliver = read('packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md')
  assert.match(deliver, /brief <run> --write/)
  assert.match(deliver, /--gate brief/)

  const persona = read('packages/bizsim-pack/presets/lead/preset.patch.yml')
  assert.match(persona, /每个检查点一张决策卡/)
  assert.match(persona, /不加 `\(Recommended\)`/)
})

test('structure requires the brief at simulated for v9', () => {
  const runDir = assessedRun()
  assert.equal(runGate(runDir, 'structure').ok, true)
  mutateState(runDir, (state) => {
    state.phase = 'simulated'
    state.basis_digest = basisDigest(runDir)
  })
  writeCurrent(runDir, readState(runDir))
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'))
  const missing = runGate(runDir, 'structure')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /assessment\/DECISION\.json/)
})

test('a v8 FINAL keeps the twelve-section list and needs no region', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const record = path.join(runDir, 'RUN_RECORD.md')
  fs.writeFileSync(record, fs.readFileSync(record, 'utf8').replace(/\|\s*run_schema_version\s*\|\s*\d+\s*\|/, '| run_schema_version | 8 |'), 'utf8')
  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  writeBasis(runDir)
  appendDecision(runDir, { type: 'candidate_disposition', option: 'revise', owner: 'operator' })
  mutateState(runDir, (state) => { state.run_schema_version = 8 })
  writeFinal(runDir, { sections: [...FINAL_SECTIONS] })
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  fs.writeFileSync(finalPath, fs.readFileSync(finalPath, 'utf8').replace('outcome_kind: adopted', 'outcome_kind: revised'), 'utf8')
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, true, result.errors.join('; '))
  const text = fs.readFileSync(path.join(runDir, 'deliverables/FINAL.md'), 'utf8')
  assert.match(text, /## One-minute summary/)
  assert.equal(text.includes('## Decision brief'), false)
  assert.deepEqual(FINAL_SECTIONS.filter(section => !(V9_FINAL_SECTIONS as readonly string[]).includes(section)), ['One-minute summary'])
})

test('the committed brief corpus fails with named fields', () => {
  const root = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)))
  const parse = (name: string): unknown => JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/brief', name), 'utf8'))
  assert.deepEqual(validateBrief(parse('valid.json'), { runType: 'quick_review' }).errors, [])
  assert.match(validateBrief(parse('hollow.json'), { runType: 'quick_review' }).errors.join('; '), /placeholder/)
  assert.match(validateBrief(parse('circular.json'), { runType: 'quick_review' }).errors.join('; '), /evidence route cannot be the candidate decision/)
})

test('a hollow FINAL with no region fails the brief gate', () => {
  const runDir = assessedRun()
  const body = V9_FINAL_SECTIONS.map(section => `## ${section}\n\nCited B-001.`).join('\n\n')
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n${body}\n`, 'utf8')
  const result = runGate(runDir, 'brief')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /no marked decision-brief region|placeholder/)
})

test('a legacy row shape renders its text, never undefined', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const legacy = draft(sampleBrief(runDir))
  legacy.against = {
    dissent: [{ lens: 'finance', dissent: 'the cut is not the value lever' }],
    red_team: [{ id: 'KT-1', source: 'work/red-team.md', criterion: 'backlog is unexecutable' }],
  } as never
  legacy.change = [{
    variable: 'headcount envelope',
    unit: 'person',
    period: '2026',
    effect: 'bound the irreversible action',
    effect_kind: 'level',
    threshold: 'no tranche before B-035 gates pass',
  }] as never
  const block = renderBriefText(legacy, 'test-digest')
  assert.doesNotMatch(block, /\bundefined\b/)
  assert.match(block, /the cut is not the value lever/)
  assert.match(block, /backlog is unexecutable/)
  assert.match(block, /not stated/)
})

test('writeBrief refuses a render that would publish undefined', () => {
  const runDir = assessedRun()
  ensureBrief(runDir)
  const before = fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8')
  const bad = sampleBrief(runDir)
  bad.call.owner = 'undefined'
  writeBriefFile(runDir, bad)
  const result = writeBrief(runDir)
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /undefined/)
  assert.equal(fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8'), before)
})


test('the brief gate names missing state, a missing brief, and a not-ready brief', () => {
  const missing = runGate(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-brief-gate-')), 'missing'), 'brief')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /state/)

  const absent = runGate(freshRun(), 'brief')
  assert.equal(absent.ok, false)
  assert.match(absent.errors.join('; '), /DECISION\.json|missing/)

  const runDir = assessedRun()
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{}\n')
  const invalid = runGate(runDir, 'brief')
  assert.equal(invalid.ok, false)
  assert.match(invalid.errors.join('; '), /not_ready|schema|required/)
})

test('briefStatus names a missing state and a non-quick process gap', () => {
  const missing = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-brief-status-')), 'missing')
  const absent = briefStatus(missing)
  assert.equal(absent.ok, false)
  assert.equal(absent.readiness.state, 'not_ready')

  const runDir = assessedRun('stress_test')
  const status = briefStatus(runDir)
  assert.equal(status.ok, true)
  assert.equal(status.readiness.state, 'ready_with_gaps')
  assert.match(status.readiness.completeness, /complete/)
})

test('readiness names a missing state and an explicit validation error', () => {
  const missing = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-readiness-')), 'missing')
  const absent = readiness(missing)
  assert.equal(absent.state, 'not_ready')
  assert.equal(absent.completeness, 'missing:brief')

  const runDir = assessedRun()
  const body = readBrief(runDir).brief
  const invalid = readiness(runDir, {
    brief: body,
    validation: { errors: ['call.owner: is required'], missing: ['call.owner'] },
  })
  assert.equal(invalid.state, 'not_ready')
  assert.match(invalid.completeness, /missing:call\.owner/)
  assert.equal(invalid.missing[0]!.field, 'call.owner')
})

test('readiness reaches ready when evidence, process, and judgments are all settled', () => {
  const runDir = assessedRun()
  const body = readBrief(runDir).brief
  const clean = draft(body)
  clean.gaps = []
  clean.against = {
    dissent: [{ ...body!.against!.dissent![0], resolved_by: 'evidence' }],
    red_team: body!.against!.red_team,
  } as never
  const result = readiness(runDir, { brief: clean })
  assert.equal(result.state, 'ready')
  assert.equal(result.evidence, 'supported')
})

test('the renderer names absent change and against fields instead of undefined', () => {
  const digest = '0'.repeat(64)
  const text = renderBriefText({
    provenance: { as_of: '2026-10-28T00:00:00Z', decisions_recorded: [] },
    change: [{ variable: 'v', effect: 1, unit: 'u', period: 'p' }],
    against: { dissent: [{ dissent: 'claim' }], red_team: [{ criterion: 'kill' }] },
    ask: { question: 'q', options: [] },
  }, digest)
  assert.doesNotMatch(text, /undefined|\[object Object\]/)
  assert.match(text, /not stated/)
  assert.equal(regionDigest(text), digest)
  assert.equal(readRegion(`${REGION_START}\nno end`), null)
})

test('readiness keeps an explicit legacy state and a region without a digest', () => {
  const runDir = assessedRun()
  const legacy = readiness(runDir, { state: { run_schema_version: 8 } as never })
  assert.equal(legacy.state, 'legacy')
  assert.equal(regionDigest('no markers here'), null)
  assert.equal(readRegion(`${REGION_START}\nmissing end`), null)
})



test('readiness treats a completed stress process as ran', () => {
  const runDir = assessedRun('stress_test')
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 0, 'pass')
  const body = readBrief(runDir).brief
  const clean = draft(body)
  clean.gaps = []
  clean.against = {
    dissent: [{ ...body!.against!.dissent![0], resolved_by: 'evidence' }],
    red_team: body!.against!.red_team,
  } as never
  const result = readiness(runDir, { brief: clean })
  assert.equal(result.state, 'ready')
  assert.equal(result.evidence, 'supported')
})

test('a commit failure restores the previous documents and leaves no temp', () => {
  const runDir = assessedRun()
  writeFinal(runDir)
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  const decision = path.join(runDir, 'assessment/DECISION.json')
  const beforeAssessment = fs.readFileSync(assessment, 'utf8')
  const beforeDecision = fs.readFileSync(decision, 'utf8')
  let calls = 0
  const result = writeBrief(runDir, {
    rename(from, to) {
      calls += 1
      if (calls === 2) throw new Error('injected rename failure')
      fs.renameSync(from, to)
    },
  })
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /\bG20\b/)
  assert.match(result.errors.join('; '), /injected rename failure/)
  assert.equal(fs.readFileSync(assessment, 'utf8'), beforeAssessment)
  assert.equal(fs.readFileSync(decision, 'utf8'), beforeDecision)
  assert.deepEqual(fs.readdirSync(path.dirname(assessment)).filter(name => name.endsWith('.tmp')), [])

  // C2.4: a brief region wrapped inside a Markdown fence is ignored / rejected, never read as structure
  const fencedAssessment = `\`\`\`md\n${beforeAssessment}\n\`\`\`\n`
  assert.equal(readRegion(fencedAssessment), null)
  assert.equal(regionDigest(fencedAssessment), null)
  fs.writeFileSync(assessment, `\`\`\`md\n${beforeAssessment}\n`, 'utf8')
  const unclosedWrite = writeBrief(runDir)
  assert.equal(unclosedWrite.ok, false)
  assert.match(unclosedWrite.errors.join('; '), /\bG4\b/)
  fs.writeFileSync(assessment, fencedAssessment, 'utf8')
  assert.equal(runGate(runDir, 'brief').ok, false, 'fenced brief region must not satisfy brief gate')
  fs.writeFileSync(assessment, beforeAssessment, 'utf8')

  // M2.3: writeBrief preserves existing file mode and reports rollback failure inside G20
  fs.chmodSync(assessment, 0o644)
  const okWrite = writeBrief(runDir)
  assert.equal(okWrite.ok, true)
  assert.equal(fs.statSync(assessment).mode & 0o777, 0o644)

  let failBoth = 0
  const rollbackErr = writeBrief(runDir, {
    rename(from, to) {
      failBoth += 1
      if (failBoth >= 2) throw new Error(`rename-boom-${failBoth}`)
      fs.renameSync(from, to)
    },
  })
  assert.equal(rollbackErr.ok, false)
  assert.match(rollbackErr.errors.join('; '), /\bG20\b.*rollback failed/)
})

test('the brief gate does not call an unreadable brief missing', () => {
  const runDir = freshRun({ type: 'decision_review' })
  writeAssessment(runDir)
  writeBasis(runDir)
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), 'null')
  const result = runGate(runDir, 'brief')
  assert.equal(result.ok, false)
  const text = result.errors.join('; ')
  assert.match(text, /must contain a JSON object/, 'the read failure is named')
  assert.doesNotMatch(text, /assessment\/DECISION\.json is missing/, 'an existing brief is not called missing')
})


test('validateBrief and checkBrief reject non-object items in against.dissent and against.red_team', () => {
  const runDir = assessedRun()
  const brief = draft(sampleBrief(runDir))
  brief.against = { dissent: [null], red_team: ['not an object'] } as never
  const errors = validateBrief(brief, { runType: 'decision_review' }).errors.join('; ')
  assert.match(errors, /against\.dissent\[0\]: must be an object/, 'a null dissent row is named')
  assert.match(errors, /against\.red_team\[0\]: must be an object/, 'a scalar red-team row is named')

  writeBriefFile(runDir, brief)
  assert.equal(briefStatus(runDir).readiness.state, 'not_ready', 'an unusable against block is not ready')
  let gate: { ok: boolean; errors: string[] } | undefined
  assert.doesNotThrow(() => { gate = runGate(runDir, 'brief') })
  assert.equal(gate!.ok, false)
  assert.match(gate!.errors.join('; '), /against\.dissent\[0\]|against\.red_team\[0\]/)
  assert.equal(writeBrief(runDir).ok, false, 'the renderer refuses before writing')
})

test('writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief', () => {
  const runDir = assessedRun()
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  const before = fs.readFileSync(assessment, 'utf8')
  const mention = `Explain the marker format: \`${REGION_START}\` (not a real marker)\n\n`
  fs.writeFileSync(assessment, mention + before, 'utf8')

  const brief = draft(sampleBrief(runDir))
  brief.change[0]!.variable = 'A | B'
  writeBriefFile(runDir, brief)
  const written = writeBrief(runDir)
  assert.equal(written.ok, true, (written as { errors?: string[] }).errors?.join('; '))

  const text = fs.readFileSync(assessment, 'utf8')
  assert.ok(text.startsWith(mention), 'the inline-code mention survives untouched')
  assert.equal(text.split(REGION_START).length - 1, 2, 'one mention plus one real region marker')
  const region = readRegion(text)
  assert.ok(region && region.body.includes('## Decision brief'), 'the real region is the one read')
  assert.match(region.body, /A \\\| B/, 'the pipe is escaped inside the change cell')
  assert.equal(readRegion(`\`${REGION_START}\`\n## Not a region\n`), null, 'an inline-code mention is not a region')
  assert.equal(readRegion(`<!--\n${REGION_START}\n-->\n`), null, 'a commented marker is not a region')

  let gate: { ok: boolean; errors: string[] } | undefined
  assert.doesNotThrow(() => { gate = runGate(runDir, 'brief') })
  assert.equal(gate!.ok, true, gate!.errors.join('; '))

  fs.writeFileSync(assessment, `${text}\n\n\`\`\`sh\nunclosed fence\n`, 'utf8')
  let malformed: { ok: boolean; errors: string[] } | undefined
  assert.doesNotThrow(() => { malformed = runGate(runDir, 'brief') })
  assert.equal(malformed!.ok, false)
  assert.match(malformed!.errors.join('; '), /G4|fence/)
})

test('the final gate returns an error row for a malformed region body instead of throwing', () => {
  const runDir = assessedRun()
  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  writeFinal(runDir)
  const healthy = runGate(runDir, 'final')
  assert.equal(healthy.ok, true, healthy.errors.join('; '))

  const final = path.join(runDir, 'deliverables/FINAL.md')
  const text = fs.readFileSync(final, 'utf8')
  const wide = `${REGION_START}\n\n| a | b |\n|---|---|\n| 1 | 2 | 3 |\n`
  fs.writeFileSync(final, text.replace(REGION_START, wide), 'utf8')
  // `runGate` catches at its own layer, so the gate function itself is the seam
  // that must stay total (BUG-251's contract).
  let gate: { ok: boolean; errors: string[] } | undefined
  assert.doesNotThrow(() => { gate = checkFinal(runDir) }, 'a malformed region body is an error row, not a throw')
  assert.equal(gate!.ok, false)
  assert.match(gate!.errors.join('; '), /G11|FINAL:/)
  assert.equal(runGate(runDir, 'final').ok, false)
})

test('a byte-order mark does not shift the region offset', () => {
  const bom = `\uFEFF${REGION_START}\n## Decision brief\n\n${REGION_END}\n`
  const region = readRegion(bom)
  assert.ok(region)
  assert.equal(region.start, 1, 'the BOM is not part of the marker offset')
  assert.ok(region.body.includes('## Decision brief'))
})

test('a multi-line brief scalar is either rejected or rendered as a readable document', () => {
  const runDir = assessedRun()
  const brief = draft(sampleBrief(runDir))
  brief.call.confidence_reason = 'first line\nsecond line'
  const errors = validateBrief(brief, { runType: 'decision_review' }).errors.join('; ')
  assert.match(errors, /call\.confidence_reason.*single line/)
})

test('brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise', () => {
  const runDir = assessedRun()
  appendDecision(runDir, { type: 'frame_run', option: 'confirm', owner: 'operator' })

  const brief = draft(sampleBrief(runDir))
  brief.crux = [
    {
      id: 'K1',
      claim: 'Cash runway is verified from ledger',
      why: '12-month cash math',
      status: 'verified',
      refs: ['B-001'],
      formula_ref: 'calc.runway.v1',
      inputs: ['B-001'],
      falsifier: 'external cash arrives',
      owner: '',
      route: '',
    },
    {
      id: 'K2',
      claim: 'Pricing sensitivity unverified',
      why: 'needs buyer quote',
      status: 'not_verified',
      refs: ['B-001'],
      falsifier: 'buyer rejects price',
      owner: 'analyst',
      route: 'evidence:quotes',
    },
  ] as never
  brief.gaps = [
    {
      gap: 'DACH willingness to pay',
      critical: true,
      impact: 'pricing',
      owner: 'analyst',
      route: 'evidence:interviews',
      route_kind: 'evidence',
      due: '2026-11-15',
    },
    {
      gap: 'Primary country choice',
      critical: false,
      impact: 'channel focus',
      owner: 'founder',
      route: 'decision:choose Germany vs NL',
      route_kind: 'decision',
      due: '2026-11-20',
    },
  ]
  delete (brief.instrument as { decisions?: unknown }).decisions
  brief.provenance.decisions_recorded = ['H0']
  writeBriefFile(runDir, brief)

  assert.equal(bsim(['brief', runDir, '--write']).status, 0)
  const assessmentText = fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8')
  assert.doesNotMatch(assessmentText, /evidence:evidence:|decision:decision:/)
  assert.match(assessmentText, /route evidence:interviews/)
  assert.match(assessmentText, /route decision:choose Germany vs NL/)
  assert.doesNotMatch(assessmentText, /no owner\/no route/)
  assert.match(assessmentText, /\[verified\] Cash runway is verified from ledger — 12-month cash math \(B-001\)/)
  assert.match(assessmentText, /analyst\/evidence:quotes/)
  const recordedLines = assessmentText.match(/^- decisions recorded:.*$/gm) ?? []
  assert.equal(recordedLines.length, 1, 'decisions recorded should appear once (under Provenance), never under How this run was made')
  assert.match(recordedLines[0], /DEC-001/)

  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  const stale = runGate(runDir, 'brief')
  assert.equal(stale.ok, false)
  assert.match(stale.errors.join('; '), /DEC-002/)

  assert.equal(bsim(['brief', runDir, '--write']).status, 0)
  const updated = readBrief(runDir).brief
  const recorded = updated!.provenance!.decisions_recorded as string[]
  assert.ok(recorded.includes('DEC-001'))
  assert.ok(recorded.includes('DEC-002'))
  const fresh = runGate(runDir, 'brief')
  assert.equal(fresh.ok, true, fresh.errors.join('; '))
})

test('brief validation and renderer preserve numeric threshold including zero and reject out-of-bounds integer ask.recommended', () => {
  // BUG-416 #1 & #2: numeric threshold (including 0 and 850) must validate on stress_test/decision_review
  // and render as "0" instead of "not computed"
  const runDir = freshRun({ type: 'stress_test' })
  const brief = draft(sampleBrief(runDir))
  Reflect.set(brief.change[0]!, 'threshold', 0)
  brief.change[0]!.verification_step = ''
  assert.deepEqual(validateBrief(brief, { runType: 'stress_test' }).errors, [],
    'numeric threshold 0 must pass stress_test validation')
  assert.deepEqual(validateBrief(brief, { runType: 'decision_review' }).errors, [],
    'numeric threshold 0 must pass decision_review validation')

  const renderedZero = renderBriefText(brief, '0'.repeat(64))
  assert.match(renderedZero, /\|\s*0\s*\|/, 'numeric threshold 0 must render as 0, not "not computed"')
  assert.doesNotMatch(renderedZero, /not computed/, 'numeric threshold 0 must not become "not computed"')

  const brief850 = draft(brief)
  Reflect.set(brief850.change[0]!, 'threshold', 850)
  assert.deepEqual(validateBrief(brief850, { runType: 'stress_test' }).errors, [],
    'numeric threshold 850 must pass stress_test validation')
  const briefNeg = draft(brief)
  Reflect.set(briefNeg.change[0]!, 'threshold', -5)
  assert.deepEqual(validateBrief(briefNeg, { runType: 'stress_test' }).errors, [],
    'negative finite numeric threshold -5 must pass validation')
  for (const badThreshold of [Infinity, Number.NaN, '', 'TBD']) {
    const bad = draft(brief)
    Reflect.set(bad.change[0]!, 'threshold', badThreshold)
    assert.ok(validateBrief(bad, { runType: 'stress_test' }).errors.length > 0,
      `invalid threshold ${String(badThreshold)} must fail validation`)
  }

  // BUG-416 #3: out-of-bounds integer / non-integer ask.recommended (-1, 99, options.length, 1.5, NaN)
  // must fail validation even if an option label is empty, while valid integer index 0 passes
  const validIdx = draft(brief)
  Reflect.set(validIdx.ask, 'recommended', 0)
  assert.deepEqual(validateBrief(validIdx, { runType: 'stress_test' }).errors, [],
    'in-bounds integer ask.recommended=0 must pass validation')

  for (const badIdx of [-1, brief.ask.options.length, 99, 1.5, Number.NaN]) {
    const oob = draft(brief)
    Reflect.set(oob.ask, 'recommended', badIdx)
    assert.match(validateBrief(oob, { runType: 'stress_test' }).errors.join('; '), /ask\.recommended/,
      `invalid ask.recommended=${String(badIdx)} must fail validation`)
  }
  const emptyLabel = draft(brief)
  emptyLabel.ask.options[0]!.label = ''
  Reflect.set(emptyLabel.ask, 'recommended', -1)
  assert.match(validateBrief(emptyLabel, { runType: 'stress_test' }).errors.join('; '), /ask\.recommended/,
    'empty option label must not mask invalid non-string ask.recommended')
})

test('validateBrief allows condition status pending while still flagging free-text pending placeholders', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const pendingCond = sampleBrief(runDir)
  pendingCond.instrument.validation.conditions[0]!.status = 'pending'
  assert.deepEqual(validateBrief(pendingCond, { runType: 'decision_review' }).errors, [],
    'structured condition.status="pending" must validate cleanly')

  const freeTextPending = sampleBrief(runDir)
  freeTextPending.call.confidence_reason = 'pending'
  assert.match(validateBrief(freeTextPending, { runType: 'decision_review' }).errors.join('; '), /placeholder/,
    'free-text "pending" must still be rejected as a placeholder')
})

test('validateBrief and writeBrief reject HTML comment delimiters in scalar fields without breaking regions', () => {
  const runDir = assessedRun('decision_review')
  writeFinal(runDir)
  const body = readBrief(runDir).brief
  const corrupted = draft(body)
  corrupted.call.confidence_reason = 'Runway holds <!-- unclosed comment'
  assert.match(validateBrief(corrupted, { runType: 'decision_review' }).errors.join('; '), /HTML comment/,
    'validateBrief must reject <!-- in scalar strings')

  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), `${JSON.stringify(corrupted, null, 2)}\n`, 'utf8')
  const writeResult = writeBrief(runDir)
  assert.equal(writeResult.ok, false, 'writeBrief must refuse HTML comment delimiter in DECISION.json')
  assert.match(writeResult.errors.join('; '), /HTML comment/)
  assert.ok(readRegion(fs.readFileSync(path.join(runDir, 'deliverables/FINAL.md'), 'utf8')) !== null,
    'FINAL.md managed region must remain intact after refusal')

  const closing = draft(body)
  closing.call.confidence_reason = 'Early end --> comment'
  assert.match(validateBrief(closing, { runType: 'decision_review' }).errors.join('; '), /HTML comment/,
    'validateBrief must reject --> in scalar strings')
})

test('validateBrief rejects object change effect, empty against rows, and stale source_iteration against state', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const brief = draft(sampleBrief(runDir))

  const objEffect = draft(brief)
  Reflect.set(objEffect.change[0]!, 'effect', {})
  assert.match(validateBrief(objEffect, { runType: 'decision_review' }).errors.join('; '), /change\[0\]\.effect/,
    'object change.effect must fail validation')

  const emptyAgainst = draft(brief)
  emptyAgainst.against = { dissent: [{}], red_team: [{}] } as never
  const againstErrors = validateBrief(emptyAgainst, { runType: 'decision_review' }).errors.join('; ')
  assert.match(againstErrors, /against\.dissent\[0\]/)
  assert.match(againstErrors, /against\.red_team\[0\]/)

  const stale = draft(brief)
  stale.provenance.source_iteration = 0
  const staleErrors = validateBrief(stale, {
    runType: 'decision_review',
    state: { iteration: 3, basis_digest: brief.provenance.source_basis_digest as string },
  }).errors.join('; ')
  assert.match(staleErrors, /provenance\.source_iteration/)
})

test('writeBrief refuses terminal and blocked runs leaving brief files byte-identical', () => {
  const cases: Array<{ label: string; phase: 'closed' | 'reviewed'; status: 'closed_unpublished' | 'accepted_working_view' | 'blocked' | 'superseded' }> = [
    { label: 'closed_unpublished', phase: 'closed', status: 'closed_unpublished' },
    { label: 'accepted_working_view', phase: 'closed', status: 'accepted_working_view' },
    { label: 'blocked', phase: 'reviewed', status: 'blocked' },
    { label: 'superseded', phase: 'reviewed', status: 'superseded' },
  ]
  for (const item of cases) {
    const runDir = assessedRun('decision_review')
    writeFinal(runDir)
    mutateState(runDir, (s) => {
      s.phase = item.phase
      s.status = item.status
    })
    const assessmentPath = path.join(runDir, 'assessment/ASSESSMENT.md')
    const finalPath = path.join(runDir, 'deliverables/FINAL.md')
    const decisionPath = path.join(runDir, 'assessment/DECISION.json')
    const beforeAssessment = fs.readFileSync(assessmentPath, 'utf8')
    const beforeFinal = fs.readFileSync(finalPath, 'utf8')
    const beforeDecision = fs.readFileSync(decisionPath, 'utf8')

    const res = writeBrief(runDir)
    assert.equal(res.ok, false, `${item.label}: writeBrief must refuse`)
    assert.match(res.errors.join('; '), new RegExp(item.status))
    assert.equal(fs.readFileSync(assessmentPath, 'utf8'), beforeAssessment, `${item.label}: ASSESSMENT.md mutated`)
    assert.equal(fs.readFileSync(finalPath, 'utf8'), beforeFinal, `${item.label}: FINAL.md mutated`)
    assert.equal(fs.readFileSync(decisionPath, 'utf8'), beforeDecision, `${item.label}: DECISION.json mutated`)
  }
})
