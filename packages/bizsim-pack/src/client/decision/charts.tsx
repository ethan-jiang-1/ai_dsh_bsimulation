import { useState, type ReactElement } from 'react'
import { DshButton, DshHoverCard } from '../contract/dsh-primitives.tsx'
import { confidenceDisplay } from '../contract/format.ts'
import { Meter, Paragraph, Tag } from '../contract/primitives.tsx'
import { subagentChatAddress } from '../contract/process-labels.ts'
import { text, tr } from '../contract/style.ts'
import { formatWhatIfMetricLabel } from '../contract/what-if-calc.ts'
import {
  canonicalSeatLabel,
  deriveBasisProvenance,
  deriveSensitivityProvenance,
  extractBasisRefId,
  parseEffect,
  type NumberProvenanceKind,
} from '../contract/trust-proof.ts'
import {
  asList,
  type OpenDocumentFn,
  type OpenResourceFn,
  type ReliabilitySummary,
  type SensitivityRow,
  type StudioBasisItem,
  type StudioSourceItem,
  type StudioVerdictRow,
  type TagTone,
  type Translator,
} from '../contract/types.ts'

export { parseEffect }

function statusTone(status?: string): TagTone {
  if (status === 'usable') return 'success'
  if (status === 'conditional') return 'warn'
  if (status === 'missing' || status === 'conflicting') return 'danger'
  return 'neutral'
}

function verdictTone(bucket?: string): TagTone {
  if (bucket === 'support') return 'success'
  if (bucket === 'oppose') return 'danger'
  if (bucket === 'conditional') return 'warn'
  return 'neutral'
}

function provenanceTone(kind: NumberProvenanceKind): TagTone {
  if (kind === 'recomputed') return 'info'
  if (kind === 'conditional') return 'warn'
  if (kind === 'bp_reported') return 'neutral'
  return 'outline'
}

/** Render one consistent numeric provenance badge across Decision Desk surfaces. */
export function ProvenanceBadge(props: {
  t: Translator
  kind: NumberProvenanceKind
}): ReactElement {
  return (
    <Tag tone={provenanceTone(props.kind)} className="bsim-prov-badge">
      {tr(props.t, `trustProof.prov.${props.kind}`, props.kind)}
    </Tag>
  )
}

interface CoverageDetailsProps {
  t: Translator
  items: readonly StudioBasisItem[]
  basisMap: Readonly<Record<string, StudioBasisItem>>
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
}

