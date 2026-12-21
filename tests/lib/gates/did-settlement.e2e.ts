import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { latestDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { bsim, reviewedViaCli, writeFinal } from '../../helpers/run.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

type StateJson = RunState & Record<string, unknown>

interface SourcesJson {
  sources: Array<{ readiness?: string; [key: string]: unknown }>
}

function atReviewed() {
  return reviewedViaCli('quick_review')
}

function assessment(runDir: string) {
  return path.join(runDir, 'assessment/ASSESSMENT.md')
}

function register(runDir: string) {
  return path.join(runDir, 'assessment/DECISIONS.md')
}

function final(runDir: string) {
  return path.join(runDir, 'deliverables/FINAL.md')
}

test('the assessment gate accepts the settled register', () => {
  const runDir = atReviewed()
  const result = runGate(runDir, 'assessment')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('a draft D-ID in the core conclusion fails', () => {
  const runDir = atReviewed()
  const file = assessment(runDir)
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('The plan depends on seat pricing holding.', 'The plan depends on D-001.'), 'utf8')
  assert.equal(runGate(runDir, 'assessment').ok, true)

  const reg = register(runDir)
  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| accepted |', '| draft |'), 'utf8')
  const result = runGate(runDir, 'assessment')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /D-001 with status draft/)
})

test('a settled D-ID needs evidence_ready and a real reviewer', () => {
  const runDir = atReviewed()
  const source = path.join(runDir, 'basis/sources.json')
  const data = JSON.parse(fs.readFileSync(source, 'utf8')) as SourcesJson
  data.sources.push({
    source_id: 'SRC-2',
    kind: 'url',
    locator: 'https://example.test',
    owner: 'lead',
    sha256: 'not_available',
    readiness: 'reference_only',
    sensitivity: 'public',
    note: 'reference only',
  })
  fs.writeFileSync(source, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const reg = register(runDir)
  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| SRC-1 |', '| SRC-2 |'), 'utf8')
  const referenceOnly = runGate(runDir, 'assessment')
  assert.equal(referenceOnly.ok, false)
  assert.match(referenceOnly.errors.join('; '), /SRC-2 is reference_only/)

  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| human:founder |', '| lead |'), 'utf8')
  const lead = runGate(runDir, 'assessment')
  assert.equal(lead.ok, false)
  assert.match(lead.errors.join('; '), /not DEC-\* or human/)
})

test('FINAL outcome cannot contradict the disposition', () => {
  const runDir = atReviewed()
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'reject', '--owner', 'operator']).status, 0)
  writeFinal(runDir)
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /outcome_kind adopted does not match the disposition reject/)
})

test('FINAL key judgments and source map only cite settled D-IDs', () => {
  const runDir = atReviewed()
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  writeFinal(runDir)
  assert.equal(runGate(runDir, 'final').ok, true)

  const h2 = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])!.id
  const file = final(runDir)
  const text = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, text.replace('## Key judgments\n\nThe plan depends on seat pricing and cash.', '## Key judgments\n\nD-999 is settled.'), 'utf8')
  const unknown = runGate(runDir, 'final')
  assert.equal(unknown.ok, false)
  assert.match(unknown.errors.join('; '), /D-999/)

  fs.writeFileSync(file, text.replace(`| summary | B-001 | none | ${h2} | BP |`, '| summary | B-001 | D-001 | DEC-999 | BP |'), 'utf8')
  const ghost = runGate(runDir, 'final')
  assert.equal(ghost.ok, false)
  assert.match(ghost.errors.join('; '), /DEC-999/)

  fs.writeFileSync(file, text.replace(new RegExp(`\\| claim \\| basis \\| judgment \\| decision \\| evidence \\|\\n\\|---\\|---\\|---\\|---\\|---\\|\\n\\| summary \\| B-001 \\| none \\| ${h2} \\| BP \\|`), ''), 'utf8')
  const noTable = runGate(runDir, 'final')
  assert.equal(noTable.ok, false)
  assert.match(noTable.errors.join('; '), /source-map table/)
})

