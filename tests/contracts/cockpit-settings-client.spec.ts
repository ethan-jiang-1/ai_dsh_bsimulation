import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as React from 'react'
import { createElement, type InputHTMLAttributes, type ReactNode } from 'react'
import { Readable } from 'node:stream'
import { loadClientBundle } from '../helpers/client-bundle.ts'
import {
  flushMicro,
  mountReal,
} from '../helpers/real-react.ts'
import { registerCockpitRoutes, type CockpitRouteRequest, type CockpitRouteResponse, type RegisterCockpitRoutesOptions } from '../../packages/bizsim-pack/src/cockpit/routes.ts'
import { loadSettings, saveSettings, subscribeSettings, syncSettingsLocale, resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { entry as storeEntry, resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { SettingsEntry, SettingsTab, heroPaceLabel, settingsEntryLabel } from '../../packages/bizsim-pack/src/client/settings/settings.tsx'
import { setDshPrimitives, type DshPrimitivesMap } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'
import { mountEnhancements } from '../../packages/bizsim-pack/src/client/contract/enhancements.tsx'
import type {
  ClientPluginContext,
  RunSettings,
  SessionSummary,
  SessionsSnapshot,
  SettingsViewState,
  Translator,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'

type ComponentFn = (props: Record<string, unknown>) => ReactNode

interface SlotRegistration {
  name?: string | undefined
  key?: string | undefined
  id?: string | undefined
  component: ComponentFn
  [key: string]: unknown
}

interface DiskSettings {
  v: number
  pace: string
  pace_text: string
  evidence: string
  evidence_text: string
  output: string
  output_text: string
  locale: string | null
  updatedAt: string | null
  [key: string]: string | number | null | undefined
}

interface StubCall {
  method: string
  url: string
  body: Record<string, unknown> | null
}

interface PendingRequest {
  url: string
  method: string
  body: Record<string, unknown> | null
  settled?: boolean
  resolve: (res: Response) => void
  reject: (err: unknown) => void
}

interface MockButtonProps {
  children?: ReactNode | undefined
  className?: string | undefined
  'aria-label'?: string | undefined
  'aria-expanded'?: boolean | undefined
  onClick?: (() => void) | undefined
}

interface MockMenuSurfaceProps {
  children?: ReactNode | undefined
  className?: string | undefined
}

const zhT: Translator = key => ZH[key] ?? key
const enT: Translator = key => EN[key] ?? key
const zhText = (key: string): string => ZH[key] ?? ''
const enText = (key: string): string => EN[key] ?? ''

const mockButton = (props: MockButtonProps): ReactNode => createElement(
  'button',
  {
    type: 'button',
    className: props.className,
    'aria-label': props['aria-label'],
    'aria-expanded': props['aria-expanded'],
    onClick: props.onClick,
  },
  props.children,
)

const mockMenuSurface = (props: MockMenuSurfaceProps): ReactNode => createElement(
  'div',
  { className: props.className },
  props.children,
)

const mockInput = (props: InputHTMLAttributes<HTMLInputElement>): ReactNode => createElement('input', props)

const withPrimitives = (primitives: DshPrimitivesMap | null): void => {
  setDshPrimitives(primitives)
}

function isComponentFn(value: unknown): value is ComponentFn {
  return typeof value === 'function'
}

function isPaceAvailableFn(value: unknown): value is (session?: { sessionId?: string; cwd?: string }) => boolean {
  return typeof value === 'function'
}

function isPaceSelectFn(
  value: unknown,
): value is (option: { id: string }, session?: { sessionId?: string; cwd?: string }) => unknown {
  return typeof value === 'function'
}

function urlText(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function normalizedPath(input: RequestInfo | URL): string {
  const raw = urlText(input)
  return raw.startsWith('/') ? raw : `/${raw}`
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function parseBodyRecord(options?: RequestInit): Record<string, unknown> | null {
  if (typeof options?.body !== 'string' || !options.body) return null
  const parsed: unknown = JSON.parse(options.body)
  return isRecord(parsed) ? parsed : null
}

function recordProp(record: Record<string, unknown> | null | undefined, key: string): Record<string, unknown> | null {
  if (!record) return null
  const val = record[key]
  return isRecord(val) ? val : null
}

function makeSettingsView(overrides: Partial<SettingsViewState> = {}): SettingsViewState {
  return {
    loading: false,
    settings: null,
    error: null,
    unavailable: null,
    saving: false,
    saved: false,
    saveError: null,
    failedDraft: null,
    failedPatch: null,
    localeError: null,
    ...overrides,
  }
}

function makePluginCtx(overrides: Partial<ClientPluginContext> = {}): ClientPluginContext {
  return {
    locale: {
      bind: () => enT,
      register: () => () => {},
      getLocale: () => ({ active: 'en' }),
      subscribe: () => () => {},
    },
    effect: (fn) => {
      const cleanup = fn()
      return cleanup
    },
    slots: {
      inject: (_name, fn) => fn(),
      register: () => () => {},
    },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    ...overrides,
  }
}

function makeRouteRegistry(
  opts?: RegisterCockpitRoutesOptions,
  services: Record<string, unknown> = {},
): Map<string, (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>> {
  const routes = new Map<string, (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>>()
  registerCockpitRoutes({
    connection: { admit: () => ({ peer: {} }) },
    get: name => services[name],
    webServer: {
      register: (route) => {
        routes.set(route.path, route.handler)
        return () => {}
      },
    },
  }, opts)
  return routes
}

async function invokeRoute(
  handler: (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>,
  url: RequestInfo | URL,
  options: RequestInit = {},
): Promise<Response> {
  const method = options.method ?? 'GET'
  const bodyText = typeof options.body === 'string' ? options.body : ''
  const stream = bodyText ? Readable.from([bodyText]) : Readable.from([])
  const req: CockpitRouteRequest = Object.assign(stream, { method, url: normalizedPath(url) })
  const out = { status: 0, body: '' }
  await handler(req, {
    writeHead: (status) => { out.status = status },
    end: (chunk) => { out.body = typeof chunk === 'string' ? chunk : '' },
  })
  return new Response(out.body || '{}', {
    status: out.status || 200,
    headers: { 'content-type': 'application/json' },
  })
}

function makeStubFetch(opts: { settings: DiskSettings; calls: StubCall[] }): typeof globalThis.fetch {
  let state: DiskSettings = { ...opts.settings }
  return async (url, options = {}) => {
    const method = (options.method ?? 'GET').toUpperCase()
    const body = parseBodyRecord(options)
    opts.calls.push({ method, url: normalizedPath(url), body })
    if (method === 'GET') return jsonRes({ settings: { ...state } })
    if (method === 'POST') {
      const incoming = recordProp(body, 'settings')
      state = mergeDiskSettings(state, incoming)
      return jsonRes({ settings: { ...state } })
    }
    return jsonRes({})
  }
}

function makeUseSessions(byId: Readonly<Record<string, SessionSummary | undefined>>) {
  const snap: SessionsSnapshot = { ids: Object.keys(byId), byId }
  return <R>(selector: (state: SessionsSnapshot) => R): R => selector(snap)
}

function mergeDiskSettings(base: DiskSettings, patch: Record<string, unknown> | null | undefined): DiskSettings {
  const next: DiskSettings = { ...base }
  if (!patch) return next
  for (const [k, v] of Object.entries(patch)) {
    if (typeof v === 'string' || typeof v === 'number' || v === null) next[k] = v
  }
  return settings(next)
}

/** Flush the promise microtasks a fetch/response chain schedules inside React act. */
async function flushSettings(ticks = 6): Promise<void> {
  await flushMicro(ticks)
}

async function settleAct(ticks = 6): Promise<void> {
  await React.act(async () => {
    await flushMicro(ticks)
  })
}

async function advanceAct(ms: number, ticks = 6): Promise<void> {
  await React.act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
    await flushMicro(ticks)
  })
}

function setNativeInputValue(input: HTMLInputElement, value: string): void {
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
  assert.ok(desc, 'HTMLInputElement value descriptor must exist')
  const setter: unknown = Reflect.get(desc, 'set')
  assert.equal(typeof setter, 'function', 'HTMLInputElement value setter must exist')
  Reflect.apply(setter as (this: HTMLInputElement, next: string) => void, input, [value])
}

async function changeInput(input: HTMLInputElement, value: string): Promise<void> {
  await React.act(async () => {
    setNativeInputValue(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await flushMicro()
  })
}

async function blurInput(input: HTMLInputElement, liveValue?: string): Promise<void> {
  await React.act(async () => {
    if (liveValue !== undefined) setNativeInputValue(input, liveValue)
    input.focus()
    input.blur()
    await flushMicro()
  })
}

function asReactElement(node: ReactNode, label = 'element'): React.ReactElement<Record<string, unknown>> {
  assert.ok(React.isValidElement<Record<string, unknown>>(node), `${label} must render a React element`)
  return node
}

function radios(root: ParentNode, field: string): HTMLButtonElement[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>(`button[role="radio"][data-field="${field}"]`))
}

function radioButton(root: ParentNode, field: string, value: string): HTMLButtonElement | null {
  return root.querySelector<HTMLButtonElement>(`button[role="radio"][data-field="${field}"][data-value="${value}"]`)
}

function customInput(root: ParentNode): HTMLInputElement | null {
  return root.querySelector<HTMLInputElement>('input[type="text"][aria-invalid="true"]')
}

const WORKSPACE = '/tmp/bsim-settings-project'
const SESSION = 'session-1'

function settings(overrides: Partial<DiskSettings> = {}): DiskSettings {
  return {
    v: 1,
    pace: 'auto',
    pace_text: '',
    evidence: 'auto',
    evidence_text: '',
    output: 'auto',
    output_text: '',
    locale: 'zh',
    updatedAt: null,
    ...overrides,
  }
}

function runSettings(overrides: Partial<RunSettings> = {}): RunSettings {
  return {
    pace: 'auto',
    pace_text: '',
    evidence: 'auto',
    evidence_text: '',
    output: 'auto',
    output_text: '',
    locale: 'zh',
    ...overrides,
  }
}

/** Boot the real client plugin against a mock Cordis context and return its registrations. */
function boot({
  locale = 'zh',
  uiWorkspace,
  omitSwitchHandler = false,
}: {
  locale?: string
  uiWorkspace?: ClientPluginContext['uiWorkspace']
  omitSwitchHandler?: boolean
} = {}) {
  const { exported } = loadClientBundle()
  const registrations: SlotRegistration[] = []
  let dictionaries: { zh: Record<string, string>; en: Record<string, string> } | null = null
  let currentLocale = locale
  const localeListeners: Array<() => void> = []
  const effectDisposers: Array<() => void> = []
  const ctx = makePluginCtx({
    effect: (fn) => {
      const cleanup = fn()
      if (typeof cleanup === 'function') effectDisposers.push(cleanup)
    },
    locale: {
      bind: () => (key) => {
        const dict = dictionaries ? (currentLocale === 'en' ? dictionaries.en : dictionaries.zh) : null
        return dict?.[key] ?? key
      },
      register: (_namespace, registered) => {
        dictionaries = registered
        return () => {}
      },
      // The vendor's LocaleSnapshot shape (not the old `{ id }` fake).
      getLocale: () => ({ active: currentLocale }),
      subscribe: (listener) => {
        localeListeners.push(listener)
        return () => {
          const index = localeListeners.indexOf(listener)
          if (index >= 0) localeListeners.splice(index, 1)
        }
      },
    },
    sessions: {
      list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} },
      create: () => Promise.resolve(SESSION),
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle' }), subscribe: () => () => {} },
    },
    get: name => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        if (!isComponentFn(component)) throw new TypeError('expected slot component')
        registrations.push({
          ...options,
          name: typeof options.name === 'string' ? options.name : undefined,
          key: typeof options.key === 'string' ? options.key : undefined,
          id: typeof options.id === 'string' ? options.id : undefined,
          component,
        })
        return () => {}
      },
    },
  })
  exported.apply(ctx)
  const entry = registrations.find(registration => registration.name === 'conversation.input.left')
  const rawTab = registrations.find(registration => registration.name === 'sidebar.right.pane.tab' && registration.key === 'dsh-bizsim-pack')
  assert.ok(entry, 'conversation.input.left slot must register')
  assert.ok(rawTab, 'dsh-bizsim-pack tab slot must register')

  const tab: SlotRegistration = {
    ...rawTab,
    component: (props) => {
      const el = asReactElement(
        rawTab.component({ ...props, navigation: { params: { section: 'settings' } } }),
        'settings tab',
      )
      return omitSwitchHandler ? React.cloneElement(el, { onUseDefaultWorkspace: undefined }) : el
    },
  }
  return {
    exported, entry, tab, registrations, dictionaries: () => dictionaries,
    disposeEffects: () => {
      while (effectDisposers.length > 0) effectDisposers.pop()?.()
    },
    setLocale: (value: string) => {
      currentLocale = value
      for (const listener of [...localeListeners]) listener()
    },
  }
}

function slotElement(slot: SlotRegistration, props: Record<string, unknown>): React.ReactElement<Record<string, unknown>> {
  return asReactElement(slot.component(props), 'slot')
}

function sessionProps(): Record<string, unknown> {
  return {
    sessionId: SESSION,
    useSessions: makeUseSessions({ [SESSION]: { cwd: WORKSPACE } }),
    locale: () => 'zh',
    localeSubscribe: () => () => {},
  }
}

function propsWithCwd(cwd?: string): Record<string, unknown> {
  return {
    sessionId: SESSION,
    useSessions: makeUseSessions({ [SESSION]: cwd !== undefined ? { cwd } : {} }),
    locale: () => 'zh',
    localeSubscribe: () => () => {},
  }
}

function trackDomListeners(target: Window | Document, eventNames: readonly string[]) {
  const active = new Map<string, Set<EventListenerOrEventListenerObject>>()
  for (const name of eventNames) active.set(name, new Set())
  const origAdd = target.addEventListener.bind(target)
  const origRemove = target.removeEventListener.bind(target)
  const addSpy = vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
    active.get(type)?.add(listener)
    origAdd(type, listener, options)
  })
  const removeSpy = vi.spyOn(target, 'removeEventListener').mockImplementation((type, listener, options) => {
    active.get(type)?.delete(listener)
    origRemove(type, listener, options)
  })
  return {
    count: (name: string) => active.get(name)?.size ?? 0,
    restore: () => {
      addSpy.mockRestore()
      removeSpy.mockRestore()
    },
  }
}

