import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { checkBasis } from '../../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { mutateState, RUN_SCHEMA_VERSION } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { bsim, defaultBasisRow, freshRun, writeBasis, writeFrame } from '../../helpers/run.ts'

function writeBasisJson(runDir: string, items: Record<string, unknown>[]): void {
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'basis/basis.json'),
    `${JSON.stringify({ schema_version: 1, items }, null, 2)}\n`,
    'utf8',
  )
}

function readBasisJson(runDir: string): { schema_version: number; items: Record<string, unknown>[] } {
  return JSON.parse(fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8')) as {
    schema_version: number
    items: Record<string, unknown>[]
  }
}

function basisItem(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    basis_id: 'B-001',
    role: 'bp_number',
    source_ref: 'SRC-1',
    value_kind: 'number',
    value: '1200',
    unit: 'CNY',
    time_scope: 'monthly',
    materiality: 'decision_critical',
    use_mode: 'base',
    status: 'usable',
    confidence: 'high',
    frame_ref: '',
    route_or_revisit: 'none',
    ...overrides,
  }
}

test('RUN_SCHEMA_VERSION bumps to 13', () => {
  assert.equal(RUN_SCHEMA_VERSION, 14)
})

test('bsim basis --write replaces only ## Basis Items under lock before freeze and supports read-only preview', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir, [defaultBasisRow()])
  mutateState(runDir, (s) => {
    s.phase = 'basis'
    s.basis_digest = null
  })

  const mdFile = path.join(runDir, 'basis/BASIS.md')
  const sentinel = '\n## Conflict Register\n\nKeep me byte-for-byte | intact.\n'
  fs.writeFileSync(mdFile, `${fs.readFileSync(mdFile, 'utf8')}${sentinel}`, 'utf8')
  const beforeMd = fs.readFileSync(mdFile, 'utf8')

  writeBasisJson(runDir, [
    basisItem({ basis_id: 'B-001', value: '1200', unit: 'CNY', time_scope: 'monthly' }),
    basisItem({
      basis_id: 'B-002',
      role: 'assumption',
      value: 'note | with pipe',
      value_kind: 'statement',
      unit: 'text',
      time_scope: 'year 1',
      materiality: 'scenario_material',
      use_mode: 'sensitivity',
      status: 'conditional',
      confidence: 'medium',
      route_or_revisit: 'revisit:pilot',
    }),
  ])

  const preview = bsim(['basis', runDir])
  assert.equal(preview.status, 0, preview.stderr)
  assert.match(preview.stdout, /\| B-001 \|/)
  assert.match(preview.stdout, /note \\\| with pipe/)
  assert.equal(fs.readFileSync(mdFile, 'utf8'), beforeMd, 'read-only preview must not modify BASIS.md')

  const written = bsim(['basis', runDir, '--write', '--json'])
  assert.equal(written.status, 0, written.stderr)
  const payload = JSON.parse(written.stdout) as { ok?: boolean; count?: number; file?: string }
  assert.equal(payload.ok, true)
  assert.equal(payload.count, 2)
  assert.equal(payload.file, 'basis/BASIS.md')

  const afterMd = fs.readFileSync(mdFile, 'utf8')
  assert.ok(afterMd.includes('## Readiness Summary'))
  assert.ok(afterMd.includes('## Sources'))
  assert.ok(afterMd.includes('## Coverage'))
  assert.ok(afterMd.includes(sentinel.trim()), 'unrelated sections must survive verbatim')
  assert.ok(afterMd.includes('note \\| with pipe'), 'pipe characters must be escaped inside GFM cells')
  const gate = checkBasis(runDir)
  assert.equal(gate.ok, true, gate.errors.join('; '))
})

