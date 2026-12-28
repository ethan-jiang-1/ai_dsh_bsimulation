/**
 * Idempotent, locked, mechanical header/template prefill helpers for
 * `bsim scaffold <assessment|pev|candidate|final>`.
 *
 * Copies templates only when target files are absent; on existing files it
 * updates only mechanical digest/iteration/round/outcome headers while
 * preserving authored bodies verbatim and never rewriting `VALIDATE.md` or
 * `EXECUTE.md` once present.
 */
import path from 'node:path'
import { readKernelText } from './case-ops.ts'
import { FINAL_OUTCOME_BY_DISPOSITION, iterationNumber, latestDecision } from './decisions.ts'
import { basisDigest, planDigest } from './digest.ts'
import { normalizeLines, parseDocument } from './document.ts'
import { templateDir } from './paths.ts'
import { caseFiles, describeReadFailure, readJsonObject, readTextResult } from './read.ts'
import { readState, withGuardedCaseLock, type RunState } from './state-core.ts'
import { errorMessageOf, isRecord } from './value.ts'
import { writeAtomic, writeTransaction, type TransactionEntry } from './write.ts'

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/
const CANDIDATE_LEVELS = new Set(['sketch', 'draft', 'candidate'])
const WRITE_BLOCKED_STATUSES = new Set([
  'blocked',
  'superseded',
  'closed_unpublished',
  'accepted_working_view',
])

/** Result returned by every `scaffold*` function. */
export type ScaffoldResult =
  | {
    readonly ok: true
    readonly target: 'assessment' | 'pev' | 'candidate' | 'final'
    readonly wrote: boolean
    readonly changed: boolean
    readonly files: readonly string[]
    readonly skipped: readonly string[]
    readonly headers: Readonly<Record<string, string | number>>
  }
  | { readonly ok: false; readonly errors: readonly string[] }

function isWriteBlocked(state: RunState): string | null {
  if (state.phase === 'closed' || WRITE_BLOCKED_STATUSES.has(state.status)) {
    return `cannot scaffold: case is ${state.phase} (${state.status})`
  }
  return null
}

function resolveBasisDigest(
  runDir: string,
  state: RunState,
): { readonly digest: string; readonly error?: undefined } | { readonly digest: null; readonly error: string } {
  if (typeof state.basis_digest === 'string' && /^[a-f0-9]{64}$/.test(state.basis_digest)) {
    return { digest: state.basis_digest }
  }
  try {
    const computed = basisDigest(runDir)
    if (/^[a-f0-9]{64}$/.test(computed)) return { digest: computed }
    return { digest: null, error: 'computed basis digest is not a 64-hex string' }
  } catch (error) {
    return { digest: null, error: `cannot resolve basis digest: ${errorMessageOf(error)}` }
  }
}

function commitSingleScaffoldFile(
  runDir: string,
  target: 'candidate' | 'final',
  rel: string,
  existing: ReturnType<typeof readTextResult>,
  nextText: string,
  headers: Readonly<Record<string, string | number>>,
  write: boolean,
): ScaffoldResult {
  const changed = !existing.ok || nextText !== existing.value
  if (write && changed) {
    try {
      writeAtomic(runDir, rel, nextText, { rejectSymlinks: true })
    } catch (error) {
      return { ok: false, errors: [`${rel}: ${errorMessageOf(error)}`] }
    }
  }
  return {
    ok: true,
    target,
    wrote: write && changed,
    changed,
    files: [rel],
    skipped: changed ? [] : [rel],
    headers,
  }
}

