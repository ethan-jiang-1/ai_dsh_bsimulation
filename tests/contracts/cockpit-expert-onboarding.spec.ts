import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createElement, type ReactNode } from 'react'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'
import { setDshPrimitives, type DshPrimitivesMap } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { entry as storeEntry, resetStore, store } from '../../packages/bizsim-pack/src/client/contract/store.ts'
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
import { childrenOf, guardCordisCtx, hooksRuntime, normalizeTree, withInertHooks } from '../helpers/client-hooks.ts'
import { textOf as sharedTextOf, type TestProps } from '../helpers/client-bundle.ts'
import { at } from '../helpers/paths.ts'

const dshConvReal = fs.realpathSync(at('node_modules/@deepseek-ai/dsh-client-ui-conversation'))
const partialJsonMod: unknown = await import(
  pathToFileURL(path.resolve(dshConvReal, '../../util/values/src/partial-json.ts')).href,
)
const { PartialArguments } = partialJsonMod as { PartialArguments: typeof PartialArgumentsClass }

const flush = () => new Promise<void>(resolve => setImmediate(resolve))

interface RawNode {
  type?: unknown
  tag?: string
  props?: TestProps
  kids?: unknown[]
}
type RenderedValue = RawNode | string | number | boolean | null | undefined | RenderedValue[]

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
const textOf = (node: unknown): string => sharedTextOf(node, { separator: ' ', props: true })
const createClient = (_reactImpl: unknown, primitives: DshPrimitivesMap | null) => {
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
    'aria-label': props['aria-label'],
    'aria-expanded': props['aria-expanded'],
    onClick: props.onClick,
  },
  props.children,
)
const mockTag = (props: TagMockProps) => createElement('span', { className: 'mock-tag', 'data-tone': props.tone }, props.children)
const mockStateDot = (props: StateDotMockProps) => createElement('span', { className: 'mock-dot', 'data-state': props.state })
const mockShimmer = (props: ShimmerMockProps) =>
  createElement('span', { className: 'mock-shimmer', 'data-active': props.active }, props.children)

function isComponentFn(value: unknown): value is (props?: Record<string, unknown>) => unknown {
  return typeof value === 'function'
}

