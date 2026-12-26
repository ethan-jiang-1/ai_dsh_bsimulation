/**
 * Test fixture: holds `<runDir>/.bsim.lock` across a rerun-style
 * prepare-invalidation -> pause -> commit window so concurrent receipt appends
 * must serialize behind the case lock instead of racing into the window.
 *
 * argv: <runDir> <hold-ms> <go-file>
 */
import fs from 'node:fs'
import { askEvidenceInvalidationEntries, prepareAskEvidenceInvalidation } from '../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { preparePresentEvidenceInvalidation, presentEvidenceInvalidationEntries } from '../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { mutateStateWithAudit, readState, withLock } from '../../packages/bizsim-pack/src/lib/state.ts'

const [runDir = '', ms = '500', goFile = ''] = process.argv.slice(2)

withLock(runDir, () => {
  const state = readState(runDir)
  const presentPlan = preparePresentEvidenceInvalidation(runDir, state.session_id)
  const askPlan = prepareAskEvidenceInvalidation(runDir, state.session_id, state.iteration)
  process.stdout.write('held\n')
  if (goFile) {
    const deadline = Date.now() + 60_000
    while (!fs.existsSync(goFile) && Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
    }
  }
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(ms))
  mutateStateWithAudit(runDir, (draft) => {
    draft.iteration = state.iteration + 1
    draft.phase = 'basis'
    draft.status = 'draft_by_agent'
  }, {
    entries: [
      ...presentEvidenceInvalidationEntries(runDir, presentPlan),
      ...askEvidenceInvalidationEntries(runDir, askPlan),
    ],
  })
  process.stdout.write('released\n')
})
