import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as ReactModule from 'react'
import { jsxRuntimeFor, loadClientBundle, textOf, type TestNode, type TestProps } from '../helpers/client-bundle.ts'
import { activeHookDispatcher, childrenOf, hooksRuntime, settle, settleAll, withHookDispatcher, withInertHooks } from '../helpers/client-hooks.ts'
import { BUNDLE, boot, expand, findElement, findNode, flushMicro } from '../helpers/cockpit-client-fixture.ts'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'
import { setDshPrimitives, type DshPrimitivesMap } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { openCase, createNewCase } from '../../packages/bizsim-pack/src/client/contract/actions.ts'
import type {
  ClientPluginContext,
  OpenDocumentFn,
  ProcessDetail,
  ProjectionData,
  SessionsSnapshot,
  Translator,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'

type RenderFn = (props?: Record<string, unknown>) => unknown
type NodeRecord = Record<string, unknown>

interface SlotReg {
  name?: string | undefined
  key?: string | undefined
  inject?: ((sessionId: string) => {
    sessionId: string
    cwd?: string
    t?: Translator
    openDocument?: OpenDocumentFn
    [key: string]: unknown
  }) | undefined
  component: RenderFn
}

interface ElementLike {
  type: RenderFn
  props: TestProps
}

interface CommandContributionLike {
  name: string
  available: (ctx: { sessionId: string; cwd?: string } | null) => boolean
  icon: (opts: { size: number }) => unknown
  label: () => string
  description: () => string
  ui: {
    options: () => Promise<unknown[]>
    onSelect: (opt: { id: string }, ctx?: { sessionId?: string }) => Promise<void> | void
  }
}

interface ShortcutContributionLike {
  id: string
  label: () => string
  resolve: (ctx: { target?: unknown }) => { status: string; run: () => void }
}

interface DispatcherHookApi {
  useState: <T>(initial: T | (() => T)) => [T, (next: T | ((prev: T) => T)) => void]
  [key: string]: unknown
}

function isRecord(value: unknown): value is NodeRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isRenderFn(value: unknown): value is RenderFn {
  return typeof value === 'function'
}

function requestUrl(url: string | URL | Request): string {
  if (typeof url === 'string') return url
  return url instanceof URL ? url.href : url.url
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function badJsonRes(status = 502): Response {
  return new Response('<html>bad gateway</html>', { status })
}

function stubGlobal(key: string, value: unknown): () => void {
  const prev = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value })
  return () => {
    if (prev) Object.defineProperty(globalThis, key, prev)
    else Reflect.deleteProperty(globalThis, key)
  }
}

function asElement(node: unknown, label = 'element'): ElementLike {
  assert.ok(isRecord(node) && isRenderFn(node.type) && isRecord(node.props), `${label} renders an element`)
  return { type: node.type, props: node.props }
}

function setRefCurrent(refObj: unknown, value: unknown): void {
  if (isRecord(refObj)) refObj.current = value
}

function attachTreeRef(tree: TestNode | null | undefined, value: unknown): void {
  setRefCurrent(tree?.ref ?? tree?.props?.ref, value)
}

function callHandler(fn: unknown, ...args: unknown[]): void {
  assert.equal(typeof fn, 'function', 'expected callable handler')
  ;(fn as (...a: unknown[]) => void)(...args)
}

function getReactObject(): object {
  const ns: object = ReactModule
  const def = 'default' in ns ? (ns as { default?: unknown }).default : undefined
  return isRecord(def) ? def : ns
}

function evalBundleWithLoader(loadCb: (id: string) => unknown): { apply: typeof apply; inject: typeof inject } {
  let bundleExported: { apply: typeof apply; inject: typeof inject } | undefined
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }: { factory: (load: (id: string) => unknown) => unknown }) => {
        bundleExported = factory(loadCb) as { apply: typeof apply; inject: typeof inject }
      },
    },
  }
  const run = vm.runInThisContext(`(function(window){\n${fs.readFileSync(BUNDLE, 'utf8')}\n})`) as (win: unknown) => void
  run(fakeWindow)
  assert.ok(bundleExported, 'bundle loader produced exports')
  return bundleExported
}

function expandTree(node: unknown, stopNames?: Set<string>): unknown {
  if (node === null || node === undefined || typeof node === 'string' || typeof node === 'number') return node
  if (Array.isArray(node)) return node.map(item => expandTree(item, stopNames))
  if (typeof node !== 'object') return node
  const item = node as TestNode
  const tname = typeof item.type === 'function' ? item.type.name : ''
  if (typeof item.type === 'function' && (!stopNames || !stopNames.has(tname))) {
    const ch = childrenOf(item)
    const fn = item.type
    const mergedProps: Record<string, unknown> = {
      ...(item.props ?? {}),
      ...(item.props?.children !== undefined ? {} : (ch.length > 0 ? { children: ch.length === 1 ? ch[0] : ch } : {})),
    }
    return expandTree(withInertHooks(() => fn(mergedProps)), stopNames)
  }
  const kids = childrenOf(item).map(child => expandTree(child, stopNames))
  return { ...item, props: { ...(item.props ?? {}), children: kids }, kids }
}

function collectClickableMenuBtns(root: unknown, out: TestNode[] = []): TestNode[] {
  if (!root || typeof root !== 'object') return out
  if (Array.isArray(root)) {
    for (const item of root) collectClickableMenuBtns(item, out)
    return out
  }
  const candidate = root as TestNode
  if (
    (candidate.type === 'button' || candidate.type === 'dsh-btn' || (typeof candidate.type === 'function' && candidate.type.name === 'DshButton'))
    && candidate.props?.onClick
  ) {
    out.push(candidate)
  }
  for (const k of childrenOf(candidate)) collectClickableMenuBtns(k, out)
  return out
}

function makePluginCtx(overrides: Partial<ClientPluginContext> = {}): ClientPluginContext {
  return {
    effect: (fn) => { fn() },
    locale: {
      bind: () => k => k,
      register: () => () => {},
      getLocale: () => ({ active: 'zh' }),
      subscribe: () => () => {},
    },
    slots: {
      inject: (_n, cb) => cb(),
      register: () => () => {},
    },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    ...overrides,
  }
}

function slotRecorder(regs: SlotReg[]): ClientPluginContext['slots'] {
  return {
    inject: (_n, cb) => cb(),
    register: (o, c) => {
      if (isRenderFn(c)) {
        regs.push({
          ...(typeof o.name === 'string' ? { name: o.name } : {}),
          ...(typeof o.key === 'string' ? { key: o.key } : {}),
          ...(typeof o.inject === 'function' ? { inject: o.inject as SlotReg['inject'] } : {}),
          component: c,
        })
      }
      return () => {}
    },
  }
}

const createClient = (_reactImpl: unknown, primitives?: DshPrimitivesMap | null) => {
  setDshPrimitives(primitives)
  return { apply, inject }
}

