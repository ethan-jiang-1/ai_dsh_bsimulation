import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { act, createElement, type ReactNode } from 'react'
import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'
import { setDshPrimitives, type DshPrimitivesMap } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { entry as storeEntry, resetStore, store, useCases } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'
import type { ClientPluginContext, ProjectionData, Translator } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { WHAT_IF_FORMULAS, computeWhatIfMetric } from '../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { EvidenceCoverageBar } from '../../packages/bizsim-pack/src/client/decision/charts.tsx'
import { briefDocument } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import {
  BIZSIM_TYPED_TOOL_NAMES,
  BizSimToolCard,
  EXPERT_TOOL_NAMES,
  ExpertToolCard,
  artifactLabelKey,
  extractArtifactPath,
  extractSubagentId,
  parseToolCallArgs,
  registerExpertToolViews,
  registerTypedToolViews,
  type ToolCallBlockLike,
} from '../../packages/bizsim-pack/src/client/expert/tool-views.tsx'
import {
  QuickstartDock,
  resetQuickstartState,
} from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx'
import { setOptionalRemote } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'
import {
  CaseDocActions,
  matchCaseDocPath,
} from '../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx'
import type { PartialArguments as PartialArgumentsClass } from '../../vendor/dsh/packages/util/values/src/partial-json.ts'
import { flushMicro, mountReal, renderHtml, renderMarkup, type MountedReal } from '../helpers/real-react.ts'
import { at } from '../helpers/paths.ts'

const dshConvReal = fs.realpathSync(at('node_modules/@deepseek-ai/dsh-client-ui-conversation'))
const partialJsonMod: unknown = await import(
  pathToFileURL(path.resolve(dshConvReal, '../../util/values/src/partial-json.ts')).href,
)
const { PartialArguments } = partialJsonMod as { PartialArguments: typeof PartialArgumentsClass }

interface RegisteredSlot {
  name?: string | undefined
  id?: string | undefined
  key?: string | undefined
  meta?: Record<string, unknown> | undefined
  comp: unknown
}

interface ButtonMockProps {
  className?: string
  title?: string
  role?: string
  'aria-label'?: string
  'aria-expanded'?: boolean | string
  'aria-pressed'?: boolean | string
  disabled?: boolean
  onClick?: () => void
  children?: ReactNode
}

interface TagMockProps {
  tone?: string
  children?: ReactNode
}

interface StateDotMockProps {
  state?: string
}

interface ShimmerMockProps {
  active?: boolean
  className?: string
  children?: ReactNode
}

const t: Translator = key => key
const createClient = (primitives: DshPrimitivesMap | null) => {
  setDshPrimitives(primitives)
  return { apply, inject }
}

const mockButton = (props: ButtonMockProps) => createElement(
  'button',
  {
    type: 'button',
    className: props.className,
    title: props.title,
    role: props.role,
    disabled: props.disabled,
    'aria-label': props['aria-label'],
    'aria-expanded': props['aria-expanded'],
    'aria-pressed': props['aria-pressed'],
    onClick: props.onClick,
  },
  props.children,
)
const mockTag = (props: TagMockProps) => createElement('span', { className: 'mock-tag', 'data-tone': props.tone }, props.children)
const mockStateDot = (props: StateDotMockProps) => createElement('span', { className: 'mock-dot', 'data-state': props.state })
const mockShimmer = (props: ShimmerMockProps) =>
  createElement('span', { className: 'mock-shimmer', 'data-active': props.active }, props.children)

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

/**
 * Local Cordis inject guard proxy matching host `without inject` checks.
 * Direct reads throw unless declared; `ctx.get()` resolves services; `ctx.inject()` grants a child scope.
 */
function guardCordisCtx(baseCtx: Record<string, unknown>, {
  declaredInject = [],
  services = {},
  associated = { remote: ['agentPresets', 'workspaceFiles'] },
}: {
  declaredInject?: string[]
  services?: Record<string, unknown>
  associated?: Record<string, string[]>
} = {}): Record<string, unknown> {
  const registry = new Map(Object.entries(services))
  for (const key of Object.keys(baseCtx)) {
    if (!['effect', 'on', 'get', 'inject'].includes(key) && !registry.has(key)) {
      registry.set(key, baseCtx[key])
    }
  }
  const associatedSetByParent = new Map(
    Object.entries(associated).map(([parent, subs]) => [parent, new Set(subs)]),
  )

  function wrapAssociated(parentName: string, value: unknown, allowed: Set<string>): unknown {
    const subSet = associatedSetByParent.get(parentName)
    if (!subSet || !value || typeof value !== 'object') return value
    return new Proxy(value, {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && subSet.has(prop)) {
          const full = `${parentName}.${prop}`
          if (!allowed.has(full)) {
            throw new Error(`cannot get property "${full}" without inject`)
          }
          const picked: unknown = registry.has(full) ? registry.get(full) : Reflect.get(target, prop, receiver)
          return picked
        }
        const carried: unknown = Reflect.get(target, prop, receiver)
        return carried
      },
    })
  }

  function makeScope(allowed: Set<string>): Record<string, unknown> {
    const scopeTarget: Record<string, unknown> = {
      effect: baseCtx.effect,
      on: baseCtx.on,
      get(name: string) {
        if (!registry.has(name)) return undefined
        return wrapAssociated(name, registry.get(name), allowed)
      },
      inject(deps: unknown, cb: (scope: Record<string, unknown>) => unknown) {
        const list = Array.isArray(deps) ? deps as string[] : []
        if (!list.every(dep => registry.has(dep) && registry.get(dep) !== undefined)) {
          return () => {}
        }
        const nextAllowed = new Set([...allowed, ...list])
        return cb(makeScope(nextAllowed))
      },
    }
    return new Proxy(scopeTarget, {
      get(target, prop, receiver) {
        if (typeof prop !== 'string' || prop in target) {
          const own: unknown = Reflect.get(target, prop, receiver)
          return own
        }
        if (registry.has(prop)) {
          if (!allowed.has(prop)) {
            throw new Error(`cannot get property "${prop}" without inject`)
          }
          return wrapAssociated(prop, registry.get(prop), allowed)
        }
        return undefined
      },
    })
  }

  return makeScope(new Set(declaredInject))
}

function asGuardedPluginCtx(proxy: Record<string, unknown>): ClientPluginContext {
  return {
    get locale() { return proxy.locale as ClientPluginContext['locale'] },
    get effect() { return proxy.effect as ClientPluginContext['effect'] },
    get slots() { return proxy.slots as ClientPluginContext['slots'] },
    get sidebarRightTabs() { return proxy.sidebarRightTabs as ClientPluginContext['sidebarRightTabs'] },
    get sidebarRight() { return proxy.sidebarRight as ClientPluginContext['sidebarRight'] },
    get sessions() { return proxy.sessions as ClientPluginContext['sessions'] },
    get workspaces() { return proxy.workspaces as ClientPluginContext['workspaces'] },
    get layout() { return proxy.layout as ClientPluginContext['layout'] },
    get uiWorkspace() { return proxy.uiWorkspace as ClientPluginContext['uiWorkspace'] },
    get conversation() { return proxy.conversation as ClientPluginContext['conversation'] },
    get get() { return proxy.get as ClientPluginContext['get'] },
    get inject() { return proxy.inject as ClientPluginContext['inject'] },
    get on() { return proxy.on as ClientPluginContext['on'] },
  }
}

