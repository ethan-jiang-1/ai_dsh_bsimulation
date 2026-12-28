import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import {
  evaluateCashflowModel,
  roundCashflow2,
  type CashflowComputedStrategy,
  type CashflowEvaluationResult,
  type CashflowStrategySummary,
  type StudioCashflowData,
  type StudioCashflowStrategy,
} from '../../shared/methods/multi-period-cashflow.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import type {
  OpenDocumentFn,
  StudioBasisItem,
  StudioData,
  StudioLabProps,
  StudioSourceItem,
  TagTone,
  Translator,
} from '../contract/types.ts'
import { BasisRefChip } from './charts.tsx'
import studioStyles from './decision-studio.module.css'

const STRATEGY_COLORS = [
  'var(--dsw-alias-state-business-primary)',
  'var(--dsw-alias-state-success-primary)',
  'var(--dsw-alias-state-warn-primary)',
  'var(--dsw-alias-state-error-primary)',
] as const

const SVG_WIDTH = 560
const SVG_HEIGHT = 180
const MIN_PAD_LEFT = 56
const PAD_RIGHT = 16
const PAD_TOP = 14
const PAD_BOTTOM = 24

function formatPeriodToken(period: number | null, periodUnit: 'month' | 'quarter', t: Translator): string {
  if (period === null) return tr(t, 'studio.cashflowNoPayback')
  const key = periodUnit === 'quarter' ? 'studio.cashflowPeriodQuarter' : 'studio.cashflowPeriodMonth'
  return trParams(t, key, { n: period })
}

function formatPaybackText(summary: CashflowStrategySummary, periodUnit: 'month' | 'quarter', t: Translator): string {
  if (summary.payback_kind === 'positive_from_start') return tr(t, 'studio.cashflowPaybackPositiveFromStart')
  if (summary.payback_kind === 'unrecovered' || summary.payback_period === null) return tr(t, 'studio.cashflowNoPayback')
  return formatPeriodToken(summary.payback_period, periodUnit, t)
}

function formatMoney(amount: number, currency: string): string {
  return `${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`
}

function riskBadgeForStrategy(
  summary: CashflowStrategySummary,
  safetyBuffer: number,
  currency: string,
  t: Translator,
): { readonly tone: TagTone; readonly label: string } {
  if (summary.min_cash < 0) {
    return { tone: 'danger', label: tr(t, 'studio.cashflowRiskCashOut') }
  }
  if (safetyBuffer > 0 && summary.min_cash < safetyBuffer) {
    const gap = roundCashflow2(safetyBuffer - summary.min_cash)
    return {
      tone: 'warn',
      label: trParams(t, 'studio.cashflowRiskBelowBuffer', { amount: formatMoney(gap, currency) }),
    }
  }
  return { tone: 'success', label: tr(t, 'studio.cashflowRiskSafe') }
}

function hasWorkingCapitalTerms(strategy: StudioCashflowStrategy | undefined): boolean {
  return Boolean(strategy?.periods.some(p => (p.ar_days ?? 0) > 0 || (p.ap_days ?? 0) > 0))
}

function resolveStrategyConditionalRefs(
  cashflow: StudioCashflowData,
  strategy: StudioCashflowStrategy | undefined,
  basisMap: Readonly<Record<string, StudioBasisItem>> | undefined,
  studioCondRefs: readonly string[] | undefined,
): string[] {
  const out = new Set<string>(strategy?.conditional_refs ?? [])
  const studioSet = new Set<string>(studioCondRefs ?? [])
  const candidates = [
    cashflow.opening_cash_basis_ref,
    cashflow.safety_buffer_basis_ref,
    ...(strategy?.basis_refs ?? []),
  ]
  for (const ref of candidates) {
    if (!ref) continue
    if (studioSet.has(ref) || basisMap?.[ref]?.status === 'conditional') out.add(ref)
  }
  return [...out].sort()
}

function findProfitCashStrained(evaluated: CashflowEvaluationResult): Array<{
  readonly strategy: CashflowComputedStrategy
  readonly totalEbitda: number
}> {
  const items: Array<{ readonly strategy: CashflowComputedStrategy; readonly totalEbitda: number }> = []
  for (const strategy of evaluated.strategies) {
    let totalEbitda = 0
    for (const pt of strategy.series) totalEbitda = roundCashflow2(totalEbitda + pt.ebitda)
    const strained = strategy.summary.min_cash < 0
      || (evaluated.safety_buffer > 0 && strategy.summary.min_cash < evaluated.safety_buffer)
    if (totalEbitda > 0 && strained) items.push({ strategy, totalEbitda })
  }
  return items
}

