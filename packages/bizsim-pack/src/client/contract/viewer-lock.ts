import { reportClientWarn } from './diagnostics.ts'
import { onStoreReset } from './store.ts'
import { decodeErrorEnvelope, decodeSessionEnterResponse } from './wire.ts'
import { fill, tr } from './style.ts'
import { asList, isArrayOf, type ClientPluginContext, type Translator, type WorkspaceItem, type WorkspacesSnapshot } from './types.ts'
import { deriveSessionMode, sessionCapabilities } from './view-model.ts'
import { blankWorkspaceMembers, currentTabViewer, setTabActiveViewer, trackTabMainView } from './viewer-tabs.ts'

const viewSessions = new Map<string, boolean>()
/** Sessions created by resumePendingCaseInChat: blank + run-bound, but editable. */
const resumedSessions = new Set<string>()
const RESUMED_STORAGE_KEY = 'bizsim.resumedSessions.v1'

function readResumedStorage(): string[] {
  try {
    const storage = typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? (globalThis as { localStorage?: Storage | null }).localStorage
      : null
    if (!storage || typeof storage.getItem !== 'function') return []
    const raw = storage.getItem(RESUMED_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch (error) {
    reportClientWarn('resumed session storage read failed', error)
    return []
  }
}

function writeResumedStorage(): void {
  try {
    const storage = typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? (globalThis as { localStorage?: Storage | null }).localStorage
      : null
    if (!storage || typeof storage.setItem !== 'function') return
    if (resumedSessions.size === 0) {
      if (typeof storage.removeItem === 'function') storage.removeItem(RESUMED_STORAGE_KEY)
    } else {
      storage.setItem(RESUMED_STORAGE_KEY, JSON.stringify([...resumedSessions]))
    }
  } catch (error) {
    reportClientWarn('resumed session storage write failed', error)
  }
}

for (const id of readResumedStorage()) resumedSessions.add(id)
const composerBlockSyncers: (() => void)[] = []

interface GuardedUiWorkspace {
  openWorkspace?: (
    (id?: string, beforeOpen?: (sid: string) => void, opts?: Record<string, unknown>) => Promise<unknown> | void
  ) | undefined
  __bizsimViewerGuard?: { active: boolean; ctx: ClientPluginContext | null } | undefined
}

export function markViewSession(sessionId: string | null | undefined, active: boolean): void {
  if (!sessionId) return
  if (active) viewSessions.set(sessionId, true)
  else viewSessions.delete(sessionId)
  notifyComposerBlockSyncers()
}

export function isViewSession(sessionId?: string | null): boolean {
  return Boolean(sessionId && viewSessions.get(sessionId))
}

export function markResumedSession(sessionId: string | null | undefined, active: boolean): void {
  if (!sessionId) return
  if (active) resumedSessions.add(sessionId)
  else resumedSessions.delete(sessionId)
  writeResumedStorage()
  notifyComposerBlockSyncers()
}

export function isResumedSession(sessionId?: string | null): boolean {
  return Boolean(sessionId && resumedSessions.has(sessionId))
}

export function subscribeViewSessions(fn: () => void): () => void {
  composerBlockSyncers.push(fn)
  return () => {
    const idx = composerBlockSyncers.indexOf(fn)
    if (idx >= 0) composerBlockSyncers.splice(idx, 1)
  }
}

export function getViewSessionsMap(): Record<string, boolean> {
  return Object.fromEntries(viewSessions)
}

export function notifyComposerBlockSyncers(): void {
  composerBlockSyncers.slice().forEach((fn) => {
    try { fn() } catch { /* listener isolated */ }
  })
}

onStoreReset(() => {
  viewSessions.clear()
  resumedSessions.clear()
  writeResumedStorage()
  setTabActiveViewer('')
  notifyComposerBlockSyncers()
})

export function postSessionEnter(body: Record<string, unknown>): Promise<Response> {
  return fetch('bizsim/session/enter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
}

export function syncRetiredSessions(
  workspaces: ClientPluginContext['workspaces'] | null | undefined,
  retired?: readonly string[] | null,
): Promise<void> {
  const list = asList(retired)
  if (list.length === 0) return Promise.resolve()
  for (const id of list) viewSessions.delete(id)
  notifyComposerBlockSyncers()
  if (!workspaces || typeof workspaces.archiveSession !== 'function') return Promise.resolve()
  const archiveSession = workspaces.archiveSession.bind(workspaces)
  return Promise.all(list.map((id) => {
    try {
      return Promise.resolve(archiveSession(id)).catch((error: unknown) => {
        reportClientWarn('retired viewer archive sync failed', error)
      })
    } catch (error: unknown) {
      reportClientWarn('retired viewer archive sync failed', error)
      return Promise.resolve()
    }
  })).then(() => undefined)
}

function matchesWorkspacePath(target: string | null | undefined, workspacePath: string | null | undefined): boolean {
  if (!target || !workspacePath) return false
  const norm = workspacePath.length > 1 ? workspacePath.replace(/\/+$/, '') : workspacePath
  if (norm === '/') return target.startsWith('/')
  return target === norm || target.startsWith(`${norm}/`)
}

export function resolveTargetWorkspace(
  ctx: ClientPluginContext | null | undefined,
  workspaceId?: string | null,
): { listed: WorkspacesSnapshot | null; workspace: WorkspaceItem | null } {
  const workspaces = ctx && (ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined))
  const listed = workspaces?.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null
  const items = asList(listed?.items)
  if (!items.length) return { listed, workspace: null }
  const match = workspaceId
    ? items.find(item => item.workspaceId === workspaceId || item.id === workspaceId) ?? null
    : null
  if (match) return { listed, workspace: match }
  const sessions = ctx && (ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined))
  const snap = sessions?.list && typeof sessions.list.getSnapshot === 'function' ? sessions.list.getSnapshot() : null
  const byId = snap?.byId ?? {}
  const selfViewer = currentTabViewer()
  let activeSession = (selfViewer && byId[selfViewer]) || null
  if (!activeSession) {
    for (const candidate of Object.values(byId)) {
      if (candidate?.retainedBy && (candidate.retainedBy.mainView ?? 0) > 0) {
        activeSession = candidate
        break
      }
    }
  }
  if (activeSession?.cwd) {
    const cwd = activeSession.cwd
    const byCwd = items.find(item => matchesWorkspacePath(cwd, item.path))
    if (byCwd) return { listed, workspace: byCwd }
  }
  return { listed, workspace: items[0] ?? null }
}

function resetLandedSessionIfNeeded(ctx: ClientPluginContext, sessionId: string, workspacePath: string): Promise<void> {
  if (!sessionId || !workspacePath || typeof fetch !== 'function') return Promise.resolve()
  const sessions = ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined)
  const snap = sessions?.list && typeof sessions.list.getSnapshot === 'function' ? sessions.list.getSnapshot() : null
  const summary = snap?.byId?.[sessionId] ?? null
  if (summary && summary.blank === false) return Promise.resolve()
  const wd = summary?.projectionValues?.workingDirectory ?? ''
  const boundElsewhere = wd !== '' && wd !== workspacePath
  if (!boundElsewhere && !viewSessions.get(sessionId)) return Promise.resolve()
  viewSessions.delete(sessionId)
  notifyComposerBlockSyncers()
  return postSessionEnter({ sessionId, mode: 'reset', workspace: workspacePath }).then((response) => {
    if (response.ok && sessions && typeof sessions.refreshProjections === 'function') {
      return Promise.resolve(sessions.refreshProjections(sessionId)).catch(() => undefined)
    }
    return undefined
  }, () => undefined)
}

