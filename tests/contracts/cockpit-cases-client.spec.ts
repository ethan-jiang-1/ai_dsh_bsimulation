import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import * as React from 'react'
import {
  flushMicro,
  loadClientBundle,
  mountReal,
  renderMarkup,
} from '../helpers/real-react.ts'
import { CASES_ID } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { Cases } from '../../packages/bizsim-pack/src/client/cases/cases.tsx'
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { blankWorkspaceMembers, otherTabActiveSessions, setTabActiveViewer, trackTabMainView } from '../../packages/bizsim-pack/src/client/contract/viewer-tabs.ts'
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

interface SlotReg {
  name?: string
  key?: string
  component: RenderFn
}

const ZH_DICT: Record<string, string> = ZH
const EN_DICT: Record<string, string> = EN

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

function asReactElement(node: unknown, label = 'element'): React.ReactElement<Record<string, unknown>> {
  assert.ok(React.isValidElement<Record<string, unknown>>(node), `${label} renders a React element`)
  return node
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

async function settleAct(ticks = 6): Promise<void> {
  await React.act(async () => {
    await flushMicro(ticks)
  })
}

/** A client harness whose workspace list can be updated under a stable path set. */
function casesClient(items: WorkspaceItem[]) {
  const { exported } = loadClientBundle()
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const client = casesClient(items)
    const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    mounted = await mountReal(surface)
    await settleAct()
    assert.equal(calls.length, 1, 'the first mount fetches')
    assert.match(mounted.text(), /intake/)
    await React.act(async () => {
      client.notify()
      await flushMicro()
    })
    assert.equal(calls.length, 2, 'the same paths with a new list revision refetch')
    assert.match(mounted.text(), /framed/)
  } finally {
    if (mounted) await mounted.unmount()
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const client = casesClient(items)
    const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    mounted = await mountReal(surface)
    await settleAct()
    assert.match(mounted.html(), /case-a/)
    fail = true
    await React.act(async () => {
      client.notify()
      await flushMicro()
    })
    const html = mounted.html()
    assert.match(html, /case-a/, 'the last good row stays on the page')
    assert.match(html, /cases\.error/, 'the failed refresh is named')
  } finally {
    if (mounted) await mounted.unmount()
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  let mountedErr: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const client = casesClient(items)
    const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    mounted = await mountReal(surface)
    await settleAct()
    const card = mounted.container.querySelector<HTMLElement>('.bsim-case')
    assert.ok(card, 'case card renders')
    await React.act(async () => {
      card.click()
      await flushMicro()
    })
    const detail = mounted.container.querySelector<HTMLElement>('.bsim-cases-detail')
    assert.ok(detail, 'CaseDetailPane element renders inside Cases')
    assert.match(detail.textContent ?? '', /Run-path preview works/, 'detail preview loads brief by run path even if recorded sessionId is stale')
    assert.equal(calls.some(u => u.includes('bizsim/projection?session=')), false, 'CaseDetailPane must not query projection by stale sessionId')
    assert.equal(
      calls.some(u => u.includes('bizsim/projection?run=%2Fws%2Fruns%2Fcase-stale')),
      true,
      'CaseDetailPane must query projection by selected.row.path',
    )
    const links = Array.from(detail.querySelectorAll('a[href]'))
    assert.ok(
      links.some(a => a.getAttribute('href') === 'bizsim/final?run=%2Fws%2Fruns%2Fcase-stale'),
      'FINAL link uses ?run= instead of stale ?session=',
    )

    projectionFails = true
    const clientErr = casesClient(items)
    const errSurface = asReactElement(clientErr.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'err tab')
    mountedErr = await mountReal(errSurface)
    await settleAct()
    const errCard = mountedErr.container.querySelector<HTMLElement>('.bsim-case')
    assert.ok(errCard)
    await React.act(async () => {
      errCard.click()
      await flushMicro()
    })
    const errDetail = mountedErr.container.querySelector<HTMLElement>('.bsim-cases-detail')
    assert.ok(errDetail)
    assert.ok(errDetail.querySelector('.bsim-state--error'), 'projection failure surfaces error state cleanly')
  } finally {
    if (mountedErr) await mountedErr.unmount()
    if (mounted) await mounted.unmount()
    globalThis.fetch = previousFetch
  }
})