function EvidenceCoverageDetails(props: CoverageDetailsProps): ReactElement {
  const { t, items, basisMap } = props
  const [expanded, setExpanded] = useState(false)
  const verified = items.filter(item => item.status === 'usable')
  const conditional = items.filter(item => item.status === 'conditional')
  const missing = items.filter(item => item.status === 'missing' || item.status === 'conflicting')
  const allGroups: ReadonlyArray<{ key: string; labelKey: string; tone: TagTone; rows: readonly StudioBasisItem[] }> = [
    { key: 'verified', labelKey: 'studio.covGroupVerified', tone: 'success', rows: verified },
    { key: 'conditional', labelKey: 'studio.covGroupConditional', tone: 'warn', rows: conditional },
    { key: 'missing', labelKey: 'studio.covGroupMissing', tone: 'danger', rows: missing },
  ]
  const groups = allGroups.filter(group => group.rows.length > 0)

  return (
    <div className="bsim-cov-details">
      <div>
        <DshButton
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          onClick={() => { setExpanded(prev => !prev) }}
        >
          {tr(t, expanded ? 'studio.covCollapseDetails' : 'studio.covExpandDetails')}
        </DshButton>
      </div>
      {expanded
        ? (
          <div className="bsim-cov-groups">
            {groups.map(group => (
              <div key={group.key} className="bsim-cov-group" data-cov-group={group.key}>
                <div className="bsim-cov-group-title">
                  {`${tr(t, group.labelKey)} (${group.rows.length})`}
                </div>
                <ul className="bsim-cov-item-list">
                  {group.rows.map(item => (
                    <li key={item.id} className="bsim-cov-item">
                      <BasisRefChip
                        t={t}
                        refId={item.id}
                        basisMap={basisMap}
                        sourceMap={props.sourceMap}
                        sessionId={props.sessionId}
                        runPath={props.runPath}
                        openDocument={props.openDocument}
                      />
                      <span>{text(item.label, item.id)}</span>
                      {group.key !== 'missing' && item.value !== undefined && item.value !== ''
                        ? <span className="bsim-sens-sub">{`${text(item.value, '')}${item.unit ? ` ${item.unit}` : ''}`}</span>
                        : null}
                      <Tag tone={group.tone}>{tr(t, group.labelKey)}</Tag>
                      <ProvenanceBadge t={t} kind={deriveBasisProvenance(item)} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )
        : null}
    </div>
  )
}

export function EvidenceCoverageBar(props: {
  t: Translator
  evidence?: ReliabilitySummary['evidence'] | null | undefined
  compact?: boolean | undefined
  items?: readonly StudioBasisItem[] | undefined
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
}): ReactElement | null {
  const t = props.t
  const ev = props.evidence ?? {}
  const total = Number(ev.total) || 0
  if (total <= 0) return null
  const usable = Number(ev.usable) || 0
  const conditional = Number(ev.conditional) || 0
  const missing = Number(ev.missing) || 0
  const conflicting = ev.conflicting !== undefined
    ? Math.max(0, ev.conflicting || 0)
    : Math.max(0, total - usable - conditional - missing)
  const segs: [string, number, string][] = (
    [
      ['usable', usable, tr(t, 'studio.covUsable')],
      ['conditional', conditional, tr(t, 'studio.covConditional')],
      ['missing', missing, tr(t, 'studio.covMissing')],
      ['conflicting', conflicting, tr(t, 'studio.covConflicting')],
    ] as [string, number, string][]
  ).filter(row => row[1] > 0)
  const detailItems = asList(props.items)
  const basisMap: Record<string, StudioBasisItem> = {}
  for (const item of detailItems) {
    if (item.id) basisMap[item.id] = item
  }

  return (
    <div className="bsim-cov-wrap">
      <div className="bsim-cov-bar" role="img" aria-label={tr(t, 'studio.covLabel')}>
        {segs.map((row) => {
          const pct = Math.max(4, Math.round((row[1] / total) * 100))
          return (
            <div
              key={row[0]}
              className={`bsim-cov-seg bsim-cov-seg--${row[0]}`}
              style={{ width: `${pct}%` }}
              title={`${row[2]} ${row[1]}`}
            />
          )
        })}
      </div>
      {!props.compact
        ? (
          <div className="bsim-cov-legend">
            {segs.map((row) => {
              const dotClass = row[0] === 'usable'
                ? 'done'
                : row[0] === 'conditional'
                  ? 'rework'
                  : row[0] === 'missing'
                    ? 'blocked'
                    : 'pending'
              return (
                <span key={row[0]} className="bsim-cov-key">
                  <span className={`bsim-dot bsim-dot--${dotClass}`} />
                  {`${row[2]} ${row[1]}`}
                </span>
              )
            })}
          </div>
        )
        : null}
      {!props.compact && detailItems.length > 0
        ? (
          <EvidenceCoverageDetails
            t={t}
            items={detailItems}
            basisMap={basisMap}
            sourceMap={props.sourceMap}
            sessionId={props.sessionId}
            runPath={props.runPath}
            openDocument={props.openDocument}
          />
        )
        : null}
    </div>
  )
}

export function BasisRefChip(props: {
  t: Translator
  refId?: string | undefined
  basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
}): ReactElement | null {
  const t = props.t
  const refId = (props.refId ?? '').trim()
  if (!refId) return null
  const item = props.basisMap?.[refId]
  const src = item?.source_ref && props.sourceMap
    ? props.sourceMap[item.source_ref]
    : props.sourceMap?.[refId]
  const openDoc = props.openDocument
  const runPath = props.runPath
  const openBasis = openDoc && runPath
    ? () => { openDoc(props.sessionId ?? '', runPath, 'basis/BASIS.md') }
    : undefined
  const chip = (
    <button
      type="button"
      className="bsim-ref-chip"
      onClick={openBasis}
      title={item ? `${refId}${item.label ? `: ${item.label}` : ''}` : refId}
    >
      {refId}
    </button>
  )
  if (!item && !src) return chip
  const statusLabel = item?.status ? tr(t, `studio.status.${item.status}`, item.status) : null
  const card = (
    <div className="bsim-hc">
      <div className="bsim-hc-head">
        <strong>{refId + (item?.label ? ` · ${item.label}` : '')}</strong>
        {statusLabel && item ? <Tag tone={statusTone(item.status)}>{statusLabel}</Tag> : null}
      </div>
      {item && (item.value !== undefined || item.unit)
        ? (
          <div className="bsim-hc-val">
            {`${text(item.value, '')}${item.unit ? ` ${item.unit}` : ''}${item.scope ? ` · ${item.scope}` : ''}`}
          </div>
        )
        : null}
      <div className="bsim-hc-meta">
        {src ? <div>{`${tr(t, 'view.source')}: ${src.id}${src.locator ? ` (${src.locator})` : ''}`}</div> : null}
        {item?.materiality
          ? <div>{`${tr(t, 'studio.materiality')}: ${tr(t, `studio.materiality.${item.materiality}`, item.materiality)}`}</div>
          : null}
      </div>
    </div>
  )
  return (
    <DshHoverCard
      anchor={chip}
      content={card}
      fallbackTitle={item ? `${refId} · ${text(item.label, '')} ${text(item.value, '')}` : refId}
    />
  )
}

function sensitivityUnitGroup(raw?: string): string {
  const u = typeof raw === 'string' ? raw.trim() : ''
  if (!u) return 'raw'
  if (/^(?:%|pct|percent|pp|\u767e\u5206\u70b9)$/i.test(u)) return 'pct'
  if (/^(?:eur|€|\u6b27\u5143)$/i.test(u)) return 'eur'
  if (/^(?:cny|rmb|\u5143|\u4eba\u6c11\u5e01)$/i.test(u)) return 'cny'
  if (/^(?:usd|\$|\u7f8e\u5143)$/i.test(u)) return 'usd'
  return u.toLowerCase()
}

export function formatGroupedNumber(raw: string): string {
  const m = /^([+-]?\s*)(\d+)(\.\d+)?([\s\S]*)$/.exec(raw.trim())
  if (!m) return raw
  const intPart = (m[2] ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${m[1] ?? ''}${intPart}${m[3] ?? ''}${m[4] ?? ''}`
}

function unitContainsPeriod(unit: string, period: string): boolean {
  const u = unit.toLowerCase()
  const p = period.toLowerCase()
  if (!u || !p) return false
  if (p === 'monthly' || p === 'month') return /\/\s*(?:mo|months?|\u6708)\b/i.test(u) || u.includes('/\u6708')
  if (p === 'daily' || p === 'day') return /\/\s*(?:days?|\u5929)\b/i.test(u) || /\bper\s+day\b/i.test(u)
  if (p === 'yearly' || p === 'annual' || p === 'year') return /\/\s*(?:yr|years?|annual|\u5e74)\b/i.test(u)
  if (p === 'quarterly' || p === 'quarter') return /\/\s*(?:q|qtr|quarters?|\u5b63)\b/i.test(u)
  return u.includes(p)
}

function formatSensitivityEffect(effectText: unknown, rawUnit?: string, rawPeriod?: string): string {
  let out = formatGroupedNumber(text(effectText, ''))
  const unit = typeof rawUnit === 'string' ? rawUnit.trim() : ''
  const period = typeof rawPeriod === 'string' ? rawPeriod.trim() : ''
  if (unit && out) {
    const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const tailRe = new RegExp(`(?:^|\\s|\\d)${escaped}$`, 'i')
    if (!tailRe.test(out)) out += ` ${unit}`
  } else if (unit) {
    out += unit
  }
  if (period && !unitContainsPeriod(unit, period)) out += ` / ${period}`
  return out
}

function normalizeEffectKind(raw?: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return trimmed || 'delta'
}

interface AnalyzedSensitivityRow {
  readonly item: SensitivityRow
  readonly isUncomputed: boolean
  readonly val: number | null
  readonly unitGroup: string
  readonly effectKind: string
  readonly comparableDelta: boolean
  readonly neg: boolean
  readonly refId: string | undefined
  readonly provenance: NumberProvenanceKind
}

function analyzeSensitivityRows(
  rows: readonly SensitivityRow[],
  basisMap?: Readonly<Record<string, StudioBasisItem>>,
): { analyzed: AnalyzedSensitivityRow[]; deltaCounts: Record<string, number>; maxAbsByGroup: Record<string, number> } {
  const sorted = [...rows].sort((a, b) => {
    const ea = parseEffect(a.effect)
    const eb = parseEffect(b.effect)
    if (ea === null && eb === null) return 0
    if (ea === null) return 1
    if (eb === null) return -1
    return Math.abs(eb) - Math.abs(ea)
  })
  const deltaCounts: Record<string, number> = {}
  const maxAbsByGroup: Record<string, number> = {}
  const preliminary = sorted.slice(0, 8).map((item): AnalyzedSensitivityRow => {
    const isUncomputed = Boolean(item.not_computed)
    const val = !isUncomputed ? parseEffect(item.effect) : null
    const unitGroup = sensitivityUnitGroup(item.unit)
    const effectKind = normalizeEffectKind(item.effect_kind)
    const comparableDelta = !isUncomputed && val !== null && effectKind === 'delta'
    if (comparableDelta) {
      deltaCounts[unitGroup] = (deltaCounts[unitGroup] ?? 0) + 1
      const absVal = Math.abs(val)
      if (!maxAbsByGroup[unitGroup] || absVal > maxAbsByGroup[unitGroup]) {
        maxAbsByGroup[unitGroup] = absVal
      }
    }
    return {
      item,
      isUncomputed,
      val,
      unitGroup,
      effectKind,
      comparableDelta,
      neg: val !== null ? val < 0 : /^-\s*/.test(text(item.effect, '')),
      refId: extractBasisRefId(item.source),
      provenance: deriveSensitivityProvenance(item, basisMap, val !== null),
    }
  })
  return { analyzed: preliminary, deltaCounts, maxAbsByGroup }
}

function uncomputedTextOf(t: Translator, row: AnalyzedSensitivityRow): string {
  const { item, isUncomputed } = row
  if (isUncomputed) {
    if (typeof item.not_computed === 'string' && item.not_computed.trim()) return item.not_computed
    return text(item.reason, tr(t, 'studio.notComputed'))
  }
  return text(item.reason, text(item.effect, tr(t, 'studio.notComputed')))
}

function sensitivityDualIndicator(t: Translator, row: AnalyzedSensitivityRow): { tone: TagTone; label: string; unmet: boolean } | null {
  if (row.effectKind === 'ending_cash' && row.val !== null && row.val < 0) {
    return { tone: 'danger', label: tr(t, 'studio.sensUnmetCash'), unmet: true }
  }
  if (row.val !== null && row.val < 0) {
    return { tone: 'danger', label: tr(t, 'studio.sensDownsideNote'), unmet: true }
  }
  if (!row.isUncomputed && row.val !== null) {
    return { tone: 'neutral', label: tr(t, 'studio.sensStandaloneNote'), unmet: false }
  }
  return null
}

function stripDuplicateRefLabel(variable: string, refId?: string): string {
  if (!refId) return variable
  const escaped = refId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return variable.replace(new RegExp(`\\s*[（(]${escaped}[)）]\\s*$`), '').trim()
}

function renderSensitivityHeading(
  t: Translator,
  row: AnalyzedSensitivityRow,
  props: SensitivityProps,
  showBadge: boolean,
): ReactElement {
  const { item } = row
  return (
    <div className="bsim-sens-name">
      {stripDuplicateRefLabel(text(item.variable, ''), row.refId)}
      {row.refId
        ? (
          <BasisRefChip
            t={t}
            refId={row.refId}
            basisMap={props.basisMap}
            sourceMap={props.sourceMap}
            sessionId={props.sessionId}
            runPath={props.runPath}
            openDocument={props.openDocument}
          />
        )
        : null}
      {showBadge ? ' ' : null}
      {showBadge ? <ProvenanceBadge t={t} kind={row.provenance} /> : null}
    </div>
  )
}

function renderSensitivityBarRow(
  t: Translator,
  row: AnalyzedSensitivityRow,
  idx: number,
  maxAbsByGroup: Readonly<Record<string, number>>,
  props: SensitivityProps,
): ReactElement {
  const groupMax = maxAbsByGroup[row.unitGroup] || 1
  const ratio = row.val !== null ? Math.max(0.08, Math.min(1, Math.abs(row.val) / groupMax)) : 0
  const barWidth = Math.round(ratio * 220)
  const fillToken = row.neg ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-success-primary)'
  const { item } = row
  return (
    <div key={`sens-${idx}`} className="bsim-sens-row">
      <div>
        {renderSensitivityHeading(t, row, props, true)}
        <div className="bsim-sens-sub">
          {`${tr(t, 'view.currentValue', 'current')} ${text(item.current, '—')} · `
            + `${tr(t, 'view.threshold', 'threshold')} ${text(item.threshold, tr(t, 'view.none'))}`}
        </div>
      </div>
      <svg
        width="100%"
        height={22}
        viewBox="0 0 240 22"
        preserveAspectRatio="none"
        role="img"
        aria-label={text(item.variable, 'sensitivity')}
      >
        <rect x={0} y={7} width={240} height={8} rx={4} fill="var(--dsw-alias-border-l1)" />
        <rect x={0} y={7} width={barWidth} height={8} rx={4} fill={fillToken} opacity={0.84} />
      </svg>
      <div className={`bsim-sens-val ${row.neg ? 'bsim-sens-val--neg' : 'bsim-sens-val--pos'}`}>
        {formatSensitivityEffect(item.effect, item.unit, item.period)}
      </div>
    </div>
  )
}

function renderSensitivityThresholdCard(
  t: Translator,
  row: AnalyzedSensitivityRow,
  idx: number,
  props: SensitivityProps,
): ReactElement {
  const { item } = row
  const indicator = sensitivityDualIndicator(t, row)
  const kindLabel = tr(t, `studio.sensKind.${row.effectKind}`, row.effectKind)
  const metricLabel = item.formula_ref
    ? formatWhatIfMetricLabel(t, { metric_id: item.metric_id ?? '', formula_ref: item.formula_ref, label: '' })
    : ''
  const valueClass = row.neg ? 'bsim-sens-val bsim-sens-val--neg' : 'bsim-sens-val'
  const showUncomputed = row.isUncomputed || row.val === null
  return (
    <div
      key={`sens-card-${idx}`}
      className={`bsim-sens-card${indicator?.unmet ? ' bsim-sens-card--unmet' : ''}`}
      data-effect-kind={row.effectKind}
    >
      <div className="bsim-sens-card-head">
        {renderSensitivityHeading(t, row, props, false)}
        <div className={valueClass}>
          {row.isUncomputed ? '—' : formatSensitivityEffect(item.effect, item.unit, item.period)}
        </div>
      </div>
      <div className="bsim-sens-sub">
        {`${tr(t, 'view.currentValue', 'current')} ${text(item.current, '—')} · `
          + `${tr(t, 'view.threshold', 'threshold')} ${text(item.threshold, tr(t, 'view.none'))}`}
      </div>
      <div className="bsim-sens-card-meta">
        <Tag tone="outline">{metricLabel && metricLabel !== item.metric_id ? `${kindLabel} · ${metricLabel}` : kindLabel}</Tag>
        <ProvenanceBadge t={t} kind={row.provenance} />
        {showUncomputed
          ? <div className="bsim-sens-uncomputed">{uncomputedTextOf(t, row)}</div>
          : null}
        {indicator ? <Tag tone={indicator.tone}>{indicator.label}</Tag> : null}
      </div>
    </div>
  )
}

interface SensitivityProps {
  t: Translator
  change?: readonly SensitivityRow[] | undefined
  basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
}

export function SensitivityTornado(props: SensitivityProps): ReactElement {
  const t = props.t
  const rows = asList(props.change)
  if (rows.length === 0) {
    return <Paragraph muted>{tr(t, 'view.none')}</Paragraph>
  }
  const { analyzed, deltaCounts, maxAbsByGroup } = analyzeSensitivityRows(rows, props.basisMap)
  const comparableRows = analyzed.filter(r => r.comparableDelta && (deltaCounts[r.unitGroup] ?? 0) >= 2)
  const cardRows = analyzed.filter(r => !r.comparableDelta || (deltaCounts[r.unitGroup] ?? 0) < 2)
  return (
    <div className="bsim-sens-list">
      {comparableRows.map((row, idx) => renderSensitivityBarRow(t, row, idx, maxAbsByGroup, props))}
      {cardRows.map((row, idx) => renderSensitivityThresholdCard(t, row, idx, props))}
    </div>
  )
}

export function PanelSpectrumMatrix(props: {
  t: Translator
  verdicts?: readonly StudioVerdictRow[] | undefined
  basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  readonlySpecimen?: boolean | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
}): ReactElement | null {
  const t = props.t
  const verdicts = asList(props.verdicts)
  if (verdicts.length === 0) return null
  const counts = { support: 0, conditional: 0, oppose: 0, other: 0 }
  for (const v of verdicts) {
    const bucket = v.bucket
    if (bucket === 'support' || bucket === 'conditional' || bucket === 'oppose') {
      counts[bucket] += 1
    } else {
      counts.other += 1
    }
  }
  const total = Math.max(1, verdicts.length)
  return (
    <section className="bsim-card bsim-studio-panel">
      <div className="bsim-card-head">
        <div className="bsim-card-title">{`${tr(t, 'studio.panelTitle')} (${verdicts.length})`}</div>
        <div className="bsim-studio-actions">
          <Tag tone="success">{`${tr(t, 'studio.panelSupport')} ${counts.support}`}</Tag>
          <Tag tone="warn">{`${tr(t, 'studio.panelConditional')} ${counts.conditional}`}</Tag>
          <Tag tone="danger">{`${tr(t, 'studio.panelOppose')} ${counts.oppose}`}</Tag>
          {counts.other > 0 ? <Tag tone="neutral">{`${tr(t, 'studio.panelOther')} ${counts.other}`}</Tag> : null}
        </div>
      </div>
      <div className="bsim-cov-bar" role="img" aria-label={tr(t, 'studio.panelTitle')}>
        {counts.support > 0
          ? <div className="bsim-cov-seg bsim-cov-seg--usable" style={{ width: `${Math.round((counts.support / total) * 100)}%` }} />
          : null}
        {counts.conditional > 0
          ? (
            <div
              className="bsim-cov-seg bsim-cov-seg--conditional"
              style={{ width: `${Math.round((counts.conditional / total) * 100)}%` }}
            />
          )
          : null}
        {counts.oppose > 0
          ? <div className="bsim-cov-seg bsim-cov-seg--missing" style={{ width: `${Math.round((counts.oppose / total) * 100)}%` }} />
          : null}
      </div>
      <div className="bsim-panel-grid">
        {verdicts.map((seat, idx) => {
          const label = seat.verdict ? tr(t, `panel.${seat.verdict}`, seat.verdict) : '—'
          const conf = confidenceDisplay(seat.confidence)
          const subId = seat.subagent_session_id
          const canOpenSubagent = !props.readonlySpecimen
            && Boolean(subId && props.sessionId && typeof props.openResource === 'function')
          const strengths = asList(seat.top_strengths).slice(0, 2)
          const risks = asList(seat.top_risks).slice(0, 2)
          const refs = asList(seat.basis_refs)
          return (
            <div key={`${seat.lens ?? 'seat'}-${idx}`} className="bsim-seat-card">
              <div className="bsim-seat-head">
                <strong title={text(seat.lens, '') || undefined}>{canonicalSeatLabel(t, seat.lens)}</strong>
                <Tag tone={verdictTone(seat.bucket)}>{label + (conf ? ` · ${conf.text}` : '')}</Tag>
              </div>
              {conf ? <Meter level={conf.level} label={String(seat.confidence ?? '')} /> : null}
              {strengths.length > 0
                ? (
                  <div className="bsim-seat-group">
                    <div className="bsim-seat-group-label">{tr(t, 'studio.panelStrengths')}</div>
                    <ul className="bsim-seat-list">
                      {strengths.map((item, si) => <li key={`s-${si}`}>{item}</li>)}
                    </ul>
                  </div>
                )
                : null}
              {risks.length > 0
                ? (
                  <div className="bsim-seat-group">
                    <div className="bsim-seat-group-label">{tr(t, 'studio.panelRisks')}</div>
                    <ul className="bsim-seat-list">
                      {risks.map((r, ri) => <li key={`r-${ri}`}>{r}</li>)}
                    </ul>
                  </div>
                )
                : null}
              {seat.kill_criteria?.length
                ? (
                  <div className="bsim-seat-kill">
                    <strong>{`${tr(t, 'view.kill', 'kill')}: `}</strong>
                    {seat.kill_criteria[0]}
                  </div>
                )
                : null}
              {refs.length > 0
                ? (
                  <div className="bsim-seat-refs">
                    <span>{tr(t, 'studio.panelRefs')}</span>
                    {refs.map(refId => (
                      <BasisRefChip
                        key={refId}
                        t={t}
                        refId={refId}
                        basisMap={props.basisMap}
                        sourceMap={props.sourceMap}
                        sessionId={props.sessionId}
                        runPath={props.runPath}
                        openDocument={props.openDocument}
                      />
                    ))}
                  </div>
                )
                : null}
              {seat.dissent_note ? <div className="bsim-sens-sub">{seat.dissent_note}</div> : null}
              {canOpenSubagent && subId && props.sessionId
                ? (
                  <div>
                    <DshButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        props.openResource?.(
                          subagentChatAddress(props.sessionId, subId, seat.subagent_mode),
                          { preferNewPane: true },
                        )
                      }}
                    >
                      {tr(t, 'studio.panelOpenSubagent')}
                    </DshButton>
                  </div>
                )
                : null}
            </div>
          )
        })}
      </div>
      {props.readonlySpecimen
        ? <div className="bsim-sens-sub" style={{ marginTop: 8 }}>{tr(t, 'studio.panelSpecimenNote')}</div>
        : null}
    </section>
  )
}
