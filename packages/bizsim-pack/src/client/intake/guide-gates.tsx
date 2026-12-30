import { useMemo, useState, type ReactElement } from 'react'
import { DEFAULT_SIMULATION_METHOD } from '../../shared/methods/types.ts'
import {
  compileCausalModel,
  evaluateCausalCompiled,
  type CausalInputNode,
  type CausalSummaryNode,
  type StudioCausalData,
} from '../../shared/methods/what-if-causal.ts'
import { STUDIO_LAB_HOST_FACTORY } from '../contract/constants.ts'
import { reportClientWarn } from '../contract/diagnostics.ts'
import { fill, tr, trParams, verdictLabel } from '../contract/style.ts'
import { canonicalSeatLabel } from '../contract/trust-proof.ts'
import type {
  ProjectionData,
  RenderFactorySlotFn,
  StudioBasisItem,
  StudioData,
  StudioLabProps,
  StudioSourceItem,
  Translator,
} from '../contract/types.ts'

export type GateId = 1 | 2 | 3 | 4 | 5

export interface GateArtifactProps {
  readonly gate: GateId
  readonly specimenId: string
  readonly title: string
  readonly question: string
  readonly t: Translator
  readonly lang: 'zh' | 'en'
  readonly projection: ProjectionData
  readonly studio: StudioData
  readonly renderFactorySlot?: RenderFactorySlotFn | undefined
  readonly renderSpecimenDossier?: ((pair: {
    p: ProjectionData
    studio: StudioData
    renderFactorySlot?: RenderFactorySlotFn | undefined
  }) => ReactElement | null) | undefined
}

function indexBasis(items: readonly StudioBasisItem[] | undefined): Record<string, StudioBasisItem> {
  const map: Record<string, StudioBasisItem> = {}
  for (const item of items ?? []) map[item.id] = item
  return map
}

function indexSources(items: readonly StudioSourceItem[] | undefined): Record<string, StudioSourceItem> {
  const map: Record<string, StudioSourceItem> = {}
  for (const item of items ?? []) map[item.id] = item
  return map
}

function formatMetricAmount(
  val: number | null | undefined,
  unit: string,
  lang: 'zh' | 'en',
  t: Translator,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—'
  const lower = unit.toLowerCase()
  if (lower === 'ratio' || lower.startsWith('ratio/')) return `${(val * 100).toFixed(1)}%`
  const abs = Math.abs(val)
  const sign = val < 0 ? '-' : ''
  if (lower.startsWith('cny') || lower.startsWith('usd') || lower.startsWith('eur')) {
    const ccy = unit.split('/')[0] ?? unit
    if (lang === 'zh' && abs >= 10000) return trParams(t, 'studio.causal.unitWan', { val: `${sign}${(abs / 10000).toFixed(1)}`, ccy })
    if (lang === 'en' && abs >= 1_000_000) return trParams(t, 'studio.causal.unitMillion', { val: `${sign}${(abs / 1_000_000).toFixed(2)}`, ccy })
    return `${Math.round(val).toLocaleString()} ${ccy}`
  }
  return `${Math.round(val * 100) / 100}${unit ? ` ${unit}` : ''}`
}

function statusMeta(status: string, t: Translator): { readonly cls: string; readonly label: string } {
  if (status === 'missing' || status === 'conflicting' || status === 'excluded') {
    return { cls: 'missing', label: tr(t, 'guide.art.statusMissing') }
  }
  if (status === 'conditional') {
    return { cls: 'conditional', label: tr(t, 'guide.art.statusConditional') }
  }
  return { cls: 'verified', label: tr(t, 'guide.art.statusVerified') }
}

function pickBasisPreviewRows(items: readonly StudioBasisItem[]): readonly StudioBasisItem[] {
  const missing = items.filter(i => i.status === 'missing' || i.status === 'conflicting')
  const conditional = items.filter(i => i.status === 'conditional')
  const usable = items.filter(i => i.status === 'usable')
  return [...usable.slice(0, 3), ...conditional.slice(0, 3), ...missing.slice(0, 3)].slice(0, 8)
}

