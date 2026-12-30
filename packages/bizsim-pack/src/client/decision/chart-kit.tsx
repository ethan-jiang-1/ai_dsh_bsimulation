/**
 * Zero-dependency, pure `--dsw-*` visualization and interactive sandbox primitives
 * shared across all five BizSim Decision Studio labs (`R-003`, `R-037`, `R-042`).
 */
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import type { StudioLabProps, TagTone, Translator } from '../contract/types.ts'
import { BasisRefChip } from './charts.tsx'
import studioStyles from './decision-studio.module.css'

/** Format a finite numeric currency amount with grouped separators. */
export function formatCurrencyAmount(amount: number, currency: string): string {
  return `${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`
}

/** Render a bounded lab evaluation error card with an optional Reset recovery button, or `null`. */
export function renderLabEvalError(
  error: string | null,
  onReset?: () => void,
  resetLabel?: string,
): ReactElement | null {
  if (!error) return null
  return (
    <section className="bsim-card" data-lab-eval-error="true">
      <p className="bsim-state bsim-state--error">{error}</p>
      {onReset && resetLabel
        ? (
          <div className="bsim-studio-actions" style={{ marginTop: 8 }}>
            <DshButton type="button" variant="ghost" size="sm" onClick={onReset}>
              {resetLabel}
            </DshButton>
          </div>
        )
        : null}
    </section>
  )
}

/** Props for the shared read-only lab card header with stress, reset, and draft handoff controls. */
export interface StudioLabHeaderProps {
  readonly title: string
  readonly labProps: StudioLabProps
  readonly localFilled: boolean
  readonly onLocalFilled: () => void
  readonly onReset: () => void
  readonly buildDraft: () => string
  readonly stressId?: string | undefined
  readonly stressLabel?: string | undefined
  readonly stressActive?: boolean | undefined
  readonly onStress?: (() => void) | undefined
}

/** Shared read-only lab card header with stress provocation, reset, and draft handoff controls. */
export function renderStudioLabHeader(props: StudioLabHeaderProps): ReactElement {
  const { labProps } = props
  const t = labProps.t
  const canDraft = typeof labProps.inputActions?.setDraft === 'function'
  const filled = labProps.draftAck ? labProps.draftAck.filled : props.localFilled
  const showAck = filled && typeof labProps.openView !== 'function'
  return (
    <div className="bsim-card-head">
      <div className="bsim-card-title">
        {props.title}
        <Tag tone="info">{tr(t, 'studio.whatIfReadOnly')}</Tag>
      </div>
      <div className="bsim-studio-actions">
        {props.onStress && props.stressLabel
          ? (
            <button
              type="button"
              data-lab-stress={props.stressId ?? 'lab'}
              aria-pressed={Boolean(props.stressActive)}
              className={`bsim-stress-btn${props.stressActive ? ' bsim-stress-btn--active' : ''}`}
              onClick={props.onStress}
            >
              {props.stressLabel}
            </button>
          )
          : null}
        <DshButton type="button" variant="ghost" size="sm" onClick={props.onReset}>
          {tr(t, 'studio.whatIfReset')}
        </DshButton>
        {canDraft
          ? (
            <DshButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                labProps.inputActions?.setDraft?.(props.buildDraft())
                if (typeof labProps.openView === 'function') labProps.openView('chat', '')
                else if (labProps.draftAck) labProps.draftAck.onFilled()
                else props.onLocalFilled()
              }}
            >
              {tr(t, 'studio.whatIfAsk')}
            </DshButton>
          )
          : null}
        {showAck
          ? <span className="bsim-note" role="status" style={{ margin: 0 }}>{tr(t, 'brief.draftReady')}</span>
          : null}
      </div>
    </div>
  )
}

/** One KPI box rendered in a lab's top KPI summary grid. */
export interface LabKpiItem {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly formulaRef?: string | undefined
  readonly delta?: string | undefined
  readonly tone?: TagTone | undefined
  readonly badge?: string | undefined
}

/** One strategy/scenario pill in a lab's preset switcher. */
export interface LabPresetOption {
  readonly id: string
  readonly label: string
  readonly disabled?: boolean | undefined
  readonly title?: string | undefined
}

