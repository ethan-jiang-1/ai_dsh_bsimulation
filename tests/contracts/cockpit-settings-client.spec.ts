import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createElement, type InputHTMLAttributes, type ReactNode } from 'react'
import { Readable } from 'node:stream'
import {
  childrenOf,
  hooksRuntime,
  loadBundle,
  normalizeTree,
  settle,
  settleAll,
  stubFetch,
  withInertHooks,
  type HooksRuntime,
} from '../helpers/client-hooks.ts'
import { textOf as sharedTextOf, type TestNode } from '../helpers/client-bundle.ts'
import { registerCockpitRoutes, type CockpitRouteRequest, type CockpitRouteResponse, type RegisterCockpitRoutesOptions } from '../../packages/bizsim-pack/src/cockpit/routes.ts'
import { loadSettings, saveSettings, subscribeSettings, syncSettingsLocale, resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { entry as storeEntry, resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { SettingsEntry, SettingsTab, heroPaceLabel, settingsEntryLabel } from '../../packages/bizsim-pack/src/client/settings/settings.tsx'
import { settingsLocalePatch } from '../../packages/bizsim-pack/src/client/contract/settings-sync.ts'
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
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'

interface RefLike {
  current: unknown
}

interface NodeProps {
  children?: unknown
  className?: string | undefined
  type?: string | undefined
  role?: string | undefined
  value?: string | number | undefined
  disabled?: boolean | undefined
  'data-field'?: string | undefined
  'data-value'?: string | undefined
  'aria-checked'?: boolean | string | undefined
  'aria-invalid'?: boolean | string | undefined
  'aria-label'?: string | undefined
  'aria-expanded'?: boolean | string | undefined
  embedded?: unknown
  ref?: RefLike | undefined
  onClick?: (() => unknown) | undefined
  onChange?: ((e: { target: { value: string } }) => void) | undefined
  onBlur?: ((e?: { target: { value: string } }) => void) | undefined
  onKeyDown?: ((e: { key: string; target: { value: string }; preventDefault: () => void }) => void) | undefined
  [key: string]: unknown
}

interface RawNode {
  type?: unknown
  tag?: string
  props?: NodeProps | undefined
  kids?: unknown[]
}
type RenderedValue = RawNode | string | number | boolean | null | undefined | RenderedValue[]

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
const textOf = (node: unknown, opts?: Parameters<typeof sharedTextOf>[1]): string => sharedTextOf(node, opts)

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

const createClient = (_reactImpl: unknown, primitives: DshPrimitivesMap | null) => {
  setDshPrimitives(primitives)
  return { apply, inject }
}

function isRawNode(value: unknown): value is RawNode {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isComponentFn(value: unknown): value is ComponentFn {
  return typeof value === 'function'
}

function isRefLike(value: unknown): value is RefLike {
  return isRecord(value) && 'current' in value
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

function wrapStubFetch(opts: Parameters<typeof stubFetch>[0]): typeof globalThis.fetch {
  const fn = stubFetch(opts)
  return async (url, options) => {
    const reqInit: { method?: string; body?: string } = {}
    if (options?.method !== undefined) reqInit.method = options.method
    if (typeof options?.body === 'string') reqInit.body = options.body
    const res = await fn(url, reqInit)
    return jsonRes(await res.json(), res.status)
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

/** Flush the promise microtasks a fetch/response chain schedules. */
async function flushSettings() {
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve))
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

/** Boot the real bundle with a fake host context and return its registrations. */
function boot({
  locale = 'zh',
  uiWorkspace,
  omitSwitchHandler = false,
}: {
  locale?: string
  uiWorkspace?: ClientPluginContext['uiWorkspace']
  omitSwitchHandler?: boolean
} = {}) {
  const runtime = hooksRuntime()
  const exported = loadBundle(runtime.React)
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

  const MountedSettingsHub = (p: Record<string, unknown>): ReactNode => {
    const el = normalizeTree(rawTab.component(p))
    const hubTree = isComponentFn(el.type) ? el.type(el.props) : el
    const target = findAll(hubTree, n => isComponentFn(n.type) && Boolean(n.props?.embedded))[0] ?? null
    if (!target || !isComponentFn(target.type)) return isRawNode(hubTree) ? createElement('div', null, textOf(hubTree)) : null
    const targetProps = omitSwitchHandler ? { ...target.props, onUseDefaultWorkspace: undefined } : target.props
    return target.type(targetProps ?? {})
  }
  const tab: SlotRegistration = {
    ...rawTab,
    component: props => createElement(MountedSettingsHub, { ...props, navigation: { params: { section: 'settings' } } }),
  }
  return {
    runtime, exported, entry, tab, registrations, dictionaries: () => dictionaries,
    disposeEffects: () => {
      while (effectDisposers.length > 0) effectDisposers.pop()?.()
    },
    setLocale: (value: string) => {
      currentLocale = value
      for (const listener of [...localeListeners]) listener()
    },
  }
}

function renderSlot(slot: SlotRegistration, props: Record<string, unknown>): { Component: ComponentFn; props: Record<string, unknown> } {
  const node = normalizeTree(slot.component(props))
  assert.ok(isComponentFn(node.type), 'slot component must render a function component')
  return { Component: node.type, props: node.props }
}

function settleSlot(runtime: HooksRuntime, slot: SlotRegistration, props: Record<string, unknown>): Promise<TestNode> {
  const rendered = renderSlot(slot, props)
  return settle(runtime, rendered.Component, rendered.props)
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

function expand(node: unknown): RenderedValue {
  if (node === null || node === undefined || typeof node !== 'object') {
    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') return node
    return null
  }
  if (Array.isArray(node)) return node.map(expand)
  const raw = normalizeTree(node)
  if (isComponentFn(raw.type)) {
    const fn = raw.type
    const ch = childrenOf(raw)
    const props: Record<string, unknown> = {
      ...raw.props,
      ...(raw.props.children !== undefined
        ? {}
        : ch.length === 1
          ? { children: ch[0] }
          : ch.length > 1
            ? { children: ch }
            : {}),
    }
    return expand(withInertHooks(() => fn(props)))
  }
  const kids: RenderedValue[] = childrenOf(raw).map(expand)
  const rawRef: unknown = Reflect.get(node, 'ref')
  const expanded: RawNode = { ...raw, props: { ...raw.props, children: kids }, kids }
  if (rawRef !== undefined) Reflect.set(expanded, 'ref', rawRef)
  return expanded
}

function findAll(node: unknown, predicate: (node: RawNode) => boolean, out: RawNode[] = []): RawNode[] {
  if (!isRawNode(node)) {
    if (Array.isArray(node)) {
      for (const child of node) findAll(child, predicate, out)
    }
    return out
  }
  if (predicate(node)) out.push(node)
  for (const child of childrenOf(node)) findAll(child, predicate, out)
  return out
}

function nodes(tree: unknown): RawNode[] {
  return findAll(tree, () => true)
}

function radios(tree: unknown, field: string): RawNode[] {
  return findAll(tree, node => node.type === 'button' && node.props?.role === 'radio' && node.props['data-field'] === field)
}

function customInput(tree: unknown): RawNode | null {
  return findAll(tree, node => node.type === 'input' && node.props?.type === 'text' && node.props['aria-invalid'] === true)[0] ?? null
}

test('the composer entry records the active interface locale through the browser route', async () => {
  const b = boot({ locale: 'en' })
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = wrapStubFetch({ settings: settings({ locale: null }), calls })
  try {
    await settleSlot(b.runtime, b.entry, {
      ...sessionProps(),
      locale: () => 'en',
      label: 'Settings',
      title: 'Run settings',
      open: () => {},
    })
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
  }
  const posts = calls.filter(call => call.method === 'POST')
  assert.equal(posts.length, 1, 'the locale is written once, not once per render')
  assert.equal(posts[0]?.body?.workspace, WORKSPACE)
  const postSettings = recordProp(posts[0]?.body, 'settings')
  assert.equal(postSettings?.locale, 'en')
  assert.equal(postSettings?.pace, 'auto', 'the locale write keeps the three settings groups')
})

test('a matching locale writes nothing', async () => {
  const b = boot({ locale: 'zh' })
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = wrapStubFetch({ settings: settings(), calls })
  try {
    await settleSlot(b.runtime, b.entry, sessionProps())
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
  }
  assert.deepEqual(calls.filter(call => call.method === 'POST'), [])
  assert.equal(calls.filter(call => call.method === 'GET').length, 1, 'the entry still reads the settings')
})

test('selecting custom with no text shows an inline error and writes nothing', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = wrapStubFetch({ settings: settings({ pace: 'fast' }), calls })
  try {
    const slot = renderSlot(b.tab, sessionProps())
    let tree = await settle(b.runtime, slot.Component, slot.props)
    assert.equal(radios(expand(tree), 'pace').length, 5, 'the pace group keeps its five options')

    radios(expand(tree), 'pace')[4]?.props?.onClick?.()
    tree = await settle(b.runtime, slot.Component, slot.props)
    const shown = expand(tree)
    assert.equal(calls.filter(call => call.method === 'POST').length, 0, 'selecting custom saves nothing')
    assert.match(textOf(shown), /自定义需要写出要求/, 'the page explains why it is not saved')
    const input = customInput(shown)
    assert.ok(input, 'the text field is marked invalid')
    assert.equal(input.props?.value, '', 'the requirement is still empty')

    input.props?.onChange?.({ target: { value: 'two days' } })
    tree = await settle(b.runtime, slot.Component, slot.props)
    assert.equal(calls.filter(call => call.method === 'POST').length, 0, 'typing alone does not save')

    const typed = customInput(expand(tree))
    assert.equal(typed, null, 'the inline error clears once there is text')
    nodes(expand(tree))
      .filter(node => node.type === 'input' && node.props?.type === 'text')[0]
      ?.props?.onBlur?.()
    await settle(b.runtime, slot.Component, slot.props)
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1, 'the blur with text saves once')
    const postSettings = recordProp(posts[0]?.body, 'settings')
    assert.equal(postSettings?.pace, 'custom')
    assert.equal(postSettings?.pace_text, 'two days')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
  }
})

test('an empty custom does not ride a save of another group', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = wrapStubFetch({ settings: settings({ pace: 'fast' }), calls })
  try {
    const slot = renderSlot(b.tab, sessionProps())
    let tree = await settle(b.runtime, slot.Component, slot.props)
    radios(expand(tree), 'pace')[4]?.props?.onClick?.()
    tree = await settle(b.runtime, slot.Component, slot.props)
    assert.equal(calls.filter(call => call.method === 'POST').length, 0)

    // Change evidence while the pace draft is still an empty custom.
    radios(expand(tree), 'evidence')[1]?.props?.onClick?.()
    await settle(b.runtime, slot.Component, slot.props)
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1, 'the other group saves')
    const postSettings = recordProp(posts[0]?.body, 'settings')
    assert.equal(postSettings?.evidence, 'bp_only')
    assert.equal(postSettings?.pace, 'fast', 'the empty custom is replaced by the persisted value')
    assert.equal(postSettings?.pace_text, '')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
  }
})

test('named_human is a selectable evidence value', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = wrapStubFetch({ settings: settings(), calls })
  try {
    const slot = renderSlot(b.tab, sessionProps())
    const tree = await settle(b.runtime, slot.Component, slot.props)
    const evidence = radios(expand(tree), 'evidence')
    assert.equal(evidence.length, 6, 'evidence lists six options')
    assert.match(textOf(expand(tree)), /指定人访谈/, 'named_human is translated')
    evidence[4]?.props?.onClick?.()
    await settle(b.runtime, slot.Component, slot.props)
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1)
    assert.equal(recordProp(posts[0]?.body, 'settings')?.evidence, 'named_human')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
  }
})

