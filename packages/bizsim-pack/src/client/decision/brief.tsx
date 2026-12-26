import { useEffect, useRef, useState, type ReactElement } from 'react'
import { POLL_MS } from '../contract/constants.ts'
import { unrefTimer } from '../contract/async-guard.ts'
import { reportClientWarn } from '../contract/diagnostics.ts'
import { DshButton, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../contract/dsh-primitives.tsx'
import { localeOf, nextStepLabel, projectionState, toneForReadiness, toneForRecommendation } from '../contract/format.ts'
import { briefNotReady, isUnreadableBrief, objectRows, renderCaseStatusOrNotReady } from './brief-not-ready.tsx'
import { CompatBreakerBanners, renderFullDossier } from './dossier-sections.tsx'
import {
  AskOptions,
  EvidenceFooter,
  Meter,
  Paragraph,
  Section,
  SurfaceHeader,
  Tag,
  ValidationConditions,
  missingCategoryKey,
} from '../contract/primitives.tsx'
import { CockpitShell } from '../contract/shell.tsx'
import { cwdKey, useConnectionConnected, useProjection, useSessionUserQuestions } from '../contract/store.ts'
import { useStudio } from '../contract/studio-store.ts'
import { fill, reliabilityText, reversibilityLabel, text, tr, trParams } from '../contract/style.ts'
import type {
  BriefPreviewRenderProps,
  CaseWorkspaceGroupRow,
  DissentRow,
  HubSectionViewProps,
  ProjectionData,
  RedTeamRow,
  SessionSummary,
  TagTone,
  Translator,
} from '../contract/types.ts'
import { deriveCaseViewModel, type CaseViewModel } from '../contract/view-model.ts'
import { isResumedSession } from '../contract/viewer-lock.ts'
import { decodeCasesResponse } from '../contract/wire.ts'
import { EvidenceCoverageBar } from './charts.tsx'

export { briefNotReady }

export interface BriefProps extends HubSectionViewProps {
  session?: SessionSummary | undefined
  readonly?: boolean | undefined
}

function pulseMissingKeys(p: ProjectionData): string[] {
  const seen: Record<string, boolean> = {}
  const keys: string[] = []
  for (const item of p.missing ?? []) {
    const key = missingCategoryKey(item.field)
    if (!seen[key]) {
      seen[key] = true
      keys.push(key)
    }
    if (keys.length >= 3) break
  }
  return keys.length > 0 ? keys : ['brief.missingOther']
}

function criticalOpenCountOf(vm: CaseViewModel): number {
  let count = 0
  for (const item of vm.conditions) {
    const sev = (item.severity ?? '').toLowerCase()
    const st = (item.status ?? '').toLowerCase()
    if (sev === 'critical' && (st === 'open' || st === 'unsatisfied' || st === 'pending')) {
      count += 1
    }
  }
  return count
}

function BriefPulse(props: {
  t: Translator
  p: ProjectionData
  vm: CaseViewModel
  cwd: string
  sessionId: string | null
  readonly?: boolean | undefined
  openDocument?: BriefPreviewRenderProps['openDocument'] | undefined
  inputActions?: BriefPreviewRenderProps['inputActions'] | undefined
  openView?: BriefPreviewRenderProps['openView'] | undefined
  draftAck: { readonly filled: boolean; readonly onFilled: () => void }
}): ReactElement {
  const { t, p, vm, draftAck } = props
  const draftFilled = draftAck.filled
  const sit = vm.situation
  const call = p.brief?.call ?? {}
  const rec = vm.recommendation ? tr(t, `recommendation.${vm.recommendation}`, vm.recommendation) : null
  const conf = vm.confidence ? tr(t, `confidence.${vm.confidence}`, vm.confidence) : null
  const criticalCount = criticalOpenCountOf(vm)
  const pendingType = vm.pendingHitl?.type ?? ''
  const pulseHeadKey = vm.pendingHitl || sit.fault === 'blocked' ? 'brief.notReady' : 'brief.inProgress'
  const heroTone = call.recommendation ? ` bsim-hero--${call.recommendation.replace(/[^a-z_]/gi, '')}` : ''
  const ev = p.reliability?.evidence
  const evText = ev && (ev.state === 'ok' || ev.state === 'gaps') && typeof ev.total === 'number'
    ? trParams(t, 'brief.pulseFactsCount', { usable: (ev.usable ?? 0) + (ev.conditional ?? 0), total: ev.total })
    : tr(t, 'brief.pulseFactsUnknown')
  const panelSeats = p.reliability?.panel?.state === 'ok' && typeof p.reliability.panel.seats === 'number'
    ? trParams(t, 'brief.pulseFactsPanel', { seats: p.reliability.panel.seats })
    : null
  const val = p.reliability?.validation
  const hookTag = typeof val?.hooks_passed === 'number' && typeof val.hooks_total === 'number'
    ? trParams(t, 'brief.pulseCheckHooks', { passed: val.hooks_passed, total: val.hooks_total })
    : null

  return (
    <div className="bsim-doc" data-brief-mode="pulse">
      {vm.degraded ? <div className="bsim-state bsim-state--error" style={{ marginBottom: 8 }}>{tr(t, 'brief.degraded')}</div> : null}
      {!vm.degraded && vm.errors.gate.length
        ? (
          <div className="bsim-state bsim-state--error" style={{ marginBottom: 8 }}>
            {fill(tr(t, 'brief.gateErrors'), { files: gateFileNames(vm.errors.gate) })}
          </div>
        )
        : null}

      <div className="bsim-pulse-stages">
        <div className="bsim-pulse-stage" data-pulse-stage="facts">
          <div className="bsim-pulse-stage-head">
            <span className="bsim-pulse-stage-label">{tr(t, 'brief.pulseStageFacts')}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <Tag tone="neutral">{evText}</Tag>
            {panelSeats ? <Tag tone="neutral">{panelSeats}</Tag> : null}
          </div>
        </div>

        <div className="bsim-pulse-stage" data-pulse-stage="check">
          <div className="bsim-pulse-stage-head">
            <span className="bsim-pulse-stage-label">{tr(t, 'brief.pulseStageCheck')}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <Tag tone={sit.owner === 'human' ? 'warn' : 'info'}>{tr(t, `situation.stage.${sit.stage}`, sit.stage)}</Tag>
              <Tag tone={sit.owner === 'human' ? 'warn' : 'neutral'}>{tr(t, `situation.owner.${sit.owner}`, sit.owner)}</Tag>
              {hookTag ? <Tag tone="info">{hookTag}</Tag> : null}
              {sit.fault !== 'none'
                ? (
                  <Tag tone={sit.fault === 'corrupt' || sit.fault === 'blocked' ? 'danger' : 'warn'}>
                    {tr(t, `situation.fault.${sit.fault}`, sit.fault)}
                  </Tag>
                )
                : null}
              {criticalCount > 0
                ? <Tag tone="danger">{trParams(t, 'brief.pulseCriticalOpen', { count: String(criticalCount) })}</Tag>
                : null}
            </div>
          </div>

          {CompatBreakerBanners({
            t,
            syncStale: vm.syncStale,
            compat: p.pack_compat,
            breaker: p.breaker,
            runPath: p.run?.path ?? null,
            readonly: props.readonly,
          })}

          {vm.status === 'not_ready'
            ? (
              <div className="bsim-state">
                <div className="bsim-notready-head">
                  <strong>{tr(t, pulseHeadKey)}</strong>
                  {pendingType
                    ? <Tag tone="warn">{pendingType === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, `hitl.${pendingType}`, pendingType)}</Tag>
                    : null}
                </div>
                <p className="bsim-notready-lead">{tr(t, vm.pendingHitl ? 'brief.notReadyWaiting' : 'brief.notReadyLead')}</p>
                <ul className="bsim-notready-list">
                  {pulseMissingKeys(p).map(k => <li key={k}>{tr(t, k)}</li>)}
                </ul>
                {vm.pendingHitl && vm.ask.question
                  ? <p className="bsim-ask-question" style={{ marginTop: 6 }}>{vm.ask.question}</p>
                  : null}
                {vm.pendingHitl && vm.pendingAsk?.options?.length
                  ? <AskOptions t={t} ask={vm.pendingAsk} />
                  : null}
                {vm.canDraftInComposer && !vm.pendingHitl
                  ? (
                    <div className="bsim-notready-actions">
                      <DshButton
                        variant="primary"
                        size="sm"
                        disabled={!sit.canAct}
                        onClick={() => {
                          props.inputActions?.setDraft?.(tr(t, 'brief.notReadyDraft'))
                          if (typeof props.openView === 'function') props.openView('chat', '')
                          else draftAck.onFilled()
                        }}
                      >
                        {tr(t, 'brief.askInChat')}
                      </DshButton>
                      {draftFilled
                        ? <p className="bsim-note" role="status" style={{ margin: 0 }}>{tr(t, 'brief.draftReady')}</p>
                        : null}
                    </div>
                  )
                  : null}
              </div>
            )
            : (
              <section className={`bsim-hero${heroTone}`}>
                <div className="bsim-hero-meta">
                  {rec ? <Tag tone={toneForRecommendation(call.recommendation)}>{rec}</Tag> : null}
                  {conf
                    ? (
                      <span className="bsim-hero-confidence">
                        {conf}
                        <Meter level={call.confidence} label={conf} />
                      </span>
                    )
                    : null}
                </div>
                {hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
                  ? <DshMarkdown className="bsim-hero-reason" text={text(call.confidence_reason, '')} t={t} />
                  : <p className="bsim-hero-reason">{text(call.confidence_reason, '')}</p>}
                {vm.pendingHitl
                  ? (
                    <div className="bsim-hitl-cue" style={{ marginTop: 8 }}>
                      <Tag tone="warn">{pendingType === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, `hitl.${pendingType}`, pendingType)}</Tag>
                      {vm.ask.question ? <span className="bsim-note" style={{ margin: 0 }}>{vm.ask.question}</span> : null}
                    </div>
                  )
                  : null}
              </section>
            )}
        </div>

        <div className="bsim-pulse-stage" data-pulse-stage="next">
          <div className="bsim-pulse-stage-head">
            <span className="bsim-pulse-stage-label">{tr(t, 'brief.pulseStageNext')}</span>
          </div>
          <p className="bsim-next" style={{ marginTop: 0 }}>
            <strong>{`${tr(t, 'brief.next')}: `}</strong>
            {nextStepLabel(t, p)}
          </p>
          <p className="bsim-note bsim-note--muted" style={{ marginBottom: 4 }}>{tr(t, 'brief.pulseOpenDesk')}</p>
          <EvidenceFooter
            t={t}
            cwd={props.cwd}
            sessionId={props.sessionId}
            runPath={vm.runPath}
            finalExists={vm.finalExists}
            openDocument={props.openDocument}
            finalLabel={tr(t, 'brief.final')}
            steps={p.process?.steps}
          />
        </div>
      </div>
    </div>
  )
}