export function retireWorkspaceViewers(
  ctx: ClientPluginContext,
  workspaceId?: string | null,
  capturedViewer?: string | null,
): Promise<void> {
  const selfViewer = typeof capturedViewer === 'string' && capturedViewer !== '' ? capturedViewer : currentTabViewer()
  setTabActiveViewer('')
  const workspaces = ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined)
  const sessions = ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined)
  const resolved = resolveTargetWorkspace(ctx, workspaceId)
  const listed = resolved.listed
  const workspace = resolved.workspace
  if (!workspace?.path || !sessions) return Promise.resolve()
  const selection = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true, getViewSessionsMap(), selfViewer)
  if (selection.candidates.length === 0 || typeof fetch !== 'function') return Promise.resolve()
  const payload: Record<string, unknown> = { mode: 'retire', workspace: workspace.path, candidates: selection.candidates }
  if (selection.activeSessions.length > 0) payload.activeSessions = selection.activeSessions
  return postSessionEnter(payload).then((response) => {
    if (!response.ok) return undefined
    return response.json().catch(() => null).then((body: unknown) => {
      let retired: readonly string[] | undefined
      if (body !== null) {
        try {
          retired = decodeSessionEnterResponse(body).retired
        } catch {
          retired = undefined
        }
      }
      return syncRetiredSessions(workspaces, retired)
    })
  }, () => undefined)
}