test('Cases card supports keyboard activation and Escape dismisses preview without internal focus', async () => {
  const prevFetch = globalThis.fetch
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    assert.match(loadClientBundle().exported.SURFACE_CSS, /\.bsim-case:focus-visible\s*\{/, 'CSS defines .bsim-case:focus-visible focus ring')
    const client = casesClient([{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }])
    const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
    mounted = await mountReal(surface)
    await settleAct()
    const cardDiv = mounted.container.querySelector<HTMLDivElement>('div.bsim-case')
    assert.ok(cardDiv, 'CaseCard root element renders')
    assert.equal(cardDiv.tabIndex, 0, 'CaseCard must be keyboard focusable via Tab')
    assert.equal(cardDiv.getAttribute('role'), 'button', 'CaseCard exposes button role')
    assert.equal(cardDiv.getAttribute('aria-pressed'), 'false', 'unselected CaseCard exposes aria-pressed=false')

    // Child target bubbling must not trigger card selection
    const childBtn = cardDiv.querySelector<HTMLButtonElement>('button')
    assert.ok(childBtn, 'nested child button renders inside CaseCard')
    const childEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    await React.act(async () => {
      childBtn.dispatchEvent(childEv)
      await flushMicro()
    })
    assert.equal(childEv.defaultPrevented, false, 'nested child button keydown must not be captured by CaseCard')
    assert.equal(cardDiv.getAttribute('aria-pressed'), 'false', 'nested child keydown must not select CaseCard')

    // Direct Enter activation selects the card cleanly
    const directEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    await React.act(async () => {
      cardDiv.dispatchEvent(directEv)
      await flushMicro()
    })
    assert.equal(directEv.defaultPrevented, true, 'Enter on CaseCard prevents default scroll/click duplication and selects')
    const selectedCard = mounted.container.querySelector<HTMLDivElement>('div.bsim-case')
    assert.ok(selectedCard)
    assert.equal(selectedCard.getAttribute('aria-pressed'), 'true', 'selected CaseCard updates aria-pressed=true')

    // Dispatch Escape at document level (even when focus is outside .bsim-cases-page)
    await React.act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await flushMicro()
    })
    const dismissedCard = mounted.container.querySelector<HTMLDivElement>('div.bsim-case')
    assert.ok(dismissedCard)
    assert.equal(dismissedCard.getAttribute('aria-pressed'), 'false', 'Escape dismisses selected card even without internal subtree focus')
  } finally {
    if (mounted) await mounted.unmount()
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

  const findPickBtn = (root: HTMLElement): HTMLButtonElement | undefined =>
    Array.from(root.querySelectorAll('button'))
      .find(btn => /cases\.pickProject|cases\.picking|new\.submitting/.test(btn.textContent ?? ''))

  try {
    // 1. Explicit timeout: displays cases.picking (never new.submitting), then recovers with
    //    cases.pickTimeout (never cases.pickUnavailable).
    {
      const client = casesClient([])
      const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
      const mounted = await mountReal(React.cloneElement(surface, {
        pickProject: () => new Promise<string | null>(() => {}),
        pickTimeoutMs: 40,
      }))
      try {
        await settleAct()
        const btn = findPickBtn(mounted.container)
        assert.ok(btn, 'empty-workspace Cases renders pickProject button')
        assert.equal(btn.disabled, false, 'pick button starts enabled')
        await React.act(async () => {
          btn.click()
          await flushMicro()
        })

        const busyBtn = findPickBtn(mounted.container)
        assert.ok(busyBtn, 'busy pick button remains rendered')
        assert.equal(busyBtn.disabled, true, 'pick button disables while awaiting picker')
        assert.match(busyBtn.textContent ?? '', /cases\.picking/, 'busy button displays cases.picking')
        assert.doesNotMatch(busyBtn.textContent ?? '', /new\.submitting/, 'busy button must not reuse new.submitting')

        await React.act(async () => {
          await vi.advanceTimersByTimeAsync(80)
          await flushMicro()
        })
        const recoveredBtn = findPickBtn(mounted.container)
        assert.ok(recoveredBtn)
        assert.equal(recoveredBtn.disabled, false, 'stalled picker recovers button to enabled state')
        assert.match(recoveredBtn.textContent ?? '', /cases\.pickProject/, 'recovered button returns to cases.pickProject copy')
        assert.match(mounted.text(), /cases\.pickTimeout/, 'explicit timeout shows cases.pickTimeout guidance')
        assert.doesNotMatch(mounted.text(), /cases\.pickUnavailable/, 'explicit timeout must not show cases.pickUnavailable')
      } finally {
        await mounted.unmount()
      }
    }

    // 2. Canceled picker (`null`): restores button and shows cases.pickCanceled
    {
      const client = casesClient([])
      const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
      const mounted = await mountReal(React.cloneElement(surface, {
        pickProject: () => Promise.resolve(null),
        pickTimeoutMs: 500,
      }))
      try {
        await settleAct()
        const btn = findPickBtn(mounted.container)
        assert.ok(btn)
        await React.act(async () => {
          btn.click()
          await flushMicro()
        })
        const afterBtn = findPickBtn(mounted.container)
        assert.ok(afterBtn)
        assert.equal(afterBtn.disabled, false, 'canceled picker keeps button enabled')
        assert.match(mounted.text(), /cases\.pickCanceled/, 'null return shows cases.pickCanceled')
        assert.doesNotMatch(mounted.text(), /cases\.pickFailed/, 'null return does not show failure banner')
      } finally {
        await mounted.unmount()
      }
    }

    // 3. Rejected picker: restores button and surfaces error message
    {
      const client = casesClient([])
      const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
      const mounted = await mountReal(React.cloneElement(surface, {
        pickProject: () => Promise.reject(new Error('picker boom')),
        pickTimeoutMs: 500,
      }))
      try {
        await settleAct()
        const btn = findPickBtn(mounted.container)
        assert.ok(btn)
        await React.act(async () => {
          btn.click()
          await flushMicro()
        })
        const afterBtn = findPickBtn(mounted.container)
        assert.ok(afterBtn)
        assert.equal(afterBtn.disabled, false, 'failed picker restores button to enabled state')
        assert.match(mounted.text(), /cases\.pickFailed/, 'rejection shows cases.pickFailed')
        assert.match(mounted.text(), /picker boom/, 'rejection surfaces error message')
      } finally {
        await mounted.unmount()
      }
    }

    // 4. Default pickProject (no pickTimeoutMs) keeps waiting past 30s and succeeds when user picks
    {
      const client = casesClient([])
      const gate: { resolve?: (val: string | null) => void } = {}
      const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
      const mounted = await mountReal(React.cloneElement(surface, {
        pickProject: () => new Promise<string | null>((r) => { gate.resolve = r }),
      }))
      try {
        await settleAct()
        const btn = findPickBtn(mounted.container)
        assert.ok(btn)
        await React.act(async () => {
          btn.click()
          await flushMicro()
        })

        await React.act(async () => {
          await vi.advanceTimersByTimeAsync(30_000)
          await flushMicro()
        })
        const waitingBtn = findPickBtn(mounted.container)
        assert.ok(waitingBtn)
        assert.equal(waitingBtn.disabled, true, 'default pickProject must stay in picking state after 30s')
        assert.match(waitingBtn.textContent ?? '', /cases\.picking/)
        assert.doesNotMatch(mounted.text(), /cases\.pickFailed|cases\.pickUnavailable|cases\.pickTimeout/)

        await React.act(async () => {
          gate.resolve?.('/ws/project-after-30s')
          await flushMicro()
        })
        const pickedBtn = findPickBtn(mounted.container)
        assert.ok(pickedBtn)
        assert.equal(pickedBtn.disabled, false, 'resolved pick restores button')
        assert.doesNotMatch(mounted.text(), /cases\.pickFailed|cases\.pickUnavailable|cases\.pickTimeout/)
      } finally {
        await mounted.unmount()
      }
    }

    // 5. Missing/browse picker (`code: 'no-picker'`): maps cleanly to cases.pickUnavailable
    {
      const client = casesClient([])
      const noPickerErr = Object.assign(new Error('directory picker is unavailable'), { code: 'no-picker' })
      const surface = asReactElement(client.tab.component({ sessionId: 'session-x', t: (key: string) => key, locale: () => 'en' }), 'cases tab')
      const mounted = await mountReal(React.cloneElement(surface, {
        pickProject: () => Promise.reject(noPickerErr),
      }))
      try {
        await settleAct()
        const btn = findPickBtn(mounted.container)
        assert.ok(btn)
        await React.act(async () => {
          btn.click()
          await flushMicro()
        })
        assert.match(mounted.text(), /cases\.pickFailed/, 'no-picker renders failure line')
        assert.match(mounted.text(), /cases\.pickUnavailable/, 'no-picker maps to cases.pickUnavailable')
      } finally {
        await mounted.unmount()
      }
    }
  } finally {
    vi.useRealTimers()
    globalThis.fetch = prevFetch
  }
})

