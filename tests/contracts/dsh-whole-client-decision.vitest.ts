import { describe, it, expect } from 'vitest'
import * as React from 'react'
import type { SessionInputShell } from '../../vendor/dsh/packages/client/ui-conversation/lib/types/client/input/facade.js'
import { PartialArguments } from '../../vendor/dsh/packages/util/values/lib/types/partial-json.js'
import type { TestClient } from '../../vendor/dsh/packages/test-support/client-runtime/lib/types/assembly/index.js'
import { ok, openStream } from '../../vendor/dsh/packages/test-support/remote-mock/lib/types/index.js'
import { resumePendingCaseInChat } from '../../packages/bizsim-pack/src/client/contract/actions.ts'
import { CockpitHub } from '../../packages/bizsim-pack/src/client/contract/cockpit-hub.tsx'
import { CASES_ID, KIND } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { openCockpitTab } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { BizSimHeroMark } from '../../packages/bizsim-pack/src/client/contract/helpers.tsx'
import { ImportFolderEntry, importFolderForSession, resetIntakeState } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'
import { EvidenceFooter, FinalLink } from '../../packages/bizsim-pack/src/client/contract/primitives.tsx'
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'
import { resetStore, retainDecisionView, setConnectionConnected, setSessionUserQuestions } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import { fill } from '../../packages/bizsim-pack/src/client/contract/style.ts'
import type { ProjectionData, SessionsSnapshot, Translator } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { deriveCaseViewModel } from '../../packages/bizsim-pack/src/client/contract/view-model.ts'
import { markViewSession } from '../../packages/bizsim-pack/src/client/contract/viewer-lock.ts'
import { CaseProgressDock, DeliverableTurnCard, SessionHeaderChip, SessionRowHover } from '../../packages/bizsim-pack/src/client/ambient/ambient.tsx'
import { Cases } from '../../packages/bizsim-pack/src/client/cases/cases.tsx'
import { briefDocument, briefNotReady, gateFileNames } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
import { DecisionView, WhatIfLab, decisionDocument } from '../../packages/bizsim-pack/src/client/decision/decision-studio.tsx'
import { CaseDocActions } from '../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx'
import { EXPERT_TOOL_NAMES, ExpertToolCard } from '../../packages/bizsim-pack/src/client/expert/tool-views.tsx'
import { HeroOptionsEntry, QuickstartDock, resetQuickstartState } from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx'
import {
  createTestInputShell,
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

describe('Whole-Client DSH Web + BizSim decision, cockpit tabs, readonly viewers & ambient flows', () => {
  installWholeClientTestHooks()

  it('exercises real DSH slash commands (/bizsim cases, /pace pre-hydration), real InputFacade folder import, ExpertToolCard icons/runPath, WhatIfLab case switch, and missing-readiness degradation', async () => {
    const prevFetch = globalThis.fetch
    const postedBodies: Array<{ url: string; body: Record<string, unknown> }> = []
    const fetchedUrls: string[] = []

    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      fetchedUrls.push(url)
      if (init?.method === 'POST' && typeof init.body === 'string') {
        postedBodies.push({ url, body: JSON.parse(init.body) as Record<string, unknown> })
      }
      if (url.includes('bizsim/intake/import')) {
        return Promise.resolve(new Response(
          JSON.stringify({
            ok: true,
            sourceName: 'bp-folder',
            inboxDir: '/ws/runs/_inbox-01',
            manifestRel: 'runs/_inbox-01/manifest.json',
            summary: { converted: 2, scannedPdf: 0, skipped: 0 },
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ))
      }
      if (url.includes('bizsim/run-settings') && init?.method === 'POST') {
        const body = (typeof init.body === 'string' ? JSON.parse(init.body) : {}) as {
          pace?: string
          evidence?: string
          output?: string
        }
        return Promise.resolve(new Response(
          JSON.stringify({
            settings: { pace: body.pace ?? 'auto', evidence: body.evidence ?? 'strict', output: body.output ?? 'memo', locale: null },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      if (url.includes('bizsim/projection') && url.includes('sess-intake-1')) {
        return Promise.resolve(new Response(
          JSON.stringify({ run: null, errors: [], missing: [] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      return makeBizSimFetchStub(fetchedUrls)(input)
    }

    const { mock } = makeWholeClientMock()
    mock.unary('directoryPicker/pick', () => ok('/external/bp-folder'))
    let client: TestClient | undefined
    let inputShell: SessionInputShell | undefined
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const t = ctx.locale.bind('bizsim')

      const commandUi = ctx.commandUi
      expect(commandUi).toBeTruthy()
      const bizsimCmd = commandUi?.live?.contributions?.get('bizsim')
      expect(bizsimCmd?.ui).toBeTruthy()
      expect(typeof ctx.layout?.selectPanel).toBe('function')
      expect(ctx.layout?.openMainPanel).toBeUndefined()
      await bizsimCmd?.ui?.onSelect({ id: 'cases', label: 'Cases' })
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-cases-master')),
        4000,
        'slash /bizsim cases switches real layout to Cases hub',
      )
      expect(document.querySelector('.bsim-cases-master')).toBeTruthy()

      const paceCmd = commandUi?.live?.contributions?.get('pace')
      expect(paceCmd?.ui).toBeTruthy()
      await paceCmd?.ui?.onSelect({ id: 'fast', label: 'Fast' }, { sessionId: 'sess-unhydrated', cwd: '/ws-unhydrated' })
      const pacePost = postedBodies.find(entry => entry.url.includes('bizsim/run-settings') && entry.body.workspace === '/ws-unhydrated')
      expect(pacePost).toBeTruthy()
      const paceSettings = (pacePost?.body.settings ?? {}) as Record<string, unknown>
      expect(paceSettings.pace).toBe('fast')
      expect(paceSettings.evidence).toBeUndefined()
      expect(paceSettings.output).toBeUndefined()

      resetIntakeState()
      resetQuickstartState()
      const testInput = createTestInputShell(client)
      inputShell = testInput.shell
      inputShell.actions.setDraft('Keep my existing question\n')
      const realInputActions = testInput.actions

      ctx.layout?.selectPanel?.('conversation')
      await waitForCondition(
        () => !document.querySelector('.bsim-cases-master'),
        4000,
        'return to conversation main panel before HeroOptionsEntry Cases CTA click',
      )

      const triggerImport = () => {
        void importFolderForSession({
          ctx: ctx.raw,
          sessionId: 'sess-intake-1',
          workspace: '/ws',
          inputActions: realInputActions,
          t,
        })
      }
      const workspaces = makeWorkspacesStub([{ workspaceId: 'ws-alpha', path: '/ws', title: 'Alpha Project' }])
      const intakeSession = {
        id: 'sess-intake-1',
        sessionId: 'sess-intake-1',
        cwd: '/ws',
        blank: true,
        projectionValues: { agentPreset: 'lead' },
      }
      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(HeroOptionsEntry, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            workspaces,
            session: intakeSession,
            onOpenCases: () => ctx.layout?.selectPanel?.(CASES_ID),
            onOpenSettings: () => { if (ctx.sidebarRight) openCockpitTab(ctx.sidebarRight, 'settings') },
          }),
          React.createElement(QuickstartDock, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            session: intakeSession,
            input: { draft: '' },
            inputActions: realInputActions,
            onOpenCases: () => ctx.layout?.selectPanel?.(CASES_ID),
            onImportFolder: triggerImport,
          }),
          React.createElement(ImportFolderEntry, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            session: intakeSession,
            onImportFolder: triggerImport,
          }),
        ),
      )
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-v7-card').length === 3
          && !mountEl.querySelector('button.bsim-toolbar-entry')
          && [...mountEl.querySelectorAll('.bsim-hero-options button')].some(btn => (btn.textContent ?? '').includes('Alpha')),
        4000,
        'UX v7 cards + mutual exclusion + HeroOptionsEntry mount',
      ).catch(() => {})
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-v7-card').length === 3
          && !mountEl.querySelector('button.bsim-toolbar-entry')
          && [...mountEl.querySelectorAll('.bsim-hero-options button')].some(
            btn => /Cases|历史案件|Pace|推演节奏/.test(btn.textContent ?? ''),
          ),
        4000,
        'HeroOptionsEntry and UX v7 cards mount',
      )
      expect([...mountEl.querySelectorAll('button')].some(btn => (btn.textContent ?? '').includes(t('intake.action.sampleBrief')))).toBe(false)
      const casesShortcutBtn = [...mountEl.querySelectorAll<HTMLButtonElement>('.bsim-hero-options button')].find(
        btn => /Cases\s*\(|历史案件/.test(btn.textContent ?? ''),
      )
      expect(casesShortcutBtn).toBeTruthy()
      casesShortcutBtn?.click()
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-cases-master')),
        4000,
        'HeroOptionsEntry Cases link opens Cases via real layout.selectPanel',
      )

      // Typing/restoring a draft collapses the 3-card empty guide into the neutral cue and reveals ImportFolderEntry
      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(HeroOptionsEntry, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            workspaces,
            session: intakeSession,
            onOpenCases: () => ctx.layout?.selectPanel?.(CASES_ID),
            onOpenSettings: () => { if (ctx.sidebarRight) openCockpitTab(ctx.sidebarRight, 'settings') },
          }),
          React.createElement(QuickstartDock, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            session: intakeSession,
            input: { draft: 'Keep my existing question' },
            inputActions: realInputActions,
            onOpenCases: () => ctx.layout?.selectPanel?.(CASES_ID),
            onImportFolder: triggerImport,
          }),
          React.createElement(ImportFolderEntry, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            session: intakeSession,
            onImportFolder: triggerImport,
          }),
        ),
      )
      await waitForCondition(
        () => !mountEl.querySelector('.bsim-v7-cards') && Boolean(mountEl.querySelector('button.bsim-toolbar-entry')),
        4000,
        'QuickstartDock collapsed on draft and ImportFolderEntry revealed',
      )
      const importBtn = mountEl.querySelector<HTMLButtonElement>('button.bsim-toolbar-entry')
      expect(importBtn).toBeTruthy()
      importBtn?.click()
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-intake-cue--ready')) && (mountEl.textContent ?? '').includes('bp-folder'),
        4000,
        'folder import feedback stays visible after QuickstartDock dismiss via real ImportFolderEntry + RemoteMock (BUG-427)',
      )
      const liveDraft = inputShell.state.getSnapshot().draft
      expect(liveDraft).toContain('Keep my existing question')
      expect(liveDraft).toContain('runs/_inbox-01/manifest.json')

      const openedArtifacts: string[] = []
      root.render(
        React.createElement(
          'div',
          null,
          ...EXPERT_TOOL_NAMES.map(roleName =>
            React.createElement(ExpertToolCard, {
              key: roleName,
              t,
              toolName: roleName,
              sessionId: 'sess-alpha-1',
              runPath: '/ws/runs/case-alpha',
              block: {
                kind: 'tool-result',
                isError: false,
                call: { args: { description: `Run ${roleName}`, prompt: 'Inspect runs/case-alpha/basis/BASIS.md' } },
                content: [],
              },
              openFile: (filePath: string) => { openedArtifacts.push(filePath) },
            }),
          ),
        ),
      )
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-expert-card').length === 4,
        4000,
        'all 4 ExpertToolCard roles mount',
      )
      const cards = [...mountEl.querySelectorAll('.bsim-expert-card')]
      for (const card of cards) {
        expect(card.querySelector('svg')).toBeTruthy()
      }
      const firstOpenBtn = cards[0]?.querySelector('button')
      expect(firstOpenBtn).toBeTruthy()
      firstOpenBtn?.click()
      expect(openedArtifacts).toEqual(['/ws/runs/case-alpha/basis/BASIS.md'])

      const makeStudio = (cash: number, burn: number) => ({
        basis: {
          items: [
            { id: 'B-1', label: 'Cash', value: String(cash), unit: 'EUR', range: `${cash * 0.5}..${cash * 1.5}` },
            { id: 'B-2', label: 'Burn', value: String(burn), unit: 'EUR', range: `${burn * 0.5}..${burn * 1.5}` },
          ],
        },
        sources: [],
        model: {
          numericBasis: { 'B-1': cash, 'B-2': burn },
          derived: [
            {
              metric_id: 'M-RUNWAY',
              formula_ref: 'calc.runway.v1',
              unit: 'months',
              output: cash / burn,
              inputs: { cash: 'B-1', monthly_burn: 'B-2' },
            },
          ],
        },
      })
      root.render(
        React.createElement(WhatIfLab, {
          t,
          runPath: '/ws/runs/case-a',
          studio: makeStudio(1000, 100),
          basisMap: {},
          sourceMap: {},
        }),
      )
      await waitForCondition(
        () => Boolean(mountEl.querySelector('input[data-driver="B-1"]')),
        4000,
        'WhatIfLab slider mount for case-a',
      )
      const sliderA = mountEl.querySelector<HTMLInputElement>('input[data-driver="B-1"]')
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
      const setter = desc ? Reflect.get(desc, 'set') : undefined
      if (sliderA && typeof setter === 'function') {
        setter.call(sliderA, '1400')
        sliderA.dispatchEvent(new Event('input', { bubbles: true }))
        sliderA.dispatchEvent(new Event('change', { bubbles: true }))
      }
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes('1400 EUR'),
        4000,
        'WhatIfLab reflects slider override on case-a',
      )
      root.render(
        React.createElement(WhatIfLab, {
          t,
          runPath: '/ws/runs/case-b',
          studio: makeStudio(100, 10),
          basisMap: {},
          sourceMap: {},
        }),
      )
      await waitForCondition(
        () => !(mountEl.textContent ?? '').includes('1400 EUR') && (mountEl.textContent ?? '').includes('100 EUR'),
        4000,
        'WhatIfLab resets overrides across runPath switch (BUG-515)',
      )

      root.render(
        React.createElement(decisionDocument, {
          t,
          p: {
            run: { id: 'case-partial', iteration: 0 },
            brief: { call: { recommendation: 'go', confidence: 'medium', confidence_reason: 'Partial readiness smoke' } },
            errors: [],
            missing: [],
          },
          cwd: '/ws/runs/case-partial',
          locale: 'en',
        }),
      )
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes('Partial readiness smoke'),
        4000,
        () => `decisionDocument missing-readiness render (html=${mountEl.innerHTML.slice(0, 200)})`,
      )

      mock.assertNoUnmatched()
    } finally {
      inputShell?.dispose()
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('deduplicates openCockpitTab across split panes and renders ExpertToolCard with real PartialArguments, ToolResultNode.callTime, and useSessionStatus (BUG-551/552/554/570)', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()
    let client: TestClient | undefined
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const t = ctx.locale.bind('bizsim')

      const focused: string[] = []
      const opened: unknown[] = []
      const fakeSplitSidebar = {
        mounted: { getSnapshot: () => 'sess-split-1' },
        tabsIn: () => [{ id: 'tab-bizsim-existing', kind: KIND }],
        focus: (id: string) => { focused.push(id) },
        openTab: (...args: unknown[]) => { opened.push(args) },
      }
      openCockpitTab(fakeSplitSidebar, 'brief', 'sess-split-1')
      expect(focused).toEqual(['tab-bizsim-existing'])
      expect(opened.length).toBe(1)

      const partialArgs = PartialArguments.fromObject({
        description: 'Inspect market sizing',
        prompt: 'Check runs/case-alpha/basis/BASIS.md',
      })
      const useSessionsStub = <R>(sel: (s: SessionsSnapshot) => R) => sel({
        byId: {
          'sess-child-bg': { id: 'sess-child-bg', running: false, blank: false },
          'sess-child-short': { id: 'sess-child-short', running: false, blank: false },
        },
        projectionsBySession: {
          'sess-alpha-1': {
            values: {
              subagentCatalog: [{ id: 'sess-child-short', name: 'critic-1' }],
            },
          },
        },
      })
      const useSessionStatusStub = <R>(sel: (m: Map<string, { running: boolean }>) => R) => sel(
        new Map([
          ['sess-child-bg', { running: true }],
          ['sess-child-short', { running: true }],
        ]),
      )

      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(ExpertToolCard, {
            t,
            toolName: 'analyst',
            phase: 'start',
            sessionId: 'sess-alpha-1',
            runPath: '/ws/runs/case-alpha',
            block: { phase: 'start', args: partialArgs, argsRaw: '{}' },
          }),
          React.createElement(ExpertToolCard, {
            t,
            toolName: 'critic',
            phase: 'result',
            sessionId: 'sess-alpha-1',
            runPath: '/ws/runs/case-alpha',
            useSessions: useSessionsStub,
            useSessionStatus: useSessionStatusStub,
            block: {
              kind: 'tool-result',
              isError: false,
              time: 10_000,
              callTime: 4_500,
              call: { argsRaw: '{}' },
              args: partialArgs,
              content: [{ type: 'text', text: 'started subagent sess-child-bg' }],
            },
          }),
          React.createElement(ExpertToolCard, {
            t,
            toolName: 'critic',
            phase: 'result',
            sessionId: 'sess-alpha-1',
            runPath: '/ws/runs/case-alpha',
            useSessions: useSessionsStub,
            useSessionStatus: useSessionStatusStub,
            block: {
              kind: 'tool-result',
              isError: false,
              time: 12_000,
              callTime: 8_000,
              call: { argsRaw: '{}' },
              args: partialArgs,
              meta: { name: 'critic-1' },
              content: [{ type: 'text', text: 'started subagent critic-1' }],
            },
          }),
        ),
      )
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-expert-card').length === 3,
        4000,
        'ExpertToolCard start + result + 0.2.2 short-name cards mount',
      )
      const renderedText = mountEl.textContent ?? ''
      expect(renderedText).toContain('Inspect market sizing')
      expect(renderedText).toContain('5.5s')
      expect(renderedText).toContain('4.0s')
      expect(renderedText).toContain(t('tool.status.running'))
    } finally {
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('readonly case viewer dock opens brief instead of sidebar studio and avoids stale 决策工作台 copy', async () => {
    const prevFetch = globalThis.fetch
    const fetchedUrls: string[] = []
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      fetchedUrls.push(url)
      if (url.includes('bizsim/projection') && !url.includes('detail=studio')) {
        return Promise.resolve(new Response(
          JSON.stringify({
            run: {
              id: 'case-whatif',
              path: '/ws/runs/case-whatif',
              type: 'decision_review',
              schema: 11,
              iteration: 0,
              question: '是否开设 10 家精品咖啡直营店？',
            },
            readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
            brief: {
              call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: '先试点 3 家' },
              crux: [],
              against: { dissent: [], red_team: [] },
              gaps: [],
              ask: { question: 'Q', options: [] },
            },
            process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
            ask: { hitl: null },
            final: { path: 'deliverables/FINAL.md', exists: true },
            errors: [],
            missing: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      return makeBizSimFetchStub(fetchedUrls)(input)
    }

    const { mock } = makeWholeClientMock()
    let client: TestClient | undefined
    const { mountEl, root, cleanup } = mountDomContainer()
    const openedTabs: Array<{
      kind: string
      opts?: { params?: { section?: string | undefined } | undefined } | undefined
    }> = []

    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      ctx.locale.setLocale('zh')
      await waitForCondition(() => ctx.locale.bind('bizsim')('tab.guide') === '商业决策简报', 4000, 'zh locale active')
      const t = ctx.locale.bind('bizsim')

      expect(ZH['ambient.openStudio']).toBe('决策台')
      expect(EN['ambient.openStudio']).toBe('Decision Desk')

      const fakeSidebarRight = {
        mounted: { getSnapshot: () => 'sess-ro-whatif', subscribe: () => () => {} },
        openTab: (kind: string, opts?: { params?: { section?: string | undefined } | undefined }) => { openedTabs.push({ kind, opts }) },
      }
      const useRoSessions = <R>(sel: (s: SessionsSnapshot) => R) => sel({
        byId: {
          'sess-ro-whatif': {
            id: 'sess-ro-whatif',
            cwd: '/ws',
            blank: true,
            projectionValues: { workingDirectory: '/ws/runs/case-whatif' },
          },
        },
      })

      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(CaseProgressDock, {
            t,
            sessionId: 'sess-ro-whatif',
            session: { id: 'sess-ro-whatif', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-whatif' } },
            useSessions: useRoSessions,
            sidebarRight: fakeSidebarRight,
            onNewSimulation: () => {},
          }),
          React.createElement(CockpitHub, {
            t,
            locale: () => 'zh',
            sessionId: 'sess-ro-whatif',
            useSessions: useRoSessions,
            useTabInfo: () => ({ tab: { navigation: { params: { section: 'decision' }, revision: 1 } } }),
          }),
        ),
      )

      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-dock--readonly')) && Boolean(mountEl.querySelector('[data-bizsim-shell="cockpit"]')),
        4000,
        'readonly dock and CockpitHub mount',
      )

      const dockEl = mountEl.querySelector('.bsim-dock--readonly')
      const dockButtons = [...(dockEl?.querySelectorAll('button') ?? [])].map(b => (b.textContent || '').trim())
      expect(dockButtons.length).toBeLessThanOrEqual(2)
      expect(dockButtons).not.toContain('决策工作台')
      expect(dockButtons).toContain(ZH['ambient.openBrief'])

      const openBriefBtn = [...(dockEl?.querySelectorAll('button') ?? [])].find(
        b => (b.textContent || '').trim() === ZH['ambient.openBrief'],
      )
      openBriefBtn?.click()
      expect(openedTabs.length).toBeGreaterThanOrEqual(1)
      expect(openedTabs.every(entry => entry.opts?.params?.section === 'brief')).toBe(true)

      const hubEl = mountEl.querySelector('[data-bizsim-shell="cockpit"]')
      expect(hubEl?.querySelector('.bsim-studio')).toBeNull()
      expect(hubEl?.querySelector('.bsim-segmented')).toBeTruthy()
    } finally {
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('pending-H0 cases display commercial pendingQuestion instead of raw case-* slug across CockpitHub, ambient surfaces, and DecisionView', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection') && !url.includes('detail=studio')) {
        return Promise.resolve(new Response(
          JSON.stringify({
            run: { id: 'case-notready', path: '/ws/runs/case-notready', type: 'stress_test', phase: 'intake', schema: 11, iteration: 0, question: null },
            readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
            brief: {
              call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'pending' },
              crux: [],
              against: { dissent: [], red_team: [] },
              gaps: [],
              ask: { question: 'Q', options: [] },
            },
            process: { level: 'stress', steps: [{ id: 'basis', state: 'ran' }] },
            ask: { hitl: { type: 'frame_run' } },
            final: { path: 'deliverables/FINAL.md', exists: true },
            errors: [],
            missing: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mock } = makeWholeClientMock()
    let client: TestClient | undefined
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      ctx.locale.setLocale('zh')
      await waitForCondition(() => ctx.locale.bind('bizsim')('cases.pendingQuestion') === '立项待确认', 4000, 'zh locale active')
      const t = ctx.locale.bind('bizsim')

      const sid = 'sess-pending-h0'
      const usePendingSessions = <R>(sel: (s: SessionsSnapshot) => R) => sel({ byId: { [sid]: { id: sid, cwd: '/ws', blank: false } } })

      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(CockpitHub, { t, locale: () => 'zh', sessionId: sid, useSessions: usePendingSessions }),
          React.createElement(CaseProgressDock, { t, sessionId: sid, session: { id: sid, cwd: '/ws', blank: false }, useSessions: usePendingSessions }),
          React.createElement(SessionHeaderChip, { t, sessionId: sid, useSessions: usePendingSessions }),
          React.createElement(DeliverableTurnCard, { t, sessionId: sid, seq: 1, useSessions: usePendingSessions }),
          React.createElement(decisionDocument, {
            t,
            locale: 'zh',
            cwd: '/ws/runs/case-notready',
            studio: {},
            p: {
              run: { id: 'case-notready', path: '/ws/runs/case-notready' },
              readiness: { state: 'ready' },
              brief: {
                call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'ok' },
                crux: [],
                against: { dissent: [], red_team: [] },
                gaps: [],
                ask: { question: 'Q', options: [] },
              },
              process: { level: 'stress', steps: [] },
              ask: { hitl: null },
              final: { exists: false },
              errors: [],
            },
          }),
        ),
      )

      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-header-level'))
          && Boolean(mountEl.querySelector('.bsim-dock-question'))
          && Boolean(mountEl.querySelector('.bsim-turn-card'))
          && Boolean(mountEl.querySelector('.bsim-studio-topbar')),
        4000,
        'all four surfaces mount for pending-H0 case',
      )

      mountEl.querySelector<HTMLButtonElement>('.bsim-header-trigger')?.click()
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-popover-meta')), 4000, 'header chip popover opens')

      for (const selector of ['.bsim-header-level', '.bsim-dock-question', '.bsim-popover-meta', '.bsim-turn-card strong', '.bsim-studio-topbar strong']) {
        const el = mountEl.querySelector(selector)
        expect(el?.textContent ?? '', selector).toContain('立项待确认')
        expect(el?.textContent ?? '', selector).not.toContain('case-notready')
        expect(el?.getAttribute('title'), selector).toBe('case-notready')
      }
    } finally {
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('installReadOnlyViewerComposerLock updates conversation.blocks reason immediately on live locale switch', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()
    mock.load({
      unary: {
        'session/list': ok({
          items: [
            {
              sessionId: 'sess-ro-locale',
              title: '',
              displayTitle: '',
              cwd: '/ws',
              blank: true,
              running: false,
              updatedAt: 0,
            },
          ],
        }),
        'session/projections': () => ok({ kind: 'sequenced', asOfSeq: 1, values: { workingDirectory: '/ws/runs/case-alpha' } }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-ro-locale': {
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
                  sessionIds: ['sess-ro-locale'],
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
      const readReason = () => ctx.conversation?.blocks?.storeFor?.('sess-ro-locale').getSnapshot?.()?.reason
      ctx.locale.setLocale('zh')
      await waitForCondition(
        () => readReason() === ZH['viewer.composerBlocked'],
        4000,
        'zh readonly viewer block reason applied',
      )

      ctx.locale.setLocale('en')
      await waitForCondition(
        () => readReason() === EN['viewer.composerBlocked'],
        1000,
        () => `en readonly viewer block reason updated (actual=${JSON.stringify(readReason())})`,
      )
      expect(readReason()).toBe(EN['viewer.composerBlocked'])

      ctx.locale.setLocale('zh')
      await waitForCondition(
        () => readReason() === ZH['viewer.composerBlocked'],
        1000,
        'zh readonly viewer block reason restored',
      )
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('DecisionView masks composer draft CTAs and answer-in-composer copy on readonly viewers while preserving resume CTA', async () => {
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    const projectionPayload = {
      run: { id: 'case-ro-dec', path: '/ws/runs/case-ro-dec', type: 'decision_review', schema: 11, iteration: 0, phase: 'reviewed', question: 'Should we pilot in DACH?' },
      readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
      brief: {
        call: { recommendation: 'conditional_go', confidence: 'high', confidence_reason: 'Runway holds' },
        crux: [],
        against: { dissent: [], red_team: [] },
        gaps: [],
        ask: { question: 'Approve capped pilot?', options: [{ label: 'Adopt', protocol_option: 'adopt', consequence: 'Start pilot' }] },
      },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: { type: 'candidate_disposition' } },
      final: { path: 'deliverables/FINAL.md', exists: true },
      errors: [],
      missing: [],
    }
    const studioPayload = {
      basis: {
        items: [
          { id: 'B-001', label: 'cash', value: '600000', unit: 'EUR', status: 'usable' },
          { id: 'B-002', label: 'burn', value: '50000', unit: 'EUR/month', status: 'usable' },
        ],
        counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 },
      },
      model: {
        numericBasis: { 'B-001': 600000, 'B-002': 50000 },
        derived: [{ metric_id: 'runway', label: 'Runway', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-002' }, unit: 'months' }],
      },
      verdicts: [],
      scenarios: [],
      sources: [],
      criteria: [],
      errors: [],
    }
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('detail=studio')) {
        return Promise.resolve(new Response(JSON.stringify(studioPayload), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify(projectionPayload), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } }))
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const commonProps = {
        t,
        cwd: '/ws',
        locale: 'zh',
        inputActions: { setDraft: () => {} },
        openView: () => {},
        onResumePendingCase: () => {},
      }

      root.render(
        React.createElement(DecisionView, {
          ...commonProps,
          sessionId: 'sess-ro-studio',
          session: { id: 'sess-ro-studio', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-ro-dec' } },
        }),
      )
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-whatif-lab')), 4000, 'readonly DecisionView with WhatIfLab renders')
      const roText = mountEl.textContent ?? ''
      expect(roText).toContain(ZH['viewer.resumePendingInChat'])
      expect(roText).not.toContain(ZH['studio.whatIfAsk'])
      expect(roText).not.toContain(ZH['studio.backToChat'])
      expect(roText).not.toContain(ZH['view.answerInComposer'])

      root.render(
        React.createElement(DecisionView, {
          ...commonProps,
          sessionId: 'sess-live-studio',
          session: { id: 'sess-live-studio', cwd: '/ws', blank: false, projectionValues: { workingDirectory: '/ws/runs/case-ro-dec' } },
        }),
      )
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['studio.whatIfAsk'] ?? ''),
        4000,
        'live DecisionView exposes active chat CTAs',
      )
      const liveText = mountEl.textContent ?? ''
      expect(liveText).toContain(ZH['studio.whatIfAsk'])
      expect(liveText).toContain(ZH['studio.backToChat'])
      expect(liveText).toContain(ZH['view.answerInComposer'])
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
    }
  })

  it('CaseDetailPane and readonly Brief hide contradictory chat-composer guidance while keeping live Brief guidance intact', async () => {
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    const pendingProjection = {
      run: {
        id: 'case-preview-h2',
        path: '/ws/runs/case-preview-h2',
        type: 'decision_review',
        schema: 11,
        iteration: 0,
        phase: 'reviewed',
        question: 'Should we expand in Q4?',
      },
      readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
      brief: {
        call: { recommendation: 'conditional_go', confidence: 'high', confidence_reason: 'Runway holds' },
        crux: [],
        against: { dissent: [], red_team: [] },
        gaps: [],
        ask: { question: 'Approve Q4 expansion?', options: [{ label: 'Adopt', protocol_option: 'adopt', consequence: 'Go' }] },
      },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: { type: 'candidate_disposition' } },
      final: { path: 'deliverables/FINAL.md', exists: true },
      errors: [],
      missing: [],
    }
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              isRun: true,
              path: '/ws/runs/case-preview-h2',
              slug: 'case-preview-h2',
              phase: 'reviewed',
              runType: 'decision_review',
              question: 'Should we expand in Q4?',
              recommendation: 'conditional_go',
              ready: 'ready',
              pending: 'human_review',
              session: 'unlinked',
              updatedAt: '2026-12-06T00:00:00.000Z',
            }],
          }],
          currentRun: null,
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify(pendingProjection), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } }))
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const fakeWorkspaces = makeWorkspacesStub([{ workspaceId: 'ws-1', path: '/ws', title: 'Alpha', sessionIds: [] }])
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        workspaces: fakeWorkspaces,
        openCase: async () => {},
        renderBriefDocument: briefDocument,
        renderBriefNotReady: briefNotReady,
      }))
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-case')), 4000, 'Cases card renders')
      mountEl.querySelector<HTMLElement>('.bsim-case')?.click()
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-cases-detail .bsim-ask')),
        4000,
        'CaseDetailPane renders pending brief',
      )
      const detailText = mountEl.querySelector('.bsim-cases-detail')?.textContent ?? ''
      expect(detailText).not.toContain(ZH['brief.answer'])
      expect(detailText).not.toContain(ZH['brief.answerInChat'])

      root.render(React.createElement('div', null, briefDocument({ t, p: pendingProjection, cwd: '/ws', sessionId: 's-ro', readonly: true })))
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-ask')), 2000, 'readonly briefDocument renders')
      const roBriefText = mountEl.textContent ?? ''
      expect(roBriefText).not.toContain(ZH['brief.answer'])
      expect(roBriefText).not.toContain(ZH['brief.answerInChat'])

      root.render(React.createElement('div', null, briefDocument({ t, p: pendingProjection, cwd: '/ws', sessionId: 's-live', readonly: false })))
      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['brief.answer'] ?? ''), 2000, 'live briefDocument renders guidance')
      expect(mountEl.textContent ?? '').toContain(ZH['brief.answer'])
      expect(mountEl.textContent ?? '').toContain(ZH['brief.answerInChat'])
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
    }
  })

  it('resumePendingCaseInChat localizes HITL checkpoint without dangling colon and QuickstartDock suppresses idea-only cue on resume drafts', async () => {
    resetQuickstartState()
    resetIntakeState()
    const prevFetch = globalThis.fetch
    const tZh = (key: string) => ZH[key] ?? key
    const tEn = (key: string) => EN[key] ?? key
    let client: TestClient | undefined
    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
        if (requestUrl(input).includes('bizsim/session/enter')) {
          return new Response(JSON.stringify({ run: '/ws/runs/case-h2', retired: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      const { mock } = makeWholeClientMock()
      mock.load({
        unary: {
          'session/create': () => ok({ sessionId: 'sess-alpha-1' }),
        },
        stream: {
          'workspace/follow': openStream([{
            type: 'baseline',
            value: {
              items: [{
                workspaceId: 'w1',
                path: '/ws',
                title: 'WS',
                sessionIds: ['sess-alpha-1'],
                createdAt: '2026-12-07T00:00:00.000Z',
                updatedAt: '2026-12-07T00:00:00.000Z',
              }],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          }]),
        },
      })
      client = await startWholeClient({ mock, clientOptions: { mount: false } })
      const ctx = readWholeClientCtx(client)
      await waitForCondition(
        () => Boolean(ctx.workspaces?.list?.getSnapshot?.()?.items?.some(w => (w.workspaceId ?? w.id) === 'w1'))
          && Boolean(ctx.sessions?.binding?.('sess-alpha-1')),
        4000,
        'workspace w1 and sess-alpha-1 hydrated in real Cordis context',
      )

      await resumePendingCaseInChat(ctx.raw, '/ws/runs/case-h2', { type: 'candidate_disposition' }, tZh)
      const zhBinding = ctx.sessions?.binding?.('sess-alpha-1')
      await waitForCondition(
        () => (ctx.conversation?.input?.for?.(zhBinding?.ctx)?.state?.getSnapshot?.().draft ?? '').includes('/ws/runs/case-h2'),
        2000,
        'zh resume draft written into real composer',
      )
      const zhPrompt = ctx.conversation?.input?.for?.(zhBinding?.ctx)?.state?.getSnapshot?.().draft ?? ''
      expect(zhPrompt).toContain('/ws/runs/case-h2')
      expect(zhPrompt).toContain(ZH['hitl.candidate_disposition'])
      expect(zhPrompt).not.toContain('candidate_disposition')
      expect(zhPrompt).not.toMatch(/[:：]\s*$/)

      await resumePendingCaseInChat(ctx.raw, '/ws/runs/case-h2', { type: 'candidate_disposition', question: 'Approve pilot?' }, tEn)
      await waitForCondition(
        () => (ctx.conversation?.input?.for?.(zhBinding?.ctx)?.state?.getSnapshot?.().draft ?? '').includes('Approve pilot?'),
        2000,
        'en resume draft written into real composer',
      )
      const enPrompt = ctx.conversation?.input?.for?.(zhBinding?.ctx)?.state?.getSnapshot?.().draft ?? ''
      expect(enPrompt).toContain(EN['hitl.candidate_disposition'])
      expect(enPrompt).toContain('Approve pilot?')
      expect(enPrompt).not.toContain('candidate_disposition')

      await client.dispose()
      client = undefined
      const baseProps = {
        t: tZh,
        sessionId: 'sess-resume-cue',
        session: { id: 'sess-resume-cue', cwd: '/ws', blank: true, projectionValues: { agentPreset: 'lead' } },
        hostDefaultPreset: 'lead',
        inputActions: { setDraft: () => {} },
      }
      root.render(React.createElement(QuickstartDock, { ...baseProps, input: { draft: zhPrompt } }))
      await new Promise(r => setTimeout(r, 80))
      expect(mountEl.textContent ?? '').not.toContain(ZH['intake.cue.draftReady'])

      root.render(React.createElement(QuickstartDock, { ...baseProps, input: { draft: '我想开一家精品咖啡店' } }))
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['intake.cue.draftReady'] ?? ''),
        2000,
        'plain draft shows neutral draftReady cue with Clear draft button',
      )
      expect(mountEl.textContent ?? '').toContain(ZH['intake.cue.draftReady'])
      expect(mountEl.textContent ?? '').toContain(ZH['intake.draftClear'])
    } finally {
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
      resetQuickstartState()
      resetIntakeState()
    }
  })

  it('resume pending HITL inserts the localized draft into the real composer', async () => {
    const prevFetch = globalThis.fetch
    const enterBodies: Array<Record<string, unknown>> = []
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/session/enter')) {
        enterBodies.push(JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>)
        return new Response(JSON.stringify({ run: '/ws/runs/case-h2', retired: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const { mock } = makeWholeClientMock()
    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      ctx.locale.setLocale('zh')
      await waitForCondition(() => ctx.locale.bind('bizsim')('tab.guide') === '商业决策简报', 4000, 'zh locale active')
      const t = ctx.locale.bind('bizsim')

      await resumePendingCaseInChat(
        ctx.raw,
        '/ws/runs/case-h2',
        { type: 'candidate_disposition', question: 'Approve pilot?' },
        t,
      )

      expect(enterBodies).toEqual([{
        sessionId: 'sess-alpha-1',
        run: '/ws/runs/case-h2',
        mode: 'bind',
        takeover: true,
      }])

      const binding = ctx.sessions?.binding?.('sess-alpha-1')
      expect(binding).toBeTruthy()
      const draft = ctx.conversation?.input?.for?.(binding?.ctx)?.state?.getSnapshot?.().draft ?? ''
      expect(draft).toContain('/ws/runs/case-h2')
      expect(draft).toContain(ZH['hitl.candidate_disposition'])
      expect(draft).toContain('Approve pilot?')
      expect(draft).not.toMatch(/[:：]\s*$/)
    } finally {
      globalThis.fetch = prevFetch
      await client?.dispose()
    }
  })

  it('SessionRowHover renders commercial case headline instead of raw case slug while keeping slug on title tooltip', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection') && url.includes('sess-hover-q')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-whatif', question: 'Should the plan hold?', phase: 'reviewed', status: 'reviewed' },
          brief: { recommendation: 'conditional_go' },
          readiness: { state: 'ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      if (url.includes('bizsim/projection') && url.includes('sess-hover-empty')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-unframed', question: null, phase: 'init', status: 'running' },
          readiness: { state: 'not_ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      root.render(React.createElement(
        'div',
        null,
        React.createElement(SessionHeaderChip, { t, sessionId: 'sess-hover-q', cwd: '/ws/runs/case-whatif' }),
        React.createElement('div', { 'data-testid': 'hover-q' }, React.createElement(SessionRowHover, { t, sessionId: 'sess-hover-q' })),
        React.createElement(SessionHeaderChip, { t, sessionId: 'sess-hover-empty', cwd: '/ws/runs/case-unframed' }),
        React.createElement(
          'div',
          { 'data-testid': 'hover-empty' },
          React.createElement(SessionRowHover, { t, sessionId: 'sess-hover-empty' }),
        ),
      ))
      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-testid="hover-q"] .bsim-row-hover'))
          && Boolean(mountEl.querySelector('[data-testid="hover-empty"] .bsim-row-hover')),
        4000,
        'both SessionRowHover instances hydrate',
      )
      const hoverQ = mountEl.querySelector('[data-testid="hover-q"] .bsim-row-hover')
      const hoverEmpty = mountEl.querySelector('[data-testid="hover-empty"] .bsim-row-hover')
      expect(hoverQ?.textContent ?? '').toContain('Should the plan hold?')
      expect(hoverQ?.textContent ?? '').not.toContain('case-whatif')
      expect(hoverQ?.querySelector('[title="case-whatif"]')).toBeTruthy()

      expect(hoverEmpty?.textContent ?? '').toContain(ZH['cases.pendingQuestion'])
      expect(hoverEmpty?.textContent ?? '').not.toContain('case-unframed')
      expect(hoverEmpty?.querySelector('[title="case-unframed"]')).toBeTruthy()
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('CaseDocActions compact status feedback floats without widening nowrap header and clamps menu inside narrow viewport', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    const prevClip = navigator.clipboard
    const prevInnerWidth = window.innerWidth
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      if (requestUrl(input).includes('bizsim/final')) {
        return Promise.resolve(new Response('# Executive One-Pager', { status: 200, headers: { 'content-type': 'text/plain' } }))
      }
      return makeBizSimFetchStub([])(input)
    }
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {} },
    })
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const styleEl = document.createElement('style')
      styleEl.textContent = SURFACE_CSS
      mountEl.appendChild(styleEl)

      root.render(React.createElement(CaseDocActions, {
        t,
        absolutePath: '/ws/runs/case-doc-compact/deliverables/FINAL.md',
        sidebarRight: { openTab: () => {} },
      }))

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-doc-actions-trigger')), 2000, 'Compact CaseDocActions mounts at 390px')
      const bar = mountEl.querySelector<HTMLElement>('.bsim-doc-actions-bar')
      if (bar) {
        bar.getBoundingClientRect = () => ({
          left: 320, right: 386, top: 8, bottom: 30, width: 66, height: 22, x: 320, y: 8, toJSON: () => ({}),
        })
      }

      const trigger = mountEl.querySelector<HTMLButtonElement>('.bsim-doc-actions-trigger')
      trigger?.click()
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-doc-actions-menu')), 2000, 'Compact menu opens')
      const menu = mountEl.querySelector<HTMLElement>('.bsim-doc-actions-menu')
      expect(menu?.style.right).toBe('4px')
      if (menu) {
        menu.getBoundingClientRect = () => ({
          left: 230, right: 382, top: 34, bottom: 110, width: 152, height: 76, x: 230, y: 34, toJSON: () => ({}),
        })
      }

      const copyBtn = Array.from(menu?.querySelectorAll('button') ?? [])
        .find(b => (b.textContent ?? '').includes(ZH['docActions.copyFinalTitle'] ?? ''))
      expect(copyBtn).toBeTruthy()
      copyBtn?.click()

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-doc-actions-status')), 2000, 'role=status feedback renders')
      const statusEl = mountEl.querySelector<HTMLElement>('.bsim-doc-actions-status')
      expect(statusEl?.getAttribute('role')).toBe('status')
      expect(statusEl?.textContent ?? '').toBe(ZH['docActions.copied'])
      expect(statusEl?.style.right).toBe('4px')
      expect(SURFACE_CSS).toContain('.bsim-doc-actions-bar--compact .bsim-doc-actions-status { position: absolute;')
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: prevClip })
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevInnerWidth })
      resetStore()
    }
  })

  it('Readonly historical viewer hides new-simulation hero subtitle and uses device-neutral readonlyHint copy', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key

    expect(ZH['ambient.readonlyHint']).not.toContain('右侧')
    expect(EN['ambient.readonlyHint']?.toLowerCase()).not.toContain('on the right')

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const sessionsSnap: SessionsSnapshot = {
        byId: {
          's-lead-hero': {
            id: 's-lead-hero',
            cwd: '/ws',
            blank: true,
            retainedBy: { mainView: 1 },
            projectionValues: { agentPreset: 'lead' },
          },
          's-view-hero': {
            id: 's-view-hero',
            cwd: '/ws',
            blank: true,
            retainedBy: { mainView: 0 },
            projectionValues: { agentPreset: 'lead', workingDirectory: '/ws/runs/case-1' },
          },
        },
      }
      const sessionsList = { getSnapshot: () => sessionsSnap, subscribe: () => () => {} }

      root.render(React.createElement(BizSimHeroMark, {
        t,
        size: 34,
        trackPreset: true,
        sessionId: 's-lead-hero',
        sessions: { list: sessionsList },
      }))
      root.render(React.createElement(BizSimHeroMark, {
        t,
        size: 34,
        preset: 'lead',
        sessionId: 's-lead-hero',
        sessions: { list: sessionsList },
      }))
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-hero-brand-headline, .bsim-hero-brand-title-group')), 2000, 'Lead hero renders')
      expect(mountEl.querySelector('.bsim-hero-brand-subtitle')?.textContent ?? '').toContain(ZH['hero.subtitle'])

      markViewSession('s-view-hero', true)
      root.render(React.createElement(BizSimHeroMark, {
        t,
        size: 34,
        preset: 'lead',
        sessionId: 's-view-hero',
        sessions: { list: sessionsList },
      }))
      await new Promise(r => setTimeout(r, 30))
      expect(mountEl.querySelector('.bsim-hero-brand-subtitle')).toBeNull()
    } finally {
      cleanup()
      resetStore()
    }
  })

  it('retainDecisionView scopes Decision view suppression per session so CaseProgressDock stays visible in other sessions', async () => {
    resetStore()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      if (requestUrl(input).includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-scope', path: '/ws/runs/case-scope', phase: 'reviewed', question: 'Scoped dock test?' },
          readiness: { state: 'ready' },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          brief: { call: { recommendation: 'go', confidence_reason: 'ok' } },
          errors: [],
          missing: [],
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const releaseA = retainDecisionView('s-A')

      root.render(React.createElement(
        'div',
        null,
        React.createElement('div', { 'data-dock-b': '' }, React.createElement(CaseProgressDock, {
          t,
          sessionId: 's-B',
          session: { id: 's-B', cwd: '/ws/runs/case-scope', blank: false },
        })),
        React.createElement('div', { 'data-dock-a': '' }, React.createElement(CaseProgressDock, {
          t,
          sessionId: 's-A',
          session: { id: 's-A', cwd: '/ws/runs/case-scope', blank: false },
        })),
      ))

      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-dock-b] .bsim-dock')),
        3000,
        'Session B CaseProgressDock renders while Session A DecisionView is active',
      )
      expect(mountEl.querySelector('[data-dock-a] .bsim-dock')).toBeNull()

      releaseA()
      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-dock-a] .bsim-dock')),
        2000,
        'Session A CaseProgressDock returns when Session A DecisionView releases',
      )
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('DecisionView coordinates lazily with userQuestionPanels.reveal(), keeps draft CTAs in-place without leaving view, and freezes under disconnected fault', async () => {
    resetStore()
    const revealed: Array<{ sid: string; callId?: string | undefined }> = []
    const drafts: string[] = []
    const views: string[] = []
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      if (requestUrl(input).includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify({
          run: { id: 'case-reveal', path: '/ws/runs/case-reveal', phase: 'reviewed', status: 'human_review_needed', question: 'Reveal test?' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence_reason: 'Solid margins' }, crux: [], against: {}, gaps: [], change: [] },
          ask: { question: 'Pick route?', hitl: { type: 'review_route', phase: 'reviewed' }, options: [{ protocol_option: 'finalize', label: 'Finalize' }] },
          blockers: [],
          decisions: [],
          errors: [],
          missing: [],
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      setSessionUserQuestions('s-rev', { active: [{ callId: 'call_panel_1', state: 'continued', questions: [{ id: 'h1_review_route' }] }] })
      root.render(React.createElement(DecisionView, {
        t,
        cwd: '/ws',
        sessionId: 's-rev',
        session: { id: 's-rev', cwd: '/ws', blank: false, projectionValues: { workingDirectory: '/ws/runs/case-reveal' } },
        locale: 'zh',
        inputActions: { setDraft: (txt: string) => { drafts.push(txt) } },
        openView: (v: string) => { views.push(v) },
        onRevealQuestion: (sid: string, callId?: string) => {
          revealed.push({ sid, callId })
          return true
        },
      }))

      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-reveal-question="call_panel_1"]')),
        3000,
        'reveal question panel button renders for active callId',
      )
      const revealBtn = mountEl.querySelector('[data-reveal-question="call_panel_1"]') as HTMLButtonElement
      expect(revealBtn.disabled).toBe(false)
      revealBtn.click()
      expect(revealed).toEqual([{ sid: 's-rev', callId: 'call_panel_1' }])
      expect(views).toEqual([])

      // Disconnected freezes interactive reveal actions
      setConnectionConnected(false)
      await waitForCondition(
        () => Boolean(mountEl.querySelector<HTMLButtonElement>('[data-reveal-question="call_panel_1"]')?.disabled),
        3000,
        'disconnected connection freezes reveal button',
      )
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('blocked, legacy, and not-ready brief states render honest notices with no misleading options (migrated from cockpit-state-honesty)', async () => {
    const t: Translator = key => ZH[key] ?? EN[key] ?? key
    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const blockedProjection: ProjectionData = {
        run: {
          id: 'case-blocked',
          path: '/ws/runs/case-blocked',
          type: 'decision_review',
          phase: 'validated',
          question: 'Proceed?',
          iteration: 0,
          schema: 11,
          updated_at: '2026-11-26T00:00:00.000Z',
          as_of: '2026-11-26T00:00:00.000Z',
        },
        readiness: { state: 'ready_with_gaps', completeness: 'complete', evidence: 'ok', judgments: 'settled' },
        brief: {
          call: { recommendation: 'no_go' },
          crux: [],
          change: [],
          gaps: [],
          ask: {
            question: 'Proceed?',
            options: [
              { label: 'Finalize case', labelKey: 'hitl.option.finalize', protocol_option: 'finalize' },
              { label: 'Stop case', labelKey: 'hitl.option.stop', protocol_option: 'stop' },
            ],
            recommended: null,
          },
        },
        missing: [],
        process: { level: 'decision', steps: [], refusals: ['retry cap exhausted'], gates: [], conditions: [] },
        ask: {
          question: 'Proceed?',
          options: [
            { label: 'Finalize case', labelKey: 'hitl.option.finalize', protocol_option: 'finalize' },
            { label: 'Stop case', labelKey: 'hitl.option.stop', protocol_option: 'stop' },
          ],
          recommended: null,
          hitl: { type: 'blocked', phase: 'validated', options: '' },
          recorded: null,
        },
        provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: '2026-11-26T00:00:00.000Z' },
        reliability: { evidence: { state: 'unknown' }, panel: { state: 'na' }, validation: { state: 'na' } },
        audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
        final: { path: 'deliverables/FINAL.md', exists: false },
        session: 'linked',
        legacy: false,
        errors: [],
      }
      root.render(React.createElement('div', null, briefDocument({ t, cwd: '/ws', sessionId: 's-blocked', readonly: true, p: blockedProjection })))
      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['brief.blockedNotice'] ?? '该案件已阻塞'), 2000, 'blocked brief renders')
      const blockedText = mountEl.textContent ?? ''
      expect(blockedText).toContain(ZH['hitl.blocked'] ?? '已阻塞')
      expect(blockedText).not.toContain(ZH['hitl.option.finalize'] ?? '继续采纳')
      expect(blockedText).not.toContain(ZH['hitl.option.stop'] ?? '停')
      expect(blockedText).not.toContain('Finalize case')
      expect(blockedText).not.toContain('Stop case')

      const legacyProjection: ProjectionData = {
        run: {
          id: 'cockpit-smoke',
          path: '/ws/runs/case-legacy',
          type: 'decision_review',
          phase: 'closed',
          question: 'Should the plan hold?',
          iteration: 0,
          schema: 8,
          updated_at: '2026-11-26T00:00:00.000Z',
          as_of: '2026-11-26T00:00:00.000Z',
        },
        readiness: { state: 'legacy', completeness: 'legacy', evidence: 'unknown', judgments: 'draft' },
        brief: { call: { recommendation: 'conditional_go' }, crux: [], change: [], gaps: [] },
        missing: [],
        process: { level: 'decision', steps: [], refusals: [], gates: [], conditions: [] },
        ask: {
          question: 'Should the plan hold?',
          options: [{ label: 'Adopt', consequence: 'ship', protocol_option: 'adopt' }],
          recommended: null,
          hitl: null,
          recorded: { option: 'adopt', owner: 'operator', note: '' },
        },
        provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: '2026-11-26T00:00:00.000Z' },
        reliability: { evidence: { state: 'unknown' }, panel: { state: 'na' }, validation: { state: 'na' } },
        audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
        final: { path: 'deliverables/FINAL.md', exists: true },
        session: 'linked',
        legacy: true,
        errors: [],
      }
      root.render(React.createElement('div', null, briefDocument({ t, cwd: '/ws', sessionId: 's-legacy', readonly: true, p: legacyProjection })))
      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['brief.legacyNotice'] ?? '旧版本案件'), 2000, 'legacy brief renders')
      const legacyText = mountEl.textContent ?? ''
      expect(legacyText).not.toContain(ZH['hitl.option.adopt'] ?? '采纳')
      expect(legacyText).not.toContain('Adopt')

      const notReadyProjection: ProjectionData = {
        run: {
          id: 'case-intake',
          path: '/ws/runs/case-intake',
          type: 'stress_test',
          phase: 'intake',
          question: null,
          iteration: 0,
          schema: 11,
          updated_at: '2026-11-26T00:00:00.000Z',
          as_of: '2026-11-26T00:00:00.000Z',
        },
        readiness: { state: 'not_ready', completeness: 'missing:brief', evidence: 'unknown', judgments: 'draft' },
        brief: null,
        missing: [],
        process: { level: 'stress', steps: [], refusals: [], gates: [], conditions: [] },
        ask: { question: null, options: [], recommended: null, hitl: { type: 'frame_run', phase: 'intake', options: '' }, recorded: null },
        provenance: { source_digest: null, sources: [], reviewed_by: null, as_of: '2026-11-26T00:00:00.000Z' },
        reliability: { evidence: { state: 'unknown' }, panel: { state: 'na' }, validation: { state: 'na' } },
        audit: { dids: 0, sources: 0, decisions: 0, checks: 0 },
        final: { path: 'deliverables/FINAL.md', exists: false },
        session: 'linked',
        legacy: false,
        errors: [],
      }
      root.render(React.createElement('div', null, briefNotReady({ t, p: notReadyProjection, cwd: '/ws', sessionId: 's-intake', readonly: false })))
      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['brief.notReadyWaiting'] ?? '等你确认'), 2000, 'not-ready brief renders')
      expect(mountEl.textContent ?? '').not.toContain(ZH['brief.notReadyLead'] ?? '仍在推进中')

      const zh = fill(ZH['hitl.consequence.revise'] ?? '', {})
      const en = fill(EN['hitl.consequence.revise'] ?? '', {})
      expect(zh).toBe('修订后重新进入该检查点')
      expect(en).toBe('Revise, then return to this checkpoint')
      expect(zh).not.toContain('采纳')
    } finally {
      cleanup()
    }
  })

  it('BUG-711: evidence links surface open failures and the brief banner separates read failures from gate errors', async () => {
    const t: Translator = key => key
    const makeProj = (errors: readonly string[], readErrors: readonly string[]): ProjectionData => ({
      run: {
        id: 'case-a',
        path: '/ws/runs/case-a',
        type: 'decision_review',
        phase: 'validated',
        question: 'Should the plan hold?',
        iteration: 0,
        schema: 11,
        updated_at: '2026-12-10T00:00:00Z',
        as_of: '2026-12-10T00:00:00Z',
      },
      readiness: { state: 'ready_with_gaps' },
      brief: {
        call: {
          recommendation: 'conditional_go',
          confidence: 'medium',
          confidence_reason: 'arithmetic only',
          owner: 'owner',
          clock: 'M24',
          reversibility: 'one_way',
          review_date: '2027-07-01',
        },
        crux: [],
        gaps: [],
        against: { dissent: [] },
        ask: { question: 'Proceed?', options: [], recommended: null },
      },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: null },
      final: { path: 'deliverables/FINAL.md', exists: true },
      errors,
      readErrors,
    })

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      // 1) A refused viewer click is visible in the real DOM, not a dead button.
      root.render(React.createElement(EvidenceFooter, {
        t,
        sessionId: 'session-1',
        runPath: '/ws/runs/case-a',
        finalExists: false,
        finalLabel: 'final',
        steps: [{ id: 'basis', state: 'ran' }],
        openDocument: () => false,
      }))
      await waitForCondition(() => Boolean(mountEl.querySelector('button')), 2000, 'EvidenceFooter button renders')
      expect(mountEl.textContent ?? '').not.toContain('doc.openFailed')
      const basisBtn = [...mountEl.querySelectorAll<HTMLButtonElement>('button')].find(b => (b.textContent ?? '').trim() === 'doc.basis')
      expect(basisBtn).toBeTruthy()
      basisBtn?.click()
      await waitForCondition(() => (mountEl.textContent ?? '').includes('doc.openFailed'), 2000, 'refused evidence click shows alert')

      // 2) View-model error classification separates gate errors from read failures.
      const gateOnly = deriveCaseViewModel({ p: makeProj(['human/FEEDBACK.md: G12: table has no delimiter row'], []) })
      expect(gateOnly.degraded).toBe(false)
      expect(gateOnly.errors.gate).toEqual(['human/FEEDBACK.md: G12: table has no delimiter row'])
      expect(gateOnly.errors.read).toEqual([])
      const withRead = deriveCaseViewModel({ p: makeProj(['basis/BASIS.md: EACCES'], ['basis/BASIS.md: EACCES']) })
      expect(withRead.degraded).toBe(true)
      expect(withRead.errors.read).toEqual(['basis/BASIS.md: EACCES'])
      expect(gateFileNames(['human/FEEDBACK.md: G12: one', 'human/FEEDBACK.md: G12: two', 'decisions/DECISIONS.md: EACCES'])).toBe(
        'human/FEEDBACK.md · decisions/DECISIONS.md',
      )

      // 3) Brief renders the matching banner and interpolates the offending file name.
      root.render(React.createElement('div', null, briefDocument({
        t: key => (key === 'brief.gateErrors' ? 'gate=({files})' : key),
        p: makeProj(['human/FEEDBACK.md: G12: table has no delimiter row'], []),
        cwd: '/ws',
        sessionId: 'session-1',
        openDocument: () => true,
      })))
      await waitForCondition(() => (mountEl.textContent ?? '').includes('gate=(human/FEEDBACK.md)'), 2000, 'gate banner interpolates file')
      expect(mountEl.textContent ?? '').not.toContain('brief.degraded')

      root.render(React.createElement('div', null, briefDocument({
        t,
        p: makeProj(['basis/BASIS.md: EACCES'], ['basis/BASIS.md: EACCES']),
        cwd: '/ws',
        sessionId: 'session-1',
        openDocument: () => true,
      })))
      await waitForCondition(() => (mountEl.textContent ?? '').includes('brief.degraded'), 2000, 'read failure banner renders')
      expect(mountEl.textContent ?? '').not.toContain('brief.gateErrors')

      // 4) FinalLink refuses cleanly and prevents raw navigation when openDocument returns false.
      root.render(React.createElement(FinalLink, {
        key: 'final-refusal',
        finalExists: true,
        sessionId: 'session-1',
        runPath: '/ws/runs/case-a',
        label: 'final-refusal-link',
        failedLabel: 'doc.openFailed',
        openDocument: () => false,
      }))
      await waitForCondition(
        () => (mountEl.querySelector('a')?.textContent ?? '') === 'final-refusal-link',
        2000,
        'FinalLink renders',
      )
      const refusalAnchor = mountEl.querySelector<HTMLAnchorElement>('a')
      const refusalEv = new MouseEvent('click', { bubbles: true, cancelable: true })
      refusalAnchor?.dispatchEvent(refusalEv)
      expect(refusalEv.defaultPrevented).toBe(true)
      await waitForCondition(() => (mountEl.textContent ?? '').includes('doc.openFailed'), 2000, 'FinalLink shows refusal')

      // 5) Fault injection: throwing openDocument degrades to visible refusal in both FinalLink and EvidenceFooter.
      const prevWarn = console.warn
      console.warn = () => {}
      try {
        const throwingOpen = (): boolean => { throw new Error('viewer crashed') }
        root.render(React.createElement(FinalLink, {
          key: 'final-throw',
          finalExists: true,
          sessionId: 'session-1',
          runPath: '/ws/runs/case-a',
          label: 'final-throw-link',
          failedLabel: 'doc.openFailed',
          openDocument: throwingOpen,
        }))
        await waitForCondition(
          () => (mountEl.querySelector('a')?.textContent ?? '') === 'final-throw-link'
            && !(mountEl.textContent ?? '').includes('doc.openFailed'),
          2000,
          'FinalLink fault test renders',
        )
        const throwEv = new MouseEvent('click', { bubbles: true, cancelable: true })
        mountEl.querySelector<HTMLAnchorElement>('a')?.dispatchEvent(throwEv)
        expect(throwEv.defaultPrevented).toBe(true)
        await waitForCondition(() => (mountEl.textContent ?? '').includes('doc.openFailed'), 2000, 'FinalLink catches throw')

        root.render(React.createElement(EvidenceFooter, {
          key: 'evidence-throw',
          t,
          sessionId: 'session-1',
          runPath: '/ws/runs/case-a',
          finalExists: false,
          finalLabel: 'final',
          steps: [{ id: 'basis', state: 'ran' }],
          openDocument: throwingOpen,
        }))
        await waitForCondition(
          () => [...mountEl.querySelectorAll('button')].some(b => (b.textContent ?? '').trim() === 'doc.basis')
            && !(mountEl.textContent ?? '').includes('doc.openFailed'),
          2000,
          'EvidenceFooter fault test renders',
        )
        const throwBasisBtn = [...mountEl.querySelectorAll<HTMLButtonElement>('button')].find(b => (b.textContent ?? '').trim() === 'doc.basis')
        throwBasisBtn?.click()
        await waitForCondition(() => (mountEl.textContent ?? '').includes('doc.openFailed'), 2000, 'EvidenceFooter catches throw')
      } finally {
        console.warn = prevWarn
      }
    } finally {
      cleanup()
    }
  })
})
