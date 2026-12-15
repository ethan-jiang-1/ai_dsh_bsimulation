import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  evaluateCashflowModel,
  type CashflowComputedStrategy,
  type CashflowEvaluationResult,
  type StudioCashflowData,
} from '../../shared/methods/multi-period-cashflow.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import type { StudioData, StudioLabProps, Translator } from '../contract/types.ts'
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

function formatMoney(amount: number, currency: string): string {
  return `${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`
}

function buildCashflowDraft(
  t: Translator,
  currency: string,
  periodUnit: 'month' | 'quarter',
  levers: { readonly revenuePct: number; readonly fixedCostPct: number; readonly capexPct: number },
  evaluated: CashflowEvaluationResult,
): string {
  const inputsSummary = [
    `${tr(t, 'studio.cashflowLeverRevenue')}=${levers.revenuePct}%`,
    `${tr(t, 'studio.cashflowLeverFixedCost')}=${levers.fixedCostPct}%`,
    `${tr(t, 'studio.cashflowLeverCapex')}=${levers.capexPct}%`,
  ].join(', ')
  const metricsSummary = evaluated.strategies
    .map((s) => {
      const paybackText = formatPeriodToken(s.summary.payback_period, periodUnit, t)
      return trParams(t, 'studio.cashflowDraftStrategy', {
        label: s.label,
        minCash: formatMoney(s.summary.min_cash, currency),
        fundingNeed: formatMoney(s.summary.peak_funding_need, currency),
        payback: paybackText,
      })
    })
    .join('; ')
  return trParams(t, 'studio.cashflowDraft', {
    inputs: inputsSummary,
    metrics: metricsSummary,
  })
}