test('a matching locale writes nothing', async () => {
  const b = boot({ locale: 'zh' })
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = makeStubFetch({ settings: settings(), calls })
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.entry, sessionProps()))
    await settleAct()
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
  assert.deepEqual(calls.filter(call => call.method === 'POST'), [])
  assert.equal(calls.filter(call => call.method === 'GET').length, 1, 'the entry still reads the settings')
})

test('selecting custom with no text shows an inline error and writes nothing', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = makeStubFetch({ settings: settings({ pace: 'fast' }), calls })
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.tab, sessionProps()))
    await settleAct()
    assert.equal(radios(mounted.container, 'pace').length, 5, 'the pace group keeps its five options')

    await React.act(async () => {
      radios(mounted!.container, 'pace')[4]?.click()
      await flushMicro()
    })
    assert.equal(calls.filter(call => call.method === 'POST').length, 0, 'selecting custom saves nothing')
    assert.match(mounted.text(), /自定义需要写出要求/, 'the page explains why it is not saved')
    const input = customInput(mounted.container)
    assert.ok(input, 'the text field is marked invalid')
    assert.equal(input.value, '', 'the requirement is still empty')

    await changeInput(input, 'two days')
    assert.equal(calls.filter(call => call.method === 'POST').length, 0, 'typing alone does not save')

    assert.equal(customInput(mounted.container), null, 'the inline error clears once there is text')
    const validInput = mounted.container.querySelector<HTMLInputElement>('input[type="text"]')
    assert.ok(validInput)
    await blurInput(validInput)
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1, 'the blur with text saves once')
    const postSettings = recordProp(posts[0]?.body, 'settings')
    assert.equal(postSettings?.pace, 'custom')
    assert.equal(postSettings?.pace_text, 'two days')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('an empty custom does not ride a save of another group', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = makeStubFetch({ settings: settings({ pace: 'fast' }), calls })
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.tab, sessionProps()))
    await settleAct()
    await React.act(async () => {
      radios(mounted!.container, 'pace')[4]?.click()
      await flushMicro()
    })
    assert.equal(calls.filter(call => call.method === 'POST').length, 0)

    // Change evidence while the pace draft is still an empty custom.
    await React.act(async () => {
      radios(mounted!.container, 'evidence')[1]?.click()
      await flushMicro()
    })
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1, 'the other group saves')
    const postSettings = recordProp(posts[0]?.body, 'settings')
    assert.equal(postSettings?.evidence, 'bp_only')
    assert.equal(postSettings?.pace, 'fast', 'the empty custom is replaced by the persisted value')
    assert.equal(postSettings?.pace_text, '')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('named_human is a selectable evidence value', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = makeStubFetch({ settings: settings(), calls })
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.tab, sessionProps()))
    await settleAct()
    const evidence = radios(mounted.container, 'evidence')
    assert.equal(evidence.length, 6, 'evidence lists six options')
    assert.match(mounted.text(), /指定人访谈/, 'named_human is translated')
    await React.act(async () => {
      evidence[4]?.click()
      await flushMicro()
    })
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1)
    assert.equal(recordProp(posts[0]?.body, 'settings')?.evidence, 'named_human')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('a settings save updates the composer entry without a remount', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = makeStubFetch({ settings: settings({ pace: 'auto' }), calls })
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'tab' }, slotElement(b.tab, sessionProps())),
      createElement('div', { id: 'entry' }, slotElement(b.entry, sessionProps())),
    ))
    await settleAct()
    const entryRoot = mounted.container.querySelector('#entry')!
    const tabRoot = mounted.container.querySelector('#tab')!
    assert.match(entryRoot.textContent ?? '', /设置 · 自动/, 'the entry names the default pace')

    await React.act(async () => {
      radios(tabRoot, 'pace')[1]?.click()
      await flushMicro()
    })
    assert.match(entryRoot.textContent ?? '', /设置 · 快/, 'the entry follows a saved pace without a remount')
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1)
    const postSettings = recordProp(posts[0]?.body, 'settings')
    assert.equal(postSettings?.pace, 'fast')
    assert.equal(postSettings?.locale, 'zh', 'the pace save keeps the recorded locale')
    assert.doesNotMatch(tabRoot.textContent ?? '', /undefined/)
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('a locale write that fails after unmount does not retry', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const b = boot({ locale: 'en' })
  const posts: Array<Record<string, unknown>> = []
  let rejectWrite: ((err: Error) => void) | undefined
  const pending = new Promise<Response>((_resolve, reject) => { rejectWrite = reject })
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method ?? 'GET'
    if (method === 'GET') return jsonRes({ settings: settings({ locale: null }) })
    const body = parseBodyRecord(options)
    const bodySettings = recordProp(body, 'settings')
    if (bodySettings) posts.push(bodySettings)
    return pending
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.entry, {
      ...sessionProps(), label: 'Settings', title: 'Run settings', open: () => {},
    }))
    await settleAct()
    assert.equal(posts.length, 1, 'the first locale write is attempted')
    // Unmount while the write is still in flight, then let it fail: a retry
    // scheduled for the dead subscriber is the defect this guard prevents.
    await mounted.unmount()
    mounted = undefined
    rejectWrite?.(new Error('write failed after unmount'))
    await flushSettings()
    await vi.advanceTimersByTimeAsync(650)
    await flushSettings()
    assert.equal(posts.length, 1, 'an unmounted consumer must not retry the failed write')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    vi.useRealTimers()
  }
})

test('a failed settings read retries and recovers while mounted', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const b = boot({ locale: 'en' })
  let gets = 0
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method ?? 'GET'
    if (method === 'GET') {
      gets += 1
      return gets === 1
        ? jsonRes({ error: 'temporary' }, 500)
        : jsonRes({ settings: settings({ locale: 'en' }) })
    }
    return jsonRes({ settings: settings({ locale: 'en' }) })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.entry, {
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    }))
    await settleAct()
    assert.equal(gets, 1, 'the first read fails')
    await advanceAct(320)
    assert.equal(gets, 2, 'the bounded retry reads again')
    assert.match(mounted.text(), /Settings · Auto/, 'the recovered settings drive the entry')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    vi.useRealTimers()
  }
})

test('a failed locale write retries and records the interface locale', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const b = boot({ locale: 'en' })
  const posts: Array<Record<string, unknown>> = []
  let failures = 1
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method ?? 'GET'
    const body = parseBodyRecord(options)
    if (method === 'GET') return jsonRes({ settings: settings({ locale: null }) })
    const bodySettings = recordProp(body, 'settings')
    if (bodySettings) posts.push(bodySettings)
    if (failures > 0) {
      failures -= 1
      return jsonRes({ error: 'locale write failed' }, 500)
    }
    return jsonRes({ settings: body?.settings })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.entry, {
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    }))
    await settleAct()
    assert.equal(posts.length, 1, 'the first locale write is attempted once before the retry timer fires')
    assert.equal(posts[0]?.locale, 'en')
    await advanceAct(620)
    assert.equal(posts.length, 2, 'the failed locale write is retried exactly once after backoff')
    assert.equal(posts[posts.length - 1]?.locale, 'en', 'the retry still records the interface locale')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    vi.useRealTimers()
  }
})

test('a stale locale retry does not overwrite a newer locale', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const b = boot({ locale: 'en' })
  const posts: Array<Record<string, unknown>> = []
  let fail = true
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method ?? 'GET'
    const body = parseBodyRecord(options)
    if (method === 'GET') return jsonRes({ settings: settings({ locale: null }) })
    const bodySettings = recordProp(body, 'settings')
    if (bodySettings) posts.push(bodySettings)
    if (fail) return jsonRes({ error: 'temporary' }, 500)
    return jsonRes({ settings: body?.settings })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.entry, {
      ...sessionProps(), label: 'Settings', title: 'Run settings', open: () => {},
    }))
    await settleAct()
    await React.act(async () => {
      b.setLocale('zh')
      await flushMicro()
    })
    fail = false
    await advanceAct(650)
    const last = posts[posts.length - 1]
    assert.equal(last?.locale, 'zh', 'the stale en retry must not win after the locale switch')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    vi.useRealTimers()
  }
})

