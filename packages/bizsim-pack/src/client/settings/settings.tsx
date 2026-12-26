import { useEffect, useRef, useState, type ReactElement } from 'react'
import { DshButton, DshInput, DshMenuSurface, shouldFlipPopover, usePopoverDismiss } from '../contract/dsh-primitives.tsx'
import { useDefaultWorkspaceName } from '../contract/format.ts'
import { SurfaceHeader } from '../contract/primitives.tsx'
import { heroPaceLabel, SETTINGS_PACE_VALUES, settingsEntryLabel } from '../contract/settings-labels.ts'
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
import { usePassiveProjection } from '../contract/store.ts'
import { fill, tr } from '../contract/style.ts'
import type {
  HubSectionViewProps,
  LocaleGetter,
  LocaleSubscriber,
  RunSettings,
  SessionSummary,
  SessionsSnapshot,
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

export function SettingsTab(props: HubSectionViewProps): ReactElement {
  const t = props.t
  const workspace = useSessionWorkspace(props)
  const locale = useLocaleValue(props.locale, props.localeSubscribe)
  const view = useRunSettings(workspace, locale)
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
    if (!defer && value !== 'custom') next[`${baseField}_text`] = ''
    updateSettings(workspace, next)
    if (defer || value === 'custom') return
    const patch: Partial<RunSettings> = {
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
    const SETTING_GROUPS: readonly { field: string; values: readonly string[] }[] = [
      { field: 'pace', values: SETTINGS_PACE_VALUES },
      { field: 'evidence', values: ['auto', 'bp_only', 'public_research', 'internal_data', 'named_human', 'custom'] },
      { field: 'output', values: ['auto', 'brief', 'one_pager', 'board_memo', 'custom'] },
    ]
    body = (
      <div className="bsim-form">
        {SETTING_GROUPS.map(group => (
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
  const choosePace = (pace: string): void => {
    setOpenMenu(false)
    if (!workspace || view.unavailable) {
      props.open?.()
      return
    }
    const loaded = view.persisted ?? view.settings
    const patch: Partial<RunSettings> = { pace, pace_text: '' }
    const next: RunSettings = loaded ? { ...loaded, ...patch } : patch
    if (loaded) updateSettings(workspace, next)
    void saveSettingsDraft(workspace, next, loaded ? patch : null)
  }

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
