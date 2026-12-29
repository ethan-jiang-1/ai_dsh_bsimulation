import { classifyRunStatus, isKnownRunStatus } from '../../shared/contracts.ts'
import type {
  ActionOwner,
  CaseLifecycleStage,
  CaseSituation,
  FaultKind,
  ProjectionData,
  TagTone,
  UserQuestionLiveState,
} from './types.ts'

export interface DeriveCaseSituationInput {
  readonly projection?: ProjectionData | null | undefined
  readonly wsConnected?: boolean | undefined
  readonly syncStale?: boolean | undefined
  readonly userQuestions?: UserQuestionLiveState | null | undefined
}

function isStoppedRoute(p: ProjectionData | null | undefined): boolean {
  const refusals = p?.process?.refusals ?? []
  return refusals.some(line => /review_route:\s*stop/i.test(line))
}

function statusClassOf(p: ProjectionData | null | undefined) {
  const status = p?.run?.status
  return isKnownRunStatus(status) ? classifyRunStatus(status) : null
}

function resolveStage(p: ProjectionData | null | undefined): CaseLifecycleStage {
  if (!p || p.code === 'no-run' || !p.run) return 'no_run'
  if (statusClassOf(p) === 'superseded') return 'closed'
  if (isStoppedRoute(p)) return 'stopped'
  if (p.publish?.published) return 'published'
  const phase = p.run.phase ?? 'intake'
  if (phase === 'closed') return 'closed'
  if (phase === 'validated') return p.ask?.recorded ? 'decided' : 'reviewed'
  if (phase === 'candidates') return 'candidate_review'
  if (phase === 'reviewed') {
    if (p.ask?.recorded) return 'decided'
    return p.ask?.hitl?.type === 'candidate_selection' ? 'candidate_review' : 'reviewed'
  }
  if (phase === 'simulated') return 'simulated'
  if (phase === 'basis') return 'basis_frozen'
  if (phase === 'framed') return 'framed'
  return 'intake'
}

function resolveFault(
  stage: CaseLifecycleStage,
  p: ProjectionData | null | undefined,
  wsConnected: boolean | undefined,
  syncStale: boolean | undefined,
  userQuestions: UserQuestionLiveState | null | undefined,
): FaultKind {
  if (
    (p?.readErrors && p.readErrors.length > 0)
    || p?.blockers?.some(b => b.kind === 'unreadable')
  ) {
    return 'corrupt'
  }
  if (wsConnected === false) return 'disconnected'
  if (syncStale === true) return 'sync_stale'
  if (p?.breaker?.active) return 'breaker_tripped'
  const compat = p?.pack_compat?.status
  if (compat === 'incompatible') return 'pack_drift'
  if (
    statusClassOf(p) === 'blocked'
    || p?.ask?.hitl?.type === 'blocked'
    || Boolean(p?.feedback_notes?.pendingBlock)
    || p?.blockers?.some(b => b.kind === 'blocked')
  ) {
    return 'blocked'
  }
  const isTerminal = stage === 'closed' || stage === 'published' || statusClassOf(p) === 'superseded'
  if (!isTerminal && compat === 'compatible_drift') return 'pack_drift'
  if (userQuestions?.timedOut) return 'pending_timeout'
  return 'none'
}

function resolveOwner(
  stage: CaseLifecycleStage,
  p: ProjectionData | null | undefined,
  fault: FaultKind,
): ActionOwner {
  if (stage === 'no_run' || stage === 'published' || stage === 'closed') return 'none'
  if (fault === 'blocked' || stage === 'stopped') return 'human'
  if (p?.ask?.hitl?.type || statusClassOf(p) === 'human_wait') return 'human'
  if (p?.ask?.recorded?.owner === 'operator') return 'operator'
  return 'agent'
}

function resolveQuestionSync(userQuestions: UserQuestionLiveState | null | undefined): {
  activeQuestionId: string | null
  activeCallId: string | null
  pendingQuestionState: CaseSituation['pendingQuestionState']
} {
  if (!userQuestions) {
    return { activeQuestionId: null, activeCallId: null, pendingQuestionState: 'none' }
  }
  if (userQuestions.timedOut) {
    return { activeQuestionId: null, activeCallId: null, pendingQuestionState: 'timed_out' }
  }
  const firstActive = userQuestions.active?.[0]
  if (firstActive) {
    const qid = firstActive.questions?.[0]?.id ?? null
    const state = firstActive.state === 'continued' ? 'continued' : 'open'
    return { activeQuestionId: qid, activeCallId: firstActive.callId ?? null, pendingQuestionState: state }
  }
  if (userQuestions.answered) {
    return { activeQuestionId: null, activeCallId: null, pendingQuestionState: 'answered' }
  }
  return { activeQuestionId: null, activeCallId: null, pendingQuestionState: 'none' }
}

function toneForSituation(stage: CaseLifecycleStage, fault: FaultKind, owner: ActionOwner): TagTone {
  if (fault === 'corrupt' || fault === 'disconnected' || fault === 'breaker_tripped') return 'danger'
  if (fault !== 'none') return 'warn'
  if (stage === 'published' || stage === 'closed') return 'success'
  if (owner === 'human') return 'warn'
  return 'neutral'
}

/**
 * Pure 3-axis situation engine over read-only projection, WebSocket freshness,
 * and live DSH `userQuestions` state.
 */
export function deriveCaseSituation(input: DeriveCaseSituationInput = {}): CaseSituation {
  const p = input.projection ?? null
  const stage = resolveStage(p)
  const fault = resolveFault(stage, p, input.wsConnected, input.syncStale, input.userQuestions)
  const owner = resolveOwner(stage, p, fault)
  const incompatible = p?.pack_compat?.status === 'incompatible'
  const canAct = fault !== 'disconnected' && fault !== 'sync_stale' && fault !== 'corrupt' && !incompatible
    && statusClassOf(p) !== 'superseded'
  const qSync = resolveQuestionSync(input.userQuestions)
  return {
    stage,
    owner,
    fault,
    canAct,
    tone: toneForSituation(stage, fault, owner),
    headlineKey: `situation.stage.${stage}`,
    detailKey: fault !== 'none' ? `situation.fault.${fault}` : `situation.owner.${owner}`,
    ownerKey: `situation.owner.${owner}`,
    faultKey: fault !== 'none' ? `situation.fault.${fault}` : null,
    activeQuestionId: qSync.activeQuestionId,
    activeCallId: qSync.activeCallId,
    pendingQuestionState: qSync.pendingQuestionState,
  }
}
