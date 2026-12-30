import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactElement } from 'react'
import { BizSimMark } from '../contract/brand.tsx'
import { reportClientWarn } from '../contract/diagnostics.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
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

export const GUIDE_ID = 'bizsim-guide'
const seenKey = 'bizsim.guide.viewed'
const steps = ['basis', 'math', 'risk', 'decision'] as const
const tipIds = [1, 2, 3] as const
const methodIds = [1, 2, 3, 4] as const
const boundaryIds = [1, 2, 3] as const
export const EXPLORATORY_DEMO_IDS = ['bp-chain-expansion', 'bp-ai-saas-launch', 'bp-hardtech-mfg'] as const
type Step = typeof steps[number]
type ExploratoryDemoId = typeof EXPLORATORY_DEMO_IDS[number]

interface GuideDemoItem {
  readonly id: ExploratoryDemoId
  readonly title: string
  readonly tag: string
  readonly question: string
  readonly available: boolean
}

interface GuideSnapshot {
  readonly viewed: boolean
  readonly result: boolean
  readonly specimenId: string
}

/** One navigation owner per plugin activation. Never copy a composer snapshot. */
export function createGuide(layout: () => ClientPluginContext['layout']) {
  const listeners = new Set<() => void>()
  let origin: string | null = null
  let trigger: HTMLElement | null = null
  let viewed = false
  try { viewed = window.localStorage.getItem(seenKey) === '1' } catch { /* Storage is optional in private windows. */ }
  let state: GuideSnapshot = { viewed, result: false, specimenId: DEFAULT_SPECIMEN_ID }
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
      if (!back && current === GUIDE_ID && state.viewed && state.result === result && state.specimenId === nextSpecimenId) return true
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
    state = { viewed: true, result, specimenId: nextSpecimenId }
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

function CausalFlowDiagram({ t }: { t: Translator }): ReactElement {
  const title = tr(t, 'guide.diagramTitle')
  const stepKeys = [
    { num: 1, title: 'guide.diagramStep1Title', desc: 'guide.diagramStep1Desc' },
    { num: 2, title: 'guide.diagramStep2Title', desc: 'guide.diagramStep2Desc' },
    { num: 3, title: 'guide.diagramStep3Title', desc: 'guide.diagramStep3Desc' },
  ] as const
  return <section className="bsim-guide-diagram" data-guide-causal-diagram="true" aria-label={title}>
    <h2 className="bsim-guide-diagram-title">{title}</h2>
    <svg viewBox="0 0 720 112" role="img" aria-label={title}>
      <rect x={8} y={10} width={206} height={92} rx={10} fill="var(--dsw-alias-bg-base)" stroke="var(--dsw-alias-border-l2)" strokeWidth={1} />
      <rect x={28} y={32} width={166} height={8} rx={4} fill="var(--dsw-alias-bg-layer-2)" />
      <rect x={54} y={32} width={114} height={8} rx={4} fill="var(--dsw-alias-state-business-tertiary)" />
      <circle cx={54} cy={36} r={5} fill="var(--dsw-alias-label-secondary)" />
      <circle cx={111} cy={36} r={6} fill="var(--dsw-alias-state-business-primary)" />
      <circle cx={168} cy={36} r={5} fill="var(--dsw-alias-label-secondary)" />
      <rect x={28} y={54} width={96} height={6} rx={3} fill="var(--dsw-alias-border-l1)" />
      <rect x={28} y={66} width={140} height={6} rx={3} fill="var(--dsw-alias-border-l2)" />
      <rect x={28} y={78} width={72} height={6} rx={3} fill="var(--dsw-alias-state-warn-primary)" />
      <line x1={218} y1={56} x2={244} y2={56} stroke="var(--dsw-alias-state-business-primary)" strokeWidth={2} />
      <polygon points="244,50 254,56 244,62" fill="var(--dsw-alias-state-business-primary)" />
      <rect
        x={258}
        y={10}
        width={204}
        height={92}
        rx={10}
        fill="var(--dsw-alias-state-business-tertiary)"
        stroke="var(--dsw-alias-state-business-primary)"
        strokeWidth={1.2}
      />
      <rect x={278} y={26} width={64} height={14} rx={4} fill="var(--dsw-alias-bg-base)" stroke="var(--dsw-alias-border-l2)" strokeWidth={0.8} />
      <line x1={342} y1={33} x2={372} y2={33} stroke="var(--dsw-alias-state-business-primary)" strokeWidth={1.2} />
      <rect x={372} y={26} width={70} height={14} rx={4} fill="var(--dsw-alias-bg-base)" stroke="var(--dsw-alias-border-l2)" strokeWidth={0.8} />
      <rect x={278} y={50} width={104} height={12} rx={4} fill="var(--dsw-alias-bg-base)" stroke="var(--dsw-alias-border-l2)" strokeWidth={0.8} />
      <circle cx={426} cy={56} r={9} fill="var(--dsw-alias-state-warn-tertiary)" stroke="var(--dsw-alias-state-warn-primary)" strokeWidth={1.2} />
      <rect x={425} y={51} width={2} height={6} rx={1} fill="var(--dsw-alias-state-warn-primary)" />
      <circle cx={426} cy={60} r={1.2} fill="var(--dsw-alias-state-warn-primary)" />
      <rect x={278} y={72} width={164} height={12} rx={4} fill="var(--dsw-alias-bg-base)" stroke="var(--dsw-alias-border-l2)" strokeWidth={0.8} />
      <line x1={466} y1={56} x2={492} y2={56} stroke="var(--dsw-alias-state-business-primary)" strokeWidth={2} />
      <polygon points="492,50 502,56 492,62" fill="var(--dsw-alias-state-business-primary)" />
      <rect x={506} y={10} width={206} height={92} rx={10} fill="var(--dsw-alias-bg-base)" stroke="var(--dsw-alias-border-l2)" strokeWidth={1} />
      <rect x={528} y={58} width={22} height={26} rx={4} fill="var(--dsw-alias-border-l1)" />
      <rect x={562} y={42} width={22} height={42} rx={4} fill="var(--dsw-alias-state-business-primary)" />
      <rect x={596} y={64} width={22} height={20} rx={4} fill="var(--dsw-alias-state-warn-primary)" />
      <rect x={630} y={32} width={22} height={52} rx={4} fill="var(--dsw-alias-state-business-primary)" opacity={0.7} />
      <rect x={664} y={48} width={24} height={36} rx={4} fill="var(--dsw-alias-state-business-tertiary)" stroke="var(--dsw-alias-state-business-primary)" />
      <line x1={524} y1={88} x2={694} y2={88} stroke="var(--dsw-alias-border-l2)" strokeWidth={1} />
    </svg>
    <div className="bsim-guide-grid">
      {stepKeys.map(item => <section key={item.num} className={item.num === 2 ? 'bsim-guide-col--active' : undefined}>
        <h2>{tr(t, item.title)}</h2>
        <p>{tr(t, item.desc)}</p>
      </section>)}
    </div>
  </section>
}

export function GuidePage({
  guide,
  t,
  renderFactorySlot,
  renderSpecimenDossier,
}: GuideProps): ReactElement {
  const { result, specimenId } = useSyncExternalStore(guide.subscribe, guide.snapshot)
  const catalog = useEngineCatalog(true)
  const demos: readonly GuideDemoItem[] = EXPLORATORY_DEMO_IDS.map(id => ({
    id,
    title: tr(t, `guide.demo.${id}.title`),
    tag: tr(t, `guide.demo.${id}.tag`),
    question: tr(t, `guide.demo.${id}.question`),
    available: catalog.specimens.length === 0 || catalog.specimens.some(s => s.id === id),
  }))
  const [selectedDemoId, setSelectedDemoId] = useState<string>(DEFAULT_SPECIMEN_ID)
  const defaultDemo: GuideDemoItem = {
    id: 'bp-chain-expansion',
    title: tr(t, 'guide.demo.bp-chain-expansion.title'),
    tag: tr(t, 'guide.demo.bp-chain-expansion.tag'),
    question: tr(t, 'guide.demo.bp-chain-expansion.question'),
    available: true,
  }
  const activeDemo = (result ? demos.find(d => d.id === specimenId) : undefined)
    ?? demos.find(d => d.id === selectedDemoId)
    ?? demos[0]
    ?? defaultDemo
  const activeSpecimenId = result ? (specimenId || activeDemo.id) : activeDemo.id
  const specimen = useSpecimen(activeSpecimenId, result)
  const [step, setStep] = useState<Step>('math')
  const [failedKey, setFailedKey] = useState<'guide.unavailable' | 'guide.backUnavailable' | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([])
  const demoRefs = useRef<Array<HTMLButtonElement | null>>([])
  useEffect(() => { heading.current?.focus() }, [result, activeSpecimenId])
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
  const onStepKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIdx = (idx + (event.key === 'ArrowRight' ? 1 : steps.length - 1)) % steps.length
    const nextStep = steps[nextIdx]
    if (!nextStep) return
    setStep(nextStep)
    stepRefs.current[nextIdx]?.focus()
  }
  const selectDemo = (demo: GuideDemoItem): void => {
    setSelectedDemoId(demo.id)
    if (result) {
      setFailedKey(guide.preview(demo.id) ? null : 'guide.unavailable')
    }
  }
  const onDemoKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const len = demos.length
    const nextIdx = (idx + (event.key === 'ArrowRight' ? 1 : len - 1)) % len
    const nextDemo = demos[nextIdx]
    if (!nextDemo) return
    selectDemo(nextDemo)
    demoRefs.current[nextIdx]?.focus()
  }
  const readyPair = result
    && specimen.status === 'ready'
    && specimen.projection !== null
    && specimen.studio !== null
    && typeof renderSpecimenDossier === 'function'
    ? { p: specimen.projection, studio: specimen.studio, renderFactorySlot }
    : null
  const showSpecimenLoading = result && specimen.status === 'loading' && typeof renderSpecimenDossier === 'function'
  const showSpecimenFallback = result && !readyPair && !showSpecimenLoading
  const staticWalkthrough = <div className="bsim-guide-anatomy">
    <div className="bsim-guide-anatomy-head">
      <span className="bsim-guide-anatomy-title">{t('guide.title')}</span>
      {!result && <div className="bsim-guide-steps" role="group" aria-label={t('guide.disclosure')}>
        {steps.map((id, idx) => <button
          key={id}
          ref={(el) => { stepRefs.current[idx] = el }}
          type="button"
          aria-pressed={id === step}
          onClick={() => { setStep(id) }}
          onKeyDown={(event) => { onStepKeyDown(event, idx) }}
        >{t(`guide.${id}`)}</button>)}
      </div>}
    </div>
    <div className="bsim-guide-grid" aria-live="polite">
      {(['input', 'check', 'output'] as const).map(col => <section
        key={col}
        className={col === 'check' ? 'bsim-guide-col--active' : undefined}
      >
        <h2>{t(`guide.${col}`)}</h2>
        <p>{t(`guide.${result ? 'math' : step}.${col}`)}</p>
      </section>)}
    </div>
    <p className="bsim-guide-limit">{t('guide.limit')}</p>
  </div>
  return <section className="bsim-guide" aria-label={t('guide.title')}>
    <article>
      <header>
        <DshButton variant="ghost" size="sm" onClick={back}>{t('guide.back')}</DshButton>
        <span>{result ? fill(t('guide.specimenDisclosure'), { title: activeDemo.title }) : t('guide.disclosure')}</span>
      </header>
      <div className="bsim-guide-hero">
        <div className="bsim-guide-hero-copy">
          <h1 tabIndex={-1} ref={heading}>
            {result ? fill(t('guide.result'), { title: activeDemo.title }) : t('guide.question')}
          </h1>
          <p>{result ? fill(t('guide.summary'), { question: activeDemo.question }) : t('guide.subtitle')}</p>
        </div>
        <div className="bsim-guide-hero-actions">
          <DshButton
            variant="primary"
            size="sm"
            onClick={() => {
              const ok = result ? guide.open() : guide.preview(activeDemo.id)
              setFailedKey(ok ? null : 'guide.unavailable')
            }}
          >
            {result ? t('guide.backToGuide') : t('intake.v7.demoTitle')}
          </DshButton>
        </div>
      </div>
      {failedKey && <p role="alert">{t(failedKey)}</p>}
      {!result && <CausalFlowDiagram t={t} />}
      <section className="bsim-guide-engines" aria-label={tr(t, 'guide.enginesTitle')}>
        <div className="bsim-guide-engines-head">
          <h2 className="bsim-guide-engines-title">{tr(t, 'guide.enginesTitle')}</h2>
          <p className="bsim-guide-engines-hint">{tr(t, 'guide.enginesHint')}</p>
        </div>
        <div className="bsim-guide-engine-tabs" role="tablist" aria-label={tr(t, 'guide.enginesTitle')}>
          {demos.map((demo, idx) => {
            const active = activeDemo.id === demo.id
            return (
              <button
                key={demo.id}
                ref={(el) => { demoRefs.current[idx] = el }}
                type="button"
                role="tab"
                aria-selected={active}
                data-guide-specimen={demo.id}
                className="bsim-guide-engine-tab"
                onClick={() => { selectDemo(demo) }}
                onKeyDown={(event) => { onDemoKeyDown(event, idx) }}
              >
                {demo.title}
              </button>
            )
          })}
        </div>
        <div className="bsim-guide-engine-spotlight">
          <div className="bsim-guide-engine-spotlight-copy">
            <div>
              <strong>{activeDemo.title}</strong>{' '}
              <span className="bsim-guide-demo-tag">{activeDemo.tag}</span>
            </div>
            <p>{activeDemo.question}</p>
          </div>
          {!result && activeDemo.available && (
            <DshButton
              type="button"
              variant="primary"
              size="sm"
              data-guide-open-specimen={activeDemo.id}
              onClick={() => { setFailedKey(guide.preview(activeDemo.id) ? null : 'guide.unavailable') }}
            >
              {fill(tr(t, 'guide.tryEngineSpecimen'), { title: activeDemo.title })}
            </DshButton>
          )}
        </div>
      </section>
      {result && <div className="bsim-guide-specimen-banner">
        <strong>{fill(t('guide.specimenBanner'), { title: activeDemo.title })}</strong>
        <span>{t('guide.specimenHint')}</span>
      </div>}
      {showSpecimenLoading && <div className="bsim-guide-specimen-state" role="status">{t('guide.specimenLoading')}</div>}
      {showSpecimenFallback && <div className="bsim-guide-specimen-state bsim-guide-specimen-state--fallback" role="status">
        {t('guide.specimenFallback')}
      </div>}
      {readyPair && renderSpecimenDossier
        ? renderSpecimenDossier(readyPair)
        : (!showSpecimenLoading && staticWalkthrough)}
      {!result && <section className="bsim-guide-tips" data-guide-tips="true" aria-label={tr(t, 'guide.tipsTitle')}>
        <h2 className="bsim-guide-methods-title">{tr(t, 'guide.tipsTitle')}</h2>
        <div className="bsim-guide-method-grid">
          {tipIds.map(num => <div key={num} className="bsim-guide-method-card">
            <div className="bsim-guide-method-head">
              <span className="bsim-guide-method-num" aria-hidden="true">{num}</span>
              <span>{tr(t, `guide.tip${num}.title`)}</span>
            </div>
            <p>{tr(t, `guide.tip${num}.desc`)}</p>
          </div>)}
        </div>
      </section>}
      {!result && <div className="bsim-guide-methods">
        <h2 className="bsim-guide-methods-title">{t('guide.methodsTitle')}</h2>
        <div className="bsim-guide-method-grid">
          {methodIds.map(num => <div key={num} className="bsim-guide-method-card">
            <div className="bsim-guide-method-head">
              <span className="bsim-guide-method-num" aria-hidden="true">{num}</span>
              <span>{t(`guide.method${num}.title`)}</span>
            </div>
            <p>{t(`guide.method${num}.desc`)}</p>
          </div>)}
        </div>
      </div>}
      <div className="bsim-guide-boundaries">
        {boundaryIds.map(num => <div key={num} className="bsim-guide-boundary">
          <strong>{t(`guide.bound${num}.title`)}</strong>
          <span>{t(`guide.bound${num}.desc`)}</span>
        </div>)}
      </div>
    </article>
  </section>
}
