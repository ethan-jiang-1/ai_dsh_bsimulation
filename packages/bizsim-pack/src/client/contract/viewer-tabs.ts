import type { useEffect, useState } from 'react'
import { MAX_VIEW_CANDIDATES } from './constants.ts'
import { asList, isArrayOf, type SessionsService, type SessionSummary, type WorkspacesSnapshot, type WorkspaceItem } from './types.ts'

interface TabEntry {
  sessionId: string
  ts: number
}

const STORAGE_KEY = 'bizsim.activeViewers.v1'
const VIEWER_TTL_MS = 8 * 60 * 60 * 1000
const TAB_ID = `tab-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`
let currentTabSessionId = ''

function withTabStorage<T>(fn: (storage: Storage) => T, fallback: T): T {
  try {
    const storage = typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? (globalThis as { localStorage?: Storage | null }).localStorage
      : null
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      return fallback
    }
    return fn(storage)
  } catch {
    return fallback
  }
}

function readTabMap(storage: Storage): Map<string, TabEntry> {
  const raw = storage.getItem(STORAGE_KEY)
  if (!raw) return new Map()
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
  const now = Date.now()
  const out = new Map<string, TabEntry>()
  for (const [k, entry] of Object.entries(parsed)) {
    if (!entry || typeof entry !== 'object') continue
    const rec = entry as { sessionId?: unknown; ts?: unknown }
    if (typeof rec.sessionId === 'string' && rec.sessionId !== '' && typeof rec.ts === 'number' && now - rec.ts < VIEWER_TTL_MS) {
      out.set(k, { sessionId: rec.sessionId, ts: rec.ts })
    }
  }
  return out
}

export function setTabActiveViewer(sessionId: string): boolean {
  currentTabSessionId = typeof sessionId === 'string' ? sessionId : ''
  return withTabStorage((storage) => {
    const map = readTabMap(storage)
    if (currentTabSessionId) map.set(TAB_ID, { sessionId: currentTabSessionId, ts: Date.now() })
    else map.delete(TAB_ID)
    if (map.size === 0 && typeof storage.removeItem === 'function') storage.removeItem(STORAGE_KEY)
    else storage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(map)))
    return true
  }, false)
}

export function currentTabViewer(): string {
  return currentTabSessionId
}

export function otherTabActiveSessions(): Record<string, boolean> {
  return withTabStorage((storage) => {
    const map = readTabMap(storage)
    const active: Record<string, boolean> = {}
    for (const [k, entry] of map) {
      if (k !== TAB_ID && entry.sessionId) active[entry.sessionId] = true
    }
    return active
  }, {})
}

export function trackTabMainView(ctx: {
  sessions?: SessionsService | undefined
  get?: ((key: string) => unknown) | undefined
} | null | undefined): () => void {
  const sessions = ctx && (ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as SessionsService | undefined) : undefined))
  const list = sessions?.list
  let sawMainViewRetain = false
  const syncFromSnapshot = (): void => {
    if (!list || typeof list.getSnapshot !== 'function') return
    const snap = list.getSnapshot()
    const byId = snap?.byId
    if (!byId) return
    const ids = isArrayOf(snap.ids) ? snap.ids : Object.keys(byId)
    let activeId = ''
    for (const id of ids) {
      const s = byId[id]
      if (s?.retainedBy && (s.retainedBy.mainView ?? 0) > 0) {
        activeId = s.id || id
        break
      }
    }
    if (activeId) {
      sawMainViewRetain = true
      setTabActiveViewer(activeId)
    } else if (sawMainViewRetain) {
      sawMainViewRetain = false
      setTabActiveViewer('')
    }
  }
  syncFromSnapshot()
  const unsub = list && typeof list.subscribe === 'function' ? list.subscribe(syncFromSnapshot) : null
  const win = typeof globalThis !== 'undefined' && 'window' in globalThis
    ? (globalThis as { window?: Window | null }).window
    : null
  const clear = (): void => {
    sawMainViewRetain = false
    setTabActiveViewer('')
  }
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('pagehide', clear)
    win.addEventListener('beforeunload', clear)
  }
  return () => {
    if (typeof unsub === 'function') unsub()
    if (win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('pagehide', clear)
      win.removeEventListener('beforeunload', clear)
    }
    clear()
  }
}

/**
 * Select blank workspace viewer candidates while sparing sessions retained in
 * other tabs or external mainView mounts.
 */
export function blankWorkspaceMembers(
  sessions: SessionsService | null | undefined,
  listed: WorkspacesSnapshot | null | undefined,
  workspace: WorkspaceItem | null | undefined,
  workspacePath: string | null | undefined,
  keepId: string | null | undefined,
  runPath: string | null | undefined,
  onlyViewers: boolean,
  viewSessions: Readonly<Record<string, boolean>> | null | undefined,
  selfViewerId: string | null | undefined,
): { candidates: string[]; activeSessions: string[] } {
  try {
    if (!workspace || !isArrayOf(workspace.sessionIds) || !workspacePath || !sessions) {
      return { candidates: [], activeSessions: [] }
    }
    const wsSessionIds = workspace.sessionIds
    const snapshot = sessions.list && typeof sessions.list.getSnapshot === 'function'
      ? sessions.list.getSnapshot()
      : null
    const byId = snapshot?.byId
    if (!snapshot || !byId) return { candidates: [], activeSessions: [] }
    const otherActive = otherTabActiveSessions()
    const ids = isArrayOf(snapshot.ids) ? snapshot.ids : Object.keys(byId)
    const archived = asList(listed?.archivedSessionIds)
    const matches: string[] = []
    const rest: string[] = []
    for (const id of ids) {
      if (id === keepId || archived.includes(id) || !wsSessionIds.includes(id) || otherActive[id]) continue
      const summary = byId[id]
      if (!summary || !summary.blank || summary.cwd !== workspacePath) continue
      const isSelfViewer = Boolean((viewSessions?.[id]) || (selfViewerId && id === selfViewerId))
      if (summary.retainedBy && (summary.retainedBy.mainView ?? 0) > 0 && !isSelfViewer) continue
      const workingDirectory = summary.projectionValues?.workingDirectory
      const boundElsewhere = typeof workingDirectory === 'string' && workingDirectory !== '' && workingDirectory !== workspacePath
      if (onlyViewers && !isSelfViewer && !boundElsewhere) continue
      if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id)
      else rest.push(id)
    }
    return {
      candidates: matches.concat(rest).slice(0, MAX_VIEW_CANDIDATES),
      activeSessions: Object.keys(otherActive),
    }
  } catch {
    return { candidates: [], activeSessions: [] }
  }
}

