import path from 'node:path'
import { caseFiles, finalFile, isArtifactReadError } from '../read.ts'
import { sectionBody } from '../md.ts'
import { RUN_SCHEMA_VERSION, effectiveStateSchemaVersion, readState, type RunState } from '../state-core.ts'
import {
  BRIEF_SCHEMA_VERSION,
  assessmentPath,
  briefStatus,
  crossCheckBrief,
  readRegion,
  regionDigest,
  renderBriefText,
  type DecisionBrief,
} from '../brief.ts'
import { adoptionGuardsRejection, hasActiveAdoptDisposition } from '../brief-core.ts'
import { GrammarError, isPlaceholderText } from '../document.ts'
import { candidateDispositionProblem, decisionRows } from '../decisions.ts'
import { asText, errorMessageOf } from '../value.ts'
import { V9_FINAL_SECTIONS, evidenceMapPlaceholderClaims } from './final.ts'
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
  optional = false,
): void {
  const files = caseFiles(runDir)
  if (!files.exists(file)) {
    if (!optional) errors.push(`missing ${path.relative(runDir, file)}`)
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
    if (!optional) errors.push(`${label} has no marked decision-brief region`)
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

/**
 * The gate-only bindings of an authored brief to its case: the rendered
 * digest/body and the confirmed-decision provenance. The pack consumes this
 * same predicate with `optional` so a case that carries no rendered region
 * still renders, while a stale region can never render clean (BUG-922).
 */
export function briefBindingErrors(
  runDir: string,
  brief: DecisionBrief,
  digest: string,
  options: { readonly optional?: boolean | undefined; readonly schemaVersion?: number | null | undefined } = {},
): string[] {
  const errors: string[] = []
  checkConfirmedDecisions(runDir, brief, errors)
  const checkExactBody = (options.schemaVersion ?? RUN_SCHEMA_VERSION) >= RUN_SCHEMA_VERSION
  const expectedBody = checkExactBody ? (readRegion(renderBriefText(brief, digest))?.body ?? null) : null
  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', digest, errors, expectedBody, options.optional === true)
  const final = finalFile(runDir)
  if (!final.isFile && final.exists) {
    errors.push('deliverables/FINAL.md is not a regular file inside the case')
  } else if (final.isFile) {
    regionErrors(runDir, final.path, 'FINAL.md', digest, errors, expectedBody, options.optional === true)
  }
  return errors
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
  const version = effectiveStateSchemaVersion(runDir, state) ?? 0
  if (version < BRIEF_SCHEMA_VERSION) {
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
  if (hasActiveAdoptDisposition(runDir)) {
    const guardRejection = adoptionGuardsRejection(runDir, state)
    if (guardRejection) errors.push(guardRejection)
  }
  const dispositionProblem = candidateDispositionProblem(runDir)
  if (dispositionProblem) errors.push(dispositionProblem)

  const digest = status.digest ?? ''
  errors.push(...briefBindingErrors(runDir, status.brief, digest, { schemaVersion: version }))
  const crossCheck = crossCheckBrief(runDir, status.brief, state)
  errors.push(...crossCheck.errors)
  const final = finalFile(runDir)
  if (final.isFile) {
    const text = caseFiles(runDir).read(final.path)
    for (const section of V9_FINAL_SECTIONS) {
      if (section === 'Evidence map' || section === 'Decision brief') continue
      const body = sectionBody(text, section)
      if (body === null) continue
      if (body.split('\n').every(line => !line.trim() || isPlaceholderLine(line.trim()))) {
        errors.push(`FINAL section "${section}" is only a placeholder`)
      }
    }
    for (const claim of evidenceMapPlaceholderClaims(text)) {
      errors.push(`FINAL Evidence map claim "${claim}" is a placeholder`)
    }
  }

  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    readiness: status.readiness,
    digest: status.digest,
    crossCheck,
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
