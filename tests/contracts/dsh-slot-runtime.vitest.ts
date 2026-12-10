import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SlotTestRuntime } from '../../vendor/dsh/packages/test-support/client-runtime/lib/types/index.js'
import { CASES_ID, ID as COCKPIT_TAB_ID } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { createInMemoryHostFetch } from '../helpers/in-memory-host-fetch.ts'
import { createBizSimClientModule, fc } from '../helpers/whole-client-harness.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BP = path.join(ROOT, 'tests/fixtures/bp/sample.md')
const originalFetch = globalThis.fetch

function makeLocaleService(initialLocale: 'zh' | 'en' = 'zh') {
  let active: 'zh' | 'en' = initialLocale
  let revision = 1
  const namespaces = new Map<string, Record<string, Record<string, string>>>()
  const listeners = new Set<() => void>()

  const notify = () => {
    revision += 1
    for (const fn of [...listeners]) fn()
  }

  return {
    getSnapshot: () => ({ revision }),
    subscribe: (fn: () => void) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    getLocale: () => ({ id: active, active, locales: ['zh', 'en'], revision }),
    setLocale: (next: 'zh' | 'en') => {
      active = next
      notify()
    },
    register: (ns: string, dicts: Record<string, Record<string, string>>) => {
      namespaces.set(ns, dicts)
      notify()
      return () => {
        namespaces.delete(ns)
        notify()
      }
    },
    bind: (ns: string) => (key: string, paramsOrFallback?: Record<string, string> | string) => {
      const table = namespaces.get(ns)?.[active] ?? {}
      const entry = Object.hasOwn(table, key) ? table[key] : undefined
      const raw = entry ?? (typeof paramsOrFallback === 'string' ? paramsOrFallback : key)
      if (paramsOrFallback && typeof paramsOrFallback === 'object') {
        return raw.replace(/\{(\w+)\}/g, (_, k: string) => paramsOrFallback[k] ?? `{${k}}`)
      }
      return raw
    },
  }
}