test('bsim basis --write refuses disallowed phases, frozen basis, blocked/superseded runs, grammar errors, and symlinks', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir, [defaultBasisRow()])
  const mdFile = path.join(runDir, 'basis/BASIS.md')
  const originalMd = fs.readFileSync(mdFile, 'utf8')

  mutateState(runDir, (s) => { s.phase = 'framed'; s.basis_digest = null })
  const framed = bsim(['basis', runDir, '--write'])
  assert.equal(framed.status, 2)
  assert.match(framed.stderr, /advance.*--to basis/i)

  mutateState(runDir, (s) => { s.phase = 'simulated'; s.basis_digest = null })
  assert.equal(bsim(['basis', runDir, '--write']).status, 2)

  mutateState(runDir, (s) => { s.phase = 'basis'; s.basis_digest = basisDigest(runDir) })
  const frozen = bsim(['basis', runDir, '--write'])
  assert.equal(frozen.status, 2)
  assert.match(frozen.stderr, /frozen/i)

  mutateState(runDir, (s) => { s.phase = 'basis'; s.basis_digest = null; s.status = 'blocked' })
  assert.equal(bsim(['basis', runDir, '--write']).status, 2)

  mutateState(runDir, (s) => { s.phase = 'basis'; s.basis_digest = null; s.status = 'superseded' })
  assert.equal(bsim(['basis', runDir, '--write']).status, 2)

  mutateState(runDir, (s) => { s.phase = 'closed'; s.basis_digest = null; s.status = 'closed_unpublished' })
  assert.equal(bsim(['basis', runDir, '--write']).status, 2)
  assert.equal(fs.readFileSync(mdFile, 'utf8'), originalMd)

  // Broken Markdown grammar fails closed leaving disk untouched.
  mutateState(runDir, (s) => { s.phase = 'basis'; s.basis_digest = null; s.status = 'draft_by_agent' })
  const brokenMd = `${originalMd}\n\`\`\`\nunclosed fence\n`
  fs.writeFileSync(mdFile, brokenMd, 'utf8')
  const grammarFail = bsim(['basis', runDir, '--write'])
  assert.equal(grammarFail.status, 2)
  assert.equal(fs.readFileSync(mdFile, 'utf8'), brokenMd)

  // Symlinked basis.json and BASIS.md fail closed without touching target.
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-basis-sym-'))
  const extJson = path.join(outside, 'basis.json')
  fs.writeFileSync(extJson, fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8'), 'utf8')
  fs.writeFileSync(mdFile, originalMd, 'utf8')
  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  fs.symlinkSync(extJson, path.join(runDir, 'basis/basis.json'))
  assert.equal(bsim(['basis', runDir, '--write']).status, 2)

  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), fs.readFileSync(extJson, 'utf8'), 'utf8')
  const extMd = path.join(outside, 'BASIS.md')
  fs.writeFileSync(extMd, originalMd, 'utf8')
  fs.rmSync(mdFile)
  fs.symlinkSync(extMd, mdFile)
  assert.equal(bsim(['basis', runDir, '--write']).status, 2)
  assert.equal(fs.readFileSync(extMd, 'utf8'), originalMd)
})

test('checkBasis enforces value/unit/time_scope agreement and status/use_mode rules on v13 while exempting v12', () => {
  // 1. Numeric normalization passes on v13 (`1200` vs `` `1,200.00` ``).
  const normRun = freshRun({ type: 'quick_review' })
  writeFrame(normRun)
  const normRow = defaultBasisRow('B-001')
  normRow[4] = '`1,200.00`'
  normRow[5] = 'CNY'
  normRow[6] = 'monthly'
  writeBasis(normRun, [normRow])
  const normData = readBasisJson(normRun)
  normData.items[0]!.value = 1200
  normData.items[0]!.unit = 'CNY'
  normData.items[0]!.time_scope = 'monthly'
  writeBasisJson(normRun, normData.items)
  assert.equal(checkBasis(normRun).ok, true, checkBasis(normRun).errors.join('; '))

  // 2. 10x value drift, unit drift, time_scope drift, and numeric-vs-mixed text fail on v13.
  for (const [field, badVal, label] of [
    ['value', '12000', 'value drift'],
    ['unit', 'USD', 'unit drift'],
    ['time_scope', 'annual', 'time_scope drift'],
    ['value', '1200 CNY', 'mixed text'],
  ] as const) {
    const data = readBasisJson(normRun)
    data.items[0]![field] = badVal
    writeBasisJson(normRun, data.items)
    const res = checkBasis(normRun)
    assert.equal(res.ok, false, `v13 must reject ${label}`)
    assert.match(res.errors.join('; '), new RegExp(field))

    // Same drift passes on v12 legacy run (R-028).
    mutateState(normRun, (s) => { s.run_schema_version = 12 })
    assert.equal(checkBasis(normRun).ok, true, `v12 must stay exempt from ${label}`)
    mutateState(normRun, (s) => { s.run_schema_version = 13 })
  }

  // 3. Contradiction rules on v13: conditional+base and 4 ineligible statuses non-blocked fail; valid combos pass.
  const condBase = freshRun({ type: 'quick_review' })
  writeFrame(condBase)
  const badCond = defaultBasisRow('B-001')
  badCond[8] = 'base'
  badCond[9] = 'conditional'
  writeBasis(condBase, [badCond])
  assert.equal(checkBasis(condBase).ok, false, 'v13 must reject conditional + base')
  assert.match(checkBasis(condBase).errors.join('; '), /conditional.*base/i)
  mutateState(condBase, (s) => { s.run_schema_version = 12 })
  assert.equal(checkBasis(condBase).ok, true, 'v12 stays exempt from conditional + base')

  const validCond = defaultBasisRow('B-001')
  validCond[8] = 'sensitivity'
  validCond[9] = 'conditional'
  writeBasis(condBase, [validCond])
  mutateState(condBase, (s) => { s.run_schema_version = 13 })
  assert.equal(checkBasis(condBase).ok, true, checkBasis(condBase).errors.join('; '))

  for (const badStatus of ['missing', 'conflicting', 'stale', 'excluded'] as const) {
    const row = defaultBasisRow('B-001')
    row[8] = 'scenario'
    row[9] = badStatus
    row[11] = 'human_now'
    writeBasis(condBase, [row])
    const badRes = checkBasis(condBase)
    assert.equal(badRes.ok, false, `v13 must reject ${badStatus} with use_mode=scenario`)
    assert.match(badRes.errors.join('; '), /blocked/i)

    row[8] = 'blocked'
    writeBasis(condBase, [row])
    assert.equal(checkBasis(condBase).ok, true, `v13 must allow ${badStatus} with use_mode=blocked`)
  }
})

