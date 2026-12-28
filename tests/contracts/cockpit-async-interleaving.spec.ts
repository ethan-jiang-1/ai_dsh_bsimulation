import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { createGeneration, begin, isCurrent, bump } from '../../packages/bizsim-pack/src/client/contract/async-guard.ts'
import { entry, getCachedProjection, load, markAutoOpenedSession, resetStore, store, useCases, useProcess, useProjection } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { loadSettings, resetSettings, saveSettings, settingsEntry, subscribeSettings, syncSettingsLocale } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { Brief, type BriefProps } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { openCase } from '../../packages/bizsim-pack/src/client/contract/actions.ts'
import type { ClientPluginContext, WorkspacesService } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { QuickstartDock, resetQuickstartState } from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx'
import { setOptionalRemote, type RemoteAgentPresetsLike } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'

async function mountReal<P extends object>(Component: React.ComponentType<P>, props: P) {
  const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const render = async (nextProps: P = props): Promise<void> => {
    await React.act(async () => { root.render(React.createElement(Component, nextProps)) })
  }
  await render(props)
  return {
    container,
    render,
    unmount: async () => {
      await React.act(async () => { root.unmount() })
      container.remove()
      Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
    },
  }
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function deferred<T = Response>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function ok(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function requestUrl(input: string | URL | Request): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function flush(): Promise<void> {
  return new Promise((resolve) => { setImmediate(resolve) })
}

test('the async guard is one latest-wins/generation controller', () => {
  const generation = createGeneration()
  const seq = { value: 0 }
  const first = begin(seq, generation)
  assert.equal(isCurrent(seq, generation, first), true)
  const second = begin(seq, generation)
  assert.equal(isCurrent(seq, generation, first), false, 'a newer token invalidates an older one')
  assert.equal(isCurrent(seq, generation, second), true)
  bump(generation)
  assert.equal(isCurrent(seq, generation, second), false, 'a reset invalidates every in-flight token')
  const after = begin(seq, generation)
  assert.equal(isCurrent(seq, generation, after), true)
})

test('the projection store keeps the newest of two out-of-order responses', async () => {
  resetStore()
  const previous = globalThis.fetch
  const older = deferred()
  const newer = deferred()
  const calls = [older, newer]
  globalThis.fetch = (): Promise<Response> => calls.shift()!.promise
  load('session:x')
  load('session:x')
  newer.resolve(ok({ run: { id: 'new' } }))
  await flush()
  older.resolve(ok({ run: { id: 'old' } }))
  await flush()
  assert.equal(entry('session:x').data?.run?.id, 'new', 'an older response overwrote the newer one')
  globalThis.fetch = previous
})

test('useProjection keeps the last good data when a refresh fails', async () => {
  resetStore()
  let captured: ReturnType<typeof useProjection> | undefined
  function Component(): null {
    captured = useProjection('/ws')
    return null
  }
  const previous = globalThis.fetch
  globalThis.fetch = async (): Promise<Response> => ok({ run: { id: 'p1' } })
  const view = await mountReal(Component, {})
  try {
    await vi.waitFor(() => { assert.equal(captured?.data?.run?.id, 'p1') })
    globalThis.fetch = async (): Promise<Response> => ok({ error: 'boom', code: 'error' }, 500)
    await React.act(async () => { captured?.reload?.() })
    await vi.waitFor(() => { assert.equal(captured?.error, 'boom') })
    assert.equal(captured?.data?.run?.id, 'p1', 'a failed refresh blanked the projection')
  } finally {
    await view.unmount()
    globalThis.fetch = previous
  }
})

test('useProcess keeps the newest response and the last good data on a late failure', async () => {
  resetStore()
  let captured: ReturnType<typeof useProcess> | undefined
  const previous = globalThis.fetch
  const calls: Deferred<Response>[] = []
  globalThis.fetch = (): Promise<Response> => {
    const slot = deferred()
    calls.push(slot)
    return slot.promise
  }
  function Component(): null {
    captured = useProcess('/ws')
    return null
  }
  const view = await mountReal(Component, {})
  try {
    await vi.waitFor(() => { assert.equal(calls.length, 1) })
    await React.act(async () => {
      window.dispatchEvent(new Event('focus'))
      window.dispatchEvent(new Event('focus'))
    })
    assert.equal(calls.length, 3)
    await React.act(async () => { calls[2]!.resolve(ok({ phases: ['new'] })); await flush() })
    await React.act(async () => { calls[1]!.resolve(ok({ phases: ['older'] })); await flush() })
    await React.act(async () => { calls[0]!.resolve(ok({ phases: ['oldest'] })); await flush() })
    await vi.waitFor(() => { assert.deepEqual(captured?.data?.phases, ['new']) })

    await React.act(async () => { window.dispatchEvent(new Event('focus')) })
    const failing = calls[calls.length - 1]!
    await React.act(async () => { failing.resolve(ok({}, 500)); await flush() })
    await vi.waitFor(() => { assert.match(captured?.error ?? '', /process HTTP 500/) })
    assert.deepEqual(captured?.data?.phases, ['new'], 'a failed useProcess refresh blanked the last good data')
  } finally {
    await view.unmount()
    globalThis.fetch = previous
  }
})

test('useCases keeps the last good rows on a failed refresh', async () => {
  let captured: ReturnType<typeof useCases> | undefined
  const workspaces: WorkspacesService = {
    list: {
      getSnapshot: () => ({ items: [{ path: '/ws' }] }),
      subscribe: () => () => {},
    },
  }
  const previous = globalThis.fetch
  globalThis.fetch = async (): Promise<Response> => ok({ cases: [{ path: '/ws', isWorkspace: true, runs: [] }] })
  function Component(props: { workspaces: WorkspacesService; refresh: number }): null {
    captured = useCases(props.workspaces, props.refresh)
    return null
  }
  const view = await mountReal(Component, { workspaces, refresh: 0 })
  try {
    await vi.waitFor(() => { assert.equal(captured?.view.rows.length, 1) })
    globalThis.fetch = async (): Promise<Response> => ok({}, 500)
    await view.render({ workspaces, refresh: 1 })
    await vi.waitFor(() => { assert.equal(captured?.view.error, 'cases HTTP 500') })
    assert.equal(captured?.view.rows.length, 1, 'a failed refresh blanked the cases rows')
  } finally {
    await view.unmount()
    globalThis.fetch = previous
  }
})

test('resetSettings drops an in-flight load that a reset cleared', async () => {
  resetSettings()
  const previous = globalThis.fetch
  const slot = deferred()
  globalThis.fetch = (): Promise<Response> => slot.promise
  const oldEntry = settingsEntry('/ws')
  assert.ok(oldEntry)
  let notified = 0
  oldEntry.listeners.push(() => { notified += 1 })
  void loadSettings('/ws')
  resetSettings()
  slot.resolve(ok({ settings: { pace: 'fast' } }))
  await flush()
  // The initial loading notification still fired; the resolved load must not.
  assert.equal(notified, 1, 'a reset response notified a cleared listener')
  assert.equal(oldEntry.settings, null, 'a reset response wrote the cleared settings entry')
  const fresh = settingsEntry('/ws')
  assert.notEqual(fresh, oldEntry, 'resetSettings must clear the cache')
  globalThis.fetch = previous
})

test('Brief unbound session does not repoll POST /bizsim/cases on repeated 2s projection polls', async () => {
  resetStore()
  const previous = globalThis.fetch
  let projCount = 0
  let casesCount = 0
  globalThis.fetch = async (url: string | URL | Request): Promise<Response> => {
    const target = requestUrl(url)
    if (target.startsWith('bizsim/projection')) {
      projCount += 1
      return ok({ code: 'no-run', run: null })
    }
    if (target === 'bizsim/cases') {
      casesCount += 1
      return ok({ cases: [{ path: '/ws', isWorkspace: true, runs: [] }] })
    }
    return ok({})
  }
  const props: BriefProps = {
    t: (k: string) => k,
    sessionId: 'sess-unbound',
    useSessions: selector => selector({ byId: { 'sess-unbound': { cwd: '/ws' } } }),
  }
  const view1 = await mountReal(Brief, props)
  try {
    await vi.waitFor(() => { assert.equal(projCount, 1); assert.equal(casesCount, 1) })
    for (let i = 0; i < 3; i += 1) {
      await React.act(async () => { load('session:sess-unbound'); await flush() })
    }
    assert.equal(projCount, 4, 'four projection polls completed')
    assert.equal(casesCount, 1, 'repeated no-run projection polls must not trigger repeated POST /bizsim/cases scans')
  } finally {
    await view1.unmount()
    globalThis.fetch = previous
    resetStore()
  }

  // Unmounting while POST /bizsim/session/enter is in flight must not reload stale projection.
  resetStore()
  const enterSlot = deferred()
  let staleReloads = 0
  globalThis.fetch = (url: string | URL | Request): Promise<Response> => {
    const target = requestUrl(url)
    if (target.startsWith('bizsim/projection')) {
      staleReloads += 1
      return Promise.resolve(ok({ code: 'no-run', run: null }))
    }
    if (target === 'bizsim/cases') {
      return Promise.resolve(ok({
        cases: [{ path: '/ws', isWorkspace: true, runs: [{ isRun: true, path: '/ws/runs/c1', sessionId: 'sess-unmount' }] }],
      }))
    }
    if (target === 'bizsim/session/enter') return enterSlot.promise
    return Promise.resolve(ok({}))
  }
  const props2: BriefProps = {
    t: (k: string) => k,
    sessionId: 'sess-unmount',
    useSessions: selector => selector({ byId: { 'sess-unmount': { cwd: '/ws' } } }),
  }
  const view2 = await mountReal(Brief, props2)
  try {
    await vi.waitFor(() => { assert.ok(staleReloads >= 1) })
    const loadsBeforeUnmount = staleReloads
    await view2.unmount()
    resetStore()
    enterSlot.resolve(ok({}))
    await flush()
    await flush()
    assert.equal(staleReloads, loadsBeforeUnmount, 'in-flight session/enter settling after unmount/reset must not trigger stale view.reload()')
    assert.equal(store['session:sess-unmount'], undefined, 'reset store must not be repopulated by stale session/enter reload')
  } finally {
    globalThis.fetch = previous
    resetStore()
  }
})

test('subscribeSettings suppresses late loadSettings callbacks after unsubscribe or resetSettings', async () => {
  resetSettings()
  const previous = globalThis.fetch
  const slowA = deferred()
  const fastB = deferred()
  globalThis.fetch = (url: string | URL | Request): Promise<Response> => {
    const target = requestUrl(url)
    if (target.includes('%2Fws%2FA')) return slowA.promise
    return fastB.promise
  }
  try {
    let latest: { ws: string; pace: string | null } | null = null
    let aCalls = 0
    const unsubA = subscribeSettings('/ws/A', (snap) => {
      aCalls += 1
      latest = { ws: '/ws/A', pace: snap.settings?.pace ?? null }
    })
    unsubA()
    const unsubB = subscribeSettings('/ws/B', (snap) => {
      latest = { ws: '/ws/B', pace: snap.settings?.pace ?? null }
    })
    fastB.resolve(ok({ settings: { pace: 'fast' } }))
    await flush()
    await flush()
    assert.deepEqual(latest, { ws: '/ws/B', pace: 'fast' })

    const aCallsBeforeSettle = aCalls
    slowA.resolve(ok({ settings: { pace: 'slow' } }))
    await flush()
    await flush()
    assert.equal(aCalls, aCallsBeforeSettle, 'unsubscribed /ws/A listener must not fire after settle')
    assert.deepEqual(latest, { ws: '/ws/B', pace: 'fast' }, 'late /ws/A response must not overwrite /ws/B')
    unsubB()

    const slowC = deferred()
    globalThis.fetch = (): Promise<Response> => slowC.promise
    let cCallsAfterReset = 0
    let afterReset = false
    const unsubC = subscribeSettings('/ws/C', () => {
      if (afterReset) cCallsAfterReset += 1
    })
    unsubC()
    resetSettings()
    afterReset = true
    slowC.resolve(ok({ settings: { pace: 'deep' } }))
    await flush()
    await flush()
    assert.equal(cCallsAfterReset, 0, 'in-flight loadSettings must not notify after unsub + resetSettings')

    // Queued saveSettings after resetSettings must not issue a stale POST.
    const postUrls: string[] = []
    const postBodies: unknown[] = []
    globalThis.fetch = (url: string | URL | Request, opts?: RequestInit): Promise<Response> => {
      postUrls.push(requestUrl(url))
      if (typeof opts?.body === 'string') postBodies.push(JSON.parse(opts.body))
      return Promise.resolve(ok({ settings: { pace: 'fast', locale: 'en' } }))
    }
    resetSettings()
    const savePromise = saveSettings('/ws/D', { pace: 'fast', locale: 'en' })
    resetSettings()
    await savePromise
    await flush()
    assert.equal(postUrls.length, 0, 'queued saveSettings after resetSettings must not POST /bizsim/run-settings')

    // syncSettingsLocale settling after last unsubscribe + new subscribe must not overwrite en -> zh.
    const syncSlot = deferred()
    let syncPosts = 0
    globalThis.fetch = (_url: string | URL | Request, opts?: RequestInit): Promise<Response> => {
      if (opts?.method === 'POST') {
        syncPosts += 1
        if (typeof opts.body === 'string') postBodies.push(JSON.parse(opts.body))
        return syncSlot.promise
      }
      return Promise.resolve(ok({ settings: { pace: 'auto', locale: 'zh' } }))
    }
    const off1 = subscribeSettings('/ws/E', () => {})
    await flush()
    await flush()
    syncSettingsLocale('/ws/E', 'en')
    await flush()
    off1()
    const off2 = subscribeSettings('/ws/E', () => {})
    syncSlot.resolve(ok({ settings: { pace: 'auto', locale: 'en' } }))
    await flush()
    await flush()
    assert.equal(syncPosts, 1, 'unsubscribing during syncSettingsLocale must not fire a second POST overwriting en back to zh')
    off2()
  } finally {
    globalThis.fetch = previous
    resetSettings()
  }
})

test('openCase pending sidebarRight.mounted auto-open cleans up on resetStore and does not leak across dispose', async () => {
  resetStore()
  const previous = globalThis.fetch
  globalThis.fetch = async (): Promise<Response> => ok({ run: '/ws/runs/case-1', retired: [] })
  let mountedSession = 'session-old'
  const listeners: (() => void)[] = []
  const openedTabs: Array<{ kind: string; opts: unknown }> = []
  const ctx: ClientPluginContext = {
    effect: () => {},
    locale: { bind: () => (k: string) => k, register: () => () => {} },
    slots: { inject: () => () => {}, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    sessions: {
      create: async () => 'session-pending',
      list: { getSnapshot: () => ({ ids: ['session-old'], byId: { 'session-old': { id: 'session-old', blank: true, cwd: '/ws' } } }) },
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [] }) },
    },
    get: (name: string) => (name === 'uiWorkspace' ? { openSession: () => {} } : undefined),
    sidebarRight: {
      mounted: {
        getSnapshot: () => mountedSession,
        subscribe: (fn: () => void) => {
          listeners.push(fn)
          return () => {
            const idx = listeners.indexOf(fn)
            if (idx >= 0) listeners.splice(idx, 1)
          }
        },
      },
      openTab: (kind: string, opts?: unknown) => { openedTabs.push({ kind, opts }) },
    },
  }
  try {
    await openCase(ctx, 'w1', '/ws/runs/case-1', { view: true, workspacePath: '/ws' })
    assert.equal(listeners.length, 1, 'pending mounted watcher subscribes while session-old is mounted')
    assert.equal(openedTabs.length, 0)

    resetStore()
    assert.equal(listeners.length, 0, 'resetStore must unsubscribe pending sidebarRight.mounted listener')

    mountedSession = 'session-pending'
    listeners.slice().forEach((fn) => { fn() })
    assert.equal(openedTabs.length, 0, 'disposed auto-open watcher must never call openTab after resetStore')

    // Switching on the same sidebarRight to an already-auto-opened session cleans up the prior watcher.
    mountedSession = 'session-old'
    await openCase(ctx, 'w1', '/ws/runs/case-1', { view: true, workspacePath: '/ws' })
    assert.equal(listeners.length, 1)
    markAutoOpenedSession('session-already')
    const ctx2: ClientPluginContext = {
      ...ctx,
      sessions: { ...ctx.sessions, create: async () => 'session-already' },
    }
    await openCase(ctx2, 'w1', '/ws/runs/case-2', { view: true, workspacePath: '/ws' })
    assert.equal(listeners.length, 0, 'superseding openCase on same sidebarRight cleans up prior watcher even when new session is already auto-opened')
  } finally {
    globalThis.fetch = previous
    resetStore()
  }
})