export function Brief(props: BriefProps): ReactElement {
  const t = props.t
  const sessionInfo = props.useSessions
    ? props.useSessions(state => (state.byId && props.sessionId ? state.byId[props.sessionId] : undefined))
    : undefined
  const cwd = sessionInfo?.cwd
  const key = cwdKey(props, cwd)
  const view = useProjection(key)
  const [localFilled, setLocalFilled] = useState(false)
  const draftAck = props.draftAck ?? { filled: localFilled, onFilled: () => { setLocalFilled(true) } }
  const noCase = projectionState(view).kind === 'no-case'
  const p = view.data
  const sessionObj = props.session ?? sessionInfo
  const wsConnected = useConnectionConnected()
  const isResumed = isResumedSession(props.sessionId)
  const hasTargetHint = isResumed || hasRunBoundTarget(sessionObj?.projectionValues?.workingDirectory, cwd)
  const { bindState, retryBind } = useAutoBindCase({
    sessionId: props.sessionId,
    cwd,
    noCase,
    wsConnected,
    hasTargetHint,
    reload: view.reload,
  })
  const userQuestions = useSessionUserQuestions(props.sessionId)
  const vm = deriveCaseViewModel({
    view,
    session: sessionObj,
    isResumed,
    cwd,
    missingWorkspace: !cwd && !props.sessionId,
    wsConnected,
    userQuestions,
    inputActions: props.inputActions,
    onResumePendingCase: props.onResumePendingCase,
  })
  const isHistoricalDossier = vm.capabilities.readonly || Boolean(props.readonly)
    || (Boolean(sessionObj?.blank) && !isResumed)
  const studioView = useStudio(isHistoricalDossier ? key : null)
  const level = p?.process?.level ? tr(t, `level.${p.process.level}`, p.process.level) : null
  const readiness = p?.readiness?.state
    ? { label: tr(t, `readiness.${p.readiness.state}`, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
    : null
  const guardOrStatus = renderCaseStatusOrNotReady({
    t,
    vm,
    projection: p,
    studio: isHistoricalDossier ? studioView.data : undefined,
    studioError: isHistoricalDossier && key ? studioView.error : null,
    cwd,
    sessionId: props.sessionId,
    locale: localeOf({ locale: props.locale }),
    mode: isHistoricalDossier ? 'preview' : undefined,
    readonly: isHistoricalDossier,
    wsConnected,
    userQuestions,
    stayInDesk: isHistoricalDossier,
    openDocument: props.openDocument,
    inputActions: isHistoricalDossier ? null : props.inputActions,
    openView: props.openView,
    draftAck,
    onResumePendingCase: props.onResumePendingCase,
  })
  const isGuardOrUnreadable = (vm.status !== 'ready' && vm.status !== 'not_ready') || isUnreadableBrief(p)
  let body: ReactElement
  if (bindState === 'failed' && noCase) {
    body = <BindFailedBanner t={t} onRetry={retryBind} onOpenCases={props.onOpenCases} />
  } else if (isGuardOrUnreadable && guardOrStatus) {
    body = guardOrStatus
  } else if (isHistoricalDossier) {
    body = (
      <div data-brief-mode="dossier">
        {vm.status === 'not_ready' && guardOrStatus
          ? guardOrStatus
          : renderFullDossier({
            t,
            p: p ?? {},
            syncStale: vm.syncStale,
            studio: studioView.data,
            studioError: key ? studioView.error : null,
            cwd: cwd ?? '',
            sessionId: props.sessionId ?? null,
            locale: localeOf({ locale: props.locale }),
            mode: 'preview',
            readonly: true,
            wsConnected,
            userQuestions,
            openDocument: props.openDocument,
            onResumePendingCase: props.onResumePendingCase,
          })}
      </div>
    )
  } else {
    body = BriefPulse({
      t,
      p: p ?? {},
      vm,
      cwd: cwd ?? '',
      sessionId: props.sessionId ?? null,
      readonly: props.readonly,
      openDocument: props.openDocument,
      inputActions: props.inputActions,
      openView: props.openView,
      draftAck,
    })
  }
  if (props.embedded) {
    return <div className="bsim-embedded" data-bind-state={bindState}>{body}</div>
  }
  const caseId = p?.run?.id ?? null
  return (
    <CockpitShell
      kind="cockpit"
      header={(
        <SurfaceHeader
          t={t}
          title={tr(t, 'brief.title')}
          level={[level, caseId].filter(Boolean).join(' · ') || null}
          readiness={readiness}
          asOf={p?.run?.as_of ?? null}
          locale={props.locale}
        />
      )}
    >
      {body}
    </CockpitShell>
  )
}

/** Auto-bind state for a session whose projection is currently `no-case`. */
export type BindState = 'idle' | 'binding' | 'bound' | 'failed'

const MAX_BIND_ATTEMPTS = 3

function hasRunBoundTarget(workingDirectory?: string, cwd?: string): boolean {
  return typeof workingDirectory === 'string'
    && workingDirectory !== ''
    && Boolean(cwd)
    && workingDirectory !== cwd
}

function findMatchedRunPath(rows: readonly CaseWorkspaceGroupRow[], props: { sessionId?: string | undefined }): string | null {
  let matchPath: string | null = null
  for (const ws of rows) {
    for (const run of ws.runs ?? []) {
      if (run.isRun && run.sessionId === props.sessionId) {
        matchPath = run.path
        break
      }
    }
    if (matchPath) break
  }
  return matchPath
}

function BindFailedBanner(props: {
  t: Translator
  onRetry: () => void
  onOpenCases?: (() => void) | undefined
}): ReactElement {
  const { t } = props
  return (
    <div
      className="bsim-state bsim-bind-recovery"
      role="status"
      data-bind-state="failed"
      style={{
        borderColor: 'var(--dsw-alias-state-warn-primary)',
        background: 'var(--dsw-alias-state-warn-tertiary)',
        color: 'var(--dsw-alias-label-primary)',
      }}
    >
      <div className="bsim-notready-head">
        <strong>{tr(t, 'brief.bindFailed.title')}</strong>
      </div>
      <p className="bsim-notready-lead" style={{ marginBottom: 8 }}>{tr(t, 'brief.bindFailed.body')}</p>
      <div className="bsim-notready-actions" style={{ marginBottom: 0 }}>
        <DshButton variant="primary" size="sm" onClick={props.onRetry}>
          {tr(t, 'brief.bindFailed.relink')}
        </DshButton>
        <DshButton
          variant="ghost"
          size="sm"
          disabled={typeof props.onOpenCases !== 'function'}
          onClick={() => { props.onOpenCases?.() }}
        >
          {tr(t, 'brief.bindFailed.openCases')}
        </DshButton>
      </div>
    </div>
  )
}

function useAutoBindCase(props: {
  sessionId?: string | undefined
  cwd?: string | undefined
  noCase: boolean
  wsConnected: boolean
  hasTargetHint: boolean
  reload: (() => void) | undefined
}): { bindState: BindState; retryBind: () => void } {
  const { cwd, noCase, wsConnected, hasTargetHint, reload } = props
  const bindRef = useRef<{ token: string; settled: boolean } | null>(null)
  const attemptsRef = useRef({ scope: '', count: 0, matched: false })
  const [bindRetry, setBindRetry] = useState(0)
  const [bindState, setBindState] = useState<BindState>(noCase ? 'idle' : 'bound')
  const prevWsConnectedRef = useRef(wsConnected)
  const reloadRef = useRef(reload)
  reloadRef.current = reload

  const retryBind = (): void => {
    const scope = `${props.sessionId ?? ''}|${cwd ?? ''}`
    bindRef.current = null
    attemptsRef.current = {
      scope,
      count: 0,
      matched: attemptsRef.current.scope === scope ? attemptsRef.current.matched : hasTargetHint,
    }
    setBindState('binding')
    setBindRetry(value => value + 1)
  }

  useEffect(() => {
    const scope = `${props.sessionId ?? ''}|${cwd ?? ''}`
    const reconnected = !prevWsConnectedRef.current && wsConnected
    prevWsConnectedRef.current = wsConnected
    if (attemptsRef.current.scope !== scope) {
      attemptsRef.current = { scope, count: 0, matched: hasTargetHint }
      bindRef.current = null
    } else if (hasTargetHint) {
      attemptsRef.current.matched = true
    }
    if (!noCase) {
      bindRef.current = null
      attemptsRef.current = { scope, count: 0, matched: hasTargetHint }
      setBindState('bound')
      if (reconnected) reloadRef.current?.()
      return undefined
    }
    if (reconnected) {
      bindRef.current = null
      attemptsRef.current.count = 0
    }
    if (!props.sessionId || !cwd) {
      setBindState('idle')
      return undefined
    }
    if (!wsConnected) return undefined
    if (!reconnected && attemptsRef.current.count >= MAX_BIND_ATTEMPTS) {
      setBindState('failed')
      return undefined
    }
    let alive = true
    let ownsToken: string | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    const handleFailure = (): void => {
      if (!alive || attemptsRef.current.scope !== scope) return
      attemptsRef.current.count += 1
      if (attemptsRef.current.count >= MAX_BIND_ATTEMPTS) {
        setBindState('failed')
        return
      }
      if (retryTimer !== null || typeof setTimeout !== 'function') return
      retryTimer = setTimeout(() => {
        retryTimer = null
        if (alive) setBindRetry(value => value + 1)
      }, POLL_MS)
      unrefTimer(retryTimer)
    }
    setBindState('binding')
    void fetch('bizsim/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths: [cwd] }),
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`cases HTTP ${response.status}`)
        return decodeCasesResponse(await response.json())
      })
      .then((data) => {
        if (!alive) return undefined
        const matchPath = findMatchedRunPath(data.cases ?? [], { sessionId: props.sessionId })
        if (!matchPath) {
          attemptsRef.current.matched = false
          attemptsRef.current.count = 0
          setBindState('idle')
          return undefined
        }
        attemptsRef.current.matched = true
        const token = `${props.sessionId ?? ''}|${matchPath}`
        if (bindRef.current?.token === token) {
          if (bindRef.current.settled) setBindState('bound')
          return undefined
        }
        bindRef.current = { token, settled: false }
        ownsToken = token
        return fetch('bizsim/session/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: props.sessionId, run: matchPath }),
          cache: 'no-store',
        }).then((response) => {
          if (!alive) return
          if (!response.ok) {
            if (bindRef.current?.token === token) bindRef.current = null
            ownsToken = null
            handleFailure()
            return
          }
          bindRef.current = { token, settled: true }
          ownsToken = null
          attemptsRef.current.count = 0
          setBindState('bound')
          reloadRef.current?.()
        }).catch((err: unknown) => {
          reportClientWarn('session auto-bind failed', err)
          if (!alive) return
          if (bindRef.current?.token === token) bindRef.current = null
          ownsToken = null
          handleFailure()
        })
      })
      .catch((err: unknown) => {
        reportClientWarn('case lookup for auto-bind failed', err)
        if (!alive) return
        if (attemptsRef.current.matched || hasTargetHint) handleFailure()
        else setBindState('idle')
      })
    return () => {
      alive = false
      if (ownsToken !== null && bindRef.current?.token === ownsToken && !bindRef.current.settled) {
        bindRef.current = null
      }
      if (retryTimer !== null) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
    }
  }, [props.sessionId, cwd, noCase, bindRetry, wsConnected, hasTargetHint])

  return { bindState, retryBind }
}

