import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { parseDocument } from '../../../packages/bizsim-pack/src/lib/document.ts'
import {
  appendSourceRow,
  readResults,
  readSources,
  researchApprovalOf,
  updateSourceReadiness,
  validatePlan,
  writePlan,
  writeResults,
  writeSources,
} from '../../../packages/bizsim-pack/src/lib/research.ts'
import { advanceViaCli, bsim, cachedCliTemplate, initViaCli, reviewedViaCli, runCliInProcess, seedReviewed } from '../../helpers/run.ts'

const URL_A = 'https://example.test/a'
const HASH = 'a'.repeat(64)

function planFile() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plan-')), 'plan.json')
  fs.writeFileSync(file, `${JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'resolve the pricing gap',
    urls: [{ url: URL_A, purpose: 'pricing fact' }],
    limits: { max_requests: 1, timeout_ms: 10000 },
    output_handling: 'metadata and hash only',
    status: 'draft',
  }, null, 2)}\n`, 'utf8')
  return file
}

function plannedAtBasis() {
  return cachedCliTemplate('research:plannedAtBasis', () => {
    const runDir = initViaCli('quick_review', { seed: true })
    const goalPath = path.join(runDir, 'frame/GOAL.md')
    const setPublic = () => {
      fs.writeFileSync(
        goalPath,
        fs.readFileSync(goalPath, 'utf8').replace('| evidence | bp_only |', '| evidence | public_research |'),
        'utf8',
      )
    }
    setPublic()
    assert.equal(bsim(['research', 'plan', runDir, '--file', planFile()]).status, 0)
    assert.equal(bsim(['research', 'approve', runDir, '--plan', 'RP-1', '--owner', 'operator']).status, 0)
    advanceViaCli(runDir, ['framed', 'basis'])
    setPublic()
    return runDir
  })
}

test('plan, approve, record, and accept form one auditable batch', () => {
  const runDir = plannedAtBasis()
  const record = bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', '2026-10-22', '--quality', 'primary'])
  assert.equal(record.status, 0, record.stderr)
  assert.match(record.stdout, /SRC-2/)
  const sources = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')) as {
    sources: Array<{ locator?: string; readiness?: string }>
  }
  assert.equal(sources.sources[1]!.readiness, 'reference_only')
  assert.match(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'), /\| SRC-2 \| url \|/)
  assert.equal(runGate(runDir, 'sources').ok, true)

  advanceViaCli(runDir, ['simulated', 'reviewed'])
  const accept = bsim(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-001'])
  assert.equal(accept.status, 0, accept.stderr)
  const accepted = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')) as { sources: Array<{ readiness?: string }> }
  assert.equal(accepted.sources[1]!.readiness, 'evidence_ready')
  assert.equal(runGate(runDir, 'structure').ok, true, 'readiness is review state, not the frozen material identity')
  assert.equal(runGate(runDir, 'sources').ok, true)
})

test('captured research is reference-only until a human accepts it', async () => {
  const runDir = plannedAtBasis()
  const record = await runCliInProcess(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', '2026-10-22', '--quality', 'primary'])
  assert.equal(record.status, 0, record.stderr)
  const sources = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')) as {
    sources: Array<{ locator?: string; readiness?: string }>
  }
  const captured = sources.sources.find(source => source.locator === URL_A)
  assert.ok(captured)
  assert.equal(captured.readiness, 'reference_only')
  assert.equal(runGate(runDir, 'sources').ok, true)
})

test('record refuses a plan whose approval is not in the decision ledger', async () => {
  const runDir = plannedAtBasis()
  const planFile = path.join(runDir, 'research/plan.json')
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8')) as Record<string, unknown>
  plan.status = 'approved'
  plan.approved_by = 'DEC-999'
  fs.writeFileSync(planFile, JSON.stringify(plan))
  const refused = await runCliInProcess([
    'research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z',
    '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y',
  ])
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /not approved in the decision ledger/)
})

