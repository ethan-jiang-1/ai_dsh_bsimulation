import { beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import * as realPrimitives from '@deepseek-ai/dsh-client-ui-primitives/client'
import * as ReactDOMClient from 'react-dom/client'
import {
  ClientRoster,
  TestClient,
  remoteDefaultResponses,
  webApp,
  type ClientPluginModule,
  type TestClientOptions,
} from '../../vendor/dsh/packages/test-support/client-runtime/lib/types/assembly/index.js'
import { SessionInputShell } from '../../vendor/dsh/packages/client/ui-conversation/lib/types/client/input/facade.js'
import { RemoteMock, ok, openStream } from '../../vendor/dsh/packages/test-support/remote-mock/lib/types/index.js'
import { apply as applyBizSim, inject as bizsimInject } from '../../packages/bizsim-pack/src/client/index.ts'
import { listSimulationMethodManifests } from '../../packages/bizsim-pack/src/shared/methods/manifests.generated.ts'
import { resetAmbientState } from '../../packages/bizsim-pack/src/client/ambient/ambient.tsx'
import { setDshPrimitives, setStrictPrimitivesCheck } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { resetIntakeState } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'
import { resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { removeSurfaceStyles } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type {
  ClientPluginContext,
  InputActions,
  WorkspaceItem,
  WorkspacesService,
} from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { resetDecisionViews, setTabActiveViewer } from '../../packages/bizsim-pack/src/client/contract/viewer-tabs.ts'
import { resetQuickstartState } from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const DSH = path.join(ROOT, 'vendor/dsh')
const packPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/package.json'), 'utf8')) as {
  name: string
  dsh: {
    client: {
      inject: readonly string[]
    }
  }
}

export interface FcArbitrary<T = unknown> {
  readonly _type?: T
}

export interface FastCheckApi {
  assert: (prop: unknown, params?: { seed?: number; numRuns?: number }) => Promise<void>
  asyncProperty: <T>(arb: FcArbitrary<T>, fn: (v: T) => Promise<void>) => unknown
  array: <T>(arb: FcArbitrary<T>, opts?: { minLength?: number; maxLength?: number }) => FcArbitrary<T[]>
  oneof: <T extends FcArbitrary[]>(
    ...arbs: T
  ) => FcArbitrary<T[number] extends FcArbitrary<infer V> ? V : never>
  record: <T extends Record<string, FcArbitrary>>(
    spec: T,
  ) => FcArbitrary<{ [K in keyof T]: T[K] extends FcArbitrary<infer V> ? V : never }>
  constant: <T>(v: T) => FcArbitrary<T>
  constantFrom: <T>(...vs: T[]) => FcArbitrary<T>
  string: (opts?: { minLength?: number; maxLength?: number }) => FcArbitrary<string>
  boolean: () => FcArbitrary<boolean>
  option: <T>(arb: FcArbitrary<T>) => FcArbitrary<T | null>
}

export const fc = createRequire(path.join(DSH, 'package.json'))('fast-check') as FastCheckApi

export function initWholeClientPrimitives(): void {
  setDshPrimitives(realPrimitives)
}

function isClientPluginContext(value: object): value is ClientPluginContext {
  return 'effect' in value && typeof value.effect === 'function'
}

export function resetAllClientSingletons(): void {
  if (typeof localStorage !== 'undefined') localStorage.clear()
  if (typeof sessionStorage !== 'undefined') sessionStorage.clear()
  resetStore()
  resetSettings()
  resetDecisionViews()
  setTabActiveViewer('')
  resetIntakeState()
  resetQuickstartState()
  resetAmbientState()
  removeSurfaceStyles()
}

export function createBizSimClientModule(): { readonly inject: readonly string[]; apply: (ctx: Context) => void } {
  resetAllClientSingletons()
  setDshPrimitives(realPrimitives)
  return {
    inject: [...bizsimInject],
    apply(ctx: Context): void {
      if (!isClientPluginContext(ctx)) {
        throw new Error('whole-client-harness: expected Cordis Context')
      }
      applyBizSim(ctx)
    },
  }
}

export async function composeBizSimWebRoster(): Promise<{
  roster: ClientRoster
  disabledNames: Set<string>
}> {
  const loaderMod = await import(path.join(DSH, 'vendor/include/lib/index.js')) as {
    applyEntryPatches: (
      base: unknown[],
      patches: unknown[],
      warn: (message: string, ...args: unknown[]) => void,
    ) => { data: unknown[] }
    parseEntryYaml: (content: string) => unknown
  }

  const readPatches = (relPath: string): unknown[] => {
    const raw = fs.readFileSync(path.join(ROOT, relPath), 'utf8')
    const parsed = loaderMod.parseEntryYaml(raw)
    if (!Array.isArray(parsed)) throw new Error(`${relPath} must parse to a Cordis patch array`)
    return parsed
  }

  const warnings: string[] = []
  const entries = loaderMod.applyEntryPatches(
    [],
    [
      ...readPatches('vendor/dsh/packages/bundle/base/cordis.patch.yml'),
      ...readPatches('vendor/dsh/packages/bundle/web-app/cordis.patch.yml'),
      ...readPatches('vendor/dsh/packages/bundle/web-app/cua.patch.yml'),
      ...readPatches('packages/bizsim-pack/cordis.patch.yml'),
    ],
    (message: string, ...args: unknown[]) => {
      warnings.push(`${message} ${args.map(String).join(' ')}`.trim())
    },
  ).data
  if (warnings.length > 0) {
    throw new Error(`composeBizSimWebRoster unexpected warnings: ${warnings.join('; ')}`)
  }

  const flat: Array<{ id?: string; name?: string; disabled?: boolean; entries?: unknown[] }> = []
  const walk = (list: unknown[]): void => {
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const row = item as { id?: string; name?: string; disabled?: boolean; entries?: unknown[] }
      flat.push(row)
      if (Array.isArray(row.entries)) walk(row.entries)
    }
  }
  walk(entries)

  const disabledNames = new Set(
    flat.filter(row => row.disabled === true && typeof row.name === 'string').map(row => row.name ?? ''),
  )
  const filteredRows = webApp.rows.filter(row => !disabledNames.has(row.name))
  const bizsimRow = {
    name: packPkg.name,
    inject: packPkg.dsh.client.inject,
    immediately: false,
  }
  return {
    roster: ClientRoster.of([...filteredRows, bizsimRow]),
    disabledNames,
  }
}

