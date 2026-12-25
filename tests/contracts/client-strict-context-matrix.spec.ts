import { test } from 'vitest'
import assert from 'node:assert/strict'
import { resumePendingCaseInChat } from '../../packages/bizsim-pack/src/client/contract/actions.ts'
import { inject } from '../../packages/bizsim-pack/src/client/index.ts'
import type { ClientPluginContext } from '../../packages/bizsim-pack/src/client/contract/types.ts'

const INJECTED = new Set<string>([...inject, 'effect', 'inject', 'get', 'on'])

function requestUrl(input: string | URL | Request): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.toString()
  return input.url
}

interface StrictServices {
  sessions: NonNullable<ClientPluginContext['sessions']>
  workspaces: NonNullable<ClientPluginContext['workspaces']>
  uiWorkspace: NonNullable<ClientPluginContext['uiWorkspace']>
  conversation: NonNullable<ClientPluginContext['conversation']>
}

/**
 * A strict Cordis-like context: reading a service property that the plugin did
 * not declare in `inject` throws the same error a real Context throws. Only
 * `ctx.get(name)` may reach a service outside the declared inject list.
 */
function strictCordisContext(services: StrictServices): ClientPluginContext {
  const byName: Record<string, unknown> = { ...services }
  const base: ClientPluginContext = {
    locale: { bind: () => (k: string) => k, register: () => () => {} },
    effect: (fn) => { fn() },
    slots: { inject: () => () => {}, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    sessions: services.sessions,
    workspaces: services.workspaces,
    uiWorkspace: services.uiWorkspace,
    conversation: services.conversation,
    get: (name: string) => byName[name],
  }
  return new Proxy(base, {
    get(target: ClientPluginContext, prop: string | symbol, receiver: unknown): unknown {
      if (typeof prop === 'symbol') return Reflect.get(target, prop, receiver)
      if (!INJECTED.has(prop)) throw new Error(`cannot get property "${prop}" without inject`)
      return Reflect.get(target, prop, receiver)
    },
  })
}

test('resumePendingCaseInChat reads conversation through ctx.get on a strict Cordis context and inserts the draft', async () => {
  const prevFetch = globalThis.fetch
  const drafts: Array<{ sessionId: string; prompt: string }> = []
  const opened: string[] = []
  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = requestUrl(input)
    if (url.includes('bizsim/session/enter')) {
      return new Response(JSON.stringify({ run: '/ws/runs/case-a', retired: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const ctx = strictCordisContext({
      sessions: {
        list: { getSnapshot: () => ({ byId: {} }) },
        create: async () => 'session-strict-0001',
        binding: (sessionId: string) => ({ sessionId }),
      },
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws' }] }) } },
      uiWorkspace: { openSession: (sessionId: string) => { opened.push(sessionId) } },
      conversation: {
        input: {
          requestDraftInitialization: (binding: { sessionId: string }, options: { prompt?: string }) => {
            drafts.push({ sessionId: binding.sessionId, prompt: options.prompt ?? '' })
            return 'applied' as const
          },
        },
      },
    })
    await resumePendingCaseInChat(ctx, '/ws/runs/case-a', { type: 'review_route', question: 'Continue?' }, (k: string) => k === 'viewer.resumePendingDraft' ? 'Continue {caseName} at {runPath}: {hitlType} {question}' : k)
    assert.deepEqual(opened, ['session-strict-0001'])
    assert.equal(drafts.length, 1)
    assert.equal(drafts[0]?.sessionId, 'session-strict-0001')
    assert.match(drafts[0]?.prompt ?? '', /case-a/)
  } finally {
    globalThis.fetch = prevFetch
  }
})
