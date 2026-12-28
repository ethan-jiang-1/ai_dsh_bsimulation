import { describe, it, expect } from 'vitest'
import * as React from 'react'
import {
  RemoteMock,
  ok,
  openStream,
} from '../../vendor/dsh/packages/test-support/remote-mock/lib/types/index.js'
import {
  remoteDefaultResponses,
  type TestClient,
} from '../../vendor/dsh/packages/test-support/client-runtime/lib/types/assembly/index.js'
import { openCase } from '../../packages/bizsim-pack/src/client/contract/actions.ts'
import { groupCases } from '../../packages/bizsim-pack/src/client/contract/cases.ts'
import { CASES_ID } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { openCaseDocument } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { resetSettings, saveSettingsDraft } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { markViewSession } from '../../packages/bizsim-pack/src/client/contract/viewer-lock.ts'
import { Cases } from '../../packages/bizsim-pack/src/client/cases/cases.tsx'
import { briefDocument, briefNotReady } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import {
  composeBizSimWebRoster,
  createBizSimClientModule,
  fc,
  installWholeClientTestHooks,
  makeBizSimFetchStub,
  makeWholeClientMock,
  makeWorkspacesStub,
  mountDomContainer,
  readWholeClientCtx,
  requestUrl,
  startWholeClient,
  waitForCondition,
} from '../helpers/whole-client-harness.ts'

