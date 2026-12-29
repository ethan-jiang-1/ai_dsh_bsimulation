import { useEffect, useRef, useState, type ReactElement } from 'react'
import { MULTI_PERIOD_CASHFLOW_METHOD_ID } from '../../shared/methods/multi-period-cashflow.ts'
import { DEFAULT_SIMULATION_METHOD } from '../../shared/methods/types.ts'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import {
  isArrayOf,
  type StudioBasisItem,
  type StudioData,
  type StudioLabComponent,
  type StudioLabEntry,
  type StudioLabProps,
  type StudioModelScenario,
  type Translator,
} from '../contract/types.ts'
import {
  buildWhatIfDraft,
  evaluateWhatIfDisplay,
  extractWhatIfDrivers,
  formatWhatIfMetricLabel,
} from '../contract/what-if-calc.ts'
import { CashflowLab, renderStudioLabHeader, hasCashflowLabData } from './cashflow-lab.tsx'
import { BasisRefChip, formatGroupedNumber } from './charts.tsx'
import studioStyles from './decision-studio.module.css'

export { CashflowLab }
export type { StudioLabComponent, StudioLabEntry, StudioLabProps }

function renderScenarioPresets(props: {
  readonly t: Translator
  readonly scenarios: readonly StudioModelScenario[]
  readonly activeId: string | null
  readonly onSelect: (scenario: StudioModelScenario) => void
}): ReactElement | null {
  const { t, scenarios, activeId, onSelect } = props
  if (scenarios.length === 0) return null
  return (
    <div className="bsim-preset-row" role="group" aria-label={tr(t, 'studio.scenarioPresetsLabel')}>
      <span className="bsim-preset-label">{tr(t, 'studio.scenarioPresetsLabel')}</span>
      {scenarios.map((scenario) => {
        const disabled = Boolean(scenario.uncomputed_reason)
        const isActive = !disabled && activeId === scenario.id
        const cls = isActive ? 'bsim-preset-pill bsim-preset-pill--active' : 'bsim-preset-pill'
        return (
          <button
            key={scenario.id}
            type="button"
            className={cls}
            data-scenario-preset={scenario.id}
            aria-pressed={isActive}
            disabled={disabled}
            title={scenario.uncomputed_reason ?? scenario.id}
            onClick={() => { if (!disabled) onSelect(scenario) }}
          >
            {scenario.label || scenario.id}
          </button>
        )
      })}
    </div>
  )
}

function renderNonSliderOverrideBadges(props: {
  readonly t: Translator
  readonly overrides: readonly (readonly [string, number])[]
  readonly basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
}): ReactElement | null {
  const { t, overrides, basisMap } = props
  if (overrides.length === 0) return null
  return (
    <div className="bsim-override-badges" title={tr(t, 'studio.whatIfNonSliderTitle')}>
      <Tag tone="info">{tr(t, 'studio.whatIfNonSliderBadge')}</Tag>
      {overrides.map(([id, value]) => {
        const meta = basisMap?.[id]
        const unit = meta?.unit ? ` ${meta.unit}` : ''
        const label = meta?.label ? `${id} (${meta.label})` : id
        return (
          <Tag key={id} tone="neutral">{`${label}: ${value}${unit}`}</Tag>
        )
      })}
    </div>
  )
}

