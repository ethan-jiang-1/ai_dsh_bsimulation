import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as React from 'react'
import { jsxRuntimeFor, loadClientBundle } from '../helpers/client-bundle.ts'
import { BUNDLE, bootClient, flushMicro, mountReal, renderHtml } from '../helpers/real-react.ts'
import { KIND } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { mountEnhancements } from '../../packages/bizsim-pack/src/client/contract/enhancements.tsx'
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

type SlotComponent = React.ComponentType<Record<string, unknown>>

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
  component: SlotComponent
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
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

function getReactObject(): object {
  const ns: object = React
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

function makeDomPrimitives(opts: {
  onMarkdown?: (text: string) => void
  exotic?: boolean
} = {}): DshPrimitivesMap {
  const buttonRender = (p: Record<string, unknown>, ref?: React.ForwardedRef<HTMLButtonElement>) => React.createElement(
    'button',
    {
      ref,
      type: (p.type as 'button' | 'submit' | 'reset' | undefined) ?? 'button',
      role: p.role as string | undefined,
      disabled: p.disabled as boolean | undefined,
      className: p.className as string | undefined,
      title: p.title as string | undefined,
      'aria-label': p['aria-label'] as string | undefined,
      'aria-expanded': p['aria-expanded'] as boolean | undefined,
      'aria-haspopup': p['aria-haspopup'] as boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog' | undefined,
      'data-dsh-btn': 'true',
      'data-variant': p.variant as string | undefined,
      onClick: p.onClick as React.MouseEventHandler<HTMLButtonElement> | undefined,
      onKeyDown: p.onKeyDown as React.KeyboardEventHandler<HTMLButtonElement> | undefined,
    },
    p.icon ? React.createElement('span', { className: 'bsim-btn-icon' }, p.icon as React.ReactNode) : null,
    p.children as React.ReactNode,
  )
  const mdRender = (p: Record<string, unknown>) => {
    if (typeof p.text === 'string') opts.onMarkdown?.(p.text)
    return React.createElement('div', { 'data-dsh-md': 'true' }, p.text as React.ReactNode)
  }
  return {
    Button: opts.exotic
      ? React.forwardRef(buttonRender)
      : (p: Record<string, unknown>) => buttonRender(p, p.ref as React.ForwardedRef<HTMLButtonElement>),
    Tag: (p: Record<string, unknown>) => React.createElement(
      'span',
      { 'data-dsh-tag': 'true', 'data-tone': p.tone as string | undefined, className: p.className as string | undefined },
      p.children as React.ReactNode,
    ),
    StateDot: (p: Record<string, unknown>) => React.createElement(
      'span',
      { 'data-dsh-dot': 'true', 'data-state': p.state as string | undefined, className: p.className as string | undefined },
    ),
    MarkdownText: opts.exotic ? React.memo(mdRender) : mdRender,
    Input: (p: Record<string, unknown>) => React.createElement('input', {
      'data-dsh-input': 'true',
      type: p.type as string | undefined,
      value: p.value as string | undefined,
      placeholder: p.placeholder as string | undefined,
      className: p.className as string | undefined,
      'aria-label': p['aria-label'] as string | undefined,
      onChange: p.onChange as React.ChangeEventHandler<HTMLInputElement> | undefined,
    }),
    SegmentedTabs: (p: Record<string, unknown>) => {
      const items = (p.items as Array<{ value: string; label: string }> | undefined) ?? []
      const onChange = p.onChange as ((value: string) => void) | undefined
      return React.createElement(
        'div',
        { 'data-dsh-segtabs': 'true', 'data-value': p.value as string, role: 'tablist', className: p.className as string | undefined },
        items.map(item => React.createElement(
          'button',
          {
            key: item.value,
            type: 'button',
            role: 'tab',
            'data-tab-value': item.value,
            'aria-selected': item.value === p.value,
            onClick: () => { onChange?.(item.value) },
          },
          item.label,
        )),
      )
    },
    MenuSurface: (p: Record<string, unknown>) => React.createElement(
      'div',
      { 'data-dsh-menu': 'true', className: p.className as string | undefined, style: p.style as React.CSSProperties | undefined },
      p.children as React.ReactNode,
    ),
    PathLabel: (p: Record<string, unknown>) => React.createElement(
      'code',
      { 'data-dsh-path': 'true', className: p.className as string | undefined },
      p.path as React.ReactNode,
    ),
  }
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
      if (typeof c === 'function') {
        regs.push({
          ...(typeof o.name === 'string' ? { name: o.name } : {}),
          ...(typeof o.key === 'string' ? { key: o.key } : {}),
          ...(typeof o.inject === 'function' ? { inject: o.inject as SlotReg['inject'] } : {}),
          component: c as SlotComponent,
        })
      }
      return () => {}
    },
  }
}

