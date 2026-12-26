import { afterEach, test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const questionRead = vi.hoisted(() => ({ fail: false }))

vi.mock('../../../packages/bizsim-pack/src/lib/run-question.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../packages/bizsim-pack/src/lib/run-question.ts')>()
  return {
    ...actual,
    readQuestionSafe: (...args: Parameters<typeof actual.readQuestionSafe>) => {
      if (questionRead.fail) throw Object.assign(new Error('EIO'), { code: 'EIO' })
      return actual.readQuestionSafe(...args)
    },
  }
})

const { initRun } = await import('../../../packages/bizsim-pack/src/lib/init.ts')
const { appendDecision } = await import('../../../packages/bizsim-pack/src/lib/ledger.ts')
const { basisDigest } = await import('../../../packages/bizsim-pack/src/lib/digest.ts')
const { writeCurrent } = await import('../../../packages/bizsim-pack/src/lib/state.ts')
const { checkStructure } = await import('../../../packages/bizsim-pack/src/lib/gates/structure.ts')
const {
  syncEvidenceHeaders,
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} = await import('../../helpers/run.ts')
const { BP } = await import('../../helpers/paths.ts')

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

function buildReviewedFixture(runDir: string): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase: 'reviewed', status: 'human_review_needed', basis_digest: digest })
  writeCurrent(runDir)
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  writeFinal(runDir)
  const adopt = appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  syncEvidenceHeaders(runDir)
  const finalFile = path.join(runDir, 'deliverables/FINAL.md')
  fs.writeFileSync(
    finalFile,
    fs.readFileSync(finalFile, 'utf8').replace('## Human decision record\n', `## Human decision record\n\n- H2 decision: ${adopt}\n`),
  )
  writeCurrent(runDir)
}

test('an unexpected question-read failure is contained by the structure compass comparison', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-structure-question-throw-'))
  tempDirs.push(root)
  const runDir = path.join(root, 'case')
  buildReviewedFixture(runDir)
  questionRead.fail = true
  assert.doesNotThrow(() => { checkStructure(runDir) })
})
