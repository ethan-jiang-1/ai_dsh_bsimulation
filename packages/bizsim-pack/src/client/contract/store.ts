import { useEffect, useState } from 'react'
import { begin, bump, createGeneration, isCurrent, type CounterRef } from './async-guard.ts'
import { KIND, MAX_CASE_PATHS, POLL_MS } from './constants.ts'
import type {
  CaseWorkspaceGroupRow,
  ProcessDetail,
  ProjectionData,
  ProjectionFailure,
  ProjectionViewState,
  SidebarRightService,
  UserQuestionLiveState,
  WorkspaceItem,
  WorkspacesService,
  WorkspacesSnapshot,
} from './types.ts'
import { isDecisionViewActive, resetDecisionViews, retainDecisionView, subscribeDecisionView } from './viewer-tabs.ts'

export { retainDecisionView }

export interface StoreEntryRecord {
  data: ProjectionData | null
  error: string | null
  failure: ProjectionFailure | null
  loading: boolean
  syncStale?: boolean | undefined
  lastSuccessAt?: number | null | undefined
  listeners: ((next: ProjectionViewState) => void)[]
  timer: ReturnType<typeof setTimeout> | null
  started: boolean
  seq: CounterRef
}

export interface PassiveProjectionRecord {
  data: ProjectionData | null
  noCase: boolean
}

interface HttpTaggedError extends Error {
  code?: string | undefined
  status?: number | undefined
  workspace?: string | undefined
}

export let store: Record<string, StoreEntryRecord> = {}
const storeGeneration = createGeneration()
const passiveBySession = new Map<string, PassiveProjectionRecord>()
const passiveSeeded = new Map<string, boolean>()
const passiveListeners = new Map<string, (() => void)[]>()
let autoOpenedSessions: Record<string, boolean> = {}
let connectionConnected = true
const connectionListeners = new Set<() => void>()
const userQuestionsBySession = new Map<string, UserQuestionLiveState>()
const userQuestionListeners = new Set<() => void>()
const resetHooks: (() => void)[] = []

export function setConnectionConnected(connected: boolean): void {
  if (connectionConnected === connected) return
  connectionConnected = connected
  for (const fn of [...connectionListeners]) fn()
}

export function useConnectionConnected(): boolean {
  const [connected, setConnected] = useState(connectionConnected)
  useEffect(() => {
    setConnected(connectionConnected)
    const onChange = (): void => { setConnected(connectionConnected) }
    connectionListeners.add(onChange)
    return () => { connectionListeners.delete(onChange) }
  }, [])
  return connected
}

export function setSessionUserQuestions(sessionId: string, next: UserQuestionLiveState | null): void {
  if (!sessionId) return
  if (next === null) userQuestionsBySession.delete(sessionId)
  else userQuestionsBySession.set(sessionId, next)
  for (const fn of [...userQuestionListeners]) fn()
}

export function useSessionUserQuestions(sessionId?: string | null): UserQuestionLiveState | null {
  const [snap, setSnap] = useState<UserQuestionLiveState | null>(() => (sessionId ? userQuestionsBySession.get(sessionId) ?? null : null))
  useEffect(() => {
    setSnap(sessionId ? userQuestionsBySession.get(sessionId) ?? null : null)
    if (!sessionId) return undefined
    const onChange = (): void => { setSnap(userQuestionsBySession.get(sessionId) ?? null) }
    userQuestionListeners.add(onChange)
    return () => { userQuestionListeners.delete(onChange) }
  }, [sessionId])
  return snap
}
let subscribeHooks: ((key: string, active: boolean) => void)[] = []
let dataHooks: ((key: string) => void)[] = []

export function useDecisionViewActive(sessionId?: string | null): boolean {
  const [active, setActive] = useState(() => isDecisionViewActive(sessionId))
  useEffect(() => {
    setActive(isDecisionViewActive(sessionId))
    return subscribeDecisionView(sessionId, setActive)
  }, [sessionId])
  return active
}

export function hasAutoOpenedSession(sessionId?: string | null): boolean {
  return Boolean(sessionId && autoOpenedSessions[sessionId])
}

export function markAutoOpenedSession(sessionId?: string | null): void {
  if (sessionId) autoOpenedSessions[sessionId] = true
}