function wrapUiWorkspace(ctx: ClientPluginContext, uiWorkspace: GuardedUiWorkspace): () => void {
  if (typeof uiWorkspace.openWorkspace !== 'function') return () => {}
  const existing = uiWorkspace.__bizsimViewerGuard
  if (existing?.active) return () => {}
  const untrack = trackTabMainView(ctx)
  if (existing) {
    existing.active = true
    existing.ctx = ctx
    return () => {
      untrack()
      if (uiWorkspace.__bizsimViewerGuard !== existing) return
      existing.active = false
      existing.ctx = null
    }
  }
  const hadOwn = Object.prototype.hasOwnProperty.call(uiWorkspace, 'openWorkspace')
  const originalOpenWorkspace = uiWorkspace.openWorkspace
  const guardState: { active: boolean; ctx: ClientPluginContext | null } = { active: true, ctx }
  const wrappedOpenWorkspace = (
    workspaceId?: string,
    beforeOpen?: (sid: string) => void,
    options?: Record<string, unknown>,
  ): Promise<unknown> => {
    if (!guardState.active || !guardState.ctx) {
      return Promise.resolve(originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options))
    }
    const activeCtx = guardState.ctx
    const selfViewer = currentTabViewer()
    const target = resolveTargetWorkspace(activeCtx, workspaceId)
    const wsId = workspaceId || target.workspace?.workspaceId || target.workspace?.id
    const wsPath = target.workspace?.path ?? ''
    let resetTask: Promise<void> = Promise.resolve()
    const wrappedBeforeOpen = (landedId: string): void => {
      if (typeof beforeOpen === 'function') beforeOpen(landedId)
      if (landedId && wsPath) resetTask = resetLandedSessionIfNeeded(activeCtx, landedId, wsPath)
    }
    return retireWorkspaceViewers(activeCtx, wsId, selfViewer)
      .catch((error: unknown) => {
        reportClientWarn('viewer retire before new session failed', error)
      })
      .then(() => originalOpenWorkspace.call(uiWorkspace, wsId, wrappedBeforeOpen, options))
      .then(res => resetTask.then(() => res))
  }
  uiWorkspace.openWorkspace = wrappedOpenWorkspace
  uiWorkspace.__bizsimViewerGuard = guardState
  return () => {
    untrack()
    if (uiWorkspace.__bizsimViewerGuard !== guardState) return
    guardState.active = false
    guardState.ctx = null
    if (!hadOwn) {
      delete uiWorkspace.openWorkspace
      delete uiWorkspace.__bizsimViewerGuard
    } else if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
      uiWorkspace.openWorkspace = originalOpenWorkspace
      delete uiWorkspace.__bizsimViewerGuard
    }
  }
}

