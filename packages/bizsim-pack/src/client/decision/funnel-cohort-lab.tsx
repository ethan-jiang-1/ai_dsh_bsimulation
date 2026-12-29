/**
 * Read-only interactive `funnel-cohort` Decision Studio lab (`bizsim.studio.lab`).
 * Renders GMV->profit waterfall, unit-cohort payback cross, retention heatmap strip,
 * reverse-breakeven redline badge, one-click stress provocation, and dual inputs.
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  evaluateFunnelCohortModel,
  FUNNEL_COHORT_METHOD_ID,
  type FunnelCohortComputedStrategy,
  type StudioFunnelCohortData,
} from '../../shared/methods/funnel-cohort.ts'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import type { StudioData, StudioLabProps, Translator } from '../contract/types.ts'
import {
  buildStrategyPresets,
  formatCurrencyAmount,
  renderLabEvalError,
  StudioLabShell,
  SvgCartesianFrame,
  SvgWaterfallChart,
  type DualLeverSpec,
  type LabKpiItem,
  type WaterfallStep,
} from './chart-kit.tsx'

/** Return true when `studio` contains a non-empty `funnel-cohort` payload. */
export function hasFunnelCohortLabData(studio?: StudioData | null): boolean {
  const fc = studio?.model?.funnelCohort
  return Boolean(fc && Array.isArray(fc.strategies) && fc.strategies.length > 0)
}

function buildWaterfallSteps(t: Translator, strat: FunnelCohortComputedStrategy): WaterfallStep[] {
  let grossGmv = 0
  let netGmv = 0
  let cmFirst = 0
  for (const row of strat.calendar) {
    grossGmv += row.new_gross_gmv
    netGmv += row.new_net_gmv
    cmFirst += row.cm_first
  }
  const returnsDrag = -(grossGmv - netGmv)
  const cogsAndFees = -(netGmv - cmFirst)
  return [
    { id: 'gross_gmv', label: tr(t, 'studio.fc.wfGrossGmv'), value: grossGmv, kind: 'start' },
    { id: 'returns', label: tr(t, 'studio.fc.wfReturns'), value: returnsDrag, kind: 'delta' },
    { id: 'fees_cogs', label: tr(t, 'studio.fc.wfFeesCogs'), value: cogsAndFees, kind: 'delta' },
    { id: 'ad_spend', label: tr(t, 'studio.fc.wfAdSpend'), value: -strat.summary.total_spend, kind: 'delta' },
    { id: 'net_profit', label: tr(t, 'studio.fc.wfNetProfit'), value: strat.summary.first_order_net_profit, kind: 'total' },
  ]
}

