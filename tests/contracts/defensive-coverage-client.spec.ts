import assert from 'node:assert/strict'
import { createElement, type ReactElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { test } from 'vitest'
import { CaseProgressDock, DeliverableTurnCard } from '../../packages/bizsim-pack/src/client/ambient/ambient.tsx'
import { chooseProject, createNewCase } from '../../packages/bizsim-pack/src/client/contract/actions.ts'
import { KIND } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { mountEnhancements } from '../../packages/bizsim-pack/src/client/contract/enhancements.tsx'
import {
  DshDisclosureRow,
  DshHoverCard,
  DshHoverCardGroup,
  DshInput,
  DshMenuSurface,
  DshPathLabel,
  DshSegmentedControl,
  DshSegmentedTabs,
  DshTextShimmer,
  DshTooltip,
  dshWriteClipboard,
  openCaseDocument,
  setDshPrimitives,
  usePopoverDismiss,
} from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { resetStore, subscribe } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { useLocaleValue } from '../../packages/bizsim-pack/src/client/contract/settings-sync.ts'
import { cachedStudioVerdicts, useStudio, type StudioViewState } from '../../packages/bizsim-pack/src/client/contract/studio-store.ts'
import type { ClientPluginContext } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import {
  installViewerReuseGuard,
  resolveTargetWorkspace,
  retireWorkspaceViewers,
} from '../../packages/bizsim-pack/src/client/contract/viewer-lock.ts'
import {
  blankWorkspaceMembers,
  isActiveReadonlyHeroViewer,
  isDecisionViewActive,
  otherTabActiveSessions,
  resetDecisionViews,
  retainDecisionView,
  setTabActiveViewer,
  subscribeDecisionView,
} from '../../packages/bizsim-pack/src/client/contract/viewer-tabs.ts'
import { evaluateWhatIf } from '../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { BasisRefChip, PanelSpectrumMatrix } from '../../packages/bizsim-pack/src/client/decision/charts.tsx'
import { processDocument } from '../../packages/bizsim-pack/src/client/process/process.tsx'
import { apply as applyRegistration } from '../../packages/bizsim-pack/src/client/registration.tsx'

function makeCtx(overrides: Partial<ClientPluginContext> = {}): ClientPluginContext {
  return {
    effect: () => () => {},
    locale: { bind: () => (k: string) => k, register: () => () => {} },
    slots: { inject: () => () => {}, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    ...overrides,
  }
}

function isRenderFn(fn: unknown): fn is (props: Record<string, unknown>) => ReactElement {
  return typeof fn === 'function'
}

function mountJsdom(el: ReactElement): { container: HTMLDivElement; unmount: () => void } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  flushSync(() => {
    root.render(el)
  })
  return {
    container,
    unmount: () => {
      flushSync(() => {
        root.unmount()
      })
      container.remove()
    },
  }
}

async function flushEffects(): Promise<void> {
  await Promise.resolve()
  await new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
}

test('client chooseProject, createNewCase, CaseProgressDock retry, and DeliverableTurnCard preview handle host edge cases', async () => {
  await assert.rejects(() => chooseProject(makeCtx()), /directory picker is unavailable/)
  await assert.rejects(
    () => chooseProject(makeCtx({ uiWorkspace: { pickDirectory: async () => '/ws' } })),
    /workspaces\.create is unavailable/,
  )
  assert.equal(
    await chooseProject(makeCtx({
      uiWorkspace: { pickDirectory: async () => null },
      workspaces: { create: async () => ({ id: 'w1' }) },
    })),
    null,
  )
  await assert.rejects(
    () => chooseProject(makeCtx({
      uiWorkspace: { pickDirectory: async () => '/ws' },
      workspaces: { create: async () => ({}) },
    })),
    /workspace id is unavailable/,
  )
  assert.equal(
    await chooseProject(makeCtx({
      uiWorkspace: { pickDirectory: async () => '/ws' },
      workspaces: { create: async () => ({ workspaceId: 'w1' }) },
    })),
    '/ws',
  )

  await assert.rejects(() => createNewCase(makeCtx(), { workspace: '   ' }), /project workspace is required/)

  const prevFetch = globalThis.fetch
  const unmounts: Array<() => void> = []
  try {
    globalThis.fetch = (input: string | URL | Request): Promise<Response> => {
      const href = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const body = href.includes('bizsim/cases/new')
        ? { casePath: '/ws/runs/case-a', run: '/ws/runs/case-a', slug: 'a' }
        : {
          run: { id: 'case-a', path: '/ws/runs/case-a', phase: 'closed' },
          readiness: { state: 'ready' },
          ask: { hitl: { type: 'H0' } },
          final: { exists: true },
        }
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }))
    }

    await assert.rejects(() => createNewCase(makeCtx(), { workspace: '/ws' }), /workspaces\.create is unavailable/)
    await assert.rejects(
      () => createNewCase(makeCtx({ workspaces: { create: async () => ({ id: 'w1' }) } }), { workspace: '/ws' }),
      /sessions\.create is unavailable/,
    )
    await assert.rejects(
      () => createNewCase(makeCtx({
        workspaces: { create: async () => ({ id: 'w1' }) },
        sessions: { create: async () => 's1' },
      }), { workspace: '/ws' }),
      /uiWorkspace\.openSession is unavailable/,
    )

    const unsub = subscribe('session:s-retry', () => {})
    for (let i = 0; i < 6; i += 1) {
      await new Promise((resolve) => {
        setImmediate(resolve)
      })
    }

    let resolveRetry: (() => void) | undefined
    const retryPromise = new Promise<void>((resolve) => {
      resolveRetry = resolve
    })
    let attempts = 0
    const sidebarRight = {
      mounted: { getSnapshot: () => 's-retry', subscribe: () => () => {} },
      openTab() {
        attempts += 1
        if (attempts === 1) throw new Error('not adopted yet')
        resolveRetry?.()
      },
    }
    const dockMount = mountJsdom(createElement(CaseProgressDock, {
      t: (k: string) => k,
      sessionId: 's-retry',
      sidebarRight,
    }))
    unmounts.push(dockMount.unmount)
    await retryPromise
    assert.ok(attempts >= 2, 'CaseProgressDock schedules retry after initial openTab failure')

    const openedFiles: string[] = []
    const cardMount = mountJsdom(createElement(DeliverableTurnCard, {
      t: (k: string) => k,
      sessionId: 's-retry',
      seq: 1,
      openDocument: () => false,
      openFile: (f: string) => openedFiles.push(f),
    }))
    unmounts.push(cardMount.unmount)
    await flushEffects()
    const buttons = [...cardMount.container.querySelectorAll('button')]
    const previewBtn = cardMount.container.querySelector<HTMLButtonElement>('.bsim-turn-card-final')
      ?? buttons.find(btn => (btn.textContent ?? '').includes('ambient.previewFinal'))
      ?? buttons[buttons.length - 1]
    assert.ok(previewBtn, 'DeliverableTurnCard renders preview button')
    previewBtn.click()
    assert.deepEqual(openedFiles, ['/ws/runs/case-a/deliverables/FINAL.md'])
    unsub()
  } finally {
    for (const unmount of unmounts) unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('client defensive branches: dsh-primitives delegation/fallbacks, popover dismiss, clipboard, and useStudio', async () => {
  const prevFetch = globalThis.fetch
  const prevDocDesc = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const unmounts: Array<() => void> = []
  try {
    setDshPrimitives(null)
    let tabVal = ''
    const tabsMount = mountJsdom(createElement(DshSegmentedTabs, {
      items: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }],
      value: 'a',
      onChange: (v: string) => { tabVal = v },
    }))
    unmounts.push(tabsMount.unmount)
    tabsMount.container.querySelectorAll('button')[1]?.click()
    assert.equal(tabVal, 'b')

    let ctrlVal = ''
    const ctrlMount = mountJsdom(createElement(DshSegmentedControl, {
      id: 'ctrl',
      options: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }],
      value: 'x',
      onChange: (v: string) => { ctrlVal = v },
    }))
    unmounts.push(ctrlMount.unmount)
    ctrlMount.container.querySelectorAll('button')[1]?.click()
    assert.equal(ctrlVal, 'y')

    assert.match(renderToStaticMarkup(createElement(DshPathLabel, { path: 'basis/BASIS.md' })), /^<code\b/)
    assert.match(renderToStaticMarkup(createElement(DshInput, { value: 'v', placeholder: 'x' })), /^<input\b/)
    assert.equal(renderToStaticMarkup(createElement(DshTooltip, { children: 'tip' })), 'tip')
    assert.match(renderToStaticMarkup(createElement(DshMenuSurface, { children: 'm' })), /^<div\b/)
    assert.match(renderToStaticMarkup(createElement(DshHoverCardGroup, { children: 'g' })), /^<div\b/)
    assert.match(renderToStaticMarkup(createElement(DshHoverCard, { anchor: 'a', content: null, fallbackTitle: 'ft' })), /^<span\b/)
    assert.match(renderToStaticMarkup(createElement(DshTextShimmer, { active: true, children: 'loading' })), /^<span\b/)
    assert.match(
      renderToStaticMarkup(createElement(DshDisclosureRow, { title: 'More', defaultOpen: false, children: 'body' })),
      /^<details\b/,
    )

    const Stub = (p: Record<string, unknown>): ReactElement => createElement(
      'x-host-stub',
      null,
      typeof p.children === 'string' ? p.children : null,
    )
    let hostCopied = ''
    setDshPrimitives({
      PathLabel: Stub,
      SegmentedTabs: Stub,
      Input: Stub,
      Tooltip: Stub,
      MenuSurface: Stub,
      SegmentedControl: Stub,
      DisclosureRow: Stub,
      HoverCardGroup: Stub,
      HoverCard: Stub,
      TextShimmer: Stub,
      writeClipboard: async (val: string) => {
        hostCopied = val
        return true
      },
    })
    assert.match(renderToStaticMarkup(createElement(DshPathLabel, { path: 'a/b' })), /<x-host-stub/)
    assert.match(
      renderToStaticMarkup(createElement(DshSegmentedTabs, { items: [], value: '', onChange: () => {} })),
      /<x-host-stub/,
    )
    assert.match(renderToStaticMarkup(createElement(DshInput, { value: '' })), /<x-host-stub/)
    assert.match(renderToStaticMarkup(createElement(DshTooltip, { children: 't' })), /<x-host-stub/)
    assert.match(renderToStaticMarkup(createElement(DshMenuSurface, { children: 'm' })), /<x-host-stub/)
    assert.match(
      renderToStaticMarkup(createElement(DshSegmentedControl, { options: [], value: '', onChange: () => {} })),
      /<x-host-stub/,
    )
    assert.match(renderToStaticMarkup(createElement(DshDisclosureRow, { title: 'More', open: true })), /<x-host-stub/)
    assert.match(renderToStaticMarkup(createElement(DshHoverCardGroup, { children: 'g' })), /<x-host-stub/)
    assert.match(
      renderToStaticMarkup(createElement(DshHoverCard, { anchor: 'a', content: 'c', openDelayMs: 50 })),
      /<x-host-stub/,
    )
    assert.match(renderToStaticMarkup(createElement(DshTextShimmer, { active: false, children: 's' })), /<x-host-stub/)
    assert.equal(await dshWriteClipboard('hello-host'), true)
    assert.equal(hostCopied, 'hello-host')

    assert.equal(openCaseDocument(null, 's', '/r', 'a'), false)
    assert.equal(
      openCaseDocument(
        {
          openResource() {
            throw new Error('boom')
          },
        },
        's',
        '/r',
        'a',
      ),
      false,
    )
    let openedAddr = ''
    assert.equal(
      openCaseDocument(
        {
          openResource(addr: string) {
            openedAddr = addr
          },
        },
        's1',
        '/r/',
        '/basis/BASIS.md',
      ),
      true,
    )
    assert.match(openedAddr, /^dsh-resource:\/\/file\/session\/s1\//)

    let closed = 0
    let focused = 0
    const containerRef: { current: HTMLDivElement | null } = { current: null }
    const triggerRef: { current: HTMLButtonElement | null } = { current: null }
    function PopTest(p: { open: boolean }): ReactElement {
      usePopoverDismiss(p.open, () => { closed += 1 }, containerRef, triggerRef)
      return createElement(
        'div',
        null,
        createElement('div', {
          ref: (el: HTMLDivElement | null) => {
            containerRef.current = el
          },
        }),
        createElement('button', {
          type: 'button',
          ref: (el: HTMLButtonElement | null) => {
            triggerRef.current = el
            if (el) el.focus = () => { focused += 1 }
          },
        }),
      )
    }
    const outsideNode = document.createElement('div')
    document.body.appendChild(outsideNode)
    const popMount = mountJsdom(createElement(PopTest, { open: true }))
    unmounts.push(() => {
      popMount.unmount()
      outsideNode.remove()
    })
    await flushEffects()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    containerRef.current?.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    outsideNode.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    assert.equal(closed, 2)
    assert.equal(focused, 1)

    resetStore()
    let studioState: StudioViewState | null = null
    const readStudio = (): StudioViewState | null => studioState
    function StudioHost(p: { k: string }): null {
      studioState = useStudio(p.k)
      return null
    }
    const emptyStudioMount = mountJsdom(createElement(StudioHost, { k: '' }))
    unmounts.push(emptyStudioMount.unmount)
    await flushEffects()
    assert.equal(readStudio()?.error, 'no-workspace')
    assert.equal(cachedStudioVerdicts(''), null)

    let studioCalls = 0
    globalThis.fetch = (): Promise<Response> => {
      studioCalls += 1
      if (studioCalls === 1) {
        return Promise.resolve(new Response(JSON.stringify({}), { status: 500, headers: { 'content-type': 'application/json' } }))
      }
      return Promise.resolve(new Response(
        JSON.stringify({ basis: { items: [], counts: { total: 0 } }, verdicts: [{ id: 'V1' }] }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
    }
    const caseStudioMount = mountJsdom(createElement(StudioHost, { k: 'run:/ws/runs/case-a' }))
    unmounts.push(caseStudioMount.unmount)
    await flushEffects()
    assert.match(String(readStudio()?.error), /500/)
    window.dispatchEvent(new Event('focus'))
    await flushEffects()
    assert.deepEqual(cachedStudioVerdicts('run:/ws/runs/case-a'), [{ id: 'V1' }])

    const regSlots: Array<{ opts: Record<string, unknown>; comp: (props: Record<string, unknown>) => ReactElement }> = []
    const openedResources: Array<{ addr: string; opts?: unknown }> = []
    const mutableSidebarRight: {
      mounted: { getSnapshot: () => null; subscribe: () => () => void }
      openTab: () => void
      openResource?: ((addr: string, opts?: Record<string, unknown>) => void) | undefined
    } = {
      mounted: { getSnapshot: () => null, subscribe: () => () => {} },
      openTab: () => {},
      openResource: (addr: string, opts?: Record<string, unknown>) => openedResources.push({ addr, opts }),
    }
    const regCtx: ClientPluginContext = {
      effect: (fn: () => void) => {
        fn()
        return () => {}
      },
      get: () => undefined,
      locale: {
        bind: () => (k: string) => k,
        register: () => () => {},
        getLocale: () => {
          throw new Error('locale unavailable')
        },
        subscribe: () => {
          throw new Error('subscribe unavailable')
        },
      },
      sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      sidebarRight: mutableSidebarRight,
      sidebarRightTabs: { register: () => () => {} },
      slots: {
        inject: (_n: string, cb: () => void) => {
          cb()
          return () => {}
        },
        register: (opts: Record<string, unknown>, comp: unknown) => {
          if (isRenderFn(comp)) regSlots.push({ opts, comp })
          return () => {}
        },
      },
    }
    applyRegistration(regCtx)
    const cockpitSlot = regSlots.find(s => s.opts.name === 'sidebar.right.pane.tab')
    assert.ok(cockpitSlot, 'cockpit slot registered')
    const tabEl = cockpitSlot.comp({ sessionId: 's1' })
    const tabProps = tabEl.props as {
      locale: () => string
      localeSubscribe: (cb: () => void) => () => void
      openResource: (addr: string) => boolean
    }
    assert.equal(tabProps.locale(), 'zh')
    assert.equal(typeof tabProps.localeSubscribe(() => {}), 'function')
    assert.equal(tabProps.openResource('dsh-resource://file/a'), true)
    assert.equal(openedResources.length, 1)
    mutableSidebarRight.openResource = undefined
    assert.equal(tabProps.openResource('dsh-resource://file/b'), false)

    for (const unmount of unmounts.splice(0)) unmount()
    setDshPrimitives({
      writeClipboard: () => Promise.reject(new Error('denied')),
    })
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: undefined,
    })
    assert.equal(await dshWriteClipboard('fallback'), false)
  } finally {
    if (prevDocDesc) Object.defineProperty(globalThis, 'document', prevDocDesc)
    for (const unmount of unmounts) unmount()
    setDshPrimitives(null)
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('viewer-tabs storage and blankWorkspaceMembers degrade safely under restricted localStorage or throwing snapshots', () => {
  const prevStorage = globalThis.localStorage
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage blocked')
      },
    })
    assert.equal(setTabActiveViewer('s1'), false)
    assert.deepEqual(otherTabActiveSessions(), {})
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: prevStorage,
    })
  }
  assert.deepEqual(
    blankWorkspaceMembers(
      {
        list: {
          getSnapshot() {
            throw new Error('store corrupt')
          },
        },
      },
      {},
      { sessionIds: ['s1'] },
      '/ws',
      null,
      null,
      false,
      {},
      null,
    ),
    { candidates: [], activeSessions: [] },
  )
})

