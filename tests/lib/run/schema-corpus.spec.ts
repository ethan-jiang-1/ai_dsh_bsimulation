import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { newState, readState, recordSchemaVersionOf, effectiveStateSchemaVersion } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { checkAgentPack } from '../../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { phaseGates, runGate, runGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { nextGate } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { checkBasis } from '../../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { checkWhatIfScenario } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import { checkCashflowScenario } from '../../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts'
import { renderDecisionPack } from '../../../packages/bizsim-pack/src/lib/pack.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CORPUS = path.resolve(HERE, '../../fixtures/schema-corpus')

function copyFixture(name: string): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-corpus-${name}-`))
  const dest = path.join(tmp, name)
  fs.cpSync(path.join(CORPUS, name), dest, { recursive: true })
  return dest
}

test('v11 corpus preserves v2 insertion-order basisDigest while v14 defaults to v3 key-sorted basisDigest', () => {
  const v11Dir = path.join(CORPUS, 'v11')
  const v11State = readState(v11Dir)
  assert.equal(v11State.basis_digest_version, 2)
  assert.equal(basisDigest(v11Dir), v11State.basis_digest)

  // Key reordering changes v2 digest (insertion order preserved).
  const v11Copy = copyFixture('v11')
  try {
    const srcPath = path.join(v11Copy, 'basis/sources.json')
    const parsed = JSON.parse(fs.readFileSync(srcPath, 'utf8')) as { schema: unknown; sources: Record<string, unknown>[] }
    const reordered = {
      schema: parsed.schema,
      sources: parsed.sources.map(item => Object.fromEntries(Object.keys(item).reverse().map(k => [k, item[k]]))),
    }
    fs.writeFileSync(srcPath, `${JSON.stringify(reordered, null, 2)}\n`, 'utf8')
    assert.notEqual(basisDigest(v11Copy), v11State.basis_digest)
  } finally {
    fs.rmSync(path.dirname(v11Copy), { recursive: true, force: true })
  }

  // New runs default to basis_digest_version: 3 and v14 ignores sources.json key order.
  const fresh = newState({ runId: 'fresh-v3', runType: 'quick_review', bpSha256: 'a'.repeat(64) })
  assert.equal(fresh.basis_digest_version, 3)

  const v14Dir = path.join(CORPUS, 'v14')
  const v14State = readState(v14Dir)
  assert.equal(v14State.basis_digest_version, 3)
  assert.equal(basisDigest(v14Dir), v14State.basis_digest)

  const v14Copy = copyFixture('v14')
  try {
    const srcPath = path.join(v14Copy, 'basis/sources.json')
    const parsed = JSON.parse(fs.readFileSync(srcPath, 'utf8')) as { schema: unknown; sources: Record<string, unknown>[] }
    const reordered = {
      schema: parsed.schema,
      sources: parsed.sources.map(item => Object.fromEntries(Object.keys(item).reverse().map(k => [k, item[k]]))),
    }
    fs.writeFileSync(srcPath, `${JSON.stringify(reordered, null, 2)}\n`, 'utf8')
    assert.equal(basisDigest(v14Copy), v14State.basis_digest)
  } finally {
    fs.rmSync(path.dirname(v14Copy), { recursive: true, force: true })
  }
})

test('v15-future corpus parses envelope cleanly, fails closed in gates, and projects incompatible without corrupt-state errors', () => {
  const v15Dir = path.join(CORPUS, 'v15-future')
  const state = readState(v15Dir)
  assert.equal(state.run_schema_version, 15)
  assert.equal(state.run_id, 'corpus-v15-future')

  const pack = checkAgentPack(v15Dir)
  assert.equal(pack.ok, false)
  assert.match(pack.errors.join('; '), /outside this pack's supported range/)

  for (const gate of ['panel', 'structure', 'all'] as const) {
    const res = runGate(v15Dir, gate)
    assert.equal(res.ok, false, `runGate(${gate}) must fail closed on v15-future`)
    assert.match(res.errors.join('; '), /outside this pack's supported range/)
  }

  const agg = runGates(v15Dir, ['all'])
  assert.equal(agg.ok, false)
  assert.match(agg.errors.join('; '), /outside this pack's supported range/)

  const proj = buildProjection(v15Dir)
  assert.equal(proj.pack_compat.status, 'incompatible')
  assert.equal(proj.pack_compat.recoverable, false)
  assert.equal(proj.final.exists, true)
  assert.equal(proj.brief, null)
  assert.match(proj.errors.join('; '), /outside this pack's supported range/)
  assert.equal(proj.errors.some(e => /invalid phase|basis_digest_version|simulation/i.test(e)), false)
})

test('v6-retired corpus preserves envelope, reports incompatible in pack/projection, and keeps FINAL readable', () => {
  const v6Dir = path.join(CORPUS, 'v6-retired')
  const state = readState(v6Dir)
  assert.equal(state.run_schema_version, 6)

  const pack = checkAgentPack(v6Dir)
  assert.equal(pack.ok, false)
  assert.match(pack.errors.join('; '), /outside this pack's supported range/)

  const proj = buildProjection(v6Dir)
  assert.equal(proj.pack_compat.status, 'incompatible')
  assert.equal(proj.pack_compat.recoverable, false)
  assert.equal(proj.final.exists, true)
  assert.match(proj.errors.join('; '), /outside this pack's supported range/)
})

test('unversioned corpus resolves v0 gates instead of defaulting undefined to v14', () => {
  const unversionedDir = path.join(CORPUS, 'unversioned')
  const state = readState(unversionedDir)
  assert.equal(state.run_schema_version, undefined)

  const next = nextGate(state)
  assert.equal(next.target, 'reviewed')
  assert.deepEqual(next.gates, phaseGates('quick_review', 'reviewed', 0))
  assert.equal(next.gates.includes('brief'), false)
  assert.equal(next.gates.includes('authorize'), false)

  const intakeNext = nextGate({ ...state, phase: 'intake' })
  assert.deepEqual(intakeNext.gates, [])
})

test('state missing run_schema_version falls back to RUN_RECORD.md version across basis, methods, and pack', () => {
  const v11Copy = copyFixture('v11')
  try {
    const stateFile = path.join(v11Copy, 'state.json')
    const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
    delete raw.run_schema_version
    fs.writeFileSync(stateFile, `${JSON.stringify(raw, null, 2)}\n`, 'utf8')

    const partial = readState(v11Copy)
    assert.equal(recordSchemaVersionOf(v11Copy), 11)
    assert.equal(effectiveStateSchemaVersion(v11Copy, partial), 11)

    // Basis v11 does not require v13 columns (value/unit/time_scope), while effective version is 11.
    const basisRes = checkBasis(v11Copy)
    assert.equal(basisRes.ok, true, basisRes.errors.join('; '))

    // Pack export must NOT treat record-backed v11 as schema < 9 legacy.
    const exported = renderDecisionPack(v11Copy)
    assert.equal(exported.markdown.includes('legacy'), false)

    // What-if and cashflow helpers accept record-backed state without crashing.
    const whatIfRes = checkWhatIfScenario(v11Copy, partial)
    assert.equal(Array.isArray(whatIfRes.errors), true)
    const cashflowRes = checkCashflowScenario(v11Copy, partial)
    assert.equal(Array.isArray(cashflowRes.errors), true)

    // Projection must use effective version 11 (not 0 or 14) for schema, process.gates, and legacy flag.
    const proj = buildProjection(v11Copy)
    assert.equal(proj.run.schema, 11)
    assert.equal(proj.legacy, false)
    assert.deepEqual(proj.process.gates, phaseGates(partial.run_type, partial.phase, 11))

    // Raising RUN_RECORD.md to v13 without changing state.json enforces v13 Basis columns.
    const recPath = path.join(v11Copy, 'RUN_RECORD.md')
    fs.writeFileSync(recPath, fs.readFileSync(recPath, 'utf8').replace('| run_schema_version | 11 |', '| run_schema_version | 13 |'), 'utf8')
    const basisV13 = checkBasis(v11Copy)
    assert.equal(basisV13.ok, false)
    assert.match(basisV13.errors.join('; '), /value column|unit column|time_scope column/)
  } finally {
    fs.rmSync(path.dirname(v11Copy), { recursive: true, force: true })
  }
})
