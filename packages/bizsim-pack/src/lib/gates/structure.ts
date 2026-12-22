import path from 'node:path'
import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from '../read.ts'
import { basisDigest } from '../digest.ts'
import { keyLines, normalizeLines, parseDocument, unfencedText } from '../document.ts'
import { DECISION_OPTIONS, comparisonSet, decisionRejection, latestDecision, retryExhausted } from '../decisions.ts'
import { hasDecisionTypeAt } from '../ledger.ts'
import { stateSchemaVersion } from '../compat.ts'
import { phaseGates } from './phase-gates.ts'
import { readState, sha256, simulationMethodOf, type RunState } from '../state.ts'
import { getNodeSimulationMethod } from '../methods/registry.ts'
import { postureSummary } from '../posture.ts'
import { readQuestionSafe } from '../run-question.ts'
import { errorMessageOf } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'
import { checkRecord } from './record.ts'
import { gateData } from './gate-data.ts'

const LEGACY_REQUIRED = [
  'state.json',
  'RUN.md',
  'AGENTS.md',
  'NODES.md',
  'method-library.md',
  'question-patterns.md',
  'bin/bsim',
  'CURRENT.md',
  'input/BP.md',
  'basis/BASIS.md',
  'scenarios/SCENARIOS.md',
  'assessment/ASSESSMENT.md',
  'assessment/DECISIONS.md',
  'decisions/DECISIONS.md',
  'human/FEEDBACK.md',
  'logs/checks.md',
  'journal.md',
  'panel/RUBRIC.md',
  'panel/brief.md',
]

const V8_BASE = [
  'state.json',
  'RUN.md',
  'RUN_RECORD.md',
  'AGENTS.md',
  'README.md',
  'CURRENT.md',
  'input/BP.md',
  'frame/GOAL.md',
  'bin/bsim',
  'logs/checks.md',
  'reference/PHASES.md',
  'decisions/DECISIONS.md',
  'human/FEEDBACK.md',
  'journal.md',
]

const PHASE_ORDER = ['intake', 'framed', 'basis', 'simulated', 'reviewed', 'candidates', 'validated', 'closed']
const LONG_RUNS = ['stress_test', 'decision_review']

/** The value of one `- <field>: <value>` compass line, or null. */
/** The fence-aware view of a document, or the raw text when it cannot be parsed. */
function visibleText(text: string): string {
  try {
    return unfencedText(parseDocument(text))
  } catch {
    // A malformed compass is reported by the grammar layer; keep the values here.
    return text
  }
}

function compassValue(text: string, field: string): string | null {
  // A fenced block is invisible to the grammar (G9): reading the raw lines let a
  // decoy inside a fence win the first match and shadow the visible line (BUG-758).
  let inQuestion = false
  for (const line of normalizeLines(visibleText(text))) {
    const trimmed = line.trim()
    // bizsim-lint-allow no-md-structure-rederive: recognizes the Question control section before keyLines parses the document
    const heading = /^##\s+(.+)$/.exec(trimmed)
    if (heading) {
      inQuestion = (heading[1] ?? '').trim().toLowerCase() === 'question'
      continue
    }
    if (inQuestion) continue
    const match = new RegExp(`^- ${field}: (.*)$`).exec(trimmed)
    if (match?.[1] !== undefined) return match[1].trim()
  }
  return null
}

/** The exact `- Gate:` text the writer derives for this state, or null when the
 * runtime branch depends on facts the compass does not carry (reviewed). */
