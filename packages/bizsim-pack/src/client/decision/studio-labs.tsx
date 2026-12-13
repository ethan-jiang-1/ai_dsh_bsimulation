import { useEffect, useRef, useState, type ReactElement } from 'react'
import { DEFAULT_SIMULATION_METHOD } from '../../shared/methods/types.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { Tag } from '../contract/primitives.tsx'
import { tr } from '../contract/style.ts'
import type {
  InputActions,
  OpenDocumentFn,
  StudioBasisItem,
  StudioData,
  StudioSourceItem,
  Translator,
} from '../contract/types.ts'
import {
  buildWhatIfDraft,
  evaluateWhatIf,
  extractWhatIfDrivers,
  formatWhatIfMetricLabel,
} from '../contract/what-if-calc.ts'
import { BasisRefChip } from './charts.tsx'
import studioStyles from './decision-studio.module.css'

/** Shared props passed to every registered Cockpit Studio simulation lab component. */
export interface StudioLabProps {
  t: Translator
  studio?: StudioData | null | undefined
  basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
}

/** Component signature for one method-specific Studio lab view. */
export type StudioLabComponent = (props: StudioLabProps) => ReactElement | null

/** Registry entry associating a Studio lab component with its applicability check. */
export interface StudioLabEntry {
  readonly component: StudioLabComponent
  readonly hasData: (studio?: StudioData | null) => boolean
}

/** Read-only interactive What-If sensitivity lab rendered inside Decision Studio. */
export function WhatIfLab(props: StudioLabProps): ReactElement | null {
  const t = props.t
  const studio = props.studio
  const drivers = extractWhatIfDrivers(studio)
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  const runPathRef = useRef(props.runPath)
  useEffect(() => {
    if (runPathRef.current !== props.runPath) {
      runPathRef.current = props.runPath
      setOverrides({})
    }
  }, [props.runPath])
  if (drivers.length === 0) return null
  const results = evaluateWhatIf(studio, overrides)
  const canDraft = typeof props.inputActions?.setDraft === 'function'
  return (
    <section className={`bsim-card bsim-whatif-lab ${studioStyles.studioSection}`}>
      <div className="bsim-card-head">
        <div className="bsim-card-title">
          {tr(t, 'studio.whatIfTitle')}
          <Tag tone="info">{tr(t, 'studio.whatIfReadOnly')}</Tag>
        </div>
        <div className="bsim-studio-actions">
          <DshButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => { setOverrides({}) }}
          >
            {tr(t, 'studio.whatIfReset')}
          </DshButton>
          {canDraft
            ? (
              <DshButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  props.inputActions?.setDraft?.(buildWhatIfDraft(t, drivers, overrides, results))
                  props.openView?.('chat', '')
                }}
              >
                {tr(t, 'studio.whatIfAsk')}
              </DshButton>
            )
            : null}
        </div>
      </div>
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
