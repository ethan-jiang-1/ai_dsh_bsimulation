import { useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { BizSimMark } from './brand.tsx'
import { reportClientWarn } from './diagnostics.ts'
import { DshButton, DshDisclosureRow, DshStateDot, DshTag } from './dsh-primitives.tsx'
import { ASK_LIMIT, askOptions, localeOf, relativeTime } from './format.ts'
import { SHELL } from './shell.tsx'
import { text, tr } from './style.ts'
import {
  asList,
  type AskSpec,
  type LocaleGetter,
  type MissingFieldItem,
  type OpenDocumentFn,
  type ProjectionStep,
  type TagTone,
  type Translator,
  type ValidationCondition,
} from './types.ts'

const EVIDENCE_DOCS = [
  { step: 'basis', key: 'doc.basis', rel: 'basis/BASIS.md' },
  { step: 'scenario', key: 'doc.scenarios', rel: 'scenarios/SCENARIOS.md' },
  { step: 'assessment', key: 'doc.assessment', rel: 'assessment/ASSESSMENT.md' },
  { step: 'panel', key: 'doc.panel', rel: 'panel/PANEL.md' },
] as const

export function Tag(props: {
  tone?: string | undefined
  className?: string | undefined
  children?: ReactNode | undefined
}): ReactElement {
  return <DshTag tone={props.tone} className={props.className}>{props.children}</DshTag>
}

export function Meter(props: { level?: string | undefined; label?: string | undefined }): ReactElement {
  const level = props.level === 'high' ? 3 : (props.level === 'medium' ? 2 : (props.level === 'low' ? 1 : 0))
  const dots: ReactElement[] = []
  for (let index = 1; index <= 3; index += 1) {
    dots.push(<span key={index} className={`bsim-meter-dot${index <= level ? ' bsim-meter-dot--on' : ''}`} />)
  }
  return <span className="bsim-meter" title={props.label ?? ''} aria-label={props.label ?? ''}>{dots}</span>
}

export function Section(props: {
  title?: string | undefined
  className?: string | undefined
  children?: ReactNode | undefined
}): ReactElement {
  return (
    <section className={`bsim-section${props.className ? ` ${props.className}` : ''}`}>
      {props.title ? <div className="bsim-section-title">{props.title}</div> : null}
      {props.children}
    </section>
  )
}

export function Row(props: { label: string; value?: unknown }): ReactElement {
  return (
    <div className="bsim-row">
      <span className="bsim-row-label">{props.label}</span>
      <strong className="bsim-row-value">{text(props.value, '—')}</strong>
    </div>
  )
}

export function Paragraph(props: { muted?: boolean | undefined; children?: ReactNode | undefined }): ReactElement {
  return <p className={`bsim-note${props.muted ? ' bsim-note--muted' : ''}`}>{props.children}</p>
}

export interface FinalLinkProps {
  cwd?: string | null | undefined
  sessionId?: string | null | undefined
  preferRunHref?: boolean | undefined
  runPath?: string | null | undefined
  docPath?: string | undefined
  finalExists?: boolean | undefined
  openDocument?: OpenDocumentFn | undefined
  label: string
  /** The already-translated refusal shown when the viewer cannot open the file. */
  failedLabel?: string | undefined
}

export function FinalLink(props: FinalLinkProps): ReactElement | null {
  const [failed, setFailed] = useState(false)
  if (props.finalExists !== true) return null
  const sessionId = props.sessionId
  const runPath = props.runPath
  const openDoc = props.openDocument
  // With a viewer available the click is owned here so a refusal is visible;
  // without one the plain href stays the documented fallback.
  const handleClick = openDoc && sessionId && runPath
    ? (event: { preventDefault?: () => void }): void => {
      if (typeof event.preventDefault === 'function') event.preventDefault()
      let opened = false
      try {
        opened = openDoc(sessionId, runPath, props.docPath ?? 'deliverables/FINAL.md')
      } catch (err: unknown) {
        reportClientWarn('final open failed', err)
        opened = false
      }
      setFailed(!opened)
    }
    : undefined
  const specimenId = typeof runPath === 'string' && runPath.startsWith('specimen:')
    ? runPath.slice('specimen:'.length)
    : null
  const href = specimenId
    ? `bizsim/final?specimen=${encodeURIComponent(specimenId)}`
    : (sessionId && !props.preferRunHref
      ? `bizsim/final?session=${encodeURIComponent(sessionId)}`
      : `bizsim/final?run=${encodeURIComponent(props.cwd ?? '')}`)
  return (
    <span className="bsim-link-wrap">
      <a
        className="bsim-link"
        title={props.docPath ?? 'deliverables/FINAL.md'}
        href={href}
        target="_blank"
        rel="noreferrer"
        onClick={handleClick}
      >
        {props.label}
      </a>
      {failed
        ? <span className="bsim-note bsim-doc-failed" role="alert">{props.failedLabel ?? 'doc.openFailed'}</span>
        : null}
    </span>
  )
}

export interface EvidenceFooterProps {
  t?: Translator | undefined
  cwd?: string | null | undefined
  sessionId?: string | null | undefined
  preferRunHref?: boolean | undefined
  runPath?: string | null | undefined
  finalExists?: boolean | undefined
  openDocument?: OpenDocumentFn | undefined
  finalLabel: string
  steps?: readonly ProjectionStep[] | undefined
}

export function EvidenceFooter(props: EvidenceFooterProps): ReactElement | null {
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const steps = asList(props.steps)
  const sessionId = props.sessionId
  const runPath = props.runPath
  const openDoc = props.openDocument
  const docs = openDoc && sessionId && runPath
    ? EVIDENCE_DOCS.filter(doc => steps.some(s => s.id === doc.step && s.state === 'ran'))
    : []
  const finalExists = props.finalExists === true
  if (!finalExists && !docs.length) return null
  return (
    <div className="bsim-footer">
      <div className="bsim-footer-row">
        <FinalLink
          cwd={props.cwd}
          sessionId={sessionId}
          preferRunHref={props.preferRunHref}
          runPath={runPath}
          finalExists={finalExists}
          openDocument={openDoc}
          label={props.finalLabel}
          failedLabel={props.t ? tr(props.t, 'doc.openFailed') : undefined}
        />
        {docs.length
          ? (
            <div className="bsim-doc-actions">
              {docs.map(doc => (
                <DshButton
                  key={doc.step}
                  type="button"
                  variant="ghost"
                  size="sm"
                  title={doc.rel}
                  onClick={() => {
                    if (!openDoc || !sessionId || !runPath) return
                    let opened = false
                    try {
                      opened = openDoc(sessionId, runPath, doc.rel)
                    } catch (err: unknown) {
                      reportClientWarn('evidence open failed', err)
                      opened = false
                    }
                    setFailedKey(opened ? null : doc.rel)
                  }}
                >
                  {props.t ? tr(props.t, doc.key) : doc.key}
                </DshButton>
              ))}
            </div>
          )
          : null}
      </div>
      {failedKey && props.t
        ? <div className="bsim-state bsim-state--error bsim-doc-failed" role="alert">{tr(props.t, 'doc.openFailed')}</div>
        : null}
    </div>
  )
}

export function StateBox(props: { error?: boolean | undefined; children?: ReactNode | undefined }): ReactElement {
  return <div className={`bsim-state${props.error ? ' bsim-state--error' : ''}`}>{props.children}</div>
}

export function Skeleton(): ReactElement {
  return (
    <div className="bsim-skeleton" aria-hidden="true">
      <div className="bsim-skeleton-line" style={{ width: '72%' }} />
      <div className="bsim-skeleton-line" style={{ width: '94%' }} />
      <div className="bsim-skeleton-line" style={{ width: '58%' }} />
    </div>
  )
}

export function SurfaceHeader(props: {
  t?: Translator | undefined
  title: string
  level?: string | null | undefined
  levelTitle?: string | undefined
  readiness?: { label: string; tone: TagTone } | null | undefined
  asOf?: string | null | undefined
  locale?: LocaleGetter | undefined
  actions?: ReactNode | undefined
}): ReactElement {
  const asOf = props.asOf ? relativeTime(props.asOf, localeOf(props)) : null
  return (
    <div style={SHELL.headerRow}>
      <div className="bsim-header-id">
        <BizSimMark size={16} />
        <strong className="bsim-header-title" style={SHELL.headerTitle}>{props.title}</strong>
        {props.level ? <span className="bsim-header-level" title={props.levelTitle || undefined}>{props.level}</span> : null}
        {props.readiness ? <Tag tone={props.readiness.tone}>{props.readiness.label}</Tag> : null}
      </div>
      <div className="bsim-header-meta">
        {asOf ? <time className="bsim-time" dateTime={props.asOf ?? undefined} title={props.asOf ?? undefined}>{asOf}</time> : null}
        {props.actions ?? null}
      </div>
    </div>
  )
}

export function chipNode(label: string): ReactElement {
  return (
    <span className="bsim-chip">
      <BizSimMark size={16} />
      <span className="bsim-chip-label">{label}</span>
    </span>
  )
}

export function AskOptions(props: {
  t: Translator
  ask: AskSpec
  expanded?: boolean | undefined
  footnote?: string | null | undefined
}): ReactElement {
  const t = props.t
  const [expanded, setExpanded] = useState(Boolean(props.expanded))
  const toggleRef = useRef<HTMLButtonElement | null>(null)
  const view = askOptions(props.ask, expanded)
  const focusToggle = (): void => {
    if (toggleRef.current && typeof toggleRef.current.focus === 'function') {
      toggleRef.current.focus()
    }
  }
  const recommendedShown = view.items.some(item => item.recommended)
  const canFold = view.total > ASK_LIMIT
  const handleKeyDown = expanded && canFold
    ? (event: KeyboardEvent<HTMLDivElement>): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setExpanded(false)
      focusToggle()
    }
    : undefined

  return (
    <div onKeyDown={handleKeyDown}>
      {view.total === 0
        ? <p key="none" className="bsim-note">{tr(t, 'view.none')}</p>
        : (
          <>
            <ol key="list" className="bsim-options">
              {view.items.map((item) => {
                const labelText = item.labelKey ? tr(t, item.labelKey, item.label) : item.label
                const rawConsequence = item.consequenceKey ? tr(t, item.consequenceKey, item.consequence) : item.consequence
                const consequenceText = rawConsequence === item.consequenceKey ? '' : rawConsequence
                return (
                  <li key={item.index} className="bsim-option">
                    <span className="bsim-option-index">{item.index}</span>
                    <div>
                      <div className="bsim-option-label">{labelText}</div>
                      {consequenceText ? <div className="bsim-option-consequence">{consequenceText}</div> : null}
                      {item.recommended || item.recorded
                        ? (
                          <div className="bsim-option-tags">
                            {item.recommended ? <Tag key="rec" tone="success">{tr(t, 'view.recommended')}</Tag> : null}
                            {item.recorded ? <Tag key="done" tone="neutral">{`✓ ${tr(t, 'view.recorded')}`}</Tag> : null}
                          </div>
                        )
                        : null}
                    </div>
                  </li>
                )
              })}
            </ol>
            {view.unmatchedRecorded && view.recordedEntry
              ? (
                <div key="recorded-summary" className="bsim-option-tags" style={{ marginBottom: 6 }}>
                  <Tag tone="success">{`✓ ${tr(t, 'view.recorded')}`}</Tag>
                  <span className="bsim-note" style={{ margin: 0 }}>
                    {[
                      tr(t, `hitl.option.${view.recordedEntry.option ?? ''}`, view.recordedEntry.option ?? ''),
                      view.recordedEntry.owner ? tr(t, `hitl.owner.${view.recordedEntry.owner}`, view.recordedEntry.owner) : '',
                    ].filter(Boolean).join(' · ') + (view.recordedEntry.note ? ` — ${view.recordedEntry.note}` : '')}
                  </span>
                </div>
              )
              : null}
            {!recommendedShown
              ? (
                <p key="rec" className="bsim-note">
                  {view.recommended ? `${tr(t, 'view.recommended')}: ${view.recommended}` : tr(t, 'ask.noRecommendation')}
                </p>
              )
              : null}
            {canFold
              ? (
                <DshButton
                  key="ask-fold"
                  buttonRef={toggleRef}
                  variant="ghost"
                  size="sm"
                  aria-expanded={expanded}
                  onClick={() => {
                    setExpanded(prev => !prev)
                    focusToggle()
                  }}
                >
                  {expanded ? tr(t, 'ask.showLess') : `${tr(t, 'ask.showAll')} (${view.total})`}
                </DshButton>
              )
              : null}
          </>
        )}
      {props.footnote ? <p key="note" className="bsim-note bsim-note--muted">{props.footnote}</p> : null}
    </div>
  )
}