function reviewedGateText(state: RunState, runDir: string): string {
  try {
    const members = comparisonSet(runDir)
    if (members !== null && retryExhausted(runDir, members)) {
      return 'none (decision step; see `reference/PHASES.md`)'
    }
  } catch {
    /* a malformed ledger is reported by review/structure checks */
  }
  const reviewRoute = latestDecision(runDir, 'review_route', ['reviewed'])?.option ?? null
  const candidateDisposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])?.option ?? null
  const canDispose = (DECISION_OPTIONS.candidate_disposition ?? []).some(
    option => decisionRejection(null, state, 'candidate_disposition', option, { route: reviewRoute }) === null,
  )
  let target: string | null = null
  let gates: string[] = []
  if (reviewRoute !== 'stop') {
    if (reviewRoute === 'finalize' || (candidateDisposition && canDispose)) {
      target = 'closed'
      gates = phaseGates(state.run_type, 'closed', state.run_schema_version)
    } else if (reviewRoute === 'candidates') {
      target = 'candidates'
      gates = ['review']
    }
  }
  if (target === null) return 'none (decision step; see `reference/PHASES.md`)'
  return `${target}: ${gates.length ? gates.map(name => `\`${name}\``).join(' + ') : 'none'}`
}

function expectedGateLine(state: RunState, runDir: string): string | null {
  if (state.status === 'blocked' || state.status === 'superseded') return 'none (decision step; see `reference/PHASES.md`)'
  if (state.phase === 'reviewed') return reviewedGateText(state, runDir)
  // The closed phase has no advance target, but deriveCompass still writes the
  // decision-step line; a missing check let an edited Gate line pass (BUG-885).
  if (state.phase === 'closed') return 'none (decision step; see `reference/PHASES.md`)'
  let target: string | null = null
  if (state.phase === 'intake') target = 'framed'
  else if (state.phase === 'framed') target = 'basis'
  else if (state.phase === 'basis') target = 'simulated'
  else if (state.phase === 'simulated') target = 'reviewed'
  else if (state.phase === 'candidates') target = 'validated'
  else if (state.phase === 'validated') target = 'closed'
  if (target === null) return null
  const gates = phaseGates(state.run_type, target, state.run_schema_version)
  const text = gates.length ? gates.map(name => `\`${name}\``).join(' + ') : 'none'
  return `${target}: ${text}`
}

function compassHeaderErrors(compass: string, runDir: string, versionedRun: boolean): string[] {
  const errors: string[] = []
  // A field line appears once; a repeat hides a divergence from the reader.
  const seen = new Set<string>()
  for (const row of keyLines(parseDocument(compass)).filter(row => row.section !== 'question')) {
    if (!/^[a-z_]+$/.test(row.key)) continue
    if (seen.has(row.key)) errors.push(`CURRENT.md repeats the ${row.key} line`)
    else seen.add(row.key)
  }
  const posture = compassValue(compass, 'posture')
  if (versionedRun && posture !== null && runDir) {
    let expectedPosture: string | null = null
    try {
      expectedPosture = postureSummary(runDir)
    } catch {
      expectedPosture = null
    }
    if (expectedPosture !== null && posture !== expectedPosture) {
      errors.push('CURRENT.md posture is not derived from state.json (posture mismatch)')
    }
  }
  const normalizedCompass = normalizeLines(visibleText(compass)).join('\n')
  if (versionedRun && runDir) {
    const question = /## Question\n\n([\s\S]*?)\n\n## /.exec(normalizedCompass)
    let expectedQuestion: string | null = null
    try {
      expectedQuestion = readQuestionSafe(runDir) ?? '(H0 pending)'
    } catch {
      expectedQuestion = null
    }
    if (expectedQuestion !== null && (!question?.[1] || question[1].trim() !== expectedQuestion.trim())) {
      errors.push('CURRENT.md Question is not derived from the case (Question mismatch)')
    }
  }
  return errors
}

