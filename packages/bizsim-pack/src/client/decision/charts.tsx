import type { ReactElement } from 'react'
import { DshButton, DshHoverCard } from '../contract/dsh-primitives.tsx'
import { confidenceDisplay } from '../contract/format.ts'
import { Meter, Paragraph, Tag } from '../contract/primitives.tsx'
import { subagentChatAddress } from '../contract/process-labels.ts'
import { text, tr } from '../contract/style.ts'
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

export function EvidenceCoverageBar(props: {
  t: Translator
  evidence?: ReliabilitySummary['evidence'] | null | undefined
  compact?: boolean | undefined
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

const EFFECT_MULTIPLIERS: Readonly<Record<string, number>> = {
  k: 1e3,
  m: 1e6,
  b: 1e9,
  '\u4e07': 1e4,
  '\u4ebf': 1e8,
}

const EFFECT_PATTERN = new RegExp(
  [
    '^([+\\-\\u00b1]?)\\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\\s*(\\d+(?:\\.\\d+)?)\\s*',
    '(?:(k|m|b|\\u4e07|\\u4ebf)(?=$|[\\s/$€£¥%\\u5143\\u4eba])(?:\\u5143|\\u4eba\\u6c11\\u5e01)?\\s*)?',
    '(?:(?:%|pp|bp|x|×|EUR|USD|CNY|RMB|\\u4eba\\u6c11\\u5e01|\\u5143)\\s*)?',
    '(?:(?:\\/|\\u6bcf)?\\s*(?:months?|mo|days?|yrs?|years?|\\u4e2a?\\u6708|\\u5e74|\\u5929|\\u65e5))?$',
  ].join(''),
  'i',
)

export function parseEffect(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = trimmed.replace(/(\d),(?=\d{3}(?:\b|[^\d]))/g, '$1')
  const match = normalized.match(EFFECT_PATTERN)
  if (!match) return null
  const sign = match[1] === '-' ? '-' : ''
  const mult = match[3] ? (EFFECT_MULTIPLIERS[match[3].toLowerCase()] ?? 1) : 1
  const num = Number(`${sign}${match[2] ?? ''}`) * mult
  return Number.isFinite(num) ? num : null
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

function formatSensitivityEffect(effectText: unknown, rawUnit?: string, rawPeriod?: string): string {
  let out = text(effectText, '')
  const unit = typeof rawUnit === 'string' ? rawUnit.trim() : ''
  if (unit && out) {
    const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const tailRe = new RegExp(`(?:^|\\s|\\d)${escaped}$`, 'i')
    if (!tailRe.test(out)) out += ` ${unit}`
  } else if (unit) {
    out += unit
  }
  if (rawPeriod) out += ` / ${rawPeriod}`
  return out
}

export function SensitivityTornado(props: {
  t: Translator
  change?: readonly SensitivityRow[] | undefined
  basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
}): ReactElement {
  const t = props.t
  const rows = [...asList(props.change)]
  if (rows.length === 0) {
    return <Paragraph muted>{tr(t, 'view.none')}</Paragraph>
  }
  rows.sort((a, b) => {
    const ea = parseEffect(a.effect)
    const eb = parseEffect(b.effect)
    if (ea === null && eb === null) return 0
    if (ea === null) return 1
    if (eb === null) return -1
    return Math.abs(eb) - Math.abs(ea)
  })
  const maxAbsByGroup: Record<string, number> = {}
  for (const item of rows) {
    if (item.not_computed) continue
    const val = parseEffect(item.effect)
    if (val === null) continue
    const grp = sensitivityUnitGroup(item.unit)
    const absVal = Math.abs(val)
    const prevMax = maxAbsByGroup[grp]
    if (!prevMax || absVal > prevMax) maxAbsByGroup[grp] = absVal
  }
  return (
    <div className="bsim-sens-list">
      {rows.slice(0, 8).map((item, idx) => {
        const isUncomputed = Boolean(item.not_computed)
        const val = !isUncomputed ? parseEffect(item.effect) : null
        const neg = val !== null ? val < 0 : /^-\s*/.test(text(item.effect, ''))
        const groupMax = maxAbsByGroup[sensitivityUnitGroup(item.unit)] || 1
        const ratio = val !== null ? Math.max(0.08, Math.min(1, Math.abs(val) / groupMax)) : 0
        const barWidth = Math.round(ratio * 220)
        const fillToken = neg ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-success-primary)'
        const refMatch = item.source ? item.source.trim().match(/^B-\d+/) : null
        const refId = refMatch ? refMatch[0] : undefined
        const uncomputedLabel = isUncomputed
          ? (typeof item.not_computed === 'string' && item.not_computed.trim()
            ? item.not_computed
            : text(item.reason, tr(t, 'studio.notComputed')))
          : text(item.reason, text(item.effect, tr(t, 'studio.notComputed')))
        return (
          <div key={`sens-${idx}`} className="bsim-sens-row">
            <div>
              <div className="bsim-sens-name">
                {text(item.variable, '')}
                {refId
                  ? (
                    <BasisRefChip
                      t={t}
                      refId={refId}
                      basisMap={props.basisMap}
                      sourceMap={props.sourceMap}
                      sessionId={props.sessionId}
                      runPath={props.runPath}
                      openDocument={props.openDocument}
                    />
                  )
                  : null}
              </div>
              <div className="bsim-sens-sub">
                {`${tr(t, 'view.currentValue', 'current')} ${text(item.current, '—')} · ${tr(t, 'view.threshold', 'threshold')} ${text(item.threshold, tr(t, 'view.none'))}`}
              </div>
            </div>
            {isUncomputed || val === null
              ? <div className="bsim-sens-uncomputed">{uncomputedLabel}</div>
              : (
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
              )}
            <div className={`bsim-sens-val ${neg ? 'bsim-sens-val--neg' : 'bsim-sens-val--pos'}`}>
              {isUncomputed ? '—' : formatSensitivityEffect(item.effect, item.unit, item.period)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function PanelSpectrumMatrix(props: {
  t: Translator
  verdicts?: readonly StudioVerdictRow[] | undefined
  sessionId?: string | null | undefined
  openResource?: OpenResourceFn | undefined
}): ReactElement | null {
  const t = props.t
  const verdicts = asList(props.verdicts)
  if (verdicts.length === 0) return null
  const counts = { support: 0, conditional: 0, oppose: 0 }
  for (const v of verdicts) {
    const bucket = v.bucket
    if (bucket === 'support' || bucket === 'conditional' || bucket === 'oppose') {
      counts[bucket] += 1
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
        </div>
      </div>
      <div className="bsim-cov-bar" role="img" aria-label={tr(t, 'studio.panelTitle')}>
        {counts.support > 0
          ? <div className="bsim-cov-seg bsim-cov-seg--usable" style={{ width: `${Math.round((counts.support / total) * 100)}%` }} />
          : null}
        {counts.conditional > 0
          ? <div className="bsim-cov-seg bsim-cov-seg--conditional" style={{ width: `${Math.round((counts.conditional / total) * 100)}%` }} />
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
          const canOpenSubagent = Boolean(subId && props.sessionId && typeof props.openResource === 'function')
          return (
            <div key={`${seat.lens ?? 'seat'}-${idx}`} className="bsim-seat-card">
              <div className="bsim-seat-head">
                <strong>{text(seat.lens, '')}</strong>
                <Tag tone={verdictTone(seat.bucket)}>{label + (conf ? ` · ${conf.text}` : '')}</Tag>
              </div>
              {conf ? <Meter level={conf.level} label={String(seat.confidence ?? '')} /> : null}
              {seat.top_risks?.length
                ? (
                  <ul className="bsim-seat-list">
                    {seat.top_risks.slice(0, 2).map((r, ri) => <li key={`r-${ri}`}>{r}</li>)}
                  </ul>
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
    </section>
  )
}