function runScaffold(runDir: string, write: boolean, fn: (state: RunState) => ScaffoldResult): ScaffoldResult {
  if (write) {
    return withGuardedCaseLock(runDir, (state) => {
      const blocked = isWriteBlocked(state)
      if (blocked) return { ok: false, errors: [blocked] }
      return fn(state)
    })
  }
  try {
    return fn(readState(runDir))
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
}

/**
 * Update or insert one top-level `- <key>: <value>` header line strictly
 * before the first `## ` heading (preserving fenced blocks and body prose verbatim).
 */
export function upsertDocumentHeader(text: string, key: string, value: string): string {
  const lines = normalizeLines(text)
  const doc = parseDocument(text)
  const firstSection = doc.sections.find(s => s.level === 2)?.start ?? lines.length
  const keyLower = key.toLowerCase()
  let targetIndex = -1
  for (let i = 0; i < firstSection; i += 1) {
    if (doc.fences[i]) continue
    const line = lines[i] ?? ''
    const match = /^(?:[-*]\s+)?([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*/.exec(line.trim())
    if (match?.[1]?.toLowerCase() === keyLower) {
      targetIndex = i
      break
    }
  }
  if (targetIndex >= 0) {
    const raw = lines[targetIndex] ?? ''
    const prefix = /^\s*[-*]\s+/.test(raw) ? raw.match(/^\s*[-*]\s+/)?.[0] ?? '- ' : ''
    lines[targetIndex] = `${prefix}${key}: ${value}`
  } else {
    let insertAt = 0
    if (doc.title !== null) {
      for (let i = 0; i < firstSection; i += 1) {
        if (!doc.fences[i] && (doc.visible[i] ?? '').trim() === `# ${doc.title}`) {
          insertAt = i + 1
          while (insertAt < firstSection && (lines[insertAt] ?? '').trim() === '') insertAt += 1
          break
        }
      }
    }
    const headerLine = `- ${key}: ${value}`
    const before = lines.slice(0, insertAt)
    const after = lines.slice(insertAt)
    const needsLeadingBlank = before.length > 0 && (before[before.length - 1] ?? '').trim() !== ''
    const needsTrailingBlank = after.length > 0 && (after[0] ?? '').trim() !== '' && !/^(?:[-*]\s+)?[A-Za-z_][A-Za-z0-9_-]*\s*:/.test((after[0] ?? '').trim())
    const next = [
      ...before,
      ...(needsLeadingBlank ? [''] : []),
      headerLine,
      ...(needsTrailingBlank ? [''] : []),
      ...after,
    ]
    const joined = next.join('\n')
    return joined.endsWith('\n') ? joined : `${joined}\n`
  }
  const joined = lines.join('\n')
  return joined.endsWith('\n') ? joined : `${joined}\n`
}

function readTemplate(rel: string): string {
  return readKernelText(path.join(templateDir(), rel))
}

function latestIterationInLane(runDir: string, laneRel: string): number {
  const files = caseFiles(runDir)
  const dir = path.join(runDir, laneRel)
  if (files.kind(dir) !== 'dir') return 1
  const nums = files.list(dir)
    .map(name => iterationNumber(name))
    .filter((n): n is number => n !== null && n >= 1)
  return nums.length > 0 ? Math.max(...nums) : 1
}

function applyHeaders(text: string, headers: Readonly<Record<string, string | number>>): string {
  let next = text
  for (const [key, value] of Object.entries(headers)) {
    next = upsertDocumentHeader(next, key, String(value))
  }
  return next
}

/** Prefill `assessment/ASSESSMENT.md` (and existing `assessment/DECISION.json` provenance). */
export function scaffoldAssessment(runDir: string, options: { readonly write?: boolean | undefined } = {}): ScaffoldResult {
  const write = options.write === true
  return runScaffold(runDir, write, (state) => {
    const resolved = resolveBasisDigest(runDir, state)
    if (resolved.digest === null) return { ok: false, errors: [resolved.error] }
    const headers = { source_iteration: state.iteration, source_basis_digest: resolved.digest }
    const plannedFiles: string[] = ['assessment/ASSESSMENT.md']
    const skipped: string[] = []
    const writes: TransactionEntry[] = []

    const assessmentRes = readTextResult(runDir, 'assessment/ASSESSMENT.md', { rejectSymlinks: true })
    if (assessmentRes.ok) {
      const next = applyHeaders(assessmentRes.value, headers)
      if (next !== assessmentRes.value) writes.push({ file: 'assessment/ASSESSMENT.md', text: next })
      else skipped.push('assessment/ASSESSMENT.md')
    } else if (assessmentRes.status === 'absent') {
      writes.push({ file: 'assessment/ASSESSMENT.md', text: applyHeaders(readTemplate('assessment/ASSESSMENT.template.md'), headers) })
    } else {
      return { ok: false, errors: [`assessment/ASSESSMENT.md: ${describeReadFailure(assessmentRes)}`] }
    }

    const decisionRes = readJsonObject(runDir, 'assessment/DECISION.json', { rejectSymlinks: true })
    if (decisionRes.ok) {
      plannedFiles.push('assessment/DECISION.json')
      const rawProv = isRecord(decisionRes.value.provenance) ? decisionRes.value.provenance : {}
      const nextProv = {
        ...rawProv,
        source_iteration: state.iteration,
        source_basis_digest: resolved.digest,
      }
      if (
        rawProv.source_iteration !== nextProv.source_iteration
        || rawProv.source_basis_digest !== nextProv.source_basis_digest
      ) {
        const nextDoc = { ...decisionRes.value, provenance: nextProv }
        writes.push({ file: 'assessment/DECISION.json', text: `${JSON.stringify(nextDoc, null, 2)}\n` })
      } else {
        skipped.push('assessment/DECISION.json')
      }
    } else if (decisionRes.status !== 'absent') {
      return { ok: false, errors: [`assessment/DECISION.json: ${describeReadFailure(decisionRes)}`] }
    }

    if (write && writes.length > 0) {
      try {
        writeTransaction(runDir, writes, { rejectSymlinks: true })
      } catch (error) {
        return { ok: false, errors: [errorMessageOf(error)] }
      }
    }
    return {
      ok: true,
      target: 'assessment',
      wrote: write && writes.length > 0,
      changed: writes.length > 0,
      files: writes.length > 0 ? writes.map(w => w.file) : plannedFiles,
      skipped,
      headers,
    }
  })
}

/** Prefill one PEV-A or PEV-C iteration directory without overwriting existing bodies or `VALIDATE.md`. */
export function scaffoldPev(
  runDir: string,
  options: {
    readonly lane: string
    readonly candidate?: string | undefined
    readonly iter?: number | undefined
    readonly write?: boolean | undefined
  },
): ScaffoldResult {
  const lane = options.lane.trim().toLowerCase()
  if (lane !== 'a' && lane !== 'c') {
    return { ok: false, errors: [`invalid --lane "${options.lane}"; expected "a" or "c"`] }
  }
  const write = options.write === true
  return runScaffold(runDir, write, (state) => {
    let candidateId: string | null = null
    let laneRel = 'pev/a'
    let templatePrefix = 'pev/a'
    let headers: Record<string, string | number>

    if (lane === 'a') {
      const resolved = resolveBasisDigest(runDir, state)
      if (resolved.digest === null) return { ok: false, errors: [resolved.error] }
      headers = { source_iteration: state.iteration, source_basis_digest: resolved.digest }
    } else {
      const rawCandidate = (options.candidate ?? '').trim()
      if (!rawCandidate || !SAFE_ID_RE.test(rawCandidate)) {
        return { ok: false, errors: ['PEV-C requires a valid --candidate <id> (alphanumeric, -, _)'] }
      }
      candidateId = rawCandidate
      const planRes = readTextResult(runDir, `candidates/${candidateId}/PLAN.md`, { rejectSymlinks: true })
      if (!planRes.ok) {
        return {
          ok: false,
          errors: [planRes.status === 'absent'
            ? `candidates/${candidateId}/PLAN.md is missing; run bsim scaffold candidate first`
            : `candidates/${candidateId}/PLAN.md: ${describeReadFailure(planRes)}`],
        }
      }
      let pDigest: string
      try {
        pDigest = planDigest(runDir, candidateId)
      } catch (error) {
        return { ok: false, errors: [errorMessageOf(error)] }
      }
      laneRel = `candidates/${candidateId}/pev/c`
      templatePrefix = 'candidates/PEV-C'
      headers = {
        source_iteration: state.iteration,
        plan_digest: pDigest,
        comparison_round: state.comparison_round && state.comparison_round >= 1 ? state.comparison_round : 1,
      }
    }

    const iterNum = options.iter !== undefined ? options.iter : latestIterationInLane(runDir, laneRel)
    if (!Number.isInteger(iterNum) || iterNum < 1 || iterNum > 3) {
      return { ok: false, errors: [`--iter must be an integer between 1 and 3 (got ${String(options.iter)}); PEV allows at most 3 attempts`] }
    }
    const iterRel = `${laneRel}/iter-${iterNum}`
    const files: string[] = []
    const skipped: string[] = []
    const writes: TransactionEntry[] = []

    const specs: readonly { name: string; template: string; updateHeaders: boolean }[] = [
      { name: 'PLAN.md', template: `${templatePrefix}/PLAN.template.md`, updateHeaders: true },
      { name: 'EXECUTE.md', template: `${templatePrefix}/EXECUTE.template.md`, updateHeaders: false },
      { name: 'VALIDATE.md', template: `${templatePrefix}/VALIDATE.template.md`, updateHeaders: false },
      { name: 'DISPOSITION.md', template: `${templatePrefix}/DISPOSITION.template.md`, updateHeaders: false },
    ]
    for (const spec of specs) {
      const rel = `${iterRel}/${spec.name}`
      files.push(rel)
      const existing = readTextResult(runDir, rel, { rejectSymlinks: true })
      if (existing.ok) {
        if (!spec.updateHeaders) {
          skipped.push(rel)
          continue
        }
        const next = applyHeaders(existing.value, headers)
        if (next !== existing.value) writes.push({ file: rel, text: next })
        else skipped.push(rel)
      } else if (existing.status === 'absent') {
        let content = readTemplate(spec.template)
          .replaceAll('<lane>', lane === 'a' ? 'PEV-A' : 'PEV-C')
          .replaceAll('<n>', String(iterNum))
        if (candidateId) content = content.replaceAll('<candidate-id>', candidateId)
        if (spec.name === 'PLAN.md' || spec.name === 'VALIDATE.md') {
          content = applyHeaders(content, headers)
        }
        writes.push({ file: rel, text: content })
      } else {
        return { ok: false, errors: [`${rel}: ${describeReadFailure(existing)}`] }
      }
    }

    if (write && writes.length > 0) {
      try {
        writeTransaction(runDir, writes, { rejectSymlinks: true })
      } catch (error) {
        return { ok: false, errors: [errorMessageOf(error)] }
      }
    }
    return {
      ok: true,
      target: 'pev',
      wrote: write && writes.length > 0,
      changed: writes.length > 0,
      files: writes.length > 0 ? writes.map(w => w.file) : files,
      skipped,
      headers,
    }
  })
}

/** Prefill `candidates/<id>/PLAN.md` headers from state & basis digest without touching existing tables. */
export function scaffoldCandidate(
  runDir: string,
  options: {
    readonly candidate: string
    readonly level?: string | undefined
    readonly write?: boolean | undefined
  },
): ScaffoldResult {
  const candidateId = options.candidate.trim()
  if (!candidateId || !SAFE_ID_RE.test(candidateId)) {
    return { ok: false, errors: [`invalid --candidate "${options.candidate}"; expected alphanumeric, -, _`] }
  }
  if (options.level !== undefined && !CANDIDATE_LEVELS.has(options.level.trim())) {
    return { ok: false, errors: [`invalid --level "${options.level}"; expected sketch|draft|candidate`] }
  }
  const write = options.write === true
  return runScaffold(runDir, write, (state) => {
    const resolved = resolveBasisDigest(runDir, state)
    if (resolved.digest === null) return { ok: false, errors: [resolved.error] }
    const rel = `candidates/${candidateId}/PLAN.md`
    const existing = readTextResult(runDir, rel, { rejectSymlinks: true })
    const levelToSet = options.level?.trim()
    const headers: Record<string, string | number> = {
      source_iteration: state.iteration,
      source_basis_digest: resolved.digest,
      ...(levelToSet ? { plan_level: levelToSet } : {}),
    }
    let nextText: string
    if (existing.ok) {
      nextText = applyHeaders(existing.value, headers)
    } else if (existing.status === 'absent') {
      headers.plan_level = levelToSet ?? 'candidate'
      nextText = applyHeaders(
        readTemplate('candidates/CANDIDATE.template.md').replaceAll('<C-ID>', candidateId),
        headers,
      )
    } else {
      return { ok: false, errors: [`${rel}: ${describeReadFailure(existing)}`] }
    }
    return commitSingleScaffoldFile(runDir, 'candidate', rel, existing, nextText, headers, write)
  })
}

/** Prefill `deliverables/FINAL.md` after H2 `candidate_disposition` with canonical `outcome_kind`. */
export function scaffoldFinal(runDir: string, options: { readonly write?: boolean | undefined } = {}): ScaffoldResult {
  const write = options.write === true
  return runScaffold(runDir, write, (state) => {
    if (state.phase !== 'reviewed' && state.phase !== 'validated') {
      return {
        ok: false,
        errors: [`cannot scaffold deliverables/FINAL.md at phase "${state.phase}"; allowed only at reviewed or validated after H2`],
      }
    }
    const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
    if (!disposition) {
      return {
        ok: false,
        errors: ['cannot scaffold deliverables/FINAL.md: no H2 candidate_disposition recorded at reviewed or validated'],
      }
    }
    const outcome = FINAL_OUTCOME_BY_DISPOSITION[disposition.option]
    if (!outcome) {
      return {
        ok: false,
        errors: [`cannot derive outcome_kind from H2 option "${disposition.option}"`],
      }
    }
    const rel = 'deliverables/FINAL.md'
    const headers: Record<string, string | number> = { outcome_kind: outcome }
    const existing = readTextResult(runDir, rel, { rejectSymlinks: true })
    let nextText: string
    if (existing.ok) {
      nextText = upsertDocumentHeader(existing.value, 'outcome_kind', outcome)
    } else if (existing.status === 'absent') {
      nextText = upsertDocumentHeader(readTemplate('deliverables/FINAL.template.md'), 'outcome_kind', outcome)
    } else {
      return { ok: false, errors: [`${rel}: ${describeReadFailure(existing)}`] }
    }
    return commitSingleScaffoldFile(runDir, 'final', rel, existing, nextText, headers, write)
  })
}
