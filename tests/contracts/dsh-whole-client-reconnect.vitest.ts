import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { act } from 'react'
import { POLL_MS } from '../../packages/bizsim-pack/src/client/contract/constants.ts'
import { EN } from '../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'
import { ZH } from '../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts'
import { resetStore, setConnectionConnected } from '../../packages/bizsim-pack/src/client/contract/store.ts'
import type { SessionsSnapshot } from '../../packages/bizsim-pack/src/client/contract/types.ts'
import { Brief } from '../../packages/bizsim-pack/src/client/decision/brief.tsx'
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function flushMicrotasks(rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve()
  }
}

function makeSessionsHook(snapshot: SessionsSnapshot) {
  return <R>(selector: (state: SessionsSnapshot) => R): R => selector(snapshot)
}

async function driveThreeFailures(renderFn: () => void): Promise<void> {
  await act(async () => {
    renderFn()
    await flushMicrotasks()
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(POLL_MS)
    await flushMicrotasks()
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(POLL_MS)
    await flushMicrotasks()
  })
}

function makeNoCaseProjection() {
  return jsonResponse({ code: 'no-run', run: null })
}

function makeMatchedCasesPayload(sessionId: string, runPath: string) {
  return {
    cases: [{
      path: '/ws',
      isWorkspace: true,
      runs: [{ isRun: true, path: runPath, slug: 'case-reconnect', sessionId }],
    }],
  }
}

function makeBlockedRestrictedProjection(runPath: string) {
  return {
    run: {
      id: 'case-restricted',
      path: runPath,
      type: 'decision_review',
      phase: 'reviewed',
      status: 'blocked',
      schema: 11,
      iteration: 0,
      question: 'Clear restricted data before pilot?',
    },
    readiness: {
      state: 'not_ready',
      completeness: 'incomplete',
      evidence: 'missing',
      judgments: 'pending',
      missing: [{ field: 'sources', why: 'Restricted source awaits clearance' }],
      errors: [],
    },
    brief: {
      call: { recommendation: 'conditional_go', confidence: 'low', confidence_reason: 'Blocked on restricted source' },
      crux: [],
      against: { dissent: [], red_team: [] },
      gaps: [],
      ask: {
        question: 'Approve restricted evidence access?',
        options: [{ label: 'Adopt', protocol_option: 'adopt', consequence: 'Proceed' }],
      },
    },
    ask: {
      hitl: { type: 'blocked', reason: 'Restricted material requires clearance' },
    },
    blockers: [{ kind: 'blocked', reason: 'Restricted material requires clearance' }],
    process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
    final: { path: 'deliverables/FINAL.md', exists: false },
    errors: [],
    missing: [{ field: 'sources', why: 'Restricted source awaits clearance' }],
  }
}

function makeBlockedRestrictedStudio() {
  return {
    basis: { items: [], counts: { total: 0, usable: 0, conditional: 0, missing: 0, conflicting: 0 } },
    sources: [{
      id: 'S-1',
      kind: 'document',
      locator: 'docs/restricted-memo.pdf',
      readiness: 'reference_only',
      sensitivity: 'restricted',
    }],
    model: { derived: [], numericBasis: {} },
    verdicts: [],
    scenarios: [],
    criteria: [],
    errors: [],
  }
}