function sha256File(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

async function flushUi(ms = 35): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function toWebResponse(rawPromise: Promise<{
  status: number
  statusText: string
  headers: { get: (k: string) => string | null }
  text: () => Promise<string>
}>): Promise<Response> {
  const res = await rawPromise
  return new Response(await res.text(), {
    status: res.status,
    statusText: res.statusText,
    headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
  })
}

describe('SlotTestRuntime + real in-memory registerCockpitRoutes integration', () => {
  const cleanups: Array<() => Promise<void> | void> = []

  beforeEach(() => {
    globalThis.fetch = originalFetch
  })

  afterEach(async () => {
    globalThis.fetch = originalFetch
    while (cleanups.length > 0) {
      const fn = cleanups.pop()
      if (fn) await fn()
    }
  })

  async function mountWithRealHost(options?: {
    locale?: 'zh' | 'en'
    createCase?: boolean
    failCases?: boolean
    bindRun?: boolean
    omitUiConversation?: boolean
  }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-slot-rt-'))
    const home = path.join(tmp, 'home')
    const ws = path.join(tmp, 'workspace')
    const runDir = path.join(ws, 'runs', 'case-alpha')
    fs.mkdirSync(home, { recursive: true })
    fs.mkdirSync(ws, { recursive: true })
    if (options?.createCase !== false) {
      initRun({ runDir, bpPath: BP, runType: 'quick_review' })
    }

    const inMem = createInMemoryHostFetch({
      defaultWorkspace: { directoryName: 'workspace', home },
      workingDirectory: { get: () => (options?.bindRun ? runDir : ws) },
      ...(options?.bindRun
        ? {
          agents: {
            get: (id: string) => id === '11111111-1111-4111-8111-111111111111'
              ? { session: { header: { cwd: ws }, projectionValues: { workingDirectory: runDir, agentPreset: 'lead' } } }
              : null,
          },
        }
        : {}),
    }) as {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<{
        status: number
        statusText: string
        headers: { get: (k: string) => string | null }
        text: () => Promise<string>
        json: () => Promise<{ code?: string }>
      }>
      dispose: () => void
    }
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const urlStr = typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
      if (options?.failCases && urlStr.includes('/bizsim/cases')) {
        return Promise.resolve(new Response(JSON.stringify({ error: 'injected host fault' }), {
          status: 500,
          statusText: 'Internal Server Error',
          headers: { 'content-type': 'application/json' },
        }))
      }
      return toWebResponse(inMem.fetch(input, init))
    })

    const runtime = await SlotTestRuntime.create()
    const locale = makeLocaleService(options?.locale ?? 'zh')
    runtime.ctx.provide('locale', locale as never)
    runtime.slots.installLocale(locale as never)
    runtime.ctx.provide('sidebarRightTabs', { register: () => () => {} } as never)
    runtime.ctx.provide('sidebarRight', {
      openTab: () => {},
      openDocument: () => {},
      openResource: () => {},
    } as never)

    const sessionId = '11111111-1111-4111-8111-111111111111'
    const activatedViews: string[] = []
    if (!options?.omitUiConversation) {
      runtime.ctx.provide('uiConversation', {
        binding: (id: string) => ({
          activate: (target: string) => {
            if (id === sessionId) activatedViews.push(target)
          },
        }),
      } as never)
    }
    await runtime.workspaces.update((draft) => {
      draft.items = [
        {
          workspaceId: 'ws-main' as never,
          title: 'workspace',
          path: ws,
          sessionIds: [sessionId as never],
        } as never,
      ]
    })
    await runtime.sessions.add({
      id: sessionId,
      summary: {
        displayTitle: 'Case Alpha',
        updatedAt: 1000,
        cwd: ws,
        ...(options?.bindRun
          ? { blank: false, agentPreset: 'lead', projectionValues: { workingDirectory: runDir, agentPreset: 'lead' } }
          : {}),
      } as never,
    })
    const sessionRef = runtime.sessions.retain(sessionId as never)

    const plugin = createBizSimClientModule()
    await runtime.mount(plugin as never)
    await runtime.declare({
      main: { kind: 'keyed', scope: 'root' },
      'conversation.input.left': { kind: 'list', scope: 'session' },
      'conversation.session.header.utilities': { kind: 'list', scope: 'session' },
      'sidebar.right.pane.tab': { kind: 'keyed', scope: 'session' },
    } as never)

    cleanups.push(async () => {
      sessionRef.release()
      await runtime.dispose()
      inMem.dispose()
      fs.rmSync(tmp, { recursive: true, force: true })
    })

    return { runtime, locale, sessionRef, sessionId, ws, home, runDir, inMem, activatedViews }
  }

  it('mounts real client slots over SlotTestRuntime backed by real registerCockpitRoutes', async () => {
    const { runtime, sessionRef } = await mountWithRealHost({ locale: 'en' })

    const casesView = runtime.renderSlot('main', {}, { entryKey: CASES_ID })
    const headerView = runtime.renderSlot('conversation.session.header.utilities', {}, {
      session: sessionRef,
    })
    const leftView = runtime.renderSlot('conversation.input.left', {}, { session: sessionRef })
    const tabView = runtime.renderSlot('sidebar.right.pane.tab' as never, {}, {
      session: sessionRef,
      entryKey: COCKPIT_TAB_ID,
    })

    for (let i = 0; i < 15; i += 1) {
      await flushUi(25)
      await runtime.flush()
      if (casesView.container.innerHTML.includes('case-alpha')) break
    }

    expect(casesView.container.innerHTML).toContain('case-alpha')
    expect(casesView.container.textContent).toContain('1 cases')
    expect(casesView.container.textContent).toContain('Framing pending')
    expect(leftView.container.textContent?.length ?? 0).toBeGreaterThan(0)
    expect(headerView.container).toBeTruthy()
    expect(tabView.container).toBeTruthy()
    expect(casesView.container.textContent).not.toContain('cases.title')
    expect(tabView.container.textContent).not.toContain('tab.title')
  })

  async function clickNotReadyDraftCta(
    runtime: Awaited<ReturnType<typeof mountWithRealHost>>['runtime'],
    sessionRef: Awaited<ReturnType<typeof mountWithRealHost>>['sessionRef'],
  ) {
    const drafts: string[] = []
    const submitted: string[] = []
    const tabView = runtime.renderSlot('sidebar.right.pane.tab' as never, {
      inputActions: {
        setDraft: (text: string) => { drafts.push(text) },
        submit: () => { submitted.push('submitted') },
      },
    }, { session: sessionRef, entryKey: COCKPIT_TAB_ID })
    let cta: HTMLButtonElement | null = null
    for (let i = 0; i < 20 && !cta; i += 1) {
      await flushUi(25)
      await runtime.flush()
      cta = tabView.container.querySelector<HTMLButtonElement>('.bsim-notready-actions button')
    }
    expect(cta, 'the not-ready draft CTA renders in the right-sidebar Brief tab').toBeTruthy()
    cta!.click()
    await runtime.flush()
    return { drafts, submitted }
  }

  it('BUG-712: not-ready draft CTA in the right-sidebar Brief tab hands the user back to the chat view', async () => {
    const { runtime, sessionRef, activatedViews } = await mountWithRealHost({ locale: 'zh', bindRun: true })
    const { drafts, submitted } = await clickNotReadyDraftCta(runtime, sessionRef)
    expect(drafts.length, 'clicking the CTA writes exactly one composer draft').toBe(1)
    expect(submitted, 'the CTA never auto-sends').toEqual([])
    expect(activatedViews, 'the CTA activates the chat view through the host conversation service').toEqual(['chat'])
  })

  it('BUG-712 boundary: without the uiConversation service the CTA click degrades safely to draft-only', async () => {
    const { runtime, sessionRef } = await mountWithRealHost({ locale: 'zh', bindRun: true, omitUiConversation: true })
    const { drafts, submitted } = await clickNotReadyDraftCta(runtime, sessionRef)
    expect(drafts.length, 'the draft is still written on a minimal host').toBe(1)
    expect(submitted).toEqual([])
  })

  it('enforces real HTTP 400 fail-closed validation on write routes and surfaces fault state cleanly in SlotTestRuntime', async () => {
    const unhandled: unknown[] = []
    const onRejection = (reason: unknown) => {
      unhandled.push(reason)
    }
    process.on('unhandledRejection', onRejection)
    try {
      const { inMem, ws, runtime } = await mountWithRealHost({ locale: 'zh', failCases: true })

      const badJsonRes = await inMem.fetch('http://localhost/bizsim/intake/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{not-valid-json',
      })
      expect(badJsonRes.status).toBe(400)
      expect((await badJsonRes.json()).code).toBe('invalid-json')

      const badPathRes = await inMem.fetch('http://localhost/bizsim/intake/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ workspace: ws, sourcePath: '../relative/escape.md' }),
      })
      expect(badPathRes.status).toBe(400)
      expect((await badPathRes.json()).code).toBe('invalid_source_path')

      const notRunRes = await inMem.fetch(
        `http://localhost/bizsim/projection?run=${encodeURIComponent(path.join(ws, 'runs', 'missing-case'))}`,
      )
      expect(notRunRes.status).toBe(404)
      expect((await notRunRes.json()).code).toBe('not-a-run')

      const casesView = runtime.renderSlot('main', {}, { entryKey: CASES_ID })
      await flushUi(50)
      await runtime.flush()
      expect(casesView.container).toBeTruthy()
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onRejection)
    }
  })

  it('fast-check property: arbitrary read queries never 500 and write fuzzing never mutates state.json', async () => {
    const { inMem, ws, runDir, runtime, locale } = await mountWithRealHost({ locale: 'zh' })
    const stateFile = path.join(runDir, 'state.json')
    const beforeStateDigest = sha256File(stateFile)

    await fc.assert(
      fc.asyncProperty(
        fc.record({
          run: fc.oneof(
            fc.constant(''),
            fc.constant(ws),
            fc.constant(runDir),
            fc.constant('../escape'),
            fc.string({ minLength: 0, maxLength: 32 }),
          ),
          detail: fc.option(fc.constantFrom('process', 'studio', 'unknown', '')),
        }),
        async ({ run, detail }: { run: string; detail: string | null | undefined }) => {
          const qs = new URLSearchParams()
          if (run) qs.set('run', run)
          if (detail !== null && detail !== undefined) qs.set('detail', detail)
          const projRes = await inMem.fetch(`http://localhost/bizsim/projection?${qs.toString()}`)
          expect(projRes.status).toBeLessThan(500)
          const projText = await projRes.text()
          expect(() => JSON.parse(projText) as Record<string, unknown>).not.toThrow()

          const finalRes = await inMem.fetch(`http://localhost/bizsim/final?${qs.toString()}`)
          expect(finalRes.status).toBeLessThan(500)
        },
      ),
      { seed: 20261207, numRuns: 40 },
    )

    await fc.assert(
      fc.asyncProperty(
        fc.record({
          endpoint: fc.constantFrom(
            '/bizsim/intake/import',
            '/bizsim/cases/new',
            '/bizsim/run-settings',
            '/bizsim/session/enter',
          ),
          rawBody: fc.oneof(
            fc.constant('null'),
            fc.constant('[]'),
            fc.constant('{malformed'),
            fc.string({ minLength: 0, maxLength: 40 }),
          ),
          method: fc.constantFrom('POST', 'GET'),
        }),
        async ({ endpoint, rawBody, method }: { endpoint: string; rawBody: string; method: string }) => {
          const res = await inMem.fetch(`http://localhost${endpoint}`, {
            method,
            headers: { 'content-type': 'application/json' },
            ...(method === 'POST' ? { body: rawBody } : {}),
          })
          expect(res.status).toBeLessThan(500)
          expect([200, 400, 403, 405]).toContain(res.status)
          const text = await res.text()
          expect(() => JSON.parse(text) as Record<string, unknown>).not.toThrow()
        },
      ),
      { seed: 20261208, numRuns: 40 },
    )

    await fc.assert(
      fc.asyncProperty(fc.constantFrom<'zh' | 'en'>('zh', 'en'), async (lang: 'zh' | 'en') => {
        locale.setLocale(lang)
        const view = runtime.renderSlot('main', {}, { entryKey: CASES_ID })
        await flushUi(15)
        await runtime.flush()
        expect(view.container.textContent).not.toContain('cases.title')
      }),
      { seed: 20261209, numRuns: 6 },
    )

    expect(sha256File(stateFile)).toBe(beforeStateDigest)
  })
})