function evaluateFromStudioCashflow(
  data: StudioCashflowData,
  revenuePct: number,
  fixedCostPct: number,
  capexPct: number,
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

function CashflowChartSvg(props: {
  t: Translator
  evaluated: CashflowEvaluationResult
}): ReactElement {
  const { evaluated } = props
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

  return (
    <div className="bsim-cashflow-chart">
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
        <text
          x={padLeft - 6}
          y={PAD_TOP + 10}
          textAnchor="end"
          fontSize="10"
          fill="var(--dsw-alias-label-tertiary)"
        >
          {maxLabel}
        </text>
        <text
          x={padLeft - 6}
          y={SVG_HEIGHT - PAD_BOTTOM}
          textAnchor="end"
          fontSize="10"
          fill="var(--dsw-alias-label-tertiary)"
        >
          {minLabel}
        </text>
        <text
          x={padLeft}
          y={SVG_HEIGHT - 6}
          fontSize="10"
          fill="var(--dsw-alias-label-tertiary)"
        >
          {formatPeriodToken(1, evaluated.period_unit, props.t)}
        </text>
        <text
          x={SVG_WIDTH - PAD_RIGHT}
          y={SVG_HEIGHT - 6}
          textAnchor="end"
          fontSize="10"
          fill="var(--dsw-alias-label-tertiary)"
        >
          {formatPeriodToken(totalPeriods, evaluated.period_unit, props.t)}
        </text>
        {evaluated.strategies.map((strategy: CashflowComputedStrategy, idx: number) => {
          const stroke = STRATEGY_COLORS[idx % STRATEGY_COLORS.length] ?? 'var(--dsw-alias-state-business-primary)'
          const pts = strategy.series
            .map((pt, ptIdx) => `${xFor(ptIdx).toFixed(1)},${yFor(pt.ending_cash).toFixed(1)}`)
            .join(' ')
          const troughIdx = Math.max(0, strategy.summary.cash_trough_period - 1)
          const troughPt = strategy.series[troughIdx]
          return (
            <g key={strategy.id}>
              <polyline
                fill="none"
                stroke={stroke}
                strokeWidth="2"
                points={pts}
              />
              {troughPt
                ? (
                  <circle
                    cx={xFor(troughIdx).toFixed(1)}
                    cy={yFor(troughPt.ending_cash).toFixed(1)}
                    r="3.5"
                    fill={stroke}
                  />
                )
                : null}
            </g>
          )
        })}
      </svg>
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
    </div>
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
  const [localDraftSent, setLocalDraftSent] = useState(false)
  const runPathRef = useRef(props.runPath)

  useEffect(() => {
    if (runPathRef.current !== props.runPath) {
      runPathRef.current = props.runPath
      setRevenuePct(100)
      setFixedCostPct(100)
      setCapexPct(100)
      setLocalDraftSent(false)
    }
  }, [props.runPath])

  if (!cashflow || cashflow.strategies.length === 0) return null
  const result = evaluateFromStudioCashflow(cashflow, revenuePct, fixedCostPct, capexPct)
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

  const horizonLabel = trParams(t, 'studio.cashflowHorizon', {
    periods: evaluated.horizon_periods,
    unit: evaluated.period_unit === 'quarter'
      ? tr(t, 'studio.cashflowUnitQuarter')
      : tr(t, 'studio.cashflowUnitMonth'),
    currency: evaluated.currency,
  })
  const levers = [
    {
      id: 'bsim-cf-rev',
      label: tr(t, 'studio.cashflowLeverRevenue'),
      value: revenuePct,
      onChange: setRevenuePct,
    },
    {
      id: 'bsim-cf-opex',
      label: tr(t, 'studio.cashflowLeverFixedCost'),
      value: fixedCostPct,
      onChange: setFixedCostPct,
    },
    {
      id: 'bsim-cf-capex',
      label: tr(t, 'studio.cashflowLeverCapex'),
      value: capexPct,
      onChange: setCapexPct,
    },
  ] as const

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
        },
        buildDraft: () => buildCashflowDraft(
          t,
          evaluated.currency,
          evaluated.period_unit,
          { revenuePct, fixedCostPct, capexPct },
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

      <CashflowChartSvg t={t} evaluated={evaluated} />

      <div className="bsim-table-wrap">
        <table className="bsim-table">
          <thead>
            <tr>
              <th>{tr(t, 'studio.cashflowStrategyCol')}</th>
              <th title="cf.min_cash.v1">{tr(t, 'studio.cashflowMinCashCol')}</th>
              <th title="cf.cash_trough_period.v1">{tr(t, 'studio.cashflowTroughCol')}</th>
              <th title="cf.peak_funding_need.v1">{tr(t, 'studio.cashflowFundingCol')}</th>
              <th title="cf.payback_period.v1">{tr(t, 'studio.cashflowPaybackCol')}</th>
              <th title="cf.cumulative_net_cash.v1">{tr(t, 'studio.cashflowCumNetCol')}</th>
              <th title="cf.tco_total.v1">{tr(t, 'studio.cashflowTcoCol')}</th>
            </tr>
          </thead>
          <tbody>
            {evaluated.strategies.map(s => (
              <tr key={s.id}>
                <td><strong>{s.label}</strong></td>
                <td>{formatMoney(s.summary.min_cash, evaluated.currency)}</td>
                <td>{formatPeriodToken(s.summary.cash_trough_period, evaluated.period_unit, t)}</td>
                <td>{formatMoney(s.summary.peak_funding_need, evaluated.currency)}</td>
                <td>{formatPeriodToken(s.summary.payback_period, evaluated.period_unit, t)}</td>
                <td>{formatMoney(s.summary.cumulative_net_cash, evaluated.currency)}</td>
                <td>{formatMoney(s.summary.tco_total, evaluated.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bsim-slider-grid">
        {levers.map(lever => (
          <div key={lever.id} className="bsim-slider-item">
            <div className="bsim-slider-head">
              <label htmlFor={lever.id}>{lever.label}</label>
              <strong>{`${lever.value}%`}</strong>
            </div>
            <input
              id={lever.id}
              aria-label={lever.label}
              type="range"
              min="50"
              max="150"
              step="5"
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
