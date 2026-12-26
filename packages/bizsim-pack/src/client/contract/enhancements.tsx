import type { ReactElement } from 'react'
import { BizSimMark } from './brand.tsx'
import { CASES_ID, KIND, NS } from './constants.ts'
import { reportClientWarn } from './diagnostics.ts'
import { openCockpitTab } from './format.ts'
import { isDshDefaultWorkspacePath, setOptionalRemote, type RemoteAgentPresetsLike } from './intake-actions.tsx'
import { saveSettingsDraft, settingsEntry, subscribeSettings, syncSettingsLocale, updateSettings } from './settings.ts'
import {
  onStoreData,
  onStoreSubscribe,
  refreshAllProjections,
  refreshProjection,
  setConnectionConnected,
  setSessionUserQuestions,
  store,
} from './store.ts'
import { tr } from './style.ts'
import type {
  ClientPluginContext,
  HeroOptionsComponent,
  LocaleGetter,
  LocaleSubscriber,
  Translator,
  UserQuestionLiveState,
  WorkspacesService,
} from './types.ts'

interface CommandUiService {
  register: (cmd: Record<string, unknown>) => (() => void) | undefined
}

interface ShortcutsService {
  register: (shortcut: Record<string, unknown>) => (() => void) | undefined
}

interface WorkspaceFilesStreamItem {
  value?: { kind?: string } | undefined
  accept?: (() => void) | undefined
}

interface WorkspaceFilesRemote {
  $stream?: ((opts: {
    name: string
    open: (lifetime: unknown) => AsyncIterable<WorkspaceFilesStreamItem>
    ended: () => Error
  }) => AsyncIterable<WorkspaceFilesStreamItem> & { dispose?: () => void }) | undefined
  workspaceFiles?: {
    changes?: ((sid: string, targetPath: string, lifetime: unknown) => AsyncIterable<WorkspaceFilesStreamItem>) | undefined
  } | undefined
}

function BizSimCommandIcon(props: { size?: number | undefined }): ReactElement {
  return <BizSimMark size={props.size ?? 14} />
}

function warnOptional(scope: string, err: unknown): void {
  reportClientWarn(`optional ${scope} unavailable`, err)
}

function readService(scope: ClientPluginContext | null | undefined, name: string): unknown {
  if (!scope) return null
  if (typeof scope.get === 'function') return scope.get(name) ?? null
  if (name in scope) {
    const val: unknown = Reflect.get(scope, name)
    return val ?? null
  }
  return null
}

function sessionCwdOf(ctx: ClientPluginContext | null | undefined, sessionId?: string | null): string | undefined {
  const sessions = ctx?.sessions
  const list = sessions?.list && typeof sessions.list.getSnapshot === 'function'
    ? sessions.list.getSnapshot()
    : null
  const rec = list?.byId && sessionId ? list.byId[sessionId] : null
  return rec?.cwd
}