test('a successful settings save clears the saving status', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = makeStubFetch({ settings: settings({ locale: 'zh' }), calls })
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'tab' }, slotElement(b.tab, sessionProps())),
      createElement('div', { id: 'entry' }, slotElement(b.entry, { ...sessionProps(), label: '设置', title: 'Run settings', open: () => {} })),
    ))
    await settleAct()
    const tabRoot = mounted.container.querySelector('#tab')!
    const clicked = radios(tabRoot, 'pace')[1]
    assert.ok(clicked, 'the fast pace must render')
    await React.act(async () => {
      clicked.click()
      await flushMicro()
    })
    const text = tabRoot.textContent ?? ''
    assert.doesNotMatch(text, /保存中/, 'a completed save must not stay in the saving state')
    assert.match(text, /已保存/, 'a completed save shows the saved status')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('a delayed locale write cannot overwrite a later user save', async () => {
  const b = boot({ locale: 'en' })
  const server = { settings: settings({ locale: null }) }
  const posts: Array<Record<string, unknown>> = []
  let releaseLocale: (() => void) | undefined
  const localeGate = new Promise<void>((resolve) => { releaseLocale = resolve })
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method ?? 'GET'
    const body = parseBodyRecord(options)
    if (method === 'GET') return jsonRes({ settings: server.settings })
    const bodySettings = recordProp(body, 'settings')
    if (bodySettings) posts.push(bodySettings)
    if (posts.length === 1) {
      await localeGate
      if (bodySettings) server.settings = mergeDiskSettings(server.settings, bodySettings)
      return jsonRes({ settings: body?.settings })
    }
    if (bodySettings) server.settings = mergeDiskSettings(server.settings, bodySettings)
    return jsonRes({ settings: body?.settings })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const entryEl = slotElement(b.entry, {
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    })
    mounted = await mountReal(createElement('div', { id: 'entry' }, entryEl))
    await settleAct()
    assert.equal(posts.length, 1, 'the locale write is in flight')
    await mounted.rerender(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'entry' }, entryEl),
      createElement('div', { id: 'tab' }, slotElement(b.tab, sessionProps())),
    ))
    await settleAct()
    const tabRoot = mounted.container.querySelector('#tab')!
    const entryRoot = mounted.container.querySelector('#entry')!
    await React.act(async () => {
      radios(tabRoot, 'pace')[1]?.click()
      await flushMicro()
    })
    assert.equal(posts.length, 1, 'the user save is queued behind the locale write')
    await React.act(async () => {
      releaseLocale?.()
      await flushMicro(12)
    })
    assert.equal(posts.length, 2, 'the queued user save runs after the locale write')
    assert.equal(server.settings.pace, 'fast', 'the later user save wins on the host')
    assert.equal(posts[1]?.pace, 'fast', 'the queued save carried the user pace')
    assert.match(entryRoot.textContent ?? '', /Settings · Fast/, 'the entry follows the saved pace')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('the settings page follows a session workspace switch', async () => {
  const b = boot()
  const gets: string[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET'
    const rawUrl = urlText(url)
    if (method === 'GET' && rawUrl.includes('bizsim/run-settings')) {
      gets.push(rawUrl)
      const pace = decodeURIComponent(rawUrl).includes('/tmp/bsim-explore-ws-b') ? 'slow' : 'fast'
      return jsonRes({ settings: settings({ pace, locale: 'zh' }) })
    }
    return jsonRes({ settings: settings({ locale: 'zh' }) })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.tab, propsWithCwd('/tmp/bsim-explore-ws-a')))
    await settleAct()
    await mounted.rerender(slotElement(b.tab, propsWithCwd('/tmp/bsim-explore-ws-b')))
    await settleAct()
    assert.ok(gets.some(url => url.includes('bsim-explore-ws-b')), 'the new session workspace is read')
    assert.match(mounted.text(), /慢/, 'the page shows the new workspace settings')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('clearing the session cwd clears the settings workspace', async () => {
  const b = boot()
  const calls: Array<{ method: string; url: string }> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET'
    const rawUrl = urlText(url)
    calls.push({ method, url: normalizedPath(url) })
    if (method === 'GET' && rawUrl.includes('bizsim/workspace')) {
      return jsonRes({ workspace: null, exists: false })
    }
    if (method === 'GET') {
      return jsonRes({ settings: settings({ pace: 'fast', locale: 'zh' }) })
    }
    return jsonRes({ settings: settings({ pace: 'fast', locale: 'zh' }) })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.tab, propsWithCwd(WORKSPACE)))
    await settleAct()
    const settingsReadsBefore = calls.filter(call => call.url.includes('bizsim/run-settings')).length
    assert.equal(settingsReadsBefore, 1)
    await mounted.rerender(slotElement(b.tab, propsWithCwd(undefined)))
    await settleAct()
    const workspaceReads = calls.filter(call => call.url.includes('bizsim/workspace')).length
    const settingsReadsAfter = calls.filter(call => call.url.includes('bizsim/run-settings')).length
    assert.equal(workspaceReads, 1, 'the empty cwd falls back to the startup workspace lookup')
    assert.equal(settingsReadsAfter, settingsReadsBefore, 'the old workspace is not read again')
    assert.match(mounted.text(), /没有工作区/, 'the page shows the no-workspace state')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('a failed locale write is visible until a retry records it', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const b = boot({ locale: 'en' })
  const posts: Array<Record<string, unknown>> = []
  let fail = true
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method ?? 'GET'
    const body = parseBodyRecord(options)
    if (method === 'GET') return jsonRes({ settings: settings({ locale: null }) })
    const bodySettings = recordProp(body, 'settings')
    if (bodySettings) posts.push(bodySettings)
    if (fail) return jsonRes({ error: 'locale write failed' }, 500)
    return jsonRes({ settings: body?.settings })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'entry' }, slotElement(b.entry, { ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} })),
      createElement('div', { id: 'tab' }, slotElement(b.tab, sessionProps())),
    ))
    await settleAct()
    const entryRoot = mounted.container.querySelector('#entry')!
    const tabRoot = mounted.container.querySelector('#tab')!
    assert.equal(posts.length, 1, 'the first locale write is attempted once before the retry timer fires')
    assert.match(
      entryRoot.textContent ?? '',
      /Settings · Language not recorded/,
      'the entry must say the language was not recorded instead of pretending it followed the interface',
    )
    assert.match(
      tabRoot.textContent ?? '',
      /Interface language was not saved/,
      'the settings page carries a readable, specific failure',
    )

    fail = false
    await advanceAct(620)
    assert.equal(posts.length, 2, 'the retry records the locale exactly once after backoff')
    assert.equal(posts[posts.length - 1]?.locale, 'en')
    assert.match(entryRoot.textContent ?? '', /Settings · Auto/, 'the entry returns to the pace after the locale is recorded')
    assert.doesNotMatch(tabRoot.textContent ?? '', /Interface language was not saved/)
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    vi.useRealTimers()
  }
})

test('persistent locale write failures cap retries and clear once loadSettings fetches the matching locale', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const b = boot({ locale: 'en' })
  let remoteLocale: string | null = null
  let postCount = 0
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method ?? 'GET'
    if (method === 'GET') return jsonRes({ settings: settings({ locale: remoteLocale }) })
    postCount += 1
    return jsonRes({ error: 'locale write failed' }, 500)
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.entry, {
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    }))
    await settleAct()
    assert.equal(postCount, 1, 'initial attempt fires once')
    await advanceAct(620)
    assert.equal(postCount, 2, 'first retry fires after 500ms backoff')
    await advanceAct(1120)
    assert.equal(postCount, 3, 'second retry fires after 1000ms backoff')
    await advanceAct(5000)
    assert.equal(postCount, 3, 'retries stop after localeRetryCount reaches 2')
    assert.match(mounted.container.textContent ?? '', /Settings · Language not recorded/)

    remoteLocale = 'en'
    await React.act(async () => {
      await loadSettings(WORKSPACE)
      await flushMicro()
    })
    assert.equal(postCount, 3, 'matching persisted locale does not trigger another POST')
    assert.match(
      mounted.container.textContent ?? '',
      /Settings · Auto/,
      'external loadSettings returning the matching locale clears localeError',
    )
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    vi.useRealTimers()
  }
})

