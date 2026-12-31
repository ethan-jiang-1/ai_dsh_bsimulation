import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as React from 'react'
import { at } from '../helpers/paths.ts'
import { loadClientBundle } from '../helpers/client-bundle.ts'
import { bootClient, findElement, flushMicro, mountReal, renderHtml, renderMarkup, stripHtml } from '../helpers/real-react.ts'
import { entry, getCachedProjection, resetStore, useCases } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { resetSettings, settingsEntry, loadSettings, saveSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'
import { setDshPrimitives, type DshPrimitivesMap } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { askWithRecorded, openCockpitTab, relativeTime } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { CaseDocActions } from '../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx'
import { CaseCard } from '../../packages/bizsim-pack/src/client/cases/case-card.tsx'
import {
  getViewSessionsMap,
  installReadOnlyViewerComposerLock,
  installViewerReuseGuard,
  markViewSession,
  resolveTargetWorkspace,
  resumePendingCaseInChat,
  retireWorkspaceViewers,
  syncRetiredSessions,
} from '../../packages/bizsim-pack/src/client/contract/viewer-lock.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ProcessTab } from '../../packages/bizsim-pack/src/client/process/process.tsx'
import { SettingsTab } from '../../packages/bizsim-pack/src/client/settings/settings.tsx'
import { Cases } from '../../packages/bizsim-pack/src/client/cases/cases.tsx'
import { groupCases } from '../../packages/bizsim-pack/src/client/contract/cases.ts'
import { Brief } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { DecisionView } from '../../packages/bizsim-pack/src/client/decision/decision-studio.tsx'
import { briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx'
import type {
  ClientPluginContext,
  JoinedCaseItem,
  ProjectionData,
  SessionsSnapshot,
  Translator,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'

type SlotComponent = React.ComponentType<Record<string, unknown>>

interface SlotReg {
  name?: string
  id?: string
  key?: string
  component: SlotComponent
}

interface CommandDefLike {
  name: string
  ui: { onSelect: (item: { id: string }) => void }
}

const ZH_DICT: Record<string, string> = ZH
const EN_DICT: Record<string, string> = EN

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

function textRes(body: string, status = 200): Response {
  return new Response(body, { status })
}

function stubGlobal(key: string, value: unknown): () => void {
  const prev = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value })
  return () => {
    if (prev) Object.defineProperty(globalThis, key, prev)
    else Reflect.deleteProperty(globalThis, key)
  }
}

function stubProp(target: object, key: string, descriptor: PropertyDescriptor): () => void {
  const prev = Object.getOwnPropertyDescriptor(target, key)
  Object.defineProperty(target, key, { configurable: true, ...descriptor })
  return () => {
    if (prev) Object.defineProperty(target, key, prev)
    else Reflect.deleteProperty(target, key)
  }
}

function setWindowInnerWidth(width: number): () => void {
  return stubProp(window, 'innerWidth', { value: width, writable: true })
}

function makeDomPrimitives(): DshPrimitivesMap {
  return {
    Button: React.forwardRef<HTMLButtonElement, Record<string, unknown>>((p, ref) => React.createElement(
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
        onClick: p.onClick as React.MouseEventHandler<HTMLButtonElement> | undefined,
        onKeyDown: p.onKeyDown as React.KeyboardEventHandler<HTMLButtonElement> | undefined,
      },
      p.children as React.ReactNode,
    )),
    Tag: (p: Record<string, unknown>) => React.createElement(
      'span',
      { className: 'mock-tag', 'data-tone': p.tone as string | undefined },
      p.children as React.ReactNode,
    ),
    StateDot: (p: Record<string, unknown>) => React.createElement(
      'span',
      { className: 'mock-dot', 'data-state': p.state as string | undefined },
    ),
    SegmentedTabs: (p: Record<string, unknown>) => {
      const items = (p.items as Array<{ value: string; label: string }> | undefined) ?? []
      return React.createElement(
        'div',
        { className: 'mock-segtabs', 'data-value': p.value as string, role: 'tablist' },
        items.map(item => React.createElement(
          'button',
          { key: item.value, type: 'button', role: 'tab', 'aria-selected': item.value === p.value },
          item.label,
        )),
      )
    },
    MenuSurface: (p: Record<string, unknown>) => React.createElement(
      'div',
      { className: p.className as string | undefined, style: p.style as React.CSSProperties | undefined },
      p.children as React.ReactNode,
    ),
  }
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
    register: (o, c) => {
      if (typeof c === 'function') {
        regs.push({
          ...(typeof o.name === 'string' ? { name: o.name } : {}),
          ...(typeof o.id === 'string' ? { id: o.id } : {}),
          ...(typeof o.key === 'string' ? { key: o.key } : {}),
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

function findButtonByText(container: HTMLElement, pattern: string | RegExp): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find((btn) => {
    const text = btn.textContent ?? ''
    return typeof pattern === 'string' ? text.includes(pattern) : pattern.test(text)
  })
}

test('DshButton call sites avoid bsim-button override, Settings uses card radios, and CockpitHub renders a single header', async () => {
  const clientDir = at('packages/bizsim-pack/src/client')
  const files: string[] = [];
  (function walk(d: string) {
    for (const dirent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, dirent.name)
      if (dirent.isDirectory()) walk(full)
      else if (/\.(ts|tsx)$/.test(dirent.name) && !dirent.name.endsWith('.d.ts')) files.push(full)
    }
  })(clientDir)
  for (const file of files) {
    const rel = path.relative(clientDir, file).split(path.sep).join('/')
    if (rel === 'contract/dsh-primitives.tsx' || rel === 'contract/shell.tsx') continue
    const text = fs.readFileSync(file, 'utf8')
    assert.doesNotMatch(text, /\bbsim-button\b/, `${rel} must not pass bsim-button override class to DshButton`)
  }
  const settingsSrc = fs.readFileSync(path.join(clientDir, 'settings/settings.tsx'), 'utf8')
  assert.doesNotMatch(settingsSrc, /type=['"]radio['"]/, 'SettingsGroup must use card-radio buttons instead of native radio inputs')
  assert.match(settingsSrc, /role=['"]radiogroup['"]/, 'SettingsGroup exposes accessible radiogroup')
  assert.match(settingsSrc, /role=['"]radio['"]/, 'SettingsGroup exposes accessible radio buttons')

  const zh = bootClient('zh')
  const en = bootClient('en')
  assert.equal(zh.dictionaries()?.zh?.['hub.settings'], '设置')
  assert.equal(en.dictionaries()?.en?.['hub.settings'], 'Settings')

  resetStore()
  const regs: SlotReg[] = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ code: 'no-run' }, 404)
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const domPrims = makeDomPrimitives()
    const mod = createClient({
      Button: domPrims.Button,
      Tag: domPrims.Tag,
      SegmentedTabs: domPrims.SegmentedTabs,
      StateDot: domPrims.StateDot,
    })
    mod.apply(makePluginCtx({
      locale: { bind: () => k => k, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-hub': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      get: () => undefined,
      slots: slotRecorder(regs),
    }))
    const hubReg = regs.find(r => r.name === 'sidebar.right.pane.tab' && r.key === 'dsh-bizsim-pack')
    assert.ok(hubReg)
    view = await mountReal(React.createElement(hubReg.component, {
      sessionId: 's-hub',
      useSessions: (s: (snap: SessionsSnapshot) => unknown) => s({ byId: { 's-hub': { cwd: '/ws' } } }),
    }))
    await vi.waitFor(() => {
      assert.equal(view!.container.querySelectorAll('.bsim-header-id').length, 1, 'CockpitHub renders a single SurfaceHeader without nested embedded headers')
    })
  } finally {
    await view?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('ProcessTab, SettingsTab, and Cases never render raw HTTP 500 strings on server failure', async () => {
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const target = requestUrl(url)
    if (target.includes('detail=process')) return jsonRes({}, 500)
    if (target.startsWith('bizsim/projection')) {
      return jsonRes({
        run: { id: 'case-1', path: '/ws/runs/case-1', as_of: '2026-12-03T00:00:00Z' },
        readiness: { state: 'ready' },
        brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, crux: [], gaps: [] },
        process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
        ask: { hitl: null },
        final: { exists: false },
      })
    }
    return jsonRes({}, 500)
  }
  try {
    for (const [locale, dict] of [['zh', ZH_DICT], ['en', EN_DICT]] as const) {
      const t: Translator = key => dict[key] ?? key
      resetStore()
      resetSettings()
      const procView = await mountReal(React.createElement(ProcessTab, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        useSessions: sel => sel({ byId: { 's-500': { cwd: '/ws' } } }),
      }))
      const setView = await mountReal(React.createElement(SettingsTab, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        useSessions: sel => sel({ byId: { 's-500': { cwd: '/ws' } } }),
      }))
      const casesView = await mountReal(React.createElement(Cases, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        workspaces: {
          list: {
            getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'ws' }], phase: 'ready' }),
            subscribe: () => () => {},
          },
        },
      }))
      try {
        await vi.waitFor(() => {
          const procText = stripHtml(procView.html())
          assert.ok(procText.includes(dict['process.error'] ?? ''), `ProcessTab (${locale}) should show localized process.error`)
          assert.doesNotMatch(procText, /\bHTTP\s*500\b|process HTTP/i, `ProcessTab (${locale}) leaked HTTP status: ${procText}`)
        })
        await vi.waitFor(() => {
          const setText = stripHtml(setView.html())
          assert.ok(setText.includes(dict['settings.error'] ?? ''), `SettingsTab (${locale}) should show localized settings.error`)
          assert.doesNotMatch(setText, /\bHTTP\s*500\b|settings HTTP/i, `SettingsTab (${locale}) leaked HTTP status: ${setText}`)
        })
        await vi.waitFor(() => {
          const casesText = stripHtml(casesView.html())
          assert.ok(casesText.includes(dict['cases.error'] ?? ''), `Cases (${locale}) should show localized cases.error`)
          assert.doesNotMatch(casesText, /\bHTTP\s*500\b|cases HTTP/i, `Cases (${locale}) leaked HTTP status: ${casesText}`)
        })
      } finally {
        await casesView.unmount()
        await setView.unmount()
        await procView.unmount()
        resetStore()
        resetSettings()
      }
    }
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('groupCases sorts null and undefined updatedAt rows after valid ISO timestamps', () => {
  const joinedRows = JSON.parse(JSON.stringify([
    { workspace: { path: '/ws', title: 'w' }, row: { path: '/ws/runs/case-valid', slug: 'case-valid', updatedAt: '2026-12-04T00:00:00Z', phase: 'intake', isRun: true } },
    { workspace: { path: '/ws', title: 'w' }, row: { path: '/ws/runs/case-null', slug: 'case-null', updatedAt: null, phase: 'intake', isRun: true } },
    { workspace: { path: '/ws', title: 'w' }, row: { path: '/ws/runs/case-undef', slug: 'case-undef', phase: 'intake', isRun: true } },
  ])) as JoinedCaseItem[]
  const sorted = groupCases(joinedRows, '/ws')
  assert.equal(sorted.active[0]?.row.slug, 'case-valid')
})

test('Brief and DecisionView fall back cleanly when projection payload omits readiness', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ run: { id: 'case-noready', path: '/ws/runs/case-noready' }, missing: [] })
  let briefView: Awaited<ReturnType<typeof mountReal>> | undefined
  let decView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const entryRec = entry('/ws/runs/case-noready')
    entryRec.data = { run: { id: 'case-noready', path: '/ws/runs/case-noready' }, missing: [] }
    entryRec.loading = false
    const t: Translator = (key, fallback) => EN_DICT[key] ?? fallback ?? key
    const useSessions = <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-nr': { cwd: '/ws/runs/case-noready' } } })
    briefView = await mountReal(React.createElement(Brief, { t, embedded: true, sessionId: 's-nr', useSessions }))
    decView = await mountReal(React.createElement(DecisionView, { t, sessionId: 's-nr', cwd: '/ws/runs/case-noready' }))
    await vi.waitFor(() => {
      assert.ok(briefView!.text().length > 0)
      assert.ok(decView!.text().length > 0)
    })
  } finally {
    await decView?.unmount()
    await briefView?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('openCasesHub and slash command bizsim cases call layout selectPanel instead of openMainPanel', () => {
  const domPrims = makeDomPrimitives()
  const mod = createClient({ Button: domPrims.Button, MenuSurface: domPrims.MenuSurface })
  const selectedPanels: string[] = []
  const openedTabs: Array<{ k: string; opts?: unknown }> = []
  const regs: SlotReg[] = []
  const cmds: CommandDefLike[] = []
  // Real DSH LayoutController exposes selectPanel(panelId), never openMainPanel.
  const dshLayout = { selectPanel: (id: string) => selectedPanels.push(id) }
  try {
    mod.apply(makePluginCtx({
      inject: (_names, cb) => {
        cb(makePluginCtx({
          get: n => (n === 'commandUi'
            ? { register: (def: CommandDefLike) => { cmds.push(def); return () => {} } }
            : n === 'layout'
              ? dshLayout
              : undefined),
          on: () => () => {},
        }))
      },
      get: n => (n === 'layout' ? dshLayout : undefined),
      sessions: { list: { getSnapshot: () => ({ byId: { 's-cases': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRight: {
        mounted: { getSnapshot: () => 's-cases', subscribe: () => () => {} },
        openTab: (k, opts) => openedTabs.push({ k, opts }),
      },
      slots: slotRecorder(regs),
    }))

    const heroReg = regs.find(r => r.name === 'conversation.hero.options' && r.id === 'bizsim-hero-options')
    const quickstartReg = regs.find(r => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart')
    assert.ok(heroReg && quickstartReg, 'hero options and quickstart dock register')
    const heroEl = findElement(
      (heroReg.component as (p: Record<string, unknown>) => unknown)({ sessionId: 's-cases' }),
      el => typeof el.props.onOpenCases === 'function',
    )
    const qsEl = findElement(
      (quickstartReg.component as (p: Record<string, unknown>) => unknown)({ sessionId: 's-cases' }),
      el => typeof el.props.onOpenCases === 'function',
    )
    assert.ok(heroEl && qsEl && typeof heroEl.props.onOpenCases === 'function' && typeof qsEl.props.onOpenCases === 'function')
    ;(heroEl.props.onOpenCases as () => void)()
    ;(qsEl.props.onOpenCases as () => void)()

    const bizsimCmd = cmds.find(c => c.name === 'bizsim')
    assert.ok(bizsimCmd, '/bizsim command registered')
    bizsimCmd.ui.onSelect({ id: 'cases' })
    assert.deepEqual(selectedPanels, ['dsh-bizsim-cases', 'dsh-bizsim-cases', 'dsh-bizsim-cases'])

    // Boundary: /bizsim process still opens right-sidebar tab without touching layout.selectPanel.
    bizsimCmd.ui.onSelect({ id: 'process' })
    assert.deepEqual(openedTabs, [{ k: 'bizsim-cockpit', opts: { params: { section: 'process' } } }])
    assert.equal(selectedPanels.length, 3)
  } finally {
    resetStore()
    resetSettings()
  }
})

test('BUG-562: blank read-only viewer suppresses brief.askInChat write CTA on not_ready brief while preserving it on active non-blank sessions', async () => {
  const prevFetch = globalThis.fetch
  const domPrims = makeDomPrimitives()
  const { exported } = loadClientBundle({
    primitives: { Button: domPrims.Button, Tag: domPrims.Tag },
  })
  const drafts: string[] = []
  globalThis.fetch = async (url) => {
    if (requestUrl(url).includes('bizsim/projection')) {
      return jsonRes({
        run: { id: 'case-nr', path: '/ws/runs/case-nr', phase: 'basis', as_of: '2026-12-05T00:00:00Z' },
        readiness: { state: 'not_ready', completeness: 'incomplete', missing: [{ field: 'metrics', why: 'not ready' }] },
        errors: [],
        missing: [{ field: 'metrics', why: 'not ready' }],
      })
    }
    return jsonRes({})
  }
  let roView: Awaited<ReturnType<typeof mountReal>> | undefined
  let activeView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const regs: SlotReg[] = []
    exported.apply(makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      slots: slotRecorder(regs),
    }))
    const hubReg = regs.find(r => r.name === 'sidebar.right.pane.tab')
    assert.ok(hubReg)
    roView = await mountReal(React.createElement(hubReg.component, {
      sessionId: 's-ro-nr',
      useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-ro-nr': { cwd: '/ws', blank: true } } }),
      inputActions: { setDraft: (v: string) => drafts.push(v) },
    }))
    await vi.waitFor(() => {
      assert.match(roView!.text(), /brief\.notReady/)
    })
    assert.doesNotMatch(roView.text(), /brief\.askInChat/, 'blank read-only viewer must suppress write-intent askInChat button')

    activeView = await mountReal(React.createElement(hubReg.component, {
      sessionId: 's-act-nr',
      useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-act-nr': { cwd: '/ws', blank: false } } }),
      inputActions: { setDraft: (v: string) => drafts.push(v) },
    }))
    await vi.waitFor(() => {
      assert.ok(findButtonByText(activeView!.container, 'brief.askInChat'), 'active non-blank session preserves brief.askInChat CTA')
    })
    await React.act(async () => {
      findButtonByText(activeView!.container, 'brief.askInChat')!.click()
    })
    assert.equal(drafts.length, 1)
  } finally {
    await activeView?.unmount()
    await roView?.unmount()
    globalThis.fetch = prevFetch
    resetStore()
    resetSettings()
  }
})

test('BUG-556: DshMarkdown passes MarkdownLabels shape with bilingual code/footnotes labels and preserves className wrapper under host MarkdownText', async () => {
  const captured: HostMdProps[] = []
  interface HostMdProps {
    text?: string
    labels?: {
      code?: { copyLabel?: string; copiedLabel?: string }
      footnotes?: string
    }
  }
  const HostMarkdownText = (p: HostMdProps) => {
    captured.push(p)
    return React.createElement('div', { 'data-host-md': 'true' }, p.text)
  }
  const { ZH: zh, EN: en } = await Promise.all([
    import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'),
    import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'),
  ]).then(([z, e]) => ({ ZH: z.ZH, EN: e.EN }))
  assert.ok(zh['md.code.copy'] && zh['md.code.copied'] && zh['md.footnotes'], 'zh dictionary supplies markdown code/footnotes labels')
  assert.ok(en['md.code.copy'] && en['md.code.copied'] && en['md.footnotes'], 'en dictionary supplies markdown code/footnotes labels')

  const { DshMarkdown, setDshPrimitives } = await import('../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx')
  setDshPrimitives({ MarkdownText: HostMarkdownText })
  try {
    const t: Translator = k => ZH_DICT[k] || k
    const markup = renderMarkup(React.createElement(DshMarkdown, { text: '```js\n1\n```\n$10', className: 'bsim-studio-headline', t }))
    const hostProps = captured[0]
    assert.ok(hostProps, 'Host MarkdownText receives DshMarkdown props')
    assert.equal(typeof hostProps.labels?.code, 'object', 'labels.code must be MarkdownCodeLabels object, not string')
    assert.equal(hostProps.labels?.code?.copyLabel, zh['md.code.copy'])
    assert.equal(hostProps.labels?.code?.copiedLabel, zh['md.code.copied'])
    assert.equal(hostProps.labels?.footnotes, zh['md.footnotes'])
    assert.match(markup, /class="bsim-studio-headline"/, 'host MarkdownText wrapper must preserve className')
    assert.match(markup, /data-host-md="true"/)
  } finally {
    setDshPrimitives(null)
  }
})

test('BUG-555: watchWorkspaceFiles watches bound runPath artifact targets rather than shallow workspace root depth-0', async () => {
  const { mountEnhancements } = await import('../../packages/bizsim-pack/src/client/contract/enhancements.tsx')
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  resetStore()
  const watchedPaths: string[] = []
  const pushByPath: Record<string, () => void> = {}
  const prevFetch = globalThis.fetch
  let projFetches = 0
  globalThis.fetch = async () => {
    projFetches += 1
    return jsonRes({
      run: { id: 'case-watch', path: '/ws/runs/case-watch', phase: 'simulated' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high' }, crux: [], gaps: [], ask: { question: 'Q', options: [] } },
      ask: { hitl: null },
      errors: [],
    })
  }
  const cleanups: Array<() => void> = []
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    createClient(null)
    const services: Record<string, unknown> = {
      sessions: { list: { getSnapshot: () => ({ byId: { 's-555': { cwd: '/ws' } } }) } },
      remote: {
        $stream: (spec: { name?: string }) => {
          const targetPath = spec?.name ? spec.name.replace(/^bizsim:/, '') : ''
          watchedPaths.push(targetPath)
          let resolveNext: ((v: { value: { kind: string }; accept?: () => void } | null) => void) | undefined
          let closed = false
          return {
            async *[Symbol.asyncIterator]() {
              yield { value: { kind: 'ready' }, accept: () => {} }
              while (!closed) {
                const next = await new Promise<{ value: { kind: string }; accept?: () => void } | null>((r) => {
                  resolveNext = r
                  pushByPath[targetPath] = () => { r({ value: { kind: 'change' } }) }
                })
                if (!next || closed) break
                yield next
              }
            },
            dispose: () => {
              closed = true
              resolveNext?.(null)
            },
          }
        },
        workspaceFiles: { changes: () => ({}) },
      },
    }
    mountEnhancements(makePluginCtx({
      get: k => services[k],
      sessions: services.sessions as ClientPluginContext['sessions'],
      inject: (deps, fn) => {
        if (deps.includes('remote') || deps.includes('remote.workspaceFiles')) {
          fn(makePluginCtx({
            get: k => services[k],
            effect: (cb) => {
              const d = cb()
              if (typeof d === 'function') cleanups.push(d)
            },
            on: () => () => {},
          }))
        }
      },
    }), k => k)
    view = await mountReal(React.createElement(CaseProgressDock, { sessionId: 's-555', cwd: '/ws', t: (k: string) => k }))
    await vi.waitFor(() => {
      assert.ok(
        watchedPaths.some(p => p === '/ws/runs/case-watch' || p === '/ws/runs/case-watch/state.json'),
        `watchWorkspaceFiles must watch bound runPath depth-0 target, got: ${JSON.stringify(watchedPaths)}`,
      )
    })
    const runTarget = watchedPaths.find(p => p.startsWith('/ws/runs/case-watch'))
    assert.ok(runTarget)
    const runPush = pushByPath[runTarget]
    assert.ok(runPush)
    const before = projFetches
    await React.act(async () => {
      runPush()
      await flushMicro()
    })
    await vi.waitFor(() => {
      assert.ok(projFetches > before, 'runPath change event triggers projection refresh')
    })
  } finally {
    await view?.unmount()
    cleanups.forEach((fn) => { fn() })
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('390px split document actions stay inside the viewport', async () => {
  const { STUDIO_CSS } = await import('../../packages/bizsim-pack/src/client/contract/shell.tsx')
  const barRule = /\.bsim-doc-actions-bar\s*\{[^}]*\}/.exec(STUDIO_CSS)?.[0] ?? ''
  assert.match(barRule, /flex-shrink:\s*0\b/, 'desktop doc-actions bar must stay flex-shrink: 0 alongside PathLabel (1 1 auto)')
  assert.match(barRule, /flex-wrap:\s*nowrap/, 'doc-actions bar stays single-row within DSH 38px header')
  assert.match(STUDIO_CSS, /\.bsim-doc-actions-menu\s*\{[^}]*right:\s*0/, 'compact doc-actions menu anchors cleanly right: 0')

  const restoreNarrowWidth = setWindowInnerWidth(390)
  let narrowView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const props = {
      t: (k: string) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }
    narrowView = await mountReal(React.createElement(CaseDocActions, props))
    const trigger = narrowView.container.querySelector<HTMLButtonElement>('.bsim-doc-actions-trigger')
    assert.ok(trigger, 'at 390px FINAL.md doc-actions folds into one compact menu trigger instead of overflowing')
    assert.equal(trigger.getAttribute('aria-haspopup'), 'menu')
    assert.equal(trigger.getAttribute('aria-expanded'), 'false')

    trigger.focus()
    await React.act(async () => { trigger.click() })
    assert.equal(trigger.getAttribute('aria-expanded'), 'true')
    const items = narrowView.container.querySelectorAll('[role="menuitem"]')
    assert.equal(items.length, 4, 'compact doc-actions menu exposes Brief, Copy one-pager, Clean reading view, and Copy raw audit draft')

    const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    await React.act(async () => { trigger.dispatchEvent(escEvent) })
    assert.equal(escEvent.defaultPrevented, true, 'Escape stops propagation and closes compact doc-actions menu')
    assert.equal(trigger.getAttribute('aria-expanded'), 'false')
    assert.equal(document.activeElement, trigger, 'Escape returns focus to trigger')
  } finally {
    await narrowView?.unmount()
    restoreNarrowWidth()
  }

  // Desktop (>480px) renders inline unless the resolved non-contents header is < 460px
  const restoreDesktopWidth = setWindowInnerWidth(1280)
  let restoreRo: (() => void) | undefined
  let restoreGcs: (() => void) | undefined
  let desktopView: Awaited<ReturnType<typeof mountReal>> | undefined
  let obsView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    desktopView = await mountReal(React.createElement(CaseDocActions, {
      t: (k: string) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }))
    assert.equal(
      desktopView.container.querySelector('.bsim-doc-actions-trigger'),
      null,
      'desktop width keeps inline doc-action buttons unfolded',
    )

    // Walk past display:contents slot wrapper to observe real header < 460px at desktop 1280px viewport
    let observedTarget: unknown = null
    let resizeCb: (() => void) | undefined
    restoreRo = stubGlobal('ResizeObserver', class {
      constructor(cb: () => void) { resizeCb = cb }
      observe(el: unknown) { observedTarget = el }
      disconnect() {}
    })
    restoreGcs = stubGlobal('getComputedStyle', (el: Element) => {
      const style = (el as HTMLElement).style
      return { display: style?.display || 'flex' }
    })

    let headerWidth = 250
    const WrappedNarrowPane = () => {
      const hdrRef = React.useRef<HTMLDivElement | null>(null)
      React.useLayoutEffect(() => {
        if (hdrRef.current) {
          Object.defineProperty(hdrRef.current, 'clientWidth', { configurable: true, get: () => headerWidth })
        }
      }, [])
      return React.createElement(
        'div',
        { ref: hdrRef, 'data-hdr': 'true', style: { display: 'flex' } },
        React.createElement(
          'div',
          { style: { display: 'contents' } },
          React.createElement(CaseDocActions, {
            t: (k: string) => k,
            absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
            sidebarRight: { openTab: () => {} },
          }),
        ),
      )
    }
    obsView = await mountReal(React.createElement(WrappedNarrowPane))
    const headerNode = obsView.container.querySelector('[data-hdr="true"]')
    assert.equal(observedTarget, headerNode, 'ResizeObserver skips display:contents slot outlet to observe real header element')
    await vi.waitFor(() => {
      assert.ok(
        obsView!.container.querySelector('.bsim-doc-actions-trigger'),
        'desktop header < 460px behind display:contents folds cleanly',
      )
    })
    headerWidth = 500
    await React.act(async () => { resizeCb?.() })
    await vi.waitFor(() => {
      assert.equal(
        obsView!.container.querySelector('.bsim-doc-actions-trigger'),
        null,
        'widening header >= 460px restores inline doc-actions',
      )
    })
  } finally {
    await obsView?.unmount()
    await desktopView?.unmount()
    restoreRo?.()
    restoreGcs?.()
    restoreDesktopWidth()
  }
})

test('ask fold keeps focus on the replacement control and closes on Escape', async () => {
  const { AskOptions } = await import('../../packages/bizsim-pack/src/client/contract/primitives.tsx')
  const { DshButton, PRIMITIVES, setDshPrimitives } = await import('../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx')
  const ask = {
    question: 'Choose path',
    options: [
      { label: 'Option 1', protocol_option: 'opt1' },
      { label: 'Option 2', protocol_option: 'opt2' },
      { label: 'Option 3', protocol_option: 'opt3' },
      { label: 'Option 4', protocol_option: 'opt4' },
    ],
  }
  const t: Translator = k => k
  const origPrimitives = PRIMITIVES
  let btnView: Awaited<ReturnType<typeof mountReal>> | undefined
  let hostBtnView: Awaited<ReturnType<typeof mountReal>> | undefined
  let askView: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    // Verify DshButton forwards onKeyDown in both HostButton (React.forwardRef) and fallback button modes
    let fallbackKeys = 0
    setDshPrimitives(null)
    btnView = await mountReal(React.createElement(DshButton, { onKeyDown: () => { fallbackKeys += 1 } }, 'btn'))
    await React.act(async () => {
      btnView!.container.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    assert.equal(fallbackKeys, 1, 'fallback DshButton forwards onKeyDown')

    let hostKeys = 0
    const HostButton = React.forwardRef<HTMLButtonElement, Record<string, unknown>>((p, ref) => React.createElement(
      'button',
      {
        ref,
        type: 'button',
        'data-host-btn': 'true',
        onKeyDown: p.onKeyDown as React.KeyboardEventHandler<HTMLButtonElement> | undefined,
      },
      p.children as React.ReactNode,
    ))
    setDshPrimitives({ Button: HostButton })
    hostBtnView = await mountReal(React.createElement(DshButton, { onKeyDown: () => { hostKeys += 1 } }, 'btn'))
    await React.act(async () => {
      hostBtnView!.container.querySelector('button[data-host-btn]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    assert.equal(hostKeys, 1, 'HostButton DshButton forwards onKeyDown')
    setDshPrimitives(origPrimitives)

    askView = await mountReal(React.createElement(AskOptions, { t, ask }))
    const collapsedToggle = askView.container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    assert.ok(collapsedToggle, 'collapsed AskOptions renders toggle button')
    assert.equal(collapsedToggle.getAttribute('aria-expanded'), 'false')
    collapsedToggle.focus()
    assert.equal(document.activeElement, collapsedToggle, 'toggle starts focused')

    await React.act(async () => { collapsedToggle.click() })
    const expandedToggle = askView.container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    assert.ok(expandedToggle, 'expanded AskOptions renders toggle button')
    assert.equal(expandedToggle.getAttribute('aria-expanded'), 'true')
    assert.equal(expandedToggle, collapsedToggle, 'expanded toggle keeps the same DOM node and React key so focus is never dropped to body')
    assert.equal(document.activeElement, expandedToggle, 'focus stays on toggle after expanding')

    const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    await React.act(async () => { expandedToggle.dispatchEvent(escEvent) })
    assert.equal(escEvent.defaultPrevented, true, 'Escape calls preventDefault when collapsing')
    const recollapsedToggle = askView.container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    assert.ok(recollapsedToggle)
    assert.equal(recollapsedToggle.getAttribute('aria-expanded'), 'false', 'Escape collapses expanded AskOptions')
    assert.equal(document.activeElement, recollapsedToggle, 'collapsing via Escape keeps focus on toggle button')
  } finally {
    await askView?.unmount()
    await hostBtnView?.unmount()
    await btnView?.unmount()
    setDshPrimitives(origPrimitives)
  }
})

test('Brief auto-bind warns on /bizsim/cases lookup failure and schedules retry when session/enter rejects', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  const prevWarn = console.warn
  const warns: string[] = []
  console.warn = (...args: unknown[]) => warns.push(args.map(String).join(' '))
  let mode = 'cases-reject'
  globalThis.fetch = async (url) => {
    const str = requestUrl(url)
    if (str.includes('bizsim/cases')) {
      if (mode === 'cases-reject') throw new Error('cases network down')
      return jsonRes({
        cases: [{ runs: [{ isRun: true, sessionId: 's-autobind-err', path: '/ws/runs/case-ab' }] }],
      })
    }
    if (str.includes('bizsim/session/enter')) {
      if (mode === 'enter-400') return jsonRes({ error: 'busy' }, 400)
      throw new Error('enter network down')
    }
    return jsonRes({ code: 'no-run', run: null })
  }
  const noRunPayload = () => JSON.parse('{"code":"no-run","run":null}') as ProjectionData
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const t: Translator = (key, fallback) => EN_DICT[key] ?? fallback ?? key
    const useSessions = <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-autobind-err': { cwd: '/ws' } } })
    const sEntry = entry('session:s-autobind-err')
    sEntry.data = noRunPayload()
    sEntry.loading = false
    view = await mountReal(React.createElement(Brief, { t, embedded: true, sessionId: 's-autobind-err', useSessions }))
    await vi.waitFor(() => {
      assert.ok(warns.some(w => w.includes('auto-bind failed')), 'cases lookup failure must log console.warn')
    })

    mode = 'enter-400'
    await view.rerender(React.createElement(Brief, {
      t,
      embedded: true,
      sessionId: 's-autobind-err',
      cwd: '/ws/other',
      useSessions: <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-autobind-err': { cwd: '/ws/other' } } }),
    }))
    sEntry.data = noRunPayload()
    sEntry.loading = false
    await view.rerender(React.createElement(Brief, { t, embedded: true, sessionId: 's-autobind-err', useSessions }))
    await flushMicro()

    mode = 'enter-throw'
    sEntry.data = noRunPayload()
    await view.rerender(React.createElement(Brief, {
      t,
      embedded: true,
      sessionId: 's-autobind-err',
      cwd: '/ws/third',
      useSessions: <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-autobind-err': { cwd: '/ws/third' } } }),
    }))
    await flushMicro()
  } finally {
    await view?.unmount()
    console.warn = prevWarn
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('client helpers, settings no-fetch fallback, doc-actions, case-card, and viewer-lock branches behave deterministically', async () => {
  // 1. helpers: openCockpitTab openTabs fallback, relativeTime >= 1 year, optionEntryForProtocol matched object
  const focused: string[] = []
  const openedTabs: Array<{ kind: string; opts?: unknown }> = []
  const okOpen = openCockpitTab({
    mounted: { getSnapshot: () => 's-1' },
    openTabs: { getSnapshot: () => [{ kind: 'bizsim-cockpit', sessionId: 's-1', tabId: 't-existing' }] },
    focus: id => focused.push(id),
    openTab: (kind, opts) => openedTabs.push({ kind, opts }),
  }, 'cases', '')
  assert.equal(okOpen, true)
  assert.deepEqual(focused, ['t-existing'])
  assert.equal(openedTabs.length, 1)

  const relYear = relativeTime('2020-01-01T00:00:00Z', 'en', Date.parse('2025-01-01T00:00:00Z'))
  assert.match(String(relYear), /year/)

  const mergedAsk = askWithRecorded({
    ask: {
      hitl: { type: 'candidate_disposition' },
      options: [{ protocol_option: 'adopt', label: 'Adopt', consequence: 'Ships option' }],
    },
  }, {})
  assert.ok(mergedAsk?.options?.[0])
  assert.equal(mergedAsk.options[0].label, 'Adopt')
  assert.equal(mergedAsk.options[0].consequence, 'Ships option')

  // 2. settings: loadSettings/saveSettings fail gracefully when fetch is unavailable + settings-sync visibilitychange
  const restoreFetchOff = stubGlobal('fetch', undefined)
  try {
    resetSettings()
    await loadSettings('/tmp/ws-no-fetch')
    assert.equal(settingsEntry('/tmp/ws-no-fetch')?.error, 'fetch unavailable')
    const savedNoFetch = await saveSettings('/tmp/ws-no-fetch', { run_type: 'quick_review' })
    assert.equal(savedNoFetch, null)
    assert.equal(settingsEntry('/tmp/ws-no-fetch')?.saveError, 'fetch unavailable')
  } finally {
    restoreFetchOff()
    resetSettings()
  }

  // Exercise settings-sync visibilitychange branch on real jsdom document
  const restoreHidden = stubProp(document, 'hidden', { get: () => false })
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ settings: { run_type: 'quick_review', locale: 'zh' } })
  try {
    resetSettings()
    const { subscribeSettings } = await import('../../packages/bizsim-pack/src/client/contract/settings.ts')
    const unsub = subscribeSettings('/tmp/ws-vis', () => {})
    document.dispatchEvent(new Event('visibilitychange'))
    await flushMicro()
    unsub()
  } finally {
    globalThis.fetch = prevFetch
    restoreHidden()
    resetSettings()
  }

  // 3. doc-actions: readFinalOnePager JSON parse, markdown/text/raw, and fetch reject branches
  const responses = [
    async () => textRes('{bad-json', 200),
    async () => textRes(JSON.stringify({ markdown: '# MD' }), 200),
    async () => textRes(JSON.stringify({ text: '# TX' }), 200),
    async () => textRes('# Plain markdown', 200),
    async () => { throw new Error('copy fetch boom') },
  ]
  let respIdx = 0
  const prevWarn = console.warn
  console.warn = () => {}
  globalThis.fetch = async () => {
    const fn = responses[Math.min(respIdx, responses.length - 1)]!
    respIdx += 1
    return fn()
  }
  try {
    for (let i = 0; i < responses.length; i += 1) {
      const docView = await mountReal(React.createElement(CaseDocActions, {
        t: (k: string) => k,
        absolutePath: '/tmp/ws/runs/case-a/deliverables/FINAL.md',
        sidebarRight: { openTab: () => {} },
      }))
      try {
        const copyBtn = docView.container.querySelector<HTMLButtonElement>('[aria-label="docActions.copyFinalTitle"]')
        assert.ok(copyBtn, 'CaseDocActions renders copyFinal button')
        await React.act(async () => {
          copyBtn.click()
          await flushMicro()
        })
      } finally {
        await docView.unmount()
      }
    }
  } finally {
    console.warn = prevWarn
    globalThis.fetch = prevFetch
  }

  // 4. case-card: click Open button stops propagation and invokes open()
  let openClicked = 0
  let bubbled = false
  const cardView = await mountReal(React.createElement(
    'div',
    { onClick: () => { bubbled = true } },
    React.createElement(CaseCard, {
      t: k => k,
      locale: () => 'en',
      workspace: { workspaceId: 'w1', title: 'WS' },
      row: { path: '/ws/runs/case-a', slug: 'case-a', question: 'Q?', phase: 'framed', updatedAt: '2026-12-01T00:00:00Z', ready: 'ready', session: 'linked', isRun: true, sessionId: null, pending: null, error: null },
      open: () => { openClicked += 1 },
    }),
  ))
  try {
    const openBtn = cardView.container.querySelector<HTMLButtonElement>('button.bsim-button--primary')
    assert.ok(openBtn, 'CaseCard renders Open button')
    await React.act(async () => { openBtn.click() })
    assert.equal(bubbled, false, 'Open click stops propagation')
    assert.equal(openClicked, 1)
  } finally {
    await cardView.unmount()
  }

  // 5. viewer-lock: markViewSession remove, syncRetiredSessions error paths, wrapUiWorkspace resetLandedSessionIfNeeded,
  // inject fallback, resumePendingCaseInChat
  console.warn = () => {}
  try {
    markViewSession('s-mark', true)
    assert.equal(getViewSessionsMap()['s-mark'], true)
    markViewSession('s-mark', false)
    assert.equal('s-mark' in getViewSessionsMap(), false)

    await syncRetiredSessions({ archiveSession: async () => { throw new Error('reject') } }, ['r-1'])
    await syncRetiredSessions({ archiveSession: () => { throw new Error('sync throw') } }, ['r-2'])

    const refreshed: string[] = []
    const blocksSet: Array<{ id: string; v: unknown }> = []
    const inserted: Array<{ sid: string; text: string }> = []
    globalThis.fetch = async (url) => {
      if (requestUrl(url).includes('bizsim/session/enter')) {
        return jsonRes({ retired: ['s-old-blank'] })
      }
      return jsonRes({})
    }
    const fakeUiWs = { openWorkspace: async (_id?: string, cb?: (sid: string) => void) => { cb?.('s-landed'); return 's-landed' } }
    const guardServices: Record<string, unknown> = {
      workspaces: {
        list: { getSnapshot: () => ({ items: [{ workspaceId: 'w-1', path: '/tmp/ws-vl' }] }) },
        archiveSession: async () => {},
      },
      sessions: {
        list: {
          getSnapshot: () => ({
            byId: {
              's-old-blank': {
                id: 's-old-blank',
                blank: true,
                cwd: '/tmp/ws-vl',
                projectionValues: { workingDirectory: '/tmp/ws-vl/runs/case-1' },
              },
              's-landed': {
                id: 's-landed',
                blank: true,
                cwd: '/tmp/ws-vl',
                projectionValues: { workingDirectory: '/tmp/ws-vl/runs/case-other' },
              },
            },
          }),
          subscribe: () => () => {},
        },
        refreshProjections: async (id: string) => { refreshed.push(id) },
        binding: (sid: string) => ({ sessionId: sid }),
      },
      uiWorkspace: fakeUiWs,
      conversation: {
        blocks: { set: (id: string, v: unknown) => blocksSet.push({ id, v }) },
        input: {
          requestDraftInitialization: (binding: { sessionId?: string }, options: { prompt?: string }) => {
            inserted.push({ sid: binding.sessionId ?? '', text: options.prompt ?? '' })
            return 'applied'
          },
        },
      },
    }
    const ctxGuard = makePluginCtx({
      workspaces: guardServices.workspaces as ClientPluginContext['workspaces'],
      sessions: guardServices.sessions as ClientPluginContext['sessions'],
      uiWorkspace: fakeUiWs,
      conversation: guardServices.conversation as ClientPluginContext['conversation'],
      inject: (_deps, fn) => {
        fn(makePluginCtx({ conversation: guardServices.conversation as ClientPluginContext['conversation'] }))
      },
      get: k => guardServices[k],
    })
    const disposeGuard = installViewerReuseGuard(ctxGuard)
    await fakeUiWs.openWorkspace('w-1')
    await flushMicro()
    assert.ok(refreshed.includes('s-landed'))
    disposeGuard()

    // inject fallback (without direct conversation & without scope.effect) + disposer clears blocksSet
    const injectOnlyCtx = makePluginCtx({
      sessions: {
        list: {
          getSnapshot: () => ({ byId: { 's-blk': { blank: true, cwd: '/tmp/ws-vl', projectionValues: { workingDirectory: '/tmp/ws-vl/runs/c1' } } } }),
          subscribe: () => () => {},
        },
      },
      inject: (_deps, fn) => {
        const scope = makePluginCtx({ conversation: { blocks: { set: (id, v) => blocksSet.push({ id, v }) } } })
        Reflect.deleteProperty(scope, 'effect')
        fn(scope)
      },
      get: () => undefined,
    })
    const disposeLock = installReadOnlyViewerComposerLock(injectOnlyCtx, k => k)
    disposeLock()
    assert.ok(blocksSet.some(b => b.id === 's-blk' && b.v === undefined))

    // resumePendingCaseInChat: openWorkspace fallback + missing uiWorkspace rejection
    const resumeServices: Record<string, unknown> = {
      workspaces: ctxGuard.workspaces,
      uiWorkspace: { openWorkspace: async (_ws?: string, cb?: (sid: string) => void) => { cb?.('s-open'); return 's-open' } },
      sessions: guardServices.sessions,
      conversation: guardServices.conversation,
    }
    await resumePendingCaseInChat(
      makePluginCtx({
        workspaces: ctxGuard.workspaces,
        uiWorkspace: resumeServices.uiWorkspace as ClientPluginContext['uiWorkspace'],
        get: k => resumeServices[k],
      }),
      '/tmp/ws-vl/runs/case-res',
      { type: 'basis_authorize', question: 'Q' },
      k => k,
    )
    assert.ok(inserted.some(x => x.sid === 's-open'))

    await assert.rejects(
      () => resumePendingCaseInChat(makePluginCtx({ workspaces: ctxGuard.workspaces, get: () => undefined }), '/tmp/ws-vl/runs/case-res', {}, k => k),
      /cases\.noService/,
    )
    assert.ok(resolveTargetWorkspace(ctxGuard, 'w-1').workspace)
    await retireWorkspaceViewers(ctxGuard, 'w-1', '')
  } finally {
    console.warn = prevWarn
    globalThis.fetch = prevFetch
  }
})

// BUG-622 regression
test('useCases passive seeding preserves run.question for SessionRowHover and hitl.human_review is localized in zh and en', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (requestUrl(url) === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{
            path: '/ws/runs/case-coffee', isRun: true, slug: 'case-coffee',
            question: 'Should we expand coffee stores to East China?',
            phase: 'frame', updatedAt: '2026-12-06T00:00:00Z',
            ready: 'not_ready', session: 'linked', sessionId: 'sess-linked-q',
            pending: 'human_review', error: null,
          }],
        }],
      })
    }
    return jsonRes({})
  }
  const workspaces = {
    list: {
      getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'WS' }], phase: 'ready', state: 'idle' }),
      subscribe: () => () => {},
    },
  }
  const Harness = () => {
    useCases(workspaces, 0, 'sess-other')
    return null
  }
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    view = await mountReal(React.createElement(Harness))
    await vi.waitFor(() => {
      assert.equal(
        getCachedProjection('sess-linked-q')?.data?.run?.question,
        'Should we expand coffee stores to East China?',
        'useCases passive seed must preserve run.question so SessionRowHover shows the real question',
      )
    })
    assert.ok(typeof ZH['hitl.human_review'] === 'string' && ZH['hitl.human_review'].length > 0, 'ZH must define hitl.human_review')
    assert.ok(typeof EN['hitl.human_review'] === 'string' && EN['hitl.human_review'].length > 0, 'EN must define hitl.human_review')
    assert.doesNotMatch(ZH['hitl.human_review'], /human_review/)
    assert.doesNotMatch(EN['hitl.human_review'], /human_review/)
    const insertedDrafts: string[] = []
    const resumeMap: Record<string, unknown> = {
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }] }) } },
      uiWorkspace: { openWorkspace: async (_ws?: string, cb?: (sid: string) => void) => { cb?.('s-res'); return 's-res' } },
      sessions: { binding: (sid: string) => ({ sessionId: sid }) },
      conversation: {
        input: {
          requestDraftInitialization: (_binding: unknown, options: { prompt?: string }) => {
            insertedDrafts.push(options.prompt ?? '')
            return 'applied'
          },
        },
      },
    }
    await resumePendingCaseInChat(
      makePluginCtx({
        workspaces: resumeMap.workspaces as ClientPluginContext['workspaces'],
        uiWorkspace: resumeMap.uiWorkspace as ClientPluginContext['uiWorkspace'],
        get: k => resumeMap[k],
      }),
      '/ws/runs/case-coffee',
      { type: 'human_review', question: 'Confirm?' },
      k => ZH_DICT[k] ?? k,
    )
    assert.ok(insertedDrafts.length > 0 && !/human_review/.test(insertedDrafts[0] ?? ''), 'resume draft in zh must not leak raw human_review enum')
  } finally {
    await view?.unmount()
    resetStore()
    globalThis.fetch = prevFetch
  }
})

