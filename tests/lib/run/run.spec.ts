import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { decisionRows } from '../../../packages/bizsim-pack/src/lib/decisions.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { describeManualDrift, manualDrift, referenceFiles } from '../../../packages/bizsim-pack/src/lib/manual.ts'
import { renderDecisionPack } from '../../../packages/bizsim-pack/src/lib/pack.ts'
import { mutateState, mutateStateWithAudit, readState, withGuardedCaseLock, withLock, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  BP as bp,
  freshRun as makeRun,
  writeAssessment,
  writeBasis,
  writeCandidate,
  writeFinal,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'

function freshRun(type = 'stress_test') {
  return makeRun({ type })
}

/** The Basis JSON the gate reads; only the fields these cases touch are named. */
interface BasisJson {
  schema_version?: number
  items: Array<Record<string, unknown>>
}

function readBasisJson(file: string): BasisJson {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as BasisJson
}

test('duplicate D-IDs are rejected', () => {
  const runDir = freshRun('quick_review')
  writeBasis(runDir)
  writeAssessment(runDir)
  const file = path.join(runDir, 'assessment/DECISIONS.md')
  const text = fs.readFileSync(file, 'utf8')
  const row = text.split('\n').find(line => line.startsWith('| D-001 |'))
  assert.ok(row, 'the fixture has a D-001 row')
  fs.writeFileSync(file, `${text.trimEnd()}\n${row}\n`)
  const result = runGate(runDir, 'assessment')
  assert.equal(result.ok, false, 'a duplicate id must not satisfy the assessment gate')
  assert.match(result.errors.join('; '), /D-001/)
})

test('init creates a structurally valid run', () => {
  const runDir = freshRun()
  const result = runGate(runDir, 'structure')
  assert.equal(result.ok, true, result.errors.join('; '))
  assert.equal(fs.existsSync(path.join(runDir, 'state.json')), true)
  assert.equal(fs.existsSync(path.join(runDir, 'deliverables/FINAL.md')), false)
  assert.equal(fs.existsSync(path.join(runDir, 'AGENTS.md')), true)
  assert.equal(fs.existsSync(path.join(runDir, 'NODES.md')), true)
  assert.equal(fs.existsSync(path.join(runDir, 'bin/bsim')), true)
  assert.equal(fs.statSync(path.join(runDir, 'bin/bsim')).mode & 0o111, 0o111)
  assert.equal(fs.existsSync(path.join(runDir, 'work/market.template.md')), true)
  assert.equal(fs.existsSync(path.join(runDir, 'work/market.md')), false)
})

test('missing basis and assessment artifacts fail their gates', () => {
  const runDir = freshRun()
  const basis = runGate(runDir, 'basis')
  const assessment = runGate(runDir, 'assessment')
  assert.equal(basis.ok, false, 'a v8 intake must not carry a Basis artifact')
  assert.match(basis.errors.join('; '), /missing basis\/BASIS\.md/i)
  assert.equal(assessment.ok, false, 'a v8 intake must not carry an assessment artifact')
  assert.match(assessment.errors.join('; '), /missing assessment\/ASSESSMENT\.md/i)
})

test('a filled Basis and a real D-* claim pass their gates', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  writeAssessment(runDir)
  assert.equal(runGate(runDir, 'basis').ok, true, runGate(runDir, 'basis').errors.join('; '))
  assert.equal(runGate(runDir, 'assessment').ok, true, runGate(runDir, 'assessment').errors.join('; '))
})

test('basis gate rejects blank row fields and a bad decision-critical route', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  const basisFile = path.join(runDir, 'basis/BASIS.md')
  const full = fs.readFileSync(basisFile, 'utf8')

  fs.writeFileSync(basisFile, full.replace('| bp_number |', '|  |'), 'utf8')
  const blank = runGate(runDir, 'basis')
  assert.equal(blank.ok, false)
  assert.match(blank.errors.join('; '), /no role/)

  fs.writeFileSync(
    basisFile,
    full.replace(
      '| decision_critical | base | usable | medium | none |',
      '| decision_critical | base | missing | medium | needs legal |',
    ),
    'utf8',
  )
  const route = runGate(runDir, 'basis')
  assert.equal(route.ok, false)
  assert.match(route.errors.join('; '), /human_now or hard_stop/)
})