function registerCommands(ctx: ClientPluginContext, commandUi: CommandUiService, t: Translator): () => void {
  const regBizSim = commandUi.register({
    name: 'bizsim',
    label: () => tr(t, 'tab.title'),
    description: () => tr(t, 'cmd.bizsimDesc'),
    icon: BizSimCommandIcon,
    available: (session?: { sessionId?: string; cwd?: string }) => Boolean(session && (session.sessionId || session.cwd)),
    ui: {
      kind: 'popupSelect',
      options: () => Promise.resolve([
        { id: 'brief', label: tr(t, 'hub.brief') },
        { id: 'process', label: tr(t, 'process.title') },
        { id: 'settings', label: tr(t, 'settings.title') },
        { id: 'cases', label: tr(t, 'cases.title') },
      ]),
      onSelect: (option?: { id?: string }) => {
        if (option?.id === 'cases') {
          const layout = readService(ctx, 'layout') as { selectPanel?: (id: string) => void } | null
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(CASES_ID)
          return undefined
        }
        const section = option?.id || 'brief'
        openCockpitTab(ctx.sidebarRight, section)
        return undefined
      },
    },
  })
  const regPace = commandUi.register({
    name: 'pace',
    label: () => tr(t, 'settings.pace'),
    description: () => tr(t, 'cmd.paceDesc'),
    icon: BizSimCommandIcon,
    available: (session?: { sessionId?: string; cwd?: string }) => Boolean(
      session && (session.cwd || sessionCwdOf(ctx, session.sessionId)),
    ),
    ui: {
      kind: 'popupSelect',
      options: () => Promise.resolve(['auto', 'fast', 'medium', 'slow'].map(id => ({
        id,
        label: tr(t, `settings.pace.${id}`),
      }))),
      onSelect: (option: { id: string }, session?: { sessionId?: string; cwd?: string }) => {
        const sid = session?.sessionId
        const cwd = session?.cwd || sessionCwdOf(ctx, sid)
        if (!cwd) throw new Error(tr(t, 'settings.noWorkspace'))
        if (isDshDefaultWorkspacePath(cwd)) throw new Error(tr(t, 'settings.dshDefaultWorkspace'))
        const rec = settingsEntry(cwd)
        const loaded = rec ? (rec.persisted ?? rec.settings) : null
        const patch = { pace: option.id, pace_text: '' }
        const base = loaded ? { ...loaded } : null
        const next = base ? { ...base, ...patch } : patch
        if (base) updateSettings(cwd, next)
        return Promise.resolve(saveSettingsDraft(cwd, next, base ? patch : null)).then((saved) => {
          if (!saved) {
            const latest = settingsEntry(cwd)
            throw new Error(latest?.saveError || tr(t, 'settings.saveFailed', 'save failed'))
          }
          return saved
        })
      },
    },
  })
  return () => {
    if (typeof regBizSim === 'function') regBizSim()
    if (typeof regPace === 'function') regPace()
  }
}

function desiredWatchTargets(entry: (typeof store)[string] | undefined, dir?: string): string[] {
  const runPath = entry?.data?.run?.path ? entry.data.run.path.trim() : ''
  if (!runPath) return dir ? [dir] : []
  return [
    runPath,
    `${runPath}/state.json`,
    `${runPath}/assessment`,
    `${runPath}/basis`,
    `${runPath}/scenarios`,
    `${runPath}/deliverables`,
    `${runPath}/panel`,
    `${runPath}/decisions`,
    `${runPath}/human`,
    `${runPath}/research`,
    `${runPath}/logs`,
    `${runPath}/pev`,
    `${runPath}/candidates`,
  ]
}