function GateBasisPanel({ projection, studio, question, t }: GateArtifactProps): ReactElement {
  const counts = studio.basis?.counts
  const items = pickBasisPreviewRows(studio.basis?.items ?? [])
  const digest = projection.brief?.provenance?.source_basis_digest ?? ''
  const shortDigest = digest ? `${digest.slice(0, 12)}…` : '—'
  return <div className="bsim-guide-art" data-guide-stage-panel="1">
    <div className="bsim-guide-art-head">
      <div>
        <span className="bsim-guide-art-kicker">{tr(t, 'guide.art.basisKicker')}</span>
        <h3>{projection.run?.question || question}</h3>
      </div>
      <div className="bsim-guide-counts">
        <span className="bsim-guide-pill bsim-guide-pill--verified">{fill(tr(t, 'guide.art.basisVerified'), { n: counts?.usable ?? 0 })}</span>
        <span className="bsim-guide-pill bsim-guide-pill--conditional">{fill(tr(t, 'guide.art.basisConditional'), { n: counts?.conditional ?? 0 })}</span>
        <span className="bsim-guide-pill bsim-guide-pill--missing">{fill(tr(t, 'guide.art.basisMissing'), { n: counts?.missing ?? 0 })}</span>
      </div>
    </div>
    <div className="bsim-guide-table-wrap">
      <table className="bsim-guide-table">
        <thead>
          <tr>
            <th>{tr(t, 'guide.art.colId')}</th>
            <th>{tr(t, 'guide.art.colItem')}</th>
            <th>{tr(t, 'guide.art.colValue')}</th>
            <th>{tr(t, 'guide.art.colStatus')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const status = item.status ?? 'usable'
            const meta = statusMeta(status, t)
            const valDisplay = status === 'missing' || !item.value || item.value === 'missing'
              ? '—'
              : `${item.value}${item.unit ? ` ${item.unit}` : ''}`
            return <tr key={item.id} className={`bsim-guide-row--${meta.cls}`}>
              <td className="bsim-guide-code">{item.id}</td>
              <td><strong>{item.label}</strong></td>
              <td className="bsim-guide-num">{valDisplay}</td>
              <td><span className={`bsim-guide-pill bsim-guide-pill--${meta.cls}`}>{meta.label}</span></td>
            </tr>
          })}
        </tbody>
      </table>
    </div>
    <div className="bsim-guide-freeze">
      <strong>{tr(t, 'guide.art.freezeTitle')}</strong>
      <span>{fill(tr(t, 'guide.art.freezeDigest'), { digest: shortDigest })}</span>
    </div>
  </div>
}

function GateWhatIfPanel(props: GateArtifactProps): ReactElement {
  const { studio, projection, specimenId, t, renderFactorySlot, renderSpecimenDossier } = props
  const labProps: StudioLabProps = useMemo(() => ({
    t,
    studio,
    basisMap: indexBasis(studio.basis?.items),
    sourceMap: indexSources(studio.sources),
    runPath: `specimen:${specimenId}`,
    inputActions: null,
  }), [t, studio, specimenId])
  const method = typeof studio.method === 'string' && studio.method.trim() !== ''
    ? studio.method.trim()
    : DEFAULT_SIMULATION_METHOD
  const renderedLab = typeof renderFactorySlot === 'function'
    ? renderFactorySlot(STUDIO_LAB_HOST_FACTORY, { method, labProps })
    : (typeof renderSpecimenDossier === 'function'
      ? renderSpecimenDossier({ p: projection, studio, renderFactorySlot })
      : null)
  return <div className="bsim-guide-art" data-guide-stage-panel="2">
    <div className="bsim-guide-art-head">
      <div>
        <span className="bsim-guide-art-kicker">{tr(t, 'guide.art.whatIfKicker')}</span>
      </div>
    </div>
    {renderedLab}
  </div>
}

function computeRedTeamStress(causal: StudioCausalData | undefined): {
  readonly primary: CausalSummaryNode
  readonly baseVal: number | null
  readonly stressedVal: number | null
} | null {
  if (!causal) return null
  try {
    const compiled = compileCausalModel({
      schema: causal.schema,
      blueprint: causal.blueprint,
      title_zh: causal.title_zh,
      title_en: causal.title_en,
      subtitle_zh: causal.subtitle_zh,
      subtitle_en: causal.subtitle_en,
      period_unit: causal.period_unit,
      horizon: causal.horizon,
      nodes: causal.nodes,
      scenarios: causal.scenarios,
      tornado: causal.tornado_config,
      goal_seeks: causal.goal_seeks_config,
      monte_carlo: causal.monte_carlo_config,
    })
    const summaries = compiled.doc.nodes.filter((n): n is CausalSummaryNode => n.kind === 'summary')
    const primary = summaries.find(s => s.is_headline) ?? summaries[0]
    if (!primary) return null
    const baseEval = evaluateCausalCompiled(compiled, {})
    const overrides: Record<string, number> = {}
    const tornado = causal.tornado ?? []
    const ranked = tornado.length > 0
      ? tornado.slice(0, 2).map(r => r.input_id)
      : compiled.doc.nodes.filter((n): n is CausalInputNode => n.kind === 'input' && Boolean(n.vital_lever && n.range)).slice(0, 2).map(n => n.id)
    for (const id of ranked) {
      const node = compiled.nodeMap.get(id)
      if (!node || node.kind !== 'input' || !node.range) continue
      const row = tornado.find(r => r.input_id === id)
      overrides[id] = row && row.kpi_at_low > row.kpi_at_high ? node.range.max : node.range.min
    }
    const stressedEval = evaluateCausalCompiled(compiled, overrides)
    return {
      primary,
      baseVal: baseEval.summaries[primary.id] ?? null,
      stressedVal: stressedEval.summaries[primary.id] ?? null,
    }
  } catch (error: unknown) {
    reportClientWarn('guide red-team stress evaluation failed', error)
    return null
  }
}