test('basis gate requires full JSON items and a matching id set', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  const jsonFile = path.join(runDir, 'basis/basis.json')
  const data = readBasisJson(jsonFile)
  const first = data.items[0]
  assert.ok(first, 'the fixture carries a first item')
  first.source_ref = ''
  fs.writeFileSync(jsonFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const missing = runGate(runDir, 'basis')
  assert.equal(missing.ok, false)
  assert.match(missing.errors.join('; '), /no source_ref/)

  fs.writeFileSync(jsonFile, `${JSON.stringify({ schema_version: 1, items: ['not an item'] }, null, 2)}\n`, 'utf8')
  const notObject = runGate(runDir, 'basis')
  assert.equal(notObject.ok, false)
  assert.match(notObject.errors.join('; '), /not an object/)

  writeBasis(runDir)
  const mismatch = readBasisJson(jsonFile)
  const mismatchFirst = mismatch.items[0]
  assert.ok(mismatchFirst, 'the fixture carries a first item')
  mismatchFirst.basis_id = 'B-999'
  fs.writeFileSync(jsonFile, `${JSON.stringify(mismatch, null, 2)}\n`, 'utf8')
  const ids = runGate(runDir, 'basis')
  assert.equal(ids.ok, false)
  assert.match(ids.errors.join('; '), /B-999 is missing from the Markdown tables/)
})

test('basis gate accepts a conflict register whose JSON item is complete', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  const basisFile = path.join(runDir, 'basis/BASIS.md')
  const text = fs.readFileSync(basisFile, 'utf8').replace(
    '## Readiness Summary',
    '### Conflicts\n\n| basis_id | role | source_ref | conflict | materiality | use_mode | status | route_or_revisit |\n|---|---|---|---|---|---|---|---|\n| B-002 | evidence_gap | BP 1 vs 2 | two figures | decision_critical | base | conflicting | human_now: decide |\n\n## Readiness Summary',
  )
  fs.writeFileSync(basisFile, text, 'utf8')
  const jsonFile = path.join(runDir, 'basis/basis.json')
  const data = readBasisJson(jsonFile)
  data.items.push({
    basis_id: 'B-002',
    role: 'evidence_gap',
    source_ref: 'BP 1 vs 2',
    value_kind: 'statement',
    value: 'two figures',
    unit: 'not_applicable',
    time_scope: 'FY',
    materiality: 'decision_critical',
    use_mode: 'blocked',
    status: 'conflicting',
    confidence: 'medium',
    route_or_revisit: 'human_now: decide',
    frame_ref: '',
  })
  fs.writeFileSync(jsonFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const result = runGate(runDir, 'basis')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('final gate fails before a FINAL exists', () => {
  const runDir = freshRun()
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /FINAL/)
})

test('unknown run type is rejected', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'))
  assert.throws(
    () => initRun({ runDir: path.join(root, 'x'), bpPath: bp, runType: 'nope' }),
    /invalid run type/,
  )
})

test('a rejected init leaves no run-shaped directory behind', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'))
  const badType = path.join(root, 'bad-type')
  assert.throws(() => initRun({ runDir: badType, bpPath: bp, runType: 'stress-test' }), /invalid run type/)
  assert.equal(fs.existsSync(badType), false, 'a bad type must not create the target or a template state.json')

  const badBp = path.join(root, 'bad-bp')
  assert.throws(
    () => initRun({ runDir: badBp, bpPath: path.join(root, 'missing.md'), runType: 'quick_review' }),
    /BP not found/,
  )
  assert.equal(fs.existsSync(badBp), false, 'a bad BP must not create the target')
})

test('init fills an existing empty directory and leaves no staging residue', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'))
  const target = path.join(root, 'run')
  fs.mkdirSync(target)
  initRun({ runDir: target, bpPath: bp, runType: 'quick_review' })
  assert.equal(readState(target).phase, 'intake')
  assert.deepEqual(fs.readdirSync(root).filter(name => name.startsWith('.run.init-')), [])
})

test('manual drift compares a run copy with the current pack', () => {
  const runDir = freshRun('quick_review')
  assert.equal(describeManualDrift(runDir), null, 'a fresh run copies the current manual')
  fs.appendFileSync(path.join(runDir, 'AGENTS.md'), '\nold rule\n')
  assert.deepEqual(manualDrift(runDir).stale, ['AGENTS.md'])
  fs.appendFileSync(path.join(runDir, 'reference/PHASES.md'), '\nolder rule\n')
  assert.deepEqual(manualDrift(runDir).stale, ['AGENTS.md', 'reference/PHASES.md'])
  assert.match(describeManualDrift(runDir) ?? '', /run manual does not match the pack/)
})

