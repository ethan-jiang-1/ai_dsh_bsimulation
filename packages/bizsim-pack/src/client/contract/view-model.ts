import { askWithRecorded, hasResumablePendingHitl, projectionState } from './format.ts'
import { deriveCaseSituation } from './situation.ts'
import {
  asList,
  isArrayOf,
  type AskSpec,
  type CaseSituation,
  type HitlSpec,
  type InputActions,
  type ProcessDetail,
  type ProjectionData,
  type ProjectionViewState,
  type ResumePendingCaseFn,
  type SessionSummary,
  type StudioData,
  type UserQuestionLiveState,
  type ValidationCondition,
} from './types.ts'

export const SESSION_MODES = [
  'blank_intake',
  'live_case',
  'readonly_viewer',
  'readonly_resumable_hitl',
] as const

export type SessionMode = (typeof SESSION_MODES)[number]

export interface SessionCapabilities {
  readonly mode: SessionMode
  readonly readonly: boolean
  readonly lockComposer: boolean
  readonly canDraft: boolean
  readonly canResumePendingHitl: boolean
  readonly showIntakeStrip: boolean
}

const SESSION_CAPABILITY_MATRIX: Readonly<Record<SessionMode, SessionCapabilities>> = {
  blank_intake: Object.freeze({
    mode: 'blank_intake',
    readonly: false,
    lockComposer: false,
    canDraft: true,
    canResumePendingHitl: false,
    showIntakeStrip: true,
  }),
  live_case: Object.freeze({
    mode: 'live_case',
    readonly: false,
    lockComposer: false,
    canDraft: true,
    canResumePendingHitl: false,
    showIntakeStrip: false,
  }),
  readonly_viewer: Object.freeze({
    mode: 'readonly_viewer',
    readonly: true,
    lockComposer: true,
    canDraft: false,
    canResumePendingHitl: false,
    showIntakeStrip: false,
  }),
  readonly_resumable_hitl: Object.freeze({
    mode: 'readonly_resumable_hitl',
    readonly: true,
    lockComposer: true,
    canDraft: false,
    canResumePendingHitl: true,
    showIntakeStrip: false,
  }),
}

export function isRunBoundWorkingDir(workingDirectory?: string | null, cwd?: string | null): boolean {
  return typeof workingDirectory === 'string'
    && workingDirectory !== ''
    && Boolean(cwd)
    && workingDirectory !== cwd
}

export function deriveSessionMode(options?: {
  session?: SessionSummary | null | undefined
  isViewed?: boolean | undefined
  isResumed?: boolean | undefined
  workingDirectory?: string | undefined
  cwd?: string | undefined
  projection?: ProjectionData | null | undefined
  readonly?: boolean | undefined
} | null): SessionMode {
  const opts = options ?? {}
  const session = opts.session ?? null
  const wd = opts.workingDirectory !== undefined
    ? opts.workingDirectory
    : (session?.projectionValues?.workingDirectory ?? '')
  const cwd = opts.cwd !== undefined ? opts.cwd : (session?.cwd ?? '')
  const isBlank = session?.blank === true
  const projection = opts.projection ?? null
  const hasProjectionRun = Boolean(projection?.run)
  // A resume session (created by `resumePendingCaseInChat`) is blank and bound
  // to a run, exactly like a read-only viewer. The explicit resumed marker is
  // the only difference: it must stay editable or the resume flow dead-ends.
  const isResumed = opts.isResumed === true
  const isReadonly = opts.readonly
    || (isBlank && !isResumed && (opts.isViewed || isRunBoundWorkingDir(wd, cwd) || hasProjectionRun))
  if (isReadonly) {
    return hasResumablePendingHitl(projection) ? 'readonly_resumable_hitl' : 'readonly_viewer'
  }
  return isBlank && !isResumed ? 'blank_intake' : 'live_case'
}