test('registration wires expert toolviews, quickstart dock, and case doc actions cleanly without touching sidebar.toggle.badge', () => {
  const registered: RegisteredSlot[] = []
  const disposers: Array<() => void> = []
  const plugin = createClient(null)
  assert.deepEqual(Object.keys(plugin).sort(), ['apply', 'inject'])
  assert.equal(Array.from<string>(plugin.inject).includes('sidebar.toggle.badge'), false)

  const ctx: ClientPluginContext = {
    locale: { bind: () => t, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    slots: {
      inject: (_name, fn) => fn(),
      register: (opts, comp) => {
        registered.push({
          name: typeof opts.name === 'string' ? opts.name : undefined,
          id: typeof opts.id === 'string' ? opts.id : undefined,
          key: typeof opts.key === 'string' ? opts.key : undefined,
          comp,
        })
        return () => {}
      },
    },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
    effect: (fn) => {
      const cleanup = fn()
      if (typeof cleanup === 'function') disposers.push(cleanup)
    },
    on: () => () => {},
    get: () => undefined,
  }

  plugin.apply(ctx)
  const toolKeys = registered.filter(r => r.name === 'tool.call.toolview').map(r => r.key).sort()
  assert.deepEqual(toolKeys, [
    'analyst',
    'bizsim_calc',
    'bizsim_case',
    'bizsim_check',
    'bizsim_methods',
    'bizsim_project',
    'bizsim_state',
    'bizsim_transition',
    'critic',
    'panelist',
    'validator',
  ])
  assert.equal(registered.some(r => r.name === 'sidebar.toggle.badge'), false)
  assert.ok(registered.some(r => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart'))
  assert.ok(registered.some(r => r.name === 'sidebar.right.tab.document.actions' && r.id === 'bizsim-doc-actions'))

  for (const cleanup of disposers) cleanup()
})

test('QuickstartDock and mountEnhancements respect Cordis inject proxy guards for remote.agentPresets and remote.workspaceFiles', async () => {
  resetQuickstartState()
  resetStore()
  const registered: RegisteredSlot[] = []
  const disposers: Array<() => void> = []
  const plugin = createClient({ Button: mockButton })
  let view: MountedReal | null = null
  let minView: MountedReal | null = null

  const makeSlotCtx = () => ({
    locale: { bind: () => t, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    slots: {
      inject: (_name: string, fn: () => () => void) => fn(),
      register: (opts: Record<string, unknown>, comp: unknown) => {
        registered.push({
          name: typeof opts.name === 'string' ? opts.name : undefined,
          id: typeof opts.id === 'string' ? opts.id : undefined,
          key: typeof opts.key === 'string' ? opts.key : undefined,
          comp,
        })
        return () => {}
      },
    },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {}, openResource: () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
    effect: ((fn) => {
      const cleanup = fn()
      if (typeof cleanup === 'function') disposers.push(cleanup)
      return cleanup
    }) satisfies ClientPluginContext['effect'],
    on: () => () => {},
  })

  try {
    const agentPresetsSvc = {
      list: async () => ({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } }),
    }
    const workspaceFilesSvc = {
      changes: () => ({}),
    }
    const guardedCtx = guardCordisCtx(makeSlotCtx(), {
      declaredInject: [...plugin.inject],
      services: {
        remote: { $stream: () => ({ async *[Symbol.asyncIterator]() {}, dispose: () => {} }) },
        'remote.agentPresets': agentPresetsSvc,
        'remote.workspaceFiles': workspaceFilesSvc,
      },
    })

    // Must not throw without inject during mount or QuickstartDock render
    plugin.apply(asGuardedPluginCtx(guardedCtx))
    const qsSlot = registered.find(r => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart')
    assert.ok(qsSlot && isComponentFn(qsSlot.comp), 'bizsim-quickstart slot registered')

    const inputActions = { setDraft: () => {}, submit: () => {} }
    view = await mountReal(createElement(qsSlot.comp, {
      sessionId: 's-guarded',
      session: { id: 's-guarded', blank: true, projectionValues: {} },
      input: { draft: '' },
      inputActions,
    }))
    await vi.waitFor(() => {
      assert.ok(view)
      assert.equal(buttonsOf(view).length, 4, 'QuickstartDock renders dismiss + 3 UX v7 cards once host default Lead resolves')
    })

    await view.unmount()
    view = null

    // Boundary: minimal host without remote.agentPresets degrades cleanly to null without throwing
    for (const cleanup of disposers.splice(0)) cleanup()
    registered.length = 0
    resetQuickstartState()
    const minimalCtx = guardCordisCtx(makeSlotCtx(), {
      declaredInject: [...plugin.inject],
      services: {
        remote: { $stream: () => ({ async *[Symbol.asyncIterator]() {}, dispose: () => {} }) },
      },
    })
    plugin.apply(asGuardedPluginCtx(minimalCtx))
    const qsMin = registered.find(r => r.name === 'conversation.input.dock' && r.id === 'bizsim-quickstart')
    assert.ok(qsMin && isComponentFn(qsMin.comp))
    minView = await mountReal(createElement(qsMin.comp, {
      sessionId: 's-min',
      session: { id: 's-min', blank: true, projectionValues: {} },
      input: { draft: '' },
      inputActions,
    }))
    assert.equal(minView.html(), '')
  } finally {
    if (minView) await minView.unmount()
    if (view) await view.unmount()
    for (const cleanup of disposers) cleanup()
    resetQuickstartState()
    resetStore()
  }
})

test('ExpertToolCard safely handles preparing/start/result, malformed argsRaw, child navigation, and cached panelist verdicts', async () => {
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })

  assert.deepEqual(EXPERT_TOOL_NAMES, ['analyst', 'critic', 'panelist', 'validator'])
  assert.equal(extractSubagentId({ kind: 'tool_result', content: [{ type: 'text', text: 'started subagent child-42' }] }), 'child-42')
  assert.equal(extractArtifactPath('Write panel/verdicts/cfo.json carefully'), 'panel/verdicts/cfo.json')
  assert.equal(extractArtifactPath('Read ../../etc/passwd now'), null)
  assert.deepEqual(parseToolCallArgs({ phase: 'start', argsRaw: '{bad' }), {})

  const prepBlock = { phase: 'preparing', callId: 'c0', name: 'analyst' }
  const prepText = renderHtml(createElement(ExpertToolCard, { t, toolName: 'analyst', phase: 'preparing', block: prepBlock }))
  assert.match(prepText, /tool\.role\.analyst/)

  const startBlock = {
    phase: 'start',
    callId: 'c1',
    name: 'critic',
    time: 1000,
    argsRaw: JSON.stringify({ description: 'Stress-test churn', prompt: 'Inspect basis/BASIS.md and write panel/verdicts/critic.json' }),
  }
  const startView = await mountReal(createElement(ExpertToolCard, {
    t,
    toolName: 'critic',
    phase: 'start',
    block: startBlock,
    openFile: () => {},
  }))
  const openedResources: Array<{ addr: string; opts: { preferNewPane?: boolean | undefined } | undefined }> = []
  const openedFiles: string[] = []
  const resBlock = {
    kind: 'tool_result',
    callId: 'c2',
    isError: false,
    time: 6500,
    call: {
      name: 'panelist',
      time: 1500,
      argsRaw: JSON.stringify({ description: 'CFO panel verdict', prompt: 'Write panel/verdicts/cfo.json' }),
    },
    content: [{ type: 'text', text: 'started subagent child-42' }],
  }
  let resView: MountedReal | null = null
  let errView: MountedReal | null = null
  try {
    assert.match(domText(startView.container), /Stress-test churn/)
    assert.ok(startView.container.querySelectorAll('.mock-shimmer[data-active="true"]').length >= 1)

    resView = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: 'panelist',
      phase: 'result',
      sessionId: 'sess-1',
      cwd: '/ws/case-run',
      block: resBlock,
      cachedVerdicts: [{ lens: 'cfo', verdict: 'conditional', confidence: 4 }],
      useSessions: sel => sel({ byId: { 'child-42': { status: 'idle', running: false } } }),
      openResource: (addr, opts) => { openedResources.push({ addr, opts }); return true },
      openFile: (file) => { openedFiles.push(file) },
    }))
    const txt = domText(resView.container)
    assert.match(txt, /CFO panel verdict/)
    assert.match(txt, /verdict\.conditional/)
    assert.doesNotMatch(txt, /started subagent child-42/)
    const buttons = buttonsOf(resView)
    assert.equal(buttons.length, 2)
    for (const btn of buttons) await clickButton(btn)
    assert.equal(openedResources.length, 1)
    assert.match(openedResources[0]?.addr ?? '', /^dsh-resource:\/\/subagentchat\/session\/child-42\?/)
    assert.equal(openedFiles[0], 'panel/verdicts/cfo.json')

    const errBlock = { kind: 'tool_result', callId: 'c3', isError: true, call: { name: 'validator', argsRaw: '{bad' }, content: [{ type: 'text', text: 'boom' }] }
    errView = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: 'validator',
      phase: 'result',
      block: errBlock,
    }))
    assert.equal(errView.container.querySelectorAll('.mock-dot[data-state="error"]').length, 1)
  } finally {
    if (errView) await errView.unmount()
    if (resView) await resView.unmount()
    await startView.unmount()
  }
})

test('ExpertToolCard resolves DSH 0.2.2 short-name receipts and block.meta.name via subagentCatalog to real child UUIDs', async () => {
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })

  const catalog = [
    { id: 'sess-uuid-analyst-1', name: 'analyst-1', createdAt: 1000, mode: 'continuable', label: 'Market sizing' },
    { id: 'sess-uuid-critic-2', name: 'critic-2', createdAt: 2000, mode: 'one-shot', label: 'Red team' },
  ]
  const statuses = new Map([['sess-uuid-analyst-1', { running: true }]])
  const opened: Array<{ addr: string; opts: { preferNewPane?: boolean | undefined } | undefined }> = []

  // 1. Text receipt `started subagent analyst-1` resolves to real UUID `sess-uuid-analyst-1` for status & openResource.
  const namedBlock = {
    kind: 'tool_result',
    callId: 'c-named-1',
    isError: false,
    call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Market sizing' }) },
    content: [{ type: 'text', text: 'started subagent analyst-1' }],
  }
  const namedView = await mountReal(createElement(ExpertToolCard, {
    t,
    toolName: 'analyst',
    phase: 'result',
    sessionId: 'sess-lead',
    block: namedBlock,
    useSessions: sel => sel({
      byId: { 'sess-uuid-analyst-1': { status: 'running', running: true } },
      projectionsBySession: { 'sess-lead': { values: { subagentCatalog: catalog } } },
    }),
    useSessionStatus: sel => sel(statuses),
    openResource: (addr, opts) => { opened.push({ addr, opts }); return true },
  }))
  let metaView: MountedReal | null = null
  try {
    assert.equal(
      namedView.container.querySelectorAll('.mock-dot[data-state="ongoing"]').length,
      1,
      'short-name receipt must resolve real UUID status (ongoing dot)',
    )
    assert.equal(
      namedView.container.querySelectorAll('.mock-shimmer[data-active="true"]').length,
      1,
      'short-name receipt must resolve real UUID status (active shimmer)',
    )
    const btns1 = buttonsOf(namedView)
    assert.equal(btns1.length, 1)
    await clickButton(btns1[0])
    assert.equal(opened.length, 1)
    assert.match(opened[0]?.addr ?? '', /^dsh-resource:\/\/subagentchat\/session\/sess-uuid-analyst-1\?.*mode=continuable/)

    // 2. Top-level result `block.meta: { kind: 'activation', name: 'critic-2' }` resolves even when text is absent.
    const metaBlock = {
      kind: 'tool_result',
      callId: 'c-meta-2',
      isError: false,
      meta: { kind: 'activation', name: 'critic-2' },
      call: { name: 'critic', argsRaw: JSON.stringify({ description: 'Red team' }) },
      content: [],
    }
    metaView = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: 'critic',
      phase: 'result',
      sessionId: 'sess-lead',
      block: metaBlock,
      useSessions: sel => sel({
        byId: { 'sess-uuid-critic-2': { status: 'idle', running: false } },
        projectionsBySession: { 'sess-lead': { values: { subagentCatalog: catalog } } },
      }),
      openResource: (addr, opts) => { opened.push({ addr, opts }); return true },
    }))
    const btns2 = buttonsOf(metaView)
    assert.equal(btns2.length, 1)
    await clickButton(btns2[0])
    assert.equal(opened.length, 2)
    assert.match(opened[1]?.addr ?? '', /^dsh-resource:\/\/subagentchat\/session\/sess-uuid-critic-2\?.*mode=one-shot/)
  } finally {
    if (metaView) await metaView.unmount()
    await namedView.unmount()
  }
})

