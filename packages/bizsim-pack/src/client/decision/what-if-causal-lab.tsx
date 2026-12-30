/**
 * Read-only interactive lab for unified causal `what-if` v2 (`bizsim-causal-what-if/2`).
 * Zero jargon, pure `--dsw-*` tokens, responsive 390px framing, zero disk writes.
 */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import {
  compileCausalModel,
  evaluateCausalCompiled,
  readableCausalExpr,
  runCausalGoalSeek,
  runCausalMonteCarlo,
  runCausalTornado,
  type CausalCompiledModel,
  type CausalGoalSeekResult,
  type CausalInputNode,
  type CausalMonteCarloResult,
  type CausalNode,
  type CausalNodeOverrides,
  type CausalSummaryNode,
  type CausalTornadoRow,
  type StudioCausalData,
} from '../../shared/methods/what-if-causal.ts'
import { Tag } from '../contract/primitives.tsx'
import { tr, trParams } from '../contract/style.ts'
import type { StudioLabProps, Translator } from '../contract/types.ts'
import {
  DualControlSlider,
  SvgCartesianFrame,
  renderLabEvalError,
  renderLabProvenanceRefs,
  renderStudioLabHeader,
} from './chart-kit.tsx'
import { BasisRefChip, formatGroupedNumber } from './charts.tsx'
import studioStyles from './decision-studio.module.css'

type CausalTab = 'sliders' | 'chance' | 'ledger'
type UiLang = 'zh' | 'en'

/** Props accepted by `WhatIfCausalLab`. */
export interface WhatIfCausalLabProps extends StudioLabProps {
  /** Validated `bizsim-causal-what-if/2` payload from `studio.model.causal`. */
  readonly causal: StudioCausalData
}

function detectLang(t: Translator): UiLang {
  return tr(t, 'studio.causal.statusVerified') === 'Verified' ? 'en' : 'zh'
}

function nodeLabel(node: CausalNode, lang: UiLang): string {
  return lang === 'en' ? (node.label_en || node.label_zh) : node.label_zh
}

function formatCausalAmount(val: number | null | undefined, unit: string, lang: UiLang, t?: Translator): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—'
  const lowerUnit = unit.toLowerCase()
  if (lowerUnit === 'ratio' || lowerUnit.startsWith('ratio/')) {
    return `${(val * 100).toFixed(1)}%`
  }
  const abs = Math.abs(val)
  const sign = val < 0 ? '-' : ''
  if (lowerUnit.startsWith('cny') || lowerUnit.startsWith('usd') || lowerUnit.startsWith('eur')) {
    const ccy = unit.split('/')[0] ?? unit
    if (lang === 'zh' && abs >= 10000 && t) {
      return trParams(t, 'studio.causal.unitWan', { val: `${sign}${(abs / 10000).toFixed(1)}`, ccy })
    }
    if (lang === 'en' && abs >= 1_000_000 && t) {
      return trParams(t, 'studio.causal.unitMillion', { val: `${sign}${(abs / 1_000_000).toFixed(2)}`, ccy })
    }
    return `${formatGroupedNumber(String(Math.round(val)))} ${ccy}`
  }
  return `${formatGroupedNumber(String(Math.round(val * 100) / 100))}${unit ? ` ${unit}` : ''}`
}

function formatSummaryDisplay(
  node: CausalSummaryNode,
  val: number | null | undefined,
  t: Translator,
  lang: UiLang,
): string {
  if (node.agg === 'payback') {
    if (val === -1) return tr(t, 'studio.causal.paybackPositive')
    if (val === null || val === undefined) return tr(t, 'studio.causal.paybackUnrecovered')
    return trParams(t, 'studio.causal.paybackPeriod', { n: String(val) })
  }
  if (node.agg === 'first_period_gte') {
    if (val === null || val === undefined) return tr(t, 'studio.causal.paybackUnrecovered')
    return trParams(t, 'studio.causal.paybackPeriod', { n: String(val) })
  }
  return formatCausalAmount(val, node.unit, lang, t)
}

function mergeOverrides(
  base: CausalNodeOverrides | undefined,
  extra: Readonly<Record<string, number>>,
): CausalNodeOverrides {
  return { ...(base ?? {}), ...extra }
}