test('viewer-tabs readonly hero detection and per-session decision view refcounting cover summary and decrement paths', () => {
  resetDecisionViews()

  assert.equal(isActiveReadonlyHeroViewer({ sessionId: 's-view' }, id => id === 's-view'), true)
  assert.equal(
    isActiveReadonlyHeroViewer({
      sessionId: 's-ro',
      sessions: {
        list: {
          getSnapshot: () => ({
            ids: ['s-ro'],
            byId: {
              's-ro': { blank: true, cwd: '/ws', projections: { values: { workingDirectory: '/ws/runs/case-1' } } },
            },
          }),
        },
      },
    }, () => false),
    true,
  )
  assert.equal(
    isActiveReadonlyHeroViewer({
      sessions: {
        list: {
          getSnapshot: () => ({
            ids: ['s-main'],
            byId: {
              's-main': {
                id: 's-main',
                blank: true,
                retainedBy: { mainView: 1 },
                cwd: '/ws',
                projectionValues: { workingDirectory: '/ws/runs/case-2' },
              },
            },
          }),
        },
      },
    }, () => false),
    true,
  )

  const transitions: boolean[] = []
  const unsub = subscribeDecisionView('s-a', active => transitions.push(active))
  const release1 = retainDecisionView('s-a')
  const release2 = retainDecisionView('s-a')
  assert.equal(isDecisionViewActive('s-a'), true)
  release1()
  assert.equal(isDecisionViewActive('s-a'), true)
  release2()
  assert.equal(isDecisionViewActive('s-a'), false)
  assert.deepEqual(transitions, [true, false])
  unsub()
  resetDecisionViews()
})

