import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { validateBrief } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { exportCase, importCase } from '../../../packages/bizsim-pack/src/lib/case-export.ts'
import {
  candidateDispositionProblem,
  decisionRejection,
  latestDecision,
  retryExhausted,
} from '../../../packages/bizsim-pack/src/lib/decisions.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { checkFrame } from '../../../packages/bizsim-pack/src/lib/gates/frame.ts'
import { checkAssessment } from '../../../packages/bizsim-pack/src/lib/gates/assessment.ts'
import { gateApplies, phaseGates } from '../../../packages/bizsim-pack/src/lib/gates/phase-gates.ts'
import { readVersionedGateState } from '../../../packages/bizsim-pack/src/lib/gates/read-state.ts'
import { checkSources } from '../../../packages/bizsim-pack/src/lib/gates/sources.ts'
import {
  appendFeedback,
  archivedDecisionLines,
  pendingBlockRequest,
} from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { readState, recordSchemaVersionOf } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { formulaUnitError, parseUnitSpec, unitVocabularyError } from '../../../packages/bizsim-pack/src/shared/what-if.ts'
import { freshRun, writeBasis } from '../../helpers/run.ts'
import { writeFile } from '../../helpers/paths.ts'

function write(runDir: string, rel: string, text: string): void {
  writeFile(path.join(runDir, rel), text)
}

function readJson(file: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
}

// BUG-1089
test('fails closed when state.json drops run_schema_version while RUN_RECORD declares a version', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const statePath = path.join(runDir, 'state.json')
  const state = readJson(statePath)
  delete state.run_schema_version
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')

  const result = readVersionedGateState(runDir)
  assert.ok('early' in result && result.early)
  assert.equal(result.early.ok, false)
  assert.match(result.early.errors.join('; '), /run_schema_version/i)

  const frameResult = checkFrame(runDir)
  assert.equal(frameResult.ok, false)
  assert.match(frameResult.errors.join('; '), /run_schema_version/i)
})

// BUG-1090
test('rejects spoofed and filesystem-root logs/migration.json with G17 containment', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-pub-'))
  const dst = freshRun({ type: 'quick_review' })
  const other = freshRun({ type: 'quick_review' })
  const home = path.join(tmp, 'home')
  const sessionsDir = path.join(home, 'sessions', '--ws--', 'session-1')
  fs.mkdirSync(sessionsDir, { recursive: true })
  const otherFinal = path.join(other, 'deliverables', 'FINAL.md')
  writeFile(otherFinal, '# other\n')

  const statePath = path.join(dst, 'state.json')
  const state = readJson(statePath)
  state.phase = 'closed'
  state.status = 'closed_unpublished'
  state.session_id = 'session-1'
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')

  // Case A: spoofed logs/migration.json pointing at unrelated case
  write(dst, 'logs/migration.json', JSON.stringify({ schema: 1, migrated_from: other }))
  write(dst, 'deliverables/FINAL.md', '# dst\n')
  const logFile = path.join(sessionsDir, 'session.v4.jsonl')
  writeFile(logFile, [
    JSON.stringify({ type: 'session/header', cwd: path.dirname(path.dirname(dst)) }),
    JSON.stringify({ seq: 1, type: 'deliverables/presented', data: { files: [{ path: otherFinal, description: 'brief' }] } }),
  ].join('\n') + '\n')

  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    assert.throws(() => publishRun(dst), /G17|not presented|outside/i)
    // Case B: filesystem root must never disable G17 containment
    write(dst, 'logs/migration.json', JSON.stringify({ schema: 1, migrated_from: '/' }))
    writeFile(logFile, [
      JSON.stringify({ type: 'session/header', cwd: path.dirname(path.dirname(dst)) }),
      JSON.stringify({ seq: 2, type: 'deliverables/presented', data: { files: [{ path: '/etc/passwd', description: 'brief' }] } }),
    ].join('\n') + '\n')
    assert.throws(() => publishRun(dst), /G17/i)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})

// BUG-1091 (library owner)
test('does not clear pending block request on spoofed system feedback row without confirmed DEC-id', () => {
  const runDir = freshRun({ type: 'quick_review' })
  appendFeedback(runDir, {
    source: 'human',
    text: 'stop and wait',
    disposition: 'pending',
    route: 'human_decision',
  })
  assert.equal(pendingBlockRequest(runDir), 'stop and wait')

  // Spoofed system row with no matching confirmed block_disposition DEC-*
  appendFeedback(runDir, {
    source: 'system',
    text: 'block_disposition resume',
    disposition: 'accepted',
    route: 'human_decision',
    evidence: 'DEC-999',
  })
  assert.equal(pendingBlockRequest(runDir), 'stop and wait')
})

