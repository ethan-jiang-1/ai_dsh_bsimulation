import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { BUNDLE, loadClientBundle, textOf, type TestNode } from './client-bundle.ts'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { ClientPluginContext } from '../../packages/bizsim-pack/src/client/contract/types.ts'

export { BUNDLE, loadClientBundle, textOf }

export interface MountedReal {
  readonly container: HTMLDivElement
  rerender: (next: React.ReactElement) => Promise<void>
  text: () => string
  html: () => string
  unmount: () => Promise<void>
}

export interface BootTypeDef {
  id: string
  kind: string
  title: (locale: string) => string
  guide: Array<{ title: () => string; description: () => string; icon: (props: { size: number }) => TestNode; [key: string]: unknown }>
  [key: string]: unknown
}

export interface BootRegistration {
  name: string
  id?: string
  key?: string
  label?: () => string
  component: (props?: Record<string, unknown>) => React.ReactNode
  [key: string]: unknown
}

export interface BootClientFixture {
  exported: ReturnType<typeof loadClientBundle>['exported']
  source: string
  types: BootTypeDef[]
  registrations: BootRegistration[]
  effects: Array<{ label?: unknown; dispose?: unknown }>
  cleaned: string[]
  disposeAll: () => void
  dictionaries: () => Record<string, Record<string, string>> | null
  type: (id: string) => BootTypeDef | undefined
  registration: (name: string, key?: string) => BootRegistration | undefined
}

/** Flush pending promise microtasks and timers scheduled by fetch/store chains. */
export async function flushMicro(ticks = 6): Promise<void> {
  for (let i = 0; i < ticks; i += 1) await new Promise(resolve => setImmediate(resolve))
}

/** Strip HTML markup and collapse whitespace for static render assertions. */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Render a React element synchronously via real `react-dom/server` and return visible text. */
export function renderHtml(node: React.ReactElement): string {
  return stripHtml(renderToStaticMarkup(node))
}

/** Render a React element via real `react-dom/server` and return raw HTML markup. */
export function renderMarkup(node: React.ReactElement): string {
  return renderToStaticMarkup(node)
}

let activeRealMounts = 0
let savedActEnv: unknown

/** Mount a React element into a real jsdom container with React 19 `createRoot` + `act()`. */
export async function mountReal(node: React.ReactElement): Promise<MountedReal> {
  if (activeRealMounts === 0) savedActEnv = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  activeRealMounts += 1
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  let unmounted = false
  const rerender = async (next: React.ReactElement): Promise<void> => {
    await React.act(async () => { root.render(next) })
  }
  try {
    await rerender(node)
  } catch (err) {
    await React.act(async () => { root.unmount() })
    container.remove()
    activeRealMounts -= 1
    if (activeRealMounts === 0) Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', savedActEnv)
    throw err
  }
  return {
    container,
    rerender,
    text: () => container.textContent ?? '',
    html: () => container.innerHTML,
    unmount: async () => {
      if (unmounted) return
      unmounted = true
      await React.act(async () => { root.unmount() })
      container.remove()
      activeRealMounts -= 1
      if (activeRealMounts === 0) Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', savedActEnv)
    },
  }
}

/** Read direct React element children without touching private internals. */
export function childrenOf(node: unknown): unknown[] {
  if (node === null || node === undefined || typeof node !== 'object') return []
  if (Array.isArray(node)) return node.flat(Infinity)
  const el = node as { kids?: unknown; props?: { children?: unknown } }
  if (Array.isArray(el.kids) && el.kids.length > 0) return el.kids.flat(Infinity)
  const raw = el.props?.children
  if (raw === null || raw === undefined || typeof raw === 'boolean') return []
  return Array.isArray(raw) ? raw.flat(Infinity) : [raw]
}

/** Depth-first search over raw React elements (non-hooked tree inspection). */
export function findElement(
  node: unknown,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
): React.ReactElement<Record<string, unknown>> | null {
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElement(child, predicate)
      if (hit) return hit
    }
    return null
  }
  if (React.isValidElement<Record<string, unknown>>(node) && predicate(node)) return node
  for (const child of childrenOf(node)) {
    const hit = findElement(child, predicate)
    if (hit) return hit
  }
  return null
}

function asLocaleTitle(value: unknown): (locale: string) => string {
  return typeof value === 'function' ? locale => String(Reflect.apply(value, undefined, [locale])) : () => ''
}

function asZeroArgText(value: unknown): () => string {
  return typeof value === 'function' ? () => String(Reflect.apply(value, undefined, [])) : () => ''
}