test('the real DSH locale snapshot shape records en', async () => {
  const b = boot({ locale: 'en' })
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = []
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET'
    const rawUrl = urlText(url)
    const body = parseBodyRecord(options)
    calls.push({ url: rawUrl, method, body })
    if (method === 'GET' && rawUrl.startsWith('bizsim/run-settings?workspace=')) {
      return jsonRes({ settings: settings({ locale: 'zh' }) })
    }
    if (method === 'POST' && rawUrl === 'bizsim/run-settings') {
      return jsonRes({ settings: body?.settings })
    }
    if (rawUrl.startsWith('bizsim/projection?')) {
      return jsonRes({
        run: { id: 'case-a', path: `${WORKSPACE}/runs/case-a`, type: 'decision_review', iteration: 1, schema: 11, as_of: twoDaysAgo },
        brief: {
          call: { recommendation: 'go', confidence: 'high', confidence_reason: 'x', owner: 'CEO', clock: 'Q1', trigger: null },
          crux: [], change: [], against: { dissent: [], red_team: [] }, gaps: [],
          ask: { question: 'Q?', options: [], recommended: null, recorded: null },
          instrument: { not_done: '', validation: { conditions: [] } },
        },
        process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
        ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
        provenance: { sources: [] }, audit: { dids: 0, decisions: 0 },
        reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
        readiness: { state: 'ready', missing: [] }, missing: [], errors: [], legacy: false,
        final: { path: 'deliverables/FINAL.md', exists: true }, session: 'linked',
      })
    }
    throw new Error(`unexpected fetch: ${method} ${rawUrl}`)
  }
  let tabMounted: Awaited<ReturnType<typeof mountReal>> | undefined
  let briefMounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    tabMounted = await mountReal(slotElement(b.tab, sessionProps()))
    await settleAct()
    const posted = calls.find(call => call.method === 'POST' && call.url === 'bizsim/run-settings')
    assert.ok(posted, 'the interface locale was never recorded')
    assert.equal(recordProp(posted.body, 'settings')?.locale, 'en')

    const brief = b.registrations.find(registration => registration.key === 'dsh-bizsim-pack')
    assert.ok(brief)
    briefMounted = await mountReal(slotElement(brief, {
      sessionId: SESSION,
      t: (key: string) => key,
      useSessions: sessionProps().useSessions,
      locale: () => 'en',
    }))
    await settleAct()
    const textWithTitles = [
      briefMounted.text(),
      ...Array.from(briefMounted.container.querySelectorAll('[title]')).map(el => el.getAttribute('title') ?? ''),
    ].join(' ')
    assert.match(textWithTitles, /2 days ago/, 'an en interface still formatted the run time in zh')
  } finally {
    if (briefMounted) await briefMounted.unmount()
    if (tabMounted) await tabMounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('a failed save still hands the pending locale off', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const requests: PendingRequest[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = (url, options = {}) => new Promise<Response>((resolve, reject) => {
    requests.push({
      url: normalizedPath(url),
      method: options.method ?? 'GET',
      body: parseBodyRecord(options),
      resolve,
      reject,
    })
  })
  const seen: SettingsViewState[] = []
  const off = subscribeSettings(WORKSPACE, snapshot => seen.push(snapshot))
  try {
    requests[0]?.resolve(jsonRes({ settings: settings({ locale: null }) }))
    await flushSettings()
    const saveDraft = runSettings({ pace: 'fast' })
    Reflect.set(saveDraft, 'locale', null)
    const save = saveSettings(WORKSPACE, saveDraft)
    syncSettingsLocale(WORKSPACE, 'en')
    await flushSettings()
    requests[1]?.resolve(jsonRes({ error: 'boom' }, 500))
    await save
    await vi.advanceTimersByTimeAsync(650)
    await flushSettings()
    for (const request of requests) {
      if (request.method === 'GET' && !request.settled) {
        request.settled = true
        request.resolve(jsonRes({ settings: settings({ locale: null }) }))
      }
    }
    await flushSettings()
    const localePosts = requests.filter((request) => {
      const reqSettings = recordProp(request.body, 'settings')
      return request.method === 'POST' && reqSettings?.locale === 'en'
    })
    assert.ok(localePosts.length >= 1, 'the interface locale still reaches the file after a failed save')
    for (const request of requests) {
      if (request.method === 'POST' && !request.settled) {
        request.settled = true
        request.resolve(jsonRes({ settings: settings({ locale: 'en' }) }))
      }
    }
    await flushSettings()
  } finally {
    vi.useRealTimers()
    off()
    globalThis.fetch = previousFetch
  }
})

test('a read superseded by a save does not overwrite it', async () => {
  const requests: PendingRequest[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = (url, options = {}) => new Promise<Response>((resolve, reject) => {
    requests.push({ url: normalizedPath(url), method: options.method ?? 'GET', body: null, resolve, reject })
  })
  const seen: SettingsViewState[] = []
  const off = subscribeSettings(WORKSPACE, snapshot => seen.push(snapshot))
  try {
    const save = saveSettings(WORKSPACE, runSettings({ pace: 'fast' }))
    await flushSettings()
    requests[1]?.resolve(jsonRes({ settings: settings({ pace: 'fast' }) }))
    await save
    assert.equal(seen[seen.length - 1]?.saved, true)
    requests[0]?.reject(new Error('network down'))
    await flushSettings()
    assert.equal(seen[seen.length - 1]?.error, null, 'the superseded read failure must not surface')
    assert.equal(seen[seen.length - 1]?.saved, true, 'the saved form stays')
  } finally {
    off()
    globalThis.fetch = previousFetch
  }
})

test('a read started during an in-flight save does not revert the saved settings', async () => {
  resetSettings()
  const previousFetch = globalThis.fetch
  const requests: PendingRequest[] = []
  globalThis.fetch = (url, options = {}) => new Promise<Response>((resolve, reject) => {
    requests.push({
      url: normalizedPath(url),
      method: options.method ?? 'GET',
      body: parseBodyRecord(options),
      resolve,
      reject,
    })
  })
  const seen: SettingsViewState[] = []
  let off = subscribeSettings(WORKSPACE, snapshot => seen.push(snapshot))
  try {
    assert.equal(requests.length, 1)
    requests[0]?.resolve(jsonRes({ settings: settings() }))
    await flushSettings()
    assert.equal(seen[seen.length - 1]?.settings?.pace, 'auto')

    const save = saveSettings(WORKSPACE, runSettings({ pace: 'fast' }))
    await flushSettings()
    assert.equal(requests[1]?.method, 'POST')
    assert.equal(seen[seen.length - 1]?.settings?.pace, 'fast', 'the optimistic save is visible')

    // A read issued while the save POST is in flight (the 250ms read-retry timer,
    // a re-subscribe after the last listener left, or the Retry button) snapshots
    // the already-incremented writeSeq. It must not overwrite the save that
    // settles after it with the pre-save snapshot the host read earlier.
    const reading = loadSettings(WORKSPACE)
    await flushSettings()
    assert.equal(requests.length, 3, 'the read is issued while the save POST is still in flight')
    assert.equal(requests[2]?.method, 'GET')

    requests[1]?.resolve(jsonRes({ settings: settings({ pace: 'fast' }) }))
    await save
    await flushSettings()
    assert.equal(seen[seen.length - 1]?.saved, true)

    requests[2]?.resolve(jsonRes({ settings: settings({ pace: 'auto' }) }))
    await reading
    await flushSettings()

    const after = seen[seen.length - 1]
    assert.equal(after?.settings?.pace, 'fast', 'the read must not revert the saved settings')
    assert.equal(after?.persisted?.pace, 'fast', 'the persisted snapshot stays on the saved settings')
    assert.equal(after?.saved, true, 'the save remains acknowledged')
    assert.equal(after?.loading, false, 'the retired read must clear loading so cross-tab sync is not blocked')
    window.dispatchEvent(new Event('focus'))
    await flushSettings()
    assert.equal(requests.length, 4, 'a focus-triggered cross-tab sync read is allowed once the retired read stops loading')
    requests[3]?.resolve(jsonRes({ settings: settings({ pace: 'fast' }) }))
    await flushSettings()

    // Natural trigger: the initial read fails and arms the 250ms read-retry
    // timer; the user saves while the timer is armed, and the timer's GET is
    // issued while the save POST is still in flight.
    off()
    resetSettings()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const retryRequests: PendingRequest[] = []
    globalThis.fetch = (url, options = {}) => new Promise<Response>((resolve, reject) => {
      retryRequests.push({
        url: normalizedPath(url),
        method: options.method ?? 'GET',
        body: parseBodyRecord(options),
        resolve,
        reject,
      })
    })
    const retrySeen: SettingsViewState[] = []
    off = subscribeSettings(WORKSPACE, snapshot => retrySeen.push(snapshot))
    assert.equal(retryRequests.length, 1)
    retryRequests[0]?.resolve(jsonRes({ error: 'temporary', code: 'settings-error' }, 500))
    await flushSettings()
    assert.match(retrySeen[retrySeen.length - 1]?.error ?? '', /temporary/)

    const retrySave = saveSettings(WORKSPACE, runSettings({ pace: 'fast' }))
    await flushSettings()
    assert.equal(retryRequests[1]?.method, 'POST')
    await vi.advanceTimersByTimeAsync(300)
    await flushSettings()
    assert.equal(retryRequests.length, 3, 'the read-retry timer GET is issued while the save POST is still in flight')
    assert.equal(retryRequests[2]?.method, 'GET')

    retryRequests[1]?.resolve(jsonRes({ settings: settings({ pace: 'fast' }) }))
    await retrySave
    await flushSettings()
    retryRequests[2]?.resolve(jsonRes({ settings: settings({ pace: 'auto' }) }))
    await flushSettings()
    const retryAfter = retrySeen[retrySeen.length - 1]
    assert.equal(retryAfter?.settings?.pace, 'fast', 'the read-retry timer must not revert the saved settings')
    assert.equal(retryAfter?.saved, true, 'the save remains acknowledged')
  } finally {
    vi.useRealTimers()
    off()
    globalThis.fetch = previousFetch
    resetSettings()
  }
})

test('a corrupt settings read falls back and never writes', async () => {
  const b = boot({ locale: 'en' })
  const calls: Array<{ url: string; method: string }> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET'
    const rawUrl = urlText(url)
    calls.push({ url: rawUrl, method })
    if (method === 'GET' && rawUrl.startsWith('bizsim/run-settings?')) {
      return jsonRes({ error: 'settings file is unreadable', code: 'settings-unreadable' }, 500)
    }
    if (method === 'POST') return jsonRes({ settings: settings() })
    throw new Error(`unexpected fetch: ${method} ${rawUrl}`)
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'entry' }, slotElement(b.entry, { ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} })),
      createElement('div', { id: 'tab' }, slotElement(b.tab, sessionProps())),
    ))
    await settleAct()
    assert.match(mounted.container.querySelector('#entry')?.textContent ?? '', /Settings · Unavailable/)
    assert.equal(
      calls.filter(call => call.method === 'POST').length,
      0,
      'a failed read must not be written back',
    )
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
  }
})

test('default DSH internal workspace does not trigger unreadable run-settings error badge', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-default-ws-'))
  const defaultWs = path.join(tmpHome, 'workspaces', 'default')
  fs.mkdirSync(defaultWs, { recursive: true })
  const prevHome = process.env.DSH_HOME
  const prevBsimHome = process.env.BSIM_HOME
  process.env.DSH_HOME = tmpHome
  delete process.env.BSIM_HOME
  const routes = makeRouteRegistry()
  const handler = routes.get('/bizsim/run-settings')
  assert.ok(handler)
  const b = boot({ locale: 'en' })
  const calls: Array<{ url: string; method: string }> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: urlText(url), method: options.method ?? 'GET' })
    return invokeRoute(handler, url, options)
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'entry' }, slotElement(b.entry, { ...propsWithCwd(defaultWs), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} })),
      createElement('div', { id: 'tab' }, slotElement(b.tab, { ...propsWithCwd(defaultWs), locale: () => 'en' })),
    ))
    await settleAct()
    const entryText = mounted.container.querySelector('#entry')?.textContent ?? ''
    const tabText = mounted.container.querySelector('#tab')?.textContent ?? ''
    assert.doesNotMatch(entryText, /Unavailable|未读取/, 'default DSH workspace must not show unreadable error badge')
    assert.match(entryText, /^Settings/, 'default DSH workspace renders neutral Settings label')
    assert.match(tabText, /No workspace/, 'SettingsTab explains no project workspace is chosen yet')
    assert.doesNotMatch(tabText, /Unavailable|inside the DSH home/, 'SettingsTab must not show DSH-home 400 error')
    assert.equal(calls.filter(call => call.method === 'POST').length, 0, 'must not write into DSH home')
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    if (prevBsimHome === undefined) delete process.env.BSIM_HOME
    else process.env.BSIM_HOME = prevBsimHome
    fs.rmSync(tmpHome, { recursive: true, force: true })
  }
})

test('DSH Documents default-workspace and directories containing .desk/state.json are handled cleanly', async () => {
  const tmpDocs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-docs-ws-'))
  const docsDefaultWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-workspace')
  fs.mkdirSync(path.join(docsDefaultWs, '.desk'), { recursive: true })
  fs.writeFileSync(path.join(docsDefaultWs, '.desk', 'state.json'), '{"panel":"closed"}')
  const projectWithDesk = path.join(tmpDocs, 'real-project')
  fs.mkdirSync(path.join(projectWithDesk, '.desk'), { recursive: true })
  fs.writeFileSync(path.join(projectWithDesk, '.desk', 'state.json'), '{"panel":"open"}')
  const routes = makeRouteRegistry()
  const handler = routes.get('/bizsim/run-settings')
  assert.ok(handler)
  const b = boot({ locale: 'en' })
  const previousFetch = globalThis.fetch
  globalThis.fetch = (url, options = {}) => invokeRoute(handler, url, options)
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  let projMounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'entry' }, slotElement(b.entry, { ...propsWithCwd(docsDefaultWs), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} })),
      createElement('div', { id: 'tab' }, slotElement(b.tab, { ...propsWithCwd(docsDefaultWs), locale: () => 'en' })),
    ))
    await settleAct()
    const entryText = mounted.container.querySelector('#entry')?.textContent ?? ''
    const tabText = mounted.container.querySelector('#tab')?.textContent ?? ''
    assert.doesNotMatch(entryText, /Unavailable|未读取/, 'Documents default-workspace must not show unreadable badge')
    assert.match(entryText, /^Settings/)
    assert.match(tabText, /No workspace/, 'SettingsTab guides user to open a project folder')
    assert.doesNotMatch(tabText, /is a run set|Unavailable/, 'Documents default-workspace with .desk/state.json must not fail with run-set error')

    projMounted = await mountReal(slotElement(b.tab, { ...propsWithCwd(projectWithDesk), locale: () => 'en' }))
    await settleAct()
    assert.doesNotMatch(projMounted.text(), /is a run set|Unavailable/, 'regular project with .desk/state.json must load default settings cleanly')
  } finally {
    if (projMounted) await projMounted.unmount()
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    fs.rmSync(tmpDocs, { recursive: true, force: true })
  }
})

