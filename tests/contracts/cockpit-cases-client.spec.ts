import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { childrenOf, hooksRuntime, settle, withInertHooks } from '../helpers/client-hooks.ts'
import { loadClientBundle, type TestNode, type TestProps } from '../helpers/client-bundle.ts'
import { CASES_ID } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { Cases } from '../../packages/bizsim-pack/src/client/cases/cases.tsx'
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { setTabActiveViewer, trackTabMainView } from '../../packages/bizsim-pack/src/client/contract/viewer-tabs.ts'
import type {
  CaseRunRow,
  ClientPluginContext,
  OpenDocumentFn,
  SessionSummary,
  Translator,
  WorkspaceItem,
  WorkspacesService,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'

type RenderFn = (props?: Record<string, unknown>) => unknown
type NodeRecord = Record<string, unknown>

interface SlotReg {
  name?: string
  key?: string
  component: RenderFn
}

interface ElementLike {
  type: RenderFn
  props: TestProps
}

const ZH_DICT: Record<string, string> = ZH
const EN_DICT: Record<string, string> = EN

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

function badJsonRes(status = 200): Response {
  return new Response('{bad-json', { status })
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

function callHandler(fn: unknown, ...args: unknown[]): void {
  assert.equal(typeof fn, 'function', 'expected callable handler')
  ;(fn as (...a: unknown[]) => void)(...args)
}

function makePluginCtx(overrides: Partial<ClientPluginContext> = {}): ClientPluginContext {
  return {
    effect: (fn) => { fn() },
    locale: {
      bind: () => k => k,
      register: () => () => {},
      getLocale: () => ({ active: 'en' }),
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
    register: (options, component) => {
      if (isRenderFn(component)) {
        regs.push({
          ...(typeof options.name === 'string' ? { name: options.name } : {}),
          ...(typeof options.key === 'string' ? { key: options.key } : {}),
          component,
        })
      }
      return () => {}
    },
  }
}

function expand(node: unknown): unknown {
  if (node === null || node === undefined || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(expand)
  const item = node as TestNode
  if (typeof item.type === 'function') {
    const kids = childrenOf(item)
    const ch = kids.length === 1 ? kids[0] : (kids.length > 1 ? kids : item.props?.children)
    const fn = item.type
    return expand(withInertHooks(() => fn({ ...(item.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) })))
  }
  const kids = childrenOf(item).map(expand)
  const nextProps = item.props ? { ...item.props, children: kids } : item.props
  return { ...item, props: nextProps, kids }
}

function findAll(node: unknown, pred: (n: TestNode) => boolean, out: TestNode[] = []): TestNode[] {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const n of node) findAll(n, pred, out)
    return out
  }
  const item = node as TestNode
  if (pred(item)) out.push(item)
  for (const child of childrenOf(item)) findAll(child, pred, out)
  return out
}

function findDeep(node: unknown, pred: (n: TestNode) => boolean): TestNode | null {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findDeep(item, pred)
      if (hit) return hit
    }
    return null
  }
  const candidate = node as TestNode
  if (pred(candidate)) return candidate
  for (const ch of childrenOf(candidate)) {
    const hit = findDeep(ch, pred)
    if (hit) return hit
  }
  return null
}

// The Cases home is client state: these mount the surface with the hook runtime
// and a fake fetch, so they are contracts (a fake React runtime is not an e2e
// entry), not the route's e2e suite.
/** A client harness whose workspace list can be updated under a stable path set. */
function casesClient(items: WorkspaceItem[]) {
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const registrations: SlotReg[] = []
  const listeners: Array<() => void> = []
  const list = {
    getSnapshot: () => ({ items, phase: 'ready', state: 'idle' }),
    subscribe: (listener: () => void) => { listeners.push(listener); return () => {} },
  }
  const ctx = makePluginCtx({
    sessions: { create: () => Promise.resolve('session-x'), list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list },
    get: () => undefined,
    slots: slotRecorder(registrations),
  })
  exported.apply(ctx)
  const tab = registrations.find(entry => entry.key === CASES_ID)
  assert.ok(tab, 'the Cases tab is registered')
  return {
    runtime,
    tab,
    notify: () => { for (const listener of listeners) listener() },
    replaceItems: (next: WorkspaceItem[]) => { items.length = 0; items.push(...next) },
  }
}

function caseRow(phase: string) {
  return {
    path: '/ws',
    isWorkspace: true,
    runs: [{
      path: '/ws/runs/case-a',
      isRun: true,
      slug: 'case-a',
      question: 'Q1',
      phase,
      ready: 'ready',
      session: 'unlinked',
      sessionId: null,
      pending: null,
      updatedAt: '2026-11-13T00:00:00.000Z',
      error: null,
    }],
  }
}

test('a workspace list update refetches the cases rows', async () => {
  const calls: string[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    calls.push(requestUrl(url))
    return jsonRes({ cases: [caseRow(calls.length === 1 ? 'intake' : 'framed')] })
  }
  const items: WorkspaceItem[] = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }]
  try {
    const client = casesClient(items)
    const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    const first = await settle(client.runtime, surface.type, surface.props)
    assert.equal(calls.length, 1, 'the first mount fetches')
    assert.match(JSON.stringify(first), /intake/)
    client.notify()
    const second = await settle(client.runtime, surface.type, surface.props)
    assert.equal(calls.length, 2, 'the same paths with a new list revision refetch')
    assert.match(JSON.stringify(second), /framed/)
    client.runtime.dispose()
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('a failed refresh keeps the last good cases rows', async () => {
  let fail = false
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => {
    if (fail) return jsonRes({ error: 'boom' }, 500)
    return jsonRes({ cases: [caseRow('intake')] })
  }
  const items: WorkspaceItem[] = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }]
  try {
    const client = casesClient(items)
    const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    const first = await settle(client.runtime, surface.type, surface.props)
    assert.match(JSON.stringify(first), /case-a/)
    fail = true
    client.notify()
    const second = await settle(client.runtime, surface.type, surface.props)
    const text = JSON.stringify(second)
    assert.match(text, /case-a/, 'the last good row stays on the page')
    assert.match(text, /cases\.error/, 'the failed refresh is named')
    client.runtime.dispose()
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale', async () => {
  const calls: string[] = []
  let projectionFails = false
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const target = requestUrl(url)
    calls.push(target)
    if (target.startsWith('bizsim/cases')) {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{
            path: '/ws/runs/case-stale',
            isRun: true,
            slug: 'case-stale',
            question: 'Q-stale?',
            phase: 'reviewed',
            ready: 'ready',
            session: 'linked',
            sessionId: 'stale-session-999',
            pending: null,
            updatedAt: '2026-11-27T00:00:00.000Z',
            error: null,
          }],
        }],
      })
    }
    if (target.includes('bizsim/projection?session=')) {
      return jsonRes({ code: 'no-case', error: 'session missing' }, 404)
    }
    if (target.includes('bizsim/projection?run=')) {
      if (projectionFails) {
        return jsonRes({ error: 'disk read failure' }, 500)
      }
      return jsonRes({
        run: { id: 'case-stale', path: '/ws/runs/case-stale', as_of: '2026-11-27T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'Run-path preview works' }, crux: [], gaps: [] },
        process: { level: 'decision', steps: [] },
        ask: { hitl: null },
        reliability: { evidence: { state: 'ok' } },
        provenance: { sources: [] },
        audit: { dids: 0, decisions: 0 },
        final: { exists: true },
        errors: [],
      })
    }
    return jsonRes({})
  }

  const items: WorkspaceItem[] = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }]
  let client: ReturnType<typeof casesClient> | undefined
  try {
    client = casesClient(items)
    const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    const first = await settle(client.runtime, surface.type, surface.props)
    const card = findAll(first, n => typeof n.props?.onSelect === 'function')[0]
    assert.ok(card, 'case card renders')
    callHandler(card.props.onSelect, '/ws/runs/case-stale')
    const selectedTree = await settle(client.runtime, surface.type, surface.props)
    const detailEl = findAll(selectedTree, n => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0]
    assert.ok(detailEl && isRenderFn(detailEl.type), 'CaseDetailPane element renders inside Cases')
    const detail = expand(await settle(client.runtime, detailEl.type, detailEl.props))
    const detailJson = JSON.stringify(detail)
    assert.match(detailJson, /Run-path preview works/, 'detail preview loads brief by run path even if recorded sessionId is stale')
    assert.equal(calls.some(u => u.includes('bizsim/projection?session=')), false, 'CaseDetailPane must not query projection by stale sessionId')
    assert.equal(
      calls.some(u => u.includes('bizsim/projection?run=%2Fws%2Fruns%2Fcase-stale')),
      true,
      'CaseDetailPane must query projection by selected.row.path',
    )
    const links = findAll(detail, n => n.type === 'a' && typeof n.props?.href === 'string')
    assert.ok(links.some(a => a.props.href === 'bizsim/final?run=%2Fws%2Fruns%2Fcase-stale'), 'FINAL link uses ?run= instead of stale ?session=')

    projectionFails = true
    const clientErr = casesClient(items)
    try {
      const errSurface = asElement(clientErr.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'err tab')
      const errFirst = await settle(clientErr.runtime, errSurface.type, errSurface.props)
      const errCard = findAll(errFirst, n => typeof n.props?.onSelect === 'function')[0]
      assert.ok(errCard)
      callHandler(errCard.props.onSelect, '/ws/runs/case-stale')
      const errTree = await settle(clientErr.runtime, errSurface.type, errSurface.props)
      const errDetailEl = findAll(errTree, n => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0]
      assert.ok(errDetailEl && isRenderFn(errDetailEl.type))
      const errDetail = expand(await settle(clientErr.runtime, errDetailEl.type, errDetailEl.props))
      assert.match(JSON.stringify(errDetail), /bsim-state--error/, 'projection failure surfaces error state cleanly')
    } finally {
      clientErr.runtime.dispose()
    }
  } finally {
    if (client) client.runtime.dispose()
    globalThis.fetch = previousFetch
  }
})