test('QuickstartDock enforces 4-guard isolation (Lead/default Lead, blank, no case, empty draft) and guides via placeholder without prefilling draft', async () => {
  resetQuickstartState()
  resetStore()
  createClient({ Button: mockButton })

  const drafts: string[] = []
  let submits = 0
  const inputActions = {
    setDraft: (value: string) => { drafts.push(value) },
    submit: () => { submits += 1 },
  }

  let ptcView: MountedReal | null = null
  let leadView: MountedReal | null = null
  let nonEmptyView: MountedReal | null = null
  let defaultView: MountedReal | null = null
  let snapView: MountedReal | null = null
  let boundView: MountedReal | null = null
  try {
    // Explicit non-Lead -> silent null
    ptcView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-ptc',
      session: { id: 's-ptc', blank: true, projectionValues: { agentPreset: 'ptc' } },
      input: { draft: '' },
      inputActions,
    }))
    assert.equal(ptcView.html(), '')

    // Explicit Lead + blank + empty draft -> renders dismiss + 2 actions (idea toggle, sample) when optional callbacks omitted
    leadView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-lead',
      session: { id: 's-lead', blank: true, projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
    }))
    const btns = buttonsOf(leadView)
    assert.equal(btns.length, 3) // dismiss + idea toggle + sample
    await clickButton(btns[1])
    assert.equal(drafts.length, 0, 'idea card must not prefill draft via setDraft')
    assert.equal(submits, 0)
    assert.match(domText(leadView.container), /intake\.cue\.ideaOnly/)
    assert.equal(buttonsOf(leadView)[1]?.getAttribute('aria-pressed'), 'true')

    // Dismiss hides dock for this session
    await clickButton(buttonsOf(leadView)[0])
    assert.equal(leadView.html(), '')

    // Non-empty draft -> shows calm idea-only cue (zero action buttons, zero auto-submit)
    nonEmptyView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-lead-2',
      session: { id: 's-lead-2', blank: true, projectionValues: { agentPreset: 'lead' } },
      input: { draft: 'existing draft' },
      inputActions,
    }))
    assert.match(domText(nonEmptyView.container), /intake\.cue\.ideaOnly/)
    assert.equal(buttonsOf(nonEmptyView).length, 0)

    // Undefined agentPreset resolves via host remote.agentPresets.list() when default is 'lead'
    let resolvePresets!: (res: { ok: true; value: { presets: Array<{ id: string; isDefault: boolean }> } }) => void
    const remoteDeferred = {
      agentPresets: {
        list: () => new Promise<{ ok: true; value: { presets: Array<{ id: string; isDefault: boolean }> } }>((resolve) => {
          resolvePresets = resolve
        }),
      },
    }
    defaultView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-default',
      session: { id: 's-default', blank: true, projectionValues: {} },
      input: { draft: '' },
      remote: remoteDeferred,
      inputActions,
    }))
    assert.equal(defaultView.html(), '') // wait until async host default resolves
    await act(async () => {
      resolvePresets({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } })
      await flushMicro()
    })
    assert.equal(buttonsOf(defaultView).length, 3)

    // DSH SessionSnapshot shape (`session: { sessionId, blank: true }` without `projectionValues`)
    // resolves `agentPreset` from `useSessions` or `setOptionalRemote` fallback.
    const remoteLead = {
      agentPresets: { list: async () => ({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } }) },
    }
    setOptionalRemote(remoteLead)
    snapView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-snap',
      session: { sessionId: 's-snap', blank: true },
      useSessions: sel => sel({ byId: { 's-snap': { cwd: '/ws/empty', blank: true, projectionValues: {} } } }),
      input: { draft: '' },
      inputActions,
    }))
    await vi.waitFor(() => {
      assert.ok(snapView)
      assert.equal(buttonsOf(snapView).length, 3)
    })

    // Active bound case -> silent null
    store['session:s-bound'] = {
      started: true,
      seq: { value: 0 },
      loading: false,
      data: { run: { id: 'case-x', path: '/ws/case-x' } },
      error: null,
      failure: null,
      listeners: [],
      timer: null,
    }
    boundView = await mountReal(createElement(QuickstartDock, {
      t,
      sessionId: 's-bound',
      session: { id: 's-bound', blank: true, projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
    }))
    assert.equal(boundView.html(), '')
  } finally {
    if (boundView) await boundView.unmount()
    if (snapView) await snapView.unmount()
    if (defaultView) await defaultView.unmount()
    if (nonEmptyView) await nonEmptyView.unmount()
    if (leadView) await leadView.unmount()
    if (ptcView) await ptcView.unmount()
    setOptionalRemote(null)
    resetStore()
    resetQuickstartState()
  }
})

test('CaseDocActions scopes strictly to case paths, opens Brief tab, and copies FINAL one-pager', async () => {
  const copied: string[] = []
  createClient({ Button: mockButton })
  const restoreClip = stubClipboard((value) => { copied.push(value) })

  assert.equal(matchCaseDocPath('/tmp/readme.md'), null)
  assert.ok(matchCaseDocPath('/ws/runs/case-alpha/deliverables/FINAL.md'))

  assert.equal(renderMarkup(createElement(CaseDocActions, { t, absolutePath: '/tmp/readme.md' })), '')

  const openedTabs: Array<{ kind: string; opts?: { params?: { section?: string | undefined } | undefined } | undefined }> = []
  const origFetch = globalThis.fetch
  let basisView: MountedReal | null = null
  let finalView: MountedReal | null = null
  try {
    basisView = await mountReal(createElement(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/case-alpha/basis/BASIS.md',
      sidebarRight: { openTab: (kind, opts) => { openedTabs.push({ kind, opts }) } },
    }))
    const basisBtns = buttonsOf(basisView)
    assert.equal(basisBtns.length, 1)
    await clickButton(basisBtns[0])
    assert.equal(openedTabs[0]?.opts?.params?.section, 'brief')

    globalThis.fetch = async (url) => {
      assert.match(urlText(url), /^bizsim\/final\?run=/)
      return new Response(JSON.stringify({ content: '# Decision Final One Pager\nGo with pilot.' }), { status: 200 })
    }
    finalView = await mountReal(createElement(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/case-alpha/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }))
    const finalBtns = buttonsOf(finalView)
    assert.equal(finalBtns.length, 3, 'expanded bar renders backToBrief, primary copy, and more-options trigger')
    await clickButton(finalBtns[1])
    await vi.waitFor(() => {
      assert.equal(copied.length, 1)
    })
    assert.match(copied[0] ?? '', /^# Decision Final One Pager\nGo with pilot\./)
    assert.match(copied[0] ?? '', /核验说明|Verification summary/)
  } finally {
    if (finalView) await finalView.unmount()
    if (basisView) await basisView.unmount()
    globalThis.fetch = origFetch
    restoreClip()
  }
})

test('H1/H2 pending highlights brief sections, composer padding clears float, and studio polish guards edge cases', () => {
  const mkProj = (hitlType: string | null): ProjectionData => ({
    run: { id: 'case-demo', path: '/ws/runs/case-demo', as_of: '2026-11-28T00:00:00.000Z' },
    readiness: { state: 'ready' },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'pilot' },
      crux: [{ claim: 'c1', status: 'verified' }],
      against: { dissent: [{ lens: 'cfo', claim: 'cap burn' }] },
      gaps: [],
      ask: { question: 'Approve pilot?', options: [{ protocol_option: 'approve', label: 'Approve' }] },
    },
    ask: hitlType ? { hitl: { type: hitlType } } : { hitl: null },
  })
  const hlHtml = renderMarkup(briefDocument({ t, p: mkProj('review_route'), cwd: '/ws', sessionId: null }))
  const h2Html = renderMarkup(briefDocument({ t, p: mkProj('candidate_disposition'), cwd: '/ws', sessionId: null }))
  const plainHtml = renderMarkup(briefDocument({ t, p: mkProj(null), cwd: '/ws', sessionId: null }))
  assert.equal(hlHtml.includes('bsim-section--highlight'), true)
  assert.equal(h2Html.includes('bsim-section--highlight'), true)
  assert.equal(plainHtml.includes('bsim-section--highlight'), false)

  assert.match(SURFACE_CSS, /\.bsim-view--wide\s*\{[^}]*padding-bottom:\s*1\d\dpx/)
  assert.ok(WHAT_IF_FORMULAS['calc.runway.v1'])
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: '   ', monthly_burn: 100 }), null)

  createClient(null)
  const barText = renderHtml(createElement(EvidenceCoverageBar, {
    t,
    evidence: { total: 6, usable: 3, conditional: 1, missing: 1, conflicting: 0 },
  }))
  assert.doesNotMatch(barText, /studio\.covConflicting 1/)
})

