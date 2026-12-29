import path from 'node:path'
import { initRun, validateRunMdQuestion, type InitRunOptions } from '../lib/init.ts'
import { resolveDeliveryLanguage, resolveWorkspaceSimulationMethod } from '../lib/run-settings.ts'
import { isDshDefaultWorkspace } from '../host/default-workspace.ts'
import { assertWorkspace } from '../lib/workspace.ts'
import { packRoot } from '../lib/paths.ts'
import { readState } from '../lib/state.ts'
import { asText, codedError } from '../lib/value.ts'
import {
  assertCaseSlug,
  assertRunType,
  defaultCaseSlug,
  ensureRunsDir,
  runWithNewCaseReservation,
} from '../lib/case-create.ts'

/** A manager-supplied BP stays small enough to read and quote. */
export const MAX_BP_BYTES = 1024 * 1024

/** Initializer callback used by `createCase` (injectable for tests). */
export type InitRunFn = (options: InitRunOptions) => unknown

/** Manager inputs accepted by `createCase`. */
export interface CreateCaseOptions {
  readonly question?: unknown
  readonly slug?: unknown
  readonly bpText?: unknown
  readonly runType?: unknown
  readonly simulationMethod?: unknown
  readonly language?: unknown
  readonly workspace?: unknown
  readonly home?: unknown
}

/** Optional test dependency injection hooks for `createCase`. */
export interface CreateCaseDeps {
  readonly initRun?: InitRunFn | undefined
}

/** Created case descriptor returned by `createCase`. */
export interface CreateCaseResult {
  readonly casePath: string
  readonly runId: string
  readonly slug: string
}

/**
 * Create one case from manager input and initialize it through `initRun`.
 * Host-only: the client never writes the case. On any failure the partially
 * created directory and the temporary BP are removed.
 */
export function createCase(
  {
    question,
    slug,
    bpText,
    runType = 'decision_review',
    simulationMethod,
    language,
    workspace = null,
    home,
  }: CreateCaseOptions = {},
  deps: CreateCaseDeps = {},
): CreateCaseResult {
  const initRunFn = deps.initRun ?? initRun
  // The question's shape is validated before `ensureRunsDir` writes anything:
  // a refused create leaves a fresh workspace unchanged (the CLI does the same
  // pre-validation for `bsim init`).
  if (typeof question !== 'string' || question.trim() === '' || /[\r\n]/.test(question)) {
    throw new Error('question must be a non-empty single line')
  }
  if (typeof bpText !== 'string' || bpText.trim() === '') {
    throw new Error('missing BP text')
  }
  if (Buffer.byteLength(bpText, 'utf8') > MAX_BP_BYTES) {
    throw new Error(`BP is larger than ${MAX_BP_BYTES} bytes`)
  }
  const normalizedRunType = typeof runType === 'string' ? runType : asText(runType, 'null')
  assertRunType(normalizedRunType)
  const finalSlug = slug === undefined || slug === null || asText(slug).trim() === ''
    ? defaultCaseSlug()
    : asText(slug).trim()
  assertCaseSlug(finalSlug)
  validateRunMdQuestion(question, normalizedRunType)
  if (typeof workspace !== 'string' || workspace.trim() === '') {
    throw codedError('workspace-required', 'workspace is required; pass the user project directory')
  }
  const trimmedWorkspace = workspace.trim()
  if (!path.isAbsolute(trimmedWorkspace)) {
    throw codedError('workspace-not-absolute', 'workspace must be an absolute path')
  }
  const explicitHome = typeof home === 'string' && home.trim() !== '' ? home.trim() : ''
  const rawHome = explicitHome || (process.env.DSH_HOME || process.env.BSIM_HOME || '').trim()
  const resolvedHome = rawHome === '' ? undefined : path.resolve(rawHome)
  if (isDshDefaultWorkspace(trimmedWorkspace, resolvedHome)) {
    throw codedError(
      'dsh-default-workspace',
      'DSH default workspace does not store BizSim cases; switch to a BizSim workspace first',
    )
  }
  const resolved = assertWorkspace(path.resolve(trimmedWorkspace), {
    packRoot: packRoot(),
    home: resolvedHome,
  })
  // Same resolver as `bsim init`: an explicit value, then the interface locale
  // the cockpit recorded, then zh; no model-supplied guess.
  const explicitLanguage = language === undefined || language === null ? null : asText(language)
  const delivery = resolveDeliveryLanguage({ workspace: resolved, explicit: explicitLanguage })
  const explicitMethod = simulationMethod === undefined || simulationMethod === null ? null : asText(simulationMethod)
  const resolvedMethod = resolveWorkspaceSimulationMethod({ workspace: resolved, explicit: explicitMethod })
  const root = ensureRunsDir(resolved)
  const runDir = runWithNewCaseReservation(root, finalSlug, bpText, ({ runDir: reservedDir, bpPath }) => {
    initRunFn({
      runDir: reservedDir,
      bpPath,
      runType: normalizedRunType,
      simulationMethod: resolvedMethod.method,
      language: delivery.language,
      languageSource: delivery.source,
      question,
    })
  })
  const state = readState(runDir)
  return { casePath: runDir, runId: state.run_id, slug: finalSlug }
}