describe('Whole-Client DSH Web + BizSim cases, viewer reuse, filters & preview routing', () => {
  installWholeClientTestHooks()

  it('disposes installViewerReuseGuard cleanly on real Cordis UiWorkspaceService Proxy and remounts without double-retiring (BUG-557)', async () => {
    const prevFetch = globalThis.fetch
    const retirePosts: string[] = []
    const fetchedUrls: string[] = []

    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      fetchedUrls.push(url)
      if (url.includes('bizsim/session/enter') && init?.method === 'POST') {
        retirePosts.push(typeof init.body === 'string' ? init.body : '')
        return Promise.resolve(new Response(JSON.stringify({ run: null, retired: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
      }
      return makeBizSimFetchStub(fetchedUrls)(input)
    }

    const { mock } = makeWholeClientMock()
    mock.load({
      unary: {
        'session/list': ok({
          items: [
            {
              sessionId: 'sess-viewer-1',
              title: 'Viewer',
              displayTitle: 'Viewer',
              cwd: '/ws',
              blank: true,
              running: false,
              updatedAt: 0,
            },
          ],
        }),
        'session/create': () => ok({ sessionId: 'sess-new-from-openws' }),
        'session/archive': () => ok({}),
        'session/projections': () => ok({ kind: 'control', asOfSeq: 1, values: {} }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-viewer-1': {
                  asOfSeq: 1,
                  values: { workingDirectory: '/ws/runs/case-a' },
                },
              },
            },
          },
        ]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: [
                {
                  workspaceId: 'ws-alpha',
                  path: '/ws',
                  title: 'Alpha Project',
                  sessionIds: ['sess-viewer-1'],
                  createdAt: '2026-11-29T00:00:00.000Z',
                  updatedAt: '2026-11-29T00:00:00.000Z',
                },
              ],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          },
        ]),
      },
    })
    let client: TestClient | undefined
    try {
      const bizsimPlugin = createBizSimClientModule()
      client = await startWholeClient({
        mock,
        provide: {
          'dsh-bizsim-pack': { apply: () => {}, inject: [] },
        },
      })
      const ctx = readWholeClientCtx(client)
      await waitForCondition(
        () => Boolean(ctx.sessions?.list?.getSnapshot?.()?.byId?.['sess-viewer-1'])
          && Boolean(ctx.workspaces?.list?.getSnapshot?.()?.items?.[0]?.sessionIds?.includes('sess-viewer-1')),
        4000,
        'seed session/workspace snapshots',
      )

      const fork1 = ctx.plugin(bizsimPlugin)
      await waitForCondition(() => Boolean(ctx.uiWorkspace?.__bizsimViewerGuard), 2000, 'first mount installs guard')
      await fork1.dispose()

      await ctx.uiWorkspace?.openWorkspace('ws-alpha')
      expect(retirePosts.length).toBe(0)

      const fork2 = ctx.plugin(bizsimPlugin)
      await waitForCondition(() => Boolean(ctx.uiWorkspace?.__bizsimViewerGuard), 2000, 'second mount installs guard')
      await ctx.uiWorkspace?.openWorkspace('ws-alpha')
      expect(retirePosts.length).toBe(1)
      await fork2.dispose()
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('locks readonly case viewer via real conversation.blocks, opens evidence from Cases when sidebarRight is unmounted, and resets workspace cwd on new simulation (BUG-548/549/574/591)', async () => {
    const prevFetch = globalThis.fetch
    const enterPosts: Array<Record<string, unknown>> = []
    const fetchedUrls: string[] = []

    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      fetchedUrls.push(url)
      if (url.includes('bizsim/session/enter') && init?.method === 'POST') {
        const body = (typeof init.body === 'string' ? JSON.parse(init.body) : {}) as Record<string, unknown>
        enterPosts.push(body)
        return Promise.resolve(new Response(JSON.stringify({ run: body.run ?? null, retired: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
      }
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(
          JSON.stringify({
            cases: [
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
                    session: 'linked',
                    sessionId: 'sess-owner-dead',
                    updatedAt: '2026-11-29T00:00:00.000Z',
                  },
                ],
              },
            ],
            currentRun: null,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      return makeBizSimFetchStub(fetchedUrls)(input)
    }

    const { mock } = makeWholeClientMock()
    let createdCounter = 0
    let viewerCreated = false
    mock.load({
      unary: {
        'session/create': (params?: { sessionId?: string }) => {
          if (params?.sessionId) return ok({ sessionId: params.sessionId })
          createdCounter += 1
          return ok({ sessionId: `sess-viewer-${createdCounter}` })
        },
        'session/list': () => ok({
          items: viewerCreated
            ? [
              {
                sessionId: 'sess-viewer-1',
                title: 'Case Viewer',
                displayTitle: 'Case Viewer',
                cwd: '/ws',
                blank: true,
                running: false,
                updatedAt: 0,
              },
            ]
            : [],
        }),
        'session/projections': () => ok({ kind: 'control', asOfSeq: 1, values: {} }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-viewer-1': {
                  asOfSeq: 1,
                  values: { workingDirectory: '/ws/runs/case-alpha' },
                },
              },
            },
          },
        ]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: [
                {
                  workspaceId: 'ws-alpha',
                  path: '/ws',
                  title: 'Alpha Project',
                  sessionIds: ['sess-viewer-1'],
                  createdAt: '2026-11-29T00:00:00.000Z',
                  updatedAt: '2026-11-29T00:00:00.000Z',
                },
              ],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          },
        ]),
      },
    })

    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const t = ctx.locale.bind('bizsim')

      const casesButton = document.querySelector<HTMLElement>('button[aria-label="Cases"]')
      expect(casesButton).toBeTruthy()
      casesButton?.click()
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-case')),
        4000,
        'Cases list renders case-alpha',
      )
      document.querySelector<HTMLElement>('.bsim-case')?.click()
      await waitForCondition(
        () => [...document.querySelectorAll('.bsim-cases-detail button')].some(
          b => b.getAttribute('title') === 'basis/BASIS.md',
        ),
        4000,
        'CaseDetailPane shows Evidence Basis button with basis/BASIS.md tooltip',
      )
      viewerCreated = true
      const basisBtn = [...document.querySelectorAll('.bsim-cases-detail button')].find(
        b => b.getAttribute('title') === 'basis/BASIS.md',
      ) as HTMLButtonElement | undefined
      expect(basisBtn?.textContent ?? '').toMatch(/Evidence Basis|证据依据/)
      basisBtn?.click()
      await waitForCondition(
        () => enterPosts.some(body => body.run === '/ws/runs/case-alpha' && body.mode === 'view'),
        4000,
        'evidence button opens case viewer via /bizsim/session/enter mode=view (BUG-548)',
      )

      expect(ctx.conversation?.blocks).toBeTruthy()
      await ctx.sessions?.refresh?.()
      await waitForCondition(
        () => Boolean(ctx.sessions?.list?.getSnapshot?.()?.byId?.['sess-viewer-1']),
        4000,
        'seed readonly viewer session in snapshot',
      )
      markViewSession('sess-viewer-1', true)
      await waitForCondition(
        () => ctx.conversation?.blocks?.storeFor?.('sess-viewer-1').getSnapshot?.()?.reason === t('viewer.composerBlocked'),
        4000,
        'conversation.blocks locks readonly viewer composer',
      )

      await ctx.uiWorkspace?.openWorkspace('ws-alpha')
      await waitForCondition(
        () => enterPosts.some(body => body.mode === 'reset' && body.workspace === '/ws'),
        4000,
        'openWorkspace resets viewer working directory back to project workspace (BUG-574)',
      )
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('Cases hides workspace pill and non-case noise when empty default-bsim-workspace coexists with one project workspace', async () => {
    const { roster } = await composeBizSimWebRoster()
    const prevFetch = globalThis.fetch
    const defaultWsPath = '/docs/deepseek-harness/default-bsim-workspace'
    const projectAPath = '/ws/project-a'
    const projectBPath = '/ws/project-b'
    let mode: 'single-plus-default' | 'two-projects' = 'single-plus-default'

    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        const cases = mode === 'single-plus-default'
          ? [
            { path: defaultWsPath, isWorkspace: false, runs: [] },
            {
              path: projectAPath,
              isWorkspace: true,
              runs: [{
                isRun: true,
                path: `${projectAPath}/runs/case-one`,
                slug: 'case-one',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Project A launch in Q3?',
                recommendation: 'go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              }],
            },
          ]
          : [
            { path: defaultWsPath, isWorkspace: false, runs: [] },
            {
              path: projectAPath,
              isWorkspace: true,
              runs: [{
                isRun: true,
                path: `${projectAPath}/runs/case-one`,
                slug: 'case-one',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Project A launch in Q3?',
                recommendation: 'go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              }],
            },
            {
              path: projectBPath,
              isWorkspace: true,
              runs: [{
                isRun: true,
                path: `${projectBPath}/runs/case-two`,
                slug: 'case-two',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Project B expand?',
                recommendation: 'conditional_go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              }],
            },
          ]
        return Promise.resolve(new Response(JSON.stringify({ cases, currentRun: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const makeMockWithWorkspaces = (items: Array<{ workspaceId: string; path: string; title: string }>) =>
      RemoteMock.create()
        .load(remoteDefaultResponses)
        .load({
          unary: {
            'session/create': () => ok({ sessionId: 'sess-cases-1' }),
            'session/canOpenWorkspacePath': ok(true),
            'session/workspacePathApplications': ok([]),
          },
          stream: {
            'workspaceFiles/changes': openStream([{ kind: 'ready' }]),
            'session/follow': openStream([]),
            'workspace/follow': openStream([
              {
                type: 'baseline',
                value: {
                  items: items.map(w => ({
                    ...w,
                    sessionIds: [],
                    createdAt: '2026-12-06T00:00:00.000Z',
                    updatedAt: '2026-12-06T00:00:00.000Z',
                  })),
                  archivedSessionIds: [],
                  pinnedSessionIds: [],
                },
              },
            ]),
          },
        })

    let client: TestClient | undefined
    try {
      const mock1 = makeMockWithWorkspaces([
        { workspaceId: 'ws-default', path: defaultWsPath, title: 'BizSim' },
        { workspaceId: 'ws-a', path: projectAPath, title: 'Project A' },
      ])
      client = await startWholeClient({ roster, mock: mock1 })
      const ctx = readWholeClientCtx(client)
      ctx.layout?.selectPanel?.(CASES_ID)
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-case'))
          && (document.body.textContent ?? '').includes('Should Project A launch in Q3?'),
        4000,
        'Cases mounts single project alongside empty default-bsim-workspace',
      )
      expect(document.querySelector('.bsim-case-ws-pill')).toBeNull()
      expect(document.body.textContent ?? '').not.toContain('Other workspaces are not cases')
      expect(document.body.textContent ?? '').not.toContain('另有工作区不是案件')
      await client.dispose()
      client = undefined

      mode = 'two-projects'
      const mock2 = makeMockWithWorkspaces([
        { workspaceId: 'ws-default', path: defaultWsPath, title: 'BizSim' },
        { workspaceId: 'ws-a', path: projectAPath, title: 'Project A' },
        { workspaceId: 'ws-b', path: projectBPath, title: 'Project B' },
      ])
      client = await startWholeClient({ roster, mock: mock2 })
      readWholeClientCtx(client).layout?.selectPanel?.(CASES_ID)
      await waitForCondition(
        () => document.querySelectorAll('.bsim-case').length === 2,
        4000,
        'Cases mounts two project workspaces',
      )
      expect(document.querySelectorAll('.bsim-case-ws-pill').length).toBe(2)
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('Cases hides stale detail preview when filtered out and ignores Escape while a host modal is open', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [
              {
                isRun: true,
                path: '/ws/runs/case-alpha',
                slug: 'case-alpha',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Alpha expand into Europe?',
                recommendation: 'go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-07T00:00:00.000Z',
              },
              {
                isRun: true,
                path: '/ws/runs/case-beta',
                slug: 'case-beta',
                phase: 'closed',
                status: 'closed',
                runType: 'decision_review',
                question: 'Should Beta sunset legacy SKU?',
                recommendation: 'no_go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              },
            ],
          }],
          currentRun: null,
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-alpha', question: 'Should Alpha expand into Europe?', phase: 'reviewed', status: 'reviewed' },
          brief: { recommendation: 'go', verdict: 'Go with staged milestones' },
          readiness: { state: 'ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const workspaces = makeWorkspacesStub([{ workspaceId: 'w1', path: '/ws', title: 'Project' }])
    const { mountEl, root, cleanup } = mountDomContainer()
    let modalEl: HTMLDivElement | null = null
    try {
      root.render(React.createElement(Cases, {
        t,
        workspaces,
        openCase: async () => {},
        renderBriefDocument: briefDocument,
        renderBriefNotReady: briefNotReady,
      }))
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-case').length === 2,
        4000,
        'Cases renders two cards',
      )

      const firstCard = mountEl.querySelectorAll<HTMLElement>('.bsim-case')[0]
      firstCard?.click()
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 2000, 'CaseDetailPane opens')

      modalEl = document.createElement('div')
      modalEl.setAttribute('role', 'dialog')
      document.body.appendChild(modalEl)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await new Promise(r => setTimeout(r, 80))
      expect(mountEl.querySelector('.bsim-cases-detail')).toBeTruthy()

      modalEl.remove()
      modalEl = null
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await waitForCondition(() => !mountEl.querySelector('.bsim-cases-detail'), 2000, 'Escape without modal closes detail')

      mountEl.querySelectorAll<HTMLElement>('.bsim-case')[0]?.click()
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 2000, 'CaseDetailPane re-opens')
      const closedPill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find(btn => (btn.textContent ?? '').includes(ZH['cases.filterClosed'] ?? ''))
      expect(closedPill).toBeTruthy()
      closedPill?.click()
      await waitForCondition(() => !mountEl.querySelector('.bsim-cases-detail'), 2000, 'filtering out selected case hides CaseDetailPane')

      const allPill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find(btn => (btn.textContent ?? '').includes(ZH['cases.filterAll'] ?? ''))
      allPill?.click()
      await new Promise(r => setTimeout(r, 80))
      expect(mountEl.querySelector('.bsim-cases-detail')).toBeNull()
    } finally {
      if (modalEl) modalEl.remove()
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('fast-check deterministic state-machine fuzzing preserves Cases filter/detail, Escape, and error-truthfulness invariants', async () => {
    resetStore()
    resetSettings()
    const prevFetch = globalThis.fetch
    const casesPayload = {
      cases: [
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
              question: 'Should we launch enterprise tier?',
              recommendation: 'go',
              ready: 'ready',
              session: 'unlinked',
              updatedAt: '2026-12-07T01:00:00Z',
            },
            {
              isRun: true,
              path: '/ws/runs/case-beta',
              slug: 'case-beta',
              phase: 'closed',
              status: 'closed',
              runType: 'quick_review',
              question: 'Should we cut legacy tier?',
              recommendation: 'no_go',
              ready: 'ready',
              session: 'unlinked',
              updatedAt: '2026-12-07T02:00:00Z',
            },
          ],
        },
      ],
      currentRun: null,
    }
    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify(casesPayload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
      }
      if (url.includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-alpha', question: 'Should we launch enterprise tier?', phase: 'reviewed', status: 'reviewed' },
          brief: { recommendation: 'go', verdict: 'Conditional go with pilot cap' },
          readiness: { state: 'ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/run-settings') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify({ error: 'simulated 500' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const workspaces = makeWorkspacesStub([{ workspaceId: 'w1', path: '/ws', title: 'Project' }])
    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const renderCases = (locale: 'zh' | 'en') => {
        const dict = locale === 'zh' ? ZH : EN
        const t = (key: string) => dict[key] ?? key
        root.render(React.createElement(Cases, {
          t,
          workspaces,
          openCase: async () => {},
          renderBriefDocument: briefDocument,
          renderBriefNotReady: briefNotReady,
        }))
      }

      renderCases('zh')
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-case').length === 2,
        4000,
        'Cases list hydrates for fast-check',
      )

      type Action =
        | { kind: 'filter'; filter: 'all' | 'closed' }
        | { kind: 'locale'; locale: 'zh' | 'en' }
        | { kind: 'escape'; withModal: boolean }
        | { kind: 'selectFirst' }
        | { kind: 'saveFail' }

      const actionArb = fc.oneof(
        fc.record({ kind: fc.constant('filter' as const), filter: fc.constantFrom('all' as const, 'closed' as const) }),
        fc.record({ kind: fc.constant('locale' as const), locale: fc.constantFrom('zh' as const, 'en' as const) }),
        fc.record({ kind: fc.constant('escape' as const), withModal: fc.boolean() }),
        fc.constant({ kind: 'selectFirst' as const }),
        fc.constant({ kind: 'saveFail' as const }),
      )

      await fc.assert(
        fc.asyncProperty(fc.array(actionArb, { minLength: 4, maxLength: 10 }), async (actions: Action[]) => {
          let activeLocale: 'zh' | 'en' = 'zh'
          let activeFilter: 'all' | 'closed' = 'all'
          for (const action of actions) {
            if (action.kind === 'locale') {
              activeLocale = action.locale
              renderCases(action.locale)
            } else if (action.kind === 'filter') {
              activeFilter = action.filter
              const dict = activeLocale === 'zh' ? ZH : EN
              const want = action.filter === 'closed' ? (dict['cases.filterClosed'] ?? '') : (dict['cases.filterAll'] ?? '')
              const pill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
                .find(btn => (btn.textContent ?? '').includes(want))
              pill?.click()
            } else if (action.kind === 'selectFirst') {
              const row = mountEl.querySelector<HTMLElement>('.bsim-case')
              row?.click()
            } else if (action.kind === 'escape') {
              let modal: HTMLDivElement | null = null
              if (action.withModal) {
                modal = document.createElement('div')
                modal.setAttribute('role', 'dialog')
                document.body.appendChild(modal)
              }
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
              modal?.remove()
            } else if (action.kind === 'saveFail') {
              const saved = await saveSettingsDraft('/ws', {
                pace: 'fast',
                pace_text: '',
                evidence: 'auto',
                evidence_text: '',
                output: 'auto',
                output_text: '',
                locale: activeLocale,
              }).catch(() => ({ ok: false }))
              expect((saved as { ok?: boolean } | null)?.ok).not.toBe(true)
            }
            await new Promise(r => setTimeout(r, 10))

            if (activeFilter === 'closed') {
              const detailText = mountEl.querySelector('.bsim-cases-detail')?.textContent ?? ''
              expect(detailText).not.toContain('Should we launch enterprise tier?')
            }
            const visibleCards = [...mountEl.querySelectorAll('.bsim-case')].map(el => el.textContent ?? '')
            for (const text of visibleCards) {
              expect(text).not.toMatch(/\bcase-(?:alpha|beta)\b/)
            }
          }
        }),
        { seed: 20261207, numRuns: 12 },
      )
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetSettings()
      resetStore()
    }
  })

  it('openCase archives newly created blank session when enter fails or a newer openCase supersedes it', async () => {
    resetStore()
    const prevFetch = globalThis.fetch
    let client: TestClient | undefined
    try {
      const archived: string[] = []
      let armed = false
      let nextCreated = 0
      const resolvers: Array<(id: string) => void> = []
      const openedSessions: string[] = []
      const { mock } = makeWholeClientMock()
      mock.load({
        unary: {
          'session/list': ok({ items: [] }),
          'session/create': () => {
            if (!armed) return ok({ sessionId: 'sess-boot-0' })
            const idx = ++nextCreated
            if (idx === 1) {
              return new Promise((resolve) => {
                resolvers.push((id) => { resolve(ok({ sessionId: id })) })
              })
            }
            return ok({ sessionId: `session-new-${idx}` })
          },
          'session/archive': (params?: { sessionId?: string }) => {
            if (params?.sessionId) archived.push(params.sessionId)
            return ok({})
          },
          'workspace/archiveSession': (params?: { sessionId?: string }) => {
            if (params?.sessionId && !archived.includes(params.sessionId)) archived.push(params.sessionId)
            return ok({ archivedSessionIds: [...archived] })
          },
        },
        stream: {
          'workspace/follow': openStream([
            {
              type: 'baseline',
              value: {
                items: [{
                  workspaceId: 'ws-1',
                  path: '/ws',
                  title: 'WS',
                  sessionIds: [],
                  createdAt: '2026-12-07T00:00:00.000Z',
                  updatedAt: '2026-12-07T00:00:00.000Z',
                }],
                archivedSessionIds: [],
                pinnedSessionIds: [],
              },
            },
          ]),
        },
      })
      let enterShouldFail = false
      globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
        const url = requestUrl(input)
        if (url.includes('bizsim/session/enter')) {
          if (enterShouldFail) {
            return Promise.resolve(new Response(
              JSON.stringify({ error: 'enter refused' }),
              { status: 500, headers: { 'content-type': 'application/json' } },
            ))
          }
          return Promise.resolve(new Response(
            JSON.stringify({ run: '/ws/runs/case-b', retired: [] }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ))
        }
        return makeBizSimFetchStub([])(input)
      }

      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      await waitForCondition(
        () => Boolean(ctx.workspaces?.list?.getSnapshot?.()?.items?.some(w => (w.workspaceId ?? w.id) === 'ws-1')),
        4000,
        'workspace ws-1 hydrated in real Cordis context',
      )
      const uiWs = ctx.uiWorkspace
      if (!uiWs?.openSession) throw new Error('expected uiWorkspace.openSession service')
      const origOpenSession = uiWs.openSession.bind(uiWs)
      uiWs.openSession = (id: string) => {
        openedSessions.push(id)
        origOpenSession(id)
      }
      try {
        armed = true
        const p1 = openCase(ctx.raw, 'ws-1', '/ws/runs/case-a', { view: true, workspacePath: '/ws' })
        const p2 = openCase(ctx.raw, 'ws-1', '/ws/runs/case-b', { view: true, workspacePath: '/ws' })
        const res2 = await p2
        expect(res2).toBe('session-new-2')
        resolvers[0]?.('session-new-1')
        const res1 = await p1
        expect(res1).toEqual({ superseded: true })
        await waitForCondition(() => archived.includes('session-new-1'), 2000, 'superseded session archived')
        expect(openedSessions).toEqual(['session-new-2'])

        enterShouldFail = true
        await expect(openCase(ctx.raw, 'ws-1', '/ws/runs/case-c', { view: true, workspacePath: '/ws' })).rejects.toThrow(/enter refused/)
        await waitForCondition(() => archived.includes('session-new-3'), 2000, 'failed-enter session archived')
      } finally {
        uiWs.openSession = origOpenSession
      }
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('Cases mobile detail pane surfaces openError visibly at 390px when master is hidden', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-m1',
              isRun: true,
              slug: 'case-m1',
              question: 'Mobile open failure visibility test?',
              phase: 'reviewed',
              updatedAt: '2026-12-07T00:00:00Z',
              ready: 'ready',
              session: 'unlinked',
              sessionId: null,
              pending: null,
              error: null,
            }],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-m1', path: '/ws/runs/case-m1', phase: 'reviewed', question: 'Mobile open failure visibility test?' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
          process: { steps: [] },
          final: { exists: false },
          legacy: false,
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const workspaces = makeWorkspacesStub([{ workspaceId: 'ws-1', id: 'ws-1', path: '/ws', title: 'Workspace' }])
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        sessionId: 'sess-mobile',
        workspaces,
        openCase: async () => { throw new Error('enter-boom-390') },
        renderBriefDocument: briefDocument,
        renderBriefNotReady: briefNotReady,
      }))

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-case')), 3000, 'Cases card renders')
      mountEl.querySelector<HTMLElement>('.bsim-case')?.click()
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 3000, 'CaseDetailPane opens')

      const detailBtn = mountEl.querySelector<HTMLButtonElement>('.bsim-cases-detail-head button')
      expect(detailBtn).toBeTruthy()
      detailBtn?.click()

      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-cases-detail .bsim-cases-detail-error')),
        3000,
        'CaseDetailPane renders .bsim-cases-detail-error when openCase fails',
      )
      const detailErr = mountEl.querySelector('.bsim-cases-detail .bsim-cases-detail-error')
      expect(detailErr?.getAttribute('role')).toBe('alert')
      expect(detailErr?.textContent ?? '').toContain('enter-boom-390')
      expect(SURFACE_CSS).toMatch(/@media\s*\(min-width:\s*821px\)\s*\{\s*\.bsim-cases-detail-error\s*\{\s*display:\s*none;/)
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('Cases isolates unreadable cases from Active and CaseDetailPane attributes failing artifact without firing HTTP 400 projection', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    const projectionRequests: string[] = []

    const badStateRow = {
      path: '/ws/runs/case-bad-state',
      isRun: true,
      slug: 'case-bad-state',
      question: null,
      phase: null,
      updatedAt: '2026-12-07T00:00:00Z',
      ready: null,
      session: 'unlinked',
      sessionId: null,
      pending: null,
      error: 'state.json: Unexpected token { in JSON',
    }
    const badDecisionsRow = {
      path: '/ws/runs/case-bad-dec',
      isRun: true,
      slug: 'case-bad-dec',
      question: null,
      phase: null,
      updatedAt: '2026-12-07T01:00:00Z',
      ready: null,
      session: 'unlinked',
      sessionId: null,
      pending: null,
      error: 'decisions/DECISIONS.md: corrupt ledger header',
    }
    const goodActiveRow = {
      path: '/ws/runs/case-good',
      isRun: true,
      slug: 'case-good',
      question: 'Healthy active case question',
      phase: 'simulated',
      updatedAt: '2026-12-07T02:00:00Z',
      ready: 'not_ready',
      session: 'unlinked',
      sessionId: null,
      pending: null,
      error: null,
    }

    const grouped = groupCases([
      {
        workspace: { workspaceId: 'w1', title: 'WS', path: '/ws' },
        row: {
          path: '/ws/runs/case-bad-state',
          isRun: true,
          slug: 'case-bad-state',
          updatedAt: '2026-12-07T00:00:00Z',
          session: 'unlinked',
          error: 'state.json: Unexpected token { in JSON',
        },
      },
      {
        workspace: { workspaceId: 'w1', title: 'WS', path: '/ws' },
        row: {
          path: '/ws/runs/case-good',
          isRun: true,
          slug: 'case-good',
          question: 'Healthy active case question',
          phase: 'simulated',
          updatedAt: '2026-12-07T02:00:00Z',
          ready: 'not_ready',
          session: 'unlinked',
        },
      },
    ], '')
    expect(grouped.active.map(x => x.row.slug)).toEqual(['case-good'])
    expect(grouped.unreadable.map(x => x.row.slug)).toEqual(['case-bad-state'])

    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [badStateRow, badDecisionsRow, goodActiveRow],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/projection')) {
        projectionRequests.push(url)
        return Promise.resolve(new Response(
          JSON.stringify({ error: 'corrupt', code: 'error' }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        ))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const workspaces = makeWorkspacesStub([{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS' }])
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        sessionId: 'sess-unread',
        workspaces,
        renderBriefDocument: briefDocument,
        renderBriefNotReady: briefNotReady,
      }))
      await waitForCondition(() => mountEl.querySelectorAll('.bsim-case').length === 3, 3000, 'all 3 cases render')

      const sectionHeadings = Array.from(mountEl.querySelectorAll('.bsim-section-title')).map(el => el.textContent ?? '')
      expect(sectionHeadings).toContain(ZH['cases.unreadableGroup'])

      const activePill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find(b => (b.textContent ?? '') === ZH['cases.filterActive'])
      activePill?.click()
      await waitForCondition(() => mountEl.querySelectorAll('.bsim-case').length === 1, 2000, 'Active filter hides unreadable rows')
      expect(mountEl.querySelector('.bsim-case')?.textContent ?? '').toContain('Healthy active case question')

      const allPill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find(b => (b.textContent ?? '') === ZH['cases.filterAll'])
      allPill?.click()
      await waitForCondition(() => mountEl.querySelectorAll('.bsim-case').length === 3, 2000, 'All restores 3 rows')

      const decCard = Array.from(mountEl.querySelectorAll<HTMLElement>('.bsim-case'))
        .find(el => (el.textContent ?? '').includes('decisions/DECISIONS.md'))
      expect(decCard).toBeTruthy()
      decCard?.click()
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 2000, 'Detail pane opens for unreadable DECISIONS row')
      await new Promise(r => setTimeout(r, 40))

      expect(projectionRequests).toEqual([])
      const detailText = mountEl.querySelector('.bsim-cases-detail')?.textContent ?? ''
      expect(detailText).toContain(ZH['cases.unreadableDecisionsHint'])
      expect(detailText).not.toContain(ZH['cases.pendingQuestion'])
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('Cases empty state shows single primary CTA honoring registered custom workspace and hides workspace-not-a-case jargon', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/custom/project-empty',
            isWorkspace: false,
            runs: [],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/workspace')) {
        return Promise.resolve(new Response(
          JSON.stringify({ defaultWorkspaceName: 'default-bsim-workspace' }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      let newSimCalls = 0
      let defaultWsCalls = 0
      const workspaces = makeWorkspacesStub([{ workspaceId: 'ws-custom', id: 'ws-custom', path: '/custom/project-empty', title: 'CustomEmptyProject' }])
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        sessionId: 'sess-empty-custom',
        workspaces,
        onNewSimulation: async () => { newSimCalls += 1 },
        onUseDefaultWorkspace: async () => { defaultWsCalls += 1 },
        renderBriefDocument: briefDocument,
        renderBriefNotReady: briefNotReady,
      }))

      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['cases.startFirst'] ?? ''), 3000, 'Cases empty state renders startFirst')
      const buttons = Array.from(mountEl.querySelectorAll('button'))
      const startFirstButtons = buttons.filter(b => (b.textContent ?? '').includes(ZH['cases.startFirst'] ?? ''))
      const newSessionButtons = buttons.filter(b => (b.textContent ?? '').includes(ZH['cases.newSession'] ?? ''))
      expect(startFirstButtons).toHaveLength(1)
      expect(newSessionButtons).toHaveLength(0)
      expect(mountEl.textContent ?? '').not.toContain(ZH['cases.notRun'])

      startFirstButtons[0]?.click()
      await waitForCondition(() => newSimCalls === 1, 2000, 'empty state CTA invokes onNewSimulation for custom workspace')
      expect(defaultWsCalls).toBe(0)
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('CaseDetailPane document links route via openWithDoc without calling unmounted sidebarRight.openResource', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-doc-nav',
              isRun: true,
              slug: 'case-doc-nav',
              question: 'Navigate doc from Cases detail preview cleanly?',
              phase: 'reviewed',
              updatedAt: '2026-12-07T00:00:00Z',
              ready: 'ready',
              session: 'linked',
              sessionId: 'sess-linked-nav',
              pending: null,
              error: null,
            }],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-doc-nav', path: '/ws/runs/case-doc-nav', phase: 'reviewed', question: 'Navigate doc from Cases detail preview cleanly?' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          final: { exists: true, path: 'deliverables/FINAL.md' },
          legacy: false,
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const openDocCalls: unknown[] = []
      const openCaseCalls: Array<{ wsId: unknown; rpath: unknown; opts?: { openDoc?: string } | undefined }> = []
      const workspaces = makeWorkspacesStub()
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        sessionId: 'sess-cases',
        workspaces,
        openDocument: (sid, rpath, rel) => {
          openDocCalls.push({ sid, rpath, rel })
          return true
        },
        openCase: async (wsId, rpath, opts) => {
          openCaseCalls.push({ wsId, rpath, opts: opts ?? undefined })
          return 'sess-linked-nav'
        },
        renderBriefDocument: briefDocument,
        renderBriefNotReady: briefNotReady,
      }))

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-case')), 3000, 'Cases card renders')
      mountEl.querySelector<HTMLElement>('.bsim-case')?.click()
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail a.bsim-link')), 3000, 'FINAL link renders in CaseDetailPane')

      const finalLink = mountEl.querySelector<HTMLAnchorElement>('.bsim-cases-detail a.bsim-link')
      expect(finalLink).toBeTruthy()
      finalLink?.click()
      await waitForCondition(() => openCaseCalls.length === 1, 2000, 'CaseDetailPane routes FINAL click via openCase/openWithDoc')
      expect(openDocCalls).toEqual([])
      expect(openCaseCalls[0]?.opts?.openDoc).toBe('deliverables/FINAL.md')

      const prevWarn = console.warn
      const warnings: string[] = []
      console.warn = (...args: unknown[]) => {
        warnings.push(args.map(a => (a instanceof Error ? a.message : String(a))).join(' '))
      }
      let raceClient: TestClient | undefined
      try {
        const { mock } = makeWholeClientMock()
        mock.load({
          unary: {
            'session/list': ok({
              items: [{
                sessionId: 'sess-race-022',
                title: 'Race Session',
                displayTitle: 'Race Session',
                cwd: '/ws',
                blank: false,
                running: false,
                updatedAt: 0,
              }],
            }),
            'session/projections': () => ok({
              kind: 'control',
              asOfSeq: 1,
              values: { workingDirectory: '/ws/runs/case-doc-nav', agentPreset: 'lead' },
            }),
          },
          stream: {
            'session/control': openStream([{
              type: 'baseline',
              value: {
                projections: {
                  'sess-race-022': {
                    asOfSeq: 1,
                    values: { workingDirectory: '/ws/runs/case-doc-nav', agentPreset: 'lead' },
                  },
                },
              },
            }]),
            'workspace/follow': openStream([{
              type: 'baseline',
              value: {
                items: [{
                  workspaceId: 'w1',
                  path: '/ws',
                  title: 'WS',
                  sessionIds: ['sess-race-022'],
                  createdAt: '2026-12-07T00:00:00.000Z',
                  updatedAt: '2026-12-07T00:00:00.000Z',
                }],
                archivedSessionIds: [],
                pinnedSessionIds: [],
              },
            }]),
          },
        })
        raceClient = await startWholeClient({ mock })
        const raceCtx = readWholeClientCtx(raceClient)
        await waitForCondition(
          () => Boolean(raceCtx.sessions?.list?.getSnapshot?.()?.byId?.['sess-race-022'])
            && Boolean(raceCtx.workspaces?.list?.getSnapshot?.()?.items?.some(w => (w.workspaceId ?? w.id) === 'w1')),
          4000,
          'sess-race-022 hydrated in real Cordis context',
        )
        const sr = raceCtx.sidebarRight
        const uiWs = raceCtx.uiWorkspace
        if (!sr?.openResource || !uiWs?.openSession) throw new Error('expected real sidebarRight.openResource and uiWorkspace.openSession services')
        const origOpenTab = sr.openTab.bind(sr)
        const origOpenResource = sr.openResource.bind(sr)
        const origOpenSession = uiWs.openSession.bind(uiWs)
        const mountedDesc = Object.getOwnPropertyDescriptor(sr, 'mounted')
          ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(sr), 'mounted')
        let adopted = false
        let tabAttempts = 0
        let resourceAttempts = 0
        const openedResources: string[] = []
        Object.defineProperty(sr, 'mounted', {
          configurable: true,
          value: { getSnapshot: () => 'sess-race-022', subscribe: () => () => {} },
        })
        sr.openTab = () => {
          tabAttempts += 1
          if (!adopted) throw new Error('sidebarRight: no session surface is mounted')
        }
        sr.openResource = (addr: string) => {
          resourceAttempts += 1
          if (!adopted) throw new Error('sidebarRight: no session surface is mounted')
          openedResources.push(addr)
        }
        uiWs.openSession = () => {}
        try {
          setTimeout(() => { adopted = true }, 25)
          await openCase(raceCtx.raw, 'w1', '/ws/runs/case-doc-nav', {
            view: true,
            sessionId: 'sess-race-022',
            openDoc: 'deliverables/FINAL.md',
          })
          await waitForCondition(() => openedResources.length === 1, 2000, 'adopted session surface opens document on retry')
          expect(tabAttempts).toBeGreaterThanOrEqual(2)
          adopted = false
          const preResAttempts = resourceAttempts
          setTimeout(() => { adopted = true }, 25)
          await openCase(raceCtx.raw, 'w1', '/ws/runs/case-doc-nav', {
            view: true,
            sessionId: 'sess-race-022',
            openDoc: 'basis/BASIS.md',
          })
          await waitForCondition(
            () => openedResources.length === 2,
            2000,
            'already-auto-opened session still opens second doc quietly after adopt',
          )
          expect(resourceAttempts).toBeGreaterThan(preResAttempts + 1)
          expect(warnings.filter(w => w.includes('openResource fallback'))).toEqual([])
        } finally {
          if (mountedDesc) Object.defineProperty(sr, 'mounted', mountedDesc)
          sr.openTab = origOpenTab
          sr.openResource = origOpenResource
          uiWs.openSession = origOpenSession
        }

        expect(openCaseDocument({
          mounted: { getSnapshot: () => 'sess-race-022' },
          openResource: () => { throw new Error('sidebarRight: no session surface is mounted') },
        }, 'sess-race-022', '/ws/runs/case-doc-nav', 'deliverables/FINAL.md', { quietUnmounted: false })).toBe(false)
        expect(openCaseDocument({
          mounted: { getSnapshot: () => 'sess-race-022' },
          openResource: () => { throw new Error('resource rejected') },
        }, 'sess-race-022', '/ws/runs/case-doc-nav', 'deliverables/FINAL.md', { quietUnmounted: true })).toBe(false)
        expect(warnings.filter(w => w.includes('openResource fallback'))).toHaveLength(2)
      } finally {
        await raceClient?.dispose()
        console.warn = prevWarn
      }
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current', async () => {
    const prevFetch = globalThis.fetch
    const prevAct: unknown = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
    const { mountEl, root, cleanup } = mountDomContainer()
    const base = '/tmp/bsim-current-run-whole'
    const workspace = { workspaceId: 'ws-cur', id: 'ws', path: base, title: 'WS' }
    const workspaces = {
      list: { getSnapshot: () => ({ phase: 'ready', items: [workspace] }), subscribe: () => () => {} },
    }
    const runs = [
      { slug: 'case-a', path: `${base}/runs/case-a`, sessionId: 'session-1', session: 'linked', updatedAt: '2026-01-01T00:00:00Z', phase: 'intake', ready: { ok: false } },
      { slug: 'case-b', path: `${base}/runs/case-b`, sessionId: 'session-other', session: 'linked', updatedAt: '2026-01-02T00:00:00Z', phase: 'intake', ready: { ok: false } },
    ]
    const renderWith = async (bound: boolean): Promise<string[]> => {
      resetStore()
      globalThis.fetch = async () => new Response(JSON.stringify({
        currentRun: bound ? `${base}/runs/case-b` : null,
        cases: [{ path: base, isWorkspace: true, runs }],
      }), { status: 200, headers: { 'content-type': 'application/json' } })
      await React.act(async () => {
        root.render(React.createElement(Cases, {
          key: bound ? 'bound' : 'unbound',
          t: (k: string) => k,
          sessionId: 'session-1',
          useSessions: ((select: (s: unknown) => unknown) => select({ byId: { 'session-1': { cwd: base } } })) as never,
          workspaces,
        }))
      })
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-case').length === 2,
        4000,
        'Cases renders both cards',
      )
      return [...mountEl.querySelectorAll('.bsim-case')]
        .filter(el => el.classList.contains('bsim-case--current') || el.getAttribute('data-current') === 'true' || (el.textContent ?? '').includes('cases.current'))
        .map(el => el.getAttribute('title') ?? el.querySelector('[title]')?.getAttribute('title') ?? el.textContent ?? '')
    }
    try {
      const boundHits = await renderWith(true)
      expect(boundHits).toHaveLength(1)
      expect(boundHits[0]).toContain('case-b')
      const unboundHits = await renderWith(false)
      expect(unboundHits).toHaveLength(0)
    } finally {
      await React.act(async () => { cleanup() })
      Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevAct)
      globalThis.fetch = prevFetch
      resetStore()
    }
  })
})
