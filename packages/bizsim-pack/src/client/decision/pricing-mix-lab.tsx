/**
 * Read-only interactive `pricing-channel-mix` Decision Studio lab (`bizsim.studio.lab`).
 * Renders pocket-price waterfall, SKU x Channel unit-margin matrix flagging negative cells,
 * closed-form breakeven volume-lift gauge, one-click stress provocation, and dual inputs.
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  evaluatePricingChannelMixModel,
  PRICING_MIX_METHOD_ID,
  type PricingMixComputedStrategy,
  type StudioPricingChannelMixData,
} from '../../shared/methods/pricing-channel-mix.ts'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import type { StudioData, StudioLabProps, TagTone, Translator } from '../contract/types.ts'
import {
  buildStrategyPresets,
  formatCurrencyAmount,
  renderLabEvalError,
  StudioLabShell,
  SvgWaterfallChart,
  type DualLeverSpec,
  type LabKpiItem,
  type WaterfallStep,
} from './chart-kit.tsx'

/** Return true when `studio` contains a non-empty `pricing-channel-mix` payload. */
export function hasPricingMixLabData(studio?: StudioData | null): boolean {
  const pm = studio?.model?.pricingChannelMix
  return Boolean(pm && Array.isArray(pm.strategies) && pm.strategies.length > 0)
}

function buildPricingWaterfall(t: Translator, strat: PricingMixComputedStrategy): WaterfallStep[] {
  const s = strat.summary
  return [
    { id: 'list_rev', label: tr(t, 'studio.pm.wfListRev'), value: s.gross_list_rev, kind: 'start' },
    { id: 'discount', label: tr(t, 'studio.pm.wfDiscount'), value: -s.discount_leakage, kind: 'delta' },
    { id: 'fees', label: tr(t, 'studio.pm.wfFees'), value: -s.channel_fees, kind: 'delta' },
    { id: 'cogs', label: tr(t, 'studio.pm.wfCogs'), value: -s.cogs_total, kind: 'delta' },
    { id: 'net_contrib', label: tr(t, 'studio.pm.wfNetContrib'), value: s.total_net_contribution, kind: 'total' },
  ]
}

function safeMigrationMaxPct(pm: StudioPricingChannelMixData): number {
  const raw = pm.rawInput
  if (!raw) return 250
  let maxMult = 2.5
  for (const strat of raw.strategies) {
    if (strat.id.trim().toLowerCase() === 'base') continue
    const outByKey = new Map<string, number>()
    for (const mig of strat.migrations) {
      const k = `${mig.from_sku.trim()}::${mig.from_channel.trim()}`
      outByKey.set(k, (outByKey.get(k) ?? 0) + Math.max(0, mig.units))
    }
    const cellAvail = new Map<string, number>()
    for (const c of strat.cells) {
      const k = `${c.sku_id.trim()}::${c.channel_id.trim()}`
      cellAvail.set(k, c.base_units * (1 + Math.min(0, c.volume_lift_ratio)))
    }
    for (const [k, outSum] of outByKey) {
      if (outSum <= 0) continue
      const avail = cellAvail.get(k) ?? 0
      maxMult = Math.min(maxMult, avail / outSum)
    }
  }
  const floored = Math.floor((maxMult * 100) / 10) * 10
  return Math.max(100, Math.min(250, floored))
}