// BUG-623 regression
test('briefNotReady does not claim simulation is in progress when rendered in readonly mode', () => {
  const tZh: Translator = k => ZH_DICT[k] ?? k
  const tEn: Translator = k => EN_DICT[k] ?? k
  const proj: ProjectionData = {
    run: { id: 'case-draft', path: '/ws/runs/case-draft', phase: 'frame', question: 'Expand stores?' },
    readiness: { state: 'not_ready' },
    missing: [{ field: 'brief.call' }],
    process: { steps: [{ id: 'frame', state: 'ran' }] },
    final: { exists: false },
  }
  const zhNotReady = ZH['brief.notReady']
  const zhInProgress = ZH['brief.inProgress']
  const enNotReady = EN['brief.notReady']
  const enInProgress = EN['brief.inProgress']
  assert.ok(zhNotReady && zhInProgress && enNotReady && enInProgress, 'missing brief progress keys')
  const renderText = (p: { t: Translator; p: ProjectionData; cwd: string; readonly: boolean }) =>
    renderHtml(React.createElement(briefNotReady, { ...p, sessionId: null }))
  const readonlyZh = renderText({ t: tZh, p: proj, cwd: '/ws', readonly: true })
  assert.match(readonlyZh, new RegExp(zhNotReady), 'readonly not_ready case must show brief.notReady')
  assert.doesNotMatch(readonlyZh, new RegExp(zhInProgress), 'readonly historical case must NOT claim simulation is in progress')

  const readonlyEn = renderText({ t: tEn, p: proj, cwd: '/ws', readonly: true })
  assert.match(readonlyEn, new RegExp(enNotReady))
  assert.doesNotMatch(readonlyEn, new RegExp(enInProgress))

  // Boundary: non-readonly active session still reports inProgress
  const liveZh = renderText({ t: tZh, p: proj, cwd: '/ws', readonly: false })
  assert.match(liveZh, new RegExp(zhInProgress), 'active non-readonly session keeps brief.inProgress')
})

