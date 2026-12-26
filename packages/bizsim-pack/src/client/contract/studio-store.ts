import { useEffect, useState } from 'react'
import { begin, bump, createGeneration, isCurrent, type CounterRef } from './async-guard.ts'
import { onStoreData, onStoreReset, projectionFingerprint, projectionUrl } from './store.ts'
import type { StudioData, StudioVerdictRow } from './types.ts'
import { decodeStudioData } from './wire.ts'

const studioGeneration = createGeneration()
let studioVerdictsByKey: Record<string, readonly StudioVerdictRow[]> = {}
let verdictListeners: ((key: string) => void)[] = []

onStoreReset(() => {
  bump(studioGeneration)
  studioVerdictsByKey = {}
  verdictListeners = []
})

export function onStudioVerdicts(fn: (key: string) => void): () => void {
  if (!verdictListeners.includes(fn)) verdictListeners.push(fn)
  return () => { verdictListeners = verdictListeners.filter(item => item !== fn) }
}

export function cachedStudioVerdicts(key?: string | null): readonly StudioVerdictRow[] | null {
  const rows = key ? studioVerdictsByKey[key] : undefined
  return Array.isArray(rows) ? rows : null
}

export interface StudioViewState {
  loading: boolean
  data: StudioData | null
  error: string | null
}

// Lazy bounded studio projection hook: fetches on mount and window focus,
// never on the 2s projection poll.
export function useStudio(key?: string | null): StudioViewState {
  const [view, setView] = useState<StudioViewState>({ loading: Boolean(key), data: null, error: null })
  useEffect(() => {
    if (!key) {
      setView({ loading: false, data: null, error: 'no-workspace' })
      return undefined
    }
    if (typeof fetch !== 'function') {
      setView({ loading: false, data: null, error: 'fetch unavailable' })
      return undefined
    }
    setView({ loading: true, data: null, error: null })
    let alive = true
    const seq: CounterRef = { value: 0 }
    const fetchStudio = (): void => {
      const token = begin(seq, studioGeneration)
      void fetch(projectionUrl(key, 'studio'), { cache: 'no-store' })
        .then(async (response): Promise<StudioData> => {
          if (!response.ok) throw new Error(`studio HTTP ${response.status}`)
          return decodeStudioData(await response.json())
        })
        .then((data) => {
          if (!alive || !isCurrent(seq, studioGeneration, token)) return
          if (Array.isArray(data.verdicts)) {
            studioVerdictsByKey[key] = data.verdicts
            verdictListeners.slice().forEach((fn) => { fn(key) })
          }
          setView({ loading: false, data, error: null })
        })
        .catch((err: unknown) => {
          if (!alive || !isCurrent(seq, studioGeneration, token)) return
          setView(current => ({
            loading: false,
            data: current.data,
            error: err instanceof Error ? err.message : String(err),
          }))
        })
    }
    let lastFp = projectionFingerprint(key)
    fetchStudio()
    const offData = onStoreData((changedKey) => {
      if (changedKey !== key) return
      const nextFp = projectionFingerprint(key)
      // An empty fingerprint is a value, not "nothing to compare": the first
      // active case and the loss of the last one are both transitions, or the
      // detail keeps showing the previous state (BUG-743).
      if (nextFp !== lastFp) {
        lastFp = nextFp
        fetchStudio()
      }
    })
    const onFocus = (): void => { fetchStudio() }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('focus', onFocus)
    }
    return () => {
      alive = false
      offData()
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', onFocus)
      }
    }
  }, [key])
  return view
}
