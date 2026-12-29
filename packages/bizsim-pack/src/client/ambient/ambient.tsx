import { useEffect, useRef, useState, type ReactElement } from 'react'
import { BizSimMark } from '../contract/brand.tsx'
import { caseQuestion } from '../contract/cases.ts'
import { DshButton, DshMenuSurface, DshStateDot, DshTag, shouldFlipPopover, usePopoverDismiss } from '../contract/dsh-primitives.tsx'
import { openCockpitTab, toneForReadiness, toneForRecommendation } from '../contract/format.ts'
import { LiveStepStrip } from '../contract/primitives.tsx'
import {
  cwdKey,
  hasAutoOpenedSession,
  onStoreReset,
  tryAutoOpenCockpitTab,
  useConnectionConnected,
  useDecisionViewActive,
  usePassiveProjection,
  useProjection,
  useSessionUserQuestions,
} from '../contract/store.ts'
import { text, tr, trParams } from '../contract/style.ts'
import {
  type OpenDocumentFn,
  type ProjectionData,
  type ProjectionViewState,
  type ResumePendingCaseFn,
  type SessionSummary,
  type SessionsSnapshot,
  type SidebarRightService,
  type TagTone,
  type Translator,
} from '../contract/types.ts'
import { deriveStageSpine } from '../contract/stage-spine.ts'
import { deriveCaseViewModel } from '../contract/view-model.ts'
import { isResumedSession } from '../contract/viewer-lock.ts'

let latestTurnBySession: Record<string, number> = {}
let turnListenersBySession: Record<string, (() => void)[]> = {}

export function resetAmbientState(): void {
  latestTurnBySession = {}
  turnListenersBySession = {}
}

function subscribeTurnUpdate(sid: string, fn: () => void): () => void {
  if (!sid) return () => {}
  const list = (turnListenersBySession[sid] ??= [])
  list.push(fn)
  return () => {
    if (!turnListenersBySession[sid]) return
    turnListenersBySession[sid] = turnListenersBySession[sid].filter(item => item !== fn)
  }
}

function caseHeadline(t: Translator, p: ProjectionData | null | undefined, fallback: string): string {
  if (p?.run) return caseQuestion(t, p.run.question)
  return fallback
}

onStoreReset(resetAmbientState)

function isBizSimView(
  view: ProjectionViewState,
  props: { sessionId?: string | undefined; cwd?: string | undefined },
): boolean {
  if (!props.sessionId && !props.cwd) return false
  if (view.failure && (view.failure.code === 'no-run' || view.failure.code === 'no-case' || view.failure.code === 'run-set-as-workspace')) {
    return false
  }
  const p = view.data
  return Boolean(p?.run && !p.error)
}

function useSessionAmbientView(props: {
  sessionId?: string | undefined
  cwd?: string | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
}): ProjectionViewState {
  const cwd = props.useSessions
    ? props.useSessions((state) => {
      const session = state.byId && props.sessionId ? state.byId[props.sessionId] : undefined
      return session?.cwd
    })
    : undefined
  return useProjection(cwdKey(props, cwd))
}

function callSummaryTag(t: Translator, p: ProjectionData): { label: string; tone: TagTone } {
  const vm = deriveCaseViewModel({ projection: p })
  if (vm.recommendation) {
    return {
      label: tr(t, `recommendation.${vm.recommendation}`, vm.recommendation),
      tone: toneForRecommendation(vm.recommendation),
    }
  }
  return {
    label: tr(t, `readiness.${vm.readinessState}`, vm.readinessState),
    tone: toneForReadiness(vm.readinessState),
  }
}

function activeDotState(p: ProjectionData): string {
  if (p.ask?.hitl?.type === 'blocked') return 'blocked'
  if (p.ask?.hitl?.type) return 'rework'
  const state = p.readiness?.state
  return state === 'ready' || state === 'ready_with_gaps' ? 'done' : 'active'
}

