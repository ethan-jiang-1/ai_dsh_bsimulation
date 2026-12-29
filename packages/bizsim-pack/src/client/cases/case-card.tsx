import type { KeyboardEvent, ReactElement } from 'react'
import { BizSimMark } from '../contract/brand.tsx'
import { caseQuestion, rowNeedsHuman, unreadableRowHint } from '../contract/cases.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { localeOf, relativeTime, toneForRecommendation } from '../contract/format.ts'
import { Tag } from '../contract/primitives.tsx'
import { deriveCaseSituation } from '../contract/situation.ts'
import { text, tr } from '../contract/style.ts'
import type { CaseRunRow, LocaleGetter, Translator, WorkspaceItem } from '../contract/types.ts'

export function CasesNavIcon(props?: { size?: number | undefined }): ReactElement {
  return <BizSimMark size={props?.size ?? 16} />
}

export interface CaseCardProps {
  t: Translator
  row: CaseRunRow
  workspace: WorkspaceItem
  busy?: boolean | undefined
  selected?: boolean | undefined
  current?: boolean | undefined
  showWorkspace?: boolean | undefined
  showSlug?: boolean | undefined
  sessionLiveness?: 'live' | 'stale' | 'unlinked' | undefined
  disableOpen?: boolean | undefined
  locale?: LocaleGetter | undefined
  onSelect?: ((path: string) => void) | undefined
  open: () => void
}

export function CaseCard(props: CaseCardProps): ReactElement {
  const { t, row, workspace, busy } = props
  const phase = row.phase ? tr(t, `phase.${row.phase}`, row.phase) : '—'
  const updated = relativeTime(row.updatedAt, localeOf(props)) ?? text(row.updatedAt, '—')
  const cls = `bsim-case${props.selected ? ' bsim-case--selected' : ''}`
  const onSelect = props.onSelect
  const select = typeof onSelect === 'function' ? () => { onSelect(row.path) } : undefined
  const handleKeyDown = select
    ? (event: KeyboardEvent<HTMLDivElement>): void => {
      if (event.target !== event.currentTarget) return
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        select()
      }
    }
    : undefined

  if (row.error) {
    const errorHint = unreadableRowHint(t, row)
    return (
      <div
        className={cls}
        role={select ? 'button' : undefined}
        tabIndex={select ? 0 : undefined}
        aria-pressed={select ? Boolean(props.selected) : undefined}
        onClick={select}
        onKeyDown={handleKeyDown}
      >
        {/* The raw parser text is data, not the sentence a person reads: it stays
            in a detail attribute while the tooltip says what to do (BUG-777). */}
        <p className="bsim-case-question-title" title={errorHint} data-detail={row.error}>{errorHint}</p>
        <div className="bsim-case-head">
          {props.showWorkspace
            ? <span className="bsim-case-ws-pill">{text(workspace.title, text(workspace.workspaceId, ''))}</span>
            : null}
          <span className="bsim-case-slug">{text(row.slug, '—')}</span>
        </div>
        <div className="bsim-case-meta">
          <Tag tone="warn">{tr(t, 'cases.unreadable')}</Tag>
          <DshButton type="button" disabled variant="ghost" size="sm" className="bsim-ml-auto">
            {tr(t, 'cases.open')}
          </DshButton>
        </div>
      </div>
    )
  }

  const recLabel = row.recommendation ? tr(t, `recommendation.${row.recommendation}`, row.recommendation) : null
  const isSuperseded = row.status === 'superseded'
  const liveness = props.sessionLiveness ?? (row.session === 'linked' ? 'live' : 'unlinked')
  const abnormalKey = !isSuperseded
    ? (liveness === 'stale' ? 'cases.sessionStale' : (liveness === 'unlinked' ? 'cases.unlinked' : null))
    : null
  const situation = deriveCaseSituation({
    projection: {
      run: { id: row.slug, path: row.path, phase: row.phase ?? undefined, status: row.status ?? undefined },
      ask: row.pending ? { hitl: { type: row.pending } } : null,
    },
  })

  return (
    <div
      className={cls}
      data-bsim-case={text(row.slug, '') || undefined}
      role={select ? 'button' : undefined}
      tabIndex={select ? 0 : undefined}
      aria-pressed={select ? Boolean(props.selected) : undefined}
      onClick={select}
      onKeyDown={handleKeyDown}
    >
      <div className="bsim-case-row">
        <div className="bsim-case-main">
          <p className="bsim-case-question-title" title={text(row.slug, '') || undefined}>
            {caseQuestion(t, row.question)}
          </p>
          <div className="bsim-case-meta">
            {isSuperseded ? <Tag tone="neutral">{tr(t, 'dossier.publishStatus.superseded')}</Tag> : null}
            {recLabel ? <Tag tone={toneForRecommendation(row.recommendation)}>{recLabel}</Tag> : null}
            {!isSuperseded && (row.pending === 'blocked' || situation.fault === 'blocked')
              ? <Tag tone="warn">{tr(t, 'cases.blocked')}</Tag>
              : !isSuperseded && (row.pending === 'human_review' || (!row.pending && rowNeedsHuman(row)))
                ? <Tag tone="warn">{tr(t, 'cases.humanReview')}</Tag>
                : !isSuperseded && row.pending ? <Tag tone="warn">{tr(t, 'cases.pending')}</Tag> : null}
            {props.current ? <Tag tone="success">{tr(t, 'cases.current')}</Tag> : null}
            {abnormalKey ? <Tag tone="warn">{tr(t, abnormalKey)}</Tag> : null}
            {props.showWorkspace
              ? <span className="bsim-case-ws-pill">{text(workspace.title, text(workspace.workspaceId, ''))}</span>
              : null}
            {props.showSlug && row.slug
              ? <span className="bsim-case-slug">{text(row.slug, '')}</span>
              : null}
            <span>{phase}</span>
            <time className="bsim-time" dateTime={text(row.updatedAt, '')} title={text(row.updatedAt, '')}>
              {updated}
            </time>
          </div>
        </div>
        <DshButton
          type="button"
          disabled={Boolean(busy || props.disableOpen)}
          variant="primary"
          size="sm"
          className="bsim-ml-auto"
          onClick={(event) => {
            event?.stopPropagation?.()
            props.open()
          }}
        >
          {busy ? tr(t, 'cases.opening') : tr(t, 'cases.open')}
        </DshButton>
      </div>
    </div>
  )
}