function watchWorkspaceFiles(
  ctx: ClientPluginContext,
  scope: ClientPluginContext,
  remote: WorkspaceFilesRemote | null | undefined,
  workspaceFiles: WorkspaceFilesRemote['workspaceFiles'] | null | undefined,
): (() => void) | undefined {
  const wf = workspaceFiles ?? remote?.workspaceFiles
  if (!remote || typeof remote.$stream !== 'function' || !wf || typeof wf.changes !== 'function') {
    return undefined
  }
  const createStream = remote.$stream.bind(remote)
  const watchChanges = wf.changes.bind(wf)
  const streamsByKey = new Map<string, Map<string, AsyncIterable<WorkspaceFilesStreamItem> & { dispose?: () => void }>>()
  const openWatch = (key: string, sid: string, targetPath: string): void => {
    let map = streamsByKey.get(key)
    if (!map) {
      map = new Map()
      streamsByKey.set(key, map)
    }
    if (map.has(targetPath)) return
    try {
      const stream = createStream({
        name: `bizsim:${targetPath}`,
        open: lifetime => watchChanges(sid, targetPath, lifetime),
        ended: () => new Error('bizsim watch ended'),
      })
      map.set(targetPath, stream)
      void Promise.resolve().then(async () => {
        for await (const item of stream) {
          if (streamsByKey.get(key)?.get(targetPath) !== stream) break
          if (item.value?.kind === 'ready' && typeof item.accept === 'function') item.accept()
          if (item.value?.kind === 'change') {
            refreshProjection(key)
            attach(key)
          }
        }
      }).catch((err: unknown) => { warnOptional('workspaceFiles stream', err) })
    } catch (err: unknown) {
      warnOptional('workspaceFiles watch', err)
    }
  }
  const attach = (key: string): void => {
    if (!key || !/^session:/.test(key)) return
    const sid = key.slice('session:'.length)
    const dir = sessionCwdOf(ctx, sid) ?? sessionCwdOf(scope, sid)
    const targets = desiredWatchTargets(store[key], dir)
    const map = streamsByKey.get(key)
    if (map) {
      for (const [existing, old] of map) {
        if (!targets.includes(existing)) {
          map.delete(existing)
          if (typeof old.dispose === 'function') old.dispose()
        }
      }
    }
    targets.forEach((targetPath) => { openWatch(key, sid, targetPath) })
  }
  const detach = (key: string): void => {
    const map = streamsByKey.get(key)
    if (!map) return
    streamsByKey.delete(key)
    for (const s of map.values()) {
      if (typeof s.dispose === 'function') s.dispose()
    }
  }
  for (const key of Object.keys(store)) {
    const current = store[key]
    if (current && (current.started || current.listeners.length > 0)) attach(key)
  }
  const unsubStore = onStoreSubscribe((key, active) => {
    if (active) attach(key)
    else detach(key)
  })
  const unsubData = onStoreData((key) => {
    const current = store[key]
    if (current && (current.started || current.listeners.length > 0)) attach(key)
  })
  return () => {
    unsubStore()
    unsubData()
    for (const key of [...streamsByKey.keys()]) detach(key)
  }
}

export function installHeadlessLocaleSync(ctx: ClientPluginContext, localeId?: () => string): () => void {
  const activeUnsubs = new Map<string, () => void>()
  const disposers: (() => void)[] = []
  const readLocale = (): string => {
    try { return typeof localeId === 'function' ? localeId() : 'zh' } catch { return 'zh' }
  }
  const syncAll = (): void => {
    const nextLocale = readLocale()
    const seen = new Set<string>()
    const addWs = (ws?: string): void => {
      if (typeof ws === 'string' && ws && !isDshDefaultWorkspacePath(ws)) seen.add(ws)
    }
    try {
      const sessSnap = ctx.sessions?.list && typeof ctx.sessions.list.getSnapshot === 'function'
        ? ctx.sessions.list.getSnapshot()
        : null
      const byId = sessSnap?.byId ?? {}
      for (const s of Object.values(byId)) addWs(s?.cwd)
    } catch (err: unknown) { warnOptional('headless locale sessions', err) }
    try {
      const wsService = readService(ctx, 'workspaces') as WorkspacesService | null
      const wsSnap = wsService?.list && typeof wsService.list.getSnapshot === 'function'
        ? wsService.list.getSnapshot()
        : null
      for (const item of wsSnap?.items ?? []) addWs(item.path)
    } catch (err: unknown) { warnOptional('headless locale workspaces', err) }
    for (const [ws, unsub] of activeUnsubs) {
      if (!seen.has(ws)) {
        unsub()
        activeUnsubs.delete(ws)
      }
    }
    for (const ws of seen) {
      if (!activeUnsubs.has(ws)) {
        activeUnsubs.set(ws, subscribeSettings(ws, (snap) => {
          if (!snap.loading) syncSettingsLocale(ws, readLocale())
        }))
      }
      syncSettingsLocale(ws, nextLocale)
    }
  }
  try {
    if (typeof ctx.locale.subscribe === 'function') {
      disposers.push(ctx.locale.subscribe(syncAll))
    }
  } catch (err: unknown) { warnOptional('headless locale subscribe', err) }
  return () => {
    disposers.forEach((fn) => { fn() })
    for (const unsub of activeUnsubs.values()) unsub()
    activeUnsubs.clear()
  }
}

