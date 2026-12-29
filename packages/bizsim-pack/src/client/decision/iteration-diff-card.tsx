import type { ReactElement } from 'react'
import { formatGroupedNumber } from './charts.tsx'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import { canonicalSeatLabel } from '../contract/trust-proof.ts'
import type { IterationDiffReport, Translator } from '../contract/types.ts'

function formatChangeKind(t: Translator, change: 'added' | 'removed' | 'modified'): string {
  if (change === 'added') return tr(t, 'studio.iterDiffAdded')
  if (change === 'removed') return tr(t, 'studio.iterDiffRemoved')
  return tr(t, 'studio.iterDiffModified')
}

function formatCallValue(t: Translator, rec: string | null, conf: string | null): string {
  const recLabel = rec ? tr(t, `recommendation.${rec}`, rec) : '—'
  const confLabel = conf ? tr(t, `confidence.${conf}`, conf) : null
  return confLabel ? `${recLabel} (${confLabel})` : recLabel
}

/** Read-only cross-iteration comparison card shown inside Decision Studio when `iteration >= 1`. */
export function IterationDiffCard(props: {
  readonly t: Translator
  readonly iteration: number
  readonly diff?: IterationDiffReport | null | undefined
  readonly metricLabels?: Readonly<Record<string, string>> | undefined
}): ReactElement | null {
  const { t, iteration, diff, metricLabels } = props
  if (iteration < 1 || !diff || !diff.available) return null
  const title = trParams(t, 'studio.iterDiffTitle', {
    from: String(diff.from ?? iteration - 1),
    to: String(diff.to ?? iteration),
  })
  return (
    <section className="bsim-card bsim-card--plain" data-dossier-section="iteration-diff">
      <div className="bsim-card-head">
        <div className="bsim-card-title">
          {title}
          <Tag tone="info">{tr(t, 'studio.whatIfReadOnly')}</Tag>
        </div>
      </div>
      <div className="bsim-iter-diff-grid">
        <div className="bsim-iter-diff-box">
          <strong>{tr(t, 'studio.iterDiffBasis')}</strong>
          {!diff.basis.available
            ? <div className="bsim-note" style={{ marginTop: 4 }}>{tr(t, 'studio.iterDiffBasisUnavailable')}</div>
            : diff.basis.changes.length === 0
              ? <div className="bsim-note" style={{ marginTop: 4 }}>{tr(t, 'studio.iterDiffUnchanged')}</div>
              : (
                <ul className="bsim-iter-diff-list">
                  {diff.basis.changes.slice(0, 8).map((c) => {
                    const beforeVal = c.before?.value ?? '—'
                    const afterVal = c.after?.value ?? '—'
                    const unit = c.after?.unit ?? c.before?.unit ?? ''
                    return (
                      <li key={c.id}>
                        {`${c.id} [${formatChangeKind(t, c.change)}]: ${beforeVal} → ${afterVal}${unit ? ` ${unit}` : ''}`}
                      </li>
                    )
                  })}
                </ul>
              )}
        </div>
        <div className="bsim-iter-diff-box">
          <strong>{tr(t, 'studio.iterDiffMetrics')}</strong>
          {diff.metrics.length === 0
            ? <div className="bsim-note" style={{ marginTop: 4 }}>{tr(t, 'studio.iterDiffUnchanged')}</div>
            : (
              <ul className="bsim-iter-diff-list">
                {diff.metrics.slice(0, 8).map((m) => {
                  const unit = m.unit ? ` ${m.unit}` : ''
                  const beforeStr = m.before === null ? '—' : formatGroupedNumber(String(m.before))
                  const afterStr = m.after === null ? '—' : formatGroupedNumber(String(m.after))
                  const delta = m.delta === null
                    ? ''
                    : ` (${m.delta > 0 ? `+${formatGroupedNumber(String(m.delta))}` : formatGroupedNumber(String(m.delta))})`
                  return (
                    <li key={m.id} title={m.id}>
                      {`${metricLabels?.[m.id] ?? m.id}: ${beforeStr} → ${afterStr}${unit}${delta}`}
                    </li>
                  )
                })}
              </ul>
            )}
        </div>
        <div className="bsim-iter-diff-box">
          <strong>{tr(t, 'studio.iterDiffPanel')}</strong>
          {diff.panel.length === 0
            ? <div className="bsim-note" style={{ marginTop: 4 }}>{tr(t, 'studio.iterDiffUnchanged')}</div>
            : (
              <ul className="bsim-iter-diff-list">
                {diff.panel.slice(0, 8).map((p) => {
                  const beforeLabel = p.beforeVerdict ? tr(t, `panel.${p.beforeVerdict}`, p.beforeVerdict) : '—'
                  const afterLabel = p.afterVerdict ? tr(t, `panel.${p.afterVerdict}`, p.afterVerdict) : '—'
                  return (
                    <li key={p.lens} title={p.lens}>
                      {`${canonicalSeatLabel(t, p.lens)}: ${beforeLabel} → ${afterLabel}`}
                    </li>
                  )
                })}
              </ul>
            )}
        </div>
        <div className="bsim-iter-diff-box">
          <strong>{tr(t, 'studio.iterDiffDecision')}</strong>
          {!diff.decision.changed
            ? <div className="bsim-note" style={{ marginTop: 4 }}>{tr(t, 'studio.iterDiffUnchanged')}</div>
            : (
              <div className="bsim-note" style={{ marginTop: 4 }}>
                {`${formatCallValue(t, diff.decision.beforeRecommendation, diff.decision.beforeConfidence)} → `
                  + formatCallValue(t, diff.decision.afterRecommendation, diff.decision.afterConfidence)}
              </div>
            )}
        </div>
      </div>
    </section>
  )
}
