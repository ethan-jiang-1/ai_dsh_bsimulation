import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactElement } from 'react'
import { DEFAULT_SIMULATION_METHOD } from '../../shared/methods/types.ts'
import { BizSimMark } from '../contract/brand.tsx'
import { reportClientWarn } from '../contract/diagnostics.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { localizedMethodCopy } from '../contract/settings-labels.ts'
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
  SimulationMethodManifest,
  StudioData,
  Translator,
  WorkspacesService,
} from '../contract/types.ts'

export const GUIDE_ID = 'bizsim-guide'
const seenKey = 'bizsim.guide.viewed'
const steps = ['basis', 'math', 'risk', 'decision'] as const
const methodIds = [1, 2, 3, 4] as const
const boundaryIds = [1, 2, 3] as const
type Step = typeof steps[number]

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

function resolveActiveMethod(
  methods: readonly SimulationMethodManifest[],
  selectedMethodId: string,
  specimenId: string,
  result: boolean,
): SimulationMethodManifest | null {
  if (result) {
    const bySpecimen = methods.find(m => m.specimen_id === specimenId)
    if (bySpecimen) return bySpecimen
  }
  return methods.find(m => m.id === selectedMethodId) ?? methods[0] ?? null
}

export function GuidePage({
  guide,
  t,
  locale: localeProp,
  localeSubscribe,
  renderFactorySlot,
  renderSpecimenDossier,
}: GuideProps): ReactElement {
  const { result, specimenId } = useSyncExternalStore(guide.subscribe, guide.snapshot)
  const locale = useLocaleValue(localeProp, localeSubscribe)
  const catalog = useEngineCatalog(true)
  const [selectedMethodId, setSelectedMethodId] = useState<string>(DEFAULT_SIMULATION_METHOD)
  const activeMethod = resolveActiveMethod(catalog.methods, selectedMethodId, specimenId, result)
  const activeSpecimenId = result
    ? (specimenId || activeMethod?.specimen_id || DEFAULT_SPECIMEN_ID)
    : (activeMethod?.specimen_id || DEFAULT_SPECIMEN_ID)
  const specimen = useSpecimen(activeSpecimenId, result)
  const [step, setStep] = useState<Step>('math')
  const [failedKey, setFailedKey] = useState<'guide.unavailable' | 'guide.backUnavailable' | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([])
  const engineRefs = useRef<Array<HTMLButtonElement | null>>([])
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
  const selectEngine = (manifest: SimulationMethodManifest): void => {
    setSelectedMethodId(manifest.id)
    if (result && manifest.specimen_id) {
      setFailedKey(guide.preview(manifest.specimen_id) ? null : 'guide.unavailable')
    }
  }
  const onEngineKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const len = catalog.methods.length
    if (len === 0) return
    const nextIdx = (idx + (event.key === 'ArrowRight' ? 1 : len - 1)) % len
    const nextMethod = catalog.methods[nextIdx]
    if (!nextMethod) return
    selectEngine(nextMethod)
    engineRefs.current[nextIdx]?.focus()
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
  const activeCopy = activeMethod ? localizedMethodCopy(activeMethod, locale) : null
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
        <span>{result ? t('guide.specimenDisclosure') : t('guide.disclosure')}</span>
      </header>
      <div className="bsim-guide-hero">
        <div className="bsim-guide-hero-copy">
          <h1 tabIndex={-1} ref={heading}>{result ? t('guide.result') : t('guide.question')}</h1>
          <p>{result ? t('guide.summary') : t('guide.subtitle')}</p>
        </div>
        <div className="bsim-guide-hero-actions">
          <DshButton
            variant="primary"
            size="sm"
            onClick={() => {
              const ok = result ? guide.open() : guide.preview(activeMethod?.specimen_id ?? DEFAULT_SPECIMEN_ID)
              setFailedKey(ok ? null : 'guide.unavailable')
            }}
          >
            {result ? t('guide.backToGuide') : t('intake.v7.demoTitle')}
          </DshButton>
        </div>
      </div>
      {failedKey && <p role="alert">{t(failedKey)}</p>}
      <section className="bsim-guide-engines" aria-label={tr(t, 'guide.enginesTitle')}>
        <div className="bsim-guide-engines-head">
          <h2 className="bsim-guide-engines-title">{tr(t, 'guide.enginesTitle')}</h2>
          <p className="bsim-guide-engines-hint">{tr(t, 'guide.enginesHint')}</p>
        </div>
        <div className="bsim-guide-engine-tabs" role="tablist" aria-label={tr(t, 'guide.enginesTitle')}>
          {catalog.methods.map((manifest, idx) => {
            const copy = localizedMethodCopy(manifest, locale)
            const active = activeMethod?.id === manifest.id
            return (
              <button
                key={manifest.id}
                ref={(el) => { engineRefs.current[idx] = el }}
                type="button"
                role="tab"
                aria-selected={active}
                data-guide-engine={manifest.id}
                className="bsim-guide-engine-tab"
                onClick={() => { selectEngine(manifest) }}
                onKeyDown={(event) => { onEngineKeyDown(event, idx) }}
              >
                {copy.title}
              </button>
            )
          })}
        </div>
        {activeMethod && activeCopy && (
          <div className="bsim-guide-engine-spotlight">
            <div className="bsim-guide-engine-spotlight-copy">
              <strong>{activeCopy.title}</strong>
              <p>{activeCopy.question}</p>
            </div>
            {!result && activeMethod.specimen_id && (
              <DshButton
                type="button"
                variant="primary"
                size="sm"
                data-guide-open-specimen={activeMethod.specimen_id}
                onClick={() => { setFailedKey(guide.preview(activeMethod.specimen_id ?? DEFAULT_SPECIMEN_ID) ? null : 'guide.unavailable') }}
              >
                {fill(tr(t, 'guide.tryEngineSpecimen'), { title: activeCopy.title })}
              </DshButton>
            )}
          </div>
        )}
      </section>
      {result && <div className="bsim-guide-specimen-banner">
        <strong>{t('guide.specimenBanner')}</strong>
        <span>{t('guide.specimenHint')}</span>
      </div>}
      {showSpecimenLoading && <div className="bsim-guide-specimen-state" role="status">{t('guide.specimenLoading')}</div>}
      {showSpecimenFallback && <div className="bsim-guide-specimen-state bsim-guide-specimen-state--fallback" role="status">
        {t('guide.specimenFallback')}
      </div>}
      {readyPair && renderSpecimenDossier
        ? renderSpecimenDossier(readyPair)
        : (!showSpecimenLoading && staticWalkthrough)}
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
