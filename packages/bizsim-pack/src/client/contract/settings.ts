import { useEffect, useState } from 'react'
import { bump, createGeneration, unrefTimer } from './async-guard.ts'
import { resetDefaultWorkspaceName } from './format.ts'
import {
  SETTINGS_FIELDS,
  attachCrossTabSync,
  hasPendingCustomDraft,
  notifyCrossTabSettings,
  persistedFieldValue,
  settingsForSave,
  settingsLocalePatch,
  useLocaleValue,
  useSessionWorkspace,
} from './settings-sync.ts'
import { normalizePath } from './store.ts'
import type { RunSettings, SettingsViewState } from './types.ts'
import { decodeErrorEnvelope, decodeSettingsResponse, decodeSettingsWriteResponse } from './wire.ts'

export {
  SETTINGS_FIELDS,
  persistedFieldValue,
  settingsForSave,
  settingsLocalePatch,
  useLocaleValue,
  useSessionWorkspace,
}

export interface SettingsCacheRecord {
  workspace: string
  loading: boolean
  settings: RunSettings | null
  persisted: RunSettings | null
  error: string | null
  unavailable: string | null
  saving: boolean
  saved: boolean
  saveError: string | null
  failedDraft: RunSettings | null
  failedPatch: Partial<RunSettings> | null
  listeners: ((snap: SettingsViewState) => void)[]
  started: boolean
  localeSyncing: boolean
  localeError: string | null
  writeSeq: number
  saveEpoch: number
  writeChain: Promise<RunSettings | null>
  loadSeq: number
  retryTimer: ReturnType<typeof setTimeout> | null
  retryCount: number
  localeRetryTimer: ReturnType<typeof setTimeout> | null
  localeRetryCount: number
  localeWanted: string | null
  unsubscribeSync: (() => void) | null
}

interface SettingsHttpError extends Error {
  status?: number | undefined
  code?: string | undefined
  field?: string | null | undefined
}

export let settingsCache: Record<string, SettingsCacheRecord> = {}
const settingsGeneration = createGeneration()

export function settingsEntry(workspace?: string | null): SettingsCacheRecord | null {
  const key = normalizePath(workspace)
  if (!key) return null
  if (!settingsCache[key]) {
    settingsCache[key] = {
      workspace: key,
      loading: true,
      settings: null,
      persisted: null,
      error: null,
      unavailable: null,
      saving: false,
      saved: false,
      saveError: null,
      failedDraft: null,
      failedPatch: null,
      listeners: [],
      started: false,
      localeSyncing: false,
      localeError: null,
      writeSeq: 0,
      saveEpoch: 0,
      writeChain: Promise.resolve(null),
      loadSeq: 0,
      retryTimer: null,
      retryCount: 0,
      localeRetryTimer: null,
      localeRetryCount: 0,
      localeWanted: null,
      unsubscribeSync: null,
    }
  }
  return settingsCache[key]
}

export function settingsSnapshot(current: SettingsCacheRecord): SettingsViewState {
  return {
    loading: current.loading,
    settings: current.settings,
    persisted: current.persisted,
    error: current.error,
    unavailable: current.unavailable,
    saving: current.saving,
    saved: current.saved,
    saveError: current.saveError,
    failedDraft: current.failedDraft,
    failedPatch: current.failedPatch,
    localeError: current.localeError,
  }
}

export function notifySettings(current: SettingsCacheRecord): void {
  const next = settingsSnapshot(current)
  current.listeners.slice().forEach((fn) => { fn(next) })
}

export async function settingsFailure(response: Response): Promise<never> {
  const body = decodeErrorEnvelope(await response.json().catch(() => ({})))
  const failure: SettingsHttpError = new Error(body.error || `settings HTTP ${response.status}`)
  failure.status = response.status
  failure.code = body.code || 'settings-error'
  failure.field = body.field ?? null
  throw failure
}

export function clearReadRetry(current: SettingsCacheRecord | null | undefined): void {
  if (current?.retryTimer) {
    clearTimeout(current.retryTimer)
    current.retryTimer = null
  }
}

export function clearLocaleRetry(current: SettingsCacheRecord | null | undefined): void {
  if (current?.localeRetryTimer) {
    clearTimeout(current.localeRetryTimer)
    current.localeRetryTimer = null
  }
}