function buildCashflowDraft(
  t: Translator,
  currency: string,
  periodUnit: 'month' | 'quarter',
  levers: {
    readonly revenuePct: number
    readonly fixedCostPct: number
    readonly capexPct: number
    readonly arDaysDelta: number
    readonly showArSlider: boolean
  },
  evaluated: CashflowEvaluationResult,
): string {
  const inputParts = [
    `${tr(t, 'studio.cashflowLeverRevenue')}=${levers.revenuePct}%`,
    `${tr(t, 'studio.cashflowLeverFixedCost')}=${levers.fixedCostPct}%`,
    `${tr(t, 'studio.cashflowLeverCapex')}=${levers.capexPct}%`,
  ]
  if (levers.showArSlider) {
    const signed = levers.arDaysDelta > 0 ? `+${levers.arDaysDelta}` : String(levers.arDaysDelta)
    inputParts.push(`${tr(t, 'studio.cashflowLeverArDays')}=${trParams(t, 'studio.cashflowLeverArDaysUnit', { n: signed })}`)
  }
  const metricsSummary = evaluated.strategies
    .map((s) => {
      const paybackText = formatPaybackText(s.summary, periodUnit, t)
      return trParams(t, 'studio.cashflowDraftStrategy', {
        label: s.label,
        minCash: formatMoney(s.summary.min_cash, currency),
        fundingNeed: formatMoney(s.summary.peak_funding_need, currency),
        payback: paybackText,
      })
    })
    .join('; ')
  return trParams(t, 'studio.cashflowDraft', {
    inputs: inputParts.join(', '),
    metrics: metricsSummary,
  })
}