test('Cases open waits until sidebarRight session surface is adopted before consuming auto-open', async () => {
  const { exported } = loadClientBundle()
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined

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
    const dockEl = asReactElement(dockReg.component({ sessionId: 'session-adopt', cwd: '/ws' }), 'dock')
    mounted = await mountReal(dockEl)
    await settleAct()
    assert.equal(openedTabs.length, 1, 'successful auto-open marks one-shot token so CaseProgressDock does not re-open')
  } finally {
    if (mounted) await mounted.unmount()
    globalThis.fetch = prevFetch
  }
})

test('clicking New session after Cases view open does not reuse run-bound blank viewer', async () => {
  const { exported } = loadClientBundle()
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
  }
})

test('apply activates cleanly on a strict Cordis Context proxy before uiWorkspace is provided', async () => {
  const { exported } = loadClientBundle()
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
  const { exported: askExp } = loadClientBundle()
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
  const markup = renderMarkup(docTree)
  assert.ok(markup.includes('aria-expanded="false"'), 'AskOptions fold toggle button marks aria-expanded: false')
})

test('Cases empty state offers one-click switch to default-bsim-workspace via POST /bizsim/workspace/default', async () => {
  const { exported } = loadClientBundle()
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const tab = registrations.find(e => e.key === CASES_ID)
    assert.ok(tab)
    const surface = asReactElement(tab.component({ sessionId: 's1', locale: () => 'en' }), 'cases tab')
    mounted = await mountReal(surface)
    await settleAct()
    const defBtn = Array.from(mounted.container.querySelectorAll('button'))
      .find(btn => /Start your first simulation/.test(btn.textContent ?? ''))
    assert.ok(defBtn, 'Cases empty state must offer Start your first simulation primary button')
    assert.ok(mounted.container.querySelector('details.bsim-cases-advanced'), 'pickProject must be folded under details.bsim-cases-advanced')
    assert.doesNotMatch(mounted.text(), /No case workspaces yet/)
    await React.act(async () => {
      defBtn.click()
      await flushMicro()
    })
    assert.ok(calls.some(call => call.url === 'bizsim/workspace/default' && call.method === 'POST'))
    assert.deepEqual(opened, [{ workspaceId: 'ws-default-bsim', options: { agentPreset: 'lead' } }])
  } finally {
    if (mounted) await mounted.unmount()
    globalThis.fetch = previousFetch
  }
})