/** Read-only interactive What-If sensitivity lab rendered inside Decision Studio. */
export function WhatIfLab(props: StudioLabProps): ReactElement | null {
  const t = props.t
  const studio = props.studio
  const drivers = extractWhatIfDrivers(studio)
  const scenarios = isArrayOf(studio?.model?.scenarios)
    ? studio.model.scenarios.filter(s => Boolean(s) && typeof s.id === 'string')
    : []
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null)
  const [localDraftSent, setLocalDraftSent] = useState(false)
  const runPathRef = useRef(props.runPath)
  useEffect(() => {
    if (runPathRef.current !== props.runPath) {
      runPathRef.current = props.runPath
      setOverrides({})
      setActiveScenarioId(null)
      setLocalDraftSent(false)
    }
  }, [props.runPath])
  if (drivers.length === 0) return null
  const results = evaluateWhatIfDisplay(studio, overrides)
  const sliderIds = new Set(drivers.map(d => d.id))
  const nonSliderOverrides = Object.entries(overrides).filter(([id]) => !sliderIds.has(id))
  return (
    <section className={`bsim-card bsim-whatif-lab ${studioStyles.studioSection}`}>
      {renderStudioLabHeader({
        title: tr(t, 'studio.whatIfTitle'),
        labProps: props,
        localFilled: localDraftSent,
        onLocalFilled: () => { setLocalDraftSent(true) },
        onReset: () => {
          setOverrides({})
          setActiveScenarioId(null)
        },
        buildDraft: () => buildWhatIfDraft(t, drivers, overrides, results),
      })}
      {renderScenarioPresets({
        t,
        scenarios,
        activeId: activeScenarioId,
        onSelect: (scenario) => {
          setOverrides(scenario.overrides ? { ...scenario.overrides } : {})
          setActiveScenarioId(scenario.id)
        },
      })}
      {renderNonSliderOverrideBadges({ t, overrides: nonSliderOverrides, basisMap: props.basisMap })}
      <div className="bsim-whatif-kpis">
        {results.map((r) => {
          const auditTip = `${r.metric_id} (${r.formula_ref})`
          const valueText = r.unachievablePayback || r.currentValue === null
            ? tr(t, 'studio.whatIfUnachievablePayback')
            : `${formatGroupedNumber(String(r.currentValue))}${r.unit ? ` ${r.unit}` : ''}`
          const deltaText = r.unachievablePayback || r.delta === null
            ? tr(t, 'studio.whatIfNoPaybackNote')
            : `${r.delta === 0 ? '±0' : `${r.delta > 0 ? '+' : ''}${formatGroupedNumber(String(r.delta))}`} ${tr(t, 'studio.vsBase')}`
          let statusNode: ReactElement | null = null
          if (r.fixedCostStatus === 'covered') {
            statusNode = <div className="bsim-kpi-status bsim-kpi-status--ok">{tr(t, 'studio.whatIfFixedCovered')}</div>
          } else if (r.fixedCostStatus === 'uncovered') {
            statusNode = <div className="bsim-kpi-status bsim-kpi-status--warn">{tr(t, 'studio.whatIfFixedUncovered')}</div>
          } else if (r.targetStatus === 'met' && r.targetMonths !== undefined) {
            statusNode = (
              <div className="bsim-kpi-status bsim-kpi-status--ok">
                {trParams(t, 'studio.whatIfTargetMet', { months: String(r.targetMonths) })}
              </div>
            )
          } else if (r.targetStatus === 'missed' && r.targetMonths !== undefined) {
            statusNode = (
              <div className="bsim-kpi-status bsim-kpi-status--warn">
                {trParams(t, 'studio.whatIfTargetMissed', { months: String(r.targetMonths) })}
              </div>
            )
          }
          return (
            <div key={r.metric_id} className="bsim-kpi-box">
              <div className="bsim-kpi-label" title={auditTip}>{formatWhatIfMetricLabel(t, r)}</div>
              <div className="bsim-kpi-num">{valueText}</div>
              <div className="bsim-kpi-delta">{deltaText}</div>
              {statusNode}
            </div>
          )
        })}
      </div>
      <div className="bsim-slider-grid">
        {drivers.map((d) => {
          const current = d.id in overrides ? (overrides[d.id] ?? d.base) : d.base
          const sliderId = `bsim-whatif-${d.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
          const valueText = `${current}${d.unit ? ` ${d.unit}` : ''}`
          return (
            <div key={d.id} className="bsim-slider-item">
              <div className="bsim-slider-head">
                <span className="bsim-slider-label-wrap">
                  <label htmlFor={sliderId}>{d.label}</label>
                  {' '}
                  <BasisRefChip
                    t={t}
                    refId={d.id}
                    basisMap={props.basisMap}
                    sourceMap={props.sourceMap}
                    sessionId={props.sessionId}
                    runPath={props.runPath}
                    openDocument={props.openDocument}
                  />
                </span>
                <strong>{valueText}</strong>
              </div>
              <input
                id={sliderId}
                aria-label={d.label}
                aria-valuetext={valueText}
                type="range"
                data-driver={d.id}
                min={String(d.min)}
                max={String(d.max)}
                step={String(d.step)}
                value={String(current)}
                onChange={(event) => {
                  const nextVal = Number(event.target.value)
                  if (!Number.isFinite(nextVal)) return
                  setActiveScenarioId(null)
                  setOverrides(prev => ({ ...prev, [d.id]: nextVal }))
                }}
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** Layer-1 Cockpit Studio lab registry keyed by registered `SimulationMethod` ID. */
export const STUDIO_LABS: Readonly<Record<string, StudioLabEntry>> = {
  [DEFAULT_SIMULATION_METHOD]: {
    component: WhatIfLab,
    hasData: (studio?: StudioData | null): boolean => extractWhatIfDrivers(studio).length > 0,
  },
  [MULTI_PERIOD_CASHFLOW_METHOD_ID]: {
    component: CashflowLab,
    hasData: hasCashflowLabData,
  },
}

/**
 * Look up the registered Studio lab entry for `method`.
 * Omitted `method` resolves cleanly to `what-if` for `v7..v11` projections; unknown non-empty IDs return `null`.
 */
export function resolveStudioLab(method?: string | null): StudioLabEntry | null {
  const key = method === undefined || method === null || method === '' ? DEFAULT_SIMULATION_METHOD : method
  return Object.hasOwn(STUDIO_LABS, key) ? (STUDIO_LABS[key] ?? null) : null
}

/** Return true when `studio` carries renderable data for its resolved Studio lab. */
export function hasStudioLabData(studio?: StudioData | null): boolean {
  const entry = resolveStudioLab(studio?.method)
  return entry ? entry.hasData(studio) : false
}