export type BriefDocumentProps = BriefPreviewRenderProps

/** The artifacts named by gate errors, unique and order-stable ("human/FEEDBACK.md"). */
export function gateFileNames(errors: readonly string[]): string {
  const names: string[] = []
  for (const line of errors) {
    const name = line.split(':')[0]?.trim() ?? ''
    if (!name || names.includes(name)) continue
    names.push(name)
  }
  return names.join(' · ')
}

export function briefDocument(props: BriefDocumentProps): ReactElement {
  const t = props.t
  const p = props.p
  const cwd = props.cwd
  const b = p.brief ?? {}
  const call = b.call ?? {}
  const crux = b.crux ?? []
  const vm = deriveCaseViewModel({
    projection: p,
    allowImplicitReadiness: true,
    readonly: props.readonly,
    onResumePendingCase: props.onResumePendingCase,
  })
  const ask = vm.ask
  const against = b.against ?? {}
  const gaps = b.gaps ?? []
  const degraded = vm.degraded
  const recommendation = vm.recommendation ? tr(t, `recommendation.${vm.recommendation}`, vm.recommendation) : null
  const confidence = vm.confidence ? tr(t, `confidence.${vm.confidence}`, vm.confidence) : null
  const counter: { label: string; body: string }[] = []
  for (const item of objectRows<DissentRow>(against.dissent).slice(0, 2)) {
    counter.push({
      label: `${tr(t, 'brief.againstDissent')} ${text(item.lens, '')}`,
      body: text(item.claim, '') + (item.what_would_resolve || item.resolved_by
        ? ` — ${tr(t, 'view.resolve', 'resolve')}: ${text(item.what_would_resolve, text(item.resolved_by, ''))}`
        : ''),
    })
  }
  if (counter.length === 0) {
    for (const item of objectRows<RedTeamRow>(against.red_team).slice(0, 2)) {
      counter.push({
        label: tr(t, 'brief.againstRedTeam'),
        body: text(item.failure_mode, '') + (item.kill_criterion ? ` — ${tr(t, 'view.trigger')}: ${text(item.kill_criterion, '')}` : ''),
      })
    }
  }
  const next = nextStepLabel(t, p)
  const heroTone = call.recommendation ? ` bsim-hero--${call.recommendation.replace(/[^a-z_]/gi, '')}` : ''
  const hitlType = p.ask?.hitl?.type ?? null
  const hitlFocus = hitlType === 'H1' || hitlType === 'H2' || hitlType === 'review_route'
    || hitlType === 'candidate_selection' || hitlType === 'candidate_disposition'
  const blocked = hitlType === 'blocked'
  const legacy = Boolean(p.legacy)
  const focusClass = hitlFocus || blocked ? 'bsim-section--highlight' : undefined
  return (
    <div className="bsim-doc">
      {degraded ? <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>{tr(t, 'brief.degraded')}</div> : null}
      {!degraded && vm.errors.gate.length
        ? (
          <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>
            {fill(tr(t, 'brief.gateErrors'), { files: gateFileNames(vm.errors.gate) })}
          </div>
        )
        : null}
      <section className={`bsim-hero${heroTone}`}>
        <div className="bsim-hero-meta">
          {recommendation ? <Tag tone={toneForRecommendation(call.recommendation)}>{recommendation}</Tag> : null}
          {confidence
            ? (
              <span className="bsim-hero-confidence">
                {confidence}
                <Meter level={call.confidence} label={confidence} />
              </span>
            )
            : null}
        </div>
        {hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
          ? <DshMarkdown className="bsim-hero-reason" text={text(call.confidence_reason, '')} t={t} />
          : <p className="bsim-hero-reason">{text(call.confidence_reason, '')}</p>}
        <div className="bsim-brief-meta-strip">
          {call.owner ? <span>{`${tr(t, 'view.owner')}: ${call.owner}`}</span> : null}
          {call.clock ? <span>{`${tr(t, 'view.clock')}: ${call.clock}`}</span> : null}
          {call.reversibility ? <span>{reversibilityLabel(t, call.reversibility)}</span> : null}
          {call.review_date ? <span>{`${tr(t, 'view.review')}: ${call.review_date}`}</span> : null}
        </div>
        {call.trigger ? <p className="bsim-note" style={{ marginTop: 2 }}>{`${tr(t, 'view.trigger')}: ${call.trigger}`}</p> : null}
        {p.reliability?.evidence ? <EvidenceCoverageBar t={t} evidence={p.reliability.evidence} compact /> : null}
        <p className="bsim-note bsim-reliability">
          <strong>{`${tr(t, 'process.reliability')}: `}</strong>
          {reliabilityText(t, p.reliability)}
        </p>
        <ValidationConditions t={t} conditions={vm.conditions} />
      </section>
      {crux.length
        ? (
          <Section title={tr(t, 'brief.crux')}>
            {crux.slice(0, 3).map((item, index) => {
              const status = item.status ? tr(t, `crux.${item.status}`, item.status) : null
              const cruxTone: TagTone = item.status === 'verified' ? 'success' : (item.status === 'rejected' ? 'danger' : 'neutral')
              return (
                <div key={index} className="bsim-crux">
                  <div className="bsim-crux-head">
                    <span className="bsim-crux-claim">{text(item.claim, '')}</span>
                    {status ? <Tag tone={cruxTone}>{status}</Tag> : null}
                  </div>
                  {item.why ? <p className="bsim-crux-why">{text(item.why, '')}</p> : null}
                  {item.falsifier ? <p className="bsim-note">{`${tr(t, 'brief.falsifier')}: ${text(item.falsifier, '')}`}</p> : null}
                </div>
              )
            })}
          </Section>
        )
        : null}
      <Section title={tr(t, 'brief.against')} className={focusClass}>
        {counter.length
          ? <div>{counter.map((item, index) => <Paragraph key={index} muted>{`${item.label}: ${item.body}`}</Paragraph>)}</div>
          : <Paragraph muted>{tr(t, 'brief.noAgainst')}</Paragraph>}
      </Section>
      <Section title={tr(t, 'brief.gaps')}>
        {gaps.length
          ? (
            <div>
              {gaps.slice(0, 3).map((item, index) => {
                const impact = text(item.impact, text(item.why, tr(t, 'view.notProvided')))
                return (
                  <Paragraph key={index} muted>
                    {`${text(item.gap, '')} — ${tr(t, 'brief.impact')}: ${impact}`
                      + (item.route ? ` · ${tr(t, 'view.route')}: ${text(item.route, '')}` : '')
                      + (item.owner ? ` · ${tr(t, 'brief.gapOwner')}: ${text(item.owner, '')}` : '')
                      + (item.due ? ` · ${tr(t, 'brief.gapDue')}: ${text(item.due, '')}` : '')}
                  </Paragraph>
                )
              })}
            </div>
          )
          : <Paragraph muted>{tr(t, 'brief.noGaps')}</Paragraph>}
      </Section>
      <Section title={tr(t, 'brief.ask')} className={focusClass}>
        {blocked
          ? (
            <div className="bsim-hitl-cue">
              <Tag tone="warn">{tr(t, 'hitl.blocked')}</Tag>
              <span className="bsim-note" style={{ margin: 0 }}>{text(p.ask?.hitl?.reason, '') || tr(t, 'brief.blockedNotice')}</span>
            </div>
          )
          : hitlFocus
            ? (
              <div className="bsim-hitl-cue">
                <Tag tone="warn">{tr(t, `hitl.${hitlType}`, hitlType)}</Tag>
                <span className="bsim-note" style={{ margin: 0 }}>{tr(t, 'brief.hitlFocus')}</span>
              </div>
            )
            : null}
        {legacy ? <p className="bsim-note">{tr(t, 'brief.legacyNotice')}</p> : null}
        <div className="bsim-ask">
          <p className="bsim-ask-question">{text(ask.question, '')}</p>
          {blocked || legacy
            ? null
            : <AskOptions t={t} ask={ask} footnote={props.readonly || ask.recorded ? null : tr(t, 'brief.answer')} />}
          {vm.canResumeInChat && vm.pendingHitl?.type
            ? (
              <div className="bsim-notready-actions">
                <DshButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    void props.onResumePendingCase?.(vm.runPath, {
                      type: vm.pendingHitl?.type ?? '',
                      question: vm.pendingHitl?.question || ask.question || '',
                    })
                  }}
                >
                  {tr(t, 'viewer.resumePendingInChat')}
                </DshButton>
              </div>
            )
            : (hitlType && !props.readonly
              ? (
                <div className="bsim-notready-actions bsim-hitl-return">
                  {typeof props.openView === 'function'
                    ? <DshButton variant="ghost" size="sm" onClick={() => { props.openView?.('chat', '') }}>{tr(t, 'brief.answerInChat')}</DshButton>
                    : <span className="bsim-note" style={{ margin: 0, fontWeight: 500 }}>{tr(t, 'brief.answerInChat')}</span>}
                </div>
              )
              : null)}
        </div>
      </Section>
      <p className="bsim-next">
        <strong>{`${tr(t, 'brief.next')}: `}</strong>
        {next}
      </p>
      <EvidenceFooter
        t={t}
        cwd={cwd}
        sessionId={props.sessionId}
        preferRunHref={props.preferRunHref}
        runPath={vm.runPath}
        finalExists={vm.finalExists}
        openDocument={props.openDocument}
        finalLabel={tr(t, 'brief.final')}
        steps={p.process?.steps}
      />
    </div>
  )
}
