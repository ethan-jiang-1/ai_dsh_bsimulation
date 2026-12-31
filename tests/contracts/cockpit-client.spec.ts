import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import * as React from 'react'
import type * as ts from 'typescript'
import { PHASES, RUN_TYPES } from '../../packages/bizsim-pack/src/lib/state.ts'
import { DECISION_TYPES } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { ROOT, at } from '../helpers/paths.ts'
import { BUNDLE, loadClientBundle } from '../helpers/client-bundle.ts'
import {
  bootClient,
  flushMicro,
  mountReal,
  renderMarkup,
  type MountedReal,
} from '../helpers/real-react.ts'

const PACKAGE = at('packages/bizsim-pack/package.json')
import {
  getCachedProjection,
  hasAutoOpenedSession,
  load,
  markAutoOpenedSession,
  resetStore,
  store,
  subscribe,
} from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { settingsCache, settingsEntry } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { askOptions, askWithRecorded, formatCausalQuantity } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { BizSimHeroMark } from '../../packages/bizsim-pack/src/client/contract/helpers.tsx'
import { GUIDE_ID, GuideFooter, GuidePage, createGuide } from '../../packages/bizsim-pack/src/client/intake/guide.tsx'
import { DECISION_OPTIONS } from '../../packages/bizsim-pack/src/lib/decisions.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import type {
  ClientPluginContext,
  ProjectionData,
  ProjectionViewState,
  RunSettings,
  Translator,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'

type InjectFn = (sessionId: string) => Record<string, unknown>
type SlotComponent = React.ComponentType<Record<string, unknown>>

interface SlotReg {
  name?: string
  key?: string
  component: SlotComponent
}

interface RecordedReq {
  url: string
  body: { mode?: string; candidates?: string[]; [key: string]: unknown }
}

const loadBundle = () => loadClientBundle().exported

function renderDom(node: React.ReactNode): HTMLDivElement {
  const el = document.createElement('div')
  el.innerHTML = renderMarkup(React.createElement(React.Fragment, null, node))
  return el
}

function domText(node: Node, { separator = ' ' }: { separator?: string } = {}): string {
  const parts: string[] = []
  const walk = (curr: Node): void => {
    if (curr.nodeType === Node.TEXT_NODE) {
      const val = curr.textContent ?? ''
      if (val) parts.push(val)
      return
    }
    if (curr.nodeType !== Node.ELEMENT_NODE) return
    for (const child of curr.childNodes) walk(child)
  }
  walk(node)
  return separator === ' ' ? parts.join(' ').replace(/\s+/g, ' ').trim() : parts.join(separator)
}

function renderText(node: React.ReactNode, opts?: { separator?: string }): string {
  return domText(renderDom(node), opts)
}

const ZH_DICT: Record<string, string> = ZH
const EN_DICT: Record<string, string> = EN

function isInjectFn(value: unknown): value is InjectFn {
  return typeof value === 'function'
}

function isCallable(value: unknown): value is () => void {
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

async function mountSlot(reg: SlotReg, props: Record<string, unknown>): Promise<MountedReal> {
  return mountReal(React.createElement(reg.component, props))
}

function makeOpenCaseCtx(overrides: Partial<ClientPluginContext>): ClientPluginContext {
  return {
    locale: {
      bind: () => key => key,
      register: () => () => {},
    },
    effect: (fn) => { fn() },
    slots: {
      inject: () => () => {},
      register: () => () => {},
    },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    ...overrides,
  }
}

function listClientFiles(dir: string): string[] {
  const files: string[] = []
  const walk = (d: string): void => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/\.(ts|tsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(full)
    }
  }
  walk(dir)
  return files
}

function collectDshButtons(root: ParentNode, skipHeaderTrigger = false): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('button[data-dsh-btn="true"]')].filter(
    btn => !skipHeaderTrigger || !btn.className.includes('bsim-header-trigger'),
  )
}

function asLegacySettings(raw: Record<string, string | number | null>): RunSettings {
  return JSON.parse(JSON.stringify(raw)) as RunSettings
}

test('the pack declares the client bundle and its package edges', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8')) as {
    exports: Record<string, string>
    dsh: { client: { platform: string; inject: string[] } }
  }
  assert.equal(pkg.exports['./client'], './lib/client.js')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-renderer'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-api-workspace-controller'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-workspace'))
})

test('formatCausalQuantity keeps compound currency and ratio period qualifiers', () => {
  const tZh: Translator = key => ZH[key] ?? key
  assert.equal(formatCausalQuantity(694000, 'CNY/month', 'zh', tZh), '69.4 万 CNY/month')
  assert.equal(formatCausalQuantity(0.05, 'ratio/month', 'zh', tZh), '5.0%/month')
  assert.equal(formatCausalQuantity(3600, 'CNY/(customer*month)', 'zh', tZh), '3,600 CNY/(customer*month)')
})