test('default-bsim-workspace supports run-settings + locale sync and default-workspace offers one-click switch', async () => {
  const tmpDocs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-default-bsim-ws-'))
  const docsGenericWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-workspace')
  const docsBsimWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-bsim-workspace')
  fs.mkdirSync(docsGenericWs, { recursive: true })
  fs.mkdirSync(docsBsimWs, { recursive: true })
  const openedWorkspaces: Array<{ workspaceId?: string; options?: Record<string, unknown> }> = []
  const registry = {
    list: () => [],
    resolveByPath: async () => undefined,
    create: async (target: string) => ({ id: 'ws-bsim-1', path: fs.realpathSync(target), title: path.basename(target), sessionIds: [] }),
  }
  const routes = makeRouteRegistry(undefined, { workspaceRegistry: registry })
  const settingsHandler = routes.get('/bizsim/run-settings')
  const defaultWsHandler = routes.get('/bizsim/workspace/default')
  assert.ok(settingsHandler)
  assert.ok(defaultWsHandler, 'bizsim/workspace/default route must exist')

  const prevDocs = process.env.BSIM_DOCUMENTS_DIR
  process.env.BSIM_DOCUMENTS_DIR = path.join(tmpDocs, 'Documents')
  const b = boot({
    locale: 'en',
    uiWorkspace: {
      openWorkspace: async (workspaceId, _beforeOpen, options) => {
        openedWorkspaces.push({
          ...(workspaceId !== undefined ? { workspaceId } : {}),
          ...(options !== undefined ? { options } : {}),
        })
      },
    },
  })
  const calls: Array<{ url: string; method: string }> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const rawUrl = urlText(url)
    calls.push({ url: rawUrl, method: options.method ?? 'GET' })
    const handler = rawUrl.startsWith('bizsim/workspace/default') ? defaultWsHandler : settingsHandler
    return invokeRoute(handler, url, options)
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  let genericMounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    // 1. default-bsim-workspace reads/writes settings and syncs locale: 'en'
    mounted = await mountReal(createElement(
      React.Fragment,
      null,
      createElement('div', { id: 'entry' }, slotElement(b.entry, { ...propsWithCwd(docsBsimWs), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} })),
      createElement('div', { id: 'tab' }, slotElement(b.tab, { ...propsWithCwd(docsBsimWs), locale: () => 'en' })),
    ))
    await settleAct()
    assert.match(mounted.container.querySelector('#entry')?.textContent ?? '', /Settings · Auto/, 'default-bsim-workspace must load settings normally')
    assert.doesNotMatch(mounted.container.querySelector('#tab')?.textContent ?? '', /No workspace/, 'default-bsim-workspace must render the settings form')
    const persistedRaw: unknown = JSON.parse(fs.readFileSync(path.join(docsBsimWs, 'runs', '_run-settings.json'), 'utf8'))
    assert.ok(isRecord(persistedRaw))
    assert.equal(persistedRaw.locale, 'en', 'interface locale must persist into default-bsim-workspace/runs/_run-settings.json')

    // 2. generic default-workspace renders one-click switch button wired through registration.mjs
    genericMounted = await mountReal(slotElement(b.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }))
    await settleAct()
    const switchBtn = Array.from(genericMounted.container.querySelectorAll('button'))
      .find(node => /default-bsim-workspace/.test(node.textContent ?? ''))
    assert.ok(switchBtn, 'SettingsTab on generic default-workspace must offer one-click switch to default-bsim-workspace')
    await React.act(async () => {
      switchBtn.click()
      await flushMicro()
    })
    assert.ok(calls.some(call => call.url === 'bizsim/workspace/default' && call.method === 'POST'))
    assert.deepEqual(openedWorkspaces, [{ workspaceId: 'ws-bsim-1', options: { agentPreset: 'lead' } }])
  } finally {
    if (genericMounted) await genericMounted.unmount()
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    if (prevDocs === undefined) delete process.env.BSIM_DOCUMENTS_DIR; else process.env.BSIM_DOCUMENTS_DIR = prevDocs
    fs.rmSync(tmpDocs, { recursive: true, force: true })
  }
})

test('SettingsTab renders profile-configured defaultWorkspaceName from GET /bizsim/workspace on its switch button', async () => {
  const tmpDocs = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-custom-name-'))
  const docsGenericWs = path.join(tmpDocs, 'Documents', 'deepseek-harness', 'default-workspace')
  fs.mkdirSync(docsGenericWs, { recursive: true })
  const openedWorkspaces: Array<{ workspaceId?: string; options?: Record<string, unknown> }> = []
  const registry = {
    list: () => [],
    resolveByPath: async () => undefined,
    create: async (target: string) => ({ id: 'ws-acme-1', path: fs.realpathSync(target), title: path.basename(target), sessionIds: [] }),
  }
  const routes = makeRouteRegistry(
    { defaultWorkspace: { directoryName: 'acme-bsim-workspace', documentsDir: path.join(tmpDocs, 'Documents') } },
    { workspaceRegistry: registry },
  )
  const b = boot({
    locale: 'en',
    uiWorkspace: {
      openWorkspace: async (workspaceId, _beforeOpen, options) => {
        openedWorkspaces.push({
          ...(workspaceId !== undefined ? { workspaceId } : {}),
          ...(options !== undefined ? { options } : {}),
        })
      },
    },
  })
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const pathname = normalizedPath(url).split('?')[0] ?? ''
    const handler = routes.get(pathname)
    assert.ok(handler, `unhandled route: ${pathname}`)
    return invokeRoute(handler, url, options)
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(slotElement(b.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }))
    await settleAct()
    const btn = Array.from(mounted.container.querySelectorAll('button'))
      .find(node => /Use acme-bsim-workspace/.test(node.textContent ?? ''))
    assert.ok(btn, `expected switch button with profile-configured name 'Use acme-bsim-workspace', got: ${mounted.text()}`)
    await React.act(async () => {
      b.setLocale('zh')
      await flushMicro()
    })
    const zhBtn = Array.from(mounted.container.querySelectorAll('button'))
      .find(node => /使用 acme-bsim-workspace/.test(node.textContent ?? ''))
    assert.ok(zhBtn, `expected zh switch button '使用 acme-bsim-workspace', got: ${mounted.text()}`)
    await React.act(async () => {
      zhBtn.click()
      await flushMicro()
    })
    assert.deepEqual(openedWorkspaces, [{ workspaceId: 'ws-acme-1', options: { agentPreset: 'lead' } }])
  } finally {
    if (mounted) await mounted.unmount()
    b.disposeEffects()
    globalThis.fetch = previousFetch
    fs.rmSync(tmpDocs, { recursive: true, force: true })
  }
})

test('useDefaultWorkspaceName does not poison cache on HTTP error, drops stale responses across reset, and skips fetch without switch handler', async () => {
  const docsGenericWs = '/tmp/Documents/deepseek-harness/default-workspace'
  const previousFetch = globalThis.fetch

  // 1. No switch handler -> SettingsTab must not fetch /bizsim/workspace
  const bNoSwitch = boot({ locale: 'en', omitSwitchHandler: true })
  const noSwitchUrls: string[] = []
  globalThis.fetch = async (url) => {
    const rawUrl = urlText(url)
    noSwitchUrls.push(rawUrl)
    if (rawUrl.startsWith('bizsim/run-settings')) {
      return jsonRes({ settings: null, code: 'dsh-default-workspace' })
    }
    return jsonRes({ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' })
  }
  {
    const m = await mountReal(slotElement(bNoSwitch.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }))
    try {
      await settleAct()
      assert.equal(noSwitchUrls.filter(u => u === 'bizsim/workspace').length, 0, 'SettingsTab without switch handler must not fetch /bizsim/workspace')
    } finally {
      await m.unmount()
      bNoSwitch.disposeEffects()
    }
  }

  // 2. Non-OK /bizsim/workspace response must not poison the cache; next mount recovers
  let wsAttempts = 0
  const makeSwitchBoot = () => boot({ locale: 'en', uiWorkspace: { openWorkspace: async () => {} } })
  const bRetry1 = makeSwitchBoot()
  globalThis.fetch = async (url) => {
    const rawUrl = urlText(url)
    if (rawUrl.startsWith('bizsim/run-settings')) {
      return jsonRes({ settings: null, code: 'dsh-default-workspace' })
    }
    if (rawUrl === 'bizsim/workspace') {
      wsAttempts += 1
      return wsAttempts === 1
        ? jsonRes({ error: 'unavailable' }, 503)
        : jsonRes({ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' })
    }
    return jsonRes({})
  }
  {
    const m1 = await mountReal(slotElement(bRetry1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }))
    try {
      await settleAct()
      assert.equal(wsAttempts, 1)
      assert.match(m1.text(), /Use default-bsim-workspace/)
      // Unmount and re-mount within the same module instance (without resetSettings) must retry because 503 was not cached
      await m1.unmount()
      const m2 = await mountReal(slotElement(bRetry1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }))
      try {
        await settleAct()
        assert.equal(wsAttempts, 2, 'subsequent mount retries after non-OK /bizsim/workspace')
        assert.match(m2.text(), /Use acme-bsim-workspace/)
      } finally {
        await m2.unmount()
      }
    } finally {
      bRetry1.disposeEffects()
    }
  }

  // 3. In-flight /bizsim/workspace response resolving after fiber reset must be dropped on the same module instance
  let resolveStale: ((res: Response) => void) | undefined
  const stalePromise = new Promise<Response>((resolve) => { resolveStale = resolve })
  let phase = 'stale'
  const bGen1 = makeSwitchBoot()
  globalThis.fetch = async (url) => {
    const rawUrl = urlText(url)
    if (rawUrl.startsWith('bizsim/run-settings')) {
      return jsonRes({ settings: null, code: 'dsh-default-workspace' })
    }
    if (rawUrl === 'bizsim/workspace') {
      if (phase === 'stale') return stalePromise
      return jsonRes({ workspace: null, exists: false, defaultWorkspaceName: 'fresh-bsim-workspace' })
    }
    return jsonRes({})
  }
  {
    const mGen = await mountReal(slotElement(bGen1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }))
    try {
      await settleAct()
      // Reset plugin effects (invokes resetSettings -> resetDefaultWorkspaceName) while stale request is still in flight
      phase = 'fresh'
      bGen1.disposeEffects()
      await mGen.unmount()
      resolveStale?.(jsonRes({ workspace: null, exists: false, defaultWorkspaceName: 'stale-ws' }))
      await flushSettings()
      const mFresh = await mountReal(slotElement(bGen1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }))
      try {
        await settleAct()
        assert.match(mFresh.text(), /Use fresh-bsim-workspace/, 'stale in-flight /bizsim/workspace response must not poison post-reset cache')
      } finally {
        await mFresh.unmount()
      }
    } finally {
      bGen1.disposeEffects()
      globalThis.fetch = previousFetch
    }
  }
})