function asGuideIcon(value: unknown): (props: { size: number }) => TestNode {
  return typeof value === 'function'
    ? props => Reflect.apply(value, undefined, [props]) as TestNode
    : () => ({ props: {}, kids: [] })
}

function asBootGuide(value: unknown): BootTypeDef['guide'] {
  if (!Array.isArray(value)) return []
  return value.map((raw) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    return {
      ...item,
      title: asZeroArgText(item.title),
      description: asZeroArgText(item.description),
      icon: asGuideIcon(item.icon),
    }
  })
}

function asSlotComponent(value: unknown): BootRegistration['component'] {
  return typeof value === 'function'
    ? props => Reflect.apply(value, undefined, [props]) as React.ReactNode
    : () => null
}

/** Boot the real client plugin module against a typed mock Cordis context (zero fake React internals). */
export function bootClient(
  locale: 'zh' | 'en' = 'zh',
  opts: {
    readonly sessionId?: string
    readonly cwd?: string
    readonly sessionsById?: Record<string, Record<string, unknown>>
    readonly workspaces?: Array<Record<string, unknown>>
    readonly extraCtx?: Record<string, unknown>
  } = {},
): BootClientFixture {
  resetStore()
  const { exported, source } = loadClientBundle()
  const types: BootTypeDef[] = []
  const registrations: BootRegistration[] = []
  const effects: Array<{ label?: unknown; dispose?: unknown }> = []
  const cleaned: string[] = []
  let dictionaries: Record<string, Record<string, string>> | null = null
  const activeLocale = locale
  const sessionsById = opts.sessionsById ?? (opts.sessionId ? { [opts.sessionId]: { id: opts.sessionId, cwd: opts.cwd } } : {})
  const wsItems = opts.workspaces ?? []

  const ctx: ClientPluginContext & Record<string, unknown> = {
    effect: (fn, label) => {
      const entry: { label?: unknown; dispose?: unknown } = { label }
      const ret = fn()
      if (typeof ret === 'function') entry.dispose = ret
      effects.push(entry)
    },
    locale: {
      bind: () => (key: string, fallback?: string) => (dictionaries?.[activeLocale]?.[key] ?? fallback ?? key),
      register: (_ns, dicts) => {
        dictionaries = dicts
        return () => { cleaned.push('locale') }
      },
      getLocale: () => ({ id: activeLocale, active: activeLocale }),
      subscribe: () => () => {},
    },
    sessions: {
      list: {
        getSnapshot: () => ({ ids: Object.keys(sessionsById), byId: sessionsById }),
        subscribe: () => () => {},
      },
      create: async () => 'session-created',
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: wsItems, phase: 'ready' }),
        subscribe: () => () => {},
      },
    },
    sidebarRightTabs: {
      register: (def) => {
        const rec: BootTypeDef = {
          ...def,
          id: typeof def.id === 'string' ? def.id : '',
          kind: typeof def.kind === 'string' ? def.kind : '',
          title: asLocaleTitle(def.title),
          guide: asBootGuide(def.guide),
        }
        types.push(rec)
        return () => { cleaned.push(`tab:${rec.id}`) }
      },
    },
    sidebarRight: {
      openTab: () => {},
      openResource: () => {},
    },
    slots: {
      inject: (_name, cb) => cb(),
      register: (meta, component) => {
        const rec: BootRegistration = {
          ...meta,
          name: typeof meta.name === 'string' ? meta.name : '',
          ...(typeof meta.label === 'function' ? { label: asZeroArgText(meta.label) } : {}),
          component: asSlotComponent(component),
        }
        registrations.push(rec)
        const keyPart = typeof rec.key === 'string' ? rec.key : (typeof rec.id === 'string' ? rec.id : '')
        return () => { cleaned.push(`slot:${rec.name}:${keyPart}`) }
      },
    },
    get: () => undefined,
    inject: (_deps, cb) => { cb(ctx) },
    ...(opts.extraCtx ?? {}),
  }

  exported.apply(ctx)

  return {
    exported,
    source,
    types,
    registrations,
    effects,
    cleaned,
    disposeAll: () => {
      for (const eff of effects) {
        if (typeof eff.dispose === 'function') (eff.dispose as () => void)()
      }
      resetStore()
    },
    dictionaries: () => dictionaries,
    type: id => types.find(t => t.id === id),
    registration: (name, key) => registrations.find(r => r.name === name && (key === undefined || r.key === key || r.id === key)),
  }
}