test('CaseDocActions cachedBriefText scopes fallback strictly to runRoot and refuses cross-case copy', async () => {
  resetStore()
  const copied: string[] = []
  createClient({ Button: mockButton })
  const restoreClip = stubClipboard((value) => { copied.push(value) })
  storeEntry('session:case-a').data = {
    run: { id: 'case-A', path: '/ws/runs/case-A' },
    brief: { call: { recommendation: 'no_go', confidence_reason: 'CONFIDENTIAL CASE A REASON' } },
  }
  const origFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('', { status: 404 })
  let view: MountedReal | null = null
  try {
    view = await mountReal(createElement(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/case-B/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }))
    const btns1 = buttonsOf(view)
    assert.equal(btns1.length, 3)
    await clickButton(btns1[1])
    await vi.waitFor(() => {
      assert.ok(view)
      assert.match(domText(view.container), /docActions\.emptyFinal/, 'button reports emptyFinal when case-B has no cached or fetched brief')
    })
    assert.deepEqual(copied, [], 'must never copy case-A cached brief when case-B /bizsim/final fails')
    assert.doesNotMatch(domText(view.container), /docActions\.copied/, 'button must not report Copied when no case-B brief exists')

    storeEntry('session:case-b').data = {
      run: { id: 'case-B', path: '/ws/runs/case-B/' },
      brief: { call: { recommendation: 'go', confidence_reason: 'CASE B OWN SUMMARY' } },
    }
    await clickButton(buttonsOf(view)[1])
    await vi.waitFor(() => {
      assert.ok(view)
      assert.equal(copied.length, 1, 'matching runRoot cached brief still works as case-scoped fallback')
      assert.match(domText(view.container), /docActions\.copied/)
    })
    assert.match(copied[0] ?? '', /CASE B OWN SUMMARY/)
    assert.match(copied[0] ?? '', /核验说明|Verification summary/)
    assert.doesNotMatch(copied[0] ?? '', /<!--|-->/)
  } finally {
    if (view) await view.unmount()
    globalThis.fetch = origFetch
    restoreClip()
    resetStore()
  }
})

// BUG-459 regression
test('CaseDocActions matches adopted and imported non-case run directories while ignoring _inbox and hidden dirs', async () => {
  assert.deepEqual(matchCaseDocPath('/ws/runs/legacy-alpha/deliverables/FINAL.md'), {
    runRoot: '/ws/runs/legacy-alpha',
    isFinal: true,
  })
  assert.deepEqual(matchCaseDocPath('/ws/runs/deal-q4/basis/BASIS.md'), {
    runRoot: '/ws/runs/deal-q4',
    isFinal: false,
  })
  assert.deepEqual(matchCaseDocPath('C:\\ws\\runs\\adopted-run\\deliverables\\FINAL.md'), {
    runRoot: 'C:\\ws\\runs\\adopted-run',
    isFinal: true,
  })
  // Boundary: temporary inbox, hidden directories, root README under runs/, and non-runs paths return null.
  assert.equal(matchCaseDocPath('/ws/runs/_inbox-abc/BP.md'), null)
  assert.equal(matchCaseDocPath('/ws/runs/.archive/deliverables/FINAL.md'), null)
  assert.equal(matchCaseDocPath('/ws/runs/README.md'), null)
  assert.equal(matchCaseDocPath('/ws/docs/note.md'), null)

  createClient({ Button: mockButton })
  const view = await mountReal(createElement(CaseDocActions, {
    t,
    absolutePath: '/ws/runs/legacy-alpha/basis/BASIS.md',
    sidebarRight: { openTab: () => {} },
  }))
  try {
    assert.equal(buttonsOf(view).length, 1)
  } finally {
    await view.unmount()
  }
})

// BUG-435 regression
test('ExpertToolCard uses valid DSH ui-primitives icons across all four roles', async () => {
  const iconsSourcePath = path.resolve(process.cwd(), 'vendor/dsh/packages/client/ui-primitives/src/client/icons/index.tsx')
  const iconsSource = fs.readFileSync(iconsSourcePath, 'utf8')
  const exportedIcons = new Set(
    Array.from(iconsSource.matchAll(/export const (Icon[A-Za-z0-9]+)\b/g), m => m[1])
      .filter((name): name is string => typeof name === 'string'),
  )
  assert.ok(exportedIcons.size > 20, 'vendor DSH ui-primitives icon index must parse real exported icons')

  const mockPrimitives: DshPrimitivesMap = {
    Tag: (props: TagMockProps) => createElement('span', { className: 'dsh-tag' }, props.children),
    StateDot: (props: StateDotMockProps) => createElement('span', { className: 'dsh-dot', 'data-state': props.state }),
    TextShimmer: (props: { className?: string; children?: ReactNode }) =>
      createElement('span', { className: props.className }, props.children),
  }
  for (const iconName of exportedIcons) {
    mockPrimitives[iconName] = (props?: { size?: number }) => createElement('svg', {
      'data-dsh-icon': iconName,
      width: props?.size,
    })
  }
  createClient(mockPrimitives)

  for (const role of EXPERT_TOOL_NAMES) {
    const view = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: role,
      block: { call: { args: { description: `Run ${role}` } }, kind: 'text', time: 1200 },
    }))
    try {
      const iconSvgs = Array.from(view.container.querySelectorAll('svg[data-dsh-icon]'))
      assert.equal(iconSvgs.length, 1, `ExpertToolCard role=${role} must render a valid exported DSH ui-primitives icon`)
      const iconAttr = iconSvgs[0]?.getAttribute('data-dsh-icon')
      assert.ok(typeof iconAttr === 'string')
      assert.equal(exportedIcons.has(iconAttr), true)
    } finally {
      await view.unmount()
    }
  }
})

test('ExpertToolCard resolves open artifact against cached runPath on workspace cwd', async () => {
  resetStore()
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  let cachedView: MountedReal | null = null
  let fallbackView: MountedReal | null = null
  try {
    assert.equal(extractArtifactPath('Inspect runs/case-rich/basis/BASIS.md'), 'basis/BASIS.md')

    storeEntry('session:sess-cached-run').data = { run: { path: '/ws/runs/case-cached' } }
    const openedDocs: Array<{ sid: string; rPath: string; rel: string }> = []
    cachedView = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: 'panelist',
      sessionId: 'sess-cached-run',
      cwd: '/ws',
      block: {
        kind: 'tool-result',
        isError: false,
        call: { args: { description: 'Panel', prompt: 'Inspect runs/case-cached/basis/BASIS.md' } },
        content: [{ type: 'text', text: 'started subagent child-cached' }],
      },
      openDocument: (sid, rPath, rel) => { openedDocs.push({ sid, rPath, rel }); return true },
      openFile: () => { throw new Error('should prefer openDocument when runPath is available') },
      openResource: () => true,
    }))
    const docButtons = buttonsOf(cachedView)
    assert.equal(docButtons.length, 2)
    await clickButton(docButtons[1])
    assert.deepEqual(openedDocs, [{ sid: 'sess-cached-run', rPath: '/ws/runs/case-cached', rel: 'basis/BASIS.md' }])

    const openedFallback: string[] = []
    fallbackView = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: 'panelist',
      sessionId: 'sess-cached-run',
      cwd: '/ws',
      block: {
        kind: 'tool-result',
        isError: false,
        call: { args: { description: 'Panel', prompt: 'Write panel/verdicts/cfo.json' } },
        content: [{ type: 'text', text: 'started subagent child-cached' }],
      },
      openFile: (p) => { openedFallback.push(p) },
    }))
    await clickButton(buttonsOf(fallbackView)[0])
    assert.deepEqual(openedFallback, ['/ws/runs/case-cached/panel/verdicts/cfo.json'])
  } finally {
    if (fallbackView) await fallbackView.unmount()
    if (cachedView) await cachedView.unmount()
    resetStore()
  }
})

test('ExpertToolCard reads PartialArguments text fields during start phase without falling back to preparing', async () => {
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  let view: MountedReal | null = null
  let streamView: MountedReal | null = null
  try {
    const raw = JSON.stringify({ description: 'Verify cash runway', prompt: 'Write basis/BASIS.md carefully' })
    const startCall = {
      phase: 'start',
      callId: 'c-partial',
      name: 'analyst',
      args: PartialArguments.fromText(raw),
      argsRaw: raw,
    }
    const parsed = parseToolCallArgs(startCall)
    assert.equal(parsed.description, 'Verify cash runway')
    assert.equal(parsed.prompt, 'Write basis/BASIS.md carefully')

    view = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'start',
      block: startCall,
      openFile: () => {},
    }))
    const txt = domText(view.container)
    assert.match(txt, /Verify cash runway/)
    assert.match(txt, /tool\.artifact\.basis/)
    assert.ok(buttonsOf(view).some(b => b.getAttribute('title') === 'basis/BASIS.md'))
    assert.doesNotMatch(txt, /tool\.preparing/)

    // Boundary: streaming partial JSON (not yet closed) still exposes streamed description string
    const streaming = new PartialArguments()
    streaming.append('{"description":"Streaming check"')
    const streamBlock = { phase: 'start', callId: 'c-stream', name: 'analyst', args: streaming, argsRaw: '{"description":"Streaming check"' }
    streamView = await mountReal(createElement(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'start',
      block: streamBlock,
    }))
    assert.match(domText(streamView.container), /Streaming check/)
  } finally {
    if (streamView) await streamView.unmount()
    if (view) await view.unmount()
  }
})

