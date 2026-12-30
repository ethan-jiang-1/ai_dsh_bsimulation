import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactElement } from 'react'
import { BizSimMark } from '../contract/brand.tsx'
import { reportClientWarn } from '../contract/diagnostics.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { useLocaleValue } from '../contract/settings.ts'
import { DEFAULT_SPECIMEN_ID, useEngineCatalog, useSpecimen } from '../contract/specimen-store.ts'
import { useCases } from '../contract/store.ts'
import { fill, tr } from '../contract/style.ts'
import type {
  ClientPluginContext,
  LocaleGetter,
  LocaleSubscriber,
  ProjectionData,
  RenderFactorySlotFn,
  StudioData,
  Translator,
  WorkspacesService,
} from '../contract/types.ts'
import { GateArtifactPanel, GateFallbackPanel, type GateId } from './guide-gates.tsx'

export const GUIDE_ID = 'bizsim-guide'
const seenKey = 'bizsim.guide.viewed'
const GATES: readonly GateId[] = [1, 2, 3, 4, 5]
export const EXPLORATORY_DEMO_IDS = ['bp-hardtech-mfg', 'bp-ai-saas-launch', 'bp-chain-expansion'] as const

interface GuideDemoItem {
  readonly id: string
  readonly title: string
  readonly question: string
}

interface GuideSnapshot {
  readonly viewed: boolean
  readonly result: boolean
  readonly specimenId: string
  readonly navSeq: number
}