test('useCases and QuickstartDock readHostDefaultPreset drop in-flight responses settled after reset', async () => {
  resetStore()
  const previous = globalThis.fetch
  const casesSlot = deferred()
  globalThis.fetch = (): Promise<Response> => casesSlot.promise
  let captured: ReturnType<typeof useCases> | undefined
  const workspaces: WorkspacesService = {
    list: {
      getSnapshot: () => ({ items: [{ path: '/ws' }] }),
      subscribe: () => () => {},
    },
  }
  function CasesHost(props: { workspaces: WorkspacesService; refresh: number }): null {
    captured = useCases(props.workspaces, props.refresh)
    return null
  }
  const casesView = await mountReal(CasesHost, { workspaces, refresh: 0 })
  let dockView: { container: HTMLDivElement; unmount: () => Promise<void> } | null = null
  try {
    await flush()
    resetStore()
    await React.act(async () => {
      casesSlot.resolve(ok({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{ path: '/ws/runs/case-ghost', isRun: true, slug: 'case-ghost', sessionId: 'sess-ghost', ready: 'ready', pending: null }],
        }],
      }))
      await flush()
      await flush()
    })
    assert.equal(getCachedProjection('sess-ghost'), null, 'in-flight useCases response settled after resetStore must not repopulate passiveBySession')
    assert.equal(captured?.view.rows.length, 0, 'in-flight useCases response settled after resetStore must not update view rows')

    interface PresetResponse {
      ok?: boolean
      value?: { presets?: readonly { id?: string; isDefault?: boolean }[] }
    }
    const presetsSlot = deferred<PresetResponse>()
    setOptionalRemote({ agentPresets: { list: () => presetsSlot.promise } })
    resetQuickstartState()
    presetsSlot.resolve({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } })
    await flush()
    await flush()

    const nonLeadRemote: RemoteAgentPresetsLike = {
      agentPresets: { list: async () => ({ ok: true, value: { presets: [{ id: 'other', isDefault: true }] } }) },
    }
    dockView = await mountReal(QuickstartDock, {
      t: (k: string) => k,
      sessionId: 'sess-new',
      session: { id: 'sess-new', blank: true, cwd: '/ws' },
      remote: nonLeadRemote,
      inputActions: { setDraft: () => {} },
    })
    assert.ok(dockView)
    assert.equal(dockView.container.innerHTML, '', 'stale lead agentPresets response settled after resetQuickstartState must not poison resolvedHostDefaultPreset')
  } finally {
    await dockView?.unmount()
    await casesView.unmount()
    globalThis.fetch = previous
    resetStore()
  }
})