// BUG-1092
test('resolves D-ID column by header name in checkSources even on reordered tables', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  write(runDir, 'assessment/ASSESSMENT.md', '# Assessment\n\nSummary.\n')
  write(runDir, 'assessment/DECISIONS.md', [
    '# Decisions',
    '',
    '| Claim / Judgment | D-ID | basis_refs | evidence_refs | calc_refs | assumptions | status | reviewer | note |',
    '|---|---|---|---|---|---|---|---|---|',
    '| Fake claim | D-1 | B-001 | SRC-999 | - | - | accepted | DEC-001 | ok |',
    '',
  ].join('\n'))

  const result = checkSources(runDir)
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /SRC-999/)
})

// BUG-1093
test('uses Object.hasOwn guards against prototype keys in phase-gates and decisions', () => {
  assert.deepEqual(phaseGates('quick_review', 'constructor'), [])
  assert.equal(gateApplies('toString', 9), true)
  assert.equal(gateApplies('valueOf', 9), true)
  const state = { phase: 'intake', status: 'draft_by_agent', run_type: 'quick_review' }
  const msg = decisionRejection(null, state, 'constructor', 'x')
  assert.ok(typeof msg === 'string' && msg.length > 0)
})

// BUG-1094
test('rejects empty, negative, and duplicate run_schema_version rows in RUN_RECORD.md', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const recordPath = path.join(runDir, 'RUN_RECORD.md')
  const base = fs.readFileSync(recordPath, 'utf8')

  fs.writeFileSync(recordPath, base.replace(/\|\s*run_schema_version\s*\|\s*\d+\s*\|/, '| run_schema_version |  |'), 'utf8')
  assert.equal(recordSchemaVersionOf(runDir), null)

  fs.writeFileSync(recordPath, base.replace(/\|\s*run_schema_version\s*\|\s*\d+\s*\|/, '| run_schema_version | -5 |'), 'utf8')
  assert.equal(recordSchemaVersionOf(runDir), null)

  fs.writeFileSync(recordPath, base.replace(/(\|\s*run_schema_version\s*\|\s*\d+\s*\|)/, '$1\n| run_schema_version | 99 |'), 'utf8')
  assert.equal(recordSchemaVersionOf(runDir), null)
})

// BUG-1095
test('ignores empty iter-01 directory when counting numeric PEV retry slots', () => {
  const runDir = freshRun({ type: 'decision_review' })
  fs.mkdirSync(path.join(runDir, 'candidates', 'C-1', 'pev', 'c', 'iter-01'), { recursive: true })
  for (const n of [1, 2, 3]) {
    write(runDir, `candidates/C-1/pev/c/iter-${n}/VALIDATE.md`, '---\nvalidation_verdict: fail\n---\n')
  }
  assert.equal(retryExhausted(runDir, ['C-1']), true)
})

// BUG-1096
test('clears candidate-bound validated H2 disposition after review_route switches to finalize', () => {
  const runDir = freshRun({ type: 'decision_review' })
  write(runDir, 'decisions/DECISIONS.md', [
    '# Decisions',
    '',
    '| id | type | phase | option | target | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-001 | review_route | frame | candidates | none | human | confirmed | pick candidates |',
    '| DEC-002 | candidate_selection | reviewed | select | C-1 | human | confirmed | select C-1 |',
    '| DEC-003 | candidate_disposition | validated | adopt | C-1 | human | confirmed | adopt C-1 |',
    '| DEC-004 | review_route | reviewed | finalize | none | human | confirmed | switch to finalize |',
    '',
  ].join('\n'))

  assert.equal(latestDecision(runDir, 'candidate_disposition'), null)
  assert.ok(candidateDispositionProblem(runDir) !== null)
})

// BUG-1097
test('rejects draft/stop reviewer DEC-id and TBD placeholder cells in checkAssessment', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  write(runDir, 'decisions/DECISIONS.md', [
    '# Decisions',
    '',
    '| id | type | phase | option | target | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-001 | review_route | reviewed | stop | none | human | draft | NOT confirmed |',
    '',
  ].join('\n'))
  write(runDir, 'assessment/ASSESSMENT.md', '# Assessment\n\n## Core conclusion\n\nGo.\n\n## Human decisions needed\n\nNone.\n')
  write(runDir, 'assessment/DECISIONS.md', [
    '# Decisions',
    '',
    '| D-ID | claim | basis_refs | evidence_refs | confidence | impact | plan_effect | status | reviewer | note |',
    '|---|---|---|---|---|---|---|---|---|---|',
    '| D-1 | TBD | TBD | SRC-1 | TBD | TBD | TBD | accepted | DEC-001 | TBD |',
    '',
  ].join('\n'))

  const result = checkAssessment(runDir)
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /TBD|placeholder|confirmed|stop/i)
})

