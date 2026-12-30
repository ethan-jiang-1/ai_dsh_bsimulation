import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import * as cordisMod from '@deepseek-ai/cordis'
import type { Context, Plugin } from '@deepseek-ai/cordis'
import { at } from '../helpers/paths.ts'
import { apply as applyHost } from '../../packages/bizsim-pack/src/index.ts'
import { apply as applyClient, inject as injectClient } from '../../packages/bizsim-pack/src/client/index.ts'
import type { ClientPluginContext } from '../../packages/bizsim-pack/src/client/contract/types.ts'

const { Context: CordisContext } = cordisMod
const req = createRequire(at('package.json'))

interface ReactBundle {
  react: unknown
  reactJsx: unknown
  reactDom: unknown
  reactDomClient: unknown
}

function resolveReactBundle(): ReactBundle {
  return {
    react: req('react'),
    reactJsx: req('react/jsx-runtime'),
    reactDom: req('react-dom'),
    reactDomClient: req('react-dom/client'),
  }
}

/**
 * Exact upstream DSH slot kinds for every host slot BizSim registers into.
 * Real `SlotCore` rejects any kind/id/key mismatch immediately on register().
 */
const DSH_HOST_SLOTS = {
  'sidebar.brand.mark': { kind: 'single' },
  'sidebar.brand.name': { kind: 'single' },
  'conversation.hero.brand.mark': { kind: 'single' },
  'sidebar.right.pane.tab': { kind: 'keyed' },
  'sidebar.right.pane.tab.title': { kind: 'keyed' },
  'sidebar.panellist': { kind: 'list' },
  'sidebar.footer.action': { kind: 'list' },
  main: { kind: 'keyed' },
  'conversation.input.left': { kind: 'list' },
  'conversation.view': { kind: 'list' },
  'conversation.session.header.utilities': { kind: 'list' },
  'conversation.input.dock': { kind: 'list' },
  'tool.call.toolview': { kind: 'keyed' },
  'sidebar.right.tab.document.actions': { kind: 'list' },
  'sidebar.session.row.leading': { kind: 'list' },
  'sidebar.session.row.hover': { kind: 'list' },
  'conversation.chat.turnTail': { kind: 'list' },
  'settings.section': { kind: 'list' },
} as const

type DshHostSlotName = keyof typeof DSH_HOST_SLOTS
const DSH_HOST_SLOT_NAMES = Object.keys(DSH_HOST_SLOTS) as DshHostSlotName[]

function evalClassicBundle(code: string, win: object): void {
  const fn = vm.runInThisContext(`(function(window) {\n${code}\n})`) as (windowObj: object) => void
  fn(win)
}

function isClientPluginContext(value: object): value is ClientPluginContext {
  return 'effect' in value && typeof value.effect === 'function'
}

function slotEntries(ctx: Context, slotKey: string): readonly object[] {
  const view: { entries(key: string): readonly object[] } = ctx.slots
  return view.entries(slotKey)
}

interface JsdomWindowLike {
  document: Document
  HTMLElement: typeof HTMLElement
  Node: typeof Node
  close: () => void
}

interface JsdomInstanceLike {
  window: JsdomWindowLike
}

interface RealDshClientBench {
  ctx: Context
  dom: JsdomInstanceLike
  rpkg: ReactBundle
  bizsimClient: Plugin<void> | null
  tabs: Map<string, { id: string }>
  locales: Map<string, Record<string, Record<string, string>>>
  commands: Map<string, { name: string }>
  shortcuts: Map<string, { id: string }>
  collapseRootSlots: () => void
  redeclareRootSlots: () => void
  restoreGlobals: () => void
}

