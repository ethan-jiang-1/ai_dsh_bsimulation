import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { act, createElement, type ReactNode } from 'react'
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'
import { setDshPrimitives, type DshPrimitivesMap } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { BizSimHeroMark } from '../../packages/bizsim-pack/src/client/contract/helpers.tsx'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { QuickstartDock, HeroOptionsEntry, resetQuickstartState } from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx'
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'
import { CaseProgressDock } from '../../packages/bizsim-pack/src/client/ambient/ambient.tsx'
import { briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx'
import { ImportFolderEntry, getIntakeState, importFolderForSession, resetIntakeState } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'
import { chooseProject } from '../../packages/bizsim-pack/src/client/contract/actions.ts'
import { entry as storeEntry, resetStore, store } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { markViewSession } from '../../packages/bizsim-pack/src/client/contract/viewer-lock.ts'
import type { ClientPluginContext, InputActions, InputSnapshot, Translator } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import type { ProjectionData } from '../../packages/bizsim-pack/src/shared/contracts.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { mountReal, type MountedReal } from '../helpers/real-react.ts'
import { ROOT } from '../helpers/paths.ts'

interface MockPrimitiveProps {
  children?: ReactNode | undefined
  className?: string | undefined
  disabled?: boolean | undefined
  role?: string | undefined
  state?: string | undefined
  tone?: string | undefined
  size?: number | undefined
  'aria-label'?: string | undefined
  'aria-expanded'?: boolean | undefined
  'aria-pressed'?: boolean | undefined
  onClick?: (() => void) | undefined
}

const makeT = (dict: Record<string, string>): Translator => key => dict[key] ?? key
const zhT: Translator = makeT(ZH)
const zhText = (key: string): string => ZH[key] ?? ''
const createClient = (primitives: DshPrimitivesMap | null) => {
  setDshPrimitives(primitives)
  return { apply, inject }
}

const mockButton = (props: MockPrimitiveProps): ReactNode => createElement(
  'button',
  {
    type: 'button',
    className: props.className,
    disabled: props.disabled,
    role: props.role,
    'aria-label': props['aria-label'],
    'aria-expanded': props['aria-expanded'],
    'aria-pressed': props['aria-pressed'],
    onClick: props.onClick,
  },
  props.children,
)

const mockTag = (props: MockPrimitiveProps): ReactNode => createElement(
  'span',
  { className: 'mock-tag', 'data-tone': props.tone },
  props.children,
)

const mockStateDot = (props: MockPrimitiveProps): ReactNode => createElement(
  'span',
  { className: 'mock-dot', 'data-state': props.state },
)

const mockMenuSurface = (props: MockPrimitiveProps): ReactNode => createElement(
  'div',
  { className: props.className },
  props.children,
)

function isComponentFn(value: unknown): value is (props: Record<string, unknown>) => ReactNode {
  return typeof value === 'function'
}

function urlText(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function parseBodyRecord(init?: RequestInit): Record<string, unknown> {
  if (typeof init?.body !== 'string') return {}
  const parsed: unknown = JSON.parse(init.body)
  return isRecord(parsed) ? parsed : {}
}

function domText(root: ParentNode): string {
  const parts: string[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let current = walker.nextNode()
  while (current) {
    const value = current.nodeValue?.trim()
    if (value) parts.push(value)
    current = walker.nextNode()
  }
  return parts.join(' ')
}

function buttonsOf(view: MountedReal): HTMLButtonElement[] {
  return Array.from(view.container.querySelectorAll('button'))
}

async function clickButton(btn: HTMLButtonElement | undefined): Promise<void> {
  assert.ok(btn, 'expected button element')
  await act(async () => {
    btn.click()
  })
}

function makePluginCtx(overrides: Partial<ClientPluginContext> = {}): ClientPluginContext {
  return {
    locale: {
      bind: () => zhT,
      register: () => () => {},
      getLocale: () => ({ active: 'zh' }),
      subscribe: () => () => {},
    },
    effect: (fn) => {
      const cleanup = fn()
      return cleanup
    },
    slots: {
      inject: (_name, fn) => fn(),
      register: () => () => {},
    },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    ...overrides,
  }
}

function makePickerCtx(pickDirectory: () => Promise<string | null>): ClientPluginContext {
  return makePluginCtx({
    get: name => (name === 'uiWorkspace' ? { pickDirectory } : undefined),
  })
}

function stubClipboard(impl: (value: string) => Promise<void> | void): () => void {
  const prevDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (value: string) => { await impl(value) } },
  })
  return () => {
    if (prevDescriptor) Object.defineProperty(navigator, 'clipboard', prevDescriptor)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
}

test('BizSimHeroMark renders calm bilingual manager subtitle without internal jargon', async () => {
  createClient(null)
  const pairs: ReadonlyArray<readonly [Record<string, string>, RegExp]> = [
    [ZH, /商业计划书（BP）/],
    [EN, /business plan \(BP\)/i],
  ]
  for (const [dict, expectRe] of pairs) {
    const t = makeT(dict)
    const view = await mountReal(createElement(BizSimHeroMark, { t, size: 34 }))
    try {
      const txt = domText(view.container)
      assert.match(txt, expectRe)
      assert.equal(view.container.querySelectorAll('.bsim-hero-brand-subtitle').length, 1, 'one route subtitle, not two rows')
      assert.match(txt, dict === ZH ? /依据.*程序实算.*反方.*拍板/ : /premises.*math.*red-team.*your call/i)
      assert.doesNotMatch(txt, /\b(H0|SRC-1|Lead)\b/)
    } finally {
      await view.unmount()
    }
  }
})

test('ImportFolderEntry calls pickDirectory -> POST /bizsim/intake/import -> inserts workspace-relative manifestRel without auto-sending', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  createClient({ Button: mockButton })
  const t = zhT
  const inserted: string[] = []
  let submitted = 0
  const inputActions: InputActions = {
    insertText: (val) => {
      inserted.push(val)
      return true
    },
    setDraft: (val) => { inserted.push(val) },
    submit: () => { submitted += 1 },
  }
  let pickedCalled = 0
  const fakeCtx = makePickerCtx(async () => {
    pickedCalled += 1
    return '/ext/project-docs'
  })

  const origFetch = globalThis.fetch
  const fetchCalls: Array<{ url: string; opts: RequestInit | undefined }> = []
  globalThis.fetch = async (url, opts) => {
    fetchCalls.push({ url: urlText(url), opts })
    return jsonRes({
      inboxId: '_inbox-abc',
      inboxRel: 'runs/_inbox-abc',
      manifestRel: 'runs/_inbox-abc/manifest.json',
      bpRel: 'runs/_inbox-abc/BP.md',
      sourceName: 'project-docs',
      summary: { total: 4, converted: 3, scannedPdf: 1, skipped: 0 },
      warnings: ['Scanned PDF without text layer: scan.pdf'],
      files: [],
    }, 201)
  }
  let dockView: MountedReal | null = null
  let blankView: MountedReal | null = null
  let activeView: MountedReal | null = null
  try {
    const res = await importFolderForSession({
      ctx: fakeCtx,
      sessionId: 's-import',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    })
    assert.equal(pickedCalled, 1)
    assert.equal(fetchCalls.length, 1)
    assert.equal(fetchCalls[0]?.url, 'bizsim/intake/import')
    assert.deepEqual(parseBodyRecord(fetchCalls[0]?.opts), {
      workspace: '/ws/bizsim',
      sourcePath: '/ext/project-docs',
    })
    assert.equal(res.ok, true)
    assert.equal(inserted.length, 1)
    const inserted0 = inserted[0] ?? ''
    assert.match(inserted0, /runs\/_inbox-abc\/manifest\.json/)
    assert.ok(!inserted0.includes('/ext/project-docs'), 'must insert workspace-relative path, not external path')
    assert.equal(submitted, 0, 'folder import must never auto-send')

    // QuickstartDock reflects imported inbox summary + scanned PDF warning
    dockView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-import',
      session: { id: 's-import', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => {},
    }))
    const dockTxt = domText(dockView.container)
    assert.match(dockTxt, /project-docs/)
    assert.match(dockTxt, /3/)
    assert.match(dockTxt, /扫描/)

    // ImportFolderEntry renders on blank Lead session without bound case, hidden on non-blank
    blankView = await mountReal(createElement(ImportFolderEntry, {
      t,
      sessionId: 's-import',
      session: { id: 's-import', blank: true, cwd: '/ws/bizsim' },
      inputActions,
      onImportFolder: () => {},
    }))
    assert.equal(buttonsOf(blankView).length, 1)
    activeView = await mountReal(createElement(ImportFolderEntry, {
      t,
      sessionId: 's-active',
      session: { id: 's-active', blank: false, cwd: '/ws/bizsim' },
      inputActions,
      onImportFolder: () => {},
    }))
    assert.equal(activeView.html(), '')
  } finally {
    if (activeView) await activeView.unmount()
    if (blankView) await blankView.unmount()
    if (dockView) await dockView.unmount()
    globalThis.fetch = origFetch
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('QuickstartDock shows reactive cues for Excel warning, idea-only draft, default-workspace recovery, and opens native Cases for sample brief', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const views: MountedReal[] = []
  try {
    createClient({ Button: mockButton, Tag: mockTag })
    const t = zhT
    const drafts: string[] = []
    let casesOpened = 0
    let wsSwitched = 0
    const inputActions: InputActions = {
      setDraft: (v) => { drafts.push(v) },
      submit: () => { throw new Error('must not auto-submit') },
    }

    // 1. Standalone Excel mentioned in attachments triggers gentle non-blocking warning
    const excelView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-excel',
      session: { id: 's-excel', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '', attachments: [{ name: 'finance-2026.xlsx' }] },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1 },
    }))
    views.push(excelView)
    assert.match(domText(excelView.container), /Excel/)

    // 2. Idea-only text draft stays calm and helpful
    const ideaView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-idea',
      session: { id: 's-idea', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '我想在华东开 10 家精品咖啡店' },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1 },
    }))
    views.push(ideaView)
    assert.match(domText(ideaView.container), /未发送草稿/)
    assert.match(domText(ideaView.container), /清空草稿/)

    // 3. Default DSH workspace offers one-click switch recovery
    const wsView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-ws',
      session: {
        id: 's-ws',
        blank: true,
        cwd: '/ext/deepseek-harness/default-workspace',
        projectionValues: { agentPreset: 'lead' },
      },
      input: { draft: '' },
      inputActions,
      onUseDefaultWorkspace: () => { wsSwitched += 1 },
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1 },
    }))
    views.push(wsView)
    const switchBtn = buttonsOf(wsView).find(b => /专属空间|BizSim/.test(domText(b)))
    assert.ok(switchBtn, 'must offer calm one-click BizSim space recovery on DSH default-workspace without directory jargon')
    assert.doesNotMatch(domText(wsView.container), /default-bsim-workspace|系统默认目录/)
    await clickButton(switchBtn)
    assert.equal(wsSwitched, 1)

    // 4. UX v7 Variant A renders 3 micro-cards without 0-case sampleBrief dead link
    const emptyView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-empty',
      session: { id: 's-empty', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1 },
    }))
    views.push(emptyView)
    const emptyText = domText(emptyView.container)
    const sampleBriefBtn = buttonsOf(emptyView).find(b => /成品简报/.test(domText(b)))
    assert.equal(sampleBriefBtn, undefined, '0-case blank Hero must not render dead-link sampleBrief button')
    assert.match(emptyText, /导入商业计划书（BP）/)
    assert.match(emptyText, /从商业设想起步/)
    assert.match(emptyText, /试看真实 BP 案例/)
    assert.doesNotMatch(emptyText, /\b(H0|SRC-1|Lead)\b/)

    // 5. Doc-only attached with empty draft -> docReady cue
    const docOnlyView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-doc-only',
      session: { id: 's-doc-only', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '', attachments: [{ name: 'plan.docx' }] },
      inputActions,
    }))
    views.push(docOnlyView)
    assert.match(domText(docOnlyView.container), /2–3 个关键决策角度/)

    // 6. Both doc AND draft ready (Path C) -> returns null (never renders an empty bordered section)
    const bothView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-both',
      session: { id: 's-both', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '请帮我评估是否扩张', attachments: [{ name: 'plan.pdf' }] },
      inputActions,
    }))
    views.push(bothView)
    assert.equal(bothView.html(), '', 'hasDraft && hasDoc with no cue must return null rather than an empty section')
    void casesOpened
  } finally {
    for (const v of views.reverse()) await v.unmount()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('importFolderForSession fault-injection covers cancel, pickDirectory rejection, no-picker, default-workspace, HTTP 400/502, network throw, Clear, and non-Lead guard', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const origFetch = globalThis.fetch
  const views: MountedReal[] = []
  try {
    createClient({ Button: mockButton })
    const t = zhT
    const inserted: string[] = []
    const inputActions: InputActions = {
      insertText: (v) => {
        inserted.push(v)
        return true
      },
      setDraft: (v) => { inserted.push(v) },
    }
    let fetchCount = 0
    globalThis.fetch = async () => { fetchCount += 1; throw new Error('unexpected fetch') }

    // 1. Cancel pickDirectory -> no-op, zero fetch, zero draft change
    const cancelRes = await importFolderForSession({
      ctx: makePickerCtx(async () => null),
      sessionId: 's-fi',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    })
    assert.equal(cancelRes.cancelled, true)
    assert.equal(fetchCount, 0)
    assert.equal(inserted.length, 0)

    // 2. Rejected pickDirectory -> handled error state without unhandled rejection
    const rejRes = await importFolderForSession({
      ctx: makePickerCtx(async () => { throw new Error('picker crashed') }),
      sessionId: 's-fi',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    })
    assert.equal(rejRes.ok, false)
    assert.match(rejRes.error ?? '', /picker crashed/)

    // 3. Missing pickDirectory (no-picker) -> clean localized cue without double-wrapping
    const noPickerRes = await importFolderForSession({
      ctx: makePluginCtx({ get: () => undefined }),
      sessionId: 's-nopick',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    })
    assert.equal(noPickerRes.code, 'no-picker')
    const noPickView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-nopick',
      session: { id: 's-nopick', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
    }))
    views.push(noPickView)
    const noPickTxt = domText(noPickView.container)
    assert.match(noPickTxt, /暂不支持目录选择器/)
    assert.doesNotMatch(noPickTxt, /导入资料失败/)

    // 4. DSH default-workspace guard blocks before pickDirectory
    let pickCalledOnDefault = 0
    const wsBlock = await importFolderForSession({
      ctx: makePickerCtx(async () => { pickCalledOnDefault += 1; return '/tmp/x' }),
      sessionId: 's-dws',
      workspace: '/ext/deepseek-harness/default-workspace',
      inputActions,
      t,
    })
    assert.equal(wsBlock.code, 'dsh-default-workspace')
    assert.equal(pickCalledOnDefault, 0)

    // 5. HTTP 400 all_scanned_pdf + Clear button resets state
    globalThis.fetch = async () => jsonRes({ code: 'all_scanned_pdf', error: 'scanned only' }, 400)
    const scanRes = await importFolderForSession({
      ctx: makePickerCtx(async () => '/tmp/scans'),
      sessionId: 's-scan',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    })
    assert.equal(scanRes.code, 'all_scanned_pdf')
    const scanView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-scan',
      session: { id: 's-scan', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
    }))
    views.push(scanView)
    assert.match(domText(scanView.container), /纯图扫描件/)
    const clearBtn = buttonsOf(scanView).find(b => /清除/.test(domText(b)))
    assert.ok(clearBtn)
    await clickButton(clearBtn)
    assert.equal(getIntakeState('s-scan'), null)

    // 6. Non-JSON HTTP 502 + fetch network rejection
    globalThis.fetch = async () => new Response('<html>bad gateway</html>', {
      status: 502,
      headers: { 'content-type': 'text/html' },
    })
    const bad502 = await importFolderForSession({
      ctx: makePickerCtx(async () => '/tmp/docs'),
      sessionId: 's-502',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    })
    assert.equal(bad502.code, 'http-error')
    globalThis.fetch = async () => { throw new Error('ECONNREFUSED') }
    const netErr = await importFolderForSession({
      ctx: makePickerCtx(async () => '/tmp/docs'),
      sessionId: 's-net',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    })
    assert.equal(netErr.code, 'network')

    // 7. ImportFolderEntry returns null on explicit non-Lead preset
    const nonLeadView = await mountReal(createElement(ImportFolderEntry, {
      t,
      sessionId: 's-ptc',
      session: { id: 's-ptc', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'ptc' } },
      inputActions,
      onImportFolder: () => {},
    }))
    views.push(nonLeadView)
    assert.equal(nonLeadView.html(), '')
  } finally {
    for (const v of views.reverse()) await v.unmount()
    globalThis.fetch = origFetch
    resetSettings()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('CaseProgressDock renders read-only historical handoff banner with Start new simulation on blank bound viewers', async () => {
  resetStore()
  createClient({ Button: mockButton, Tag: mockTag, StateDot: mockStateDot })
  const t = zhT
  const viewerStore = storeEntry('session:s-viewer')
  viewerStore.started = true
  viewerStore.data = {
    run: { id: 'case-rich', path: '/ws/runs/case-rich' },
    readiness: { state: 'ready' },
    process: { steps: [{ id: 'basis', state: 'ran' }, { id: 'simulate', state: 'ran' }] },
  }
  let startedNew = 0
  let openedBrief = 0
  const view = await mountReal(createElement(CaseProgressDock, {
    t,
    sessionId: 's-viewer',
    session: { id: 's-viewer', blank: true, cwd: '/ws' },
    sidebarRight: { openTab: () => { openedBrief += 1 } },
    onNewSimulation: () => { startedNew += 1 },
  }))
  try {
    const txt = domText(view.container)
    assert.match(txt, /只读|历史案件/)
    const btns = buttonsOf(view)
    assert.ok(btns.length <= 2, `readonly CaseProgressDock must keep <= 2 calm buttons (got ${btns.length})`)
    const newBtn = btns.find(b => /开启全新/.test(domText(b)))
    assert.ok(newBtn, 'blank historical viewer must offer Start new simulation')
    await clickButton(newBtn)
    assert.equal(startedNew, 1)
    const briefBtn = btns.find(b => /打开简报|Open brief/.test(domText(b)))
    assert.ok(briefBtn, 'readonly blank viewer exposes Open brief entry instead of sidebar studio')
    await clickButton(briefBtn)
    assert.equal(openedBrief, 1)
    // Active-run step dots must NOT hijack the blank historical viewer
    assert.equal(view.container.querySelectorAll('.bsim-dock-steps').length, 0)
  } finally {
    await view.unmount()
    resetStore()
  }
})

test('briefNotReady renders a live active-run progress card with business question and step rail, and guide registers at order 5', async () => {
  resetStore()
  createClient({ Button: mockButton, Tag: mockTag, StateDot: mockStateDot })
  const t = zhT
  const p: ProjectionData = {
    run: { id: 'case-coffee', path: '/ws/runs/case-coffee', phase: 'basis', type: 'quick_review', question: '是否在上海核心商圈开设精品咖啡旗舰店？' },
    readiness: { state: 'not_ready' },
    process: {
      steps: [
        { id: 'frame', state: 'ran' },
        { id: 'basis', state: 'running' },
        { id: 'scenarios', state: 'pending' },
        { id: 'pev-c', state: 'n/a' },
      ],
    },
    missing: [{ field: 'brief', why: 'assessment/DECISION.json not yet authored' }],
    ask: { hitl: null },
    final: { exists: false },
  }
  const view = await mountReal(briefNotReady({ t, p, cwd: '/ws', sessionId: 's-live' }))
  try {
    const txt = domText(view.container)
    assert.match(txt, /正在推进商业推演/, 'active in-progress not_ready card shows live progress title')
    assert.match(txt, /是否在上海核心商圈开设精品咖啡旗舰店/, 'live card surfaces the business question')
    const stepRail = view.container.querySelector('.bsim-live-steps')
    assert.ok(stepRail, 'live card renders active step progress rail')
    assert.equal(stepRail.querySelectorAll('.bsim-dock-step').length, 4, 'the not-applicable review stage of a quick review is excluded from the live rail')

    // Verify right-sidebar additive guide is promoted to order: 5 (R-041 compliant)
    const registeredTabs: Array<Record<string, unknown>> = []
    const { apply: applyReg } = await import('../../packages/bizsim-pack/src/client/registration.tsx')
    applyReg(makePluginCtx({
      locale: { bind: () => zhT, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      sidebarRightTabs: { register: (def) => { registeredTabs.push(def); return () => {} } },
      sidebarRight: { openTab: () => {} },
      get: () => undefined,
    }))
    const firstGuide = Array.isArray(registeredTabs[0]?.guide) && isRecord(registeredTabs[0].guide[0])
      ? registeredTabs[0].guide[0]
      : null
    assert.equal(firstGuide?.order, 5, 'BizSim additive guide must register at order 5')
  } finally {
    await view.unmount()
    resetStore()
  }
})

test('Lead preset & start skill support substantive-intake goal start, bsim ingest/init --inbox, and three-path ask_user_question triage', () => {
  const lead = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/presets/lead/preset.patch.yml'), 'utf8')
  const start = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  assert.match(lead, /纯寒暄|产品问答|实质/)
  assert.match(start, /\bbsim\b[\s\S]*\bingest\b|\bcli\.mjs"\s+ingest\b/)
  assert.match(start, /--inbox/)
  assert.match(start, /input\/materials\//)
  assert.match(start, /ask_user_question/)
  assert.match(start, /2[–-]3|2-3/)
  assert.match(start, /3 (?:plain-language )?questions|最多 3 个/)
})

test('importFolderForSession passes TokenSpan from captureInsertion to DSH insertText and refuses setDraft when insertText rejects', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const origFetch = globalThis.fetch
  try {
    globalThis.fetch = async () => jsonRes({
      inboxId: '_inbox-span',
      inboxRel: 'runs/_inbox-span',
      manifestRel: 'runs/_inbox-span/manifest.json',
      bpRel: 'runs/_inbox-span/BP.md',
      mode: 'directory',
      sourceName: 'bp-pack',
      summary: { total: 1, converted: 1, scannedPdf: 0, skipped: 0 },
      warnings: [],
      files: [],
    }, 201)
    const ctx = makePickerCtx(async () => '/ext/bp-pack')
    const inserted: Array<{ text: string; span: { start: number; end: number; draftRev: number } }> = []
    const drafts: string[] = []
    // Real DSH InputFacade.insertText(text, span) reads span.draftRev and throws if span is undefined!
    const dshInputActions: InputActions = {
      captureInsertion: () => ({ start: 0, end: 0, draftRev: 7 }),
      insertText: (text, span) => {
        if (!isRecord(span) || span.draftRev !== 7) return false
        inserted.push({
          text,
          span: {
            start: typeof span.start === 'number' ? span.start : 0,
            end: typeof span.end === 'number' ? span.end : 0,
            draftRev: 7,
          },
        })
        return true
      },
      setDraft: (text) => { drafts.push(text) },
    }
    const res = await importFolderForSession({
      ctx,
      sessionId: 's-span-ok',
      workspace: '/ws/bizsim',
      inputActions: dshInputActions,
      t: zhT,
    })
    assert.equal(res.ok, true)
    assert.equal(getIntakeState('s-span-ok')?.status, 'ready')
    assert.equal(inserted.length, 1)
    assert.equal(inserted[0]?.span.draftRev, 7)
    assert.match(inserted[0]?.text ?? '', /runs\/_inbox-span\/manifest\.json/)
    assert.equal(drafts.length, 0)

    // When insertText rejects (returns false), never overwrite composer draft via setDraft (BUG-472)
    const rejectedDrafts: string[] = []
    const staleActions: InputActions = {
      captureInsertion: () => ({ start: 0, end: 0, draftRev: 1 }),
      insertText: (_text, span) => {
        if (!isRecord(span) || typeof span.draftRev !== 'number') throw new TypeError('missing span.draftRev')
        return false
      },
      setDraft: (text) => { rejectedDrafts.push(text) },
    }
    const resNoWipe = await importFolderForSession({
      ctx,
      sessionId: 's-span-fallback',
      workspace: '/ws/bizsim',
      inputActions: staleActions,
      t: zhT,
    })
    assert.equal(resNoWipe.ok, true)
    assert.equal(getIntakeState('s-span-fallback')?.status, 'ready')
    assert.equal(rejectedDrafts.length, 0)
  } finally {
    globalThis.fetch = origFetch
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('QuickstartDock resolves DSH attachmentIds via resolveDraftAttachments to show Excel warning instead of docReady', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const views: MountedReal[] = []
  try {
    createClient({ Button: mockButton, Tag: mockTag })
    const t = zhT
    const inputActions: InputActions = { setDraft: () => {} }
    const makeUseInput = (attachmentIds: readonly string[]) =>
      <R>(sel: (state: InputSnapshot) => R): R => sel({ draft: '', attachmentIds })
    const excelView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-dsh-xlsx',
      session: { id: 's-dsh-xlsx', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      useInput: makeUseInput(['att-xlsx-1']),
      resolveDraftAttachments: (ids: readonly string[]) => ids.map(id => ({ kind: 'file', id, file: { name: 'budget-2026.xlsx' } })),
      inputActions,
      onImportFolder: () => {},
    }))
    views.push(excelView)
    assert.match(domText(excelView.container), /Excel/)
    assert.doesNotMatch(domText(excelView.container), /材料已就位/)

    // Boundary: PDF resolved via attachmentIds still shows docReady cue
    const pdfView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-dsh-pdf',
      session: { id: 's-dsh-pdf', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      useInput: makeUseInput(['att-pdf-1']),
      resolveDraftAttachments: (ids: readonly string[]) => ids.map(id => ({ kind: 'file', id, file: { name: 'business-plan.pdf' } })),
      inputActions,
      onImportFolder: () => {},
    }))
    views.push(pdfView)
    assert.match(domText(pdfView.container), /材料已就位|2–3 个关键决策角度/)

    // Verify registration.mjs wires QuickstartDock using safe ctx.get('conversation') (never touching uninjected ctx.conversation)
    const registered: Array<{ meta: Record<string, unknown>; comp: unknown }> = []
    const strictCtx: ClientPluginContext = {
      locale: { bind: () => t, register: () => () => {}, getLocale: () => ({ active: 'zh' }), subscribe: () => () => {} },
      effect: (fn) => { const d = fn(); return d },
      slots: {
        inject: (_name, fn) => fn(),
        register: (meta, comp) => { registered.push({ meta, comp }); return () => {} },
      },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {}, openResource: () => {} },
      sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
      get: key => (key === 'conversation'
        ? {
          resolveDraftAttachments: (ids: readonly string[]) =>
            ids.map(id => ({ kind: 'file', id, file: { name: 'via-ctx.xlsx' } })),
        }
        : undefined),
      get conversation(): never { throw new Error('must not touch uninjected ctx.conversation directly') },
    }
    const plugin = createClient({ Button: mockButton, Tag: mockTag })
    plugin.apply(strictCtx)
    const qsEntry = registered.find(r => r.meta.id === 'bizsim-quickstart')
    assert.ok(qsEntry && isComponentFn(qsEntry.comp), 'registration must register bizsim-quickstart')
    const wiredView = await mountReal(createElement(qsEntry.comp, {
      sessionId: 's-wired-xlsx',
      session: { id: 's-wired-xlsx', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      useInput: (sel: (snap: { draft: string; attachmentIds: string[] }) => unknown) =>
        sel({ draft: '', attachmentIds: ['att-ctx-1'] }),
      inputActions,
    }))
    views.push(wiredView)
    assert.match(domText(wiredView.container), /Excel/)
  } finally {
    for (const v of views.reverse()) await v.unmount()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('folder import entries use valid DSH IconFolderOpenOutlineRegular icon, nowrap toolbar class, and cue-only container without double border', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const views: MountedReal[] = []
  try {
    const usedIcons: string[] = []
    createClient({
      Button: mockButton,
      Tag: mockTag,
      IconFolderOpenOutlineRegular: (props?: MockPrimitiveProps) => {
        usedIcons.push('IconFolderOpenOutlineRegular')
        return createElement('svg', { 'data-icon': 'folder-open', width: props?.size })
      },
      IconCloseOutlineRegular: () => createElement('svg', { 'data-icon': 'close' }),
    })
    const t = zhT
    const inputActions: InputActions = { setDraft: () => {} }

    const emptyView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-icons',
      session: { id: 's-icons', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onImportFolder: () => {},
    }))
    views.push(emptyView)
    const entryView = await mountReal(createElement(ImportFolderEntry, {
      t,
      sessionId: 's-icons-entry',
      session: { id: 's-icons-entry', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      inputActions,
      onImportFolder: () => {},
    }))
    views.push(entryView)
    assert.equal(
      emptyView.container.querySelectorAll('svg[data-icon="folder-open"]').length,
      1,
      'QuickstartDock must render valid DSH folder icon',
    )
    assert.equal(
      entryView.container.querySelectorAll('svg[data-icon="folder-open"]').length,
      1,
      'ImportFolderEntry must render valid DSH folder icon',
    )
    assert.ok(usedIcons.length >= 2)
    assert.match(entryView.container.firstElementChild?.className ?? '', /\bbsim-toolbar-entry\b/)

    // Cue-only QuickstartDock uses cue-only modifier so it does not double-border
    const cueOnlyView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-cue-only',
      session: { id: 's-cue-only', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '我想开连锁餐饮' },
      inputActions,
      onImportFolder: () => {},
    }))
    views.push(cueOnlyView)
    assert.match(cueOnlyView.container.firstElementChild?.className ?? '', /\bbsim-intake-strip--cue-only\b/)
    const shellSrc = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/src/client/contract/surface.css'), 'utf8')
    assert.match(shellSrc, /\.bsim-toolbar-entry\b[^}]*white-space:\s*nowrap/)
    assert.match(shellSrc, /\.bsim-intake-strip--cue-only\b[^}]*border:\s*0/)
  } finally {
    for (const v of views.reverse()) await v.unmount()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('ImportFolderEntry enforces host default preset gate and QuickstartDock surfaces rejected workspace switch errors', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  let hiddenView: MountedReal | null = null
  let wsView: MountedReal | null = null
  try {
    createClient({ Button: mockButton, Tag: mockTag })
    const t = zhT
    const inputActions: InputActions = { setDraft: () => {} }

    // Blank session with no explicit preset on a non-Lead host default must NOT render ImportFolderEntry
    hiddenView = await mountReal(createElement(ImportFolderEntry, {
      t,
      sessionId: 's-nonlead-default',
      session: { id: 's-nonlead-default', blank: true, cwd: '/ws/bizsim' },
      hostDefaultPreset: 'analyst',
      inputActions,
      onImportFolder: () => {},
    }))
    assert.equal(hiddenView.html(), '', 'ImportFolderEntry must stay hidden when host default preset is not lead')

    // Rejected onUseDefaultWorkspace must be caught and recorded in session intake state without unhandled rejection
    let unhandled = 0
    const onUnhandled = () => { unhandled += 1 }
    process.on('unhandledRejection', onUnhandled)
    try {
      wsView = await mountReal(createElement(QuickstartDock, {
        t,
        sessionId: 's-ws-fail',
        session: {
          id: 's-ws-fail',
          blank: true,
          cwd: '/ext/deepseek-harness/default-workspace',
          projectionValues: { agentPreset: 'lead' },
        },
        input: { draft: '' },
        inputActions,
        onUseDefaultWorkspace: () => Promise.reject(new Error('workspace creation denied')),
      }))
      const switchBtn = buttonsOf(wsView)[0]
      await clickButton(switchBtn)
      await vi.waitFor(() => {
        assert.ok(getIntakeState('s-ws-fail')?.status === 'error')
      })
      assert.equal(unhandled, 0, 'rejected workspace switch must not cause unhandledRejection')
      const failState = getIntakeState('s-ws-fail')
      assert.equal(failState?.status, 'error')
      assert.match(failState?.status === 'error' ? failState.errorMessage : '', /workspace creation denied/)
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  } finally {
    if (wsView) await wsView.unmount()
    if (hiddenView) await hiddenView.unmount()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

// BUG-448 regression
test('BizSimHeroMark hides Lead subtitle on non-Lead blank hero while QuickstartDock keeps default-workspace recovery banner visible', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const views: MountedReal[] = []
  try {
    createClient({ Button: mockButton })
    const t = zhT

    // 1. Fresh-install default preset (non-lead) with QuickstartDock mounted in default-workspace:
    // QuickstartDock MUST still surface the default-workspace recovery cue (cue-only, no Lead intake pills),
    // while tracked BizSimHeroMark MUST hide Lead-only hero.subtitle yet keep BizSim headline/badge.
    let switched = 0
    const defaultView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-fresh-default',
      session: {
        id: 's-fresh-default',
        blank: true,
        cwd: '/ext/Documents/deepseek-harness/default-workspace',
        projectionValues: { agentPreset: 'default' },
      },
      hostDefaultPreset: 'default',
      input: { draft: '' },
      inputActions: { setDraft: () => {} },
      onUseDefaultWorkspace: () => { switched += 1 },
      onImportFolder: () => {},
      onOpenCases: () => {},
    }))
    views.push(defaultView)
    const dockTxt = domText(defaultView.container)
    assert.match(dockTxt, /专属空间|BizSim/, 'non-Lead blank session in default-workspace must still show switch banner')
    assert.doesNotMatch(dockTxt, /default-bsim-workspace|系统默认目录/)
    assert.doesNotMatch(dockTxt, /没有文档|直接提问/, 'non-Lead blank session must not show Lead-only concierge draft pills')
    await clickButton(buttonsOf(defaultView)[0])
    assert.equal(switched, 1)

    const trackedHeroOnDefault = await mountReal(createElement(BizSimHeroMark, { t, size: 34, trackPreset: true }))
    views.push(trackedHeroOnDefault)
    const defaultHeroTxt = domText(trackedHeroOnDefault.container)
    assert.match(defaultHeroTxt, /商业计划推演/)
    assert.doesNotMatch(defaultHeroTxt, /核对依据不编数/, 'non-Lead blank hero must hide Lead-only hero.subtitle')

    // Explicit non-lead preset prop must also suppress Lead subtitle
    const explicitDefaultHero = await mountReal(createElement(BizSimHeroMark, { t, size: 34, preset: 'default' }))
    views.push(explicitDefaultHero)
    assert.doesNotMatch(domText(explicitDefaultHero.container), /核对依据不编数/)

    // Boundary: blank Lead session keeps hero.subtitle AND full QuickstartDock
    const leadHero = await mountReal(createElement(BizSimHeroMark, { t, size: 34, preset: 'lead' }))
    views.push(leadHero)
    assert.match(domText(leadHero.container), /核对依据不编数/)
  } finally {
    for (const v of views.reverse()) await v.unmount()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

// BUG-471 regression
test('importFolderForSession rejects empty workspace before invoking pickDirectory', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const origFetch = globalThis.fetch
  try {
    createClient(null)
    const t = zhT
    let picked = 0
    let fetched = 0
    globalThis.fetch = async () => {
      fetched += 1
      return jsonRes({}, 201)
    }

    for (const blankWs of ['', '   ']) {
      const res = await importFolderForSession({
        ctx: makePickerCtx(async () => { picked += 1; return '/tmp/docs' }),
        sessionId: 's-empty-ws',
        workspace: blankWs,
        inputActions: { setDraft: () => {} },
        t,
      })
      assert.equal(res.ok, false)
      assert.equal(res.code, 'no-workspace')
      assert.equal(picked, 0, 'must not open pickDirectory when workspace is empty')
      assert.equal(fetched, 0, 'must not call /bizsim/intake/import when workspace is empty')
    }
  } finally {
    globalThis.fetch = origFetch
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

// BUG-472 regression
test('importFolderForSession preserves composer draft when insertText returns false', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const origFetch = globalThis.fetch
  try {
    createClient(null)
    const t = zhT
    let draft = 'Please evaluate my DACH expansion plan:'
    globalThis.fetch = async () => jsonRes({
      manifestRel: 'runs/_inbox-1/manifest.json',
      bpRel: 'runs/_inbox-1/BP.md',
      summary: { total: 2, converted: 2, scannedPdf: 0, skipped: 0 },
    }, 201)

    const res = await importFolderForSession({
      ctx: makePickerCtx(async () => '/tmp/docs'),
      sessionId: 's-preserve',
      workspace: '/tmp/ws',
      inputActions: {
        captureInsertion: () => ({ offset: 0, draftRev: 1 }),
        insertText: () => false,
        setDraft: (value) => { draft = value },
      },
      t,
    })
    assert.equal(res.ok, true)
    assert.equal(draft, 'Please evaluate my DACH expansion plan:', 'must never overwrite user draft with setDraft when insertText returns false')

    // Arity > 1 without captureInsertion must likewise not overwrite draft via setDraft
    const resNoCap = await importFolderForSession({
      ctx: makePickerCtx(async () => '/tmp/docs'),
      sessionId: 's-preserve-2',
      workspace: '/tmp/ws',
      inputActions: {
        insertText: (_text, _span) => false,
        setDraft: (value) => { draft = value },
      },
      t,
    })
    assert.equal(resNoCap.ok, true)
    assert.equal(draft, 'Please evaluate my DACH expansion plan:')
  } finally {
    globalThis.fetch = origFetch
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('BUG-553: importFolderForSession and chooseProject prefer Desktop bridge and map directory-picker/unavailable to no-picker', async () => {
  resetIntakeState()
  const pickerKey = '__DSH_DIRECTORY_PICKER__'
  const hadBridge = Object.prototype.hasOwnProperty.call(globalThis, pickerKey)
  const prevBridge: unknown = Reflect.get(globalThis, pickerKey)
  const origFetch = globalThis.fetch
  let hostPickCalls = 0
  let bridgeCalls = 0
  Reflect.set(globalThis, pickerKey, { pick: async () => { bridgeCalls += 1; return '/desktop/docs' } })
  globalThis.fetch = async (_url, init) => {
    const body = parseBodyRecord(init)
    return jsonRes({ manifestRel: 'inbox/m.json', sourcePath: body.sourcePath, imported: 1 }, 200)
  }
  try {
    const ctxWithHost = makePluginCtx({
      get: (k) => {
        if (k === 'uiWorkspace') return { pickDirectory: async () => { hostPickCalls += 1; return '/host/docs' } }
        if (k === 'workspaces') return { create: async ({ path: p }: { path: string }) => ({ workspaceId: 'w-1', path: p }) }
        return undefined
      },
    })
    const res1 = await importFolderForSession({ ctx: ctxWithHost, sessionId: 's553', workspace: '/tmp/ws', t: makeT(EN) })
    assert.equal(res1.ok, true)
    assert.equal(bridgeCalls, 1, 'importFolderForSession must prefer globalThis.__DSH_DIRECTORY_PICKER__')
    assert.equal(hostPickCalls, 0)

    const chosen = await chooseProject(ctxWithHost)
    assert.equal(chosen, '/desktop/docs', 'chooseProject must prefer globalThis.__DSH_DIRECTORY_PICKER__')
    assert.equal(bridgeCalls, 2)
    assert.equal(hostPickCalls, 0)

    Reflect.deleteProperty(globalThis, pickerKey)
    const unavailableErr = Object.assign(
      new Error('directoryPicker.pick needs the native capability; the composed picker serves "browse"'),
      { code: 'directory-picker/unavailable' },
    )
    const browseCtx = makePickerCtx(async () => { throw unavailableErr })
    const browseImport = await importFolderForSession({ ctx: browseCtx, sessionId: 's553-browse', workspace: '/tmp/ws', t: zhT })
    assert.equal(browseImport.ok, false)
    assert.equal(browseImport.code, 'no-picker', 'directory-picker/unavailable must classify as no-picker, not raw network')
    assert.equal(browseImport.error, ZH['intake.err.noPicker'])
  } finally {
    if (hadBridge) Reflect.set(globalThis, pickerKey, prevBridge)
    else Reflect.deleteProperty(globalThis, pickerKey)
    globalThis.fetch = origFetch
    resetIntakeState()
  }
})

test('BUG-561: importFolderForSession enters picking busy state before picker resolves, blocks concurrent clicks, and recovers on timeout', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  createClient(null)
  let pickCalls = 0
  let resolvePick: ((value: string | null) => void) | undefined
  const ctx = makePickerCtx(() => {
    pickCalls += 1
    return new Promise<string | null>((r) => { resolvePick = r })
  })
  let entryView: MountedReal | null = null
  try {
    const p1 = importFolderForSession({ ctx, sessionId: 's561', workspace: '/tmp/ws', t: zhT, pickTimeoutMs: 40 })
    assert.equal(getIntakeState('s561')?.status, 'picking', 'must enter picking busy state synchronously while waiting on directory picker')
    const p2 = importFolderForSession({ ctx, sessionId: 's561', workspace: '/tmp/ws', t: zhT, pickTimeoutMs: 40 })
    assert.equal(pickCalls, 1, 'concurrent click while picking must not issue a second pickDirectory RPC')
    const r2 = await p2
    assert.equal(r2.ok, false)

    entryView = await mountReal(createElement(ImportFolderEntry, {
      t: zhT,
      sessionId: 's561',
      cwd: '/tmp/ws',
      session: { blank: true, cwd: '/tmp/ws', projectionValues: { agentPreset: 'lead' } },
      onImportFolder: () => {},
    }))
    const entryBtn = buttonsOf(entryView)[0]
    assert.ok(entryBtn)
    assert.equal(entryBtn.disabled, true, 'ImportFolderEntry button must disable while picking')

    const r1 = await p1
    assert.equal(r1.ok, false)
    assert.equal(r1.code, 'picker-timeout', 'stalled picker with explicit timeout must recover to picker-timeout')
    assert.equal(r1.error, ZH['intake.err.pickerTimeout'])
    assert.equal(getIntakeState('s561')?.status, 'error')

    // Retry pick #2 while pick #1 later settles must NOT clear pick #2 timeout
    let resolvePick2: ((value: string | null) => void) | undefined
    const ctx2 = makePickerCtx(() => new Promise<string | null>((r) => { resolvePick2 = r }))
    const pRetry = importFolderForSession({ ctx: ctx2, sessionId: 's561', workspace: '/tmp/ws', t: zhT, pickTimeoutMs: 45 })
    resolvePick?.(null) // stale pick #1 settles immediately after retry starts
    const retryRes = await pRetry
    assert.equal(retryRes.ok, false)
    assert.equal(retryRes.code, 'picker-timeout', 'stale pick settlement must never cancel retry timeout timer')
    resolvePick2?.(null)
  } finally {
    if (entryView) await entryView.unmount()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('BUG-594: default folder pick waits for a human decision instead of timing out at 10s', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const origFetch = globalThis.fetch
  let resolvePick: ((value: string | null) => void) | undefined
  const drafts: string[] = []
  const fetchCalls: Array<{ url: string; body: Record<string, unknown> }> = []
  const ctx = makePickerCtx(() => new Promise<string | null>((r) => { resolvePick = r }))
  const inputActions: InputActions = {
    setDraft: (v) => { drafts.push(v) },
    insertText: (v) => { drafts.push(v); return true },
  }
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: urlText(url), body: parseBodyRecord(init) })
    return jsonRes({
      manifestRel: 'runs/_inbox-01/manifest.json',
      sourceName: 'slow-bp',
      summary: { converted: 2, scannedPdf: 0, skipped: 0 },
    }, 200)
  }
  try {
    const pickPromise = importFolderForSession({
      ctx,
      sessionId: 's594-wait',
      workspace: '/tmp/ws',
      inputActions,
      t: zhT,
    })
    assert.equal(getIntakeState('s594-wait')?.status, 'picking')

    await vi.advanceTimersByTimeAsync(30_000)

    assert.equal(
      getIntakeState('s594-wait')?.status,
      'picking',
      'default folder pick must keep waiting past 10s (even at 30s) while a human decides in the native dialog',
    )

    resolvePick?.('/tmp/slow-bp')
    const res = await pickPromise
    assert.equal(res.ok, true, 'selection returned after 30s must not be dropped as stale')
    assert.equal(getIntakeState('s594-wait')?.status, 'ready')
    assert.equal(fetchCalls.length, 1)
    assert.equal(fetchCalls[0]?.url, 'bizsim/intake/import')
    assert.equal(fetchCalls[0]?.body.sourcePath, '/tmp/slow-bp')
    assert.ok(drafts.some(line => line.includes('runs/_inbox-01/manifest.json')))
  } finally {
    vi.useRealTimers()
    globalThis.fetch = origFetch
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('BUG-594: explicit picker timeout is a retryable timeout, not "unsupported environment"', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  createClient(null)
  const origFetch = globalThis.fetch
  let pickCount = 0
  const ctx = makePickerCtx(() => {
    pickCount += 1
    return pickCount === 1 ? new Promise<string | null>(() => {}) : Promise.resolve('/tmp/retry-bp')
  })
  const drafts: string[] = []
  const inputActions: InputActions = {
    setDraft: (v) => { drafts.push(v) },
    insertText: (v) => { drafts.push(v); return true },
  }
  globalThis.fetch = async () => jsonRes({
    manifestRel: 'runs/_inbox-02/manifest.json',
    sourceName: 'retry-bp',
    summary: { converted: 1, scannedPdf: 0, skipped: 0 },
  }, 200)
  let dockView: MountedReal | null = null
  try {
    const pTimedOut = importFolderForSession({
      ctx,
      sessionId: 's594-timeout',
      workspace: '/tmp/ws',
      inputActions,
      t: zhT,
      pickTimeoutMs: 40,
    })
    await vi.advanceTimersByTimeAsync(50)
    const timedOutRes = await pTimedOut
    assert.equal(timedOutRes.ok, false)
    assert.equal(timedOutRes.code, 'picker-timeout')
    assert.equal(timedOutRes.error, ZH['intake.err.pickerTimeout'])
    assert.notEqual(timedOutRes.error, ZH['intake.err.noPicker'])

    dockView = await mountReal(createElement(QuickstartDock, {
      t: zhT,
      sessionId: 's594-timeout',
      session: { id: 's594-timeout', blank: true, cwd: '/tmp/ws', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onImportFolder: () => {},
    }))
    const dockText = domText(dockView.container)
    assert.ok(dockText.includes(zhText('intake.err.pickerTimeout')), 'dock must render retryable timeout guidance')
    assert.equal(dockText.includes(zhText('intake.err.noPicker')), false, 'explicit timeout must never render unsupported-environment copy')

    const retryRes = await importFolderForSession({
      ctx,
      sessionId: 's594-timeout',
      workspace: '/tmp/ws',
      inputActions,
      t: zhT,
    })
    assert.equal(retryRes.ok, true, 'retry after explicit timeout must succeed cleanly')
    assert.equal(getIntakeState('s594-timeout')?.status, 'ready')
    assert.ok(drafts.some(line => line.includes('runs/_inbox-02/manifest.json')))
  } finally {
    if (dockView) await dockView.unmount()
    vi.useRealTimers()
    globalThis.fetch = origFetch
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

test('UX v7: ImportFolderEntry hides while QuickstartDock guide is open, sample preview never edits or submits even under composerBlock, and HeroOptionsEntry handles 0 vs >=1 cases', async () => {
  resetIntakeState()
  resetQuickstartState()
  resetStore()
  const origFetch = globalThis.fetch
  const views: MountedReal[] = []
  try {
    createClient({ Button: mockButton })
    const t = zhT
    const drafts: string[] = []
    let previews = 0
    let submits = 0
    const baseSession = { id: 's-v7', blank: true, cwd: '/ws/v7', projectionValues: { agentPreset: 'lead' } }

    // 1. Mounting active QuickstartDock empty guide hides ImportFolderEntry (zero duplicate folder CTAs)
    const dockView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-v7',
      session: baseSession,
      input: { draft: '' },
      inputActions: {
        setDraft: (v) => { drafts.push(v) },
        submit: () => { submits += 1 },
      },
      onPreview: () => { previews += 1; return true },
      onImportFolder: () => {},
    }))
    views.push(dockView)
    const entryView = await mountReal(createElement(ImportFolderEntry, {
      t,
      sessionId: 's-v7',
      session: baseSession,
      onImportFolder: () => {},
    }))
    views.push(entryView)
    assert.equal(entryView.html(), '', 'ImportFolderEntry must hide while QuickstartDock empty guide is active')

    // 2. The example opens separately from the composer
    const demoBtn = buttonsOf(dockView).find(b => /试看真实 BP 案例/.test(domText(b)))
    assert.ok(demoBtn, 'QuickstartDock must expose a read-only preview card')
    await clickButton(demoBtn)
    assert.equal(submits, 0, 'preview must not submit a live turn')
    assert.equal(drafts.length, 0, 'preview must never replace a draft')

    // 3. A model lock must not prevent reading a worked example
    const blockedView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-v7-blocked',
      session: { ...baseSession, id: 's-v7-blocked' },
      input: { draft: '' },
      composerBlock: { reason: 'Select model first' },
      inputActions: {
        setDraft: (v) => { drafts.push(v) },
        submit: () => { throw new Error('blocked submit must not run') },
      },
      onPreview: () => { previews += 1; return true },
      onImportFolder: () => {},
    }))
    views.push(blockedView)
    const blockedDemoBtn = buttonsOf(blockedView).find(b => /试看真实 BP 案例/.test(domText(b)))
    assert.ok(blockedDemoBtn)
    await clickButton(blockedDemoBtn)

    assert.equal(previews, 2)
    assert.equal(drafts.length, 0)
    assert.equal(submits, 0)

    // 4. Typing a draft collapses the 3-card empty guide and restores ImportFolderEntry
    await dockView.rerender(createElement(QuickstartDock, {
      t,
      sessionId: 's-v7',
      session: baseSession,
      input: { draft: '评估华东扩张' },
      inputActions: {
        setDraft: (v) => { drafts.push(v) },
        submit: () => { submits += 1 },
      },
      onPreview: () => { previews += 1; return true },
      onImportFolder: () => {},
    }))
    assert.equal(dockView.container.querySelectorAll('.bsim-v7-card').length, 0)
    assert.equal(buttonsOf(entryView).length, 1, 'ImportFolderEntry returns once empty guide collapses into draft cue')

    // 5. HeroOptionsEntry: 0 cases -> quiet pace trigger; >=1 cases -> Cases (N) shortcut; non-blank -> null
    let casesClicked = 0
    let settingsClicked = 0
    const makeWorkspaces = () => ({
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws/v7', title: 'BizSim' }], phase: 'ready', state: 'idle' }),
        subscribe: () => () => {},
      },
    })
    globalThis.fetch = async (url) => {
      if (urlText(url).includes('bizsim/cases')) {
        return jsonRes({ cases: [{ path: '/ws/v7', isWorkspace: true, runs: [{ path: '/ws/v7/runs/case-1', isRun: true, slug: 'case-1' }] }] })
      }
      return jsonRes({ settings: { pace: 'fast', locale: 'zh' } })
    }
    const zeroHeroView = await mountReal(createElement(HeroOptionsEntry, {
      t,
      sessionId: 's-v7',
      session: baseSession,
      onOpenCases: () => { casesClicked += 1 },
      onOpenSettings: () => { settingsClicked += 1 },
    }))
    views.push(zeroHeroView)
    assert.equal(buttonsOf(zeroHeroView).filter(b => /历史案件/.test(domText(b))).length, 0)
    const paceBtn = buttonsOf(zeroHeroView).find(b => /推演节奏/.test(domText(b)))
    assert.ok(paceBtn, '0-case HeroOptionsEntry renders quiet pace button')
    await clickButton(paceBtn)
    assert.equal(settingsClicked, 1)

    const hydratedHeroView = await mountReal(createElement(HeroOptionsEntry, {
      t,
      sessionId: 's-v7-cases',
      session: { ...baseSession, id: 's-v7-cases' },
      workspaces: makeWorkspaces(),
      onOpenCases: () => { casesClicked += 1 },
      onOpenSettings: () => { settingsClicked += 1 },
    }))
    views.push(hydratedHeroView)
    let casesBtn: HTMLButtonElement | undefined
    await vi.waitFor(() => {
      casesBtn = buttonsOf(hydratedHeroView).find(b => /历史案件 \(1\)/.test(domText(b)))
      assert.ok(casesBtn, 'HeroOptionsEntry renders Cases (1) shortcut when >=1 cases exist')
    })
    await clickButton(casesBtn)
    assert.equal(casesClicked, 1)

    // 6. Responsive 390px token CSS check
    assert.match(SURFACE_CSS, /\.bsim-v7-cards/)
    assert.match(SURFACE_CSS, /@media\s*\(max-width:\s*520px\)/)
    assert.match(SURFACE_CSS, /min-height:\s*44px/)
    assert.match(SURFACE_CSS, /\.bsim-cases-advanced/)
    assert.doesNotMatch(SURFACE_CSS, /#[0-9a-fA-F]{3,8}\b/, 'SHELL CSS must use --dsw-* tokens only')
  } finally {
    for (const v of views.reverse()) await v.unmount()
    globalThis.fetch = origFetch
    resetSettings()
    resetIntakeState()
    resetQuickstartState()
    resetStore()
  }
})

// BUG-627 regression
test('CaseDocActions compact menu surfaces copied, failed, and empty feedback after menu closes', async () => {
  const { CaseDocActions } = await import('../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx')
  resetStore()
  const prevWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')
  const origFetch = globalThis.fetch
  let clipOk = true
  let fetchMode = 'ok'
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 })
  const restoreClip = stubClipboard(() => {
    if (!clipOk) return Promise.reject(new Error('clipboard blocked'))
    return Promise.resolve()
  })
  globalThis.fetch = async () => {
    if (fetchMode === 'empty') return new Response('', { status: 404 })
    if (fetchMode === 'fail') return new Response('err', { status: 500 })
    return new Response('# Final One-Pager', { status: 200 })
  }
  createClient({
    Button: mockButton,
    MenuSurface: mockMenuSurface,
  })
  const view = await mountReal(createElement(CaseDocActions, {
    t: zhT,
    absolutePath: '/ws/runs/case-compact/deliverables/FINAL.md',
    sidebarRight: { openTab: () => {} },
  }))
  const clickCompactCopy = async (expectedRegex: RegExp) => {
    const trigger = view.container.querySelector('button.bsim-doc-actions-trigger')
    assert.ok(trigger instanceof HTMLButtonElement, 'compact CaseDocActions renders trigger')
    await clickButton(trigger)
    const copyItem = buttonsOf(view).find(b => b.getAttribute('role') === 'menuitem' && /复制/.test(domText(b)))
    assert.ok(copyItem, 'compact menu renders copy menuitem')
    await clickButton(copyItem)
    await vi.waitFor(() => {
      assert.match(domText(view.container), expectedRegex)
    })
  }
  try {
    // 1. Copied feedback visible even after compact menu closes
    fetchMode = 'ok'
    clipOk = true
    await clickCompactCopy(new RegExp(zhText('docActions.copied')))
    assert.ok(view.container.querySelector('[role="status"]'), 'compact feedback exposes role=status live region')

    // 2. Copy failure feedback visible after menu closes
    fetchMode = 'fail'
    await clickCompactCopy(new RegExp(zhText('docActions.copyFailed')))

    // 3. Empty FINAL feedback visible after menu closes
    fetchMode = 'empty'
    await clickCompactCopy(new RegExp(zhText('docActions.emptyFinal')))
  } finally {
    await view.unmount()
    globalThis.fetch = origFetch
    restoreClip()
    if (prevWidth) Object.defineProperty(window, 'innerWidth', prevWidth)
    resetStore()
  }
})

test('BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft', async () => {
  resetStore()
  resetIntakeState()
  resetQuickstartState()
  markViewSession('s-viewed', true)
  const disposers: Array<() => void> = []
  let placeholderView: MountedReal | null = null
  let dockView: MountedReal | null = null
  try {
    createClient({ Button: mockButton, Tag: mockTag })
    let activeDict: Record<string, string> = ZH
    const activeT: Translator = key => activeDict[key] ?? key
    const placeholderRegs: Array<{ meta: Record<string, unknown>; comp: unknown }> = []
    const sessionsById: Record<string, Record<string, unknown>> = {
      's-blank-lead': { id: 's-blank-lead', cwd: '/ws/bizsim', blank: true, projectionValues: { agentPreset: 'lead' } },
      's-non-lead': { id: 's-non-lead', cwd: '/ws/bizsim', blank: true, projectionValues: { agentPreset: 'ptc' } },
      's-non-blank': { id: 's-non-blank', cwd: '/ws/bizsim', blank: false, projectionValues: { agentPreset: 'lead' } },
      's-bound': { id: 's-bound', cwd: '/ws/bizsim', blank: true, projectionValues: { agentPreset: 'lead' } },
      's-viewed': { id: 's-viewed', cwd: '/ws/bizsim', blank: true, projectionValues: { agentPreset: 'lead' } },
    }
    store['session:s-bound'] = {
      started: true,
      seq: { value: 0 },
      loading: false,
      data: { run: { id: 'case-x', path: '/ws/bizsim/runs/case-x' } },
      error: null,
      failure: null,
      listeners: [],
      timer: null,
    }
    const ctx: ClientPluginContext = {
      locale: {
        bind: () => activeT,
        register: () => () => {},
      },
      effect: (fn) => {
        const cleanup = fn()
        if (typeof cleanup === 'function') disposers.push(cleanup)
      },
      slots: {
        inject: (_name, fn) => fn(),
        register: (meta, comp) => {
          if (meta.name === 'conversation.input.placeholder') {
            placeholderRegs.push({ meta, comp })
          }
          return () => {}
        },
      },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      sessions: {
        list: {
          getSnapshot: () => ({ byId: sessionsById }),
        },
      },
    }

    apply(ctx)

    assert.ok(placeholderRegs.length > 0, 'apply() must register conversation.input.placeholder')
    const latestReg = placeholderRegs[placeholderRegs.length - 1]
    assert.ok(latestReg && typeof latestReg.meta.select === 'function', 'conversation.input.placeholder must declare select')
    const select = latestReg.meta.select as (owner: { sessionId: string }) => unknown
    assert.ok(select({ sessionId: 's-blank-lead' }), 'blank Lead session must match placeholder slot')
    assert.equal(select({ sessionId: 's-non-lead' }), null, 'non-Lead session must decline placeholder slot')
    assert.equal(select({ sessionId: 's-non-blank' }), null, 'non-blank session must decline placeholder slot')
    assert.equal(select({ sessionId: 's-bound' }), null, 'bound-case session must decline placeholder slot')
    assert.equal(select({ sessionId: 's-viewed' }), null, 'read-only viewer session must decline placeholder slot')

    const PlaceholderComp = latestReg.comp as (props: Record<string, unknown>) => ReactNode
    activeDict = ZH
    placeholderView = await mountReal(createElement(PlaceholderComp, { sessionId: 's-blank-lead', matched: 's-blank-lead' }))
    const zhDefaultText = domText(placeholderView.container)
    assert.ok(zhDefaultText.trim().length > 0, 'zh blank placeholder must be non-empty')
    assert.doesNotMatch(zhDefaultText, /描述你想要构建的内容/)
    activeDict = EN
    await placeholderView.rerender(createElement(PlaceholderComp, { sessionId: 's-blank-lead', matched: 's-blank-lead', key: 'en' }))
    const enDefaultText = domText(placeholderView.container)
    assert.ok(enDefaultText.trim().length > 0, 'en blank placeholder must be non-empty')
    assert.doesNotMatch(enDefaultText, /Describe what you want to build/i)

    activeDict = ZH
    const drafts: string[] = []
    let submits = 0
    const inputActions: InputActions = {
      setDraft: (value) => { drafts.push(value) },
      submit: () => { submits += 1 },
    }
    const dockProps = {
      t: activeT,
      sessionId: 's-blank-lead',
      session: { id: 's-blank-lead', cwd: '/ws/bizsim', blank: true, projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onImportFolder: () => {},
    }
    dockView = await mountReal(createElement(QuickstartDock, dockProps))
    const ideaBtn = buttonsOf(dockView).find(b => /从商业设想起步/.test(domText(b)))
    assert.ok(ideaBtn, 'QuickstartDock renders idea-only card')
    await clickButton(ideaBtn)
    assert.equal(drafts.length, 0, 'clicking idea card must not call setDraft')
    assert.equal(submits, 0, 'clicking idea card must not submit')

    await placeholderView.rerender(createElement(PlaceholderComp, { sessionId: 's-blank-lead', matched: 's-blank-lead', key: 'zh-idea' }))
    const zhIdeaText = domText(placeholderView.container)
    assert.ok(zhIdeaText.trim().length > 0 && zhIdeaText !== zhDefaultText, 'clicking idea card must switch placeholder guidance')
    const activeIdeaBtn = buttonsOf(dockView).find(b => /从商业设想起步/.test(domText(b)))
    assert.equal(activeIdeaBtn?.getAttribute('aria-pressed'), 'true', 'active idea card exposes aria-pressed=true')
  } finally {
    if (dockView) await dockView.unmount()
    if (placeholderView) await placeholderView.unmount()
    disposers.reverse().forEach((fn) => { fn() })
    markViewSession('s-viewed', false)
    resetQuickstartState()
    resetIntakeState()
    resetStore()
  }
})

test('UX v11-Final: slim 3 cards without heading/footer, idea focus, draft Clear escape, pending cases count, and dignified copy', async () => {
  resetStore()
  resetSettings()
  resetIntakeState()
  resetQuickstartState()
  const origFetch = globalThis.fetch
  const views: MountedReal[] = []
  try {
    createClient({ Button: mockButton, Tag: mockTag })
    const t = zhT

    // 1. Dignified copy contract: zero patronizing, commercial-taboo, flippant colloquial, or internal-jargon phrases across ZH
    const zhBannedRe = new RegExp([
      '小老板', '幕僚接待台', '活体示范', '探索型 BP', '探索型新业务', '透明因果算账', '糊弄',
      '验尸', '解剖', '死穴', '杀伤', '最致命', '活下来', '翻车', '吞钱',
      '闯过', '硬核', '端上', '拍脑袋', '脑补', '侃侃而谈', '底牌', '糊涂账', '挂黄牌',
      '偷偷改数', '拆台', '挑刺', '挑衅', '和稀泥', '折中废话', '改主意', '落锤',
      '只读不写盘', '家底', '人话公式', '人话算式', '贴 BP', '读不了', '被生产出来',
      '未跑', '重跑血缘', '确定性算账',
    ].join('|'))
    for (const [label, dict, bannedRe, filter] of [
      ['zh', ZH, zhBannedRe, () => true],
      ['en', EN, /Executive Intake Desk|fools you|exploratory BP/i, (k: string) => /^(hero\.|intake\.|guide\.)/.test(k)],
    ] as const) {
      const joined = Object.entries(dict)
        .filter(([k]) => filter(k))
        .map(([, v]) => v)
        .join('\n')
      assert.doesNotMatch(joined, bannedRe, `${label} dictionary must avoid patronizing, taboo, colloquial, or internal-jargon wording`)
    }

    // 2. Slim blank state: 3 cards only, no .bsim-v7-head heading row, no .bsim-intake-formats footer row
    const drafts: string[] = []
    let persisted = 0
    const seat = document.createElement('div')
    seat.setAttribute('data-composer-seat', '')
    const fakeEditor = document.createElement('div')
    fakeEditor.setAttribute('contenteditable', 'true')
    let focused = 0
    fakeEditor.focus = () => { focused += 1 }
    seat.appendChild(fakeEditor)
    document.body.appendChild(seat)
    try {
      const dockView = await mountReal(createElement(QuickstartDock, {
        t,
        sessionId: 's-v11',
        session: { id: 's-v11', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
        input: { draft: '' },
        inputActions: {
          setDraft: (v) => { drafts.push(v) },
          persistDraft: () => { persisted += 1 },
        },
        onImportFolder: () => {},
        onPreview: () => true,
      }))
      views.push(dockView)
      seat.appendChild(dockView.container)

      assert.equal(dockView.container.querySelector('.bsim-v7-head'), null, 'blank QuickstartDock must omit redundant .bsim-v7-head row')
      assert.equal(dockView.container.querySelector('.bsim-intake-formats'), null, 'blank QuickstartDock must omit duplicate .bsim-intake-formats row')
      assert.equal(dockView.container.querySelectorAll('.bsim-v7-card').length, 3, 'blank QuickstartDock renders 3 slim cards')

      // 3. Clicking idea card switches placeholder mode & focuses composer without setDraft
      const ideaBtn = buttonsOf(dockView).find(b => /从商业设想起步/.test(domText(b)))
      assert.ok(ideaBtn, 'renders slim idea card')
      await clickButton(ideaBtn)
      assert.equal(drafts.length, 0, 'idea card click must not call setDraft')
      assert.equal(focused, 1, 'activating idea card must focus composer editor')
      assert.equal(dockView.container.querySelector('.bsim-intake-cue'), null, 'idea activation relies on focused placeholder rather than duplicate banner')

      // 4. Draft state: neutral expectation cue + single explicit Clear draft button (no duplicate folder/demo buttons)
      await dockView.rerender(createElement(QuickstartDock, {
        t,
        sessionId: 's-v11',
        session: { id: 's-v11', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
        input: { draft: '历史恢复的草稿正文' },
        inputActions: {
          setDraft: (v) => { drafts.push(v) },
          persistDraft: () => { persisted += 1 },
        },
        onImportFolder: () => {},
        onPreview: () => true,
      }))
      const draftTxt = domText(dockView.container)
      assert.doesNotMatch(draftTxt, /还没写文档也没关系/, 'draft state must not show assumptive no-doc banner')
      const draftButtons = buttonsOf(dockView)
      assert.equal(draftButtons.length, 1, 'draft cue renders only the single Clear draft button')
      assert.match(domText(draftButtons[0]!), /清空草稿/)
      await clickButton(draftButtons[0])
      assert.deepEqual(drafts, [''], 'Clear draft button must call setDraft("")')
      assert.equal(persisted, 1, 'Clear draft button must call persistDraft()')
    } finally {
      seat.remove()
    }

    // 5. HeroOptionsEntry: pending human cases surfaced inline with 0px extra banner
    const makeWorkspaces = () => ({
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws/v11', title: 'BizSim' }], phase: 'ready', state: 'idle' }),
        subscribe: () => () => {},
      },
    })
    globalThis.fetch = async (url) => {
      if (urlText(url).includes('bizsim/cases')) {
        return jsonRes({
          cases: [{
            path: '/ws/v11',
            isWorkspace: true,
            runs: [
              { path: '/ws/v11/runs/case-1', isRun: true, slug: 'case-1', status: 'human_review_needed', pending: { type: 'decision_h2', question: 'Proceed?' } },
              { path: '/ws/v11/runs/case-2', isRun: true, slug: 'case-2', status: 'closed' },
              { path: '/ws/v11/runs/case-3', isRun: true, slug: 'case-3', status: 'superseded', pending: { type: 'decision_h2', question: 'Old' } },
            ],
          }],
        })
      }
      return jsonRes({ settings: { pace: 'medium', locale: 'zh' } })
    }
    const heroView = await mountReal(createElement(HeroOptionsEntry, {
      t,
      sessionId: 's-v11-hero',
      session: { id: 's-v11-hero', blank: true, cwd: '/ws/v11', projectionValues: { agentPreset: 'lead' } },
      workspaces: makeWorkspaces(),
      onOpenCases: () => {},
      onOpenGuide: () => true,
      onOpenSettings: () => {},
    }))
    views.push(heroView)
    await vi.waitFor(() => {
      assert.match(domText(heroView.container), /历史案件 \(3 · 1 待处理\) ↗/)
    })
  } finally {
    for (const v of views.reverse()) await v.unmount()
    globalThis.fetch = origFetch
    resetStore()
    resetSettings()
    resetIntakeState()
    resetQuickstartState()
  }
})
