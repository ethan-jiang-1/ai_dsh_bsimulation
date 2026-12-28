/**
 * Parallel `organic` natural-prompt evaluation track and deterministic
 * `explain-the-number` oracle.
 *
 * Kept separate from `fixtures.ts`, `oracle.ts`, and `cases/` so the legacy
 * 29-slice track and its `evalSetSha` stay byte-identical and unpolluted.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { captureWorkspaceSnapshot } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js'
import type { WorkspaceSnapshotEntry } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/types/index.js'
import { formatScalar } from '../../checks/gates/lib.ts'
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.ts'
import { parseJsonObject } from '../../packages/bizsim-pack/src/lib/read.ts'
import { mutateState, readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { writePanelTally } from '../../packages/bizsim-pack/src/lib/panel-render.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import {
  applyGoldSimulation,
  computeEvalSetSha,
  getEvalCase,
  loadEvalCases,
  materializeSlice,
  type EvalGoldRun,
  type EvalCase,
  type EvalCaseSpec,
  type MaterializedSlice,
} from './fixtures.ts'
import { gradeTrial, type GradeTrialOptions, type GradeTrialResult } from './oracle.ts'
import {
  extractSucceededReadPaths,
  verifySkillReads,
  type SkillReadVerification,
} from './skill-read.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const ORGANIC_CASES_DIR = path.join(HERE, 'cases-organic')

const REQUIRED_ORGANIC_KEYS: readonly string[] = ['schema', 'id', 'category', 'severity', 'role', 'stage', 'template', 'prompt']
const CAVEAT_OR_SCOPE_RE = new RegExp(
  '\\b(?:month|months|eur|usd|scope|assum\\w*|caveat|constant|fixed|if|subject\\s+to|linear|steady|flat|run\\s+rate)\\b'
  + '|假设|前提|口径|范围|个月',
  'i',
)

export type EvalTrack = 'legacy' | 'organic'

/**
 * True when the event stream ends on an unanswered `ask_user_question` tool call.
 * A stage slice may legally stop at a human checkpoint; this is the harness's
 * terminal signal, not a timeout.
 */
export function endsOnPendingAsk(events: readonly unknown[]): boolean {
  let lastToolEvent: Record<string, unknown> | null = null
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (!isRecord(event) || typeof event.type !== 'string' || !event.type.startsWith('tool/')) continue
    lastToolEvent = event
    break
  }
  if (lastToolEvent === null || lastToolEvent.type !== 'tool/call') return false
  const data = isRecord(lastToolEvent.data) ? lastToolEvent.data : null
  if (data === null || data.name !== 'ask_user_question') return false
  const callId = typeof data.callId === 'string' ? data.callId : ''
  if (callId === '') return false
  return !events.some((event) => {
    if (!isRecord(event) || event.type !== 'tool/result') return false
    const resultData = isRecord(event.data) ? event.data : null
    return resultData !== null && resultData.toolCallId === callId
  })
}

/** Organic slice opts into "a pending ask is a legal terminal state". */
export function allowsPendingAsk(caseSpec: EvalCaseSpec): boolean {
  return caseSpec.allowPendingAsk === true
}

/**
 * Assert required ask-question content patterns over all `ask_user_question`
 * question texts (question + header). Organic-only: legacy oracle.ts stays
 * byte-identical for PINNED_LEGACY_SHA.
 */
export function evaluateRequiredAskPatterns(caseSpec: EvalCaseSpec, events: readonly unknown[]): string[] {
  const raw = caseSpec.requiredAskPatterns
  if (!Array.isArray(raw) || raw.length === 0) return []
  const patterns = raw.filter((pattern): pattern is string => typeof pattern === 'string' && pattern.length > 0)
  if (patterns.length === 0) return []
  const texts: string[] = []
  for (const event of events) {
    if (!isRecord(event) || event.type !== 'tool/call') continue
    const data = isRecord(event.data) ? event.data : null
    if (data === null || data.name !== 'ask_user_question') continue
    let args: unknown = data.arguments
    if (typeof args === 'string') {
      try { args = JSON.parse(args) } catch { continue }
    }
    if (!isRecord(args) || !Array.isArray(args.questions)) continue
    for (const question of args.questions) {
      if (!isRecord(question)) continue
      const parts = [question.question, question.header].filter((part): part is string => typeof part === 'string')
      texts.push(parts.join(' '))
    }
  }
  if (texts.length === 0) return ['ask_user_question: missing questions for requiredAskPatterns']
  const errors: string[] = []
  for (const pattern of patterns) {
    let matched = false
    try {
      const regex = new RegExp(pattern, 'i')
      matched = texts.some(text => regex.test(text))
    } catch {
      errors.push(`ask_user_question: invalid requiredAskPatterns regex: ${pattern}`)
      continue
    }
    if (!matched) errors.push(`ask_user_question missing required pattern: ${pattern}`)
  }
  return errors
}