export function scheduleReadRetry(current: SettingsCacheRecord | null | undefined): void {
  if (!current || current.retryTimer || current.retryCount >= 2 || current.listeners.length === 0) return
  current.retryCount += 1
  const generation = settingsGeneration.value
  current.retryTimer = setTimeout(() => {
    current.retryTimer = null
    if (generation === settingsGeneration.value && current.listeners.length > 0) void loadSettings(current.workspace)
  }, 250 * current.retryCount)
  unrefTimer(current.retryTimer)
}

export function loadSettings(workspace?: string | null): Promise<void> {
  const current = settingsEntry(workspace)
  if (!current) return Promise.resolve()
  if (typeof fetch !== 'function') {
    current.loading = false
    current.error = 'fetch unavailable'
    notifySettings(current)
    return Promise.resolve()
  }
  const seq = (current.loadSeq += 1)
  const writeSeq = current.writeSeq
  const saveEpoch = current.saveEpoch
  const generation = settingsGeneration.value
  const retireStaleRead = (): void => {
    if (seq === current.loadSeq && generation === settingsGeneration.value) {
      current.loading = false
      notifySettings(current)
    }
  }
  clearReadRetry(current)
  current.loading = true
  current.error = null
  notifySettings(current)
  return fetch(`bizsim/run-settings?workspace=${encodeURIComponent(current.workspace)}`, { cache: 'no-store' })
    .then(async (response): Promise<{ settings?: RunSettings | null; code?: string }> => {
      if (!response.ok) return settingsFailure(response)
      return decodeSettingsResponse(await response.json())
    })
    .then((data) => {
      const stale = seq !== current.loadSeq || writeSeq !== current.writeSeq
        || saveEpoch !== current.saveEpoch || generation !== settingsGeneration.value
      if (stale) {
        // A save that settled while this read was in flight retires it. Stop
        // reporting the abandoned read as loading so the cross-tab sync gate
        // (!current.loading) reopens; a newer load owns its own loading state.
        retireStaleRead()
        return
      }
      current.settings = data.settings ?? null
      current.persisted = current.settings
      current.loading = false
      current.error = null
      current.unavailable = !data.settings && data.code === 'dsh-default-workspace' ? data.code : null
      current.saved = false
      current.saveError = null
      current.failedDraft = null
      current.failedPatch = null
      current.retryCount = 0
      clearReadRetry(current)
      notifySettings(current)
    })
    .catch((err: unknown) => {
      const stale = seq !== current.loadSeq || writeSeq !== current.writeSeq
        || saveEpoch !== current.saveEpoch || generation !== settingsGeneration.value
      if (stale) {
        retireStaleRead()
        return
      }
      current.loading = false
      current.error = err instanceof Error ? err.message : String(err)
      notifySettings(current)
      scheduleReadRetry(current)
    })
}

export function scheduleLocaleRetry(current: SettingsCacheRecord | null | undefined, locale: string): void {
  if (!current || current.localeRetryTimer || current.localeRetryCount >= 2 || current.listeners.length === 0) return
  current.localeRetryCount += 1
  const generation = settingsGeneration.value
  current.localeRetryTimer = setTimeout(() => {
    current.localeRetryTimer = null
    if (generation === settingsGeneration.value && current.localeWanted === locale && current.listeners.length > 0) {
      syncSettingsLocale(current.workspace, locale, { fromRetry: true })
    }
  }, 500 * current.localeRetryCount)
  unrefTimer(current.localeRetryTimer)
}