test('processDocument renders unavailable localized subagent entry without calling openResource', () => {
  const opened: Array<{ address: string; opts?: unknown }> = []
  const t = (key: string): string => key
  const { container, unmount } = mountJsdom(createElement(processDocument, {
    t,
    p: {
      run: { id: 'case-sub', path: '/tmp/run', phase: 'reviewed' },
      readiness: { state: 'ready', completeness: 'complete' },
      brief: {},
      ask: null,
      errors: [],
      missing: [],
    },
    d: {
      phases: [
        { id: 'closed', state: 'pending', summary: { key: 'closedPending' } },
      ],
      gates: [],
      checks: { total: 0, shown: 0, rows: [] },
      verdicts: [],
      subagents: [{ sessionId: 'session-missing-sub-1', mode: 'one-shot', role: 'validator', available: false }],
    },
    cwd: '/tmp/run',
    sessionId: 'session-lead-unclosed',
    openResource: (address: string, opts?: { preferNewPane?: boolean | undefined }) => {
      opened.push({ address, opts })
      return true
    },
  }))
  try {
    const btn = [...container.querySelectorAll('button')].find(el => (el.textContent ?? '').includes('validator'))
    assert.ok(btn, 'missing subagent renders disabled button entry')
    assert.equal(btn.disabled, true, 'missing subagent entry is disabled so blank pane never opens')
    assert.match(btn.textContent ?? '', /process\.subagentUnavailable/, 'missing subagent surfaces localized unavailable hint')
    btn.click()
    assert.equal(opened.length, 0, 'missing subagent entry must never call openResource')
  } finally {
    unmount()
  }
})