test('the client registers one unified BizSim tab, left-sidebar Cases hub, and chips', () => {
  const b = bootClient()
  assert.deepEqual(b.exported.inject, ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces'])
  assert.equal(b.types.length, 1)
  assert.deepEqual(b.types.map(entry => entry.id), ['dsh-bizsim-pack'])
  assert.deepEqual(b.types.map(entry => entry.kind), ['bizsim-cockpit'])
  const cockpitType = b.type('dsh-bizsim-pack')
  assert.ok(cockpitType)
  const guide0 = cockpitType.guide[0]
  assert.ok(guide0)
  assert.equal(cockpitType.title(''), 'BizSim', 'the product tab keeps the product name in zh')
  assert.equal(guide0.title(), '商业决策简报')
  assert.equal(guide0.description(), '决策简报')
  assert.deepEqual(b.registrations.map(entry => entry.name), [
    'sidebar.brand.mark',
    'sidebar.brand.name',
    'conversation.hero.brand.mark',
    'bizsim.studio.lab',
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'sidebar.panellist',
    'main',
    'sidebar.footer.action',
    'main',
    'conversation.input.left',
    'conversation.input.left',
    'conversation.view',
    'conversation.session.header.utilities',
    'conversation.input.dock',
    'conversation.input.dock',
    'conversation.input.placeholder',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'tool.call.toolview',
    'sidebar.right.tab.document.actions',
    'sidebar.session.row.leading',
    'sidebar.session.row.hover',
    'conversation.chat.turnTail',
    'conversation.hero.options',
  ])
  assert.equal(typeof guide0.icon, 'function', 'dsh-bizsim-pack Start guide entry must supply a compass icon')
  const iconSvg = guide0.icon({ size: 22 })
  assert.equal(iconSvg.type, 'svg')
  assert.equal(iconSvg.props.width, 22)
  assert.match(JSON.stringify(iconSvg), /currentColor/)
  const panellist = b.registrations.find(reg => reg.name === 'sidebar.panellist')
  assert.ok(panellist && panellist.label)
  assert.equal(panellist.id, 'dsh-bizsim-cases')
  assert.equal(panellist.label(), '案件', 'the Cases panellist label must be localized in zh')
  const panellistSvg = renderDom(React.createElement(panellist.component as SlotComponent, { size: 18 })).querySelector('svg')
  assert.ok(panellistSvg)
  assert.equal(panellistSvg.getAttribute('width'), '18')
  const mainHub = b.registrations.find(reg => reg.name === 'main')
  assert.ok(mainHub)
  assert.equal(mainHub.key, 'dsh-bizsim-cases')
  assert.deepEqual(
    b.registrations.filter(item => item.name === 'sidebar.right.pane.tab').map(item => item.key),
    ['dsh-bizsim-pack'],
  )
  const chipTitles = b.registrations.filter(item => item.name === 'sidebar.right.pane.tab.title')
  assert.deepEqual(chipTitles.map(item => item.key), ['dsh-bizsim-pack'])
  assert.ok(chipTitles[0])
  assert.equal(renderText(chipTitles[0].component(), { separator: '' }), 'BizSim')
  assert.doesNotMatch(b.source, /['"]BizSim Cases['"]/, 'the Cases title must come from the dictionary, not a literal')
  assert.match(b.source, /t\(['"]cases\.title['"]\)/)
  assert.match(b.source, /t\(['"]tab\.title['"]\)/)
  assert.match(b.source, /t\(['"]tab\.guide['"]\)/)
  assert.doesNotMatch(b.source, /ask_user_question|\bruns\//, 'the tab is read-only and never scans a runs root')
})

test('the cockpit tab is discoverable and carries the next HITL ask', () => {
  const b = bootClient()
  const cockpitType = b.type('dsh-bizsim-pack')
  assert.ok(cockpitType && cockpitType.guide[0])
  const guide = cockpitType.guide[0]
  assert.equal(guide.title(), '商业决策简报')
  assert.equal(guide.description(), '决策简报')
  const ask = {
    question: 'Which route?',
    hitl: { type: 'review_route' },
    options: [
      { label: 'Finalize', protocol_option: 'finalize', consequence: 'Close the case' },
      { label: 'Stop', protocol_option: 'stop', consequence: 'Stay reviewed' },
      { label: 'Candidates', protocol_option: 'candidates', consequence: 'Add PEV-C' },
      { label: 'Other', protocol_option: 'other', consequence: 'Not recommended' },
    ],
    recommended: 'finalize',
    recorded: null,
  }
  const folded = b.exported.askOptions(ask, false, 3)
  assert.equal(folded.total, 4)
  assert.equal(folded.items.length, 3)
  assert.equal(folded.hidden, 1)
  assert.equal(folded.items[0]?.label, 'Finalize')
  assert.equal(folded.items[0]?.consequence, 'Close the case')
  assert.equal(folded.items[0]?.recommended, true)
  assert.equal(folded.items[1]?.recommended, false)
  const expanded = b.exported.askOptions({ ...ask, recorded: { option: 'stop' } }, true, 3)
  assert.equal(expanded.items.length, 4)
  assert.equal(expanded.hidden, 0)
  assert.equal(expanded.items[1]?.recorded, true)
  const empty = b.exported.askOptions({ options: [], recommended: null }, false, 3)
  assert.equal(empty.recommended, null)
  assert.equal(empty.items.length, 0)
})

test('the client registers one Decision view and its session-local injection', () => {
  const b = bootClient('zh', { sessionId: 'session-1', cwd: '/tmp/case' })
  const views = b.registrations.filter(entry => entry.name === 'conversation.view')
  assert.equal(views.length, 1)
  const [view] = views
  assert.ok(view && view.label)
  assert.equal(view.id, 'bizsim-decision')
  assert.equal(view.order, 20)
  assert.equal(view.locale, 'bizsim')
  assert.equal(view.label(), '决策台')
  assert.ok(isInjectFn(view.inject))
  const injected = view.inject('session-1')
  assert.equal(injected.cwd, '/tmp/case')
  assert.equal(typeof injected.t, 'function')
  assert.doesNotMatch(b.source, /Open full case|uiConversation|activate\(/, 'the sidebar must not promise a view selection it cannot perform')
})

test('guide is a labelled footer action with a separate worked example and no simulated controls', async () => {
  const dailyContrib = 26 * 30 * 0.64
  const monthlyMargin = 240 * dailyContrib - 75000
  const breakEvenCups = Math.ceil(75000 / dailyContrib)
  const targetCups = Math.ceil((850000 / 14 + 75000) / dailyContrib)
  const gapCups = targetCups - 240
  const paybackMonths = Math.round(850000 / monthlyMargin)
  assert.equal(monthlyMargin, 44808)
  assert.equal(breakEvenCups, 151)
  assert.equal(targetCups, 272)
  assert.equal(gapCups, 32)
  assert.equal(paybackMonths, 19)

  for (const lang of ['zh', 'en'] as const) {
    const b = bootClient(lang)
    const footer = b.registration('sidebar.footer.action')
    const guide = b.registrations.find(r => r.name === 'main' && r.key === GUIDE_ID)
    assert.ok(footer && guide)
    const label = lang === 'zh' ? '推演原理与示例' : 'How it works & example'
    const wideFooter = await mountReal(React.createElement(footer.component as SlotComponent, { wide: true }))
    const iconFooter = await mountReal(React.createElement(footer.component as SlotComponent, { wide: false }))
    const pageMounted = await mountReal(React.createElement(guide.component as SlotComponent))
    try {
      assert.equal(domText(wideFooter.container), label)
      assert.equal(iconFooter.container.querySelector('button')?.getAttribute('aria-label'), label)
      const body = domText(pageMounted.container)
      assert.ok(pageMounted.container.querySelector('[data-guide-pipeline="true"]'))
      assert.equal(pageMounted.container.querySelectorAll('[data-guide-gate]').length, 5)
      assert.equal(pageMounted.container.querySelectorAll('[data-guide-specimen]').length, 3)
      assert.equal(pageMounted.container.querySelector('[data-guide-causal-diagram="true"]'), null)
      assert.doesNotMatch(body, /咖啡店|44,808/)
      assert.match(body, lang === 'zh' ? /核对依据/ : /Basis & Freeze/)
      assert.match(body, lang === 'zh' ? /诚实边界/ : /Honest boundary/)
      assert.equal(pageMounted.container.querySelector('input'), null)
    } finally {
      await pageMounted.unmount()
      await iconFooter.unmount()
      await wideFooter.unmount()
    }
  }
})

test('guide footer dot matrix, idempotent open, storage fallback, layout failure, and cold-start hero link', async () => {
  const prevFetch = globalThis.fetch
  const prevStorage = window.localStorage
  const t: Translator = (key) => {
    const dict: Record<string, string> = {
      'guide.title': '推演原理与示例',
      'guide.link': '原理与案例 ↗',
      'guide.unavailable': '暂时无法打开示例，请稍后重试。草稿未发送。',
      'guide.back': '← 返回',
      'guide.disclosure': '示意数据',
      'guide.question': '问题',
      'guide.subtitle': '说明',
      'guide.result': '结果',
      'guide.summary': '摘要',
      'guide.input': '输入',
      'guide.check': '推演',
      'guide.output': '输出',
      'guide.limit': '不等于净现金流',
      'guide.methodsTitle': '4 条硬约束',
      'intake.v7.demoTitle': '试看真实案例',
    }
    return dict[key] ?? key
  }
  const hasDot = (root: ParentNode): boolean => Boolean(root.querySelector('.bsim-guide-dot'))
  const hasAlert = (root: ParentNode): boolean => Boolean(root.querySelector('[role="alert"]'))
  const clickFirstButton = async (root: ParentNode): Promise<void> => {
    const btn = root.querySelector('button')
    assert.ok(btn, 'expected clickable button')
    await React.act(async () => { btn.click() })
  }
  const makeWs = (paths: string[]) => ({
    list: {
      getSnapshot: () => ({ items: paths.map((p, i) => ({ workspaceId: `w${i}`, path: p, title: p })), phase: 'ready' }),
      subscribe: () => () => {},
    },
  })
  const mountedList: MountedReal[] = []
  const mountTracked = async (el: React.ReactElement): Promise<MountedReal> => {
    const m = await mountReal(el)
    mountedList.push(m)
    return m
  }

  try {
    setDshPrimitives(null)
    window.localStorage.clear()
    resetStore()

    // 1. Missing or throwing layout.selectPanel reports alert and never marks viewed
    const missingGuide = createGuide(() => undefined)
    assert.equal(missingGuide.open(), false)
    assert.equal(missingGuide.snapshot().viewed, false)
    assert.equal(window.localStorage.getItem('bizsim.guide.viewed'), null)

    const throwingGuide = createGuide(() => ({
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel: () => { throw new Error('boom') },
    }))
    const footMounted = await mountTracked(
      React.createElement(GuideFooter, { guide: throwingGuide, t, wide: true, workspaces: makeWs([]) }),
    )
    assert.equal(hasAlert(footMounted.container), false)
    await clickFirstButton(footMounted.container)
    assert.equal(throwingGuide.snapshot().viewed, false)
    assert.equal(hasAlert(footMounted.container), true)

    // 2. Loading, empty paths, error fetch, and existing cases all suppress the dot
    globalThis.fetch = async () => new Response(JSON.stringify({ cases: [{ path: '/ws', runs: [{ slug: 'c1' }] }] }), { status: 200 })
    const selectCalls: Array<string | null> = []
    let activePanel: string | null = null
    const okGuide = createGuide(() => ({
      panelInfo: { getSnapshot: () => ({ activePanelId: activePanel }) },
      selectPanel: (id) => { selectCalls.push(id); activePanel = id },
    }))
    const noWsFoot = await mountTracked(React.createElement(GuideFooter, { guide: okGuide, t, wide: true, workspaces: makeWs([]) }))
    assert.equal(hasDot(noWsFoot.container), false)
    const populatedWs = makeWs(['/ws'])
    const popFoot = await mountTracked(React.createElement(GuideFooter, { guide: okGuide, t, wide: true, workspaces: populatedWs }))
    assert.equal(hasDot(popFoot.container), false)
    await React.act(async () => { await flushMicro() })
    assert.equal(hasDot(popFoot.container), false)

    resetStore()
    globalThis.fetch = async () => new Response('fail', { status: 500 })
    const errWs = makeWs(['/ws-err'])
    const errFoot = await mountTracked(React.createElement(GuideFooter, { guide: okGuide, t, wide: true, workspaces: errWs }))
    await React.act(async () => { await flushMicro() })
    assert.equal(hasDot(errFoot.container), false)

    // 3. Confirmed zero cases + unread shows dot; open clears dot and dedupes repeated calls
    resetStore()
    globalThis.fetch = async () => new Response(JSON.stringify({ cases: [{ path: '/ws-empty', runs: [] }] }), { status: 200 })
    const emptyWs = makeWs(['/ws-empty'])
    const emptyFoot = await mountTracked(React.createElement(GuideFooter, { guide: okGuide, t, wide: true, workspaces: emptyWs }))
    await vi.waitFor(() => {
      assert.equal(hasDot(emptyFoot.container), true)
    })
    await React.act(async () => {
      assert.equal(okGuide.open(), true)
      assert.equal(okGuide.open(), true)
    })
    assert.deepEqual(selectCalls, [GUIDE_ID], 'duplicate open must not issue redundant selectPanel calls')
    assert.equal(window.localStorage.getItem('bizsim.guide.viewed'), '1')
    assert.equal(hasDot(emptyFoot.container), false)

    // Result mode has zero <input> controls too
    await React.act(async () => {
      assert.equal(okGuide.preview(), true)
    })
    assert.equal(okGuide.snapshot().result, true)
    const resultMounted = await mountTracked(React.createElement(GuidePage, { guide: okGuide, t }))
    assert.equal(resultMounted.container.querySelector('input'), null)

    // 4. Off-panel back() is a no-op and failed open() leaves origin/trigger intact
    await React.act(async () => {
      assert.equal(okGuide.back(), true)
      assert.equal(okGuide.back(), false, 'back() while off-panel must return false')
    })
    let shouldThrow = true
    let activeFail: string | null = 'origin-panel'
    const guardedGuide = createGuide(() => ({
      panelInfo: { getSnapshot: () => ({ activePanelId: activeFail }) },
      selectPanel: (id) => {
        if (shouldThrow) throw new Error('blocked')
        activeFail = id
      },
    }))
    assert.equal(guardedGuide.open(), false)
    assert.equal(activeFail, 'origin-panel')
    shouldThrow = false
    assert.equal(guardedGuide.open(), true)
    assert.equal(guardedGuide.back(), true)
    assert.equal(activeFail, 'origin-panel')

    // 5. Storage failure falls back cleanly to in-memory viewed flag when previewing
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => { throw new Error('denied') },
        setItem: () => { throw new Error('denied') },
      },
    })
    const privateGuide = createGuide(() => ({
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel: () => {},
    }))
    assert.equal(privateGuide.snapshot().viewed, false)
    assert.equal(privateGuide.preview(), true)
    assert.equal(privateGuide.snapshot().viewed, true)

    // 5. Cold-start hero mark exposes text guide link when no sessionId is present
    let coldOpens = 0
    const heroMounted = await mountTracked(React.createElement(BizSimHeroMark, {
      t,
      trackPreset: true,
      onOpenGuide: () => { coldOpens += 1; return true },
    }))
    const startSpan = heroMounted.container.querySelector('.bsim-guide-start')
    assert.ok(startSpan, 'cold-start hero must render fallback guide link')
    await clickFirstButton(startSpan)
    assert.equal(coldOpens, 1)
  } finally {
    for (const m of mountedList.reverse()) await m.unmount()
    Object.defineProperty(window, 'localStorage', { configurable: true, value: prevStorage })
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('the client identifies the pack in the sidebar without owning the document title', () => {
  const b = bootClient()
  const brands = b.registrations.filter(entry =>
    entry.name === 'sidebar.brand.mark' || entry.name === 'sidebar.brand.name' || entry.name === 'conversation.hero.brand.mark')
  assert.deepEqual(brands.map(entry => entry.name), ['sidebar.brand.mark', 'sidebar.brand.name', 'conversation.hero.brand.mark'])
  assert.deepEqual(brands.map(entry => entry.priority), [-1, -1, -1], 'npm release hosts register their brand at priority 0; shadow it explicitly')
  const brandName = b.registration('sidebar.brand.name')
  const heroBrandMark = b.registration('conversation.hero.brand.mark')
  assert.ok(brandName && heroBrandMark)
  assert.equal(renderText(React.createElement(brandName.component as SlotComponent), { separator: '' }), '商业推演 · BizSim')
  const enBrand = bootClient('en').registration('sidebar.brand.name')
  assert.ok(enBrand)
  assert.equal(renderText(React.createElement(enBrand.component as SlotComponent), { separator: '' }), 'BizSim')
  const heroMarkDom = renderDom(React.createElement(heroBrandMark.component as SlotComponent, { size: 34, className: 'host-fish' }))
  const heroRoot = heroMarkDom.querySelector('[data-bizsim-hero-mark]')
  assert.ok(heroRoot)
  assert.equal(heroRoot.getAttribute('data-bizsim-hero-mark'), '')
  const heroSvg = heroRoot.querySelector('svg')
  assert.ok(heroSvg)
  assert.equal(heroSvg.getAttribute('width'), '34')
  assert.equal(heroSvg.getAttribute('class'), null, 'hero compass omits fish-swim class')
  assert.equal(
    b.registrations.some(entry => entry.name.startsWith('conversation.hero.')
      && entry.name !== 'conversation.hero.brand.mark'
      && entry.name !== 'conversation.hero.options'),
    false,
  )
  assert.match(b.source, /currentColor/)
  assert.doesNotMatch(b.source, /document\.title/)
})

test('Chinese copy translates prose and keeps identifiers in English', () => {
  const zh = bootClient('zh')
  const en = bootClient('en')
  const dictionaries = zh.dictionaries()
  assert.ok(dictionaries?.zh && dictionaries?.en)
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort())
  assert.equal(dictionaries.zh['view.decision'], '决策台')
  assert.equal(dictionaries.en['view.decision'], 'Decision Desk')
  assert.equal(dictionaries.zh['brief.final'], '完整决策简报')
  assert.equal(dictionaries.en['brief.final'], 'Full Decision Brief')
  assert.equal(dictionaries.zh['view.evidence'], '证据')
  assert.equal(dictionaries.zh['view.recorded'], '已记录')
  assert.equal(dictionaries.zh['cases.open'], '打开')
  assert.equal(dictionaries.en['cases.open'], 'Open')
  assert.equal(dictionaries.zh['cases.title'], '案件')
  assert.equal(dictionaries.en['cases.title'], 'Cases')
  assert.equal(dictionaries.zh['phase.intake'], '立项')
  assert.equal(dictionaries.en['phase.intake'], 'Intake')
  assert.equal(zh.registration('sidebar.panellist')?.label?.(), '案件')
  assert.equal(en.registration('sidebar.panellist')?.label?.(), 'Cases')
  assert.equal(dictionaries.zh['process.title'], '过程')
  assert.equal(dictionaries.en['process.title'], 'Process')
  assert.equal(dictionaries.zh['hub.brief'], '简报')
  assert.equal(dictionaries.en['hub.brief'], 'Brief')
})

test('the process tab is read-only and does not poll', () => {
  const b = bootClient()
  const hubType = b.type('dsh-bizsim-pack')
  assert.ok(hubType)
  assert.equal(hubType.title(''), 'BizSim')
  assert.equal(b.dictionaries()?.zh?.['process.title'], '过程')
  assert.match(b.source, /projectionUrl\([A-Za-z]+,\s*['"]process['"]\)|detail=process/)
  const processHook = b.source.slice(b.source.indexOf('function useProcess'), b.source.indexOf('function useCases'))
  assert.ok(processHook.length > 0, 'the bundle must keep a useProcess hook')
  assert.doesNotMatch(processHook, /POLL_MS|setTimeout|schedule\(/, 'the process detail must not ride the 2s poll')
  assert.doesNotMatch(b.source, /ask_user_question/, 'the client must not answer HITL')
  assert.doesNotMatch(b.source, /\bruns\//, 'the client must not scan a runs root')
})

test('the cases page opens a lead session through the public services', async () => {
  const exported = loadBundle()
  assert.equal(typeof exported.openCase, 'function')
  const calls: unknown[] = []
  const opened: string[] = []
  const ctx = makeOpenCaseCtx({
    sessions: {
      create: (options) => {
        calls.push(options)
        return Promise.resolve('session-new')
      },
    },
    get: name => name === 'uiWorkspace' ? { openSession: (sessionId: string) => { opened.push(sessionId) } } : undefined,
  })
  const sessionId = await exported.openCase(ctx, 'workspace-1')
  assert.equal(sessionId, 'session-new')
  assert.deepEqual(calls, [{ workspaceId: 'workspace-1', agentPreset: 'lead' }])
  assert.deepEqual(opened, ['session-new'])

  const rejected: string[] = []
  await assert.rejects(
    exported.openCase(makeOpenCaseCtx({
      sessions: { create: () => Promise.reject(new Error('workspace refused')) },
      get: () => ({ openSession: (id: string) => { rejected.push(id) } }),
    }), 'workspace-2'),
    /workspace refused/,
  )
  assert.deepEqual(rejected, [], 'a refused creation must not open a session')
})

test('opening an owned case asks the host for a view, not a rebind', async () => {
  const exported = loadBundle()
  const requests: RecordedReq[] = []
  const previous = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const parsed = typeof options.body === 'string' ? (JSON.parse(options.body) as RecordedReq['body']) : {}
    requests.push({ url: requestUrl(url), body: parsed })
    return jsonRes({ run: '/ws/runs/case-a' })
  }
  try {
    const opened: string[] = []
    const ctx = makeOpenCaseCtx({
      sessions: { create: () => Promise.resolve('session-new') },
      get: name => name === 'uiWorkspace' ? { openSession: (id: string) => opened.push(id) } : undefined,
    })
    const sessionId = await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-a', { view: true })
    assert.equal(sessionId, 'session-new')
    assert.deepEqual(requests.map(request => request.body.mode), ['view'])
    assert.deepEqual(opened, ['session-new'])

    requests.length = 0
    await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-b')
    assert.deepEqual(requests.map(request => request.body.mode), ['bind'])
  } finally {
    globalThis.fetch = previous
  }
})

test('the cases page opens a transient viewer session', async () => {
  const exported = loadBundle()
  const created: unknown[] = []
  const opened: string[] = []
  const requests: RecordedReq[] = []
  const previous = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const parsed = typeof options.body === 'string' ? (JSON.parse(options.body) as RecordedReq['body']) : {}
    requests.push({ url: requestUrl(url), body: parsed })
    return jsonRes({ run: '/ws/runs/case-a' })
  }
  try {
    const ctx = makeOpenCaseCtx({
      sessions: {
        create: (options) => {
          created.push(options)
          return Promise.resolve('session-viewer')
        },
      },
      get: name => name === 'uiWorkspace'
        ? { openSession: (id: string) => opened.push(id) }
        : undefined,
    })
    const sessionId = await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-a', {
      view: true,
      workspacePath: '/ws',
    })
    assert.equal(sessionId, 'session-viewer')
    assert.deepEqual(
      created,
      [{ workspaceId: 'workspace-1', agentPreset: 'lead' }],
      'a viewer attaches to its known workspaceId so DSH keeps the composer active',
    )
    assert.deepEqual(requests.map(request => request.body.mode), ['view'])
    assert.deepEqual(opened, ['session-viewer'])

    created.length = 0
    await exported.openCase(ctx, null, '/ws/runs/case-a', { view: true, workspacePath: '/ws' })
    assert.deepEqual(created, [{ cwd: '/ws', agentPreset: 'lead' }], 'falls back to cwd only when workspaceId is absent')
    const source = fs.readFileSync(BUNDLE, 'utf8')
    assert.match(source, /workspacePath: item\.workspace\.path/, 'the Cases surface must pass the workspace path')
  } finally {
    globalThis.fetch = previous
  }
})

test('the cases page offers prior blank workspace members for retirement', async () => {
  const exported = loadBundle()
  const requests: RecordedReq[] = []
  const archivedCalls: string[] = []
  const previous = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const parsed = typeof options.body === 'string' ? (JSON.parse(options.body) as RecordedReq['body']) : {}
    requests.push({ url: requestUrl(url), body: parsed })
    return jsonRes({ run: '/ws/runs/case-a', retired: ['session-stale'] })
  }
  try {
    const summaries = {
      'session-other-run': { id: 'session-other-run', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-b' } },
      'session-stale': { id: 'session-stale', blank: true, cwd: '/ws', projectionValues: { workingDirectory: '/ws/runs/case-a' } },
      'session-owner': { id: 'session-owner', blank: false, cwd: '/ws' },
      'session-other-ws': { id: 'session-other-ws', blank: true, cwd: '/elsewhere' },
      'session-viewer': { id: 'session-viewer', blank: true, cwd: '/ws' },
    }
    const ctx = makeOpenCaseCtx({
      sessions: {
        create: () => Promise.resolve('session-viewer'),
        list: { getSnapshot: () => ({ ids: Object.keys(summaries), byId: summaries }) },
      },
      workspaces: {
        list: {
          getSnapshot: () => ({
            items: [{
              workspaceId: 'workspace-1',
              path: '/ws',
              sessionIds: ['session-other-run', 'session-stale', 'session-owner', 'session-viewer'],
            }],
            archivedSessionIds: ['session-archived'],
          }),
        },
        archiveSession: (id) => {
          archivedCalls.push(id)
          return Promise.resolve()
        },
      },
      get: name => name === 'uiWorkspace' ? { openSession: () => {} } : undefined,
    })
    await exported.openCase(ctx, 'workspace-1', '/ws/runs/case-a', { view: true })
    const enter = requests.find(request => request.url === 'bizsim/session/enter')
    assert.ok(enter)
    assert.deepEqual(
      enter.body.candidates,
      ['session-stale', 'session-other-run'],
      'the run-matched member comes first; another workspace and the new viewer are never offered',
    )
    assert.deepEqual(archivedCalls, ['session-stale'], 'the client syncs the host retirement into its own archive set')
  } finally {
    globalThis.fetch = previous
  }
})

test('the cases page posts only bounded workspace paths and never scans a runs root', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(source, /MAX_CASE_PATHS = 50|paths\.length === 50/)
  const fetches = [...source.matchAll(/fetch\((['"`])([^'"`$]+?)(?:\$\{|\1)/g)].map(match => match[2])
  assert.deepEqual([...new Set(fetches)].sort(), [
    'bizsim/case/accept-pack',
    'bizsim/cases',
    'bizsim/final?run=',
    'bizsim/intake/import',
    'bizsim/methods',
    'bizsim/projection?specimen=',
    'bizsim/run-settings',
    'bizsim/run-settings?workspace=',
    'bizsim/session/enter',
    'bizsim/specimens',
    'bizsim/workspace',
    'bizsim/workspace/default',
  ])
  assert.doesNotMatch(source, /\/?bizsim\/cases\/new|\bonCreate\b|\bcreateNewCase\b/, 'the shipped UI bundle must not expose bizsim/cases/new, dead onCreate, or createNewCase')
  assert.match(source, /['"`]bizsim\/projection\?run=/, 'the projection helper still builds the document-relative run form')
  assert.match(source, /['"`]bizsim\/projection\?session=/, 'and the document-relative session form')
  assert.equal((source.match(/method:\s*['"]POST['"]/g) ?? []).length, 8)
  assert.doesNotMatch(source, /method:\s*['"](?:PUT|PATCH|DELETE)['"]/)
  // The cases request carries the bounded paths plus, when the page knows it, the
  // caller's own session id so the host can answer which run is current.
  assert.match(
    source,
    /body:\s*JSON\.stringify\(sessionId\s*\?\s*\{\s*paths(?::\s*\w+)?,\s*session:\s*sessionId,?\s*\}\s*:\s*\{\s*paths(?::\s*\w+)?\s*\}\)/,
    'the cases request posts its paths and only the optional session id',
  )
  assert.match(source, /openSession\(sessionId\)/)
})

test('the bundle has one store, a 2s poll, no hex, no root scan, and no answer path', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(source, /POLL_MS = (?:2000|2e3)/)
  assert.match(source, /(?:var|let|const) store = \{\}/)
  assert.doesNotMatch(source, /#[0-9a-f]{3,8}\b/i, 'the client must use ui-primitives tokens, not hex')
  assert.doesNotMatch(source, /\bruns\//, 'the client must not scan a runs root')
  assert.doesNotMatch(source, /ask_user_question/, 'the client must not answer HITL')
  assert.match(source, /name:\s*['"]conversation\.view['"]/)
  assert.match(source, /id:\s*VIEW_ID/)
  assert.doesNotMatch(source, /Open full case|uiConversation|activate\(/)
})

test('the client section map names every section and pins the public exports', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  const regions = [...source.matchAll(/^\/\/#region\s+packages\/bizsim-pack\/src\/client\/(.+)$/gm)].map(match => (match[1] ?? '').trim())
  for (const required of [
    'contract/dictionaries-zh.ts',
    'contract/dictionaries-en.ts',
    'contract/style.ts',
    'contract/store.ts',
    'contract/helpers.tsx',
    'decision/brief.tsx',
    'settings/settings.tsx',
    'registration.tsx',
    'index.ts',
  ]) {
    assert.ok(regions.includes(required), `rolldown bundle missing region for ${required}`)
  }

  assert.deepEqual(Object.keys({ apply, inject }).sort(), ['apply', 'inject'])

  const exported = Object.keys(loadBundle()).sort()
  assert.deepEqual(exported, [
    'CockpitShell',
    'SHELL',
    'SURFACE_CSS',
    'apply',
    'askOptions',
    'briefDocument',
    'briefNotReady',
    'decisionDocument',
    'groupCases',
    'hasDshPrimitives',
    'inject',
    'openCase',
    'processDocument',
    'projectionState',
    'relativeTime',
    'sessionFileAddress',
    'settingsEntryLabel',
    'settingsForSave',
    'settingsLocalePatch',
  ])
})

test('the cases page shows whether each case is linked to its Lead session', () => {
  const src = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(src, /cases\.linked/)
  assert.match(src, /cases\.unlinked/)
  assert.match(src, /row\.session === ['"]linked['"]/)
})

test('the client renders the blocked route instead of a pending decision', () => {
  const src = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(src, /hitl\.blocked/, 'a blocked route needs its own copy')
  assert.match(src, /p\.ask\.hitl\.type === ['"]blocked['"]/, 'the blocked branch must bypass the pending template')
})

test('the cases row distinguishes a blocked route from a pending decision', () => {
  const src = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(src, /cases\.blocked/, 'a blocked case needs its own row tag')
  assert.match(src, /row\.pending === ['"]blocked['"]/, 'the blocked tag must not reuse the pending copy')
})

test('a failed projection read becomes an empty state, never a status code', () => {
  const { projectionState } = loadBundle()
  assert.deepEqual(
    projectionState({ data: null, error: null, loading: false, failure: { code: 'no-run', status: 404 } }),
    { kind: 'no-case' },
  )
  // A failed read renders as an error state, not as a status code — and since
  // BUG-777 it keeps the failure's identity (`code`) and the raw text (`detail`)
  // so the surface can name one failure differently from another.
  assert.deepEqual(
    projectionState({ data: null, error: null, loading: false, failure: { code: 'not-a-run', status: 404 } }),
    { kind: 'error', code: 'not-a-run', detail: '' },
  )
  assert.deepEqual(
    projectionState({ data: null, error: null, loading: false, failure: null }),
    { kind: 'error', code: null, detail: '' },
  )
  assert.equal(projectionState({ data: null, error: null, loading: true }).kind, 'loading')
  assert.equal(projectionState({ data: { run: { id: 'x' } }, error: null, loading: false }).kind, 'ready')
})

test('a 200 empty projection reads as no-case and the session stays a passive miss', async () => {
  const { projectionState } = loadBundle()
  // New host: unbound sessions read as 200 with an empty projection body.
  assert.deepEqual(
    projectionState({ data: { code: 'no-run' }, error: null, loading: false, failure: null }),
    { kind: 'no-case' },
  )
  // Old host: the 404 refusal fallback must classify the same way.
  assert.deepEqual(
    projectionState({ data: null, error: null, loading: false, failure: { code: 'no-run', status: 404 } }),
    { kind: 'no-case' },
  )

  // The store must treat the 200 empty body exactly like the old 404 miss.
  const queue: Response[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => queue.shift() ?? jsonRes({})
  resetStore()
  const seen: ProjectionViewState[] = []
  const key = 'session:empty-200'
  queue.push(jsonRes({ code: 'no-run' }, 404))
  const unsubscribe = subscribe(key, snapshot => seen.push(snapshot))
  try {
    await flushMicro()
    assert.equal(seen[seen.length - 1]?.failure?.code, 'no-run', 'the old-host fallback still fires')

    queue.push(jsonRes({ code: 'no-run', run: null }))
    load(key)
    await flushMicro()
    const last = seen[seen.length - 1]
    assert.ok(last)
    assert.equal(last.failure, null, 'a 200 empty read is not a failure')
    assert.deepEqual(projectionState(last), { kind: 'no-case' }, 'the 200 empty body renders the no-case empty state')
    assert.deepEqual(getCachedProjection('empty-200'), { data: null, noCase: true }, 'the passive session cache stays a miss')
  } finally {
    unsubscribe()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('the cockpit panels never print an HTTP status or a raw error body', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  assert.doesNotMatch(source, /projection HTTP/, 'the client still builds a status string')
  assert.doesNotMatch(source, /['"](?:brief|process|cases)\.error['"]\) \+/, 'a panel still concatenates the raw error')
  assert.doesNotMatch(source, /bsim-state--error['"]\s*\},\s*view\.error\b/, 'SettingsTab still prints raw view.error')
  for (const key of ['brief.noCase', 'brief.noCaseHint', 'brief.runSet', 'brief.runSetHint', 'settings.error']) {
    const definitions = [...source.matchAll(new RegExp(`^\\s*['"]${key.replaceAll('.', '\\.')}['"]:`, 'gm'))].length
    assert.equal(definitions, 2, `${key} must exist in both dictionaries`)
  }
})

test('every cockpit panel has the no-case branch wired', () => {
  // Structural on purpose: the fake React keeps a component's initial hooks, so a
  // delivered failure state is not reachable in a pure render. This pins that all
  // cockpit projection panels consult the classifier; the classifier itself is tested above.
  const source = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(source, /function deriveCaseViewModel[\s\S]*?projectionState\(/, 'deriveCaseViewModel must consult projectionState')
  const guardFn = source.match(/function renderCaseGuardState\([\s\S]*?\n\}/)?.[0] ?? ''
  assert.match(guardFn, /brief\.noCase/, 'renderCaseGuardState must handle brief.noCase')
  assert.match(guardFn, /run-set/, 'renderCaseGuardState must handle run-set')
  assert.match(source, /function renderCaseStatusOrNotReady[\s\S]*?renderCaseGuardState\(/, 'renderCaseStatusOrNotReady must delegate guard states')

  const panels: ReadonlyArray<[string, RegExp]> = [
    ['function Brief(props)', /(?:renderCaseStatusOrNotReady|renderCaseGuardState)\(/],
    ['function DecisionView(props)', /(?:renderCaseStatusOrNotReady|renderCaseGuardState)\(/],
    ['function ProcessTab(props)', /renderCaseGuardState\(/],
    ['function CaseDetailPane(props)', /brief\.noCase/],
  ]
  for (const [panel, branchRe] of panels) {
    const start = source.indexOf(panel)
    assert.ok(start >= 0, `missing ${panel}`)
    const nextFn = source.indexOf('\nfunction ', start + 10)
    const body = source.slice(start, nextFn >= 0 ? nextFn : undefined)
    assert.match(body, /(?:projectionState|deriveCaseViewModel)\(/, `${panel} does not consult projectionState/deriveCaseViewModel`)
    assert.match(body, branchRe, `${panel} has no shared no-case/run-set guard branch`)
    if (panel === 'function CaseDetailPane(props)') {
      assert.match(body, /run-set/, `${panel} has no run-set branch: a session opened on the case directory reads as empty`)
    }
  }
})

test('the store snapshot carries the classified failure', () => {
  // The panels branch on view.failure.code; a snapshot that drops it silently
  // turns every refusal into the error branch — which is exactly the bug.
  const source = fs.readFileSync(BUNDLE, 'utf8')
  const snapshot = source.match(/function snapshot\(current\) \{([\s\S]*?)\n\}/)?.[1] ?? ''
  assert.ok(snapshot.length > 0, 'projection store lost its snapshot()')
  assert.match(snapshot, /failure:\s*current\.failure/, 'snapshot() drops the failure code')
})

test('unloading the client releases every tab, slot, and locale registration', () => {
  const b = bootClient()
  const registrationEffects = b.effects.filter(effect => effect.label !== 'bizsim: surface styles')
  assert.ok(registrationEffects.length >= 11, `expected registrations, got ${registrationEffects.length}`)
  for (const effect of registrationEffects) {
    assert.equal(typeof effect.dispose, 'function', `effect "${effect.label}" returned no disposer`)
  }
  b.disposeAll()
  // bootClient also invokes ctx.inject callbacks (viewer-lock, etc.) whose effects
  // own disposers checked above; cleaned tracks locale + tab + slot registrations.
  const expectedCleanups = 1 + b.types.length + b.registrations.length
  assert.equal(b.cleaned.length, expectedCleanups, 'each tab, slot, and locale registration must own one cleanup')
})

test('every static dictionary key resolves and no CJK literal lives outside the zh dictionary', () => {
  const b = bootClient()
  const dict = b.dictionaries()
  assert.ok(dict?.zh && dict?.en)
  const dir = at('packages/bizsim-pack/src/client')
  const files = listClientFiles(dir)
  const keys = new Set<string>()
  const dynamicPrefixes = new Set<string>()
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8')
    for (const match of text.matchAll(/\b(?:tr|trParams)\(\s*t\s*,\s*'([^']+)'(?!\s*\+)/g)) {
      if (match[1]) keys.add(match[1])
    }
    for (const match of text.matchAll(/\bt\(\s*'([^']+)'(?!\s*\+)/g)) {
      if (match[1]) keys.add(match[1])
    }
    for (const match of text.matchAll(/\b(?:tr|trParams)\(\s*t\s*,\s*'([^']+)'\s*\+/g)) {
      if (match[1]) dynamicPrefixes.add(match[1])
    }
  }
  assert.ok(keys.size > 40, `the static key scan found too few keys (${keys.size})`)
  for (const key of keys) {
    assert.ok(Object.prototype.hasOwnProperty.call(dict.zh, key), `zh dictionary is missing ${key}`)
    assert.ok(Object.prototype.hasOwnProperty.call(dict.en, key), `en dictionary is missing ${key}`)
  }
  for (const prefix of dynamicPrefixes) {
    assert.ok(Object.keys(dict.zh).some(key => key.startsWith(prefix)), `zh has no key for dynamic prefix ${prefix}`)
    assert.ok(Object.keys(dict.en).some(key => key.startsWith(prefix)), `en has no key for dynamic prefix ${prefix}`)
  }
  for (const file of files) {
    const rel = path.relative(dir, file).split(path.sep).join('/')
    if (
      rel === 'contract/dictionaries-zh.ts'
      || rel === 'contract/dictionaries-zh-intake.ts'
      || rel === 'contract/dictionaries-zh-methods.ts'
    ) continue
    let text = fs.readFileSync(file, 'utf8')
    // A language name is self-described; the English dictionary carries "中文"
    // for the selector. Nothing else outside the zh dictionary may be CJK.
    if (rel === 'contract/dictionaries-en.ts') text = text.replace("'language.zh': '中文',", '')
    assert.doesNotMatch(text, /[\u4e00-\u9fff]/, `${rel} has a CJK literal outside the zh dictionary`)
  }
})

test('locale JSON is display metadata while the client dictionaries hold the UI copy', () => {
  const b = bootClient()
  const dict = b.dictionaries()
  assert.ok(dict?.zh && dict?.en)
  for (const lang of ['zh', 'en'] as const) {
    const meta = JSON.parse(fs.readFileSync(at(`packages/bizsim-pack/locale/${lang}.json`), 'utf8')) as {
      meta?: { title?: string; description?: string }
    }
    assert.deepEqual(Object.keys(meta), ['meta'], `${lang}.json is the plugin-card metadata, not the UI dictionary`)
    assert.ok(meta.meta?.title && meta.meta?.description, `${lang}.json carries both display fields`)
    assert.ok(Object.keys(dict[lang] ?? {}).length >= 200, `${lang} UI dictionary carries the interface copy`)
  }
  assert.equal(dict.zh['cases.title'], '案件')
  assert.equal(dict.en['cases.title'], 'Cases')
  assert.equal(dict.zh['hero.headline'], '商业计划推演')
  assert.equal(dict.en['hero.headline'], 'Business Plan Simulation')
  assert.equal(dict.zh['hero.badge'], 'BizSim')
  assert.equal(dict.en['hero.badge'], 'BizSim')
})

test('conversation.hero.brand.mark renders BizSimMark and localized hero title/badge while sidebar.brand.mark stays mark-only', () => {
  for (const [locale, expectedTitle] of [['zh', '商业计划推演'], ['en', 'Business Plan Simulation']] as const) {
    const b = bootClient(locale)
    const sidebarMark = b.registration('sidebar.brand.mark')
    const heroMark = b.registration('conversation.hero.brand.mark')
    assert.ok(sidebarMark && heroMark)
    const sidebarDom = renderDom(React.createElement(sidebarMark.component as SlotComponent, { size: 24 }))
    const sidebarSvg = sidebarDom.firstElementChild
    assert.ok(sidebarSvg)
    assert.equal(sidebarSvg.tagName.toLowerCase(), 'svg')
    assert.equal(domText(sidebarDom), '')

    const heroDom = renderDom(React.createElement(heroMark.component as SlotComponent, { size: 34, className: 'host-fish' }))
    const heroRoot = heroDom.querySelector<HTMLElement>('[data-bizsim-hero-mark]')
    assert.ok(heroRoot)
    assert.equal(heroRoot.getAttribute('data-bizsim-hero-mark'), '')
    assert.equal(heroRoot.style.display, 'contents')
    const heroSvg = heroRoot.querySelector('svg')
    assert.ok(heroSvg, 'hero mark still renders BizSimMark svg')
    assert.equal(heroSvg.getAttribute('width'), '34')
    assert.equal(heroSvg.getAttribute('class'), null, 'hero compass omits fish-swim class')
    const heroText = domText(heroDom)
    assert.match(heroText, new RegExp(expectedTitle))
    assert.match(heroText, /\bBizSim\b/)
    b.disposeAll()
  }
})

test('the bundle binds a run by the session id, not by option labels', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(source, /run\.sessionId === props\.sessionId/)
  assert.match(source, /matchPath = run\.path/)
  assert.match(source, /run: matchPath/)
  assert.match(source, /sessionId: props\.sessionId/)
})

test('the cases empty state names the new entry', () => {
  const b = bootClient()
  const dict = b.dictionaries()
  assert.ok(dict?.zh && dict?.en)
  assert.match(dict.zh['cases.entryHint'] ?? '', /新会话/)
  assert.match(dict.en['cases.entryHint'] ?? '', /new session/i)
  assert.match(fs.readFileSync(BUNDLE, 'utf8'), /cases\.entryHint/)
})

test('the client records the interface locale through the settings route', () => {
  const b = bootClient()
  const current = asLegacySettings({ v: 1, pace: 'auto', evidence: 'auto', output: 'auto', locale: null })
  const en = b.exported.settingsLocalePatch(current, 'en')
  assert.ok(en)
  assert.equal(en.locale, 'en')
  assert.equal(en.pace, 'auto', 'the patch keeps the three settings groups')
  assert.equal(current.locale, null, 'the patch does not mutate the snapshot')
  assert.equal(b.exported.settingsLocalePatch({ ...current, locale: 'en' }, 'en'), null, 'no write when the locale already matches')
  assert.equal(b.exported.settingsLocalePatch({ ...current, locale: 'en' }, 'zh')?.locale, 'zh')
  assert.equal(
    b.exported.settingsLocalePatch(current, 'ja')?.locale,
    'en',
    'DSH 0.2.2 non-Chinese locales fall back to en delivery language matching UI fallback',
  )
  assert.equal(b.exported.settingsLocalePatch({ ...current, locale: 'en' }, 'zh-CN')?.locale, 'zh', 'Chinese locale tags map to zh')
  assert.equal(b.exported.settingsLocalePatch(null, 'en'), null, 'no snapshot, no patch')
  assert.match(b.source, /useSessionWorkspace\(props\)/, 'the composer entry mounts the locale handoff')
  assert.match(b.source, /useRunSettings\(workspace, locale\)/)
  assert.match(b.source, /localeSubscribe(?::\s*localeSubscribe)?\b/, 'the entry follows a live locale switch')
  assert.match(b.source, /settings\.entry/, 'the page itself has no language control')
  const dict = b.dictionaries()
  assert.ok(dict?.zh && dict?.en)
  assert.equal(dict.zh['settings.locale'], undefined, 'language is not a rendered settings group')
  assert.equal(dict.en['settings.locale'], undefined)
})

test('an empty custom does not ride a save of another group', () => {
  const b = bootClient()
  const persisted = asLegacySettings({
    v: 1, pace: 'fast', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'zh',
  })
  const draft = { ...persisted, pace: 'custom', pace_text: '   ', evidence: 'bp_only' }
  const payload = b.exported.settingsForSave(draft, persisted)
  assert.ok(payload)
  assert.equal(payload.pace, 'fast', 'the empty custom falls back to the last persisted value')
  assert.equal(payload.pace_text, '')
  assert.equal(payload.evidence, 'bp_only', 'the other group still saves')
  assert.equal(draft.pace, 'custom', 'the draft on screen is untouched')
  const noPrevious = b.exported.settingsForSave({ ...persisted, pace: 'custom', pace_text: '' }, null)
  assert.ok(noPrevious)
  assert.equal(noPrevious.pace, 'auto', 'no persisted value falls back to auto')
  const valid = b.exported.settingsForSave({ ...persisted, pace: 'custom', pace_text: 'two days' }, persisted)
  assert.ok(valid)
  assert.equal(valid.pace, 'custom')
  assert.equal(valid.pace_text, 'two days')
  const previousCustom = b.exported.settingsForSave(
    { ...persisted, evidence: 'custom', evidence_text: '' },
    { ...persisted, evidence: 'custom', evidence_text: 'three calls' },
  )
  assert.ok(previousCustom)
  assert.equal(previousCustom.evidence, 'custom', 'a previous valid custom is kept')
  assert.equal(previousCustom.evidence_text, 'three calls')
})

test('the documented sidebar tabs match the registered tabs', () => {
  const b = bootClient()
  const docs = [
    fs.readFileSync(at('packages/bizsim-pack/src/client/README.md'), 'utf8'),
    fs.readFileSync(at('docs/architecture/cockpit.md'), 'utf8'),
  ].join('\n')
  for (const label of ['Decision Brief', 'Cases', 'Process', 'Run settings', 'SegmentedTabs']) {
    assert.match(docs, new RegExp(label), `the docs omit ${label}`)
  }
  assert.doesNotMatch(docs, /New simulation|新建推演/, 'the docs still list the retired entry')
  assert.deepEqual(b.types.map(entry => entry.id), ['dsh-bizsim-pack'])
  assert.ok(b.registrations.some(entry => entry.name === 'sidebar.panellist' && entry.id === 'dsh-bizsim-cases'))
  assert.ok(b.registrations.some(entry => entry.name === 'main' && entry.key === 'dsh-bizsim-cases'))
})

test('Ambient perception slots render read-only BizSim status and return null on non-BizSim sessions', async () => {
  resetStore()
  const openedTabs: Array<{ k: string; opts?: unknown }> = []
  const openedRes: Array<{ addr: string; opts?: unknown }> = []
  const openedCases: string[] = []
  const regs: SlotReg[] = []
  const mountedSession = 's-amb'
  const mountedListeners = new Set<() => void>()
  setDshPrimitives({
    Button: (p: Record<string, unknown>) => React.createElement(
      'button',
      {
        type: 'button',
        'data-dsh-btn': 'true',
        className: typeof p.className === 'string' ? p.className : undefined,
        disabled: Boolean(p.disabled),
        title: typeof p.title === 'string' ? p.title : undefined,
        'aria-label': typeof p['aria-label'] === 'string' ? p['aria-label'] : undefined,
        'aria-expanded': typeof p['aria-expanded'] === 'boolean' || typeof p['aria-expanded'] === 'string'
          ? p['aria-expanded']
          : undefined,
        onClick: typeof p.onClick === 'function' ? p.onClick as React.MouseEventHandler<HTMLButtonElement> : undefined,
      },
      p.children as React.ReactNode,
    ),
    Tag: (p: Record<string, unknown>) => React.createElement(
      'span',
      { 'data-dsh-tag': 'true', className: typeof p.className === 'string' ? p.className : undefined },
      p.children as React.ReactNode,
    ),
    StateDot: (p: Record<string, unknown>) => React.createElement(
      'span',
      { 'data-dsh-dot': 'true', className: typeof p.className === 'string' ? p.className : undefined },
    ),
    MenuSurface: (p: Record<string, unknown>) => React.createElement(
      'div',
      { 'data-dsh-menu-surface': 'true', className: typeof p.className === 'string' ? p.className : undefined },
      p.children as React.ReactNode,
    ),
  })
  const mod = { apply, inject }
  const readyProj = {
    run: { id: 'case-1', path: '/ws/runs/case-1', phase: 'simulated', type: 'decision_review', as_of: '2026-11-26T00:00:00Z' },
    readiness: { state: 'ready' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'solid' },
      crux: [],
      gaps: [],
      ask: { question: 'Approve?', options: [] },
    },
    process: {
      level: 'decision',
      steps: [
        { id: 'basis', state: 'ran' },
        { id: 'scenario', state: 'ran' },
        { id: 'assessment', state: 'missing' },
        { id: 'panel', state: 'missing' },
        { id: 'pev-a', state: 'n/a' },
      ],
    },
    ask: { hitl: { type: 'review_route' } },
    reliability: { evidence: { state: 'ok' } },
    provenance: { sources: [] },
    audit: { dids: 0, decisions: 0 },
    final: { exists: true },
    errors: [],
  }
  let fetchCalls = 0
  let boundDicts: { zh?: Record<string, string>; en?: Record<string, string> } | null = null
  const prevFetch = globalThis.fetch
  const mountedList: MountedReal[] = []
  const mountTracked = async (reg: SlotReg, props: Record<string, unknown>): Promise<MountedReal> => {
    const m = await mountSlot(reg, props)
    mountedList.push(m)
    return m
  }
  globalThis.fetch = async (url) => {
    fetchCalls += 1
    if (requestUrl(url).includes('session=s-plain')) {
      return jsonRes({ code: 'no-case', error: 'no case' }, 404)
    }
    return jsonRes(readyProj)
  }
  try {
    mod.apply({
      effect: (fn) => { fn() },
      get: n => n === 'layout' ? { selectPanel: (id: string) => openedCases.push(id) } : undefined,
      locale: {
        bind: () => k => boundDicts?.zh?.[k] ?? k,
        register: (_ns, d) => { boundDicts = d; return () => {} },
        getLocale: () => ({ active: 'zh' }),
        subscribe: () => () => {},
      },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-amb': { cwd: '/ws' }, 's-plain': { cwd: '/plain' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: {
        mounted: {
          getSnapshot: () => mountedSession,
          subscribe: (fn) => { mountedListeners.add(fn); return () => { mountedListeners.delete(fn) } },
        },
        openTab: (k, opts) => openedTabs.push({ k, opts }),
        openResource: (addr, opts) => openedRes.push({ addr, opts }),
      },
      slots: {
        inject: (_n, cb) => cb(),
        register: (o, c) => {
          if (typeof c === 'function') {
            regs.push({ ...(typeof o.name === 'string' ? { name: o.name } : {}), component: c as SlotComponent })
          }
          return () => {}
        },
      },
    })

    const byName = (name: string) => regs.find(r => r.name === name)
    const hdr = byName('conversation.session.header.utilities')
    const dock = byName('conversation.input.dock')
    const rowLead = byName('sidebar.session.row.leading')
    const rowHover = byName('sidebar.session.row.hover')
    const turnTail = byName('conversation.chat.turnTail')
    assert.ok(hdr && dock && rowLead && rowHover && turnTail, 'all 5 ambient slots register')

    // Non-BizSim session returns null across all 5 ambient slots and never triggers auto-open
    const plainHdr = await mountTracked(hdr, { sessionId: 's-plain' })
    const plainDock = await mountTracked(dock, { sessionId: 's-plain' })
    const plainLead = await mountTracked(rowLead, { sessionId: 's-plain' })
    const plainHover = await mountTracked(rowHover, { sessionId: 's-plain' })
    const plainTail = await mountTracked(turnTail, { sessionId: 's-plain', turn: 1, seq: 1 })
    await React.act(async () => { await flushMicro() })
    assert.equal(plainHdr.html(), '')
    assert.equal(plainDock.html(), '')
    assert.equal(plainLead.html(), '')
    assert.equal(plainHover.html(), '')
    assert.equal(plainTail.html(), '')
    assert.equal(openedTabs.length, 0, 'non-BizSim session must never auto-open sidebar')

    // Bound BizSim session renders header chip (and triggers strict one-shot auto-open),
    // dock, turnTail (latest seq only), and passive sidebar row cache
    const hProps = { sessionId: 's-amb' }
    const hMounted = await mountTracked(hdr, hProps)
    await vi.waitFor(() => {
      assert.ok(hMounted.container.querySelector('.bsim-header-chip'))
      assert.equal(openedTabs.length, 1, 'bound ready/HITL session triggers one-shot auto-open')
    })
    // Re-rendering header chip or notifying mounted again never re-opens for the same session
    await hMounted.rerender(React.createElement(hdr.component, hProps))
    await React.act(async () => { mountedListeners.forEach((fn) => { fn() }) })
    assert.equal(openedTabs.length, 1, 'auto-open fires at most once per bound session')

    // Open header popover and exercise every navigation / preview action
    const hTrigger = hMounted.container.querySelector<HTMLButtonElement>('.bsim-header-trigger')
    assert.ok(hTrigger, 'SessionHeaderChip trigger renders')
    await React.act(async () => { hTrigger.click() })
    const popBtns = collectDshButtons(hMounted.container, true)
    assert.equal(popBtns.length, 3, 'SessionHeaderChip popover must stay slim with 3 orthogonal actions (brief, process, settings)')
    await React.act(async () => {
      popBtns.forEach((btn) => { btn.click() })
    })
    assert.ok(openedTabs.length >= 4, 'all 3 header popover actions route to right-sidebar cockpit sections')
    assert.deepEqual(openedCases, [], 'header popover no longer duplicates left-sidebar Cases')

    const dMounted = await mountTracked(dock, { sessionId: 's-amb' })
    await vi.waitFor(() => {
      assert.ok(dMounted.container.querySelector('.bsim-dock'))
    })
    const dText = domText(dMounted.container)
    assert.match(dText, /确认问题.*整理依据.*推演测算.*专家会审/, 'CaseProgressDock renders the localized five-stage spine for a real run phase')
    assert.doesNotMatch(dText, /\b(scenario|assessment|panel|pev-a)\b|验证/, 'n/a step excluded and zero raw English step IDs leaked in zh mode')
    const loadedDicts = boundDicts as { en?: Record<string, string> } | null
    assert.ok(loadedDicts?.en?.['step.pev-a'], 'EN dictionary defines step.pev-a')
    const dockBtns = collectDshButtons(dMounted.container, false)
    await React.act(async () => {
      dockBtns.forEach((b) => { b.click() })
    })

    // Sidebar row leading & hover read passive cache with zero extra fetch calls
    const beforeRowFetch = fetchCalls
    const leadMounted = await mountTracked(rowLead, { sessionId: 's-amb' })
    const hoverMounted = await mountTracked(rowHover, { sessionId: 's-amb' })
    assert.equal(fetchCalls, beforeRowFetch, 'sidebar row indicators must not fetch')
    assert.ok(leadMounted.html().length > 0 && hoverMounted.html().length > 0, 'cached BizSim session populates sidebar row mark and hover preview')

    // TurnTail shows card on latest turn (even when earlier turn mounted first) and hides older turn
    const turn1Mounted = await mountTracked(turnTail, { sessionId: 's-amb', turn: 1, seq: 1 })
    await vi.waitFor(() => {
      assert.ok(turn1Mounted.container.querySelector('.bsim-turn-card'))
    })
    const turn2Mounted = await mountTracked(turnTail, { sessionId: 's-amb', turn: 2, seq: 2 })
    await vi.waitFor(() => {
      assert.ok(turn2Mounted.container.querySelector('.bsim-turn-card'))
      assert.ok(turn2Mounted.container.querySelector('.bsim-turn-card-final'), 'DeliverableTurnCard FINAL button carries .bsim-turn-card-final for native ui-deliverables deduplication')
      assert.equal(turn1Mounted.container.querySelector('.bsim-turn-card'), null, 'only latest turn displays deliverable tail card')
    })
    const combinedTailText = domText(hMounted.container) + domText(dMounted.container) + domText(turn2Mounted.container)
    assert.doesNotMatch(combinedTailText, /ask_user_question/)
  } finally {
    for (const m of mountedList.reverse()) await m.unmount()
    setDshPrimitives(null)
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('disposing the client plugin fiber resets store and settings caches', async () => {
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes({ run: { run_id: 'case-dispose', current_phase: 'frame' } })
  try {
    const { effects } = bootClient('zh')
    const unsub = subscribe('session:s-dispose', () => {})
    await flushMicro()
    markAutoOpenedSession('s-dispose')
    settingsEntry('/ws')
    assert.ok(Object.keys(store).length > 0, 'store populated before dispose')
    assert.ok(getCachedProjection('s-dispose') !== null, 'passiveBySession populated before dispose')
    assert.equal(hasAutoOpenedSession('s-dispose'), true, 'autoOpenedSessions populated before dispose')
    assert.ok(Object.keys(settingsCache).length > 0, 'settingsCache populated before dispose')

    for (const eff of effects) {
      if (isCallable(eff.dispose)) eff.dispose()
    }
    // Simulate mounted React slot useEffect teardown running after fiber dispose.
    unsub()

    assert.equal(Object.keys(store).length, 0, 'disposing client plugin effects must clear store without unsubscribe resurrection')
    assert.equal(getCachedProjection('s-dispose'), null, 'disposing client plugin effects must clear passiveBySession')
    assert.equal(hasAutoOpenedSession('s-dispose'), false, 'disposing client plugin effects must clear autoOpenedSessions')
    assert.equal(Object.keys(settingsCache).length, 0, 'disposing client plugin effects must clear settingsCache')
  } finally {
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('bilingual hitl dictionaries cover every DECISION_TYPES and DECISION_OPTIONS member from decisions.mjs', () => {
  const types = Object.keys(DECISION_OPTIONS)
  const options = [...new Set(Object.values(DECISION_OPTIONS).flat())]
  for (const type of types) {
    const key = `hitl.${type}`
    const zhVal = ZH_DICT[key]
    const enVal = EN_DICT[key]
    assert.ok(typeof zhVal === 'string', `ZH missing ${key}`)
    assert.ok(typeof enVal === 'string', `EN missing ${key}`)
    assert.ok(zhVal.trim().length > 0 && !zhVal.includes('_'), `ZH[${key}] must be localized copy, got ${zhVal}`)
    assert.ok(enVal.trim().length > 0 && !enVal.includes('_'), `EN[${key}] must be localized copy, got ${enVal}`)
  }
  for (const option of options) {
    const key = `hitl.option.${option}`
    const zhVal = ZH_DICT[key]
    const enVal = EN_DICT[key]
    assert.ok(typeof zhVal === 'string', `ZH missing ${key}`)
    assert.ok(typeof enVal === 'string', `EN missing ${key}`)
    assert.ok(zhVal.trim().length > 0 && !zhVal.includes('_'), `ZH[${key}] must be localized copy, got ${zhVal}`)
    assert.ok(enVal.trim().length > 0 && !enVal.includes('_'), `EN[${key}] must be localized copy, got ${enVal}`)
  }
})

test('UX v8 (3/3): 14 commercial vocabulary purifications ship symmetrically in zh and en without jargon regressions', () => {
  assert.deepEqual(Object.keys(ZH_DICT).sort(), Object.keys(EN_DICT).sort(), 'zh and en dictionary keys stay 100% symmetric')
  const checks = [
    ['tab.guide', '商业决策简报', 'Decision Brief'],
    ['view.decision', '决策台', 'Decision Desk'],
    ['brief.final', '完整决策简报', 'Full Decision Brief'],
    ['doc.previewFinal', '分屏阅读完整简报', 'Read full brief'],
    ['doc.basis', '证据依据', 'Evidence Basis'],
    ['doc.scenarios', '情景测算', 'Scenarios'],
    ['doc.assessment', '综合评估', 'Assessment'],
    ['doc.panel', '专家评审录', 'Expert Panel'],
    ['view.instrument', '本次推演边界与未覆盖项', 'Scope & uncovered items'],
    ['studio.criteriaTitle', '决策准绳', 'Decision Criteria'],
    ['studio.whatIfTitle', '敏感性交互试算', 'Sensitivity Sandbox'],
    ['cases.newSession', '开始新推演', 'Start simulation'],
    ['cases.pendingQuestion', '立项待确认', 'Framing pending'],
    ['tool.openSubagent', '查看完整推理过程', 'View reasoning'],
    ['process.openSubagent', '查看完整推理过程', 'View reasoning'],
    ['view.settledJudgments', '已核实判断', 'Settled judgments'],
    ['view.recordedDecisions', '人类决策记录', 'Human decisions'],
    ['brief.answerInChat', '请回到左侧对话区拍板 →', 'Return to chat on the left to decide →'],
  ] as const
  for (const [key, zhVal, enVal] of checks) {
    assert.equal(ZH_DICT[key], zhVal, `ZH[${key}]`)
    assert.equal(EN_DICT[key], enVal, `EN[${key}]`)
  }
  assert.doesNotMatch(ZH_DICT['studio.whatIfDraft'] ?? '', /不直接写 state|What-If/)
  assert.doesNotMatch(EN_DICT['studio.whatIfDraft'] ?? '', /writing state/)
  assert.doesNotMatch(ZH_DICT['process.summary.validatedDirectOnly'] ?? '', /PEV-A/)
  assert.doesNotMatch(EN_DICT['process.summary.validatedDirectOnly'] ?? '', /PEV-A/)
  assert.doesNotMatch(ZH_DICT['hitl.consequence.select'] ?? '', /PEV-C/)
  assert.doesNotMatch(EN_DICT['hitl.consequence.select'] ?? '', /PEV-C/)
  assert.doesNotMatch(EN_DICT['hitl.consequence.finalize'] ?? '', /PEV-A/)
  assert.doesNotMatch(ZH_DICT['settings.localeUnrecorded'] ?? '', /\bH0\b|\bzh\b/)
  assert.doesNotMatch(EN_DICT['settings.localeUnrecorded'] ?? '', /\bH0\b|\bzh\b/)
  assert.doesNotMatch(ZH_DICT['settings.dshDefaultWorkspace'] ?? '', /DSH/)
  assert.doesNotMatch(EN_DICT['settings.dshDefaultWorkspace'] ?? '', /default-workspace/)
  assert.doesNotMatch(ZH_DICT['settings.note'] ?? '', /工作区的设置文件/)
  assert.doesNotMatch(ZH_DICT['viewer.composerBlocked'] ?? '', /点击右上|下方入口/)
  assert.doesNotMatch(ZH_DICT['brief.legacy'] ?? '', /FINAL/)
  assert.doesNotMatch(EN_DICT['brief.legacy'] ?? '', /FINAL/)
  assert.doesNotMatch(ZH_DICT['cases.newSession'] ?? '', new RegExp(['新', '建推演'].join('')))
  assert.doesNotMatch(EN_DICT['cases.newSession'] ?? '', /New simulation/)
})

test('briefDocument readonly pending-HITL forwards resolved ask.question on resumePendingCase and hides composer guidance', async () => {
  setDshPrimitives(null)
  const t: Translator = key => ZH_DICT[key] || key
  const resumed: Array<{ runPath: string | null; hitl: { type: string; question: string } }> = []
  const readonlyProj = JSON.parse(JSON.stringify({
    run: { id: 'case-h2', path: '/ws/runs/case-h2', question: 'Approve pilot?', phase: 'reviewed', status: 'reviewed' },
    readiness: { state: 'ready' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'high', headline: 'Run capped pilot' },
      against: { red_team: [{ failure_mode: 'CAC spikes', kill_criterion: 'CAC > $500' }] },
      ask: {
        question: 'Should we approve the capped DACH pilot?',
        options: [{ label: 'Adopt', consequence: 'Start pilot' }],
      },
    },
    ask: { hitl: { type: 'candidate_disposition' } },
    final: { exists: false },
  })) as ProjectionData
  const zhAnswer = ZH['brief.answer']
  const zhAnswerInChat = ZH['brief.answerInChat']
  const zhResumePending = ZH['viewer.resumePendingInChat']
  assert.ok(zhAnswer && zhAnswerInChat && zhResumePending, 'missing zh brief/viewer HITL keys')
  const mounted = await mountReal(React.createElement(briefDocument, {
    t,
    cwd: '/ws',
    sessionId: 's-ro-brief',
    readonly: true,
    onResumePendingCase: (runPath, hitl) => { resumed.push({ runPath, hitl }) },
    p: readonlyProj,
  }))
  try {
    const text = domText(mounted.container)
    assert.doesNotMatch(text, new RegExp(zhAnswer))
    assert.doesNotMatch(text, new RegExp(zhAnswerInChat))
    const resumeBtn = [...mounted.container.querySelectorAll('button')].find(btn => (btn.textContent ?? '').includes(zhResumePending))
    assert.ok(resumeBtn, 'readonly pending-HITL briefDocument renders resume button')
    await React.act(async () => { resumeBtn.click() })
    assert.deepEqual(resumed, [{
      runPath: '/ws/runs/case-h2',
      hitl: { type: 'candidate_disposition', question: 'Should we approve the capped DACH pilot?' },
    }])
  } finally {
    await mounted.unmount()
  }
})

test('canonical enum exports map completely into both ZH and EN client dictionaries without shadow allowlists', () => {
  const b = bootClient()
  const dict = b.dictionaries()
  assert.ok(dict?.zh && dict?.en)
  const zhDict = dict.zh
  const enDict = dict.en
  const missing: string[] = []
  const check = (key: string) => {
    if (!(zhDict[key] ?? '').trim()) missing.push(`zh:${key}`)
    if (!(enDict[key] ?? '').trim()) missing.push(`en:${key}`)
  }
  for (const phase of PHASES) check(`phase.${phase}`)
  for (const rt of RUN_TYPES) check(`level.${rt.split('_')[0]}`)
  for (const dt of DECISION_TYPES) {
    check(`hitl.${dt}`)
    check(`hitl.question.${dt}`)
  }
  const actions = new Set(Object.values(DECISION_OPTIONS).flat())
  for (const action of actions) {
    check(`hitl.option.${action}`)
    check(`hitl.consequence.${action}`)
  }
  assert.deepEqual(missing, [], `canonical enums missing localized keys:\n${missing.join('\n')}`)
})

const AST_REPO_ROOT = ROOT
const tsCompiler = createRequire(path.join(AST_REPO_ROOT, 'package.json'))('typescript') as typeof ts

/**
 * AST detector for hardcoded untranslated multi-word English UI prose literals
 * inside JSX/createElement children or UI label props outside bilingual dictionaries.
 */
export function findHardcodedEnglishUiLiterals(fileLabel: string, sourceText: string): string[] {
  const kind = fileLabel.endsWith('.tsx')
    ? tsCompiler.ScriptKind.TSX
    : fileLabel.endsWith('.ts')
      ? tsCompiler.ScriptKind.TS
      : tsCompiler.ScriptKind.JS
  const sf = tsCompiler.createSourceFile(fileLabel, sourceText, tsCompiler.ScriptTarget.Latest, true, kind)
  const findings: string[] = []
  const UI_LABEL_PROPS = new Set(['title', 'placeholder', 'aria-label', 'label', 'emptyText', 'subtitle', 'description'])
  const ALLOW_LITERALS = new Set(['BizSim', 'Business Simulation', 'Business Plan Simulation', 'DshButton', 'DshInput', 'What-If', 'Decision Brief'])
  const isSuspiciousProse = (text: string): boolean => {
    const clean = text.trim()
    if (!clean || clean.length < 4 || ALLOW_LITERALS.has(clean)) return false
    if (/^(?:bsim-|dsh-|rgba?\(|#[0-9a-f]+|\d|M\d|https?:|\/|\{|data:|var\()/i.test(clean)) return false
    if (/^[-a-z0-9_.:/*]+$/i.test(clean)) return false
    // Two or more alphabetic English words separated by whitespace indicates UI prose rather than a CSS token.
    return /\b[A-Za-z]{2,}\s+[A-Za-z]{2,}\b/.test(clean) && !/[;{}()]/.test(clean)
  }

  function visit(node: ts.Node): void {
    if (tsCompiler.isJsxAttribute(node)) {
      const attrName = tsCompiler.isIdentifier(node.name) ? node.name.text : ''
      if (UI_LABEL_PROPS.has(attrName) && node.initializer) {
        const expr = tsCompiler.isJsxExpression(node.initializer) ? node.initializer.expression : undefined
        const lit = tsCompiler.isStringLiteral(node.initializer)
          ? node.initializer.text
          : expr && tsCompiler.isStringLiteral(expr)
            ? expr.text
            : null
        if (lit !== null && isSuspiciousProse(lit)) {
          findings.push(`${fileLabel}: JSX prop ${attrName} holds hardcoded English UI prose ${JSON.stringify(lit)}`)
        }
      }
    }
    if (tsCompiler.isJsxText(node)) {
      const tag = tsCompiler.isJsxElement(node.parent)
        ? node.parent.openingElement.tagName.getText(sf).toLowerCase()
        : ''
      if (tag !== 'style' && tag !== 'script' && isSuspiciousProse(node.text)) {
        findings.push(`${fileLabel}: JSX child holds hardcoded English UI prose ${JSON.stringify(node.text.trim())}`)
      }
    }
    if (tsCompiler.isCallExpression(node)) {
      const callee = node.expression.getText(sf)
      const isEl = callee === 'React.createElement' || callee === 'createElement' || callee === 'h'
      if (isEl && node.arguments.length >= 2) {
        const tagArg = node.arguments[0]
        const tagName = tagArg && tsCompiler.isStringLiteral(tagArg) ? tagArg.text.toLowerCase() : ''
        if (tagName === 'style' || tagName === 'script') return
        const propsArg = node.arguments[1]
        if (propsArg && tsCompiler.isObjectLiteralExpression(propsArg)) {
          for (const prop of propsArg.properties) {
            if (!tsCompiler.isPropertyAssignment(prop)) continue
            const key = tsCompiler.isIdentifier(prop.name) || tsCompiler.isStringLiteral(prop.name) ? prop.name.text : ''
            if (UI_LABEL_PROPS.has(key) && tsCompiler.isStringLiteral(prop.initializer) && isSuspiciousProse(prop.initializer.text)) {
              findings.push(`${fileLabel}: prop ${key} holds hardcoded English UI prose ${JSON.stringify(prop.initializer.text)}`)
            }
          }
        }
        for (let i = 2; i < node.arguments.length; i += 1) {
          const child = node.arguments[i]
          if (child && tsCompiler.isStringLiteral(child) && isSuspiciousProse(child.text)) {
            findings.push(`${fileLabel}: element child holds hardcoded English UI prose ${JSON.stringify(child.text)}`)
          }
        }
      }
    }
    tsCompiler.forEachChild(node, visit)
  }
  visit(sf)
  return findings
}

test('AST i18n guard detects zero hardcoded English UI prose outside dictionaries and catches injected literals', () => {
  const clientDir = path.join(AST_REPO_ROOT, 'packages/bizsim-pack/src/client')
  const files = listClientFiles(clientDir)

  const findings: string[] = []
  for (const file of files.sort()) {
    const rel = path.relative(clientDir, file).replaceAll('\\', '/')
    if (rel.startsWith('contract/dictionaries-') || rel.startsWith('dictionaries-')) continue
    findings.push(...findHardcodedEnglishUiLiterals(rel, fs.readFileSync(file, 'utf8')))
  }
  assert.deepEqual(findings, [], `hardcoded English UI literals found outside dictionaries:\n${findings.join('\n')}`)

  const badChild = findHardcodedEnglishUiLiterals('synthetic/view.mjs', `
    export function View() {
      return React.createElement('span', null, 'Loading error');
    }
  `)
  assert.equal(badChild.length, 1)
  assert.match(badChild[0] ?? '', /Loading error/)

  const badProp = findHardcodedEnglishUiLiterals('synthetic/view.mjs', `
    export function Input() {
      return h('input', { placeholder: 'Enter company name' });
    }
  `)
  assert.equal(badProp.length, 1)
  assert.match(badProp[0] ?? '', /Enter company name/)
})

// BUG-1045 regression
test('askWithRecorded resolves numeric recommended indices before filtering options', () => {
  const proj: ProjectionData = {
    ask: { hitl: { type: 'review_route', phase: 'reviewed', options: 'finalize|candidates|stop' } },
  }
  const merged1 = askWithRecorded({
    ask: {
      question: 'Pick route',
      options: [
        { label: 'Go fast', protocol_option: 'finalize' },
        { label: 'Compare', protocol_option: 'candidates' },
      ],
      recommended: 1 as never,
    },
  }, proj)
  assert.equal(askOptions(merged1, true).recommended, 'Compare')

  const merged2 = askWithRecorded({
    ask: {
      question: 'Pick route',
      options: [
        { label: 'Removed opt', protocol_option: 'obsolete' },
        { label: 'Compare', protocol_option: 'candidates' },
        { label: 'Go fast', protocol_option: 'finalize' },
      ],
      recommended: 0 as never,
    },
  }, proj)
  assert.equal(askOptions(merged2, true).recommended, null)
})

test('GuidePage renders 5-gate hardcore pipeline rail, 3 exploratory BP specimens, zero fake-slider SVG, and stays root-safe without SessionProvider', async () => {
  const prevFetch = globalThis.fetch
  try {
    assert.doesNotMatch(ZH['guide.footer.boundary'] ?? '', /不包含多期现金流|咖啡店/)
    assert.doesNotMatch(EN['guide.footer.boundary'] ?? '', /not multi-period cash flow|coffee/i)
    let activePanel: string | null = GUIDE_ID
    const guide = createGuide(() => ({
      panelInfo: { getSnapshot: () => ({ activePanelId: activePanel }) },
      selectPanel: (id) => { activePanel = id },
    }))
    globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('bizsim/methods')) {
        const { listSimulationMethodManifests } = await import('../../packages/bizsim-pack/src/shared/methods/manifests.generated.ts')
        return new Response(JSON.stringify({ methods: listSimulationMethodManifests() }), { status: 200 })
      }
      if (url.includes('bizsim/specimens')) {
        return new Response(JSON.stringify({ specimens: [] }), { status: 200 })
      }
      return new Response('{}', { status: 404 })
    }
    const tZh: Translator = key => ZH[key] ?? key
    const mounted = await mountReal(React.createElement(GuidePage, { guide, t: tZh, locale: () => 'zh' }))
    try {
      await vi.waitFor(() => {
        assert.ok(mounted.container.querySelector('[data-guide-pipeline="true"]'), '5-gate pipeline rail must render')
      })
      assert.equal(mounted.container.querySelector('[data-guide-causal-diagram="true"]'), null, 'fake static SVG diagram must be retired')
      const gates = [...mounted.container.querySelectorAll<HTMLButtonElement>('[data-guide-gate]')]
      assert.equal(gates.length, 5, 'GuidePage must render 5 pipeline gates')
      assert.equal(gates[0]?.getAttribute('aria-selected'), 'true', 'GuidePage starts on Gate 1 when opened via guide.open()')
      assert.equal(mounted.container.querySelectorAll('input').length, 0, 'offline fallback must render zero <input> sliders')
      assert.doesNotMatch(mounted.container.textContent ?? '', /咖啡店|44,808/)
      const demoTabs = [...mounted.container.querySelectorAll<HTMLButtonElement>('[data-guide-specimen]')]
      assert.equal(demoTabs.length, 3, 'GuidePage must render 3 exploratory BP specimen pills')
      assert.deepEqual(
        demoTabs.map(el => el.getAttribute('data-guide-specimen')),
        ['bp-hardtech-mfg', 'bp-ai-saas-launch', 'bp-chain-expansion'],
      )
      assert.equal(gates[0]?.tabIndex, 0)
      assert.equal(gates[1]?.tabIndex, -1)
    } finally {
      await mounted.unmount()
    }
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('GuidePage renders missing basis sentinel as em-dash, localizes Gate 3 in English, and never leaks raw panel.* keys on Gate 4', async () => {
  const prevFetch = globalThis.fetch
  try {
    const {
      resolveBundledSpecimen,
      projectBundledSpecimen,
      projectBundledSpecimenStudio,
    } = await import('../../packages/bizsim-pack/src/cockpit/specimen.ts')
    const resolved = resolveBundledSpecimen('bp-hardtech-mfg')
    assert.equal(resolved.ok, true, 'bp-hardtech-mfg specimen must resolve')
    if (!resolved.ok) return
    const projRes = projectBundledSpecimen(resolved)
    const studioRes = projectBundledSpecimenStudio(resolved)
    assert.equal(projRes.ok, true)
    assert.equal(studioRes.ok, true)
    if (!projRes.ok || !studioRes.ok) return

    const studioPayload = structuredClone(studioRes.data)
    studioPayload.verdicts.push({
      ...studioPayload.verdicts[0]!,
      lens: 'custom-seat',
      verdict: 'unexpected_custom_verdict',
      bucket: 'conditional',
    })
    const firstTornado = studioPayload.model.causal?.tornado?.[0]
    assert.ok(firstTornado, 'bp-hardtech-mfg must have a tornado driver')
    const firstNode = studioPayload.model.causal?.nodes.find(n => n.id === firstTornado.input_id)
    assert.ok(firstNode?.label_en, 'first tornado node must have English label_en')

    let activePanel: string | null = GUIDE_ID
    let activeLocale = 'en'
    const localeListeners = new Set<() => void>()
    const guide = createGuide(() => ({
      panelInfo: { getSnapshot: () => ({ activePanelId: activePanel }) },
      selectPanel: (id) => { activePanel = id },
    }))
    globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('detail=studio')) return new Response(JSON.stringify(studioPayload), { status: 200 })
      if (url.includes('bizsim/projection')) return new Response(JSON.stringify(projRes.data), { status: 200 })
      if (url.includes('bizsim/methods')) return new Response(JSON.stringify({ methods: [] }), { status: 200 })
      if (url.includes('bizsim/specimens')) return new Response(JSON.stringify({ specimens: [] }), { status: 200 })
      return new Response('{}', { status: 404 })
    }
    const tEn: Translator = key => EN[key] ?? key
    const mounted = await mountReal(React.createElement(GuidePage, {
      guide,
      t: tEn,
      locale: () => activeLocale,
      localeSubscribe: (fn) => {
        localeListeners.add(fn)
        return () => { localeListeners.delete(fn) }
      },
    }))
    try {
      await vi.waitFor(() => {
        assert.ok(mounted.container.querySelector('[data-guide-stage-panel="1"]'))
      })
      const missingRow = mounted.container.querySelector('.bsim-guide-row--missing')
      assert.ok(missingRow, 'missing basis row should render')
      assert.equal(missingRow.querySelector('.bsim-guide-num')?.textContent, '—', 'missing sentinel value must render as em-dash')
      const gate1Text = mounted.container.querySelector('[data-guide-stage-panel="1"]')?.textContent ?? ''
      assert.ok(gate1Text.includes('8.00M CNY'), 'Gate 1 should use readable quantity formatting')
      assert.ok(gate1Text.includes('86.0%'), 'Gate 1 should format ratio values as percentages')
      assert.ok(!gate1Text.includes('0.86 ratio'), 'Gate 1 must not print raw ratio units')

      mounted.container.querySelector<HTMLButtonElement>('[data-guide-gate="3"]')?.click()
      await vi.waitFor(() => {
        assert.ok(mounted.container.querySelector('[data-guide-stage-panel="3"]'))
      })
      const g3Text = mounted.container.querySelector('[data-guide-stage-panel="3"]')?.textContent ?? ''
      assert.ok(g3Text.includes(firstNode.label_en), 'Gate 3 must use label_en in English locale')
      assert.ok(!g3Text.includes(firstTornado.label_zh), 'Gate 3 must not leak Chinese label_zh in English locale')

      activeLocale = 'zh'
      for (const fn of localeListeners) fn()
      await vi.waitFor(() => {
        const updatedText = mounted.container.querySelector('[data-guide-stage-panel="3"]')?.textContent ?? ''
        assert.ok(updatedText.includes(firstTornado.label_zh), 'localeSubscribe must update Gate 3 labels reactively')
      })

      mounted.container.querySelector<HTMLButtonElement>('[data-guide-gate="4"]')?.click()
      await vi.waitFor(() => {
        assert.ok(mounted.container.querySelector('[data-guide-stage-panel="4"]'))
      })
      const g4Text = mounted.container.querySelector('[data-guide-stage-panel="4"]')?.textContent ?? ''
      assert.doesNotMatch(g4Text, /panel\.unexpected_custom_verdict/, 'Gate 4 must never leak raw panel.* keys')
      assert.ok(g4Text.includes(EN['verdict.other'] ?? 'Other'))

      mounted.container.querySelector<HTMLButtonElement>('[data-guide-gate="5"]')?.click()
      await vi.waitFor(() => {
        assert.ok(mounted.container.querySelector('[data-guide-stage-panel="5"]'))
      })
      const cleanLink = [...mounted.container.querySelectorAll<HTMLAnchorElement>('a[href*="bizsim/final"]')]
        .find(a => (a.textContent ?? '').includes(EN['guide.art.openFinal'] ?? '__missing__'))
      assert.ok(cleanLink, 'Gate 5 should render the clean one-pager link')
      assert.match(cleanLink.getAttribute('href') ?? '', /[?&]format=clean(?:&|$)/, 'Gate 5 clean link must request format=clean')
    } finally {
      await mounted.unmount()
    }
  } finally {
    globalThis.fetch = prevFetch
  }
})