async function createRealDshClientBench({ loadBundle = true }: { loadBundle?: boolean } = {}): Promise<RealDshClientBench> {
  const { JSDOM } = (await import(req.resolve('jsdom', { paths: [at('.'), at('vendor/dsh')] }))) as {
    JSDOM: new (html: string, opts: { url: string }) => JsdomInstanceLike
  }
  const uiSlots: unknown = await import(at('vendor/dsh/packages/client/ui-slots/lib/types/client/index.js'))
  const rpkg = resolveReactBundle()

  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
    url: 'http://127.0.0.1:3132/',
  })
  const prevWindow = globalThis.window
  const prevDocument = globalThis.document
  const prevHTMLElement = globalThis.HTMLElement
  const prevNode = globalThis.Node
  Reflect.set(globalThis, 'window', dom.window)
  Reflect.set(globalThis, 'document', dom.window.document)
  Reflect.set(globalThis, 'HTMLElement', dom.window.HTMLElement)
  Reflect.set(globalThis, 'Node', dom.window.Node)

  const restoreGlobals = (): void => {
    if (prevWindow === undefined) Reflect.deleteProperty(globalThis, 'window')
    else Reflect.set(globalThis, 'window', prevWindow)
    if (prevDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
    else Reflect.set(globalThis, 'document', prevDocument)
    if (prevHTMLElement === undefined) Reflect.deleteProperty(globalThis, 'HTMLElement')
    else Reflect.set(globalThis, 'HTMLElement', prevHTMLElement)
    if (prevNode === undefined) Reflect.deleteProperty(globalThis, 'Node')
    else Reflect.set(globalThis, 'Node', prevNode)
    dom.window.close()
  }

  // Load production DSH ui-renderer bundle (`SlotRegistry`) via __ModuleLoader__.
  let uiRenderer: { SlotRegistry: Plugin<void> } | undefined
  Reflect.set(dom.window, '__ModuleLoader__', {
    load: ({ factory }: { factory: (req: (id: string) => unknown) => unknown }) => {
      uiRenderer = factory((id) => {
        if (id === 'react') return rpkg.react
        if (id === 'react/jsx-runtime') return rpkg.reactJsx
        if (id === 'react-dom') return rpkg.reactDom
        if (id === 'react-dom/client') return rpkg.reactDomClient
        if (id === '@deepseek-ai/dsh-client-ui-slots' || id === '@deepseek-ai/dsh-client-ui-slots/client') return uiSlots
        if (id === '@deepseek-ai/cordis') return cordisMod
        throw new Error(`unexpected ui-renderer require: ${id}`)
      }) as { SlotRegistry: Plugin<void> }
    },
  })
  evalClassicBundle(fs.readFileSync(at('vendor/dsh/packages/client/ui-renderer/lib/client.js'), 'utf8'), dom.window)
  assert.ok(uiRenderer, 'uiRenderer bundle must register SlotRegistry')

  // Load our shipped client bundle (`packages/bizsim-pack/lib/client.js`).
  let bizsimClient: Plugin<void> | null = null
  if (loadBundle) {
    Reflect.set(dom.window, '__ModuleLoader__', {
      load: ({ factory }: { factory: (req: (id: string) => unknown) => unknown }) => {
        bizsimClient = factory((id) => {
          if (id === 'react') return rpkg.react
          if (id === 'react/jsx-runtime') return rpkg.reactJsx
          if (id === '@deepseek-ai/dsh-client-ui-primitives/client') return null
          throw new Error(`unexpected bizsim client require: ${id}`)
        }) as Plugin<void>
      },
    })
    evalClassicBundle(fs.readFileSync(at('packages/bizsim-pack/lib/client.js'), 'utf8'), dom.window)
  }

  const ctx = new CordisContext()
  await ctx.plugin(uiRenderer.SlotRegistry).await()
  let disposeRootSlots: (() => void) | null = ctx.slots.register({ name: 'root', children: DSH_HOST_SLOTS } as never, () => null)
  const collapseRootSlots = (): void => {
    if (disposeRootSlots) {
      disposeRootSlots()
      disposeRootSlots = null
    }
  }
  const redeclareRootSlots = (): void => {
    if (!disposeRootSlots) {
      disposeRootSlots = ctx.slots.register({ name: 'root', children: DSH_HOST_SLOTS } as never, () => null)
    }
  }

  const tabs = new Map<string, { id: string }>()
  const locales = new Map<string, Record<string, Record<string, string>>>()
  const commands = new Map<string, { name: string }>()
  const shortcuts = new Map<string, { id: string }>()

  const serviceCtx = ctx as { provide: (name: string, val: unknown) => void }
  serviceCtx.provide('sessions', {
    list: { getSnapshot: () => ({ byId: {}, ids: [] }), subscribe: () => () => {} },
    create: async () => 's-test',
  })
  serviceCtx.provide('sidebarRightTabs', {
    register: (def: { id: string }) => {
      tabs.set(def.id, def)
      return () => { tabs.delete(def.id) }
    },
  })
  serviceCtx.provide('sidebarRight', {
    openTab: () => {},
    openDocument: () => {},
    openResource: () => {},
    mounted: { getSnapshot: () => true },
  })
  serviceCtx.provide('locale', {
    register: (ns: string, dicts: Record<string, Record<string, string>>) => {
      locales.set(ns, dicts)
      return () => { locales.delete(ns) }
    },
    bind: (ns: string) => (key: string, fallback?: string) => {
      const dict = locales.get(ns)?.zh
      if (dict && key in dict) return dict[key]
      return fallback ?? key
    },
    getLocale: () => ({ active: 'zh', locales: ['zh', 'en'], revision: 1 }),
    subscribe: () => () => {},
  })
  serviceCtx.provide('workspaces', {
    list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} },
  })
  serviceCtx.provide('commandUi', {
    register: (cmd: { name: string }) => {
      commands.set(cmd.name, cmd)
      return () => { commands.delete(cmd.name) }
    },
  })
  serviceCtx.provide('shortcuts', {
    register: (sc: { id: string }) => {
      shortcuts.set(sc.id, sc)
      return () => { shortcuts.delete(sc.id) }
    },
  })

  return { ctx, dom, rpkg, bizsimClient, tabs, locales, commands, shortcuts, collapseRootSlots, redeclareRootSlots, restoreGlobals }
}

