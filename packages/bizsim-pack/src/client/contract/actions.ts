import { isLinkedSessionLive } from './cases.ts'
import { openCaseDocument } from './dsh-primitives.tsx'
import { pickDirectoryFromHost } from './format.ts'
import { hasAutoOpenedSession, onStoreReset, refreshAllProjections, tryAutoOpenCockpitTab } from './store.ts'
import { asList, type ClientPluginContext, type SessionsService, type SidebarRightService, type WorkspaceItem, type WorkspacesSnapshot } from './types.ts'
import {
  getViewSessionsMap,
  installReadOnlyViewerComposerLock,
  installViewerReuseGuard,
  markViewSession,
  notifyComposerBlockSyncers,
  postSessionEnter,
  resolveTargetWorkspace,
  resumePendingCaseInChat,
  retireWorkspaceViewers,
  syncRetiredSessions,
} from './viewer-lock.ts'
import { blankWorkspaceMembers, currentTabViewer, setTabActiveViewer } from './viewer-tabs.ts'
import { decodeAcceptPack, decodeCreatedCase, decodeErrorEnvelope, decodeSessionEnterResponse, decodeWorkspaceActivation } from './wire.ts'

export {
  installReadOnlyViewerComposerLock,
  installViewerReuseGuard,
  resolveTargetWorkspace,
  resumePendingCaseInChat,
  retireWorkspaceViewers,
}

export interface OpenCaseOptions {
  view?: boolean | undefined
  sessionId?: string | undefined
  workspacePath?: string | undefined
  openDoc?: string | undefined
}

let openGeneration = 0
const activeAutoOpenCleanups: (() => void)[] = []
const pendingAutoOpenBySidebar = new WeakMap<object, () => void>()

onStoreReset(() => {
  openGeneration += 1
  activeAutoOpenCleanups.splice(0).forEach((fn) => { fn() })
})

function readHttpError(response: Response): Promise<never> {
  return response.json().catch(() => null).then((body: unknown) => {
    let message: string | undefined
    if (body !== null) {
      try {
        message = decodeErrorEnvelope(body).error
      } catch {
        message = undefined
      }
    }
    throw new Error(message || `HTTP ${response.status}`)
  })
}

function liveLinkedSessionId(
  sessions: SessionsService | undefined,
  listed: WorkspacesSnapshot | null,
  options?: OpenCaseOptions | null,
): string {
  const linkedId = options?.view && typeof options.sessionId === 'string' ? options.sessionId : ''
  if (!linkedId || !sessions?.list || typeof sessions.list.getSnapshot !== 'function') return ''
  return isLinkedSessionLive(sessions.list.getSnapshot(), listed, linkedId) ? linkedId : ''
}

const AUTO_OPEN_DELAYS_MS = [20, 50, 100, 200, 400, 800]

function triggerAutoOpenWhenMounted(
  sidebarRight: SidebarRightService | undefined,
  sessionId: string,
  runPath: string,
  openDoc?: string,
): void {
  if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return
  const previous = pendingAutoOpenBySidebar.get(sidebarRight)
  if (typeof previous === 'function') previous()
  if (hasAutoOpenedSession(sessionId) && !openDoc) return
  const mounted = sidebarRight.mounted
  const st: {
    dispose: (() => void) | null
    timer: ReturnType<typeof setTimeout> | null
    attemptIndex: number
    cleaned: boolean
  } = { dispose: null, timer: null, attemptIndex: 0, cleaned: false }
  const cleanup = (): void => {
    if (st.cleaned) return
    st.cleaned = true
    const idx = activeAutoOpenCleanups.indexOf(cleanup)
    if (idx >= 0) activeAutoOpenCleanups.splice(idx, 1)
    if (pendingAutoOpenBySidebar.get(sidebarRight) === cleanup) pendingAutoOpenBySidebar.delete(sidebarRight)
    if (typeof st.dispose === 'function') { st.dispose(); st.dispose = null }
    if (st.timer !== null) { clearTimeout(st.timer); st.timer = null }
  }
  activeAutoOpenCleanups.push(cleanup)
  pendingAutoOpenBySidebar.set(sidebarRight, cleanup)
  const isMountedForSession = (): boolean => (
    !mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId
  )
  const attempt = (): void => {
    if (st.cleaned) return
    if (!isMountedForSession()) {
      if (st.timer !== null) { clearTimeout(st.timer); st.timer = null }
      return
    }
    const tabOk = hasAutoOpenedSession(sessionId) || tryAutoOpenCockpitTab(sidebarRight, sessionId)
    const docOk = !openDoc || (tabOk && openCaseDocument(sidebarRight, sessionId, runPath, openDoc, {
      quietUnmounted: st.attemptIndex < AUTO_OPEN_DELAYS_MS.length,
    }))
    if (tabOk && docOk) { cleanup(); return }
    if (st.timer === null && st.attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === 'function') {
      const delay = AUTO_OPEN_DELAYS_MS[st.attemptIndex]
      st.attemptIndex += 1
      st.timer = setTimeout(() => { st.timer = null; attempt() }, delay)
    } else if (st.timer === null && st.attemptIndex >= AUTO_OPEN_DELAYS_MS.length) {
      cleanup()
    }
  }
  if (mounted && typeof mounted.subscribe === 'function') {
    st.dispose = mounted.subscribe(() => { if (!st.cleaned && isMountedForSession()) attempt() })
    if (st.cleaned && typeof st.dispose === 'function') { st.dispose(); st.dispose = null }
  }
  attempt()
}