export function sessionCapabilities(mode?: string | null): SessionCapabilities {
  if (mode && Object.prototype.hasOwnProperty.call(SESSION_CAPABILITY_MATRIX, mode)) {
    return SESSION_CAPABILITY_MATRIX[mode as SessionMode]
  }
  return SESSION_CAPABILITY_MATRIX.readonly_viewer
}

function normalizeErrors(list?: readonly string[] | null): string[] {
  return asList(list).filter(Boolean)
}

function resolveStatus(
  opts: { missingWorkspace?: boolean | undefined; view?: ProjectionViewState | null | undefined },
  viewState: ReturnType<typeof projectionState>,
  proj: ProjectionData | null,
  readinessState: string,
): 'no-workspace' | 'loading' | 'run-set' | 'no-case' | 'error' | 'future' | 'legacy' | 'not_ready' | 'ready' {
  if (opts.missingWorkspace) return 'no-workspace'
  if (opts.view?.loading && !proj) return 'loading'
  if (viewState.kind === 'run-set') return 'run-set'
  if (viewState.kind === 'no-case') return 'no-case'
  if (!proj) return 'error'
  if (proj.schema_compat === 'future') return 'future'
  if (proj.legacy) return 'legacy'
  if (!proj.readiness || readinessState === 'not_ready') return 'not_ready'
  return 'ready'
}

export interface CaseViewModel {
  mode: SessionMode
  capabilities: SessionCapabilities
  status: 'no-workspace' | 'loading' | 'run-set' | 'no-case' | 'error' | 'future' | 'legacy' | 'not_ready' | 'ready'
  viewKind: ReturnType<typeof projectionState>['kind']
  /** The projection failure's code when the status is `error` (BUG-777). */
  failureCode: string | null
  workspace: string | null
  readinessState: string
  legacy: boolean
  canShowRecommendation: boolean
  recommendation: string | null
  confidence: string | null
  pendingHitl: HitlSpec | null
  hasResumableHitl: boolean
  ask: AskSpec
  pendingAsk: AskSpec | null
  conditions: ValidationCondition[]
  errors: {
    projection: string[]
    /** Artifacts the projection could not read: the only class the read banner names. */
    read: string[]
    /** Content/gate complaints: a degraded view, but never "files failed to read". */
    gate: string[]
    process: string[]
    studio: string[]
    studioLoad: boolean
  }
  degraded: boolean
  runPath: string | null
  finalExists: boolean
  syncStale: boolean
  lastSuccessAt: number | null
  situation: CaseSituation
  canDraftInComposer: boolean
  canResumeInChat: boolean
  shouldAutoOpen: boolean
}

