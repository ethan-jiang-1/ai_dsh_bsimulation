import { latestDecision } from '../decisions.ts'
import { gateData } from './gate-data.ts'
import { readVersionedGateState, type GateCheckResult } from './read-state.ts'

/** H1 route: a non-stop review_route at reviewed; the target check is in advance. */
export function checkReview(runDir: string): GateCheckResult {
  return gateData(() => checkReviewInner(runDir))
}

function checkReviewInner(runDir: string): GateCheckResult {
  const res = readVersionedGateState(runDir)
  if (res.early !== undefined) return res.early
  const row = latestDecision(runDir, 'review_route', ['reviewed'])
  if (!row) return { ok: false, errors: ['no review_route decision at reviewed'] }
  if (row.option === 'stop') return { ok: false, errors: ['review_route is stop; the run stays at reviewed'] }
  if (!['finalize', 'candidates'].includes(row.option)) {
    return { ok: false, errors: [`unknown review_route option ${row.option}`] }
  }
  if (row.option === 'candidates' && res.state.run_type !== 'decision_review') {
    return { ok: false, errors: [`candidates is decision_review-only; ${res.state.run_type} cannot enter it`] }
  }
  return { ok: true, errors: [] }
}