test('a missing root manual is reported, and a pre-reference run skips reference files', () => {
  const runDir = freshRun('quick_review')
  fs.rmSync(path.join(runDir, 'reference/PHASES.md'))
  assert.deepEqual(manualDrift(runDir).missing, [], 'a pre-reference run is not warned about files it never had')
  fs.rmSync(path.join(runDir, 'AGENTS.md'))
  assert.ok(manualDrift(runDir).missing.includes('AGENTS.md'))
  assert.match(describeManualDrift(runDir) ?? '', /missing AGENTS\.md/)
})

test('init refuses a missing BP file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'))
  assert.throws(
    () => initRun({ runDir: path.join(root, 'x'), bpPath: path.join(root, 'nope.md'), runType: 'quick_review' }),
    /BP not found/,
  )
})

test('init refuses a multi-line question before creating anything', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-'))
  assert.throws(
    () => initRun({ runDir: path.join(root, 'x'), bpPath: bp, runType: 'quick_review', question: 'one\ntwo' }),
    /question must be a non-empty single line/,
  )
})

test('init refuses a run directory that is not empty', () => {
  const runDir = freshRun()
  assert.throws(
    () => initRun({ runDir, bpPath: bp, runType: 'quick_review' }),
    /run directory is not empty/,
  )
})


test('pev gate validates a candidate PEV-C lane', () => {
  const runDir = freshRun()
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass')
  mutateState(runDir, (state) => { state.phase = 'candidates'; state.active_candidate = 'C1' })
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('pev gate rejects a newest validation_verdict: fail', () => {
  const runDir = freshRun()
  const lane = path.join(runDir, 'candidates/C1/pev/c/iter-1')
  fs.mkdirSync(lane, { recursive: true })
  for (const name of ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md']) {
    fs.writeFileSync(path.join(lane, name), `${name}\n`, 'utf8')
  }
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), '- source_set: PLAN.md\nvalidation_verdict: fail\n', 'utf8')
  mutateState(runDir, (state) => { state.phase = 'candidates'; state.active_candidate = 'C1' })
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /not pass/)
})

test('pev gate fails when no lane has an iteration', () => {
  const runDir = freshRun()
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false)
})

test('pev gate reads iterations numerically, not lexicographically', () => {
  const runDir = freshRun()
  writePevLane(runDir, 'pev/a', 2, 'pass')
  writePevLane(runDir, 'pev/a', 10, 'fail')
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false, 'iter-10 must win over iter-2')
  assert.match(result.errors.join('; '), /iter-10/)
})

test('pev gate rejects a comment-only pass and fails closed on an unreadable state', () => {
  const runDir = freshRun()
  writePevLane(runDir, 'pev/a', 1, 'pass')
  const validate = path.join(runDir, 'pev/a/iter-1/VALIDATE.md')
  fs.writeFileSync(validate, '<!-- validation_verdict: pass -->\n', 'utf8')
  const comment = runGate(runDir, 'pev')
  assert.equal(comment.ok, false, 'a comment is not a recorded verdict')
  assert.match(comment.errors.join('; '), /missing validation_verdict|not pass/)

  writePevLane(runDir, 'pev/a', 1, 'pass')
  fs.writeFileSync(path.join(runDir, 'state.json'), '{not json', 'utf8')
  const broken = runGate(runDir, 'pev')
  assert.equal(broken.ok, false, 'an unreadable state must not exempt the candidate-lane check')
  assert.match(broken.errors.join('; '), /^state: /)
})

test('pev gate rejects an iteration name without a number', () => {
  const runDir = freshRun()
  writePevLane(runDir, 'pev/a', 'one', 'pass')
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /invalid iteration|iter-one/i)
})

test('decision_review at candidates needs a candidate PEV-C lane', () => {
  const runDir = freshRun('decision_review')
  writePevLane(runDir, 'pev/a', 1, 'pass')
  mutateState(runDir, (state) => {
    state.phase = 'candidates'
  })
  writeCurrent(runDir, readState(runDir))
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false, 'PEV-A alone must not satisfy the validated step')
  assert.match(result.errors.join('; '), /candidate|PEV-C/i)
})