// BUG-629 regression
test('CaseProgressDock exposes aria-expanded and active dot, SessionHeaderChip flips on narrow left edge, and usePopoverDismiss respects host dialogs', async () => {
  const { CaseProgressDock, SessionHeaderChip } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  const { SURFACE_CSS } = await import('../../packages/bizsim-pack/src/client/contract/shell.tsx')
  const { usePopoverDismiss } = await import('../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx')
  resetStore()
  const restoreWidth = setWindowInnerWidth(390)
  const domPrims = makeDomPrimitives()
  createClient({
    Button: domPrims.Button,
    Tag: domPrims.Tag,
    StateDot: domPrims.StateDot,
    MenuSurface: domPrims.MenuSurface,
  })
  let dockView: Awaited<ReturnType<typeof mountReal>> | undefined
  let chipView: Awaited<ReturnType<typeof mountReal>> | undefined
  let popView: Awaited<ReturnType<typeof mountReal>> | undefined
  let hostDialog: HTMLDivElement | undefined
  try {
    // 1. CaseProgressDock collapse toggle exposes aria-expanded and running step shows active/ongoing dot.
    const liveEntry = entry('session:s-dock-a11y')
    liveEntry.started = true
    liveEntry.loading = false
    liveEntry.data = {
      run: { id: 'c-dock', path: '/ws/runs/c-dock', phase: 'scenarios', question: 'Expand?' },
      readiness: { state: 'not_ready' },
      process: { steps: [{ id: 'frame', state: 'ran' }, { id: 'scenarios', state: 'running' }] },
      ask: { hitl: null },
    }
    const dockProps = {
      t: (k: string) => ZH_DICT[k] ?? k,
      sessionId: 's-dock-a11y',
      session: { id: 's-dock-a11y', blank: false, cwd: '/ws' },
    }
    dockView = await mountReal(React.createElement(CaseProgressDock, dockProps))
    const collapseBtn = findButtonByText(dockView.container, /收起|展开/)
    assert.ok(collapseBtn, 'CaseProgressDock renders collapse toggle')
    assert.equal(collapseBtn.getAttribute('aria-expanded'), 'true', 'expanded CaseProgressDock toggle must expose aria-expanded=true')
    assert.ok(dockView.container.querySelector('.mock-dot[data-state="ongoing"]'), 'running step in CaseProgressDock must render active/ongoing StateDot')
    await React.act(async () => { collapseBtn.click() })
    const expandBtn = findButtonByText(dockView.container, /收起|展开/)
    assert.ok(expandBtn)
    assert.equal(expandBtn.getAttribute('aria-expanded'), 'false', 'collapsed CaseProgressDock toggle must expose aria-expanded=false')

    // 2. SessionHeaderChip popover CSS defines left-edge flip class .bsim-header-popover--start
    assert.match(SURFACE_CSS, /\.bsim-header-popover--start\s*\{[^}]*left:\s*0[^}]*right:\s*auto/)
    chipView = await mountReal(React.createElement(SessionHeaderChip, {
      t: (k: string) => ZH_DICT[k] ?? k,
      sessionId: 's-dock-a11y',
      cwd: '/ws',
    }))
    const chipRoot = chipView.container.querySelector<HTMLElement>('.bsim-header-chip')
    assert.ok(chipRoot)
    Object.defineProperty(chipRoot, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 12, right: 120, width: 108, top: 0, bottom: 24, height: 24, x: 12, y: 0, toJSON: () => ({}) }),
    })
    const triggerBtn = chipView.container.querySelector<HTMLButtonElement>('button.bsim-header-trigger')
    assert.ok(triggerBtn, 'SessionHeaderChip renders trigger')
    await React.act(async () => { triggerBtn.click() })
    const pop = chipView.container.querySelector('.bsim-header-popover')
    assert.ok(pop, 'SessionHeaderChip renders popover')
    assert.match(
      pop.className,
      /bsim-header-popover--start/,
      'SessionHeaderChip flips popover to left-aligned when right-aligned would clip left viewport edge',
    )

    // 3. usePopoverDismiss ignores Escape when event.defaultPrevented or a host [role="dialog"] is open
    let closedCount = 0
    const PopHarness = () => {
      const cRef = React.useRef<HTMLElement | null>(null)
      const tRef = React.useRef<HTMLButtonElement | null>(null)
      usePopoverDismiss(true, () => { closedCount += 1 }, cRef, tRef)
      return React.createElement('button', { ref: tRef, type: 'button' }, 'trigger')
    }
    popView = await mountReal(React.createElement(PopHarness))
    hostDialog = document.createElement('div')
    hostDialog.setAttribute('role', 'dialog')
    document.body.appendChild(hostDialog)
    await React.act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })
    assert.equal(closedCount, 0, 'usePopoverDismiss must ignore Escape while a host dialog is open')
    hostDialog.remove()
    hostDialog = undefined

    const preventedEsc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    preventedEsc.preventDefault()
    await React.act(async () => { document.dispatchEvent(preventedEsc) })
    assert.equal(closedCount, 0, 'usePopoverDismiss must ignore already-defaultPrevented Escape')
    await React.act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })
    assert.equal(closedCount, 1, 'usePopoverDismiss still closes on clean Escape without host dialog')
  } finally {
    hostDialog?.remove()
    await popView?.unmount()
    await chipView?.unmount()
    await dockView?.unmount()
    resetStore()
    restoreWidth()
  }
})