test('a settings save updates the composer entry without a remount', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = wrapStubFetch({ settings: settings({ pace: 'auto' }), calls })
  try {
    const entries = [
      renderSlot(b.tab, sessionProps()),
      renderSlot(b.entry, sessionProps()),
    ]
    let [tabTree, entryTree] = await settleAll(b.runtime, entries)
    assert.match(textOf(expand(entryTree)), /设置 · 自动/, 'the entry names the default pace')

    radios(expand(tabTree), 'pace')[1]?.props?.onClick?.()
    ;[tabTree, entryTree] = await settleAll(b.runtime, entries)
    assert.match(textOf(expand(entryTree)), /设置 · 快/, 'the entry follows a saved pace without a remount')
    const posts = calls.filter(call => call.method === 'POST')
    assert.equal(posts.length, 1)
    const postSettings = recordProp(posts[0]?.body, 'settings')
    assert.equal(postSettings?.pace, 'fast')
    assert.equal(postSettings?.locale, 'zh', 'the pace save keeps the recorded locale')
    assert.doesNotMatch(textOf(expand(tabTree)), /undefined/)
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    await settleSlot(b.runtime, b.entry, {
      ...sessionProps(), label: 'Settings', title: 'Run settings', open: () => {},
    })
    assert.equal(posts.length, 1, 'the first locale write is attempted')
    // Unmount while the write is still in flight, then let it fail: a retry
    // scheduled for the dead subscriber is the defect this guard prevents.
    b.runtime.dispose()
    rejectWrite?.(new Error('write failed after unmount'))
    await flushSettings()
    vi.advanceTimersByTime(650)
    await flushSettings()
    assert.equal(posts.length, 1, 'an unmounted consumer must not retry the failed write')
  } finally {
    globalThis.fetch = previousFetch
    vi.useRealTimers()
    b.runtime.dispose()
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
  try {
    const slot = renderSlot(b.entry, {
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    })
    await settle(b.runtime, slot.Component, slot.props)
    assert.equal(gets, 1, 'the first read fails')
    vi.advanceTimersByTime(320)
    const tree = await settle(b.runtime, slot.Component, slot.props)
    assert.equal(gets, 2, 'the bounded retry reads again')
    assert.match(textOf(expand(tree)), /Settings · Auto/, 'the recovered settings drive the entry')
  } finally {
    globalThis.fetch = previousFetch
    vi.useRealTimers()
    b.runtime.dispose()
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
  try {
    const slot = renderSlot(b.entry, {
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    })
    await settle(b.runtime, slot.Component, slot.props)
    assert.ok(posts.length >= 1, 'the first locale write is attempted')
    assert.equal(posts[0]?.locale, 'en')
    vi.advanceTimersByTime(620)
    await settle(b.runtime, slot.Component, slot.props)
    assert.ok(posts.length >= 2, 'the failed locale write is retried')
    assert.equal(posts[posts.length - 1]?.locale, 'en', 'the retry still records the interface locale')
  } finally {
    globalThis.fetch = previousFetch
    vi.useRealTimers()
    b.runtime.dispose()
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
  try {
    const slot = renderSlot(b.entry, {
      ...sessionProps(), label: 'Settings', title: 'Run settings', open: () => {},
    })
    await settle(b.runtime, slot.Component, slot.props)
    b.setLocale('zh')
    await settle(b.runtime, slot.Component, slot.props)
    fail = false
    vi.advanceTimersByTime(650)
    await settle(b.runtime, slot.Component, slot.props)
    const last = posts[posts.length - 1]
    assert.equal(last?.locale, 'zh', 'the stale en retry must not win after the locale switch')
  } finally {
    globalThis.fetch = previousFetch
    vi.useRealTimers()
    b.runtime.dispose()
  }
})

test('a successful settings save clears the saving status', async () => {
  const b = boot()
  const calls: StubCall[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = wrapStubFetch({ settings: settings({ locale: 'zh' }), calls })
  try {
    const entries = [
      renderSlot(b.tab, sessionProps()),
      renderSlot(b.entry, { ...sessionProps(), label: '设置', title: 'Run settings', open: () => {} }),
    ]
    const [tabTree] = await settleAll(b.runtime, entries)
    const clicked = radios(expand(tabTree), 'pace')[1]
    assert.ok(clicked, 'the fast pace must render')
    clicked.props?.onClick?.()
    const [nextTabTree] = await settleAll(b.runtime, entries)
    const text = textOf(expand(nextTabTree))
    assert.doesNotMatch(text, /保存中/, 'a completed save must not stay in the saving state')
    assert.match(text, /已保存/, 'a completed save shows the saved status')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    const entrySlot = renderSlot(b.entry, {
      ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {},
    })
    await settle(b.runtime, entrySlot.Component, entrySlot.props)
    assert.equal(posts.length, 1, 'the locale write is in flight')
    const tabSlot = renderSlot(b.tab, sessionProps())
    const entries = [entrySlot, tabSlot]
    const [, tabTree] = await settleAll(b.runtime, entries)
    radios(expand(tabTree), 'pace')[1]?.props?.onClick?.()
    await settleAll(b.runtime, entries)
    assert.equal(posts.length, 1, 'the user save is queued behind the locale write')
    releaseLocale?.()
    const [finalEntryTree] = await settleAll(b.runtime, entries)
    assert.equal(posts.length, 2, 'the queued user save runs after the locale write')
    assert.equal(server.settings.pace, 'fast', 'the later user save wins on the host')
    assert.equal(posts[1]?.pace, 'fast', 'the queued save carried the user pace')
    assert.match(textOf(expand(finalEntryTree)), /Settings · Fast/, 'the entry follows the saved pace')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    await settleSlot(b.runtime, b.tab, propsWithCwd('/tmp/bsim-explore-ws-a'))
    const tree = await settleSlot(b.runtime, b.tab, propsWithCwd('/tmp/bsim-explore-ws-b'))
    assert.ok(gets.some(url => url.includes('bsim-explore-ws-b')), 'the new session workspace is read')
    assert.match(textOf(expand(tree)), /慢/, 'the page shows the new workspace settings')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    await settleSlot(b.runtime, b.tab, propsWithCwd(WORKSPACE))
    const settingsReadsBefore = calls.filter(call => call.url.includes('bizsim/run-settings')).length
    assert.equal(settingsReadsBefore, 1)
    const tree = await settleSlot(b.runtime, b.tab, propsWithCwd(undefined))
    const workspaceReads = calls.filter(call => call.url.includes('bizsim/workspace')).length
    const settingsReadsAfter = calls.filter(call => call.url.includes('bizsim/run-settings')).length
    assert.equal(workspaceReads, 1, 'the empty cwd falls back to the startup workspace lookup')
    assert.equal(settingsReadsAfter, settingsReadsBefore, 'the old workspace is not read again')
    assert.match(textOf(expand(tree)), /没有工作区/, 'the page shows the no-workspace state')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    const entries = [
      renderSlot(b.entry, { ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} }),
      renderSlot(b.tab, sessionProps()),
    ]
    let [entryTree, tabTree] = await settleAll(b.runtime, entries)
    assert.ok(posts.length >= 1, 'the first locale write is attempted')
    assert.match(
      textOf(expand(entryTree)),
      /Settings · Language not recorded/,
      'the entry must say the language was not recorded instead of pretending it followed the interface',
    )
    assert.match(
      textOf(expand(tabTree)),
      /Interface language was not saved/,
      'the settings page carries a readable, specific failure',
    )

    fail = false
    vi.advanceTimersByTime(620)
    await flushSettings()
    ;[entryTree, tabTree] = await settleAll(b.runtime, entries)
    assert.ok(posts.length >= 2, 'the retry records the locale')
    assert.equal(posts[posts.length - 1]?.locale, 'en')
    assert.match(textOf(expand(entryTree)), /Settings · Auto/, 'the entry returns to the pace after the locale is recorded')
    assert.doesNotMatch(textOf(expand(tabTree)), /The interface language was not written/)
  } finally {
    globalThis.fetch = previousFetch
    vi.useRealTimers()
    b.runtime.dispose()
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
  try {
    await settleSlot(b.runtime, b.tab, sessionProps())
    const posted = calls.find(call => call.method === 'POST' && call.url === 'bizsim/run-settings')
    assert.ok(posted, 'the interface locale was never recorded')
    assert.equal(recordProp(posted.body, 'settings')?.locale, 'en')

    const brief = b.registrations.find(registration => registration.key === 'dsh-bizsim-pack')
    assert.ok(brief)
    const tree = await settleSlot(b.runtime, brief, {
      sessionId: SESSION,
      t: (key: string) => key,
      useSessions: sessionProps().useSessions,
      locale: () => 'en',
    })
    const text = textOf(expand(tree), { separator: ' ', props: true })
    assert.match(text, /2 days ago/, 'an en interface still formatted the run time in zh')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
    vi.advanceTimersByTime(650)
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
    vi.advanceTimersByTime(300)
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
  try {
    const entries = [
      renderSlot(b.entry, { ...sessionProps(), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} }),
      renderSlot(b.tab, sessionProps()),
    ]
    const [entryTree] = await settleAll(b.runtime, entries)
    await flushSettings()
    assert.match(textOf(expand(entryTree)), /Settings · Unavailable/)
    assert.equal(
      calls.filter(call => call.method === 'POST').length,
      0,
      'a failed read must not be written back',
    )
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    const [entryTree, tabTree] = await settleAll(b.runtime, [
      renderSlot(b.entry, { ...propsWithCwd(defaultWs), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} }),
      renderSlot(b.tab, { ...propsWithCwd(defaultWs), locale: () => 'en' }),
    ])
    await flushSettings()
    const entryText = textOf(expand(entryTree))
    const tabText = textOf(expand(tabTree))
    assert.doesNotMatch(entryText, /Unavailable|未读取/, 'default DSH workspace must not show unreadable error badge')
    assert.match(entryText, /^Settings/, 'default DSH workspace renders neutral Settings label')
    assert.match(tabText, /No workspace/, 'SettingsTab explains no project workspace is chosen yet')
    assert.doesNotMatch(tabText, /Unavailable|inside the DSH home/, 'SettingsTab must not show DSH-home 400 error')
    assert.equal(calls.filter(call => call.method === 'POST').length, 0, 'must not write into DSH home')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    const [entryTree, tabTree] = await settleAll(b.runtime, [
      renderSlot(b.entry, { ...propsWithCwd(docsDefaultWs), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} }),
      renderSlot(b.tab, { ...propsWithCwd(docsDefaultWs), locale: () => 'en' }),
    ])
    await flushSettings()
    const entryText = textOf(expand(entryTree))
    const tabText = textOf(expand(tabTree))
    assert.doesNotMatch(entryText, /Unavailable|未读取/, 'Documents default-workspace must not show unreadable badge')
    assert.match(entryText, /^Settings/)
    assert.match(tabText, /No workspace/, 'SettingsTab guides user to open a project folder')
    assert.doesNotMatch(tabText, /is a run set|Unavailable/, 'Documents default-workspace with .desk/state.json must not fail with run-set error')

    const [projTabTree] = await settleAll(b.runtime, [
      renderSlot(b.tab, { ...propsWithCwd(projectWithDesk), locale: () => 'en' }),
    ])
    await flushSettings()
    assert.doesNotMatch(textOf(expand(projTabTree)), /is a run set|Unavailable/, 'regular project with .desk/state.json must load default settings cleanly')
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    // 1. default-bsim-workspace reads/writes settings and syncs locale: 'en'
    const [entryTree, tabTree] = await settleAll(b.runtime, [
      renderSlot(b.entry, { ...propsWithCwd(docsBsimWs), locale: () => 'en', label: 'Settings', title: 'Run settings', open: () => {} }),
      renderSlot(b.tab, { ...propsWithCwd(docsBsimWs), locale: () => 'en' }),
    ])
    await flushSettings()
    assert.match(textOf(expand(entryTree)), /Settings · Auto/, 'default-bsim-workspace must load settings normally')
    assert.doesNotMatch(textOf(expand(tabTree)), /No workspace/, 'default-bsim-workspace must render the settings form')
    const persistedRaw: unknown = JSON.parse(fs.readFileSync(path.join(docsBsimWs, 'runs', '_run-settings.json'), 'utf8'))
    assert.ok(isRecord(persistedRaw))
    assert.equal(persistedRaw.locale, 'en', 'interface locale must persist into default-bsim-workspace/runs/_run-settings.json')

    // 2. generic default-workspace renders one-click switch button wired through registration.mjs
    const [genericTree] = await settleAll(b.runtime, [
      renderSlot(b.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' }),
    ])
    await flushSettings()
    const expanded = expand(genericTree)
    const switchBtn = nodes(expanded).find(node => node.type === 'button' && /default-bsim-workspace/.test(textOf(node)))
    assert.ok(switchBtn, 'SettingsTab on generic default-workspace must offer one-click switch to default-bsim-workspace')
    await Promise.resolve(switchBtn.props?.onClick?.())
    await flushSettings()
    assert.ok(calls.some(call => call.url === 'bizsim/workspace/default' && call.method === 'POST'))
    assert.deepEqual(openedWorkspaces, [{ workspaceId: 'ws-bsim-1', options: { agentPreset: 'lead' } }])
  } finally {
    globalThis.fetch = previousFetch
    if (prevDocs === undefined) delete process.env.BSIM_DOCUMENTS_DIR; else process.env.BSIM_DOCUMENTS_DIR = prevDocs
    b.runtime.dispose()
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
  try {
    const tabSlot = renderSlot(b.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' })
    const [tree] = await settleAll(b.runtime, [tabSlot])
    await flushSettings()
    const expanded = expand(tree)
    const btn = nodes(expanded).find(node => node.type === 'button' && /Use acme-bsim-workspace/.test(textOf(node)))
    assert.ok(btn, `expected switch button with profile-configured name 'Use acme-bsim-workspace', got: ${textOf(expanded)}`)
    b.setLocale('zh')
    const [zhTree] = await settleAll(b.runtime, [tabSlot])
    await flushSettings()
    const zhBtn = nodes(expand(zhTree)).find(node => node.type === 'button' && /使用 acme-bsim-workspace/.test(textOf(node)))
    assert.ok(zhBtn, `expected zh switch button '使用 acme-bsim-workspace', got: ${textOf(expand(zhTree))}`)
    await Promise.resolve(btn.props?.onClick?.())
    await flushSettings()
    assert.deepEqual(openedWorkspaces, [{ workspaceId: 'ws-acme-1', options: { agentPreset: 'lead' } }])
  } finally {
    globalThis.fetch = previousFetch
    b.runtime.dispose()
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
  try {
    await settleAll(bNoSwitch.runtime, [renderSlot(bNoSwitch.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' })])
    await flushSettings()
    assert.equal(noSwitchUrls.filter(u => u === 'bizsim/workspace').length, 0, 'SettingsTab without switch handler must not fetch /bizsim/workspace')
  } finally {
    bNoSwitch.runtime.dispose()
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
  try {
    const slot1 = renderSlot(bRetry1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' })
    const [tree1] = await settleAll(bRetry1.runtime, [slot1])
    await flushSettings()
    assert.equal(wsAttempts, 1)
    assert.match(textOf(expand(tree1)), /Use default-bsim-workspace/)
    // Unmount and re-mount within the same module instance (without resetSettings) must retry because 503 was not cached
    bRetry1.runtime.dispose()
    const slot2 = renderSlot(bRetry1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' })
    const RemountedRetry = (p: Record<string, unknown>) => slot2.Component(p)
    const [tree2] = await settleAll(bRetry1.runtime, [{ Component: RemountedRetry, props: slot2.props }])
    await flushSettings()
    assert.equal(wsAttempts, 2, 'subsequent mount retries after non-OK /bizsim/workspace')
    assert.match(textOf(expand(tree2)), /Use acme-bsim-workspace/)
  } finally {
    bRetry1.runtime.dispose()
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
  try {
    await settleAll(bGen1.runtime, [renderSlot(bGen1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' })])
    // Reset plugin effects (invokes resetSettings -> resetDefaultWorkspaceName) while stale request is still in flight
    phase = 'fresh'
    bGen1.disposeEffects()
    bGen1.runtime.dispose()
    resolveStale?.(jsonRes({ workspace: null, exists: false, defaultWorkspaceName: 'stale-ws' }))
    await flushSettings()
    const freshSlot = renderSlot(bGen1.tab, { ...propsWithCwd(docsGenericWs), locale: () => 'en' })
    const RemountedFresh = (p: Record<string, unknown>) => freshSlot.Component(p)
    const [treeFresh] = await settleAll(bGen1.runtime, [{ Component: RemountedFresh, props: freshSlot.props }])
    await flushSettings()
    assert.match(textOf(expand(treeFresh)), /Use fresh-bsim-workspace/, 'stale in-flight /bizsim/workspace response must not poison post-reset cache')
  } finally {
    globalThis.fetch = previousFetch
    bGen1.runtime.dispose()
  }
})

// BUG-434 regression
test('SettingsEntry pace menu flips to right-aligned placement when opened near right viewport edge', () => {
  resetSettings()
  const runtime = hooksRuntime()
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window')
  const origWindow: unknown = Reflect.get(globalThis, 'window')
  const origFetch = globalThis.fetch
  try {
    createClient(runtime.React, { Button: mockButton, MenuSurface: mockMenuSurface })
    const t = zhT
    Reflect.set(globalThis, 'window', { innerWidth: 390 })
    globalThis.fetch = async () => jsonRes({ settings: settings({ pace: 'auto' }) })

    // Place container near right edge of 390px viewport (left: 253, right: 353 -> left+152=405 > 390)
    const tree0 = runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} })
    const root0 = expand(tree0)
    // Attach mocked getBoundingClientRect onto the ref captured on root span
    const rawRootRef: unknown = isRawNode(root0) ? (Reflect.get(root0, 'ref') ?? root0.props?.ref) : undefined
    assert.ok(isRefLike(rawRootRef), 'SettingsEntry root must hold containerRef')
    rawRootRef.current = { getBoundingClientRect: () => ({ left: 253, right: 353, top: 700, bottom: 728, width: 100 }) }
    const toggle = findAll(root0, n => (n.props?.className ?? '').includes('bsim-pace-toggle'))[0]
    assert.ok(toggle)
    toggle.props?.onClick?.()

    const treeOpen = expand(runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} }))
    const menu = findAll(treeOpen, n => (n.props?.className ?? '').includes('bsim-pace-menu'))[0]
    assert.ok(menu, 'pace menu must render when open')
    assert.match(menu.props?.className ?? '', /\bbsim-pace-menu--end\b/, 'pace menu near right edge must flip to bsim-pace-menu--end')

    // Boundary: near left edge (left: 16, right: 116) stays default left-aligned without --end
    rawRootRef.current = { getBoundingClientRect: () => ({ left: 16, right: 116, top: 700, bottom: 728, width: 100 }) }
    findAll(treeOpen, n => (n.props?.className ?? '').includes('bsim-pace-toggle'))[0]?.props?.onClick?.() // close
    const closedTree = expand(runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} }))
    findAll(closedTree, n => (n.props?.className ?? '').includes('bsim-pace-toggle'))[0]?.props?.onClick?.() // re-open at left edge
    const openLeft = expand(runtime.render(SettingsEntry, { t, session: { id: 's-edge', cwd: WORKSPACE }, open: () => {} }))
    const leftMenu = findAll(openLeft, n => (n.props?.className ?? '').includes('bsim-pace-menu'))[0]
    assert.ok(leftMenu)
    assert.doesNotMatch(leftMenu.props?.className ?? '', /\bbsim-pace-menu--end\b/)
  } finally {
    if (hadWindow) Reflect.set(globalThis, 'window', origWindow)
    else Reflect.deleteProperty(globalThis, 'window')
    globalThis.fetch = origFetch
    runtime.dispose()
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
  const runtime = hooksRuntime()
  const origFetch = globalThis.fetch
  try {
    createClient(runtime.React, null)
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
    runtime.dispose()
    resetSettings()
  }
})

test('pace slash command and SettingsEntry.choosePace send partial pace update before hydration without resetting evidence or output', async () => {
  const unhydratedWs = '/ws/unhydrated-pace'
  const runtime = hooksRuntime()
  resetSettings()
  const posted: Array<Record<string, unknown>> = []
  const origFetch = globalThis.fetch
  const pendingGets: Array<() => void> = []
  globalThis.fetch = async (_url, init) => {
    const body = parseBodyRecord(init)
    if (!body) {
      return new Promise<Response>((resolve) => {
        pendingGets.push(() => { resolve(jsonRes({ settings: null })) })
      })
    }
    posted.push(body)
    const bodySettings = recordProp(body, 'settings')
    return jsonRes({
      settings: {
        v: 1,
        pace: (typeof bodySettings?.pace === 'string' && bodySettings.pace) || 'auto',
        pace_text: '',
        evidence: (typeof bodySettings?.evidence === 'string' && bodySettings.evidence) || 'internal_data',
        evidence_text: '',
        output: (typeof bodySettings?.output === 'string' && bodySettings.output) || 'board_memo',
        output_text: '',
        locale: null,
        updatedAt: null,
      },
    })
  }
  try {
    createClient(runtime.React, { Button: mockButton, MenuSurface: mockMenuSurface })
    const cmds: Array<Record<string, unknown>> = []
    mountEnhancements(makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ ids: ['s1'], byId: { s1: { id: 's1', cwd: unhydratedWs } } }), subscribe: () => () => {} } },
      inject: (deps, fn) => {
        if (deps.includes('commandUi')) {
          fn(makePluginCtx({
            get: k => (k === 'commandUi' ? { register: (def: Record<string, unknown>) => { cmds.push(def); return () => {} } } : null),
          }))
        }
      },
    }), enT)
    const rawPace = cmds.find(c => c.name === 'pace')
    assert.ok(rawPace && isRecord(rawPace.ui) && isPaceSelectFn(rawPace.ui.onSelect))
    await rawPace.ui.onSelect({ id: 'fast' }, { sessionId: 's1', cwd: unhydratedWs })
    assert.equal(posted.length, 1)
    const posted0Settings = recordProp(posted[0], 'settings')
    assert.ok(posted0Settings)
    assert.equal(posted0Settings.pace, 'fast')
    assert.equal('evidence' in posted0Settings, false, 'unhydrated /pace must not send evidence: auto')
    assert.equal('output' in posted0Settings, false, 'unhydrated /pace must not send output: auto')

    // SettingsEntry.choosePace before GET hydration also sends partial pace update
    const entryWs = '/ws/unhydrated-entry'
    const t = enT
    const useEntrySessions = makeUseSessions({ s2: { cwd: entryWs } })
    const entryTree0 = expand(runtime.render(SettingsEntry, { t, sessionId: 's2', useSessions: useEntrySessions, open: () => {} }))
    findAll(entryTree0, n => (n.props?.className ?? '').includes('bsim-pace-toggle'))[0]?.props?.onClick?.()
    const entryTreeOpen = expand(runtime.render(SettingsEntry, { t, sessionId: 's2', useSessions: useEntrySessions, open: () => {} }))
    const menu = findAll(entryTreeOpen, n => (n.props?.className ?? '').includes('bsim-pace-menu'))[0]
    assert.ok(menu, 'pace menu must render')
    const menuButtons = findAll(menu, n => n.type === 'button')
    assert.ok(menuButtons.length >= 4, 'pace menu must include pace option buttons')
    menuButtons[1]?.props?.onClick?.() // 'fast'
    await flushSettings()
    assert.equal(posted.length, 2)
    const posted1Settings = recordProp(posted[1], 'settings')
    assert.ok(posted1Settings)
    assert.equal(posted1Settings.pace, 'fast')
    assert.equal('evidence' in posted1Settings, false, 'unhydrated SettingsEntry.choosePace must not send evidence: auto')
    assert.equal('output' in posted1Settings, false, 'unhydrated SettingsEntry.choosePace must not send output: auto')
  } finally {
    pendingGets.forEach((resolve) => { resolve() })
    globalThis.fetch = origFetch
    runtime.dispose()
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

  const runtime = hooksRuntime()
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
  try {
    createClient(runtime.React, { Input: mockInput })
    const useSess = makeUseSessions({ s550: { cwd: '/tmp/ws-550' } })
    await settle(runtime, SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess })
    await flushSettings()
    const t0 = expand(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess }))
    const customBtn = findAll(
      t0,
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'custom',
    )[0]
    assert.ok(customBtn)
    customBtn.props?.onClick?.()
    const t1 = expand(runtime.render(SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess }))
    const input = findAll(t1, n => n.type === 'input')[0]
    assert.ok(input)
    input.props?.onChange?.({ target: { value: 'Deep 3d' } })
    const t2 = expand(runtime.render(SettingsTab, { t: tEn, sessionId: 's550', useSessions: useSess }))
    const inputAfterType = findAll(t2, n => n.type === 'input')[0]
    assert.ok(inputAfterType)
    assert.equal(posted.length, 0, 'typing alone must not POST settings')
    assert.equal(typeof inputAfterType.props?.onKeyDown, 'function', 'custom input must handle Enter key')
    inputAfterType.props?.onKeyDown?.({ key: 'Enter', target: { value: 'Deep 3d' }, preventDefault: () => {} })
    await flushSettings()
    assert.equal(posted.length, 1, 'pressing Enter on non-empty custom text must POST settings')
    const postedSettings = recordProp(posted[0], 'settings')
    assert.equal(postedSettings?.pace, 'custom')
    assert.equal(postedSettings?.pace_text, 'Deep 3d')
  } finally {
    setDshPrimitives(null)
    globalThis.fetch = origFetch
    runtime.dispose()
    resetSettings()
  }
})