/** One synchronized range slider + direct numeric input lever. */
export interface DualLeverSpec {
  readonly id: string
  readonly dataKey: string
  readonly attrKind?: 'lever' | 'driver' | undefined
  readonly label: string
  readonly value: number
  readonly display: string
  readonly min: number
  readonly max: number
  readonly step: number
  readonly basisRef?: string | undefined
  readonly onChange: (nextValue: number) => void
}

/** Synchronized range slider and buffered numeric input box (`<16ms` in-memory update). */
export function DualControlSlider(props: {
  readonly t: Translator
  readonly lever: DualLeverSpec
  readonly labProps?: StudioLabProps | undefined
}): ReactElement {
  const { t, lever, labProps } = props
  const [draft, setDraft] = useState<string | null>(null)
  const prevValueRef = useRef(lever.value)

  useEffect(() => {
    if (prevValueRef.current !== lever.value) {
      prevValueRef.current = lever.value
      setDraft((cur) => {
        if (cur === null) return null
        const parsed = Number(cur.trim())
        return Number.isFinite(parsed) && parsed === lever.value ? cur : null
      })
    }
  }, [lever.value])

  const clampVal = (n: number): number => Math.min(lever.max, Math.max(lever.min, n))

  const handleRangeChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const nextVal = Number(event.target.value)
    if (Number.isFinite(nextVal)) {
      setDraft(null)
      lever.onChange(clampVal(nextVal))
    }
  }

  const handleNumberChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const raw = event.target.value
    setDraft(raw)
    const trimmed = raw.trim()
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') return
    const nextVal = Number(trimmed)
    if (Number.isFinite(nextVal) && nextVal >= lever.min && nextVal <= lever.max) {
      lever.onChange(nextVal)
    }
  }

  const commitDraft = (): void => {
    if (draft === null) return
    const trimmed = draft.trim()
    setDraft(null)
    if (trimmed === '') return
    const nextVal = Number(trimmed)
    if (Number.isFinite(nextVal)) {
      lever.onChange(clampVal(nextVal))
    }
  }

  const handleNumberKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      commitDraft()
    } else if (event.key === 'Escape') {
      setDraft(null)
    }
  }

  const sharedBounds = {
    min: String(lever.min),
    max: String(lever.max),
    step: String(lever.step),
  }
  const isDriver = lever.attrKind === 'driver'
  const rangeData = isDriver ? { 'data-driver': lever.dataKey } : { 'data-lever': lever.dataKey }
  const numberData = isDriver ? { 'data-driver-number': lever.dataKey } : { 'data-lever-number': lever.dataKey }

  return (
    <div className="bsim-slider-item">
      <div className="bsim-slider-head">
        <span className="bsim-slider-label-wrap">
          <label htmlFor={lever.id}>{lever.label}</label>
          {lever.basisRef && labProps
            ? (
              <>
                {' '}
                <BasisRefChip
                  t={t}
                  refId={lever.basisRef}
                  basisMap={labProps.basisMap}
                  sourceMap={labProps.sourceMap}
                  sessionId={labProps.sessionId}
                  runPath={labProps.runPath}
                  openDocument={labProps.openDocument}
                />
              </>
            )
            : null}
        </span>
        <strong>{lever.display}</strong>
      </div>
      <div className="bsim-slider-controls">
        <input
          id={lever.id}
          type="range"
          aria-label={lever.label}
          aria-valuetext={lever.display}
          value={String(lever.value)}
          onChange={handleRangeChange}
          {...rangeData}
          {...sharedBounds}
        />
        <input
          type="number"
          className="bsim-slider-num"
          aria-label={trParams(t, 'studio.numericInputLabel', { label: lever.label })}
          value={draft ?? String(lever.value)}
          onChange={handleNumberChange}
          onBlur={commitDraft}
          onKeyDown={handleNumberKeyDown}
          {...numberData}
          {...sharedBounds}
        />
      </div>
    </div>
  )
}

function renderProvenanceChips(
  refs: readonly string[],
  prefix: string,
  labProps: StudioLabProps,
): ReactElement[] {
  return refs.map(refId => (
    <BasisRefChip
      key={`${prefix}-${refId}`}
      t={labProps.t}
      refId={refId}
      basisMap={labProps.basisMap}
      sourceMap={labProps.sourceMap}
      sessionId={labProps.sessionId}
      runPath={labProps.runPath}
      openDocument={labProps.openDocument}
    />
  ))
}