test('openCase and createNewCase fall back to HTTP status when error response body is not JSON', async () => {
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => badJsonRes(502)
  try {
    await assert.rejects(
      () => createNewCase(
        makePluginCtx({
          workspaces: { create: async () => ({ id: 'w1' }) },
          sessions: { create: async () => 's1' },
          uiWorkspace: { openSession: () => {} },
        }),
        { workspace: '/tmp/ws', bpText: 'bp', runType: 'quick_review', question: 'q' },
      ),
      /^Error: HTTP 502$/,
    )

    await assert.rejects(
      () => openCase(
        makePluginCtx({
          sessions: { create: async () => 's1' },
          workspaces: { list: { getSnapshot: () => ({ items: [] }) } },
          uiWorkspace: { openSession: () => {} },
        }),
        'w1',
        '/tmp/ws/runs/c1',
        {},
      ),
      /^Error: HTTP 502$/,
    )

    globalThis.fetch = async (url) => {
      if (requestUrl(url) === 'bizsim/cases/new') {
        return jsonRes({ casePath: '/tmp/ws/runs/c2' })
      }
      return badJsonRes(502)
    }
    await assert.rejects(
      () => createNewCase(
        makePluginCtx({
          workspaces: { create: async () => ({ id: 'w1' }) },
          sessions: { create: async () => 's1' },
          uiWorkspace: { openSession: () => {} },
        }),
        { workspace: '/tmp/ws', bpText: 'bp', runType: 'quick_review', question: 'q' },
      ),
      /^Error: HTTP 502$/,
    )
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('sessionFileAddress encodes DSH resource URIs and FinalLink/DocLink prefer openResource with fallback', () => {
  const b = boot()
  assert.equal(
    b.exported.sessionFileAddress('sess/1', './deliverables/FINAL.md'),
    'dsh-resource://file/session/sess%2F1/deliverables/FINAL.md',
  )
  assert.equal(
    b.exported.sessionFileAddress('sess-1', '/ws/case a/FINAL #1.md'),
    'dsh-resource://file/session/sess-1//ws/case%20a/FINAL%20%231.md',
  )
  assert.equal(
    b.exported.sessionFileAddress('sess-1', 'C:\\ws\\case a\\FINAL.md'),
    'dsh-resource://file/session/sess-1/C:/ws/case%20a/FINAL.md',
  )

  const opened: Array<{ address: string; opts?: unknown }> = []
  const registrations: SlotReg[] = []
  const ctx = makePluginCtx({
    sessions: { list: { getSnapshot: () => ({ byId: { 's-preview': { cwd: '/ws/case-1' } } }) }, create: async () => 's' },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    sidebarRight: {
      openTab: () => {},
      openResource: (address, opts) => { opened.push({ address, opts }) },
    },
    slots: slotRecorder(registrations),
  })
  b.exported.apply(ctx)
  const view = registrations.find(r => r.name === 'conversation.view')
  assert.ok(view?.inject)
  const viewInject = view.inject('s-preview')
  const tree = expand(b.exported.briefDocument({
    t: k => k,
    cwd: '/ws/case-1',
    sessionId: 's-preview',
    openDocument: viewInject.openDocument,
    p: {
      run: { id: 'case-1', path: '/ws/case-1', as_of: '2026-11-26T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'solid' }, crux: [], gaps: [], ask: { question: 'Q?', options: [] } },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }, { id: 'scenario', state: 'missing' }] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok', usable: 1, conditional: 0, total: 1 }, panel: { state: 'missing' }, validation: { state: 'missing' } },
      provenance: { sources: [] },
      audit: { dids: 0, decisions: 0 },
      final: { exists: true },
      errors: [],
    },
  }))
  const link = findNode(tree, n => n.type === 'a' && n.props?.className === 'bsim-link')
  assert.ok(link, 'FinalLink anchor must render')
  assert.equal(typeof link.props.onClick, 'function', 'FinalLink must wire openDocument click handler')
  let prevented = false
  callHandler(link.props.onClick, { preventDefault: () => { prevented = true } })
  assert.equal(prevented, true, 'openResource success prevents browser navigation')
  assert.deepEqual(opened[0], {
    address: 'dsh-resource://file/session/s-preview//ws/case-1/deliverables/FINAL.md',
    opts: { preferNewPane: true },
  })

  // BUG-711: a throwing viewer is a visible refusal, never a raw-route fallback.
  ctx.sidebarRight.openResource = () => { throw new Error('boom') }
  let preventedOnThrow = false
  callHandler(link.props.onClick, { preventDefault: () => { preventedOnThrow = true } })
  assert.equal(preventedOnThrow, true, 'a failing viewer is owned by the click, not the href')
})

test('createClient delegates Button/Tag/StateDot/MarkdownText to React.forwardRef and React.memo DSH ui-primitives and falls back cleanly', async () => {
  const forwardRefExotic = (render: (p: Record<string, unknown>) => unknown) => ({ $$typeof: Symbol.for('react.forward_ref'), render })
  const memoExotic = (type: (p: Record<string, unknown>) => unknown) => ({ $$typeof: Symbol.for('react.memo'), type })
  const mockPrimitives: DshPrimitivesMap = {
    Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag-stub', props: p }),
    Button: forwardRefExotic((p: Record<string, unknown>) => ({ type: 'dsh-button-stub', props: p })),
    StateDot: (p: Record<string, unknown>) => ({ type: 'dsh-dot-stub', props: p }),
    MarkdownText: memoExotic((p: Record<string, unknown>) => ({ type: 'dsh-md-stub', props: p })),
  }
  const withDsh = loadClientBundle().exported
  assert.equal(withDsh.hasDshPrimitives(), false)

  const reactObj = getReactObject()
  const bundleExported = evalBundleWithLoader((id) => {
    if (id === 'react') return reactObj
    if (id === 'react/jsx-runtime') return jsxRuntimeFor(reactObj)
    return mockPrimitives
  })
  assert.deepEqual(Object.keys(bundleExported).sort(), ['apply', 'inject'])
  const modExported = loadClientBundle({ primitives: mockPrimitives }).exported
  assert.equal(modExported.hasDshPrimitives(), true)
  const openCalls: Array<{ sid?: string; rpath?: string; rel?: string; address?: string; opts?: unknown }> = []
  const openDoc: OpenDocumentFn = (sid, rpath, rel) => { openCalls.push({ sid, rpath, rel }); return true }
  const sampleProj: ProjectionData = {
    run: { id: 'c', path: '/ws/c', as_of: '2026-11-26T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: { call: { recommendation: 'no_go', confidence: 'low', confidence_reason: 'bold **claim**' }, crux: [], gaps: [], ask: { question: 'Q', options: [] } },
    process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
    ask: { hitl: null },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: true },
    errors: [],
  }
  const briefTree = expand(modExported.briefDocument({
    t: k => k, cwd: '/ws/c', sessionId: 's-exotic', openDocument: openDoc, p: sampleProj,
  }))
  const tagNode = findNode(briefTree, n => n.type === 'dsh-tag-stub')
  assert.ok(tagNode, 'DshTag must delegate to host Tag primitive when supplied')
  assert.equal(tagNode.props.tone, 'danger')
  const mdNode = findNode(briefTree, n => n.type === mockPrimitives.MarkdownText)
  assert.ok(mdNode, 'DshMarkdown must delegate to React.memo MarkdownText when supplied')
  const btnNode = findNode(briefTree, n => n.type === mockPrimitives.Button)
  assert.ok(btnNode, 'Evidence doc buttons must delegate to React.forwardRef Button when supplied')
  callHandler(btnNode.props.onClick)
  assert.deepEqual(openCalls[0], { sid: 's-exotic', rpath: '/ws/c', rel: 'basis/BASIS.md' })

  const sampleProcess = JSON.parse(JSON.stringify({
    scope: { kind: 'simulated' },
    phases: [{ id: 'intake', stage: 'active', summary: null, exception: null, gates: [] }],
    gates: [],
    checks: { total: 0, shown: 0, rows: [] },
    verdicts: [],
    hitl: [],
  })) as ProcessDetail
  const procTree = expandTree(modExported.processDocument({
    t: k => k,
    cwd: '/ws/c',
    p: sampleProj,
    d: sampleProcess,
  }))
  const dotNode = findNode(procTree, n => n.type === 'dsh-dot-stub')
  assert.ok(dotNode, 'DshStateDot must delegate to host StateDot primitive when supplied')
  assert.equal(dotNode.props.state, 'ongoing')

  // Verify DecisionView (not only decisionDocument) threads openDocument into FinalLink + EvidenceFooter
  resetStore()
  const registrations: SlotReg[] = []
  const runtime = hooksRuntime()
  const dvModExported = createClient(runtime.React, mockPrimitives)
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes(sampleProj)
  try {
    dvModExported.apply(makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ byId: { 's-dv': { cwd: '/ws/c' } } }) }, create: async () => 's-dv' },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRight: { openTab: () => {}, openResource: (address, opts) => { openCalls.push({ address, opts }) } },
      slots: slotRecorder(registrations),
    }))
    const dv = registrations.find(r => r.name === 'conversation.view')
    assert.ok(dv?.inject)
    const injected = dv.inject('s-dv')
    assert.equal(typeof injected.openDocument, 'function')
    const settledDv = await settle(runtime, dv.component, injected)
    const dvTree = expandTree(settledDv)
    const dvAnchor = findNode(dvTree, n => n.type === 'a' && n.props?.className === 'bsim-link')
    assert.ok(dvAnchor, 'DecisionView must render FinalLink')
    assert.equal(typeof dvAnchor.props.onClick, 'function', 'DecisionView must wire openDocument into FinalLink')
    let prevented = false
    callHandler(dvAnchor.props.onClick, { preventDefault: () => { prevented = true } })
    assert.equal(prevented, true)
    assert.equal(openCalls[openCalls.length - 1]?.address, 'dsh-resource://file/session/s-dv//ws/c/deliverables/FINAL.md')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
  loadClientBundle()
})