export function tryAutoOpenCockpitTab(sidebarRight: SidebarRightService | null | undefined, sessionId?: string | null): boolean {
  if (!sessionId || hasAutoOpenedSession(sessionId)) return true
  if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return false
  try {
    sidebarRight.openTab(KIND, { params: { section: 'brief' } })
    markAutoOpenedSession(sessionId)
    return true
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: DSH openTab throws until session pane calls adopt(); caller retries on bounded backoff
    return false
  }
}

function notifyPassive(sessionId?: string | null): void {
  const list = sessionId ? passiveListeners.get(sessionId) : null
  if (list) list.slice().forEach((fn) => { fn() })
}

export function usePassiveProjection(sessionId?: string | null): PassiveProjectionRecord | null {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!sessionId) return undefined
    const fn = (): void => { setTick(v => v + 1) }
    let listeners = passiveListeners.get(sessionId)
    if (!listeners) {
      listeners = []
      passiveListeners.set(sessionId, listeners)
    }
    listeners.push(fn)
    return () => {
      const current = passiveListeners.get(sessionId)
      if (!current) return
      const next = current.filter(item => item !== fn)
      if (next.length === 0) passiveListeners.delete(sessionId)
      else passiveListeners.set(sessionId, next)
    }
  }, [sessionId])
  return getCachedProjection(sessionId)
}

export function onStoreReset(fn: () => void): void {
  if (!resetHooks.includes(fn)) resetHooks.push(fn)
}

export function onStoreSubscribe(fn: (key: string, active: boolean) => void): () => void {
  if (!subscribeHooks.includes(fn)) subscribeHooks.push(fn)
  return () => { subscribeHooks = subscribeHooks.filter(item => item !== fn) }
}

export function onStoreData(fn: (key: string) => void): () => void {
  if (!dataHooks.includes(fn)) dataHooks.push(fn)
  return () => { dataHooks = dataHooks.filter(item => item !== fn) }
}

export function projectionFingerprint(key?: string | null): string {
  const data = key ? store[key]?.data : null
  if (!data || data.code === 'no-run' || !data.run) return ''
  return [
    data.run.path ?? '',
    data.run.phase ?? '',
    data.run.status ?? '',
    data.run.revision !== undefined ? String(data.run.revision) : '',
    data.run.iteration !== undefined ? String(data.run.iteration) : '',
    data.run.updated_at ?? data.run.as_of ?? '',
    data.readiness?.state ?? '',
    data.ask?.hitl?.type ?? '',
    data.process?.refusals ? `${data.process.refusals.length}:${data.process.refusals[data.process.refusals.length - 1] ?? ''}` : '',
    data.process?.steps ? data.process.steps.map(step => `${step.id}:${step.state}`).join(',') : '',
    data.audit ? `${data.audit.dids ?? 0}:${data.audit.sources ?? 0}:${data.audit.decisions ?? 0}:${data.audit.checks ?? 0}` : '',
    data.pack_compat?.status ?? '',
    data.blockers ? String(data.blockers.length) : '',
    data.decisions ? String(data.decisions.length) : '',
    data.candidates ? `${data.candidates.retryRound}:${data.candidates.comparisonSet.join(',')}` : '',
    data.research?.status ?? '',
    data.publish?.published !== undefined ? String(data.publish.published) : '',
    data.breaker?.active ? String(data.breaker.count) : '',
  ].join('|')
}

export function getCachedProjection(sessionId?: string | null): PassiveProjectionRecord | null {
  if (!sessionId) return null
  const passive = passiveBySession.get(sessionId)
  if (passive) return passive
  const live = store[`session:${sessionId}`]
  if (live?.data && live.data.code !== 'no-run') return { data: live.data, noCase: false }
  return null
}

export function refreshProjection(key?: string | null): void {
  const current = key ? store[key] : null
  if (current && key && (current.started || current.listeners.length > 0)) load(key)
}

export function refreshAllProjections(): void {
  Object.keys(store).forEach(refreshProjection)
}

export function entry(key: string): StoreEntryRecord {
  if (!store[key]) {
    store[key] = {
      data: null,
      error: null,
      failure: null,
      loading: true,
      syncStale: false,
      lastSuccessAt: null,
      listeners: [],
      timer: null,
      started: false,
      seq: { value: 0 },
    }
  }
  return store[key]
}