function useOneShotAutoOpen(
  sessionId: string | undefined,
  view: ProjectionViewState,
  sidebarRight: SidebarRightService | undefined,
): void {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const mounted = sidebarRight?.mounted
    if (!mounted || typeof mounted.subscribe !== 'function') return undefined
    return mounted.subscribe(() => { setTick(v => v + 1) })
  }, [sidebarRight])

  useEffect(() => {
    if (!sessionId || hasAutoOpenedSession(sessionId)) return undefined
    const mounted = sidebarRight?.mounted
    if (!mounted || typeof mounted.getSnapshot !== 'function') return undefined
    if (mounted.getSnapshot() !== sessionId) return undefined
    if (!deriveCaseViewModel({ view, projection: view.data }).shouldAutoOpen) return undefined
    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return undefined
    if (typeof setTimeout !== 'function') return undefined
    const delays = [20, 60, 150, 350, 700]
    let idx = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    let cancelled = false
    const retry = (): void => {
      if (cancelled || hasAutoOpenedSession(sessionId) || mounted.getSnapshot?.() !== sessionId) return
      if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return
      const nextDelay = delays[idx]
      if (nextDelay !== undefined) {
        idx += 1
        timer = setTimeout(retry, nextDelay)
      }
    }
    const firstDelay = delays[idx]
    if (firstDelay !== undefined) {
      idx += 1
      timer = setTimeout(retry, firstDelay)
    }
    return () => {
      cancelled = true
      if (timer !== null) clearTimeout(timer)
    }
  }, [sessionId, view, sidebarRight, tick])
}

export function SessionHeaderChip(props: {
  t?: Translator | undefined
  sessionId?: string | undefined
  cwd?: string | undefined
  sidebarRight?: SidebarRightService | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
}): ReactElement | null {
  const t: Translator = props.t ?? (key => key)
  const view = useSessionAmbientView(props)
  const wsConnected = useConnectionConnected()
  const userQuestions = useSessionUserQuestions(props.sessionId)
  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight)
  const [menuOpen, setMenuOpen] = useState(false)
  const [alignStart, setAlignStart] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  usePopoverDismiss(menuOpen, () => { setMenuOpen(false) }, containerRef, triggerRef)
  const shouldFlipPopoverStart = (): boolean => shouldFlipPopover(containerRef.current, '.bsim-header-popover', 188, 'start')
  useEffect(() => {
    if (!menuOpen) return
    setAlignStart(shouldFlipPopoverStart())
  }, [menuOpen])
  if (!isBizSimView(view, props) || !view.data) return null
  const p = view.data
  const vm = deriveCaseViewModel({ view, projection: p, wsConnected, userQuestions })
  const faultLabel = vm.situation.faultKey ? tr(t, vm.situation.faultKey) : null
  const summary = faultLabel
    ? { label: faultLabel, tone: vm.situation.tone }
    : callSummaryTag(t, p)
  const openSection = (section: string): void => {
    setMenuOpen(false)
    openCockpitTab(props.sidebarRight, section, props.sessionId)
  }
  return (
    <div className="bsim-header-chip" ref={containerRef}>
      <DshButton
        variant="ghost"
        size="sm"
        className="bsim-header-trigger"
        buttonRef={triggerRef}
        aria-expanded={menuOpen}
        onClick={() => {
          if (!menuOpen) setAlignStart(shouldFlipPopoverStart())
          setMenuOpen(prev => !prev)
        }}
      >
        <DshStateDot state={activeDotState(p)} size={7} />
        <span>{tr(t, 'tab.title')}</span>
        <DshTag tone={summary.tone}>{summary.label}</DshTag>
      </DshButton>
      {menuOpen
        ? (
          <DshMenuSurface className={`bsim-header-popover${alignStart ? ' bsim-header-popover--start' : ''}`}>
            <div className="bsim-popover-meta" title={text(p.run?.id, '')}>{caseHeadline(t, p, '')}</div>
            <DshButton variant="ghost" size="sm" onClick={() => { openSection('brief') }}>{tr(t, 'ambient.openBrief')}</DshButton>
            <DshButton variant="ghost" size="sm" onClick={() => { openSection('process') }}>{tr(t, 'ambient.openProcess')}</DshButton>
            <DshButton variant="ghost" size="sm" onClick={() => { openSection('settings') }}>{tr(t, 'ambient.openSettings')}</DshButton>
          </DshMenuSurface>
        )
        : null}
    </div>
  )
}

