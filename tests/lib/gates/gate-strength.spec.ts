import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { diagnoseRun } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { decisionReviewedViaCli, reviewedViaCli, writeCandidate, writeFinal } from '../../helpers/run.ts'

function scratch(name: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `bsim-gate-${name}-`))
}

function clone(template: string): string {
  const target = path.join(scratch('clone'), 'runs', 'case-gate')
  fs.cpSync(template, target, { recursive: true })
  return target
}

function edit(file: string, change: (text: string) => string): void {
  fs.writeFileSync(file, change(fs.readFileSync(file, 'utf8')))
}

function errorsOf(runDir: string, gate: string): string[] {
  const result = runGate(runDir, gate)
  return result.ok ? [] : result.errors
}

test('the structure gate fails when CURRENT.md advertises a weaker gate set than phaseGates', () => {
  const runDir = clone(reviewedViaCli('quick_review', ['framed', 'basis', 'simulated']))
  const compass = path.join(runDir, 'CURRENT.md')
  const original = fs.readFileSync(compass, 'utf8')
  const gateLine = /^- Gate: (.*)$/m.exec(original)?.[0] ?? ''
  assert.ok(gateLine.includes('reviewed'), `fixture has a real gate line: ${gateLine}`)
  edit(compass, text => text.replace(gateLine, '- Gate: reviewed: `structure`'))
  assert.ok(errorsOf(runDir, 'structure').some(error => /Gate line/.test(error)))
  // The correct line passes again.
  fs.writeFileSync(compass, original)
  assert.deepEqual(errorsOf(runDir, 'structure'), [])
})

