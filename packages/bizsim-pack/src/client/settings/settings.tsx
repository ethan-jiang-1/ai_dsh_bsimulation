import { useEffect, useRef, useState, type ReactElement } from 'react'
import { DshButton, DshInput, DshMenuSurface, shouldFlipPopover, usePopoverDismiss } from '../contract/dsh-primitives.tsx'
import { useDefaultWorkspaceName } from '../contract/format.ts'
import { SurfaceHeader, Tag } from '../contract/primitives.tsx'
import { heroPaceLabel, localizedMethodCopy, SETTINGS_PACE_VALUES, settingsEntryLabel } from '../contract/settings-labels.ts'
import {
  loadSettings,
  revertPendingCustomDrafts,
  revertSettingsField,
  saveSettingsDraft,
  updateSettings,
  useLocaleValue,
  useRunSettings,
  useSessionWorkspace,
} from '../contract/settings.ts'
import { CockpitShell } from '../contract/shell.tsx'
import { useEngineCatalog } from '../contract/specimen-store.ts'
import { usePassiveProjection } from '../contract/store.ts'
import { fill, tr, trParams } from '../contract/style.ts'
import type {
  HubSectionViewProps,
  LocaleGetter,
  LocaleSubscriber,
  RunSettings,
  SessionSummary,
  SessionsSnapshot,
  SimulationMethodManifest,
  Translator,
} from '../contract/types.ts'

export { SETTINGS_PACE_VALUES, heroPaceLabel, settingsEntryLabel }

export function SettingsGroup(props: {
  t: Translator
  field: string
  values: readonly string[]
  settings: RunSettings
  change: (field: string, value: string, defer?: boolean) => void
  revert?: ((field: string) => void) | undefined
  save: (customText?: string) => void
}): ReactElement {
  const { t, field, values } = props
  const rawCurrent = props.settings[field]
  const current = typeof rawCurrent === 'string' && rawCurrent !== '' ? rawCurrent : 'auto'
  const rawText = props.settings[`${field}_text`]
  const textVal = typeof rawText === 'string' ? rawText : ''
  const invalid = current === 'custom' && textVal.trim() === ''
  const readEventValue = (event?: { target?: EventTarget | null; currentTarget?: EventTarget | null }): string => {
    const target = event?.target ?? event?.currentTarget
    if (target && typeof target === 'object' && 'value' in target && typeof target.value === 'string') {
      return target.value
    }
    return textVal
  }

  return (
    <div className="bsim-field" key={field}>
      <span className="bsim-field-title">{tr(t, `settings.${field}`)}</span>
      <div className="bsim-choice-grid" role="radiogroup" aria-label={tr(t, `settings.${field}`)}>
        {values.map((value) => {
          const active = current === value
          const label = tr(t, `settings.${field}.${value}`)
          const hint = field === 'pace' ? tr(t, `settings.pace.${value}Hint`) : ''
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              data-field={field}
              data-value={value}
              className={`bsim-choice${active ? ' bsim-choice--active' : ''}${value === 'custom' && active ? ' bsim-choice--wide' : ''}`}
              onClick={() => { props.change(field, value) }}
            >
              <span className="bsim-choice-body">
                <span className="bsim-choice-label">{label}</span>
                {hint ? <span className="bsim-choice-hint">{hint}</span> : null}
              </span>
              {active ? <span className="bsim-choice-check" aria-hidden="true">✓</span> : null}
            </button>
          )
        })}
      </div>
      {current === 'custom'
        ? (
          <DshInput
            type="text"
            value={textVal}
            aria-invalid={invalid}
            placeholder={tr(t, 'settings.customPlaceholder')}
            onChange={(event) => { props.change(`${field}_text`, event.target.value, true) }}
            onKeyDown={(event) => {
              const rawVal = readEventValue(event)
              if (event.key === 'Enter' && rawVal.trim() !== '') {
                event.preventDefault()
                props.save(rawVal)
              }
            }}
            onBlur={(event) => {
              const rawVal = readEventValue(event)
              if (rawVal.trim() !== '') props.save(rawVal)
              else props.revert?.(field)
            }}
          />
        )
        : null}
      {invalid ? <span className="bsim-state bsim-state--error">{tr(t, 'settings.customRequired')}</span> : null}
    </div>
  )
}

