import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeTransaction } from '../../../packages/bizsim-pack/src/lib/write.ts'
import { parseDocument, tableRows } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { appendCheckLog, appendDecision, decisionRows } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { checkAssessment } from '../../../packages/bizsim-pack/src/lib/gates/assessment.ts'
import { checkPev } from '../../../packages/bizsim-pack/src/lib/gates/pev.ts'
import { checkFinal } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { checkFrame } from '../../../packages/bizsim-pack/src/lib/gates/frame.ts'
import { checkAuthorize } from '../../../packages/bizsim-pack/src/lib/gates/authorize.ts'
import { checkReview } from '../../../packages/bizsim-pack/src/lib/gates/review.ts'
import { checkPanel } from '../../../packages/bizsim-pack/src/lib/gates/panel.ts'
import { freshRun, reviewedViaCli, decisionReviewedViaCli, writeFinal, runCliInProcess } from '../../helpers/run.ts'

const HEADER = '# Decisions\n\n| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n'

function tmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test('append writes a new line when the ledger lacks a trailing newline and seeds an empty ledger header', () => {
  const root = tmpDir('bsim-r8-newline-')
  try {
    fs.mkdirSync(path.join(root, 'decisions'), { recursive: true })
    const target = path.join(root, 'decisions/DECISIONS.md')
    fs.writeFileSync(target, `${HEADER}| DEC-000 | frame_run | intake | confirm | none | user | confirmed | old |`)
    writeTransaction(root, [{
      file: 'decisions/DECISIONS.md',
      append: true,
      text: '| DEC-001 | frame_run | intake | confirm | none | user | confirmed | new |\n',
    }])
    const text = fs.readFileSync(target, 'utf8')
    assert.ok(text.split('\n').includes('| DEC-001 | frame_run | intake | confirm | none | user | confirmed | new |'), text)

    fs.writeFileSync(target, '')
    writeTransaction(root, [{ file: 'decisions/DECISIONS.md', append: true, text: '| DEC-002 | frame_run | intake | confirm | none | user | confirmed | fresh |\n', header: HEADER }])
    const empty = fs.readFileSync(target, 'utf8')
    assert.ok(empty.startsWith('# Decisions'))
    assert.match(empty, /\| DEC-002 \|/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }

  // The real append paths share the same fix.
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'decisions/DECISIONS.md'), '')
  appendDecision(runDir, { type: 'frame_run', option: 'confirm', note: 'x', owner: 'operator' })
  assert.equal(decisionRows(runDir)[0]?.type, 'frame_run')
  const checksFile = path.join(runDir, 'logs/checks.md')
  fs.mkdirSync(path.dirname(checksFile), { recursive: true })
  fs.writeFileSync(checksFile, '| when | gate | result | detail |\n|---|---|---|---|\n| t | g | PASS | ok |')
  appendCheckLog(runDir, 'round8', true, 'ok')
  assert.doesNotThrow(() => tableRows(parseDocument(fs.readFileSync(checksFile, 'utf8'))))
})

test('checkAssessment and checkPev use the RUN_RECORD schema fallback after state.run_schema_version is deleted', () => {
  const a = reviewedViaCli('quick_review')
  const assessmentFile = path.join(a, 'assessment/DECISIONS.md')
  const lines = fs.readFileSync(assessmentFile, 'utf8').split('\n')
  const index = lines.findIndex(line => /^\|\s*D-\d+/.test(line))
  const cells = (lines[index] ?? '').split('|')
  cells[2] = ' TBD '
  lines[index] = cells.join('|')
  fs.writeFileSync(assessmentFile, lines.join('\n'))
  assert.equal(checkAssessment(a).ok, false)
  const stateFile = path.join(a, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  assert.equal(checkAssessment(a).ok, false)

  const b = decisionReviewedViaCli('decision_review')
  const validate = path.join(b, 'pev/a/iter-1/VALIDATE.md')
  fs.writeFileSync(validate, fs.readFileSync(validate, 'utf8').replace(/^- source_basis_digest: .*$/m, `- source_basis_digest: ${'c'.repeat(64)}`))
  assert.equal(checkPev(b).ok, false)
  const bStateFile = path.join(b, 'state.json')
  const bState = JSON.parse(fs.readFileSync(bStateFile, 'utf8')) as Record<string, unknown>
  delete bState.run_schema_version
  fs.writeFileSync(bStateFile, `${JSON.stringify(bState, null, 2)}\n`)
  assert.equal(checkPev(b).ok, false)
})

test('checkFinal resolves D-IDs by the header column after a register reorder', async () => {
  const runDir = reviewedViaCli('quick_review')
  await runCliInProcess(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])
  await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  writeFinal(runDir)
  const finalFile = path.join(runDir, 'deliverables/FINAL.md')
  fs.writeFileSync(finalFile, fs.readFileSync(finalFile, 'utf8').replace('| summary | B-001 | none | DEC-004 | BP |', '| summary | B-001 | D-001 | DEC-004 | BP |'))
  assert.equal(checkFinal(runDir).ok, true)

  const file = path.join(runDir, 'assessment/DECISIONS.md')
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  const headerAt = lines.findIndex(line => line.trim().startsWith('|') && /D-ID/i.test(line))
  const headers = (lines[headerAt] ?? '').split('|').map(cell => cell.trim()).filter(Boolean)
  const statusAt = headers.indexOf('status')
  const idAt = headers.indexOf('D-ID')
  const order = [statusAt, idAt, ...headers.map((_, index) => index).filter(index => index !== statusAt && index !== idAt)]
  for (let index = headerAt; index < lines.length; index += 1) {
    if (!(lines[index] ?? '').trim().startsWith('|')) continue
    const body = (lines[index] ?? '').split('|').map(cell => cell.trim()).slice(1, -1)
    lines[index] = `| ${order.map(position => body[position] ?? '').join(' | ')} |`
  }
  fs.writeFileSync(file, lines.join('\n'))
  assert.equal(checkAssessment(runDir).ok, true)
  assert.equal(checkFinal(runDir).ok, true)
})

