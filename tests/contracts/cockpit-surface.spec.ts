import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { loadClientBundle, textOf } from '../helpers/client-bundle.ts'
import { apply } from '../../packages/bizsim-pack/src/client/index.ts'
import { setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { TOKENS } from '../../packages/bizsim-pack/src/client/contract/style.ts'
import { getCachedProjection, resetStore, subscribe, useCases, usePassiveProjection } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { ClientPluginContext, Translator } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { SessionHeaderChip } from '../../packages/bizsim-pack/src/client/ambient/ambient.tsx'
import { readCases } from '../../packages/bizsim-pack/src/cockpit/cases.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { BP } from '../helpers/paths.ts'

type TestComponent = (props?: Record<string, unknown>) => unknown
interface RegisteredSlot {
  name?: unknown
  id?: unknown
  key?: unknown
  label?: (() => string) | undefined
  component: unknown
}

function isComponentFn(value: unknown): value is TestComponent {
  return typeof value === 'function'
}

function urlText(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function readJsonObject(filePath: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  if (!isRecord(parsed)) throw new Error(`Expected JSON object in ${filePath}`)
  return parsed
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const loadBundle = () => loadClientBundle()

const ASK = {
  question: 'Which route?',
  recommended: 'B',
  recorded: { option: 'A' },
  options: [
    { label: 'A', consequence: 'Slow but safe', protocol_option: 'path_a' },
    { label: 'B', consequence: 'Fast, more risk', protocol_option: 'path_b' },
    { label: 'C', consequence: 'Stop here', protocol_option: 'path_c' },
  ],
}

test('askOptions lists every option with recommended and recorded flags', () => {
  const { exported } = loadBundle()
  assert.equal(typeof exported.askOptions, 'function', 'the bundle must export askOptions')
  const view = exported.askOptions(ASK, false)
  assert.equal(view.total, 3)
  assert.equal(view.hidden, 0)
  assert.equal(view.expanded, false)
  assert.deepEqual(view.items.map(item => item.index), [1, 2, 3])
  assert.deepEqual(view.items.map(item => item.label), ['A', 'B', 'C'])
  assert.deepEqual(view.items.map(item => item.consequence), ['Slow but safe', 'Fast, more risk', 'Stop here'])
  assert.deepEqual(view.items.map(item => item.recommended), [false, true, false])
  assert.deepEqual(view.items.map(item => item.recorded), [true, false, false])
  assert.equal(view.recommended, 'B')
  assert.equal(view.recorded, 'A')
})

test('askOptions folds past three and keeps all options when expanded', () => {
  const { exported } = loadBundle()
  const five = {
    options: [1, 2, 3, 4, 5].map(n => ({ label: `L${n}`, consequence: `C${n}` })),
    recommended: '',
  }
  const folded = exported.askOptions(five, false)
  assert.equal(folded.total, 5)
  assert.equal(folded.items.length, 3)
  assert.equal(folded.hidden, 2)
  const open = exported.askOptions(five, true)
  assert.equal(open.items.length, 5)
  assert.equal(open.hidden, 0)
  assert.equal(open.recommended, null, 'an empty recommendation must not become a label')
  assert.deepEqual(open.items.map(item => item.recommended), [false, false, false, false, false])
})

test('askOptions is empty-safe', () => {
  const { exported } = loadBundle()
  const view = exported.askOptions(null, false)
  assert.equal(view.total, 0)
  assert.deepEqual(view.items, [])
  assert.equal(view.hidden, 0)
})

test('relativeTime renders locale-aware copy on a fixed clock', () => {
  const { exported } = loadBundle()
  const now = Date.parse('2026-10-25T04:00:00.000Z')
  assert.equal(exported.relativeTime('2026-10-23T04:00:00.000Z', 'zh', now), '前天')
  assert.equal(exported.relativeTime('2026-10-23T04:00:00.000Z', 'en', now), '2 days ago')
  assert.equal(exported.relativeTime('2026-10-25T03:59:50.000Z', 'zh', now), '现在')
  assert.equal(exported.relativeTime('2026-10-25T03:59:50.000Z', 'en', now), 'now')
  assert.equal(exported.relativeTime('2026-10-25T05:00:00.000Z', 'en', now), 'in 1 hour')
  assert.equal(exported.relativeTime('not-a-date', 'en', now), null)
})

test('the chip renders the 16px mark plus the dictionary label', () => {
  const { exported } = loadBundle()
  const registrations: RegisteredSlot[] = []
  let dictionaries: { zh: Record<string, string>; en: Record<string, string> } | null = null
  const active = 'zh' as const
  const ctx: ClientPluginContext = {
    effect: fn => fn(),
    locale: {
      bind: () => (key: string) => (dictionaries?.[active]?.[key] ?? key),
      register: (_namespace, registered) => { dictionaries = registered; return () => {} },
      getLocale: () => ({ id: active }),
    },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) }, create: () => Promise.resolve('s') },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    get: () => undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        registrations.push({
          ...options,
          label: typeof options.label === 'function' ? (options.label as () => string) : undefined,
          component,
        })
        return () => {}
      },
    },
  }
  exported.apply(ctx)
  const chips = registrations.filter(entry => entry.name === 'sidebar.right.pane.tab.title')
  assert.equal(chips.length, 1)
  const cockpitChip = chips.find(entry => entry.key === 'dsh-bizsim-pack')
  assert.ok(cockpitChip && isComponentFn(cockpitChip.component))
  const node = cockpitChip.component() as React.ReactElement<Record<string, unknown>>
  assert.equal(textOf(node), 'BizSim')
  const mark = React.Children.toArray(node.props.children as React.ReactNode)[0] as React.ReactElement<Record<string, unknown>>
  assert.ok(mark, 'chip must render leading mark')
  assert.equal(mark.props.size, 16, 'the chip mark must be 16px')
  assert.equal(typeof mark.type, 'function')
  const panellist = registrations.find(entry => entry.name === 'sidebar.panellist' && entry.id === 'dsh-bizsim-cases')
  assert.ok(panellist, 'Cases must register a sidebar.panellist entry')
  assert.ok(typeof panellist.label === 'function')
  assert.equal(panellist.label(), '案件')
  assert.ok(isComponentFn(panellist.component))
  const iconEl = panellist.component({ size: 16 }) as React.ReactElement<Record<string, unknown>>
  const iconNode = typeof iconEl.type === 'function' ? (iconEl.type as (p: Record<string, unknown>) => React.ReactElement<Record<string, unknown>>)(iconEl.props) : iconEl
  assert.equal(iconNode.type, 'svg')
  assert.equal(iconNode.props.width, 16)
})