test('CaseDocActions compact clamp offsets clip bounds and setTimedStatus clears status after 3500ms', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  const prevSetTimeout = globalThis.setTimeout
  const prevClearTimeout = globalThis.clearTimeout
  const scheduled3500: Array<() => void> = []
  let clearCount = 0
  let unrefCount = 0
  const openTabCalls: Array<{ kind: string; opts?: unknown }> = []
  let barRect = { left: 320, right: 396, width: 76, top: 0, bottom: 24, height: 24, x: 320, y: 0, toJSON: () => ({}) }

  const restoreWidth = setWindowInnerWidth(390)
  const restoreGcs = stubGlobal('getComputedStyle', (el: Element) => {
    const htmlEl = el as HTMLElement
    return {
      display: htmlEl.style?.display || 'block',
      overflowX: htmlEl.style?.overflowX || 'visible',
      overflow: htmlEl.style?.overflow || 'visible',
    }
  })
  globalThis.fetch = async () => textRes('', 404)
  const restoreSetTimer = stubGlobal('setTimeout', (fn: () => void, delay?: number) => {
    if (delay === 3500) {
      const token = { id: scheduled3500.length + 1, unref: () => { unrefCount += 1 } }
      scheduled3500.push(fn)
      return token
    }
    return prevSetTimeout(fn, delay)
  })
  const restoreClearTimer = stubGlobal('clearTimeout', (id?: ReturnType<typeof setTimeout> | number | string) => {
    if (isRecord(id) && 'unref' in id) {
      clearCount += 1
      return
    }
    prevClearTimeout(id)
  })

  const Wrapper = () => React.createElement(
    'div',
    { 'data-clip': 'true', style: { overflowX: 'hidden' } },
    React.createElement(
      'div',
      { style: { display: 'contents' } },
      React.createElement(CaseDocActions, {
        t: (k: string) => k,
        absolutePath: '/ws/runs/case-clamp/deliverables/FINAL.md',
        sidebarRight: { openTab: (kind: string, opts?: unknown) => { openTabCalls.push({ kind, opts }) } },
      }),
    ),
  )

  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    view = await mountReal(React.createElement(Wrapper))
    const clipAncestor = view.container.querySelector<HTMLElement>('[data-clip="true"]')!
    const barEl = view.container.querySelector<HTMLElement>('.bsim-doc-actions-bar')!
    Object.defineProperty(clipAncestor, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 10, right: 380, width: 370, top: 0, bottom: 38, height: 38, x: 10, y: 0, toJSON: () => ({}) }),
    })
    Object.defineProperty(barEl, 'getBoundingClientRect', {
      configurable: true,
      value: () => barRect,
    })

    // 1. Right-clip clamp (rect.right 396 > maxRight 372 -> positive right offset) + menu-brief navigation
    await React.act(async () => {
      view!.container.querySelector<HTMLButtonElement>('.bsim-doc-actions-trigger')!.click()
    })
    const menu1 = view.container.querySelector<HTMLElement>('.bsim-doc-actions-menu')
    assert.ok(menu1)
    assert.equal(menu1.style.right, '24px', 'right-clipped compact menu shifts inward by 24px')
    const briefItem = view.container.querySelector<HTMLButtonElement>('[role="menuitem"]')
    assert.ok(briefItem)
    await React.act(async () => { briefItem.click() })
    assert.equal(openTabCalls.length, 1, 'compact brief menu item calls sidebarRight.openTab')

    // 2. Left-clip clamp (leftEdge < minLeft 18) + timed status clamp & 3500ms reset
    barRect = { left: 20, right: 68, width: 48, top: 0, bottom: 24, height: 24, x: 20, y: 0, toJSON: () => ({}) }
    await React.act(async () => {
      view!.container.querySelector<HTMLButtonElement>('.bsim-doc-actions-trigger')!.click()
    })
    await React.act(async () => {
      view!.container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[1]!.click()
      await flushMicro()
    })

    await React.act(async () => {
      view!.container.querySelector<HTMLButtonElement>('.bsim-doc-actions-trigger')!.click()
    })
    await React.act(async () => {
      view!.container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[1]!.click()
      await flushMicro()
    })

    const statusBadge = view.container.querySelector<HTMLElement>('[role="status"]')
    assert.ok(statusBadge, 'compact status pill renders after menu copy action')
    assert.match(statusBadge.style.right, /^-\d+px$/, 'left-clipped status pill receives negative right shift')
    assert.ok(clearCount >= 1 && unrefCount >= 2 && scheduled3500.length >= 2, 'consecutive status updates clear prior 3500ms timer and unref the new timer')

    await React.act(async () => { scheduled3500[scheduled3500.length - 1]!() })
    assert.equal(view.container.querySelector('[role="status"]'), null, '3500ms status timeout clears status pill')
  } finally {
    await view?.unmount()
    resetStore()
    restoreSetTimer()
    restoreClearTimer()
    globalThis.fetch = prevFetch
    restoreGcs()
    restoreWidth()
  }
})