/** Poll for a DOM condition on microtasks/macrotasks without arbitrary fixed sleeps. */
export async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 4000,
  label: string | (() => string) = 'condition',
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise((resolve) => {
      setTimeout(resolve, 15)
    })
  }
  const detail = typeof label === 'function' ? label() : label
  throw new Error(`Timed out waiting for ${detail}`)
}

export function requestUrl(input: string | URL | Request): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.toString()
  return input.url
}

export function makeBizSimFetchStub(fetchedUrls: string[]): typeof fetch {
  const fixtureWorkspaces = [
    {
      path: '/ws',
      isWorkspace: true,
      runs: [
        {
          isRun: true,
          path: '/ws/runs/case-alpha',
          slug: 'case-alpha',
          phase: 'reviewed',
          runType: 'decision_review',
          question: 'Should Alpha enter DACH in Q4?',
          recommendation: 'conditional_go',
          ready: 'ready',
          session: 'unlinked',
          updatedAt: '2026-11-29T00:00:00.000Z',
        },
      ],
    },
  ]
  let runSettings: Record<string, unknown> = { pace: 'auto', evidence: 'auto', output: 'auto', locale: null }
  const stub = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = requestUrl(input)
    fetchedUrls.push(url)
    if (url.includes('bizsim/methods')) {
      return Promise.resolve(new Response(
        JSON.stringify({ methods: listSimulationMethodManifests() }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
    }
    if (url.includes('bizsim/specimens')) {
      return Promise.resolve(new Response(
        JSON.stringify({
          specimens: listSimulationMethodManifests()
            .filter(m => typeof m.specimen_id === 'string' && m.specimen_id.length > 0)
            .map(m => ({
              id: m.specimen_id,
              method: m.id,
              method_version: m.version,
              question: m.boss_question_en,
              phase: 'closed',
              recommendation: 'conditional_go',
              readonly: true,
            })),
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
    }
    if (url.includes('bizsim/workspace')) {
      return Promise.resolve(new Response(
        JSON.stringify({ workspace: '/ws', defaultWorkspaceName: 'default-bsim-workspace' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
    }
    if (url.includes('bizsim/cases')) {
      return Promise.resolve(new Response(
        JSON.stringify({ cases: fixtureWorkspaces, currentRun: null }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
    }
    if (url.includes('bizsim/run-settings')) {
      if (init?.method?.toUpperCase() === 'POST' && typeof init.body === 'string') {
        try {
          const parsed = JSON.parse(init.body) as { settings?: Record<string, unknown> }
          if (parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)) {
            runSettings = { ...runSettings, ...parsed.settings }
          }
        } catch {
          // Leave existing runSettings intact on malformed test payloads.
        }
      }
      return Promise.resolve(new Response(
        JSON.stringify({ settings: runSettings }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
    }
    if (url.includes('bizsim/projection')) {
      return Promise.resolve(new Response(
        JSON.stringify({
          run: { id: 'case-alpha', path: '/ws/runs/case-alpha', type: 'decision_review', schema: 11, iteration: 0 },
          readiness: {
            state: 'ready',
            completeness: 'complete',
            evidence: 'supported',
            judgments: 'settled',
            missing: [],
            errors: [],
          },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          final: { path: 'deliverables/FINAL.md', exists: true },
          errors: [],
          missing: [],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
    }
    return Promise.resolve(new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } }))
  }
  return stub
}

export function makeWholeClientMock(options?: {
  sessionCreate?: () => unknown
  workspaces?: readonly Record<string, unknown>[]
  archivedSessionIds?: readonly string[]
  pinnedSessionIds?: readonly string[]
  extraUnary?: Record<string, (...args: unknown[]) => unknown>
}): { mock: RemoteMock; mutatedSettings: unknown[][] } {
  const mutatedSettings: unknown[][] = []
  const workspaceItems = options?.workspaces ?? [
    {
      workspaceId: 'ws-alpha',
      path: '/ws',
      title: 'Alpha Project',
      sessionIds: [],
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    },
  ]
  const mock = RemoteMock.create()
    .load(remoteDefaultResponses)
    .load({
      unary: {
        'session/create': options?.sessionCreate ?? (() => ok({ sessionId: 'sess-alpha-1' })),
        'session/canOpenWorkspacePath': ok(true),
        'session/workspacePathApplications': ok([]),
        'workspaceFiles/stat': ok({
          absolutePath: '/ws/runs/case-alpha/basis/BASIS.md',
          version: 'v1',
          bytes: 120,
        }),
        'workspaceFiles/read': ok({
          absolutePath: '/ws/runs/case-alpha/basis/BASIS.md',
          version: 'v1',
          offset: 1,
          text: '# Basis\n',
          lines: 1,
          eof: true,
        }),
        ...options?.extraUnary,
      },
      stream: {
        'workspaceFiles/changes': openStream([{ kind: 'ready' }]),
        'session/follow': openStream([]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: workspaceItems,
              archivedSessionIds: options?.archivedSessionIds ?? [],
              pinnedSessionIds: options?.pinnedSessionIds ?? [],
            },
          },
        ]),
      },
    })
    .unary('settings/mutate', (...args: unknown[]) => {
      mutatedSettings.push(args)
      return ok({})
    })
  return { mock, mutatedSettings }
}

export interface WholeClientLocaleService {
  bind: (ns: string) => (key: string, params?: Record<string, unknown> | string) => string
  setLocale: (locale: string) => void
  subscribe?: (listener: () => void) => () => void
  getLocale?: () => { active?: string; id?: string } | null
}

export interface WholeClientLayoutService {
  selectPanel?: (id: string) => void
  openMainPanel?: unknown
  panelInfo?: { getSnapshot?: () => unknown }
}

export interface WholeClientUiWorkspaceService {
  openWorkspace: (wsId?: string, beforeOpen?: (sid: string) => void, opts?: Record<string, unknown>) => Promise<unknown>
  openSession?: (id: string) => void
  startSession?: (wsId?: string, opts?: Record<string, unknown>) => Promise<unknown>
  __bizsimViewerGuard?: unknown
}

export function installWholeClientTestHooks(): void {
  beforeAll(() => {
    setStrictPrimitivesCheck(true)
    initWholeClientPrimitives()
    if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {}
    }
    if (typeof Range !== 'undefined' && typeof Range.prototype.getBoundingClientRect !== 'function') {
      Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
        configurable: true,
        value: () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }),
      })
    }
  })
  beforeEach(() => {
    resetAllClientSingletons()
  })
  afterEach(() => {
    resetAllClientSingletons()
  })
  afterAll(() => {
    resetAllClientSingletons()
    setStrictPrimitivesCheck(false)
  })
}

export function mountDomContainer(): {
  mountEl: HTMLDivElement
  root: ReturnType<typeof ReactDOMClient.createRoot>
  cleanup: () => void
} {
  const mountEl = document.createElement('div')
  document.body.appendChild(mountEl)
  const root = ReactDOMClient.createRoot(mountEl)
  return {
    mountEl,
    root,
    cleanup: () => {
      root.unmount()
      mountEl.remove()
    },
  }
}

export async function openSettingsModal(): Promise<HTMLElement> {
  const launcherBtn = document.querySelector<HTMLButtonElement>(
    '[data-slot="settings.launcher"] button, [data-slot="sidebar.settings"] button',
  )
  if (!launcherBtn) throw new Error('openSettingsModal: settings launcher button missing')
  launcherBtn.click()
  if (!document.querySelector('[data-shortcut-modal="settings"]')) {
    await waitForCondition(
      () => [...document.querySelectorAll('[role="menuitem"], button')].some(
        el => /^(Settings|设置)$/.test((el.textContent || '').trim()),
      ),
      4000,
      'Settings menuitem appears',
    )
    const settingsItem = [...document.querySelectorAll('[role="menuitem"], button')].find(
      el => /^(Settings|设置)$/.test((el.textContent || '').trim()),
    ) as HTMLElement | undefined
    if (!settingsItem) throw new Error('openSettingsModal: Settings menuitem missing')
    settingsItem.click()
  }
  await waitForCondition(
    () => Boolean(document.querySelector('[data-shortcut-modal="settings"]')),
    4000,
    'Settings modal mounts',
  )
  const modal = document.querySelector('[data-shortcut-modal="settings"]') as HTMLElement | null
  if (!modal) throw new Error('openSettingsModal: modal missing after click')
  return modal
}

export function captureBenignSlotCrashes(): {
  slotCrashes: string[]
  allErrors: string[]
  restore: () => void
} {
  const slotCrashes: string[] = []
  const allErrors: string[] = []
  const origError = console.error
  console.error = (...args: unknown[]) => {
    const rendered = args
      .map(item => (item instanceof Error ? `${item.message}\n${item.stack ?? ''}` : String(item)))
      .join(' ')
    const isBenignUpstreamRenderWarn = (
      /Cannot update a component \(`(?:%s|WorkspaceBrowser)`\) while rendering a different component \(`(?:%s|SessionMaybeEntryBody)`\)/
        .test(rendered)
      && rendered.includes('WorkspaceBrowser')
      && rendered.includes('SessionMaybeEntryBody')
    )
    if (!isBenignUpstreamRenderWarn) {
      allErrors.push(rendered)
      if (/slot entry crashed|without inject|SlotErrorBoundary/i.test(rendered)) {
        slotCrashes.push(rendered)
      }
    }
    origError(...args)
  }
  return {
    slotCrashes,
    allErrors,
    restore: () => {
      console.error = origError
    },
  }
}

export interface WholeClientSessionsService {
  refresh?: () => Promise<void>
  binding?: (id: string) => { ctx: unknown } | undefined
  list?: {
    getSnapshot?: () => {
      ids?: readonly string[]
      byId?: Record<string, {
        id?: string
        blank?: boolean
        cwd?: string
        projectionValues?: { workingDirectory?: string; agentPreset?: string }
      } | undefined>
    }
  }
}

export interface WholeClientWorkspacesService {
  list?: {
    getSnapshot?: () => {
      items?: Array<{ workspaceId?: string; id?: string; path?: string; sessionIds?: string[] }>
    }
  }
}

export interface WholeClientSidebarRightService {
  mounted?: { getSnapshot?: () => string | null }
  tabsIn?: (sessionId: string) => Array<{ id?: string; kind?: string }>
  openTabs?: { getSnapshot?: () => Array<{ tabId?: string; kind?: string; sessionId?: string }> }
  focus?: (tabId: string) => void
  openTab: (kind: string, opts?: Record<string, unknown>) => void
  openResource?: (address: string, opts?: Record<string, unknown>) => void
}

export interface WholeClientConversationService {
  createDrafts: (sid: string, files: readonly File[], uploadImages: boolean) => readonly { id: string }[]
  resolveDraftAttachments: (ids: readonly string[]) => readonly { file: File }[]
  blocks?: {
    get?: (sessionId: string) => { reason?: string } | undefined
    getSnapshot?: () => Record<string, { reason?: string } | undefined>
    storeFor?: (sessionId: string) => { getSnapshot?: () => { reason?: string } | undefined }
  }
  input?: {
    getSnapshot?: () => { draft?: string }
    for?: (actx: unknown) => {
      state: { getSnapshot: () => { draft: string; attachmentIds: readonly string[] } }
      actions: { setDraft: (text: string) => void; addAttachments: (ids: readonly string[]) => boolean }
    }
  }
}

export interface WholeClientCommandUiService {
  live?: {
    contributions?: Map<string, {
      execute?: (ctx: { sessionId: string; args?: string }, raw?: string) => Promise<void> | void
      subcommands?: Map<string, {
        execute?: (ctx: { sessionId: string; args?: string }) => Promise<void> | void
      }>
      ui?: {
        onSelect: (item: { id: string; label: string }, target?: { sessionId?: string; cwd?: string }) => Promise<void> | void
      }
    }>
  }
}

export interface WholeClientSlotsService {
  entries?: (name: string) => Array<{
    options?: { id?: string; key?: string }
    registrant?: string
    key?: string
    id?: string
    component?: (props: Record<string, unknown>) => unknown
    render?: unknown
    inject?: (sessionId: string) => Record<string, unknown>
  }>
}

export interface WholeClientRemoteAccessService {
  source?: (kind: string, id: string, method: string) => { getSnapshot?: () => unknown }
}

export interface WholeClientSettingsService {
  actions?: { getSnapshot?: () => Array<{ id?: string; label?: string; title?: string }> }
}

export interface WholeClientSidebarRightTabsService {
  get?: (kind: string) => unknown
  entries?: () => Array<{ kind: string }>
}

export interface WholeClientCtx {
  raw: ClientPluginContext
  locale: WholeClientLocaleService
  layout?: WholeClientLayoutService | undefined
  uiWorkspace?: WholeClientUiWorkspaceService | undefined
  sessions?: WholeClientSessionsService | undefined
  workspaces?: WholeClientWorkspacesService | undefined
  sidebarRight?: WholeClientSidebarRightService | undefined
  sidebarRightTabs?: WholeClientSidebarRightTabsService | undefined
  conversation?: WholeClientConversationService | undefined
  commandUi?: WholeClientCommandUiService | undefined
  slots?: WholeClientSlotsService | undefined
  settings?: WholeClientSettingsService | undefined
  remoteAccess?: WholeClientRemoteAccessService | undefined
  plugin: (mod: Parameters<Context['plugin']>[0]) => { dispose: () => Promise<void> | void }
  get: (name: string) => object | undefined
}

interface RawContextReader {
  get: (name: string) => object | undefined
}

export function readWholeClientCtx(client: TestClient): WholeClientCtx {
  const reader: RawContextReader = client.ctx
  const locale = reader.get('locale') as WholeClientLocaleService | undefined
  if (!locale) throw new Error('whole-client-harness: missing locale service on client.ctx')
  if (!isClientPluginContext(client.ctx)) {
    throw new Error('whole-client-harness: expected Cordis ClientPluginContext on client.ctx')
  }
  return {
    raw: client.ctx,
    locale,
    layout: reader.get('layout'),
    uiWorkspace: reader.get('uiWorkspace') as WholeClientUiWorkspaceService | undefined,
    sessions: reader.get('sessions'),
    workspaces: reader.get('workspaces'),
    sidebarRight: reader.get('sidebarRight') as WholeClientSidebarRightService | undefined,
    sidebarRightTabs: reader.get('sidebarRightTabs'),
    conversation: reader.get('conversation') as WholeClientConversationService | undefined,
    commandUi: reader.get('commandUi'),
    slots: reader.get('slots'),
    settings: reader.get('settings'),
    remoteAccess: reader.get('remoteAccess'),
    plugin: (mod: Parameters<Context['plugin']>[0]) => client.ctx.plugin(mod),
    get: (name: string) => reader.get(name),
  }
}

export function makeWorkspacesStub(
  items: readonly WorkspaceItem[] = [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS' }],
  extra?: Partial<WorkspacesService>,
): WorkspacesService {
  return {
    list: {
      getSnapshot: () => ({ items: [...items], phase: 'ready' }),
      subscribe: () => () => {},
    },
    ...extra,
  }
}

export function createTestInputShell(client: TestClient): {
  shell: SessionInputShell
  actions: InputActions
} {
  const shell = new SessionInputShell({
    actx: client.ctx,
    defaultSink: () => new Promise<never>(() => {}),
    commandAttachments: {
      serialize: async () => [],
      release: () => {},
      unsupportedNotice: () => '',
    },
  })
  const realActions = shell.actions
  const actions: InputActions = {
    setDraft: (value: string) => { realActions.setDraft(value) },
    captureInsertion: () => realActions.captureInsertion(),
    insertText: (text: string, span?: unknown) => (
      realActions.insertText(text, span as Parameters<typeof realActions.insertText>[1])
    ),
  }
  return { shell, actions }
}

export async function startWholeClient(options: {
  roster?: ClientRoster | undefined
  mock: RemoteMock
  provide?: Record<string, ClientPluginModule> | undefined
  clientOptions?: TestClientOptions | undefined
}): Promise<TestClient> {
  const roster = options.roster ?? (await composeBizSimWebRoster()).roster
  return TestClient.start(
    {
      roster,
      provide: {
        'dsh-bizsim-pack': createBizSimClientModule(),
        ...options.provide,
      },
    },
    options.mock,
    { mount: true, ...options.clientOptions },
  )
}