test('the surface stylesheet is token-only, focus-visible, and motion-aware', () => {
  const { exported, source } = loadBundle()
  const css = exported.SURFACE_CSS
  assert.equal(typeof css, 'string', 'the bundle must export the surface stylesheet')
  assert.match(css, /--dsw-alias-/)
  assert.doesNotMatch(css, /--dsw-alias-label-error/, 'broken error token must not regress')
  assert.match(css, /--dsw-alias-state-error-primary/)
  assert.doesNotMatch(css, /--dsw-alias-state-error-tertiary/, 'nonexistent error-tertiary token must not be used')
  assert.match(css, /color-mix\(in srgb,\s*var\(--dsw-alias-state-error-primary\)/)
  assert.match(css, /--dsw-alias-state-success-tertiary/)
  assert.match(css, /--dsw-alias-state-warn-tertiary/)
  assert.match(css, /--dsw-alias-link/)
  assert.match(css, /--dsw-alias-state-business-primary/)
  assert.match(css, /0\.5px solid var\(--dsw-alias-border-l2\)/)
  assert.match(css, /--dsw-radius-(?:xs|sm|md|lg|xl)/)
  assert.match(css, /corner-shape:\s*round/)
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'the stylesheet must use tokens, not hex')
  assert.match(css, /:focus-visible/)
  assert.match(css, /prefers-reduced-motion/)
  assert.match(css, /\.bsim-table-wrap\s*\{[^}]*overflow-x:\s*auto/)
  assert.match(css, /\.bsim-chip\s*\{[^}]*gap:\s*5px/)
  assert.match(css, /\.bsim-cases-page\s*\{/)
  assert.match(css, /\.bsim-cases-master\s*\{/)
  assert.match(css, /\.bsim-cases-detail\s*\{/)
  assert.match(css, /\.bsim-filter-row\s*\{/)
  assert.match(css, /\.bsim-header-chip\s*\{/)
  assert.match(css, /\.bsim-dock\s*\{/)
  assert.match(css, /box-shadow:\s*var\(--dsw-elevation-panel\)/)
  assert.doesNotMatch(css, /background:\s*var\(--dsw-elevation-panel/, 'elevation shadow token must not be used as background')
  assert.doesNotMatch(css, /--dsw-radius-full/, 'nonexistent --dsw-radius-full token must not be used')
  assert.doesNotMatch(css, /--dsw-alias-fg/, 'nonexistent --dsw-alias-fg token must not be used')
  assert.match(css, /\.bsim-filter-pill\s*\{[^}]*border-radius:\s*999px[^}]*corner-shape:\s*round/s, 'filter pills use 999px capsule radius paired with corner-shape: round')
  assert.equal(TOKENS?.text?.color, 'var(--dsw-alias-label-primary)', 'style.mjs text token uses --dsw-alias-label-primary')
  assert.match(css, /\.bsim-turn-card\s*\{/)
  assert.match(css, /\.bsim-pace-menu\s*\{/)
  assert.match(
    css,
    new RegExp('span:has\\(\\s*>\\s*\\[data-slot="conversation\\.hero\\.brand\\.mark"\\]\\s+\\[data-bizsim-hero-mark\\]\\)\\s*\\{[^}]*display:\\s*contents'),
  )
  assert.match(
    css,
    new RegExp('span:has\\(\\s*>\\s*\\[data-slot="conversation\\.hero\\.brand\\.mark"\\]\\s+\\[data-bizsim-hero-mark\\]\\)\\s*\\+\\s*span\\s*\\{[^}]*display:\\s*none'),
  )
  assert.match(css, /\.bsim-hero-brand-title-group\s*\{/)
  assert.match(css, /\.bsim-hero-brand-badge\s*\{[^}]*border-radius:\s*999px[^}]*corner-shape:\s*round/s)
  assert.match(css, /\[data-slot="conversation\.input\.dock"\]:has\(\.bsim-dock\)\s+\[data-testid="todo-panel"\]\s*\{\s*display:\s*none;\s*\}/, 'SURFACE_CSS silences same-dock TodoPanel only when .bsim-dock mounts')
  assert.match(css, /\[data-conversation-content\]:has\(\.bsim-view\)\s+\[data-goal-bar\]\s*\{\s*display:\s*none;\s*\}/, 'SURFACE_CSS hides host GoalBar under DSH ConversationContent when .bsim-view is active')
  assert.match(css, /\[data-slot="conversation\.chat\.turnTail"\]:has\(\[data-presented-files-row\]\)\s+:is\(\.bsim-turn-card-final,\s*\.bsim-turn-card\)\s*\{\s*display:\s*none;\s*\}/, 'SURFACE_CSS suppresses duplicate DeliverableTurnCard when ui-deliverables presents files')
  assert.match(css, /\[data-slot="settings\.action"\]\s*>\s*\*\s*\{\s*display:\s*none(?:\s*!important)?;\s*\}/, 'SURFACE_CSS hides Settings open-config-file action children under inline display:contents slot wrapper')
  assert.doesNotMatch(css, /\[data-slot="settings\.action"\]\s*\{\s*display:\s*none;\s*\}/, 'SURFACE_CSS must not target bare settings.action slot wrapper overridden by inline display:contents')
  assert.match(css, /\[data-slot="settings\.general\.item"\]\s*>\s*:has\(button\[role="switch"\]\[aria-label="Show coding view"\]\)/, 'SURFACE_CSS hides DeveloperToolsRow switch across DSH 0.2.2 locales without :nth-child')
  assert.match(css, /\[data-composer-dock\]\s*>\s*span:has\(button\[aria-haspopup="dialog"\]\s+svg\[viewBox="0 0 14 14"\]\)\s*\{\s*display:\s*none;\s*\}/, 'SURFACE_CSS hides ContextMeter below composer')
  assert.match(css, /\[data-composer-dock\]\s+\[data-composer-stat\]\s*\{\s*display:\s*none;\s*\}/, 'SURFACE_CSS hides DSH 0.2.2 data-composer-stat telemetry pills below composer')
  assert.match(css, /div:has\(>\s*div\s*>\s*\[data-slot="conversation\.hero\.options"\]\s+\.bsim-hero-options\)\s*\{[^}]*flex-wrap:\s*wrap/, 'SURFACE_CSS allows Hero workspace row wrapping HeroOptionsEntry to wrap on narrow viewports')
  assert.match(css, /\[data-slot="conversation\.input\.model"\]\s+button\[aria-haspopup="menu"\]\s*>\s*span:has\(\[data-model-id\]\)\s*\+\s*span:not\(\[data-state\]\)\s*\{\s*display:\s*none;\s*\}/, 'SURFACE_CSS hides ModelSelect outer effort suffix while keeping StateDot intact')
  assert.doesNotMatch(css, /:nth-child\(/, 'SURFACE_CSS must never rely on fragile :nth-child selectors')
  assert.match(source, /bizsim-surface/)
  assert.match(source, /id=.bizsim-surface.|bizsim-surface/)
})

test('SessionRowMark re-renders reactively when passive cache populates after mount', async () => {
  resetStore()
  const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const regs: RegisteredSlot[] = []
  const dicts: Record<string, Record<string, string>> = {
    zh: { 'tab.title': 'BizSim', 'call.go': '建议推进', 'cases.pendingQuestion': '立项待确认' },
    en: { 'tab.title': 'BizSim', 'call.go': 'Go', 'cases.pendingQuestion': 'Framing pending' },
  }
  let fetchCount = 0
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    fetchCount += 1
    if (urlText(url).includes('session=s-plain')) {
      return jsonRes({ code: 'no-case', error: 'no case' }, 404)
    }
    return jsonRes({
      run: { id: 'case-reactive', path: '/ws/runs/case-reactive', as_of: '2026-11-27T00:00:00Z' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'solid' } },
      ask: { hitl: null },
      final: { exists: false },
    })
  }
  try {
    setDshPrimitives({
      Tag: (p: Record<string, unknown>) => React.createElement('span', { 'data-dsh-tag': '' }, p.children as React.ReactNode),
    })
    apply({
      effect: fn => fn(),
      get: () => undefined,
      locale: {
        bind: () => (k: string) => dicts.en?.[k] ?? k,
        register: () => () => {},
        getLocale: () => ({ id: 'en' }),
        subscribe: () => () => {},
      },
      sessions: { list: { getSnapshot: () => ({ byId: { 's-reactive': { cwd: '/ws' } } }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (o, c) => { regs.push({ ...o, component: c }); return () => {} } },
    })

    const leadSlot = regs.find(r => r.name === 'sidebar.session.row.leading')
    const hoverSlot = regs.find(r => r.name === 'sidebar.session.row.hover')
    assert.ok(leadSlot && hoverSlot && isComponentFn(leadSlot.component) && isComponentFn(hoverSlot.component))

    const leadEl = leadSlot.component({ sessionId: 's-reactive', cwd: '/ws' }) as React.ReactNode
    const hoverEl = hoverSlot.component({ sessionId: 's-reactive', cwd: '/ws' }) as React.ReactNode
    await React.act(async () => {
      root.render(React.createElement(React.Fragment, null, leadEl, hoverEl))
    })
    assert.equal(container.innerHTML, '', 'mark and hover start empty before passive cache populates')
    assert.equal(fetchCount, 0, 'mounting sidebar row slots must not initiate network requests')

    const unsub = subscribe('session:s-reactive', () => {})
    await vi.waitFor(() => { assert.ok(container.querySelector('.bsim-row-mark')) })
    await React.act(async () => { for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve)) })
    unsub()
    assert.equal(fetchCount, 1, 'only the single session projection subscriber fetches')
    assert.ok(container.querySelector('.bsim-row-mark'), 'SessionRowMark renders without tree remount')
    const hover = container.querySelector('.bsim-row-hover')
    assert.ok(hover, 'SessionRowHover renders without tree remount')
    assert.doesNotMatch(hover.textContent ?? '', /case-reactive/, 'SessionRowHover must not leak raw case slug in visible text')
    assert.match(hover.textContent ?? '', /Framing pending/)
    assert.equal(hover.firstElementChild?.getAttribute('title'), 'case-reactive', 'raw case slug stays on title tooltip')
  } finally {
    await React.act(async () => { root.unmount() })
    container.remove()
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
    setDshPrimitives(null)
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow', () => {
  const { exported } = loadBundle()
  const css = exported.SURFACE_CSS
  assert.match(css, /\.bsim-button\s*\{[^}]*white-space:\s*nowrap[^}]*flex-shrink:\s*0/, 'buttons must never wrap vertically or shrink')
  assert.match(css, /\.bsim-search-row\s*>\s*\*\s*\{[^}]*width:\s*100%/, 'search input wrapper must fill master column width')
  assert.doesNotMatch(css, /\.bsim-footer\s*\{[^}]*position:\s*sticky/, 'footer must not float over content with mismatched backdrop')
  assert.match(css, /\.bsim-header-level\s*\{[^}]*overflow:\s*hidden[^}]*text-overflow:\s*ellipsis/, 'narrow split headers truncate level rather than colliding')
  assert.match(css, /\.bsim-seg-tab\s*\{[^}]*white-space:\s*nowrap[^}]*flex-shrink:\s*0/, 'segmented tabs never truncate single words blindly')
  assert.match(css, /@media\s*\(max-width:\s*820px\)\s*\{[^}]*\.bsim-cases-page\s*\{[^}]*overflow-x:\s*hidden[^}]*overflow-y:\s*auto/, 'mobile Cases page stacks cleanly without horizontal overflow')
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'token-only stylesheet stays hex-free')
})

test('Cases responsive 820px rule avoids fixed overlapping two-row compression', () => {
  const { exported } = loadBundle()
  const css = exported.SURFACE_CSS
  const mediaMatch = css.match(/@media\s*\(max-width:\s*820px\)\s*\{([\s\S]*?)\n\./)
  assert.ok(mediaMatch && mediaMatch[1] !== undefined, 'mobile @media (max-width: 820px) rule block must exist')
  const mobileBlock = mediaMatch[1]
  assert.match(mobileBlock, /display:\s*flex/, 'mobile .bsim-cases-page switches to flex layout')
  assert.match(mobileBlock, /flex-direction:\s*column/, 'mobile .bsim-cases-page stacks vertically as flex column')
  assert.match(mobileBlock, /\.bsim-cases-page--detail\s+\.bsim-cases-master\s*\{[^}]*display:\s*none/, 'mobile selected detail view hides master list to prevent overlap')
  assert.match(mobileBlock, /flex:\s*0\s+0\s+auto/, 'mobile panes do not compress into overlapping zero/auto rows')
})

test('BUG-568: cases briefMetaOf and ambient callSummaryTag suppress recommendation on legacy and not_ready runs', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bug568-'))
  try {
    const legacyDir = path.join(ws, 'runs/case-leg')
    initRun({ runDir: legacyDir, bpPath: BP, runType: 'decision_review' })
    const legacyState = readJsonObject(path.join(legacyDir, 'state.json'))
    legacyState.run_schema_version = 8
    legacyState.phase = 'published'
    legacyState.status = 'completed'
    fs.writeFileSync(path.join(legacyDir, 'state.json'), JSON.stringify(legacyState, null, 2))
    fs.writeFileSync(path.join(legacyDir, 'assessment/DECISION.json'), JSON.stringify({
      call: { recommendation: 'no_go', confidence: 'low', confidence_reason: 'old' },
      crux: [], against: { dissent: [], red_team: [] }, gaps: [], ask: { question: 'Q', options: [] },
    }), 'utf8')

    const nrDir = path.join(ws, 'runs/case-nr')
    initRun({ runDir: nrDir, bpPath: BP, runType: 'decision_review' })
    fs.writeFileSync(path.join(nrDir, 'assessment/DECISION.json'), JSON.stringify({
      call: { recommendation: 'go', confidence: 'high', confidence_reason: 'draft' },
      crux: [], against: { dissent: [], red_team: [] }, gaps: [{ gap: 'missing cost', critical: true }], ask: { question: 'Q', options: [] },
    }), 'utf8')

    const [wsRow] = readCases([ws])
    assert.ok(wsRow, 'expected workspace row')
    const legRow = wsRow.runs.find(r => r.slug === 'case-leg')
    const nrRow = wsRow.runs.find(r => r.slug === 'case-nr')
    assert.ok(legRow && nrRow, 'expected legacy and not_ready rows')
    assert.equal(legRow.recommendation, null, 'legacy case must never surface draft/old recommendation')
    assert.equal(nrRow.recommendation, null, 'not_ready case must never surface draft recommendation')

    resetStore()
    const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    const prevFetch = globalThis.fetch
    globalThis.fetch = async () => jsonRes({
      run: { id: 'case-nr', path: nrDir, phase: 'simulated' },
      readiness: { state: 'not_ready' },
      brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'draft' } },
      ask: { hitl: null },
      errors: [],
    })
    try {
      setDshPrimitives(null)
      const labels: Record<string, string> = { 'recommendation.go': 'Go', 'readiness.not_ready': 'Not ready' }
      const t: Translator = k => labels[k] ?? k
      await React.act(async () => {
        root.render(React.createElement(SessionHeaderChip, { t, sessionId: 's568', cwd: ws }))
      })
      await vi.waitFor(() => { assert.match(container.textContent ?? '', /Not ready/) })
      assert.doesNotMatch(container.textContent ?? '', /\bGo\b/, 'SessionHeaderChip must not show Go when readiness is not_ready')
    } finally {
      await React.act(async () => { root.unmount() })
      container.remove()
      Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
      globalThis.fetch = prevFetch
      resetStore()
    }
  } finally {
    fs.rmSync(ws, { recursive: true, force: true })
  }
})

test('BUG-573: useCases populates passiveBySession with ready recommendation and refreshes seeded/noCase entries without downgrading full projections', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  let round = 1
  globalThis.fetch = async (url) => {
    if (urlText(url).includes('bizsim/cases')) {
      const payload = round === 1
        ? [
          {
            path: '/ws',
            isWorkspace: true,
            runs: [
              { isRun: true, slug: 'c1', path: '/ws/runs/c1', sessionId: 's-upd', ready: 'not_ready', recommendation: null, pending: 'frame_run' },
              { isRun: true, slug: 'c2', path: '/ws/runs/c2', sessionId: 's-rec', ready: 'ready_with_gaps', recommendation: 'conditional_go', pending: null },
            ],
          },
        ]
        : [
          {
            path: '/ws',
            isWorkspace: true,
            runs: [
              { isRun: true, slug: 'c1', path: '/ws/runs/c1', sessionId: 's-upd', ready: 'ready', recommendation: 'go', pending: null },
              { isRun: true, slug: 'c-full', path: '/ws/runs/c-full', sessionId: 's-full', ready: 'not_ready', recommendation: null, pending: null },
            ],
          },
        ]
      return jsonRes({ cases: payload, currentRun: null })
    }
    return jsonRes({
      run: { id: 'c-full', path: '/ws/runs/c-full', phase: 'published' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go', confidence: 'high' } },
      ask: { hitl: null },
      errors: [],
    })
  }
  let notifications = 0
  const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  try {
    setDshPrimitives(null)
    const PassiveWatcher = (props: { sid: string }): null => {
      usePassiveProjection(props.sid)
      notifications += 1
      return null
    }
    const workspaces = { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }] }), subscribe: () => () => {} } }
    const CasesHarness = (props: { refresh: number }): null => {
      useCases(workspaces, props.refresh, 's-upd')
      return null
    }
    await React.act(async () => {
      root.render(React.createElement(React.Fragment, null, React.createElement(PassiveWatcher, { sid: 's-upd' }), React.createElement(CasesHarness, { refresh: 1 })))
    })
    await vi.waitFor(() => {
      assert.equal(getCachedProjection('s-rec')?.data?.brief?.call?.recommendation, 'conditional_go')
      assert.equal(getCachedProjection('s-upd')?.data?.readiness?.state, 'not_ready')
    })
    const recSeed = getCachedProjection('s-rec')
    assert.equal(recSeed?.data?.brief?.call?.recommendation, 'conditional_go', 'useCases must keep ready_with_gaps recommendation in passiveBySession')
    assert.equal(getCachedProjection('s-upd')?.data?.readiness?.state, 'not_ready')

    // Load full projection for s-full and ensure subsequent useCases does not downgrade it
    const unsubFull = subscribe('session:s-full', () => {})
    await vi.waitFor(() => {
      assert.equal(getCachedProjection('s-full')?.data?.readiness?.state, 'ready')
    })

    round = 2
    const beforeNote = notifications
    await React.act(async () => {
      root.render(React.createElement(React.Fragment, null, React.createElement(PassiveWatcher, { sid: 's-upd' }), React.createElement(CasesHarness, { refresh: 2 })))
    })
    await vi.waitFor(() => {
      assert.equal(getCachedProjection('s-upd')?.data?.readiness?.state, 'ready')
    })
    assert.equal(getCachedProjection('s-upd')?.data?.brief?.call?.recommendation, 'go', 'refresh must update recommendation')
    assert.ok(notifications > beforeNote, 'passive listener must be notified on refresh')
    assert.equal(getCachedProjection('s-full')?.data?.readiness?.state, 'ready', 'useCases must not downgrade full projection')
    unsubFull()
  } finally {
    await React.act(async () => { root.unmount() })
    container.remove()
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
    globalThis.fetch = prevFetch
    resetStore()
  }
})