test('Cases card supports keyboard activation and Escape dismisses preview without internal focus', async () => {
  const prevFetch = globalThis.fetch
  const docListeners = new Map<string, Set<(ev: unknown) => void>>()
  const dispatchDocEvent = (event: { type: string; key?: string }) => {
    for (const fn of [...(docListeners.get(event.type) ?? [])]) fn(event)
  }
  const restoreDoc = stubGlobal('document', {
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      let set = docListeners.get(type)
      if (!set) {
        set = new Set()
        docListeners.set(type, set)
      }
      set.add(fn)
    },
    removeEventListener: (type: string, fn: (ev: unknown) => void) => {
      docListeners.get(type)?.delete(fn)
    },
    dispatchEvent: dispatchDocEvent,
  })
  globalThis.fetch = async (url) => {
    if (requestUrl(url).startsWith('bizsim/cases')) {
      return jsonRes({ cases: [caseRow('reviewed')] })
    }
    return jsonRes({
      run: { id: 'case-a', path: '/ws/runs/case-a', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
      process: { level: 'decision', steps: [] },
      ask: { hitl: null },
      reliability: { evidence: { state: 'ok' } },
      provenance: { sources: [] },
      audit: { dids: 0, decisions: 0 },
      final: { exists: false },
      errors: [],
    })
  }
  let client: ReturnType<typeof casesClient> | undefined
  try {
    assert.match(loadClientBundle().exported.SURFACE_CSS, /\.bsim-case:focus-visible\s*\{/, 'CSS defines .bsim-case:focus-visible focus ring')
    client = casesClient([{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }])
    const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    const tree = expand(await settle(client.runtime, surface.type, surface.props))
    const cardDiv = findAll(tree, n => n.type === 'div' && (n.props?.className ?? '').split(/\s+/).includes('bsim-case'))[0]
    assert.ok(cardDiv, 'CaseCard root element renders')
    assert.equal(cardDiv.props.tabIndex, 0, 'CaseCard must be keyboard focusable via Tab')
    assert.equal(cardDiv.props.role, 'button', 'CaseCard exposes button role')
    assert.equal(cardDiv.props['aria-pressed'], false, 'unselected CaseCard exposes aria-pressed=false')
    assert.equal(typeof cardDiv.props.onKeyDown, 'function', 'CaseCard handles keydown')

    // Child target bubbling must not trigger card selection
    let prevented = false
    const targetCard = {}
    callHandler(cardDiv.props.onKeyDown, {
      key: 'Enter',
      target: { child: true },
      currentTarget: targetCard,
      preventDefault: () => { prevented = true },
    })
    assert.equal(prevented, false, 'nested child button keydown must not be captured by CaseCard')

    // Direct Enter activation selects the card cleanly
    callHandler(cardDiv.props.onKeyDown, {
      key: 'Enter',
      target: targetCard,
      currentTarget: targetCard,
      preventDefault: () => { prevented = true },
    })
    assert.equal(prevented, true, 'Enter on CaseCard prevents default scroll/click duplication and selects')
    const selectedTree = expand(await settle(client.runtime, surface.type, surface.props))
    const selectedCard = findAll(selectedTree, n => n.type === 'div' && (n.props?.className ?? '').split(/\s+/).includes('bsim-case'))[0]
    assert.ok(selectedCard)
    assert.equal(selectedCard.props['aria-pressed'], true, 'selected CaseCard updates aria-pressed=true')

    // Dispatch Escape at document level (even when focus is outside .bsim-cases-page)
    dispatchDocEvent({ type: 'keydown', key: 'Escape' })
    const dismissedTree = expand(await settle(client.runtime, surface.type, surface.props))
    const dismissedCard = findAll(dismissedTree, n => n.type === 'div' && (n.props?.className ?? '').split(/\s+/).includes('bsim-case'))[0]
    assert.ok(dismissedCard)
    assert.equal(dismissedCard.props['aria-pressed'], false, 'Escape dismisses selected card even without internal subtree focus')
  } finally {
    if (client) client.runtime.dispose()
    restoreDoc()
    globalThis.fetch = prevFetch
  }
})

test('pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const zhPicking = ZH['cases.picking']
  const enPicking = EN['cases.picking']
  const zhUnavailable = ZH['cases.pickUnavailable']
  const enUnavailable = EN['cases.pickUnavailable']
  const zhTimeout = ZH['cases.pickTimeout']
  const enTimeout = EN['cases.pickTimeout']
  assert.ok(
    typeof zhPicking === 'string' && zhPicking.length > 0 && zhPicking !== ZH['new.submitting'],
    'zh has distinct cases.picking copy',
  )
  assert.ok(
    typeof enPicking === 'string' && enPicking.length > 0 && enPicking !== EN['new.submitting'],
    'en has distinct cases.picking copy',
  )
  assert.ok(typeof zhUnavailable === 'string' && zhUnavailable.length > 0, 'zh has cases.pickUnavailable guidance')
  assert.ok(typeof enUnavailable === 'string' && enUnavailable.length > 0, 'en has cases.pickUnavailable guidance')
  assert.ok(
    typeof zhTimeout === 'string' && zhTimeout.length > 0 && zhTimeout !== zhUnavailable,
    'zh has distinct cases.pickTimeout guidance',
  )
  assert.ok(
    typeof enTimeout === 'string' && enTimeout.length > 0 && enTimeout !== enUnavailable,
    'en has distinct cases.pickTimeout guidance',
  )

  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ cases: [] })

  const buttonText = (btn: TestNode): string => JSON.stringify(childrenOf(btn))
  const findPickBtn = (tree: unknown): TestNode | undefined =>
    findAll(tree, n => n.type === 'button' && /cases\.pickProject|cases\.picking|new\.submitting/.test(buttonText(n)))[0]

  try {
    // 1. Explicit timeout: displays cases.picking (never new.submitting), then recovers with
    //    cases.pickTimeout (never cases.pickUnavailable).
    {
      const client = casesClient([])
      try {
        const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
        const props = { ...surface.props, pickProject: () => new Promise<string | null>(() => {}), pickTimeoutMs: 40 }
        const initial = expand(await settle(client.runtime, surface.type, props))
        const btn = findPickBtn(initial)
        assert.ok(btn, 'empty-workspace Cases renders pickProject button')
        assert.equal(Boolean(btn.props.disabled), false, 'pick button starts enabled')
        callHandler(btn.props.onClick)

        const busyTree = expand(client.runtime.render(surface.type, props))
        const busyBtn = findPickBtn(busyTree)
        assert.ok(busyBtn, 'busy pick button remains rendered')
        assert.equal(busyBtn.props.disabled, true, 'pick button disables while awaiting picker')
        assert.match(buttonText(busyBtn), /cases\.picking/, 'busy button displays cases.picking')
        assert.doesNotMatch(buttonText(busyBtn), /new\.submitting/, 'busy button must not reuse new.submitting')

        vi.advanceTimersByTime(80)
        const recoveredTree = expand(await settle(client.runtime, surface.type, props))
        const recoveredBtn = findPickBtn(recoveredTree)
        assert.ok(recoveredBtn)
        assert.equal(Boolean(recoveredBtn.props.disabled), false, 'stalled picker recovers button to enabled state')
        assert.match(buttonText(recoveredBtn), /cases\.pickProject/, 'recovered button returns to cases.pickProject copy')
        assert.match(JSON.stringify(recoveredTree), /cases\.pickTimeout/, 'explicit timeout shows cases.pickTimeout guidance')
        assert.doesNotMatch(JSON.stringify(recoveredTree), /cases\.pickUnavailable/, 'explicit timeout must not show cases.pickUnavailable')
      } finally {
        client.runtime.dispose()
      }
    }

    // 2. Canceled picker (`null`): restores button and shows cases.pickCanceled
    {
      const client = casesClient([])
      try {
        const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
        const props = { ...surface.props, pickProject: () => Promise.resolve(null), pickTimeoutMs: 500 }
        const initial = expand(await settle(client.runtime, surface.type, props))
        const btn = findPickBtn(initial)
        assert.ok(btn)
        callHandler(btn.props.onClick)
        const after = expand(await settle(client.runtime, surface.type, props))
        const afterBtn = findPickBtn(after)
        assert.ok(afterBtn)
        assert.equal(Boolean(afterBtn.props.disabled), false, 'canceled picker keeps button enabled')
        assert.match(JSON.stringify(after), /cases\.pickCanceled/, 'null return shows cases.pickCanceled')
        assert.doesNotMatch(JSON.stringify(after), /cases\.pickFailed/, 'null return does not show failure banner')
      } finally {
        client.runtime.dispose()
      }
    }

    // 3. Rejected picker: restores button and surfaces error message
    {
      const client = casesClient([])
      try {
        const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
        const props = { ...surface.props, pickProject: () => Promise.reject(new Error('picker boom')), pickTimeoutMs: 500 }
        const initial = expand(await settle(client.runtime, surface.type, props))
        const btn = findPickBtn(initial)
        assert.ok(btn)
        callHandler(btn.props.onClick)
        const after = expand(await settle(client.runtime, surface.type, props))
        const afterBtn = findPickBtn(after)
        assert.ok(afterBtn)
        assert.equal(Boolean(afterBtn.props.disabled), false, 'failed picker restores button to enabled state')
        assert.match(JSON.stringify(after), /cases\.pickFailed/, 'rejection shows cases.pickFailed')
        assert.match(JSON.stringify(after), /picker boom/, 'rejection surfaces error message')
      } finally {
        client.runtime.dispose()
      }
    }

    // 4. Default pickProject (no pickTimeoutMs) keeps waiting past 30s and succeeds when user picks
    {
      const client = casesClient([])
      try {
        const gate: { resolve?: (val: string | null) => void } = {}
        const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
        const props = { ...surface.props, pickProject: () => new Promise<string | null>((r) => { gate.resolve = r }) }
        const initial = expand(await settle(client.runtime, surface.type, props))
        const btn = findPickBtn(initial)
        assert.ok(btn)
        callHandler(btn.props.onClick)

        vi.advanceTimersByTime(30_000)
        const waitingTree = expand(await settle(client.runtime, surface.type, props))
        const waitingBtn = findPickBtn(waitingTree)
        assert.ok(waitingBtn)
        assert.equal(waitingBtn.props.disabled, true, 'default pickProject must stay in picking state after 30s')
        assert.match(buttonText(waitingBtn), /cases\.picking/)
        assert.doesNotMatch(JSON.stringify(waitingTree), /cases\.pickFailed|cases\.pickUnavailable|cases\.pickTimeout/)

        gate.resolve?.('/ws/project-after-30s')
        const pickedTree = expand(await settle(client.runtime, surface.type, props))
        const pickedBtn = findPickBtn(pickedTree)
        assert.ok(pickedBtn)
        assert.equal(Boolean(pickedBtn.props.disabled), false, 'resolved pick restores button')
        assert.doesNotMatch(JSON.stringify(pickedTree), /cases\.pickFailed|cases\.pickUnavailable|cases\.pickTimeout/)
      } finally {
        client.runtime.dispose()
      }
    }

    // 5. Missing/browse picker (`code: 'no-picker'`): maps cleanly to cases.pickUnavailable
    {
      const client = casesClient([])
      try {
        const surface = asElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
        const noPickerErr = Object.assign(new Error('directory picker is unavailable'), { code: 'no-picker' })
        const props = { ...surface.props, pickProject: () => Promise.reject(noPickerErr) }
        const initial = expand(await settle(client.runtime, surface.type, props))
        const btn = findPickBtn(initial)
        assert.ok(btn)
        callHandler(btn.props.onClick)
        const after = expand(await settle(client.runtime, surface.type, props))
        assert.match(JSON.stringify(after), /cases\.pickFailed/, 'no-picker renders failure line')
        assert.match(JSON.stringify(after), /cases\.pickUnavailable/, 'no-picker maps to cases.pickUnavailable')
      } finally {
        client.runtime.dispose()
      }
    }
  } finally {
    vi.useRealTimers()
    globalThis.fetch = prevFetch
  }
})