test('ExpertToolCard reads useSessionStatus running true for unopened background subagent even when sessions summary running is false', async () => {
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  const statuses = new Map([['sub-bg-1', { running: true }]])
  const bgBlock = {
    kind: 'tool-result',
    callId: 'c-bg',
    isError: false,
    time: 2000,
    callTime: 1000,
    call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Background audit' }) },
    content: [{ type: 'text', text: 'started subagent sub-bg-1' }],
  }
  const view = await mountReal(createElement(ExpertToolCard, {
    t,
    toolName: 'analyst',
    phase: 'result',
    sessionId: 'sess-parent',
    block: bgBlock,
    useSessions: sel => sel({ byId: { 'sub-bg-1': { id: 'sub-bg-1', running: false } } }),
    useSessionStatus: sel => sel(statuses),
  }))
  try {
    const runningTxt = domText(view.container)
    assert.match(runningTxt, /tool\.status\.running/)
    assert.doesNotMatch(runningTxt, /tool\.status\.done/)
    assert.equal(view.container.querySelectorAll('.mock-dot[data-state="ongoing"]').length, 1)
    assert.equal(view.container.querySelectorAll('.mock-shimmer[data-active="true"]').length, 1)

    // Boundary: when useSessionStatus says running: false, card transitions to done
    const finishedStatuses = new Map([['sub-bg-1', { running: false }]])
    await view.rerender(createElement(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-parent',
      block: bgBlock,
      useSessions: sel => sel({ byId: { 'sub-bg-1': { id: 'sub-bg-1', running: false } } }),
      useSessionStatus: sel => sel(finishedStatuses),
    }))
    assert.match(domText(view.container), /tool\.status\.done/)
    assert.equal(view.container.querySelectorAll('.mock-dot[data-state="done"]').length, 1)
  } finally {
    await view.unmount()
  }
})

test('ExpertToolCard renders elapsed duration from real ToolResultNode callTime', async () => {
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  const timeBlock = {
    kind: 'tool-result',
    callId: 'c-time',
    isError: false,
    time: 1700000012500,
    callTime: 1700000000000,
    call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Timing check' }) },
    content: [{ type: 'text', text: 'started subagent child-time' }],
  }
  const view = await mountReal(createElement(ExpertToolCard, {
    t,
    toolName: 'analyst',
    phase: 'result',
    block: timeBlock,
  }))
  try {
    assert.match(domText(view.container), /tool\.elapsed 13s/)

    // Boundary: null callTime or inverted timestamps do not render NaN or negative numbers
    const nullTimeBlock: ToolCallBlockLike = {
      kind: 'tool-result',
      isError: false,
      time: 1000,
      call: { argsRaw: JSON.stringify({ description: 'Null timing' }) },
      content: [],
    }
    Reflect.set(nullTimeBlock, 'callTime', null)
    await view.rerender(createElement(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: nullTimeBlock,
    }))
    assert.doesNotMatch(domText(view.container), /tool\.elapsed/)
  } finally {
    await view.unmount()
  }
})

test('ExpertToolCard attributes panelist verdict by artifact path and word boundary, uses continuable subagent mode, and omits preparing on truncated call null results', async () => {
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  const openedResources: Array<{ addr: string; opts: { preferNewPane?: boolean | undefined } | undefined }> = []
  const cfoBlock = {
    kind: 'tool-result',
    callId: 'c-cfo',
    isError: false,
    time: 5000,
    callTime: 1000,
    call: {
      name: 'panelist',
      argsRaw: JSON.stringify({
        description: 'CFO pricing review',
        prompt: 'Evaluate pricing options and feedback loops; write panel/verdicts/cfo.json',
      }),
    },
    content: [{ type: 'text', text: 'started subagent child-cfo' }],
  }
  const view = await mountReal(createElement(ExpertToolCard, {
    t,
    toolName: 'panelist',
    phase: 'result',
    sessionId: 'sess-p',
    block: cfoBlock,
    cachedVerdicts: [
      { lens: 'ops', verdict: 'oppose', confidence: 2 },
      { lens: 'cfo', verdict: 'strong_support', confidence: 5 },
    ],
    useSessions: sel => sel({
      byId: { 'child-cfo': { id: 'child-cfo', running: false } },
      projectionsBySession: {
        'sess-p': { values: { subagentCatalog: [{ id: 'child-cfo', mode: 'continuable' }] } },
      },
    }),
    openResource: (addr, opts) => { openedResources.push({ addr, opts }); return true },
  }))
  try {
    const cfoTxt = domText(view.container)
    assert.match(cfoTxt, /verdict\.support/)
    assert.doesNotMatch(cfoTxt, /verdict\.oppose/)
    await clickButton(buttonsOf(view)[0])
    assert.equal(openedResources.length, 1)
    assert.match(openedResources[0]?.addr ?? '', /mode=continuable/)

    // Boundary: truncated ToolResultNode with call: null and isError: true does not render tool.preparing
    const truncErrBlock: ToolCallBlockLike = {
      kind: 'tool-result',
      isError: true,
      content: [],
    }
    Reflect.set(truncErrBlock, 'call', null)
    Reflect.set(truncErrBlock, 'callTime', null)
    await view.rerender(createElement(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: truncErrBlock,
    }))
    assert.match(domText(view.container), /tool\.status\.error/)
    assert.doesNotMatch(domText(view.container), /tool\.preparing/)
  } finally {
    await view.unmount()
  }
})

test('BUG-566: CaseDocActions refuses 400 symlink or 500 error as copyFailed without copying stub and anchors matchCaseDocPath to innermost runs segment', async () => {
  resetStore()
  assert.deepEqual(matchCaseDocPath('<home>/runs/proj-a/runs/case-rich/deliverables/FINAL.md'), {
    runRoot: '<home>/runs/proj-a/runs/case-rich',
    isFinal: true,
  })
  const copied: string[] = []
  createClient({ Button: mockButton })
  const restoreClip = stubClipboard((value) => { copied.push(value) })
  storeEntry('session:case-sym').data = {
    run: { id: 'case-symlink', path: '/ws/runs/case-symlink' },
    brief: { call: { recommendation: 'conditional_go', confidence_reason: 'SHOULD NOT BE COPIED AS FINAL' } },
  }
  const origFetch = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async () => {
    fetchCount += 1
    return new Response(
      JSON.stringify({ error: 'symlink FINAL refused', code: 'symlink-final' }),
      { status: 400 },
    )
  }
  const view = await mountReal(createElement(CaseDocActions, {
    t,
    absolutePath: '/ws/runs/case-symlink/deliverables/FINAL.md',
    sidebarRight: { openTab: () => {} },
  }))
  try {
    const btns = buttonsOf(view)
    assert.equal(btns.length, 3)
    await clickButton(btns[1])
    await vi.waitFor(() => {
      assert.equal(fetchCount, 1)
      assert.match(domText(view.container), /docActions\.copyFailed/)
    })
    assert.deepEqual(copied, [], 'HTTP 400 symlink-final must never copy cached 3-line stub')
    assert.doesNotMatch(domText(view.container), /docActions\.copied/)

    // HTTP 500 server error must also report copyFailed without copying stub
    globalThis.fetch = async () => {
      fetchCount += 1
      return new Response('{"error":"boom"}', { status: 500 })
    }
    await clickButton(buttonsOf(view)[1])
    await vi.waitFor(() => {
      assert.equal(fetchCount, 2)
      assert.match(domText(view.container), /docActions\.copyFailed/)
    })
    await act(async () => { await flushMicro() })
    assert.deepEqual(copied, [], 'HTTP 500 must not copy cached stub')
    assert.match(domText(view.container), /docActions\.copyFailed/)
  } finally {
    await view.unmount()
    globalThis.fetch = origFetch
    restoreClip()
    resetStore()
  }
})

