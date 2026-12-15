import { useEffect, useRef, useState, type ReactElement } from 'react'
import { MULTI_PERIOD_CASHFLOW_METHOD_ID } from '../../shared/methods/multi-period-cashflow.ts'
import { DEFAULT_SIMULATION_METHOD } from '../../shared/methods/types.ts'
import { tr } from '../contract/style.ts'
import type {
  StudioData,
  StudioLabComponent,
  StudioLabEntry,
  StudioLabProps,
} from '../contract/types.ts'
import {
  buildWhatIfDraft,
  evaluateWhatIf,
  extractWhatIfDrivers,
  formatWhatIfMetricLabel,
} from '../contract/what-if-calc.ts'
import { CashflowLab, renderStudioLabHeader, hasCashflowLabData } from './cashflow-lab.tsx'
import { BasisRefChip } from './charts.tsx'
import studioStyles from './decision-studio.module.css'

export { CashflowLab }
export type { StudioLabComponent, StudioLabEntry, StudioLabProps }

/** Read-only interactive What-If sensitivity lab rendered inside Decision Studio. */
export function WhatIfLab(props: StudioLabProps): ReactElement | null {
  const t = props.t
  const studio = props.studio
  const drivers = extractWhatIfDrivers(studio)
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  const [localDraftSent, setLocalDraftSent] = useState(false)
  const runPathRef = useRef(props.runPath)
  useEffect(() => {
    if (runPathRef.current !== props.runPath) {
      runPathRef.current = props.runPath
      setOverrides({})
      setLocalDraftSent(false)
    }
  }, [props.runPath])
  if (drivers.length === 0) return null
  const results = evaluateWhatIf(studio, overrides)
  return (
    <section className={`bsim-card bsim-whatif-lab ${studioStyles.studioSection}`}>
      {renderStudioLabHeader({
        title: tr(t, 'studio.whatIfTitle'),
        labProps: props,
        localFilled: localDraftSent,
        onLocalFilled: () => { setLocalDraftSent(true) },
        onReset: () => { setOverrides({}) },
        buildDraft: () => buildWhatIfDraft(t, drivers, overrides, results),
      })}
      <div className="bsim-whatif-kpis">
        {results.map((r) => {
          const deltaStr = r.delta === 0 ? '±0' : (r.delta > 0 ? `+${r.delta}` : String(r.delta))
          const auditTip = `${r.metric_id} (${r.formula_ref})`
          return (
            <div key={r.metric_id} className="bsim-kpi-box">
              <div className="bsim-kpi-label" title={auditTip}>{formatWhatIfMetricLabel(t, r)}</div>
              <div className="bsim-kpi-num">{`${r.currentValue}${r.unit ? ` ${r.unit}` : ''}`}</div>
              <div className="bsim-kpi-delta">{`${deltaStr} ${tr(t, 'studio.vsBase')}`}</div>
            </div>
          )
        })}
      </div>
      <div className="bsim-slider-grid">
        {drivers.map((d) => {
          const current = d.id in overrides ? (overrides[d.id] ?? d.base) : d.base
          const sliderId = `bsim-whatif-${d.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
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
                <strong>{`${current}${d.unit ? ` ${d.unit}` : ''}`}</strong>
              </div>
              <input
                id={sliderId}
                aria-label={d.label}
                type="range"
                data-driver={d.id}
                min={String(d.min)}
                max={String(d.max)}
                step={String(d.step)}
                value={String(current)}
                onChange={(event) => {
                  const nextVal = Number(event.target.value)
                  if (!Number.isFinite(nextVal)) return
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