function activateCaseSession(
  ctx: ClientPluginContext,
  sessionId: string,
  runPath?: string | null,
  options?: OpenCaseOptions | null,
): string {
  const uiWorkspace = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace) as ClientPluginContext['uiWorkspace']
  if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
    throw new Error('uiWorkspace.openSession is unavailable')
  }
  setTabActiveViewer(sessionId)
  uiWorkspace.openSession(sessionId)
  const sidebarRight = ctx.sidebarRight as SidebarRightService | undefined
    ?? (typeof ctx.get === 'function' ? (ctx.get('sidebarRight') as SidebarRightService | undefined) : undefined)
  if (runPath) {
    triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, options?.openDoc)
  }
  return sessionId
}

function resolveCaseWorkspaceId(
  workspaceId: string | null | undefined,
  match: WorkspaceItem | null,
  listed: WorkspacesSnapshot | null,
  workspacePath?: string,
): string {
  if (typeof workspaceId === 'string' && workspaceId.trim() !== '') return workspaceId
  if (match && (match.workspaceId || match.id)) return match.workspaceId || match.id || ''
  const items = asList(listed?.items)
  if (workspacePath && items.length > 0) {
    const byPath = items.find(item => item.path === workspacePath)
    if (byPath && (byPath.workspaceId || byPath.id)) return byPath.workspaceId || byPath.id || ''
  }
  return ''
}

export function openCase(
  ctx: ClientPluginContext,
  workspaceId: string | null | undefined,
  runPath?: string | null,
  options?: OpenCaseOptions | null,
): Promise<string | { superseded: true }> {
  const myGen = ++openGeneration
  const sessions = ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as SessionsService | undefined) : undefined)
  const mode = options?.view ? 'view' : 'bind'
  const workspaces = ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined)
  const listed = workspaces?.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null
  const linkedId = liveLinkedSessionId(sessions, listed, options)
  if (linkedId) {
    return Promise.resolve().then(() => {
      if (myGen !== openGeneration) return { superseded: true as const }
      return activateCaseSession(ctx, linkedId, runPath, options)
    })
  }
  if (!sessions || typeof sessions.create !== 'function') {
    return Promise.reject(new Error('sessions.create is unavailable'))
  }
  const match = asList(listed?.items).find(item => item.workspaceId === workspaceId) ?? null
  const workspacePath = options?.workspacePath || match?.path || undefined
  const resolvedWorkspaceId = resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath)
  const request = resolvedWorkspaceId
    ? { workspaceId: resolvedWorkspaceId, agentPreset: 'lead' }
    : (workspacePath ? { cwd: workspacePath, agentPreset: 'lead' } : { agentPreset: 'lead' })
  const createSession = sessions.create.bind(sessions)
  let createdSessionId: string | null = null
  const archiveAbandonedSession = (sid: string | null): Promise<void> => {
    if (!sid) return Promise.resolve()
    return syncRetiredSessions(workspaces, [sid])
  }
  return Promise.resolve()
    .then(() => createSession(request))
    .then((sessionId): Promise<string | null> | string => {
      createdSessionId = sessionId
      if (myGen !== openGeneration) {
        return archiveAbandonedSession(sessionId).then(() => null)
      }
      if (!runPath) return sessionId
      const body: Record<string, unknown> = { sessionId, run: runPath, mode }
      if (mode === 'view') {
        const selection = blankWorkspaceMembers(
          sessions,
          listed,
          match,
          workspacePath,
          sessionId,
          runPath,
          false,
          getViewSessionsMap(),
          currentTabViewer(),
        )
        body.candidates = selection.candidates
        if (selection.activeSessions.length > 0) body.activeSessions = selection.activeSessions
      }
      return postSessionEnter(body).then((response) => {
        if (!response.ok) {
          return archiveAbandonedSession(sessionId).then(() => readHttpError(response))
        }
        if (mode === 'view') {
          markViewSession(sessionId, true)
          notifyComposerBlockSyncers()
        }
        return response.json().catch(() => null).then((parsed: unknown) => {
          let retired: readonly string[] | undefined
          if (parsed !== null) {
            try {
              retired = decodeSessionEnterResponse(parsed).retired
            } catch {
              retired = undefined
            }
          }
          return syncRetiredSessions(workspaces, retired).then(() => sessionId)
        })
      }, (error: unknown) => archiveAbandonedSession(sessionId).then(() => { throw error }))
    })
    .then((sessionId) => {
      if (!sessionId || myGen !== openGeneration) {
        if (createdSessionId && sessionId === createdSessionId && myGen !== openGeneration) {
          markViewSession(createdSessionId, false)
          return archiveAbandonedSession(createdSessionId).then(() => ({ superseded: true as const }))
        }
        return { superseded: true as const }
      }
      return activateCaseSession(ctx, sessionId, runPath, options)
    })
}