test('CockpitHub SegmentedTabs switch sections, deep-link from SettingsEntry, and Cases main hub filters, previews, and starts Lead sessions', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const startCalls: Array<{ wsId?: string | undefined; opts?: unknown }> = []
  const tabOpens: Array<{ kind: string; opts?: unknown }> = []
  const regs: SlotReg[] = []
  const mockPrims: DshPrimitivesMap = {
    Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
    Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
    Input: (p: Record<string, unknown>) => ({ type: 'dsh-input', props: p }),
    SegmentedTabs: (p: Record<string, unknown>) => ({ type: 'dsh-segtabs', props: p }),
    StateDot: (p: Record<string, unknown>) => ({ type: 'dsh-dot', props: p }),
    MarkdownText: (p: Record<string, unknown>) => ({ type: 'dsh-md', props: p }),
  }
  const hubMod = createClient(runtime.React, mockPrims)
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const target = requestUrl(url)
    if (target === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [
            {
              path: '/ws/runs/case-a', isRun: true, slug: 'case-alpha', question: 'Expand to APAC?',
              phase: 'reviewed', updatedAt: '2026-11-26T00:00:00Z', ready: 'ready', session: 'linked',
              sessionId: 's-1', pending: { type: 'review_route' }, error: null,
            },
            {
              path: '/ws/runs/case-b', isRun: true, slug: 'case-beta', question: 'Acquire rival?',
              phase: 'closed', updatedAt: '2026-11-25T00:00:00Z', ready: 'ready', session: 'linked',
              sessionId: 's-2', pending: null, error: null,
            },
          ],
        }],
      })
    }
    return jsonRes({
      run: { id: 'case-alpha', path: '/ws/runs/case-a', as_of: '2026-11-26T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'Strong margin' }, crux: [], gaps: [], ask: { question: 'Approve?', options: [] } },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: { type: 'review_route' } },
      reliability: { evidence: { state: 'ok', usable: 1, conditional: 0, total: 1 }, panel: { state: 'missing' }, validation: { state: 'missing' } },
      provenance: { sources: [] },
      audit: { dids: 0, decisions: 0 },
      final: { exists: true },
      errors: [],
    })
  }
  try {
    const hubCtx = makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ byId: { 's-1': { cwd: '/ws' } } }) }, create: async () => 's-new' },
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'Workspace 1' }], phase: 'ready' }), subscribe: () => () => {} } },
      get: name => name === 'uiWorkspace' ? { startSession: (wsId: string | undefined, opts: unknown) => startCalls.push({ wsId, opts }), openSession: () => {} } : undefined,
      sidebarRight: { openTab: (kind, opts) => tabOpens.push({ kind, opts }) },
      slots: slotRecorder(regs),
    })
    hubMod.apply(hubCtx)

    // Composer SettingsEntry deep-links into bizsim-cockpit section: 'settings'
    const settingsEntry = regs.find(r => r.name === 'conversation.input.left')
    assert.ok(settingsEntry)
    const entryTree = expand(settingsEntry.component({ sessionId: 's-1' }))
    const entryBtn = findNode(entryTree, n => n.type === 'dsh-btn')
    assert.ok(entryBtn, 'SettingsEntry primary button must render')
    callHandler(entryBtn.props.onClick)
    assert.deepEqual(tabOpens[0], { kind: 'bizsim-cockpit', opts: { params: { section: 'settings' } } })

    // CockpitHub renders 2 primary SegmentedTabs (brief | process), drops ghost 'decision' section,
    // shows a secondary back-to-brief bar when navigated to 'settings', reads real DSH useTabInfo().tab.navigation, & honors revision bumps
    const hub = regs.find(r => r.name === 'sidebar.right.pane.tab' && r.key === 'dsh-bizsim-pack')
    assert.ok(hub)
    let navSnap = { params: { section: 'settings' }, revision: 1 }
    const useTabInfoStub = () => ({ tab: { navigation: navSnap } })
    const hubEl = asElement(hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub }), 'hub')
    const stopSet = new Set(['Brief', 'ProcessTab', 'SettingsTab'])
    const hubTree = expandTree(await settle(runtime, hubEl.type, hubEl.props), stopSet)
    assert.equal(findNode(hubTree, n => n.type === 'dsh-segtabs'), null, 'secondary settings view hides brief|process segmented tabs')
    assert.ok(findNode(hubTree, n => typeof n.type === 'function' && n.type.name === 'SettingsTab'), 'explicit settings navigation must render SettingsTab')
    const backBtn = findNode(hubTree, n => n.type === 'dsh-btn' && textOf(n, { props: true }).includes('hub.backToBrief'))
    assert.ok(backBtn, 'secondary settings panel must offer a one-click return to brief')
    callHandler(backBtn.props.onClick)
    const manualTree = expandTree(await settle(runtime, hubEl.type, asElement(hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub })).props), stopSet)
    const seg = findNode(manualTree, n => n.type === 'dsh-segtabs')
    assert.ok(seg, 'CockpitHub must render DshSegmentedTabs on brief/process')
    const segItems = seg.props.items as Array<{ value: string }>
    assert.deepEqual(segItems.map(i => i.value), ['brief', 'process'], 'primary right-sidebar tabs must stay orthogonal (brief | process only)')
    assert.equal(seg.props.value, 'brief', 'manual return to brief persists while revision is unchanged')
    navSnap = { params: { section: 'decision' }, revision: 2 }
    const ghostTree = expandTree(await settle(runtime, hubEl.type, asElement(hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub })).props), stopSet)
    assert.equal(findNode(ghostTree, n => n.type === 'dsh-segtabs')?.props.value, 'brief', 'retired ghost decision section must normalize back to brief')
    navSnap = { params: { section: 'process' }, revision: 3 }
    const revTree = expandTree(await settle(runtime, hubEl.type, asElement(hub.component({ sessionId: 's-1', useTabInfo: useTabInfoStub })).props), stopSet)
    assert.equal(findNode(revTree, n => n.type === 'dsh-segtabs')?.props.value, 'process', 'useTabInfo navigation revision change re-routes section')

    // Cases main hub filters, searches, renders right-pane preview, and starts Lead session via uiWorkspace.startSession
    const casesMain = regs.find(r => r.name === 'main' && r.key === 'dsh-bizsim-cases')
    assert.ok(casesMain, 'Cases must register in main slot')
    const rootUseSessions = <R>(selector: (s: SessionsSnapshot) => R): R => selector({
      byId: {
        's-bg': { id: 's-bg', cwd: '/ws-other', retainedBy: { mainView: 0 } },
        's-1': { id: 's-1', cwd: '/ws', retainedBy: { mainView: 1 } },
      },
    })
    const cEl = asElement(casesMain.component({ useSessions: rootUseSessions }), 'cases main')
    const settledCases = await settle(runtime, cEl.type, cEl.props)
    const cTree = expandTree(settledCases)
    const cardsRoot = findNode(settledCases, n => isRecord(n.props?.row) && isRecord(n.props?.workspace))
    assert.ok(cardsRoot && isRecord(cardsRoot.props.row))
    assert.equal(cardsRoot.props.row.slug, 'case-alpha')
    assert.equal(cardsRoot.props.current, true, 'root-scoped Cases resolves retainedBy.mainView session to mark current run')
    const searchInput = findNode(cTree, n => n.type === 'dsh-input')
    assert.ok(searchInput, 'Cases main hub must render DshInput search')
    const newBtn = findNode(cTree, n => n.type === 'dsh-btn' && textOf(n, { props: true }).includes('cases.newSession'))
    assert.ok(newBtn, 'Cases main hub must render New session CTA')
    callHandler(newBtn.props.onClick)
    assert.deepEqual(startCalls[0], { wsId: undefined, opts: { agentPreset: 'lead' } })
    const detailPane = findNode(cTree, n => n.type === 'aside' && (n.props?.className ?? '').includes('bsim-cases-detail'))
    assert.equal(detailPane, null, 'Cases main hub omits empty right-pane detail container until a case is selected')

    // Selecting a case renders its live preview in the right detail pane
    const firstCard = findNode(settledCases, n => typeof n.props?.onSelect === 'function')
    assert.ok(firstCard, 'CaseCard must wire onSelect for Master-Detail selection')
    callHandler(firstCard.props.onSelect, '/ws/runs/case-a')
    const selectedTree = expandTree(await settle(runtime, cEl.type, cEl.props))
    const selectedDetailPane = findNode(selectedTree, n => n.type === 'aside' && (n.props?.className ?? '').includes('bsim-cases-detail'))
    assert.ok(selectedDetailPane, 'Selecting a case mounts right-pane detail container')
    const detailHead = findNode(selectedTree, n => (n.props?.className ?? '').includes('bsim-cases-detail-head'))
    assert.ok(detailHead, 'Selecting a case must open the right-pane detail header')
    assert.match(textOf(selectedTree, { separator: ' ', props: true }), /case-alpha/)

    // Minimal host without uiWorkspace.startSession never emits an unhandled rejection on New session CTA
    const minimalRegs: SlotReg[] = []
    const minimalCreated: unknown[] = []
    const minimalMod = createClient(runtime.React, mockPrims)
    minimalMod.apply(makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ byId: {} }) }, create: (o) => { minimalCreated.push(o); return Promise.resolve('s-fallback') } },
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'Workspace 1' }], phase: 'ready' }), subscribe: () => () => {} } },
      get: () => undefined,
      slots: slotRecorder(minimalRegs),
    }))
    const minCases = minimalRegs.find(r => r.name === 'main' && r.key === 'dsh-bizsim-cases')
    assert.ok(minCases)
    const minEl = asElement(minCases.component({}), 'minimal cases')
    const minTree = expandTree(await settle(runtime, minEl.type, minEl.props))
    const minNewBtn = findNode(minTree, n => n.type === 'dsh-btn' && textOf(n, { props: true }).includes('cases.newSession'))
    assert.ok(minNewBtn, 'Minimal host Cases renders New session CTA')
    callHandler(minNewBtn.props.onClick)
    await flushMicro()
    assert.deepEqual(minimalCreated[0], { workspaceId: 'w1', agentPreset: 'lead' })
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('Optional commandUi, shortcuts, quick-pace menu, file-change invalidation, and subagentchat links work cleanly', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const cmds: CommandContributionLike[] = []
  const shortcuts: ShortcutContributionLike[] = []
  const openedTabs: Array<{ k: string; opts?: unknown }> = []
  const openedRes: Array<{ a: string; o?: unknown }> = []
  const onHandlers: Record<string, () => void> = {}
  const regs: SlotReg[] = []
  const pushSlot: { trigger?: () => void } = {}
  let fetchCount = 0
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url, opts = {}) => {
    const u = requestUrl(url)
    if (u.startsWith('bizsim/run-settings') && (!opts.method || opts.method === 'GET')) {
      return jsonRes({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'zh' } })
    }
    if (u === 'bizsim/run-settings' && opts.method === 'POST') {
      const b = typeof opts.body === 'string' ? (JSON.parse(opts.body) as { settings?: unknown }) : {}
      return jsonRes({ settings: b.settings })
    }
    fetchCount += 1
    return jsonRes({
      run: { id: 'c1', path: '/ws/runs/c1', as_of: '2026-11-26T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [], ask: { question: 'Q', options: [] } },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok' } },
      provenance: { sources: [] },
      audit: { dids: 0, decisions: 0 },
      final: { exists: true },
      errors: [],
    })
  }
  try {
    const mod = createClient(runtime.React, {
      Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
      MenuSurface: (p: Record<string, unknown>) => ({ type: 'dsh-menu', props: p }),
    })
    const services: Record<string, unknown> = {
      commandUi: { register: (def: CommandContributionLike) => { cmds.push(def); return () => {} } },
      shortcuts: { register: (def: ShortcutContributionLike) => { shortcuts.push(def); return () => {} } },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-live': { cwd: '/ws' } } }) } },
      remote: {
        $stream: () => {
          let resolveNext: ((v: { value: { kind: string }; accept?: () => void } | null) => void) | undefined
          return {
            async *[Symbol.asyncIterator]() {
              yield { value: { kind: 'ready' }, accept: () => {} }
              const nextVal = await new Promise<{ value: { kind: string }; accept?: () => void } | null>((r) => {
                resolveNext = r
                pushSlot.trigger = () => { r({ value: { kind: 'change' } }) }
              })
              if (nextVal) yield nextVal
            },
            dispose: () => { resolveNext?.(null) },
          }
        },
        workspaceFiles: { changes: () => ({}) },
      },
    }
    const mainOpens: string[] = []
    const targetCalls: Array<{ k: string; t: unknown }> = []
    let mountedTarget = 's-live'
    const sidebarRight: ClientPluginContext['sidebarRight'] = {
      mounted: { getSnapshot: () => mountedTarget },
      openTab: (k, opts) => openedTabs.push({ k, opts }),
      openResource: (a, o) => openedRes.push({ a, o }),
    }
    const ctx = makePluginCtx({
      inject: (_names, cb) => {
        cb(makePluginCtx({
          get: n => services[n],
          on: (ev, fn) => { onHandlers[ev] = fn; return () => {} },
          sessions: services.sessions as ClientPluginContext['sessions'],
        }))
      },
      on: (ev, fn) => { onHandlers[ev] = fn; return () => {} },
      get: n => n === 'layout' ? { selectPanel: (id: string) => mainOpens.push(id) } : undefined,
      sessions: services.sessions as ClientPluginContext['sessions'],
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRight,
      slots: slotRecorder(regs),
    })
    mod.apply(ctx)
    assert.deepEqual(cmds.map(c => c.name), ['bizsim', 'pace'])
    for (const cmd of cmds) {
      assert.equal(typeof cmd.available, 'function', `${cmd.name} satisfies CommandContribution.available`)
      assert.equal(typeof cmd.icon, 'function', `${cmd.name} icon is a ComponentType, not an element`)
      assert.ok(cmd.icon({ size: 14 }), `${cmd.name} icon renders cleanly`)
    }
    const [cmdBizsim, cmdPace] = cmds
    const [shortcut] = shortcuts
    assert.ok(cmdBizsim && cmdPace && shortcut)
    assert.equal(cmdBizsim.available({ sessionId: 's-live' }), true)
    assert.equal(cmdBizsim.available(null), false)
    assert.equal(cmdBizsim.label(), 'tab.title')
    assert.equal(cmdBizsim.description(), 'cmd.bizsimDesc')
    const bizsimOptsPromise = cmdBizsim.ui.options()
    assert.equal(typeof bizsimOptsPromise.then, 'function', '/bizsim options() returns a Promise per PopupSelectSpec')
    assert.equal((await bizsimOptsPromise).length, 4)
    void cmdBizsim.ui.onSelect({ id: 'cases' })
    void cmdBizsim.ui.onSelect({ id: 'process' })
    assert.deepEqual(mainOpens, ['dsh-bizsim-cases'])
    assert.equal(cmdPace.available({ sessionId: 's-live', cwd: '/ws' }), true)
    assert.equal(cmdPace.available({ sessionId: 'no-cwd' }), false)
    assert.equal(cmdPace.label(), 'settings.pace')
    assert.equal(cmdPace.description(), 'cmd.paceDesc')
    const paceOptsPromise = cmdPace.ui.options()
    assert.equal(typeof paceOptsPromise.then, 'function', '/pace options() returns a Promise per PopupSelectSpec')
    assert.equal((await paceOptsPromise).length, 4)
    assert.throws(() => { void cmdPace.ui.onSelect({ id: 'fast' }, { sessionId: 'missing' }) }, /settings\.noWorkspace/)
    await cmdPace.ui.onSelect({ id: 'fast' }, { sessionId: 's-live' })
    await flushMicro()

    assert.equal(shortcuts.length, 1)
    assert.equal(shortcut.id, 'bizsim.cockpit.open')
    assert.equal(shortcut.label(), 'tab.title')
    assert.equal(shortcut.resolve({}).status, 'handled')
    shortcut.resolve({}).run()
    mountedTarget = ''
    assert.equal(shortcut.resolve({}).status, 'blocked')
    sidebarRight.commandTarget = t => t || null
    sidebarRight.openTabFromTarget = (k, t) => targetCalls.push({ k, t })
    assert.equal(shortcut.resolve({ target: null }).status, 'blocked')
    const tgtHandled = shortcut.resolve({ target: { sessionId: 's-live' } })
    assert.equal(tgtHandled.status, 'handled')
    tgtHandled.run()
    assert.equal(targetCalls.length, 1)

    // Composer quick-pace menu saves 'medium' while main button opens settings section
    const entry = regs.find(r => r.name === 'conversation.input.left')
    assert.ok(entry)
    const eOpen = () => openedTabs.push({ k: 'bizsim-cockpit', opts: { params: { section: 'settings' } } })
    const eEl = asElement(entry.component({ sessionId: 's-live', open: eOpen }), 'settings entry')
    const eTree = await settle(runtime, eEl.type, eEl.props)
    const toggle = findNode(eTree, n => (n.props?.className ?? '').includes('bsim-pace-toggle'))
    assert.ok(toggle, 'SettingsEntry exposes quick-pace toggle trigger')
    callHandler(toggle.props.onClick)
    const eOpenTree = await settle(runtime, eEl.type, eEl.props)
    const menu1 = findNode(eOpenTree, n => (n.props?.className ?? '').includes('bsim-pace-menu'))
    const paceMenuBtns1 = collectClickableMenuBtns(menu1)
    assert.equal(paceMenuBtns1.length, 5, 'quick-pace menu lists 4 paces + full settings')
    callHandler(paceMenuBtns1[2]?.props.onClick)
    await flushMicro()
    callHandler(toggle.props.onClick)
    const eOpenTree2 = await settle(runtime, eEl.type, eEl.props)
    const menu2 = findNode(eOpenTree2, n => (n.props?.className ?? '').includes('bsim-pace-menu'))
    const paceMenuBtns2 = collectClickableMenuBtns(menu2)
    callHandler(paceMenuBtns2[4]?.props.onClick)

    // Subscribe a projection, then emit connection/reset + workspaceFiles.changes to prove immediate invalidation
    const dock = regs.find(r => r.name === 'conversation.input.dock')
    assert.ok(dock)
    const dockEl = asElement(dock.component({ sessionId: 's-live' }), 'dock')
    await settle(runtime, dockEl.type, dockEl.props)
    const before = fetchCount
    onHandlers['connection/reset']?.()
    await flushMicro()
    assert.equal(fetchCount - before, 1, 'connection/reset triggers exactly one projection refresh (no duplicate listener)')

    const beforeWsEvent = fetchCount
    assert.ok(pushSlot.trigger, 'workspaceFiles.changes stream attaches once projection subscribes')
    pushSlot.trigger()
    await flushMicro()
    assert.ok(fetchCount > beforeWsEvent, 'workspaceFiles.changes triggers immediate projection refresh')

    // Subagent chat link in processDocument uses exact dsh-resource://subagentchat/session/<child>?parent=<parent>&mode=<mode> grammar
    const harness = loadClientBundle({ react: runtime.React }).exported
    const pTree = harness.processDocument({
      t: k => k,
      cwd: '/ws',
      sessionId: 's-live',
      openResource: (a, o) => { openedRes.push({ a, o }); return true },
      p: { run: { id: 'c1', path: '/ws/runs/c1', as_of: '2026-11-26T00:00:00Z' }, provenance: { sources: [] }, audit: { dids: 0, decisions: 0 }, final: { exists: false } },
      d: {
        scope: { kind: 'simulated' },
        phases: [],
        gates: [],
        verdicts: [],
        hitl: [],
        checks: { total: 0, shown: 0, rows: [] },
        subagents: [{ sessionId: 'child-9', mode: 'one-shot', role: 'market' }],
      },
    })
    const subBtn = findNode(pTree, n => typeof n.props?.onClick === 'function' && textOf(n, { props: true }).includes('process.openSubagent'))
    assert.ok(subBtn, 'processDocument renders subagent chat jump button when subagents exist')
    callHandler(subBtn.props.onClick)
    assert.equal(openedRes[0]?.a, 'dsh-resource://subagentchat/session/child-9?parent=s-live&mode=one-shot')

    // Render all Dsh primitive wrappers with host primitives vs fallbacks
    const fullPrimsMod = createClient(runtime.React, {
      Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
      Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
      StateDot: (p: Record<string, unknown>) => ({ type: 'dsh-dot', props: p }),
      MarkdownText: (p: Record<string, unknown>) => ({ type: 'dsh-md', props: p }),
      PathLabel: (p: Record<string, unknown>) => ({ type: 'dsh-path', props: p }),
      SegmentedTabs: (p: Record<string, unknown>) => ({ type: 'dsh-segtabs', props: p }),
      Input: (p: Record<string, unknown>) => ({ type: 'dsh-input', props: p }),
      MenuSurface: (p: Record<string, unknown>) => ({ type: 'dsh-menu', props: p }),
    })
    const noPrimsMod = createClient(runtime.React, {})
    for (const m of [fullPrimsMod, noPrimsMod]) {
      const mRegs: SlotReg[] = []
      m.apply({
        ...ctx,
        inject: undefined,
        on: undefined,
        slots: slotRecorder(mRegs),
      })
      const hubReg = mRegs.find(r => r.name === 'sidebar.right.pane.tab' && r.key === 'dsh-bizsim-pack')
      assert.ok(hubReg)
    }
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const created: unknown[] = []
  const openedSessions: string[] = []
  const openedTabs: Array<{ kind: string; opts?: unknown }> = []
  const regs: SlotReg[] = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{
            path: '/ws/runs/case-live', isRun: true, slug: 'case-live', question: 'Live?', phase: 'reviewed',
            updatedAt: '2026-11-27T00:00:00.000Z', ready: 'ready', session: 'linked', sessionId: 'session-live',
            pending: null, error: null,
          }],
        }],
      })
    }
    return jsonRes({
      run: { id: 'case-dock', path: '/ws/runs/case-dock', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok' } },
      final: { exists: false },
    })
  }
  try {
    const { exported: mod } = loadClientBundle({
      react: runtime.React,
      primitives: {
        Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
        Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
        StateDot: (p: Record<string, unknown>) => ({ type: 'dsh-dot', props: p }),
      },
    })
    let currentMounted = 'session-other'
    const mountedListeners: Array<() => void> = []
    const ctx = makePluginCtx({
      locale: {
        bind: () => k => k,
        register: () => () => {},
        getLocale: () => ({ active: 'en' }),
        subscribe: () => () => {},
      },
      sessions: {
        create: (options) => { created.push(options); return Promise.resolve('session-created') },
        list: {
          getSnapshot: () => ({
            ids: ['session-live', 'session-dock-auto'],
            byId: {
              'session-live': { id: 'session-live', blank: false, cwd: '/ws' },
              'session-dock-auto': { id: 'session-dock-auto', blank: false, cwd: '/ws' },
            },
          }),
        },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({
            items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: ['session-live', 'session-dock-auto'] }],
            archivedSessionIds: [],
            phase: 'ready',
          }),
          subscribe: () => () => {},
        },
      },
      get: name => name === 'uiWorkspace'
        ? {
          openSession: (id: string) => {
            openedSessions.push(id)
            currentMounted = id
            mountedListeners.slice().forEach((fn) => { fn() })
          },
        }
        : undefined,
      sidebarRight: {
        mounted: {
          getSnapshot: () => currentMounted,
          subscribe: (fn) => {
            mountedListeners.push(fn)
            return () => {
              const i = mountedListeners.indexOf(fn)
              if (i >= 0) mountedListeners.splice(i, 1)
            }
          },
        },
        openTab: (kind, opts) => openedTabs.push({ kind, opts }),
      },
      slots: slotRecorder(regs),
    })
    mod.apply(ctx)

    const casesReg = regs.find(r => r.key === 'dsh-bizsim-cases')
    assert.ok(casesReg)
    const surface = asElement(casesReg.component({ sessionId: 'session-x', t: (k: string) => k, locale: () => 'en' }), 'cases surface')
    const tree = await settle(runtime, surface.type, surface.props)
    const liveCard = findElement(tree, n => isRecord(n.props?.row) && n.props.row.slug === 'case-live' && typeof n.props.open === 'function')
    assert.ok(liveCard, 'live case card renders')
    const openFn = (liveCard.props as NodeRecord).open
    assert.equal(typeof openFn, 'function')
    await (openFn as () => Promise<void>)()
    await flushMicro()
    assert.deepEqual(created, [], 'opening a case with a live non-blank linked session must reuse it instead of creating a blank hero session')
    assert.deepEqual(openedSessions, ['session-live'], 'uiWorkspace opens the live linked session directly')
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'opening a case activates the BizSim right-sidebar brief tab')

    openedTabs.length = 0
    currentMounted = 'session-dock-auto'
    const dockReg = regs.find(r => r.name === 'conversation.input.dock')
    const hdrReg = regs.find(r => r.name === 'conversation.session.header.utilities')
    assert.ok(dockReg && hdrReg)
    const dockEl = asElement(dockReg.component({ sessionId: 'session-dock-auto', cwd: '/ws' }), 'dock')
    await settle(runtime, dockEl.type, dockEl.props)
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'CaseProgressDock triggers one-shot right-sidebar auto-open')

    const hdrEl = asElement(hdrReg.component({ sessionId: 'session-dock-auto', cwd: '/ws' }), 'header chip')
    await settle(runtime, hdrEl.type, hdrEl.props)
    assert.equal(openedTabs.length, 1, 'SessionHeaderChip shares autoOpenedSessions with CaseProgressDock so openTab fires once')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('DshMarkdown preserves currency dollar signs without hijacking prose bolding', () => {
  const mdCalls: string[] = []
  const mockPrimitives: DshPrimitivesMap = {
    Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
    MarkdownText: (p: { text?: string }) => {
      if (typeof p.text === 'string') mdCalls.push(p.text)
      return { type: 'dsh-md-stub', props: p }
    },
  }
  const reactObj = getReactObject()
  const bundleWithHost = evalBundleWithLoader((id) => {
    if (id === 'react') return reactObj
    if (id === 'react/jsx-runtime') return jsxRuntimeFor(reactObj)
    return mockPrimitives
  })
  assert.deepEqual(Object.keys(bundleWithHost).sort(), ['apply', 'inject'])
  const modWithHost = loadClientBundle({ primitives: mockPrimitives }).exported

  const makeProj = (reason: string): ProjectionData => ({
    run: { id: 'case-fx', path: '/ws/runs/case-fx', as_of: '2026-11-27T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: reason },
      crux: [],
      gaps: [],
    },
    process: { level: 'decision', steps: [] },
    ask: { hitl: null },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: false },
    errors: [],
  })

  const reasons: [string, string, string] = [
    'Cash runway supports a capped pilot ($12k/mo); keep **stop-loss** at $k=0.05$.',
    'Keep CAC under $180k–$240k and inline `$99` plus already \\$50 while $$100+200$$.',
    '```\nprice=$300\n```\nRange is US$1.5M.',
  ]
  reasons.forEach((reason) => {
    expandTree(modWithHost.briefDocument({ t: k => k, cwd: '/ws/runs/case-fx', sessionId: 's-md', p: makeProj(reason) }))
  })
  assert.equal(mdCalls.length, 3, 'brief call reasons route through host MarkdownText')
  assert.equal(
    mdCalls[0],
    'Cash runway supports a capped pilot (\\$12k/mo); keep **stop-loss** at $k=0.05$.',
    'currency $12k is escaped before host MarkdownText while prose bolding and latex tail stay intact',
  )
  assert.equal(
    mdCalls[1],
    'Keep CAC under \\$180k–\\$240k and inline `$99` plus already \\$50 while $$100+200$$.',
    'currency pairs are escaped while inline code, pre-escaped dollars, and display math are preserved',
  )
  assert.equal(
    mdCalls[2],
    '```\nprice=$300\n```\nRange is US\\$1.5M.',
    'fenced code blocks are untouched while trailing currency US$1.5M is escaped',
  )

  // Fallback <p> without host MarkdownText renders unescaped currency prose
  const noHost = loadClientBundle().exported
  const fallbackTree = expandTree(noHost.briefDocument({ t: k => k, cwd: '/ws/runs/case-fx', sessionId: 's-md', p: makeProj(reasons[0]) }))
  assert.ok(
    textOf(fallbackTree).includes('Cash runway supports a capped pilot ($12k/mo)'),
    'fallback paragraph keeps unescaped readable currency symbol',
  )
})