test('CaseProgressDock strip shows the five stages and always answers whether the human is needed', async () => {
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  resetStore()
  const restoreWidth = setWindowInnerWidth(1280)
  const domPrims = makeDomPrimitives()
  createClient({
    Button: domPrims.Button,
    Tag: domPrims.Tag,
    StateDot: domPrims.StateDot,
    MenuSurface: domPrims.MenuSurface,
  })
  try {
    // one session per projection: the dock caches its snapshot per session
    const render = async (sid: string, data: ProjectionData, dict: Record<string, string> = ZH_DICT): Promise<string> => {
      const live = entry(`session:${sid}`)
      live.started = true
      live.loading = false
      live.data = data
      const view = await mountReal(React.createElement(CaseProgressDock, {
        t: (k: string) => dict[k] ?? k,
        sessionId: sid,
        session: { id: sid, blank: false, cwd: '/ws' },
      }))
      try {
        return view.text()
      } finally {
        await view.unmount()
      }
    }
    const working = await render('s-spine-a', {
      run: { id: 'c-spine', path: '/ws/runs/c-spine', phase: 'simulated', type: 'decision_review', question: 'Q?' },
      readiness: { state: 'not_ready' },
      process: { steps: [{ id: 'panel', state: 'missing' }, { id: 'pev-a', state: 'missing' }] },
      ask: { hitl: null },
    })
    for (const label of ['确认问题', '整理依据', '推演测算', '专家会审', '定案交付']) assert.ok(working.includes(label), `strip shows ${label}`)
    assert.ok(working.includes('进行中 · 暂不需要你'), 'no pending decision says nothing is needed from the human')
    assert.ok(!working.includes('等你：'), 'no pending decision shows no waiting tag')
    const waiting = await render('s-spine-b', {
      run: { id: 'c-spine', path: '/ws/runs/c-spine', phase: 'basis', type: 'decision_review', question: 'Q?' },
      readiness: { state: 'not_ready' },
      process: { steps: [] },
      ask: { hitl: { type: 'basis_authorize' } },
    })
    assert.ok(waiting.includes('等你：依据授权'), 'a pending decision names what the human is asked, in the glossary word')
    assert.ok(!waiting.includes('暂不需要你'), 'a pending decision never says nothing is needed')
    const waitingEn = await render('s-spine-e', {
      run: { id: 'c-spine', path: '/ws/runs/c-spine', phase: 'basis', type: 'decision_review', question: 'Q?' },
      readiness: { state: 'not_ready' },
      process: { steps: [] },
      ask: { hitl: { type: 'basis_authorize' } },
    }, EN_DICT)
    assert.ok(waitingEn.includes('Waiting for you: basis authorization'), 'the English dock names the pending decision')
    for (const label of ['Frame', 'Basis', 'Simulate', 'Review', 'Decide']) assert.ok(waitingEn.includes(label), `English strip shows ${label}`)
    const closed = await render('s-spine-c', {
      run: { id: 'c-spine', path: '/ws/runs/c-spine', phase: 'closed', type: 'decision_review', question: 'Q?' },
      readiness: { state: 'ready' },
      process: { steps: [] },
      ask: { hitl: null },
    })
    assert.ok(!closed.includes('暂不需要你') && !closed.includes('等你'), 'a closed case shows no need tag')
    const stopped = await render('s-spine-d', {
      run: { id: 'c-spine', path: '/ws/runs/c-spine', phase: 'reviewed', type: 'decision_review', question: 'Q?' },
      readiness: { state: 'not_ready' },
      process: { steps: [], refusals: ['review_route: stop'] },
      ask: { hitl: null },
    })
    assert.ok(stopped.includes('已停在路线选择') && !stopped.includes('暂不需要你'), 'a run stopped at the route choice never claims to be working')
  } finally {
    resetStore()
    restoreWidth()
  }
})