export function chooseProject(ctx: ClientPluginContext): Promise<string | null> {
  const workspaces = ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined)
  return pickDirectoryFromHost(ctx).then((picked) => {
    if (!picked) return null
    if (!workspaces || typeof workspaces.create !== 'function') {
      throw new Error('workspaces.create is unavailable')
    }
    return Promise.resolve(workspaces.create({ path: picked })).then((workspace) => {
      const id = workspace.workspaceId || workspace.id
      if (!id) throw new Error('workspace id is unavailable')
      return picked
    })
  })
}

export function acceptCasePack(runPath: string): Promise<Record<string, unknown>> {
  if (typeof runPath !== 'string' || runPath.trim() === '') {
    return Promise.reject(new Error('runPath is required'))
  }
  if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'))
  return fetch('bizsim/case/accept-pack', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ run: runPath }),
    cache: 'no-store',
  }).then(async (response): Promise<Record<string, unknown>> => {
    if (!response.ok) return readHttpError(response)
    const body = decodeAcceptPack(await response.json())
    refreshAllProjections()
    return body
  })
}

export function activateDefaultBsimWorkspace(ctx: ClientPluginContext): Promise<{ workspaceId?: string; id?: string }> {
  if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'))
  return fetch('bizsim/workspace/default', { method: 'POST', cache: 'no-store' })
    .then(async response => (response.ok ? decodeWorkspaceActivation(await response.json()) : readHttpError(response)))
    .then((result) => {
      const workspaceId = result.workspaceId || result.id
      if (!workspaceId) throw new Error('workspace id is unavailable')
      const uiWorkspace = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace) as ClientPluginContext['uiWorkspace']
      if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
        return Promise.resolve(uiWorkspace.openWorkspace(workspaceId, undefined, { agentPreset: 'lead' })).then(() => result)
      }
      const sessions = ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as SessionsService | undefined) : undefined)
      if (sessions && typeof sessions.create === 'function') {
        return Promise.resolve(sessions.create({ workspaceId, agentPreset: 'lead' })).then((sessionId) => {
          if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(sessionId)
          return result
        })
      }
      return result
    })
}

export function createNewCase(
  ctx: ClientPluginContext,
  input: { workspace: string; [key: string]: unknown },
): Promise<Record<string, unknown> & { sessionId: string }> {
  if (typeof input.workspace !== 'string' || input.workspace.trim() === '') {
    return Promise.reject(new Error('a project workspace is required before creating a run'))
  }
  return fetch('bizsim/cases/new', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    cache: 'no-store',
  }).then(async (response): Promise<{ casePath?: string; [key: string]: unknown }> => {
    if (!response.ok) return readHttpError(response)
    return decodeCreatedCase(await response.json())
  }).then((created) => {
    const workspaces = ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined)
    const sessions = ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as SessionsService | undefined) : undefined)
    if (!workspaces || typeof workspaces.create !== 'function') {
      throw new Error('workspaces.create is unavailable')
    }
    if (!sessions || typeof sessions.create !== 'function') {
      throw new Error('sessions.create is unavailable')
    }
    const createWs = workspaces.create.bind(workspaces)
    const createSess = sessions.create.bind(sessions)
    return Promise.resolve(createWs({ path: input.workspace })).then((workspace) => {
      const workspaceId = workspace.workspaceId || workspace.id
      if (!workspaceId) throw new Error('workspace id is unavailable')
      return Promise.resolve(createSess({ workspaceId, agentPreset: 'lead' })).then(sessionId => (
        fetch('bizsim/session/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, run: created.casePath }),
          cache: 'no-store',
        }).then((response) => {
          if (!response.ok) return readHttpError(response)
          const uiWorkspace = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace) as ClientPluginContext['uiWorkspace']
          if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
            throw new Error('uiWorkspace.openSession is unavailable')
          }
          uiWorkspace.openSession(sessionId)
          return { ...created, sessionId }
        })
      ))
    })
  })
}
