import { useEffect, useRef, useState, type ReactElement } from 'react'
import { caseQuestion } from '../contract/cases.ts'
import { DshButton, DshHoverCardGroup, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../contract/dsh-primitives.tsx'
import { localeOf, nextStepLabel, relativeTime, toneForRecommendation } from '../contract/format.ts'
import { gateFileNames } from './brief.tsx'
import { objectRows, renderCaseStatusOrNotReady } from './brief-not-ready.tsx'
import { AskOptions, EvidenceFooter, FinalLink, Meter, Paragraph, Section, Tag } from '../contract/primitives.tsx'
import { cwdKey, retainDecisionView, useProjection } from '../contract/store.ts'
import { useStudio } from '../contract/studio-store.ts'
import { fill, reliabilityText, reversibilityLabel, text, tr } from '../contract/style.ts'
import {
  isArrayOf,
  type DissentRow,
  type InputActions,
  type LocaleGetter,
  type OpenDocumentFn,
  type OpenResourceFn,
  type ProjectionData,
  type RedTeamRow,
  type ResumePendingCaseFn,
  type SessionSummary,
  type SessionsSnapshot,
  type StudioData,
  type StudioScenarioRow,
  type Translator,
} from '../contract/types.ts'
import { deriveCaseViewModel } from '../contract/view-model.ts'
import { buildWhatIfDraft, evaluateWhatIf, extractWhatIfDrivers, formatWhatIfMetricLabel } from '../contract/what-if-calc.ts'
import { BasisRefChip, EvidenceCoverageBar, PanelSpectrumMatrix, SensitivityTornado } from './charts.tsx'
import studioStyles from './decision-studio.module.css'

function indexById<T extends { id?: string | undefined }>(items?: readonly T[]): Record<string, T> {
  const map: Record<string, T> = {}
  for (const item of items ?? []) {
    if (item.id) map[item.id] = item
  }
  return map
}

export function WhatIfLab(props: {
  t: Translator
  studio?: StudioData | null | undefined
  basisMap?: Readonly<Record<string, import('../contract/types.ts').StudioBasisItem>> | undefined
  sourceMap?: Readonly<Record<string, import('../contract/types.ts').StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
}): ReactElement | null {
  const t = props.t
  const studio = props.studio
  const drivers = extractWhatIfDrivers(studio)
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  const runPathRef = useRef(props.runPath)
  useEffect(() => {
    if (runPathRef.current !== props.runPath) {
      runPathRef.current = props.runPath
      setOverrides({})
    }
  }, [props.runPath])
  if (drivers.length === 0) return null
  const results = evaluateWhatIf(studio, overrides)
  const canDraft = typeof props.inputActions?.setDraft === 'function'
  return (
    <section className={`bsim-card bsim-whatif-lab ${studioStyles.studioSection}`}>
      <div className="bsim-card-head">
        <div className="bsim-card-title">
          {tr(t, 'studio.whatIfTitle')}
          <Tag tone="info">{tr(t, 'studio.whatIfReadOnly')}</Tag>
        </div>
        <div className="bsim-studio-actions">
          <DshButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => { setOverrides({}) }}
          >
            {tr(t, 'studio.whatIfReset')}
          </DshButton>
          {canDraft
            ? (
              <DshButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  props.inputActions?.setDraft?.(buildWhatIfDraft(t, drivers, overrides, results))
                  props.openView?.('chat', '')
                }}
              >
                {tr(t, 'studio.whatIfAsk')}
              </DshButton>
            )
            : null}
        </div>
      </div>
      <div className="bsim-whatif-kpis">
        {results.map((r) => {
          const deltaStr = r.delta === 0 ? '±0' : (r.delta > 0 ? `+${r.delta}` : String(r.delta))
          const auditTip = `${r.metric_id} (${r.formula_ref})`
          return (
            <div key={r.metric_id} className="bsim-kpi-box">
              <div className="bsim-kpi-label" title={auditTip}>{formatWhatIfMetricLabel(t, r)}</div>
              <div className="bsim-kpi-num">{`${r.currentValue}${r.unit ? ` ${r.unit}` : ''}`}</div>
              <div className="bsim-kpi-delta">{`${deltaStr} ${tr(t, 'studio.vsBase')}`}</div>
            </div>
          )
        })}
      </div>
      <div className="bsim-slider-grid">
        {drivers.map((d) => {
          const current = d.id in overrides ? (overrides[d.id] ?? d.base) : d.base
          const sliderId = `bsim-whatif-${d.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
          return (
            <div key={d.id} className="bsim-slider-item">
              <div className="bsim-slider-head">
                <span className="bsim-slider-label-wrap">
                  <label htmlFor={sliderId}>{d.label}</label>
                  {' '}
                  <BasisRefChip
                    t={t}
                    refId={d.id}
                    basisMap={props.basisMap}
                    sourceMap={props.sourceMap}
                    sessionId={props.sessionId}
                    runPath={props.runPath}
                    openDocument={props.openDocument}
                  />
                </span>
                <strong>{`${current}${d.unit ? ` ${d.unit}` : ''}`}</strong>
              </div>
              <input
                id={sliderId}
                aria-label={d.label}
                type="range"
                data-driver={d.id}
                min={String(d.min)}
                max={String(d.max)}
                step={String(d.step)}
                value={String(current)}
                onChange={(event) => {
                  const nextVal = Number(event.target.value)
                  if (!Number.isFinite(nextVal)) return
                  setOverrides(prev => ({ ...prev, [d.id]: nextVal }))
                }}
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}

function ScenariosCard(props: {
  t: Translator
  scenarios?: readonly StudioScenarioRow[] | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
}): ReactElement | null {
  const t = props.t
  const scenarios = isArrayOf(props.scenarios) ? props.scenarios : []
  if (scenarios.length === 0) return null
  const openDoc = props.openDocument
  const runPath = props.runPath
  const openScenarios = openDoc && runPath
    ? () => { openDoc(props.sessionId ?? '', runPath, 'scenarios/SCENARIOS.md') }
    : undefined
  return (
    <section className="bsim-card bsim-card--plain">
      <div className="bsim-card-head">
        <div className="bsim-card-title">{tr(t, 'studio.scenariosTitle')}</div>
        {openScenarios
          ? (
            <DshButton type="button" variant="ghost" size="sm" title="scenarios/SCENARIOS.md" onClick={openScenarios}>
              {tr(t, 'doc.scenarios')}
            </DshButton>
          )
          : null}
      </div>
      <div className="bsim-table-wrap">
        <table className="bsim-table">
          <thead>
            <tr>
              <th>{tr(t, 'studio.scenarioCol')}</th>
              <th>{tr(t, 'studio.outputCol')}</th>
              <th>{tr(t, 'view.trigger')}</th>
              <th>{tr(t, 'view.owner')}</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((row, idx) => (
              <tr key={`sc-${idx}`}>
                <td><strong>{text(row.scenario, '')}</strong></td>
                <td>{text(row.outputs, text(row.delta, '—'))}</td>
                <td>{text(row.trigger, '—')}</td>
                <td>{text(row.human_owner, '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export interface DecisionDocumentProps {
  t: Translator
  p?: ProjectionData | null | undefined
  studio?: StudioData | null | undefined
  studioError?: string | null | undefined
  cwd?: string | undefined
  sessionId?: string | undefined
  locale?: string | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  readonly?: boolean | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
}

function StudioChatButtons(props: {
  t: Translator
  canChat: boolean
  canResumeInChat: boolean
  resumeHitl: { type: string; question: string } | null
  runPath: string | null
  openView?: ((view: string, arg: string) => void) | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
}): ReactElement {
  const resumeHitl = props.resumeHitl
  return (
    <>
      {props.canChat
        ? (
          <DshButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => { props.openView?.('chat', '') }}
          >
            {tr(props.t, 'studio.backToChat')}
          </DshButton>
        )
        : null}
      {props.canResumeInChat && resumeHitl
        ? (
          <DshButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => { void props.onResumePendingCase?.(props.runPath, resumeHitl) }}
          >
            {tr(props.t, 'viewer.resumePendingInChat')}
          </DshButton>
        )
        : null}
    </>
  )
}

export function decisionDocument(props: DecisionDocumentProps): ReactElement {
  const t = props.t
  const p = props.p ?? {}
  const studio = props.studio ?? {}
  const cwd = props.cwd
  const b = p.brief ?? {}
  const call = b.call ?? {}
  const vm = deriveCaseViewModel({
    projection: p,
    allowImplicitReadiness: true,
    studioDetail: studio,
    studioError: props.studioError,
    readonly: props.readonly,
    onResumePendingCase: props.onResumePendingCase,
  })
  const ask = vm.ask
  const recommendation = vm.recommendation ? tr(t, `recommendation.${vm.recommendation}`, vm.recommendation) : null
  const confidence = vm.confidence ? tr(t, `confidence.${vm.confidence}`, vm.confidence) : null
  const runPath = vm.runPath
  const asOf = p.run?.as_of ?? null
  const asOfText = relativeTime(asOf, props.locale || 'zh') ?? text(asOf, '—')
  const basisMap = indexById(studio.basis?.items)
  const sourceMap = indexById(studio.sources)
  const drivers = extractWhatIfDrivers(studio)
  const hasWhatIf = drivers.length > 0
  const covData = studio.basis?.counts && (studio.basis.counts.total ?? 0) > 0
    ? studio.basis.counts
    : p.reliability?.evidence
  const heroTone = call.recommendation ? ` bsim-studio-hero--${call.recommendation.replace(/[^a-z_]/gi, '')}` : ''
  const criteriaText = isArrayOf(studio.criteria) && studio.criteria.length
    ? studio.criteria.slice(0, 2).map(c => c.label || c.id).filter(Boolean).join(' · ')
    : tr(t, 'view.none')
  const dissentItems = objectRows<DissentRow>(b.against?.dissent).map(item => (
    `${tr(t, 'brief.againstDissent')} ${text(item.lens, '')}: ${text(item.claim, '')} — ${tr(t, 'view.resolve', 'resolve')}: ${text(item.what_would_resolve, text(item.resolved_by, tr(t, 'view.none')))}`
  ))
  const redTeamItems = objectRows<RedTeamRow>(b.against?.red_team).map(item => (
    `${tr(t, 'brief.againstRedTeam')}: ${text(item.failure_mode, '')} — ${tr(t, 'view.kill', 'kill')}: ${text(item.kill_criterion, '')}`
  ))
  const againstItems = dissentItems.concat(redTeamItems)
  const canChat = !props.readonly && typeof props.openView === 'function'
  const resumeHitl = vm.pendingHitl?.type
    ? { type: vm.pendingHitl.type, question: vm.pendingHitl.question || ask.question || '' }
    : null

  return (
    <DshHoverCardGroup className={`bsim-studio ${studioStyles.studioSurface}`}>
      {vm.degraded ? <div className="bsim-state bsim-state--error">{tr(t, 'brief.degraded')}</div> : null}
      {!vm.degraded && vm.errors.gate.length
        ? (
          <div className="bsim-state bsim-state--error">
            {fill(tr(t, 'brief.gateErrors'), { files: gateFileNames(vm.errors.gate) })}
          </div>
        )
        : null}
      {vm.errors.studioLoad ? <div className="bsim-state bsim-state--error">{tr(t, 'studio.loadError')}</div> : null}
      {vm.errors.studio.length
        ? <div className="bsim-state bsim-state--error">{tr(t, 'studio.partialError') + vm.errors.studio.join('; ')}</div>
        : null}
      <div className="bsim-studio-topbar">
        <div className="bsim-studio-titlewrap">
          <strong title={text(p.run?.id, '') || undefined}>
            {`${tr(t, 'view.decision')} · ${p.run ? caseQuestion(t, p.run.question) : ''}`}
          </strong>
          <time className="bsim-note" dateTime={asOf ?? undefined} title={asOf ?? undefined} style={{ margin: 0 }}>
            {`${tr(t, 'brief.updated')} ${asOfText}`}
          </time>
        </div>
        <div className="bsim-studio-actions">
          <FinalLink
            cwd={cwd}
            sessionId={props.sessionId}
            runPath={runPath}
            finalExists={vm.finalExists}
            openDocument={props.openDocument}
            label={tr(t, 'brief.final')}
            failedLabel={tr(t, 'doc.openFailed')}
          />
          <StudioChatButtons
            t={t}
            canChat={canChat}
            canResumeInChat={vm.canResumeInChat}
            resumeHitl={resumeHitl}
            runPath={runPath}
            openView={props.openView}
            onResumePendingCase={props.onResumePendingCase}
          />
        </div>
      </div>
      <section className={`bsim-studio-hero${heroTone}`}>
        <div>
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
            ? <DshMarkdown className="bsim-studio-headline" text={text(call.confidence_reason, '')} t={t} />
            : <p className="bsim-studio-headline">{text(call.confidence_reason, '')}</p>}
          {call.trigger
            ? (
              <p className="bsim-note" style={{ marginTop: 6 }}>
                <strong>{`${tr(t, 'view.trigger')}: `}</strong>
                {call.trigger}
              </p>
            )
            : null}
        </div>
        <div className="bsim-studio-meta-grid">
          <div className="bsim-meta-tile">
            <div className="bsim-meta-k">{tr(t, 'view.owner')}</div>
            <div className="bsim-meta-v">{text(call.owner, '—')}</div>
          </div>
          <div className="bsim-meta-tile">
            <div className="bsim-meta-k">{tr(t, 'view.clock')}</div>
            <div className="bsim-meta-v">{text(call.clock, '—')}</div>
          </div>
          <div className="bsim-meta-tile">
            <div className="bsim-meta-k">{`${tr(t, 'view.reversibility')} · ${tr(t, 'view.review')}`}</div>
            <div className="bsim-meta-v">
              {[call.reversibility ? reversibilityLabel(t, call.reversibility) : null, call.review_date].filter(Boolean).join(' · ') || '—'}
            </div>
          </div>
          <div className="bsim-meta-tile">
            <div className="bsim-meta-k">{tr(t, 'studio.criteriaTitle')}</div>
            <div className="bsim-meta-v">{criteriaText}</div>
          </div>
          <div className="bsim-meta-tile bsim-meta-tile--full">
            <div className="bsim-meta-k">{`${tr(t, 'process.reliability')}: ${reliabilityText(t, p.reliability)}`}</div>
            <EvidenceCoverageBar t={t} evidence={covData} />
          </div>
        </div>
      </section>
      <div className={hasWhatIf ? 'bsim-studio-grid-2' : undefined}>
        <section className="bsim-card">
          <div className="bsim-card-head">
            <div className="bsim-card-title">{tr(t, 'view.change')}</div>
          </div>
          <SensitivityTornado
            t={t}
            change={b.change}
            basisMap={basisMap}
            sourceMap={sourceMap}
            sessionId={props.sessionId}
            runPath={runPath}
            openDocument={props.openDocument}
          />
        </section>
        {hasWhatIf
          ? (
            <WhatIfLab
              key={runPath || 'whatif'}
              t={t}
              studio={studio}
              basisMap={basisMap}
              sourceMap={sourceMap}
              sessionId={props.sessionId}
              runPath={runPath}
              openDocument={props.openDocument}
              inputActions={props.inputActions}
              openView={props.openView}
            />
          )
          : null}
      </div>
      <PanelSpectrumMatrix t={t} verdicts={studio.verdicts} />
      <div className={studio.scenarios?.length ? 'bsim-studio-grid-2' : undefined}>
        <ScenariosCard t={t} scenarios={studio.scenarios} sessionId={props.sessionId} runPath={runPath} openDocument={props.openDocument} />
        <section className="bsim-card bsim-card--plain">
          <Section title={tr(t, 'view.gaps')}>
            {(b.gaps ?? []).length
              ? (b.gaps ?? []).map((item, idx) => (
                <Paragraph key={`gap-${idx}`}>
                  {`${text(item.gap, '')}${item.critical ? ` (${tr(t, 'process.critical', 'critical')})` : ''} — ${text(item.owner, '')} / ${text(item.route, '')} / ${text(item.due, '')}`}
                </Paragraph>
              ))
              : <Paragraph muted>{tr(t, 'view.none')}</Paragraph>}
          </Section>
          <Section title={tr(t, 'view.instrument')}>
            <Paragraph muted>{text(b.instrument?.not_done, tr(t, 'view.none'))}</Paragraph>
          </Section>
        </section>
      </div>
      <div className="bsim-studio-grid-2">
        <section className="bsim-card bsim-card--plain">
          <div className="bsim-card-title" style={{ marginBottom: 8 }}>{tr(t, 'view.crux')}</div>
          {(b.crux ?? []).length
            ? (b.crux ?? []).map((item, idx) => (
              <div key={`crux-${idx}`} className="bsim-crux">
                <span className="bsim-crux-claim">{`${text(item.claim, '')} — ${text(item.why, '')} `}</span>
                {(item.refs ?? []).map(refId => (
                  <BasisRefChip
                    key={refId}
                    t={t}
                    refId={refId}
                    basisMap={basisMap}
                    sourceMap={sourceMap}
                    sessionId={props.sessionId}
                    runPath={runPath}
                    openDocument={props.openDocument}
                  />
                ))}
              </div>
            ))
            : <Paragraph muted>{tr(t, 'view.none')}</Paragraph>}
        </section>
        <section className="bsim-card bsim-card--plain">
          <div className="bsim-card-title" style={{ marginBottom: 8 }}>{tr(t, 'view.against')}</div>
          {againstItems.length
            ? againstItems.map((line, idx) => <Paragraph key={`ag-${idx}`}>{line}</Paragraph>)
            : <Paragraph muted>{tr(t, 'view.none')}</Paragraph>}
        </section>
      </div>
      <section className="bsim-card bsim-ask">
        {p.ask?.hitl?.type
          ? (
            <div className="bsim-hitl-cue">
              <Tag tone="warn">
                {p.ask.hitl.type === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, `hitl.${p.ask.hitl.type}`, p.ask.hitl.type)}
              </Tag>
              {p.ask.hitl.type !== 'blocked'
                ? <span className="bsim-note" style={{ margin: 0 }}>{tr(t, 'brief.hitlFocus')}</span>
                : null}
            </div>
          )
          : null}
        <div className="bsim-ask-banner">
          <div style={{ flex: '1 1 320px' }}>
            <p className="bsim-ask-question">{text(ask.question, '')}</p>
            <AskOptions t={t} ask={ask} expanded footnote={props.readonly || ask.recorded ? null : tr(t, 'view.answerInComposer')} />
            <p className="bsim-next">
              <strong>{`${tr(t, 'brief.next')}: `}</strong>
              {nextStepLabel(t, p)}
            </p>
          </div>
          <StudioChatButtons
            t={t}
            canChat={canChat}
            canResumeInChat={vm.canResumeInChat}
            resumeHitl={resumeHitl}
            runPath={runPath}
            openView={props.openView}
            onResumePendingCase={props.onResumePendingCase}
          />
        </div>
      </section>
      <section className="bsim-card bsim-card--plain">
        <Section title={tr(t, 'view.evidence')}>
          <div>
            <span className="bsim-note">{`${tr(t, 'view.source')}: ${(p.provenance?.sources ?? []).join(', ')}`}</span>
            <span className="bsim-note" style={{ marginLeft: 12 }} title="D-ID">
              {`${tr(t, 'view.settledJudgments')}: ${String(p.audit ? (p.audit.dids ?? 0) : 0)}`}
            </span>
            <span className="bsim-note" style={{ marginLeft: 12 }} title="DEC">
              {`${tr(t, 'view.recordedDecisions')}: ${String(p.audit ? (p.audit.decisions ?? 0) : 0)}`}
            </span>
            <EvidenceFooter
              t={t}
              cwd={cwd}
              sessionId={props.sessionId}
              runPath={runPath}
              finalExists={false}
              openDocument={props.openDocument}
              finalLabel={tr(t, 'brief.final')}
              steps={p.process?.steps}
            />
          </div>
        </Section>
      </section>
    </DshHoverCardGroup>
  )
}

export function DecisionView(props: {
  t?: Translator | undefined
  cwd?: string | undefined
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  embedded?: boolean | undefined
  locale?: LocaleGetter | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
}): ReactElement {
  const t: Translator = props.t ?? (key => key)
  const cwd = props.cwd
  const key = cwdKey(props, cwd)
  const view = useProjection(key)
  const studioView = useStudio(key)
  const sessionObj = props.useSessions
    ? props.useSessions(state => (state.byId && props.sessionId ? state.byId[props.sessionId] : undefined))
    : undefined
  useEffect(() => (props.embedded ? undefined : retainDecisionView(props.sessionId)), [props.embedded, props.sessionId])
  const p = view.data
  const vm = deriveCaseViewModel({
    view,
    session: props.session ?? sessionObj,
    cwd,
    missingWorkspace: !cwd && !props.sessionId,
    inputActions: props.inputActions,
    onResumePendingCase: props.onResumePendingCase,
  })
  const isBlankViewer = vm.capabilities.readonly
  const body = renderCaseStatusOrNotReady({
    t,
    vm,
    projection: p,
    cwd,
    sessionId: props.sessionId,
    openDocument: props.openDocument,
    inputActions: props.inputActions,
    openView: props.openView,
    onResumePendingCase: props.onResumePendingCase,
  }) ?? decisionDocument({
    t,
    p,
    studio: studioView.data,
    studioError: studioView.error,
    cwd,
    sessionId: props.sessionId,
    locale: localeOf(props),
    openDocument: props.openDocument,
    openResource: props.openResource,
    inputActions: isBlankViewer ? null : props.inputActions,
    openView: props.openView,
    readonly: isBlankViewer,
    onResumePendingCase: props.onResumePendingCase,
  })
  return <div className="bsim-view bsim-view--wide">{body}</div>
}