function localizedCausalLabel(
  causal: StudioCausalData | undefined,
  nodeId: string,
  fallbackZh: string,
  lang: 'zh' | 'en',
): string {
  const node = causal?.nodes.find(n => n.id === nodeId)
  if (lang === 'en') return node?.label_en || node?.label_zh || fallbackZh
  return node?.label_zh || fallbackZh
}

function GateRedTeamPanel({ projection, studio, t, lang }: GateArtifactProps): ReactElement {
  const [attacked, setAttacked] = useState(false)
  const redTeam = projection.brief?.against?.red_team ?? []
  const causal = studio.model?.causal
  const tornado = causal?.tornado ?? []
  const maxSwing = Math.max(1, ...tornado.map(r => r.swing))
  const topDriver = causal?.monte_carlo?.variance_contributions[0]
  const stressInfo = useMemo(() => computeRedTeamStress(causal), [causal])
  const tornadoSummaryUnit = causal?.nodes.find(n => n.id === causal.tornado_config?.summary_id)?.unit
    ?? stressInfo?.primary.unit
    ?? 'CNY'
  const baseStr = stressInfo ? formatMetricAmount(stressInfo.baseVal, stressInfo.primary.unit, lang, t) : '—'
  const stressedStr = stressInfo ? formatMetricAmount(stressInfo.stressedVal, stressInfo.primary.unit, lang, t) : '—'
  return <div className="bsim-guide-art" data-guide-stage-panel="3">
    <div className="bsim-guide-art-head">
      <div>
        <span className="bsim-guide-art-kicker bsim-guide-art-kicker--danger">{tr(t, 'guide.art.redTeamKicker')}</span>
      </div>
      <span className="bsim-guide-pill bsim-guide-pill--missing">{tr(t, 'guide.art.redTeamIso')}</span>
    </div>
    {redTeam.map((row, idx) => <div key={`${row.failure_mode}-${idx}`} className="bsim-guide-rt-card">
      <span className="bsim-guide-rt-tag">{tr(t, 'guide.art.redTeamFinding')}</span>
      <p>{row.failure_mode}</p>
      {row.kill_criterion && <div className="bsim-guide-kill">
        <strong>{tr(t, 'guide.art.redTeamKill')}</strong>
        <span>{row.kill_criterion}</span>
      </div>}
    </div>)}
    {stressInfo && <div className={`bsim-guide-stress-box${attacked ? ' bsim-guide-stress-box--hit' : ''}`}>
      <div className="bsim-guide-stress-head">
        <strong>{tr(t, 'guide.art.redTeamStressTitle')}</strong>
        <button
          type="button"
          className={`bsim-guide-stress-btn${attacked ? ' bsim-guide-stress-btn--hit' : ''}`}
          data-guide-redteam-stress="true"
          aria-pressed={attacked}
          onClick={() => { setAttacked(v => !v) }}
        >
          {tr(t, attacked ? 'guide.art.redTeamStressReset' : 'guide.art.redTeamStressRun')}
        </button>
      </div>
      <p className="bsim-guide-stress-res" aria-live="polite">
        {attacked
          ? fill(tr(t, 'guide.art.redTeamStressHit'), { base: baseStr, stressed: stressedStr })
          : fill(tr(t, 'guide.art.redTeamStressIdle'), { base: baseStr })}
      </p>
    </div>}
    {tornado.length > 0 && <div className="bsim-guide-tornado">
      <div className="bsim-guide-tornado-head">
        <strong>{tr(t, 'guide.art.redTeamTornado')}</strong>
        {topDriver && <span>{fill(tr(t, 'guide.art.redTeamDriver'), {
          name: localizedCausalLabel(causal, topDriver.input_id, topDriver.label_zh, lang),
          pct: String(topDriver.contribution_pct),
        })}</span>}
      </div>
      <div className="bsim-guide-tornado-list">
        {tornado.slice(0, 4).map(row => <div key={row.input_id} className="bsim-guide-trow">
          <div className="bsim-guide-trow-h">
            <span>{localizedCausalLabel(causal, row.input_id, row.label_zh, lang)}{row.basis_ref ? ` (${row.basis_ref})` : ''}</span>
            <strong>{formatMetricAmount(row.swing, tornadoSummaryUnit, lang, t)}</strong>
          </div>
          <div className="bsim-guide-ttrack">
            <div className="bsim-guide-tbar" style={{ width: `${Math.max(8, Math.round((row.swing / maxSwing) * 100))}%` }} />
          </div>
        </div>)}
      </div>
    </div>}
  </div>
}