test('record rejects a missing hash and an unapproved URL', async () => {
  const runDir = plannedAtBasis()
  const noHash = await runCliInProcess(['research', 'record', runDir, '--url', URL_A, '--sha256', 'nope', '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.equal(noHash.status, 2)
  const other = await runCliInProcess(['research', 'record', runDir, '--url', 'https://example.test/other', '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.equal(other.status, 2)
  assert.match(other.stderr, /not in the approved plan/)
})

test('record is pre-simulation and approve needs a plan', async () => {
  const runDir = initViaCli('quick_review', { seed: true })
  assert.equal((await runCliInProcess(['research', 'approve', runDir, '--plan', 'RP-1', '--owner', 'operator'])).status, 2)
  const simDir = plannedAtBasis()
  advanceViaCli(simDir, ['simulated'])
  const late = await runCliInProcess(['research', 'record', simDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.equal(late.status, 2)
  assert.match(late.stderr, /pre-simulation/)
})

test('bsim research plan and approve refuse bp_only and corrupt GOAL.md posture', async () => {
  const bpOnlyRun = initViaCli('quick_review', { seed: true })
  const goalPath = path.join(bpOnlyRun, 'frame/GOAL.md')
  fs.writeFileSync(goalPath, [
    '## Run posture',
    '',
    '| field | value | source | note |',
    '|---|---|---|---|',
    '| family | underwriting | declared | |',
    '| evidence | bp_only | declared | |',
    '| output | brief | declared | |',
  ].join('\n'), 'utf8')
  const blockedPlan = await runCliInProcess(['research', 'plan', bpOnlyRun, '--file', planFile()])
  assert.equal(blockedPlan.status, 2)
  assert.match(blockedPlan.stderr, /bp_only/i)

  // Seed a draft plan under public_research, then flip GOAL.md to bp_only before approve.
  const flipRun = plannedAtBasis()
  const flipGoal = path.join(flipRun, 'frame/GOAL.md')
  const flipPlan = path.join(flipRun, 'research/plan.json')
  const rawPlan = JSON.parse(fs.readFileSync(flipPlan, 'utf8')) as Record<string, unknown>
  rawPlan.status = 'draft'
  fs.writeFileSync(flipPlan, `${JSON.stringify(rawPlan, null, 2)}\n`, 'utf8')
  fs.writeFileSync(flipGoal, fs.readFileSync(flipGoal, 'utf8').replace('| evidence | public_research |', '| evidence | bp_only |'), 'utf8')
  const blockedApprove = await runCliInProcess(['research', 'approve', flipRun, '--plan', 'RP-1', '--owner', 'operator'])
  assert.equal(blockedApprove.status, 2)
  assert.match(blockedApprove.stderr, /bp_only/i)

  fs.writeFileSync(flipGoal, fs.readFileSync(flipGoal, 'utf8').replace('| evidence | bp_only |', '| evidence | bogus |'), 'utf8')
  const corruptApprove = await runCliInProcess(['research', 'approve', flipRun, '--plan', 'RP-1', '--owner', 'operator'])
  assert.equal(corruptApprove.status, 2)
  assert.match(corruptApprove.stderr, /posture/i)
})

test('accept needs reviewed and a real DEC reviewer', async () => {
  const runDir = plannedAtBasis()
  assert.equal((await runCliInProcess(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])).status, 0)
  const early = await runCliInProcess(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-001'])
  assert.equal(early.status, 2)
  assert.match(early.stderr, /reviewed/)
  advanceViaCli(runDir, ['simulated', 'reviewed'])
  assert.equal((await runCliInProcess(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-999'])).status, 2)
})

test('validatePlan names every malformed field instead of accepting a thin plan', () => {
  const base = {
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'resolve the pricing gap',
    urls: [{ url: 'https://example.test/a', purpose: 'pricing fact' }],
    limits: { max_requests: 1, timeout_ms: 10000 },
    output_handling: 'metadata and hash only',
    status: 'draft',
  }
  const cases: Array<[unknown, RegExp]> = [
    [null, /JSON object/],
    [{ ...base, schema: 2 }, /schema must be 1/],
    [{ ...base, plan_id: 'bad id' }, /plan_id/],
    [{ ...base, gap_basis_refs: [] }, /gap_basis_refs/],
    [{ ...base, gap_basis_refs: ['X-1'] }, /gap_basis_refs/],
    [{ ...base, purpose: ' ' }, /purpose/],
    [{ ...base, urls: [] }, /at least one exact URL/],
    [{ ...base, urls: [{ url: 'http://example.test/a', purpose: 'p' }] }, /must be https/],
    [{ ...base, urls: [{ url: 'https://example.test/a', purpose: '' }] }, /needs a purpose/],
    [{ ...base, limits: null }, /limits object/],
    [{ ...base, output_handling: '' }, /output_handling/],
    [{ ...base, status: 'approved' }, /start as draft/],
  ]
  for (const [plan, error] of cases) assert.throws(() => validatePlan(plan), error)
  assert.equal(validatePlan(base), true)
})

test('research readers default to empty results and sources instead of throwing', () => {
  const runDir = initViaCli('quick_review', { seed: true })
  assert.deepEqual(readResults(runDir), { schema: 1, results: [] })
  const sources = readSources(runDir)
  assert.ok(Array.isArray(sources.sources))
  writeResults(runDir, { schema: 1, results: [{ source_id: 'SRC-1', url: URL_A } as never] })
  assert.equal(readResults(runDir).results[0]!.source_id, 'SRC-1')
})

test('the research CLI names unknown subcommands and invalid plan/record inputs', async () => {
  const runDir = initViaCli('quick_review', { seed: true })
  assert.equal((await runCliInProcess(['research', 'bogus', runDir])).status, 2)
  // Since BUG-778 the CLI names the input and the class instead of the errno.
  assert.match((await runCliInProcess(['research', 'plan', runDir, '--file', path.join(path.dirname(runDir), 'missing.json')])).stderr, /research plan file not found: .*missing\.json/)

  const bad = path.join(path.dirname(runDir), 'bad-plan.json')
  fs.writeFileSync(bad, '{', 'utf8')
  assert.equal((await runCliInProcess(['research', 'plan', runDir, '--file', bad])).status, 2)

  assert.equal((await runCliInProcess(['research', 'plan', runDir, '--file', planFile()])).status, 0)
  const unapproved = await runCliInProcess(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.equal(unapproved.status, 2)
  assert.match(unapproved.stderr, /not approved/)
  assert.match((await runCliInProcess(['research', 'approve', runDir, '--plan', 'RP-9', '--owner', 'operator'])).stderr, /not RP-9/)
  assert.equal((await runCliInProcess(['research', 'approve', runDir, '--plan', 'RP-1', '--owner', 'operator'])).status, 0)
  assert.match((await runCliInProcess(['research', 'approve', runDir, '--plan', 'RP-1', '--owner', 'operator'])).stderr, /already approved/)

  const badUrl = await runCliInProcess(['research', 'record', runDir, '--url', 'http://example.test/a', '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.match(badUrl.stderr, /https/)
  const badSha = await runCliInProcess(['research', 'record', runDir, '--url', URL_A, '--sha256', 'nope', '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.match(badSha.stderr, /64 lowercase hex/)
  const badDate = await runCliInProcess(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', 'nope', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.match(badDate.stderr, /ISO-8601/)
  const notPlanned = await runCliInProcess(['research', 'record', runDir, '--url', 'https://example.test/other', '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y'])
  assert.match(notPlanned.stderr, /not in the approved plan/)
  assert.match((await runCliInProcess(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'nope'])).stderr, /DEC-\* id/)
})

test('research plan and approve succeed in basis phase before basis_authorize', async () => {
  const runDir = initViaCli('quick_review', { seed: false })
  advanceViaCli(runDir, ['framed'])
  assert.equal((await runCliInProcess(['advance', runDir, '--to', 'basis'])).status, 0)
  assert.equal(readState(runDir).phase, 'basis')
  seedReviewed(runDir)
  const goalPath = path.join(runDir, 'frame/GOAL.md')
  fs.writeFileSync(goalPath, fs.readFileSync(goalPath, 'utf8').replace('| evidence | bp_only |', '| evidence | public_research |'), 'utf8')

  assert.equal((await runCliInProcess(['research', 'plan', runDir, '--file', planFile()])).status, 0)
  const approveAtBasis = await runCliInProcess(['research', 'approve', runDir, '--plan', 'RP-1', '--owner', 'operator'])
  assert.equal(approveAtBasis.status, 0, approveAtBasis.stderr)
  assert.equal(readState(runDir).phase, 'basis')

  const record = await runCliInProcess(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', '2026-10-22', '--quality', 'primary'])
  assert.equal(record.status, 0, record.stderr)

  const lateRun = reviewedViaCli('quick_review', ['framed', 'basis', 'simulated'])
  const lateGoal = path.join(lateRun, 'frame/GOAL.md')
  fs.writeFileSync(lateGoal, fs.readFileSync(lateGoal, 'utf8').replace('| evidence | bp_only |', '| evidence | public_research |'), 'utf8')
  assert.equal((await runCliInProcess(['research', 'plan', lateRun, '--file', planFile()])).status, 0)
  const approveAtSimulated = await runCliInProcess(['research', 'approve', lateRun, '--plan', 'RP-1', '--owner', 'operator'])
  assert.equal(approveAtSimulated.status, 2)
  assert.match(approveAtSimulated.stderr, /intake, framed, or basis.*simulated|current: simulated/)
})

// BUG-462 regression
test('writePlan and writeResults escape pipes and newlines inside markdown tables', () => {
  const runDir = initViaCli('quick_review', { seed: true })
  writePlan(runDir, {
    schema: 1,
    plan_id: 'RP-2',
    gap_basis_refs: ['B-001'],
    purpose: 'check competitor tiers',
    urls: [
      { url: URL_A, purpose: 'A | B competitor\nline two' },
      { url: 'https://example.test/clean', purpose: 'normal purpose' },
    ],
    limits: { max_requests: 2, timeout_ms: 5000 },
    output_handling: 'metadata only',
    status: 'draft',
  })
  const planDoc = parseDocument(fs.readFileSync(path.join(runDir, 'research/RESEARCH_PLAN.md'), 'utf8'))
  assert.deepEqual(planDoc.documentTableIssues, [])
  const planTable = planDoc.documentTables[0]
  assert.equal(planTable!.data.length, 2)
  assert.equal(planTable!.data[0]!.length, 2)
  assert.match(planTable!.data[0]![1] ?? '', /A \\\| B competitor line two/)
  assert.equal(planTable!.data[1]![1], 'normal purpose')

  writeResults(runDir, {
    schema: 1,
    results: [{
      source_id: 'SRC-2',
      url: URL_A,
      retrieved_at: '2026-12-01T00:00:00Z',
      sha256: HASH,
      license: 'CC-BY | MIT',
      freshness: '2026',
      quality: 'high',
      note: 'Q1 | Q2\r\nInjected \\| literal',
    }],
  })
  const resultsDoc = parseDocument(fs.readFileSync(path.join(runDir, 'research/RESULTS.md'), 'utf8'))
  assert.deepEqual(resultsDoc.documentTableIssues, [])
  const resultsTable = resultsDoc.documentTables[0]
  assert.equal(resultsTable!.data.length, 1)
  assert.equal(resultsTable!.data[0]!.length, 8)
  assert.match(resultsTable!.data[0]![4] ?? '', /CC-BY \\\| MIT/)
  assert.match(resultsTable!.data[0]![7] ?? '', /Q1 \\\| Q2 Injected \\\\\\\| literal/)

  appendSourceRow(runDir, {
    source_id: 'SRC-3',
    kind: 'url',
    locator: URL_A,
    owner: 'team | ops',
    sha256: HASH,
    readiness: 'reference_only',
    sensitivity: 'public',
    note: 'row1\nrow2 | tail',
  })
  updateSourceReadiness(runDir, 'SRC-3', 'evidence_ready')
  const basisDoc = parseDocument(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'))
  assert.deepEqual(basisDoc.documentTableIssues, [])
  assert.deepEqual(basisDoc.byName.get('sources')!.tableIssues, [])
  const src3Row = basisDoc.byName.get('sources')!.tables[0]!.data.find(row => row[0] === 'SRC-3')!
  assert.equal(src3Row?.length, 8)
  assert.equal(src3Row[5], 'evidence_ready')
  assert.match(src3Row[7] ?? '', /row1 row2 \\\| tail/)
})

test('updateSourceReadiness resolves source_id and readiness by column header order instead of fixed indices', () => {
  const runDir = initViaCli('quick_review')
  const basisPath = path.join(runDir, 'basis/BASIS.md')
  fs.mkdirSync(path.dirname(basisPath), { recursive: true })
  fs.writeFileSync(basisPath, [
    '# Basis',
    '',
    '## Sources',
    '',
    '| source_id | readiness | kind | sensitivity | locator | owner | sha256 | note |',
    '|---|---|---|---|---|---|---|---|',
    '| SRC-2 | needs_check | public_web | public | https://example.com | analyst | abc | initial |',
    '',
  ].join('\n'), 'utf8')

  updateSourceReadiness(runDir, 'SRC-2', 'evidence_ready')
  const doc = parseDocument(fs.readFileSync(basisPath, 'utf8'))
  const table = doc.byName.get('sources')!.tables[0]
  const row = table!.data.find(cells => cells[0] === 'SRC-2')
  assert.equal(row?.[1], 'evidence_ready')
  assert.equal(row?.[5], 'analyst')

  appendSourceRow(runDir, {
    source_id: 'SRC-3',
    readiness: 'reference_only',
    kind: 'url',
    sensitivity: 'public',
    locator: 'https://example.org',
    owner: 'lead',
    sha256: 'def',
    note: 'appended',
  })
  const doc2 = parseDocument(fs.readFileSync(basisPath, 'utf8'))
  const row3 = doc2.byName.get('sources')!.tables[0]!.data.find(cells => cells[0] === 'SRC-3')!
  assert.equal(row3?.[1], 'reference_only')
  assert.equal(row3?.[5], 'lead')
})

// BUG-785 regression
test('a research record whose BASIS append fails leaves no result and no source', () => {
  // `record` wrote results.json, RESULTS.md, and sources.json before the BASIS
  // row, so a failed BASIS write left three views of a capture the human table
  // never saw, and the retry allocated SRC-3 (BUG-785).
  const runDir = plannedAtBasis()
  const basis = path.join(runDir, 'basis/BASIS.md')
  const sourcesBefore = fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')
  fs.rmSync(basis, { force: true })
  fs.mkdirSync(basis)

  const recorded = bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-12-14T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'fresh', '--quality', 'primary'])
  assert.equal(recorded.status, 2, recorded.stderr)
  assert.match(recorded.stderr, /basis\/BASIS\.md: is a directory, not a regular file/)
  assert.equal(fs.existsSync(path.join(runDir, 'research/results.json')), false, 'no results machine view survives')
  assert.equal(fs.existsSync(path.join(runDir, 'research/RESULTS.md')), false, 'no results human view survives')
  assert.equal(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8'), sourcesBefore, 'no source row survives')
})

// BUG-792 regression
test('a research accept whose BASIS write fails leaves no readiness change', () => {
  // `accept` marked sources.json evidence_ready and then failed the BASIS row and
  // the journal, leaving two views of one readiness that disagree (BUG-792).
  const runDir = plannedAtBasis()
  const record = bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-12-14T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'fresh', '--quality', 'primary'])
  assert.equal(record.status, 0, record.stderr)
  advanceViaCli(runDir, ['simulated', 'reviewed'])
  const basis = path.join(runDir, 'basis/BASIS.md')
  const sourcesBefore = fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')
  const journalBefore = fs.readFileSync(path.join(runDir, 'journal.md'), 'utf8')
  fs.rmSync(basis, { force: true })
  fs.mkdirSync(basis)

  const accepted = bsim(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-001'])
  assert.equal(accepted.status, 2, accepted.stderr)
  assert.match(accepted.stderr, /basis\/BASIS\.md: is a directory, not a regular file/)
  assert.equal(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8'), sourcesBefore, 'no readiness change survives')
  assert.equal(fs.readFileSync(path.join(runDir, 'journal.md'), 'utf8'), journalBefore, 'no accept journal entry survives')
})

test('researchApprovalOf rejects blank approved_by and writePlan/writeSources persist dual-view artifacts', () => {
  const runDir = plannedAtBasis()
  assert.deepEqual(researchApprovalOf(runDir, { approved_by: '' }), {
    approved: false,
    reason: 'the plan names no approved research_approve decision',
  })
  writePlan(runDir, {
    schema: 1,
    plan_id: 'RP-2',
    gap_basis_refs: ['B-001'],
    purpose: 'verify writePlan persistence',
    urls: [{ url: URL_A, purpose: 'check' }],
    limits: { max_requests: 1 },
    output_handling: 'summary only',
    status: 'draft',
  })
  assert.match(fs.readFileSync(path.join(runDir, 'research/RESEARCH_PLAN.md'), 'utf8'), /RP-2/)

  const ledger = readSources(runDir)
  writeSources(runDir, ledger)
  assert.equal(readSources(runDir).sources.length, ledger.sources.length)
})

// BUG-1000 regression
test('research accept refuses blocked or superseded cases and revoked research_approve', () => {
  const runDir = plannedAtBasis()
  assert.equal(bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', '2026-10-22', '--quality', 'primary']).status, 0)
  advanceViaCli(runDir, ['simulated', 'reviewed'])

  const statePath = path.join(runDir, 'state.json')
  const origState = fs.readFileSync(statePath, 'utf8')
  for (const status of ['blocked', 'superseded']) {
    const parsed = JSON.parse(origState) as Record<string, unknown>
    parsed.status = status
    fs.writeFileSync(statePath, `${JSON.stringify(parsed, null, 2)}\n`)
    const refused = bsim(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-001'])
    assert.equal(refused.status, 2, `status=${status} must be refused`)
    assert.match(refused.stderr, /blocked|superseded/i)
  }
  fs.writeFileSync(statePath, origState)

  const preRevoke = JSON.parse(origState) as Record<string, unknown>
  preRevoke.phase = 'basis'
  fs.writeFileSync(statePath, `${JSON.stringify(preRevoke, null, 2)}\n`)
  assert.equal(bsim(['decide', runDir, '--type', 'research_approve', '--option', 'reject', '--note', 'revoke', '--owner', 'operator']).status, 0)
  fs.writeFileSync(statePath, origState)
  const revoked = bsim(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-001'])
  assert.equal(revoked.status, 2, 'revoked research_approve must refuse accept')
  assert.match(revoked.stderr, /research_approve|not active|revoked|reject/i)
})