test('draft decision rows no longer satisfy frame, authorize, review or final gates', async () => {
  const runDir = reviewedViaCli('quick_review')
  await runCliInProcess(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])
  await runCliInProcess(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  writeFinal(runDir)
  assert.equal(checkFrame(runDir).ok, true)
  assert.equal(checkAuthorize(runDir).ok, true)
  assert.equal(checkReview(runDir).ok, true)
  assert.equal(checkFinal(runDir).ok, true)
  const file = path.join(runDir, 'decisions/DECISIONS.md')
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\| confirmed \|/g, '| draft |'))
  assert.equal(checkFrame(runDir).ok, false)
  assert.equal(checkAuthorize(runDir).ok, false)
  assert.equal(checkReview(runDir).ok, false)
  assert.equal(checkFinal(runDir).ok, false)
})

test('parseDecisionRows resolves the decision ledger columns from its header after a reorder', () => {
  const runDir = freshRun()
  appendDecision(runDir, { type: 'frame_run', option: 'confirm', note: 'x', owner: 'operator' })
  const file = path.join(runDir, 'decisions/DECISIONS.md')
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    if (!(lines[index] ?? '').startsWith('|')) continue
    const cells = (lines[index] ?? '').split('|').map(cell => cell.trim())
    const left = cells[2] ?? ''
    const right = cells[3] ?? ''
    cells[2] = right
    cells[3] = left
    lines[index] = `| ${cells.slice(1, -1).join(' | ')} |`
  }
  fs.writeFileSync(file, lines.join('\n'))
  const rows = decisionRows(runDir)
  assert.equal(rows[0]?.type, 'frame_run')
  assert.equal(rows[0]?.phase, 'intake')
  assert.equal(checkFrame(runDir).errors.some(error => /frame_run/.test(error)), false)
})

test('the panel gate accepts the spec must_answer_questions field name', () => {
  const runDir = decisionReviewedViaCli('decision_review')
  assert.equal(checkPanel(runDir).ok, true)
  const dir = path.join(runDir, 'panel/verdicts')
  for (const name of fs.readdirSync(dir).filter(entry => entry.endsWith('.json'))) {
    const file = path.join(dir, name)
    const verdict = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
    verdict.must_answer_questions = verdict.must_answer
    delete verdict.must_answer
    fs.writeFileSync(file, `${JSON.stringify(verdict, null, 2)}\n`)
  }
  const result = checkPanel(runDir)
  assert.equal(result.ok, true, result.errors.slice(0, 4).join('; '))
})

test('bsim brief --write --json emits structured JSON and exits 2 on failure', async () => {
  const runDir = freshRun()
  const result = await runCliInProcess(['brief', runDir, '--write', '--json'])
  assert.equal(result.status, 2)
  const parsed = JSON.parse(result.stdout) as { errors?: unknown[] }
  assert.ok(Array.isArray(parsed.errors) && parsed.errors.length > 0)
})

test('validateState rejects a string comparison_round', () => {
  const runDir = decisionReviewedViaCli('decision_review')
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  state.comparison_round = '3'
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  assert.throws(() => readState(runDir), /comparison_round/)
  state.comparison_round = 3
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  assert.equal(readState(runDir).comparison_round, 3)
  state.comparison_round = 0
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  assert.equal(readState(runDir).comparison_round, 0, '0.7.3 rerun states with 0 must still read')
})
