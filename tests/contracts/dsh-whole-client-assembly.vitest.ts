import { describe, it, expect } from 'vitest'
import type { TestClient } from '../../vendor/dsh/packages/test-support/client-runtime/lib/types/assembly/index.js'
import { ok, openStream } from '../../vendor/dsh/packages/test-support/remote-mock/lib/types/index.js'
import * as settingsGeneralLocales from '../../vendor/dsh/packages/client/ui-settings-general/lib/types/client/locales.js'
import { SHIPPED_LOCALE_IDS } from '../../vendor/dsh/scripts/shipped-locales.ts'
import { WELCOME_NOTICE_VERSION } from '../../vendor/dsh/packages/client/ui-settings-models/src/onboarding-copy.ts'
import {
  registerCockpitRoutes,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../packages/bizsim-pack/src/cockpit/routes.ts'
import { CASES_ID, KIND } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { openCockpitTab } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { resetIntakeState } from '../../packages/bizsim-pack/src/client/contract/intake-actions.tsx'
import { resetQuickstartState } from '../../packages/bizsim-pack/src/client/intake/quickstart.tsx'
import {
  captureBenignSlotCrashes,
  composeBizSimWebRoster,
  installWholeClientTestHooks,
  makeBizSimFetchStub,
  makeWholeClientMock,
  openSettingsModal,
  readWholeClientCtx,
  requestUrl,
  startWholeClient,
  waitForCondition,
} from '../helpers/whole-client-harness.ts'

describe('Whole-Client DSH Web + BizSim assembly: roster, slots & chrome invariants', () => {
  installWholeClientTestHooks()

  it('mounts the composed 66-plugin roster, switches locale live, opens Cases, asserts zero unmatched RPCs, and disposes/remounts cleanly', async () => {
    const { roster, disabledNames } = await composeBizSimWebRoster()

    const expectedDisabled = [
      '@deepseek-ai/dsh-client-ui-plugin-manager',
      '@deepseek-ai/dsh-client-ui-schedule',
      '@deepseek-ai/dsh-client-ui-entry-customization',
      '@deepseek-ai/dsh-client-ui-sidebar-terminal',
      '@deepseek-ai/dsh-client-ui-goal',
      '@deepseek-ai/dsh-client-ui-skill',
      '@deepseek-ai/dsh-client-ui-plan',
      '@deepseek-ai/dsh-client-ui-jobs',
      '@deepseek-ai/dsh-client-ui-cordis',
      '@deepseek-ai/dsh-client-ui-workflow-run',
      '@deepseek-ai/dsh-client-ui-message-feedback',
      '@deepseek-ai/dsh-client-ui-settings-shell',
      '@deepseek-ai/dsh-client-ui-settings-agent-loop',
      '@deepseek-ai/dsh-client-ui-settings-subagent',
      '@deepseek-ai/dsh-client-ui-settings-web-search',
      '@deepseek-ai/dsh-client-ui-shortcuts',
      '@deepseek-ai/dsh-client-ui-settings-session-log',
      '@deepseek-ai/dsh-client-ui-sidebar-files',
      '@deepseek-ai/dsh-client-ui-agent-team',
      '@deepseek-ai/dsh-client-ui-brand-official',
    ]
    for (const pkg of expectedDisabled) {
      expect(disabledNames.has(pkg)).toBe(true)
      expect(roster.rows.some(row => row.name === pkg)).toBe(false)
    }
    for (const requiredPkg of [
      '@deepseek-ai/dsh-client-shortcuts',
      '@deepseek-ai/dsh-client-ui-deliverables',
      '@deepseek-ai/dsh-client-ui-open-in-app',
      '@deepseek-ai/dsh-client-ui-sidebar-documentpreview',
      '@deepseek-ai/dsh-client-ui-user-questions',
      '@deepseek-ai/dsh-client-ui-subagent',
    ]) {
      expect(roster.rows.some(row => row.name === requiredPkg)).toBe(true)
    }
    expect(roster.rows.length).toBeGreaterThanOrEqual(40)

    const prevFetch = globalThis.fetch
    const { slotCrashes, restore: restoreError } = captureBenignSlotCrashes()
    const fetchedUrls: string[] = []
    globalThis.fetch = makeBizSimFetchStub(fetchedUrls)

    const { mock, mutatedSettings } = makeWholeClientMock()
    const hasBizSimStyle = () => [...document.querySelectorAll('style')].some(
      style => style.textContent?.includes('.bsim-'),
    )
    let client: TestClient | undefined
    try {
      client = await startWholeClient({ roster, mock })
      const ctx = readWholeClientCtx(client)
      expect(Boolean(ctx.sidebarRight)).toBe(true)
      expect(Boolean(ctx.uiWorkspace)).toBe(true)
      expect(Boolean(ctx.sessions)).toBe(true)
      expect(Boolean(ctx.locale)).toBe(true)
      expect(hasBizSimStyle()).toBe(true)

      const initialText = document.body.textContent ?? ''
      expect(initialText).toContain('BizSim')
      const sidebarMarkSlot = document.querySelector('[data-slot="sidebar.brand.mark"]')
      const sidebarNameSlot = document.querySelector('[data-slot="sidebar.brand.name"]')
      expect(sidebarMarkSlot?.querySelector('[data-bizsim-hero-mark]')).toBeNull()
      expect(sidebarNameSlot?.textContent ?? '').toBe('BizSim')
      const heroSlot = document.querySelector('[data-slot="conversation.hero.brand.mark"]')
      expect(heroSlot).toBeTruthy()
      expect(heroSlot?.querySelector('[data-bizsim-hero-mark]')).toBeTruthy()
      expect(heroSlot?.textContent ?? '').toContain('Business Simulation')
      const surfaceStyle = document.getElementById('bizsim-surface')?.textContent ?? ''
      expect(surfaceStyle).toContain('[data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]')
      expect(initialText).not.toContain('Plugins')
      expect(initialText).not.toContain('Automations')
      expect(initialText).not.toContain('New Terminal')

      const t = ctx.locale.bind('bizsim')
      expect(t('brief.title')).toBe('Decision brief')

      ctx.locale.setLocale('zh')
      await waitForCondition(
        () => (document.body.textContent ?? '').includes('案件'),
        4000,
        'Chinese locale DOM update (案件)',
      )
      expect(
        document.querySelector('[data-slot="conversation.hero.brand.mark"]')?.textContent ?? '',
      ).toContain('商业推演工作台')
      expect(ctx.locale.bind('bizsim')('brief.title')).toBe('决策简报')
      const zhText = document.body.textContent ?? ''
      expect(zhText).not.toContain('brief.title')
      expect(zhText).not.toContain('cases.title')
      expect(zhText).not.toContain('settings.entry')

      ctx.locale.setLocale('en')
      await waitForCondition(
        () => (document.body.textContent ?? '').includes('Cases'),
        4000,
        'English locale DOM restore (Cases)',
      )
      expect(ctx.locale.bind('bizsim')('brief.title')).toBe('Decision brief')
      expect(mutatedSettings.length).toBe(2)

      await waitForCondition(
        () => fetchedUrls.some(u => u.includes('bizsim/projection'))
          && (document.body.textContent ?? '').includes('Brief'),
        4000,
        'initial session + BizSim right-sidebar hub mount',
      )

      const casesButton = document.querySelector('button[aria-label="Cases"]') as HTMLElement | null
      expect(casesButton).toBeTruthy()
      casesButton?.click()

      await waitForCondition(
        () => fetchedUrls.some(u => u.includes('bizsim/cases'))
          && Boolean(document.querySelector('.bsim-case'))
          && (document.body.textContent ?? '').includes('Should Alpha enter DACH in Q4?'),
        4000,
        () => `Cases render (fetched=${JSON.stringify(fetchedUrls)}, hasMaster=${
          Boolean(document.querySelector('.bsim-cases-master'))
        }, panel=${JSON.stringify(ctx.layout?.panelInfo?.getSnapshot?.())})`,
      )
      expect(document.querySelector('.bsim-cases-master')).toBeTruthy()
      expect(document.querySelector('.bsim-case-question-title')?.getAttribute('title')).toBe('case-alpha')
      expect(document.querySelector('.bsim-case-slug')).toBeNull()

      mock.assertNoUnmatched()
      expect(slotCrashes).toEqual([])
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }

    expect(hasBizSimStyle()).toBe(false)

    const remountFetchedUrls: string[] = []
    globalThis.fetch = makeBizSimFetchStub(remountFetchedUrls)
    const { mock: mock2 } = makeWholeClientMock()
    let client2: TestClient | undefined
    try {
      client2 = await startWholeClient({ roster, mock: mock2 })
      const ctx2 = readWholeClientCtx(client2)
      expect(hasBizSimStyle()).toBe(true)
      expect(document.body.textContent ?? '').toContain('BizSim')
      expect(ctx2.locale.bind('bizsim')('brief.title')).toBe('Decision brief')

      await waitForCondition(
        () => remountFetchedUrls.some(u => u.includes('bizsim/projection'))
          && (document.body.textContent ?? '').includes('Brief'),
        4000,
        'remount initial session + BizSim right-sidebar hub settle',
      )
      mock2.assertNoUnmatched()
      expect(slotCrashes).toEqual([])
    } finally {
      await client2?.dispose()
      globalThis.fetch = prevFetch
      restoreError()
    }

    expect(hasBizSimStyle()).toBe(false)
  })

  it('hides settings.action Open configuration file button inside real ui-slots wrapper without hiding general settings', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()
    mock.unary('settings/describe', () => ok({ writable: true, hasDocument: true, namespaces: [] }))

    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      await openSettingsModal()
      await waitForCondition(
        () => Boolean(document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.action"] button')),
        4000,
        () => `Settings modal and settings.action button mount (slotHtml=${
          document.querySelector('[data-slot="settings.action"]')?.outerHTML ?? 'null'
        })`,
      )

      const actionSlot = document.querySelector(
        '[data-shortcut-modal="settings"] [data-slot="settings.action"]',
      ) as HTMLElement | null
      expect(actionSlot).toBeTruthy()
      expect(actionSlot?.style.display).toBe('contents')
      const actionChild = actionSlot?.firstElementChild as HTMLElement | null
      expect(actionChild).toBeTruthy()
      expect(actionChild?.querySelector('button')).toBeTruthy()
      if (actionChild) expect(window.getComputedStyle(actionChild).display).toBe('none')

      const generalSlot = document.querySelector(
        '[data-shortcut-modal="settings"] [data-slot="settings.general.item"]',
      ) as HTMLElement | null
      expect(generalSlot).toBeTruthy()
      const visibleGeneralChildren = [...(generalSlot?.children ?? [])].filter(
        child => window.getComputedStyle(child as HTMLElement).display !== 'none',
      )
      expect(visibleGeneralChildren.length).toBeGreaterThanOrEqual(3)
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('SURFACE_CSS hides Settings Show coding view switch across all 8 DSH 0.2.2 built-in locales without hiding sibling General rows', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()
    mock.unary('settings/describe', () => ok({ writable: true, hasDocument: true, namespaces: [] }))

    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      await openSettingsModal()
      await waitForCondition(
        () => Boolean(document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.general.group.display.item"]')),
        4000,
        'Settings general slot mounts',
      )

      const ctx = readWholeClientCtx(client)
      const localeEntries: Array<[string, Record<string, string>]> = []
      for (const [code, dict] of Object.entries(settingsGeneralLocales)) {
        if (!dict || typeof dict !== 'object') continue
        const record = dict as Record<string, unknown>
        if (typeof record['developerTools.title'] === 'string') {
          localeEntries.push([code, record as Record<string, string>])
        }
      }
      expect(localeEntries.map(([code]) => code).sort()).toEqual([...SHIPPED_LOCALE_IDS].sort())

      for (const [code, dict] of localeEntries) {
        const expectedLabel = dict['developerTools.title']
        ctx.locale.setLocale(code)
        const findDevSwitch = () => {
          const slot = document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.general.group.display.item"]')
          if (!slot) return null
          return [...slot.querySelectorAll('button[role="switch"]')].find(
            btn => btn.getAttribute('aria-label') === expectedLabel,
          ) as HTMLElement | null
        }
        await waitForCondition(
          () => Boolean(findDevSwitch()),
          4000,
          `DeveloperToolsRow switch mounts for locale ${code} (${expectedLabel})`,
        )

        const generalSlot = document.querySelector(
          '[data-shortcut-modal="settings"] [data-slot="settings.general.group.display.item"]',
        ) as HTMLElement | null
        const devSwitch = findDevSwitch()
        expect(devSwitch).toBeTruthy()
        const devRow = [...(generalSlot?.children ?? [])].find(
          child => Boolean(devSwitch && child.contains(devSwitch)),
        ) as HTMLElement | undefined
        expect(devRow).toBeTruthy()
        if (devRow) {
          expect(
            window.getComputedStyle(devRow).display,
            `DeveloperToolsRow must be hidden in locale ${code} (${expectedLabel})`,
          ).toBe('none')
        }
        const visibleSiblings = [...(generalSlot?.children ?? [])].filter(
          child => child !== devRow && window.getComputedStyle(child as HTMLElement).display !== 'none',
        )
        expect(visibleSiblings.length, `Sibling General rows must remain visible in locale ${code}`)
          .toBeGreaterThanOrEqual(2)
      }
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('SURFACE_CSS hides DSH 0.2.2 data-composer-stat telemetry pills below composer while keeping input controls intact', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()

    const probeDock = document.createElement('div')
    probeDock.setAttribute('data-composer-dock', '')
    probeDock.innerHTML = [
      '<span data-composer-stat="activity">240 tok/s</span>',
      '<span data-composer-stat="usage">缓存命中 61%</span>',
      '<button type="button" data-composer-control="send">Send</button>',
    ].join('')
    document.body.appendChild(probeDock)

    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      expect(document.getElementById('bizsim-surface')).toBeTruthy()
      const activityPill = probeDock.querySelector('[data-composer-stat="activity"]') as HTMLElement
      const usagePill = probeDock.querySelector('[data-composer-stat="usage"]') as HTMLElement
      const sendBtn = probeDock.querySelector('[data-composer-control="send"]') as HTMLElement

      expect(window.getComputedStyle(activityPill).display).toBe('none')
      expect(window.getComputedStyle(usagePill).display).toBe('none')
      expect(window.getComputedStyle(sendBtn).display).not.toBe('none')

      await client.dispose()
      client = undefined
      expect(document.getElementById('bizsim-surface')).toBeNull()
      expect(window.getComputedStyle(activityPill).display).not.toBe('none')
      expect(window.getComputedStyle(usagePill).display).not.toBe('none')
    } finally {
      await client?.dispose()
      probeDock.remove()
      globalThis.fetch = prevFetch
    }
  })

  function blankLeadFixture() {
    resetQuickstartState()
    resetIntakeState()
    const prevFetch = globalThis.fetch
    const fetchedUrls: string[] = []
    const baseStub = makeBizSimFetchStub(fetchedUrls)
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection')) {
        fetchedUrls.push(url)
        return Promise.resolve(new Response(
          JSON.stringify({ code: 'no-case', error: 'no case' }),
          { status: 404, headers: { 'content-type': 'application/json' } },
        ))
      }
      return baseStub(input)
    }
    const { mock } = makeWholeClientMock()
    mock.load({
      unary: {
        'settings/describe': ok({
          writable: true,
          hasDocument: true,
          namespaces: [{
            ns: 'ui-settings-general',
            schema: {},
            value: { welcomeNoticeVersion: WELCOME_NOTICE_VERSION },
            autoGenerate: true,
            applies: 'live' as const,
            secrets: [],
            revision: 1,
          }],
        }),
        'agentPresets/list': ok({ presets: [{ id: 'lead', name: 'BizSim', isDefault: true }] }),
        'session/list': ok({
          items: [
            {
              sessionId: 'sess-alpha-1',
              title: '',
              displayTitle: '',
              cwd: '/ws',
              blank: true,
              running: false,
              updatedAt: 0,
            },
          ],
        }),
        'session/projections': () => ok({ kind: 'sequenced', asOfSeq: 1, values: { agentPreset: 'lead' } }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-alpha-1': {
                  asOfSeq: 1,
                  values: { agentPreset: 'lead' },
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
                  sessionIds: ['sess-alpha-1'],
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

    return { mock, prevFetch }
  }

  it('IA-1 returns to the same Lead draft, attachment and keyboard trigger without a live submission', async () => {
    const { mock, prevFetch } = blankLeadFixture()
    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const sid = 'sess-alpha-1'
      const footer = '[data-slot="sidebar.footer.action"] button[aria-label="推演原理与示例"]'
      const cards = () => document.querySelectorAll<HTMLButtonElement>('.bsim-v7-card')
      const page = () => document.querySelector<HTMLElement>('.bsim-guide')
      ctx.locale.setLocale('zh')
      await waitForCondition(() => cards().length === 3 && !!document.querySelector(footer), 4000, 'Chinese footer and three intake cards')
      expect(document.querySelector('[data-slot="sidebar.brand.name"]')?.textContent).toBe('商业推演 · BizSim')
      expect(document.querySelectorAll('.bsim-hero-brand-subtitle')).toHaveLength(1)
      const before = mock.log.calls('session/create').length
      const preview = cards()[2]
      preview?.focus()
      preview?.click()
      await waitForCondition(() => !!page()?.querySelector('h1')?.textContent?.includes('19 个月'), 4000, 'direct read-only result')
      page()?.querySelector('button')?.click()
      await waitForCondition(() => cards().length === 3, 4000, 'desk after sample')
      const binding = ctx.sessions?.binding?.(sid)
      expect(binding).toBeDefined()
      const conv = ctx.conversation
      const input = conv?.input?.for?.(binding?.ctx)
      if (!input || !conv) throw new Error('Missing native conversation input')
      const draft = '开第二家店，先核对租金。'
      input.actions.setDraft(draft)
      const file = new File([Uint8Array.of(137, 80, 78, 71)], 'rent.png', { type: 'image/png' })
      const ids = conv.createDrafts(sid, [file], false).map(item => item.id)
      expect(ids).toHaveLength(1)
      expect(input.actions.addAttachments(ids)).toBe(true)
      const launch = document.querySelector<HTMLButtonElement>(footer)
      launch?.focus()
      launch?.click()
      await waitForCondition(() => !!page()?.textContent?.includes('44,808'), 4000, 'guide starts with calculation')
      const steps = page()?.querySelectorAll<HTMLButtonElement>('[aria-pressed]')
      expect(steps).toHaveLength(4)
      expect(steps?.[1]?.getAttribute('aria-pressed')).toBe('true')
      for (const [i, text] of ['60 天', '44,808', '采购量', '试点'].entries()) {
        steps?.[i]?.click()
        await waitForCondition(() => !!page()?.textContent?.includes(text), 1500, text)
      }
      steps?.[0]?.focus()
      steps?.[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      await waitForCondition(() => steps?.[1]?.getAttribute('aria-pressed') === 'true', 1500, 'ArrowRight switches step')
      steps?.[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
      await waitForCondition(() => steps?.[0]?.getAttribute('aria-pressed') === 'true', 1500, 'ArrowLeft switches step')
      expect(page()?.querySelectorAll('.bsim-guide-method-card')).toHaveLength(4)
      expect(page()?.querySelectorAll('.bsim-guide-boundary')).toHaveLength(3)
      // Escape is ignored while IME composing or when an overlay dialog is open
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true }))
      const dummyDialog = document.createElement('div')
      dummyDialog.setAttribute('role', 'dialog')
      dummyDialog.setAttribute('aria-modal', 'true')
      document.body.appendChild(dummyDialog)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      dummyDialog.remove()
      expect(page()).toBeTruthy()
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await waitForCondition(() => !page() && !!document.querySelector('.bsim-hero-options'), 4000, 'Escape to original session')
      expect(ctx.sessions?.binding?.(sid)).toBe(binding)
      const restored = conv.input?.for?.(binding?.ctx).state.getSnapshot()
      expect(restored?.draft).toBe(draft)
      expect(restored?.attachmentIds).toEqual(ids)
      expect(conv.resolveDraftAttachments(ids)[0]?.file).toBe(file)
      expect(mock.log.calls('session/create')).toHaveLength(before)
      expect(mock.log.calls('session/prompt')).toHaveLength(0)
      mock.assertNoUnmatched()
      await waitForCondition(() => document.activeElement === document.querySelector(footer), 1500, 'focus back to guide button')
    } finally {
      await client?.unload('@deepseek-ai/dsh-client-ui-conversation')
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('IA-1 cold start without sessions keeps footer and hero text guide entries without creating a session', async () => {
    resetQuickstartState()
    resetIntakeState()
    const prevFetch = globalThis.fetch
    const fetchedUrls: string[] = []
    globalThis.fetch = makeBizSimFetchStub(fetchedUrls)
    const { mock } = makeWholeClientMock({ workspaces: [] })
    mock.load({
      unary: {
        'settings/describe': ok({
          writable: true,
          hasDocument: true,
          namespaces: [{
            ns: 'ui-settings-general',
            schema: {},
            value: { welcomeNoticeVersion: WELCOME_NOTICE_VERSION },
            autoGenerate: true,
            applies: 'live' as const,
            secrets: [],
            revision: 1,
          }],
        }),
        'session/list': ok({ items: [] }),
      },
      stream: {
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: { items: [], archivedSessionIds: [], pinnedSessionIds: [] },
          },
        ]),
      },
    })
    const routes = new Map<string, (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>>()
    registerCockpitRoutes({
      connection: { admit: () => ({ peer: {} }) },
      webServer: { register: (spec) => { routes.set(spec.path, spec.handler); return () => {} } },
    })
    const baseFetch = makeBizSimFetchStub(fetchedUrls)
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const rawUrl = requestUrl(input)
      if (rawUrl.includes('specimen=') || rawUrl.includes('bizsim/methods') || rawUrl.includes('bizsim/specimens')) {
        const parsed = new URL(rawUrl, 'http://localhost')
        const handler = routes.get(parsed.pathname)
        if (handler) {
          const out = { status: 0, body: '' }
          await handler(
            { method: 'GET', url: `${parsed.pathname}${parsed.search}` },
            { writeHead: (status) => { out.status = status }, end: (chunk) => { out.body = chunk ?? '' } },
          )
          return new Response(out.body, { status: out.status, headers: { 'content-type': 'application/json' } })
        }
      }
      return baseFetch(input, init)
    }
    const { slotCrashes, restore: restoreError } = captureBenignSlotCrashes()
    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      ctx.locale.setLocale('zh')
      const footer = '[data-slot="sidebar.footer.action"] button[aria-label="推演原理与示例"]'
      const coldLink = '.bsim-guide-start button'
      const page = () => document.querySelector<HTMLElement>('.bsim-guide')
      await waitForCondition(() => !!document.querySelector(footer) && !!document.querySelector(coldLink), 4000, 'cold-start guide links')
      expect(document.querySelector('.bsim-hero-options')).toBeNull()
      expect(document.querySelector('.bsim-guide-dot')).toBeNull()
      const createsBefore = mock.log.calls('session/create').length
      document.querySelector<HTMLButtonElement>(coldLink)?.click()
      await waitForCondition(() => !!page()?.textContent?.includes('44,808'), 4000, 'guide opens from cold-start link')
      // Switch to funnel-cohort and open real specimen via root SlotFactory (zero SessionProvider)
      const funnelTab = page()?.querySelector<HTMLButtonElement>('button[data-guide-engine="funnel-cohort"]')
      expect(funnelTab).toBeTruthy()
      funnelTab?.click()
      await waitForCondition(
        () => !!page()?.querySelector<HTMLButtonElement>('button[data-guide-open-specimen="douyin-apparel-funnel"]'),
        4000,
        'funnel-cohort open-specimen CTA renders with data-guide-open-specimen',
      )
      page()?.querySelector<HTMLButtonElement>('button[data-guide-open-specimen="douyin-apparel-funnel"]')?.click()
      await waitForCondition(
        () => Boolean(page()?.querySelector('[data-studio-lab="funnel-cohort"]')),
        4000,
        'root SlotFactory renders keyed interactive FunnelCohortLab without SessionProvider',
      )
      const fcLab = page()?.querySelector('[data-studio-lab="funnel-cohort"]')
      expect(fcLab?.querySelector('[data-waterfall-bar="gross_gmv"]')).toBeTruthy()
      expect(fcLab?.textContent ?? '').toContain('真实净CAC')
      const beforeStress = fcLab?.textContent ?? ''
      fcLab?.querySelector<HTMLButtonElement>('[data-lab-stress="funnel-cohort"]')?.click()
      await waitForCondition(
        () => (page()?.querySelector('[data-studio-lab="funnel-cohort"]')?.textContent ?? '') !== beforeStress,
        2000,
        'one-click stress provocation recalculates FunnelCohortLab in memory',
      )
      expect(slotCrashes).toEqual([])
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await waitForCondition(() => !page() && !!document.querySelector(coldLink), 4000, 'Escape returns to cold start')
      expect(mock.log.calls('session/create')).toHaveLength(createsBefore)
      expect(mock.log.calls('session/prompt')).toHaveLength(0)
      mock.assertNoUnmatched()
    } finally {
      restoreError()
      await client?.unload('@deepseek-ai/dsh-client-ui-conversation')
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('IA-1 Card 3 mounts native read-only specimen WhatIfLab via real cockpit routes and falls back to static on error', async () => {
    const routes = new Map<string, (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>>()
    registerCockpitRoutes({
      connection: { admit: () => ({ peer: {} }) },
      webServer: { register: (spec) => { routes.set(spec.path, spec.handler); return () => {} } },
    })
    const { mock, prevFetch } = blankLeadFixture()
    const baseFetch = globalThis.fetch
    let specimenFail = false
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const rawUrl = requestUrl(input)
      if (rawUrl.includes('specimen=')) {
        if (specimenFail) {
          return new Response(JSON.stringify({ code: 'invalid-specimen', error: 'specimen unavailable' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
          })
        }
        const parsed = new URL(rawUrl, 'http://localhost')
        const handler = routes.get(parsed.pathname)
        if (!handler) return new Response('not found', { status: 404 })
        const out = { status: 0, body: '' }
        await handler(
          { method: 'GET', url: `${parsed.pathname}${parsed.search}` },
          { writeHead: (status) => { out.status = status }, end: (chunk) => { out.body = chunk ?? '' } },
        )
        return new Response(out.body, { status: out.status, headers: { 'content-type': 'application/json' } })
      }
      return baseFetch(input, init)
    }

    const setRange = (el: HTMLInputElement, value: string): void => {
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
      const setter = desc ? Reflect.get(desc, 'set') : undefined
      if (typeof setter === 'function') setter.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }

    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const sid = 'sess-alpha-1'
      const cards = () => document.querySelectorAll<HTMLButtonElement>('.bsim-v7-card')
      const page = () => document.querySelector<HTMLElement>('.bsim-guide')
      ctx.locale.setLocale('zh')
      await waitForCondition(() => cards().length === 3, 4000, 'three intake cards')

      const binding = ctx.sessions?.binding?.(sid)
      const conv = ctx.conversation
      const input = conv?.input?.for?.(binding?.ctx)
      if (!binding || !conv || !input) throw new Error('Missing native conversation input')
      const createsBefore = mock.log.calls('session/create').length

      // Open Card 3 directly from empty desk -> native read-only dossier + 3 sliders
      cards()[2]?.click()
      await waitForCondition(() => !!page()?.querySelector('.bsim-whatif-lab'), 4000, 'native specimen WhatIfLab mounts')
      expect(page()?.querySelector('.bsim-studio')).toBeTruthy()
      expect(page()?.querySelector('a.bsim-link')?.getAttribute('href')).toBe('bizsim/final?specimen=cafe-payback')
      const sliders = () => page()?.querySelectorAll<HTMLInputElement>('.bsim-whatif-lab input[type="range"]')
      expect(sliders()).toHaveLength(3)
      expect(page()?.textContent).not.toContain('带参数回对话追问')
      expect(page()?.textContent).not.toContain('Ask in chat')
      expect(page()?.textContent).toMatch(/44808|44,808/)
      expect(page()?.textContent).toContain('18.97')
      expect(page()?.textContent).toContain('151')
      expect(page()?.textContent).toContain('272')

      // Test 150 / 151 / 271 / 272 boundaries + price/fixed-cost linkage + Reset
      const cups = sliders()?.[0]
      const price = sliders()?.[1]
      const fixed = sliders()?.[2]
      if (!cups || !price || !fixed) throw new Error('Missing 3 specimen sliders')
      setRange(cups, '150')
      await waitForCondition(() => !!page()?.textContent?.includes('无法回本'), 2000, '150 cups unachievable payback')
      expect(page()?.textContent).not.toMatch(/Infinity|NaN/)
      setRange(cups, '151')
      await waitForCondition(() => !!page()?.textContent?.includes('379.2'), 2000, '151 cups covers fixed cost')
      setRange(cups, '271')
      await waitForCondition(() => !!page()?.textContent?.includes('14.1'), 2000, '271 cups misses 14m target')
      setRange(cups, '272')
      await waitForCondition(() => !!page()?.textContent?.includes('13.98'), 2000, '272 cups meets 14m target')
      setRange(price, '30')
      setRange(fixed, '80000')
      await waitForCondition(() => price.value === '30' && fixed.value === '80000', 1500, 'price and fixed cost move')

      const resetBtn = [...(page()?.querySelectorAll('button') ?? [])].find(b => b.textContent?.includes('重置基准'))
      resetBtn?.click()
      await waitForCondition(() => cups.value === '240' && price.value === '26' && fixed.value === '75000', 2000, 'reset restores baseline')

      // English live switch keeps native read-only dossier translated
      ctx.locale.setLocale('en')
      await waitForCondition(() => !!page()?.textContent?.includes('Reset baseline'), 2000, 'English specimen labels')

      // Escape returns to desk with zero submissions
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await waitForCondition(() => !page() && cards().length === 3, 4000, 'Escape back to desk')

      // Now populate draft + attachment, enter guide via footer -> preview specimen, and test 500 fallback
      ctx.locale.setLocale('zh')
      const draft = '先核对门店租金和复购率。'
      input.actions.setDraft(draft)
      const file = new File([Uint8Array.of(137, 80, 78, 71)], 'lease.png', { type: 'image/png' })
      const ids = conv.createDrafts(sid, [file], false).map(item => item.id)
      expect(input.actions.addAttachments(ids)).toBe(true)

      const footer = '[data-slot="sidebar.footer.action"] button[aria-label="推演原理与示例"]'
      await waitForCondition(() => !!document.querySelector(footer), 4000, 'Chinese footer button restored')
      specimenFail = true
      document.querySelector<HTMLButtonElement>(footer)?.click()
      await waitForCondition(() => !!page()?.textContent?.includes('44,808'), 4000, 'guide page opens')
      const demoCta = [...(page()?.querySelectorAll('button') ?? [])].find(b => b.textContent?.includes('先看推演成品示例'))
      demoCta?.click()
      await waitForCondition(() => !!page()?.querySelector('[role="status"]'), 4000, 'specimen fallback notice')
      expect(page()?.querySelectorAll('input')).toHaveLength(0)
      expect(page()?.textContent).toContain('44,808')

      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await waitForCondition(() => !page() && !!document.querySelector('.bsim-hero-options'), 4000, 'Escape back with draft')
      const restored = conv.input?.for?.(binding.ctx).state.getSnapshot()
      expect(restored?.draft).toBe(draft)
      expect(restored?.attachmentIds).toEqual(ids)
      expect(mock.log.calls('session/create')).toHaveLength(createsBefore)
      expect(mock.log.calls('session/prompt')).toHaveLength(0)
      mock.assertNoUnmatched()
    } finally {
      await client?.unload('@deepseek-ai/dsh-client-ui-conversation')
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('SURFACE_CSS allows Hero workspace row to wrap HeroOptionsEntry cleanly without clipping on narrow 390px viewports', async () => {
    const { mock, prevFetch } = blankLeadFixture()

    const plainHostRow = document.createElement('div')
    plainHostRow.innerHTML = [
      '<div><div data-slot="conversation.hero.options">',
      '<div class="other-plugin-options"></div></div></div>',
    ].join('')
    document.body.appendChild(plainHostRow)

    let client: TestClient | undefined
    try {
      client = await startWholeClient({ mock })
      await waitForCondition(
        () => Boolean(document.querySelector('[data-slot="conversation.hero.options"] .bsim-hero-options')),
        5000,
        'Real HeroOptionsEntry mounts inside conversation.hero.options on blank Hero',
      )

      const heroOptionsEl = document.querySelector(
        '[data-slot="conversation.hero.options"] .bsim-hero-options',
      ) as HTMLElement
      const slotEl = heroOptionsEl.closest('[data-slot="conversation.hero.options"]') as HTMLElement
      const heroOptionsWrapper = slotEl.parentElement as HTMLElement
      const heroWorkspaceRow = heroOptionsWrapper.parentElement as HTMLElement

      expect(heroOptionsWrapper.tagName).toBe('DIV')
      expect(heroWorkspaceRow.tagName).toBe('DIV')

      const rowStyle = window.getComputedStyle(heroWorkspaceRow)
      expect(rowStyle.flexWrap).toBe('wrap')
      expect(rowStyle.rowGap).toBe('4px')

      const optionsWrapperStyle = window.getComputedStyle(heroOptionsWrapper)
      expect(optionsWrapperStyle.flexShrink).toBe('1')
      expect(optionsWrapperStyle.maxWidth).toBe('100%')

      const innerOptionsStyle = window.getComputedStyle(heroOptionsEl)
      expect(innerOptionsStyle.maxWidth).toBe('100%')

      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-v7-card-title')),
        4000,
        'Quickstart card title mounts',
      )
      const cardTitleEl = document.querySelector('.bsim-v7-card-title') as HTMLElement
      const cardTitleStyle = window.getComputedStyle(cardTitleEl)
      expect(cardTitleStyle.display).toBe('inline-flex')
      expect(cardTitleStyle.gap).toBe('5px')

      const plainRowStyle = window.getComputedStyle(plainHostRow)
      expect(plainRowStyle.flexWrap).not.toBe('wrap')
    } finally {
      await client?.unload('@deepseek-ai/dsh-client-ui-conversation')
      await client?.dispose()
      plainHostRow.remove()
      globalThis.fetch = prevFetch
    }
  })

  it('locks critical DSH 0.2.2 slot occupancy to a closed set so future upstream chrome additions fail loud', async () => {
    const { roster } = await composeBizSimWebRoster()
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()

    let client: TestClient | undefined
    try {
      client = await startWholeClient({ roster, mock })
      const ctx = readWholeClientCtx(client)
      const slots = ctx.slots
      const entryIds = (slotName: string) => (slots?.entries?.(slotName) ?? [])
        .map(entry => entry.options?.id ?? entry.options?.key ?? entry.registrant ?? '<unnamed>')
        .sort()

      expect(slots?.entries?.('sidebar.brand.mark')).toHaveLength(1)
      expect(slots?.entries?.('sidebar.brand.name')).toHaveLength(1)
      expect(slots?.entries?.('conversation.hero.brand.mark')).toHaveLength(1)
      expect(entryIds('conversation.input.dock')).toEqual([
        'bizsim-progress',
        'bizsim-quickstart',
        'queue',
        'todo',
      ])
      expect(entryIds('conversation.input.left')).toContain('bizsim-import-folder')
      expect(entryIds('conversation.input.left')).not.toContain('agent-team')
      expect(entryIds('conversation.view')).not.toContain('stats')
      expect(entryIds('sidebar.panellist')).toEqual([CASES_ID])
      expect(entryIds('main')).toContain(CASES_ID)
      const tabKinds = (ctx.sidebarRightTabs?.entries?.() ?? []).map(tab => tab.kind)
      expect(tabKinds).toContain(KIND)
      expect(tabKinds).not.toContain('session-inspector-log')

      const mountedNames = roster.rows.map(r => r.name)
      for (const forbidden of [
        '@deepseek-ai/dsh-experimental-inspector',
        '@deepseek-ai/dsh-experimental-session-inspector',
        '@deepseek-ai/dsh-experimental-client-ui-stats',
        '@deepseek-ai/dsh-client-ui-agent-team',
        '@deepseek-ai/dsh-client-ui-brand-official',
      ]) {
        expect(mountedNames).not.toContain(forbidden)
      }
    } finally {
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('activates cleanly under DSH 0.2.2 TestClientOptions.access denied-access mode without crashes or unmatched RPCs', async () => {
    const prevFetch = globalThis.fetch
    globalThis.fetch = makeBizSimFetchStub([])
    const { mock } = makeWholeClientMock()
    const { slotCrashes, restore: restoreError } = captureBenignSlotCrashes()

    let client: TestClient | undefined
    try {
      client = await startWholeClient({
        mock,
        clientOptions: {
          access: () => false,
        },
      })

      const ctx = readWholeClientCtx(client)
      expect(ctx.remoteAccess?.source?.('session', 'sess-1', 'session/prompt').getSnapshot?.()).toBe(false)
      expect(ctx.sidebarRightTabs?.get?.(KIND)).toBeTruthy()
      expect(
        (ctx.slots?.entries?.('main') ?? []).some(e => (e.options?.key ?? e.options?.id) === CASES_ID),
      ).toBe(true)

      await waitForCondition(
        () => Boolean(ctx.sidebarRight?.mounted?.getSnapshot?.()),
        4000,
        'conversation surface mounts sidebarRight under access: () => false',
      )
      openCockpitTab(ctx.sidebarRight, 'brief')
      await waitForCondition(
        () => Boolean(document.querySelector('[data-bizsim-shell="cockpit"]')),
        4000,
        'BizSim Brief tab mounts under access: () => false',
      )
      openCockpitTab(ctx.sidebarRight, 'settings')
      await waitForCondition(
        () => Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-hub-subbar')),
        4000,
        () => `BizSim Settings tab activates under access: () => false (cockpitHtml=${
          document.querySelector('[data-bizsim-shell="cockpit"]')?.innerHTML ?? 'null'
        }, openTabs=${JSON.stringify(ctx.sidebarRight?.openTabs?.getSnapshot?.() ?? null)})`,
      )
      ctx.layout?.selectPanel?.(CASES_ID)
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-cases-master')),
        4000,
        'Cases main panel mounts under access: () => false',
      )

      expect(slotCrashes).toEqual([])
      mock.assertNoUnmatched()
    } finally {
      restoreError()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })
})
