import test from 'node:test';
import assert from 'node:assert/strict';
import { setReact } from '../../../packages/bizsim-pack/src/client/react.mjs';
import { CaseCard, Cases } from '../../../packages/bizsim-pack/src/client/surfaces/cases.mjs';
import { hooksRuntime, settle } from '../../helpers/client-hooks.mjs';
import { tempDir } from '../../helpers/paths.mjs';

const EN_T = (key) => key;

function findNodes(node, predicate, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const child of node) findNodes(child, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  for (const child of node.kids ?? []) findNodes(child, predicate, out);
  if (node.props && node.props.children) findNodes(node.props.children, predicate, out);
  return out;
}

async function currentSlugs({ bound }) {
  const original = globalThis.fetch;
  const runtime = hooksRuntime();
  const base = tempDir('bsim-current-run-');
  const workspace = { workspaceId: `ws-${base}`, id: 'ws', path: base, title: 'WS' };
  const workspaces = {
    list: { getSnapshot: () => ({ phase: 'ready', items: [workspace] }), subscribe: () => () => {} },
  };
  const runs = [
    { slug: 'case-a', path: `${base}/runs/case-a`, sessionId: 'session-1', session: 'linked', updatedAt: '2026-01-01T00:00:00Z', phase: 'intake', ready: { ok: false } },
    { slug: 'case-b', path: `${base}/runs/case-b`, sessionId: 'session-other', session: 'linked', updatedAt: '2026-01-02T00:00:00Z', phase: 'intake', ready: { ok: false } },
  ];
  const body = { currentRun: bound ? `${base}/runs/case-b` : null, cases: [{ path: base, isWorkspace: true, runs }] };
  globalThis.fetch = async () => ({ ok: true, json: async () => body });
  setReact(runtime.React);
  try {
    const props = {
      t: EN_T,
      sessionId: 'session-1',
      useSessions: (select) => select({ byId: { 'session-1': { cwd: base } } }),
      workspaces,
    };
    const tree = await settle(runtime, Cases, props);
    return findNodes(tree, (node) => node.type === CaseCard)
      .filter((node) => node.props && node.props.row)
      .filter((node) => node.props.current)
      .map((node) => node.props.row.slug)
      .sort();
  } finally {
    globalThis.fetch = original;
    runtime.dispose();
  }
}

test('Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current', async () => {
  assert.deepEqual(await currentSlugs({ bound: true }), ['case-b'], 'the host currentRun wins over the stale owner row');
  assert.deepEqual(await currentSlugs({ bound: false }), [], 'an unbound project marks no card current');
});