test('PanelSpectrumMatrix and processDocument avoid 0..1 /5 distortion on legacy 0.6 confidence', () => {
  const t = (k: string): string => k
  const matrixTxt = renderToStaticMarkup(createElement(PanelSpectrumMatrix, {
    t,
    verdicts: [
      { lens: 'cfo', verdict: 'conditional', bucket: 'conditional', confidence: 0.6 },
      { lens: 'ops', verdict: 'support', bucket: 'support', confidence: 4 },
    ],
  }))
  assert.doesNotMatch(matrixTxt, /0\.6\s*\/\s*5/, 'PanelSpectrumMatrix must not format 0.6 as 0.6/5')
  assert.match(matrixTxt, /60%/, 'legacy 0.6 formats cleanly as 60%')
  assert.match(matrixTxt, /4\/5/, 'canonical 1..5 confidence renders as 4/5')
  const procTxt = renderToStaticMarkup(createElement(processDocument, {
    t,
    p: { brief: {} },
    d: {
      phases: [],
      gates: [],
      checks: { total: 0, shown: 0, rows: [] },
      verdicts: [
        { lens: 'cfo', verdict: 'conditional', confidence: 0.6 },
        { lens: 'ops', verdict: 'support', confidence: 4 },
      ],
    },
  }))
  assert.doesNotMatch(procTxt, /0\.6\s*\/\s*5/, 'processDocument must not format 0.6 as 0.6 / 5')
  assert.match(procTxt, /60%/)
  assert.match(procTxt, /4\s*\/\s*5/)
})