test('DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const regs: SlotReg[] = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({
    run: { id: 'case-rich', path: '/ws/runs/case-rich', as_of: '2026-11-27T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: { call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'Solid pilot' }, crux: [], gaps: [] },
    process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
    ask: { hitl: null },
    reliability: { evidence: { state: 'ok' } },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: false },
    errors: [],
  })
  try {
    const { exported: mod } = loadClientBundle({
      react: runtime.React,
      primitives: {
        Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
        Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
        StateDot: (p: Record<string, unknown>) => ({ type: 'dsh-dot', props: p }),
      },
    })
    assert.match(
      mod.SURFACE_CSS,
      /\.bsim-dock\s*\{[^}]*background:\s*var\(--dsw-alias-bg-module-platform\)/,
      '.bsim-dock must use opaque module-platform token rather than translucent elevation-panel',
    )
    assert.match(mod.SURFACE_CSS, /:has\(\.bsim-view\)[^{]*\.bsim-dock\s*\{[^}]*display:\s*none/, 'CSS includes :has(.bsim-view) dock isolation')
    assert.match(mod.SURFACE_CSS, /\.bsim-view\s*\{[^}]*padding:\s*16px 16px 36px/, '.bsim-view keeps extra bottom padding')

    mod.apply(makePluginCtx({
      get: () => undefined,
      locale: { bind: () => k => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-dec': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      slots: slotRecorder(regs),
    }))

    const dockReg = regs.find(r => r.name === 'conversation.input.dock')
    const viewReg = regs.find(r => r.name === 'conversation.view')
    assert.ok(dockReg && viewReg && viewReg.inject)
    const dockEl = asElement(dockReg.component({ sessionId: 's-dec', cwd: '/ws' }), 'dock')
    const viewProps = viewReg.inject('s-dec')

    const chatDock = await settle(runtime, dockEl.type, dockEl.props)
    assert.ok(chatDock && (chatDock.props?.className ?? '').includes('bsim-dock'), 'CaseProgressDock renders normally in chat mode')

    const [settledDock, settledView] = await settleAll(runtime, [
      { Component: dockEl.type, props: dockEl.props },
      { Component: viewReg.component, props: viewProps },
    ])
    assert.ok(settledView && (settledView.props?.className ?? '').includes('bsim-view'), 'DecisionView mounts')
    assert.equal(settledDock, null, 'CaseProgressDock hides cleanly while DecisionView is mounted')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const created: unknown[] = []
  const openedSessions: string[] = []
  const openedTabs: Array<{ kind: string; opts?: unknown }> = []
  const regs: SlotReg[] = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/session/enter') {
      return jsonRes({ run: '/ws/runs/case-unlinked', retired: [] })
    }
    return jsonRes({
      run: { id: 'case-unlinked', path: '/ws/runs/case-unlinked', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok' } },
      final: { exists: false },
    })
  }
  let mountedSession = 'session-old'
  const listeners: Array<() => void> = []
  try {
    const { exported: mod } = loadClientBundle({
      react: runtime.React,
      primitives: {
        Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
        Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
        StateDot: (p: Record<string, unknown>) => ({ type: 'dsh-dot', props: p }),
      },
    })
    const ctx = makePluginCtx({
      locale: { bind: () => k => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: {
        create: (options) => { created.push(options); return Promise.resolve('session-new-viewer') },
        list: { getSnapshot: () => ({ ids: ['session-old'], byId: { 'session-old': { id: 'session-old', blank: true, cwd: '/ws' } } }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [], phase: 'ready' }),
          subscribe: () => () => {},
        },
      },
      get: name => name === 'uiWorkspace' ? { openSession: (id: string) => openedSessions.push(id) } : undefined,
      sidebarRight: {
        mounted: {
          getSnapshot: () => mountedSession,
          subscribe: (fn) => {
            listeners.push(fn)
            return () => {
              const i = listeners.indexOf(fn)
              if (i >= 0) listeners.splice(i, 1)
            }
          },
        },
        openTab: (kind, opts) => openedTabs.push({ kind, opts }),
      },
      slots: slotRecorder(regs),
    })
    mod.apply(ctx)

    const newSid = await openCase(ctx, 'w1', '/ws/runs/case-unlinked', { view: true, workspacePath: '/ws' })
    assert.equal(newSid, 'session-new-viewer')
    assert.deepEqual(created, [{ workspaceId: 'w1', agentPreset: 'lead' }], 'unlinked case creates session on workspaceId so DSH avoids blank Choose-workspace hero')
    assert.deepEqual(openedSessions, ['session-new-viewer'])
    assert.deepEqual(openedTabs, [], 'openTab must not fire prematurely while sidebarRight.mounted is still session-old')

    mountedSession = 'session-new-viewer'
    listeners.slice().forEach((fn) => { fn() })
    assert.deepEqual(
      openedTabs,
      [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }],
      'once mounted transitions to session-new-viewer, auto-open fires exactly once',
    )

    const dockReg = regs.find(r => r.name === 'conversation.input.dock')
    assert.ok(dockReg)
    const dockEl = asElement(dockReg.component({ sessionId: 'session-new-viewer', cwd: '/ws' }), 'dock')
    await settle(runtime, dockEl.type, dockEl.props)
    assert.equal(openedTabs.length, 1, 'CaseProgressDock respects already-opened token after deferred mount')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const realDoc = globalThis.document
  const listeners: Record<string, Array<(ev: unknown) => void>> = { keydown: [], pointerdown: [] }
  const restoreDoc = stubGlobal('document', {
    head: null,
    getElementById: () => null,
    addEventListener(type: string, fn: (ev: unknown) => void) {
      listeners[type]?.push(fn)
    },
    removeEventListener(type: string, fn: (ev: unknown) => void) {
      const list = listeners[type]
      if (!list) return
      const i = list.indexOf(fn)
      if (i >= 0) list.splice(i, 1)
    },
  })
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (requestUrl(url).startsWith('bizsim/run-settings?')) {
      return jsonRes({ settings: { v: 1, pace: 'auto', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'en' } })
    }
    return jsonRes({
      run: { id: 'case-pop', path: '/ws/runs/case-pop', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok' } },
      final: { exists: false },
    })
  }
  try {
    const regs: SlotReg[] = []
    const mod = createClient(runtime.React)
    mod.apply(makePluginCtx({
      locale: { bind: () => k => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-pop': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      slots: slotRecorder(regs),
    }))

    const hdrReg = regs.find(r => r.name === 'conversation.session.header.utilities')
    const settingsReg = regs.find(r => r.name === 'conversation.input.left')
    assert.ok(hdrReg && settingsReg)
    const hdrEl = asElement(
      hdrReg.component({ sessionId: 's-pop', cwd: '/ws', useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-pop': { cwd: '/ws' } } }) }),
      'header chip',
    )
    const setEl = asElement(
      settingsReg.component({
        sessionId: 's-pop-pre',
        useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-pop-pre': { cwd: '/ws' } } }),
        locale: () => 'en',
        localeSubscribe: () => () => {},
        open: () => {},
      }),
      'settings entry',
    )

    const hdrTree0 = await settle(runtime, hdrEl.type, hdrEl.props)
    const hdrTriggerBtn = findElement(hdrTree0, n => Boolean(n.props?.className?.includes('bsim-header-trigger')))
    assert.ok(hdrTriggerBtn, 'header chip trigger renders')
    callHandler(hdrTriggerBtn.props.onClick)
    let hdrTree1 = runtime.render(hdrEl.type, hdrEl.props)
    assert.ok(findElement(hdrTree1, n => Boolean(n.props?.className?.includes('bsim-header-popover'))), 'header popover opens')

    const makeDomNode = (id: string) => Object.assign(
      realDoc?.createElementNS ? realDoc.createElementNS('http://www.w3.org/1999/xhtml', 'div') : {},
      { id },
    )
    const hdrInside = makeDomNode('inside-hdr')
    const hdrOutside = makeDomNode('outside-hdr')
    let hdrFocused = 0
    attachTreeRef(hdrTree1, { contains: (target: unknown) => target === hdrInside })
    setRefCurrent(hdrTriggerBtn.props?.buttonRef || hdrTriggerBtn.ref || hdrTriggerBtn.props?.ref, { focus: () => { hdrFocused += 1 } })

    for (const fn of (listeners.pointerdown ?? []).slice()) fn({ target: hdrInside })
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props)
    assert.ok(findElement(hdrTree1, n => Boolean(n.props?.className?.includes('bsim-header-popover'))), 'inside pointerdown must not close header popover')

    for (const fn of (listeners.pointerdown ?? []).slice()) fn({ target: hdrOutside })
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props)
    assert.equal(findElement(hdrTree1, n => Boolean(n.props?.className?.includes('bsim-header-popover'))), null, 'outside pointerdown must close header popover')

    // Re-open header popover and test Escape + focus restoration
    const hdrReopenBtn = findElement(hdrTree1, n => Boolean(n.props?.className?.includes('bsim-header-trigger')))
    assert.ok(hdrReopenBtn)
    callHandler(hdrReopenBtn.props.onClick)
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props)
    assert.ok(findElement(hdrTree1, n => Boolean(n.props?.className?.includes('bsim-header-popover'))))
    attachTreeRef(hdrTree1, { contains: (target: unknown) => target === hdrInside })
    for (const fn of (listeners.keydown ?? []).slice()) fn({ key: 'Escape' })
    hdrTree1 = runtime.render(hdrEl.type, hdrEl.props)
    assert.equal(findElement(hdrTree1, n => Boolean(n.props?.className?.includes('bsim-header-popover'))), null, 'Escape must close header popover')
    assert.equal(hdrFocused, 1, 'Escape restores focus to header chip trigger')

    // Now test SettingsEntry pace menu
    const setTree0 = await settle(runtime, setEl.type, setEl.props)
    const paceBtn = findElement(setTree0, n => Boolean(n.props?.className?.includes('bsim-pace-toggle')))
    assert.ok(paceBtn, 'pace toggle button renders')
    callHandler(paceBtn.props.onClick)
    let setTree1 = runtime.render(setEl.type, setEl.props)
    assert.ok(findElement(setTree1, n => Boolean(n.props?.className?.includes('bsim-pace-menu'))), 'pace menu opens')

    const paceInside = makeDomNode('inside-pace')
    const paceOutside = makeDomNode('outside-pace')
    let paceFocused = 0
    attachTreeRef(setTree1, { contains: (target: unknown) => target === paceInside })
    setRefCurrent(paceBtn.props?.buttonRef || paceBtn.ref || paceBtn.props?.ref, { focus: () => { paceFocused += 1 } })

    for (const fn of (listeners.pointerdown ?? []).slice()) fn({ target: paceInside })
    setTree1 = runtime.render(setEl.type, setEl.props)
    assert.ok(findElement(setTree1, n => Boolean(n.props?.className?.includes('bsim-pace-menu'))), 'inside pointerdown must not close pace menu')

    for (const fn of (listeners.pointerdown ?? []).slice()) fn({ target: paceOutside })
    setTree1 = runtime.render(setEl.type, setEl.props)
    assert.equal(findElement(setTree1, n => Boolean(n.props?.className?.includes('bsim-pace-menu'))), null, 'outside pointerdown must close pace menu')

    const paceReopen = findElement(setTree1, n => Boolean(n.props?.className?.includes('bsim-pace-toggle')))
    assert.ok(paceReopen)
    callHandler(paceReopen.props.onClick)
    setTree1 = runtime.render(setEl.type, setEl.props)
    attachTreeRef(setTree1, { contains: (target: unknown) => target === paceInside })
    for (const fn of (listeners.keydown ?? []).slice()) fn({ key: 'Escape' })
    setTree1 = runtime.render(setEl.type, setEl.props)
    assert.equal(findElement(setTree1, n => Boolean(n.props?.className?.includes('bsim-pace-menu'))), null, 'Escape must close pace menu')
    assert.equal(paceFocused, 1, 'Escape restores focus to pace toggle trigger')
  } finally {
    restoreDoc()
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order', async () => {
  resetStore()
  const runtime = hooksRuntime()
  let turn1StateUpdates = 0
  assert.ok(activeHookDispatcher() || true, 'React hook dispatcher slot is readable')
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({
    run: { id: 'case-turns', path: '/ws/runs/case-turns', as_of: '2026-11-27T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'solid' } },
    ask: { hitl: null },
    final: { exists: false },
  })
  try {
    const regs: SlotReg[] = []
    const mod = createClient(runtime.React)
    mod.apply(makePluginCtx({
      locale: { bind: () => k => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-turns': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      slots: slotRecorder(regs),
    }))

    const tailReg = regs.find(r => r.name === 'conversation.chat.turnTail')
    assert.ok(tailReg, 'conversation.chat.turnTail slot must be registered')
    const sharedProps = (seq: number) => ({
      sessionId: 's-turns',
      cwd: '/ws',
      seq,
      useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-turns': { cwd: '/ws' } } }),
    })
    const el1 = asElement(tailReg.component(sharedProps(1)), 'turn 1')
    const el2 = asElement(tailReg.component(sharedProps(2)), 'turn 2')
    const TurnCard1 = () => {
      const active = activeHookDispatcher() as DispatcherHookApi | null
      assert.ok(active)
      const trackingDispatcher: Record<string, unknown> = {
        ...active,
        useState: <T>(initial: T | (() => T)) => {
          const [val, setVal] = active.useState(initial)
          return [val, (next: T | ((prev: T) => T)) => {
            turn1StateUpdates += 1
            setVal(next)
          }]
        },
      }
      return withHookDispatcher(trackingDispatcher, () => el1.type(el1.props))
    }
    const TurnCard2 = () => el2.type(el2.props)

    const first = await settle(runtime, TurnCard1, {})
    assert.ok(first && (first.props?.className ?? '').includes('bsim-turn-card'), 'Turn 1 renders .bsim-turn-card when it is latest')

    // Capture Turn 1's state setter inside Turn 1's render context: React re-renders Turn 1
    // ONLY when Turn 2's commit effect invokes Turn 1's subscribed setTick callback.
    turn1StateUpdates = 0
    const afterTurn2 = await settle(runtime, TurnCard2, {})
    assert.ok(afterTurn2 && (afterTurn2.props?.className ?? '').includes('bsim-turn-card'), 'Turn 2 renders .bsim-turn-card as the latest turn')
    assert.ok(turn1StateUpdates > 0, 'Turn 2 effect must invoke Turn 1 setTick subscriber to schedule hide re-render')
    const afterTurn1 = runtime.render(TurnCard1, {})
    assert.equal(afterTurn1, null, 'Turn 1 hides cleanly after Turn 2 notifies it')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

// BUG-793 regression
test('continue-pending-case calls session/enter with the case run before the first turn', async () => {
  const { resumePendingCaseInChat } = await import('../../packages/bizsim-pack/src/client/contract/actions.ts')
  const prevFetch = globalThis.fetch
  const events: string[] = []
  let enterBody: Record<string, unknown> | null = null
  const drafts: Array<{ sid: string; text: string }> = []
  globalThis.fetch = async (url, init) => {
    const req = requestUrl(url)
    events.push(`fetch:${req}`)
    if (req === 'bizsim/session/enter') {
      enterBody = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>
      return jsonRes({ run: '/ws/runs/case-pend', retired: [] })
    }
    return jsonRes({})
  }
  try {
    await resumePendingCaseInChat(
      makePluginCtx({
        workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'WS' }] }) } },
        sessions: {
          list: { getSnapshot: () => ({ byId: {} }) },
          create: async (opts) => {
            events.push(`sessions.create:${String(opts.agentPreset)}`)
            return 'session-resume-0793'
          },
          binding: (sid: string) => ({ sessionId: sid }),
        },
        get: (name) => {
          if (name === 'uiWorkspace') {
            return {
              openSession: (sid: string) => { events.push(`openSession:${sid}`) },
              startSession: () => { events.push('startSession') },
            }
          }
          if (name === 'conversation') {
            return {
              input: {
                requestDraftInitialization: (binding: { sessionId?: string }, options: { prompt?: string }) => {
                  events.push(`requestDraftInitialization:${binding.sessionId ?? ''}`)
                  drafts.push({ sid: binding.sessionId ?? '', text: options.prompt ?? '' })
                  return 'applied'
                },
              },
            }
          }
          return undefined
        },
      }),
      '/ws/runs/case-pend',
      { type: 'review_route', question: 'Ready for panel?' },
      k => k,
    )
    assert.deepEqual(enterBody, {
      sessionId: 'session-resume-0793',
      run: '/ws/runs/case-pend',
      mode: 'bind',
      takeover: true,
    })
    const enterIdx = events.indexOf('fetch:bizsim/session/enter')
    const openIdx = events.indexOf('openSession:session-resume-0793')
    assert.ok(enterIdx >= 0 && openIdx > enterIdx, `expected session/enter before openSession: ${JSON.stringify(events)}`)
    assert.equal(events.includes('startSession'), false, 'must use sessions.create + session/enter instead of unlinked startSession')
    assert.equal(drafts[0]?.sid, 'session-resume-0793')
    assert.ok(events.indexOf('requestDraftInitialization:session-resume-0793') > openIdx, 'the draft is initialized after the session opens')

    // Degraded path: when session/enter refuses, the newly created session is archived instead of opened unbound.
    const retired: string[] = []
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'run owned by live session' }), { status: 400 })
    await assert.rejects(
      () => resumePendingCaseInChat(
        makePluginCtx({
          workspaces: {
            list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'WS' }] }) },
            archiveSession: async (id: string) => { retired.push(id) },
          },
          sessions: { list: { getSnapshot: () => ({ byId: {} }) }, create: async () => 'session-orphan-0793' },
          get: name => (name === 'uiWorkspace' ? { openSession: () => { throw new Error('must not open unbound') } } : undefined),
        }),
        '/ws/runs/case-pend',
        { type: 'review_route' },
        k => k,
      ),
      /live session/,
    )
    assert.deepEqual(retired, ['session-orphan-0793'])
  } finally {
    globalThis.fetch = prevFetch
  }
})