function isRawNode(value: unknown): value is RawNode {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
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

function renderFull(el: unknown): RenderedValue {
  if (el === null || el === undefined || typeof el !== 'object') {
    if (typeof el === 'string' || typeof el === 'number' || typeof el === 'boolean') return el
    return null
  }
  if (Array.isArray(el)) return el.map(renderFull)
  const raw = normalizeTree(el)
  if (typeof raw.type === 'function') {
    const fn = raw.type
    const kids = childrenOf(raw)
    const nextProps = kids.length
      ? { ...raw.props, children: kids.length === 1 ? kids[0] : kids }
      : raw.props
    return renderFull(withInertHooks(() => fn(nextProps)))
  }
  const kids: RenderedValue[] = childrenOf(raw).map(renderFull)
  return { ...raw, props: { ...raw.props, children: kids }, kids }
}

function findAll(node: unknown, predicate: (node: RawNode) => boolean, out: RawNode[] = []): RawNode[] {
  if (!isRawNode(node)) {
    if (Array.isArray(node)) {
      for (const child of node) findAll(child, predicate, out)
    }
    return out
  }
  if (predicate(node)) out.push(node)
  for (const child of childrenOf(node)) findAll(child, predicate, out)
  return out
}

test('registration wires expert toolviews, quickstart dock, and case doc actions cleanly without touching sidebar.toggle.badge', () => {
  const registered: RegisteredSlot[] = []
  const disposers: Array<() => void> = []
  const runtime = hooksRuntime()
  const plugin = createClient(runtime.React, null)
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
  assert.deepEqual(toolKeys, ['analyst', 'bizsim_calc', 'bizsim_check', 'bizsim_state', 'critic', 'panelist', 'validator'])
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
  const runtime = hooksRuntime()
  const plugin = createClient(runtime.React, { Button: mockButton })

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
  const el1 = normalizeTree(qsSlot.comp({
    sessionId: 's-guarded',
    session: { id: 's-guarded', blank: true, projectionValues: {} },
    input: { draft: '' },
    inputActions,
  }))
  assert.ok(isComponentFn(el1.type))
  const el1Type = el1.type
  assert.doesNotThrow(() => renderFull(runtime.render(el1Type, el1.props)))
  await flush()
  const el2 = normalizeTree(qsSlot.comp({
    sessionId: 's-guarded',
    session: { id: 's-guarded', blank: true, projectionValues: {} },
    input: { draft: '' },
    inputActions,
  }))
  assert.ok(isComponentFn(el2.type))
  const rendered = renderFull(runtime.render(el2.type, el2.props))
  assert.equal(findAll(rendered, n => n.type === 'button').length, 4, 'QuickstartDock renders dismiss + 3 UX v7 cards once host default Lead resolves')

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
  const elMin = normalizeTree(qsMin.comp({
    sessionId: 's-min',
    session: { id: 's-min', blank: true, projectionValues: {} },
    input: { draft: '' },
    inputActions,
  }))
  assert.ok(isComponentFn(elMin.type))
  assert.equal(renderFull(runtime.render(elMin.type, elMin.props)), null)
  for (const cleanup of disposers) cleanup()
  resetQuickstartState()
  resetStore()
})

test('ExpertToolCard safely handles preparing/start/result, malformed argsRaw, child navigation, and cached panelist verdicts', () => {
  const runtime = hooksRuntime()
  createClient(runtime.React, {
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
  const prepTree = withInertHooks(() => renderFull(ExpertToolCard({ t, toolName: 'analyst', phase: 'preparing', block: prepBlock })))
  assert.match(textOf(prepTree), /tool\.role\.analyst/)

  const startBlock = {
    phase: 'start',
    callId: 'c1',
    name: 'critic',
    time: 1000,
    argsRaw: JSON.stringify({ description: 'Stress-test churn', prompt: 'Inspect basis/BASIS.md and write panel/verdicts/critic.json' }),
  }
  const startTree = withInertHooks(() => renderFull(ExpertToolCard({
    t,
    toolName: 'critic',
    phase: 'start',
    block: startBlock,
    openFile: () => {},
  })))
  assert.match(textOf(startTree), /Stress-test churn/)
  assert.ok(findAll(startTree, n => n.props?.className === 'mock-shimmer' && n.props['data-active'] === true).length >= 1)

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
  const resTree = withInertHooks(() => renderFull(ExpertToolCard({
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
  })))
  const txt = textOf(resTree)
  assert.match(txt, /CFO panel verdict/)
  assert.match(txt, /verdict\.conditional/)
  assert.doesNotMatch(txt, /started subagent child-42/)
  const buttons = findAll(resTree, n => n.type === 'button')
  assert.equal(buttons.length, 2)
  for (const btn of buttons) btn.props?.onClick?.()
  assert.equal(openedResources.length, 1)
  assert.match(openedResources[0]?.addr ?? '', /^dsh-resource:\/\/subagentchat\/session\/child-42\?/)
  assert.equal(openedFiles[0], 'panel/verdicts/cfo.json')

  const errBlock = { kind: 'tool_result', callId: 'c3', isError: true, call: { name: 'validator', argsRaw: '{bad' }, content: [{ type: 'text', text: 'boom' }] }
  const errTree = withInertHooks(() => renderFull(ExpertToolCard({
    t,
    toolName: 'validator',
    phase: 'result',
    block: errBlock,
  })))
  assert.ok(findAll(errTree, n => n.props?.className === 'mock-dot' && n.props['data-state'] === 'error').length === 1)
})

test('ExpertToolCard resolves DSH 0.2.2 short-name receipts and block.meta.name via subagentCatalog to real child UUIDs', () => {
  const runtime = hooksRuntime()
  createClient(runtime.React, {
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
  const namedTree = withInertHooks(() => renderFull(ExpertToolCard({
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
  })))
  assert.ok(
    findAll(namedTree, n => n.props?.className === 'mock-dot' && n.props['data-state'] === 'ongoing').length === 1,
    'short-name receipt must resolve real UUID status (ongoing dot)',
  )
  assert.ok(
    findAll(namedTree, n => n.props?.className === 'mock-shimmer' && n.props['data-active'] === true).length === 1,
    'short-name receipt must resolve real UUID status (active shimmer)',
  )
  const btns1 = findAll(namedTree, n => n.type === 'button')
  assert.equal(btns1.length, 1)
  btns1[0]?.props?.onClick?.()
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
  const metaTree = withInertHooks(() => renderFull(ExpertToolCard({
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
  })))
  const btns2 = findAll(metaTree, n => n.type === 'button')
  assert.equal(btns2.length, 1)
  btns2[0]?.props?.onClick?.()
  assert.equal(opened.length, 2)
  assert.match(opened[1]?.addr ?? '', /^dsh-resource:\/\/subagentchat\/session\/sess-uuid-critic-2\?.*mode=one-shot/)
})

test('QuickstartDock enforces 4-guard isolation (Lead/default Lead, blank, no case, empty draft) and guides via placeholder without prefilling draft', async () => {
  resetQuickstartState()
  resetStore()
  const runtime = hooksRuntime()
  createClient(runtime.React, { Button: mockButton })

  const drafts: string[] = []
  let submits = 0
  const inputActions = {
    setDraft: (value: string) => { drafts.push(value) },
    submit: () => { submits += 1 },
  }

  // Explicit non-Lead -> silent null
  const ptcTree = runtime.render(QuickstartDock, {
    t,
    sessionId: 's-ptc',
    session: { id: 's-ptc', blank: true, projectionValues: { agentPreset: 'ptc' } },
    input: { draft: '' },
    inputActions,
  })
  assert.equal(ptcTree, null)

  // Explicit Lead + blank + empty draft -> renders dismiss + 2 actions (idea toggle, sample) when optional callbacks omitted
  const leadTree = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-lead',
    session: { id: 's-lead', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: '' },
    inputActions,
  }))
  const btns = findAll(leadTree, n => n.type === 'button')
  assert.equal(btns.length, 3) // dismiss + idea toggle + sample
  btns[1]?.props?.onClick?.()
  assert.equal(drafts.length, 0, 'idea card must not prefill draft via setDraft')
  assert.equal(submits, 0)
  const ideaActiveTree = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-lead',
    session: { id: 's-lead', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: '' },
    inputActions,
  }))
  assert.match(textOf(ideaActiveTree), /intake\.cue\.ideaOnly/)
  assert.equal(findAll(ideaActiveTree, n => n.type === 'button')[1]?.props?.['aria-pressed'], true)

  // Dismiss hides dock for this session
  btns[0]?.props?.onClick?.()
  const dismissedTree = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-lead',
    session: { id: 's-lead', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: '' },
    inputActions,
  }))
  assert.equal(dismissedTree, null)

  // Non-empty draft -> shows calm idea-only cue (zero action buttons, zero auto-submit)
  const nonEmptyTree = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-lead-2',
    session: { id: 's-lead-2', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: 'existing draft' },
    inputActions,
  }))
  assert.match(textOf(nonEmptyTree), /intake\.cue\.ideaOnly/)
  assert.equal(findAll(nonEmptyTree, n => n.type === 'button').length, 0)

  // Undefined agentPreset resolves via host remote.agentPresets.list() when default is 'lead'
  const remoteLead = {
    agentPresets: { list: async () => ({ ok: true, value: { presets: [{ id: 'lead', isDefault: true }] } }) },
  }
  const tree1 = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-default',
    session: { id: 's-default', blank: true, projectionValues: {} },
    input: { draft: '' },
    remote: remoteLead,
    inputActions,
  }))
  assert.equal(tree1, null) // wait until async host default resolves
  await flush()
  const tree2 = renderFull(runtime.render(QuickstartDock, {
    t,
    sessionId: 's-default',
    session: { id: 's-default', blank: true, projectionValues: {} },
    input: { draft: '' },
    remote: remoteLead,
    inputActions,
  }))
  assert.equal(findAll(tree2, n => n.type === 'button').length, 3)

  // DSH SessionSnapshot shape (`session: { sessionId, blank: true }` without `projectionValues`)
  // resolves `agentPreset` from `useSessions` or `setOptionalRemote` fallback.
  const snapRt = hooksRuntime()
  createClient(snapRt.React, { Button: mockButton })
  setOptionalRemote(remoteLead)
  await flush()
  const snapTree = renderFull(snapRt.render(QuickstartDock, {
    t,
    sessionId: 's-snap',
    session: { sessionId: 's-snap', blank: true },
    useSessions: sel => sel({ byId: { 's-snap': { cwd: '/ws/empty', blank: true, projectionValues: {} } } }),
    input: { draft: '' },
    inputActions,
  }))
  assert.equal(findAll(snapTree, n => n.type === 'button').length, 3)
  snapRt.dispose()
  runtime.dispose()

  // Active bound case -> silent null
  const boundRt = hooksRuntime()
  createClient(boundRt.React, { Button: mockButton })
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
  const boundProps = {
    t,
    sessionId: 's-bound',
    session: { id: 's-bound', blank: true, projectionValues: { agentPreset: 'lead' } },
    input: { draft: '' },
    inputActions,
  }
  boundRt.render(QuickstartDock, boundProps)
  const boundTree = renderFull(boundRt.render(QuickstartDock, boundProps))
  assert.equal(boundTree, null)
  resetStore()
  resetQuickstartState()
})