test('BUG-558: SettingsTab custom DshInput omits bsim-input double padding and shell CSS scopes border to input.bsim-input', async () => {
  resetSettings()
  assert.doesNotMatch(SURFACE_CSS, /\.bsim-field input\s*,/, 'SURFACE_CSS must not style bare .bsim-field input inside native DshInput')
  assert.match(SURFACE_CSS, /\.bsim-field input\.bsim-input\s*,/, 'SURFACE_CSS must scope border/padding strictly to fallback input.bsim-input')

  const runtime = hooksRuntime()
  const origFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ settings: settings({ pace: 'custom', pace_text: 'x' }) })
  const inputPropsSeen: Array<InputHTMLAttributes<HTMLInputElement>> = []
  try {
    createClient(runtime.React, {
      Input: (p: InputHTMLAttributes<HTMLInputElement>) => {
        inputPropsSeen.push(p)
        return createElement('span', { className: p.className }, createElement('input', { value: p.value }))
      },
    })
    const useSess = makeUseSessions({ s558: { cwd: '/tmp/ws-558' } })
    await settle(runtime, SettingsTab, { t: k => k, sessionId: 's558', useSessions: useSess })
    await flushSettings()
    expand(await settle(runtime, SettingsTab, { t: k => k, sessionId: 's558', useSessions: useSess }))
    assert.ok(inputPropsSeen.length >= 1, 'custom DshInput must mount PRIMITIVES.Input')
    assert.doesNotMatch(inputPropsSeen[0]?.className ?? '', /\bbsim-input\b/, 'host PRIMITIVES.Input must not receive duplicate bsim-input outer padding class')
  } finally {
    setDshPrimitives(null)
    globalThis.fetch = origFetch
    runtime.dispose()
    resetSettings()
  }
})