interface SummaryWithNestedValues extends SessionSummary {
  projections?: {
    values?: {
      workingDirectory?: string | undefined
    } | undefined
  } | undefined
}

function isSummaryReadonlyViewer(
  id: string | undefined,
  summary: SummaryWithNestedValues | null | undefined,
  isViewFn?: (sessionId: string) => boolean,
): boolean {
  if (id && typeof isViewFn === 'function' && isViewFn(id)) return true
  if (!summary || summary.blank !== true) return false
  const wd = summary.projections?.values?.workingDirectory
    ?? summary.projectionValues?.workingDirectory
    ?? ''
  return Boolean(typeof wd === 'string' && wd !== '' && summary.cwd && wd !== summary.cwd)
}

/** True when the active blank Hero slot is displaying a read-only case viewer. */
export function isActiveReadonlyHeroViewer(
  props: { sessionId?: string | undefined; sessions?: SessionsService | undefined } | null | undefined,
  isViewFn?: (sessionId: string) => boolean,
): boolean {
  if (!props) return false
  const list = props.sessions?.list
  const snap = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null
  const byId = snap?.byId ?? null
  if (props.sessionId) {
    return isSummaryReadonlyViewer(props.sessionId, byId ? byId[props.sessionId] : null, isViewFn)
  }
  const tabViewer = currentTabViewer()
  if (tabViewer && typeof isViewFn === 'function' && isViewFn(tabViewer)) return true
  if (!byId || !snap) return false
  const ids = isArrayOf(snap.ids) ? snap.ids : Object.keys(byId)
  for (const id of ids) {
    const s = byId[id]
    if (!s || s.blank !== true) continue
    const isMain = Boolean(s.retainedBy && (s.retainedBy.mainView ?? 0) > 0)
    const isCurrent = Boolean(tabViewer && (s.id || id) === tabViewer)
    if (isMain || isCurrent || ids.length === 1) {
      return isSummaryReadonlyViewer(s.id || id, s, isViewFn)
    }
  }
  return false
}

/** Re-render the blank Hero slot whenever viewer lock state or session projections change. */
export function useViewHeroSync(
  reactHooks: { useState: typeof useState; useEffect: typeof useEffect },
  sessions: SessionsService | null | undefined,
  subscribeViewSessions?: (fn: () => void) => () => void,
): void {
  const [, setTick] = reactHooks.useState(0)
  reactHooks.useEffect(() => {
    const bumpView = (): void => { setTick(v => v + 1) }
    const unsubView = typeof subscribeViewSessions === 'function' ? subscribeViewSessions(bumpView) : null
    const list = sessions?.list
    const unsubSessions = list && typeof list.subscribe === 'function' ? list.subscribe(bumpView) : null
    return () => {
      if (typeof unsubView === 'function') unsubView()
      if (typeof unsubSessions === 'function') unsubSessions()
    }
  }, [sessions, subscribeViewSessions])
}

const decisionViewCounts = new Map<string, number>()
const decisionViewListeners = new Map<string, ((active: boolean) => void)[]>()

function decisionViewKey(sessionId?: string | null): string {
  return sessionId || '*'
}

export function isDecisionViewActive(sessionId?: string | null): boolean {
  return (decisionViewCounts.get(decisionViewKey(sessionId)) ?? 0) > 0
}

/** Track open Decision View tabs per session so one session never hides another session's dock. */
export function retainDecisionView(sessionId?: string | null): () => void {
  const key = decisionViewKey(sessionId)
  const prev = decisionViewCounts.get(key) ?? 0
  decisionViewCounts.set(key, prev + 1)
  if (prev === 0) {
    decisionViewListeners.get(key)?.slice().forEach((fn) => { fn(true) })
  }
  return () => {
    const cur = decisionViewCounts.get(key) ?? 0
    if (cur > 1) {
      decisionViewCounts.set(key, cur - 1)
    } else if (cur === 1) {
      decisionViewCounts.delete(key)
      decisionViewListeners.get(key)?.slice().forEach((fn) => { fn(false) })
    }
  }
}

/** Subscribe to per-session Decision View active state transitions. */
export function subscribeDecisionView(sessionId: string | null | undefined, listener: (active: boolean) => void): () => void {
  const key = decisionViewKey(sessionId)
  let list = decisionViewListeners.get(key)
  if (!list) {
    list = []
    decisionViewListeners.set(key, list)
  }
  list.push(listener)
  return () => {
    const current = decisionViewListeners.get(key)
    if (!current) return
    const next = current.filter(fn => fn !== listener)
    if (next.length === 0) decisionViewListeners.delete(key)
    else decisionViewListeners.set(key, next)
  }
}

/** Clear all per-session Decision View counts and listeners on client store reset. */
export function resetDecisionViews(): void {
  decisionViewCounts.clear()
  decisionViewListeners.clear()
}