test('a validated candidate route still needs its candidate PEV-C lane', () => {
  const runDir = freshRun('decision_review')
  writePevLane(runDir, 'pev/a', 1, 'pass')
  writeCandidate(runDir, 'C1')
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass')
  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'operator' })
  appendDecision(runDir, { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'operator' })
  mutateState(runDir, (state) => { state.phase = 'validated' })
  writeCurrent(runDir, readState(runDir))
  assert.equal(readState(runDir).phase, 'validated')
  assert.equal(runGate(runDir, 'pev').ok, true, 'the fixture starts with a passing candidate PEV-C lane')

  fs.rmSync(path.join(runDir, 'candidates/C1/pev/c'), { recursive: true, force: true })
  const result = runGate(runDir, 'pev')
  assert.equal(result.ok, false, 'a validated candidate route still needs its candidate PEV-C lane')
  assert.match(result.errors.join('; '), /PEV-C|candidate/)
})

test('renderDecisionPack degrades when the brief gate rejects a stale digest', () => {
  const runDir = freshRun('quick_review')
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  mutateState(runDir, (state) => { state.phase = 'reviewed' })
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  writeFinal(runDir)
  assert.equal(runGate(runDir, 'brief').ok, true, 'the fixture brief passes the gate')
  assert.equal(renderDecisionPack(runDir).degraded, false, 'the clean pack does not degrade')

  appendDecision(runDir, { type: 'candidate_disposition', option: 'revise', owner: 'operator' })
  const gate = runGate(runDir, 'brief')
  assert.equal(gate.ok, false, 'the new H2 makes the rendered digest stale')
  assert.match(gate.errors.join('; '), /brief digest does not match/)
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, true, 'the pack degrades with the gate')
  assert.match(pack.errors.join('; '), /brief digest does not match/)
})


test('structure gate rejects a Basis changed after freeze', () => {
  const runDir = freshRun('quick_review')
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  const digest = basisDigest(runDir)
  mutateState(runDir, (state) => {
    state.phase = 'simulated'
    state.basis_digest = digest
  })
  writeCurrent(runDir, readState(runDir))
  assert.equal(runGate(runDir, 'structure').ok, true, runGate(runDir, 'structure').errors.join('; '))
  fs.appendFileSync(path.join(runDir, 'basis/BASIS.md'), '\nchanged\n')
  const result = runGate(runDir, 'structure')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /basis_digest|changed after freeze/i)
})

test('structure gate rejects a missing basis_digest after simulated', () => {
  const runDir = freshRun('quick_review')
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  mutateState(runDir, (state) => {
    state.phase = 'simulated'
    state.basis_digest = null
  })
  writeCurrent(runDir, readState(runDir))
  const result = runGate(runDir, 'structure')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /basis_digest missing/)
})

test('an escaping manual symlink is unreadable, not missing', () => {
  const runDir = freshRun('quick_review')
  const outside = path.join(runDir, '..', `outside-agents-${process.pid}.md`)
  fs.writeFileSync(outside, 'outside manual\n')
  fs.rmSync(path.join(runDir, 'AGENTS.md'))
  fs.symlinkSync(outside, path.join(runDir, 'AGENTS.md'))
  try {
    const drift = manualDrift(runDir)
    assert.ok(drift.unreadable.includes('AGENTS.md'), 'the drift check reports the escape as unreadable')
    assert.ok(!drift.missing.includes('AGENTS.md'), 'an escaping manual is not missing')
  } finally {
    fs.rmSync(outside, { force: true })
  }
})

/** The drift set is derived: a shipped file cannot be missing from it. */
test('the drift check covers every reference file the pack ships', () => {
  const runDir = freshRun('quick_review')
  const shipped = referenceFiles().sort()
  for (const name of shipped) {
    const file = path.join(runDir, 'reference', name)
    assert.ok(fs.existsSync(file), `a new run copies reference/${name}`)
    fs.appendFileSync(file, '\nstale addition\n')
  }
  const drift = manualDrift(runDir)
  assert.deepEqual([...drift.stale].sort(), shipped.map(name => `reference/${name}`),
    'every shipped reference file is compared, so none can age silently')
})

