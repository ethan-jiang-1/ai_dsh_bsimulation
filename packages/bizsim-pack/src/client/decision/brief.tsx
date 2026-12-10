import { useEffect, useRef, useState, type ReactElement } from 'react'
import { POLL_MS } from '../contract/constants.ts'
import { unrefTimer } from '../contract/async-guard.ts'
import { DshButton, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../contract/dsh-primitives.tsx'
import { nextStepLabel, projectionState, toneForReadiness, toneForRecommendation } from '../contract/format.ts'
import { briefNotReady, objectRows, renderCaseStatusOrNotReady } from './brief-not-ready.tsx'
import {
  AskOptions,
  EvidenceFooter,
  Meter,
  Paragraph,
  Section,
  SurfaceHeader,
  Tag,
  ValidationConditions,
} from '../contract/primitives.tsx'
import { CockpitShell } from '../contract/shell.tsx'
import { cwdKey, useProjection } from '../contract/store.ts'
import { fill, reliabilityText, reversibilityLabel, text, tr } from '../contract/style.ts'
import type {
  BriefPreviewRenderProps,
  CaseWorkspaceGroupRow,
  DissentRow,
  HubSectionViewProps,
  RedTeamRow,
  SessionSummary,
  TagTone,
} from '../contract/types.ts'
import { deriveCaseViewModel } from '../contract/view-model.ts'
import { EvidenceCoverageBar } from './charts.tsx'

export { briefNotReady }

export interface BriefProps extends HubSectionViewProps {
  session?: SessionSummary | undefined
  onOpenDecision?: (() => void) | undefined
}

export function Brief(props: BriefProps): ReactElement {
  const t = props.t
  const sessionInfo = props.useSessions
    ? props.useSessions(state => (state.byId && props.sessionId ? state.byId[props.sessionId] : undefined))
    : undefined
  const cwd = sessionInfo?.cwd
  const key = cwdKey(props, cwd)
  const view = useProjection(key)
  const bindRef = useRef<string | null>(null)
  const bindAttemptsRef = useRef({ scope: '', count: 0 })
  const [bindRetry, setBindRetry] = useState(0)
  const reloadRef = useRef(view.reload)
  reloadRef.current = view.reload
  const noCase = projectionState(view).kind === 'no-case'

  useEffect(() => {
    const scope = `${props.sessionId ?? ''}|${cwd ?? ''}`
    if (!noCase) {
      bindRef.current = null
      bindAttemptsRef.current = { scope, count: 0 }
      return undefined
    }
    if (bindAttemptsRef.current.scope !== scope) {
      bindAttemptsRef.current = { scope, count: 0 }
    }
    if (!props.sessionId || !cwd) return undefined
    let alive = true
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleBindRetry = (): void => {
      if (!alive || retryTimer !== null || typeof setTimeout !== 'function') return
      if (bindAttemptsRef.current.scope !== scope || bindAttemptsRef.current.count >= 3) return
      bindAttemptsRef.current.count += 1
      retryTimer = setTimeout(() => {
        retryTimer = null
        if (alive) setBindRetry(value => value + 1)
      }, POLL_MS)
      unrefTimer(retryTimer)
    }
    void fetch('bizsim/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths: [cwd] }),
      cache: 'no-store',
    })
      .then(async response => (response.ok ? await response.json() as { cases?: CaseWorkspaceGroupRow[] } : null))
      .then((data) => {
        if (!alive || !data) return undefined
        const rows = data.cases ?? []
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
        if (!matchPath) return undefined
        const token = `${props.sessionId ?? ''}|${matchPath}`
        if (bindRef.current === token) return undefined
        bindRef.current = token
        return fetch('bizsim/session/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: props.sessionId, run: matchPath }),
          cache: 'no-store',
        }).then((response) => {
          if (!response.ok) {
            if (bindRef.current === token) bindRef.current = null
            if (alive) scheduleBindRetry()
            return
          }
          if (alive) reloadRef.current?.()
        }).catch(() => {
          if (bindRef.current === token) bindRef.current = null
          if (alive) scheduleBindRetry()
        })
      })
      .catch((err: unknown) => {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('bizsim: case lookup for auto-bind failed', err)
        }
      })
    return () => {
      alive = false
      if (retryTimer !== null) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
    }
  }, [props.sessionId, cwd, noCase, bindRetry])

  const p = view.data
  const vm = deriveCaseViewModel({
    view,
    session: props.session ?? sessionInfo,
    cwd,
    missingWorkspace: !cwd && !props.sessionId,
    inputActions: props.inputActions,
    onResumePendingCase: props.onResumePendingCase,
  })
  const isBlankViewer = vm.capabilities.readonly
  const level = p?.process?.level ? tr(t, `level.${p.process.level}`, p.process.level) : null
  const readiness = p?.readiness?.state
    ? { label: tr(t, `readiness.${p.readiness.state}`, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
    : null
  const body = renderCaseStatusOrNotReady({
    t,
    vm,
    projection: p,
    cwd,
    sessionId: props.sessionId,
    openDocument: props.openDocument,
    inputActions: props.inputActions,
    openView: props.openView,
    draftAck: props.draftAck,
    onResumePendingCase: props.onResumePendingCase,
  }) ?? briefDocument({
    t,
    p: p ?? {},
    cwd: cwd ?? '',
    sessionId: props.sessionId ?? null,
    readonly: isBlankViewer,
    openDocument: props.openDocument,
    onOpenDecision: props.onOpenDecision,
    openView: props.openView,
    onResumePendingCase: props.onResumePendingCase,
  })
  if (props.embedded) {
    return <div className="bsim-embedded">{body}</div>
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

export interface BriefDocumentProps extends BriefPreviewRenderProps {
  onOpenDecision?: (() => void) | undefined
}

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
          {typeof props.onOpenDecision === 'function'
            ? <DshButton variant="ghost" size="sm" className="bsim-ml-auto" onClick={props.onOpenDecision}>{tr(t, 'ambient.openStudio')}</DshButton>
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