test('BUG-570: openCockpitTab focuses existing BizSim pane before openTab across split panes and CockpitHub assigns unique ARIA ids per mount', async () => {
  interface TabItemMock { id: string; panelId?: string }
  const regTabs: Array<{ items: TabItemMock[] }> = []
  const mockSegmentedTabs = (p: { items: TabItemMock[] }) => {
    regTabs.push(p)
    return createElement('div', { 'data-tabs': p.items.map(i => i.id).join(',') })
  }
  createClient({ SegmentedTabs: mockSegmentedTabs })
  const events: Array<{ op: string; tabId?: string; kind?: string; opts?: unknown }> = []
  const tabEntry = { id: 'tab-bizsim-pane1', kind: 'bizsim-cockpit', contentId: 'dsh://page/bizsim-cockpit' }
  const sidebarRight: ClientPluginContext['sidebarRight'] = {
    mounted: { getSnapshot: () => 'sess-split' },
    tabsIn: () => [tabEntry],
    focus: (tabId: string) => { events.push({ op: 'focus', tabId }) },
    openTab: (kind: string, opts) => { events.push({ op: 'openTab', kind, opts }) },
  }
  let docView: MountedReal | null = null
  let hub1: MountedReal | null = null
  let hub2: MountedReal | null = null
  try {
    docView = await mountReal(createElement(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/case-rich/deliverables/FINAL.md',
      sidebarRight,
    }))
    await clickButton(buttonsOf(docView)[0])
    assert.equal(events[0]?.op, 'focus', 'must focus existing BizSim tab pane before openTab so split panes do not duplicate')
    assert.equal(events[0]?.tabId, 'tab-bizsim-pane1')
    assert.equal(events[1]?.op, 'openTab')

    // CockpitHub mounts assign unique tab/panel ARIA ids across dual mounts
    const { CockpitHub } = await import('../../packages/bizsim-pack/src/client/contract/cockpit-hub.tsx')
    hub1 = await mountReal(createElement(CockpitHub, { sessionId: 's-1', t }))
    hub2 = await mountReal(createElement(CockpitHub, { sessionId: 's-2', t }))
    assert.ok(regTabs.length >= 2)
    const tabs1 = hub1.container.querySelector('[data-tabs]')?.getAttribute('data-tabs')?.split(',') ?? []
    const tabs2 = hub2.container.querySelector('[data-tabs]')?.getAttribute('data-tabs')?.split(',') ?? []
    assert.ok(tabs1[0] && tabs2[0])
    assert.notEqual(tabs1[0], tabs2[0], 'multiple CockpitHub instances must not share duplicate ARIA tab ids')
    const firstMount = regTabs[0]
    const lastMount = regTabs[regTabs.length - 1]
    assert.notEqual(
      firstMount?.items[0]?.panelId,
      lastMount?.items[0]?.panelId,
      'multiple CockpitHub instances must not share duplicate ARIA panel ids',
    )
  } finally {
    if (hub2) await hub2.unmount()
    if (hub1) await hub1.unmount()
    if (docView) await docView.unmount()
  }
})

test('ExpertToolCard and helpers exercise PartialArguments value fallback, traversal guard, passive runPath, word-boundary verdict match, and slot wrapper', async () => {
  resetStore()
  const prevFetch = globalThis.fetch
  let casesFetched = false
  globalThis.fetch = async (url) => {
    if (urlText(url).includes('bizsim/cases')) {
      casesFetched = true
      return jsonRes({
        cases: [{
          path: '/ws',
          isWorkspace: true,
          runs: [{ isRun: true, slug: 'c-passive', path: '/ws/runs/c-passive', sessionId: 's-tv', ready: 'ready' }],
        }],
      })
    }
    return jsonRes({
      run: { id: 'c-passive', path: '/ws/runs/c-passive' },
      readiness: { state: 'ready' },
      brief: { call: { recommendation: 'go' } },
    })
  }
  let casesView: MountedReal | null = null
  let cardView: MountedReal | null = null
  try {
    createClient(null)
    // PartialArguments.value fallback + traversal rejection
    const partialValOnly = {
      keys: () => ['prompt'],
      text: () => undefined,
      value: (k: string) => (k === 'prompt' ? 'check basis/basis.json' : undefined),
    }
    assert.equal(parseToolCallArgs({ args: partialValOnly }).prompt, 'check basis/basis.json')
    assert.equal(extractArtifactPath('read basis/../secrets.json'), null)

    // Populate passiveBySession via /bizsim/cases so ExpertToolCard resolves cachedRunPathOf passive branch
    const workspaces = { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }] }), subscribe: () => () => {} } }
    const CasesTrigger = () => { useCases(workspaces, 1, 's-tv'); return null }
    casesView = await mountReal(createElement(CasesTrigger))
    await vi.waitFor(() => {
      assert.equal(casesFetched, true)
    })
    await act(async () => { await flushMicro() })

    const opened: Array<{ sid: string; rpath: string; rel: string }> = []
    cardView = await mountReal(createElement(ExpertToolCard, {
      t: k => k,
      toolName: 'panelist',
      sessionId: 's-tv',
      cachedVerdicts: [{ lens: 'ops', verdict: 'support', confidence: 4 }, { lens: 'cfo-lead', verdict: 'custom_unknown', confidence: 3 }],
      block: { phase: 'result', args: { description: 'Review cfo-lead position', prompt: 'Inspect basis/BASIS.md carefully' } },
      openDocument: (sid, rpath, rel) => { opened.push({ sid, rpath, rel }); return true },
    }))
    const openBtn = buttonsOf(cardView)[0]
    if (openBtn) await clickButton(openBtn)

    // registerExpertToolViews slot component invocation
    const slotsReg: Array<{ opts: Record<string, unknown>; comp: unknown }> = []
    const regCtx: ClientPluginContext = {
      effect: (cb) => { cb() },
      locale: { bind: () => k => k, register: () => () => {} },
      sidebarRightTabs: { register: () => () => {} },
      sidebarRight: { openTab: () => {} },
      slots: { inject: (_n, cb) => cb(), register: (opts, comp) => { slotsReg.push({ opts, comp }); return () => {} } },
    }
    registerExpertToolViews(regCtx, { ns: 'bizsim', t: k => k, openResource: () => true, openDocument: () => true })
    assert.equal(slotsReg.length, EXPERT_TOOL_NAMES.length)
    const slot0 = slotsReg[0]
    assert.ok(slot0 && isComponentFn(slot0.comp))
    const renderedSlot = slot0.comp({ sessionId: 's-tv', block: { phase: 'result', args: { description: 'd' } } })
    assert.ok(renderedSlot && typeof renderedSlot === 'object' && 'type' in renderedSlot)
    assert.equal(renderedSlot.type, ExpertToolCard)
  } finally {
    if (cardView) await cardView.unmount()
    if (casesView) await casesView.unmount()
    globalThis.fetch = prevFetch
    resetStore()
  }
})

test('UX v8 (3/3): ExpertToolCard renders commercial artifact labels in zh/en and keeps raw relative path on title', async () => {
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  createClient({
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
    TextShimmer: mockShimmer,
  })
  let zhView: MountedReal | null = null
  let enView: MountedReal | null = null
  try {
    const opened: Array<{ sid: string; rp: string; rel: string }> = []
    const zhBlock = {
      kind: 'tool_result',
      callId: 'c-art',
      isError: false,
      call: { name: 'panelist', argsRaw: JSON.stringify({ description: '财务视角复核', prompt: 'Write panel/verdicts/cfo.json' }) },
      content: [{ type: 'text', text: 'started subagent child-99' }],
    }
    zhView = await mountReal(createElement(ExpertToolCard, {
      t: k => ZH[k] ?? k,
      toolName: 'panelist',
      phase: 'result',
      sessionId: 'sess-art',
      runPath: '/ws/runs/case-art',
      block: zhBlock,
      openResource: () => true,
      openDocument: (sid, rp, rel) => { opened.push({ sid, rp, rel }); return true },
    }))
    const btns = buttonsOf(zhView)
    assert.equal(btns.length, 2)
    assert.equal(btns[0]?.textContent?.trim(), '查看完整推理过程')
    assert.equal(btns[1]?.textContent?.trim(), '查阅评审意见', 'button hides raw JSON path from visible copy')
    assert.equal(btns[1]?.getAttribute('title'), 'panel/verdicts/cfo.json', 'raw relative path stays inspectable on title tooltip')
    await clickButton(btns[1])
    assert.deepEqual(opened, [{ sid: 'sess-art', rp: '/ws/runs/case-art', rel: 'panel/verdicts/cfo.json' }])

    const enBlock = {
      kind: 'tool_result',
      callId: 'c-basis',
      isError: false,
      call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Check basis', prompt: 'Inspect basis/BASIS.md' }) },
      content: [],
    }
    enView = await mountReal(createElement(ExpertToolCard, {
      t: k => EN[k] ?? k,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-art',
      runPath: '/ws/runs/case-art',
      block: enBlock,
      openDocument: () => true,
    }))
    const enBtn = buttonsOf(enView)[0]
    assert.ok(enBtn)
    assert.equal(enBtn.textContent?.trim(), 'Read basis')
    assert.equal(enBtn.getAttribute('title'), 'basis/BASIS.md')

    assert.equal(artifactLabelKey('scenarios/SCENARIOS.md'), 'tool.artifact.scenarios')
    assert.equal(artifactLabelKey('assessment/ASSESSMENT.md'), 'tool.artifact.assessment')
    assert.equal(artifactLabelKey('panel/PANEL.md'), 'tool.artifact.panel')
    assert.equal(artifactLabelKey('deliverables/FINAL.md'), 'tool.artifact.deliverables')
    assert.equal(artifactLabelKey('candidates/C1/PLAN.md'), 'tool.artifact.candidates')
    assert.equal(artifactLabelKey('decisions/DECISIONS.md'), 'tool.artifact.decisions')
    assert.equal(artifactLabelKey('research/R1.md'), 'tool.artifact.research')
    assert.equal(artifactLabelKey('frame/GOAL.md'), 'tool.artifact.frame')
    assert.equal(artifactLabelKey('work/other.md'), 'tool.openArtifact')
    assert.equal(artifactLabelKey(''), 'tool.openArtifact')
  } finally {
    if (enView) await enView.unmount()
    if (zhView) await zhView.unmount()
  }
})

