import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { validateBrief } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { writeBrief } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import {
  writeAssessment,
  writeBasis,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'
import { sampleBrief, writeBriefFile } from '../../helpers/brief.ts'
import { BP } from '../../helpers/paths.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r2-brief-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

function seedBriefReviewed(runDir: string): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase: 'reviewed', status: 'human_review_needed', basis_digest: digest })
}

test('writeBrief refuses or escapes a pending: ask option label', () => {
  const root = tempDir('pending')
  const runDir = path.join(root, 'case')
  seedBriefReviewed(runDir)
  const brief = sampleBrief(runDir)
  const ask = brief.ask as { options: Array<{ label?: string }> }
  ask.options[1]!.label = 'pending: x'
  writeBriefFile(runDir, brief)
  const written = writeBrief(runDir)
  if (written.ok) {
    const checked = checkBrief(runDir)
    assert.equal(checked.ok, true, `writeBrief ok must mean checkBrief ok: ${checked.errors.join('; ')}`)
  } else {
    assert.ok(written.errors.some(error => /pending/i.test(error)), `refusal must name the label: ${written.errors.join('; ')}`)
  }
})

// BUG-977 regression
test('validateBrief rejects hollow crux refs and non-array validation conditions', () => {
  const root = tempDir('hollow-refs')
  const runDir = path.join(root, 'case')
  seedBriefReviewed(runDir)
  const badRefs = sampleBrief(runDir)
  const crux = badRefs.crux as Array<{ refs: unknown[] }>
  crux[0]!.refs = ['', 42]
  assert.ok(validateBrief(badRefs, { runType: 'quick_review' }).errors.length > 0)

  const badCond = sampleBrief(runDir)
  ;(badCond as { instrument: { validation: { conditions: unknown } } }).instrument.validation.conditions = 'not-an-array'
  assert.ok(validateBrief(badCond, { runType: 'quick_review' }).errors.length > 0)
})