/** Shared provenance footer rendering `basis_refs` and `conditional_refs` chips for any Studio lab. */
export function renderLabProvenanceRefs(
  basisRefs: readonly string[] | undefined,
  conditionalRefs: readonly string[] | undefined,
  labProps: StudioLabProps,
): ReactElement | null {
  const uniqueBasisRefs = [...new Set(basisRefs ?? [])].filter(Boolean)
  const uniqueCondRefs = [...new Set(conditionalRefs ?? [])].filter(Boolean)
  if (uniqueBasisRefs.length === 0 && uniqueCondRefs.length === 0) return null
  const t = labProps.t
  return (
    <div className="bsim-cashflow-refs" data-lab-provenance="true">
      {uniqueBasisRefs.length > 0
        ? (
          <>
            <span className="bsim-preset-label">{tr(t, 'studio.basisRefsLabel')}</span>
            {renderProvenanceChips(uniqueBasisRefs, 'b', labProps)}
          </>
        )
        : null}
      {uniqueCondRefs.length > 0
        ? (
          <>
            <Tag tone="warn">{tr(t, 'studio.conditionalRefsLabel')}</Tag>
            {renderProvenanceChips(uniqueCondRefs, 'c', labProps)}
          </>
        )
        : null}
    </div>
  )
}

/** Build the `StudioLabShell` preset-switcher descriptor for strategy-based engines. */
export function buildStrategyPresets(
  label: string,
  strategies: readonly { readonly id: string; readonly label: string }[],
  activeId: string | null,
  onSelect: (id: string) => void,
): {
  readonly label: string
  readonly items: readonly LabPresetOption[]
  readonly activeId: string | null
  readonly onSelect: (id: string) => void
} {
  return {
    label,
    items: strategies.map(s => ({ id: s.id, label: s.label })),
    activeId,
    onSelect,
  }
}