function CohortPaybackSvg(props: {
  readonly t: Translator
  readonly strategy: FunnelCohortComputedStrategy
  readonly currency: string
}): ReactElement | null {
  const { t, strategy, currency } = props
  const pts = strategy.unit_cohort
  if (pts.length === 0) return null
  const netCac = strategy.summary.true_net_cac ?? 0
  const width = 560
  const height = 160
  const padLeft = 56
  const padRight = 14
  const padTop = 16
  const padBottom = 24
  const vals = [0, netCac, ...pts.map(p => p.ltv_per_net_buyer ?? 0)]
  const minVal = Math.min(...vals)
  const maxVal = Math.max(...vals)
  const span = Math.max(1, maxVal - minVal)
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom
  const xFor = (idx: number): number => (pts.length <= 1 ? padLeft : padLeft + (idx / (pts.length - 1)) * plotW)
  const yFor = (v: number): number => padTop + ((maxVal - v) / span) * plotH
  const d = pts
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xFor(idx).toFixed(1)} ${yFor(pt.ltv_per_net_buyer ?? 0).toFixed(1)}`)
    .join(' ')

  return (
    <SvgCartesianFrame
      title={tr(t, 'studio.fc.cohortTitle')}
      ariaLabel={tr(t, 'studio.fc.cohortTitle')}
      width={width}
      height={height}
      itemCount={pts.length}
      activeIdx={null}
      yAxis={{
        padLeft,
        padTop,
        padBottom,
        maxLabel: Math.round(maxVal).toLocaleString('en-US'),
        minLabel: Math.round(minVal).toLocaleString('en-US'),
      }}
    >
      {netCac > 0
        ? (
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={yFor(netCac)}
            y2={yFor(netCac)}
            stroke="var(--dsw-alias-state-error-primary)"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          >
            <title>{`${tr(t, 'studio.fc.trueNetCac')}: ${formatCurrencyAmount(netCac, currency)}`}</title>
          </line>
        )
        : null}
      <path d={d} fill="none" stroke="var(--dsw-alias-state-business-primary)" strokeWidth="2.2" />
      {pts.map((pt, idx) => (
        <g key={pt.month}>
          <circle
            cx={xFor(idx)}
            cy={yFor(pt.ltv_per_net_buyer ?? 0)}
            r="3"
            fill="var(--dsw-alias-state-business-primary)"
          >
            <title>{`${trParams(t, 'studio.fc.monthN', { n: pt.month })}: ${formatCurrencyAmount(pt.ltv_per_net_buyer ?? 0, currency)}`}</title>
          </circle>
          {(idx === 0 || idx === pts.length - 1 || idx % 2 === 0)
            ? (
              <text x={xFor(idx)} y={height - 8} textAnchor="middle" fontSize="9.5" fill="var(--dsw-alias-label-secondary)">
                {trParams(t, 'studio.fc.monthN', { n: pt.month })}
              </text>
            )
            : null}
        </g>
      ))}
    </SvgCartesianFrame>
  )
}

function evaluateStudioFunnel(
  fc: StudioFunnelCohortData,
  returnRateDeltaPp: number,
  cacPct: number,
  repeatPct: number,
  aovPct: number,
) {
  if (!fc.rawInput) {
    return {
      evaluated: {
        schema: fc.schema,
        currency: fc.currency,
        horizon_months: fc.horizon_months,
        mode: fc.mode,
        solved_for_basis_ref: fc.solved_for_basis_ref,
        strategies: fc.strategies,
      },
      error: null,
    }
  }
  try {
    return {
      evaluated: evaluateFunnelCohortModel(fc.rawInput, {
        returnRateDeltaPp,
        cacMultiplier: cacPct / 100,
        repeatOrdersMultiplier: repeatPct / 100,
        aovMultiplier: aovPct / 100,
      }),
      error: null,
    }
  } catch (err: unknown) {
    return { evaluated: null, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Read-only interactive paid-acquisition funnel & cohort repurchase lab. */
export function FunnelCohortLab(props: StudioLabProps): ReactElement | null {
  const t = props.t
  const fc = props.studio?.model?.funnelCohort
  const [activeId, setActiveId] = useState<string | null>(null)
  const [returnRateDeltaPp, setReturnRateDeltaPp] = useState(0)
  const [cacPct, setCacPct] = useState(100)
  const [repeatPct, setRepeatPct] = useState(100)
  const [aovPct, setAovPct] = useState(100)
  const [localFilled, setLocalFilled] = useState(false)
  const runRef = useRef(props.runPath)

  useEffect(() => {
    if (runRef.current !== props.runPath) {
      runRef.current = props.runPath
      setActiveId(null)
      setReturnRateDeltaPp(0)
      setCacPct(100)
      setRepeatPct(100)
      setAovPct(100)
      setLocalFilled(false)
    }
  }, [props.runPath])

  if (!fc || fc.strategies.length === 0) return null
  const resetLevers = (): void => {
    setReturnRateDeltaPp(0)
    setCacPct(100)
    setRepeatPct(100)
    setAovPct(100)
  }
  const result = evaluateStudioFunnel(fc, returnRateDeltaPp, cacPct, repeatPct, aovPct)
  if (!result.evaluated) return renderLabEvalError(result.error, resetLevers, tr(t, 'studio.whatIfReset'))
  const evaluated = result.evaluated
  const activeStrat = (activeId ? evaluated.strategies.find(s => s.id === activeId) : undefined) ?? evaluated.strategies[0]
  if (!activeStrat) return null
  const rawInputStrat = fc.strategies.find(s => s.id === activeStrat.id) ?? fc.strategies[0]
  const rawInputSpec = fc.rawInput?.strategies.find(s => s.id === activeStrat.id) ?? fc.rawInput?.strategies[0]
  const retentionRates: readonly number[] = rawInputSpec?.retention_rates ?? []
  const sum = activeStrat.summary
  const ccy = evaluated.currency
  const na = tr(t, 'guide.kpi.na')

  const paybackText = sum.payback_kind === 'positive_from_start'
    ? tr(t, 'studio.fc.paybackPositive')
    : (sum.payback_kind === 'unrecovered' || sum.cac_payback_month === null
      ? tr(t, 'studio.fc.paybackUnrecovered')
      : trParams(t, 'studio.fc.monthN', { n: sum.cac_payback_month }))

  const reverseTag = sum.breakeven_repeat_orders_per_buyer === 0
    ? { tone: 'success' as const, label: tr(t, 'studio.fc.reverseAlreadyPaid') }
    : (sum.breakeven_repeat_orders_per_buyer === null
      ? { tone: 'danger' as const, label: tr(t, 'studio.fc.reverseUnachievable') }
      : {
        tone: 'warn' as const,
        label: trParams(t, 'studio.fc.reverseBadge', { orders: String(sum.breakeven_repeat_orders_per_buyer) }),
      })

  const kpis: LabKpiItem[] = [
    {
      id: 'fc.true_net_cac.v1',
      formulaRef: 'fc.true_net_cac.v1',
      label: tr(t, 'studio.fc.trueNetCac'),
      value: sum.true_net_cac !== null ? formatCurrencyAmount(sum.true_net_cac, ccy) : na,
    },
    {
      id: 'fc.first_order_net_roas.v1',
      formulaRef: 'fc.first_order_net_roas.v1',
      label: tr(t, 'studio.fc.firstNetRoas'),
      value: sum.first_order_net_roas !== null ? String(sum.first_order_net_roas) : na,
    },
    {
      id: 'fc.first_order_net_profit.v1',
      formulaRef: 'fc.first_order_net_profit.v1',
      label: tr(t, 'studio.fc.firstNetProfit'),
      value: formatCurrencyAmount(sum.first_order_net_profit, ccy),
      tone: sum.first_order_net_profit >= 0 ? 'success' : 'danger',
    },
    {
      id: 'fc.cac_payback_month.v1',
      formulaRef: 'fc.cac_payback_month.v1',
      label: tr(t, 'studio.fc.paybackMonth'),
      value: paybackText,
      tone: sum.payback_kind === 'unrecovered' ? 'danger' : 'success',
    },
    {
      id: 'fc.ltv_cac_ratio.v1',
      formulaRef: 'fc.ltv_cac_ratio.v1',
      label: tr(t, 'studio.fc.ltvCac'),
      value: sum.ltv_cac_ratio !== null ? `${sum.ltv_cac_ratio}x` : na,
    },
    {
      id: 'fc.blended_mer.v1',
      formulaRef: 'fc.blended_mer.v1',
      label: tr(t, 'studio.fc.blendedMer'),
      value: sum.blended_mer !== null ? String(sum.blended_mer) : na,
    },
  ]

  const levers: DualLeverSpec[] = [
    {
      id: 'bsim-fc-ret',
      dataKey: 'returnRateDeltaPp',
      label: tr(t, 'studio.fc.leverReturnPp'),
      value: returnRateDeltaPp,
      display: `${returnRateDeltaPp > 0 ? '+' : ''}${returnRateDeltaPp}pp`,
      min: -20,
      max: 30,
      step: 1,
      onChange: setReturnRateDeltaPp,
    },
    {
      id: 'bsim-fc-cac',
      dataKey: 'cacPct',
      label: tr(t, 'studio.fc.leverCacPct'),
      value: cacPct,
      display: `${cacPct}%`,
      min: 50,
      max: 180,
      step: 5,
      onChange: setCacPct,
    },
    {
      id: 'bsim-fc-rep',
      dataKey: 'repeatPct',
      label: tr(t, 'studio.fc.leverRepeatPct'),
      value: repeatPct,
      display: `${repeatPct}%`,
      min: 0,
      max: 250,
      step: 10,
      onChange: setRepeatPct,
    },
    {
      id: 'bsim-fc-aov',
      dataKey: 'aovPct',
      label: tr(t, 'studio.fc.leverAovPct'),
      value: aovPct,
      display: `${aovPct}%`,
      min: 60,
      max: 150,
      step: 5,
      onChange: setAovPct,
    },
  ]

  const stressActive = returnRateDeltaPp === 10 && cacPct === 100 && repeatPct === 100 && aovPct === 100
  const condRefs = [...new Set([
    ...(rawInputStrat?.conditional_refs ?? []),
    ...(props.studio?.conditional_refs ?? []),
    ...(fc.solved_for_basis_ref ? [fc.solved_for_basis_ref] : []),
  ])]

  return (
    <StudioLabShell
      methodId={FUNNEL_COHORT_METHOD_ID}
      title={tr(t, 'studio.fc.title')}
      labProps={props}
      localFilled={localFilled}
      onLocalFilled={() => { setLocalFilled(true) }}
      stressLabel={tr(t, 'studio.fc.stressLabel')}
      stressActive={stressActive}
      onStress={() => {
        setReturnRateDeltaPp(10)
        setCacPct(100)
        setRepeatPct(100)
        setAovPct(100)
      }}
      onReset={resetLevers}
      buildDraft={() => trParams(t, 'studio.fc.draft', {
        inputs: `${tr(t, 'studio.fc.leverReturnPp')}=${returnRateDeltaPp}pp, ${tr(t, 'studio.fc.leverCacPct')}=${cacPct}%, ${tr(t, 'studio.fc.leverRepeatPct')}=${repeatPct}%`,
        metrics: `${activeStrat.label}: ${tr(t, 'studio.fc.trueNetCac')}=${sum.true_net_cac ?? na} ${ccy}, ${tr(t, 'studio.fc.firstNetProfit')}=${formatCurrencyAmount(sum.first_order_net_profit, ccy)}, ${tr(t, 'studio.fc.paybackMonth')}=${paybackText}`,
      })}
      presets={buildStrategyPresets(tr(t, 'studio.fc.strategyLabel'), evaluated.strategies, activeStrat.id, setActiveId)}
      kpis={kpis}
      levers={levers}
      basisRefs={activeStrat.basis_refs}
      conditionalRefs={condRefs}
    >
      <div className="bsim-override-badges" data-fc-reverse-breakeven="true">
        <Tag tone={reverseTag.tone}>{reverseTag.label}</Tag>
      </div>
      <div className="bsim-studio-grid-2">
        <SvgWaterfallChart title={tr(t, 'studio.fc.waterfallTitle')} steps={buildWaterfallSteps(t, activeStrat)} currency={ccy} />
        <CohortPaybackSvg t={t} strategy={activeStrat} currency={ccy} />
      </div>
      {retentionRates.length > 0
        ? (
          <div className="bsim-chart-box">
            <div className="bsim-chart-title">{tr(t, 'studio.fc.retentionTitle')}</div>
            <div className="bsim-retention-strip" data-fc-retention-strip="true">
              {retentionRates.map((rate: number, idx: number) => {
                const pct = Math.round(rate * 100)
                const alpha = Math.max(8, Math.min(48, Math.round(rate * 48)))
                return (
                  <span
                    key={`ret-${idx}`}
                    className="bsim-retention-cell"
                    style={{ background: `color-mix(in srgb, var(--dsw-alias-state-business-primary) ${alpha}%, transparent)` }}
                  >
                    {`${trParams(t, 'studio.fc.monthN', { n: idx + 1 })} ${pct}%`}
                  </span>
                )
              })}
            </div>
          </div>
        )
        : null}
    </StudioLabShell>
  )
}