test('client slot contributions withdraw cleanly on host slot collapse and re-register on redeclaration', async () => {
  const bench = await createRealDshClientBench()
  try {
    assert.ok(bench.bizsimClient)
    const fiber = bench.ctx.plugin(bench.bizsimClient)
    await fiber.await()
    const countAll = (): number => DSH_HOST_SLOT_NAMES.reduce((acc, s) => acc + slotEntries(bench.ctx, s).length, 0)
    assert.equal(countAll(), 30)

    // Host slot tree collapses (e.g. DSH layout/sidebar HMR reload): every BizSim slot must withdraw cleanly.
    bench.collapseRootSlots()
    assert.equal(countAll(), 0, 'all 30 slot entries must collapse when host slot declarations withdraw')

    // Host slot tree redeclares: every ctx.slots.inject(...) contribution must automatically re-mount.
    bench.redeclareRootSlots()
    assert.equal(countAll(), 30, 'all 30 slot entries must re-register after host slot redeclaration')

    await fiber.dispose()
    assert.equal(countAll(), 0)
  } finally {
    bench.restoreGlobals()
  }
})

test('source client module mounts cleanly into real DSH SlotRegistry and removes surface styles on HMR dispose', async () => {
  const bench = await createRealDshClientBench({ loadBundle: false })
  try {
    const sourceClient = {
      inject: [...injectClient],
      apply(c: Context): void {
        if (!isClientPluginContext(c)) throw new Error('expected ClientPluginContext')
        applyClient(c)
      },
    }
    const fiber = bench.ctx.plugin(sourceClient)
    await fiber.await()
    assert.equal(bench.dom.window.document.head.querySelectorAll('#bizsim-surface').length, 1)
    assert.equal(slotEntries(bench.ctx, 'tool.call.toolview').length, 11)
    await fiber.dispose()
    assert.equal(
      bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"], #bizsim-surface').length,
      0,
      'dispose must remove injected surface <style>',
    )
    assert.equal(slotEntries(bench.ctx, 'tool.call.toolview').length, 0, 'dispose must clear toolview slots')
  } finally {
    bench.restoreGlobals()
  }
})