// BUG-626 regression
test('ExpertToolCard reactively reveals artifact open button and panelist verdict badge when projection and studio hydrate after mount', async () => {
  const { load: loadProjection } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { useStudio } = await import('../../packages/bizsim-pack/src/client/contract/studio-store.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  resetStore()
  const origFetch = globalThis.fetch
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  globalThis.fetch = async (url) => {
    const s = urlText(url)
    if (s.includes('detail=studio')) {
      return jsonRes({ basis: { items: [], counts: { total: 0 } }, verdicts: [{ lens: 'cfo', verdict: 'strong_support', confidence: 4 }] })
    }
    return jsonRes({ run: { id: 'case-late', path: '/ws/runs/case-late' }, readiness: { state: 'ready' } })
  }
  const openedDocs: Array<{ sid: string; rPath: string; rel: string }> = []
  const lateBlock = {
    kind: 'tool-result',
    callId: 'c-late',
    isError: false,
    call: { name: 'panelist', argsRaw: JSON.stringify({ description: 'CFO review', prompt: 'Write panel/verdicts/cfo.json' }) },
    content: [],
  }
  const cardProps = {
    t: (k: string) => EN[k] ?? k,
    toolName: 'panelist',
    phase: 'result',
    sessionId: 'sess-hydrate',
    cwd: '/ws',
    block: lateBlock,
    openDocument: (sid: string, rPath: string, rel: string) => { openedDocs.push({ sid, rPath, rel }); return true },
  }
  const view = await mountReal(createElement(ExpertToolCard, cardProps))
  let studioView: MountedReal | null = null
  try {
    // 1. Before caches hydrate: no artifact button and no verdict badge.
    assert.equal(buttonsOf(view).length, 0, 'before hydration, openDocument cannot fire without runPath')
    assert.doesNotMatch(domText(view.container), /Support|支持/)

    // 2. Hydrate projection and studio caches AFTER ExpertToolCard has mounted.
    const StudioHydrator = () => { useStudio('session:sess-hydrate'); return null }
    await act(async () => {
      loadProjection('session:sess-hydrate')
    })
    studioView = await mountReal(createElement(StudioHydrator))

    // Reactive check: ExpertToolCard must re-render automatically when caches hydrate.
    await vi.waitFor(() => {
      assert.equal(buttonsOf(view).length, 1, 'hydrated ExpertToolCard reveals artifact open button')
      assert.match(domText(view.container), new RegExp(EN['verdict.support'] ?? 'Support'), 'hydrated ExpertToolCard reveals panelist verdict badge')
    })
    await clickButton(buttonsOf(view)[0])
    assert.deepEqual(openedDocs, [{ sid: 'sess-hydrate', rPath: '/ws/runs/case-late', rel: 'panel/verdicts/cfo.json' }])
  } finally {
    if (studioView) await studioView.unmount()
    await view.unmount()
    globalThis.fetch = origFetch
    resetStore()
  }
})

test('registerTypedToolViews and BizSimToolCard render all six host tools with fault-safe JSON parsing', async () => {
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const { BIZSIM_DEEP_TOOL_NAMES } = await import('../../packages/bizsim-pack/src/host/deep-tools.ts')
  createClient({
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
    TextShimmer: mockShimmer,
  })
  assert.deepEqual(BIZSIM_TYPED_TOOL_NAMES, [
    'bizsim_calc',
    'bizsim_methods',
    'bizsim_state',
    'bizsim_check',
    ...BIZSIM_DEEP_TOOL_NAMES,
  ])

  const slotsReg: Array<{ opts: Record<string, unknown>; comp: unknown }> = []
  const regCtx: ClientPluginContext = {
    effect: (cb) => { cb() },
    locale: { bind: () => k => k, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_n, cb) => cb(), register: (opts, comp) => { slotsReg.push({ opts, comp }); return () => {} } },
  }
  registerTypedToolViews(regCtx, { ns: 'bizsim', t: k => ZH[k] ?? k })
  assert.equal(slotsReg.length, 7)

  const methodsCardHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    locale: 'zh',
    toolName: 'bizsim_methods',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { action: 'list' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          action: 'list',
          methods: [{ id: 'what-if' }, { id: 'funnel-cohort' }],
          detail: null,
        }),
      }],
    },
  }))
  assert.match(methodsCardHtml, /引擎清单/)
  assert.match(methodsCardHtml, /程序已验算/)
  assert.match(methodsCardHtml, /2 套已注册引擎/)

  const methodsDescribeZhHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    locale: 'zh',
    toolName: 'bizsim_methods',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { action: 'describe', method: 'funnel-cohort' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          action: 'describe',
          methods: [],
          detail: {
            id: 'funnel-cohort',
            title_zh: '投流获客与复购留存',
            title_en: 'Paid Acquisition & Cohort Repurchase',
          },
        }),
      }],
    },
  }))
  assert.match(methodsDescribeZhHtml, /投流获客与复购留存/)
  assert.match(methodsDescribeZhHtml, /funnel-cohort/)
  assert.doesNotMatch(methodsDescribeZhHtml, /0 套已注册引擎/)

  const methodsDescribeEnHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => EN[k] ?? k,
    locale: 'en',
    toolName: 'bizsim_methods',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { action: 'describe', method: 'funnel-cohort' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          action: 'describe',
          methods: [],
          detail: {
            id: 'funnel-cohort',
            title_zh: '投流获客与复购留存',
            title_en: 'Paid Acquisition & Cohort Repurchase',
          },
        }),
      }],
    },
  }))
  assert.match(methodsDescribeEnHtml, /Paid Acquisition &amp; Cohort Repurchase/)
  assert.doesNotMatch(methodsDescribeEnHtml, /0 registered engines/)

  for (const deepTool of BIZSIM_DEEP_TOOL_NAMES) {
    assert.ok(ZH[`tool.typed.${deepTool}`], `zh missing tool.typed.${deepTool}`)
    assert.ok(EN[`tool.typed.${deepTool}`], `en missing tool.typed.${deepTool}`)
  }
  const caseCardHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_case',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { action: 'init', slug: 'case-cafe' },
      content: [{ type: 'text', text: JSON.stringify({ ok: true, action: 'init', data: { run_id: 'case-cafe' }, text: '' }) }],
    },
  }))
  assert.match(caseCardHtml, /案件管理/)
  assert.match(caseCardHtml, /新建案件/)
  assert.match(caseCardHtml, /case-cafe/)
  const caseListHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_case',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { action: 'list' },
      content: [{ type: 'text', text: JSON.stringify({ ok: true, action: 'list', data: [{ run_id: 'a' }, { run_id: 'b' }], text: '' }) }],
    },
  }))
  assert.match(caseListHtml, /2 个案件/)
  assert.doesNotMatch(caseListHtml, /测算输出/)
  const projectCardHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_project',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { action: 'brief_write' },
      content: [{ type: 'text', text: JSON.stringify({ ok: true, action: 'brief_write', data: {}, text: '' }) }],
    },
  }))
  assert.match(projectCardHtml, /内容编制/)
  assert.match(projectCardHtml, /写入决策简报/)
  assert.equal((projectCardHtml.match(/写入决策简报/g) ?? []).length, 1, 'project card must not duplicate action label in tag and detail')
  const transitionCardHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_transition',
    phase: 'start',
    block: {
      phase: 'start',
      args: { action: 'advance', to: 'reviewed' },
    },
  }))
  assert.match(transitionCardHtml, /流程推进/)
  assert.match(transitionCardHtml, /已评审/)
  const transitionErrHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_transition',
    phase: 'result',
    block: {
      kind: 'tool-result',
      isError: true,
      args: { action: 'advance', to: 'closed' },
      content: [{ type: 'text', text: 'BSIM_ERR: gate failed' }],
    },
  }))
  assert.match(transitionErrHtml, /BSIM_ERR: gate failed/)

  const calcText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { formula_ref: 'calc.runway.v1' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          mode: 'formula',
          method: 'what-if',
          method_version: 1,
          write: false,
          formula_result: { formula_ref: 'calc.runway.v1', value: 12.5, unit: 'months', decimals: 1 },
          outputs: [],
        }),
      }],
    },
  }))
  assert.match(calcText, /12\.5/)
  assert.match(calcText, /months/)
  assert.match(calcText, /calc\.runway\.v1: 12\.5 months/)

  const calcNegMounted = await mountReal(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { mode: 'formula', formula_ref: 'fc.first_order_net_profit.v1' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          mode: 'formula',
          formula_result: { formula_ref: 'fc.first_order_net_profit.v1', value: -18000, unit: 'CNY' },
        }),
      }],
    },
  }))
  try {
    const dangerPill = calcNegMounted.container.querySelector('.bsim-receipt-pill--danger')
    assert.ok(dangerPill, 'negative formula_result must render a danger receipt pill')
    assert.match(dangerPill.textContent ?? '', /-18000 CNY/)
  } finally {
    await calcNegMounted.unmount()
  }

  const calcExplainHtml = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { mode: 'explain', formula_ref: 'calc.runway.v1' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          mode: 'explain',
          explanation: 'Runway = cash / burn',
        }),
      }],
    },
  }))
  assert.doesNotMatch(calcExplainHtml, /程序已验算/, 'mode=explain must not display Program-verified badge')

  const calcOutputsText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { formula_ref: 'calc.margin.v1' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          mode: 'scenario',
          outputs: [{ key: 'base' }, { key: 'downside' }],
        }),
      }],
    },
  }))
  assert.match(calcOutputsText, /2 项测算输出/)

  const calcPreparingText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'preparing',
    block: { phase: 'preparing' },
  }))
  assert.match(calcPreparingText, new RegExp(ZH['tool.preparing'] ?? '准备参数'))

  const stateText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_state',
    phase: 'result',
    block: {
      kind: 'tool-result',
      content: [{
        type: 'text',
        text: JSON.stringify({
          run_id: 'case-1',
          phase: 'reviewed',
          status: 'human_review_needed',
          simulation: { method: 'multi-period-cashflow', method_version: 1, label: 'Cashflow' },
        }),
      }],
    },
  }))
  assert.match(stateText, /已评审|已会审|reviewed/)

  const checkPassText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_check',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { gate: 'basis' },
      content: [{
        type: 'text',
        text: JSON.stringify({ gate: 'basis', ok: true, errors: [] }),
      }],
    },
  }))
  assert.match(checkPassText, /通过/)

  const checkFailText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_check',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { gate: 'brief' },
      content: [{
        type: 'text',
        text: JSON.stringify({ gate: 'brief', ok: false, errors: ['e1', 'e2'] }),
      }],
    },
  }))
  assert.match(checkFailText, /未通过/)
  assert.match(checkFailText, /2 项未满足/)

  const malformedNonErrText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_state',
    phase: 'result',
    block: {
      kind: 'tool-result',
      isError: false,
      content: [{ type: 'text', text: '{truncated' }],
    },
  }))
  assert.match(malformedNonErrText, /结果格式异常/)

  const plainErrText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_state',
    phase: 'result',
    block: {
      kind: 'tool-result',
      isError: true,
      content: [{ type: 'text', text: 'BSIM_ERR: state missing' }],
    },
  }))
  assert.match(plainErrText, /BSIM_ERR: state missing/)
  assert.doesNotMatch(plainErrText, /结果格式异常/)

  const checkErrText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_check',
    phase: 'result',
    block: {
      kind: 'tool-result',
      isError: true,
      args: { gate: 'brief' },
      content: [{ type: 'text', text: '{not-valid-json' }],
    },
  }))
  assert.match(checkErrText, new RegExp(ZH['tool.status.error'] ?? '异常'))
  assert.match(checkErrText, /结果格式异常/)
})

