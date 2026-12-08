import { test } from 'vitest'
import assert from 'node:assert/strict'
import { CaseCard } from '../../../packages/bizsim-pack/src/client/cases/case-card.tsx'
import { Cases as CasesView } from '../../../packages/bizsim-pack/src/client/cases/cases.tsx'

import { childrenOf, hooksRuntime, settle } from '../../helpers/client-hooks.ts'
import { tempDir } from '../../helpers/paths.ts'

interface RenderNode {
  type?: unknown
  props?: { row?: { slug?: string }; current?: unknown; [key: string]: unknown }
  [key: string]: unknown
}

const EN_T = (key: string) => key

function findNodes(node: unknown, predicate: (node: RenderNode) => boolean, out: RenderNode[] = []): RenderNode[] {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) findNodes(child, predicate, out)
    return out
  }
  const render = node as RenderNode
  if (predicate(render)) out.push(render)
  for (const child of childrenOf(render)) findNodes(child, predicate, out)
  return out
}

async function currentSlugs({ bound }: { bound: boolean }) {
  const original = globalThis.fetch
  const runtime = hooksRuntime()
  const base = tempDir('bsim-current-run-')
  const workspace = { workspaceId: `ws-${base}`, id: 'ws', path: base, title: 'WS' }
  const workspaces = {
    list: { getSnapshot: () => ({ phase: 'ready', items: [workspace] }), subscribe: () => () => {} },
  }
  const runs = [
    { slug: 'case-a', path: `${base}/runs/case-a`, sessionId: 'session-1', session: 'linked', updatedAt: '2026-01-01T00:00:00Z', phase: 'intake', ready: { ok: false } },
    { slug: 'case-b', path: `${base}/runs/case-b`, sessionId: 'session-other', session: 'linked', updatedAt: '2026-01-02T00:00:00Z', phase: 'intake', ready: { ok: false } },
  ]
  const body = { currentRun: bound ? `${base}/runs/case-b` : null, cases: [{ path: base, isWorkspace: true, runs }] }
  globalThis.fetch = async () => ({ ok: true, json: async () => body } as Response)
  try {
    const props = {
      t: EN_T,
      sessionId: 'session-1',
      useSessions: (select: (snapshot: unknown) => unknown) => select({ byId: { 'session-1': { cwd: base } } }),
      workspaces,
    }
    const tree = await settle(runtime, CasesView, props as never)
    return findNodes(tree, node => node.type === CaseCard)
      .filter(node => node.props?.row !== undefined)
      .filter(node => node.props?.current)
      .map(node => node.props?.row?.slug ?? '')
      .sort()
  } finally {
    globalThis.fetch = original
    runtime.dispose()
  }
}

test('Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current', async () => {
  assert.deepEqual(await currentSlugs({ bound: true }), ['case-b'], 'the host currentRun wins over the stale owner row')
  assert.deepEqual(await currentSlugs({ bound: false }), [], 'an unbound project marks no card current')
})
