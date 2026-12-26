import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactElement } from 'react'
import { BizSimMark } from '../contract/brand.tsx'
import { reportClientWarn } from '../contract/diagnostics.ts'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { DEFAULT_SPECIMEN_ID, useSpecimen } from '../contract/specimen-store.ts'
import { useCases } from '../contract/store.ts'
import type { ClientPluginContext, ProjectionData, StudioData, Translator, WorkspacesService } from '../contract/types.ts'

export const GUIDE_ID = 'bizsim-guide'
const seenKey = 'bizsim.guide.viewed'
const steps = ['basis', 'math', 'risk', 'decision'] as const
const methodIds = [1, 2, 3, 4] as const
const boundaryIds = [1, 2, 3] as const
type Step = typeof steps[number]

/** One navigation owner per plugin activation. Never copy a composer snapshot. */
export function createGuide(layout: () => ClientPluginContext['layout']) {
  const listeners = new Set<() => void>()
  let origin: string | null = null
  let trigger: HTMLElement | null = null
  let viewed = false
  try { viewed = window.localStorage.getItem(seenKey) === '1' } catch { /* Storage is optional in private windows. */ }
  let state = { viewed, result: false }
  function navigate(result: boolean, back = false): boolean {
    let nextOrigin = origin
    let nextTrigger = trigger
    try {
      const host = layout()
      if (!host?.selectPanel) return false
      const current = host.panelInfo?.getSnapshot().activePanelId ?? null
      if (back && current !== GUIDE_ID) return false
      if (!back && current === GUIDE_ID && state.viewed && state.result === result) return true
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
    state = { viewed: true, result }
    for (const listener of listeners) listener()
    return true
  }
  return {
    open: () => navigate(false),
    preview: () => navigate(true),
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
  renderSpecimenDossier?: ((pair: { p: ProjectionData; studio: StudioData }) => ReactElement | null) | undefined
}

function FirstVisitDot({ workspaces }: { workspaces: WorkspacesService | undefined }): ReactElement | null {
  const { view, paths } = useCases(workspaces)
  const empty = paths.length > 0 && !view.loading && !view.error && view.rows.length === paths.length
    && view.rows.every(row => !row.error && row.runs?.length === 0)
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

export function GuidePage({ guide, t, renderSpecimenDossier }: GuideProps): ReactElement {
  const { result } = useSyncExternalStore(guide.subscribe, guide.snapshot)
  const specimen = useSpecimen(DEFAULT_SPECIMEN_ID, result)
  const [step, setStep] = useState<Step>('math')
  const [failedKey, setFailedKey] = useState<'guide.unavailable' | 'guide.backUnavailable' | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([])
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
  const onStepKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIdx = (idx + (event.key === 'ArrowRight' ? 1 : steps.length - 1)) % steps.length
    const nextStep = steps[nextIdx]
    if (!nextStep) return
    setStep(nextStep)
    stepRefs.current[nextIdx]?.focus()
  }
  const readyPair = result
    && specimen.status === 'ready'
    && specimen.projection !== null
    && specimen.studio !== null
    && typeof renderSpecimenDossier === 'function'
    ? { p: specimen.projection, studio: specimen.studio }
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
        <span>{result ? t('guide.specimenDisclosure') : t('guide.disclosure')}</span>
      </header>
      <div className="bsim-guide-hero">
        <div className="bsim-guide-hero-copy">
          <h1 tabIndex={-1} ref={heading}>{result ? t('guide.result') : t('guide.question')}</h1>
          <p>{result ? t('guide.summary') : t('guide.subtitle')}</p>
        </div>
        <div className="bsim-guide-hero-actions">
          <DshButton variant="primary" size="sm" onClick={() => { setFailedKey((result ? guide.open() : guide.preview()) ? null : 'guide.unavailable') }}>
            {result ? t('guide.backToGuide') : t('intake.v7.demoTitle')}
          </DshButton>
        </div>
      </div>
      {failedKey && <p role="alert">{t(failedKey)}</p>}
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