test('CaseDocActions scopes strictly to case paths, opens Brief tab, and copies FINAL one-pager', async () => {
  const runtime = hooksRuntime()
  const copied: string[] = []
  createClient(runtime.React, {
    Button: mockButton,
    writeClipboard: async (value: string) => { copied.push(value); return true },
  })

  assert.equal(matchCaseDocPath('/tmp/readme.md'), null)
  assert.ok(matchCaseDocPath('/ws/runs/case-alpha/deliverables/FINAL.md'))

  assert.equal(withInertHooks(() => CaseDocActions({ t, absolutePath: '/tmp/readme.md' })), null)

  const openedTabs: Array<{ kind: string; opts?: { params?: { section?: string | undefined } | undefined } | undefined }> = []
  const basisTree = renderFull(runtime.render(() => CaseDocActions({
    t,
    absolutePath: '/ws/runs/case-alpha/basis/BASIS.md',
    sidebarRight: { openTab: (kind, opts) => { openedTabs.push({ kind, opts }) } },
  })))
  const basisBtns = findAll(basisTree, n => n.type === 'button')
  assert.equal(basisBtns.length, 1)
  basisBtns[0]?.props?.onClick?.()
  assert.equal(openedTabs[0]?.opts?.params?.section, 'brief')

  const origFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    assert.match(urlText(url), /^bizsim\/final\?run=/)
    return new Response(JSON.stringify({ content: '# Decision Final One Pager\nGo with pilot.' }), { status: 200 })
  }
  try {
    const finalTree = renderFull(runtime.render(() => CaseDocActions({
      t,
      absolutePath: '/ws/runs/case-alpha/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    })))
    const finalBtns = findAll(finalTree, n => n.type === 'button')
    assert.equal(finalBtns.length, 3, 'expanded bar renders backToBrief, primary copy, and more-options trigger')
    await finalBtns[1]?.props?.onClick?.()
    await flush()
    await flush()
    assert.equal(copied.length, 1)
    assert.match(copied[0] ?? '', /^# Decision Final One Pager\nGo with pilot\./)
    assert.match(copied[0] ?? '', /核验说明|Verification summary/)
  } finally {
    globalThis.fetch = origFetch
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
  const hlTree = briefDocument({ t, p: mkProj('review_route'), cwd: '/ws', sessionId: null })
  const h2Tree = briefDocument({ t, p: mkProj('candidate_disposition'), cwd: '/ws', sessionId: null })
  const plainTree = briefDocument({ t, p: mkProj(null), cwd: '/ws', sessionId: null })
  assert.equal(findAll(hlTree, n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-section--highlight')).length >= 1, true)
  assert.equal(findAll(h2Tree, n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-section--highlight')).length >= 1, true)
  assert.equal(findAll(plainTree, n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-section--highlight')).length, 0)

  assert.match(SURFACE_CSS, /\.bsim-view--wide\s*\{[^}]*padding-bottom:\s*1\d\dpx/)
  assert.ok(WHAT_IF_FORMULAS['calc.runway.v1'])
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: '   ', monthly_burn: 100 }), null)

  createClient(null, null)
  const barTree = renderFull(EvidenceCoverageBar({
    t,
    evidence: { total: 6, usable: 3, conditional: 1, missing: 1, conflicting: 0 },
  }))
  assert.doesNotMatch(textOf(barTree), /studio\.covConflicting 1/)
})

test('CaseDocActions cachedBriefText scopes fallback strictly to runRoot and refuses cross-case copy', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const copied: string[] = []
  createClient(runtime.React, {
    Button: mockButton,
    writeClipboard: async (value: string) => { copied.push(value); return true },
  })
  storeEntry('session:case-a').data = {
    run: { id: 'case-A', path: '/ws/runs/case-A' },
    brief: { call: { recommendation: 'no_go', confidence_reason: 'CONFIDENTIAL CASE A REASON' } },
  }
  const origFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('', { status: 404 })
  try {
    const propsB = {
      t,
      absolutePath: '/ws/runs/case-B/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }
    const treeB1 = renderFull(runtime.render(CaseDocActions, propsB))
    const btnsB1 = findAll(treeB1, n => n.type === 'button')
    assert.equal(btnsB1.length, 3)
    await btnsB1[1]?.props?.onClick?.()
    await flush()
    await flush()
    const treeB2 = renderFull(runtime.render(CaseDocActions, propsB))
    assert.deepEqual(copied, [], 'must never copy case-A cached brief when case-B /bizsim/final fails')
    assert.doesNotMatch(textOf(treeB2), /docActions\.copied/, 'button must not report Copied when no case-B brief exists')
    assert.match(textOf(treeB2), /docActions\.emptyFinal/, 'button reports emptyFinal when case-B has no cached or fetched brief')

    storeEntry('session:case-b').data = {
      run: { id: 'case-B', path: '/ws/runs/case-B/' },
      brief: { call: { recommendation: 'go', confidence_reason: 'CASE B OWN SUMMARY' } },
    }
    const btnsB2 = findAll(treeB2, n => n.type === 'button')
    await btnsB2[1]?.props?.onClick?.()
    await flush()
    await flush()
    const treeB3 = renderFull(runtime.render(CaseDocActions, propsB))
    assert.equal(copied.length, 1, 'matching runRoot cached brief still works as case-scoped fallback')
    assert.match(copied[0] ?? '', /CASE B OWN SUMMARY/)
    assert.match(copied[0] ?? '', /核验说明|Verification summary/)
    assert.doesNotMatch(copied[0] ?? '', /<!--|-->/)
    assert.match(textOf(treeB3), /docActions\.copied/)
  } finally {
    globalThis.fetch = origFetch
    runtime.dispose()
    resetStore()
  }
})

// BUG-459 regression
test('CaseDocActions matches adopted and imported non-case run directories while ignoring _inbox and hidden dirs', () => {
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

  const runtime = hooksRuntime()
  try {
    createClient(runtime.React, { Button: mockButton })
    const tree = renderFull(runtime.render(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/legacy-alpha/basis/BASIS.md',
      sidebarRight: { openTab: () => {} },
    }))
    assert.ok(tree && findAll(tree, n => n.type === 'button').length === 1)
  } finally {
    runtime.dispose()
  }
})

// BUG-435 regression
test('ExpertToolCard uses valid DSH ui-primitives icons across all four roles', () => {
  const iconsSourcePath = path.resolve(process.cwd(), 'vendor/dsh/packages/client/ui-primitives/src/client/icons/index.tsx')
  const iconsSource = fs.readFileSync(iconsSourcePath, 'utf8')
  const exportedIcons = new Set(
    Array.from(iconsSource.matchAll(/export const (Icon[A-Za-z0-9]+)\b/g), m => m[1])
      .filter((name): name is string => typeof name === 'string'),
  )
  assert.ok(exportedIcons.size > 20, 'vendor DSH ui-primitives icon index must parse real exported icons')

  const runtime = hooksRuntime()
  try {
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
    createClient(runtime.React, mockPrimitives)

    for (const role of EXPERT_TOOL_NAMES) {
      const tree = renderFull(runtime.render(ExpertToolCard, {
        t,
        toolName: role,
        block: { call: { args: { description: `Run ${role}` } }, kind: 'text', time: 1200 },
      }))
      const iconSvgs = findAll(tree, n => n.type === 'svg' && typeof n.props?.['data-dsh-icon'] === 'string')
      assert.equal(iconSvgs.length, 1, `ExpertToolCard role=${role} must render a valid exported DSH ui-primitives icon`)
      const iconAttr = iconSvgs[0]?.props?.['data-dsh-icon']
      assert.ok(typeof iconAttr === 'string')
      assert.equal(exportedIcons.has(iconAttr), true)
    }
  } finally {
    runtime.dispose()
  }
})

test('ExpertToolCard resolves open artifact against cached runPath on workspace cwd', () => {
  resetStore()
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  try {
    assert.equal(extractArtifactPath('Inspect runs/case-rich/basis/BASIS.md'), 'basis/BASIS.md')

    storeEntry('session:sess-cached-run').data = { run: { path: '/ws/runs/case-cached' } }
    const openedDocs: Array<{ sid: string; rPath: string; rel: string }> = []
    const cachedTree = withInertHooks(() => renderFull(ExpertToolCard({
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
    })))
    const docButtons = findAll(cachedTree, n => n.type === 'button')
    assert.equal(docButtons.length, 2)
    docButtons[1]?.props?.onClick?.()
    assert.deepEqual(openedDocs, [{ sid: 'sess-cached-run', rPath: '/ws/runs/case-cached', rel: 'basis/BASIS.md' }])

    const openedFallback: string[] = []
    const fallbackTree = withInertHooks(() => renderFull(ExpertToolCard({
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
    })))
    findAll(fallbackTree, n => n.type === 'button')[0]?.props?.onClick?.()
    assert.deepEqual(openedFallback, ['/ws/runs/case-cached/panel/verdicts/cfo.json'])
  } finally {
    resetStore()
    runtime.dispose()
  }
})

test('ExpertToolCard reads PartialArguments text fields during start phase without falling back to preparing', () => {
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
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

    const tree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'start',
      block: startCall,
      openFile: () => {},
    }))
    const txt = textOf(tree)
    assert.match(txt, /Verify cash runway/)
    assert.match(txt, /tool\.artifact\.basis/)
    assert.match(txt, /basis\/BASIS\.md/)
    assert.doesNotMatch(txt, /tool\.preparing/)

    // Boundary: streaming partial JSON (not yet closed) still exposes streamed description string
    const streaming = new PartialArguments()
    streaming.append('{"description":"Streaming check"')
    const streamBlock = { phase: 'start', callId: 'c-stream', name: 'analyst', args: streaming, argsRaw: '{"description":"Streaming check"' }
    const streamingTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'start',
      block: streamBlock,
    }))
    assert.match(textOf(streamingTree), /Streaming check/)
  } finally {
    runtime.dispose()
  }
})