test('the assessment gate rejects placeholder-only core conclusion and human decision prose', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  const file = path.join(runDir, 'assessment/ASSESSMENT.md')
  edit(file, text => text.replace(/(## Core conclusion\n\n)[\s\S]*?(?=\n## )/, '$1TBD\n'))
  assert.ok(errorsOf(runDir, 'assessment').some(error => /Core conclusion/.test(error)))
  edit(file, text => text.replace(/(## Human decisions needed\n\n)[\s\S]*?(?=\n## |$)/, '$1TODO\n'))
  assert.ok(errorsOf(runDir, 'assessment').some(error => /Human decisions needed/.test(error)))
})

test('the frame gate rejects a multi-line placeholder objective and decision owner', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  const file = path.join(runDir, 'frame/GOAL.md')
  edit(file, text => text.replace(/(## Objective\n\n)[\s\S]*?(?=\n## )/, '$1- TBD\n- TBD\n'))
  assert.ok(errorsOf(runDir, 'frame').some(error => /Objective/.test(error)))
  edit(file, text => text.replace(/(## Decision owner\n\n)[\s\S]*?(?=\n## |$)/, '$1TBD\n\nTODO\n'))
  assert.ok(errorsOf(runDir, 'frame').some(error => /Decision owner/.test(error)))
})

test('the basis gate rejects a placeholder readiness summary before the digest freezes', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  edit(path.join(runDir, 'basis/BASIS.md'), text => text.replace(/(## Readiness Summary\n\n)[\s\S]*?(?=\n## )/, '$1TBD\n'))
  assert.ok(errorsOf(runDir, 'basis').some(error => /Readiness Summary/.test(error)))
})

test('the plan gate rejects a sketch candidate plan at validated', () => {
  const runDir = clone(decisionReviewedViaCli('decision_review'))
  writeCandidate(runDir, 'C1')
  const plan = path.join(runDir, 'candidates/C1/PLAN.md')
  assert.ok(fs.existsSync(plan), 'the decision template carries a candidate plan')
  edit(plan, text => text.replace(/^- plan_level: .*$/m, '- plan_level: sketch'))
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'validated'
  state.active_candidate = 'C1'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  const planErrors = errorsOf(runDir, 'plan')
  assert.ok(planErrors.some(error => /sketch is not accepted at validated/.test(error)), JSON.stringify(planErrors))
})

test('a strong_oppose verdict without H1 options fails the panel gate', () => {
  const runDir = clone(decisionReviewedViaCli('decision_review'))
  const verdictFile = path.join(runDir, 'panel/verdicts/cfo.json')
  const verdict = JSON.parse(fs.readFileSync(verdictFile, 'utf8')) as Record<string, unknown>
  verdict.verdict = 'strong_oppose'
  fs.writeFileSync(verdictFile, `${JSON.stringify(verdict, null, 2)}\n`)
  edit(path.join(runDir, 'panel/PANEL.md'), text => text
    .replace(/^Consensus: .*$/m, 'Consensus: mixed, cfo strongly opposes.')
    .replace(/^Dissent: .*$/m, 'Dissent: cfo strongly opposes the burn assumption.'))
  assert.ok(errorsOf(runDir, 'panel').some(error => /strong_oppose/.test(error)))
  edit(path.join(runDir, 'panel/PANEL.md'), text => `${text}\nH1 option: more evidence before signing.\n`)
  assert.ok(!errorsOf(runDir, 'panel').some(error => /strong_oppose/.test(error)))
})

test('a placeholder scenario trigger or human owner fails the scenario gate', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  const file = path.join(runDir, 'scenarios/SCENARIOS.md')
  const text = fs.readFileSync(file, 'utf8')
  const header = /^\|.*human_owner.*\|$/m.exec(text)?.[0] ?? ''
  const ownerCell = header.split('|').findIndex(cell => cell.trim() === 'human_owner') - 1
  assert.ok(ownerCell >= 0, `scenario table has a human_owner column: ${header}`)
  const rows = text.split('\n')
  const rowIndex = rows.findIndex(line => line.startsWith('| base'))
  assert.ok(rowIndex >= 0, 'scenario table has a base row')
  const cells = (rows[rowIndex] ?? '').split('|')
  cells[ownerCell + 1] = ' TBD '
  rows[rowIndex] = cells.join('|')
  fs.writeFileSync(file, rows.join('\n'))
  assert.ok(errorsOf(runDir, 'scenario').some(error => /human_owner/.test(error)))
})

test('a driver citing an unknown basis id fails the scenario gate', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  edit(path.join(runDir, 'scenarios/SCENARIOS.md'), text => text.replace(/B-00\d/g, 'B-999'))
  assert.ok(errorsOf(runDir, 'scenario').some(error => /unknown basis id B-999/.test(error)))
})

test('a readiness disagreement between BASIS.md and sources.json fails the sources gate', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  const sources = path.join(runDir, 'basis/sources.json')
  const ledger = JSON.parse(fs.readFileSync(sources, 'utf8')) as { sources: Array<Record<string, unknown>> }
  const first = ledger.sources[0]
  assert.ok(first)
  first.readiness = 'evidence_ready'
  fs.writeFileSync(sources, `${JSON.stringify(ledger, null, 2)}\n`)
  edit(path.join(runDir, 'basis/BASIS.md'), (text) => {
    const lines = text.split('\n')
    const index = lines.findIndex(line => line.startsWith('| SRC-1'))
    if (index < 0) return text
    lines[index] = (lines[index] ?? '').replace(/evidence_ready/g, 'reference_only')
    return lines.join('\n')
  })
  assert.ok(errorsOf(runDir, 'sources').some(error => /readiness disagree|disagrees/.test(error)))
})

test('a duplicated identity row in RUN_RECORD fails the record gate', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  edit(path.join(runDir, 'RUN_RECORD.md'), text => text.replace(/^\| run_id \|.*$/m, match => `${match}\n| run_id | case-IMPOSTOR |`))
  assert.ok(errorsOf(runDir, 'record').some(error => /repeats the run_id row/.test(error)))
})

test('a directory swapped for an artifact fails each gate as data, not a crashed errno', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  const target = path.join(runDir, 'assessment/ASSESSMENT.md')
  fs.rmSync(target)
  fs.mkdirSync(target)
  const errors = errorsOf(runDir, 'brief')
  assert.ok(errors.some(error => /not a regular file/.test(error)), JSON.stringify(errors))
  assert.ok(!errors.some(error => /crashed|EISDIR/.test(error)), JSON.stringify(errors))
})

test('an unknown candidate disposition option fails the final gate instead of skipping the outcome', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  writeFinal(runDir)
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.phase = 'closed'
  state.status = 'closed_unpublished'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  edit(path.join(runDir, 'deliverables/FINAL.md'), text => text
    .replace(/^- outcome_kind: .*$/m, '- outcome_kind: rejected'))
  edit(path.join(runDir, 'decisions/DECISIONS.md'), text => `${text.trimEnd()}\n| DEC-900 | candidate_disposition | reviewed | accept | C1 | operator | confirmed |  |\n`)
  const errors = errorsOf(runDir, 'final')
  assert.ok(errors.some(error => /not adopt\|revise\|alternative\|reject/.test(error)), JSON.stringify(errors))
})

test('the strict trajectory probe fails a run whose linked session log is missing', () => {
  const runDir = clone(reviewedViaCli('quick_review'))
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  state.session_id = 'session-gate-missing'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  const home = scratch('home')
  fs.mkdirSync(path.join(home, 'sessions'), { recursive: true })
  const report = diagnoseRun(runDir, { home })
  assert.ok(report.smells.some(smell => smell.kind === 'unreadable-session'), JSON.stringify(report.smells))
})

// BUG-758 regression
test('a fenced CURRENT.md phase decoy cannot hide a forged visible compass', () => {
  // `compassValue` regexed the raw lines, so a decoy inside a fence matched first
  // and the forged visible line was shadowed; fenced text is invisible to the
  // grammar (G9), so the visible line must be the one compared (BUG-758).
  const runDir = clone(reviewedViaCli('quick_review', ['framed', 'basis', 'simulated']))
  const compass = path.join(runDir, 'CURRENT.md')
  assert.deepEqual(errorsOf(runDir, 'structure'), [], 'the fixture must start green')

  const text = fs.readFileSync(compass, 'utf8')
  const phaseLine = /^- phase: (.*)$/m.exec(text)?.[0] ?? ''
  assert.ok(phaseLine !== '', 'the fixture has a real phase line')
  edit(compass, value => value.replace(phaseLine, `\`\`\`\n${phaseLine}\n\`\`\`\n- phase: bogus_phase`))

  assert.ok(
    errorsOf(runDir, 'structure').some(error => /phase mismatch/.test(error)),
    'the forged visible phase must be compared',
  )
})
