import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from './paths.ts'
import { hookedReact, loadClientBundle } from './client-bundle.ts'
import { childrenOf, hooksRuntime, normalizeTree, settle, withInertHooks } from './client-hooks.ts'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'

import type { TestNode } from './client-bundle.ts'
import type { HooksRuntime } from './client-hooks.ts'

/** One right-sidebar tab type the client registers at boot. */
export interface BootTypeDef {
  id: string
  kind: string
  title: (locale: string) => string
  guide: Array<{ title: () => string; description: () => string; icon: (props: { size: number }) => TestNode; [key: string]: unknown }>
  [key: string]: unknown
}

/** One slot registration the client performs at boot. */
export interface BootRegistration {
  name: string
  id?: string
  key?: string
  label?: () => string
  component: (props?: Record<string, unknown>) => TestNode
  [key: string]: unknown
}

/** A response stub shape shared by the fixture fetches. */
export interface StubbedResponse {
  ok: boolean
  status: number
  json: () => Promise<Record<string, unknown>>
}

/** A stateful harness over the real client modules. */
export interface ClientHarness {
  runtime: HooksRuntime
  exported: Record<string, unknown>
  registrations: BootRegistration[]
  calls: { created: unknown[]; opened: string[] }
}

/** What `boot()` exposes to a contract suite. */
export interface BootFixture {
  exported: Record<string, unknown>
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

/**
 * Flush the promise microtasks a fetch/response chain schedules.
 * @returns {Promise<void>}
 */
export async function flushMicro(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve))
}

export const PACKAGE = at('packages/bizsim-pack/package.json')
export const BUNDLE = at('packages/bizsim-pack/lib/client.js')

/**
 * Find the first matching node in a rendered element tree.
 * @param {unknown} node
 * @param {(node: TestNode) => boolean} predicate
 * @returns {TestNode | null}
 */
export function findNode(node: unknown, predicate: (node: TestNode) => boolean): TestNode | null {
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findNode(child, predicate)
      if (hit) return hit
    }
    return null
  }
  if (predicate(node as TestNode)) return node as TestNode
  for (const kid of childrenOf(node)) {
    const hit = findNode(kid, predicate)
    if (hit) return hit
  }
  return null
}

/**
 * Expand function components into the element tree they return. TSX elements
 * store children under `props.children` and hooks inside child components run
 * under inert hook slots so pure tree assertions remain synchronous.
 * @param {unknown} node
 * @returns {TestNode}
 */
export function expand(node: unknown): TestNode {
  const walk = (item: unknown): unknown => {
    if (item === null || item === undefined || typeof item === 'boolean') return item
    if (typeof item === 'string' || typeof item === 'number') return item
    if (Array.isArray(item)) return item.map(walk)
    const element = item as { type?: unknown; props?: Record<string, unknown> }
    if (typeof element.type === 'function') {
      return walk((element.type as (props: Record<string, unknown>) => unknown)(element.props ?? {}))
    }
    return {
      ...element,
      ...(typeof element.type === 'string' ? { tag: element.type } : {}),
      props: element.props ?? {},
      kids: childrenOf(item).map(walk),
    }
  }
  return withInertHooks(() => walk(node)) as TestNode
}

export const loadBundle = () => loadClientBundle({ react: hookedReact }).exported

/**
 * Boot the real client plugin against an in-memory DSH context.
 * @param {string} [active]
 */
export function boot(active = 'zh') {
  const exported = loadBundle()
  const source = fs.readFileSync(BUNDLE, 'utf8')
  const types: BootTypeDef[] = []
  const registrations: BootRegistration[] = []
  const effects: Array<{ label?: unknown; dispose?: unknown }> = []
  const cleaned: string[] = []
  let dictionaries: Record<string, Record<string, string>> | null = null
  const locale = active
  const ctx = {
    effect: (fn: () => unknown, label?: unknown) => {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
    locale: {
      bind: () => (key: string) => (dictionaries && dictionaries[locale] ? dictionaries[locale][key] : key),
      register: (_namespace: string, registered: Record<string, Record<string, string>>) => {
        dictionaries = registered
        return () => { cleaned.push(_namespace) }
      },
    },
    sessions: {
      list: { getSnapshot: () => ({ byId: { 'session-1': { cwd: '/tmp/case' } } }) },
      create: () => Promise.resolve('session-1'),
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle', error: null }),
        subscribe: () => () => {},
      },
    },
    get: (name: string) => name === 'uiWorkspace' ? { openSession: () => {} } : undefined,
    sidebarRightTabs: {
      register: (definition: BootTypeDef) => {
        types.push(definition)
        return () => { cleaned.push(definition.id) }
      },
    },
    slots: {
      inject: (_name: string, callback: () => unknown) => callback(),
      register: (options: BootRegistration, component: BootRegistration['component']) => {
        registrations.push({ ...options, component })
        return () => { cleaned.push(`${options.name}:${options.key ?? options.id ?? ''}`) }
      },
    },
  }
  ;(exported.apply as (ctx: unknown) => void)(ctx)
  return {
    exported,
    source,
    types,
    registrations,
    effects,
    cleaned,
    disposeAll: () => { for (const effect of effects) if (typeof effect.dispose === 'function') (effect.dispose as () => void)() },
    dictionaries: () => dictionaries,
    type: (id: string) => types.find(entry => entry.id === id),
    registration: (name: string, key?: string) => registrations.find(
      entry => entry.name === name && (key === undefined || entry.key === key),
    ),
  }
}

/**
 * Concatenate text children across an element tree separated by spaces.
 * @param {unknown} node
 * @returns {string}
 */
export function flatText(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(flatText).join(' ')
  return childrenOf(node).map(flatText).join(' ')
}