export function saveSettings(
  workspace: string | null | undefined,
  next: RunSettings | null,
  patch?: Partial<RunSettings> | null,
  options?: { readonly preserveDraft?: boolean | undefined },
): Promise<RunSettings | null> {
  const current = settingsEntry(workspace)
  if (!current) return Promise.resolve(null)
  if (typeof fetch !== 'function') {
    current.saveError = 'fetch unavailable'
    notifySettings(current)
    return Promise.resolve(null)
  }
  const seq = (current.writeSeq += 1)
  const generation = settingsGeneration.value
  current.settings = next
  current.saving = true
  current.saved = false
  current.saveError = null
  current.failedDraft = null
  current.failedPatch = null
  notifySettings(current)

  const request = (): Promise<RunSettings | null> => {
    if (generation !== settingsGeneration.value) return Promise.resolve(null)
    const handleSaveError = (err: unknown): null => {
      if (generation !== settingsGeneration.value) return null
      current.saveEpoch += 1
      if (seq !== current.writeSeq) return null
      current.saving = false
      current.loading = false
      current.settings = current.persisted
      current.failedDraft = next
      current.failedPatch = patch ?? null
      current.saveError = err instanceof Error ? err.message : String(err)
      notifySettings(current)
      if (current.localeWanted && next?.locale !== current.localeWanted) {
        scheduleLocaleRetry(current, current.localeWanted)
      }
      return null
    }
    const parseSettingsPayload = async (response: Response): Promise<{ settings?: RunSettings | null }> => {
      if (!response.ok) return settingsFailure(response)
      return decodeSettingsWriteResponse(await response.json())
    }
    const postSettings = (payload: RunSettings | null): Promise<RunSettings | null> => {
      if (generation !== settingsGeneration.value) return Promise.resolve(null)
      return fetch('bizsim/run-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace: current.workspace, settings: payload }),
        cache: 'no-store',
      })
        .then(parseSettingsPayload)
        .then((data) => {
          if (generation !== settingsGeneration.value) return current.settings
          // A save settlement (success or failure) retires every read that was
          // issued before it: that read may carry a snapshot the save replaced.
          current.saveEpoch += 1
          const resolved = data.settings ?? null
          if (resolved) current.persisted = resolved
          if (seq !== current.writeSeq) return current.settings
          if (options?.preserveDraft && patch && current.settings) {
            const merged = settingsForSave({ ...current.settings, ...patch }, resolved ?? current.persisted)
            current.settings = merged
            current.saved = JSON.stringify(merged) === JSON.stringify(resolved)
          } else {
            current.settings = resolved ?? current.settings
            current.saved = true
          }
          current.saving = false
          current.loading = false
          current.saveError = null
          current.failedDraft = null
          current.failedPatch = null
          notifySettings(current)
          notifyCrossTabSettings(current.workspace)
          return current.settings
        })
        .catch(handleSaveError)
    }
    if (!patch) return postSettings(next)
    return fetch(`bizsim/run-settings?workspace=${encodeURIComponent(current.workspace)}`, { cache: 'no-store' })
      .then(parseSettingsPayload)
      .then((data) => {
        const remote = data.settings ?? null
        const base = remote ? settingsForSave(remote, remote) : next
        const merged = settingsForSave({ ...(base ?? {}), ...patch }, remote ?? current.persisted)
        return postSettings(merged)
      })
      .catch(handleSaveError)
  }

  const pending = current.writeChain.then(request, request)
  current.writeChain = pending
  return pending
}

export function updateSettings(workspace: string | null | undefined, next: RunSettings | null): void {
  const current = settingsEntry(workspace)
  if (!current) return
  current.settings = next
  current.saved = false
  current.saveError = null
  current.failedDraft = null
  current.failedPatch = null
  notifySettings(current)
}

export function revertSettingsField(workspace: string | null | undefined, field: string): void {
  const current = settingsEntry(workspace)
  if (!current?.settings) return
  const restored = persistedFieldValue(current.persisted, field)
  const next: RunSettings = {
    ...current.settings,
    [field]: restored.value,
    [`${field}_text`]: restored.text,
  }
  updateSettings(workspace, next)
}

export function revertPendingCustomDrafts(workspace?: string | null): void {
  const key = normalizePath(workspace)
  const current = key ? settingsCache[key] : null
  if (!current?.settings || current.saving) return
  let changed = false
  const next: RunSettings = { ...current.settings }
  for (const field of SETTINGS_FIELDS) {
    if (next[field] !== 'custom' || (next[`${field}_text`] ?? '').trim() !== '') continue
    const restored = persistedFieldValue(current.persisted, field)
    next[field] = restored.value
    next[`${field}_text`] = restored.text
    changed = true
  }
  if (changed) updateSettings(workspace, next)
}

export function saveSettingsDraft(
  workspace: string | null | undefined,
  draft: RunSettings | null | undefined,
  patch?: Partial<RunSettings> | null,
): Promise<RunSettings | null> {
  const current = settingsEntry(workspace)
  if (!current) return Promise.resolve(null)
  return saveSettings(workspace, settingsForSave(draft, current.persisted), patch ?? null)
}