export function CaseProgressDock(props: {
  t?: Translator | undefined
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  cwd?: string | undefined
  sidebarRight?: SidebarRightService | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  onNewSimulation?: (() => void) | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
}): ReactElement | null {
  const t: Translator = props.t ?? (key => key)
  const hookSession = typeof props.useSessions === 'function'
    ? props.useSessions(state => (state.byId && props.sessionId ? state.byId[props.sessionId] : undefined))
    : undefined
  const cwd = hookSession ? hookSession.cwd : (props.session?.cwd ?? props.cwd)
  const view = useProjection(cwdKey(props, cwd))
  const wsConnected = useConnectionConnected()
  const userQuestions = useSessionUserQuestions(props.sessionId)
  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight)
  const decisionActive = useDecisionViewActive(props.sessionId)
  const [collapsed, setCollapsed] = useState(false)
  if (decisionActive || !isBizSimView(view, props) || !view.data) return null
  const p = view.data
  const vm = deriveCaseViewModel({
    view,
    projection: p,
    session: props.session ?? hookSession,
    isResumed: isResumedSession(props.sessionId),
    cwd,
    wsConnected,
    userQuestions,
    onResumePendingCase: props.onResumePendingCase,
  })
  if (vm.capabilities.readonly) {
    const resumableHitl = vm.capabilities.canResumePendingHitl
    const pendingHitlLabel = resumableHitl && vm.pendingHitl?.type
      ? tr(t, `hitl.${vm.pendingHitl.type}`, vm.pendingHitl.type)
      : null
    const resumeHitl = vm.pendingHitl?.type
      ? {
        type: vm.pendingHitl.type,
        question: vm.pendingHitl.question || vm.pendingAsk?.question || vm.ask.question || '',
      }
      : null
    return (
      <div className="bsim-dock bsim-dock--readonly" data-bsim-surface="progress-dock">
        <div className="bsim-dock-head">
          <span className="bsim-dock-title bsim-dock-title--nowrap">
            <BizSimMark size={14} />
            <DshTag tone="neutral">{tr(t, 'ambient.readonlyTag')}</DshTag>
            {pendingHitlLabel ? <DshTag tone="warn">{pendingHitlLabel}</DshTag> : null}
            <strong className="bsim-dock-question" title={text(p.run?.id, '')}>
              {caseHeadline(t, p, tr(t, 'tab.title'))}
            </strong>
          </span>
          <div className="bsim-dock-actions">
            {vm.canResumeInChat && resumeHitl
              ? (
                <DshButton
                  variant="primary"
                  size="sm"
                  onClick={() => { void props.onResumePendingCase?.(vm.runPath, resumeHitl) }}
                >
                  {tr(t, 'viewer.resumePendingInChat')}
                </DshButton>
              )
              : (props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
                ? (
                  <DshButton
                    variant="ghost"
                    size="sm"
                    onClick={() => { openCockpitTab(props.sidebarRight, 'brief', props.sessionId) }}
                  >
                    {tr(t, 'ambient.openBrief')}
                  </DshButton>
                )
                : null)}
            {typeof props.onNewSimulation === 'function'
              ? (
                <DshButton
                  variant={vm.canResumeInChat ? 'ghost' : 'primary'}
                  size="sm"
                  onClick={() => { props.onNewSimulation?.() }}
                >
                  {tr(t, 'ambient.startNewSim')}
                </DshButton>
              )
              : null}
          </div>
        </div>
        <div className="bsim-note" style={{ margin: 0 }}>
          {tr(t, resumableHitl ? 'ambient.readonlyPendingHint' : 'ambient.readonlyHint')}
        </div>
      </div>
    )
  }

  const spine = deriveStageSpine(p)
  const steps = spine.steps.filter(step => step.state !== 'n/a')
  const summary = callSummaryTag(t, p)
  const hitl = p.ask?.hitl?.type
    ? trParams(t, 'ambient.needYou', { label: tr(t, `hitl.${p.ask.hitl.type}`, p.ask.hitl.type) })
    : spine.need === 'you' ? tr(t, 'ambient.needYouAny') : null
  return (
    <div className="bsim-dock" data-bsim-surface="progress-dock">
      <div className="bsim-dock-head">
        <span className="bsim-dock-title">
          <BizSimMark size={14} />
          <strong className="bsim-dock-question" title={text(p.run?.id, '')}>
            {caseHeadline(t, p, tr(t, 'tab.title'))}
          </strong>
          <DshTag tone={summary.tone}>{summary.label}</DshTag>
          {vm.situation.faultKey ? <DshTag tone={vm.situation.tone}>{tr(t, vm.situation.faultKey)}</DshTag> : null}
          {hitl ? <DshTag tone="warn">{hitl}</DshTag> : null}
          {!hitl && spine.need === 'running' ? <DshTag tone="neutral">{tr(t, 'ambient.needNone')}</DshTag> : null}
          {spine.need === 'stopped' ? <DshTag tone="neutral">{tr(t, 'ambient.needStopped')}</DshTag> : null}
        </span>
        <div className="bsim-dock-actions">
          {props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
            ? (
              <DshButton
                variant="ghost"
                size="sm"
                onClick={() => { openCockpitTab(props.sidebarRight, 'brief', props.sessionId) }}
              >
                {tr(t, 'ambient.openBrief')}
              </DshButton>
            )
            : null}
          <DshButton
            variant="ghost"
            size="sm"
            aria-expanded={!collapsed}
            onClick={() => { setCollapsed(prev => !prev) }}
          >
            {tr(t, collapsed ? 'ambient.expand' : 'ambient.collapse')}
          </DshButton>
        </div>
      </div>
      {!collapsed ? <LiveStepStrip t={t} steps={steps} className="bsim-dock-steps" /> : null}
    </div>
  )
}