function stanceTone(bucket: string): 'missing' | 'conditional' | 'verified' {
  if (bucket === 'oppose') return 'missing'
  if (bucket === 'support') return 'verified'
  return 'conditional'
}

function GatePanelSplitPanel({ projection, studio, t }: GateArtifactProps): ReactElement {
  const verdicts = studio.verdicts ?? []
  const dissent = projection.brief?.against?.dissent ?? []
  const gaps = projection.brief?.gaps ?? []
  return <div className="bsim-guide-art" data-guide-stage-panel="4">
    <div className="bsim-guide-art-head">
      <div>
        <span className="bsim-guide-art-kicker">{tr(t, 'guide.art.panelKicker')}</span>
      </div>
      <span className="bsim-guide-pill bsim-guide-pill--conditional">{tr(t, 'guide.art.panelSplit')}</span>
    </div>
    <div className="bsim-guide-panel-list">
      {verdicts.map((v, idx) => {
        const vLens = v.lens ?? `seat-${idx + 1}`
        const vBucket = v.bucket ?? 'conditional'
        const vVerdict = v.verdict ?? vBucket
        const resolve = dissent.find(d => (d.lens ?? '').toLowerCase() === vLens.toLowerCase())?.what_would_resolve
          ?? v.must_answer?.[0]
          ?? v.kill_criteria?.[0]
          ?? ''
        const note = v.dissent_note || v.top_risks?.[0] || v.top_strengths?.[0] || ''
        return <div key={`${vLens}-${idx}`} className="bsim-guide-seat-card" data-guide-panel-seat={vLens}>
          <div className="bsim-guide-seat-head">
            <strong>{canonicalSeatLabel(t, vLens)}</strong>
            <span className={`bsim-guide-pill bsim-guide-pill--${stanceTone(vBucket)}`}>
              {tr(t, `panel.${vVerdict}`, verdictLabel(t, vVerdict))}
            </span>
          </div>
          {note && <p>{note}</p>}
          {resolve && <div className="bsim-guide-seat-resolve">
            <strong>{tr(t, 'guide.art.panelResolve')}</strong>
            <span>{resolve}</span>
          </div>}
        </div>
      })}
    </div>
    {gaps.length > 0 && <div className="bsim-guide-gaps">
      <strong>{tr(t, 'guide.art.panelGaps')}</strong>
      <ul>
        {gaps.map((g, idx) => <li key={`${g.gap || 'gap'}-${idx}`}>
          <strong>{g.gap}</strong>{g.impact ? ` — ${g.impact}` : ''}
        </li>)}
      </ul>
    </div>}
  </div>
}