function createClient(primitives?: DshPrimitivesMap | null) {
  setDshPrimitives(primitives)
  return { apply, inject }
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find(btn => (btn.textContent ?? '').includes(text))
}

function dispatchPointerDown(target: EventTarget): void {
  const ev = typeof PointerEvent === 'function'
    ? new PointerEvent('pointerdown', { bubbles: true, cancelable: true })
    : new MouseEvent('pointerdown', { bubbles: true, cancelable: true })
  target.dispatchEvent(ev)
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

test('sessionFileAddress encodes DSH resource URIs and FinalLink/DocLink prefer openResource with fallback', async () => {
  const b = bootClient()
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
  const viewReg = registrations.find(r => r.name === 'conversation.view')
  assert.ok(viewReg?.inject)
  const viewInject = viewReg.inject('s-preview')
  const el = b.exported.briefDocument({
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
  })
  const view = await mountReal(el)
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const link = view.container.querySelector<HTMLAnchorElement>('a.bsim-link')
    assert.ok(link, 'FinalLink anchor must render')
    let notPrevented = true
    await React.act(async () => {
      notPrevented = link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    assert.equal(notPrevented, false, 'openResource success prevents browser navigation')
    assert.deepEqual(opened[0], {
      address: 'dsh-resource://file/session/s-preview//ws/case-1/deliverables/FINAL.md',
      opts: { preferNewPane: true },
    })

    // BUG-711: a throwing viewer is a visible refusal, never a raw-route fallback.
    ctx.sidebarRight.openResource = () => { throw new Error('boom') }
    let notPreventedOnThrow = true
    await React.act(async () => {
      notPreventedOnThrow = link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    assert.equal(notPreventedOnThrow, false, 'a failing viewer is owned by the click, not the href')
    assert.ok(view.container.querySelector('[role="alert"]'), 'failing viewer renders visible refusal alert')
  } finally {
    warnSpy.mockRestore()
    await view.unmount()
    b.disposeAll()
  }
})

test('createClient delegates Button/Tag/StateDot/MarkdownText to React.forwardRef and React.memo DSH ui-primitives and falls back cleanly', async () => {
  const mockPrimitives = makeDomPrimitives({ exotic: true })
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
  const briefView = await mountReal(modExported.briefDocument({
    t: k => k, cwd: '/ws/c', sessionId: 's-exotic', openDocument: openDoc, p: sampleProj,
  }))
  try {
    const tagNode = briefView.container.querySelector('[data-dsh-tag]')
    assert.ok(tagNode, 'DshTag must delegate to host Tag primitive when supplied')
    assert.equal(tagNode.getAttribute('data-tone'), 'danger')
    const mdNode = briefView.container.querySelector('[data-dsh-md]')
    assert.ok(mdNode, 'DshMarkdown must delegate to React.memo MarkdownText when supplied')
    const btnNode = briefView.container.querySelector<HTMLButtonElement>('[data-dsh-btn]')
    assert.ok(btnNode, 'Evidence doc buttons must delegate to React.forwardRef Button when supplied')
    await React.act(async () => { btnNode.click() })
    assert.deepEqual(openCalls[0], { sid: 's-exotic', rpath: '/ws/c', rel: 'basis/BASIS.md' })
  } finally {
    await briefView.unmount()
  }

  const sampleProcess = JSON.parse(JSON.stringify({
    scope: { kind: 'simulated' },
    phases: [{ id: 'intake', stage: 'active', summary: null, exception: null, gates: [] }],
    gates: [],
    checks: { total: 0, shown: 0, rows: [] },
    verdicts: [],
    hitl: [],
  })) as ProcessDetail
  const procView = await mountReal(modExported.processDocument({
    t: k => k,
    cwd: '/ws/c',
    p: sampleProj,
    d: sampleProcess,
  }))
  try {
    const dotNode = procView.container.querySelector('[data-dsh-dot]')
    assert.ok(dotNode, 'DshStateDot must delegate to host StateDot primitive when supplied')
    assert.equal(dotNode.getAttribute('data-state'), 'ongoing')
  } finally {
    await procView.unmount()
  }

  // Verify DecisionView (not only decisionDocument) threads openDocument into FinalLink + EvidenceFooter
  resetStore()
  const registrations: SlotReg[] = []
  const dvModExported = createClient(mockPrimitives)
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes(sampleProj)
  let dvView: Awaited<ReturnType<typeof mountReal>> | undefined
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
    dvView = await mountReal(React.createElement(dv.component, injected))
    await vi.waitFor(() => {
      assert.ok(dvView!.container.querySelector('a.bsim-link'), 'DecisionView must render FinalLink')
    })
    const dvAnchor = dvView.container.querySelector<HTMLAnchorElement>('a.bsim-link')!
    let notPrevented = true
    await React.act(async () => {
      notPrevented = dvAnchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    assert.equal(notPrevented, false)
    assert.equal(openCalls[openCalls.length - 1]?.address, 'dsh-resource://file/session/s-dv//ws/c/deliverables/FINAL.md')
  } finally {
    await dvView?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
  loadClientBundle()
})

test('CockpitHub SegmentedTabs switch sections, deep-link from SettingsEntry, and Cases main hub filters, previews, and starts Lead sessions', async () => {
  resetStore()
  const startCalls: Array<{ wsId?: string | undefined; opts?: unknown }> = []
  const tabOpens: Array<{ kind: string; opts?: unknown }> = []
  const regs: SlotReg[] = []
  const mockPrims = makeDomPrimitives()
  const hubMod = createClient(mockPrims)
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
  const mounted: Array<Awaited<ReturnType<typeof mountReal>>> = []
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
    const entryView = await mountReal(React.createElement(settingsEntry.component, { sessionId: 's-1' }))
    mounted.push(entryView)
    const entryBtn = entryView.container.querySelector<HTMLButtonElement>('[data-dsh-btn]')
    assert.ok(entryBtn, 'SettingsEntry primary button must render')
    await React.act(async () => { entryBtn.click() })
    assert.deepEqual(tabOpens[0], { kind: 'bizsim-cockpit', opts: { params: { section: 'settings' } } })

    // CockpitHub renders 2 primary SegmentedTabs (brief | process), drops ghost 'decision' section,
    // shows a secondary back-to-brief bar when navigated to 'settings', reads real DSH useTabInfo().tab.navigation, & honors revision bumps
    const hub = regs.find(r => r.name === 'sidebar.right.pane.tab' && r.key === 'dsh-bizsim-pack')
    assert.ok(hub)
    let navSnap = { params: { section: 'settings' }, revision: 1 }
    const useTabInfoStub = () => ({ tab: { navigation: navSnap } })
    const hubView = await mountReal(React.createElement(hub.component, { sessionId: 's-1', useTabInfo: useTabInfoStub }))
    mounted.push(hubView)
    await vi.waitFor(() => {
      assert.ok(findButtonByText(hubView.container, 'hub.backToBrief'), 'secondary settings panel must offer a one-click return to brief')
    })
    assert.equal(hubView.container.querySelector('[data-dsh-segtabs]'), null, 'secondary settings view hides brief|process segmented tabs')
    assert.match(hubView.text(), /settings\.noWorkspace|settings\.loading|settings\./, 'explicit settings navigation must render SettingsTab')
    const backBtn = findButtonByText(hubView.container, 'hub.backToBrief')!
    await React.act(async () => { backBtn.click() })
    await vi.waitFor(() => {
      assert.ok(hubView.container.querySelector('[data-dsh-segtabs]'), 'CockpitHub must render DshSegmentedTabs on brief/process')
    })
    const seg = hubView.container.querySelector('[data-dsh-segtabs]')!
    const segValues = Array.from(seg.querySelectorAll('[data-tab-value]')).map(el => el.getAttribute('data-tab-value'))
    assert.deepEqual(segValues, ['brief', 'process'], 'primary right-sidebar tabs must stay orthogonal (brief | process only)')
    assert.equal(seg.getAttribute('data-value'), 'brief', 'manual return to brief persists while revision is unchanged')

    navSnap = { params: { section: 'decision' }, revision: 2 }
    await hubView.rerender(React.createElement(hub.component, { sessionId: 's-1', useTabInfo: useTabInfoStub }))
    await vi.waitFor(() => {
      assert.equal(hubView.container.querySelector('[data-dsh-segtabs]')?.getAttribute('data-value'), 'brief', 'retired ghost decision section must normalize back to brief')
    })

    navSnap = { params: { section: 'process' }, revision: 3 }
    await hubView.rerender(React.createElement(hub.component, { sessionId: 's-1', useTabInfo: useTabInfoStub }))
    await vi.waitFor(() => {
      assert.equal(hubView.container.querySelector('[data-dsh-segtabs]')?.getAttribute('data-value'), 'process', 'useTabInfo navigation revision change re-routes section')
    })

    // Cases main hub filters, searches, renders right-pane preview, and starts Lead session via uiWorkspace.startSession
    const casesMain = regs.find(r => r.name === 'main' && r.key === 'dsh-bizsim-cases')
    assert.ok(casesMain, 'Cases must register in main slot')
    const rootUseSessions = <R>(selector: (s: SessionsSnapshot) => R): R => selector({
      byId: {
        's-bg': { id: 's-bg', cwd: '/ws-other', retainedBy: { mainView: 0 } },
        's-1': { id: 's-1', cwd: '/ws', retainedBy: { mainView: 1 } },
      },
    })
    const casesView = await mountReal(React.createElement(casesMain.component, { useSessions: rootUseSessions }))
    mounted.push(casesView)
    await vi.waitFor(() => {
      assert.ok(casesView.container.querySelector('.bsim-case'), 'Cases main hub renders case cards')
    })
    const firstCard = casesView.container.querySelector<HTMLElement>('.bsim-case')!
    assert.equal(firstCard.querySelector('.bsim-case-question-title')?.getAttribute('title'), 'case-alpha')
    assert.match(firstCard.textContent ?? '', /cases\.current/, 'root-scoped Cases resolves retainedBy.mainView session to mark current run')
    assert.ok(casesView.container.querySelector('[data-dsh-input]'), 'Cases main hub must render DshInput search')
    const newBtn = findButtonByText(casesView.container, 'cases.newSession')
    assert.ok(newBtn, 'Cases main hub must render New session CTA')
    await React.act(async () => { newBtn.click() })
    assert.deepEqual(startCalls[0], { wsId: undefined, opts: { agentPreset: 'lead' } })
    assert.equal(casesView.container.querySelector('aside.bsim-cases-detail'), null, 'Cases main hub omits empty right-pane detail container until a case is selected')

    // Selecting a case renders its live preview in the right detail pane
    await React.act(async () => { firstCard.click() })
    await vi.waitFor(() => {
      assert.ok(casesView.container.querySelector('aside.bsim-cases-detail'), 'Selecting a case mounts right-pane detail container')
      assert.ok(casesView.container.querySelector('.bsim-cases-detail-head'), 'Selecting a case must open the right-pane detail header')
      assert.match(casesView.container.querySelector('aside.bsim-cases-detail')?.textContent ?? '', /Strong margin/)
    })
    assert.match(casesView.container.querySelector('aside.bsim-cases-detail')?.textContent ?? '', /Expand to APAC\?/)
    assert.match(casesView.html(), /case-alpha/)

    // Minimal host without uiWorkspace.startSession never emits an unhandled rejection on New session CTA
    const minimalRegs: SlotReg[] = []
    const minimalCreated: unknown[] = []
    const minimalMod = createClient(mockPrims)
    minimalMod.apply(makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ byId: {} }) }, create: (o) => { minimalCreated.push(o); return Promise.resolve('s-fallback') } },
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'Workspace 1' }], phase: 'ready' }), subscribe: () => () => {} } },
      get: () => undefined,
      slots: slotRecorder(minimalRegs),
    }))
    const minCases = minimalRegs.find(r => r.name === 'main' && r.key === 'dsh-bizsim-cases')
    assert.ok(minCases)
    const minView = await mountReal(React.createElement(minCases.component, {}))
    mounted.push(minView)
    await vi.waitFor(() => {
      assert.ok(findButtonByText(minView.container, 'cases.newSession'), 'Minimal host Cases renders New session CTA')
    })
    await React.act(async () => {
      findButtonByText(minView.container, 'cases.newSession')!.click()
      await flushMicro()
    })
    assert.deepEqual(minimalCreated[0], { workspaceId: 'w1', agentPreset: 'lead' })
  } finally {
    for (const m of mounted.reverse()) await m.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('Optional commandUi, shortcuts, quick-pace menu, file-change invalidation, and subagentchat links work cleanly', async () => {
  resetStore()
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
  const mounted: Array<Awaited<ReturnType<typeof mountReal>>> = []
  try {
    const domPrims = makeDomPrimitives()
    const mod = createClient({ Button: domPrims.Button, MenuSurface: domPrims.MenuSurface })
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
    const entryView = await mountReal(React.createElement(entry.component, { sessionId: 's-live', open: eOpen }))
    mounted.push(entryView)
    await vi.waitFor(() => {
      assert.ok(entryView.container.querySelector('.bsim-pace-toggle'), 'SettingsEntry exposes quick-pace toggle trigger')
    })
    const toggle = entryView.container.querySelector<HTMLButtonElement>('.bsim-pace-toggle')!
    await React.act(async () => { toggle.click() })
    await vi.waitFor(() => {
      assert.ok(entryView.container.querySelector('.bsim-pace-menu'), 'quick-pace menu opens')
    })
    const menuBtns1 = entryView.container.querySelectorAll<HTMLButtonElement>('.bsim-pace-menu button')
    assert.equal(menuBtns1.length, 5, 'quick-pace menu lists 4 paces + full settings (no engine choices)')
    await React.act(async () => {
      menuBtns1[2]!.click()
      await flushMicro()
    })
    await React.act(async () => { toggle.click() })
    await vi.waitFor(() => {
      assert.ok(entryView.container.querySelector('.bsim-pace-menu'))
    })
    const menuBtns2 = entryView.container.querySelectorAll<HTMLButtonElement>('.bsim-pace-menu button')
    await React.act(async () => { menuBtns2[menuBtns2.length - 1]!.click() })

    // Subscribe a projection, then emit connection/reset + workspaceFiles.changes to prove immediate invalidation
    const dock = regs.find(r => r.name === 'conversation.input.dock')
    assert.ok(dock)
    const dockView = await mountReal(React.createElement(dock.component, { sessionId: 's-live' }))
    mounted.push(dockView)
    await vi.waitFor(() => { assert.ok(fetchCount >= 1) })
    const before = fetchCount
    await React.act(async () => {
      onHandlers['connection/reset']?.()
      await flushMicro()
    })
    assert.equal(fetchCount - before, 1, 'connection/reset triggers exactly one projection refresh (no duplicate listener)')

    const beforeWsEvent = fetchCount
    assert.ok(pushSlot.trigger, 'workspaceFiles.changes stream attaches once projection subscribes')
    await React.act(async () => {
      pushSlot.trigger!()
      await flushMicro()
    })
    assert.ok(fetchCount > beforeWsEvent, 'workspaceFiles.changes triggers immediate projection refresh')

    // Subagent chat link in processDocument uses exact dsh-resource://subagentchat/session/<child>?parent=<parent>&mode=<mode> grammar
    const harness = loadClientBundle({ primitives: domPrims }).exported
    const procView = await mountReal(harness.processDocument({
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
    }))
    mounted.push(procView)
    const subBtn = findButtonByText(procView.container, 'process.openSubagent')
    assert.ok(subBtn, 'processDocument renders subagent chat jump button when subagents exist')
    await React.act(async () => { subBtn.click() })
    assert.equal(openedRes[0]?.a, 'dsh-resource://subagentchat/session/child-9?parent=s-live&mode=one-shot')

    // Render all Dsh primitive wrappers with host primitives vs fallbacks
    const fullPrimsMod = createClient(domPrims)
    const noPrimsMod = createClient({})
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
    for (const m of mounted.reverse()) await m.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open', async () => {
  resetStore()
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
  const mounted: Array<Awaited<ReturnType<typeof mountReal>>> = []
  try {
    const domPrims = makeDomPrimitives()
    const { exported: mod } = loadClientBundle({
      primitives: { Button: domPrims.Button, Tag: domPrims.Tag, StateDot: domPrims.StateDot },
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
    const casesView = await mountReal(React.createElement(casesReg.component, {
      sessionId: 'session-x',
      t: (k: string) => k,
      locale: () => 'en',
    }))
    mounted.push(casesView)
    await vi.waitFor(() => {
      assert.ok(casesView.container.querySelector('.bsim-case'), 'live case card renders')
    })
    const openBtn = casesView.container.querySelector<HTMLButtonElement>('.bsim-case button')
    assert.ok(openBtn)
    await React.act(async () => {
      openBtn.click()
      await flushMicro()
    })
    assert.deepEqual(created, [], 'opening a case with a live non-blank linked session must reuse it instead of creating a blank hero session')
    assert.deepEqual(openedSessions, ['session-live'], 'uiWorkspace opens the live linked session directly')
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'opening a case activates the BizSim right-sidebar brief tab')

    openedTabs.length = 0
    currentMounted = 'session-dock-auto'
    const dockReg = regs.find(r => r.name === 'conversation.input.dock')
    const hdrReg = regs.find(r => r.name === 'conversation.session.header.utilities')
    assert.ok(dockReg && hdrReg)
    const dockView = await mountReal(React.createElement(dockReg.component, { sessionId: 'session-dock-auto', cwd: '/ws' }))
    mounted.push(dockView)
    await vi.waitFor(() => {
      assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'CaseProgressDock triggers one-shot right-sidebar auto-open')
    })

    const hdrView = await mountReal(React.createElement(hdrReg.component, { sessionId: 'session-dock-auto', cwd: '/ws' }))
    mounted.push(hdrView)
    await flushMicro()
    assert.equal(openedTabs.length, 1, 'SessionHeaderChip shares autoOpenedSessions with CaseProgressDock so openTab fires once')
  } finally {
    for (const m of mounted.reverse()) await m.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('DshMarkdown preserves currency dollar signs without hijacking prose bolding', () => {
  const mdCalls: string[] = []
  const mockPrimitives = makeDomPrimitives({ onMarkdown: (text) => { mdCalls.push(text) } })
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
    renderHtml(modWithHost.briefDocument({ t: k => k, cwd: '/ws/runs/case-fx', sessionId: 's-md', p: makeProj(reason) }))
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
  const fallbackText = renderHtml(noHost.briefDocument({ t: k => k, cwd: '/ws/runs/case-fx', sessionId: 's-md', p: makeProj(reasons[0]) }))
  assert.ok(
    fallbackText.includes('Cash runway supports a capped pilot ($12k/mo)'),
    'fallback paragraph keeps unescaped readable currency symbol',
  )
})

test('DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop', async () => {
  resetStore()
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
  let chatView: Awaited<ReturnType<typeof mountReal>> | undefined
  let combinedView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const domPrims = makeDomPrimitives()
    const { exported: mod } = loadClientBundle({
      primitives: { Button: domPrims.Button, Tag: domPrims.Tag, StateDot: domPrims.StateDot },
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
    const viewProps = viewReg.inject('s-dec')

    chatView = await mountReal(React.createElement(dockReg.component, { sessionId: 's-dec', cwd: '/ws' }))
    await vi.waitFor(() => {
      assert.ok(chatView!.container.querySelector('.bsim-dock'), 'CaseProgressDock renders normally in chat mode')
    })
    await chatView.unmount()
    chatView = undefined

    combinedView = await mountReal(React.createElement(
      React.Fragment,
      null,
      React.createElement(dockReg.component, { sessionId: 's-dec', cwd: '/ws' }),
      React.createElement(viewReg.component, viewProps),
    ))
    await vi.waitFor(() => {
      assert.ok(combinedView!.container.querySelector('.bsim-view'), 'DecisionView mounts')
      assert.equal(combinedView!.container.querySelector('.bsim-dock'), null, 'CaseProgressDock hides cleanly while DecisionView is mounted')
    })
  } finally {
    await chatView?.unmount()
    await combinedView?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session', async () => {
  resetStore()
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
  let dockView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const domPrims = makeDomPrimitives()
    const { exported: mod } = loadClientBundle({
      primitives: { Button: domPrims.Button, Tag: domPrims.Tag, StateDot: domPrims.StateDot },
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
    dockView = await mountReal(React.createElement(dockReg.component, { sessionId: 'session-new-viewer', cwd: '/ws' }))
    await flushMicro()
    assert.equal(openedTabs.length, 1, 'CaseProgressDock respects already-opened token after deferred mount')
  } finally {
    await dockView?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown', async () => {
  resetStore()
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
  let hdrView: Awaited<ReturnType<typeof mountReal>> | undefined
  let setView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const regs: SlotReg[] = []
    const mod = createClient()
    mod.apply(makePluginCtx({
      locale: { bind: () => k => k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-pop': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      slots: slotRecorder(regs),
    }))

    const hdrReg = regs.find(r => r.name === 'conversation.session.header.utilities')
    const settingsReg = regs.find(r => r.name === 'conversation.input.left')
    assert.ok(hdrReg && settingsReg)

    hdrView = await mountReal(React.createElement(hdrReg.component, {
      sessionId: 's-pop',
      cwd: '/ws',
      useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-pop': { cwd: '/ws' } } }),
    }))
    await vi.waitFor(() => {
      assert.ok(hdrView!.container.querySelector('.bsim-header-trigger'), 'header chip trigger renders')
    })
    const hdrTriggerBtn = hdrView.container.querySelector<HTMLButtonElement>('.bsim-header-trigger')!
    await React.act(async () => { hdrTriggerBtn.click() })
    const hdrPop = hdrView.container.querySelector('.bsim-header-popover')
    assert.ok(hdrPop, 'header popover opens')

    await React.act(async () => { dispatchPointerDown(hdrPop) })
    assert.ok(hdrView.container.querySelector('.bsim-header-popover'), 'inside pointerdown must not close header popover')

    await React.act(async () => { dispatchPointerDown(document.body) })
    assert.equal(hdrView.container.querySelector('.bsim-header-popover'), null, 'outside pointerdown must close header popover')

    // Re-open header popover and test Escape + real DOM focus restoration
    await React.act(async () => { hdrTriggerBtn.click() })
    assert.ok(hdrView.container.querySelector('.bsim-header-popover'))
    await React.act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    assert.equal(hdrView.container.querySelector('.bsim-header-popover'), null, 'Escape must close header popover')
    assert.equal(document.activeElement, hdrTriggerBtn, 'Escape restores focus to header chip trigger')

    // Now test SettingsEntry pace menu
    setView = await mountReal(React.createElement(settingsReg.component, {
      sessionId: 's-pop-pre',
      useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-pop-pre': { cwd: '/ws' } } }),
      locale: () => 'en',
      localeSubscribe: () => () => {},
      open: () => {},
    }))
    await vi.waitFor(() => {
      assert.ok(setView!.container.querySelector('.bsim-pace-toggle'), 'pace toggle button renders')
    })
    const paceBtn = setView.container.querySelector<HTMLButtonElement>('.bsim-pace-toggle')!
    await React.act(async () => { paceBtn.click() })
    const paceMenu = setView.container.querySelector('.bsim-pace-menu')
    assert.ok(paceMenu, 'pace menu opens')

    await React.act(async () => { dispatchPointerDown(paceMenu) })
    assert.ok(setView.container.querySelector('.bsim-pace-menu'), 'inside pointerdown must not close pace menu')

    await React.act(async () => { dispatchPointerDown(document.body) })
    assert.equal(setView.container.querySelector('.bsim-pace-menu'), null, 'outside pointerdown must close pace menu')

    await React.act(async () => { paceBtn.click() })
    assert.ok(setView.container.querySelector('.bsim-pace-menu'))
    await React.act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    assert.equal(setView.container.querySelector('.bsim-pace-menu'), null, 'Escape must close pace menu')
    assert.equal(document.activeElement, paceBtn, 'Escape restores focus to pace toggle trigger')
  } finally {
    await hdrView?.unmount()
    await setView?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({
    run: { id: 'case-turns', path: '/ws/runs/case-turns', as_of: '2026-11-27T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'solid' } },
    ask: { hitl: null },
    final: { exists: false },
  })
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const regs: SlotReg[] = []
    const mod = createClient()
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

    const renderTurns = (showSecond: boolean) => React.createElement(
      'div',
      null,
      React.createElement('div', { 'data-turn': '1' }, React.createElement(tailReg.component, sharedProps(1))),
      showSecond
        ? React.createElement('div', { 'data-turn': '2' }, React.createElement(tailReg.component, sharedProps(2)))
        : null,
    )

    view = await mountReal(renderTurns(false))
    await vi.waitFor(() => {
      assert.ok(view!.container.querySelector('[data-turn="1"] .bsim-turn-card'), 'Turn 1 renders .bsim-turn-card when it is latest')
    })

    await view.rerender(renderTurns(true))
    await vi.waitFor(() => {
      assert.equal(view!.container.querySelector('[data-turn="1"] .bsim-turn-card'), null, 'Turn 1 hides cleanly after Turn 2 mounts')
      assert.ok(view!.container.querySelector('[data-turn="2"] .bsim-turn-card'), 'Turn 2 renders .bsim-turn-card as the latest turn')
    })
  } finally {
    await view?.unmount()
    globalThis.fetch = prevFetch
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
  let activeView: Awaited<ReturnType<typeof mountReal>> | undefined
  let roView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const acceptLabel = EN['dossier.compatAcceptAction']
    assert.ok(typeof acceptLabel === 'string' && acceptLabel.length > 0, 'EN dictionary must define dossier.compatAcceptAction')

    activeView = await mountReal(React.createElement(Brief, {
      t: (k: string) => EN[k] ?? k,
      cwd: '/ws',
      sessionId: 'sess-drift-795',
      readonly: false,
      useSessions: <R>(sel: (s: SessionsSnapshot) => R): R => sel({ byId: { 'sess-drift-795': { id: 'sess-drift-795', cwd: '/ws' } } }),
    }))
    await vi.waitFor(() => {
      assert.ok(findButtonByText(activeView!.container, acceptLabel), 'drifted compat banner must render clickable accept-pack button')
    })
    const btn = findButtonByText(activeView.container, acceptLabel)!
    await React.act(async () => { btn.click() })
    await vi.waitFor(() => { assert.deepEqual(acceptBodies, [{ run: '/ws/runs/case-drift-795' }]) })

    // Read-only viewer must not expose the mutating accept button.
    roView = await mountReal(React.createElement(Brief, {
      t: (k: string) => EN[k] ?? k,
      cwd: '/ws',
      sessionId: 'sess-drift-ro-795',
      readonly: true,
      useSessions: <R>(sel: (s: SessionsSnapshot) => R): R => sel({ byId: { 'sess-drift-ro-795': { id: 'sess-drift-ro-795', cwd: '/ws' } } }),
    }))
    await vi.waitFor(() => {
      assert.match(roView!.text(), /0\.6\.1/)
    })
    assert.equal(findButtonByText(roView.container, acceptLabel), undefined, 'readonly viewer must not render CompatAcceptControl button')
  } finally {
    await activeView?.unmount()
    await roView?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('a failed accept-pack request is shown by CompatAcceptControl without an unhandled rejection', async () => {
  const { Brief } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const prevFetch = globalThis.fetch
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
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const acceptLabel = EN['dossier.compatAcceptAction']
    assert.ok(typeof acceptLabel === 'string' && acceptLabel.length > 0)
    view = await mountReal(React.createElement(Brief, {
      t: (key: string) => EN[key] ?? key,
      cwd: '/ws',
      sessionId: 'sess-drift-796',
      readonly: false,
      useSessions: <R>(sel: (s: SessionsSnapshot) => R): R => sel({ byId: { 'sess-drift-796': { id: 'sess-drift-796', cwd: '/ws' } } }),
    }))
    await vi.waitFor(() => {
      assert.ok(findButtonByText(view!.container, acceptLabel), 'CompatAcceptControl renders accept button')
    })
    await React.act(async () => {
      findButtonByText(view!.container, acceptLabel)!.click()
    })
    await vi.waitFor(() => {
      assert.equal(acceptCalls, 1)
      const errEl = view!.container.querySelector('.bsim-state--error')
      assert.ok(errEl, 'failed accept-pack renders error element')
      assert.match(errEl.textContent ?? '', /accept refused for the test/)
    })
  } finally {
    await view?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('mountEnhancements shortcut bizsim.cockpit.open preserves this binding on sidebarRight', () => {
  class StrictSidebarRight {
    readonly calls: Array<{ kind: string; target: unknown }> = []
    openTab(): void {}
    commandTarget(raw: unknown): unknown {
      if (!(this instanceof StrictSidebarRight)) throw new TypeError('unbound commandTarget')
      return typeof raw === 'string' && raw ? { id: raw } : null
    }
    openTabFromTarget(kind: string, target: unknown): void {
      if (!(this instanceof StrictSidebarRight)) throw new TypeError('unbound openTabFromTarget')
      this.calls.push({ kind, target })
    }
  }
  const sidebarRight = new StrictSidebarRight()
  let registered: { resolve?: (input?: { target?: unknown }) => { status?: string; run?: () => void } } | null = null
  const shortcuts = { register: (spec: NonNullable<typeof registered>) => { registered = spec; return () => {} } }
  mountEnhancements(
    makePluginCtx({
      sidebarRight,
      inject: (deps: readonly string[], fn: (scope: ClientPluginContext) => void) => {
        if (!deps.includes('shortcuts')) return
        fn(makePluginCtx({
          sidebarRight,
          get: (name: string) => (name === 'shortcuts' ? shortcuts : null),
          effect: (cb: () => void) => { cb() },
        }))
      },
    }),
    (k: string) => k,
  )
  const shortcut = registered as { resolve?: (input?: { target?: unknown }) => { status?: string; run?: () => void } } | null
  assert.ok(shortcut?.resolve)
  const outcome = shortcut.resolve({ target: 'ws-1' })
  assert.equal(outcome.status, 'handled')
  assert.doesNotThrow(() => { outcome.run?.() })
  assert.deepEqual(sidebarRight.calls, [{ kind: KIND, target: { id: 'ws-1' } }])
})