export function SessionRowMark(props: { t?: Translator | undefined; sessionId?: string | undefined }): ReactElement | null {
  const t: Translator = props.t ?? (key => key)
  const cached = usePassiveProjection(props.sessionId)
  if (!cached || cached.noCase || !cached.data?.run) return null
  return (
    <span
      className="bsim-row-mark"
      title={text(cached.data.run.id, tr(t, 'tab.title'))}
      aria-label={tr(t, 'tab.title')}
    >
      <BizSimMark size={13} />
    </span>
  )
}

export function SessionRowHover(props: { t?: Translator | undefined; sessionId?: string | undefined }): ReactElement | null {
  const t: Translator = props.t ?? (key => key)
  const cached = usePassiveProjection(props.sessionId)
  if (!cached || cached.noCase || !cached.data?.run) return null
  const summary = callSummaryTag(t, cached.data)
  const runId = text(cached.data.run.id, '')
  return (
    <div className="bsim-row-hover">
      <span className="bsim-note bsim-row-hover-title" title={runId || undefined} style={{ margin: 0 }}>
        {caseHeadline(t, cached.data, tr(t, 'tab.title'))}
      </span>
      <DshTag tone={summary.tone}>{summary.label}</DshTag>
    </div>
  )
}

export function DeliverableTurnCard(props: {
  t?: Translator | undefined
  sessionId?: string | undefined
  cwd?: string | undefined
  seq?: number | undefined
  turn?: number | undefined
  sidebarRight?: SidebarRightService | undefined
  openDocument?: OpenDocumentFn | undefined
  openFile?: ((path: string) => void) | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
}): ReactElement | null {
  const t: Translator = props.t ?? (key => key)
  const view = useSessionAmbientView(props)
  const sid = props.sessionId || ''
  const seq = typeof props.seq === 'number' ? props.seq : (typeof props.turn === 'number' ? props.turn : 0)
  const [, setTick] = useState(0)
  useEffect(() => {
    if (sid && seq > (latestTurnBySession[sid] ?? 0)) {
      latestTurnBySession[sid] = seq
      const listeners = (turnListenersBySession[sid] ?? []).slice()
      listeners.forEach((fn) => { fn() })
    }
    return subscribeTurnUpdate(sid, () => { setTick(v => v + 1) })
  }, [sid, seq])
  if (!isBizSimView(view, props) || !view.data) return null
  if (sid && seq < (latestTurnBySession[sid] ?? 0)) return null
  const p = view.data
  const ready = p.readiness && (p.readiness.state === 'ready' || p.readiness.state === 'ready_with_gaps')
  if (!ready && !p.final?.exists) return null
  const summary = callSummaryTag(t, p)
  return (
    <div className="bsim-turn-card">
      <div className="bsim-turn-meta">
        <BizSimMark size={14} />
        <strong title={text(p.run?.id, '')}>{`${tr(t, 'ambient.deliverable')} · ${caseHeadline(t, p, '')}`}</strong>
        <DshTag tone={summary.tone}>{summary.label}</DshTag>
      </div>
      <div className="bsim-dock-actions">
        {props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
          ? (
            <DshButton
              variant="ghost"
              size="sm"
              onClick={() => { openCockpitTab(props.sidebarRight, 'brief', props.sessionId) }}
            >
              {tr(t, 'ambient.openBrief')}
            </DshButton>
          )
          : null}
        {p.final?.exists
          ? (
            <DshButton
              variant="primary"
              size="sm"
              className="bsim-turn-card-final"
              onClick={() => {
                if (typeof props.openDocument === 'function' && p.run?.path && props.sessionId) {
                  if (props.openDocument(props.sessionId, p.run.path, 'deliverables/FINAL.md')) return
                }
                if (typeof props.openFile === 'function' && p.run?.path) {
                  props.openFile(`${p.run.path}/deliverables/FINAL.md`)
                }
              }}
            >
              {tr(t, 'doc.previewFinal')}
            </DshButton>
          )
          : null}
      </div>
    </div>
  )
}