test('Cases open waits until sidebarRight session surface is adopted before consuming auto-open', async () => {
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/session/enter') {
      return jsonRes({ run: '/ws/runs/case-a', retired: [] })
    }
    return jsonRes({
      run: { id: 'case-a', path: '/ws/runs/case-a', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: null },
      final: { exists: false },
    })
  }

  let mountedSession: string | null = null
  let adopted = false
  let openAttempts = 0
  const openedTabs: Array<{ kind: string; opts?: unknown }> = []
  const openedGate: { resolve?: () => void } = {}
  const openedPromise = new Promise<void>((resolve, reject) => {
    openedGate.resolve = resolve
    setTimeout(() => { reject(new Error('timed out waiting for sidebarRight openTab retry')) }, 2000).unref()
  })
  const mountListeners: Array<() => void> = []
  const regs: SlotReg[] = []

  try {
    const ctx = makePluginCtx({
      locale: {
        bind: () => k => (k === 'recommendation.conditional_go' ? 'Conditional go' : k),
        register: () => () => {},
        getLocale: () => ({ active: 'en' }),
        subscribe: () => () => {},
      },
      sessions: {
        create: () => Promise.resolve('session-adopt'),
        list: { getSnapshot: () => ({ ids: [], byId: {} }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [], phase: 'ready' }),
          subscribe: () => () => {},
        },
      },
      get: name => name === 'uiWorkspace'
        ? {
          openSession: (sid: string) => {
            // DSH updates mounted synchronously before React mounts and calls adopt(sid).
            mountedSession = sid
            mountListeners.slice().forEach((fn) => { fn() })
          },
        }
        : undefined,
      sidebarRight: {
        mounted: {
          getSnapshot: () => mountedSession,
          subscribe: (fn) => {
            mountListeners.push(fn)
            return () => {
              const i = mountListeners.indexOf(fn)
              if (i >= 0) mountListeners.splice(i, 1)
            }
          },
        },
        openTab: (kind, opts) => {
          openAttempts += 1
          if (!adopted) {
            adopted = true
            throw new Error('sidebarRight: no session surface is mounted')
          }
          openedTabs.push({ kind, opts })
          openedGate.resolve?.()
        },
      },
      slots: slotRecorder(regs),
    })
    exported.apply(ctx)

    await exported.openCase(ctx, 'w1', '/ws/runs/case-a', { view: true, workspacePath: '/ws' })
    await openedPromise
    assert.ok(openAttempts >= 2, 'retries after pre-adopt openTab throws')
    assert.deepEqual(openedTabs, [{ kind: 'bizsim-cockpit', opts: { params: { section: 'brief' } } }], 'opens BizSim brief tab once surface is adopted')

    const dockReg = regs.find(r => r.name === 'conversation.input.dock')
    assert.ok(dockReg)
    const dockEl = asElement(dockReg.component({ sessionId: 'session-adopt', cwd: '/ws' }), 'dock')
    await settle(runtime, dockEl.type, dockEl.props)
    assert.equal(openedTabs.length, 1, 'successful auto-open marks one-shot token so CaseProgressDock does not re-open')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
  }
})

test('clicking New session after Cases view open does not reuse run-bound blank viewer', async () => {
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const prevFetch = globalThis.fetch

  const archived: string[] = []
  const createdSessions: string[] = []
  const openedSessions: string[] = []
  const enterRequests: Array<{ mode?: string; candidates?: string[]; sessionId?: string; run?: string }> = []
  const workspaceSessionIds: string[] = []
  type TestSess = SessionSummary & { id: string; blank: boolean; cwd: string; projectionValues: { workingDirectory: string } }
  const sessionsById: Record<string, TestSess> = {}
  const sessionOrder: string[] = []
  let seq = 0

  globalThis.fetch = async (url, options = {}) => {
    if (requestUrl(url) === 'bizsim/session/enter') {
      const body = typeof options.body === 'string'
        ? (JSON.parse(options.body) as { mode?: string; candidates?: string[]; sessionId?: string; run?: string })
        : {}
      enterRequests.push(body)
      if (body.mode === 'retire') {
        const retired = (body.candidates ?? []).filter(id => sessionsById[id]?.blank && !archived.includes(id))
        return jsonRes({ run: null, retired })
      }
      if (body.sessionId && sessionsById[body.sessionId] && body.run) {
        sessionsById[body.sessionId]!.projectionValues = { workingDirectory: body.run }
      }
      return jsonRes({ run: body.run, retired: [] })
    }
    return jsonRes({})
  }

  try {
    const sessions = {
      list: { getSnapshot: () => ({ ids: sessionOrder, byId: sessionsById }) },
      create: async (req: { workspaceId?: string; sessionId?: string }) => {
        if (req.sessionId && sessionsById[req.sessionId]?.blank && !archived.includes(req.sessionId)) {
          return req.sessionId
        }
        seq += 1
        const id = `session-${seq}`
        sessionsById[id] = { id, blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws' } }
        sessionOrder.push(id)
        if (req.workspaceId === 'w1') workspaceSessionIds.push(id)
        return id
      },
    }
    // Faithfully mirrors DSH UiWorkspaceService.openWorkspace / createInWorkspace predicate.
    const uiWorkspace = {
      openSession: (sid: string) => { openedSessions.push(sid) },
      async openWorkspace(workspaceId = 'w1') {
        const blank = sessionOrder.find((id) => {
          const s = sessionsById[id]
          return s && s.blank && s.cwd === '/ws' && workspaceSessionIds.includes(id) && !archived.includes(id)
        })
        const nextId = await sessions.create({ workspaceId, ...(blank ? { sessionId: blank } : {}) })
        createdSessions.push(nextId)
        return nextId
      },
    }
    const ctx = makePluginCtx({
      locale: {
        bind: () => k => (k === 'recommendation.conditional_go' ? 'Conditional go' : k),
        register: () => () => {},
        getLocale: () => ({ active: 'en' }),
        subscribe: () => () => {},
      },
      sessions,
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: workspaceSessionIds }], archivedSessionIds: archived, phase: 'ready' }),
          subscribe: () => () => {},
        },
        archiveSession: async (id) => { if (!archived.includes(id)) archived.push(id) },
      },
      get: name => name === 'uiWorkspace' ? uiWorkspace : undefined,
    })
    exported.apply(ctx)

    const viewerId = await exported.openCase(ctx, 'w1', '/ws/runs/case-rich', { view: true, workspacePath: '/ws' })
    assert.equal(viewerId, 'session-1')

    const newSessionId = await uiWorkspace.openWorkspace('w1')
    assert.notEqual(newSessionId, viewerId, 'New session after Cases view open must not reuse run-bound blank viewer')
    assert.ok(typeof viewerId === 'string' && archived.includes(viewerId), 'run-bound blank viewer must be archived before createInWorkspace picks a blank')
    assert.ok(
      enterRequests.some(req => req.mode === 'retire' && req.candidates?.includes(viewerId)),
      'retires tracked viewer via /bizsim/session/enter mode=retire',
    )
    assert.equal(sessionsById[newSessionId]?.projectionValues.workingDirectory, '/ws', 'new session keeps clean project working directory')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
  }
})

test('apply activates cleanly on a strict Cordis Context proxy before uiWorkspace is provided', async () => {
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const allowed = new Set([...(exported.inject || []), 'effect', 'inject', 'get', 'on'])
  const deferred: Array<{ deps: readonly string[]; cb: (scope: ClientPluginContext) => void }> = []
  const base: ClientPluginContext = makePluginCtx({
    effect: (fn) => { fn() },
    inject: (deps, cb) => { deferred.push({ deps, cb }) },
    get: () => undefined,
    locale: {
      bind: () => k => (k === 'recommendation.conditional_go' ? 'Conditional go' : k),
      register: () => () => {},
      getLocale: () => ({ active: 'en' }),
      subscribe: () => () => {},
    },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], archivedSessionIds: [] }), subscribe: () => () => {} } },
    slots: { inject: () => () => {}, register: () => () => {} },
  })
  const strictCtx = new Proxy(base, {
    get(target: ClientPluginContext, prop: string | symbol, receiver: unknown): unknown {
      if (typeof prop === 'symbol') return Reflect.get(target, prop, receiver)
      if (!allowed.has(prop)) {
        throw new Error(`cannot get property "${prop}" without inject`)
      }
      return Reflect.get(target, prop, receiver)
    },
  })

  exported.apply(strictCtx)

  const openCalls: string[] = []
  interface GuardedUiWorkspace {
    openWorkspace: (id: string) => Promise<string>
    __bizsimViewerGuard?: unknown
  }
  const fakeUiWorkspace: GuardedUiWorkspace = { openWorkspace: async (id: string) => { openCalls.push(id); return 's-new' } }
  const guardInject = deferred.find(entry => Array.isArray(entry.deps) && entry.deps.includes('uiWorkspace'))
  assert.ok(guardInject, 'installViewerReuseGuard registers deferred uiWorkspace inject')
  const strictScope = new Proxy(
    makePluginCtx({ get: name => (name === 'uiWorkspace' ? fakeUiWorkspace : undefined) }),
    {
      get(target: ClientPluginContext, prop: string | symbol, receiver: unknown): unknown {
        if (prop === 'uiWorkspace') throw new Error('cannot get property "uiWorkspace" without inject')
        return Reflect.get(target, prop, receiver)
      },
    },
  )
  guardInject.cb(strictScope)
  assert.ok(fakeUiWorkspace.__bizsimViewerGuard, 'deferred uiWorkspace inject installs viewer reuse guard')
  await fakeUiWorkspace.openWorkspace('w-missing')
  assert.deepEqual(openCalls, ['w-missing'])

  // Also verify AskOptions (rendered by briefDocument) exposes aria-expanded on the fold toggle when > 3 options exist.
  const { exported: askExp } = loadClientBundle({ react: runtime.React })
  const docTree = askExp.briefDocument({
    t: k => k,
    cwd: '/ws',
    sessionId: null,
    p: {
      run: { id: 'case-x', path: '/ws/runs/case-x', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: {
        call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' },
        crux: [],
        gaps: [],
        ask: {
          question: 'Pick route',
          recommended: 'Opt 1',
          options: [
            { label: 'Opt 1' },
            { label: 'Opt 2' },
            { label: 'Opt 3' },
            { label: 'Opt 4' },
          ],
        },
      },
      process: { level: 'decision', steps: [] },
      ask: { hitl: null },
      final: { exists: false },
    },
  })
  const renderAll = async (node: unknown): Promise<unknown> => {
    if (!node || typeof node !== 'object') return node
    if (Array.isArray(node)) return Promise.all(node.map(renderAll))
    const item = node as TestNode
    if (typeof item.type === 'function') {
      const ch = childrenOf(item)
      const childObj = ch.length > 0 ? { children: ch.length === 1 ? ch[0] : ch } : {}
      const mergedProps: Record<string, unknown> = { ...(item.props || {}), ...childObj }
      return renderAll(await settle(runtime, item.type, mergedProps))
    }
    const kids = await renderAll(childrenOf(item))
    return {
      ...item,
      props: item.props ? { ...item.props, children: kids } : item.props,
      kids,
    }
  }
  const toggleBtn = await renderAll(docTree)
  const foldMatch = JSON.stringify(toggleBtn).includes('"aria-expanded":false')
  assert.ok(foldMatch, 'AskOptions fold toggle button marks aria-expanded: false')
  runtime.dispose()
})