export function installViewerReuseGuard(ctx: ClientPluginContext): () => void {
  const direct = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace) as GuardedUiWorkspace | undefined
  if (direct && typeof direct.openWorkspace === 'function') {
    return wrapUiWorkspace(ctx, direct)
  }
  if (typeof ctx.inject !== 'function') return () => {}
  let restore: (() => void) | null = null
  ctx.inject(['uiWorkspace'], (scope) => {
    const target = (typeof scope.get === 'function' ? scope.get('uiWorkspace') : scope.uiWorkspace) as GuardedUiWorkspace | undefined
    if (!target || typeof target.openWorkspace !== 'function') return
    if (typeof scope.effect === 'function') {
      scope.effect(() => wrapUiWorkspace(ctx, target), 'bizsim: viewer reuse guard')
    } else {
      restore = wrapUiWorkspace(ctx, target)
    }
  })
  return () => {
    if (typeof restore === 'function') restore()
    restore = null
  }
}

export function installReadOnlyViewerComposerLock(ctx: Partial<ClientPluginContext>, t: Translator): () => void {
  const bindBlocks = (scope: Partial<ClientPluginContext> | null | undefined): () => void => {
    const conv = (scope && (typeof scope.get === 'function' ? scope.get('conversation') : scope.conversation)) as ClientPluginContext['conversation']
    const blocks = conv?.blocks
    if (!blocks || typeof blocks.set !== 'function') return () => {}
    const sessions = ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined)
    const list = sessions?.list
    const blockedByUs = new Set<string>()
    const sync = (): void => {
      const snap = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null
      const byId = snap?.byId ?? {}
      const ids = isArrayOf(snap?.ids) ? snap.ids : Object.keys(byId)
      const shouldBlock: Record<string, boolean> = {}
      for (const id of ids) {
        const summary = byId[id]
        if (!summary || summary.blank !== true || summary.archived) continue
        const mode = deriveSessionMode({ session: summary, isViewed: Boolean(viewSessions.get(id)), isResumed: resumedSessions.has(id) })
        if (sessionCapabilities(mode).lockComposer) {
          shouldBlock[id] = true
        }
      }
      for (const id of blockedByUs) {
        if (!shouldBlock[id]) {
          blockedByUs.delete(id)
          blocks.set(id, undefined)
        }
      }
      for (const id of Object.keys(shouldBlock)) {
        blockedByUs.add(id)
        blocks.set(id, { reason: tr(t, 'viewer.composerBlocked') })
      }
    }
    sync()
    const locale = ctx.locale
    const unsub = list && typeof list.subscribe === 'function' ? list.subscribe(sync) : null
    const unsubLocale = locale && typeof locale.subscribe === 'function' ? locale.subscribe(sync) : null
    composerBlockSyncers.push(sync)
    return () => {
      const idx = composerBlockSyncers.indexOf(sync)
      if (idx >= 0) composerBlockSyncers.splice(idx, 1)
      if (typeof unsub === 'function') unsub()
      if (typeof unsubLocale === 'function') unsubLocale()
      for (const id of blockedByUs) {
        blocks.set(id, undefined)
      }
      blockedByUs.clear()
    }
  }
  const direct = (typeof ctx.get === 'function' ? ctx.get('conversation') : ctx.conversation) as ClientPluginContext['conversation']
  if (direct?.blocks && typeof direct.blocks.set === 'function') {
    return bindBlocks(ctx)
  }
  if (typeof ctx.inject !== 'function') return () => {}
  let disposeInner: (() => void) | null = null
  ctx.inject(['conversation'], (scope) => {
    if (typeof scope.effect === 'function') {
      scope.effect(() => bindBlocks(scope), 'bizsim: viewer composer lock')
    } else {
      disposeInner = bindBlocks(scope)
    }
  })
  return () => {
    if (typeof disposeInner === 'function') disposeInner()
    disposeInner = null
  }
}

/**
 * Put the resume draft into the real DSH composer. `conversation.input` is the
 * per-session input registry (a SessionInputResolver): the draft is addressed
 * by the retained Session binding, not by a ctx service.
 */
