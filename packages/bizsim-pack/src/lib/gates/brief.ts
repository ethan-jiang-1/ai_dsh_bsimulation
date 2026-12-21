import path from 'node:path'
import { caseFiles, finalFile, isArtifactReadError } from '../read.ts'
import { sectionBody } from '../md.ts'
import { stateSchemaVersion } from '../compat.ts'
import { readState, type RunState } from '../state.ts'
import {
  BRIEF_SCHEMA_VERSION,
  assessmentPath,
  briefStatus,
  readRegion,
  regionDigest,
  renderBriefText,
  type DecisionBrief,
} from '../brief.ts'
import { adoptionGuardsRejection } from '../brief-core.ts'
import { GrammarError, isPlaceholderText } from '../document.ts'
import { candidateDispositionProblem, decisionRows } from '../decisions.ts'
import { asText, errorMessageOf } from '../value.ts'
import { V9_FINAL_SECTIONS } from './final.ts'
import type { GateCheckResult } from './read-state.ts'

const PLACEHOLDER_LINE = /^(?:\*|-\s*)?(?:Cited\s+[A-Z]+-\d+\.?|TBD|TODO|\.\.\.|pending:.*|\(pending:.*\)|<[^>]*>|not set)$/i

function isPlaceholderLine(trimmed: string): boolean {
  if (!trimmed) return false
  if (PLACEHOLDER_LINE.test(trimmed)) return true
  const stripped = trimmed.replace(/^(?:\*|-\s*)/, '').trim()
  return stripped !== '' && isPlaceholderText(stripped)
}

function regionErrors(
  runDir: string,
  file: string,
  label: string,
  digest: string,
  errors: string[],
  expectedBody: string | null,
): void {
  const files = caseFiles(runDir)
  if (!files.exists(file)) {
    errors.push(`missing ${path.relative(runDir, file)}`)
    return
  }
  const text = files.read(file)
  // A gate returns data: a malformed document is an error row, never a raw throw.
  let region: ReturnType<typeof readRegion> = null
  let actual: string | null = null
  try {
    region = readRegion(text)
    if (region) actual = regionDigest(text)
  } catch (error) {
    errors.push(`${label}: ${errorMessageOf(error)}`)
    return
  }
  if (!region) {
    errors.push(`${label} has no marked decision-brief region`)
    return
  }
  if (actual !== digest) errors.push(`${label} brief digest does not match the authored brief (re-render with bsim brief --write)`)
  if (expectedBody !== null && region.body !== expectedBody) {
    errors.push(`${label} brief region does not match the authored brief (re-render with bsim brief --write)`)
  }
  for (const line of region.body.split('\n')) {
    const trimmed = line.trim()
    if (isPlaceholderLine(trimmed)) {
      errors.push(`${label} brief region still has a placeholder: ${trimmed}`)
    }
  }
}

function checkConfirmedDecisions(runDir: string, brief: DecisionBrief, errors: string[]): void {
  let rows: ReturnType<typeof decisionRows> = []
  try {
    rows = decisionRows(runDir)
  } catch (error) {
    errors.push(`decisions/DECISIONS.md: ${errorMessageOf(error)}`)
    return
  }
  const recordedIds = Array.isArray(brief.provenance?.decisions_recorded)
    ? brief.provenance.decisions_recorded
    : []
  const recorded = new Set(recordedIds.map(id => asText(id).trim()))
  const missing = rows
    .filter(row => row.status.toLowerCase() === 'confirmed' && !recorded.has(row.id))
    .map(row => row.id)
  if (missing.length > 0) {
    errors.push(`provenance.decisions_recorded is missing confirmed ledger decisions: ${missing.join(', ')}`)
  }
}

function checkBriefInner(runDir: string): GateCheckResult {
  const errors: string[] = []
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
  }
  if (stateSchemaVersion(state) < BRIEF_SCHEMA_VERSION) {
    return {
      ok: true,
      errors: [],
      legacy: true,
      note: `legacy: the brief gate requires v${BRIEF_SCHEMA_VERSION}; this run is v${state.run_schema_version ?? 'legacy'}`,
    }
  }

  const status = briefStatus(runDir)
  errors.push(...status.errors)
  if (!status.brief) {
    // A read failure is its own diagnosis; only an absent brief is "missing".
    if (status.errors.length > 0) return { ok: false, errors: [...new Set(errors)], readiness: status.readiness }
    return { ok: false, errors: [...new Set([...errors, 'assessment/DECISION.json is missing'])], readiness: status.readiness }
  }
  if (status.readiness.state === 'not_ready') {
    const why = status.readiness.errors?.length ? `: ${status.readiness.errors.slice(0, 3).join('; ')}` : ''
    errors.push(`readiness not_ready${why}`)
  }
  const guardRejection = adoptionGuardsRejection(runDir, state)
  if (guardRejection) errors.push(guardRejection)
  const dispositionProblem = candidateDispositionProblem(runDir)
  if (dispositionProblem) errors.push(dispositionProblem)

  const digest = status.digest ?? ''
  const expectedBody = readRegion(renderBriefText(status.brief, digest))?.body ?? null
  checkConfirmedDecisions(runDir, status.brief, errors)
  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', digest, errors, expectedBody)
  const final = finalFile(runDir)
  if (!final.isFile && final.exists) {
    // The writer and the final gate both refuse a same-named directory; this gate
    // silently skipped the FINAL region instead (BUG-760).
    errors.push('deliverables/FINAL.md is not a regular file inside the case')
  } else if (final.isFile) {
    regionErrors(runDir, final.path, 'FINAL.md', digest, errors, expectedBody)
    const text = caseFiles(runDir).read(final.path)
    for (const section of V9_FINAL_SECTIONS) {
      if (section === 'Evidence map' || section === 'Decision brief') continue
      const body = sectionBody(text, section)
      if (body === null) continue
      if (body.split('\n').every(line => !line.trim() || isPlaceholderLine(line.trim()))) {
        errors.push(`FINAL section "${section}" is only a placeholder`)
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    readiness: status.readiness,
    digest: status.digest,
  }
}

/**
 * The v9 brief gate: one authored brief, a matching rendered region, a derived
 * readiness, and no placeholder form. It does not grade prose.
 */
export function checkBrief(runDir: string): GateCheckResult {
  // CHARTER §3: a gate returns data. A malformed document is one error row.
  try {
    return checkBriefInner(runDir)
  } catch (error) {
    if (error instanceof GrammarError) return { ok: false, errors: [error.message] }
    if (isArtifactReadError(error)) return { ok: false, errors: [errorMessageOf(error)] }
    throw error
  }
}