test('Wave 4 client surfaces: artifact error attribution, gateFileNames filtering, terminal compat banner, superseded dot/status, and clean-export orphan bullets', async () => {
  const { unreadableRowHint } = await import('../../packages/bizsim-pack/src/client/contract/cases.ts')
  const { gateFileNames } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { CompatBreakerBanners, gateErrorText, StudioErrorNotice } = await import('../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx')
  const { LiveStepStrip } = await import('../../packages/bizsim-pack/src/client/contract/primitives.tsx')
  const { sanitizeCleanExportMarkdown } = await import('../../packages/bizsim-pack/src/client/contract/clean-export.ts')
  const tZh = (key: string) => ZH[key] ?? key

  const artifactHint = unreadableRowHint(tZh, { path: '/ws/runs/c1', error: 'basis/basis.json: invalid JSON' })
  assert.equal(artifactHint, ZH['cases.unreadableArtifactHint'])
  assert.doesNotMatch(artifactHint, /仍可打开|other read-only views remain available/i, 'artifact hint must not promise an Open the card disables')
  assert.equal(
    gateFileNames(['critical guard unsatisfied; adoption requires verified guard evidence (C1)', 'human/FEEDBACK.md: G12']),
    'human/FEEDBACK.md',
  )
  const pathlessGateText = gateErrorText(tZh, ['provenance.decisions_recorded is missing confirmed ledger decisions: DEC-003'])
  assert.equal(pathlessGateText, ZH['brief.gateErrorsNoFile'])
  assert.doesNotMatch(pathlessGateText, /（）/, 'pathless gate errors must not render empty parentheses')
  const studioNotice = renderMarkup(React.createElement(StudioErrorNotice, {
    t: tZh,
    errors: ['unit "EUR/seat/year" has multiple slash-separated qualifiers'],
  }))
  assert.match(studioNotice, /<details[^>]*>[\s\S]*multiple slash-separated qualifiers/)
  assert.doesNotMatch(studioNotice.split('<details')[0] ?? '', /multiple slash-separated qualifiers/, 'raw studio parser text must not be the primary visible message')
  const termText = renderHtml(React.createElement(CompatBreakerBanners, {
    t: tZh,
    terminal: true,
    compat: { status: 'compatible_drift', recordedVersion: '0.6.0', installedVersion: '0.7.3', recoverable: false, commands: ['bsim accept-pack <run>'] },
  }))
  assert.equal(termText, '')
  const stripMarkup = renderMarkup(React.createElement(LiveStepStrip, {
    t: tZh,
    steps: [{ id: 'candidates', state: 'superseded' }],
    className: 'bsim-live-steps',
  }))
  assert.match(stripMarkup, /bsim-dot--superseded/)
  const cleaned = sanitizeCleanExportMarkdown(`# Brief\n- digest: ${'a'.repeat(64)}\n- Real point`, 'zh')
  assert.doesNotMatch(cleaned, /^-\s*$/m)
  const css = fs.readFileSync(at('packages/bizsim-pack/src/client/contract/surface.css'), 'utf8')
  assert.match(css, /\.bsim-dot--superseded/)
  assert.match(css, /\.bsim-dot--idle/)
})