test('a v5 register without a settled evidence id fails', () => {
  const runDir = atReviewed()
  const reg = register(runDir)
  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('| SRC-1 |', '| free text |'), 'utf8')
  const result = runGate(runDir, 'assessment')
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /without an SRC-\* evidence ref/)
})

test('a legacy register keeps the old claim-only rule', () => {
  const runDir = atReviewed()
  const stateFile = path.join(runDir, 'state.json')
  const data = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as StateJson
  data.run_schema_version = 4
  fs.writeFileSync(stateFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  const reg = register(runDir)
  fs.writeFileSync(reg, '# Decision register\n\n| D-ID | claim / judgment | evidence_refs |\n|---|---|---|\n| D-001 | claim only | BP |\n', 'utf8')
  const result = runGate(runDir, 'assessment')
  assert.equal(result.ok, true, result.errors.join('; '))
})

test('a closed run records closed_unpublished', () => {
  const runDir = atReviewed()
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  writeFinal(runDir)
  const closed = bsim(['advance', runDir, '--to', 'closed'])
  assert.equal(closed.status, 0, closed.stderr)
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as StateJson
  assert.equal(state.phase, 'closed')
  assert.equal(state.status, 'closed_unpublished')
})

test('re-advancing closed repairs the derived status', () => {
  const runDir = atReviewed()
  assert.equal(bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  writeFinal(runDir)
  assert.equal(bsim(['advance', runDir, '--to', 'closed']).status, 0)
  const stateFile = path.join(runDir, 'state.json')
  const legacy = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as StateJson
  legacy.status = 'draft_by_agent'
  fs.writeFileSync(stateFile, `${JSON.stringify(legacy, null, 2)}\n`, 'utf8')
  const repaired = bsim(['advance', runDir, '--to', 'closed'])
  assert.equal(repaired.status, 0, repaired.stderr)
  assert.equal((JSON.parse(fs.readFileSync(stateFile, 'utf8')) as StateJson).status, 'closed_unpublished')
})

test('the assessment gate names each malformed D row and reference', () => {
  const row = '| D-001 | Seat pricing holds at 120 | B-001 | SRC-1 | medium | high | accepted | human:founder | base |'
  const cases: Array<[string, string, RegExp]> = [
    ['blank claim', row.replace('Seat pricing holds at 120', ''), /has no claim/],
    ['unknown status', row.replace('| accepted |', '| draftish |'), /unknown status/],
    ['bad reviewer', row.replace('human:founder', 'lead'), /not DEC-\* or human/],
    ['unknown DEC', row.replace('human:founder', 'DEC-999'), /not in decisions/],
    ['no evidence ref', row.replace('| SRC-1 |', '|  |'), /without an SRC-/],
    ['unknown source', row.replace('SRC-1', 'SRC-9'), /not in basis\/sources\.json/],
  ]
  for (const [label, replacement, pattern] of cases) {
    const runDir = atReviewed()
    const file = register(runDir)
    const text = fs.readFileSync(file, 'utf8').replace(row, replacement)
    fs.writeFileSync(file, text, 'utf8')
    const result = runGate(runDir, 'assessment')
    assert.equal(result.ok, false, label)
    assert.match(result.errors.join('; '), pattern, label)
  }

  const unknown = atReviewed()
  const assessmentFile = assessment(unknown)
  fs.writeFileSync(assessmentFile, fs.readFileSync(assessmentFile, 'utf8').replace('The plan depends on seat pricing holding.', 'D-999 is settled.'), 'utf8')
  assert.match(runGate(unknown, 'assessment').errors.join('; '), /not in assessment\/DECISIONS\.md/)

  const missingSections = atReviewed()
  const missingFile = assessment(missingSections)
  fs.writeFileSync(missingFile, fs.readFileSync(missingFile, 'utf8').replace('## Human decisions needed', '## Other').replace('## Core conclusion', '## Other conclusion'), 'utf8')
  assert.match(runGate(missingSections, 'assessment').errors.join('; '), /missing ## Core conclusion/)
  assert.match(runGate(missingSections, 'assessment').errors.join('; '), /missing ## Human decisions needed/)

  const referenceOnly = atReviewed()
  const sourceFile = path.join(referenceOnly, 'basis/sources.json')
  const data = JSON.parse(fs.readFileSync(sourceFile, 'utf8')) as SourcesJson
  data.sources[0]!.readiness = 'reference_only'
  fs.writeFileSync(sourceFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  assert.match(runGate(referenceOnly, 'assessment').errors.join('; '), /reference_only, not evidence_ready/)
})

test('the final gate names a missing section and each malformed evidence-map row', () => {
  const ROW = (decision: string) => `| summary | B-001 | none | ${decision} | BP |`
  const cases: Array<[string, (text: string, row: string) => string, RegExp]> = [
    ['missing section', text => text.replace(/## Red team[\s\S]*?(?=## )/, ''), /missing section: Red team/],
    ['missing table', text => text, /needs a source-map table/],
    ['missing column', (text, row) => text
      .replace('| claim | basis | judgment | decision | evidence |', '| claim | basis | judgment | decision |')
      .replace(/\n\|---\|---\|---\|---\|---\|\n/, '\n|---|---|---|---|\n')
      .replace(row, row.replace(/ \| [^|\n]+ \|$/, ' |')), /needs claim, basis, judgment, decision, and evidence columns/],
    ['no rows', text => text.replace(/\| summary \|[^\n]+/, ''), /has no source-map row/],
    ['no claim', (text, row) => text.replace(row, row.replace('| summary |', '|  |')), /row has no claim/],
    ['unknown D-ID', (text, row) => text.replace(row, row.replace('| none |', '| D-999 |')), /not a settled D-ID/],
    ['unknown DEC', (text, row) => text.replace(row, row.replace(/\| DEC-\d+ \|/, '| DEC-999 |')), /DEC-999, which is not in decisions/],
    ['empty row', (text, row) => text.replace(row, '| summary |  |  |  |  |'), /names no basis, judgment, decision, or evidence/],
  ]
  for (const [label, mutate, pattern] of cases) {
    const runDir = atReviewed()
    assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
    writeFinal(runDir)
    assert.equal(runGate(runDir, 'final').ok, true, label)
    const h2 = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])!.id
    const row = ROW(h2)
    const file = final(runDir)
    const text = fs.readFileSync(file, 'utf8')
    const withoutTable = text.replace(/## Evidence map\n\n(?:\|.*\n?)+/, '## Evidence map\n\nno table')
    fs.writeFileSync(file, label === 'missing table' ? withoutTable : mutate(text, row), 'utf8')
    const result = runGate(runDir, 'final')
    assert.equal(result.ok, false, label)
    assert.match(result.errors.join('; '), pattern, label)
  }
})

test('FINAL Human decision record must cite the H2 decision', () => {
  const runDir = atReviewed()
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  writeFinal(runDir)
  const file = final(runDir)
  assert.equal(runGate(runDir, 'final').ok, true, 'the fixture cites the H2 row')
  const withOther = fs.readFileSync(file, 'utf8').replace(/\nDEC-\d+ adopted\./, '\nDEC-001 adopted.')
  fs.writeFileSync(file, withOther, 'utf8')
  const result = runGate(runDir, 'final')
  assert.equal(result.ok, false, 'another existing DEC is not the H2 decision')
  assert.match(result.errors.join('; '), /H2 decision/)
})

test('FINAL source map resolves basis ids and evidence files', () => {
  const runDir = atReviewed()
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  writeFinal(runDir)
  const file = final(runDir)
  assert.equal(runGate(runDir, 'final').ok, true, 'the fixture resolves')
  const good = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, good.replace('| summary | B-001 |', '| summary | B-999 |'), 'utf8')
  const missingBasis = runGate(runDir, 'final')
  assert.equal(missingBasis.ok, false, 'an unknown B-* must fail')
  assert.match(missingBasis.errors.join('; '), /B-999/)

  fs.writeFileSync(file, good.replace('| BP |', '| SRC-999 / missing.md |'), 'utf8')
  const missingFile = runGate(runDir, 'final')
  assert.equal(missingFile.ok, false, 'a missing evidence file must fail')
  assert.match(missingFile.errors.join('; '), /missing\.md|SRC-999/)
})

test('every B-*/DEC-*/SRC-* and named evidence file in FINAL sections resolves', () => {
  const runDir = atReviewed()
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator']).status, 0)
  writeFinal(runDir)
  const file = final(runDir)
  const good = fs.readFileSync(file, 'utf8')
  assert.equal(runGate(runDir, 'final').ok, true, 'the fixture resolves')

  const body = 'The plan depends on seat pricing and cash.'
  const cases: Array<[string, string, RegExp]> = [
    ['unknown basis id', 'B-999', /B-999/],
    ['unknown decision id', 'DEC-999', /DEC-999/],
    ['unknown source id', 'SRC-999', /SRC-999/],
    ['missing markdown evidence', 'deliverables/missing-evidence.md', /missing-evidence\.md/],
    ['missing pdf evidence', 'deliverables/missing-evidence.pdf', /missing-evidence\.pdf/],
  ]
  for (const [label, token, pattern] of cases) {
    fs.writeFileSync(file, good.replace(`## Key judgments\n\n${body}`, `## Key judgments\n\n${token} cited here.`), 'utf8')
    const result = runGate(runDir, 'final')
    assert.equal(result.ok, false, `${label} must fail final`)
    assert.match(result.errors.join('; '), pattern, label)
  }

  // A reference outside the source map and Key judgments resolves the same way.
  fs.writeFileSync(
    file,
    good.replace(`## Red team\n\n${body}`, '## Red team\n\nDEC-999 and deliverables/missing-evidence.pdf are named here.'),
    'utf8',
  )
  const other = runGate(runDir, 'final')
  assert.equal(other.ok, false, 'a reference outside Key judgments must resolve too')
  assert.match(other.errors.join('; '), /DEC-999/)
  assert.match(other.errors.join('; '), /missing-evidence\.pdf/)

  // The Evidence map cannot exempt a non-allowlisted evidence extension either.
  fs.writeFileSync(file, good.replace('| BP |', '| SRC-1, deliverables/missing-evidence.pdf |'), 'utf8')
  const map = runGate(runDir, 'final')
  assert.equal(map.ok, false, 'a missing .pdf in the Evidence map must fail')
  assert.match(map.errors.join('; '), /missing-evidence\.pdf/)

  // Boundary: real ids and an existing case file still resolve.
  fs.writeFileSync(
    file,
    good.replace(`## Key judgments\n\n${body}`, '## Key judgments\n\nB-001 and SRC-1 are settled; see basis/BASIS.md.'),
    'utf8',
  )
  assert.equal(runGate(runDir, 'final').ok, true, runGate(runDir, 'final').errors.join('; '))
})

test('checkAssessment resolves columns by table headers and rejects bare human reviewer prefix', () => {
  const runDir = atReviewed()
  const reg = register(runDir)
  fs.writeFileSync(
    reg,
    [
      '# Decision register (D-*)',
      '',
      '| D-ID | reviewer | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | plan_effect |',
      '|---|---|---|---|---|---|---|---|---|',
      '| D-001 | human:founder | Seat pricing holds | B-001 | SRC-1 | medium | high | accepted | base |',
      '',
    ].join('\n'),
    'utf8',
  )
  const reorderedOk = runGate(runDir, 'assessment')
  assert.equal(reorderedOk.ok, true, reorderedOk.errors.join('; '))

  fs.writeFileSync(reg, fs.readFileSync(reg, 'utf8').replace('human:founder', 'human:   '), 'utf8')
  const bareHuman = runGate(runDir, 'assessment')
  assert.equal(bareHuman.ok, false)
  assert.match(bareHuman.errors.join('; '), /reviewer is not DEC-\* or human/)

  fs.writeFileSync(
    reg,
    [
      '# Decision register (D-*)',
      '',
      '| claim_id | reviewer | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | plan_effect |',
      '|---|---|---|---|---|---|---|---|---|',
      '| D-001 | human:founder | Seat pricing holds | B-001 | SRC-1 | medium | high | accepted | base |',
      '',
    ].join('\n'),
    'utf8',
  )
  const badCol = runGate(runDir, 'assessment')
  assert.equal(badCol.ok, false)
  assert.match(badCol.errors.join('; '), /needs a d-id column/i)
})