test('BUG-571: SettingsTab rolls back failed POST selection and renders error banner and retry buttons on save/load failures', async () => {
  resetSettings()
  const runtime = hooksRuntime()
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
  try {
    createClient(runtime.React, null)
    const useSess = makeUseSessions({ s571: { cwd: '/tmp/ws-571' } })
    await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess })
    await flushSettings()
    const t0 = expand(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess }))
    const slowBtn = findAll(t0, n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'slow')[0]
    assert.ok(slowBtn)
    slowBtn.props?.onClick?.()
    await flushSettings()
    const afterFail = expand(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess }))
    const slowAfter = findAll(
      afterFail,
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'slow',
    )[0]
    const autoAfter = findAll(
      afterFail,
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'auto',
    )[0]
    assert.equal(slowAfter?.props?.['aria-checked'], false, 'failed POST must roll back slow radio selection')
    assert.equal(autoAfter?.props?.['aria-checked'], true, 'failed POST must restore persisted auto selection')
    const errBox = findAll(afterFail, n => (n.props?.className ?? '').includes('bsim-state--error'))[0]
    assert.ok(errBox, 'failed POST must render visible bsim-state--error banner')
    const retrySaveBtn = findAll(errBox, n => n.type === 'button')[0]
    assert.ok(retrySaveBtn, 'failed POST error banner must include retry button')
    failPost = false
    retrySaveBtn.props?.onClick?.()
    await flushSettings()
    const afterRetry = expand(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571', useSessions: useSess }))
    const slowRecovered = findAll(
      afterRetry,
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'slow',
    )[0]
    assert.equal(postCount, 2)
    assert.equal(slowRecovered?.props?.['aria-checked'], true, 'retrying failed POST applies slow selection cleanly')

    // GET failure path also provides manual retry button
    resetSettings()
    failGet = true
    const useSessB = makeUseSessions({ s571b: { cwd: '/tmp/ws-571b' } })
    await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571b', useSessions: useSessB })
    await flushSettings()
    const errLoadTree = expand(await settle(runtime, SettingsTab, { t: tEn, sessionId: 's571b', useSessions: useSessB }))
    const retryLoadBtn = findAll(errLoadTree, n => n.type === 'button')[0]
    assert.ok(retryLoadBtn, 'failed GET SettingsTab must offer retry button')
    failGet = false
    const beforeRetryGet = getCount
    retryLoadBtn.props?.onClick?.()
    await flushSettings()
    assert.ok(getCount > beforeRetryGet, 'GET retry button reloads settings')
  } finally {
    globalThis.fetch = origFetch
    runtime.dispose()
    resetSettings()
  }
})

