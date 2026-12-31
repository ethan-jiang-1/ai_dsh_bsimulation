import { describe, it, expect } from 'vitest'
import * as React from 'react'
import type { SessionInputShell } from '../../vendor/dsh/packages/client/ui-conversation/lib/types/client/input/facade.js'
import type { TestClient } from '../../vendor/dsh/packages/test-support/client-runtime/lib/types/assembly/index.js'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ImportFolderEntry, importFolderForSession, resetIntakeState } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'
import { resetSettings, updateSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { ComposerBlockState, SessionSummary, SessionsSnapshot } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { markViewSession } from '../../packages/bizsim-pack/src/client/contract/viewer-lock.ts'
import { ExpertToolCard } from '../../packages/bizsim-pack/src/client/expert/tool-views.tsx'
import { ComposerPlaceholder, HeroOptionsEntry, QuickstartDock, resetQuickstartState } from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx'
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

describe('Whole-Client DSH Web + BizSim intake, QuickstartDock, HeroOptionsEntry & ExpertToolCard', () => {
  installWholeClientTestHooks()

  it('QuickstartDock and sibling intake controls stay hidden on run-bound readonly viewers while projection is loading or errored', async () => {
    const prevFetch = globalThis.fetch
    const pendingProj: { resolve: ((r: Response) => void) | null } = { resolve: null }
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection') && url.includes('sess-loading-malformed')) {
        return new Promise<Response>((resolve) => { pendingProj.resolve = resolve })
      }
      if (url.includes('bizsim/projection') && url.includes('sess-errored-malformed')) {
        return Promise.resolve(new Response(
          JSON.stringify({ run: { id: 'case-malformed', path: '/ws/runs/case-malformed' }, error: 'corrupt brief' }),
          { status: 500, headers: { 'content-type': 'application/json' } },
        ))
      }
      if (url.includes('bizsim/projection') && url.includes('sess-blank-clean')) {
        return Promise.resolve(new Response(
          JSON.stringify({ run: null, code: 'no-run', errors: [], missing: [] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mock } = makeWholeClientMock()
    let client: TestClient | undefined
    let inputShell: SessionInputShell | undefined
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const t = ctx.locale.bind('bizsim')
      resetIntakeState()
      resetQuickstartState()
      const testInput = createTestInputShell(client)
      inputShell = testInput.shell

      markViewSession('sess-loading-malformed', true)
      const loadingSession: SessionSummary = {
        id: 'sess-loading-malformed',
        sessionId: 'sess-loading-malformed',
        cwd: '/ws',
        blank: true,
        projectionValues: { agentPreset: 'lead', workingDirectory: '/ws/runs/case-malformed' },
      }
      const workspaces = makeWorkspacesStub([{ workspaceId: 'ws-alpha', path: '/ws', title: 'Alpha Project' }])
      const renderIntakeSuite = (sessionObj: SessionSummary, extraProps: { composerBlock?: ComposerBlockState } = {}) => {
        root.render(
          React.createElement(
            'div',
            null,
            React.createElement(QuickstartDock, {
              t,
              sessionId: sessionObj.sessionId,
              cwd: sessionObj.cwd,
              session: sessionObj,
              input: { draft: '' },
              inputActions: testInput.actions,
              onImportFolder: () => {},
              ...extraProps,
            }),
            React.createElement(HeroOptionsEntry, {
              t,
              sessionId: sessionObj.sessionId,
              cwd: sessionObj.cwd,
              workspaces,
              session: sessionObj,
              onOpenCases: () => {},
              onOpenSettings: () => {},
            }),
            React.createElement(ImportFolderEntry, {
              t,
              sessionId: sessionObj.sessionId,
              cwd: sessionObj.cwd,
              session: sessionObj,
              onImportFolder: () => {},
            }),
          ),
        )
      }

      renderIntakeSuite(loadingSession, { composerBlock: { reason: t('viewer.composerBlocked') } })
      await new Promise(r => setTimeout(r, 80))
      expect(mountEl.querySelector('.bsim-intake-strip')).toBeNull()
      expect(mountEl.querySelector('.bsim-hero-options')).toBeNull()
      expect(mountEl.querySelector('button.bsim-toolbar-entry')).toBeNull()

      const erroredSession: SessionSummary = {
        id: 'sess-errored-malformed',
        sessionId: 'sess-errored-malformed',
        cwd: '/ws',
        blank: true,
        projectionValues: { agentPreset: 'lead', workingDirectory: '/ws/runs/case-malformed' },
      }
      renderIntakeSuite(erroredSession)
      await new Promise(r => setTimeout(r, 80))
      expect(mountEl.querySelector('.bsim-intake-strip')).toBeNull()
      expect(mountEl.querySelector('.bsim-hero-options')).toBeNull()
      expect(mountEl.querySelector('button.bsim-toolbar-entry')).toBeNull()

      const cleanSession: SessionSummary = {
        id: 'sess-blank-clean',
        sessionId: 'sess-blank-clean',
        cwd: '/ws',
        blank: true,
        projectionValues: { agentPreset: 'lead', workingDirectory: '/ws' },
      }
      renderIntakeSuite(cleanSession, { composerBlock: { reason: 'Select model first' } })
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-v7-card').length === 3 && Boolean(mountEl.querySelector('.bsim-hero-options')),
        4000,
        'clean blank_intake renders QuickstartDock 3 cards and HeroOptionsEntry',
      )
      expect(mountEl.querySelectorAll('.bsim-v7-card').length).toBe(3)
    } finally {
      markViewSession('sess-loading-malformed', false)
      pendingProj.resolve?.(new Response(JSON.stringify({ run: null, code: 'no-run' }), { status: 200 }))
      inputShell?.dispose()
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('ExpertToolCard resolves 0.2.2 short names via useProjection, hides inspect on unresolved short names or external mode, and preserves legacy UUID fallback', async () => {
    const t = (key: string) => ZH[key] ?? key
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      const opened: string[] = []
      const openResource = (address: string) => {
        opened.push(address)
        return true
      }
      const coldSessions = <R>(sel: (s: SessionsSnapshot) => R) => sel({ byId: {}, projectionsBySession: {} })
      const resolvedUuid = '550e8400-e29b-41d4-a716-446655440000'
      const legacyUuid = '11111111-2222-3333-4444-555555555555'

      const useLiveProjection = (key: string) => (
        key === 'subagentCatalog'
          ? [{ id: resolvedUuid, name: 'analyst-1', mode: 'continuable' }]
          : undefined
      )
      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'analyst',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: useLiveProjection,
          openResource,
          block: {
            kind: 'tool-result',
            meta: { name: 'analyst-1' },
            call: { argsRaw: JSON.stringify({ description: 'Check cash runway' }) },
            content: [{ type: 'text', text: 'started subagent analyst-1' }],
          },
        }),
      )
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-expert-card')), 2000, 'case A renders')
      const inspectA = [...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('tool.openSubagent')))
      expect(inspectA).toBeTruthy()
      inspectA?.click()
      expect(opened).toEqual([`dsh-resource://subagentchat/session/${resolvedUuid}?parent=session-parent-1&mode=continuable`])

      opened.length = 0
      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'analyst',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: () => undefined,
          openResource,
          block: {
            kind: 'tool-result',
            meta: { name: 'analyst-1' },
            call: { argsRaw: JSON.stringify({ description: 'Unresolved short name' }) },
            content: [{ type: 'text', text: 'started subagent analyst-1' }],
          },
        }),
      )
      await waitForCondition(() =>  mountEl.textContent?.includes('Unresolved short name'), 2000, 'case B renders')
      const inspectB = [...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('tool.openSubagent')))
      expect(inspectB).toBeUndefined()

      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'critic',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: (key: string) => (
            key === 'subagentCatalog' ? [{ id: resolvedUuid, name: 'critic-1', mode: 'external' }] : undefined
          ),
          openResource,
          block: {
            kind: 'tool-result',
            meta: { name: 'critic-1' },
            call: { argsRaw: JSON.stringify({ description: 'External worker' }) },
            content: [{ type: 'text', text: 'started subagent critic-1' }],
          },
        }),
      )
      await waitForCondition(() =>  mountEl.textContent?.includes('External worker'), 2000, 'case C renders')
      const inspectC = [...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('tool.openSubagent')))
      expect(inspectC).toBeUndefined()

      opened.length = 0
      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'critic',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: () => undefined,
          openResource,
          block: {
            kind: 'tool-result',
            meta: { subagentId: legacyUuid },
            call: { argsRaw: JSON.stringify({ description: 'Legacy UUID child' }) },
            content: [{ type: 'text', text: `started background subagent job ${legacyUuid}` }],
          },
        }),
      )
      await waitForCondition(() =>  mountEl.textContent?.includes('Legacy UUID child'), 2000, 'case D renders')
      const inspectD = [...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('tool.openSubagent')))
      expect(inspectD).toBeTruthy()
      inspectD?.click()
      expect(opened).toEqual([`dsh-resource://subagentchat/session/${legacyUuid}?parent=session-parent-1&mode=continuable`])
    } finally {
      cleanup()
    }
  })

  it('QuickstartDock suppresses standalone Excel warning when a narrative plan document is attached alongside Excel', async () => {
    resetQuickstartState()
    resetIntakeState()
    const t = (key: string) => ZH[key] ?? key
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      const baseProps = {
        t,
        sessionId: 'sess-excel-mix',
        session: { id: 'sess-excel-mix', cwd: '/ws/project-a', blank: true, projectionValues: { agentPreset: 'lead' } },
        hostDefaultPreset: 'lead',
        inputActions: { setDraft: () => {} },
      }

      root.render(
        React.createElement(QuickstartDock, {
          ...baseProps,
          input: {
            draft: '',
            attachments: [
              { name: 'sample-bp.pdf' },
              { name: 'financials.xlsx' },
            ],
          },
        }),
      )
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-intake-cue')), 2000, 'mixed cue renders')
      expect(mountEl.textContent ?? '').toContain(t('intake.cue.docReady'))
      expect(mountEl.textContent ?? '').not.toContain(t('intake.cue.excelWarn'))

      root.render(
        React.createElement(QuickstartDock, {
          ...baseProps,
          input: {
            draft: '',
            attachments: [{ name: 'financials.xlsx' }],
          },
        }),
      )
      await waitForCondition(() => (mountEl.textContent ?? '').includes(t('intake.cue.excelWarn')), 2000, 'standalone excel warns')
      expect(mountEl.textContent ?? '').toContain(t('intake.cue.excelWarn'))
    } finally {
      cleanup()
      resetQuickstartState()
      resetIntakeState()
    }
  })

  it('QuickstartDock idea card switches ComposerPlaceholder copy in zh/en without calling setDraft', async () => {
    resetQuickstartState()
    resetIntakeState()
    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      for (const dict of [ZH, EN] as const) {
        resetQuickstartState()
        resetIntakeState()
        const t = (key: string) => dict[key] ?? key
        const drafts: string[] = []
        root.render(
          React.createElement(
            React.Fragment,
            null,
            React.createElement(ComposerPlaceholder, { t, sessionId: 'sess-idea-ph', matched: 'sess-idea-ph' }),
            React.createElement(QuickstartDock, {
              t,
              sessionId: 'sess-idea-ph',
              session: { id: 'sess-idea-ph', cwd: '/ws/project-a', blank: true, projectionValues: { agentPreset: 'lead' } },
              hostDefaultPreset: 'lead',
              input: { draft: '' },
              inputActions: { setDraft: (v) => { drafts.push(v) } },
              onImportFolder: () => {},
            }),
          ),
        )
        await waitForCondition(
          () => Boolean(mountEl.querySelector('[data-bizsim-placeholder="default"]')),
          2000,
          'default placeholder renders',
        )
        expect(mountEl.querySelector('[data-bizsim-placeholder]')?.textContent).toBe(t('intake.placeholder.blank'))
        const ideaBtn = [...mountEl.querySelectorAll('button')].find(b => b.textContent?.includes(t('intake.v7.ideaTitle')))
        expect(ideaBtn).toBeTruthy()
        ideaBtn?.click()
        await waitForCondition(
          () => Boolean(mountEl.querySelector('[data-bizsim-placeholder="idea"]')),
          2000,
          'idea placeholder switches after click',
        )
        expect(drafts).toEqual([])
        expect(mountEl.querySelector('[data-bizsim-placeholder]')?.textContent).toBe(t('intake.placeholder.idea'))
        expect(ideaBtn?.getAttribute('aria-pressed')).toBe('true')
      }
    } finally {
      cleanup()
      resetQuickstartState()
      resetIntakeState()
    }
  })

  it('QuickstartDock renders bilingual single-file PDF/PPT guidance alongside the multi-file folder card without jargon', async () => {
    resetQuickstartState()
    resetIntakeState()
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      for (const [dict, expectFolderTitle] of [
        [ZH, /商业计划书|目录|文件夹|资料包/],
        [EN, /business plan|folder/i],
      ] as const) {
        const t = (key: string) => dict[key] ?? key
        root.render(
          React.createElement(QuickstartDock, {
            t,
            sessionId: 'sess-single-hint',
            session: { id: 'sess-single-hint', cwd: '/ws/project-a', blank: true, projectionValues: { agentPreset: 'lead' } },
            hostDefaultPreset: 'lead',
            input: { draft: '' },
            inputActions: { setDraft: () => {} },
            onImportFolder: () => {},
          }),
        )
        await waitForCondition(
          () => Boolean(mountEl.querySelector('.bsim-v7-cards'))
            && (mountEl.textContent ?? '').includes(t('intake.v7.uploadTitle')),
          2000,
          'quickstart cards render in active locale',
        )
        const txt = mountEl.textContent ?? ''
        expect(mountEl.querySelector('.bsim-v7-head')).toBeNull()
        expect(mountEl.querySelector('.bsim-intake-formats')).toBeNull()
        expect(txt).toContain(t('intake.v7.uploadDesc'))
        const firstCardTitle = mountEl.querySelector('.bsim-v7-card--primary .bsim-v7-card-title')?.textContent ?? ''
        expect(firstCardTitle).toMatch(expectFolderTitle)
        expect(txt).not.toMatch(/\b(H0|SRC-1|Lead)\b/)
      }
    } finally {
      cleanup()
      resetQuickstartState()
      resetIntakeState()
    }
  })

  it('HeroOptionsEntry reports truthful settings state when workspace settings are unavailable, errored, or unpersisted custom', async () => {
    resetStore()
    resetSettings()
    resetQuickstartState()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection')) {
        return Promise.resolve(new Response(JSON.stringify({ code: 'no-run', error: 'no run' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        }))
      }
      if (url.includes('bizsim/run-settings') && url.includes(encodeURIComponent('/ws/default'))) {
        return Promise.resolve(new Response(JSON.stringify({ settings: null, code: 'dsh-default-workspace' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
      }
      if (url.includes('bizsim/run-settings') && url.includes(encodeURIComponent('/ws/err500'))) {
        return Promise.resolve(new Response(JSON.stringify({ error: 'internal failure' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        }))
      }
      if (url.includes('bizsim/run-settings') && url.includes(encodeURIComponent('/ws/custom-draft'))) {
        return Promise.resolve(new Response(JSON.stringify({
          settings: { pace: 'fast', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'zh' },
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      root.render(React.createElement(HeroOptionsEntry, {
        t,
        locale: 'zh',
        sessionId: 'sess-hero-default',
        session: { id: 'sess-hero-default', cwd: '/ws/default', blank: true, projectionValues: { agentPreset: 'lead' } },
        onOpenSettings: () => {},
      }))
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['settings.entry'] ?? '')
          && !(mountEl.textContent ?? '').includes(ZH['settings.pace.auto'] ?? ''),
        3000,
        'unavailable workspace drops fake Auto pace',
      )
      expect(mountEl.textContent ?? '').toBe(ZH['settings.entry'])

      root.render(React.createElement(HeroOptionsEntry, {
        t,
        locale: 'zh',
        sessionId: 'sess-hero-500',
        session: { id: 'sess-hero-500', cwd: '/ws/err500', blank: true, projectionValues: { agentPreset: 'lead' } },
        onOpenSettings: () => {},
      }))
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['settings.entryUnread'] ?? ''),
        3000,
        'HTTP 500 shows settings.entryUnread',
      )
      expect(mountEl.textContent ?? '').not.toContain(ZH['settings.pace.auto'])

      root.render(React.createElement(HeroOptionsEntry, {
        t,
        locale: 'zh',
        sessionId: 'sess-hero-custom',
        session: { id: 'sess-hero-custom', cwd: '/ws/custom-draft', blank: true, projectionValues: { agentPreset: 'lead' } },
        onOpenSettings: () => {},
      }))
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['settings.pace.fast'] ?? ''),
        3000,
        'hydrated workspace shows persisted Fast pace',
      )
      updateSettings('/ws/custom-draft', {
        pace: 'custom',
        pace_text: '',
        evidence: 'auto',
        evidence_text: '',
        output: 'auto',
        output_text: '',
        locale: 'zh',
      })
      await new Promise(r => setTimeout(r, 80))
      expect(mountEl.textContent ?? '').toContain(ZH['settings.pace.fast'])
      expect(mountEl.textContent ?? '').not.toContain(ZH['settings.pace.custom'])
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetSettings()
      resetQuickstartState()
      resetStore()
    }
  })

  it('mounts registered tool.call.toolview slots for bizsim_calc, bizsim_state, and bizsim_check cleanly in whole-client runtime', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()
    const { mountEl, root, cleanup } = mountDomContainer()
    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      const clientCtx = readWholeClientCtx(client)
      const t = clientCtx.locale.bind('bizsim')
      const toolSlots = clientCtx.slots?.entries?.('tool.call.toolview') ?? []
      const calcSlot = toolSlots.find(s => (s.key ?? s.options?.key) === 'bizsim_calc')
      expect(calcSlot).toBeTruthy()
      expect(toolSlots.some(s => (s.key ?? s.options?.key) === 'bizsim_state')).toBe(true)
      expect(toolSlots.some(s => (s.key ?? s.options?.key) === 'bizsim_check')).toBe(true)
      if (calcSlot?.component) {
        root.render(React.createElement(calcSlot.component as React.ComponentType<Record<string, unknown>>, {
          t,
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
                formula_result: { formula_ref: 'calc.runway.v1', value: 14.2, unit: 'months' },
                outputs: [],
              }),
            }],
          },
        }))
        await waitForCondition(() => (mountEl.textContent ?? '').includes('14.2'), 2000, 'bizsim_calc slot component renders formula result')
        expect(mountEl.textContent ?? '').toContain('14.2')
      }
    } finally {
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
      resetStore()
    }
  })

  it('QuickstartDock differentiates clean all-clear folder receipts from blind-spot warn receipts without raw/ links in zh and en', async () => {
    const prevFetch = globalThis.fetch
    const prevPicker = (globalThis as { __DSH_DIRECTORY_PICKER__?: unknown }).__DSH_DIRECTORY_PICKER__
    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      ;(globalThis as { __DSH_DIRECTORY_PICKER__?: unknown }).__DSH_DIRECTORY_PICKER__ = {
        pick: () => Promise.resolve('/external/bp-pack'),
      }

      for (const [label, dict] of [['zh', ZH], ['en', EN]] as const) {
        resetQuickstartState()
        resetIntakeState()
        const t = (key: string) => dict[key] ?? key

        // 1. Clean folder import -> calm ready cue + all-clear text, no warning details drawer.
        globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({
          sourceName: 'clean-pack',
          manifestRel: 'runs/_inbox-clean/manifest.json',
          summary: { total: 2, converted: 2, rawOnly: 0, scannedPdf: 0, skipped: 0 },
          files: [
            { relPath: 'plan.docx', format: 'docx', status: 'converted' },
            { relPath: 'deck.pptx', format: 'pptx', status: 'converted' },
          ],
        }), { status: 201, headers: { 'content-type': 'application/json' } }))

        root.render(React.createElement(QuickstartDock, {
          t,
          sessionId: `sess-clean-${label}`,
          session: { id: `sess-clean-${label}`, cwd: '/ws/project-a', blank: true, projectionValues: { agentPreset: 'lead' } },
          hostDefaultPreset: 'lead',
          inputActions: { setDraft: () => {} },
        }))
        const cleanImport = await importFolderForSession({
          sessionId: `sess-clean-${label}`,
          workspace: '/ws/project-a',
          inputActions: { setDraft: () => {} },
          t,
        })
        expect(cleanImport.ok).toBe(true)
        await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-intake-cue--ready')), 2000, `${label} clean cue`)
        expect(mountEl.querySelector('.bsim-intake-cue--warn')).toBeNull()
        expect(mountEl.querySelector('details.bsim-intake-receipt-details')).toBeNull()
        expect(mountEl.textContent ?? '').toContain(t('intake.importAllClear'))

        // 2. Folder import with raw_only, image-only PDF pages, and bpTruncated -> warn cue + expandable <details>, zero raw/ links.
        globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({
          sourceName: 'gap-pack',
          manifestRel: 'runs/_inbox-gap/manifest.json',
          summary: { total: 3, converted: 2, rawOnly: 1, scannedPdf: 0, skipped: 0 },
          bpTruncated: true,
          omittedFromBp: ['notes/extra.md'],
          files: [
            {
              relPath: 'deck.pdf',
              format: 'pdf',
              status: 'converted',
              rawRel: 'raw/01-deck.pdf',
              signals: { imageOnlyPages: [2, 5] },
              notices: ['pdf_image_pages'],
            },
            {
              relPath: 'legacy.xls',
              format: 'xls',
              status: 'raw_only',
              rawOnly: true,
              rawRel: 'raw/02-legacy.xls',
              notices: ['raw_only_spreadsheet'],
            },
            {
              relPath: 'notes/extra.md',
              format: 'md',
              status: 'converted',
            },
          ],
        }), { status: 201, headers: { 'content-type': 'application/json' } }))

        root.render(React.createElement(QuickstartDock, {
          t,
          sessionId: `sess-gap-${label}`,
          session: { id: `sess-gap-${label}`, cwd: '/ws/project-a', blank: true, projectionValues: { agentPreset: 'lead' } },
          hostDefaultPreset: 'lead',
          inputActions: { setDraft: () => {} },
        }))
        const gapImport = await importFolderForSession({
          sessionId: `sess-gap-${label}`,
          workspace: '/ws/project-a',
          inputActions: { setDraft: () => {} },
          t,
        })
        expect(gapImport.ok).toBe(true)
        await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-intake-cue--warn')), 2000, `${label} warn cue`)
        expect(mountEl.querySelector('.bsim-intake-cue--ready')).toBeNull()
        const details = mountEl.querySelector('details.bsim-intake-receipt-details')
        expect(details).toBeTruthy()
        const detailsText = details?.textContent ?? ''
        expect(detailsText).toContain('deck.pdf')
        expect(detailsText).toContain('legacy.xls')
        expect(detailsText).toContain('notes/extra.md')
        expect(detailsText).toContain(t('intake.notice.pdf_image_pages'))
        expect(detailsText).toContain(t('intake.notice.raw_only_spreadsheet'))
        expect(detailsText).toContain(t('intake.notice.bp_assembled_truncated'))
        expect(mountEl.innerHTML).not.toContain('input/materials/raw/')
        expect(details?.querySelector('a')).toBeNull()
      }
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      ;(globalThis as { __DSH_DIRECTORY_PICKER__?: unknown }).__DSH_DIRECTORY_PICKER__ = prevPicker
      resetQuickstartState()
      resetIntakeState()
    }
  })
})