/** Unified shell wrapping every simulation lab's header, stress button, presets, KPIs, refs, and controls. */
export function StudioLabShell(props: {
  readonly methodId: string
  readonly title: string
  readonly labProps: StudioLabProps
  readonly localFilled: boolean
  readonly onLocalFilled: () => void
  readonly onReset: () => void
  readonly buildDraft: () => string
  readonly stressLabel?: string | undefined
  readonly stressActive?: boolean | undefined
  readonly onStress?: (() => void) | undefined
  readonly presets?: {
    readonly label: string
    readonly items: readonly LabPresetOption[]
    readonly activeId: string | null
    readonly onSelect: (id: string) => void
  } | undefined
  readonly kpis?: readonly LabKpiItem[] | undefined
  readonly levers?: readonly DualLeverSpec[] | undefined
  readonly basisRefs?: readonly string[] | undefined
  readonly conditionalRefs?: readonly string[] | undefined
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
}): ReactElement {
  const { labProps, title, methodId } = props
  const t = labProps.t

  return (
    <section
      className={`bsim-card bsim-whatif-lab bsim-lab-shell ${studioStyles.studioSection}${props.className ? ` ${props.className}` : ''}`}
      data-studio-lab={methodId}
    >
      {renderStudioLabHeader({
        title,
        labProps,
        localFilled: props.localFilled,
        onLocalFilled: props.onLocalFilled,
        onReset: props.onReset,
        buildDraft: props.buildDraft,
        stressId: methodId,
        stressLabel: props.stressLabel,
        stressActive: props.stressActive,
        onStress: props.onStress,
      })}

      {props.presets && props.presets.items.length > 1
        ? (
          <div className="bsim-preset-row" role="group" aria-label={props.presets.label}>
            <span className="bsim-preset-label">{props.presets.label}</span>
            {props.presets.items.map((item) => {
              const isActive = !item.disabled && props.presets?.activeId === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  title={item.title ?? item.id}
                  aria-pressed={isActive}
                  data-lab-preset={item.id}
                  className={`bsim-preset-pill${isActive ? ' bsim-preset-pill--active' : ''}`}
                  onClick={() => { if (!item.disabled) props.presets?.onSelect(item.id) }}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        )
        : null}

      {props.kpis && props.kpis.length > 0
        ? (
          <div className="bsim-whatif-kpis">
            {props.kpis.map(kpi => (
              <div key={kpi.id} className="bsim-kpi-box" data-kpi-id={kpi.id}>
                <div className="bsim-kpi-label" title={kpi.formulaRef ? `${kpi.id} (${kpi.formulaRef})` : kpi.id}>
                  {kpi.label}
                </div>
                <div className="bsim-kpi-num">{kpi.value}</div>
                {kpi.delta ? <div className="bsim-kpi-delta">{kpi.delta}</div> : null}
                {kpi.badge
                  ? <div style={{ marginTop: 4 }}><Tag tone={kpi.tone ?? 'neutral'}>{kpi.badge}</Tag></div>
                  : null}
              </div>
            ))}
          </div>
        )
        : null}

      {props.children}

      {props.levers && props.levers.length > 0
        ? (
          <div className="bsim-slider-grid">
            {props.levers.map(lever => (
              <DualControlSlider key={lever.id} t={t} lever={lever} labProps={labProps} />
            ))}
          </div>
        )
        : null}

      {renderLabProvenanceRefs(props.basisRefs, props.conditionalRefs, labProps)}
    </section>
  )
}

/** Accessible keyboard-navigable SVG Cartesian frame using pure `--dsw-*` tokens. */
export function SvgCartesianFrame(props: {
  readonly title: string
  readonly ariaLabel: string
  readonly width?: number | undefined
  readonly height?: number | undefined
  readonly itemCount: number
  readonly activeIdx: number | null
  readonly onSelectIdx?: ((idx: number | null) => void) | undefined
  readonly yAxis?: {
    readonly padLeft: number
    readonly padTop: number
    readonly padBottom: number
    readonly maxLabel: string
    readonly minLabel: string
  } | undefined
  readonly children: ReactNode
  readonly footer?: ReactNode | undefined
}): ReactElement {
  const width = props.width ?? 560
  const height = props.height ?? 180
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!props.onSelectIdx || props.itemCount <= 0) return
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      props.onSelectIdx(props.activeIdx === null ? 0 : Math.min(props.itemCount - 1, props.activeIdx + 1))
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      props.onSelectIdx(props.activeIdx === null ? props.itemCount - 1 : Math.max(0, props.activeIdx - 1))
    } else if (event.key === 'Home') {
      event.preventDefault()
      props.onSelectIdx(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      props.onSelectIdx(props.itemCount - 1)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      props.onSelectIdx(null)
    }
  }
  return (
    <div className="bsim-chart-box">
      <div className="bsim-chart-title">{props.title}</div>
      <div
        className="bsim-cashflow-chart-frame"
        tabIndex={props.onSelectIdx ? 0 : undefined}
        onKeyDown={onKeyDown}
        role="group"
        aria-label={props.ariaLabel}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={props.ariaLabel}
          style={{ display: 'block', width: '100%', height: 'auto', maxWidth: '100%', overflow: 'hidden' }}
        >
          {props.yAxis
            ? (
              <>
                <text x={props.yAxis.padLeft - 6} y={props.yAxis.padTop + 4} textAnchor="end" fontSize="10" fill="var(--dsw-alias-label-secondary)">
                  {props.yAxis.maxLabel}
                </text>
                <text x={props.yAxis.padLeft - 6} y={height - props.yAxis.padBottom} textAnchor="end" fontSize="10" fill="var(--dsw-alias-label-secondary)">
                  {props.yAxis.minLabel}
                </text>
              </>
            )
            : null}
          {props.children}
        </svg>
      </div>
      {props.footer}
    </div>
  )
}

/** One step bar inside `SvgWaterfallChart`. */
export interface WaterfallStep {
  readonly id: string
  readonly label: string
  readonly value: number
  readonly kind: 'start' | 'delta' | 'total'
}

/** Pure `--dsw-*` SVG bridge/waterfall chart reused across `funnel-cohort` and `pricing-channel-mix`. */
export function SvgWaterfallChart(props: {
  readonly title: string
  readonly steps: readonly WaterfallStep[]
  readonly currency: string
}): ReactElement | null {
  if (props.steps.length === 0) return null
  const width = 560
  const height = 168
  const padLeft = 58
  const padRight = 14
  const padTop = 18
  const padBottom = 30
  let running = 0
  const bars = props.steps.map((step) => {
    if (step.kind === 'start') {
      running = step.value
      return { ...step, from: 0, to: step.value }
    }
    if (step.kind === 'total') {
      return { ...step, from: 0, to: step.value }
    }
    const from = running
    running += step.value
    return { ...step, from, to: running }
  })
  const extremes: number[] = [0]
  for (const b of bars) extremes.push(b.from, b.to)
  const minVal = Math.min(...extremes)
  const maxVal = Math.max(...extremes)
  const span = Math.max(1, maxVal - minVal)
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom
  const yFor = (val: number): number => padTop + ((maxVal - val) / span) * plotH
  const zeroY = yFor(0)
  const slotW = plotW / bars.length
  const barW = Math.max(18, Math.min(58, slotW * 0.62))

  const barFill = (bar: WaterfallStep): string => {
    if (bar.kind === 'start') return 'var(--dsw-alias-state-business-primary)'
    return bar.value >= 0 ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)'
  }

  return (
    <SvgCartesianFrame
      title={props.title}
      ariaLabel={props.title}
      width={width}
      height={height}
      itemCount={bars.length}
      activeIdx={null}
      yAxis={{
        padLeft,
        padTop,
        padBottom,
        maxLabel: Math.round(maxVal).toLocaleString('en-US'),
        minLabel: Math.round(minVal).toLocaleString('en-US'),
      }}
    >
      <line x1={padLeft} x2={width - padRight} y1={zeroY} y2={zeroY} stroke="var(--dsw-alias-border-l3)" strokeDasharray="3 3" />
      {bars.map((bar, idx) => {
        const cx = padLeft + idx * slotW + slotW / 2
        const x = cx - barW / 2
        const yTop = yFor(Math.max(bar.from, bar.to))
        const yBot = yFor(Math.min(bar.from, bar.to))
        const h = Math.max(2, yBot - yTop)
        const valText = `${bar.value > 0 && bar.kind === 'delta' ? '+' : ''}${Math.round(bar.value).toLocaleString('en-US')}`
        return (
          <g key={bar.id} data-waterfall-bar={bar.id}>
            <rect x={x} y={yTop} width={barW} height={h} rx="3" fill={barFill(bar)}>
              <title>{`${bar.label}: ${formatCurrencyAmount(bar.value, props.currency)}`}</title>
            </rect>
            <text x={cx} y={Math.max(10, yTop - 4)} textAnchor="middle" fontSize="9.5" fill="var(--dsw-alias-label-primary)">
              {valText}
            </text>
            <text x={cx} y={height - 10} textAnchor="middle" fontSize="10" fill="var(--dsw-alias-label-secondary)">
              {bar.label}
            </text>
          </g>
        )
      })}
    </SvgCartesianFrame>
  )
}