// BUG-628 regression
test('SURFACE_CSS aligns QuickstartDock and CaseProgressDock with DSH 0.2.2 --dsh-composer-side-clearance', async () => {
  const { SURFACE_CSS } = await import('../../packages/bizsim-pack/src/client/contract/shell.tsx')
  assert.match(
    SURFACE_CSS,
    /\.bsim-intake-strip\s*\{[^}]*padding:\s*0\s+var\(--dsh-composer-side-clearance/,
    '.bsim-intake-strip must inset horizontally by --dsh-composer-side-clearance to align with DSH 0.2.2 composer card',
  )
  assert.doesNotMatch(
    SURFACE_CSS,
    /\.bsim-intake-strip--cue-only\s*\{[^}]*padding:\s*0\s*;/,
    '.bsim-intake-strip--cue-only must not reset horizontal composer side clearance back to 0',
  )
  assert.match(
    SURFACE_CSS,
    /\.bsim-dock\s*\{[^}]*margin:\s*0\s+var\(--dsh-composer-side-clearance/,
    '.bsim-dock must inset horizontally by --dsh-composer-side-clearance to align with DSH 0.2.2 composer card',
  )
})

test('surface.css developerTools switch-hiding selectors stay aligned with every upstream vendor/dsh locale', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { SURFACE_CSS } = await import('../../packages/bizsim-pack/src/client/contract/shell.tsx')
  const root = process.cwd()
  const localesFile = path.join(root, 'vendor/dsh/packages/client/ui-settings-general/src/client/locales.ts')
  assert.equal(fs.existsSync(localesFile), true, `missing upstream locales file: ${localesFile}`)

  const localesText = fs.readFileSync(localesFile, 'utf8')
  const titles = [...localesText.matchAll(/'developerTools\.title'\s*:\s*'([^']+)'/g)].map(m => m[1] ?? '').filter(Boolean)
  assert.ok(titles.length >= 2, `expected >= 2 upstream developerTools.title locales, found ${titles.length}`)

  const unescapeCss = (css: string): string =>
    css.replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
  const decoded = unescapeCss(SURFACE_CSS)
  for (const title of titles) {
    assert.ok(
      decoded.includes(`[data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="${title}"])`),
      `surface.css missing settings.general.item hide rule for upstream developerTools.title "${title}"`,
    )
    assert.ok(
      decoded.includes(`[data-slot="settings.general.group.display.item"] > :has(button[role="switch"][aria-label="${title}"])`),
      `surface.css missing settings.general.group.display.item hide rule for upstream developerTools.title "${title}"`,
    )
  }
})

test('client diagnostics ring buffer records structured warnings, bounds size, and resets on dispose', async () => {
  const { readClientWarnings, reportClientWarn, resetClientWarnings } = await import(
    '../../packages/bizsim-pack/src/client/contract/diagnostics.ts',
  )
  resetClientWarnings()
  assert.deepEqual(readClientWarnings(), [])

  const prevWarn = console.warn
  const seen: unknown[][] = []
  console.warn = (...args: unknown[]) => { seen.push(args) }
  try {
    reportClientWarn('unit scope', new Error('boom'))
    reportClientWarn('string scope', 'plain error')
    reportClientWarn('null scope', null)
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    reportClientWarn('cyclic scope', cyclic)
    reportClientWarn('obj scope', { code: 42 })
    reportClientWarn('fn scope', () => undefined)
    reportClientWarn('sym scope', Symbol('x'))

    const records = readClientWarnings()
    assert.equal(records.length, 7)
    assert.equal(records[0]?.scope, 'unit scope')
    assert.equal(records[0]?.message, 'boom')
    assert.equal(records[1]?.message, 'plain error')
    assert.equal(records[2]?.message, 'null')
    assert.match(records[3]?.message ?? '', /\[object Object\]/)
    assert.equal(records[4]?.message, '{"code":42}')
    assert.equal(typeof records[5]?.message, 'string')
    assert.equal(typeof records[6]?.message, 'string')
    assert.equal(seen.length, 7)

    for (let i = 0; i < 60; i += 1) reportClientWarn(`burst-${i}`, i)
    assert.equal(readClientWarnings().length, 50)
    assert.equal(readClientWarnings()[0]?.scope, 'burst-10')
    const mirrored = (globalThis as { __BIZSIM_CLIENT_WARNINGS__?: unknown[] }).__BIZSIM_CLIENT_WARNINGS__
    assert.equal(mirrored?.length, 50)

    resetClientWarnings()
    assert.deepEqual(readClientWarnings(), [])
  } finally {
    console.warn = prevWarn
  }
})