export interface EnhancementsOptions {
  HeroOptionsEntry?: HeroOptionsComponent | undefined
  workspaces?: WorkspacesService | undefined
  localeId?: LocaleGetter | undefined
  localeSubscribe?: LocaleSubscriber | undefined
  resolveRemote?: (() => RemoteAgentPresetsLike | undefined) | undefined
  openCasesHub?: (() => void) | undefined
  openGuide?: (() => boolean) | undefined
}

export function mountEnhancements(ctx: ClientPluginContext, t: Translator, opts?: EnhancementsOptions): void {
  const o = opts ?? {}
  const HeroOptionsEntry = o.HeroOptionsEntry
  if (HeroOptionsEntry && typeof ctx.slots.inject === 'function' && typeof ctx.slots.register === 'function') {
    ctx.effect(() => ctx.slots.inject('conversation.hero.options', () => ctx.slots.register(
      { name: 'conversation.hero.options', id: 'bizsim-hero-options', order: 10, locale: NS },
      (props: Record<string, unknown>) => (
        <HeroOptionsEntry
          {...props}
          t={t}
          workspaces={o.workspaces ?? (readService(ctx, 'workspaces') as WorkspacesService | null) ?? undefined}
          locale={o.localeId}
          localeSubscribe={o.localeSubscribe}
          resolveRemote={o.resolveRemote}
          onOpenCases={o.openCasesHub}
          onOpenGuide={o.openGuide}
          onOpenSettings={() => { openCockpitTab(ctx.sidebarRight, 'settings') }}
        />
      ),
    )), 'bizsim: hero options')
  }
  if (typeof ctx.on === 'function') {
    const onFn = ctx.on.bind(ctx)
    ctx.effect(() => onFn('connection/reset', () => { refreshAllProjections() }), 'bizsim: connection reset sync')
  }
  if (typeof ctx.inject !== 'function') return

  try {
    ctx.inject(['commandUi'], (scope) => {
      const commandUi = readService(scope, 'commandUi') as CommandUiService | null
      if (!commandUi || typeof commandUi.register !== 'function') return
      scope.effect(() => registerCommands(ctx, commandUi, t), 'bizsim: commands')
    })
  } catch (err: unknown) {
    warnOptional('commandUi', err)
  }

  try {
    ctx.inject(['shortcuts'], (scope) => {
      const shortcuts = readService(scope, 'shortcuts') as ShortcutsService | null
      if (!shortcuts || typeof shortcuts.register !== 'function') return
      scope.effect(() => shortcuts.register({
        id: 'bizsim.cockpit.open',
        label: () => tr(t, 'tab.title'),
        aliases: ['bizsim', 'cockpit', 'brief'],
        defaults: {
          'desktop:macos': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
          'desktop:windows': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
          'desktop:linux': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
          'web:macos': { code: 'KeyJ', modifiers: ['primary', 'alt', 'shift'] },
          'web:windows': { code: 'KeyJ', modifiers: ['primary', 'alt', 'shift'] },
        },
        regions: ['page', 'editable', 'terminal'],
        modals: [],
        resolve: (input?: { target?: unknown }) => {
          if (typeof ctx.sidebarRight.commandTarget === 'function' && typeof ctx.sidebarRight.openTabFromTarget === 'function') {
            const target = ctx.sidebarRight.commandTarget(input?.target)
            if (!target) return { status: 'blocked', reason: tr(t, 'brief.noWorkspace') }
            return { status: 'handled', run: () => { ctx.sidebarRight.openTabFromTarget?.(KIND, target) } }
          }
          if (ctx.sidebarRight.mounted && typeof ctx.sidebarRight.mounted.getSnapshot === 'function' && !ctx.sidebarRight.mounted.getSnapshot()) {
            return { status: 'blocked', reason: tr(t, 'brief.noWorkspace') }
          }
          return {
            status: 'handled',
            run: () => { openCockpitTab(ctx.sidebarRight, 'brief') },
          }
        },
      }), 'bizsim: shortcut')
    })
  } catch (err: unknown) {
    warnOptional('shortcuts', err)
  }

  try {
    ctx.inject(['remote'], (scope) => {
      if (typeof ctx.on !== 'function' && typeof scope.on === 'function') {
        const onFn = scope.on.bind(scope)
        scope.effect(() => onFn('connection/reset', () => { refreshAllProjections() }), 'bizsim: remote connection reset')
      }
    })
  } catch (err: unknown) {
    warnOptional('remote', err)
  }

  try {
    ctx.inject(['remote.agentPresets'], (scope) => {
      const agentPresets = readService(scope, 'remote.agentPresets') as RemoteAgentPresetsLike['agentPresets'] | null
      if (agentPresets && typeof agentPresets.list === 'function') {
        scope.effect(() => {
          setOptionalRemote({ agentPresets })
          return () => { setOptionalRemote(null) }
        }, 'bizsim: quickstart remote')
      }
    })
  } catch (err: unknown) {
    warnOptional('remote.agentPresets', err)
  }

  try {
    ctx.inject(['connection'], (scope) => {
      const conn = readService(scope, 'connection') as {
        state?: {
          getSnapshot?: () => string | undefined
          subscribe?: (fn: () => void) => () => void
        }
      } | null
      if (conn?.state && typeof conn.state.getSnapshot === 'function') {
        const syncConn = (): void => { setConnectionConnected(conn.state?.getSnapshot?.() !== 'disconnected') }
        syncConn()
        if (typeof conn.state.subscribe === 'function') {
          scope.effect(() => conn.state?.subscribe?.(syncConn) ?? (() => {}), 'bizsim: connection state')
        }
      }
    })
  } catch (err: unknown) {
    warnOptional('connection', err)
  }

  try {
    ctx.inject(['sessions'], (scope) => {
      const sessions = (ctx.sessions ?? readService(scope, 'sessions')) as {
        list?: {
          getSnapshot?: () => {
            ids?: readonly string[]
            projectionsBySession?: Readonly<Record<string, {
              values?: { userQuestions?: UserQuestionLiveState | undefined }
            } | undefined>>
          } | null
          subscribe?: (fn: () => void) => () => void
        }
      } | null
      if (!sessions?.list || typeof sessions.list.subscribe !== 'function') return
      const syncQuestions = (): void => {
        const snap = sessions.list?.getSnapshot?.()
        for (const sid of snap?.ids ?? []) {
          const val = snap?.projectionsBySession?.[sid]?.values?.userQuestions
          setSessionUserQuestions(sid, val && typeof val === 'object' ? val : null)
        }
      }
      scope.effect(() => {
        syncQuestions()
        return sessions.list?.subscribe?.(syncQuestions) ?? (() => {})
      }, 'bizsim: userQuestions sync')
    })
  } catch (err: unknown) {
    warnOptional('sessions userQuestions', err)
  }

  try {
    ctx.inject(['remote', 'remote.workspaceFiles'], (scope) => {
      const remote = readService(scope, 'remote') as WorkspaceFilesRemote | null
      const workspaceFiles = readService(scope, 'remote.workspaceFiles') as WorkspaceFilesRemote['workspaceFiles'] | null
      if (remote) {
        scope.effect(() => watchWorkspaceFiles(ctx, scope, remote, workspaceFiles), 'bizsim: remote workspaceFiles')
      }
    })
  } catch (err: unknown) {
    warnOptional('remote.workspaceFiles', err)
  }
}