export function snapshot(current: StoreEntryRecord): ProjectionViewState {
  return {
    loading: current.loading,
    data: current.data,
    error: current.error,
    failure: current.failure,
    syncStale: Boolean(current.syncStale),
    lastSuccessAt: current.lastSuccessAt ?? null,
  }
}

export function notify(current: StoreEntryRecord): void {
  const next = snapshot(current)
  for (const listener of current.listeners.slice()) listener(next)
}

export function schedule(key: string): void {
  const current = entry(key)
  if (current.timer) clearTimeout(current.timer)
  if (!current.started || current.listeners.length === 0) return
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  current.timer = setTimeout(() => { load(key) }, POLL_MS)
}

export function pause(key: string): void {
  const current = store[key]
  if (!current) return
  if (current.timer) clearTimeout(current.timer)
  current.timer = null
}

export function projectionUrl(key: string, detail?: string): string {
  const base = /^session:/.test(key)
    ? `bizsim/projection?session=${encodeURIComponent(key.slice('session:'.length))}`
    : `bizsim/projection?run=${encodeURIComponent(key)}`
  return detail ? `${base}&detail=${detail}` : base
}

export function load(key: string): void {
  const current = entry(key)
  const token = begin(current.seq, storeGeneration)
  if (current.loading && !current.data) notify(current)
  if (typeof fetch !== 'function') {
    current.loading = false
    current.error = 'fetch unavailable'
    notify(current)
    return
  }
  void fetch(projectionUrl(key), { cache: 'no-store' })
    .then(async (response): Promise<ProjectionData> => {
      if (response.ok) return await response.json() as ProjectionData
      const body = await response.json().catch(() => ({})) as { error?: string; code?: string; workspace?: string }
      const failure: HttpTaggedError = new Error(body.error || 'projection read failed')
      failure.code = body.code || 'error'
      failure.status = response.status
      if (typeof body.workspace === 'string') failure.workspace = body.workspace
      throw failure
    })
    .then((data) => {
      if (!isCurrent(current.seq, storeGeneration, token)) return
      const isNoRun = data.code === 'no-run'
      current.data = data
      current.error = null
      current.failure = null
      current.loading = false
      current.syncStale = false
      current.lastSuccessAt = isNoRun ? null : Date.now()
      if (/^session:/.test(key)) {
        const hitSid = key.slice('session:'.length)
        passiveSeeded.delete(hitSid)
        passiveBySession.set(hitSid, isNoRun ? { data: null, noCase: true } : { data, noCase: false })
        notifyPassive(hitSid)
      }
      notify(current)
      dataHooks.slice().forEach((fn) => { fn(key) })
      schedule(key)
    })
    .catch((err: unknown) => {
      if (!isCurrent(current.seq, storeGeneration, token)) return
      const errObj = err && typeof err === 'object' ? (err as HttpTaggedError) : null
      current.error = errObj?.message ?? String(err)
      current.failure = {
        code: errObj?.code || 'error',
        status: errObj?.status ?? 0,
        ...(errObj?.workspace ? { workspace: errObj.workspace } : {}),
      }
      current.loading = false
      if (current.failure.code === 'no-run' || current.failure.code === 'no-case') {
        current.data = null
        current.syncStale = false
        current.lastSuccessAt = null
      } else {
        current.syncStale = current.data !== null
      }
      if (/^session:/.test(key) && (current.failure.code === 'no-run' || current.failure.code === 'no-case')) {
        const missSid = key.slice('session:'.length)
        passiveSeeded.delete(missSid)
        passiveBySession.set(missSid, { data: null, noCase: true })
        notifyPassive(missSid)
      }
      notify(current)
      schedule(key)
    })
}

export function subscribe(key: string, listener: (next: ProjectionViewState) => void): () => void {
  const current = entry(key)
  current.listeners.push(listener)
  if (!current.started) {
    current.started = true
    load(key)
    subscribeHooks.slice().forEach((fn) => { fn(key, true) })
  } else {
    listener(snapshot(current))
  }
  return () => {
    current.listeners = current.listeners.filter(item => item !== listener)
    if (current.listeners.length === 0) {
      current.started = false
      pause(key)
      subscribeHooks.slice().forEach((fn) => { fn(key, false) })
    }
  }
}