test('ExpertToolCard reads useSessionStatus running true for unopened background subagent even when sessions summary running is false', () => {
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  try {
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
    const runningTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-parent',
      block: bgBlock,
      useSessions: sel => sel({ byId: { 'sub-bg-1': { id: 'sub-bg-1', running: false } } }),
      useSessionStatus: sel => sel(statuses),
    }))
    assert.match(textOf(runningTree), /tool\.status\.running/)
    assert.doesNotMatch(textOf(runningTree), /tool\.status\.done/)
    assert.equal(findAll(runningTree, n => n.props?.className === 'mock-dot' && n.props['data-state'] === 'ongoing').length, 1)
    assert.equal(findAll(runningTree, n => n.props?.className === 'mock-shimmer' && n.props['data-active'] === true).length, 1)

    // Boundary: when useSessionStatus says running: false, card transitions to done
    const finishedStatuses = new Map([['sub-bg-1', { running: false }]])
    const doneTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-parent',
      block: bgBlock,
      useSessions: sel => sel({ byId: { 'sub-bg-1': { id: 'sub-bg-1', running: false } } }),
      useSessionStatus: sel => sel(finishedStatuses),
    }))
    assert.match(textOf(doneTree), /tool\.status\.done/)
    assert.equal(findAll(doneTree, n => n.props?.className === 'mock-dot' && n.props['data-state'] === 'done').length, 1)
  } finally {
    runtime.dispose()
  }
})