test('CaseCard renders recommendation verdict badge when row.recommendation is present', () => {
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const registrations: SlotReg[] = []
  const list = {
    getSnapshot: () => ({ items: [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }], phase: 'ready', state: 'idle' }),
    subscribe: () => () => {},
  }
  const ctx = makePluginCtx({
    locale: {
      bind: () => k => (k === 'recommendation.conditional_go' ? 'Conditional go' : k),
      register: () => () => {},
      getLocale: () => ({ active: 'en' }),
      subscribe: () => () => {},
    },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list },
    slots: slotRecorder(registrations),
  })
  exported.apply(ctx)
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({
    cases: [{
      path: '/ws',
      isWorkspace: true,
      runs: [{
        path: '/ws/runs/case-rec',
        isRun: true,
        slug: 'case-rec',
        question: 'Expand to DACH?',
        phase: 'reviewed',
        ready: 'ready_with_gaps',
        recommendation: 'conditional_go',
        session: 'unlinked',
        sessionId: null,
        pending: 'candidate_disposition',
        updatedAt: '2026-11-28T00:00:00.000Z',
        error: null,
      }],
    }],
  })
  const tab = registrations.find(e => e.key === CASES_ID)
  assert.ok(tab)
  const surface = asElement(tab.component({ sessionId: 's1', t: (k: string) => (k === 'recommendation.conditional_go' ? 'Conditional go' : k), locale: () => 'en' }), 'cases tab')
  return settle(runtime, surface.type, surface.props).then((tree) => {
    const expanded = expand(tree)
    const badge = findAll(expanded, n => n.props?.className === 'bsim-tag bsim-tag--warn')[0]
    assert.ok(badge, 'CaseCard renders warning verdict badge')
    assert.match(JSON.stringify(badge), /Conditional go/, 'CaseCard shows verdict badge when present')
  }).finally(() => {
    globalThis.fetch = previousFetch
    runtime.dispose()
  })
})

test('Cases empty state offers one-click switch to default-bsim-workspace via POST /bizsim/workspace/default', async () => {
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const registrations: SlotReg[] = []
  const opened: Array<{ workspaceId?: string | undefined; options?: unknown }> = []
  const calls: Array<{ url: string; method: string }> = []
  const uiWorkspace = {
    openWorkspace: async (workspaceId?: string, _beforeOpen?: (sid: string) => void, options?: Record<string, unknown>) => {
      opened.push({ workspaceId, options })
    },
  }
  const ctx = makePluginCtx({
    locale: { bind: () => k => EN_DICT[k] || k, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle' }), subscribe: () => () => {} } },
    get: name => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    slots: slotRecorder(registrations),
  })
  exported.apply(ctx)
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const target = requestUrl(url)
    calls.push({ url: target, method: options.method || 'GET' })
    if (target === 'bizsim/workspace/default' && options.method === 'POST') {
      return jsonRes({
        workspaceId: 'ws-default-bsim',
        path: '/docs/deepseek-harness/default-bsim-workspace',
        title: 'default-bsim-workspace',
        created: true,
      })
    }
    return jsonRes({ cases: [], currentRun: null })
  }
  const findButtons = (node: unknown) => findAll(node, n => n.type === 'button')
  try {
    const tab = registrations.find(e => e.key === CASES_ID)
    assert.ok(tab)
    const surface = asElement(tab.component({ sessionId: 's1', locale: () => 'en' }), 'cases tab')
    const tree = await settle(runtime, surface.type, surface.props)
    const buttons = findButtons(expand(tree))
    const defBtn = buttons.find(btn => /Start your first simulation/.test(JSON.stringify(btn)))
    assert.ok(defBtn, 'Cases empty state must offer Start your first simulation primary button')
    assert.match(JSON.stringify(tree), /bsim-cases-advanced/, 'pickProject must be folded under details.bsim-cases-advanced')
    assert.doesNotMatch(JSON.stringify(tree), /No case workspaces yet/)
    callHandler(defBtn.props.onClick)
    await new Promise(resolve => setImmediate(resolve))
    assert.ok(calls.some(call => call.url === 'bizsim/workspace/default' && call.method === 'POST'))
    assert.deepEqual(opened, [{ workspaceId: 'ws-default-bsim', options: { agentPreset: 'lead' } }])
  } finally {
    globalThis.fetch = previousFetch
    runtime.dispose()
  }
})

test('Cases empty state renders profile-configured defaultWorkspaceName from GET /bizsim/workspace in zh', async () => {
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  const registrations: SlotReg[] = []
  const opened: Array<{ workspaceId?: string | undefined; options?: unknown }> = []
  const uiWorkspace = {
    openWorkspace: async (workspaceId?: string, _beforeOpen?: (sid: string) => void, options?: Record<string, unknown>) => {
      opened.push({ workspaceId, options })
    },
  }
  const ctx = makePluginCtx({
    locale: { bind: () => k => ZH_DICT[k] || k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready', state: 'idle' }), subscribe: () => () => {} } },
    get: name => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    slots: slotRecorder(registrations),
  })
  exported.apply(ctx)
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const target = requestUrl(url)
    if (target === 'bizsim/workspace') {
      return jsonRes({ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' })
    }
    if (target === 'bizsim/workspace/default' && options.method === 'POST') {
      return jsonRes({
        workspaceId: 'ws-acme-1',
        path: '/docs/deepseek-harness/acme-bsim-workspace',
        title: 'acme-bsim-workspace',
        created: true,
      })
    }
    return jsonRes({ cases: [], currentRun: null })
  }
  const findButtons = (node: unknown) => findAll(node, n => n.type === 'button')
  try {
    const tab = registrations.find(e => e.key === CASES_ID)
    assert.ok(tab)
    const surface = asElement(tab.component({ sessionId: 's1', locale: () => 'zh' }), 'cases tab')
    const tree = await settle(runtime, surface.type, surface.props)
    const buttons = findButtons(expand(tree))
    const defBtn = buttons.find(btn => /acme-bsim-workspace|开启第一次商业推演/.test(JSON.stringify(btn)))
    assert.ok(defBtn, `Cases empty state must render zh primary button for custom or default workspace, got: ${JSON.stringify(buttons)}`)
    callHandler(defBtn.props.onClick)
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(opened, [{ workspaceId: 'ws-acme-1', options: { agentPreset: 'lead' } }])
  } finally {
    globalThis.fetch = previousFetch
    runtime.dispose()
  }
})

test('CaseDetailPane renders legacy state and FINAL link for legacy runs instead of empty briefDocument', async () => {
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const target = requestUrl(url)
    if (target === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{
            path: '/ws/runs/case-legacy-reviewed', isRun: true, slug: 'case-legacy-reviewed',
            question: 'Legacy Q', phase: 'reviewed', updatedAt: '2026-11-10T00:00:00Z',
            ready: 'legacy', session: 'unlinked', sessionId: null, pending: null, error: null,
          }],
        }],
      })
    }
    if (target.startsWith('bizsim/projection?run=')) {
      return jsonRes({
        run: { id: 'case-legacy-reviewed', path: '/ws/runs/case-legacy-reviewed', as_of: '2026-11-10T00:00:00Z' },
        legacy: true,
        readiness: { state: 'legacy' },
        brief: null,
        final: { exists: true },
      })
    }
    return jsonRes({})
  }
  const runtime = hooksRuntime()
  resetStore()
  const workspaces: WorkspacesService = {
    list: {
      getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
      subscribe: () => () => {},
    },
  }
  try {
    const props = { sessionId: 's1', t: (k: string) => k, locale: () => 'en', workspaces }
    const first = await settle(runtime, Cases, props)
    const card = findAll(first, n => typeof n.props?.onSelect === 'function')[0]
    assert.ok(card)
    callHandler(card.props.onSelect, '/ws/runs/case-legacy-reviewed')
    const selectedTree = await settle(runtime, Cases, props)
    const detailEl = findAll(selectedTree, n => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0]
    assert.ok(detailEl && isRenderFn(detailEl.type))
    const detail = expand(await settle(runtime, detailEl.type, detailEl.props))
    const dumped = JSON.stringify(detail)
    assert.match(dumped, /brief\.legacy/, 'legacy run in CaseDetailPane must render brief.legacy state')
    assert.match(dumped, /bizsim\/final\?run=/, 'legacy run in CaseDetailPane must offer FINAL link')
    assert.doesNotMatch(dumped, /bsim-doc|brief\.noAgainst|brief\.noGaps/, 'legacy run must not fall through into empty briefDocument')
  } finally {
    runtime.dispose()
    resetStore()
    globalThis.fetch = prevFetch
  }
})

test('CaseDetailPane classifies HTTP 500, corrupt JSON, run-set-as-workspace, and 200 no-run via projectionState', async () => {
  const prevFetch = globalThis.fetch
  const renderCaseWithProjection = async (slug: string, projectionResponse: () => Response) => {
    const runPath = `/ws/runs/${slug}`
    globalThis.fetch = async (url) => {
      const target = requestUrl(url)
      if (target === 'bizsim/cases') {
        return jsonRes({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: runPath, isRun: true, slug,
              question: 'Q', phase: 'reviewed', updatedAt: '2026-12-03T00:00:00Z',
              ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
            }],
          }],
        })
      }
      if (target.startsWith('bizsim/projection?run=')) return projectionResponse()
      return jsonRes({})
    }
    const runtime = hooksRuntime()
    resetStore()
    const workspaces: WorkspacesService = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
        subscribe: () => () => {},
      },
    }
    try {
      const props = { sessionId: 's1', t: (k: string) => k, locale: () => 'en', workspaces }
      const first = await settle(runtime, Cases, props)
      const card = findAll(first, n => typeof n.props?.onSelect === 'function')[0]
      assert.ok(card)
      callHandler(card.props.onSelect, runPath)
      const selectedTree = await settle(runtime, Cases, props)
      const detailEl = findAll(selectedTree, n => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0]
      assert.ok(detailEl && isRenderFn(detailEl.type))
      return JSON.stringify(expand(await settle(runtime, detailEl.type, detailEl.props)))
    } finally {
      runtime.dispose()
      resetStore()
    }
  }
  try {
    const http500 = await renderCaseWithProjection('case-500', () => jsonRes({ error: 'boom' }, 500))
    assert.match(http500, /brief\.error/, 'HTTP 500 must render brief.error')
    assert.doesNotMatch(http500, /brief\.unreadable/, 'HTTP 500 must not be mislabeled brief.unreadable')

    const corruptJson = await renderCaseWithProjection('case-badjson', () => badJsonRes(200))
    assert.match(corruptJson, /brief\.error/, 'corrupt JSON must render brief.error')
    assert.doesNotMatch(corruptJson, /brief\.unreadable/, 'corrupt JSON must not be mislabeled brief.unreadable')

    const runSet = await renderCaseWithProjection('case-runset', () => jsonRes({ code: 'run-set-as-workspace', workspace: '/ws' }, 400))
    assert.match(runSet, /brief\.runSet/, 'run-set-as-workspace must render RunSetState (brief.runSet)')
    assert.doesNotMatch(runSet, /brief\.unreadable/, 'run-set-as-workspace must not be mislabeled brief.unreadable')

    const noRun = await renderCaseWithProjection('case-norun', () => jsonRes({ code: 'no-run', run: null }))
    assert.match(noRun, /brief\.noCase/, '200 no-run must render brief.noCase')
    assert.doesNotMatch(noRun, /bsim-doc|brief\.noAgainst/, '200 no-run must not fall through into empty briefDocument')
  } finally {
    globalThis.fetch = prevFetch
  }
})