export function missingCategoryKey(field?: string | null): string {
  const raw = (field ?? '').toLowerCase()
  if (raw === 'brief') return 'brief.missingBrief'
  if (raw.startsWith('call')) return 'brief.missingCall'
  if (raw.startsWith('criteria')) return 'brief.missingCriteria'
  if (raw.startsWith('crux')) return 'brief.missingCrux'
  if (raw.startsWith('change')) return 'brief.missingChange'
  if (raw.startsWith('gaps')) return 'brief.missingGaps'
  if (raw.startsWith('ask')) return 'brief.missingAsk'
  if (raw.startsWith('provenance')) return 'brief.missingProvenance'
  return 'brief.missingOther'
}

export function NotReadyTechDetails(props: { t: Translator; missing?: readonly MissingFieldItem[] | undefined }): ReactElement | null {
  const missing = props.missing ?? []
  if (missing.length === 0) return null
  return (
    <DshDisclosureRow title={tr(props.t, 'brief.techMissing')}>
      <ul className="bsim-notready-list">
        {missing.map((item, idx) => {
          const detail = (item.field ?? '') + (item.why ? ` — ${item.why}` : '')
          return <li key={idx}>{detail}</li>
        })}
      </ul>
    </DshDisclosureRow>
  )
}

export function LiveStepStrip(props: {
  t: Translator
  steps: readonly ProjectionStep[]
  className: string
}): ReactElement | null {
  if (props.steps.length === 0) return null
  const stepName = (stepId: string): string => {
    const key = `step.${stepId}`
    const mapped = props.t(key)
    return mapped && mapped !== key ? mapped : tr(props.t, `phase.${stepId}`, stepId)
  }
  return (
    <div className={props.className}>
      {props.steps.map((step) => {
        const dotState = step.state === 'ran' ? 'done'
          : (step.state === 'running' || step.state === 'active') ? 'active'
            : step.state === 'superseded' ? 'superseded'
              : (step.state === 'blocked' || step.state === 'unreadable') ? 'blocked'
                : 'pending'
        const label = stepName(step.id)
        return (
          <span key={step.id} className="bsim-dock-step" title={label}>
            <DshStateDot state={dotState} size={6} />
            <span>{label}</span>
          </span>
        )
      })}
    </div>
  )
}