function evaluateFromStudioCashflow(
  data: StudioCashflowData,
  revenuePct: number,
  fixedCostPct: number,
  capexPct: number,
  arDaysDelta: number,
  arDaysDeltaStrategyId?: string,
): { readonly evaluated: CashflowEvaluationResult | null; readonly error: string | null } {
  try {
    return {
      evaluated: evaluateCashflowModel(
        {
          schema: data.schema,
          currency: data.currency,
          period_unit: data.period_unit,
          horizon_periods: data.horizon_periods,
          opening_cash_basis_ref: data.opening_cash_basis_ref,
          safety_buffer_basis_ref: data.safety_buffer_basis_ref,
          strategies: data.strategies,
        },
        {
          opening_cash: data.opening_cash,
          safety_buffer: data.safety_buffer,
        },
        {
          revenueScale: revenuePct / 100,
          fixedCostScale: fixedCostPct / 100,
          capexScale: capexPct / 100,
          ...(arDaysDelta !== 0 ? { arDaysDelta, ...(arDaysDeltaStrategyId ? { arDaysDeltaStrategyId } : {}) } : {}),
        },
      ),
      error: null,
    }
  } catch (error) {
    return {
      evaluated: null,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

function CashflowReadoutPanel(props: {
  readonly t: Translator
  readonly evaluated: CashflowEvaluationResult
  readonly periodIdx: number
}): ReactElement {
  const { t, evaluated, periodIdx } = props
  const periodLabel = formatPeriodToken(periodIdx + 1, evaluated.period_unit, t)
  return (
    <div className="bsim-cashflow-readout" role="status" aria-live="polite">
      <strong>{periodLabel}</strong>
      {evaluated.strategies.map((strategy, idx) => {
        const pt = strategy.series[periodIdx]
        if (!pt) return null
        const color = STRATEGY_COLORS[idx % STRATEGY_COLORS.length] ?? 'var(--dsw-alias-state-business-primary)'
        return (
          <div key={strategy.id} className="bsim-cashflow-readout-row">
            <span className="bsim-cashflow-legend-item">
              <span className="bsim-cashflow-swatch" style={{ background: color }} />
              <strong>{strategy.label}</strong>
            </span>
            <span>{`${tr(t, 'studio.cashflowReadoutRevenue')}: ${formatMoney(pt.revenue, evaluated.currency)}`}</span>
            <span>{`${tr(t, 'studio.cashflowReadoutEbitda')}: ${formatMoney(pt.ebitda, evaluated.currency)}`}</span>
            <span>{`${tr(t, 'studio.cashflowReadoutWc')}: ${formatMoney(pt.working_capital_delta, evaluated.currency)}`}</span>
            <span>{`${tr(t, 'studio.cashflowReadoutNet')}: ${formatMoney(pt.net_cash_flow, evaluated.currency)}`}</span>
            <span>{`${tr(t, 'studio.cashflowReadoutEnding')}: ${formatMoney(pt.ending_cash, evaluated.currency)}`}</span>
          </div>
        )
      })}
    </div>
  )
}

function CashflowChartSvg(props: {
  readonly t: Translator
  readonly evaluated: CashflowEvaluationResult
  readonly activeIdx: number | null
  readonly onSelectIdx: (idx: number | null) => void
}): ReactElement {
  const { evaluated, activeIdx, onSelectIdx } = props
  const allValues: number[] = [0, evaluated.opening_cash]
  if (evaluated.safety_buffer > 0) allValues.push(evaluated.safety_buffer)
  for (const strategy of evaluated.strategies) {
    for (const point of strategy.series) allValues.push(point.ending_cash)
  }
  const minVal = Math.min(...allValues)
  const maxVal = Math.max(...allValues)
  const maxLabel = Math.round(maxVal).toLocaleString('en-US')
  const minLabel = Math.round(minVal).toLocaleString('en-US')
  const padLeft = Math.max(MIN_PAD_LEFT, Math.ceil(Math.max(maxLabel.length, minLabel.length) * 6.5) + 14)
  const span = Math.max(1, maxVal - minVal)
  const plotW = SVG_WIDTH - padLeft - PAD_RIGHT
  const plotH = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM
  const totalPeriods = Math.max(1, evaluated.horizon_periods)
  const xFor = (periodIndex: number): number => {
    if (totalPeriods <= 1) return padLeft
    return padLeft + (periodIndex / (totalPeriods - 1)) * plotW
  }
  const yFor = (val: number): number => PAD_TOP + (1 - (val - minVal) / span) * plotH
  const zeroY = yFor(0)
  const bufferY = evaluated.safety_buffer > 0 ? yFor(evaluated.safety_buffer) : null
  const clampedIdx = activeIdx !== null ? Math.min(totalPeriods - 1, Math.max(0, activeIdx)) : null
  const stepW = totalPeriods > 1 ? plotW / (totalPeriods - 1) : plotW

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      onSelectIdx(clampedIdx === null ? 0 : Math.min(totalPeriods - 1, clampedIdx + 1))
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      onSelectIdx(clampedIdx === null ? 0 : Math.max(0, clampedIdx - 1))
    } else if (event.key === 'Home') {
      event.preventDefault()
      onSelectIdx(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      onSelectIdx(totalPeriods - 1)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onSelectIdx(null)
    }
  }

  return (
    <div className="bsim-cashflow-chart">
      <div
        className="bsim-cashflow-chart-frame"
        role="region"
        tabIndex={0}
        aria-label={tr(props.t, 'studio.cashflowChartLabel')}
        onKeyDown={handleKeyDown}
        onFocus={() => { if (clampedIdx === null) onSelectIdx(0) }}
        onMouseLeave={() => { onSelectIdx(null) }}
      >
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          width="100%"
          height="180"
          role="img"
          aria-label={tr(props.t, 'studio.cashflowChartLabel')}
        >
          <line
            x1={padLeft}
            y1={zeroY}
            x2={SVG_WIDTH - PAD_RIGHT}
            y2={zeroY}
            stroke="var(--dsw-alias-border-l2)"
            strokeDasharray="4 3"
            strokeWidth="1"
          />
          {bufferY !== null
            ? (
              <line
                x1={padLeft}
                y1={bufferY}
                x2={SVG_WIDTH - PAD_RIGHT}
                y2={bufferY}
                stroke="var(--dsw-alias-state-warn-primary)"
                strokeDasharray="2 3"
                strokeWidth="1"
              />
            )
            : null}
          {clampedIdx !== null
            ? (
              <line
                x1={xFor(clampedIdx).toFixed(1)}
                y1={PAD_TOP}
                x2={xFor(clampedIdx).toFixed(1)}
                y2={SVG_HEIGHT - PAD_BOTTOM}
                stroke="var(--dsw-alias-border-l4)"
                strokeDasharray="2 2"
                strokeWidth="1"
              />
            )
            : null}
          <text x={padLeft - 6} y={PAD_TOP + 10} textAnchor="end" fontSize="10" fill="var(--dsw-alias-label-tertiary)">
            {maxLabel}
          </text>
          <text x={padLeft - 6} y={SVG_HEIGHT - PAD_BOTTOM} textAnchor="end" fontSize="10" fill="var(--dsw-alias-label-tertiary)">
            {minLabel}
          </text>
          <text x={padLeft} y={SVG_HEIGHT - 6} fontSize="10" fill="var(--dsw-alias-label-tertiary)">
            {formatPeriodToken(1, evaluated.period_unit, props.t)}
          </text>
          <text x={SVG_WIDTH - PAD_RIGHT} y={SVG_HEIGHT - 6} textAnchor="end" fontSize="10" fill="var(--dsw-alias-label-tertiary)">
            {formatPeriodToken(totalPeriods, evaluated.period_unit, props.t)}
          </text>
          {evaluated.strategies.map((strategy: CashflowComputedStrategy, idx: number) => {
            const stroke = STRATEGY_COLORS[idx % STRATEGY_COLORS.length] ?? 'var(--dsw-alias-state-business-primary)'
            const pts = strategy.series
              .map((pt, ptIdx) => `${xFor(ptIdx).toFixed(1)},${yFor(pt.ending_cash).toFixed(1)}`)
              .join(' ')
            const troughIdx = Math.max(0, strategy.summary.cash_trough_period - 1)
            const troughPt = strategy.series[troughIdx]
            const hoverPt = clampedIdx !== null ? strategy.series[clampedIdx] : undefined
            return (
              <g key={strategy.id}>
                <polyline fill="none" stroke={stroke} strokeWidth="2" points={pts} />
                {troughPt
                  ? <circle cx={xFor(troughIdx).toFixed(1)} cy={yFor(troughPt.ending_cash).toFixed(1)} r="3.5" fill={stroke} />
                  : null}
                {hoverPt && clampedIdx !== null
                  ? <circle cx={xFor(clampedIdx).toFixed(1)} cy={yFor(hoverPt.ending_cash).toFixed(1)} r="5" fill={stroke} />
                  : null}
              </g>
            )
          })}
          {Array.from({ length: totalPeriods }, (_, idx) => {
            const left = totalPeriods > 1 ? Math.max(padLeft, xFor(idx) - stepW / 2) : padLeft
            const right = totalPeriods > 1 ? Math.min(SVG_WIDTH - PAD_RIGHT, xFor(idx) + stepW / 2) : SVG_WIDTH - PAD_RIGHT
            return (
              <rect
                key={`hit-${idx}`}
                data-period-idx={idx}
                x={left.toFixed(1)}
                y={PAD_TOP}
                width={Math.max(4, right - left).toFixed(1)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => { onSelectIdx(idx) }}
                onClick={() => { onSelectIdx(idx) }}
              />
            )
          })}
        </svg>
      </div>
      <div className="bsim-cashflow-legend">
        {evaluated.strategies.map((strategy: CashflowComputedStrategy, idx: number) => {
          const color = STRATEGY_COLORS[idx % STRATEGY_COLORS.length] ?? 'var(--dsw-alias-state-business-primary)'
          return (
            <span key={strategy.id} className="bsim-cashflow-legend-item">
              <span className="bsim-cashflow-swatch" style={{ background: color }} />
              {strategy.label}
            </span>
          )
        })}
      </div>
      {clampedIdx !== null
        ? CashflowReadoutPanel({ t: props.t, evaluated, periodIdx: clampedIdx })
        : <div className="bsim-cashflow-hint">{tr(props.t, 'studio.cashflowHoverHint')}</div>}
    </div>
  )
}

function CashflowStrategyRows(props: {
  readonly t: Translator
  readonly evaluated: CashflowEvaluationResult
  readonly cashflow: StudioCashflowData
  readonly basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
  readonly sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  readonly studioCondRefs?: readonly string[] | undefined
  readonly sessionId?: string | null | undefined
  readonly runPath?: string | null | undefined
  readonly openDocument?: OpenDocumentFn | undefined
}): ReactElement {
  const { t, evaluated, cashflow } = props
  const inputById = new Map(cashflow.strategies.map(s => [s.id, s]))
  return (
    <tbody>
      {evaluated.strategies.map((s) => {
        const inputStrat = inputById.get(s.id)
        const risk = riskBadgeForStrategy(s.summary, evaluated.safety_buffer, evaluated.currency, t)
        const condRefs = resolveStrategyConditionalRefs(cashflow, inputStrat, props.basisMap, props.studioCondRefs)
        return (
          <tr key={s.id}>
            <td>
              <strong>{s.label}</strong>
              {s.basis_refs.length > 0 || condRefs.length > 0
                ? (
                  <div className="bsim-cashflow-refs">
                    {s.basis_refs.map(refId => (
                      <BasisRefChip
                        key={`${s.id}-${refId}`}
                        t={t}
                        refId={refId}
                        basisMap={props.basisMap}
                        sourceMap={props.sourceMap}
                        sessionId={props.sessionId}
                        runPath={props.runPath}
                        openDocument={props.openDocument}
                      />
                    ))}
                    {condRefs.length > 0
                      ? (
                        <Tag tone="warn">
                          {trParams(t, 'studio.conditionalRefsBadge', { refs: condRefs.join(', ') })}
                        </Tag>
                      )
                      : null}
                  </div>
                )
                : null}
              {s.assumptions_note ? <div className="bsim-sens-sub">{s.assumptions_note}</div> : null}
            </td>
            <td><Tag tone={risk.tone}>{risk.label}</Tag></td>
            <td>{formatMoney(s.summary.min_cash, evaluated.currency)}</td>
            <td>{formatPeriodToken(s.summary.cash_trough_period, evaluated.period_unit, t)}</td>
            <td>{formatMoney(s.summary.peak_funding_need, evaluated.currency)}</td>
            <td>{formatPaybackText(s.summary, evaluated.period_unit, t)}</td>
            <td>{formatMoney(s.summary.cumulative_net_cash, evaluated.currency)}</td>
            <td>{formatMoney(s.summary.tco_total, evaluated.currency)}</td>
          </tr>
        )
      })}
    </tbody>
  )
}

/** Return true when `studio` contains a non-empty `multi-period-cashflow` projection. */
export function hasCashflowLabData(studio?: StudioData | null): boolean {
  const cashflow = studio?.model?.cashflow
  return Boolean(cashflow && Array.isArray(cashflow.strategies) && cashflow.strategies.length > 0)
}

export interface StudioLabHeaderProps {
  title: string
  labProps: StudioLabProps
  localFilled: boolean
  onLocalFilled: () => void
  onReset: () => void
  buildDraft: () => string
}

/** Shared read-only lab card header with reset and draft handoff controls. */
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

/** Read-only interactive multi-period cashflow & TCO comparison lab inside Decision Studio. */
export function CashflowLab(props: StudioLabProps): ReactElement | null {
  const t = props.t
  const cashflow = props.studio?.model?.cashflow
  const [revenuePct, setRevenuePct] = useState(100)
  const [fixedCostPct, setFixedCostPct] = useState(100)
  const [capexPct, setCapexPct] = useState(100)
  const [arDaysDelta, setArDaysDelta] = useState(0)
  const [activeStrategyId, setActiveStrategyId] = useState<string | null>(null)
  const [selectedPeriodIdx, setSelectedPeriodIdx] = useState<number | null>(null)
  const [localDraftSent, setLocalDraftSent] = useState(false)
  const runPathRef = useRef(props.runPath)

  useEffect(() => {
    if (runPathRef.current !== props.runPath) {
      runPathRef.current = props.runPath
      setRevenuePct(100)
      setFixedCostPct(100)
      setCapexPct(100)
      setArDaysDelta(0)
      setActiveStrategyId(null)
      setSelectedPeriodIdx(null)
      setLocalDraftSent(false)
    }
  }, [props.runPath])

  if (!cashflow || cashflow.strategies.length === 0) return null
  const defaultStrategy = cashflow.strategies.find(s => s.id === 'base') ?? cashflow.strategies[0]
  const activeStrategy = (activeStrategyId ? cashflow.strategies.find(s => s.id === activeStrategyId) : undefined) ?? defaultStrategy
  const showArSlider = hasWorkingCapitalTerms(activeStrategy)
  const effectiveArDelta = showArSlider ? arDaysDelta : 0
  const result = evaluateFromStudioCashflow(cashflow, revenuePct, fixedCostPct, capexPct, effectiveArDelta, activeStrategy?.id)
  if (!result.evaluated) {
    return result.error
      ? (
        <section className={`bsim-card bsim-whatif-lab bsim-cashflow-lab ${studioStyles.studioSection}`}>
          <p className="bsim-note bsim-note--error">{result.error}</p>
        </section>
      )
      : null
  }
  const evaluated = result.evaluated
  const strained = findProfitCashStrained(evaluated)
  const horizonLabel = trParams(t, 'studio.cashflowHorizon', {
    periods: evaluated.horizon_periods,
    unit: evaluated.period_unit === 'quarter' ? tr(t, 'studio.cashflowUnitQuarter') : tr(t, 'studio.cashflowUnitMonth'),
    currency: evaluated.currency,
  })
  const levers = [
    {
      id: 'bsim-cf-rev',
      key: 'revenuePct',
      label: tr(t, 'studio.cashflowLeverRevenue'),
      value: revenuePct,
      display: `${revenuePct}%`,
      min: 50,
      max: 150,
      step: 5,
      onChange: setRevenuePct,
    },
    {
      id: 'bsim-cf-opex',
      key: 'fixedCostPct',
      label: tr(t, 'studio.cashflowLeverFixedCost'),
      value: fixedCostPct,
      display: `${fixedCostPct}%`,
      min: 50,
      max: 150,
      step: 5,
      onChange: setFixedCostPct,
    },
    {
      id: 'bsim-cf-capex',
      key: 'capexPct',
      label: tr(t, 'studio.cashflowLeverCapex'),
      value: capexPct,
      display: `${capexPct}%`,
      min: 50,
      max: 150,
      step: 5,
      onChange: setCapexPct,
    },
  ]
  if (showArSlider) {
    const signed = arDaysDelta > 0 ? `+${arDaysDelta}` : String(arDaysDelta)
    levers.push({
      id: 'bsim-cf-ar',
      key: 'arDaysDelta',
      label: tr(t, 'studio.cashflowLeverArDays'),
      value: arDaysDelta,
      display: trParams(t, 'studio.cashflowLeverArDaysUnit', { n: signed }),
      min: -60,
      max: 60,
      step: 5,
      onChange: setArDaysDelta,
    })
  }

  return (
    <section className={`bsim-card bsim-whatif-lab bsim-cashflow-lab ${studioStyles.studioSection}`}>
      {renderStudioLabHeader({
        title: tr(t, 'studio.cashflowTitle'),
        labProps: props,
        localFilled: localDraftSent,
        onLocalFilled: () => { setLocalDraftSent(true) },
        onReset: () => {
          setRevenuePct(100)
          setFixedCostPct(100)
          setCapexPct(100)
          setArDaysDelta(0)
        },
        buildDraft: () => buildCashflowDraft(
          t,
          evaluated.currency,
          evaluated.period_unit,
          { revenuePct, fixedCostPct, capexPct, arDaysDelta: effectiveArDelta, showArSlider },
          evaluated,
        ),
      })}

      <div className="bsim-cashflow-meta">
        <span>{horizonLabel}</span>
        <span>
          {`${tr(t, 'studio.cashflowOpeningCash')}: ${formatMoney(evaluated.opening_cash, evaluated.currency)} `}
          <BasisRefChip
            t={t}
            refId={cashflow.opening_cash_basis_ref}
            basisMap={props.basisMap}
            sourceMap={props.sourceMap}
            sessionId={props.sessionId}
            runPath={props.runPath}
            openDocument={props.openDocument}
          />
        </span>
        {(cashflow.safety_buffer_basis_ref || evaluated.safety_buffer > 0)
          ? (
            <span>
              {`${tr(t, 'studio.cashflowSafetyBuffer')}: ${formatMoney(evaluated.safety_buffer, evaluated.currency)}`}
              {cashflow.safety_buffer_basis_ref
                ? (
                  <>
                    {' '}
                    <BasisRefChip
                      t={t}
                      refId={cashflow.safety_buffer_basis_ref}
                      basisMap={props.basisMap}
                      sourceMap={props.sourceMap}
                      sessionId={props.sessionId}
                      runPath={props.runPath}
                      openDocument={props.openDocument}
                    />
                  </>
                )
                : null}
            </span>
          )
          : null}
      </div>

      {cashflow.strategies.length > 1
        ? (
          <div className="bsim-preset-row" role="group" aria-label={tr(t, 'studio.cashflowActiveStrategy')}>
            <span className="bsim-preset-label">{tr(t, 'studio.cashflowActiveStrategy')}</span>
            {cashflow.strategies.map((strat) => {
              const isActive = strat.id === activeStrategy?.id
              const cls = isActive ? 'bsim-preset-pill bsim-preset-pill--active' : 'bsim-preset-pill'
              return (
                <button
                  key={strat.id}
                  type="button"
                  className={cls}
                  data-cashflow-strategy={strat.id}
                  aria-pressed={isActive}
                  onClick={() => {
                    setActiveStrategyId(strat.id)
                    if (!hasWorkingCapitalTerms(strat)) setArDaysDelta(0)
                  }}
                >
                  {strat.label}
                </button>
              )
            })}
          </div>
        )
        : null}

      {strained.length > 0
        ? (
          <div className="bsim-cashflow-insight" role="note">
            {trParams(t, 'studio.cashflowProfitCashDivergence', {
              detail: strained.map(item => trParams(t, 'studio.cashflowProfitCashItem', {
                label: item.strategy.label,
                ebitda: formatMoney(item.totalEbitda, evaluated.currency),
                minCash: formatMoney(item.strategy.summary.min_cash, evaluated.currency),
                period: formatPeriodToken(item.strategy.summary.cash_trough_period, evaluated.period_unit, t),
              })).join(' · '),
            })}
          </div>
        )
        : null}

      {CashflowChartSvg({
        t,
        evaluated,
        activeIdx: selectedPeriodIdx,
        onSelectIdx: setSelectedPeriodIdx,
      })}

      <div className="bsim-table-wrap">
        <table className="bsim-table">
          <thead>
            <tr>
              <th>{tr(t, 'studio.cashflowStrategyCol')}</th>
              <th>{tr(t, 'studio.cashflowRiskCol')}</th>
              <th title="cf.min_cash.v1">{tr(t, 'studio.cashflowMinCashCol')}</th>
              <th title="cf.cash_trough_period.v1">{tr(t, 'studio.cashflowTroughCol')}</th>
              <th title="cf.peak_funding_need.v1">{tr(t, 'studio.cashflowFundingCol')}</th>
              <th title="cf.payback_period.v1">{tr(t, 'studio.cashflowPaybackCol')}</th>
              <th title="cf.cumulative_net_cash.v1">{tr(t, 'studio.cashflowCumNetCol')}</th>
              <th title="cf.tco_total.v1">{tr(t, 'studio.cashflowTcoCol')}</th>
            </tr>
          </thead>
          {CashflowStrategyRows({
            t,
            evaluated,
            cashflow,
            basisMap: props.basisMap,
            sourceMap: props.sourceMap,
            studioCondRefs: props.studio?.conditional_refs,
            sessionId: props.sessionId,
            runPath: props.runPath,
            openDocument: props.openDocument,
          })}
        </table>
      </div>

      <div className="bsim-slider-grid">
        {levers.map(lever => (
          <div key={lever.id} className="bsim-slider-item">
            <div className="bsim-slider-head">
              <label htmlFor={lever.id}>{lever.label}</label>
              <strong>{lever.display}</strong>
            </div>
            <input
              id={lever.id}
              data-lever={lever.key}
              aria-label={lever.label}
              aria-valuetext={lever.display}
              type="range"
              min={String(lever.min)}
              max={String(lever.max)}
              step={String(lever.step)}
              value={String(lever.value)}
              onChange={(event) => {
                const nextVal = Number(event.target.value)
                if (Number.isFinite(nextVal)) lever.onChange(nextVal)
              }}
            />
          </div>
        ))}
      </div>
    </section>
  )
}