test('Cases empty state renders profile-configured defaultWorkspaceName from GET /bizsim/workspace in zh', async () => {
  const { exported } = loadClientBundle()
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const tab = registrations.find(e => e.key === CASES_ID)
    assert.ok(tab)
    const surface = asReactElement(tab.component({ sessionId: 's1', locale: () => 'zh' }), 'cases tab')
    mounted = await mountReal(surface)
    await settleAct()
    const buttons = Array.from(mounted.container.querySelectorAll('button'))
    const defBtn = buttons.find(btn => /acme-bsim-workspace|开启第一次商业推演/.test(btn.textContent ?? ''))
    assert.ok(
      defBtn,
      `Cases empty state must render zh primary button for custom or default workspace, got: ${JSON.stringify(buttons.map(b => b.textContent))}`,
    )
    await React.act(async () => {
      defBtn.click()
      await flushMicro()
    })
    assert.deepEqual(opened, [{ workspaceId: 'ws-acme-1', options: { agentPreset: 'lead' } }])
  } finally {
    if (mounted) await mounted.unmount()
    globalThis.fetch = previousFetch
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
  resetStore()
  const workspaces: WorkspacesService = {
    list: {
      getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
      subscribe: () => () => {},
    },
  }
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(React.createElement(Cases, { sessionId: 's1', t: (k: string) => k, locale: () => 'en', workspaces }))
    await settleAct()
    const card = mounted.container.querySelector<HTMLElement>('.bsim-case')
    assert.ok(card)
    await React.act(async () => {
      card.click()
      await flushMicro()
    })
    const detail = mounted.container.querySelector<HTMLElement>('.bsim-cases-detail')
    assert.ok(detail)
    const dumped = detail.innerHTML
    assert.match(dumped, /brief\.legacy/, 'legacy run in CaseDetailPane must render brief.legacy state')
    assert.match(dumped, /bizsim\/final\?run=/, 'legacy run in CaseDetailPane must offer FINAL link')
    assert.doesNotMatch(dumped, /bsim-doc|brief\.noAgainst|brief\.noGaps/, 'legacy run must not fall through into empty briefDocument')
  } finally {
    if (mounted) await mounted.unmount()
    resetStore()
    globalThis.fetch = prevFetch
  }
})