export function ValidationConditions(props: {
  t: Translator
  conditions?: readonly ValidationCondition[] | undefined
  hideTitle?: boolean | undefined
}): ReactElement | null {
  const list = asList(props.conditions).filter(Boolean)
  if (list.length === 0) return null
  const t = props.t
  return (
    <div className="bsim-conditions" style={{ marginTop: props.hideTitle ? 0 : 8, display: 'grid', gap: 4 }}>
      {props.hideTitle ? null : <div className="bsim-note" style={{ margin: 0, fontWeight: 600 }}>{tr(t, 'process.conditions')}</div>}
      <ul className="bsim-notready-list" style={{ margin: 0 }}>
        {list.map((item, index) => {
          const id = item.id ?? ''
          const sev = item.severity ? item.severity.toLowerCase() : ''
          const status = item.status ? item.status.toLowerCase() : ''
          const condText = item.text ?? ''
          const isOpenStatus = status === 'open' || status === 'unsatisfied' || status === 'pending'
          const tone: TagTone = sev === 'critical' ? 'danger' : (sev === 'major' || isOpenStatus ? 'warn' : 'neutral')
          const tags = [
            sev ? tr(t, `process.${sev}`, sev) : null,
            status ? tr(t, `process.conditionStatus.${status}`, status) : null,
          ].filter(Boolean).join(' · ')
          return (
            <li key={id || index} style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              {tags ? <Tag tone={tone}>{tags}</Tag> : null}
              <span>{(id ? `${id} — ` : '') + condText}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
