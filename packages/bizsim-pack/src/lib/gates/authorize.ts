import { basisDigest } from '../digest.ts'
import { gateData } from './gate-data.ts'
import { decisionNoteValue, latestDecision } from '../decisions.ts'
import { errorMessageOf } from '../value.ts'
import { readVersionedGateState, type GateCheckResult } from './read-state.ts'

/** Pre-simulation authorization: an approve row bound to the current Basis digest. */
export function checkAuthorize(runDir: string): GateCheckResult {
  return gateData(() => checkAuthorizeInner(runDir))
}

function checkAuthorizeInner(runDir: string): GateCheckResult {
  const res = readVersionedGateState(runDir)
  if (res.early !== undefined) return res.early
  const row = latestDecision(runDir, 'basis_authorize', ['basis'])
  if (!row) return { ok: false, errors: ['no basis_authorize decision at basis'] }
  if (row.option !== 'approve') return { ok: false, errors: [`latest basis_authorize option is ${row.option}, not approve`] }
  let expected: string
  try {
    expected = basisDigest(runDir)
  } catch (error) {
    return { ok: false, errors: [`basis digest unavailable: ${errorMessageOf(error)}`] }
  }
  const actual = decisionNoteValue(row.note, 'basis_digest')
  if (actual !== expected) {
    return { ok: false, errors: [`basis_authorize digest ${actual ?? 'missing'} does not match the current basisDigest ${expected}`] }
  }
  return { ok: true, errors: [] }
}
