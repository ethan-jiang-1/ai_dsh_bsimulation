// Stable test-facing API. The artifact builders live in ./bundle/* so a suite
// can keep one import while each seam stays independently readable.
export { ROOT, BP, CLI, freshRun, workspaceOf, bsim, withHome } from './bundle/env.ts'
export { writeBasis, defaultBasisRow } from './bundle/basis.ts'
export { writeAssessment, defaultDecisionRow, SCENARIOS, writeScenarios } from './bundle/assessment.ts'
export { FINAL_SECTIONS, writeFinal, syncEvidenceHeaders } from './bundle/final.ts'
export { writePanel, writePevLane } from './bundle/panel.ts'
export { writeCandidate } from './bundle/candidate.ts'
export { writeFrame, confirmFrame } from './bundle/frame.ts'
export {
  seedReviewed,
  initViaCli,
  advanceViaCli,
  reviewedViaCli,
  decisionReviewedViaCli,
  cachedCliTemplate,
  runCliInProcess,
} from './bundle/advance.ts'
