/**
 * Read-only interactive `inventory-working-capital` Decision Studio lab (`bizsim.studio.lab`).
 * Renders stacked inventory + prepay + lagged AR working-capital band vs peak NWC redline,
 * stockout/slow-moving warning bar, one-click stress provocation, and dual inputs.
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  evaluateInventoryWorkingCapitalModel,
  INVENTORY_WC_METHOD_ID,
  type StudioInventoryWorkingCapitalData,
} from '../../shared/methods/inventory-working-capital.ts'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import type { StudioData, StudioLabProps, TagTone } from '../contract/types.ts'
import {
  buildStrategyPresets,
  formatCurrencyAmount,
  renderLabEvalError,
  StudioLabShell,
  SvgStackedAreaBand,
  type DualLeverSpec,
  type LabKpiItem,
  type StackedBandPeriod,
} from './chart-kit.tsx'

/** Return true when `studio` contains a non-empty `inventory-working-capital` payload. */
export function hasInventoryWcLabData(studio?: StudioData | null): boolean {
  const inv = studio?.model?.inventoryWorkingCapital
  return Boolean(inv && Array.isArray(inv.strategies) && inv.strategies.length > 0)
}

function evaluateStudioInventory(
  inv: StudioInventoryWorkingCapitalData,
  demandPct: number,
  prepayPct: number,
  leadDelay: number,
  clearancePct: number,
) {
  if (!inv.rawInput) {
    return {
      evaluated: {
        schema: inv.schema,
        currency: inv.currency,
        period_unit: inv.period_unit,
        horizon_periods: inv.horizon_periods,
        strategies: inv.strategies,
      },
      error: null,
    }
  }
  try {
    return {
      evaluated: evaluateInventoryWorkingCapitalModel(inv.rawInput, {
        demandMultiplier: demandPct / 100,
        prepayRatioOverride: prepayPct / 100,
        leadTimeDelayPeriods: leadDelay,
        clearancePriceMultiplier: clearancePct / 100,
      }),
      error: null,
    }
  } catch (err: unknown) {
    return { evaluated: null, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Read-only interactive inventory turnover & working-capital lab. */
export function InventoryWorkingCapitalLab(props: StudioLabProps): ReactElement | null {
  const t = props.t
  const inv = props.studio?.model?.inventoryWorkingCapital
  const basePrepayPct = Math.round((inv?.rawInput?.prepay_ratio ?? 0) * 100)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [demandPct, setDemandPct] = useState(100)
  const [prepayPct, setPrepayPct] = useState(basePrepayPct)
  const [leadDelay, setLeadDelay] = useState(0)
  const [clearancePct, setClearancePct] = useState(100)
  const [selectedPeriod, setSelectedPeriod] = useState<number | null>(null)
  const [localFilled, setLocalFilled] = useState(false)
  const runRef = useRef(props.runPath)
  const basePrepayRef = useRef(basePrepayPct)

  useEffect(() => {
    if (runRef.current !== props.runPath) {
      runRef.current = props.runPath
      basePrepayRef.current = basePrepayPct
      setActiveId(null)
      setDemandPct(100)
      setPrepayPct(basePrepayPct)
      setLeadDelay(0)
      setClearancePct(100)
      setSelectedPeriod(null)
      setLocalFilled(false)
    } else if (basePrepayRef.current !== basePrepayPct) {
      const prevBase = basePrepayRef.current
      basePrepayRef.current = basePrepayPct
      setPrepayPct(cur => (cur === prevBase ? basePrepayPct : cur))
    }
  }, [props.runPath, basePrepayPct])

  if (!inv || inv.strategies.length === 0) return null
  const resetLevers = (): void => {
    setDemandPct(100)
    setPrepayPct(basePrepayPct)
    setLeadDelay(0)
    setClearancePct(100)
    setSelectedPeriod(null)
  }
  const result = evaluateStudioInventory(inv, demandPct, prepayPct, leadDelay, clearancePct)
  if (!result.evaluated) return renderLabEvalError(result.error, resetLevers, tr(t, 'studio.whatIfReset'))
  const evaluated = result.evaluated
  const activeStrat = (activeId ? evaluated.strategies.find(s => s.id === activeId) : undefined) ?? evaluated.strategies[0]
  if (!activeStrat) return null
  const rawStrat = inv.strategies.find(s => s.id === activeStrat.id) ?? inv.strategies[0]
  const sum = activeStrat.summary
  const ccy = evaluated.currency
  const na = tr(t, 'guide.kpi.na')
  const periodKey = evaluated.period_unit === 'week' ? 'studio.inv.periodWeek' : 'studio.inv.periodMonth'

  const kpis: LabKpiItem[] = [
    {
      id: 'inv.peak_working_capital_tied.v1',
      formulaRef: 'inv.peak_working_capital_tied.v1',
      label: tr(t, 'studio.inv.peakNwc'),
      value: formatCurrencyAmount(sum.peak_working_capital_tied, ccy),
      tone: sum.peak_working_capital_tied > 0 ? 'warn' : 'success',
    },
    {
      id: 'inv.peak_capital_funding_need.v1',
      formulaRef: 'inv.peak_capital_funding_need.v1',
      label: tr(t, 'studio.inv.peakFunding'),
      value: formatCurrencyAmount(sum.peak_capital_funding_need, ccy),
    },
    {
      id: 'inv.horizon_gmroi.v1',
      formulaRef: 'inv.horizon_gmroi.v1',
      label: tr(t, 'studio.inv.horizonGmroi'),
      value: sum.horizon_gmroi !== null ? `${sum.horizon_gmroi}x` : na,
    },
    {
      id: 'inv.ccc_days.v1',
      formulaRef: 'inv.ccc_days.v1',
      label: tr(t, 'studio.inv.cccDays'),
      value: sum.ccc_days !== null ? String(sum.ccc_days) : na,
    },
    {
      id: 'inv.ending_slow_moving_value.v1',
      formulaRef: 'inv.ending_slow_moving_value.v1',
      label: tr(t, 'studio.inv.slowMoving'),
      value: formatCurrencyAmount(sum.ending_slow_moving_value, ccy),
      tone: sum.ending_slow_moving_value > 0 ? 'danger' : 'success',
    },
    {
      id: 'inv.net_merchandise_profit.v1',
      formulaRef: 'inv.net_merchandise_profit.v1',
      label: tr(t, 'studio.inv.netProfit'),
      value: formatCurrencyAmount(sum.net_merchandise_profit, ccy),
      tone: sum.net_merchandise_profit >= 0 ? 'success' : 'danger',
    },
  ]

  const hasStockout = sum.stockout_lost_margin > 0
  const hasSlow = sum.ending_slow_moving_value > 0
  let alertTone: TagTone = 'success'
  let alertMsg = tr(t, 'studio.inv.alertHealthy')
  if (hasStockout && hasSlow) {
    alertTone = 'danger'
    alertMsg = trParams(t, 'studio.inv.alertBoth', {
      stockout: formatCurrencyAmount(sum.stockout_lost_margin, ccy),
      slow: formatCurrencyAmount(sum.ending_slow_moving_value, ccy),
    })
  } else if (hasStockout) {
    alertTone = 'warn'
    alertMsg = trParams(t, 'studio.inv.alertStockout', { stockout: formatCurrencyAmount(sum.stockout_lost_margin, ccy) })
  } else if (hasSlow) {
    alertTone = 'warn'
    alertMsg = trParams(t, 'studio.inv.alertSlow', { slow: formatCurrencyAmount(sum.ending_slow_moving_value, ccy) })
  }

  const bandPeriods: StackedBandPeriod[] = activeStrat.series.map(row => ({
    label: trParams(t, periodKey, { n: row.t }),
    segments: [
      { id: 'inventory', value: row.ending_inventory_value },
      { id: 'prepay', value: row.prepay_balance },
      { id: 'ar', value: row.ar_balance },
    ],
    total: row.net_working_capital_tied,
  }))

  const levers: DualLeverSpec[] = [
    {
      id: 'bsim-inv-demand',
      dataKey: 'demandPct',
      label: tr(t, 'studio.inv.leverDemandPct'),
      value: demandPct,
      display: `${demandPct}%`,
      min: 40,
      max: 150,
      step: 5,
      onChange: setDemandPct,
    },
    {
      id: 'bsim-inv-prepay',
      dataKey: 'prepayPct',
      label: tr(t, 'studio.inv.leverPrepayPct'),
      value: prepayPct,
      display: `${prepayPct}%`,
      min: 0,
      max: 100,
      step: 5,
      onChange: setPrepayPct,
    },
    {
      id: 'bsim-inv-lead',
      dataKey: 'leadDelay',
      label: tr(t, 'studio.inv.leverLeadDelay'),
      value: leadDelay,
      display: `+${leadDelay}`,
      min: 0,
      max: 6,
      step: 1,
      onChange: setLeadDelay,
    },
    {
      id: 'bsim-inv-clear',
      dataKey: 'clearancePct',
      label: tr(t, 'studio.inv.leverClearancePct'),
      value: clearancePct,
      display: `${clearancePct}%`,
      min: 40,
      max: 120,
      step: 5,
      onChange: setClearancePct,
    },
  ]

  const stressActive = demandPct === 70 && leadDelay === 1
  const condRefs = [...new Set([...(rawStrat?.conditional_refs ?? []), ...(props.studio?.conditional_refs ?? [])])]

  return (
    <StudioLabShell
      methodId={INVENTORY_WC_METHOD_ID}
      title={tr(t, 'studio.inv.title')}
      labProps={props}
      localFilled={localFilled}
      onLocalFilled={() => { setLocalFilled(true) }}
      stressLabel={tr(t, 'studio.inv.stressLabel')}
      stressActive={stressActive}
      onStress={() => {
        setDemandPct(70)
        setLeadDelay(1)
      }}
      onReset={resetLevers}
      buildDraft={() => trParams(t, 'studio.inv.draft', {
        inputs: `${tr(t, 'studio.inv.leverDemandPct')}=${demandPct}%, ${tr(t, 'studio.inv.leverPrepayPct')}=${prepayPct}%, ${tr(t, 'studio.inv.leverLeadDelay')}=+${leadDelay}`,
        metrics: `${activeStrat.label}: ${tr(t, 'studio.inv.peakNwc')}=${formatCurrencyAmount(sum.peak_working_capital_tied, ccy)}, ${tr(t, 'studio.inv.slowMoving')}=${formatCurrencyAmount(sum.ending_slow_moving_value, ccy)}, ${tr(t, 'studio.inv.netProfit')}=${formatCurrencyAmount(sum.net_merchandise_profit, ccy)}`,
      })}
      presets={buildStrategyPresets(tr(t, 'studio.inv.strategyLabel'), evaluated.strategies, activeStrat.id, setActiveId)}
      kpis={kpis}
      levers={levers}
      basisRefs={activeStrat.basis_refs}
      conditionalRefs={condRefs}
    >
      <div className="bsim-override-badges" data-inv-alert-bar="true">
        <Tag tone={alertTone}>{alertMsg}</Tag>
      </div>
      <SvgStackedAreaBand
        title={tr(t, 'studio.inv.bandTitle')}
        periods={bandPeriods}
        series={[
          { id: 'inventory', label: tr(t, 'studio.inv.seriesInventory'), colorToken: 'var(--dsw-alias-state-business-primary)' },
          { id: 'prepay', label: tr(t, 'studio.inv.seriesPrepay'), colorToken: 'var(--dsw-alias-state-warn-primary)' },
          { id: 'ar', label: tr(t, 'studio.inv.seriesAr'), colorToken: 'var(--dsw-alias-state-success-primary)' },
        ]}
        netLineLabel={tr(t, 'studio.inv.seriesNwc')}
        redlineValue={sum.peak_working_capital_tied}
        redlineLabel={tr(t, 'studio.inv.redline')}
        currency={ccy}
        activeIdx={selectedPeriod}
        onSelectIdx={setSelectedPeriod}
      />
      {selectedPeriod !== null && activeStrat.series[selectedPeriod]
        ? (() => {
          const row = activeStrat.series[selectedPeriod]
          return (
            <div className="bsim-period-detail" data-inv-period-detail="true">
              {trParams(t, 'studio.inv.periodDetail', {
                period: trParams(t, periodKey, { n: row.t }),
                inv: formatCurrencyAmount(row.ending_inventory_value, ccy),
                prepay: formatCurrencyAmount(row.prepay_balance, ccy),
                ar: formatCurrencyAmount(row.ar_balance, ccy),
                ap: formatCurrencyAmount(row.ap_balance, ccy),
                nwc: formatCurrencyAmount(row.net_working_capital_tied, ccy),
              })}
            </div>
          )
        })()
        : null}
    </StudioLabShell>
  )
}
