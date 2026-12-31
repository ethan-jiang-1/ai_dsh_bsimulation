import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import * as React from 'react'
import { loadClientBundle } from '../helpers/client-bundle.ts'
import { bootClient, flushMicro, mountReal, renderHtml, stripHtml } from '../helpers/real-react.ts'
import { entry, load, onStoreData, resetStore, subscribe } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { projectionState } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { RunSetState } from '../../packages/bizsim-pack/src/client/contract/helpers.tsx'
import type {
  ClientPluginContext,
  ProjectionViewState,
  SessionsSnapshot,
  SettingsViewState,
  Translator,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'

type SlotComponent = React.ComponentType<Record<string, unknown>>

interface SlotReg {
  name?: string
  id?: string
  key?: string
  label?: unknown
  inject?: (sessionId: string) => Record<string, unknown>
  component: SlotComponent
}

const CASE_ROWS = [
  { path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase: 'reviewed', ready: 'ready', session: 'unlinked', sessionId: null, pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
  { path: '/ws/runs/case-b', isRun: true, slug: 'case-b', question: 'Q2', phase: 'reviewed', ready: 'ready', session: 'linked', sessionId: 'session-x', pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null },
]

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

function casesFetch(): (url: string | URL | Request) => Promise<Response> {
  return async (url) => {
    if (requestUrl(url) === 'bizsim/cases') {
      return jsonRes({ cases: [{ path: '/ws', isWorkspace: true, runs: CASE_ROWS }] })
    }
    return jsonRes({})
  }
}

function fullSettingsView(overrides: Partial<SettingsViewState> = {}): SettingsViewState {
  return {
    loading: false,
    settings: null,
    error: null,
    unavailable: null,
    saving: false,
    saved: false,
    saveError: null,
    failedDraft: null,
    failedPatch: null,
    localeError: null,
    ...overrides,
  }
}

function findCardBySlug(container: HTMLElement, slug: string): HTMLElement | undefined {
  const cards = Array.from(container.querySelectorAll<HTMLElement>('.bsim-case'))
  return cards.find((card) => {
    const titleEl = card.querySelector('.bsim-case-question-title')
    const slugEl = card.querySelector('.bsim-case-slug')
    return titleEl?.getAttribute('title') === slug || slugEl?.textContent?.trim() === slug
  })
}

function makeCasesCtx({
  registrations,
  opened,
  created,
  byId = {},
  createSession,
}: {
  registrations: SlotReg[]
  opened?: string[]
  created?: unknown[]
  byId?: Record<string, { cwd?: string }>
  createSession?: (options: unknown) => Promise<string>
}): ClientPluginContext {
  return {
    effect: (fn) => { fn() },
    locale: {
      bind: () => key => key,
      register: () => () => {},
      getLocale: () => ({ active: 'en' }),
      subscribe: () => () => {},
    },
    sessions: {
      create: createSession ?? ((options) => {
        created?.push(options)
        return Promise.resolve('session-new')
      }),
      list: { getSnapshot: () => ({ byId }) },
    },
    workspaces: {
      list: {
        getSnapshot: () => ({
          items: [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }],
          phase: 'ready',
          state: 'idle',
        }),
        subscribe: () => () => {},
      },
    },
    get: name => (name === 'uiWorkspace' ? { openSession: (id: string) => { opened?.push(id) } } : undefined),
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        if (typeof component === 'function') {
          registrations.push({
            ...(typeof options.name === 'string' ? { name: options.name } : {}),
            ...(typeof options.id === 'string' ? { id: options.id } : {}),
            ...(typeof options.key === 'string' ? { key: options.key } : {}),
            ...(options.label !== undefined ? { label: options.label } : {}),
            ...(typeof options.inject === 'function'
              ? { inject: options.inject as (sessionId: string) => Record<string, unknown> }
              : {}),
            component: component as SlotComponent,
          })
        }
        return () => {}
      },
    },
  }
}

function makeDecisionCtx(
  registrations: SlotReg[],
  byId: Record<string, { cwd?: string }> = {},
): ClientPluginContext {
  const base = makeCasesCtx({ registrations, byId })
  return {
    ...base,
    sessions: {
      create: () => Promise.resolve('session-audit'),
      list: { getSnapshot: () => ({ byId }) },
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} },
    },
    get: () => undefined,
  }
}