test('empty custom pace rolls the checked radio back to the persisted value', async () => {
  resetSettings()
  const runtime = hooksRuntime()
  const origFetch = globalThis.fetch
  const posts: Array<Record<string, unknown>> = []
  globalThis.fetch = async (_url, init) => {
    if (init?.method === 'POST') {
      const body = parseBodyRecord(init)
      if (body) posts.push(body)
      return jsonRes({ settings: body?.settings })
    }
    return jsonRes({ settings: settings({ pace: 'fast' }) })
  }
  const tEn = enT
  const useSess = makeUseSessions({ s580: { cwd: '/tmp/ws-580' } })
  const props = { t: tEn, sessionId: 's580', useSessions: useSess }
  try {
    createClient(runtime.React, null)
    await settle(runtime, SettingsTab, props)
    await flushSettings()
    const initial = expand(await settle(runtime, SettingsTab, props))
    const customRadio = findAll(
      initial,
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'custom',
    )[0]
    assert.ok(customRadio)
    customRadio.props?.onClick?.()
    const editing = expand(await settle(runtime, SettingsTab, props))
    const input = findAll(editing, n => n.type === 'input' && n.props?.type === 'text')[0]
    assert.ok(input, 'selecting custom opens the text input')
    input.props?.onBlur?.()
    await flushSettings()
    const blurred = expand(await settle(runtime, SettingsTab, props))
    const customAfter = findAll(
      blurred,
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'custom',
    )[0]
    const fastAfter = findAll(
      blurred,
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'fast',
    )[0]
    assert.equal(posts.length, 0, 'blurring an empty custom saves nothing')
    assert.equal(customAfter?.props?.['aria-checked'], false, 'empty custom radio must uncheck on blur')
    assert.equal(fastAfter?.props?.['aria-checked'], true, 'blurring empty custom must roll back checked radio to persisted fast')
  } finally {
    globalThis.fetch = origFetch
    runtime.dispose()
    resetSettings()
  }
})