// BUG-1098
test('canonicalizes backticked source_id readiness when computing basisDigest', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const mdPath = path.join(runDir, 'basis/BASIS.md')
  const baseMd = fs.readFileSync(mdPath, 'utf8')
  const backticked = baseMd.replace('| SRC-1 | bp |', '| `SRC-1` | bp |')
  fs.writeFileSync(mdPath, backticked, 'utf8')
  const before = basisDigest(runDir)

  fs.writeFileSync(mdPath, backticked.replace('evidence_ready', 'pending_approval'), 'utf8')
  const after = basisDigest(runDir)
  assert.equal(after, before)
})

// BUG-1099
test('preserves executable mode on bin/bsim across exportCase and importCase', () => {
  const src = freshRun({ type: 'quick_review' })
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-exp-'))
  const archive = path.join(tmp, 'case.tgz')
  const dst = path.join(tmp, 'imported')
  const binPath = path.join(src, 'bin', 'bsim')
  assert.ok(fs.existsSync(binPath))
  fs.chmodSync(binPath, 0o755)
  exportCase(src, { out: archive })
  importCase(archive, dst)
  const importedMode = fs.statSync(path.join(dst, 'bin', 'bsim')).mode & 0o777
  assert.equal(importedMode, 0o755)
})

// BUG-1100
test('refuses non-array provenance.decisions_recorded in writeBrief before normalizing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  write(runDir, 'decisions/DECISIONS.md', [
    '# Decisions',
    '',
    '| id | type | phase | option | target | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-001 | frame_run | intake | confirm | none | human | confirmed | ok |',
    '',
  ].join('\n'))
  write(runDir, 'assessment/DECISION.json', JSON.stringify({
    schema: 'decision-brief/1',
    provenance: { decisions_recorded: 'DEC-001' },
  }, null, 2))
  const result = writeBrief(runDir)
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /decisions_recorded.*array/i)
})

// BUG-1101
test('rejects duplicate crux ids and non-array crux refs in validateBrief', () => {
  const result = validateBrief({
    schema: 'decision-brief/1',
    question: 'Go?',
    recommendation: 'go',
    confidence: 'medium',
    crux: [
      { id: 'C1', claim: 'a', status: 'not_verified', refs: 12345 },
      { id: 'C1', claim: 'b', status: 'rejected', refs: 'not-an-array' },
    ],
  })
  assert.ok(result.errors.length > 0)
  assert.match(result.errors.join('; '), /repeats C1|duplicate.*C1/i)
  assert.match(result.errors.join('; '), /refs.*array/i)
})

// BUG-1102
test('excludes confirmed frame_run revise/reject rows from archivedDecisionLines', () => {
  const runDir = freshRun({ type: 'quick_review' })
  write(runDir, 'history/iter-0/decisions/DECISIONS.md', [
    '# Decisions',
    '',
    '| id | type | phase | option | target | owner | status | note |',
    '|---|---|---|---|---|---|---|---|',
    '| DEC-001 | frame_run | intake | revise | none | user | confirmed | needs changes |',
    '| DEC-002 | frame_run | intake | reject | none | user | confirmed | bad frame |',
    '',
  ].join('\n'))
  assert.deepEqual(archivedDecisionLines(runDir, 0, 'frame_run'), [])
  assert.ok(readState(runDir).run_id.length > 0)
})

// BUG-1128
test('rejects flow-rate cash in runway and currency/scale/period on ltv margin and lifetime', () => {
  assert.notEqual(formulaUnitError('calc.runway.v1', { cash: 'USD/month', monthly_burn: 'USD/month' }), null)
  assert.notEqual(formulaUnitError('calc.runway.v1', { cash: 'EUR/year', monthly_burn: 'EUR/month' }), null)
  assert.notEqual(formulaUnitError('calc.ltv.v1', { arpu: 'EUR', margin: 'EUR', lifetime_months: 'months' }), null)
  assert.notEqual(formulaUnitError('calc.ltv.v1', { arpu: 'EUR', margin: 'ratio', lifetime_months: 'EUR/month' }), null)
})

// BUG-1129
test('rejects suffix-scaled currency tokens, invalid slash denominators, and conflicting periods', () => {
  for (const bad of ['USDk', '100 USDk', 'EUR/month/year', 'USD/USD', 'USD/abc', 'USD/yearfoo', 'USD/seatbelt', 'USD//month']) {
    assert.notEqual(unitVocabularyError(bad), null, `expected unitVocabularyError(${bad}) to be non-null`)
  }
  assert.equal(parseUnitSpec('USDk').currency, null)
  assert.equal(unitVocabularyError('USD/month'), null)
  assert.equal(unitVocabularyError('CNY/customer'), null)
})