// BUG-456 regression
test('CaseDetailPane forwards non-null sessionId to FINAL and document links', async () => {
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const target = requestUrl(url)
    if (target === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{
            path: '/ws/runs/case-doc-links', isRun: true, slug: 'case-doc-links',
            question: 'Q', phase: 'reviewed', updatedAt: '2026-12-03T00:00:00Z',
            ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
          }],
        }],
      })
    }
    if (target.startsWith('bizsim/projection?run=')) {
      return jsonRes({
        run: { id: 'case-doc-links', path: '/ws/runs/case-doc-links', phase: 'reviewed' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
        process: { steps: [{ id: 'basis', state: 'ran' }] },
        final: { exists: true, path: 'deliverables/FINAL.md' },
        legacy: false,
      })
    }
    return jsonRes({})
  }
  const openedDocs: Array<{ sid: string; runPath: string; rel: string }> = []
  const runtime = hooksRuntime()
  resetStore()
  try {
    const workspaces: WorkspacesService = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
        subscribe: () => () => {},
      },
    }
    const openDocument: OpenDocumentFn = (sid, runPath, rel) => { openedDocs.push({ sid, runPath, rel }); return true }
    const props = {
      sessionId: 'sess-active-1',
      t: (k: string) => k,
      locale: () => 'en',
      workspaces,
      openDocument,
      renderBriefDocument: briefDocument,
      renderBriefNotReady: briefNotReady,
    }
    const first = await settle(runtime, Cases, props)
    const card = findAll(first, n => typeof n.props?.onSelect === 'function')[0]
    assert.ok(card)
    callHandler(card.props.onSelect, '/ws/runs/case-doc-links')
    const selectedTree = await settle(runtime, Cases, props)
    const detailEl = findAll(selectedTree, n => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0]
    assert.ok(detailEl && isRenderFn(detailEl.type))
    const detailTree = expand(await settle(runtime, detailEl.type, detailEl.props))

    const finalAnchor = findAll(detailTree, n => n.type === 'a' && typeof n.props?.onClick === 'function')[0]
    assert.ok(finalAnchor, 'FINAL anchor in CaseDetailPane must wire onClick when active session exists')
    callHandler(finalAnchor.props.onClick, { preventDefault: () => {} })
    assert.deepEqual(openedDocs[0], { sid: 'sess-active-1', runPath: '/ws/runs/case-doc-links', rel: 'deliverables/FINAL.md' })

    const basisBtn = findAll(detailTree, n => n.type === 'button' && JSON.stringify(n).includes('doc.basis'))[0]
    assert.ok(basisBtn, 'CaseDetailPane EvidenceFooter must render basis document button')
    callHandler(basisBtn.props.onClick)
    assert.deepEqual(openedDocs[1], { sid: 'sess-active-1', runPath: '/ws/runs/case-doc-links', rel: 'basis/BASIS.md' })
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

// BUG-457 regression
test('Cases filterTabs classify status=superseded under closed rather than active', async () => {
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [
            {
              path: '/ws/runs/case-sup', isRun: true, slug: 'case-sup', question: 'Superseded',
              phase: 'basis', status: 'superseded', updatedAt: '2026-12-03T00:00:00Z',
              ready: false, session: 'unlinked', sessionId: null, pending: null, error: null,
            },
            {
              path: '/ws/runs/case-live', isRun: true, slug: 'case-live', question: 'Live',
              phase: 'basis', status: 'active', updatedAt: '2026-12-03T00:00:00Z',
              ready: false, session: 'unlinked', sessionId: null, pending: null, error: null,
            },
          ],
        }],
      })
    }
    return jsonRes({})
  }
  const runtime = hooksRuntime()
  resetStore()
  try {
    const workspaces: WorkspacesService = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
        subscribe: () => () => {},
      },
    }
    const props = { sessionId: 's1', t: (k: string) => k, locale: () => 'en', workspaces }
    const allTree = await settle(runtime, Cases, props)
    const pills = findAll(allTree, n => (n.props?.className ?? '').includes('bsim-filter-pill'))
    const activePill = pills.find(p => JSON.stringify(p).includes('cases.filterActive'))
    const closedPill = pills.find(p => JSON.stringify(p).includes('cases.filterClosed'))
    assert.ok(activePill && closedPill)

    callHandler(activePill.props.onClick)
    const activeTree = JSON.stringify(await settle(runtime, Cases, props))
    assert.doesNotMatch(activeTree, /case-sup/, 'status=superseded must not appear under Active filter')
    assert.match(activeTree, /case-live/)

    callHandler(closedPill.props.onClick)
    const closedTree = JSON.stringify(await settle(runtime, Cases, props))
    assert.match(closedTree, /case-sup/, 'status=superseded must appear under Closed filter')
    assert.doesNotMatch(closedTree, /case-live/)
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('BUG-557: installViewerReuseGuard disposes cleanly across Cordis-style shadow method Proxies and does not double-wrap on remount', async () => {
  const prevFetch = globalThis.fetch
  const retireCalls: unknown[] = []
  globalThis.fetch = async (url, init) => {
    if (requestUrl(url).includes('bizsim/session/enter')) {
      retireCalls.push(typeof init?.body === 'string' ? JSON.parse(init.body) : {})
      return jsonRes({ run: null, retired: [] })
    }
    return jsonRes({})
  }
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  try {
    interface RawWsService {
      openCalls: number
      openWorkspace: (workspaceId: string) => Promise<string>
    }
    const rawService: RawWsService = {
      openCalls: 0,
      async openWorkspace(workspaceId: string) {
        this.openCalls += 1
        return `new-${workspaceId}-${this.openCalls}`
      },
    }
    // Mirror Cordis Service proxy: every property access returns a new shadow closure wrapper.
    const extraProps = new Map<string | symbol, unknown>()
    const uiWorkspaceProxy = new Proxy(rawService, {
      get(target: RawWsService, prop: string | symbol): unknown {
        if (prop === 'openCalls') return target.openCalls
        if (prop === 'openWorkspace') {
          const value = target.openWorkspace
          return function shadowMethod(workspaceId: string) {
            return value.call(target, workspaceId)
          }
        }
        return extraProps.get(prop)
      },
      set(target: RawWsService, prop: string | symbol, value: unknown): boolean {
        if (prop === 'openWorkspace' && typeof value === 'function') {
          target.openWorkspace = value as (workspaceId: string) => Promise<string>
          return true
        }
        if (prop === 'openCalls' && typeof value === 'number') {
          target.openCalls = value
          return true
        }
        extraProps.set(prop, value)
        return true
      },
    })
    const sessionsById: Record<string, SessionSummary> = {
      'sess-viewer': { id: 'sess-viewer', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } },
    }
    const makeCtx = () => {
      const cleanups: Array<() => void> = []
      const ctx = makePluginCtx({
        effect: (fn) => {
          const d = fn()
          if (typeof d === 'function') cleanups.push(d)
        },
        sessions: { list: { getSnapshot: () => ({ ids: ['sess-viewer'], byId: sessionsById }) } },
        workspaces: {
          list: {
            getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: ['sess-viewer'] }], archivedSessionIds: [] }),
            subscribe: () => () => {},
          },
        },
        get: name => (name === 'uiWorkspace' ? uiWorkspaceProxy : undefined),
      })
      return {
        ctx,
        dispose: () => { cleanups.splice(0).forEach((fn) => { fn() }) },
      }
    }

    const firstMount = makeCtx()
    exported.apply(firstMount.ctx)
    firstMount.dispose()

    // After dispose, openWorkspace must NOT call retireWorkspaceViewers at all.
    await uiWorkspaceProxy.openWorkspace('w1')
    assert.equal(retireCalls.length, 0, 'disposed plugin must not run viewer retirement guard')

    // Remount on the same Cordis proxy must install exactly one guard (not stack 2x).
    const secondMount = makeCtx()
    exported.apply(secondMount.ctx)
    await uiWorkspaceProxy.openWorkspace('w1')
    assert.equal(retireCalls.length, 1, 'remounted plugin must invoke retireWorkspaceViewers exactly once')
    secondMount.dispose()
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
  }
})

test('BUG-563: blankWorkspaceMembers excludes external retainedBy.mainView and other browser tabs in localStorage while preserving single-tab retirement', async () => {
  const prevFetch = globalThis.fetch
  const storageMap = new Map<string, string>()
  const restoreStorage = stubGlobal('localStorage', {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => { storageMap.set(k, v) },
    removeItem: (k: string) => { storageMap.delete(k) },
  })
  const enterCalls: Array<{ mode?: string; candidates?: string[]; activeSessions?: string[]; run?: string }> = []
  let seq = 0
  globalThis.fetch = async (url, init) => {
    if (requestUrl(url).includes('bizsim/session/enter')) {
      const body = typeof init?.body === 'string'
        ? (JSON.parse(init.body) as { mode?: string; candidates?: string[]; activeSessions?: string[]; run?: string })
        : {}
      enterCalls.push(body)
      return jsonRes({ run: body.run ?? null, retired: [] })
    }
    return jsonRes({})
  }
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  try {
    // Seed active viewer held by another browser tab in shared localStorage.
    globalThis.localStorage.setItem('bizsim.activeViewers.v1', JSON.stringify({
      'other-tab-id': { sessionId: 'sess-tab-a', ts: Date.now() },
    }))
    const sessionsById: Record<string, SessionSummary> = {
      'sess-tab-a': { id: 'sess-tab-a', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } },
      'sess-retained-other': { id: 'sess-retained-other', blank: true, cwd: '/ws', retainedBy: { mainView: 1 }, projectionValues: { workingDirectory: '/ws/runs/case-r' } },
      'sess-idle-orphan': { id: 'sess-idle-orphan', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-orphan' } },
    }
    const ids = Object.keys(sessionsById)
    const sessions = {
      list: { getSnapshot: () => ({ ids, byId: sessionsById }), subscribe: () => () => {} },
      create: async () => {
        seq += 1
        const id = `sess-new-${seq}`
        sessionsById[id] = { id, blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws' } }
        ids.push(id)
        return id
      },
    }
    const ctx = makePluginCtx({
      effect: () => {},
      sessions,
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: ids }], archivedSessionIds: [] }),
          subscribe: () => () => {},
        },
        archiveSession: async () => {},
      },
      get: name => (name === 'uiWorkspace' ? { openSession: () => {}, openWorkspace: async () => 'x' } : undefined),
      slots: { inject: () => () => {}, register: () => () => {} },
    })
    exported.apply(ctx)

    await exported.openCase(ctx, 'w1', '/ws/runs/case-b', { view: true, workspacePath: '/ws' })
    const viewCall = enterCalls.find(c => c.mode === 'view')
    assert.ok(viewCall && viewCall.candidates, 'openCase submits POST /bizsim/session/enter')
    assert.equal(viewCall.candidates.includes('sess-tab-a'), false, 'must exclude viewer open in another tab')
    assert.equal(viewCall.candidates.includes('sess-retained-other'), false, 'must exclude session retained by another mainView')
    assert.equal(viewCall.candidates.includes('sess-idle-orphan'), true, 'idle unretained orphan remains a retirement candidate')
    assert.deepEqual(viewCall.activeSessions, ['sess-tab-a'], 'must forward activeSessions from other tabs to host')
  } finally {
    globalThis.fetch = prevFetch
    restoreStorage()
    runtime.dispose()
  }
})

