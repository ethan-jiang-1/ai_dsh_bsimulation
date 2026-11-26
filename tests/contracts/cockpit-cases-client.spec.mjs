import test from 'node:test';
import assert from 'node:assert/strict';
import { hooksRuntime, settle } from '../helpers/client-hooks.mjs';
import { loadClientBundle } from '../helpers/client-bundle.mjs';
import { CASES_ID } from '../../packages/bizsim-pack/src/client/constants.mjs';

// The Cases home is client state: these mount the surface with the hook runtime
// and a fake fetch, so they are contracts (a fake React runtime is not an e2e
// entry), not the route's e2e suite.
/** A client harness whose workspace list can be updated under a stable path set. */
function casesClient(items) {
  const runtime = hooksRuntime();
  const { exported } = loadClientBundle({ react: runtime.React });
  const registrations = [];
  const listeners = [];
  const list = {
    getSnapshot: () => ({ items, phase: 'ready', state: 'idle', error: null }),
    subscribe: (listener) => { listeners.push(listener); return () => {}; },
  };
  const ctx = {
    effect: (fn) => fn(),
    locale: { bind: () => (key) => key, register: () => () => {}, getLocale: () => ({ active: 'en' }), subscribe: () => () => {} },
    sessions: { create: () => Promise.resolve('session-x'), list: { getSnapshot: () => ({ byId: {} }) } },
    workspaces: { list },
    get: () => undefined,
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: { openTab: () => {} },
    slots: { inject: (_name, callback) => callback(), register: (options, component) => { registrations.push({ ...options, component }); return () => {}; } },
  };
  exported.apply(ctx);
  const tab = registrations.find((entry) => entry.key === CASES_ID);
  assert.ok(tab, 'the Cases tab is registered');
  return {
    runtime,
    tab,
    notify: () => { for (const listener of listeners) listener(); },
    replaceItems: (next) => { items.length = 0; items.push(...next); },
  };
}

function caseRow(phase) {
  return {
    path: '/ws', isWorkspace: true,
    runs: [{ path: '/ws/runs/case-a', isRun: true, slug: 'case-a', question: 'Q1', phase, ready: 'ready', session: 'unlinked', sessionId: null, pending: null, updatedAt: '2026-11-13T00:00:00.000Z', error: null }],
  };
}