function pickStressOverrides(
  compiled: CausalCompiledModel,
  tornado: readonly CausalTornadoRow[],
  vitalLevers: readonly CausalInputNode[],
): Record<string, number> {
  const out: Record<string, number> = {}
  const ranked = tornado.length > 0
    ? tornado.slice(0, 2).map(r => r.input_id)
    : vitalLevers.slice(0, 2).map(n => n.id)
  for (const id of ranked) {
    const node = compiled.nodeMap.get(id)
    if (!node || node.kind !== 'input' || !node.range) continue
    const row = tornado.find(r => r.input_id === id)
    out[id] = row && row.kpi_at_low > row.kpi_at_high ? node.range.max : node.range.min
  }
  return out
}

function computeVerdictTone(
  primaryVal: number | null,
  mc: CausalMonteCarloResult | undefined,
  hasConditional: boolean,
): 'ok' | 'warn' | 'danger' {
  if ((primaryVal !== null && primaryVal < 0) || (mc && mc.success_rate < 0.5)) return 'danger'
  if ((mc && mc.success_rate < 0.75) || hasConditional) return 'warn'
  return 'ok'
}

function CausalFanChart(props: {
  readonly t: Translator
  readonly lang: UiLang
  readonly mc: CausalMonteCarloResult
  readonly liveSeries?: readonly number[] | undefined
  readonly unit: string
}): ReactElement | null {
  const { t, lang, mc, liveSeries, unit } = props
  const p10 = mc.band_p10
  const p50 = mc.band_p50
  const p90 = mc.band_p90
  if (!p10 || !p50 || !p90 || p50.length < 2) return null
  const horizon = p50.length
  const width = 560
  const height = 200
  const padL = 62
  const padR = 14
  const padT = 16
  const padB = 26
  const all = [0, ...p10, ...p50, ...p90, ...(liveSeries ?? [])]
  const minV = Math.min(...all)
  const maxV = Math.max(...all)
  const span = Math.max(1, maxV - minV)
  const xFor = (i: number): number => padL + (i / (horizon - 1)) * (width - padL - padR)
  const yFor = (v: number): number => padT + ((maxV - v) / span) * (height - padT - padB)
  const topPts = p90.map((v, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ')
  const botPts = [...p10].reverse().map((v, i) => `L${xFor(horizon - 1 - i).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ')
  const midPts = p50.map((v, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ')
  const livePts = liveSeries && liveSeries.length === horizon
    ? liveSeries.map((v, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ')
    : null
  const y0 = yFor(0)

  return (
    <div data-causal-fan-chart="true">
      <SvgCartesianFrame
        title={tr(t, 'studio.causal.fanTitle')}
        ariaLabel={tr(t, 'studio.causal.fanTitle')}
        width={width}
        height={height}
        itemCount={horizon}
        activeIdx={null}
        yAxis={{
          padLeft: padL,
          padTop: padT,
          padBottom: padB,
          maxLabel: formatCausalAmount(maxV, unit, lang, t),
          minLabel: formatCausalAmount(minV, unit, lang, t),
        }}
        footer={(
          <div className="bsim-cashflow-legend">
            <span className="bsim-cashflow-legend-item">
              <span className="bsim-cashflow-swatch" style={{ background: 'var(--dsw-alias-state-business-primary)', opacity: 0.35 }} />
              <span>{tr(t, 'studio.causal.fanLegendBand')}</span>
            </span>
            <span className="bsim-cashflow-legend-item">
              <span className="bsim-cashflow-swatch" style={{ background: 'var(--dsw-alias-state-business-primary)' }} />
              <span>{tr(t, 'studio.causal.fanLegendMid')}</span>
            </span>
            <span className="bsim-cashflow-legend-item">
              <span className="bsim-cashflow-swatch" style={{ background: 'var(--dsw-alias-state-error-primary)' }} />
              <span>{tr(t, 'studio.causal.fanLegendZero')}</span>
            </span>
            {livePts
              ? (
                <span className="bsim-cashflow-legend-item">
                  <span className="bsim-cashflow-swatch" style={{ background: 'var(--dsw-alias-label-primary)' }} />
                  <span>{tr(t, 'studio.causal.fanLegendLive')}</span>
                </span>
              )
              : null}
          </div>
        )}
      >
        <path d={`${topPts} ${botPts} Z`} fill="var(--dsw-alias-state-business-primary)" fillOpacity="0.18" />
        <line
          x1={padL}
          x2={width - padR}
          y1={y0}
          y2={y0}
          stroke="var(--dsw-alias-state-error-primary)"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        <path d={midPts} fill="none" stroke="var(--dsw-alias-state-business-primary)" strokeWidth="2.2" />
        {livePts
          ? <path d={livePts} fill="none" stroke="var(--dsw-alias-label-primary)" strokeWidth="1.6" strokeDasharray="3 3" />
          : null}
        <text x={padL} y={height - 8} fontSize="10" fill="var(--dsw-alias-label-secondary)">
          {tr(t, 'studio.causal.periodStart')}
        </text>
        <text x={width - padR} y={height - 8} textAnchor="end" fontSize="10" fill="var(--dsw-alias-label-secondary)">
          {trParams(t, 'studio.causal.periodEnd', { n: String(horizon) })}
        </text>
      </SvgCartesianFrame>
    </div>
  )
}

function CausalSlidersPanel(props: {
  readonly t: Translator
  readonly lang: UiLang
  readonly labProps: StudioLabProps
  readonly vitalLevers: readonly CausalInputNode[]
  readonly liveOverrides: CausalNodeOverrides
  readonly tornado: readonly CausalTornadoRow[]
  readonly goalSeeks: readonly CausalGoalSeekResult[]
  readonly compiled: CausalCompiledModel
  readonly onChangeLever: (id: string, value: number) => void
}): ReactElement {
  const { t, lang, labProps, vitalLevers, liveOverrides, tornado, goalSeeks, compiled, onChangeLever } = props
  const maxSwing = Math.max(1, ...tornado.map(r => r.swing))
  return (
    <div className="bsim-causal-panel">
      <div className="bsim-chart-title">{tr(t, 'studio.causal.slidersTitle')}</div>
      <div className="bsim-slider-grid">
        {vitalLevers.map((node) => {
          const range = node.range
          if (!range) return null
          const rawOv = Object.hasOwn(liveOverrides, node.id) ? liveOverrides[node.id] : undefined
          const cur = typeof rawOv === 'number' ? rawOv : (node.value ?? range.min)
          const label = nodeLabel(node, lang)
          return (
            <DualControlSlider
              key={node.id}
              t={t}
              labProps={labProps}
              lever={{
                id: `bsim-causal-${node.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
                dataKey: node.id,
                attrKind: 'driver',
                label: node.status === 'conditional' ? `${label} (${tr(t, 'studio.causal.statusEstimated')})` : label,
                value: cur,
                display: formatCausalAmount(cur, node.unit, lang, t),
                min: range.min,
                max: range.max,
                step: range.step,
                basisRef: node.basis_ref,
                onChange: (nextVal) => { onChangeLever(node.id, nextVal) },
              }}
            />
          )
        })}
      </div>

      {tornado.length > 0
        ? (
          <div className="bsim-causal-bars" data-causal-tornado="true">
            <div className="bsim-chart-title">{tr(t, 'studio.causal.tornadoTitle')}</div>
            {tornado.map((row, idx) => {
              const found = compiled.nodeMap.get(row.input_id)
              const lbl = found ? nodeLabel(found, lang) : row.label_zh
              const pct = Math.max(4, (row.swing / maxSwing) * 100)
              return (
                <div key={row.input_id} className="bsim-causal-bar-row">
                  <div className="bsim-causal-bar-head">
                    <span>{lbl}</span>
                    <strong>{trParams(t, 'studio.causal.tornadoSwing', { val: formatCausalAmount(row.swing, row.unit, lang, t) })}</strong>
                  </div>
                  <div className="bsim-gauge-bar">
                    <div
                      className={`bsim-gauge-fill${idx === 0 ? ' bsim-gauge-fill--warn' : ''}`}
                      style={{ width: `${pct.toFixed(1)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )
        : null}

      {goalSeeks.length > 0
        ? (
          <div className="bsim-causal-redlines" data-causal-goalseek="true">
            <div className="bsim-chart-title">{tr(t, 'studio.causal.redlineTitle')}</div>
            {goalSeeks.map((gs) => {
              const inp = compiled.nodeMap.get(gs.input_id)
              const lbl = inp ? nodeLabel(inp, lang) : gs.input_id
              const cls = gs.status === 'unachievable_in_bounds'
                ? 'bsim-causal-redline bsim-causal-redline--danger'
                : gs.status === 'already_met'
                  ? 'bsim-causal-redline bsim-causal-redline--safe'
                  : 'bsim-causal-redline'
              const gsUnit = compiled.nodeMap.get(gs.summary_id)?.unit ?? 'CNY'
              const text = gs.status === 'solved'
                ? trParams(t, 'studio.causal.redlineSolved', { label: lbl, value: formatCausalAmount(gs.solved_value, gs.unit, lang, t) })
                : gs.status === 'already_met'
                  ? trParams(t, 'studio.causal.redlineAlreadyMet', { label: lbl })
                  : trParams(t, 'studio.causal.redlineUnachievable', {
                    label: lbl,
                    achieved: formatCausalAmount(gs.achieved_value, gsUnit, lang, t),
                  })
              return <div key={`${gs.input_id}:${gs.summary_id}`} className={cls}>{text}</div>
            })}
          </div>
        )
        : null}
    </div>
  )
}

function CausalChancePanel(props: {
  readonly t: Translator
  readonly lang: UiLang
  readonly compiled: CausalCompiledModel
  readonly mc: CausalMonteCarloResult
  readonly unit: string
  readonly liveSeries?: readonly number[] | undefined
}): ReactElement {
  const { t, lang, compiled, mc, unit, liveSeries } = props
  const pct = (mc.success_rate * 100).toFixed(1)
  const tone = mc.success_rate < 0.5 ? 'danger' : mc.success_rate < 0.75 ? 'warn' : 'ok'
  const tagTone = tone === 'ok' ? 'success' : tone
  const badgeKey = tone === 'ok' ? 'studio.causal.badgeSafe' : tone === 'warn' ? 'studio.causal.badgeWarn' : 'studio.causal.badgeDanger'
  return (
    <div className="bsim-causal-panel">
      <div className={`bsim-causal-verdict bsim-causal-verdict--${tone}`}>
        <div className="bsim-causal-verdict-copy">
          <strong>{trParams(t, 'studio.causal.chanceHeadline', { pct })}</strong>
          <span>
            {trParams(t, 'studio.causal.chanceBands', {
              p10: formatCausalAmount(mc.p10, unit, lang, t),
              p50: formatCausalAmount(mc.p50, unit, lang, t),
              p90: formatCausalAmount(mc.p90, unit, lang, t),
            })}
          </span>
        </div>
        <Tag tone={tagTone}>{tr(t, badgeKey)}</Tag>
      </div>
      <CausalFanChart t={t} lang={lang} mc={mc} liveSeries={liveSeries} unit={unit} />
      {mc.variance_contributions.length > 0
        ? (
          <div className="bsim-causal-bars" data-causal-variance="true">
            <div className="bsim-chart-title">{tr(t, 'studio.causal.varianceTitle')}</div>
            {mc.variance_contributions.map((vc, idx) => {
              const found = compiled.nodeMap.get(vc.input_id)
              const lbl = found ? nodeLabel(found, lang) : vc.label_zh
              return (
                <div key={vc.input_id} className="bsim-causal-bar-row">
                  <div className="bsim-causal-bar-head">
                    <span>{lbl}</span>
                    <strong>{trParams(t, 'studio.causal.varianceShare', { pct: vc.contribution_pct.toFixed(1) })}</strong>
                  </div>
                  <div className="bsim-gauge-bar">
                    <div
                      className={`bsim-gauge-fill${idx === 0 ? ' bsim-gauge-fill--danger' : ''}`}
                      style={{ width: `${Math.max(4, Math.min(100, vc.contribution_pct)).toFixed(1)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )
        : null}
    </div>
  )
}

function CausalLedgerPanel(props: {
  readonly t: Translator
  readonly lang: UiLang
  readonly labProps: StudioLabProps
  readonly causal: StudioCausalData
  readonly compiled: CausalCompiledModel
  readonly liveEval: ReturnType<typeof evaluateCausalCompiled>
}): ReactElement {
  const { t, lang, labProps, causal, compiled, liveEval } = props
  const lastIdx = causal.horizon - 1
  const audit = causal.omission_audit
  return (
    <div className="bsim-causal-panel">
      <div className="bsim-card-head" style={{ marginBottom: 4 }}>
        <div className="bsim-chart-title">{tr(t, 'studio.causal.ledgerTitle')}</div>
        {audit
          ? (
            <Tag tone={audit.ok ? 'success' : 'warn'}>
              {audit.ok
                ? tr(t, 'studio.causal.auditOk')
                : trParams(t, 'studio.causal.auditMissing', {
                  items: audit.missing.map(m => (lang === 'en' ? m.key : m.label_zh)).join(tr(t, 'studio.causal.listSep')),
                })}
            </Tag>
          )
          : null}
      </div>
      <div className="bsim-table-wrap" data-causal-ledger="true">
        <table className="bsim-table bsim-causal-ledger-table">
          <thead>
            <tr>
              <th>{tr(t, 'studio.causal.colNode')}</th>
              <th>{tr(t, 'studio.causal.colFormula')}</th>
              <th>{tr(t, 'studio.causal.colValue')}</th>
              <th>{tr(t, 'studio.causal.colRefs')}</th>
            </tr>
          </thead>
          <tbody>
            {compiled.doc.nodes.map((node) => {
              const rawVal = node.kind === 'summary' ? liveEval.summaries[node.id] : liveEval.series[node.id]?.[lastIdx]
              const valText = node.kind === 'summary'
                ? formatSummaryDisplay(node, rawVal, t, lang)
                : formatCausalAmount(rawVal, node.unit, lang, t)
              const refs = liveEval.node_basis_refs[node.id] ?? []
              const statusTone = node.kind === 'input'
                ? (node.status === 'conditional' ? 'warn' : 'success')
                : 'neutral'
              const statusText = node.kind === 'input'
                ? tr(t, node.status === 'conditional' ? 'studio.causal.statusEstimated' : 'studio.causal.statusVerified')
                : tr(t, 'studio.causal.statusComputed')
              return (
                <tr key={node.id}>
                  <td>
                    <div className="bsim-causal-node-cell">
                      <strong>{nodeLabel(node, lang)}</strong>
                      <Tag tone={statusTone}>{statusText}</Tag>
                    </div>
                  </td>
                  <td>
                    <div>{readableCausalExpr(node, compiled.nodeMap, lang)}</div>
                    {node.red_team_note
                      ? (
                        <div className="bsim-causal-rt-note">
                          {`${tr(t, 'studio.causal.redTeamPrefix')}${node.red_team_note}`}
                        </div>
                      )
                      : null}
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{valText}</td>
                  <td>
                    <div className="bsim-causal-ref-cell">
                      {refs.slice(0, 3).map(refId => (
                        <BasisRefChip
                          key={`${node.id}-${refId}`}
                          t={t}
                          refId={refId}
                          basisMap={labProps.basisMap}
                          sourceMap={labProps.sourceMap}
                          sessionId={labProps.sessionId}
                          runPath={labProps.runPath}
                          openDocument={labProps.openDocument}
                        />
                      ))}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/**
 * Read-only interactive What-If lab for unified causal `bizsim-causal-what-if/2` models.
 * Renders verdict card, `?` guide strip, scenario pills, sliders, sensitivity/goal-seek,
 * fixed-seed risk band SVG, and plain-language formula ledger using pure `--dsw-*` tokens.
 */
export function WhatIfCausalLab(props: WhatIfCausalLabProps): ReactElement | null {
  const { t, causal } = props
  const lang = detectLang(t)
  const defaultScenarioId = useMemo(
    () => (causal.scenarios.find(s => s.id.toLowerCase() === 'base') ?? causal.scenarios[0])?.id ?? 'base',
    [causal.scenarios],
  )
  const [activeScenarioId, setActiveScenarioId] = useState<string>(defaultScenarioId)
  const [userOverrides, setUserOverrides] = useState<Record<string, number>>({})
  const [stressActive, setStressActive] = useState(false)
  const [activeTab, setActiveTab] = useState<CausalTab>('sliders')
  const [localDraftSent, setLocalDraftSent] = useState(false)
  const runPathRef = useRef(props.runPath)
  useEffect(() => {
    if (runPathRef.current !== props.runPath) {
      runPathRef.current = props.runPath
      setActiveScenarioId(defaultScenarioId)
      setUserOverrides({})
      setStressActive(false)
      setActiveTab('sliders')
      setLocalDraftSent(false)
    }
  }, [props.runPath, defaultScenarioId])

  const compiledState = useMemo(() => {
    try {
      const compiled = compileCausalModel({
        schema: causal.schema,
        blueprint: causal.blueprint,
        title_zh: causal.title_zh,
        title_en: causal.title_en,
        period_unit: causal.period_unit,
        horizon: causal.horizon,
        nodes: causal.nodes,
        scenarios: causal.scenarios,
        tornado: causal.tornado_config,
        goal_seeks: causal.goal_seeks_config,
        monte_carlo: causal.monte_carlo_config,
      })
      return { ok: true as const, compiled }
    } catch (error: unknown) {
      return { ok: false as const, error: error instanceof Error ? error.message : String(error) }
    }
  }, [causal])

  const baseScenario = causal.scenarios.find(s => s.id === activeScenarioId) ?? causal.scenarios[0]
  const isUntouched = baseScenario?.id === defaultScenarioId && Object.keys(userOverrides).length === 0
  const liveOverrides = useMemo(
    () => mergeOverrides(baseScenario?.overrides, userOverrides),
    [baseScenario?.overrides, userOverrides],
  )
  const evalState = useMemo(() => {
    if (!compiledState.ok) return null
    const { compiled } = compiledState
    try {
      const liveEval = evaluateCausalCompiled(compiled, liveOverrides)
      const headlines = compiled.doc.nodes.filter((n): n is CausalSummaryNode => n.kind === 'summary' && n.is_headline === true)
      const summaries = headlines.length > 0
        ? headlines
        : compiled.doc.nodes.filter((n): n is CausalSummaryNode => n.kind === 'summary')
      const primarySummary = summaries[0]
      const tornadoTargetId = causal.tornado_config?.summary_id ?? primarySummary?.id
      const tornado: readonly CausalTornadoRow[] = isUntouched && causal.tornado
        ? causal.tornado
        : (tornadoTargetId ? runCausalTornado(compiled, tornadoTargetId, causal.tornado_config?.perturbation_pct, liveOverrides) : [])
      const goalSeeks: readonly CausalGoalSeekResult[] = isUntouched && causal.goal_seeks
        ? causal.goal_seeks
        : (causal.goal_seeks_config ?? []).map(spec => runCausalGoalSeek(compiled, { ...spec, base_overrides: liveOverrides }))
      const mc: CausalMonteCarloResult | undefined = isUntouched && causal.monte_carlo
        ? causal.monte_carlo
        : causal.monte_carlo_config
          ? runCausalMonteCarlo(compiled, {
            ...causal.monte_carlo_config,
            trials: Math.min(causal.monte_carlo_config.trials, 600),
            base_overrides: liveOverrides,
          })
          : undefined
      return { ok: true as const, liveEval, summaries, primarySummary, tornado, goalSeeks, mc }
    } catch (error: unknown) {
      return { ok: false as const, error: error instanceof Error ? error.message : String(error) }
    }
  }, [compiledState, causal, isUntouched, liveOverrides])

  if (!compiledState.ok) {
    return renderLabEvalError(compiledState.error, () => {
      setUserOverrides({})
      setStressActive(false)
      setActiveScenarioId(defaultScenarioId)
    }, tr(t, 'studio.whatIfReset'))
  }
  if (!evalState?.ok) {
    return renderLabEvalError(evalState?.error ?? 'evaluation failed', () => {
      setUserOverrides({})
      setStressActive(false)
      setActiveScenarioId(defaultScenarioId)
    }, tr(t, 'studio.whatIfReset'))
  }

  const { compiled } = compiledState
  const { liveEval, summaries, primarySummary, tornado, goalSeeks, mc } = evalState
  const vitalLevers = compiled.doc.nodes.filter((n): n is CausalInputNode => n.kind === 'input' && Boolean(n.vital_lever && n.range))
  const primaryVal = primarySummary ? (liveEval.summaries[primarySummary.id] ?? null) : null
  const verdictTone = computeVerdictTone(primaryVal, mc, liveEval.conditional_refs.length > 0)
  const verdictTitleKey = verdictTone === 'ok'
    ? 'studio.causal.verdictSafeTitle'
    : verdictTone === 'warn'
      ? 'studio.causal.verdictWarnTitle'
      : 'studio.causal.verdictDangerTitle'
  const verdictNoteKey = verdictTone === 'ok'
    ? 'studio.causal.verdictSafeNote'
    : verdictTone === 'warn'
      ? 'studio.causal.verdictWarnNote'
      : 'studio.causal.verdictDangerNote'
  const verdictBadgeKey = verdictTone === 'ok'
    ? 'studio.causal.badgeSafe'
    : verdictTone === 'warn'
      ? 'studio.causal.badgeWarn'
      : 'studio.causal.badgeDanger'
  const titleText = lang === 'en' ? (causal.title_en || causal.title_zh) : causal.title_zh
  const subtitleText = lang === 'en' ? (causal.subtitle_en || causal.subtitle_zh) : causal.subtitle_zh
  const trajId = causal.monte_carlo_config?.trajectory_node_id
  const liveSeries = trajId && !isUntouched ? liveEval.series[trajId] : undefined

  const buildDraft = (): string => {
    const inputs = Object.entries(userOverrides)
      .map(([k, v]) => {
        const node = compiled.nodeMap.get(k)
        return `${node ? nodeLabel(node, lang) : k}=${String(v)}`
      })
      .join(', ') || (baseScenario?.id ?? defaultScenarioId)
    const metrics = summaries.map(s => `${nodeLabel(s, lang)}=${formatSummaryDisplay(s, liveEval.summaries[s.id], t, lang)}`).join(', ')
    return trParams(t, 'studio.causal.draft', { inputs, metrics })
  }

  const mcUnitId = causal.monte_carlo_config?.headline_id ?? causal.monte_carlo_config?.trajectory_node_id
  const mcUnit = (mcUnitId ? compiled.nodeMap.get(mcUnitId)?.unit : undefined) ?? primarySummary?.unit ?? 'CNY'
  const effectiveTab: CausalTab = activeTab === 'chance' && !mc ? 'sliders' : activeTab
  return (
    <section className={`bsim-card bsim-whatif-lab bsim-lab-shell ${studioStyles.studioSection}`} data-studio-lab="what-if">
      {renderStudioLabHeader({
        title: titleText,
        labProps: props,
        localFilled: localDraftSent,
        onLocalFilled: () => { setLocalDraftSent(true) },
        stressId: 'what-if',
        stressLabel: vitalLevers.length > 0
          ? tr(t, stressActive ? 'studio.causal.stressActive' : 'studio.causal.stressLabel')
          : undefined,
        stressActive,
        onStress: vitalLevers.length > 0
          ? () => {
            if (stressActive) {
              setUserOverrides({})
              setStressActive(false)
            } else {
              setUserOverrides(pickStressOverrides(compiled, tornado, vitalLevers))
              setStressActive(true)
            }
          }
          : undefined,
        onReset: () => {
          setActiveScenarioId(defaultScenarioId)
          setUserOverrides({})
          setStressActive(false)
        },
        buildDraft,
      })}

      <div className="bsim-causal-subline">
        {subtitleText ? <span>{subtitleText}</span> : null}
        <Tag tone="neutral">{trParams(t, 'studio.causal.horizonTag', { n: String(causal.horizon) })}</Tag>
      </div>

      <details className="bsim-causal-guide" data-causal-guide="true">
        <summary>{tr(t, 'studio.causal.guideToggle')}</summary>
        <ul>
          <li>{tr(t, 'studio.causal.guide1')}</li>
          <li>{tr(t, 'studio.causal.guide2')}</li>
          <li>{tr(t, 'studio.causal.guide3')}</li>
          <li>{tr(t, 'studio.causal.guide4')}</li>
        </ul>
      </details>

      {causal.scenarios.length > 1
        ? (
          <div className="bsim-preset-row" role="group" aria-label={tr(t, 'studio.scenarioPresetsLabel')}>
            <span className="bsim-preset-label">{tr(t, 'studio.scenarioPresetsLabel')}</span>
            {causal.scenarios.map((scen) => {
              const active = scen.id === baseScenario?.id
              const lbl = lang === 'en' ? (scen.label_en || scen.label_zh) : scen.label_zh
              return (
                <button
                  key={scen.id}
                  type="button"
                  data-scenario-preset={scen.id}
                  aria-pressed={active}
                  className={`bsim-preset-pill${active ? ' bsim-preset-pill--active' : ''}`}
                  onClick={() => {
                    setActiveScenarioId(scen.id)
                    setUserOverrides({})
                    setStressActive(false)
                  }}
                >
                  {lbl}
                </button>
              )
            })}
          </div>
        )
        : null}

      <div className={`bsim-causal-verdict bsim-causal-verdict--${verdictTone}`} data-causal-verdict={verdictTone}>
        <div className="bsim-causal-verdict-copy">
          <strong>
            {trParams(t, verdictTitleKey, {
              value: primarySummary ? formatSummaryDisplay(primarySummary, primaryVal, t, lang) : '—',
            })}
          </strong>
          <span>{tr(t, verdictNoteKey)}</span>
        </div>
        <Tag tone={verdictTone === 'ok' ? 'success' : verdictTone === 'warn' ? 'warn' : 'danger'}>
          {tr(t, verdictBadgeKey)}
        </Tag>
      </div>

      <div className="bsim-whatif-kpis">
        {summaries.map(s => (
          <div key={s.id} className="bsim-kpi-box" data-kpi-id={s.id}>
            <div className="bsim-kpi-label" title={`${s.id} (calc.causal_eval.v2)`}>{nodeLabel(s, lang)}</div>
            <div className="bsim-kpi-num">{formatSummaryDisplay(s, liveEval.summaries[s.id], t, lang)}</div>
          </div>
        ))}
      </div>

      <div className="bsim-causal-tabs" role="tablist" aria-label={titleText}>
        {([
          ['sliders', 'studio.causal.tabSliders'],
          ...(mc ? [['chance', 'studio.causal.tabChance'] as const] : []),
          ['ledger', 'studio.causal.tabLedger'],
        ] as const).map(([tabId, labelKey]) => (
          <button
            key={tabId}
            type="button"
            role="tab"
            data-causal-tab={tabId}
            aria-selected={effectiveTab === tabId}
            className={`bsim-causal-tab${effectiveTab === tabId ? ' bsim-causal-tab--active' : ''}`}
            onClick={() => { setActiveTab(tabId) }}
          >
            {tr(t, labelKey)}
          </button>
        ))}
      </div>

      {effectiveTab === 'sliders'
        ? (
          <CausalSlidersPanel
            t={t}
            lang={lang}
            labProps={props}
            vitalLevers={vitalLevers}
            liveOverrides={liveOverrides}
            tornado={tornado}
            goalSeeks={goalSeeks}
            compiled={compiled}
            onChangeLever={(id, nextVal) => {
              setStressActive(false)
              setUserOverrides(prev => ({ ...prev, [id]: nextVal }))
            }}
          />
        )
        : null}
      {effectiveTab === 'chance' && mc
        ? (
          <CausalChancePanel
            t={t}
            lang={lang}
            compiled={compiled}
            mc={mc}
            unit={mcUnit}
            liveSeries={liveSeries}
          />
        )
        : null}
      {effectiveTab === 'ledger'
        ? <CausalLedgerPanel t={t} lang={lang} labProps={props} causal={causal} compiled={compiled} liveEval={liveEval} />
        : null}

      {renderLabProvenanceRefs([], liveEval.conditional_refs, props)}
    </section>
  )
}