test('bsim basis --write round-trips backslash/pipe runs, preserves prose/subsections without a table, and rejects duplicate basis_id', () => {
  // B1: bijective escaping of backslash+pipe runs (`\|`, `\\|`, `` `a\|b` ``) passes checkBasis and re-write.
  const escRun = freshRun({ type: 'quick_review' })
  writeFrame(escRun)
  writeBasis(escRun, [defaultBasisRow()])
  mutateState(escRun, (s) => { s.phase = 'basis'; s.basis_digest = null })
  writeBasisJson(escRun, [
    basisItem({ basis_id: 'B-001', value: 'a\\|b', value_kind: 'statement', unit: 'text' }),
    basisItem({ basis_id: 'B-002', value: 'a\\\\|b', value_kind: 'statement', unit: 'text' }),
    basisItem({ basis_id: 'B-003', value: '`a\\|b`', value_kind: 'statement', unit: 'text' }),
  ])
  const escWrite = bsim(['basis', escRun, '--write'])
  assert.equal(escWrite.status, 0, escWrite.stderr)
  const escGate = checkBasis(escRun)
  assert.equal(escGate.ok, true, escGate.errors.join('; '))
  const escRewrite = bsim(['basis', escRun, '--write'])
  assert.equal(escRewrite.status, 0, escRewrite.stderr)

  // B2: no-table ## Basis Items preserves intro prose and ### subsection verbatim.
  const noTblRun = freshRun({ type: 'quick_review' })
  writeFrame(noTblRun)
  writeBasis(noTblRun, [defaultBasisRow()])
  mutateState(noTblRun, (s) => { s.phase = 'basis'; s.basis_digest = null })
  const mdPath = path.join(noTblRun, 'basis/BASIS.md')
  fs.writeFileSync(mdPath, [
    '# Simulation Basis',
    '',
    '## Basis Items',
    '',
    'Important intro note.',
    '',
    '### Sub Notes',
    '',
    'Keep subsection intact.',
    '',
    '## Readiness Summary',
    '',
    '| readiness_class | basis_refs | safe_summary | route_or_revisit |',
    '|---|---|---|---|',
    '| decision_critical | B-001 | priced seats | none |',
    '',
  ].join('\n'), 'utf8')
  writeBasisJson(noTblRun, [basisItem({ basis_id: 'B-001', value: '1200', unit: 'CNY', time_scope: 'monthly' })])
  const noTblWrite = bsim(['basis', noTblRun, '--write'])
  assert.equal(noTblWrite.status, 0, noTblWrite.stderr)
  const afterNoTbl = fs.readFileSync(mdPath, 'utf8')
  assert.ok(afterNoTbl.includes('Important intro note.'), 'intro prose must survive no-table insert')
  assert.ok(afterNoTbl.includes('### Sub Notes'), 'subsection heading must survive no-table insert')
  assert.ok(afterNoTbl.includes('Keep subsection intact.'), 'subsection body must survive no-table insert')
  assert.ok(afterNoTbl.includes('| B-001 |'), 'table must be inserted cleanly')

  // B3: duplicate basis_id rejected by bsim basis --write leaving disk untouched.
  const beforeDup = afterNoTbl
  writeBasisJson(noTblRun, [
    basisItem({ basis_id: 'B-001', value: '100' }),
    basisItem({ basis_id: 'B-001', value: '200' }),
  ])
  const dupWrite = bsim(['basis', noTblRun, '--write'])
  assert.equal(dupWrite.status, 2)
  assert.match(dupWrite.stderr, /duplicate/i)
  assert.equal(fs.readFileSync(mdPath, 'utf8'), beforeDup)
})
