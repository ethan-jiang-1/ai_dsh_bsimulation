import { describe, it, expect } from 'vitest'
import * as React from 'react'
import { SHIPPED_LOCALE_IDS } from '../../vendor/dsh/scripts/shipped-locales.ts'
import type { TestClient } from '../../vendor/dsh/packages/test-support/client-runtime/lib/types/assembly/index.js'
import { CASES_ID } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { openCockpitTab } from '../../packages/bizsim-pack/src/client/contract/format.ts'
import { resetSettings } from '../../packages/bizsim-pack/src/client/contract/settings.ts'
import { resetStore } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { SessionsSnapshot } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { SettingsEntry, SettingsTab } from '../../packages/bizsim-pack/src/client/settings/settings.tsx'
import {
  installWholeClientTestHooks,
  makeBizSimFetchStub,
  makeWholeClientMock,
  mountDomContainer,
  readWholeClientCtx,
  requestUrl,
  startWholeClient,
  waitForCondition,
} from '../helpers/whole-client-harness.ts'

describe('Whole-Client DSH Web + BizSim settings, cold-cache safety & 8-locale sync', () => {
  installWholeClientTestHooks()

  it('keeps SettingsEntry truthful during unpersisted custom draft, rolls back on 500/empty blur, and preserves cross-tab fields (BUG-550/571/580/584)', async () => {
    const prevFetch = globalThis.fetch
    let postAttempt = 0
    let diskSettings = { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'en' }
    const postedBodies: Array<Record<string, unknown>> = []

    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/run-settings') && init?.method === 'POST') {
        postAttempt += 1
        const body = JSON.parse(typeof init.body === 'string' ? init.body : '{}') as { settings?: Record<string, unknown> }
        postedBodies.push(body.settings ?? {})
        if (postAttempt === 1) {
          return Promise.resolve(new Response(JSON.stringify({ error: 'disk readonly' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
          }))
        }
        diskSettings = { ...diskSettings, ...(body.settings ?? {}) }
        return Promise.resolve(new Response(
          JSON.stringify({ settings: diskSettings }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ))
      }
      if (url.includes('bizsim/run-settings')) {
        return Promise.resolve(new Response(
          JSON.stringify({ settings: diskSettings }),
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
      const t = ctx.locale.bind('bizsim')
      resetSettings()

      const useSessionsSettings = <R>(sel: (s: SessionsSnapshot) => R) => (
        sel({ byId: { 'sess-s1': { id: 'sess-s1', cwd: '/ws' } } })
      )
      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(SettingsEntry, {
            t,
            sessionId: 'sess-s1',
            useSessions: useSessionsSettings,
            locale: () => 'en',
            open: () => {},
          }),
          React.createElement(SettingsTab, { t, cwd: '/ws', sessionId: 'sess-s1', useSessions: useSessionsSettings, locale: () => 'en' }),
        ),
      )
      await waitForCondition(
        () => Boolean(mountEl.querySelector('button[data-field="pace"][data-value="custom"]')),
        4000,
        'SettingsTab mounts choices',
      )

      mountEl.querySelector<HTMLButtonElement>('button[data-field="pace"][data-value="custom"]')?.click()
      await waitForCondition(
        () => Boolean(mountEl.querySelector('input[aria-invalid]')),
        4000,
        'custom input mounts',
      )
      const entryTextBeforeSave = mountEl.querySelector('.bsim-toolbar-entry')?.textContent ?? ''
      expect(entryTextBeforeSave).not.toContain(t('settings.pace.custom'))

      const customInput = mountEl.querySelector<HTMLInputElement>('input[aria-invalid]')
      customInput?.focus()
      customInput?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      customInput?.blur()
      await waitForCondition(
        () => mountEl.querySelector('button[data-field="pace"][data-value="auto"]')?.getAttribute('aria-checked') === 'true',
        4000,
        'empty custom blur rolls radio back to persisted auto (BUG-580)',
      )

      mountEl.querySelector<HTMLButtonElement>('button[data-field="pace"][data-value="fast"]')?.click()
      await waitForCondition(
        () => mountEl.querySelector('button[data-field="pace"][data-value="auto"]')?.getAttribute('aria-checked') === 'true'
          && Boolean(mountEl.querySelector('.bsim-state--error')),
        4000,
        '500 save rolls back fast to auto and renders error banner (BUG-571)',
      )

      diskSettings = { ...diskSettings, pace: 'fast' }
      mountEl.querySelector<HTMLButtonElement>('button[data-field="evidence"][data-value="bp_only"]')?.click()
      await waitForCondition(
        () => postedBodies.some(p => p.evidence === 'bp_only'),
        4000,
        'evidence=bp_only posts merged patch preserving other tab pace=fast (BUG-584)',
      )
      const mergedPost = postedBodies.find(p => p.evidence === 'bp_only')
      expect(mergedPost?.evidence).toBe('bp_only')
      expect(mergedPost?.pace).toBe('fast')
    } finally {
      cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('syncs locale across all 8 SHIPPED_LOCALE_IDS without corrupting non-zh codes or leaking BizSim i18n keys', async () => {
    expect([...SHIPPED_LOCALE_IDS].sort()).toEqual(['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh'])
    const prevFetch = globalThis.fetch
    const settingsByWorkspace = new Map<string, Record<string, unknown>>()
    const postedLocaleWrites: Array<{ workspace: string; locale: unknown }> = []

    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/run-settings')) {
        if (init?.method === 'POST' && typeof init.body === 'string') {
          const body = JSON.parse(init.body) as { workspace: string; settings: Record<string, unknown> }
          postedLocaleWrites.push({ workspace: body.workspace, locale: body.settings.locale })
          const next = { pace: 'auto', evidence: 'auto', output: 'auto', ...(settingsByWorkspace.get(body.workspace) ?? {}), ...body.settings }
          settingsByWorkspace.set(body.workspace, next)
          return Promise.resolve(new Response(JSON.stringify({ settings: next }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }))
        }
        const parsed = new URL(url, 'http://localhost')
        const ws = parsed.searchParams.get('workspace') || '/ws'
        const current = settingsByWorkspace.get(ws) ?? { pace: 'auto', evidence: 'auto', output: 'auto', locale: null }
        return Promise.resolve(new Response(JSON.stringify({ settings: current }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mock } = makeWholeClientMock()
    let client: TestClient | undefined
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const t = ctx.locale.bind('bizsim')
      await waitForCondition(
        () => Boolean(ctx.sidebarRight?.mounted?.getSnapshot?.()),
        4000,
        'conversation surface mounts sidebarRight before locale loop',
      )
      if (ctx.sidebarRight) openCockpitTab(ctx.sidebarRight, 'brief')
      await waitForCondition(
        () => Boolean(document.querySelector('[data-bizsim-shell="cockpit"]')),
        4000,
        'CockpitHub mounts before locale loop',
      )

      const localeLeakPattern = /\b(?:cases|brief|settings|intake|ambient|hitl|process|tab|hub|decision)\.[a-z][a-zA-Z0-9_.]*/

      for (const code of SHIPPED_LOCALE_IDS) {
        const expectedSyncLocale = /^zh(?:-|$)/i.test(code) ? 'zh' : 'en'
        const ws = `/ws-locale-${code}`
        ctx.locale.setLocale(code)
        await waitForCondition(
          () => ctx.locale.getLocale?.()?.active === code,
          4000,
          `active locale transitions to ${code}`,
        )

        const localeGetter = () => ctx.locale.getLocale?.()?.active ?? 'zh'
        const localeSub = (listener: () => void) => (ctx.locale.subscribe ? ctx.locale.subscribe(listener) : () => {})
        const useSessionsLocale = <R>(sel: (s: SessionsSnapshot) => R) => (
          sel({ byId: { [`sess-loc-${code}`]: { id: `sess-loc-${code}`, cwd: ws, blank: false } } })
        )

        root.render(
          React.createElement(
            'div',
            { key: code },
            React.createElement(SettingsEntry, {
              t,
              sessionId: `sess-loc-${code}`,
              useSessions: useSessionsLocale,
              locale: localeGetter,
              localeSubscribe: localeSub,
              open: () => {},
            }),
            React.createElement(SettingsTab, {
              t,
              cwd: ws,
              sessionId: `sess-loc-${code}`,
              useSessions: useSessionsLocale,
              locale: localeGetter,
            }),
          ),
        )

        await waitForCondition(
          () => postedLocaleWrites.some(entry => entry.workspace === ws && entry.locale === expectedSyncLocale),
          4000,
          `syncSettingsLocale writes ${expectedSyncLocale} for DSH locale ${code}`,
        )

        const writesForWs = postedLocaleWrites.filter(entry => entry.workspace === ws)
        expect(writesForWs.map(entry => entry.locale)).toContain(expectedSyncLocale)
        expect(writesForWs.every(entry => entry.locale === 'zh' || entry.locale === 'en')).toBe(true)

        const cockpitAndSettingsText = [
          document.querySelector('[data-bizsim-shell="cockpit"]')?.textContent ?? '',
          mountEl.textContent ?? '',
        ].join('\n')
        expect(cockpitAndSettingsText.trim().length).toBeGreaterThan(20)
        expect(cockpitAndSettingsText, `leaked i18n key in Cockpit/Settings for locale ${code}`).not.toMatch(localeLeakPattern)
        expect(cockpitAndSettingsText, `undefined text in locale ${code}`).not.toContain('undefined')
        expect(cockpitAndSettingsText, `[object Object] in locale ${code}`).not.toContain('[object Object]')
      }

      ctx.layout?.selectPanel?.(CASES_ID)
      await waitForCondition(() => Boolean(document.querySelector('.bsim-cases-master')), 4000, 'Cases mounts for 8-locale sweep')
      for (const code of SHIPPED_LOCALE_IDS) {
        ctx.locale.setLocale(code)
        await waitForCondition(
          () => ctx.locale.getLocale?.()?.active === code,
          4000,
          `Cases active locale transitions to ${code}`,
        )
        const casesText = document.querySelector('.bsim-cases-master')?.textContent ?? ''
        expect(casesText.trim().length).toBeGreaterThan(10)
        expect(casesText, `leaked i18n key in Cases for locale ${code}`).not.toMatch(localeLeakPattern)
        expect(casesText, `undefined text in Cases for locale ${code}`).not.toContain('undefined')
        expect(casesText, `[object Object] in Cases for locale ${code}`).not.toContain('[object Object]')
      }

      mock.assertNoUnmatched()
    } finally {
      cleanup()
      resetSettings()
      resetStore()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('keeps cold-cache SettingsEntry and /pace single-field writes non-clobbering and truthful on HTTP 500 refusal', async () => {
    const prevFetch = globalThis.fetch
    const postedBodies: Array<{ workspace: string; settings: Record<string, unknown> }> = []
    const pendingGetResolvers: Array<() => void> = []

    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/run-settings')) {
        if (init?.method === 'POST' && typeof init.body === 'string') {
          const body = JSON.parse(init.body) as { workspace: string; settings: Record<string, unknown> }
          postedBodies.push(body)
          if (body.workspace === '/ws-cold-500') {
            return Promise.resolve(
              new Response(JSON.stringify({ error: 'disk readonly' }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
              }),
            )
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({
                settings: {
                  pace: body.settings.pace ?? 'auto',
                  pace_text: '',
                  evidence: 'strict',
                  output: 'memo',
                  locale: null,
                },
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        const parsed = new URL(url, 'http://localhost')
        const ws = parsed.searchParams.get('workspace') || ''
        if (ws === '/ws-cold-ok' || ws === '/ws-cold-500') {
          return new Promise<Response>((resolve) => {
            pendingGetResolvers.push(() => {
              resolve(
                new Response(
                  JSON.stringify({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: null } }),
                  { status: 200, headers: { 'content-type': 'application/json' } },
                ),
              )
            })
          })
        }
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mock } = makeWholeClientMock()
    let client: TestClient | undefined
    const { mountEl, root, cleanup } = mountDomContainer()

    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      const t = ctx.locale.bind('bizsim')
      resetSettings()

      const useSessionsCold = <R>(sel: (s: SessionsSnapshot) => R) => sel({
        byId: {
          'sess-cold-ok': { id: 'sess-cold-ok', cwd: '/ws-cold-ok', blank: false },
          'sess-cold-500': { id: 'sess-cold-500', cwd: '/ws-cold-500', blank: false },
        },
      })

      root.render(
        React.createElement(
          'div',
          { 'data-cold-case': 'ok' },
          React.createElement(SettingsEntry, {
            t,
            sessionId: 'sess-cold-ok',
            useSessions: useSessionsCold,
            locale: () => 'en',
            open: () => {},
          }),
        ),
      )
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-pace-toggle')),
        4000,
        'cold-cache SettingsEntry mounts for /ws-cold-ok',
      )
      await waitForCondition(
        () => pendingGetResolvers.length >= 1,
        4000,
        'cold-cache run-settings GET starts under React 19 effect scheduling',
      )

      mountEl.querySelector<HTMLButtonElement>('.bsim-pace-toggle')?.click()
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-pace-menu')),
        4000,
        'SettingsEntry pace menu opens while GET is still pending',
      )
      const fastMenuBtn = [...mountEl.querySelectorAll<HTMLButtonElement>('.bsim-pace-menu button')].find(
        btn => (btn.textContent ?? '').includes(t('settings.pace.fast')),
      )
      expect(fastMenuBtn).toBeTruthy()
      fastMenuBtn?.click()

      await waitForCondition(
        () => postedBodies.some(p => p.workspace === '/ws-cold-ok'),
        4000,
        'cold-cache SettingsEntry emits single-field POST without waiting on GET',
      )
      const okPost = postedBodies.find(p => p.workspace === '/ws-cold-ok')
      expect(okPost?.settings.pace).toBe('fast')
      expect(okPost?.settings.pace_text).toBe('')
      expect(okPost?.settings.evidence).toBeUndefined()
      expect(okPost?.settings.output).toBeUndefined()
      await waitForCondition(
        () => (mountEl.querySelector('.bsim-entry-split button')?.textContent ?? '').includes(t('settings.pace.fast')),
        4000,
        'SettingsEntry label updates to persisted fast pace after POST 200',
      )

      root.render(
        React.createElement(
          'div',
          { 'data-cold-case': 'err' },
          React.createElement(SettingsEntry, {
            t,
            sessionId: 'sess-cold-500',
            useSessions: useSessionsCold,
            locale: () => 'en',
            open: () => {},
          }),
        ),
      )
      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-cold-case="err"] .bsim-pace-toggle')),
        4000,
        'cold-cache SettingsEntry mounts for /ws-cold-500',
      )
      mountEl.querySelector<HTMLButtonElement>('[data-cold-case="err"] .bsim-pace-toggle')?.click()
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-pace-menu')),
        4000,
        'SettingsEntry pace menu opens for /ws-cold-500',
      )
      const slowMenuBtn = [...mountEl.querySelectorAll<HTMLButtonElement>('.bsim-pace-menu button')].find(
        btn => (btn.textContent ?? '').includes(t('settings.pace.slow')),
      )
      expect(slowMenuBtn).toBeTruthy()
      slowMenuBtn?.click()

      await waitForCondition(
        () => postedBodies.some(p => p.workspace === '/ws-cold-500' && p.settings.pace === 'slow'),
        4000,
        'cold-cache SettingsEntry attempts single-field POST on /ws-cold-500',
      )
      await waitForCondition(
        () => {
          const entryBtn = mountEl.querySelector('[data-cold-case="err"] .bsim-entry-split button')
          return Boolean(entryBtn) && (entryBtn?.textContent ?? '') === t('settings.entry')
        },
        4000,
        'HTTP 500 keeps SettingsEntry label on bare settings.entry instead of falsely showing slow',
      )
      const errPost = postedBodies.find(p => p.workspace === '/ws-cold-500' && p.settings.pace === 'slow')
      expect(errPost?.settings.evidence).toBeUndefined()
      expect(errPost?.settings.output).toBeUndefined()

      const paceCmd = ctx.commandUi?.live?.contributions?.get('pace')
      expect(paceCmd?.ui).toBeTruthy()
      if (paceCmd?.ui) {
        await expect(
          paceCmd.ui.onSelect({ id: 'medium', label: 'Medium' }, { sessionId: 'sess-cold-500', cwd: '/ws-cold-500' }),
        ).rejects.toThrow(/disk readonly|500|save failed/i)
      }
      const cmdErrPost = postedBodies.find(p => p.workspace === '/ws-cold-500' && p.settings.pace === 'medium')
      expect(cmdErrPost).toBeTruthy()
      expect(cmdErrPost?.settings.pace_text).toBe('')
      expect(cmdErrPost?.settings.evidence).toBeUndefined()
      expect(cmdErrPost?.settings.output).toBeUndefined()

      mock.assertNoUnmatched()
    } finally {
      while (pendingGetResolvers.length > 0) {
        pendingGetResolvers.pop()?.()
      }
      cleanup()
      resetSettings()
      resetStore()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('SettingsTab reverts abandoned empty custom draft on unmount and restores cross-tab sync', async () => {
    resetStore()
    resetSettings()
    const t = (key: string) => ZH[key] ?? key
    const prevFetch = globalThis.fetch
    let loadCount = 0
    const ws = '/ws-settings-unmount'
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      if (requestUrl(input).includes('bizsim/run-settings')) {
        loadCount += 1
        return Promise.resolve(new Response(JSON.stringify({
          settings: { pace: 'fast', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'zh' },
        }), { status: 200, headers: { 'content-type': 'application/json' } }))
      }
      return makeBizSimFetchStub([])(input)
    }

    const { mountEl, root, cleanup } = mountDomContainer()
    try {
      const useSessions = <R>(sel: (s: SessionsSnapshot) => R) => (
        sel({ byId: { 's-set-1': { id: 's-set-1', cwd: ws, blank: false } } })
      )

      function Harness({ showTab }: { showTab: boolean }) {
        return React.createElement(
          'div',
          null,
          React.createElement(SettingsEntry, {
            t,
            sessionId: 's-set-1',
            session: { id: 's-set-1', cwd: ws, blank: false },
            useSessions,
            locale: () => 'zh',
            open: () => {},
          }),
          showTab
            ? React.createElement(SettingsTab, {
              t,
              sessionId: 's-set-1',
              useSessions,
              locale: () => 'zh',
              embedded: true,
            })
            : null,
        )
      }

      root.render(React.createElement(Harness, { showTab: true }))

      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-field="pace"][data-value="custom"]')),
        3000,
        'SettingsTab renders pace options',
      )
      mountEl.querySelector<HTMLButtonElement>('[data-field="pace"][data-value="custom"]')?.click()
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['settings.customRequired'] ?? ''),
        2000,
        'custom validation hint appears while mounted',
      )

      root.render(React.createElement(Harness, { showTab: false }))
      await new Promise(r => setTimeout(r, 20))

      const beforeFocusLoads = loadCount
      window.dispatchEvent(new Event('focus'))
      await waitForCondition(() => loadCount > beforeFocusLoads, 1500, 'cross-tab focus sync fires after empty custom draft revert')

      root.render(React.createElement(Harness, { showTab: true }))
      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-field="pace"][data-value="fast"]')),
        3000,
        'SettingsTab remounts',
      )
      expect(mountEl.querySelector('[data-field="pace"][data-value="fast"]')?.getAttribute('aria-checked')).toBe('true')
      expect(mountEl.textContent ?? '').not.toContain(ZH['settings.customRequired'])
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
      resetSettings()
      resetStore()
    }
  })
})