test('ExpertToolCard renders elapsed duration from real ToolResultNode callTime', () => {
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  try {
    const timeBlock = {
      kind: 'tool-result',
      callId: 'c-time',
      isError: false,
      time: 1700000012500,
      callTime: 1700000000000,
      call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Timing check' }) },
      content: [{ type: 'text', text: 'started subagent child-time' }],
    }
    const tree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: timeBlock,
    }))
    assert.match(textOf(tree), /tool\.elapsed 13s/)

    // Boundary: null callTime or inverted timestamps do not render NaN or negative numbers
    const nullTimeBlock: ToolCallBlockLike = {
      kind: 'tool-result',
      isError: false,
      time: 1000,
      call: { argsRaw: JSON.stringify({ description: 'Null timing' }) },
      content: [],
    }
    Reflect.set(nullTimeBlock, 'callTime', null)
    const nullTimeTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: nullTimeBlock,
    }))
    assert.doesNotMatch(textOf(nullTimeTree), /tool\.elapsed/)
  } finally {
    runtime.dispose()
  }
})

test('ExpertToolCard attributes panelist verdict by artifact path and word boundary, uses continuable subagent mode, and omits preparing on truncated call null results', () => {
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    TextShimmer: mockShimmer,
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
  })
  try {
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
    const cfoTree = renderFull(runtime.render(ExpertToolCard, {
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
    const cfoTxt = textOf(cfoTree)
    assert.match(cfoTxt, /verdict\.support/)
    assert.doesNotMatch(cfoTxt, /verdict\.oppose/)
    const subBtn = findAll(cfoTree, n => n.type === 'button')[0]
    assert.ok(subBtn?.props?.onClick)
    subBtn.props.onClick()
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
    const truncErrTree = renderFull(runtime.render(ExpertToolCard, {
      t,
      toolName: 'analyst',
      phase: 'result',
      block: truncErrBlock,
    }))
    assert.match(textOf(truncErrTree), /tool\.status\.error/)
    assert.doesNotMatch(textOf(truncErrTree), /tool\.preparing/)
  } finally {
    runtime.dispose()
  }
})

test('BUG-566: CaseDocActions refuses 400 symlink or 500 error as copyFailed without copying stub and anchors matchCaseDocPath to innermost runs segment', async () => {
  resetStore()
  assert.deepEqual(matchCaseDocPath('<home>/runs/proj-a/runs/case-rich/deliverables/FINAL.md'), {
    runRoot: '<home>/runs/proj-a/runs/case-rich',
    isFinal: true,
  })
  const runtime = hooksRuntime()
  const copied: string[] = []
  createClient(runtime.React, {
    Button: mockButton,
    writeClipboard: async (value: string) => { copied.push(value); return true },
  })
  storeEntry('session:case-sym').data = {
    run: { id: 'case-symlink', path: '/ws/runs/case-symlink' },
    brief: { call: { recommendation: 'conditional_go', confidence_reason: 'SHOULD NOT BE COPIED AS FINAL' } },
  }
  const origFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(
    JSON.stringify({ error: 'symlink FINAL refused', code: 'symlink-final' }),
    { status: 400 },
  )
  try {
    const props = {
      t,
      absolutePath: '/ws/runs/case-symlink/deliverables/FINAL.md',
      sidebarRight: { openTab: () => {} },
    }
    const tree1 = renderFull(runtime.render(CaseDocActions, props))
    const btns = findAll(tree1, n => n.type === 'button')
    assert.equal(btns.length, 3)
    await btns[1]?.props?.onClick?.()
    await flush()
    await flush()
    const tree2 = renderFull(runtime.render(CaseDocActions, props))
    assert.deepEqual(copied, [], 'HTTP 400 symlink-final must never copy cached 3-line stub')
    assert.doesNotMatch(textOf(tree2), /docActions\.copied/)
    assert.match(textOf(tree2), /docActions\.copyFailed/)

    // HTTP 500 server error must also report copyFailed without copying stub
    globalThis.fetch = async () => new Response('{"error":"boom"}', { status: 500 })
    await btns[1]?.props?.onClick?.()
    await flush()
    await flush()
    const tree3 = renderFull(runtime.render(CaseDocActions, props))
    assert.deepEqual(copied, [], 'HTTP 500 must not copy cached stub')
    assert.match(textOf(tree3), /docActions\.copyFailed/)
  } finally {
    globalThis.fetch = origFetch
    runtime.dispose()
    resetStore()
  }
})

test('BUG-570: openCockpitTab focuses existing BizSim pane before openTab across split panes and CockpitHub assigns unique ARIA ids per mount', async () => {
  const runtime = hooksRuntime()
  interface TabItemMock { id: string; panelId?: string }
  const regTabs: Array<{ items: TabItemMock[] }> = []
  const mockSegmentedTabs = (p: { items: TabItemMock[] }) => {
    regTabs.push(p)
    return createElement('div', { 'data-tabs': p.items.map(i => i.id).join(',') })
  }
  createClient(runtime.React, { SegmentedTabs: mockSegmentedTabs })
  const events: Array<{ op: string; tabId?: string; kind?: string; opts?: unknown }> = []
  const tabEntry = { id: 'tab-bizsim-pane1', kind: 'bizsim-cockpit', contentId: 'dsh://page/bizsim-cockpit' }
  const sidebarRight: ClientPluginContext['sidebarRight'] = {
    mounted: { getSnapshot: () => 'sess-split' },
    tabsIn: () => [tabEntry],
    focus: (tabId: string) => { events.push({ op: 'focus', tabId }) },
    openTab: (kind: string, opts) => { events.push({ op: 'openTab', kind, opts }) },
  }
  try {
    const tree = renderFull(runtime.render(CaseDocActions, {
      t,
      absolutePath: '/ws/runs/case-rich/deliverables/FINAL.md',
      sidebarRight,
    }))
    const btns = findAll(tree, n => n.type === 'button')
    btns[0]?.props?.onClick?.()
    assert.equal(events[0]?.op, 'focus', 'must focus existing BizSim tab pane before openTab so split panes do not duplicate')
    assert.equal(events[0]?.tabId, 'tab-bizsim-pane1')
    assert.equal(events[1]?.op, 'openTab')

    // CockpitHub mounts assign unique tab/panel ARIA ids across dual mounts
    const { CockpitHub } = await import('../../packages/bizsim-pack/src/client/contract/cockpit-hub.tsx')
    const runtime2 = hooksRuntime()
    try {
      renderFull(runtime.render(CockpitHub, { sessionId: 's-1', t }))
      createClient(runtime2.React, { SegmentedTabs: mockSegmentedTabs })
      renderFull(runtime2.render(CockpitHub, { sessionId: 's-2', t }))
    } finally {
      runtime2.dispose()
    }
    assert.equal(regTabs.length, 2)
    assert.notEqual(regTabs[0]?.items[0]?.id, regTabs[1]?.items[0]?.id, 'multiple CockpitHub instances must not share duplicate ARIA tab ids')
    assert.notEqual(
      regTabs[0]?.items[0]?.panelId,
      regTabs[1]?.items[0]?.panelId,
      'multiple CockpitHub instances must not share duplicate ARIA panel ids',
    )
  } finally {
    runtime.dispose()
  }
})

test('ExpertToolCard and helpers exercise PartialArguments value fallback, traversal guard, passive runPath, word-boundary verdict match, and slot wrapper', async () => {
  resetStore()
  const runtime = hooksRuntime()
  const prevFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (urlText(url).includes('bizsim/cases')) {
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
  try {
    createClient(runtime.React, null)
    // PartialArguments.value fallback + traversal rejection
    const partialValOnly = {
      keys: () => ['prompt'],
      text: () => undefined,
      value: (k: string) => (k === 'prompt' ? 'check basis/basis.json' : undefined),
    }
    assert.equal(parseToolCallArgs({ args: partialValOnly }).prompt, 'check basis/basis.json')
    assert.equal(extractArtifactPath('read basis/../secrets.json'), null)

    // Populate passiveBySession via /bizsim/cases so ExpertToolCard resolves cachedRunPathOf passive branch
    const { useCases } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
    const { settle } = await import('../helpers/client-hooks.ts')
    const workspaces = { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }] }), subscribe: () => () => {} } }
    const CasesTrigger = () => { useCases(workspaces, 1, 's-tv'); return null }
    await settle(runtime, CasesTrigger, {})
    for (let i = 0; i < 6; i += 1) await Promise.resolve()

    const opened: Array<{ sid: string; rpath: string; rel: string }> = []
    const cardTree = renderFull(runtime.render(ExpertToolCard, {
      t: k => k,
      toolName: 'panelist',
      sessionId: 's-tv',
      cachedVerdicts: [{ lens: 'ops', verdict: 'support', confidence: 4 }, { lens: 'cfo-lead', verdict: 'custom_unknown', confidence: 3 }],
      block: { phase: 'result', args: { description: 'Review cfo-lead position', prompt: 'Inspect basis/BASIS.md carefully' } },
      openDocument: (sid, rpath, rel) => { opened.push({ sid, rpath, rel }); return true },
    }))
    const openBtn = findAll(cardTree, n => n.type === 'button')[0]
    openBtn?.props?.onClick?.()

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
    const renderedSlot = normalizeTree(slot0.comp({ sessionId: 's-tv', block: { phase: 'result', args: { description: 'd' } } }))
    assert.equal(renderedSlot.type, ExpertToolCard)
  } finally {
    globalThis.fetch = prevFetch
    runtime.dispose()
    resetStore()
  }
})