// BUG-434 regression
test('SettingsEntry pace menu flips to right-aligned placement when opened near right viewport edge', async () => {
  resetSettings()
  const prevInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')
  const origFetch = globalThis.fetch
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    withPrimitives({ Button: mockButton, MenuSurface: mockMenuSurface })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 })
    globalThis.fetch = async () => jsonRes({ settings: settings({ pace: 'auto' }) })

    mounted = await mountReal(createElement(SettingsEntry, { t: zhT, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} }))
    await settleAct()
    const root = mounted.container.querySelector<HTMLElement>('.bsim-entry-split')
    assert.ok(root, 'SettingsEntry root must hold containerRef')
    const makeRect = (left: number, right: number): DOMRect => ({
      left, right, top: 700, bottom: 728, width: right - left, height: 28, x: left, y: 700,
      toJSON: () => ({}),
    })
    // Place container near right edge of 390px viewport (left: 253, right: 353 -> left+152=405 > 390)
    root.getBoundingClientRect = () => makeRect(253, 353)
    const toggle = mounted.container.querySelector<HTMLButtonElement>('.bsim-pace-toggle')
    assert.ok(toggle)
    await React.act(async () => {
      toggle.click()
      await flushMicro()
    })
    const menu = mounted.container.querySelector<HTMLElement>('.bsim-pace-menu')
    assert.ok(menu, 'pace menu must render when open')
    assert.match(menu.className, /\bbsim-pace-menu--end\b/, 'pace menu near right edge must flip to bsim-pace-menu--end')

    // Boundary: near left edge (left: 16, right: 116) stays default left-aligned without --end
    root.getBoundingClientRect = () => makeRect(16, 116)
    await React.act(async () => {
      toggle.click() // close
      await flushMicro()
    })
    await React.act(async () => {
      toggle.click() // re-open at left edge
      await flushMicro()
    })
    const leftMenu = mounted.container.querySelector<HTMLElement>('.bsim-pace-menu')
    assert.ok(leftMenu)
    assert.doesNotMatch(leftMenu.className, /\bbsim-pace-menu--end\b/)
  } finally {
    if (mounted) await mounted.unmount()
    if (prevInnerWidth) Object.defineProperty(window, 'innerWidth', prevInnerWidth)
    else Reflect.deleteProperty(window, 'innerWidth')
    globalThis.fetch = origFetch
    setDshPrimitives(null)
    resetSettings()
  }
})

// BUG-460 regression
test('settingsEntryLabel falls back to persisted or auto pace while custom draft text is empty', () => {
  const tZh = zhT
  const tEn = enT
  // 1. Direct view object with empty custom draft -> falls back to auto (never claims "Custom" on disk)
  assert.equal(
    settingsEntryLabel(tEn, makeSettingsView({ settings: { pace: 'custom', pace_text: '' } })),
    'Settings · Auto',
  )
  // 2. When view.persisted carries previously saved 'fast', empty custom draft preserves 'Fast'
  assert.equal(
    settingsEntryLabel(tZh, makeSettingsView({
      settings: { pace: 'custom', pace_text: '   ' },
      persisted: { pace: 'fast', pace_text: '' },
    })),
    '设置 · 快',
  )
  // 3. Boundary: non-empty custom pace_text shows Custom
  assert.equal(
    settingsEntryLabel(tEn, makeSettingsView({ settings: { pace: 'custom', pace_text: 'Prioritize churn' } })),
    'Settings · Custom',
  )
})

// BUG-470 regression
test('slash /pace command honors session.cwd fallback and rejects dsh-default-workspace before saving', async () => {
  resetSettings()
  const origFetch = globalThis.fetch
  try {
    withPrimitives(null)
    const cmds: Array<Record<string, unknown>> = []
    const fetchUrls: Array<{ url: string; method: string; body: BodyInit | null }> = []
    globalThis.fetch = async (url, init) => {
      fetchUrls.push({ url: normalizedPath(url), method: init?.method || 'GET', body: init?.body || null })
      return jsonRes({ settings: settings({ pace: 'fast' }) })
    }
    const fakeCtx = makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      inject: (deps, fn) => {
        if (deps.includes('commandUi')) {
          fn(makePluginCtx({
            get: k => (k === 'commandUi' ? { register: (def: Record<string, unknown>) => { cmds.push(def); return () => {} } } : null),
          }))
        }
      },
    })
    mountEnhancements(fakeCtx, enT)
    const rawPace = cmds.find(c => c.name === 'pace')
    assert.ok(rawPace && isRecord(rawPace.ui), 'pace slash command must register')
    assert.ok(isPaceAvailableFn(rawPace.available) && isPaceSelectFn(rawPace.ui.onSelect))
    const paceAvailable = rawPace.available
    const paceOnSelect = rawPace.ui.onSelect

    // 1. session.cwd fallback works even when sessions.list does not contain s-unlisted
    assert.equal(paceAvailable({ sessionId: 's-unlisted', cwd: WORKSPACE }), true)
    await paceOnSelect({ id: 'fast' }, { sessionId: 's-unlisted', cwd: WORKSPACE })
    assert.equal(fetchUrls.filter(f => f.method === 'POST').length, 1, 'valid project workspace /pace must save via POST')

    // 2. dsh-default-workspace fails closed before mutating cache or issuing POST /bizsim/run-settings
    fetchUrls.length = 0
    const dshDefault = '/ext/Documents/deepseek-harness/default-workspace'
    await assert.rejects(
      () => Promise.resolve().then(() => paceOnSelect({ id: 'fast' }, { sessionId: 's-dsh', cwd: dshDefault })),
      /general space|dedicated BizSim space/i,
    )
    assert.equal(fetchUrls.length, 0, 'dsh-default-workspace /pace must not issue POST /bizsim/run-settings')
  } finally {
    globalThis.fetch = origFetch
    resetSettings()
  }
})

test('BUG-550: settingsEntryLabel keeps persisted pace until POST succeeds and Enter commits non-empty custom draft', async () => {
  resetSettings()
  const tEn = enT
  assert.equal(
    settingsEntryLabel(tEn, makeSettingsView({
      persisted: { pace: 'auto', pace_text: '' },
      settings: { pace: 'custom', pace_text: '3 days sprint' },
    })),
    'Settings · Auto',
    'uncommitted custom draft must not claim Custom in SettingsEntry before POST succeeds',
  )

  const origFetch = globalThis.fetch
  const posted: Array<Record<string, unknown>> = []
  globalThis.fetch = async (url, init) => {
    if (urlText(url).includes('bizsim/run-settings') && init?.method === 'POST') {
      const body = parseBodyRecord(init)
      if (body) posted.push(body)
      return jsonRes({ settings: body?.settings })
    }
    return jsonRes({ settings: settings({ pace: 'auto' }) })
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    withPrimitives({ Input: mockInput })
    const useSess = makeUseSessions({ s550: { cwd: '/tmp/ws-550' } })
    mounted = await mountReal(createElement(SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess }))
    await settleAct()
    const customBtn = radioButton(mounted.container, 'pace', 'custom')
    assert.ok(customBtn)
    await React.act(async () => {
      customBtn.click()
      await flushMicro()
    })
    const input = mounted.container.querySelector<HTMLInputElement>('input')
    assert.ok(input)
    await changeInput(input, 'Deep 3d')
    assert.equal(posted.length, 0, 'typing alone must not POST settings')
    await React.act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await flushMicro()
    })
    assert.equal(posted.length, 1, 'pressing Enter on non-empty custom text must POST settings')
    const postedSettings = recordProp(posted[0], 'settings')
    assert.equal(postedSettings?.pace, 'custom')
    assert.equal(postedSettings?.pace_text, 'Deep 3d')
  } finally {
    if (mounted) await mounted.unmount()
    setDshPrimitives(null)
    globalThis.fetch = origFetch
    resetSettings()
  }
})

test('BUG-558: SettingsTab custom DshInput omits bsim-input double padding and shell CSS scopes border to input.bsim-input', async () => {
  resetSettings()
  assert.doesNotMatch(SURFACE_CSS, /\.bsim-field input\s*,/, 'SURFACE_CSS must not style bare .bsim-field input inside native DshInput')
  assert.match(SURFACE_CSS, /\.bsim-field input\.bsim-input\s*,/, 'SURFACE_CSS must scope border/padding strictly to fallback input.bsim-input')

  const origFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ settings: settings({ pace: 'custom', pace_text: 'x' }) })
  const inputPropsSeen: Array<InputHTMLAttributes<HTMLInputElement>> = []
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    setDshPrimitives({
      Input: (p: InputHTMLAttributes<HTMLInputElement>) => {
        inputPropsSeen.push(p)
        return createElement('span', { className: p.className }, createElement('input', { value: p.value, onChange: () => {} }))
      },
    })
    const useSess = makeUseSessions({ s558: { cwd: '/tmp/ws-558' } })
    mounted = await mountReal(createElement(SettingsTab, { t: k => k, sessionId: 's558', useSessions: useSess }))
    await settleAct()
    assert.ok(inputPropsSeen.length >= 1, 'custom DshInput must mount PRIMITIVES.Input')
    assert.doesNotMatch(inputPropsSeen[0]?.className ?? '', /\bbsim-input\b/, 'host PRIMITIVES.Input must not receive duplicate bsim-input outer padding class')
  } finally {
    if (mounted) await mounted.unmount()
    setDshPrimitives(null)
    globalThis.fetch = origFetch
    resetSettings()
  }
})

test('BUG-571: SettingsTab rolls back failed POST selection and renders error banner and retry buttons on save/load failures', async () => {
  resetSettings()
  const origFetch = globalThis.fetch
  let failGet = false
  let failPost = true
  let postCount = 0
  let getCount = 0
  globalThis.fetch = async (url, init) => {
    if (urlText(url).includes('bizsim/run-settings') && init?.method === 'POST') {
      postCount += 1
      if (failPost) return jsonRes({ error: 'disk readonly' }, 500)
      const body = parseBodyRecord(init)
      return jsonRes({ settings: body?.settings })
    }
    getCount += 1
    if (failGet) return jsonRes({ error: 'read err' }, 500)
    return jsonRes({ settings: settings({ pace: 'auto' }) })
  }
  const tEn = enT
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  let errMounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    withPrimitives(null)
    const useSess = makeUseSessions({ s571: { cwd: '/tmp/ws-571' } })
    mounted = await mountReal(createElement(SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess }))
    await settleAct()
    const slowBtn = radioButton(mounted.container, 'pace', 'slow')
    assert.ok(slowBtn)
    await React.act(async () => {
      slowBtn.click()
      await flushMicro()
    })
    const slowAfter = radioButton(mounted.container, 'pace', 'slow')
    const autoAfter = radioButton(mounted.container, 'pace', 'auto')
    assert.equal(slowAfter?.getAttribute('aria-checked'), 'false', 'failed POST must roll back slow radio selection')
    assert.equal(autoAfter?.getAttribute('aria-checked'), 'true', 'failed POST must restore persisted auto selection')
    const errBox = mounted.container.querySelector('.bsim-state--error')
    assert.ok(errBox, 'failed POST must render visible bsim-state--error banner')
    const retrySaveBtn = errBox.querySelector<HTMLButtonElement>('button')
    assert.ok(retrySaveBtn, 'failed POST error banner must include retry button')
    failPost = false
    await React.act(async () => {
      retrySaveBtn.click()
      await flushMicro()
    })
    const slowRecovered = radioButton(mounted.container, 'pace', 'slow')
    assert.equal(postCount, 2)
    assert.equal(slowRecovered?.getAttribute('aria-checked'), 'true', 'retrying failed POST applies slow selection cleanly')

    // GET failure path also provides manual retry button
    resetSettings()
    failGet = true
    const useSessB = makeUseSessions({ s571b: { cwd: '/tmp/ws-571b' } })
    errMounted = await mountReal(createElement(SettingsTab, { t: tEn, sessionId: 's571b', useSessions: useSessB }))
    await settleAct()
    const retryLoadBtn = errMounted.container.querySelector<HTMLButtonElement>('button')
    assert.ok(retryLoadBtn, 'failed GET SettingsTab must offer retry button')
    failGet = false
    const beforeRetryGet = getCount
    await React.act(async () => {
      retryLoadBtn.click()
      await flushMicro()
    })
    assert.ok(getCount > beforeRetryGet, 'GET retry button reloads settings')
  } finally {
    if (errMounted) await errMounted.unmount()
    if (mounted) await mounted.unmount()
    globalThis.fetch = origFetch
    resetSettings()
  }
})