function requestResumeDraft(
  ctx: ClientPluginContext | null | undefined,
  sessions: ClientPluginContext['sessions'] | null,
  sessionId: string,
  draft: string,
): void {
  if (!sessions || typeof sessions.binding !== 'function') return
  // `conversation` is not in the plugin's `inject` list: the strict Cordis
  // context throws on a direct property read, so go through `ctx.get` first
  // (same order as the composer lock above).
  const conversation = ctx && (typeof ctx.get === 'function'
    ? (ctx.get('conversation') as ClientPluginContext['conversation'])
    : ctx.conversation)
  const input = conversation?.input
  if (!input || typeof input.requestDraftInitialization !== 'function') return
  const binding = sessions.binding(sessionId)
  if (!binding) return
  input.requestDraftInitialization(binding, { prompt: draft, whenDraftExists: 'replace' })
}

export function resumePendingCaseInChat(
  ctx: ClientPluginContext | null | undefined,
  runPath: string | null | undefined,
  hitl: { type?: string; question?: string } | null | undefined,
  t?: Translator,
): Promise<unknown> {
  const translate: Translator = typeof t === 'function' ? t : k => k
  const workspaces = ctx && (ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined))
  const listed = workspaces?.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null
  const items = asList(listed?.items)
  const wsMatch = items.find(item => typeof runPath === 'string' && matchesWorkspacePath(runPath, item.path))
    ?? resolveTargetWorkspace(ctx).workspace
  const wsId = wsMatch?.workspaceId ?? wsMatch?.id
  if (!wsId) return Promise.reject(new Error(tr(translate, 'cases.noService')))
  const slug = typeof runPath === 'string' ? (runPath.split('/').filter(Boolean).pop() ?? runPath) : 'case'
  const hitlType = hitl?.type || 'human_review'
  const hitlLabel = tr(translate, `hitl.${hitlType}`, hitlType)
  const question = hitl?.question ? hitl.question.trim() : ''
  let draft = fill(tr(translate, 'viewer.resumePendingDraft'), {
    caseName: slug,
    runPath: runPath || slug,
    hitlType: hitlLabel,
    question,
  })
  if (!question) draft = draft.replace(/[:\uFF1A]\s*$/, '')
  const uiWorkspace = ctx && (typeof ctx.get === 'function' ? (ctx.get('uiWorkspace') as ClientPluginContext['uiWorkspace']) : ctx.uiWorkspace)
  const sessions = ctx && (ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined))
  if (sessions && typeof sessions.create === 'function' && uiWorkspace && typeof uiWorkspace.openSession === 'function') {
    const createSession = sessions.create.bind(sessions)
    const openSession = uiWorkspace.openSession.bind(uiWorkspace)
    return Promise.resolve()
      .then(() => createSession({ workspaceId: wsId, agentPreset: 'lead' }))
      .then((sessionId) => {
        if (typeof sessionId !== 'string' || !sessionId) {
          throw new Error(tr(translate, 'cases.noService'))
        }
        return (runPath
          ? postSessionEnter({ sessionId, run: runPath, mode: 'bind', takeover: true })
            .then((res) => {
              if (!res.ok) {
                return res.json()
                  .catch(() => null)
                  .then((errBody: unknown) => {
                    let msg = `HTTP ${res.status}`
                    if (errBody !== null) {
                      try {
                        msg = decodeErrorEnvelope(errBody).error || msg
                      } catch {
                        msg = `HTTP ${res.status}`
                      }
                    }
                    throw new Error(msg)
                  })
              }
              return sessionId
            })
            .catch((error: unknown) => (
              syncRetiredSessions(workspaces, [sessionId]).then(() => { throw error })
            ))
          : Promise.resolve(sessionId))
          .then((sid) => {
            markResumedSession(sid, true)
            openSession(sid)
            requestResumeDraft(ctx, sessions, sid, draft)
            return sid
          })
      })
  }
  if (uiWorkspace && typeof uiWorkspace.startSession === 'function') {
    return Promise.resolve(uiWorkspace.startSession(wsId, {
      agentPreset: 'lead',
      prompt: draft,
      whenDraftExists: 'replace',
    }))
  }
  if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
    return Promise.resolve(uiWorkspace.openWorkspace(wsId, (sid) => {
      requestResumeDraft(ctx, sessions, sid, draft)
    }, { agentPreset: 'lead' }))
  }
  return Promise.reject(new Error(tr(translate, 'cases.noService')))
}