test('CaseDetailPane classifies HTTP 500, corrupt JSON, run-set-as-workspace, and 200 no-run via projectionState', async () => {
  const prevFetch = globalThis.fetch
  const renderCaseWithProjection = async (slug: string, projectionResponse: () => Response): Promise<string> => {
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
    resetStore()
    const workspaces: WorkspacesService = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
        subscribe: () => () => {},
      },
    }
    const mounted = await mountReal(React.createElement(Cases, { sessionId: 's1', t: (k: string) => k, locale: () => 'en', workspaces }))
    try {
      await settleAct()
      const card = mounted.container.querySelector<HTMLElement>('.bsim-case')
      assert.ok(card)
      await React.act(async () => {
        card.click()
        await flushMicro()
      })
      const detail = mounted.container.querySelector<HTMLElement>('.bsim-cases-detail')
      assert.ok(detail)
      return detail.innerHTML
    } finally {
      await mounted.unmount()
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
  resetStore()
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const workspaces: WorkspacesService = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
        subscribe: () => () => {},
      },
    }
    const openDocument: OpenDocumentFn = (sid, runPath, rel) => { openedDocs.push({ sid, runPath, rel }); return true }
    mounted = await mountReal(React.createElement(Cases, {
      sessionId: 'sess-active-1',
      t: (k: string) => k,
      locale: () => 'en',
      workspaces,
      openDocument,
      renderBriefDocument: briefDocument,
      renderBriefNotReady: briefNotReady,
    }))
    await settleAct()
    const card = mounted.container.querySelector<HTMLElement>('.bsim-case')
    assert.ok(card)
    await React.act(async () => {
      card.click()
      await flushMicro()
    })
    const detail = mounted.container.querySelector<HTMLElement>('.bsim-cases-detail')
    assert.ok(detail)

    const finalAnchor = detail.querySelector<HTMLAnchorElement>('a')
    assert.ok(finalAnchor, 'FINAL anchor in CaseDetailPane must wire onClick when active session exists')
    await React.act(async () => {
      finalAnchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      await flushMicro()
    })
    assert.deepEqual(openedDocs[0], { sid: 'sess-active-1', runPath: '/ws/runs/case-doc-links', rel: 'deliverables/FINAL.md' })

    const basisBtn = Array.from(detail.querySelectorAll('button')).find(b => (b.textContent ?? '').includes('doc.basis'))
    assert.ok(basisBtn, 'CaseDetailPane EvidenceFooter must render basis document button')
    await React.act(async () => {
      basisBtn.click()
      await flushMicro()
    })
    assert.deepEqual(openedDocs[1], { sid: 'sess-active-1', runPath: '/ws/runs/case-doc-links', rel: 'basis/BASIS.md' })
  } finally {
    if (mounted) await mounted.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('BUG-563: blankWorkspaceMembers excludes external retainedBy.mainView and other browser tabs in localStorage while preserving single-tab retirement', async () => {
  const prevFetch = globalThis.fetch
  const prevStored = window.localStorage.getItem('bizsim.activeViewers.v1')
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
  const { exported } = loadClientBundle()
  try {
    // Seed active viewer held by another browser tab in shared localStorage.
    window.localStorage.setItem('bizsim.activeViewers.v1', JSON.stringify({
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
    if (prevStored === null) window.localStorage.removeItem('bizsim.activeViewers.v1')
    else window.localStorage.setItem('bizsim.activeViewers.v1', prevStored)
  }
})

test('trackTabMainView tracks mainView retain transitions and binds window lifecycle listeners cleanly', () => {
  const addSpy = vi.spyOn(window, 'addEventListener')
  const removeSpy = vi.spyOn(window, 'removeEventListener')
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
    const added = addSpy.mock.calls.map(c => c[0])
    assert.ok(added.includes('pagehide') && added.includes('beforeunload'))
    snap = { byId: { 's-ret': { retainedBy: { mainView: 0 } } }, ids: ['s-ret'] }
    snapHook.onSnap?.()
    window.dispatchEvent(new Event('pagehide'))
    stop()
    const removed = removeSpy.mock.calls.map(c => c[0])
    assert.ok(removed.includes('pagehide') && removed.includes('beforeunload'))
  } finally {
    setTabActiveViewer('')
    addSpy.mockRestore()
    removeSpy.mockRestore()
  }
})

test('BUG-574: new session from a case viewer starts on the project workspace, not the case run', async () => {
  const { apply } = await import('../../packages/bizsim-pack/src/client/registration.tsx')
  const prevFetch = globalThis.fetch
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
    const el = asReactElement(casesReg.component({ sessionId: 'sess-viewer', t: (k: string) => k }), 'cases')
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
    resetStore()
  }
})

test('BUG-591: a read-only case viewer locks the composer via conversation.blocks until retired or non-blank', async () => {
  const { apply } = await import('../../packages/bizsim-pack/src/client/registration.tsx')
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
    resetStore()
  }
})

test('BUG-592: a pending HITL with a dead linked session offers a way to open and answer it', async () => {
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  const { briefNotReady: renderNotReady } = await import('../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx')
  const { resumePendingCaseInChat } = await import('../../packages/bizsim-pack/src/client/contract/actions.ts')
  const prevFetch = globalThis.fetch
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(React.createElement(CaseProgressDock, {
      t: (k: string) => k,
      sessionId: 'sess-orphan-viewer',
      cwd: '/ws/runs/case-h1',
      session: { blank: true, cwd: '/ws' },
      onResumePendingCase: (rp, hitl) => { resumed.push({ rp, hitl }) },
      onNewSimulation: () => {},
    }))
    await settleAct()
    const resumeBtn = Array.from(mounted.container.querySelectorAll('button'))
      .find(btn => (btn.textContent ?? '').includes('viewer.resumePendingInChat'))
    assert.ok(resumeBtn, 'CaseProgressDock on orphaned pending HITL viewer offers viewer.resumePendingInChat')
    await React.act(async () => {
      resumeBtn.click()
      await flushMicro()
    })
    assert.equal(resumed.length, 1)
    assert.equal(resumed[0]?.rp, '/ws/runs/case-h1')

    const notReadyMarkup = renderMarkup(renderNotReady({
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
    assert.match(notReadyMarkup, /viewer\.resumePendingInChat/, 'not_ready readonly brief also surfaces viewer.resumePendingInChat for pending HITL')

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
    if (mounted) await mounted.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('UX v8 (3/3): CaseCard declutters to 4 commercial cues, keeps slug on title, shows workspace pill only when multi-workspace, and flags stale/unlinked', async () => {
  const { CaseCard } = await import('../../packages/bizsim-pack/src/client/cases/case-card.tsx')
  const { ZH: zhDict } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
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
  const singleWsMarkup = renderMarkup(React.createElement(CaseCard, {
    t: tZh,
    locale: 'zh',
    workspace: { workspaceId: 'w1', title: 'BizSim' },
    row,
    showWorkspace: false,
    sessionLiveness: 'live',
    open: () => {},
  }))
  assert.match(singleWsMarkup, /是否先开 3 家试点门店？/)
  assert.match(singleWsMarkup, /有条件进入/)
  assert.match(singleWsMarkup, /已评审/)
  assert.match(singleWsMarkup, /title="case-coffee-pilot"/, 'raw slug moves to title tooltip')
  assert.doesNotMatch(singleWsMarkup, /bsim-case-ws-pill/, 'single-workspace card omits workspace pill')
  assert.doesNotMatch(singleWsMarkup, /bsim-case-slug/, 'normal card omits visible slug chip')
  assert.doesNotMatch(singleWsMarkup, /会话已挂接/, 'healthy card omits noisy Session linked tag')
  assert.doesNotMatch(singleWsMarkup, />完整</, 'normal card omits redundant readiness pill')

  const multiWsMarkup = renderMarkup(React.createElement(CaseCard, {
    t: tZh,
    locale: 'zh',
    workspace: { workspaceId: 'w2', title: '华东项目' },
    row: { ...row, session: 'unlinked', sessionId: undefined },
    showWorkspace: true,
    sessionLiveness: 'unlinked',
    open: () => {},
  }))
  assert.match(multiWsMarkup, /bsim-case-ws-pill/, 'multi-workspace card keeps workspace pill')
  assert.match(multiWsMarkup, /华东项目/)
  assert.match(multiWsMarkup, /会话未挂接/, 'unlinked abnormal card still surfaces unlinked badge')

  // UI-05: superseded rows show a distinct neutral badge and suppress pending action tags;
  // duplicate titles receive a quiet visible slug disambiguator via showSlug.
  const supersededMarkup = renderMarkup(React.createElement(CaseCard, {
    t: tZh,
    locale: 'zh',
    workspace: { workspaceId: 'w1', title: 'BizSim' },
    row: { ...row, status: 'superseded', pending: 'review_route', slug: 'case-coffee-old' },
    showWorkspace: false,
    showSlug: true,
    sessionLiveness: 'live',
    open: () => {},
  }))
  assert.match(supersededMarkup, /已被新案替代|已替代/, 'superseded card renders distinct superseded badge')
  assert.doesNotMatch(supersededMarkup, /待处理|人工复核|阻塞/, 'superseded card suppresses pending action badges')
  assert.match(supersededMarkup, /bsim-case-slug/, 'duplicate-title card renders visible slug disambiguator')
  assert.match(supersededMarkup, /case-coffee-old/)

  const { rowNeedsHuman, groupCases } = await import('../../packages/bizsim-pack/src/client/contract/cases.ts')
  const staleSuperseded: CaseRunRow = { ...row, status: 'superseded', pending: 'review_route', slug: 'case-sup-pending' }
  assert.equal(rowNeedsHuman(staleSuperseded), false, 'superseded rows with stale pending never classify as needsHuman')
  const grouped = groupCases([{ workspace: { workspaceId: 'w1', title: 'BizSim' }, row: staleSuperseded }])
  assert.equal(grouped.needsYou.length, 0)
  assert.equal(grouped.closed.length, 1)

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
})

// BUG-621 regression
test('Cases always opens unlinked cases in view mode so prior blank viewers retire and composer locks immediately', async () => {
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    mounted = await mountReal(React.createElement(Cases, {
      sessionId: 's1',
      t: (k: string) => EN_DICT[k] ?? k,
      locale: () => 'en',
      workspaces,
      openCase: async (wsId: string, runPath: string, opts?: Record<string, unknown>) => { openCalls.push({ wsId, runPath, opts }) },
    }))
    await settleAct()
    const openBtn = mounted.container.querySelector<HTMLButtonElement>('.bsim-case button')
    assert.ok(openBtn, 'Cases renders unlinked CaseCard open button')
    await React.act(async () => {
      openBtn.click()
      await flushMicro()
    })
    assert.equal(openCalls.length, 1)
    assert.equal(openCalls[0]?.opts?.view, true, 'opening an unlinked case from Cases must pass view: true')
  } finally {
    if (mounted) await mounted.unmount()
    resetStore()
    globalThis.fetch = prevFetch
  }
})

// BUG-624 regression
test('Cases clears split grid when cases empty out, honors host modal guard in section onKeyDown, and ignores stale openSelected rejections', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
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
    const target = requestUrl(url)
    if (target === 'bizsim/cases') {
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
    if (target.startsWith('bizsim/projection?run=')) {
      return jsonRes({
        run: { id: 'case-a', path: '/ws/runs/case-a', phase: 'reviewed' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
        process: { steps: [{ id: 'basis', state: 'ran' }] },
        final: { exists: false },
        legacy: false,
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
  let mounted: Awaited<ReturnType<typeof mountReal>> | undefined
  let dialog: HTMLDivElement | undefined
  try {
    mounted = await mountReal(React.createElement(Cases, {
      sessionId: 's1',
      t: (k: string) => EN_DICT[k] ?? k,
      locale: () => 'en',
      workspaces,
      openCase,
      renderBriefDocument: briefDocument,
      renderBriefNotReady: briefNotReady,
    }))
    await settleAct()
    const card = mounted.container.querySelector<HTMLElement>('.bsim-case')
    assert.ok(card)
    await React.act(async () => {
      card.click()
      await flushMicro()
    })
    const section = () => mounted!.container.querySelector<HTMLElement>('section.bsim-cases-page')
    assert.match(section()?.className ?? '', /bsim-cases-page--detail/)

    // 1. React section onKeyDown must respect host modal overlay on Escape.
    dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.appendChild(dialog)
    await React.act(async () => {
      section()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await flushMicro()
    })
    assert.match(
      section()?.className ?? '',
      /bsim-cases-page--detail/,
      'Cases section onKeyDown must not close CaseDetailPane while a host dialog is open',
    )
    dialog.remove()
    dialog = undefined

    // 2. Stale openSelected rejection must not clobber a newer successful open.
    const openBtn = mounted.container.querySelector<HTMLButtonElement>('.bsim-case button')
    const basisLabel = EN_DICT['doc.basis'] ?? 'doc.basis'
    const docBtn = Array.from(mounted.container.querySelectorAll<HTMLButtonElement>('.bsim-cases-detail button'))
      .find(btn => (btn.textContent ?? '').includes(basisLabel))
    assert.ok(openBtn && docBtn, 'Open and evidence doc buttons render in CaseCard/CaseDetailPane')
    await React.act(async () => {
      openBtn.click() // seq 1 (pending)
      await flushMicro()
    })
    await React.act(async () => {
      docBtn.click() // seq 2 (enabled evidence doc action resolves)
      await flushMicro()
    })
    assert.equal(openSeq, 2, 'second open request must have incremented openSeq')
    await React.act(async () => {
      openGate.rejectFirstOpen?.(new Error('stale open failure'))
      await flushMicro()
    })
    assert.doesNotMatch(mounted.text(), /stale open failure/, 'stale openSelected rejection must not surface after a newer open')

    // 3. When cases empty out while selectedPath is set, empty state must NOT keep bsim-cases-page--detail.
    rowsMode = 'empty'
    wsItems = [{ workspaceId: 'w2', id: 'w2', path: '/ws-empty', title: 'Empty' }]
    await React.act(async () => {
      wsListeners.forEach((fn) => { fn() })
      await flushMicro()
    })
    assert.doesNotMatch(
      section()?.className ?? '',
      /bsim-cases-page--detail/,
      'Cases empty state must not keep broken split grid class when selectedPath lingered',
    )
  } finally {
    if (dialog) dialog.remove()
    if (mounted) await mounted.unmount()
    resetStore()
    globalThis.fetch = prevFetch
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
  assert.equal(goneCode, 'not-a-run')
  assert.equal(projectionFailureHint(goneCode), 'error.notACase', 'a different failure gets a different hint')
  assert.notEqual(projectionFailureHint(brokenCode), projectionFailureHint(goneCode))

  // The parser text is data, never the hint.
  assert.match(broken.kind === 'error' ? broken.detail : '', /Expected property name/)
  assert.doesNotMatch(projectionFailureHint(brokenCode), /Expected property name/)
})

test('viewer-tabs storage, viewer-lock JSON parsing, and blankWorkspaceMembers degrade safely on faults', async () => {
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('storage blocked') } })
    assert.equal(setTabActiveViewer('s1'), false)
    assert.deepEqual(otherTabActiveSessions(), {})
    assert.deepEqual(
      blankWorkspaceMembers({ list: { getSnapshot() { throw new Error('store corrupt') } } }, {}, { sessionIds: ['s1'] }, '/ws', null, null, false, {}, null),
      { candidates: [], activeSessions: [] },
    )
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => '["sess-loaded", 42]', setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') } },
    })
    vi.resetModules()
    const validLock = await import('../../packages/bizsim-pack/src/client/contract/viewer-lock.ts')
    assert.equal(validLock.isResumedSession('sess-loaded'), true)
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => '{bad', setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') } },
    })
    vi.resetModules()
    const corruptLock = await import('../../packages/bizsim-pack/src/client/contract/viewer-lock.ts')
    corruptLock.markResumedSession('sess-r1', true)
    assert.equal(corruptLock.isResumedSession('sess-r1'), true)
    corruptLock.markResumedSession('sess-r1', false)
    assert.equal(corruptLock.isResumedSession('sess-r1'), false)
  } finally {
    if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage)
    else delete (globalThis as { localStorage?: Storage }).localStorage
  }
})