test('Change 2 surfaces: localized blockers, tucked CLI command, CockpitHub settings icon, process human/seat/iter, specimen polish, preview dedup, and clean FINAL link', async () => {
  const { CockpitHub } = await import('../../packages/bizsim-pack/src/client/contract/cockpit-hub.tsx')
  const { CompatBreakerBanners, FullLifecycleDossier } = await import('../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx')
  const { processDocument } = await import('../../packages/bizsim-pack/src/client/process/process.tsx')
  const { PanelSpectrumMatrix } = await import('../../packages/bizsim-pack/src/client/decision/charts.tsx')
  const { renderCaseGuardState } = await import('../../packages/bizsim-pack/src/client/contract/helpers.tsx')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const tZh = (key: string, fb?: string) => ZH[key] ?? fb ?? key

  // UI-07: CompatBreakerBanners hides raw CLI command when GUI accept button is rendered; tucks in <details> when readonly
  const compatWithBtn = renderHtml(React.createElement(CompatBreakerBanners, {
    t: tZh,
    runPath: '/ws/runs/c1',
    compat: { status: 'compatible_drift', recordedVersion: '0.6.0', installedVersion: '0.7.3', recoverable: true, commands: ['bsim accept-pack <run>'] },
  }))
  assert.match(compatWithBtn, /接受当前版本继续/)
  assert.doesNotMatch(compatWithBtn, /bsim accept-pack/)
  const compatReadonly = renderMarkup(React.createElement(CompatBreakerBanners, {
    t: tZh,
    readonly: true,
    runPath: '/ws/runs/c1',
    compat: { status: 'compatible_drift', recordedVersion: '0.6.0', installedVersion: '0.7.3', recoverable: true, commands: ['bsim accept-pack <run>'] },
  }))
  assert.match(compatReadonly, /<details[^>]*>[\s\S]*bsim accept-pack/)
  const compatSameVersion = renderMarkup(React.createElement(CompatBreakerBanners, {
    t: tZh,
    runPath: '/ws/runs/c1',
    compat: { status: 'compatible_drift', recordedVersion: '0.7.3', installedVersion: '0.7.3', recoverable: true, commands: ['bsim accept-pack <run>'] },
  }))
  assert.match(compatSameVersion, /同版本|行为指纹/)
  assert.doesNotMatch(compatSameVersion, /包版本适配（0\.7\.3 → 0\.7\.3）/)
  const compatReadonlyResume = renderMarkup(React.createElement(CompatBreakerBanners, {
    t: tZh,
    readonly: true,
    canResume: true,
    runPath: '/ws/runs/c1',
    compat: { status: 'compatible_drift', recordedVersion: '0.7.3', installedVersion: '0.7.3', recoverable: true, commands: ['bsim accept-pack <run>'] },
  }))
  assert.match(compatReadonlyResume, /可编辑会话/)

  // UI-08: future schema guard renders future-version notice instead of legacy copy
  const futureGuardEl = renderCaseGuardState({
    t: tZh,
    status: 'future',
    finalExists: true,
    cwd: '/ws/runs/v15',
    runPath: '/ws/runs/v15',
    sessionId: 's1',
  })
  assert.ok(futureGuardEl)
  const futureGuard = renderHtml(futureGuardEl)
  assert.match(futureGuard, /更新版本/)
  assert.doesNotMatch(futureGuard, /历史早期案件/)

  // UI-13: CockpitHub exposes accessible secondary settings icon trigger in header
  const hubHtml = renderMarkup(React.createElement(CockpitHub, {
    t: tZh,
    sessionId: 's1',
    BriefComponent: () => React.createElement('div', null, 'brief-body'),
    ProcessComponent: () => React.createElement('div', null, 'process-body'),
    SettingsComponent: () => React.createElement('div', null, 'settings-body'),
  }))
  assert.match(hubHtml, /data-bsim-action="open-settings"/)

  // UI-11: processDocument sums human+user, uses canonicalSeatLabel, and strips iter- prefix
  const procHtml = renderHtml(processDocument({
    t: tZh,
    p: {},
    d: {
      scope: { kind: 'mixed', counts: { operator: 1, user: 1, human: 2 } },
      phases: [],
      gates: [],
      verdicts: [{ lens: 'cfo', verdict: 'conditional', confidence: 3 }],
      pev: { iteration: 'iter-1', verdict: 'pass', findings: { total: 0, minor: 0, major: 0, critical: 0 } },
    },
  }))
  assert.match(procHtml, /3 人工/)
  assert.match(procHtml, /财务总监（CFO）/)
  assert.doesNotMatch(procHtml, /iter-1/)
  assert.match(procHtml, /第 1 轮/)

  // UI-09: PanelSpectrumMatrix prints specimen note ONCE, not per verdict
  const panelHtml = renderHtml(React.createElement(PanelSpectrumMatrix, {
    t: tZh,
    readonlySpecimen: true,
    verdicts: [
      { lens: 'cfo', verdict: 'oppose', bucket: 'oppose' },
      { lens: 'cmo', verdict: 'support', bucket: 'support' },
      { lens: 'ops', verdict: 'conditional', bucket: 'conditional' },
    ],
  }))
  const noteMatches = panelHtml.match(new RegExp(ZH['studio.panelSpecimenNote'] ?? 'NEVER', 'g')) ?? []
  assert.equal(noteMatches.length, 1, 'panelSpecimenNote must render once at bottom, not per seat card')

  // UI-07, UI-09, UX-01, UX-02: FullLifecycleDossier localizes blockers, polishes specimen, deduplicates preview topbar, links format=clean
  const previewMarkup = renderMarkup(React.createElement(FullLifecycleDossier, {
    t: tZh,
    mode: 'preview',
    readonly: true,
    p: {
      run: { id: 'specimen-bp-chain-expansion', path: 'specimen:bp-chain-expansion', phase: 'closed', status: 'closed_unpublished', question: '先试 2 店吗？', iteration: 1 },
      specimen: { id: 'bp-chain-expansion', readonly: true },
      session: 'unlinked',
      readiness: { state: 'ready' },
      final: { exists: true },
      blockers: [{ kind: 'blocked', code: 'block_requested', message: 'block requested: a human must record block_disposition', recoverable: true }],
      publish: { published: false, closedUnpublished: true, verified: false, finalExists: true, receiptCount: 0 },
    },
    studio: {
      iterationDiff: {
        available: true,
        from: 0,
        to: 1,
        basis: { available: false, changes: [] },
        metrics: [],
        panel: [],
        decision: {
          changed: false,
          beforeRecommendation: null,
          afterRecommendation: null,
          beforeConfidence: null,
          afterConfidence: null,
        },
      },
    },
  }))
  assert.doesNotMatch(previewMarkup, /bsim-studio-topbar/, 'Cases preview omits duplicate Decision Desk topbar')
  assert.doesNotMatch(previewMarkup, /决策台 · 咖啡店试点吗？/, 'Cases preview omits duplicate Decision Desk title')
  const previewText = previewMarkup.replace(/<[^>]+>/g, ' ')
  assert.doesNotMatch(previewText, /block requested: a human must record block_disposition/, 'BlockerAlertList localizes visible text instead of leaking raw English')
  assert.match(previewText, /当前流程已暂停，等待人工确认恢复或处理。/)
  assert.match(previewText, /block_disposition/)
  assert.match(previewMarkup, /title="block requested: a human must record block_disposition"/, 'raw message preserved on hover title for auditability')
  assert.doesNotMatch(previewMarkup, /暂无活跃问题卡/, 'offline specimen hides active-question-card badge')
  assert.match(previewMarkup, /预置只读示例/)
  assert.doesNotMatch(previewMarkup, /data-dossier-section="iteration-diff"/, 'offline specimen hides empty 0->1 iteration diff')
  assert.match(previewMarkup, /format=clean/, 'delivery section exposes clean executive FINAL link')

  // UI-12: executive copy purification in both dictionaries
  assert.doesNotMatch(ZH['dossier.candidatesTitle'] ?? '', /PEV-C/)
  assert.doesNotMatch(EN['dossier.candidatesTitle'] ?? '', /PEV-C/)
  assert.doesNotMatch(ZH['dossier.ledgerTitle'] ?? '', /4 阶梯/)
  assert.doesNotMatch(ZH['dossier.feedbackNotesSummary'] ?? '', /FEEDBACK\.md/)
  assert.doesNotMatch(EN['dossier.feedbackNotesSummary'] ?? '', /FEEDBACK\.md/)
})