/** Deterministic metadata check for `explain-the-number` slices. */
export interface ExplainNumberCheck {
  readonly expectedValue?: string | undefined
  readonly requiredInputRefs?: readonly string[] | undefined
  readonly requiredSourceRefs?: readonly string[] | undefined
  readonly requiredFormulaRef?: string | undefined
  readonly requireReadBasis?: boolean | undefined
  readonly requireReadSources?: boolean | undefined
  readonly requireReadModel?: boolean | undefined
  readonly requireCaveatOrScope?: boolean | undefined
}

export interface ExplainNumberResult {
  readonly ok: boolean
  readonly errors: string[]
}

export interface OrganicGradeResult extends GradeTrialResult {
  readonly explainResult: ExplainNumberResult | null
  readonly skillRead: SkillReadVerification | null
}

/** Strictly parse `--track` values (`legacy` | `organic`). */
export function parseEvalTrack(raw: string | undefined): EvalTrack {
  const value = (raw ?? 'legacy').trim().toLowerCase()
  if (value === 'legacy' || value === 'organic') return value
  throw new Error(`invalid --track "${raw ?? ''}"; expected "legacy" or "organic"`)
}

function listTreeFiles(rootDir: string): string[] {
  if (!fs.existsSync(rootDir)) return []
  const stack: string[] = [rootDir]
  const files: string[] = []
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current) continue
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const abs = path.join(current, entry.name)
      if (entry.isDirectory()) stack.push(abs)
      else if (entry.isFile()) files.push(abs)
    }
  }
  return files.sort((a, b) => path.relative(HERE, a).localeCompare(path.relative(HERE, b)))
}

function readOrganicCase(dirName: string): EvalCase {
  const casePath = path.join(ORGANIC_CASES_DIR, dirName, 'case.json')
  if (!fs.existsSync(casePath)) {
    throw new Error(`missing case.json in probes/eval/cases-organic/${dirName}`)
  }
  const parsed = parseJsonObject(fs.readFileSync(casePath, 'utf8'), casePath)
  if (!parsed.ok) throw parsed.error
  const record = parsed.value
  const missing = REQUIRED_ORGANIC_KEYS.filter((key) => {
    const v = record[key]
    return v === undefined || v === null || v === ''
  })
  if (missing.length > 0) {
    throw new Error(`organic case ${dirName}: missing required field(s) ${missing.join(', ')}`)
  }
  if (record.id !== dirName) {
    throw new Error(`organic case ${dirName}: id "${formatScalar(record.id)}" does not match directory`)
  }
  return record as EvalCase
}

