import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ARTIFACT_SCHEMA_REGISTRY,
  checkArtifactSchemaRegistryIntegrity,
} from '../../packages/bizsim-pack/src/shared/artifact-schemas.ts'
import { validateIngestManifestShape } from '../../packages/bizsim-pack/src/shared/ingest-contract.ts'
import { readRunSettingsResult } from '../../packages/bizsim-pack/src/lib/run-settings.ts'
import { readPlan, readResults } from '../../packages/bizsim-pack/src/lib/research.ts'
import { webEgressDecision } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { readBrief } from '../../packages/bizsim-pack/src/lib/brief.ts'
import { readiness } from '../../packages/bizsim-pack/src/lib/brief-readiness.ts'
import { detectDeterministicCalc } from '../../packages/bizsim-pack/src/lib/pack.ts'
import { buildStudioDetail } from '../../packages/bizsim-pack/src/cockpit/studio.ts'
import { checkWhatIfScenario } from '../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { freshRun, writeBasis, writePanel, writePevLane, writeScenarios } from '../helpers/run.ts'
import { sampleBrief, writeBriefFile } from '../helpers/brief.ts'

const REPO = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const PACK = path.join(REPO, 'packages/bizsim-pack')

test('ARTIFACT_SCHEMA_REGISTRY declares all 26 persisted artifacts with valid template paths', () => {
  assert.equal(ARTIFACT_SCHEMA_REGISTRY.length, 26)
  assert.deepEqual(checkArtifactSchemaRegistryIntegrity(), [])
  for (const spec of ARTIFACT_SCHEMA_REGISTRY) {
    if (spec.templateRel) {
      assert.equal(
        fs.existsSync(path.join(PACK, spec.templateRel)),
        true,
        `${spec.id}: templateRel missing: ${spec.templateRel}`,
      )
    }
  }
})

test('validateIngestManifestShape, readRunSettingsResult, readPlan, readResults, and webEgressDecision reject unsupported versions', () => {
  assert.equal(validateIngestManifestShape({ schema: 1, files: [] }).length, 0)
  assert.equal(validateIngestManifestShape({ files: [] }).length, 0)
  assert.match(validateIngestManifestShape({ schema: 2, files: [] }).join('; '), /schema/)

  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-schema-ws-'))
  try {
    fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })
    fs.writeFileSync(path.join(ws, 'runs/_run-settings.json'), JSON.stringify({ v: 2, pace: 'auto' }), 'utf8')
    const settingsRes = readRunSettingsResult(ws)
    assert.equal(settingsRes.ok, false)
    assert.equal(settingsRes.code, 'settings-unreadable')
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }

  const runDir = freshRun({ type: 'stress_test' })
  fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'research/plan.json'), JSON.stringify({
    schema: 2,
    plan_id: 'RP-1',
    status: 'approved',
    gap_basis_refs: [],
    purpose: 'test',
    urls: [{ url: 'https://example.com/a', purpose: 'check' }],
    limits: {},
    output_handling: 'reference_only',
  }), 'utf8')
  assert.throws(() => readPlan(runDir), /schema/)
  fs.writeFileSync(path.join(runDir, 'research/results.json'), JSON.stringify({ schema: 2, results: [] }), 'utf8')
  assert.throws(() => readResults(runDir), /schema/)
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), JSON.stringify({ schema: 1, sources: [] }), 'utf8')
  const denied = webEgressDecision(runDir, 'web_fetch', { url: 'https://example.com/a' })
  assert.ok(denied !== null)
  assert.match(denied.reason, /schema/i)
})

test('readiness honors what_would_resolve, pack strictly checks boolean not_computed, and studio reads must_answer_questions', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const brief = sampleBrief(runDir, {
    crux: [{ id: 'X-1', claim: 'holds', why: 'drives payback', status: 'verified', refs: ['B-01'], formula_ref: 'calc.breakeven_daily_units.v1' }],
    gaps: [],
    against: {
      dissent: [{ lens: 'cfo', claim: 'needs proof', what_would_resolve: 'provide bank statement' }],
      red_team: [{ failure_mode: 'drop', kill_criterion: 'stop' }],
    },
  })
  writeBriefFile(runDir, brief)
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  fs.writeFileSync(
    path.join(runDir, 'assessment/DECISIONS.md'),
    '| D-ID | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |\n|---|---|---|---|---|---|---|---|---|\n| D-001 | holds | B-01 | SRC-1 | high | high | accepted | human:founder | base |\n',
    'utf8',
  )
  assert.equal(readiness(runDir, { brief: readBrief(runDir).brief }).state, 'ready')

  writeBasis(runDir)
  writeScenarios(runDir)
  assert.equal(detectDeterministicCalc(runDir, { change: [{ not_computed: 'false' }] }), true)

  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  const verdictPath = path.join(runDir, 'panel/verdicts/cfo.json')
  const verdict = JSON.parse(fs.readFileSync(verdictPath, 'utf8')) as Record<string, unknown>
  delete verdict.must_answer
  verdict.must_answer_questions = ['Verify lease cap']
  fs.writeFileSync(verdictPath, `${JSON.stringify(verdict, null, 2)}\n`, 'utf8')
  const studio = buildStudioDetail(runDir, readState(runDir))
  const cfo = studio.verdicts.find(v => v.lens === 'cfo')
  assert.deepEqual(cfo?.must_answer, ['Verify lease cap'])
})

test('checkWhatIfScenario validates declared model.drivers[] and bp-chain-expansion clears active_decision', () => {
  const runDir = freshRun({ type: 'stress_test' })
  writeBasis(runDir)
  writeScenarios(runDir)
  const modelPath = path.join(runDir, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8')) as Record<string, unknown>
  model.drivers = [{ basis_id: 'B-999', min: 10, base: 5, max: 20, step: 1 }]
  fs.writeFileSync(modelPath, `${JSON.stringify(model, null, 2)}\n`, 'utf8')
  const res = checkWhatIfScenario(runDir, readState(runDir))
  assert.equal(res.ok, false)
  assert.match(res.errors.join('; '), /drivers\[0\]/)

  const specimenState = JSON.parse(fs.readFileSync(path.join(PACK, 'specimens/bp-chain-expansion/state.json'), 'utf8')) as {
    active_decision: string | null
    basis_digest_version: number
  }
  assert.equal(specimenState.active_decision, null)
  assert.equal(specimenState.basis_digest_version, 3)
})