test('BUG-580/584 boundaries: whitespace/event.target blur rollback, failedPatch cross-tab retry, overlapping writeChain rollback, hydrated choosePace, and cross-tab listeners', async () => {
  const { readRunSettingsResult, writeRunSettings } = await import('../../packages/bizsim-pack/src/lib/run-settings.ts')
  const { updateSettings } = await import('../../packages/bizsim-pack/src/client/contract/settings.ts')
  resetSettings()
  const origFetch = globalThis.fetch
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-580-584-edge-'))
  writeRunSettings(ws, { pace: 'custom', pace_text: '3 days', evidence: 'auto', output: 'auto', locale: 'zh' })

  const readOkSettings = (wsDir: string) => {
    const res = readRunSettingsResult(wsDir)
    assert.ok(res.ok)
    return res.settings
  }
  const tEn = enT

  // 1. Whitespace blur & cleared prior-custom restoration + live event.target.value read
  {
    let posts = 0
    globalThis.fetch = async (url, init) => {
      if (urlText(url).includes('bizsim/run-settings') && init?.method === 'POST') {
        posts += 1
        const body = parseBodyRecord(init)
        const targetWs = typeof body?.workspace === 'string' ? body.workspace : ws
        return jsonRes({ settings: writeRunSettings(targetWs, body?.settings) })
      }
      return jsonRes({ settings: readOkSettings(ws) })
    }
    withPrimitives(null)
    const useSessBlur = makeUseSessions({ 's-blur': { cwd: ws } })
    const m1 = await mountReal(createElement(SettingsTab, { t: tEn, sessionId: 's-blur', useSessions: useSessBlur }))
    try {
      await settleAct()
      // Whitespace via live event.target.value before React re-render restores persisted custom '3 days'
      let paceInput = m1.container.querySelector<HTMLInputElement>('input[type="text"]')
      assert.ok(paceInput)
      await blurInput(paceInput, '   ')
      paceInput = m1.container.querySelector<HTMLInputElement>('input[type="text"]')
      assert.ok(paceInput)
      assert.equal(paceInput.value, '3 days', 'whitespace blur restores previously persisted custom text')
      assert.equal(posts, 0)

      // Non-empty event.target.value on blur saves even before React re-render commits change
      await blurInput(paceInput, '5 days')
      assert.equal(readOkSettings(ws).pace_text, '5 days')

      // Evidence custom empty blur rolls back to persisted auto
      const evCustom = radioButton(m1.container, 'evidence', 'custom')
      assert.ok(evCustom)
      await React.act(async () => {
        evCustom.click()
        await flushMicro()
      })
      const evInputs = m1.container.querySelectorAll<HTMLInputElement>('input[type="text"]')
      const evInput = evInputs[evInputs.length - 1]
      assert.ok(evInput)
      await blurInput(evInput, '')
      const evAuto = radioButton(m1.container, 'evidence', 'auto')
      assert.equal(evAuto?.getAttribute('aria-checked'), 'true', 'empty custom blur on evidence rolls back to auto')
    } finally {
      await m1.unmount()
      resetSettings()
    }
  }

  // 2. failedPatch Retry merges over another tab's write + updateSettings clears stale failedPatch/saveError
  //    + overlapping writeChain #1 win / #2 fail
  {
    let failPostCount = 0
    const firstGate: { release: (() => void) | null } = { release: null }
    let holdFirst = false
    globalThis.fetch = async (url, init) => {
      if (urlText(url).includes('bizsim/run-settings') && init?.method === 'POST') {
        const body = parseBodyRecord(init)
        const bodySettings = recordProp(body, 'settings')
        const targetWs = typeof body?.workspace === 'string' ? body.workspace : ws
        if (holdFirst && bodySettings?.output === 'brief') {
          holdFirst = false
          await new Promise<void>((r) => { firstGate.release = r })
          return jsonRes({ settings: writeRunSettings(targetWs, bodySettings) })
        }
        if (failPostCount > 0) {
          failPostCount -= 1
          return jsonRes({ error: 'boom' }, 500)
        }
        return jsonRes({ settings: writeRunSettings(targetWs, bodySettings) })
      }
      return jsonRes({ settings: readOkSettings(ws) })
    }
    withPrimitives(null)
    const useSessRetry = makeUseSessions({ 's-retry': { cwd: ws } })
    const m2 = await mountReal(createElement(SettingsTab, { t: tEn, sessionId: 's-retry', useSessions: useSessRetry }))
    try {
      await settleAct()

      // Fail saving output=one_pager, another tab updates pace=fast, then click Retry -> both pace=fast and output=one_pager persist
      failPostCount = 1
      await React.act(async () => {
        radioButton(m2.container, 'output', 'one_pager')?.click()
        await flushMicro()
      })
      writeRunSettings(ws, { pace: 'fast' })
      const retryBtn = Array.from(m2.container.querySelectorAll<HTMLButtonElement>('button'))
        .find(n => (n.textContent ?? '').includes('Retry'))
      assert.ok(retryBtn, 'failed save renders retry button')
      await React.act(async () => {
        retryBtn.click()
        await flushMicro()
      })
      const afterRetry = readOkSettings(ws)
      assert.equal(afterRetry.pace, 'fast', 'cross-tab pace=fast survives failedPatch retry')
      assert.equal(afterRetry.output, 'one_pager', 'retried failedPatch applies')

      // Overlapping writeChain: write #1 (output=brief) succeeds while #2 (output=board_memo) is queued & fails
      // -> rolls back to #1 ('brief'), not 'one_pager'
      holdFirst = true
      await React.act(async () => {
        radioButton(m2.container, 'output', 'brief')?.click()
        failPostCount = 1
        radioButton(m2.container, 'output', 'board_memo')?.click()
        await flushMicro()
      })
      await React.act(async () => {
        firstGate.release?.()
        await flushMicro(12)
      })
      const briefAfterOverlap = radioButton(m2.container, 'output', 'brief')
      assert.equal(
        briefAfterOverlap?.getAttribute('aria-checked'),
        'true',
        'failed queued write #2 rolls back to succeeded write #1 instead of pre-#1 persisted state',
      )

      // Subsequent updateSettings clears saveError & failedPatch
      const snapBox: { current?: SettingsViewState } = {}
      const { subscribeSettings: subscribeRetry } = await import('../../packages/bizsim-pack/src/client/contract/settings.ts')
      const unsub = subscribeRetry(ws, (next) => { snapBox.current = next })
      const cur = snapBox.current
      assert.ok(cur?.saveError && cur.failedPatch)
      await React.act(async () => {
        updateSettings(ws, { ...cur.persisted })
        await flushMicro()
      })
      assert.equal(snapBox.current?.saveError, null)
      assert.equal(snapBox.current?.failedPatch, null)
      unsub()
    } finally {
      await m2.unmount()
      resetSettings()
    }
  }

  // 3. Cross-tab sync listeners (focus/storage/visibilitychange), suppression during custom draft, and cleanup + hydrated choosePace
  writeRunSettings(ws, { pace: 'auto', pace_text: '' })
  const winTracker = trackDomListeners(window, ['focus', 'storage'])
  const docTracker = trackDomListeners(document, ['visibilitychange'])
  const storageSpy = vi.spyOn(Storage.prototype, 'setItem')
  try {
    let gets = 0
    globalThis.fetch = async (url, init) => {
      if (urlText(url).includes('bizsim/run-settings') && init?.method === 'POST') {
        const body = parseBodyRecord(init)
        const targetWs = typeof body?.workspace === 'string' ? body.workspace : ws
        return jsonRes({ settings: writeRunSettings(targetWs, body?.settings) })
      }
      gets += 1
      return jsonRes({ settings: readOkSettings(ws) })
    }
    withPrimitives(null)
    const useSessSync = makeUseSessions({ 's-sync': { cwd: ws } })
    const m3 = await mountReal(createElement(SettingsTab, { t: tEn, sessionId: 's-sync', useSessions: useSessSync }))
    try {
      await settleAct()
      assert.ok(winTracker.count('focus') === 1 && winTracker.count('storage') === 1)

      // Other tab changes evidence=public_research; storage event triggers refresh
      writeRunSettings(ws, { evidence: 'public_research' })
      const getsBefore = gets
      await React.act(async () => {
        window.dispatchEvent(new StorageEvent('storage', { key: 'bizsim:run-settings:' + ws }))
        await flushMicro()
      })
      assert.equal(gets, getsBefore + 1, 'storage event refreshes clean cache')
      const pubBtn = radioButton(m3.container, 'evidence', 'public_research')
      assert.equal(pubBtn?.getAttribute('aria-checked'), 'true')

      // Suppress refresh while editing an empty custom draft
      await React.act(async () => {
        radioButton(m3.container, 'pace', 'custom')?.click()
        await flushMicro()
      })
      await React.act(async () => {
        window.dispatchEvent(new Event('focus'))
        await flushMicro()
      })
      assert.equal(gets, getsBefore + 1, 'focus refresh suppressed while empty custom draft is active')

      // Blur back to clean state, save emits storage notification, and unmount cleans listeners
      const inp = m3.container.querySelector<HTMLInputElement>('input[type="text"]')
      assert.ok(inp)
      await blurInput(inp, '')
      await React.act(async () => {
        radioButton(m3.container, 'pace', 'slow')?.click()
        await flushMicro()
      })
      assert.ok(
        storageSpy.mock.calls.some(([k]) => k === 'bizsim:run-settings:' + ws),
        'save broadcasts cross-tab storage ping',
      )
    } finally {
      await m3.unmount()
    }

    // Hydrated SettingsEntry.choosePace preserves another tab's evidence change
    // (mounted after SettingsTab unmounts so default 'zh' and 'en' locale sync do not ping-pong).
    writeRunSettings(ws, { evidence: 'named_human' })
    const entryMounted = await mountReal(createElement(SettingsEntry, { t: tEn, sessionId: 's-sync', useSessions: useSessSync, locale: () => 'en', open: () => {} }))
    try {
      await settleAct()
      await React.act(async () => {
        entryMounted.container.querySelector<HTMLButtonElement>('.bsim-pace-toggle')?.click()
        await flushMicro()
      })
      const mediumItem = Array.from(entryMounted.container.querySelectorAll<HTMLButtonElement>('button'))
        .find(n => (n.textContent ?? '').includes('Standard'))
      assert.ok(mediumItem)
      await React.act(async () => {
        mediumItem.click()
        await flushMicro()
      })
      assert.equal(readOkSettings(ws).evidence, 'named_human', 'hydrated choosePace preserves sibling evidence')
      assert.equal(readOkSettings(ws).pace, 'medium')
    } finally {
      await entryMounted.unmount()
      resetSettings()
    }
    assert.equal(winTracker.count('focus'), 0, 'unmount/reset removes cross-tab listeners')
    assert.equal(winTracker.count('storage'), 0)
    assert.equal(docTracker.count('visibilitychange'), 0)
  } finally {
    winTracker.restore()
    docTracker.restore()
    storageSpy.mockRestore()
    resetSettings()
    globalThis.fetch = origFetch
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

test('headless locale sync writes _run-settings.json without SettingsEntry mounted while SettingsEntry hides on blank sessions', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-headless-locale-'))
  const routes = makeRouteRegistry()
  const settingsHandler = routes.get('/bizsim/run-settings')
  assert.ok(settingsHandler)
  const origFetch = globalThis.fetch
  globalThis.fetch = (url, options = {}) => invokeRoute(settingsHandler, url, options)
  try {
    withPrimitives(null)
    let activeLocale = 'en'
    const localeListeners: Array<() => void> = []
    const disposers: Array<() => void> = []
    const ctx = makePluginCtx({
      effect: (fn) => {
        const d = fn()
        if (typeof d === 'function') disposers.push(d)
      },
      locale: {
        bind: () => k => k,
        register: () => () => {},
        getLocale: () => ({ active: activeLocale }),
        subscribe: (fn) => { localeListeners.push(fn); return () => {} },
      },
      sessions: {
        list: {
          getSnapshot: () => ({ ids: ['s-blank'], byId: { 's-blank': { id: 's-blank', cwd: ws, blank: true } } }),
          subscribe: () => () => {},
        },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'ws-hl', path: ws }], phase: 'ready', state: 'idle' }),
          subscribe: () => () => {},
        },
      },
      slots: { inject: (_n, cb) => cb(), register: () => () => {} },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      get: () => undefined,
    })
    const { apply: applyReg } = await import('../../packages/bizsim-pack/src/client/registration.tsx')
    applyReg(ctx)
    // Live locale change syncs headlessly without SettingsEntry mounted
    localeListeners.slice().forEach((fn) => { fn() })
    await flushSettings()
    const readPersistedLocale = () => {
      const parsed: unknown = JSON.parse(fs.readFileSync(path.join(ws, 'runs', '_run-settings.json'), 'utf8'))
      return isRecord(parsed) ? parsed.locale : undefined
    }
    assert.equal(readPersistedLocale(), 'en', 'initial locale update must sync headlessly without SettingsEntry mounted')

    activeLocale = 'zh'
    localeListeners.slice().forEach((fn) => { fn() })
    await flushSettings()
    assert.equal(readPersistedLocale(), 'zh', 'live locale switch must sync headlessly without SettingsEntry mounted')

    // SettingsEntry hides on blank === true sessions, renders on active non-blank sessions
    const blankMounted = await mountReal(createElement(SettingsEntry, {
      t: enT,
      sessionId: 's-blank',
      session: { id: 's-blank', blank: true, cwd: ws },
      locale: () => 'en',
      open: () => {},
    }))
    try {
      assert.equal(blankMounted.html(), '', 'SettingsEntry must stay hidden on blank sessions')
    } finally {
      await blankMounted.unmount()
    }

    const activeMounted = await mountReal(createElement(SettingsEntry, {
      t: enT,
      sessionId: 's-active',
      session: { id: 's-active', blank: false, cwd: ws },
      locale: () => 'en',
      open: () => {},
    }))
    try {
      await settleAct()
      assert.ok(activeMounted.container.querySelector('.bsim-entry-split'), 'SettingsEntry must remain visible on pre-H0 active sessions without a bound case')
    } finally {
      await activeMounted.unmount()
    }

    // Once a session binds an active BizSim case, SettingsEntry hides because run-settings only affect future H0 runs
    resetStore()
    const bound = storeEntry('session:s-bound-case')
    bound.started = true
    bound.data = { run: { id: 'case-live', path: `${ws}/runs/case-live` }, readiness: { state: 'not_ready' } }
    const boundMounted = await mountReal(createElement(SettingsEntry, {
      t: enT,
      sessionId: 's-bound-case',
      session: { id: 's-bound-case', blank: false, cwd: ws },
      locale: () => 'en',
      open: () => {},
    }))
    try {
      assert.equal(boundMounted.html(), '', 'SettingsEntry must hide on case-bound active sessions')
    } finally {
      await boundMounted.unmount()
      resetStore()
    }

    // Fault/degrade guard + clean dispose: missing sessions/workspaces or throwing getter never throws
    for (const d of disposers.splice(0)) d()
    resetSettings()
    assert.doesNotThrow(() => {
      mountEnhancements(makePluginCtx({
        effect: (fn) => {
          const d = fn()
          if (typeof d === 'function') d()
        },
        locale: {
          bind: () => k => k,
          register: () => () => {},
          getLocale: () => { throw new Error('locale getter fail') },
          subscribe: () => { throw new Error('subscribe fail') },
        },
        get: () => { throw new Error('service lookup fail') },
      }), k => k)
    })
  } finally {
    resetSettings()
    globalThis.fetch = origFetch
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

// BUG-620 regression
test('settingsEntryLabel and heroPaceLabel render bare settings entry on no-workspace instead of unread error', () => {
  const noWs = makeSettingsView({ error: 'no-workspace' })

  assert.equal(settingsEntryLabel(zhT, noWs), zhText('settings.entry'), 'settingsEntryLabel must show bare Settings on no-workspace (zh)')
  assert.equal(settingsEntryLabel(enT, noWs), enText('settings.entry'), 'settingsEntryLabel must show bare Settings on no-workspace (en)')
  assert.equal(heroPaceLabel(zhT, noWs), zhText('settings.entry'), 'heroPaceLabel must show bare Settings on no-workspace (zh)')
  assert.equal(heroPaceLabel(enT, noWs), enText('settings.entry'), 'heroPaceLabel must show bare Settings on no-workspace (en)')

  const realErr = makeSettingsView({ error: 'HTTP 500' })
  assert.equal(settingsEntryLabel(zhT, realErr), zhText('settings.entryUnread'))
  assert.equal(heroPaceLabel(zhT, realErr), zhText('settings.entryUnread'))

  const unavail = makeSettingsView({ unavailable: 'dsh-default-workspace' })
  assert.equal(settingsEntryLabel(zhT, unavail), zhText('settings.entry'))
  assert.equal(heroPaceLabel(zhT, unavail), zhText('settings.entry'))
})

// BUG-1038 regression
test('syncSettingsLocale retry preserves concurrent remote pace updates', async () => {
  resetSettings()
  vi.useFakeTimers()
  const remote = runSettings({ pace: 'auto', locale: 'zh' })
  let postCount = 0
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (_url, options = {}) => {
    const method = (options.method ?? 'GET').toUpperCase()
    if (method === 'GET') {
      return jsonRes({ settings: { ...remote } })
    }
    postCount += 1
    if (postCount === 1) {
      remote.pace = 'slow'
      return jsonRes({ error: 'transient' }, 500)
    }
    const body = parseBodyRecord(options)
    const sent = recordProp(body, 'settings') ?? {}
    Object.assign(remote, sent)
    return jsonRes({ settings: { ...remote } })
  }
  const off = subscribeSettings('/ws-bug1038', () => {})
  try {
    await vi.advanceTimersByTimeAsync(20)
    syncSettingsLocale('/ws-bug1038', 'en')
    await vi.advanceTimersByTimeAsync(20)
    await vi.advanceTimersByTimeAsync(700)
    assert.equal(remote.pace, 'slow', 'retry must merge remote pace instead of overwriting with stale auto')
    assert.equal(remote.locale, 'en')
  } finally {
    vi.useRealTimers()
    off()
    resetSettings()
    globalThis.fetch = prevFetch
  }
})

test('UX v10 SettingsTab, SettingsEntry, and root EngineCatalogSettingsSection expose bilingual 5-engine selection without custom', async () => {
  const { EngineCatalogSettingsSection } = await import('../../packages/bizsim-pack/src/client/settings/settings.tsx')
  resetSettings()
  const prevFetch = globalThis.fetch
  let disk = runSettings({ pace: 'fast', simulation_method: 'auto' })
  const posted: Array<Record<string, unknown>> = []
  globalThis.fetch = async (url, init = {}) => {
    const u = normalizedPath(url)
    const method = (init.method ?? 'GET').toUpperCase()
    if (u.includes('bizsim/methods')) {
      const { listSimulationMethodManifests } = await import('../../packages/bizsim-pack/src/shared/methods/manifests.generated.ts')
      return jsonRes({ methods: listSimulationMethodManifests() })
    }
    if (u.includes('bizsim/workspace')) {
      return jsonRes({ workspace: '/ws-v10', exists: true, defaultWorkspaceName: 'default-bsim-workspace' })
    }
    if (u.includes('bizsim/run-settings') && method === 'POST') {
      const body = parseBodyRecord(init)
      const s = recordProp(body, 'settings') ?? {}
      posted.push(s)
      const nextDisk: RunSettings = { ...disk }
      for (const [k, v] of Object.entries(s)) {
        if (typeof v === 'string' || v === null) nextDisk[k] = v
      }
      disk = nextDisk
      return jsonRes({ settings: disk })
    }
    if (u.includes('bizsim/run-settings')) {
      return jsonRes({ settings: disk })
    }
    return jsonRes({}, 404)
  }
  const openedSpecimens: string[] = []
  let mounted: Awaited<ReturnType<typeof mountReal>> | null = await mountReal(
    React.createElement(SettingsTab, {
      t: zhT,
      cwd: '/ws-v10',
      sessionId: 'sess-v10',
      locale: () => 'zh',
      onOpenSpecimen: (id: string) => { openedSpecimens.push(id) },
    }),
  )
  try {
    await vi.waitFor(() => {
      assert.ok(mounted?.container.querySelector('button[data-field="simulation_method"][data-value="auto"]'))
      assert.ok(mounted?.container.querySelector('button[data-field="simulation_method"][data-value="funnel-cohort"]'))
    })
    assert.equal(
      mounted.container.querySelector('button[data-field="simulation_method"][data-value="custom"]'),
      null,
      'simulation_method must never offer a custom option',
    )
    const funnelBtn = mounted.container.querySelector<HTMLButtonElement>('button[data-field="simulation_method"][data-value="funnel-cohort"]')
    assert.ok(funnelBtn)
    await React.act(async () => { funnelBtn.click() })
    await vi.waitFor(() => {
      assert.equal(disk.simulation_method, 'funnel-cohort')
    })
    const tryBtn = mounted.container.querySelector<HTMLButtonElement>('button[data-try-specimen="douyin-apparel-funnel"]')
    assert.ok(tryBtn, 'engine card must offer a Try real case button')
    await React.act(async () => { tryBtn.click() })
    assert.deepEqual(openedSpecimens, ['douyin-apparel-funnel'])

    // SettingsEntry label surfaces non-auto engine cleanly
    const labelWithEngine = settingsEntryLabel(zhT, makeSettingsView({
      settings: { pace: 'fast', simulation_method: 'funnel-cohort' },
      persisted: { pace: 'fast', simulation_method: 'funnel-cohort' },
    }))
    assert.match(labelWithEngine, /快/)
    assert.match(labelWithEngine, /投流获客与复购留存/)

    // Unmount zh SettingsTab before mounting root en section so locale syncs do not collide on the same workspace
    await mounted.unmount()
    mounted = null

    // Root-scoped EngineCatalogSettingsSection mounts cleanly without sessionId or SessionProvider
    const rootMounted = await mountReal(
      React.createElement(EngineCatalogSettingsSection, {
        t: enT,
        locale: () => 'en',
        onOpenSpecimen: (id: string) => { openedSpecimens.push(id) },
      }),
    )
    try {
      await vi.waitFor(() => {
        assert.ok(rootMounted.container.querySelector('[data-engine-catalog="root"]'))
      })
    } finally {
      await rootMounted.unmount()
    }
  } finally {
    if (mounted) await mounted.unmount()
    resetSettings()
    globalThis.fetch = prevFetch
  }
})