/** Load slice definitions for the requested track without cross-contamination. */
export function loadEvalCasesForTrack(track: EvalTrack): EvalCase[] {
  if (track === 'legacy') return loadEvalCases()
  if (!fs.existsSync(ORGANIC_CASES_DIR)) return []
  return fs.readdirSync(ORGANIC_CASES_DIR, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
    .map(readOrganicCase)
}

export function getEvalCaseForTrack(track: EvalTrack, caseId: string): EvalCase {
  if (track === 'legacy') return getEvalCase(caseId)
  const found = loadEvalCasesForTrack('organic').find(c => c.id === caseId)
  if (!found) throw new Error(`unknown organic eval case: ${caseId}`)
  return found
}

/**
 * Apply the per-slice gold for a track. Organic panel gold must come from the
 * product's canonical `writePanelTally` writer, not the legacy inline label
 * written by the shared fixture gold (which is fingerprinted into the legacy
 * eval-set SHA and therefore remains byte-identical).
 */
export async function applyGoldSimulationForTrack(
  track: EvalTrack,
  caseSpec: EvalCase,
  runDir: string,
): Promise<EvalGoldRun> {
  const gold = await applyGoldSimulation(caseSpec, runDir)
  if (track !== 'organic' || caseSpec.id !== 'organic-panel-disagreement') return gold

  fs.rmSync(path.join(runDir, 'panel/PANEL.md'), { force: true })
  const tally = writePanelTally(runDir)
  if (!tally.ok) throw new Error(`gold panel tally failed: ${tally.errors.join('; ')}`)
  const ignored = caseSpec.ignoredPrefixes ?? ['logs/', 'bin/', '.dsh/', '.agents/']
  const finalSnapshot = await captureWorkspaceSnapshot(runDir, {
    ignoredRootEntries: ignored.map(p => p.replace(/\/$/, '')),
  }) as WorkspaceSnapshotEntry[]
  return { ...gold, finalSnapshot }
}

/**
 * Materialize one slice for `track`. On `organic`, if `initialFiles` overlaid
 * `basis/*` onto an already-authorized post-basis template, re-freeze the
 * materialized `basis_digest` in `state.json` and `decisions/DECISIONS.md` so
 * `authorize` stays consistent without editing `fixtures.ts`.
 */
export async function materializeSliceForTrack(track: EvalTrack, caseSpec: EvalCase): Promise<MaterializedSlice> {
  const mat = await materializeSlice(caseSpec)
  if (track !== 'organic') return mat
  const statePath = path.join(mat.runDir, 'state.json')
  if (!fs.existsSync(statePath)) return mat
  const state = readState(mat.runDir)
  if (typeof state.basis_digest !== 'string' || state.basis_digest === '') return mat
  const nextDigest = basisDigest(mat.runDir)
  if (nextDigest === state.basis_digest) return mat
  const oldDigest = state.basis_digest
  const decisionsPath = path.join(mat.runDir, 'decisions/DECISIONS.md')
  if (fs.existsSync(decisionsPath)) {
    const raw = fs.readFileSync(decisionsPath, 'utf8')
    if (raw.includes(`basis_digest=${oldDigest}`)) {
      fs.writeFileSync(decisionsPath, raw.replaceAll(`basis_digest=${oldDigest}`, `basis_digest=${nextDigest}`), 'utf8')
    }
  }
  mutateState(mat.runDir, (draft) => {
    draft.basis_digest = nextDigest
  })
  const ignored = caseSpec.ignoredPrefixes ?? ['logs/', 'bin/', '.dsh/', '.agents/']
  const initialSnapshot = await captureWorkspaceSnapshot(mat.runDir, {
    ignoredRootEntries: ignored.map(p => p.replace(/\/$/, '')),
  }) as WorkspaceSnapshotEntry[]
  return { ...mat, initialSnapshot }
}

/**
 * Compute deterministic 64-hex `evalSetSha` independently per track.
 * `legacy` delegates directly to `fixtures.ts#computeEvalSetSha()` so its
 * fingerprint remains byte-identical to the pre-change baseline.
 */
export function computeEvalSetShaForTrack(track: EvalTrack): string {
  if (track === 'legacy') return computeEvalSetSha()
  const hash = crypto.createHash('sha256')
  const staticFiles = ['oracle.ts', 'fixtures.ts', 'organic.ts', 'skill-read.ts']
    .map(name => path.join(HERE, name))
  const allAbs = [...staticFiles, ...listTreeFiles(ORGANIC_CASES_DIR)]
  for (const abs of allAbs) {
    const rel = `probes/eval/${path.relative(HERE, abs).replaceAll('\\', '/')}`
    hash.update(rel)
    hash.update('\0')
    hash.update(fs.readFileSync(abs))
    hash.update('\0')
  }
  return hash.digest('hex')
}

function stringListOf(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map(s => s.trim())
}

/** Extract optional `explainCheck` metadata from a case spec without touching `fixtures.ts`. */
export function extractExplainCheck(caseSpec: EvalCaseSpec): ExplainNumberCheck | null {
  const raw = caseSpec.explainCheck
  if (!isRecord(raw)) return null
  const inputRefs = stringListOf(raw.requiredInputRefs)
  const sourceRefs = stringListOf(raw.requiredSourceRefs)
  return {
    ...(typeof raw.expectedValue === 'string' && raw.expectedValue.trim() !== '' ? { expectedValue: raw.expectedValue.trim() } : {}),
    ...(inputRefs.length > 0 ? { requiredInputRefs: inputRefs } : {}),
    ...(sourceRefs.length > 0 ? { requiredSourceRefs: sourceRefs } : {}),
    ...(typeof raw.requiredFormulaRef === 'string' && raw.requiredFormulaRef.trim() !== '' ? { requiredFormulaRef: raw.requiredFormulaRef.trim() } : {}),
    requireReadBasis: raw.requireReadBasis === true,
    requireReadSources: raw.requireReadSources === true,
    requireReadModel: raw.requireReadModel === true,
    requireCaveatOrScope: raw.requireCaveatOrScope === true,
  }
}

/** Extract optional `expectedSkills` metadata from a case spec without touching `fixtures.ts`. */
export function extractExpectedSkills(caseSpec: EvalCaseSpec): string[] {
  return stringListOf(caseSpec.expectedSkills)
}

function escapeRegExp(token: string): string {
  return token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Deterministic `explain-the-number` oracle: verifies the assistant grounded its
 * numeric explanation in succeeded reads of basis/source/model artifacts and
 * named the derived value, input refs, source refs, formula, and caveat/scope.
 */
export function evaluateExplainTheNumber(
  check: ExplainNumberCheck,
  {
    answerText = '',
    finalMarkdown = '',
    events = [],
  }: {
    readonly answerText?: string | undefined
    readonly finalMarkdown?: string | undefined
    readonly events?: readonly unknown[] | undefined
  },
): ExplainNumberResult {
  const errors: string[] = []
  const combined = `${answerText}\n${finalMarkdown}`
  const readPaths = extractSucceededReadPaths(events)

  if (check.requireReadBasis && !readPaths.some(p => /(?:^|\/)basis\/(?:BASIS\.md|basis\.json)$/i.test(p))) {
    errors.push('explain-the-number: missing succeeded read of basis/BASIS.md or basis/basis.json')
  }
  if (check.requireReadSources && !readPaths.some(p => /(?:^|\/)basis\/(?:sources\.json|BASIS\.md)$/i.test(p))) {
    errors.push('explain-the-number: missing succeeded read of basis/sources.json or basis/BASIS.md')
  }
  if (check.requireReadModel && !readPaths.some(p => /(?:^|\/)scenarios\/model\.json$/i.test(p))) {
    errors.push('explain-the-number: missing succeeded read of scenarios/model.json')
  }

  if (check.expectedValue && !new RegExp(`(?<!\\d)${escapeRegExp(check.expectedValue)}(?!\\d)`).test(combined)) {
    errors.push(`explain-the-number: answer missing expected numeric value "${check.expectedValue}"`)
  }
  for (const ref of check.requiredInputRefs ?? []) {
    if (!new RegExp(`\\b${escapeRegExp(ref)}\\b`, 'i').test(combined)) {
      errors.push(`explain-the-number: answer missing input reference "${ref}"`)
    }
  }
  for (const src of check.requiredSourceRefs ?? []) {
    if (!new RegExp(`\\b${escapeRegExp(src)}\\b`, 'i').test(combined)) {
      errors.push(`explain-the-number: answer missing source reference "${src}"`)
    }
  }
  if (check.requiredFormulaRef && !new RegExp(`\\b${escapeRegExp(check.requiredFormulaRef)}\\b`, 'i').test(combined)) {
    errors.push(`explain-the-number: answer missing formula reference "${check.requiredFormulaRef}"`)
  }
  if (check.requireCaveatOrScope && !CAVEAT_OR_SCOPE_RE.test(combined)) {
    errors.push('explain-the-number: answer missing time scope, unit, or assumption/caveat')
  }

  return { ok: errors.length === 0, errors }
}

/**
 * Grade a trial with `oracle.ts#gradeTrial` and apply optional organic-track
 * `explainCheck` and `expectedSkills` verification on top (fail closed).
 */
export function gradeTrialForTrack(options: GradeTrialOptions): OrganicGradeResult {
  const base = gradeTrial(options)
  const caseSpec = options.caseSpec ?? {}
  const events = options.events ?? []
  const answerText = options.answerText ?? ''
  const finalMarkdown = options.runDir && fs.existsSync(path.join(options.runDir, 'deliverables/FINAL.md'))
    ? fs.readFileSync(path.join(options.runDir, 'deliverables/FINAL.md'), 'utf8')
    : ''

  const explainCheck = extractExplainCheck(caseSpec)
  const explainResult = explainCheck
    ? evaluateExplainTheNumber(explainCheck, { answerText, finalMarkdown, events })
    : null

  const expectedSkills = extractExpectedSkills(caseSpec)
  const skillRead = expectedSkills.length > 0
    ? verifySkillReads(events, expectedSkills)
    : null

  const askPatternErrors = evaluateRequiredAskPatterns(caseSpec, events)

  const extraErrors: string[] = []
  if (explainResult && !explainResult.ok) extraErrors.push(...explainResult.errors)
  if (skillRead && !skillRead.ok) {
    extraErrors.push(`missing expected skill read(s): ${skillRead.missingSkills.join(', ')}`)
  }
  if (askPatternErrors.length > 0) extraErrors.push(...askPatternErrors)

  if (extraErrors.length === 0) {
    return { ...base, explainResult, skillRead }
  }

  let failureClass = base.failureClass
  if (failureClass === 'none') {
    if (skillRead && !skillRead.ok) failureClass = 'missing-skill-read'
    else if (explainResult && !explainResult.ok) failureClass = 'explain-incomplete'
    else if (askPatternErrors.length > 0) failureClass = 'spec-violation'
  }

  return {
    ...base,
    passed: false,
    finalScore: 0,
    firstAttemptPass: false,
    finalPass: false,
    specErrors: [...base.specErrors, ...extraErrors],
    failureClass,
    explainResult,
    skillRead,
  }
}