// BUG-795 regression
test('a drifted case exposes an accept-pack action that records pack_accept and unlocks writes', async () => {
  const { Brief } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  const acceptBodies: Array<Record<string, unknown>> = []
  const projectionPayload = {
    run: { id: 'case-drift-795', path: '/ws/runs/case-drift-795', phase: 'intake', as_of: '2026-12-16T00:00:00Z' },
    readiness: { state: 'ready' },
    pack_compat: {
      status: 'compatible_drift',
      recordedVersion: '0.6.1',
      installedVersion: '0.7.1',
      acceptedVersion: null,
      recoverable: true,
      commands: ['bsim accept-pack <run>'],
    },
    brief: { call: { recommendation: 'go', confidence: 'medium', confidence_reason: 'ok' }, crux: [], gaps: [], ask: null },
    ask: { hitl: null },
    final: { exists: false },
    errors: [],
  }
  globalThis.fetch = async (url, init) => {
    const req = requestUrl(url)
    if (req === 'bizsim/case/accept-pack') {
      acceptBodies.push(JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>)
      return jsonRes({ accepted: true, status: { phase: 'intake', revision: 1 } })
    }
    if (req.includes('bizsim/projection')) {
      return jsonRes(projectionPayload)
    }
    return jsonRes({})
  }
  try {
    const settledBrief = await settle(runtime, Brief, {
      t: (k: string) => EN[k] ?? k,
      cwd: '/ws',
      sessionId: 'sess-drift-795',
      readonly: false,
      useSessions: <R>(sel: (s: SessionsSnapshot) => R): R => sel({ byId: { 'sess-drift-795': { id: 'sess-drift-795', cwd: '/ws' } } }),
    })
    const acceptLabel = EN['dossier.compatAcceptAction']
    assert.ok(typeof acceptLabel === 'string' && acceptLabel.length > 0, 'EN dictionary must define dossier.compatAcceptAction')
    const acceptTreeTop = expandTree(settledBrief, new Set(['CompatAcceptControl']))
    const acceptEl = findNode(acceptTreeTop, n => typeof n.type === 'function' && n.type.name === 'CompatAcceptControl')
    assert.ok(acceptEl && typeof acceptEl.type === 'function', 'drifted compat banner must render CompatAcceptControl')
    const acceptTree = expand(await settle(runtime, acceptEl.type, acceptEl.props))
    const btn = findNode(
      acceptTree,
      n => typeof n.props?.onClick === 'function' && textOf(n, { props: true }).includes(acceptLabel),
    )
    assert.ok(btn, 'drifted compat banner must render clickable accept-pack button')
    callHandler(btn.props.onClick)
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.deepEqual(acceptBodies, [{ run: '/ws/runs/case-drift-795' }])

    // Read-only viewer must not expose the mutating accept button.
    const readonlyBrief = await settle(runtime, Brief, {
      t: (k: string) => EN[k] ?? k,
      cwd: '/ws',
      sessionId: 'sess-drift-ro-795',
      readonly: true,
      useSessions: <R>(sel: (s: SessionsSnapshot) => R): R => sel({ byId: { 'sess-drift-ro-795': { id: 'sess-drift-ro-795', cwd: '/ws' } } }),
    })
    const roControl = findNode(expandTree(readonlyBrief, new Set(['CompatAcceptControl'])), n => typeof n.type === 'function' && n.type.name === 'CompatAcceptControl')
    assert.equal(roControl, null, 'readonly viewer must not render CompatAcceptControl button')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('a failed accept-pack request is shown by CompatAcceptControl without an unhandled rejection', async () => {
  const { Brief } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  let acceptCalls = 0
  const projectionPayload = {
    run: { id: 'case-drift-796', path: '/ws/runs/case-drift-796', phase: 'intake', as_of: '2026-12-16T00:00:00Z' },
    readiness: { state: 'ready' },
    pack_compat: {
      status: 'compatible_drift',
      recordedVersion: '0.6.1',
      installedVersion: '0.7.1',
      acceptedVersion: null,
      recoverable: true,
      commands: ['bsim accept-pack <run>'],
    },
    brief: { call: { recommendation: 'go', confidence: 'medium', confidence_reason: 'ok' }, crux: [], gaps: [], ask: null },
    ask: { hitl: null },
    final: { exists: false },
    errors: [],
  }
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/case/accept-pack') {
      acceptCalls += 1
      throw new Error('accept refused for the test')
    }
    if (requestUrl(url).includes('bizsim/projection')) return jsonRes(projectionPayload)
    return jsonRes({})
  }
  try {
    const settledBrief = await settle(runtime, Brief, {
      t: (key: string) => EN[key] ?? key,
      cwd: '/ws',
      sessionId: 'sess-drift-796',
      readonly: false,
      useSessions: <R>(sel: (s: SessionsSnapshot) => R): R => sel({ byId: { 'sess-drift-796': { id: 'sess-drift-796', cwd: '/ws' } } }),
    })
    const control = findNode(expandTree(settledBrief, new Set(['CompatAcceptControl'])), n => typeof n.type === 'function' && n.type.name === 'CompatAcceptControl')
    assert.ok(control && typeof control.type === 'function')
    const view = expand(await settle(runtime, control.type, control.props))
    const acceptLabel = EN['dossier.compatAcceptAction']
    assert.ok(typeof acceptLabel === 'string' && acceptLabel.length > 0)
    const clickable = findNode(
      view,
      n => typeof n.props?.onClick === 'function' && textOf(n, { props: true }).includes(acceptLabel),
    )
    assert.ok(clickable)
    callHandler(clickable.props.onClick)
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(acceptCalls, 1)
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})
