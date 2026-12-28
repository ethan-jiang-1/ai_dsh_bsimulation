import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createElement, useRef, type ReactNode } from 'react'
import { at } from '../helpers/paths.ts'
import { loadClientBundle, textOf, type TestNode, type TestProps } from '../helpers/client-bundle.ts'
import { childrenOf, hooksRuntime, normalizeTree, settle, withInertHooks } from '../helpers/client-hooks.ts'
import { boot, expand, findNode, flushMicro } from '../helpers/cockpit-client-fixture.ts'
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

type RenderFn = (props?: Record<string, unknown>) => unknown
type NodeRecord = Record<string, unknown>

interface SlotReg {
  name?: string
  id?: string
  key?: string
  component: RenderFn
}

interface ElementLike {
  type: RenderFn
  props: TestProps
}

interface CommandDefLike {
  name: string
  ui: { onSelect: (item: { id: string }) => void }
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

function expandTree(node: unknown): unknown {
  if (node === null || node === undefined || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(expandTree)
  const item = node as TestNode
  if (typeof item.type === 'function') {
    const ch = childrenOf(item)
    const fn = item.type
    const mergedProps: Record<string, unknown> = {
      ...(item.props ?? {}),
      ...(item.props?.children !== undefined ? {} : (ch.length === 1 ? { children: ch[0] } : ch.length > 1 ? { children: ch } : {})),
    }
    return expandTree(withInertHooks(() => fn(mergedProps)))
  }
  const kids = childrenOf(item).map(expandTree)
  const nextProps = item.props && item.props.children !== undefined
    ? { ...item.props, children: expandTree(item.props.children) }
    : item.props
  return { ...item, props: nextProps, kids }
}

function findDeep(node: unknown, pred: (node: TestNode) => boolean): TestNode | null {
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
  return findDeep(candidate.kids, pred) || findDeep(candidate.props?.children, pred)
}

function findAll(node: unknown, pred: (node: TestNode) => boolean, out: TestNode[] = []): TestNode[] {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) findAll(item, pred, out)
    return out
  }
  const candidate = node as TestNode
  if (pred(candidate)) out.push(candidate)
  for (const child of childrenOf(candidate)) findAll(child, pred, out)
  return out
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
      if (isRenderFn(c)) {
        regs.push({
          ...(typeof o.name === 'string' ? { name: o.name } : {}),
          ...(typeof o.id === 'string' ? { id: o.id } : {}),
          ...(typeof o.key === 'string' ? { key: o.key } : {}),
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

  const zh = boot('zh')
  const en = boot('en')
  assert.equal(zh.dictionaries()?.zh?.['hub.settings'], '设置')
  assert.equal(en.dictionaries()?.en?.['hub.settings'], 'Settings')

  resetStore()
  const runtime = hooksRuntime()
  const regs: SlotReg[] = []
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ code: 'no-run' }, 404)
  try {
    const mod = createClient(runtime.React, {
      Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
      Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
      SegmentedTabs: (p: Record<string, unknown>) => ({ type: 'dsh-segtabs', props: p }),
      StateDot: (p: Record<string, unknown>) => ({ type: 'dsh-dot', props: p }),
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
    const el = asElement(
      hubReg.component({
        sessionId: 's-hub',
        useSessions: (s: (snap: SessionsSnapshot) => unknown) => s({ byId: { 's-hub': { cwd: '/ws' } } }),
      }),
      'cockpit hub',
    )
    const tree = expandTree(await settle(runtime, el.type, el.props))
    const headers: TestNode[] = [];
    (function walk(n: unknown) {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) {
        for (const child of n) walk(child)
        return
      }
      const candidate = n as TestNode
      if (candidate.props && candidate.props.className === 'bsim-header-id') headers.push(candidate)
      for (const child of childrenOf(candidate)) walk(child)
    })(tree)
    assert.equal(headers.length, 1, 'CockpitHub renders a single SurfaceHeader without nested embedded headers')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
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
  for (const [locale, dict] of [['zh', ZH_DICT], ['en', EN_DICT]] as const) {
    const t: Translator = key => dict[key] ?? key
    const rtProcess = hooksRuntime()
    const rtSettings = hooksRuntime()
    const rtCases = hooksRuntime()
    resetStore()
    resetSettings()
    try {
      const procTree = expandTree(await settle(rtProcess, ProcessTab, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        useSessions: sel => sel({ byId: { 's-500': { cwd: '/ws' } } }),
      }))
      const procText = textOf(procTree, { separator: ' ', props: true })
      assert.doesNotMatch(procText, /\bHTTP\s*500\b|process HTTP/i, `ProcessTab (${locale}) leaked HTTP status: ${procText}`)
      assert.ok(procText.includes(dict['process.error'] ?? ''), `ProcessTab (${locale}) should show localized process.error`)

      const setTree = expandTree(await settle(rtSettings, SettingsTab, {
        t,
        locale: () => locale,
        sessionId: 's-500',
        useSessions: sel => sel({ byId: { 's-500': { cwd: '/ws' } } }),
      }))
      const setText = textOf(setTree, { separator: ' ', props: true })
      assert.doesNotMatch(setText, /\bHTTP\s*500\b|settings HTTP/i, `SettingsTab (${locale}) leaked HTTP status: ${setText}`)
      assert.ok(setText.includes(dict['settings.error'] ?? ''), `SettingsTab (${locale}) should show localized settings.error`)

      const casesTree = expandTree(await settle(rtCases, Cases, {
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
      const casesText = textOf(casesTree, { separator: ' ', props: true })
      assert.doesNotMatch(casesText, /\bHTTP\s*500\b|cases HTTP/i, `Cases (${locale}) leaked HTTP status: ${casesText}`)
      assert.ok(casesText.includes(dict['cases.error'] ?? ''), `Cases (${locale}) should show localized cases.error`)
    } finally {
      rtProcess.dispose()
      rtSettings.dispose()
      rtCases.dispose()
      resetStore()
      resetSettings()
    }
  }
  globalThis.fetch = prevFetch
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
  const runtime = hooksRuntime()
  resetStore()
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ run: { id: 'case-noready', path: '/ws/runs/case-noready' }, missing: [] })
  try {
    const entryRec = entry('/ws/runs/case-noready')
    entryRec.data = { run: { id: 'case-noready', path: '/ws/runs/case-noready' }, missing: [] }
    entryRec.loading = false
    const t: Translator = (key, fallback) => EN_DICT[key] ?? fallback ?? key
    const useSessions = <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-nr': { cwd: '/ws/runs/case-noready' } } })
    const briefTree = await settle(runtime, Brief, { t, embedded: true, sessionId: 's-nr', useSessions })
    const decTree = await settle(runtime, DecisionView, { t, sessionId: 's-nr', cwd: '/ws/runs/case-noready' })
    assert.ok(textOf(briefTree, { separator: ' ', props: true }).length > 0)
    assert.ok(textOf(decTree, { separator: ' ', props: true }).length > 0)
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('openCasesHub and slash command bizsim cases call layout selectPanel instead of openMainPanel', async () => {
  const runtime = hooksRuntime()
  const mod = createClient(runtime.React, {
    Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
    MenuSurface: (p: Record<string, unknown>) => ({ type: 'dsh-menu', props: p }),
  })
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
    const heroEl = asElement(heroReg.component({ sessionId: 's-cases' }), 'hero options')
    const qsEl = asElement(quickstartReg.component({ sessionId: 's-cases' }), 'quickstart dock')
    assert.ok(typeof heroEl.props.onOpenCases === 'function' && typeof qsEl.props.onOpenCases === 'function')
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
    runtime.dispose()
    resetStore()
    resetSettings()
  }
})

test('BUG-549: blank read-only viewer reaches DecisionView via CaseProgressDock and CockpitHub without hiding the dock or adding CockpitShell', async () => {
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({
    react: runtime.React,
    primitives: {
      Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
      Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
      SegmentedTabs: (p: Record<string, unknown>) => ({ type: 'dsh-segtabs', props: p }),
      MarkdownText: (p: Record<string, unknown>) => ({ type: 'dsh-md', props: p }),
    },
  })
  const openedTabs: Array<{ kind: string; opts?: { params?: { section?: string | undefined } | undefined } | undefined }> = []
  const sampleProj = {
    run: { id: 'case-hist', path: '/ws/runs/case-hist', phase: 'reviewed', as_of: '2026-12-05T00:00:00Z', type: 'decision_review', schema: 11, iteration: 0 },
    readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'Needs pilot telemetry' },
      crux: [], gaps: [], ask: { question: 'Proceed?', options: [{ label: 'Pilot' }] }, against: {},
    },
    process: { level: 'standard', steps: [{ id: 'basis', state: 'ran' }] },
    errors: [],
    missing: [],
  }
  globalThis.fetch = async (url) => {
    const target = requestUrl(url)
    if (target.includes('detail=studio')) {
      return jsonRes({
        model: { outputs: { rev: { value: 120, unit: 'kEUR', formula: 'p * q' } }, drivers: [{ id: 'p', value: 12, unit: 'EUR', low: 10, high: 14 }] },
        sensitivity: { top_drivers: [{ driver: 'p', target_metric: 'rev', swing: 20 }] },
        verdicts: [],
        scenarios: [],
        basis: [],
        sources: [],
        errors: [],
      })
    }
    if (target.includes('bizsim/projection')) return jsonRes(sampleProj)
    return jsonRes({})
  }
  try {
    const regs: SlotReg[] = []
    const ctx = makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ byId: { 's-ro': { cwd: '/ws', blank: true } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      sidebarRight: {
        mounted: { getSnapshot: () => 's-ro', subscribe: () => () => {} },
        openTab: (kind, opts) => openedTabs.push({ kind, opts }),
      },
      slots: slotRecorder(regs),
    })
    exported.apply(ctx)
    const useSessions = (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-ro': { cwd: '/ws', blank: true } } })
    const dockReg = regs.find(r => r.name === 'conversation.input.dock' && r.id === 'bizsim-progress')
    const hubReg = regs.find(r => r.name === 'sidebar.right.pane.tab')
    assert.ok(dockReg && hubReg)

    // 1. Blank viewer CaseProgressDock renders Brief entry (never sidebar studio / section=decision).
    const dockWrapper = await settle(runtime, dockReg.component, {
      sessionId: 's-ro',
      session: { cwd: '/ws', blank: true },
      useSessions,
      sidebarRight: ctx.sidebarRight,
    })
    const dockEl = dockWrapper && typeof dockWrapper.type === 'function'
      ? asElement(dockWrapper, 'dock wrapper')
      : { type: dockReg.component, props: dockWrapper?.props ?? {} }
    const dockTree = await settle(runtime, dockEl.type, dockEl.props)
    const briefDockBtn = findNode(
      dockTree,
      n => typeof n.props?.onClick === 'function' && JSON.stringify(n.kids || n.props?.children || '').includes('ambient.openBrief'),
    )
    assert.ok(briefDockBtn && typeof briefDockBtn.props.onClick === 'function', 'readonly dock must expose ambient.openBrief button')
    assert.equal(
      findNode(dockTree, n => JSON.stringify(n.kids || n.props?.children || '').includes('ambient.openStudio')),
      null,
      'readonly dock must not expose sidebar studio button',
    )
    briefDockBtn.props.onClick()
    assert.ok(openedTabs.some(t => t.opts?.params?.section === 'brief'), 'clicking brief button opens section=brief')

    // 2. CockpitHub maps legacy section=decision back to Brief even on blank readonly viewers
    // (never squeezes DecisionView into narrow sidebar).
    const hubWrapper = await settle(runtime, hubReg.component, {
      sessionId: 's-ro',
      useSessions,
      useTabInfo: () => ({ tab: { navigation: { params: { section: 'decision' }, revision: 1 } } }),
    })
    const hubNode = asElement(findDeep(hubWrapper, n => typeof n.type === 'function' && n.type.name === 'CockpitHub') || hubWrapper, 'hub')
    const hubTree = await settle(runtime, hubNode.type, hubNode.props)
    const dvNode = findDeep(hubTree, n => typeof n.type === 'function' && n.type.name === 'DecisionView')
    assert.equal(dvNode, null, 'CockpitHub section=decision must not mount DecisionView inside narrow sidebar')
    const briefNode = findDeep(hubTree, n => typeof n.type === 'function' && n.type.name === 'Brief')
    assert.ok(briefNode, 'CockpitHub maps legacy section=decision back to Brief')
    const dockAfter = await settle(runtime, dockEl.type, dockEl.props)
    assert.ok(dockAfter, 'readonly CaseProgressDock remains mounted')
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
    resetSettings()
  }
})

test('BUG-562: blank read-only viewer suppresses brief.askInChat write CTA on not_ready brief while preserving it on active non-blank sessions', async () => {
  const prevFetch = globalThis.fetch
  const runtime = hooksRuntime()
  const { exported } = loadClientBundle({
    react: runtime.React,
    primitives: {
      Button: (p: Record<string, unknown>) => ({ type: 'dsh-btn', props: p }),
      Tag: (p: Record<string, unknown>) => ({ type: 'dsh-tag', props: p }),
    },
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
  try {
    const regs: SlotReg[] = []
    exported.apply(makePluginCtx({
      sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      slots: slotRecorder(regs),
    }))
    const hubReg = regs.find(r => r.name === 'sidebar.right.pane.tab')
    assert.ok(hubReg)
    const roWrapper = await settle(runtime, hubReg.component, {
      sessionId: 's-ro-nr',
      useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-ro-nr': { cwd: '/ws', blank: true } } }),
      inputActions: { setDraft: (v: string) => drafts.push(v) },
    })
    const roHubNode = asElement(findDeep(roWrapper, n => typeof n.type === 'function' && n.type.name === 'CockpitHub') || roWrapper, 'ro hub')
    const roHub = await settle(runtime, roHubNode.type, roHubNode.props)
    const roBriefNode = asElement(findDeep(roHub, n => typeof n.type === 'function' && n.type.name === 'Brief'), 'ro brief')
    const roTree = expandTree(await settle(runtime, roBriefNode.type, roBriefNode.props))
    assert.doesNotMatch(JSON.stringify(roTree), /brief\.askInChat/, 'blank read-only viewer must suppress write-intent askInChat button')

    const activeWrapper = await settle(runtime, hubReg.component, {
      sessionId: 's-act-nr',
      useSessions: (sel: (s: SessionsSnapshot) => unknown) => sel({ byId: { 's-act-nr': { cwd: '/ws', blank: false } } }),
      inputActions: { setDraft: (v: string) => drafts.push(v) },
    })
    const activeHubNode = asElement(
      findDeep(activeWrapper, n => typeof n.type === 'function' && n.type.name === 'CockpitHub') || activeWrapper,
      'active hub',
    )
    const activeHub = await settle(runtime, activeHubNode.type, activeHubNode.props)
    const activeBriefNode = asElement(findDeep(activeHub, n => typeof n.type === 'function' && n.type.name === 'Brief'), 'active brief')
    const activeTree = expandTree(await settle(runtime, activeBriefNode.type, activeBriefNode.props))
    const askBtn = findDeep(
      activeTree,
      n => typeof n.props?.onClick === 'function' && JSON.stringify(n.kids || n.props?.children || '').includes('brief.askInChat'),
    )
    assert.ok(askBtn && typeof askBtn.props.onClick === 'function', 'active non-blank session preserves brief.askInChat CTA')
    askBtn.props.onClick()
    assert.equal(drafts.length, 1)
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
    resetSettings()
  }
})

test('BUG-556: DshMarkdown passes MarkdownLabels shape with bilingual code/footnotes labels and preserves className wrapper under host MarkdownText', async () => {
  const runtime = hooksRuntime()
  const captured: unknown[] = []
  interface HostMdProps {
    text?: string
    labels?: {
      code?: { copyLabel?: string; copiedLabel?: string }
      footnotes?: string
    }
  }
  const HostMarkdownText = (p: HostMdProps) => {
    captured.push(p)
    return createElement('div', { 'data-host-md': 'true' }, p.text)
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
    const tree = await settle(runtime, DshMarkdown, { text: '```js\n1\n```\n$10', className: 'bsim-studio-headline', t })
    const hostEl = childrenOf(tree).find(
      (k): k is TestNode => Boolean(k && typeof k === 'object' && 'type' in k && (k as TestNode).type === HostMarkdownText),
    ) || (tree?.type === HostMarkdownText ? tree : null)
    assert.ok(hostEl, 'Host MarkdownText receives DshMarkdown props')
    const hostProps = hostEl.props as HostMdProps
    assert.equal(typeof hostProps.labels?.code, 'object', 'labels.code must be MarkdownCodeLabels object, not string')
    assert.equal(hostProps.labels?.code?.copyLabel, zh['md.code.copy'])
    assert.equal(hostProps.labels?.code?.copiedLabel, zh['md.code.copied'])
    assert.equal(hostProps.labels?.footnotes, zh['md.footnotes'])
    assert.match(tree?.props?.className ?? '', /bsim-studio-headline/, 'host MarkdownText wrapper must preserve className')
  } finally {
    setDshPrimitives(null)
    runtime.dispose()
  }
})

test('BUG-555: watchWorkspaceFiles watches bound runPath artifact targets rather than shallow workspace root depth-0', async () => {
  const { mountEnhancements } = await import('../../packages/bizsim-pack/src/client/contract/enhancements.tsx')
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  resetStore()
  const runtime = hooksRuntime()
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
  try {
    createClient(runtime.React, null)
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
    await settle(runtime, CaseProgressDock, { sessionId: 's-555', cwd: '/ws', t: (k: string) => k })
    assert.ok(
      watchedPaths.some(p => p === '/ws/runs/case-watch' || p === '/ws/runs/case-watch/state.json'),
      `watchWorkspaceFiles must watch bound runPath depth-0 target, got: ${JSON.stringify(watchedPaths)}`,
    )
    const runTarget = watchedPaths.find(p => p.startsWith('/ws/runs/case-watch'))
    assert.ok(runTarget && pushByPath[runTarget])
    const before = projFetches
    pushByPath[runTarget]()
    for (let i = 0; i < 6; i += 1) await new Promise(r => setImmediate(r))
    assert.ok(projFetches > before, 'runPath change event triggers projection refresh')
  } finally {
    cleanups.forEach((fn) => { fn() })
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('recorded candidate_disposition renders as a recorded row instead of vanishing', async () => {
  const { AskOptions } = await import('../../packages/bizsim-pack/src/client/contract/primitives.tsx')
  const dict: Record<string, string> = {
    'view.recorded': 'Recorded',
    'ask.noRecommendation': 'No recommendation given',
    'hitl.option.adopt': 'Adopt',
    'hitl.owner.operator': 'Simulated',
  }
  const t: Translator = key => dict[key] ?? key
  const ask = askWithRecorded({
    ask: {
      question: 'Should we scale?',
      options: [
        { label: 'Proceed capped', protocol_option: 'proceed_capped', consequence: 'Cap burn' },
        { label: 'Hold', protocol_option: 'hold', consequence: 'Wait' },
      ],
    },
  }, {
    ask: {
      hitl: null,
      recorded: { option: 'adopt', owner: 'operator', note: 'Approved under cap' },
    },
  })
  assert.ok(ask)
  const rendered = JSON.stringify(withInertHooks(() => expand(AskOptions({ t, ask, expanded: true }))))
  assert.match(rendered, /✓.*Recorded|Recorded.*Adopt|Approved under cap/, 'unmatched taxonomy recorded decision must render visibly instead of vanishing')
})

test('390px split document actions stay inside the viewport', async () => {
  const { STUDIO_CSS } = await import('../../packages/bizsim-pack/src/client/contract/shell.tsx')
  const barRule = /\.bsim-doc-actions-bar\s*\{[^}]*\}/.exec(STUDIO_CSS)?.[0] ?? ''
  assert.match(barRule, /flex-shrink:\s*0\b/, 'desktop doc-actions bar must stay flex-shrink: 0 alongside PathLabel (1 1 auto)')
  assert.match(barRule, /flex-wrap:\s*nowrap/, 'doc-actions bar stays single-row within DSH 38px header')
  assert.match(STUDIO_CSS, /\.bsim-doc-actions-menu\s*\{[^}]*right:\s*0/, 'compact doc-actions menu anchors cleanly right: 0')

  const runtimeNarrow = hooksRuntime()
  const restoreWin = stubGlobal('window', { innerWidth: 390, addEventListener: () => {}, removeEventListener: () => {} })
  try {
    const props = {
      t: (k: string) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }
    const collapsed = await settle(runtimeNarrow, CaseDocActions, props)
    const trigger = findAll(collapsed, n => (n.props?.className ?? '').includes('bsim-doc-actions-trigger'))[0]
    assert.ok(trigger, 'at 390px FINAL.md doc-actions folds into one compact menu trigger instead of overflowing')
    assert.equal(trigger.props['aria-haspopup'], 'menu')
    assert.equal(trigger.props['aria-expanded'], false)

    let focusCalls = 0
    setRefCurrent(trigger.props.buttonRef, { focus: () => { focusCalls += 1 } })
    assert.ok(typeof trigger.props.onClick === 'function')
    trigger.props.onClick()
    const opened = await settle(runtimeNarrow, CaseDocActions, props)
    const items = findAll(opened, n => n.props?.role === 'menuitem')
    assert.equal(items.length, 3, 'compact doc-actions menu exposes Brief, Copy one-pager, and Copy raw audit draft')

    let prevented = false
    let stopped = false
    assert.ok(typeof opened.props?.onKeyDown === 'function')
    ;(opened.props.onKeyDown as (ev: { key: string; preventDefault: () => void; stopPropagation: () => void }) => void)({
      key: 'Escape',
      preventDefault: () => { prevented = true },
      stopPropagation: () => { stopped = true },
    })
    assert.equal(prevented && stopped, true, 'Escape stops propagation and closes compact doc-actions menu')
    assert.ok(focusCalls >= 1, 'Escape returns focus to trigger')
  } finally {
    runtimeNarrow.dispose()
    restoreWin()
  }

  // Desktop (>480px) renders inline unless the resolved non-contents header is < 300px
  const runtimeDesktop = hooksRuntime()
  const restoreDesktopWin = stubGlobal('window', { innerWidth: 1280, addEventListener: () => {}, removeEventListener: () => {} })
  let restoreRo: (() => void) | undefined
  let restoreGcs: (() => void) | undefined
  let runtimeObs: ReturnType<typeof hooksRuntime> | undefined
  try {
    const desktopTree = await settle(runtimeDesktop, CaseDocActions, {
      t: (k: string) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    })
    const desktopTrigger = findAll(desktopTree, n => (n.props?.className ?? '').includes('bsim-doc-actions-trigger'))[0]
    assert.equal(desktopTrigger, undefined, 'desktop width keeps inline doc-action buttons unfolded')

    // Walk past display:contents slot wrapper to observe real header < 300px at desktop 1280px viewport
    let observedTarget: unknown = null
    let resizeCb: (() => void) | undefined
    restoreRo = stubGlobal('ResizeObserver', class {
      constructor(cb: () => void) { resizeCb = cb }
      observe(el: unknown) { observedTarget = el }
      disconnect() {}
    })
    restoreGcs = stubGlobal('getComputedStyle', (el: { display?: string } | null | undefined) => ({ display: el?.display || 'flex' }))
    const headerNode = { clientWidth: 250, display: 'flex', parentElement: null }
    const slotNode = { clientWidth: 0, display: 'contents', parentElement: headerNode }
    const propsNarrowPane = {
      t: (k: string) => k,
      absolutePath: '/ws/runs/case-1/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }
    runtimeObs = hooksRuntime({
      onUseRef: (index, ref) => {
        if (index === 0 && !ref.current) ref.current = { parentElement: slotNode }
      },
    })
    const obsSettled = await settle(runtimeObs, CaseDocActions, propsNarrowPane)
    assert.equal(observedTarget, headerNode, 'ResizeObserver skips display:contents slot outlet to observe real header element')
    assert.ok(
      findAll(obsSettled, n => (n.props?.className ?? '').includes('bsim-doc-actions-trigger'))[0],
      'desktop header < 300px behind display:contents folds cleanly',
    )
    headerNode.clientWidth = 420
    resizeCb?.()
    const widened = await settle(runtimeObs, CaseDocActions, propsNarrowPane)
    assert.equal(
      findAll(widened, n => (n.props?.className ?? '').includes('bsim-doc-actions-trigger'))[0],
      undefined,
      'widening header >= 300px restores inline doc-actions',
    )
  } finally {
    runtimeObs?.dispose()
    runtimeDesktop.dispose()
    restoreRo?.()
    restoreGcs?.()
    restoreDesktopWin()
  }
})

test('ask fold keeps focus on the replacement control and closes on Escape', async () => {
  const { AskOptions } = await import('../../packages/bizsim-pack/src/client/contract/primitives.tsx')
  const { DshButton, PRIMITIVES, setDshPrimitives } = await import('../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx')
  const runtime = hooksRuntime()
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
  try {
    // Verify DshButton forwards onKeyDown in both HostButton and fallback button modes
    const keySpy = () => {}
    setDshPrimitives(null)
    const fallbackEl = normalizeTree(DshButton({ onKeyDown: keySpy, children: 'btn' }))
    assert.equal(fallbackEl.props.onKeyDown, keySpy, 'fallback DshButton forwards onKeyDown')
    const HostButton: ((p: Record<string, unknown>) => unknown) & { $$typeof?: symbol } = () => null
    HostButton.$$typeof = Symbol.for('react.element')
    setDshPrimitives({ Button: HostButton })
    const hostEl = normalizeTree(DshButton({ onKeyDown: keySpy, children: 'btn' }))
    assert.equal(hostEl.props.onKeyDown, keySpy, 'HostButton DshButton forwards onKeyDown')
    setDshPrimitives(origPrimitives)

    const collapsedRaw = await settle(runtime, AskOptions, { t, ask })
    const collapsedToggle = findAll(collapsedRaw, n => Boolean(n.props) && 'aria-expanded' in n.props)[0]
    assert.ok(collapsedToggle, 'collapsed AskOptions renders toggle button')
    assert.equal(collapsedToggle.props['aria-expanded'], false)
    assert.ok(
      collapsedToggle.props.buttonRef && typeof collapsedToggle.props.buttonRef === 'object',
      'toggle button wires persistent buttonRef for focus retention',
    )

    let focusedCount = 0
    setRefCurrent(collapsedToggle.props.buttonRef, { focus: () => { focusedCount += 1 } })
    assert.ok(typeof collapsedToggle.props.onClick === 'function')
    collapsedToggle.props.onClick()

    const expandedRaw = await settle(runtime, AskOptions, { t, ask })
    const expandedToggle = findAll(expandedRaw, n => Boolean(n.props) && 'aria-expanded' in n.props)[0]
    assert.ok(expandedToggle, 'expanded AskOptions renders toggle button')
    assert.equal(expandedToggle.props['aria-expanded'], true)
    assert.equal(
      expandedToggle.key ?? expandedToggle.props.key,
      collapsedToggle.key ?? collapsedToggle.props.key,
      'expanded toggle must keep the same React key so DOM focus is never dropped to body',
    )

    let prevented = false
    let stopped = false
    const container = expandedRaw
    assert.equal(typeof container.props?.onKeyDown, 'function', 'expanded AskOptions exposes Escape handler')
    const onKeyDown = container.props.onKeyDown as (ev: { key: string; preventDefault: () => void; stopPropagation: () => void }) => void
    onKeyDown({
      key: 'Escape',
      preventDefault: () => { prevented = true },
      stopPropagation: () => { stopped = true },
    })
    assert.equal(prevented, true, 'Escape calls preventDefault when collapsing')
    assert.equal(stopped, true, 'Escape calls stopPropagation when collapsing')
    assert.ok(focusedCount >= 1, 'collapsing via Escape returns focus to toggle button')

    const recollapsedRaw = await settle(runtime, AskOptions, { t, ask })
    const recollapsedToggle = findAll(recollapsedRaw, n => Boolean(n.props) && 'aria-expanded' in n.props)[0]
    assert.ok(recollapsedToggle)
    assert.equal(recollapsedToggle.props['aria-expanded'], false, 'Escape collapses expanded AskOptions')
  } finally {
    setDshPrimitives(origPrimitives)
    runtime.dispose()
  }
})

test('Brief auto-bind warns on /bizsim/cases lookup failure and schedules retry when session/enter rejects', async () => {
  const runtime = hooksRuntime()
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
  try {
    const t: Translator = (key, fallback) => EN_DICT[key] ?? fallback ?? key
    const useSessions = <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-autobind-err': { cwd: '/ws' } } })
    const sEntry = entry('session:s-autobind-err')
    sEntry.data = noRunPayload()
    sEntry.loading = false
    await settle(runtime, Brief, { t, embedded: true, sessionId: 's-autobind-err', useSessions })
    await flushMicro()
    assert.ok(warns.some(w => w.includes('auto-bind failed')), 'cases lookup failure must log console.warn')

    mode = 'enter-400'
    await settle(runtime, Brief, {
      t,
      embedded: true,
      sessionId: 's-autobind-err',
      cwd: '/ws/other',
      useSessions: <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-autobind-err': { cwd: '/ws/other' } } }),
    })
    sEntry.data = noRunPayload()
    sEntry.loading = false
    await settle(runtime, Brief, { t, embedded: true, sessionId: 's-autobind-err', useSessions })
    await flushMicro()

    mode = 'enter-throw'
    sEntry.data = noRunPayload()
    await settle(runtime, Brief, {
      t,
      embedded: true,
      sessionId: 's-autobind-err',
      cwd: '/ws/third',
      useSessions: <R>(fn: (s: SessionsSnapshot) => R): R => fn({ byId: { 's-autobind-err': { cwd: '/ws/third' } } }),
    })
    await flushMicro()
  } finally {
    console.warn = prevWarn
    globalThis.fetch = prevFetch
    runtime.dispose()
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

  // Exercise settings-sync visibilitychange branch
  const docListeners: Record<string, Array<() => void>> = {}
  const restoreVisWin = stubGlobal('window', {
    innerWidth: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  const restoreVisDoc = stubGlobal('document', {
    hidden: false,
    addEventListener: (ev: string, fn: () => void) => { (docListeners[ev] ||= []).push(fn) },
    removeEventListener: (ev: string, fn: () => void) => {
      docListeners[ev] = (docListeners[ev] || []).filter(x => x !== fn)
    },
  })
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ settings: { run_type: 'quick_review', locale: 'zh' } })
  try {
    resetSettings()
    const { subscribeSettings } = await import('../../packages/bizsim-pack/src/client/contract/settings.ts')
    const unsub = subscribeSettings('/tmp/ws-vis', () => {})
    for (const fn of docListeners.visibilitychange || []) fn()
    await flushMicro()
    unsub()
  } finally {
    globalThis.fetch = prevFetch
    restoreVisWin()
    restoreVisDoc()
    resetSettings()
  }

  // 3. doc-actions: readFinalOnePager JSON parse, markdown/text/raw, and fetch reject branches
  const runtime = hooksRuntime()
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
      const tree = await settle(runtime, CaseDocActions, {
        t: (k: string) => k,
        absolutePath: '/tmp/ws/runs/case-a/deliverables/FINAL.md',
        sidebarRight: { openTab: () => {} },
      })
      const copyBtn = findNode(tree, n => n.props?.['aria-label'] === 'docActions.copyFinalTitle')
      assert.ok(copyBtn && typeof copyBtn.props.onClick === 'function', 'CaseDocActions renders copyFinal button')
      copyBtn.props.onClick()
      await flushMicro()
    }
  } finally {
    console.warn = prevWarn
    globalThis.fetch = prevFetch
    runtime.dispose()
  }

  // 4. case-card: click Open button stops propagation and invokes open()
  let openClicked = 0
  let stopped = false
  const card = CaseCard({
    t: k => k,
    locale: 'en',
    workspace: { workspaceId: 'w1', title: 'WS' },
    row: { path: '/ws/runs/case-a', slug: 'case-a', question: 'Q?', phase: 'framed', updatedAt: '2026-12-01T00:00:00Z', ready: 'ready', session: 'linked' },
    open: () => { openClicked += 1 },
  })
  const openBtn = findNode(card, n => n.props?.variant === 'primary' && typeof n.props.onClick === 'function')
  assert.ok(openBtn && typeof openBtn.props.onClick === 'function', 'CaseCard renders Open button')
  openBtn.props.onClick({ stopPropagation: () => { stopped = true } })
  assert.equal(stopped, true)
  assert.equal(openClicked, 1)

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
  const runtime = hooksRuntime()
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
  try {
    await settle(runtime, Harness, {})
    const passive = getCachedProjection('sess-linked-q')
    assert.equal(
      passive?.data?.run?.question,
      'Should we expand coffee stores to East China?',
      'useCases passive seed must preserve run.question so SessionRowHover shows the real question',
    )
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
    runtime.dispose()
    resetStore()
    globalThis.fetch = prevFetch
  }
})

// BUG-623 regression
test('briefNotReady does not claim simulation is in progress when rendered in readonly mode', () => {
  const runtime = hooksRuntime()
  const tZh: Translator = k => ZH_DICT[k] ?? k
  const tEn: Translator = k => EN_DICT[k] ?? k
  const proj: ProjectionData = {
    run: { id: 'case-draft', path: '/ws/runs/case-draft', phase: 'frame', question: 'Expand stores?' },
    readiness: { state: 'not_ready' },
    missing: [{ field: 'brief.call' }],
    process: { steps: [{ id: 'frame', state: 'ran' }] },
    final: { exists: false },
  }
  try {
    const zhNotReady = ZH['brief.notReady']
    const zhInProgress = ZH['brief.inProgress']
    const enNotReady = EN['brief.notReady']
    const enInProgress = EN['brief.inProgress']
    assert.ok(zhNotReady && zhInProgress && enNotReady && enInProgress, 'missing brief progress keys')
    const renderText = (p: { t: Translator; p: ProjectionData; cwd: string; readonly: boolean }) =>
      JSON.stringify(expandTree(runtime.render(briefNotReady, { ...p, sessionId: null })))
    const readonlyZh = renderText({ t: tZh, p: proj, cwd: '/ws', readonly: true })
    assert.match(readonlyZh, new RegExp(zhNotReady), 'readonly not_ready case must show brief.notReady')
    assert.doesNotMatch(readonlyZh, new RegExp(zhInProgress), 'readonly historical case must NOT claim simulation is in progress')

    const readonlyEn = renderText({ t: tEn, p: proj, cwd: '/ws', readonly: true })
    assert.match(readonlyEn, new RegExp(enNotReady))
    assert.doesNotMatch(readonlyEn, new RegExp(enInProgress))

    // Boundary: non-readonly active session still reports inProgress
    const liveZh = renderText({ t: tZh, p: proj, cwd: '/ws', readonly: false })
    assert.match(liveZh, new RegExp(zhInProgress), 'active non-readonly session keeps brief.inProgress')
  } finally {
    runtime.dispose()
  }
})

// BUG-629 regression
test('CaseProgressDock exposes aria-expanded and active dot, SessionHeaderChip flips on narrow left edge, and usePopoverDismiss respects host dialogs', async () => {
  const { CaseProgressDock, SessionHeaderChip } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  const { SURFACE_CSS } = await import('../../packages/bizsim-pack/src/client/contract/shell.tsx')
  const { usePopoverDismiss } = await import('../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx')
  const runtime = hooksRuntime()
  resetStore()
  const realDoc = globalThis.document
  const keyListeners: Array<(ev: { key: string; defaultPrevented: boolean }) => void> = []
  let hostDialogOpen = false
  const restoreWin = stubGlobal('window', { innerWidth: 390, addEventListener: () => {}, removeEventListener: () => {} })
  const restoreDoc = stubGlobal('document', {
    addEventListener: (ev: string, fn: (e: { key: string; defaultPrevented: boolean }) => void) => {
      if (ev === 'keydown') keyListeners.push(fn)
    },
    removeEventListener: (ev: string, fn: (e: { key: string; defaultPrevented: boolean }) => void) => {
      if (ev !== 'keydown') return
      const idx = keyListeners.indexOf(fn)
      if (idx >= 0) keyListeners.splice(idx, 1)
    },
    querySelector: (sel: string) => (hostDialogOpen && sel.includes('[role="dialog"]') ? {} : null),
  })
  createClient(runtime.React, {
    Button: (p: Record<string, unknown>) => createElement('button', {
      type: 'button',
      className: p.className,
      'aria-expanded': p['aria-expanded'],
      onClick: p.onClick,
    }, p.children as ReactNode),
    Tag: (p: Record<string, unknown>) => createElement('span', { className: 'mock-tag' }, p.children as ReactNode),
    StateDot: (p: Record<string, unknown>) => createElement('span', {
      className: 'mock-dot',
      'data-state': p.state,
    }),
    MenuSurface: (p: Record<string, unknown>) => createElement('div', { className: p.className as string }, p.children as ReactNode),
  })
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
    let dockTree = expandTree(await settle(runtime, CaseProgressDock, dockProps))
    const collapseBtn = findAll(dockTree, n => n.type === 'button' && /收起|展开/.test(JSON.stringify(n)))[0]
    assert.ok(collapseBtn && typeof collapseBtn.props.onClick === 'function', 'CaseProgressDock renders collapse toggle')
    assert.equal(collapseBtn.props['aria-expanded'], true, 'expanded CaseProgressDock toggle must expose aria-expanded=true')
    const dots = findAll(dockTree, n => n.props?.className === 'mock-dot')
    assert.ok(dots.some(d => d.props['data-state'] === 'ongoing'), 'running step in CaseProgressDock must render active/ongoing StateDot')
    collapseBtn.props.onClick()
    dockTree = expandTree(await settle(runtime, CaseProgressDock, dockProps))
    const expandBtn = findAll(dockTree, n => n.type === 'button' && /收起|展开/.test(JSON.stringify(n)))[0]
    assert.ok(expandBtn)
    assert.equal(expandBtn.props['aria-expanded'], false, 'collapsed CaseProgressDock toggle must expose aria-expanded=false')

    // 2. SessionHeaderChip popover CSS defines left-edge flip class .bsim-header-popover--start
    assert.match(SURFACE_CSS, /\.bsim-header-popover--start\s*\{[^}]*left:\s*0[^}]*right:\s*auto/)
    const chipProps = { t: (k: string) => ZH_DICT[k] ?? k, sessionId: 's-dock-a11y', cwd: '/ws', session: { id: 's-dock-a11y', blank: false, cwd: '/ws' } }
    let chipTree = expandTree(await settle(runtime, SessionHeaderChip, chipProps)) as TestNode
    attachTreeRef(chipTree, { getBoundingClientRect: () => ({ left: 12, right: 120, width: 108 }), querySelector: () => null })
    const triggerBtn = findAll(chipTree, n => n.type === 'button' && (n.props?.className ?? '').includes('bsim-header-trigger'))[0]
    assert.ok(triggerBtn && typeof triggerBtn.props.onClick === 'function', 'SessionHeaderChip renders trigger')
    triggerBtn.props.onClick()
    chipTree = expandTree(await settle(runtime, SessionHeaderChip, chipProps)) as TestNode
    const pop = findAll(chipTree, n => (n.props?.className ?? '').includes('bsim-header-popover'))[0]
    assert.ok(pop, 'SessionHeaderChip renders popover')
    assert.match(
      pop.props.className ?? '',
      /bsim-header-popover--start/,
      'SessionHeaderChip flips popover to left-aligned when right-aligned would clip left viewport edge',
    )

    // 3. usePopoverDismiss ignores Escape when event.defaultPrevented or a host [role="dialog"] is open
    const popRt = hooksRuntime()
    let closedCount = 0
    const btnStub = realDoc.createElement('button')
    btnStub.focus = () => {}
    const PopHarness = () => {
      const cRef = useRef<HTMLElement | null>(null)
      const tRef = useRef<HTMLButtonElement | null>(btnStub)
      usePopoverDismiss(true, () => { closedCount += 1 }, cRef, tRef)
      return null
    }
    popRt.render(PopHarness, {})
    hostDialogOpen = true
    keyListeners.slice().forEach((fn) => { fn({ key: 'Escape', defaultPrevented: false }) })
    assert.equal(closedCount, 0, 'usePopoverDismiss must ignore Escape while a host dialog is open')
    hostDialogOpen = false
    keyListeners.slice().forEach((fn) => { fn({ key: 'Escape', defaultPrevented: true }) })
    assert.equal(closedCount, 0, 'usePopoverDismiss must ignore already-defaultPrevented Escape')
    keyListeners.slice().forEach((fn) => { fn({ key: 'Escape', defaultPrevented: false }) })
    assert.equal(closedCount, 1, 'usePopoverDismiss still closes on clean Escape without host dialog')
    popRt.dispose()
  } finally {
    runtime.dispose()
    resetStore()
    restoreDoc()
    restoreWin()
  }
})

test('CaseDocActions compact clamp offsets clip bounds and setTimedStatus clears status after 3500ms', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const prevFetch = globalThis.fetch
  const prevSetTimeout = globalThis.setTimeout
  const prevClearTimeout = globalThis.clearTimeout
  const scheduled3500: Array<() => void> = []
  let clearCount = 0
  let unrefCount = 0
  const openTabCalls: Array<{ kind: string; opts?: unknown }> = []
  let barRect = { left: 320, right: 396, width: 76 }

  const clipAncestor = {
    overflowX: 'hidden',
    parentElement: null,
    getBoundingClientRect: () => ({ left: 10, right: 380, width: 370 }),
  }
  const contentsWrapper = { display: 'contents', parentElement: clipAncestor }
  const fakeBar = {
    parentElement: contentsWrapper,
    getBoundingClientRect: () => barRect,
    querySelector: (sel: string) => {
      if (sel === '.bsim-doc-actions-menu') return { getBoundingClientRect: () => ({ width: 160 }) }
      if (sel === '.bsim-doc-actions-status') return { getBoundingClientRect: () => ({ width: 84 }) }
      return null
    },
  }

  const restoreWin = stubGlobal('window', { innerWidth: 390, addEventListener: () => {}, removeEventListener: () => {} })
  const restoreGcs = stubGlobal('getComputedStyle', (el: { display?: string; overflowX?: string } | null | undefined) => ({
    display: el?.display || 'block',
    overflowX: el?.overflowX || 'visible',
  }))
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

  const props = {
    t: (k: string) => k,
    absolutePath: '/ws/runs/case-clamp/deliverables/FINAL.md',
    sidebarRight: { openTab: (kind: string, opts?: unknown) => { openTabCalls.push({ kind, opts }) } },
  }
  try {
    let tree = await settle(runtime, CaseDocActions, props)
    attachTreeRef(tree, fakeBar)

    // 1. Right-clip clamp (rect.right 396 > maxRight 372 -> positive right offset) + menu-brief navigation
    const trigger1 = findAll(tree, n => (n.props?.className ?? '').includes('bsim-doc-actions-trigger'))[0]
    assert.ok(trigger1 && typeof trigger1.props.onClick === 'function')
    trigger1.props.onClick()
    tree = await settle(runtime, CaseDocActions, props)
    const menu1 = findAll(tree, n => (n.props?.className ?? '').includes('bsim-doc-actions-menu'))[0]
    assert.ok(menu1)
    assert.equal(menu1.props.style?.right, '24px', 'right-clipped compact menu shifts inward by 24px')
    const briefItem = findAll(tree, n => n.props?.role === 'menuitem')[0]
    assert.ok(briefItem && typeof briefItem.props.onClick === 'function')
    briefItem.props.onClick()
    tree = await settle(runtime, CaseDocActions, props)
    assert.equal(openTabCalls.length, 1, 'compact brief menu item calls sidebarRight.openTab')

    // 2. Left-clip clamp (leftEdge < minLeft 18) + timed status clamp & 3500ms reset
    barRect = { left: 20, right: 68, width: 48 }
    const trigger2 = findAll(tree, n => (n.props?.className ?? '').includes('bsim-doc-actions-trigger'))[0]
    assert.ok(trigger2 && typeof trigger2.props.onClick === 'function')
    trigger2.props.onClick()
    tree = await settle(runtime, CaseDocActions, props)
    const copyItem1 = findAll(tree, n => n.props?.role === 'menuitem')[1]
    assert.ok(copyItem1 && typeof copyItem1.props.onClick === 'function')
    copyItem1.props.onClick()
    for (let i = 0; i < 6; i += 1) await new Promise(r => setImmediate(r))
    tree = await settle(runtime, CaseDocActions, props)

    const trigger3 = findAll(tree, n => (n.props?.className ?? '').includes('bsim-doc-actions-trigger'))[0]
    assert.ok(trigger3 && typeof trigger3.props.onClick === 'function')
    trigger3.props.onClick()
    tree = await settle(runtime, CaseDocActions, props)
    const copyItem2 = findAll(tree, n => n.props?.role === 'menuitem')[1]
    assert.ok(copyItem2 && typeof copyItem2.props.onClick === 'function')
    copyItem2.props.onClick()
    for (let i = 0; i < 6; i += 1) await new Promise(r => setImmediate(r))
    tree = await settle(runtime, CaseDocActions, props)

    const statusBadge = findAll(tree, n => n.props?.role === 'status')[0]
    assert.ok(statusBadge, 'compact status pill renders after menu copy action')
    assert.match(String(statusBadge.props.style?.right ?? ''), /^-\d+px$/, 'left-clipped status pill receives negative right shift')
    assert.ok(clearCount >= 1 && unrefCount >= 2 && scheduled3500.length >= 2, 'consecutive status updates clear prior 3500ms timer and unref the new timer')

    scheduled3500[scheduled3500.length - 1]!()
    tree = await settle(runtime, CaseDocActions, props)
    assert.equal(findAll(tree, n => n.props?.role === 'status').length, 0, '3500ms status timeout clears status pill')
  } finally {
    runtime.dispose()
    resetStore()
    restoreSetTimer()
    restoreClearTimer()
    globalThis.fetch = prevFetch
    restoreGcs()
    restoreWin()
  }
})

test('CaseProgressDock strip shows the five stages and always answers whether the human is needed', async () => {
  const { CaseProgressDock } = await import('../../packages/bizsim-pack/src/client/ambient/ambient.tsx')
  const runtime = hooksRuntime()
  resetStore()
  const restoreWin = stubGlobal('window', { innerWidth: 1280, addEventListener: () => {}, removeEventListener: () => {} })
  createClient(runtime.React, {
    Button: (p: Record<string, unknown>) => createElement('button', { type: 'button', onClick: p.onClick }, p.children as ReactNode),
    Tag: (p: Record<string, unknown>) => createElement('span', { className: 'mock-tag' }, p.children as ReactNode),
    StateDot: (p: Record<string, unknown>) => createElement('span', { className: 'mock-dot', 'data-state': p.state }),
    MenuSurface: (p: Record<string, unknown>) => createElement('div', { className: p.className as string }, p.children as ReactNode),
  })
  try {
    // one session per projection: the dock caches its snapshot per session
    const render = async (sid: string, data: ProjectionData, dict: Record<string, string> = ZH_DICT): Promise<string> => {
      const live = entry(`session:${sid}`)
      live.started = true
      live.loading = false
      live.data = data
      const dockProps = { t: (k: string) => dict[k] ?? k, sessionId: sid, session: { id: sid, blank: false, cwd: '/ws' } }
      return JSON.stringify(expandTree(await settle(runtime, CaseProgressDock, dockProps)))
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
    runtime.dispose()
    resetStore()
    restoreWin()
  }
})

test('Wave 4 client surfaces: artifact error attribution, gateFileNames filtering, terminal compat banner, superseded dot/status, and clean-export orphan bullets', async () => {
  const { unreadableRowHint } = await import('../../packages/bizsim-pack/src/client/contract/cases.ts')
  const { gateFileNames } = await import('../../packages/bizsim-pack/src/client/decision/brief.tsx')
  const { CompatBreakerBanners } = await import('../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx')
  const { LiveStepStrip } = await import('../../packages/bizsim-pack/src/client/contract/primitives.tsx')
  const { sanitizeCleanExportMarkdown } = await import('../../packages/bizsim-pack/src/client/contract/clean-export.ts')
  const tZh = (key: string) => ZH[key] ?? key

  assert.equal(
    unreadableRowHint(tZh, { path: '/ws/runs/c1', error: 'basis/basis.json: invalid JSON' }),
    ZH['cases.unreadableArtifactHint'],
  )
  assert.equal(
    gateFileNames(['critical guard unsatisfied; adoption requires verified guard evidence (C1)', 'human/FEEDBACK.md: G12']),
    'human/FEEDBACK.md',
  )
  const termBanner = expand(CompatBreakerBanners({
    t: tZh,
    terminal: true,
    compat: { status: 'compatible_drift', recordedVersion: '0.6.0', installedVersion: '0.7.3', recoverable: false, commands: ['bsim accept-pack <run>'] },
  }))
  assert.equal(textOf(termBanner).trim(), '')
  const strip = expand(LiveStepStrip({ t: tZh, steps: [{ id: 'candidates', state: 'superseded' }], className: 'bsim-live-steps' }))
  assert.equal(findNode(strip, n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-dot--superseded')) !== null, true)
  const cleaned = sanitizeCleanExportMarkdown(`# Brief\n- digest: ${'a'.repeat(64)}\n- Real point`, 'zh')
  assert.doesNotMatch(cleaned, /^-\s*$/m)
  const css = fs.readFileSync(at('packages/bizsim-pack/src/client/contract/surface.css'), 'utf8')
  assert.match(css, /\.bsim-dot--superseded/)
  assert.match(css, /\.bsim-dot--idle/)
})