test('BizSimToolCard shows top 2 calc outputs and humanized hints[] for bizsim_check failures', async () => {
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  createClient({
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
    TextShimmer: mockShimmer,
  })
  const calcCaseText = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: {},
      content: [{
        type: 'text',
        text: JSON.stringify({
          mode: 'case',
          method: 'what-if',
          outputs: [
            { metric_id: 'payback_months', formula_ref: 'calc.payback', value: 18.97, unit: 'months' },
            { metric_id: 'breakeven_units', formula_ref: 'calc.breakeven', value: 151, unit: 'units/day' },
            { metric_id: 'monthly_profit', formula_ref: 'calc.profit', value: 44808, unit: 'CNY' },
          ],
        }),
      }],
    },
  }))
  assert.match(calcCaseText, /18\.97\s*months/)
  assert.match(calcCaseText, /151\s*units\/day/)
  assert.match(calcCaseText, /程序已验算/)
  assert.doesNotMatch(calcCaseText, /44808/, 'only top 2 recalculated values should appear')

  // Interactive calc receipt CTAs call real openBrief and openDocument handlers (never openView)
  let briefOpens = 0
  const docOpens: Array<[string, string, string]> = []
  const receiptMounted = await mountReal(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'result',
    sessionId: 'sess-receipt-1',
    runPath: '/ws/runs/case-receipt',
    openBrief: () => { briefOpens += 1 },
    openDocument: (sid, rPath, rel) => { docOpens.push([sid, rPath, rel]); return true },
    block: {
      kind: 'tool-result',
      args: {},
      content: [{
        type: 'text',
        text: JSON.stringify({
          method: 'funnel-cohort',
          strategies: [{ id: 'base', summary: { first_order_net_profit: -36000, first_order_net_roas: 1.41 } }],
        }),
      }],
    },
  }))
  try {
    assert.ok(receiptMounted.container.querySelector('[data-calc-receipt="verified"]'))
    assert.ok(receiptMounted.container.querySelector('.bsim-receipt-pill--danger'))
    assert.ok(receiptMounted.container.querySelector('.bsim-receipt-pill--ok'))
    const buttons = [...receiptMounted.container.querySelectorAll<HTMLButtonElement>('button')]
    const briefBtn = buttons.find(b => (b.textContent ?? '').includes('打开决策简报'))
    const scBtn = buttons.find(b => (b.textContent ?? '').includes('查看情景表'))
    assert.ok(briefBtn && scBtn, 'calc receipt must render both Brief and Scenarios CTAs')
    await act(async () => { briefBtn.click(); scBtn.click() })
    assert.equal(briefOpens, 1)
    assert.deepEqual(docOpens, [['sess-receipt-1', '/ws/runs/case-receipt', 'scenarios/SCENARIOS.md']])
  } finally {
    await receiptMounted.unmount()
  }

  const checkHintsZh = renderHtml(createElement(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_check',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { gate: 'all' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          gate: 'all',
          ok: false,
          errors: ['raw error 1', 'raw error 2', 'raw error 3'],
          hints: [
            { file: 'assessment/DECISION.json', section_or_key: 'call / crux', command: './bin/bsim brief <run>' },
            { file: 'basis/basis.json', section_or_key: 'items[]', command: './bin/bsim basis <run>' },
            { file: 'basis/BASIS.md', section_or_key: '## Basis Items', command: './bin/bsim basis <run>' },
          ],
        }),
      }],
    },
  }))
  assert.match(checkHintsZh, /评估结论/)
  assert.match(checkHintsZh, /依据数据/)
  assert.doesNotMatch(checkHintsZh, /3 项未满足/, 'humanized hints replace bare error count')
  assert.doesNotMatch(checkHintsZh, /\.\/bin\/bsim/, 'raw CLI command must stay out of summary line')

  const checkHintsEn = renderHtml(createElement(BizSimToolCard, {
    t: k => EN[k] ?? k,
    toolName: 'bizsim_check',
    phase: 'result',
    block: {
      kind: 'tool-result',
      args: { gate: 'panel' },
      content: [{
        type: 'text',
        text: JSON.stringify({
          gate: 'panel',
          ok: false,
          errors: ['verdict missing'],
          hints: [{ file: 'panel/verdicts/<lens>.json', section_or_key: 'verdict' }],
        }),
      }],
    },
  }))
  assert.match(checkHintsEn, /Expert panel/)
})

test('ExpertToolCard displays passive-cache critic and validator summaries and keeps stable streaming skeleton', async () => {
  const { load: loadProjection } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  resetStore()
  const origFetch = globalThis.fetch
  createClient({
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  globalThis.fetch = async () => jsonRes({
    run: { id: 'case-cv', path: '/ws/runs/case-cv' },
    readiness: { state: 'ready' },
    reliability: {
      validation: {
        state: 'pass',
        verdict: 'pass',
        iteration: 'iter-1',
        lane: 'a',
        hooks_passed: 3,
        hooks_total: 4,
        findings_by_severity: { critical: 0, major: 1, minor: 2 },
      },
    },
    brief: {
      against: {
        red_team: [{ failure_mode: 'Repeat rate falls below 25% post-promo', kill_criterion: 'Pause rollout' }],
        dissent: [{ lens: 'cfo', claim: 'Cash buffer too thin' }],
      },
    },
  })
  let streamingView: MountedReal | null = null
  let validatorView: MountedReal | null = null
  let criticView: MountedReal | null = null
  try {
    // 1. Streaming phase reserves a stable skeleton summary line (zero flicker).
    streamingView = await mountReal(createElement(ExpertToolCard, {
      t: k => ZH[k] ?? k,
      toolName: 'validator',
      phase: 'start',
      sessionId: 'sess-cv',
      cwd: '/ws',
      block: { phase: 'start', args: { description: 'Run independent checks' } },
    }))
    assert.equal(
      streamingView.container.querySelectorAll('.bsim-expert-skeleton').length,
      1,
      'streaming ExpertToolCard renders stable skeleton placeholder',
    )

    // 2. Hydrate passive store cache once; no extra fetch from cards.
    await act(async () => {
      loadProjection('session:sess-cv')
    })

    validatorView = await mountReal(createElement(ExpertToolCard, {
      t: k => ZH[k] ?? k,
      toolName: 'validator',
      phase: 'result',
      sessionId: 'sess-cv',
      cwd: '/ws',
      block: { kind: 'tool-result', isError: false, call: { argsRaw: JSON.stringify({ description: 'Check evidence' }) }, content: [] },
    }))
    await vi.waitFor(() => {
      assert.ok(validatorView)
      const valTxt = domText(validatorView.container)
      assert.match(valTxt, /3\/4/)
      assert.match(valTxt, /重要 1/)
      assert.match(valTxt, /轻微 2/)
    })

    criticView = await mountReal(createElement(ExpertToolCard, {
      t: k => ZH[k] ?? k,
      toolName: 'critic',
      phase: 'result',
      sessionId: 'sess-cv',
      cwd: '/ws',
      block: { kind: 'tool-result', isError: false, call: { argsRaw: JSON.stringify({ description: 'Red team review' }) }, content: [] },
    }))
    const critTxt = domText(criticView.container)
    assert.match(critTxt, /Repeat rate falls below 25%/)
    assert.match(critTxt, /1/)
  } finally {
    if (criticView) await criticView.unmount()
    if (validatorView) await validatorView.unmount()
    if (streamingView) await streamingView.unmount()
    globalThis.fetch = origFetch
    resetStore()
  }
})