test('shipped client bundle mounts all 30 host entries + sole what-if studio lab into real DSH SlotRegistry and cleans up completely on HMR dispose + remount', async () => {
  const { listSharedSimulationMethods } = await import('../../packages/bizsim-pack/src/shared/methods/registry.ts')
  const { listNodeSimulationMethods } = await import('../../packages/bizsim-pack/src/lib/methods/registry.ts')
  const bench = await createRealDshClientBench()
  try {
    assert.ok(bench.bizsimClient)
    const fiber1 = bench.ctx.plugin(bench.bizsimClient)
    await fiber1.await()

    // Every declared DSH host slot must receive its expected BizSim contribution(s).
    for (const slotName of DSH_HOST_SLOT_NAMES) {
      const count = slotEntries(bench.ctx, slotName).length
      const expected = slotName === 'settings.section'
        ? 0
        : (slotName === 'tool.call.toolview' ? 11 : (['conversation.input.dock', 'conversation.input.left', 'main'].includes(slotName) ? 2 : 1))
      assert.equal(count, expected, `slot "${slotName}" expected ${expected} entry(ies), got ${count}`)
    }
    assert.deepEqual([...bench.tabs.keys()], ['dsh-bizsim-pack'])
    assert.deepEqual([...bench.locales.keys()], ['bizsim'])
    assert.deepEqual([...bench.commands.keys()].sort(), ['bizsim', 'pace'])
    assert.deepEqual([...bench.shortcuts.keys()], ['bizsim.cockpit.open'])
    assert.equal(bench.dom.window.document.head.querySelectorAll('#bizsim-surface').length, 1)
    assert.equal(bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"]').length, 2)

    // DSH HMR safety rule: disposing the plugin fiber must leave zero dangling registrations or styles.
    await fiber1.dispose()
    for (const slotName of DSH_HOST_SLOT_NAMES) {
      assert.equal(slotEntries(bench.ctx, slotName).length, 0, `HMR leak: slot "${slotName}" retained entry after dispose`)
    }
    assert.equal(bench.tabs.size, 0, 'HMR leak: sidebarRightTabs retained entry after dispose')
    assert.equal(bench.locales.size, 0, 'HMR leak: locale dictionary retained after dispose')
    assert.equal(bench.commands.size, 0, 'HMR leak: commandUi retained command after dispose')
    assert.equal(bench.shortcuts.size, 0, 'HMR leak: shortcuts retained binding after dispose')
    assert.equal(
      bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"], #bizsim-surface').length,
      0,
      'HMR leak: <style> node retained after dispose',
    )

    // Second HMR cycle: remounting after dispose must cleanly restore every contribution and both style tags without duplicates.
    const fiber2 = bench.ctx.plugin(bench.bizsimClient)
    await fiber2.await()
    const totalAfterRemount = DSH_HOST_SLOT_NAMES.reduce((acc, s) => acc + slotEntries(bench.ctx, s).length, 0)
    assert.equal(totalAfterRemount, 30, 'remount must restore exact 30 host slot entries (no root settings.section)')
    // Unique root SlotFactory 'bizsim.studio.lab.host' declares keyed child slot 'bizsim.studio.lab' in 3-way 1:1 parity
    const coreSlots = bench.ctx.slots as {
      entries: (key: string) => readonly { options?: { key?: string } }[]
      factory?: (name: string) => unknown
    }
    const labKeys = coreSlots.entries('bizsim.studio.lab').map(e => e.options?.key ?? '').sort()
    assert.deepEqual(labKeys, ['what-if'], 'bizsim.studio.lab must register sole what-if lab')
    assert.deepEqual(labKeys, listSharedSimulationMethods().map(m => m.id).sort(), 'bizsim.studio.lab keys must match SharedMethodRegistry 1:1')
    assert.deepEqual(labKeys, listNodeSimulationMethods().map(m => m.id).sort(), 'bizsim.studio.lab keys must match NodeMethodRegistry 1:1')
    assert.equal(bench.dom.window.document.head.querySelectorAll('#bizsim-surface').length, 1)
    assert.equal(bench.dom.window.document.head.querySelectorAll('style[data-plugin="dsh-bizsim-pack"]').length, 2)
    assert.deepEqual([...bench.tabs.keys()], ['dsh-bizsim-pack'])
    await fiber2.dispose()
    assert.equal(coreSlots.entries('bizsim.studio.lab').length, 0, 'HMR dispose must clear bizsim.studio.lab entries')
  } finally {
    bench.restoreGlobals()
  }
})

test('host plugin mounts all 12 /bizsim/* routes on a real Cordis Context and unregisters all routes and hooks on dispose', async () => {
  const ctx = new CordisContext()
  const routes = new Map<string, { path: string }>()
  const serviceCtx = ctx as { provide: (name: string, val: unknown) => void }
  serviceCtx.provide('webServer', {
    register: (def: { path: string }) => {
      routes.set(def.path, def)
      return () => { routes.delete(def.path) }
    },
  })

  const fiber = ctx.plugin({ apply: applyHost })
  await fiber.await()

  const expectedRoutes = [
    '/bizsim/case/accept-pack',
    '/bizsim/methods',
    '/bizsim/specimens',
    '/bizsim/projection',
    '/bizsim/final',
    '/bizsim/cases',
    '/bizsim/cases/new',
    '/bizsim/run-settings',
    '/bizsim/workspace',
    '/bizsim/workspace/default',
    '/bizsim/session/enter',
    '/bizsim/intake/import',
  ]
  assert.deepEqual([...routes.keys()].sort(), expectedRoutes.slice().sort())

  // Disposing the host fiber must cleanly remove all 12 HTTP routes (HMR/reload safety).
  await fiber.dispose()
  assert.equal(routes.size, 0, `HMR leak: host routes retained after dispose: ${[...routes.keys()].join(', ')}`)

  // Remount cycle must cleanly re-register all 12 routes.
  const fiber2 = ctx.plugin({ apply: applyHost })
  await fiber2.await()
  assert.equal(routes.size, expectedRoutes.length)
  await fiber2.dispose()
  assert.equal(routes.size, 0)
})

test('host plugin provides ctx.bizsim service on a real Cordis Context and unregisters it cleanly on dispose', async () => {
  const ctx = new CordisContext()
  const fiber = ctx.plugin({ apply: applyHost })
  await fiber.await()

  const bizsim = ctx.get('bizsim') as {
    listMethods: () => readonly { id: string; version: number }[]
    getMethod: (id: string) => { id: string; version: number }
    computeMetric: (formulaRef: string, values: Record<string, unknown>) => { value: number; unit: string }
    explainMethod: (methodId: string, ref: string) => string | null
  } | undefined

  assert.ok(bizsim, 'applyHost must provide ctx.bizsim on a real Cordis Context')
  assert.ok(bizsim.listMethods().some(m => m.id === 'what-if'))
  assert.equal(bizsim.getMethod('what-if').version, 2)
  assert.deepEqual(bizsim.computeMetric('calc.revenue.v1', { customers: 10, arpu: 5 }).value, 50)
  assert.match(bizsim.explainMethod('what-if', 'calc.runway.v1') ?? '', /calc\.runway\.v1/)

  await fiber.dispose()
  assert.equal(ctx.get('bizsim'), undefined, 'disposing host plugin fiber must unregister ctx.bizsim')

  const remount = ctx.plugin({ apply: applyHost })
  await remount.await()
  assert.ok(ctx.get('bizsim'), 'remounting host plugin must re-provide ctx.bizsim')
  await remount.dispose()
  assert.equal(ctx.get('bizsim'), undefined)
})

test('host plugin clears admitConnection on connection disposal, fails closed with 401, and recovers on re-provide', async () => {
  type TestReq = {
    method?: string
    url?: string
    [Symbol.asyncIterator](): AsyncGenerator<Buffer, void, unknown>
  }
  type TestRes = { writeHead: (status: number, headers?: Record<string, string>) => void; end: (body?: string) => void }
  type TestRouteDef = { path: string; handler: (req: TestReq, res: TestRes) => unknown }

  const ctx = new CordisContext()
  const routes = new Map<string, TestRouteDef>()
  const serviceCtx = ctx as { provide: (name: string, val: unknown) => void }
  serviceCtx.provide('webServer', {
    register: (def: TestRouteDef) => {
      routes.set(def.path, def)
      return () => { routes.delete(def.path) }
    },
  })

  let activeCalls = 0
  let staleCalls = 0
  const connectionProvider = (tag: 'first' | 'second') => ({
    apply: (child: Context) => {
      const p = child as { provide: (name: string, val: unknown) => void }
      p.provide('connection', {
        admit: () => {
          if (tag === 'first') activeCalls += 1
          return { peer: { id: tag } }
        },
      })
      p.provide('connection.authentication', {})
    },
  })

  const staleProvider = {
    apply: (child: Context) => {
      const p = child as { provide: (name: string, val: unknown) => void }
      p.provide('connection', {
        admit: () => {
          staleCalls += 1
          return { peer: { id: 'stale' } }
        },
      })
      p.provide('connection.authentication', {})
    },
  }

  const hostFiber = ctx.plugin({ apply: applyHost })
  const connFiber1 = ctx.plugin(staleProvider)
  await hostFiber.await()
  await connFiber1.await()

  const callSettingsPost = async (body = '{}') => {
    const entry = routes.get('/bizsim/run-settings')
    assert.ok(entry, 'run-settings route must be registered')
    const out = { status: 0, raw: '' }
    const req: TestReq = {
      method: 'POST',
      url: '/bizsim/run-settings',
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(body)
      },
    }
    const res: TestRes = {
      writeHead: (status: number) => { out.status = status },
      end: (payload = '') => { out.raw = payload },
    }
    await entry.handler(req, res)
    return out
  }

  // While connection is provided, POST passes auth and reaches payload validation (400 invalid-settings-payload).
  const before = await callSettingsPost('{}')
  assert.equal(before.status, 400, before.raw)
  assert.match(before.raw, /invalid-settings-payload/)
  assert.equal(staleCalls, 1)

  // Disposing connection clears admitConnection; write route fails closed with 401 and never invokes stale closure.
  await connFiber1.dispose()
  const whileDisposed = await callSettingsPost('{}')
  assert.equal(whileDisposed.status, 401, whileDisposed.raw)
  assert.match(whileDisposed.raw, /"code":"unauthorized"/)
  assert.equal(staleCalls, 1, 'disposed connection closure must never be called again')

  // Re-providing connection re-runs connectionChild.effect and restores admission.
  const connFiber2 = ctx.plugin(connectionProvider('first'))
  await connFiber2.await()
  const after = await callSettingsPost('{}')
  assert.equal(after.status, 400, after.raw)
  assert.match(after.raw, /invalid-settings-payload/)
  assert.equal(activeCalls, 1)
  assert.equal(staleCalls, 1)

  await connFiber2.dispose()
  await hostFiber.dispose()
})