test('UX v8 (3/3): ExpertToolCard renders commercial artifact labels in zh/en and keeps raw relative path on title', async () => {
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
    TextShimmer: mockShimmer,
  })
  try {
    const opened: Array<{ sid: string; rp: string; rel: string }> = []
    const zhBlock = {
      kind: 'tool_result',
      callId: 'c-art',
      isError: false,
      call: { name: 'panelist', argsRaw: JSON.stringify({ description: '财务视角复核', prompt: 'Write panel/verdicts/cfo.json' }) },
      content: [{ type: 'text', text: 'started subagent child-99' }],
    }
    const zhCard = withInertHooks(() => renderFull(ExpertToolCard({
      t: k => ZH[k] ?? k,
      toolName: 'panelist',
      phase: 'result',
      sessionId: 'sess-art',
      runPath: '/ws/runs/case-art',
      block: zhBlock,
      openResource: () => true,
      openDocument: (sid, rp, rel) => { opened.push({ sid, rp, rel }); return true },
    })))
    const btns = findAll(zhCard, n => n.type === 'button')
    assert.equal(btns.length, 2)
    assert.equal(sharedTextOf(btns[0], { separator: ' ', props: false }), '查看完整推理过程')
    assert.equal(sharedTextOf(btns[1], { separator: ' ', props: false }), '查阅评审意见', 'button hides raw JSON path from visible copy')
    assert.equal(btns[1]?.props?.title, 'panel/verdicts/cfo.json', 'raw relative path stays inspectable on title tooltip')
    btns[1]?.props?.onClick?.()
    assert.deepEqual(opened, [{ sid: 'sess-art', rp: '/ws/runs/case-art', rel: 'panel/verdicts/cfo.json' }])

    const enBlock = {
      kind: 'tool_result',
      callId: 'c-basis',
      isError: false,
      call: { name: 'analyst', argsRaw: JSON.stringify({ description: 'Check basis', prompt: 'Inspect basis/BASIS.md' }) },
      content: [],
    }
    const enCard = withInertHooks(() => renderFull(ExpertToolCard({
      t: k => EN[k] ?? k,
      toolName: 'analyst',
      phase: 'result',
      sessionId: 'sess-art',
      runPath: '/ws/runs/case-art',
      block: enBlock,
      openDocument: () => true,
    })))
    const enBtn = findAll(enCard, n => n.type === 'button')[0]
    assert.ok(enBtn)
    assert.equal(sharedTextOf(enBtn, { separator: ' ', props: false }), 'Read basis')
    assert.equal(enBtn.props?.title, 'basis/BASIS.md')

    const { artifactLabelKey } = await import('../../packages/bizsim-pack/src/client/expert/tool-views.tsx')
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
    runtime.dispose()
  }
})