function compassFieldErrors(compass: string, state: RunState, versionedRun: boolean, runDir: string): string[] {
  const errors: string[] = []
  const schemaVer = stateSchemaVersion(state)
  const expected: readonly [string, string][] = [
    ['phase', state.phase],
    ['run_type', state.run_type],
    ['language', state.language === 'zh' || state.language === 'en' ? state.language : 'zh'],
    ['simulation', simulationMethodOf(state).method],
    ['iteration', String(state.iteration)],
    ['schema', Number.isInteger(state.run_schema_version) ? String(state.run_schema_version) : 'legacy'],
    ['active_decision', state.active_decision ?? 'none'],
    ['active_candidate', state.active_candidate ?? 'none'],
  ]
  // A pre-field legacy compass may simply lack a line the current writer emits;
  // a versioned run's compass must carry every field.
  for (const [field, value] of expected) {
    const actual = compassValue(compass, field)
    if (actual === null && !versionedRun) continue
    // Delivery language was introduced in run schema v11; pre-v11 cases without
    // a recorded language legitimately omit `- language:` in CURRENT.md.
    if (actual === null && field === 'language' && schemaVer < 11 && state.language === undefined) continue
    // Declared simulation method was introduced in CURRENT.md at run schema v12.
    if (actual === null && field === 'simulation' && schemaVer < 12) continue
    if (actual !== value) errors.push(`CURRENT.md is not derived from state.json (${field} mismatch)`)
  }
  const status = compassValue(compass, 'status')
  if ((status !== null && !status.endsWith(` (${state.status})`)) || (status === null && versionedRun)) {
    errors.push('CURRENT.md is not derived from state.json (status mismatch)')
  }
  // The `- Gate:` line is the operator's only statement of what a phase advance
  // will enforce; a weakened or edited line must go red (CHARTER §3).
  const gateRow = keyLines(parseDocument(compass)).find(row => row.key === 'gate' && row.section !== 'question')
  const gateLine = gateRow === undefined ? null : gateRow.value.trim()
  if (gateLine === null) {
    if (versionedRun) errors.push('CURRENT.md is missing the Gate line')
  } else {
    const expectedGate = expectedGateLine(state, runDir)
    if (expectedGate !== null && gateLine !== expectedGate) {
      errors.push(`CURRENT.md Gate line is not derived from state.json (expected ${expectedGate}, got ${gateLine})`)
    }
  }
  return errors
}

/** CURRENT.md must agree with every field it derives from state (BUG-142). */
function compassErrors(compass: string, state: RunState, runDir: string): string[] {
  const versionedRun = Number.isInteger(state.run_schema_version)
  return [
    ...compassHeaderErrors(compass, runDir, versionedRun),
    ...compassFieldErrors(compass, state, versionedRun, runDir),
  ]
}

/** A present BP.source.json note is data: it must match state and stay relative (BUG-153). */
function bpNoteErrors(runDir: string, state: RunState): string[] {
  const result = readJsonObject(runDir, 'input/BP.source.json')
  if (!result.ok) {
    if (result.status === 'absent') return []
    return [`input/BP.source.json: ${result.error.message || result.status}`]
  }
  const note = result.value
  const errors: string[] = []
  if (note.schema !== 1) errors.push('input/BP.source.json schema is not 1')
  if (note.sha256 !== state.bp_sha256) errors.push('input/BP.source.json sha256 does not match bp_sha256')
  if (typeof note.name !== 'string' || note.name === '' || /[\\/]/.test(note.name)) {
    errors.push('input/BP.source.json name is not a basename')
  }
  return errors
}

function hasIteration(files: CaseFilesHandle, dir: string): boolean {
  if (!files.exists(dir)) return false
  return files.list(dir).some(name => /^iter-\d+$/.test(name))
}

function structureCandidates(runDir: string, state: RunState, errors: string[], index: number): string[] {
  const isComparison = typeof state.comparison_round === 'number' && Number.isInteger(state.comparison_round) && state.comparison_round >= 1
  const needsCandidates = index >= PHASE_ORDER.indexOf('candidates')
  if (isComparison && runDir) {
    try {
      const set = comparisonSet(runDir)
      if (set && set.length > 0) return set
    } catch (error) {
      if (needsCandidates) errors.push(`decisions/DECISIONS.md: ${errorMessageOf(error)}`)
      return state.active_candidate ? [state.active_candidate] : []
    }
    if (needsCandidates && !state.active_candidate) {
      errors.push('comparison_round >= 1 requires a non-empty candidate_selection comparison set in decisions/DECISIONS.md')
    }
  }
  return state.active_candidate ? [state.active_candidate] : []
}

function v8Required(state: RunState | null, runDir: string, errors: string[]): string[] {
  if (!state) return [...V8_BASE]
  const required = [...V8_BASE]
  const index = PHASE_ORDER.indexOf(state.phase)
  if (index >= PHASE_ORDER.indexOf('basis')) required.push('basis/BASIS.md', 'basis/basis.json', 'basis/sources.json')
  if (index >= PHASE_ORDER.indexOf('simulated')) {
    required.push(...getNodeSimulationMethod(simulationMethodOf(state).method).requiredScenarioFiles)
    required.push('assessment/ASSESSMENT.md', 'assessment/DECISIONS.md')
    // v9 adds the authored brief at the same phase set as ASSESSMENT: the
    // synthesize step writes it before the reviewed advance.
    if (stateSchemaVersion(state) >= 9) required.push('assessment/DECISION.json')
    if (LONG_RUNS.includes(state.run_type)) required.push('panel/RUBRIC.md', 'panel/brief.md', 'panel/verdicts')
  }
  const candidates = structureCandidates(runDir, state, errors, index)
  if (index >= PHASE_ORDER.indexOf('candidates')) {
    for (const candidate of candidates) required.push(`candidates/${candidate}/PLAN.md`)
  }
  if (index >= PHASE_ORDER.indexOf('validated')) {
    for (const candidate of candidates) required.push(`candidates/${candidate}/pev/c`)
  }
  if (state.phase === 'closed') required.push('deliverables/FINAL.md')
  return required
}