function evaluateStudioPricing(
  pm: StudioPricingChannelMixData,
  discountDeltaPp: number,
  commissionDeltaPp: number,
  migrationPct: number,
  volumePct: number,
) {
  if (!pm.rawInput) {
    return {
      evaluated: {
        schema: pm.schema,
        currency: pm.currency,
        period_label: pm.period_label,
        mode: pm.mode,
        solved_for_basis_ref: pm.solved_for_basis_ref,
        strategies: pm.strategies,
      },
      error: null,
    }
  }
  try {
    return {
      evaluated: evaluatePricingChannelMixModel(pm.rawInput, {
        discountDeltaPp,
        commissionDeltaPp,
        migrationMultiplier: migrationPct / 100,
        incrementalVolumeMultiplier: volumePct / 100,
      }),
      error: null,
    }
  } catch (err: unknown) {
    return { evaluated: null, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Read-only interactive pricing, promotion & channel-mix lab. */
export function PricingChannelMixLab(props: StudioLabProps): ReactElement | null {
  const t = props.t
  const pm = props.studio?.model?.pricingChannelMix
  const defaultPromo = pm?.strategies.find(s => s.id !== 'base')?.id ?? pm?.strategies[0]?.id ?? null
  const [activeId, setActiveId] = useState<string | null>(defaultPromo)
  const [discountDeltaPp, setDiscountDeltaPp] = useState(0)
  const [commissionDeltaPp, setCommissionDeltaPp] = useState(0)
  const [migrationPct, setMigrationPct] = useState(100)
  const [volumePct, setVolumePct] = useState(100)
  const [localFilled, setLocalFilled] = useState(false)
  const runRef = useRef(props.runPath)

  useEffect(() => {
    if (runRef.current !== props.runPath) {
      runRef.current = props.runPath
      setActiveId(defaultPromo)
      setDiscountDeltaPp(0)
      setCommissionDeltaPp(0)
      setMigrationPct(100)
      setVolumePct(100)
      setLocalFilled(false)
    }
  }, [props.runPath, defaultPromo])

  if (!pm || pm.strategies.length === 0) return null
  const maxMigrationPct = safeMigrationMaxPct(pm)
  const effectiveMigrationPct = Math.min(migrationPct, maxMigrationPct)
  const stressMigrationPct = Math.min(150, maxMigrationPct)
  const resetLevers = (): void => {
    setDiscountDeltaPp(0)
    setCommissionDeltaPp(0)
    setMigrationPct(100)
    setVolumePct(100)
  }
  const result = evaluateStudioPricing(pm, discountDeltaPp, commissionDeltaPp, effectiveMigrationPct, volumePct)
  if (!result.evaluated) return renderLabEvalError(result.error, resetLevers, tr(t, 'studio.whatIfReset'))
  const evaluated = result.evaluated
  const activeStrat = (activeId ? evaluated.strategies.find(s => s.id === activeId) : undefined)
    ?? evaluated.strategies.find(s => s.id !== 'base')
    ?? evaluated.strategies[0]
  if (!activeStrat) return null
  const rawStrat = pm.strategies.find(s => s.id === activeStrat.id) ?? pm.strategies[0]
  const sum = activeStrat.summary
  const ccy = evaluated.currency
  const na = tr(t, 'guide.kpi.na')

  let gaugeTone: TagTone = 'success'
  let gaugeFillClass = 'bsim-gauge-fill bsim-gauge-fill--ok'
  let gaugePctWidth = 20
  let gaugeText = tr(t, 'studio.pm.statusAccretive')
  if (sum.breakeven_status === 'unachievable_negative_margin' || sum.breakeven_volume_lift_ratio === null) {
    gaugeTone = 'danger'
    gaugeFillClass = 'bsim-gauge-fill bsim-gauge-fill--danger'
    gaugePctWidth = 100
    gaugeText = tr(t, 'studio.pm.statusUnachievable')
  } else if (sum.breakeven_status === 'achievable') {
    const pct = Math.round(sum.breakeven_volume_lift_ratio * 1000) / 10
    gaugeTone = pct > 50 ? 'danger' : 'warn'
    gaugeFillClass = pct > 50 ? 'bsim-gauge-fill bsim-gauge-fill--danger' : 'bsim-gauge-fill bsim-gauge-fill--warn'
    gaugePctWidth = Math.min(100, Math.max(8, Math.round(pct)))
    gaugeText = trParams(t, 'studio.pm.statusAchievable', { pct: String(pct) })
  }

  const breakevenDisplay = sum.breakeven_volume_lift_ratio !== null
    ? `+${Math.round(sum.breakeven_volume_lift_ratio * 1000) / 10}%`
    : tr(t, 'studio.pm.negBadge')

  const kpis: LabKpiItem[] = [
    {
      id: 'pm.total_net_contribution.v1',
      formulaRef: 'pm.total_net_contribution.v1',
      label: tr(t, 'studio.pm.netContrib'),
      value: formatCurrencyAmount(sum.total_net_contribution, ccy),
      tone: sum.total_net_contribution >= 0 ? 'success' : 'danger',
    },
    {
      id: 'pm.contribution_delta_vs_base.v1',
      formulaRef: 'pm.contribution_delta_vs_base.v1',
      label: tr(t, 'studio.pm.deltaVsBase'),
      value: `${sum.contribution_delta_vs_base > 0 ? '+' : ''}${formatCurrencyAmount(sum.contribution_delta_vs_base, ccy)}`,
      tone: sum.contribution_delta_vs_base >= 0 ? 'success' : 'danger',
    },
    {
      id: 'pm.blended_net_margin.v1',
      formulaRef: 'pm.blended_net_margin.v1',
      label: tr(t, 'studio.pm.blendedMargin'),
      value: sum.blended_net_margin !== null ? `${Math.round(sum.blended_net_margin * 1000) / 10}%` : na,
    },
    {
      id: 'pm.cannibalization_drag.v1',
      formulaRef: 'pm.cannibalization_drag.v1',
      label: tr(t, 'studio.pm.cannibalDrag'),
      value: formatCurrencyAmount(sum.cannibalization_drag, ccy),
      tone: sum.cannibalization_drag > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'pm.breakeven_volume_lift_ratio.v1',
      formulaRef: 'pm.breakeven_volume_lift_ratio.v1',
      label: tr(t, 'studio.pm.breakevenLift'),
      value: breakevenDisplay,
      tone: gaugeTone,
    },
    {
      id: 'pm.negative_margin_cell_count.v1',
      formulaRef: 'pm.negative_margin_cell_count.v1',
      label: tr(t, 'studio.pm.negCells'),
      value: String(sum.negative_margin_cell_count),
      tone: sum.negative_margin_cell_count > 0 ? 'danger' : 'success',
    },
  ]

  const levers: DualLeverSpec[] = [
    {
      id: 'bsim-pm-disc',
      dataKey: 'discountDeltaPp',
      label: tr(t, 'studio.pm.leverDiscountPp'),
      value: discountDeltaPp,
      display: `${discountDeltaPp > 0 ? '+' : ''}${discountDeltaPp}pp`,
      min: -15,
      max: 25,
      step: 1,
      onChange: setDiscountDeltaPp,
    },
    {
      id: 'bsim-pm-comm',
      dataKey: 'commissionDeltaPp',
      label: tr(t, 'studio.pm.leverCommissionPp'),
      value: commissionDeltaPp,
      display: `${commissionDeltaPp > 0 ? '+' : ''}${commissionDeltaPp}pp`,
      min: -10,
      max: 15,
      step: 1,
      onChange: setCommissionDeltaPp,
    },
    {
      id: 'bsim-pm-mig',
      dataKey: 'migrationPct',
      label: tr(t, 'studio.pm.leverMigrationPct'),
      value: effectiveMigrationPct,
      display: `${effectiveMigrationPct}%`,
      min: 0,
      max: maxMigrationPct,
      step: 10,
      onChange: setMigrationPct,
    },
    {
      id: 'bsim-pm-vol',
      dataKey: 'volumePct',
      label: tr(t, 'studio.pm.leverVolumePct'),
      value: volumePct,
      display: `${volumePct}%`,
      min: 0,
      max: 250,
      step: 10,
      onChange: setVolumePct,
    },
  ]

  const stressActive = effectiveMigrationPct === stressMigrationPct && discountDeltaPp === 5
  const condRefs = [...new Set([
    ...(rawStrat?.conditional_refs ?? []),
    ...(props.studio?.conditional_refs ?? []),
    ...(pm.solved_for_basis_ref ? [pm.solved_for_basis_ref] : []),
  ])]

  return (
    <StudioLabShell
      methodId={PRICING_MIX_METHOD_ID}
      title={tr(t, 'studio.pm.title')}
      labProps={props}
      localFilled={localFilled}
      onLocalFilled={() => { setLocalFilled(true) }}
      stressLabel={tr(t, 'studio.pm.stressLabel')}
      stressActive={stressActive}
      onStress={() => {
        setMigrationPct(stressMigrationPct)
        setDiscountDeltaPp(5)
      }}
      onReset={resetLevers}
      buildDraft={() => trParams(t, 'studio.pm.draft', {
        inputs: `${tr(t, 'studio.pm.leverDiscountPp')}=${discountDeltaPp}pp, ${tr(t, 'studio.pm.leverMigrationPct')}=${effectiveMigrationPct}%, ${tr(t, 'studio.pm.leverVolumePct')}=${volumePct}%`,
        metrics: `${activeStrat.label}: ${tr(t, 'studio.pm.netContrib')}=${formatCurrencyAmount(sum.total_net_contribution, ccy)}, ${tr(t, 'studio.pm.breakevenLift')}=${breakevenDisplay}`,
      })}
      presets={buildStrategyPresets(tr(t, 'studio.pm.strategyLabel'), evaluated.strategies, activeStrat.id, setActiveId)}
      kpis={kpis}
      levers={levers}
      basisRefs={activeStrat.basis_refs}
      conditionalRefs={condRefs}
    >
      <div className="bsim-chart-box" data-pm-breakeven-gauge="true">
        <div className="bsim-card-head" style={{ marginBottom: 4 }}>
          <span className="bsim-chart-title">{tr(t, 'studio.pm.gaugeTitle')}</span>
          <Tag tone={gaugeTone}>{gaugeText}</Tag>
        </div>
        <div className="bsim-gauge-bar">
          <div className={gaugeFillClass} style={{ width: `${gaugePctWidth}%` }} />
        </div>
      </div>

      <SvgWaterfallChart title={tr(t, 'studio.pm.waterfallTitle')} steps={buildPricingWaterfall(t, activeStrat)} currency={ccy} />

      <div className="bsim-chart-box">
        <div className="bsim-chart-title">{tr(t, 'studio.pm.matrixTitle')}</div>
        <div className="bsim-table-wrap">
          <table className="bsim-table" data-pm-margin-matrix="true">
            <thead>
              <tr>
                <th>{tr(t, 'studio.pm.colSkuChannel')}</th>
                <th>{tr(t, 'studio.pm.colUnits')}</th>
                <th>{tr(t, 'studio.pm.colPocket')}</th>
                <th>{tr(t, 'studio.pm.colUnitCm')}</th>
                <th>{tr(t, 'studio.pm.colTotalCm')}</th>
              </tr>
            </thead>
            <tbody>
              {activeStrat.cells.map((cell) => {
                const neg = cell.unit_net_contribution < 0
                return (
                  <tr
                    key={`${cell.sku_id}::${cell.channel_id}`}
                    className={neg ? 'bsim-neg-row' : undefined}
                    data-negative-margin={neg ? 'true' : undefined}
                  >
                    <td>
                      <strong>{`${cell.sku_id} · ${cell.channel_id}`}</strong>
                      {neg ? <> <Tag tone="danger">{tr(t, 'studio.pm.negBadge')}</Tag></> : null}
                    </td>
                    <td>{cell.units.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
                    <td>{formatCurrencyAmount(cell.pocket_price, ccy)}</td>
                    <td>{formatCurrencyAmount(cell.unit_net_contribution, ccy)}</td>
                    <td>{formatCurrencyAmount(cell.net_contribution, ccy)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </StudioLabShell>
  )
}