function GateBriefPanel(props: GateArtifactProps): ReactElement {
  const { projection, studio, specimenId, t, renderFactorySlot, renderSpecimenDossier } = props
  const [activeClaimIdx, setActiveClaimIdx] = useState(0)
  const [chosenOptIdx, setChosenOptIdx] = useState<number | null>(null)
  const brief = projection.brief
  const crux = brief?.crux ?? []
  const activeClaim = crux[Math.min(activeClaimIdx, Math.max(0, crux.length - 1))]
  const digest = brief?.provenance?.source_basis_digest
  const shortDigest = digest ? `${digest.slice(0, 10)}…` : 'SRC-1'
  const ask = brief?.ask
  return <div className="bsim-guide-art" data-guide-stage-panel="5">
    <div className="bsim-guide-art-head">
      <div>
        <span className="bsim-guide-art-kicker bsim-guide-art-kicker--verified">{tr(t, 'guide.art.briefKicker')}</span>
        <h3>{brief?.call?.confidence_reason || projection.run?.question}</h3>
      </div>
      <a className="bsim-link" href={`bizsim/final?specimen=${encodeURIComponent(specimenId)}`} target="_blank" rel="noreferrer">
        {tr(t, 'guide.art.openFinal')}
      </a>
    </div>
    {crux.length > 0 && <div className="bsim-guide-claims">
      {crux.map((c, idx) => <button
        key={`${c.id || 'crux'}-${idx}`}
        type="button"
        className="bsim-guide-claim"
        aria-pressed={idx === activeClaimIdx}
        onClick={() => { setActiveClaimIdx(idx) }}
      >
        <span><strong>{c.id || `CRUX-${idx + 1}`}</strong>: {c.claim}</span>
        <span className="bsim-guide-claim-cta">{tr(t, idx === activeClaimIdx ? 'guide.art.tracingBtn' : 'guide.art.traceBtn')}</span>
      </button>)}
    </div>}
    {activeClaim && <div className="bsim-guide-trace" data-guide-trace-chain="true">
      <strong>{fill(tr(t, 'guide.art.traceTitle'), { id: activeClaim.id || 'CRUX-1' })}</strong>
      <div className="bsim-guide-trace-chain">
        <span className="bsim-guide-trace-pill">{activeClaim.id || 'CRUX-1'}</span>
        {activeClaim.formula_ref && <span className="bsim-guide-trace-pill">{activeClaim.formula_ref}</span>}
        {activeClaim.refs && activeClaim.refs.length > 0 && <span className="bsim-guide-trace-pill">{activeClaim.refs.join(' · ')}</span>}
        <span className="bsim-guide-trace-pill">{shortDigest}</span>
      </div>
      {activeClaim.why && <p>{activeClaim.why}</p>}
    </div>}
    {brief?.instrument?.not_done && <div className="bsim-guide-notdone">
      <strong>{tr(t, 'guide.art.traceNotDone')}</strong>
      <span>{brief.instrument.not_done}</span>
    </div>}
    {ask && ask.options && ask.options.length > 0 && <div className="bsim-guide-ask">
      <strong>{tr(t, 'guide.art.askTitle')}</strong>
      <p>{ask.question}</p>
      <div className="bsim-guide-ask-opts">
        {ask.options.map((opt, idx) => <button
          key={`${opt.label || 'opt'}-${idx}`}
          type="button"
          className={`bsim-guide-ask-opt${chosenOptIdx === idx ? ' bsim-guide-ask-opt--chosen' : ''}`}
          aria-pressed={chosenOptIdx === idx}
          onClick={() => { setChosenOptIdx(idx) }}
        >
          <strong>{opt.label}{chosenOptIdx === idx ? tr(t, 'guide.art.askChosen') : ''}</strong>
          {opt.consequence && <span>{opt.consequence}</span>}
        </button>)}
      </div>
    </div>}
    {typeof renderSpecimenDossier === 'function' && <details className="bsim-guide-dossier-fold">
      <summary>{tr(t, 'guide.art.fullDossierToggle')}</summary>
      <div className="bsim-guide-dossier-inner">
        {renderSpecimenDossier({ p: projection, studio, renderFactorySlot })}
      </div>
    </details>}
  </div>
}

/** Pure data-driven artifact panel for the active gate (1..5). */
export function GateArtifactPanel(props: GateArtifactProps): ReactElement {
  switch (props.gate) {
    case 1: return <GateBasisPanel {...props} />
    case 2: return <GateWhatIfPanel {...props} />
    case 3: return <GateRedTeamPanel {...props} />
    case 4: return <GatePanelSplitPanel {...props} />
    case 5: return <GateBriefPanel {...props} />
  }
}

/** Honest fail-closed static panel (zero `<input>` controls) when specimen is loading or unavailable. */
export function GateFallbackPanel({
  status,
  question,
  t,
}: {
  readonly status: 'idle' | 'loading' | 'error'
  readonly question: string
  readonly t: Translator
}): ReactElement {
  const isLoading = status === 'loading'
  return <div className="bsim-guide-art">
    <div
      className={`bsim-guide-specimen-state${isLoading ? '' : ' bsim-guide-specimen-state--fallback'}`}
      role="status"
    >
      {tr(t, isLoading ? 'guide.specimenLoading' : 'guide.specimenFallback')}
    </div>
    <p className="bsim-guide-fallback-q">{question}</p>
  </div>
}