/** One navigation owner per plugin activation. Never copy a composer snapshot. */
export function createGuide(layout: () => ClientPluginContext['layout']) {
  const listeners = new Set<() => void>()
  let origin: string | null = null
  let trigger: HTMLElement | null = null
  let viewed = false
  try { viewed = window.localStorage.getItem(seenKey) === '1' } catch { /* Storage is optional in private windows. */ }
  let state: GuideSnapshot = { viewed, result: false, specimenId: DEFAULT_SPECIMEN_ID, navSeq: 0 }
  function navigate(result: boolean, back = false, specimenId?: string): boolean {
    const nextSpecimenId = typeof specimenId === 'string' && specimenId.trim() !== ''
      ? specimenId.trim()
      : (result ? state.specimenId : DEFAULT_SPECIMEN_ID)
    let nextOrigin = origin
    let nextTrigger = trigger
    try {
      const host = layout()
      if (!host?.selectPanel) return false
      const current = host.panelInfo?.getSnapshot().activePanelId ?? null
      if (back && current !== GUIDE_ID) return false
      if (
        !back && !result && current === GUIDE_ID
        && state.viewed && state.result === result && state.specimenId === nextSpecimenId
      ) return true
      if (!back && current !== GUIDE_ID) {
        nextOrigin = current
        nextTrigger = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null
      }
      if (back || current !== GUIDE_ID) host.selectPanel(back ? origin : GUIDE_ID)
    } catch (error) {
      reportClientWarn('guide navigation failed', error)
      return false
    }
    if (back) {
      const target = trigger
      origin = null
      trigger = null
      if (target) requestAnimationFrame(() => { if (target.isConnected) target.focus() })
      return true
    }
    origin = nextOrigin
    trigger = nextTrigger
    if (!state.viewed) {
      try { window.localStorage.setItem(seenKey, '1') } catch { /* Keep just the in-memory flag. */ }
    }
    state = { viewed: true, result, specimenId: nextSpecimenId, navSeq: state.navSeq + 1 }
    for (const listener of listeners) listener()
    return true
  }
  return {
    open: () => navigate(false),
    preview: (specimenId?: string) => navigate(true, false, specimenId),
    back: () => navigate(false, true),
    snapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

interface GuideProps {
  guide: ReturnType<typeof createGuide>
  t: Translator
  locale?: LocaleGetter | undefined
  localeSubscribe?: LocaleSubscriber | undefined
  renderFactorySlot?: RenderFactorySlotFn | undefined
  renderSpecimenDossier?: ((pair: {
    p: ProjectionData
    studio: StudioData
    renderFactorySlot?: RenderFactorySlotFn | undefined
  }) => ReactElement | null) | undefined
}

function FirstVisitDot({ workspaces }: { workspaces: WorkspacesService | undefined }): ReactElement | null {
  const { view, paths } = useCases(workspaces)
  const empty = paths.length > 0 && !view.loading && !view.error && view.rows.length === paths.length
    && view.rows.every(row => !row.error && row.runs.length === 0)
  return empty ? <span className="bsim-guide-dot" aria-hidden="true" /> : null
}

export function GuideFooter({
  guide,
  t,
  wide,
  workspaces,
}: GuideProps & { wide: boolean; workspaces: WorkspacesService | undefined }): ReactElement {
  const { viewed } = useSyncExternalStore(guide.subscribe, guide.snapshot)
  const [failed, setFailed] = useState(false)
  const title = t('guide.title')
  return <div className="bsim-guide-footer">
    <DshButton variant="ghost" size="sm" aria-label={title} title={title} onClick={() => { setFailed(!guide.open()) }}>
      <BizSimMark size={18} />{wide && <span>{title}</span>}
      {!viewed && <FirstVisitDot workspaces={workspaces} />}
    </DshButton>
    {failed && <span role="alert">{t('guide.unavailable')}</span>}
  </div>
}

function buildDemoList(
  t: Translator,
  catalogSpecimens: ReturnType<typeof useEngineCatalog>['specimens'],
): readonly GuideDemoItem[] {
  const seeded: GuideDemoItem[] = EXPLORATORY_DEMO_IDS.map(id => ({
    id,
    title: tr(t, `guide.demo.${id}.title`),
    question: tr(t, `guide.demo.${id}.question`),
  }))
  const seen = new Set<string>(EXPLORATORY_DEMO_IDS)
  for (const s of catalogSpecimens) {
    if (!s.id || seen.has(s.id)) continue
    seen.add(s.id)
    seeded.push({ id: s.id, title: s.question || s.id, question: s.question || '' })
  }
  return seeded
}

function RuleColumn({ gate, t }: { readonly gate: GateId; readonly t: Translator }): ReactElement {
  const toneCls = gate === 3 ? ' bsim-guide-rbadge--danger' : (gate === 5 ? ' bsim-guide-rbadge--verified' : '')
  return <aside className="bsim-guide-rule">
    <span className={`bsim-guide-rbadge${toneCls}`}>{tr(t, `guide.gate.${gate}.ruleBadge`)}</span>
    <h2>{tr(t, `guide.gate.${gate}.ruleTitle`)}</h2>
    <div className="bsim-guide-rv-bad">
      <span>{tr(t, `guide.gate.${gate}.badTitle`)}</span>
      <p>{tr(t, `guide.gate.${gate}.badBody`)}</p>
    </div>
    <div className="bsim-guide-rv-good">
      <span>{tr(t, 'guide.rule.goodTitle')}</span>
      <ul>
        <li>{tr(t, `guide.gate.${gate}.good1`)}</li>
        <li>{tr(t, `guide.gate.${gate}.good2`)}</li>
        <li>{tr(t, `guide.gate.${gate}.good3`)}</li>
      </ul>
    </div>
    <div className="bsim-guide-rpass">
      <span className="bsim-guide-pass-dot" aria-hidden="true">✓</span>
      <span>{tr(t, `guide.gate.${gate}.pass`)}</span>
    </div>
  </aside>
}

export function GuidePage({
  guide,
  t,
  locale,
  localeSubscribe,
  renderFactorySlot,
  renderSpecimenDossier,
}: GuideProps): ReactElement {
  const { result, specimenId, navSeq } = useSyncExternalStore(guide.subscribe, guide.snapshot)
  const catalog = useEngineCatalog(true)
  const demos = buildDemoList(t, catalog.specimens)
  const [selectedDemoId, setSelectedDemoId] = useState<string>(specimenId || DEFAULT_SPECIMEN_ID)
  const [gate, setGate] = useState<GateId>(result ? 2 : 1)
  const [failedKey, setFailedKey] = useState<'guide.backUnavailable' | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const gateRefs = useRef<Array<HTMLButtonElement | null>>([])
  const demoRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    setGate(result ? 2 : 1)
    if (specimenId) setSelectedDemoId(specimenId)
  }, [result, specimenId, navSeq])

  const activeDemo = demos.find(d => d.id === selectedDemoId) ?? demos[0] ?? {
    id: DEFAULT_SPECIMEN_ID,
    title: tr(t, 'guide.demo.bp-hardtech-mfg.title'),
    question: tr(t, 'guide.demo.bp-hardtech-mfg.question'),
  }
  const specimen = useSpecimen(activeDemo.id, true)
  const specimenMatched = specimen.status === 'ready'
    && specimen.projection?.specimen?.id === activeDemo.id
    && Boolean(specimen.studio)
  const activeLocale = useLocaleValue(locale, localeSubscribe)
  const lang: 'zh' | 'en' = activeLocale.toLowerCase().startsWith('en') ? 'en' : 'zh'

  useEffect(() => { heading.current?.focus() }, [result])

  const back = (): void => { setFailedKey(guide.back() ? null : 'guide.backUnavailable') }

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing
        || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.repeat) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]:not([data-shortcut-modal="sidebar"]), [data-menu-popup], [role="menu"]')) return
      if (event.target instanceof Element && event.target.closest('[data-shortcut-modal="sidebar"]')) return
      event.preventDefault()
      setFailedKey(guide.back() ? null : 'guide.backUnavailable')
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [guide])

  const onGateKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIdx = (idx + (event.key === 'ArrowRight' ? 1 : GATES.length - 1)) % GATES.length
    const nextGate = GATES[nextIdx]
    if (!nextGate) return
    setGate(nextGate)
    gateRefs.current[nextIdx]?.focus()
  }

  const onDemoKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIdx = (idx + (event.key === 'ArrowRight' ? 1 : demos.length - 1)) % demos.length
    const nextDemo = demos[nextIdx]
    if (!nextDemo) return
    setSelectedDemoId(nextDemo.id)
    demoRefs.current[nextIdx]?.focus()
  }

  const prevGate = gate > 1 ? ((gate - 1) as GateId) : null
  const nextGate = gate < 5 ? ((gate + 1) as GateId) : null

  return <section className="bsim-guide" aria-label={t('guide.title')}>
    <article>
      <header>
        <DshButton variant="ghost" size="sm" onClick={back}>{tr(t, 'guide.back')}</DshButton>
        <span>{tr(t, 'guide.disclosure')}</span>
      </header>
      <div className="bsim-guide-hero">
        <div className="bsim-guide-hero-copy">
          <h1 tabIndex={-1} ref={heading}>{tr(t, 'guide.question')}</h1>
          <p>{tr(t, 'guide.subtitle')}</p>
        </div>
        <div className="bsim-guide-hero-actions">
          <DshButton variant="primary" size="sm" onClick={back}>{tr(t, 'guide.startMine')}</DshButton>
        </div>
      </div>
      {failedKey && <p role="alert">{t(failedKey)}</p>}

      <div className="bsim-guide-ribbon">
        <div className="bsim-guide-ribbon-head">
          <span className="bsim-guide-ribbon-tag">{tr(t, 'guide.ribbonLabel')}</span>
          <strong>{activeDemo.title}</strong>
        </div>
        <div className="bsim-guide-engine-tabs" role="tablist" aria-label={tr(t, 'guide.ribbonLabel')}>
          {demos.map((demo, idx) => <button
            key={demo.id}
            ref={(el) => { demoRefs.current[idx] = el }}
            type="button"
            role="tab"
            tabIndex={activeDemo.id === demo.id ? 0 : -1}
            aria-selected={activeDemo.id === demo.id}
            data-guide-specimen={demo.id}
            className="bsim-guide-engine-tab"
            onClick={() => { setSelectedDemoId(demo.id) }}
            onKeyDown={(event) => { onDemoKeyDown(event, idx) }}
          >
            {demo.title}
          </button>)}
        </div>
      </div>

      <div className="bsim-guide-rail" data-guide-pipeline="true" role="tablist" aria-label={tr(t, 'guide.railLabel')}>
        {GATES.map((id, idx) => <button
          key={id}
          id={`bsim-guide-gate-tab-${id}`}
          ref={(el) => { gateRefs.current[idx] = el }}
          type="button"
          role="tab"
          tabIndex={gate === id ? 0 : -1}
          data-guide-gate={String(id)}
          aria-selected={gate === id}
          aria-controls="bsim-guide-stage-panel"
          className="bsim-guide-node"
          onClick={() => { setGate(id) }}
          onKeyDown={(event) => { onGateKeyDown(event, idx) }}
        >
          <span className="bsim-guide-node-top">
            <span className="bsim-guide-node-step">{tr(t, `guide.gate.${id}.step`)}</span>
            <span className="bsim-guide-node-guard">{tr(t, `guide.gate.${id}.guard`)}</span>
          </span>
          <strong>{tr(t, `guide.gate.${id}.title`)}</strong>
          <span className="bsim-guide-node-sub">{tr(t, `guide.gate.${id}.sub`)}</span>
        </button>)}
      </div>

      <div
        id="bsim-guide-stage-panel"
        className="bsim-guide-stage"
        role="tabpanel"
        aria-labelledby={`bsim-guide-gate-tab-${gate}`}
      >
        <RuleColumn gate={gate} t={t} />
        <div className="bsim-guide-stage-right">
          {specimenMatched && specimen.projection && specimen.studio
            ? <GateArtifactPanel
              key={`${activeDemo.id}-${gate}`}
              gate={gate}
              specimenId={activeDemo.id}
              title={activeDemo.title}
              question={activeDemo.question}
              t={t}
              lang={lang}
              projection={specimen.projection}
              studio={specimen.studio}
              renderFactorySlot={renderFactorySlot}
              renderSpecimenDossier={renderSpecimenDossier}
            />
            : <GateFallbackPanel
              status={specimen.status === 'ready' ? 'loading' : specimen.status}
              question={activeDemo.question}
              t={t}
            />}
          <div className="bsim-guide-stage-nav">
            {prevGate
              ? <DshButton variant="ghost" size="sm" onClick={() => { setGate(prevGate) }}>{tr(t, 'guide.nav.prev')}</DshButton>
              : <span />}
            {nextGate
              ? <DshButton variant="primary" size="sm" onClick={() => { setGate(nextGate) }}>
                {fill(tr(t, 'guide.nav.next'), {
                  step: tr(t, `guide.gate.${nextGate}.step`),
                  title: tr(t, `guide.gate.${nextGate}.title`),
                })}
              </DshButton>
              : <DshButton variant="primary" size="sm" onClick={back}>{tr(t, 'guide.startMine')}</DshButton>}
          </div>
        </div>
      </div>

      <footer className="bsim-guide-boundary-bar">
        <p>{tr(t, 'guide.footer.boundary')}</p>
        <DshButton variant="ghost" size="sm" onClick={back}>{tr(t, 'guide.startMine')}</DshButton>
      </footer>
    </article>
  </section>
}