test('BUG-548: CaseDetailPane evidence button opens case session and previews document when sidebarRight surface is unmounted', async () => {
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({ react: runtime.React })
  resetStore()
  let mountedSid: string | null = null
  const mountListeners: Array<() => void> = []
  const openedResources: Array<{ address: string; opts?: unknown }> = []
  const openedSessions: string[] = []
  globalThis.fetch = async (url, init) => {
    const target = requestUrl(url)
    if (target.includes('bizsim/cases')) {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{
            path: '/ws/runs/case-doc-548',
            isRun: true,
            slug: 'case-doc-548',
            question: 'Should we expand?',
            phase: 'reviewed',
            status: 'active',
            updatedAt: '2026-12-05T00:00:00Z',
            ready: 'ready',
            session: 'linked',
            sessionId: 'sess-doc-548',
            pending: null,
            error: null,
          }],
        }],
      })
    }
    if (target.includes('bizsim/projection')) {
      return jsonRes({
        run: { id: 'case-doc-548', path: '/ws/runs/case-doc-548', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
        readiness: { state: 'ready', missing: [], errors: [] },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [], ask: { question: 'Go?', options: [] }, against: {} },
        process: { level: 'standard', steps: [{ id: 'basis', state: 'ran' }, { id: 'scenarios', state: 'ran' }] },
        final: { exists: false },
        errors: [],
        missing: [],
      })
    }
    if (target.includes('bizsim/session/enter') && init?.method === 'POST') {
      return jsonRes({ run: '/ws/runs/case-doc-548', retired: [] })
    }
    return jsonRes({})
  }
  try {
    const regs: SlotReg[] = []
    const uiWorkspace = {
      openSession: (sid: string) => {
        openedSessions.push(sid)
        setTimeout(() => {
          mountedSid = sid
          mountListeners.slice().forEach((fn) => { fn() })
        }, 0)
      },
      openWorkspace: async () => 'x',
    }
    const sidebarRight: ClientPluginContext['sidebarRight'] = {
      mounted: {
        getSnapshot: () => mountedSid,
        subscribe: (fn) => { mountListeners.push(fn); return () => {} },
      },
      openTab: () => {},
      openResource: (address, opts) => {
        if (!mountedSid) throw new Error('sidebarRight: no session surface is mounted')
        openedResources.push({ address, opts })
      },
    }
    exported.apply(makePluginCtx({
      sessions: {
        create: async () => 'sess-new-548',
        list: {
          getSnapshot: () => ({ ids: ['sess-doc-548'], byId: { 'sess-doc-548': { id: 'sess-doc-548', blank: false, cwd: '/ws' } } }),
          subscribe: () => () => {},
        },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws', sessionIds: ['sess-doc-548'] }], archivedSessionIds: [], phase: 'ready' }),
          subscribe: () => () => {},
        },
      },
      get: name => (name === 'uiWorkspace' ? uiWorkspace : name === 'sidebarRight' ? sidebarRight : undefined),
      sidebarRight,
      slots: slotRecorder(regs),
    }))
    const casesReg = regs.find(r => r.name === 'main' && r.key === 'dsh-bizsim-cases')
    assert.ok(casesReg)
    const outerCases = await settle(runtime, casesReg.component, { sessionId: 's0', t: (k: string) => k })
    const casesNode = asElement(findDeep(outerCases, n => typeof n.type === 'function' && n.type.name === 'Cases') || { type: casesReg.component, props: outerCases.props }, 'cases')
    const listTree = await settle(runtime, casesNode.type, casesNode.props)
    const rowEl = findDeep(listTree, n => typeof n.props?.onSelect === 'function')
    assert.ok(rowEl, 'Cases renders selectable row')
    callHandler(rowEl.props.onSelect, '/ws/runs/case-doc-548')
    const selTree = await settle(runtime, casesNode.type, casesNode.props)
    const detailNode = findDeep(selTree, n => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')
    assert.ok(detailNode && isRenderFn(detailNode.type), 'Cases mounts CaseDetailPane')
    const detailTree = expand(await settle(runtime, detailNode.type, detailNode.props))
    const basisBtn = findDeep(detailTree, n => (n.type === 'button' || n.type === 'dsh-btn') && JSON.stringify(childrenOf(n)).includes('doc.basis'))
    assert.ok(basisBtn, 'CaseDetailPane renders doc.basis evidence button')
    callHandler(basisBtn.props.onClick)
    await new Promise(r => setTimeout(r, 30))
    assert.equal(openedSessions.length, 1, 'clicking evidence button while unmounted opens the case session')
    assert.equal(openedResources.length, 1, 'evidence document opens once session surface mounts')
    assert.match(openedResources[0]?.address ?? '', /basis\/BASIS\.md$/)
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('trackTabMainView tracks mainView retain transitions and binds window lifecycle listeners cleanly', () => {
  const listeners = new Map<string, () => void>()
  const added: string[] = []
  const removed: string[] = []
  const restoreWin = stubGlobal('window', {
    addEventListener: (ev: string, fn: () => void) => { added.push(ev); listeners.set(ev, fn) },
    removeEventListener: (ev: string, fn: () => void) => { removed.push(ev); if (listeners.get(ev) === fn) listeners.delete(ev) },
  })
  try {
    let snap = { byId: { 's-ret': { retainedBy: { mainView: 1 } } }, ids: ['s-ret'] }
    const snapHook: { onSnap?: (() => void) | undefined } = {}
    const stop = trackTabMainView({
      sessions: {
        list: {
          getSnapshot: () => snap,
          subscribe: (cb) => { snapHook.onSnap = cb; return () => { snapHook.onSnap = undefined } },
        },
      },
    })
    assert.ok(added.includes('pagehide') && added.includes('beforeunload'))
    snap = { byId: { 's-ret': { retainedBy: { mainView: 0 } } }, ids: ['s-ret'] }
    snapHook.onSnap?.()
    listeners.get('pagehide')?.()
    stop()
    assert.ok(removed.includes('pagehide') && removed.includes('beforeunload'))
  } finally {
    setTabActiveViewer('')
    restoreWin()
  }
})

test('BUG-574: new session from a case viewer starts on the project workspace, not the case run', async () => {
  const { apply } = await import('../../packages/bizsim-pack/src/client/registration.tsx')
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  resetStore()
  const cleanups: Array<() => void> = []
  const regs: SlotReg[] = []
  const enterCalls: unknown[] = []
  const sessionsById: Record<string, SessionSummary & { projectionValues: { workingDirectory: string; agentPreset: string } }> = {
    'sess-viewer': {
      id: 'sess-viewer',
      blank: true,
      cwd: '/ws',
      retainedBy: { mainView: 1 },
      projectionValues: { workingDirectory: '/ws/runs/case-rich', agentPreset: 'lead' },
    },
  }
  const ids = ['sess-viewer']
  const archivedSessionIds: string[] = []
  let seq = 0
  let activeOpened = ''
  const uiWorkspace: NonNullable<ClientPluginContext['uiWorkspace']> = {
    openSession: (sid) => { activeOpened = sid },
    openWorkspace: async (wsId, beforeOpen, opts) => {
      const targetWs = wsId === 'w1' ? '/ws' : ''
      const preset = typeof opts?.agentPreset === 'string' ? opts.agentPreset : undefined
      const blank = ids.find((id) => {
        const s = sessionsById[id]
        return s && s.blank && s.cwd === targetWs && !archivedSessionIds.includes(id)
          && (!preset || !s.projectionValues?.agentPreset || s.projectionValues.agentPreset === preset)
      })
      let sid = blank
      if (!sid) {
        seq += 1
        sid = `sess-fresh-${seq}`
        sessionsById[sid] = { id: sid, blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws', agentPreset: 'lead' } }
        ids.push(sid)
      }
      if (typeof beforeOpen === 'function') beforeOpen(sid)
      activeOpened = sid
    },
    startSession: (wsId, opts) => uiWorkspace.openWorkspace?.(wsId || 'w1', undefined, opts),
  }
  globalThis.fetch = async (url, init) => {
    if (requestUrl(url).includes('bizsim/session/enter')) {
      const body = typeof init?.body === 'string'
        ? (JSON.parse(init.body) as { mode?: string; candidates?: string[]; sessionId?: string; workspace?: string })
        : {}
      enterCalls.push(body)
      if (body.mode === 'retire' && Array.isArray(body.candidates)) {
        for (const c of body.candidates) {
          if (!archivedSessionIds.includes(c)) archivedSessionIds.push(c)
        }
        return jsonRes({ run: null, retired: body.candidates })
      }
      if (body.mode === 'reset' && body.sessionId && sessionsById[body.sessionId]) {
        sessionsById[body.sessionId]!.projectionValues.workingDirectory = body.workspace || '/ws'
        return jsonRes({ run: null, reset: body.workspace || '/ws' })
      }
    }
    return jsonRes({})
  }
  const ctx = makePluginCtx({
    effect: (fn) => { const d = fn(); if (typeof d === 'function') cleanups.push(d) },
    sessions: { list: { getSnapshot: () => ({ ids, byId: sessionsById }), subscribe: () => () => {} }, create: async () => 'sess-fallback' },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS', sessionIds: ids }], archivedSessionIds, phase: 'ready' }), subscribe: () => () => {} },
      archiveSession: async (id) => { if (!archivedSessionIds.includes(id)) archivedSessionIds.push(id) },
    },
    get: name => (name === 'uiWorkspace' ? uiWorkspace : undefined),
    slots: slotRecorder(regs),
  })
  try {
    apply(ctx)
    const casesReg = regs.find(r => r.name === 'main' && r.key === CASES_ID)
    assert.ok(casesReg)
    const el = asElement(casesReg.component({ sessionId: 'sess-viewer', t: (k: string) => k }), 'cases')
    assert.equal(typeof el.props.onNewSimulation, 'function')
    await (el.props.onNewSimulation as () => Promise<unknown>)()
    assert.ok(activeOpened, 'a session should be opened')
    assert.equal(
      sessionsById[activeOpened]?.projectionValues.workingDirectory,
      '/ws',
      'landed new session must have workingDirectory on project workspace, not case run',
    )
  } finally {
    cleanups.splice(0).forEach((fn) => { fn() })
    globalThis.fetch = prevFetch
    setTabActiveViewer('')
    runtime.dispose()
    resetStore()
  }
})

test('BUG-583: a stale case open cannot activate over the latest one', async () => {
  const { openCase } = await import('../../packages/bizsim-pack/src/client/contract/actions.ts')
  const prevFetch = globalThis.fetch
  const opened: string[] = []
  const resolvers: Record<string, () => void> = {}
  globalThis.fetch = async (url, init) => {
    if (requestUrl(url).includes('bizsim/session/enter')) {
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as { run?: string }) : {}
      const runKey = body.run ?? ''
      return new Promise<Response>((resolve) => {
        resolvers[runKey] = () => { resolve(jsonRes({ run: runKey, retired: [] })) }
      })
    }
    return jsonRes({})
  }
  let seq = 0
  const ctx = makePluginCtx({
    sessions: {
      list: { getSnapshot: () => ({ ids: [], byId: {} }) },
      create: async () => `sess-${++seq}`,
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: [] }], archivedSessionIds: [] }) },
    },
    get: name => (name === 'uiWorkspace' ? { openSession: (id: string) => opened.push(id) } : undefined),
  })
  try {
    const first = openCase(ctx, 'w1', '/ws/runs/case-1', { workspacePath: '/ws' })
    const second = openCase(ctx, 'w1', '/ws/runs/case-2', { workspacePath: '/ws' })
    await new Promise(r => setImmediate(r))
    resolvers['/ws/runs/case-2']?.()
    await second
    resolvers['/ws/runs/case-1']?.()
    await first
    assert.deepEqual(opened, ['sess-2'], 'only the latest open request may activate its session')
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('BUG-591: a read-only case viewer locks the composer via conversation.blocks until retired or non-blank', async () => {
  const { apply } = await import('../../packages/bizsim-pack/src/client/registration.tsx')
  const runtime = hooksRuntime()
  resetStore()
  const blockCalls: Array<{ sid: string; val: unknown }> = []
  const blockState = new Map<string, { reason?: string }>()
  const sessionsById: Record<string, SessionSummary> = {
    'sess-viewer': {
      id: 'sess-viewer',
      blank: true,
      cwd: '/ws',
      retainedBy: { mainView: 1 },
      projectionValues: { workingDirectory: '/ws/runs/case-ro', agentPreset: 'lead' },
    },
    'sess-live': {
      id: 'sess-live',
      blank: false,
      cwd: '/ws',
      projectionValues: { workingDirectory: '/ws/runs/case-live', agentPreset: 'lead' },
    },
  }
  const listenerSlot: { cb?: (() => void) | undefined } = {}
  const cleanups: Array<() => void> = []
  const ctx = makePluginCtx({
    effect: (fn) => { const d = fn(); if (typeof d === 'function') cleanups.push(d) },
    sessions: {
      list: {
        getSnapshot: () => ({ ids: Object.keys(sessionsById), byId: sessionsById }),
        subscribe: (cb) => { listenerSlot.cb = cb; return () => { listenerSlot.cb = undefined } },
      },
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', sessionIds: Object.keys(sessionsById) }], archivedSessionIds: [] }),
        subscribe: () => () => {},
      },
    },
    get: name => (name === 'conversation'
      ? {
        blocks: {
          set: (sid: string, val: { reason?: string } | undefined) => {
            blockCalls.push({ sid, val })
            if (val) blockState.set(sid, val)
            else blockState.delete(sid)
          },
        },
      }
      : undefined),
  })
  try {
    apply(ctx)
    assert.ok(blockState.get('sess-viewer')?.reason, 'blank case viewer must be locked via conversation.blocks')
    assert.equal(blockState.get('sess-live'), undefined, 'active non-blank session must stay unlocked')
    sessionsById['sess-viewer'] = { ...sessionsById['sess-viewer'], blank: false }
    listenerSlot.cb?.()
    assert.equal(blockState.get('sess-viewer'), undefined, 'becoming non-blank clears the composer block')
  } finally {
    cleanups.splice(0).forEach((fn) => { fn() })
    setTabActiveViewer('')
    runtime.dispose()
    resetStore()
  }
})