/**
 * Find the first matching element node in an element tree.
 * @param {unknown} node
 * @param {(node: TestNode) => boolean} predicate
 * @returns {TestNode | null}
 */
export function findElement(node: unknown, predicate: (node: TestNode) => boolean): TestNode | null {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate)
      if (found) return found
    }
    return null
  }
  if (predicate(node as TestNode)) return node as TestNode
  for (const kid of childrenOf(node)) {
    const found = findElement(kid, predicate)
    if (found) return found
  }
  return null
}

/**
 * Boot the client harness with a stateful hooks runtime.
 * @param {{ items?: unknown[]; byId?: Record<string, unknown>; create?: ((options: unknown) => Promise<string>) | null }} [opts]
 */
export function clientHarness({ items = [], byId = {}, create = null }: {
  items?: unknown[]
  byId?: Record<string, unknown>
  create?: ((options: unknown) => Promise<string>) | null
} = {}): ClientHarness {
  resetStore()
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const registrations: BootRegistration[] = []
  const calls: { created: unknown[]; opened: string[] } = { created: [], opened: [] }
  const ctx = {
    effect: (fn: () => unknown) => fn(),
    locale: {
      bind: () => (key: string) => key,
      register: () => () => {},
      getLocale: () => ({ active: 'en', locales: [], revision: 1 }),
      subscribe: () => () => {},
    },
    sessions: {
      create: create ?? ((options: unknown) => {
        calls.created.push(options)
        return Promise.resolve('session-new')
      }),
      list: { getSnapshot: () => ({ byId }) },
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items, phase: 'ready', state: 'idle', error: null }),
        subscribe: () => () => {},
      },
    },
    get: (name: string) => name === 'uiWorkspace'
      ? { openSession: (id: string) => calls.opened.push(id) }
      : undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name: string, callback: () => unknown) => callback(),
      register: (options: BootRegistration, component: BootRegistration['component']) => {
        registrations.push({ ...options, component })
        return () => {}
      },
    },
  }
  ;(exported.apply as (ctx: unknown) => void)(ctx)
  return { runtime, exported, registrations, calls }
}

/**
 * Mount a registered tab from a client harness and settle state updates.
 * @param {string} key
 * @param {Record<string, unknown>} [props]
 * @returns {Promise<TestNode>}
 */
export function mountTab(
  harness: ClientHarness,
  key: string,
  props?: Record<string, unknown>,
): Promise<TestNode> {
  const registration = harness.registrations.find(entry => entry.key === key)
  assert.ok(registration, `tab ${key} is not registered`)
  const element = registration.component(props)
  if (key === 'dsh-bizsim-pack') {
    const Unwrapped = function UnwrappedHubTab(p: Record<string, unknown>): unknown {
      const hubTree = normalizeTree((element.type as (props: Record<string, unknown>) => unknown)(p))
      const findEmbedded = (node: unknown): TestNode | null => {
        if (!node || typeof node !== 'object') return null
        if (Array.isArray(node)) {
          for (const item of node) {
            const hit = findEmbedded(item)
            if (hit) return hit
          }
          return null
        }
        const candidate = node as TestNode
        if (typeof candidate.type === 'function' && candidate.props?.embedded) return candidate
        return findEmbedded(childrenOf(node))
      }
      const target = findEmbedded(hubTree)
      return target
        ? normalizeTree((target.type as (props: Record<string, unknown>) => unknown)(target.props ?? {}))
        : hubTree
    }
    return settle(harness.runtime, Unwrapped, element.props)
  }
  return settle(harness.runtime, element.type as (props: Record<string, unknown>) => unknown, element.props)
}

/**
 * Collect rendered case-card nodes from a tree.
 * @param {unknown} node
 * @param {TestNode[]} [out]
 * @returns {TestNode[]}
 */
export function cardNodes(node: unknown, out: TestNode[] = []): TestNode[] {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) { node.forEach(child => cardNodes(child, out)); return out }
  const element = node as TestNode
  if (element.props?.row && element.props?.workspace) out.push(element)
  for (const kid of childrenOf(node)) cardNodes(kid, out)
  return out
}

export const CASE_ROWS = [
  { path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase: 'reviewed', ready: 'ready', session: 'unlinked', sessionId: null, pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
  { path: '/ws/runs/case-b', isRun: true, slug: 'case-b', question: 'Q2', phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'session-x', pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
]

/**
 * Fake fetch handler returning canonical `CASE_ROWS` for `bizsim/cases`.
 * @returns {(url: unknown) => Promise<{ ok: boolean; status: number; json: () => Promise<Record<string, unknown>> }>}
 */
export function casesFetch(): (url: unknown) => Promise<StubbedResponse> {
  return async (url) => {
    if (String(url) === 'bizsim/cases') {
      return { ok: true, status: 200, json: async () => ({ cases: [{ path: '/ws', isWorkspace: true, runs: CASE_ROWS }] }) }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  }
}

/**
 * A client context that only registers the slots the Decision view needs.
 * @param {Array<Record<string, unknown>>} registrations
 */
export function decisionContext(registrations: Array<Record<string, unknown>>): Record<string, unknown> {
  return {
    effect: (fn: () => unknown) => fn(),
    locale: {
      bind: () => (key: string) => key,
      register: () => () => {},
      getLocale: () => ({ active: 'en' }),
      subscribe: () => () => {},
    },
    sessions: { create: () => Promise.resolve('session-9'), list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    get: () => undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name: string, callback: () => unknown) => callback(),
      register: (options: Record<string, unknown>, component: unknown) => {
        registrations.push({ ...options, component })
        return () => {}
      },
    },
  }
}
