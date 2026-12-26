import { useEffect, useState } from 'react'
import { begin, bump, createGeneration, isCurrent, type CounterRef } from './async-guard.ts'
import { reportClientWarn } from './diagnostics.ts'
import { onStoreReset } from './store.ts'
import { isArrayOf, type ProjectionData, type StudioData } from './types.ts'
import { extractWhatIfDrivers } from './what-if-calc.ts'
import { decodeProjection, decodeStudioData } from './wire.ts'

export const DEFAULT_SPECIMEN_ID = 'cafe-payback'

export type SpecimenViewStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface SpecimenViewState {
  status: SpecimenViewStatus
  projection: ProjectionData | null
  studio: StudioData | null
}

const specimenGeneration = createGeneration()

onStoreReset(() => {
  bump(specimenGeneration)
})

function isValidSpecimenProjection(data: unknown, expectedId: string): data is ProjectionData {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false
  const proj = data as ProjectionData
  if (proj.specimen?.readonly !== true || proj.specimen.id !== expectedId) return false
  if (proj.errors && proj.errors.length > 0) return false
  if (proj.readErrors && proj.readErrors.length > 0) return false
  return Boolean(proj.brief)
}

function isValidSpecimenStudio(data: unknown): data is StudioData {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false
  const studio = data as StudioData & { schema?: unknown }
  if (studio.schema !== 'bizsim-studio/1') return false
  if (isArrayOf(studio.errors) && studio.errors.length > 0) return false
  return extractWhatIfDrivers(studio).length > 0
}

/** Read-only bundled specimen loader. Always fetches fresh and fails closed to `error` on any failure. */
export function useSpecimen(id: string = DEFAULT_SPECIMEN_ID, enabled: boolean = true): SpecimenViewState {
  const [state, setState] = useState<SpecimenViewState>(() => (
    enabled
      ? { status: 'loading', projection: null, studio: null }
      : { status: 'idle', projection: null, studio: null }
  ))

  useEffect(() => {
    if (!enabled) {
      setState({ status: 'idle', projection: null, studio: null })
      return undefined
    }
    if (typeof fetch !== 'function') {
      setState({ status: 'error', projection: null, studio: null })
      return undefined
    }
    let alive = true
    const controller = new AbortController()
    const seq: CounterRef = { value: 0 }
    const token = begin(seq, specimenGeneration)
    setState({ status: 'loading', projection: null, studio: null })
    const encoded = encodeURIComponent(id)
    Promise.all([
      fetch(`bizsim/projection?specimen=${encoded}`, { cache: 'no-store', signal: controller.signal }),
      fetch(`bizsim/projection?specimen=${encoded}&detail=studio`, { cache: 'no-store', signal: controller.signal }),
    ])
      .then(async ([projRes, studioRes]) => {
        if (!projRes.ok || !studioRes.ok) return null
        let projJson: ProjectionData
        let studioJson: StudioData
        try {
          ;[projJson, studioJson] = await Promise.all([
            projRes.json().then(body => decodeProjection(body)),
            studioRes.json().then(body => decodeStudioData(body)),
          ])
        } catch (error) {
          reportClientWarn('specimen load failed', error)
          return null
        }
        if (!isValidSpecimenProjection(projJson, id) || !isValidSpecimenStudio(studioJson)) return null
        return { projection: projJson, studio: studioJson }
      })
      .then((pair) => {
        if (!alive || !isCurrent(seq, specimenGeneration, token)) return
        if (!pair) {
          setState({ status: 'error', projection: null, studio: null })
          return
        }
        setState({ status: 'ready', projection: pair.projection, studio: pair.studio })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) reportClientWarn('specimen load failed', err)
        if (!alive || !isCurrent(seq, specimenGeneration, token)) return
        setState({ status: 'error', projection: null, studio: null })
      })
    return () => {
      alive = false
      controller.abort()
    }
  }, [id, enabled])

  return state
}