test('settings-sync, viewer-lock, what-if-calc, and charts edge branches keep baseline coverage within caps', async () => {
  const listeners: Array<() => void> = []
  let activeLocaleVal = ''
  function LocaleProbe(): null {
    activeLocaleVal = useLocaleValue(
      () => {
        throw new Error('boom')
      },
      (cb: () => void) => {
        listeners.push(cb)
        return () => {}
      },
    )
    return null
  }
  const localeMount = mountJsdom(createElement(LocaleProbe))
  try {
    await flushEffects()
    assert.equal(activeLocaleVal, 'zh')
    listeners.forEach((fn) => { fn() })
    await flushEffects()
    assert.equal(activeLocaleVal, 'zh')
  } finally {
    localeMount.unmount()
  }

  setTabActiveViewer('')
  const mainViewCtx = makeCtx({
    workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-main', path: '/ws' }] }) } },
    sessions: {
      list: {
        getSnapshot: () => ({
          byId: {
            's-mv': { cwd: '/ws/sub', retainedBy: { mainView: 1 } },
          },
        }),
      },
    },
  })
  assert.equal(resolveTargetWorkspace(mainViewCtx, undefined).workspace?.workspaceId, 'ws-main')

  const prevFetch = globalThis.fetch
  try {
    const retireCtx = makeCtx({
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-1', path: '/ws', sessionIds: ['s-v'] }] }) } },
      sessions: {
        list: {
          getSnapshot: () => ({
            byId: {
              's-v': { blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-1' } },
            },
          }),
        },
      },
    })
    globalThis.fetch = (): Promise<Response> => Promise.reject(new Error('net down'))
    await retireWorkspaceViewers(retireCtx, 'ws-1')
    globalThis.fetch = (): Promise<Response> => Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.reject(new Error('bad json')),
    } as Response)
    await retireWorkspaceViewers(retireCtx, 'ws-1')
  } finally {
    globalThis.fetch = prevFetch
  }

  const protoWs: NonNullable<ClientPluginContext['uiWorkspace']> = {}
  Reflect.setPrototypeOf(protoWs, { openWorkspace: () => Promise.resolve('s-new') })
  const effectCleanups: Array<() => void> = []
  const disposeProtoGuard = installViewerReuseGuard(makeCtx({
    inject: (_deps: readonly string[], fn: (scope: ClientPluginContext) => void) => {
      fn(makeCtx({
        uiWorkspace: protoWs,
        effect: (cb) => {
          const cleanup = cb()
          if (typeof cleanup === 'function') effectCleanups.push(cleanup)
        },
      }))
    },
  }))
  for (const fn of effectCleanups) fn()
  disposeProtoGuard()

  assert.deepEqual(
    evaluateWhatIf({
      model: {
        numericBasis: { 'B-1': 10 },
        derived: [{ metric_id: 'M1', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-1', arpu: 'B-MISSING' } }],
      },
    }),
    [],
  )

  const t = (k: string): string => k
  const chipMarkup = [
    renderToStaticMarkup(createElement(BasisRefChip, {
      t,
      refId: 'B-COND',
      basisMap: { 'B-COND': { id: 'B-COND', status: 'conditional', label: 'Cond' } },
    })),
    renderToStaticMarkup(createElement(BasisRefChip, {
      t,
      refId: 'B-MISS',
      basisMap: { 'B-MISS': { id: 'B-MISS', status: 'missing', label: 'Miss' } },
    })),
    renderToStaticMarkup(createElement(BasisRefChip, {
      t,
      refId: 'B-UNK',
      basisMap: { 'B-UNK': { id: 'B-UNK', status: 'unknown', label: 'Unk' } },
    })),
  ].join('')
  assert.match(chipMarkup, /B-COND/)
  assert.match(chipMarkup, /B-MISS/)
  assert.match(chipMarkup, /B-UNK/)
  const panelOther = renderToStaticMarkup(createElement(PanelSpectrumMatrix, {
    t,
    verdicts: [{ lens: 'ops', verdict: 'conditional', bucket: 'other', confidence: 3 }],
  }))
  assert.match(panelOther, /ops/)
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
      if (!(this instanceof StrictSidebarRight)) {
        throw new TypeError("Cannot read properties of undefined (reading 'isTargetCurrent')")
      }
      this.calls.push({ kind, target })
    }
  }
  const sidebarRight = new StrictSidebarRight()
  type ShortcutSpec = { resolve?: (input?: { target?: unknown }) => { status?: string; run?: () => void } }
  let registeredShortcut: ShortcutSpec | null = null
  const shortcutsStub = {
    register: (spec: ShortcutSpec) => {
      registeredShortcut = spec
      return () => {}
    },
  }
  mountEnhancements(
    makeCtx({
      sidebarRight,
      inject: (deps: readonly string[], fn: (scope: ClientPluginContext) => void) => {
        if (!deps.includes('shortcuts')) return
        fn(makeCtx({
          sidebarRight,
          get: (name: string) => (name === 'shortcuts' ? shortcutsStub : null),
          effect: (cb) => { cb() },
        }))
      },
    }),
    (k: string) => k,
  )
  const shortcut = registeredShortcut as {
    resolve?: (input?: { target?: unknown }) => { status?: string; run?: () => void }
  } | null
  assert.ok(shortcut?.resolve, 'bizsim.cockpit.open shortcut should register')
  const outcome = shortcut.resolve({ target: 'ws-1' })
  assert.equal(outcome.status, 'handled')
  assert.doesNotThrow(() => { outcome.run?.() })
  assert.deepEqual(sidebarRight.calls, [{ kind: KIND, target: { id: 'ws-1' } }])
})