export function cwdKey(
  props: { sessionId?: string | null | undefined; cwd?: string | null | undefined } | null | undefined,
  cwd?: string | null,
): string | null | undefined {
  return props?.sessionId ? `session:${props.sessionId}` : cwd
}

export function useProjection(cwd?: string | null): ProjectionViewState {
  const [view, setView] = useState<ProjectionViewState>({ loading: Boolean(cwd), data: null, error: null, failure: null })
  useEffect(() => {
    if (!cwd) {
      setView({ loading: false, data: null, error: 'no-workspace', failure: null })
      return undefined
    }
    setView({ loading: true, data: null, error: null, failure: null })
    const unsubscribe = subscribe(cwd, setView)
    const focus = (): void => { load(cwd) }
    const visibility = (): void => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') pause(cwd)
      else load(cwd)
    }
    if (typeof window !== 'undefined') window.addEventListener('focus', focus)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility)
    return () => {
      unsubscribe()
      if (typeof window !== 'undefined') window.removeEventListener('focus', focus)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility)
    }
  }, [cwd])
  return {
    loading: view.loading,
    data: view.data,
    error: view.error,
    failure: view.failure,
    syncStale: view.syncStale,
    lastSuccessAt: view.lastSuccessAt,
    reload: () => { if (cwd) load(cwd) },
  }
}

