import { useEffect, useState } from 'react'
import type { LocaleGetter, LocaleSubscriber, RunSettings, SessionsSnapshot } from './types.ts'
import { decodeWorkspaceResponse } from './wire.ts'

const CROSS_TAB_KEY_PREFIX = 'bizsim:run-settings:'

export const SETTINGS_FIELDS = ['pace', 'evidence', 'output'] as const

export interface SettingsSyncEntry {
  workspace: string
  settings: RunSettings | null
  unsubscribeSync: (() => void) | null
}

export function persistedFieldValue(persisted: RunSettings | null | undefined, field: string): { value: string; text: string } {
  const rawPrevious = persisted?.[field]
  const previous = typeof rawPrevious === 'string' && rawPrevious !== '' ? rawPrevious : null
  const rawText = persisted?.[`${field}_text`]
  const previousText = (typeof rawText === 'string' ? rawText : '').trim()
  if (previous && !(previous === 'custom' && previousText === '')) {
    return { value: previous, text: previous === 'custom' ? previousText : '' }
  }
  return { value: 'auto', text: '' }
}

export function settingsForSave(draft: RunSettings | null | undefined, persisted?: RunSettings | null): RunSettings | null {
  if (!draft) return null
  const next: RunSettings = { ...draft }
  for (const field of SETTINGS_FIELDS) {
    if (next[field] !== 'custom' || (next[`${field}_text`] ?? '').trim() !== '') continue
    const restored = persistedFieldValue(persisted, field)
    next[field] = restored.value
    next[`${field}_text`] = restored.text
  }
  return next
}

export function settingsLocalePatch(settings: RunSettings | null | undefined, locale?: string | null): RunSettings | null {
  if (!settings) return null
  const rawLocale = typeof locale === 'string' ? locale.trim() : ''
  const want = !rawLocale || /^zh(?:-|$)/i.test(rawLocale) ? 'zh' : 'en'
  if (settings.locale === want) return null
  return { ...settings, locale: want }
}

export function hasPendingCustomDraft(current: { settings?: RunSettings | null } | null | undefined): boolean {
  const s = current?.settings
  if (!s) return false
  return SETTINGS_FIELDS.some(f => s[f] === 'custom' && (s[`${f}_text`] ?? '').trim() === '')
}

export function notifyCrossTabSettings(workspace: string): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage.setItem === 'function') {
      window.localStorage.setItem(`${CROSS_TAB_KEY_PREFIX}${workspace}`, String(Date.now()))
    }
  } catch { /* ignore storage access errors in restricted environments */ }
}

export function attachCrossTabSync(
  current: SettingsSyncEntry,
  canSync: () => boolean,
  onRefresh: () => void,
): void {
  if (current.unsubscribeSync || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
  const win = window
  const doc = typeof document !== 'undefined' ? document : null
  const refresh = (): void => {
    if (canSync()) onRefresh()
  }
  const onStorage = (event: StorageEvent): void => {
    if (event.key === `${CROSS_TAB_KEY_PREFIX}${current.workspace}`) refresh()
  }
  const onVisible = (): void => {
    if (!doc || !doc.hidden) refresh()
  }
  win.addEventListener('focus', refresh)
  win.addEventListener('storage', onStorage)
  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', onVisible)
  }
  current.unsubscribeSync = () => {
    if (typeof win.removeEventListener === 'function') {
      win.removeEventListener('focus', refresh)
      win.removeEventListener('storage', onStorage)
    }
    if (doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('visibilitychange', onVisible)
    }
    current.unsubscribeSync = null
  }
}

export function useSessionWorkspace(props?: {
  sessionId?: string | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
} | null): string {
  const sessionId = props?.sessionId
  const currentCwd = props?.useSessions
    ? props.useSessions((state) => {
      const session = state.byId && sessionId ? state.byId[sessionId] : undefined
      return session?.cwd
    })
    : undefined
  const [workspace, setWorkspace] = useState(currentCwd ?? '')
  useEffect(() => {
    setWorkspace(currentCwd ?? '')
  }, [currentCwd])
  useEffect(() => {
    if (workspace || typeof fetch !== 'function') return undefined
    let alive = true
    void fetch('bizsim/workspace', { cache: 'no-store' })
      .then(async response => (response.ok ? decodeWorkspaceResponse(await response.json()) : null))
      .then((data) => {
        if (alive && data?.workspace && data.exists) setWorkspace(data.workspace)
      })
      .catch(() => { /* the page shows no workspace */ })
    return () => { alive = false }
  }, [workspace])
  return workspace
}

export function useLocaleValue(getter?: LocaleGetter | null, subscribe?: LocaleSubscriber | null): string {
  const [locale, setActiveLocale] = useState(() => {
    try {
      return typeof getter === 'function' ? getter() : (typeof getter === 'string' && getter ? getter : 'zh')
    } catch {
      return 'zh'
    }
  })
  useEffect(() => {
    if (typeof subscribe !== 'function') return undefined
    let alive = true
    const sync = (): void => {
      if (!alive) return
      try {
        setActiveLocale(typeof getter === 'function' ? getter() : (typeof getter === 'string' && getter ? getter : 'zh'))
      } catch {
        setActiveLocale('zh')
      }
    }
    sync()
    const unsub = subscribe(sync)
    return () => {
      alive = false
      unsub()
    }
  }, [getter, subscribe])
  return locale
}