test('manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing', () => {
  const runDir = freshRun('quick_review')
  const agentsPath = path.join(runDir, 'AGENTS.md')
  const phasesPath = path.join(runDir, 'reference/PHASES.md')
  fs.chmodSync(agentsPath, 0o000)
  fs.rmSync(phasesPath)
  fs.mkdirSync(phasesPath)
  try {
    const drift = manualDrift(runDir)
    assert.ok(drift.unreadable.includes('AGENTS.md'), 'EACCES manual must be unreadable')
    assert.ok(!drift.missing.includes('AGENTS.md'), 'EACCES manual must not be missing')
    assert.ok(drift.unreadable.includes('reference/PHASES.md'), 'EISDIR reference/PHASES.md must be unreadable')
    assert.ok(!drift.missing.includes('reference/PHASES.md'), 'EISDIR reference/PHASES.md must not be missing')
    assert.match(describeManualDrift(runDir) ?? '', /unreadable .*AGENTS\.md/)
  } finally {
    fs.chmodSync(agentsPath, 0o600)
    fs.rmSync(phasesPath, { recursive: true, force: true })
  }
})


test('a duplicate DEC id fails and a deleted id is never reused', () => {
  const runDir = freshRun('quick_review')
  const first = appendDecision(runDir, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  assert.equal(first, 'DEC-001')
  const ledger = path.join(runDir, 'decisions/DECISIONS.md')
  const rows = fs.readFileSync(ledger, 'utf8')
  assert.throws(() => {
    fs.writeFileSync(ledger, rows.replace('| DEC-001 |', '| DEC-001 |').replace(/\n$/, '\n| DEC-001 | frame_run | intake | confirm | none | user | confirmed | |\n'), 'utf8')
    decisionRows(runDir)
  }, /duplicate|DEC-001/)

  // A deleted last row must not recycle its number.
  fs.writeFileSync(ledger, rows, 'utf8')
  fs.writeFileSync(ledger, rows.replace(/\| DEC-001 \|[^\n]*\n/, ''), 'utf8')
  const second = appendDecision(runDir, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  assert.equal(second, 'DEC-002')
})

test('a leading-whitespace heading question is refused before the case is published', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-question-head-'))
  try {
    for (const [index, question] of ['  ## Next', '\t## Next', '  ## Where this is'].entries()) {
      const runDir = path.join(root, `case-${index}`)
      assert.throws(() => initRun({ runDir, bpPath: bp, runType: 'quick_review', question }), /question/)
      assert.equal(fs.existsSync(runDir), false)
    }
    assert.doesNotThrow(() => initRun({ runDir: path.join(root, 'bullet'), bpPath: bp, runType: 'quick_review', question: '  - phase: closed' }))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('initRun cleans staging directory on inbox-copy EACCES', () => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) return
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-init-eacces-'))
  const ws = path.join(root, 'ws')
  const inbox = path.join(ws, 'runs', '_inbox-rollback')
  fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
  fs.mkdirSync(path.join(inbox, 'extracted'), { recursive: true })
  fs.writeFileSync(path.join(inbox, 'BP.md'), '# BP\n')
  fs.writeFileSync(path.join(inbox, 'manifest.json'), JSON.stringify({ schema: 1 }))
  const blocked = path.join(inbox, 'extracted/blocked.txt')
  fs.writeFileSync(blocked, 'secret\n')
  fs.chmodSync(blocked, 0o000)
  try {
    assert.throws(() => initRun({ runDir: path.join(ws, 'runs/case-rollback'), inboxDir: inbox, runType: 'quick_review', question: 'q' }), /EACCES|EPERM/)
    assert.equal(fs.readdirSync(path.join(ws, 'runs')).some(n => n.startsWith('.case-rollback.init-')), false)
    assert.equal(fs.existsSync(path.join(ws, 'runs/case-rollback')), false)
  } finally {
    fs.chmodSync(blocked, 0o600)
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('withLock protects fresh 0-byte locks, heals aged orphan locks, and re-enters via symlink alias', () => {
  const prevWait = process.env.BSIM_LOCK_WAIT_MS
  process.env.BSIM_LOCK_WAIT_MS = '80'
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-lock-public-'))
  try {
    for (const name of ['.bsim.lock.reclaim', '.bsim.lock']) {
      const dir = path.join(base, `fresh-${name}`)
      fs.mkdirSync(dir)
      const target = path.join(dir, name)
      const fd = fs.openSync(target, 'wx')
      try {
        assert.throws(() => { withLock(dir, () => {}) }, /locked by another bsim process/)
        assert.equal(fs.existsSync(target), true)
        assert.equal(fs.fstatSync(fd).nlink, 1)
      } finally {
        fs.closeSync(fd)
      }
    }
    const agedDir = path.join(base, 'aged')
    fs.mkdirSync(agedDir)
    const agedLock = path.join(agedDir, '.bsim.lock')
    fs.writeFileSync(agedLock, '')
    const past = new Date(Date.now() - 10_000)
    fs.utimesSync(agedLock, past, past)
    let healed = false
    withLock(agedDir, () => { healed = true })
    assert.equal(healed, true)

    const realDir = path.join(base, 'real-case')
    const linkDir = path.join(base, 'link-case')
    fs.mkdirSync(realDir)
    fs.symlinkSync(realDir, linkDir)
    let reentered = false
    withLock(realDir, () => { withLock(linkDir, () => { reentered = true }) })
    assert.equal(reentered, true)
  } finally {
    if (prevWait === undefined) delete process.env.BSIM_LOCK_WAIT_MS
    else process.env.BSIM_LOCK_WAIT_MS = prevWait
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('mutateState, mutateStateWithAudit, and withGuardedCaseLock enforce pack compat, schema range, and expect ordering', () => {
  const runDir = freshRun('quick_review')
  const stateFile = path.join(runDir, 'state.json')
  const before = fs.readFileSync(stateFile, 'utf8')
  let calls = 0
  assert.throws(() => mutateStateWithAudit(runDir, (d) => { calls += 1; Reflect.set(d, 'phase', 'bad') }, { expect: () => false, staleMessage: 'stale-audit' }), /stale-audit/)
  assert.throws(() => mutateStateWithAudit(runDir, (d) => { calls += 1; Reflect.set(d, 'phase', 'bad') }, { expect: () => false }), /run state changed since it was read \(revision \d+\); reread and retry/)
  assert.throws(() => mutateState(runDir, (d) => { calls += 1; Reflect.set(d, 'phase', 'bad') }, { expect: () => false, staleMessage: 'stale-plain' }), /stale-plain/)
  assert.equal(calls, 0)
  assert.equal(fs.readFileSync(stateFile, 'utf8'), before)

  assert.equal(mutateStateWithAudit(runDir, (d) => { d.iteration = 1 }).revision, 1)
  const nonFnOpts: Parameters<typeof mutateStateWithAudit>[2] = {}
  Reflect.set(nonFnOpts, 'expect', 'not-a-function')
  assert.equal(mutateStateWithAudit(runDir, (d) => { d.iteration = 2 }, nonFnOpts).revision, 2)

  const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as { agent_pack: Record<string, unknown> }
  delete raw.agent_pack.behaviorDigest
  delete raw.agent_pack.assetsDigest
  raw.agent_pack.digest = 'f'.repeat(64)
  fs.writeFileSync(stateFile, `${JSON.stringify(raw, null, 2)}\n`)
  const mismatched = fs.readFileSync(stateFile, 'utf8')
  assert.throws(() => mutateState(runDir, (d) => { d.iteration += 1 }), /agent pack mismatch/)
  assert.throws(() => mutateStateWithAudit(runDir, (d) => { d.iteration += 1 }, { expect: () => false, staleMessage: 'stale-audit' }), /agent pack mismatch/)
  assert.throws(() => withGuardedCaseLock(runDir, () => true), /agent pack mismatch/)
  assert.equal(fs.readFileSync(stateFile, 'utf8'), mismatched)
  assert.equal(withGuardedCaseLock(runDir, () => 'ok', { allowPackMismatch: true }), 'ok')
  assert.equal(mutateState(runDir, (d) => { d.iteration = 3 }, { allowPackMismatch: true }).iteration, 3)

  const unsupported: Record<string, unknown> = { ...JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>, run_schema_version: 6 }
  fs.writeFileSync(stateFile, `${JSON.stringify(unsupported, null, 2)}\n`)
  assert.throws(() => mutateState(runDir, (d) => { d.iteration = 4 }, { allowPackMismatch: true }), /outside this pack's supported range/)
  delete unsupported.run_schema_version
  fs.writeFileSync(stateFile, `${JSON.stringify(unsupported, null, 2)}\n`)
  const recordFile = path.join(runDir, 'RUN_RECORD.md')
  fs.writeFileSync(recordFile, fs.readFileSync(recordFile, 'utf8').replace(/\| run_schema_version \| \d+ \|/, '| run_schema_version | 6 |'))
  assert.throws(() => withGuardedCaseLock(runDir, () => true, { allowPackMismatch: true }), /outside this pack's supported range/)
})