// BUG-626 regression
test('ExpertToolCard reactively reveals artifact open button and panelist verdict badge when projection and studio hydrate after mount', async () => {
  const { load: loadProjection } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { useStudio } = await import('../../packages/bizsim-pack/src/client/contract/studio-store.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const { settle } = await import('../helpers/client-hooks.ts')
  resetStore()
  const runtime = hooksRuntime()
  const origFetch = globalThis.fetch
  createClient(runtime.React, {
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
  try {
    // 1. Before caches hydrate: no artifact button and no verdict badge.
    const initialTree = renderFull(runtime.render(ExpertToolCard, cardProps))
    runtime.clearDirty()
    assert.equal(findAll(initialTree, n => n.type === 'button').length, 0, 'before hydration, openDocument cannot fire without runPath')
    assert.doesNotMatch(textOf(initialTree), /Support|支持/)

    // 2. Hydrate projection and studio caches AFTER ExpertToolCard has mounted.
    loadProjection('session:sess-hydrate')
    const studioRt = hooksRuntime()
    const StudioHydrator = () => { useStudio('session:sess-hydrate'); return null }
    await settle(studioRt, StudioHydrator, {})
    studioRt.dispose()

    // Trigger check: ExpertToolCard must have subscribed and received update notification (dirty / re-render).
    assert.equal(runtime.dirty(), true, 'ExpertToolCard must subscribe so cache hydration schedules a re-render')
    const hydratedTree = renderFull(runtime.render(ExpertToolCard, cardProps))
    const btns = findAll(hydratedTree, n => n.type === 'button')
    assert.equal(btns.length, 1, 'hydrated ExpertToolCard reveals artifact open button')
    assert.match(textOf(hydratedTree), new RegExp(EN['verdict.support'] ?? 'Support'), 'hydrated ExpertToolCard reveals panelist verdict badge')
    btns[0]?.props?.onClick?.()
    assert.deepEqual(openedDocs, [{ sid: 'sess-hydrate', rPath: '/ws/runs/case-late', rel: 'panel/verdicts/cfo.json' }])
  } finally {
    globalThis.fetch = origFetch
    runtime.dispose()
    resetStore()
  }
})

test('registerTypedToolViews and BizSimToolCard render bizsim_calc, bizsim_state, and bizsim_check with fault-safe JSON parsing', async () => {
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
    TextShimmer: mockShimmer,
  })
  assert.deepEqual(BIZSIM_TYPED_TOOL_NAMES, ['bizsim_calc', 'bizsim_state', 'bizsim_check'])

  const slotsReg: Array<{ opts: Record<string, unknown>; comp: unknown }> = []
  const regCtx: ClientPluginContext = {
    effect: (cb) => { cb() },
    locale: { bind: () => k => k, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_n, cb) => cb(), register: (opts, comp) => { slotsReg.push({ opts, comp }); return () => {} } },
  }
  registerTypedToolViews(regCtx, { ns: 'bizsim', t: k => ZH[k] ?? k })
  assert.equal(slotsReg.length, 3)

  const calcTree = renderFull(runtime.render(BizSimToolCard, {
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
  assert.match(textOf(calcTree), /12\.5/)
  assert.match(textOf(calcTree), /months/)

  const calcOutputsTree = renderFull(runtime.render(BizSimToolCard, {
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
  assert.match(textOf(calcOutputsTree), /2 项测算输出/)

  const calcPreparingTree = renderFull(runtime.render(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_calc',
    phase: 'preparing',
    block: { phase: 'preparing' },
  }))
  assert.match(textOf(calcPreparingTree), new RegExp(ZH['tool.preparing'] ?? '准备参数'))

  const stateTree = renderFull(runtime.render(BizSimToolCard, {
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
  assert.match(textOf(stateTree), /已评审|已会审|reviewed/)

  const checkPassTree = renderFull(runtime.render(BizSimToolCard, {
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
  assert.match(textOf(checkPassTree), /通过/)

  const checkFailTree = renderFull(runtime.render(BizSimToolCard, {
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
  assert.match(textOf(checkFailTree), /未通过/)
  assert.match(textOf(checkFailTree), /2 项未满足/)

  const malformedNonErrTree = renderFull(runtime.render(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_state',
    phase: 'result',
    block: {
      kind: 'tool-result',
      isError: false,
      content: [{ type: 'text', text: '{truncated' }],
    },
  }))
  assert.match(textOf(malformedNonErrTree), /结果格式异常/)

  const plainErrTree = renderFull(runtime.render(BizSimToolCard, {
    t: k => ZH[k] ?? k,
    toolName: 'bizsim_state',
    phase: 'result',
    block: {
      kind: 'tool-result',
      isError: true,
      content: [{ type: 'text', text: 'BSIM_ERR: state missing' }],
    },
  }))
  assert.match(textOf(plainErrTree), /BSIM_ERR: state missing/)
  assert.doesNotMatch(textOf(plainErrTree), /结果格式异常/)

  const checkErrTree = renderFull(runtime.render(BizSimToolCard, {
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
  assert.match(textOf(checkErrTree), new RegExp(ZH['tool.status.error'] ?? '异常'))
  assert.match(textOf(checkErrTree), /结果格式异常/)
  runtime.dispose()
})

test('BizSimToolCard shows top 2 calc outputs and humanized hints[] for bizsim_check failures', async () => {
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  const { EN } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts')
  const runtime = hooksRuntime()
  createClient(runtime.React, {
    Button: mockButton,
    Tag: mockTag,
    StateDot: mockStateDot,
    TextShimmer: mockShimmer,
  })
  try {
    const calcCaseTree = renderFull(runtime.render(BizSimToolCard, {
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
    const calcTxt = textOf(calcCaseTree)
    assert.match(calcTxt, /18\.97\s*months/)
    assert.match(calcTxt, /151\s*units\/day/)
    assert.doesNotMatch(calcTxt, /44808/, 'only top 2 recalculated values should appear')

    const checkHintsZh = renderFull(runtime.render(BizSimToolCard, {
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
    const zhTxt = textOf(checkHintsZh)
    assert.match(zhTxt, /评估结论/)
    assert.match(zhTxt, /依据数据/)
    assert.doesNotMatch(zhTxt, /3 项未满足/, 'humanized hints replace bare error count')
    assert.doesNotMatch(zhTxt, /\.\/bin\/bsim/, 'raw CLI command must stay out of summary line')

    const checkHintsEn = renderFull(runtime.render(BizSimToolCard, {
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
    assert.match(textOf(checkHintsEn), /Expert panel/)
  } finally {
    runtime.dispose()
  }
})

test('ExpertToolCard displays passive-cache critic and validator summaries and keeps stable streaming skeleton', async () => {
  const { load: loadProjection } = await import('../../packages/bizsim-pack/src/client/contract/store.ts')
  const { ZH } = await import('../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts')
  resetStore()
  const runtime = hooksRuntime()
  const origFetch = globalThis.fetch
  createClient(runtime.React, {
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
  try {
    // 1. Streaming phase reserves a stable skeleton summary line (zero flicker).
    const streamingTree = renderFull(runtime.render(ExpertToolCard, {
      t: k => ZH[k] ?? k,
      toolName: 'validator',
      phase: 'start',
      sessionId: 'sess-cv',
      cwd: '/ws',
      block: { phase: 'start', args: { description: 'Run independent checks' } },
    }))
    const hasSkeleton = findAll(
      streamingTree,
      n => typeof n.props?.className === 'string' && n.props.className.includes('bsim-expert-skeleton'),
    ).length === 1
    assert.ok(hasSkeleton, 'streaming ExpertToolCard renders stable skeleton placeholder')

    // 2. Hydrate passive store cache once; no extra fetch from cards.
    loadProjection('session:sess-cv')
    await new Promise(resolve => setTimeout(resolve, 20))

    const validatorTree = renderFull(runtime.render(ExpertToolCard, {
      t: k => ZH[k] ?? k,
      toolName: 'validator',
      phase: 'result',
      sessionId: 'sess-cv',
      cwd: '/ws',
      block: { kind: 'tool-result', isError: false, call: { argsRaw: JSON.stringify({ description: 'Check evidence' }) }, content: [] },
    }))
    const valTxt = textOf(validatorTree)
    assert.match(valTxt, /3\/4/)
    assert.match(valTxt, /重要 1/)
    assert.match(valTxt, /轻微 2/)

    const criticTree = renderFull(runtime.render(ExpertToolCard, {
      t: k => ZH[k] ?? k,
      toolName: 'critic',
      phase: 'result',
      sessionId: 'sess-cv',
      cwd: '/ws',
      block: { kind: 'tool-result', isError: false, call: { argsRaw: JSON.stringify({ description: 'Red team review' }) }, content: [] },
    }))
    const critTxt = textOf(criticTree)
    assert.match(critTxt, /Repeat rate falls below 25%/)
    assert.match(critTxt, /1/)
  } finally {
    globalThis.fetch = origFetch
    runtime.dispose()
    resetStore()
  }
})