describe('Whole-Client Brief reconnect binding state machine', () => {
  installWholeClientTestHooks()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  })

  afterEach(() => {
    vi.useRealTimers()
    setConnectionConnected(true)
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
  })

  it('(a) blank session matching no case stays idle with zero error banner', async () => {
    const prevFetch = globalThis.fetch
    let casesCalls = 0
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection')) return Promise.resolve(makeNoCaseProjection())
      if (url.includes('bizsim/cases')) {
        casesCalls += 1
        return Promise.resolve(jsonResponse({ cases: [{ path: '/ws', isWorkspace: true, runs: [] }] }))
      }
      return Promise.resolve(jsonResponse({}))
    }
    const { mountEl, root, cleanup } = mountDomContainer()
    const t = (key: string) => ZH[key] ?? key
    try {
      root.render(React.createElement(Brief, {
        t,
        embedded: true,
        sessionId: 'sess-blank-idle',
        useSessions: makeSessionsHook({ byId: { 'sess-blank-idle': { id: 'sess-blank-idle', cwd: '/ws', blank: true } } }),
      }))
      await waitForCondition(
        () => casesCalls === 1
          && Boolean(mountEl.querySelector('.bsim-state'))
          && mountEl.querySelector('.bsim-embedded')?.getAttribute('data-bind-state') === 'idle',
        3000,
        'blank Brief renders no-case state and returns to idle',
      )
      const wrapper = mountEl.querySelector('.bsim-embedded')
      expect(wrapper?.getAttribute('data-bind-state')).toBe('idle')
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeNull()
      expect(mountEl.querySelector('.bsim-state--error')).toBeNull()
      expect(mountEl.textContent ?? '').toContain(ZH['brief.noCase'])
      expect(mountEl.textContent ?? '').not.toContain(ZH['brief.bindFailed.title'])
      expect(casesCalls).toBe(1)

      // Even if lookup fails on a blank session without any binding target, never show an error banner.
      resetStore()
      casesCalls = 0
      globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
        const url = requestUrl(input)
        if (url.includes('bizsim/projection')) return Promise.resolve(makeNoCaseProjection())
        if (url.includes('bizsim/cases')) {
          casesCalls += 1
          return Promise.resolve(jsonResponse({ error: 'down' }, 503))
        }
        return Promise.resolve(jsonResponse({}))
      }
      root.render(React.createElement(Brief, {
        t,
        embedded: true,
        sessionId: 'sess-blank-no-target',
        useSessions: makeSessionsHook({
          byId: { 'sess-blank-no-target': { id: 'sess-blank-no-target', cwd: '/ws', blank: true } },
        }),
      }))
      await waitForCondition(
        () => casesCalls === 1 && mountEl.querySelector('.bsim-embedded')?.getAttribute('data-bind-state') === 'idle',
        3000,
        'blank session without target returns to idle on lookup error',
      )
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeNull()
      expect(mountEl.querySelector('.bsim-state--error')).toBeNull()
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
    }
  })

  it('(b) matched case hitting 3x enter failure or active target hitting 3x cases failure enters failed with calm bilingual banner', async () => {
    vi.useFakeTimers()
    const prevFetch = globalThis.fetch
    let enterCalls = 0
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection')) return Promise.resolve(makeNoCaseProjection())
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(jsonResponse(makeMatchedCasesPayload('sess-fail-enter', '/ws/runs/case-r1')))
      }
      if (url.includes('bizsim/session/enter')) {
        enterCalls += 1
        if (enterCalls === 2) return Promise.reject(new TypeError('network reset'))
        return Promise.resolve(jsonResponse({ error: 'unavailable' }, enterCalls === 1 ? 500 : 503))
      }
      return Promise.resolve(jsonResponse({}))
    }
    const { mountEl, root, cleanup } = mountDomContainer()
    const tZh = (key: string) => ZH[key] ?? key
    const tEn = (key: string) => EN[key] ?? key
    try {
      await act(async () => {
        root.render(React.createElement(Brief, {
          t: tZh,
          embedded: true,
          sessionId: 'sess-fail-enter',
          useSessions: makeSessionsHook({ byId: { 'sess-fail-enter': { id: 'sess-fail-enter', cwd: '/ws', blank: false } } }),
          onOpenCases: () => {},
        }))
        await flushMicrotasks()
      })
      expect(enterCalls).toBe(1)
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeNull()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(POLL_MS)
        await flushMicrotasks()
      })
      expect(enterCalls).toBe(2)
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeNull()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(POLL_MS)
        await flushMicrotasks()
      })
      expect(enterCalls).toBe(3)
      const banner = mountEl.querySelector('.bsim-bind-recovery')
      expect(banner).toBeTruthy()
      expect(banner?.getAttribute('role')).toBe('status')
      expect(banner?.getAttribute('data-bind-state')).toBe('failed')
      expect(banner?.classList.contains('bsim-state--error')).toBe(false)
      expect(banner?.textContent ?? '').toContain(ZH['brief.bindFailed.title'])
      expect(banner?.textContent ?? '').toContain(ZH['brief.bindFailed.relink'])
      expect(banner?.textContent ?? '').toContain(ZH['brief.bindFailed.openCases'])

      // Confirm no 4th retry fires automatically after entering failed state.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(POLL_MS * 3)
        await flushMicrotasks()
      })
      expect(enterCalls).toBe(3)

      // Check English copy on the failed recovery banner as well.
      await act(async () => {
        root.render(React.createElement(Brief, {
          t: tEn,
          embedded: true,
          sessionId: 'sess-fail-enter',
          useSessions: makeSessionsHook({ byId: { 'sess-fail-enter': { id: 'sess-fail-enter', cwd: '/ws', blank: false } } }),
          onOpenCases: () => {},
        }))
        await flushMicrotasks()
      })
      expect(mountEl.querySelector('.bsim-bind-recovery')?.textContent ?? '').toContain(EN['brief.bindFailed.title'])
      expect(mountEl.querySelector('.bsim-bind-recovery')?.textContent ?? '').toContain(EN['brief.bindFailed.relink'])
      expect(mountEl.querySelector('.bsim-bind-recovery')?.textContent ?? '').toContain(EN['brief.bindFailed.openCases'])

      // Active binding target (workingDirectory != cwd) where /bizsim/cases fails 3x also transitions to failed.
      resetStore()
      let casesCalls = 0
      globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
        const url = requestUrl(input)
        if (url.includes('bizsim/projection')) return Promise.resolve(makeNoCaseProjection())
        if (url.includes('bizsim/cases')) {
          casesCalls += 1
          if (casesCalls === 2) return Promise.reject(new TypeError('offline'))
          return Promise.resolve(jsonResponse({ error: 'gateway' }, 502))
        }
        return Promise.resolve(jsonResponse({}))
      }
      const domCases = mountDomContainer()
      try {
        await act(async () => {
          domCases.root.render(React.createElement(Brief, {
            t: tZh,
            embedded: true,
            sessionId: 'sess-fail-cases',
            useSessions: makeSessionsHook({
              byId: {
                'sess-fail-cases': {
                  id: 'sess-fail-cases',
                  cwd: '/ws',
                  blank: false,
                  projectionValues: { workingDirectory: '/ws/runs/case-target' },
                },
              },
            }),
            onOpenCases: () => {},
          }))
          await flushMicrotasks()
        })
        expect(casesCalls).toBe(1)
        await act(async () => {
          await vi.advanceTimersByTimeAsync(POLL_MS)
          await flushMicrotasks()
        })
        expect(casesCalls).toBe(2)
        await act(async () => {
          await vi.advanceTimersByTimeAsync(POLL_MS)
          await flushMicrotasks()
        })
        expect(casesCalls).toBe(3)
        expect(domCases.mountEl.querySelector('.bsim-bind-recovery')?.getAttribute('data-bind-state')).toBe('failed')
      } finally {
        domCases.cleanup()
      }
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
    }
  })

  it('(c) wsConnected transition false -> true resets attempt counter and automatically rebinds to bound', async () => {
    vi.useFakeTimers()
    const prevFetch = globalThis.fetch
    let enterCalls = 0
    let bound = false
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection')) {
        if (!bound) return Promise.resolve(makeNoCaseProjection())
        return Promise.resolve(jsonResponse({
          run: { id: 'case-ok', path: '/ws/runs/case-ok', type: 'decision_review', phase: 'reviewed', schema: 11, iteration: 0 },
          readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
          brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'Recovered cleanly' } },
          process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
          final: { path: 'deliverables/FINAL.md', exists: true },
          errors: [],
          missing: [],
        }))
      }
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(jsonResponse(makeMatchedCasesPayload('sess-reconnect', '/ws/runs/case-ok')))
      }
      if (url.includes('bizsim/session/enter')) {
        enterCalls += 1
        if (enterCalls <= 3) return Promise.resolve(jsonResponse({ error: 'transient' }, 503))
        bound = true
        return Promise.resolve(jsonResponse({ run: '/ws/runs/case-ok' }, 200))
      }
      return Promise.resolve(jsonResponse({}))
    }
    const { mountEl, root, cleanup } = mountDomContainer()
    const t = (key: string) => ZH[key] ?? key
    try {
      await driveThreeFailures(() => {
        root.render(React.createElement(Brief, {
          t,
          embedded: true,
          sessionId: 'sess-reconnect',
          useSessions: makeSessionsHook({ byId: { 'sess-reconnect': { id: 'sess-reconnect', cwd: '/ws', blank: false } } }),
          onOpenCases: () => {},
        }))
      })
      expect(enterCalls).toBe(3)
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeTruthy()

      // Drop connection: stays failed and does not fire another doomed fetch.
      await act(async () => {
        setConnectionConnected(false)
        await flushMicrotasks()
      })
      expect(enterCalls).toBe(3)
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeTruthy()

      // Reconnect: false -> true automatically resets attempts and rebinds cleanly to bound.
      await act(async () => {
        setConnectionConnected(true)
        await flushMicrotasks()
      })
      expect(enterCalls).toBe(4)
      expect(bound).toBe(true)
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeNull()
      expect(mountEl.querySelector('.bsim-embedded')?.getAttribute('data-bind-state')).toBe('bound')
      expect(mountEl.textContent ?? '').toContain('Recovered cleanly')
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
    }
  })

  it('(d) manual Re-link button and Cases shortcut both work, including real host CockpitHub wiring', async () => {
    vi.useFakeTimers()
    const prevFetch = globalThis.fetch
    let enterCalls = 0
    let bound = false
    let openedCases = 0
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection')) {
        if (!bound) return Promise.resolve(makeNoCaseProjection())
        return Promise.resolve(jsonResponse({
          run: { id: 'case-manual', path: '/ws/runs/case-manual', type: 'decision_review', phase: 'reviewed', schema: 11, iteration: 0 },
          readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
          brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'Manual relink succeeded' } },
          process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
          final: { path: 'deliverables/FINAL.md', exists: true },
          errors: [],
          missing: [],
        }))
      }
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(jsonResponse(makeMatchedCasesPayload('sess-manual', '/ws/runs/case-manual')))
      }
      if (url.includes('bizsim/session/enter')) {
        enterCalls += 1
        if (enterCalls <= 3) return Promise.resolve(jsonResponse({ error: 'busy' }, 500))
        bound = true
        return Promise.resolve(jsonResponse({ run: '/ws/runs/case-manual' }, 200))
      }
      return Promise.resolve(jsonResponse({}))
    }
    const { mountEl, root, cleanup } = mountDomContainer()
    const t = (key: string) => ZH[key] ?? key
    try {
      await driveThreeFailures(() => {
        root.render(React.createElement(Brief, {
          t,
          embedded: true,
          sessionId: 'sess-manual',
          useSessions: makeSessionsHook({ byId: { 'sess-manual': { id: 'sess-manual', cwd: '/ws', blank: false } } }),
          onOpenCases: () => { openedCases += 1 },
        }))
      })
      const buttons = [...mountEl.querySelectorAll<HTMLButtonElement>('.bsim-bind-recovery button')]
      expect(buttons.length).toBe(2)
      const relinkBtn = buttons.find(btn => (btn.textContent ?? '').trim() === ZH['brief.bindFailed.relink'])
      const casesBtn = buttons.find(btn => (btn.textContent ?? '').trim() === ZH['brief.bindFailed.openCases'])
      expect(relinkBtn).toBeTruthy()
      expect(casesBtn).toBeTruthy()

      await act(async () => {
        casesBtn?.click()
        await flushMicrotasks()
      })
      expect(openedCases).toBe(1)

      await act(async () => {
        relinkBtn?.click()
        await flushMicrotasks()
      })
      expect(enterCalls).toBe(4)
      expect(mountEl.querySelector('.bsim-bind-recovery')).toBeNull()
      expect(mountEl.querySelector('.bsim-embedded')?.getAttribute('data-bind-state')).toBe('bound')
      expect(mountEl.textContent ?? '').toContain('Manual relink succeeded')
    } finally {
      cleanup()
      globalThis.fetch = prevFetch
    }

    // Verify real DSH registration passes onOpenCases into CockpitHub -> Brief and switches main panel to Cases.
    vi.useRealTimers()
    resetStore()
    const { mock } = makeWholeClientMock()
    let client: Awaited<ReturnType<typeof startWholeClient>> | undefined
    const fetchedUrls: string[] = []
    let hubEnterCalls = 0
    globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input)
      if (url.includes('bizsim/projection')) return Promise.resolve(makeNoCaseProjection())
      if (url.includes('bizsim/cases')) {
        return Promise.resolve(jsonResponse(makeMatchedCasesPayload('sess-hub-wire', '/ws/runs/case-hub')))
      }
      if (url.includes('bizsim/session/enter')) {
        hubEnterCalls += 1
        return Promise.resolve(jsonResponse({ error: 'down' }, 503))
      }
      return makeBizSimFetchStub(fetchedUrls)(input)
    }
    const dom2 = mountDomContainer()
    try {
      client = await startWholeClient({ mock })
      const ctx = readWholeClientCtx(client)
      ctx.locale.setLocale('zh')
      await waitForCondition(() => ctx.locale.bind('bizsim')('tab.guide') === '商业决策简报', 4000, 'zh locale active')
      const tabEntry = ctx.slots?.entries?.('sidebar.right.pane.tab').find(entry => entry.options?.key === 'dsh-bizsim-pack')
      expect(tabEntry?.component).toBeTruthy()
      const el = tabEntry?.component?.({
        sessionId: 'sess-hub-wire',
        useSessions: makeSessionsHook({ byId: { 'sess-hub-wire': { id: 'sess-hub-wire', cwd: '/ws', blank: false } } }),
      }) as React.ReactElement
      vi.useFakeTimers()
      await driveThreeFailures(() => {
        dom2.root.render(el)
      })
      vi.useRealTimers()
      expect(hubEnterCalls).toBe(3)
      const casesBtn = [...dom2.mountEl.querySelectorAll<HTMLButtonElement>('.bsim-bind-recovery button')].find(
        btn => (btn.textContent ?? '').trim() === ZH['brief.bindFailed.openCases'],
      )
      expect(casesBtn).toBeTruthy()
      await act(async () => {
        casesBtn?.click()
        await flushMicrotasks()
      })
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-cases-master')),
        4000,
        'Brief recovery banner Cases button opens Cases panel via real layout.selectPanel',
      )
      expect(document.querySelector('.bsim-cases-master')).toBeTruthy()
    } finally {
      dom2.cleanup()
      await client?.dispose()
      globalThis.fetch = prevFetch
    }
  })

  it('(e) reconnect recovery on a restricted / blocked case preserves read-only and blocked truth without unlocking actions', async () => {
    vi.useFakeTimers()
    const prevFetch = globalThis.fetch
    const runPath = '/ws/runs/case-restricted'
    const t = (key: string) => ZH[key] ?? key

    const runScenario = async (sessionId: string, blank: boolean) => {
      resetStore()
      let enterCalls = 0
      let bound = false
      const drafts: string[] = []
      const resumes: unknown[] = []
      globalThis.fetch = (input: RequestInfo | URL): Promise<Response> => {
        const url = requestUrl(input)
        if (url.includes('detail=studio')) return Promise.resolve(jsonResponse(makeBlockedRestrictedStudio()))
        if (url.includes('bizsim/projection')) {
          if (!bound) return Promise.resolve(makeNoCaseProjection())
          return Promise.resolve(jsonResponse(makeBlockedRestrictedProjection(runPath)))
        }
        if (url.includes('bizsim/cases')) {
          return Promise.resolve(jsonResponse(makeMatchedCasesPayload(sessionId, runPath)))
        }
        if (url.includes('bizsim/session/enter')) {
          enterCalls += 1
          if (enterCalls <= 3) return Promise.resolve(jsonResponse({ error: 'lost' }, 503))
          bound = true
          return Promise.resolve(jsonResponse({ run: runPath }, 200))
        }
        return Promise.resolve(jsonResponse({}))
      }
      const { mountEl, root, cleanup } = mountDomContainer()
      try {
        await driveThreeFailures(() => {
          root.render(React.createElement(Brief, {
            t,
            embedded: true,
            sessionId,
            useSessions: makeSessionsHook({
              byId: {
                [sessionId]: {
                  id: sessionId,
                  cwd: '/ws',
                  blank,
                  projectionValues: { workingDirectory: runPath },
                },
              },
            }),
            inputActions: { setDraft: (text: string) => { drafts.push(text) } },
            onResumePendingCase: (...args: unknown[]) => { resumes.push(args) },
            onOpenCases: () => {},
          }))
        })
        expect(mountEl.querySelector('.bsim-bind-recovery')).toBeTruthy()
        await act(async () => {
          setConnectionConnected(false)
          await flushMicrotasks()
        })
        await act(async () => {
          setConnectionConnected(true)
          await flushMicrotasks()
        })
        expect(mountEl.querySelector('.bsim-bind-recovery')).toBeNull()
        expect(mountEl.querySelector('.bsim-embedded')?.getAttribute('data-bind-state')).toBe('bound')
        const rendered = mountEl.textContent ?? ''
        expect(rendered).toContain(ZH['hitl.blocked'])
        expect(rendered).not.toContain(ZH['brief.askInChat'])
        expect(rendered).not.toContain(ZH['viewer.resumePendingInChat'])
        expect(mountEl.querySelector('.bsim-options')).toBeNull()
        if (blank) {
          expect(mountEl.querySelector('[data-brief-mode="dossier"]')).toBeTruthy()
        } else {
          expect(mountEl.querySelector('[data-brief-mode="pulse"]')).toBeTruthy()
        }
        expect(drafts).toEqual([])
        expect(resumes).toEqual([])
      } finally {
        cleanup()
      }
    }

    try {
      await runScenario('sess-ro-restricted', true)
      await runScenario('sess-live-restricted', false)
    } finally {
      globalThis.fetch = prevFetch
    }
  })
})