export function normalizePath(value?: string | null): string | null {
  if (typeof value !== 'string' || value === '') return null
  const trimmed = value.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

export function workspacePaths(items: readonly WorkspaceItem[]): string[] {
  const seen: Record<string, boolean> = {}
  const paths: string[] = []
  for (const item of items) {
    const current = normalizePath(item.path)
    if (!current || seen[current]) continue
    seen[current] = true
    paths.push(current)
    if (paths.length === MAX_CASE_PATHS) break
  }
  return paths
}

export function workspaceSnapshot(workspaces: WorkspacesService | null | undefined): WorkspacesSnapshot | null {
  return workspaces?.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null
}

export interface ProcessViewState {
  loading: boolean
  data: ProcessDetail | null
  error: string | null
}

export function useProcess(cwd?: string | null): ProcessViewState {
  const [view, setView] = useState<ProcessViewState>({ loading: Boolean(cwd), data: null, error: null })
  useEffect(() => {
    if (!cwd) {
      setView({ loading: false, data: null, error: 'no-workspace' })
      return undefined
    }
    setView({ loading: true, data: null, error: null })
    let alive = true
    const seq: CounterRef = { value: 0 }
    const fetchProcess = (): void => {
      const token = begin(seq, storeGeneration)
      void fetch(projectionUrl(cwd, 'process'), { cache: 'no-store' })
        .then(async (response): Promise<ProcessDetail> => {
          if (!response.ok) throw new Error(`process HTTP ${response.status}`)
          return await response.json() as ProcessDetail
        })
        .then((data) => {
          if (!alive || !isCurrent(seq, storeGeneration, token)) return
          setView({ loading: false, data, error: null })
        })
        .catch((err: unknown) => {
          if (!alive || !isCurrent(seq, storeGeneration, token)) return
          setView(current => ({
            loading: false,
            data: current.data,
            error: err instanceof Error ? err.message : String(err),
          }))
        })
    }
    let lastFp = projectionFingerprint(cwd)
    fetchProcess()
    const offData = onStoreData((changedKey) => {
      if (changedKey !== cwd) return
      const nextFp = projectionFingerprint(cwd)
      // An empty fingerprint is a value, not "nothing to compare": the first
      // active case and the loss of the last one are both transitions, or the
      // detail keeps showing the previous state (BUG-743).
      if (nextFp !== lastFp) {
        lastFp = nextFp
        fetchProcess()
      }
    })
    const focus = (): void => { fetchProcess() }
    if (typeof window !== 'undefined') window.addEventListener('focus', focus)
    return () => {
      alive = false
      offData()
      if (typeof window !== 'undefined') window.removeEventListener('focus', focus)
    }
  }, [cwd])
  return view
}

export interface CasesViewState {
  loading: boolean
  rows: readonly CaseWorkspaceGroupRow[]
  error: string | null
  currentRun: string | null | undefined
}

export function useCases(
  workspaces: WorkspacesService | null | undefined,
  refresh?: number,
  sessionId?: string | null,
): { view: CasesViewState; items: readonly WorkspaceItem[]; paths: string[]; snapshot: WorkspacesSnapshot | null } {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const list = workspaces?.list
    if (!list || typeof list.subscribe !== 'function') return undefined
    return list.subscribe(() => { setVersion(value => value + 1) })
  }, [workspaces])
  const wsSnap = workspaceSnapshot(workspaces)
  const items = wsSnap?.items ?? []
  const paths = workspacePaths(items)
  const key = paths.join('\n')
  const [view, setView] = useState<CasesViewState>({ loading: true, rows: [], error: null, currentRun: undefined })
  useEffect(() => {
    const reqPaths = key ? key.split('\n') : []
    if (reqPaths.length === 0) {
      setView({ loading: false, rows: [], error: null, currentRun: undefined })
      return undefined
    }
    if (typeof fetch !== 'function') {
      setView({ loading: false, rows: [], error: 'fetch unavailable', currentRun: undefined })
      return undefined
    }
    let alive = true
    const seq: CounterRef = { value: 0 }
    const token = begin(seq, storeGeneration)
    setView(current => ({ loading: true, rows: current.rows, error: null, currentRun: current.currentRun }))
    void fetch('bizsim/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sessionId ? { paths: reqPaths, session: sessionId } : { paths: reqPaths }),
      cache: 'no-store',
    })
      .then(async (response): Promise<unknown> => {
        if (!response.ok) throw new Error(`cases HTTP ${response.status}`)
        return await response.json()
      })
      .then((data) => {
        if (!alive || !isCurrent(seq, storeGeneration, token)) return
        const obj = data && typeof data === 'object' && !Array.isArray(data)
          ? (data as { cases?: unknown; currentRun?: unknown })
          : null
        const rows = Array.isArray(data)
          ? (data as CaseWorkspaceGroupRow[])
          : (obj && Array.isArray(obj.cases) ? (obj.cases as CaseWorkspaceGroupRow[]) : [])
        const currentRun = obj && 'currentRun' in obj
          ? (typeof obj.currentRun === 'string' ? obj.currentRun : null)
          : undefined
        for (const ws of rows) {
          for (const run of ws.runs ?? []) {
            if (!run.isRun || !run.sessionId) continue
            const prev = passiveBySession.get(run.sessionId)
            if (prev && !prev.noCase && !passiveSeeded.get(run.sessionId)) continue
            const canRec = run.ready === 'ready' || run.ready === 'ready_with_gaps'
            passiveSeeded.set(run.sessionId, true)
            passiveBySession.set(run.sessionId, {
              noCase: false,
              data: {
                run: { id: run.slug, path: run.path, question: run.question ?? null },
                readiness: { state: typeof run.ready === 'string' ? run.ready : 'not_ready' },
                brief: canRec && run.recommendation ? { call: { recommendation: run.recommendation } } : null,
                ask: { hitl: run.pending ? { type: run.pending } : null },
              },
            })
            notifyPassive(run.sessionId)
          }
        }
        setView({ loading: false, rows, error: null, currentRun })
      })
      .catch((err: unknown) => {
        if (!alive || !isCurrent(seq, storeGeneration, token)) return
        setView(current => ({
          loading: false,
          rows: current.rows,
          error: err instanceof Error ? err.message : String(err),
          currentRun: current.currentRun,
        }))
      })
    return () => { alive = false }
  }, [key, refresh, version, sessionId])
  return { view, items, paths, snapshot: wsSnap }
}

/** Drop every cached projection and its poll timer; a fresh client starts empty. */
export function resetStore(): void {
  bump(storeGeneration)
  Object.keys(store).forEach((key) => { pause(key) })
  store = {}
  passiveBySession.clear()
  passiveSeeded.clear()
  passiveListeners.clear()
  autoOpenedSessions = {}
  connectionConnected = true
  userQuestionsBySession.clear()
  resetDecisionViews()
  subscribeHooks = []
  dataHooks = []
  resetHooks.forEach((fn) => { fn() })
}