export function deriveCaseViewModel(options?: {
  view?: ProjectionViewState | null | undefined
  syncStale?: boolean | undefined
  p?: ProjectionData | null | undefined
  projection?: ProjectionData | null | undefined
  processDetail?: ProcessDetail | null | undefined
  d?: ProcessDetail | null | undefined
  studioDetail?: StudioData | null | undefined
  studio?: StudioData | null | undefined
  studioError?: string | null | undefined
  session?: SessionSummary | null | undefined
  isViewed?: boolean | undefined
  isResumed?: boolean | undefined
  workingDirectory?: string | undefined
  cwd?: string | undefined
  readonly?: boolean | undefined
  allowImplicitReadiness?: boolean | undefined
  missingWorkspace?: boolean | undefined
  wsConnected?: boolean | undefined
  userQuestions?: UserQuestionLiveState | null | undefined
  inputActions?: InputActions | null | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
} | null): CaseViewModel {
  const opts = options ?? {}
  const view = opts.view ?? null
  const proj = opts.p ?? opts.projection ?? view?.data ?? null
  const processDetail = opts.processDetail ?? opts.d ?? null
  const studioDetail = opts.studioDetail ?? opts.studio ?? null
  const viewState = view
    ? projectionState(view)
    : ({ kind: 'ready' as const, data: proj ?? {}, stale: false, lastSuccessAt: null })
  const readinessState = proj?.readiness?.state ?? 'not_ready'
  const status = resolveStatus(opts, viewState, proj, readinessState)
  // The failure's identity travels with the view model so the guard box can name
  // one failure differently from another (BUG-777).
  const failureCode = viewState.kind === 'error' ? viewState.code : null
  const mode = deriveSessionMode({
    session: opts.session,
    isViewed: opts.isViewed,
    isResumed: opts.isResumed,
    workingDirectory: opts.workingDirectory,
    cwd: opts.cwd,
    projection: proj,
    readonly: opts.readonly,
  })
  const capabilities = sessionCapabilities(mode)
  const legacy = Boolean(proj?.legacy)
  const hasReadiness = Boolean(proj?.readiness?.state)
  const isFutureSchema = proj?.schema_compat === 'future'
  const canShowRecommendation = Boolean(
    proj && !proj.legacy && (hasReadiness
      ? (readinessState === 'ready' || readinessState === 'ready_with_gaps')
      : Boolean(opts.allowImplicitReadiness)),
  )
  const call = proj?.brief?.call ?? null
  const recommendation = canShowRecommendation && !isFutureSchema && call?.recommendation ? call.recommendation : null
  const confidence = canShowRecommendation && !isFutureSchema && call?.confidence ? call.confidence : null
  const pendingHitl = proj?.ask?.hitl?.type ? proj.ask.hitl : null
  const hasResumableHitl = hasResumablePendingHitl(proj)
  const ask = askWithRecorded(proj?.brief ?? null, proj)
  const pendingAsk = pendingHitl && pendingHitl.type !== 'blocked' ? askWithRecorded(null, proj) : null
  const rawConditions = proj?.process && isArrayOf(proj.process.conditions) ? proj.process.conditions : []
  const conditions = rawConditions.filter(Boolean)
  const projErrors = normalizeErrors(proj?.errors)
  const readErrors = normalizeErrors(proj?.readErrors).filter(error => projErrors.includes(error))
  const gateErrors = projErrors.filter(error => !readErrors.includes(error))
  const procErrors = normalizeErrors(processDetail?.errors)
  const studioErrors = normalizeErrors(studioDetail?.errors)
  const ws = viewState.kind === 'run-set' ? viewState.workspace : null
  const syncStale = Boolean(view?.syncStale) || Boolean(opts.syncStale)
  const lastSuccessAt = view?.lastSuccessAt ?? null
  const situation = deriveCaseSituation({
    projection: proj,
    wsConnected: opts.wsConnected,
    syncStale,
    userQuestions: opts.userQuestions,
  })
  return {
    mode,
    capabilities,
    status,
    failureCode,
    viewKind: viewState.kind,
    workspace: ws,
    readinessState,
    legacy,
    canShowRecommendation: canShowRecommendation && !isFutureSchema,
    recommendation,
    confidence,
    pendingHitl,
    hasResumableHitl,
    ask,
    pendingAsk,
    conditions,
    errors: {
      projection: projErrors,
      read: readErrors,
      gate: gateErrors,
      process: procErrors,
      studio: studioErrors,
      studioLoad: Boolean(opts.studioError),
    },
    degraded: readErrors.length > 0,
    runPath: proj?.run?.path ?? null,
    finalExists: proj?.final?.exists === true,
    syncStale,
    lastSuccessAt,
    situation,
    canDraftInComposer: capabilities.canDraft && situation.canAct && typeof opts.inputActions?.setDraft === 'function',
    canResumeInChat: capabilities.canResumePendingHitl && situation.canAct && typeof opts.onResumePendingCase === 'function',
    shouldAutoOpen: Boolean(proj && !view?.failure && (readinessState === 'ready' || readinessState === 'ready_with_gaps' || pendingHitl)),
  }
}