test('BUG-592: a pending HITL with a dead linked session offers a way to open and answer it', async () => {
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  const { briefNotReady } = await import('../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx')
  const { resumePendingCaseInChat } = await import('../../packages/bizsim-pack/src/client/contract/actions.ts')
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  resetStore()
  globalThis.fetch = async (url) => {
    if (requestUrl(url).includes('bizsim/projection')) {
      return jsonRes({
        run: { id: 'case-h1', path: '/ws/runs/case-h1', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z' },
        readiness: { state: 'not_ready', completeness: 'incomplete', missing: [{ field: 'brief', why: 'not settled' }] },
        ask: { hitl: { type: 'review_route', question: 'Ready for review route?' } },
        final: { exists: false },
        errors: [],
        missing: [{ field: 'brief', why: 'not settled' }],
      })
    }
    return jsonRes({})
  }
  const resumed: Array<{ rp: string | null; hitl: unknown }> = []
  try {
    const dockTree = await settle(runtime, CaseProgressDock, {
      t: (k: string) => k,
      sessionId: 'sess-orphan-viewer',
      cwd: '/ws/runs/case-h1',
      session: { blank: true, cwd: '/ws' },
      onResumePendingCase: (rp, hitl) => { resumed.push({ rp, hitl }) },
      onNewSimulation: () => {},
    })
    const resumeBtn = findDeep(dockTree, n => typeof n.props?.onClick === 'function' && JSON.stringify(childrenOf(n)).includes('viewer.resumePendingInChat'))
    assert.ok(resumeBtn, 'CaseProgressDock on orphaned pending HITL viewer offers viewer.resumePendingInChat')
    callHandler(resumeBtn.props.onClick)
    assert.equal(resumed.length, 1)
    assert.equal(resumed[0]?.rp, '/ws/runs/case-h1')

    const notReadyTree = withInertHooks(() => briefNotReady({
      t: (k: string) => k,
      cwd: '/ws',
      sessionId: null,
      readonly: true,
      p: {
        run: { id: 'case-h1', path: '/ws/runs/case-h1', phase: 'reviewed' },
        readiness: { state: 'not_ready' },
        missing: [{ field: 'brief', why: 'missing' }],
        ask: { hitl: { type: 'review_route', question: 'Ready?' } },
        final: { exists: false },
      },
      onResumePendingCase: (rp, hitl) => { resumed.push({ rp, hitl }) },
    }))
    assert.match(JSON.stringify(notReadyTree), /viewer\.resumePendingInChat/, 'not_ready readonly brief also surfaces viewer.resumePendingInChat for pending HITL')

    const started: Array<{ id: string | undefined; opts: Record<string, unknown> | undefined }> = []
    await resumePendingCaseInChat(
      makePluginCtx({
        workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws' }], archivedSessionIds: [] }) } },
        sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
        get: n => (n === 'uiWorkspace' ? { startSession: (id?: string, opts?: Record<string, unknown>) => { started.push({ id, opts }); return Promise.resolve('s-new') } } : undefined),
      }),
      '/ws/runs/case-h1',
      { type: 'review_route', question: 'Ready?' },
      k => EN_DICT[k] || k,
    )
    assert.equal(started.length, 1, 'resumePendingCaseInChat starts a fresh Lead session with a prefilled draft')
    const startedPrompt = started[0]?.opts?.prompt
    assert.ok(typeof startedPrompt === 'string')
    assert.match(startedPrompt, /case-h1/)
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('BUG-593: a dead linked session is not labelled linked in Cases', async () => {
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  resetStore()
  globalThis.fetch = async () => jsonRes({
    cases: [{
      path: '/ws',
      isWorkspace: true,
      runs: [
        {
          path: '/ws/runs/case-live', isRun: true, slug: 'case-live', question: 'Live Q',
          phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'sess-live',
          pending: null, updatedAt: '2026-12-05T02:00:00Z', error: null,
        },
        {
          path: '/ws/runs/case-dead', isRun: true, slug: 'case-dead', question: 'Dead Q',
          phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'sess-dead',
          pending: null, updatedAt: '2026-12-05T01:00:00Z', error: null,
        },
      ],
    }],
  })
  try {
    const props = {
      t: (k: string) => k,
      workspaces: {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS', sessionIds: ['sess-live'] }], archivedSessionIds: ['sess-dead'], phase: 'ready' }),
          subscribe: () => () => {},
        },
      },
      sessions: {
        list: {
          getSnapshot: () => ({ ids: ['sess-live'], byId: { 'sess-live': { id: 'sess-live', blank: false, cwd: '/ws' } } }),
          subscribe: () => () => {},
        },
      },
    }
    const tree = expand(await settle(runtime, Cases, props))
    const jsonText = JSON.stringify(tree)
    assert.doesNotMatch(jsonText, /cases\.linked/, 'UX v8: healthy live linked card omits redundant cases.linked badge')
    assert.match(jsonText, /cases\.sessionStale/, 'dead linked session renders cases.sessionStale instead of cases.linked')
    assert.doesNotMatch(jsonText, /bsim-case-ws-pill/, 'single-workspace Cases list hides redundant workspace pill')
    assert.doesNotMatch(jsonText, /bsim-case-slug/, 'normal CaseCard hides raw slug from visible body')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('UX v8 (3/3): CaseCard declutters to 4 commercial cues, keeps slug on title, shows workspace pill only when multi-workspace, and flags stale/unlinked', async () => {
  const { CaseCard } = await import('../../packages/bizsim-pack/src/client/cases/case-card.tsx')
  const { ZH: zhDict } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const runtime = hooksRuntime()
  const zhMap: Record<string, string> = zhDict
  const tZh: Translator = k => zhMap[k] ?? k
  const row: CaseRunRow = {
    path: '/ws/runs/case-coffee-pilot',
    slug: 'case-coffee-pilot',
    question: '是否先开 3 家试点门店？',
    phase: 'reviewed',
    ready: 'ready',
    recommendation: 'conditional_go',
    session: 'linked',
    sessionId: 'sess-1',
    updatedAt: '2026-12-06T00:00:00.000Z',
  }
  try {
    const singleWsCard = expand(withInertHooks(() => CaseCard({
      t: tZh,
      locale: 'zh',
      workspace: { workspaceId: 'w1', title: 'BizSim' },
      row,
      showWorkspace: false,
      sessionLiveness: 'live',
      open: () => {},
    })))
    const singleJson = JSON.stringify(singleWsCard)
    assert.match(singleJson, /是否先开 3 家试点门店？/)
    assert.match(singleJson, /有条件进入/)
    assert.match(singleJson, /已评审/)
    assert.match(singleJson, /"title":"case-coffee-pilot"/, 'raw slug moves to title tooltip')
    assert.doesNotMatch(singleJson, /bsim-case-ws-pill/, 'single-workspace card omits workspace pill')
    assert.doesNotMatch(singleJson, /bsim-case-slug/, 'normal card omits visible slug chip')
    assert.doesNotMatch(singleJson, /会话已挂接/, 'healthy card omits noisy Session linked tag')
    assert.doesNotMatch(singleJson, /"完整"/, 'normal card omits redundant readiness pill')

    const multiWsCard = expand(withInertHooks(() => CaseCard({
      t: tZh,
      locale: 'zh',
      workspace: { workspaceId: 'w2', title: '华东项目' },
      row: { ...row, session: 'unlinked', sessionId: undefined },
      showWorkspace: true,
      sessionLiveness: 'unlinked',
      open: () => {},
    })))
    const multiJson = JSON.stringify(multiWsCard)
    assert.match(multiJson, /bsim-case-ws-pill/, 'multi-workspace card keeps workspace pill')
    assert.match(multiJson, /华东项目/)
    assert.match(multiJson, /会话未挂接/, 'unlinked abnormal card still surfaces unlinked badge')

    const { caseReadiness, joinCases } = await import('../../packages/bizsim-pack/src/client/contract/cases.ts')
    assert.equal(caseReadiness(tZh, true), zhDict['readiness.ready'])
    assert.equal(caseReadiness(tZh, false), zhDict['readiness.not_ready'])
    assert.equal(caseReadiness(tZh, 'ready_with_gaps'), zhDict['readiness.ready_with_gaps'])
    assert.equal(caseReadiness(tZh, ''), '—')
    const joined = joinCases(
      [{ workspaceId: 'w1', path: '/ws-plain', title: 'Plain' }, { workspaceId: 'w2', path: '/ws-run', title: 'Run' }],
      [{ path: '/ws-plain', isWorkspace: false, runs: [] }, { path: '/ws-run', isWorkspace: true, runs: [row] }],
      ['/ws-plain', '/ws-run'],
    )
    assert.equal(joined.notRun, 1)
    assert.equal(joined.cases.length, 1)
    assert.equal(joined.workspaceCount, 1)

    const joinedWithDefault = joinCases(
      [
        { workspaceId: 'wd', path: '/docs/deepseek-harness/default-bsim-workspace', title: 'BizSim' },
        { workspaceId: 'wc', path: '/docs/deepseek-harness/custom-ws', title: 'Custom' },
        { workspaceId: 'w2', path: '/ws-run', title: 'Run' },
      ],
      [
        { path: '/docs/deepseek-harness/default-bsim-workspace', isWorkspace: false, runs: [] },
        { path: '/docs/deepseek-harness/custom-ws', isWorkspace: false, runs: [], isDefaultWorkspace: true },
        { path: '/ws-run', isWorkspace: true, runs: [row] },
      ],
      ['/docs/deepseek-harness/default-bsim-workspace', '/docs/deepseek-harness/custom-ws', '/ws-run'],
    )
    assert.equal(joinedWithDefault.notRun, 0, 'empty default BizSim workspaces must not inflate notRun')
    assert.equal(joinedWithDefault.workspaceCount, 1)

    const { readCases } = await import('../../packages/bizsim-pack/src/cockpit/cases.ts')
    const fs = await import('node:fs')
    const os = await import('node:os')
    const path = await import('node:path')
    const tmpDef = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-defws-'))
    try {
      const [defRow] = readCases([tmpDef], { defaultWorkspacePath: tmpDef })
      assert.ok(defRow)
      assert.equal(defRow.isDefaultWorkspace, true, 'readCases marks empty configured default workspace')
    } finally {
      fs.rmSync(tmpDef, { recursive: true, force: true })
    }
  } finally {
    runtime.dispose()
  }
})

// BUG-621 regression
test('Cases always opens unlinked cases in view mode so prior blank viewers retire and composer locks immediately', async () => {
  const runtime = hooksRuntime()
  resetStore()
  const prevFetch = globalThis.fetch
  const openCalls: Array<{ wsId: string; runPath: string; opts?: Record<string, unknown> | undefined }> = []
  const workspaces: WorkspacesService = {
    list: {
      getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'Project' }], phase: 'ready' }),
      subscribe: () => () => {},
    },
  }
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{
            path: '/ws/runs/case-unlinked-1', isRun: true, slug: 'case-unlinked-1',
            question: 'Historical unlinked question', phase: 'reviewed', updatedAt: '2026-12-06T00:00:00Z',
            ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
          }],
        }],
      })
    }
    return jsonRes({})
  }
  try {
    const props = {
      sessionId: 's1',
      t: (k: string) => EN_DICT[k] ?? k,
      locale: () => 'en',
      workspaces,
      openCase: async (wsId: string, runPath: string, opts?: Record<string, unknown>) => { openCalls.push({ wsId, runPath, opts }) },
    }
    const tree = await settle(runtime, Cases, props)
    const card = findAll(tree, n => typeof n.props?.open === 'function')[0]
    assert.ok(card, 'Cases renders unlinked CaseCard')
    callHandler(card.props.open)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(openCalls.length, 1)
    assert.equal(openCalls[0]?.opts?.view, true, 'opening an unlinked case from Cases must pass view: true')
  } finally {
    runtime.dispose()
    resetStore()
    globalThis.fetch = prevFetch
  }
})