test('a workspace list update refetches the cases rows', async () => {
  const calls = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return { ok: true, status: 200, json: async () => ({ cases: [caseRow(calls.length === 1 ? 'intake' : 'framed')] }) };
  };
  const items = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }];
  try {
    const client = casesClient(items);
    const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const first = await settle(client.runtime, surface.type, surface.props);
    assert.equal(calls.length, 1, 'the first mount fetches');
    assert.match(JSON.stringify(first), /intake/);
    client.notify();
    const second = await settle(client.runtime, surface.type, surface.props);
    assert.equal(calls.length, 2, 'the same paths with a new list revision refetch');
    assert.match(JSON.stringify(second), /framed/);
    client.runtime.dispose();
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('a failed refresh keeps the last good cases rows', async () => {
  let fail = false;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    if (fail) return { ok: false, status: 500, json: async () => ({ error: 'boom' }) };
    return { ok: true, status: 200, json: async () => ({ cases: [caseRow('intake')] }) };
  };
  const items = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }];
  try {
    const client = casesClient(items);
    const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const first = await settle(client.runtime, surface.type, surface.props);
    assert.match(JSON.stringify(first), /case-a/);
    fail = true;
    client.notify();
    const second = await settle(client.runtime, surface.type, surface.props);
    const text = JSON.stringify(second);
    assert.match(text, /case-a/, 'the last good row stays on the page');
    assert.match(text, /cases\.error/, 'the failed refresh is named');
    client.runtime.dispose();
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale', async () => {
  const calls = [];
  let projectionFails = false;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    calls.push(target);
    if (target.startsWith('/bizsim/cases')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-stale',
              isRun: true,
              slug: 'case-stale',
              question: 'Q-stale?',
              phase: 'reviewed',
              ready: 'ready',
              session: 'linked',
              sessionId: 'stale-session-999',
              pending: null,
              updatedAt: '2026-11-27T00:00:00.000Z',
              error: null,
            }],
          }],
        }),
      };
    }
    if (target.includes('/bizsim/projection?session=')) {
      return { ok: false, status: 404, json: async () => ({ code: 'no-case', error: 'session missing' }) };
    }
    if (target.includes('/bizsim/projection?run=')) {
      if (projectionFails) {
        return { ok: false, status: 500, json: async () => ({ error: 'disk read failure' }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          run: { id: 'case-stale', path: '/ws/runs/case-stale', as_of: '2026-11-27T00:00:00Z' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'Run-path preview works' }, crux: [], gaps: [] },
          process: { level: 'decision', steps: [] },
          ask: { hitl: null },
          reliability: { evidence: { state: 'ok' } },
          provenance: { sources: [] },
          audit: { dids: 0, decisions: 0 },
          final: { exists: true },
          errors: [],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  const expand = (node) => {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      const ch = (node.kids ?? []).length > 0 ? ((node.kids ?? []).length === 1 ? node.kids[0] : node.kids) : node.props?.children;
      return expand(node.type({ ...(node.props ?? {}), ...(ch !== undefined ? { children: ch } : {}) }));
    }
    const nextProps = node.props && node.props.children !== undefined
      ? { ...node.props, children: expand(node.props.children) }
      : node.props;
    return { ...node, props: nextProps, kids: (node.kids ?? []).map(expand) };
  };
  const findAll = (node, pred, out = []) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => findAll(n, pred, out)); return out; }
    if (pred(node)) out.push(node);
    const ch = node.props && node.props.children;
    if (ch !== undefined) findAll(ch, pred, out);
    (node.kids ?? []).forEach((k) => findAll(k, pred, out));
    return out;
  };

  const items = [{ id: 'w1', workspaceId: 'w1', path: '/ws', title: 'ws' }];
  let client;
  try {
    client = casesClient(items);
    const surface = client.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
    const first = await settle(client.runtime, surface.type, surface.props);
    const card = findAll(first, (n) => n.props && typeof n.props.onSelect === 'function')[0];
    assert.ok(card, 'case card renders');
    card.props.onSelect('/ws/runs/case-stale');
    const selectedTree = await settle(client.runtime, surface.type, surface.props);
    const detailEl = findAll(selectedTree, (n) => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0];
    assert.ok(detailEl, 'CaseDetailPane element renders inside Cases');
    const detail = expand(await settle(client.runtime, detailEl.type, detailEl.props));
    const detailJson = JSON.stringify(detail);
    assert.match(detailJson, /Run-path preview works/, 'detail preview loads brief by run path even if recorded sessionId is stale');
    assert.equal(calls.some((u) => u.includes('/bizsim/projection?session=')), false, 'CaseDetailPane must not query projection by stale sessionId');
    assert.equal(calls.some((u) => u.includes('/bizsim/projection?run=%2Fws%2Fruns%2Fcase-stale')), true, 'CaseDetailPane must query projection by selected.row.path');
    const links = findAll(detail, (n) => n.type === 'a' && typeof n.props?.href === 'string');
    assert.ok(links.some((a) => a.props.href === '/bizsim/final?run=%2Fws%2Fruns%2Fcase-stale'), 'FINAL link uses ?run= instead of stale ?session=');

    projectionFails = true;
    const clientErr = casesClient(items);
    try {
      const errSurface = clientErr.tab.component({ sessionId: 'session-x', t: (key) => key, locale: () => 'en' });
      const errFirst = await settle(clientErr.runtime, errSurface.type, errSurface.props);
      const errCard = findAll(errFirst, (n) => n.props && typeof n.props.onSelect === 'function')[0];
      errCard.props.onSelect('/ws/runs/case-stale');
      const errTree = await settle(clientErr.runtime, errSurface.type, errSurface.props);
      const errDetailEl = findAll(errTree, (n) => typeof n.type === 'function' && n.type.name === 'CaseDetailPane')[0];
      const errDetail = expand(await settle(clientErr.runtime, errDetailEl.type, errDetailEl.props));
      assert.match(JSON.stringify(errDetail), /bsim-state--error/, 'projection failure surfaces error state cleanly');
    } finally {
      clientErr.runtime.dispose();
    }
  } finally {
    if (client) client.runtime.dispose();
    globalThis.fetch = previousFetch;
  }
});

