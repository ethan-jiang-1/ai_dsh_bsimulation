import { SIMULATION_METHOD_MANIFESTS } from '../../shared/methods/manifests.generated.ts'
import { fill, tr } from './style.ts'
import type { SettingsViewState, SimulationMethodManifest, Translator } from './types.ts'

export const SETTINGS_PACE_VALUES: readonly string[] = ['auto', 'fast', 'medium', 'slow', 'custom']

/** Resolve localized display title and boss question for one simulation method manifest. */
export function localizedMethodCopy(
  manifest: SimulationMethodManifest,
  locale?: string | null,
): { readonly title: string; readonly question: string } {
  const isEn = typeof locale === 'string' && /^en(?:-|$)/i.test(locale.trim())
  return {
    title: isEn ? manifest.title_en : manifest.title_zh,
    question: isEn ? manifest.boss_question_en : manifest.boss_question_zh,
  }
}

/** Resolve one localized short label for a persisted non-`auto` simulation method. */
export function methodEntryLabel(t: Translator | undefined | null, methodId: string | null | undefined): string | null {
  if (typeof methodId !== 'string') return null
  const trimmed = methodId.trim()
  if (!trimmed || trimmed === 'auto') return null
  const manifest = Object.hasOwn(SIMULATION_METHOD_MANIFESTS, trimmed)
    ? SIMULATION_METHOD_MANIFESTS[trimmed]
    : undefined
  if (!manifest) return null
  return tr(t, `method.title.${manifest.id}`, manifest.title_en)
}

/** Name the pace (and explicit non-auto engine) the next H0 will read without claiming unpersisted drafts. */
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
  const methodLabel = methodEntryLabel(t, persisted.simulation_method)
  if (methodLabel) {
    return fill(tr(t, 'settings.entryWithMethod'), {
      entry: base,
      pace: paceText,
      method: methodLabel,
    })
  }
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