test("BUG-584: a stale tab save cannot revert another tab's persisted field", async () => {
  const { readRunSettingsResult, writeRunSettings } = await import('../../packages/bizsim-pack/src/lib/run-settings.ts')
  resetSettings()
  const runtime = hooksRuntime()
  const origFetch = globalThis.fetch
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-584-'))
  writeRunSettings(ws, { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'en' })
  globalThis.fetch = async (url, init) => {
    if (urlText(url).includes('bizsim/run-settings') && init?.method === 'POST') {
      const body = parseBodyRecord(init)
      const targetWs = typeof body?.workspace === 'string' ? body.workspace : ws
      return jsonRes({ settings: writeRunSettings(targetWs, body?.settings) })
    }
    if (urlText(url).includes('bizsim/run-settings')) {
      const res = readRunSettingsResult(ws)
      assert.ok(res.ok)
      return jsonRes({ settings: res.settings })
    }
    return jsonRes({}, 404)
  }
  const tEn = enT
  const useSess = makeUseSessions({ s584: { cwd: ws } })
  const props = { t: tEn, sessionId: 's584', useSessions: useSess }
  try {
    createClient(runtime.React, null)
    await settle(runtime, SettingsTab, props)
    await flushSettings()
    const tabBInitial = expand(await settle(runtime, SettingsTab, props))

    // Another tab saves pace=fast to disk while Tab B keeps its stale auto cache.
    writeRunSettings(ws, { pace: 'fast' })

    // User in Tab B changes evidence -> internal_data.
    const internalBtn = findAll(
      tabBInitial,
      n => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props['data-value'] === 'internal_data',
    )[0]
    assert.ok(internalBtn)
    internalBtn.props?.onClick?.()
    await flushSettings()
    const tabBAfter = expand(await settle(runtime, SettingsTab, props))

    const diskRes = readRunSettingsResult(ws)
    assert.ok(diskRes.ok)
    const onDisk = diskRes.settings
    assert.equal(onDisk.evidence, 'internal_data', 'Tab B change must persist')
    assert.equal(onDisk.pace, 'fast', 'stale Tab B save must not overwrite Tab A persisted pace=fast back to auto')
    const fastRadio = findAll(tabBAfter, n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'fast')[0]
    assert.equal(fastRadio?.props?.['aria-checked'], true, 'Tab B reflects the merged persisted pace=fast')
  } finally {
    globalThis.fetch = origFetch
    runtime.dispose()
    resetSettings()
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

test('BUG-580/584 boundaries: whitespace/event.target blur rollback, failedPatch cross-tab retry, overlapping writeChain rollback, hydrated choosePace, and cross-tab listeners', async () => {
  const { readRunSettingsResult, writeRunSettings } = await import('../../packages/bizsim-pack/src/lib/run-settings.ts')
  const { updateSettings } = await import('../../packages/bizsim-pack/src/client/contract/settings.ts')
  resetSettings()
  const origFetch = globalThis.fetch
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window')
  const origWindow: unknown = Reflect.get(globalThis, 'window')
  const hadDocument = Object.prototype.hasOwnProperty.call(globalThis, 'document')
  const origDocument: unknown = Reflect.get(globalThis, 'document')
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-580-584-edge-'))
  writeRunSettings(ws, { pace: 'custom', pace_text: '3 days', evidence: 'auto', output: 'auto', locale: 'zh' })

  const readOkSettings = (wsDir: string) => {
    const res = readRunSettingsResult(wsDir)
    assert.ok(res.ok)
    return res.settings
  }
  const tEn = enT

  // 1. Whitespace blur & cleared prior-custom restoration + live event.target.value read
  const rt1 = hooksRuntime()
  try {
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
    createClient(rt1.React, null)
    const useSessBlur = makeUseSessions({ 's-blur': { cwd: ws } })
    const props = { t: tEn, sessionId: 's-blur', useSessions: useSessBlur }
    await settle(rt1, SettingsTab, props)
    await flushSettings()
    let tree = expand(await settle(rt1, SettingsTab, props))
    // Whitespace via live event.target.value before React re-render restores persisted custom '3 days'
    let paceInput = findAll(tree, n => n.type === 'input' && n.props?.type === 'text')[0]
    assert.ok(paceInput)
    paceInput.props?.onBlur?.({ target: { value: '   ' } })
    await flushSettings()
    tree = expand(await settle(rt1, SettingsTab, props))
    paceInput = findAll(tree, n => n.type === 'input' && n.props?.type === 'text')[0]
    assert.ok(paceInput)
    assert.equal(paceInput.props?.value, '3 days', 'whitespace blur restores previously persisted custom text')
    assert.equal(posts, 0)

    // Non-empty event.target.value on blur saves even before React re-render commits change
    paceInput.props?.onBlur?.({ target: { value: '5 days' } })
    await flushSettings()
    assert.equal(readOkSettings(ws).pace_text, '5 days')

    // Evidence custom empty blur rolls back to persisted auto
    const evCustom = findAll(
      expand(await settle(rt1, SettingsTab, props)),
      n => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props['data-value'] === 'custom',
    )[0]
    assert.ok(evCustom)
    evCustom.props?.onClick?.()
    tree = expand(await settle(rt1, SettingsTab, props))
    const evInputs = findAll(tree, n => n.type === 'input' && n.props?.type === 'text')
    evInputs[evInputs.length - 1]?.props?.onBlur?.({ target: { value: '' } })
    await flushSettings()
    tree = expand(await settle(rt1, SettingsTab, props))
    const evAuto = findAll(tree, n => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props['data-value'] === 'auto')[0]
    assert.equal(evAuto?.props?.['aria-checked'], true, 'empty custom blur on evidence rolls back to auto')
  } finally {
    rt1.dispose()
    resetSettings()
  }

  // 2. failedPatch Retry merges over another tab's write + updateSettings clears stale failedPatch/saveError
  //    + overlapping writeChain #1 win / #2 fail
  const rt2 = hooksRuntime()
  try {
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
    createClient(rt2.React, null)
    const useSessRetry = makeUseSessions({ 's-retry': { cwd: ws } })
    const props = { t: tEn, sessionId: 's-retry', useSessions: useSessRetry }
    await settle(rt2, SettingsTab, props)
    await flushSettings()

    // Fail saving output=one_pager, another tab updates pace=fast, then click Retry -> both pace=fast and output=one_pager persist
    failPostCount = 1
    let tree = expand(await settle(rt2, SettingsTab, props))
    findAll(tree, n => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props['data-value'] === 'one_pager')[0]
      ?.props?.onClick?.()
    await flushSettings()
    tree = expand(await settle(rt2, SettingsTab, props))
    writeRunSettings(ws, { pace: 'fast' })
    const retryBtn = findAll(tree, n => n.type === 'button' && Boolean(n.kids?.some(k => String(k).includes('Retry'))))[0]
    assert.ok(retryBtn, 'failed save renders retry button')
    retryBtn.props?.onClick?.()
    await flushSettings()
    const afterRetry = readOkSettings(ws)
    assert.equal(afterRetry.pace, 'fast', 'cross-tab pace=fast survives failedPatch retry')
    assert.equal(afterRetry.output, 'one_pager', 'retried failedPatch applies')

    // Overlapping writeChain: write #1 (output=brief) succeeds while #2 (output=board_memo) is queued & fails
    // -> rolls back to #1 ('brief'), not 'one_pager'
    holdFirst = true
    tree = expand(await settle(rt2, SettingsTab, props))
    findAll(tree, n => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props['data-value'] === 'brief')[0]
      ?.props?.onClick?.()
    failPostCount = 1
    findAll(tree, n => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props['data-value'] === 'board_memo')[0]
      ?.props?.onClick?.()
    await flushSettings()
    firstGate.release?.()
    await flushSettings()
    tree = expand(await settle(rt2, SettingsTab, props))
    const briefAfterOverlap = findAll(
      tree,
      n => n.type === 'button' && n.props?.['data-field'] === 'output' && n.props['data-value'] === 'brief',
    )[0]
    assert.equal(
      briefAfterOverlap?.props?.['aria-checked'],
      true,
      'failed queued write #2 rolls back to succeeded write #1 instead of pre-#1 persisted state',
    )

    // Subsequent updateSettings clears saveError & failedPatch
    const snapBox: { current?: SettingsViewState } = {}
    const { subscribeSettings: subscribeRetry } = await import('../../packages/bizsim-pack/src/client/contract/settings.ts')
    const unsub = subscribeRetry(ws, (next) => { snapBox.current = next })
    const cur = snapBox.current
    assert.ok(cur?.saveError && cur.failedPatch)
    updateSettings(ws, { ...cur.persisted })
    assert.equal(snapBox.current?.saveError, null)
    assert.equal(snapBox.current?.failedPatch, null)
    unsub()
  } finally {
    rt2.dispose()
    resetSettings()
  }

  // 3. Cross-tab sync listeners (focus/storage/visibilitychange), suppression during custom draft, and cleanup + hydrated choosePace
  writeRunSettings(ws, { pace: 'auto', pace_text: '' })
  type EvHandler = (ev?: Record<string, unknown>) => void
  const winListeners: Record<string, EvHandler[]> = {}
  const docListeners: Record<string, EvHandler[]> = {}
  const storageWrites: Array<[string, string]> = []
  Reflect.set(globalThis, 'window', {
    innerWidth: 800,
    localStorage: { setItem: (k: string, v: string) => storageWrites.push([k, v]) },
    addEventListener: (ev: string, fn: EvHandler) => { (winListeners[ev] = winListeners[ev] || []).push(fn) },
    removeEventListener: (ev: string, fn: EvHandler) => { winListeners[ev] = (winListeners[ev] || []).filter(f => f !== fn) },
  })
  Reflect.set(globalThis, 'document', {
    hidden: false,
    addEventListener: (ev: string, fn: EvHandler) => { (docListeners[ev] = docListeners[ev] || []).push(fn) },
    removeEventListener: (ev: string, fn: EvHandler) => { docListeners[ev] = (docListeners[ev] || []).filter(f => f !== fn) },
  })
  const rt3 = hooksRuntime()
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
    createClient(rt3.React, null)
    const useSessSync = makeUseSessions({ 's-sync': { cwd: ws } })
    const props = { t: tEn, sessionId: 's-sync', useSessions: useSessSync }
    await settle(rt3, SettingsTab, props)
    await flushSettings()
    assert.ok((winListeners.focus ?? []).length === 1 && (winListeners.storage ?? []).length === 1)

    // Other tab changes evidence=public_research; storage event triggers refresh
    writeRunSettings(ws, { evidence: 'public_research' })
    const getsBefore = gets
    winListeners.storage?.[0]?.({ key: 'bizsim:run-settings:' + ws })
    await flushSettings()
    assert.equal(gets, getsBefore + 1, 'storage event refreshes clean cache')
    const syncedTree = expand(await settle(rt3, SettingsTab, props))
    const pubBtn = findAll(
      syncedTree,
      n => n.type === 'button' && n.props?.['data-field'] === 'evidence' && n.props['data-value'] === 'public_research',
    )[0]
    assert.equal(pubBtn?.props?.['aria-checked'], true)

    // Suppress refresh while editing an empty custom draft
    findAll(syncedTree, n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'custom')[0]
      ?.props?.onClick?.()
    await settle(rt3, SettingsTab, props)
    winListeners.focus?.[0]?.()
    await flushSettings()
    assert.equal(gets, getsBefore + 1, 'focus refresh suppressed while empty custom draft is active')

    // Blur back to clean state, save emits storage notification, and unmount cleans listeners
    const inp = findAll(expand(await settle(rt3, SettingsTab, props)), n => n.type === 'input' && n.props?.type === 'text')[0]
    inp?.props?.onBlur?.({ target: { value: '' } })
    await flushSettings()
    findAll(
      expand(await settle(rt3, SettingsTab, props)),
      n => n.type === 'button' && n.props?.['data-field'] === 'pace' && n.props['data-value'] === 'slow',
    )[0]?.props?.onClick?.()
    await flushSettings()
    assert.ok(storageWrites.some(([k]) => k === 'bizsim:run-settings:' + ws), 'save broadcasts cross-tab storage ping')

    // Hydrated SettingsEntry.choosePace preserves another tab's evidence change
    writeRunSettings(ws, { evidence: 'named_human' })
    const entryEl = expand(await settle(rt3, SettingsEntry, { ...props, locale: () => 'en', open: () => {} }))
    findAll(entryEl, n => n.type === 'button' && (n.props?.className ?? '').includes('bsim-pace-toggle'))[0]?.props?.onClick?.()
    const menuTree = expand(await settle(rt3, SettingsEntry, { ...props, locale: () => 'en', open: () => {} }))
    const mediumItem = findAll(menuTree, n => n.type === 'button' && Boolean(n.kids?.some(k => String(k).includes('Standard'))))[0]
    assert.ok(mediumItem)
    mediumItem.props?.onClick?.()
    await flushSettings()
    assert.equal(readOkSettings(ws).evidence, 'named_human', 'hydrated choosePace preserves sibling evidence')
    assert.equal(readOkSettings(ws).pace, 'medium')

    rt3.dispose()
    resetSettings()
    assert.equal((winListeners.focus ?? []).length, 0, 'unmount/reset removes cross-tab listeners')
    assert.equal((winListeners.storage ?? []).length, 0)
    assert.equal((docListeners.visibilitychange ?? []).length, 0)
  } finally {
    rt3.dispose()
    resetSettings()
    globalThis.fetch = origFetch
    if (hadWindow) Reflect.set(globalThis, 'window', origWindow)
    else Reflect.deleteProperty(globalThis, 'window')
    if (hadDocument) Reflect.set(globalThis, 'document', origDocument)
    else Reflect.deleteProperty(globalThis, 'document')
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
  const rt = hooksRuntime()
  try {
    createClient(rt.React, null)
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
    const blankEntry = rt.render(SettingsEntry, {
      t: enT,
      sessionId: 's-blank',
      session: { id: 's-blank', blank: true, cwd: ws },
      locale: () => 'en',
      open: () => {},
    })
    assert.equal(blankEntry, null, 'SettingsEntry must stay hidden on blank sessions')

    const activeEntry = expand(await settle(rt, SettingsEntry, {
      t: enT,
      sessionId: 's-active',
      session: { id: 's-active', blank: false, cwd: ws },
      locale: () => 'en',
      open: () => {},
    }))
    assert.ok(activeEntry, 'SettingsEntry must remain visible on pre-H0 active sessions without a bound case')

    // Once a session binds an active BizSim case, SettingsEntry hides because run-settings only affect future H0 runs
    resetStore()
    const bound = storeEntry('session:s-bound-case')
    bound.started = true
    bound.data = { run: { id: 'case-live', path: `${ws}/runs/case-live` }, readiness: { state: 'not_ready' } }
    const boundEntry = rt.render(SettingsEntry, {
      t: enT,
      sessionId: 's-bound-case',
      session: { id: 's-bound-case', blank: false, cwd: ws },
      locale: () => 'en',
      open: () => {},
    })
    assert.equal(boundEntry, null, 'SettingsEntry must hide on case-bound active sessions')
    resetStore()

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
    rt.dispose()
    resetSettings()
    globalThis.fetch = origFetch
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

// BUG-618 regression
test('settingsLocalePatch maps DSH 0.2.2 non-Chinese locales (ja/es/fr/de/ru/pt) to en instead of zh', () => {
  const persistedEn = runSettings({ locale: 'en', pace: 'fast' })
  const persistedZh = runSettings({ locale: 'zh', pace: 'fast' })

  for (const locale of ['en', 'en-US', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
    assert.equal(
      settingsLocalePatch(persistedEn, locale),
      null,
      `locale=${locale} must keep persisted en without overwriting to zh`,
    )
    const patched = settingsLocalePatch(persistedZh, locale)
    assert.equal(patched && patched.locale, 'en', `locale=${locale} must patch zh -> en to match DSH 0.2.2 fallback`)
  }

  for (const zhLocale of ['zh', 'zh-CN', 'zh-TW', '', null, undefined]) {
    assert.equal(
      settingsLocalePatch(persistedZh, zhLocale),
      null,
      `locale=${String(zhLocale)} must stay zh`,
    )
    const patched = settingsLocalePatch(persistedEn, zhLocale)
    assert.equal(patched && patched.locale, 'zh', `locale=${String(zhLocale)} must patch en -> zh`)
  }
})

// BUG-619 regression
test('/pace and SettingsEntry cold-cache quick switch clear stale pace_text and fail loud on error', async () => {
  resetSettings()
  const rt = hooksRuntime()
  const origFetch = globalThis.fetch
  let disk = settings({
    pace: 'custom',
    pace_text: 'Finish in 2 hours',
    evidence: 'public_research',
    output: 'board_memo',
    locale: 'en',
  })
  let failNextPost = false

  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || 'GET'
    const body = parseBodyRecord(options)
    if (method === 'GET' && urlText(url).includes('bizsim/run-settings')) {
      return jsonRes({ settings: { ...disk } })
    }
    if (method === 'POST' && urlText(url).includes('bizsim/run-settings')) {
      if (failNextPost) {
        failNextPost = false
        return jsonRes({ error: 'disk write failed' }, 500)
      }
      // Mimic real host writeRunSettings merge semantics: `{ ...recordedSettings, ...input }`.
      const bodySettings = recordProp(body, 'settings')
      const nextDisk: DiskSettings = { ...disk }
      if (bodySettings) {
        for (const [k, v] of Object.entries(bodySettings)) {
          if (typeof v === 'string' || typeof v === 'number' || v === null) nextDisk[k] = v
        }
      }
      disk = settings(nextDisk)
      return jsonRes({ settings: { ...disk } })
    }
    return jsonRes({})
  }

  try {
    createClient(rt.React, { Button: mockButton, MenuSurface: mockMenuSurface })

    const registered: Array<Record<string, unknown>> = []
    const ctx = makePluginCtx({
      effect: (fn) => { fn() },
      inject: (deps, cb) => {
        if (deps.includes('commandUi')) {
          cb(makePluginCtx({
            effect: fn => fn(),
            get: name => (name === 'commandUi' ? { register: (cmd: Record<string, unknown>) => { registered.push(cmd); return () => {} } } : null),
          }))
        }
      },
      sessions: { list: { getSnapshot: () => ({ ids: ['s1'], byId: { s1: { id: 's1', cwd: WORKSPACE } } }), subscribe: () => () => {} } },
      get: () => null,
    })
    mountEnhancements(ctx, enT)
    const paceCmd = registered.find(c => c.name === 'pace')
    assert.ok(paceCmd && isRecord(paceCmd.ui) && isPaceSelectFn(paceCmd.ui.onSelect), '/pace command must register')
    const paceOnSelect = paceCmd.ui.onSelect

    resetSettings()
    await paceOnSelect({ id: 'fast' }, { sessionId: 's1', cwd: WORKSPACE })
    await flushSettings()
    assert.equal(disk.pace, 'fast')
    assert.equal(disk.pace_text, '', '/pace on cold cache must clear stale custom pace_text')
    assert.equal(disk.evidence, 'public_research', '/pace on cold cache must preserve evidence')
    assert.equal(disk.output, 'board_memo', '/pace on cold cache must preserve output')
    assert.equal(disk.locale, 'en', '/pace on cold cache must preserve locale')

    failNextPost = true
    await assert.rejects(
      () => Promise.resolve(paceOnSelect({ id: 'slow' }, { sessionId: 's1', cwd: WORKSPACE })),
      /disk write failed|save|error|无法|失败/i,
      '/pace must reject when POST /bizsim/run-settings fails',
    )

    resetSettings()
    disk = settings({ pace: 'custom', pace_text: 'Old custom rule', evidence: 'public_research', output: 'board_memo', locale: 'en' })
    let resolveInitialGet: (() => void) | undefined
    const initialGetGate = new Promise<void>((resolve) => { resolveInitialGet = resolve })
    let getCount = 0
    const prevFetch = globalThis.fetch
    globalThis.fetch = async (url, options = {}) => {
      const method = options.method || 'GET'
      if (method === 'GET' && urlText(url).includes('bizsim/run-settings')) {
        getCount += 1
        if (getCount === 1) {
          await initialGetGate
          return jsonRes({ settings: { ...disk } })
        }
      }
      return prevFetch(url, options)
    }
    const useColdSess = makeUseSessions({ 's-cold': { cwd: WORKSPACE, blank: false } })
    const entryProps = {
      t: enT,
      sessionId: 's-cold',
      session: { id: 's-cold', blank: false, cwd: WORKSPACE },
      useSessions: useColdSess,
      locale: () => 'en',
      open: () => {},
    }
    let tree = expand(rt.render(SettingsEntry, entryProps))
    const toggle = nodes(tree).find(n => n.type === 'button' && (n.props?.className ?? '').includes('bsim-pace-toggle'))
    assert.ok(toggle, 'SettingsEntry pace toggle must render')
    toggle.props?.onClick?.()
    tree = expand(rt.render(SettingsEntry, entryProps))
    const mediumBtn = nodes(tree).find(n => n.type === 'button' && textOf(n).trim() === EN['settings.pace.medium'])
    assert.ok(mediumBtn, 'medium pace menu item must render')
    mediumBtn.props?.onClick?.()
    resolveInitialGet?.()
    await flushSettings()
    assert.equal(disk.pace, 'medium')
    assert.equal(disk.pace_text, '', 'SettingsEntry cold-cache switch must clear stale custom pace_text')
    assert.equal(disk.evidence, 'public_research', 'SettingsEntry cold-cache switch must preserve evidence')
    assert.equal(disk.output, 'board_memo', 'SettingsEntry cold-cache switch must preserve output')
    assert.equal(disk.locale, 'en', 'SettingsEntry cold-cache switch must preserve locale')
  } finally {
    rt.dispose()
    resetSettings()
    globalThis.fetch = origFetch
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