// BUG-624 regression
test('Cases clears split grid when cases empty out, honors host modal guard in section onKeyDown, and ignores stale openSelected rejections', async () => {
  const runtime = hooksRuntime()
  resetStore()
  const prevFetch = globalThis.fetch
  let hostDialogOpen = false
  const restoreDoc = stubGlobal('document', {
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: (sel: string) => (hostDialogOpen && sel.includes('[role="dialog"]') ? {} : null),
  })
  let rowsMode = 'one'
  const wsListeners: Array<() => void> = []
  let wsItems: WorkspaceItem[] = [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'Project' }]
  const workspaces: WorkspacesService = {
    list: {
      getSnapshot: () => ({ items: wsItems, phase: 'ready' }),
      subscribe: (fn) => { wsListeners.push(fn); return () => {} },
    },
  }
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/cases') {
      return jsonRes({
        cases: rowsMode === 'one'
          ? [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-a', isRun: true, slug: 'case-a',
              question: 'Case A?', phase: 'reviewed', updatedAt: '2026-12-06T00:00:00Z',
              ready: 'ready', session: 'unlinked', sessionId: null, pending: null, error: null,
            }],
          }]
          : [{ path: '/ws', isWorkspace: true, runs: [] }],
      })
    }
    return jsonRes({})
  }
  const openGate: { rejectFirstOpen?: (err: Error) => void } = {}
  let openSeq = 0
  const openCase = (): Promise<unknown> => {
    openSeq += 1
    if (openSeq === 1) {
      return new Promise<void>((_res, rej) => { openGate.rejectFirstOpen = rej })
    }
    return Promise.resolve()
  }
  try {
    const props = { sessionId: 's1', t: (k: string) => EN_DICT[k] ?? k, locale: () => 'en', workspaces, openCase }
    const first = await settle(runtime, Cases, props)
    const card = findAll(first, n => typeof n.props?.onSelect === 'function')[0]
    assert.ok(card)
    callHandler(card.props.onSelect, '/ws/runs/case-a')
    let selectedTree = await settle(runtime, Cases, props)
    assert.match(selectedTree.props?.className ?? '', /bsim-cases-page--detail/)

    // 1. React section onKeyDown must respect host modal overlay on Escape.
    hostDialogOpen = true
    callHandler(selectedTree.props?.onKeyDown, { key: 'Escape', defaultPrevented: false })
    selectedTree = await settle(runtime, Cases, props)
    assert.match(
      selectedTree.props?.className ?? '',
      /bsim-cases-page--detail/,
      'Cases section onKeyDown must not close CaseDetailPane while a host dialog is open',
    )

    // 2. Stale openSelected rejection must not clobber a newer successful open.
    const cardAgain = findAll(selectedTree, n => typeof n.props?.open === 'function')[0]
    assert.ok(cardAgain)
    callHandler(cardAgain.props.open) // seq 1 (pending)
    callHandler(cardAgain.props.open) // seq 2 (resolves)
    await new Promise(resolve => setImmediate(resolve))
    openGate.rejectFirstOpen?.(new Error('stale open failure'))
    await new Promise(resolve => setImmediate(resolve))
    const afterRace = await settle(runtime, Cases, props)
    assert.doesNotMatch(JSON.stringify(afterRace), /stale open failure/, 'stale openSelected rejection must not surface after a newer open')

    // 3. When cases empty out while selectedPath is set, empty state must NOT keep bsim-cases-page--detail.
    hostDialogOpen = false
    rowsMode = 'empty'
    wsItems = [{ workspaceId: 'w2', id: 'w2', path: '/ws-empty', title: 'Empty' }]
    wsListeners.forEach((fn) => { fn() })
    const emptyTree = await settle(runtime, Cases, props)
    assert.doesNotMatch(
      emptyTree.props?.className ?? '',
      /bsim-cases-page--detail/,
      'Cases empty state must not keep broken split grid class when selectedPath lingered',
    )
  } finally {
    runtime.dispose()
    resetStore()
    globalThis.fetch = prevFetch
    restoreDoc()
  }
})




// BUG-769 regression
test('an unreadable runs directory renders a degraded row, not the empty state', async () => {
  const { joinCases, groupCases } = await import('../../packages/bizsim-pack/src/client/contract/cases.ts')
  // `joinCases` classified `{isWorkspace:true, runs:[], error}` as an empty
  // workspace, so the Cases surface showed "还没有商业推演案件" and offered to
  // start a case in a directory that already holds some (BUG-769).
  const joined = joinCases(
    [{ workspaceId: 'w1', path: '/ws-unreadable', title: 'Unreadable' }],
    [{ path: '/ws-unreadable', isWorkspace: true, runs: [], error: 'runs directory is unreadable' }],
    ['/ws-unreadable'],
  )
  const groups = groupCases(joined.cases)
  assert.equal(groups.unreadable.length, 1, 'the unreadable workspace is a degraded row')
  assert.equal(joined.cases.length, 1)
  assert.equal(joined.notRun, 0, 'it is not "no workspace yet" either')

  // Boundary: a genuinely empty workspace still groups as nothing to list.
  const empty = joinCases(
    [{ workspaceId: 'w2', path: '/ws-empty', title: 'Empty' }],
    [{ path: '/ws-empty', isWorkspace: true, runs: [] }],
    ['/ws-empty'],
  )
  assert.equal(empty.cases.length, 0)
})

// BUG-777 regression
test('projection failure codes map to repair hints and raw parser text stays in a detail slot', async () => {
  const { projectionState, projectionFailureHint } = await import('../../packages/bizsim-pack/src/client/contract/format.ts')
  const broken = projectionState({
    loading: false,
    data: null,
    error: "Expected property name or '}' in JSON at position 2",
    failure: { code: 'state-unreadable', status: 400 },
  })
  assert.equal(broken.kind, 'error')
  const brokenCode = broken.kind === 'error' ? broken.code : null
  assert.equal(brokenCode, 'state-unreadable')
  assert.equal(projectionFailureHint(brokenCode), 'error.stateUnreadable')

  const gone = projectionState({ loading: false, data: null, error: null, failure: { code: 'not-a-run', status: 404 } })
  const goneCode = gone.kind === 'error' ? gone.code : null
  assert.equal(projectionFailureHint(goneCode), 'error.notACase', 'a different failure gets a different hint')
  assert.notEqual(projectionFailureHint(brokenCode), projectionFailureHint(goneCode))

  // The parser text is data, never the hint.
  assert.match(broken.kind === 'error' ? broken.detail : '', /Expected property name/)
  assert.doesNotMatch(projectionFailureHint(brokenCode), /Expected property name/)
})