/** Validate run-bundle structural completeness, CURRENT.md parity, and basis freeze. */
function checkStructureInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  let state: RunState | null = null
  try {
    state = readState(runDir)
  } catch (error) {
    errors.push(`state: ${errorMessageOf(error)}`)
  }
  const v8 = Boolean(state && stateSchemaVersion(state) >= 8)
  const required = v8 ? v8Required(state, runDir, errors) : LEGACY_REQUIRED
  // "Exists" must mean "is a regular file": a directory (or another entry type)
  // at a required path would either crash the next read or silently pass.
  const wrongType: string[] = []
  for (const rel of required) {
    const kind = files.kind(path.join(runDir, rel))
    // Two requirements name a directory by contract, not a file.
    const wantsDir = /^(panel\/verdicts|candidates\/[^/]+\/pev\/c)$/.test(rel)
    if (kind === 'missing') errors.push(`missing ${rel}`)
    else if (wantsDir ? kind !== 'dir' : kind !== 'file') {
      wrongType.push(rel)
      const label = kind === 'dir' ? 'a directory' : kind === 'unreadable' ? 'unreadable' : 'a non-file entry'
      errors.push(`${rel} is ${label}, not a ${wantsDir ? 'directory' : 'regular file'}`)
    }
  }
  if (wrongType.length > 0) return { ok: false, errors }
  if (state) {
    // The record is compared even when the state lost its version: a record that
    // declares one is evidence against reading the run as legacy.
    const record = checkRecord(runDir)
    if (!record.ok) errors.push(...record.errors)
    if (stateSchemaVersion(state) >= 3 && !files.exists(path.join(runDir, 'frame/GOAL.md'))) {
      errors.push('missing frame/GOAL.md')
    }
    if (v8 && LONG_RUNS.includes(state.run_type) && PHASE_ORDER.indexOf(state.phase) >= PHASE_ORDER.indexOf('simulated')) {
      if (!hasIteration(files, path.join(runDir, 'pev/a'))) errors.push('missing pev/a/iter-<n> for a long run')
    }
    const bp = path.join(runDir, 'input/BP.md')
    if (files.exists(bp) && sha256(files.read(bp)) !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256')
    const current = path.join(runDir, 'CURRENT.md')
    if (files.exists(current)) errors.push(...compassErrors(files.read(current), state, runDir))
    errors.push(...bpNoteErrors(runDir, state))
    const final = finalFile(runDir)
    if (final.isFile) {
      const allowed = ['reviewed', 'validated', 'closed']
      if (!allowed.includes(state.phase)) errors.push(`deliverables/FINAL.md exists before reviewed (phase ${state.phase})`)
      else if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
        errors.push('deliverables/FINAL.md exists without an H2 candidate_disposition decision recorded at reviewed or validated')
      }
    }
    const frozenPhases = ['simulated', 'reviewed', 'candidates', 'validated', 'closed']
    if (frozenPhases.includes(state.phase)) {
      const basis = path.join(runDir, 'basis/BASIS.md')
      const json = path.join(runDir, 'basis/basis.json')
      if (!files.exists(basis) || !files.exists(json)) errors.push('Basis files missing after freeze')
      else if (!state.basis_digest) errors.push('basis_digest missing after simulated')
      else if (basisDigest(runDir) !== state.basis_digest) errors.push('Basis changed after freeze (basis_digest mismatch)')
    }
  }
  return { ok: errors.length === 0, errors }
}

export function checkStructure(runDir: string): GateCheckResult {
  return gateData(() => checkStructureInner(runDir))
}