test('the composer entry names the current pace in both locales', () => {
  const zh = bootClient('zh')
  const en = bootClient('en')
  const zhDicts = zh.dictionaries()
  const enDicts = en.dictionaries()
  assert.ok(zhDicts?.zh && enDicts?.en)
  const zhMap = zhDicts.zh
  const enMap = enDicts.en
  const tzh: Translator = key => zhMap[key] ?? key
  const ten: Translator = key => enMap[key] ?? key
  const label = (t: Translator, view: SettingsViewState): string => zh.exported.settingsEntryLabel(t, view)
  assert.equal(label(tzh, fullSettingsView({ loading: true, settings: null })), '设置', 'a loading read claims no pace')
  assert.equal(label(tzh, fullSettingsView({ settings: null })), '设置')
  assert.equal(label(tzh, fullSettingsView({ error: 'HTTP 500', settings: { pace: 'auto' } })), '设置 · 未读取')
  assert.equal(
    label(tzh, fullSettingsView({ settings: { pace: 'auto' }, saveError: 'HTTP 400' })),
    '设置',
    'a failed save claims no pace',
  )
  assert.equal(label(tzh, fullSettingsView({ settings: { pace: 'auto' } })), '设置 · 自动')
  assert.equal(label(tzh, fullSettingsView({ settings: { pace: 'fast' } })), '设置 · 快')
  assert.equal(label(tzh, fullSettingsView({ settings: { pace: 'medium' } })), '设置 · 中速')
  assert.equal(label(tzh, fullSettingsView({ settings: { pace: 'slow' } })), '设置 · 慢（尽调）')
  assert.equal(label(tzh, fullSettingsView({ settings: { pace: 'custom', pace_text: '先看现金流' } })), '设置 · 自定义')
  assert.equal(label(tzh, fullSettingsView({ settings: { pace: 'custom', pace_text: '' } })), '设置 · 自动')
  assert.equal(label(tzh, fullSettingsView({ settings: { pace: 'bogus' } })), '设置', 'a raw token is not rendered')
  assert.equal(zh.exported.settingsEntryLabel(ten, fullSettingsView({ settings: { pace: 'auto' } })), 'Settings · Auto')
  assert.equal(zh.exported.settingsEntryLabel(ten, fullSettingsView({ settings: { pace: 'fast' } })), 'Settings · Fast')
  assert.equal(zh.exported.settingsEntryLabel(ten, fullSettingsView({ settings: { pace: 'slow' } })), 'Settings · Slow (diligence)')
  assert.equal(
    zh.exported.settingsEntryLabel(ten, fullSettingsView({ error: 'x', settings: { pace: 'auto' } })),
    'Settings · Unavailable',
  )
  // The visible button is the formatter; the registration's own label stays the
  // feature name for host customization and cannot carry a pace.
  assert.match(zh.source, /settingsEntryLabel\(props\.t, view\)/)
  assert.match(zh.source, /['"]settings\.entryWith['"]/)
  const registration = zh.registration('conversation.input.left')
  assert.ok(registration)
  assert.equal(typeof registration.label, 'function')
})

test('a viewer-opened run is marked current', async () => {
  const { exported } = loadClientBundle()
  const registrations: SlotReg[] = []
  const previousFetch = globalThis.fetch
  const row = (runPath: string, sessionId: string | null) => ({
    path: runPath,
    isRun: true,
    slug: runPath.split('/').pop(),
    question: 'Q',
    phase: 'reviewed',
    updatedAt: '2026-11-13T00:00:00.000Z',
    ready: 'ready',
    session: sessionId ? 'linked' : 'unlinked',
    sessionId,
    pending: null,
    error: null,
  })
  globalThis.fetch = async (url, options = {}) => {
    if (requestUrl(url) === 'bizsim/cases') {
      const body = typeof options.body === 'string' ? (JSON.parse(options.body) as { session?: string }) : {}
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [row('/ws/runs/case-a', 'session-owner'), row('/ws/runs/case-b', null)],
        }],
        ...(body.session === 'session-viewer' ? { currentRun: '/ws/runs/case-a' } : {}),
      })
    }
    return jsonRes({})
  }
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    exported.apply(makeCasesCtx({ registrations }))
    const cases = registrations.find(item => item.key === 'dsh-bizsim-cases')
    assert.ok(cases)
    view = await mountReal(React.createElement(cases.component, {
      sessionId: 'session-viewer',
      t: (key: string) => key,
      locale: () => 'en',
    }))
    await vi.waitFor(() => {
      assert.equal(view!.container.querySelectorAll('.bsim-case').length, 2, 'both runs render')
    })
    const cards = Array.from(view.container.querySelectorAll<HTMLElement>('.bsim-case'))
    const [first, second] = cards
    assert.ok(first && second)
    assert.equal(first.querySelector('.bsim-case-question-title')?.getAttribute('title'), 'case-a', 'the bound run sorts first')
    assert.match(first.textContent ?? '', /cases\.current/, 'the viewer-opened run carries the current tag')
    assert.equal(second.querySelector('.bsim-case-question-title')?.getAttribute('title'), 'case-b')
    assert.doesNotMatch(second.textContent ?? '', /cases\.current/, 'the unrelated run is not current')
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('clicking a case passes its run path and view mode to openCase', async () => {
  const { exported } = loadClientBundle()
  const registrations: SlotReg[] = []
  const created: unknown[] = []
  const opened: string[] = []
  const entered: Array<{ run?: string; mode?: string }> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const target = requestUrl(url)
    if (target === 'bizsim/cases') {
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [
            {
              path: '/ws/runs/case-a',
              isRun: true,
              slug: 'case-a',
              question: 'Q1',
              phase: 'reviewed',
              updatedAt: '2026-11-13T00:00:00.000Z',
              ready: 'ready',
              session: 'linked',
              sessionId: 'session-a',
              pending: null,
              error: null,
            },
            {
              path: '/ws/runs/case-b',
              isRun: true,
              slug: 'case-b',
              question: 'Q2',
              phase: 'reviewed',
              updatedAt: '2026-11-13T00:00:00.000Z',
              ready: 'ready',
              session: 'unlinked',
              sessionId: null,
              pending: null,
              error: null,
            },
          ],
        }],
      })
    }
    if (target === 'bizsim/session/enter') {
      if (typeof options.body === 'string') {
        entered.push(JSON.parse(options.body) as { run?: string; mode?: string })
      }
      return jsonRes({})
    }
    return jsonRes({})
  }
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    exported.apply(makeCasesCtx({ registrations, opened, created }))
    const cases = registrations.find(item => item.key === 'dsh-bizsim-cases')
    assert.ok(cases, 'the Cases tab is registered')
    view = await mountReal(React.createElement(cases.component, {
      sessionId: 'session-x',
      t: (key: string) => key,
      locale: () => 'en',
    }))
    await vi.waitFor(() => {
      assert.equal(view!.container.querySelectorAll('.bsim-case').length, 2, 'the Cases page rendered both runs')
    })
    const cardA = findCardBySlug(view.container, 'case-a')
    const cardB = findCardBySlug(view.container, 'case-b')
    const btnA = cardA?.querySelector('button')
    const btnB = cardB?.querySelector('button')
    assert.ok(btnA && btnB)
    await React.act(async () => {
      btnA.click()
      await flushMicro()
    })
    await React.act(async () => {
      btnB.click()
      await flushMicro()
    })
    assert.deepEqual(entered.map(body => body.run), ['/ws/runs/case-a', '/ws/runs/case-b'])
    assert.deepEqual(entered.map(body => body.mode), ['view', 'view'])
    assert.deepEqual(created, [
      { workspaceId: 'w1', agentPreset: 'lead' },
      { workspaceId: 'w1', agentPreset: 'lead' },
    ])
    assert.deepEqual(opened, ['session-new', 'session-new'])
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a malformed case row renders its error and does not offer a failing open', async () => {
  const { exported } = loadClientBundle()
  const registrations: SlotReg[] = []
  const entered: unknown[] = []
  const previousFetch = globalThis.fetch
  const badRow = {
    path: '/ws/runs/case-bad', isRun: true, slug: 'case-bad', question: null, phase: null,
    updatedAt: null, ready: 'not_ready', session: 'unlinked', sessionId: null, pending: null,
    error: 'Unexpected token { in JSON at position 1',
  }
  const goodRow = {
    path: '/ws/runs/case-good', isRun: true, slug: 'case-good', question: 'Q?', phase: 'reviewed',
    updatedAt: '2026-11-13T00:00:00.000Z', ready: 'ready', session: 'linked', sessionId: 'session-a',
    pending: null, error: null,
  }
  globalThis.fetch = async (url, options = {}) => {
    const target = requestUrl(url)
    if (target === 'bizsim/cases') {
      return jsonRes({ cases: [{ path: '/ws', isWorkspace: true, runs: [badRow, goodRow] }] })
    }
    if (target === 'bizsim/session/enter') {
      if (typeof options.body === 'string') entered.push(JSON.parse(options.body))
      return jsonRes({})
    }
    return jsonRes({})
  }
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    exported.apply(makeCasesCtx({ registrations }))
    const cases = registrations.find(item => item.key === 'dsh-bizsim-cases')
    assert.ok(cases)
    view = await mountReal(React.createElement(cases.component, {
      sessionId: 'session-x',
      t: (key: string) => key,
      locale: () => 'en',
    }))
    await vi.waitFor(() => {
      assert.equal(view!.container.querySelectorAll('.bsim-case').length, 2)
    })
    const badCard = findCardBySlug(view.container, 'case-bad')
    const goodCard = findCardBySlug(view.container, 'case-good')
    assert.ok(badCard && goodCard, 'the malformed run still renders a card')

    const visible = badCard.textContent ?? ''
    assert.match(visible, /cases\.unreadable/, 'the card names the read failure')
    assert.doesNotMatch(visible, /Unexpected token/, 'the raw parser text is not the visible line')
    const badButton = badCard.querySelector('button')
    assert.ok(badButton, 'the card has an Open button')
    assert.equal(badButton.disabled, true, 'Open is disabled for an unreadable row')

    await React.act(async () => {
      badButton.click()
      await flushMicro()
    })
    assert.equal(entered.length, 0, 'a guarded open does not start the failing case')

    const goodButton = goodCard.querySelector('button')
    assert.ok(goodButton)
    assert.match(goodCard.textContent ?? '', /cases\.open/)
    await React.act(async () => {
      goodButton.click()
      await flushMicro()
    })
    assert.equal(entered.length, 1, 'a readable sibling still opens')
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('the loaded Brief, Decision, and Process link FINAL through the session', async () => {
  const { exported } = loadClientBundle()
  const projection = {
    run: { id: 'case-a', path: '/ws/runs/case-a', type: 'decision_review', iteration: 1, schema: 11, as_of: '2026-11-13T00:00:00.000Z' },
    brief: {
      call: { recommendation: 'go', confidence: 'high', confidence_reason: 'the pilot clears the bar', owner: 'CEO', clock: 'Q1', trigger: null },
      crux: [{ claim: 'pricing holds', why: 'two paid pilots', refs: ['B-001'] }],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [],
      ask: { question: 'Which route?', options: [], recommended: null, recorded: null },
      instrument: { not_done: '', validation: { conditions: [] } },
    },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Which route?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: null },
    audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    readiness: { state: 'ready', missing: [] },
    missing: [],
    errors: [],
    legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: true },
    session: 'linked',
  }
  const processDoc = {
    scope: { kind: 'simulated', owners: ['operator'], counts: { operator: 1 }, status: 'human_review_needed' },
    phases: [],
    gates: [],
    verdicts: [],
    pev: null,
    hitl: [],
    checks: { total: 0, shown: 0, rows: [] },
    truncated: false,
    errors: [],
    stage: 'done',
    summary: { key: 'reviewedNone', params: {} },
    exception: null,
  }
  const previousFetch = globalThis.fetch
  globalThis.fetch = async url => jsonRes(requestUrl(url).includes('detail=process') ? processDoc : projection)
  const mounted: Array<Awaited<ReturnType<typeof mountReal>>> = []
  try {
    const registrations: SlotReg[] = []
    exported.apply(makeDecisionCtx(registrations, { 'session-audit': { cwd: '/ws' } }))
    const props = { sessionId: 'session-audit', cwd: '/ws', t: (key: string) => key, locale: () => 'en', useSessions: () => '/ws' }
    const brief = registrations.find(item => item.key === 'dsh-bizsim-pack')
    const decision = registrations.find(item => item.name === 'conversation.view')
    assert.ok(brief && decision, 'the loaded cockpit hub and Decision view are registered')

    const briefView = await mountReal(React.createElement(brief.component, props))
    mounted.push(briefView)
    const decisionView = await mountReal(React.createElement(decision.component, props))
    mounted.push(decisionView)
    const processView = await mountReal(React.createElement(brief.component, {
      ...props,
      useTabInfo: () => ({ tab: { navigation: { params: { section: 'process' }, revision: 1 } } }),
    }))
    mounted.push(processView)

    await vi.waitFor(() => {
      for (const m of mounted) {
        assert.ok(m.container.querySelector('a[href]'), 'expected FINAL link anchor')
      }
    })
    const found = mounted.map(m => Array.from(m.container.querySelectorAll('a[href]')).map(a => a.getAttribute('href')))
    assert.deepEqual(found, [
      ['bizsim/final?session=session-audit'],
      ['bizsim/final?session=session-audit', 'bizsim/final?session=session-audit&format=clean'],
      ['bizsim/final?session=session-audit'],
    ])
  } finally {
    for (const m of mounted) await m.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('two runs in one workspace render distinct keys and one busy card', async () => {
  const gate: { release?: (sid: string) => void } = {}
  const registrations: SlotReg[] = []
  const { exported } = loadClientBundle()
  exported.apply(makeCasesCtx({
    registrations,
    byId: { 'session-x': { cwd: '/ws' } },
    createSession: () => new Promise<string>((resolve) => { gate.release = resolve }),
  }))
  const previousFetch = globalThis.fetch
  const fetchCases = casesFetch()
  globalThis.fetch = async url => fetchCases(url)
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const cases = registrations.find(item => item.key === 'dsh-bizsim-cases')
    assert.ok(cases)
    const props = {
      sessionId: 'session-x',
      useSessions: (selector: (state: SessionsSnapshot) => unknown) => selector({ byId: { 'session-x': { cwd: '/ws' } } }),
      t: (key: string) => key,
      locale: () => 'en',
    }
    view = await mountReal(React.createElement(cases.component, props))
    await vi.waitFor(() => {
      assert.equal(view!.container.querySelectorAll('.bsim-case').length, 2)
    })
    const cardA = findCardBySlug(view.container, 'case-a')
    const cardB = findCardBySlug(view.container, 'case-b')
    assert.ok(cardA && cardB)
    const btnA = cardA.querySelector('button')
    const btnB = cardB.querySelector('button')
    assert.ok(btnA && btnB)
    assert.equal(btnA.disabled, false)
    assert.equal(btnB.disabled, false)

    await React.act(async () => {
      btnA.click()
      await flushMicro()
    })
    await vi.waitFor(() => {
      const updatedA = findCardBySlug(view!.container, 'case-a')?.querySelector('button')
      const updatedB = findCardBySlug(view!.container, 'case-b')?.querySelector('button')
      assert.ok(updatedA && updatedB)
      assert.equal(updatedA.disabled, true, 'case-a button is disabled while opening')
      assert.match(updatedA.textContent ?? '', /cases\.opening/, 'only case-a shows opening label')
      // cases.tsx sets disableOpen={anyOpening && opening.id !== item.row.path} on sibling cards,
      // so case-b's button is disabled to block concurrent opens while keeping the idle cases.open label.
      assert.equal(updatedB.disabled, true, 'sibling case-b button is disabled via disableOpen during active open')
      assert.match(updatedB.textContent ?? '', /cases\.open/, 'sibling case-b keeps idle open label')
      assert.doesNotMatch(updatedB.textContent ?? '', /cases\.opening/, 'sibling case-b is not marked busy')
    })

    await React.act(async () => {
      gate.release?.('session-new')
      await flushMicro()
    })
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('the current run is marked from the session binding', async () => {
  const registrations: SlotReg[] = []
  const { exported } = loadClientBundle()
  exported.apply(makeCasesCtx({
    registrations,
    byId: { 'session-x': { cwd: '/ws' } },
  }))
  const previousFetch = globalThis.fetch
  const fetchCases = casesFetch()
  globalThis.fetch = async url => fetchCases(url)
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const cases = registrations.find(item => item.key === 'dsh-bizsim-cases')
    assert.ok(cases)
    view = await mountReal(React.createElement(cases.component, {
      sessionId: 'session-x',
      useSessions: (selector: (state: SessionsSnapshot) => unknown) => selector({ byId: { 'session-x': { cwd: '/ws' } } }),
      t: (key: string) => key,
      locale: () => 'en',
    }))
    await vi.waitFor(() => {
      assert.equal(view!.container.querySelectorAll('.bsim-case').length, 2)
    })
    const cardA = findCardBySlug(view.container, 'case-a')
    const cardB = findCardBySlug(view.container, 'case-b')
    assert.ok(cardA && cardB)
    assert.doesNotMatch(cardA.textContent ?? '', /cases\.current/, 'case-a is not current')
    assert.match(cardB.textContent ?? '', /cases\.current/, 'case-b is marked current from session binding')
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a not-ready run still shows the fetched phase rail and checks', async () => {
  const registrations: SlotReg[] = []
  const { exported } = loadClientBundle()
  exported.apply(makeDecisionCtx(registrations, { 'session-x': { cwd: '/ws' } }))
  const previousFetch = globalThis.fetch
  const projection = {
    run: { id: 'case-a', path: '/ws/runs/case-a', type: 'decision_review', iteration: 1, schema: 11, as_of: '2026-11-13T00:00:00.000Z' },
    brief: null,
    readiness: { state: 'not_ready', missing: [{ field: 'brief' }] },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { sources: [] }, audit: { dids: 0, decisions: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    missing: [{ field: 'brief' }], errors: [], legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: false }, session: 'linked',
  }
  const detail = {
    scope: { kind: 'simulated', counts: { operator: 1 } },
    phases: [{
      id: 'intake',
      stage: 'current',
      summary: { key: 'phase.intake', params: {} },
      exception: null,
      gates: [{ gate: 'check:intake', last: 'PASS', attempts: 1, fails: 0 }],
      artifacts: [],
    }],
    gates: [{ gate: 'check:intake', attempts: 1, fails: 0 }],
    verdicts: [], pev: null, hitl: [], checks: { total: 0, shown: 0, rows: [] }, truncated: false, errors: [],
  }
  globalThis.fetch = async url => jsonRes(requestUrl(url).includes('detail=process') ? detail : projection)
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const hub = registrations.find(item => item.key === 'dsh-bizsim-pack')
    assert.ok(hub)
    view = await mountReal(React.createElement(hub.component, {
      sessionId: 'session-x',
      useSessions: (selector: (state: SessionsSnapshot) => unknown) => selector({ byId: { 'session-x': { cwd: '/ws' } } }),
      useTabInfo: () => ({ tab: { navigation: { params: { section: 'process' }, revision: 1 } } }),
      t: (key: string) => key,
      locale: () => 'en',
    }))
    await vi.waitFor(() => {
      const text = view!.text()
      assert.match(text, /intake/)
      assert.match(text, /check:intake/)
    })
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a run-set refusal renders the parent and run-set paths', async () => {
  resetStore()
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes(
    { code: 'run-set-as-workspace', workspace: '/parent', error: 'this workspace is a run set, not a project directory' },
    404,
  )
  try {
    const unsubscribe = subscribe('session:session-x', () => {})
    await flushMicro()
    unsubscribe()
    const failure = entry('session:session-x').failure
    assert.ok(failure)
    assert.equal(failure.code, 'run-set-as-workspace')
    assert.equal(failure.workspace, '/parent', 'the store dropped the parent path')
    const text = renderHtml(React.createElement(RunSetState, { t: (key: string) => key, workspace: failure.workspace, runSet: '/ws' }))
    assert.match(text, /\/parent/)
    assert.match(text, /\/ws/)
  } finally {
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a late projection response does not rearm polling after unsubscribe', async () => {
  resetStore()
  const previousFetch = globalThis.fetch
  let fetches = 0
  const gate: { release?: () => void } = {}
  globalThis.fetch = async () => {
    fetches += 1
    if (fetches === 1) await new Promise<void>((resolve) => { gate.release = resolve })
    return jsonRes({ run: { id: 'case-a' } })
  }
  const key = '/tmp/bsim-poll-after-unsubscribe'
  try {
    const unsubscribe = subscribe(key, () => {})
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(fetches, 1)
    unsubscribe()
    gate.release?.()
    await new Promise(resolve => setImmediate(resolve))
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(entry(key).timer, null, 'the late response rearmed the poll')
  } finally {
    resetStore()
    globalThis.fetch = previousFetch
  }
})

test('the conversation view injection carries the session id', async () => {
  const { exported } = loadClientBundle()
  const registrations: SlotReg[] = []
  const urls: string[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url) => { urls.push(requestUrl(url)); return jsonRes(null) }
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    exported.apply(makeDecisionCtx(registrations))
    const reg = registrations.find(item => item.name === 'conversation.view')
    assert.ok(reg && reg.inject, 'the decision view registers')
    const injected = reg.inject('session-9')
    assert.equal(injected.sessionId, 'session-9', 'the injection carries the session')
    const props = { ...injected, sessionId: 'session-9', t: (key: string) => key, locale: () => 'en' }
    view = await mountReal(React.createElement(reg.component, props))
    await vi.waitFor(() => {
      assert.ok(
        urls.some(url => url.includes('session=session-9')),
        `the projection must be session-keyed (got ${urls.join(', ')})`,
      )
    })
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('an older projection response cannot overwrite a newer one', async () => {
  const pending: Array<(res: Response) => void> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = () => new Promise<Response>(resolve => pending.push(resolve))
  const flush = async () => { for (let i = 0; i < 4; i += 1) await new Promise(resolve => setImmediate(resolve)) }
  resetStore()
  const seen: ProjectionViewState[] = []
  const key = 'session:s1'
  const unsubscribe = subscribe(key, snapshot => seen.push(snapshot))
  try {
    assert.equal(pending.length, 1, 'subscribe starts one load')
    load(key)
    assert.equal(pending.length, 2, 'the focus load is a second request')
    pending[1]!(jsonRes({ run: { id: 'newer' } }))
    await flush()
    pending[0]!(jsonRes({ run: { id: 'older' } }))
    await flush()
    assert.equal(seen[seen.length - 1]?.data?.run?.id, 'newer', 'the late older answer must not win')
  } finally {
    unsubscribe()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('the decision view renders a session projection when inject cwd is absent', async () => {
  const { exported } = loadClientBundle()
  const projection = {
    run: { id: 'case-x', path: '/ws/case-x', type: 'quick_review', iteration: 1, schema: 11 },
    brief: {
      call: { recommendation: 'go', confidence: 'high', confidence_reason: '', owner: 'CEO', clock: 'Q1', trigger: null },
      crux: [],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [],
      ask: { question: 'Q?', options: [], recommended: null, recorded: null },
      instrument: { not_done: '', validation: { conditions: [] } },
    },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: null },
    audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    readiness: { state: 'ready', missing: [] },
    missing: [],
    errors: [],
    legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: true },
    session: 'linked',
  }
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => jsonRes(projection)
  let view: Awaited<ReturnType<typeof mountReal>> | undefined
  try {
    const registrations: SlotReg[] = []
    exported.apply(makeDecisionCtx(registrations))
    const reg = registrations.find(item => item.name === 'conversation.view')
    assert.ok(reg && reg.inject)
    const props = { ...reg.inject('session-9'), sessionId: 'session-9', cwd: undefined, t: (key: string) => key, locale: () => 'en' }
    view = await mountReal(React.createElement(reg.component, props))
    await vi.waitFor(() => {
      const text = stripHtml(view!.html())
      assert.match(text, /view\.decision/, 'the fetched document renders')
      assert.match(text, /\bgo\b/, 'the recommendation value renders')
    })
    assert.doesNotMatch(stripHtml(view.html()), /brief\.noWorkspace/, 'a fetched session projection must render without a cwd')
  } finally {
    await view?.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a no-run answer clears the stored projection data', async () => {
  const queue: Response[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => queue.shift() ?? jsonRes({})
  resetStore()
  const seen: ProjectionViewState[] = []
  const key = 'session:no-run'
  queue.push(jsonRes({ run: { id: 'case-a' } }))
  const unsubscribe = subscribe(key, snapshot => seen.push(snapshot))
  try {
    await flushMicro()
    assert.equal(seen[seen.length - 1]?.data?.run?.id, 'case-a', 'the first answer lands')
    queue.push(jsonRes({ code: 'no-run' }, 404))
    load(key)
    await flushMicro()
    assert.equal(seen[seen.length - 1]?.data, null, 'the store drops the previous case')
    assert.equal(seen[seen.length - 1]?.failure?.code, 'no-run')
  } finally {
    unsubscribe()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a superseded projection failure cannot blank newer data', async () => {
  const pending: Array<{ resolve: (res: Response) => void; reject: (err: Error) => void }> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = () => new Promise<Response>((resolve, reject) => pending.push({ resolve, reject }))
  resetStore()
  const seen: ProjectionViewState[] = []
  const key = 'session:failure-order'
  const unsubscribe = subscribe(key, snapshot => seen.push(snapshot))
  try {
    load(key)
    pending[1]!.resolve(jsonRes({ run: { id: 'newer' } }))
    await flushMicro()
    pending[0]!.reject(new Error('network down'))
    await flushMicro()
    assert.equal(seen[seen.length - 1]?.data?.run?.id, 'newer', 'the newer answer stays')
    assert.equal(seen[seen.length - 1]?.error, null, 'the older failure must not surface')
  } finally {
    unsubscribe()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('a response after resetStore does not wake the old entry', async () => {
  const pending: Array<(res: Response) => void> = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = () => new Promise<Response>(resolve => pending.push(resolve))
  resetStore()
  const seen: ProjectionViewState[] = []
  const unsubscribe = subscribe('session:reset', snapshot => seen.push(snapshot))
  try {
    resetStore()
    pending[0]!(jsonRes({ run: { id: 'late' } }))
    await flushMicro()
    assert.equal(seen.length, 1, 'the orphaned listener is not notified after a reset')
  } finally {
    unsubscribe()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('the sidebar and Process tab render a session projection without a cwd', async () => {
  const { exported } = loadClientBundle()
  const projection = {
    run: { id: 'case-x', path: '/ws/case-x', type: 'quick_review', iteration: 1, schema: 11 },
    brief: {
      call: { recommendation: 'go', confidence: 'high', confidence_reason: '', owner: 'CEO', clock: 'Q1', trigger: null },
      crux: [],
      change: [],
      against: { dissent: [], red_team: [] },
      gaps: [],
      ask: { question: 'Q?', options: [], recommended: null, recorded: null },
      instrument: { not_done: '', validation: { conditions: [] } },
    },
    process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
    ask: { question: 'Q?', options: [], recommended: null, hitl: null, recorded: null },
    provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: null },
    audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
    reliability: { evidence: { state: 'unknown' }, panel: { state: 'missing' }, validation: { state: 'missing' } },
    readiness: { state: 'ready', missing: [] },
    missing: [],
    errors: [],
    legacy: false,
    final: { path: 'deliverables/FINAL.md', exists: true },
    session: 'linked',
  }
  const processDoc = {
    scope: { kind: 'simulated', owners: [], counts: {}, status: 'none' },
    phases: [], gates: [], verdicts: [], pev: null, hitl: [],
    checks: { total: 0, shown: 0, rows: [] }, truncated: false, errors: [], stage: 'done',
    summary: { key: 'reviewedNone', params: {} }, exception: null,
  }
  const urls: string[] = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const target = requestUrl(url)
    urls.push(target)
    return jsonRes(target.includes('detail=process') ? processDoc : projection)
  }
  const mounted: Array<Awaited<ReturnType<typeof mountReal>>> = []
  try {
    const registrations: SlotReg[] = []
    exported.apply(makeDecisionCtx(registrations))
    const props = { sessionId: 'session-9', cwd: undefined, t: (key: string) => key, locale: () => 'en' }
    const hubEntry = registrations.find(item => item.key === 'dsh-bizsim-pack')
    assert.ok(hubEntry, 'dsh-bizsim-pack registers')
    mounted.push(await mountReal(React.createElement(hubEntry.component, props)))
    mounted.push(await mountReal(React.createElement(hubEntry.component, {
      ...props,
      useTabInfo: () => ({ tab: { navigation: { params: { section: 'process' }, revision: 1 } } }),
    })))
    await vi.waitFor(() => {
      assert.ok(
        urls.filter(url => url.includes('session=session-9')).length >= 2,
        `both tabs ask the session projection (got ${urls.join(', ')})`,
      )
    })
    for (const view of mounted) {
      assert.doesNotMatch(view.text(), /brief\.noWorkspace/, 'a session projection renders without a cwd')
    }
  } finally {
    for (const view of mounted) await view.unmount()
    globalThis.fetch = previousFetch
    resetStore()
  }
})

test('the no-case hint names the live entry', () => {
  const b = bootClient()
  const dicts = b.dictionaries()
  assert.ok(dicts?.zh && dicts?.en)
  const zh = dicts.zh
  const en = dicts.en
  assert.doesNotMatch(zh['brief.noCaseHint'] ?? '', /新建推演/, 'the zh hint names the retired entry')
  assert.doesNotMatch(zh['brief.noCaseHint'] ?? '', /(^|[^A-Za-z])Cases([^A-Za-z]|$)/, 'the zh hint mixes the English page name')
  assert.match(zh['brief.noCaseHint'] ?? '', /新会话/)
  assert.match(zh['brief.noCaseHint'] ?? '', /提交 BP/)
  assert.doesNotMatch(en['brief.noCaseHint'] ?? '', /New simulation/, 'the en hint names the retired entry')
  assert.match(en['brief.noCaseHint'] ?? '', /new session/)
  assert.match(en['brief.noCaseHint'] ?? '', /paste the BP/)
  assert.match(zh['cases.entryHint'] ?? '', /新会话/)
})

// BUG-1039 regression
test('terminal not-a-run and state-unreadable responses clear stale projection data', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  let mode: 'ok' | 'not-a-run' | 'state-unreadable' = 'ok'
  globalThis.fetch = async () => {
    if (mode === 'ok') return jsonRes({ run: { id: 'case-A', phase: 'reviewed' }, readiness: { state: 'ready' } })
    if (mode === 'not-a-run') return jsonRes({ error: 'run bundle not found', code: 'not-a-run' }, 404)
    return jsonRes({ error: 'state.json is unreadable', code: 'state-unreadable' }, 400)
  }
  try {
    load('session:s-term')
    await flushMicro()
    assert.equal(entry('session:s-term').data?.run?.id, 'case-A')

    for (const nextMode of ['not-a-run', 'state-unreadable'] as const) {
      mode = 'ok'
      load('session:s-term')
      await flushMicro()
      mode = nextMode
      load('session:s-term')
      await flushMicro()
      const view = entry('session:s-term')
      assert.equal(view.data, null, `${nextMode} must clear stale data`)
      assert.equal(view.syncStale, false)
      assert.equal(projectionState(view).kind, 'error')
    }
  } finally {
    globalThis.fetch = prevFetch
    resetStore()
  }
})

// BUG-1040 regression
test('late projection response after last unsubscribe does not mutate cache or fire dataHooks', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  let resolveFetch: ((res: Response) => void) | undefined
  globalThis.fetch = () => new Promise<Response>((resolve) => { resolveFetch = resolve })
  const events: string[] = []
  const offData = onStoreData((key) => { events.push(`data:${key}`) })
  try {
    const unsub = subscribe('session:s-unsub', () => {})
    unsub()
    assert.ok(resolveFetch, 'fetch must have been started')
    resolveFetch(jsonRes({ run: { id: 'case-LATE', phase: 'closed' }, readiness: { state: 'ready' } }))
    await flushMicro()
    assert.equal(entry('session:s-unsub').data, null, 'late response after last unsubscribe must be dropped')
    assert.deepEqual(events, [], 'dataHooks must not fire for stale response after unsubscribe')
  } finally {
    offData()
    globalThis.fetch = prevFetch
    resetStore()
  }
})
