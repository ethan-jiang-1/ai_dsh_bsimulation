import { fill, tr } from './style.ts'
import type { SettingsViewState, Translator } from './types.ts'

export const SETTINGS_PACE_VALUES: readonly string[] = ['auto', 'fast', 'medium', 'slow', 'custom']

/** Name the pace the next H0 will read without claiming unpersisted drafts. */
export function settingsEntryLabel(t: Translator | undefined | null, view?: SettingsViewState | null): string {
  const base = tr(t, 'settings.entry')
  if (!view) return base
  if (view.unavailable) return base
  if (view.error && view.error !== 'no-workspace') return tr(t, 'settings.entryUnread', base)
  if (!view.settings) return base
  if (view.localeError) return tr(t, 'settings.entryLocaleLost', base)
  if (view.saveError) return base
  const persisted = view.persisted !== undefined ? view.persisted : view.settings
  if (!persisted) return base
  let pace = persisted.pace
  if (!pace || !SETTINGS_PACE_VALUES.includes(pace)) return base
  if (pace === 'custom' && (persisted.pace_text ?? '').trim() === '') {
    const persistedPace = view.persisted?.pace
    const persistedText = (view.persisted?.pace_text ?? '').trim()
    pace = persistedPace && SETTINGS_PACE_VALUES.includes(persistedPace) && !(persistedPace === 'custom' && persistedText === '')
      ? persistedPace
      : 'auto'
  }
  const paceText = tr(t, `settings.pace.${pace}`)
  return fill(tr(t, 'settings.entryWith'), {
    entry: base,
    pace: paceText,
  })
}

export function heroPaceLabel(t: Translator | undefined | null, entry?: SettingsViewState | null): string {
  const base = tr(t, 'settings.entry')
  if (entry && (entry.unavailable || entry.error === 'no-workspace')) return base
  if (entry?.error) return tr(t, 'settings.entryUnread', base)
  if (entry?.localeError) return tr(t, 'settings.entryLocaleLost', base)
  if (entry?.saveError) return base
  const persisted = entry && entry.persisted !== undefined ? entry.persisted : entry?.settings
  let pace = persisted?.pace
  if (pace === 'custom' && (persisted?.pace_text ?? '').trim() === '') pace = 'auto'
  if (!pace || !SETTINGS_PACE_VALUES.includes(pace)) pace = 'auto'
  return fill(tr(t, 'intake.hero.pace'), { pace: tr(t, `settings.pace.${pace}`) })
}