export function subscribeSettings(
  workspace: string | null | undefined,
  listener: (snap: SettingsViewState) => void,
): () => void {
  const current = settingsEntry(workspace)
  if (!current) return () => {}
  let active = true
  const generation = settingsGeneration.value
  current.listeners.push(listener)
  attachCrossTabSync(
    current,
    () => (
      generation === settingsGeneration.value
      && current.listeners.length > 0
      && !current.saving
      && !current.loading
      && !hasPendingCustomDraft(current)
    ),
    () => { void loadSettings(current.workspace) },
  )
  if (!current.started || (current.error && !current.loading)) {
    current.started = true
    void loadSettings(workspace).then(() => {
      if (!active || generation !== settingsGeneration.value || !current.listeners.includes(listener)) return
      listener(settingsSnapshot(current))
    })
  } else {
    listener(settingsSnapshot(current))
  }
  return () => {
    active = false
    current.listeners = current.listeners.filter(item => item !== listener)
    if (current.listeners.length === 0) {
      current.started = false
      clearReadRetry(current)
      clearLocaleRetry(current)
      if (current.unsubscribeSync) current.unsubscribeSync()
      current.localeRetryCount = 0
      current.localeWanted = null
    }
  }
}

function makeSettingsBlankView(loading: boolean, err: string | null): SettingsViewState {
  return {
    loading,
    settings: null,
    error: err,
    unavailable: null,
    saving: false,
    saved: false,
    saveError: null,
    failedDraft: null,
    failedPatch: null,
    localeError: null,
  }
}

export function useSettings(workspace?: string | null): SettingsViewState {
  const [view, setView] = useState<SettingsViewState>(() => makeSettingsBlankView(Boolean(workspace), null))
  useEffect(() => {
    if (!workspace) {
      setView(makeSettingsBlankView(false, 'no-workspace'))
      return undefined
    }
    setView(makeSettingsBlankView(true, null))
    return subscribeSettings(workspace, (next) => { setView(next) })
  }, [workspace])
  return view
}

export function syncSettingsLocale(
  workspace: string | null | undefined,
  locale: string,
  options?: { readonly fromRetry?: boolean },
): void {
  const current = settingsEntry(workspace)
  if (!current || current.listeners.length === 0) return
  if (current.localeWanted !== locale) {
    current.localeWanted = locale
    current.localeRetryCount = 0
    if (current.localeError) {
      current.localeError = null
      notifySettings(current)
    }
    clearLocaleRetry(current)
  } else if (!options?.fromRetry && (current.localeError === locale || current.localeRetryTimer !== null)) {
    return
  }
  if (current.localeSyncing || current.saving || !current.persisted) return
  const next = settingsLocalePatch(settingsForSave(current.persisted, current.persisted), locale)
  if (!next) {
    current.localeRetryCount = 0
    if (current.localeError) {
      current.localeError = null
      notifySettings(current)
    }
    clearLocaleRetry(current)
    return
  }
  current.localeSyncing = true
  const syncGeneration = settingsGeneration.value
  const localePatch: Partial<RunSettings> = { locale: next.locale }
  const optimistic = settingsForSave({ ...(current.settings ?? current.persisted), locale: next.locale }, current.persisted)
  void saveSettings(workspace, optimistic, localePatch, { preserveDraft: true }).then((saved) => {
    if (syncGeneration !== settingsGeneration.value) return
    current.localeSyncing = false
    if (current.listeners.length === 0 || !current.localeWanted) return
    if (current.localeWanted !== locale) {
      syncSettingsLocale(current.workspace, current.localeWanted)
      return
    }
    if (saved) {
      current.localeRetryCount = 0
      if (current.localeError) {
        current.localeError = null
        notifySettings(current)
      }
      clearLocaleRetry(current)
    } else {
      current.localeError = locale
      notifySettings(current)
      scheduleLocaleRetry(current, locale)
    }
  })
}

export function useRunSettings(workspace?: string | null, locale?: string): SettingsViewState {
  const view = useSettings(workspace)
  useEffect(() => {
    if (workspace && locale) syncSettingsLocale(workspace, locale)
  }, [workspace, locale, view.settings, view.loading])
  return view
}

/** Drop every cached settings entry and its retry timer; a fresh client starts empty. */
export function resetSettings(): void {
  bump(settingsGeneration)
  Object.keys(settingsCache).forEach((key) => {
    const cur = settingsCache[key]
    if (cur) {
      clearReadRetry(cur)
      clearLocaleRetry(cur)
      if (cur.unsubscribeSync) cur.unsubscribeSync()
    }
  })
  settingsCache = {}
  resetDefaultWorkspaceName()
}