/** One period's stacked segments inside `SvgStackedAreaBand`. */
export interface StackedBandPeriod {
  readonly label: string
  readonly segments: readonly { readonly id: string; readonly value: number }[]
  readonly total: number
}

/** Series metadata for `SvgStackedAreaBand`. */
export interface StackedBandSeriesMeta {
  readonly id: string
  readonly label: string
  readonly colorToken: string
}

/** Pure `--dsw-*` SVG stacked gross-asset band with net working-capital polyline and peak redline. */
export function SvgStackedAreaBand(props: {
  readonly title: string
  readonly periods: readonly StackedBandPeriod[]
  readonly series: readonly StackedBandSeriesMeta[]
  readonly netLineLabel?: string | undefined
  readonly redlineValue?: number | undefined
  readonly redlineLabel?: string | undefined
  readonly currency: string
  readonly activeIdx: number | null
  readonly onSelectIdx?: ((idx: number | null) => void) | undefined
}): ReactElement | null {
  if (props.periods.length === 0) return null
  const width = 560
  const height = 174
  const padLeft = 58
  const padRight = 14
  const padTop = 16
  const padBottom = 26
  const maxStack = Math.max(
    1,
    props.redlineValue ?? 0,
    ...props.periods.map(p => Math.max(
      p.total,
      p.segments.reduce((acc, s) => acc + Math.max(0, s.value), 0),
    )),
  )
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom
  const yFor = (val: number): number => padTop + ((maxStack - Math.max(0, val)) / maxStack) * plotH
  const slotW = plotW / props.periods.length
  const barW = Math.max(6, Math.min(34, slotW * 0.68))
  const colorById = new Map(props.series.map(s => [s.id, s.colorToken]))
  const labelById = new Map(props.series.map(s => [s.id, s.label]))
  const netPoints = props.periods.map((period, idx) => ({
    cx: padLeft + idx * slotW + slotW / 2,
    cy: yFor(period.total),
    period,
    idx,
  }))
  const netPath = netPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.cx.toFixed(1)} ${pt.cy.toFixed(1)}`).join(' ')

  return (
    <SvgCartesianFrame
      title={props.title}
      ariaLabel={props.title}
      width={width}
      height={height}
      itemCount={props.periods.length}
      activeIdx={props.activeIdx}
      onSelectIdx={props.onSelectIdx}
      yAxis={{
        padLeft,
        padTop,
        padBottom,
        maxLabel: Math.round(maxStack).toLocaleString('en-US'),
        minLabel: '0',
      }}
      footer={(
        <div className="bsim-cashflow-legend">
          {props.series.map(s => (
            <span key={s.id} className="bsim-cashflow-legend-item">
              <span className="bsim-cashflow-swatch" style={{ background: s.colorToken }} />
              <span>{s.label}</span>
            </span>
          ))}
          {props.netLineLabel
            ? (
              <span className="bsim-cashflow-legend-item">
                <span className="bsim-cashflow-swatch" style={{ background: 'var(--dsw-alias-label-primary)' }} />
                <span>{props.netLineLabel}</span>
              </span>
            )
            : null}
          {props.redlineValue !== undefined && props.redlineLabel
            ? (
              <span className="bsim-cashflow-legend-item">
                <span className="bsim-cashflow-swatch" style={{ background: 'var(--dsw-alias-state-error-primary)' }} />
                <span>{`${props.redlineLabel}: ${formatCurrencyAmount(props.redlineValue, props.currency)}`}</span>
              </span>
            )
            : null}
        </div>
      )}
    >
      {props.periods.map((period, idx) => {
        const cx = padLeft + idx * slotW + slotW / 2
        const x = cx - barW / 2
        let base = 0
        const isSel = props.activeIdx === idx
        const showLabel = props.periods.length <= 12 || idx === 0 || idx === props.periods.length - 1 || idx % 3 === 0
        return (
          <g
            key={period.label}
            data-band-period={idx + 1}
            style={{ cursor: props.onSelectIdx ? 'pointer' : undefined }}
            onClick={() => { props.onSelectIdx?.(isSel ? null : idx) }}
          >
            {period.segments.map((seg) => {
              const v = Math.max(0, seg.value)
              const yTop = yFor(base + v)
              const yBot = yFor(base)
              base += v
              const segLabel = labelById.get(seg.id) ?? seg.id
              return (
                <rect
                  key={seg.id}
                  x={x}
                  y={yTop}
                  width={barW}
                  height={Math.max(0, yBot - yTop)}
                  fill={colorById.get(seg.id) ?? 'var(--dsw-alias-state-business-primary)'}
                  opacity={isSel ? 0.9 : 0.62}
                >
                  <title>{`${period.label} · ${segLabel}: ${formatCurrencyAmount(seg.value, props.currency)}`}</title>
                </rect>
              )
            })}
            {showLabel
              ? (
                <text x={cx} y={height - 8} textAnchor="middle" fontSize="9.5" fill="var(--dsw-alias-label-secondary)">
                  {period.label}
                </text>
              )
              : null}
          </g>
        )
      })}
      {props.redlineValue !== undefined && props.redlineValue > 0
        ? (
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={yFor(props.redlineValue)}
            y2={yFor(props.redlineValue)}
            stroke="var(--dsw-alias-state-error-primary)"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        )
        : null}
      {props.netLineLabel
        ? (
          <g data-nwc-line="true">
            <path d={netPath} fill="none" stroke="var(--dsw-alias-label-primary)" strokeWidth="2" />
            {netPoints.map(pt => (
              <circle
                key={`nwc-${pt.idx}`}
                cx={pt.cx}
                cy={pt.cy}
                r={props.activeIdx === pt.idx ? 4 : 2.8}
                fill="var(--dsw-alias-label-primary)"
              >
                <title>{`${pt.period.label} · ${props.netLineLabel}: ${formatCurrencyAmount(pt.period.total, props.currency)}`}</title>
              </circle>
            ))}
          </g>
        )
        : null}
    </SvgCartesianFrame>
  )
}