/** Bilingual engine selector group (`auto` + registered deterministic engines; never `custom`). */
export function EngineMethodSelector(props: {
  t: Translator
  locale: string
  methods: readonly SimulationMethodManifest[]
  value: string
  onSelect: (methodId: string) => void
  onOpenSpecimen?: ((specimenId: string) => void) | undefined
}): ReactElement {
  const { t, locale, methods, onSelect, onOpenSpecimen } = props
  const current = props.value || 'auto'
  const autoActive = current === 'auto'
  return (
    <div className="bsim-field" data-settings-engines="true">
      <span className="bsim-field-title">{tr(t, 'settings.simulation_method')}</span>
      <div role="radiogroup" aria-label={tr(t, 'settings.simulation_method')} style={{ display: 'grid', gap: 8 }}>
        <button
          type="button"
          role="radio"
          aria-checked={autoActive}
          data-field="simulation_method"
          data-value="auto"
          className={`bsim-choice bsim-choice--wide${autoActive ? ' bsim-choice--active' : ''}`}
          onClick={() => { onSelect('auto') }}
        >
          <span className="bsim-choice-body">
            <span className="bsim-choice-label">{tr(t, 'settings.simulation_method.auto')}</span>
            <span className="bsim-choice-hint">{tr(t, 'settings.simulation_method.autoHint')}</span>
          </span>
          {autoActive ? <span className="bsim-choice-check" aria-hidden="true">✓</span> : null}
        </button>
        <div className="bsim-engine-grid">
          {methods.map((manifest) => {
            const active = current === manifest.id
            const copy = localizedMethodCopy(manifest, locale)
            const specimenId = manifest.specimen_id
            return (
              <div
                key={manifest.id}
                className={`bsim-engine-card${active ? ' bsim-engine-card--active' : ''}`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-field="simulation_method"
                  data-value={manifest.id}
                  className="bsim-engine-card-main"
                  onClick={() => { onSelect(manifest.id) }}
                >
                  <span className="bsim-engine-card-head">
                    <span>{copy.title}</span>
                    {active ? <span className="bsim-choice-check" aria-hidden="true">✓</span> : null}
                  </span>
                  <span className="bsim-engine-card-question">{copy.question}</span>
                </button>
                <div className="bsim-engine-card-foot">
                  <Tag tone="neutral">
                    {trParams(t, 'settings.simulation_method.formulaCount', { count: String(manifest.key_formulas.length) })}
                  </Tag>
                  {specimenId && onOpenSpecimen
                    ? (
                      <DshButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        data-try-specimen={specimenId}
                        onClick={() => { onOpenSpecimen(specimenId) }}
                      >
                        {tr(t, 'settings.simulation_method.trySpecimen')}
                      </DshButton>
                    )
                    : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function SettingsTab(props: HubSectionViewProps): ReactElement {
  const t = props.t
  const workspace = useSessionWorkspace(props)
  const locale = useLocaleValue(props.locale, props.localeSubscribe)
  const view = useRunSettings(workspace, locale)
  const catalog = useEngineCatalog(true)
  const settings = view.settings

  useEffect(() => () => {
    if (workspace) revertPendingCustomDrafts(workspace)
  }, [workspace])

  const save = (next: RunSettings | null, patch?: Partial<RunSettings> | null): void => {
    void saveSettingsDraft(workspace, next, patch)
  }
  const revert = (field: string): void => { revertSettingsField(workspace, field) }
  const change = (field: string, value: string, defer?: boolean): void => {
    const next: RunSettings = { ...(settings ?? {}) }
    const baseField = field.replace(/_text$/, '')
    next[field] = value
    if (baseField !== 'simulation_method' && !defer && value !== 'custom') next[`${baseField}_text`] = ''
    updateSettings(workspace, next)
    if (defer || value === 'custom') return
    const patch: Partial<RunSettings> = baseField === 'simulation_method'
      ? { simulation_method: value }
      : {
        [baseField]: value,
        [`${baseField}_text`]: '',
      }
    save(next, patch)
  }

  const [switching, setSwitching] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null })
  const canSwitchDefault = view.unavailable === 'dsh-default-workspace' && typeof props.onUseDefaultWorkspace === 'function'
  const defaultWsName = useDefaultWorkspaceName(canSwitchDefault)
  const switchToDefault = (): void => {
    if (switching.busy || typeof props.onUseDefaultWorkspace !== 'function') return
    const onUseDefault = props.onUseDefaultWorkspace
    setSwitching({ busy: true, error: null })
    void Promise.resolve().then(() => onUseDefault()).then(() => {
      setSwitching({ busy: false, error: null })
    }).catch((err: unknown) => {
      setSwitching({ busy: false, error: err instanceof Error ? err.message : String(err) })
    })
  }

  let body: ReactElement
  if (!workspace || view.unavailable) {
    body = (
      <div>
        <p className="bsim-note">{tr(t, 'settings.noWorkspace')}</p>
        {view.unavailable === 'dsh-default-workspace'
          ? <p className="bsim-note">{tr(t, 'settings.dshDefaultWorkspace')}</p>
          : null}
        {canSwitchDefault
          ? (
            <div style={{ marginTop: 8 }}>
              <DshButton
                type="button"
                variant="primary"
                size="sm"
                disabled={switching.busy}
                onClick={switchToDefault}
              >
                {switching.busy
                  ? tr(t, 'settings.switchingWorkspace')
                  : fill(tr(t, 'settings.useDefaultBsimWorkspace'), { name: defaultWsName })}
              </DshButton>
            </div>
          )
          : null}
        {switching.error
          ? <p className="bsim-state bsim-state--error">{`${tr(t, 'settings.switchFailed')}: ${switching.error}`}</p>
          : null}
      </div>
    )
  } else if (view.loading && !settings) {
    body = <p className="bsim-note">{tr(t, 'common.loading')}</p>
  } else if (view.error) {
    body = (
      <div className="bsim-state bsim-state--error" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span>{tr(t, 'settings.error')}</span>
        <DshButton type="button" variant="ghost" size="sm" onClick={() => { void loadSettings(workspace) }}>
          {tr(t, 'settings.retry')}
        </DshButton>
      </div>
    )
  } else if (!settings) {
    body = <p className="bsim-state bsim-state--error">{tr(t, 'settings.entryUnread', tr(t, 'settings.entry'))}</p>
  } else {
    const saveGroup = (field: string, customText?: string): void => {
      const next: RunSettings = customText !== undefined
        ? { ...settings, [field]: 'custom', [`${field}_text`]: customText }
        : settings
      const patch: Partial<RunSettings> = {
        [field]: customText !== undefined ? 'custom' : settings[field],
        [`${field}_text`]: customText !== undefined ? customText : (settings[`${field}_text`] ?? ''),
      }
      save(next, patch)
    }
    const paceGroup = { field: 'pace', values: SETTINGS_PACE_VALUES } as const
    const tailGroups: readonly { field: string; values: readonly string[] }[] = [
      { field: 'evidence', values: ['auto', 'bp_only', 'public_research', 'internal_data', 'named_human', 'custom'] },
      { field: 'output', values: ['auto', 'brief', 'one_pager', 'board_memo', 'custom'] },
    ]
    const currentMethod = typeof settings.simulation_method === 'string' && settings.simulation_method !== ''
      ? settings.simulation_method
      : 'auto'
    body = (
      <div className="bsim-form">
        <SettingsGroup
          key={paceGroup.field}
          t={t}
          field={paceGroup.field}
          values={paceGroup.values}
          settings={settings}
          change={change}
          revert={revert}
          save={(customText) => { saveGroup(paceGroup.field, customText) }}
        />
        <EngineMethodSelector
          t={t}
          locale={locale}
          methods={catalog.methods}
          value={currentMethod}
          onSelect={(methodId) => { change('simulation_method', methodId) }}
          onOpenSpecimen={props.onOpenSpecimen}
        />
        {tailGroups.map(group => (
          <SettingsGroup
            key={group.field}
            t={t}
            field={group.field}
            values={group.values}
            settings={settings}
            change={change}
            revert={revert}
            save={(customText) => { saveGroup(group.field, customText) }}
          />
        ))}
        {view.saveError
          ? (
            <div className="bsim-state bsim-state--error" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>{tr(t, 'settings.saveFailed')}</span>
              <DshButton type="button" variant="ghost" size="sm" onClick={() => { save(view.failedDraft ?? settings, view.failedPatch) }}>
                {tr(t, 'settings.retry')}
              </DshButton>
            </div>
          )
          : <p className="bsim-note">{view.saving ? tr(t, 'settings.saving') : view.saved ? tr(t, 'settings.saved') : ''}</p>}
        <p className="bsim-note">{tr(t, 'settings.note')}</p>
      </div>
    )
  }

  const content = (
    <div>
      <p className="bsim-note">{tr(t, 'settings.subtitle')}</p>
      {view.localeError ? <p className="bsim-state bsim-state--error">{tr(t, 'settings.localeUnrecorded')}</p> : null}
      {body}
    </div>
  )
  if (props.embedded) {
    return <div className="bsim-embedded">{content}</div>
  }
  return (
    <CockpitShell
      kind="cockpit"
      header={<SurfaceHeader t={t} title={tr(t, 'settings.title')} locale={props.locale} />}
    >
      {content}
    </CockpitShell>
  )
}

export function SettingsEntry(props: {
  t: Translator
  label?: string | undefined
  title?: string | undefined
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  locale?: LocaleGetter | undefined
  localeSubscribe?: LocaleSubscriber | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  open?: (() => void) | undefined
}): ReactElement | null {
  const workspace = useSessionWorkspace(props)
  const locale = useLocaleValue(props.locale, props.localeSubscribe)
  const view = useRunSettings(workspace, locale)
  const boundProjection = usePassiveProjection(props.sessionId)
  const hasBoundCase = Boolean(boundProjection && !boundProjection.noCase && boundProjection.data?.run && !boundProjection.data.error)
  const hookBlank = typeof props.useSessions === 'function'
    ? props.useSessions((state) => {
      const s = state.byId && props.sessionId ? state.byId[props.sessionId] : null
      return s?.blank === true
    })
    : false
  const [openMenu, setOpenMenu] = useState(false)
  const catalog = useEngineCatalog(openMenu)
  const [alignMenuEnd, setAlignMenuEnd] = useState(false)
  const containerRef = useRef<HTMLSpanElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  usePopoverDismiss(openMenu, () => { setOpenMenu(false) }, containerRef, triggerRef)

  const shouldFlipMenuEnd = (): boolean => shouldFlipPopover(containerRef.current, '.bsim-pace-menu', 160, 'end')
  useEffect(() => {
    if (!openMenu) return
    setAlignMenuEnd(shouldFlipMenuEnd())
  }, [openMenu])

  if (props.session?.blank === true || hookBlank || hasBoundCase) return null
  const persistPatch = (patch: Partial<RunSettings>): void => {
    setOpenMenu(false)
    if (!workspace || view.unavailable) {
      props.open?.()
      return
    }
    const loaded = view.persisted ?? view.settings
    const next: RunSettings = loaded ? { ...loaded, ...patch } : patch
    if (loaded) updateSettings(workspace, next)
    void saveSettingsDraft(workspace, next, loaded ? patch : null)
  }
  const choosePace = (pace: string): void => { persistPatch({ pace, pace_text: '' }) }
  const chooseMethod = (simulation_method: string): void => { persistPatch({ simulation_method }) }
  const currentMethod = (view.persisted ?? view.settings)?.simulation_method ?? 'auto'

  return (
    <span className="bsim-entry-split" ref={containerRef}>
      <DshButton type="button" variant="ghost" size="sm" title={props.title} onClick={props.open}>
        {settingsEntryLabel(props.t, view)}
      </DshButton>
      <DshButton
        type="button"
        variant="ghost"
        size="sm"
        buttonRef={triggerRef}
        className="bsim-pace-toggle"
        aria-label={tr(props.t, 'settings.pace')}
        aria-haspopup="menu"
        aria-expanded={openMenu}
        onClick={() => {
          if (!openMenu) setAlignMenuEnd(shouldFlipMenuEnd())
          setOpenMenu(prev => !prev)
        }}
      >
        ▾
      </DshButton>
      {openMenu
        ? (
          <DshMenuSurface className={`bsim-pace-menu${alignMenuEnd ? ' bsim-pace-menu--end' : ''}`}>
            <span className="bsim-menu-section-label">{tr(props.t, 'settings.paceMenuHeading')}</span>
            {['auto', 'fast', 'medium', 'slow'].map((pace) => {
              const active = view.settings?.pace === pace
              return (
                <DshButton
                  key={pace}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={active ? 'bsim-pace-item--active' : undefined}
                  onClick={() => { choosePace(pace) }}
                >
                  {tr(props.t, `settings.pace.${pace}`)}
                </DshButton>
              )
            })}
            <span className="bsim-menu-section-label">{tr(props.t, 'settings.enginesMenuHeading')}</span>
            <DshButton
              key="method-auto"
              type="button"
              variant="ghost"
              size="sm"
              className={currentMethod === 'auto' ? 'bsim-pace-item--active' : undefined}
              onClick={() => { chooseMethod('auto') }}
            >
              {tr(props.t, 'settings.simulation_method.auto')}
            </DshButton>
            {catalog.methods.map((manifest) => {
              const active = currentMethod === manifest.id
              const copy = localizedMethodCopy(manifest, locale)
              return (
                <DshButton
                  key={`method-${manifest.id}`}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={active ? 'bsim-pace-item--active' : undefined}
                  onClick={() => { chooseMethod(manifest.id) }}
                >
                  {copy.title}
                </DshButton>
              )
            })}
            <DshButton
              key="full"
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => { setOpenMenu(false); props.open?.() }}
            >
              {tr(props.t, 'settings.title')}
            </DshButton>
          </DshMenuSurface>
        )
        : null}
    </span>
  )
}

/**
 * Root-scoped DSH `settings.section` view (`id: 'bizsim-engines'`, `scope: 'root'`).
 * Never requires a `sessionId` or `SessionProvider`: discovers the configured workspace
 * via `bizsim/workspace` and exposes the 5-engine catalog + workspace default selector.
 */
export function EngineCatalogSettingsSection(props: {
  t: Translator
  locale?: LocaleGetter | undefined
  localeSubscribe?: LocaleSubscriber | undefined
  close?: (() => void) | undefined
  onOpenSpecimen?: ((specimenId: string) => void) | undefined
}): ReactElement {
  const { t, close, onOpenSpecimen } = props
  const locale = useLocaleValue(props.locale, props.localeSubscribe)
  const workspace = useSessionWorkspace(null)
  const view = useRunSettings(workspace, locale)
  const catalog = useEngineCatalog(true)
  const settings = view.settings
  const currentMethod = typeof settings?.simulation_method === 'string' && settings.simulation_method !== ''
    ? settings.simulation_method
    : 'auto'

  const selectMethod = (methodId: string): void => {
    if (!workspace || view.unavailable) return
    const loaded = view.persisted ?? view.settings
    const patch: Partial<RunSettings> = { simulation_method: methodId }
    const next: RunSettings = loaded ? { ...loaded, ...patch } : patch
    if (loaded) updateSettings(workspace, next)
    void saveSettingsDraft(workspace, next, loaded ? patch : null)
  }

  return (
    <section className="bsim-root-engine-section" data-engine-catalog="root" aria-label={tr(t, 'settings.enginesSectionTitle')}>
      <div style={{ display: 'grid', gap: 4 }}>
        <strong style={{ fontSize: 15 }}>{tr(t, 'settings.enginesSectionTitle')}</strong>
        <p className="bsim-note" style={{ margin: 0 }}>{tr(t, 'settings.enginesSectionSubtitle')}</p>
      </div>
      <EngineMethodSelector
        t={t}
        locale={locale}
        methods={catalog.methods}
        value={currentMethod}
        onSelect={selectMethod}
        onOpenSpecimen={onOpenSpecimen
          ? (specimenId) => {
            close?.()
            onOpenSpecimen(specimenId)
          }
          : undefined}
      />
      {!workspace || view.unavailable
        ? <p className="bsim-note">{tr(t, view.unavailable === 'dsh-default-workspace' ? 'settings.dshDefaultWorkspace' : 'settings.noWorkspace')}</p>
        : view.saveError
          ? <p className="bsim-state bsim-state--error">{tr(t, 'settings.saveFailed')}</p>
          : <p className="bsim-note">{view.saving ? tr(t, 'settings.saving') : view.saved ? tr(t, 'settings.saved') : tr(t, 'settings.note')}</p>}
    </section>
  )
}
